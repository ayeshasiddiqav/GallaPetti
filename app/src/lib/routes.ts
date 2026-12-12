// Screens inside the open galla. Kept as plain state (no router library).
export type TabName = 'home' | 'stock' | 'chotu' | 'settings'

export type Route =
  | { name: TabName }
  | { name: 'customer'; id: string }
  | { name: 'history' }
  | { name: 'judge' }
  // Old screens from the first design (not shown any more; kept until you OK deleting them).
  | { name: 'khata' }
  | { name: 'billing'; customerId?: string }
  | { name: 'payment'; customerId?: string }

export type Nav = {
  go: (r: Route) => void // open a screen (Back returns here)
  replace: (r: Route) => void // swap the current screen
  back: () => void
  finish: (r: Route) => void // used by the old screens
  tab: (t: TabName) => void // bottom tab / side bar: start fresh at that tab
}
