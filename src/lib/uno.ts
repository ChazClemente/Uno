export const categories = ['Food', 'Gas/Commute', 'Bills', 'Wants', 'Misc'] as const
export type Category = typeof categories[number]
export const currencies = ['PHP', 'USD', 'EUR', 'GBP', 'JPY', 'SGD', 'HKD', 'AUD', 'CAD', 'KRW', 'AED', 'SAR', 'THB', 'MYR', 'CNY', 'TWD', 'IDR', 'VND', 'INR'] as const
export type Currency = typeof currencies[number]
export type EntryData = {
  kind: 'withdrawal' | 'expense'
  cents: number
  day: string
  category: Category | null
  description: string
  bank: string
  notes: string
  currency?: Currency | null
  originalAmount?: number | null
  exchangeRate?: number | null
  accountName?: string | null
  paidWith?: 'cash' | 'card' | null
}
export type Entry = EntryData & { id: string | number }

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
})
export const today = () => dayFormat.format(new Date())
export const dayObject = (day: string) => new Date(`${day}T12:00:00Z`)
export const toDay = (date: Date) => date.toISOString().slice(0, 10)
export function shiftDay(day: string, amount: number) {
  const date = dayObject(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return toDay(date)
}
export function validDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= '1900-01-01' && value <= today() && Number.isFinite(+dayObject(value)) &&
    toDay(dayObject(value)) === value
}
export const humanDay = (day: string, options?: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-PH', { ...(options ?? { month: 'short', day: 'numeric' }), timeZone: 'UTC' }).format(dayObject(day))
export const money = (cents: number, decimals = true) =>
  `${cents < 0 ? '−' : ''}₱${(Math.abs(cents) / 100).toLocaleString('en-PH', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 })}`
export const originalMoney = (entry: EntryData) => entry.currency && entry.currency !== 'PHP' && entry.originalAmount
  ? new Intl.NumberFormat('en-PH', { style: 'currency', currency: entry.currency, currencyDisplay: 'code' }).format(entry.originalAmount) : ''

export const periods = ['Today', 'This Week', 'This Month', 'This Year'] as const
export type Period = typeof periods[number]
export function periodStart(period: Period, day: string) {
  if (period === 'This Year') return `${day.slice(0, 4)}-01-01`
  if (period === 'This Month') return `${day.slice(0, 7)}-01`
  if (period === 'This Week') return shiftDay(day, -((dayObject(day).getUTCDay() + 6) % 7))
  return day
}
// `expense` = cash lang. Hiwalay ang credit card (`card`) at hindi bumabawas sa cash on hand.
export const isCard = (row: { kind: string; paidWith?: string | null }) => row.kind === 'expense' && row.paidWith === 'card'
export function totals(rows: Entry[]) {
  return rows.reduce((sum, row) => {
    if (isCard(row)) sum.card += row.cents
    else sum[row.kind] += row.cents
    return sum
  }, { withdrawal: 0, expense: 0, card: 0 })
}

export function parseEntry(input: Record<string, unknown>): EntryData | null {
  const { kind, day, category, description, bank, notes, originalAmount, exchangeRate } = input
  const currency = (input.currency ?? 'PHP') as Currency
  const accountName = input.accountName ?? ''
  if (!currencies.includes(currency) || typeof accountName !== 'string' || accountName.length > 60) return null
  let cents = input.cents
  if (currency !== 'PHP') {
    if (typeof originalAmount !== 'number' || !Number.isFinite(originalAmount) || originalAmount <= 0 || originalAmount > 999999999 ||
        typeof exchangeRate !== 'number' || !Number.isFinite(exchangeRate) || exchangeRate <= 0 || exchangeRate > 100000) return null
    const digits = new Intl.NumberFormat('en-PH', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
    if (Math.abs(originalAmount * 10 ** digits - Math.round(originalAmount * 10 ** digits)) > 0.0001) return null
    cents = Math.round(originalAmount * exchangeRate * 100)
  }
  if ((kind !== 'withdrawal' && kind !== 'expense') || !validDay(day) ||
    typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0 || cents > 999999999 ||
    typeof description !== 'string' || description.length > 100 ||
    typeof bank !== 'string' || bank.length > 100 ||
    typeof notes !== 'string' || notes.length > 300) return null
  if (kind === 'expense' && (!categories.includes(category as Category) || !description.trim())) return null
  return {
    kind, day, cents, category: kind === 'expense' ? category as Category : null,
    description: kind === 'expense' ? description.trim() : '',
    bank: kind === 'withdrawal' ? bank.trim() : '', notes: kind === 'withdrawal' ? notes.trim() : '',
    currency, originalAmount: currency !== 'PHP' ? originalAmount as number : null,
    exchangeRate: currency !== 'PHP' ? exchangeRate as number : null, accountName: accountName.trim(),
    paidWith: kind === 'expense' && input.paidWith === 'card' ? 'card' : 'cash',
  }
}
