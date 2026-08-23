# Code Review — Anderstand

Date: 2026-08-23  
Scope: React/TypeScript frontend, Tauri/Rust backend, SQLite/Drizzle persistence, provider integrations, security, reliability, performance, accessibility, UI/UX, and tests.  
Constraint: No application code was changed as part of this review.

## Executive summary

The project has a solid baseline: the full automated check suite passes, the production frontend builds, the CSP and HTTP capability scopes are comparatively strict, user-provided SQL values are normally parameterized by Drizzle, secrets are stored in the macOS Keychain at rest, and the URL loader contains meaningful SSRF defenses.

The review nevertheless found important gaps that are largely outside the current unit-test coverage. The highest-priority problems are the destructive and weakly validated restore flow, incomplete backups, API keys crossing into the WebView, an unrestricted Azure connection-test endpoint, PDF passwords exposed in process arguments, microphone recognition surviving component teardown, history items that do not reopen the selected conversation, and start-screen input that is ignored by five advertised destinations.

Severity count:

| Severity | Count |
| -------- | ----: |
| Critical |     0 |
| High     |     8 |
| Medium   |    12 |
| Low      |     3 |

Recommended release position: do not treat backup/restore as production-safe until H-01 is fixed. Address H-02 through H-05 before handling sensitive or regulated data, and H-06/H-07 before considering the core navigation UX complete.

## Verification performed

- `pnpm check` — passed.
  - TypeScript typecheck passed.
  - ESLint passed.
  - Prettier check passed.
  - Vitest: 54 files, 239 tests passed.
  - Rust formatting and Clippy passed.
  - Rust: 31 unit tests and the FTS5 integration test passed.
- `pnpm build` — passed, with bundle-size and Node `buffer` externalization warnings.
- Production build result included a 2,284.70 kB minified main JavaScript chunk (810.01 kB gzip), in addition to several large feature chunks.
- A live browser inspection could not be performed because no browser backend was available in the review environment. UI/UX findings below are based on component semantics, states, routing, focus behavior, and responsive styles.
- `pnpm audit --prod` could not query the npm advisory service from the restricted environment. This review therefore makes no claim that the dependency graph is free of published vulnerabilities.
- External AI services, Keychain contents, real microphone capture, qpdf/Ghostscript/LibreOffice, destructive restore, and real `.msg` fixtures were not exercised.

## High-severity findings

### H-01 — Restore can replace a valid database with an invalid one, and backups omit file assets

Evidence:

- `src-tauri/src/system.rs:43-54` validates only the 16-byte SQLite header before staging a restore.
- `src-tauri/src/system.rs:58-70` deletes WAL/SHM files and renames the candidate over the live database before integrity, schema, or migration compatibility has been established. There is no rollback copy.
- `src/app/system.ts:14-23` backs up only the SQLite database.
- `src/app/system.ts:37-46` shows that attachments, knowledge-base originals, generated images, voice samples, and soundtracks live separately under `files/`.
- `src/screens/system-screen.tsx:74-97` mentions the separate files but provides no way to include or restore them.

Impact: A corrupt, foreign, or schema-incompatible SQLite file can prevent the app from starting after the original database has already been replaced. A database-only restore on a new machine produces rows that point to missing files; restoring an older database against a newer `files/` tree also creates mismatches and orphans. The current feature is not a complete disaster-recovery mechanism.

Recommendation: Validate the candidate in an isolated connection using `PRAGMA quick_check`/`integrity_check`, verify an Anderstand schema marker and supported migration version, close/checkpoint the live connection, retain a rollback copy, and use an atomic swap with automatic rollback on failed startup. Back up the database and `files/` together in a versioned archive with a manifest and hashes. Clearly distinguish “database snapshot” from “complete backup” in the UI until that exists.

### H-02 — Long-lived provider keys leave the native security boundary

Evidence:

- `src-tauri/src/schluesselbund.rs:103-108` exposes `keychain_get`, returning the plaintext secret to the WebView.
- `src/app/ki.ts:16-18`, `src/app/bildstudio.ts:27-33`, `src/app/voice.ts`, and `src/app/wissensbasis.ts` retrieve those values into JavaScript before provider calls.
- `src-tauri/src/db.rs:212-226` also exposes a generic SQL bridge to the same renderer.

Impact: Keychain storage protects secrets at rest, but any renderer compromise, malicious injected script, or future unsafe navigation gains a direct command for retrieving every configured provider key. The generic SQL and filesystem commands amplify the same compromise into access to local user content. The comments describing keys as remaining native are therefore only true for the connection-test path, not normal AI requests.

Recommendation: Move authenticated provider requests and streaming into scoped Rust commands so keys never enter WebView memory. Replace `keychain_get` with purpose-specific native operations; keep only existence/set/delete commands exposed. Longer term, narrow the generic database and file IPC surface or use command-specific authorization/validation.

### H-03 — Azure connection testing can send the Keychain secret to an arbitrary URL

Evidence:

- `src/app/ki.ts:38-43` accepts any `http://` or `https://` endpoint and performs no hostname validation.
- `src-tauri/src/verbindungstest.rs:18-29` constructs a models URL from the supplied value without enforcing HTTPS or an Azure hostname.
- `src-tauri/src/verbindungstest.rs:109-140` accepts the endpoint directly from WebView IPC and sends the stored Azure key in an `api-key` header through native `reqwest`.
- The native request bypasses the plugin HTTP allowlist in `src-tauri/capabilities/default.json:14-45`.

Impact: Renderer code can cause a native request to an attacker-controlled or internal address and attach the user's Azure OpenAI key. This is both a secret-exfiltration path and a limited SSRF primitive. It is reachable without first persisting the endpoint in settings.

Recommendation: Parse and validate the URL natively, require HTTPS, allow only expected `*.openai.azure.com` hosts (or an explicitly documented sovereign-cloud allowlist), reject credentials/non-default ports/private or loopback destinations, and derive the endpoint from trusted stored configuration rather than an arbitrary command argument.

### H-04 — PDF passwords appear in process arguments; decrypted documents use weak temporary-file handling

Evidence:

- `src-tauri/src/extern_werkzeuge.rs:122-134` passes the PDF password twice in qpdf arguments during encryption.
- `src-tauri/src/extern_werkzeuge.rs:149-159` passes `--password=<secret>` during decryption.
- `src-tauri/src/extern_werkzeuge.rs:74-101` writes plaintext input/output in a shared app-cache folder, using the time-based identifier from `src-tauri/src/dateien.rs:205-212`, default permissions, and best-effort cleanup only after the closure returns.

Impact: Passwords may be visible to same-user process inspection, crash diagnostics, or tooling that records command lines. A crash, forced termination, or cleanup failure can leave unencrypted source/output documents in the cache. The identifier is unique-ish but is not cryptographically random and the code does not enforce owner-only file permissions.

Recommendation: Use qpdf's password-file/descriptor mechanism rather than argv, create a cryptographically random private temporary directory with mode `0700`, create files with mode `0600`, and use an RAII cleanup guard. Clean stale tool directories at startup. Avoid materializing decrypted content on disk where a pipe or protected descriptor is supported.

### H-05 — Dictation can keep the microphone active after navigation or submission

Evidence:

- `src/components/chat/composer.tsx:66-69` stores the recognizer session in a ref.
- `src/components/chat/composer.tsx:181-208` stops it only when the microphone button is toggled again. There is no unmount cleanup and sending does not stop dictation.
- `src/lib/diktat.ts:29-41` does not close the recognizer/audio configuration on cancellation or start failure.
- `src/lib/diktat.ts:43-56` closes it only through the returned `stopp()` function.

Impact: Navigating to another module can leave continuous Azure Speech recognition and microphone capture running without visible controls. Sending while dictation is active can also append later transcript text into a cleared/new composer. This is a privacy issue as well as a resource leak.

Recommendation: Add an idempotent stop/close abstraction and call it from a `useEffect` cleanup, before send, on provider cancellation, and on start failure. Make the active microphone state globally visible while capture exists, and add component tests with a fake recognizer that assert teardown.

### H-06 — Non-chat history entries do not reopen the selected conversation

Evidence:

- `src/components/verlaufsliste.tsx:71-82` passes a session ID only for Chat and Wissensbasis. Document, URL, and joke items merely navigate to their module route.
- `src/screens/dokumente-screen.tsx:27-38`, `src/screens/url-screen.tsx:30-43`, and `src/screens/witz-screen.tsx:10-16` initialize local session state to `null` and accept neither a route parameter nor a shared selected-session value.
- `src/components/verlaufsliste.tsx:104-113` marks only `/chat?session=...` history rows as active.

Impact: Clicking a document, URL, or joke entry displays a new/empty module instead of the selected conversation. If the user is already in that module, the route can remain mounted and appear to do nothing. Those persisted conversations are effectively not reopenable from the advertised history UI.

Recommendation: Give every session-capable route the same validated `session` search parameter, load it as the source of truth, and navigate with the clicked ID. Add integration tests covering open, switch while already on the route, active styling, delete, and browser/back history for every channel.

### H-07 — The start card ignores input for five advertised destinations

Evidence:

- `src/components/start-card.tsx:51-61` stores the draft and navigates for every target.
- Only Chat (`src/screens/chat-screen.tsx:25-63`) and Wissensbasis (`src/screens/wissensbasis-screen.tsx:117-156`) consume and clear that draft.
- Dokumente, URL, Bildstudio, Werkzeuge, and Witz do not read `useShellStore.entwurf`.

Impact: The primary start-screen promise is broken for five of seven targets. A document instruction, URL, image prompt, tool request, or joke topic entered on the start screen does not populate or run the destination workflow. The draft remains hidden in global state, so the interaction looks like data loss.

Recommendation: Define an explicit typed handoff contract per target. Prefill the relevant control or execute the first action only when all required inputs are present; preserve the draft visibly when a file is still required. Clear it only after the destination has accepted it. Add route-level tests for every entry in `ZIELE`.

### H-08 — Large files and synchronous native tools can freeze or exhaust the app

Evidence:

- `src/core/dokumente/extraktion.ts:4-5` permits files up to 100 MB and PDFs up to 5,000 pages, with page-by-page extraction in the WebView at lines 45-60.
- `src/lib/anhaenge.ts:69-83` converts whole files to/from Base64 for JSON IPC; `src-tauri/src/dateien.rs:52-82` then decodes/encodes another full copy.
- `src-tauri/src/extern_werkzeuge.rs:111-195` runs qpdf/Ghostscript and disk I/O in synchronous Tauri commands, unlike the `spawn_blocking` pattern used for LibreOffice at lines 287-348.
- `src-tauri/src/system.rs:19-118` likewise performs VACUUM, whole-backup reads/writes, and recursive deletion in synchronous commands.

Impact: A nominally allowed 100 MB file can occupy several hundred MB through `Uint8Array`, copies, binary strings, Base64, IPC serialization, and Rust decode buffers. Long PDF extraction runs on the renderer thread; native compression, backup, and sweeping can block command/UI processing. Large inputs can cause severe jank, beachballs, or out-of-memory termination.

Recommendation: Use native file handles/approved paths or streaming/chunked IPC rather than Base64 for bulk data. Enforce native size limits as well as UI limits. Move all filesystem walks, VACUUM, child processes, and CPU-heavy document operations to cancellable worker tasks with progress. Lower or justify the 100 MB/5,000-page limits based on measured memory budgets.

## Medium-severity findings

### M-01 — Filesystem containment checks do not account for symlinks

Evidence:

- `src-tauri/src/system.rs:102-116` uses `Path::is_dir()`, which follows symlinks, then recursively removes unreferenced files.
- `src-tauri/src/dateien.rs:18-29` validates relative paths lexically, but `anhang_lesen`/`anhang_loeschen` at lines 76-127 do not canonicalize and verify the resolved target remains below `files/`.
- `src-tauri/src/dateien.rs:130-162` blocks export targets by string/path prefix but does not reject symlinked parent directories.

Impact: If a symlink is planted inside the app's data tree, orphan cleanup can traverse and delete files outside `files/`; attachment reads/deletes can also escape the intended root. Export checks can be bypassed through a symlinked path. This requires local data-directory manipulation or another primitive, but the cleanup consequence is destructive.

Recommendation: Use `symlink_metadata`, never follow symlinks during sweeping, reject symlink components, canonicalize the nearest existing parent/target, and verify it is contained by the canonical approved root before every read, delete, or write.

### M-02 — Truncated or malformed OpenAI-compatible streams can be persisted as successful answers

Evidence:

- `src/core/provider/openai.ts:151-201` treats any observed SSE event as sufficient, silently skips malformed JSON, does not record `[DONE]`, and emits `fertig` whenever the byte stream ends cleanly.
- A comment reads `finish_reason`, but no completion condition is enforced.
- `src/core/provider/protokoll.ts:109-126` records a consumer `break`/early generator return as `erfolg: true`; `src/core/provider/protokoll.test.ts:42-67` codifies that behavior.

Impact: A proxy/provider that closes a response early, or a malformed event-only response, can produce an empty/partial assistant message and a successful analytics record. This obscures reliability problems and can present incomplete output as authoritative.

Recommendation: Require a valid terminal condition (`[DONE]`, a supported provider-specific finish signal, or an explicitly documented equivalent), fail on malformed non-comment events, and distinguish `success`, `cancelled`, `partial`, and `failed` in request logging.

### M-03 — Image MIME type is discarded and several advertised controls are ignored

Evidence:

- `src/core/bilder/adapter.ts:180-190` preserves Gemini's returned MIME type.
- `src/app/bildstudio.ts:64-76` always saves the result with a `.png` filename.
- The `bilder` table (`src/db/schema.ts:153-169`) stores no MIME type.
- `src/screens/bildstudio-screen.tsx:31-84` always renders and exports gallery data as PNG.
- OpenAI edits (`src/core/bilder/adapter.ts:52-79`) do not send selected size/quality, and Gemini (`:155-200`) ignores both. `OpenAiBildProvider.masken` is true, but the screen exposes no mask input.

Impact: JPEG/WebP results can be mislabeled and exported with an invalid extension/MIME, causing display or downstream compatibility failures. Size and quality controls give misleading feedback depending on provider/action, and the mask capability is a dead/incomplete feature path.

Recommendation: Store verified MIME/extension with each image, derive filename/data URL/export filters from it, and validate magic bytes. Make option controls capability-driven per provider/action, send supported options, and hide/disable unsupported ones with explanatory text. Either expose mask input or remove the unused capability until implemented.

### M-04 — Voice asset MIME and lifecycle handling are incomplete

Evidence:

- `src/screens/voice-screen.tsx:43-48` accepts MP3, WAV, M4A, OGG, WebM, and FLAC, but lines 259-267 label every clone sample `audio/mpeg`.
- `src/app/voice.ts:258-275` labels copied samples `audio/mpeg`; preview blobs do the same in `src/screens/voice-screen.tsx:62-68` and `src/app/voice.ts:215-221`.
- `src/db/repositories/voices.ts:49-69` overwrites a soundtrack path without deleting the previous file.
- `soundtrackEntfernen` at `src/db/repositories/voices.ts:83-85` has no caller, so the UI cannot remove background music.
- `src/app/voice.ts:231-256` creates the paid remote clone before local file/database persistence; failures leave an orphaned remote voice.

Impact: Providers or playback can reject/misinterpret non-MP3 audio, replaced songs accumulate as orphan files, users cannot remove a song, and partial failures leave remote and local state inconsistent.

Recommendation: Detect MIME from bytes/extension, persist it with samples/soundtracks, and use it for upload/playback. Add “remove soundtrack” UI that deletes metadata and then safely reclaims the file. Treat clone/delete as sagas with compensating remote cleanup and explicit retry/reconciliation states.

### M-05 — Mail model selection conflates “supports web search” with “will use web search”; saving the user name races the AI action

Evidence:

- `src/app/mail.ts:100-109` rejects every model whose capability flag `websuche` is true.
- Normal mail calls use `chatProviderMitProtokoll` at lines 141-149; web search is a separate adapter selected explicitly in `src/app/ki.ts:96-107`.
- `src/screens/mail-screen.tsx:323-327` starts `nutzerNameSetzen.mutate(...)` and immediately invokes the task extraction.
- `src/app/mail.ts:119-129` re-reads the name from the database, so the first request can see the previous/empty value.

Impact: A perfectly valid text model can be excluded merely because it is capable of web search, potentially leaving no selectable mail model. The first “my tasks” request after entering a name can ignore that name; save errors are also hidden because the form is closed immediately.

Recommendation: Select the configured standard/eligible text model and guarantee the mail path never calls the web-search adapter. Await `mutateAsync` before running the AI action, preserve the form on error, and pass the confirmed name directly or invalidate/refetch deterministically.

### M-06 — Knowledge-base indexing has a stuck-run edge case and repeats expensive extraction

Evidence:

- `src/app/wissensbasis.ts:180-194` adds the document to `laufendeIndexLaeufe` before several awaited operations, but the `try/finally` begins only afterward.
- A failure in `setzeIndexierung`, job creation, abort registration, or cache invalidation can leave the ID permanently marked as running until restart.
- `dokumentHinzufuegen` extracts the whole document at `src/app/wissensbasis.ts:154-155`, then background indexing reads and extracts it again at lines 200-202.
- `void indexieren(...)` at line 166 has no rejection handler for failures before the internal `try`.
- Retry delays in `src/core/rag/embeddings.ts:29-48` are not abortable and do not recheck the signal immediately after the delay.

Impact: A transient local DB/cache failure can make reindexing impossible for that document and generate an unhandled rejection. Large PDFs can be parsed twice back-to-back, doubling CPU/memory cost; cancellation may wait up to 10 seconds and still initiate one extra request.

Recommendation: Put all state after `laufendeIndexLaeufe.add` inside one `try/finally`, catch the fire-and-forget promise, and make retry sleeps abortable. Reuse validated extraction or move validation/indexing into one durable job. Batch embedding calls where providers support it and checkpoint/reconcile job state.

### M-07 — Cross-store deletes are ordered in a way that can create broken records, and some irreversible actions lack confirmation

Evidence:

- `src/app/verlaeufe.ts:43-55`, `src/app/bildstudio.ts:113-123`, and `src/app/wissensbasis.ts:267-276` delete files first, swallow file errors, then delete database rows.
- If the database mutation fails after a successful file delete, a visible record remains with missing content.
- `src/app/voice.ts:278-299` deletes the remote voice first; a later local failure leaves stale local metadata for a remote resource that no longer exists.
- Gallery, mail, and remote voice delete buttons execute immediately (`src/screens/bildstudio-screen.tsx:75-81`, `src/screens/mail-screen.tsx:253-263`, `src/screens/voice-screen.tsx:194-205`), unlike history and knowledge-base deletions, which request confirmation.

Impact: Partial failures produce dangling records or orphaned remote resources. Single-click remote voice and mail deletion is particularly easy to trigger accidentally and may be irreversible.

Recommendation: Commit database state first and reclaim files via a retryable orphan queue/sweep, or stage files for recoverable deletion. Model remote operations with pending/error states and reconciliation. Use consistent confirmation or undo for destructive actions, with extra warning for remote deletion.

### M-08 — CSV exports are malformed for user-controlled separators and incompletely protected from spreadsheet formulas

Evidence:

- `src/screens/auswertung-screen.tsx:120-127` concatenates model/feature identifiers without CSV quoting or escaping.
- `src/core/export/session-export.ts:47-53` protects `=`, `@`, tab, and carriage return but deliberately not `+` or `-`, both of which spreadsheet applications may interpret as formulas.

Impact: A custom model name containing semicolons, quotes, or newlines corrupts the analytics CSV. Opening exported data in a spreadsheet can evaluate attacker- or provider-controlled cells that begin with a formula prefix.

Recommendation: Use one RFC-4180-compatible serializer for every export and every field. Neutralize all relevant formula prefixes (`=`, `+`, `-`, `@`, tab, CR/LF) before quoting, or export a format that preserves values as strings. Add tests for custom model names and formula payloads.

### M-09 — The frontend eagerly ships a very large main bundle and performs expensive work on every stream delta

Evidence:

- `src/app/router.tsx:1-63` statically imports every screen, preventing route-level splitting.
- `pnpm build` produced a 2,284.70 kB minified/810.01 kB gzip main chunk and warned about chunks over 500 kB.
- `src/app/chat-service.ts:131-138` updates global state on every provider delta.
- `src/components/chat/markdown.tsx:72-93` reruns Markdown code highlighting whenever the growing code string changes.
- `src/components/chat/nachrichten-liste.tsx:158-180` reruns scroll calculations on every streaming text update and renders every stored message.

Impact: Startup parses code for modules the user may never open. Long streaming answers, especially code, repeatedly parse Markdown, highlight code, and measure layout. Large histories have no virtualization/pagination. This will become increasingly noticeable on older Macs and long sessions.

Recommendation: Lazy-load routes and heavy integrations (Mail parser, charts, speech SDK, image/PDF tools), define stable manual chunks, and measure startup. Buffer/throttle stream rendering to animation frames or short intervals, defer Shiki until a code block is stable, and virtualize/paginate long conversations.

### M-10 — Keyboard and touch users cannot reliably discover or activate several controls

Evidence:

- Message actions are hidden with `opacity-0 group-hover:opacity-100` in `src/components/chat/nachrichten-liste.tsx:125-135`, with no `focus-within` or touch alternative.
- Gallery actions use the same hover-only pattern in `src/screens/bildstudio-screen.tsx:42-82`.
- Analytics drill-down attaches `onClick` to a `<tr>` at `src/screens/auswertung-screen.tsx:86-99` without a button, keyboard handler, role, or focus target.
- Inline privacy warnings use `role="alertdialog"` in `src/components/start-card.tsx:96-114` and `src/components/chat/composer.tsx:255-273` but do not manage focus like a dialog.

Impact: Keyboard users can tab to visually hidden controls, touch users have no hover discovery, and drill-down rows are mouse-only. Screen-reader focus does not move to the warning actions despite dialog semantics.

Recommendation: Reveal actions on `group-focus-within`, keep them visible on coarse pointers, and use actual buttons/links inside table cells. Implement the privacy warning as either an announced inline `alert` with normal focus order or a real modal alert dialog with initial focus and focus trapping. Run axe and keyboard-only tests on all primary screens.

### M-11 — There is no application-defined error boundary or corrupted-data recovery path

Evidence:

- `src/App.tsx:63-72` mounts the router/providers without an application-level Error Boundary.
- `src/app/router.tsx` defines neither `errorComponent` nor a recovery UI.
- Several render/service paths parse persisted JSON directly, including `src/screens/mail-screen.tsx:134-136` and `src/app/mail.ts:139-140`.

Impact: A malformed restored row, migration issue, or unexpected component exception falls through to framework-default behavior rather than a branded recovery screen. Users may be unable to export diagnostics, return to safety, or identify the corrupted record.

Recommendation: Add root and route-level error boundaries with a safe reset/navigation action, diagnostic copy/export, and guidance that does not expose content or secrets. Validate/parse persisted JSON at repository boundaries with fallbacks and quarantine invalid rows.

### M-12 — A documented WebView navigation defense is missing

Evidence:

- `src-tauri/src/browser.rs:1-2` says external navigation is prevented by `on_navigation` in `lib.rs`.
- `src-tauri/src/lib.rs:31-96` installs no navigation handler, and no `on_navigation` implementation exists elsewhere.
- Current Markdown/source links do call the native browser opener, which is good, but the promised defense-in-depth is absent.

Impact: A future anchor, embedded content path, or regression can navigate the primary app WebView away from the local application. Depending on Tauri origin/capability behavior, this can range from denial of service and user confusion to increased IPC exposure. At minimum, the security comment is false and can mislead future reviewers.

Recommendation: Install a native navigation policy that allows only the app's local origin/dev origin and opens approved `http(s)` URLs externally. Add tests for `file:`, `javascript:`, custom schemes, redirects, and external HTTPS navigation.

## Low-severity findings

### L-01 — Analytics uses UTC day boundaries while the rest of the UI is local-time oriented

`src/db/repositories/request-log.ts:71-87` groups with `date(..., 'unixepoch')` and omits SQLite's `localtime` modifier. A request made shortly after midnight in Europe/Berlin can appear on the previous day, while monthly budget boundaries are calculated with local `Date` values. Use one explicit timezone policy throughout analytics and test DST transitions.

### L-02 — Update availability uses string inequality instead of semantic-version ordering

`src/screens/system-screen.tsx:183-208` treats any latest tag different from the installed version as an available update. An older release tag, prerelease, or differently formatted equivalent can incorrectly offer a downgrade. Parse and compare semantic versions, decide how prereleases are handled, and reject invalid tags.

### L-03 — Session history is loaded and sorted entirely in memory

`src/db/repositories/sessions.ts:76-80` selects every session and sorts it in JavaScript; `src/components/verlaufsliste.tsx` renders the complete grouped result. This is acceptable for small datasets but scales poorly over years of usage. Order and page in SQL, render a recent window, and let search fetch older entries.

## Test and quality gaps

The existing tests are valuable but concentrated in pure core logic and repository behavior. There are 54 TypeScript test files and none are `.test.tsx`; no component/integration/E2E coverage was found. That explains why the history routing, start-target handoff, microphone teardown, hover-only controls, and confirmation inconsistencies remain green.

Priority additions:

1. Route/component integration tests for every start target and session channel.
2. Backup/restore tests with corrupt SQLite files, foreign schemas, newer/older migrations, missing `files/`, rollback, and crash recovery.
3. Native security tests for Azure endpoint allowlisting, symlink traversal, export containment, and qpdf password handling.
4. Dictation lifecycle tests covering navigation, send, cancel, start failure, and repeated stop.
5. Provider contract tests for malformed/truncated SSE and partial/cancelled analytics states.
6. Real fixture tests for `.msg`, PDF, DOCX, image MIME variants, and all accepted audio types.
7. Keyboard, screen-reader, axe, minimum-window-size, and long-history UI tests.
8. CI dependency scanning for both npm/pnpm advisories and RustSec, with an explicit policy for failures and exceptions.

## Positive observations

- The production CSP in `src-tauri/tauri.conf.json` forbids remote scripts and keeps network access out of normal WebView `connect-src`.
- Plugin HTTP destinations are allowlisted by provider in `src-tauri/capabilities/default.json`.
- `src-tauri/src/url_laden.rs` validates schemes, resolves and checks IPs, revalidates redirects, pins a resolved address, limits redirects/response size, and blocks private/local destinations.
- Provider HTTP error handling generally avoids reflecting remote response bodies that could contain secret fragments.
- Attachments are validated by magic bytes for supported image types, and filenames/relative paths receive lexical sanitization.
- SQLite enables foreign keys, WAL, a busy timeout, and migration-backed schema management.
- The privacy detector warns before transmitting likely sensitive input and can be configured by the user.
- Full formatting, linting, TypeScript, Rust, and unit/integration test gates are already collected in one `pnpm check` command.

## Suggested remediation order

1. Make restore transactional, validated, and reversible; define a complete backup format.
2. Remove plaintext key retrieval from the WebView and lock down Azure endpoint handling.
3. Secure qpdf password/temp-file handling and fix microphone teardown.
4. Repair history reopening and all start-card destination handoffs.
5. Move bulk file/native work off UI paths and remove Base64 IPC for large assets.
6. Fix stream terminal-state handling, cross-store consistency, image/voice MIME metadata, and mail races.
7. Address accessibility, error recovery, route splitting, and long-history performance.
8. Add the missing integration/E2E/security tests and dependency-vulnerability gates.
