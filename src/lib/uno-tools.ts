import { categories, humanDay, isCard, originalMoney, parseEntry, today, totals, validDay, type Entry, type EntryData } from './uno'
import { spanTotals, statementPeriod, type Statement } from './uno-reports'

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

// Helvetica / Helvetica-Bold advance widths for ASCII 32..126 (1/1000 em), so text can be aligned and truncated.
const reg = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584]
const bold = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]
const ascii = (x: string) => x.replace(/[\u2013\u2014]/g, '-').normalize('NFKD').replace(/[^\x20-\x7E]/g, '')
const pdfText = (x: string) => ascii(x).replace(/[\\()]/g, '\\$&')
const textWidth = (x: string, size: number, strong = false) => [...ascii(x)].reduce((sum, c) => sum + (strong ? bold : reg)[c.charCodeAt(0) - 32], 0) * size / 1000
const fitText = (x: string, size: number, max: number, strong = false) => {
  let t = ascii(x)
  if (textWidth(t, size, strong) <= max) return t
  while (t.length > 1 && textWidth(`${t}...`, size, strong) > max) t = t.slice(0, -1)
  return `${t.trimEnd()}...`
}
const rgb = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ')

class PdfPage {
  ops: string[] = []
  rect(x: number, top: number, w: number, h: number, fill: string) { this.ops.push(`${rgb(fill)} rg ${x} ${792 - top - h} ${w} ${h} re f`) }
  line(x1: number, top: number, x2: number, color: string) { this.ops.push(`${rgb(color)} RG 0.6 w ${x1} ${792 - top} m ${x2} ${792 - top} l S`) }
  text(x: number, top: number, value: string, size: number, color: string, opts: { strong?: boolean; align?: 'left' | 'right' | 'center' } = {}) {
    const w = textWidth(value, size, opts.strong)
    const left = opts.align === 'right' ? x - w : opts.align === 'center' ? x - w / 2 : x
    this.ops.push(`BT /${opts.strong ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${left.toFixed(2)} ${(792 - top).toFixed(2)} Td (${pdfText(value)}) Tj ET`)
  }
}

export function statementPdf(entries: Entry[], day: string, sample: boolean, period: Statement = statementPeriod('Month', day)) {
  const end = period.end < day ? period.end : day
  const rows = entries.map((row, index) => ({ row, index })).filter(({ row }) => row.day >= period.start && row.day <= end)
    .sort((a, b) => a.row.day.localeCompare(b.row.day) || b.index - a.index).map(({ row }) => row)
  const sum = totals(rows)
  const balance = totals(entries.filter(row => row.day <= end))
  const cash = balance.withdrawal - balance.expense
  const net = sum.withdrawal - sum.expense
  const num = (x: number) => (Math.abs(x) / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const php = (x: number) => `${x < 0 ? '-' : ''}PHP ${num(x)}`
  const signed = (x: number) => `${x > 0 ? '+' : x < 0 ? '-' : ''}${num(x)}`
  const ink = '#22233c', muted = '#6b6f85', green = '#1f7a4f', coral = '#b6402f', brand = '#143a28', mint = '#8de7b6', soft = '#f1f5f3'
  const full = (d: string) => humanDay(d, { month: 'short', day: 'numeric', year: 'numeric' })
  const headLabel = period.kind === 'Week' ? `Week of ${humanDay(period.start, { month: 'short', day: 'numeric' })}` : period.label
  const footerTop = 756
  const pages: PdfPage[] = []
  const add = () => { const created = new PdfPage(); pages.push(created); return created }
  let page = add()
  let y = 222
  const need = (height: number) => {
    if (y + height <= footerTop - 8) return
    page = add(); page.text(40, 40, `uno. ${period.title} - ${period.label} (continued)`, 9, muted, { strong: true }); y = 52
  }

  // Header band
  page.rect(0, 0, 612, 104, brand); page.rect(0, 104, 612, 4, mint)
  page.text(40, 56, 'uno', 30, '#ffffff', { strong: true })
  page.text(40 + textWidth('uno', 30, true), 56, '.', 30, mint, { strong: true })
  page.text(40, 78, `${period.title}${sample ? '  |  SAMPLE DATA' : ''}`, 11, '#a8dfb8')
  page.text(572, 52, headLabel, headLabel.length > 14 ? 16 : 20, '#ffffff', { strong: true, align: 'right' })
  page.text(572, 72, `${full(period.start)} - ${full(end)}`, 10, '#a8dfb8', { align: 'right' })
  page.text(572, 88, `Generated ${full(today())}`, 9, '#a8dfb8', { align: 'right' })

  // Summary cards
  const cards: [string, string, string][] = [
    ['WITHDRAWALS', php(sum.withdrawal), green], ['EXPENSES (CASH)', php(sum.expense), coral],
    ['NET MOVEMENT', `${net > 0 ? '+' : ''}${php(net)}`, net < 0 ? coral : green], ['CASH ON HAND', php(cash), cash < 0 ? coral : ink],
  ]
  const cardW = (532 - 30) / 4
  cards.forEach(([label, value, color], i) => {
    const x = 40 + i * (cardW + 10)
    page.rect(x, 130, cardW, 58, soft); page.rect(x, 130, 3, 58, color)
    page.text(x + 12, 150, label, 7.5, muted, { strong: true })
    page.text(x + 12, 173, fitText(value, 13, cardW - 20, true), 13, color, { strong: true })
  })
  page.text(40, 204, `Cash on hand is as of ${humanDay(end, { month: 'long', day: 'numeric', year: 'numeric' })} (all withdrawals minus all cash expenses).`, 8, muted)
  if (sum.card > 0) {
    page.rect(40, y, 532, 28, '#fbf5e4')
    page.text(52, y + 18, `Credit card spending this ${period.kind.toLowerCase()} (not deducted from cash)`, 9.5, '#6b5413', { strong: true })
    page.text(560, y + 18, php(sum.card), 10.5, '#6b5413', { strong: true, align: 'right' })
    y += 42
  } else y += 6

  // Breakdown: days in a week, weeks in a month, months in a year (same slicing as Analytics)
  const flow = period.parts.map(part => ({ part, future: part.start > end, ...spanTotals(rows, part) }))
  const topFlow = Math.max(1, ...flow.flatMap(item => [item.withdrawal, item.expense]))
  need(24 + 20 + flow.length * 20 + 24)
  page.text(40, y + 10, period.partTitle, 13, ink, { strong: true }); y += 24
  page.rect(40, y, 532, 20, brand)
  page.text(52, y + 13.5, period.kind === 'Week' ? 'DAY' : period.kind === 'Month' ? 'WEEK' : 'MONTH', 7.5, '#ffffff', { strong: true })
  page.text(436, y + 13.5, 'IN', 7.5, '#ffffff', { strong: true, align: 'right' }); page.text(500, y + 13.5, 'OUT (CASH)', 7.5, '#ffffff', { strong: true, align: 'right' })
  page.text(560, y + 13.5, 'NET', 7.5, '#ffffff', { strong: true, align: 'right' }); y += 20
  flow.forEach((item, i) => {
    if (i % 2 === 0) page.rect(40, y, 532, 20, soft)
    page.text(52, y + 13.5, item.part.label, 9, item.future ? muted : ink, { strong: true })
    if (item.future) { page.text(560, y + 13.5, '-', 9, muted, { align: 'right' }); y += 20; return }
    if (item.withdrawal) page.rect(170, y + 5, Math.max(2, 130 * item.withdrawal / topFlow), 4.5, green)
    if (item.expense) page.rect(170, y + 11, Math.max(2, 130 * item.expense / topFlow), 4.5, coral)
    const itemNet = item.withdrawal - item.expense
    page.text(436, y + 13.5, num(item.withdrawal), 9, item.withdrawal ? ink : muted, { align: 'right' })
    page.text(500, y + 13.5, num(item.expense), 9, item.expense ? ink : muted, { align: 'right' })
    page.text(560, y + 13.5, signed(itemNet), 9, itemNet < 0 ? coral : itemNet > 0 ? green : muted, { strong: true, align: 'right' }); y += 20
  })
  y += 24

  // Spending by category
  need(24 + 20 + categories.length * 22 + 24)
  page.text(40, y + 10, 'Spending by category', 13, ink, { strong: true }); y += 24
  const byCategory = categories.map(cat => ({ cat, ...totals(rows.filter(row => row.category === cat)) }))
  const topCash = Math.max(1, ...byCategory.map(x => x.expense))
  page.rect(40, y, 532, 20, brand)
  page.text(52, y + 13.5, 'CATEGORY', 7.5, '#ffffff', { strong: true }); page.text(448, y + 13.5, 'CASH', 7.5, '#ffffff', { strong: true, align: 'right' })
  page.text(560, y + 13.5, 'CREDIT CARD', 7.5, '#ffffff', { strong: true, align: 'right' }); y += 20
  byCategory.forEach((item, i) => {
    if (i % 2 === 0) page.rect(40, y, 532, 22, soft)
    page.text(52, y + 15, item.cat, 9.5, ink, { strong: true })
    page.rect(150, y + 7, 200, 8, '#dfe6e2')
    if (item.expense) page.rect(150, y + 7, Math.max(2, 200 * item.expense / topCash), 8, coral)
    page.text(448, y + 15, num(item.expense), 9.5, item.expense ? ink : muted, { align: 'right' })
    page.text(560, y + 15, num(item.card), 9.5, item.card ? ink : muted, { align: 'right' }); y += 22
  })
  y += 24

  // Transactions
  const tableHead = (target: PdfPage, top: number) => {
    target.rect(40, top, 532, 20, brand)
    ;[['DATE', 52], ['DESCRIPTION', 118], ['CATEGORY', 330], ['TYPE', 418]].forEach(([label, x]) => target.text(x as number, top + 13.5, label as string, 7.5, '#ffffff', { strong: true }))
    target.text(560, top + 13.5, 'AMOUNT (PHP)', 7.5, '#ffffff', { strong: true, align: 'right' })
    return top + 20
  }
  need(24 + 20 + 22)
  page.text(40, y + 10, `Transactions (${rows.length})`, 13, ink, { strong: true }); y += 24
  if (!rows.length) page.text(40, y + 12, `No transactions this ${period.kind.toLowerCase()}.`, 10, muted)
  else y = tableHead(page, y)
  rows.forEach((row, i) => {
    if (y + 22 > footerTop - 8) { page = add(); page.text(40, 40, `uno. ${period.title} - ${period.label} (continued)`, 9, muted, { strong: true }); y = tableHead(page, 52) }
    if (i % 2 === 0) page.rect(40, y, 532, 22, soft)
    const withdrawal = row.kind === 'withdrawal'
    const card = isCard(row)
    const title = withdrawal ? (row.bank || 'ATM withdrawal') : row.description
    const extra = [withdrawal ? row.description : '', originalMoney(row)].filter(Boolean).join(' - ')
    page.text(52, y + 14.5, full(row.day), 9, ink)
    page.text(118, y + 14.5, fitText(extra ? `${title} (${extra})` : title, 9, 200, true), 9, ink, { strong: true })
    page.text(330, y + 14.5, withdrawal ? '-' : row.category ?? '-', 9, muted)
    page.text(418, y + 14.5, withdrawal ? 'Withdrawal' : card ? 'Credit card' : 'Cash', 9, muted)
    page.text(560, y + 14.5, `${withdrawal ? '+' : '-'}${num(row.cents)}`, 9.5, withdrawal ? green : coral, { strong: true, align: 'right' })
    y += 22
  })
  if (rows.length) page.line(40, y + 1, 572, '#c9d3ce')

  // Footers
  pages.forEach((target, i) => {
    target.line(40, footerTop + 4, 572, '#d6ddd9')
    target.text(40, footerTop + 18, 'Uno - A little clarity for your everyday cash. All amounts are in Philippine pesos (PHP).', 8, muted)
    target.text(572, footerTop + 18, `Page ${i + 1} of ${pages.length}`, 8, muted, { align: 'right' })
  })

  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  pages.forEach((target, i) => {
    const stream = target.ops.join('\n')
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object, i) => { const offset = pdf.length; pdf += `${i + 1} 0 obj\n${object}\nendobj\n`; return offset })
  const start = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
  download(`uno-statement-${period.file}.pdf`, pdf, 'application/pdf')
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
