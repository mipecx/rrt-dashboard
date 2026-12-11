import { DEMO_MODE } from './api'
import { DemoSocket } from './demo/server'

// WebSocket endpoint of the backend. By default it is derived from the page origin,
// so it works both behind the Vite dev proxy and behind a production reverse proxy.
function wsUrl() {
  const base = import.meta.env.VITE_API_BASE_URL
  if (base) {
    return base.replace(/^http/, 'ws') + '/api/v1/ws'
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/api/v1/ws`
}

// createSocket returns a live WebSocket, or the in-browser simulator in demo mode.
// Both expose the same onopen / onmessage / close interface.
export function createSocket() {
  return DEMO_MODE ? new DemoSocket() : new WebSocket(wsUrl())
}
