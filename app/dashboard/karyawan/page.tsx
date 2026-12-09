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
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/70 p-6 sm:p-7 flex flex-col justify-between shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F7F5] text-zinc-600 text-[11px] font-semibold">
                    <Briefcase className="h-3 w-3 text-[#0D9488]" />
                    {profile?.position || 'Staf Operasional'} • Divisi {profile?.department || '-'}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 mt-3 tracking-tight">
                    Halo, {profile?.full_name || 'Karyawan'}
                  </h1>
                  <p className="text-xs text-zinc-500 mt-1">
                    Pantau jadwal shift aktif, kalender kerja bulanan, serta akumulasi lembur terverifikasi Anda.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-5">
                  <button
                    onClick={() => setActiveTab('schedules')}
                    className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Lihat Semua Jadwal</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#2DD4BF]" />
                  </button>
                  <button
                    onClick={() => setActiveTab('rotations')}
                    className="px-4 py-2 rounded-full bg-[#F4F7F5] hover:bg-slate-200/70 text-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    Cek Riwayat Rotasi ({rotations.length})
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#18181B] text-white rounded-3xl p-6 sm:p-7 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-400">Jadwal Bertugas Hari Ini</span>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-semibold text-[#2DD4BF]">
                    {todayStr}
                  </span>
                </div>

                {todayShift ? (
                  <div className="my-4">
                    <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      {SHIFT_INFO[todayShift.shift_code].label}
                    </p>
                    <p className="text-sm text-[#2DD4BF] font-semibold mt-1">
                      Jam Kerja: {SHIFT_INFO[todayShift.shift_code].time} WIB
                    </p>
                  </div>
                ) : (
                  <div className="my-4">
                    <p className="text-xl font-bold text-zinc-200">Tidak Ada Jadwal Shift</p>
                    <p className="text-xs text-zinc-400 mt-1">Hari libur atau jadwal belum ditetapkan.</p>
                  </div>
                )}

                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>NIK: {profile?.employee_code || '-'}</span>
                  <span>Status: Aktif</span>
                </div>
              </div>
            </div>

            {/* 3 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Total Jadwal Tercatat</span>
                  <span className="h-8 w-8 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center">
                    <CalendarClock className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-zinc-900">{schedules.length} Hari</p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-sky-500 rounded-full" style={{ width: `${Math.min(schedules.length * 5, 100)}%` }} />
                  </div>
                  <p className="text-[11px] text-zinc-400">Distribusi Shift A, B, dan C aktif</p>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Total Akumulasi Lembur</span>
                  <span className="h-8 w-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-zinc-900">{totalOtHours} Jam</p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-400 rounded-full" style={{ width: `${Math.min(totalOtHours * 4, 100)}%` }} />
                  </div>
                  <p className="text-[11px] text-zinc-400">{overtimes.length} sesi lembur tercatat</p>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200/70 p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-500">Lembur Terverifikasi HRD</span>
                  <span className="h-8 w-8 rounded-full bg-teal-50 text-[#0D9488] flex items-center justify-center">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-3xl font-extrabold text-[#0D9488]">{verifiedOtHours} Jam</p>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#0D9488] rounded-full transition-all" style={{ width: `${verifiedRatio}%` }} />
                  </div>
                  <p className="text-[11px] text-zinc-400">{verifiedRatio}% dari total jam lembur</p>
                </div>
              </div>
            </div>

            {/* Split Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-zinc-900">Daftar Jadwal Shift</h3>
                    <p className="text-xs text-zinc-400">Filter berdasarkan pembagian waktu kerja</p>
                  </div>

                  <div className="flex items-center gap-1 bg-[#F4F7F5] p-1 rounded-full">
                    {(['ALL', 'A', 'B', 'C'] as const).map((code) => (
                      <button
                        key={code}
                        onClick={() => setShiftFilter(code)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                          shiftFilter === code
                            ? 'bg-[#18181B] text-white'
                            : 'text-zinc-500 hover:text-zinc-900'
                        }`}
                      >
                        {code === 'ALL' ? 'Semua' : `Shift ${code}`}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredSchedules.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-400">
                    Tidak ada jadwal shift pada filter ini.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredSchedules.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        onClick={() => setSelectedCalDate(item.work_date)}
                        className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                          selectedCalDate === item.work_date
                            ? 'border-[#18181B] bg-zinc-50/80'
                            : 'border-slate-100 hover:border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`h-2.5 w-2.5 rounded-full ${SHIFT_INFO[item.shift_code].dot}`} />
                          <div>
                            <p className="text-xs font-bold text-zinc-800">{item.work_date}</p>
                            <p className="text-[11px] text-zinc-400">{SHIFT_INFO[item.shift_code].time} WIB</p>
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full border text-[11px] font-semibold ${
                            SHIFT_INFO[item.shift_code].badge
                          }`}
                        >
                          {SHIFT_INFO[item.shift_code].label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
                <div>
                  <h3 className="text-base font-bold text-zinc-900">Kalender Kerja Bulanan</h3>
                  <p className="text-xs text-zinc-400">Klik tanggal untuk mengecek detail shift Anda</p>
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
                      {selectedDayShift
                        ? `${SHIFT_INFO[selectedDayShift.shift_code].label} (${SHIFT_INFO[selectedDayShift.shift_code].time})`
                        : 'Tidak ada jadwal shift'}
                    </p>
                  </div>
                  {selectedDayShift && (
                    <span className="px-2.5 py-1 rounded-full bg-[#18181B] text-white text-[10px] font-bold">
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
          <div className="bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">Seluruh Jadwal Shift Kerja</h2>
                <p className="text-xs text-zinc-400">Daftar pembagian waktu kerja yang telah dijadwalkan</p>
              </div>
              <div className="flex items-center gap-1 bg-[#F4F7F5] p-1 rounded-full">
                {(['ALL', 'A', 'B', 'C'] as const).map((code) => (
                  <button
                    key={code}
                    onClick={() => setShiftFilter(code)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      shiftFilter === code ? 'bg-[#18181B] text-white' : 'text-zinc-500'
                    }`}
                  >
                    {code === 'ALL' ? 'Semua' : `Shift ${code}`}
                  </button>
                ))}
              </div>
            </div>

            {filteredSchedules.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">Belum ada jadwal shift yang tercatat.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredSchedules.map((s) => (
                  <div key={s.id} className="p-4 rounded-2xl border border-slate-100 bg-[#F4F7F5]/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-800">{s.work_date}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                          SHIFT_INFO[s.shift_code].badge
                        }`}
                      >
                        {SHIFT_INFO[s.shift_code].label}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">Jam Operasional: {SHIFT_INFO[s.shift_code].time} WIB</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: RIWAYAT ROTASI SHIFT */}
        {activeTab === 'rotations' && (
          <div className="bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
            <div>
              <h2 className="text-lg font-bold text-zinc-900">Riwayat Perubahan &amp; Rotasi Shift</h2>
              <p className="text-xs text-zinc-400">Catatan transparansi penyesuaian jadwal beserta alasan perubahannya</p>
            </div>

            {rotations.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">Belum ada riwayat perubahan jadwal shift.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-zinc-400">
                      <th className="pb-3 font-medium">Tanggal Kerja</th>
                      <th className="pb-3 font-medium">Perubahan Shift</th>
                      <th className="pb-3 font-medium">Alasan Perubahan</th>
                      <th className="pb-3 font-medium">Diperbarui Oleh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rotations.map((rot) => (
                      <tr key={rot.id}>
                        <td className="py-3.5 font-semibold text-zinc-800">{rot.work_date}</td>
                        <td className="py-3.5">
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-zinc-600 font-semibold">
                            {rot.previous_shift ? `Shift ${rot.previous_shift}` : 'Jadwal Baru'}
                          </span>
                          <span className="mx-1.5 text-zinc-400">→</span>
                          <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 font-semibold">
                            Shift {rot.new_shift}
                          </span>
                        </td>
                        <td className="py-3.5 text-zinc-600 max-w-xs">
                          {rot.reason ? (
                            rot.reason
                          ) : (
                            <span className="text-zinc-400 italic">
                              {rot.previous_shift ? 'Tidak ada keterangan' : 'Penjadwalan awal'}
                            </span>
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
        )}

        {/* TAB 4: CATATAN LEMBUR */}
        {activeTab === 'overtimes' && (
          <div className="bg-white rounded-3xl border border-slate-200/70 p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">Rekapitulasi Jam Lembur Pribadi</h2>
                <p className="text-xs text-zinc-400">Status verifikasi HRD atas pelaksanaan lembur Anda</p>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-teal-50 text-teal-700 text-xs font-bold">
                Terverifikasi: {verifiedOtHours} / {totalOtHours} Jam
              </span>
            </div>

            {overtimes.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">Belum ada catatan lembur yang terdaftar.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-zinc-400">
                      <th className="pb-3 font-medium">Tanggal</th>
                      <th className="pb-3 font-medium">Durasi</th>
                      <th className="pb-3 font-medium">Keterangan Tugas</th>
                      <th className="pb-3 font-medium">Status Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overtimes.map((ot) => (
                      <tr key={ot.id}>
                        <td className="py-3.5 font-semibold text-zinc-800">{ot.overtime_date}</td>
                        <td className="py-3.5 font-bold text-zinc-700">{ot.duration_hours} Jam</td>
                        <td className="py-3.5 text-zinc-600">{ot.reason}</td>
                        <td className="py-3.5">
                          {ot.status === 'terverifikasi' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Terverifikasi HRD
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-semibold">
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