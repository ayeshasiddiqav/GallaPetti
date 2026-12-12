// Privacy: show only the last 4 digits of a phone number in lists.
export function maskPhone(phone: string): string {
  if (!phone) return '—'
  return `•••••• ${phone.slice(-4)}`
}

// "Mallikarjun Gudi" -> "MG"
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}
