import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { chromium } from 'playwright';

const sampleNames = ['A3', 'C4', 'Ds4', 'Fs4', 'Ds5'];
const sampleBytes = process.argv.includes('--real')
  ? Object.fromEntries(await Promise.all(sampleNames.map(async (name) => [
    name,
    Array.from(new Uint8Array(await (await fetch(`https://tonejs.github.io/audio/salamander/${name}.mp3`)).arrayBuffer())),
  ])))
  : null;
const source = await readFile(new URL('../lib/chord-audio.ts', import.meta.url), 'utf8');
const sustainMode = process.argv.includes('--loop') ? 'loop' : 'oscillator';
const input = source
  .replace("import { logAppEvent } from './app-logger.ts';", 'const logAppEvent = () => {};')
  .replace('process.env.BREEZYPIANO_AUDIO_SUSTAIN_MODE', JSON.stringify(sustainMode));
const code = ts.transpileModule(input, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const browser = await chromium.launch({ headless: true });

try {
  const page = await browser.newPage();
  const measurements = await page.evaluate(async ({ code, sampleBytes, sustainMode }) => {
    Math.random = () => 0.5;
    const results = [];
    for (const duration of [1.2, 4, 8]) {
      const audioModule = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const sampleRate = 44100;
      const context = new OfflineAudioContext(2, Math.ceil((duration * 2 + 1) * sampleRate), sampleRate);
      let clock = 0;
      Object.defineProperty(context, 'currentTime', { get: () => clock });
      context.resume = async () => {};
      if (sampleBytes) {
        globalThis.fetch = async (url) => {
          const requestUrl = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
          const name = requestUrl.split('/').at(-1).replace('.mp3', '');
          const bytes = sampleBytes[name];
          return { ok: Boolean(bytes), status: bytes ? 200 : 404, arrayBuffer: async () => new Uint8Array(bytes ?? []).buffer };
        };
      } else {
        globalThis.fetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) });
        context.decodeAudioData = async () => {
          const buffer = context.createBuffer(1, sampleRate * 10, sampleRate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.sin(i * 2 * Math.PI * 220 / sampleRate);
          return buffer;
        };
      }

      const sampleLoops = await Promise.all([57, 60, 64, 67].map(async (midi) => {
        const { sampleMidi, loop } = await audioModule.loadPianoSample(context, midi);
        return { midi, sampleMidi, loop };
      }));
      await audioModule.playSampledChord(context, [57, 60, 64], duration);
      clock = duration;
      await audioModule.playSampledChord(context, [60, 64, 67], duration);
      const rendered = await context.startRendering();
      const channels = Array.from({ length: rendered.numberOfChannels }, (_, index) => rendered.getChannelData(index));
      const windowSeconds = 0.05;
      const windowFrames = Math.round(windowSeconds * sampleRate);
      const rmsDb = (startSeconds) => {
        const start = Math.round(startSeconds * sampleRate);
        let sum = 0;
        let count = 0;
        for (const channel of channels) {
          for (let frame = start; frame < start + windowFrames; frame++) {
            const value = channel[frame] ?? 0;
            sum += value * value;
            count += 1;
          }
        }
        return 20 * Math.log10(Math.sqrt(sum / count) || 1e-8);
      };
      const before = Array.from({ length: 8 }, (_, index) => rmsDb(duration - 0.5 + index * windowSeconds));
      const referenceDb = before.reduce((sum, value) => sum + value, 0) / before.length;
      const chordCurve = [0.1, 0.25, 0.5, 1, Math.min(2, duration - 0.2), duration - 0.5, duration - 0.1]
        .filter((time, index, all) => time > 0 && all.indexOf(time) === index)
        .map((time) => ({ timeSeconds: Number(time.toFixed(2)), dbfs: Number(rmsDb(time).toFixed(1)) }));
      const trace = Array.from({ length: 20 }, (_, index) => {
        const offsetMs = -200 + index * 50;
        return { offsetMs, relativeDb: Number((rmsDb(duration + offsetMs / 1000) - referenceDb).toFixed(1)) };
      });
      const midChordDip = Number((chordCurve.find(({ timeSeconds }) => timeSeconds === 0.5).dbfs - chordCurve[0].dbfs).toFixed(1));
      const trough = Math.min(...trace.filter(({ offsetMs }) => offsetMs >= -100 && offsetMs <= 200).map(({ relativeDb }) => relativeDb));
      const newPeak = Math.max(...trace.filter(({ offsetMs }) => offsetMs >= 0 && offsetMs <= 150).map(({ relativeDb }) => relativeDb));
      results.push({
        durationSeconds: duration,
        strategy: sustainMode === 'loop' && sampleLoops.every(({ loop }) => loop && duration > loop.end + 0.05)
          ? 'sampled-loop'
          : 'sampled-with-oscillator-bridge',
        sampleLoops,
        referenceDbfs: Number(referenceDb.toFixed(1)),
        chordCurve,
        lateVsEarlyDb: Number((chordCurve.at(-2).dbfs - chordCurve[0].dbfs).toFixed(1)),
        midChordDipDb: midChordDip,
        transitionDipDb: trough,
        nextChordRiseDb: newPeak,
        trace,
        pass: midChordDip >= -3 && Number((chordCurve.at(-2).dbfs - chordCurve[0].dbfs).toFixed(1)) >= -3 && trough >= -3 && newPeak <= 3,
      });
    }
    return results;
  }, { code, sampleBytes, sustainMode });
  console.log(JSON.stringify({ requirement: sustainMode === 'loop' ? 'PIA-28-033' : 'PIA-28-032', mode: sustainMode, source: sampleBytes ? 'Salamander A3/C4/D#4/F#4/D#5 samples' : 'synthetic sustained samples', windowMs: 50, measurements }, null, 2));
  if (measurements.some(({ pass }) => !pass)) process.exitCode = 1;
} finally {
  await browser.close();
}
