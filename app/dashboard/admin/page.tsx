'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  Clock,
  FileSpreadsheet,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Hourglass,
  Download,
  Search,
  X,
  BarChart3,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  CalendarX2,
  Inbox,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { TopNav } from '@/components/shared/top-nav'
import { ShiftCalendar } from '@/components/shared/shift-calendar'

type RoleType = 'admin_hrd' | 'kepala_bagian' | 'karyawan'
type ShiftCode = 'A' | 'B' | 'C'

interface Profile {
  id: string
  employee_code: string
  username: string
  full_name: string
  email: string
  department: string
  position: string
  role: RoleType
  created_at: string
}

interface ShiftSchedule {
  id: string
  employee_id: string
  work_date: string
  shift_code: ShiftCode
  created_by: string | null
  profiles?: {
    full_name: string
    employee_code: string
    department: string
  }
}

interface RotationHistory {
  id: string
  employee_id: string
  work_date: string
  previous_shift: string | null
  new_shift: string
  reason?: string | null
  changed_at: string
  employee?: { full_name: string; employee_code: string }
  changer?: { full_name: string }
}

interface OvertimeRecord {
  id: string
  employee_id: string
  overtime_date: string
  duration_hours: number
  reason: string
  status: 'tercatat' | 'terverifikasi'
  created_at: string
  profiles?: {
    full_name: string
    employee_code: string
    department: string
  }
}

interface ShiftGapWarning {
  level: 'high' | 'medium'
  gapHours: number
  message: string
}

const SHIFT_INFO: Record<ShiftCode, { label: string; time: string; badge: string; dot: string }> = {
  A: {
    label: 'Shift A (Pagi)',
    time: '07:00 - 15:00',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'bg-sky-400',
  },
  B: {
    label: 'Shift B (Siang)',
    time: '15:00 - 23:00',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-400',
  },
  C: {
    label: 'Shift C (Malam)',
    time: '23:00 - 07:00',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-400',
  },
}

const ROLE_META: Record<RoleType, { label: string; badge: string }> = {
  admin_hrd: {
    label: 'Admin / HRD',
    badge: 'bg-zinc-900 text-white border-zinc-800',
  },
  kepala_bagian: {
    label: 'Kepala Bagian',
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  karyawan: {
    label: 'Karyawan',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
  },
}

const CARD =
  'bg-white rounded-3xl border border-slate-200/70 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]'

function shiftDate(dateStr: string, days: number): string {
  if (!dateStr) return ''
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().split('T')[0]
}

const formatDateID = (dateStr: string, style: 'long' | 'short' = 'long') => {
  if (!dateStr) return '-'
  const d = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString(
    'id-ID',
    style === 'long'
      ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
      : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
  )
}

function getShiftGapWarning(
  employeeId: string,
  workDate: string,
  newShift: ShiftCode,
  schedules: ShiftSchedule[],
  ignoreScheduleId?: string
): ShiftGapWarning | null {
  if (!employeeId || !workDate) return null

  const prevDate = shiftDate(workDate, -1)
  const nextDate = shiftDate(workDate, 1)

  const prevSched = schedules.find(
    (s) => s.employee_id === employeeId && s.work_date === prevDate && s.id !== ignoreScheduleId
  )
  const nextSched = schedules.find(
    (s) => s.employee_id === employeeId && s.work_date === nextDate && s.id !== ignoreScheduleId
  )

  if (prevSched) {
    if (prevSched.shift_code === 'C' && newShift === 'A') {
      return {
        level: 'high',
        gapHours: 0,
        message: `Peringatan Bentrok Jam Istirahat (0 Jam): Kemarin dijadwalkan Shift C (selesai 07:00) dan hari ini langsung Shift A (mulai 07:00).`,
      }
    }
    if (
      (prevSched.shift_code === 'C' && newShift === 'B') ||
      (prevSched.shift_code === 'B' && newShift === 'A')
    ) {
      return {
        level: 'medium',
        gapHours: 8,
        message: `Perhatian Jeda Istirahat Singkat (8 Jam): Transisi dari Shift ${prevSched.shift_code} kemarin ke Shift ${newShift} hari ini.`,
      }
    }
  }

  if (nextSched) {
    if (newShift === 'C' && nextSched.shift_code === 'A') {
      return {
        level: 'high',
        gapHours: 0,
        message: `Peringatan Bentrok Jam Istirahat (0 Jam): Shift C selesai pukul 07:00 besok, berbenturan langsung dengan Shift A besok.`,
      }
    }
    if (
      (newShift === 'C' && nextSched.shift_code === 'B') ||
      (newShift === 'B' && nextSched.shift_code === 'A')
    ) {
      return {
        level: 'medium',
        gapHours: 8,
        message: `Perhatian Jeda Istirahat Singkat (8 Jam): Transisi dari Shift ${newShift} ke Shift ${nextSched.shift_code} pada hari berikutnya.`,
      }
    }
  }

  return null
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon
  title: string
  description?: string
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="h-14 w-14 rounded-2xl bg-[#F4F7F5] text-zinc-400 grid place-items-center">
        <Icon className="h-6 w-6" />
      </div>
      <p className="mt-4 text-sm font-semibold text-zinc-700">{title}</p>
      {description && <p className="mt-1 text-[13px] text-zinc-400 max-w-xs">{description}</p>}
    </div>
  )
}

export default function AdminDashboardPage() {
  const supabase = createClient()

  const [activeTab, setActiveTab] = useState<
    'overview' | 'employees' | 'schedules' | 'overtimes' | 'reports'
  >('overview')

  const [currentProfile, setCurrentProfile] = useState<Profile | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [schedules, setSchedules] = useState<ShiftSchedule[]>([])
  const [rotations, setRotations] = useState<RotationHistory[]>([])
  const [overtimes, setOvertimes] = useState<OvertimeRecord[]>([])

  const [todayStr, setTodayStr] = useState('')
  const [selectedCalDate, setSelectedCalDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Filter states
  const [empSearch, setEmpSearch] = useState('')
  const [empRoleFilter, setEmpRoleFilter] = useState<'ALL' | RoleType>('ALL')
  const [schedShiftFilter, setSchedShiftFilter] = useState<'ALL' | ShiftCode>('ALL')
  const [schedSearch, setSchedSearch] = useState('')
  const [otStatusFilter, setOtStatusFilter] = useState<'ALL' | 'tercatat' | 'terverifikasi'>('ALL')

  // Modal User CRUD
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<Profile | null>(null)
  const [userForm, setUserForm] = useState({
    employee_code: '',
    full_name: '',
    username: '',
    email: '',
    department: 'Produksi',
    position: 'Staf Operasional',
    role: 'karyawan' as RoleType,
    password: '',
  })

  // Modal Schedule CRUD
  const [schedModalOpen, setSchedModalOpen] = useState(false)
  const [editingSched, setEditingSched] = useState<ShiftSchedule | null>(null)
  const [schedForm, setSchedForm] = useState({
    employee_id: '',
    work_date: '',
    shift_code: 'A' as ShiftCode,
    reason: '',
  })

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    setTimeout(() => setFeedback(null), 5000)
  }

  const fetchAllData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const [profAllRes, schedRes, rotRes, otRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase
        .from('shift_schedules')
        .select('*, profiles:employee_id(full_name, employee_code, department)')
        .order('work_date', { ascending: true })
        .limit(300),
      supabase
        .from('rotation_histories')
        .select('*, employee:employee_id(full_name, employee_code), changer:changed_by(full_name)')
        .order('changed_at', { ascending: false })
        .limit(60),
      supabase
        .from('overtime_records')
        .select('*, profiles:employee_id(full_name, employee_code, department)')
        .order('overtime_date', { ascending: false })
        .limit(200),
    ])

    if (profAllRes.data) {
      const allProfs = profAllRes.data as Profile[]
      setProfiles(allProfs)
      if (user) {
        const me = allProfs.find((p) => p.id === user.id) || null
        setCurrentProfile(me)
      }
    }
    if (schedRes.data) setSchedules(schedRes.data as unknown as ShiftSchedule[])
    if (rotRes.data) setRotations(rotRes.data as unknown as RotationHistory[])
    if (otRes.data) setOvertimes(otRes.data as unknown as OvertimeRecord[])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0]
    setTodayStr(today)
    setSelectedCalDate(today)
    fetchAllData()
  }, [fetchAllData])

  // Hanya karyawan operasional untuk metrik, penjadwalan, dan laporan
  const operationalEmployees = profiles.filter((p) => p.role === 'karyawan')
  const operationalIds = new Set(operationalEmployees.map((e) => e.id))

  const todaySchedules = schedules.filter(
    (s) => s.work_date === todayStr && operationalIds.has(s.employee_id)
  )
  const shiftACount = todaySchedules.filter((s) => s.shift_code === 'A').length
  const shiftBCount = todaySchedules.filter((s) => s.shift_code === 'B').length
  const shiftCCount = todaySchedules.filter((s) => s.shift_code === 'C').length
  const activeDeptCount = new Set(
    todaySchedules.map((s) => s.profiles?.department).filter(Boolean)
  ).size

  const operationalOvertimes = overtimes.filter((o) => operationalIds.has(o.employee_id))
  const totalOtHours = operationalOvertimes.reduce((sum, o) => sum + Number(o.duration_hours), 0)
  const verifiedOtHours = operationalOvertimes
    .filter((o) => o.status === 'terverifikasi')
    .reduce((sum, o) => sum + Number(o.duration_hours), 0)
  const pendingOvertimes = operationalOvertimes.filter((o) => o.status === 'tercatat')
  const verifiedRatio = totalOtHours > 0 ? Math.round((verifiedOtHours / totalOtHours) * 100) : 0

  // Data distribusi lembur per karyawan operasional
  const employeeOtStats = operationalEmployees
    .map((emp) => {
      const empOts = operationalOvertimes.filter((o) => o.employee_id === emp.id)
      const verified = empOts
        .filter((o) => o.status === 'terverifikasi')
        .reduce((s, o) => s + Number(o.duration_hours), 0)
      const pending = empOts
        .filter((o) => o.status === 'tercatat')
        .reduce((s, o) => s + Number(o.duration_hours), 0)
      return {
        ...emp,
        verifiedHours: verified,
        pendingHours: pending,
        totalHours: verified + pending,
      }
    })
    .sort((a, b) => b.totalHours - a.totalHours)

  const maxEmpOt = Math.max(...employeeOtStats.map((e) => e.totalHours), 1)
  const avgEmpOt =
    operationalEmployees.length > 0
      ? (totalOtHours / operationalEmployees.length).toFixed(1)
      : '0'

  const selectedDaySchedules = schedules.filter(
    (s) => s.work_date === selectedCalDate && operationalIds.has(s.employee_id)
  )

  // Filter lists
  const filteredProfiles = profiles.filter((p) => {
    const matchRole = empRoleFilter === 'ALL' ? true : p.role === empRoleFilter
    const q = empSearch.trim().toLowerCase()
    const matchQuery =
      !q ||
      p.full_name.toLowerCase().includes(q) ||
      p.employee_code.toLowerCase().includes(q) ||
      p.username?.toLowerCase().includes(q) ||
      p.department.toLowerCase().includes(q)
    return matchRole && matchQuery
  })

  const filteredSchedules = schedules.filter((s) => {
    if (!operationalIds.has(s.employee_id)) return false
    const matchShift = schedShiftFilter === 'ALL' ? true : s.shift_code === schedShiftFilter
    const q = schedSearch.trim().toLowerCase()
    const matchQuery =
      !q ||
      s.profiles?.full_name?.toLowerCase().includes(q) ||
      s.profiles?.employee_code?.toLowerCase().includes(q) ||
      s.profiles?.department?.toLowerCase().includes(q)
    return matchShift && matchQuery
  })

  const filteredOvertimes = operationalOvertimes.filter((o) =>
    otStatusFilter === 'ALL' ? true : o.status === otStatusFilter
  )

  // ===== HANDLER AKUN KARYAWAN =====
  const openCreateUserModal = () => {
    const maxNum = profiles.reduce((max, p) => {
      const num = parseInt(p.employee_code?.replace(/\D/g, '') || '0', 10)
      return num > max ? num : max
    }, 100)

    setEditingUser(null)
    setUserForm({
      employee_code: `EMP-${maxNum + 1}`,
      full_name: '',
      username: '',
      email: '',
      department: 'Produksi',
      position: 'Staf Operasional',
      role: 'karyawan',
      password: '',
    })
    setUserModalOpen(true)
  }

  const openEditUserModal = (user: Profile) => {
    setEditingUser(user)
    setUserForm({
      employee_code: user.employee_code || '',
      full_name: user.full_name || '',
      username: user.username || '',
      email: user.email || '',
      department: user.department || 'Produksi',
      position: user.position || '',
      role: user.role,
      password: '',
    })
    setUserModalOpen(true)
  }

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const payload = {
        ...(editingUser ? { id: editingUser.id } : {}),
        employee_code: userForm.employee_code.trim(),
        full_name: userForm.full_name.trim(),
        username: userForm.username.trim().toLowerCase(),
        email: userForm.email.trim().toLowerCase(),
        department: userForm.department.trim(),
        position: userForm.position.trim(),
        role: userForm.role,
        password: userForm.password,
      }

      const res = await fetch('/api/admin/employees', {
        method: editingUser ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const errMsg =
          data.error ||
          data.message ||
          `Gagal menyimpan data akun pengguna (Kode HTTP: ${res.status}).`
        notify('error', errMsg)
      } else {
        notify(
          'success',
          editingUser ? 'Data akun berhasil diperbarui.' : 'Akun pengguna baru berhasil dibuat.'
        )
        setUserModalOpen(false)
        await fetchAllData()
      }
    } catch {
      notify('error', 'Terjadi kesalahan jaringan saat menghubungi server.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteUser = async (user: Profile) => {
    if (!window.confirm(`Hapus akun "${user.full_name}" (${user.employee_code}) secara permanen?`)) {
      return
    }
    try {
      const res = await fetch(`/api/admin/employees?id=${user.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: user.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        notify('error', data.error || data.message || 'Gagal menghapus akun pengguna.')
      } else {
        notify('success', `Akun ${user.full_name} berhasil dihapus.`)
        await fetchAllData()
      }
    } catch {
      notify('error', 'Gagal menghapus akun pengguna.')
    }
  }

  // ===== HANDLER JADWAL & ROTASI =====
  const openCreateSchedModal = (presetDate?: string) => {
    setEditingSched(null)
    setSchedForm({
      employee_id: operationalEmployees[0]?.id || '',
      work_date: presetDate || selectedCalDate || todayStr,
      shift_code: 'A',
      reason: '',
    })
    setSchedModalOpen(true)
  }

  const openEditSchedModal = (sched: ShiftSchedule) => {
    setEditingSched(sched)
    setSchedForm({
      employee_id: sched.employee_id,
      work_date: sched.work_date,
      shift_code: sched.shift_code,
      reason: '',
    })
    setSchedModalOpen(true)
  }

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!schedForm.employee_id || !schedForm.work_date) return
    setSubmitting(true)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      const existingSameDay = schedules.find(
        (s) =>
          s.employee_id === schedForm.employee_id &&
          s.work_date === schedForm.work_date &&
          s.id !== editingSched?.id
      )

      const targetRecord = editingSched || existingSameDay
      const previousShift = targetRecord ? targetRecord.shift_code : null

      if (targetRecord) {
        const { error } = await supabase
          .from('shift_schedules')
          .update({
            employee_id: schedForm.employee_id,
            work_date: schedForm.work_date,
            shift_code: schedForm.shift_code,
          })
          .eq('id', targetRecord.id)

        if (error) throw error
      } else {
        const { error } = await supabase.from('shift_schedules').insert({
          employee_id: schedForm.employee_id,
          work_date: schedForm.work_date,
          shift_code: schedForm.shift_code,
          created_by: user?.id || null,
        })

        if (error) throw error
      }

      // Catat log rotasi/penjadwalan
      await supabase.from('rotation_histories').insert({
        employee_id: schedForm.employee_id,
        work_date: schedForm.work_date,
        previous_shift: previousShift,
        new_shift: schedForm.shift_code,
        reason: schedForm.reason.trim() || null,
        changed_by: user?.id || null,
      })

      notify(
        'success',
        targetRecord ? 'Jadwal shift berhasil diperbarui.' : 'Jadwal shift baru berhasil ditetapkan.'
      )
      setSchedModalOpen(false)
      await fetchAllData()
    } catch {
      notify('error', 'Gagal menyimpan jadwal shift. Periksa kembali data input.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteSchedule = async (sched: ShiftSchedule) => {
    if (!window.confirm(`Hapus jadwal shift tanggal ${formatDateID(sched.work_date, 'short')}?`)) {
      return
    }
    const { error } = await supabase.from('shift_schedules').delete().eq('id', sched.id)
    if (error) {
      notify('error', 'Gagal menghapus jadwal shift.')
    } else {
      notify('success', 'Jadwal shift berhasil dihapus.')
      await fetchAllData()
    }
  }

  // ===== HANDLER LEMBUR =====
  const handleVerifyOvertime = async (id: string) => {
    const { error } = await supabase
      .from('overtime_records')
      .update({ status: 'terverifikasi' })
      .eq('id', id)

    if (error) {
      notify('error', 'Gagal memverifikasi catatan lembur.')
    } else {
      notify('success', 'Catatan lembur berhasil diverifikasi HRD.')
      await fetchAllData()
    }
  }

  const handleDeleteOvertime = async (ot: OvertimeRecord) => {
    if (
      !window.confirm(
        `Hapus catatan lembur ${ot.profiles?.full_name || 'karyawan'} (${ot.duration_hours} jam)?`
      )
    ) {
      return
    }
    const { error } = await supabase.from('overtime_records').delete().eq('id', ot.id)
    if (error) {
      notify('error', 'Gagal menghapus catatan lembur.')
    } else {
      notify('success', 'Catatan lembur berhasil dihapus.')
      await fetchAllData()
    }
  }

  // ===== EKSPOR LAPORAN CSV =====
  const handleExportCSV = () => {
    const headers = [
      'NIK',
      'Nama Karyawan',
      'Departemen',
      'Jabatan',
      'Total Jadwal (Hari)',
      'Shift A',
      'Shift B',
      'Shift C',
      'Total Lembur (Jam)',
      'Lembur Terverifikasi (Jam)',
      'Lembur Menunggu (Jam)',
    ]

    const rows = operationalEmployees.map((emp) => {
      const empScheds = schedules.filter((s) => s.employee_id === emp.id)
      const countA = empScheds.filter((s) => s.shift_code === 'A').length
      const countB = empScheds.filter((s) => s.shift_code === 'B').length
      const countC = empScheds.filter((s) => s.shift_code === 'C').length
      const empOts = operationalOvertimes.filter((o) => o.employee_id === emp.id)
      const verOt = empOts
        .filter((o) => o.status === 'terverifikasi')
        .reduce((s, o) => s + Number(o.duration_hours), 0)
      const penOt = empOts
        .filter((o) => o.status === 'tercatat')
        .reduce((s, o) => s + Number(o.duration_hours), 0)

      return [
        emp.employee_code,
        `"${emp.full_name}"`,
        `"${emp.department}"`,
        `"${emp.position}"`,
        empScheds.length,
        countA,
        countB,
        countC,
        verOt + penOt,
        verOt,
        penOt,
      ].join(',')
    })

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Laporan-Operasional-SHIFTWISE-${todayStr}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const gapWarning = getShiftGapWarning(
    schedForm.employee_id,
    schedForm.work_date,
    schedForm.shift_code,
    schedules,
    editingSched?.id
  )

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-24 md:pb-10">
      <TopNav
        roleLabel="Panel Admin / HRD"
        userName={currentProfile?.full_name || 'Admin HRD'}
        userSubLabel={currentProfile?.position || 'HR Manager'}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as typeof activeTab)}
        onRefresh={fetchAllData}
        loading={loading}
        tabs={[
          { id: 'overview', label: 'Ringkasan', shortLabel: 'Beranda', icon: LayoutDashboard },
          { id: 'employees', label: 'Karyawan', shortLabel: 'Akun', icon: Users },
          { id: 'schedules', label: 'Jadwal & Rotasi', shortLabel: 'Jadwal', icon: CalendarClock },
          { id: 'overtimes', label: 'Lembur', shortLabel: 'Lembur', icon: Clock },
          { id: 'reports', label: 'Laporan', shortLabel: 'Laporan', icon: FileSpreadsheet },
        ]}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Toast Notifikasi */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-semibold shadow-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ==================== TAB 1: RINGKASAN ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* HERO BANNER (Seragam dengan Portal Karyawan) */}
            <section className="relative overflow-hidden rounded-3xl bg-[#0B2926] text-white shadow-sm">
              <div className="pointer-events-none absolute -top-32 -right-24 h-[24rem] w-[24rem] rounded-full bg-teal-500/20 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-40 -left-24 h-[22rem] w-[22rem] rounded-full bg-emerald-400/10 blur-3xl" />
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.05]"
                style={{
                  backgroundImage:
                    'linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)',
                  backgroundSize: '44px 44px',
                }}
              />

              <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8">
                {/* Kiri: Judul & Aksi Cepat */}
                <div className="lg:col-span-7 flex flex-col justify-between gap-8">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 ring-1 ring-white/10 text-xs font-semibold text-white/80">
                      <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
                      Pusat Kendali SDM &amp; Operasional Shift
                    </span>
                    <h1 className="mt-5 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                      Ringkasan Operasional <span className="text-teal-300">HRD</span>
                    </h1>
                    <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/60">
                      Pantau distribusi tenaga kerja lintas departemen, audit riwayat rotasi shift, dan verifikasi catatan lembur.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => setActiveTab('schedules')}
                      className="group h-11 px-5 rounded-full bg-white hover:bg-teal-50 text-[#0B2926] text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                    >
                      <span>Kelola Jadwal Shift</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                    <button
                      onClick={() => setActiveTab('overtimes')}
                      className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/15 ring-1 ring-white/15 text-white text-sm font-semibold transition cursor-pointer"
                    >
                      Verifikasi Lembur ({pendingOvertimes.length})
                    </button>
                  </div>
                </div>

                {/* Kanan: Komposisi Shift Hari Ini */}
                <div className="lg:col-span-5 rounded-2xl bg-white/[0.07] ring-1 ring-white/10 backdrop-blur p-5 sm:p-6 flex flex-col justify-between min-h-[220px]">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[13px] font-medium text-white/60">Komposisi Shift Hari Ini</span>
                    <span className="shrink-0 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-teal-300">
                      {formatDateID(todayStr, 'short')}
                    </span>
                  </div>

                  <div className="my-5">
                    <p className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                      {todaySchedules.length} Jadwal Aktif
                    </p>
                    <p className="mt-2 text-[14px] text-teal-300 font-semibold">
                      Mencakup {activeDeptCount} departemen operasional
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/10 grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-white/70">
                        <span className="h-2 w-2 rounded-full bg-sky-400" />
                        Shift A
                      </span>
                      <span className="font-bold text-white">{shiftACount}</span>
                    </div>
                    <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-white/70">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                        Shift B
                      </span>
                      <span className="font-bold text-white">{shiftBCount}</span>
                    </div>
                    <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-white/70">
                        <span className="h-2 w-2 rounded-full bg-indigo-400" />
                        Shift C
                      </span>
                      <span className="font-bold text-white">{shiftCCount}</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 4 KPI CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Karyawan Operasional</span>
                  <span className="h-11 w-11 rounded-2xl bg-teal-50 text-teal-600 grid place-items-center">
                    <Users className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">
                    {operationalEmployees.length}
                  </span>
                  <span className="text-base font-semibold text-zinc-400">Orang</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all"
                      style={{
                        width: `${
                          profiles.length > 0
                            ? Math.round((operationalEmployees.length / profiles.length) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">Dari total {profiles.length} akun terdaftar</p>
                </div>
              </div>

              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Jadwal Shift Hari Ini</span>
                  <span className="h-11 w-11 rounded-2xl bg-sky-50 text-sky-600 grid place-items-center">
                    <CalendarClock className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">
                    {todaySchedules.length}
                  </span>
                  <span className="text-base font-semibold text-zinc-400">Shift</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-500 rounded-full transition-all"
                      style={{
                        width: `${
                          operationalEmployees.length > 0
                            ? Math.min(
                                Math.round(
                                  (todaySchedules.length / operationalEmployees.length) * 100
                                ),
                                100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">{formatDateID(todayStr, 'short')}</p>
                </div>
              </div>

              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Total Akumulasi Lembur</span>
                  <span className="h-11 w-11 rounded-2xl bg-amber-50 text-amber-600 grid place-items-center">
                    <Clock className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">
                    {totalOtHours}
                  </span>
                  <span className="text-base font-semibold text-zinc-400">Jam</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all"
                      style={{ width: `${verifiedRatio}%` }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">{verifiedRatio}% telah diverifikasi HRD</p>
                </div>
              </div>

              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Menunggu Verifikasi</span>
                  <span className="h-11 w-11 rounded-2xl bg-rose-50 text-rose-600 grid place-items-center">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">
                    {pendingOvertimes.length}
                  </span>
                  <span className="text-base font-semibold text-zinc-400">Catatan</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full transition-all"
                      style={{
                        width: `${
                          operationalOvertimes.length > 0
                            ? Math.round(
                                (pendingOvertimes.length / operationalOvertimes.length) * 100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">Catatan lembur baru dari Kabag</p>
                </div>
              </div>
            </div>

            {/* SPLIT PANEL: MONITORING LEMBUR & KALENDER OPERASIONAL */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Monitoring Distribusi Jam Lembur */}
              <div className={`lg:col-span-7 ${CARD} p-6 sm:p-7 space-y-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                      <BarChart3 className="h-5 w-5 text-teal-600" />
                      Monitoring Distribusi Jam Lembur
                    </h3>
                    <p className="text-[13px] text-zinc-400 mt-0.5">
                      Perbandingan akumulasi lembur karyawan (Rata-rata: {avgEmpOt} jam)
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-medium text-zinc-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#18181B]" />
                      Terverifikasi
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      Menunggu HRD
                    </span>
                  </div>
                </div>

                {employeeOtStats.length === 0 ? (
                  <EmptyState
                    icon={Inbox}
                    title="Belum ada data karyawan operasional"
                    description="Tambahkan akun dengan peran Karyawan untuk memantau distribusi jam lembur."
                  />
                ) : (
                  <div className="space-y-4 pt-1">
                    {employeeOtStats.map((emp) => {
                      const verPct = Math.round((emp.verifiedHours / maxEmpOt) * 100)
                      const penPct = Math.round((emp.pendingHours / maxEmpOt) * 100)
                      return (
                        <div key={emp.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <div className="min-w-0">
                              <p className="font-bold text-zinc-800 truncate capitalize">
                                {emp.full_name}
                              </p>
                              <p className="text-xs text-zinc-400">
                                {emp.employee_code} • {emp.department}
                              </p>
                            </div>
                            <span className="shrink-0 font-bold text-zinc-800">
                              {emp.totalHours} jam
                            </span>
                          </div>
                          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
                            <div
                              className="h-full bg-[#18181B] transition-all"
                              style={{ width: `${verPct}%` }}
                            />
                            <div
                              className="h-full bg-amber-400 transition-all"
                              style={{ width: `${penPct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Kalender Operasional Shift */}
              <div className={`lg:col-span-5 ${CARD} p-6 sm:p-7 space-y-5`}>
                <div>
                  <h3 className="text-lg font-bold text-zinc-900">Kalender Operasional Shift</h3>
                  <p className="text-[13px] text-zinc-400 mt-0.5">
                    Klik tanggal untuk mengecek jumlah personel bertugas
                  </p>
                </div>

                <ShiftCalendar
                  selectedDate={selectedCalDate}
                  onSelectDate={setSelectedCalDate}
                  events={schedules
                    .filter((s) => operationalIds.has(s.employee_id))
                    .map((s) => ({ date: s.work_date, shift_code: s.shift_code }))}
                />

                <div className="p-4 rounded-2xl bg-[#F4F7F5] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-zinc-500">
                        Tanggal Terpilih: {formatDateID(selectedCalDate, 'short')}
                      </p>
                      <p className="text-sm font-bold text-zinc-900 mt-0.5">
                        {selectedDaySchedules.length} Personel Bertugas
                      </p>
                    </div>
                    <button
                      onClick={() => openCreateSchedModal(selectedCalDate)}
                      className="px-3 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Tambah
                    </button>
                  </div>

                  {selectedDaySchedules.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                      {selectedDaySchedules.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between text-xs bg-white px-3 py-2 rounded-xl"
                        >
                          <span className="font-semibold text-zinc-800 capitalize">
                            {s.profiles?.full_name || 'Karyawan'}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full border font-semibold ${
                              SHIFT_INFO[s.shift_code].badge
                            }`}
                          >
                            Shift {s.shift_code}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: MANAJEMEN KARYAWAN & AKUN ==================== */}
        {activeTab === 'employees' && (
          <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Manajemen Akun &amp; SDM</h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Kelola akun Admin/HRD, Kepala Bagian, dan Karyawan operasional
                </p>
              </div>

              <button
                onClick={openCreateUserModal}
                className="h-10 px-4 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <UserPlus className="h-4 w-4 text-teal-300" />
                <span>Tambah Akun Baru</span>
              </button>
            </div>

            {/* Search & Role Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder="Cari nama, NIK, atau divisi..."
                  className="w-full pl-9 pr-4 py-2 rounded-full bg-[#F4F7F5] border border-slate-200/80 text-xs text-zinc-800 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 bg-[#F4F7F5] p-1 rounded-full">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'karyawan', label: 'Karyawan' },
                    { id: 'kepala_bagian', label: 'Kabag' },
                    { id: 'admin_hrd', label: 'Admin/HRD' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setEmpRoleFilter(item.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      empRoleFilter === item.id
                        ? 'bg-[#18181B] text-white shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredProfiles.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Tidak ada akun yang cocok"
                description="Coba ubah kata kunci pencarian atau filter peran."
              />
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[720px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                      <th className="pb-3 font-semibold">NIK &amp; Nama</th>
                      <th className="pb-3 font-semibold">Username / Email</th>
                      <th className="pb-3 font-semibold">Departemen &amp; Jabatan</th>
                      <th className="pb-3 font-semibold">Peran Sistem</th>
                      <th className="pb-3 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProfiles.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F4F7F5]/60 transition">
                        <td className="py-3.5 pr-4">
                          <p className="font-bold text-zinc-800 capitalize">{p.full_name}</p>
                          <p className="text-xs text-zinc-400">{p.employee_code}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-zinc-700">@{p.username || '-'}</p>
                          <p className="text-xs text-zinc-400">{p.email}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-zinc-700">{p.department}</p>
                          <p className="text-xs text-zinc-400">{p.position}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`px-2.5 py-1 rounded-full border text-xs font-semibold ${
                              ROLE_META[p.role]?.badge || 'bg-slate-100 text-zinc-700'
                            }`}
                          >
                            {ROLE_META[p.role]?.label || p.role}
                          </span>
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openEditUserModal(p)}
                              title="Edit Akun"
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-zinc-700 transition cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {p.id !== currentProfile?.id && (
                              <button
                                onClick={() => handleDeleteUser(p)}
                                title="Hapus Akun"
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: JADWAL & ROTASI SHIFT ==================== */}
        {activeTab === 'schedules' && (
          <div className="space-y-6">
            {/* Daftar Jadwal Shift */}
            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-zinc-900">Pengelolaan Jadwal Shift</h2>
                  <p className="text-[13px] text-zinc-400 mt-0.5">
                    Atur penugasan Shift A, B, dan C bagi karyawan operasional
                  </p>
                </div>

                <button
                  onClick={() => openCreateSchedModal()}
                  className="h-10 px-4 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-teal-300" />
                  <span>Tetapkan Jadwal Shift</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={schedSearch}
                    onChange={(e) => setSchedSearch(e.target.value)}
                    placeholder="Cari nama karyawan atau NIK..."
                    className="w-full pl-9 pr-4 py-2 rounded-full bg-[#F4F7F5] border border-slate-200/80 text-xs text-zinc-800 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div className="inline-flex items-center gap-1 bg-[#F4F7F5] p-1 rounded-full">
                  {(['ALL', 'A', 'B', 'C'] as const).map((code) => (
                    <button
                      key={code}
                      onClick={() => setSchedShiftFilter(code)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        schedShiftFilter === code
                          ? 'bg-[#18181B] text-white shadow-sm'
                          : 'text-zinc-500 hover:text-zinc-900'
                      }`}
                    >
                      {code === 'ALL' ? 'Semua' : `Shift ${code}`}
                    </button>
                  ))}
                </div>
              </div>

              {filteredSchedules.length === 0 ? (
                <EmptyState
                  icon={CalendarX2}
                  title="Belum ada jadwal shift pada filter ini"
                  description="Klik tombol Tetapkan Jadwal Shift untuk menambahkan jadwal baru."
                />
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full min-w-[680px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                        <th className="pb-3 font-semibold">Tanggal Kerja</th>
                        <th className="pb-3 font-semibold">Karyawan</th>
                        <th className="pb-3 font-semibold">Departemen</th>
                        <th className="pb-3 font-semibold">Pembagian Shift</th>
                        <th className="pb-3 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSchedules.map((s) => (
                        <tr key={s.id} className="hover:bg-[#F4F7F5]/60 transition">
                          <td className="py-3.5 pr-4 font-semibold text-zinc-800">
                            {formatDateID(s.work_date, 'short')}
                          </td>
                          <td className="py-3.5 pr-4">
                            <p className="font-bold text-zinc-800 capitalize">
                              {s.profiles?.full_name || '-'}
                            </p>
                            <p className="text-xs text-zinc-400">{s.profiles?.employee_code}</p>
                          </td>
                          <td className="py-3.5 pr-4 text-zinc-600">{s.profiles?.department}</td>
                          <td className="py-3.5 pr-4 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full border text-xs font-semibold ${
                                SHIFT_INFO[s.shift_code].badge
                              }`}
                            >
                              {SHIFT_INFO[s.shift_code].label} ({SHIFT_INFO[s.shift_code].time})
                            </span>
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => openEditSchedModal(s)}
                                title="Rotasi / Ubah Shift"
                                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-zinc-700 transition cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSchedule(s)}
                                title="Hapus Jadwal"
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Audit Riwayat Rotasi Shift */}
            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div>
                <h3 className="text-lg font-bold text-zinc-900">Audit Riwayat Rotasi &amp; Perubahan</h3>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Log perubahan jadwal shift yang dilakukan oleh Admin/HRD maupun Kepala Bagian
                </p>
              </div>

              {rotations.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="Belum ada log rotasi shift"
                  description="Setiap penetapan atau perubahan shift akan tercatat otomatis di sini."
                />
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full min-w-[680px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                        <th className="pb-3 font-semibold">Tanggal Kerja</th>
                        <th className="pb-3 font-semibold">Karyawan</th>
                        <th className="pb-3 font-semibold">Perubahan Shift</th>
                        <th className="pb-3 font-semibold">Keterangan</th>
                        <th className="pb-3 font-semibold">Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rotations.map((rot) => (
                        <tr key={rot.id} className="hover:bg-[#F4F7F5]/60 transition">
                          <td className="py-3.5 pr-4 font-semibold text-zinc-800">
                            {formatDateID(rot.work_date, 'short')}
                          </td>
                          <td className="py-3.5 pr-4">
                            <p className="font-bold text-zinc-800 capitalize">
                              {rot.employee?.full_name || '-'}
                            </p>
                            <p className="text-xs text-zinc-400">{rot.employee?.employee_code}</p>
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap">
                            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-zinc-600 text-xs font-semibold">
                              {rot.previous_shift ? `Shift ${rot.previous_shift}` : 'Baru'}
                            </span>
                            <span className="mx-2 text-zinc-400">→</span>
                            <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold">
                              Shift {rot.new_shift}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 text-zinc-600 max-w-xs">
                            {rot.reason || (
                              <span className="text-zinc-400 italic">Penjadwalan operasional</span>
                            )}
                          </td>
                          <td className="py-3.5 text-zinc-500">{rot.changer?.full_name || 'Sistem'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: VERIFIKASI LEMBUR ==================== */}
        {activeTab === 'overtimes' && (
          <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Verifikasi Catatan Lembur</h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Tinjau dan sahkan pengajuan jam lembur karyawan operasional
                </p>
              </div>

              <div className="inline-flex items-center gap-1 bg-[#F4F7F5] p-1 rounded-full">
                {(
                  [
                    { id: 'ALL', label: `Semua (${operationalOvertimes.length})` },
                    { id: 'tercatat', label: `Menunggu (${pendingOvertimes.length})` },
                    { id: 'terverifikasi', label: 'Terverifikasi' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setOtStatusFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      otStatusFilter === tab.id
                        ? 'bg-[#18181B] text-white shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredOvertimes.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Tidak ada catatan lembur pada kategori ini"
                description="Catatan lembur baru dari Kepala Bagian akan muncul di sini."
              />
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[720px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                      <th className="pb-3 font-semibold">Tanggal</th>
                      <th className="pb-3 font-semibold">Karyawan</th>
                      <th className="pb-3 font-semibold">Durasi</th>
                      <th className="pb-3 font-semibold">Keterangan Tugas</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOvertimes.map((ot) => (
                      <tr key={ot.id} className="hover:bg-[#F4F7F5]/60 transition">
                        <td className="py-3.5 pr-4 font-semibold text-zinc-800 whitespace-nowrap">
                          {formatDateID(ot.overtime_date, 'short')}
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-bold text-zinc-800 capitalize">
                            {ot.profiles?.full_name || '-'}
                          </p>
                          <p className="text-xs text-zinc-400">
                            {ot.profiles?.employee_code} • {ot.profiles?.department}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 font-bold text-zinc-800 whitespace-nowrap">
                          {ot.duration_hours} Jam
                        </td>
                        <td className="py-3.5 pr-4 text-zinc-600 max-w-xs">{ot.reason}</td>
                        <td className="py-3.5 pr-4 whitespace-nowrap">
                          {ot.status === 'terverifikasi' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Terverifikasi
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">
                              <Hourglass className="h-3.5 w-3.5" /> Menunggu HRD
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {ot.status === 'tercatat' && (
                              <button
                                onClick={() => handleVerifyOvertime(ot.id)}
                                className="px-3 py-1.5 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Verifikasi
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteOvertime(ot)}
                              title="Hapus Catatan Lembur"
                              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 5: LAPORAN OPERASIONAL ==================== */}
        {activeTab === 'reports' && (
          <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Rekapitulasi Laporan Operasional</h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Ringkasan kehadiran shift dan jam lembur khusus karyawan operasional
                </p>
              </div>

              <button
                onClick={handleExportCSV}
                className="h-10 px-4 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <Download className="h-4 w-4 text-teal-300" />
                <span>Unduh Laporan CSV</span>
              </button>
            </div>

            {operationalEmployees.length === 0 ? (
              <EmptyState
                icon={FileSpreadsheet}
                title="Belum ada data laporan karyawan"
                description="Data rekapitulasi akan tampil setelah akun karyawan operasional tersedia."
              />
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[740px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                      <th className="pb-3 font-semibold">Karyawan</th>
                      <th className="pb-3 font-semibold">Departemen</th>
                      <th className="pb-3 font-semibold text-center">Shift A</th>
                      <th className="pb-3 font-semibold text-center">Shift B</th>
                      <th className="pb-3 font-semibold text-center">Shift C</th>
                      <th className="pb-3 font-semibold text-right">Total Jadwal</th>
                      <th className="pb-3 font-semibold text-right">Lembur Sah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {operationalEmployees.map((emp) => {
                      const empScheds = schedules.filter((s) => s.employee_id === emp.id)
                      const cA = empScheds.filter((s) => s.shift_code === 'A').length
                      const cB = empScheds.filter((s) => s.shift_code === 'B').length
                      const cC = empScheds.filter((s) => s.shift_code === 'C').length
                      const verOt = operationalOvertimes
                        .filter((o) => o.employee_id === emp.id && o.status === 'terverifikasi')
                        .reduce((s, o) => s + Number(o.duration_hours), 0)

                      return (
                        <tr key={emp.id} className="hover:bg-[#F4F7F5]/60 transition">
                          <td className="py-3.5 pr-4">
                            <p className="font-bold text-zinc-800 capitalize">{emp.full_name}</p>
                            <p className="text-xs text-zinc-400">{emp.employee_code}</p>
                          </td>
                          <td className="py-3.5 pr-4 text-zinc-600">{emp.department}</td>
                          <td className="py-3.5 text-center font-semibold text-sky-700">{cA}</td>
                          <td className="py-3.5 text-center font-semibold text-amber-700">{cB}</td>
                          <td className="py-3.5 text-center font-semibold text-indigo-700">{cC}</td>
                          <td className="py-3.5 text-right font-bold text-zinc-800">
                            {empScheds.length} Hari
                          </td>
                          <td className="py-3.5 text-right font-bold text-teal-700">{verOt} Jam</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ==================== MODAL TAMBAH / EDIT AKUN ==================== */}
      {userModalOpen && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-900">
                {editingUser ? 'Perbarui Akun Pengguna' : 'Tambah Akun Pengguna Baru'}
              </h3>
              <button
                onClick={() => setUserModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-zinc-400 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">NIK / Kode Karyawan</label>
                  <input
                    type="text"
                    required
                    value={userForm.employee_code}
                    onChange={(e) => setUserForm({ ...userForm, employee_code: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Username Login</label>
                  <input
                    type="text"
                    required
                    value={userForm.username}
                    onChange={(e) =>
                      setUserForm({ ...userForm, username: e.target.value.toLowerCase() })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Alamat Email</label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingUser)}
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 disabled:opacity-60 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Peran Sistem</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value as RoleType })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="karyawan">Karyawan</option>
                    <option value="kepala_bagian">Kepala Bagian</option>
                    <option value="admin_hrd">Admin / HRD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Departemen</label>
                  <input
                    type="text"
                    required
                    value={userForm.department}
                    onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Jabatan</label>
                  <input
                    type="text"
                    required
                    value={userForm.position}
                    onChange={(e) => setUserForm({ ...userForm, position: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              {!editingUser && (
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Kata Sandi Awal</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    placeholder="Minimal 6 karakter"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-zinc-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 disabled:opacity-60 text-white font-semibold cursor-pointer"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL TETAPKAN / ROTASI JADWAL ==================== */}
      {schedModalOpen && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-900">
                {editingSched ? 'Rotasi / Ubah Jadwal Shift' : 'Tetapkan Jadwal Shift Baru'}
              </h3>
              <button
                onClick={() => setSchedModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-zinc-400 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Karyawan Operasional</label>
                <select
                  required
                  value={schedForm.employee_id}
                  onChange={(e) => setSchedForm({ ...schedForm, employee_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                >
                  <option value="" disabled>
                    Pilih Karyawan
                  </option>
                  {operationalEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_code} • {emp.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Tanggal Kerja</label>
                  <input
                    type="date"
                    required
                    value={schedForm.work_date}
                    onChange={(e) => setSchedForm({ ...schedForm, work_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Pilih Shift</label>
                  <select
                    value={schedForm.shift_code}
                    onChange={(e) =>
                      setSchedForm({ ...schedForm, shift_code: e.target.value as ShiftCode })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="A">Shift A (07:00 - 15:00)</option>
                    <option value="B">Shift B (15:00 - 23:00)</option>
                    <option value="C">Shift C (23:00 - 07:00)</option>
                  </select>
                </div>
              </div>

              {gapWarning && (
                <div
                  className={`p-3 rounded-2xl border flex items-start gap-2.5 ${
                    gapWarning.level === 'high'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{gapWarning.message}</p>
                </div>
              )}

              <div>
                <label className="block font-semibold text-zinc-700 mb-1">
                  Alasan Penjadwalan / Rotasi (Opsional)
                </label>
                <input
                  type="text"
                  value={schedForm.reason}
                  onChange={(e) => setSchedForm({ ...schedForm, reason: e.target.value })}
                  placeholder="Contoh: Penyesuaian kuota produksi mingguan"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7F5] border border-slate-200 text-zinc-900 focus:bg-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSchedModalOpen(false)}
                  className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-zinc-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 disabled:opacity-60 text-white font-semibold cursor-pointer"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}