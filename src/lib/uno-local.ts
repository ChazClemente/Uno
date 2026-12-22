import { humanDay, money, parseEntry, shiftDay, type Entry } from './uno'
import { budgetNames, cycleFor, defaults, normalizePreferences, upcoming, type Preferences } from './uno-preferences'

export const storageKey = 'uno.local-workspaces.v1'
export const profileLimit = 4
export const noticeOptions = [
  ['daily', 'Uno follow-up', 'A daily check-in for logging activity.'],
  ['budget', 'Budget alerts', 'Warnings when spending reaches 80% of a budget.'],
  ['recurring', 'Recurring items', 'Planned or recurring payments due within three days.'],
  ['debt', 'Debts', 'A daily check-in when you have an outstanding balance.'],
  ['goal', 'Goals', 'A daily progress check-in for your savings goal.'],
  ['receivable', 'Receivables', 'A daily check-in about money owed to you.'],
] as const
type NoticeKey = typeof noticeOptions[number][0]
export type Inbox = { enabled: boolean; time: string; options: Record<NoticeKey, boolean>; dismissed: string[] }
export const defaultInbox: Inbox = {
  enabled: true, time: '20:00', options: { daily: true, budget: true, recurring: true, debt: true, goal: true, receivable: true }, dismissed: [],
}
export type LocalProfile = { id: string; name: string; preferred: string; entries: Entry[]; prefs: Preferences; inbox: Inbox }
export type LocalWorkspaces = { selected: string | null; profiles: LocalProfile[]; sampleInbox: Inbox }
export const newProfile = (id: string, name: string): LocalProfile => ({ id, name, preferred: '', entries: [], prefs: defaults, inbox: defaultInbox })
export const defaultWorkspaces: LocalWorkspaces = { selected: null, profiles: [newProfile('profile-1', 'Profile 1')], sampleInbox: defaultInbox }

const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const text = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 40) : ''
export function normalizeInbox(value: unknown): Inbox {
  const row = record(value), options = record(row.options)
  return {
    enabled: row.enabled !== false,
    time: typeof row.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time) ? row.time : defaultInbox.time,
    options: Object.fromEntries(noticeOptions.map(([key]) => [key, options[key] !== false])) as Inbox['options'],
    dismissed: Array.isArray(row.dismissed) ? row.dismissed.filter((id): id is string => typeof id === 'string').slice(-200) : [],
  }
}

export function readWorkspaces(value: string | null): LocalWorkspaces {
  if (value === null) return defaultWorkspaces
  const data = record(JSON.parse(value)), profiles: LocalProfile[] = []
  if (Array.isArray(data.profiles)) for (const value of data.profiles.slice(0, profileLimit)) {
    const row = record(value), id = text(row.id), name = text(row.name)
    if (!id || !name || id === 'cloud' || id === 'sample' || profiles.some(profile => profile.id === id)) continue
    const entries = Array.isArray(row.entries) ? row.entries.flatMap(value => {
      const entry = record(value), parsed = parseEntry(entry)
      return parsed && typeof entry.id === 'string' ? [{ ...parsed, id: entry.id }] : []
    }) : []
    profiles.push({ id, name, preferred: text(row.preferred), entries, prefs: normalizePreferences(row.prefs), inbox: normalizeInbox(row.inbox) })
  }
  const selected = typeof data.selected === 'string' && (['cloud', 'sample'].includes(data.selected) || profiles.some(profile => profile.id === data.selected)) ? data.selected : null
  return { profiles: profiles.length ? profiles : defaultWorkspaces.profiles, sampleInbox: normalizeInbox(data.sampleInbox), selected }
}

export type Notice = { id: string; label: string; day: string; title: string; body: string; icon: 'bell' | 'sun' | 'analytics' | 'cal' | 'wallet' }
export function inboxItems(inbox: Inbox, entries: Entry[], prefs: Preferences, day: string, time: string, sample: boolean) {
  if (!inbox.enabled) return []
  const items: Notice[] = []
  const logged = entries.some(entry => entry.day === day)
  if ((time >= inbox.time || sample) && inbox.options.daily) items.push({
    id: `daily-${day}`, day, label: 'Daily', title: 'Uno follow-up', icon: 'sun',
    body: logged ? 'Nice work keeping today’s cash activity up to date.' : 'Take a moment to log any withdrawals or expenses from today.',
  })
  const firstDay = entries.reduce((oldest, entry) => !oldest || entry.day < oldest ? entry.day : oldest, '')
  if (firstDay) items.push({ id: 'first-spark', day: firstDay, label: 'Milestone', title: 'First Spark unlocked', body: 'You logged your first day of cash activity with Uno.', icon: 'bell' })
  if (inbox.options.budget) {
    const [start, end] = cycleFor(day, prefs.cycle)
    for (const name of budgetNames) {
      const limit = prefs.budgets[name] ?? 0
      if (!limit) continue
      const spent = entries.reduce((sum, entry) => sum + (entry.kind === 'expense' && entry.paidWith !== 'card' && entry.day >= start && entry.day <= end && (name === 'Overall' || entry.category === name) ? entry.cents : 0), 0)
      if (spent / limit >= .8) items.push({ id: `budget-${start}-${name}-${spent >= limit}`, day, label: 'Budget', title: `${name} budget ${spent >= limit ? 'reached' : 'nearly used'}`, body: `${money(spent)} spent of your ${money(limit)} budget.`, icon: 'analytics' })
    }
  }
  if (time >= inbox.time) {
    if (inbox.options.recurring) for (const move of upcoming({ ...prefs, window: '7 days' }, day).filter(move => move.day <= shiftDay(day, 3))) items.push({ id: `plan-${move.day}-${move.name}-${move.cents}`, day, label: 'Planned', title: move.name, body: `${money(move.cents)} due ${humanDay(move.day)}.`, icon: 'cal' })
    if (inbox.options.debt && prefs.debt > 0) items.push({ id: `debt-${day}`, day, label: 'Debt', title: 'Outstanding debt', body: `${money(prefs.debt)} still owed.`, icon: 'wallet' })
    if (inbox.options.goal && prefs.goalTarget > 0 && prefs.goalSaved < prefs.goalTarget) items.push({ id: `goal-${day}`, day, label: 'Savings', title: prefs.goalName || 'Savings goal', body: `${money(prefs.goalSaved)} saved of ${money(prefs.goalTarget)}.`, icon: 'wallet' })
    if (inbox.options.receivable && prefs.receivable > 0) items.push({ id: `receivable-${day}`, day, label: 'Receivable', title: 'Money owed to you', body: `${money(prefs.receivable)} still to receive.`, icon: 'wallet' })
  }
  return [...new Map(items.map(item => [item.id, item])).values()].filter(item => !inbox.dismissed.includes(item.id)).sort((a, b) => b.day.localeCompare(a.day))
}
