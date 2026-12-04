# User Requirements (UR) — ConcenMate (書伴) Online Study Platform

**Status:** As-built baseline for review (reflects production release `v1.230.3`, 12 November 2026)  
**Related documents:** `FSD.md`, `TSD.md`  
**Product owner:** Alvis Chan  
**Live site:** https://concenmate.com (staging: https://concenmate.github.io/concenmate-staging/)

> This document describes requirements that the current product already meets, plus open items. It was written after the system was built, so it doubles as a requirements baseline for review and future changes.

---

## 1. Purpose

ConcenMate (Chinese name 書伴, "study companion") is a free web platform that helps Hong Kong secondary-school students study with focus. Students study together on camera in small video study rooms or in one-to-many "Study with me" live streams. Study time earns points, experience, and collectible stickers. Social features (friends, follows, a study-photo diary, a study-buddy board, leaderboards) keep students coming back.

The platform is run by one person with no revenue. Every design decision must therefore keep running costs low and predictable, and must keep minors safe.

## 2. Problem Statement

Secondary-school students find it hard to keep studying alone at home. Existing options do not fit them well:

- General video-call tools have no study structure, reward, or child-safety controls.
- Global "study with me" communities are mostly adult, English-speaking, and not moderated for minors.
- Free platforms often depend on advertising or data collection that is not appropriate for children.

The product must give students a safe, motivating, low-friction place to study alongside peers, with age-appropriate separation between secondary students and adults.

## 3. Goals

1. Let students start or join a camera-on study session within a few clicks, on phone or computer.
2. Reward real, continuous study time (not idle time) with points, experience, levels, and collectibles.
3. Separate verified secondary-school students from adults in shared study spaces.
4. Give students social motivation (friends, followers, diary, leaderboards) without exposing personal data.
5. Let a single administrator run, moderate, and cost-control the whole platform from one admin panel.
6. Keep monthly running cost low, visible, and automatically capped.

## 4. Non-Goals (current release)

- Paid subscriptions, in-app purchases, or advertising.
- Recording or storing video/audio of study rooms or live streams.
- Native mobile apps (the site is an installable PWA instead).
- Tutoring marketplace with payments (the tutor note store is a design draft only).
- Voice chat in live streams for viewers; viewers can only type comments.
- Automated AI moderation of camera video.

## 5. Users and Roles

### 5.1 Student — secondary account

A user who meets **all four** conditions:

1. Declared education level is secondary school.
2. Verified a school email ending in `.edu.hk` (university domains excluded).
3. Confirmed their education level for the current school year (the school year starts on 1 September, Hong Kong time).
4. Is under 20 years old, calculated from the birth year and month entered at registration.

Secondary accounts can use every general feature, the secondary-only study-room area, and future secondary-only features (study contests, tutor teaching resources).

### 5.2 Student — general account

Any student user who does not meet all four conditions above (for example: university students, working adults, users aged 20 or over, or secondary students without a school email). General accounts can use every feature except the secondary-only area.

### 5.3 Tutor

A user whose tutor application has been approved by an administrator. Tutors get a tutor menu, can upload PDF notes, and have a public tutor page. Tutors cannot host live streams.

### 5.4 Administrator

Two levels:

| Level | Scope |
|---|---|
| Super administrator | Everything, including site settings, cost dashboard, admin list, and audit log |
| Support administrator | Daily operations only: user management, reports, tutor applications, room monitoring, Q&A moderation, school-email review |

### 5.5 Visitor (not logged in)

Can view the landing page, switch language, read the Terms and Privacy Policy, and register or log in.

## 6. Core User Journeys

### 6.1 New student

1. Visitor opens the landing page and registers with a login ID, password, contact email, birth year/month, school, grade, and subjects. A comparison table explains the difference between a secondary account and a general account.
2. The student verifies their contact email.
3. (Optional) The student verifies a school email to become a secondary account.
4. A short onboarding guide explains the main features.

### 6.2 Daily study session

1. The student opens the video study room lobby and joins or creates a room (secondary area or public area).
2. The student turns the camera on and studies. Points and experience are awarded every minute.
3. At a configurable interval (default every 30 minutes), a "Still studying?" prompt appears. Confirming within 5 minutes keeps scoring going and gives a bonus.
4. After at least 15 minutes of study that day, the student can post one study photo to their diary.
5. Points are spent on the sticker gacha machine.

### 6.3 Study with me live stream

1. An eligible student (age 16+, 30 qualified study days) starts a live stream with a title and subject.
2. Other users watch and comment. The host earns full points; viewers earn half points and must confirm "Still studying?" every 25 minutes.
3. The stream ends when the host stops it, after the maximum duration, or automatically if the camera is off for two heartbeats.

### 6.4 Administrator

1. Opens the admin panel, reviews the cost dashboard and alerts.
2. Handles reports, issues strikes and suspensions, approves tutors and new school-email domains.
3. Adjusts site content, feature visibility, scoring rules, and streaming settings without code changes.

## 7. Functional Requirements

### 7.1 Accounts and identity

The system shall:

- Register users with a unique login ID, password, contact email, birth year/month, school (filtered by district), grade, and liked/disliked subjects.
- Verify the contact email by a one-time link and support forgotten-password reset by email.
- Not reveal whether a login ID exists when a login fails.
- Prevent users from changing their own birth date after registration; only administrators can correct it.
- Let users change their password and delete their own account after re-entering their password and typing their login ID.
- On self-deletion, remove all personal data, friends, chats, follows, photos, posts, and comments; keep only a minimal moderation archive if the user had strikes or a suspension.
- Ask every user once per school year (after 1 September, Hong Kong time) to confirm their education level.

### 7.2 Secondary-account verification

The system shall:

- Accept only `.edu.hk` school emails and reject known university and post-secondary domains.
- Send a verification link valid for 24 hours, with at most 5 emails per account per day.
- Allow one school email to verify only one account (stored as a hash).
- Hold a first-seen school domain as "pending" until an administrator confirms which school it belongs to; later addresses on the same domain pass immediately.
- Apply the same four-condition secondary check in the browser, the database rules, and the server functions.

### 7.3 Video study rooms

The system shall:

- Provide two separate room areas: **secondary** (secondary accounts only) and **public** (everyone).
- Let users create rooms with name, subject, capacity (2 or 4), duration, and an optional 4-digit password.
- Let users join only through a server-issued, short-lived entry ticket after password and kick-list checks.
- Support camera/microphone toggles, grid and fullscreen layouts, background white noise, emoji reactions, sticker bursts, host transfer, kicking, and inviting friends.
- Connect browsers peer-to-peer, falling back to a relay server when networks (such as school Wi-Fi) block direct connections.
- Show a "Still studying?" prompt at a configurable interval; if not confirmed within 5 minutes, pause scoring.
- Auto-mute the microphone after a time limit, with a countdown warning.
- Let users take a group photo (1080×1350) that automatically pixelates anyone who has not allowed photos.
- Let users report another participant, attaching an automatic screenshot as evidence.
- Let only room participants read who is in a room.

### 7.4 Study with me live streams

The system shall:

- Allow hosting only when: the global switch is on, the host is 16 or older, the host has the required number of qualified study days (default 30 days of at least 15 minutes), the host is not suspended, and a minor host has confirmed parental consent.
- Allow anyone logged in (except tutors) to watch and comment.
- Issue host and viewer access tokens only from the server, valid for 10 minutes.
- End a stream automatically if the host's camera is off for two consecutive one-minute heartbeats, after the maximum duration (default 4 hours), or when the host disconnects.
- Limit concurrent streams (default 20) and stream quality (default 480p).
- Filter comments for profanity and contact details, and rate-limit comments to 3 per 10 seconds.
- Let the host pin their own comment, delete comments, and block viewers; let administrators delete comments and end streams.
- Award the host full points per minute while live with camera on; award viewers half points and require viewer confirmation every 25 minutes.
- Count a viewer for points on only one stream at a time.
- Delete stream records and comments 90 days after the stream ends.
- Not let a user host and watch at the same time, or be in a video study room and a stream at the same time.

### 7.5 Points, experience, levels, and rewards

The system shall:

- Award 1 point (PTS) and the matching experience (EXP) per minute of study in a room or stream (rates configurable).
- Award a bonus (default 2 PTS) for confirming "Still studying?".
- Support a configurable "golden hour" period with an EXP and stone multiplier.
- Convert EXP into levels using an administrator-configurable curve, with five rank titles.
- Grant free gacha tickets on level-up and sticker fragments at milestone levels.
- Grant collectible "stones" for every 15 minutes of study.
- Track total hours, monthly hours, today's minutes, and qualified study days on the server only.
- Never trust a minute count, date, or point amount sent by the browser.

### 7.6 Gacha machine and stickers

The system shall:

- Let users spend points on single or 10-pull draws for Ottie stickers, with the draw done on the server.
- Show a sticker collection book and draw history.
- Convert duplicate stickers into fragments and let users exchange fragments for stickers.
- Let administrators manage the prize pool, images, rarity, and weights.

### 7.7 Social features

The system shall:

- Support friends (request/accept/remove), real-time online status, and one-to-one chat between friends.
- Support one-way follows with follower/following counts.
- Provide a study diary: one photo per day after 15 minutes of study, with automatic image moderation, viewable by others.
- Provide a study-buddy board with posts and comments by subject.
- Provide a Q&A area by subject with photos and answers.
- Filter contact details and banned words in posts, comments, and chat, and rate-limit posting (for example 5 board posts per hour, 40 chat messages per minute).
- Show public profile cards without exposing private fields.

### 7.8 Leaderboards

The system shall provide district, in-school, and school-total leaderboards, each with "this month" and "all-time" views. Monthly rankings reset automatically on the 1st of each month (Hong Kong time). Tutors are excluded.

### 7.9 Tutor features

The system shall:

- Let students apply to become tutors; administrators approve, reject, suspend, or reinstate.
- Let tutors upload PDF notes by subject and topic, choose public preview pages, reorder, edit, and delete.
- Show a tutor directory and tutor public pages in the Materials Centre.

### 7.10 Safety and moderation

The system shall:

- Let users report others in rooms, streams, and profiles.
- Let administrators confirm a violation and apply strikes: first strike suspends for 3 days, second for 14 days, third is permanent (durations configurable).
- Block suspended users from rooms, streams, and scoring; disable login for permanent suspensions.
- Check uploaded avatars and photos with automatic image moderation before publishing.
- Default group photos to pixelating anyone who has not opted in.

### 7.11 Administration

The administrator panel shall provide two-level tabs:

| Category | Tabs |
|---|---|
| Overview | Running costs, data overview |
| Daily operations | User management (with support tools), reports, tutor applications, room monitoring, Q&A moderation, school-email review |
| Rooms and streaming | Room settings and anti-idle rules, relay server, streaming settings |
| Rewards | Level system, gacha stickers |
| Site content | Landing page text, site announcement, Terms/Privacy text (3 languages), menu and icons, group-photo backgrounds |
| Option lists | Subjects, districts, schools |
| Governance | Admin list, audit log |

Administrators shall be able to show, hide, or lock any menu feature without a code release.

### 7.12 Cost control

The system shall:

- Show a running-cost dashboard with each paid service, its usage against its free limit, an estimated monthly cost, and a 6-month history.
- Recalculate the estimate automatically every 3 hours.
- Let the administrator set a monthly budget. When the estimate reaches it and auto-stop is on, end all live streams and pause hosting and watching until the estimate falls below budget.
- Cap the monthly relay-server usage and stop issuing relay credentials once the cap is reached.

### 7.13 Languages

The interface shall support Traditional Chinese (formal written style), English, and Cantonese. The landing page and main app can switch language at any time. The admin panel is Chinese only.

## 8. Non-Functional Requirements

### 8.1 Cost

- Use free tiers wherever possible; total fixed cost should stay around US$21 per month (live-stream server plus domain).
- Avoid designs that read every user document; prefer counters, pagination, and caching.

### 8.2 Security and privacy

- Personal user documents are readable only by the user and administrators; others see a public profile copy.
- All actions with real consequences (scoring, rewards, publishing, follows, moderation) run on the server.
- Secrets live only in Firebase Secret Manager, never in the browser or chat.
- Staging and production use separate Firebase projects; the site picks the project by hostname.
- App Check blocks requests that do not come from the real site.

### 8.3 Child safety

- Secondary students are separated from adults in the secondary room area.
- Live-stream hosting requires age 16+ and parental consent for minors.
- Contact details are filtered from all user text.
- No video or audio is recorded.

### 8.4 Usability

- Mobile first; usable down to 375px wide; installable as a PWA.
- No emoji in the interface; consistent line icons.
- Plain, formal written Chinese for all user-facing text.
- Friendly error messages; no technical Firebase codes shown.

### 8.5 Reliability

- Stale rooms and streams are cleaned up automatically.
- Failed score submissions are queued and retried in the browser.
- A "new version available" prompt appears when a new release is deployed.

### 8.6 Compliance

- Terms of Service and Privacy Policy are published in Chinese and English and editable from the admin panel.
- Data retention: stream records 90 days; moderation records kept after permanent termination to handle appeals and prevent re-registration.
- Users can delete their own account at any time.

## 9. Acceptance Criteria (current release)

The release is acceptable when:

1. A visitor can register, verify email, log in, and see the onboarding guide.
2. A secondary account can enter the secondary room area; a general account cannot.
3. A user under 20 with a verified school email and confirmed education is shown as a secondary account in all three layers (browser, rules, server).
4. Two users can join the same room and see each other's camera, including over a relay.
5. Points, EXP, today's minutes, and stones increase every minute only while in a room or stream.
6. A user aged 15, or with fewer than 30 qualified days, cannot start a stream.
7. A stream viewer earns half points and stops earning after 30 minutes without confirmation.
8. A comment containing a phone number is filtered.
9. A suspended user cannot join rooms, host, or earn points.
10. A user can delete their own account, and their data is removed.
11. The cost dashboard shows each service and blocks streaming when the budget is exceeded.
12. Automated tests pass: 26 end-to-end browser tests and 66 database-rule tests.

## 10. Future Scope

- Secondary-only study contests and tutor teaching resources.
- Tutor note store (design draft in `TUTOR_MARKETPLACE_DESIGN.md`).
- Instagram link on host profiles (with parental consent for minors).
- Friends-only live streams.
- Moving popular streams to a CDN (Cloudflare R2) when server traffic reaches 70%.
- Simplified-to-Traditional Chinese filtering of user text.

## 11. Open Decisions

1. Whether to check the moderation archive at registration to block re-registration by permanently banned users.
2. Whether the data-overview dashboard should switch from reading all users to aggregate counters.
3. Whether teachers using school emails need a separate account type.
4. When to upgrade the email provider (free plan: 200 emails per month).

## 12. Current Implementation Status

| Area | Status |
|---|---|
| Accounts, verification, self-deletion | Live |
| Secondary account (school email, yearly confirmation, age) | Live |
| Video study rooms with relay | Live |
| Study with me streaming with host and viewer scoring | Live |
| Points, levels, stones, golden hour, gacha | Live |
| Friends, chat, follows, diary, buddy board, leaderboards | Live |
| Q&A area, Materials Centre | Built; currently hidden in production |
| Reports, strikes, suspensions | Live |
| Content filtering and post rate limits | Live |
| Cost dashboard and budget auto-stop | Live |
| Tutor note store with payments | Not started (design only) |
