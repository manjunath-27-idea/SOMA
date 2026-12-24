# Security Policy

## Supported versions

Security fixes are applied to the latest code on `main`.

## Reporting a vulnerability

Please do **not** open a public issue for a security problem.

Use GitHub's private vulnerability reporting:

1. Open the repository's **Security** tab.
2. Click **Report a vulnerability**.
3. Include affected files or URLs, reproduction steps, and potential impact.

Private vulnerability reporting is enabled for this repository, so maintainers can review and fix the issue before any public disclosure.

## Scope

This is a client-side educational application. Please report:

- leaked credentials or tokens in the repository or history,
- unsafe handling of user input or AI responses,
- dependency vulnerabilities with a practical exploit path,
- ways to bypass the educational/medical safety guard rails.

API keys entered in earlier SOMA builds were stored in browser `localStorage`; the current build uses Puter.js only. Never paste real credentials into an issue, pull request, or screenshot.
