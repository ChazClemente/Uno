import { money, totals, type Entry } from './uno'

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// Mga paalala ni Uno, galing sa totoong data mo. Walang AI at walang lumalabas sa labas ng app.
export type Tip = { message: string; mood: 'normal' | 'happy' }
export function unoTip(rows: Entry[], day: string, name = '', decimals = true): Tip {
  const hello = name ? `${name}, ` : ''
  if (!rows.length) return { message: `Woof! Log your first withdrawal and I’ll keep an eye on your cash.`, mood: 'happy' }
  const all = totals(rows)
  const cash = all.withdrawal - all.expense
  if (cash <= 0) return { message: cap(`${hello}your cash on hand is ₱0. Withdraw only what you really need next.`), mood: 'normal' }
  const spent = totals(rows.filter(row => row.day === day)).expense
  const month = totals(rows.filter(row => row.day.startsWith(day.slice(0, 7))))
  const tips: Tip[] = []
  tips.push(spent
    ? { message: `${hello}you spent ${money(spent, decimals)} today. ${money(cash, decimals)} is still on hand.`, mood: 'normal' }
    : { message: `${hello}no spending logged today. Nice, keep it going!`, mood: 'happy' })
  if (month.card) tips.push({ message: `${hello}${money(month.card, decimals)} on the credit card this month. Keep an eye on it so the bill is no surprise.`, mood: 'normal' })
  if (month.expense) tips.push({ message: `${hello}${money(month.expense, decimals)} spent in cash this month. ${money(cash, decimals)} left on hand.`, mood: 'normal' })
  const tip = tips[Number(day.slice(8, 10)) % tips.length]
  return { ...tip, message: cap(tip.message) }
}
