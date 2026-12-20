# Castles in the Air · Chapter One: The Noble Art of Proof

Walk through Euclid's proof that the primes never run out, with Euclid himself:
a live Anam character (Sonnet 5.5 brain, Ribera's painted face) in a 3D room
that changes as the proof unfolds. Based on John Longley's *Castles in the Air*.

## Run locally

You need [Git](https://git-scm.com/downloads), [Node.js](https://nodejs.org) 22.12 or
newer, and an Anam API key that can use the Euclid persona (ask Thomas for one).

    git clone https://github.com/thomasbradley99/castles-in-the-air.git
    cd castles-in-the-air
    npm install
    cp .env.example .env

Open `.env` in a text editor, paste the key after `ANAM_API_KEY=`, and then:

    npm run dev

Open the address it prints (usually http://localhost:5173) in Chrome. Add `?dev` to
the address for a button that skips through the steps. Stop with Ctrl+C.

Never commit `.env` or share the key: this repository is public, and Euclid's
conversations are paid for by the minute. Reviews are stored in `.data/` locally.

## Where things are

| File | What |
|---|---|
| `persona/euclid-prompt.md` | Who Euclid is, what he says and how he teaches, in plain English |
| `src/game/proof.js` | The steps of the chapter: instructions, questions, what Euclid is told |
| `src/scene/` | The 3D world: courtyard, gems, door, shelf, Euclid's body |
| `src/App.jsx`, `src/styles.css` | Title page, subtitles and on-screen text |

Changes under `src/` show up in your browser as soon as you save. Changes to
Euclid's prompt do not: the live copy is on Anam, shared by the local and public
game, so an edit has to be pushed there and then affects every player.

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
