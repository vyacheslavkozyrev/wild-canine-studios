// @vitest-environment node
import {
  createMemoryImageStore,
  createMemoryRepositories,
  seedContent,
  type PortfolioImageStore,
  type Repositories,
} from "@wcs/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth/next";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as photoRoute from "../app/api/admin/portfolio/[id]/route";
import * as orderRoute from "../app/api/admin/portfolio/order/route";
import * as photosRoute from "../app/api/admin/portfolio/route";
import {
  setContentRepositories,
  setPortfolioImageStore,
} from "../site/content";

// The admin routes of the portfolio (F-10 AC-032): add, save, save the order
// and delete; over the seeded in-memory repositories and store, a faked
// session and a fixed clock.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const origin = "https://wildcaninestudios.com";
const now = "2026-12-06T09:30:00.000Z";
let repositories: Repositories;
let store: PortfolioImageStore;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Pat" },
    expires: "2027-01-05T00:00:00.000Z",
  });
  vi.mocked(revalidateTag).mockClear();
  repositories = createMemoryRepositories();
  store = createMemoryImageStore();
  await seedContent(repositories, "2026-12-01T10:00:00.000Z");
  setContentRepositories(repositories);
  setPortfolioImageStore(store);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const photo = (id: string) => ({ params: Promise.resolve({ id }) });
const noContext = {};

const fields = {
  description: { en: "A dog on a lawn", es: "Un perro en el césped" },
  caption: { en: "Sunny", es: "" },
  filters: ["dogs"],
  published: false,
  bestPhoto: false,
};

const json = (method: string, body?: unknown, path = "") =>
  new Request(`${origin}/api/admin/portfolio${path}`, {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function image(): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await sharp({
    create: { width: 1200, height: 1500, channels: 3, background: "#aa5522" },
  })
    .jpeg()
    .toBuffer();
  return new Uint8Array(bytes);
}

function upload(file: Uint8Array<ArrayBuffer>, extra: unknown = fields) {
  const form = new FormData();
  form.set("file", new Blob([file], { type: "image/jpeg" }), "dog.jpg");
  form.set("fields", JSON.stringify(extra));
  return new Request(`${origin}/api/admin/portfolio`, {
    method: "POST",
    headers: { origin },
    body: form,
  });
}

const stored = async () => {
  const list = await repositories.portfolioPhotos.list();
  if (!list.ok) throw new Error("no photos");
  return list.value;
};

describe("F-10 AC-032 the admin portfolio routes", () => {
  it("F-10 AC-032 POST adds the photo last, stores its files and revalidates", async () => {
    const before = await stored();
    const response = await photosRoute.POST(upload(await image()), noContext);
    expect(response.status).toBe(200);
    const added = await response.json();
    expect(added).toMatchObject({
      ...fields,
      type: "portfolioPhoto",
      width: expect.any(Number),
      order: before.length + 1,
      updatedAt: now,
    });
    expect((await stored()).length).toBe(before.length + 1);
    const key = { id: added.id, version: added.imageVersion };
    expect((await store.read(key, "web")).ok).toBe(true);
    expect((await store.read(key, "thumb")).ok).toBe(true);
    expect(revalidateTag).toHaveBeenCalled();
  });

  it("F-10 AC-032 POST answers 400 with the file's path for a file that is no image", async () => {
    const before = await stored();
    const response = await photosRoute.POST(
      upload(new Uint8Array([1, 2, 3, 4])),
      noContext,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "unsupported_type",
      path: ["file"],
    });
    expect(await stored()).toEqual(before);
  });

  it("F-10 AC-032 POST answers 400 with each field's path and code and stores nothing", async () => {
    const before = await stored();
    const response = await photosRoute.POST(
      upload(await image(), { ...fields, filters: [] }),
      noContext,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "required",
      path: ["filters"],
    });
    expect(await stored()).toEqual(before);
  });

  it("F-10 AC-032 POST answers 413 for a declared length above 15 MB before reading", async () => {
    const request = new Request(`${origin}/api/admin/portfolio`, {
      method: "POST",
      headers: {
        origin,
        "content-type": "multipart/form-data; boundary=x",
        "content-length": String(15 * 1024 * 1024 + 1),
      },
      body: "--x--",
    });
    const response = await photosRoute.POST(request, noContext);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "too_large" });
  });

  it("F-10 AC-032 POST answers 413 when the body passes 15 MB without a declared length", async () => {
    const big = new Uint8Array(15 * 1024 * 1024 + 10);
    const request = new Request(`${origin}/api/admin/portfolio`, {
      method: "POST",
      headers: { origin, "content-type": "multipart/form-data; boundary=x" },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(big);
          controller.close();
        },
      }),
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    const response = await photosRoute.POST(request, noContext);
    expect(response.status).toBe(413);
  });

  it("F-10 AC-032 POST answers 400 for a body that is no form, no file or no JSON fields", async () => {
    const before = await stored();
    const notForm = await photosRoute.POST(json("POST", fields), noContext);
    expect(notForm.status).toBe(400);
    expect(await notForm.json()).toEqual({ error: "invalid_input" });

    const noFile = new FormData();
    noFile.set("fields", JSON.stringify(fields));
    const missing = await photosRoute.POST(
      new Request(`${origin}/api/admin/portfolio`, {
        method: "POST",
        headers: { origin },
        body: noFile,
      }),
      noContext,
    );
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: "required", path: ["file"] });

    const badJson = new FormData();
    badJson.set("file", new Blob([await image()]), "dog.jpg");
    badJson.set("fields", "{not json");
    const broken = await photosRoute.POST(
      new Request(`${origin}/api/admin/portfolio`, {
        method: "POST",
        headers: { origin },
        body: badJson,
      }),
      noContext,
    );
    expect(broken.status).toBe(400);
    expect(await broken.json()).toEqual({ error: "invalid_json" });
    expect(await stored()).toEqual(before);
  });

  it("F-10 AC-032 PUT order answers 400 when ids is not a list", async () => {
    const response = await orderRoute.PUT(
      json("PUT", { ids: "abc" }, "/order"),
      noContext,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_order",
      path: ["ids"],
    });
  });

  it("F-10 AC-032 PUT saves the texts and flags and keeps the image and the order", async () => {
    const [first] = await stored();
    if (!first) throw new Error("no seeded photo");
    const response = await photoRoute.PUT(
      json("PUT", { ...fields, published: true }, `/${first.id}`),
      photo(first.id),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ...fields,
      published: true,
      id: first.id,
      imageVersion: first.imageVersion,
      order: first.order,
      updatedAt: now,
    });
    expect(revalidateTag).toHaveBeenCalled();
  });

  it("F-10 AC-032 PUT answers 404 for an unknown id and 400 for a refused value", async () => {
    const missing = await photoRoute.PUT(
      json("PUT", fields, "/nope"),
      photo("nope"),
    );
    expect(missing.status).toBe(404);
    const [first] = await stored();
    if (!first) throw new Error("no seeded photo");
    const refused = await photoRoute.PUT(
      json("PUT", { ...fields, filters: [] }, `/${first.id}`),
      photo(first.id),
    );
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({
      error: "required",
      path: ["filters"],
    });
    expect(await stored()).toContainEqual(first);
  });

  it("F-10 AC-032 PUT order saves the order and answers the photos in it", async () => {
    const ids = (await stored()).map((entry) => entry.id).reverse();
    const response = await orderRoute.PUT(
      json("PUT", { ids }, "/order"),
      noContext,
    );
    expect(response.status).toBe(200);
    const saved = (await response.json()) as { id: string }[];
    expect(saved.map((entry) => entry.id)).toEqual(ids);
    expect((await stored()).map((entry) => entry.id)).toEqual(ids);
  });

  it("F-10 AC-032 PUT order answers 400 for ids that are not the stored ones", async () => {
    const before = await stored();
    const response = await orderRoute.PUT(
      json("PUT", { ids: ["nope"] }, "/order"),
      noContext,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_order",
      path: ["ids"],
    });
    expect(await stored()).toEqual(before);
  });

  it("F-10 AC-032 DELETE removes the record and its files, and answers 404 for an unknown id", async () => {
    const [first] = await stored();
    if (!first) throw new Error("no seeded photo");
    const key = { id: first.id, version: first.imageVersion };
    await store.save(key, {
      web: new Uint8Array([1]),
      thumb: new Uint8Array([2]),
    });
    const response = await photoRoute.DELETE(
      json("DELETE", undefined, `/${first.id}`),
      photo(first.id),
    );
    expect(response.status).toBe(200);
    expect((await stored()).some((entry) => entry.id === first.id)).toBe(false);
    expect((await store.read(key, "web")).ok).toBe(false);
    const again = await photoRoute.DELETE(
      json("DELETE", undefined, `/${first.id}`),
      photo(first.id),
    );
    expect(again.status).toBe(404);
  });

  it("F-10 AC-032 answers 503 with the code alone when the store is unavailable", async () => {
    setPortfolioImageStore({
      save: async () => ({ ok: false, error: { code: "unavailable" } }),
      read: async () => ({ ok: false, error: { code: "unavailable" } }),
      delete: async () => ({ ok: true, value: undefined }),
    });
    const before = await stored();
    const response = await photosRoute.POST(upload(await image()), noContext);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(await stored()).toEqual(before);
  });

  it("F-10 AC-032 logs no body and no file name", async () => {
    const spies = [
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
    ];
    await photosRoute.POST(upload(await image()), noContext);
    await photosRoute.POST(upload(new Uint8Array([1, 2, 3, 4])), noContext);
    const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));
    expect(logged).not.toContain("dog.jpg");
    expect(logged).not.toContain("A dog on a lawn");
  });

  it("F-10 AC-032 answers 401 without a session and changes nothing", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const before = await stored();
    const responses = [
      await photosRoute.POST(upload(await image()), noContext),
      await photoRoute.PUT(json("PUT", fields, "/x"), photo("x")),
      await photoRoute.DELETE(json("DELETE", undefined, "/x"), photo("x")),
      await orderRoute.PUT(json("PUT", { ids: [] }, "/order"), noContext),
    ];
    for (const response of responses) expect(response.status).toBe(401);
    expect(await stored()).toEqual(before);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
