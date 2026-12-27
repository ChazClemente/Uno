import { dayObject, humanDay, shiftDay, toDay, totals, type Entry } from './uno'

// Shared by the Analytics chart and the PDF statement so both slice time the same way.
export type Span = { start: string; end: string; label: string; long: string }
export type ReportView = 'Weeks' | 'Months' | 'Year'
export type StatementKind = 'Week' | 'Month' | 'Year'
export type Statement = { kind: StatementKind; start: string; end: string; title: string; label: string; file: string; partTitle: string; parts: Span[] }

const md = { month: 'short', day: 'numeric' } as const
const mdy = { month: 'short', day: 'numeric', year: 'numeric' } as const
export const weekStart = (day: string) => shiftDay(day, -((dayObject(day).getUTCDay() + 6) % 7))
export const monthStart = (day: string) => `${day.slice(0, 7)}-01`
export const monthEnd = (day: string) => toDay(new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0)))

const monthSpan = (first: string): Span => ({
  start: first, end: monthEnd(first), label: humanDay(first, { month: 'short' }), long: humanDay(first, { month: 'long', year: 'numeric' }),
})
/** Mon-Sun weeks, oldest first, the last one is the week containing `day`. */
export function weekSpans(day: string, count = 8): Span[] {
  const current = weekStart(day)
  return Array.from({ length: count }, (_, i) => {
    const start = shiftDay(current, -7 * (count - 1 - i)), end = shiftDay(start, 6)
    return { start, end, label: humanDay(start, md), long: `${humanDay(start, md)} – ${humanDay(end, mdy)}` }
  })
}
/** Calendar months, oldest first, the last one is the month containing `day`. */
export function monthSpans(day: string, count = 6): Span[] {
  const year = +day.slice(0, 4), month = +day.slice(5, 7) - 1
  return Array.from({ length: count }, (_, i) => monthSpan(toDay(new Date(Date.UTC(year, month - (count - 1 - i), 1)))))
}
export const yearSpans = (year: number): Span[] => Array.from({ length: 12 }, (_, i) => monthSpan(`${year}-${String(i + 1).padStart(2, '0')}-01`))
export const spanTotals = (rows: Entry[], span: { start: string; end: string }) => totals(rows.filter(row => row.day >= span.start && row.day <= span.end))

/** The period a PDF statement covers, plus the breakdown rows shown inside it (days / weeks / months). */
export function statementPeriod(kind: StatementKind, anchor: string): Statement {
  if (kind === 'Week') {
    const start = weekStart(anchor), end = shiftDay(start, 6)
    return {
      kind, start, end, title: 'Weekly Statement', label: `${humanDay(start, md)} – ${humanDay(end, mdy)}`, file: `week-${start}`, partTitle: 'Daily breakdown',
      parts: Array.from({ length: 7 }, (_, i) => { const d = shiftDay(start, i), l = humanDay(d, { weekday: 'short', ...md }); return { start: d, end: d, label: l, long: l } }),
    }
  }
  if (kind === 'Month') {
    const start = monthStart(anchor), end = monthEnd(anchor), parts: Span[] = []
    for (let ws = weekStart(start); ws <= end; ws = shiftDay(ws, 7)) {
      const s = ws < start ? start : ws, e = shiftDay(ws, 6) > end ? end : shiftDay(ws, 6)
      const l = s === e ? humanDay(s, md) : `${humanDay(s, md)} – ${humanDay(e, md)}`
      parts.push({ start: s, end: e, label: l, long: l })
    }
    return { kind, start, end, title: 'Monthly Statement', label: humanDay(start, { month: 'long', year: 'numeric' }), file: start.slice(0, 7), partTitle: 'Weekly breakdown', parts }
  }
  const year = anchor.slice(0, 4)
  return { kind, start: `${year}-01-01`, end: `${year}-12-31`, title: 'Yearly Statement', label: year, file: year, partTitle: 'Monthly breakdown', parts: yearSpans(+year) }
}

/** Choices for the statement picker: recent weeks, recent months, or every year that has data. */
export function statementOptions(kind: StatementKind, day: string, entries: Entry[]) {
  const first = entries.reduce((min, row) => row.day < min ? row.day : min, day)
  if (kind === 'Week') return weekSpans(day, 12).reverse().map(span => ({ value: span.start, label: span.long }))
  if (kind === 'Month') {
    const back = (+day.slice(0, 4) - +first.slice(0, 4)) * 12 + (+day.slice(5, 7) - +first.slice(5, 7)) + 1
    return monthSpans(day, Math.min(60, Math.max(12, back))).reverse().map(span => ({ value: span.start, label: span.long }))
  }
  const last = +day.slice(0, 4)
  return Array.from({ length: last - +first.slice(0, 4) + 1 }, (_, i) => ({ value: `${last - i}-01-01`, label: String(last - i) }))
}
