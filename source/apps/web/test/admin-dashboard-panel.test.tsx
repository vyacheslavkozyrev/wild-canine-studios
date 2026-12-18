import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  MoreLine,
  Panel,
  PanelRow,
  PanelRows,
} from "../components/admin/dashboard/panel";
import { adminMessages, adminTranslator } from "../i18n/admin";

// The panel shell of the dashboard (F-23 screens 01 and 04).

afterEach(cleanup);

const t = adminTranslator();
const texts = adminMessages.Admin.Dashboard;

describe("F-23 AC-037 panel texts and structure", () => {
  it("F-23 AC-037 gives the panel a heading, a sub-line, a count a screen reader reads and its link", () => {
    render(
      <Panel
        id="requests"
        title={texts.panels.requests.title}
        result={{ ok: true, value: [1, 2, 3] }}
        count={(rows) => rows.length}
        subline={texts.panels.requests.subline}
        link={{ href: "/admin/requests", label: texts.panels.requests.link }}
      >
        {() => (
          <PanelRows>
            <PanelRow
              href="/admin/requests/b1"
              name="Maria G."
              subline="Standard"
              tag="Overdue"
              tone="error"
            />
          </PanelRows>
        )}
      </Panel>,
    );
    const region = screen.getByRole("region", {
      name: texts.panels.requests.title,
    });
    expect(
      within(region).getByRole("heading", {
        level: 2,
        name: texts.panels.requests.title,
      }),
    ).toBeDefined();
    expect(within(region).getByText("3 items")).toBeDefined();
    expect(
      within(region).getByText(texts.panels.requests.subline),
    ).toBeDefined();
    const name = within(region).getByRole("link", { name: "Maria G." });
    expect(name.getAttribute("href")).toBe("/admin/requests/b1");
    expect(within(region).getByText("Overdue")).toBeDefined();
    const link = within(region).getByRole("link", { name: "Open Requests →" });
    expect(link.getAttribute("href")).toBe("/admin/requests");
  });

  it("F-23 AC-037 reads a single item as singular", () => {
    render(
      <Panel
        id="p"
        title="One"
        result={{ ok: true, value: 1 }}
        count={(n) => n}
      >
        {() => null}
      </Panel>,
    );
    expect(screen.getByText("1 item")).toBeDefined();
  });

  it("F-23 AC-037 shows the empty message instead of the rows", () => {
    render(
      <Panel
        id="p"
        title="Requests"
        result={{ ok: true, value: [] as number[] }}
        count={(rows) => rows.length}
        isEmpty={(rows) => rows.length === 0}
        emptyMessage={texts.panels.requests.empty}
      >
        {() => <p>rows</p>}
      </Panel>,
    );
    expect(screen.getByText(texts.panels.requests.empty)).toBeDefined();
    expect(screen.queryByText("rows")).toBeNull();
  });
});

describe("F-23 AC-034 a failed panel", () => {
  it("F-23 AC-034 shows the code only with a Try again link and renders the other panels", () => {
    render(
      <>
        <Panel
          id="failed"
          title="Missing signatures"
          result={{ ok: false, error: "store_unavailable" }}
          count={() => 1}
        >
          {() => <p>never</p>}
        </Panel>
        <Panel id="fine" title="Requests" result={{ ok: true, value: "ok" }}>
          {(value) => <p>{value}</p>}
        </Panel>
      </>,
    );
    const failed = screen.getByRole("region", { name: "Missing signatures" });
    expect(within(failed).getByRole("alert").textContent).toContain(
      t("Dashboard.panel.error", { code: "store_unavailable" }),
    );
    expect(
      within(failed)
        .getByRole("link", { name: texts.panel.retry })
        .getAttribute("href"),
    ).toBe("/admin");
    expect(within(failed).queryByText("never")).toBeNull();
    expect(within(failed).queryByText("1")).toBeNull();
    expect(screen.getByText("ok")).toBeDefined();
  });
});

describe("F-23 AC-004 the more line", () => {
  it("F-23 AC-004 says how many more rows there are and shows nothing for none", () => {
    const { container, rerender } = render(<MoreLine count={5} />);
    expect(screen.getByText("and 5 more")).toBeDefined();
    rerender(<MoreLine count={0} />);
    expect(container.textContent).toBe("");
  });
});
