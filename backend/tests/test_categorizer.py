from perfgaze.core.categorizer import Categorizer
from perfgaze.models.config import SectionConfig


def test_explicit_tag_wins():
    c = Categorizer.from_config({})
    assert c.categorize("/anything", {"type": "api"}) == "api"
    assert c.categorize("/anything", {"type": "pages"}) == "pages"


def test_url_patterns():
    c = Categorizer.from_config({})
    assert c.categorize("https://x.com/api/users") == "api"
    assert c.categorize("https://x.com/v1/orders") == "api"
    assert c.categorize("https://x.com/graphql") == "api"


def test_asset_extensions():
    c = Categorizer.from_config({})
    assert c.categorize("https://x.com/static/app.js") == "assets"
    assert c.categorize("https://x.com/static/main.css") == "assets"
    assert c.categorize("https://x.com/static/logo.png") == "assets"


def test_pages_fallback():
    c = Categorizer.from_config({})
    assert c.categorize("https://x.com/contacts") == "pages"


def test_user_overrides():
    c = Categorizer.from_config({"api": SectionConfig(url_patterns=[r"/internal/"])})
    assert c.categorize("https://x.com/internal/foo") == "api"
