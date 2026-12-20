/** Uzbek phone helpers: the user types freely, the API always receives +998XXXXXXXXX. */
const digitsOf = (v: string) => {
  const d = v.replace(/\D/g, '')
  return d.startsWith('998') ? d.slice(3) : d
}

/** Progressive mask: "+998 90 123 45 67". */
export function formatPhone(v: string): string {
  const d = digitsOf(v).slice(0, 9)
  if (!v.trim()) return ''
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean)
  return `+998${parts.length ? ' ' + parts.join(' ') : ''}`
}

/** Returns +998XXXXXXXXX or null when the number is incomplete. */
export function normalizePhone(v: string): string | null {
  const d = digitsOf(v)
  return d.length === 9 ? `+998${d}` : null
}
