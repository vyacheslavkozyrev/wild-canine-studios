import type { Language, ReleaseChoice } from "./entities.js";
import { studioDateOf } from "./calendar.js";
import type { ReleaseDocument } from "./release-documents.js";
import { RELEASE_CHOICES } from "./release.js";

// The content of a signed copy (F-15 AC-025, AC-028) as data: the lines of the
// PDF in order. The renderer in `server` only draws them, so a layout change
// never changes what is signed. Pure: the signing time is the release's own.

/** A published policy text as it was signed. */
export interface SignedText {
  readonly version: string;
  readonly title: string;
  readonly markdown: string;
}

export type CopyLine =
  | { readonly kind: "title"; readonly text: string }
  | { readonly kind: "heading"; readonly text: string }
  | { readonly kind: "body"; readonly text: string }
  | {
      readonly kind: "option";
      readonly text: string;
      readonly marked: boolean;
    }
  | { readonly kind: "field"; readonly label: string; readonly text: string };

export interface ReleaseCopyContent {
  readonly language: Language;
  readonly lines: readonly CopyLine[];
}

interface Labels {
  readonly title: string;
  readonly choiceHeading: string;
  readonly choices: Readonly<Record<ReleaseChoice, string>>;
  readonly partnerHeading: string;
  readonly partnerYes: (name: string) => string;
  readonly partnerNo: string;
  readonly childLine: (names: string) => string;
  readonly signer: string;
  readonly role: string;
  readonly roles: Readonly<Record<ReleaseDocument["signer"]["role"], string>>;
  readonly typedName: string;
  readonly date: string;
  readonly releaseVersion: string;
  readonly rulesVersion: string;
}

const LABELS: Readonly<Record<Language, Labels>> = {
  en: {
    title: "Photo release",
    choiceHeading: "Choice made",
    choices: {
      private: "Private",
      pet_only: "Pet only",
      portfolio_only: "Portfolio only",
      full_promotion: "Full promotion",
    },
    partnerHeading: "Sharing with a partner",
    partnerYes: (name) => `Shared with a partner: ${name}`,
    partnerNo: "Not shared with a partner",
    childLine: (names) => `Child in the photos (first names): ${names}`,
    signer: "Signed by",
    role: "Role",
    roles: {
      client: "Client",
      parent_or_guardian: "Parent or legal guardian",
      other_adult: "Adult in the photos",
    },
    typedName: "Typed name (electronic signature)",
    date: "Date",
    releaseVersion: "Release text version",
    rulesVersion: "Session rules version",
  },
  es: {
    title: "Autorización de fotos",
    choiceHeading: "Opción elegida",
    choices: {
      private: "Privado",
      pet_only: "Solo la mascota",
      portfolio_only: "Solo portafolio",
      full_promotion: "Promoción completa",
    },
    partnerHeading: "Compartir con un socio",
    partnerYes: (name) => `Se comparte con un socio: ${name}`,
    partnerNo: "No se comparte con un socio",
    childLine: (names) => `Menor en las fotos (nombres de pila): ${names}`,
    signer: "Firmado por",
    role: "Calidad",
    roles: {
      client: "Cliente",
      parent_or_guardian: "Padre, madre o tutor legal",
      other_adult: "Adulto en las fotos",
    },
    typedName: "Nombre escrito (firma electrónica)",
    date: "Fecha",
    releaseVersion: "Versión del texto de la autorización",
    rulesVersion: "Versión de las reglas de la sesión",
  },
};

/**
 * The lines of the signed copy of `release` in `language`: title, the exact
 * release text, the four choices with the chosen one marked, the partner
 * sharing, the child line when it applies, the signer, role and date (Chicago),
 * and the versions. A copy of an adult has no rules line.
 */
export function releaseCopyContent(
  release: ReleaseDocument,
  booking: { readonly childrenFirstNames: readonly string[] },
  rulesText: SignedText,
  releaseText: SignedText,
  language: Language,
): ReleaseCopyContent {
  const t = LABELS[language];
  const date = studioDateOf(new Date(release.signedAt));
  const lines: CopyLine[] = [
    { kind: "title", text: t.title },
    { kind: "heading", text: releaseText.title },
    { kind: "body", text: releaseText.markdown },
    { kind: "heading", text: t.choiceHeading },
    ...RELEASE_CHOICES.map((choice): CopyLine => ({
      kind: "option",
      text: t.choices[choice],
      marked: choice === release.choice,
    })),
    { kind: "heading", text: t.partnerHeading },
    {
      kind: "option",
      text: release.partnerSharing.share
        ? t.partnerYes(release.partnerSharing.partnerName)
        : t.partnerNo,
      marked: release.partnerSharing.share,
    },
  ];
  if (
    release.signer.role === "parent_or_guardian" &&
    booking.childrenFirstNames.length > 0
  ) {
    lines.push({
      kind: "body",
      text: t.childLine(booking.childrenFirstNames.join(", ")),
    });
  }
  lines.push(
    { kind: "field", label: t.signer, text: release.signer.name },
    { kind: "field", label: t.typedName, text: release.signer.name },
    { kind: "field", label: t.role, text: t.roles[release.signer.role] },
    { kind: "field", label: t.date, text: date.ok ? date.value : "" },
    {
      kind: "field",
      label: t.releaseVersion,
      text: releaseText.version,
    },
  );
  if (release.signer.role !== "other_adult") {
    lines.push({
      kind: "field",
      label: t.rulesVersion,
      text: rulesText.version,
    });
  }
  return { language, lines };
}
