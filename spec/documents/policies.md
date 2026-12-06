# WildCaNineStudios — Policies (draft texts)

Status: **draft v0.1 (2026-12-02), written by Claude from `idea.md` decisions 1–38. Not legal advice and not reviewed by an attorney.** An attorney reviews every text before launch (idea decision 38). The site shows these texts (English, then Spanish), and each signature records the version signed (`architecture.md` decision 11).

The texts are policy versions in the database (Cosmos DB, `architecture.md` decision 30, F-07): each version holds both languages, a `status` (`draft`, `published` or `retired`) and a separate `legalReview` (`pending` until the attorney's review, then `reviewed`); a published version is never edited, a change of wording or of a number is a new version, and a signed release keeps pointing at the version it was signed under. The launch texts are seeded as `v0.1`, `published`, `pending` from the seed files, one per policy and language: `source/packages/server/seed/content/en/policies/<id>.md` and `seed/content/es/policies/<id>.md`. In the texts, an item the owner still supplies is written `[[placeholder:…]]` (the phone, the Instagram handle, the retention periods) and a blank filled in at signing `[[blank:…]]`; the studio email is the value field `{{email}}`, filled from the studio settings. Apart from these marks the texts are word for word those of v0.1, with two changes of form: an owner item's note joins its placeholder (`@[instagram handle]` is `[[placeholder:Instagram handle]]`; `[up to 3 years after the session] _(proposal)_` is `[[placeholder:retention period, proposed up to 3 years after the session]]`, and likewise for 7 years), and the photo release drops the draft's choice marks (`( )` before each of the four uses, `[ ]` before partner sharing and the child line), because the page shows the text and the signing form (F-15) draws the choices: one of the four uses, and the two optional boxes.

Contents:

| §   | Policy                     | Seed file (`source/packages/server/seed/content/en/policies/`) | Page                  |
| --- | -------------------------- | -------------------------------------------------------------- | --------------------- |
| 1   | Booking policies           | `booking.md`                                                   | `/policies/booking`   |
| 2   | Session rules and safety   | `rules.md`                                                     | `/policies/rules`     |
| 3   | Liability                  | `liability.md`                                                 | `/policies/liability` |
| 4   | Photo release              | `release.md`                                                   | `/policies/release`   |
| 5   | Gallery and download rules | `gallery.md`                                                   | `/policies/gallery`   |
| 6   | Review policy              | `reviews.md`                                                   | `/policies/reviews`   |
| 7   | Site terms                 | `terms.md`                                                     | `/policies/terms`     |
| 8   | Privacy policy             | `privacy.md`                                                   | `/policies/privacy`   |
| 9   | Notes for the attorney     | below                                                          | —                     |

---

## 9. Notes for the attorney

Points for the review (Claude's notes, not legal conclusions):

- **Electronic signature.** Typed name, consent checkbox, date, text version and an emailed PDF copy. Check it is adequate under the federal ESIGN Act and the Illinois Electronic Commerce Security Act, including for a parent signing for a minor.
- **Photo release.** Check it is sufficient written consent under the Illinois Right of Publicity Act for each choice, especially "Full promotion" (ads and print), partner sharing, and minors.
- **Liability.** Check how far the client's responsibility for their pet, the cap on liability and the lost-photos remedy are enforceable in Illinois, and how they sit with the dog owner's liability under the Illinois Animal Control Act.
- **Reviews.** Check against the FTC's rule on consumer reviews and testimonials (16 CFR Part 465), the FTC Endorsement Guides (16 CFR Part 255) and the Consumer Review Fairness Act; in particular the referral discount disclosure and that referrers who review disclose the connection.
- **Referral payouts.** Whether payments to referrers need tax reporting (for example Form 1099-NEC above the reporting threshold).
- **Children.** COPPA: the site does not knowingly collect information from children under 13.
- **Retention.** Confirm the periods proposed for booking details, signed releases and payment records.
- **Sales tax.** Digital photos untaxed and prints taxed (idea decision 19) are for the owner's tax adviser.
