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
  RefreshCw,
  Download,
  Search,
  X,
  BarChart3,
  AlertTriangle,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { LogoutButton } from '@/components/shared/logout-button'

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

const SHIFT_INFO: Record<ShiftCode, { label: string; time: string; badge: string }> = {
  A: { label: 'Shift A (Pagi)', time: '07:00 - 15:00', badge: 'bg-sky-100 text-sky-700 border-sky-200' },
  B: { label: 'Shift B (Siang)', time: '15:00 - 23:00', badge: 'bg-amber-100 text-amber-700 border-amber-200' },
  C: { label: 'Shift C (Malam)', time: '23:00 - 07:00', badge: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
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
      if (profRes.data.length > 0) {
        setShiftForm((prev) => ({ ...prev, employee_id: prev.employee_id || profRes.data[0].id }))
        setOtForm((prev) => ({ ...prev, employee_id: prev.employee_id || profRes.data[0].id }))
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
    setShiftForm((prev) => ({ ...prev, work_date: prev.work_date || today }))
    setOtForm((prev) => ({ ...prev, overtime_date: prev.overtime_date || today }))
    fetchAllData()
  }, [fetchAllData])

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

  function exportReportCSV() {
    const headers = ['NIK', 'Nama Karyawan', 'Departemen', 'Total Shift Tercatat', 'Total Jam Lembur', 'Lembur Terverifikasi (Jam)']
    const rows = profiles.map((emp) => {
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
  const totalOvertimeHours = overtimes.reduce((acc, o) => acc + Number(o.duration_hours), 0)
  const pendingOvertimes = overtimes.filter((o) => o.status === 'tercatat').length

  const departments = Array.from(new Set(profiles.map((p) => p.department).filter(Boolean)))
  const overtimeDistribution = profiles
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
        role: emp.role,
        verifiedHours,
        pendingHours,
        totalHours: verifiedHours + pendingHours,
      }
    })
    .filter((item) => item.role === 'karyawan' || item.totalHours > 0)
    .sort((a, b) => b.totalHours - a.totalHours)

  const maxEmployeeOtHours = Math.max(...overtimeDistribution.map((d) => d.totalHours), 1)
  const avgEmployeeOtHours =
    overtimeDistribution.length > 0
      ? (overtimeDistribution.reduce((sum, d) => sum + d.totalHours, 0) / overtimeDistribution.length).toFixed(1)
      : '0'

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar Navy Admin/HRD */}
      <aside className="w-full md:w-64 bg-[#1E3356] text-white flex flex-col justify-between p-5 shrink-0">
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">
              <span className="text-[#2DD4BF]">SHIFT</span>WISE
            </h1>
            <p className="text-[11px] text-slate-300 mt-0.5">Panel Admin / HRD</p>
          </div>

          <nav className="space-y-1.5">
            {[
              { id: 'overview', label: 'Ringkasan Utama', icon: LayoutDashboard },
              { id: 'employees', label: 'Kelola Karyawan', icon: Users },
              { id: 'schedules', label: 'Jadwal & Rotasi Shift', icon: CalendarClock },
              { id: 'overtimes', label: 'Monitoring Lembur', icon: Clock },
              { id: 'reports', label: 'Laporan & Ekspor', icon: FileSpreadsheet },
            ].map((item) => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as typeof activeTab)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0D9488] text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-white/10 space-y-3">
          <div className="px-2">
            <p className="text-xs font-semibold text-white truncate">{currentUser?.full_name || 'Admin HRD'}</p>
            <p className="text-[11px] text-teal-300">{currentUser?.position || 'HR Manager'}</p>
          </div>
          <LogoutButton className="w-full bg-white/10 hover:bg-red-500/80 text-white justify-center" />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-8 space-y-6 overflow-y-auto">
        {feedback && (
          <div
            className={`p-3.5 rounded-xl text-xs font-medium border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* TAB 1: RINGKASAN UTAMA */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-800">Ringkasan Operasional HRD</h2>
                <p className="text-xs text-slate-500">Data real-time tenaga kerja, shift aktif, dan rekap lembur</p>
              </div>
              <button
                onClick={fetchAllData}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Total Akun Terdaftar</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{profiles.length}</p>
                <p className="text-[11px] text-teal-600 mt-1">Aktif di database</p>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Jadwal Shift Hari Ini</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{todayShifts.length}</p>
                <p className="text-[11px] text-sky-600 mt-1">Tanggal {todayStr}</p>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Total Akumulasi Lembur</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{totalOvertimeHours} Jam</p>
                <p className="text-[11px] text-amber-600 mt-1">{overtimes.length} catatan lembur</p>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Menunggu Verifikasi</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{pendingOvertimes}</p>
                <p className="text-[11px] text-rose-600 mt-1">Catatan lembur baru</p>
              </div>
            </div>

            {/* Monitoring Jam Lembur (Bar Chart) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#0D9488]" />
                    Monitoring Distribusi Jam Lembur
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Perbandingan akumulasi lembur antar karyawan (Rata-rata: <strong>{avgEmployeeOtHours} jam</strong>)
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#1E3356]" /> Terverifikasi
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Menunggu HRD
                  </span>
                </div>
              </div>

              {overtimeDistribution.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada data jam lembur karyawan untuk dibandingkan.</p>
              ) : (
                <div className="space-y-3 pt-1">
                  {overtimeDistribution.slice(0, 8).map((item) => {
                    const verifiedPct = (item.verifiedHours / maxEmployeeOtHours) * 100
                    const pendingPct = (item.pendingHours / maxEmployeeOtHours) * 100
                    return (
                      <div key={item.id} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <div className="col-span-5 sm:col-span-4 truncate">
                          <p className="font-semibold text-slate-700 truncate">{item.full_name}</p>
                          <p className="text-[10px] text-slate-400">
                            {item.employee_code} • {item.department}
                          </p>
                        </div>
                        <div className="col-span-5 sm:col-span-6">
                          <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden flex">
                            <div
                              style={{ width: `${verifiedPct}%` }}
                              className="bg-[#1E3356] h-full transition-all duration-500"
                              title={`Terverifikasi: ${item.verifiedHours} jam`}
                            />
                            <div
                              style={{ width: `${pendingPct}%` }}
                              className="bg-amber-400 h-full transition-all duration-500"
                              title={`Menunggu Verifikasi: ${item.pendingHours} jam`}
                            />
                          </div>
                        </div>
                        <div className="col-span-2 text-right font-bold text-slate-700">
                          {item.totalHours} jam
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Riwayat Rotasi Terbaru */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-800">Log Rotasi Jadwal Shift Terbaru</h3>
              {rotations.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada perubahan jadwal shift yang tercatat.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400">
                        <th className="pb-2.5 font-medium">Karyawan</th>
                        <th className="pb-2.5 font-medium">Tanggal Kerja</th>
                        <th className="pb-2.5 font-medium">Perubahan Shift</th>
                        <th className="pb-2.5 font-medium">Alasan Perubahan</th>
                        <th className="pb-2.5 font-medium">Diubah Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rotations.slice(0, 8).map((rot) => (
                        <tr key={rot.id}>
                          <td className="py-2.5 font-medium text-slate-700">
                            {rot.employee?.full_name || '-'} ({rot.employee?.employee_code})
                          </td>
                          <td className="py-2.5 text-slate-600">{rot.work_date}</td>
                          <td className="py-2.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                              {rot.previous_shift ? `Shift ${rot.previous_shift}` : 'Baru'}
                            </span>
                            <span className="mx-1.5 text-slate-400">→</span>
                            <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-700 font-semibold">
                              Shift {rot.new_shift}
                            </span>
                          </td>
                          <td className="py-2.5 text-slate-600 max-w-xs">
                            {rot.reason ? (
                              rot.reason
                            ) : (
                              <span className="text-slate-400 italic">
                                {rot.previous_shift ? 'Tidak ada keterangan' : 'Penjadwalan awal'}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-slate-500">{rot.changer?.full_name || 'Sistem'}</td>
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
                <h2 className="text-xl font-bold text-slate-800">Data Karyawan &amp; Hak Akses</h2>
                <p className="text-xs text-slate-500">Tambah akun baru, ubah departemen/jabatan, atau hapus akun</p>
              </div>
              <button
                onClick={openCreateEmp}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Tambah Karyawan
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
              <div className="relative max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchEmp}
                  onChange={(e) => setSearchEmp(e.target.value)}
                  placeholder="Cari nama, NIK, atau departemen..."
                  className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400">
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
                        <td className="py-3 font-semibold text-slate-700">{emp.employee_code}</td>
                        <td className="py-3">
                          <p className="font-semibold text-slate-800">{emp.full_name}</p>
                          <p className="text-[11px] text-slate-400">{emp.email}</p>
                        </td>
                        <td className="py-3 text-slate-600">{emp.username}</td>
                        <td className="py-3">
                          <p className="text-slate-700 font-medium">{emp.department}</p>
                          <p className="text-[11px] text-slate-400">{emp.position}</p>
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              emp.role === 'admin_hrd'
                                ? 'bg-indigo-100 text-indigo-700'
                                : emp.role === 'kepala_bagian'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-teal-100 text-teal-700'
                            }`}
                          >
                            {emp.role === 'admin_hrd'
                              ? 'Admin / HRD'
                              : emp.role === 'kepala_bagian'
                              ? 'Kepala Bagian'
                              : 'Karyawan'}
                          </span>
                        </td>
                        <td className="py-3 text-right space-x-2">
                          <button
                            onClick={() => openEditEmp(emp)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                            title="Edit Karyawan"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {emp.id !== currentUser?.id && (
                            <button
                              onClick={() => handleDeleteEmployee(emp)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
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
              <h2 className="text-xl font-bold text-slate-800">Pengaturan Jadwal &amp; Rotasi Shift</h2>
              <p className="text-xs text-slate-500">
                Menetapkan atau mengubah shift pada tanggal yang sama otomatis mencatat riwayat rotasi beserta alasannya
              </p>
            </div>

            {shiftGapWarning && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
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
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between">
                <span>
                  Rotasi terdeteksi: <strong>Shift {existingScheduleForForm?.shift_code}</strong> akan diubah menjadi{' '}
                  <strong>Shift {shiftForm.shift_code}</strong>. Silakan isi alasan perubahan.
                </span>
              </div>
            )}

            <form
              onSubmit={handleSaveSchedule}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-end"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Pilih Karyawan</label>
                <select
                  value={shiftForm.employee_id}
                  onChange={(e) => setShiftForm({ ...shiftForm, employee_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.employee_code} - {p.full_name} ({p.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Tanggal Kerja</label>
                <input
                  type="date"
                  value={shiftForm.work_date}
                  onChange={(e) => setShiftForm({ ...shiftForm, work_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Pilih Shift</label>
                <select
                  value={shiftForm.shift_code}
                  onChange={(e) => setShiftForm({ ...shiftForm, shift_code: e.target.value as ShiftCode })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="A">Shift A (07:00 - 15:00)</option>
                  <option value="B">Shift B (15:00 - 23:00)</option>
                  <option value="C">Shift C (23:00 - 07:00)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  Alasan Perubahan {isRotatingExisting ? <span className="text-rose-500">*</span> : '(Opsional)'}
                </label>
                <input
                  type="text"
                  value={shiftForm.reason}
                  onChange={(e) => setShiftForm({ ...shiftForm, reason: e.target.value })}
                  placeholder={isRotatingExisting ? 'Wajib: mis. Penyesuaian lini' : 'Opsional untuk jadwal baru'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  required={isRotatingExisting}
                />
              </div>

              <button
                type="submit"
                disabled={submittingShift}
                className="py-2.5 px-4 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                {submittingShift ? 'Menyimpan...' : 'Simpan / Rotasi Shift'}
              </button>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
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
                      <td colSpan={5} className="py-6 text-center text-slate-400">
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
                          <td className="py-3 font-medium text-slate-700">{item.work_date}</td>
                          <td className="py-3 font-semibold text-slate-800">
                            {item.profiles?.full_name} ({item.profiles?.employee_code})
                          </td>
                          <td className="py-3 text-slate-600">{item.profiles?.department}</td>
                          <td className="py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                                  SHIFT_INFO[item.shift_code].badge
                                }`}
                              >
                                {SHIFT_INFO[item.shift_code].label} ({SHIFT_INFO[item.shift_code].time})
                              </span>
                              {gapHours !== null && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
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
                          <td className="py-3 text-right">
                            <button
                              onClick={() => handleDeleteSchedule(item.id)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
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
              <h2 className="text-xl font-bold text-slate-800">Monitoring &amp; Verifikasi Lembur</h2>
              <p className="text-xs text-slate-500">Verifikasi catatan lembur dari Kepala Bagian atau input lembur baru</p>
            </div>

            <form
              onSubmit={handleAddOvertime}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-end"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Karyawan</label>
                <select
                  value={otForm.employee_id}
                  onChange={(e) => setOtForm({ ...otForm, employee_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.employee_code} - {p.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Tanggal Lembur</label>
                <input
                  type="date"
                  value={otForm.overtime_date}
                  onChange={(e) => setOtForm({ ...otForm, overtime_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Durasi (Jam)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="12"
                  value={otForm.duration_hours}
                  onChange={(e) => setOtForm({ ...otForm, duration_hours: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Keterangan Tugas</label>
                <input
                  type="text"
                  value={otForm.reason}
                  onChange={(e) => setOtForm({ ...otForm, reason: e.target.value })}
                  placeholder="Contoh: Kejar target produksi"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submittingOt}
                className="py-2.5 px-4 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                {submittingOt ? 'Menyimpan...' : 'Catat Lembur'}
              </button>
            </form>

            {/* Grafik Batang Perbandingan Lembur per Karyawan / Bagian */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#0D9488]" />
                    Grafik Perbandingan Akumulasi Jam Lembur
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Evaluasi pemerataan kesempatan lembur • Rata-rata saat ini: <strong>{avgEmployeeOtHours} jam/orang</strong>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <select
                    value={filterOtDept}
                    onChange={(e) => setFilterOtDept(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white text-slate-700"
                  >
                    <option value="ALL">Semua Departemen</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        Departemen {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {overtimeDistribution.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada data karyawan pada filter ini.</p>
              ) : (
                <div className="space-y-3 pt-1">
                  {overtimeDistribution.map((item) => {
                    const verifiedPct = (item.verifiedHours / maxEmployeeOtHours) * 100
                    const pendingPct = (item.pendingHours / maxEmployeeOtHours) * 100
                    return (
                      <div key={item.id} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <div className="col-span-5 sm:col-span-3 truncate">
                          <p className="font-semibold text-slate-700 truncate">{item.full_name}</p>
                          <p className="text-[10px] text-slate-400">
                            {item.employee_code} • {item.department}
                          </p>
                        </div>
                        <div className="col-span-5 sm:col-span-7">
                          <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex">
                            <div
                              style={{ width: `${verifiedPct}%` }}
                              className="bg-[#1E3356] h-full transition-all duration-500"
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
                          <span className="font-bold text-slate-800">{item.totalHours} jam</span>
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

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">Tanggal</th>
                    <th className="pb-3 font-medium">Karyawan</th>
                    <th className="pb-3 font-medium">Durasi</th>
                    <th className="pb-3 font-medium">Keterangan</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium text-right">Verifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overtimes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        Belum ada catatan lembur.
                      </td>
                    </tr>
                  ) : (
                    overtimes.map((ot) => (
                      <tr key={ot.id}>
                        <td className="py-3 font-medium text-slate-700">{ot.overtime_date}</td>
                        <td className="py-3 font-semibold text-slate-800">
                          {ot.profiles?.full_name} ({ot.profiles?.department})
                        </td>
                        <td className="py-3 font-bold text-slate-700">{ot.duration_hours} Jam</td>
                        <td className="py-3 text-slate-600">{ot.reason}</td>
                        <td className="py-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              ot.status === 'terverifikasi'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {ot.status === 'terverifikasi' ? 'Terverifikasi' : 'Tercatat'}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          {ot.status === 'tercatat' ? (
                            <button
                              onClick={() => handleVerifyOvertime(ot.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Verifikasi
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Selesai</span>
                          )}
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
                <h2 className="text-xl font-bold text-slate-800">Rekapitulasi Shift &amp; Lembur</h2>
                <p className="text-xs text-slate-500">Unduh laporan rekapitulasi kinerja shift dan jam lembur dalam format CSV</p>
              </div>
              <button
                onClick={exportReportCSV}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3356] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="h-4 w-4" /> Unduh CSV Rekap
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">NIK</th>
                    <th className="pb-3 font-medium">Nama Karyawan</th>
                    <th className="pb-3 font-medium">Departemen</th>
                    <th className="pb-3 font-medium">Jumlah Shift</th>
                    <th className="pb-3 font-medium">Total Lembur</th>
                    <th className="pb-3 font-medium">Lembur Terverifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profiles.map((emp) => {
                    const empShifts = schedules.filter((s) => s.employee_id === emp.id).length
                    const empOts = overtimes.filter((o) => o.employee_id === emp.id)
                    const totalHours = empOts.reduce((sum, o) => sum + Number(o.duration_hours), 0)
                    const verifiedHours = empOts
                      .filter((o) => o.status === 'terverifikasi')
                      .reduce((sum, o) => sum + Number(o.duration_hours), 0)

                    return (
                      <tr key={emp.id}>
                        <td className="py-3 font-semibold text-slate-700">{emp.employee_code}</td>
                        <td className="py-3 font-semibold text-slate-800">{emp.full_name}</td>
                        <td className="py-3 text-slate-600">{emp.department}</td>
                        <td className="py-3 text-slate-700">{empShifts} hari</td>
                        <td className="py-3 font-semibold text-slate-700">{totalHours} jam</td>
                        <td className="py-3 font-bold text-emerald-600">{verifiedHours} jam</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODAL TAMBAH / EDIT KARYAWAN */}
      {showEmpModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-800">
                {editingEmp ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <button onClick={() => setShowEmpModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-medium text-slate-600">NIK / Kode</label>
                  <input
                    type="text"
                    value={empForm.employee_code}
                    onChange={(e) => setEmpForm({ ...empForm, employee_code: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-slate-600">Username Login</label>
                  <input
                    type="text"
                    value={empForm.username}
                    onChange={(e) => setEmpForm({ ...empForm, username: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-600">Nama Lengkap</label>
                <input
                  type="text"
                  value={empForm.full_name}
                  onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  required
                />
              </div>

              {!editingEmp && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-medium text-slate-600">Email</label>
                    <input
                      type="email"
                      value={empForm.email}
                      onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                      placeholder="nama@gmail.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-slate-600">Password Awal</label>
                    <input
                      type="password"
                      minLength={6}
                      value={empForm.password}
                      onChange={(e) => setEmpForm({ ...empForm, password: e.target.value })}
                      placeholder="Min. 6 karakter"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-medium text-slate-600">Departemen</label>
                  <input
                    type="text"
                    value={empForm.department}
                    onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-slate-600">Jabatan</label>
                  <input
                    type="text"
                    value={empForm.position}
                    onChange={(e) => setEmpForm({ ...empForm, position: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-600">Role Akses</label>
                <select
                  value={empForm.role}
                  onChange={(e) => setEmpForm({ ...empForm, role: e.target.value as RoleType })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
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
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingEmp}
                  className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold cursor-pointer"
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