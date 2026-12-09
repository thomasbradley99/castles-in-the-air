# Castles in the Air · Chapter One: The Noble Art of Proof

Walk through Euclid's proof that the primes never run out, with Euclid himself:
a live Anam character (Sonnet 5.5 brain, Ribera's painted face) in a 3D room
that changes as the proof unfolds. Based on John Longley's *Castles in the Air*.

## Run locally

    npm install
    npm run dev

`.env` needs `ANAM_PERSONA_ID`, and either `ANAM_API_KEY` or a dev
`ANAM_DEV_SESSION_TOKEN`. Reviews are stored in `.data/` locally.
Add `?dev` to the URL for a skip button.

## Deploy (Vercel)

Environment variables:

| Variable | What |
|---|---|
| `ANAM_API_KEY` | From lab.anam.ai → API keys. Server-side only. |
| `ANAM_PERSONA_ID` | `378eb423-1cd1-4107-b0cd-d1785f12a9f3` (Euclid) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Set automatically by adding the Upstash Redis integration in Vercel → Storage. Without it, reviews are not saved. |
| `ADMIN_TOKEN` | Any long random string; lets you delete a review. |

Never set `ANAM_DEV_SESSION_TOKEN` in production.

Delete a review:

    curl -X DELETE "https://<site>/api/reviews?id=<id>" -H "x-admin-token: $ADMIN_TOKEN"

Each visitor can start 4 Euclid sessions an hour and post 3 reviews an hour.
Euclid's prompt is versioned in `persona/euclid-prompt.md`; edits must be
pushed to the Anam persona to take effect.
