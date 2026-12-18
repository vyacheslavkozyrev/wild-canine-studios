import { describe, expect, it } from "vitest";
import { missingSignatures } from "../src/dashboard-signatures";
import type { BookingStatus, Release, SignerRole } from "../src/entities";

const at = (day: number) => new Date(Date.UTC(2026, 5, day, 17));

function booking(
  id: string,
  status: BookingStatus,
  agreedTime: Date | undefined,
  extra: { children?: string[]; adults?: string[] } = {},
) {
  return {
    id,
    status,
    ...(agreedTime ? { agreedTime } : {}),
    childrenFirstNames: extra.children ?? [],
    otherAdults: (extra.adults ?? []).map((email) => ({
      name: "Adult",
      email,
    })),
  };
}

function release(
  bookingId: string,
  role: SignerRole,
  email = "client@x.com",
): Release {
  return {
    id: `r-${bookingId}-${email}`,
    bookingId,
    signer: { name: "Signer", email, role },
    choice: "private",
    partnerSharing: { share: false },
    rulesAccepted: true,
    signedAt: at(1),
    textVersion: "v1",
    signedCopyBlob: "copy.pdf",
    changes: [],
  } as Release;
}

describe("F-23 missingSignatures", () => {
  it("F-23 AC-006 counts the missing signatures and shows none when complete", () => {
    const rows = missingSignatures(
      [
        booking("a", "confirmed", at(5), { adults: ["bo@x.com", "cy@x.com"] }),
        booking("b", "confirmed", at(6)),
        booking("c", "confirmed", at(7), { children: ["Kid"] }),
      ],
      [
        release("a", "client"),
        release("a", "other_adult", "bo@x.com"),
        release("b", "client"),
      ],
    );
    expect(rows.map((r) => [r.bookingId, r.missing])).toEqual([
      ["a", 1],
      ["c", 1],
    ]);
  });

  it("F-23 AC-007 lists awaiting-deposit and confirmed bookings soonest first, with no personal data", () => {
    const rows = missingSignatures(
      [
        booking("late", "confirmed", at(9)),
        booking("none", "awaiting_deposit", undefined),
        booking("soon", "awaiting_deposit", at(3)),
      ],
      [],
    );
    expect(rows.map((r) => r.bookingId)).toEqual(["soon", "late", "none"]);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual([
      "agreedTime",
      "bookingId",
      "missing",
    ]);
  });

  it("F-23 AC-008 skips complete, declined, cancelled and shot bookings", () => {
    const statuses: BookingStatus[] = [
      "requested",
      "declined",
      "cancelled_by_client",
      "cancelled_by_studio",
      "in_editing",
      "gallery_open",
      "delivered",
      "closed",
      "expired",
    ];
    const rows = missingSignatures(
      [
        ...statuses.map((s) => booking(s, s, at(5))),
        booking("done", "confirmed", at(5)),
      ],
      [release("done", "client")],
    );
    expect(rows).toEqual([]);
  });

  it("F-23 AC-009 gives an empty list when there is nothing to list", () => {
    expect(missingSignatures([], [])).toEqual([]);
  });
});
