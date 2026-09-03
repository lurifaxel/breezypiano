'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Image from 'next/image';
import {
  Camera,
  CameraOff,
  CircleAlert,
  Music2,
  ScanLine,
  Sparkles,
  Volume2,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  chordInversions,
  chordTheory,
  analyzeChord,
  identifyChord,
  inversionName,
  noteNames,
  parseChord,
} from '@/lib/chords';
import { loadDemoFrames, waitForDemo } from '@/lib/demo-replay';
import { inferFrames } from '@/lib/vision-client';
import { playFallbackChord, playSampledChord } from '@/lib/chord-audio';
import { MidiChordLatch, parseMidiNoteMessage } from '@/lib/midi';

import { PianoKeyboard } from './piano-keyboard';

type PianoStudioProps = {
  initialChord?: string;
  initialDemoMode?: boolean;
};

const settingsKey = 'pianopal-settings';
const MIDI_ANALYSIS_DEBOUNCE_MS = 400;

const readStoredNoteNameSetting = () => {
  if (typeof window === 'undefined') return true;
  try {
    const storedSettings = window.localStorage.getItem(settingsKey);
    if (!storedSettings) return true;
    const settings: unknown = JSON.parse(storedSettings);
    if (
      typeof settings === 'object' &&
      settings !== null &&
      'showNoteNames' in settings &&
      typeof settings.showNoteNames === 'boolean'
    ) {
      return settings.showNoteNames;
    }
  } catch {
    // Keep the default when localStorage is unavailable or malformed.
  }
  return true;
};

const subscribeToSettings = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  window.addEventListener('pianopal-settings-change', onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('pianopal-settings-change', onChange);
  };
};

const saveNoteNameSetting = (showNoteNames: boolean) => {
  try {
    window.localStorage.setItem(settingsKey, JSON.stringify({ showNoteNames }));
  } catch {
    // Keep the setting usable for this session when storage is unavailable.
  }
  window.dispatchEvent(new Event('pianopal-settings-change'));
};

export function PianoStudio({
  initialChord = 'C',
  initialDemoMode = false,
}: PianoStudioProps) {
  const liveCameraEnabled = process.env.NEXT_PUBLIC_ENABLE_LIVE_CAMERA === '1';
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(
    initialDemoMode,
  );
  const [demoMode, setDemoMode] = useState(
    initialDemoMode,
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [chordQuery, setChordQuery] = useState(initialChord);
  const showNoteNames = useSyncExternalStore(
    subscribeToSettings,
    readStoredNoteNameSetting,
    () => true,
  );
  const [selectedInversion, setSelectedInversion] = useState(0);
  const [selectedKeys, setSelectedKeys] = useState<number[]>(
    () => parseChord(initialChord)?.midiNotes ?? [],
  );
  const selectedKeysRef = useRef(selectedKeys);
  const [detectedNotes, setDetectedNotes] = useState<number[]>([]);
  const [midiAnalysis, setMidiAnalysis] = useState<ReturnType<typeof analyzeChord>>(null);
  const [recognitionStatus, setRecognitionStatus] = useState(
    initialDemoMode ? 'Collecting 25 frames' : 'Waiting for camera',
  );
  const [confidence, setConfidence] = useState(0);
  const midiAccessRef = useRef<MIDIAccess | null>(null);
  const midiInputRef = useRef<MIDIInput | null>(null);
  const midiChordLatchRef = useRef(new MidiChordLatch());
  const midiAnalysisTimerRef = useRef<number | null>(null);
  const baseChord = useMemo(() => parseChord(chordQuery), [chordQuery]);
  const inversions = useMemo(
    () => (baseChord ? chordInversions(baseChord) : []),
    [baseChord],
  );
  const selectedChord = useMemo(() => {
    if (!baseChord || baseChord.name.includes('/')) return baseChord;
    return inversions[selectedInversion] ?? baseChord;
  }, [baseChord, inversions, selectedInversion]);
  const selectedTheory = useMemo(
    () => (selectedChord ? chordTheory(selectedChord) : null),
    [selectedChord],
  );
  const detectedChord = useMemo(
    () => identifyChord(detectedNotes),
    [detectedNotes],
  );
  const detectedNames = useMemo(
    () => detectedChord?.notes ?? noteNames(detectedNotes),
    [detectedChord, detectedNotes],
  );
  const [chordInputFocused, setChordInputFocused] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chordCompletion = useMemo(() => {
    const compact = chordQuery.trim().replaceAll(' ', '');
    if (!chordInputFocused || compact.length < 2) return null;
    const roots = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const suffixes = [
      '5', 'm', 'dim', 'dim7', 'aug', 'sus2', 'sus4', 'add9', '6', '7',
      'm7', 'maj7', '9', 'm9', 'maj9', '11', 'm11', '13', 'm13',
    ];
    const candidates = roots.flatMap((root) =>
      suffixes.map((suffix) => `${root}${suffix}`),
    );
    return candidates.find(
      (candidate) =>
        candidate.toLowerCase().startsWith(compact.toLowerCase()) &&
        candidate.length > compact.length &&
        parseChord(candidate),
    ) ?? null;
  }, [chordInputFocused, chordQuery]);
  const hasChordQuery =
    chordQuery.trim().length > 0 || (!selectedChord && selectedKeys.length > 0);

  const handleChordNameChange = (value: string) => {
    setMidiAnalysis(null);
    setChordQuery(value);
    setSelectedInversion(0);
    const nextChord = parseChord(value);
    selectedKeysRef.current = nextChord?.midiNotes ?? [];
    setSelectedKeys(nextChord?.midiNotes ?? []);
  };

  const clearChord = useCallback(() => {
    setMidiAnalysis(null);
    selectedKeysRef.current = [];
    setSelectedKeys([]);
    setChordQuery('');
    setSelectedInversion(0);
  }, []);

  const advanceInversion = useCallback(() => {
    if (!baseChord || baseChord.name.includes('/') || inversions.length < 2)
      return;
    const nextInversion = (selectedInversion + 1) % inversions.length;
    const nextKeys = inversions[nextInversion]?.midiNotes ?? selectedKeys;
    selectedKeysRef.current = nextKeys;
    setSelectedInversion(nextInversion);
    setSelectedKeys(nextKeys);
  }, [baseChord, inversions, selectedInversion, selectedKeys]);

  const toggleSelectedKey = (midi: number) => {
    const currentKeys = selectedKeysRef.current;
    const nextKeys = currentKeys.includes(midi)
      ? currentKeys.filter((note) => note !== midi)
      : [...currentKeys, midi].sort((a, b) => a - b);
    selectedKeysRef.current = nextKeys;
    setSelectedKeys(nextKeys);
    const nextAnalysis = analyzeChord(nextKeys);
    setMidiAnalysis(nextAnalysis);
    setChordQuery(nextAnalysis?.chord.name ?? '');
    setSelectedInversion(nextAnalysis?.inversion ?? 0);
  };

  const commitMidiChordAnalysis = (notes: number[]) => {
    const nextAnalysis = analyzeChord(notes);
    setMidiAnalysis(nextAnalysis);
    setChordQuery(nextAnalysis?.chord.name ?? '');
    setSelectedInversion(nextAnalysis?.inversion ?? 0);
  };

  const applyMidiNotes = (notes: Iterable<number>) => {
    const nextKeys = [...new Set(notes)].sort((a, b) => a - b);
    selectedKeysRef.current = nextKeys;
    setSelectedKeys(nextKeys);
    if (midiAnalysisTimerRef.current !== null) {
      window.clearTimeout(midiAnalysisTimerRef.current);
    }
    midiAnalysisTimerRef.current = window.setTimeout(() => {
      commitMidiChordAnalysis(nextKeys);
      midiAnalysisTimerRef.current = null;
    }, MIDI_ANALYSIS_DEBOUNCE_MS);
  };

  const handleMidiMessage = (event: MIDIMessageEvent) => {
    const message = parseMidiNoteMessage(event.data ?? []);
    if (!message) return;
    const nextNotes = midiChordLatchRef.current.handle(message);
    if (nextNotes) applyMidiNotes(nextNotes);
  };

  const attachFirstMidiInput = (access: MIDIAccess) => {
    const firstInput = access.inputs.values().next().value as
      | MIDIInput
      | undefined;
    if (midiInputRef.current && midiInputRef.current !== firstInput) {
      midiInputRef.current.onmidimessage = null;
    }
    midiInputRef.current = firstInput ?? null;
    if (firstInput) firstInput.onmidimessage = handleMidiMessage;
  };

  useEffect(() => {
    if (!('requestMIDIAccess' in navigator)) return;
    let cancelled = false;

    const connectMidi = async () => {
      try {
        const access = await navigator.requestMIDIAccess();
        if (cancelled) return;
        midiAccessRef.current = access;
        attachFirstMidiInput(access);
        access.onstatechange = () => attachFirstMidiInput(access);
      } catch {
        // MIDI is optional, so keep the rest of the studio usable.
      }
    };

    const retryFromUserInteraction = () => {
      void connectMidi();
    };

    void connectMidi();
    window.addEventListener('pointerdown', retryFromUserInteraction, {
      once: true,
    });
    window.addEventListener('keydown', retryFromUserInteraction, { once: true });
    window.addEventListener('focus', retryFromUserInteraction);
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', retryFromUserInteraction);
      window.removeEventListener('keydown', retryFromUserInteraction);
      window.removeEventListener('focus', retryFromUserInteraction);
      if (midiAccessRef.current) midiAccessRef.current.onstatechange = null;
      if (midiInputRef.current) midiInputRef.current.onmidimessage = null;
      if (midiAnalysisTimerRef.current !== null) {
        window.clearTimeout(midiAnalysisTimerRef.current);
      }
      midiAccessRef.current = null;
      midiInputRef.current = null;
    };
  }, []);

  const playChord = async (midiNotes: number[]) => {
    if (!midiNotes.length) return;
    const AudioContextConstructor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return;
    const context = audioContextRef.current ?? new AudioContextConstructor();
    audioContextRef.current = context;
    try {
      await playSampledChord(context, midiNotes);
    } catch {
      // Keep the preview usable when the external sample host is unavailable.
      await playFallbackChord(context, midiNotes);
    }
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          target.matches('input, textarea, select, [contenteditable="true"]')
        ) {
          target.blur();
          return;
        }
        clearChord();
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.matches('input, textarea, select, [contenteditable="true"]')
      )
        return;
      if (event.key.toLowerCase() === 'i') {
        event.preventDefault();
        advanceInversion();
      } else if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        saveNoteNameSetting(!readStoredNoteNameSetting());
      } else if (event.key === ' ' && !event.repeat) {
        event.preventDefault();
        void playChord(selectedKeysRef.current);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [advanceInversion, clearChord]);

  useEffect(() => {
    selectedKeysRef.current = selectedKeys;
  }, [selectedKeys]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setDemoMode(false);
    setDetectedNotes([]);
    setConfidence(0);
    setRecognitionStatus('Waiting for camera');
  };

  useEffect(() => stopCamera, []);

  useEffect(() => {
    if (!cameraActive) return;
    const controller = new AbortController();

    if (demoMode) {
      const runReplay = async () => {
        try {
          const batch = await loadDemoFrames(controller.signal);
          await waitForDemo(900, controller.signal);
          setRecognitionStatus('Analyzing one second');
          await waitForDemo(900, controller.signal);
          const result = await inferFrames(batch, controller.signal);
          setDetectedNotes(result.notes);
          setConfidence(result.confidence);
          setRecognitionStatus(
            result.notes.length ? 'Live result' : 'No held notes',
          );
        } catch (error) {
          if (!controller.signal.aborted) {
            setRecognitionStatus(
              error instanceof Error
                ? error.message
                : 'Replay service unavailable',
            );
          }
        }
      };
      void runReplay();
      return () => controller.abort();
    }

    const frames: string[] = [];
    let requestActive = false;

    const timer = window.setInterval(async () => {
      if (requestActive) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (
        !video ||
        !canvas ||
        video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
      ) {
        return;
      }
      const context = canvas.getContext('2d');
      if (!context || !video.videoWidth || !video.videoHeight) return;

      const sourceX = video.videoWidth * 0.06;
      const sourceWidth = video.videoWidth * 0.88;
      const sourceHeight = sourceWidth / (50 / 9);
      const sourceY = (video.videoHeight - sourceHeight) / 2;
      context.drawImage(
        video,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      frames.push(canvas.toDataURL('image/jpeg', 0.72).split(',')[1]);
      if (frames.length < 25) return;

      const batch = frames.splice(0, 25);
      requestActive = true;
      setRecognitionStatus('Analyzing one second');
      try {
        const result = await inferFrames(batch, controller.signal);
        setDetectedNotes(result.notes);
        setConfidence(result.confidence);
        setRecognitionStatus(
          result.notes.length ? 'Live result' : 'No held notes',
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setRecognitionStatus(
            error instanceof Error
              ? error.message
              : 'Recognition service unavailable',
          );
        }
      } finally {
        requestActive = false;
      }
    }, 40);

    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [cameraActive, demoMode]);

  const startCamera = async () => {
    setCameraError(null);
    setDemoMode(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setRecognitionStatus('Collecting 25 frames');
    } catch {
      setCameraError(
        'Camera access failed. Check browser permission and try again.',
      );
    }
  };

  return (
    <main className="min-h-screen overflow-hidden bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_15%_0%,rgb(245_158_11/13%),transparent_38%),radial-gradient(circle_at_90%_15%,rgb(45_212_191/10%),transparent_32%)]" />

      <header className="relative border-b border-white/8 bg-black/20 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-amber-400 text-zinc-950 shadow-[0_8px_30px_rgb(245_158_11/25%)]">
              <Music2 className="size-5" />
            </span>
            <div>
              <p className="font-heading text-lg font-semibold tracking-tight">
                Pianopal
              </p>
              <p className="text-xs text-muted-foreground">
                Camera chord studio
              </p>
            </div>
          </div>
        </div>
      </header>

      <div
        className={
          liveCameraEnabled
            ? 'relative mx-auto grid max-w-7xl gap-5 px-5 py-5 sm:px-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.85fr)] lg:py-8'
            : 'relative mx-auto max-w-4xl px-5 py-5 sm:px-8 lg:py-12'
        }
      >
        {liveCameraEnabled ? (
          <Card className="border-white/8 bg-card/80 py-0 shadow-2xl backdrop-blur">
            <CardHeader className="border-b border-white/8 py-4">
              <CardTitle className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Camera className="size-4 text-amber-300" />
                  Live chord camera
                </span>
                <Badge
                  variant="outline"
                  className="border-white/10 text-muted-foreground"
                >
                  {demoMode
                    ? 'Replay active'
                    : cameraActive
                      ? 'Camera ready'
                      : 'Camera off'}
                </Badge>
              </CardTitle>
              <CardDescription>
                {demoMode
                  ? 'Deterministic integration replay using a synthetic keyboard fixture.'
                  : 'Place the phone above the keyboard, then align the keys inside the guide.'}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-0">
              <div className="relative aspect-video min-h-72 overflow-hidden bg-zinc-950">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={
                    demoMode
                      ? 'hidden'
                      : 'absolute inset-0 size-full object-cover'
                  }
                />
                {demoMode ? (
                  <Image
                    src="/demo-keyboard.jpg"
                    alt="Synthetic keyboard fixture"
                    fill
                    priority
                    unoptimized
                    sizes="(min-width: 1024px) 60vw, 100vw"
                    className="object-cover"
                  />
                ) : null}
                <canvas
                  ref={canvasRef}
                  width="800"
                  height="144"
                  className="hidden"
                />

                {!cameraActive ? (
                  <div className="absolute inset-0 grid place-items-center p-8 text-center">
                    <div>
                      <span className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl border border-white/10 bg-white/5 text-zinc-400">
                        <CameraOff className="size-7" />
                      </span>
                      <p className="font-medium text-zinc-200">
                        Your keyboard will appear here
                      </p>
                      <p className="mt-1 max-w-sm text-sm text-zinc-500">
                        Video stays on this device unless local recognition is
                        enabled.
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="pointer-events-none absolute inset-x-[6%] top-1/2 aspect-[50/9] -translate-y-1/2 rounded-lg border-2 border-amber-300/80 shadow-[0_0_0_999px_rgb(0_0_0/18%)]">
                  <span className="absolute -left-0.5 -top-0.5 size-4 border-l-2 border-t-2 border-white" />
                  <span className="absolute -right-0.5 -top-0.5 size-4 border-r-2 border-t-2 border-white" />
                  <span className="absolute -bottom-0.5 -left-0.5 size-4 border-b-2 border-l-2 border-white" />
                  <span className="absolute -bottom-0.5 -right-0.5 size-4 border-b-2 border-r-2 border-white" />
                </div>

                <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-white/10 bg-black/65 px-3 py-2 text-xs text-zinc-300 backdrop-blur">
                  <ScanLine className="size-4 text-amber-300" />
                  Align the full keyboard inside the frame
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 p-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Detected chord
                  </p>
                  <div className="mt-1 flex items-baseline gap-3">
                    <strong
                      data-testid="detected-chord"
                      className="font-heading text-3xl tracking-tight text-zinc-300"
                    >
                      {detectedChord?.name ??
                        (detectedNotes.length ? '?' : '--')}
                    </strong>
                    {detectedChord?.displayName ? (
                      <span className="text-sm text-muted-foreground">
                        {detectedChord.displayName}
                      </span>
                    ) : null}
                    <span className="text-sm text-muted-foreground">
                      {recognitionStatus}
                    </span>
                  </div>
                  {detectedNames.length ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {detectedNames.map((name) => (
                        <Badge
                          key={name}
                          data-testid={`detected-note-${name}`}
                          className="bg-teal-300/12 text-teal-100"
                        >
                          {name}
                        </Badge>
                      ))}
                      <span className="self-center text-xs text-muted-foreground">
                        {Math.round(confidence * 100)}% model confidence
                      </span>
                    </div>
                  ) : null}
                </div>
                {cameraActive ? (
                  <Button variant="outline" size="lg" onClick={stopCamera}>
                    <CameraOff /> {demoMode ? 'Stop replay' : 'Stop camera'}
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="bg-amber-400 text-zinc-950 hover:bg-amber-300"
                    onClick={startCamera}
                  >
                    <Camera /> Start camera
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ) : null}

        <section className="flex flex-col gap-5">
          <Card className="border-white/8 bg-card/80 shadow-xl backdrop-blur">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-4 text-teal-300" />
                Chord explorer
              </CardTitle>
              <CardDescription>
                Type a chord name or build one from keys.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-5">
                <label className="block" htmlFor="chord-name">
                  <span className="mb-2 block text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Chord name
                  </span>
                  <div className="relative">
                    {chordCompletion ? (
                      <span
                        aria-hidden="true"
                        data-testid="chord-autocomplete"
                        className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-lg font-semibold text-muted-foreground/40"
                      >
                        <span className="text-foreground">{chordQuery}</span>
                        {chordCompletion.slice(chordQuery.length)}
                      </span>
                    ) : null}
                    <Input
                      id="chord-name"
                      value={chordQuery}
                      onChange={(event) =>
                        handleChordNameChange(event.target.value)
                      }
                      onFocus={() => setChordInputFocused(true)}
                      onBlur={() => setChordInputFocused(false)}
                      onKeyDown={(event) => {
                        if (event.key === 'Tab' && chordCompletion) {
                          event.preventDefault();
                          handleChordNameChange(chordCompletion);
                        }
                      }}
                      placeholder="Try Fadd9, Dm7, C/E or G9"
                      className={`relative z-10 h-12 border-white/10 bg-transparent px-4 text-lg font-semibold focus-visible:border-amber-300 focus-visible:ring-amber-300/20 ${chordCompletion ? 'text-transparent caret-foreground' : ''}`}
                      aria-invalid={Boolean(chordQuery.trim() && !selectedChord)}
                      suppressHydrationWarning
                    />
                  </div>
                </label>

                <PianoKeyboard
                  activeNotes={selectedKeys}
                  ariaLabel="Piano keyboard"
                  interactive
                  onToggleNote={toggleSelectedKey}
                  showNoteNames={showNoteNames}
                />
                {selectedChord ? (
                  <div className="min-h-48 rounded-xl border border-white/8 bg-black/15 p-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-heading text-4xl font-semibold tracking-tight">
                            {selectedChord.name}
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground hover:text-foreground"
                            aria-label={`Play ${selectedChord.name}`}
                            onClick={() => playChord(selectedKeys)}
                          >
                            <Volume2 className="size-4" />
                          </Button>
                        </div>
                        {selectedChord.displayName ? (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {selectedChord.displayName}
                          </p>
                        ) : null}
                        {midiAnalysis?.confidence === 'likely' ? (
                          <p className="mt-2 max-w-xl text-sm text-amber-200/80">
                            Likely voicing. Missing chord tone: {midiAnalysis.omittedNotes.join(' and ')}.
                            Add it to confirm this chord.
                          </p>
                        ) : null}
                      </div>
                      <div />
                    </div>
                    {baseChord && !baseChord.name.includes('/') ? (
                      <div className="mt-4">
                        <span className="mb-2 block text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                          Inversion
                        </span>
                        <ToggleGroup
                          multiple={false}
                          value={[String(selectedInversion)]}
                          onValueChange={(value) => {
                            const nextValue = value[0];
                            if (nextValue) {
                              const nextInversion = Number(nextValue);
                              setSelectedInversion(nextInversion);
                              const nextKeys =
                                inversions[nextInversion]?.midiNotes ?? selectedKeys;
                              selectedKeysRef.current = nextKeys;
                              setSelectedKeys(nextKeys);
                            }
                          }}
                          variant="outline"
                          size="sm"
                          spacing={0}
                          className="grid w-full grid-cols-4 sm:grid-cols-7"
                        >
                          {inversions.map((_, index) => (
                            <ToggleGroupItem
                              key={index}
                              value={String(index)}
                              aria-label={inversionName(index)}
                              className="min-w-0 px-1 text-xs"
                            >
                              {inversionName(index)
                                .replace(' position', '')
                                .replace(' inversion', '')}
                            </ToggleGroupItem>
                          ))}
                        </ToggleGroup>
                      </div>
                    ) : null}
                    {selectedTheory ? (
                      <div className="mt-5 grid gap-2 rounded-lg border border-teal-300/12 bg-teal-300/5 p-3 text-sm">
                        <p className="text-xs font-medium uppercase tracking-[0.14em] text-teal-200/80">
                          Music theory
                        </p>
                        <p className="text-muted-foreground">
                          <span className="font-medium text-foreground">Structure:</span>{' '}
                          {selectedTheory.formula}
                        </p>
                        <p className="text-muted-foreground">
                          <span className="font-medium text-foreground">Character:</span>{' '}
                          {selectedTheory.character}
                        </p>
                        <p className="text-muted-foreground">
                          <span className="font-medium text-foreground">Voicing:</span>{' '}
                          {selectedTheory.voicing}
                        </p>
                        <p className="text-muted-foreground">
                          <span className="font-medium text-foreground">History:</span>{' '}
                          {selectedTheory.history}
                        </p>
                        <p className="text-muted-foreground">
                          <span className="font-medium text-foreground">Common use:</span>{' '}
                          {selectedTheory.commonUse}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : hasChordQuery ? (
                  <div
                    role="alert"
                    className="flex min-h-48 items-start gap-3 rounded-xl border border-white/8 bg-black/15 p-4"
                  >
                    <CircleAlert className="mt-0.5 shrink-0 text-red-500" />
                    <div>
                      <p className="font-medium text-foreground">
                        Chord not recognized
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Try Fadd9, Dm7, C/E, G9, or another common chord symbol.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="min-h-48 rounded-xl border border-white/8 bg-black/15 p-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          Symbol
                        </p>
                        <p className="mt-1 font-heading text-4xl font-semibold tracking-tight text-muted-foreground/60">
                          Symbol
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Name
                        </p>
                      </div>
                    </div>
                    <div className="mt-4">
                      <span className="mb-2 block text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Inversion
                      </span>
                      <ToggleGroup
                        multiple={false}
                        value={[]}
                        variant="outline"
                        size="sm"
                        spacing={0}
                        className="grid w-full grid-cols-4 sm:grid-cols-3"
                      >
                        {[0, 1, 2].map((index) => (
                          <ToggleGroupItem
                            key={index}
                            value={String(index)}
                            disabled
                            className="min-w-0 px-1 text-xs"
                          >
                            {inversionName(index)
                              .replace(' position', '')
                              .replace(' inversion', '')}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </div>
                  </div>
                )}

              </div>
            </CardContent>
          </Card>
        </section>
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground/70">
        Piano samples: <a className="underline underline-offset-2" href="https://github.com/sfzinstruments/SalamanderGrandPiano" target="_blank" rel="noreferrer">Salamander Grand Piano V3</a> by Alexander Holm, CC BY 3.0.
      </p>

      {cameraError ? (
        <div className="fixed inset-x-5 bottom-5 z-20 mx-auto max-w-xl">
          <Alert variant="destructive" className="bg-zinc-950 shadow-2xl">
            <CircleAlert />
            <AlertTitle>Camera unavailable</AlertTitle>
            <AlertDescription>{cameraError}</AlertDescription>
          </Alert>
        </div>
      ) : null}
    </main>
  );
}
