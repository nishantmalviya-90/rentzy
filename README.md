# Rentzy

A rental marketplace. People list things they own, and other people rent them by the day: cameras, tents, bikes, outfits, instruments.

**Live site: [rentzy-rentals.onrender.com](https://rentzy-rentals.onrender.com)**

It runs on free hosting. After a quiet spell the first load of items can take about a minute, and then it is quick.

![Home page](docs/home.webp)

This is a portfolio project. The items, owners and reviews are samples, and payments are in test mode, so no money moves.

## Try it

Open the login page and choose a demo account. No sign-up is needed.

| Account | What you can do |
| --- | --- |
| Riya, renter | Book dates, pay in test mode, chat, follow a booking, download the invoice, review |
| Aarav, owner | List an item, accept or reject requests, report damage, see earnings |
| Admin | Approve listings, settle deposit disputes, manage users and coupons, see reports |

Demo accounts go back to a fresh start once a day.

## What it does

- Search, filters, map view, date search, wishlist and compare
- Date calendar with live availability, rent and deposit total, coupons, cart, long-stay discounts
- Booking stages from request to return, with refunds worked out at each stage
- Deposit settlement with damage reports, and an admin decision when the two sides disagree
- Live chat, typing notices and notifications
- Owner dashboard, admin dashboard, PDF invoices
- Light and dark mode, phone to desktop layouts, reduced-motion support

| | |
| --- | --- |
| ![Browse page](docs/browse.webp) | ![Booking page](docs/booking.webp) |
| ![Owner dashboard](docs/owner.webp) | ![Dark mode](docs/dark.webp) |

## Built with

| Part | Tools |
| --- | --- |
| Website | React 19, TypeScript, Vite, Tailwind CSS 4, Motion, TanStack Query, React Router, Leaflet |
| API | Node.js, Express 5, TypeScript, Zod, Socket.IO, PDFKit |
| Database | PostgreSQL (PGlite on your own computer, so there is nothing to install) |
| Checks | Vitest, Supertest, GitHub Actions |

## Parts worth reading

- **Two people cannot book the same dates.** A PostgreSQL exclusion constraint on the date range refuses the second booking, even if both arrive at the same moment. See `server/db/schema.sql`.
- **Prices come from the server.** The website shows an estimate, but the server works out every amount again before payment. See `server/src/services/pricing.ts`.
- **Payment is confirmed by a signature.** The built-in test gateway signs its result like a real one does, and the API checks it before a booking is made. See `server/src/services/test-gateway.ts`.
- **Booking stages are a table of allowed moves.** Anything not in the table is refused. See `server/src/services/booking-flow.ts`.

## Run it on your computer

You need Node.js 22.22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. A local database is created in `server/.data` with sample items. On Windows PowerShell, use `npm.cmd` if `npm` is blocked.

```bash
npm test            # server and client tests
npm run typecheck
npm run build
```

`docker compose up --build` is set up to run the app with a full PostgreSQL server at http://localhost:4000.

## Put it online

`render.yaml` describes two free Render services: the website as a static site and the API as a web service. The database is a free Neon PostgreSQL.

1. Create a Neon project in Singapore and copy its connection string.
2. In Render, choose New, then Blueprint, and select this repository.
3. Paste the connection string as `DATABASE_URL`, and choose an `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

If Render gives the services different addresses, change them in `render.yaml`. The free API sleeps after 15 minutes without visitors and takes about a minute to wake. The website itself opens at once.

## Folders

```
client/   the website (React)
server/   the API, database schema, sample data and tests
docs/     screenshots
```

## Credits

Built by Nishant Malviya with Claude as the AI coding assistant. Photos are from Flickr under CC BY 2.0, and each photographer is named on the site's Photo credits page.
