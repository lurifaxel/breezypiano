export const demoFrameCount = 25;

export type DemoOptions = {
  chord: string | null;
  enabled: boolean;
};

export function demoOptions(search: string): DemoOptions {
  const params = new URLSearchParams(search);
  return {
    chord: params.get('chord'),
    enabled: params.get('demo') === '1',
  };
}

export function repeatDemoFrame(encodedJpeg: string): string[] {
  if (!encodedJpeg.trim()) throw new Error('Demo frame is empty');
  return Array.from({ length: demoFrameCount }, () => encodedJpeg);
}

export async function loadDemoFrames(signal: AbortSignal): Promise<string[]> {
  const response = await fetch('/demo-keyboard.jpg', { signal });
  if (!response.ok) throw new Error('Demo keyboard fixture is unavailable');
  const dataUrl = await blobDataUrl(await response.blob());
  const encoded = dataUrl.split(',', 2)[1];
  if (!encoded) throw new Error('Demo keyboard fixture is invalid');
  return repeatDemoFrame(encoded);
}

export function waitForDemo(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, milliseconds);
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        reject(new DOMException('Replay stopped', 'AbortError'));
      },
      { once: true },
    );
  });
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener(
      'load',
      () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Demo fixture did not produce a data URL'));
      },
      { once: true },
    );
    reader.addEventListener('error', () => reject(reader.error), { once: true });
    reader.readAsDataURL(blob);
  });
}
