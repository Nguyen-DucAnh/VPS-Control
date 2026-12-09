import PocketBase from "pocketbase"

// The hub's API is served from this app's own origin: the Go server (and Vite in development)
// proxies /api to the Beszel hub, so no cross-origin setup is needed.
export const pb = new PocketBase("/")
pb.autoCancellation(false)

export async function logIn(email: string, password: string) {
  return pb.collection("users").authWithPassword(email, password)
}

export function logOut() {
  pb.realtime.unsubscribe().catch(() => {})
  pb.authStore.clear()
}

/** PocketBase stores dates as "YYYY-MM-DD HH:MM:SS" in UTC; this is the same format for filters. */
export function pbTime(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
}
