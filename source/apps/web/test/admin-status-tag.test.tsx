import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { BookingStatus } from "@wcs/core";
import { StatusTag } from "../components/admin/bookings/status-tag";

const toneOf = (status: BookingStatus) => {
  const { unmount } = render(<StatusTag status={status} />);
  const tag = screen.getByText(/\S/);
  const classes = tag.className;
  unmount();
  return classes;
};

describe("F-16 booking status tag", () => {
  it("F-16 AC-001 gives waiting, active, ended and closed statuses different colour classes", () => {
    const tones = [
      "requested",
      "awaiting_deposit",
      "confirmed",
      "cancelled_by_studio",
      "expired",
    ].map((status) => toneOf(status as BookingStatus));
    expect(new Set(tones).size).toBe(tones.length);
  });

  it("F-16 AC-001 shows declined and both cancellations in the same ended colour", () => {
    expect(toneOf("declined")).toBe(toneOf("cancelled_by_client"));
    expect(toneOf("declined")).toBe(toneOf("cancelled_by_studio"));
  });
});
