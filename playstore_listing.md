# Google Play Store Listing: LatCam

> Fill in everything in `[square brackets]` before publishing.

## Basic App Details

**App Name (max 30 chars):**
LatCam: GPS Camera & Timestamp

**Short Description (max 80 chars):**
Geo-tagged photos with address, GPS, time & tamper-evident fingerprints.

**Full Description (max 4000 chars):**

LatCam is a GPS camera for field teams, inspectors, surveyors, contractors, real estate professionals and anyone who needs to record where and when a photo was taken.

Every photo is stamped with the address, GPS coordinates, accuracy, compass bearing, date, time and time zone, and the same details are saved inside the photo file (EXIF). Each photo also gets a unique reference number and a digital fingerprint, so you can check later whether the file has been changed.

📍 LOCATION & TIME STAMP
• Address, latitude/longitude (decimal or degrees-minutes-seconds), GPS accuracy, altitude and compass bearing
• Date, time and time zone
• Your name, organisation and employee ID (optional)
• Project / site / case number and notes
• Choose exactly which details appear on the photo
• Clean, professional stamp with no app branding

🛡️ TAMPER-EVIDENT RECORDS
• Unique reference number for every photo
• SHA-256 fingerprint recorded when the photo is saved
• One-tap "Verify" shows whether a photo has been modified since it was saved
• Hash-chained audit log of every capture and deletion
• Warns when a mock / fake GPS app is detected (Android)

🖼️ GALLERY
• Swipe between photos, pinch to zoom, double-tap to zoom
• Search by place, project, note or reference number
• Select several photos to save to your phone gallery or delete
• Photo details: coordinates, accuracy, address, device, fingerprint and "Open in Maps"

✍️ MANUAL STAMP
• Add a location and time stamp to a photo you already have
• Look up coordinates from an address, or the address from coordinates
• Manually stamped photos are labelled "Manual" inside the app

👴 EASY FOR EVERYONE
• Short welcome guide, labelled buttons and a large-text mode
• Live GPS-strength indicator
• App lock with fingerprint, face or phone PIN

🔒 PRIVATE BY DESIGN
• No account, no ads, no analytics, no tracking
• Photos and records stay on your phone unless you choose to share them

IMPORTANT
Location accuracy depends on your device's GPS signal, and the time comes from your device's clock. LatCam records information to help you document your work. It does not guarantee that a photo will be accepted as evidence by any court, authority or organisation, and it does not stop a device owner from changing their phone's clock or settings. Please use LatCam lawfully and respect other people's privacy.

---

## Categorization & Tags

**Category:** Photography (alternative: Tools)
**Tags / Keywords:** GPS camera, timestamp camera, geotag photo, location stamp, site photo, inspection camera, field report photo, coordinates camera.

> Avoid words such as "indisputable", "court-proof", "legally valid" or "tamper-proof" in the listing, screenshots or ads. They promise more than any app can guarantee and can be used against you. "Tamper-evident" is accurate.

---

## Store Listing Contact Details

- **Developer name:** [Your name or company]
- **Email:** [support email you actually monitor]
- **Privacy Policy URL:** [public URL where `privacy_policy_and_terms.md` is published — required by Google Play]
- **Website (optional):** [URL]

---

## Required Visual Assets Checklist

1. **Hi-res icon (512 × 512 px):** `store-assets/playstore-icon-512.png` ✅
2. **Feature graphic (1024 × 500 px):** `store-assets/playstore-feature-graphic-1024x500.png` ✅
3. **Phone screenshots (at least 2; 4–8 recommended, 1080 × 1920 or larger, 9:16):** capture these from the real app (Volume Down + Power). Suggested set:
   1. Camera screen with the live stamp and a strong GPS signal
   2. A saved photo showing the stamp clearly
   3. Gallery grid
   4. Photo details showing "Verified authentic"
   5. Manual stamp screen with the preview
   6. Settings → "What to print on photos"
   Use a sample name, organisation and location: never real people's personal details. Screenshots must show the real app; Google rejects mock-ups of features the app does not have.

To regenerate the icon, splash and store graphics: `node scripts/generate-brand-assets.js <outDir>`, then copy the files into `assets/` and `store-assets/`.

---

## App Content Declarations

**Ads:** No, the app contains no ads.

**Target audience:** 18+ (the app is made for work and personal documentation, not for children).

**Government app:** No. Do not claim to represent any government body.

**Data safety form (suggested answers — confirm against the final build):**

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | No. Photos, location, names and records are processed and stored only on the device. |
| Is data encrypted in transit? | Not applicable: the app does not send user data to the developer. |
| Can users request data deletion? | Users delete data themselves in the app, or by uninstalling the app. The developer holds no copy. |

Notes for the form:
- Address lookup uses the operating system's geocoding service (Google Play services on Android). Google's guidance treats on-device processing that you do not receive as not "collected" by you. If you are unsure, you may declare **Location → Precise location → processed ephemerally, not shared, used for app functionality** to be conservative.
- Fingerprint / face unlock is handled entirely by the operating system. The app never receives biometric data.

---

## Permission Declarations (copy into Play Console where asked)

**CAMERA**
> Used to take photos inside the app. Photos are saved on the device.

**ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION**
> Used only while the app is open, to stamp the current GPS coordinates, accuracy and address on photos the user takes, and when the user taps "Use my location" in Manual Stamp. Location is never collected by the developer and is not used in the background.

**USE_BIOMETRIC** (added by the app-lock feature)
> Optional app lock. Authentication is handled by the operating system; the app only receives success or failure.

**READ_MEDIA_IMAGES / READ_EXTERNAL_STORAGE / WRITE_EXTERNAL_STORAGE**
> ⚠️ Remove these from `app.json` before submitting. LatCam no longer needs broad photo access: it saves to the gallery with add-only access and picks photos through the system photo picker. Since 2024 Google Play rejects apps that request READ_MEDIA_IMAGES without a core need for broad, persistent photo access.

---

## Before You Publish

- [ ] Replace every `[placeholder]` in this file and in `privacy_policy_and_terms.md`.
- [ ] Publish the privacy policy and terms at a public URL and add it to Play Console and inside the app (Settings → About).
- [ ] Remove unneeded media permissions from `app.json` (see above).
- [ ] Have a lawyer in your country review the privacy policy and terms, especially if you sell to government or enterprise customers.
