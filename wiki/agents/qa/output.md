---
type: qa-report
agent: qa
status: fail
createdAt: 2026-12-24T17:48:05.138Z
updatedAt: 2026-12-24T17:48:05.138Z
runId: 98caa226-4d99-421e-aa93-e089feb72c33
---

# QA Report — FAIL

## Summary

Tested the redesigned UNHEARD home catalogue and the reachable Streamer Mode sign-in gate at 1440×1000 and 390×844. The home catalogue is functionally blocked because /api/config returns empty Supabase values, leaving the page at 0 releases with a configuration error. The home route also produces horizontal scrolling at both widths; Streamer’s sign-in gate is responsive and console/uncaught-error checks were clean, but the authenticated dashboard was not entered because this run was explicitly non-submitting.

## Severity Counts

- Critical: 1
- High: 0
- Medium: 1
- Low: 1
- Info: 2

## Routes Tested

- `/`
- `/streamer`

See `findings.md` for the per-issue log.
