# Breezy Piano architecture

C4-inspired views of the **active web application**. The diagrams use standard Mermaid
flowcharts rather than the C4 DSL, so GitHub renders them without extra tooling.

## Level 1: System context

```mermaid
flowchart LR
  learner["Piano learner<br/>[Person]"]
  keyboard["MIDI keyboard<br/>[External hardware]"]
  breezy["Breezy Piano<br/>[Software system]<br/>Explore chords, create songs, practice with an AI coach"]
  supabase["Supabase<br/>[External system]<br/>Auth and PostgreSQL"]
  openai["OpenAI API<br/>[External system]<br/>AI responses and voice services"]
  spotify["Spotify<br/>[External system]<br/>Linked track playback"]

  learner -->|Learns and practices| breezy
  keyboard <-->|MIDI note input and output| breezy
  breezy <-->|Accounts, songs and practice activity| supabase
  breezy -->|AI and voice requests| openai
  breezy <-->|Linked tracks and playback| spotify
```

## Level 2: Containers

```mermaid
flowchart LR
  learner["Piano learner<br/>[Person]"]
  keyboard["MIDI keyboard<br/>[Hardware]"]
  supabase["Supabase<br/>[External: Auth + PostgreSQL]"]
  openai["OpenAI<br/>[External: API]"]
  spotify["Spotify<br/>[External: Web API]"]

  subgraph breezy["Breezy Piano [Software system]"]
    browser["Browser application<br/>[Container: React / TypeScript]<br/>Piano UI, songs, practice, AI coach"]
    local["Device storage<br/>[Data store: IndexedDB / localStorage]<br/>Local data, preferences and recovery"]
    server["Web server and API routes<br/>[Container: Vinext / Vercel]<br/>Page delivery, AI and provider integration"]
  end

  learner -->|Uses| browser
  keyboard <-->|Web MIDI| browser
  browser <-->|Reads and writes| local
  browser <-->|Pages and application API calls| server
  browser <-->|Supabase client: Auth and account sync| supabase
  server -->|Verify sessions and account for managed AI usage| supabase
  server -->|Provider calls| openai
  server <-->|Track playback API calls| spotify
```

The browser plays piano notes using Web Audio or a connected MIDI output.
Anonymous data is local; authenticated account data and practice activity can sync
to Supabase. The server keeps managed provider credentials out of browser code.

## Level 3: Browser and AI components

```mermaid
flowchart LR
  midi["MIDI keyboard<br/>[Hardware]"]
  local["IndexedDB / localStorage<br/>[Device data store]"]
  supabase["Supabase<br/>[External system]"]
  openai["OpenAI API<br/>[External system]"]

  subgraph browser["Browser application [Container]"]
    shell["ChordExplorer and views<br/>[React component]<br/>Navigation and shared piano"]
    coach["AiCoach<br/>[React component]<br/>Chat, voice and app actions"]
    music["Chord and score domain<br/>[Logic: chords, score-graph, song-edit]"]
    practice["Playback and guided practice<br/>[Logic: song-playback, timing-analysis]"]
    io["Piano input and output<br/>[Adapters: midi, chord-audio]"]
    persistence["Persistence adapters<br/>[Logic: browser-persistence, supabase-account]"]
  end

  subgraph server["Web server [Container]"]
    aiRoute["AI route<br/>[API: app/api/ai]"]
    provider["AI access and provider<br/>[Logic: server-ai-access, ai-provider]"]
  end

  shell --> coach
  shell --> music
  shell --> practice
  shell --> io
  shell --> persistence
  music --> practice
  practice --> io
  coach -->|Validated app actions| shell
  coach -->|Chat requests| aiRoute
  aiRoute --> provider
  provider -->|Requests| openai
  provider -->|Session and credit checks| supabase
  io <-->|Web MIDI| midi
  persistence <-->|Local data| local
  persistence <-->|Account and activity sync| supabase
```

The component view shows major responsibilities, not a one-to-one module dependency graph.
For the implementation, start with
[`web/components/chord-explorer.tsx`](web/components/chord-explorer.tsx),
[`web/components/ai-coach.tsx`](web/components/ai-coach.tsx),
[`web/lib/`](web/lib/), and [`web/app/api/ai/route.ts`](web/app/api/ai/route.ts).

## Editing and viewing

- **Source of truth:** Edit the `mermaid` code fences in this Markdown file. No generated images need updating.
- **GitHub:** Open `ARCHITECTURE.md` on a branch or PR to see rendered diagrams.
- **VS Code:** Open this file and select **Markdown: Open Preview to the Side**. Current VS Code includes Mermaid rendering.
- **Optional local tools:** The repository recommends Mermaid Preview in `.vscode/extensions.json` for syntax highlighting, live preview and SVG/PNG export.
- **Dependencies:** None for viewing or editing; diagrams do not affect the app build.

## Scope

The paused camera-recognition prototype under `src/breezypiano/` and
`services/vision_api/` is **outside** these active runtime views.
Update the diagrams when a system boundary or major runtime responsibility changes;
use [`docs/adr/`](docs/adr/) for durable architecture decisions.
