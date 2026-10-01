export const shouldRecenterKeyboard = ({
  hasCentered,
  activeLeft,
  activeRight,
  viewportLeft,
  viewportWidth,
  now,
  lastRecenterAt,
  throttleMs = 120,
}: {
  hasCentered: boolean;
  activeLeft: number;
  activeRight: number;
  viewportLeft: number;
  viewportWidth: number;
  now: number;
  lastRecenterAt: number;
  throttleMs?: number;
}) => {
  const margin = Math.min(80, viewportWidth * 0.08);
  return !hasCentered || (now - lastRecenterAt >= throttleMs
    && (activeLeft < viewportLeft + margin || activeRight > viewportLeft + viewportWidth - margin));
};
