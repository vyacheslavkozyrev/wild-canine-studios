import { useTranslations } from "next-intl";
import { Prose } from "../prose/prose";
import type { HomeStep } from "./home-text";
import styles from "./home.module.css";

// "How it works" (F-06 AC-010, screens 01, 02): the four steps of the home
// file, numbered by the list itself; their amounts and periods were filled
// from the catalog when the page was built.
export function HowItWorks({ steps }: { steps: readonly HomeStep[] }) {
  const t = useTranslations("Home");
  return (
    <section className={styles.section} aria-labelledby="home-how">
      <p className={styles.eyebrow}>{t("howEyebrow")}</p>
      <h2 id="home-how" className={styles.heading}>
        {t("howHeading")}
      </h2>
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step.title} className={styles.step}>
            <h3 className={styles.stepTitle}>{step.title}</h3>
            <div className={styles.stepText}>
              <Prose markdown={step.text} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
