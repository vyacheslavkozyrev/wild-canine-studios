import type { FormTexts } from "../components/book/form-types";

// The published rules and release the booking form tests share (F-15).
export const formTexts: FormTexts = {
  rules: {
    version: "v0.1",
    title: { en: "Session rules and safety", es: "Reglas de la sesión" },
    body: {
      en: "## Rules\n\nStay with your pet.",
      es: "## Reglas\n\nQuédese con su mascota.",
    },
  },
  release: {
    version: "v0.2",
    title: { en: "Photo release", es: "Autorización de fotos" },
    body: {
      en: "## Release\n\nAlways: no home address is published.",
      es: "## Autorización\n\nSiempre: no se publica la dirección.",
    },
  },
};
