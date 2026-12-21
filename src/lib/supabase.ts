import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

// Public values ang URL at publishable key; RLS ang nagpoprotekta sa data.
const url = process.env.SUPABASE_URL || 'https://pjfbuvypgtbrkowotelz.supabase.co'
const key = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_yg8lfhBDEJo5WUSGMFdmNQ_2Uhh7GnK'

const keepCookie = 'uno-keep'
const preview = Boolean(process.env.FIGMA_PUBLIC_URL) && process.env.NODE_ENV === 'development'
const base = {
  path: '/', httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || preview,
  sameSite: preview ? 'none' as const : 'lax' as const,
  partitioned: preview,
}

/** `keep` = "Stay signed in". Ipinapasa lang ito kapag nagla-login. */
export async function getSupabase(keep?: boolean) {
  const store = await cookies()
  const remember = keep ?? store.get(keepCookie)?.value === '1'
  if (keep !== undefined) store.set(keepCookie, keep ? '1' : '', { ...base, maxAge: keep ? 60 * 60 * 24 * 30 : 0 })
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) {
          // Kapag hindi "keep", session cookie lang: walang maxAge at expires.
          const maxAge = !value ? 0 : remember ? options.maxAge : undefined
          store.set(name, value, { ...base, ...(maxAge === undefined ? {} : { maxAge }) })
        }
      },
    },
  })
}
