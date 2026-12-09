# A Wager with Euclid — Castles in the Air, attempt 2

Character-first. Euclid is a digital actor: Claude drives him, and he acts on
the world through tools (conjure, strike, forge, +1, lay down his bag, award the
seal). The proof is something he does *to* you as a game.

## The level

1. **Stones**: break his stones, pocket three primes.
2. **The Wager**: swear your pouch holds every prime. He forges it, adds one, and
   dares you to break it. Every prime leaves remainder 1. You lose.
3. **Turn the Tables**: he swears his bag {2…13} is complete. You forge it, add one.
   30031 breaks, but into 59 × 509, neither in his bag. You win the point anyway.
4. **Say It**: explain why no bag is ever complete. He judges, and awards the seal.

The code owns the rules (`src/game/store.js`); Euclid owns the performance
(`server/euclid-prompt.js`). If he is offline, a fallback director keeps the
game moving.

## Run

```
npm install
npm run dev
```

`.env` (never committed):

```
ANTHROPIC_API_KEY=...   # Euclid's brain (claude-opus-5-5)
ANAM_API_KEY=...        # optional: live face via Anam
ANAM_AVATAR_ID=...      # optional: defaults to a stock stand-in
ANAM_VOICE_ID=...       # optional
```

Deploys to Vercel as-is: `api/*.js` are serverless functions.
