# OrbAero Curator — mobile app

The OrbAero Curator app for Android and iOS (Expo SDK 58, Expo Router, TypeScript strict). It talks to the same
back end as the web portal (`/api/curator/...`), so everything a Curator does in the app shows on the web portal and
at the Desk at once. Design: the canvas *OrbAero Curator mobile app*; behaviour: the build pack. See `BACKEND.md` for
what the server and the web site still need.

## Screens

| # | Screen | Where |
| --- | --- | --- |
| 01 | Home: greeting, tokens, bell, next departure with route arc and wheels-up countdown, next steps, quick actions, pipeline, commission on the way | Home tab |
| 02 | New request in 4 steps (Trip, Aircraft, Luggage and extras, Mark-up and send) | Centre button, Home, client cards, "Request again" |
| 03 | Requests and quotes: filters, desk-is-sourcing animation, quote journey | Requests tab |
| – | Request detail: next step, route and aircraft, quotes (accept, ask for a change, let it expire), agreement, documents | From a request card |
| – | Trips list | Trips tab |
| 04 | Trip: boarding pass, flight watch, Flights / Passengers / Payment / Docs, Folio, commission, change, cancel | From a trip |
| 05 | Desk inbox grouped by client, Active now; conversation with alert bar, system notes, quick replies | Inbox tab |
| 06 | Wallet: Curator card (flips to the verify code), tokens with bundles, earnings with payout progress | Token chip on Home |
| 07 | Profile: Clients, Documents, settings (theme, Face ID, notifications, "Open the app in" for Patrons) | Avatar on Home |
| 10–11 | Patron referral view and commission | Full / Referral switch on Home (Patrons only) |
| 12 | Trip documents by stage, with preview and the share sheet | Trip › Docs |

Dark and light themes follow the phone, with a manual choice in Profile. All motion stops when the phone's Reduce
Motion setting is on.

## Run it

You need Node.js 20 or newer. After pulling these changes, install the new packages once:

```bash
cd "Orbelo Curator Mobile"
npm install
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iPhone). Remote push notifications need a development or
store build (`eas build --profile development`), not Expo Go on Android.

### Server addresses

`.env`:

```
EXPO_PUBLIC_API_URL=https://your-backend.onrender.com     # the back end; /api is added if missing
EXPO_PUBLIC_WEB_URL=https://your-web-portal.example.com   # the web site (Folio, landing, verify, documents)
```

Both can also be changed in the app: **Server settings** on the sign-in screen, or **Profile › Server settings**.

## Build installable apps

```bash
npm install -g eas-cli
eas login
eas build --profile preview --platform android    # internal test build (.apk)
eas build --profile production --platform all     # store builds
```

Bundle id: `com.orbaero.curator`. Deep links: `orbaero://requests/{id}`, `/trips/{id}`, `/trips/{id}/documents`,
`/inbox/{threadId}`, `/wallet`, `/referral`.

## Checks

```bash
npm run typecheck   # TypeScript
npx expo-doctor     # Expo project health
```

## Code map

- `src/app/` — screens (Expo Router). `(tabs)/` Home, Requests, Trips, Inbox under the floating tab bar;
  `requests/new` (4 steps), `requests/[id]`, `trips/[token]`, `trip-documents/[token]`, `conversation/[key]`,
  `wallet`, `profile`, `referral/`, plus `quotes/[id]`, `clients/`, `earnings`, `tokens`, `estimate`, `introductions`,
  `notifications`, `search`, `web`, `login`, `change-password`, `server`.
- `src/theme/` — tokens (dark and light), typography (Sora, Plus Jakarta Sans, JetBrains Mono, Cormorant Garamond),
  `ThemeProvider` (`useTheme()`).
- `src/components/` — `ui.tsx` (cards, buttons, chips, segmented control, stepper, progress, sheets, states),
  `motion.tsx` (route arc, countdown, live dot, sheen, radar, shimmer, count-up), `TabBar`, `TicketCard`,
  `CuratorCard`, `sheets.tsx` (airport search, share sheet), `logo.tsx`, `icons.tsx`.
- `src/lib/` — `api.ts` (back end client), `auth.tsx`, `push.ts`, `deeplinks.ts`, `outbox.ts` (offline drafts),
  `estimate.ts` (swappable estimate provider), `threads.ts` (inbox grouping), `status.ts`, `patron.ts`.
