import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookingDocument, ReleaseDocument } from "@wcs/core";
import {
  createMemoryAgreementStore,
  type AgreementStore,
} from "../src/release/agreement-store";
import {
  DeliverCopyError,
  deliverReleaseCopy,
  type Repositories,
} from "../src/index";
import { setup } from "./email-send-setup";
import { bookings, releases } from "./contracts/samples";

const NOW = new Date("2026-12-11T10:00:00.000Z");
const at = "2026-12-10T09:00:00.000Z";

afterEach(() => vi.restoreAllMocks());

async function world(
  options: {
    release?: Partial<ReleaseDocument>;
    booking?: Partial<BookingDocument>;
  } = {},
) {
  const email = await setup();
  const repositories = email.memory;
  for (const [id, title] of [
    ["rules", "Session rules"],
    ["release", "Photo release"],
  ] as const) {
    await repositories.policyVersions.createDraft(
      {
        policyId: id,
        version: "v1.0",
        legalReview: "pending",
        title: { en: title, es: `${title} es` },
        body: { en: `${id} text`, es: `${id} texto` },
      },
      at,
    );
    await repositories.policyVersions.publish(id, "v1.0", "pending", at);
  }
  const booking = {
    ...bookings[0],
    id: "b1",
    ...options.booking,
  } as BookingDocument;
  const release = {
    ...releases[0],
    id: "rel-1",
    bookingId: "b1",
    signedCopyBlob: "rel-1.pdf",
    textVersion: "v1.0",
    rulesTextVersion: "v1.0",
    ...options.release,
  } as ReleaseDocument;
  await repositories.bookings.put(booking);
  await repositories.releases.put(release);
  return { ...email, repositories, store: createMemoryAgreementStore() };
}

type World = Awaited<ReturnType<typeof world>>;
const deps = (w: World, extra: Record<string, unknown> = {}) => ({
  repositories: w.repositories as Repositories,
  store: w.store as AgreementStore,
  email: w.service,
  now: () => NOW,
  ...extra,
});

describe("F-15 deliverReleaseCopy", () => {
  it("F-15 AC-025 AC-026 stores the PDF under the blob name, emails it and marks it sent", async () => {
    const w = await world();
    expect(await deliverReleaseCopy("rel-1", deps(w))).toBe("sent");
    const stored = await w.store.get("rel-1.pdf");
    expect(stored.ok).toBe(true);
    expect(w.sender.sent).toHaveLength(1);
    const mail = w.sender.sent[0];
    expect(mail?.to).toBe("signer@example.com");
    expect(mail?.attachments[0]?.contentType).toBe("application/pdf");
    expect(
      new TextDecoder().decode(mail?.attachments[0]?.content.slice(0, 4)),
    ).toBe("%PDF");
    const after = await w.repositories.releases.get("rel-1");
    expect(after.ok && after.value?.copySentAt).toBe(NOW.toISOString());
  });

  it("F-15 AC-026 sends in the booking's language", async () => {
    const w = await world({ booking: { language: "es" } });
    await deliverReleaseCopy("rel-1", deps(w));
    expect(w.sender.sent[0]?.subject).toBe(
      "Su autorización de fotografías firmada",
    );
  });

  it("F-15 AC-026 a copy already sent sends nothing again", async () => {
    const w = await world({ release: { copySentAt: at } });
    expect(await deliverReleaseCopy("rel-1", deps(w))).toBe("already_sent");
    expect(w.sender.attempts).toBe(0);
    expect((await w.store.get("rel-1.pdf")).ok).toBe(false);
  });

  it("F-15 AC-026 a second run after success sends nothing", async () => {
    const w = await world();
    await deliverReleaseCopy("rel-1", deps(w));
    expect(await deliverReleaseCopy("rel-1", deps(w))).toBe("already_sent");
    expect(w.sender.sent).toHaveLength(1);
  });

  it("F-15 AC-025 a copy for an adult without rules is delivered", async () => {
    const w = await world({
      release: {
        signer: { name: "Pat", email: "pat@example.com", role: "other_adult" },
        rulesTextVersion: "v9.9",
      },
    });
    expect(await deliverReleaseCopy("rel-1", deps(w))).toBe("sent");
  });

  const failures: [string, (w: World) => Record<string, unknown>][] = [
    [
      "load_release",
      (w) => ({
        repositories: {
          ...w.repositories,
          releases: {
            ...w.repositories.releases,
            get: async () => {
              throw new Error("db Maria");
            },
          },
        },
      }),
    ],
    [
      "load_booking",
      (w) => ({
        repositories: {
          ...w.repositories,
          bookings: {
            ...w.repositories.bookings,
            get: async () => ({ ok: true, value: null }),
          },
        },
      }),
    ],
    [
      "load_texts",
      (w) => ({
        repositories: {
          ...w.repositories,
          policyVersions: {
            ...w.repositories.policyVersions,
            get: async () => ({ ok: true, value: null }),
          },
        },
      }),
    ],
    [
      "store",
      (w) => ({
        store: {
          ...w.store,
          put: async () => ({ ok: false, error: "unavailable" }),
        },
      }),
    ],
    [
      "send",
      () => ({
        email: {
          sendEmail: async () => ({ ok: false, reason: "unavailable" }),
        },
      }),
    ],
    [
      "mark_sent",
      (w) => ({
        repositories: {
          ...w.repositories,
          releases: {
            ...w.repositories.releases,
            markCopySent: async () => ({ ok: false }),
          },
        },
      }),
    ],
  ];

  it.each(failures)(
    "F-15 AC-027 a failure at %s throws a typed error and a retry completes",
    async (stepName, broken) => {
      const w = await world();
      const error = await deliverReleaseCopy("rel-1", deps(w, broken(w))).catch(
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(DeliverCopyError);
      expect((error as DeliverCopyError).step).toBe(stepName);
      expect((error as Error).message).not.toMatch(/Maria|signer|example/);
      // The release is still stored, and the retry with working parts finishes.
      expect((await w.repositories.releases.get("rel-1")).ok).toBe(true);
      expect(await deliverReleaseCopy("rel-1", deps(w))).toBe("sent");
      const after = await w.repositories.releases.get("rel-1");
      expect(after.ok && after.value?.copySentAt).toBeDefined();
    },
  );

  it("F-15 AC-026 a failure after the send is retried at least once and then marked", async () => {
    const w = await world();
    const markFails = {
      repositories: {
        ...w.repositories,
        releases: {
          ...w.repositories.releases,
          markCopySent: async () => ({ ok: false }),
        },
      },
    };
    await deliverReleaseCopy("rel-1", deps(w, markFails)).catch(
      () => undefined,
    );
    expect(await deliverReleaseCopy("rel-1", deps(w))).toBe("sent");
    expect(w.sender.sent).toHaveLength(2);
    expect(await deliverReleaseCopy("rel-1", deps(w))).toBe("already_sent");
    expect(w.sender.sent).toHaveLength(2);
  });

  it("F-15 AC-025 a retry writes the same blob name and never a second copy", async () => {
    const w = await world();
    const puts: string[] = [];
    const store: AgreementStore = {
      ...w.store,
      put: async (name, bytes) => {
        puts.push(name);
        return w.store.put(name, bytes);
      },
    };
    const failingSend = {
      sendEmail: async () => ({ ok: false, reason: "unavailable" }),
    };
    await deliverReleaseCopy(
      "rel-1",
      deps(w, { store, email: failingSend }),
    ).catch(() => undefined);
    await deliverReleaseCopy("rel-1", deps(w, { store }));
    expect(puts).toEqual(["rel-1.pdf", "rel-1.pdf"]);
  });

  it("F-15 AC-041 nothing is logged and no error carries personal data", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (m) => vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const w = await world();
    const error = await deliverReleaseCopy(
      "rel-1",
      deps(w, {
        store: {
          ...w.store,
          put: async () => ({ ok: false, error: "unavailable" }),
        },
      }),
    ).catch((e: unknown) => e);
    await deliverReleaseCopy("rel-1", deps(w));
    const logged = JSON.stringify([
      ...spies.flatMap((s) => s.mock.calls),
      w.logs,
      (error as Error).message,
    ]);
    for (const secret of [
      "Sample Signer",
      "signer@example.com",
      "pet_only",
      "rules text",
    ]) {
      expect(logged).not.toContain(secret);
    }
  });
});
