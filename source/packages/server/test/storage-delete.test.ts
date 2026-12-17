import { describe, expect, it } from "vitest";
import {
  createBookingStorageDeleter,
  createMemoryDeliveryStore,
  createMemoryPhotoBlobs,
  notConfiguredDeliveryStore,
  zipBlobName,
} from "../src/index.js";

function setup() {
  const blobs = createMemoryPhotoBlobs();
  const deliveries = createMemoryDeliveryStore();
  for (const id of ["b1", "b10", "b2"]) {
    blobs.put("originals", `${id}/p1`);
    blobs.put("originals", `${id}/p2`);
    blobs.put("previews", `${id}/p1.jpg`);
    deliveries.putOriginal(`${id}/p1`, new Uint8Array([1]));
  }
  return { blobs, deliveries };
}

async function putZip(
  deliveries: ReturnType<typeof createMemoryDeliveryStore>,
  id: string,
) {
  await deliveries.writeZip(
    zipBlobName(id),
    (async function* () {
      yield new Uint8Array([1, 2]);
    })(),
  );
}

describe("F-21 booking storage deletion", () => {
  it("F-21 AC-031 deletes every original, preview and zip of the booking", async () => {
    const { blobs, deliveries } = setup();
    await putZip(deliveries, "b1");
    const result = await createBookingStorageDeleter(
      blobs,
      deliveries,
    ).deleteBooking("b1");
    expect(result).toEqual({ ok: true, deleted: 3 });
    expect(blobs.names("originals").filter((n) => n.startsWith("b1/"))).toEqual(
      [],
    );
    expect(blobs.names("previews").filter((n) => n.startsWith("b1/"))).toEqual(
      [],
    );
    expect(deliveries.zipNames()).toEqual([]);
  });

  it("F-21 AC-036 leaves another booking's blobs, even one sharing a prefix of the id", async () => {
    const { blobs, deliveries } = setup();
    await putZip(deliveries, "b1");
    await putZip(deliveries, "b10");
    await createBookingStorageDeleter(blobs, deliveries).deleteBooking("b1");
    expect(blobs.names("originals").sort()).toEqual([
      "b10/p1",
      "b10/p2",
      "b2/p1",
      "b2/p2",
    ]);
    expect(blobs.names("previews").sort()).toEqual(["b10/p1.jpg", "b2/p1.jpg"]);
    expect(deliveries.zipNames()).toEqual(["b10.zip"]);
  });

  it("F-21 AC-033 a second run and a booking with no blobs change nothing and raise no error", async () => {
    const { blobs, deliveries } = setup();
    const deleter = createBookingStorageDeleter(blobs, deliveries);
    await deleter.deleteBooking("b1");
    expect(await deleter.deleteBooking("b1")).toEqual({
      ok: true,
      deleted: 0,
    });
    expect(await deleter.deleteBooking("nobody")).toEqual({
      ok: true,
      deleted: 0,
    });
  });

  it("F-21 AC-033 an unfinished temporary zip is removed too", async () => {
    const { blobs, deliveries } = setup();
    deliveries.putUnfinishedZip("b1.zip", new Uint8Array([1]));
    await createBookingStorageDeleter(blobs, deliveries).deleteBooking("b1");
    expect(deliveries.zipNames()).toEqual([]);
  });

  it("F-21 AC-034 a storage error is a code only, with no name or message", async () => {
    const { blobs, deliveries } = setup();
    blobs.failWith(new Error("https://acct.blob/b1/p1?sig=SECRET"));
    const result = await createBookingStorageDeleter(
      blobs,
      deliveries,
    ).deleteBooking("b1");
    expect(result).toEqual({ ok: false, error: "unavailable" });
    expect(JSON.stringify(result)).not.toContain("SECRET");
  });

  it("F-21 AC-034 an unconfigured delivery store answers not_configured", async () => {
    const { blobs } = setup();
    const result = await createBookingStorageDeleter(
      blobs,
      notConfiguredDeliveryStore,
    ).deleteBooking("b1");
    expect(result).toEqual({ ok: false, error: "not_configured" });
  });

  it("F-21 AC-036 refuses an id that could reach another path", async () => {
    const { blobs, deliveries } = setup();
    const deleter = createBookingStorageDeleter(blobs, deliveries);
    for (const id of ["", "../b2", "b1/p1", "a b", "*"]) {
      expect(await deleter.deleteBooking(id)).toEqual({
        ok: false,
        error: "unavailable",
      });
    }
    expect(blobs.names("originals")).toHaveLength(6);
  });

  it("F-21 AC-032 touches only the originals and previews containers", async () => {
    const { blobs, deliveries } = setup();
    const touched: string[] = [];
    const spy = {
      list: (c: string, p: string) => {
        touched.push(c);
        return blobs.list(c as "originals", p);
      },
      deleteIfExists: (c: string, n: string) => {
        touched.push(c);
        return blobs.deleteIfExists(c as "originals", n);
      },
    };
    await createBookingStorageDeleter(spy, deliveries).deleteBooking("b1");
    expect(new Set(touched)).toEqual(new Set(["originals", "previews"]));
  });
});

describe("F-21 delivery store zip deletion", () => {
  it("F-21 AC-033 deleteZip refuses a name that is not a zip name", async () => {
    const deliveries = createMemoryDeliveryStore();
    expect(await deliveries.deleteZip("../x")).toEqual({
      ok: false,
      error: "not_found",
    });
  });
});
