export const shouldRecenterKeyboard = ({
  hasCentered,
  activeCenter,
  viewportLeft,
  viewportWidth,
  now,
  lastRecenterAt,
  throttleMs = 120,
}: {
  hasCentered: boolean;
  activeCenter: number;
  viewportLeft: number;
  viewportWidth: number;
  now: number;
  lastRecenterAt: number;
  throttleMs?: number;
}) => !hasCentered
  || (now - lastRecenterAt >= throttleMs
    && (activeCenter < viewportLeft + viewportWidth * 0.25
      || activeCenter > viewportLeft + viewportWidth * 0.75));
