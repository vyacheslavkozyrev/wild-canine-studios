import { describe, expect, it } from "vitest";
import { compile, modules, resources, type ArmTemplate } from "./bicep";

const { template, parameters } = compile();

const found = modules(template).find((each) => each.name === "budget");
if (!found) throw new Error("module budget not found");
const passed = found.properties?.["parameters"] as Record<
  string,
  { value?: unknown }
>;
const nested = found.properties?.["template"] as ArmTemplate;
const budgets = resources(nested).filter(
  (each) => each.type === "Microsoft.Consumption/budgets",
);
const budget = budgets[0];
if (budgets.length !== 1 || !budget) throw new Error("one budget expected");

const toAlertEmail = ["[parameters('alertEmail')]"];
const notification = (threshold: number, thresholdType: string) => ({
  enabled: true,
  operator: "GreaterThanOrEqualTo",
  threshold,
  thresholdType,
  contactEmails: toAlertEmail,
});

describe("F-03 cost budget", () => {
  it("F-03 AC-045 a $50 monthly cost budget on the resource group", () => {
    expect(nested.parameters?.["amount"]).toMatchObject({
      type: "int",
      defaultValue: 50,
    });
    expect(passed).not.toHaveProperty("amount");
    expect(budget.name).toBe("[format('{0}-budget', parameters('prefix'))]");
    expect(budget).not.toHaveProperty("scope");
    expect(budget.properties).toMatchObject({
      amount: "[parameters('amount')]",
      category: "Cost",
      timeGrain: "Monthly",
    });
  });

  it("F-03 AC-045 the period starts on a fixed first of the month from the parameter file, never the deployment time", () => {
    expect(nested.parameters?.["startDate"]).toEqual({
      type: "string",
      metadata: expect.anything(),
    });
    expect(template.parameters?.["budgetStartDate"]).not.toHaveProperty(
      "defaultValue",
    );
    expect(passed["startDate"]?.value).toBe("[parameters('budgetStartDate')]");
    expect(budget.properties?.["timePeriod"]).toEqual({
      startDate: "[parameters('startDate')]",
    });
    const value = parameters["budgetStartDate"]?.value;
    expect(value).toMatch(/^\d{4}-\d{2}-01$/);
    // A real calendar date: it survives a round trip through Date unchanged.
    expect(new Date(`${String(value)}T00:00:00Z`).toISOString()).toBe(
      `${String(value)}T00:00:00.000Z`,
    );
    expect(JSON.stringify(template)).not.toContain("utcNow");
  });

  it("F-03 AC-045 alerts at 80% and 100% actual and 100% forecast go to the alert email parameter", () => {
    expect(budget.properties?.["notifications"]).toEqual({
      actual80: notification(80, "Actual"),
      actual100: notification(100, "Actual"),
      forecast100: notification(100, "Forecasted"),
    });
    expect(passed["alertEmail"]?.value).toBe("[parameters('alertEmail')]");
    expect(template.parameters?.["alertEmail"]).not.toHaveProperty(
      "defaultValue",
    );
    const outputs = template["outputs"] as Record<string, unknown>;
    expect(outputs).not.toHaveProperty("alertEmail");
  });
});
