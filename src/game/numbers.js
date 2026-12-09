// Stones can get big once you start multiplying bags together, so everything
// is BigInt. The code is the only judge of what is prime: Euclid never guesses.

const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]

function modPow(base, exp, mod) {
  let result = 1n
  base %= mod
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod
    base = (base * base) % mod
    exp >>= 1n
  }
  return result
}

// Miller–Rabin with the first twelve primes as witnesses: deterministic below
// 3.3 × 10^24, which is far past any stone this game makes.
export function isPrime(n) {
  n = BigInt(n)
  if (n < 2n) return false
  for (const p of SMALL) {
    if (n === p) return true
    if (n % p === 0n) return false
  }
  let d = n - 1n
  let s = 0
  while (d % 2n === 0n) { d /= 2n; s++ }
  outer: for (const a of SMALL) {
    let x = modPow(a, d, n)
    if (x === 1n || x === n - 1n) continue
    for (let i = 1; i < s; i++) {
      x = (x * x) % n
      if (x === n - 1n) continue outer
    }
    return false
  }
  return true
}

export const product = values => values.reduce((a, b) => a * BigInt(b), 1n)

// 30031 → "30,031". Long numbers stay readable on a stone.
export const fmt = n => BigInt(n).toLocaleString('en-GB')

export function parseWhole(text) {
  const t = String(text).replace(/[\s,_]/g, '')
  if (!/^\d{1,30}$/.test(t)) return null
  return BigInt(t)
}
