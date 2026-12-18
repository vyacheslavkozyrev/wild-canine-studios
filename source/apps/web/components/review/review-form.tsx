// The review form slot (F-22 screens 01 to 03 and 07): T018 builds the form here. Until
// then the open link shows an empty card, so the page already has its place for it.
export function ReviewForm({
  formOpened,
  language,
}: {
  formOpened: string;
  language: "en" | "es";
}) {
  return <section data-form-opened={formOpened} data-language={language} />;
}
