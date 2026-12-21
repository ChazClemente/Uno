import type { Access, CollectionConfig } from 'payload'
import { normalizePreferences } from '@/lib/uno-preferences'

const self: Access = ({ req: { user } }) =>
  user?.collection === 'users' ? { id: { equals: user.id } } : false

export const Users: CollectionConfig = {
  slug: 'users',
  auth: { tokenExpiration: 60 * 60 * 24 * 30, maxLoginAttempts: 5, lockTime: 10 * 60 * 1000, useSessions: true },
  admin: { hidden: true },
  access: {
    admin: () => false,
    create: ({ req }) => req.context.unoRegistration === true,
    read: self,
    update: (args) => args.req.context.unoPreferences === true ? self(args) : false,
    delete: () => false,
  },
  hooks: { beforeValidate: [({ data, operation }) => operation === 'create' ? { ...data, accountSlot: 'personal' } : data] },
  fields: [{
    name: 'accountSlot', type: 'text', unique: true, required: true,
    access: { read: () => false, create: () => false, update: () => false },
  }, {
    name: 'preferences', type: 'json',
    hooks: { beforeValidate: [({ value }) => value == null ? value : normalizePreferences(value)] },
  }],
}
