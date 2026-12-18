import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewForm } from "../components/review/review-form";
import { messageAt, renderInLocale } from "./intl-helpers";

// The review form (F-22 screens 01 to 03 and 07; AC-008, AC-012, AC-016, AC-017, AC-018,
// AC-021): the post body, the field errors by code, the rate-limit state, the honeypot.

vi.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const answer = vi.hoisted(() => ({
  status: 200,
  body: {} as unknown,
  headers: {} as Record<string, string>,
  calls: [] as { url: string; body: Record<string, unknown> }[],
}));

beforeEach(() => {
  answer.status = 200;
  answer.body = { status: "received" };
  answer.headers = {};
  answer.calls = [];
  vi.stubGlobal("fetch", (url: string, init: { body: string }) => {
    answer.calls.push({
      url,
      body: JSON.parse(init.body) as Record<string, unknown>,
    });
    return Promise.resolve(
      new Response(JSON.stringify(answer.body), {
        status: answer.status,
        headers: answer.headers,
      }),
    );
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const text = (
  locale: string,
  key: string,
  values: Record<string, string> = {},
) =>
  Object.entries(values).reduce(
    (out, [name, value]) => out.replace(`{${name}}`, value),
    String(messageAt(locale, `Review.form.${key}`)),
  );

function show(locale = "en") {
  renderInLocale(
    locale,
    <ReviewForm token="tok/1" formOpened="signed-stamp" language="en" />,
  );
}

function fillValid(locale = "en") {
  fireEvent.change(screen.getByLabelText(text(locale, "name")), {
    target: { value: "Sam O." },
  });
  fireEvent.click(
    screen.getByRole("radio", {
      name: text(locale, "ratingOption", { rating: "4" }),
    }),
  );
  fireEvent.change(screen.getByLabelText(text(locale, "text")), {
    target: { value: "Biscuit was nervous but Timofey was patient." },
  });
  fireEvent.click(screen.getByLabelText(text(locale, "adult")));
}

const send = (locale = "en") =>
  fireEvent.click(screen.getByRole("button", { name: text(locale, "send") }));

describe("F-22 review form", () => {
  it("F-22 AC-008 shows the fields, five stars with a text alternative and the policy link", () => {
    show();
    expect(screen.getByLabelText(text("en", "name"))).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(5);
    expect(
      screen.getByRole("radio", {
        name: text("en", "ratingOption", { rating: "5" }),
      }),
    ).toBeTruthy();
    expect(screen.getByLabelText(text("en", "discount"))).toBeTruthy();
    expect(screen.getByLabelText(text("en", "connected"))).toBeTruthy();
    expect(screen.getByLabelText(text("en", "adult"))).toBeTruthy();
    expect(
      screen
        .getAllByRole("link", { name: text("en", "policyLink") })[0]
        ?.getAttribute("href"),
    ).toBe("/policies/reviews");
  });

  it("F-22 AC-008 counts the characters of the text", () => {
    show();
    fireEvent.change(screen.getByLabelText(text("en", "text")), {
      target: { value: "Great!" },
    });
    expect(screen.getByText("6 / 2000")).toBeTruthy();
  });

  it("F-22 AC-017 posts the fields, the signed timestamp and the empty honeypot", async () => {
    show();
    fillValid();
    fireEvent.click(screen.getByLabelText(text("en", "discount")));
    send();
    await screen.findByRole("heading", { level: 1 });
    expect(answer.calls).toHaveLength(1);
    expect(answer.calls[0]?.url).toBe("/api/review/tok%2F1");
    expect(answer.calls[0]?.body).toEqual({
      rating: 4,
      text: "Biscuit was nervous but Timofey was patient.",
      shownName: "Sam O.",
      disclosures: { receivedDiscountOrGift: true, connectedToBusiness: false },
      language: "en",
      adultConfirmed: true,
      formOpened: "signed-stamp",
      website: "",
    });
  });

  it("F-22 AC-017 the honeypot is hidden from people and out of the tab order", () => {
    show();
    const trap = document.querySelector<HTMLInputElement>(
      "input[name='website']",
    );
    expect(trap?.tabIndex).toBe(-1);
    expect(trap?.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("F-22 AC-018 a received answer shows the thank-you page", async () => {
    show();
    fillValid();
    send();
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: String(messageAt("en", "Review.notices.received.title")),
      }),
    ).toBeTruthy();
  });

  it("F-22 AC-012 shows each refused field with its text by code and keeps the input", async () => {
    answer.status = 400;
    answer.body = { error: "invalid", code: "too_short", path: ["text"] };
    show();
    fillValid();
    send();
    expect(
      await screen.findByText(text("en", "errors.text.too_short")),
    ).toBeTruthy();
    expect(
      screen.getByText(
        text("en", "errors.summary").replace(/\{.*\}/, "1 field"),
      ),
    ).toBeTruthy();
    expect(
      (screen.getByLabelText(text("en", "name")) as HTMLInputElement).value,
    ).toBe("Sam O.");
    expect(
      (screen.getByLabelText(text("en", "text")) as HTMLTextAreaElement).value,
    ).toContain("Biscuit");
    expect(
      screen
        .getByRole("radio", {
          name: text("en", "ratingOption", { rating: "4" }),
        })
        .hasAttribute("checked") ||
        (
          screen.getByRole("radio", {
            name: text("en", "ratingOption", { rating: "4" }),
          }) as HTMLInputElement
        ).checked,
    ).toBe(true);
    expect(
      screen.getByLabelText(text("en", "text")).getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it.each([
    ["shownName", "required", "shownName"],
    ["rating", "invalid_rating", "rating"],
    ["adultConfirmed", "age_not_confirmed", "adultConfirmed"],
  ])("F-22 AC-012 names the %s error from the code %s", async (path, code) => {
    answer.status = 400;
    answer.body = { error: "invalid", code, path: [path] };
    show();
    fillValid();
    send();
    expect(
      await screen.findByText(text("en", `errors.${path}.${code}`)),
    ).toBeTruthy();
  });

  it("F-22 AC-012 an empty submit marks every failing field at once and posts nothing", () => {
    show();
    send();
    for (const [field, code] of [
      ["shownName", "required"],
      ["rating", "invalid_rating"],
      ["text", "required"],
      ["adultConfirmed", "age_not_confirmed"],
    ])
      expect(
        screen.getByText(text("en", `errors.${field}.${code}`)),
      ).toBeTruthy();
    expect(
      screen.getByText(
        text("en", "errors.summary").replace(/\{.*\}/, "4 fields"),
      ),
    ).toBeTruthy();
    expect(answer.calls).toHaveLength(0);
  });

  it.each([
    ["too short", "Great", "too_short"],
    ["too long", "x".repeat(2001), "too_long"],
  ])("F-22 AC-012 a text %s is marked before posting", (_name, value, code) => {
    show();
    fillValid();
    fireEvent.change(screen.getByLabelText(text("en", "text")), {
      target: { value },
    });
    send();
    expect(screen.getByText(text("en", `errors.text.${code}`))).toBeTruthy();
    expect(answer.calls).toHaveLength(0);
  });

  it("F-22 AC-021 speaks Spanish with the same fields", () => {
    show("es");
    expect(screen.getByLabelText(text("es", "name"))).toBeTruthy();
    expect(
      screen.getByRole("button", { name: text("es", "send") }),
    ).toBeTruthy();
  });

  it("F-22 AC-018 a refusal for too many tries disables Send with its reason", async () => {
    answer.status = 429;
    answer.body = { error: "too_many", retryAfterSeconds: 900 };
    answer.headers = { "Retry-After": "900" };
    show();
    fillValid();
    send();
    const reason = await screen.findByText(
      text("en", "limitedReason").replace(/\{.*\}/, "15 minutes"),
    );
    expect(reason).toBeTruthy();
    const button = screen.getByRole("button", { name: text("en", "send") });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute("aria-describedby")).toBe(reason.id);
    expect(
      (screen.getByLabelText(text("en", "name")) as HTMLInputElement).value,
    ).toBe("Sam O.");
  });

  it("F-22 AC-018 Send is on again when the wait has passed", async () => {
    answer.status = 429;
    answer.body = { error: "too_many", retryAfterSeconds: 0.05 };
    show();
    fillValid();
    send();
    await screen.findByText(
      text("en", "limitedReason").replace(/\{.*\}/, "1 minute"),
    );
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: text("en", "send"),
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
  });

  it("F-22 AC-018 shows the sending state with the button off", async () => {
    let release: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    show();
    fillValid();
    send();
    const button = await screen.findByRole("button", {
      name: text("en", "sending"),
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    release(Response.json({ status: "received" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: text("en", "sending") }),
      ).toBeNull(),
    );
  });

  it.each([
    [404, "invalid"],
    [409, "closed"],
  ])("F-22 AC-018 an answer %i shows the %s page", async (status, kind) => {
    answer.status = status;
    answer.body = { error: kind };
    show();
    fillValid();
    send();
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: String(messageAt("en", `Review.notices.${kind}.title`)),
      }),
    ).toBeTruthy();
  });

  it("F-22 AC-018 a failed send keeps the form and says so", async () => {
    answer.status = 503;
    answer.body = { error: "unavailable" };
    show();
    fillValid();
    send();
    expect(await screen.findByText(text("en", "unavailable"))).toBeTruthy();
    expect(
      (screen.getByLabelText(text("en", "name")) as HTMLInputElement).value,
    ).toBe("Sam O.");
  });

  it.each(["en", "es"])(
    "F-22 AC-016 shows the disclosure boxes, the no-dependence text and the policy link in %s",
    (locale) => {
      show(locale);
      const discount = screen.getByLabelText(text(locale, "discount"));
      const connected = screen.getByLabelText(text(locale, "connected"));
      expect(discount.getAttribute("type")).toBe("checkbox");
      expect(connected.getAttribute("type")).toBe("checkbox");
      expect(screen.getAllByText(text(locale, "noDependence")).length).toBe(1);
      expect(
        screen
          .getAllByRole("link", { name: text(locale, "policyLink") })[0]
          ?.getAttribute("href"),
      ).toBe("/policies/reviews");
    },
  );
});
