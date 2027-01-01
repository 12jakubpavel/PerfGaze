"""perfgaze — a modern, premium open-source dashboard for k6 performance test results."""

from __future__ import annotations

try:
    from ._version import __version__  # type: ignore[import-not-found]
except ImportError:  # pragma: no cover - present after build
    __version__ = "0.1.0.dev0"

__all__ = ["__version__"]
