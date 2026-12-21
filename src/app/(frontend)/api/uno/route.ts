import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { parseEntry } from '@/lib/uno'
import { entryKey, normalizePreferences } from '@/lib/uno-preferences'
import type { Transaction } from '@/payload-types'

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const error = (message: string, status: number) => json({ error: message }, status)
const view = ({ id, kind, cents, day, category, description, bank, notes, currency, originalAmount, exchangeRate, accountName }: Transaction) =>
  ({ id, kind, cents, day, category: category ?? null, description: description ?? '', bank: bank ?? '', notes: notes ?? '', currency, originalAmount, exchangeRate, accountName })

export async function GET() {
  try {
    const user = await appAuth.currentUser()
    if (!user) return json({ account: null, entries: [] })
    const payload = await getPayloadClient()
    const { docs } = await payload.find({
      collection: 'transactions', user, overrideAccess: false, depth: 0,
      where: { owner: { equals: user.id } }, pagination: false, sort: ['-day', '-createdAt'],
    })
    const profile = await payload.findByID({ collection: 'users', id: user.id, user, overrideAccess: false, depth: 0 })
    return json({ account: { email: user.email }, entries: docs.map(view), preferences: normalizePreferences(profile.preferences) })
  } catch {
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
      await appAuth.logout()
      return json({ ok: true })
    }
    if (input.action === 'login' || input.action === 'signup') {
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
      const password = typeof input.password === 'string' ? input.password : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        !password || password.length > 128 || (input.action === 'signup' && password.length < 12)) {
        return error('Enter a valid email and password. New passwords need at least 12 characters.', 400)
      }
      if (input.action === 'signup') {
        const payload = await getPayloadClient()
        try {
          await payload.create({
            collection: 'users', data: { email, password, accountSlot: 'personal' },
            context: { unoRegistration: true }, overrideAccess: false,
          })
        } catch (cause) {
          if (cause instanceof Error && ['ValidationError', 'APIError'].includes(cause.name)) {
            return error('This tracker may already have its personal account. Try signing in instead.', 409)
          }
          throw cause
        }
      }
      try {
        if (!await appAuth.login(email, password, input.keep === true)) throw new Error('No session')
      } catch {
        return error('Could not sign in. Check your email and password, or try again in a few minutes.', 401)
      }
      return json({ ok: true })
    }
    const user = await appAuth.currentUser()
    if (!user) return error('Your session ended. Sign in again to save changes.', 401)
    const payload = await getPayloadClient()
    const { id } = input
    const hasId = (typeof id === 'string' && id.length > 0 && id.length <= 128) ||
      (typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    const scope = { collection: 'transactions' as const, user, overrideAccess: false as const, depth: 0 }
    if (input.action === 'preferences') {
      if (!input.preferences || typeof input.preferences !== 'object' || Array.isArray(input.preferences)) return error('Invalid preferences.', 400)
      const preferences = normalizePreferences(input.preferences)
      await payload.update({ collection: 'users', id: user.id, user, overrideAccess: false, depth: 0,
        context: { unoPreferences: true }, data: { preferences } })
      return json({ preferences })
    }
    if (input.action === 'import') {
      if (!Array.isArray(input.entries) || input.entries.length > 100 || !input.entries.length) return error('Import between 1 and 100 entries at a time.', 400)
      const parsed = input.entries.map((value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? parseEntry(value as Record<string, unknown>) : null)
      if (parsed.some((row: unknown) => !row)) return error('Import contains an invalid entry.', 400)
      const existing = await payload.find({ ...scope, pagination: false })
      const counts = new Map<string, number>()
      for (const doc of existing.docs.map(view)) counts.set(entryKey(doc), (counts.get(entryKey(doc)) ?? 0) + 1)
      const entries = []
      for (const entry of parsed as NonNullable<ReturnType<typeof parseEntry>>[]) {
        const key = entryKey(entry)
        const count = counts.get(key) ?? 0
        if (count) { counts.set(key, count - 1); continue }
        try { entries.push(view(await payload.create({ ...scope, data: { ...entry, owner: user.id } }))) }
        catch { return json({ entries, partial: true }) }
      }
      return json({ entries })
    }
    if (input.action === 'delete' && hasId) {
      await payload.delete({ ...scope, id })
      return json({ ok: true })
    }
    if (input.action !== 'save' || (id != null && !hasId)) return error('Invalid request.', 400)
    const entry = parseEntry(input)
    if (!entry) return error('Enter a valid amount, date and transaction details.', 400)
    const doc = hasId
      ? await payload.update({ ...scope, id, data: entry })
      : await payload.create({ ...scope, data: { ...entry, owner: user.id } })
    return json({ entry: view(doc) })
  } catch {
    return error('Could not complete that request. Please try again.', 503)
  }
}
