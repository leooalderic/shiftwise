'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  LayoutDashboard,
  CalendarClock,
  History,
  Clock,
  CheckCircle2,
  Hourglass,
  Briefcase,
  ArrowRight,
  CalendarX2,
  Inbox,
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
}

interface ShiftSchedule {
  id: string
  work_date: string
  shift_code: ShiftCode
}

interface RotationHistory {
  id: string
  work_date: string
  previous_shift: string | null
  new_shift: string
  reason?: string | null
  changed_at: string
  changer?: { full_name: string }
}

interface OvertimeRecord {
  id: string
  overtime_date: string
  duration_hours: number
  reason: string
  status: 'tercatat' | 'terverifikasi'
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

// ===== Helper tampilan (tidak memengaruhi data/logika) =====
const CARD =
  'bg-white rounded-3xl border border-slate-200/70 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]'

// Ubah "2026-12-09" menjadi "Rabu, 9 Desember 2026" (hanya untuk ditampilkan)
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

export default function KaryawanDashboardPage() {
  const supabase = createClient()

  const [activeTab, setActiveTab] = useState<'overview' | 'schedules' | 'rotations' | 'overtimes'>('overview')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [schedules, setSchedules] = useState<ShiftSchedule[]>([])
  const [rotations, setRotations] = useState<RotationHistory[]>([])
  const [overtimes, setOvertimes] = useState<OvertimeRecord[]>([])
  const [todayStr, setTodayStr] = useState('')
  const [selectedCalDate, setSelectedCalDate] = useState('')
  const [shiftFilter, setShiftFilter] = useState<'ALL' | ShiftCode>('ALL')
  const [loading, setLoading] = useState(true)

  const fetchMyData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setLoading(false)
      return
    }

    const [profRes, schedRes, rotRes, otRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase
        .from('shift_schedules')
        .select('*')
        .eq('employee_id', user.id)
        .order('work_date', { ascending: true })
        .limit(90),
      supabase
        .from('rotation_histories')
        .select('*, changer:changed_by(full_name)')
        .eq('employee_id', user.id)
        .order('changed_at', { ascending: false })
        .limit(30),
      supabase
        .from('overtime_records')
        .select('*')
        .eq('employee_id', user.id)
        .order('overtime_date', { ascending: false })
        .limit(50),
    ])

    if (profRes.data) setProfile(profRes.data)
    if (schedRes.data) setSchedules(schedRes.data as ShiftSchedule[])
    if (rotRes.data) setRotations(rotRes.data as unknown as RotationHistory[])
    if (otRes.data) setOvertimes(otRes.data as OvertimeRecord[])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0]
    setTodayStr(today)
    setSelectedCalDate(today)
    fetchMyData()
  }, [fetchMyData])

  const todayShift = schedules.find((s) => s.work_date === todayStr)
  const selectedDayShift = schedules.find((s) => s.work_date === selectedCalDate)

  const totalOtHours = overtimes.reduce((sum, o) => sum + Number(o.duration_hours), 0)
  const verifiedOtHours = overtimes
    .filter((o) => o.status === 'terverifikasi')
    .reduce((sum, o) => sum + Number(o.duration_hours), 0)
  const verifiedRatio = totalOtHours > 0 ? Math.round((verifiedOtHours / totalOtHours) * 100) : 0

  const filteredSchedules = schedules.filter((s) => (shiftFilter === 'ALL' ? true : s.shift_code === shiftFilter))

  return (
    <div className="min-h-screen bg-[#F4F7F5] pb-24 md:pb-10">
      <TopNav
        roleLabel="Portal Karyawan"
        userName={profile?.full_name || 'Karyawan'}
        userSubLabel={`${profile?.employee_code || ''} • ${profile?.department || ''}`}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as typeof activeTab)}
        onRefresh={fetchMyData}
        loading={loading}
        tabs={[
          { id: 'overview', label: 'Ringkasan', shortLabel: 'Beranda', icon: LayoutDashboard },
          { id: 'schedules', label: 'Jadwal Shift', shortLabel: 'Jadwal', icon: CalendarClock },
          { id: 'rotations', label: 'Riwayat Rotasi', shortLabel: 'Rotasi', icon: History },
          { id: 'overtimes', label: 'Catatan Lembur', shortLabel: 'Lembur', icon: Clock },
        ]}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* TAB 1: RINGKASAN & KALENDER */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* HERO: sapaan + jadwal hari ini */}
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
                {/* Sapaan */}
                <div className="lg:col-span-7 flex flex-col justify-between gap-8">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 ring-1 ring-white/10 text-xs font-semibold text-white/80">
                      <Briefcase className="h-3.5 w-3.5 text-teal-300" />
                      <span className="capitalize">{profile?.position || 'Staf Operasional'}</span> • Divisi{' '}
                      {profile?.department || '-'}
                    </span>
                    <h1 className="mt-5 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                      Halo, <span className="text-teal-300 capitalize">{profile?.full_name || 'Karyawan'}</span>
                    </h1>
                    <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-white/60">
                      Pantau jadwal shift aktif, kalender kerja bulanan, serta akumulasi lembur terverifikasi Anda.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => setActiveTab('schedules')}
                      className="group h-11 px-5 rounded-full bg-white hover:bg-teal-50 text-[#0B2926] text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                    >
                      <span>Lihat Semua Jadwal</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                    <button
                      onClick={() => setActiveTab('rotations')}
                      className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/15 ring-1 ring-white/15 text-white text-sm font-semibold transition cursor-pointer"
                    >
                      Cek Riwayat Rotasi ({rotations.length})
                    </button>
                  </div>
                </div>

                {/* Jadwal hari ini */}
                <div className="lg:col-span-5 rounded-2xl bg-white/[0.07] ring-1 ring-white/10 backdrop-blur p-5 sm:p-6 flex flex-col justify-between min-h-[220px]">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[13px] font-medium text-white/60">Jadwal Bertugas Hari Ini</span>
                    <span className="shrink-0 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-teal-300">
                      {formatDateID(todayStr, 'short')}
                    </span>
                  </div>

                  {todayShift ? (
                    <div className="my-6">
                      <p className="flex items-center gap-3 text-3xl font-extrabold tracking-tight">
                        <span
                          className={`h-3 w-3 rounded-full shrink-0 ${SHIFT_INFO[todayShift.shift_code].dot}`}
                        />
                        {SHIFT_INFO[todayShift.shift_code].label}
                      </p>
                      <p className="mt-2 text-[15px] text-teal-300 font-semibold">
                        Jam Kerja: {SHIFT_INFO[todayShift.shift_code].time} WIB
                      </p>
                    </div>
                  ) : (
                    <div className="my-6 flex items-center gap-4">
                      <div className="h-12 w-12 shrink-0 rounded-2xl bg-white/10 grid place-items-center">
                        <CalendarX2 className="h-6 w-6 text-white/60" />
                      </div>
                      <div>
                        <p className="text-lg font-bold">Tidak Ada Jadwal Shift</p>
                        <p className="mt-0.5 text-[13px] text-white/60">
                          Hari libur atau jadwal belum ditetapkan.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
                    <span>NIK: {profile?.employee_code || '-'}</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Status: Aktif
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* 3 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Total Jadwal Tercatat</span>
                  <span className="h-11 w-11 rounded-2xl bg-sky-50 text-sky-600 grid place-items-center">
                    <CalendarClock className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">{schedules.length}</span>
                  <span className="text-base font-semibold text-zinc-400">Hari</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-500 rounded-full transition-all"
                      style={{ width: `${Math.min(schedules.length * 5, 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">Distribusi Shift A, B, dan C aktif</p>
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
                  <span className="text-4xl font-extrabold tracking-tight text-zinc-900">{totalOtHours}</span>
                  <span className="text-base font-semibold text-zinc-400">Jam</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all"
                      style={{ width: `${Math.min(totalOtHours * 4, 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">{overtimes.length} sesi lembur tercatat</p>
                </div>
              </div>

              <div className={`${CARD} p-6`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-500">Lembur Terverifikasi HRD</span>
                  <span className="h-11 w-11 rounded-2xl bg-teal-50 text-teal-600 grid place-items-center">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                </div>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight text-teal-600">{verifiedOtHours}</span>
                  <span className="text-base font-semibold text-teal-600/60">Jam</span>
                </p>
                <div className="mt-4 space-y-2">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all"
                      style={{ width: `${verifiedRatio}%` }}
                    />
                  </div>
                  <p className="text-xs text-zinc-400">{verifiedRatio}% dari total jam lembur</p>
                </div>
              </div>
            </div>

            {/* Split Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className={`lg:col-span-7 ${CARD} p-6 sm:p-7 space-y-5`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-zinc-900">Daftar Jadwal Shift</h3>
                    <p className="text-[13px] text-zinc-400 mt-0.5">Filter berdasarkan pembagian waktu kerja</p>
                  </div>
                  <ShiftFilterTabs value={shiftFilter} onChange={setShiftFilter} />
                </div>

                {filteredSchedules.length === 0 ? (
                  <EmptyState
                    icon={CalendarX2}
                    title="Tidak ada jadwal shift pada filter ini"
                    description="Coba pilih filter lain atau tunggu jadwal baru dari Kepala Bagian."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {filteredSchedules.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        onClick={() => setSelectedCalDate(item.work_date)}
                        className={`p-4 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                          selectedCalDate === item.work_date
                            ? 'border-[#18181B] bg-zinc-50'
                            : 'border-slate-100 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          <span className={`h-3 w-3 rounded-full shrink-0 ${SHIFT_INFO[item.shift_code].dot}`} />
                          <div>
                            <p className="text-sm font-bold text-zinc-800">{formatDateID(item.work_date)}</p>
                            <p className="text-xs text-zinc-400 mt-0.5">{SHIFT_INFO[item.shift_code].time} WIB</p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-3 py-1 rounded-full border text-xs font-semibold ${
                            SHIFT_INFO[item.shift_code].badge
                          }`}
                        >
                          {SHIFT_INFO[item.shift_code].label}
                        </span>
                      </div>
                    ))}

                    {filteredSchedules.length > 6 && (
                      <button
                        onClick={() => setActiveTab('schedules')}
                        className="w-full pt-2 text-[13px] font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                      >
                        Lihat {filteredSchedules.length - 6} jadwal lainnya →
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className={`lg:col-span-5 ${CARD} p-6 sm:p-7 space-y-5`}>
                <div>
                  <h3 className="text-lg font-bold text-zinc-900">Kalender Kerja Bulanan</h3>
                  <p className="text-[13px] text-zinc-400 mt-0.5">Klik tanggal untuk mengecek detail shift Anda</p>
                </div>

                <ShiftCalendar
                  selectedDate={selectedCalDate}
                  onSelectDate={setSelectedCalDate}
                  events={schedules.map((s) => ({ date: s.work_date, shift_code: s.shift_code }))}
                />

                <div className="p-4 rounded-2xl bg-[#F4F7F5] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-500">Tanggal Terpilih: {formatDateID(selectedCalDate)}</p>
                    <p className="text-sm font-bold text-zinc-900 mt-1">
                      {selectedDayShift
                        ? `${SHIFT_INFO[selectedDayShift.shift_code].label} (${SHIFT_INFO[selectedDayShift.shift_code].time})`
                        : 'Tidak ada jadwal shift'}
                    </p>
                  </div>
                  {selectedDayShift && (
                    <span className="shrink-0 px-3 py-1 rounded-full bg-[#18181B] text-white text-[11px] font-bold">
                      Shift {selectedDayShift.shift_code}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: JADWAL SHIFT LENGKAP */}
        {activeTab === 'schedules' && (
          <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Seluruh Jadwal Shift Kerja</h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Daftar pembagian waktu kerja yang telah dijadwalkan
                </p>
              </div>
              <ShiftFilterTabs value={shiftFilter} onChange={setShiftFilter} />
            </div>

            {filteredSchedules.length === 0 ? (
              <EmptyState
                icon={CalendarX2}
                title="Belum ada jadwal shift yang tercatat"
                description="Jadwal akan muncul di sini setelah ditetapkan oleh Kepala Bagian."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredSchedules.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 rounded-2xl border border-slate-100 bg-[#F4F7F5]/50 hover:bg-[#F4F7F5] transition space-y-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${SHIFT_INFO[s.shift_code].dot}`} />
                      <span className="text-sm font-bold text-zinc-800">{formatDateID(s.work_date, 'short')}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                          SHIFT_INFO[s.shift_code].badge
                        }`}
                      >
                        {SHIFT_INFO[s.shift_code].label}
                      </span>
                      <span className="text-xs text-zinc-500">{SHIFT_INFO[s.shift_code].time} WIB</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: RIWAYAT ROTASI SHIFT */}
        {activeTab === 'rotations' && (
          <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
            <div>
              <h2 className="text-xl font-bold text-zinc-900">Riwayat Perubahan &amp; Rotasi Shift</h2>
              <p className="text-[13px] text-zinc-400 mt-0.5">
                Catatan transparansi penyesuaian jadwal beserta alasan perubahannya
              </p>
            </div>

            {rotations.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Belum ada riwayat perubahan jadwal shift"
                description="Setiap perubahan atau rotasi jadwal Anda akan tercatat di sini."
              />
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                      <th className="pb-3 font-semibold">Tanggal Kerja</th>
                      <th className="pb-3 font-semibold">Perubahan Shift</th>
                      <th className="pb-3 font-semibold">Alasan Perubahan</th>
                      <th className="pb-3 font-semibold">Diperbarui Oleh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rotations.map((rot) => (
                      <tr key={rot.id} className="hover:bg-[#F4F7F5]/60 transition">
                        <td className="py-4 pr-4 font-semibold text-zinc-800">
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
        )}

        {/* TAB 4: CATATAN LEMBUR */}
        {activeTab === 'overtimes' && (
          <div className={`${CARD} p-6 sm:p-7 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Rekapitulasi Jam Lembur Pribadi</h2>
                <p className="text-[13px] text-zinc-400 mt-0.5">
                  Status verifikasi HRD atas pelaksanaan lembur Anda
                </p>
              </div>
              <span className="px-4 py-2 rounded-full bg-teal-50 text-teal-700 text-xs font-bold">
                Terverifikasi: {verifiedOtHours} / {totalOtHours} Jam
              </span>
            </div>

            {overtimes.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Belum ada catatan lembur yang terdaftar"
                description="Lembur yang dicatat akan tampil di sini beserta status verifikasinya."
              />
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-zinc-400">
                      <th className="pb-3 font-semibold">Tanggal</th>
                      <th className="pb-3 font-semibold">Durasi</th>
                      <th className="pb-3 font-semibold">Keterangan Tugas</th>
                      <th className="pb-3 font-semibold">Status Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overtimes.map((ot) => (
                      <tr key={ot.id} className="hover:bg-[#F4F7F5]/60 transition">
                        <td className="py-4 pr-4 font-semibold text-zinc-800">
                          {formatDateID(ot.overtime_date, 'short')}
                        </td>
                        <td className="py-4 pr-4 font-bold text-zinc-700 whitespace-nowrap">
                          {ot.duration_hours} Jam
                        </td>
                        <td className="py-4 pr-4 text-zinc-600">{ot.reason}</td>
                        <td className="py-4">
                          {ot.status === 'terverifikasi' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold whitespace-nowrap">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Terverifikasi HRD
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold whitespace-nowrap">
                              <Hourglass className="h-3.5 w-3.5" /> Menunggu Verifikasi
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
        )}
      </main>
    </div>
  )
}