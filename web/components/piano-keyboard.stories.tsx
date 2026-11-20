import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { applyAppearanceTheme } from '../lib/appearance-theme';
import { PianoKeyboard } from './piano-keyboard';
import { useGlobalPianoZoom } from './use-global-piano-zoom';
import type { CSSProperties } from 'react';

function ZoomableGlobalPiano() {
  const { dockRef, zoom } = useGlobalPianoZoom();
  return <div data-app-shell className="min-h-96" style={{ '--global-piano-zoom': zoom } as CSSProperties}>
    <div ref={dockRef} data-testid="global-piano-dock" className="fixed inset-x-0 bottom-0">
      <PianoKeyboard activeNotes={[]} interactive onToggleNote={() => {}} ariaLabel="Global piano keyboard" className="rounded-none border-0 shadow-none" zoom={zoom} />
    </div>
  </div>;
}

const meta = {
  title: 'Piano/PianoKeyboard',
  component: PianoKeyboard,
  parameters: { a11y: { test: 'error' } },
  args: { activeNotes: [60, 64, 67], fitToWidth: true },
} satisfies Meta<typeof PianoKeyboard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ActiveChord: Story = {};

export const GlobalPianoFit: Story = {
  render: () => <ZoomableGlobalPiano />,
  beforeEach: () => { window.localStorage.removeItem('breezypiano-global-piano-zoom'); },
  play: async ({ canvasElement }) => {
    const viewport = within(canvasElement).getByRole('application', { name: 'Global piano keyboard scroll area' });
    const last = viewport.querySelector<HTMLElement>('[data-midi="108"]')!;
    await waitFor(() => expect(last.getBoundingClientRect().right, 'GLOBAL-KEYBOARD-010: all keys fit initially').toBeLessThanOrEqual(viewport.getBoundingClientRect().right));
  },
};

export const GlobalPianoZoom: Story = {
  render: () => <ZoomableGlobalPiano />,
  beforeEach: () => { window.localStorage.removeItem('breezypiano-global-piano-zoom'); },
  play: async ({ canvasElement }) => {
    const viewport = within(canvasElement).getByRole('application', { name: 'Global piano keyboard scroll area' });
    const first = viewport.querySelector<HTMLElement>('[data-midi="21"]')!;
    const last = viewport.querySelector<HTMLElement>('[data-midi="108"]')!;
    await waitFor(() => expect(last.getBoundingClientRect().right, 'GLOBAL-KEYBOARD-010: all keys fit initially').toBeLessThanOrEqual(viewport.getBoundingClientRect().right));
    const width = first.getBoundingClientRect().width;
    const anchoredKey = viewport.querySelector<HTMLElement>('[data-midi="60"]')!;
    const anchor = anchoredKey.getBoundingClientRect().left + anchoredKey.getBoundingClientRect().width / 2;
    for (let index = 0; index < 2; index++) viewport.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -125, clientX: anchor, bubbles: true, cancelable: true }));
    await waitFor(() => expect(first.getBoundingClientRect().width, 'GLOBAL-KEYBOARD-018: gesture enlarges keys').toBeGreaterThan(width));
    await waitFor(() => expect(Math.abs(anchoredKey.getBoundingClientRect().left + anchoredKey.getBoundingClientRect().width / 2 - anchor), 'GLOBAL-KEYBOARD-018: note under gesture stays in place').toBeLessThan(3));
    await expect(Number(window.localStorage.getItem('breezypiano-global-piano-zoom')), 'GLOBAL-KEYBOARD-020: zoom is saved').toBeGreaterThan(0);
  },
};

export const GlobalPianoRestoresSavedZoom: Story = {
  render: () => <ZoomableGlobalPiano />,
  beforeEach: () => { window.localStorage.setItem('breezypiano-global-piano-zoom', '1.2'); },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-app-shell]')?.getAttribute('style'), 'GLOBAL-KEYBOARD-020: saved zoom is applied on initial render').toContain('--global-piano-zoom: 1.2'));
  },
};

export const PrimaryHighlightedKeys: Story = {
  args: { activeNotes: [60, 61, 64] },
  render: (args) => <div data-app-shell><PianoKeyboard {...args} /></div>,
  play: async ({ canvasElement }) => {
    const keys = canvasElement.querySelectorAll('[data-active="true"]');
    await expect(keys, 'GLOBAL-KEYBOARD-017: primary highlights include white and black keys').toHaveLength(3);
  },
};

export const HoveredKey: Story = {
  args: { activeNotes: [], previewNotes: [60, 61, 64] },
  render: (args) => <div data-app-shell><PianoKeyboard {...args} /></div>,
  beforeEach: () => {
    applyAppearanceTheme(document, 'dark');
    return () => applyAppearanceTheme(document, 'light');
  },
  play: async ({ canvasElement }) => {
    const whiteKey = canvasElement.querySelector<HTMLElement>('[data-midi="64"]');
    const unhighlightedWhiteKey = canvasElement.querySelector<HTMLElement>('[data-midi="65"]');
    const blackKey = canvasElement.querySelector<HTMLElement>('[data-midi="61"]');
    await expect(whiteKey, 'GLOBAL-KEYBOARD-016: white key renders').not.toBeNull();
    await expect(unhighlightedWhiteKey, 'GLOBAL-KEYBOARD-016: unhighlighted white key renders').not.toBeNull();
    await expect(blackKey, 'GLOBAL-KEYBOARD-016: black key renders').not.toBeNull();
    await expect(unhighlightedWhiteKey!, 'GLOBAL-KEYBOARD-016: normal white key hover stays faint in dark theme').toHaveClass('hover:from-stone-200/50', 'hover:to-stone-300/50');
    await expect(whiteKey!, 'GLOBAL-KEYBOARD-016: highlighted white keys use the shared hover tint').toHaveClass('hover:from-stone-200', 'hover:to-stone-400/90');
    await userEvent.hover(whiteKey!);
    await expect(whiteKey!.querySelector('small')).toHaveClass('group-hover/piano-key:font-bold');
    await userEvent.hover(blackKey!);
    await expect(blackKey!.querySelector('small')).toHaveClass('group-hover/piano-key:text-zinc-200');
    await userEvent.hover(whiteKey!);
  },
};

export const LightThemeActiveChord: Story = {
  render: (args) => <div data-app-shell><PianoKeyboard {...args} /></div>,
  beforeEach: () => {
    applyAppearanceTheme(document, 'light');
    return () => applyAppearanceTheme(document, 'light');
  },
  play: async ({ canvasElement }) => {
    const activeKey = canvasElement.querySelector<HTMLElement>('[data-midi="60"][data-active="true"]');
    await expect(activeKey, 'PIA-33-APPEARANCE-007: active C4 renders').not.toBeNull();
    await expect(getComputedStyle(activeKey!).borderColor, 'PIA-33-APPEARANCE-007: active light-theme key uses blue').toBe('rgb(59, 130, 246)');
  },
};

export const LightThemeStrongPlayedChord: Story = {
  args: { activeNotes: [60, 64, 67], playedNotes: [60, 64, 67], playedNotesStrong: true },
  render: (args) => <div data-app-shell><PianoKeyboard {...args} /></div>,
  beforeEach: () => {
    applyAppearanceTheme(document, 'light');
    return () => applyAppearanceTheme(document, 'light');
  },
  play: async ({ canvasElement }) => {
    const playedKey = canvasElement.querySelector<HTMLElement>('[data-midi="60"][data-active="true"][data-played="true"][data-played-strong="true"]');
    await expect(playedKey, 'PIA-33-APPEARANCE-009: matching held C4 is both active and played').not.toBeNull();
    const ringColor = getComputedStyle(playedKey!).getPropertyValue('--tw-ring-color').trim();
    const playedColor = getComputedStyle(document.documentElement).getPropertyValue('--app-key-played-ring').trim();
    await expect(ringColor, 'PIA-33-APPEARANCE-009: strong played ring follows the light key accent').toBe(playedColor);
    await expect(getComputedStyle(playedKey!).boxShadow, 'PIA-33-APPEARANCE-009: strong played glow follows the light key accent').toContain('rgba(59, 130, 246');
  },
};

export const InitialC4Centering: Story = {
  args: { activeNotes: [], previewNotes: [], initialCenterNote: 60, fitToWidth: false },
  play: async ({ canvasElement }) => {
    const viewport = canvasElement.querySelector<HTMLElement>('[role="application"]');
    const c4 = canvasElement.querySelector<HTMLElement>('[data-midi="60"]');
    await expect(viewport, 'CHORD-EXPLORER-KEYBOARD-10: global piano viewport should render').not.toBeNull();
    await expect(c4, 'CHORD-EXPLORER-KEYBOARD-10: C4 should render').not.toBeNull();
    const viewportBounds = viewport!.getBoundingClientRect();
    const keyBounds = c4!.getBoundingClientRect();
    await expect(Math.abs((keyBounds.left + keyBounds.width / 2) - (viewportBounds.left + viewportBounds.width / 2)), 'CHORD-EXPLORER-KEYBOARD-10: C4 should open centered').toBeLessThan(30);
  },
};

export const FittedBlackKeyProportions: Story = {
  args: { fitToWidth: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const whiteKey = canvasElement.querySelector<HTMLElement>('[data-midi="60"]');
    const blackKey = canvasElement.querySelector<HTMLElement>('[data-midi="61"]');
    await expect(whiteKey).not.toBeNull();
    await expect(blackKey).not.toBeNull();
    await expect(Math.abs(blackKey!.getBoundingClientRect().width / whiteKey!.getBoundingClientRect().width - 0.66), 'PIA-30-OVERVIEW-018: fitted black keys must stay proportional to fitted white keys').toBeLessThan(0.03);
    await expect(canvas.getByRole('application', { name: 'Piano keyboard scroll area' })).toBeVisible();
  },
};

export const FixedWidthBlackKeyProportions: Story = {
  args: { fitToWidth: false },
  play: async ({ canvasElement }) => {
    const whiteKey = canvasElement.querySelector<HTMLElement>('[data-midi="60"]');
    const blackKey = canvasElement.querySelector<HTMLElement>('[data-midi="61"]');
    await expect(whiteKey).not.toBeNull();
    await expect(blackKey).not.toBeNull();
    await expect(Math.abs(blackKey!.getBoundingClientRect().width / whiteKey!.getBoundingClientRect().width - 0.66), 'PIA-30-OVERVIEW-018: fixed black keys must stay proportional to fixed white keys').toBeLessThan(0.03);
  },
};

export const HeldNotesAfterPartialChordRelease: Story = {
  args: { activeNotes: [60, 67], centerNotes: [60, 67], playedNotes: [60, 67], interactive: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const note of ['C4', 'G4']) await expect(canvas.getByRole('button', { name: note })).toHaveAttribute('data-active', 'true');
    await expect(canvas.getByRole('button', { name: 'E4' })).not.toHaveAttribute('data-active', 'true');
  },
};

export const Inactive: Story = {
  args: { activeNotes: [] },
};

export const Interactive: Story = {
  args: { activeNotes: [], interactive: true },
};

export const Hints: Story = {
  args: {
    activeNotes: [60],
    hintNotes: [64, 67],
    playedNotes: [55],
    playedNotesStrong: true,
  },
};

export const GuidedChordHints: Story = {
  args: {
    activeNotes: [],
    hintNotes: [60, 61],
    guided: true,
    fitToWidth: false,
  },
  play: async ({ canvasElement }) => {
    const currentWhite = canvasElement.querySelector<HTMLElement>('[data-midi="60"]');
    const currentBlack = canvasElement.querySelector<HTMLElement>('[data-midi="61"]');
    for (const key of [currentWhite, currentBlack]) await expect(key).not.toBeNull();
    await expect(currentWhite).toHaveClass('from-stone-100');
    await expect(currentWhite).not.toHaveClass('ring-2');
    await expect(currentBlack).toHaveClass('from-stone-400');
    await expect(currentBlack).not.toHaveClass('from-stone-400/50');
    await expect(currentBlack).not.toHaveClass('ring-2');
    await expect(canvasElement.querySelector('[class*="opacity-"]')).toBeNull();
  },
};

export const PreviewNotes: Story = {
  args: { activeNotes: [60], previewNotes: [60, 61, 64, 67], centerPreviewNotesWithActive: true, fitToWidth: true, interactive: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'C4' })).toHaveAttribute('data-active', 'true');
    await expect(canvas.getByRole('button', { name: 'E4' })).toHaveAttribute('data-preview', 'true');
    await expect(canvas.getByRole('button', { name: 'E4' })).not.toHaveAttribute('data-active', 'true');
    const previewBlackKey = canvasElement.querySelector<HTMLElement>('[data-midi="61"][data-preview="true"]');
    await expect(previewBlackKey, 'PIA-33-APPEARANCE-015: preview black key renders').not.toBeNull();
    await expect(getComputedStyle(previewBlackKey!).backgroundImage, 'PIA-33-APPEARANCE-015: preview black key is opaque').not.toMatch(/rgba\([^)]*,\s*0\.[0-9]+\)/);
  },
};

export const InitialCenter: Story = {
  args: { activeNotes: [], previewNotes: [60, 64, 67], centerPreviewNotesWithActive: true, initialCenterNote: 60, fitToWidth: false },
  play: async ({ canvasElement }) => {
    const keyboard = canvasElement.querySelector<HTMLElement>('[role="application"]')!;
    const c4 = canvasElement.querySelector<HTMLElement>('[data-midi="60"]')!;
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    const keyboardBounds = keyboard.getBoundingClientRect();
    const c4Bounds = c4.getBoundingClientRect();
    await expect(Math.abs((c4Bounds.left + c4Bounds.right) / 2 - (keyboardBounds.left + keyboardBounds.width / 2))).toBeLessThan(30);
  },
};

export const SongPitchRange: Story = {
  args: { activeNotes: [], centerNotes: [36, 48, 60, 66, 72], fitToWidth: false, interactive: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'C2' })).toHaveAttribute('data-center', 'true');
    await expect(canvasElement.querySelector('[data-midi="66"]')).toHaveAttribute('data-center', 'true');
    await expect(canvas.getByRole('button', { name: 'C5' })).toHaveAttribute('data-center', 'true');
    await new Promise(requestAnimationFrame);
    await expect(canvas.getByRole('application', { name: 'Piano keyboard scroll area' }).scrollLeft).toBeGreaterThan(0);
  },
};
