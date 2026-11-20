import { useEffect, useRef, useState } from 'react';
import { clampPianoZoom, pianoFitZoom, pianoZoomAfterResize, pianoZoomScrollLeft } from '@/lib/global-piano-zoom';

const storageKey = 'breezypiano-global-piano-zoom';

function readStoredZoom() {
  try {
    const stored = typeof window === 'undefined' ? null : window.localStorage.getItem(storageKey);
    const zoom = stored === null ? 1 : Number(stored);
    return Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  } catch { return 1; }
}

function hasStoredZoom() {
  try { return window.localStorage.getItem(storageKey) !== null; } catch { return false; }
}

export function useGlobalPianoZoom() {
  const dockRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(readStoredZoom);
  const [ready, setReady] = useState(false);
  const zoomRef = useRef(zoom);
  const fitRef = useRef(1);
  const changeRef = useRef<(operation: 'in' | 'out' | 'reset') => void>(() => {});

  useEffect(() => {
    const dock = dockRef.current;
    const viewport = dock?.querySelector<HTMLElement>('[aria-label="Global piano keyboard scroll area"]');
    const key = viewport?.querySelector<HTMLElement>('[data-midi="60"]');
    if (!dock || !viewport || !key) return;
    let initialized = false;
    let pendingScroll: number | null = null;
    let scrollFrame = 0;
    const saved = readStoredZoom();
    const dimensions = () => ({ width: Math.max(1, viewport.clientWidth), keyWidth: key.getBoundingClientRect().width / (Number(getComputedStyle(key).getPropertyValue('--global-piano-zoom')) || 1) });
    const apply = (value: number, anchor: number, persist: boolean) => {
      const { width, keyWidth } = dimensions();
      if (!width || !keyWidth) return;
      const next = clampPianoZoom(value, width, keyWidth);
      const left = pianoZoomScrollLeft(pendingScroll ?? viewport.scrollLeft, anchor, zoomRef.current, next);
      pendingScroll = left;
      zoomRef.current = next;
      setZoom(next);
      if (persist) try { window.localStorage.setItem(storageKey, String(next)); } catch { /* Storage is optional. */ }
      cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => { viewport.scrollLeft = left; pendingScroll = null; viewport.dispatchEvent(new Event('scroll')); });
    };
    const resize = () => {
      const { width, keyWidth } = dimensions();
      if (!width || !keyWidth) return;
      const nextFit = pianoFitZoom(width, keyWidth);
      const next = initialized ? pianoZoomAfterResize(zoomRef.current, fitRef.current, nextFit) : (hasStoredZoom() ? saved : nextFit);
      fitRef.current = nextFit;
      initialized = true;
      apply(next, viewport.clientWidth / 2, false);
    };
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      apply(zoomRef.current * Math.exp(-event.deltaY * 0.002), event.clientX - viewport.getBoundingClientRect().left, true);
    };
    let pinch: { distance: number; zoom: number } | null = null;
    const distance = (touches: TouchList) => Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);
    const touchStart = (event: TouchEvent) => { if (event.touches.length === 2) pinch = { distance: distance(event.touches), zoom: zoomRef.current }; };
    const touchMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2 || !pinch.distance) return;
      event.preventDefault();
      apply(pinch.zoom * distance(event.touches) / pinch.distance, (event.touches[0]!.clientX + event.touches[1]!.clientX) / 2 - viewport.getBoundingClientRect().left, true);
    };
    const touchEnd = () => { pinch = null; };
    let gestureZoom = 1;
    const gestureStart = (event: Event) => { event.preventDefault(); gestureZoom = zoomRef.current; };
    const gestureChange = (event: Event) => {
      event.preventDefault();
      if (!pinch) {
        const gesture = event as Event & { scale: number; clientX: number };
        apply(gestureZoom * gesture.scale, gesture.clientX - viewport.getBoundingClientRect().left, true);
      }
    };
    changeRef.current = (operation) => apply(operation === 'reset' ? fitRef.current : zoomRef.current * (operation === 'in' ? 1.2 : 1 / 1.2), viewport.clientWidth / 2, true);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(viewport);
    window.addEventListener('resize', resize);
    viewport.addEventListener('wheel', wheel, { passive: false });
    viewport.addEventListener('touchstart', touchStart, { passive: true });
    viewport.addEventListener('touchmove', touchMove, { passive: false });
    viewport.addEventListener('touchend', touchEnd);
    viewport.addEventListener('touchcancel', touchEnd);
    viewport.addEventListener('gesturestart', gestureStart);
    viewport.addEventListener('gesturechange', gestureChange);
    resize();
    setReady(true);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(scrollFrame);
      window.removeEventListener('resize', resize);
      viewport.removeEventListener('wheel', wheel);
      viewport.removeEventListener('touchstart', touchStart);
      viewport.removeEventListener('touchmove', touchMove);
      viewport.removeEventListener('touchend', touchEnd);
      viewport.removeEventListener('touchcancel', touchEnd);
      viewport.removeEventListener('gesturestart', gestureStart);
      viewport.removeEventListener('gesturechange', gestureChange);
    };
  }, []);
  return { dockRef, zoom, ready, changeZoom: (operation: 'in' | 'out' | 'reset') => changeRef.current(operation) };
}
