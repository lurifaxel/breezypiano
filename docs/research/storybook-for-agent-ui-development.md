# Storybook for agent-assisted UI development

Research date: 2026-09-13

## Question

Is Storybook helpful for agents developing and verifying new UI work?

## Short answer

Yes, when the work is component-shaped. Storybook gives an agent explicit, runnable examples of component states. It also provides browser-based interaction and accessibility checks. Its current MCP server can expose component documentation, story generation, and tests to agents.

It is not a replacement for application-level browser tests. It does not prove routing, server integration, persistence, responsive composition, or the complete user journey. It also adds story maintenance and setup cost.

## Evidence from primary sources

### Stories make UI states explicit

Storybook describes stories as test cases for components in different states and configurations. Stories can be reused in Playwright or Cypress end-to-end tests, and in unit-test environments.

Source: [How to test UIs with Storybook](https://storybook.js.org/docs/writing-tests)

### Interaction tests fit agent verification

Interaction tests render a story in a known initial state, simulate user behavior, and assert on the result. They run in a real browser and can be executed in the Storybook UI, an editor, the CLI, or CI through the Vitest addon.

Source: [Interaction tests](https://storybook.js.org/docs/writing-tests/interaction-testing)

This creates a useful agent loop: select a named state, perform a small action, inspect a failure, edit, and rerun. The loop is narrower and usually faster than launching a full application flow.

### Accessibility checks add useful coverage

Storybook's accessibility addon audits rendered stories with axe-core. It reports violations, passes, and incomplete checks. The Vitest addon can run these checks in CI when configured to treat violations as errors.

Source: [Accessibility tests](https://storybook.js.org/docs/writing-tests/accessibility-testing)

These checks catch common DOM-level problems. They do not replace keyboard, screen-reader, zoom, or manual accessibility review.

### The agent integration is promising but preview-stage

Storybook's MCP server exposes development, documentation, and testing toolsets. Storybook says agents can inspect component manifests, generate stories, run interaction and accessibility tests, and iterate on failures. It lists OpenAI Codex among supported MCP clients.

The same documentation labels these AI capabilities as preview features, with APIs that may change. Component documentation requires a generated components manifest, which is not available for every framework.

Sources: [Storybook MCP server](https://storybook.js.org/docs/ai/mcp/overview), [Using Storybook with AI](https://storybook.js.org/docs/ai), [MCP API](https://storybook.js.org/docs/ai/mcp/api)

### Story quality determines agent usefulness

Storybook recommends that stories demonstrate one concept or use case and explain why the example exists. Its AI guidance says agents use stories as examples of component usage and test them as part of the workflow.

Source: [Best practices for using Storybook with AI](https://storybook.js.org/docs/ai/best-practices)

Poor stories would therefore create misleading agent context. A small, intentional story set is more valuable than a generated catalog of incidental states.

## Fit for BreezyPiano

BreezyPiano already has a strong route-level verification system. It runs unit tests, lint, builds, registered Playwright browser flows, desktop/mobile screenshots, and required visual inspection. The repository currently has no Storybook setup or stories.

Storybook would add the most value for:

- Reusable controls and primitives in `web/components/ui/`.
- The piano keyboard and chord-explorer states.
- Empty, loading, error, selected, dragged, focused, and disabled states.
- Fast interaction checks for local component behavior.
- A structured component map that agents can query before writing UI.

Storybook would add less value for:

- Full song creation and guided-practice journeys.
- Route navigation and persistence.
- MIDI and audio behavior.
- Server or Cloudflare integration.
- Verifying the final desktop/mobile composition of a complete view.

## Recommendation

Adopt Storybook incrementally if the team expects frequent UI changes or repeated agent work on components. Start with a small pilot covering the keyboard, buttons, dialogs, and one complex explorer state. Add interaction tests and accessibility checks to those stories.

Do not make Storybook a prerequisite for every UI change yet. Keep the existing Playwright flows and screenshot inspection as the completion gate. Treat stories as a fast component harness and agent-readable design-system memory.

Defer the Storybook MCP integration until the pilot produces stable stories. The MCP API is preview-stage, and exposing weak or stale stories would give agents unreliable guidance.

## Suggested pilot acceptance criteria

1. A story exists for each important state of the pilot components.
2. Each interactive story has assertions for the user-visible result.
3. Accessibility checks fail CI on configured violations.
4. The pilot runs quickly enough for local agent iteration.
5. At least one Playwright flow reuses a story or preserves equivalent route-level coverage.
6. `npm run verify` remains the final completion command for application changes.

## Current repository gap

There is no measured baseline for Storybook startup time, story authoring cost, or test flakiness in this repository. Those should be measured during the pilot before adding Storybook to the default verification pipeline.
