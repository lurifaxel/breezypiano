import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties } from 'react';
import { expect, userEvent, waitFor } from 'storybook/test';
import { applyAppearanceTheme } from '../lib/appearance-theme';
import { normalizeScoreDraft, SCORE_TICKS_PER_QUARTER } from '../lib/score-graph';
import { enabledSongViewModes, songViewFeatures } from '../lib/song-view-features';
import { ChordExplorer } from './chord-explorer';

type SongFixture = {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  sections: Array<{
    id: string;
    name: string;
    progression: string;
    midiSequences?: Array<Array<{ pitch: number; start: number; duration: number }>>;
    lyrics?: string;
    chordRowBreaks?: number[];
    chordGroups?: { left: number[]; right: number[] };
    chordTimings?: Array<{ startTick: number; durationTicks: number }>;
    repeatRegions?: Array<{ id: string; startMeasureIndex: number; endMeasureIndex: number; times: number }>;
  }>;
};

type SongSectionOptions = Pick<
  SongFixture['sections'][number],
  'chordRowBreaks' | 'chordGroups' | 'chordTimings' | 'repeatRegions' | 'lyrics' | 'midiSequences'
>;

const song = (
  progression: string,
  options: SongSectionOptions = {},
): SongFixture => ({
  id: 'storybook-song',
  title: 'Autumn Leaves',
  artist: 'Joseph Kosma',
  bpm: 84,
  sections: [{ id: 'verse', name: 'Verse', progression, chordGroups: { left: [], right: [] }, ...options }],
});

const resetStoryData = async (fixture?: SongFixture | SongFixture[], activeView: 'songs' | 'pinned' | 'chord-explorer' | 'songs-create' = 'songs', pinnedChords: string[] = []) => {
  await new Promise<void>((resolve) => {
    const request = window.indexedDB.deleteDatabase('breezypiano-browser-data');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  window.localStorage.clear();
  window.sessionStorage.clear();
  const fixtures = fixture ? Array.isArray(fixture) ? fixture : [fixture] : [];
  if (fixtures.length) window.localStorage.setItem('breezypiano-songs', JSON.stringify(fixtures));
  if (pinnedChords.length) window.localStorage.setItem('breezypiano-pinned-chords', JSON.stringify(pinnedChords));
  window.sessionStorage.setItem(
    'breezypiano-navigation',
    JSON.stringify({
      activeView,
      selectedSongId: activeView === 'songs' ? fixtures[0]?.id ?? null : null,
      settingsReturnView: 'songs',
    }),
  );
};

const restoreDragImageStoryState = () => {
  const previousTheme = window.localStorage.getItem('breezypiano-theme');
  const previousDataTheme = document.documentElement.dataset.theme;
  const previouslyDark = document.documentElement.classList.contains('dark');
  return () => {
    document.querySelector('[data-chord-drag-image]')?.remove();
    if (previousTheme === null) window.localStorage.removeItem('breezypiano-theme');
    else window.localStorage.setItem('breezypiano-theme', previousTheme);
    if (previousDataTheme === undefined) delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = previousDataTheme;
    document.documentElement.classList.toggle('dark', previouslyDark);
  };
};

const resetDragStoryData = async (fixture: SongFixture) => {
  const restoreState = restoreDragImageStoryState();
  await resetStoryData(fixture);
  return restoreState;
};

const waitForLane = async (canvasElement: HTMLElement) => {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const lane = canvasElement.querySelector<HTMLElement>('[data-chord-lane]');
    const items = lane?.querySelectorAll<HTMLElement>('[data-lane-item]:not([data-lane-item] [data-lane-item])');
    if (lane && items?.length) return { lane, items: [...items] };
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  throw new Error('Songs drag lane did not load.');
};

const replayDragPath = async (
  canvasElement: HTMLElement,
  sourceIndex: number | string,
  path: (items: HTMLElement[]) => Array<{ x: number; y: number }>,
  directTargetSelector?: string,
  dropAtEnd = false,
) => {
  const { items } = await waitForLane(canvasElement);
  const source = typeof sourceIndex === 'number'
    ? items[sourceIndex]
    : canvasElement.querySelector<HTMLElement>(sourceIndex);
  if (!source) throw new Error(`Missing drag source ${sourceIndex}.`);
  const dataTransfer = new DataTransfer();
  const start = source.getBoundingClientRect();
  source.dispatchEvent(
    new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: start.left + start.width / 2,
      clientY: start.top + start.height / 2,
    }),
  );
  await new Promise((resolve) => window.setTimeout(resolve, 50));
  const points = centers(items);
  const lane = canvasElement.querySelector<HTMLElement>('[data-chord-lane]');
  if (typeof sourceIndex === 'number') {
    const firstGap = { x: (points[1]!.x + points[2]!.x) / 2, y: points[1]!.y };
    lane?.dispatchEvent(new DragEvent('dragover', {
      bubbles: true, cancelable: true, dataTransfer,
      clientX: firstGap.x, clientY: firstGap.y,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  let finalTarget: HTMLElement | null = null;
  let finalPoint: { x: number; y: number } | null = null;
  for (const point of path(items)) {
    const target = directTargetSelector
      ? canvasElement.querySelector<HTMLElement>(directTargetSelector)
      : document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-lane-item]')
        ?? canvasElement.querySelector<HTMLElement>('[data-chord-lane]');
    target?.dispatchEvent(
      new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
        clientX: point.x,
        clientY: point.y,
      }),
    );
    finalTarget = target ?? null;
    finalPoint = point;
    await new Promise((resolve) => window.setTimeout(resolve, 35));
  }
  if (dropAtEnd && finalTarget && finalPoint) finalTarget.dispatchEvent(new DragEvent('drop', {
    bubbles: true, cancelable: true, dataTransfer,
    clientX: finalPoint.x, clientY: finalPoint.y,
  }));
};

const centers = (items: HTMLElement[]) =>
  items.map((item) => {
    const { left, right, top, bottom } = item.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  });

const meta = {
  title: 'Songs/Chord shard drag and drop',
  component: ChordExplorer,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
} satisfies Meta<typeof ChordExplorer>;

export default meta;
type Story = StoryObj<typeof meta>;

const assertRequirement = (id: string, condition: boolean, message: string) => {
  if (!condition) throw new Error(`${id}: ${message}`);
};

export const MatchingGlobalPiano: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G Am F'));
    window.localStorage.setItem('breezypiano-global-piano-zoom', '0.6');
  },
  play: async ({ canvasElement }) => {
    await waitFor(async () => {
      const overviewKey = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-mini-keyboard"] [data-midi="60"]');
      const globalKey = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"] [data-midi="60"]');
      await expect(overviewKey).not.toBeNull();
      await expect(globalKey).not.toBeNull();
      await expect(Math.abs(overviewKey!.getBoundingClientRect().width - globalKey!.getBoundingClientRect().width), 'SONG-CHORD-OVERVIEW-029: key widths match').toBeLessThan(1);
      await expect(Math.abs(overviewKey!.getBoundingClientRect().height - globalKey!.getBoundingClientRect().height), 'SONG-CHORD-OVERVIEW-029: key heights match').toBeLessThan(1);
    });
  },
};

const pianoSurroundStory = (color: string): Story => ({
  beforeEach: async () => {
    await resetStoryData(undefined, 'chord-explorer');
    window.localStorage.setItem('breezypiano-global-piano-zoom', '1');
  },
  render: () => <div style={{ '--piano-dock-background': color } as CSSProperties}><ChordExplorer /></div>,
  play: async ({ canvasElement }) => {
    const dock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]')!;
    await waitFor(() => expect(getComputedStyle(dock).backgroundColor).toBe(color));
    await expect(getComputedStyle(dock).paddingTop).toBe(getComputedStyle(dock).paddingLeft);
  },
});

export const PianoSurroundWhite = pianoSurroundStory('rgb(250, 250, 250)');
export const PianoSurroundBlack = pianoSurroundStory('rgb(24, 24, 27)');
export const PianoSurroundBlue = pianoSurroundStory('rgb(37, 99, 235)');

export const GlobalPianoFit: Story = {
  beforeEach: () => resetStoryData(undefined, 'chord-explorer'),
  play: async ({ canvasElement }) => {
    const viewport = canvasElement.querySelector<HTMLElement>('[aria-label="Global piano keyboard scroll area"]')!;
    const last = viewport.querySelector<HTMLElement>('[data-midi="108"]')!;
    await waitFor(() => expect(last.getBoundingClientRect().right, 'GLOBAL-KEYBOARD-010: all 88 keys fit').toBeLessThanOrEqual(viewport.getBoundingClientRect().right));
    const dock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]')!;
    const first = viewport.querySelector<HTMLElement>('[data-midi="21"]')!;
    const inset = parseFloat(getComputedStyle(dock).paddingLeft);
    await expect(Math.abs(first.getBoundingClientRect().left - dock.getBoundingClientRect().left - inset), 'GLOBAL-KEYBOARD-012: piano has the themed inset').toBeLessThan(1);
    await expect(Math.abs(dock.getBoundingClientRect().right - last.getBoundingClientRect().right - inset), 'GLOBAL-KEYBOARD-012: fitted piano has equal side insets').toBeLessThan(1);
    await expect(Math.abs(first.getBoundingClientRect().top - dock.getBoundingClientRect().top - inset - parseFloat(getComputedStyle(dock).borderTopWidth)), 'GLOBAL-KEYBOARD-012: piano has a small top inset').toBeLessThan(1);
    const width = viewport.querySelector<HTMLElement>('[data-midi="60"]')!.getBoundingClientRect().width;
    const height = dock.getBoundingClientRect().height;
    viewport.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -200, clientX: viewport.getBoundingClientRect().left + viewport.clientWidth / 2, bubbles: true, cancelable: true }));
    await waitFor(() => expect(dock.getBoundingClientRect().height, 'GLOBAL-KEYBOARD-022: dock grows with keys').toBeGreaterThan(height));
    await expect(viewport.querySelector<HTMLElement>('[data-midi="60"]')!.getBoundingClientRect().width, 'GLOBAL-KEYBOARD-018: keyboard grows').toBeGreaterThan(width);
  },
};

export const SelectedSongHeaderControls: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G Am F'));
    window.localStorage.setItem('breezypiano-sidebar-width', '460');
    window.localStorage.setItem('breezypiano-ai-pane-width', '1000');
  },
  play: async ({ canvasElement }) => {
    const waitForHeaderControls = async () => {
      for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="app-page-header"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
      for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="song-key-marker"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
      for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="sidebar"]')?.getAttribute('style')?.includes('460px'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    };
    await waitForHeaderControls();
    const header = canvasElement.querySelector('[data-testid="app-page-header"]');
    const controls = canvasElement.querySelector('[data-testid="song-header-controls"]');
    const songKey = canvasElement.querySelector('[data-testid="song-key-marker"]');
    const songContent = canvasElement.querySelector<HTMLElement>('[data-testid="songs-content"]');
    const songsLabel = [...canvasElement.querySelectorAll('[data-sidebar-label]')].find((label) => label.textContent?.trim() === 'Songs');
    const songsRow = songsLabel?.closest('div.group');
    const selectedSongButton = canvasElement.querySelector('[data-sidebar-expanded] button[aria-current="page"]');
    await expect(header).not.toBeNull();
    await expect(controls).not.toBeNull();
    await expect(songKey).not.toBeNull();
    await expect(header!.contains(controls)).toBe(true);
    await expect(header!.contains(songKey)).toBe(true);
    await expect(songContent?.contains(controls)).toBe(false);
    await expect(songContent?.contains(songKey)).toBe(false);
    const transpose = header!.querySelector('[aria-label="Song transpose"]');
    const playButton = header!.querySelector('[aria-label="Play song"]');
    const bpm = header!.querySelector('[aria-label="Song BPM"]');
    const spotifyGroup = header!.querySelector('[data-testid="spotify-controls-box"]');
    const viewGroup = header!.querySelector('[data-testid="song-view-toggles"]');
    const songCard = canvasElement.querySelector('[data-testid="song-card"]');
    assertRequirement('SONG-LAYOUT-036', Boolean(transpose?.closest('[aria-label="Song playback"]') && !transpose.className.includes('rounded') && !transpose.className.includes('border-white')), 'Transpose controls share the BPM and playback group.');
    assertRequirement('SONG-VIEW-034', songViewFeatures.classicNotes || songViewFeatures.fallingNotes || !viewGroup, 'The view toggle is hidden when Chords is the only enabled view.');
    const overview = songCard?.querySelector('[data-testid="song-chord-overview"]');
    const overviewToggle = overview?.querySelector('[aria-label="Collapse chords overview"]');
    const chordLayout = songCard?.querySelector<HTMLElement>('[data-testid="song-chord-layout"]');
    const overviewPane = chordLayout?.querySelector<HTMLElement>('[data-testid="song-chord-overview-pane"]');
    const sectionsPane = chordLayout?.querySelector<HTMLElement>('[data-testid="song-sections-pane"]');
    assertRequirement('SONG-LAYOUT-007', transpose?.firstElementChild === songKey && !songKey!.textContent?.includes('Song key'), 'Song key must be the unlabeled first item in the transpose group.');
    assertRequirement('NAV-16', Boolean(songsRow && !songsRow.textContent?.match(/\b1\b/) && !songsRow.className.includes('bg-white/10')), 'The Songs label has no count or selected highlight.');
    assertRequirement('NAV-18', Boolean(selectedSongButton?.parentElement?.className.includes('rounded-lg')), 'The selected song uses the rounded sidebar highlight.');
    assertRequirement('NAV-19', Boolean(selectedSongButton?.parentElement && selectedSongButton.parentElement.getBoundingClientRect().width >= (canvasElement.querySelector('[data-sidebar-expanded]')?.getBoundingClientRect().width ?? 0) - 8), 'The selected song highlight spans its full menu row.');
    const menuToggle = canvasElement.querySelector('[data-testid="sidebar-toggle"]');
    const resizeHandles = canvasElement.querySelectorAll('[data-testid="sidebar-resize-handle"]');
    assertRequirement('NAV-20', Boolean(menuToggle?.querySelector('[data-testid="sidebar-toggle-icon"]')), 'The menu toggle uses the split-panel icon.');
    assertRequirement('NAV-13', resizeHandles.length === 1, `The expanded sidebar renders one resize handle (found ${resizeHandles.length}).`);
    assertRequirement('NAV-13', window.innerWidth < 820 || canvasElement.querySelector('[data-testid="sidebar"]')?.getAttribute('style')?.includes('460px') === true, 'The saved sidebar width is restored after hydration on wide screens.');
    assertRequirement('SONG-LAYOUT-008', Boolean(playButton?.querySelector('svg')) && !playButton?.textContent?.trim() && !bpm?.className.includes('border-white/10') && Boolean(spotifyGroup?.className.includes('border')), 'Playback must use an icon, BPM must be borderless, and Spotify controls must share a border.');
    const transposeButtons = [...(transpose?.querySelectorAll('button') ?? [])];
    const transposeItems = [...(transpose?.children ?? [])];
    assertRequirement('SONG-LAYOUT-013', Boolean(transpose && !transpose.textContent?.includes('Transpose') && transposeButtons.length === 4 && transposeButtons.every((button) => button.title) && transposeItems[0] === songKey && transposeItems[1] === transposeButtons[1] && transposeItems[2] === transpose?.querySelector('[aria-live="polite"]') && transposeItems[3] === transposeButtons[2] && transpose.querySelector('[aria-live="polite"]')?.textContent?.trim() === '0'), 'Transpose controls show key, decrement, offset, increment, and reset in order, with tooltips and no label.');
    const meetsSONGLAYOUT009 = () => (enabledSongViewModes(songViewFeatures).length === 1 ? viewGroup === null : Boolean(viewGroup?.getAttribute('data-spacing') === '0' && viewGroup.className.includes('items-center')));
    assertRequirement('SONG-LAYOUT-009', meetsSONGLAYOUT009(), 'The view toggle is hidden for one mode and joined for multiple modes.')
    const visualModeButtons = [...(viewGroup?.querySelectorAll('button') ?? [])];
    const meetsSONGLAYOUT012 = () => (enabledSongViewModes(songViewFeatures).length === 1 ? visualModeButtons.length === 0 : Boolean(viewGroup?.closest('[aria-label="Song playback"]') && visualModeButtons.length === enabledSongViewModes(songViewFeatures).length && visualModeButtons.every((button) => !button.textContent?.trim() && button.getAttribute('title') && button.querySelector('svg, span[aria-hidden="true"]'))));
    assertRequirement('SONG-LAYOUT-012', meetsSONGLAYOUT012(), 'Only multiple enabled visual modes appear as icon-only controls inside song playback controls.')
    assertRequirement('SONG-LAYOUT-010', Boolean(songContent?.className.includes('pt-3')), 'Selected song overview spacing below the page header must be compact.');
    assertRequirement('SONG-LAYOUT-027', Boolean(songContent?.className.includes('max-w-none') && songContent.className.includes('px-[var(--page-gutter)]')), 'Selected song content fills its pane and uses the shared page gutter.');
    const overviewScroll = overview?.querySelector<HTMLElement>('[data-testid="song-chord-overview-scroll"]');
    assertRequirement('SONG-LAYOUT-027', Boolean(Number.parseFloat(getComputedStyle(songContent!).paddingLeft) <= 16), 'Main page content keeps the shared gutter at or below 16px on desktop.');
    assertRequirement('SONG-LAYOUT-028', Boolean(overviewScroll?.firstElementChild && !overviewScroll.firstElementChild.classList.contains('mx-auto')), 'Overview keyboard tracks begin at the pane gutter instead of being centered.');
    const meetsSONGLAYOUT011 = () => (Boolean(overview?.className.includes('group/overview') && overviewToggle?.className.includes('group-hover/overview:opacity-100') && overviewToggle.className.includes('focus-visible:opacity-100')));
    assertRequirement('SONG-LAYOUT-011', meetsSONGLAYOUT011(), 'Overview chevron must match section controls and reveal on hover or focus.');
    const isWideSongPane = chordLayout!.getBoundingClientRect().width >= 820;
    const verifyResponsiveSongPanes = async () => {
      if (isWideSongPane) {
        const paneResizer = chordLayout!.querySelector<HTMLElement>('[data-testid="song-chord-pane-resizer"]');
        assertRequirement('SONG-LAYOUT-026', Boolean(getComputedStyle(chordLayout!).gridTemplateColumns.trim().split(/\s+/).length === 3 && sectionsPane!.getBoundingClientRect().right <= paneResizer!.getBoundingClientRect().left && paneResizer!.getBoundingClientRect().right <= overviewPane!.getBoundingClientRect().left && Math.abs(sectionsPane!.getBoundingClientRect().top - overviewPane!.getBoundingClientRect().top) < 2 && getComputedStyle(paneResizer!).display !== 'none'), `Song sections occupy the left column and the overview occupies the right column on the same row (grid ${getComputedStyle(chordLayout!).gridTemplateColumns}; sections ${sectionsPane!.getBoundingClientRect().left}-${sectionsPane!.getBoundingClientRect().right} at ${sectionsPane!.getBoundingClientRect().top}; divider ${paneResizer!.getBoundingClientRect().left}-${paneResizer!.getBoundingClientRect().right}; overview ${overviewPane!.getBoundingClientRect().left} at ${overviewPane!.getBoundingClientRect().top}; display ${getComputedStyle(paneResizer!).display}).`);
        const originalSongContentWidth = songContent!.style.width;
        songContent!.style.width = '700px';
        assertRequirement('SONG-LAYOUT-026', Boolean(getComputedStyle(chordLayout!).gridTemplateColumns.trim().split(/\s+/).length === 1 && overviewPane!.getBoundingClientRect().top < sectionsPane!.getBoundingClientRect().top), 'A narrow song pane stacks the expanded overview before its sections.');
        songContent!.style.width = originalSongContentWidth;
      } else {
        assertRequirement('SONG-LAYOUT-026', Boolean(getComputedStyle(chordLayout!).gridTemplateColumns.trim().split(/\s+/).length === 1 && overviewPane!.getBoundingClientRect().top < sectionsPane!.getBoundingClientRect().top && getComputedStyle(overviewPane!).borderRightWidth === '0px'), 'A narrow viewport stacks the expanded overview before its sections without a divider.');
      }
    };
    await verifyResponsiveSongPanes();
    await userEvent.click(overviewToggle!);
    const minimizedLayoutRect = chordLayout!.getBoundingClientRect();
    const songContentRect = songContent!.getBoundingClientRect();
    const minimizedLayoutCentered = Math.abs((minimizedLayoutRect.left + minimizedLayoutRect.right) / 2 - (songContentRect.left + songContentRect.right) / 2) < 2;
    const minimizedLayoutFits = songContentRect.width > 600 ? minimizedLayoutRect.width < songContentRect.width - 80 : minimizedLayoutRect.width <= songContentRect.width;
    assertRequirement('SONG-LAYOUT-031', Boolean(chordLayout?.getAttribute('data-overview-expanded') === 'false' && minimizedLayoutCentered && minimizedLayoutFits), `Minimized overview content is centered and fits its available width (layout ${minimizedLayoutRect.left}-${minimizedLayoutRect.right}; parent ${songContentRect.left}-${songContentRect.right}).`);
    const sectionRepeat = songContent!.querySelector<HTMLElement>('[aria-label^="Repeat section"]');
    assertRequirement('SONG-LAYOUT-032', songViewFeatures.sectionRepeatControls ? Boolean(sectionRepeat) : sectionRepeat === null, 'Section repeat controls follow their feature flag.');
    const section = songContent!.querySelector<HTMLElement>('[data-section-id]');
    const sectionActions = section?.querySelector<HTMLElement>('[data-testid="section-header-actions"]');
    const dragHandle = section?.querySelector<HTMLElement>('[data-testid="section-drag-handle"]');
    const actionButtons = [...(sectionActions?.querySelectorAll('button') ?? [])];
    const sectionName = section?.querySelector<HTMLElement>('[data-section-name]');
    const actionGap = sectionName && sectionActions ? sectionActions.getBoundingClientRect().left - sectionName.getBoundingClientRect().right : Infinity;
    const meetsSONGLAYOUT034037 = () => (Boolean(section && sectionActions && !section.querySelector('[aria-label^="Clone "]') && actionButtons[0]?.getAttribute('aria-label')?.startsWith('Collapse ') && actionButtons[1]?.getAttribute('aria-label')?.startsWith('Play ') && actionButtons[2]?.getAttribute('aria-label')?.startsWith('Remove ') && actionGap <= 8 && getComputedStyle(sectionActions).opacity === '0' && sectionActions.className.includes('group-hover/section:opacity-100') && sectionActions.className.includes('group-focus-within/section:opacity-100')));
    assertRequirement('SONG-LAYOUT-034/037', meetsSONGLAYOUT034037(), 'Collapse, speaker, and remove sit close to the section name and reveal on hover or focus.');
    const meetsSONGLAYOUT035 = () => (Boolean(dragHandle && getComputedStyle(dragHandle).position === 'absolute' && getComputedStyle(dragHandle).opacity === '0' && dragHandle.className.includes('group-hover/section:opacity-100') && dragHandle.className.includes('focus-visible:opacity-100')));
    assertRequirement('SONG-LAYOUT-035', meetsSONGLAYOUT035(), 'Section drag handles float outside the name row and reveal on hover or focus.');
    const chordDelete = songContent!.querySelector<HTMLButtonElement>('[aria-label="Remove C"]');
    assertRequirement('SONG-CHORD-REMOVE-001', Boolean(chordDelete?.className.includes('hover:text-destructive') && chordDelete.className.includes('hover:bg-destructive/10') && chordDelete.className.includes('hover:opacity-100')), 'Chord shard deletion shows a fully opaque, subtle red control on hover.');
    await userEvent.click(overview!.querySelector('[data-testid="song-chord-overview-toggle"]')!);
    const verifySongModesAndCoach = async () => {
      const classicalNotesToggle = canvasElement.querySelector<HTMLElement>('[aria-label="Show classical notes"]');
      if (classicalNotesToggle) {
        await userEvent.click(classicalNotesToggle);
        await userEvent.click(canvasElement.querySelector('[data-testid="song-key-marker"]')!);
        for (let attempt = 0; attempt < 80 && !canvasElement.ownerDocument.body.querySelector('[data-testid="song-key-editor"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
        const keyEditor = canvasElement.ownerDocument.body.querySelector('[data-testid="song-key-editor"]');
        assertRequirement('SONG-LAYOUT-014', Boolean(keyEditor), 'The song key editor opens from Notes mode when that view is enabled.');
        await userEvent.click(keyEditor!.querySelector('[aria-label="Cancel key edit"]')!);
      } else {
        assertRequirement('SONG-VIEW-034', visualModeButtons.length === 0, 'The view toggle is hidden when Chords is the only enabled view.');
      }
      const showChords = canvasElement.querySelector<HTMLElement>('[aria-label="Show chords"]');
      if (showChords) await userEvent.click(showChords);
      await userEvent.click(canvasElement.querySelector('[aria-label="Open AI coach"]')!);
      for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="AI coach"][data-chat-hydrated="true"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
      const mainPaneWidth = canvasElement.querySelector('[data-testid="main-scroll-region"]')?.getBoundingClientRect().width ?? 0;
      assertRequirement('NAV-14', mainPaneWidth >= 320, `Opening the AI coach preserves a 320px main pane (found ${mainPaneWidth}px).`);
      assertRequirement('NAV-13', window.localStorage.getItem('breezypiano-sidebar-width') === '460', 'Clamping around the AI coach preserves the preferred sidebar width.');
      await userEvent.click(canvasElement.querySelector('[aria-label="Close AI coach"]')!);
    };
    await verifySongModesAndCoach();
  },
};

export const ReloadedSeparateChordShards: Story = {
  beforeEach: async () => {
    await resetStoryData();
    const names = ['Am', 'F', 'G', 'C'];
    const pitches = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [60, 64, 67]];
    const chordTicks = 4 * SCORE_TICKS_PER_QUARTER;
    const normalized = normalizeScoreDraft({
      title: 'Reloaded shards',
      artist: 'Story fixture',
      sections: [{
        id: 'new-section',
        name: 'New section',
        notes: names.flatMap((_, chordIndex) => pitches[chordIndex]!.map((pitch, noteIndex) => ({
          id: `note-${chordIndex}-${noteIndex}`,
          pitch,
          startTick: chordIndex * chordTicks,
          durationTicks: chordTicks,
          hand: pitch < 60 ? 'left' as const : 'right' as const,
        }))),
      }],
      chordAnnotations: names.map((label, chordIndex) => ({
        id: `chord-${chordIndex}`,
        label,
        noteIds: pitches[chordIndex]!.map((_, noteIndex) => `note-${chordIndex}-${noteIndex}`),
        startTick: chordIndex * chordTicks,
        durationTicks: chordTicks,
        provenance: 'authored' as const,
      })),
    });
    if (!normalized.ok) throw new Error('Could not create canonical reload fixture.');
    window.localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'reloaded-song',
      title: 'Reloaded shards',
      artist: 'Story fixture',
      bpm: 100,
      score: normalized.value,
    }]));
    window.sessionStorage.setItem('breezypiano-navigation', JSON.stringify({
      activeView: 'songs',
      selectedSongId: 'reloaded-song',
      settingsReturnView: 'songs',
    }));
  },
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 120 && !canvasElement.querySelector('[data-chord-lane]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const lane = canvasElement.querySelector('[data-chord-lane]');
    const items = lane?.querySelectorAll('[data-lane-item]:not([data-lane-item] [data-lane-item])');
    assertRequirement('SONG-SCORE-018', items?.length === 4, 'Reloading a canonical song with no explicit groups keeps all four chords in separate shards.');
    assertRequirement('SONG-SCORE-018', !lane?.querySelector('[data-testid="left-hand-group"], [data-testid="right-hand-group"]'), 'Note hand assignments do not create visual chord groups.');
  },
};

export const BalancedOverviewWithCollapsedSidebar: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G Am F'));
    window.localStorage.setItem('breezypiano-sidebar-collapsed', 'true');
    applyAppearanceTheme(document, 'light');
    return () => applyAppearanceTheme(document, 'light');
  },
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="song-chord-layout"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const sidebar = canvasElement.querySelector<HTMLElement>('[data-testid="sidebar"]');
    const layout = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-layout"]');
    const overview = layout?.querySelector<HTMLElement>('[data-testid="song-chord-overview-pane"]');
    const sections = layout?.querySelector<HTMLElement>('[data-testid="song-sections-pane"]');
    await expect(sidebar, 'SONG-LAYOUT-026: collapsed sidebar state renders').toHaveAttribute('data-collapsed', 'true');
    await expect(layout, 'SONG-LAYOUT-026: selected song uses the expanded overview layout').toHaveAttribute('data-overview-expanded', 'true');
    await expect(Math.abs(overview!.getBoundingClientRect().width - sections!.getBoundingClientRect().width), 'SONG-LAYOUT-026: overview and chords share desktop width equally').toBeLessThan(8);
  },
};

export const CenteredMinimizedOverview: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G Am F'));
    window.localStorage.setItem('breezypiano-sidebar-collapsed', 'true');
    applyAppearanceTheme(document, 'light');
    return () => applyAppearanceTheme(document, 'light');
  },
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="song-chord-layout"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const layout = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-layout"]');
    const overview = layout?.querySelector<HTMLElement>('[data-testid="song-chord-overview-pane"]');
    const sections = layout?.querySelector<HTMLElement>('[data-testid="song-sections-pane"]');
    const songContent = canvasElement.querySelector<HTMLElement>('[data-testid="songs-content"]');
    await expect(layout, 'SONG-LAYOUT-031: selected song layout renders').not.toBeNull();
    await userEvent.click(canvasElement.querySelector('[data-testid="song-chord-overview-toggle"]')!);
    const layoutRect = layout!.getBoundingClientRect();
    const parentRect = songContent!.getBoundingClientRect();
    await expect(layout, 'SONG-LAYOUT-031: overview is minimized').toHaveAttribute('data-overview-expanded', 'false');
    await expect(Math.abs((layoutRect.left + layoutRect.right) / 2 - (parentRect.left + parentRect.right) / 2), 'SONG-LAYOUT-031: minimized pane is centered').toBeLessThan(2);
    if (parentRect.width > 600) await expect(layoutRect.width, 'SONG-LAYOUT-031: desktop minimized pane fits its contents').toBeLessThan(parentRect.width - 80);
    else await expect(layoutRect.width, 'SONG-LAYOUT-031: narrow minimized pane fits the available width').toBeLessThanOrEqual(parentRect.width);
    await expect(overview!.getBoundingClientRect().top).toBeLessThan(sections!.getBoundingClientRect().top);
  },
};

export const ResizableChordPanes: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G Am F'));
    applyAppearanceTheme(document, 'light');
    return () => applyAppearanceTheme(document, 'light');
  },
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="song-chord-layout"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const layout = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-layout"]');
    const overview = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-overview-pane"]');
    const divider = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-pane-resizer"]');
    await expect(layout, 'SONG-LAYOUT-029: wide song pane renders').not.toBeNull();
    await expect(layout, 'SONG-LAYOUT-029: overview starts expanded').toHaveAttribute('data-overview-expanded', 'true');
    await expect(divider, 'SONG-LAYOUT-029: adjustable pane divider renders').not.toBeNull();
    await expect(divider, 'SONG-LAYOUT-029: divider is keyboard accessible').toHaveAttribute('role', 'separator');
    if (layout!.getBoundingClientRect().width < 820) {
      await expect(getComputedStyle(divider!).display, 'SONG-LAYOUT-026: narrow panes hide the desktop divider').toBe('none');
      return;
    }
    const originalWidth = overview!.getBoundingClientRect().width;
    const layoutRect = layout!.getBoundingClientRect();
    const pointerX = layoutRect.left + layoutRect.width * 0.35;
    const dividerRect = divider!.getBoundingClientRect();
    await userEvent.pointer([
      { target: divider!, keys: '[MouseLeft>]', coords: { clientX: dividerRect.left + 12, clientY: dividerRect.top + 12 } },
      { target: divider!, coords: { clientX: pointerX, clientY: dividerRect.top + 12 } },
      { target: divider!, keys: '[/MouseLeft]', coords: { clientX: pointerX, clientY: dividerRect.top + 12 } },
    ]);
    await new Promise(requestAnimationFrame);
    await expect(overview!.getBoundingClientRect().width, `SONG-LAYOUT-029: dragging the divider widens the overview pane (initial ${originalWidth}; layout ${layoutRect.left}-${layoutRect.right}; pointer ${pointerX}; divider value ${divider!.getAttribute('aria-valuenow')})`).toBeGreaterThan(originalWidth + 80);
    const resizedWidth = overview!.getBoundingClientRect().width;
    const resizedPercent = Number(divider!.getAttribute('aria-valuenow'));
    divider!.focus();
    divider!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await new Promise(requestAnimationFrame);
    await expect(overview!.getBoundingClientRect().width, 'SONG-LAYOUT-029: arrow keys resize the overview pane').toBeLessThan(resizedWidth);
    await expect(Number(divider!.getAttribute('aria-valuenow')), 'SONG-LAYOUT-029: arrow-key resize updates the accessible value').toBe(resizedPercent - 5);
  },
};

export const AiCoachHeaderAndPianoEdges: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G Am F'));
  },
  play: async ({ canvasElement }) => {
    const header = canvasElement.querySelector<HTMLElement>('[data-testid="app-page-header"]');
    const launcher = canvasElement.querySelector<HTMLElement>('[aria-label="Open AI coach"]');
    await expect(header, 'LAYOUT-005: app header renders').not.toBeNull();
    await expect(launcher, 'LAYOUT-005: AI coach launcher renders').not.toBeNull();
    await userEvent.click(launcher!);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="AI coach"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const coach = canvasElement.querySelector<HTMLElement>('[aria-label="AI coach"]');
    const composerForm = coach?.querySelector('form');
    await expect(composerForm && getComputedStyle(composerForm).borderTopWidth, 'AI-CHAT-181: composer has no divider above the text box').toBe('0px');
    await expect(coach, 'LAYOUT-005: AI coach opens').not.toBeNull();
    await expect(Math.abs(header!.getBoundingClientRect().right - coach!.getBoundingClientRect().left), 'LAYOUT-005: top bar reaches the AI coach without a gap').toBeLessThan(1);
    const dock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]');
    await expect(dock!.className, 'PIA-33-APPEARANCE-012: global piano shadow is removed').not.toContain('shadow-');
    await expect(getComputedStyle(dock!).boxShadow, 'PIA-33-APPEARANCE-012: global piano shadow is removed').toBe('none');
  },
};

export const AiCoachThemeControls: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G'));
    const now = Date.now();
    window.localStorage.setItem('breezypiano-ai-chat', JSON.stringify({
      chats: [{ id: 'storybook-chat', name: 'Story chat', messages: [{ id: 'storybook-user-message', role: 'user', content: 'Hello coach' }, { id: 'storybook-voice-message', role: 'user', content: 'Voice note', source: 'voice', showInChat: true }, { id: 'storybook-assistant-message', role: 'assistant', content: 'Play C major.', visuals: [{ type: 'chord', chord: 'C' }] }], createdAt: now, updatedAt: now }],
      activeChatId: 'storybook-chat',
      paneWidth: 410,
    }));
  },
  play: async ({ canvasElement }) => {
    const launcher = canvasElement.querySelector<HTMLElement>('[aria-label="Open AI coach"]');
    await expect(launcher, 'PIA-33-APPEARANCE-010: AI coach launcher renders').not.toBeNull();
    for (const theme of ['light', 'dark'] as const) {
      applyAppearanceTheme(document, theme);
      await expect(launcher!.classList.contains('!bg-primary'), `PIA-33-APPEARANCE-010: ${theme} launcher uses primary`).toBe(true);
      await expect(getComputedStyle(launcher!).backgroundColor, `PIA-33-APPEARANCE-010: ${theme} launcher background is visible`).not.toBe('rgba(0, 0, 0, 0)');
    }
    await userEvent.click(launcher!);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="AI coach"][data-chat-hydrated="true"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const composer = canvasElement.querySelector<HTMLElement>('[data-testid="ai-composer-surface"]');
    applyAppearanceTheme(document, 'light');
    await expect(composer, 'APP-THEME-002: light theme AI composer renders').not.toBeNull();
    await expect(getComputedStyle(composer!).backgroundColor, 'APP-THEME-002: AI composer uses the same light surface as the top bar').toBe('rgb(244, 245, 246)');
    const input = canvasElement.querySelector<HTMLTextAreaElement>('[data-ai-composer]');
    const messagesPane = canvasElement.querySelector<HTMLElement>('[aria-label="AI coach"] .min-h-0.flex-1');
    const coach = canvasElement.querySelector<HTMLElement>('[aria-label="AI coach"]');
    const thinkingIndicator = document.createElement('span');
    thinkingIndicator.className = 'ai-thinking-indicator';
    thinkingIndicator.setAttribute('aria-label', 'AI response loading');
    thinkingIndicator.setAttribute('aria-live', 'polite');
    for (const delay of ['0s', '0.16s', '0.32s']) {
      const dot = document.createElement('span');
      dot.textContent = '•';
      dot.style.animationDelay = delay;
      thinkingIndicator.appendChild(dot);
    }
    const thinkingRow = document.createElement('div');
    thinkingRow.className = 'mr-4';
    thinkingRow.appendChild(thinkingIndicator);
    messagesPane!.appendChild(thinkingRow);
    await new Promise(requestAnimationFrame);
    messagesPane!.scrollTop = messagesPane!.scrollHeight;
    const aiC4 = canvasElement.querySelector<HTMLElement>('[data-testid="assistant-message"] [data-midi="60"]');
    const userMessage = canvasElement.querySelector<HTMLElement>('[data-testid="user-message"]');
    const assistantMessage = canvasElement.querySelector<HTMLElement>('[data-testid="assistant-message"]');
    const globalC4 = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"] [data-midi="60"]');
    await expect(canvasElement.querySelector('[data-testid="user-message"]')?.textContent).toContain('Hello coach');
    await expect(composer, 'PIA-33-APPEARANCE-011: AI composer renders').not.toBeNull();
    await expect(input, 'PIA-33-APPEARANCE-011: AI composer input renders').not.toBeNull();
    await expect(aiC4, 'PIA-33-APPEARANCE-014: AI keyboard C4 renders').not.toBeNull();
    await expect(userMessage).not.toBeNull();
    await expect(assistantMessage).not.toBeNull();
    await expect(assistantMessage!.className, 'AI-CHAT-178: assistant messages have no bubble box').not.toContain('rounded-xl');
    await expect(assistantMessage!.className, 'AI-CHAT-178: assistant messages have no background fill').not.toMatch(/bg-/);
    await expect(thinkingRow.className, 'AI-CHAT-178: thinking indicators have no background fill').not.toMatch(/bg-|rounded-xl/);
    await expect(globalC4, 'PIA-33-APPEARANCE-014: global keyboard C4 renders').not.toBeNull();
    let previousThinkingColor: string | undefined;
    for (const theme of ['light', 'dark'] as const) {
      applyAppearanceTheme(document, theme);
      await expect(getComputedStyle(userMessage!).color, `AI-CHAT-178: ${theme} user text matches assistant text`).toBe(getComputedStyle(assistantMessage!).color);
      const thinkingColor = getComputedStyle(thinkingIndicator).color;
      await expect(thinkingColor, `PIA-33-APPEARANCE-016: ${theme} AI typing indicator uses primary`).toBe(getComputedStyle(document.documentElement).getPropertyValue('--primary').trim());
      if (previousThinkingColor) await expect(thinkingColor, `PIA-33-APPEARANCE-016: ${theme} AI typing indicator follows the theme`).not.toBe(previousThinkingColor);
      previousThinkingColor = thinkingColor;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', altKey: true, bubbles: true }));
      for (let attempt = 0; attempt < 40 && (!aiC4!.hasAttribute('data-active') || !globalC4!.hasAttribute('data-active')); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 5));
      await expect(aiC4, `PIA-33-APPEARANCE-014: ${theme} AI key activates`).toHaveAttribute('data-active', 'true');
      await expect(globalC4, `PIA-33-APPEARANCE-014: ${theme} global key activates`).toHaveAttribute('data-active', 'true');
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA', altKey: true, bubbles: true }));
      await new Promise(requestAnimationFrame);
      await expect(aiC4, `PIA-33-APPEARANCE-014: ${theme} AI key releases`).not.toHaveAttribute('data-active', 'true');
      await expect(globalC4, `PIA-33-APPEARANCE-014: ${theme} global key releases`).not.toHaveAttribute('data-active', 'true');
      await expect(getComputedStyle(aiC4!).transitionProperty, `PIA-33-APPEARANCE-014: ${theme} AI key release does not animate colors`).toBe('none');
      await expect(getComputedStyle(globalC4!).transitionProperty, `PIA-33-APPEARANCE-014: ${theme} global key release does not animate colors`).toBe('none');
      const paneRight = messagesPane!.getBoundingClientRect().right - 16;
      for (const message of canvasElement.querySelectorAll<HTMLElement>('[data-testid="user-message"]')) {
        await expect(Math.abs(message.getBoundingClientRect().right - paneRight), `PIA-33-APPEARANCE-013: ${theme} user message aligns right`).toBeLessThan(2);
      }
      const surfaceBefore = getComputedStyle(composer!).borderColor;
      input!.focus();
      await expect(document.activeElement, `PIA-33-APPEARANCE-011: ${theme} composer accepts focus`).toBe(input);
      await expect(getComputedStyle(composer!).borderColor, `PIA-33-APPEARANCE-011: ${theme} composer outline stays stable`).toBe(surfaceBefore);
      await expect(getComputedStyle(input!).backgroundColor, `PIA-33-APPEARANCE-011: ${theme} focused composer stays transparent`).toBe('rgba(0, 0, 0, 0)');
      input!.blur();
    }
    const dock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]');
    const sidebar = canvasElement.querySelector<HTMLElement>('[data-testid="sidebar"]');
    const settingsButton = [...sidebar!.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Settings');
    const settingsFooter = settingsButton?.parentElement;
    const dividerGap = settingsButton!.getBoundingClientRect().top - settingsFooter!.getBoundingClientRect().top;
    const pianoGap = dock!.getBoundingClientRect().top - settingsButton!.getBoundingClientRect().bottom;
    await expect(Math.abs(pianoGap - dividerGap), 'GLOBAL-KEYBOARD-013: Settings has equal spacing above its divider and below the piano dock').toBeLessThan(2);
    await expect(Math.abs(coach!.getBoundingClientRect().top), 'PIA-33-APPEARANCE-017: AI coach reaches the top viewport edge').toBeLessThan(1);
    await expect(Math.abs(coach!.getBoundingClientRect().right - window.innerWidth), 'PIA-33-APPEARANCE-017: AI coach reaches the right viewport edge').toBeLessThan(1);
    await expect(Math.abs(coach!.getBoundingClientRect().bottom - dock!.getBoundingClientRect().top), 'GLOBAL-KEYBOARD-014: AI coach ends at the global piano').toBeLessThan(1);
    applyAppearanceTheme(document, 'light');
  },
};

export const LightThemeChordDuration: Story = {
  beforeEach: async () => {
    await resetStoryData(song('C G', {
      chordTimings: [
        { startTick: 0, durationTicks: 4800 },
        { startTick: 4800, durationTicks: 960 },
      ],
    }));
    window.localStorage.setItem('breezypiano-theme', 'light');
    window.localStorage.setItem('breezypiano-sidebar-width', '460');
    applyAppearanceTheme(document, 'light');
    return () => applyAppearanceTheme(document, 'light');
  },
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-duration-handle]'); attempt++) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    const pageHeader = canvasElement.querySelector<HTMLElement>('[data-testid="app-page-header"]');
    await expect(pageHeader, 'APP-THEME-001: song view renders its themed top bar').not.toBeNull();
    await expect(getComputedStyle(pageHeader!).backgroundColor, 'APP-THEME-002: light theme top bar uses its neutral surface token').toBe('rgb(244, 245, 246)');
    const appCanvas = canvasElement.querySelector<HTMLElement>('[data-app-shell]');
    await expect(getComputedStyle(appCanvas!).backgroundColor, 'APP-THEME-002: light theme app canvas is near white').toBe('oklch(0.995 0.003 255)');
    await expect(getComputedStyle(canvasElement.querySelector<HTMLElement>('[data-theme-backdrop]')!).display, 'APP-THEME-002: light theme removes warm decorative gradients').toBe('none');
    const neutralSurface = canvasElement.querySelector<HTMLElement>('[class~="bg-white/5"]');
    await expect(neutralSurface, 'APP-THEME-001: song view renders a neutral translucent surface').not.toBeNull();
    await expect(getComputedStyle(neutralSurface!).backgroundColor, 'APP-THEME-001: light theme preserves neutral surface tint').toBe('rgba(32, 42, 53, 0.04)');
    const accountMenu = canvasElement.querySelector<HTMLElement>('[data-testid="sidebar-account-menu"]');
    const pianoDock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]');
    await expect(Math.abs(pianoDock!.getBoundingClientRect().top - accountMenu!.getBoundingClientRect().bottom), 'GLOBAL-KEYBOARD-015: account control sits close to the global piano').toBeLessThanOrEqual(12);
    const duration = canvasElement.querySelector<HTMLElement>('[data-duration-handle][aria-label^="Duration for G,"]');
    const beatDot = duration?.querySelector<HTMLElement>('[data-duration-dot]');
    await expect(duration, 'PIA-33-APPEARANCE-007: one-beat chord duration renders').toHaveAttribute('aria-label', expect.stringContaining('0 bars and 1 beat'));
    await expect(beatDot, 'PIA-33-APPEARANCE-007: beat marker renders').not.toBeNull();
    await expect(getComputedStyle(beatDot!).color, 'PIA-33-APPEARANCE-007: beat marker has light-theme contrast').toBe('oklch(0.48 0.04 255)');
  },
};

export const FinalChordGuideAdvancesAfterPenultimateMatch: Story = {
  beforeEach: async () => resetStoryData({ ...song('C D'), bpm: 120 }),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="Play song"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const playButton = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Play song"]');
    await expect(playButton).not.toBeNull();
    await userEvent.click(playButton!);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="guide-microphone-timing"]'); attempt++) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    assertRequirement('CHORD-EXPLORER-GUIDE-1', Boolean(canvasElement.querySelector('[data-testid="guide-microphone-timing"]')), 'Active song guides retain microphone timing.');
    await new Promise((resolve) => window.setTimeout(resolve, 4500));
    const playComputerChord = async (codes: string[]) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, altKey: true, bubbles: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 120));
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, altKey: true, bubbles: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    };
    await playComputerChord(['KeyA', 'KeyD', 'KeyG']);
    const finalShard = [...canvasElement.querySelectorAll<HTMLButtonElement>('[data-lane-item] button')].find((button) => button.textContent?.trim() === 'D');
    const dKey = canvasElement.querySelector<HTMLElement>('[aria-label="Global piano keyboard"] [data-midi="62"]');
    for (let attempt = 0; attempt < 40 && !dKey?.className.includes('from-stone-100'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    assertRequirement('SONG-PLAY-034', Boolean(finalShard?.className.includes('border-amber-200') && !finalShard.className.includes('border-teal-300')), 'The final chord becomes the current shard after the prior match.');
    assertRequirement('SONG-KEYBOARD-008', Boolean(dKey?.className.includes('from-stone-100')), 'The global piano switches its grey hint to the final chord.');
    const globalDock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]');
    const keyboard = globalDock?.querySelector('[aria-label="Global piano keyboard"]');
    const microphoneToggle = canvasElement.querySelector('[aria-label="Song playback"] [aria-label="Enable microphone timing"]');
    assertRequirement('SONG-KEYBOARD-009', globalDock?.children.length === 1 && globalDock.firstElementChild === keyboard, 'The global piano dock contains only the keyboard.');
    assertRequirement('SONG-KEYBOARD-009', Boolean(microphoneToggle), 'Active guide microphone timing remains accessible in song playback controls.');
  },
};

export const ActiveChordGuide: Story = {
  beforeEach: () => resetStoryData({ ...song('Am F G'), bpm: 120 }),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="Play song"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const playButton = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Play song"]');
    const waitButton = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Wait for correct notes"]');
    await expect(playButton).not.toBeNull();
    await expect(waitButton).not.toBeNull();
    await userEvent.click(waitButton!);
    await userEvent.click(playButton!);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="guide-microphone-timing"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const keyboard = canvasElement.querySelector('[aria-label="Global piano keyboard"]');
    const globalDock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]');
    const metronome = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Turn metronome off"]');
    const microphoneToggle = canvasElement.querySelector('[data-testid="guide-microphone-timing"]');
    const followingShard = [...canvasElement.querySelectorAll<HTMLButtonElement>('[data-lane-item] button')].find((button) => button.textContent?.trim() === 'F');
    assertRequirement('SONG-KEYBOARD-009', globalDock?.children.length === 1 && globalDock.firstElementChild === keyboard, 'The active guide keeps the global piano dock free of controls and text.');
    assertRequirement('SONG-KEYBOARD-009', Boolean(microphoneToggle?.closest('[aria-label="Song playback"]')), 'Microphone timing remains in song playback controls.');
    assertRequirement('SONG-KEYBOARD-007', !keyboard?.querySelector('[data-preview="true"]'), 'Guided play hides stale selected-key previews during count-in.');
    assertRequirement('SONG-KEYBOARD-006', !keyboard?.querySelector('[class*="opacity-"]'), 'Guided play does not mark upcoming chord keys.');
    assertRequirement('SONG-PLAY-019', Boolean(followingShard?.className.includes('border-white/10') && !followingShard.className.includes('border-teal-300')), 'The following chord shard keeps its usual appearance.');
    assertRequirement('SONG-PLAY-032', Boolean(metronome?.getAttribute('aria-pressed') === 'true'), 'The metronome starts enabled.');
    const readMetronomeBeats = () => (JSON.parse(window.localStorage.getItem('breezypiano-diagnostics') ?? '[]') as Array<{ event: string; timestamp: string; context: { songId?: string; beat?: number; accented?: boolean } }>).filter((entry) => entry.event === 'metronomeBeat' && entry.context.songId === 'storybook-song');
    for (let attempt = 0; attempt < 40 && readMetronomeBeats().length === 0; attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const beatCountBeforeMute = readMetronomeBeats().length;
    await userEvent.click(metronome!);
    assertRequirement('SONG-PLAY-032', Boolean(canvasElement.querySelector('[aria-label="Turn metronome on"]')?.getAttribute('aria-pressed') === 'false'), 'The metronome toggle exposes its off state.');
    await new Promise((resolve) => window.setTimeout(resolve, 1200));
    assertRequirement('SONG-PLAY-032', readMetronomeBeats().length === beatCountBeforeMute, 'Muted metronome beats do not produce audible beat events.');
    const resumeRequestedAt = Date.now();
    await userEvent.click(canvasElement.querySelector('[aria-label="Turn metronome on"]')!);
    for (let attempt = 0; attempt < 20 && readMetronomeBeats().length === beatCountBeforeMute; attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const resumedBeat = readMetronomeBeats()[beatCountBeforeMute];
    assertRequirement('SONG-PLAY-036', Boolean(resumedBeat && resumedBeat.context.beat !== 1 && Date.parse(resumedBeat.timestamp) - resumeRequestedAt >= 150), 'Re-enabling the metronome resumes on the existing beat phase without an immediate reset tick.');
  },
};

export const IndependentChordPaneScrolling: Story = {
  beforeEach: async () => resetStoryData({
    ...song('C Dm Em F G Am Bdim Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7b5'),
    sections: Array.from({ length: 8 }, (_, index) => ({ id: `section-${index}`, name: `Section ${index + 1}`, progression: 'C Dm Em F G Am Bdim Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7b5' })),
  }),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="song-chord-layout"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const overview = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-overview-pane"]');
    const sections = canvasElement.querySelector<HTMLElement>('[data-testid="song-sections-pane"]');
    const dock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]');
    if (sections!.getBoundingClientRect().top > overview!.getBoundingClientRect().top + 8) return;
    await expect(getComputedStyle(overview!).overflowY, 'SONG-LAYOUT-038: overview has its own vertical scroll').toBe('auto');
    await expect(getComputedStyle(sections!).overflowY, 'SONG-LAYOUT-038: song sections have their own vertical scroll').toBe('auto');
    await expect(Math.abs(overview!.getBoundingClientRect().bottom - dock!.getBoundingClientRect().top), 'SONG-LAYOUT-038: overview reaches the global piano dock').toBeLessThanOrEqual(2);
    await expect(Math.abs(sections!.getBoundingClientRect().bottom - dock!.getBoundingClientRect().top), 'SONG-LAYOUT-038: song sections reach the global piano dock').toBeLessThanOrEqual(2);
    await expect(overview!.scrollHeight, 'SONG-LAYOUT-038: overview content exceeds its pane').toBeGreaterThan(overview!.clientHeight);
    await expect(sections!.scrollHeight, 'SONG-LAYOUT-038: song content exceeds its pane').toBeGreaterThan(sections!.clientHeight);
    overview!.scrollTop = 80;
    sections!.scrollTop = 120;
    await expect(overview!.scrollTop, 'SONG-LAYOUT-038: overview scroll position changes independently').toBe(80);
    await expect(sections!.scrollTop, 'SONG-LAYOUT-038: section scroll position changes independently').toBe(120);
  },
};

export const NewSongOverviewStartsCollapsed: Story = {
  beforeEach: () => resetStoryData(undefined, 'songs-create'),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="Song title"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const title = canvasElement.querySelector<HTMLInputElement>('[aria-label="Song title"]');
    const artist = canvasElement.querySelector<HTMLInputElement>('[aria-label="Artist"]');
    await expect(title).not.toBeNull();
    await userEvent.type(title!, 'New song');
    await userEvent.type(artist!, 'New artist');
    await userEvent.click(canvasElement.querySelector('[type="submit"]')!);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="song-chord-overview-toggle"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const toggle = canvasElement.querySelector<HTMLButtonElement>('[data-testid="song-chord-overview-toggle"]');
    assertRequirement('PIA-30-OVERVIEW-022', toggle?.getAttribute('aria-expanded') === 'false', 'Newly created songs start with their chords overview collapsed.');
    const sectionName = canvasElement.querySelector<HTMLInputElement>('[aria-label="New section name"]');
    const chordInput = canvasElement.querySelector<HTMLInputElement>('[aria-label="Add chord to New section line 1"]');
    assertRequirement('SONG-SECTION-002', Boolean(sectionName && chordInput), 'A new song opens with an editable blank section and its Add chord input.');
    await userEvent.type(chordInput!, 'C{Enter}');
    assertRequirement('PIA-30-OVERVIEW-022', Boolean(canvasElement.querySelector('[data-lane-item]')), 'The test chord is added to the new song.');
    assertRequirement('PIA-30-OVERVIEW-022', toggle?.getAttribute('aria-expanded') === 'false', 'Adding chords keeps a new song overview collapsed.');
  },
};

export const EmptySongShowsBlankSection: Story = {
  beforeEach: () => resetStoryData({ ...song(''), sections: [] }),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="New section name"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    assertRequirement('SONG-SECTION-002', Boolean(canvasElement.querySelector('[aria-label="New section name"]') && canvasElement.querySelector('[aria-label="Add chord to New section line 1"]')), 'An empty saved song shows an editable blank section.');
  },
};

export const PinnedViewWithoutPanels: Story = {
  args: { initialChord: 'C' },
  beforeEach: () => resetStoryData(undefined, 'pinned', ['C', 'Am']),
  play: async ({ canvasElement }) => {
    const pinnedNav = [...canvasElement.querySelectorAll('nav button')].find((button) => button.textContent?.includes('Pinned chords'));
    if (pinnedNav) await userEvent.click(pinnedNav);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="pinned-content"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const content = canvasElement.querySelector('[data-testid="pinned-content"]');
    assertRequirement('PINNED-5', Boolean(content), `Pinned content renders with compact spacing (visible: ${canvasElement.innerText.slice(0, 160)}).`);
    assertRequirement('PINNED-5', Boolean(content?.className.includes('pt-3')), 'Pinned content begins with the compact Songs-view top margin.');
    assertRequirement('NAV-19', Boolean(pinnedNav && pinnedNav.getBoundingClientRect().width >= (canvasElement.querySelector('nav')?.getBoundingClientRect().width ?? 0) - 8), 'The Pinned chords highlight spans its full menu row.');
    for (let attempt = 0; attempt < 80 && ![...(content?.querySelectorAll('button') ?? [])].some((button) => button.textContent?.trim() === 'C'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    assertRequirement('PINNED-4', !content!.querySelector('[data-slot="card"]'), 'Pinned chords do not render inside a card.');
    const pinnedC = [...content!.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'C');
    const pinnedAm = [...content!.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Am');
    assertRequirement('PINNED-6', pinnedC?.getAttribute('aria-pressed') === 'true', 'The first pinned chord is selected at startup.');
    assertRequirement('PINNED-1', Boolean(pinnedAm), 'Another pinned chord can be selected.');
    await userEvent.click(pinnedAm!);
    assertRequirement('PINNED-7', pinnedAm?.getAttribute('aria-pressed') === 'true', "The user's selected pinned chord is exposed as selected.");
    const explorerNav = [...canvasElement.querySelectorAll('nav button')].find((button) => button.textContent?.includes('Chord explorer'));
    await userEvent.click(explorerNav!);
    await userEvent.click(pinnedNav!);
    assertRequirement('PINNED-7', pinnedAm?.getAttribute('aria-pressed') === 'true', "The user's selection survives leaving and returning to Pinned chords.");
    for (let attempt = 0; attempt < 40 && !canvasElement.querySelector('[data-testid="chord-details"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const details = canvasElement.querySelector('[data-testid="chord-details"]');
    assertRequirement('PINNED-1', Boolean(details), 'Selecting a pinned chord shows its chord details.');
    await expect(details!.className).not.toMatch(/border-white\/8|bg-black\/15/);
  },
};

export const PinnedFirstChordSelectedOnStartup: Story = {
  args: { initialChord: 'C' },
  beforeEach: () => resetStoryData(undefined, 'pinned', ['C', 'Am']),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="pinned-content"] button'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const content = canvasElement.querySelector('[data-testid="pinned-content"]');
    const firstChord = content?.querySelector<HTMLButtonElement>('button');
    assertRequirement('PINNED-6', firstChord?.textContent?.trim() === 'C' && firstChord.getAttribute('aria-pressed') === 'true', 'The first pinned chord starts selected.');
    for (let attempt = 0; attempt < 40 && !canvasElement.querySelector('[data-testid="chord-details"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    assertRequirement('PINNED-6', canvasElement.querySelector('[data-testid="chord-details"] p')?.textContent?.trim() === 'C', 'The selected first chord details render at startup.');
  },
};

export const PinnedInversionRestoresVoicing: Story = {
  args: { initialChord: 'Am' },
  beforeEach: () => resetStoryData(undefined, 'chord-explorer'),
  play: async ({ canvasElement }) => {
    const inversion = canvasElement.querySelector<HTMLButtonElement>('[data-testid="chord-details"] [aria-label="1st inversion"]');
    await expect(inversion).not.toBeNull();
    await userEvent.click(inversion!);
    const expectedKeys = ['72', '76', '81'];
    const previewKeys = () => [...canvasElement.querySelectorAll('[data-testid="global-piano-dock"] [data-preview="true"]')].map((key) => key.getAttribute('data-midi')).sort((a, b) => Number(a) - Number(b));
    assertRequirement('PINNED-VOICING-1', JSON.stringify(previewKeys()) === JSON.stringify(expectedKeys), `The selected first inversion uses its ascending MIDI voicing (got ${JSON.stringify(previewKeys())}).`);
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[data-testid="chord-details"] [aria-label="Pin Am/C"]')!);
    const pinnedNav = [...canvasElement.querySelectorAll('nav button')].find((button) => button.textContent?.includes('Pinned chords'));
    await expect(pinnedNav).not.toBeNull();
    await userEvent.click(pinnedNav!);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="pinned-content"] button'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const pinnedAmC = [...canvasElement.querySelectorAll('[data-testid="pinned-content"] button')].find((button) => button.textContent?.trim() === 'Am/C');
    await expect(pinnedAmC).not.toBeNull();
    if (pinnedAmC?.getAttribute('aria-pressed') !== 'true') await userEvent.click(pinnedAmC!);
    assertRequirement('PINNED-VOICING-1', JSON.stringify(previewKeys()) === JSON.stringify(expectedKeys), `Selecting a pinned inversion restores the exact MIDI keys that were pinned (got ${JSON.stringify(previewKeys())}).`);
  },
};

export const ChordExplorerWithoutPanels: Story = {
  beforeEach: () => resetStoryData(undefined, 'chord-explorer'),
  play: async ({ canvasElement }) => {
    const explorerNav = [...canvasElement.querySelectorAll('nav button')].find((button) => button.textContent?.includes('Chord explorer'));
    if (explorerNav) await userEvent.click(explorerNav);
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="chord-explorer-panel"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const panel = canvasElement.querySelector('[data-testid="chord-explorer-panel"]');
    const content = canvasElement.querySelector('[data-testid="chord-explorer-content"]');
    const details = canvasElement.querySelector('[data-testid="chord-details"]');
    const explorerLabel = [...canvasElement.querySelectorAll('[data-sidebar-label]')].find((label) => label.textContent?.trim() === 'Chord explorer');
    const explorerRow = explorerLabel?.closest('div.group');
    await expect(panel).not.toBeNull();
    assertRequirement('CHORD-EXPLORER-LAYOUT-5', Boolean(content?.className.includes('pt-3')), 'Chord Explorer begins with the compact Songs-view top margin.');
    assertRequirement('NAV-19', Boolean(explorerRow && explorerRow.getBoundingClientRect().width >= (canvasElement.querySelector('nav')?.getBoundingClientRect().width ?? 0) - 8), 'The Chord explorer highlight spans its full menu row.');
    await expect(details).not.toBeNull();
    await expect(panel!.querySelector('[data-slot="card"]')).toBeNull();
    await expect(details!.className).not.toMatch(/border-white\/8|bg-black\/15/);
    const chordInput = canvasElement.querySelector<HTMLInputElement>('#chord-name');
    await userEvent.clear(chordInput!);
    await userEvent.type(chordInput!, 'C');
    const rootInversion = canvasElement.querySelector<HTMLButtonElement>('[data-testid="chord-details"] [aria-label="Root position"]');
    assertRequirement('PIA-33-APPEARANCE-019', Boolean(rootInversion?.className.includes('data-[state=on]:bg-[color-mix(in_oklab,var(--primary)_10%,var(--background))]')), 'The selected root inversion uses the active theme primary tint.');
    const piano = canvasElement.querySelector('[aria-label="Global piano keyboard"]');
    assertRequirement('GLOBAL-KEYBOARD-012', !canvasElement.querySelector('[data-testid="global-keyboard-chord"]'), 'The global piano has no played chord or key label above its keys.');
    const pianoDock = canvasElement.querySelector<HTMLElement>('[data-testid="global-piano-dock"]');
    assertRequirement('CHORD-EXPLORER-KEYBOARD-7', Boolean(pianoDock && !/pt-[23]|pb-[1-9]/.test(pianoDock.className)), 'The global piano dock uses minimal padding around its keyboard.');
    assertRequirement('CHORD-EXPLORER-KEYBOARD-8', ['60', '64', '67'].every((note) => piano?.querySelector(`[data-midi="${note}"][data-preview="true"]`)), 'Selected chord tones appear as gray previews on the global keyboard.');
    const pianoInput = piano?.querySelector<HTMLElement>('[role="application"]');
    const verifyPianoInput = async () => {
      pianoInput?.focus();
      for (const code of ['KeyA', 'KeyD', 'KeyG', 'KeyJ']) pianoInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code, altKey: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 200));
      assertRequirement('CHORD-EXPLORER-PIANO-7', ['60', '64', '67', '71'].every((note) => piano?.querySelector(`[data-midi="${note}"][data-played="true"]`)), 'The computer keyboard plays four simultaneous notes.');
      for (const code of ['KeyA', 'KeyD', 'KeyG']) pianoInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code, altKey: true }));
      pianoInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code: 'KeyJ', altKey: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    };
    await verifyPianoInput();
    const inputTextBeforePlaying = chordInput?.value;
    chordInput?.focus();
    for (const code of ['KeyA', 'KeyD', 'KeyG']) chordInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code, altKey: true }));
    const repeatedNote = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, code: 'KeyG', altKey: true, repeat: true });
    chordInput?.dispatchEvent(repeatedNote);
    await new Promise((resolve) => window.setTimeout(resolve, 200));
    assertRequirement('CHORD-EXPLORER-PIANO-9', ['60', '64', '67'].every((note) => piano?.querySelector(`[data-midi="${note}"][data-played="true"]`)), 'Option-key notes play while editing a chord.');
    assertRequirement('CHORD-EXPLORER-PIANO-9', repeatedNote.defaultPrevented, 'Repeated Option-key presses do not insert characters into a chord field.');
    assertRequirement('CHORD-EXPLORER-PIANO-9', chordInput?.value === inputTextBeforePlaying, 'Option-key notes do not insert characters into the chord field.');
    for (const code of ['KeyA', 'KeyD', 'KeyG']) chordInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code, altKey: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    assertRequirement('CHORD-EXPLORER-PIANO-6', Boolean(canvasElement.querySelector('[data-testid="chord-details"]')) && Boolean(chordInput?.value.trim()), 'Releasing played notes retains the recognized chord and its theory.');
    const verifyRecognizedChordRecovery = async () => {
      const recognizedChord = chordInput?.value;
      for (const code of ['KeyW']) pianoInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code, altKey: true }));
      pianoInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code: 'KeyW', altKey: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      assertRequirement('CHORD-EXPLORER-PIANO-6', Boolean(canvasElement.querySelector('[data-testid="chord-details"]')) && chordInput?.value === recognizedChord, 'Releasing an incomplete note restores the previous recognized chord and its theory.');
      await userEvent.clear(chordInput!);
      await userEvent.type(chordInput!, 'C');
      for (const code of ['KeyD', 'KeyG', 'KeyK']) pianoInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code, altKey: true }));
      for (const code of ['KeyD', 'KeyG', 'KeyK']) pianoInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code, altKey: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      assertRequirement('CHORD-EXPLORER-PIANO-6', Boolean(canvasElement.querySelector('[data-testid="chord-details"] [aria-label="1st inversion"][aria-pressed="true"]')) && ['64', '67', '72'].every((note) => piano?.querySelector(`[data-midi="${note}"][data-preview="true"]`)), 'A fast release restores the recognized chord in its detected inversion.');
      await userEvent.click(canvasElement.querySelector('[data-testid="chord-details"] [aria-label="2nd inversion"]')!);
      assertRequirement('CHORD-EXPLORER-PIANO-6', Boolean(canvasElement.querySelector('[data-testid="chord-details"] [aria-label="2nd inversion"][aria-pressed="true"]')), 'The ordinary inversion controls remain available after restoring an inverted chord.');
      await userEvent.clear(chordInput!);
      await userEvent.type(chordInput!, 'C*');
      pianoInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'KeyW', altKey: true }));
      pianoInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code: 'KeyW', altKey: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      assertRequirement('CHORD-EXPLORER-PIANO-6', Boolean(canvasElement.querySelector('[data-testid="chord-details"]')) && chordInput?.value === 'C*', 'Releasing an incomplete note restores a starred chord selection.');
      await userEvent.clear(chordInput!);
      pianoInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'KeyW', altKey: true }));
      pianoInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code: 'KeyW', altKey: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      assertRequirement('CHORD-EXPLORER-PIANO-8', !canvasElement.querySelector('[data-testid="chord-details"]') && !chordInput?.value.trim() && !canvasElement.querySelector('[data-testid="chord-explorer-content"] [role="alert"]') && !canvasElement.textContent?.includes('A single note is being held.'), 'Releasing an unrecognized note with no saved chord clears transient selection and pending analysis.');
    };
    await verifyRecognizedChordRecovery();
  },
};

export const PlayedComputerChordHighlightsSongShard: Story = {
  beforeEach: () => resetStoryData(song('C G Am F')),
  play: async ({ canvasElement }) => {
    const { items } = await waitForLane(canvasElement);
    const firstChord = items[0]?.querySelector('button');
    const pianoInput = canvasElement.querySelector<HTMLElement>('[aria-label="Global piano keyboard"] [role="application"]');
    const verifyChordHighlight = async () => {
      pianoInput?.focus();
      for (const code of ['KeyA', 'KeyD', 'KeyG']) pianoInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code, altKey: true }));
      for (let attempt = 0; attempt < 40 && !firstChord?.className.includes('border-amber-200'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
      assertRequirement('CHORD-EXPLORER-SHARD-13', Boolean(firstChord?.className.includes('border-amber-200') && firstChord.className.includes('text-amber-100')), 'Playing a matching chord highlights its song shard.');
      for (const code of ['KeyA', 'KeyD', 'KeyG']) pianoInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code, altKey: true }));
      await new Promise((resolve) => window.setTimeout(resolve, 100));
      assertRequirement('CHORD-EXPLORER-SHARD-13', Boolean(firstChord && !firstChord.className.includes('border-amber-200')), 'Releasing the final note clears temporary chord shard feedback.');
    };
    await verifyChordHighlight();
    const chordInput = canvasElement.querySelector<HTMLInputElement>('[aria-label="Add chord to Verse line 1"]');
    const initialCount = canvasElement.querySelectorAll('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])').length;
    await userEvent.type(chordInput!, 'Dm');
    chordInput?.focus();
    chordInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'KeyA', altKey: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 25));
    assertRequirement('SONG-ADD-015', chordInput?.value === 'c4' && chordInput.getAttribute('data-capture-active') === 'true', 'The focused Add chord input previews and highlights a held computer-keyboard note immediately.');
    chordInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'KeyD', altKey: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 25));
    chordInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'KeyG', altKey: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 25));
    assertRequirement('SONG-ADD-015', chordInput?.value === 'C', 'The input preview updates to the detected chord as soon as it is recognized.');
    for (const code of ['KeyA', 'KeyD', 'KeyG']) chordInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code, altKey: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 25));
    assertRequirement('SONG-ADD-015', chordInput?.value === 'C' && chordInput.getAttribute('data-capture-active') !== 'true', 'The preview remains while the held-note highlight clears.');
    for (let attempt = 0; attempt < 30 && canvasElement.querySelectorAll('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])').length === initialCount; attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    assertRequirement('SONG-ADD-014', canvasElement.querySelectorAll('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])').length === initialCount + 1 && canvasElement.querySelector('[aria-label="Add chord to Verse line 1"]')?.getAttribute('value') === '', 'Releasing computer-keyboard notes in Add chord inserts the detected chord.');
    for (const code of ['KeyA', 'KeyD']) {
      chordInput?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code, altKey: true }));
      chordInput?.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code, altKey: true }));
    }
    for (let attempt = 0; attempt < 30 && canvasElement.querySelectorAll('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])').length === initialCount + 1; attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const addedSequence = [...canvasElement.querySelectorAll<HTMLElement>('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])')].at(-1)?.querySelector('button');
    assertRequirement('SONG-ADD-016', canvasElement.querySelectorAll('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])').length === initialCount + 2 && Boolean(addedSequence?.textContent?.includes('*')), 'Non-overlapping notes within the capture window add as a sequence.');
  },
};

export const SongsSidebarSelection: Story = {
  beforeEach: async () => {
    const firstSong = song('C G Am F');
    const secondSong = { ...song('Dm G C'), id: 'storybook-song-2', title: 'Blue in Green' };
    await resetStoryData([firstSong, secondSong]);
  },
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-sidebar-expanded] button[aria-current="page"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const songsLabel = [...canvasElement.querySelectorAll('[data-sidebar-label]')].find((label) => label.textContent?.trim() === 'Songs');
    const songsRow = songsLabel?.closest('div.group');
    const songContent = canvasElement.querySelector('[data-testid="songs-content"]');
    const selectedSongButton = canvasElement.querySelector('[data-sidebar-expanded] button[aria-current="page"]');
    assertRequirement('SONG-LAYOUT-016', Boolean(songContent?.className.includes('max-w-none')), 'Selected song content fills the available middle pane.');
    assertRequirement('NAV-15', Boolean(songsLabel && !songsLabel.closest('button')), 'Songs is a noninteractive sidebar label.');
    assertRequirement('NAV-16', Boolean(songsRow && !songsRow.textContent?.match(/\b2\b/) && !songsRow.className.includes('bg-white/10')), 'Songs has no count and no selected highlight.');
    const renderedSongCount = songContent?.querySelectorAll('[data-testid="song-card"]').length ?? -1;
    assertRequirement('NAV-17', renderedSongCount === 1, `The Songs view renders only the selected song (found ${renderedSongCount}, selected ${selectedSongButton?.textContent?.trim() ?? 'none'}).`);
    assertRequirement('NAV-18', Boolean(selectedSongButton?.parentElement?.className.includes('rounded-lg')), 'The selected song uses the rounded sidebar highlight.');
  },
};

export const SongsViewWithoutSelection: Story = {
  beforeEach: async () => {
    const firstSong = song('C G Am F');
    const secondSong = { ...song('Dm G C'), id: 'storybook-song-2', title: 'Blue in Green' };
    await resetStoryData([firstSong, secondSong]);
    window.sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: null, settingsReturnView: 'songs' }));
  },
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="songs-empty-selection"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const songContent = canvasElement.querySelector('[data-testid="songs-content"]');
    assertRequirement('NAV-17', Boolean(songContent && songContent.querySelectorAll('[data-testid="song-card"]').length === 0 && songContent.querySelector('[data-testid="songs-empty-selection"]')), 'The main pane does not list songs when none is selected.');
  },
};

export const SongDeletionConfirmation: Story = {
  beforeEach: () => resetStoryData(song('C G Am F')),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="Delete Autumn Leaves"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const songBefore = canvasElement.querySelector('[data-testid="song-card"]');
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[aria-label="Delete Autumn Leaves"]')!);
    const dialog = document.querySelector('[data-testid="song-deletion-confirmation"]');
    assertRequirement('SONG-DELETE-001', Boolean(songBefore && canvasElement.querySelector('[data-testid="song-card"]') && dialog), 'Deleting a song asks for confirmation without removing it.');
    assertRequirement('SONG-DELETE-002', Boolean(dialog?.textContent?.includes('Autumn Leaves')), 'The song confirmation names the song.');
    await userEvent.click([...dialog!.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Cancel')!);
    assertRequirement('SONG-DELETE-001', Boolean(canvasElement.querySelector('[data-testid="song-card"]')), 'Cancel keeps the song.');
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[aria-label="Delete Autumn Leaves"]')!);
  },
};

export const SectionDeletionConfirmation: Story = {
  beforeEach: () => resetStoryData(song('C G Am F')),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="Remove Verse"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[aria-label="Remove Verse"]')!);
    const dialog = document.querySelector('[data-testid="song-deletion-confirmation"]');
    assertRequirement('SONG-DELETE-001', Boolean(canvasElement.querySelector('[data-testid="song-card"]') && dialog), 'Deleting a section asks for confirmation without removing it.');
    assertRequirement('SONG-DELETE-002', Boolean(dialog?.textContent?.includes('Verse')), 'The section confirmation names the section.');
    await userEvent.click([...dialog!.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Cancel')!);
    assertRequirement('SONG-DELETE-001', Boolean(canvasElement.querySelector('[aria-label="Remove Verse"]')), 'Cancel keeps the section.');
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[aria-label="Remove Verse"]')!);
  },
};

export const SongDeletionAfterConfirmation: Story = {
  beforeEach: () => resetStoryData(song('C G Am F')),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="Delete Autumn Leaves"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[aria-label="Delete Autumn Leaves"]')!);
    await userEvent.click([...document.querySelectorAll('[data-testid="song-deletion-confirmation"] button')].find((button) => button.textContent?.trim() === 'Delete song')!);
    assertRequirement('SONG-DELETE-001', !canvasElement.querySelector('[data-testid="song-card"]'), 'Confirm removes the song.');
  },
};

export const SectionDeletionAfterConfirmation: Story = {
  beforeEach: () => resetStoryData(song('C G Am F')),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[aria-label="Remove Verse"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[aria-label="Remove Verse"]')!);
    await userEvent.click([...document.querySelectorAll('[data-testid="song-deletion-confirmation"] button')].find((button) => button.textContent?.trim() === 'Delete section')!);
    assertRequirement('SONG-DELETE-001', Boolean(canvasElement.querySelector('[data-testid="song-card"]') && !canvasElement.querySelector('[aria-label="Remove Verse"]')), 'Confirm removes the section only.');
  },
};

export const DenseSingleRow: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em F G')),
};

export const ExplicitRows: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em F G', { chordRowBreaks: [3, 6] })),
};

export const HandGroups: Story = {
  beforeEach: () =>
    resetStoryData(
      song('C G Am F Dm Em', {
        chordGroups: { left: [0, 1], right: [4, 5] },
      }),
    ),
};

export const LongLaneReversal: Story = {
  beforeEach: () => resetStoryData(song('C Dm Em F G Am Bdim C Dm Em F G')),
};

export const MidpointOscillation: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em F G')),
  play: async ({ canvasElement }) =>
    replayDragPath(canvasElement, 0, (items) => {
      const points = centers(items);
      const target = items[3]!.getBoundingClientRect();
      const midpoint = target.left + target.width / 2;
      return [
        points[1]!,
        points[2]!,
        ...Array.from({ length: 24 }, (_, index) => ({
          x: midpoint + (index % 2 ? 1 : -1),
          y: points[3]!.y,
        })),
      ];
    }),
};

export const RapidCrossAndReverse: Story = {
  beforeEach: () => resetStoryData(song('C Dm Em F G Am Bdim C Dm Em F G')),
  play: async ({ canvasElement }) =>
    replayDragPath(canvasElement, 0, (items) => {
      const points = centers(items);
      return [...points.slice(1), ...points.slice(1, -1).reverse()];
    }),
};

export const PauseAcrossRowBreak: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em F G', { chordRowBreaks: [3] })),
  play: async ({ canvasElement }) =>
    replayDragPath(canvasElement, 2, (items) => {
      const points = centers(items);
      return [points[3]!, points[4]!, points[5]!, points[5]!];
    }),
};

export const MidDragCreateGroup: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em')),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-chord-index="0"]', (items) => {
      const target = items[1]!.getBoundingClientRect();
      const x = target.left + target.width / 2;
      const y = target.top + target.height / 2;
      return Array.from({ length: 20 }, (_, index) => ({ x: x + (index % 2 ? 1 : -1), y }));
    });
    const source = canvasElement.querySelector<HTMLElement>('[data-chord-index="0"]');
    const target = canvasElement.querySelector<HTMLElement>('[data-chord-index="1"]');
    if (source && getComputedStyle(source).display !== 'none' && getComputedStyle(source).opacity !== '0') throw new Error('SONG-DND-030: the dragged shard remains visible at its source.');
    if (target?.dataset.dragPreview !== 'group') throw new Error('SONG-DND-029: midpoint jitter cancelled the group preview.');
    if (!canvasElement.querySelector('[data-testid="group-target-preview"] [data-drag-group-placeholder]')) throw new Error('SONG-DND-032: the target does not show a two-shard group preview.');
  },
};

export const MidDragCreateGroupInCompactRepeat: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em', {
    repeatRegions: [{ id: 'verse-repeat', startMeasureIndex: 1, endMeasureIndex: 2, times: 2 }],
  })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-chord-index="0"]', (items) => {
      const target = items[1]!.getBoundingClientRect();
      const x = target.left + target.width / 2;
      const y = target.top + target.height / 2;
      return Array.from({ length: 20 }, (_, index) => ({ x: x + (index % 2 ? 1 : -1), y }));
    });
    const target = canvasElement.querySelector('[data-chord-index="1"]');
    if (!canvasElement.querySelector('[data-repeat-region="verse-repeat"] [data-testid="group-target-preview"] [data-drag-group-placeholder]')) {
      throw new Error('SONG-DND-034: a repeated chord target shows the finished group preview.');
    }
    if (!target?.closest('[data-repeat-region="verse-repeat"]')) throw new Error('SONG-DND-034: target remains in compact repeat.');
  },
};

export const MidDragReorderInsideGroup: Story = {
  beforeEach: () =>
    resetDragStoryData(song('C G Am F Dm Em', { chordGroups: { left: [1, 2], right: [] } })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="1"]');
    if (!source) throw new Error('SONG-DND-031: the dragged shard is present before reordering.');
    source.scrollIntoView({ block: 'center', inline: 'center' });
    await document.fonts.ready;
    const sourceBounds = source.getBoundingClientRect();
    const sourceWidth = sourceBounds.width;
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="1"] button', () => {
      const target = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="2"]')!;
      const bounds = target.getBoundingClientRect();
      return Array.from({ length: 20 }, () => ({ x: (bounds.left + bounds.right) / 2 + 1, y: (bounds.top + bounds.bottom) / 2 + 1 }));
    }, '[data-testid="left-hand-group"] [data-chord-index="2"]');
    const group = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (group?.dataset.dragPreview !== 'reorder') throw new Error('SONG-DND-031: the within-group reorder target is unstable.');
    const placeholder = group.querySelector<HTMLElement>('[data-drag-source-placeholder]');
    const sibling = group.querySelector<HTMLElement>('[data-chord-index="2"]');
    if (!placeholder || !sibling) throw new Error('SONG-DND-031: the source slot and sibling remain inside the group.');
    if (Math.abs(placeholder.getBoundingClientRect().width - sourceWidth) > 1) {
      throw new Error('SONG-DND-031: the group source slot matches the dragged shard width.');
    }
    const placeholderBounds = placeholder.getBoundingClientRect();
    const siblingBounds = sibling.getBoundingClientRect();
    await expect(source.isConnected, 'SONG-DND-048: the original native drag source remains mounted').toBe(true);
    await expect(Math.hypot(siblingBounds.left - sourceBounds.left, siblingBounds.top - sourceBounds.top), 'SONG-DND-046: the sibling moves into the dragged shard slot').toBeLessThan(1);
    const horizontalGap = Math.max(siblingBounds.left - placeholderBounds.right, placeholderBounds.left - siblingBounds.right);
    const verticalGap = Math.max(siblingBounds.top - placeholderBounds.bottom, placeholderBounds.top - siblingBounds.bottom);
    const horizontallyAdjacent = horizontalGap >= 0 && horizontalGap <= 16 && verticalGap < 0;
    const verticallyAdjacent = verticalGap >= 0 && verticalGap <= 16 && horizontalGap < 0;
    if (!horizontallyAdjacent && !verticallyAdjacent) throw new Error('SONG-DND-031: the source slot stays adjacent to the sibling.');
  },
};

const assertStationaryGroupedShardPreview = async (canvasElement: HTMLElement, sourceIndex: number, targetIndex: number, position: 'before' | 'after') => {
  await waitForLane(canvasElement);
  const source = canvasElement.querySelector<HTMLElement>(`[data-testid="left-hand-group"] [data-chord-index="${sourceIndex}"]`)!;
  const targetElement = canvasElement.querySelector<HTMLElement>(`[data-chord-index="${targetIndex}"]`)!;
  targetElement.scrollIntoView({ block: 'center', inline: 'center' });
  await document.fonts.ready;
  const target = targetElement.getBoundingClientRect();
  const dataTransfer = new DataTransfer();
  const point = { clientX: position === 'before' ? target.left + 1 : target.right - 1, clientY: (target.top + target.bottom) / 2 };
  source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer, ...point }));
  await new Promise((resolve) => window.setTimeout(resolve, 50));
  const previews: string[][] = [];
  for (let step = 0; step < 40; step += 1) {
    const hovered = document.elementFromPoint(point.clientX, point.clientY)!;
    hovered.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer, ...point }));
    await new Promise((resolve) => window.setTimeout(resolve, 35));
    previews.push([...canvasElement.querySelectorAll<HTMLElement>('[data-chord-row] > div > *')]
      .filter((element) => element.hasAttribute('data-lane-item') || element.hasAttribute('data-drag-placeholder'))
      .filter((element) => getComputedStyle(element).display !== 'none' && getComputedStyle(element).opacity !== '0')
      .map((element) => element.hasAttribute('data-drag-placeholder') ? 'slot' : element.dataset.chordIndex ?? 'input'));
  }
  const expected = Array.from({ length: 6 }, (_, index) => String(index)).filter((index) => index !== String(sourceIndex));
  expected.splice(expected.indexOf(String(targetIndex)) + (position === 'after' ? 1 : 0), 0, 'slot');
  await expect(source.isConnected, 'SONG-DND-048: group collapse preserves the original native drag source').toBe(true);
  await expect([...new Set(previews.map((preview) => preview.join(',')))], 'SONG-DND-047: reflow beneath a stationary pointer keeps the same visible arrangement').toEqual([expected.join(',')]);
};

export const GroupedShardOverSingleStaysStable: Story = {
  beforeEach: () => resetDragStoryData(song('C G Am F Dm Em', { chordGroups: { left: [0, 1], right: [] } })),
  play: ({ canvasElement }) => assertStationaryGroupedShardPreview(canvasElement, 0, 2, 'after'),
};

export const GroupedTailShardOverSingleStaysStable: Story = {
  beforeEach: () => resetDragStoryData(song('C G Am F Dm Em', { chordGroups: { left: [4, 5], right: [] } })),
  play: ({ canvasElement }) => assertStationaryGroupedShardPreview(canvasElement, 4, 1, 'before'),
};

export const MidDragReorderInsideGroupBefore: Story = {
  beforeEach: () => resetDragStoryData(song('C G Am F Dm Em', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="1"]')!;
    source.scrollIntoView({ block: 'center', inline: 'center' });
    await document.fonts.ready;
    const sourceBounds = source.getBoundingClientRect();
    const target = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="0"]')!.getBoundingClientRect();
    const dataTransfer = new DataTransfer();
    const point = { clientX: target.left + 1, clientY: target.top + 1 };
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer, ...point }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    for (let step = 0; step < 20; step += 1) {
      document.elementFromPoint(point.clientX, point.clientY)!.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer, ...point }));
      await new Promise((resolve) => window.setTimeout(resolve, 35));
    }
    const sibling = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="0"]')!.getBoundingClientRect();
    await expect(Math.hypot(sibling.left - sourceBounds.left, sibling.top - sourceBounds.top), 'SONG-DND-046: reverse reorder slides the sibling into the original source slot').toBeLessThan(1);
    await expect(canvasElement.querySelectorAll('[data-drag-placeholder]'), 'SONG-DND-046: group reorder has exactly one destination slot').toHaveLength(1);
    await expect(source.isConnected, 'SONG-DND-048: reverse reorder preserves its original drag source').toBe(true);
    document.elementFromPoint(point.clientX, point.clientY)!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer, ...point }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const names = [...canvasElement.querySelectorAll('[data-testid="left-hand-group"] [data-lane-item] > span > button')].map((button) => button.textContent);
    await expect(names, 'SONG-DND-046: reverse drop commits the previewed order').toEqual(['G', 'C']);
  },
};

export const MidDragMoveShardOutOfGroup: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em', { chordGroups: { left: [0, 1], right: [4, 5] } })),
  play: async ({ canvasElement }) => {
    const { lane } = await waitForLane(canvasElement);
    const sourceGroup = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    const initialBounds = sourceGroup?.getBoundingClientRect();
    if (!sourceGroup || !initialBounds) throw new Error('SONG-DND-038: source group is present before dragging.');
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="0"] button');
    if (!source) throw new Error('SONG-DND-037: grouped source shard can start a drag.');
    const start = source.getBoundingClientRect();
    const dataTransfer = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: start.left + start.width / 2,
      clientY: start.top + start.height / 2,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));

    const point = { x: initialBounds.right, y: initialBounds.top + initialBounds.height / 2 };
    const dragOverAtStationaryPoint = () => {
      const target = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-lane-item]') ?? lane;
      target.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
        clientX: point.x,
        clientY: point.y,
      }));
    };

    dragOverAtStationaryPoint();
    await new Promise((resolve) => window.setTimeout(resolve, 35));
    if (canvasElement.querySelector('[data-testid="left-hand-group"]:not([data-drag-hidden])')) {
      throw new Error('SONG-DND-037: crossing the source-group edge starts an ungroup preview.');
    }
    for (let index = 0; index < 8; index += 1) {
      dragOverAtStationaryPoint();
      await new Promise((resolve) => window.setTimeout(resolve, 35));
      if (canvasElement.querySelector('[data-testid="left-hand-group"]:not([data-drag-hidden])')) {
        throw new Error('SONG-DND-037: stationary pointer reflow restores the source group mid-drag.');
      }
    }
    lane.dispatchEvent(new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: point.x,
      clientY: point.y,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (canvasElement.querySelector('[data-testid="left-hand-group"]:not([data-drag-hidden])')) {
      throw new Error('SONG-DND-041: dropping in the lane commits the ungroup operation.');
    }
    if (!canvasElement.querySelector('[data-testid="right-hand-group"]')) {
      throw new Error('SONG-GROUP-004: ungrouping preserves the other hand group.');
    }
  },
};

export const MidDragGroupedShardOntoSingleChord: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    const target = '[data-chord-index="2"]';
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>(target)!.getBoundingClientRect();
      const point = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
      return Array.from({ length: 20 }, () => point);
    }, target, true);
    const createdGroup = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (!createdGroup?.querySelector('[data-chord-index="0"]') || !createdGroup.querySelector('[data-chord-index="2"]')) {
      throw new Error('SONG-GROUP-002: a grouped shard and the single target form a new group.');
    }
  },
};

export const MidDragGroupedShardDroppedBeforeGroupPreview: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    const target = '[data-chord-index="2"]';
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>(target)!.getBoundingClientRect();
      return [{ x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 }];
    }, target, true);
    const createdGroup = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (!createdGroup?.querySelector('[data-chord-index="0"]') || !createdGroup.querySelector('[data-chord-index="2"]')) {
      throw new Error('SONG-GROUP-005: dropping before the preview delay still forms the group.');
    }
  },
};

export const MidDragGroupedShardGroupPreviewCollapsesSource: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    const target = '[data-chord-index="2"]';
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>(target)!.getBoundingClientRect();
      const point = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
      return Array.from({ length: 20 }, () => point);
    }, target);
    if (!canvasElement.querySelector('[data-testid="group-target-preview"]')) {
      throw new Error('SONG-DND-038: a grouped shard rests over a single-chord group preview.');
    }
    if (canvasElement.querySelector('[data-testid="left-hand-group"]:not([data-drag-hidden])')) {
      throw new Error('SONG-DND-038: the source group collapses during the group preview.');
    }
  },
};

export const MidDragUngroupShardInsideCompactRepeat: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', {
    chordGroups: { left: [1, 2], right: [] },
    repeatRegions: [{ id: 'group-repeat', startMeasureIndex: 1, endMeasureIndex: 2, times: 2 }],
  })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="1"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>('[data-chord-lane]')!.getBoundingClientRect();
      return Array.from({ length: 8 }, () => ({ x: bounds.right - 2, y: bounds.top + bounds.height / 2 }));
    }, '[data-chord-lane]');
    const repeat = canvasElement.querySelector<HTMLElement>('[data-repeat-region="group-repeat"]');
    if (!repeat?.querySelector('[data-chord-index="2"]')) {
      throw new Error('SONG-DND-039: the compact repeat still contains its ungrouped surviving shard.');
    }
  },
};

export const MidDragGroupPreviewDoesNotLeakToNextChord: Story = {
  beforeEach: () => resetStoryData(song('C G Am F')),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const firstTarget = '[data-chord-index="1"]';
    const secondTarget = canvasElement.querySelector<HTMLElement>('[data-chord-index="2"]');
    if (!secondTarget) throw new Error('SONG-DND-040: the next chord exists before dragging.');
    const bounds = secondTarget.getBoundingClientRect();
    await replayDragPath(canvasElement, '[data-chord-index="0"]', (items) => {
      const target = items[1]!.getBoundingClientRect();
      const point = { x: target.left + target.width * 0.48, y: (target.top + target.bottom) / 2 };
      return Array.from({ length: 20 }, () => point);
    }, firstTarget);
    if (!canvasElement.querySelector('[data-testid="group-target-preview"]')) {
      const preview = canvasElement.querySelector<HTMLElement>(firstTarget)?.dataset.dragPreview ?? 'none';
      throw new Error(`SONG-DND-040: the first target shows its completed group preview (got ${preview}).`);
    }
    secondTarget.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.left + bounds.width * 0.53,
      clientY: bounds.top + bounds.height / 2,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 35));
    if (canvasElement.querySelector('[data-chord-index="2"][data-drag-preview="group"]')) {
      throw new Error('SONG-DND-040: a prior target group hover does not extend to the next chord.');
    }
    if (canvasElement.querySelector('[data-chord-index="2"][data-drag-preview="reorder"]')) return;
    throw new Error('SONG-DND-040: crossing the next chord midpoint previews reorder immediately.');
  },
};

export const MidDragUngroupNoncontiguousShard: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm', { chordGroups: { left: [0, 3], right: [] } })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const target = canvasElement.querySelector<HTMLElement>('[data-chord-lane]')!.getBoundingClientRect();
      return Array.from({ length: 8 }, () => ({ x: (target.left + target.right) / 2, y: (target.top + target.bottom) / 2 }));
    }, '[data-chord-lane]');
    const lane = canvasElement.querySelector<HTMLElement>('[data-chord-lane]')!;
    const visibleIndexes = [...lane.querySelectorAll<HTMLElement>('[data-lane-item]:not([data-lane-item] [data-lane-item])')]
      .map((item) => Number(item.dataset.chordIndex));
    if (visibleIndexes.indexOf(3) < visibleIndexes.indexOf(1) || visibleIndexes.indexOf(3) < visibleIndexes.indexOf(2)) {
      throw new Error('SONG-DND-036: the remaining chord keeps its original lane position.');
    }
  },
};

export const MidDragReorderWholeGroup: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"]', (items) => {
      const target = centers(items);
      return [...target.slice(2, 5), ...target.slice(2, 5).reverse()];
    });
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (source && getComputedStyle(source).display !== 'none' && getComputedStyle(source).opacity !== '0') throw new Error('SONG-DND-033: the dragged group remains visible at its source.');
    if (!canvasElement.querySelector('[data-drag-preview="reorder"]')) throw new Error('SONG-DND-033: the destination reorder preview disappeared.');
  },
};

export const ChordDurationResize: Story = {
  beforeEach: () => resetStoryData(song('C G')),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const duration = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
    if (!duration) throw new Error('PIA-28-009: the visible duration marker is an accessible resize handle.');
    if (canvasElement.querySelector('select[aria-label^="Duration for"], input[type="range"], select[aria-label^="Start position for"]')) {
      throw new Error('PIA-28-009: duration and start-position editor controls are hidden.');
    }
    const durationDragEvent = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() });
    duration.dispatchEvent(durationDragEvent);
    if (!durationDragEvent.defaultPrevented) throw new Error('PIA-28-010: dragging the duration marker does not start chord reordering.');
    const bounds = duration.getBoundingClientRect();
    duration.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 0, clientX: bounds.right + 22 }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (Number(duration.dataset.durationUnits) !== 4 || canvasElement.querySelector('output[aria-live="polite"]')) {
      throw new Error('PIA-28-010: hovering without a pressed pointer does not edit duration.');
    }
    duration.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1, clientX: bounds.right - 2 }));
    if (canvasElement.querySelector('output[aria-live="polite"]')) {
      throw new Error('PIA-28-010: no bar-and-beat feedback appears before the duration moves.');
    }
    duration.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: bounds.right + 22 }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if ((canvasElement.querySelector('output[aria-live="polite"]') as HTMLElement | null)?.innerText !== 'Chord duration:\n1 bar and 2 beats') {
      throw new Error('PIA-28-016: drag feedback shows the exact chord duration.');
    }
    duration.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (Number(duration.dataset.durationUnits) !== 6) {
      throw new Error('PIA-28-002/006: dragging right commits a longer duration.');
    }
    const chordOrderAfterResize = [...canvasElement.querySelectorAll('[data-chord-lane] button:not([aria-label])')]
      .map((button) => button.textContent)
      .join(',');
    if (chordOrderAfterResize !== 'C,G') throw new Error('PIA-28-010: resizing duration leaves chord order unchanged.');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (Number(duration.dataset.durationUnits) !== 4) {
      throw new Error('PIA-28-006: one undo restores the duration from before the drag.');
    }
    duration.focus();
    duration.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (Number(duration.dataset.durationUnits) !== 5) throw new Error('PIA-28-009: keyboard arrows adjust duration by one unit.');
    const chordButton = canvasElement.querySelector('[data-chord-index="1"] button:not([aria-label])');
    chordButton?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const nameInput = canvasElement.querySelector('[aria-label="Edit chord G"]') as HTMLInputElement | null;
    if (!nameInput) throw new Error('SONG-CHORD-EDIT-001: double-click opens inline chord-name editing.');
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(nameInput, 'am');
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    nameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (canvasElement.querySelector('[data-chord-index="1"] button:not([aria-label])')?.textContent !== 'Am') {
      throw new Error('SONG-CHORD-EDIT-001: edited chord names are saved and normalized.');
    }
  },
};

export const MidEditChordDuration: Story = {
  beforeEach: () => resetStoryData(song('C G')),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const drag = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
    if (!drag) throw new Error('PIA-28-001: the duration marker provides the resize handle.');
    const bounds = drag.getBoundingClientRect();
    const chord = canvasElement.querySelector('[data-chord-index="0"] button:not([aria-label])') as HTMLElement | null;
    if (!chord) throw new Error('PIA-28-012: the chord shard is present before resizing.');
    const chordTop = chord.getBoundingClientRect().top;
    drag.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1, clientX: bounds.right - 2 }));
    drag.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: bounds.right + 118 }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if ((canvasElement.querySelector('output[aria-live="polite"]') as HTMLElement | null)?.innerText !== 'Chord duration:\n3 bars and 2 beats') {
      throw new Error('PIA-28-016: mid-edit feedback describes the current chord duration.');
    }
    if (chord.getBoundingClientRect().top !== chordTop) throw new Error('PIA-28-012: showing drag feedback does not move the chord shard vertically.');
  },
};

export const ChordDurationSizing: Story = {
  beforeEach: () => resetStoryData(song('C Gsus2', { chordGroups: { left: [], right: [] } })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const c = canvasElement.querySelector('[data-chord-index="0"] button:not([aria-label])') as HTMLElement | null;
    const gsus2 = canvasElement.querySelector('[data-chord-index="1"] button:not([aria-label])') as HTMLElement | null;
    const duration = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
    if (!c || !gsus2 || !duration) throw new Error('PIA-28-017: chord shards and duration marker render.');
    const verifyInitialDurationLayout = async () => {
      if (c.getBoundingClientRect().width < gsus2.getBoundingClientRect().width) throw new Error('PIA-28-017: the smallest chord shard matches Gsus2 width.');
      if (duration.getBoundingClientRect().width > c.getBoundingClientRect().width - 20) throw new Error('PIA-28-017: the duration marker has visible padding at both shard edges.');
      if (duration.getBoundingClientRect().top - c.getBoundingClientRect().bottom < 6) throw new Error('PIA-28-018/029: the duration marker retains visible spacing below the chord shard.');
      const addChord = c.closest('[data-chord-row]')?.querySelector('[data-chord-row-start]') as HTMLElement | null;
      if (!addChord || Math.abs(addChord.getBoundingClientRect().top - c.getBoundingClientRect().top) > 1) throw new Error(`PIA-28-023: Add chord aligns with the top of the chord shards (${addChord?.getBoundingClientRect().top}, ${c.getBoundingClientRect().top}).`);
      const addChordFrame = c.closest('[data-chord-row]')?.querySelector('[data-chord-input]') as HTMLElement | null;
      if (!addChordFrame || Math.abs(addChordFrame.getBoundingClientRect().top - c.getBoundingClientRect().top) > 1) throw new Error(`PIA-28-027: the Add chord input frame aligns to the shard rather than its duration (${addChordFrame?.getBoundingClientRect().top}, ${c.getBoundingClientRect().top}).`);
      if (addChordFrame && Number.parseFloat(getComputedStyle(addChordFrame).marginTop) > 0) throw new Error('PIA-28-027: the Add chord input has no vertical offset below its shard row.');
      for (const chordName of ['C', 'Gsus2']) {
        if (canvasElement.querySelectorAll(`button[aria-label="Remove ${chordName}"]`).length !== 1) throw new Error(`PIA-28-020: ${chordName} shows only one remove control.`);
      }
      if (duration.title !== 'Chord duration:\n1 bar and 0 beats') throw new Error('PIA-28-016: the duration tooltip names the current chord duration.');
    };
    await verifyInitialDurationLayout();
    const edge = duration.querySelector('[data-duration-resize-edge]') as HTMLElement | null;
    if (!edge) throw new Error('PIA-28-019: the right edge provides a hover-only vertical resize cue.');
    if (Math.abs(edge.getBoundingClientRect().right - c.getBoundingClientRect().right) > 1) throw new Error('PIA-28-022: the vertical resize cue reaches the chord shard edge.');
    if (edge.getBoundingClientRect().height < 18) throw new Error('PIA-28-025: the hover resize cue is taller than the duration marker.');
    if (edge.getBoundingClientRect().top < duration.getBoundingClientRect().top) throw new Error('PIA-28-025: the resize cue stays below the chord shard.');
    edge.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (edge.style.borderRightColor !== 'currentcolor') throw new Error('PIA-28-019: hovering reveals the vertical resize cue.');
    edge.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
    const line = duration.querySelector('[data-duration-bar]') as HTMLElement | null;
    if (line && line.getBoundingClientRect().width > c.getBoundingClientRect().width) throw new Error('PIA-28-017: a measure line never exceeds the smallest chord shard width.');
    duration.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1, clientX: duration.getBoundingClientRect().right - 2 }));
    duration.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: duration.getBoundingClientRect().right - 14 }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const verifyDurationResizing = async () => {
      const threeDotsMarker = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
      const threeDots = [...(threeDotsMarker?.querySelectorAll<HTMLElement>('[data-duration-dot]') ?? [])];
      const threeDotSpacing = threeDots[1]!.getBoundingClientRect().left - threeDots[0]!.getBoundingClientRect().left;
      duration.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: duration.getBoundingClientRect().right - 26 }));
      await new Promise((resolve) => window.setTimeout(resolve, 50));
      const beatOnlyMarker = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
      const dots = [...(beatOnlyMarker?.querySelectorAll<HTMLElement>('[data-duration-dot]') ?? [])];
      const twoDotSpacing = dots[1]!.getBoundingClientRect().left - dots[0]!.getBoundingClientRect().left;
      if (dots.length !== 2 || Math.abs(twoDotSpacing - threeDotSpacing) > 1) throw new Error('PIA-28-021: two beat dots use the same spacing as three beat dots.');
      duration.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: duration.getBoundingClientRect().right + 118 }));
      await new Promise((resolve) => window.setTimeout(resolve, 50));
      const resized = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
      if (!resized?.querySelector('[data-duration-bar]') || resized.querySelector('[data-duration-multiplier]')?.textContent !== '×3' || resized.querySelectorAll('[data-duration-dot]').length !== 2) {
        throw new Error('PIA-28-013/015: three bars and two beats show a line, multiplier, and two dots.');
      }
      const bar = resized.querySelector('[data-duration-bar]')!.getBoundingClientRect();
      const multiplier = resized.querySelector('[data-duration-multiplier]')!.getBoundingClientRect();
      if (Math.abs((bar.top + bar.height / 2) - (multiplier.top + multiplier.height / 2)) > 2) throw new Error('PIA-28-024: the multiplier is vertically centered on the bar.');
      if (resized.title !== 'Chord duration:\n3 bars and 2 beats' || resized.getAttribute('aria-label') !== 'Duration for C, 3 bars and 2 beats') throw new Error('PIA-28-015/016: tooltip and accessible label show total chord duration.');
      if ((canvasElement.querySelector('output[aria-live="polite"]') as HTMLElement | null)?.innerText !== 'Chord duration:\n3 bars and 2 beats') throw new Error('PIA-28-016: live feedback matches the duration tooltip.');
      const resizedChord = canvasElement.querySelector('[data-chord-index="0"] button:not([aria-label])') as HTMLElement | null;
      if (resizedChord && resized.getBoundingClientRect().width > resizedChord.getBoundingClientRect().width - 20) throw new Error('PIA-28-017: resizing keeps the duration marker inset from the chord shard edges.');
      resized?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      const committedBounds = resized?.getBoundingClientRect();
      if (resized && committedBounds) {
        resized.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1, clientX: committedBounds.right - 2 }));
        resized.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: committedBounds.right - 146 }));
        resized.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      }
    };
    await verifyDurationResizing();
    const focusedAddChord = canvasElement.querySelector('[data-chord-row-start]') as HTMLElement | null;
    focusedAddChord?.focus();
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (canvasElement.ownerDocument.activeElement !== focusedAddChord) throw new Error('PIA-28-027: the aligned Add chord input remains focusable.');
  },
};

export const ChordLaneLayout: Story = {
  beforeEach: () => resetStoryData(song('C C^7 F F C', { lyrics: 'Hello there', chordGroups: { left: [], right: [] } })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    const shards = [...canvasElement.querySelectorAll<HTMLElement>('[data-chord-index] button:not([aria-label])')];
    const durations = [...canvasElement.querySelectorAll<HTMLElement>('[data-chord-index] [data-duration-handle]')];
    const addChord = canvasElement.querySelector('[data-chord-input] input') as HTMLElement | null;
    const lyrics = canvasElement.querySelector('[data-testid="lyrics-editor"]') as HTMLElement | null;
    if (!shards.length || shards.length !== durations.length || !addChord || !lyrics) throw new Error('PIA-28-028/030: chords, durations, Add chord, and lyrics render.');
    const lastShard = shards.at(-1)!;
    if (Math.abs(addChord.getBoundingClientRect().top - lastShard.getBoundingClientRect().top) > 1) {
      throw new Error(`PIA-28-030: Add chord aligns with the last shard in its row (${addChord.getBoundingClientRect().top}, ${lastShard.getBoundingClientRect().top}).`);
    }
    for (const [index, duration] of durations.entries()) {
      if (duration.getBoundingClientRect().top - shards[index]!.getBoundingClientRect().bottom > 10) {
        throw new Error(`PIA-28-029: duration marker ${index} has half-sized spacing below its chord shard.`);
      }
    }
    if (lyrics.getBoundingClientRect().top <= durations.at(-1)!.getBoundingClientRect().bottom) {
      throw new Error('PIA-28-028: lyrics render below the chord and duration row.');
    }
    await userEvent.hover(addChord);
    addChord.focus();
  },
};

export const EmptyLyricsPlaceholderOnHover: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { lyrics: '', chordGroups: { left: [], right: [] } })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const lyrics = canvasElement.querySelector('[data-testid="lyrics-editor"]') as HTMLElement | null;
    if (!lyrics) throw new Error('PIA-9-LYRICS-014: Empty lyrics editor renders.');
    const opacity = () => getComputedStyle(lyrics, '::before').opacity;
    if (opacity() !== '0') throw new Error('PIA-9-LYRICS-014: The empty Lyrics placeholder stays hidden until hover.');
    if (!lyrics.className.includes('hover:empty:before:opacity-100')) throw new Error('PIA-9-LYRICS-014: The empty Lyrics placeholder has a hover-only reveal rule.');
  },
};

export const AddChordBelowLyrics: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { lyrics: 'Autumn leaves' })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const input = canvasElement.querySelector<HTMLInputElement>('[data-testid="add-chord-below-lyrics"] input');
    if (!input) throw new Error('PIA-28-034: Add chord appears below lyrics.');
    input.focus();
    for (let attempt = 0; attempt < 40 && !canvasElement.querySelector('[aria-label="Add chord to Verse line 2"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 25));
    const nextRow = canvasElement.querySelector<HTMLInputElement>('[aria-label="Add chord to Verse line 2"]');
    if (!nextRow) throw new Error('PIA-28-034: Focusing the bottom input opens a new chord row.');
    await userEvent.type(nextRow, 'Dm{Enter}');
    await expect(canvasElement.querySelector('[data-chord-row-break="true"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-chord-lane]')?.textContent).toContain('Dm');
  },
};

export const SectionPlaybackPrimaryHighlight: Story = {
  beforeEach: () => resetStoryData(song('F#m D A E')),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const speaker = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Play Verse chords"]');
    if (!speaker) throw new Error('SONG-PLAY-026: Section speaker is available.');
    await userEvent.click(speaker);
    for (let attempt = 0; attempt < 40 && !canvasElement.querySelector('[data-section-playback="current"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 25));
    const current = canvasElement.querySelector<HTMLElement>('[data-section-playback="current"]');
    const following = canvasElement.querySelector<HTMLElement>('[data-section-playback="following"]');
    await expect(current?.textContent).toBe('F#m');
    await expect(current?.className).toContain('bg-primary');
    await expect(current?.className).toContain('text-primary-foreground');
    await expect(following?.className).toContain('border-primary');
    const globalPiano = canvasElement.querySelector('[data-testid="global-piano-dock"]');
    const highlightedPitches = [...(globalPiano?.querySelectorAll<HTMLElement>('[data-played="true"]') ?? [])].map((key) => Number(key.dataset.midi));
    for (const pitch of [66, 69, 73]) {
      await expect(highlightedPitches, `SONG-PLAY-026: F-sharp minor chord tones appear gray on the global piano; highlighted pitches: ${highlightedPitches.join(', ')}.`).toContain(pitch);
    }
  },
};

export const SectionSequenceHighlightsPlayedNotes: Story = {
  beforeEach: () => resetStoryData(song('C*', { midiSequences: [[{ pitch: 66, start: 0, duration: 400 }, { pitch: 69, start: 400, duration: 400 }, { pitch: 73, start: 800, duration: 400 }]] })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const speaker = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Play Verse chords"]');
    if (!speaker) throw new Error('SONG-PLAY-034: Section speaker is available.');
    await userEvent.click(speaker);
    for (let attempt = 0; attempt < 40 && !canvasElement.querySelector('[data-section-playback="current"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 25));
    const globalPiano = canvasElement.querySelector('[data-testid="global-piano-dock"]');
    const highlightedPitches = [...(globalPiano?.querySelectorAll<HTMLElement>('[data-played="true"]') ?? [])].map((key) => Number(key.dataset.midi));
    for (const pitch of [66, 69, 73]) await expect(highlightedPitches, `SONG-PLAY-034: global piano highlights sequence pitch ${pitch}.`).toContain(pitch);
    await expect(highlightedPitches, 'SONG-PLAY-034: sequence notes take precedence over the C-major label.').not.toContain(60);
  },
};

export const AccountSettingsPane: Story = {
  beforeEach: () => resetStoryData(undefined, 'chord-explorer'),
  play: async ({ canvasElement }) => {
    const accountButton = canvasElement.querySelector<HTMLButtonElement>('[aria-label="Account: Anonymous, Gratis"]');
    assertRequirement('SETTINGS-65', Boolean(accountButton), 'The app account menu is available.');
    await userEvent.click(accountButton!);
    let settingsMenuItem: HTMLElement | undefined;
    for (let attempt = 0; attempt < 80 && !settingsMenuItem; attempt++) {
      settingsMenuItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.trim() === 'Settings');
      if (!settingsMenuItem) await new Promise((resolve) => window.setTimeout(resolve, 25));
    }
    assertRequirement('SETTINGS-65', Boolean(settingsMenuItem), 'The account menu exposes Settings.');
    await userEvent.click(settingsMenuItem!);

    const accountSection = document.querySelector<HTMLElement>('[data-testid="settings-section-general"]');
    const accountCard = accountSection?.querySelector('[data-testid="account-settings-card"]');
    for (let attempt = 0; attempt < 80 && !accountCard?.getClientRects().length; attempt++) await new Promise((resolve) => window.setTimeout(resolve, 25));
    assertRequirement('SETTINGS-65', Boolean(accountSection && !accountSection.hidden && accountSection.getClientRects().length && accountSection.querySelector('h1')?.textContent?.includes('Account sync') && accountCard?.getClientRects().length), 'Account settings visibly show their heading and account controls.');

    const settingsNav = document.querySelector<HTMLElement>('[aria-label="Settings categories"]');
    const selectCategory = async (name: string) => {
      const button = [...(settingsNav?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((item) => item.textContent?.trim() === name);
      assertRequirement('SETTINGS-65', Boolean(button), `${name} settings category is available.`);
      await userEvent.click(button!);
    };
    await selectCategory('AI');
    assertRequirement('SETTINGS-65', Boolean(document.querySelector('[data-testid="settings-section-ai"] h1')?.textContent?.includes('AI settings')), 'AI settings appear after selection.');
    await selectCategory('Account');
    assertRequirement('SETTINGS-65', Boolean(accountSection && !accountSection.hidden && accountSection.getClientRects().length && accountSection.querySelector('[data-testid="account-settings-card"]')?.getClientRects().length), 'Account controls visibly return after switching categories.');
  },
};

export const InversionThemeTint: Story = {
  args: { initialChord: 'C' },
  beforeEach: () => resetStoryData(undefined, 'chord-explorer'),
  play: async ({ canvasElement }) => {
    for (let attempt = 0; attempt < 80 && !canvasElement.querySelector('[data-testid="chord-details"] [aria-label="Root position"]'); attempt++) await new Promise((resolve) => window.setTimeout(resolve, 50));
    const selectedInversion = canvasElement.querySelector<HTMLElement>('[data-testid="chord-details"] [aria-label="Root position"]');
    assertRequirement('PIA-33-APPEARANCE-019', Boolean(selectedInversion?.className.includes('data-[state=on]:bg-[color-mix(in_oklab,var(--primary)_10%,var(--background))]')), 'The selected root inversion uses the active theme primary tint.');
  },
};

export const WholeGroupDropAfterChord: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em', { chordGroups: { left: [4, 5], right: [] } })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"]', (items) => {
      const target = items[1]!.getBoundingClientRect();
      return [{ x: target.right - 1, y: target.top + target.height / 2 }];
    }, '[data-chord-index="1"]', true);
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const names = [...canvasElement.querySelectorAll('[data-lane-item] button:not([data-duration-handle])')].map((button) => button.textContent).filter(Boolean);
    await expect(names, 'SONG-DND-042: whole-group drop follows its after preview').toEqual(['C', 'G', 'Dm', 'Em', 'Am', 'F']);
  },
};

export const WholeGroupDropInOtherSection: Story = {
  beforeEach: () => {
    const fixture = song('C G Am F', { chordGroups: { left: [0, 1], right: [] } });
    fixture.sections.push({ id: 'chorus', name: 'Chorus', progression: 'D A Bm G', chordGroups: { left: [0, 1], right: [] } });
    return resetStoryData(fixture);
  },
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const names = () => [...canvasElement.querySelectorAll('[data-lane-item] button:not([data-duration-handle])')].map((button) => button.textContent).filter(Boolean);
    const before = names();
    const selector = '[data-section-id="chorus"] [data-chord-index="2"]';
    await replayDragPath(canvasElement, '[data-section-id="verse"] [data-testid="left-hand-group"]', () => {
      const target = canvasElement.querySelector(selector)!.getBoundingClientRect();
      return [{ x: target.right - 1, y: target.top + target.height / 2 }];
    }, selector, true);
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    await expect(names(), 'SONG-DND-043: foreign-section group drop preserves both sections').toEqual(before);
  },
};

const previewActualShardDragImage = async (canvasElement: HTMLElement, selector: string) => {
  await waitForLane(canvasElement);
  await document.fonts.ready;
  const source = canvasElement.querySelector<HTMLElement>(selector)!;
  const bounds = source.getBoundingClientRect();
  source.dispatchEvent(new DragEvent('dragstart', {
    bubbles: true, cancelable: true, dataTransfer: new DataTransfer(),
    clientX: bounds.left + 16, clientY: bounds.top + 10,
  }));
  const image = document.querySelector<HTMLElement>('[data-chord-drag-image]')!;
  await expect(image, 'SONG-DND-045: drag image copies the complete rendered shard').not.toBeNull();
  await expect(image.getBoundingClientRect().width, 'SONG-DND-045: drag image retains source width').toBeCloseTo(bounds.width, 1);
  await expect(image.getBoundingClientRect().height, 'SONG-DND-045: drag image retains source height').toBeCloseTo(bounds.height, 1);
  await expect(image.querySelectorAll('[data-duration-handle]').length, 'SONG-DND-045: drag image includes duration markers').toBe(source.querySelectorAll('[data-duration-handle]').length);
  const label = source.querySelector('button')!;
  const imageLabel = image.querySelector('button')!;
  for (const property of ['background-color', 'color', 'border-radius', 'font-size']) {
    await expect(getComputedStyle(imageLabel).getPropertyValue(property), `SONG-DND-045: drag image preserves ${property}`).toBe(getComputedStyle(label).getPropertyValue(property));
  }
  // Expose the actual setDragImage element below its source for screenshot inspection.
  Object.assign(image.style, { left: `${bounds.left + 16}px`, top: `${bounds.bottom + 48}px` });
};

export const FullSizeShardDragImageLight: Story = {
  beforeEach: async () => {
    const restoreState = restoreDragImageStoryState();
    document.querySelector('[data-chord-drag-image]')?.remove();
    await resetStoryData(song('C F G A'));
    window.localStorage.setItem('breezypiano-theme', 'light');
    applyAppearanceTheme(document, 'light');
    return restoreState;
  },
  play: ({ canvasElement }) => previewActualShardDragImage(canvasElement, '[data-chord-index="0"]'),
};

export const FullSizeGroupDragImageDark: Story = {
  beforeEach: async () => {
    const restoreState = restoreDragImageStoryState();
    document.querySelector('[data-chord-drag-image]')?.remove();
    await resetStoryData(song('C F G A', { chordGroups: { left: [0, 1], right: [] } }));
    window.localStorage.setItem('breezypiano-theme', 'dark');
    applyAppearanceTheme(document, 'dark');
    return restoreState;
  },
  play: ({ canvasElement }) => previewActualShardDragImage(canvasElement, '[data-testid="left-hand-group"]'),
};
