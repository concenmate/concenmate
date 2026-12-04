# Functional Specification Document (FSD)
## ConcenMate (書伴) — Online Study Platform

**Status:** As-built specification for review (production `v1.230.3`, 12 November 2026)  
**Source requirements:** `UR.md`  
**Technical detail:** `TSD.md`  
**Scope:** Hong Kong secondary-school students and general learners; web app (PWA); no payments.

---

## 1. Product Definition

ConcenMate is a web application where students study on camera with peers, earn rewards for continuous study time, and share progress socially. It has three study modes:

1. **Video study rooms** — 2- or 4-person peer-to-peer camera rooms.
2. **Study with me live streams** — one host on camera, many viewers who comment.
3. **Solo motivation tools** — daily goal, study calendar, diary, pet companion (Ottie), leaderboards.

The system must remain safe for minors and cheap to run:

- Scoring, rewards, publishing, and moderation are decided on the server, never in the browser.
- Secondary students are separated from adults in the secondary room area.
- No video or audio is recorded or stored.
- Running cost is shown to the administrator and capped automatically.

## 2. Implementation Baseline

| Layer | Technology | Responsibility |
|---|---|---|
| Static front end | Plain HTML/CSS/JavaScript (no build step), hosted on GitHub Pages | All screens, browser-side WebRTC and live-stream client |
| Authentication | Firebase Authentication (email/password) | Login, session, re-authentication |
| Database | Cloud Firestore | All application data, real-time listeners |
| File storage | Firebase Storage | Sticker images, study photos, tutor PDFs |
| Server logic | Firebase Cloud Functions v2 (Node.js 22, region `asia-east1`) | Scoring, rewards, publishing, moderation, verification, cost control |
| Abuse protection | Firebase App Check (reCAPTCHA Enterprise) | Blocks requests from outside the real site |
| Image moderation | Google Cloud Vision SafeSearch | Avatar and study-photo checks |
| Email | EmailJS (sent from the server) | Verification, password reset, school-email links |
| Room relay | Cloudflare Realtime TURN | Relays room video when direct connection fails |
| Live streaming | Self-hosted LiveKit SFU on Vultr Tokyo (`live.concenmate.com`) | Forwards host video to viewers |
| DNS / domain | Cloudflare | `concenmate.com`, `live`, `turn` subdomains |

## 3. Architecture

```text
Browser (student / admin)
  ├─ Static site (GitHub Pages: concenmate.com)
  ├─ Firebase Auth ── login session
  ├─ Firestore ───── data reads + real-time listeners (rules-protected)
  ├─ Callable Cloud Functions ── every action with real consequences
  ├─ WebRTC peer-to-peer (rooms) ── Cloudflare TURN relay fallback
  └─ LiveKit client (streams) ── Vultr LiveKit SFU

Cloud Functions (asia-east1)
  ├─ Callable functions (onCall)       — scoring, rewards, publishing, moderation …
  ├─ Firestore triggers                 — leaderboard sync, public-profile sync, content filtering
  ├─ Scheduled jobs                     — stale-stream cleanup, cost recording/budget guard
  └─ External calls                     — Vision, EmailJS, Cloudflare TURN, LiveKit, Vultr, Cloud Monitoring
```

### 3.1 Environments

| Environment | Web address | Firebase project | Data |
|---|---|---|---|
| Staging | `concenmate.github.io/concenmate-staging` | `concenmate-dev` | Test data only |
| Production | `concenmate.com` | `concenmate-app` | Real users |

The page chooses the Firebase project by hostname (`window.IS_PROD_SITE`). Any hostname other than `concenmate.com` uses the dev project and shows a test-environment banner. Both environments share the same LiveKit server.

### 3.2 Design constraints

- Store times as epoch milliseconds; calculate "today", "this month", and "school year" on the server in Hong Kong time.
- Treat every value from the browser as untrusted; re-check eligibility and recalculate amounts on the server.
- Users may read their own private document; other users read only a public copy.
- Every state-changing function requires login and has a per-user rate limit.
- Prefer counters, caches, and pagination over reading whole collections (cost).

## 4. Roles and Permissions

| Role | Permissions |
|---|---|
| Visitor | Landing page, legal pages, register, log in |
| General account | All general features; public room area; watch and (if eligible) host streams |
| Secondary account | General account plus secondary room area and future secondary-only features |
| Tutor | Tutor menu, upload/manage PDF notes, public tutor page; cannot host streams |
| Support administrator | Daily-operations admin tabs |
| Super administrator | All admin tabs, site settings, cost dashboard, admin list, audit log |
| Server (Cloud Functions) | Writes protected fields, counters, derived data; no user session |

The administrator list lives in one document (`admin_config/adminIds`) read by the front end, Firestore rules, and Storage rules.

## 5. Domain Model

### 5.1 Core entities (Firestore collections)

| Entity | Path | Key fields | Written by |
|---|---|---|---|
| User | `users/{uid}` | loginId, username, contactEmail, birthYear/Month, school, grade, isSecondaryStudent, schoolEmailStatus, educationConfirmedYear, points, pointsFrac, exp, expFrac, hours, monthlyHours, todayMinutes, qualifiedDays, stones, strikeCount, suspendedUntil | User (allow-listed fields only) and server |
| Public profile | `publicProfiles/{uid}` | username, avatar, level, school | Server trigger |
| Login ID index | `usernames/{loginId}` | uid | Registration |
| Room | `rooms/{roomId}` | name, subject, hostUid, capacity, roomPool (`secondary`/`public`), hasPassword, participantCount, lastActiveAt | Host / rule-checked counters |
| Room participant | `rooms/{id}/participants/{uid}` | joinedAt, allowPhoto | User with valid entry ticket |
| Room signalling | `rooms/{id}/signals`, `candidates` | WebRTC offers/answers/ICE | Participants |
| Stream | `streams/{id}` | hostUid, title, subject, status (`live`/`ended`), lastActiveAt, viewerCount, noVideoCount, maxEndAt, endReason | Server only |
| Stream comment | `streams/{id}/messages/{id}` | uid, text, createdAt | Server only |
| Stream watch | `streamWatch/{uid}` | streamId, joinedAt, confirmedAt | Server only |
| Friend | `users/{uid}/friends/{friendUid}` | since | Rule-checked |
| Friend request | `friendRequests/{id}` | from, to, status | Rule-checked |
| Chat | `directChats/{chatId}/messages/{id}` | from, text, createdAt | Friends only |
| Follow | `follows/{follower}_{followed}` | createdAt | Server only |
| Study photo | `studyPhotos/{id}` | uid, photoUrl, dateStr | Server only |
| Buddy post / comment | `buddyPosts/{id}`, `/comments` | authorUid, subject, body, commentCount | User, then filtered by trigger |
| Q&A post / comment | `qa_posts/{id}`, `/comments` | uid, subject, body, photos | User, then filtered by trigger |
| Leaderboard entry | `leaderboardEntries/{uid}`, `schoolLeaderboard*` | hours, monthlyHours, school, district | Server trigger |
| Report | `reports/{id}` | reporterUid, targetUid, reason, screenshot, status | Server |
| Strike | `users/{uid}/strikes/{id}` | reason, days, createdAt | Server |
| Moderation archive | `moderationArchive/{uid}` | loginId, strikeCount, suspension | Server (on self-delete) |
| Tutor application / tutor / note | `tutorApplications`, `tutors`, `tutorNotes` | status (`pending`/`approved`/`rejected`/`suspended`), note status (`draft`/`published`/`delisted`) | Server |
| School email | `schoolEmailDomains`, `schoolEmailTokens`, `schoolEmailIndex` | domain status, token, email hash | Server |
| Site settings | `admin_config/*` | scoringRules, antiIdleRules, levelSystem, gacha, streaming, moderation, navVisibility, legalContent, … | Super admin |
| Cost data | `adminCost/*` | settings, stats_YYYYMM, dashboardCache, budgetGuard | Server |
| Audit | `adminAuditLog/{id}`, `adminLogs/{id}` | actor, action, target, at | Admin / server, append only |
| Rate limit | `rateLimits/{key}` | count window, credit bucket | Server |

### 5.2 Enumerations

```ts
type RoomPool = 'secondary' | 'public';

type SchoolEmailStatus = undefined /* not started */ | 'pendingDomain' | 'verified' | 'rejected';
// a link that was sent but not yet clicked is tracked separately in schoolEmailPending

type StreamStatus = 'live' | 'ended';

type StreamEndReason =
  | 'host' | 'admin' | 'maxDuration' | 'noVideo' | 'suspended'
  | 'stale' | 'restart' | 'budget' | 'accountDeleted';

type TutorStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

type TutorNoteStatus = 'draft' | 'published' | 'delisted' | 'deleted';

type ReportStatus = 'pending' | 'reviewed';

type AccountKind = 'secondary' | 'general' | 'tutor';
```

### 5.3 Data retention

- Stream records and comments: deleted 90 days after the stream ends.
- Room documents: deleted when empty, or after 5 minutes without a heartbeat.
- Self-deleted accounts: all personal data removed; a minimal moderation archive is kept only if the user had strikes or a suspension.
- Permanently suspended accounts: moderation records kept to handle appeals and prevent re-registration.
- Admin audit log: append only, never edited.

## 6. Functional Workflows

### 6.1 Registration and verification

1. Visitor submits login ID, password, contact email, birth year/month, district, school, grade, education level, and subjects.
2. Browser creates the Firebase Auth user and the `users/{uid}` and `usernames/{loginId}` documents. Rules allow only listed fields and set `educationConfirmedYear` to the current school year.
3. `sendVerificationEmail` sends a one-time link; `verifyEmailToken` marks the email verified.
4. Onboarding cards are shown on first login.

**Validation:** unique login ID; birth date fields cannot be changed later by the user; login errors do not reveal whether an ID exists.

### 6.2 Secondary-account check

A user is a secondary account only if all are true:

```text
isSecondaryStudent == true
AND schoolEmailStatus == 'verified'
AND educationConfirmedYear >= currentSchoolYear(HK)   // school year starts 1 September
AND ageFrom(birthYear, birthMonth) < 20               // missing birth date = not eligible
```

The same rule is implemented three times: browser (`isSecondaryEligible`), Firestore rules (`isSecondaryEligibleData`), and server (`isSecondaryEligible`).

**School email flow:**

1. User enters a `.edu.hk` address (university domains rejected).
2. `requestSchoolEmailVerification` checks the address is not used by another account, then emails a link valid for 24 hours (max 5 per day).
3. `verifySchoolEmailToken` sets `verified` if the domain is approved, or `pendingDomain` if the domain is new.
4. An administrator confirms the new domain once in `reviewSchoolEmailDomain`; all pending users on that domain become verified.

**Yearly confirmation:** after 1 September, the first login shows a dialog. The user picks an option and presses Confirm; `confirmEducation` writes the year once.

### 6.3 Video study room

1. Lobby lists rooms of the user's pool (secondary or public).
2. User creates a room or selects one. `verifyRoomPassword` checks password, kick list, pool eligibility, and suspension, then issues a short-lived entry ticket.
3. Browser writes its participant document (allowed only with a valid ticket) and increments `participantCount` in one transaction.
4. Browser gets TURN credentials (`getTurnCredentials`), then exchanges WebRTC offers through Firestore.
5. Every minute the browser calls `awardStudyPoints`. The server checks participation, credit bucket, suspension, and then updates points, EXP, hours, today/monthly minutes, stones, and qualified days in one transaction.
6. At the anti-idle interval (default 30 minutes), a "Still studying?" prompt appears; confirmation earns a bonus; no confirmation in 5 minutes pauses scoring.
7. On leave, the browser deletes its participant document and decrements the count; the last person out deletes the room.

### 6.4 Study with me live stream

**Host:**

1. `startStream` checks: global switch, suspension, ban, age ≥ 16, qualified days ≥ required, parental consent for minors, concurrent-stream limit, budget pause. It creates `streams/{id}` and returns a 10-minute host token.
2. Browser publishes camera at 480p / 15 fps with simulcast.
3. Every minute, `streamHeartbeat` asks LiveKit who is present. It updates the viewer count, records viewer-minutes for cost, and ends the stream after 2 heartbeats without host video or at the maximum duration.
4. Every minute, the browser calls `awardStudyPoints` with the stream ID. The server requires the stream to be live, the caller to be the host, and video to be present.
5. `endStream` ends the stream; host disconnection also ends it.

**Viewer:**

1. `joinStream` checks the switch, budget pause, block list, and that the user is not the host; records `streamWatch/{uid}`; returns a subscribe-only token.
2. Every minute, the browser calls `awardStudyPoints` with the stream ID. The server requires: stream live, `streamWatch.streamId` matches, confirmed within 30 minutes, not blocked, and present in LiveKit. Points, EXP, and stone progress are multiplied by 0.5; hours and today's minutes count in full.
3. Every 25 minutes the browser asks "Still studying?"; confirming calls `confirmStreamWatching`.

**Comments:** `sendStreamMessage` filters banned words and contact details, limits to 200 characters and 3 messages per 10 seconds. `moderateStream` lets the host or an admin delete, pin, block, or end.

### 6.5 Scoring and rewards

```text
pointsGain  = floor(ptsPerMinute × rate + pointsFrac)        // rate = 1 (room/host) or 0.5 (viewer)
expGain     = floor(ptsPerMinute × goldenMultiplier × rate + expFrac)
stoneMinutes += goldenStoneMultiplier × rate;  every 15 stone-minutes → 1 stone
todayMinutes += 1;  hours += 1/60;  monthlyHours += 1/60
qualifiedDays += 1 when todayMinutes reaches minMinutesPerDay (once per HK day)
level-up → free gacha tickets; every Nth level → sticker fragments
```

A credit bucket allows at most one minute-award per minute (bursts up to 5 after reconnection).

### 6.6 Content publishing and filtering

| Content | Gate | Filtering |
|---|---|---|
| Study photo | 15 minutes studied today, one per day, 6 per 24 h | Vision SafeSearch before saving |
| Avatar | 10 per hour | Vision SafeSearch |
| Buddy post / comment | 5 posts/h, 30 comments/h | Trigger removes contact details/banned words; over-limit items deleted |
| Q&A post / comment | 10 posts/h, 30 comments/h; body ≤ 2000 chars; ≤ 6 photos | Same trigger filtering |
| Chat message | Friends only; 40 per minute | Trigger filtering; chat summary also filtered |
| Stream comment | 3 per 10 s; ≤ 200 chars | Filtered before saving |

### 6.7 Moderation

1. A user submits a report (`submitReport`, 5 per 10 minutes) with optional screenshot.
2. An administrator reviews it and calls `moderateUser`: strike and suspend (3 days, then 14 days, then permanent), lift, or reset.
3. Permanent suspension disables the Firebase login. Suspended users cannot enter rooms, host streams, or earn points.

### 6.8 Account self-deletion

1. User enters current password and presses Delete; confirms twice and types their login ID.
2. Browser re-authenticates, then calls `deleteMyAccount` (`confirm: "DELETE"`, login within the last 5 minutes, max 3 per hour; admins refused).
3. Server: archives moderation data if any; ends live streams; removes friends (both sides), requests, invites, chats, follows (adjusting counts), photos and files, posts and comments, tutor data, school-email index, login ID, presence, public profile, leaderboard entry, stream-watch record; then deletes the user document tree and the Auth user; writes an audit entry.

### 6.9 Cost control and budget guard

1. `getCostDashboard` (super admin) gathers Google Cloud Monitoring (Firestore reads/writes, function calls, storage), Vultr bandwidth and billing, and internal counters (emails sent, viewer-minutes, relay minutes, active users). Cached for 30 minutes.
2. `recordCostDaily` recomputes every 3 hours and stores the monthly estimate for the 6-month chart.
3. Budget guard: if a monthly budget is set, auto-stop is on, and the estimate reaches the budget, the server sets `adminCost/budgetGuard.paused = true`, ends all live streams (`endReason: budget`), and blocks `startStream` and `joinStream` for non-admins. When the estimate falls below the budget (or settings change), it resumes automatically. Both events are logged.
4. Relay guard: `getTurnCredentials` stops issuing relay credentials when the monthly relay estimate reaches the cap (default 900 GB).

## 7. Server Function Contracts

All callable functions require a logged-in user unless noted. Errors use Firebase `HttpsError` codes with formal Chinese messages:

```json
{ "code": "failed-precondition", "message": "直播功能暫停中，請稍後再試" }
```

### 7.1 Callable functions

| Group | Function | Rate limit (per user) |
|---|---|---|
| Health | `pingCloudFunctions` | — |
| Account | `sendVerificationEmail`, `verifyEmailToken`, `requestPasswordReset`, `confirmPasswordReset`, `uploadAvatar`, `deleteMyAccount` | 5/h, —, 5/h, —, 10/h, 3/h |
| Secondary | `confirmEducation`, `requestSchoolEmailVerification`, `verifySchoolEmailToken`, `reviewSchoolEmailDomain` (admin) | 10/h, 5/day, 30/h, — |
| Rooms | `verifyRoomPassword`, `getRoomPassword`, `getTurnCredentials`, `reportRtcResult` | 10/5 min, —, 30/h, 60/h |
| Scoring | `awardStudyPoints`, `confirmStreamWatching` | 6/min + credit bucket, 10/h |
| Gacha | `spendGachaPoints`, `convertDuplicateStickers`, `exchangeStickerFragments` | —, 10/min, 20/min |
| Social | `followUser`, `unfollowUser`, `postStudyPhoto`, `deleteStudyPhoto` | 30/min, —, 5/10 min + 6/day, — |
| Streaming | `startStream`, `joinStream`, `streamHeartbeat`, `endStream`, `sendStreamMessage`, `moderateStream` | 10/h, 60/h, —, —, 3/10 s, — |
| Moderation | `submitReport`, `moderateUser` (admin) | 5/10 min, — |
| Tutor | `applyTutorRole`, `approveTutorApplication`, `rejectTutorApplication`, `suspendTutor`, `reinstateTutor`, `beginTutorNoteUpload`, `registerTutorNoteUpload`, `selectTutorNotePreviewPages`, `deleteTutorNote` | 3/day apply, 20/day uploads, 30/h preview |
| Cost | `getCostDashboard`, `saveCostSettings` (super admin) | — |
| Maintenance | `backfillPublicProfiles` (admin) | — |

### 7.2 Triggers and scheduled jobs

| Function | Trigger | Purpose |
|---|---|---|
| `syncPublicProfileOnUserWrite` | `users/{uid}` written | Maintain public profile copy |
| `syncLeaderboardOnUserWrite` | `users/{uid}` written | Maintain leaderboard entries and school totals |
| `moderateBuddyPost`, `moderateBuddyComment`, `moderateQaPost`, `moderateQaComment`, `moderateChatMessage` | Document created | Filter text; enforce posting rate; fix comment counts |
| `moderateChatSummary` | `directChats/{id}` written | Filter last-message preview |
| `cleanupStaleStreams` | Every 10 minutes | End streams without heartbeat for 3 minutes; delete streams ended 90+ days ago |
| `recordCostDaily` | Every 3 hours (HK time, minute 17) | Recompute cost estimate; apply budget guard |

### 7.3 Example: award request

```json
{
  "points": 1,
  "hoursIncrement": 0.016666666666666666,
  "roomId": "",
  "streamId": "HTVdWk4uqS9y46cJpcp5",
  "activeStone": 0
}
```

Response:

```json
{
  "ok": true,
  "points": 102,
  "exp": 282,
  "hours": 3.4,
  "todayMinutes": 1,
  "stoneInfo": { "stones": { "1": 3 }, "stoneMinutes": 7.5, "earned": null },
  "levelReward": null,
  "golden": null
}
```

## 8. Frontend Specification

### 8.1 Main navigation (logged in)

| Menu item | View |
|---|---|
| Home | Greeting, today's stats, Ottie pet card, daily goal, study calendar, room shortcut |
| Video study room | Room lobby (secondary/public areas), room view |
| Study with me | Stream lobby, host view, viewer view, comments |
| Q&A | Questions by subject (currently hidden in production) |
| Materials Centre | Tutor directory and notes (currently hidden in production) |
| Gacha machine | Draws, collection book, history, fragment exchange |
| Leaderboard | District / in-school / school-total, monthly / all-time |
| Buddy square | Friends, buddy board, follows, chat dock |
| Study diary | Own or friend's photo wall |
| Student verification | Account type, four conditions, school-email form, comparison table |
| Manage notes (tutor only) | Tutor note management |
| Admin panel (admins only) | Two-level admin tabs |

Administrators can hide a menu item or lock it (shown greyed out with a "closed" tag) from **Site content → Menu and icons**.

### 8.2 Key UI behaviour

- **Disabled actions explain why.** For example, the "Start streaming" button stays visible but disabled, with the missing condition (age or study days) shown.
- **Custom dialogs only.** All confirmations use the site's own `appConfirm` / `appPrompt` dialogs (visible in fullscreen), never the browser's native dialogs.
- **Public profile cards** open by clicking any user name (rooms, stream comments, leaderboards, chat).
- **Optimistic scoring display:** points update instantly, then are replaced by the server's values.
- **Version check:** every 10 minutes the page compares its version with the server and offers a reload (delayed while in a room).
- **PWA install prompt:** shown at most once per 7 days, never in in-app browsers.

### 8.3 Content and style rules

- All user-facing Chinese text in formal written Chinese; Cantonese only in the Cantonese language option.
- No emoji in the interface; line icons only.
- Colour theme: dark blue with lemon-yellow accent; no green except account-type ticks.
- Every script include carries `?v=<version>` to avoid stale caches.

### 8.4 Accessibility and responsive behaviour

- Usable from 375px phone width to desktop; video grid adapts.
- Buttons have text labels; status is not shown by colour alone (labels such as "closed", "LIVE").

## 9. Scheduling, Freshness, and Failure Policy

### 9.1 Timing

| Job | Cadence |
|---|---|
| Score award (room or stream) | Every 60 s while active |
| Anti-idle prompt (rooms) | Configurable, default 30 min; 5 min to answer |
| Viewer confirmation (streams) | Every 25 min; scoring stops after 30 min without confirmation |
| Stream heartbeat | Every 60 s |
| Stale-stream cleanup | Every 10 min |
| Cost estimate + budget guard | Every 3 h |
| Room heartbeat / stale room cleanup | Rooms without heartbeat for 5 min can be deleted by anyone |
| Version check | Every 10 min |

### 9.2 Failure behaviour

- Failed score calls are queued in the browser and retried every 20 seconds; rejected calls (not in room, stream ended) are not retried.
- If TURN credentials cannot be fetched, rooms fall back to public STUN servers.
- If LiveKit cannot be queried, the heartbeat keeps the previous viewer count rather than ending the stream.
- If Vultr or Google Monitoring data cannot be read, the cost dashboard uses internal estimates and shows the reason.
- The host's stream ends if the host disconnects, so the lobby never shows an empty stream.

## 10. Security and Compliance Controls

- Firestore rules: allow-list writable fields; protect counters, scores, and moderation fields; restrict private documents to owner and admins.
- Storage rules: study photos and tutor PDFs written only through functions; sticker uploads admin-only with size/type limits.
- App Check (reCAPTCHA Enterprise) initialised for all Firebase services.
- Re-authentication within 5 minutes required for account deletion.
- School emails stored only as SHA-256 hashes in the index.
- Secrets (`EMAILJS_PRIVATE_KEY`, `CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `VULTR_API_KEY`) stored in Firebase Secret Manager per project.
- Terms of Service and Privacy Policy in Chinese and English, editable in the admin panel; Privacy Policy covers streaming retention, school emails, third-party processors (Vultr, Cloudflare, EmailJS, Google), and self-deletion.

## 11. Observability and Audit

- **Admin audit log** (`adminAuditLog`): every admin action, append only, viewable in Governance → Audit log.
- **Server logs** (`adminLogs`): account deletions, budget pause/resume.
- **Cost dashboard:** per-service usage %, estimated cost, 6-month trend, alert list (70% watch, 90% urgent).
- **Relay statistics:** direct / relay / failed connection counts and relay GB per month.
- **Browser debug panel** (staging): version, load time, chat listener state.
- **WebRTC log:** console filter `WebRTC` shows the full connection sequence.

## 12. Testing and Acceptance

### 12.1 Automated tests

| Suite | Tool | Coverage |
|---|---|---|
| End-to-end (26 tests) | Playwright against staging; Chromium and WebKit | Account flows, gacha, layout on 6 phone/tablet/desktop sizes in 2 languages, privacy, room join/leave/rejoin, friends and chat |
| Database rules (66 tests) | Firebase Emulator + `@firebase/rules-unit-testing` | Private-data access, anti-cheat field protection, registration, server-only collections, admin config, presence, friends/chat, rooms/participants |

Both run locally before every production push.

### 12.2 Critical acceptance scenarios

1. A general account cannot read or join a secondary room.
2. A user cannot raise their own points, hours, or level through the database.
3. A participant who is not in a room cannot read its participant list.
4. A stream host under 16 is refused by the server even if the button is enabled in the browser.
5. A stream viewer earns half points; a host earns full points; a host with camera off earns none.
6. A comment with a phone number is filtered.
7. A suspended user's award calls are refused.
8. Deleting an account removes the user from friends' lists and leaderboards.
9. Setting the budget below the current estimate ends live streams and blocks new ones for non-admins.
10. The page on staging always uses the dev Firebase project.

## 13. Release History (summary)

| Version range | Main delivery |
|---|---|
| ≤ v1.199 | Core rooms, scoring, gacha, social, leaderboards, Q&A, tutor features, i18n |
| v1.200–v1.211 | Public profiles, server-side email, group photos, PWA, relay server, onboarding |
| v1.219–v1.224 | Stickers redesign, stones, golden hour |
| v1.225–v1.228 | Reports and suspensions, live streaming, two-level admin, cost dashboard, minimum streaming age |
| v1.229 | Secondary account with school-email verification and yearly confirmation |
| v1.230 | Stream scoring (host and viewer), content filtering, self-deletion, budget guard |

## 14. Out of Scope Until Explicit Approval

- Payments, subscriptions, or advertising.
- Recording or storing room or stream media.
- Viewer microphones or cameras in streams.
- Automatic moderation of live video.
- Native mobile apps.
