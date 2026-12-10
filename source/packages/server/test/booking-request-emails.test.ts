import { describe, expect, it } from "vitest";
import {
  LAUNCH_SERVICES,
  type BookingDocument,
  type HolidayDateDocument,
  type Service,
} from "@wcs/core";
import { sendRequestEmails, type EmailService } from "../src/index";
import { setup } from "./email-send-setup";

const [holiday, , standard] = LAUNCH_SERVICES as [Service, Service, Service];
const at = "2026-12-03T18:00:00.000Z";

const booking = (extra: Partial<BookingDocument> = {}): BookingDocument =>
  ({
    id: "b1",
    type: "booking",
    client: { name: "Maria Lopez", email: "maria@example.com", phone: "555" },
    pets: [{ name: "Biscuit", breed: "Lab", age: "3" }],
    serviceId: standard.id,
    language: "en",
    status: "requested",
    preferredChoices: [
      { date: "2026-12-12", band: "morning" },
      { date: "2026-12-13", band: "golden_hour" },
    ],
    ...extra,
  }) as unknown as BookingDocument;

const services = [standard, holiday];

describe("F-14 request emails", () => {
  it("F-14 AC-025 sends the receipt to the client in English and the notice to the studio", async () => {
    const { service, sender, memory } = await setup();
    await sendRequestEmails(booking(), services, {
      email: service,
      repositories: memory,
    });
    expect(sender.sent).toHaveLength(2);
    const [receipt, notice] = sender.sent;
    expect(receipt?.to).toBe("maria@example.com");
    expect(receipt?.text).toContain("Maria Lopez");
    expect(receipt?.text).toContain("Biscuit");
    expect(receipt?.text).toContain(standard.name.en);
    expect(receipt?.text).toContain("Saturday, December 12 (morning)");
    expect(receipt?.text).toContain("Sunday, December 13 (golden hour)");
    expect(notice?.to).not.toBe("maria@example.com");
    expect(notice?.text).toContain("Maria Lopez");
  });

  it("F-14 AC-025 writes the receipt in Spanish", async () => {
    const { service, sender, memory } = await setup();
    await sendRequestEmails(booking({ language: "es" }), services, {
      email: service,
      repositories: memory,
    });
    const receipt = sender.sent[0];
    expect(receipt?.text).toContain(standard.name.es);
    expect(receipt?.text).toContain("sábado, 12 de diciembre (por la mañana)");
  });

  it("F-14 AC-025 writes the date and time of a holiday slot", async () => {
    const { service, sender, memory } = await setup();
    const date: HolidayDateDocument = {
      id: "h1",
      type: "holidayDate",
      date: "2026-12-20",
      deliveryDate: "2026-12-23",
      published: true,
      version: 0,
      updatedAt: at,
      slots: [{ startTime: "10:00", endTime: "10:30", status: "held" }],
    };
    await memory.holidayDates.put(date);
    await sendRequestEmails(
      booking({
        serviceId: holiday.id,
        preferredChoices: undefined,
        holidaySlot: { holidayDateId: "h1", startTime: "10:00" },
      }),
      services,
      { email: service, repositories: memory },
    );
    expect(sender.sent[0]?.text).toContain("Sunday, December 20, 10:00 AM");
  });

  it("F-14 AC-026 an unconfigured send does not throw and logs key and outcome only", async () => {
    const { service, sender, logs, memory } = await setup({
      connection: undefined,
    });
    await expect(
      sendRequestEmails(booking(), services, {
        email: service,
        repositories: memory,
      }),
    ).resolves.toBeUndefined();
    expect(sender.sent).toHaveLength(0);
    expect(logs.map((l) => [l.key, l.outcome, l.errorKind])).toEqual([
      ["booking-received", "failed", "not_configured"],
      ["new-booking-request", "failed", "not_configured"],
    ]);
  });

  it("F-14 AC-026 a failing sender does not throw", async () => {
    const { service, memory } = await setup({
      createSender: () => ({
        send: () => Promise.reject(new Error("maria@example.com")),
      }),
    });
    await expect(
      sendRequestEmails(booking(), services, {
        email: service,
        repositories: memory,
      }),
    ).resolves.toBeUndefined();
  });

  it("F-14 AC-026 a service that throws does not fail the request", async () => {
    const { memory } = await setup();
    await expect(
      sendRequestEmails(booking(), services, {
        email: { sendEmail: () => Promise.reject(new Error("boom")) },
        repositories: memory,
      }),
    ).resolves.toBeUndefined();
  });

  it("F-14 AC-026 the studio notice is still sent when the receipt fails", async () => {
    const { memory } = await setup();
    const keys: string[] = [];
    await sendRequestEmails(booking(), services, {
      email: {
        sendEmail: (message: { key: string }) => {
          keys.push(message.key);
          return message.key === "booking-received"
            ? Promise.reject(new Error("boom"))
            : Promise.resolve({ ok: true });
        },
      } as unknown as EmailService,
      repositories: memory,
    });
    expect(keys).toEqual(["booking-received", "new-booking-request"]);
  });

  it("F-14 AC-028 the log lines hold no client data", async () => {
    const { service, logs, memory } = await setup();
    await sendRequestEmails(booking(), services, {
      email: service,
      repositories: memory,
    });
    const logged = JSON.stringify(logs);
    for (const secret of ["Maria", "maria@example.com", "Biscuit", "555"]) {
      expect(logged).not.toContain(secret);
    }
  });
});
