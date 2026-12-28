'use client'

import { cheerUno, Splash, UnoFace, UnoTip } from './uno-mascot'
import { unoTip } from '@/lib/uno-tips'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion'
import { Money, Pill, spring } from './uno-motion'
import { categories, currencies, humanDay, isCard, money, originalMoney, parseEntry, periods, periodStart, shiftDay, today, totals, type Category, type Currency, type Entry, type EntryData, type Period } from '@/lib/uno'
import { defaults, entryKey, normalizePreferences, shortcuts, streaks, upcoming, type Preferences } from '@/lib/uno-preferences'
import { prepareReceipt, receiptFields } from '@/lib/uno-tools'
import { statementOptions, statementPeriod, type StatementKind } from '@/lib/uno-reports'
import { defaultInbox, defaultWorkspaces, inboxItems, newProfile, profileLimit, readWorkspaces, storageKey, type Inbox, type LocalProfile, type LocalWorkspaces } from '@/lib/uno-local'
import { DatePicker, Dialog, Icon, MotionValue, WalletArt, input, outline, primary, surface, type IconName, StreakFlame } from './uno-ui'
import { Accounts, Budgets, SpendingSnapshot, MonthlyReport, StreakCard } from './uno-insights'
import { Settings, type SettingsPage } from './uno-settings'
import { Notifications, Profiles } from './uno-workspace'

const categoryIcons: Record<Category, { icon: IconName; tone: string }> = {
  Food: { icon: 'coffee', tone: 'bg-[#fce9e0] text-[#a33e32]' },
  'Gas/Commute': { icon: 'commute', tone: 'bg-[#e9edff] text-[#3e3b89]' },
  Bills: { icon: 'bill', tone: 'bg-[#ebe7fd] text-[#3e3b89]' },
  Wants: { icon: 'wants', tone: 'bg-[#faebf3] text-[#883a65]' },
  Misc: { icon: 'misc', tone: 'bg-[#f4efdf] text-[#685323]' },
}
const navigation = [
  { title: 'Home', icon: 'home' }, { title: 'History', icon: 'history' },
  { title: 'Analytics', icon: 'analytics' }, { title: 'Profile', icon: 'user' },
] as const
type Screen = typeof navigation[number]['title'] | 'Budgets' | 'Accounts' | 'Notifications'
type Account = { email: string }
type Modal = { kind: 'editor'; entry?: Entry; initialKind?: EntryData['kind']; scan?: boolean } | { kind: 'details' | 'delete'; entry: Entry } | { kind: 'range' | 'auth' | 'streak' | 'quick' } | { kind: 'flow'; flow: 'withdrawal' | 'expense' | 'card'; scope?: 'range' | 'month' }
type Loaded = { account: Account | null; entries: Entry[]; preferences?: Preferences; inbox?: Inbox }

const samples = (day: string): Entry[] => [
  { id: 's1', kind: 'expense', cents: 18500, day, category: 'Food', description: 'Coffee & pandesal', bank: '', notes: '' },
  { id: 's2', kind: 'withdrawal', cents: 500000, day, category: null, description: '', bank: 'BPI ATM', notes: 'Weekend cash' },
  { id: 's3', kind: 'expense', cents: 32000, day: shiftDay(day, -1), category: 'Gas/Commute', description: 'Grab ride', bank: '', notes: '' },
  { id: 's4', kind: 'expense', cents: 74900, day: shiftDay(day, -2), category: 'Bills', description: 'Internet bill', bank: '', notes: '' },
  { id: 's5', kind: 'withdrawal', cents: 350000, day: shiftDay(day, -3), category: null, description: '', bank: 'BDO ATM', notes: '' },
  { id: 's6', kind: 'expense', cents: 45000, day: shiftDay(day, -4), category: 'Wants', description: 'Bookshop', bank: '', notes: '' },
]
const order = (entries: Entry[]) => [...entries].sort((a, b) => b.day.localeCompare(a.day))
const titleOf = (entry: Entry) => entry.kind === 'expense' ? entry.description : entry.bank || 'ATM withdrawal'
const labelOf = (entry: Entry) => entry.kind === 'expense' ? entry.category : 'ATM withdrawal'
// Tinatandaan na nakapasok ka na, para hindi bumalik sa login page pag nag-refresh.
const enteredKey = 'uno.entered'
function remember(on: boolean) {
  try { if (on) window.localStorage.setItem(enteredKey, '1'); else window.localStorage.removeItem(enteredKey) } catch {}
}
const screenKey = 'uno.screen'
const historyTypes = ['All', 'Withdrawals', 'Expenses', 'Credit card'] as const
const toolbarIcon = 'relative grid size-11 shrink-0 place-items-center rounded-full text-mint-ink hover:bg-paper aria-expanded:bg-paper'
const reminderClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function Logo({ compact = false }: { compact?: boolean }) {
  return <span className="inline-flex items-center gap-2.5 text-[32px] font-extrabold leading-none tracking-[-.085em]">
        <span title="Uno, the tracker’s mascot" className="grid size-11 shrink-0 place-items-center rounded-[16px] border border-[#bdc0f1] bg-[#183625] p-0.5"><UnoFace size={38} /></span>
    <span className={compact ? 'hidden min-[375px]:inline' : undefined}>uno<span className="text-[#655cc1]">.</span></span>
  </span>
}
 

// Binibilang ang mga pagsusulat para hindi matabunan ng lumang sync ang bagong pagbabago.
let writes = 0
let pending = 0
async function post<T>(data: object): Promise<T> {
  writes++; pending++
  try {
    const response = await fetch('/api/uno', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Uno-Request': '1' }, body: JSON.stringify(data) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.')
    return result
  } finally { pending-- }
}
async function load(): Promise<Loaded> {
  const response = await fetch('/api/uno', { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load your tracker. Please try again.')
  return response.json()
}
const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.'

function RangePicker({ kind, value, options, setKind, setValue }: { kind: StatementKind; value: string; options: { value: string; label: string }[]; setKind: (kind: StatementKind) => void; setValue: (value: string) => void }) {
  const pill = useId()
  return <div className={`${surface} space-y-2.5 p-3`}>
    <div role="group" aria-label="Analytics range" className="grid grid-cols-3 gap-1 rounded-xl bg-paper p-1">{(['Week', 'Month', 'Year'] as const).map(item => <button type="button" key={item} aria-pressed={item === kind} onClick={() => setKind(item)}
      className={`relative isolate min-h-11 rounded-[10px] text-sm font-extrabold ${item === kind ? 'text-[var(--uno-on-action,white)]' : 'text-muted hover:text-ink'}`}>{item === kind && <Pill id={pill} />}{item}</button>)}</div>
    <select aria-label={`${kind} to show`} className={`${input} w-full`} value={value} onChange={event => setValue(event.target.value)}>{options.map((option, i) => <option key={option.value} value={option.value}>{option.label}{i === 0 ? ' (current)' : ''}</option>)}</select>
  </div>
}

function Periods({ value, change }: { value: Period; change: (period: Period) => void }) {
  const pill = useId()
  return <div role="group" aria-label="Summary period" className="grid grid-cols-4 gap-0.5 rounded-[14px] border border-line bg-paper p-1 sm:inline-grid">
    {periods.map((period) => <button type="button" key={period} aria-pressed={period === value} onClick={() => change(period)}
      className={`min-h-11 rounded-[10px] px-1 text-sm font-extrabold sm:px-3 sm:whitespace-nowrap relative isolate ${period === value ? 'text-[var(--uno-on-action,white)]' : 'text-muted hover:text-ink'}`}>{period === value && <Pill id={pill} />}{period}</button>)}
  </div>
}

function Heading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <div><h2 className="text-[23px] font-extrabold leading-tight tracking-[-.045em]">{title}</h2><p className="mt-1 text-sm font-medium text-muted">{description}</p></div>{children}
  </div>
}

function Flow({ amount, count, cashIn, decimals, open }: { amount: number; count: number; cashIn?: boolean; decimals: boolean; open?: () => void }) {
  return <article {...(open ? { role: 'button', tabIndex: 0, 'aria-label': `${cashIn ? 'Total withdrawn' : 'Total spent'}: view transactions`, onClick: open, onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open() } } } : {})} className={`${surface} relative flex min-w-0 flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-5 ${open ? 'cursor-pointer transition-transform active:scale-[.985] focus-visible:outline-2 focus-visible:outline-offset-2' : ''}`}>
    <span className={`grid size-11 shrink-0 place-items-center rounded-[14px] sm:size-12 ${cashIn ? 'bg-[#e3f4dc] text-[#215f45]' : 'bg-[#fce8e3] text-[#a33e32]'}`}><Icon name={cashIn ? 'downLeft' : 'upRight'} size={23} /></span>
    <div className="min-w-0">
      <p className="text-sm font-bold text-muted">{cashIn ? 'Total withdrawn' : 'Total spent'}</p>
      <p className={`mt-0.5 break-words text-[clamp(18px,4.9vw,30px)] font-extrabold leading-tight tracking-[-.05em] tabular-nums ${cashIn ? 'text-mint-ink' : 'text-coral-ink'}`}><Money cents={amount} decimals={decimals} /></p>
    </div>
    <span className="mt-auto text-xs font-bold text-muted sm:ml-auto sm:mt-0 sm:rounded-full sm:bg-paper sm:px-2.5 sm:py-1">{count} {count === 1 ? 'time' : 'times'}</span>
  </article>
}

function FlowList({ rows, cashIn, decimals }: { rows: Entry[]; cashIn: boolean; decimals: boolean }) {
  const [category, setCategory] = useState<Category | null>(null)
  const [limit, setLimit] = useState(10)
  const perCategory = categories.map(cat => ({ cat, cents: rows.filter(row => row.category === cat).reduce((sum, row) => sum + row.cents, 0) })).filter(item => item.cents > 0)
  const sorted = (category ? rows.filter(row => row.category === category) : [...rows]).sort((a, b) => b.day.localeCompare(a.day))
  if (!rows.length) return <p className="rounded-xl bg-paper p-3 text-sm text-muted">No transactions in this period yet.</p>
  const dayTotals = new Map<string, number>()
  sorted.forEach(row => dayTotals.set(row.day, (dayTotals.get(row.day) ?? 0) + row.cents))
  const groups = sorted.slice(0, limit).reduce<{ day: string; items: Entry[] }[]>((all, row) => {
    const last = all.at(-1)
    if (last?.day === row.day) last.items.push(row); else all.push({ day: row.day, items: [row] })
    return all
  }, [])
  const dayLabel = (day: string) => `${day === today() ? 'Today · ' : day === shiftDay(today(), -1) ? 'Yesterday · ' : ''}${humanDay(day, { weekday: 'short', month: 'short', day: 'numeric' })}`
  const left = sorted.length - limit
  return <div>
    {!cashIn && perCategory.length > 0 && <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">{perCategory.map(item => <button type="button" key={item.cat} aria-pressed={category === item.cat}
      onClick={() => { setCategory(category === item.cat ? null : item.cat); setLimit(10) }}
      className="min-h-9 rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-bold aria-pressed:border-transparent aria-pressed:bg-[var(--uno-accent)] aria-pressed:text-[var(--uno-accent-text)]">{item.cat} · {money(item.cents, decimals)}</button>)}</div>}
    <div className="grid gap-4">{groups.map(group => <section key={group.day}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 px-1">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted">{dayLabel(group.day)}</h3>
        <span className="text-xs font-extrabold tabular-nums text-muted">{cashIn ? '+' : '−'}{money(dayTotals.get(group.day) ?? 0, decimals)}</span>
      </div>
      <ul className="grid gap-2">{group.items.map(row => <li key={row.id} className="flex items-start gap-3 rounded-2xl border border-line bg-paper p-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-extrabold">{titleOf(row)}</p>
          <p className="mt-0.5 break-words text-xs font-semibold text-muted">{cashIn ? (row.description || 'ATM withdrawal') : row.category}{row.accountName ? ` · ${row.accountName}` : ''}</p>
        </div>
        <p className={`shrink-0 text-sm font-extrabold tabular-nums ${cashIn ? 'text-mint-ink' : 'text-coral-ink'}`}>{cashIn ? '+' : '−'}{money(row.cents, decimals)}</p>
      </li>)}</ul>
    </section>)}</div>
    {left > 0 && <button type="button" className={`${outline} mt-4 w-full`} onClick={() => setLimit(limit + 10)}>Show {Math.min(10, left)} more · {left} left</button>}
  </div>
}

function Balance({ amount, decimals }: { amount: number; decimals:boolean }) {
  return <section aria-labelledby="balance-title" className="relative isolate overflow-hidden rounded-[27px] border border-[#bfc4fc] bg-[#cfd4ff] px-5 py-6 text-[#22233c] sm:min-h-[212px] sm:px-8 sm:py-7">
    <div className="pointer-events-none absolute inset-y-0 right-0 z-[-1] hidden w-[42%] motion-safe:animate-uno-accent sm:block"><WalletArt /></div>
    <div className="max-w-full sm:max-w-[61%]">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-[#aeb3eb] bg-[#e0e3ff]"><Icon name="wallet" size={18} /></span>
        <h2 id="balance-title" className="text-sm font-extrabold uppercase tracking-[.115em]">Current cash on hand</h2>
      </div>
      <p className="mt-3 break-words text-[clamp(31px,8.8vw,57px)] font-extrabold leading-[1.08] tracking-[-.07em] tabular-nums"><Money cents={amount} decimals={decimals} /></p>
      <p className="mt-3 text-sm font-semibold text-[#393a61]">Total withdrawals minus total expenses</p>
    </div>
  </section>
}

function CardSpending({ rows, day, decimals, view }: { rows: Entry[]; day: string; decimals: boolean; view: () => void }) {
  const cards = rows.filter(isCard)
  if (!cards.length) return null
  const month = cards.filter(row => row.day.startsWith(day.slice(0, 7)))
  const byCategory = categories.map(name => ({ name, cents: month.filter(row => row.category === name).reduce((sum, row) => sum + row.cents, 0) })).filter(row => row.cents)
  return <section aria-labelledby="card-title" className={`${surface} mt-5 p-5 sm:mt-6`}>
    <div className="flex items-start justify-between gap-3">
      <div><h2 id="card-title" className="text-sm font-extrabold uppercase tracking-[.115em] text-muted">Credit card spending</h2>
        <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums"><Money cents={month.reduce((sum, row) => sum + row.cents, 0)} decimals={decimals} /></p>
        <p className="text-sm text-muted">This month · {money(cards.reduce((sum, row) => sum + row.cents, 0), decimals)} all time</p></div>
      <button type="button" className={outline} onClick={view}>View</button>
    </div>
    {byCategory.length > 0 && <ul className="mt-3 divide-y divide-line text-sm">{byCategory.map(row => <li key={row.name} className="flex justify-between py-1.5"><span>{row.name}</span><b className="tabular-nums">{money(row.cents, decimals)}</b></li>)}</ul>}
  </section>
}

function Entries({ rows, currentDay, select, empty, add, grouped, swipe }: { swipe?: (entry: Entry) => void; rows: Entry[]; currentDay: string; select: (entry: Entry) => void; empty: string; add?: () => void; grouped?: boolean }) {
  const swiped = useRef(false)
  return <div className={grouped ? '' : `${surface} overflow-hidden`}>
    {!rows.length ? <div className="flex flex-col items-center gap-3 px-5 py-9 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-[#eeedff] text-violet-ink"><Icon name="wallet" /></span>
      <p className="text-sm font-bold text-muted">{empty}</p>
      {add && <button type="button" onClick={add} className={outline}><Icon name="plus" size={17} /> Add a transaction</button>}
    </div> : <ul data-uno-stagger className={grouped ? 'space-y-2' : 'divide-y divide-line'}>
      <AnimatePresence initial={false}>{rows.map((entry) => {
        const cashIn = entry.kind === 'withdrawal'
        const style = cashIn ? { tone: 'bg-[#e3f4dc] text-[#215f45]', icon: 'downLeft' as const } : categoryIcons[entry.category ?? 'Misc']
        const date = entry.day === currentDay ? 'Today' : entry.day === shiftDay(currentDay, -1) ? 'Yesterday' : humanDay(entry.day, entry.day.slice(0, 4) === currentDay.slice(0, 4) ? undefined : { dateStyle: 'medium' })
        return <motion.li key={entry.id} className="overflow-hidden" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .2 }}>
          <motion.div drag={swipe ? 'x' : false} dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: .35, right: 0 }}
            onPointerDown={() => { swiped.current = false }} onDragStart={() => { swiped.current = true }} onDragEnd={(_, info) => { if (info.offset.x < -90) swipe?.(entry) }}>
          <button type="button" onClick={() => { if (!swiped.current) select(entry) }} className={`flex min-h-[69px] w-full items-center gap-3 px-3.5 py-2.5 text-left focus-visible:outline-offset-[-3px] sm:gap-4 sm:px-5 ${grouped ? 'rounded-[20px] border border-line bg-[var(--uno-panel,white)] hover:brightness-110' : 'hover:bg-paper'}`}>
            <span className={`grid size-10 shrink-0 place-items-center rounded-[13px] sm:size-11 ${style.tone}`}><Icon name={style.icon} size={19} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-extrabold sm:text-[15px]">{titleOf(entry)}</span>
              <span className="mt-0.5 block truncate text-sm font-medium text-muted">{labelOf(entry)}{(!grouped || entry.accountName) && <> <span className="px-0.5">·</span> {grouped ? entry.accountName : date}</>}</span>
            </span>
            <span className={`shrink-0 text-right text-sm font-extrabold tabular-nums sm:text-[15px] ${cashIn ? 'text-mint-ink' : 'text-coral-ink'}`}>{cashIn ? '+' : '−'}{money(entry.cents)}{isCard(entry) && <span className="block text-xs font-bold text-muted">Credit card</span>}{originalMoney(entry) && <span className="block text-sm font-medium text-muted">{originalMoney(entry)}</span>}</span>
            <span className="hidden text-muted sm:block"><Icon name="right" size={15} /></span>
          </button>
          </motion.div>
        </motion.li>
      })}</AnimatePresence>
    </ul>}
  </div>
}

function HistoryDays({ rows, day, decimals, select, swipe }: { swipe?: (entry: Entry) => void; rows: Entry[]; day: string; decimals: boolean; select: (entry: Entry) => void }) {
  const groups = new Map<string, Entry[]>()
  for (const row of order(rows)) {
    const group = groups.get(row.day)
    if (group) group.push(row)
    else groups.set(row.day, [row])
  }
  return <div data-uno-stagger className="space-y-6"><AnimatePresence initial={false}>{Array.from(groups, ([date, group]) => {
    const { withdrawal, expense } = totals(group)
    const net = withdrawal - expense
    return <motion.section key={date} aria-labelledby={`history-${date}`} className="overflow-hidden" exit={{ opacity: 0, height: 0 }} transition={{ duration: .2 }}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div><h2 id={`history-${date}`} className="text-lg font-extrabold">{date === day ? 'Today' : date === shiftDay(day, -1) ? 'Yesterday' : humanDay(date, { weekday: 'long' })}</h2><p className="text-sm text-muted">{humanDay(date, { dateStyle: 'long' })}</p></div>
        <span className={`rounded-xl px-2.5 py-1.5 text-sm font-extrabold tabular-nums ${net < 0 ? 'bg-[#fce8e3] text-[#963b32]' : 'bg-[#e3f4dc] text-[#215f45]'}`}>{net < 0 ? '−' : net > 0 ? '+' : ''}{money(Math.abs(net), decimals)}</span>
      </div>
      <Entries rows={group} currentDay={day} select={select} swipe={swipe} empty="" grouped />
    </motion.section>
  })}</AnimatePresence></div>
}

function Editor({ existing, currentDay, save, close, prefs, rows, initialKind, scan }: { existing?: Entry; currentDay: string; save: (entry: EntryData, id?: Entry['id']) => Promise<void>; close: () => void; prefs:Preferences; rows:Entry[]; initialKind?:EntryData['kind']; scan?:boolean }) {
  const [kind, setKind] = useState<EntryData['kind']>(existing?.kind ?? initialKind ?? 'expense')
  const [day, setDay] = useState(existing?.day ?? currentDay)
  const [amount, setAmount] = useState(existing ? existing.originalAmount != null ? String(existing.originalAmount) : (existing.cents / 100).toFixed(2) : '')
  const [currency,setCurrency]=useState<Currency>(existing?.currency ?? 'PHP')
  const [rate,setRate]=useState(existing?.exchangeRate ? String(existing.exchangeRate) : '')
  const [accountName,setAccountName]=useState(existing ? existing.accountName ?? '' : prefs.mode==='Default account' ? prefs.defaultAccount : prefs.mode==='Last used' ? rows.find(x=>x.accountName)?.accountName ?? '' : '')
  const [paidWith,setPaidWith]=useState<'cash'|'card'>(existing?.paidWith==='card'?'card':'cash')
  const [category, setCategory] = useState<Category>(existing?.category ?? 'Food')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [bank, setBank] = useState(existing?.bank ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [scanStatus,setScanStatus]=useState('')
  const [scanning,setScanning]=useState(false)
  const [showScan,setShowScan]=useState(Boolean(scan))
  const [categoryOpen,setCategoryOpen]=useState(false)
  const live=useRef(true)
  const worker=useRef<import('tesseract.js').Worker|null>(null)
  useEffect(()=>{live.current=true;return()=>{live.current=false;void worker.current?.terminate()}},[])
  async function recognize(file:File) {
    if(!file.type.startsWith('image/')||file.size>15_000_000){setScanStatus('Choose an image under 15 MB.');return}
    setScanning(true);setScanStatus('Loading on-device scanner…')
    let timer=0, expired=false
    try {
      const scanJob=async()=>{
        const {createWorker,PSM}=await import('tesseract.js')
        const engine=await createWorker('eng',1,{logger:m=>{if(live.current&&m.status==='recognizing text')setScanStatus(`Reading receipt… ${Math.round(m.progress*100)}%`)}})
        if(!live.current||expired){await engine.terminate();throw Error('Scan closed.')}
        worker.current=engine
        setScanStatus('Preparing image…')
        const image=await prepareReceipt(file)
        const read=async(mode:import('tesseract.js').PSM)=>{await engine.setParameters({tessedit_pageseg_mode:mode,preserve_interword_spaces:'1'});return receiptFields((await engine.recognize(image)).data.text)}
        const first=await read(PSM.SINGLE_COLUMN)
        if(first.amount)return first
        const second=await read(PSM.SINGLE_BLOCK)
        return {amount:second.amount,day:first.day||second.day,merchant:first.merchant||second.merchant}
      }
      const result=await Promise.race([scanJob(),new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>{expired=true;reject(Error('Scanner timed out. Try a clearer photo or enter the receipt manually.'))},90000)})])
      if(!live.current)return
      if(result.amount)setAmount(result.amount)
      if(result.day)setDay(result.day)
      if(result.merchant)setDescription(result.merchant)
      setScanStatus(result.amount || result.day || result.merchant ? 'Suggested fields filled in. Review the amount, merchant and date before saving.' : 'No fields found. Try a clearer image or enter the details manually.')
    }catch(error){if(live.current)setScanStatus(error instanceof Error&&error.message.startsWith('Scanner timed')?error.message:'Could not read this receipt. Try another image or enter details manually.')}
    finally {window.clearTimeout(timer);void worker.current?.terminate();worker.current=null;if(live.current)setScanning(false)}
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const normalized = amount.trim().replace(',', '.')
    const cents = Math.round(Number(normalized) * 100)
    if (!/^(?:\d+|\d*\.\d{1,3})$/.test(normalized) || +normalized <= 0 || (currency==='PHP' && (!/^(?:\d+|\d*\.\d{1,2})$/.test(normalized)||cents>999999999))) {
      setError('Enter a valid positive amount.')
      return
    }
    if (kind === 'expense' && !description.trim()) { setError('Enter where you spent it.'); return }
    const parsed=parseEntry({kind,cents,day,category,description,bank,notes,currency,originalAmount:+normalized,exchangeRate:Number(rate.replace(',','.')),accountName,paidWith})
    if(!parsed){setError('Check the amount, date, and exchange rate. Use the original currency’s decimal precision.');return}
    setBusy(true); setError('')
    try { await save(parsed, existing?.id) }
    catch (cause) { setError(message(cause)); setBusy(false) }
  }
  return <Dialog title={existing ? 'Edit transaction' : 'New transaction'} subtitle="Give every peso a place." close={() => { if (!busy) close() }}>
    <form onSubmit={submit} className="space-y-3.5">
      <div role="group" aria-label="Transaction type" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-paper p-1">
        {(['withdrawal', 'expense'] as const).map((item) => <button type="button" key={item} aria-pressed={item === kind}
          className={`relative isolate flex min-h-12 flex-wrap items-center justify-center gap-x-1.5 rounded-lg px-1 text-sm font-extrabold ${item === kind ? item === 'withdrawal' ? 'text-[#215f45]' : 'text-[#a33e32]' : 'text-muted'}`}
          onClick={() => setKind(item)}>{item === kind && <Pill id="uno-editor-kind" className={item === 'withdrawal' ? 'bg-[#e3f4dc]' : 'bg-[#fce8e3]'} />}<Icon name={item === 'withdrawal' ? 'downLeft' : 'upRight'} size={17} />{item === 'withdrawal' ? 'Withdrawal' : 'Expense'}</button>)}
      </div>
      {kind==='expense'&&!existing&&<div>
        <button type="button" className={outline} aria-expanded={showScan} onClick={()=>setShowScan(!showScan)}><Icon name="scan" size={18}/> Scan receipt</button>
        {showScan&&<div className="mt-2 rounded-xl border border-line bg-paper p-3"><p className="mb-2 text-sm text-muted">Read a photo on this device. Photos aren’t uploaded or saved.</p><label className="block text-sm font-bold">Receipt image<input type="file" accept="image/*" className={`${input} mt-1 py-2`} disabled={scanning} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void recognize(f)}} /></label>{scanStatus&&<p role="status" className="mt-2 text-sm text-muted">{scanStatus}</p>}</div>}
      </div>}
      {!existing&&prefs.recentLogging&&rows.length>0&&<details className="rounded-xl border border-line px-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">Reuse recent transaction</summary><div className="pb-2">{rows.slice(0,3).map(row=><button type="button" key={row.id} className="block min-h-11 w-full rounded-lg px-2 text-left text-sm hover:bg-paper" onClick={()=>{setKind(row.kind);setAmount(String(row.originalAmount??row.cents/100));setCurrency(row.currency??'PHP');setRate(row.exchangeRate?String(row.exchangeRate):'');setCategory(row.category??'Food');setDescription(row.description);setBank(row.bank);setAccountName(row.accountName??'')}}>{titleOf(row)} · {money(row.cents)}</button>)}</div></details>}
      <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-2"><label className="block text-sm font-extrabold">Amount ({currency==='PHP'?'₱':currency})<input autoFocus={!scan} value={amount} onChange={(e) => setAmount(e.target.value)} required inputMode="decimal" maxLength={15} placeholder="0.00" className={`${input} mt-1.5`} /></label><label className="block text-sm font-extrabold">Currency<select className={`${input} mt-1.5 px-2`} value={currency} onChange={e=>setCurrency(e.target.value as Currency)}>{currencies.map(code=><option key={code}>{code}</option>)}</select></label></div>
      {currency!=='PHP'&&<label className="block text-sm font-extrabold">Exchange rate (PHP per 1 {currency})<input className={`${input} mt-1`} required inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value)} placeholder="Enter your actual rate" maxLength={18} /><span className="mt-1 block font-medium text-muted">{Number(rate.replace(',','.'))>0&&Number(amount.replace(',','.'))>0 ? `≈ ${money(Math.round(Number(rate.replace(',','.'))*Number(amount.replace(',','.'))*100))} in totals.` : 'The original amount and this rate are saved with the entry.'}</span></label>}
      <label className="block text-sm font-extrabold">Account <span className="font-medium text-muted">(optional)</span><input list="uno-known-accounts" className={`${input} mt-1`} placeholder="e.g. Cash" maxLength={60} value={accountName} onChange={e=>setAccountName(e.target.value)} /><datalist id="uno-known-accounts">{[...new Set(['Cash',...rows.flatMap(r=>r.accountName?[r.accountName]:[])])].map(name=><option key={name} value={name}/>)}</datalist></label>
      {kind === 'expense' ? <>
        <fieldset><legend className="mb-2 text-sm font-extrabold">Paid with</legend><div className="grid grid-cols-2 gap-2">{([['cash','Cash'],['card','Credit card']] as const).map(([value,label])=><button key={value} type="button" aria-pressed={paidWith===value} onClick={()=>setPaidWith(value)} className={`${outline} ${paidWith===value?'ring-2 ring-[var(--uno-accent)]':''}`}>{label}</button>)}</div>{paidWith==='card'}</fieldset>
        {prefs.categoryList ? <div>
          <p className="mb-1.5 text-sm font-extrabold">Category</p><button type="button" aria-label={`Category: ${category}`} aria-expanded={categoryOpen} aria-controls="uno-category-list" className={`${input} flex items-center justify-between gap-2 font-bold`} onClick={()=>setCategoryOpen(!categoryOpen)}>{category}<Icon name="right" size={16}/></button>
          {categoryOpen&&<div id="uno-category-list" role="group" aria-label="Choose category" className="mt-2 divide-y divide-line rounded-xl border border-line bg-paper">{categories.map(item=><button key={item} type="button" aria-pressed={category===item} onClick={()=>{setCategory(item);setCategoryOpen(false)}} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-bold hover:brightness-110"><Icon name={categoryIcons[item].icon} size={16}/><span className="flex-1">{item}</span>{category===item&&<Icon name="check" size={16}/>}</button>)}</div>}
        </div> : <fieldset><legend className="mb-2 text-sm font-extrabold">Category</legend><div className="grid grid-cols-2 gap-2">{categories.map(item=><button key={item} type="button" aria-pressed={category===item} onClick={()=>setCategory(item)} className={`${outline} ${category===item?'ring-2 ring-[var(--uno-accent)]':''}`}><Icon name={categoryIcons[item].icon} size={16}/>{item}</button>)}</div></fieldset>}
        <label className="block text-sm font-extrabold">Where did you spend it?<input value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={100} placeholder="e.g. Lunch at the café" className={`${input} mt-1.5`} /></label>
      </> : <>
        <label className="block text-sm font-extrabold">Source / bank <span className="font-medium text-muted">(optional)</span><input value={bank} onChange={(e) => setBank(e.target.value)} maxLength={100} placeholder="e.g. BPI ATM" className={`${input} mt-1.5`} /></label>
        <label className="block text-sm font-extrabold">Notes <span className="font-medium text-muted">(optional)</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="What was the cash for?" className={`${input} mt-1.5 min-h-16 py-2`} /></label>
      </>}
      <DatePicker label="Date" value={day} change={setDay} max={currentDay} />
      {error && <p role="alert" className="text-sm font-bold text-coral-ink">{error}</p>}
      <button disabled={busy||scanning} className={`${primary} mt-1 w-full`}>{busy ? 'Saving…' : existing ? 'Save changes' : `Save ${kind}`}</button>
    </form>
  </Dialog>
}

function Auth({ close, done, continueLocally }: { close: () => void; done: (data: Loaded & { account: Account }) => void; continueLocally?: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [keep, setKeep] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try {
      await post({ action: mode, email, password, keep })
      const data = await load()
      if (!data.account) throw new Error('This browser could not keep your session. Allow cookies or open Uno in its own tab.')
      done({ ...data, account: data.account })
    } catch (cause) { setError(message(cause)); setBusy(false) }
  }
  const authInput = 'mt-1.5 h-12 w-full rounded-2xl border border-[#46554d] bg-[#19211d] px-3.5 text-sm text-[#f1f6f2] placeholder:text-[#aebeb4]'
  const title = mode === 'login' ? 'Welcome back' : 'Make Uno yours'
  const subtitle = mode === 'login' ? 'Log in to see your cash activity in one place.' : 'Create a personal account to save your cash activity online.'
  const fields = <>
    <div role="group" aria-label="Account mode" className="mb-5 grid grid-cols-2 gap-1 rounded-full border border-[#35463d] bg-[#19211d] p-1">
      {(['login', 'signup'] as const).map((option) => <button type="button" disabled={busy} key={option} aria-pressed={mode === option} onClick={() => { setMode(option); setError(''); setShow(false) }} className={`min-h-11 rounded-full text-sm font-extrabold ${option === mode ? 'bg-[#2d4737] text-[#c9f4d5]' : 'text-[#b9c7bf] hover:bg-[#243229]'}`}>{option === 'login' ? 'Log in' : 'Sign up'}</button>)}
    </div>
    <form method="post" onSubmit={submit} className="space-y-4" aria-busy={busy}>
      <label className="block text-sm font-extrabold">Email<input name="email" type="email" required autoComplete="username" autoCapitalize="none" className={authInput} placeholder="clemente@gmail.com" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <div>
        <label htmlFor="uno-password" className="block text-sm font-extrabold">Password</label>
        <div className="relative mt-1.5">
          <input id="uno-password" name="password" type={show ? 'text' : 'password'} required minLength={mode === 'signup' ? 12 : undefined} maxLength={128} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className={`${authInput} mt-0! pr-12`} placeholder={mode === 'signup' ? 'At least 12 characters' : 'Your password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" aria-label={show ? 'Hide password' : 'Show password'} aria-controls="uno-password" onClick={() => setShow(!show)} className="absolute inset-y-0 right-1 grid w-11 place-items-center rounded-lg text-[#b9c7bf]"><Icon name="eye" size={18} /></button>
        </div>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-extrabold">
        Stay signed in <span className="relative inline-flex min-h-11 items-center"><input type="checkbox" role="switch" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="peer sr-only" />
        <span className="h-6 w-11 rounded-full bg-[#54635a] peer-checked:bg-[#69a77f] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4" /><span className="absolute left-0.5 size-5 rounded-full bg-white motion-safe:transition-transform peer-checked:translate-x-5" /></span>
      </label>
      {error && <p role="alert" className="text-sm font-bold text-[#ffad9b]">{error}</p>}
      <button type="submit" disabled={busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#afe2bd] px-4 text-sm font-extrabold text-[#112519] hover:bg-[#c9f2d3] disabled:cursor-wait">{busy ? 'Please wait…' : mode === 'signup' ? 'Create personal account' : 'Log in'}<Icon name="arrow" size={17} /></button>
    </form>
  </>
  if (continueLocally) return <main aria-labelledby="uno-login-title" className="grid min-h-dvh place-items-center bg-[#0d1210] px-4 py-6 text-[#f1f6f2] [color-scheme:dark] sm:px-6 sm:py-10 [&_button:focus-visible]:outline-[#afe2bd] [&_input:focus-visible]:outline-[#afe2bd]">
    <div data-uno-stagger className="w-full max-w-[460px]">
      <header className="mb-4 flex items-center justify-between gap-3 px-1"><Logo /><span className="rounded-full border border-[#35463d] px-3 py-1.5 text-xs font-bold text-[#b9c7bf]">Cash tracker</span></header>
      <div className="overflow-hidden rounded-[26px] border border-[#35463d] bg-[#151d18] shadow-[0_18px_55px_#0004]">
        <div className="relative isolate overflow-hidden border-b border-[#35463d] bg-[#1d3225] px-5 py-6 sm:px-7 sm:py-7">
          <div aria-hidden="true" className="pointer-events-none absolute top-1/2 right-[-48px] -z-10 grid size-44 -translate-y-1/2 place-items-center rounded-full border border-[#4b6f55] text-[#557c60]"><span className="grid size-32 place-items-center rounded-full border border-[#4b6f55]"><Icon name="wallet" size={48} /></span></div>
          <h1 id="uno-login-title" className="text-[clamp(28px,7vw,38px)] leading-tight font-extrabold tracking-[-.045em]"><MotionValue>{title}</MotionValue></h1>
          <p className="mt-1 max-w-[26ch] text-sm leading-relaxed text-[#d5e5d9]">{subtitle}</p>
        </div>
        <div className="p-4 sm:p-6">
          {fields}
          <div className="mt-5 border-t border-[#35463d] pt-4 text-center">
            <button type="button" disabled={busy} onClick={continueLocally} className="min-h-11 w-full rounded-full border border-[#46554d] px-3.5 text-sm font-extrabold text-[#cfebd7] hover:bg-[#213329]">Continue locally</button>
          </div>
        </div>
      </div>
    </div>
  </main>
  return <Dialog cover={<Logo />} title={title} subtitle={subtitle} close={() => { if (!busy) close() }}>
    {fields}
    <p className="mt-5 flex items-center justify-center gap-2 text-center text-sm text-[#b9c7bf]"><Icon name="lock" size={15} /> Your transactions stay with your account.</p>
  </Dialog>
}

function Range({ currentDay, range, choose, close }: { currentDay: string; range: [string, string]; choose: (range: [string, string]) => void; close: () => void }) {
  const [from, setFrom] = useState(range[0])
  const [to, setTo] = useState(range[1])
  return <Dialog title="Date range" subtitle="Pick the dates to show in History." close={close}>
    <div className="space-y-4">
      <DatePicker label="From" value={from} change={setFrom} max={to || currentDay} />
      <DatePicker label="To" value={to} change={setTo} max={currentDay} min={from || undefined} />
      <div className="grid grid-cols-2 gap-2"><button className={outline} onClick={() => choose(['', ''])}>Clear dates</button><button className={primary} onClick={() => choose([from, to])}>Apply dates</button></div>
    </div>
  </Dialog>
}

function ConfirmDelete({ entry, close, remove }: { entry: Entry; close: () => void; remove: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <Dialog title="Delete this?" subtitle={`${titleOf(entry)} · ${money(entry.cents)}. This can’t be undone.`} close={() => { if (!busy) close() }}>
    {error && <p role="alert" className="mb-4 text-sm text-coral-ink">{error}</p>}
    <div className="grid grid-cols-2 gap-2"><button className={outline} disabled={busy} onClick={close}>Cancel</button>
      <button className="min-h-12 rounded-xl bg-[#963b32] px-4 text-sm font-extrabold text-white hover:bg-[#773027]" disabled={busy} onClick={async () => {
        setBusy(true); setError('')
        try { await remove() } catch (cause) { setError(message(cause)); setBusy(false) }
      }}>{busy ? 'Deleting…' : 'Delete'}</button></div>
  </Dialog>
}

function Categories({ rows, spent }: { rows: Entry[]; spent: number }) {
  const distribution = categories.map((category) => ({ category, cents: rows.reduce((sum, row) => row.kind === 'expense' && !isCard(row) && row.category === category ? sum + row.cents : sum, 0) })).sort((a, b) => b.cents - a.cents)
  return <div className={`${surface} p-5 sm:p-6`}>
    <h2 className="text-xl font-extrabold tracking-tight">Spending by category</h2>
    <p className="mt-1 text-sm text-muted">{spent ? 'See where your cash goes in this period.' : 'No spending recorded in this period.'}</p>
    <ul className="mt-5 space-y-5">{distribution.map(({ category, cents }) => {
      const percentage = spent ? Math.round(cents * 100 / spent) : 0
      return <li key={category} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3">
        <span className={`grid size-10 place-items-center rounded-xl ${categoryIcons[category].tone}`}><Icon name={categoryIcons[category].icon} size={18} /></span>
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-sm font-extrabold"><span>{category}</span><span>{money(cents)} <span className="ml-1 font-semibold text-muted">· {percentage}%</span></span></div>
          <div className="h-2 overflow-hidden rounded-full bg-[#eeedf5]"><div className="h-full origin-left rounded-full bg-[#7770c7] motion-safe:animate-uno-meter motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-uno-out" style={{ width: `${percentage}%` }} /></div>
        </div>
      </li>
    })}</ul>
  </div>
}

export default function Uno({ initialDay }: { initialDay: string }) {
  const [day, setDay] = useState(initialDay)
  const [entered, setEntered] = useState(false)
  const [view, setView] = useState<Screen>('Home')
  const [period, setPeriod] = useState<Period>('This Month')
  const [analyticsRange, setAnalyticsRange] = useState<{ kind: StatementKind; pick: string }>({ kind: 'Month', pick: '' })
  const [cloudAccount, setCloudAccount] = useState<Account | null>(null)
  const [accountReady, setAccountReady] = useState(false)
  const [cloudEntries, setCloudEntries] = useState<Entry[]>([])
  const [sampleEntries, setSampleEntries] = useState(() => samples(initialDay))
  const [local, setLocal] = useState(defaultWorkspaces)
  const localRef = useRef(defaultWorkspaces)
  const [cloudInbox, setCloudInbox] = useState(defaultInbox)
  const [time, setTime] = useState('')
  const [filter, setFilter] = useState<typeof historyTypes[number]>('All')
  const [historyQuery, setHistoryQuery] = useState('')
  const [historyPanel, setHistoryPanel] = useState<'search' | 'filters' | null>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const searchToggle = useRef<HTMLButtonElement>(null)
  const filterToggle = useRef<HTMLButtonElement>(null)
  const [range, setRange] = useState<[string, string]>(['', ''])
  const [modal, setModal] = useState<Modal | null>(null)
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const [cloudPrefs, setCloudPrefs] = useState(defaults)
  const cloudPrefsRef = useRef(defaults)
  const [samplePrefs, setSamplePrefs] = useState(defaults)
  const [settings,setSettings] = useState<SettingsPage|null>(null)
  const [systemDark,setSystemDark] = useState(false)
  const [saveStatus,setSaveStatus] = useState('')
  const saveQueue=useRef(Promise.resolve())
  const cloudInboxRef=useRef(defaultInbox)
  const saveRevision=useRef(0)
  const settingsOrigin=useRef<HTMLElement|null>(null)
  const feedbackTimer = useRef<number | undefined>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  const auxOrigin = useRef<Screen>('Home')
  const profile = local.profiles.find(item => item.id === local.selected)
  const account = !profile && local.selected !== 'sample' ? cloudAccount : null
  const workspace = profile?.id ?? (account ? 'cloud' : 'sample')
  const sample = workspace === 'sample'
  const entries = profile?.entries ?? (account ? cloudEntries : sampleEntries)
  const prefs = profile?.prefs ?? (account ? cloudPrefs : samplePrefs)
  const inbox = profile?.inbox ?? (account ? cloudInbox : local.sampleInbox)
  const notices = inboxItems(inbox, entries, prefs, day, time, sample)

  useEffect(() => {
    let active = true
    const refreshDay = () => { setDay(today()); setTime(reminderClock.format(new Date())) }
    refreshDay()
    const timer = window.setInterval(refreshDay, 30_000)
    const freshDay = today()
    if (freshDay !== initialDay) setSampleEntries(samples(freshDay))
    try {
      const data = readWorkspaces(window.localStorage.getItem(storageKey))
      localRef.current = data; setLocal(data)
      if (window.localStorage.getItem(enteredKey) === '1') setEntered(true)
      // Ibalik ang huling page na binuksan bago nag-refresh.
      const saved = JSON.parse(window.sessionStorage.getItem(screenKey) || 'null')
      if (saved?.view) { setView(saved.view); setSettings(saved.settings ?? null) }
    } catch { notify('Couldn’t read local profiles from this browser.') }
    const scheme=window.matchMedia('(prefers-color-scheme: dark)')
    const updateScheme=()=>setSystemDark(scheme.matches)
    updateScheme(); scheme.addEventListener('change',updateScheme)
    load().then((data) => {
      if (active && !data.account && localRef.current.selected === 'cloud') setEntered(false)
      if (active && data.account) {
        remember(true); setEntered(true); setCloudAccount(data.account); setCloudEntries(data.entries); hydratePrefs(data.preferences); hydrateInbox(data.inbox) }
    }).catch(() => { if (active) { if (localRef.current.selected === 'cloud') setEntered(false); notify('Could not check your online account.') } })
      .finally(() => { if (active) setAccountReady(true) })
    return () => { active = false; scheme.removeEventListener('change',updateScheme); window.clearInterval(timer); window.clearTimeout(feedbackTimer.current) }
  }, [initialDay])
  // Live sync: bawat 5 segundo habang nakabukas ang app, at pagbalik mo sa tab.
  useEffect(() => {
    if (!cloudAccount) return
    let active = true, running = false
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
    async function sync() {
      if (running || pending || document.visibilityState !== 'visible') return
      running = true
      const before = writes
      try {
        const data = await load()
        if (!active || pending || writes !== before || !data.account) return
        setCloudEntries(current => same(current, data.entries) ? current : data.entries)
        const nextPrefs = normalizePreferences(data.preferences)
        if (!same(cloudPrefsRef.current, nextPrefs)) hydratePrefs(nextPrefs)
        if (data.inbox && !same(cloudInboxRef.current, data.inbox)) hydrateInbox(data.inbox)
      } catch { /* susubukan ulit sa susunod */ }
      finally { running = false }
    }
    const timer = window.setInterval(sync, 5000)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', sync); document.removeEventListener('visibilitychange', sync) }
  }, [cloudAccount?.email])
  useEffect(() => {
    if (!accountReady) return
    try { window.sessionStorage.setItem(screenKey, JSON.stringify({ view, settings })) } catch {}
  }, [view, settings, accountReady])
  useEffect(() => {
    if (historyPanel === 'search') searchField.current?.focus()
  }, [historyPanel])
  function hydratePrefs(value?: Preferences) {
    const next=normalizePreferences(value)
    cloudPrefsRef.current=next;setCloudPrefs(next);setSaveStatus('')
  }
  function hydrateInbox(value: Inbox = defaultInbox) {
    cloudInboxRef.current=value;setCloudInbox(value)
  }
  function storeLocal(next: LocalWorkspaces) {
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)) }
    catch { throw Error('This browser couldn’t save the change. Check available browser storage.') }
    localRef.current = next
    setLocal(next)
  }
  function patchLocal(id: string, patch: (item: LocalProfile) => Partial<LocalProfile>) {
    const current = localRef.current
    storeLocal({ ...current, profiles: current.profiles.map(item => item.id === id ? { ...item, ...patch(item) } : item) })
  }
  function chooseWorkspace(id: string) {
    try {
      storeLocal({ ...localRef.current, selected: id })
      clearHistory(); setPeriod('This Month'); setSaveStatus('')
    } catch (error) { notify(message(error)) }
  }
  function continueLocally() {
    const saved = localRef.current
    if (!saved.profiles.some(item => item.id === saved.selected)) chooseWorkspace(saved.profiles[0].id)
    setEntered(true); remember(true)
    go('Home')
    window.requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  function signedIn(data: Loaded & { account: Account }) {
    setCloudAccount(data.account); hydratePrefs(data.preferences); hydrateInbox(data.inbox); setCloudEntries(data.entries)
    const next = { ...localRef.current, selected: 'cloud' }
    try { storeLocal(next) } catch { localRef.current = next; setLocal(next) }
    setEntered(true); remember(true); clearHistory(); go('Home'); close(); notify('You’re signed in.')
    window.requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  function createProfile(name: string) {
    try {
      const current = localRef.current
      if (current.profiles.length >= profileLimit) return
      const next = newProfile(crypto.randomUUID(), name)
      storeLocal({ ...current, selected: next.id, profiles: [...current.profiles, next] })
      clearHistory(); setPeriod('This Month'); setSaveStatus(''); notify('Local profile created.')
    } catch (error) { notify(message(error)) }
  }
  function updateInbox(patch: Partial<Inbox>) {
    try {
      if (profile) patchLocal(profile.id, item => ({ inbox: { ...item.inbox, ...patch } }))
      else if (account) {
        const next = { ...cloudInboxRef.current, ...patch }
        hydrateInbox(next)
        saveQueue.current = saveQueue.current.then(async () => {
          try { await post({ action: 'inbox', inbox: next }) }
          catch { notify('Couldn’t save your notification settings. Try again.') }
        })
      }
      else storeLocal({ ...localRef.current, sampleInbox: { ...localRef.current.sampleInbox, ...patch } })
    } catch (error) { notify(message(error)) }
  }
  function updateEntries(change: (items: Entry[]) => Entry[]) {
    if (profile) patchLocal(profile.id, item => ({ entries: change(item.entries) }))
    else if (account) setCloudEntries(change)
    else setSampleEntries(change)
  }
  function vibrate() { if(prefs.haptics&&!prefs.reduceMotion&&typeof navigator.vibrate==='function')navigator.vibrate(12) }
  function updatePrefs(patch: Partial<Preferences>) {
    vibrate()
    if (profile) {
      try {
        patchLocal(profile.id, item => ({ prefs: normalizePreferences({ ...item.prefs, ...patch }) }))
        setSaveStatus('Saved in this browser')
      } catch (error) { setSaveStatus(message(error)) }
      return
    }
    if (!account) { setSamplePrefs(current => normalizePreferences({ ...current, ...patch })); setSaveStatus('Sample session only'); return }
    const next=normalizePreferences({...cloudPrefsRef.current,...patch})
    cloudPrefsRef.current=next;setCloudPrefs(next)
    const rev=++saveRevision.current
    setSaveStatus('Saving…')
    saveQueue.current=saveQueue.current.then(async()=>{
      try{
        await post({action:'preferences',preferences:next})
        if(rev===saveRevision.current)setSaveStatus('Saved to your account')
      }catch{if(rev===saveRevision.current){setSaveStatus('Couldn’t save. Make another change to retry.');notify('Couldn’t save your preferences. Try again.')}}
    })
  }
  async function importRows(rows:EntryData[]) {
    let added:Entry[]=[]
    if(account){
      const groups=new Map<string,EntryData[]>()
      for(const row of rows) {
        const key=entryKey(row)
        const group=groups.get(key)
        if(group)group.push(row)
        else groups.set(key,[row])
      }
      const batches:EntryData[][]=[]
      let chunk:EntryData[]=[]
      for(const group of groups.values()){
        if(group.length>100)throw Error('The backup contains more than 100 identical entries. Review the source file before importing.')
        if(chunk.length+group.length>100){batches.push(chunk);chunk=[]}
        chunk.push(...group)
      }
      if(chunk.length)batches.push(chunk)
      for(const batch of batches){
        try {
          const result=await post<{entries:Entry[];partial?:boolean}>({action:'import',entries:batch})
          added=[...added,...result.entries]
          setCloudEntries(items=>order([...result.entries,...items]))
          if(result.partial) return `${added.length} added before import stopped. Retry the same file to continue safely.`
        }catch(error){
          if(added.length)return `${added.length} added before import stopped. Retry the same file to continue safely.`
          throw error
        }
      }
    }else{
      const counts=new Map<string,number>()
      for(const row of entries)counts.set(entryKey(row),(counts.get(entryKey(row))??0)+1)
      for(const row of rows){
        const key=entryKey(row),count=counts.get(key)??0
        if(count){counts.set(key,count-1);continue}
        added.push({...row,id:crypto.randomUUID()})
      }
      updateEntries(items=>order([...added,...items]))
    }
    return `${added.length} added · ${rows.length-added.length} matching transactions skipped.${sample?' Sample session only.':''}`
  }
  const balance = totals(entries)
  const subset = entries.filter((entry) => entry.day >= periodStart(period, day) && entry.day <= day)
  const summary = totals(subset)
  const rangeOptions = statementOptions(analyticsRange.kind, day, entries)
  const rangePick = rangeOptions.some(option => option.value === analyticsRange.pick) ? analyticsRange.pick : rangeOptions[0].value
  const rangeInfo = statementPeriod(analyticsRange.kind, rangePick)
  const rangeEnd = rangeInfo.end < day ? rangeInfo.end : day
  const rangeRows = entries.filter(row => row.day >= rangeInfo.start && row.day <= rangeEnd)
  const rangeSummary = totals(rangeRows)
  const rangeCardCount = rangeRows.filter(isCard).length
  const rangeName = rangePick === rangeOptions[0].value ? `this ${analyticsRange.kind.toLowerCase()}` : rangeInfo.label
  const searchTerms = historyQuery.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const history = entries.filter((entry) => (filter === 'All' || (filter === 'Withdrawals' ? entry.kind === 'withdrawal' : filter === 'Credit card' ? isCard(entry) : filter === 'Expenses' ? entry.kind === 'expense' && !isCard(entry) : false)) && (!range[0] || entry.day >= range[0]) && (!range[1] || entry.day <= range[1]) && searchTerms.every(term => [titleOf(entry), labelOf(entry), entry.notes, entry.accountName, entry.currency, entry.day].join(' ').toLowerCase().includes(term)))
  const historyDate = range.some(Boolean) ? `${range[0] ? humanDay(range[0], { dateStyle: 'medium' }) : 'Any time'} – ${range[1] ? humanDay(range[1], { dateStyle: 'medium' }) : 'Today'}` : ''
  function clearHistory() { setFilter('All'); setRange(['', '']); setHistoryQuery(''); setHistoryPanel(null) }
  const close = () => setModal(null)
  const add = (initialKind?:EntryData['kind'],scan?:boolean) => { setDay(today()); vibrate(); setModal({ kind: 'editor',initialKind,scan }) }
  const details = (entry: Entry) => setModal({ kind: 'details', entry })
  const go = (screen: Screen) => {
    setSettings(null); vibrate()
    if (screen === view) { window.scrollTo({ top: 0 }); return }
    setHistoryPanel(null)
    setView(screen)
    window.scrollTo({ top: 0 })
    window.requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }
  function openAux(screen: 'Profile' | 'Notifications') {
    if (view !== 'Profile' && view !== 'Notifications') auxOrigin.current = view
    go(screen)
  }
  function exitAux() {
    go(auxOrigin.current)
    const id = view === 'Profile' ? 'uno-profiles' : 'uno-notifications'
    window.requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }))
  }
  function openSettings(page:SettingsPage='Settings') {
    if(!settings&&document.activeElement instanceof HTMLElement)settingsOrigin.current=document.activeElement
    vibrate();setSettings(page)
  }
  function exitSettings() {
    setSettings(null);window.scrollTo(0,0)
    window.requestAnimationFrame(()=>{const el=settingsOrigin.current;if(el?.isConnected)el.focus();else heading.current?.focus()})
  }
  function notify(text: string) {
    setFeedback(text)
    window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => setFeedback(''), 4200)
  }
  async function save(data: EntryData, id?: Entry['id']) {
    const entry: Entry = account ? (await post<{ entry: Entry }>({ action: 'save', ...data, id })).entry : { ...data, id: id ?? crypto.randomUUID() }
    updateEntries((items) => order(id != null ? items.map((item) => item.id === id ? entry : item) : [entry, ...items]))
    close(); vibrate(); notify(sample ? 'Updated in this sample session.' : 'Transaction saved.')
    if (id == null) cheerUno()
  }
  async function remove(id: Entry['id']) {
    if (account) await post({ action: 'delete', id })
    updateEntries((items) => items.filter((item) => item.id !== id))
    close(); notify('Transaction deleted.')
  }
  async function logout() {
    setBusy(true)
    try {
      await saveQueue.current; await post({ action: 'logout' }); setCloudAccount(null); setCloudEntries([]); hydrateInbox(); hydratePrefs()
      remember(false); setEntered(false); go('Home')
      clearHistory(); notify('You’re signed out.')
    }
    catch (cause) { notify(message(cause)) } finally { setBusy(false) }
  }
  const summaryCards = <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
    <Flow cashIn amount={summary.withdrawal} decimals={prefs.decimals} count={subset.filter((row) => row.kind === 'withdrawal').length} open={() => setModal({ kind: 'flow', flow: 'withdrawal' })} />
    <Flow amount={summary.expense} decimals={prefs.decimals} count={subset.filter((row) => row.kind === 'expense' && !isCard(row)).length} open={() => setModal({ kind: 'flow', flow: 'expense' })} />
  </div>
  const rangeCards = <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
    <Flow cashIn amount={rangeSummary.withdrawal} decimals={prefs.decimals} count={rangeRows.filter((row) => row.kind === 'withdrawal').length} open={() => setModal({ kind: 'flow', flow: 'withdrawal', scope: 'range' })} />
    <Flow amount={rangeSummary.expense} decimals={prefs.decimals} count={rangeRows.filter((row) => row.kind === 'expense' && !isCard(row)).length} open={() => setModal({ kind: 'flow', flow: 'expense', scope: 'range' })} />
  </div>
  const subtitle = {
    Home: 'A little clarity for your everyday cash.',
    History: 'All your cash activity, in one place.',
    Analytics: 'Get to know your cash habits.',
    Profile: 'Manage your local profiles and optional account.',
    Notifications: 'Activity and reminders for this tracker.',
    Budgets: 'Give each category a spending limit.',
    Accounts: 'See balances and net worth together.',
  }
  const title = { Home: (profile?.preferred || (account && prefs.preferredName)) ? `Hello, ${profile?.preferred || prefs.preferredName}!` : 'Cash overview', History: 'Transaction history', Analytics: 'Cash analytics', Profile: 'Profiles & Sync', Notifications: 'Notifications', Budgets:'Budgets', Accounts:'Accounts' }
  const auxiliary = view === 'Profile' || view === 'Notifications'
  const theme=prefs.theme==='System' ? systemDark?'dark':'light' : prefs.theme.toLowerCase()
  const contrast=[1,3,5].map(i=>parseInt(prefs.color.slice(i,i+2),16)/255).map(s=>s<=.04045?s/12.92:((s+.055)/1.055)**2.4)
  const accentText=contrast[0]*.2126+contrast[1]*.7152+contrast[2]*.0722>.179?'#000':'#fff'
  const moves=upcoming(prefs,day)
  const shortcutsActions: Record<keyof typeof shortcuts,()=>void>={expense:()=>add('expense'),withdrawal:()=>add('withdrawal'),receipt:()=>add('expense',true),budgets:()=>go('Budgets'),accounts:()=>go('Accounts')}
  const shortcutIcons:Record<keyof typeof shortcuts,IconName>={expense:'upRight',withdrawal:'downLeft',receipt:'scan',budgets:'analytics',accounts:'wallet'}
  const enabledShortcuts = prefs.shortcuts.filter(({ enabled }) => enabled)
  const currentStreak = view === 'Home' && prefs.homeStreak ? streaks(entries, day).current : null
  const homeParts:Record<Exclude<Preferences['sections'][number]['key'], 'budgets'>,ReactNode>={
    summary:<SpendingSnapshot key={workspace} rows={entries} day={day} prefs={prefs}/>,
    recent:<><Heading title="Recent transactions" description="Your latest cash activity."><button className={`${outline} whitespace-nowrap`} onClick={() => { clearHistory(); go('History') }}>View all <Icon name="arrow" size={17} /></button></Heading><Entries swipe={entry => setModal({ kind: 'delete', entry })} rows={entries.slice(0,4)} currentDay={day} select={details} empty="Nothing logged yet. Start with a withdrawal or expense." add={()=>add()} /></>,
    upcoming:<div className={`${surface} p-5`}><Heading title="Upcoming" description={`Payments due: ${prefs.window}`}><button className={outline} onClick={()=>openSettings('Wallet details')}>Manage payments</button></Heading>{moves.length?<ul className="divide-y divide-line">{moves.map((move,i)=><li key={i} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><b>{move.name}</b><span>{humanDay(move.day)} · {money(move.cents,prefs.decimals)}</span></li>)}</ul>:<p className="text-sm text-muted">No payments due in this window.</p>}</div>,
    goals:<div className={`${surface} p-5`}><Heading title="Personal goals" description={prefs.goalName||'Feature one savings goal on Home.'}><button className={outline} onClick={()=>openSettings('Wallet details')}>Edit goal</button></Heading>{prefs.goalTarget>0&&<><p className="text-sm font-bold">{money(prefs.goalSaved,prefs.decimals)} of {money(prefs.goalTarget,prefs.decimals)}</p><progress className="mt-2 h-2 w-full accent-[var(--uno-accent)]" aria-label="Savings progress" max={prefs.goalTarget} value={Math.min(prefs.goalSaved,prefs.goalTarget)}/></>}{prefs.showGoalsBalance&&<p className="mt-2 text-sm text-muted">Cash on hand: {money(balance.withdrawal-balance.expense,prefs.decimals)}</p>}</div>,
    debts:<div className={`${surface} p-5`}><Heading title="Debts and receivables" description="Snapshot of what you owe and are owed."><button className={outline} onClick={()=>openSettings('Wallet details')}>Edit balances</button></Heading><div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold"><span>You owe: {money(prefs.debt,prefs.decimals)}</span><span>You’re owed: {money(prefs.receivable,prefs.decimals)}</span></div></div>,
  }
  return <MotionConfig reducedMotion={prefs.reduceMotion ? 'always' : 'user'} transition={{ duration: .2 }}><LayoutGroup><div data-uno-theme={theme} data-uno-reduced={prefs.reduceMotion} style={{'--uno-accent':prefs.color,'--uno-accent-text':accentText,'--uno-action':prefs.color,'--uno-on-action':accentText} as CSSProperties} className="min-h-dvh bg-paper text-ink">
    {!accountReady && !cloudAccount ? <Splash /> : !entered && !cloudAccount ? <Auth key="landing" close={close} done={signedIn} continueLocally={continueLocally} /> : settings ? <Settings prefs={prefs} set={updatePrefs} day={day} entries={entries} sample={sample} localProfile={!!profile} page={settings} change={setSettings} exit={exitSettings} onImport={importRows} brand={<Logo/>} saveStatus={saveStatus}/> : <>
    {auxiliary ? <header className="sticky top-0 z-20 bg-paper">
      <div className="mx-auto grid min-h-[69px] max-w-[540px] grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-1 px-4 sm:px-6">
        <button type="button" aria-label="Go back" onClick={exitAux} className={`${toolbarIcon} border border-line bg-[var(--uno-panel,white)]`}><Icon name="left" /></button>
        <h1 ref={heading} tabIndex={-1} className="text-center text-lg font-extrabold tracking-tight focus-visible:outline-none sm:text-xl">{title[view]}</h1>
      </div>
    </header> : <header className="sticky top-0 z-20 border-b border-line bg-paper">
      <div className="relative mx-auto flex h-[69px] max-w-[1088px] items-center justify-between gap-2 px-4 sm:px-7">
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <button type="button" className="inline-flex min-h-11 items-center rounded-xl" aria-label="Uno home" onClick={() => go('Home')}><Logo compact={currentStreak !== null} /></button>
          {currentStreak !== null && <button type="button" aria-label={`Logging streak: ${currentStreak} ${currentStreak === 1 ? 'day' : 'days'}`} aria-haspopup="dialog" onClick={() => setModal({ kind: 'streak' })} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-line bg-[var(--uno-panel,white)] px-2.5 text-sm font-extrabold tabular-nums hover:bg-paper">
            <span key={currentStreak} className="motion-safe:animate-uno-accent"><StreakFlame days={currentStreak} size={19} /></span><MotionValue>{currentStreak}</MotionValue>
          </button>}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          {sample && <span title="Sample data is not saved" className="hidden items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1.5 text-xs font-extrabold text-muted sm:inline-flex"><span className="size-1.5 rounded-full bg-[var(--uno-accent)]" /> Sample data</span>}
          {view === 'History' ? <div role="group" aria-label="History toolbar" className="flex items-center gap-2">
            <button type="button" ref={searchToggle} aria-label="Search transactions" title="Search transactions" aria-expanded={historyPanel === 'search'} aria-controls="history-search" className={`${toolbarIcon} border border-line bg-[var(--uno-panel,white)]`} onClick={() => setHistoryPanel(historyPanel === 'search' ? null : 'search')}><Icon name="search" />{historyQuery.trim() && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-current" />}</button>
            <div className="flex items-center rounded-full border border-line bg-[var(--uno-panel,white)]">
              <button type="button" aria-label="Date range" title="Date range" className={toolbarIcon} onClick={() => { setDay(today()); setModal({ kind: 'range' }) }}><Icon name="cal" />{historyDate && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-current" />}</button>
              <button type="button" ref={filterToggle} aria-label="Transaction filters" title="Transaction filters" aria-expanded={historyPanel === 'filters'} aria-controls="history-filters" className={toolbarIcon} onClick={() => setHistoryPanel(historyPanel === 'filters' ? null : 'filters')}><Icon name="filters" />{filter !== 'All' && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-current" />}</button>
            </div>
          </div> : <div role="group" aria-label="Workspace toolbar" className="flex items-center gap-0.5 rounded-full border border-line bg-[var(--uno-panel,white)] px-0.5">
            <button type="button" id="uno-notifications" aria-label="Notifications" title="Notifications" className={toolbarIcon} onClick={()=>openAux('Notifications')}><Icon name="bell" size={21} />{notices.length > 0 && <span aria-hidden="true" className="absolute top-2 right-2 size-1.5 rounded-full bg-current" />}</button>
            <button type="button" id="uno-profiles" aria-label="Profiles" title="Profiles" className={toolbarIcon} onClick={()=>openAux('Profile')}><Icon name="profiles" size={21} /></button>
            <button type="button" aria-label="Settings" title="Settings" className={toolbarIcon} onClick={()=>openSettings()}><Icon name="settings" size={21}/></button>
          </div>}
        </div>
        {view === 'History' && <div id="history-filters" data-uno-reveal hidden={historyPanel !== 'filters'} className="absolute top-full right-4 w-60 max-w-[calc(100%-2rem)] rounded-[24px] border border-line bg-[var(--uno-panel,white)] p-2 shadow-xl sm:right-7" onKeyDown={e=>{if(e.key==='Escape'){setHistoryPanel(null);filterToggle.current?.focus()}}}>
          <p className="px-3 pt-2 pb-1 text-sm font-bold text-muted">Transaction type</p>
          {historyTypes.map(item => <button type="button" key={item} aria-pressed={item === filter} onClick={() => { setFilter(item); setHistoryPanel(null); filterToggle.current?.focus() }} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm font-extrabold hover:bg-paper aria-pressed:bg-paper">{item}{item === filter && <Icon name="check" size={17} />}</button>)}
        </div>}
        {view === 'History' && <div id="history-search" data-uno-reveal hidden={historyPanel !== 'search'} className="absolute top-full right-4 left-4 ml-auto max-w-md rounded-[22px] border border-line bg-[var(--uno-panel,white)] p-2 shadow-xl sm:right-7" onKeyDown={e=>{if(e.key==='Escape'){setHistoryPanel(null);searchToggle.current?.focus()}}}>
          <div className="flex items-center gap-2 px-2"><Icon name="search" size={18} /><input ref={searchField} aria-label="Search history" placeholder="Search transactions" type="search" value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} className="h-11 min-w-0 flex-1 rounded-xl bg-paper px-3 text-sm placeholder:text-muted" /><button type="button" aria-label="Close search" onClick={()=>{setHistoryPanel(null);searchToggle.current?.focus()}} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-paper"><Icon name="close" size={17}/></button></div>
        </div>}
      </div>
    </header>}
    <main key={view} data-uno-stagger className={auxiliary ? 'mx-auto max-w-[540px] px-4 pt-6 pb-12 sm:px-6' : `mx-auto ${prefs.landscape?'max-w-[1088px]':'max-w-[740px]'} px-4 pt-6 pb-32 sm:px-7 sm:pt-8`}>
      {!auxiliary && <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1.5 text-xs font-extrabold tracking-[.17em] text-violet-ink uppercase">Cash tracker</p>
          <h1 ref={heading} tabIndex={-1} className="text-[clamp(31px,6.5vw,47px)] font-extrabold leading-[1.08] tracking-[-.065em] [overflow-wrap:anywhere] focus-visible:outline-none">{title[view]}</h1>
          <p className="mt-2 text-sm font-semibold text-muted sm:text-[15px]">{subtitle[view]}</p>
        </div>
        {view === 'Home' && <div className="hidden min-h-10 items-center gap-2 rounded-full border border-line bg-[var(--uno-panel,white)] px-3.5 text-sm font-bold whitespace-nowrap text-muted sm:flex"><Icon name="cal" size={17} /> {humanDay(day, { weekday: 'short', month: 'long', day: 'numeric' })}</div>}
      </div>}
      {view === 'Home' && <>
        {sample && <p className="mb-3 text-sm font-bold text-muted sm:hidden">Sample data · transactions aren’t saved</p>}
        {profile && <p className="mb-3 break-words text-sm font-bold text-muted">{profile.name} · Local profile</p>}
        {(tip => <UnoTip message={tip.message} mood={tip.mood} />)(unoTip(entries, day, profile?.preferred || prefs.preferredName, prefs.decimals))}
        <Balance amount={balance.withdrawal - balance.expense} decimals={prefs.decimals}/>
        <CardSpending rows={entries} day={day} decimals={prefs.decimals} view={() => setModal({ kind: 'flow', flow: 'card', scope: 'month' })} />
        {prefs.sections.map(({key, enabled})=>enabled && key !== 'budgets' && <div className="mt-5 sm:mt-6" key={key}>{homeParts[key]}</div>)}
      </>}
      {view === 'History' && <>
        <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-x-3">
          <p aria-live="polite" className="min-w-0 break-words text-sm font-bold text-muted">{history.length} {history.length === 1 ? 'transaction' : 'transactions'}{filter !== 'All' && ` · ${filter}`}{historyDate && ` · ${historyDate}`}{historyQuery.trim() && ` · “${historyQuery.trim()}”`}</p>
          {(filter !== 'All' || historyDate || historyQuery.trim()) && <button type="button" className="min-h-11 rounded-full px-3 text-sm font-extrabold text-mint-ink hover:bg-[var(--uno-panel,white)]" onClick={()=>{clearHistory();filterToggle.current?.focus()}}>Clear filters</button>}
        </div>
        {history.length ? <HistoryDays rows={history} day={day} decimals={prefs.decimals} select={details} swipe={entry => setModal({ kind: 'delete', entry })} /> : <Entries rows={[]} currentDay={day} select={details} empty={entries.length ? 'No transactions match these filters.' : 'Nothing logged yet.'} add={entries.length ? undefined : ()=>add()} />}
      </>}
      {view === 'Analytics' && <>
        <div className="space-y-4"><RangePicker kind={analyticsRange.kind} value={rangePick} options={rangeOptions} setKind={kind => setAnalyticsRange({ kind, pick: '' })} setValue={pick => setAnalyticsRange({ ...analyticsRange, pick })} />
          {rangeCards}
          {entries.some(isCard) && <section aria-label="Credit card spending" className={`${surface} p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="text-sm font-extrabold uppercase tracking-[.115em] text-muted">Credit card spending</h2>
                <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums"><Money cents={rangeSummary.card} decimals={prefs.decimals} /></p>
                <p className="text-sm text-muted">{rangeName.charAt(0).toUpperCase() + rangeName.slice(1)} · {rangeCardCount} {rangeCardCount === 1 ? 'time' : 'times'} · not deducted from cash</p></div>
              {rangeCardCount > 0 && <button type="button" className={outline} onClick={() => setModal({ kind: 'flow', flow: 'card', scope: 'range' })}>View</button>}
            </div>
          </section>}
          <MonthlyReport rows={entries} day={day}/><Categories rows={rangeRows} spent={rangeSummary.expense} /><StreakCard entries={entries} day={day} goal={prefs.streakGoal}/></div>
      </>}
      {view === 'Budgets' && <Budgets entries={entries} day={day} prefs={prefs} edit={budgets=>updatePrefs({budgets})}/>}
      {view === 'Accounts' && <Accounts entries={entries} day={day} prefs={prefs} edit={()=>openSettings('Wallet details')}/>}
      {view === 'Profile' && <Profiles accountName={cloudPrefs.preferredName} updateAccountName={preferredName => updatePrefs({ preferredName })} profiles={local.profiles} activeId={workspace} email={cloudAccount?.email} accountReady={accountReady} busy={busy} select={chooseWorkspace} create={createProfile} update={(id, patch) => {
        try { patchLocal(id, () => patch); notify('Profile saved.') } catch (error) { notify(message(error)) }
      }} signIn={() => setModal({ kind: 'auth' })} logout={() => void logout()} wallet={() => go('Accounts')} />}
      {view === 'Notifications' && <Notifications inbox={inbox} items={notices} sample={sample} change={updateInbox} />}
    </main>
    {!auxiliary && <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-[var(--uno-panel,white)] px-2 pb-[max(6px,env(safe-area-inset-bottom))] shadow-[0_-6px_28px_#22213a18] sm:inset-x-auto sm:left-1/2 sm:bottom-4 sm:w-[590px] sm:-translate-x-1/2 sm:rounded-[24px] sm:border sm:px-3">
      <div className="relative mx-auto grid max-w-[520px] grid-cols-5 items-center py-1.5">
        {navigation.map(({ title: label, icon }, index) => <button key={label} type="button" aria-current={view === label ? 'page' : undefined} onClick={() => label === 'Profile' ? openAux(label) : go(label)}
          className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-[13px] px-0.5 text-sm font-extrabold tracking-tight ${index >= 2 ? index === 2 ? 'col-start-4' : 'col-start-5' : ''} ${view === label ? 'text-ink' : 'text-muted hover:bg-paper'}`}>
          <span className={`grid h-7 w-10 place-items-center rounded-lg motion-safe:transition-colors ${view === label ? 'bg-[var(--uno-accent)] text-[var(--uno-accent-text)] motion-safe:animate-uno-accent' : ''}`}><Icon name={icon} size={18} /></span>{label}
        </button>)}
        <div className="pointer-events-none absolute inset-y-0 left-1/2 flex -translate-x-1/2 items-center">
          <button aria-label="Add transaction" aria-haspopup="dialog" type="button" onClick={()=>view === 'Home' && enabledShortcuts.length ? setModal({ kind: 'quick' }) : add()} className="pointer-events-auto grid size-[54px] -translate-y-2 place-items-center rounded-[17px] border-[3px] border-[var(--uno-panel,white)] bg-[var(--uno-accent)] text-[var(--uno-accent-text)] shadow-[0_4px_9px_#27264b42] hover:brightness-95 sm:size-[60px] sm:-translate-y-2.5"><Icon name="plus" size={27} /></button>
        </div>
      </div>
    </nav>}
    <AnimatePresence>
    {modal?.kind === 'editor' && <Editor key="editor" existing={modal.entry} initialKind={modal.initialKind} scan={modal.scan} prefs={prefs} rows={entries} currentDay={day} save={save} close={close} />}
    {modal?.kind === 'auth' && <Auth key="auth" close={close} done={signedIn} />}
    {modal?.kind === 'streak' && <Dialog key="streak" title="Logging streak" subtitle="Record at least one transaction each day to keep your streak going." close={close}><StreakCard entries={entries} day={day} goal={prefs.streakGoal}/></Dialog>}
    {modal?.kind === 'flow' && (() => {
      const cashIn = modal.flow === 'withdrawal'
      const source = modal.scope === 'range' ? rangeRows : modal.scope === 'month' ? entries.filter(row => row.day.startsWith(day.slice(0, 7)) && row.day <= day) : subset
      const rows = source.filter(row => modal.flow === 'withdrawal' ? row.kind === 'withdrawal' : modal.flow === 'card' ? isCard(row) : row.kind === 'expense' && !isCard(row))
      const label = modal.scope === 'range' ? rangeInfo.label : modal.scope === 'month' ? humanDay(day, { month: 'long', year: 'numeric' }) : period
      return <Dialog key="flow" title={cashIn ? 'Total withdrawn' : modal.flow === 'card' ? 'Credit card spending' : 'Total spent'} subtitle={`${label} · ${rows.length} ${rows.length === 1 ? 'transaction' : 'transactions'}`} close={close}><FlowList rows={rows} cashIn={cashIn} decimals={prefs.decimals} /></Dialog>
    })()}
    {modal?.kind === 'quick' && <Dialog key="quick" title="Quick actions" close={close}>
      <div data-uno-stagger className="grid gap-2">
        {enabledShortcuts.map(({key})=><button type="button" key={key} className={`${outline} justify-start!`} onClick={()=>{close();shortcutsActions[key]()}}><Icon name={shortcutIcons[key]} size={17}/>{shortcuts[key]}</button>)}
        {!enabledShortcuts.some(({key})=>key === 'expense' || key === 'withdrawal') && <button type="button" className={`${outline} justify-start!`} onClick={()=>add()}><Icon name="plus" size={17}/> New transaction</button>}
      </div>
    </Dialog>}
    {modal?.kind === 'range' && <Range key="range" currentDay={day} range={range} choose={(value) => { setRange(value); close() }} close={close} />}
    {modal?.kind === 'details' && <Dialog key="details" title={titleOf(modal.entry)} subtitle={`${labelOf(modal.entry)} · ${humanDay(modal.entry.day, { dateStyle: 'long' })}`} close={close}>
      <p className={`text-3xl font-extrabold tracking-tight ${modal.entry.kind === 'withdrawal' ? 'text-mint-ink' : 'text-coral-ink'}`}>{modal.entry.kind === 'withdrawal' ? '+' : '−'}{money(modal.entry.cents)}</p>
      {originalMoney(modal.entry)&&<p className="mt-2 text-sm text-muted">{originalMoney(modal.entry)} · PHP {modal.entry.exchangeRate} per {modal.entry.currency}</p>}
      {modal.entry.accountName&&<p className="mt-2 break-words text-sm text-muted">Account: {modal.entry.accountName}</p>}
      {modal.entry.notes && <p className="mt-3 break-words rounded-xl bg-paper p-3 text-sm text-muted">{modal.entry.notes}</p>}
      <div className="mt-6 grid grid-cols-2 gap-2"><button className={outline} onClick={() => setModal({ kind: 'delete', entry: modal.entry })}><Icon name="trash" size={18} /> Delete</button><button className={primary} onClick={() => setModal({ kind: 'editor', entry: modal.entry })}><Icon name="edit" size={18} /> Edit</button></div>
    </Dialog>}
    {modal?.kind === 'delete' && <ConfirmDelete key="delete" entry={modal.entry} close={close} remove={() => remove(modal.entry.id)} />}
    </AnimatePresence>
    </>}
    <AnimatePresence>{feedback && <motion.div key={feedback} role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={spring} className="fixed inset-x-3 bottom-[88px] z-30 mx-auto w-fit max-w-[calc(100%-24px)] rounded-xl bg-[var(--uno-action)] px-4 py-3 text-sm font-bold text-[var(--uno-on-action)] shadow-md sm:bottom-[108px] flex items-center gap-2">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><motion.path d="m5 12 4 4L19 6" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: .1, duration: .25 }} /></svg>
      <span>{feedback}</span>
    </motion.div>}</AnimatePresence>
  </div></LayoutGroup></MotionConfig>
}
