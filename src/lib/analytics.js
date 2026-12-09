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
  })
  posthog.register({ site: 'castles' })
}

export const track = (event, props) => { if (on) posthog.capture(event, props) }
