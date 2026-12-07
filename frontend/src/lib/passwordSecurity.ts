/**
 * Checks whether a password appears in known public data breaches using the
 * free HaveIBeenPwned Pwned Passwords k-anonymity API.
 * Only the first 5 characters of the SHA-1 hash are ever sent over the network.
 */
export async function isPasswordLeaked(password: string): Promise<boolean> {
  if (!password || typeof crypto === 'undefined' || !crypto.subtle) {
    return false;
  }

  try {
    const encoded = new TextEncoder().encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-1', encoded);
    const hashHex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();

    const prefix = hashHex.slice(0, 5);
    const suffix = hashHex.slice(5);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
        signal: controller.signal,
      });
      if (!res.ok) return false;
      const body = await res.text();
      return body.split('\n').some((line) => {
        const [hashSuffix, countStr] = line.trim().split(':');
        return hashSuffix === suffix && Number(countStr) > 0;
      });
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    // Fail open if HIBP is unreachable so auth is never blocked by network issues
    return false;
  }
}

export const LEAKED_PASSWORD_ERROR =
  'This password has appeared in a known data breach. Please choose a stronger, unique password.';
