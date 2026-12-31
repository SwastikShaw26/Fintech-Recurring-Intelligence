"""Bounded, thread-safe in-memory caches with time-to-live expiry."""

from collections import OrderedDict
from os import getenv
from threading import RLock
from time import monotonic


def env_positive_int(name: str, default: int) -> int:
    """Read a positive integer setting, falling back to a safe default."""
    raw = getenv(name)
    if not raw:
        return default
    try:
        value = int(raw)
    except (TypeError, ValueError):
        return default
    return value if value > 0 else default


class BoundedTTLStore:
    """Ordered mapping that expires entries by age and evicts least-recently-used keys.

    TTL starts when a key is set (or replaced). Reads do not extend the TTL, so
    graph evidence cannot be kept alive indefinitely by repeated lookups.
    """

    def __init__(self, ttl_seconds: float, max_entries: int, clock=monotonic):
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be positive")
        if max_entries <= 0:
            raise ValueError("max_entries must be positive")
        self._ttl_seconds = float(ttl_seconds)
        self._max_entries = int(max_entries)
        self._clock = clock
        self._lock = RLock()
        self._data: "OrderedDict[object, tuple[float, object]]" = OrderedDict()

    def _purge_expired(self, now: float) -> int:
        expired = [key for key, (expires_at, _) in self._data.items() if expires_at <= now]
        for key in expired:
            del self._data[key]
        return len(expired)

    def set(self, key, value):
        with self._lock:
            now = self._clock()
            self._purge_expired(now)
            self._data.pop(key, None)
            self._data[key] = (now + self._ttl_seconds, value)
            while len(self._data) > self._max_entries:
                self._data.popitem(last=False)
            return value

    def get(self, key, default=None):
        with self._lock:
            item = self._data.get(key)
            if item is None:
                return default
            expires_at, value = item
            if expires_at <= self._clock():
                del self._data[key]
                return default
            self._data.move_to_end(key)
            return value

    def delete(self, key) -> bool:
        with self._lock:
            return self._data.pop(key, None) is not None

    def items(self):
        with self._lock:
            self._purge_expired(self._clock())
            return [(key, value) for key, (_, value) in self._data.items()]

    def clear(self) -> None:
        with self._lock:
            self._data.clear()

    def prune(self) -> int:
        with self._lock:
            return self._purge_expired(self._clock())

    def __len__(self) -> int:
        with self._lock:
            self._purge_expired(self._clock())
            return len(self._data)
