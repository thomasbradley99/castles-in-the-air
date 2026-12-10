// PostHog analytics. Same project as the jiu-jitsu app; set VITE_POSTHOG_KEY
// (and optionally VITE_POSTHOG_HOST) to turn it on. No key, no tracking.
import posthog from 'posthog-js'

const KEY = import.meta.env.VITE_POSTHOG_KEY
const on = Boolean(KEY) && !location.hostname.match(/^(localhost|127\.)/)

if (on) {
  posthog.init(KEY, {
    api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',
    person_profiles: 'identified_only',
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    capture_exceptions: true, // crashes arrive as $exception events
  })
  posthog.register({ site: 'castles', internal: isInternal() })
}

// Mark your own browsers so you can filter yourself out: visit the site once
// with ?me on each device (?notme undoes it). Everything you do is still
// recorded, but tagged internal: true.
function isInternal() {
  const q = new URLSearchParams(location.search)
  try {
    if (q.has('me')) localStorage.setItem('castles_internal', '1')
    if (q.has('notme')) localStorage.removeItem('castles_internal')
    if (q.has('me') || q.has('notme')) {
      q.delete('me'); q.delete('notme')
      history.replaceState(null, '', location.pathname + (q.size ? `?${q}` : '') + location.hash)
    }
    return localStorage.getItem('castles_internal') === '1' || q.has('dev')
  } catch {
    return false
  }
}

// A machine with no WebGL (locked-down work laptops, old drivers) can't draw the castle.
if (on) {
  let gl = null
  try { gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl') } catch {}
  if (!gl) posthog.capture('webgl_missing')
}

export const track = (event, props) => { if (on) posthog.capture(event, props) }
