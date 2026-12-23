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
  if (!Array.isArray(rows) || !rows.length) throw Error('The file has no transactions to import.')
  if (rows.length > 5000) throw Error('Import up to 5,000 transactions per file.')
  return rows.map((row, i) => {
    const entry = row && typeof row === 'object' && !Array.isArray(row) ? parseEntry({ description: '', bank: '', notes: '', ...row }) : null
    if (!entry) throw Error(`Invalid transaction ${i + 1}. Check the amount, date, type and currency.`)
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
    `Credit card spending: ${php(sum.card)}`, '',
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

const monthNames = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
// Fix common OCR slips (O->0, l/I/|->1) only inside money-shaped tokens like "1,2O0.5O".
const cleanMoney = (row: string) => row
  .replace(/\b[\dOolI|]{1,9}[.,][\dOolI|]{2}\b/g, token => token.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1'))
  .replace(/(?<=\d)[ ,](?=\d{3}\b)/g, '')
const moneyIn = (row: string) => [...cleanMoney(row).matchAll(/(?<![\d.])(\d{1,9})[.,](\d{2})(?!\d)/g)].map(m => `${m[1]}.${m[2]}`)

export function receiptFields(text: string) {
  const rows = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
  const skip = /\b(?:sub\s*total|vat|tax|discount|savings|change|cash|tender(?:ed)?|card|ref|tin|tel|qty)\b/i
  const label = /\b(?:grand\s*t[o0]tal|amount\s*(?:due|paid|payable)|balance\s*due|amt\s*due|net\s*(?:total|amount)|total\s*(?:due|sales|amount|payable)|t[o0]tal)\b/i
  const strong = /\b(?:grand\s*t[o0]tal|amount\s*(?:due|payable)|balance\s*due|amt\s*due|total\s*(?:due|payable))\b/i
  const valueOf = (index: number) => moneyIn(rows[index]).at(-1) ?? moneyIn(rows[index + 1] ?? '').at(-1)
  const totalIdx = rows.flatMap((row, i) => label.test(row) && !skip.test(row.replace(label, '')) && !/\bitems?\b/i.test(row) ? [i] : [])
  const pickIdx = totalIdx.filter(i => strong.test(rows[i])).at(-1) ?? totalIdx.at(-1)
  let amount = (pickIdx == null ? undefined : valueOf(pickIdx)) ?? ''
  if (!amount) {
    // No usable TOTAL row: fall back to the biggest amount that isn't cash/change/tax.
    const all = rows.filter(row => !skip.test(row)).flatMap(moneyIn).map(Number)
    amount = all.length ? Math.max(...all).toFixed(2) : ''
  }
  const pad = (value: string) => value.padStart(2, '0')
  const year = (value: string) => value.length === 2 ? `20${value}` : value
  const found: string[] = []
  for (const m of text.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) found.push(`${m[1]}-${pad(m[2])}-${pad(m[3])}`)
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/g)) {
    found.push(`${year(m[3])}-${pad(m[1])}-${pad(m[2])}`) // MM/DD/YYYY, common on PH receipts
    found.push(`${year(m[3])}-${pad(m[2])}-${pad(m[1])}`) // DD/MM/YYYY fallback when the first guess isn't a real date
  }
  for (const m of text.matchAll(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})\b/g)) {
    const month = monthNames.indexOf(m[1].slice(0, 3).toLowerCase()) + 1
    if (month) found.push(`${m[3]}-${pad(String(month))}-${pad(m[2])}`)
  }
  for (const m of text.matchAll(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(20\d{2})\b/g)) {
    const month = monthNames.indexOf(m[2].slice(0, 3).toLowerCase()) + 1
    if (month) found.push(`${m[3]}-${pad(String(month))}-${pad(m[1])}`)
  }
  const noise = /receipt|invoice|welcome|thank|official|^date|^time|^tel|^tin|^vat|cashier|order|table|www\.|@|\bst\.|street/i
  const merchant = rows.slice(0, 10).find(row => {
    const letters = (row.match(/[A-Za-z]/g) ?? []).length
    return letters >= 3 && letters / row.length >= .5 && !noise.test(row) && !/\d{4,}/.test(row)
  })?.replace(/[^\w&'.,\- ]+/g, '').trim().slice(0, 100) ?? ''
  return { amount, day: found.find(validDay) ?? '', merchant }
}

/** Shrinks big phone photos, fixes rotation, and boosts contrast so Tesseract reads faster and better. Falls back to the original file. */
export async function prepareReceipt(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const longSide = Math.max(bitmap.width, bitmap.height)
    const scale = Math.min(2, Math.min(1800, Math.max(1200, longSide)) / longSide)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return file
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close()
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height), px = image.data
    const histogram = new Uint32Array(256)
    for (let i = 0; i < px.length; i += 4) { const g = Math.round(px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114); px[i] = g; histogram[g]++ }
    const total = px.length / 4
    let low = 0, high = 255, seen = 0
    for (; low < 255 && seen + histogram[low] < total * .02; low++) seen += histogram[low]
    for (seen = 0; high > 0 && seen + histogram[high] < total * .02; high--) seen += histogram[high]
    const range = Math.max(40, high - low)
    for (let i = 0; i < px.length; i += 4) { const v = Math.max(0, Math.min(255, ((px[i] - low) * 255) / range)); px[i] = px[i + 1] = px[i + 2] = v }
    ctx.putImageData(image, 0, 0)
    return await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob ?? file), 'image/png'))
  } catch { return file }
}
