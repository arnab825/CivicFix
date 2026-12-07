type DevLogLevel = 'info' | 'warn' | 'error';

/**
 * Sends a structured interaction or error event to the Vite dev terminal (/__dev-log).
 * Completely disabled in production builds.
 */
export function devLog(level: DevLogLevel, event: string, detail?: string): void {
  if (!import.meta.env.DEV) return;
  try {
    const payload = JSON.stringify({ level, event, detail });
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon('/__dev-log', new Blob([payload], { type: 'application/json' }));
      return;
    }
    void fetch('/__dev-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Ignore logging errors in dev
  }
}
