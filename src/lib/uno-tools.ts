import { categories, humanDay, parseEntry, totals, validDay, type Entry, type EntryData } from './uno'

export function download(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url; link.download = name
  document.body.append(link); link.click(); link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}

const columns = ['day','kind','cents','category','description','bank','notes','currency','originalAmount','exchangeRate','accountName','paidWith'] as const
const csvValue = (value: unknown) => {
  const str = String(value ?? '')
  const safe = /^[\s]*[=+\-@\t\r]|^'/.test(str) ? `'${str}` : str
  return `"${safe.replaceAll('"','""')}"`
}
export const entriesCsv = (rows: Entry[]) => [columns.join(','), ...rows.map(row => columns.map(key => csvValue(row[key])).join(','))].join('\r\n')

function csvRows(raw: string) {
  const rows: string[][] = []
  let row: string[] = [], text = '', quoted = false
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (c === '"') {
      if (quoted && raw[i+1] === '"') { text += '"'; i++ }
      else if (quoted || !text) quoted = !quoted
      else throw Error('Invalid CSV quoting.')
    } else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
      row.push(text); text = ''
      if (c !== ',') { if (row.some(Boolean)) rows.push(row); row = []; if (c === '\r' && raw[i+1] === '\n') i++ }
    } else text += c
  }
  if (quoted) throw Error('Invalid CSV quoting.')
  if (text || row.length) rows.push([...row, text])
  return rows
}

export function decodeBackup(text: string, csv: boolean): EntryData[] {
  let rows: unknown
  if (csv) {
    const [header, ...body] = csvRows(text.replace(/^\uFEFF/, ''))
    const keys = header?.map(x => x.trim().toLowerCase()) ?? []
    if (!keys.includes('day') && !keys.includes('date')) throw Error('CSV needs a day or date column (YYYY-MM-DD).')
    rows = body.map(values => {
      const row = Object.fromEntries(keys.map((key, i) => [key, (values[i] ?? '').replace(/^'(?=[\s]*[=+\-@\t\r]|')/, '')]))
      const amount = Number((row.amount || '').replaceAll(',', ''))
      const hint = (row.kind || row.type || '').toLowerCase()
      const kind = ['withdrawal','income','cash in'].includes(hint) ? 'withdrawal' : hint === 'expense' || hint === 'cash out' ? 'expense' : !hint && row.amount ? amount < 0 ? 'expense' : 'withdrawal' : null
      const currency = (row.currency || 'PHP').toUpperCase()
      return {
        day: row.day || row.date, kind, cents: row.cents ? Number(row.cents) : Math.round(Math.abs(amount) * 100),
        category: categories.find(cat => cat.toLowerCase() === (row.category || '').toLowerCase()) ?? 'Misc',
        description: row.description || row.merchant || (kind === 'expense' ? 'Imported expense' : ''), bank: row.bank || '', notes: row.notes || '',
        currency, originalAmount: row.originalamount ? Number(row.originalamount) : currency !== 'PHP' ? Math.abs(amount) : null,
        exchangeRate: row.exchangerate ? Number(row.exchangerate) : null, accountName: row.accountname || row.account || '',
        paidWith: ['card','credit card'].includes((row.paidwith || '').toLowerCase()) ? 'card' : 'cash',
      }
    })
  } else {
    const data = JSON.parse(text)
    rows = Array.isArray(data) ? data : data?.entries
  }
  if (!Array.isArray(rows) || !rows.length) throw Error('The file has no entries to import.')
  if (rows.length > 5000) throw Error('Import up to 5,000 entries per file.')
  return rows.map((row, i) => {
    const entry = row && typeof row === 'object' && !Array.isArray(row) ? parseEntry({ description: '', bank: '', notes: '', ...row }) : null
    if (!entry) throw Error(`Invalid entry ${i + 1}. Check the amount, date, type and currency.`)
    return entry
  })
}

export function statementPdf(entries: Entry[], day: string, sample: boolean) {
  const month = day.slice(0, 7)
  const rows = entries.filter(row => row.day.startsWith(month) && row.day <= day)
  const sum = totals(rows)
  const balance = totals(entries.filter(row => row.day <= day))
  const php = (x: number) => `PHP ${(x / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const lines = [
    `Uno / Monthly Statement${sample ? ' (Sample data)' : ''}`, humanDay(day, { month:'long', year:'numeric' }), '',
    `Withdrawals this month: ${php(sum.withdrawal)}`, `Expenses this month: ${php(sum.expense)}`,
    `Net movement this month: ${php(sum.withdrawal - sum.expense)}`, `Cash on hand as of ${day}: ${php(balance.withdrawal - balance.expense)}`, '',
    'Spending by category', ...categories.map(cat => `${cat}: ${php(totals(rows.filter(row => row.category === cat)).expense)}`), '',
    `Credit card spending (not deducted from cash): ${php(sum.card)}`, '',
    `${rows.length} transactions. All totals are in Philippine pesos.`,
  ]
  const encode = (x: string) => x.normalize('NFKD').replace(/[^\x20-\x7E]/g,'').replace(/[\\()]/g,'\\$&')
  const stream = `BT /F1 12 Tf 17 TL 50 738 Td ${lines.map((line,i) => `${i ? 'T* ' : ''}(${encode(line)}) Tj`).join('\n')} ET`
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object,i) => { const offset=pdf.length; pdf += `${i+1} 0 obj\n${object}\nendobj\n`; return offset })
  const start = pdf.length
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
  download(`uno-statement-${month}.pdf`,pdf,'application/pdf')
}

export function receiptFields(text: string) {
  const rows = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
  const totalRows = rows.filter(x => /\b(?:grand\s*total|amount\s*(?:due|paid)|total(?:\s*due)?)\b/i.test(x) && !/\b(?:sub\s*total|vat|tax|discount|items|savings|change)\b/i.test(x))
  const amount = totalRows.map(x => x.match(/\d[\d,]*\.\d{2}\b/g)?.at(-1)).filter(Boolean).at(-1)?.replaceAll(',','') ?? ''
  const iso = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  const mdy = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/)
  const pad = (value: string) => value.padStart(2,'0')
  const date = iso ? `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}` : mdy ? `${mdy[3]}-${pad(mdy[1])}-${pad(mdy[2])}` : ''
  const merchant = rows.find(row => /[A-Za-z]{2}/.test(row) && !/receipt|invoice|welcome|^date|^time|^tel|^tin|^vat/i.test(row))?.slice(0,100) ?? ''
  return { amount, day: validDay(date) ? date : '', merchant }
}
