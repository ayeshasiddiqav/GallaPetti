// Screens inside the open galla. Kept as plain state (no router library).
export type Route =
  | { name: 'home' }
  | { name: 'khata' }
  | { name: 'customer'; id: string }
  | { name: 'billing'; customerId?: string }
  | { name: 'payment'; customerId?: string }
  | { name: 'stock' }
  | { name: 'history' }
  | { name: 'judge' }

export type Nav = {
  go: (r: Route) => void // open a screen (Back returns here)
  replace: (r: Route) => void // swap the current screen (e.g. after saving)
  back: () => void
  // After saving: return to r if it is the screen underneath, else swap to r.
  // (Stops Back from walking through copies of the same customer page.)
  finish: (r: Route) => void
}
