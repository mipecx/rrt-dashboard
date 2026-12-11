// In-browser stand-in for the Go backend, used when the panel is built with VITE_DEMO=true.
//
// It keeps crews and incidents in memory, answers the same REST routes as rrt-backend
// and pushes the same WebSocket messages (RRT_UPDATE / INCIDENT_UPDATE). A simulator
// drives the parts that real people do in the mobile app: tourists send SOS, crews drive
// to the incident, mark it arrived and resolve it.

const TICK_MS = 500
const PATROL_SPEED = 0.00008 // degrees per tick, ~9 m
const RESPONSE_SPEED = 0.00028 // degrees per tick, sped up so a call takes ~20–40 s
const MAX_ACTIVE_INCIDENTS = 4
const AUTO_ASSIGN_AFTER_MS = 40_000 // a second dispatcher picks up calls nobody assigned
const AUTO_RESOLVE_AFTER_MS = 15_000 // crew closes the call in the mobile app

const DISPATCHER_ID = '44444444-1111-1111-1111-111111111111' // Somchai Jaidee in seed.sql

const SECTORS = {
  central: '33333333-3333-3333-3333-111111111111',
  jomtien: '33333333-3333-3333-3333-222222222222',
  naklua: '33333333-3333-3333-3333-333333333333',
}

// Points on land around Pattaya: crews patrol between them, SOS calls come from near them.
const PLACES = [
  { name: 'Walking Street', lat: 12.9262, lng: 100.8745, sector: SECTORS.central },
  { name: 'Central Festival', lat: 12.9348, lng: 100.8836, sector: SECTORS.central },
  { name: 'Terminal 21', lat: 12.9502, lng: 100.8889, sector: SECTORS.naklua },
  { name: 'Soi Buakhao', lat: 12.9295, lng: 100.8885, sector: SECTORS.central },
  { name: 'Pattaya Tai', lat: 12.9235, lng: 100.8845, sector: SECTORS.central },
  { name: 'Pattaya Klang', lat: 12.9335, lng: 100.8975, sector: SECTORS.central },
  { name: 'Thepprasit Market', lat: 12.9095, lng: 100.8945, sector: SECTORS.jomtien },
  { name: 'Pratumnak Hill', lat: 12.9165, lng: 100.8705, sector: SECTORS.jomtien },
  { name: 'Jomtien Night Market', lat: 12.8945, lng: 100.8762, sector: SECTORS.jomtien },
  { name: 'Thappraya Road', lat: 12.9035, lng: 100.8785, sector: SECTORS.jomtien },
  { name: 'Naklua Market', lat: 12.9638, lng: 100.8905, sector: SECTORS.naklua },
  { name: 'Wongamat', lat: 12.9585, lng: 100.8905, sector: SECTORS.naklua },
]

const INCIDENT_TYPES = [
  {
    type: 'Medical Emergency',
    descriptions: [
      'Heat stroke symptoms, tourist feels dizzy and can barely stand.',
      'Fell off a scooter, possible broken arm.',
      'Allergic reaction after street food, difficulty breathing.',
    ],
  },
  {
    type: 'Theft / Robbery',
    descriptions: [
      'Phone snatched by a passing motorbike, suspect heading north.',
      'Bag stolen from a beach chair, passport inside.',
    ],
  },
  {
    type: 'Physical Threat',
    descriptions: [
      'Group of drunk men following and threatening two tourists.',
      'Dispute with a bar over the bill is escalating.',
    ],
  },
  {
    type: 'Lost / Disoriented',
    descriptions: [
      'Elderly tourist lost, does not remember the hotel name.',
      'Child separated from parents near the market.',
    ],
  },
]

const TOURISTS = [
  'Liam Henderson',
  'Elena Rodriguez',
  'Marta Kowalska',
  'Jonas Becker',
  'Aiko Tanaka',
  'Noah Williams',
  'Sofia Rossi',
  'Daniel Novak',
  'Chloe Martin',
  'Oliver Brown',
  'Anna Petrova',
  'Lucas Silva',
]

const rand = (min, max) => min + Math.random() * (max - min)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const jitter = (p, d) => ({ lat: p.lat + rand(-d, d), lng: p.lng + rand(-d, d) })
const uuid = () => crypto.randomUUID()
const clone = (v) => JSON.parse(JSON.stringify(v))

// --- State ---------------------------------------------------------------------------

const crews = [
  crew(
    '55555555-1111-1111-1111-111111111111',
    'RRT Crew Alpha (Bike-01)',
    'motorcycle',
    'ready',
    SECTORS.central,
    PLACES[1],
  ),
  crew(
    '55555555-1111-1111-1111-222222222222',
    'RRT Crew Bravo (Truck-01)',
    'car',
    'en_route',
    SECTORS.jomtien,
    PLACES[6],
  ),
  crew(
    '55555555-1111-1111-1111-333333333333',
    'RRT Crew Charlie (Bike-02)',
    'motorcycle',
    'ready',
    SECTORS.naklua,
    PLACES[10],
  ),
  crew(
    '55555555-1111-1111-1111-444444444444',
    'RRT Crew Delta (Truck-02)',
    'car',
    'ready',
    SECTORS.central,
    PLACES[5],
  ),
  crew(
    '55555555-1111-1111-1111-555555555555',
    'RRT Crew Echo (Bike-03)',
    'motorcycle',
    'offline',
    SECTORS.jomtien,
    PLACES[7],
  ),
]

let nextNumber = 1041
const now = Date.now()
const incidents = [
  incident({
    tourist: 'Liam Henderson',
    type: 'Physical Threat',
    description: 'Aggressive group harassing tourists near the main entrance of Walking Street.',
    at: PLACES[0],
    battery: 18,
    createdAt: now - 4 * 60_000,
  }),
  incident({
    tourist: 'Elena Rodriguez',
    type: 'Medical Emergency',
    description: 'Severe heat stroke symptoms reported near the Jomtien Night Market.',
    at: PLACES[8],
    battery: 74,
    createdAt: now - 3 * 60_000,
    status: 'in_progress',
    rrtId: crews[1].id,
  }),
]
crews[1].targetIncident = incidents[1].id

function crew(id, name, type, status, sectorId, at) {
  return {
    id,
    name,
    type,
    status,
    sector_id: sectorId,
    coords: jitter(at, 0.001),
    patrolTarget: null,
    targetIncident: null,
  }
}

function incident({
  tourist,
  type,
  description,
  at,
  battery,
  createdAt,
  status = 'created',
  rrtId = null,
}) {
  return {
    id: uuid(),
    number: nextNumber++,
    tourist_name: tourist,
    incident_type: type,
    description,
    status,
    battery,
    coords: jitter(at, 0.0015),
    rrt_id: rrtId,
    dispatcher_id: rrtId ? DISPATCHER_ID : null,
    created_at: new Date(createdAt).toISOString(),
    waitingSince: Date.now(), // auto-assign counts from when the call reached this panel
    arrivedAt: null,
  }
}

const activeIncidents = () => incidents.filter((i) => i.status !== 'resolved')
const publicCrew = ({ id, name, type, status, sector_id, coords }) => ({
  id,
  name,
  type,
  status,
  sector_id,
  coords,
})
const publicIncident = ({ arrivedAt: _a, waitingSince: _w, ...rest }) => rest

// --- WebSocket -----------------------------------------------------------------------

const sockets = new Set()

function broadcast(type, data) {
  const msg = { data: JSON.stringify(data === undefined ? { type } : { type, data }) }
  sockets.forEach((s) => s.onmessage?.(msg))
}

export class DemoSocket {
  constructor() {
    this.readyState = 0
    sockets.add(this)
    startSimulation()
    setTimeout(() => {
      this.readyState = 1
      this.onopen?.({})
    }, 50)
  }

  send() {}

  close() {
    this.readyState = 3
    sockets.delete(this)
    this.onclose?.({})
  }
}

// --- REST ----------------------------------------------------------------------------

// Thrown by route handlers; apiFetch callers see it like a backend `error` response.
class HttpError extends Error {}

function fakeJwt() {
  const b64 = (o) =>
    btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ uuid: DISPATCHER_ID, role: 'dispatcher' })}.demo`
}

const routes = [
  ['POST', /^\/auth\/login$/, () => ({ access_token: fakeJwt(), refresh_token: 'demo-refresh' })],
  ['GET', /^\/rrt$/, () => crews.map(publicCrew)],
  ['GET', /^\/incidents$/, () => activeIncidents().map(publicIncident)],
  ['POST', /^\/rrt$/, (_, body) => createCrew(body)],
  ['PUT', /^\/incidents\/([^/]+)\/assign$/, ([id], body) => assign(id, body?.rrt_id)],
  ['PUT', /^\/incidents\/([^/]+)\/arrive$/, ([id]) => arrive(id)],
  ['PUT', /^\/incidents\/([^/]+)\/resolve$/, ([id]) => resolve(id)],
]

export async function demoFetch(path, options = {}) {
  await new Promise((r) => setTimeout(r, rand(120, 300))) // network latency
  const method = (options.method || 'GET').toUpperCase()
  const body = options.body ? JSON.parse(options.body) : null

  for (const [m, re, handler] of routes) {
    const match = path.match(re)
    if (m === method && match) {
      return clone(handler(match.slice(1), body))
    }
  }
  throw new Error(`Demo backend: ${method} ${path} is not implemented`)
}

function createCrew(body) {
  const name = (body?.fullname || '').trim()
  if (!name) throw new HttpError('fullname is required')
  const sectorStart = {
    [SECTORS.central]: PLACES[1],
    [SECTORS.jomtien]: PLACES[8],
    [SECTORS.naklua]: PLACES[10],
  }
  const isBike = /bike|motorcycle/i.test(name)
  const c = crew(
    uuid(),
    name,
    isBike ? 'motorcycle' : 'car',
    'ready',
    body.sector_id,
    sectorStart[body.sector_id] || PLACES[1],
  )
  crews.push(c)
  broadcast('RRT_UPDATE', { id: c.id, lat: c.coords.lat, lng: c.coords.lng, status: c.status })
  return publicCrew(c)
}

function findIncident(id) {
  const inc = incidents.find((i) => i.id === id && i.status !== 'resolved')
  if (!inc) throw new HttpError('incident not found')
  return inc
}

function assign(incidentId, rrtId) {
  const inc = findIncident(incidentId)
  const c = crews.find((x) => x.id === rrtId)
  if (!c) throw new HttpError('rrt crew not found')
  if (inc.status !== 'created') throw new HttpError('incident is already assigned')
  if (c.status !== 'ready') throw new HttpError('crew is not available')

  inc.status = 'in_progress'
  inc.rrt_id = c.id
  inc.dispatcher_id = DISPATCHER_ID
  c.status = 'en_route'
  c.targetIncident = inc.id
  c.patrolTarget = null

  broadcast('RRT_UPDATE', { id: c.id, status: c.status })
  broadcast('INCIDENT_UPDATE')
  return { status: 'rrt_assigned' }
}

function arrive(incidentId) {
  const inc = findIncident(incidentId)
  const c = crews.find((x) => x.id === inc.rrt_id)
  if (!c) throw new HttpError('no crew assigned')

  inc.status = 'arrived'
  inc.arrivedAt = Date.now()
  c.status = 'arrived'
  c.targetIncident = inc.id
  c.coords = jitter(inc.coords, 0.0002)

  broadcast('RRT_UPDATE', { id: c.id, lat: c.coords.lat, lng: c.coords.lng, status: c.status })
  broadcast('INCIDENT_UPDATE')
  return { status: 'rrt_arrived' }
}

function resolve(incidentId) {
  const inc = findIncident(incidentId)
  inc.status = 'resolved'
  const c = crews.find((x) => x.id === inc.rrt_id)
  if (c) {
    c.status = 'ready'
    c.targetIncident = null
    broadcast('RRT_UPDATE', { id: c.id, status: c.status })
  }
  broadcast('INCIDENT_UPDATE', {
    id: inc.id,
    lat: inc.coords.lat,
    lng: inc.coords.lng,
    status: 'resolved',
  })
  return { status: 'incident_resolved' }
}

// --- Simulation ----------------------------------------------------------------------

let started = false
let nextSosAt = 0

function startSimulation() {
  if (started) return
  started = true
  nextSosAt = Date.now() + 6_000 // first new SOS shortly after the panel opens
  setInterval(tick, TICK_MS)
}

// moveTowards moves p towards target by at most step degrees; returns true on arrival.
function moveTowards(p, target, step) {
  const dLat = target.lat - p.lat
  const dLng = target.lng - p.lng
  const dist = Math.hypot(dLat, dLng)
  if (dist <= step) {
    p.lat = target.lat
    p.lng = target.lng
    return true
  }
  p.lat += (dLat / dist) * step
  p.lng += (dLng / dist) * step
  return false
}

function tick() {
  const t = Date.now()

  // New SOS calls from tourists.
  if (t >= nextSosAt) {
    nextSosAt = t + rand(25_000, 40_000)
    if (activeIncidents().length < MAX_ACTIVE_INCIDENTS) {
      const kind = pick(INCIDENT_TYPES)
      const busyNames = new Set(activeIncidents().map((i) => i.tourist_name))
      incidents.push(
        incident({
          tourist: pick(TOURISTS.filter((n) => !busyNames.has(n))),
          type: kind.type,
          description: pick(kind.descriptions),
          at: pick(PLACES),
          battery: Math.round(rand(8, 95)),
          createdAt: t,
        }),
      )
      broadcast('INCIDENT_UPDATE')
    }
  }

  for (const inc of activeIncidents()) {
    // Calls nobody picked up get assigned to the nearest free crew.
    if (inc.status === 'created' && t - inc.waitingSince > AUTO_ASSIGN_AFTER_MS) {
      const free = crews
        .filter((c) => c.status === 'ready')
        .sort((a, b) => distance(a.coords, inc.coords) - distance(b.coords, inc.coords))
      if (free.length) assign(inc.id, free[0].id)
    }
    // Crews on scene close the call from the mobile app after a while.
    if (inc.status === 'arrived' && t - inc.arrivedAt > AUTO_RESOLVE_AFTER_MS) {
      resolve(inc.id)
    }
  }

  // Tourist phones drain and drift a little while waiting.
  if (Math.random() < 0.15) {
    for (const inc of activeIncidents()) {
      if (inc.status === 'arrived') continue
      inc.coords.lat += rand(-0.00004, 0.00004)
      inc.coords.lng += rand(-0.00004, 0.00004)
      if (Math.random() < 0.2 && inc.battery > 1) inc.battery -= 1
      broadcast('INCIDENT_UPDATE', {
        id: inc.id,
        lat: inc.coords.lat,
        lng: inc.coords.lng,
        battery: inc.battery,
      })
    }
  }

  for (const c of crews) {
    if (c.status === 'en_route') {
      const inc = incidents.find((i) => i.id === c.targetIncident)
      if (!inc || inc.status === 'resolved') {
        c.status = 'ready'
        broadcast('RRT_UPDATE', { id: c.id, status: c.status })
        continue
      }
      if (moveTowards(c.coords, inc.coords, RESPONSE_SPEED)) {
        arrive(inc.id)
        continue
      }
    } else if (c.status === 'ready') {
      if (!c.patrolTarget) {
        const own = PLACES.filter((p) => p.sector === c.sector_id)
        c.patrolTarget = jitter(pick(own.length ? own : PLACES), 0.002)
      }
      if (moveTowards(c.coords, c.patrolTarget, PATROL_SPEED)) c.patrolTarget = null
    } else {
      continue
    }
    broadcast('RRT_UPDATE', { id: c.id, lat: c.coords.lat, lng: c.coords.lng, status: c.status })
  }
}

function distance(a, b) {
  return Math.hypot(a.lat - b.lat, a.lng - b.lng)
}
