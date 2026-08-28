type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenElement?: Element | null;
};

/**
 * Ask for real fullscreen. Safari on iPhone only allows it on video elements,
 * so this quietly does nothing there — the play screen fills the viewport on
 * its own, which is what carries the effect on those devices.
 */
export function enterFullscreen(): void {
  const el = document.documentElement as FullscreenElement;
  const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
  if (!request) return;
  try {
    void Promise.resolve(request.call(el)).catch(() => {});
  } catch {
    // Denied by the browser; the immersive layout still applies.
  }
}

export function exitFullscreen(): void {
  const doc = document as FullscreenDocument;
  if (!doc.fullscreenElement && !doc.webkitFullscreenElement) return;
  const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
  if (!exit) return;
  try {
    void Promise.resolve(exit.call(doc)).catch(() => {});
  } catch {
    // Already out of fullscreen.
  }
}
