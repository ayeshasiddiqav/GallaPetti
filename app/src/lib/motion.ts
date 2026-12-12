// Shared motion settings so every animation feels the same "weight".

// cubic-bezier(0.22, 1, 0.36, 1): fast start, long soft settle.
export const WEIGHTY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

// After the first open we play the box animation faster (shopkeepers open it many times a day).
const OPENED_KEY = 'gp_opened_before'

export function hasOpenedBefore(): boolean {
  try {
    return localStorage.getItem(OPENED_KEY) === '1'
  } catch {
    return false // storage blocked (private mode): just use the full animation
  }
}

export function markOpened(): void {
  try {
    localStorage.setItem(OPENED_KEY, '1')
  } catch {
    // ignore: this is only a nice-to-have UI preference
  }
}
