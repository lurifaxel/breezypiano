import MagicString from 'magic-string';

type VinextBrowserTransform = {
  code: string;
  map: ReturnType<MagicString['generateMap']>;
};

export function fixVinextBrowserProcessAccess(code: string, fileName: string): VinextBrowserTransform | null {
  const search = 'process?.features?.typescript';
  const replacement = 'globalThis.process?.features?.typescript';
  const editor = new MagicString(code);
  let offset = 0;

  while ((offset = code.indexOf(search, offset)) !== -1) {
    editor.overwrite(offset, offset + search.length, replacement);
    offset += search.length;
  }

  if (editor.toString() === code) return null;

  return {
    code: editor.toString(),
    map: editor.generateMap({ hires: true, includeContent: true, source: fileName }),
  };
}
