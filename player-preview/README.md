# UNHEARD — React migration

This branch contains the isolated React 19 + TypeScript + Vite application.

## Development

- `yarn dev:player` — run the React workspace on port 4174.
- `yarn build:player` — build to `dist/player-preview`.

## Migration status

The existing production UI has been split into React page components:
- Listen, Wave, Top, Profile, Album and Track screens
- Header and bottom navigation
- Credits, toast, workspace and profile-settings overlays

The existing design system CSS and client workflows are preserved so the migration
does not silently remove current features. The client workflow layer is currently
loaded as a compatibility module; it is an intentional bridge, not the final
React state architecture. Each workflow is to be moved into typed hooks, services
and React state in subsequent migration passes.

The Node server, Supabase schema, Telegram webhook and Render production entry
remain unchanged. This branch is not production-deployed and does not modify
`main`.
