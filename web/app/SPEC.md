# Web application specification

## Navigation

- GLOBAL-RUNTIME-001: The production browser starts without requiring the Node `process` global.
- BRAND-ICON-001: The app uses the same Breezy Piano favicon artwork as the marketing site.

- The left menu is expanded by default on desktop.
- An icon beside the Breezy Piano logo collapses and expands the left menu.
- The menu toggle is vertically aligned with the Breezy Piano logo and right-aligned within the menu header.
- A collapsed desktop menu shows navigation icons without navigation labels.
- NAV-5: The main content uses the additional horizontal space when the desktop menu is collapsed.
- NAV-6: When a saved song is open in the Songs view, that song is visibly highlighted in the expanded left menu.
- NAV-15: `Songs` is a noninteractive sidebar label; saved song entries select songs individually.
- NAV-16: The sidebar does not show a song count, and the `Songs` label is not highlighted when a song is selected.
- NAV-17: The Songs view shows only the selected song and never lists every song in the main pane.
- NAV-18: A selected song uses the same rounded highlight shape as other selected sidebar navigation items.
- NAV-19: Active sidebar item highlights span the full width of their menu row.
- NAV-20: The left menu toggle uses the compact split-panel icon shown in the reference image.
- NAV-21: Inactive sidebar items show no selected background; only the active destination receives a persistent highlight.
- NAV-7: On desktop, the left menu never exceeds the viewport height.
- NAV-8: If menu content exceeds the viewport, only the menu content scrolls.
- NAV-9: The Settings control remains reachable within the viewport.
- NAV-10: On large views, scrolling the main content keeps the sidebar and its Settings control fixed to the viewport.
- The desktop menu toggle uses the same muted icon color as other navigation icons.
- The collapsed menu header leaves enough spacing for the logo and toggle icon.
- The collapsed or expanded desktop state persists after reload.
- NAV-11: The collapsed desktop sidebar preference is stored on the current device and is not synchronized to the account.
- NAV-12: The sidebar and marketing header use the round Breezy Piano logo; it remains visible in mobile and collapsed sidebar headers, while the wordmark hides only in the collapsed desktop header.
- NAV-13: The expanded desktop left menu resizes by pointer, preserves its width on the device, and retains its collapsed width when collapsed.
- NAV-14: The expanded left menu stops before the AI coach and preserves at least 320px for the middle pane.
- The mobile menu continues to open and close through its mobile menu controls.

## Global piano keyboard

- GLOBAL-KEYBOARD-001: Every authenticated app view, including Settings and Create Song, displays one interactive piano keyboard fixed to the bottom of the viewport.
- GLOBAL-KEYBOARD-002: The left navigation, main content, and AI coach stop above the keyboard and never render behind it.
- GLOBAL-KEYBOARD-003: The global keyboard uses the Chord Explorer keyboard's design, proportions, colors, active states, and interaction behavior.
- GLOBAL-KEYBOARD-004: The global keyboard provides the complete standard piano range from A0 through C8 through horizontal scrolling.
- GLOBAL-KEYBOARD-005: The keyboard shows as many complete keys as fit in the available viewport width.
- GLOBAL-KEYBOARD-006: The keyboard remains interactive through mouse, touch, computer-keyboard, and MIDI input.
- GLOBAL-KEYBOARD-007: Selected, held, hinted, upcoming, and playback notes use consistent visual states across all app views.
- GLOBAL-KEYBOARD-008: Main content, the sidebar, and the AI coach have enough bottom space to remain usable above the fixed keyboard.
- GLOBAL-KEYBOARD-009: The visible keyboard range can be both horizontally scrolled and recentered around selected notes.
- GLOBAL-KEYBOARD-010: The keyboard starts with the full A0–C8 range visible, unless a saved zoom is available.
- GLOBAL-KEYBOARD-011: The landing page does not display the authenticated app keyboard.
- GLOBAL-KEYBOARD-012: The global piano has an even themed surround, a visible top border, and a square outer frame. It does not display a played chord or key label.
- GLOBAL-KEYBOARD-013: The sidebar Settings button has equal small spacing above its divider and below the global piano dock.
- GLOBAL-KEYBOARD-014: The open AI coach panel ends flush with the top edge of the global piano dock.
- GLOBAL-KEYBOARD-015: The sidebar account control sits just above the global piano dock with only a small gap.
- GLOBAL-KEYBOARD-016: Hover tints match across themes: normal keys tint faintly, highlighted white keys darken, and highlighted black keys lighten. Labels become bolder, larger, and higher contrast.
- GLOBAL-KEYBOARD-017: Hovering a primary highlighted white or black key strengthens its primary color in global, AI chat, and chord overview pianos.
- GLOBAL-KEYBOARD-018: Pinching or Ctrl-scrolling scales key width and height up to 200%, preserving notes under the gesture.
- GLOBAL-KEYBOARD-019: The minimum zoom fits the entire piano at the current viewport width; resizing clamps smaller zooms to this minimum.
- GLOBAL-KEYBOARD-020: Global piano zoom persists in browser storage independently from chords overview zoom and is restored without a full-size flash.
- GLOBAL-KEYBOARD-021: Voice can enlarge, shrink, or reset global piano zoom; reset fits the whole piano.
- GLOBAL-KEYBOARD-022: The piano dock and surrounding content resize with the piano, falling notes remain aligned with their piano keys, and the runway leaves room for song controls.
- GLOBAL-KEYBOARD-023: [manual] Pinch gestures work on Mac and Windows trackpads and mobile touchscreens without zooming the page.

## Theme surfaces

- APP-THEME-001: Neutral translucent surfaces retain their black or white tint in every theme; palette values stay centralized in theme tokens.
- APP-THEME-002: In light theme, the main app canvas is near white, while the top bar and AI composer share one neutral, darker surface token.

## Practice activity

- ACTIVITY-001: While Breezy Piano is loaded, the app records MIDI and computer-keyboard note presses and releases with pitch, velocity, source, and timestamps.
- ACTIVITY-002: On-screen piano key toggles are recorded as note selections, distinct from performed notes.
- ACTIVITY-003: The timeline records view, song, and chord selections; playback starts and stops; guided outcomes; and song creation, edits, and deletion with concise change details.
- ACTIVITY-004: App-generated playback is recorded as app activity and never as a player-performed note.
- ACTIVITY-005: Anonymous practice activity persists locally; authenticated activity uses Supabase as its durable source and browser storage only for unsynced recovery.
- ACTIVITY-006: Anonymous activity remains local; sign-in offers to import it, and confirmed imports preserve event IDs for safe retries.
- ACTIVITY-007: Activity capture stores no audio and records no events while the app is closed.
- ACTIVITY-008: Missing activity is described as `no recorded activity`; inactivity is never described as a confirmed break.
- ACTIVITY-009: Authenticated users can append and read their own cross-device practice activity.

## Reusable component behavior

- COMPONENT-001: Enabled buttons invoke their action; disabled buttons do not.
- COMPONENT-002: Interactive piano keys expose pressed state and report the selected MIDI pitch.
- COMPONENT-003: AI chord cards show their chord keyboard and explanation, and announce practice feedback.
- COMPONENT-004: Song note timelines render note names and expose whether guided practice is active.

## Three-pane layout

- LAYOUT-001: On desktop, the middle pane occupies the space between the left navigation and AI coach.
- LAYOUT-002: The middle pane shrinks when the AI coach opens or widens and expands when the coach closes or narrows.
- LAYOUT-003: The middle pane content remains horizontally centered within its available space as either neighboring pane changes.
- LAYOUT-004: On desktop, the middle pane's right edge reaches the viewport when chat is closed and the available boundary beside chat when chat is open.
- LAYOUT-005: On desktop, the top bar reaches the AI coach pane without a gap when the coach is open.

## Marketing landing page

- LANDING-017: The marketing page uses an editorial ivory-and-blue layout with an illustrated C major keyboard, in-page practice navigation, and distinct Explore, Practice, and Coach sections. Visual hierarchy and responsive layout are checked manually in desktop and mobile screenshots; section navigation and illustration accessibility have component coverage.

- LANDING-018: The landing page positions the AI coach around chord explanations, song ideas, and next steps for self-directed practice. An example exchange includes a playable instruction and an accessible chord illustration.
- LANDING-019: The landing page explains near the primary action that browser practice is free and AI chat uses a personal OpenAI API key or eligible signed-in managed text access.

- PIA-33-LANDING-001: The marketing page uses the app's warm ivory surfaces and blue primary accent.

- LANDING-015: The marketing page remains available at `/landing`, and the app is available at `/app` on every host.
- LANDING-001: The public root site explains Breezy Piano's value proposition with a clear headline and app imagery.
- LANDING-002: The landing page presents Gratis, Pianista, and Virtuoso as a progression from local practice to connected practice and advanced coaching.
- LANDING-003: The landing page's `Get started` action opens the app's sign-in dialog.
- LANDING-004: The landing page remains usable on mobile without horizontal overflow.
- LANDING-005: Requests to `app.breezypiano.com` render the Breezy Piano app at its root path.
- LANDING-006: Requests to `breezypiano.com` render the marketing page at its root path.
- LANDING-007: The pricing section presents Gratis, Pianista, and Virtuoso tiers.
- LANDING-008: The Gratis tier explains browser-local persistence, local BYOK, full AI access, and no managed credits.
- LANDING-009: The Pianista tier explains account sync, backup, and the default allowance of 100 monthly managed AI credits.
- LANDING-010: The Virtuoso tier is marked coming soon and states that payment and checkout are unavailable.
- LANDING-014: The pricing section presents the tiers as a progression from local practice to connected practice and advanced coaching.
- LANDING-011: The marketing page identifies the product as Breezy Piano and does not show the former product name.
- LANDING-012: The See plans action targets the plans section.
- LANDING-013: Each available plan's `Get started` action opens the app's sign-in dialog.
- LANDING-016: Marketing app links say `Get started`; preview and development links stay on the current host, while production links use the app domain.

## Verification

- GLOBAL-FONTS-001: Production serves the Geist sans and monospace fonts from app-owned static assets.

Navigation, landing routes, and cross-view account behavior remain manual view-level
checks after removing the browser journeys. `ACCOUNT-004` and AI chat ordering retain
focused logic coverage in `npm run test:unit`.

`ACCOUNT-060` and `ACCOUNT-063` cover modal controls and auth requests. Live provider completion remains manual.
`LANDING-016` covers CTA labels and destinations; the cross-domain modal launch remains manual.
Production uses Supabase's default hosted magic-link template. Local Auth keeps its custom template for OTP and link development flows.

Voice command classification and transcript-to-action routing remain manual because
they require a live AI response. Fresh-context routing after switching chats and
request-status feedback remain manual UI checks. Accessible dialog targeting has
focused jsdom tests.

Live AI model behavior is evaluated on demand, without a browser, using `npm run eval:ai-memory-live`, `npm run eval:ai-song-source-live`, and `npm run eval:ai-inline-keyboard-live`.

## Storybook pilot

- STORYBOOK-001: The web project provides a Storybook pilot for reusable UI components.
- STORYBOOK-002: The pilot documents default, disabled, and destructive Button states.
- STORYBOOK-003: The pilot documents inactive, active, hinted, and interactive PianoKeyboard states.
- STORYBOOK-004: Interactive assertions for component behavior run in the fast jsdom component suite.
- STORYBOOK-005: Agents can capture named Storybook stories at desktop and mobile sizes as ignored artifacts.
- STORYBOOK-006: Each worktree selects a fresh available Storybook port and stores the matching local MCP URL.
- STORYBOOK-007: Browser errors and failed Storybook play assertions make story capture fail.
- STORYBOOK-008: Drag story fixtures clear persisted local and session state before rendering.
- STORYBOOK-009: Named Storybook play assertions run in a browser CI job without screenshot capture.
- STORYBOOK-010: Storybook stops its managed server when Chromium fails to launch.

## Maintenance

- APP-MAINT-001: The production web app contains no unreferenced UI modules, transcription hooks, or legacy transcription routes.

## AI coach

- AI-ACTIVITY-001: Every AI chat turn receives a hidden summary of activity since the last successful assistant response in that conversation.
- AI-ACTIVITY-002: A new chat receives a compact all-time summary and recent activity; each turn's activity cutoff is captured when the user sends it.
- AI-ACTIVITY-003: Failed requests and retries reuse the same activity interval; the conversation cursor advances only after a successful assistant response.
- AI-ACTIVITY-004: Read-only AI tools return activity summaries, bounded event queries by time or song, and comparisons between explicit guided-practice or playback attempts.
- AI-ACTIVITY-005: Production always includes activity context; local development provides a browser-local, enabled-by-default setting to toggle it for testing.
- AI-ACTIVITY-006: New-chat activity summaries read recent events and compact all-time aggregates without downloading the full remote event history.
- AI-ACTIVITY-013: When account activity sync fails, available local recent events still reach the AI coach without being mislabeled as account-wide totals.
- AI-ACTIVITY-014: Comparisons between explicit attempts include every event from both attempts, even when either attempt exceeds the ordinary event-query limit.
- AI-ACTIVITY-015: All-time song summaries use the latest recorded nonempty title for each song.
- AI-ACTIVITY-016: Later titleless local song events retain the most recently recorded nonempty title.
- AI-CREDIT-001: Invalid chat, speech, and real-time voice requests return validation errors without consuming managed AI credits.

## Accounts and persistence

- ACCOUNT-001: Anonymous users can use the app with browser-local persistence.
- ACCOUNT-002: Users can sign in with Google or an email magic link.
- ACCOUNT-003: Authenticated users persist non-secret app data in Supabase and recover it after reload.
- ACCOUNT-004: OpenAI API keys remain browser-local and are never included in Supabase data.
- ACCOUNT-005: Signing in detects browser-local app data and asks whether to import it.
- ACCOUNT-006: Confirmed import uploads browser-local app data without its OpenAI API key.
- ACCOUNT-007: Declined import preserves the account data and leaves browser data unchanged.
- ACCOUNT-008: Signing out returns the app to browser-local persistence without deleting account data.
- ACCOUNT-009: Remote sync failures preserve the latest usable local state and show a retryable status.
- ACCOUNT-010: Account data is isolated by the authenticated Supabase user through row-level security.
- ACCOUNT-011: Registered authenticated users can use Breezy Piano-managed OpenAI access without entering a browser API key.
- ACCOUNT-012: Each registered user receives 100 managed AI credits every month.
- ACCOUNT-013: Managed OpenAI access rejects requests after the user spends all available credits.
- ACCOUNT-014: Users with browser API keys can continue using OpenAI routes without managed access.
- ACCOUNT-015: Registered users on the managed allowlist receive unlimited free-tier AI access.
- ACCOUNT-016: Concurrent managed AI requests cannot spend more credits than the account balance, and accepted requests debit the ledger exactly once.
- ACCOUNT-017: After sign-in, users with browser and account data choose account data, browser data, or both.
- ACCOUNT-018: When combining browser and account data, users choose which source wins conflicting records.
- ACCOUNT-019: Successful account synchronization removes browser persistence and uses the account as the sole source.
- ACCOUNT-020: Failed account synchronization preserves browser data and allows retrying.
- ACCOUNT-021: Signing out starts a fresh anonymous browser workspace without deleting account data.
- ACCOUNT-022: Only authenticated paid-tier users synchronize account data; free anonymous users never write domain data to Supabase.
- ACCOUNT-023: Paid account persistence uses normalized frontend and Supabase domain records for songs, groups, practice results, chats, memories, pins, and account-wide settings; device-specific settings remain local.
- ACCOUNT-024: Account synchronization reconstructs the same domain data shape after reload without restoring browser-only credentials.
- ACCOUNT-025: Authenticated users without a paid entitlement remain on browser-local persistence.
- ACCOUNT-026: Account authentication initializes once per Supabase client, independently of mutable app data.
- ACCOUNT-027: Successful account activation disables browser persistence before applying remote data.
- ACCOUNT-028: Replacing an account snapshot commits all normalized records atomically or preserves the previous snapshot.
- ACCOUNT-029: Account chat saves are serialized, and only the latest pending snapshot is written after an in-flight save.
- ACCOUNT-030: Browser cleanup attempts every storage backend and failed cleanup keeps account activation in browser mode.
- ACCOUNT-031: Account-mode memory reads, writes, and deletes use hydrated account memory state.
- ACCOUNT-032: Account data saves and chat saves serialize per account without stale cross-path overwrites.
- ACCOUNT-033: Meaningful browser-only settings participate in the account import choice.
- ACCOUNT-034: Failed account or browser-data choices remain available for retry.
- ACCOUNT-035: Paid account persistence round-trips each song's versioned canonical score graph and Spotify track URL; display sections are reconstructed from the score graph.
- ACCOUNT-036: Anonymous users persist non-secret app data in separate browser-local IndexedDB collections.
- ACCOUNT-037: MIDI input and output device selections remain on the current device and are never synchronized to the account.
- ACCOUNT-038: An authenticated session remains visibly signed in when paid account sync is unavailable or fails.
- ACCOUNT-039: Authenticated users can retry a failed account sync without signing in again.
- ACCOUNT-038: Account hydration applies remote account preferences before account autosaves begin, without replacing local-only MIDI selections.
- ACCOUNT-039: Account sync failures retain the newest unsaved snapshot and expose an action that retries it.
- ACCOUNT-040: Browser-only OpenAI credentials remain durable in browser storage during account mode and are excluded from account data.
- ACCOUNT-041: Paid account readiness survives token refreshes for the same authenticated user.
- ACCOUNT-042: Account activation uses fully hydrated browser collections when preparing an import snapshot.
- ACCOUNT-043: Account chat state remains intact while account activation hydrates remote chats.
- ACCOUNT-044: A failed account chat save remains queued and can be retried without losing the latest transcript.
- ACCOUNT-045: Signing out resets account-backed preferences to the fresh anonymous workspace but retains device-local MIDI selections.
- ACCOUNT-046: Normalized account rows use deterministic unique ordering before paginated reads.
- ACCOUNT-047: Message identity and uniqueness constraints are scoped to the owning user.
- ACCOUNT-048: Successfully persisted IndexedDB domain data takes precedence over stale legacy localStorage data after reload.
- ACCOUNT-049: Pending account-recovery snapshots use IndexedDB when available, and storage quota failures never interrupt the sync-failure status.
- ACCOUNT-050: Recovering a failed domain save retains chat history from the account or browser instead of treating an omitted chat snapshot as empty.
- ACCOUNT-051: Retrying a saved account snapshot repeats account activation and browser cleanup before reporting success.
- ACCOUNT-055: Concurrent session initialization notifications start at most one account sync per authenticated user.
- ACCOUNT-056: Authenticated users can read their own paid entitlement to initialize account sync.
- ACCOUNT-057: Paid account sync can read and replace normalized account records when project-wide default API grants are disabled.
- ACCOUNT-058: Account reloads do not offer browser import for live account state or default settings; account activation switches shared persistence before applying remote settings and leaves no persisted account-data copy in browser storage.
- ACCOUNT-069: Paid accounts persist one browser-data carryover decision per account; existing account data is treated as already decided after deployment.
- ACCOUNT-070: First sign-in asks whether to carry over persisted anonymous browser data only when such data exists; account records win ID conflicts, and accepted carryover stays pending until account sync and browser cleanup succeed.
- ACCOUNT-077: Account synchronization preserves every chat and message when stored chat identifiers collide, assigning unique identifiers to conflicting records; activation uses those normalized identifiers.
- ACCOUNT-078: Account synchronization preserves every saved memory when stored identifiers collide, assigning unique identifiers; carryover preserves same-source duplicates and applies account-wins behavior only across sources. Interrupted recovery activates memories with unique IDs before autosave.
- ACCOUNT-079: Successful sign-out clears the signed-in user's pending browser snapshot and locally cached practice activity while preserving anonymous browser data and device MIDI selections.
- ACCOUNT-080: OAuth and email sign-in redirect URLs preserve the app route but exclude stale authentication callback parameters and fragments.
- ACCOUNT-081: Sign-out flushes pending account practice activity before ending the auth session, and remains signed in if the flush fails.
- ACCOUNT-082: Account sync failures completing after sign-out do not recreate local recovery snapshots or retry stale account data saves after the next sign-in.
- ACCOUNT-083: Account snapshot revision conflicts require a choice to load the latest data or replace it with this device's data; both choices are available through voice dialog commands.
- ACCOUNT-084: Replacing account settings after an autosave conflict preserves the account's existing chats and messages.
- ACCOUNT-085: Replacing account data after a chat-save conflict saves this device's conflicting chats and messages.
- ACCOUNT-086: Choosing the latest account data discards the stale conflicted autosave before subsequent account saves run.
- ACCOUNT-087: Replacing an autosave conflict activates the latest account chats while preserving them in storage.
- ACCOUNT-088: Repeated chat-save conflicts retain the user's choice to replace account chats with this device's version.
- ACCOUNT-089: The first chat save creates the account revision row when no account settings exist yet.
- ACCOUNT-090: A signed-in account shows Checking plan until entitlement lookup succeeds, Plan unavailable after lookup failure, and Gratis only after a successful free-tier response.
- ACCOUNT-091: Account reads retry transient network and server failures at most twice, while permanent failures stop and retain recoverable account data for explicit retry.
- ACCOUNT-092: An account sync stops before activating data if the signed-in user changes during carryover or activity awaits.
- ACCOUNT-093: Duplicate sign-in notifications during active account loading preserve the resolved entitlement.
- ACCOUNT-094: Switching signed-in users in browser mode preserves browser-local songs, settings, and chats.
- ACCOUNT-095: Queued account data saves use the latest successful revision when they run, even when their app snapshot carries an older revision.
- ACCOUNT-096: Expected account snapshot and chat revision conflicts are recognized only by their known SQLSTATE (legacy 40001 or PT409) and exact conflict message; unrelated errors, including unrelated 40001 or PT409 errors, remain ordinary failures.
- ACCOUNT-097: Stale snapshot/chat revisions, including legacy calls without a revision, return PostgREST HTTP 409/PT409, preserve the latest committed data, and do not trigger serialization-failure retries.
- ACCOUNT-098: Concurrent first account snapshot and chat replacements serialize per user; exactly one initial write succeeds, the other returns HTTP 409/PT409, and later successful revisions strictly advance.
- ACCOUNT-099: Snapshot replacement rejects missing, empty, duplicate, or foreign-user settings anchors before deleting account data; a first write cannot succeed without creating exactly one revision row for the authenticated user.
- ACCOUNT-100: A rejected first chat replacement leaves no revision row, so malformed writes cannot create a phantom revision and a valid null-revision first save can still initialize the account.
- ACCOUNT-101: Account save conflicts record one correlated Sentry warning with save kind, writer identity, and expected/current revision metadata, without account content.
- ACCOUNT-071: After the carryover decision is complete, sign-in loads account data and keeps later anonymous browser data separate for signed-out use.
- ACCOUNT-059: Unrelated authenticated auth events preserve resolved Spotify playback eligibility.
- ACCOUNT-060: The in-app sign-in dialog presents Google and email as identical full-width vertical buttons with provider icons.
- ACCOUNT-064: The anonymous sidebar account row shows a red warning icon with a hover tooltip, and Account sync shows the same warning icon and text below sign-in when browser data can be imported.
- ACCOUNT-065: The sidebar account menu uses themed surfaces and muted text and icon colors, changing both to foreground on hover.
- ACCOUNT-061: The bottom-left sidebar account control shows a round first-name initial and first name with plan when signed in; anonymous visitors see a red warning icon and Anonymous · Gratis.
- ACCOUNT-062: The bottom-left account control opens a menu with optional signed-in email, Settings, a divider, and Log out or Log in; Log in opens the shared dialog.
- SETTINGS-056: Settings opens in a modal over the current app view, retaining the existing categories and settings controls.
- NAV-21: The bottom-left account control has bottom spacing equal to the sidebar's top inset.
- ACCOUNT-063: Email sign-in collects an address, completes production sign-in through the hosted link, and supports local code verification and returning to fresh choices.
- ACCOUNT-066: Email sign-in disables send and resend actions while a request is pending and shows callback errors in the shared sign-in dialog.
- ACCOUNT-067: OAuth and email sign-in return to the current app route, including `/app` on preview hosts.
- ACCOUNT-068: Unrelated authenticated events preserve the resolved account plan; logout failures from every account entry point are reported and shown to the user.
- ACCOUNT-070: Global piano shortcuts do not prevent standard keyboard activation of buttons or other interactive controls.
- ACCOUNT-071: The anonymous account row exposes its browser backup warning on hover and keyboard focus.
- ACCOUNT-072: Account settings and the sidebar use the same logout action, and both show recoverable errors.
- ACCOUNT-073: Email code send, resend, and verification actions are mutually exclusive while a request is pending.
- ACCOUNT-074: Successful authentication closes the shared sign-in dialog, including when it opened from a landing link.
- ACCOUNT-075: Escape while an account menu item has focus dismisses the menu without clearing the selected chord.
- ACCOUNT-076: Production email sign-in leaves Supabase's hosted magic-link template at its default.
- ACTIVITY-010: Authenticated practice activity is read from Supabase; imported events clear after successful sync, including interrupted-snapshot recovery, account choice clears anonymous activity only after browser-data cleanup succeeds, and count or remote-read failures never discard or hide events. Overlapping uploads for an account are serialized across same-origin tabs when Web Locks are available, otherwise within each tab only; failures remain retryable without blocking other accounts.
- ACTIVITY-011: Failed account activation restores the browser data snapshot before returning to browser mode.
- ACTIVITY-012: Uploaded practice activity stays visible when an older remote hydration finishes afterward.
- ACCOUNT-052: Retrying a failed domain-only account save preserves the current account or browser chat history.
- ACCOUNT-053: Recovering a pending account snapshot clears browser persistence before enabling account readiness.
- ACCOUNT-054: Incomplete IndexedDB collections fall back to legacy values independently until initialized in IndexedDB.
- HARNESS-SUPABASE-001: Verification always releases temporary worktree reservations and removes its temporary Supabase instance, even when Supabase stop fails.
- HARNESS-SUPABASE-026: Supabase port allocation rejects a port already bound on any local interface, matching Docker's wildcard host binding.
- HARNESS-SUPABASE-027: An existing worktree database container determines its stack's ports when recorded metadata is stale.
- HARNESS-VERIFY-001: Verification reports failure when required cleanup fails.
- HARNESS-VERIFY-002: Verification never uses inherited hosted Supabase credentials for its local build and test stages.
- HARNESS-VERIFY-003: Each verification stage's complete output is archived and failed stages identify their log files in the final report.
- DEPLOY-001: Production Vercel deployment starts only after production Supabase migrations succeed.
- DEPLOY-002: A failed production migration prevents production Vercel deployment.
- DEPLOY-003: Automatic Vercel Git deployments from `main` are disabled; production deploys only through the migration-gated workflow.
- DEPLOY-004: Every production Vercel CLI step reads organization and project IDs from the protected environment's variables, while its token remains a secret.
- AUTH-LOCAL-001: Local Supabase Auth accepts localhost redirect URLs on the default or configured development port.

- AI-PROVIDER-001: The app uses OpenAI as its initial AI provider.
- AI-PROVIDER-002: AI requests cross a server-side application route.
- AI-PROVIDER-003: Provider-specific code is isolated behind a switchable provider adapter.
- AI-PROVIDER-004: The initial model configuration uses the valid `gpt-6-luna` model with medium reasoning effort when supported by the configured provider.
- AI-PROVIDER-005: The initial integration supports bring-your-own-key credentials without persisting keys in the application database.
- AI-CHAT-089: If image text triggers provider filtering, the assistant posts a regular chat message explaining that it cannot reproduce the text and suggesting creation from chords only.
- AI-CHAT-090: Chat request errors remain visible as assistant messages and are included in the next AI request's conversation context.
- AI-CHAT-091: Users can hide an error message permanently from the visible chat with an icon-only delete control while its stored transcript remains available to future AI requests.
- AI-CHAT-092: AI replies match the language of the latest user message.
- AI-CHAT-093: Image-only provider messages omit empty text parts and contain only available image inputs.
- AI-CHAT-094: A request rejects the aggregate raw image payload before it can exceed the server request limit.
- AI-CHAT-095: Attachment count validation includes files accepted earlier in the same asynchronous batch.
- AI-CHAT-096: Pending attachment writes cannot mutate another chat, and cleanup preserves blobs referenced by stored messages.
- AI-CHAT-097: Available image thumbnails in the composer, sent messages, and inline editing open an in-chat image preview.
- AI-CHAT-098: The image preview fits the image inside the viewport, identifies its filename and position, closes with its close button, Escape, or backdrop click, locks background scrolling, and restores focus to the opening thumbnail.
- AI-CHAT-099: Multi-image previews provide previous and next controls plus left and right keyboard navigation without wrapping, disabling unavailable directions.
- AI-CHAT-100: An image thumbnail without available local image data remains non-clickable.
- AI-CHAT-101: Deleting the active chat clears retry, edit, and draft state before selecting the replacement chat.
- AI-CHAT-102: Account chat synchronization clears retry, edit, and draft state when it replaces local chats.
- AI-CHAT-103: A completed attachment batch is committed only when its originating chat and edit context remain current.
- AI-CHAT-104: Empty-response recovery treats retried image messages as image requests.
- AI-CHAT-105: Provider requests omit historical image-only messages whose image blobs are unavailable.
- AI-CHAT-106: HTTP content-filter failures for image requests use image-specific assistant recovery.
- AI-CHAT-107: Image preview navigation clears stale image data when the next blob is unavailable.
- AI-CHAT-108: Chat resets clear deferred edit deletions without deleting blobs still referenced by prior chats.
- AI-CHAT-109: Inline editing disables Save while added image data is still being written.
- AI-CHAT-110: A request finishing after chat navigation cannot restore state into the new chat.
- AI-CHAT-111: Saving an inline edit restores the composer draft that existed before editing.
- AI-CHAT-112: A submitted turn with an unavailable image restores its composer and reports the missing image.
- AI-CHAT-113: Removing an image from a failed retry draft preserves its blob while the failed transcript still references it.
- AI-PROVIDER-006: Users manage their OpenAI API key only from Settings, where they can replace or clear it.
- AI-PROVIDER-007: When no OpenAI API key exists, the coach asks the user to add one in Settings; when one exists, the coach shows no key-management content.
- AI-PROVIDER-008: Every strict OpenAI function schema requires every declared property.
- AI-PROVIDER-009: On localhost during development, OpenAI routes use `OPENAI_API_KEY` when configured, treating it as the inputted API key.
- AI-PROVIDER-010: OpenAI route failures return concise actionable messages and never expose raw provider error details.
- AI-PROVIDER-011: `VOICE_ROUTING_PROVIDER` selects OpenAI or Jev only for dictated command routing; regular AI chat continues through OpenAI.
- AI-PROVIDER-012: Jev dispatches only supported voice actions when both command intent and action confidence are at least 0.85; uncertain, mixed, or unsupported requests fall back to OpenAI.
- AI-PROVIDER-013: Missing or rejected Jev credentials show a clear server configuration error; transient Jev failures fall back to OpenAI.
- AI-CHAT-001: The right-side AI coach is closed by default on desktop and mobile.
- AI-CHAT-074: The open AI coach exposes `aria-busy="false"` only after browser chat storage has hydrated.
- AI-CHAT-002: Desktop users can expand and collapse the chat panel.
- AI-CHAT-003: Mobile chat uses the full available screen above the global bottom keyboard.
- AI-CHAT-004: One conversation continues until the user starts a new chat.
- AI-CHAT-005: Conversations persist in browser storage after reload.
- AI-CHAT-006: The chat displays assistant text, tool activity, search citations, loading, errors, and cancellation.
- AI-CHAT-007: The user can submit text and can request transcription through a microphone control.
- AI-CHAT-159: The composer places image attachment on the left and dictation and send controls on the right inside the same rounded input surface, with one shared background across the text area and controls while focused or unfocused.
- AI-CHAT-160: The inactive dictation control shows a neutral crossed microphone; active capture shows an amber microphone outline and translucent fill proportional to raw microphone input level. Silence leaves the control active without fill, and stopping capture clears the fill.
- AI-CHAT-161: While an AI request is pending, the chat shows its thinking indicator; the composer never shows captions beside the microphone.
- AI-CHAT-162: The microphone locally distinguishes listening below threshold, a brief above-threshold speech candidate, an active recording segment, and pending transcription; each state has an accessible label.
- AI-CHAT-116: The composer accepts PNG, JPEG, WebP, and GIF images through upload and clipboard paste, including image-only and mixed text-and-image messages.
- AI-CHAT-117: The composer accepts up to four images per message, rejects unsupported or oversized images individually, and preserves valid images and draft text.
- AI-CHAT-078: Selected images remain in the composer until submission and expose individual previews and removal controls.
- AI-CHAT-079: User messages display constrained image thumbnails above their text, with accessible alternative text and preview behavior.
- AI-CHAT-080: Inline editing starts with the original text and images and permits adding, removing, and replacing images before resubmission.
- AI-CHAT-081: Chat image attachments persist in browser-local IndexedDB while chat messages persist only attachment metadata in browser storage.
- AI-CHAT-082: AI requests send attached image data through the existing server-side route, including image inputs in tool follow-ups and title generation.
- AI-CHAT-083: Image-only first messages receive generated chat names when naming succeeds and retain the temporary name when naming fails.
- AI-CHAT-084: When image processing is unavailable or fails, the chat preserves the draft and attachments and shows a retryable request error.
- AI-CHAT-085: The coach treats image-based chord reading as vision input, identifies uncertainty, and asks for confirmation before creating materially different song content.
- AI-CHAT-086: When the user asks to create a song from an attached chord image, the coach creates the song and shows a creation confirmation.
- AI-CHAT-087: When an image request produces no usable answer, the coach explains that the image could not be processed and suggests a clearer image or more specific request.
- AI-CHAT-088: Image-based song creation preserves visible chord spelling and distinct section changes, without lyrics unless explicitly requested.
- AI-VOICE-001: Microphone transcription works without browser speech recognition, using microphone recording and the configured OpenAI key through a server route.
- AI-VOICE-002: Clicking the microphone starts or stops continuous recording; routed transcripts never enter the composer draft.
- AI-VOICE-003: Stopping, closing the coach, switching chats, or unmounting releases the microphone and prevents stale transcripts entering another chat.
- AI-VOICE-004: Permission, recording, and transcription failures preserve the draft and show actionable errors; the microphone remains retryable.
- AI-VOICE-005: The microphone indicates listening without routine status text; speech clips split at 15 seconds while continuous listening remains active.
- AI-VOICE-006: The server rejects missing credentials, empty recordings, unsupported audio types, and recordings exceeding 25 MB.
- AI-VOICE-007: Audio and credentials are forwarded only for transcription; credentials are never persisted, and audio or transcripts are archived only when local development capture is enabled.
- AI-VOICE-008: Local development Diagnostics provides an off-by-default, browser-local voice clip capture toggle that retains its choice after reload; production never captures clips.
- AI-VOICE-009: When local capture is enabled, every submitted speech clip is archived with its transcription result, including an empty transcript on failure; capture failures never block dictation, and archives are limited to 30 days and 100 MB.
- AI-VOICE-010: The speech route rejects malformed request objects and non-string text or API keys before provider access.
- AI-VOICE-010: When AI Voice is enabled, textual assistant replies are spoken for both text chat and continuous dictation; action-only turns with no reply text produce no speech.
- AI-VOICE-011: When AI Voice is enabled, action-only turns speak their outcome, and actions requiring confirmation speak the prompt and final outcome.
- AI-VOICE-012: The voice-clip capture preference is checked when each clip finishes, so changes apply during an active listening session. [manual]
- AI-TRANSCRIBE-001: The microphone control uses OpenAI browser transcription by default; an explicit saved preference can select browser speech recognition.
- AI-TRANSCRIBE-002: When OpenAI transcription is enabled, the microphone control continuously listens and routes each detected speech segment without inserting it into the composer.
- AI-TRANSCRIBE-003: OpenAI transcription sends recorded audio through a server-side route using the configured OpenAI API key.
- AI-TRANSCRIBE-004: If OpenAI transcription is unavailable or fails, the user sees a non-blocking error and the existing browser dictation remains available.
- AI-TRANSCRIBE-005: OpenAI continuous dictation uploads locally encoded mono PCM WAV clips.
- AI-TRANSCRIBE-006: OpenAI transcription uses local voice activity detection to upload speech segments while listening remains enabled.
- AI-TRANSCRIBE-007: Local voice activity detection can capture persistent speech while MIDI notes are held, so users can talk while playing.
- AI-TRANSCRIBE-008: The dictation control toggles continuous listening on and off.
- AI-TRANSCRIBE-040: Stopping browser speech recognition prevents a queued automatic restart from reopening the microphone.
- AI-TRANSCRIBE-009: Settings provides an opt-in dictated-text auto-send toggle, off by default; preserved dictation enters the composer and, when enabled, sends after 1.2 seconds of speech silence unless manually edited.
- AI-TRANSCRIBE-010: While continuous dictation is active, finalized speech is routed for app commands or replies and never enters the composer draft.
- AI-TRANSCRIBE-022: Every finalized continuous voice transcript is saved as a user chat message, including app commands; Jev-classified noise stays out of later AI context.
- AI-TRANSCRIBE-023: Voice transcripts that produce an assistant reply or invoke an app command are visible in normal chat; noise and no-response transcripts appear greyed out only when the local development visibility setting is enabled.
- AI-TRANSCRIBE-027: Voice app commands appear as user messages in chat, followed by their assistant reply, action result, failure, or cancellation outcome. HTTP failures show the actionable server message.
- AI-TRANSCRIBE-024: Transcription requests use the browser's preferred language as an ISO-639-1 hint when available and omit unsupported language tags.
- AI-TRANSCRIBE-026: Ordinary-level microphone activity must persist for 200 ms before starting a recording; clear high-level speech starts immediately.
- AI-TRANSCRIBE-028: Local transcription failure traces include clip duration and the safe server error reason; standard telemetry omits response details, transcripts, and audio payloads.
- AI-TRANSCRIBE-029: Successfully transcribed speech that receives an assistant reply or app action is shown as a user chat message; discarded noise and no-response speech remain hidden.
- AI-TRANSCRIBE-030: Continuous dictation buffers audio locally, creates clips only after speech crosses the activity threshold, includes 150 ms before speech onset and after the final speech frame, and trims other leading and trailing silence.
- AI-TRANSCRIBE-031: A clip ends after 1.2 seconds below the speech threshold; shorter pauses remain inside the clip, and clips split at 15 seconds without stopping microphone listening.
- AI-TRANSCRIBE-011: While dictation is active, voice commands can operate the current modal or popup using its available buttons and inputs, including choosing, entering text, confirming, cancelling, or dismissing.
- AI-TRANSCRIBE-012: Each voice-routing decision records latency and whether it became an app action, chat reply, no response, failure, or noise discard; standard telemetry omits dictated text while localhost request traces retain it.
- AI-TRANSCRIBE-013: Voice routing can use the server-configured OpenAI or Jev implementation; Jev receives only the latest utterance and state required for supported action selection.
- AI-TRANSCRIBE-014: Jev silently discards speech only when transcript meaning strongly indicates unrelated background conversation; ordinary speech and uncertain cases fall back to OpenAI, with transcripts retained in localhost request traces.
- AI-TRANSCRIBE-015: Local development traces correlate dictated text, routing latency and outcome, selected app command, and command success; standard telemetry excludes dictated text and command arguments.
- AI-TRANSCRIBE-016: Voice-routed visual-only AI responses appear as assistant chat messages, and response telemetry counts visuals and preserved dictation as output.
- AI-TRANSCRIBE-017: Transcription failure logs include provider, failure stage, and HTTP status when available, without audio or raw provider messages.
- AI-TRANSCRIBE-019: Local voice activity detection rejects quiet-room audio and detects normal speech and short phrases in the checked-in recording fixtures.
- AI-TRANSCRIBE-020: Speech that starts immediately after listening begins is captured instead of learned as background noise.
- AI-TRANSCRIBE-021: Mixed dictated requests can run an app action and produce a requested reply while retaining the full utterance in hidden voice history.
- AI-CHAT-151: Voice transcripts use current chat state and wait for any active chat request before routing.
- AI-CHAT-152: Completed chat and discarded-noise requests do not leave progress status visible.
- AI-CHAT-153: Failed text-chat actions display the action's specific failure reason.
- AI-PROVIDER-014: Jev fallback reports missing capability only when OpenAI also identifies an unsupported capability.
- AI-CHAT-139: While dictation is active, voice commands can open or close chat, scroll to the bottom, and navigate to the first AI example shown in the conversation.
- AI-CHAT-140: When chat is minimized during continuous dictation, the floating chat button shows a microphone icon beside the chat icon.
- AI-CHAT-141: Voice routing includes every visible AI practice example in the active chat as a selectable choice and scrolls to the selected example.
- AI-CHAT-142: In text chat, explicit requests for supported app actions execute; the request remains in history, and existing confirmation rules still apply to consequential changes.
- AI-CHAT-143: Text chat can open or close chat, scroll to the bottom, navigate to a shown AI example, and operate the active dialog through its accessible controls.
- AI-CHAT-144: Clear mixed requests perform the requested action and answer the question in one turn; ambiguous targets are clarified before acting.
- AI-CHAT-145: Unsupported or blocked requested actions are reported as capability gaps and explained without claiming success.
- AI-CHAT-008: The coach parses streamed server-sent events across chunk boundaries and line-ending variants.
- AI-CHAT-009: A successful response with no assistant text never leaves an unexplained loading placeholder.
- AI-CHAT-024: Assistant text embedded in a completed Responses API event is rendered when no text delta was streamed.
- AI-CHAT-075: A response containing a playable chord visual does not show an empty-response notice when it has no assistant text.
- AI-CHAT-010: A provider failure embedded in an HTTP 200 stream is shown as a request failure, not as an empty assistant response.
- AI-CHAT-011: An OpenAI quota failure is shown with a friendly explanation and directs the user to replace the key or resolve billing in Settings.
- AI-CHAT-014: Context follow-up failures record HTTP status and safe provider error metadata without recording secrets, prompts, transcripts, or raw provider messages.
- AI-CHAT-012: Assistant responses render streaming-safe Markdown with readable headings, lists, links, and inline emphasis.
- AI-CHAT-013: The composer is a multi-line auto-growing text area; Enter sends, while Shift+Enter inserts a newline.
- AI-CHAT-015: Each user message exposes an edit control near its lower-right edge.
- AI-CHAT-061: User messages are right-aligned, shrink to their text or attachment content, and remain constrained by the chat pane.
- AI-CHAT-016: The message edit control is available on desktop hover and mobile focus or tap.
- AI-CHAT-017: Editing a user message replaces its bubble content with an inline editor; the bottom composer is not used for that edit.
- AI-CHAT-018: Submitting an edited message removes that message and every later message in the same chat, including later tool inputs and outputs.
- AI-CHAT-019: A non-empty edited user message becomes the newest user message and continues the same chat.
- AI-CHAT-020: Pressing Escape cancels an ongoing edit and leaves the conversation unchanged.
- AI-CHAT-021: The chat header has an X control in the top-left corner that closes the chat pane.
- AI-CHAT-022: The current chat name is visible in the middle of the header.
- AI-CHAT-023: The chat name includes an icon that signals the header opens the chat switcher.
- AI-CHAT-024: Opening the chat switcher displays the current chat and previous chats.
- AI-CHAT-025: Selecting a previous chat loads its complete persisted conversation.
- AI-CHAT-026: Starting a new chat creates an empty conversation without deleting existing chats.
- AI-CHAT-027: The previous-chat list becomes vertically scrollable when it exceeds available space.
- AI-CHAT-028: Each previous chat exposes a bin control on hover, focus, or tap.
- AI-CHAT-029: Deleting a previous chat requires explicit confirmation.
- AI-CHAT-030: Cancelling chat deletion preserves that chat and its messages.
- AI-CHAT-031: Confirmed chat deletion removes the chat from browser storage and the switcher.
- AI-CHAT-032: Deleting the active chat opens a new empty chat.
- AI-CHAT-033: The first user message triggers AI-generated naming for the chat.
- AI-CHAT-034: The generated name is short, human-readable, and summarizes the conversation.
- AI-CHAT-035: The generated name replaces the temporary chat name and persists with the conversation.
- AI-CHAT-036: If chat naming fails, the temporary chat name remains available.
- AI-CHAT-037: Chat naming excludes API keys, prompts, and private settings.
- AI-CHAT-038: Desktop users can resize the chat pane horizontally.
- AI-CHAT-112: The AI chat pane width persists across page reloads.
- AI-CHAT-039: The chat pane can expand until its left edge reaches the current left navigation edge, independent of the menu width.
- AI-CHAT-040: The chat pane cannot overlap or obscure the left navigation menu.
- AI-CHAT-041: The chat pane maintains a usable minimum width and prevents content overflow.
- AI-CHAT-042: Mobile chat remains full-screen and does not expose desktop resizing.
- AI-CHAT-043: The selected chat pane width persists after reload.
- AI-CHAT-044: When the chat is closed, a floating AI coach button appears above the app content.
- AI-CHAT-045: Activating the floating AI coach button opens the chat pane.
- AI-CHAT-046: The floating AI coach button has an accessible label and does not obscure essential controls.
- AI-CHAT-147: The desktop chat pane stays within the viewport after restoring its saved width or resizing the viewport.
- AI-CHAT-148: The composer remains editable during AI requests; an empty composer offers Stop, while submitted text is queued without cancelling the active request.
- AI-CHAT-171: While dictation is active, exact spoken commands can stop the current AI request or submit the current composer draft.
- AI-CHAT-149: Cancelling a text request restores its text to the draft, while continuous dictation remains active and its transcript stays in chat history.
- AI-CHAT-150: Speech transcribed during another request waits, then routes as a voice turn without entering the draft.
- AI-CHAT-163: Actionable failures remain visible; routine progress and voice-routing status are not shown as chat text.
- AI-CHAT-164: While a voice-controllable dialog is open, its controls remain accessible to voice commands and actionable failures remain visible.
- AI-CHAT-165: Failed text actions explain the failure and preserve the request in the draft; failed voice actions and their outcomes remain visible in chat history.
- AI-CHAT-154: Text and voice commands can scroll the chat to its top or bottom, by one page up or down, or to a visible AI example.
- AI-TRANSCRIBE-018: Other transcription failures show one friendly retry prompt; actionable microphone and provider failures show safe recovery guidance.
- AI-CHAT-155: Continuous dictation does not show a redundant listening banner inside the open chat.
- AI-CHAT-157: The chat follows new messages while the reader is near the bottom and preserves their position when they scroll up.
- AI-CHAT-158: Yellow progress and dictation status text is not shown in the AI chat or voice dialog; actionable errors remain visible.
- AI-CHAT-166: Voice navigation to chat content and voice action confirmations open a minimized chat before presenting the requested target or dialog.
- AI-TRANSCRIBE-032: Unanswered ordinary speech enters the composer; mixed-phrase remainders are queued as chat turns, answered speech is not resubmitted, and failed app actions restore the full utterance once.
- AI-TRANSCRIBE-033: Queued voice turns wait until active requests and action confirmations finish.
- AI-TRANSCRIBE-034: Concurrent transcription results are routed in the order their clips were captured.
- AI-TRANSCRIBE-035: A silent continuation after a 15-second speech clip is cleared without hanging or accumulating silence.
- AI-TRANSCRIBE-036: Resetting the active chat cancels its queued voice turns and releases queue waiters.
- AI-TRANSCRIBE-037: System One represents ARIA options as activatable controls in voice-dialog choices.
- AI-TRANSCRIBE-038: Transcription failures open a minimized coach and show actionable recovery guidance. [manual]
- AI-TRANSCRIBE-039: Transcription clips are bound to the chat generation active when upload began; late results cannot enter a newly selected chat.
- AI-TRANSCRIBE-040: An opt-in headless Chromium voice test feeds a labeled PCM WAV fixture through microphone capture and verifies continuous segmentation, ordered routing actions, and silence rejection.
- AI-TRANSCRIBE-041: Voice diagnostics link capture states, clips, uploads, routing requests, and actions through session, clip, and request identifiers.
- AI-TRANSCRIBE-042: Every opt-in browser scenario saves a sanitized timeline, stage timings, outcome report, masked screenshot, and correlated failure trace when needed.
- AI-TRANSCRIBE-043: Browser test artifacts retain fixture-derived uploaded WAVs without multipart credentials; bounded, Git-ignored reports exclude transcript text and sensitive dialog arguments.
- AI-TRANSCRIBE-044: A shared audio manifest labels sample format, expected boundaries, clip counts, reference transcript availability, and composed-audio limitations.
- AI-TRANSCRIBE-045: Offline scenarios cover silence, short speech, repeated commands, pauses, long speech, gaming, and laughter through the actual detector and segmenter.
- AI-TRANSCRIBE-046: Browser scenarios cover queued turns, reordered transcription, pending confirmations, chat changes, transcription failures, long clips, silence, and capture cleanup.
- AI-TRANSCRIBE-047: Missing authentic recordings remain explicitly pending with complete scenario expectations; composed substitutes never certify transcription accuracy or hardware behavior.
- AI-TRANSCRIBE-048: Private recording fixtures load from ignored local artifacts; clean checkouts report missing audio, while explicitly supplied and reviewed transcript labels may be tracked.
- AI-TRANSCRIBE-049: Uploaded audio evidence preserves the validated transcription language hint; empty fixture transcripts follow the existing HTTP 422 response without inventing app actions.
- AI-TRANSCRIBE-050: Continuous dictation silently ignores HTTP 422 clips with no detected speech without interrupting listening or opening chat.
- AI-TRANSCRIBE-052: A voice-routing reply consumes its dictated phrase once; a distinct preserved remainder enters the queued chat flow, while full unanswered speech retains the composer behavior.
- AI-CHAT-167: Continuous voice turns append independently and preserve any in-progress message edit and its attachments.
- AI-CHAT-168: A completed voice transcript appears immediately as a user message, but remains outside AI context until its turn starts.
- AI-CHAT-169: The active voice message appears before the AI thinking indicator; queued messages display “Queued” in conversation order.
- AI-CHAT-170: Users can remove queued voice messages with an accessible button or by saying “cancel the latest queued message”; removed turns never reach AI.
- AI-CHAT-172: Dictation shows a user message with a spinner during speech capture and transcription; the same message shows its transcript when transcription finishes.
- AI-CHAT-173: Queued typed turns wait until active dictation ends, preserving dictation-first turn order.
- AI-CHAT-174: Failed queued typed turns remain in chat and preserve newer composer text and attachments; switching chats releases queued attachments.
- AI-CHAT-175: Queued voice turns resume when a request ends even if continuous listening remains active.
- AI-CHAT-176: Image-only drafts can be submitted and queued while the AI handles another request.
- AI-CHAT-177: Draining queued text preserves the retry target and attachment cleanup state of a failed earlier turn.
- AI-CHAT-178: User message text uses the app foreground color while preserving its existing background; assistant messages and thinking indicators have no individual box or background.
- AI-CHAT-179: Inline AI pianos and sequence examples have no individual card background or border.
- AI-CHAT-181: The AI chat composer has no divider line above its text box.
- AI-CHAT-182: Inline AI piano playback controls sit beside exercise names and appear on hover or keyboard focus. Controls remain visible and tappable on devices without hover.
- AI-CHAT-047: The floating AI coach button is available on initial page load and opens the coach when activated.
- AI-CHAT-051: While the user has scrolled away from the bottom, streamed assistant content does not force the chat back to the changing bottom edge.
- AI-CHAT-052: The chat resumes following new streamed content only after the user returns to the bottom.
- AI-CHAT-067: An edited user message can be submitted empty.
- AI-CHAT-068: Submitting an empty edit does not send an AI request.
- AI-CHAT-069: An empty edit removes the edited message and later history, leaving the previous assistant answer visible.
- AI-CHAT-070: Emptying the first user message leaves an empty conversation.
- AI-CHAT-071: Saving an empty edit persists the rewind atomically.
- AI-CHAT-072: Cancelling an empty edit leaves the complete conversation unchanged.
- AI-CHAT-073: Rewinding a conversation preserves its identifier and all earlier messages.
- AI-CHAT-074: A new chat starts title generation immediately after its first user message, without waiting for the assistant response; the result updates only that chat and does not overwrite a user rename.
- AI-CONTEXT-001: Every request includes the current app view and relevant selected song state.
- AI-CONTEXT-002: Guided-practice context includes the current target, progress, and persisted results.
- AI-CONTEXT-003: Unrelated songs and private settings are excluded from requests.
- AI-CONTEXT-004: The initial AI request contains only a compact app pulse, not full songs, settings, or practice history.
- AI-CONTEXT-005: The AI can request safe app context through read capabilities, including songs, groups, settings, practice results, and timing.
- AI-CONTEXT-006: Read capability results include only the requested scope and never include secrets or private settings.
- AI-COACH-001: The AI can coach chords, song arrangement, and guided practice.
- AI-COACH-002: The AI can perform every non-destructive action available to the user.
- AI-COACH-008: AI mutations return structured success or failure results and never report an unconfirmed mutation as complete.
- AI-COACH-009: The AI can read and change every user-facing safe setting except secret credentials.
- AI-COACH-010: The AI can select or refresh MIDI devices without accessing credentials.
- AI-COACH-011: The AI can add or replace the full lyrics text for an existing song section.
- AI-COACH-012: AI-created and AI-added sections preserve supplied lyrics text.
- AI-COACH-013: Replacing section lyrics through AI clears chord placements that may no longer match the new text.
- AI-COACH-014: The AI can create canonical timed note events with pitch, beat start, duration, hand assignment, and optional velocity.
- AI-COACH-015: The AI can create chord-based song content that the app expands into canonical timed note events.
- AI-COACH-017: The AI does not use positional chord indexes for hand assignment or note grouping.
- AI-COACH-018: AI-created note events preserve every supplied pitch, timing, duration, hand assignment, and optional velocity.
- AI-COACH-019: AI-created chord labels may be authored or derived, and their provenance remains distinguishable.
- AI-COACH-020: AI-created content is normalized and validated before saving or playback.
- AI-COACH-021: Invalid AI content returns structured errors naming the failing field or path and a concise correction hint.
- AI-COACH-022: After invalid content, the AI receives the validation result and may retry without losing the original request.
- AI-COACH-016: The AI can add every chord expression supported by Add chord, including scientific single tones and power chords.
- AI-CONTEXT-007: Safe settings reads include current MIDI availability, permission, and connected-device status without secrets.
- AI-CONTEXT-008: Tool follow-ups continue from browser-local function-call items and outputs without relying on a stored OpenAI response ID.
- AI-CONTEXT-009: Tool follow-ups retain the coach instructions, compact app pulse, and current chat messages before local function-call items and outputs.
- AI-CONTEXT-010: The AI coach continues safe local tool follow-ups until the provider returns text, while logging each follow-up round and its returned call count.
- AI-CONTEXT-011: Stateless tool follow-ups explicitly identify replayed local calls as already executed, so the model can continue with text or a genuinely new tool request.
- AI-EVAL-001: Every opt-in live AI model eval calls the app's OpenAI provider directly and never launches or inspects a browser or GUI; inline keyboard sequences are scored with an independent LLM judge.
- AI-EVAL-002: The live memory eval checks real remember/recall tool calls, simulated local-memory outputs, and a contextual text follow-up.
- AI-EVAL-003: The live song-source eval checks that a create-song call preserves exact chord progressions from a supplied source snapshot, without browser or external page access.
- AI-EVAL-004: The opt-in live model eval checks an explicit slow-tempo request with timing rules and an LLM judge.
- AI-EVAL-005: The opt-in live model eval checks a qualitative slow-and-flowing request with timing rules and an LLM judge.
- AI-EVAL-006: The opt-in live model eval checks an even, detached exercise with timing rules and an LLM judge.
- AI-EVAL-007: The evaluation rejects incomplete, malformed, or out-of-range LLM judge results.
- AI-EVAL-008: The live song-sequence eval supplies the song read result before checking that the model adds the exact requested note sequence.
- AI-EVAL-009: The live voice-routing eval reports Jev command-intent and action confidence for each case, including fallback cases.
- AI-EVAL-010: The opt-in Sand eval checks group lookup, placement, and compact verse and chorus progressions for the original Swedish request.
- AI-EVAL-011: The Sand eval rejects repeated sections, chord sequences, playback repeats, and arrangements exceeding 64 chord events.
- AI-COACH-023: For a song request containing a source URL, the AI treats that exact page as authoritative, preserves its key and chord spelling without transposition, and verifies the saved sections before claiming success.
- AI-COACH-024: If the exact source URL and a directly identified result are inaccessible, the AI does not create or modify the song. It explains the access failure and asks whether to proceed with an explicitly unverified approximation.
- AI-COACH-025: When the AI creates chord-based song content, it may provide visual chordRowBreaks after source lines, lyric lines, or short phrases without changing canonical musical timing.
- AI-COACH-003: Non-destructive actions apply immediately through the app’s existing commands.
- AI-COACH-004: The AI receives an accurate summary of the app’s user-facing capabilities and steers relevant requests toward those capabilities.
- AI-COACH-005: The AI explains when it can navigate, inspect, create, edit, play, search, or coach through the app, and never promises unsupported app behavior.
- AI-COACH-026: Informational questions do not trigger app mutations; the AI answers first and may offer to perform the action afterward.
- AI-COACH-027: The AI performs a proposed non-destructive mutation only after the user explicitly confirms or requests it.
- AI-COACH-028: The AI responds in the language used by the user's latest prompt unless the user explicitly requests another language.
- AI-COACH-029: AI follow-up confirmations match the latest text prompt's language and honor explicit language requests, regardless of image text or song metadata.
- AI-SAFETY-001: Destructive actions require explicit confirmation.
- AI-SAFETY-002: Destructive actions include deleting songs, sections, chords, groups, and saved practice results.
- AI-GUIDE-001: Guided practice persists session results, including target, played notes, match status, timing, and completion.
- AI-GUIDE-002: Persisted results remain available after reload and navigation.
- AI-GUIDE-003: Guided practice records timing evidence from live MIDI or microphone input and makes it available to the AI.
- AI-GUIDE-004: The AI timing evaluation reports numeric timing metrics and concise qualitative coaching when timing evidence exists.
- AI-CHAT-053: The AI can include non-editable chord and sequence visuals in chat, with the same keyboard and playback behavior as Chord Explorer.
- AI-CHAT-054: Chord and sequence visuals expose replay controls, preserve sequence timing, and do not expose editing controls.
- AI-CHAT-106: Sequence visual keyboards highlight only notes sounding at the current playback time.
- AI-CHAT-107: Sequence visual keyboards preserve fixed key dimensions and recenter the viewport around active notes.
- AI-CHAT-108: Sequence visual playback uses one timing source for audio and keyboard highlights.
- AI-CHAT-109: Sequence visual validation rejects empty, out-of-range, negative-time, and non-positive-duration notes.
- AI-CHAT-110: AI sequence visuals normalize compact beat-based timings to playable millisecond timings.
- AI-CHAT-137: AI sequence visuals accept an optional BPM and convert compact beat timings using that tempo.
- AI-CHAT-111: AI visual playback highlights only its inline keyboard, never the global keyboard.
- AI-CHAT-113: Inline visual keyboards preview-highlight every note that will be played, while currently sounding notes receive the full active highlight.
- AI-CHAT-114: Inline visual keyboards omit raw note and timing chips and ready status, showing a useful explanation instead.
- AI-CHAT-115: The coach responds in friendly text before showing inline visuals, and every inline visual includes what it plays and why it is useful.
- AI-CHAT-116: Inline keyboard recentering follows notes only when they leave the viewport's central deadband, with throttled smooth movement.
- AI-CHAT-117: Pausing inline playback stops both its audio and active keyboard highlights until playback resumes.
- AI-CHAT-118: Releasing computer or MIDI keyboard notes removes their active highlights from the global keyboard.
- AI-CHAT-119: Inline play explanations use regular readable text contrast.
- AI-CHAT-120: Inline keyboards omit the non-functional speaker icon.
- AI-CHAT-121: Pausing inline playback keeps the currently sounding keys fully highlighted.
- AI-CHAT-122: Preview-highlighted keys keep their regular borders and change only their fill.
- AI-CHAT-123: Inline keyboard cameras center on preview notes when created, before playback begins.
- AI-CHAT-137: When a user asks to see, hear, or learn how to play a musical example, the coach includes the matching inline chord or sequence keyboard and pairs each brief explanation with its visual instead of batching explanations and visuals separately.
- AI-CHAT-138: Chat preserves the provider's order of assistant text and playable visuals, rendering each short explanation before its matching inline keyboard.
- AI-CHAT-128: Inline preview-highlighted notes use the existing neutral gray played-note styling.
- AI-CHAT-129: Sequence recognition preserves ordered progress when the player releases each note before pressing the next.
- AI-CHAT-130: Practice feedback renders on the inline visual that produced it, even when multiple visuals are present.
- AI-CHAT-131: Successful practice feedback clears after a short celebration and can appear again on a later attempt.
- AI-CHAT-132: Near misses use a playful local reaction and concise correction hint without flashing the whole keyboard red.
- AI-CHAT-133: Storybook showcases inline chord success, sequence near-miss, multiple-exercise feedback, active user highlights, and failed-attempt clearing.
- AI-CHAT-134: Inline chord cards show their keyboard, explanation, controls, and feedback without the full chord-theory panel.
- AI-CHAT-135: Inline practice keys fully highlight valid user notes, clear on a failed attempt, and retain neutral previews.
- AI-CHAT-136: Storybook includes a realistic AI exercise conversation with the initiating request, inline feedback, and later user follow-up messages.
- AI-CHAT-124: The coach recognizes an exact live chord match against a recently shown inline chord.
- AI-CHAT-125: The coach recognizes ordered progress through a recently shown inline sequence with timing tolerance.
- AI-CHAT-126: Inline practice feedback celebrates exact matches, encourages partial progress, and avoids repeated reactions during one attempt.
- AI-CHAT-127: The next AI request includes a compact summary of the latest inline practice result.
- AI-CHAT-055: Clicking the current chat name opens an inline editor with its full name selected.
- AI-CHAT-056: Typing a non-empty chat name and confirming replaces the current name and persists it.
- AI-CHAT-057: Clicking the chat-list arrow opens previous chats, where each chat exposes a bin on hover.
- AI-CHAT-058: While an AI response is pending, the assistant thinking dots remain visible, shimmer continuously, and float up and down in sequence.
- AI-CHAT-059: Completed AI responses never leave an empty assistant bubble between the user message and the response.
- AI-CHAT-060: Successful AI song creation uses a concise, natural confirmation sentence.
- AI-CHAT-061: User messages align to the right side of the AI chat while assistant messages align to the left.
- AI-CHAT-076: Successful post-action messages are warm, concise, and omit internal identifiers and mechanical action summaries.
- AI-CHAT-077: Generated post-action confirmations use the language of the latest user prompt and readable labels for preferences.
- AI-VOICE-001: Settings provides an AI voice toggle that is off by default and persists after reload.
- AI-VOICE-002: When AI voice is enabled, streamed assistant responses begin speaking at completed sentence boundaries.
- AI-VOICE-003: Enabled AI voice uses the OpenAI speech API through a server-side application route when an API key is available.
- AI-VOICE-004: When OpenAI speech is unavailable, browser speech synthesis provides the voice fallback when supported.
- AI-VOICE-005: Disabling AI voice cancels queued or active speech without changing chat messages.
- AI-VOICE-006: Speech failures show a non-blocking error and do not block the chat response.
- AI-VOICE-008: OpenAI-generated coach speech uses double normal playback speed by default.
- AI-REALTIME-001: Settings provides an OpenAI real-time voice toggle that is off by default and persists after reload.
- AI-REALTIME-002: When real-time voice is enabled, the AI coach exposes a separate control to start and stop a live voice conversation.
- AI-REALTIME-003: Starting real-time voice requests a server-side WebRTC session using the configured OpenAI API key, and browser audio never receives the API key.
- AI-REALTIME-004: OpenAI real-time voice uses server turn detection for interruptible speech-to-speech conversation.
- AI-REALTIME-005: Stopping real-time voice closes the microphone, remote audio, and WebRTC session without changing text chat messages.
- AI-REALTIME-006: Real-time voice failures show a non-blocking error and leave existing text, dictation, and speech modes available.
- AI-REALTIME-007: If microphone setup or the real-time session handshake stalls, the coach shows a retryable error and releases pending media resources.
- AI-REALTIME-008: The real-time route rejects malformed request objects and non-string session descriptions or API keys before provider access.
- AI-SEARCH-001: The AI can search the internet for song information during song-related requests.
- AI-SEARCH-002: Search citations appear inside the chat.
- AI-SPOTIFY-001: [PENDING, manual] When B.B. creates a song, it searches for a matching Spotify track when title and artist are present and saves a clear match. The current PR documents the provider behavior but does not add end-to-end matching-flow coverage.
- AI-SPOTIFY-002: [PENDING, manual] When B.B. is asked to find an existing song's Spotify track, it may save a clear match through a non-destructive song action. The current PR documents the provider behavior but does not add end-to-end matching-flow coverage.
- AI-SPOTIFY-003: [PENDING, manual] When Spotify search returns multiple plausible matches, B.B. presents the results and asks the user to choose before saving one. The current PR documents the provider behavior but does not add end-to-end matching-flow coverage.
- SONG-SPOTIFY-006: A linked song offers a best-effort Spotify app launch through its track URI and a separate web-player fallback through its canonical HTTPS URL.
- SONG-SPOTIFY-007: The Spotify app action uses `spotify:track:<id>`, while the web-player action uses `https://open.spotify.com/track/<id>`.
- AI-CHAT-048: An inline message editor wraps the user's text without reserving unrelated empty space below it.
- AI-CHAT-049: Escape cancels an inline edit and restores the original user message bubble.
- AI-CHAT-050: A valid AI creation action does not display the empty-response notice.
- AI-COACH-006: Creating a song through the AI creates complete metadata and every requested section and canonical musical event.
- AI-COACH-023: The AI chooses chord input for simple harmonic requests and note-event input for melodies, rhythms, and exact arrangements.
- AI-COACH-007: AI song creation defaults to a compact arrangement, with each named section played once and distinct chord changes preserved.
- AI-COACH-030: Compact arrangements retain separately named sections with identical progressions and omit repeated progressions within sections.
- AI-COACH-036: Repeated numbered appearances of the same section and progression are saved once in a compact arrangement.
- AI-COACH-031: Explicit requests for full arrangements or exact transcriptions override the compact default.
- AI-COACH-032: Compact source-based songs preserve the source key, chord spelling, section names, and distinct changes.
- AI-COACH-033: AI song creation in a named group resolves one matching group before creation and saves the song in it.
- AI-COACH-034: Missing or ambiguous requested groups require clarification before creating a song.
- AI-COACH-035: A placement failure is reported accurately without creating a duplicate song.
- AI-PERSIST-001: Anonymous chat history persists only in browser storage.
- AI-PERSIST-002: Authenticated chat history persists in account-backed storage and recovers across authenticated sessions and devices.
- AI-PERSIST-003: Each conversation has a stable identifier, name, creation time, and update time.
- AI-PERSIST-004: Each persisted message has a stable identifier and belongs to exactly one conversation.
- AI-PERSIST-005: Persisted messages retain their complete message object, including tool inputs and outputs.
- AI-PERSIST-006: Streaming updates patch the pending message instead of creating duplicate messages.
- AI-PERSIST-007: Replaying a message write with the same message identifier does not create another message.
- AI-PERSIST-008: New messages append in conversation order.
- AI-PERSIST-009: Reloading a conversation restores its complete persisted message history.
- AI-PERSIST-010: Chat history does not expire automatically.
- AI-PERSIST-011: Persisted message values round-trip without losing supported SDK-shaped values.
- AI-PERSIST-012: Chat persistence never stores API keys or authorization values.
- AI-MEMORY-001: Anonymous AI memories are stored only in browser-local storage.
- AI-MEMORY-002: Memories cover user preferences, piano abilities, and musical goals.
- AI-MEMORY-003: Memories persist after reload and remain available across chats.
- AI-MEMORY-004: The AI automatically identifies durable preferences, abilities, goals, and corrections worth remembering.
- AI-MEMORY-005: AI memory does not store secrets, API keys, credentials, raw transcripts, or complete chat messages as memories.
- AI-MEMORY-006: New memories are deduplicated against existing memories.
- AI-MEMORY-007: Updated user information replaces outdated memories instead of creating contradictions.
- AI-MEMORY-008: The AI can automatically request relevant memories when they would improve its response.
- AI-MEMORY-009: Memory retrieval returns only records relevant to the current request.
- AI-MEMORY-010: The AI does not retrieve all memories for every request by default.
- AI-MEMORY-011: Retrieved memories are sent only to the configured OpenAI request.
- AI-MEMORY-012: Anonymous memory writes and reads never send data to a separate application backend.
- AI-MEMORY-022: Authenticated AI memories persist in account-backed storage and recover across authenticated sessions and devices.
- AI-MEMORY-013: Memory failures never block chat, voice, dictation, or app actions.
- AI-MEMORY-014: The AI does not claim to remember information unless the memory write succeeds.
- AI-MEMORY-015: Users can inspect stored memories in Settings.
- AI-MEMORY-016: Users can delete individual memories.
- AI-MEMORY-017: Users can clear all stored memories after explicit confirmation.
- AI-MEMORY-018: Deleting memories updates future AI requests immediately.
- AI-MEMORY-019: Memory storage remains bounded and rejects oversized records.
- AI-MEMORY-020: Stored memory content may appear in local development traces, but remains excluded from standard and remote diagnostics.
- AI-MEMORY-021: Memory function schemas satisfy the strict OpenAI tool contract.

The AI coach change requires focused assertions for panel state, context, persistence, transcription, tool mutations, confirmations, and citations. AI-TRANSCRIBE-032–037, AI-TRANSCRIBE-039, and AI-CHAT-167 have focused assertions in `voice-turn.test.ts`, `voice-clip.test.ts`, `ai-system-one.test.ts`, and `ai-chat-state.test.ts`. AI-TRANSCRIBE-038 and AI-VOICE-012 require manual checks while listening. AI-CHAT-166 minimized-chat confirmation and navigation, plus AI-CHAT-167 attachment preservation during editing, require manual browser checks. AI-CHAT-159 placement and AI-CHAT-161 statuses are manually shown in `ComposerControlPlacement` and `ComposerActing` Storybook stories. AI-CHAT-160 has focused component and RMS mapping assertions. Real microphone level appearance remains a manual hardware check.

## Input focus styling

- UI-INPUT-001: Focused text inputs use the same restrained primary-color active-border treatment as selected chord shards.
- UI-INPUT-002: Focused text inputs do not use the default bright yellow focus border or ring.

## Diagnostics logging

- LOG-001: The app records structured lifecycle, navigation, persistence, media, MIDI, guided-practice, and AI request events through one browser-local logger.
- LOG-002: Every event includes an ISO timestamp, session identifier, namespace, level, event name, and structured context.
- LOG-003: Correlated AI requests include a request identifier and phase-specific events for start, response, stream, completion, and failure.
- LOG-004: Standard and remote diagnostics context excludes API keys, credentials, raw chat text, prompts, transcripts, cookies, and authorization values.
- LOG-005: Logger context records safe diagnostic summaries, such as lengths, counts, statuses, identifiers, and error categories.
- LOG-006: High-frequency input events remain excluded unless verbose diagnostics are explicitly enabled.
- LOG-007: Recent events persist in browser storage with a bounded size and survive reloads when storage is available.
- LOG-008: In local development, structured app events appear in the browser console and are archived automatically as JSON Lines.
- LOG-009: Development log files are retained for at most 30 days and 50 MB under `web/artifacts/guide-logs/`.
- LOG-010: Browser persistence and automatic archive failures never block the user’s app action.
- LOG-011: AI stream diagnostics record safe event-type counts, byte counts, text-delta counts, completion status, and response identifiers when provided.
- LOG-012: AI stream diagnostics distinguish a provider response with no text from a transport or parsing failure.
- LOG-013: AI stream diagnostics record safe provider failure code, type, status, and response identifier when available.
- LOG-014: AI action rejection diagnostics record safe request correlation, action type, validation rule, expected result, and violation details without raw content or tool arguments.
- LOG-015: Local development logs include AI requests, app context, tool arguments and outputs, stored memories, and provider traces, while redacting secret credentials.
- LOG-016: Unexpected handled failures across browser and server operations are reported to Sentry with feature, operation, stage, safe error metadata, and a support reference.
- LOG-017: Sentry failure events include recent app event breadcrumbs with allowlisted context and exclude account identifiers, email, credentials, and user content.
- LOG-018: Expected outcomes such as validation failures and user cancellations do not create Sentry error events.
- LOG-019: User-visible unexpected failures include a reference ID when Sentry provides one.
- LOG-020: Handled and automatically captured failures use normalized feature, operation, stage, and error-type metadata; available stack frames remain visible while unsafe message content and frame variables are removed. Performance transactions do not receive synthetic error metadata.
- LOG-021: Browser and server Sentry events identify preview and production deployments as separate environments, including browser bundles built with production-mode settings.
- LOG-022: Vercel server errors retain source-mapped frames from the deployed Nitro function bundles.
- LOG-023: Browser Sentry envelopes use a same-origin tunnel restricted to the configured project; Sentry rate-limit headers return to the browser.
- LOG-024: Account sync failures retain backend error messages, details, codes, statuses, hints, constraints, and causes; credential-like values, URLs, emails, and UUIDs are redacted.
- LOG-031: Account data save failures preserve both persistence-queue and account-sync context so Sentry records database diagnostics at the responsible operation.
- LOG-032: OAuth callback failures retain a sanitized provider error code and whether a matching attempt marker was recovered, with flow correlation when available; authorization codes, state values, callback URLs, emails, and raw descriptions remain excluded.
- LOG-033: AI chat failures reported to Sentry include safe HTTP status and provider error code/type with phase and request ID, without raw response bodies, prompts, transcripts, or credentials.
- LOG-034: Vercel builds warn when Sentry is configured but source-map upload is skipped because `SENTRY_AUTH_TOKEN` is missing; the token value is never logged.
- LOG-035: Expected account revision conflicts create one correlated Sentry warning with safe writer and revision metadata, not repeated error events.
- LOG-029: Account import-choice diagnostics report per-domain counts without logging user data or credentials.
- LOG-030: Browser Sentry session replays are sampled at 10%, and sessions with errors are sampled at 100%.
- LOG-025: Development log batches are sent in bounded chunks during page shutdown; rejected chunks persist locally for retry on next load.
- LOG-027: Local development logs omit recognized credential fields and redact common bearer, Basic authorization, cookie, JWT, and provider token values in text.
- LOG-028: Raw keyboard diagnostics never include keystrokes entered into password, API-key, token, or credential fields.
- LOG-030: Local traces redact sensitive values in completed dialog-fill argument events, including split streamed tool calls.
- LOG-023: Capability gaps, unsupported actions, blocking tool failures, and meaningful user frustration can be reported to Sentry with fixed categories, stable grouping, and no user content.

The diagnostics change requires focused assertions for redaction, correlation, OAuth callback error codes, AI HTTP/provider status, source-map configuration warnings, persistence, automatic archiving, and AI failure visibility, plus the full verification suite. LOG-025 and LOG-027 require manual checks for shutdown retry and credential-header redaction. LOG-022 also requires a Preview Sentry canary to confirm original server file and line mappings. LOG-023 is covered by `tests/sentry-tunnel.test.ts`; delivery through the deployed Vercel route remains a manual check.

Voice route behavior remains covered by `tests/ai-transcription.test.ts`; microphone
capture and cleanup run through `npm run test:voice-browser`, which covers
AI-TRANSCRIBE-040/041. Timeline sanitization is asserted by
`tests/voice-test-artifacts.test.ts`.
Real microphone hardware and live provider accuracy require manual verification.
AI-CHAT-172 has queue-state assertions in `voice-turn.test.ts` and browser-recognition
component coverage in `components.test.tsx`; live microphone timing remains manual.
AI-VOICE-008/009 archive, production exclusion, and retention behavior is asserted in
`tests/dev-voice-clip-archive.test.ts`; the browser microphone-to-archive flow is manual.

## Product analytics

- ANALYTICS-001: When configured, PostHog records page views, interaction autocapture, and all session replays with visible app text and input values.
- ANALYTICS-002: Signed-in analytics identify users by stable Supabase ID and include available email and profile name; identity resets on sign-out, detailed practice events are recorded, and password inputs remain masked.
- ANALYTICS-003: AI request outcomes record completion, empty response, content filtering, failure, or cancellation with duration and phase, without prompt content.
- ANALYTICS-004: Newly created accounts emit one signup event with the authentication provider.

- NAV-SONG-GROUP-001: Dropping a grouped song on Songs or anywhere below the song list and above the account divider removes it from its group.
- NAV-SONG-GROUP-002: Empty song groups remain visible until deleted.
- NAV-SONG-GROUP-003: The AI coach can remove a song from its group.
- NAV-SONG-GROUP-004: Renaming selects the full group name and preserves its normal appearance; blurring saves the edited name.
- NAV-SONG-GROUP-005: Dragging any song above or below a grouped song shows an insertion marker and places it at that position.
- NAV-SONG-GROUP-006: The AI coach can move a song before or after any grouped or ungrouped song.
- NAV-SONG-GROUP-007: A single insertion marker stays centered between adjacent songs.
- NAV-SONG-GROUP-008: Ungrouped songs can be reordered, including songs dragged out of groups.
- NAV-SONG-GROUP-009: Dropping onto the center of an ungrouped song creates a group.
- NAV-SONG-GROUP-010: Ungrouped song order persists in browser and account data.
- NAV-SONG-GROUP-011: Creating a group gives it a distinct identity, even when the same songs were grouped before.
