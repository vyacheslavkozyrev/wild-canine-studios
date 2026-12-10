// @vitest-environment node
import {
  createMemoryRepositories,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { getServerSession } from "next-auth/next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as previewRoute from "../app/api/admin/emails/[key]/preview/route";
import * as saveRoute from "../app/api/admin/emails/[key]/route";
import * as testRoute from "../app/api/admin/emails/[key]/test/route";
import { setContentRepositories } from "../site/content";

// The admin routes of the email templates (F-09 AC-025): save, preview and
// test send; over in-memory repositories, a faked session and a faked
// Communication Services client.

vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));

const acs = vi.hoisted(() => ({
  status: "Succeeded",
  sent: [] as { content: { subject: string } }[],
}));
vi.mock("@wcs/server", async (importOriginal) => {
  const original = await importOriginal<typeof import("@wcs/server")>();
  return {
    ...original,
    // The route builds the real service; only the sender is a fake.
    createEmailService: (
      deps: Parameters<typeof original.createEmailService>[0],
    ) =>
      original.createEmailService({
        ...deps,
        createSender: () => ({
          send: (email) => {
            acs.sent.push({ content: { subject: email.subject } });
            return Promise.resolve(
              acs.status === "Succeeded"
                ? { ok: true }
                : { ok: false, kind: "rejected" },
            );
          },
        }),
      }),
  };
});

const origin = "https://wildcaninestudios.com";
const now = "2026-12-10T15:00:00.000Z";
const key = "booking-received";
let repositories: Repositories;

beforeEach(async () => {
  acs.status = "Succeeded";
  acs.sent.length = 0;
  vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
  vi.stubEnv("AUTH_SECRET", "secret-value-for-tests-only-0123456789");
  vi.stubEnv("AUTH_GOOGLE_ID", "google-client-id-value");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "google-client-secret-value");
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("NEXTAUTH_URL", undefined);
  vi.stubEnv("EMAIL_CONNECTION", "endpoint=https://acs.example/;accesskey=k");
  vi.mocked(getServerSession).mockResolvedValue({
    user: { email: "owner@example.com", name: "Pat" },
    expires: "2027-01-05T00:00:00.000Z",
  });
  repositories = createMemoryRepositories();
  await seedContent(repositories, now);
  setContentRepositories(repositories);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const context = (name: string) => ({ params: Promise.resolve({ key: name }) });

function request(method: string, body?: unknown, raw?: string): Request {
  return new Request(`${origin}/api/admin/emails/${key}`, {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(raw !== undefined
      ? { body: raw }
      : body === undefined
        ? {}
        : { body: JSON.stringify(body) }),
  });
}

const template = (name: string, subject = "Saved {studioName}") => ({
  key: name,
  subject: { en: subject, es: `ES ${subject}` },
  body: {
    en: "Body {studioName} {clientName}",
    es: "Cuerpo {studioName} {clientName}",
  },
});

async function stored() {
  const found = await repositories.emailTemplates.get(key);
  return found.ok ? found.value : null;
}

describe("F-09 AC-025 saving a template", () => {
  it("F-09 AC-025 answers 200 with the saved document and stores the text", async () => {
    const response = await saveRoute.PUT(
      request("PUT", template(key)),
      context(key),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ key });
    expect((await stored())?.subject.en).toBe("Saved {studioName}");
  });

  it("F-09 AC-025 answers 400 with the path and code, never the text, and writes nothing", async () => {
    const before = await stored();
    const response = await saveRoute.PUT(
      request("PUT", template(key, "Secret {nope}")),
      context(key),
    );
    expect(response.status).toBe(400);
    const body = JSON.stringify(await response.json());
    expect(body).toContain("invalid_input");
    expect(body).toContain("unknown_placeholder");
    expect(body).not.toContain("Secret");
    expect(await stored()).toEqual(before);
  });

  it("F-09 AC-025 answers 400 for a body that is not JSON", async () => {
    const response = await saveRoute.PUT(
      request("PUT", undefined, "{"),
      context(key),
    );
    expect(response.status).toBe(400);
  });

  it("F-09 AC-025 answers 404 for a key outside the catalog and writes nothing", async () => {
    const response = await saveRoute.PUT(
      request("PUT", template("nope")),
      context("nope"),
    );
    expect(response.status).toBe(404);
    expect(await repositories.emailTemplates.get("nope")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("F-09 AC-025 answers 401 without a session and writes nothing", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const before = await stored();
    const response = await saveRoute.PUT(
      request("PUT", template(key)),
      context(key),
    );
    expect(response.status).toBe(401);
    expect(await stored()).toEqual(before);
  });

  it("F-09 AC-025 answers 503 when the repository cannot be used", async () => {
    vi.spyOn(repositories.emailTemplates, "get").mockRejectedValue(
      new Error("x"),
    );
    vi.spyOn(repositories.emailTemplates, "put").mockRejectedValue(
      new Error("x"),
    );
    const response = await saveRoute.PUT(
      request("PUT", template(key)),
      context(key),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("F-09 AC-025 answers 405 to other methods", async () => {
    const response = await saveRoute.GET(request("GET"), context(key));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("PUT");
  });
});

describe("F-09 AC-025 previewing a template", () => {
  it("F-09 AC-025 answers 200 with both languages and writes and sends nothing", async () => {
    const before = await stored();
    const response = await previewRoute.POST(
      request("POST", template(key, "Unsaved {studioName}")),
      context(key),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      en: { subject: string };
      es: { subject: string };
    };
    expect(body.en.subject).toContain("Unsaved");
    expect(body.es.subject).toContain("ES Unsaved");
    expect(await stored()).toEqual(before);
    expect(acs.sent).toHaveLength(0);
  });

  it("F-09 AC-025 answers 400 with the placeholder error in place of a preview", async () => {
    const response = await previewRoute.POST(
      request("POST", template(key, "Hi {nope}")),
      context(key),
    );
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).toContain(
      "unknown_placeholder",
    );
  });

  it("F-09 AC-025 answers 404 for an unknown key and 401 without a session", async () => {
    expect(
      (
        await previewRoute.POST(
          request("POST", template("nope")),
          context("nope"),
        )
      ).status,
    ).toBe(404);
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect(
      (await previewRoute.POST(request("POST", template(key)), context(key)))
        .status,
    ).toBe(401);
  });

  it("F-09 AC-025 answers 405 to other methods", async () => {
    const response = await previewRoute.GET(request("GET"), context(key));
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });
});

describe("F-09 AC-025 sending a test", () => {
  it("F-09 AC-025 answers 200 and sends the saved text with [Test] before the subject", async () => {
    const response = await testRoute.POST(
      new Request(`${origin}/api/admin/emails/${key}/test`, {
        method: "POST",
        headers: { origin },
      }),
      context(key),
    );
    expect(response.status).toBe(200);
    expect(acs.sent.length).toBeGreaterThan(0);
    expect(acs.sent.every((m) => m.content.subject.startsWith("[Test] "))).toBe(
      true,
    );
  });

  it("F-09 AC-025 answers 502 with the reason when the send fails", async () => {
    acs.status = "Failed";
    const response = await testRoute.POST(request("POST", {}), context(key));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "send_failed",
      reason: "rejected",
    });
  });

  it("F-09 AC-025 answers 502 not_configured without a connection", async () => {
    vi.stubEnv("EMAIL_CONNECTION", "");
    const response = await testRoute.POST(request("POST"), context(key));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "send_failed",
      reason: "not_configured",
    });
  });

  it("F-09 AC-025 answers 404 for an unknown key and sends nothing", async () => {
    const response = await testRoute.POST(request("POST"), context("nope"));
    expect(response.status).toBe(404);
    expect(acs.sent).toHaveLength(0);
  });

  it("F-09 AC-025 answers 401 without a session and sends nothing", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    const response = await testRoute.POST(request("POST"), context(key));
    expect(response.status).toBe(401);
    expect(acs.sent).toHaveLength(0);
  });

  it("F-09 AC-025 answers 405 to other methods", async () => {
    const response = await testRoute.GET(request("GET"), context(key));
    expect(response.status).toBe(405);
  });
});
