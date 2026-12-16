# Widget Studio: architecture and platform support

Widget Studio (`/app/settings/widgets`) lets the user enable, preview and
customise five widgets: Session, Tasks, Focus, Rule of the Day and Quick
Notes. It also shows install steps for the current device. This document
covers what each platform really supports and the native parts that are
still missing.

## Support matrix

| Platform | Real OS widget from this web app | What works today | Native piece still needed |
|---|---|---|---|
| Windows 11 | **Yes, experimental**: Widgets Board via Microsoft Edge PWA widgets | Widgets Board, floating window, installed app | None |
| macOS | No (WidgetKit only) | Floating window (Chrome/Edge 116+), app in Dock, compact view | Swift app with a WidgetKit extension |
| Android | No (home-screen widgets need an APK) | Compact view installed as icon, app shortcuts | TWA app with a Jetpack Glance widget |
| iPhone / iPad | No (WidgetKit only) | Compact view added to the home screen | Swift app with a WidgetKit extension |

The app never claims a widget is installed unless the OS reports it. On
Windows the service worker reads `self.widgets.getByTag(tag).instances`.
In-app previews are labelled as previews.

## Data flow

```
Zustand store (local-first, optional Supabase sync)
        │  buildSnapshot()  src/lib/widgets/snapshot.ts   ← one contract for every surface
        ├─► in-app preview / floating window / compact view   (live, every second)
        ├─► Cache Storage "tc-widgets" /widgets/snapshot.json  (WidgetBridge, on change + every 60 s)
        │        └─► public/sw.js → Windows Widgets Board (Adaptive Card public/widgets/card.json)
        └─► GET /api/widgets/snapshot  (server, Supabase + RLS)  → future native widgets
```

* **WidgetSnapshot v1** (`src/lib/widgets/snapshot.ts`) holds absolute
  timestamps, so every host computes countdowns locally.
* **Data minimisation**: disabled widgets are left out, lists are capped
  (3 or 5 tasks, 12 rules) and notes are cut to 280 characters.
* **Settings** live in `settings.widgetStudio`, which is part of the
  `profiles.settings` jsonb. They sync like other preferences and need no
  migration.
* **Focus timer**: `tc-focus-timer` in localStorage is shared by Focus Mode
  and the widgets. It is device-local, so the server snapshot returns
  `focus.timer = null`.

## Refresh guarantees (no false "real time")

| Surface | Refresh |
|---|---|
| In-app preview, floating window, compact view | Live (1 s clock, store subscriptions) |
| Windows Widgets Board | When the app writes a new snapshot (app open), when the widget is shown (`widgetresume`) and on `periodicsync` (`update: 900` s minimum; Windows chooses the actual interval). With the app closed it shows the last snapshot and its time. |
| Native widgets (future) | iOS/macOS: WidgetKit timeline budget (about 15–60 min). Android: `updatePeriodMillis` of 30 min or more, or WorkManager. |

## Windows 11 (implemented)

* The manifest has a `widgets` entry for each widget (tags `tc-session`,
  `tc-tasks`, `tc-focus`, `tc-rule` and `tc-note`) and one shared Adaptive
  Card template. Screenshots are in `public/widgets/shots/`.
* `public/sw.js` handles `widgetinstall`, `widgetuninstall`,
  `widgetresume`, `widgetclick`, `periodicsync` and the page messages
  `widgets:refresh` and `widgets:status`.
* Actions: "Abrir" focuses or opens the matching app page. "Otra regla"
  rotates the rule inside the board only, and resets when the user picks
  another rule in the app.
* Requires Windows 11, Microsoft Edge, the app installed from Edge, and the
  production build (the service worker is only registered in production).
  Microsoft still ships PWA widgets as an experimental Edge feature, so
  they may be missing on some Windows/Edge versions or regions.

## Android (needs a native app)

1. Wrap the PWA as a Trusted Web Activity with Bubblewrap
   (`npx @bubblewrap/cli init --manifest https://<domain>/manifest.webmanifest`).
   Add `/.well-known/assetlinks.json` to the web app.
2. Add an `AppWidgetProvider` built with Jetpack Glance, one per widget
   kind. It fetches `GET /api/widgets/snapshot` with
   `Authorization: Bearer <Supabase access token>`.
3. The token comes from Supabase Auth inside the native shell (for example
   a sign-in Activity using `supabase-kt`). Store it in
   EncryptedSharedPreferences.
4. Cache the last snapshot on the device. Schedule refreshes with
   WorkManager (15 min minimum).
5. Local-mode users (no account) cannot get native widgets: their data
   never leaves the browser.

## iOS / iPadOS / macOS (needs a native app)

1. Build a SwiftUI app with a WidgetKit extension (one shared target works
   for iOS and macOS) and an App Group for the shared cache.
2. Sign in with `supabase-swift` and keep the session in the Keychain
   (access group shared with the extension).
3. The `TimelineProvider` calls `/api/widgets/snapshot` and decodes
   `WidgetSnapshot` v1. For the session widget it emits entries at
   `startsAt` and `endsAt`. Use `Text(date, style: .timer)` for live
   countdowns without spending refresh budget.
4. Deep links: `https://<domain>/app/...` through Universal Links, or open
   the PWA.

## API: `GET /api/widgets/snapshot`

* `503`: Supabase is not configured on the server.
* `401`: the bearer token is missing or invalid.
* `200`: a `WidgetSnapshot` JSON body, sent with `cache-control: private, no-store`.
* Row Level Security on every table limits the data to the token's user.

## Files

* `src/lib/widgets/*`: config, snapshot, bridge, platform detection,
  support matrix and actions
* `src/components/widgets/*`: `WidgetView` renderer, floating host and
  compact view
* `src/components/modules/widgets/widget-studio.tsx`: the Studio UI
* `src/app/w/[kind]`: compact views, each with its own manifest
* `public/sw.js`, `public/widgets/*`: Windows widgets
