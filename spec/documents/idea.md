# WildCaNineStudios — Idea

Status: draft (2026-12-02). Drafted from the owner's first summary; needs the owner's review. Items marked _(assumption)_ are guesses that the owner should confirm or correct.

## Summary

**Wild Canine Studios** is a young photography studio that specialises in pet photo sessions on location. This project is the studio's website, in English and Spanish: a portfolio for new clients and an order system that takes a client from booking to downloading their photos.

The website must:

1. **Show the studio's work.** Present the portfolio of studio photos to visitors.
2. **Schedule sessions.** Let clients request a photo session; the photographer approves each request, and the client pays a deposit.
3. **Show watermarked previews.** Build a preview of each session photo with the studio watermark, and show only these previews until the photos are paid for.
4. **Process orders.** Let clients choose the photos they want and place an order.
5. **Process payments.** Take payment online through Stripe: the deposit at booking, the rest when the order is complete.
6. **Deliver the photos.** Once an order is paid, give the client a secure link to download the full-size photos without watermarks.

## Problem

Wild Canine Studios is a one-person studio. Today the photographer handles each client by hand: showing earlier work through social media, agreeing dates in messages, sending previews by hand, chasing payment and sharing full-size files through general file-sharing links. This takes time away from shooting and editing, looks less professional than the work deserves, and has two risks:

- **Unpaid use of photos.** Full-size, unmarked photos sent before payment can be kept without paying.
- **Lost bookings.** A pet owner who cannot see the work, the prices and a free date at once often does not book.

The website puts the whole path in one place: see the work, book a session, choose photos, pay and download.

## Users

| User | What they need |
|---|---|
| **Visitor** (a pet owner deciding whether to book) | See the studio's best work by category, read the packages and prices, and send a booking request without writing first. In English or Spanish. |
| **Client** (a pet owner who has booked or had a session) | Request a session, pay the deposit, see the photos of their session as watermarked previews, choose the photos of their package, pay the rest, and download the full-size photos through a secure link. |
| **Photographer** (the studio owner, the only admin) | Manage the portfolio, packages and prices; approve or decline booking requests; upload a session's photos; see orders and payments, and know who has paid for what. |

The photographer is not a technical user: everything they do happens in the admin area, not in code or configuration files _(assumption)_.

## Core concept

The main tasks, in the order a client goes through them:

1. **Browse the portfolio.** Public galleries grouped by category (for example dogs, cats, outdoor, studio, puppies) _(assumption)_. Images are shown at web size; the originals are never public.
2. **Request a session.** The client picks a package, proposes one or more preferred dates and times, gives the session location (address), and enters their contact details and the pet's details. In the MVP every session is on location (decision 13). This is a request, not a confirmed booking (decision 5).
3. **Approve and pay the deposit.** The photographer approves the request (confirming or changing the time) or declines it. On approval the client gets an email with a Stripe payment link for the $20 deposit. The booking is confirmed once the deposit is paid (decisions 1 and 11). The deposit is not refunded if the client cancels, and is refunded in full if the photographer cancels or declines (decision 18).
4. **Shoot and upload.** After the session the photographer uploads all the photos to the client's session gallery in the admin area. There is no limit on the number or size of photos (decision 7).
5. **Preview.** The system makes a preview of each photo: a smaller size with the studio watermark (logo and name, decision 6). The client opens their gallery with a private link and a code (decision 4) and sees only these previews until the order is paid.
6. **Choose photos.** The client chooses as many photos as their package includes. They may upgrade to a bigger package or add single photos (decision 2).
7. **Pay the rest.** The client pays the package price minus the $20 deposit, plus any extras, in USD through Stripe (decisions 3 and 12). The site never stores card details.
8. **Download.** Once the payment is confirmed, the client gets a secure, time-limited link to download the full-size photos without watermarks, one by one or as a zip.
9. **Expire.** The photos of a session are deleted one year after delivery (decision 14). The client is told this date in the gallery and in the delivery email. If the client never pays the rest, the photos are deleted one year after they were uploaded (decision 15).

Supporting rules:

- An unpaid photo is never served at full size or without its watermark, by any link.
- Download links are hard to guess, expire, and can be issued again by the photographer.
- The photographer is notified of new requests, deposits, orders and payments.
- Every page and email is available in English and Spanish (decision 8).

## Packages

Approved by the owner (decision 2). Prices are the proposed launch prices (decision 17), anchored on the owner's $150 for a full session. The photographer can change prices, names and photo counts in the admin area.

| Package | What the client gets | Price (USD) |
|---|---|---|
| **Mini** | A short session (about 30 minutes), 5 edited digital photos of the client's choice | $75 |
| **Classic** | A standard session (about 1 hour), 15 edited digital photos of the client's choice | $110 |
| **Full gallery** | A standard session (about 1 hour), every edited photo of the session | $150 |
| _Extra photo_ | One more edited digital photo, added to any package | $10 |

How it works with the deposit:

- The client chooses a package when requesting the session; the package price is the price of the order.
- The **deposit** is a flat $20, paid when the booking is approved, and credited to the order (decision 11). It is not refunded if the client cancels the session; it is refunded in full if the photographer cancels or declines after payment (decision 18).
- After the session the client chooses their photos. They can **upgrade** to a bigger package (paying the difference) or buy **extra photos** at a single-photo price.
- The **rest** (package price − deposit + extras) is paid when the client confirms the selection. Then the photos are delivered.

Price logic: a bigger package never costs more than the same photos bought as extras (Mini + 10 extras = $175, Classic = $110; Classic + 4 extras = $150 = Full gallery), so upgrading is the natural choice once the client sees the previews. $150 for a full session is at the low end of the Chicago-area range (about $150–$350 for a standard pet session), which suits a new studio; prices can rise with the portfolio.

Why: packages give a known price before booking, which helps a visitor decide; choosing photos from watermarked previews leads to upgrades; and the deposit protects the photographer's time against no-shows.

## Product direction

**MVP** — everything a client needs from first visit to download, and what the photographer needs to run it:

- Brand identity: logo, colours, type and the watermark, developed as part of the project (decision 9).
- Public site in English and Spanish: home page, portfolio galleries, packages and prices, about and contact.
- Booking requests for sessions on location, approval by the photographer, and the $20 deposit through Stripe.
- Admin area for the photographer: sign-in, portfolio, packages and prices, booking requests, session galleries (upload), orders and payments.
- Client gallery with watermarked previews, behind a private link and a code.
- Photo selection, package upgrades and extra photos, and the final payment through Stripe.
- Secure, expiring download links for paid photos.
- Deleting session photos one year after delivery, or one year after upload when the order is never paid.
- Emails in both languages at each step.

**Next, after the MVP** _(assumptions; the owner chooses)_:

- Sessions in the studio.
- Cancellation and rescheduling by the client.
- Prints and products (prints, canvases, albums) through a print lab.
- Gift cards and discount codes.
- Client accounts with a history of sessions and orders.
- Reviews and testimonials from clients.
- Booking reminders by SMS; calendar sync (for example Google Calendar).
- Blog and search engine optimisation pages.

## Decisions

Decided by the owner on 2026-12-02.

1. **Deposit, then the rest.** The client pays a deposit when the booking is made, and pays the rest when the order is completed (photos chosen).
2. **Photos are sold in packages.** Mini, Classic and Full gallery, with upgrades and extra single photos, as described in **Packages** (approved).
3. **Payments through Stripe.** The site never handles or stores card details.
4. **No client accounts in the MVP.** A client opens their gallery with a private link and a code.
5. **Booking requests are approved by hand.** There are no self-service time slots; the photographer approves or declines each request.
6. **Watermark: logo and name.** The watermark has both the studio logo and the studio name.
7. **No limits on photos.** No limit on the number of photos per session or on their file size. How long they are kept: decisions 14 and 15.
8. **English and Spanish.** The whole site and every email are in both languages.
9. **The brand is developed in this project.** There is no logo, palette or type yet.
10. **Hosting on Azure.** The studio already owns its domain name; the infrastructure is Microsoft Azure.
11. **Deposit: $20.** A flat $20 deposit, not refunded when the client cancels the session (see decision 18).
12. **Currency: USD.** All prices and payments are in US dollars.
13. **On location only in the MVP.** Every session takes place at a location the client gives. Studio sessions come after the MVP.
14. **One year from delivery.** A paid session's photos are kept for one year from the delivery date, then deleted.
15. **Unpaid photos: one year.** If the rest is never paid, the session's photos are deleted one year after they were uploaded _(assumption: counted from upload)_.
16. **Spanish texts by Claude.** Claude writes the Spanish texts of the site and the emails.
17. **Launch prices.** Mini $75, Classic $110, Full gallery $150, extra photo $10 (proposed from the owner's $150 full-session price; the owner may adjust).
18. **Deposit refund.** The deposit is refunded in full when the photographer cancels or declines a paid booking.
19. **No sales tax on digital photos.** Photos are delivered only by download, which Illinois does not tax (Illinois Department of Revenue letter ruling ST 24-0018, 2024: digital photography delivered electronically is not photoprocessing and is not taxed). Prints, albums or USB drives would be taxable, so any physical product after the MVP must add sales tax. The owner will confirm this with a tax adviser; until then the project assumes no sales tax. A letter ruling binds only the taxpayer who asked for it.
20. **Service area: 30 miles from Buffalo Grove.** The studio is based in Buffalo Grove, IL, and travels up to 30 miles. The site states the area; the photographer declines requests outside it. There is no travel fee inside the area _(assumption)_.
21. **English first.** A visitor sees the site in English and can switch to Spanish.
22. **Brand references.** paulhairlsonphotography.com and alittlephotostudio.com are good examples. What to take from them: a portfolio entered through large category tiles (Paul Hairlson); a separate, plain pricing page and one clear "Check availability" call to action; a warm, playful, personal tone with friendly lowercase headings and warm tones (A Little Photo Studio); an announcement bar for seasonal mini sessions; and helper pages such as FAQs and what to prepare for the session. The pet focus and the "wild canine" name lead the brand.
23. **One studio inbox.** info@wildcaninestudios.com forwards to wildcaninestudios@gmail.com, so they are one inbox. Client emails are sent from info@wildcaninestudios.com, replies land in Gmail, and the photographer's notifications go to the same inbox. The domain has no mailbox of its own, so the site sends through an email service that is verified for the domain.
24. **Budget: $50 per month** for hosting, storage and email on Azure. Photo storage is the largest cost: with no size limit and one year of storage, the architecture must keep it low (for example a cooler storage tier for originals, small previews, and deleting photos on time).

## Open questions

None open. Pending outside the project: the owner confirms decision 19 (sales tax) with a tax adviser before launch.
