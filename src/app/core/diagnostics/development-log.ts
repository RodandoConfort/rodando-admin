import { isDevMode } from '@angular/core';

/** Only explicitly selected, non-sensitive metadata may be written to diagnostic logs. */
export type DiagnosticMetadata = Readonly<Record<string, string | number | boolean | null | readonly string[]>>;

/** Enable in local Angular development or explicitly for this browser session in a preview. */
export function developmentLog(scope: string, event: string, metadata: DiagnosticMetadata = {}, warning = false): void {
  let enabled = isDevMode();
  try {
    enabled = enabled || (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('rodando:onboarding-debug') === '1');
  } catch {
    // Storage may be unavailable in privacy-restricted browsers.
  }
  if (!enabled) return;
  if (warning) {
    console.warn(`[Rodando:${scope}] ${event}`, metadata);
  } else {
    console.info(`[Rodando:${scope}] ${event}`, metadata);
  }
}
