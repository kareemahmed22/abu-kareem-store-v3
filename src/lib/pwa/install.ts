/**
 * Pure decision logic for the «ثبّت التطبيق» prompt, kept separate from the
 * client component so it can be unit-tested without a DOM.
 */

export type InstallPromptMode = "hidden" | "native" | "instructions";

export type InstallEnvironment = {
  /** Running as an installed app (display-mode standalone / iOS standalone). */
  isStandalone: boolean;
  /** The browser offered a deferred `beforeinstallprompt` event. */
  hasNativePrompt: boolean;
  /** iPhone/iPad Safari, which has no install prompt API. */
  isIosSafari: boolean;
  /** The visitor closed the prompt before (persisted in localStorage). */
  dismissed: boolean;
};

/** localStorage key remembering that the visitor closed the install prompt. */
export const INSTALL_DISMISSED_KEY = "abu-kareem-install-dismissed";

export function installPromptMode(env: InstallEnvironment): InstallPromptMode {
  // Always visible: some phone browsers report standalone/dismissed
  // incorrectly and the owner could not find the button on his phone.
  if (env.hasNativePrompt) return "native";
  return "instructions";
}

/**
 * iOS Safari detection. Chrome/Firefox/Edge on iOS carry CriOS/FxiOS/EdgiOS
 * and cannot add to the home screen the same way, so they are excluded.
 * iPadOS 13+ reports a Mac user agent, hence the touch-points check.
 */
export function isIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  const isIosDevice =
    /iphone|ipad|ipod/i.test(userAgent) ||
    (/macintosh/i.test(userAgent) && maxTouchPoints > 1);
  if (!isIosDevice) return false;
  if (/crios|fxios|edgios|opios/i.test(userAgent)) return false;
  return /safari/i.test(userAgent);
}

/** Installed-app detection from the two signals browsers expose. */
export function isStandaloneDisplay(
  displayModeStandalone: boolean,
  navigatorStandalone: boolean | undefined,
): boolean {
  return displayModeStandalone || navigatorStandalone === true;
}
