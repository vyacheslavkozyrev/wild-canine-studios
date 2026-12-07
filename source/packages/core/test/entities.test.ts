import { describe, expectTypeOf, it } from "vitest";
import type {
  Booking,
  BookingStatus,
  BookingTerms,
  Cents,
  HolidayDate,
  Order,
  Payment,
  PaymentKind,
  Payout,
  Photo,
  PortfolioImage,
  PricingSettings,
  ReferralShare,
  Referrer,
  Release,
  Review,
  ReviewStatus,
  Service,
  SessionGallery,
  SignatureRequest,
} from "../src/index";

describe("F-04 entity types", () => {
  it("F-04 AC-001 exports a type for each entity of §3", () => {
    expectTypeOf<
      [Service, PricingSettings, Referrer, ReferralShare, Payout, HolidayDate]
    >().toBeArray();
    expectTypeOf<
      [Booking, Release, SignatureRequest, SessionGallery, Photo, Order]
    >().toBeArray();
    expectTypeOf<[Payment, Review, PortfolioImage]>().toBeArray();
  });

  it("F-11 AC-002 Booking carries its required terms, with money in cents", () => {
    expectTypeOf<Booking["terms"]>().toEqualTypeOf<BookingTerms>();
    type TermsOptional = undefined extends Booking["terms"] ? true : false;
    expectTypeOf<TermsOptional>().toEqualTypeOf<false>();
    type Money = "priceCents" | "depositCents" | "extraPhotoCents";
    expectTypeOf<BookingTerms[Money]>().toEqualTypeOf<Cents>();
  });

  it("F-04 AC-001 types every amount of money as cents", () => {
    expectTypeOf<Cents>().toEqualTypeOf<number>();
    type Settings = PricingSettings;
    expectTypeOf<
      Settings["depositCents" | "extraPhotoCents"]
    >().toEqualTypeOf<Cents>();
    expectTypeOf<Settings["restoringFeeCents"]>().toEqualTypeOf<Cents>();
    expectTypeOf<Service["priceCents"]>().toEqualTypeOf<Cents>();
    expectTypeOf<ReferralShare["amountCents"]>().toEqualTypeOf<Cents>();
    expectTypeOf<Payout["amountCents"]>().toEqualTypeOf<Cents>();
    expectTypeOf<Payment["amountCents"]>().toEqualTypeOf<Cents>();
    type Totals = Order["totals"];
    expectTypeOf<Totals[keyof Totals]>().toEqualTypeOf<Cents>();
  });

  it("F-04 AC-001 types every time as a Date or a calendar date passed in", () => {
    expectTypeOf<ReferralShare["earnedAt"]>().toEqualTypeOf<Date>();
    expectTypeOf<Payout["paidAt"]>().toEqualTypeOf<Date>();
    expectTypeOf<Payment["at"]>().toEqualTypeOf<Date>();
    expectTypeOf<Release["signedAt"]>().toEqualTypeOf<Date>();
    expectTypeOf<Photo["uploadedAt"]>().toEqualTypeOf<Date>();
    type Deadline = Booking["depositDeadline"];
    expectTypeOf<Deadline>().toEqualTypeOf<Date | undefined>();
    expectTypeOf<Booking["preferredTimes"]>().toEqualTypeOf<readonly Date[]>();
    type ClosesAt = SessionGallery["closesAt"];
    expectTypeOf<ClosesAt>().toEqualTypeOf<Date | undefined>();
    expectTypeOf<HolidayDate["date"]>().toEqualTypeOf<string>();
  });

  it("F-04 AC-002 Payment.kind is exactly deposit, balance, refund or restoring", () => {
    expectTypeOf<Payment["kind"]>().toEqualTypeOf<PaymentKind>();
    expectTypeOf<PaymentKind>().toEqualTypeOf<
      "deposit" | "balance" | "refund" | "restoring"
    >();
  });

  it("F-04 AC-002 Booking.status is exactly the states of US-006", () => {
    expectTypeOf<Booking["status"]>().toEqualTypeOf<BookingStatus>();
    expectTypeOf<BookingStatus>().toEqualTypeOf<
      | "requested"
      | "awaiting_deposit"
      | "declined"
      | "confirmed"
      | "cancelled_by_client"
      | "cancelled_by_studio"
      | "in_editing"
      | "gallery_open"
      | "delivered"
      | "closed"
      | "expired"
    >();
  });

  it("F-04 AC-002 Review.status is exactly invited, submitted, published or removed", () => {
    expectTypeOf<Review["status"]>().toEqualTypeOf<ReviewStatus>();
    expectTypeOf<ReviewStatus>().toEqualTypeOf<
      "invited" | "submitted" | "published" | "removed"
    >();
  });
});
