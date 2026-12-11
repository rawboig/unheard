# UNHEARD React frontend

The React migration is isolated on the `react-migration` branch. The existing production page remains available at `/` and continues to use the current `index.html`.

## Preview

After the Node server is started, the React catalog is served at:

- `/app/`

The React build is generated into `frontend/dist`. The root `prestart` script installs frontend dependencies and builds the app before the existing server starts. No Supabase service-role key is exposed to the browser; the frontend requests the existing public Supabase configuration from `/api/config`.

## Local development

In one terminal, run the existing server:

```sh
npm start
```

In another terminal:

```sh
npm --prefix frontend install
npm --prefix frontend run dev
```

Vite proxies `/api` requests to the local Node server on port 3000.

## Migration safety

Do not replace the legacy root route until authentication, profile pages, uploads, moderation, ratings, Telegram linking, and album workflows have been ported and tested. Keep all production secrets in the hosting provider's environment variables.
