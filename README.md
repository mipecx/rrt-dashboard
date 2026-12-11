# RRT System — Dispatcher Panel

[![Demo on GitHub Pages](https://github.com/mipecx/rrt-dashboard/actions/workflows/pages.yml/badge.svg)](https://github.com/mipecx/rrt-dashboard/actions/workflows/pages.yml)

Real-time dispatcher console for the RRT emergency response system. It shows tourists and rescue crews on a live map, receives SOS calls and assigns crews to them.

**▶ Live demo: https://mipecx.github.io/rrt-dashboard/** (no backend needed, see [Demo mode](#demo-mode))

![A tourist sends an SOS, the dispatcher assigns a crew, the crew drives to the scene and the call is resolved](docs/demo.gif)

Vue 3 · Vite · Tailwind CSS · Leaflet · WebSocket

## Features

- Live map of Pattaya (Leaflet, dark theme) with SOS and crew markers, colored by status
- Real-time updates over WebSocket (`RRT_UPDATE`, `INCIDENT_UPDATE`): crews and tourists move on the map as their phones report GPS
- SOS cards with tourist, incident type, description, phone battery and coordinates
- Call lifecycle: new SOS → crew assigned → crew en route → on scene → resolved
- Crew management: register a new crew, see status and location of every crew
- Unit status summary and average response time
- JWT auth (access + refresh tokens)

## Demo mode

The [live demo](https://mipecx.github.io/rrt-dashboard/) is the same app built with `VITE_DEMO=true`. In demo mode:

- `src/services/demo/server.js` replaces the Go backend in the browser. It answers the same REST routes and pushes the same WebSocket messages as [rrt-backend](https://github.com/mipecx/rrt-backend), with the backend's status rules.
- A simulator plays the roles of the mobile app users:
  - tourists send a new SOS every 25–40 s;
  - crews patrol their sector and drive to the calls they are assigned;
  - a crew marks arrival when it reaches the scene and closes the call shortly after.
- Calls nobody picks up for 40 s are assigned to the nearest free crew, so the map stays busy even if you just watch.

The demo code is only included in the demo build. The production bundle talks to the real backend.

```bash
npm run dev:demo     # demo with hot reload
npm run build:demo   # static demo build in dist/, deployable to any static host
```

## Quick start with the backend

```bash
npm install
npm run dev
```

Start [rrt-backend](https://github.com/mipecx/rrt-backend) on `localhost:8080` first: the Vite dev server proxies `/api` and the WebSocket to it. The seed data includes a dispatcher account, which is already filled in on the login page.

For a production build served from another origin, set `VITE_API_BASE_URL` (for example `https://api.example.com`). The panel then calls `${VITE_API_BASE_URL}/api/v1/...` and connects to the WebSocket on the same host. Without it, the panel uses its own origin, so a reverse proxy has to route `/api/*` to the backend.

```bash
npm run build   # outputs to dist/
npm run preview
```

### Lint / format

```bash
npm run lint
npm run format
```

CI (`.github/workflows/pages.yml`) lints and builds both bundles on every push and pull request, then deploys the demo to GitHub Pages from `main`.

## Project structure

```
src/
├── views/
│   ├── LoginView.vue        # Phone + password login
│   └── DashboardView.vue    # Dispatcher console: map, SOS calls, crews
├── components/
│   └── AppMap.vue           # Leaflet map with live markers
├── services/
│   ├── api.js               # apiFetch: auth header, JSON, backend errors
│   ├── websocket.js         # WebSocket connection (real or simulated)
│   └── demo/server.js       # In-browser backend and simulator for the demo
└── router/index.js
```

## Related

- [rrt-backend](https://github.com/mipecx/rrt-backend): API and WebSocket server (Go, PostgreSQL/PostGIS, Redis)
- [rrt-mobile](https://github.com/mipecx/rrt-mobile): tourist and rescuer mobile app (Flutter)

Map tiles © Esri.
