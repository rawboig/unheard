# UNHEARD

UNHEARD is served as a Node.js web service on Render.

## Render deployment

The repository includes `render.yaml` for Render Blueprint deployment.

- Runtime: Node.js
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/health`
- Main page: `index.html`

Connect this repository to Render and create the service from the Blueprint. Render will install the project and start `server.js`. The server binds to `0.0.0.0` and uses Render's `PORT` environment variable.

## Local run

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Then open `http://localhost:3000`.

## Current application scope

The current interface is a front-end prototype. Profile, review, and Studio settings are stored in the visitor's browser using localStorage; they are not yet accounts or shared server-side data. A database and authentication layer can be added as a separate backend stage.
