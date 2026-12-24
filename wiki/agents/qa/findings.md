---
type: qa-findings
agent: qa
status: active
createdAt: 2026-12-24T17:47:58.141Z
updatedAt: 2026-12-24T17:47:58.141Z
tags: []
---

# QA Findings

Append-only log of findings across QA runs. Most-recent appended at bottom.

## Run 98caa226-4d99-421e-aa93-e089feb72c33 — 2026-12-24T17:47:58.141Z

- [CRITICAL/flow] Home catalogue cannot load releases because public Supabase configuration is empty (route: /)
  - Suggested fix: Provide the preview deployment's public Supabase URL and publishable key so /api/config returns non-empty values, then verify catalogue data loads.
- [MEDIUM/visual] Home catalogue has horizontal page overflow at desktop and mobile widths (route: /)
  - Suggested fix: Clip the decorative .catalog-heading::before band within the page or constrain its width so it cannot increase the document scroll width.
- [LOW/visual] Streamer sign-in notice remains English inside the Russian interface (route: /streamer)
  - Suggested fix: Pass the Streamer Mode authentication notice through the same locale dictionary as the rest of the sign-in form.
- [INFO/console] No console errors or uncaught exceptions observed on tested catalogue and Streamer routes (route: / and /streamer)
- [INFO/visual] Streamer sign-in gate is responsive with no mobile overflow (route: /streamer)
