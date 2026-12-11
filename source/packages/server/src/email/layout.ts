import { escapeHtml } from "@wcs/core";
import type { EmailLanguage, StudioSettings } from "@wcs/core";
import { EMAIL_COLORS } from "./markdown.js";

// The one layout of every email (F-09 AC-011): the studio name as the logo
// text, the body, and a footer with the studio's email, phone when set and
// site address. Inline styles only; no image, script or tracking pixel.

export interface EmailLayoutInput {
  readonly language: EmailLanguage;
  readonly subject: string;
  readonly bodyHtml: string;
  readonly bodyText: string;
  readonly studio: Pick<StudioSettings, "name" | "email" | "phone" | "siteUrl">;
}

export interface EmailLayout {
  readonly html: string;
  readonly text: string;
}

const FOOTER_STYLE = `margin:0 0 4px;font-family:'Nunito','Trebuchet MS',Arial,sans-serif;font-size:15px;line-height:1.5;color:${EMAIL_COLORS.barkSoft};`;
const FOOTER_LINK = `color:${EMAIL_COLORS.forest};text-decoration:underline;`;

export function renderEmailLayout(input: EmailLayoutInput): EmailLayout {
  const { studio } = input;
  const name = escapeHtml(studio.name);
  const email = escapeHtml(studio.email);
  const site = escapeHtml(studio.siteUrl);
  const phone = studio.phone.trim();
  const phoneLine =
    phone === "" ? "" : `<p style="${FOOTER_STYLE}">${escapeHtml(phone)}</p>`;
  const html =
    `<!DOCTYPE html>\n<html lang="${input.language}">\n<head>\n` +
    `<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n` +
    `<title>${escapeHtml(input.subject)}</title>\n</head>\n` +
    `<body style="margin:0;padding:0;background-color:${EMAIL_COLORS.cream};">\n` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${EMAIL_COLORS.cream};">\n<tr><td align="center" style="padding:24px 12px;">\n` +
    `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${EMAIL_COLORS.paper};border:1px solid ${EMAIL_COLORS.line};">\n` +
    `<tr><td style="padding:24px 32px;border-bottom:3px solid ${EMAIL_COLORS.rust};font-family:'Fraunces',Georgia,serif;font-size:26px;font-weight:700;color:${EMAIL_COLORS.rust};">${name}</td></tr>\n` +
    `<tr><td style="padding:28px 32px 12px;">\n${input.bodyHtml}</td></tr>\n` +
    `<tr><td style="padding:16px 32px 24px;border-top:1px solid ${EMAIL_COLORS.line};">\n` +
    `<p style="${FOOTER_STYLE}font-weight:700;">${name}</p>\n` +
    `<p style="${FOOTER_STYLE}"><a href="mailto:${email}" style="${FOOTER_LINK}">${email}</a></p>\n` +
    `${phoneLine}${phoneLine === "" ? "" : "\n"}` +
    `<p style="${FOOTER_STYLE}"><a href="${site}" style="${FOOTER_LINK}">${site}</a></p>\n` +
    `</td></tr>\n</table>\n</td></tr>\n</table>\n</body>\n</html>\n`;
  const footer = [
    studio.name,
    studio.email,
    ...(phone === "" ? [] : [phone]),
    studio.siteUrl,
  ];
  const text = `${studio.name}\n\n${input.bodyText}\n\n--\n${footer.join("\n")}\n`;
  return { html, text };
}
