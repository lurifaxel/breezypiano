# Settings specification

- PIA-33-APPEARANCE-001: New users see light mode by default, and an existing device-local dark-mode preference is honored before the app renders.
- PIA-33-APPEARANCE-002: Settings has an Appearance category with an accessible dark-mode toggle that updates the app immediately.
- PIA-33-APPEARANCE-003: The selected appearance persists on the current device after reload and does not sync to the account.
- PIA-33-APPEARANCE-004: Light mode uses warm ivory surfaces and blue primary accents across the app and marketing site; the logo uses the blue accent, and the Songs view has no picture background.
- PIA-33-APPEARANCE-005: Each app theme defines semantic and legacy-utility color tokens, and shared app-shell styles consume those tokens without theme-specific override selectors.

- SETTINGS-1: The Show note names preference retains its value after reload.
- SETTINGS-2: When MIDI is unavailable, the MIDI input selector is disabled and other preferences remain usable.
- SETTINGS-3: When a MIDI output is connected and no saved preference exists, Prefer connected MIDI piano for playback is enabled by default.
- SETTINGS-4: While a MIDI output is connected, the user can enable or disable Prefer connected MIDI piano for playback.
- SETTINGS-5: Prefer connected MIDI piano for playback remains visible and disabled when no MIDI output is connected.
- SETTINGS-6: The Prefer connected MIDI piano for playback preference retains its value after reload.
- SETTINGS-7: The setting is labelled Prefer connected MIDI piano for playback.
- SETTINGS-8: When enabled and a MIDI output is available, app playback uses that MIDI output.
- SETTINGS-9: When disabled, app playback uses the laptop speakers.
- SETTINGS-10: When enabled but no MIDI output is available, app playback uses the laptop speakers.
- SETTINGS-11: The preference remains saved while MIDI is disconnected and applies again when an output reconnects.
- SETTINGS-12: A MIDI output port with a disconnected state or closed connection is treated as unavailable.
- SETTINGS-13: Settings provides an OpenAI API key field with replace and clear controls, and persists the value in browser storage.
- SETTINGS-14: Development Diagnostics explains that detailed local events and AI traces appear in the console and are archived automatically with credential redaction.
- SETTINGS-15: Settings provides an AI voice toggle that is off by default and persists after reload.
- SETTINGS-16: Settings provides an OpenAI transcription toggle that is on by default, can be disabled, and persists the preference after reload.
- SETTINGS-17: Settings explains the computer piano shortcuts, including the Alt/Option key requirement and the Shift semitone modifier.
- SETTINGS-18: Settings places the AI voice toggle inside the main settings card.
- SETTINGS-19: Settings places the OpenAI transcription toggle inside the main settings card.
- SETTINGS-20: Settings places the OpenAI real-time voice toggle inside the main settings card.
- PIA-10-SETTINGS-001: Settings is organized into General, MIDI, AI, and Keyboard menus.
- PIA-10-SETTINGS-002: Selecting a settings menu shows its named settings section.
- PIA-10-SETTINGS-003: Settings closes through its close button, backdrop, or Escape and returns to the originating app view.
- SETTINGS-29: Opening Settings overlays the current app view and retains the regular left menu behind it.
- SETTINGS-30: Pressing Escape closes only the topmost dialog; closing Settings returns to the originating app view.
- SETTINGS-31: Settings displays only the controls for the active category.
- SETTINGS-36: The Settings header subheading reads Account settings and preferences.
- SETTINGS-37: Browser MIDI guidance appears only in the MIDI settings category.
- SETTINGS-38: [manual] AI memory appears only in the AI settings category.
- SETTINGS-39: Settings groups use consistent neutral cards and dividers rather than category-specific colors.
- SETTINGS-40: The Account category does not show AI coach or API key controls.
- SETTINGS-41: Account sync uses the same neutral settings box styling as other settings.
- SETTINGS-42: The Account, AI, and MIDI categories keep their primary controls within the shared settings card rather than separate colored boxes.
- SETTINGS-43: Account sync, MIDI settings, AI settings, and Keyboard settings titles appear above their neutral cards without category descriptions.
- SETTINGS-44: Piano sample attribution appears only in MIDI settings.
- SETTINGS-45: Diagnostics shows the local archive path and retention limits.
- SETTINGS-46: Settings categories use the same rounded selected shape and hover color as the app sidebar.
- SETTINGS-58: Settings modal headers use compact top spacing from the shared spacing scale.
- SETTINGS-47: Development Settings includes a Diagnostics category.
- SETTINGS-48: Diagnostics contains Verbose guide logs and automatic archive details.
- SETTINGS-49: The Diagnostics category and its controls are unavailable in production.
- SETTINGS-50: Local development AI settings provide an enabled-by-default toggle for including practice activity in AI context; the setting is browser-local and absent in production.
- SETTINGS-51: Account authentication and synchronization stay mounted while Settings is closed or another category is selected; only the Account panel is hidden.
- SETTINGS-59: On narrow screens, settings categories stack above the content and remain horizontally scrollable without squeezing controls.
- SETTINGS-56: Development Diagnostics provides a browser-local Voice traces toggle in Diagnostics, enabled by default, that controls visibility of voice transcripts in chat and retains the choice after reload.
- SETTINGS-57: Development Diagnostics provides an off-by-default Save voice clips toggle that explains audio and transcript capture, retains its choice locally, and is absent in production.
- SETTINGS-21: Settings shows the current account state and sign-in controls.
- SETTINGS-22: Settings offers Google and email sign-in; email supports both a one-time code and a sign-in link.
- SETTINGS-23: Settings offers sign-out without deleting browser-local or account data.
- SETTINGS-24: Settings asks whether to import persisted anonymous browser data after sign-in; live account state and default settings do not trigger the choice.
- SETTINGS-25: Settings reports account sync failures without blocking local app use.
- SETTINGS-26: Email account access is labelled Continue with email and explains that first use creates an account.
- SETTINGS-27: Paid users can connect Spotify from Settings, see the connection state, and disconnect without deleting saved song links.
- SETTINGS-28: Spotify OAuth returns to the same app location and rejects external or tampered return paths.
- SPOTIFY-CONNECTION-001: Only authenticated users with a Pianista or Virtuoso entitlement can connect Spotify or control playback.
- SPOTIFY-CONNECTION-002: OAuth state is unpredictable, tied to the initiating account, and validated before tokens are stored.
- SPOTIFY-CONNECTION-003: Spotify refresh tokens are encrypted server-side and are never returned to or stored by the browser.
- SPOTIFY-CONNECTION-004: Disconnecting Spotify removes its stored tokens while preserving the user's song links.
- SPOTIFY-CONNECTION-005: [manual] With provider credentials configured, a paid account can complete Spotify authorization, return to the original app view, and disconnect.
- SPOTIFY-CONNECTION-006: Every Spotify OAuth callback clears its state cookie with a valid name/value pair.
- SPOTIFY-CONNECTION-007: Spotify OAuth outcomes are shown in Settings, with a support reference for reported failures.
- SETTINGS-52: Connected account settings show the account email without explanatory or routine success text.
- SETTINGS-55: The connected account email has visible spacing below it before the Spotify divider.
- SETTINGS-53: Spotify settings show connection state through available controls without explanatory or routine success text; actionable failures remain visible, while configuration errors are hidden.
- SETTINGS-54: An automatically created empty AI chat, including a legacy sole default chat, does not count as importable browser data; intentionally empty chats remain available for account import.
- PIA-32-SETTINGS-001: OAuth sign-in records correlated start, completion, callback-failure, and expired-attempt diagnostics without logging credentials.
- PIA-32-SETTINGS-002: OAuth callback failures appear in Account Settings with a support reference.

## Verification

Run `npm run test:components` and `npm run verify`. The former browser journeys covered
view-level settings and coach interactions. Those interactions remain manual checks.
