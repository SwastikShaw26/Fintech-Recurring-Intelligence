from fastapi.testclient import TestClient

from src.api import app

client = TestClient(app)

EXPECTED_CSP = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self'; "
    "img-src 'self' data:; "
    "connect-src 'self'; "
    "font-src 'self' data:; "
    "frame-ancestors 'none'; "
    "base-uri 'self'; "
    "form-action 'self'; "
    "object-src 'none'"
)


def _csp_directives(response):
    policy = response.headers["content-security-policy"]
    return policy, {
        part.strip().split(" ", 1)[0]: part.strip().split(" ", 1)[1] if " " in part.strip() else ""
        for part in policy.split(";") if part.strip()
    }


def test_security_headers_remove_unsafe_inline_and_eval():
    for path in ("/api/health", "/api/evaluation", "/", "/api/not-a-real-path"):
        response = client.get(path)
        policy, directives = _csp_directives(response)
        assert "unsafe-eval" not in policy
        assert "unsafe-inline" not in policy
        assert directives["script-src"] == "'self'"
        assert directives["style-src"] == "'self'"
        assert directives["default-src"] == "'self'"
        assert directives["object-src"] == "'none'"
        assert directives["base-uri"] == "'self'"
        assert directives["form-action"] == "'self'"
        assert directives["frame-ancestors"] == "'none'"
        assert policy == EXPECTED_CSP


def test_security_and_cache_headers_are_consistent():
    for path in ("/api/health", "/api/evaluation", "/api/not-a-real-path"):
        response = client.get(path)
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["x-frame-options"] == "DENY"
        assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"
        assert response.headers["permissions-policy"] == "geolocation=(), camera=(), microphone=()"
        assert response.headers["strict-transport-security"] == "max-age=63072000; includeSubDomains"
        assert response.headers["cache-control"] == "no-store"

    html = client.get("/")
    assert html.headers["content-security-policy"] == EXPECTED_CSP
    assert html.headers["cache-control"] == "no-cache"
