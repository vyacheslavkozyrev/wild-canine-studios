import { useTranslations } from "next-intl";
import { renderMarkdown } from "../../content/render";
import styles from "./prose.module.css";

// The written text of a page, from a content file's Markdown (F-06 AC-030,
// AC-027). Rendered on the server at build time; raw HTML in the Markdown is
// off, so the only markup is the renderer's own.
// `file` names the content file in a render error.
export function Prose({ markdown, file }: { markdown: string; file?: string }) {
  const t = useTranslations("Prose");
  const html = renderMarkdown(markdown, {
    placeholderTag: t("placeholderTag"),
    file,
  });
  return (
    <div
      className={styles.prose}
      // The HTML comes from the site's own content files through markdown-it
      // with raw HTML off, so it holds no markup a content file wrote.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
