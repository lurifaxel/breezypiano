# Web application specification

## Navigation

- The left menu is expanded by default on desktop.
- An icon beside the Pianopal logo collapses and expands the left menu.
- The menu toggle is vertically aligned with the Pianopal logo and right-aligned within the menu header.
- A collapsed desktop menu shows navigation icons without navigation labels.
- NAV-5: The main content uses the additional horizontal space when the desktop menu is collapsed.
- NAV-6: When a saved song is open in the Songs view, that song is visibly highlighted in the expanded left menu.
- The desktop menu toggle uses the same muted icon color as other navigation icons.
- The collapsed menu header leaves enough spacing for the logo and toggle icon.
- The collapsed or expanded desktop state persists after reload.
- The mobile menu continues to open and close through its mobile menu controls.

## Verification

The navigation behavior is covered by `npm run test:e2e:sidebar`, song-specific navigation assertions, and the full `npm run verify` suite.

## AI coach

- AI-PROVIDER-001: The app uses OpenAI as its initial AI provider.
- AI-PROVIDER-002: AI requests cross a server-side application route.
- AI-PROVIDER-003: Provider-specific code is isolated behind a switchable provider adapter.
- AI-PROVIDER-004: The initial model configuration uses the valid `gpt-5.6-luna` model with medium reasoning effort when supported by the configured provider.
- AI-PROVIDER-005: The initial integration supports bring-your-own-key credentials without persisting keys in the application database.
- AI-PROVIDER-006: Users manage their OpenAI API key only from Settings, where they can replace or clear it.
- AI-PROVIDER-007: When no OpenAI API key exists, the coach asks the user to add one in Settings; when one exists, the coach shows no key-management content.
- AI-CHAT-001: The right-side AI coach opens automatically on desktop and mobile.
- AI-CHAT-002: Desktop users can expand and collapse the chat panel.
- AI-CHAT-003: Mobile chat uses the full screen.
- AI-CHAT-004: One conversation continues until the user starts a new chat.
- AI-CHAT-005: Conversations persist in browser storage after reload.
- AI-CHAT-006: The chat displays assistant text, tool activity, search citations, loading, errors, and cancellation.
- AI-CHAT-007: The user can submit text and can request transcription through a microphone control.
- AI-CHAT-008: The coach parses streamed server-sent events across chunk boundaries and line-ending variants.
- AI-CHAT-009: A successful response with no assistant text never leaves an unexplained loading placeholder.
- AI-CHAT-010: A provider failure embedded in an HTTP 200 stream is shown as a request failure, not as an empty assistant response.
- AI-CHAT-011: An OpenAI quota failure is shown with a friendly explanation and directs the user to replace the key or resolve billing in Settings.
- AI-CHAT-012: Assistant responses render streaming-safe Markdown with readable headings, lists, links, and inline emphasis.
- AI-CHAT-013: The composer is a multi-line auto-growing text area; Enter sends, while Shift+Enter inserts a newline.
- AI-CONTEXT-001: Every request includes the current app view and relevant selected song state.
- AI-CONTEXT-002: Guided-practice context includes the current target, progress, and persisted results.
- AI-CONTEXT-003: Unrelated songs and private settings are excluded from requests.
- AI-COACH-001: The AI can coach chords, song arrangement, and guided practice.
- AI-COACH-002: The AI can perform every non-destructive action available to the user.
- AI-COACH-003: Non-destructive actions apply immediately through the app’s existing commands.
- AI-COACH-004: The AI receives an accurate summary of the app’s user-facing capabilities and steers relevant requests toward those capabilities.
- AI-COACH-005: The AI explains when it can navigate, inspect, create, edit, play, search, or coach through the app, and never promises unsupported app behavior.
- AI-SAFETY-001: Destructive actions require explicit confirmation.
- AI-SAFETY-002: Destructive actions include deleting songs, sections, chords, groups, and saved practice results.
- AI-GUIDE-001: Guided practice persists session results, including target, played notes, match status, timing, and completion.
- AI-GUIDE-002: Persisted results remain available after reload and navigation.
- AI-SEARCH-001: The AI can search the internet for song information during song-related requests.
- AI-SEARCH-002: Search citations appear inside the chat.
- AI-PERSIST-001: Chat history and guided results are browser-local during this first slice.
- AI-PERSIST-002: Account synchronization and server-side history are deferred.

The AI coach change requires focused assertions for panel state, context, persistence, transcription, tool mutations, confirmations, and citations.

## Diagnostics logging

- LOG-001: The app records structured lifecycle, navigation, persistence, media, MIDI, guided-practice, and AI request events through one browser-local logger.
- LOG-002: Every event includes an ISO timestamp, session identifier, namespace, level, event name, and structured context.
- LOG-003: Correlated AI requests include a request identifier and phase-specific events for start, response, stream, completion, and failure.
- LOG-004: Logger context excludes API keys, credentials, raw chat text, prompts, transcripts, cookies, and authorization values.
- LOG-005: Logger context records safe diagnostic summaries, such as lengths, counts, statuses, identifiers, and error categories.
- LOG-006: High-frequency input events remain excluded unless verbose diagnostics are explicitly enabled.
- LOG-007: Recent events persist in browser storage with a bounded size and survive reloads when storage is available.
- LOG-008: Settings provides an Export diagnostics action that downloads recent structured events as JSON Lines.
- LOG-009: Exported diagnostics contain no raw chat text or secrets.
- LOG-010: Diagnostic export and persistence failures never block the user’s app action.
- LOG-011: AI stream diagnostics record safe event-type counts, byte counts, text-delta counts, completion status, and response identifiers when provided.
- LOG-012: AI stream diagnostics distinguish a provider response with no text from a transport or parsing failure.
- LOG-013: AI stream diagnostics record safe provider failure code, type, status, and response identifier when available.

The diagnostics change requires focused assertions for redaction, correlation, persistence, export, and AI failure visibility, plus the full verification suite.
