# Sentry stack traces for Vite builds on Vercel

Research date: 2026-09-25

## Finding

Readable server traces need two separate things: Sentry must receive the exact
server bundle and its matching source map, and the deployed Node runtime must
support source maps when formatting native runtime stacks. Browser source maps
do not establish either condition for Vercel Functions.

## Build and artifact guidance

- Generate production source maps, inject Sentry Debug IDs, and upload matching
  JavaScript plus maps before deploying code that can emit events. Sentry says
  Debug IDs are the preferred matching mechanism; every relevant bundle needs an
  injected ID, and late uploads do not remap past events. [Source-map
  troubleshooting](https://docs.sentry.io/platforms/javascript/guides/hono/sourcemaps/troubleshooting_js/)
- The Sentry bundler plugins perform source-map upload, release creation, and
  release injection at build time. Use the maintained `@sentry/vite-plugin`,
  with its auth token supplied only to CI/Vercel build environment. [Sentry
  bundler plugin](https://github.com/getsentry/sentry-javascript-bundler-plugins)
- Keep upload after each relevant compilation has emitted its final files.
  Vercel's Build Output API defines server functions under
  `.vercel/output/functions/<name>.func`; files outside a function's `.func`
  directory are not included in that function. Therefore inspect actual Nitro
  output and ensure the Sentry upload step sees the final function JavaScript
  and maps, not only Vite client assets. [Vercel function
  output](https://vercel.com/docs/build-output-api/primitives)
- Vercel's Node function config exposes `shouldAddSourcemapSupport`; when the
  framework emits that config, enable it for Node functions that need native
  stack formatting. The config defaults to false. This is runtime support and
  does not upload maps to Sentry. [Vercel Node function
  config](https://vercel.com/docs/build-output-api/primitives)
- Hidden maps avoid a public `sourceMappingURL`, but do not by themselves prove
  the Sentry upload includes the emitted server artifacts. Delete maps from
  deploy output after successful upload when they should remain private; keep
  build logs that confirm upload. [Sentry source-map troubleshooting](https://docs.sentry.io/platforms/javascript/guides/hono/sourcemaps/troubleshooting_js/)

## Release, environment, and runtime capture

- Give the deployed code and uploaded artifacts the same release identity.
  The Sentry bundler plugin supports release creation and release injection;
  otherwise configure the same `release` value in build upload and SDK init.
  Set `environment` explicitly to the deployment environment. [Plugin
  capabilities](https://github.com/getsentry/sentry-javascript-bundler-plugins),
  [Sentry event enrichment](https://docs.sentry.io/platforms/javascript/guides/tanstackstart-react/enriching-events)
- Vercel provides `VERCEL_ENV` (`production`, `preview`, or `development`) as a
  system environment value. Map it to Sentry's `environment`; `NODE_ENV` alone
  can label a Preview build as production because it describes build mode.
  [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)
- Initialize the server SDK in server startup instrumentation and call
  `captureException(error)` in caught error paths that need explicit reporting.
  For short-lived execution or a canary that must confirm delivery, await
  `Sentry.flush(timeout)` before completing the invocation. Treat a false result
  as a timeout. Sentry documents Node SDK setup, but its docs do not describe a
  Vercel-specific flush requirement. [Sentry Node SDK](https://docs.sentry.io/platforms/javascript/guides/node/),
  [Sentry JavaScript SDK source](https://github.com/getsentry/sentry-javascript)

## Verify a deployment

1. Run the actual production Vite/Nitro build with the Sentry plugin enabled.
   Confirm its logs show uploaded artifacts for both client and server outputs.
2. Inspect the built client bundles and function bundles for injected
   `_sentryDebugIds` and matching `.map` files before cleanup.
3. Deploy, then trigger one controlled error in each runtime. Check the event's
   `environment`, `release`, `debug_meta`, and raw frame `abs_path` values.
4. Run `sentry-cli sourcemaps explain <event-id>` or query Sentry's
   [source-map debug endpoint](https://docs.sentry.io/api/events/get-debug-information-related-to-source-maps-for-a-given-event/).
   Verify the matching Debug ID has both source and map artifacts. Vercel's
   `/var/task/...` paths may fail the separate release-path lookup.
5. For server traces, also inspect the deployed function config and confirm
   runtime source-map support. This is distinct from Sentry's artifact lookup.

## Application-specific implication

This repository builds the Vercel app through Vite plus Nitro, targets
`nodejs22.x`, and configures Sentry's Vite plugin with `filesToDeleteAfterUpload`
for `dist/**/*.map`. The original preview canary found source files for all ten
frames, but no matching server maps.

Inspection of the installed Nitro preset explains a likely gap: Nitro defaults
`sourcemap` to false, and the Vercel preset only writes
`shouldAddSourcemapSupport` when Nitro sourcemaps are enabled. Vercel's field
also defaults to false. These are repository dependency findings, rather than
Sentry or Vercel guidance (verified in `node_modules/nitro/dist/_chunks/nitro.mjs`
and `_presets.mjs` for the installed Nitro version).

The fix enabled Nitro sourcemaps and added final
`.vercel/output/functions/**/*.mjs` bundles and maps to the Sentry upload globs.
A new Preview build emitted 115 function maps, set
`shouldAddSourcemapSupport: true`, listed server `.mjs.map` artifacts in its
Sentry upload log, and completed the upload. Its canary event reported matching
Debug IDs and uploaded source maps for every route frame; `frames_omitted` was
empty. The deprecated `sentry-cli sourcemaps explain` command still reported
an invalid URL for Vercel's `/var/task/_ssr/...` path, while the current
source-map debug API confirmed Debug ID matches. Use that API to verify this
runtime path.

Vercel documents runtime source-map support in function config, while Sentry
documents uploaded artifact matching. The docs do not establish that Vercel's
runtime option uploads maps to Sentry. The deployed function output and event
frame paths must match uploaded artifacts. [Sentry troubleshooting](https://docs.sentry.io/platforms/javascript/guides/hono/sourcemaps/troubleshooting_js/),
[Vercel primitives](https://vercel.com/docs/build-output-api/primitives)
