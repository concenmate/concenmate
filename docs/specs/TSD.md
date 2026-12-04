# Technical Specification Document (TSD)
## ConcenMate (書伴) — Online Study Platform

**Status:** As-built technical specification for review (production `v1.230.3`, 12 November 2026)  
**Requirements sources:** `UR.md`, `FSD.md`  
**Codebase:** GitHub `concenmate/concenmate` (production), `concenmate/concenmate-staging` (staging)  
**Boundary:** Serverless web app on Firebase; one self-hosted media server for live streaming. No payments, no media recording.

---

## 1. Technical Decisions

| Concern | Decision | Rationale |
|---|---|---|
| Front end | Plain HTML/CSS/JavaScript, no framework, no build step | Owner deploys by uploading files; no toolchain to maintain |
| Hosting | GitHub Pages behind Cloudflare DNS | Free static hosting with custom domain |
| Auth | Firebase Authentication, email/password (login ID mapped to an internal email) | Free tier, works with Firestore rules |
| Database | Cloud Firestore (native mode) | Real-time listeners for rooms, chat, streams; rules-based security |
| Server logic | Cloud Functions 2nd gen, Node.js 22, `firebase-functions` v7, `firebase-admin` v12, region `asia-east1` | Close to Hong Kong; pay per use |
| Files | Firebase Storage | Rules-protected; same project |
| Room video | Browser WebRTC mesh (max 4 people), Firestore signalling, Cloudflare Realtime TURN fallback | No media server cost for rooms; direct connections are free |
| Live streaming | Self-hosted LiveKit SFU (Docker, Caddy TLS, Redis) on Vultr Tokyo `vc2-2c-4gb`, US$20/month with 3 TB traffic; `livekit-client` 2.22.4 from jsDelivr | Fixed monthly cost instead of per-minute SaaS pricing |
| Image moderation | Google Cloud Vision SafeSearch (`@google-cloud/vision` v4) | Blocks unsafe avatars and photos |
| Email | EmailJS REST API called from Functions (private key in Secret Manager) | Free 200 emails/month |
| Abuse protection | Firebase App Check with reCAPTCHA Enterprise | Blocks scripted API use |
| PDF processing | `pdf-lib` | Tutor note preview pages |
| Firebase JS SDK | v12.19.0 via `gstatic.com` ES modules | No bundler |
| Secrets | Firebase Functions Secret Manager (`defineSecret`) | Never in browser or repository |
| Testing | Playwright (E2E), Firebase Emulator + `@firebase/rules-unit-testing` (rules) | Run locally before release |

## 2. Repository Structure

```text
concenmate/                          # GitHub Pages root (production repo); layout from v1.230.4
├── index.html                       # HTML, CSS, small inline scripts, APP_VERSION, IS_PROD_SITE switch,
│                                    #   appConfirm/appPrompt dialogs, cmIcon/cmNavSvg line icons
├── js/
│   ├── i18n.js                      # Translation dictionary (zh-Hant / en / yue) and window.t()
│   ├── app-features.js              # Chat dock, gacha, sticker book, Q&A, friends, calendar, diary,
│   │                                #   follows, avatar crop, levels, secondary-account UI, onboarding, PWA
│   ├── app-core.js                  # ES module: Firebase init, App Check, auth state, registration,
│   │                                #   login, password change, account deletion, room lobby listeners
│   ├── room-video.js                # Video rooms: WebRTC, camera/mic, heartbeat, anti-idle, scoring,
│   │                                #   award retry queue, white noise, group photo, reports
│   ├── stream.js                    # Study with me: lobby, host, viewer, comments, fullscreen,
│   │                                #   host/viewer scoring timers
│   ├── admin-panel.js               # Admin panel: two-level tabs, all admin tools, cost dashboard
│   └── tutor-panel.js               # Tutor menu, note management, Materials Centre
├── assets/
│   ├── images/                      # Logos, Ottie, reactions, stones, gacha machine, social preview
│   ├── icons/                       # Favicons and PWA app icons
│   └── sounds/                      # Room background sounds
├── functions/
│   ├── index.js                     # All Cloud Functions (~3,700 lines)
│   └── package.json                 # Node 22; vision, firebase-admin, firebase-functions, pdf-lib
├── firestore.rules                  # Firestore security rules (~970 lines)
├── firestore.indexes.json           # Composite indexes and field overrides
├── storage.rules                    # Storage security rules
├── firebase.json                    # Deploy targets: firestore, storage, functions
├── manifest.webmanifest, sw.js      # PWA (service worker must stay at the root for scope)
├── favicon.ico, robots.txt, sitemap.xml, CNAME   # Must stay at the root
└── README.md

concenmate-app/ (owner's computer, not in the repo)
├── docs/                            # ARCHITECTURE.md, PROGRESS.md, legal/, specs/ (these documents)
├── tests/
│   ├── e2e/                         # Playwright suite (runs against staging)
│   └── rules/                       # Firestore rules suite (runs on the emulator)
├── design/                          # Ottie artwork and brand source files
└── marketing/                       # Marketing material
```

Approximate size: front end ~26,000 lines across 8 files; Functions ~3,700 lines; rules ~1,100 lines.

## 3. Environments and Deployment

### 3.1 Environments

| | Staging | Production |
|---|---|---|
| Web | `concenmate.github.io/concenmate-staging/` | `concenmate.com` |
| Firebase project | `concenmate-dev` | `concenmate-app` |
| Billing | Blaze, budget alert | Blaze, budget alert; in-app budget guard |
| LiveKit | Shared `live.concenmate.com` | Shared `live.concenmate.com` |

Project selection happens at page load:

```js
window.IS_PROD_SITE = ['concenmate.com', 'www.concenmate.com'].includes(location.hostname);
// prod → concenmate-app config; anything else → concenmate-dev config + test banner
```

### 3.2 Release procedure

1. Edit files locally; bump `window.APP_VERSION` and every `<script src="...js?v=<version>">` query string (7 scripts).
2. Run `node --check` on every JS file and on each inline script block.
3. Back end (if changed): `firebase deploy --only firestore:rules,firestore:indexes,functions --project concenmate-dev`.
4. Upload changed front-end files to the staging repo via GitHub web upload; wait for the Pages build.
5. Run `tests/rules` (`npm test`) if rules changed, and `tests/e2e` (`npm test`) against staging.
6. Manually verify the changed feature on staging.
7. Deploy back end to production: same command with `--project concenmate-app`.
8. `git add -A && git commit && git push` to the production repo; tag meaningful releases (`git tag -a vX.Y.Z`).

There is no CI pipeline; steps are run by hand from the owner's Mac.

### 3.3 Secrets

Set per project with `firebase functions:secrets:set <NAME> --project <project>`:

| Secret | Used by |
|---|---|
| `EMAILJS_PRIVATE_KEY` | Verification, password reset, school-email emails |
| `CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN` | `getTurnCredentials` |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Stream tokens, room status, room deletion, award checks, account deletion |
| `VULTR_API_KEY` | Cost dashboard (Vultr API access control must allow any IPv4 and IPv6, because Functions egress IPs vary) |

## 4. Back-End Modules (`functions/index.js`)

The file is organised by section. Key internal helpers:

| Area | Helpers |
|---|---|
| Rate limiting | `checkRateLimit(key, max, windowMs)` — fixed-window counter in `rateLimits/{key}`; `overRate()` wrapper for triggers |
| Email | `sendEmailJsServerSide`, `sendPasswordResetEmailServerSide`, `getSiteBaseUrl` |
| Gacha | `loadGachaConfigData`, `rollGachaSticker`, `stickerRarityOf`, `collapseDuplicateStickers`, `readFragmentRules` |
| Scoring and levels | `getScoringRules` (30 s cache), `getPresenceCheckIntervalMin`, `getLevelRewardRules`, `goldenHourNow`, `levelFromExp`, `stoneTypeAtLevel`, `unlockedStoneTypes`, `backfillStones` |
| Time | `getHongKongDateStr`, `getServerMonthStr`, `hkMinuteOfDay`, `currentSchoolYearHK` |
| Moderation | `getModerationRules`, `isUserSuspendedNow`, `filterStreamText`, `moderateTextDoc` |
| Identity | `isAdminUserData`, `isSuperAdminUserData`, `assertIsAdmin`, `isMinorUser`, `userAgeYears`, `isSecondaryEligible` |
| Secondary | `schoolEmailDomainOk`, `hashEmail` (SHA-256), `domainDocId` |
| Leaderboards / profiles | `adjustSchoolLeaderboard`, `adjustSchoolLeaderboardMonthly`, `buildPublicProfile` |
| Streaming | `livekitToken` (JWT signing), `livekitRoomService` (Twirp API), `livekitRoomStatus`, `streamIsLive`, `getStreamingFullRules`, `loadStreamActor` |
| Cost | `gcpAccessToken` (metadata server), `monitoringDaily`, `vultrGet`, `computeCostDashboard`, `applyBudgetGuard`, `isStreamingBudgetPaused` (60 s cache) |
| Relay | `readTurnSettings`, `rtcMonthKey` |

Configuration documents are cached in memory for 30–60 seconds per function instance to reduce reads.

### 4.1 External integrations

| Integration | Call | Failure handling |
|---|---|---|
| Cloud Vision | `safeSearchDetection` on uploaded image bytes | Reject upload on error or unsafe result |
| EmailJS | HTTPS POST with private key | Surface formal error; count sent emails for cost |
| Cloudflare TURN | Generate 6-hour credentials | Browser falls back to public STUN |
| LiveKit | JWT tokens (10-minute TTL); `ListParticipants`, `DeleteRoom` | Unknown status keeps previous state; never ends a stream on API error |
| Vultr API | `/account/bandwidth`, `/account`, `/instances/{id}/bandwidth` | Fall back to internal viewer-minute estimate |
| Cloud Monitoring | Firestore read/write/delete counts, Run request count, Storage bytes/egress | Show "unavailable" and the error text |

## 5. Data Design

### 5.1 Conventions

- Document IDs: Firebase auto IDs, or natural keys where uniqueness matters (`usernames/{loginId}`, `follows/{a}_{b}`, `streamWatch/{uid}`, `schoolEmailIndex/{sha256}`).
- Timestamps: epoch milliseconds (`Date.now()`); date strings `YYYY-MM-DD` and month strings `YYYY-MM` in Hong Kong time.
- Fractional rewards: integer `points`/`exp` plus `pointsFrac`/`expFrac` (0 ≤ x < 1, 3 decimals).
- Counters (`participantCount`, `commentCount`, `followerCount`) are updated with transactions or `increment()`.
- Server-only collections have `allow read, write: if false` (or admin-read only); Functions use the Admin SDK.

### 5.2 Firestore rules design

Key helper functions in `firestore.rules`:

| Helper | Purpose |
|---|---|
| `isAdmin(database)` / `isSuperAdmin(database)` | Read `admin_config/adminIds` |
| `isSecondaryEligibleData(data)` | Four-condition secondary check using `request.time` |
| `currentSchoolYear()` | School year from `request.time` (HK offset) |
| `viewerRoomPool(database)` | `secondary` or `public` for the requester |
| `isRoomParticipant(database, roomId)` | `exists()` on the participant document |
| `hasValidRoomEntryTicket(...)` | Unexpired server-issued ticket required to create a participant doc |
| `roomCounterUpdateOk(...)` | Allows ±1 participant-count changes only by the joining/leaving user |

Representative rules:

```js
match /users/{uid} {
  allow read: if request.auth.uid == uid || isAdmin(database);
  // update: only allow-listed profile fields; points/exp/hours/strikes are server-only
}

match /rooms/{roomId}/participants/{uid} {
  allow read: if request.auth != null &&
    (request.auth.uid == uid || isRoomParticipant(database, roomId) || isAdmin(database));
  allow create: if request.auth.uid == uid && hasValidRoomEntryTicket(database, roomId);
}

match /adminCost/{docId} {
  allow read: if isSuperAdmin(database);
  allow write: if false;
}
```

### 5.3 Indexes

`firestore.indexes.json` holds composite indexes (for example `studyPhotos(uid ASC, createdAt DESC)`, `streams(hostUid, status)`) and collection-group field overrides for `comments.authorUid` and `comments.uid`, used by account deletion.

### 5.4 Transaction rules

- `awardStudyPoints`, `spendGachaPoints`, `followUser`/`unfollowUser`, and room join run in Firestore transactions.
- Award transaction reads user doc and credit-bucket doc, checks suspension, then writes user and bucket together.
- Room join: transaction reads room, checks capacity, writes participant doc and `participantCount + 1`.
- Room leave: batch deletes participant doc and writes `participantCount - 1`.

## 6. Scoring Engine

`awardStudyPoints` is the single writer for points, EXP, hours, daily/monthly minutes, stones, qualified days, and level rewards.

```js
// validation
if (points !== ptsPerMinute && points !== presenceCheckBonus) reject();
if (![0, 1/60].includes(hoursIncrement)) reject();

// context: exactly one of
//   room:   rooms/{roomId}/participants/{uid} exists
//   host:   streams/{id}.hostUid == uid && live && noVideoCount == 0
//   viewer: streams/{id} live && streamWatch/{uid}.streamId == id
//           && now - confirmedAt <= 30 min && not blocked && present in LiveKit
const rate = isViewer ? 0.5 : 1;

// credit bucket (rateLimits/studyAwardBucket_{uid})
credit = min(5, prevCredit + (now - prevAt) / 60_000);
if (credit < 1) reject('too frequent');

// fractional accumulation
ptsTotal = points * rate + pointsFrac;   ptsGain = floor(ptsTotal);
expTotal = points * goldenExp * rate + expFrac;   expGain = floor(expTotal);
stoneMinutes += goldenStone * rate;   while (stoneMinutes >= 15) awardStone();
```

Server time decides today, month, and qualified days (`minMinutesPerDay`, default 15).

## 7. Real-Time Media

### 7.1 Video rooms (WebRTC mesh)

- Signalling through `rooms/{id}/signals` and `candidates` with Firestore listeners.
- Perfect negotiation: the peer with the smaller UID is polite; `_makingOffer` flag avoids glare.
- Video capped at 500 kbps, 15 fps, 640×480 (`degradationPreference: maintain-resolution`).
- ICE servers: Cloudflare TURN credentials from `getTurnCredentials` (6-hour validity), fallback to public STUN.
- Connection type (direct/relay/failed) and relay minutes reported via `reportRtcResult` to `admin_config/rtcStats_YYYYMM`; relay usage reported every 5 minutes.

### 7.2 Live streams (LiveKit SFU)

- Server: Ubuntu 24.04, Docker Compose with LiveKit Server, Caddy (automatic TLS), Redis; DNS `live` and `turn` subdomains (DNS only, not proxied).
- Host publishes camera 480p/15 fps with simulcast layers h180 and h360; adaptive stream and dynacast enabled.
- Tokens: host `canPublish`, viewer `canSubscribe` only; 10-minute TTL; identity = Firebase UID.
- Heartbeat: host calls `streamHeartbeat` every 60 s; server calls `ListParticipants`, sets `viewerCount`, increments `liveViewerMinutes` for cost, and ends the stream after 2 misses of host video.
- Clean-up: `cleanupStaleStreams` every 10 minutes ends streams idle for 3 minutes and calls `DeleteRoom`; deletes streams (with sub-collections, via `recursiveDelete`) ended more than 90 days ago, at most 10 per run.

## 8. Client Implementation

### 8.1 Script loading

Load order in `index.html`:

```html
<script src="js/i18n.js?v=1.230.4"></script>
<script src="js/app-features.js?v=1.230.4"></script>
<script type="module" src="js/app-core.js?v=1.230.4"></script>
<script src="js/room-video.js?v=1.230.4"></script>
<script src="js/stream.js?v=1.230.4"></script>
<script src="js/admin-panel.js?v=1.230.4"></script>
<script src="js/tutor-panel.js?v=1.230.4"></script>
```

Classic scripts share global scope; `app-core.js` is a module and exposes functions on `window`. Top-level function declarations in classic scripts become `window` properties automatically. Assigning a wrapper with the same name (for example `window.awardStudyPoint = (p,h) => awardStudyPoint(p,h)`) creates infinite recursion; this caused a bug in v1.230.0, fixed in v1.230.2.

### 8.2 Data access patterns

- One `onSnapshot` on the user's own document after login; other screens reuse `window.currentUser`.
- Lobby, chat dock, presence, stream lobby, and stream comments use scoped real-time listeners that are unsubscribed when leaving the view.
- Admin user list uses cursor pagination (50 per page, `orderBy(documentId())`, `startAfter`) and `getCountFromServer` for the total; search is server-side prefix match on login ID, username, contact email, plus exact UID.
- Callable functions are invoked through `window.callCloudFunction(name, data)`, which maps errors to friendly text (`window.friendlyErrorText`).

### 8.3 Internationalisation

- `i18n.js` dictionary keyed by string ID with `zh-Hant`, `en`, `yue` values (about 960 keys).
- `window.t(key, fallback)` returns the active language; `data-i18n` and `data-i18n-placeholder` attributes are applied by `applyAppLanguage()`.
- Admin panel and some tutor screens are Chinese only.

### 8.4 UI components

- `window.appConfirm(message)` / `window.appPrompt(message, default)` return Promises; z-index above fullscreen views.
- `window.cmIcon(key, size)` and `window.cmNavSvg(key)` render inline SVG line icons (Lucide, MIT licence); no emoji.
- `window.showToast(message, icon)` filters any raw "Firebase:" text.

## 9. Background Jobs

| Job | Type | Schedule | Notes |
|---|---|---|---|
| `cleanupStaleStreams` | `onSchedule` | Every 10 min | Needs LiveKit secrets |
| `recordCostDaily` | `onSchedule` | `17 */3 * * *` Asia/Hong_Kong | Needs Vultr secret; 120 s timeout; applies budget guard |
| Leaderboard / public profile sync | `onDocumentWritten` on `users/{uid}` | On write | Reads full post-write document |
| Text moderation | `onDocumentCreated` / `onDocumentWritten` | On write | Deletes over-limit items, rewrites filtered text |
| Room cleanup | Browser (`gcStaleRooms`) | On lobby update | Deletes rooms idle 5 min (allowed by rules) |
| Award retry | Browser | Every 20 s | Re-sends queued awards in order |

## 10. Security and Operations

### 10.1 Controls

- App Check (reCAPTCHA Enterprise) is initialised on page load for all Firebase services.
- All callable functions check `request.auth` and apply per-user rate limits.
- Admin functions re-check the admin list on the server.
- `deleteMyAccount` requires `auth_time` within 5 minutes and `confirm === "DELETE"`.
- User-supplied text is HTML-escaped before rendering (`window.escapeHtml`).
- Contact-detail filters cover URLs, domain names, @handles, and 8+ digit numbers; stream comments and posts also block messaging-app names and phrases such as "add me"; friend chat uses only the first five patterns. Streams add an admin-editable banned-word list.
- Staging can never write production data because the project is selected by hostname.

### 10.2 Cost model (current production estimate)

| Item | Free allowance | Current cost |
|---|---|---|
| Vultr LiveKit server | 3 TB/month included | US$20/month fixed |
| Domain | — | ≈US$0.87/month |
| Firestore | 50k reads, 20k writes per day | US$0 |
| Cloud Functions | 2M calls/month | US$0 |
| Storage | 5 GB | US$0 |
| Cloudflare TURN | 1,000 GB/month | US$0 (cap 900 GB) |
| EmailJS | 200 emails/month | US$0 |
| Firebase Auth | 50k monthly active users | US$0 |

Budget guard default: off until a budget is set; production budget set to US$30/month.

### 10.3 Logging

- Functions use `console.warn`/`console.error` (Cloud Logging).
- Admin actions → `adminAuditLog`; system actions (budget pause/resume, account deletion) → `adminLogs`.
- No secrets, passwords, or tokens are logged.

## 11. Test Strategy

### 11.1 Rules tests (`tests/rules/`)

Firebase Emulator, `node:test`, `@firebase/rules-unit-testing` v4. 66 tests in 8 suites:

1. Private data: users read only their own document.
2. Anti-cheat: users cannot change points, hours, EXP, strikes, or birth date.
3. Registration: allowed fields, education year, school-email fields.
4. Server-only collections are unreadable and unwritable.
5. Admin config: only super admins write.
6. Presence.
7. Friends and chat: no writes before friendship; messages immutable; no impersonation.
8. Rooms: host-only renaming, counter protection, entry ticket required, participant list only for participants, signals only for participants.

### 11.2 End-to-end tests (`tests/e2e/`)

Playwright against staging with dedicated test accounts (credentials in a local `.env`, never committed). 26 tests:

- Account and gacha flows.
- Layout on small Android, iPhone SE, iPhone 15, Pixel, iPad, desktop Chrome and Safari, in Chinese and English.
- Privacy: other users cannot read private data but can read the public card.
- Room: join, connect, camera, leave, rejoin with two browsers.
- Social: friend request, accept, message, remove.

### 11.3 Known test gaps

- No automated tests for Cloud Functions logic (scoring, streaming, deletion); verified manually on staging.
- No automated test for live streaming (needs a real LiveKit server and camera).
- No load testing.

## 12. Known Technical Debt and Risks

| Item | Impact | Proposed fix |
|---|---|---|
| Single 3,700-line `functions/index.js` | Hard to review and test | Split by domain into modules |
| No build step; large global-scope scripts | Name collisions (see 8.1), no tree-shaking | Gradual move to ES modules |
| Data-overview admin tab reads all users | Read cost grows with users | Use aggregate counters |
| Avatars stored as base64 in user documents | Larger documents and reads | Move to Storage URLs |
| No CI; manual deployment | Human error risk | GitHub Actions for checks and tests |
| Registration does not check `moderationArchive` | Banned users could re-register after self-deletion | Check archive by login ID / email |
| Self-reported birth date | Age checks can be bypassed by lying | Accepted risk; admin can correct |
| Shared LiveKit server for staging and prod | Staging tests affect prod capacity | Acceptable at current scale |

## 13. Definition of Done

A change is complete only when:

- `APP_VERSION` and all seven `?v=` strings are updated.
- All JS files and inline scripts pass `node --check`.
- New user-facing text is in formal written Chinese and added to `i18n.js` for English and Cantonese.
- Rules changes have matching rules tests, and `tests/rules` passes.
- Back end is deployed to `concenmate-dev` first and the feature is verified on staging.
- `tests/e2e` passes against staging.
- Production back end and front end are deployed, and the release is tagged if meaningful.
- `PROGRESS.md` (and `ARCHITECTURE.md` / legal texts when relevant) are updated.
