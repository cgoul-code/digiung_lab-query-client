// What the health banner says when nothing answers at the server address.
// A server that is still importing refuses connections for a while after it
// starts, so the first half minute of failures only says that it keeps
// trying; after that it is more likely a wrong address, and it says where to
// change it.
export const UNREACHABLE_GRACE_MS = 30_000

export function unreachableMessage(base, failingForMs) {
  return failingForMs < UNREACHABLE_GRACE_MS
    ? `Får ikke kontakt med serveren på ${base} – prøver igjen…`
    : `Får ikke kontakt med serveren på ${base}. Sjekk adressen under Innstillinger → Server-URL. Prøver automatisk igjen…`
}
