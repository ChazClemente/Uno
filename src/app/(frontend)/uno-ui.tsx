'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { motion, usePresence } from 'framer-motion'
import { spring } from './uno-motion'
import { dayObject, humanDay, shiftDay, toDay } from '@/lib/uno'

const paths = {
  home: 'm3 10 9-7 9 7v10H3z M9 20v-6h6v6',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2',
  analytics: 'M4 4v16h16M8 16v-4m5 4V8m5 8V5',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  profiles: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 4a4 4 0 0 1 0 8m-3-4a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  downLeft: 'M18 6 6 18m0-9v9h9',
  upRight: 'm6 18 12-12m-9 0h9v9',
  wallet: 'M20 8V5a1 1 0 0 0-1-1H6a3 3 0 0 0 0 6h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a3 3 0 0 1-3-3V7m18 6h-5a2 2 0 0 0 0 4h5',
  cal: 'M8 3v4m8-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  coffee: 'M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zm13 1h2a2 2 0 0 1 0 4h-2M3 21h16M9 3v2m4-2v2',
  commute: 'M5 17v3m14-3v3M3 11l2-6h14l2 6v6H3zm0 0h18M7 14h1m8 0h1',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zm3 5h6m-6 4h6',
  wants: 'M4 8h16l1 12H3zm4 1V6a4 4 0 1 1 8 0v3',
  misc: 'M5 5h5v5H5zm9 0h5v5h-5zm-9 9h5v5H5zm9 0h5v5h-5z',
  close: 'm6 6 12 12M18 6 6 18',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zm7 4v3',
  logout: 'M10 4H4v16h6m-1-8h11m-4-4 4 4-4 4',
  edit: 'm4 16 11-11 4 4L8 20H4zm9-9 4 4',
  trash: 'M4 6h16m-10 0V3h4v3m4 0-1 15H7L6 6m4 4v7m4-7v7',
  eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  settings: 'M10 2h4l.7 3 2 .9 2.7-1.5 2 3.5-2.1 2.3.1 2.1 2.1 2.3-2 3.5-2.9-.8-2 .9-.7 3h-4l-.8-3-2-.9-2.9 1.1-2-3.5 2.1-2.3v-2.1L2 8l2-3.5 2.9 1.3 2-.9zm5 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  search: 'M21 21l-5.5-5.5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  filters: 'M3 6h5m4 0h9M8 3v6M3 12h11m4 0h3m-7-3v6M3 18h3m4 0h11m-15-3v6',
  moon: 'M20 16.3A9 9 0 0 1 7.7 4 9 9 0 1 0 20 16.3Z',
  sun: 'M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1 1m10 10 1 1m0-12-1 1M7 17l-1 1m10-6a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  screen: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  download: 'M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5',
  cloud: 'M7 18a5 5 0 1 1 1-9.9 6 6 0 0 1 11 2.9 3.5 3.5 0 0 1 0 7Z',
  check: 'm5 12 4 4L19 6',
  scan: 'M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4m4-4h10m-8-4h6m-6 8h6',
  flame: 'M12 22a7 7 0 0 1-7-7c0-3 1-5 3-7 0 3 1 3 2 3 2-2 3-5 2-9 5 4 7 8 7 13a7 7 0 0 1-7 7Z',
} as const
export type IconName = keyof typeof paths
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={paths[name]} /></svg>
}

// Kulay ng apoy ayon sa haba ng streak: [simula, labas, loob, bilis ng pag-apoy]. 0 = lanta at walang kulay.
const flameTiers = [
  [30, '#1677ff', '#8ff3ff', '.65s'],
  [14, '#8b2cf5', '#f0a6ff', '.75s'],
  [7, '#f0208a', '#ffc2dd', '.85s'],
  [3, '#ff8a00', '#fff06a', '1s'],
  [1, '#e5322d', '#ff9d42', '1.3s'],
] as const
export const flameColor = (days: number) => flameTiers.find(([from]) => days >= from)?.[1] ?? '#8c918e'

export function StreakFlame({ days, size = 20 }: { days: number; size?: number }) {
  const tier = flameTiers.find(([from]) => days >= from)
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" className="shrink-0 overflow-visible">
    {tier ? <g className="uno-flame" style={{ animationDuration: tier[3], filter: `drop-shadow(0 0 ${days >= 7 ? 4 : 2}px ${tier[1]}99)` }}>
      <path d={paths.flame} fill={tier[1]} />
      <path className="uno-flame-core" style={{ animationDuration: tier[3] }} d="M12 21c-2.2 0-4-1.7-4-4 0-2.3 1.8-3.4 3-5.5.4 1.3 1 1.800 1.6 2 .5-.6.800-1.5.800-2.5 1.6 1.600 2.6 3.700 2.6 5.800 0 2.500-1.800 4.2-4 4.2Z" fill={tier[2]} />
    </g> : <g>
      {/* Lanta: maliit, nakayukong apoy na may kaunting usok */}
      <path d="M12 22c-3.600 0-6-2.200-6-5.200 0-2.300 1.400-3.900 3-5 .100 1.300.700 2 1.500 2.100 1.200-1.400 2.300-3.800 5.700-4.400-1 1.800-.400 3 .600 4.200.8 1 1.200 2 1.200 3.100 0 3-2.400 5.200-6 5.200Z" fill="#8c918e" opacity=".7" />
      <path d="M11 8c-1.500-1.500 1.500-2.500 0-4.500" fill="none" stroke="#8c918e" strokeWidth="1.500" strokeLinecap="round" opacity=".6" />
    </g>}
  </svg>
}

export function WalletArt() {
  return <svg className="h-full w-full" aria-hidden="true" viewBox="0 0 350 220" fill="none">
    <defs><pattern id="walletDots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.2" fill="#8586c0" /></pattern></defs>
    <circle cx="190" cy="110" r="100" stroke="#a8ade9" strokeWidth="1.4" />
    <circle cx="190" cy="110" r="76" stroke="#a8ade9" strokeWidth="1.4" />
    <path d="M66 129h68v59H66zM255 24h60v48h-60z" fill="url(#walletDots)" />
    <path d="M64 77c1-11 3-13 14-14-11-1-13-4-14-15-1 11-4 14-15 15 11 1 14 3 15 14Zm227 52c1-13 4-16 17-17-13-1-16-4-17-17-1 13-4 16-17 17 13 1 16 4 17 17Z" fill="#fcfbff" stroke="#27264b" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="307" cy="151" r="4" fill="#27264b" /><circle cx="95" cy="43" r="3" fill="#27264b" />
    <g transform="rotate(-11 179 113)" stroke="#29284d" strokeWidth="2.8" strokeLinejoin="round">
      <rect x="123" y="50" width="116" height="62" rx="13" fill="#a5a4ed" />
      <rect x="114" y="43" width="118" height="66" rx="12" fill="#def3b1" />
      <rect x="126" y="53" width="94" height="45" rx="9" stroke="#5f6b4a" strokeWidth="1.4" strokeDasharray="4 3" />
      <circle cx="172" cy="75" r="15" fill="#f4f8d3" strokeWidth="1.6" />
      <text x="172" y="81" textAnchor="middle" fill="#29284d" stroke="none" fontSize="17" fontWeight="800">₱</text>
      <path d="M110 79h131a16 16 0 0 1 16 16v58a20 20 0 0 1-20 20H120a19 19 0 0 1-19-19V95c0-9 3-14 9-16Z" fill="#7773cb" />
      <path d="M103 90c0-10 8-18 18-18h110a17 17 0 0 1 17 17v60a17 17 0 0 1-17 17H120a17 17 0 0 1-17-17Z" fill="#fbf9ee" />
      <rect x="112" y="81" width="127" height="76" rx="11" stroke="#a19abd" strokeDasharray="3 4" strokeWidth="1.7" />
      <path d="M247 105h-34a13 13 0 0 0 0 26h34a8 8 0 0 0 8-8v-10a8 8 0 0 0-8-8Z" fill="#b7b8f9" />
      <circle cx="215" cy="118" r="4" fill="#fbf9ee" strokeWidth="1.8" />
      <path d="M132 113v13m-6-6h12" stroke="#817bb9" strokeWidth="2" strokeLinecap="round" />
    </g>
    <g stroke="#29284d" strokeWidth="2"><ellipse cx="254" cy="174" rx="22" ry="12" transform="rotate(-15 254 174)" fill="#dfaa70" /><ellipse cx="252" cy="169" rx="22" ry="12" transform="rotate(-15 252 169)" fill="#ffdc9f" /><ellipse cx="252" cy="169" rx="14" ry="7" transform="rotate(-15 252 169)" strokeWidth="1.3" /><path d="m75 167 9 5m-1-13 5 8m-1 13-10 2" strokeLinecap="round" /></g>
  </svg>
}

export const surface = 'rounded-[24px] border border-line bg-[var(--uno-panel,white)] shadow-[0_3px_12px_#25224106]'
export const input = 'h-12 w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink placeholder:text-muted'
export const primary = 'inline-flex whitespace-nowrap min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--uno-action,#22233c)] px-5 py-2.5 text-sm font-extrabold text-[var(--uno-on-action,white)] hover:brightness-95 disabled:cursor-wait disabled:opacity-70'
export const outline = 'inline-flex whitespace-nowrap min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-[var(--uno-panel,white)] px-3.5 py-2 text-sm font-extrabold hover:bg-paper'

export function MotionValue({ children }: { children: string | number }) {
  return <span key={children} className="inline-block max-w-full motion-safe:animate-uno-value">{children}</span>
}

export function Dialog({ title, subtitle, close, children, cover }: { title: string; subtitle?: string; close: () => void; children: ReactNode; cover?: ReactNode }) {
  const el = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [present, safeToRemove] = usePresence()
  useEffect(() => {
    const node = el.current
    const focus = document.activeElement
    node?.showModal()
    return () => {
      node?.close()
      if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true })
    }
  }, [])
  return <motion.dialog ref={el} data-closing={present ? undefined : ''} initial={{ opacity: 0, y: 40 }} animate={present ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }} transition={spring}
    onAnimationComplete={() => { if (!present) safeToRemove?.() }} aria-labelledby={id} onCancel={(event) => { event.preventDefault(); close() }}
    onClick={(event) => { if (event.target === event.currentTarget) close() }}
    className={`fixed m-0 w-full max-w-none overflow-y-auto overscroll-contain border-0 p-0 backdrop:bg-black/65 data-closing:pointer-events-none data-closing:backdrop:opacity-0 backdrop:transition-opacity ${cover ? 'inset-0 h-dvh max-h-none bg-[#0d1210] text-[#f1f6f2] sm:m-auto sm:h-fit sm:max-h-[92dvh] sm:max-w-[460px] sm:rounded-[30px] sm:ring-1 sm:ring-[#35463d]' : 'inset-x-0 top-auto bottom-0 max-h-[92dvh] rounded-t-[28px] bg-transparent text-ink sm:inset-0 sm:m-auto sm:max-w-[480px] sm:rounded-[28px]'}`}>
    <div className={cover ? 'mx-auto max-w-[460px] p-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] sm:p-7' : 'bg-[var(--uno-panel,white)] p-5 sm:p-7'}>
      {cover && <div className="mb-5 flex items-center justify-between gap-3">{cover}<button type="button" aria-label="Close dialog" className="grid size-11 shrink-0 place-items-center rounded-full border border-[#35463d] bg-[#19211d] text-[#a8dfb8] hover:bg-[#26372c]" onClick={close}><Icon name="close" /></button></div>}
      <div className={cover ? 'mb-5 rounded-[24px] bg-[#192b20] px-5 py-5' : 'mb-5 flex items-start justify-between gap-2'}>
        <div><h2 id={id} className="text-[25px] font-extrabold tracking-tight">{title}</h2>{subtitle && <p className={`mt-1 text-sm ${cover ? 'text-[#bed1c3]' : 'text-muted'}`}>{subtitle}</p>}</div>
        {!cover && <button type="button" aria-label="Close dialog" className="grid size-11 shrink-0 place-items-center rounded-full bg-paper hover:bg-[#e9e9ff]" onClick={close}><Icon name="close" /></button>}
      </div>
      {children}
    </div>
  </motion.dialog>
}

export function DatePicker({ label, value, change, max, min = '1900-01-01' }: { label: string; value: string; change: (day: string) => void; max: string; min?: string }) {
  const [open, setOpen] = useState(false)
  const dateToShow = value || max
  const [month, setMonth] = useState(`${dateToShow.slice(0, 7)}-01`)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const current = dayObject(month)
  const year = current.getUTCFullYear()
  const monthIndex = current.getUTCMonth()
  const offset = (current.getUTCDay() + 6) % 7
  const previous = toDay(new Date(Date.UTC(year, monthIndex - 1, 1)))
  const next = toDay(new Date(Date.UTC(year, monthIndex + 1, 1)))
  const setVisible = (day: string) => setMonth(day.slice(0, 7) < min.slice(0, 7) ? `${min.slice(0, 7)}-01` : day.slice(0, 7) > max.slice(0, 7) ? `${max.slice(0, 7)}-01` : day)
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-1.5 block text-sm font-extrabold">{label}</label>
    <button type="button" ref={trigger} id={id} aria-expanded={open} aria-label={`${label}: ${value ? humanDay(value, { dateStyle: 'medium' }) : 'Choose date'}`} aria-controls={`${id}-calendar`} className={`${input} flex items-center justify-between gap-2 text-left font-bold`}
      onClick={() => { if (!open) setMonth(`${dateToShow.slice(0, 7)}-01`); setOpen(!open) }}><span>{value ? humanDay(value, { dateStyle: 'medium' }) : 'Choose date'}</span><Icon name="cal" size={18} /></button>
    {open && <div id={`${id}-calendar`} data-uno-reveal className="mt-2 rounded-xl border border-line bg-[var(--uno-panel,white)] p-2" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus() } }}>
      <div className="mb-1 flex items-center justify-between">
        <button type="button" aria-label="Previous month" disabled={previous.slice(0, 7) < min.slice(0, 7)} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-paper disabled:text-gray-400" onClick={() => setMonth(previous)}><Icon name="left" size={17} /></button>
        <div className="flex min-w-0 items-center justify-center gap-1">
          <select aria-label="Calendar month" className="h-11 min-w-0 rounded-lg bg-paper px-1 text-sm font-bold" value={monthIndex} onChange={(e) => setVisible(toDay(new Date(Date.UTC(year, +e.target.value, 1))))}>
            {Array.from({ length: 12 }, (_, index) => <option key={index} value={index} disabled={year === +max.slice(0, 4) && index + 1 > +max.slice(5, 7)}>{humanDay(toDay(new Date(Date.UTC(2000, index, 1))), { month: 'short' })}</option>)}
          </select>
          <select aria-label="Calendar year" className="h-11 rounded-lg bg-paper px-1 text-sm font-bold" value={year} onChange={(e) => setVisible(toDay(new Date(Date.UTC(+e.target.value, monthIndex, 1))))}>
            {Array.from({ length: +max.slice(0, 4) - +min.slice(0, 4) + 1 }, (_, index) => +max.slice(0, 4) - index).map((y) => <option key={y}>{y}</option>)}
          </select>
        </div>
        <button type="button" aria-label="Next month" disabled={next > max} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-paper disabled:text-gray-400" onClick={() => setMonth(next)}><Icon name="right" size={17} /></button>
      </div>
      <div key={month} className="grid grid-cols-7 text-center motion-safe:animate-uno-value">
        {['Mo','Tu','We','Th','Fr','Sa','Su'].map((d) => <span className="py-1 text-xs font-extrabold text-muted" key={d}>{d}</span>)}
        {Array.from({ length: offset + new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate() }, (_, index) => {
          if (index < offset) return <span key={index} />
          const day = shiftDay(month, index - offset)
          return <button type="button" key={index} aria-label={humanDay(day, { dateStyle: 'full' })} aria-pressed={day === value} disabled={day > max || day < min}
            className={`min-h-11 rounded-lg text-sm font-bold ${day === value ? 'bg-[var(--uno-action,#22233c)] text-[var(--uno-on-action,white)]' : 'hover:bg-paper'} disabled:text-muted disabled:opacity-65 disabled:line-through`}
            onClick={() => { change(day); setOpen(false); trigger.current?.focus() }}>{index - offset + 1}</button>
        })}
      </div>
    </div>}
  </div>
}
