'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  LayoutDashboard,
  CalendarClock,
  History,
  Clock,
  UserCheck,
  RefreshCw,
  CheckCircle2,
  Hourglass,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { LogoutButton } from '@/components/shared/logout-button'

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

const SHIFT_INFO: Record<ShiftCode, { label: string; time: string; badge: string }> = {
  A: { label: 'Shift A (Pagi)', time: '07:00 - 15:00', badge: 'bg-sky-100 text-sky-700 border-sky-200' },
  B: { label: 'Shift B (Siang)', time: '15:00 - 23:00', badge: 'bg-amber-100 text-amber-700 border-amber-200' },
  C: { label: 'Shift C (Malam)', time: '23:00 - 07:00', badge: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
}

export default function KaryawanDashboardPage() {
  const supabase = createClient()

  const [activeTab, setActiveTab] = useState<'overview' | 'schedules' | 'rotations' | 'overtimes'>('overview')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [schedules, setSchedules] = useState<ShiftSchedule[]>([])
  const [rotations, setRotations] = useState<RotationHistory[]>([])
  const [overtimes, setOvertimes] = useState<OvertimeRecord[]>([])
  const [todayStr, setTodayStr] = useState('')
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
        .order('work_date', { ascending: false })
        .limit(60),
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
        .limit(60),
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
    fetchMyData()
  }, [fetchMyData])

  const todaySchedule = todayStr ? schedules.find((s) => s.work_date === todayStr) : undefined
  const upcomingSchedules = todayStr ? schedules.filter((s) => s.work_date >= todayStr) : []
  const totalOvertimeHours = overtimes.reduce((sum, o) => sum + Number(o.duration_hours), 0)
  const verifiedOvertimeHours = overtimes
    .filter((o) => o.status === 'terverifikasi')
    .reduce((sum, o) => sum + Number(o.duration_hours), 0)

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar Karyawan */}
      <aside className="w-full md:w-64 bg-[#1E3356] text-white flex flex-col justify-between p-5 shrink-0">
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">
              <span className="text-[#2DD4BF]">SHIFT</span>WISE
            </h1>
            <p className="text-[11px] text-teal-300 font-medium mt-0.5">Portal Karyawan</p>
          </div>

          <nav className="space-y-1.5">
            {[
              { id: 'overview', label: 'Ringkasan Saya', icon: LayoutDashboard },
              { id: 'schedules', label: 'Jadwal Shift Saya', icon: CalendarClock },
              { id: 'rotations', label: 'Riwayat Rotasi Shift', icon: History },
              { id: 'overtimes', label: 'Rekap Lembur Saya', icon: Clock },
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
            <p className="text-xs font-semibold text-white truncate">{profile?.full_name || 'Karyawan'}</p>
            <p className="text-[11px] text-teal-300">
              {profile?.employee_code} • {profile?.department}
            </p>
          </div>
          <LogoutButton className="w-full bg-white/10 hover:bg-red-500/80 text-white justify-center" />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-8 space-y-6 overflow-y-auto">
        {/* TAB 1: RINGKASAN SAYA */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  Selamat datang, {profile?.full_name || 'Karyawan'}
                </h2>
                <p className="text-xs text-slate-500">
                  {profile?.position} — Departemen {profile?.department} ({profile?.email})
                </p>
              </div>
              <button
                onClick={fetchMyData}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Shift Hari Ini ({todayStr || '-'})</p>
                {todaySchedule ? (
                  <>
                    <p className="text-xl font-bold text-slate-800 mt-1">
                      {SHIFT_INFO[todaySchedule.shift_code].label}
                    </p>
                    <p className="text-[11px] text-teal-600 font-medium mt-1">
                      Jam Kerja: {SHIFT_INFO[todaySchedule.shift_code].time}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xl font-bold text-slate-400 mt-1">Tidak Ada Shift</p>
                    <p className="text-[11px] text-slate-400 mt-1">Belum dijadwalkan hari ini</p>
                  </>
                )}
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Total Jam Lembur</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{totalOvertimeHours} Jam</p>
                <p className="text-[11px] text-emerald-600 mt-1">
                  {verifiedOvertimeHours} jam telah terverifikasi HRD
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Identitas Karyawan</p>
                <p className="text-lg font-bold text-slate-800 mt-1">{profile?.employee_code || '-'}</p>
                <p className="text-[11px] text-sky-600 mt-1 flex items-center gap-1">
                  <UserCheck className="h-3 w-3" /> Akun Aktif ({profile?.username})
                </p>
              </div>
            </div>

            {/* Jadwal Aktif & Mendatang */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-800">Jadwal Shift Aktif &amp; Mendatang</h3>
              {upcomingSchedules.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada jadwal shift aktif atau mendatang untuk Anda.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400">
                        <th className="pb-2.5 font-medium">Tanggal</th>
                        <th className="pb-2.5 font-medium">Kode Shift</th>
                        <th className="pb-2.5 font-medium">Jam Kerja</th>
                        <th className="pb-2.5 font-medium">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {upcomingSchedules.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 font-semibold text-slate-700">{item.work_date}</td>
                          <td className="py-2.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                                SHIFT_INFO[item.shift_code].badge
                              }`}
                            >
                              {SHIFT_INFO[item.shift_code].label}
                            </span>
                          </td>
                          <td className="py-2.5 text-slate-600">{SHIFT_INFO[item.shift_code].time}</td>
                          <td className="py-2.5">
                            {item.work_date === todayStr ? (
                              <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 text-[11px] font-semibold">
                                Hari Ini
                              </span>
                            ) : (
                              <span className="text-slate-400">Terjadwal</span>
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

        {/* TAB 2: SEMUA JADWAL SHIFT SAYA */}
        {activeTab === 'schedules' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Daftar Jadwal Shift Saya</h2>
              <p className="text-xs text-slate-500">Seluruh jadwal pembagian Shift A, B, dan C yang ditetapkan untuk Anda</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">Tanggal Kerja</th>
                    <th className="pb-3 font-medium">Shift</th>
                    <th className="pb-3 font-medium">Jam Operasional</th>
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schedules.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        Belum ada data jadwal shift.
                      </td>
                    </tr>
                  ) : (
                    schedules.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 font-semibold text-slate-700">{s.work_date}</td>
                        <td className="py-3">
                          <span
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                              SHIFT_INFO[s.shift_code].badge
                            }`}
                          >
                            {SHIFT_INFO[s.shift_code].label}
                          </span>
                        </td>
                        <td className="py-3 text-slate-600">{SHIFT_INFO[s.shift_code].time}</td>
                        <td className="py-3">
                          {todayStr && s.work_date < todayStr ? (
                            <span className="text-slate-400">Selesai</span>
                          ) : s.work_date === todayStr ? (
                            <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 font-semibold text-[11px]">
                              Berlangsung Hari Ini
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 font-semibold text-[11px]">
                              Mendatang
                            </span>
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

        {/* TAB 3: RIWAYAT ROTASI SHIFT */}
        {activeTab === 'rotations' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Riwayat Rotasi Shift Saya</h2>
              <p className="text-xs text-slate-500">Catatan perubahan jadwal shift yang dilakukan oleh Kepala Bagian atau HRD</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">Tanggal Kerja</th>
                    <th className="pb-3 font-medium">Perubahan Shift</th>
                    <th className="pb-3 font-medium">Alasan Perubahan</th>
                    <th className="pb-3 font-medium">Diatur Oleh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rotations.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        Belum ada riwayat rotasi jadwal untuk akun Anda.
                      </td>
                    </tr>
                  ) : (
                    rotations.map((rot) => (
                      <tr key={rot.id}>
                        <td className="py-3 font-semibold text-slate-700">{rot.work_date}</td>
                        <td className="py-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                            {rot.previous_shift ? `Shift ${rot.previous_shift}` : 'Penjadwalan Awal'}
                          </span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-700 font-semibold">
                            Shift {rot.new_shift}
                          </span>
                        </td>
                        <td className="py-3 text-slate-600 max-w-xs">
                          {rot.reason ? (
                            rot.reason
                          ) : (
                            <span className="text-slate-400 italic">
                              {rot.previous_shift ? 'Tidak ada keterangan' : 'Penjadwalan awal'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-slate-600">{rot.changer?.full_name || 'Admin / Kabag'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: REKAP LEMBUR SAYA */}
        {activeTab === 'overtimes' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Rekap Jam Lembur Saya</h2>
              <p className="text-xs text-slate-500">Riwayat jam lembur yang telah dicatat dan status verifikasinya oleh HRD</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">Tanggal Lembur</th>
                    <th className="pb-3 font-medium">Durasi</th>
                    <th className="pb-3 font-medium">Keterangan Tugas</th>
                    <th className="pb-3 font-medium">Status Verifikasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overtimes.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        Belum ada catatan lembur untuk akun Anda.
                      </td>
                    </tr>
                  ) : (
                    overtimes.map((ot) => (
                      <tr key={ot.id}>
                        <td className="py-3 font-semibold text-slate-700">{ot.overtime_date}</td>
                        <td className="py-3 font-bold text-slate-800">{ot.duration_hours} Jam</td>
                        <td className="py-3 text-slate-600">{ot.reason}</td>
                        <td className="py-3">
                          {ot.status === 'terverifikasi' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Terverifikasi HRD
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 text-[11px] font-semibold">
                              <Hourglass className="h-3.5 w-3.5" /> Menunggu Verifikasi HRD
                            </span>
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
      </main>
    </div>
  )
}