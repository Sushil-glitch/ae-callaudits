import ExcelJS from 'exceljs'

export function csvSafe(val) {
  const raw = String(val ?? '').trim()
  const s = raw === '' ? '—' : raw
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export function buildCsvContent(headers, rows) {
  const body = [headers.map(csvSafe).join(','), ...rows.map(r => r.map(csvSafe).join(','))].join('\r\n')
  return '\uFEFF' + body
}

export function downloadCsv(filename, headers, rows) {
  const csv = buildCsvContent(headers, rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function parseIsoDateToUtc(iso) {
  if (!iso || typeof iso !== 'string') return null
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null
  return new Date(Date.UTC(y, mo - 1, d))
}

export async function buildXlsxBuffer(sheetName, columns, rows) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'AuditFlow'
  wb.created = new Date()

  const ws = wb.addWorksheet(String(sheetName || 'Report').slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 1 }],
  })

  ws.columns = columns.map(col => ({
    header: col.header,
    key: col.key,
    width: col.type === 'date' ? 15 : 12,
  }))

  const maxLens = columns.map(c => String(c.header || '').length)

  rows.forEach(rawRow => {
    const formatted = {}
    columns.forEach((col, idx) => {
      const raw = Array.isArray(rawRow) ? rawRow[idx] : rawRow[col.key]
      if (col.type === 'date') {
        const dt = raw instanceof Date ? raw : parseIsoDateToUtc(String(raw ?? ''))
        formatted[col.key] = dt || (raw ?? '')
        maxLens[idx] = Math.max(maxLens[idx], dt ? 10 : String(raw ?? '').length)
      } else if (col.type === 'percent') {
        const num = typeof raw === 'number' ? raw : Number(String(raw ?? 0).replace('%', '')) || 0
        formatted[col.key] = num / 100
        maxLens[idx] = Math.max(maxLens[idx], `${Math.round(num)}%`.length)
      } else if (col.type === 'number') {
        const num = Number(raw ?? 0)
        formatted[col.key] = Number.isFinite(num) ? num : 0
        maxLens[idx] = Math.max(maxLens[idx], String(formatted[col.key]).length)
      } else {
        const txt = String(raw ?? '')
        formatted[col.key] = txt
        maxLens[idx] = Math.max(maxLens[idx], txt.length)
      }
    })
    ws.addRow(formatted)
  })

  const headerRow = ws.getRow(1)
  headerRow.height = 24
  headerRow.eachCell((cell, colNumber) => {
    const col = columns[colNumber - 1]
    cell.font = { bold: true, size: 11, color: { argb: 'FF1E293B' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    }
    cell.alignment = {
      vertical: 'middle',
      horizontal: col?.align || (col?.type === 'number' || col?.type === 'percent' ? 'right' : col?.type === 'date' ? 'center' : 'left'),
    }
  })

  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return
    row.eachCell((cell, colNumber) => {
      const col = columns[colNumber - 1]
      if (!col) return
      if (col.type === 'date' && cell.value instanceof Date) {
        cell.numFmt = 'dd-mm-yyyy'
        cell.alignment = { vertical: 'middle', horizontal: col.align || 'center' }
      } else if (col.type === 'percent') {
        cell.numFmt = '0%'
        cell.alignment = { vertical: 'middle', horizontal: col.align || 'right' }
      } else if (col.type === 'number') {
        cell.numFmt = '#,##0'
        cell.alignment = { vertical: 'middle', horizontal: col.align || 'right' }
      } else {
        const valStr = typeof cell.value === 'string' ? cell.value.trim() : ''
        if (valStr && /^https?:\/\/\S+$/i.test(valStr)) {
          cell.value = { text: valStr, hyperlink: valStr }
          cell.font = { color: { argb: 'FF2563EB' }, underline: true }
        }
        cell.alignment = { vertical: 'middle', horizontal: col.align || 'left' }
      }
    })
  })

  columns.forEach((col, idx) => {
    const minW = col.type === 'date' ? 15 : 10
    ws.getColumn(idx + 1).width = Math.min(48, Math.max(minW, maxLens[idx] + 4))
  })

  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, rows.length + 1), column: columns.length },
  }

  return wb.xlsx.writeBuffer()
}

export async function downloadXlsx(filename, sheetName, columns, rows) {
  const buffer = await buildXlsxBuffer(sheetName, columns, rows)
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
