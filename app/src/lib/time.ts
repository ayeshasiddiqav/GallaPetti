// Time helpers for display and for stamping new records.

const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0')

// Local time with its offset, same style as the sample data: 2026-12-12T14:05:33+05:30
export function nowIso(d: Date = new Date()): string {
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`
  )
}

// "just now", "5 min ago", "3 hr ago", "yesterday", else "11 Dec".
export function relativeTime(iso: string, now: Date = new Date()): string {
  const t = new Date(iso)
  const mins = Math.round((now.getTime() - t.getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 24 * 60 && t.getDate() === now.getDate()) return `${Math.round(mins / 60)} hr ago`
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (t.toDateString() === y.toDateString()) return 'yesterday'
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(t)
}

// "11 Dec, 5:40 pm"
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}
