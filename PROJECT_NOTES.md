# Cornish Store OTS — Yu-Gi-Oh! Season Leaderboard App

A local-first Yu-Gi-Oh! Official Tournament Store (OTS) web app for tracking multi-round seasonal leaderboards, deck metagame stats, player rosters, and OTS pack prizing.

## Quick Commands

Run from `d:\YuGiOhOTSApp` (use `npm.cmd` in PowerShell if `.ps1` scripts are restricted):

- **Start dev server:** `npm.cmd run dev`
- **Run unit tests:** `npm.cmd test` (`vitest run`)
- **Typecheck & production build:** `npm.cmd run build` (`tsc -b && vite build`)
- **Serve production build locally:** `npm.cmd run preview -- --port 4173 --host 127.0.0.1`
- **Expose on local Wi-Fi (for mobile viewing):** `npm.cmd run preview -- --host 0.0.0.0 --port 4173`

## Architecture & Key Files

- `src/types.ts` — Core types (`Duelist` with optional `kcgnId`, `Round`, `RoundEntry`, `RoundMatch`, `ScoringRules`, `Season`, `LeaderboardRow`).
- `src/engine/leaderboard.ts` — Scoring & tiebreaker engine:
  - Points = `wins * pointsPerWin + draws * pointsPerDraw + losses * pointsPerLoss + participationPoints + bonusPoints`.
  - Tiebreakers: Total Season Points → Match Win % → Opponent Match Win % (OMW%, floored at 33.3% when match pairings exist) → Round 1st-Place Finishes → Total Wins.
  - Supports `throughRoundNumber` scrubbing, `dropWorstRounds`, rank delta tracking, and cumulative progression history.
- `src/engine/leaderboard.test.ts` — Vitest unit test suite (6 tests).
- `src/data/seedData.ts` — Initial **Cornish Store OTS** demo dataset (12 duelists, active 6-round Winter 2026 season, completed 4-round Autumn 2026 season).
- `src/utils/storage.ts` — `localStorage` persistence (`yugioh_ots_store_app_v1`), automatic store name migration (`Millennium Vault OTS` → `Cornish Store OTS`), and CSV standings export.
- `src/components/PodiumShowcase.tsx` — Top 3 season podium cards.
- `src/components/LeaderboardTable.tsx` — Standings table + Round-by-Round Matrix view, search, deck filter, and round-scrubber.
- `src/components/DuelistProfileModal.tsx` — Slide-over player profile drawer with SVG cumulative points chart and round log.
- `src/components/RoundsManager.tsx` — Two-step **Round Setup & Players** → **Large Score Entry Window (`96vw × 92vh`)** with `+`/`-` steppers, one-tap record presets (`4-0`, `3-1`, etc.), `Auto-Rank Placements`, inline walk-in player add (optional Konami ID), and Match Pairings mode.
- `src/components/MetaAnalytics.tsx` — Deck representation, win rates, and season scoring rules summary.
- `src/components/SeasonAndRosterModals.tsx` — Roster manager (add/inline-edit player name & optional Konami ID), header `Add Player` modal, and `CreateSeasonModal`.
- `src/components/StartScreen.tsx` — Launch screen with the Cornish Store logo: **Start** (view-only) and **Store admin access** (Supabase email + password sign-in).
- `src/utils/cloud.ts` — Supabase client, admin sign-in/out, remote fetch/push of the single `store_state` row, and realtime subscription.
- `supabase/schema.sql` — One-time database setup (table + RLS + realtime publication).
- `src/utils/files.ts` — Saves text files: Android share sheet via Filesystem + Share, browser download on web.
- `src/App.tsx` & `src/index.css` — Main shell, role gating (`viewer` vs `admin`), KPI summary strip, TV Display mode, and dark obsidian/gold styling.

## Saved Checkpoints

- `backups/cornish-ots-checkpoint-2026-12-01.zip` — Initial checkpoint before Score Entry window changes.
- `backups/cornish-ots-checkpoint-2026-12-01-final.zip` — Latest checkpoint including Large Score Entry window, **Cornish Store OTS** branding, optional Konami IDs, and these project notes.
- `backups/pre-android-backup-2026-12-01.zip` — Source snapshot taken before the Android (Capacitor) conversion.

## Web hosting (GitHub Pages)

- Public web app: **https://mustafakadhum1996-hash.github.io/cornish-ots-app/** — friends just open it and tap START (view-only, live-synced with Supabase).
- Repo: https://github.com/mustafakadhum1996-hash/cornish-ots-app (public source only; `.env` and Supabase secrets stay local / in repo secrets).
- `.github/workflows/deploy-pages.yml` builds `dist` and publishes on every push to `main`; `vite.config.ts` uses `base: './'` so assets resolve under the Pages subpath.
- Dev server equivalent: `npm run dev` → http://localhost:5173.

## Android App (Capacitor)

The same React build also ships as a native Android app via Capacitor. The device keeps all data locally in the WebView's `localStorage`, so the APK behaves exactly like the web app but works offline.

- `capacitor.config.ts` — appId `com.cornishstore.ots`, appName `Cornish OTS`, `webDir: dist`, dark system-bar styling.
- `android/` — Native Android Studio project (Gradle, version catalogs, manifest).
- `android/app/src/main/res/values/styles.xml` + `colors.xml` — Dark obsidian/gold app theme and splash background.
- `assets/icon-only.png`, `assets/icon-foreground.png`, `assets/icon-background.png`, `assets/splash.png` — Source art for launcher icons and splash screens (regenerate with `npx @capacitor/assets generate --android ...`).
- Fonts (Cinzel, Inter, JetBrains Mono) are bundled from `@fontsource` packages, so no network is needed.
- CSV export on Android writes to the cache dir and opens the Android share sheet (`@capacitor/share` + `@capacitor/filesystem`).
- The native splash screen uses the Cornish Store logo from `assets/cornish-logo.jpg` (composed in `assets/splash.png`).

### Start screen, roles, and cloud sync

- Every launch shows the logo start screen. **Start** enters view-only mode; **Store admin access** signs in with the store's Supabase admin email + password and enters Admin mode.
- Viewer mode hides every edit control (header actions, round scoring, roster editing) and shows a `VIEW ONLY` badge; **Konami IDs are hidden for viewers** in the podium, standings table, duelist profile and roster (admin still sees them). Admin mode shows an `ADMIN` badge, a `LIVE`/`OFFLINE` cloud badge, and a lock button that signs out and returns to view-only.
- Note: IDs are hidden in the UI only; the shared JSON row still contains them for anyone who reads the Supabase API directly.
- **Cloud sync (Supabase):** the whole store state lives in one row of `public.store_state` (`id = 1`, `state jsonb`). Guests read it; only the signed-in admin can insert/update. Realtime streams each save to every connected phone within seconds; admin saves are debounced ~800 ms and the last synced JSON is tracked to ignore echoes.
- Offline: the app still loads the last state from `localStorage` (`yugioh_ots_store_app_v1`) and shows `OFFLINE`; admin sign-in requires internet.
- Supabase setup (one time):
  1. Run `supabase/schema.sql` in the dashboard SQL Editor.
  2. Authentication → Users → Add user (the admin email + password), and disable "Allow new users to sign up" so nobody else can create an account.
  3. Fill `.env` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`; `.env` is git-ignored).
- JSON file backup/import stays as an offline fallback: admin **Backup** → share `cornish-ots-data-<date>.json`; viewer **Load Data** to restore (`{ app: 'cornish-ots-data', version: 1, state }`, validated by `parseStoreDataFile`).

### Android commands

- **Build web + copy into Android:** `npm.cmd run android:sync`
- **Open in Android Studio:** `npm.cmd run android:open`
- **Build debug APK:** `npm.cmd run android:apk` → output at `android/app/build/outputs/apk/debug/app-debug.apk` (a copy is kept at `Cornish-OTS-1.3-debug.apk` in the project root)
- **Install on a USB-connected device:** `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`

Build requirements: **JDK 21** (the Capacitor Android plugin module pins a Java 21 toolchain, so JDK 17 or 25 will fail), Android SDK platform 37 / build-tools 36, and `ANDROID_HOME` pointing at the SDK. A JDK 21 (Temurin 21.0.13.1) is installed at `%USERPROFILE%\.jdks\jdk-21.0.13.1+2`; set `JAVA_HOME` to it before building:

```bat
set JAVA_HOME=%USERPROFILE%\.jdks\jdk-21.0.13.1+2
set ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk
npm.cmd run android:apk
```

The debug APK is signed with the Android debug key, so it can be sideloaded directly (enable "Install unknown apps" for the file manager on the phone). For Play Store distribution, create a release keystore and run `gradlew bundleRelease` with a `signingConfig`.

