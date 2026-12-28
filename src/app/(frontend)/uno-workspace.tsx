import type { CSSProperties } from 'react'
import { useState } from 'react'
import { defaultInbox, noticeOptions, profileLimit, type Inbox, type LocalProfile, type Notice } from '@/lib/uno-local'
import { humanDay } from '@/lib/uno'
import { Icon, input, outline, primary, surface } from './uno-ui'

const badge = 'shrink-0 rounded-xl bg-[#d9efde] px-2.5 py-1.5 text-xs font-extrabold text-[#24583a] in-[[data-uno-theme=dark]]:bg-[#243e2e] in-[[data-uno-theme=dark]]:text-[#b7ebc5] in-[[data-uno-theme=amoled]]:bg-[#243e2e] in-[[data-uno-theme=amoled]]:text-[#b7ebc5]'

export function Profiles({ profiles, activeId, email, busy, accountReady, select, create, update, signIn, logout, wallet, accountName, updateAccountName }: {
  profiles: LocalProfile[]; activeId: string; email?: string; busy: boolean; accountReady: boolean
  select: (id: string) => void; create: (name: string) => void; update: (id: string, patch: { name?: string; preferred?: string }) => void
  signIn: () => void; logout: () => void; wallet: () => void
  accountName: string; updateAccountName: (name: string) => void
}) {
  const profile = profiles.find(item => item.id === activeId)
  const [name, setName] = useState('')
  return <div data-uno-stagger className="space-y-4">
    <section className={`${surface} space-y-4 p-4 sm:p-5`}>
      <div>
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-extrabold">Local profiles</h2><span className={badge}>{profiles.length}/{profileLimit}</span></div>
        <p className="mt-1 text-sm text-muted">Each profile has its own transactions and settings in this browser. No sign-in needed.</p>
      </div>
      {profile && <Rename key={profile.id} profile={profile} update={value => update(profile.id, { name: value })} />}
      <ul data-uno-stagger className="space-y-2">
        {profiles.map(item => {
          const isCurrent = item.id === activeId
          return <li key={item.id}><button type="button" aria-pressed={isCurrent} onClick={() => select(item.id)} className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-[19px] border bg-paper px-3.5 py-2.5 text-left hover:brightness-110 ${isCurrent ? 'border-mint-ink' : 'border-line'}`}>
            <span className="min-w-0"><span className="block break-words text-[15px] font-extrabold">{item.name}</span><span className="mt-0.5 block text-sm text-muted">{isCurrent ? 'Active in this browser' : 'Local profile'}</span></span>
            {isCurrent ? <span className={`${badge} motion-safe:animate-uno-accent`}>Current</span> : <Icon name="right" size={17} />}
          </button></li>
        })}
      </ul>
      {profiles.length < profileLimit ? <form className="space-y-2" onSubmit={event => { event.preventDefault(); const value = name.trim(); if (value) { create(value); setName('') } }}>
        <label htmlFor="uno-new-profile" className="text-sm font-bold text-muted">Create another profile</label>
        <div className="flex gap-2"><input id="uno-new-profile" required maxLength={40} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Personal, Family" className={`${input} min-w-0 flex-1 rounded-2xl`} /><button className={`${primary} shrink-0 px-3!`} disabled={!name.trim()}><Icon name="plus" size={16} /> Create</button></div>
      </form> : <p className="text-sm text-muted">You’ve reached the limit of {profileLimit} local profiles.</p>}
    </section>
    <section className={`${surface} p-4 sm:p-5`}>
      <h2 className="text-lg font-extrabold">Preferred name</h2>
      <p className="mt-1 text-sm text-muted">Choose how Uno greets you on Home.</p>
      {profile ? <PreferredName key={profile.id} value={profile.preferred} update={value => update(profile.id, { preferred: value })} /> : activeId === 'cloud' ? <PreferredName key={`cloud-${accountName}`} value={accountName} update={updateAccountName} /> : <p className="mt-3 rounded-xl bg-paper p-3 text-sm text-muted">Select a local profile above or sign in to set a preferred name.</p>}
    </section>
    <section className={`${surface} p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-extrabold">Uno account</h2><span className={badge}>Optional</span></div>
      <p className="mt-1 break-words text-sm text-muted">{email ? `Signed in as ${email}.` : 'Sign in to use your existing online tracker. Your local profiles stay separate.'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {email ? <>
          <button type="button"className={`${primary} ${activeId === 'cloud' ? 'disabled:cursor-default!' : ''}`} disabled={activeId === 'cloud' || busy} onClick={() => select('cloud')}><Icon name="cloud" size={17} /> {activeId === 'cloud' ? 'Online tracker active' : 'Use online tracker'}</button>
          <button type="button" className={outline} disabled={busy} onClick={logout}>{busy ? 'Signing out…' : 'Sign out'}</button>
        </> : <button type="button" className={outline} disabled={!accountReady} onClick={signIn}><Icon name="lock" size={16} /> {accountReady ? 'Sign in' : 'Checking account…'}</button>}
      </div>
    </section>
  </div>
}

function Rename({ profile, update }: { profile: LocalProfile; update: (name: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(profile.name)
  return <div className="rounded-[19px] border border-line bg-paper p-3.5">
    {editing ? <form data-uno-reveal className="space-y-2" onSubmit={event => { event.preventDefault(); if (name.trim()) { update(name.trim()); setEditing(false); requestAnimationFrame(() => document.getElementById('uno-edit-profile')?.focus()) } }}>
      <label htmlFor="uno-rename" className="text-sm font-bold text-muted">Active profile name</label>
      <div className="flex flex-wrap gap-2"><input id="uno-rename" autoFocus required maxLength={40} className={`${input} min-w-[120px] flex-1`} value={name} onChange={event => setName(event.target.value)} /><button className={primary} disabled={!name.trim()}>Save</button><button type="button" className={outline} onClick={() => { setEditing(false); requestAnimationFrame(() => document.getElementById('uno-edit-profile')?.focus()) }}>Cancel</button></div>
    </form> : <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-sm text-muted">Active profile name</p><p className="break-words font-extrabold">{profile.name}</p></div><button type="button" id="uno-edit-profile" className={outline} aria-label="Edit active profile name" onClick={() => { setName(profile.name); setEditing(true) }}><Icon name="edit" size={16} /> Edit</button></div>}
  </div>
}

function PreferredName({ value, update }: { value: string; update: (name: string) => void }) {
  const [name, setName] = useState(value)
  return <form className="mt-3 flex gap-2" onSubmit={event => { event.preventDefault(); const next = name.trim(); update(next); setName(next) }}>
    <input aria-label="Preferred name" maxLength={40} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Alex" className={`${input} min-w-0 flex-1 rounded-2xl`} />
    <button className={primary} disabled={name.trim() === value}>Save</button>
  </form>
}

function NoticeSwitch({ title, description, checked, disabled, change }: { title: string; description: string; checked: boolean; disabled?: boolean; change: (checked: boolean) => void }) {
  return <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
    <span><span className="block text-[15px] font-extrabold">{title}</span><span className="mt-1 block text-sm text-muted">{description}</span></span>
    <span className="relative flex h-11 w-12 shrink-0 items-center"><input type="checkbox" role="switch" aria-label={title} checked={checked} disabled={disabled} onChange={event => change(event.target.checked)} className="peer sr-only" /><span className="h-7 w-full rounded-full border border-line bg-[#56645c] peer-checked:bg-[#4b855d] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-disabled:opacity-60" /><span className="absolute left-1 size-5 rounded-full bg-white motion-safe:transition-transform peer-checked:translate-x-5" /></span>
  </label>
}

export function Notifications({ inbox, items, sample, change }: { inbox: Inbox; items: Notice[]; sample: boolean; change: (patch: Partial<Inbox>) => void }) {
  const [tab, setTab] = useState<'Notifications' | 'Settings'>('Notifications')
  return <div className="space-y-4">
    <div role="group" aria-label="Notification view" style={{ '--n': 2, '--gap': '4px', '--pad': '4px', '--pill': '#426f50' } as CSSProperties} className="uno-tabs grid grid-cols-2 gap-1 rounded-[19px] border border-line bg-[var(--uno-panel,white)] p-1">
      {(['Notifications', 'Settings'] as const).map(option => <button type="button" key={option} aria-pressed={option === tab} onClick={() => setTab(option)} className="min-h-11 rounded-[14px] text-sm font-extrabold text-muted aria-pressed:text-white">{option}</button>)}
    </div>
    {tab === 'Notifications' ? <>
      <div className="flex min-h-11 items-center justify-between gap-3"><p aria-live="polite" className="text-sm text-muted">{sample ? 'Sample inbox' : `${items.length} ${items.length === 1 ? 'notification' : 'notifications'}`}</p>{!!items.length && <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-[var(--uno-panel,white)] px-3 text-sm font-extrabold text-coral-ink hover:bg-paper" onClick={() => change({ dismissed: [...new Set([...inbox.dismissed, ...items.map(item => item.id)])].slice(-200) })}><Icon name="close" size={17} /> Clear all</button>}</div>
      {items.length ? <ul data-uno-stagger className="space-y-3">{items.map(item => <li key={item.id} className={`${surface} flex items-start gap-3 p-4`}>
        <span className={`grid size-11 place-items-center ${badge}`}><Icon name={item.icon} size={20} /></span>
        <div className="min-w-0"><p className="text-sm font-bold text-muted">{item.label} · {humanDay(item.day)}</p><h2 className="mt-0.5 break-words text-[16px] font-extrabold">{item.title}</h2><p className="mt-1 break-words text-sm text-muted">{item.body}</p></div>
      </li>)}</ul> : <div data-uno-reveal className={`${surface} px-4 py-8 text-center`}><span className="inline-flex text-mint-ink"><Icon name="bell" /></span><h2 className="mt-2 text-lg font-extrabold">{inbox.enabled ? 'You’re all caught up' : 'Notifications are off'}</h2><p className="mt-1 text-sm text-muted">{inbox.enabled ? 'New reminders and updates will appear here.' : 'Turn them back on in the Settings tab.'}</p></div>}
    </> : <section data-uno-stagger aria-label="Notification settings" className="space-y-3">
      <div className={`${surface} space-y-3 p-4`}>
        <NoticeSwitch title="Notifications" description="Show reminders and activity updates inside Uno." checked={inbox.enabled} change={enabled => change({ enabled })} />
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[17px] bg-paper p-3">
          <div><label htmlFor="uno-reminder-time" className="text-sm font-extrabold">Reminder time</label><p className="mt-1 text-sm text-muted">Daily and upcoming check-ins · Philippine time.</p></div>
          <input id="uno-reminder-time" type="time" className={`${input} w-auto`} value={inbox.time} disabled={!inbox.enabled} onChange={event => change({ time: event.target.value || defaultInbox.time })} />
        </div>
      </div>
      {noticeOptions.map(([key, label, description]) => <div className={`${surface} p-4`} key={key}><NoticeSwitch title={label} description={description} checked={inbox.options[key]} disabled={!inbox.enabled} change={checked => change({ options: { ...inbox.options, [key]: checked } })} /></div>)}
      <p className="px-1 text-sm text-muted">Reminders appear while using Uno. They aren’t push notifications.</p>
    </section>}
  </div>
}
