# Breezy Piano architecture

The active web app is modeled in [LikeC4](docs/architecture/model.c4).
The overview lives in `model.c4`, while
[`modules.c4`](docs/architecture/modules.c4) extends it with source modules.
LikeC4 merges both files into one navigable model.

## Navigate the architecture

Start at **System context**, then click through:

```text
Breezy Piano
  → Piano web app / Web server and API
    → Workspace / AI coach / Music / Practice / Piano I/O / Persistence
      → Individual modules (linked to their GitHub source files)
        → Important function entry points (linked to source lines)
```

For deeper paths, explore **Music → Score graph pipeline → ScoreGraph**
or **AI coach → Continuous dictation pipeline → Voice clip segmentation**.
Each step has a scoped LikeC4 view. Click nodes to drill down, use the
navigation controls to return, and open **Source** or **Implementation**
from a node's details to inspect the actual code.

The diagram groups modules by *responsibility*. These are source files
and functions inside the same web app, not separate microservices.
For example, workspace orchestration still lives largely in the
large `web/components/chord-explorer.tsx` component.

## Interactive preview and editing

Use the Node version in the repository root `.nvmrc`:

```sh
cd docs/architecture
npm install
npm run dev
```

Open the local LikeC4 URL printed by the command. Changes to either
`.c4` file refresh the preview. The recommended VS Code extension,
`likec4.likec4-vscode`, supports editing and interactive previews.

To validate the model or export an interactive site on demand:

```sh
cd docs/architecture
npm run check
npm run build
```

The built site is at ignored `dist/index.html`. These commands are
local-only; **this PR adds no GitHub Actions workflows or CI checks**.
The standalone tool version is pinned in
[`docs/architecture/package.json`](docs/architecture/package.json).

## Keeping the model useful

Update `model.c4` for system boundaries and container-level changes.
In `modules.c4`, keep source links and relationships tied to actual
imports or verified runtime interactions. Prefer key entry points over
a diagram of every function; overly dense views are harder to navigate.

The historical camera recognition prototype in `src/breezypiano/`
and `services/vision_api/` remains paused and out of scope.
