import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Database, RefreshCw, Users, Phone, CheckSquare, FileText, Layers, Search, Clock, ArrowRight, Download, FileSpreadsheet, Printer, Eye, ExternalLink } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { apiFetch } from '../../services/api'
import { downloadCsv, downloadXlsx } from '../../utils/workbookExport'
import MetricCard from '../MetricCard'
import FilterSelect from '../FilterSelect'
import Drawer from '../Drawer'

function formatSyncAgo(iso) {
  if (!iso) return null
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (diffMin < 1) return 'Synced just now'
  if (diffMin < 60) return `Synced ${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  return `Synced ${diffHr}h ago`
}

export function WorkbookSummaryCard({ targetTo, snapshot }) {
  const wbCounts = snapshot?.counts || {}
  const spRows = snapshot?.salepoint?.rows || []
  const answeredTotal = wbCounts.salepointAnswered ?? spRows.reduce((s, r) => s + Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0))), 0)
  const attemptedTotal = wbCounts.salepointAttempted ?? wbCounts.salepointTotalCalls ?? 0
  const syncAgo = formatSyncAgo(snapshot?.syncedAt)
  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="card-title"><Database size={17} /> WorkBook Synced Summary</div>
          {syncAgo && <span className="badge badge-info">{syncAgo}</span>}
        </div>
        <Link to={targetTo} className="btn btn-ghost btn-xs">Explore All Synced Data <ArrowRight size={12} /></Link>
      </div>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 13.5 }}>
        <span>Synced Users: <strong className="tabular">{wbCounts.usersCount ?? 0}</strong></span>
        <span>Teams: <strong className="tabular">{wbCounts.teamsCount ?? 0}</strong></span>
        <span>Salepoint Calls: <strong className="tabular">{attemptedTotal}</strong> attempted / <strong className="tabular">{answeredTotal}</strong> answered</span>
        <span>EOD Reports: <strong className="tabular">{wbCounts.reportsSubmitted ?? 0}</strong></span>
        <span>Tasks: <strong className="tabular">{wbCounts.tasksCount ?? 0}</strong></span>
        <span>Workbooks: <strong className="tabular">{wbCounts.workbooksCount ?? 0}</strong></span>
      </div>
    </div>
  )
}

function getTodayIst() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
}

function formatTime(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export default function WorkbookDataView() {
  const { getStore, syncWorkbookAll } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [selectedDate, setSelectedDate] = useState(getTodayIst())
  const [rangeFrom, setRangeFrom] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 7)
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  })
  const [rangeTo, setRangeTo] = useState(getTodayIst())
  const [exportingRange, setExportingRange] = useState(false)
  const [snapshot, setSnapshot] = useState(store.workbook?.snapshot || null)
  const [tab, setTab] = useState('salepoint')
  const [search, setSearch] = useState('')
  const [teamFilter, setTeamFilter] = useState('ALL')
  const [activeOnly, setActiveOnly] = useState(true)
  const [teamMembersOnly, setTeamMembersOnly] = useState(true)
  const [taskStatus, setTaskStatus] = useState('ALL')
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [detailUser, setDetailUser] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    apiFetch(`/workbook/synced?date=${encodeURIComponent(selectedDate)}`)
      .then(res => {
        if (active) setSnapshot(res?.snapshot || null)
      })
      .catch(err => {
        if (active) addToast(err.message || 'Failed to load synced WorkBook data.', 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [selectedDate, addToast])

  async function handleSyncNow() {
    setSyncing(true)
    try {
      const res = await syncWorkbookAll(selectedDate)
      if (res?.snapshot) setSnapshot(res.snapshot)
      if (res?.success === false) {
        addToast(`WorkBook server busy (${res.warning || 'unavailable'}) — showing latest cached data.`, 'warning')
      } else {
        const c = res?.snapshot?.counts || {}
        addToast(
          `Synced WorkBook (${selectedDate}): ${c.usersCount ?? 0} users, ${c.teamsCount ?? 0} teams, ${c.tasksCount ?? 0} tasks, ${c.salepointTotalCalls ?? 0} calls.`,
          'success'
        )
      }
    } catch (err) {
      addToast(err.message || 'WorkBook sync failed.', 'error')
    } finally {
      setSyncing(false)
    }
  }

  const counts = snapshot?.counts || {}
  const salepoint = snapshot?.salepoint || {}
  const spRows = useMemo(() => salepoint.rows || [], [salepoint])
  const repRows = useMemo(() => snapshot?.reports?.rows || [], [snapshot])
  const eodRows = useMemo(() => snapshot?.eod || [], [snapshot])
  const tasks = useMemo(() => snapshot?.tasks || [], [snapshot])
  const wbUsers = useMemo(() => snapshot?.users || [], [snapshot])
  const wbTeams = useMemo(() => snapshot?.teams || [], [snapshot])
  const workbooks = useMemo(() => snapshot?.workbooks || [], [snapshot])

  const q = search.trim().toLowerCase()

  const teamOptions = useMemo(() => {
    const names = new Set()
    wbTeams.forEach(t => { if (t?.name) names.add(t.name) })
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [wbTeams])

  const userTeamsById = useMemo(() => {
    const map = new Map()
    wbUsers.forEach(u => {
      if (u?.id) map.set(u.id, (u.teams || []).map(t => t.name))
    })
    return map
  }, [wbUsers])

  const matchesTeam = (teamsList) => {
    if (teamFilter === 'ALL') return true
    return (teamsList || []).some(t => (typeof t === 'string' ? t : t?.name) === teamFilter)
  }

  const isTestEmail = (email) => (email || '').toLowerCase().endsWith('@workbook.test')

  const filteredSalepoint = useMemo(() => {
    return [...spRows]
      .filter(r => {
        if (!matchesTeam(r.user?.teams)) return false
        if (activeOnly && !(r.totalAttempted > 0 || r.cumulative?.totalSinceMorning > 0)) return false
        if (!q) return true
        const name = (r.user?.name || '').toLowerCase()
        const email = (r.user?.email || '').toLowerCase()
        const teamNames = (r.user?.teams || []).map(t => t.name.toLowerCase()).join(' ')
        return name.includes(q) || email.includes(q) || teamNames.includes(q)
      })
      .sort((a, b) => {
        const ta = isTestEmail(a.user?.email) ? 1 : 0
        const tb = isTestEmail(b.user?.email) ? 1 : 0
        if (ta !== tb) return ta - tb
        return (b.totalAttempted || 0) - (a.totalAttempted || 0) || (b.cumulative?.totalSinceMorning || 0) - (a.cumulative?.totalSinceMorning || 0)
      })
  }, [spRows, activeOnly, teamFilter, q])

  const eodByUserId = useMemo(() => {
    const map = new Map()
    eodRows.forEach(e => {
      if (e.user?.id) map.set(e.user.id, e)
      if (e.userId) map.set(e.userId, e)
    })
    return map
  }, [eodRows])

  const eodByEmail = useMemo(() => {
    const map = new Map()
    eodRows.forEach(e => {
      const em = (e.email || e.user?.email || '').trim().toLowerCase()
      if (em) map.set(em, e)
    })
    return map
  }, [eodRows])

  const findEodForUser = (user) => {
    if (!user) return null
    if (user.id && eodByUserId.has(user.id)) return eodByUserId.get(user.id)
    const em = (user.email || '').trim().toLowerCase()
    if (em && eodByEmail.has(em)) return eodByEmail.get(em)
    return null
  }

  const filteredReports = useMemo(() => {
    return [...repRows]
      .filter(r => {
        if (!matchesTeam(r.user?.teams)) return false
        const eodItem = r.eodIntelligence || eodByUserId.get(r.user?.id)
        const cells = eodItem?.systemAudit?.totalCellsUpdated || 0
        const calls = eodItem?.systemAudit?.callMetrics?.totalCallsAttempted || 0
        if (activeOnly && r.status === 'NOT_SUBMITTED' && cells === 0 && calls === 0) return false
        if (!q) return true
        const name = (r.user?.name || '').toLowerCase()
        const email = (r.user?.email || '').toLowerCase()
        const teamNames = (r.user?.teams || []).map(t => t.name.toLowerCase()).join(' ')
        return name.includes(q) || email.includes(q) || teamNames.includes(q)
      })
      .sort((a, b) => {
        const ta = isTestEmail(a.user?.email) ? 1 : 0
        const tb = isTestEmail(b.user?.email) ? 1 : 0
        if (ta !== tb) return ta - tb
        const scoreA = a.status !== 'NOT_SUBMITTED' ? 2 : (a.eodIntelligence?.systemAudit?.totalCellsUpdated || 0) > 0 ? 1 : 0
        const scoreB = b.status !== 'NOT_SUBMITTED' ? 2 : (b.eodIntelligence?.systemAudit?.totalCellsUpdated || 0) > 0 ? 1 : 0
        return scoreB - scoreA
      })
  }, [repRows, eodByUserId, activeOnly, teamFilter, q])

  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      if (taskStatus !== 'ALL' && t.status !== taskStatus) return false
      if (teamFilter !== 'ALL') {
        const assigneeTeams = t.assignedTo?.id ? userTeamsById.get(t.assignedTo.id) : []
        if (!matchesTeam(assigneeTeams)) return false
      }
      if (!q) return true
      return (
        (t.title || '').toLowerCase().includes(q) ||
        (t.assignedTo?.name || '').toLowerCase().includes(q) ||
        (t.assignedBy?.name || '').toLowerCase().includes(q)
      )
    })
  }, [tasks, taskStatus, teamFilter, userTeamsById, q])

  const filteredUsers = useMemo(() => {
    return [...wbUsers]
      .filter(u => {
        if (teamMembersOnly && (!u.teams || u.teams.length === 0)) return false
        if (!matchesTeam(u.teams)) return false
        if (!q) return true
        const teamNames = (u.teams || []).map(t => t.name.toLowerCase()).join(' ')
        return (
          (u.name || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          teamNames.includes(q)
        )
      })
      .sort((a, b) => {
        const ta = isTestEmail(a.email) ? 1 : 0
        const tb = isTestEmail(b.email) ? 1 : 0
        if (ta !== tb) return ta - tb
        return (a.name || '').localeCompare(b.name || '')
      })
  }, [wbUsers, teamMembersOnly, teamFilter, q])

  const filteredWorkbooks = useMemo(() => {
    return workbooks.filter(w => {
      if (teamFilter !== 'ALL' && w.styles?.teamName !== teamFilter) return false
      if (!q) return true
      return (
        (w.title || '').toLowerCase().includes(q) ||
        (w.owner?.name || '').toLowerCase().includes(q) ||
        (w.styles?.teamName || '').toLowerCase().includes(q)
      )
    })
  }, [workbooks, teamFilter, q])

  const wbConn = store.workbook?.connection
  const [exportingXlsx, setExportingXlsx] = useState(false)

  function buildSingleTabExport() {
    let columns = []
    let csvRows = []
    let xlsxRows = []
    let sheetName = 'WorkBook'

    if (tab === 'salepoint') {
      sheetName = 'Salepoint Calls'
      const hasPickedIntervals = filteredSalepoint.some(r => Boolean(r.pickedIntervals || r.answeredIntervals))
      const slotHdr = hasPickedIntervals ? ['11:00 (Ans)', '12:40 (Ans)', '16:40 (Ans)', '19:00 (Ans)'] : ['11:00 (Att)', '12:40 (Att)', '16:40 (Att)', '19:00 (Att)']
      columns = [
        { header: 'Date', key: 'date', type: 'date' },
        { header: 'Employee', key: 'name', type: 'text' },
        { header: 'Email', key: 'email', type: 'text' },
        { header: 'Team', key: 'team', type: 'text' },
        { header: slotHdr[0], key: 's1', type: 'number' },
        { header: slotHdr[1], key: 's2', type: 'number' },
        { header: slotHdr[2], key: 's3', type: 'number' },
        { header: slotHdr[3], key: 's4', type: 'number' },
        { header: 'Answered', key: 'answered', type: 'number' },
        { header: 'Not Picked', key: 'notPicked', type: 'number' },
        { header: 'Attempted', key: 'attempted', type: 'number' },
        { header: 'Answer %', key: 'answerRate', type: 'percent' },
        { header: 'Positive', key: 'positive', type: 'number' },
        { header: 'Converted', key: 'converted', type: 'number' },
        { header: 'Recordings Count', key: 'recCount', type: 'number' },
        { header: 'Recordings', key: 'recordings', type: 'text' },
        { header: 'Screenshots Count', key: 'shotCount', type: 'number' },
        { header: 'Screenshots', key: 'screenshots', type: 'text' },
        { header: 'Proof Links', key: 'proofLinks', type: 'text' },
        { header: 'Last Call', key: 'lastCall', type: 'text' },
      ]
      filteredSalepoint.forEach(r => {
        const slotSrc = r.pickedIntervals || r.answeredIntervals || r.intervals || {}
        const ans = Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0)))
        const eodItem = findEodForUser(r.user)
        const recs = Array.isArray(eodItem?.recordings) ? eodItem.recordings : []
        const shots = Array.isArray(eodItem?.screenshots) ? eodItem.screenshots : []
        const links = Array.isArray(eodItem?.links) ? eodItem.links : []
        const proofTail = [
          recs.length,
          recs.map(x => x.name).filter(Boolean).join(' | '),
          shots.length,
          shots.map(x => x.name).filter(Boolean).join(' | '),
          links.map(l => typeof l === 'string' ? l : (l?.url || '')).filter(Boolean).join(' | '),
          formatTime(r.lastCallAt),
        ]
        const base = [
          selectedDate,
          r.user?.name || '',
          r.user?.email || '',
          (r.user?.teams || []).map(t => t.name).join(' | '),
          Number(slotSrc.slot1100 ?? 0),
          Number(slotSrc.slot1240 ?? 0),
          Number(slotSrc.slot1640 ?? 0),
          Number(slotSrc.slot1900 ?? 0),
          ans,
          Number(r.notPicked ?? 0),
          Number(r.totalAttempted ?? 0),
        ]
        csvRows.push([...base, `${r.answerRate ?? 0}%`, Number(r.positiveCount ?? 0), Number(r.convertedCount ?? 0), ...proofTail])
        xlsxRows.push([...base, Number(r.answerRate ?? 0), Number(r.positiveCount ?? 0), Number(r.convertedCount ?? 0), ...proofTail])
      })
    } else if (tab === 'reports') {
      sheetName = 'EOD & Reports'
      columns = [
        { header: 'Date', key: 'date', type: 'date' },
        { header: 'Employee', key: 'name', type: 'text' },
        { header: 'Email', key: 'email', type: 'text' },
        { header: 'Team', key: 'team', type: 'text' },
        { header: 'Status', key: 'status', type: 'text', align: 'center' },
        { header: 'Cells Updated', key: 'cells', type: 'number' },
        { header: 'Calls Attempted', key: 'calls', type: 'number' },
        { header: 'Recordings Count', key: 'recCount', type: 'number' },
        { header: 'Recordings', key: 'recordings', type: 'text' },
        { header: 'Screenshots Count', key: 'shotCount', type: 'number' },
        { header: 'Screenshots', key: 'screenshots', type: 'text' },
        { header: 'Proof Links', key: 'proofLinks', type: 'text' },
        { header: 'Submitted At', key: 'submittedAt', type: 'text' },
      ]
      filteredReports.forEach(r => {
        const eodItem = r.eodIntelligence || findEodForUser(r.user)
        const recs = Array.isArray(eodItem?.recordings) ? eodItem.recordings : []
        const shots = Array.isArray(eodItem?.screenshots) ? eodItem.screenshots : []
        const links = Array.isArray(eodItem?.links) ? eodItem.links : []
        const row = [
          selectedDate,
          r.user?.name || '',
          r.user?.email || '',
          (r.user?.teams || []).map(t => t.name).join(' | '),
          r.status || 'NOT_SUBMITTED',
          Number(eodItem?.systemAudit?.totalCellsUpdated ?? eodItem?.cellsEdited ?? 0),
          Number(eodItem?.systemAudit?.callMetrics?.totalCallsAttempted ?? 0),
          recs.length,
          recs.map(x => x.name).filter(Boolean).join(' | '),
          shots.length,
          shots.map(x => x.name).filter(Boolean).join(' | '),
          links.map(l => typeof l === 'string' ? l : (l?.url || '')).filter(Boolean).join(' | '),
          formatTime(r.submittedAt),
        ]
        csvRows.push(row)
        xlsxRows.push(row)
      })
    } else if (tab === 'tasks') {
      sheetName = 'Tasks'
      columns = [
        { header: 'Date', key: 'date', type: 'date' },
        { header: 'Title', key: 'title', type: 'text' },
        { header: 'Assigned To', key: 'assignedTo', type: 'text' },
        { header: 'Assigned By', key: 'assignedBy', type: 'text' },
        { header: 'Priority', key: 'priority', type: 'text', align: 'center' },
        { header: 'Status', key: 'status', type: 'text', align: 'center' },
        { header: 'Due Date', key: 'dueDate', type: 'date' },
      ]
      filteredTasks.forEach(t => {
        const row = [
          selectedDate,
          t.title || '',
          t.assignedTo?.name || '',
          t.assignedBy?.name || '',
          t.priority || '',
          t.status || '',
          t.dueDate ? String(t.dueDate).slice(0, 10) : '',
        ]
        csvRows.push(row)
        xlsxRows.push(row)
      })
    } else if (tab === 'org') {
      sheetName = 'Teams & Users'
      columns = [
        { header: 'Date', key: 'date', type: 'date' },
        { header: 'Name', key: 'name', type: 'text' },
        { header: 'Email', key: 'email', type: 'text' },
        { header: 'Teams', key: 'teams', type: 'text' },
        { header: 'System Role', key: 'role', type: 'text', align: 'center' },
        { header: 'Status', key: 'status', type: 'text', align: 'center' },
      ]
      filteredUsers.forEach(u => {
        const row = [
          selectedDate,
          u.name || '',
          u.email || '',
          (u.teams || []).map(t => t.name).join(' | '),
          u.systemRole || '',
          u.status || '',
        ]
        csvRows.push(row)
        xlsxRows.push(row)
      })
    } else {
      sheetName = 'Workbooks'
      columns = [
        { header: 'Date', key: 'date', type: 'date' },
        { header: 'Title', key: 'title', type: 'text' },
        { header: 'Team', key: 'team', type: 'text' },
        { header: 'Owner', key: 'owner', type: 'text' },
        { header: 'Rows', key: 'rows', type: 'number' },
        { header: 'Updated At', key: 'updatedAt', type: 'text' },
      ]
      filteredWorkbooks.forEach(w => {
        const row = [
          selectedDate,
          w.title || '',
          w.styles?.teamName || '',
          w.owner?.name || '',
          Number(w._count?.rows ?? w.rowCount ?? 0),
          formatTime(w.updatedAt),
        ]
        csvRows.push(row)
        xlsxRows.push(row)
      })
    }

    return { columns, csvHeaders: columns.map(c => c.header), csvRows, xlsxRows, sheetName }
  }

  function handleExportCsv() {
    const { csvHeaders, csvRows } = buildSingleTabExport()
    if (csvRows.length === 0) {
      addToast('No rows match the current filter to export.', 'warning')
      return
    }
    downloadCsv(`workbook-${tab}-${selectedDate}.csv`, csvHeaders, csvRows)
    addToast(`Exported ${csvRows.length} rows to CSV!`, 'success')
  }

  async function handleExportXlsx() {
    const { columns, xlsxRows, sheetName } = buildSingleTabExport()
    if (xlsxRows.length === 0) {
      addToast('No rows match the current filter to export.', 'warning')
      return
    }
    setExportingXlsx(true)
    try {
      await downloadXlsx(`workbook-${tab}-${selectedDate}.xlsx`, sheetName, columns, xlsxRows)
      addToast(`Exported ${xlsxRows.length} rows to Excel (.xlsx)!`, 'success')
    } catch (err) {
      addToast(err.message || 'Failed to export Excel file.', 'error')
    } finally {
      setExportingXlsx(false)
    }
  }

  async function handleExportRange(format = 'csv') {
    if (!rangeFrom || !rangeTo || rangeFrom > rangeTo) {
      addToast('Select a valid From and To date range.', 'warning')
      return
    }
    setExportingRange(true)
    try {
      const res = await apiFetch(`/workbook/range?from=${encodeURIComponent(rangeFrom)}&to=${encodeURIComponent(rangeTo)}`)
      const list = (res?.rows || []).filter(r => {
        if (r.dataAdded === 'Not Available') return !q && teamFilter === 'ALL'
        if (teamFilter !== 'ALL' && !(r.team || '').toLowerCase().includes(teamFilter.toLowerCase())) return false
        if (q && !(r.name || '').toLowerCase().includes(q) && !(r.email || '').toLowerCase().includes(q) && !(r.team || '').toLowerCase().includes(q)) return false
        if (activeOnly && r.dataAdded !== 'Yes') return false
        return true
      })
      if (list.length === 0) {
        addToast(`No synced WorkBook data found between ${rangeFrom} and ${rangeTo}.`, 'warning')
        return
      }
      const columns = [
        { header: 'Date', key: 'date', type: 'date' },
        { header: 'Employee', key: 'name', type: 'text' },
        { header: 'Email', key: 'email', type: 'text' },
        { header: 'Team', key: 'team', type: 'text' },
        { header: 'Attempted', key: 'attempted', type: 'number' },
        { header: 'Answered', key: 'answered', type: 'number' },
        { header: 'Not Picked', key: 'notPicked', type: 'number' },
        { header: 'Answer %', key: 'answerRate', type: 'percent' },
        { header: 'POS (Positive)', key: 'positive', type: 'number' },
        { header: 'COS (Converted)', key: 'converted', type: 'number' },
        { header: 'Report Status', key: 'reportStatus', type: 'text', align: 'center' },
        { header: 'Cells Updated', key: 'cellsEdited', type: 'number' },
        { header: 'Sheets Worked', key: 'sheetsWorked', type: 'number' },
        { header: 'Files Uploaded', key: 'filesUploaded', type: 'number' },
        { header: 'Recordings Count', key: 'recordingsCount', type: 'number' },
        { header: 'Recordings', key: 'recordings', type: 'text' },
        { header: 'Screenshots Count', key: 'screenshotsCount', type: 'number' },
        { header: 'Screenshots', key: 'screenshots', type: 'text' },
        { header: 'Proof Links', key: 'proofLinks', type: 'text' },
        { header: 'Data Added', key: 'dataAdded', type: 'text', align: 'center' },
      ]
      if (format === 'xlsx') {
        const xlsxRows = list.map(r => [
          r.date, r.name, r.email, r.team || '—',
          Number(r.attempted ?? 0), Number(r.answered ?? 0), Number(r.notPicked ?? 0), Number(r.answerRate ?? 0),
          Number(r.positive ?? 0), Number(r.converted ?? 0),
          r.reportStatus, Number(r.cellsEdited ?? 0), Number(r.sheetsWorked ?? 0), Number(r.filesUploaded ?? 0),
          Number(r.recordingsCount ?? 0), r.recordings || '—',
          Number(r.screenshotsCount ?? 0), r.screenshots || '—',
          r.proofLinks || '—',
          r.dataAdded,
        ])
        await downloadXlsx(`workbook-daywise-${rangeFrom}-to-${rangeTo}.xlsx`, 'Daywise Report', columns, xlsxRows)
        addToast(`Exported ${list.length} daywise rows to Excel (.xlsx)!`, 'success')
      } else {
        const csvHeaders = columns.map(c => c.header)
        const csvRows = list.map(r => [
          r.date, r.name, r.email, r.team || '—',
          r.attempted, r.answered, r.notPicked, `${r.answerRate}%`,
          r.positive, r.converted,
          r.reportStatus, r.cellsEdited, r.sheetsWorked, r.filesUploaded,
          Number(r.recordingsCount ?? 0), r.recordings || '—',
          Number(r.screenshotsCount ?? 0), r.screenshots || '—',
          r.proofLinks || '—',
          r.dataAdded,
        ])
        downloadCsv(`workbook-daywise-${rangeFrom}-to-${rangeTo}.csv`, csvHeaders, csvRows)
        addToast(`Exported ${list.length} daywise rows (${res.daysCount} synced day(s))!`, 'success')
      }
    } catch (err) {
      addToast(err.message || 'Failed to export date-range report.', 'error')
    } finally {
      setExportingRange(false)
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Database size={24} /> WorkBook Synced Data</div>
          <div className="page-subtitle">
            Live synced users, teams, Salepoint calls, EOD reports, tasks, and workbooks
            {snapshot?.syncedAt ? ` · Last synced ${formatTime(snapshot.syncedAt)}` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`badge ${wbConn?.healthStatus === 'healthy' ? 'badge-done' : 'badge-warning'}`}>
            {counts.provider || wbConn?.provider || 'external'} &middot; {wbConn?.healthStatus || 'healthy'}
          </span>
          <input
            type="date"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            aria-label="WorkBook sync date"
          />
          <button className="btn btn-primary btn-sm" onClick={handleSyncNow} disabled={syncing}>
            <RefreshCw size={14} /> {syncing ? 'Syncing All...' : 'Sync All Data'}
          </button>
          <button className="btn btn-outline btn-sm" onClick={handleExportCsv} disabled={!snapshot}>
            <Download size={14} /> Export CSV
          </button>
          <button className="btn btn-outline btn-sm" onClick={handleExportXlsx} disabled={!snapshot || exportingXlsx}>
            <FileSpreadsheet size={14} /> {exportingXlsx ? 'Exporting...' : 'Export Excel'}
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> Print / PDF
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16, padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>
          Multi-Day Report Export (Daywise Calls, Answered, POS, COS &amp; EOD Status)
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="date" style={{ width: 'auto' }} value={rangeFrom} onChange={e => setRangeFrom(e.target.value)} aria-label="Range from date" />
          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>to</span>
          <input type="date" style={{ width: 'auto' }} value={rangeTo} onChange={e => setRangeTo(e.target.value)} aria-label="Range to date" />
          <button type="button" className="btn btn-primary btn-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => handleExportRange('csv')} disabled={exportingRange}>
            <Download size={14} /> {exportingRange ? 'Exporting...' : 'Export Range CSV'}
          </button>
          <button type="button" className="btn btn-outline btn-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => handleExportRange('xlsx')} disabled={exportingRange}>
            <FileSpreadsheet size={14} /> {exportingRange ? 'Exporting...' : 'Export Range Excel'}
          </button>
        </div>
      </div>

      <div className="metrics">
        <MetricCard
          label="Synced Users"
          value={counts.usersCount ?? wbUsers.length}
          sub={`${counts.teamsCount ?? wbTeams.length} teams`}
          icon={Users}
          bgColor="var(--primary-subtle)"
          fgColor="var(--primary)"
        />
        <MetricCard
          label="Salepoint Answered"
          value={counts.salepointAnswered ?? spRows.reduce((s, r) => s + Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0))), 0)}
          sub={`${counts.salepointAttempted ?? salepoint.totals?.totalAttempted ?? 0} attempted · ${counts.salepointConverted ?? salepoint.totals?.convertedCount ?? 0} converted`}
          icon={Phone}
          bgColor="var(--success-bg)"
          fgColor="var(--success)"
        />
        <MetricCard
          label="EOD Reports"
          value={counts.reportsSubmitted ?? 0}
          sub={`${snapshot?.reports?.summary?.reviewed ?? 0} reviewed · ${repRows.length} tracked`}
          icon={FileText}
          bgColor="var(--purple-subtle)"
          fgColor="var(--purple)"
        />
        <MetricCard
          label="WorkBook Tasks"
          value={counts.tasksCount ?? tasks.length}
          sub={`${tasks.filter(t => t.status === 'COMPLETED').length} completed`}
          icon={CheckSquare}
          bgColor="var(--info-bg)"
          fgColor="var(--info)"
        />
        <MetricCard
          label="Workbooks"
          value={counts.workbooksCount ?? workbooks.length}
          sub={`${counts.salepointActiveUsers ?? 0} active callers today`}
          icon={Layers}
          bgColor="var(--warning-bg)"
          fgColor="var(--warning)"
        />
      </div>

      {Array.isArray(salepoint.checkpoints) && salepoint.checkpoints.length > 0 && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <div className="card-title"><Clock size={16} /> Salepoint Checkpoints ({selectedDate})</div>
            <span className="badge badge-info">{salepoint.timezone || 'Asia/Kolkata (IST)'}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            {salepoint.checkpoints.map(cp => (
              <div key={cp.key} style={{ padding: 12, borderRadius: 10, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <strong style={{ fontSize: 13 }}>{cp.label}</strong>
                  <span className={`badge ${cp.status === 'COMPLETED' ? 'badge-done' : 'badge-pending'}`}>{cp.status}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 6 }}>{cp.windowLabel}</div>
                <div className="tabular" style={{ fontSize: 14, fontWeight: 700 }}>
                  {cp.intervalCalls} interval &middot; {cp.cumulativeCalls} cumulative
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="tabs-line" role="tablist">
        <button className={`tab-line-btn ${tab === 'salepoint' ? 'active' : ''}`} onClick={() => setTab('salepoint')}>
          Salepoint Calls ({filteredSalepoint.length})
        </button>
        <button className={`tab-line-btn ${tab === 'reports' ? 'active' : ''}`} onClick={() => setTab('reports')}>
          EOD &amp; Reports ({filteredReports.length})
        </button>
        <button className={`tab-line-btn ${tab === 'tasks' ? 'active' : ''}`} onClick={() => setTab('tasks')}>
          Tasks ({filteredTasks.length})
        </button>
        <button className={`tab-line-btn ${tab === 'org' ? 'active' : ''}`} onClick={() => setTab('org')}>
          Teams &amp; Users ({filteredUsers.length})
        </button>
        <button className={`tab-line-btn ${tab === 'workbooks' ? 'active' : ''}`} onClick={() => setTab('workbooks')}>
          Workbooks ({filteredWorkbooks.length})
        </button>
      </div>

      <div className="filter-bar">
        <div className="input-wrap" style={{ flex: 1, minWidth: 220 }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            placeholder="Search by employee, team, task, or workbook..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 34 }}
          />
        </div>

        <FilterSelect
          ariaLabel="Filter by team"
          value={teamFilter}
          onChange={setTeamFilter}
          options={[
            { value: 'ALL', label: 'All Teams' },
            ...teamOptions.map(name => ({ value: name, label: name })),
          ]}
        />

        {(tab === 'salepoint' || tab === 'reports') && (
          <button
            type="button"
            role="switch"
            aria-checked={activeOnly}
            className={`filter-toggle ${activeOnly ? 'active' : ''}`}
            onClick={() => setActiveOnly(v => !v)}
          >
            <span className="filter-toggle-switch" aria-hidden="true"><span className="filter-toggle-knob" /></span>
            Active only
          </button>
        )}

        {tab === 'org' && (
          <button
            type="button"
            role="switch"
            aria-checked={teamMembersOnly}
            className={`filter-toggle ${teamMembersOnly ? 'active' : ''}`}
            onClick={() => setTeamMembersOnly(v => !v)}
          >
            <span className="filter-toggle-switch" aria-hidden="true"><span className="filter-toggle-knob" /></span>
            Team members only
          </button>
        )}

        {tab === 'tasks' && (
          <FilterSelect
            ariaLabel="Filter by task status"
            value={taskStatus}
            onChange={setTaskStatus}
            minWidth={145}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              { value: 'PENDING', label: 'Pending' },
              { value: 'IN_PROGRESS', label: 'In Progress' },
              { value: 'COMPLETED', label: 'Completed' },
            ]}
          />
        )}
      </div>

      {loading ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-secondary)' }}>
          Loading synced WorkBook data...
        </div>
      ) : !snapshot ? (
        <div className="empty-state big">
          <Database size={36} />
          <h3>No Synced Snapshot for {selectedDate}</h3>
          <p>Click &ldquo;Sync All Data&rdquo; to pull the latest users, teams, Salepoint calls, reports, tasks, and workbooks.</p>
        </div>
      ) : (
        <>
          {tab === 'salepoint' && (() => {
            const hasPickedIntervals = filteredSalepoint.some(r => Boolean(r.pickedIntervals || r.answeredIntervals))
            const slotSuffix = hasPickedIntervals ? '' : ' (Att)'
            return (
            <div className="tbl-wrap">
              <table className="tbl tbl-compact">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Team</th>
                    <th title={hasPickedIntervals ? 'Answered calls in 11:00 slot' : 'Attempted calls in 11:00 slot (WorkBook has not sent pickedIntervals yet)'}>11:00{slotSuffix}</th>
                    <th title={hasPickedIntervals ? 'Answered calls in 12:40 slot' : 'Attempted calls in 12:40 slot (WorkBook has not sent pickedIntervals yet)'}>12:40{slotSuffix}</th>
                    <th title={hasPickedIntervals ? 'Answered calls in 16:40 slot' : 'Attempted calls in 16:40 slot (WorkBook has not sent pickedIntervals yet)'}>16:40{slotSuffix}</th>
                    <th title={hasPickedIntervals ? 'Answered calls in 19:00 slot' : 'Attempted calls in 19:00 slot (WorkBook has not sent pickedIntervals yet)'}>19:00{slotSuffix}</th>
                    <th>Answered</th>
                    <th>Not Picked</th>
                    <th>Attempted</th>
                    <th>Answer %</th>
                    <th>Positive</th>
                    <th>Converted</th>
                    <th>Last Call</th>
                    <th>View</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSalepoint.length === 0 ? (
                    <tr><td colSpan="14" className="tbl-empty">No Salepoint records match the current filter.</td></tr>
                  ) : filteredSalepoint.map((r, i) => {
                    const slotSrc = r.pickedIntervals || r.answeredIntervals || r.intervals || {}
                    return (
                    <tr key={r.user?.id || i}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{r.user?.name || '—'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.user?.email}</div>
                      </td>
                      <td>{(r.user?.teams || []).map(t => t.name).join(', ') || '—'}</td>
                      <td className="tabular">{slotSrc.slot1100 ?? 0}</td>
                      <td className="tabular">{slotSrc.slot1240 ?? 0}</td>
                      <td className="tabular">{slotSrc.slot1640 ?? 0}</td>
                      <td className="tabular">{slotSrc.slot1900 ?? 0}</td>
                      <td className="tabular" style={{ fontWeight: 700 }}>{Number(r.pickedCount ?? Math.max(0, Number(r.totalAttempted || 0) - Number(r.notPicked || 0)))}</td>
                      <td className="tabular">{r.notPicked ?? 0}</td>
                      <td className="tabular" style={{ fontWeight: 700 }}>{r.totalAttempted ?? 0}</td>
                      <td className="tabular">{r.answerRate ?? 0}%</td>
                      <td className="tabular">{r.positiveCount ?? 0}</td>
                      <td className="tabular" style={{ color: 'var(--success)', fontWeight: 700 }}>{r.convertedCount ?? 0}</td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{formatTime(r.lastCallAt)}</td>
                      <td>
                        <button type="button" className="btn btn-outline btn-xs" onClick={() => setDetailUser(r.user)} style={{ whiteSpace: 'nowrap' }}>
                          <Eye size={13} /> View Data
                        </button>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            )
          })()}

          {tab === 'reports' && (
            <div className="tbl-wrap">
              <table className="tbl tbl-compact">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Team</th>
                    <th>Status</th>
                    <th>Mode</th>
                    <th>Hours</th>
                    <th>Cells Updated</th>
                    <th>Sheets</th>
                    <th>Calls Attempted</th>
                    <th>Recordings</th>
                    <th>Screenshots</th>
                    <th>Proof Links</th>
                    <th>Verdict</th>
                    <th>View</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.length === 0 ? (
                    <tr><td colSpan="13" className="tbl-empty">No report or EOD records match the current filter.</td></tr>
                  ) : filteredReports.map((r, i) => {
                    const eod = r.eodIntelligence || eodByUserId.get(r.user?.id) || {}
                    const sys = eod.systemAudit || {}
                    const calls = sys.callMetrics?.totalCallsAttempted ?? 0
                    const recs = Array.isArray(eod.recordings) ? eod.recordings : []
                    const shots = Array.isArray(eod.screenshots) ? eod.screenshots : []
                    const links = (Array.isArray(eod.links) ? eod.links : []).map(l => typeof l === 'string' ? l : (l?.url || '')).filter(Boolean)
                    return (
                      <tr key={r.user?.id || i}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{r.user?.name || '—'}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.user?.email}</div>
                        </td>
                        <td>{(r.user?.teams || []).map(t => t.name).join(', ') || '—'}</td>
                        <td>
                          <span className={`badge ${r.status === 'APPROVED' || r.status === 'REVIEWED' ? 'badge-done' : r.status === 'SUBMITTED' ? 'badge-info' : 'badge-pending'}`}>
                            {r.status || 'NOT_SUBMITTED'}
                          </span>
                        </td>
                        <td>{r.workingMode || '—'}</td>
                        <td className="tabular">{r.hoursWorked ?? '—'}</td>
                        <td className="tabular" style={{ fontWeight: 700 }}>{sys.totalCellsUpdated ?? eod.cellsEdited ?? 0}</td>
                        <td className="tabular">{sys.sheetsCount ?? eod.sheetsWorked ?? 0}</td>
                        <td className="tabular">{calls}</td>
                        <td style={{ fontSize: 12, maxWidth: 180 }}>
                          {recs.length > 0 ? (
                            <span title={recs.map(x => x.name).join(', ')}>{recs.length}: {recs[0].name}{recs.length > 1 ? ` +${recs.length - 1}` : ''}</span>
                          ) : '—'}
                        </td>
                        <td style={{ fontSize: 12, maxWidth: 180 }}>
                          {shots.length > 0 ? (
                            <span title={shots.map(x => x.name).join(', ')}>{shots.length}: {shots[0].name}{shots.length > 1 ? ` +${shots.length - 1}` : ''}</span>
                          ) : '—'}
                        </td>
                        <td style={{ fontSize: 12 }}>
                          {links.length > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              {links.slice(0, 2).map((u, idx) => (
                                <a key={idx} href={u} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
                                  Proof {idx + 1}
                                </a>
                              ))}
                              {links.length > 2 && <span style={{ color: 'var(--text-muted)' }}>+{links.length - 2} more</span>}
                            </div>
                          ) : '—'}
                        </td>
                        <td style={{ fontSize: 12 }}>{eod.reconciliationVerdict || '—'}</td>
                        <td>
                          <button type="button" className="btn btn-outline btn-xs" onClick={() => setDetailUser(r.user)} style={{ whiteSpace: 'nowrap' }}>
                            <Eye size={13} /> View Data
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'tasks' && (
            <div className="tbl-wrap">
              <table className="tbl tbl-compact">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Assigned To</th>
                    <th>Assigned By</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Target Date</th>
                    <th>Progress / Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.length === 0 ? (
                    <tr><td colSpan="7" className="tbl-empty">No WorkBook tasks match the current filter.</td></tr>
                  ) : filteredTasks.map(t => (
                    <tr key={t.id}>
                      <td style={{ maxWidth: 320 }}>
                        <div style={{ fontWeight: 700 }}>{t.title}</div>
                        {t.actualCellsWorked && <div style={{ fontSize: 11.5, color: 'var(--primary)' }}>Cells: {t.actualCellsWorked}</div>}
                      </td>
                      <td>
                        <div>{t.assignedTo?.name || '—'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{t.assignedTo?.email || ''}</div>
                      </td>
                      <td>{t.assignedBy?.name || '—'}</td>
                      <td>
                        <span className={`badge ${t.priority === 'HIGH' || t.priority === 'URGENT' ? 'badge-missed' : 'badge-pending'}`}>
                          {t.priority}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${t.status === 'COMPLETED' ? 'badge-done' : t.status === 'IN_PROGRESS' ? 'badge-info' : 'badge-warning'}`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="tabular">{t.targetDate ? String(t.targetDate).slice(0, 10) : '—'}</td>
                      <td style={{ maxWidth: 260, fontSize: 12, color: 'var(--text-secondary)' }}>
                        {t.notes ? String(t.notes).split('\n')[0].slice(0, 100) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        {tab === 'org' && (
            <>
              <div className="team-cards" style={{ marginBottom: 20 }}>
                {wbTeams.map(t => (
                  <div key={t.id} className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 15 }}>{t.name}</strong>
                      <span className="badge badge-info">{t.code || t.department || 'Team'}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6 }}>
                      Department: <strong>{t.department || '—'}</strong>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      {(t.members || []).length} synced member(s)
                    </div>
                  </div>
                ))}
              </div>

              <div className="tbl-wrap">
                <table className="tbl">
                  <thead>
                    <tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Teams</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr><td colSpan="6" className="tbl-empty">No WorkBook users match the search.</td></tr>
                    ) : filteredUsers.map(u => (
                      <tr key={u.id}>
                        <td><strong>{u.name}</strong></td>
                        <td>{u.email}</td>
                        <td className="tabular">{u.phone || '—'}</td>
                        <td><span className="badge badge-info">{u.systemRole}</span></td>
                        <td>{(u.teams || []).map(t => t.name).join(', ') || '—'}</td>
                        <td><span className={`badge ${u.status === 'ACTIVE' ? 'badge-done' : 'badge-missed'}`}>{u.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'workbooks' && (
            <div className="tbl-wrap">
              <table className="tbl tbl-compact">
                <thead>
                  <tr><th>Title</th><th>Owner</th><th>Team</th><th>Sheets</th><th>Version</th><th>Last Updated</th></tr>
                </thead>
                <tbody>
                  {filteredWorkbooks.length === 0 ? (
                    <tr><td colSpan="6" className="tbl-empty">No workbooks match the search.</td></tr>
                  ) : filteredWorkbooks.map(w => (
                    <tr key={w.id}>
                      <td><strong>{w.title}</strong></td>
                      <td>
                        <div>{w.owner?.name || '—'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{w.owner?.email || ''}</div>
                      </td>
                      <td>{w.styles?.teamName || (w.styles?.isPersonal ? 'Personal' : '—')}</td>
                      <td className="tabular">{(w.sheets || []).length}</td>
                      <td className="tabular">v{w.version ?? 1}</td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{formatTime(w.lastEditedAt || w.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {(() => {
        if (!detailUser) return null
        const uid = detailUser.id
        const uem = (detailUser.email || '').trim().toLowerCase()
        const sp = spRows.find(r => (uid && r.user?.id === uid) || (uem && (r.user?.email || '').trim().toLowerCase() === uem))
        const rep = repRows.find(r => (uid && r.user?.id === uid) || (uem && (r.user?.email || '').trim().toLowerCase() === uem))
        const eod = rep?.eodIntelligence || findEodForUser(detailUser) || {}
        const sys = eod.systemAudit || {}
        const slotSrc = sp?.pickedIntervals || sp?.answeredIntervals || sp?.intervals || {}
        const att = Number(sp?.totalAttempted ?? sys.callMetrics?.totalCallsAttempted ?? 0)
        const ans = Number(sp?.pickedCount ?? Math.max(0, att - Number(sp?.notPicked || 0)))
        const notPicked = Number(sp?.notPicked ?? Math.max(0, att - ans))
        const recs = Array.isArray(eod.recordings) ? eod.recordings : []
        const shots = Array.isArray(eod.screenshots) ? eod.screenshots : []
        const other = Array.isArray(eod.otherFiles) ? eod.otherFiles : []
        const links = (Array.isArray(eod.links) ? eod.links : []).map(l => typeof l === 'string' ? l : (l?.url || '')).filter(Boolean)

        const rawDur = sp?.totalDurationSeconds ?? sp?.callDurationSeconds ?? sp?.durationSeconds ?? sp?.callDuration ?? sys.callMetrics?.totalDurationSeconds ?? null
        const formatDur = (val) => {
          if (val === null || val === undefined || val === '') return null
          const n = Number(val)
          if (!Number.isFinite(n)) return String(val)
          if (n <= 0) return '0m 0s'
          const h = Math.floor(n / 3600)
          const m = Math.floor((n % 3600) / 60)
          const s = Math.floor(n % 60)
          return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`
        }
        const durText = formatDur(rawDur)

        return (
          <Drawer
            open={Boolean(detailUser)}
            onClose={() => setDetailUser(null)}
            title={detailUser.name || 'Employee Report'}
            subtitle={`${detailUser.email || ''} · ${selectedDate} · ${(detailUser.teams || []).map(t => t.name).join(', ') || 'No Team'}`}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>ATTEMPTED</div>
                  <div className="tabular" style={{ fontSize: 18, fontWeight: 800 }}>{att}</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>ANSWERED</div>
                  <div className="tabular" style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary)' }}>{ans}</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>NOT PICKED</div>
                  <div className="tabular" style={{ fontSize: 18, fontWeight: 800 }}>{notPicked}</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>ANSWER %</div>
                  <div className="tabular" style={{ fontSize: 18, fontWeight: 800 }}>{sp?.answerRate ?? (att > 0 ? Math.round((ans / att) * 100) : 0)}%</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>POSITIVE (POS)</div>
                  <div className="tabular" style={{ fontSize: 18, fontWeight: 800 }}>{sp?.positiveCount ?? 0}</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>CONVERTED (COS)</div>
                  <div className="tabular" style={{ fontSize: 18, fontWeight: 800, color: 'var(--success)' }}>{sp?.convertedCount ?? 0}</div>
                </div>
              </div>

              <div className="card" style={{ padding: 12 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>Call Time Duration &amp; Slots</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12.5, marginBottom: 10 }}>
                  <div><span style={{ color: 'var(--text-muted)' }}>Call Time Duration:</span> <strong>{durText || (recs.length > 0 ? `${recs.length} recording(s) attached` : 'Not provided by WorkBook')}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Hours Worked (EOD):</span> <strong>{rep?.hoursWorked ?? '—'}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Last Call (IST):</span> <strong>{formatTime(sp?.lastCallAt)}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>EOD Status:</span> <strong>{rep?.status || eod.eodStatus || 'NOT_SUBMITTED'}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Cells Updated:</span> <strong>{sys.totalCellsUpdated ?? eod.cellsEdited ?? 0}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Sheets Worked:</span> <strong>{sys.sheetsCount ?? eod.sheetsWorked ?? 0}</strong></div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, fontSize: 12, textAlign: 'center' }}>
                  <div style={{ padding: 6, borderRadius: 6, background: 'var(--surface-subtle)' }}>11:00<br /><strong>{slotSrc.slot1100 ?? 0}</strong></div>
                  <div style={{ padding: 6, borderRadius: 6, background: 'var(--surface-subtle)' }}>12:40<br /><strong>{slotSrc.slot1240 ?? 0}</strong></div>
                  <div style={{ padding: 6, borderRadius: 6, background: 'var(--surface-subtle)' }}>16:40<br /><strong>{slotSrc.slot1640 ?? 0}</strong></div>
                  <div style={{ padding: 6, borderRadius: 6, background: 'var(--surface-subtle)' }}>19:00<br /><strong>{slotSrc.slot1900 ?? 0}</strong></div>
                </div>
              </div>

              <div className="card" style={{ padding: 12 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Voice Recordings ({recs.length})</div>
                {recs.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No voice recordings uploaded.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {recs.map((f, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, gap: 8 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                        {f.downloadUrl && (
                          <a href={f.downloadUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-xs" style={{ flexShrink: 0 }}>
                            <ExternalLink size={12} /> Open
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card" style={{ padding: 12 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Screenshots ({shots.length})</div>
                {shots.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No screenshots uploaded.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {shots.map((f, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, gap: 8 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                        {f.downloadUrl && (
                          <a href={f.downloadUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-xs" style={{ flexShrink: 0 }}>
                            <ExternalLink size={12} /> View
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card" style={{ padding: 12 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Work / Proof Links ({links.length})</div>
                {links.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No external work links submitted.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {links.map((u, idx) => (
                      <a key={idx} href={u} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: 'var(--primary)', textDecoration: 'underline', wordBreak: 'break-all' }}>
                        {u}
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {other.length > 0 && (
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Other Uploaded Files ({other.length})</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {other.map((f, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, gap: 8 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                        {f.downloadUrl && (
                          <a href={f.downloadUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-xs" style={{ flexShrink: 0 }}>
                            <ExternalLink size={12} /> Open
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Drawer>
        )
      })()}
    </div>
  )
}
