// @vitest-environment node
import { createMemoryImageStore, type PortfolioImageStore } from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as adminRoute from "../app/api/admin/portfolio/[id]/image/[size]/route";
import * as publicRoute from "../app/api/portfolio/images/[id]/[size]/route";
import { setPortfolioImageStore } from "../site/content";
import {
  launchPhotos,
  setCatalogContent,
  setLaunchContent,
} from "./content-helpers";

// The admin image route (F-10 AC-018): the web size and thumbnail of any photo
// to the signed-in admin; the public route (AC-008) stays published-only.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

const origin = "https://wildcaninestudios.com";
const [launch] = launchPhotos;
if (launch === undefined) throw new Error("the launch content has no photo");
const photo = { ...launch, published: false };
const WEB = Uint8Array.from([1, 2, 3]);
const THUMB = Uint8Array.from([4, 5]);

function get(id: string, size: string, version: string | null) {
  const query = version === null ? "" : `?v=${version}`;
  return adminRoute.GET(
    new Request(`${origin}/api/admin/portfolio/${id}/image/${size}${query}`),
    { params: Promise.resolve({ id, size }) },
  );
}

async function useStore(store: PortfolioImageStore) {
  await store.save(
    { id: photo.id, version: photo.imageVersion },
    { web: WEB, thumb: THUMB },
  );
  setPortfolioImageStore(store);
}

beforeEach(async () => {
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
  await setLaunchContent();
  await setCatalogContent({ photos: [photo] });
  await useStore(createMemoryImageStore());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("F-10 AC-018 GET /api/admin/portfolio/<id>/image/<size>", () => {
  it.each([
    ["web", WEB],
    ["thumb", THUMB],
  ] as const)(
    "F-10 AC-018 serves the %s size of an unpublished photo as a private JPEG",
    async (size, bytes) => {
      const response = await get(photo.id, size, photo.imageVersion);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/jpeg");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    },
  );

  it("F-10 AC-008 the public route still answers 404 for the same unpublished photo", async () => {
    const response = await publicRoute.GET(
      new Request(
        `http://localhost/api/portfolio/images/${photo.id}/web?v=${photo.imageVersion}`,
      ),
      { params: Promise.resolve({ id: photo.id, size: "web" }) },
    );
    expect(response.status).toBe(404);
  });

  it("F-10 AC-018 answers 401 without a session and serves nothing", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await get(photo.id, "web", photo.imageVersion);
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "unauthenticated" });
  });

  it.each([
    ["an unknown id", "nope", "web", photo.imageVersion],
    ["the original", photo.id, "original", photo.imageVersion],
    ["an unknown size", photo.id, "huge", photo.imageVersion],
    ["an old version", photo.id, "web", "old"],
    ["no version", photo.id, "web", null],
  ])("F-10 AC-018 answers 404 for %s", async (_name, id, size, version) => {
    const response = await get(id, size, version);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("F-10 AC-018 answers 503 and logs the code only when the store fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    setPortfolioImageStore({
      ...createMemoryImageStore(),
      read: async () => ({ ok: false, error: { code: "unavailable" } }),
    });
    const response = await get(photo.id, "web", photo.imageVersion);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(error.mock.calls).toEqual([
      ["admin portfolio image read failed: unavailable"],
    ]);
  });

  it("F-10 AC-018 answers 405 to the other methods", async () => {
    const response = await adminRoute.POST(
      new Request(`${origin}/api/admin/portfolio/x/image/web`, {
        method: "POST",
        headers: { origin },
      }),
      {},
    );
    expect(response.status).toBe(405);
  });
});
