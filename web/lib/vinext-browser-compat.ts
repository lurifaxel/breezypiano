export function fixVinextBrowserProcessAccess(code: string): string {
  return code.replaceAll('process?.features?.typescript', 'globalThis.process?.features?.typescript');
}
