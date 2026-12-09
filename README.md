# Orbelo Curator — mobile app

The Curator portal of the Orbelo web app (`/agent/...`), as a phone app for Android and iOS, built with
React Native and Expo (SDK 58, Expo Router). It talks to the **same backend** as the web portal (`/api/curator/...`),
so everything a Curator does in the app shows on the web portal and the desk at once, and the other way round.
The web app is unchanged.

## What is in the app

| Web Curator portal | App |
| --- | --- |
| Sign in, first password | Sign-in screen, "Choose your password" |
| Home (next steps, upcoming trips, practice banner) | Home tab |
| Requests and quotes (filters, sort, confirm, upload signed agreement, message desk) | Requests tab |
| Request page (next step, route and aircraft, documents, quotes, messages) | Request screen |
| Quote page (options A–D, flight, price breakdown, versions, charter agreement, signing link, change, decline) | Quote screen |
| Trips | Trips tab |
| Trip page (flights, payment and transfer proof, passengers per leg, documents, messages, client trip page, commission, change, cancel) | Trip screen |
| Inbox (one tagged conversation with the desk) | Inbox tab |
| Clients, client page (authorised persons, notes and follow-ups, preferences and key dates, edit) | More → Clients |
| New request (6 steps) | "New request" on Home and Requests |
| Price estimate (one way, round trip, multi-leg, copy for WhatsApp, turn into a request) | More → Price estimate |
| Earnings and payout statements | More → Earnings (statement as PDF) |
| Documents (Curator agreement, sign, acknowledge, desk documents) | More → Documents |
| Tokens (balance, movements, buy) | More → Tokens, and the header |
| Introductions (Founding Curators) | More → Introductions |
| Notification bell, search by reference | Header icons |

Booking rule: a quote becomes a trip only when the signed charter agreement is back and the desk confirms it.
The app never books anything itself; it shows the state the backend reports.

Quotes, charter agreements, invoices, credit notes and flight briefs are drawn by the web portal, so "PDF" on those
opens the matching web portal page inside the app (signed in with your session), where you tap PDF.
Stored files (signed agreement, signature certificate, signed copy) download straight to the phone's share sheet.

## Run it

You need Node.js 20 or newer and, on your phone, the **Expo Go** app (Play Store / App Store).

```bash
cd "Orbelo Curator Mobile"
npm install
copy .env.example .env    # Windows (macOS/Linux: cp .env.example .env), then fill in the two addresses
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iPhone). Phone and computer must be on the same Wi-Fi,
or start with `npx expo start --tunnel`.

### Server addresses

`.env`:

```
EXPO_PUBLIC_API_URL=https://your-backend.onrender.com     # the backend; /api is added if missing
EXPO_PUBLIC_WEB_URL=https://your-web-portal.example.com   # the Next.js web portal
```

Both can also be changed in the app: **Server settings** on the sign-in screen, or **More → Server settings**.

For a backend running on your own computer, `localhost` does not work from a phone (it is the phone itself).
Use the computer's network address, for example `http://192.168.1.20:5000`.

The web portal address is used for: the client signing link, the client trip page, card payments for tokens,
opening documents, the scan link, and the full airport list (`/data/ourAirports.json`). Without it the app still
works and uses the backend's airport search.

## Build installable apps

```bash
npm install -g eas-cli
eas login
eas build --platform android    # .apk / .aab
eas build --platform ios
```

Bundle ids are `com.orbelo.curator` (change them in `app.json` before publishing).

## Checks

```bash
npm run typecheck   # TypeScript
npx expo-doctor     # Expo project health
```

## Code map

- `src/app/` — the screens (Expo Router): `(tabs)/` Home, Requests, Trips, Inbox, More; `requests/`, `quotes/`,
  `trips/`, `clients/` detail screens; `earnings`, `documents`, `tokens`, `estimate`, `introductions`,
  `notifications`, `search`, `web` (web portal page for documents), `login`, `change-password`, `server`.
- `src/lib/api.ts` — the backend client (same endpoints as `src/lib/api.ts` → `curator` in the web app), sign-in
  kept in the phone's keychain and renewed automatically.
- `src/lib/auth.tsx` — sign-in state; only Curator accounts (role `agent`) can sign in.
- `src/components/` — UI kit (`ui.tsx`, `theme.ts` with the web portal's colours) and shared Curator pieces.
