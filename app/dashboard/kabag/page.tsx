'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  Clock,
  RefreshCw,
  Trash2,
  Building2,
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

const SHIFT_INFO: Record<ShiftCode, { label: string; time: string; badge: string }> = {
  A: { label: 'Shift A (Pagi)', time: '07:00 - 15:00', badge: 'bg-sky-100 text-sky-700 border-sky-200' },
  B: { label: 'Shift B (Siang)', time: '15:00 - 23:00', badge: 'bg-amber-100 text-amber-700 border-amber-200' },
  C: { label: 'Shift C (Malam)', time: '23:00 - 07:00', badge: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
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
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [shiftForm, setShiftForm] = useState({
    employee_id: '',
    work_date: '',
    shift_code: 'A' as ShiftCode,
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

    // Ambil anggota dalam departemen yang sama dengan Kepala Bagian
    const { data: members } = await supabase
      .from('profiles')
      .select('*')
      .eq('department', me.department)
      .order('employee_code', { ascending: true })

    const deptMembers = members || []
    setTeamMembers(deptMembers)

    const defaultTarget = deptMembers.find((m) => m.role === 'karyawan') || deptMembers[0]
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
    setShiftForm((prev) => ({ ...prev, work_date: prev.work_date || today }))
    setOtForm((prev) => ({ ...prev, overtime_date: prev.overtime_date || today }))
    fetchDepartmentData()
  }, [fetchDepartmentData])

  // Simpan / Rotasi Jadwal Shift Departemen
  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault()
    if (!shiftForm.employee_id || !shiftForm.work_date) return
    setSubmittingShift(true)

    const { error } = await supabase.from('shift_schedules').upsert(
      {
        employee_id: shiftForm.employee_id,
        work_date: shiftForm.work_date,
        shift_code: shiftForm.shift_code,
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
    showToast('success', 'Jadwal shift tim berhasil disimpan & tercatat di log rotasi.')
    fetchDepartmentData()
  }

  async function handleDeleteSchedule(id: string) {
    const { error } = await supabase.from('shift_schedules').delete().eq('id', id)
    if (error) {
      showToast('error', error.message)
      return
    }
    showToast('success', 'Jadwal shift dihapus.')
    fetchDepartmentData()
  }

  // Catat Lembur Anggota Tim (Status: tercatat -> menunggu verifikasi HRD)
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

  const todayShifts = todayStr ? schedules.filter((s) => s.work_date === todayStr) : []
  const totalDeptOtHours = overtimes.reduce((sum, o) => sum + Number(o.duration_hours), 0)

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar Kepala Bagian */}
      <aside className="w-full md:w-64 bg-[#1E3356] text-white flex flex-col justify-between p-5 shrink-0">
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">
              <span className="text-[#2DD4BF]">SHIFT</span>WISE
            </h1>
            <p className="text-[11px] text-amber-300 font-medium mt-0.5">
              Panel Kepala Bagian • {currentUser?.department || 'Departemen'}
            </p>
          </div>

          <nav className="space-y-1.5">
            {[
              { id: 'overview', label: 'Ringkasan Departemen', icon: LayoutDashboard },
              { id: 'schedules', label: 'Atur & Rotasi Shift', icon: CalendarClock },
              { id: 'overtimes', label: 'Catat Lembur Tim', icon: Clock },
              { id: 'team', label: 'Anggota Departemen', icon: Users },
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
            <p className="text-xs font-semibold text-white truncate">{currentUser?.full_name || 'Kepala Bagian'}</p>
            <p className="text-[11px] text-teal-300">{currentUser?.position || 'Supervisor'}</p>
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

        {/* TAB 1: RINGKASAN DEPARTEMEN */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  Operasional Departemen {currentUser?.department}
                </h2>
                <p className="text-xs text-slate-500">Pemantauan jadwal shift dan aktivitas lembur anggota tim</p>
              </div>
              <button
                onClick={fetchDepartmentData}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Anggota Departemen</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{teamMembers.length} Orang</p>
                <p className="text-[11px] text-teal-600 mt-1 flex items-center gap-1">
                  <Building2 className="h-3 w-3" /> Divisi {currentUser?.department}
                </p>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Bertugas Hari Ini</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{todayShifts.length} Jadwal</p>
                <p className="text-[11px] text-sky-600 mt-1">{todayStr || 'Memuat tanggal...'}</p>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-500">Total Lembur Departemen</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{totalDeptOtHours} Jam</p>
                <p className="text-[11px] text-amber-600 mt-1">{overtimes.length} pengajuan tercatat</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-800">Riwayat Rotasi Shift Tim</h3>
              {rotations.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada perubahan rotasi jadwal pada departemen ini.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400">
                        <th className="pb-2.5 font-medium">Karyawan</th>
                        <th className="pb-2.5 font-medium">Tanggal</th>
                        <th className="pb-2.5 font-medium">Rotasi Shift</th>
                        <th className="pb-2.5 font-medium">Diatur Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rotations.slice(0, 8).map((rot) => (
                        <tr key={rot.id}>
                          <td className="py-2.5 font-medium text-slate-700">
                            {rot.employee?.full_name} ({rot.employee?.employee_code})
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

        {/* TAB 2: ATUR & ROTASI SHIFT */}
        {activeTab === 'schedules' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Jadwal &amp; Rotasi Shift Tim</h2>
              <p className="text-xs text-slate-500">Atur pembagian Shift A, B, atau C untuk anggota departemen Anda</p>
            </div>

            <form
              onSubmit={handleSaveSchedule}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Anggota Tim</label>
                <select
                  value={shiftForm.employee_id}
                  onChange={(e) => setShiftForm({ ...shiftForm, employee_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.employee_code} - {m.full_name}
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
                <label className="text-xs font-medium text-slate-600">Shift</label>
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

              <button
                type="submit"
                disabled={submittingShift}
                className="py-2.5 px-4 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                {submittingShift ? 'Menyimpan...' : 'Terapkan Shift'}
              </button>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">Tanggal</th>
                    <th className="pb-3 font-medium">Karyawan</th>
                    <th className="pb-3 font-medium">Shift Aktif</th>
                    <th className="pb-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schedules.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400">
                        Belum ada jadwal shift untuk departemen ini.
                      </td>
                    </tr>
                  ) : (
                    schedules.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3 font-medium text-slate-700">{item.work_date}</td>
                        <td className="py-3 font-semibold text-slate-800">
                          {item.profiles?.full_name} ({item.profiles?.employee_code})
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                              SHIFT_INFO[item.shift_code].badge
                            }`}
                          >
                            {SHIFT_INFO[item.shift_code].label} ({SHIFT_INFO[item.shift_code].time})
                          </span>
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
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CATAT LEMBUR TIM */}
        {activeTab === 'overtimes' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Pencatatan Lembur Tim</h2>
              <p className="text-xs text-slate-500">
                Catat jam lembur anggota tim; data otomatis diteruskan ke Admin/HRD untuk verifikasi
              </p>
            </div>

            <form
              onSubmit={handleAddOvertime}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-end"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Anggota Tim</label>
                <select
                  value={otForm.employee_id}
                  onChange={(e) => setOtForm({ ...otForm, employee_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.employee_code} - {m.full_name}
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
                <label className="text-xs font-medium text-slate-600">Alasan / Tugas Lembur</label>
                <input
                  type="text"
                  value={otForm.reason}
                  onChange={(e) => setOtForm({ ...otForm, reason: e.target.value })}
                  placeholder="Contoh: Penyelesaian batch produksi"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submittingOt}
                className="py-2.5 px-4 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                {submittingOt ? 'Menyimpan...' : 'Kirim Catatan'}
              </button>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">Tanggal</th>
                    <th className="pb-3 font-medium">Karyawan</th>
                    <th className="pb-3 font-medium">Durasi</th>
                    <th className="pb-3 font-medium">Keterangan</th>
                    <th className="pb-3 font-medium">Status HRD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overtimes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        Belum ada catatan lembur untuk departemen ini.
                      </td>
                    </tr>
                  ) : (
                    overtimes.map((ot) => (
                      <tr key={ot.id}>
                        <td className="py-3 font-medium text-slate-700">{ot.overtime_date}</td>
                        <td className="py-3 font-semibold text-slate-800">{ot.profiles?.full_name}</td>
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
                            {ot.status === 'terverifikasi' ? 'Terverifikasi HRD' : 'Menunggu HRD'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: DAFTAR ANGGOTA DEPARTEMEN */}
        {activeTab === 'team' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Anggota Departemen {currentUser?.department}</h2>
              <p className="text-xs text-slate-500">Daftar personel aktif di bawah koordinasi Anda</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-medium">NIK</th>
                    <th className="pb-3 font-medium">Nama Lengkap</th>
                    <th className="pb-3 font-medium">Jabatan</th>
                    <th className="pb-3 font-medium">Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamMembers.map((member) => (
                    <tr key={member.id}>
                      <td className="py-3 font-semibold text-slate-700">{member.employee_code}</td>
                      <td className="py-3 font-semibold text-slate-800">{member.full_name}</td>
                      <td className="py-3 text-slate-600">{member.position}</td>
                      <td className="py-3 text-slate-500">{member.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}