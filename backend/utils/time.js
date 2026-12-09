const IST_TZ = 'Asia/Kolkata'

function getIstDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return `${map.year}-${map.month}-${map.day}`
}

function getIstMinutesOfDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const map = Object.fromEntries(parts.map(p => [p.type, Number(p.value)]))
  return map.hour * 60 + map.minute
}

function parseHmToMinutes(hm) {
  const [h, m] = (hm || '00:00').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function evaluateSlotWindow(slot, auditDate, now = new Date()) {
  const todayIst = getIstDateString(now)
  if (auditDate > todayIst) return 'UPCOMING'
  if (auditDate < todayIst) return 'LATE'

  const nowMin = getIstMinutesOfDay(now)
  const startMin = parseHmToMinutes(slot.startTimeIst)
  const deadlineMin = parseHmToMinutes(slot.deadlineIst)

  if (nowMin < startMin - 15) return 'UPCOMING'
  if (nowMin <= deadlineMin) return 'OPEN'
  return 'LATE'
}

// Prevent CSV / Excel formula injection (=, +, -, @, \t, \r)
function sanitizeSpreadsheetCell(val) {
  const str = String(val ?? '')
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`
  }
  return str
}

module.exports = {
  IST_TZ,
  getIstDateString,
  getIstMinutesOfDay,
  parseHmToMinutes,
  evaluateSlotWindow,
  sanitizeSpreadsheetCell,
}
