# KuroReader

**KuroReader** is a unified, multi-source **Manga, Manhwa & Manhua Reader** available on **Web** and **Android**, with cross-device cloud sync and **AniList** tracking.

- **Web App:** [https://kuro-reader.vercel.app](https://kuro-reader.vercel.app)
- **Android APK (Latest Release):** [Download from GitHub Releases](https://github.com/kanjilalrupam/kuro-reader/releases/latest)

---

## Features

- **Unified Multi-Source Catalog:** Browse and search across MangaDex, Webtoons, Asura Scans, Thunderscans, and 18+ active scanlation groups in a single interleaved feed with **Format** (`All`, `Manhwa`, `Manga`, `Manhua`), **Status** (`Ongoing`, `Completed`, `Hiatus`, `Cancelled`), and **Popular / Latest** filters.
- **Modern Reader Experience:**
  - Webtoon vertical scroll, Manga (RTL), and Single-page (LTR) modes
  - Floating glassmorphic HUD with an **interactive page scrubber**, **Quick Chapter Picker**, and **Night Dimmer**
  - **Exact Auto-Resume:** Automatically resumes where you left off (e.g., 40% read → continues at 41%) with immediate progress flushing
- **AniList Integration:**
  - Official AniList titles, high-resolution cover images, **Alternative Names**, and **Anime Adaptation** cards
  - **AniList OAuth Sync:** Connect your AniList account to auto-sync chapter progress and import your AniList Manga List directly into your Collection & Reading History
  - **CSV Import:** Upload or paste a tracking CSV (`title,chapter,folder,url_mal,url_al,url_mu`) to import into both KuroReader and AniList
- **Cross-Device Sync & Themes:**
  - Email/Password/Username & Google SSO authentication via Supabase syncing Library & Reading History across Web and Android
  - Persistent **Light / Dark mode** switch across all screens

---

## Download & Install (Android)

1. Go to the [Latest GitHub Release](https://github.com/kanjilalrupam/kuro-reader/releases/latest).
2. Download `KuroReader-v2.0.0.apk`.
3. Open the APK on your Android device (allow "Install from unknown sources" if prompted).

---

## Local Development

### Web (Next.js)
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### Android (Expo / React Native)
```bash
cd mobile
npm install
npx expo run:android
```

### Build Production Android APK
```bash
cd mobile/android
./gradlew assembleRelease
```
Output APK: `mobile/android/app/build/outputs/apk/release/app-release.apk`.