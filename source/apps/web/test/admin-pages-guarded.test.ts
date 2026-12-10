import {
  EMAIL_MESSAGES,
  LAUNCH_SERVICES,
  PAGE_TEXT_IDS,
  POLICY_IDS,
} from "@wcs/core";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminSections } from "../admin/sections";
import { ADMIN_SIGN_IN_PATH } from "../auth/paths";

// Every page under `app/admin/` but the sign-in page sends a visitor with no
// admin session to sign in, keeping the asked-for path, and renders nothing
// (F-08 AC-008). The pages are found on disk, so a page a later feature adds
// is checked without changing this test.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", "https://wildcaninestudios.com");
  // The guard writes NEXTAUTH_URL; undone after each test.
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.mocked(getServerSession).mockResolvedValue(null);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const adminRoot = "app/admin";

/** The values each dynamic segment is checked with: every one it serves. */
const segmentValues: Readonly<Record<string, readonly string[]>> = {
  "[section]": adminSections
    .filter((section) => !section.built)
    .map((section) => section.path.slice("/admin/".length)),
  "[pageId]": PAGE_TEXT_IDS,
  "[policyId]": POLICY_IDS,
  "[version]": ["v0.1"],
  "[key]": EMAIL_MESSAGES.map((message) => message.key),
  // The services' ids and a portfolio photo's.
  "[id]": [...LAUNCH_SERVICES.map((service) => service.id), "a-photo-id"],
};

/** Each address of a page file with its `params`; a route group `(name)`
 * adds no segment. */
function pagesOf(file: string) {
  let pages = [{ file, url: "/admin", params: {} as Record<string, string> }];
  for (const folder of file.split(/[\\/]/).slice(0, -1)) {
    if (/^\(.+\)$/.test(folder)) continue;
    const dynamic = folder.startsWith("[");
    const values = dynamic ? segmentValues[folder] : [folder];
    if (values === undefined) throw new Error(`add values for ${file}`);
    pages = pages.flatMap((page) =>
      values.map((value) => ({
        file,
        url: `${page.url}/${value}`,
        params: dynamic
          ? { ...page.params, [folder.slice(1, -1)]: value }
          : page.params,
      })),
    );
  }
  return pages;
}

const pages = readdirSync(adminRoot, { recursive: true, encoding: "utf8" })
  .filter((file) => /(^|[\\/])page\.tsx$/.test(file))
  .flatMap(pagesOf);
const guarded = pages.filter((page) => page.url !== ADMIN_SIGN_IN_PATH);

type Page = (props: {
  params: Promise<Record<string, string>>;
  searchParams: Promise<Record<string, string>>;
}) => Promise<unknown>;

describe("F-08 AC-008 every admin page is guarded", () => {
  it("F-08 AC-008 finds the sign-in page, the dashboard and the page of every section", () => {
    expect(pages.map((page) => page.url)).toEqual(
      expect.arrayContaining([
        ADMIN_SIGN_IN_PATH,
        ...adminSections.filter((s) => s.id !== "content").map((s) => s.path),
      ]),
    );
  });

  it.each(guarded.map((page) => [page.url, page] as const))(
    "F-08 AC-008 %s sends a visitor with no session to sign in, rendering nothing",
    async (url, page) => {
      const file = pathToFileURL(join(process.cwd(), adminRoot, page.file));
      const { default: render } = (await import(
        /* @vite-ignore */ file.href
      )) as { default: Page };
      const params = Promise.resolve(page.params);
      const searchParams = Promise.resolve({});
      await expect(render({ params, searchParams })).rejects.toMatchObject({
        digest: expect.stringMatching(
          `^NEXT_REDIRECT;replace;${ADMIN_SIGN_IN_PATH}\\?returnTo=${encodeURIComponent(url)};`,
        ),
      });
    },
  );
});
