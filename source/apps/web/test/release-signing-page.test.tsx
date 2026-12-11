import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { LAUNCH_SERVICES, type Service } from "@wcs/core";
import {
  createInMemoryReleaseCopyQueue,
  createMemoryRepositories,
  createRequestGuard,
  requestSession,
  seedContent,
  type AdultSigningLink,
  type SessionReceipt,
} from "@wcs/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SigningPage, {
  generateMetadata,
} from "../app/[locale]/release/[token]/page";
import { SigningForm } from "../components/release/signing-form";
import nextConfig from "../next.config";
import { setContentRepositories } from "../site/content";
import { messageAt, renderInLocale } from "./intl-helpers";

// The signing page of another adult (F-15 AC-018, AC-020, AC-022, AC-023,
// AC-043): over in-memory repositories and a fixed clock.

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh }),
}));
vi.mock("next/headers", () => ({
  headers: () =>
    Promise.resolve(new Headers({ "x-forwarded-for": "203.0.113.9" })),
}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (read: () => Promise<unknown>) => read,
}));
vi.mock(
  "next-intl/server",
  async () => (await import("./intl-helpers")).intlServer,
);

const now = new Date("2026-12-10T15:00:00.000Z");
const standard = (LAUNCH_SERVICES as readonly Service[]).find(
  (s) => s.availability !== "holiday",
) as Service;
let adults: readonly AdultSigningLink[] = [];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  const repositories = createMemoryRepositories();
  await seedContent(repositories, now.toISOString());
  setContentRepositories(repositories);
  const stored = await requestSession(
    {
      serviceId: standard.id,
      client: {
        name: "Maya Lee",
        email: "maya@example.com",
        phone: "+1 847 555 0100",
      },
      location: "Elm Park",
      pets: [{ name: "Rex", breed: "Beagle", age: "3" }],
      preferredChoices: [
        { date: "2026-12-21", band: "morning" },
        { date: "2026-12-20", band: "morning" },
      ],
      language: "en",
      adultConfirmed: true,
      rulesAccepted: true,
      rulesTextVersion: "v0.1",
      release: {
        choice: "pet_only",
        partnerSharing: { share: false },
        releaseTextVersion: "v0.1",
      },
      signature: { fullName: "Maya Lee", consent: true },
      childrenFirstNames: [],
      otherAdults: [{ name: "Dana Miller", email: "dana@example.com" }],
    },
    {
      repositories,
      guard: createRequestGuard<SessionReceipt>(() => now),
      queue: createInMemoryReleaseCopyQueue(),
      address: "198.51.100.1",
      now,
      onStored: (_booking, links) => {
        adults = links;
      },
    },
  );
  if (!stored.ok) throw new Error("setup");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  refresh.mockClear();
});

const text = (locale: string, key: string) =>
  String(messageAt(locale, `Signing.${key}`));

async function renderPage(locale: string, token: string) {
  const ui = await SigningPage({
    params: Promise.resolve({ locale, token }),
  });
  return renderInLocale(locale, ui);
}

const token = () => adults[0]?.token ?? "";

describe("F-15 the signing page", () => {
  it("F-15 AC-018 shows the service, the first name, the sessions, the release text and four unchosen choices", async () => {
    await renderPage("en", token());
    expect(
      screen.getByRole("heading", { name: text("en", "title") }),
    ).toBeTruthy();
    expect(screen.getByText(/Maya invited you/)).toBeTruthy();
    expect(screen.getByText(standard.name.en, { exact: false })).toBeTruthy();
    expect(screen.getByText("Session: Dec 20 or Dec 21")).toBeTruthy();
    const group = screen.getByRole("group", {
      name: new RegExp(String(messageAt("en", "Booking.release.choiceLegend"))),
    });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(4);
    expect(radios.every((radio) => !(radio as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(
      (screen.getByRole("checkbox", { name: /Also share/ }) as HTMLInputElement)
        .checked,
    ).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: /Read the full photo release/ }),
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/maya@example|Elm Park|Dana/);
  });

  it("F-15 AC-018 is not indexed, sends no referrer and is never cached", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "es", token: "t" }),
    });
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.referrer).toBe("no-referrer");
    expect(JSON.stringify(meta)).not.toContain('"t"');
    const rules = await nextConfig.headers?.();
    const rule = rules?.find((r) => r.source.includes("/release/"));
    const keys = Object.fromEntries(
      (rule?.headers ?? []).map((h) => [h.key, h.value]),
    );
    // Next's matcher reads this as /release/<token> and /es/release/<token>
    // (and no other path): an optional "es" segment, then the fixed route.
    expect(rule?.source).toBe("/:locale(es)?/release/:token");
    expect(keys).toMatchObject({
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    });
  });

  it.each(["unknown", ""])(
    "F-15 AC-020 shows the one closed page for the token %j",
    async (value) => {
      await renderPage("en", value);
      expect(
        screen.getByRole("heading", { name: text("en", "closedTitle") }),
      ).toBeTruthy();
      expect(screen.queryByRole("radio")).toBeNull();
    },
  );

  it.each(["en", "es"])(
    "F-15 AC-043 %s: every field has a visible label, the choices a legend and the texts the message file's",
    async (locale) => {
      await renderPage(locale, token());
      const tr = (key: string) =>
        String(messageAt(locale, `Booking.release.${key}`));
      expect(
        screen.getByLabelText(new RegExp(tr("signatureLabel"))),
      ).toBeTruthy();
      expect(
        screen.getByLabelText(new RegExp(text(locale, "consentLabel"))),
      ).toBeTruthy();
      expect(
        screen.getByLabelText(new RegExp(tr("partnerLabel").slice(0, 12))),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: text(locale, "send") }),
      ).toBeTruthy();
      expect(screen.getByRole("group")).toBeTruthy();
    },
  );
});

const props = {
  token: "tok",
  clientFirstName: "Maya",
  serviceName: "Standard",
  sessionDates: ["2026-12-20"],
  release: { version: "v0.1", title: "Release", body: "Text" },
  email: "info@example.com",
};

const answer = (status: number, body: unknown) =>
  vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    ),
  );

function fill(choice = "Portfolio only") {
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(choice) }));
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Dana Miller" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /18 or older/ }));
}

describe("F-15 signing the release", () => {
  it("F-15 AC-019 AC-023 posts the choice and the typed name without cookies, then thanks the adult with the choice", async () => {
    const fetchMock = answer(200, {
      language: "en",
      choice: "portfolio_only",
      partnerSharing: { share: false },
    });
    vi.stubGlobal("fetch", fetchMock);
    renderInLocale("en", <SigningForm {...props} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Sign the release" }));
    await screen.findByRole("heading", { name: "Thank you, Dana" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/release/tok");
    expect(init.credentials).toBe("omit");
    expect(JSON.parse(String(init.body))).toEqual({
      choice: "portfolio_only",
      partnerSharing: { share: false },
      fullName: "Dana Miller",
      consent: true,
      textVersion: "v0.1",
    });
    expect(screen.getByText(/PDF copy is on its way/)).toBeTruthy();
    expect(screen.getByText("Portfolio only")).toBeTruthy();
    expect(screen.getByText(/info@example.com/)).toBeTruthy();
  });

  it("F-15 AC-019 sends the partner name when the partner box is ticked", async () => {
    const fetchMock = answer(200, {
      choice: "private",
      partnerSharing: { share: true, partnerName: "Shelter" },
    });
    vi.stubGlobal("fetch", fetchMock);
    renderInLocale("en", <SigningForm {...props} />);
    fill("Private");
    fireEvent.click(screen.getByRole("checkbox", { name: /Also share/ }));
    fireEvent.change(screen.getByLabelText(/Partner or shelter name/), {
      target: { value: "Shelter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign the release" }));
    await screen.findByRole("heading", { level: 1, name: /Thank you/ });
    const init = (
      fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    )[1];
    expect(JSON.parse(String(init.body)).partnerSharing).toEqual({
      share: true,
      partnerName: "Shelter",
    });
    expect(screen.getByText(/Shelter/, { selector: "p" })).toBeTruthy();
  });

  it("F-15 AC-019 AC-043 puts a refusal beside its field, focuses it and keeps what was typed", async () => {
    vi.stubGlobal(
      "fetch",
      answer(400, { error: "release_choice_required", path: ["choice"] }),
    );
    renderInLocale("es", <SigningForm {...props} />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Dana Miller" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Firmar la autorización" }),
    );
    const message = await screen.findByText("Elija una opción.", {
      exact: false,
    });
    const first = screen.getAllByRole("radio")[0] as HTMLInputElement;
    expect(first.getAttribute("aria-invalid")).toBe("true");
    expect(first.getAttribute("aria-describedby")).toBe(message.id);
    await waitFor(() => expect(document.activeElement).toBe(first));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(
      "Dana Miller",
    );
  });

  it.each([
    ["fullName", "Escriba su nombre (mínimo 2 caracteres)."],
    ["consent", "Marque para firmar."],
  ])("F-15 AC-043 shows the %s message in Spanish", async (field, message) => {
    vi.stubGlobal("fetch", answer(400, { error: "required", path: [field] }));
    renderInLocale("es", <SigningForm {...props} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Firmar la autorización" }),
    );
    expect(await screen.findByText(message, { exact: false })).toBeTruthy();
  });

  it("F-15 AC-020 AC-022 shows the closed page when the link closed meanwhile (410), as the second tab sees it", async () => {
    vi.stubGlobal("fetch", answer(410, { error: "closed" }));
    renderInLocale("en", <SigningForm {...props} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Sign the release" }));
    await screen.findByRole("heading", { name: text("en", "closedTitle") });
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it.each([
    [409, { error: "text_changed" }, "The photo release was updated"],
    [429, { error: "rate_limited" }, "Too many requests"],
    [503, { error: "unavailable" }, "We could not save your signature."],
  ])(
    "F-15 AC-019 answers %s with a message and keeps the form",
    async (status, body, shown) => {
      vi.stubGlobal("fetch", answer(status, body));
      renderInLocale("en", <SigningForm {...props} />);
      fill();
      fireEvent.click(screen.getByRole("button", { name: "Sign the release" }));
      expect(await screen.findByText(shown, { exact: false })).toBeTruthy();
      expect(screen.getAllByRole("radio")).toHaveLength(4);
      expect(refresh).toHaveBeenCalledTimes(status === 409 ? 1 : 0);
    },
  );

  it("F-15 AC-019 reports a network failure and sends one request at a time", async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error("offline")));
    vi.stubGlobal("fetch", fetchMock);
    renderInLocale("en", <SigningForm {...props} />);
    fill();
    const send = screen.getByRole("button", { name: "Sign the release" });
    fireEvent.click(send);
    fireEvent.click(send);
    expect(
      await screen.findByText("We could not save your signature.", {
        exact: false,
      }),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
