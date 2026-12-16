import type { GalleryPageView } from "@wcs/server";
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderInLocale } from "./intl-helpers";
import { GalleryView } from "../components/gallery/gallery-view";

// F-18 AC-033: what the server component hands to the client component.

const grid = vi.hoisted(() => ({ props: undefined as unknown }));

vi.mock("../components/gallery/photo-grid", () => ({
  PhotoGrid: (props: unknown) => {
    grid.props = props;
    return null;
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
}));
vi.mock("../i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
}));

afterEach(cleanup);

describe("F-18 the gallery view props", () => {
  it("F-18 AC-033 hands the grid only ids and sizes, never a read link", () => {
    const view: GalleryPageView = {
      firstName: "Sam",
      serviceName: "Standard session",
      photoCount: 25,
      language: "en",
      closesAt: "2027-03-04T05:59:00.000Z",
      closesOn: "x",
      photos: [
        {
          id: "p1",
          previewUrl: "https://blob.example/secret?sig=x",
          width: 10,
          height: 8,
          selected: false,
        },
        {
          id: "p2",
          previewUrl: "https://blob.example/secret2?sig=x",
          selected: false,
        },
      ],
      total: 2,
      selection: {
        chosenPhotoIds: [],
        selectedCount: 0,
        includedCount: 25,
        extraCount: 0,
        extraPhotoCents: 1000,
        missing: 25,
        lines: [],
        totals: {
          serviceCents: 0,
          referralDiscountCents: 0,
          depositCreditedCents: 0,
          extrasCents: 0,
          balanceCents: 0,
        },
        payable: "pay",
        balanceCents: 0,
        orderStatus: "selecting",
        sessionVoid: false,
      },
      delivery: {
        delivered: false,
        deliveredPhotoIds: [],
        deliveredCount: 0,
        zipState: "none",
      },
      page: { offset: 0, limit: 12 },
    };
    renderInLocale(
      "en",
      <GalleryView view={view} token="t" advice="" pageNumber={1} />,
    );
    const sent = JSON.stringify(grid.props);
    expect(sent).not.toContain("secret");
    expect(sent).not.toContain("previewUrl");
    expect(JSON.parse(sent).photos).toEqual([
      { id: "p1", width: 10, height: 8 },
      { id: "p2" },
    ]);
  });
});
