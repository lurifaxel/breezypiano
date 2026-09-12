const computerKeyboardKeys = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK'];

export const computerKeyboardNote = (code: string, alt: boolean, shift: boolean) => {
  if (!alt) return null;
  const index = computerKeyboardKeys.indexOf(code);
  return index < 0 ? null : 60 + index + (shift ? 1 : 0);
};
