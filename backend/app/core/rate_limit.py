from collections import defaultdict, deque
import threading
import time
from fastapi import Request


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by client IP and tier."""

    def __init__(self, max_buckets: int = 10_000) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._max_buckets = max_buckets

    def check(self, key: str, limit: int, window_seconds: int = 60) -> tuple[bool, int, int]:
        """Return (allowed, remaining, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            if len(self._buckets) > self._max_buckets:
                stale_keys = [k for k, q in self._buckets.items() if not q or q[-1] <= cutoff]
                for k in stale_keys:
                    del self._buckets[k]

            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                retry_after = max(1, int(window_seconds - (now - bucket[0])) + 1)
                return False, 0, retry_after

            bucket.append(now)
            remaining = max(0, limit - len(bucket))
            return True, remaining, 0


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def resolve_rate_limit(method: str, path: str) -> tuple[str, int, int] | None:
    """Return (tier_name, max_requests, window_seconds) or None if exempt."""
    if not path.startswith("/api/"):
        return None
    if path.startswith("/api/v1/auth/verify-portal") or path.startswith("/api/v1/auth/me/request-worker-role") or path.startswith("/api/v1/auth/me/avatar"):
        return ("auth", 60, 60)
    if path.startswith("/api/v1/ml/") or path.endswith("/upload"):
        return ("compute", 60, 60)
    if method in {"POST", "PUT", "PATCH", "DELETE"}:
        return ("write", 120, 60)
    return ("read", 600, 60)
