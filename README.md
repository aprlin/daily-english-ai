# English Speaking Coach V2

Run Node 20+ with `npm start`, then open http://localhost:3000 and choose **Open speaking practice**. Use the same browser and origin to keep existing data. This single-user app binds to loopback. Keep it private. The existing guided journal, imports, exports and materials remain available.

- A · Speak More (25%) starts without hints, follows your idea, then hides prior turns for a retelling.
- B · Build & transfer (35%) separates initial construction, coached restatement and a new situation.
- C · Historical review (25%) reads due Chinese prompts from the Unified Review Tracker, oldest first. The independent day-two check uses the earliest single-ID log date and preserves a future schedule on success.
- D · Conversation Flow (15%) plays three turns before feedback. Choose social, workplace or everyday settings.

Targets use approximate visible exercise time on this browser, including thinking time. No minimum quota. Speak aloud and type or dictate your response. Only text reaches the model. Fluency is N/A. Transfer is rated only in B. Settings exports include speaking sessions, pending receipts, drafts and daily time. Restore adds missing sessions by ID, keeps local drafts and uses the higher daily time for each mode. Older journal backups still work. Treat backups as private. Suggestions skip C when no verified item is due.

Feedback compares the opening with the independent retelling in A, coached and independent attempts in B, and responses to both follow-ups in D. Only C fills Recall Result. A natural alternative may earn good English feedback while missing the recall target. Use one tab. Avoid clearing storage before sync.

## Private server configuration

Set environment variables in the server process before starting Node. No .env loader or browser credentials are required.

- OPENAI_API_KEY and optionally OPENAI_MODEL for model calls. Transcripts and the relevant historical target for C are sent to OpenAI.
- GOOGLE_SPREADSHEET_ID for the existing Unified Review Tracker. Enable Sheets API and supply GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN from an offline OAuth grant for the spreadsheets scope. Use an account restricted to the intended spreadsheet where possible.
- COACH_SIGNING_KEY is a stable random server secret (generate with `openssl rand -hex 32`). Leave unset for read-only access. Rotation invalidates pending receipts.

The Tracker is authoritative. Check the checkpoint and latest log before starting. Without Tracker access, A/B/D practice stays local. Reconnect before starting sessions you want to sync. The legacy journal does not upload local history.

After feedback, **Sync responses to Tracker** commits the actual turns to Review Log. Only scored C reviews update Review Queue F–H, using 1/3/7/14/30 days and next-day retries. Mastery statuses remain unchanged. No automatic promotions, new expression IDs, archive edits or checkpoint changes. Original recall and independent transfer require separate evidence.

Each session uses a signed receipt and a unique Coach_ named range on the log header in the same Sheets batch as its writes. Each scored C update also reserves a Review_ range for the original queue revision. Keep both ranges for deduplication. The app checks the Tracker cadence against the supported intervals before scheduling. It accepts native Sheets dates, literal ISO and US month/day/year dates, and numeric or day-labelled stages. Unsupported scheduled dates, stages and conflicting cadence rules stop scheduling. Retry an uncertain write from the same session. The app checks source revisions and verifies written values. Sheets lacks row-level compare-and-swap, so avoid simultaneous edits or sorting during sync. If verification fails, inspect the log and queue before further practice.

Run `npm test` for offline tests. With Chrome installed and playwright-core available to Node, run `node scripts/browser-smoke.cjs` for isolated session recovery, simulated conversation and backup restoration. Test OAuth and sync on a disposable copy with matching headers before enabling production writes.

## Earlier journal features and release notes

# Daily English AI v1.4 — Warm journal conversations

## Practice flow

Default learning and review screens now use roleplay dialogues instead of sentence-copy or exact-match exercises. The screen shows who you are speaking with, their Chinese dialogue line, and a natural first-person Chinese line you want to express in English. Practice focuses on the suggested Chinese reply; free-response mode has been removed. English expressions are hidden unless you choose the small hint option beside the English response label.

Daily practice, new expressions, context transfer, individual expression review, historical paragraph practice, and mastery retests share this dialogue interface. New-expression groups combine several expressions in one conversation. Existing learning content and fixed targets remain in storage; dialogue checks accept natural wording rather than comparing against those targets.

Submit preserves the answer. Feedback considers meaning, completeness, grammar and conversational tone. Repair the same response and check again when needed. After a successful assessment, the partner's next Chinese line and the learner's next Chinese intent support another turn in the same conversation. Each turn and scenario keeps a separate draft and transcript.

The interface, navigation and controls use English. Chinese is reserved for practice scenes, roleplay dialogue and learning prompts. Every page except the home page includes a visible return-home button. Practice pages also offer previous-page navigation. Scenario controls distinguish returning to the original context, changing context, and changing the expression group.

## Data and upgrade

Export a JSON backup from Settings first. Stop the old app, extract this project, run `npm start`, and open http://localhost:3000 in the same browser profile and on the same origin as before. Node.js 20+ is required.

The localStorage keys remain unchanged. Existing expressions, paragraphs, mastery statuses, recall streaks, review schedules, practice records and old drafts are preserved. Old drafts remain under their original keys; new dialogue drafts use separate keys. JSON exports include new dialogue transcripts and attempts; imports merge missing sessions and records while keeping existing local sessions authoritative.

A passed due expression review can advance its review schedule, but a single AI judgment does not award memorization or mastery. Attempts are saved before AI is contacted, including on failure.

## AI configuration and limits

Set OPENAI_API_KEY in the server environment. The actual key is never included in the source. Credential and local configuration files are excluded by .gitignore. The default model is gpt-4o-mini; a custom OPENAI_MODEL must support strict JSON schema structured output.

The tutor receives up to six recent feedback records, common error-pattern counts, and the current conversation transcript. It cannot automatically access ChatGPT Pages or other chats. AI assessments may be imperfect. Initial contexts use a bundled bank grouped by learning topic; later conversational turns are AI-generated. The bank can repeat after its available variants. Custom material currently uses the closest available topic with the saved text supplied to AI as learning context.

## Verification

36 automated tests pass, covering existing learning behavior plus answer retention, contextual checks, multi-turn dialogue, failure handling, hidden English cues, nearby hint controls, and backup restoration. JavaScript syntax checks pass. Browser checks cover home navigation, overview navigation, Chinese dialogue prompts, nearby hint controls, submission retention, live feedback and successful continuation to the second dialogue turn. Full mobile/cross-browser coverage is not claimed.

## v1.4 home and material review

Home has one primary practice action: it resumes the last saved conversation when available, otherwise it starts today’s practice. Redundant top navigation has been removed. Add learning material, My Library, Review queue, Learning Overview and Settings appear above statistics.

Adding material now uses a separate AI review step. Up to 12,000 characters of writing are corrected and analyzed into candidate learning expressions. Originals, corrections and explanations can be reviewed; candidates can be edited and selected. Nothing is added until Save selected expressions is clicked. Duplicate expressions are merged without changing existing mastery. Original writing and the selected review are retained locally. AI review requires the existing server API-key configuration.

Browser validation for v1.4 confirmed the simplified home layout, resuming prior-version conversation progress, live AI correction/extraction, and saving only the selected corrected expression while preserving the original writing.

## Public source distribution

This repository includes generic starter examples with no learning progress and an empty history dataset. Personal imported history, browser storage, backups and API keys are excluded. Existing users retain their local data when updating on the same browser and origin; export a backup before upgrading.

## Mobile reading library

Choose **Reading library** from the journal or speaking page. The local server uses the existing Google OAuth configuration and spreadsheet ID. No signing key or OpenAI key is needed for reading. Each open, return to the foreground, or manual refresh requests a fresh read of Free Talk Archive, Advanced Conversation, Review Queue, Personal Error Bank and Review Log. The reader keeps no offline copy of the content. A failed refresh clears the view and offers retry.

Search articles, phrases and practice records in English or Chinese. Use the bookmark, hide/reveal and self-review controls to practice. Bookmarks and self-review dates stay in this browser, separate from official Tracker scores and journal exports. Spoken playback uses browser speech synthesis and may use an online voice. The loopback server is private to the device running Node. A separate phone needs an authenticated private connection to that server.
