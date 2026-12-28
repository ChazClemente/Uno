'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { CSSProperties } from 'react'
import { budgetNames, colors, cycleFor, homeSections, minor, modes, shortcuts, streakGoals, themes, windows, type Preferences, type SwitchKey } from '@/lib/uno-preferences'
import { humanDay, money, type Entry, type EntryData } from '@/lib/uno'
import { decodeBackup, download, entriesCsv, statementPdf } from '@/lib/uno-tools'
import { statementOptions, statementPeriod, type StatementKind } from '@/lib/uno-reports'
import { Icon, input, type IconName } from './uno-ui'

export type SettingsPage = 'Settings' | 'Home' | 'Preferences' | 'Quick actions' | 'Import' | 'Wallet details'
type Set = (patch: Partial<Preferences>) => void
const card = 'rounded-[24px] border border-line bg-[var(--uno-panel,white)]'
const settingIcon = 'grid size-11 shrink-0 place-items-center rounded-[15px] bg-[#dceddf] text-[#27563a] in-[[data-uno-theme=dark]]:bg-[#22352a] in-[[data-uno-theme=dark]]:text-[#a8dfb8] in-[[data-uno-theme=amoled]]:bg-[#22352a] in-[[data-uno-theme=amoled]]:text-[#a8dfb8]'
const field = 'min-h-11 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm font-extrabold text-ink hover:brightness-110'
const accent = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--uno-accent)] px-4 py-2 text-sm font-extrabold text-[var(--uno-accent-text)] hover:brightness-95 disabled:opacity-65'

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <section className="min-w-0"><h2 className="mb-2 px-2 text-sm font-extrabold tracking-wide text-muted">{label}</h2><div className={card}>{children}</div></section>
}
function Row({ icon, title, note, value, action }: { icon?: IconName; title: string; note?: string; value?: string; action?: () => void }) {
  const content = <>{icon && <span className={settingIcon}><Icon name={icon} size={20} /></span>}<span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold leading-snug">{title}</span>{note && <span className="mt-1 block text-sm leading-snug text-muted">{note}</span>}</span>{value && <span className="text-right text-sm font-bold text-muted">{value}</span>}{action && <span className="text-muted"><Icon name="right" size={17} /></span>}</>
  const classes = 'flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left'
  return action ? <button type="button" onClick={action} className={`${classes} rounded-[23px] hover:bg-paper`}>{content}</button> : <div className={classes}>{content}</div>
}
function Toggle({ label, note, checked, change, disabled }: { label: string; note?: string; checked: boolean; change: () => void; disabled?: boolean }) {
  return <label className={`flex min-h-12 items-center justify-between gap-3 ${disabled ? '' : 'cursor-pointer'}`}>
    <span className="min-w-0"><span className="block text-sm font-extrabold">{label}</span>{note && <span className="mt-1 block text-sm text-muted">{note}</span>}</span>
    <span className="relative flex min-h-11 shrink-0 items-center">
      <input aria-label={label} type="checkbox" role="switch" checked={checked} onChange={change} disabled={disabled} className="peer sr-only" />
      <span className="h-6 w-11 rounded-full bg-[#747e7b] peer-checked:bg-[#45b789] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-disabled:opacity-65" />
      <span className="absolute left-0.5 size-5 rounded-full bg-white motion-safe:transition-transform peer-checked:translate-x-5" />
    </span>
  </label>
}
function SwitchRows({ prefs, set, rows }: { prefs: Preferences; set: Set; rows: [SwitchKey, string, string?][] }) {
  return <div className="divide-y divide-line px-4">{rows.map(([key, label, note]) => <div className="py-2" key={key}><Toggle label={label} note={note} checked={prefs[key]} change={() => set({ [key]: !prefs[key] })} /></div>)}</div>
}
function Statements({ entries, day, sample }: { entries: Entry[]; day: string; sample: boolean }) {
  const [kind, setKind] = useState<StatementKind>('Month')
  const [pick, setPick] = useState('')
  const options = statementOptions(kind, day, entries)
  const value = options.some(option => option.value === pick) ? pick : options[0].value
  return <div>
    <p className="mb-3 text-sm text-muted">Download withdrawals, expenses, net cash flow and cash on hand for a week, a month or a whole year, with a breakdown and every transaction.</p>
    <div style={{ '--n': 3, '--gap': '4px', '--pad': '4px' } as CSSProperties} className="uno-tabs mb-3 grid grid-cols-3 gap-1 rounded-xl bg-paper p-1" role="group" aria-label="Statement range">{(['Week', 'Month', 'Year'] as const).map(item => <button type="button" key={item} aria-pressed={item === kind} onClick={() => { setKind(item); setPick('') }}
      className={`min-h-11 rounded-[10px] text-sm font-extrabold ${item === kind ? 'text-[var(--uno-on-action,white)]' : 'text-muted hover:text-ink'}`}>{item}</button>)}</div>
    <label className="block text-sm font-bold">{kind}<select className={`${input} mt-1`} value={value} onChange={event => setPick(event.target.value)}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <button type="button" className={`${accent} mt-3`} onClick={() => statementPdf(entries, day, sample, statementPeriod(kind, value))}><Icon name="download" size={17} /> Download PDF</button>
  </div>
}
function Expand({ icon, label, note, children, open }: { icon: IconName; label: string; note?: string; children: ReactNode; open?: boolean }) {
  return <details open={open} className="group"><summary className="flex min-h-[68px] cursor-pointer list-none items-center gap-3 rounded-[23px] px-4 py-3 hover:bg-paper [&::-webkit-details-marker]:hidden">
    <span className={settingIcon}><Icon name={icon} size={20} /></span><span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold">{label}</span>{note && <span className="mt-1 block text-sm text-muted">{note}</span>}</span><span className="text-muted group-open:rotate-90"><Icon name="right" size={17} /></span>
  </summary><div className="border-t border-line p-4">{children}</div></details>
}
function FileImport({ restore, onImport }: { restore?: boolean; onImport: (entries: EntryData[]) => Promise<string> }) {
  const [rows,setRows]=useState<EntryData[]>([])
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  return <div className="space-y-3">
    <p className="text-sm leading-relaxed text-muted">{restore ? 'Restore transactions from an Uno JSON or CSV backup. Existing transactions are kept; matching transactions are skipped.' : 'Import a CSV with date (YYYY-MM-DD), type (expense or withdrawal), amount, and optional category, description, account or currency columns. For non-PHP amounts, include an exchangeRate column with pesos per unit.'}</p>
    <label className="block text-sm font-bold">Choose {restore ? 'backup' : 'CSV'} file
      <input type="file" accept={restore ? '.json,.csv,application/json,text/csv' : '.csv,text/csv'} className={`${field} mt-1.5 file:mr-2 file:rounded-lg file:border-0 file:bg-[var(--uno-action,#22233c)] file:px-2 file:py-1 file:text-[var(--uno-on-action,white)]`} disabled={busy}
        onChange={async (e) => {
          const file=e.target.files?.[0]
          setRows([]); setStatus('')
          if (!file) return
          try {
            if (file.size > 4_000_000) throw Error('Choose a file smaller than 4 MB.')
            const entries=decodeBackup(await file.text(), !restore || /\.csv$/i.test(file.name))
            setRows(entries); setStatus(`${entries.length} valid ${entries.length === 1 ? 'transaction' : 'transactions'} ready to review.`)
          } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not read that file.') }
        }} />
    </label>
    {!!rows.length && <div className="space-y-2 rounded-xl border border-line bg-paper p-3"><ul className="space-y-1 text-sm text-muted">
      {rows.slice(0,3).map((row,i) => <li key={i}>{row.day} · {row.description || row.bank || 'Withdrawal'} · {money(row.cents)}</li>)}
    </ul><button className={accent} disabled={busy} onClick={async () => {
      setBusy(true)
      try { setStatus(await onImport(rows)); setRows([]) }
      catch (error) { setStatus(error instanceof Error ? error.message : 'Import failed.') }
      finally { setBusy(false) }
    }}>{busy ? 'Importing…' : 'Confirm import'}</button></div>}
    {status && <p role="status" className="text-sm font-semibold text-muted">{status}</p>}
  </div>
}
function Ordered<K extends string>({ items, labels, save }: { items: {key: K; enabled: boolean}[]; labels: (key:K) => readonly [string,string?]; save: (items: {key:K;enabled:boolean}[]) => void }) {
  const dragged=useRef<number | null>(null)
  function move(from: number, to: number) {
    if (to < 0 || to >= items.length || from === to) return
    const next=[...items]; next.splice(to,0,next.splice(from,1)[0]); save(next)
  }
  return <ul className="divide-y divide-line px-4">{items.map(({key,enabled},i) => {
    const [label,note]=labels(key)
    return <li key={key} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault(); if (dragged.current !== null) move(dragged.current,i); dragged.current=null}}
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 py-2">
      <span draggable onDragStart={e=>{dragged.current=i; e.dataTransfer.setData('text/plain',key); e.dataTransfer.effectAllowed='move'}} onDragEnd={()=>{dragged.current=null}} title="Drag to reorder" className="cursor-grab rounded-lg bg-paper px-2 py-2 text-lg font-extrabold text-muted" aria-hidden="true">⠿</span>
      <Toggle label={label} note={note} checked={enabled} change={()=>save(items.map(item=> item.key===key ? {...item,enabled:!enabled} : item))} />
      <div className="col-start-2 flex flex-wrap gap-2"><button className="min-h-11 rounded-lg px-2 text-sm font-bold text-muted hover:bg-paper disabled:opacity-45" onClick={()=>move(i,i-1)} disabled={i===0} aria-label={`Move ${label} up`}>↑ Up</button><button className="min-h-11 rounded-lg px-2 text-sm font-bold text-muted hover:bg-paper disabled:opacity-45" onClick={()=>move(i,i+1)} disabled={i===items.length-1} aria-label={`Move ${label} down`}>↓ Down</button></div>
    </li>
  })}</ul>
}
const explicitThemeIcons: IconName[] = ['screen','sun','moon','moon']
const directory: { title:string; tags:string; page:SettingsPage; anchor?:string }[] = [
  {title:'Themes & app color',tags:'appearance light dark amoled system currency php',page:'Settings',anchor:'appearance'},
  {title:'Statement PDF',tags:'download report month net withdrawals expenses',page:'Settings',anchor:'files'},
  {title:'Backup & Data',tags:'cloud sync supabase backup restore export json csv',page:'Settings',anchor:'files'},
  {title:'Import from other apps',tags:'csv data import',page:'Import'},
  {title:'About Uno & updates',tags:'version mascot about update',page:'Settings',anchor:'about'},
  {title:'Home sections & charts',tags:'donut expense distribution collapse budgets upcoming payments due window summary recent activity',page:'Home'},
  {title:'Quick actions',tags:'home reorder shortcuts receipt',page:'Quick actions'},
  {title:'Wallet & Balances',tags:'net worth debts receivables projected decimal account insight daily balance',page:'Preferences',anchor:'wallet'},
  {title:'Accounts & Transactions',tags:'last used default blank logging recent category list show balance goals',page:'Preferences',anchor:'logging'},
  {title:'Budgeting & Streaks',tags:'monthly cycle day logging goal',page:'Preferences',anchor:'cycles'},
  {title:'App Experience',tags:'motion landscape haptics vibration',page:'Preferences',anchor:'experience'},
  {title:'Wallet details',tags:'plans monthly recurring payments debt receivables personal savings goals',page:'Wallet details'},
]
export function Settings({ prefs, set, day, entries, sample, localProfile, page, change, exit, onImport, brand, saveStatus }: {
  prefs: Preferences; set: Set; day:string; entries:Entry[]; sample:boolean; localProfile:boolean; page:SettingsPage; change:(page:SettingsPage)=>void; exit:()=>void; onImport:(rows:EntryData[])=>Promise<string>; brand:ReactNode; saveStatus:string
}) {
  const [query, setQuery]=useState('')
  const [update,setUpdate]=useState('')
  const [anchor,setAnchor]=useState('')
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{window.scrollTo(0,0); heading.current?.focus({preventScroll:true})},[page])
  useEffect(()=>{if(anchor){document.getElementById(anchor)?.scrollIntoView({block:'start'}); setAnchor('')}},[anchor,page])
  const nav=(dest:SettingsPage)=>{setQuery('');change(dest)}
  const [from,to]=cycleFor(day,prefs.cycle)
  const ordinal=new Intl.PluralRules('en',{type:'ordinal'}).select(prefs.cycle)
  const suffix={one:'st',two:'nd',few:'rd',other:'th',zero:'th',many:'th'}[ordinal]
  const searchResults=directory.filter(x=>query.trim().toLowerCase().split(/\s+/).every(term=>`${x.title} ${x.tags}`.toLowerCase().includes(term)))
  return <div className="min-h-dvh bg-paper pb-24 text-ink">
    <header className="sticky top-0 z-10 bg-paper">
      <div className="mx-auto flex min-h-[69px] max-w-[864px] items-center justify-between gap-3 px-4 sm:px-7">
        <button type="button" className="grid size-11 place-items-center rounded-full border border-line bg-[var(--uno-panel,white)] text-mint-ink hover:bg-paper" aria-label="Go back" onClick={()=>query ? setQuery('') : page==='Settings' ? exit() : nav(page === 'Quick actions' ? 'Home' : 'Settings')}><Icon name="left" size={20} /></button>
        <span className="rounded-full border border-line bg-[var(--uno-panel,white)] px-3 py-1.5 text-xs font-bold text-muted">{sample ? 'Sample mode' : localProfile ? 'Local profile' : 'Personal account'}</span>
      </div>
    </header>
    <main key={page} data-uno-stagger className="mx-auto max-w-[864px] px-4 pt-4 sm:px-7 sm:pt-7">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 tabIndex={-1} ref={heading} className="text-[clamp(32px,8vw,45px)] leading-tight font-extrabold tracking-[-.055em] focus-visible:outline-none">{query ? 'Search results' : page}</h1><p className="mt-1 text-sm font-medium text-muted">{page==='Settings' ? 'Appearance, preferences, and your data.' : 'Fine-tune how Uno works for you.'}</p></div>
        {saveStatus && <span role="status" className="text-sm font-bold text-muted">{saveStatus}</span>}
      </div>
      {query ? <div className={`${card} divide-y divide-line`} aria-live="polite">{searchResults.length ? searchResults.map(hit=><Row key={hit.title} title={hit.title} note={hit.page} action={()=>{nav(hit.page); setAnchor(hit.anchor ?? '')}} />) : <p className="p-4 text-sm text-muted">No matching settings. Try “theme”, “backup”, or “streak”.</p>}</div> : page==='Settings' ? <>
        <div className="mb-5"><Group label="Customize Uno"><div className="divide-y divide-line">
          {([['Home','home','Customize your dashboard'],['Preferences','settings','Logging, balances and more']] as const).map(([name,icon,note])=><Row key={name} title={name} icon={icon} note={note} action={()=>nav(name)} />)}
        </div></Group></div>
        <div className="grid items-start gap-5 md:grid-cols-[1.15fr_1fr]">
          <div id="appearance" className="scroll-mt-24 space-y-5">
            <Group label="Appearance">
              <div className="space-y-4 p-4">
                <div><h3 className="text-sm font-extrabold">Theme</h3><p className="mt-1 text-sm text-muted">Pick the look that feels right.</p></div>
                <div role="group" aria-label="Theme" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {themes.map((theme,i)=><button key={theme} onClick={()=>set({theme})} aria-pressed={prefs.theme===theme} className={`flex min-h-19 flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2 text-sm font-extrabold ${prefs.theme===theme ? 'border-current bg-paper text-mint-ink' : 'border-line hover:bg-paper'}`}><Icon name={explicitThemeIcons[i]} size={21} />{theme}</button>)}
                </div>
                <div className="border-t border-line pt-4"><h3 className="text-sm font-extrabold">App Color</h3><p className="mt-1 text-sm text-muted">For buttons, highlights and progress.</p>
                  <div role="group" aria-label="App Color" className="mt-3 grid grid-cols-5 justify-items-start gap-1 sm:grid-cols-6">
                    {Object.entries(colors).map(([name,color])=><button key={name} title={name} aria-label={name} aria-pressed={prefs.color===color} onClick={()=>set({color})} className="grid size-11 place-items-center rounded-full aria-pressed:ring-2 aria-pressed:ring-current" ><span style={{backgroundColor:color}} className="grid size-8 place-items-center rounded-full text-[#111917]">{prefs.color===color && <Icon name="check" size={17} />}</span></button>)}
                    <label className="relative grid size-11 cursor-pointer place-items-center rounded-full focus-within:ring-2" title="Custom color"><span className="size-8 rounded-full bg-[conic-gradient(#f49b96,#ffe588,#80e2a4,#74c7fa,#cb9cfa,#f49b96)]" /><input type="color" aria-label="Custom color" value={prefs.color} onChange={e=>set({color:e.target.value})} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" /></label>
                  </div>
                </div>
              </div>
              <div className="border-t border-line"><Row icon="wallet" title="Currency" note="Base currency for all totals" value="PHP · ₱" /></div>
            </Group>
  
          </div>
          <div id="files" className="scroll-mt-24 space-y-5">
            <Group label="Statements"><Expand icon="bill" label="Generate Statement PDF" note="Week, month or year"><Statements entries={entries} day={day} sample={sample} /></Expand></Group>
            <Group label="Backup & Data">
              <div className="px-4 py-3"><Toggle label="Cloud Sync" note={sample || localProfile ? 'Sign in to sync with Supabase' : 'Connected to Supabase'} checked={!sample && !localProfile} change={()=>{}} disabled /></div>
              <div className="border-y border-line"><Row icon="downLeft" title="Import from other apps" note="Bring in a transaction CSV" action={()=>nav('Import')} /></div>
              <Expand icon="download" label="Manage local backup" note="Export or restore JSON and CSV">
                <div className="mb-4 flex flex-wrap gap-2">
                  <button className={button} onClick={()=>download(`uno-${day}.json`,JSON.stringify({version:1,entries:entries.map(({id: _id,...row})=>row)},null,2),'application/json')}>Export JSON</button>
                  <button className={button} onClick={()=>download(`uno-${day}.csv`,entriesCsv(entries),'text/csv;charset=utf-8')}>Export CSV</button>
                </div><FileImport restore onImport={onImport} />
              </Expand>
            </Group>
            <Group label="Planning"><Row icon="wallet" title="Wallet details" note="Set up planned payments, debts and a savings goal" action={()=>nav('Wallet details')} /></Group>
            <div id="about" className="scroll-mt-24"><Group label="About">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">{brand}<span className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-extrabold text-muted">v1.0.0</span><p className="w-full text-sm text-muted">Your personal expense &amp; ATM withdrawal companion</p></div>
              <div className="border-t border-line"><Row title="Check for updates" icon="history" action={()=>{setUpdate('Checking…'); void fetch('/uno-version.json',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();const data=await r.json();setUpdate(data.version==='1.0.0'?'You’re on the latest available version (v1.0.0).':`Available version: v${String(data.version)}. Reload Uno to update.`)}).catch(()=>setUpdate('Could not check for updates. Try again later.'))}} /></div>
              {update && <p role="status" className="px-4 pb-4 text-sm text-muted">{update}</p>}
            </Group></div>
          </div>
        </div>
      </> : page==='Home' ? <div className="grid items-start gap-5 md:grid-cols-2">
        <div className="space-y-5">
          <Group label="Shortcuts"><Row icon="plus" title="Quick actions" note="Choose and arrange shortcuts in the Home + menu" action={()=>nav('Quick actions')} /></Group>
          <Group label="Charts & timing"><SwitchRows prefs={prefs} set={set} rows={ [['distribution','Expense distribution chart','Replace Last 7 Days with a category donut.']] } />
            <div className="border-t border-line p-4"><h3 className="mb-2 text-sm font-extrabold">Payments due window</h3><div role="group" aria-label="Payments due window" className="flex flex-wrap gap-2">{windows.map(window=><button key={window} className={`min-h-11 rounded-full border px-3 text-sm font-bold ${prefs.window===window ? 'border-transparent bg-[var(--uno-accent)] text-[var(--uno-accent-text)]' : 'border-line bg-paper'}`} aria-pressed={prefs.window===window} onClick={()=>set({window})}>{window}</button>)}</div></div>
          </Group>
          <Group label="Fixed areas"><Row icon="lock" title="Always visible" note="The header shortcuts and greeting stay fixed." /></Group>
        </div>
        <Group label="Home sections"><Ordered items={prefs.sections.filter(item=>item.key !== 'budgets')} labels={key=>homeSections[key]} save={sections=>set({sections:[...sections,...prefs.sections.filter(item=>item.key === 'budgets')]})} /></Group>
      </div> : page==='Quick actions' ? <Group label="Arrange shortcuts"><Ordered items={prefs.shortcuts} labels={key=>[shortcuts[key]]} save={shortcuts=>set({shortcuts})} /></Group>
        : page==='Import' ? <Group label="Transaction CSV"><div className="p-4"><FileImport onImport={onImport} /></div></Group>
        : page==='Wallet details' ? <WalletDetails day={day} prefs={prefs} set={set} />
        : <div className="grid items-start gap-5 md:grid-cols-2">
          <div className="space-y-5">
            <div id="wallet" className="scroll-mt-24"><Group label="Wallet & Balances">
              <Expand icon="wallet" label="Net worth calculation" note="Choose what to count or deduct"><SwitchRows prefs={prefs} set={set} rows={ [['includeDebts','Include debts','Deduct outstanding money you owe.'],['includeReceivables','Include receivables','Count money people owe you.'],['projected','Use projected total','Deduct payments in your upcoming window.']] } /></Expand>
              <div className="border-t border-line"><SwitchRows prefs={prefs} set={set} rows={ [['decimals','Show decimal points','Show cents on balance and spending totals.'],['accountInsight','Show insight on Accounts'],['dailyBalance','Show daily balance on Accounts']] } /></div>
              <div className="border-t border-line"><Row title="Wallet details" action={()=>nav('Wallet details')} /></div>
            </Group></div>
            <div id="cycles" className="scroll-mt-24"><Group label="Budgeting & Streaks">
              <div className="p-4"><h3 className="mb-2 text-sm font-extrabold">Monthly budget cycle starts on</h3><div className="flex items-center gap-3"><button className={`${button} w-11`} aria-label="Earlier cycle start" disabled={prefs.cycle===1} onClick={()=>set({cycle:prefs.cycle-1})}>−</button><output className="min-w-12 text-center text-lg font-extrabold">{prefs.cycle}{suffix}</output><button className={`${button} w-11`} aria-label="Later cycle start" disabled={prefs.cycle===31} onClick={()=>set({cycle:prefs.cycle+1})}>+</button></div>
                <div className="mt-3 rounded-xl border border-line bg-paper p-3"><p className="text-sm font-extrabold">Current cycle preview</p><p className="mt-1 text-sm text-muted">{humanDay(from,{dateStyle:'long'})} to {humanDay(to,{dateStyle:'long'})}</p></div></div>
              <div className="border-t border-line px-4 py-3"><Toggle label="Home streaks" checked={prefs.homeStreak} change={()=>set({homeStreak:!prefs.homeStreak})} /><span className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-bold text-muted">Daily logging</span>
                <label className="mt-3 block text-sm font-extrabold">Change streak goal<select className={`${field} mt-1.5`} value={prefs.streakGoal} onChange={e=>set({streakGoal:+e.target.value as Preferences['streakGoal']})}>{streakGoals.map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
              </div>
            </Group></div>
          </div>
          <div className="space-y-5">
            <div id="logging" className="scroll-mt-24"><Group label="Accounts & Transactions">
              <fieldset className="px-4 py-3"><legend className="px-1 pt-3 text-sm font-extrabold">Account when logging</legend>
                <div className="grid gap-2">{modes.map((mode,i)=><label key={mode} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm">
                  <input className="size-4 accent-[var(--uno-accent)]" type="radio" name="account-logging" checked={prefs.mode===mode} onChange={()=>set({mode})} /><span><span className="block font-extrabold">{mode}</span><span className="text-muted">{['Reuse the most recently logged account.', 'Start with one chosen account.', 'Leave it empty until you choose.'][i]}</span></span>
                </label>)}</div>
                {prefs.mode==='Default account' && <label className="mt-3 block text-sm font-extrabold">Default account name<input className={`${field} mt-1`} key={prefs.defaultAccount} defaultValue={prefs.defaultAccount} maxLength={60} onBlur={e=>set({defaultAccount:e.target.value.trim() || 'Cash'})} /></label>}
              </fieldset>
              <div className="border-t border-line"><SwitchRows prefs={prefs} set={set} rows={ [['showGoalsBalance','Show balance with goals'],['recentLogging','Show recent transactions','Quickly reuse a recent transaction when logging.'],['categoryList','Use category list view','Choose a dropdown instead of the category grid.']] } /></div>
            </Group></div>
            <div id="experience" className="scroll-mt-24"><Group label="App Experience"><SwitchRows prefs={prefs} set={set} rows={ [['landscape','Enable landscape mode','Use a wider layout on horizontal screens.'],['reduceMotion','Reduce Motion & Effects','Remove interface transitions.'],['haptics','Device haptics','Use touch feedback when supported by your device.']] } /></Group></div>
          </div>
        </div>}
    </main>
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto mx-auto flex min-h-14 w-full max-w-md items-center gap-3 rounded-full border border-line bg-[var(--uno-panel,white)] px-4 shadow-[0_10px_28px_#0003] focus-within:ring-2 focus-within:ring-mint-ink">
        <span className="text-mint-ink"><Icon name="search" size={20} /></span><input aria-label="Search settings" type="search" placeholder="Search settings" className="h-12 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none! placeholder:text-muted" value={query} onChange={e=>setQuery(e.target.value)} />{query && <button aria-label="Clear settings search" className="grid size-11 place-items-center rounded-full hover:bg-paper" onClick={()=>setQuery('')}><Icon name="close" size={17} /></button>}
      </div>
    </div>
  </div>
}

function WalletDetails({day,prefs,set}:{day:string;prefs:Preferences;set:Set}) {
  const [name,setName]=useState(''),[amount,setAmount]=useState(''),[date,setDate]=useState(day),[monthly,setMonthly]=useState(false)
  const numbers=[['debt','Debt still owed'],['receivable','Money owed to you'],['goalTarget','Savings target'],['goalSaved','Already saved']] as const
  return <div className="grid items-start gap-5 md:grid-cols-2">
    <Group label="Balances & Savings"><div className="space-y-3 p-4">
      <label className="block text-sm font-bold">Featured goal name<input className={`${field} mt-1`} maxLength={60} defaultValue={prefs.goalName} onBlur={e=>set({goalName:e.target.value.trim()})} placeholder="e.g. Emergency fund" /></label>
      {numbers.map(([key,label])=><label key={key} className="block text-sm font-bold">{label} (₱)<input className={`${field} mt-1`} type="number" step="0.01" min="0" max="9999999.99" defaultValue={prefs[key]/100 || ''} placeholder="0.00" onBlur={e=>{if(e.target.validity.valid)set({[key]:minor(Math.round(+e.target.value*100))})}} /></label>)}
    </div></Group>
    <Group label="Planned payments"><div className="space-y-3 p-4">
      {prefs.plans.map((p,i)=><div key={i} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper p-2 text-sm"><span><b>{p.name}</b><br/>{humanDay(p.day)} · {money(p.cents)}{p.monthly ? ' · Monthly' : ''}</span><button className={button} aria-label={`Remove ${p.name}`} onClick={()=>set({plans:prefs.plans.filter((_,j)=>j!==i)})}><Icon name="trash" size={16} /></button></div>)}
      <form className="space-y-2" onSubmit={e=>{e.preventDefault();const cents=minor(Math.round(+amount*100));if(name.trim()&&cents&&date&&prefs.plans.length<30){set({plans:[...prefs.plans,{name:name.trim(),cents,day:date,monthly}]});setName('');setAmount('')}}}>
        <label className="block text-sm font-bold">Payment name<input className={`${field} mt-1`} required maxLength={60} value={name} onChange={e=>setName(e.target.value)} /></label>
        <label className="block text-sm font-bold">Amount (₱)<input className={`${field} mt-1`} type="number" required min=".01" max="9999999.99" step=".01" value={amount} onChange={e=>setAmount(e.target.value)} /></label>
        <label className="block text-sm font-bold">First due date<input className={`${field} mt-1`} type="date" required min={day} max="2100-12-31" value={date} onChange={e=>setDate(e.target.value)} /></label>
        <Toggle label="Repeat monthly" checked={monthly} change={()=>setMonthly(!monthly)} />
        <button className={accent} disabled={prefs.plans.length>=30}>Add planned payment</button>
      </form>
    </div></Group>
  </div>
}
