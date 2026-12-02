# CivicFix — Future Roadmap & Mobile App Plan

This document outlines the next-phase roadmap for scaling **CivicFix** across Web, Android, iOS, and municipal operations.

---

## 1. Mobile Apps (Android & iOS)

All mobile clients will connect to the existing **FastAPI (`/api/v1/*`)** backend, **Supabase Auth**, and **Cloudinary** media pipeline—sharing one database and role system (**Citizen**, **Field Worker**, **Administrator**).

### Phase 1: Installable PWA (Web + Android + iOS — Immediate)
- Add `vite-plugin-pwa` with Web App Manifest, app icons, and offline shell caching.
- Enable `capture="environment"` on photo upload inputs (`ReportIssuePage`, `WorkerTaskDetailPage`) for direct rear-camera capture on mobile.
- Support **"Add to Home Screen"** on Android Chrome and iOS Safari.

### Phase 2: Native Mobile App (Android APK & iOS IPA)
- **Recommended Stack**: **Capacitor** (wraps existing `frontend/` React app) or **Expo / React Native** (`mobile/`).
- **Native Capabilities**:
  - One-tap Camera & Gallery evidence capture (`@capacitor/camera` / `expo-camera`).
  - Automatic high-accuracy GPS tagging + EXIF coordinate extraction.
  - Native Push Notifications (FCM for Android, APNs for iOS) when issues are verified, assigned, or resolved.
  - Offline draft queue so citizens/workers in low-signal areas can capture photos and auto-sync when back online.
- **Design Consistency Across Web & Mobile**:
  - Preserve CivicFix's exact visual identity across web, Android, and iOS: forest green `#176B4D`, soft sage `#E8F1EC`, canvas `#F8FAF9`, border `#E5EBE7`, ink `#17231E`, muted `#68766F`, and consistent `rounded-xl` / `rounded-2xl` card boxes and status/priority badges.
- **Building iOS from Windows**:
  - Apple requires macOS/Xcode to compile and sign `.ipa` binaries.
  - Use **Expo EAS Build** (cloud macOS builds) or **GitHub Actions (`macos-latest`)** to build iOS `.ipa` and submit to TestFlight / App Store without owning a Mac, while testing live on iPhone via **Expo Go** or **PWA**.

---

## 2. AI & Automation Enhancements
- **Image Vision Triage**: Auto-detect pothole severity, streetlight damage, or garbage overflow directly from uploaded photos using Gemini Vision.
- **Duplicate Clustering**: Automatically group nearby duplicate citizen reports into a single parent ticket for workers.
- **Smart Route Optimization**: Multi-stop TSP route ordering for field crews based on live traffic and SLA priority.

---

## 3. Municipal Governance & Operations
- **Automated SLA Escalation Alerts**: Notify administrators when Critical (12h) or High (24h) issues approach breach.
- **Scheduled Maintenance & Exports**: Weekly PDF/CSV municipal performance reports for city leadership.
- **Multilingual Support (i18n)**: Regional language support (Hindi, Bengali, etc.) for citizen reporting accessibility.

---

## 4. Production Hardening
- Move rate-limiting and caching to Redis.
- Add end-to-end Playwright tests for Citizen, Worker, and Admin workflows.
- Configure automated CI/CD (GitHub Actions → Vercel Frontend + Render/Cloud Run Backend).

---

## 5. Phone / Mobile Verification Options (Future Integration)

Currently, CivicFix validates and normalizes phone numbers to **E.164** format using Python `phonenumbers` (`Valid Format`) without sending live SMS OTPs. When moving to real mobile-number ownership verification, choose one of the two planned options below:

### Option A: Firebase Phone Auth (Real SMS OTP)
- **How it works**: Integrates Firebase Phone Authentication (`signInWithPhoneNumber`) on the frontend and verifies the Firebase ID token in FastAPI before setting `phone_verified = TRUE` on `profiles`.
- **Cost & Quota**: Includes **10 free live SMS/day** on the Blaze (pay-as-you-go) plan + unlimited free test phone numbers in development; no DLT setup needed for basic Firebase testing, though a billing card must be linked.
- **Best for**: Sending standard 6-digit SMS OTPs to any mobile number without requiring users to install another app.

### Option B: Telegram Bot Contact Verification (\$0 Forever)
- **How it works**: Create a free bot via `@BotFather` (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_BOT_USERNAME`) and use FastAPI's existing `httpx` client with Telegram's Bot API. Users click **Verify via Telegram** on their Profile and tap Telegram's native **Share My Phone Number** (`request_contact`) button, which returns their carrier-verified phone number to CivicFix.
- **Cost & Quota**: **\$0 carrier fees forever**, no billing card required, and no TRAI/DLT registration required.
- **Best for**: Zero-budget production verification when citizens/workers already have Telegram installed.
