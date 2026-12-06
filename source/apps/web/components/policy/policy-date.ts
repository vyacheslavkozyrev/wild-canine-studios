/**
 * The updated date of a policy version (its `updatedAt`) in the page's
 * language, as the version line shows it (F-06 AC-022): "December 2, 2026",
 * "2 de diciembre de 2026". Read in UTC, so the day never shifts with the
 * time zone of the build machine.
 */
export function formatPolicyDate(updatedAt: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(updatedAt));
}
