# Manual checklist — One container per entity (F-33)

Setup for both criteria: Docker running, `.env.local` filled (`CLAUDE.md` Setup).

```
docker run --rm --detach --name cosmos-emulator --publish 8081:8081 --publish 1234:1234 mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:vnext-preview
(cd source && npm run seed -w @wcs/server)
(cd source && npm run dev -w @wcs/web)
```

## AC-012 [device]

1. On an emulator that ran before F-33, open the Data Explorer at `http://localhost:1234` and delete the `catalog` container of the `wcs` database (or remove and re-create the emulator container).
2. Run `(cd source && npm run seed -w @wcs/server)`.
   Expected: the seed finishes without an error.
3. Open the Data Explorer.
   Expected: the `wcs` database shows seven containers, `content`, `portfolio`, `services`, `bookings`, `referrers`, `settings` and `holidays`, each with its documents where the launch content has any, and no `catalog`.
4. Run `(cd source && npm run test:cosmos -w @wcs/server)`.
   Expected: every repository contract test passes.

Result: Pass  Notes: confirmed by the user, 2026-12-10

## AC-014 [device]

With the dev server running on the seeded emulator:

1. Open the public site in English and Spanish.
   Expected: the services and prices show as before.
2. Send a request from `/book`, once with a Holiday mini.
   Expected: the receipt shows; the request is in `bookings`, and the Holiday mini holds its slot in `holidays`.
3. Sign in to `/admin`. List and save a service, the pricing, the studio settings, a holiday date and a referrer.
   Expected: each list loads and each save sticks after a reload, as before F-33.

Result: Pass  Notes: confirmed by the user, 2026-12-10
