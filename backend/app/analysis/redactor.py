import re
from typing import Optional

# Common regex patterns for credentials, tokens, and connection strings
SECRET_ASSIGNMENT_PATTERN = re.compile(
    r'(?i)(password|passwd|pwd|secret|token|api_key|apikey|access_key|auth_token|client_secret|private_key)'
    r'(\s*[:=]\s*)'
    r'([\'"])(.*?)([\'"])'
)

TOKEN_PREFIX_PATTERN = re.compile(
    r'(?i)\b(gsk_|ghp_|gho_|github_pat_|sk-|AKIA|ASIA)[a-zA-Z0-9_\-]{12,}\b'
)

BEARER_PATTERN = re.compile(
    r'(?i)\b(bearer\s+)[a-zA-Z0-9_\-\.]{6,}\b'
)

DATABASE_URI_PATTERN = re.compile(
    r'(?i)([a-z+]+://[^:]+:)([^@]+)(@.+)'
)

def redact_secrets(text: Optional[str]) -> str:
    """
    Redacts sensitive credentials, API keys, passwords, and tokens
    from source code snippets and finding messages.
    """
    if not text:
        return ""

    redacted = str(text)

    # 1. Redact assignment patterns: key = "value" -> key = "***REDACTED***"
    def _replace_assignment(m):
        key_name = m.group(1)
        separator = m.group(2)
        quote = m.group(3)
        return f'{key_name}{separator}{quote}***REDACTED***{quote}'

    redacted = SECRET_ASSIGNMENT_PATTERN.sub(_replace_assignment, redacted)

    # 2. Redact known token prefixes: gsk_..., ghp_..., sk-..., AKIA...
    def _replace_token(m):
        prefix = m.group(1)
        return f"{prefix}***REDACTED***"

    redacted = TOKEN_PREFIX_PATTERN.sub(_replace_token, redacted)

    # 3. Redact Bearer tokens: Bearer eyJ... -> Bearer ***REDACTED***
    redacted = BEARER_PATTERN.sub(r'\1***REDACTED***', redacted)

    # 4. Redact database URIs: mysql://root:pass@localhost -> mysql://root:***REDACTED***@localhost
    redacted = DATABASE_URI_PATTERN.sub(r'\1***REDACTED***\3', redacted)

    return redacted
