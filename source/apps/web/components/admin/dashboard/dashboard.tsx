import type { DashboardView } from "@wcs/server";
import Link from "next/link";
import { adminSections, sectionMessageKey } from "../../../admin/sections";
import { adminTranslator } from "../../../i18n/admin";
import styles from "./dashboard.module.css";
import { PaymentsPanel } from "./payments-panel";
import {
  ClosingPanel,
  DeletingPanel,
  MissingSignaturesPanel,
  ReferralsPanel,
  RequestsPanel,
  ReviewsPanel,
  StatesPanel,
  ToDeliverPanel,
  UpcomingPanel,
  WaitingPanel,
} from "./panels";

/** The links below the panels: every section but the dashboard, in order. */
export const dashboardShortcuts = adminSections.filter(
  (section): section is Exclude<typeof section, { id: "dashboard" }> =>
    section.id !== "dashboard",
);

// The dashboard (F-08 AC-023, AC-024; F-23 screens 01 to 04): the greeting
// with the owner's first name, or "Hello" alone without one, the panels in a
// grid (one column below 1024 px) and the "Go to" row of links to the other
// sections (AC-036). A section not built yet still opens its page.
export function Dashboard({
  firstName,
  view,
}: {
  firstName: string | null;
  view: DashboardView;
}) {
  const t = adminTranslator();
  return (
    <>
      <h1 className={styles.greeting}>
        {firstName === null
          ? t("Dashboard.greetingNoName")
          : t("Dashboard.greeting", { name: firstName })}
      </h1>
      <p className={styles.intro}>{t("Dashboard.intro")}</p>
      <div className={styles.states}>
        <StatesPanel result={view.stateCounts} />
      </div>
      <div className={styles.panels}>
        <RequestsPanel result={view.requests} />
        <UpcomingPanel result={view.upcoming} />
        <MissingSignaturesPanel result={view.missingSignatures} />
        <ToDeliverPanel result={view.toDeliver} />
        <WaitingPanel result={view.waiting} />
        <PaymentsPanel result={view.payments} />
        <ReferralsPanel result={view.referrals} />
        <ReviewsPanel result={view.reviewsWaiting} />
        <ClosingPanel result={view.galleriesClosing} />
        <DeletingPanel result={view.photosBeingDeleted} />
      </div>
      <nav className={styles.goTo} aria-labelledby="go-to-heading">
        <h2 className={styles.goToTitle} id="go-to-heading">
          {t("Dashboard.goTo")}
        </h2>
        <ul className={styles.goToList}>
          {dashboardShortcuts.map((section) => (
            <li key={section.id}>
              <Link className={styles.goToLink} href={section.path}>
                {t(sectionMessageKey(section.id))}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
