# Code Review — Anderstand

- Date: 2026-08-24
- Reviewed revision: `7e8dc5acc6fda5a4fdde0a55fac827776764ad8a`
- Scope: React/TypeScript frontend, Tauri/Rust backend, SQLite/Drizzle persistence, provider integrations, security, correctness, reliability, performance, accessibility, UI/UX, and automated tests.
- Constraint: No application code was changed. This report is the only modified file.

## Executive summary

Anderstand has a strong engineering baseline. The complete automated check suite and the production build pass. The application has meaningful SSRF protection, a strict CSP and HTTP allowlist, Keychain storage at rest, safer restore handling, filesystem containment checks, route-level error boundaries, and broad unit coverage.

The review found no confirmed critical vulnerability. It did find four high-severity issues:

1. A compromised WebView can retrieve all configured API keys and execute arbitrary SQL.
2. Azure dictation is currently nonfunctional because its native query uses column names that do not exist.
3. Model selection is keyed only by the technical model name, so equal names at different providers can route data to the wrong provider.
4. Large files are copied through Base64/JSON IPC and handled by synchronous native commands, creating severe memory and UI-freeze risks.

Most remaining findings are state races, incomplete failure handling, production-only compatibility risks, and UX mismatches that unit tests do not exercise.

| Severity | Count |
| -------- | ----: |
| Critical |     0 |
| High     |     4 |
| Medium   |    13 |
| Low      |     5 |

Recommended release position: fix H-02 before advertising Azure dictation, H-03 before using the app with provider-sensitive data-routing requirements, and H-01/H-04 before treating the application as hardened for highly sensitive or very large documents.

## Verification performed

- `pnpm check` — passed.
  - TypeScript typecheck passed.
  - ESLint passed.
  - Prettier check passed.
  - Vitest: 57 files, 245 tests passed.
  - Rust formatting and Clippy with `-D warnings` passed.
  - Rust: 38 unit tests and 1 integration test passed.
- `pnpm build` — passed with Vite 7.3.6.
  - 4,574 modules were transformed.
  - The generated `dist/` directory is approximately 16 MB.
  - Vite warned that Node's `buffer` module was externalized for browser compatibility.
  - Vite warned about chunks larger than 500 kB.
- No `.test.tsx` component tests exist; UI findings are based on state flow, component semantics, routing, and responsive styles.
- Real provider credentials, microphone capture, destructive restore, external PDF/Office tools, and a valid Outlook `.msg` fixture were not exercised.
- No online dependency-advisory audit was performed in the restricted environment. This report therefore does not certify the dependency graph as free of published vulnerabilities.

## High-severity findings

### H-01 — A WebView compromise exposes all provider secrets and the complete database

Category: Security / trust boundary

Evidence:

- `src-tauri/src/schluesselbund.rs:103-108` exposes `keychain_get`, which returns a plaintext Keychain secret to the WebView.
- `src/app/ki.ts:17-19`, `src/app/bildstudio.ts:28`, `src/app/voice.ts:27-32`, `src/app/wissensbasis.ts:103-105`, and `src/app/register.ts:12-15` retrieve long-lived keys into JavaScript.
- `src-tauri/src/db.rs:117-177` accepts arbitrary SQL and `src-tauri/src/db.rs:212-234` exposes it as `db_query`.
- Both commands are registered for the main WebView in `src-tauri/src/lib.rs:87-99`.

Impact:

Keychain storage protects keys at rest, but it does not contain a renderer compromise. Any future XSS, compromised frontend dependency, unsafe navigation, or injected script running in the WebView could request every allowlisted provider key and read, modify, or delete all local data through the generic SQL command. The current CSP and narrow HTTP capability list reduce the likelihood, but the impact remains total loss of confidentiality and integrity.

Recommendation:

Move authenticated provider operations into scoped native commands so secrets never enter WebView memory. Replace `keychain_get` with provider-specific request/token operations and retain only set/delete/existence commands. Reduce the generic SQL IPC surface over time by exposing domain-specific native operations or enforcing an explicit statement/operation allowlist.

### H-02 — Azure dictation always fails because the native SQL query uses nonexistent columns

Category: Correctness / blind feature

Evidence:

- The actual table is `settings(key, value, updated_at)` in `src/db/schema.ts:6-10` and `src-tauri/migrations/0000_settings.sql:1-5`.
- `src-tauri/src/sprach_token.rs:66-72` executes:
  `SELECT wert FROM settings WHERE schluessel = 'provider.azure-speech.region'`.
- Neither `wert` nor `schluessel` exists. The SQL error is converted to `None` with `.ok()`, after which `src-tauri/src/sprach_token.rs:73-79` reports that the region is missing.
- The only test in `src-tauri/src/sprach_token.rs:87-94` checks string normalization; it never queries the real schema.

Impact:

`azure_speech_token` cannot read a configured region, so dictation fails even when the Azure Speech key and region are valid. The swallowed database error makes the UI incorrectly blame missing configuration.

Recommendation:

Query `value` by `key`, propagate unexpected SQL errors instead of converting them to absence, and add an integration test using the real migration/schema and a populated region setting.

### H-03 — Duplicate technical model names can send prompts to the wrong provider

Category: Privacy / correctness / billing

Evidence:

- `src/app/modelle.ts:63-68` persists only `technischerName` as the selected model.
- `src/components/chat/modell-picker.tsx:18-21` and `:42-48` also use `technischerName` as the select value.
- `src/app/chat-service.ts:17-27` resolves the selection with the first `.find()` matching that name and derives the provider from that row.
- `src/db/schema.ts:101-118` has no unique constraint covering provider/model identity.
- `src/db/repositories/modelle.ts:30-38` intentionally regards provider + technical name as identity, confirming that the same technical name may exist under different providers.

Impact:

If OpenAI and Azure OpenAI, or any other two providers, have an active model with the same technical/deployment name, the picker cannot uniquely represent the choice. Selecting one may resolve to the other, using the wrong key and endpoint. This can transmit sensitive content to an unintended provider and create unexpected billing.

Recommendation:

Persist the immutable model row ID, or a provider + technical-name compound identity. Use the same identity as the select value and resolve exactly one row. Add a migration for existing settings and tests with identical model names at two providers.

### H-04 — Large files can cause multi-hundred-megabyte memory spikes and UI blocking

Category: Performance / reliability / local denial of service

Evidence:

- `src/core/dokumente/extraktion.ts:6-9` permits 100 MB files and up to 5,000 PDF pages.
- `src/core/dokumente/extraktion.ts:47-70` parses every PDF page in the WebView before truncating the resulting prompt text.
- `src/lib/anhaenge.ts:61-84` converts complete files to Base64 strings and sends them through JSON IPC.
- `src-tauri/src/dateien.rs:50-73` and `:101-107` synchronously decode/read/write/encode entire attachments.
- `src-tauri/src/dateien.rs:203-230` performs the same full-buffer pattern for exports.
- The native attachment commands impose no byte limit of their own.

Impact:

A 100 MB document can simultaneously exist as a browser `File`/ArrayBuffer, copied Uint8Arrays, a roughly 133 MB Base64 string, a serialized IPC payload, a Rust `String`, and a decoded Rust `Vec`. This can freeze the UI, trigger memory pressure or process termination, and block Tauri's command thread during filesystem work. A compromised renderer can also submit much larger payloads directly because native limits are absent.

Recommendation:

Pass approved file paths or use chunked/streaming binary transfer instead of Base64 JSON. Move all disk I/O and decoding to blocking workers, enforce native byte limits, parse large documents off the WebView thread, stop PDF extraction once the useful text cap is reached, and add memory/latency tests near the supported limits.

## Medium-severity findings

### M-01 — Truncated provider responses can be stored and logged as successful

Category: Reliability / data quality

Evidence:

- `src/core/provider/openai.ts:151-201` records that any SSE event was seen but does not require a `[DONE]` terminal event.
- Malformed JSON events are silently skipped at `src/core/provider/openai.ts:179-184`.
- The declared `finish_reason` at `src/core/provider/openai.ts:30-32` is never checked.
- A clean TCP EOF after partial events therefore yields `{ art: "fertig" }`.
- `src/core/provider/gemini.ts:113-143` reports `MAX_TOKENS` only when no text was returned; a partial response with that finish reason is accepted as complete.

Impact:

Partial answers caused by proxy termination, malformed stream data, or token limits can be persisted and counted as successful without warning. Users may rely on incomplete summaries, documents, or answers.

Recommendation:

Require an expected terminal event, treat malformed nonempty events as protocol errors, inspect finish reasons, and represent token-limit completion explicitly in the UI and request log.

### M-02 — A Mail AI result can appear under a different selected email

Category: Correctness / state race

Evidence:

- `src/screens/mail-screen.tsx:61-70` stores the selected mail and AI result independently.
- `src/screens/mail-screen.tsx:126-143` captures the current mail, awaits an AI request, and then unconditionally updates the shared result state.
- `src/screens/mail-screen.tsx:116-124` allows another mail to be selected while that request is running.

Impact:

If the user changes selection during an AI action, the old result or response draft can be displayed beneath the newly selected mail. The user can then copy or act on text that belongs to another message.

Recommendation:

Associate results with the mail ID, cancel the previous request on selection changes, or compare a request ID/mail ID before committing the response.

### M-03 — Handelsregister requests can mix companies and spend credits while typing

Category: Correctness / cost / UX

Evidence:

- `src/screens/handelsregister-screen.tsx:76-90` captures `gewaehlt`, awaits details, and then unconditionally calls `setDetails`.
- A different search result remains selectable during that request.
- `src/screens/handelsregister-screen.tsx:48-74` automatically sends a credit-consuming search after each 350 ms typing pause.
- Stale search responses are ignored by a counter, but their network requests are not aborted and still consume credits.

Impact:

Company A's details can appear while company B is selected, and subsequent shareholder requests can be based on mismatched state. Normal typing pauses can also spend multiple credits for one intended search.

Recommendation:

Bind detail/shareholder state to company ID and cancel or reject stale completions. Prefer an explicit Search action for paid calls, or clearly display the per-call cost and abort superseded requests where the API supports it.

### M-04 — Command-palette history opens every session as Chat

Category: Navigation / correctness

Evidence:

- Search results include `kanal` in `src/db/repositories/sessions.ts:122-141`.
- `src/components/command-palette.tsx:94-103` ignores it and always navigates to `/chat?session=...`.
- The sidebar already performs the correct channel-to-module mapping in `src/components/verlaufsliste.tsx:71-103`.

Impact:

Document, URL, joke, and knowledge-base sessions opened from search appear in the generic chat screen. A follow-up can then be sent with the wrong channel, affecting prompts, behavior, and analytics.

Recommendation:

Reuse the sidebar's single channel-to-route mapping in the command palette and add routing tests for every session channel.

### M-05 — A start-screen draft silently disappears while another response is running

Category: UX / data loss

Evidence:

- `src/app/shell-store.ts:50-51` starts “New Chat” without stopping the global active stream.
- `src/app/session-route.ts:50-54` clears the start draft before calling the destination callback.
- `src/screens/chat-screen.tsx:50-53`, and equivalent joke/knowledge-base callbacks, send only when `!laufend`; otherwise they do nothing.

Impact:

Using New Chat while another module is still streaming, entering a prompt on the start screen, and starting a supported destination clears the prompt without sending it or showing an error.

Recommendation:

Do not clear the draft until the destination accepts it. Disable starting while another global request runs, offer to stop the old request, or queue/restore the new draft with a visible explanation.

### M-06 — Outlook `.msg` import is likely broken in the production WebView

Category: Compatibility / blind function

Evidence:

- `src/core/mail/msg-import.ts:3` imports `@kenjiuno/msgreader` directly into the browser bundle.
- That package declares Node `>=10` and depends on `iconv-lite` in `node_modules/@kenjiuno/msgreader/package.json:29-35`.
- The production build warns that Node's `buffer` module, used by `safe-buffer`/`safer-buffer`, was externalized for browser compatibility.
- The generated mail chunk imports a 178-byte browser-external proxy whose exported object has no `Buffer`; the bundled compatibility code immediately reads `Buffer`.
- `src/core/mail/msg-import.test.ts:4-13` tests only invalid inputs under Node. There is no valid `.msg` fixture and no WebView test.

Impact:

Opening the Mail route or parsing a valid message may throw before import succeeds, despite all Node-based unit tests and the build passing. ANSI/legacy-encoded messages are especially dependent on `iconv-lite`.

Recommendation:

Confirm with a valid fixture in a production Tauri/WebKit build. Use a browser-compatible parser or intentionally supply a tested Buffer polyfill. Add Unicode and ANSI `.msg` fixtures and a browser-environment smoke test.

### M-07 — Generated-image MIME and provider capabilities are misrepresented

Category: Correctness / UI/UX

Evidence:

- `src/app/bildstudio.ts:64-76` always stores generated files with a `.png` name and does not persist the returned MIME type.
- `src/screens/bildstudio-screen.tsx:51-68` always renders and downloads images as PNG.
- Gemini returns the provider's real MIME type in `src/core/bilder/adapter.ts:180-189`.
- OpenAI image edits omit size and quality at `src/core/bilder/adapter.ts:52-76`.
- Gemini ignores size and quality at `src/core/bilder/adapter.ts:155-173`, while the UI presents both controls for every provider at `src/screens/bildstudio-screen.tsx:188-211`.

Impact:

Non-PNG data can be mislabeled, rendered with the wrong data-URL MIME, and downloaded with the wrong extension. Users may also select costly size/quality options that a chosen provider or edit operation silently ignores.

Recommendation:

Persist MIME/extension with each image. Make controls capability-driven per provider and operation, or disable them with a clear explanation when unsupported.

### M-08 — Backup remains database-only and cannot fully restore user content

Category: Data durability / UX

Evidence:

- `src/app/system.ts:14-23` creates only a SQLite `.db` backup.
- `src/app/system.ts:37-46` shows that attachments, knowledge-base originals, gallery images, voice samples, and soundtracks are separate files.
- `src/screens/system-screen.tsx:75-79` discloses this, but there is no supported full-backup workflow.

Impact:

Restoring onto a new machine produces database rows that reference missing files. Restoring an older database against a current `files/` tree can create mismatches and orphans. Users can reasonably misinterpret “Backup & Wiederherstellen” as complete disaster recovery.

Recommendation:

Offer a versioned archive containing the database, `files/`, a manifest, and hashes. Until then, rename the action to “Database snapshot” and provide an explicit supported procedure for backing up the files directory and Keychain limitations.

### M-09 — Reindexing destroys a working knowledge-base index before replacement succeeds

Category: Reliability / cost

Evidence:

- `src/app/wissensbasis.ts:231-245` deletes all existing chunks before embedding replacements one by one.
- On any failure or cancellation, `src/app/wissensbasis.ts:259-275` deletes the partial replacement.

Impact:

A temporary provider outage, rate limit, cancellation, or failure near the final chunk removes the previously working index and wastes the embedding cost already incurred. The document becomes unsearchable until a complete retry succeeds.

Recommendation:

Write new chunks under a staging/version ID and atomically switch the document to that version only after all embeddings succeed. Retain the previous version on failure.

### M-10 — CSV formula-injection protection intentionally omits two formula prefixes

Category: Export security

Evidence:

- `src/core/export/session-export.ts:47-53` protects `=`, `@`, tab, and carriage return, but not leading `+` or `-`.
- `src/core/export/session-export.test.ts:60-66` explicitly locks in that omission.
- CSV includes user and AI-controlled message content at `src/core/export/session-export.ts:58-65`.

Impact:

When an exported CSV is opened in spreadsheet software, attacker- or model-controlled cells beginning with `+` or `-` may be interpreted as formulas. Depending on the spreadsheet and security settings, this can trigger external links, data disclosure, or misleading calculations.

Recommendation:

Neutralize every commonly recognized formula prefix (`=`, `+`, `-`, `@`, tab, and carriage return), including after any normalization the target spreadsheet applies. Add regression tests for all prefixes.

### M-11 — Session history and conversations grow without pagination or virtualization

Category: Long-term performance

Evidence:

- `src/db/repositories/sessions.ts:76-80` selects every session and sorts the result in JavaScript.
- `src/app/verlaeufe.ts:18-22` loads that entire list for the sidebar.
- `src/components/verlaufsliste.tsx:81-159` renders every grouped session.
- `src/app/verlaeufe.ts:25-30` similarly loads every message in the selected conversation.

Impact:

Startup/sidebar rendering and long-conversation navigation will degrade as history accumulates. Message Markdown, code highlighting, attachments, and per-message controls amplify the rendering cost.

Recommendation:

Sort and limit in SQLite, paginate or incrementally load histories and messages, and virtualize long lists.

### M-12 — The production bundle ships excessive syntax-highlighting and feature code

Category: Startup/package performance

Evidence:

- The build transformed 4,574 modules and produced approximately 16 MB in `dist/`.
- Vite reported several chunks over 500 kB; the PDF worker is about 2.38 MB and the largest main chunk is about 733 kB minified.
- The build contains hundreds of Shiki language/theme assets even though `src/components/chat/markdown.tsx:42-68` requests only 18 languages and 2 themes.
- The Mail feature chunk alone is approximately 343 kB minified before its dependencies.

Impact:

Route splitting prevents all code from loading at startup, but the application package, cold route loads, parsing, and memory use remain larger than necessary. This matters on older Macs and when multiple heavy modules are opened.

Recommendation:

Use Shiki's fine-grained core/bundled-language imports, inspect the bundle with a visual analyzer, split heavyweight feature dependencies more deliberately, and set measurable per-route chunk budgets.

### M-13 — Voice previews can continue after navigation and leak object URLs

Category: Media lifecycle / UX

Evidence:

- `src/screens/voice-screen.tsx:62-82` owns an `Audio` element and object URL in refs.
- Cleanup occurs only through `stopp()` or the audio `ended` event.
- The hook has no unmount cleanup effect.

Impact:

Navigating away while a preview is playing can leave audio running. A failed or long-running playback can retain its object URL and audio object until another preview or screen lifecycle happens to clean it up.

Recommendation:

Run `stopp()` from an unmount cleanup effect, handle `play()` rejection, and clear loading/playing state only for the current preview request.

## Low-severity findings

### L-01 — Prerelease versions are not compared according to SemVer

`src/core/system/version.ts:24-32` uses `localeCompare` for the complete prerelease string. This misorders numeric identifiers such as `beta.10` and `beta.2` and does not implement SemVer identifier precedence. Parse dot-separated identifiers and compare numeric identifiers numerically.

### L-02 — Sensitive-data warnings use incomplete `alertdialog` semantics

`src/components/start-card.tsx:97-116` and `src/components/chat/composer.tsx:291-310` add inline panels with `role="alertdialog"`, but do not move focus, trap focus, mark a modal relationship, or provide labelled dialog structure. Either use a real accessible modal alert dialog or use an inline `role="alert"`/status region and move focus to the decision controls.

### L-03 — Implemented voice-provider connection tests are unreachable

`src/core/voice/tts.ts:114-121`, `:183-190`, and `:260-267` implement Azure Speech, ElevenLabs, and fish.audio tests. Settings marks those providers non-testable and says the test “follows” at `src/screens/einstellungen-screen.tsx:255-258`. Expose the existing tests or remove the dead API until it is supported.

### L-04 — Mail reports clipboard success before the write succeeds

`src/screens/mail-screen.tsx:425-429` discards the clipboard promise and immediately shows a success toast. Permission or platform failures therefore look successful. Await the write and show an error on rejection.

### L-05 — A failed knowledge-base question can leave an empty session

`src/app/wissensbasis.ts:326-337` creates a new session before embedding the question. If embedding fails before the user message is appended, an empty titled session remains in history. Perform fallible preflight work before persistence or remove the new session on failure.

## Test and quality gaps

- There are 57 TypeScript test files but no React component tests. Routing, focus, modal behavior, concurrent selection changes, and draft preservation are therefore unprotected.
- Azure dictation needs a schema-backed integration test; normalization-only coverage could not detect H-02.
- Model selection needs a two-provider/same-model-name regression test.
- Mail import needs valid Unicode and ANSI `.msg` fixtures executed in a browser/WebView-compatible environment.
- Provider tests need truncated streams, missing `[DONE]`, malformed events, and token-limit finish cases.
- Large-file flows need peak-memory and responsiveness tests at realistic sizes.
- Backup/restore tests are now much stronger, but a full backup remains unavailable and real cross-version restore should be covered in release testing.
- Dependency advisories should be checked in CI using a trusted registry connection and a documented response policy.

## Positive observations

- Restore handling is substantially safer: candidate integrity/schema/migration checks, WAL checkpointing, rollback copies, and startup rollback are implemented in `src-tauri/src/system.rs`.
- Filesystem operations now canonicalize contained paths and avoid following symlinks.
- The URL loader validates all resolved addresses, pins the checked address, and revalidates every redirect, providing meaningful SSRF protection.
- Azure connection testing now enforces HTTPS and a narrow Azure hostname allowlist.
- External PDF tools have timeouts, process cleanup, private temporary directories/files, and qpdf password-file handling.
- Microphone recognition has explicit teardown and handles asynchronous start/unmount races.
- Route-level lazy loading and error boundaries improve startup behavior and failure recovery.
- The sidebar correctly reopens sessions in their originating module.
- Destructive image/file ordering and several MIME/semantic-version issues from the previous review have been corrected.
- The repository is clean at the reviewed revision, and all static checks, unit tests, Rust checks, and the production build pass.

## Suggested remediation order

1. Correct the Azure Speech settings query and add a schema-backed integration test.
2. Make model selection provider-safe by persisting a model ID/compound identity.
3. Move secret-bearing provider requests out of the WebView and reduce generic native IPC authority.
4. Replace Base64/JSON file transfer and add native size limits/background I/O.
5. Fix command-palette routing, draft preservation, and Mail/Register stale-request races.
6. Verify and repair production `.msg` import with real fixtures.
7. Harden provider completion semantics, image capability/MIME handling, and CSV export.
8. Add atomic knowledge-base reindexing and complete backup support.
9. Paginate/virtualize history, reduce bundles, and add component/accessibility tests.
