'use client'

import { useState } from 'react'
import type { CSSProperties } from 'react'
import { categories, dayObject, humanDay, money, periodStart, shiftDay, toDay, totals, type Entry, type Period } from '@/lib/uno'
import { monthSpans, spanTotals, weekSpans, yearSpans, type ReportView } from '@/lib/uno-reports'
import { budgetNames, cycleFor, minor, streaks, upcoming, type Preferences } from '@/lib/uno-preferences'
import { Icon, MotionValue, input, outline, primary, surface, flameColor, StreakFlame } from './uno-ui'

const chartColors = ['#53bd95','#82a3f6','#efab85','#c396ed','#e6c563']
const chartBar = 'origin-bottom motion-safe:animate-uno-bar motion-safe:transition-[height] motion-safe:duration-300 motion-safe:ease-uno-out'
const chartMeter = 'origin-left motion-safe:animate-uno-meter motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-uno-out'
const homePeriods = [['Day', 'Today'], ['Week', 'This Week'], ['Month', 'This Month']] as const satisfies readonly (readonly [string, Period])[]
type HomePeriod = typeof homePeriods[number][1]
export function SpendingSnapshot({ rows, day, prefs }: { rows: Entry[]; day: string; prefs: Preferences }) {
  const [period, setPeriod] = useState<HomePeriod>('This Week')
  const summary = totals(rows.filter(row => row.day >= periodStart(period, day) && row.day <= day))
  return <section aria-label="Spending summary" className="grid gap-2.5 min-[375px]:grid-cols-2 sm:gap-4">
    <DashboardChart rows={rows} day={day} prefs={prefs} />
    <div className={`${surface} flex min-w-0 flex-col rounded-[26px] px-2.5 py-3.5 sm:p-5`}>
      <h2 className="text-[17px] leading-tight font-extrabold tracking-tight sm:text-[23px]"><MotionValue>{period}</MotionValue></h2>
      <dl aria-live="polite" className="my-3 flex-1 space-y-1.5 sm:space-y-2">
        {([{ key: 'withdrawal', label: 'Withdrawals', icon: 'upRight', tone: 'text-mint-ink' }, { key: 'expense', label: 'Spent', icon: 'downLeft', tone: 'text-coral-ink' }] as const).map(({ key, label, icon, tone }) => <div key={key} className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={tone}><Icon name={icon} size={18} /></span>
          <div className="min-w-0"><dt className="sr-only">{label}</dt><dd className={`leading-tight font-extrabold tracking-tight tabular-nums [overflow-wrap:anywhere] ${key === 'withdrawal' ? `text-base sm:text-xl ${tone}` : 'text-[clamp(20px,5vw,28px)]'}`}><MotionValue>{money(summary[key], prefs.decimals)}</MotionValue></dd></div>
        </div>)}
      </dl>
      <div role="group" aria-label="Spending period" style={{ '--n': 3, '--gap': '0px', '--pad': '0px', '--pill': 'var(--uno-accent)' } as CSSProperties} className="uno-tabs grid grid-cols-3 rounded-2xl bg-paper">
        {homePeriods.map(([label, value]) => <button type="button" key={value} aria-pressed={value === period} onClick={() => setPeriod(value)} className="min-h-11 rounded-2xl text-sm font-extrabold text-muted hover:text-ink aria-pressed:text-[var(--uno-accent-text)]">{label}</button>)}
      </div>
    </div>
  </section>
}
function DashboardChart({ rows, day, prefs }: { rows:Entry[]; day:string; prefs:Preferences }) {
  const dates=Array.from({length:7},(_,i)=>shiftDay(day,i-6))
  const week=rows.filter(x=>x.day>=dates[0] && x.day<=day && x.kind==='expense')
  const daily = dates.map(date => ({ date, spent: totals(week.filter(x => x.day === date)).expense }))
  const max=Math.max(1,...daily.map(row => row.spent))
  const donut=categories.map((cat,i)=>({cat,color:chartColors[i],spent:totals(week.filter(x=>x.category===cat)).expense}))
  const sum=totals(week).expense
  let angle=0
  const segments=donut.filter(x=>x.spent).map(x=>{const start=angle;angle+=x.spent*360/sum;return `${x.color} ${start}deg ${angle}deg`})
  return <section className={`${surface} flex min-w-0 flex-col rounded-[26px] px-3 py-3.5 sm:p-5`}>
    <h2 className="text-sm font-extrabold tracking-wide text-muted uppercase">{prefs.distribution ? 'By category' : 'Last 7 days'}</h2>
    {prefs.distribution ? <div className="my-auto grid justify-items-center gap-2 py-3">
      <div key={segments.join(',')} aria-hidden="true" className="grid size-[76px] place-items-center rounded-full bg-paper motion-safe:animate-uno-accent sm:size-24" style={{background:sum ? `conic-gradient(${segments.join(',')})` : undefined}}><span className="size-13 rounded-full bg-[var(--uno-panel,white)] sm:size-17" /></div>
      <strong className="max-w-full text-sm break-words"><MotionValue>{money(sum,prefs.decimals)}</MotionValue></strong>
      <details className="w-full text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center justify-center gap-1 font-bold text-muted"><Icon name="analytics" size={16} /> Breakdown</summary>
        <ul className="space-y-1">{donut.map(x=><li key={x.cat} className="flex flex-wrap justify-between gap-x-2"><span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: x.color }} />{x.cat}</span><span>{money(x.spent,prefs.decimals)}</span></li>)}</ul>
      </details>
    </div> : <>
      {!sum && <p className="sr-only">No expenses in the last seven days.</p>}
      <ul aria-label="Daily spending in Philippine pesos" className="mt-auto grid grid-cols-7 gap-1 pt-4 sm:gap-2">{daily.map(({ date, spent }) => {
        const label = `${humanDay(date, { weekday: 'long', month: 'short', day: 'numeric' })}: ${money(spent, prefs.decimals)}`
        return <li key={date} title={label} className="min-w-0 text-center"><span className="sr-only">{label}</span>
          <div aria-hidden="true" className="flex h-[72px] items-end justify-center sm:h-24"><div className={`${chartBar} w-1.5 rounded-full sm:w-2.5 ${date === day ? 'bg-[var(--uno-accent)] shadow-[0_0_12px_var(--uno-accent)]' : spent ? 'bg-[var(--uno-accent)] opacity-45' : 'bg-line'}`} style={{ height: spent ? `${Math.max(8, spent * 100 / max)}%` : date === day ? '10px' : '4px' }} /></div>
          <span aria-hidden="true" className={`mt-2 block text-xs ${date === day ? 'font-extrabold text-ink' : 'font-bold text-muted'}`}>{humanDay(date, { weekday: 'short' }).slice(0, 1)}</span>
        </li>
      })}</ul>
    </>}
  </section>
}
export function StreakCard({ entries, day, goal }: { entries:Entry[];day:string;goal:number }) {
  const s=streaks(entries,day)
  return <div className={`${surface} flex flex-wrap items-center gap-3 p-4`}><span className="grid size-11 place-items-center rounded-xl" style={{ backgroundColor: `${flameColor(s.current)}22` }}><StreakFlame days={s.current} size={28} /></span><div className="flex-1"><p className="text-sm font-extrabold">{s.current}-day logging streak</p><p className="mt-1 text-sm text-muted">Best: {s.best} days · Goal: {goal} days</p></div><div className="flex gap-1" aria-label="Last seven logging days">{Array.from({length:7},(_,i)=>shiftDay(day,i-6)).map(date=><span aria-label={`${humanDay(date)}: ${s.days.includes(date) ? 'logged' : 'no transactions'}`} role="img" key={date} className={`size-3 rounded-full border border-line ${s.days.includes(date)? 'bg-[var(--uno-accent)]' : 'bg-paper'}`} />)}</div></div>
}
export function Budgets({ entries, day, prefs, edit, open }: { entries:Entry[];day:string;prefs:Preferences;edit?:(budgets: Preferences['budgets'])=>void;open?:()=>void }) {
  const [editing,setEditing]=useState(false)
  const [values,setValues]=useState<Record<string,string>>({})
  const [from,to]=cycleFor(day,prefs.cycle)
  const rows=entries.filter(x=>x.day>=from&&x.day<=to&&x.kind==='expense')
  const remainingRow=(key: typeof budgetNames[number])=>{
    const spent=totals(key==='Overall'?rows:rows.filter(x=>x.category===key)).expense
    const limit=prefs.budgets[key]??0
    return <li key={key} className="min-w-0"><div className="mb-1.5 flex flex-wrap justify-between gap-x-2 text-sm"><b>{key==='Overall'?'Overall monthly budget':key}</b><span className={limit&&spent>limit?'font-extrabold text-coral-ink':'text-muted'}><MotionValue>{money(spent,prefs.decimals)}</MotionValue> {limit ? `/ ${money(limit,prefs.decimals)}` : 'spent · no limit'}</span></div><div className="h-2 overflow-hidden rounded-full bg-paper"><div className={`${chartMeter} h-full rounded-full ${limit&&spent>limit?'bg-[#e67c69]':'bg-[var(--uno-accent)]'}`} style={{width:`${limit?Math.min(100,spent*100/limit):0}%`}} /></div></li>
  }
  return <section className={`${surface} p-4 sm:p-6`}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-extrabold">Category budgets</h2><p className="mt-1 text-sm text-muted">{humanDay(from)} – {humanDay(to)} · PHP</p></div>
      <button className={outline} onClick={()=>edit ? (setValues(Object.fromEntries(budgetNames.map(key=>[key,prefs.budgets[key]?String(prefs.budgets[key]!/100):'']))),setEditing(!editing)) : open?.()}>{edit ? editing?'Cancel':'Edit limits':'Manage budgets'}</button></div>
    {editing && edit ? <form data-uno-reveal className="space-y-3" onSubmit={e=>{e.preventDefault();edit(Object.fromEntries(budgetNames.map(key=>[key,minor(Math.round(+values[key]*100))])));setEditing(false)}}>
      <p className="text-sm text-muted">Leave a limit blank to turn it off.</p><div className="grid gap-2 sm:grid-cols-2">{budgetNames.map(key=><label className="block text-sm font-bold" key={key}>{key} (₱)<input type="number" min="0" max="9999999.99" step=".01" className={`${input} mt-1`} placeholder="No limit" value={values[key]??''} onChange={e=>setValues({...values,[key]:e.target.value})} /></label>)}</div><button className={primary}>Save limits</button>
    </form> : <ul className="space-y-5">{remainingRow('Overall')}
      {!edit&&prefs.collapseBudgets ? <li><details><summary className="flex min-h-11 cursor-pointer items-center text-sm font-extrabold text-muted">Show category limits</summary><ul className="space-y-5">{categories.map(remainingRow)}</ul></details></li> : categories.map(remainingRow)}
    </ul>}
  </section>
}
const reportViews: ReportView[] = ['Weeks', 'Months', 'Year']
export function MonthlyReport({ rows, day }: { rows:Entry[];day:string }) {
  const [view,setView]=useState<ReportView>('Months')
  const [months,setMonths]=useState<6|12>(6)
  const thisYear=+day.slice(0,4)
  const firstYear=Math.min(thisYear,...rows.map(x=>+x.day.slice(0,4)))
  const [pickedYear,setYear]=useState(thisYear)
  const year=Math.min(thisYear,Math.max(firstYear,pickedYear))
  const spans=view==='Weeks'?weekSpans(day,8):view==='Months'?monthSpans(day,months):yearSpans(year)
  const data=spans.map(span=>({span,...spanTotals(rows,span)}))
  const cap=Math.max(1,...data.flatMap(x=>[x.withdrawal,x.expense]))
  const unit=view==='Weeks'?'week':'month'
  const ref=view==='Year'?String(year-1):`last ${unit}`
  const now=view==='Year'?spanTotals(rows,{start:`${year}-01-01`,end:year===thisYear?day:`${year}-12-31`}):data[data.length-1]
  const before=view==='Year'?spanTotals(rows,{start:`${year-1}-01-01`,end:year===thisYear?`${year-1}${day.slice(4)}`:`${year-1}-12-31`}):data[data.length-2]
  const diff=now.expense-before.expense
  const note=view==='Year'?(year===thisYear?`Year to date compared with the same days of ${year-1}.`:`All of ${year} compared with all of ${year-1}.`):`This ${unit} to date compared with all of last ${unit}.`
  const description=view==='Weeks'?'Cash in and cash out over the last eight weeks (Monday to Sunday).':view==='Months'?`Cash in and cash out over the last ${months===6?'six':'twelve'} calendar months.`:`Cash in and cash out by month in ${year}.`
  const seg=(active:boolean)=>`min-h-11 rounded-[10px] px-2 text-sm font-extrabold ${active?'text-[var(--uno-on-action,white)]':'text-muted hover:text-ink'}`
  return <section className={`${surface} p-4 sm:p-6`}>
    <h2 className="text-xl font-extrabold">Reports & insights</h2><p className="mt-1 text-sm text-muted">{description}</p>
    <div style={{ '--n': 3, '--gap': '4px', '--pad': '4px' } as CSSProperties} className="uno-tabs mt-3 grid grid-cols-3 gap-1 rounded-xl bg-paper p-1" role="group" aria-label="Report range">{reportViews.map(item=><button type="button" key={item} aria-pressed={item===view} className={seg(item===view)} onClick={()=>setView(item)}>{item}</button>)}</div>
    {view==='Months'&&<div style={{ '--n': 2, '--gap': '4px', '--pad': '0px' } as CSSProperties} className="uno-tabs mt-2 inline-grid grid-cols-2 gap-1" role="group" aria-label="Number of months">{([6,12] as const).map(count=><button type="button" key={count} aria-pressed={count===months} className={`${seg(count===months)} px-3`} onClick={()=>setMonths(count)}>{count} months</button>)}</div>}
    {view==='Year'&&<div className="mt-2 flex items-center justify-between gap-2"><button type="button" aria-label="Previous year" disabled={year<=firstYear} className={`${seg(false)} w-11 disabled:opacity-35`} onClick={()=>setYear(year-1)}>‹</button><b className="text-base tabular-nums">{year}</b><button type="button" aria-label="Next year" disabled={year>=thisYear} className={`${seg(false)} w-11 disabled:opacity-35`} onClick={()=>setYear(year+1)}>›</button></div>}
    <div className="mt-4 rounded-xl border border-line bg-paper p-3 text-sm"><b>{before.expense || now.expense ? diff===0?`Spending matches ${ref}.`:`You’ve spent ${money(Math.abs(diff))} ${diff>0?'more':'less'} than ${view==='Year'?'in ':''}${ref}.`:`Log expenses to compare your ${view==='Weeks'?'weeks':view==='Months'?'months':'years'}.`}</b><p className="mt-1 text-muted">{note}</p></div>
    <div className="mt-4 flex flex-wrap gap-4 text-sm font-bold"><span>● Withdrawals</span><span className="text-coral-ink">● Spending</span></div>
    <div className="mt-2 grid gap-1 sm:gap-3" style={{gridTemplateColumns:`repeat(${data.length},minmax(0,1fr))`}}>{data.map(row=><div key={row.span.start} className="text-center" title={`${row.span.long}: ${money(row.withdrawal)} in, ${money(row.expense)} out`}><div className="flex h-24 items-end justify-center gap-0.5 rounded-lg bg-paper px-0.5 sm:gap-1 sm:px-1"><span className={`${chartBar} w-1/2 max-w-7 rounded-t-md bg-[var(--uno-accent)]`} style={{height:`${Math.max(2,100*row.withdrawal/cap)}%`}}/><span className={`${chartBar} w-1/2 max-w-7 rounded-t-md bg-[#ed9785]`} style={{height:`${Math.max(2,100*row.expense/cap)}%`}}/></div><span className="mt-1 block text-xs leading-tight text-muted sm:text-xs">{row.span.label}</span></div>)}</div>
    <details className="mt-3 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Show {view==='Weeks'?'weekly':'monthly'} totals</summary><ul>
      {view==='Year'&&<li className="flex flex-wrap justify-between gap-1 border-t border-line py-2"><b>{year} total</b><span>{money(spanTotals(rows,{start:`${year}-01-01`,end:`${year}-12-31`}).withdrawal)} in · {money(spanTotals(rows,{start:`${year}-01-01`,end:`${year}-12-31`}).expense)} out</span></li>}
      {data.map(row=><li className="flex flex-wrap justify-between gap-1 border-t border-line py-2" key={row.span.start}><b>{row.span.long}</b><span>{money(row.withdrawal)} in · {money(row.expense)} out</span></li>)}</ul></details>
  </section>
}
export function Accounts({ entries, prefs, day, edit }: { entries:Entry[];prefs:Preferences;day:string;edit:()=>void }) {
  const flow=totals(entries), moves=upcoming(prefs,day), cash=flow.withdrawal-flow.expense
  const worth=cash-(prefs.includeDebts?prefs.debt:0)+(prefs.includeReceivables?prefs.receivable:0)-(prefs.projected?moves.reduce((sum,p)=>sum+p.cents,0):0)
  const names=[...new Set(entries.map(x=>x.accountName||'Unassigned'))]
  const dates=Array.from({length:7},(_,i)=>shiftDay(day,i-6))
  const points=dates.map(d=>{const a=totals(entries.filter(x=>x.day<=d));return a.withdrawal-a.expense})
  const low=Math.min(...points),high=Math.max(...points)
  return <div data-uno-stagger className="space-y-4">
    <section className={`${surface} p-5`}><h2 className="text-xl font-extrabold">Net worth</h2><p className="my-2 break-words text-3xl font-extrabold"><MotionValue>{money(worth,prefs.decimals)}</MotionValue></p><p className="text-sm text-muted">Cash on hand{prefs.includeDebts?' minus debts':''}{prefs.includeReceivables?' plus receivables':''}{prefs.projected?' minus upcoming payments':''}.</p><button className={`${outline} mt-3`} onClick={edit}>Wallet details</button></section>
    {prefs.accountInsight&&<section className={`${surface} p-5`}><h2 className="font-extrabold">Cash-flow insight</h2><p className="mt-1 text-sm text-muted">{money(flow.withdrawal,prefs.decimals)} in · {money(flow.expense,prefs.decimals)} out · {entries.length} entries</p></section>}
    {prefs.dailyBalance&&<section className={`${surface} p-5`}><h2 className="font-extrabold">Daily balance · last 7 days</h2><svg role="img" aria-label="Daily closing cash balance" viewBox="0 0 280 95" className="my-3 h-28 w-full" preserveAspectRatio="none"><polyline key={points.join(',')} className="motion-safe:animate-uno-draw" pathLength={1} strokeDasharray={1} points={points.map((p,i)=>`${8+i*44},${85-(p-low)*72/Math.max(high-low,1)}`).join(' ')} stroke="var(--uno-accent)" strokeWidth="3" fill="none" vectorEffect="non-scaling-stroke"/></svg><ul className="grid grid-cols-2 gap-x-3 text-sm text-muted sm:grid-cols-3">{dates.map((date,i)=><li key={date}>{humanDay(date)}: {money(points[i],prefs.decimals)}</li>)}</ul></section>}
    <section className={`${surface} p-5`}><h2 className="mb-3 font-extrabold">By account</h2>{names.length? <ul className="divide-y divide-line">{names.map(name=>{const t=totals(entries.filter(x=>(x.accountName||'Unassigned')===name));return <li key={name} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><b className="break-all">{name}</b><span>{money(t.withdrawal-t.expense,prefs.decimals)}</span></li>})}</ul>:<p className="text-sm text-muted">Add a transaction to see account balances.</p>}</section>
  </div>
}
