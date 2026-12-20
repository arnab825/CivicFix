# Security Policy

## Supported Versions

| Version / Branch | Supported |
| --- | --- |
| `main` (active development) | Yes |

## Implemented Security Controls

CivicFix enforces defense-in-depth across authentication, authorization, database access, and AI/voice workflows. See [ARCHITECTURE_AND_SECURITY.md](ARCHITECTURE_AND_SECURITY.md) and [docs/VOICE_ASSISTANT.md](docs/VOICE_ASSISTANT.md) for full details.

- **Authentication & Role-Based Access Control (RBAC):**
  - Supabase JWT verification (`HS256` / JWKS) on all protected backend routes.
  - Strict server-side role enforcement (`citizen`, `field_worker`, `administrator`) — frontend checks are never trusted alone.
  - Self-registration cannot escalate into `administrator` or auto-approve `field_worker` accounts.
- **Database & Row-Level Security (RLS):**
  - PostgreSQL RLS policies enabled across `profiles`, `organizations`, `wards`, `department_routing_rules`, and `issue_routing_history`.
  - Report status lookups in the chatbot (`check_status`) strictly filter by `Issue.reporter_id == current_user.id`.
- **Input Validation, Rate Limiting & Privacy:**
  - Sliding-window IP rate limiting (`60 req/min` on auth and `/api/v1/ml/*` compute routes, `120 req/min` writes, `600 req/min` reads).
  - Voice audio uploads enforce extension/MIME checks, 5 MB max size, and 45s max duration; temporary files are deleted immediately after transcription (`finally` cleanup).
  - Public endpoints (`/api/v1/departments/public`, `/api/v1/issues`) exclude internal `contact_email` and private administrative/moderation records.
- **Secrets & Environment Hygiene:**
  - `.env` files are excluded from Git and Docker builds (`.dockerignore`).
  - Never commit API keys, database passwords, JWT secrets, or SMTP credentials.

## Reporting a Vulnerability

If you discover a security vulnerability or bug in CivicFix, please report it through one of the following channels:

- **GitHub Security Advisories (Private):** Submit a private report via the repository's **Security → Advisories** tab (`https://github.com/arnab825/CivicFix/security`).
- **GitHub Issues / Pull Requests:** Open an issue or pull request on `https://github.com/arnab825/CivicFix` (avoid posting live credentials or exploit payloads publicly).
- **Direct Contact:** Reach out to the maintainer (`arnab825`) via **LinkedIn** or the links on his GitHub profile (`https://github.com/arnab825`).

Please include:
1. Description of the vulnerability and affected endpoint/component.
2. Steps to reproduce or proof-of-concept.
3. Potential impact and suggested remediation (if known).

We will acknowledge receipt promptly and work to verify and patch confirmed issues before public disclosure.
