'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  Clock,
  Trash2,
  Building2,
  BarChart3,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Hourglass,
  CalendarX2,
  Inbox,
  Plus,
  X,
  type LucideIcon,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { TopNav } from '@/components/shared/top-nav'
import { ShiftCalendar } from '@/components/shared/shift-calendar'

type ShiftCode = 'A' | 'B' | 'C'

interface Profile {
  id: string
  employee_code: string
  username: string
  full_name: string
  email: string
  department: string
  position: string
  role: string
}

interface ShiftSchedule {
  id: string
  employee_id: string
  work_date: string
  shift_code: ShiftCode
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
  profiles?: {
    full_name: string
    employee_code: string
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

const CARD =
  'bg-white rounded-3xl border border-slate-200/70 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]'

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

  const prevSched = allSchedules.find(
    (s) => s.employee_id === employeeId && s.work_date === prevDate
  )
  if (prevSched) {
    const gap = evaluateTransitionGap(prevSched.shift_code, shiftCode)
    if (gap === 0) {
      return {
        level: 'high',
        gapHours: 0,
        message: `Jeda antarsift 0 jam: Karyawan dijadwalkan Shift C (23:00–07:00) pada ${formatDateID(prevDate, 'short')} dan langsung masuk Shift A (07:00–15:00) pada ${formatDateID(workDate, 'short')}.`,
      }
    }
    if (gap === 8) {
      return {
        level: 'medium',
        gapHours: 8,
        message: `Jeda antarsift 8 jam: Karyawan menjalani ${SHIFT_INFO[prevSched.shift_code].label} pada ${formatDateID(prevDate, 'short')} dan dijadwalkan kembali pada ${SHIFT_INFO[shiftCode].label} tanggal ${formatDateID(workDate, 'short')}.`,
      }
    }
  }

  const nextSched = allSchedules.find(
    (s) => s.employee_id === employeeId && s.work_date === nextDate
  )
  if (nextSched) {
    const gap = evaluateTransitionGap(shiftCode, nextSched.shift_code)
    if (gap === 0) {
      return {
        level: 'high',
        gapHours: 0,
        message: `Jeda antarsift 0 jam dengan jadwal besok: Setelah Shift C (23:00–07:00) pada ${formatDateID(workDate, 'short')}, karyawan sudah terdaftar di Shift A (07:00–15:00) pada ${formatDateID(nextDate, 'short')}.`,
      }
    }
    if (gap === 8) {
      return {
        level: 'medium',
        gapHours: 8,
        message: `Jeda antarsift 8 jam dengan jadwal besok: Setelah ${SHIFT_INFO[shiftCode].label} pada ${formatDateID(workDate, 'short')}, karyawan sudah terdaftar di ${SHIFT_INFO[nextSched.shift_code].label} pada ${formatDateID(nextDate, 'short')}.`,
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

function ShiftFilterTabs({
  value,
  onChange,
}: {
  value: 'ALL' | ShiftCode
  onChange: (v: 'ALL' | ShiftCode) => void
}) {
  return (
    <div className="inline-flex items-center gap-1 bg-[#F4F7F5] p-1 rounded-full">
      {(['ALL', 'A', 'B', 'C'] as const).map((code) => (
        <button
          key={code}
          onClick={() => onChange(code)}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
            value === code
              ? 'bg-[#18181B] text-white shadow-sm'
              : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          {code === 'ALL' ? 'Semua' : `Shift ${code}`}
        </button>
      ))}
    </div>
  )
}

export default function KabagDashboardPage() {
  const supabase = createClient()

  const [activeTab, setActiveTab] = useState<'overview' | 'schedules' | 'overtimes' | 'team'>('overview')
  const [currentUser, setCurrentUser] = useState<Profile | null>(null)
  const [teamMembers, setTeamMembers] = useState<Profile[]>([])
  const [schedules, setSchedules] = useState<ShiftSchedule[]>([])
  const [rotations, setRotations] = useState<RotationHistory[]>([])
  const [overtimes, setOvertimes] = useState<OvertimeRecord[]>([])
  const [todayStr, setTodayStr] = useState('')
  const [selectedCalDate, setSelectedCalDate] = useState('')
  const [overviewShiftFilter, setOverviewShiftFilter] = useState<'ALL' | ShiftCode>('ALL')
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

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

  const fetchDepartmentData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setLoading(false)
      return
    }

    const { data: me } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    if (!me) {
      setLoading(false)
      return
    }
    setCurrentUser(me)

    const { data: members } = await supabase
      .from('profiles')
      .select('*')
      .eq('department', me.department)
      .order('employee_code', { ascending: true })

    const deptMembers = members || []
    setTeamMembers(deptMembers)

    const staffOnly = deptMembers.filter((m) => m.role === 'karyawan')
    const defaultTarget = staffOnly[0] || deptMembers[0]
    if (defaultTarget) {
      setShiftForm((prev) => ({ ...prev, employee_id: prev.employee_id || defaultTarget.id }))
      setOtForm((prev) => ({ ...prev, employee_id: prev.employee_id || defaultTarget.id }))
    }

    const memberIds = deptMembers.map((m) => m.id)
    if (memberIds.length > 0) {
      const [schedRes, rotRes, otRes] = await Promise.all([
        supabase
          .from('shift_schedules')
          .select('*, profiles:employee_id(full_name, employee_code, department)')
          .in('employee_id', memberIds)
          .order('work_date', { ascending: false })
          .limit(100),
        supabase
          .from('rotation_histories')
          .select('*, employee:employee_id(full_name, employee_code), changer:changed_by(full_name)')
          .in('employee_id', memberIds)
          .order('changed_at', { ascending: false })
          .limit(25),
        supabase
          .from('overtime_records')
          .select('*, profiles:employee_id(full_name, employee_code)')
          .in('employee_id', memberIds)
          .order('overtime_date', { ascending: false })
          .limit(100),
      ])

      if (schedRes.data) setSchedules(schedRes.data as unknown as ShiftSchedule[])
      if (rotRes.data) setRotations(rotRes.data as unknown as RotationHistory[])
      if (otRes.data) setOvertimes(otRes.data as unknown as OvertimeRecord[])
    }

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0]
    setTodayStr(today)
    setSelectedCalDate(today)
    setShiftForm((prev) => ({ ...prev, work_date: prev.work_date || today }))
    setOtForm((prev) => ({ ...prev, overtime_date: prev.overtime_date || today }))
    fetchDepartmentData()
  }, [fetchDepartmentData])

  // Pisahkan karyawan operasional dari akun pimpinan departemen
  const operationalMembers = teamMembers.filter((m) => m.role === 'karyawan')
  const selectableStaff = operationalMembers.length > 0 ? operationalMembers : teamMembers
  const operationalIds = new Set(operationalMembers.map((m) => m.id))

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
      showToast(
        'error',
        'Harap isi alasan perubahan karena karyawan sudah memiliki jadwal pada tanggal tersebut.'
      )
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
    showToast('success', 'Jadwal shift tim berhasil disimpan & tercatat di log rotasi.')
    fetchDepartmentData()
  }

  async function handleDeleteSchedule(id: string) {
    if (!window.confirm('Hapus jadwal shift ini?')) return
    const { error } = await supabase.from('shift_schedules').delete().eq('id', id)
    if (error) {
      showToast('error', error.message)
      return
    }
    showToast('success', 'Jadwal shift berhasil dihapus.')
    fetchDepartmentData()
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
      status: 'tercatat',
      recorded_by: currentUser?.id || null,
    })

    setSubmittingOt(false)
    if (error) {
      showToast('error', error.message)
      return
    }
    setOtForm((prev) => ({ ...prev, reason: '', duration_hours: '2' }))
    showToast('success', 'Lembur dicatat dan dikirim ke HRD untuk verifikasi.')
    fetchDepartmentData()
  }

  const operationalSchedules = schedules.filter((s) => operationalIds.has(s.employee_id))
  const todayShifts = todayStr
    ? operationalSchedules.filter((s) => s.work_date === todayStr)
    : []

  const operationalOvertimes = overtimes.filter((o) => operationalIds.has(o.employee_id))
  const totalDeptOtHours = operationalOvertimes.reduce((sum, o) => sum + Number(o.duration_hours), 0)
  const verifiedDeptOtHours = operationalOvertimes
    .filter((o) => o.status === 'terverifikasi')
    .reduce((sum, o) => sum + Number(o.duration_hours), 0)
  const verifiedRatio =
    totalDeptOtHours > 0 ? Math.round((verifiedDeptOtHours / totalDeptOtHours) * 100) : 0
  const activeDutyRatio =
    operationalMembers.length > 0
      ? Math.min(Math.round((todayShifts.length / operationalMembers.length) * 100), 100)
      : 0

  const selectedDateTeamShifts = operationalSchedules
    .filter((s) => (selectedCalDate ? s.work_date === selectedCalDate : true))
    .filter((s) => (overviewShiftFilter === 'ALL' ? true : s.shift_code === overviewShiftFilter))

  const deptOvertimeDistribution = operationalMembers
    .map((member) => {
      const memberOts = operationalOvertimes.filter((o) => o.employee_id === member.id)
      const verifiedHours = memberOts
        .filter((o) => o.status === 'terverifikasi')
        .reduce((sum, o) => sum + Number(o.duration_hours), 0)
      const pendingHours = memberOts
        .filter((o) => o.status === 'tercatat')
        .reduce((sum, o) => sum + Number(o.duration_hours), 0)
      return {
        id: member.id,
        employee_code: member.employee_code,
        full_name: member.full_name,
        verifiedHours,
        pendingHours,
        totalHours: verifiedHours + pendingHours,
      }
    })
    .sort((a, b) => b.totalHours - a.totalHours)

  const maxDeptOtHours = Math.max(...deptOvertimeDistribution.map((d) => d.totalHours), 1)
  const avgDeptOtHours =
    operationalMembers.length > 0
      ? (totalDeptOtHours / operationalMembers.length).toFixed(1)
      : '0'

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-24 md:pb-10">
      <TopNav
        roleLabel={`Kabag • ${currentUser?.department || 'Departemen'}`}
        userName={currentUser?.full_name || 'Kepala Bagian'}
        userSubLabel={currentUser?.position || 'Supervisor'}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as typeof activeTab)}
        onRefresh={fetchDepartmentData}
        loading={loading}
        tabs={[
          { id: 'overview', label: 'Ringkasan', shortLabel: 'Beranda', icon: LayoutDashboard },
          { id: 'schedules', label: 'Atur & Rotasi Shift', shortLabel: 'Shift', icon: CalendarClock },
          { id: 'overtimes', label: 'Catat Lembur Tim', shortLabel: 'Lembur', icon: Clock },
          { id: 'team', label: 'Anggota Tim', shortLabel: 'Tim', icon: Users },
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
            <button
              onClick={() => setFeedback(null)}
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ==================== TAB 1: RINGKASAN DEPARTEMEN ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* HERO BANNER (Seragam dengan Portal Karyawan & Admin) */}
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
                {/* Kiri: Sapaan & Aksi Cepat */}
                <div className="lg:col-span-7 flex flex-col justify-between gap-8">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 ring-1 ring-white/10 text-xs font-semibold text-white/80">
                      <Briefcase className="h-3.5 w-3.5 text-teal-300" />
                      <span className="capitalize">{currentUser?.position || 'Kepala Bagian'}</span>{' '}
                      • Divisi {currentUser?.department || '-'}
                    </span>
                    <h1 className="mt-5 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                      Operasional{' '}
                      <span className="text-teal-300">
                        {currentUser?.department || 'Departemen'}
                      </span>
                    </h1>
                    <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/60">
                      Kelola pembagian jadwal Shift A, B, dan C anggota tim, pantau rotasi kerja, serta pencatatan lembur harian.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => setActiveTab('schedules')}
                      className="group h-11 px-5 rounded-full bg-white hover:bg-teal-50 text-[#0B2926] text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                    >
                      <span>Atur Jadwal Shift</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                    <button
                      onClick={() => setActiveTab('overtimes')}
                      className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/15 ring-1 ring-white/15 text-white text-sm font-semibold transition cursor-pointer"
                    >
                      Catat Lembur Tim
                    </button>
                  </div>
                </div>

                {/* Kanan: Status Personel Hari Ini */}
                <div className="lg:col-span-5 rounded-2xl bg-white/[0.07] ring-1 ring-white/10 backdrop-blur p-5 sm:p-6 flex flex-col justify-between min-h-[220px]">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[13px] font-medium text-white/60">
                      Status Personel Hari Ini
                    </span>
                    <span className="shrink-0 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-teal-300">
                      {formatDateID(todayStr, 'short')}
                    </span>
                  </div>

                  <div className="my-5">
                    <p className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                      {todayShifts.length} dari {operationalMembers.length} Orang
                    </p>
                    <p className="mt-2 text-[14px] text-teal-300 font-semibold">
                      Terjadwal bertugas di Divisi {currentUser?.department || '-'}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/10 grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-white/70">
                        <span className="h-2 w-2 rounded-full bg-sky-400" />
                        Shift A
                      </span>
                      <span className="font-bold text-white">
                        {todayShifts.filter((s) => s.shift_code === 'A').length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-white/70">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                        Shift B
                      </span>
                      <span className="font-bold text-white">
                        {todayShifts.filter((s) => s.shift_code === 'B').length}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white/[0.06] px-3 py-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-white/70">
                        <span className="h-2 w-2 rounded-full bg-indigo-400" />
                        Shift C
                      </span>
                      <span className="font-bold text-white">
                        {todayShifts.filter((s) => s.shift_code === 'C').length}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 3 KPI CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Karyawan Operasional</span>
                  <span className="h-11 w-11 rounded-2xl bg-teal-50 text-teal-600 grid place-items-center">
                    <Building2 className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">
                    {operationalMembers.length}
                  </span>
                  <span className="text-base font-semibold text-zinc-400">Orang</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-teal-600 rounded-full" style={{ width: '100%' }} />
                  </div>
                  <p className="text-xs text-zinc-400">
                    Personel operasional Divisi {currentUser?.department || '-'}
                  </p>
                </div>
              </div>

              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Bertugas Hari Ini</span>
                  <span className="h-11 w-11 rounded-2xl bg-sky-50 text-sky-600 grid place-items-center">
                    <CalendarClock className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">
                    {todayShifts.length}
                  </span>
                  <span className="text-base font-semibold text-zinc-400">Jadwal</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-500 rounded-full transition-all"
                      style={{ width: `${activeDutyRatio}%` }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">
                    {activeDutyRatio}% kapasitas tim bertugas hari ini
                  </p>
                </div>
              </div>

              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Total Lembur Departemen</span>
                  <span className="h-11 w-11 rounded-2xl bg-amber-50 text-amber-600 grid place-items-center">
                    <Clock className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">
                    {totalDeptOtHours}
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
                  <p className="text-xs text-zinc-400">
                    {verifiedRatio}% terverifikasi HRD ({operationalOvertimes.length} pengajuan)
                  </p>
                </div>
              </div>
            </div>

            {/* SPLIT PANEL: JADWAL TIM PER TANGGAL & KALENDER DEPARTEMEN */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className={`lg:col-span-7 ${CARD} p-6 sm:p-7 space-y-5`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-zinc-900">
                      Jadwal Tim ({formatDateID(selectedCalDate || todayStr, 'short')})
                    </h3>
                    <p className="text-[13px] text-zinc-400 mt-0.5">
                      Personel bertugas pada tanggal terpilih di kalender
                    </p>
                  </div>

                  <ShiftFilterTabs value={overviewShiftFilter} onChange={setOverviewShiftFilter} />
                </div>

                {selectedDateTeamShifts.length === 0 ? (
                  <EmptyState
                    icon={CalendarX2}
                    title="Tidak ada anggota tim terjadwal pada tanggal & filter ini"
                    description="Pilih tanggal lain di kalender atau atur jadwal baru untuk tim Anda."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {selectedDateTeamShifts.map((item) => {
                      const prevSched = operationalSchedules.find(
                        (s) =>
                          s.employee_id === item.employee_id &&
                          s.work_date === shiftDate(item.work_date, -1)
                      )
                      const gapHours = prevSched
                        ? evaluateTransitionGap(prevSched.shift_code, item.shift_code)
                        : null

                      return (
                        <div
                          key={item.id}
                          className="p-4 rounded-2xl border border-slate-100 hover:border-slate-300 bg-white transition flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3.5">
                            <span
                              className={`h-3 w-3 rounded-full shrink-0 ${SHIFT_INFO[item.shift_code].dot}`}
                            />
                            <div>
                              <p className="text-sm font-bold text-zinc-800 capitalize">
                                {item.profiles?.full_name}
                              </p>
                              <p className="text-xs text-zinc-400 mt-0.5">
                                {item.profiles?.employee_code} • {SHIFT_INFO[item.shift_code].time} WIB
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {gapHours !== null && (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                  gapHours === 0
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-700'
                                }`}
                              >
                                <AlertTriangle className="h-3 w-3" /> Jeda {gapHours}j
                              </span>
                            )}
                            <span
                              className={`shrink-0 px-3 py-1 rounded-full border text-xs font-semibold ${
                                SHIFT_INFO[item.shift_code].badge
                              }`}
                            >
                              {SHIFT_INFO[item.shift_code].label}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className={`lg:col-span-5 ${CARD} p-6 sm:p-7 space-y-5`}>
                <div>
                  <h3 className="text-lg font-bold text-zinc-900">Kalender Shift Departemen</h3>
                  <p className="text-[13px] text-zinc-400 mt-0.5">
                    Klik tanggal untuk mengecek jadwal personel tim
                  </p>
                </div>

                <ShiftCalendar
                  selectedDate={selectedCalDate}
                  onSelectDate={setSelectedCalDate}
                  events={operationalSchedules.map((s) => ({
                    date: s.work_date,
                    shift_code: s.shift_code,
                  }))}
                />

                <div className="p-4 rounded-2xl bg-[#F4F7F5] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-500">
                      Tanggal Terpilih: {formatDateID(selectedCalDate, 'short')}
                    </p>
                    <p className="text-sm font-bold text-zinc-900 mt-1">
                      {selectedDateTeamShifts.length} Personel Bertugas
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setShiftForm((prev) => ({ ...prev, work_date: selectedCalDate || todayStr }))
                      setActiveTab('schedules')
                    }}
                    className="shrink-0 px-3.5 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-teal-300" /> Atur Shift
                  </button>
                </div>
              </div>
            </div>

            {/* RIWAYAT ROTASI SHIFT TIM */}
            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div>
                <h3 className="text-lg font-bold text-zinc-900">Riwayat Rotasi Shift Tim</h3>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Log perubahan shift terbaru lengkap dengan alasan rotasi
                </p>
              </div>

              {rotations.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="Belum ada perubahan rotasi jadwal pada departemen ini"
                  description="Setiap penetapan atau perubahan shift anggota tim akan tercatat di sini."
                />
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full min-w-[680px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                        <th className="pb-3 font-semibold">Karyawan</th>
                        <th className="pb-3 font-semibold">Tanggal Kerja</th>
                        <th className="pb-3 font-semibold">Rotasi Shift</th>
                        <th className="pb-3 font-semibold">Alasan Perubahan</th>
                        <th className="pb-3 font-semibold">Diatur Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rotations.slice(0, 8).map((rot) => (
                        <tr key={rot.id} className="hover:bg-[#F4F7F5]/60 transition">
                          <td className="py-4 pr-4">
                            <p className="font-bold text-zinc-800 capitalize">
                              {rot.employee?.full_name}
                            </p>
                            <p className="text-xs text-zinc-400">{rot.employee?.employee_code}</p>
                          </td>
                          <td className="py-4 pr-4 font-semibold text-zinc-700 whitespace-nowrap">
                            {formatDateID(rot.work_date, 'short')}
                          </td>
                          <td className="py-4 pr-4 whitespace-nowrap">
                            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-zinc-600 text-xs font-semibold">
                              {rot.previous_shift ? `Shift ${rot.previous_shift}` : 'Jadwal Baru'}
                            </span>
                            <span className="mx-2 text-zinc-400">→</span>
                            <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold">
                              Shift {rot.new_shift}
                            </span>
                          </td>
                          <td className="py-4 pr-4 text-zinc-600 max-w-xs">
                            {rot.reason ? (
                              rot.reason
                            ) : (
                              <span className="text-zinc-400 italic">
                                {rot.previous_shift ? 'Tidak ada keterangan' : 'Penjadwalan awal'}
                              </span>
                            )}
                          </td>
                          <td className="py-4 text-zinc-500">{rot.changer?.full_name || 'Sistem'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: ATUR & ROTASI SHIFT ==================== */}
        {activeTab === 'schedules' && (
          <div className="space-y-6">
            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Jadwal &amp; Rotasi Shift Tim</h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Atur pembagian Shift A, B, atau C; mengubah jadwal yang sudah ada wajib menyertakan alasan rotasi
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
                className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end pt-1"
              >
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">Anggota Tim</label>
                  <select
                    value={shiftForm.employee_id}
                    onChange={(e) => setShiftForm({ ...shiftForm, employee_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                  >
                    {selectableStaff.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.employee_code} - {m.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">Tanggal Kerja</label>
                  <input
                    type="date"
                    value={shiftForm.work_date}
                    onChange={(e) => setShiftForm({ ...shiftForm, work_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">Shift</label>
                  <select
                    value={shiftForm.shift_code}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, shift_code: e.target.value as ShiftCode })
                    }
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="A">Shift A (07:00 - 15:00)</option>
                    <option value="B">Shift B (15:00 - 23:00)</option>
                    <option value="C">Shift C (23:00 - 07:00)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">
                    Alasan Perubahan{' '}
                    {isRotatingExisting ? <span className="text-rose-500">*</span> : '(Opsional)'}
                  </label>
                  <input
                    type="text"
                    value={shiftForm.reason}
                    onChange={(e) => setShiftForm({ ...shiftForm, reason: e.target.value })}
                    placeholder={
                      isRotatingExisting ? 'Wajib: mis. Ganti rekan sakit' : 'Opsional untuk jadwal baru'
                    }
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                    required={isRotatingExisting}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingShift}
                  className="py-2.5 px-5 rounded-2xl bg-[#18181B] hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {submittingShift ? 'Menyimpan...' : 'Terapkan Shift'}
                </button>
              </form>
            </div>

            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div>
                <h3 className="text-lg font-bold text-zinc-900">Daftar Jadwal Aktif Tim</h3>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Seluruh jadwal shift yang telah ditetapkan untuk anggota departemen
                </p>
              </div>

              {operationalSchedules.length === 0 ? (
                <EmptyState
                  icon={CalendarX2}
                  title="Belum ada jadwal shift untuk departemen ini"
                  description="Gunakan formulir di atas untuk menetapkan jadwal shift anggota tim."
                />
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full min-w-[640px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                        <th className="pb-3 font-semibold">Tanggal Kerja</th>
                        <th className="pb-3 font-semibold">Karyawan</th>
                        <th className="pb-3 font-semibold">Shift Aktif</th>
                        <th className="pb-3 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {operationalSchedules.map((item) => {
                        const prevSched = operationalSchedules.find(
                          (s) =>
                            s.employee_id === item.employee_id &&
                            s.work_date === shiftDate(item.work_date, -1)
                        )
                        const gapHours = prevSched
                          ? evaluateTransitionGap(prevSched.shift_code, item.shift_code)
                          : null

                        return (
                          <tr key={item.id} className="hover:bg-[#F4F7F5]/60 transition">
                            <td className="py-4 pr-4 font-semibold text-zinc-800 whitespace-nowrap">
                              {formatDateID(item.work_date, 'short')}
                            </td>
                            <td className="py-4 pr-4">
                              <p className="font-bold text-zinc-800 capitalize">
                                {item.profiles?.full_name}
                              </p>
                              <p className="text-xs text-zinc-400">{item.profiles?.employee_code}</p>
                            </td>
                            <td className="py-4 pr-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-3 py-1 rounded-full border text-xs font-semibold ${
                                    SHIFT_INFO[item.shift_code].badge
                                  }`}
                                >
                                  {SHIFT_INFO[item.shift_code].label} ({SHIFT_INFO[item.shift_code].time})
                                </span>
                                {gapHours !== null && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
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
                            <td className="py-4 text-right">
                              <button
                                onClick={() => handleDeleteSchedule(item.id)}
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                                title="Hapus Jadwal"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: CATAT LEMBUR TIM ==================== */}
        {activeTab === 'overtimes' && (
          <div className="space-y-6">
            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Pencatatan Lembur Tim</h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Catat jam lembur anggota tim; data otomatis diteruskan ke Admin/HRD untuk verifikasi
                </p>
              </div>

              <form
                onSubmit={handleAddOvertime}
                className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end pt-1"
              >
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">Anggota Tim</label>
                  <select
                    value={otForm.employee_id}
                    onChange={(e) => setOtForm({ ...otForm, employee_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                  >
                    {selectableStaff.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.employee_code} - {m.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">Tanggal Lembur</label>
                  <input
                    type="date"
                    value={otForm.overtime_date}
                    onChange={(e) => setOtForm({ ...otForm, overtime_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">Durasi (Jam)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="12"
                    value={otForm.duration_hours}
                    onChange={(e) => setOtForm({ ...otForm, duration_hours: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">
                    Alasan / Tugas Lembur
                  </label>
                  <input
                    type="text"
                    value={otForm.reason}
                    onChange={(e) => setOtForm({ ...otForm, reason: e.target.value })}
                    placeholder="Contoh: Penyelesaian batch produksi"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs text-zinc-900 bg-[#F4F7F5]/60 focus:bg-white focus:outline-none focus:border-teal-600"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingOt}
                  className="py-2.5 px-5 rounded-2xl bg-[#18181B] hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {submittingOt ? 'Menyimpan...' : 'Kirim Catatan'}
                </button>
              </form>
            </div>

            {/* Grafik Batang Distribusi Lembur Tim (Selaras dengan Admin) */}
            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-teal-600" />
                    Distribusi Jam Lembur Anggota Tim
                  </h3>
                  <p className="text-[13px] text-zinc-400 mt-0.5">
                    Acuan pemerataan pembagian lembur Divisi {currentUser?.department} (Rata-rata:{' '}
                    {avgDeptOtHours} jam)
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium text-zinc-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#18181B]" /> Terverifikasi HRD
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Menunggu HRD
                  </span>
                </div>
              </div>

              {deptOvertimeDistribution.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="Belum ada data karyawan operasional"
                  description="Data distribusi jam lembur tim akan muncul di sini."
                />
              ) : (
                <div className="space-y-4 pt-1">
                  {deptOvertimeDistribution.map((item) => {
                    const verifiedPct = Math.round((item.verifiedHours / maxDeptOtHours) * 100)
                    const pendingPct = Math.round((item.pendingHours / maxDeptOtHours) * 100)
                    return (
                      <div key={item.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-bold text-zinc-800 truncate capitalize">
                              {item.full_name}
                            </p>
                            <p className="text-xs text-zinc-400">{item.employee_code}</p>
                          </div>
                          <span className="shrink-0 font-bold text-zinc-800">
                            {item.totalHours} jam
                          </span>
                        </div>
                        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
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
                    )
                  })}
                </div>
              )}
            </div>

            {/* Tabel Riwayat Lembur Tim */}
            <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
              <div>
                <h3 className="text-lg font-bold text-zinc-900">Riwayat Catatan Lembur Tim</h3>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Status verifikasi HRD atas pengajuan lembur anggota departemen
                </p>
              </div>

              {operationalOvertimes.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="Belum ada catatan lembur untuk departemen ini"
                  description="Gunakan formulir di atas untuk mencatat sesi lembur anggota tim."
                />
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full min-w-[640px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                        <th className="pb-3 font-semibold">Tanggal</th>
                        <th className="pb-3 font-semibold">Karyawan</th>
                        <th className="pb-3 font-semibold">Durasi</th>
                        <th className="pb-3 font-semibold">Keterangan Tugas</th>
                        <th className="pb-3 font-semibold">Status HRD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {operationalOvertimes.map((ot) => (
                        <tr key={ot.id} className="hover:bg-[#F4F7F5]/60 transition">
                          <td className="py-4 pr-4 font-semibold text-zinc-800 whitespace-nowrap">
                            {formatDateID(ot.overtime_date, 'short')}
                          </td>
                          <td className="py-4 pr-4">
                            <p className="font-bold text-zinc-800 capitalize">
                              {ot.profiles?.full_name}
                            </p>
                            <p className="text-xs text-zinc-400">{ot.profiles?.employee_code}</p>
                          </td>
                          <td className="py-4 pr-4 font-bold text-zinc-800 whitespace-nowrap">
                            {ot.duration_hours} Jam
                          </td>
                          <td className="py-4 pr-4 text-zinc-600">{ot.reason}</td>
                          <td className="py-4 whitespace-nowrap">
                            {ot.status === 'terverifikasi' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Terverifikasi HRD
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">
                                <Hourglass className="h-3.5 w-3.5" /> Menunggu HRD
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: DAFTAR ANGGOTA DEPARTEMEN ==================== */}
        {activeTab === 'team' && (
          <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">
                  Anggota Departemen {currentUser?.department}
                </h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Daftar personel aktif di bawah koordinasi Anda ({teamMembers.length} orang)
                </p>
              </div>
              <span className="px-4 py-2 rounded-full bg-teal-50 text-teal-700 text-xs font-bold">
                {operationalMembers.length} Karyawan Operasional
              </span>
            </div>

            {teamMembers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Belum ada anggota tim terdaftar"
                description="Hubungi Admin / HRD untuk menambahkan anggota ke departemen ini."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {teamMembers.map((member) => {
                  const isKabag = member.role === 'kepala_bagian'
                  return (
                    <div
                      key={member.id}
                      className="p-4 rounded-2xl border border-slate-100 bg-[#F4F7F5]/50 hover:bg-[#F4F7F5] transition flex items-start gap-3.5"
                    >
                      <div className="h-11 w-11 rounded-2xl bg-[#18181B] text-teal-300 text-xs font-bold grid place-items-center shrink-0">
                        {member.full_name
                          .split(' ')
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-zinc-900 truncate capitalize">
                            {member.full_name}
                          </p>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold ${
                              isKabag
                                ? 'bg-teal-50 text-teal-700 border-teal-200'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                            }`}
                          >
                            {isKabag ? 'Kabag' : 'Karyawan'}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 truncate mt-0.5">
                          {member.employee_code} • {member.position}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate mt-1">{member.email}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}