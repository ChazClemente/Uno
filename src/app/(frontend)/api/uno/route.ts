import { getSupabase } from '@/lib/supabase'
import { parseEntry, type Entry, type EntryData } from '@/lib/uno'
import { normalizeInbox } from '@/lib/uno-local'
import { entryKey, normalizePreferences } from '@/lib/uno-preferences'

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const error = (message: string, status: number) => json({ error: message }, status)
type Client = Awaited<ReturnType<typeof getSupabase>>
type Row = Omit<Entry, 'originalAmount' | 'exchangeRate' | 'accountName' | 'paidWith'> &
  { original_amount: number | null; exchange_rate: number | null; account_name: string; paid_with: 'cash' | 'card' }

const columns = 'id,kind,cents,day,category,description,bank,notes,currency,original_amount,exchange_rate,account_name,paid_with'
const view = ({ original_amount, exchange_rate, account_name, paid_with, ...row }: Row): Entry =>
  ({ ...row, originalAmount: original_amount, exchangeRate: exchange_rate, accountName: account_name, paidWith: paid_with })
const record = ({ originalAmount, exchangeRate, accountName, currency, paidWith, ...entry }: EntryData) =>
  ({ ...entry, currency: currency ?? 'PHP', original_amount: originalAmount ?? null, exchange_rate: exchangeRate ?? null, account_name: accountName ?? '', paid_with: paidWith === 'card' ? 'card' : 'cash' })

// Hanggang 1,000 rows lang bawat request sa Supabase, kaya paunti-unti ang basa.
async function allEntries(db: Client) {
  const rows: Row[] = []
  for (;;) {
    const { data, error: failed } = await db.from('transactions').select(columns)
      .order('day', { ascending: false }).order('created_at', { ascending: false }).order('id')
      .range(rows.length, rows.length + 999)
    if (failed) throw failed
    if (!data.length) return rows.map(view)
    rows.push(...data as Row[])
  }
}

export async function GET() {
  try {
    const db = await getSupabase()
    const { data: { user } } = await db.auth.getUser()
    if (!user) return json({ account: null, entries: [] })
    const [entries, saved] = await Promise.all([
      allEntries(db),
      db.from('preferences').select('data,inbox').maybeSingle(),
    ])
    if (saved.error) throw saved.error
    return json({
      account: { email: user.email }, entries,
      preferences: normalizePreferences(saved.data?.data), inbox: normalizeInbox(saved.data?.inbox),
    })
  } catch (cause) {
    console.error('uno GET', cause)
    return error('Could not load your tracker. Please try again.', 503)
  }
}

export async function POST(request: Request) {
  if (request.headers.get('x-uno-request') !== '1' ||
    !request.headers.get('content-type')?.startsWith('application/json') ||
    ['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '')) {
    return error('Request not allowed.', 403)
  }
  const input = await request.json().catch(() => null)
  if (!input || typeof input !== 'object' || Array.isArray(input)) return error('Invalid request.', 400)
  try {
    if (input.action === 'logout') {
      const db = await getSupabase()
      await db.auth.signOut({ scope: 'local' })
      return json({ ok: true })
    }
    if (input.action === 'login' || input.action === 'signup') {
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
      const password = typeof input.password === 'string' ? input.password : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        !password || password.length > 128 || (input.action === 'signup' && password.length < 12)) {
        return error('Enter a valid email and password. New passwords need at least 12 characters.', 400)
      }
      const db = await getSupabase(input.keep === true)
      if (input.action === 'signup') {
        const { data, error: failed } = await db.auth.signUp({ email, password })
        if (failed) return error('Could not create the account. Try signing in, or try again later.', 409)
        if (!data.session) return error('Check your email to confirm your account, then sign in.', 403)
      } else {
        const { error: failed } = await db.auth.signInWithPassword({ email, password })
        if (failed) return error('Could not sign in. Check your email and password, or try again in a few minutes.', 401)
      }
      return json({ ok: true })
    }
    const db = await getSupabase()
    const { data: { user } } = await db.auth.getUser()
    if (!user) return error('Your session ended. Sign in again to save changes.', 401)
    const { id } = input
    const hasId = typeof id === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)

    if (input.action === 'preferences' || input.action === 'inbox') {
      const value = input[input.action]
      if (!value || typeof value !== 'object' || Array.isArray(value)) return error('Invalid preferences.', 400)
      const clean = input.action === 'inbox' ? normalizeInbox(value) : normalizePreferences(value)
      const { error: failed } = await db.from('preferences').upsert({
        user_id: user.id, [input.action === 'inbox' ? 'inbox' : 'data']: clean, updated_at: new Date().toISOString(),
      })
      if (failed) throw failed
      return json({ [input.action]: clean })
    }
    if (input.action === 'import') {
      if (!Array.isArray(input.entries) || input.entries.length > 100 || !input.entries.length) return error('Import between 1 and 100 transactions at a time.', 400)
      const parsed = input.entries.map((value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? parseEntry(value as Record<string, unknown>) : null)
      if (parsed.some((row: unknown) => !row)) return error('Import contains an invalid transaction.', 400)
      const counts = new Map<string, number>()
      for (const entry of await allEntries(db)) counts.set(entryKey(entry), (counts.get(entryKey(entry)) ?? 0) + 1)
      const fresh = (parsed as EntryData[]).filter(entry => {
        const key = entryKey(entry), count = counts.get(key) ?? 0
        if (count) counts.set(key, count - 1)
        return !count
      })
      if (!fresh.length) return json({ entries: [] })
      const { data, error: failed } = await db.from('transactions').insert(fresh.map(record)).select(columns)
      if (failed) throw failed
      return json({ entries: (data as Row[]).map(view) })
    }
    if (input.action === 'delete' && hasId) {
      const { error: failed } = await db.from('transactions').delete().eq('id', id)
      if (failed) throw failed
      return json({ ok: true })
    }
    if (input.action !== 'save' || (id != null && !hasId)) return error('Invalid request.', 400)
    const entry = parseEntry(input)
    if (!entry) return error('Enter a valid amount, date and transaction details.', 400)
    const query = hasId
      ? db.from('transactions').update(record(entry)).eq('id', id)
      : db.from('transactions').insert(record(entry))
    const { data, error: failed } = await query.select(columns).single()
    if (failed) throw failed
    return json({ entry: view(data as Row) })
  } catch (cause) {
    console.error('uno POST', cause)
    return error('Could not complete that request. Please try again.', 503)
  }
}
