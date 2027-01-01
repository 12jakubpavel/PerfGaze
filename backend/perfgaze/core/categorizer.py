"""Categorize each request into pages / api / assets / other.

Priority order:
  1. Explicit `type` tag in the k6 script (e.g. `tags: { type: 'api' }`).
  2. User-supplied URL patterns from `.perfgaze.yaml`.
  3. URL pattern heuristics (/api/, /v1/, /graphql, etc.).
  4. Content-Type header (if present in tags).
  5. File extension fallback.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from perfgaze.models.config import SectionConfig

SECTIONS = ("pages", "api", "assets", "other")

_API_PATTERNS = [
    re.compile(r"/api(/|$)", re.IGNORECASE),
    re.compile(r"/v\d+(/|$)", re.IGNORECASE),
    re.compile(r"/graphql", re.IGNORECASE),
    re.compile(r"/rest(/|$)", re.IGNORECASE),
    re.compile(r"\.json($|\?)", re.IGNORECASE),
]
_ASSET_EXTENSIONS = (
    ".js", ".css", ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico",
    ".mp4", ".webm", ".mp3", ".map",
)
_HTML_CONTENT_TYPES = ("text/html", "application/xhtml")
_API_CONTENT_TYPES = ("application/json", "application/xml", "application/graphql")


@dataclass
class Categorizer:
    """Stateful categorizer with optional user overrides."""

    overrides: dict[str, SectionConfig]

    @classmethod
    def from_config(cls, sections: dict[str, SectionConfig]) -> "Categorizer":
        return cls(overrides=sections or {})

    def categorize(
        self,
        url: str,
        tags: dict[str, str] | None = None,
    ) -> str:
        tags = tags or {}

        # 1. Explicit tag
        tag_type = (tags.get("type") or tags.get("section") or "").lower()
        if tag_type in SECTIONS:
            return tag_type

        # 2. User overrides
        for section, cfg in self.overrides.items():
            for pat in cfg.url_patterns:
                if re.search(pat, url, re.IGNORECASE):
                    return section if section in SECTIONS else "other"

        # 3. URL heuristics for API
        for pat in _API_PATTERNS:
            if pat.search(url):
                return "api"

        # 4. Content-Type from tags
        ct = (tags.get("content_type") or tags.get("contentType") or "").lower()
        if ct:
            if any(ct.startswith(c) for c in _HTML_CONTENT_TYPES):
                return "pages"
            if any(ct.startswith(c) for c in _API_CONTENT_TYPES):
                return "api"

        # 5. Extension fallback
        lower = url.lower().split("?", 1)[0]
        if any(lower.endswith(ext) for ext in _ASSET_EXTENSIONS):
            return "assets"
        # Path with no extension and no obvious api marker → likely a page
        path = lower.split("/")[-1]
        if "." not in path:
            return "pages"
        return "other"
