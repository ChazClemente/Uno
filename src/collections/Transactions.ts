import { APIError, type Access, type CollectionConfig } from 'payload'
import { categories, currencies, parseEntry } from '@/lib/uno'

const owned: Access = ({ req: { user } }) =>
  user?.collection === 'users' ? { owner: { equals: user.id } } : false

export const Transactions: CollectionConfig = {
  slug: 'transactions',
  admin: { hidden: true },
  access: {
    create: ({ req }) => req.user?.collection === 'users',
    read: owned,
    update: owned,
    delete: owned,
  },
  hooks: {
    beforeValidate: [({ data, originalDoc, req, operation }) => {
      const combined = { ...originalDoc, ...data }
      const entry = parseEntry({
        ...combined, description: combined.description ?? '', bank: combined.bank ?? '', notes: combined.notes ?? '',
      })
      if (!entry) throw new APIError('Enter a valid amount, date and transaction details.', 400)
      return { ...data, ...entry, ...(operation === 'create' ? { owner: req.user?.id } : {}) }
    }],
  },
  fields: [
    {
      name: 'owner', type: 'relationship', relationTo: 'users', required: true, index: true, maxDepth: 0,
      access: { create: () => false, update: () => false },
    },
    { name: 'kind', type: 'select', options: ['withdrawal', 'expense'], required: true },
    { name: 'cents', type: 'number', required: true, min: 1, max: 999999999 },
    { name: 'day', type: 'text', required: true, index: true },
    { name: 'category', type: 'select', options: [...categories] },
    { name: 'description', type: 'text', maxLength: 100 },
    { name: 'bank', type: 'text', maxLength: 100 },
    { name: 'notes', type: 'textarea', maxLength: 300 },
    { name: 'currency', type: 'select', options: [...currencies] },
    { name: 'originalAmount', type: 'number' },
    { name: 'exchangeRate', type: 'number' },
    { name: 'accountName', type: 'text', maxLength: 60 },
  ],
}
