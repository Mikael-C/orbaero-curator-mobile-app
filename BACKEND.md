# OrbAero Curator app: back end and web site

The app follows the build pack and the design canvas. The back end (`Private jet booking management systaem/backend`)
now has everything the app calls; its README lists the endpoints under "OrbAero Curator app". If the app talks to an
older server, each screen falls back as noted below, so nothing breaks.

## In the back end now

| What | Endpoint | Older server |
| --- | --- | --- |
| Patron setting, codes, start view, fee | `GET /curator/me` → `isPatron`, `referralCode`, `verifyCode`, `defaultView`, `patronFeePct`, `agreementSignedAt`, `phone` | Founding accounts count as Patrons |
| Theme and start view on the account | `PATCH /curator/me/preferences` | Kept on the phone |
| Push notifications (`data.path` opens the screen) | `POST /curator/push-token` | No pushes; bell and badges still update |
| Referral view and commission | `GET /curator/patron`, `PUT /curator/patron/payout-preference` | Amounts show "—" |
| Secure document links | `POST /curator/trips/{id}/document-links`, `DELETE …/{linkId}` | Share sheet offers the PDF file |
| Scan passport | `POST /curator/trips/{id}/passengers/scan` | Curator types the details |
| Forgot password | `POST /auth/forgot-password` (email link → reset page on the API) | "Ask the desk" |
| Desk online / away, typing dots | `desk.status` on `/curator/thread`, `deskTyping` on `/curator/messages/{key}` | "Replies in about 30 min" |
| Ticket card, WhatsApp sharing, flight watch, document timeline | extra fields on `GET /curator/trips/{id}` | Taken from existing fields |
| Request cards (tokens, quote journey, booked → trip) | extra fields on `GET /curator/requests` | Cards show what is there |
| Category rule per option, services | `POST /curator/requests` | Rule also written into the note |
| Estimate from every detail | `GET /curator/estimate` (pets, weapons, services; services without mark-up) | Route, dates and passengers only |

Secure links are made for stored files (signed agreement, signature certificate, signed copy). For documents the desk
renders (quote, invoices, brief), the server answers with the client trip page link when it is shared; otherwise the
app offers the PDF file.

## Category name

The server shows "Large" and accepts both "Large" and "Heavy". The app still sends `Heavy` (`BACKEND_CATEGORY` in
`src/app/requests/new.tsx`) so it also works with an older server; it can be switched to send "Large" at any time.

## Web pages (web project, not this app)

- Client Folio `/t/{token}` exists. Pick-up flight-watch link and "This trip page has ended" are web work.
- Scan landing `/c/{referralCode}`: the API answers at `/api/public/c/{code}` (same as `/api/public/scan/{code}`).
  The web site needs a `/c/[code]` page, or a redirect from `/c/` to its existing `/scan/` page.
- Curator verify page `/v/{verifyCode}`: data from `GET /api/public/verify/{code}` (first name, verified).
- Apple Wallet and Google Wallet passes need the pass certificate and issuer account; set `PATRON_WALLET_PASS_URL`
  on the server once they exist, and the app opens the pass.

## Expo / store

- `app.json` uses bundle id `com.orbaero.curator` and the `orbaero://` scheme. The EAS project slug is still
  `orbelo-curator` because it is tied to the EAS project id; rename the project on expo.dev, then change `slug`.
- Universal links on the OrbAero domain need `ios.associatedDomains` and Android `intentFilters` once the domain
  serves the apple-app-site-association and assetlinks.json files.
