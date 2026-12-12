// Customer names in the chosen language's script. PURE (tested in tests/names.test.ts).
// The original name is always kept exactly as typed; name_kn / name_hi are transliterations
// (same sound, other letters), so we only ever DISPLAY one of them, never replace the original.
export type Named = { name: string; name_kn?: string; name_hi?: string }

/** The name to show: Kannada letters in ಕನ್ನಡ, Devanagari in हिंदी, else the original. Empty spelling -> original. */
export function displayName(c: Named, lang: string): string {
  const own = lang === 'kn' ? c.name_kn : lang === 'hi' ? c.name_hi : ''
  return own?.trim() || c.name
}

/** Every spelling we know (original, Kannada, Hindi), without empty ones or repeats. */
export function allSpellings(c: Named): string[] {
  return [...new Set([c.name, c.name_kn ?? '', c.name_hi ?? ''].map((s) => s.trim()).filter(Boolean))]
}

/**
 * Old text that has a customer's ORIGINAL name inside it (like stored history lines) -> same text
 * with the name in the chosen script. Longest names first, so "Ramesh Naik" is not cut at "Ramesh".
 */
export function localizeText(text: string, customers: Named[], lang: string): string {
  if (lang !== 'kn' && lang !== 'hi') return text
  let out = text
  for (const c of [...customers].sort((a, b) => b.name.length - a.name.length)) {
    const shown = displayName(c, lang)
    if (shown !== c.name && c.name.length >= 2) out = out.split(c.name).join(shown)
  }
  return out
}
