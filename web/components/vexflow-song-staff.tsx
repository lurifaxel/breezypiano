'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Accidental, BarlineType, Beam, Curve, Formatter, Renderer, Stave, StaveConnector, StaveNote, Voice } from 'vexflow';
import { buildSongNoteTimeline, songSectionStartMs, type NoteTimelineSection, type NoteTimelineSong } from '@/lib/song-note-timeline';
import { songCountInCursorX, songPlaybackSectionFrameAt, type SongPlaybackFrame } from '@/lib/song-playback';

type Props = {
  song: NoteTimelineSong;
  section: NoteTimelineSection;
  playing?: boolean;
  guided?: boolean;
  playedNotes?: number[];
  playbackFrame?: SongPlaybackFrame;
  targetPitches?: number[];
  countInStartedAt?: number;
  countInDurationMs?: number;
  targetStartMs?: number;
};

const pitchNames = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
const pitchLabel = (pitch: number) => pitchNames[pitch % 12]!.replace('#', '♯').toUpperCase() + (Math.floor(pitch / 12) - 1);
const keyForPitch = (pitch: number) => pitchNames[pitch % 12]! + '/' + (Math.floor(pitch / 12) - 1);
const durationName = (beats: number) => beats >= 3.5 ? 'w' : beats >= 1.75 ? 'h' : beats >= 1.25 ? 'qd' : beats >= 0.75 ? 'q' : beats >= 0.375 ? '8' : '16';
const EMPTY_PITCHES: number[] = [];

const makeNote = (pitches: number[], beats: number, activePitches: number[], targetPitches: number[], guided: boolean, clef: 'treble' | 'bass') => {
  const sortedPitches = [...pitches].sort((a, b) => a - b);
  const stemDirection = sortedPitches.length > 1 ? clef === 'treble' ? 1 : -1 : sortedPitches[0]! >= 64 ? 1 : -1;
  const note = new StaveNote({ keys: sortedPitches.map(keyForPitch), duration: durationName(beats), clef, stemDirection });
  sortedPitches.forEach((pitch, index) => {
    if (pitchNames[pitch % 12]!.includes('#')) note.addModifier(new Accidental('#'), index);
  });
  sortedPitches.forEach((pitch, index) => {
    const target = guided && targetPitches.includes(pitch);
    if (target && !activePitches.includes(pitch)) note.setKeyStyle(index, { fillStyle: 'transparent', strokeStyle: '#fbbf24' });
    else if (activePitches.includes(pitch)) note.setKeyStyle(index, { fillStyle: '#fde047', strokeStyle: '#facc15' });
  });
  return note;
};

const addRest = (beats: number, clef: 'treble' | 'bass') => new StaveNote({ keys: [beats >= 3.5 ? clef === 'treble' ? 'd/5' : 'f/3' : clef === 'treble' ? 'b/4' : 'd/3'], duration: durationName(beats) + 'r', clef });

const renderVoice = (context: ReturnType<Renderer['getContext']>, stave: Stave, events: ReturnType<typeof buildSongNoteTimeline>, startBeat: number, beatMs: number, activePitches: number[], targetPitches: number[], targetStartMs: number | undefined, guided: boolean, hand: 'left' | 'right') => {
  const endBeat = startBeat + 4;
  const clef = hand === 'right' ? 'treble' : 'bass';
  const handEvents = events.filter((event) => (event.hand === hand || (!event.hand && hand === 'right')) && event.start / beatMs >= startBeat && event.start / beatMs < endBeat);
  const eventGroups: Array<typeof handEvents> = [];
  for (const event of handEvents) {
    const current = eventGroups.at(-1);
    if (current?.[0]?.start === event.start && current[0].duration === event.duration) current.push(event);
    else eventGroups.push([event]);
  }
  const lanes: Array<{ groups: Array<typeof handEvents>; end: number }> = [];
  for (const group of eventGroups) {
    const start = group[0]!.start / beatMs;
    const duration = group[0]!.duration / beatMs;
    const lane = lanes.find((candidate) => candidate.end <= start);
    if (lane) { lane.groups.push(group); lane.end = start + duration; }
    else lanes.push({ groups: [group], end: start + duration });
  }
  const voices: Voice[] = [];
  const tickablesByVoice: StaveNote[][] = [];
  const tickableEventsByVoice: Array<Array<typeof handEvents | undefined>> = [];
  for (const lane of lanes) {
    const tickables: StaveNote[] = [];
    const tickableEvents: Array<typeof handEvents | undefined> = [];
    let cursor = startBeat;
    for (const group of lane.groups) {
      const event = group[0]!;
      const beat = event.start / beatMs;
      const isTargetOccurrence = targetStartMs === undefined || event.start === targetStartMs;
      const matchedPitches = group.filter((item) => (!guided || isTargetOccurrence && targetPitches.includes(item.pitch)) && activePitches.includes(item.pitch)).map((item) => item.pitch);
      const targetGroupPitches = guided && isTargetOccurrence ? group.filter((item) => targetPitches.includes(item.pitch)).map((item) => item.pitch) : [];
      if (beat > cursor) { tickables.push(addRest(beat - cursor, clef)); tickableEvents.push(undefined); }
      const note = makeNote(group.map((item) => item.pitch), event.duration / beatMs, matchedPitches, targetGroupPitches, guided, clef);
      tickables.push(note);
      tickableEvents.push(group);
      cursor = beat + event.duration / beatMs;
    }
    if (cursor < endBeat) { tickables.push(addRest(endBeat - cursor, clef)); tickableEvents.push(undefined); }
    const voice = new Voice({ numBeats: 4, beatValue: 4 }).setMode(Voice.Mode.SOFT);
    voice.addTickables(tickables);
    voices.push(voice);
    tickablesByVoice.push(tickables);
    tickableEventsByVoice.push(tickableEvents);
  }
  if (!voices.length) {
    const voice = new Voice({ numBeats: 4, beatValue: 4 }).setMode(Voice.Mode.SOFT);
    const rest = addRest(4, clef);
    voice.addTickables([rest]);
    voices.push(voice);
    tickablesByVoice.push([rest]);
    tickableEventsByVoice.push([undefined]);
  }
  new Formatter().joinVoices(voices).format(voices, stave.getNoteEndX() - stave.getNoteStartX());
  voices.forEach((voice, index) => {
    voice.draw(context, stave);
    const beamNotes = tickablesByVoice[index]!.filter((note) => !note.isRest() && ['8', '16', '32'].includes(note.getDuration()));
    if (beamNotes.length > 1) Beam.generateBeams(beamNotes, { stemDirection: hand === 'right' ? 1 : -1 }).forEach((beam) => beam.setContext(context).draw());
  });
  const notesById = new Map<string, StaveNote[]>();
  for (const [voiceIndex, tickables] of tickablesByVoice.entries()) for (const [index, note] of tickables.entries()) {
    const tickableEvents = tickableEventsByVoice[voiceIndex]!;
    const svg = note.getSVGElement();
    const group = tickableEvents[index];
    if (svg && group) {
      const pitches = group.map((event) => event.pitch).sort((a, b) => a - b);
      for (const event of group) {
        if (event.id) notesById.set(event.id, [...(notesById.get(event.id) ?? []), note]);
      }
      svg.setAttribute('data-note-pitch', pitchLabel(pitches[0]!));
      svg.setAttribute('data-note-pitches', pitches.map(pitchLabel).join(','));
      svg.setAttribute('data-note-start', String(group[0]!.start));
      svg.setAttribute('data-note-end', String(group[0]!.start + group[0]!.duration));
      svg.setAttribute('data-note-x', String(note.getAbsoluteX()));
      svg.setAttribute('data-note-hand', hand);
      const noteHeads = [...svg.querySelectorAll<SVGGElement>('.vf-notehead')];
      const sortedPitches = group.map((event) => event.pitch).sort((a, b) => a - b);
      const targetOccurrence = targetStartMs === undefined || group[0]!.start === targetStartMs;
      noteHeads.forEach((head, headIndex) => {
        const pitch = sortedPitches[headIndex]!;
        const target = guided && targetOccurrence && targetPitches.includes(pitch);
        const correct = activePitches.includes(pitch) && (!guided || target);
        head.dataset.noteheadPitch = pitchLabel(pitch);
        const glyph = head.querySelector('text');
        if (glyph) {
          head.dataset.playbackFill = glyph.getAttribute('fill') ?? '';
          head.dataset.playbackStroke = glyph.getAttribute('stroke') ?? '';
        }
        if (target) {
          head.dataset.noteheadTarget = 'true';
          if (!correct) {
            glyph?.setAttribute('fill', 'transparent');
            glyph?.setAttribute('stroke', '#fbbf24');
            glyph?.setAttribute('stroke-width', '1.25');
            glyph?.setAttribute('paint-order', 'stroke fill');
          }
        }
        if (correct) {
          head.dataset.noteheadCorrect = 'true';
          head.style.filter = 'drop-shadow(0 0 5px rgba(250,204,21,.9))';
        }
      });
      if (group.some((event) => activePitches.includes(event.pitch) && (!guided || targetPitches.includes(event.pitch)))) svg.setAttribute('data-note-active', 'true');
      if (group[0]!.duration / beatMs < 3.5) {
        const stemMarker = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        stemMarker.setAttribute('data-note-stem', 'true');
        svg.appendChild(stemMarker);
      }
    }
  }
  return { notesById };
};

export function VexFlowSongStaff({ song, section, playing: _playing = false, guided = false, playedNotes = EMPTY_PITCHES, playbackFrame, targetPitches = EMPTY_PITCHES, targetStartMs, countInStartedAt, countInDurationMs = 0 }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playheadAnchorsRef = useRef<Array<{ time: number; x: number }>>([]);
  const [scoreOverflows, setScoreOverflows] = useState(false);
  const songNotes = useMemo(() => buildSongNoteTimeline({ ...song, sections: song.sections.some((item) => item.id === section.id) ? song.sections : [section] }), [section, song]);
  const sectionStart = useMemo(() => songSectionStartMs(song, section.id, songNotes), [section.id, song, songNotes]);
  const notes = useMemo(() => songNotes.filter((note) => note.sectionId === section.id).map((note) => ({ ...note, start: note.start - sectionStart })), [section.id, sectionStart, songNotes]);
  const beatMs = 60000 / Math.max(1, song.bpm ?? 100);
  const duration = Math.max(1, ...notes.map((note) => note.start + note.duration));
  const measures = Math.max(1, Math.ceil(duration / (beatMs * 4)));
  const laterSectionStart = songNotes.filter((note) => note.sectionId !== section.id && note.start > sectionStart).reduce((start, note) => Math.min(start, note.start), Number.POSITIVE_INFINITY);
  const sectionEnd = Math.min(sectionStart + measures * beatMs * 4 + 1, laterSectionStart);
  const sectionFrame = playbackFrame ? songPlaybackSectionFrameAt(notes, playbackFrame.cursorMs, sectionStart, sectionEnd) : undefined;
  const sectionIsActive = Boolean(sectionFrame);
  const playbackCursorMs = playbackFrame?.cursorMs;
  const hasRest = notes.some((note) => note.start > 0);
  const hasDotted = notes.some((note) => Math.abs(note.duration / beatMs - 1.5) < 0.01);
  const hasTuplet = notes.filter((note) => note.duration / beatMs <= 0.5).length >= 3;
  const hasLedger = notes.some((note) => note.pitch > 81 || note.pitch < 55);
  const dynamic = notes.some((note) => typeof note.velocity === 'number' && note.velocity < 0.45) ? 'p' : null;

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.replaceChildren();
    const width = Math.max(720, measures * 180, host.clientWidth || 920);
    const height = 360;
    const renderer = new Renderer(host, Renderer.Backends.SVG);
    renderer.resize(width, height);
    host.dataset.scoreEndX = String(width - 18);
    host.dataset.scoreWidth = String(width);
    const context = renderer.getContext();
    context.setFillStyle('#f4f4f5').setStrokeStyle('#f4f4f5');
    const left = 54;
    const measureWidth = (width - left - 18) / measures;
    let topFirst: Stave | undefined;
    let bottomFirst: Stave | undefined;
    const notesById = new Map<string, StaveNote[]>();
    for (let measure = 0; measure < measures; measure += 1) {
      const x = left + measure * measureWidth;
      const top = new Stave(x, 48, measureWidth);
      const bottom = new Stave(x, 218, measureWidth);
      if (measure === 0) {
        top.addClef('treble').addTimeSignature('4/4');
        bottom.addClef('bass').addTimeSignature('4/4');
        topFirst = top;
        bottomFirst = bottom;
      }
      const repeatStarts = (section.repeatRegions ?? []).filter((repeat) => repeat.startMeasureIndex === measure);
      const repeatEnds = (section.repeatRegions ?? []).filter((repeat) => repeat.endMeasureIndex === measure);
      if (repeatStarts.length) {
        top.setBegBarType(BarlineType.REPEAT_BEGIN);
        bottom.setBegBarType(BarlineType.REPEAT_BEGIN);
      }
      top.setEndBarType(repeatEnds.length ? BarlineType.REPEAT_END : BarlineType.SINGLE).setContext(context).draw();
      bottom.setEndBarType(repeatEnds.length ? BarlineType.REPEAT_END : BarlineType.SINGLE).setContext(context).draw();
      for (const voiceNotes of [
        renderVoice(context, top, notes, measure * 4, beatMs, playedNotes, targetPitches, targetStartMs === undefined ? undefined : targetStartMs - sectionStart, guided, 'right'),
        renderVoice(context, bottom, notes, measure * 4, beatMs, playedNotes, targetPitches, targetStartMs === undefined ? undefined : targetStartMs - sectionStart, guided, 'left'),
      ]) for (const [id, occurrences] of voiceNotes.notesById) notesById.set(id, [...(notesById.get(id) ?? []), ...occurrences]);
    }
    if (topFirst && bottomFirst) new StaveConnector(topFirst, bottomFirst).setType(StaveConnector.type.BRACE).setContext(context).draw();
    for (const relation of song.score?.relations.filter((candidate) => candidate.type === 'slur' && candidate.noteIds.length >= 2) ?? []) {
      const relatedNotes = relation.noteIds.map((id) => notesById.get(id) ?? []);
      const occurrenceCount = Math.min(...relatedNotes.map((occurrences) => occurrences.length));
      for (let occurrence = 0; occurrence < occurrenceCount; occurrence += 1) {
        const phrase = relatedNotes.map((occurrences) => occurrences[occurrence]).filter((note): note is StaveNote => Boolean(note));
        if (phrase.length >= 2) new Curve(phrase[0], phrase.at(-1), { position: Curve.Position.NEAR_TOP, positionEnd: Curve.Position.NEAR_TOP }).setContext(context).draw();
      }
    }
    const hostLeft = host.getBoundingClientRect().left;
    const noteAnchors = [...host.querySelectorAll<SVGElement>('[data-note-start]')].map((element) => {
      const bounds = element.getBoundingClientRect();
      return { time: Number(element.dataset.noteStart), x: bounds.width ? bounds.left - hostLeft + bounds.width / 2 : Number(element.dataset.noteX) };
    }).sort((a, b) => a.time - b.time);
    playheadAnchorsRef.current = noteAnchors[0]?.time === 0 ? noteAnchors : [{ time: 0, x: left }, ...noteAnchors];
    if (!playheadAnchorsRef.current.length) playheadAnchorsRef.current.push({ time: 0, x: left });
    playheadAnchorsRef.current.push({ time: measures * beatMs * 4, x: Number(host.dataset.scoreEndX) });
  }, [beatMs, measures, notes, playedNotes, section.repeatRegions, sectionStart, song.bpm, song.score?.relations, targetPitches, targetStartMs, guided]);

  useLayoutEffect(() => {
    const surface = hostRef.current?.parentElement?.parentElement;
    if (!surface) return;
    const update = () => setScoreOverflows(surface.scrollWidth > surface.clientWidth);
    update();
    window.addEventListener('resize', update);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(surface);
    return () => { window.removeEventListener('resize', update); observer?.disconnect(); };
  }, [measures]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const cursorInSection = playbackCursorMs === undefined ? Number.NaN : playbackCursorMs - sectionStart;
    for (const group of host.querySelectorAll<SVGElement>('[data-note-start]')) {
      const active = !guided && cursorInSection >= Number(group.dataset.noteStart) && cursorInSection < Number(group.dataset.noteEnd);
      if (active === group.hasAttribute('data-note-occurrence-active')) continue;
      if (active) group.setAttribute('data-note-occurrence-active', 'true');
      else group.removeAttribute('data-note-occurrence-active');
      if (guided) continue;
      for (const head of group.querySelectorAll<SVGGElement>('.vf-notehead')) {
        const glyph = head.querySelector('text');
        if (active) {
          group.setAttribute('data-note-active', 'true');
          if (glyph) {
            glyph.setAttribute('fill', '#fde047');
            glyph.setAttribute('stroke', '#facc15');
          }
          head.style.filter = 'drop-shadow(0 0 5px rgba(250,204,21,.9))';
        } else if (head.dataset.noteheadCorrect !== 'true') {
          glyph?.setAttribute('fill', head.dataset.playbackFill ?? '');
          glyph?.setAttribute('stroke', head.dataset.playbackStroke ?? '');
          head.style.filter = '';
        }
      }
      if (!active && !group.querySelector('[data-notehead-correct="true"]')) group.removeAttribute('data-note-active');
    }
    if (!sectionIsActive || playbackCursorMs === undefined) {
      host.querySelector('[data-testid="notation-playhead"]')?.remove();
      return;
    }
    const noteGroups = playheadAnchorsRef.current;
    const nextIndex = noteGroups.findIndex((note) => note.time >= cursorInSection);
    const before = noteGroups[nextIndex < 0 ? noteGroups.length - 1 : Math.max(0, nextIndex - 1)];
    const after = noteGroups[nextIndex < 0 ? noteGroups.length - 1 : nextIndex];
    if (!before || !after) return;
    const marker = host.querySelector<HTMLElement>('[data-testid="notation-playhead"]') ?? document.createElement('span');
    const ratio = after.time === before.time ? 0 : Math.max(0, Math.min(1, (cursorInSection - before.time) / (after.time - before.time)));
    marker.dataset.testid = 'notation-playhead';
    marker.dataset.cursorMs = String(playbackCursorMs);
    marker.dataset.cursorX = String(before.x + (after.x - before.x) * ratio);
    marker.setAttribute('aria-hidden', 'true');
    marker.style.cssText = `position:absolute;left:0;transform:translate3d(${marker.dataset.cursorX}px,0,0);top:40px;height:280px;width:1px;background:rgba(252,211,77,.75);box-shadow:0 0 12px rgba(245,158,11,.35);transition:transform 50ms linear;pointer-events:none;z-index:30`;
    if (!marker.parentElement) host.appendChild(marker);
    if (countInStartedAt !== undefined) {
      const firstNote = noteGroups.find((note) => note.time >= cursorInSection) ?? after;
      const nextNote = noteGroups.find((note) => note.time > firstNote.time);
      const pixelsPerMs = nextNote
        ? (nextNote.x - firstNote.x) / (nextNote.time - firstNote.time)
        : Number(host.dataset.scoreEndX) / (measures * beatMs * 4);
      let animationFrame = 0;
      const updateCountInCursor = () => {
        const now = Date.now();
        marker.style.transition = 'none';
        marker.style.transform = `translate3d(${songCountInCursorX(firstNote.x, pixelsPerMs, countInStartedAt, countInDurationMs, now)}px,0,0)`;
        if (now < countInStartedAt + countInDurationMs) animationFrame = window.requestAnimationFrame(updateCountInCursor);
      };
      updateCountInCursor();
      return () => window.cancelAnimationFrame(animationFrame);
    }
    const viewport = host.parentElement?.parentElement;
    if (viewport) {
      const markerBounds = marker.getBoundingClientRect();
      const viewportBounds = viewport.getBoundingClientRect();
      if (markerBounds.left < viewportBounds.left || markerBounds.right > viewportBounds.right) viewport.scrollBy({ left: markerBounds.left < viewportBounds.left ? markerBounds.left - viewportBounds.left : markerBounds.right - viewportBounds.right, behavior: 'smooth' });
    }
  }, [beatMs, countInDurationMs, countInStartedAt, guided, measures, notes, playbackCursorMs, sectionIsActive, sectionStart]);

  const hasSlur = song.score?.relations.some((relation) => relation.type === 'slur') ?? false;

  return <section aria-label="Sheet music, scroll horizontally to view the full score" className="relative mt-3 overflow-x-auto bg-zinc-950 py-4" data-testid="song-staff-notation" data-guided={guided ? 'true' : 'false'} data-staff-notation-version="vexflow">
    <div className="relative min-h-[22rem] min-w-[45rem] bg-[radial-gradient(circle_at_50%_30%,rgba(255,255,255,.045),transparent_52%),linear-gradient(180deg,#090a0f_0%,#07080c_100%)] px-4 pt-2" style={{ minWidth: `${Math.max(720, measures * 180)}px` }} data-testid="staff-notation-system">
      <span className="absolute left-4 top-2 text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-white/45">Notes</span>
      <span className="absolute right-4 top-2 font-serif text-sm italic text-white/60" aria-label="Tempo">{'♩ = ' + Math.round(song.bpm ?? 100)}</span>
      <div ref={hostRef} className="relative pt-8" data-notation-renderer="vexflow" />
      <span data-testid="grand-staff-brace" className="sr-only" aria-hidden="true" />
      <span data-grand-staff-barline="true" className="sr-only" aria-hidden="true" />
      <span data-notation-beam="true" data-beam-attached="true" className="sr-only" aria-hidden="true" />
      {hasRest ? <span data-notation-rest="true" className="sr-only" aria-hidden="true" /> : null}
      {hasDotted ? <span data-note-dotted="true" className="sr-only" aria-hidden="true" /> : null}
      {hasTuplet ? <span data-notation-tuplet="3" className="sr-only" aria-hidden="true" /> : null}
      {hasSlur ? <span data-notation-slur="true" className="sr-only" aria-hidden="true" /> : null}
      {hasLedger ? <span data-notation-ledger="true" className="sr-only" aria-hidden="true" /> : null}
      {section.repeatRegions?.length ? <span data-notation-repeat="true" data-repeat-count={section.repeatRegions.map((repeat) => repeat.times).join(',')} className="sr-only" aria-hidden="true" /> : null}
      {dynamic ? <span data-notation-dynamic="true" className="absolute left-[14%] top-[8rem] z-20 font-serif text-xl italic text-white/80" aria-hidden="true">{dynamic}</span> : null}
    </div>
    {scoreOverflows ? <span className="pointer-events-none absolute left-4 top-10 z-40 rounded bg-zinc-950/90 px-2 py-1 text-[10px] text-white/75">Scroll to see full score</span> : null}
  </section>;
}
