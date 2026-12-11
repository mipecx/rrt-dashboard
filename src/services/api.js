import { demoFetch } from './demo/server'

export const DEMO_MODE = import.meta.env.VITE_DEMO === 'true'

// Base URL of the Go backend API. Empty in dev: Vite proxies /api to localhost:8080.
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '') + '/api/v1'

// apiFetch sends a request with the stored access token and returns the parsed JSON body.
// A non-2xx response throws an Error carrying the backend's `error` message.
export async function apiFetch(path, options = {}) {
  if (DEMO_MODE) {
    return demoFetch(path, options)
  }

  const headers = { ...options.headers }
  const token = localStorage.getItem('access_token')
  if (token) {
    headers['Authorization'] = 'Bearer ' + token
  }

  const res = await fetch(API_BASE_URL + path, { ...options, headers })
  const body = await res.json().catch(() => null)

  if (!res.ok) {
    throw new Error(body?.error || `Request failed (${res.status})`)
  }
  return body
}
