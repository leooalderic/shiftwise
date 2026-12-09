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
  Download,
  Search,
  X,
  BarChart3,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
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

function shiftDate(dateStr: string, days: number): string {
  if (!dateStr) return ''
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().split('T')[0]
}

function evaluateTransitionGap(prevShift: ShiftCode, nextShift: ShiftCode): number | null {
  if (prevShift === 'C' && nextShift === 'A') return 0
  if (prevShift === 'C' && nextShift === 'B') return 8
  if (prevShift === 'B' && nextShift === 'A') return 8
  return null
}

function checkShiftGapWarning(
  employeeId: string,
  workDate: string,
  shiftCode: ShiftCode,
  allSchedules: ShiftSchedule[]
): ShiftGapWarning | null {
  if (!employeeId || !workDate) return null

  const prevDate = shiftDate(workDate, -1)
  const nextDate = shiftDate(workDate, 1)

  const prevSched = allSchedules.find((s) => s.employee_id === employeeId && s.work_date === prevDate)
  if (prevSched) {
    const gap = evaluateTransitionGap(prevSched.shift_code, shiftCode)
    if (gap === 0) {
      return {
        level: 'high',
        gapHours: 0,
        message: `Jeda antarsift 0 jam: Karyawan dijadwalkan Shift C (23:00–07:00) pada ${prevDate} dan langsung masuk Shift A (07:00–15:00) pada ${workDate}.`,
      }
    }
    if (gap === 8) {
      return {
        level: 'medium',
        gapHours: 8,
        message: `Jeda antarsift 8 jam: Karyawan menjalani ${SHIFT_INFO[prevSched.shift_code].label} pada ${prevDate} dan dijadwalkan kembali pada ${SHIFT_INFO[shiftCode].label} tanggal ${workDate}.`,
      }
    }
  }

  const nextSched = allSchedules.find((s) => s.employee_id === employeeId && s.work_date === nextDate)
  if (nextSched) {
    const gap = evaluateTransitionGap(shiftCode, nextSched.shift_code)
    if (gap === 0) {
      return {
        level: 'high',
        gapHours: 0,
        message: `Jeda antarsift 0 jam dengan jadwal besok: Setelah Shift C (23:00–07:00) pada ${workDate}, karyawan sudah terdaftar di Shift A (07:00–15:00) pada ${nextDate}.`,
      }
    }
    if (gap === 8) {
      return {
        level: 'medium',
        gapHours: 8,
        message: `Jeda antarsift 8 jam dengan jadwal besok: Setelah ${SHIFT_INFO[shiftCode].label} pada ${workDate}, karyawan sudah terdaftar di ${SHIFT_INFO[nextSched.shift_code].label} pada ${nextDate}.`,
      }
    }
  }

  return null
}

export default function AdminDashboardPage() {
  const supabase = createClient()

  const [activeTab, setActiveTab] = useState<'overview' | 'employees' | 'schedules' | 'overtimes' | 'reports'>('overview')
  const [currentUser, setCurrentUser] = useState<Profile | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [schedules, setSchedules] = useState<ShiftSchedule[]>([])
  const [rotations, setRotations] = useState<RotationHistory[]>([])
  const [overtimes, setOvertimes] = useState<OvertimeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [searchEmp, setSearchEmp] = useState('')
  const [filterOtDept, setFilterOtDept] = useState('ALL')
  const [showEmpModal, setShowEmpModal] = useState(false)
  const [editingEmp, setEditingEmp] = useState<Profile | null>(null)
  const [empForm, setEmpForm] = useState({
    employee_code: '',
    username: '',
    full_name: '',
    email: '',
    password: '',
    department: 'Produksi',
    position: '',
    role: 'karyawan' as RoleType,
  })
  const [submittingEmp, setSubmittingEmp] = useState(false)

  const [todayStr, setTodayStr] = useState('')
  const [selectedCalDate, setSelectedCalDate] = useState('')

  const [shiftForm, setShiftForm] = useState({
    employee_id: '',
    work_date: '',
    shift_code: 'A' as ShiftCode,
    reason: '',
  })
  const [submittingShift, setSubmittingShift] = useState(false)

  const [otForm, setOtForm] = useState({
    employee_id: '',
    overtime_date: '',
    duration_hours: '2',
    reason: '',
  })
  const [submittingOt, setSubmittingOt] = useState(false)

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text })
    setTimeout(() => setFeedback(null), 4000)
  }

  const fetchAllData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const { data: me } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (me) setCurrentUser(me)
    }

    const [profRes, schedRes, rotRes, otRes] = await Promise.all([
      supabase.from('profiles').select('*').order('employee_code', { ascending: true }),
      supabase
        .from('shift_schedules')
        .select('*, profiles:employee_id(full_name, employee_code, department)')
        .order('work_date', { ascending: false })
        .limit(100),
      supabase
        .from('rotation_histories')
        .select('*, employee:employee_id(full_name, employee_code), changer:changed_by(full_name)')
        .order('changed_at', { ascending: false })
        .limit(30),
      supabase
        .from('overtime_records')
        .select('*, profiles:employee_id(full_name, employee_code, department)')
        .order('overtime_date', { ascending: false })
        .limit(100),
    ])

    if (profRes.data) {
      setProfiles(profRes.data)
      const staffList = profRes.data.filter((p: Profile) => p.role === 'karyawan')
      const defaultEmpId = staffList[0]?.id || ''
      if (defaultEmpId) {
        setShiftForm((prev) => ({ ...prev, employee_id: prev.employee_id || defaultEmpId }))
        setOtForm((prev) => ({ ...prev, employee_id: prev.employee_id || defaultEmpId }))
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
    setShiftForm((prev) => ({ ...prev, work_date: prev.work_date || today }))
    setOtForm((prev) => ({ ...prev, overtime_date: prev.overtime_date || today }))
    fetchAllData()
  }, [fetchAllData])

  const employeeUsers = profiles.filter((p) => p.role === 'karyawan')

  function openCreateEmp() {
    setEditingEmp(null)
    const maxNum = profiles.reduce((max, p) => {
      const match = p.employee_code.match(/\d+/)
      const num = match ? parseInt(match[0], 10) : 100
      return num > max ? num : max
    }, 100)

    setEmpForm({
      employee_code: `EMP-${String(maxNum + 1).padStart(3, '0')}`,
      username: '',
      full_name: '',
      email: '',
      password: '',
      department: 'Produksi',
      position: '',
      role: 'karyawan',
    })
    setShowEmpModal(true)
  }

  function openEditEmp(emp: Profile) {
    setEditingEmp(emp)
    setEmpForm({
      employee_code: emp.employee_code,
      username: emp.username,
      full_name: emp.full_name,
      email: emp.email,
      password: '',
      department: emp.department,
      position: emp.position,
      role: emp.role,
    })
    setShowEmpModal(true)
  }

  async function handleSaveEmployee(e: React.FormEvent) {
    e.preventDefault()
    setSubmittingEmp(true)

    if (editingEmp) {
      const { error } = await supabase
        .from('profiles')
        .update({
          employee_code: empForm.employee_code.trim().toUpperCase(),
          username: empForm.username.trim().toLowerCase(),
          full_name: empForm.full_name.trim(),
          department: empForm.department.trim(),
          position: empForm.position.trim(),
          role: empForm.role,
        })
        .eq('id', editingEmp.id)

      setSubmittingEmp(false)
      if (error) {
        showToast('error', `Gagal memperbarui: ${error.message}`)
        return
      }
      showToast('success', 'Data karyawan berhasil diperbarui.')
      setShowEmpModal(false)
      fetchAllData()
    } else {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(empForm),
      })
      const data = await res.json()
      setSubmittingEmp(false)

      if (!res.ok) {
        showToast('error', data.error || 'Gagal menambah karyawan.')
        return
      }
      showToast('success', `Akun karyawan ${empForm.full_name} berhasil dibuat.`)
      setShowEmpModal(false)
      fetchAllData()
    }
  }

  async function handleDeleteEmployee(emp: Profile) {
    if (!confirm(`Hapus permanen akun ${emp.full_name} (${emp.employee_code})?`)) return
    const res = await fetch('/api/admin/employees', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: emp.id }),
    })
    const data = await res.json()
    if (!res.ok) {
      showToast('error', data.error || 'Gagal menghapus karyawan.')
      return
    }
    showToast('success', 'Karyawan berhasil dihapus.')
    fetchAllData()
  }

  const existingScheduleForForm = schedules.find(
    (s) => s.employee_id === shiftForm.employee_id && s.work_date === shiftForm.work_date
  )
  const isRotatingExisting =
    Boolean(existingScheduleForForm) && existingScheduleForForm?.shift_code !== shiftForm.shift_code

  const shiftGapWarning = checkShiftGapWarning(
    shiftForm.employee_id,
    shiftForm.work_date,
    shiftForm.shift_code,
    schedules
  )

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault()
    if (!shiftForm.employee_id || !shiftForm.work_date) return

    if (isRotatingExisting && !shiftForm.reason.trim()) {
      showToast('error', 'Harap isi alasan perubahan karena karyawan sudah memiliki jadwal pada tanggal tersebut.')
      return
    }

    setSubmittingShift(true)

    const { error } = await supabase.from('shift_schedules').upsert(
      {
        employee_id: shiftForm.employee_id,
        work_date: shiftForm.work_date,
        shift_code: shiftForm.shift_code,
        last_change_reason: shiftForm.reason.trim() || null,
        created_by: currentUser?.id || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'employee_id,work_date' }
    )

    setSubmittingShift(false)
    if (error) {
      showToast('error', `Gagal menyimpan jadwal: ${error.message}`)
      return
    }
    setShiftForm((prev) => ({ ...prev, reason: '' }))
    showToast('success', 'Jadwal shift disimpan & tercatat di riwayat rotasi.')
    fetchAllData()
  }

  async function handleDeleteSchedule(id: string) {
    const { error } = await supabase.from('shift_schedules').delete().eq('id', id)
    if (error) {
      showToast('error', error.message)
      return
    }
    showToast('success', 'Jadwal shift dihapus.')
    fetchAllData()
  }

  async function handleAddOvertime(e: React.FormEvent) {
    e.preventDefault()
    if (!otForm.employee_id || !otForm.reason.trim()) return
    setSubmittingOt(true)

    const { error } = await supabase.from('overtime_records').insert({
      employee_id: otForm.employee_id,
      overtime_date: otForm.overtime_date,
      duration_hours: parseFloat(otForm.duration_hours),
      reason: otForm.reason.trim(),
      status: 'terverifikasi',
      recorded_by: currentUser?.id || null,
      verified_by: currentUser?.id || null,
    })

    setSubmittingOt(false)
    if (error) {
      showToast('error', error.message)
      return
    }
    setOtForm((prev) => ({ ...prev, reason: '', duration_hours: '2' }))
    showToast('success', 'Catatan lembur berhasil ditambahkan.')
    fetchAllData()
  }

  async function handleVerifyOvertime(id: string) {
    const { error } = await supabase
      .from('overtime_records')
      .update({ status: 'terverifikasi', verified_by: currentUser?.id || null })
      .eq('id', id)

    if (error) {
      showToast('error', error.message)
      return
    }
    showToast('success', 'Data lembur telah diverifikasi.')
    fetchAllData()
  }

  async function handleDeleteOvertime(id: string) {
    if (!confirm('Hapus catatan lembur ini secara permanen?')) return
    const { error } = await supabase.from('overtime_records').delete().eq('id', id)
    if (error) {
      showToast('error', `Gagal menghapus lembur: ${error.message}`)
      return
    }
    showToast('success', 'Catatan lembur berhasil dihapus.')
    fetchAllData()
  }

  function exportReportCSV() {
    const headers = ['NIK', 'Nama Karyawan', 'Departemen', 'Total Shift Tercatat', 'Total Jam Lembur', 'Lembur Terverifikasi (Jam)']
    const rows = employeeUsers.map((emp) => {
      const empShifts = schedules.filter((s) => s.employee_id === emp.id).length
      const empOts = overtimes.filter((o) => o.employee_id === emp.id)
      const totalHours = empOts.reduce((sum, o) => sum + Number(o.duration_hours), 0)
      const verifiedHours = empOts
        .filter((o) => o.status === 'terverifikasi')
        .reduce((sum, o) => sum + Number(o.duration_hours), 0)
      return [emp.employee_code, `"${emp.full_name}"`, emp.department, empShifts, totalHours, verifiedHours].join(',')
    })

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `Laporan_SHIFTWISE_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const filteredProfiles = profiles.filter(
    (p) =>
      p.full_name.toLowerCase().includes(searchEmp.toLowerCase()) ||
      p.employee_code.toLowerCase().includes(searchEmp.toLowerCase()) ||
      p.department.toLowerCase().includes(searchEmp.toLowerCase())
  )

  const todayShifts = schedules.filter((s) => s.work_date === todayStr)
  const selectedCalSchedules = schedules.filter((s) => s.work_date === selectedCalDate)
  const totalOvertimeHours = overtimes.reduce((acc, o) => acc + Number(o.duration_hours), 0)
  const verifiedOvertimeHours = overtimes
    .filter((o) => o.status === 'terverifikasi')
    .reduce((acc, o) => acc + Number(o.duration_hours), 0)
  const pendingOvertimes = overtimes.filter((o) => o.status === 'tercatat').length
  const otVerificationPct =
    totalOvertimeHours > 0 ? Math.round((verifiedOvertimeHours / totalOvertimeHours) * 100) : 0

  const departments = Array.from(new Set(employeeUsers.map((p) => p.department).filter(Boolean)))
  const overtimeDistribution = employeeUsers
    .filter((emp) => (filterOtDept === 'ALL' ? true : emp.department === filterOtDept))
    .map((emp) => {
      const empOts = overtimes.filter((o) => o.employee_id === emp.id)
      const verifiedHours = empOts
        .filter((o) => o.status === 'terverifikasi')
        .reduce((sum, o) => sum + Number(o.duration_hours), 0)
      const pendingHours = empOts
        .filter((o) => o.status === 'tercatat')
        .reduce((sum, o) => sum + Number(o.duration_hours), 0)
      return {
        id: emp.id,
        employee_code: emp.employee_code,
        full_name: emp.full_name,
        department: emp.department,
        verifiedHours,
        pendingHours,
        totalHours: verifiedHours + pendingHours,
      }
    })
    .sort((a, b) => b.totalHours - a.totalHours)

  const maxEmployeeOtHours = Math.max(...overtimeDistribution.map((d) => d.totalHours), 1)
  const avgEmployeeOtHours =
    overtimeDistribution.length > 0
      ? (overtimeDistribution.reduce((sum, d) => sum + d.totalHours, 0) / overtimeDistribution.length).toFixed(1)
      : '0'

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-24 md:pb-10">
      <TopNav
        roleLabel="Panel Admin / HRD"
        userName={currentUser?.full_name || 'Admin HRD'}
        userSubLabel={currentUser?.position || 'HR Manager'}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as typeof activeTab)}
        onRefresh={fetchAllData}
        loading={loading}
        tabs={[
          { id: 'overview', label: 'Ringkasan', shortLabel: 'Beranda', icon: LayoutDashboard },
          { id: 'employees', label: 'Karyawan', shortLabel: 'Karyawan', icon: Users },
          { id: 'schedules', label: 'Jadwal & Rotasi', shortLabel: 'Shift', icon: CalendarClock },
          { id: 'overtimes', label: 'Lembur', shortLabel: 'Lembur', icon: Clock, badge: pendingOvertimes },
          { id: 'reports', label: 'Laporan', shortLabel: 'Laporan', icon: FileSpreadsheet },
        ]}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {feedback && (
          <div
            className={`p-4 rounded-2xl text-xs font-medium border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* TAB 1: RINGKASAN UTAMA */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/70 p-6 sm:p-7 flex flex-col justify-between shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F7F5] text-zinc-600 text-[11px] font-semibold">
                    <ShieldCheck className="h-3 w-3 text-[#0D9488]" />
                    Pusat Kendali SDM &amp; Operasional Shift
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 mt-3 tracking-tight">
                    Ringkasan Operasional HRD
                  </h1>
                  <p className="text-xs text-zinc-500 mt-1">
                    Pantau distribusi tenaga kerja lintas departemen, audit riwayat rotasi shift, dan verifikasi catatan lembur.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-5">
                  <button
                    onClick={() => setActiveTab('schedules')}
                    className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Kelola Jadwal Shift</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#2DD4BF]" />
                  </button>
                  <button
                    onClick={() => setActiveTab('overtimes')}
                    className="px-4 py-2 rounded-full bg-[#F4F7F5] hover:bg-slate-200/70 text-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    Verifikasi Lembur ({pendingOvertimes})
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#18181B] text-white rounded-3xl p-6 sm:p-7 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-400">Komposisi Shift Hari Ini</span>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-semibold text-[#2DD4BF]">
                    {todayStr || 'Memuat...'}
                  </span>
                </div>

                <div className="my-4">
                  <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                    {todayShifts.length} Jadwal Aktif
                  </p>
                  <p className="text-xs text-[#2DD4BF] font-semibold mt-1">
                    Mencakup {departments.length} departemen operasional
                  </p>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Shift A: {todayShifts.filter((s) => s.shift_code === 'A').length}</span>
                  <span>Shift B: {todayShifts.filter((s) => s.shift_code === 'B').length}</span>
                  <span>Shift C: {todayShifts.filter((s) => s.shift_code === 'C').length}</span>
                </div>
              </div>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Karyawan Operasional</span>
                  <span className="h-8 w-8 rounded-full bg-teal-50 text-[#0D9488] flex items-center justify-center">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-zinc-900">{employeeUsers.length}</p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#0D9488] rounded-full" style={{ width: '100%' }} />
                  </div>
                  <p className="text-[11px] text-zinc-400">Dari total {profiles.length} akun terdaftar</p>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Jadwal Shift Hari Ini</span>
                  <span className="h-8 w-8 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center">
                    <CalendarClock className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-zinc-900">{todayShifts.length}</p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-500 rounded-full"
                      style={{
                        width: `${
                          employeeUsers.length > 0
                            ? Math.min(Math.round((todayShifts.length / employeeUsers.length) * 100), 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-400">Tanggal {todayStr}</p>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Total Akumulasi Lembur</span>
                  <span className="h-8 w-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-zinc-900">{totalOvertimeHours} Jam</p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-400 rounded-full" style={{ width: `${otVerificationPct}%` }} />
                  </div>
                  <p className="text-[11px] text-zinc-400">{otVerificationPct}% telah diverifikasi HRD</p>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Menunggu Verifikasi</span>
                  <span className="h-8 w-8 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-zinc-900">{pendingOvertimes}</p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full"
                      style={{
                        width: `${overtimes.length > 0 ? Math.round((pendingOvertimes / overtimes.length) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-400">Catatan lembur baru dari Kabag</p>
                </div>
              </div>
            </div>

            {/* Split Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-[#0D9488]" />
                      Monitoring Distribusi Jam Lembur
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Perbandingan akumulasi lembur karyawan (Rata-rata: <strong>{avgEmployeeOtHours} jam</strong>)
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-zinc-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#18181B]" /> Terverifikasi
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Menunggu HRD
                    </span>
                  </div>
                </div>

                {overtimeDistribution.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-6 text-center">
                    Belum ada data jam lembur karyawan untuk dibandingkan.
                  </p>
                ) : (
                  <div className="space-y-3 pt-1">
                    {overtimeDistribution.slice(0, 7).map((item) => {
                      const verifiedPct = (item.verifiedHours / maxEmployeeOtHours) * 100
                      const pendingPct = (item.pendingHours / maxEmployeeOtHours) * 100
                      return (
                        <div key={item.id} className="grid grid-cols-12 items-center gap-3 text-xs">
                          <div className="col-span-5 sm:col-span-4 truncate">
                            <p className="font-semibold text-zinc-800 truncate">{item.full_name}</p>
                            <p className="text-[10px] text-zinc-400">
                              {item.employee_code} • {item.department}
                            </p>
                          </div>
                          <div className="col-span-5 sm:col-span-6">
                            <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden flex">
                              <div
                                style={{ width: `${verifiedPct}%` }}
                                className="bg-[#18181B] h-full transition-all duration-500"
                                title={`Terverifikasi: ${item.verifiedHours} jam`}
                              />
                              <div
                                style={{ width: `${pendingPct}%` }}
                                className="bg-amber-400 h-full transition-all duration-500"
                                title={`Menunggu Verifikasi: ${item.pendingHours} jam`}
                              />
                            </div>
                          </div>
                          <div className="col-span-2 text-right font-bold text-zinc-800">
                            {item.totalHours} jam
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div>
                  <h3 className="text-base font-bold text-zinc-900">Kalender Operasional Shift</h3>
                  <p className="text-xs text-zinc-400">Klik tanggal untuk mengecek jumlah personel bertugas</p>
                </div>

                <ShiftCalendar
                  selectedDate={selectedCalDate}
                  onSelectDate={setSelectedCalDate}
                  events={schedules.map((s) => ({ date: s.work_date, shift_code: s.shift_code }))}
                />

                <div className="p-3.5 rounded-2xl bg-[#F4F7F5] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-zinc-500">Tanggal Terpilih: {selectedCalDate}</p>
                    <p className="text-xs font-bold text-zinc-900 mt-0.5">
                      {selectedCalSchedules.length} Karyawan Terjadwal
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-700">
                      A:{selectedCalSchedules.filter((s) => s.shift_code === 'A').length}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                      B:{selectedCalSchedules.filter((s) => s.shift_code === 'B').length}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                      C:{selectedCalSchedules.filter((s) => s.shift_code === 'C').length}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Riwayat Rotasi Terbaru */}
            <div className="bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
              <div>
                <h3 className="text-base font-bold text-zinc-900">Log Rotasi Jadwal Shift Terbaru</h3>
                <p className="text-xs text-zinc-400">Catatan audit perubahan jadwal shift lintas departemen</p>
              </div>
              {rotations.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">Belum ada perubahan jadwal shift yang tercatat.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-zinc-400">
                        <th className="pb-3 font-medium">Karyawan</th>
                        <th className="pb-3 font-medium">Tanggal Kerja</th>
                        <th className="pb-3 font-medium">Perubahan Shift</th>
                        <th className="pb-3 font-medium">Alasan Perubahan</th>
                        <th className="pb-3 font-medium">Diubah Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rotations.slice(0, 8).map((rot) => (
                        <tr key={rot.id}>
                          <td className="py-3 font-semibold text-zinc-800">
                            {rot.employee?.full_name || '-'} ({rot.employee?.employee_code})
                          </td>
                          <td className="py-3 text-zinc-600">{rot.work_date}</td>
                          <td className="py-3">
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-zinc-600 font-semibold">
                              {rot.previous_shift ? `Shift ${rot.previous_shift}` : 'Baru'}
                            </span>
                            <span className="mx-1.5 text-zinc-400">→</span>
                            <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 font-semibold">
                              Shift {rot.new_shift}
                            </span>
                          </td>
                          <td className="py-3 text-zinc-600 max-w-xs">
                            {rot.reason ? (
                              rot.reason
                            ) : (
                              <span className="text-zinc-400 italic">
                                {rot.previous_shift ? 'Tidak ada keterangan' : 'Penjadwalan awal'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-zinc-500">{rot.changer?.full_name || 'Sistem'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: KELOLA KARYAWAN */}
        {activeTab === 'employees' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Data Akun &amp; Hak Akses</h2>
                <p className="text-xs text-zinc-500">Tambah akun baru, ubah departemen/jabatan, atau hapus akun</p>
              </div>
              <button
                onClick={openCreateEmp}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#2DD4BF]" /> Tambah Karyawan
              </button>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
              <div className="relative max-w-sm">
                <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchEmp}
                  onChange={(e) => setSearchEmp(e.target.value)}
                  placeholder="Cari nama, NIK, atau departemen..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-full border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-zinc-400">
                      <th className="pb-3 font-medium">NIK</th>
                      <th className="pb-3 font-medium">Nama Lengkap</th>
                      <th className="pb-3 font-medium">Username</th>
                      <th className="pb-3 font-medium">Departemen / Jabatan</th>
                      <th className="pb-3 font-medium">Role Sistem</th>
                      <th className="pb-3 font-medium text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProfiles.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 font-semibold text-zinc-700">{emp.employee_code}</td>
                        <td className="py-3.5">
                          <p className="font-semibold text-zinc-900">{emp.full_name}</p>
                          <p className="text-[11px] text-zinc-400">{emp.email}</p>
                        </td>
                        <td className="py-3.5 text-zinc-600">{emp.username}</td>
                        <td className="py-3.5">
                          <p className="text-zinc-800 font-medium">{emp.department}</p>
                          <p className="text-[11px] text-zinc-400">{emp.position}</p>
                        </td>
                        <td className="py-3.5">
                          <span
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                              emp.role === 'admin_hrd'
                                ? 'bg-indigo-50 text-indigo-700'
                                : emp.role === 'kepala_bagian'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-teal-50 text-teal-700'
                            }`}
                          >
                            {emp.role === 'admin_hrd'
                              ? 'Admin / HRD'
                              : emp.role === 'kepala_bagian'
                              ? 'Kepala Bagian'
                              : 'Karyawan'}
                          </span>
                        </td>
                        <td className="py-3.5 text-right space-x-1">
                          <button
                            onClick={() => openEditEmp(emp)}
                            className="p-2 rounded-full text-zinc-500 hover:bg-slate-100 hover:text-zinc-900 cursor-pointer"
                            title="Edit Karyawan"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {emp.id !== currentUser?.id && (
                            <button
                              onClick={() => handleDeleteEmployee(emp)}
                              className="p-2 rounded-full text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Hapus Karyawan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: JADWAL & ROTASI SHIFT */}
        {activeTab === 'schedules' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-zinc-900">Pengaturan Jadwal &amp; Rotasi Shift</h2>
              <p className="text-xs text-zinc-500">
                Menetapkan atau mengubah shift pada tanggal yang sama otomatis mencatat riwayat rotasi beserta alasannya
              </p>
            </div>

            {shiftGapWarning && (
              <div
                className={`p-4 rounded-2xl border text-xs flex items-start gap-2.5 ${
                  shiftGapWarning.level === 'high'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold">Pengingat Administratif Jeda Antarsift</p>
                  <p>{shiftGapWarning.message}</p>
                  <p className="text-[11px] opacity-80">
                    Catatan: Pengingat ini bersifat administratif; penyimpanan jadwal tetap dapat dilanjutkan sesuai kebijakan operasional.
                  </p>
                </div>
              </div>
            )}

            {isRotatingExisting && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                Rotasi terdeteksi: <strong>Shift {existingScheduleForForm?.shift_code}</strong> akan diubah menjadi{' '}
                <strong>Shift {shiftForm.shift_code}</strong>. Silakan isi alasan perubahan.
              </div>
            )}

            <form
              onSubmit={handleSaveSchedule}
              className="bg-white rounded-3xl border border-slate-200/70 p-6 grid grid-cols-1 md:grid-cols-5 gap-4 items-end shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Pilih Karyawan</label>
                <select
                  value={shiftForm.employee_id}
                  onChange={(e) => setShiftForm({ ...shiftForm, employee_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                  required
                >
                  {employeeUsers.length === 0 ? (
                    <option value="">Belum ada akun karyawan</option>
                  ) : (
                    employeeUsers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.employee_code} - {p.full_name} ({p.department})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Tanggal Kerja</label>
                <input
                  type="date"
                  value={shiftForm.work_date}
                  onChange={(e) => setShiftForm({ ...shiftForm, work_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Pilih Shift</label>
                <select
                  value={shiftForm.shift_code}
                  onChange={(e) => setShiftForm({ ...shiftForm, shift_code: e.target.value as ShiftCode })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                >
                  <option value="A">Shift A (07:00 - 15:00)</option>
                  <option value="B">Shift B (15:00 - 23:00)</option>
                  <option value="C">Shift C (23:00 - 07:00)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">
                  Alasan Perubahan {isRotatingExisting ? <span className="text-rose-500">*</span> : '(Opsional)'}
                </label>
                <input
                  type="text"
                  value={shiftForm.reason}
                  onChange={(e) => setShiftForm({ ...shiftForm, reason: e.target.value })}
                  placeholder={isRotatingExisting ? 'Wajib: mis. Penyesuaian lini' : 'Opsional untuk jadwal baru'}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                  required={isRotatingExisting}
                />
              </div>

              <button
                type="submit"
                disabled={submittingShift || employeeUsers.length === 0}
                className="py-2.5 px-5 rounded-2xl bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
              >
                {submittingShift ? 'Menyimpan...' : 'Simpan / Rotasi'}
              </button>
            </form>

            <div className="bg-white rounded-3xl border border-slate-200/70 p-6 overflow-x-auto shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-zinc-400">
                    <th className="pb-3 font-medium">Tanggal</th>
                    <th className="pb-3 font-medium">Karyawan</th>
                    <th className="pb-3 font-medium">Departemen</th>
                    <th className="pb-3 font-medium">Shift Aktif</th>
                    <th className="pb-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schedules.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-zinc-400">
                        Belum ada jadwal shift yang diatur.
                      </td>
                    </tr>
                  ) : (
                    schedules.map((item) => {
                      const prevSched = schedules.find(
                        (s) => s.employee_id === item.employee_id && s.work_date === shiftDate(item.work_date, -1)
                      )
                      const gapHours = prevSched ? evaluateTransitionGap(prevSched.shift_code, item.shift_code) : null

                      return (
                        <tr key={item.id}>
                          <td className="py-3.5 font-semibold text-zinc-700">{item.work_date}</td>
                          <td className="py-3.5 font-semibold text-zinc-900">
                            {item.profiles?.full_name} ({item.profiles?.employee_code})
                          </td>
                          <td className="py-3.5 text-zinc-600">{item.profiles?.department}</td>
                          <td className="py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-3 py-1 rounded-full border text-[11px] font-semibold ${
                                  SHIFT_INFO[item.shift_code].badge
                                }`}
                              >
                                {SHIFT_INFO[item.shift_code].label} ({SHIFT_INFO[item.shift_code].time})
                              </span>
                              {gapHours !== null && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                                    gapHours === 0
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-amber-100 text-amber-700'
                                  }`}
                                  title={`Jeda istirahat ${gapHours} jam dari shift hari sebelumnya`}
                                >
                                  <AlertTriangle className="h-3 w-3" /> Jeda {gapHours}j
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 text-right">
                            <button
                              onClick={() => handleDeleteSchedule(item.id)}
                              className="p-2 rounded-full text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Hapus Jadwal"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: MONITORING LEMBUR */}
        {activeTab === 'overtimes' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-zinc-900">Monitoring &amp; Verifikasi Lembur</h2>
              <p className="text-xs text-zinc-500">Verifikasi catatan lembur dari Kepala Bagian atau input lembur karyawan</p>
            </div>

            <form
              onSubmit={handleAddOvertime}
              className="bg-white rounded-3xl border border-slate-200/70 p-6 grid grid-cols-1 md:grid-cols-5 gap-4 items-end shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Karyawan</label>
                <select
                  value={otForm.employee_id}
                  onChange={(e) => setOtForm({ ...otForm, employee_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                  required
                >
                  {employeeUsers.length === 0 ? (
                    <option value="">Belum ada akun karyawan</option>
                  ) : (
                    employeeUsers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.employee_code} - {p.full_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Tanggal Lembur</label>
                <input
                  type="date"
                  value={otForm.overtime_date}
                  onChange={(e) => setOtForm({ ...otForm, overtime_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Durasi (Jam)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="12"
                  value={otForm.duration_hours}
                  onChange={(e) => setOtForm({ ...otForm, duration_hours: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Keterangan Tugas</label>
                <input
                  type="text"
                  value={otForm.reason}
                  onChange={(e) => setOtForm({ ...otForm, reason: e.target.value })}
                  placeholder="Contoh: Kejar target produksi"
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs bg-[#F4F7F5]/60 focus:bg-white"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submittingOt || employeeUsers.length === 0}
                className="py-2.5 px-5 rounded-2xl bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
              >
                {submittingOt ? 'Menyimpan...' : 'Catat Lembur'}
              </button>
            </form>

            {/* Grafik Batang Perbandingan Lembur per Karyawan / Bagian */}
            <div className="bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#0D9488]" />
                    Grafik Perbandingan Akumulasi Jam Lembur
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Evaluasi pemerataan kesempatan lembur • Rata-rata saat ini: <strong>{avgEmployeeOtHours} jam/orang</strong>
                  </p>
                </div>

                <select
                  value={filterOtDept}
                  onChange={(e) => setFilterOtDept(e.target.value)}
                  className="px-3.5 py-2 rounded-full border border-slate-200 text-xs bg-[#F4F7F5]/70 text-zinc-700 font-medium"
                >
                  <option value="ALL">Semua Departemen</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      Departemen {dept}
                    </option>
                  ))}
                </select>
              </div>

              {overtimeDistribution.length === 0 ? (
                <p className="text-xs text-zinc-400">Belum ada data karyawan pada filter ini.</p>
              ) : (
                <div className="space-y-3 pt-1">
                  {overtimeDistribution.map((item) => {
                    const verifiedPct = (item.verifiedHours / maxEmployeeOtHours) * 100
                    const pendingPct = (item.pendingHours / maxEmployeeOtHours) * 100
                    return (
                      <div key={item.id} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <div className="col-span-5 sm:col-span-3 truncate">
                          <p className="font-semibold text-zinc-800 truncate">{item.full_name}</p>
                          <p className="text-[10px] text-zinc-400">
                            {item.employee_code} • {item.department}
                          </p>
                        </div>
                        <div className="col-span-5 sm:col-span-7">
                          <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex">
                            <div
                              style={{ width: `${verifiedPct}%` }}
                              className="bg-[#18181B] h-full transition-all duration-500"
                              title={`Terverifikasi: ${item.verifiedHours} jam`}
                            />
                            <div
                              style={{ width: `${pendingPct}%` }}
                              className="bg-amber-400 h-full transition-all duration-500"
                              title={`Menunggu HRD: ${item.pendingHours} jam`}
                            />
                          </div>
                        </div>
                        <div className="col-span-2 text-right">
                          <span className="font-bold text-zinc-900">{item.totalHours} jam</span>
                          {item.pendingHours > 0 && (
                            <p className="text-[10px] text-amber-600">{item.pendingHours}j pending</p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/70 p-6 overflow-x-auto shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-zinc-400">
                    <th className="pb-3 font-medium">Tanggal</th>
                    <th className="pb-3 font-medium">Karyawan</th>
                    <th className="pb-3 font-medium">Durasi</th>
                    <th className="pb-3 font-medium">Keterangan</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overtimes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-400">
                        Belum ada catatan lembur.
                      </td>
                    </tr>
                  ) : (
                    overtimes.map((ot) => (
                      <tr key={ot.id}>
                        <td className="py-3.5 font-semibold text-zinc-700">{ot.overtime_date}</td>
                        <td className="py-3.5 font-semibold text-zinc-900">
                          {ot.profiles?.full_name} ({ot.profiles?.department})
                        </td>
                        <td className="py-3.5 font-bold text-zinc-800">{ot.duration_hours} Jam</td>
                        <td className="py-3.5 text-zinc-600">{ot.reason}</td>
                        <td className="py-3.5">
                          <span
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                              ot.status === 'terverifikasi'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {ot.status === 'terverifikasi' ? 'Terverifikasi' : 'Tercatat'}
                          </span>
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {ot.status === 'tercatat' ? (
                              <button
                                onClick={() => handleVerifyOvertime(ot.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0D9488] hover:bg-[#0F766E] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Verifikasi
                              </button>
                            ) : (
                              <span className="text-[11px] text-zinc-400 mr-1">Selesai</span>
                            )}
                            <button
                              onClick={() => handleDeleteOvertime(ot.id)}
                              className="p-2 rounded-full text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Hapus Catatan Lembur"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: LAPORAN & EKSPOR */}
        {activeTab === 'reports' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Rekapitulasi Shift &amp; Lembur Karyawan</h2>
                <p className="text-xs text-zinc-500">
                  Unduh laporan rekapitulasi kinerja shift dan jam lembur karyawan operasional dalam format CSV
                </p>
              </div>
              <button
                onClick={exportReportCSV}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="h-4 w-4 text-[#2DD4BF]" /> Unduh CSV Rekap
              </button>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/70 p-6 overflow-x-auto shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-zinc-400">
                    <th className="pb-3 font-medium">NIK</th>
                    <th className="pb-3 font-medium">Nama Karyawan</th>
                    <th className="pb-3 font-medium">Departemen</th>
                    <th className="pb-3 font-medium">Jumlah Shift</th>
                    <th className="pb-3 font-medium">Total Lembur</th>
                    <th className="pb-3 font-medium">Lembur Terverifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employeeUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-400">
                        Belum ada data karyawan operasional.
                      </td>
                    </tr>
                  ) : (
                    employeeUsers.map((emp) => {
                      const empShifts = schedules.filter((s) => s.employee_id === emp.id).length
                      const empOts = overtimes.filter((o) => o.employee_id === emp.id)
                      const totalHours = empOts.reduce((sum, o) => sum + Number(o.duration_hours), 0)
                      const verifiedHours = empOts
                        .filter((o) => o.status === 'terverifikasi')
                        .reduce((sum, o) => sum + Number(o.duration_hours), 0)

                      return (
                        <tr key={emp.id}>
                          <td className="py-3.5 font-semibold text-zinc-700">{emp.employee_code}</td>
                          <td className="py-3.5 font-semibold text-zinc-900">{emp.full_name}</td>
                          <td className="py-3.5 text-zinc-600">{emp.department}</td>
                          <td className="py-3.5 text-zinc-700">{empShifts} hari</td>
                          <td className="py-3.5 font-semibold text-zinc-700">{totalHours} jam</td>
                          <td className="py-3.5 font-bold text-[#0D9488]">{verifiedHours} jam</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODAL TAMBAH / EDIT KARYAWAN */}
      {showEmpModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 space-y-4 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">
                {editingEmp ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <button
                onClick={() => setShowEmpModal(false)}
                className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700">NIK / Kode</label>
                  <input
                    type="text"
                    value={empForm.employee_code}
                    onChange={(e) => setEmpForm({ ...empForm, employee_code: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700">Username Login</label>
                  <input
                    type="text"
                    value={empForm.username}
                    onChange={(e) => setEmpForm({ ...empForm, username: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-zinc-700">Nama Lengkap</label>
                <input
                  type="text"
                  value={empForm.full_name}
                  onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                  required
                />
              </div>

              {!editingEmp && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-zinc-700">Email</label>
                    <input
                      type="email"
                      value={empForm.email}
                      onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                      placeholder="nama@gmail.com"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-zinc-700">Password Awal</label>
                    <input
                      type="password"
                      minLength={6}
                      value={empForm.password}
                      onChange={(e) => setEmpForm({ ...empForm, password: e.target.value })}
                      placeholder="Min. 6 karakter"
                      className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700">Departemen</label>
                  <input
                    type="text"
                    value={empForm.department}
                    onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700">Jabatan</label>
                  <input
                    type="text"
                    value={empForm.position}
                    onChange={(e) => setEmpForm({ ...empForm, position: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-zinc-700">Role Akses</label>
                <select
                  value={empForm.role}
                  onChange={(e) => setEmpForm({ ...empForm, role: e.target.value as RoleType })}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-[#F4F7F5]/60 focus:bg-white"
                >
                  <option value="karyawan">Karyawan</option>
                  <option value="kepala_bagian">Kepala Bagian</option>
                  <option value="admin_hrd">Admin / HRD</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmpModal(false)}
                  className="px-4 py-2.5 rounded-full border border-slate-200 text-zinc-600 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingEmp}
                  className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                >
                  {submittingEmp ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}