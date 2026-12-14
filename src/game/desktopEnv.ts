/**
 * Detects whether the game is running inside the packaged Windows desktop build
 * (where the "Windows EXE" menu tab must be hidden).
 */
export interface DesktopWindowLike {
  __KORPUS_DESKTOP_BUILD__?: unknown;
  location?: {
    search?: string;
  };
}

export function isWindowsDesktopBuild(win?: DesktopWindowLike): boolean {
  const target: DesktopWindowLike | undefined =
    win ?? (typeof window !== 'undefined' ? (window as unknown as DesktopWindowLike) : undefined);
  if (!target) return false;
  if (target.__KORPUS_DESKTOP_BUILD__ === true) {
    return true;
  }
  const search = target.location?.search;
  if (typeof search === 'string' && search.length > 0) {
    try {
      const params = new URLSearchParams(search);
      if (params.get('desktop') === '1') {
        return true;
      }
    } catch {
      // Ignore malformed query string
    }
  }
  return false;
}
