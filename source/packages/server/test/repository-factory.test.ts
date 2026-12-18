import { describe, expect, it } from "vitest";
import { cosmosSettingsFromEnv, repositoriesFromEnv } from "../src/index";
import { emulatorOnly } from "./cosmos/emulator-only";

// No real key appears here: the value below only stands in for one, so the
// tests can check that an error never repeats it (F-07 AC-009).
const STAND_IN = "stand-in-value-not-a-key";

const azure = {
  COSMOS_ENDPOINT: "https://wcs-cosmos.documents.azure.com:443/",
  COSMOS_DATABASE: "wcs",
  AZURE_CLIENT_ID: "00000000-0000-0000-0000-000000000000",
};
const emulator = {
  COSMOS_ENDPOINT: "http://localhost:8081",
  COSMOS_DATABASE: "wcs",
  COSMOS_KEY: STAND_IN,
};

describe("F-07 AC-009 Cosmos DB settings from the environment", () => {
  it("F-07 AC-009 uses the managed identity by default", () => {
    expect(cosmosSettingsFromEnv(azure)).toEqual({
      endpoint: azure.COSMOS_ENDPOINT,
      host: "wcs-cosmos.documents.azure.com",
      database: "wcs",
      auth: { kind: "managedIdentity", clientId: azure.AZURE_CLIENT_ID },
    });
  });

  it("F-07 AC-009 uses the Azure CLI sign-in only when COSMOS_AUTH opts in", () => {
    expect(
      cosmosSettingsFromEnv({
        COSMOS_ENDPOINT: azure.COSMOS_ENDPOINT,
        COSMOS_DATABASE: "wcs",
        COSMOS_AUTH: "azure-cli",
      }),
    ).toEqual({
      endpoint: azure.COSMOS_ENDPOINT,
      host: "wcs-cosmos.documents.azure.com",
      database: "wcs",
      auth: { kind: "azureCli" },
    });
  });

  it.each([
    ["localhost", "http://localhost:8081"],
    ["127.0.0.1", "https://127.0.0.1:8081/"],
  ])("F-07 AC-009 accepts a key for the emulator on %s", (host, endpoint) => {
    expect(
      cosmosSettingsFromEnv({ ...emulator, COSMOS_ENDPOINT: endpoint }),
    ).toEqual({
      endpoint,
      host,
      database: "wcs",
      auth: { kind: "emulatorKey", key: STAND_IN },
    });
  });

  const refused: readonly [
    string,
    Record<string, string | undefined>,
    string,
  ][] = [
    [
      "no endpoint",
      { ...azure, COSMOS_ENDPOINT: undefined },
      "COSMOS_ENDPOINT",
    ],
    ["an empty endpoint", { ...azure, COSMOS_ENDPOINT: "" }, "COSMOS_ENDPOINT"],
    [
      "an endpoint that is not a URL",
      { ...azure, COSMOS_ENDPOINT: "wcs" },
      "COSMOS_ENDPOINT",
    ],
    [
      "no database",
      { ...azure, COSMOS_DATABASE: undefined },
      "COSMOS_DATABASE",
    ],
    [
      "an empty database",
      { ...azure, COSMOS_DATABASE: " " },
      "COSMOS_DATABASE",
    ],
    [
      "no client id and no key",
      { ...azure, AZURE_CLIENT_ID: "" },
      "AZURE_CLIENT_ID",
    ],
    [
      "a sign-in other than azure-cli",
      { ...azure, COSMOS_AUTH: STAND_IN },
      "COSMOS_AUTH",
    ],
    [
      "the Azure CLI sign-in beside an emulator key",
      { ...emulator, COSMOS_AUTH: "azure-cli" },
      "COSMOS_AUTH",
    ],
    [
      "a key for an Azure endpoint",
      { ...azure, COSMOS_KEY: STAND_IN },
      "COSMOS_KEY",
    ],
    [
      "a key for a host that only starts like localhost",
      { ...emulator, COSMOS_ENDPOINT: "https://localhost.example.com" },
      "COSMOS_KEY",
    ],
  ];

  it.each(refused)(
    "F-07 AC-009 refuses %s with an error naming the variable, not a value",
    (_case, env, variable) => {
      let message = "";
      try {
        cosmosSettingsFromEnv(env);
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message).toContain(variable);
      expect(message).not.toContain(STAND_IN);
      expect(message).not.toContain(azure.AZURE_CLIENT_ID);
    },
  );
});

describe("F-07 AC-009 repositories from the environment", () => {
  it.each([
    ["the managed identity", azure, "wcs-cosmos.documents.azure.com"],
    [
      "the Azure CLI sign-in",
      { ...azure, AZURE_CLIENT_ID: "", COSMOS_AUTH: "azure-cli" },
      "wcs-cosmos.documents.azure.com",
    ],
    ["the emulator key", emulator, "localhost"],
  ])(
    "F-07 AC-009 builds every repository with %s, without a request",
    (_case, env, host) => {
      const built = repositoriesFromEnv(env);
      expect(built.host).toBe(host);
      expect(Object.keys(built.repositories).sort()).toEqual([
        "bookings",
        "emailTemplates",
        "galleries",
        "holidayDates",
        "orders",
        "pageTexts",
        "payments",
        "payouts",
        "photos",
        "policyVersions",
        "portfolioFilters",
        "portfolioPhotos",
        "pricingSettings",
        "referralShares",
        "referredBookings",
        "referrers",
        "releases",
        "reviews",
        "services",
        "signatureRequests",
        "studioSettings",
      ]);
    },
  );

  it("F-07 AC-009 refuses a missing variable before building anything", () => {
    expect(() => repositoriesFromEnv({})).toThrow("COSMOS_ENDPOINT");
  });
});

describe("F-07 AC-010 the emulator run refuses a real account", () => {
  it("F-07 AC-010 accepts the emulator", () => {
    expect(emulatorOnly(emulator)).toBe(emulator);
  });

  it("F-07 AC-010 refuses the managed identity, a real account", () => {
    expect(() => emulatorOnly(azure)).toThrow("local emulator");
  });
});
