"""Simple in-process sliding-window rate limiter.

Limits failed login attempts per (client IP + email) to blunt password
brute-force attacks. State is process-local: with multiple workers each
process enforces its own window, which is acceptable for the current
single-process deployment (documented limitation).
"""

import time
from collections import deque
from threading import Lock


class SlidingWindowLimiter:
    def __init__(self, max_attempts: int, window_seconds: float):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._hits: dict[str, deque] = {}
        self._lock = Lock()

    def _pruned(self, key: str, now: float) -> deque:
        hits = self._hits.setdefault(key, deque())
        cutoff = now - self.window_seconds
        while hits and hits[0] < cutoff:
            hits.popleft()
        return hits

    def allowed(self, key: str) -> bool:
        """True when the key is still under the attempt limit."""
        with self._lock:
            return len(self._pruned(key, time.time())) < self.max_attempts

    def record_failure(self, key: str) -> None:
        with self._lock:
            self._pruned(key, time.time()).append(time.time())

    # Alias with outcome-neutral naming for endpoints where successes also
    # count toward the limit (e.g. bulk account signups).
    record_attempt = record_failure

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)
