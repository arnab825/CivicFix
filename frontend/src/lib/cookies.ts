const CHUNK_SIZE = 2800;
export const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
export const SEVEN_DAYS_MS = SEVEN_DAYS_SECONDS * 1000;
export const LAST_ACTIVE_COOKIE = 'cf_last_active';
export const PENDING_ROLE_COOKIE = 'cf_pending_role';

function cookieFlags(maxAgeSeconds: number): string {
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  return `; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

function writeRawCookie(name: string, rawEncodedValue: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${encodeURIComponent(name)}=${rawEncodedValue}${cookieFlags(maxAgeSeconds)}`;
}

function readRawCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const target = `${encodeURIComponent(name)}=`;
  const parts = document.cookie ? document.cookie.split('; ') : [];
  for (const part of parts) {
    if (part.startsWith(target)) {
      return part.slice(target.length);
    }
  }
  return null;
}

export function setCookie(name: string, value: string, maxAgeSeconds = SEVEN_DAYS_SECONDS): void {
  writeRawCookie(name, encodeURIComponent(value), maxAgeSeconds);
}

export function getCookie(name: string): string | null {
  const raw = readRawCookie(name);
  if (raw === null) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; SameSite=Lax`;
}

/**
 * Chunked cookie storage adapter for Supabase Auth (`SupportedStorage`).
 * URL-encodes the payload first and slices into 2.8 KB chunks so every
 * cookie stays safely under the 4096-byte browser limit.
 */
export const cookieStorage = {
  getItem(key: string): string | null {
    const chunkCountRaw = getCookie(`${key}.chunks`);
    if (chunkCountRaw !== null) {
      const count = Number(chunkCountRaw);
      if (!Number.isFinite(count) || count <= 0) return null;
      let encoded = '';
      for (let i = 0; i < count; i++) {
        const part = readRawCookie(`${key}.${i}`);
        if (part === null) return null;
        encoded += part;
      }
      try {
        return decodeURIComponent(encoded);
      } catch {
        return encoded;
      }
    }
    return getCookie(key);
  },

  setItem(key: string, value: string): void {
    this.removeItem(key);
    const encoded = encodeURIComponent(value);
    if (encoded.length <= CHUNK_SIZE) {
      writeRawCookie(key, encoded, SEVEN_DAYS_SECONDS);
      return;
    }
    const count = Math.ceil(encoded.length / CHUNK_SIZE);
    setCookie(`${key}.chunks`, String(count), SEVEN_DAYS_SECONDS);
    for (let i = 0; i < count; i++) {
      writeRawCookie(
        `${key}.${i}`,
        encoded.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
        SEVEN_DAYS_SECONDS,
      );
    }
  },

  removeItem(key: string): void {
    const chunkCountRaw = getCookie(`${key}.chunks`);
    if (chunkCountRaw !== null) {
      const count = Number(chunkCountRaw);
      if (Number.isFinite(count)) {
        for (let i = 0; i < count; i++) {
          deleteCookie(`${key}.${i}`);
        }
      }
      deleteCookie(`${key}.chunks`);
    }
    deleteCookie(key);
  },
};

export function touchLastActive(): void {
  setCookie(LAST_ACTIVE_COOKIE, String(Date.now()), SEVEN_DAYS_SECONDS);
}

export function isSessionInactiveExpired(): boolean {
  const raw = getCookie(LAST_ACTIVE_COOKIE);
  if (!raw) return false;
  const ts = Number(raw);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts > SEVEN_DAYS_MS;
}

export function clearAuthCookies(): void {
  deleteCookie(LAST_ACTIVE_COOKIE);
  deleteCookie(PENDING_ROLE_COOKIE);
}
