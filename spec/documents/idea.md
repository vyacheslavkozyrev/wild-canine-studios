# WildCaNineStudios — Idea

Status: draft (2026-12-02). Drafted from the owner's first summary and updated the same day from the photographer's brainstorm (services, booking rules, model release, gallery rules, reviews, policies). The owner answered the open questions the same day; the draft policy texts are in `policies.md`. Items marked _(assumption)_ or _(proposal)_ are guesses that the owner should confirm or correct.

## Summary

**Wild Canine Studios** is Timofey's part-time pet photography business: photo sessions on location in Buffalo Grove, Illinois and the nearby suburbs. This project is the studio's website, mobile first, in English and Spanish: a portfolio for new clients and an order system that takes a client from booking to downloading their photos. Its message is **calm handling of dogs and fast delivery**.

The website must:

1. **Show the studio's work.** Present the portfolio, filtered by Dogs, Pets with People, Holiday and Gotcha Day.
2. **Schedule sessions.** Let clients request a session (or one of the published holiday mini slots), accept the session rules and sign the photo release online; the photographer approves each request, and the client pays a deposit.
3. **Show watermarked previews.** Build a preview of each session photo with the studio watermark, and show only these previews until the photos are paid for.
4. **Process orders.** Let clients choose the photos of their package and place an order.
5. **Process payments.** Take payment online through Stripe: the deposit at booking, the rest when the order is complete.
6. **Deliver the photos.** Once an order is paid, give the client a private, password-protected gallery to download the full-size photos without watermarks, open for 60 days.
7. **Collect honest reviews.** Let real clients submit reviews, and publish them all, positive or negative, without editing.
8. **State the rules.** Publish the booking policies, gallery and download rules, review policy, site terms and privacy policy.

## Problem

Wild Canine Studios is a one-person, part-time business. Today the photographer handles each client by hand: showing earlier work through social media, agreeing dates in messages, sending previews by hand, chasing payment and sharing full-size files through general file-sharing links. This takes time away from shooting and editing, looks less professional than the work deserves, and has three risks:

- **Unpaid use of photos.** Full-size, unmarked photos sent before payment can be kept without paying.
- **Lost bookings.** A pet owner who cannot see the work, the prices and a free date at once often does not book.
- **No written agreement.** Without signed rules and a photo release, it is unclear what the photographer may publish and who is responsible for the pet's safety.

The website puts the whole path in one place: see the work, book a session, sign the rules and release, choose photos, pay, download and leave a review.

## Users

| User | What they need |
|---|---|
| **Visitor** (a pet owner deciding whether to book: dog owners, new adopters, families wanting holiday photos) | See the studio's best work, read the services and prices, read real reviews, and send a booking request without writing first. In English or Spanish, mostly on a phone. |
| **Client** (a pet owner who has booked or had a session) | Request a session, accept the rules and sign the release, pay the deposit, see the photos of their session as watermarked previews, choose the photos of their package, pay the rest, download the full-size photos, and leave a review. |
| **Other adult in the photos** (a family member or friend of the client) | Sign their own photo release before the session, from a link. |
| **Photographer** (Timofey, the owner and only admin) | Manage the portfolio, services, prices, holiday dates and referrers without code; see what each referrer is owed; approve or decline booking requests; see each booking's release choice and signatures; upload a session's photos; see orders and payments; publish or remove reviews. |

The photographer is not a technical user: everything they do happens in the admin area, not in code or configuration files.

## Core concept

The main tasks, in the order a client goes through them:

1. **Browse the portfolio.** One portfolio page with filters for Dogs, Pets with People, Holiday and Gotcha Day (decision 22). Only real photos of the studio's work are shown (decision 35). Images are shown at web size; the originals are never public.
2. **Request a session.** The client picks a service, proposes a preferred date (for the Holiday mini, one of the published holiday slots, decision 27), gives the session location, their contact details, each pet's name, breed and age, any behaviour or health concerns, and an optional referral code, which gives 10% off (decision 37). In the MVP every session is on location (decision 13). This is a request, not a confirmed booking (decision 5).
3. **Accept the rules and sign the release.** In the same form the client accepts the session rules, picks one of the four release choices (nothing preselected), may tick the separate partner or shelter sharing box, and signs electronically. A parent or guardian signs for a child; each other adult in the photos signs their own release from a link sent to them. A dated copy of every signed form is stored and emailed to the signer (decision 29).
4. **Approve and pay the deposit.** The photographer approves the request (confirming or changing the time) or declines it. On approval the client gets an email with a Stripe payment link for the $20 deposit. The booking is confirmed once the deposit is paid (decisions 1 and 11). The deposit is not refunded if the client cancels, and is refunded in full if the photographer cancels or declines (decision 18).
5. **Shoot and upload.** After the session the photographer uploads all the photos to the client's gallery in the admin area, within 7 days of the session (holiday minis by the announced date, decision 28). There is no limit on the number or size of photos (decision 7).
6. **Preview.** The system makes a preview of each photo: a smaller size with the studio watermark (logo and name, decision 6). The client opens their gallery with a private link and a password (decision 4) and sees only these previews until the order is paid.
7. **Choose photos.** The client chooses as many photos as their service includes, and may add extra photos (decision 2).
8. **Pay the rest.** The client pays the service price (less the referral discount, if any) minus the $20 deposit, plus any extras, in USD through Stripe (decisions 3 and 12). The site never stores card numbers.
9. **Download.** Once the payment is confirmed, the client downloads the full-size photos without watermarks, one by one or as a zip, and is asked to back them up (decision 14). The gallery rules apply (decision 30).
10. **Review.** After delivery the client is invited to leave a review (decision 31).
11. **Close.** The gallery is open for 60 days, then closes. A closed gallery can be restored for $20, paid online, without a guarantee, while the photos are still stored (one year after publishing; decisions 14 and 15).

Supporting rules:

- An unpaid photo is never served at full size or without its watermark, by any link.
- Gallery links are hard to guess, need the password, and close with the gallery.
- The photographer is notified of new requests, signatures, deposits, orders, payments and reviews.
- Every page and email is available in English and Spanish (decision 8).
- No home address is ever published (decision 29).

## Services and prices

From the photographer's brainstorm (decisions 2 and 17). The photographer can change names, lengths, photo counts, prices and holiday dates in the admin area.

| Service | What the client gets | Price (USD) |
|---|---|---|
| **Holiday mini** | 20 minutes on one of the published holiday dates, 5 edited digital photos of the client's choice | $100 |
| **Gotcha Day** | 45 minutes celebrating an adoption anniversary, 10 edited digital photos of the client's choice | $175 |
| **Standard** | 60 minutes, 15 edited digital photos of the client's choice | $200 |
| _Extra photo_ | One more edited digital photo, added to any service | $10 |
| _Prints_ | Optional add-on | Quoted on request, outside the site in the MVP (decision 34) |
| _Referral discount_ | With a referrer's code given in the booking request | 10% off the service price (decision 37) |
| _Restoring a closed gallery_ | Reopening a gallery after its 60 days, not guaranteed | $20 (decision 15) |

How it works with the deposit:

- The client chooses a service when requesting the session; the service price is the price of the order.
- The **deposit** is a flat $20, paid when the booking is approved, and credited to the order (decision 11). It is not refunded if the client cancels the session; it is refunded in full if the photographer cancels or declines after payment (decision 18).
- After the session the client chooses their photos and may buy **extra photos** at a single-photo price. Moving to a bigger service after the session is not offered: the services differ by session length, which has already happened.
- With a referral code, the service price is reduced by 10%; extras are not discounted _(assumption)_.
- The **rest** (service price − referral discount − deposit + extras) is paid when the client confirms the selection. Then the photos are delivered.

Delivery: photos are delivered within 7 days of the session; holiday mini photos by the announced date (decision 28).

Why: a known price before booking helps a visitor decide; choosing photos from watermarked previews leads to extra photos; and the deposit protects the photographer's time against no-shows.

## Product direction

**MVP** — everything a client needs from first visit to download and review, and what the photographer needs to run it:

- Brand identity: logo, colours, type and the watermark, developed as part of the project (decision 9).
- Public site in English and Spanish, mobile first: home (headline, best photos, services, booking button, holiday offer), portfolio with filters, services and prices, about, reviews, FAQ, contact, and the policy pages; basic local search setup (decision 36).
- Holiday mini sessions on published dates and slots, editable by the photographer (decision 27).
- Referral codes: 10% off for the client, and a share for the referrer, tracked in the admin area (decision 37).
- Booking requests for sessions on location, with the session rules, the photo release and an electronic signature; releases for other adults by link; approval by the photographer and the $20 deposit through Stripe.
- Admin area for the photographer: sign-in, portfolio, services and prices, holiday dates, referrers and their shares, booking requests with releases and signatures, session galleries (upload), orders and payments, reviews.
- Client gallery with watermarked previews, behind a private link and a password.
- Photo selection, extra photos, and the final payment through Stripe.
- Downloads of paid photos while the gallery is open (60 days), and closing and restoring galleries.
- Reviews from real clients, published without editing.
- Emails in both languages at each step.

**Next, after the MVP** _(assumptions; the owner chooses)_:

- Sessions in the studio.
- Cancellation and rescheduling by the client.
- Prints and products (prints, canvases, albums) ordered online through a print lab, with sales tax.
- Gift cards and other discount codes.
- Client accounts with a history of sessions and orders.
- Booking reminders by SMS; calendar sync (for example Google Calendar).
- Blog and more search engine pages.

## Decisions

Decided by the owner on 2026-12-02. Decisions 2, 4, 5, 14, 15, 17 and 22 were updated, and 25–36 added, from the photographer's brainstorm the same day; decisions 2, 15, 17, 25, 29, 31, 33, 37 and 38 record the owner's answers to the questions that followed.

1. **Deposit, then the rest.** The client pays a deposit when the booking is made, and pays the rest when the order is completed (photos chosen).
2. **Photos are sold by service.** Holiday mini, Gotcha Day and Standard, each with a set number of photos, plus extra single photos at $10, as described in **Services and prices**. There are no upgrades to a bigger service after the session.
3. **Payments through Stripe.** The site never handles or stores card numbers.
4. **No client accounts in the MVP.** A client opens their gallery with a private link and a password, one per client.
5. **Booking requests are approved by hand.** The photographer approves or declines each request. For holiday minis the client picks one of the published slots; a requested slot is held for that request, and it is still approved by hand.
6. **Watermark: logo and name.** The watermark has both the studio logo and the studio name.
7. **No limits on photos.** No limit on the number of photos per session or on their file size. How long they are kept: decisions 14 and 15.
8. **English and Spanish.** The whole site and every email are in both languages.
9. **The brand is developed in this project.** There is no logo, palette or type yet. The style is warm, friendly, clean and uncluttered, with large photos, simple navigation and clear "Book a session" buttons.
10. **Hosting on Azure.** The studio already owns its domain name; the infrastructure is Microsoft Azure.
11. **Deposit: $20.** A flat $20 deposit, not refunded when the client cancels the session (see decision 18).
12. **Currency: USD.** All prices and payments are in US dollars.
13. **On location only in the MVP.** Every session takes place at a location the client gives. Studio sessions come after the MVP.
14. **The gallery is open for 60 days.** A client's gallery (previews, selection, payment and downloads) is open for 60 days from the day it is published, then closes. The gallery, the delivery email and the gallery rules tell the client to back up their photos.
15. **Restoring a closed gallery.** A closed gallery can be restored on request for $20, paid online through Stripe; the gallery reopens for 14 days once the payment is confirmed, never past the deletion date. Restoring is not guaranteed. The photos are stored for one year after the gallery is published, then deleted.
16. **Spanish texts by Claude.** Claude writes the Spanish texts of the site and the emails.
17. **Launch prices.** Holiday mini $100, Gotcha Day $175, Standard $200 (from the photographer's brainstorm); extra photo $10; restoring a closed gallery $20; referral discount 10%.
18. **Deposit refund.** The deposit is refunded in full when the photographer cancels or declines a paid booking.
19. **No sales tax on digital photos.** Photos are delivered only by download, which Illinois does not tax (Illinois Department of Revenue letter ruling ST 24-0018, 2024: digital photography delivered electronically is not photoprocessing and is not taxed). Prints, albums or USB drives are taxable: prints quoted on request (decision 34) need sales tax, charged by the photographer outside the site. The owner will confirm this with a tax adviser; until then the project assumes no sales tax on the site. A letter ruling binds only the taxpayer who asked for it.
20. **Service area: Buffalo Grove and nearby suburbs.** The studio is based in Buffalo Grove, IL, and travels up to 30 miles. The site states the area; the photographer declines requests outside it. There is no travel fee inside the area _(assumption)_.
21. **English first.** A visitor sees the site in English and can switch to Spanish.
22. **Brand references.** paulhairlsonphotography.com and alittlephotostudio.com are good examples. What to take from them: a separate, plain pricing page and one clear call to action ("Book a session"); a warm, playful, personal tone with friendly headings and warm tones (A Little Photo Studio); an announcement of the holiday minis on the home page; and helper pages such as FAQs and what to prepare for the session. The portfolio is one page with filters for Dogs, Pets with People, Holiday and Gotcha Day (from the brainstorm, replacing category tiles). The pet focus and the "wild canine" name lead the brand.
23. **One studio inbox.** info@wildcaninestudios.com forwards to wildcaninestudios@gmail.com, so they are one inbox. Client emails are sent from info@wildcaninestudios.com, replies land in Gmail, and the photographer's notifications go to the same inbox. The domain has no mailbox of its own, so the site sends through an email service that is verified for the domain.
24. **Budget: $50 per month** for hosting, storage and email on Azure. Photo storage is the largest cost: with no size limit, the architecture must keep it low (for example a cooler storage tier for originals, small previews, and deleting photos on time).
25. **The photographer.** Timofey is the owner and only photographer, working part time. The site shows the studio's email, phone and Instagram account; the owner adds the phone and handle later, and they are labelled placeholders until then. The About page tells a short, true story about Timofey and his experience, written by the owner; until then it is a labelled placeholder.
26. **Customers and message.** Dog owners, new adopters (Gotcha Day: the anniversary of an adoption) and families wanting holiday photos. The message on every page: calm handling of dogs and fast delivery.
27. **Holiday mini sessions.** The photographer publishes holiday dates, each with one or more time windows (one session per window), in the admin area, with a delivery date; the home page shows the holiday offer. The first offer: December 5–6 and 12–13, 2026, photos delivered by December 19. These 2026 dates come before the site can launch, so they are booked by hand this year and serve as the sample in the prototype.
28. **Fast delivery.** Photos are delivered within 7 days of the session; holiday minis by the announced date. The admin area shows each session's due date.
29. **Session rules and photo release, signed online.** Before the session the client must accept the session rules and sign the release. The release has four choices, and nothing is preselected:
    - **Private:** publish nothing.
    - **Pet only:** pet photos, with no people and no family names.
    - **Portfolio only:** selected photos on this website.
    - **Full promotion:** website, social media, ads and print.

    A separate, optional checkbox allows sharing with a named partner or shelter. A parent or guardian signs for a child; each other adult in the photos signs separately. A dated copy of each signed form is stored and emailed to the signer. Changes must be in writing (an email to the studio), are recorded by the photographer, and apply to future use only. No home addresses are published, and clients are not paid for the use of photos. The signature is a typed full name with consent, the date and the version of the text signed. The texts are drafted in `policies.md` and reviewed by an attorney before launch (decision 38).
30. **Gallery rules.** Each client has a private link and a password. The gallery is open for 60 days, and clients should back up their photos. Personal printing and sharing are allowed; business or advertising use needs a written license; no added filters and no watermark removal. Restoring a closed gallery costs a fee and is not guaranteed.
31. **Reviews.** Only real client experiences. The page starts empty, with no sample or invented reviews. Positive and negative reviews are published alike, without editing. A review is removed only for spam, abuse, threats, private information or unrelated content. Any discount or gift must be disclosed, and never depends on a positive rating; people connected to the business must disclose it. Reviews are submitted from an invitation link sent to the client after delivery, which ties each review to a real session; only invited clients can submit one. A review has a star rating (1–5) and text. A referral discount counts as a discount and must be disclosed.
32. **Site terms and privacy.** Photos and text belong to Wild Canine Studios; no copying or selling without permission. Photo removal requests go to info@wildcaninestudios.com and get a reply within 5 business days. The site collects only what booking, galleries and reviews need; personal information is never sold, and service providers (hosting, payments, email) get only what they need. Children under 13 may not submit information (forms ask the person to confirm they are 18 or older). People can ask to see, correct or delete their information; some records (payments, signed releases) are kept for tax or legal reasons.
33. **Booking policies.** Deposit and payment: decisions 1, 11 and 18. Safety: owners stay with and control their pets, disclose aggression or illness, and keep dogs leashed where required; a session may stop for safety. Rescheduling: the client may reschedule once with at least 48 hours' notice and keep the deposit. Weather: a session called off for weather is rescheduled at no cost. Any other cancellation by the client keeps the deposit (decision 18). Raw files are not included; only edited photos are delivered. The full texts, including the liability wording, are drafted in `policies.md` (decision 38).
34. **Prints quoted on request.** Prints are an optional add-on. In the MVP the client asks for a quote (in the booking notes or by email) and the photographer handles it outside the site, with sales tax (decision 19). Online print orders come after the MVP.
35. **Nothing invented.** The site never shows invented reviews, awards, experience, partners or photos of past work. Missing content is shown as a labelled placeholder until the owner supplies it.
36. **Technical requirements.** Secure payment through Stripe, with no card numbers on the site; gallery backups; spam protection on every public form; HTTPS; accessible contrast, image descriptions and keyboard-friendly forms; fast loading on a phone; basic local search setup (page titles and descriptions, business details as structured data, a sitemap, and the owner's Google Business Profile); editing of photos, prices and dates without code.

37. **Referral codes.** A referrer (a past client, or a partner such as a groomer, trainer or shelter) gets a code. A client who gives a valid code in the booking request gets 10% off the service price. The admin area keeps the referrers (name, contact, code, share, active) and which bookings came from which code. A share is owed when the referred booking's balance is paid, and not for a booking that is cancelled or never paid. Shares are paid outside the site (for example by bank transfer), and the photographer records each payout. The discount rate is a setting (10% at launch); the share is set per referrer in the admin area, as a percentage of the service price after the discount _(assumption)_.
38. **Draft legal texts.** Claude drafts the session rules, photo release, liability wording, booking policies, gallery rules, review policy, site terms and privacy policy in `policies.md`. Each text has a version; an attorney reviews them before launch, and every signature records the version signed.

## Open questions

None open. Pending outside the project:

- An attorney reviews the policy texts (indexed in `policies.md`, with the notes for the attorney) before launch (decision 38).
- The owner adds the studio's public phone number and Instagram handle (decision 25).
- The owner confirms decision 19 (sales tax) with a tax adviser before launch.
