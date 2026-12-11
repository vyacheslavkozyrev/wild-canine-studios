import { releaseCopyContent, signedCopyBlobName } from "@wcs/core";
import type { PolicyId, ReleaseDocument, SignedText } from "@wcs/core";
import type { EmailService } from "../email/send.js";
import type { Repositories } from "../repositories/types.js";
import type { AgreementStore } from "./agreement-store.js";
import { renderReleaseCopy } from "./render-pdf.js";

// The delivery of a signed copy (F-15 AC-025, AC-026, AC-027, AC-041): load the
// release and its booking, draw the PDF, store it under the release's blob
// name, email it to the signer and mark the copy sent. A step that fails throws
// a `DeliverCopyError` so the queue retries the message; every step is safe to
// repeat. The error carries a step name only, never a name, email, choice,
// text or storage message.
//
// The send comes before the mark (AC-026), so a failure at `mark_sent` makes
// the retry email the copy again: delivery is at least once, and a lost copy
// is worse than a second identical one. The mark stops every later retry.

export type DeliverCopyStep =
  | "load_release"
  | "load_booking"
  | "load_texts"
  | "render"
  | "store"
  | "send"
  | "mark_sent";

export class DeliverCopyError extends Error {
  readonly step: DeliverCopyStep;
  constructor(step: DeliverCopyStep) {
    super(`release copy failed at ${step}`);
    this.name = "DeliverCopyError";
    this.step = step;
  }
}

export interface DeliverCopyDeps {
  readonly repositories: Repositories;
  readonly store: AgreementStore;
  readonly email: Pick<EmailService, "sendEmail">;
  /** The clock, passed in. */
  readonly now: () => Date;
}

export type DeliverCopyResult = "sent" | "already_sent";

const ATTACHMENT_NAME = "signed-photo-release.pdf";

async function step<T>(name: DeliverCopyStep, run: () => Promise<T>) {
  try {
    return await run();
  } catch {
    throw new DeliverCopyError(name);
  }
}

async function signedText(
  repositories: Repositories,
  policyId: PolicyId,
  version: string,
  language: "en" | "es",
): Promise<SignedText | null> {
  const found = await repositories.policyVersions.get(policyId, version);
  if (!found.ok) throw new Error("unavailable");
  if (found.value === null) return null;
  return {
    version: found.value.version,
    title: found.value.title[language],
    markdown: found.value.body[language],
  };
}

async function texts(
  repositories: Repositories,
  release: ReleaseDocument,
  language: "en" | "es",
) {
  const [releaseText, rulesText] = await Promise.all([
    signedText(repositories, "release", release.textVersion, language),
    signedText(repositories, "rules", release.rulesTextVersion, language),
  ]);
  if (releaseText === null) throw new Error("missing");
  // An adult who only signs the release accepted no rules; the copy omits them.
  if (rulesText === null && release.signer.role !== "other_adult") {
    throw new Error("missing");
  }
  return {
    releaseText,
    rulesText: rulesText ?? { version: "", title: "", markdown: "" },
  };
}

export async function deliverReleaseCopy(
  releaseId: string,
  deps: DeliverCopyDeps,
): Promise<DeliverCopyResult> {
  const { repositories } = deps;
  const release = await step("load_release", async () => {
    const found = await repositories.releases.get(releaseId);
    if (!found.ok || found.value === null) throw new Error("missing");
    return found.value;
  });
  if (release.copySentAt !== undefined) return "already_sent";

  const booking = await step("load_booking", async () => {
    const found = await repositories.bookings.get(release.bookingId);
    if (!found.ok || found.value === null) throw new Error("missing");
    return found.value;
  });
  const language = booking.language;
  const signed = await step("load_texts", () =>
    texts(repositories, release, language),
  );
  const bytes = await step("render", () =>
    renderReleaseCopy(
      releaseCopyContent(
        release,
        booking,
        signed.rulesText,
        signed.releaseText,
        language,
      ),
    ),
  );
  await step("store", async () => {
    const stored = await deps.store.put(signedCopyBlobName(release.id), bytes);
    if (!stored.ok) throw new Error("unavailable");
  });
  await step("send", async () => {
    const petName = booking.pets[0]?.name;
    const sent = await deps.email.sendEmail({
      key: "release-copy",
      language,
      to: release.signer.email,
      data: {
        clientName: release.signer.name,
        ...(petName !== undefined && { petName }),
      },
      attachments: [
        {
          name: ATTACHMENT_NAME,
          contentType: "application/pdf",
          content: bytes,
        },
      ],
    });
    if (!sent.ok) throw new Error("unavailable");
  });
  await step("mark_sent", async () => {
    const marked = await repositories.releases.markCopySent(
      release.id,
      deps.now().toISOString(),
    );
    if (!marked.ok || marked.value === null) throw new Error("unavailable");
  });
  return "sent";
}
