# Breezy Piano architecture

[Open the LikeC4 model](docs/architecture/model.c4) to explore the active
application. **LikeC4**, not Mermaid, is the source of truth: its linked views
support interactive drill-down from system context to containers and components.

## Interactive preview

With Node from the repository root `.nvmrc`:

```sh
cd docs/architecture
npm install
npm run dev
```

Open the local URL printed by LikeC4 (normally http://localhost:5173).
Click **Breezy Piano** to see its containers, then **Piano web app** or
**Web server and API** to drill into components. Use the viewer's navigation
to go back, explore relationships or change views. Edits to `model.c4`
refresh the preview automatically.

The included VS Code recommendation (`likec4.likec4-vscode`) provides
language support, validation and live previews for `.c4` files.
No additional diagram editor or Mermaid extension is needed.

## Validate and share

```sh
cd docs/architecture
npm run check
npm run build
```

`check` validates the model. `build` writes a self-contained,
navigable HTML site to ignored `dist/`; open `dist/index.html` to explore it.
The **LikeC4 architecture** GitHub Actions job also validates, builds and
attaches this HTML as a PR artifact. The tool version is pinned in
[`docs/architecture/package.json`](docs/architecture/package.json);
it does not affect the web app's production dependencies.

## Scope

This models the current React/Vinext app, MIDI and audio interactions,
local persistence, Supabase account sync, server-side AI, and Spotify.
The historical camera prototype in `src/breezypiano/` and
`services/vision_api/` is paused and intentionally excluded.
See `web/` for implementation and `docs/adr/` for architecture decisions.
