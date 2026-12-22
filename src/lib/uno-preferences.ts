import { categories, dayObject, shiftDay, toDay, type Entry } from './uno'

export const themes = ['System', 'Light', 'Dark', 'AMOLED'] as const
export const colors = {
  'Uno Green': '#64daa7', Teal: '#43cfcb', Blue: '#70aeff', Indigo: '#9da4ff', Purple: '#bda1ff',
  Pink: '#fa9ec3', Red: '#fc9695', Orange: '#ffb374', Yellow: '#f6d771', Slate: '#a5b5ca',
}
export const homeSections = {
  summary: ['Summary', 'Cash in, spending and chart'],
  upcoming: ['Upcoming', 'Planned and recurring payments'],
  budgets: ['Category budgets', 'Monthly limits and progress'],
  goals: ['Personal goals', 'Featured savings goal'],
  debts: ['Debts and receivables', 'What you owe and are owed'],
  recent: ['Recent activity', 'Latest expenses and withdrawals'],
} as const
export const shortcuts = { expense: 'Add expense', withdrawal: 'Add withdrawal', receipt: 'Scan receipt', budgets: 'Budgets', accounts: 'Accounts' } as const
export const windows = ['This month', '7 days', '14 days', '30 days', '60 days', '90 days'] as const
export const modes = ['Last used', 'Default account', 'Blank'] as const
export const streakGoals = [3, 7, 14, 30] as const
export const budgetNames = ['Overall', ...categories] as const
const switches = {
  distribution: false, collapseBudgets: false, includeDebts: true, includeReceivables: true,
  projected: false, decimals: true, accountInsight: true, dailyBalance: true,
  showGoalsBalance: true, recentLogging: true, categoryList: true, homeStreak: true,
  landscape: true, reduceMotion: false, haptics: false,
}
export type SwitchKey = keyof typeof switches
type Section = keyof typeof homeSections
type Shortcut = keyof typeof shortcuts
export type Plan = { name: string; day: string; cents: number; monthly: boolean }
export type Preferences = {
  theme: typeof themes[number]; color: string; window: typeof windows[number]; mode: typeof modes[number]
  preferredName: string; defaultAccount: string; cycle: number; streakGoal: typeof streakGoals[number]
  sections: { key: Section; enabled: boolean }[]; shortcuts: { key: Shortcut; enabled: boolean }[]
  budgets: Partial<Record<typeof budgetNames[number], number>>
  plans: Plan[]; debt: number; receivable: number; goalName: string; goalTarget: number; goalSaved: number
} & typeof switches

export const defaults: Preferences = {
  ...switches, theme: 'Dark', color: colors['Uno Green'], window: '30 days', mode: 'Last used',
  preferredName: '', defaultAccount: 'Cash', cycle: 1, streakGoal: 7, budgets: {}, plans: [], debt: 0, receivable: 0,
  goalName: '', goalTarget: 0, goalSaved: 0,
  sections: (Object.keys(homeSections) as Section[]).map(key => ({ key, enabled: ['summary','budgets','recent'].includes(key) })),
  shortcuts: (Object.keys(shortcuts) as Shortcut[]).map(key => ({ key, enabled: key !== 'accounts' })),
}
const record = (x: unknown): Record<string, unknown> => x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {}
const pick = <T,>(items: readonly T[], value: unknown, fallback: T): T => items.includes(value as T) ? value as T : fallback
const text = (x: unknown, max = 60) => typeof x === 'string' ? x.trim().slice(0, max) : ''
const integer = (x: unknown, min: number, max: number, fallback = min) => typeof x === 'number' && Number.isSafeInteger(x) && x >= min && x <= max ? x : fallback
export const minor = (x: unknown) => integer(x, 0, 999999999)
export function normalizePreferences(value: unknown): Preferences {
  const raw = record(value)
  const ordered = <T extends string,>(base: { key: T; enabled: boolean }[], proposed: unknown) => {
    const result: typeof base = []
    if (Array.isArray(proposed)) for (const row of proposed.slice(0, base.length)) {
      const item = record(row)
      const match = base.find(x => x.key === item.key)
      if (match && !result.some(x => x.key === match.key)) result.push({ key: match.key, enabled: typeof item.enabled === 'boolean' ? item.enabled : match.enabled })
    }
    return [...result, ...base.filter(x => !result.some(r => r.key === x.key))]
  }
  const normalized = { ...defaults }
  for (const k of Object.keys(switches) as SwitchKey[]) if (typeof raw[k] === 'boolean') normalized[k] = raw[k]
  const budgets = record(raw.budgets)
  return {
    ...normalized, theme: pick(themes, raw.theme, defaults.theme), mode: pick(modes, raw.mode, defaults.mode),
    window: pick(windows, raw.window, defaults.window), streakGoal: pick(streakGoals, raw.streakGoal, defaults.streakGoal),
    color: typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color.toLowerCase() : defaults.color,
    defaultAccount: typeof raw.defaultAccount === 'string' ? text(raw.defaultAccount) : defaults.defaultAccount,
    preferredName: text(raw.preferredName, 40), cycle: integer(raw.cycle, 1, 31, 1), sections: ordered(defaults.sections, raw.sections), shortcuts: ordered(defaults.shortcuts, raw.shortcuts),
    budgets: Object.fromEntries(budgetNames.map(k => [k, minor(budgets[k])])),
    debt: minor(raw.debt), receivable: minor(raw.receivable), goalName: text(raw.goalName),
    goalTarget: minor(raw.goalTarget), goalSaved: minor(raw.goalSaved),
    plans: Array.isArray(raw.plans) ? raw.plans.slice(0, 30).flatMap(value => {
      const p = record(value); const name = text(p.name); const day = text(p.day, 10); const cents = minor(p.cents)
      return name && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(+dayObject(day)) && toDay(dayObject(day)) === day && cents
        ? [{ name, day, cents, monthly: p.monthly === true }] : []
    }) : [],
  }
}
function monthDate(year: number, month: number, day: number) {
  return toDay(new Date(Date.UTC(year, month, Math.min(day, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()))))
}
export function cycleFor(day: string, start: number) {
  const date = dayObject(day), year = date.getUTCFullYear(), month = date.getUTCMonth()
  const offset = day < monthDate(year, month, start) ? -1 : 0
  return [monthDate(year, month + offset, start), shiftDay(monthDate(year, month + offset + 1, start), -1)] as const
}
export function upcoming(prefs: Preferences, day: string) {
  const current = dayObject(day), y = current.getUTCFullYear(), m = current.getUTCMonth()
  const end = prefs.window === 'This month' ? monthDate(y, m, 31) : shiftDay(day, parseInt(prefs.window, 10) - 1)
  return prefs.plans.flatMap(plan => {
    const dates = plan.monthly ? Array.from({ length: 4 }, (_, i) => monthDate(y, m + i, +plan.day.slice(-2))) : [plan.day]
    return dates.filter(date => date >= day && date <= end && date >= plan.day).map(date => ({ ...plan, day: date }))
  }).sort((a,b) => a.day.localeCompare(b.day))
}
export function streaks(rows: Entry[], today: string) {
  const days = [...new Set(rows.map(row => row.day).filter(day => day <= today))].sort()
  let best = 0, length = 0, last = ''
  for (const day of days) {
    length = last === shiftDay(day, -1) ? length + 1 : 1
    best = Math.max(best, length); last = day
  }
  return { best, current: last === today || last === shiftDay(today, -1) ? length : 0, days }
}
export function entryKey(row: import('./uno').EntryData) {
  return JSON.stringify([row.kind,row.day,row.cents,row.category,row.description,row.bank,row.notes,row.currency ?? 'PHP',row.originalAmount ?? null,row.exchangeRate ?? null,row.accountName ?? '',row.paidWith ?? 'cash'])
}
