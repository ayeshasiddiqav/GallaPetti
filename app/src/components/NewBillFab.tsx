import { Plus } from 'lucide-react'

// Floating brass "+ New Bill" button, phone only (laptop has the Billing drawer in view).
export function NewBillFab({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="brass fixed right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-full py-3.5 pr-5 pl-4 text-base font-bold text-ink shadow-[0_8px_20px_rgb(10_2_5/0.7)] transition-transform active:translate-y-[2px] sm:hidden"
    >
      <Plus size={20} strokeWidth={2.6} aria-hidden="true" />
      New Bill
    </button>
  )
}
