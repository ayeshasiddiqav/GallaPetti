// Today's date in a friendly Indian-English form, e.g. "Sat, 12 Dec 2026".
export function formatToday(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}
