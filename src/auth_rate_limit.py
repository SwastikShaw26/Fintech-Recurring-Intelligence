"""Bounded in-process sliding-window rate limiting for authentication routes."""

from collections import deque
from math import ceil
from threading import Lock
from time import monotonic
from typing import Optional

LOGIN_WINDOW_SECONDS = 5 * 60
LOGIN_MAX_PER_IP = 60
LOGIN_MAX_PER_IP_EMAIL = 10
REGISTER_WINDOW_SECONDS = 60 * 60
REGISTER_MAX_PER_IP = 20
MAX_TRACKED_KEYS = 4096


class SlidingWindowRateLimiter:
    """Per-key sliding window limiter with a hard cap on tracked keys."""

    def __init__(self, max_keys: int = MAX_TRACKED_KEYS, clock=monotonic):
        if max_keys <= 0:
            raise ValueError("max_keys must be positive")
        self._max_keys = max_keys
        self._clock = clock
        self._lock = Lock()
        self._hits: dict[str, tuple[int, deque[float]]] = {}

    def hit(self, key: str, *, limit: int, window_seconds: int) -> Optional[int]:
        """Record a request for key, or return seconds to wait when limited."""
        if limit <= 0 or window_seconds <= 0:
            raise ValueError("limit and window_seconds must be positive")
        now = self._clock()
        with self._lock:
            entry = self._hits.get(key)
            if entry is not None:
                _, bucket = entry
                cutoff = now - window_seconds
                while bucket and bucket[0] <= cutoff:
                    bucket.popleft()
                if not bucket:
                    del self._hits[key]
                    entry = None
            if entry is None:
                if len(self._hits) >= self._max_keys:
                    self._prune_expired(now)
                if len(self._hits) >= self._max_keys:
                    victim = min(self._hits, key=lambda name: self._hits[name][1][-1])
                    del self._hits[victim]
                bucket = deque()
                self._hits[key] = (window_seconds, bucket)
            if len(bucket) >= limit:
                return max(1, ceil(bucket[0] + window_seconds - now))
            bucket.append(now)
            return None

    def _prune_expired(self, now: float) -> None:
        stale = [
            name for name, (window, bucket) in self._hits.items()
            if not bucket or bucket[-1] <= now - window
        ]
        for name in stale:
            del self._hits[name]

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()

    def __len__(self) -> int:
        with self._lock:
            return len(self._hits)


login_rate_limiter = SlidingWindowRateLimiter()
register_rate_limiter = SlidingWindowRateLimiter()


def reset_auth_rate_limits() -> None:
    login_rate_limiter.clear()
    register_rate_limiter.clear()


def client_address(request) -> str:
    client = getattr(request, "client", None)
    host = getattr(client, "host", None)
    return host or "unknown"
