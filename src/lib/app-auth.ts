import { cookies } from 'next/headers'
import { createPayloadRequest, logoutOperation } from 'payload'
import { getPayloadClient } from '@/lib/payload'

const cookie = 'app-session'
const preview = Boolean(process.env.FIGMA_PUBLIC_URL) && process.env.NODE_ENV === 'development'
const options = {
  path: '/', httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || preview,
  sameSite: preview ? 'none' as const : 'lax' as const,
  partitioned: preview,
}

export function createAppAuth(collection: 'users') {
  async function session() {
    const token = (await cookies()).get(cookie)?.value
    if (!token) return null
    const payload = await getPayloadClient()
    const { user } = await payload.auth({ headers: new Headers({ Authorization: `JWT ${token}`, DisableAutologin: 'true' }) })
    return user?.collection === collection ? { user, token } : null
  }
  return {
    currentUser: async () => (await session())?.user ?? null,
    async login(email: string, password: string, keep: boolean) {
      const payload = await getPayloadClient()
      const { token, exp } = await payload.login({ collection, data: { email, password }, overrideAccess: false })
      if (!token) return false
      const maxAge = Math.max(0, (exp ?? 0) - Math.floor(Date.now() / 1000))
      ;(await cookies()).set(cookie, token, { ...options, ...(keep ? { maxAge } : {}) })
      return true
    },
    async logout() {
      try {
        const active = await session()
        if (active) {
          const payload = await getPayloadClient()
          const req = await createPayloadRequest({ payload, user: active.user })
          await logoutOperation({ collection: payload.collections[collection], req })
        }
      } finally {
        ;(await cookies()).set(cookie, '', { ...options, maxAge: 0 })
      }
    },
  }
}

export const appAuth = createAppAuth('users')
