import { LAUNCH_SERVICES, type Service } from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  hashSigningToken,
  requestSession,
  seedContent,
  type Repositories,
  type SessionReceipt,
} from "@wcs/server";
import { setContentRepositories } from "../site/content";

// A booking waiting for its deposit, for the tests of the pay pages and of the
// Stripe webhook route (F-16): in-memory repositories and a fixed clock.

export const payNow = new Date("2026-12-10T15:00:00.000Z");
export const payToken = "tok_0123456789abcdefghijklmnopqrstuvwxyz-_AB";
const standard = (LAUNCH_SERVICES as readonly Service[]).find(
  (s) => s.availability !== "holiday",
) as Service;

export async function setupAwaitingDeposit(
  language: "en" | "es" = "en",
  deadline = "2026-12-12T15:00:00.000Z",
): Promise<{ repositories: Repositories; bookingId: string }> {
  const repositories = createMemoryRepositories();
  await seedContent(repositories, payNow.toISOString());
  setContentRepositories(repositories);
  const stored = await requestSession(
    {
      serviceId: standard.id,
      client: {
        name: "Ann Lee",
        email: "ann@example.com",
        phone: "+1 847 555 0100",
      },
      location: "Elm Park",
      pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
      preferredChoices: [{ date: "2026-12-20", band: "morning" }],
      language,
      adultConfirmed: true,
      rulesAccepted: true,
      rulesTextVersion: "v0.1",
      release: {
        choice: "pet_only",
        partnerSharing: { share: false },
        releaseTextVersion: "v0.1",
      },
      signature: { fullName: "Ann Lee", consent: true },
      childrenFirstNames: [],
      otherAdults: [],
    },
    {
      repositories,
      guard: createRequestGuard<SessionReceipt>(() => payNow),
      queue: createInMemoryReleaseCopyQueue(),
      address: "198.51.100.1",
      now: payNow,
    },
  );
  if (!stored.ok) throw new Error("setup");
  const list = await repositories.bookings.list();
  const booking = list.ok ? list.value[0] : undefined;
  if (booking === undefined) throw new Error("list");
  await repositories.bookings.put({
    ...booking,
    status: "awaiting_deposit",
    agreedTime: "2026-12-20T16:00:00.000Z",
    depositDeadline: deadline,
    payTokenHash: hashSigningToken(payToken),
  });
  return { repositories, bookingId: booking.id };
}
