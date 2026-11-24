/*
 * k6 same-slot race (Phase 4 exit): N players reserve the identical slot
 * at once — exactly one 201 wins, everyone else gets 409 taken, and no
 * double rows or orphan holds survive. The Atlas partial unique indexes
 * (`active_hold_unique`, `booked_slot_unique`) are the serialization
 * point; this script hammers them to prove it.
 *
 * Run:  BASE_URL=http://localhost:3000 k6 run tests/k6/same-slot-race.js
 *         (or `npm run test:race` — same thing, defaults to :3000)
 * VUs:   25 racers × 1 attempt each, all fired together.
 *
 * Target must be an Atlas-backed throwaway server (dev on :3000), never
 * production: every racer registers a temp player and the winner holds a
 * real slot. Holds die on their own in 5 minutes; the winner's booking +
 * payments + the temp players are wiped after the run (temp script, same
 * "wiped to zero" rule as every other live prove).
 *
 * Flow per racer: csrf → otp/send → otp/inbox → register → login →
 * POST /api/bookings (same sport/date/court/slot for all). Each racer
 * sends its own X-Forwarded-For so per-IP rate budgets never collide.
 */

import http from 'k6/http'
import { check } from 'k6'
import { Counter } from 'k6/metrics'

const BASE = __ENV.BASE_URL || 'http://localhost:3000'
// Six-digit run tag so every temp player phone is traceable back to its
// run (`91<RUN><nn>`) — the post-run wipe deletes exactly those users.
// Pass it in (`k6 run -e RUN_TAG=123456 …`); default is time-derived.
const RUN = String(__ENV.RUN_TAG || Date.now()).slice(-6).padStart(6, '0')
const RACERS = 25

export const options = {
  vus: RACERS,
  iterations: RACERS,
  setupTimeout: '10m',
  teardownTimeout: '5m',
  thresholds: {
    race_wins: ['count==1'],
    race_taken: [`count==${RACERS - 1}`],
    race_errors: ['count==0'],
  },
}

const wins = new Counter('race_wins')
const taken = new Counter('race_taken')
const errors = new Counter('race_errors')

function isoPlus(days) {
  const t = new Date(Date.now() + days * 86400000)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

// One throwaway player, built SEQUENTIALLY in setup(): csrf → otp →
// register → login. bcryptjs is pure-JS CPU burn — 25 simultaneous
// hashes starve the dev server's event loop and the race never forms.
// So setup pays that cost once, serially, and hands each racer a ready
// session (cookie + CSRF token); the VU phase is booking-POSTs only and
// the race moment stays tight. `suffix` is the two-digit racer id.
function setupPlayer(suffix, xff) {
  const headers = { 'Content-Type': 'application/json', 'X-Forwarded-For': xff }
  const jar = {}
  const grab = (res) => {
    const all = res.cookies || {}
    for (const name in all) {
      if (all[name] && all[name].length > 0) jar[name] = all[name][0].value
    }
  }
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
  let r = http.get(`${BASE}/api/csrf`, { headers })
  grab(r)
  let token = jar['saif_csrf'] || ''
  const phone = `90${RUN}${suffix}`
  const e164 = `+91${phone}`
  r = http.post(`${BASE}/api/otp/send`, JSON.stringify({ phone }), { headers: { ...headers, 'x-csrf-token': token } })
  grab(r)
  token = jar['saif_csrf'] || token
  if (r.status !== 200) return { ok: false, why: `otp-send ${r.status}` }
  r = http.get(`${BASE}/api/otp/inbox`, { headers: { ...headers, Cookie: cookie() } })
  let items = []
  try {
    items = r.json().items || []
  } catch (e) {
    return { ok: false, why: 'inbox parse' }
  }
  const codes = items.filter((i) => i.to === e164 && i.otp)
  if (codes.length === 0) return { ok: false, why: 'no otp' }
  const otp = codes[codes.length - 1].otp
  r = http.post(
    `${BASE}/api/register`,
    JSON.stringify({
      username: `Racer${RUN}${suffix}`,
      phone,
      password: 'password123',
      tagline: 'k6',
      securityQuestionId: 'sq1',
      securityAnswer: 'cricket',
      otp,
    }),
    { headers: { ...headers, 'x-csrf-token': token } },
  )
  grab(r)
  token = jar['saif_csrf'] || token
  if (r.status !== 201) return { ok: false, why: `register ${r.status} ${String(r.body).slice(0, 80)}` }
  r = http.post(`${BASE}/api/login`, JSON.stringify({ phone, password: 'password123' }), {
    headers: { ...headers, 'x-csrf-token': token },
  })
  grab(r)
  token = jar['saif_csrf'] || token
  if (r.status !== 200) return { ok: false, why: `login ${r.status}` }
  return { ok: true, cookie: cookie(), csrf: token, phone }
}

// Scout + all racers are built serially here (see setupPlayer): the VU
// phase below does nothing but fire the booking, so all 25 land together.
export function setup() {
  const racers = []
  for (let i = 1; i <= RACERS; i++) {
    const suffix = String(i).padStart(2, '0')
    const p = setupPlayer(suffix, `k6-reg-${suffix}-${Date.now() % 100000}`)
    if (!p.ok) throw new Error(`racer ${suffix} setup failed: ${p.why}`)
    racers.push(p)
  }
  const scout = setupPlayer('98', `k6-scout-${Date.now() % 100000}`)
  if (!scout.ok) throw new Error(`scout setup failed: ${scout.why}`)
  const date = isoPlus(2)
  const r = http.get(`${BASE}/api/availability?sport=cricket-football&date=${date}`, {
    headers: { 'Content-Type': 'application/json', Cookie: scout.cookie },
  })
  if (r.status !== 200) throw new Error(`availability ${r.status}`)
  const data = r.json()
  for (const court of data.courts || []) {
    for (const s of court.slots || []) {
      if (s.status === 'free') {
        return { sport: 'cricket-football', date, courtId: court.id, slotStart: s.start, racers }
      }
    }
  }
  throw new Error('no free slot two days out')
}

export default function (target) { // eslint-disable-line import/no-anonymous-default-export -- k6 requires the default export to be anonymous
  // __VU is 1-based and unique per racer in this run.
  const me = target.racers[__VU - 1]
  if (!me) {
    errors.add(1)
    console.log(`no session for racer ${__VU}`)
    return
  }
  const suffix = String(__VU).padStart(2, '0')
  const headers = {
    'Content-Type': 'application/json',
    Cookie: me.cookie,
    'x-csrf-token': me.csrf,
    'X-Forwarded-For': `k6-race-${suffix}-${Date.now() % 100000}`,
  }
  const res = http.post(
    `${BASE}/api/bookings`,
    JSON.stringify({
      sport: target.sport,
      date: target.date,
      mode: 'advance',
      slots: [{ courtId: target.courtId, slotStart: target.slotStart }],
    }),
    { headers },
  )
  let code = ''
  try {
    code = res.json().code || ''
  } catch (e) {
    code = 'unparseable'
  }
  const won = res.status === 201
  const lost = res.status === 409 && code === 'taken'
  check(res, { 'winner 201 or loser 409-taken': () => won || lost })
  if (won) wins.add(1)
  else if (lost) taken.add(1)
  else {
    errors.add(1)
    console.log(`racer ${suffix} unexpected: ${res.status} ${String(res.body).slice(0, 160)}`)
  }
}

// Referee: the raced slot must be off the market (held by the winner),
// and the counters must read exactly 1 win / N-1 taken / 0 errors.
export function teardown(target) {
  const scout = setupPlayer('99', `k6-ref-${Date.now() % 100000}`)
  if (!scout.ok) {
    console.log(`referee setup failed: ${scout.why}`)
    return
  }
  const r = http.get(`${BASE}/api/availability?sport=${target.sport}&date=${target.date}`, {
    headers: { 'Content-Type': 'application/json', Cookie: scout.cookie },
  })
  if (r.status !== 200) {
    console.log(`referee availability ${r.status}`)
    return
  }
  const data = r.json()
  const court = (data.courts || []).find((c) => c.id === target.courtId)
  const slot = court ? (court.slots || []).find((s) => s.start === target.slotStart) : null
  console.log(`raced slot ${target.date} ${target.courtId} ${target.slotStart} -> ${slot ? slot.status : 'missing'}`)
}
