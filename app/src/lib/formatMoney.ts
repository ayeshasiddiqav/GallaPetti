// Indian rupee format with Indian digit grouping: 125000 -> "₹1,25,000".
const formatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export function formatMoney(rupees: number): string {
  return formatter.format(Math.round(rupees))
}
