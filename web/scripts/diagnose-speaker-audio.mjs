import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { chromium } from 'playwright';

// Diagnostic only: render production scheduling without changing production sources.
const source = await readFile(new URL('../lib/chord-audio.ts', import.meta.url), 'utf8');
const real = process.argv.includes('--real');
const sampleBytes = real ? Array.from(new Uint8Array(await (await fetch('https://tonejs.github.io/audio/salamander/A3.mp3')).arrayBuffer())) : null;
const input = source.replace("import { logAppEvent } from './app-logger.ts';", 'const logAppEvent = () => {};');
const javascript = ts.transpileModule(input, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const results = await page.evaluate(async ({ code, sampleBytes }) => {
    Math.random = () => 0.5;
    const rows = [];
    for (const kind of ['fallback', 'sampled', 'short-sample']) {
      const audio = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const context = new OfflineAudioContext(2, 44100 * 10, 44100);
      context.resume = async () => {};
      if (kind !== 'fallback') {
        globalThis.fetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) });
        context.decodeAudioData = async () => {
          const buffer = context.createBuffer(1, 44100 * (kind === 'short-sample' ? 2 : 10), 44100);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.sin(i * 2 * Math.PI * 220 / 44100);
          return buffer;
        };
        if (sampleBytes && kind === 'sampled') {
          const nativeDecode = OfflineAudioContext.prototype.decodeAudioData.bind(context);
          context.decodeAudioData = async () => nativeDecode(new Uint8Array(sampleBytes).buffer);
        }
      }
      await audio[kind === 'fallback' ? 'playFallbackChord' : 'playSampledChord'](context, [57], 8);
      const rendered = await context.startRendering();
      const data = rendered.getChannelData(0);
      const rms = (start) => {
        let sum = 0;
        for (let i = start * 44100; i < (start + 0.1) * 44100; i++) sum += data[i] ** 2;
        return Math.sqrt(sum / 4410);
      };
      const early = rms(0.1);
      const lateDb = 20 * Math.log10(rms(7) / early);
      const released = rms(9) < 0.00001;
      rows.push({ kind, durationSeconds: 8, lateDb: Number(lateDb.toFixed(1)), released, pass: lateDb >= -18 && released });
    }
    const audio = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const context = new OfflineAudioContext(1, 44100 * 10, 44100);
    context.resume = async () => {};
    const sources = [];
    const create = context.createOscillator.bind(context);
    context.createOscillator = () => {
      const node = create();
      const stops = [];
      const stop = node.stop.bind(node);
      node.stop = (at) => { stops.push(at); stop(at); };
      sources.push(stops);
      return node;
    };
    await audio.playFallbackChord(context, [60], 8, true);
    await audio.playFallbackChord(context, [64], 8, true);
    rows.push({ kind: 'overlapping-sequence-callbacks', firstSourceStopCalls: sources[0], pass: sources[0]?.length === 1 });

    const pendingAudio = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const pendingContext = new OfflineAudioContext(1, 44100 * 10, 44100);
    let resume;
    pendingContext.resume = () => new Promise((resolve) => { resume = resolve; });
    let created = 0;
    const createPendingOscillator = pendingContext.createOscillator.bind(pendingContext);
    pendingContext.createOscillator = () => { created += 1; return createPendingOscillator(); };
    const pending = pendingAudio.playFallbackChord(pendingContext, [60], 8);
    pendingAudio.stopPianoPlayback();
    resume();
    await pending;
    rows.push({ kind: 'stop-during-context-resume', sourcesCreated: created, pass: created === 0 });
    return rows;
  }, { code: javascript, sampleBytes });
  console.log(JSON.stringify(results, null, 2));
  if (results.filter((row) => row.kind === 'fallback' || row.kind === 'sampled' || row.kind === 'short-sample').some((row) => !row.pass)
    || results.find((row) => row.kind === 'overlapping-sequence-callbacks')?.pass !== true
    || results.find((row) => row.kind === 'stop-during-context-resume')?.pass !== true) process.exitCode = 1;
} finally {
  await browser.close();
}
