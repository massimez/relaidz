# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability (for example, credential leakage in URLs/logs or SSRF issues), please **do not** open a public issue. Instead, report it privately via GitHub Security Advisories on this repository.

## Credential Hygiene

- **Never paste real carrier API keys, tokens, or customer phone numbers** in GitHub issues, pull requests, or test fixtures.
- RelaiDz runs **100% locally** on your backend — your credentials never transit through any third-party proxy.
- **Elogistia note:** By Elogistia's API design, API keys are sent in query strings (`apiKey=` / `key=`). Ensure your reverse-proxy or HTTP access logs redact query parameters.
- **Ecotrack note:** `EcotrackAdapter` enforces `https://` on custom `baseUrl` values so Bearer tokens are never sent over plain HTTP.
