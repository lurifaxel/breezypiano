# System One models for voice command routing

Research date: 2026-09-27

## Question

Can System One decision models such as Jev, Kev, and Laya improve dictation-time
command routing without adding an external service? Could a small model run on
Vercel?

## Recommendation

Build the first version on BreezyPiano's existing OpenAI request path. It already
has function tools that select an app action and extract its arguments. A System
One model can make fast, typed decisions, but cannot by itself return the song,
setting, or action parameters needed to execute a natural-language request.
Using it as a gate before the existing AI adds a second inference step. It is
worth revisiting if measured command routing cost or latency justifies a local
classifier and an app-specific evaluation set.

## What System One provides

TypeSafe describes Jev as a decision API: callers supply state and typed
questions; the response provides structured answers for application code. Jev
is hosted. Its model weights and internals are not public.
[TypeSafe Jev API](https://github.com/jev-ai/jev-api)

Kev and Laya are independent open-weight projects in the same typed-decision
category. They return yes/no, choice, or score distributions in one forward
pass. That can classify “command or conversation” or select a bounded command
category. It does not generate free-form text or extract arbitrary arguments.
[Kev](https://github.com/jaredpalmer/kev),
[Laya](https://github.com/NandhaKishorM/laya)

Other open alternatives include Decider, which serves typed one-pass choices,
and OpenJev, a Jev-compatible server that can serve different backends. These
are independent implementations, not Jev's weights or training method.
[Decider](https://github.com/Mapika/decider),
[OpenJev](https://github.com/razorback16/openjev)

## Model and hosting fit

- **Jev:** hosted API; using it would add an external vendor integration and
  account or billing setup.
- **Kev:** self-hosted Python/PyTorch server. Its README lists a 0.8B model for
  laptop-class Apple Silicon or an L4 GPU and larger models up to 27B.
- **Laya:** self-hosted Python model with CPU or GPU support, optional ONNX,
  and English plus multilingual checkpoints. Its repository says its best
  task accuracy comes from fine-tuning and evaluation on the user's own domain.
- **OpenJev:** a server-compatible wrapper that can expose Laya and other
  models, but its GPU/Docker stack is unnecessary for a first app integration.

These projects are model or server code, not managed inference services.
A locally run service avoids a third-party inference account, but still needs
machine hosting, model delivery, uptime, and evaluation.

## Vercel feasibility

A small CPU classifier can technically run in a Vercel Function. Current
limits are 2 GB memory on Hobby and up to 4 GB on Pro/Enterprise. Standard
uncompressed function bundles allow 250 MB for Node and 500 MB for Python; a
5 GB large-functions path is in beta. Vercel's own serverless-GPU guidance
places inference on a GPU provider, with Vercel acting as the app/API layer.
[Function limits](https://vercel.com/docs/functions/limitations),
[Serverless GPU architecture](https://vercel.com/i/what-is-serverless-gpu)

For this repository, Vercel builds a Node.js 22 Nitro deployment. Packaging a
Python/PyTorch service would add a separate runtime and model artifact. A Node
ONNX variant could avoid Python but still needs compatible model exports and
memory. Serverless instances can scale and cold-start independently, so relying
on one permanently warm process to retain model weights is not a sound default.
A Vercel prototype would need to measure build bundle size, cold-start latency,
inference time, and concurrent memory before adoption.

## Repository fit

`web/lib/ai-provider.ts` already calls the OpenAI Responses API with function
tools. `web/lib/server-ai-access.ts` supports either a user's browser key or
configured managed access. Reusing that route adds no service signup, although
it sends finalized dictated phrases earlier and adds request usage. The current
provider can select an app action and its arguments in one model request.
[AI provider](../../web/lib/ai-provider.ts),
[AI access](../../web/lib/server-ai-access.ts),
[Vite/Nitro config](../../web/vite.config.ts)

## Practical next step

Use the existing AI request to classify each finalized voice phrase and invoke
supported app actions without writing command turns into chat. Keep ordinary
speech in the draft, and keep action execution in app code. Record latency and
failures. If cost or latency proves high, compare a local Laya classifier plus
the existing action request against an evaluation set of real command,
conversation, ambiguous, and mixed utterances. Do not replace action argument
extraction with a System One classifier alone.
