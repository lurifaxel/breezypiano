# Web application specification

## Navigation

- The left menu is expanded by default on desktop.
- An icon beside the Pianopal logo collapses and expands the left menu.
- The menu toggle is vertically aligned with the Pianopal logo and right-aligned within the menu header.
- A collapsed desktop menu shows navigation icons without navigation labels.
- NAV-5: The main content uses the additional horizontal space when the desktop menu is collapsed.
- The desktop menu toggle uses the same muted icon color as other navigation icons.
- The collapsed menu header leaves enough spacing for the logo and toggle icon.
- The collapsed or expanded desktop state persists after reload.
- The mobile menu continues to open and close through its mobile menu controls.

## Verification

The navigation behavior is covered by `npm run test:e2e:sidebar` and the full `npm run verify` suite.
