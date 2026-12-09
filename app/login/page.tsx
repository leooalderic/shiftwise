'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Clock,
  CalendarCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react'
// Sesuaikan import client Supabase Anda jika berbeda:
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg(null)

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        setErrorMsg('Email atau kata sandi tidak sesuai. Silakan periksa kembali.')
        setLoading(false)
        return
      }

      if (data.user) {
        // Cek role user di tabel profiles / users (sesuaikan nama tabel Anda)
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single()

        const role = profile?.role?.toLowerCase()
        if (role === 'admin' || role === 'hrd') {
          router.push('/dashboard/admin')
        } else if (role === 'kabag') {
          router.push('/dashboard/kabag')
        } else {
          router.push('/dashboard/karyawan')
        }
        router.refresh()
      }
    } catch {
      setErrorMsg('Terjadi gangguan koneksi. Silakan coba beberapa saat lagi.')
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* KARTU UTAMA: FORM LOGIN (7 Kolom) */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.06)] p-6 sm:p-9 flex flex-col justify-between">
          <div>
            {/* Brand Header */}
            <div className="flex items-center justify-between gap-3 mb-8">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl overflow-hidden shadow-xs shrink-0 bg-[#778B69]">
                  <img
                    src="/logo.png"
                    alt="Logo SHIFTWISE"
                    className="h-full w-full object-cover scale-[1.08]"
                  />
                </div>
                <div>
                  <span className="text-lg font-extrabold tracking-tight text-zinc-900">
                    SHIFT<span className="text-[#0D9488]">WISE</span>
                  </span>
                  <p className="text-[11px] text-zinc-400 font-medium">
                    Manajemen Shift &amp; Lembur
                  </p>
                </div>
              </div>

              <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200/80 text-[11px] font-semibold text-[#0D9488]">
                Portal Masuk
              </span>
            </div>

            {/* Judul Sambutan */}
            <div className="mb-6">
              <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-zinc-900">
                Selamat Datang Kembali
              </h1>
              <p className="text-sm text-zinc-500 mt-1">
                Masuk menggunakan akun terdaftar untuk mengakses jadwal shift dan rekap lembur.
              </p>
            </div>

            {/* Notifikasi Error */}
            {errorMsg && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200/80 px-4 py-3 text-xs font-medium text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Form Autentikasi */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-semibold text-zinc-700 mb-1.5"
                >
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@gmail.com"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#F4F7F5]/60 border border-slate-200/90 text-sm text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:border-[#0D9488] focus:ring-4 focus:ring-teal-500/10 transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-zinc-700 mb-1.5"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-10 pr-11 py-3 rounded-2xl bg-[#F4F7F5]/60 border border-slate-200/90 text-sm text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:border-[#0D9488] focus:ring-4 focus:ring-teal-500/10 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#18181B] hover:bg-zinc-800 disabled:opacity-60 text-white text-sm font-semibold py-3.5 px-5 shadow-xs transition-all cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#2DD4BF]" />
                    <span>Memverifikasi Akun...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke Dashboard</span>
                    <ArrowRight className="h-4 w-4 text-[#2DD4BF]" />
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-[11px] text-zinc-400 mt-8 pt-4 border-t border-slate-100">
            Kendala akses akun? Hubungi Admin / HRD untuk pengaturan ulang kredensial.
          </p>
        </section>

        {/* KOLOM KANAN: BENTO INFO CARDS (5 Kolom) */}
        <aside className="lg:col-span-5 flex flex-col gap-5">
          {/* Kartu Gelap Charcoal (Serasi dengan kartu ringkasan dashboard) */}
          <div className="bg-[#18181B] text-white rounded-3xl p-6 sm:p-7 flex-1 flex flex-col justify-between shadow-sm">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#2DD4BF] text-[11px] font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" />
                Sistem Terpadu
              </span>
              <h2 className="text-xl font-bold tracking-tight mt-4 leading-snug">
                Atur Shift. Maksimalkan Waktumu.
              </h2>
              <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                Pantau jadwal kerja harian, riwayat rotasi shift, dan verifikasi jam lembur secara real-time dalam satu platform.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-white/10 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/5 p-3.5">
                <CalendarCheck className="h-4 w-4 text-[#2DD4BF] mb-1.5" />
                <p className="text-xs font-semibold text-white">Jadwal &amp; Rotasi</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">Sinkron lintas divisi</p>
              </div>
              <div className="rounded-2xl bg-white/5 p-3.5">
                <Clock className="h-4 w-4 text-[#2DD4BF] mb-1.5" />
                <p className="text-xs font-semibold text-white">Rekap Lembur</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">Verifikasi berjenjang</p>
              </div>
            </div>
          </div>

          {/* Kartu Putih Bawah: Akses Peran */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6">
            <p className="text-xs font-bold text-zinc-800 mb-3">Akses Otomatis Sesuai Peran</p>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-[#F4F7F5]">
                <span className="font-semibold text-zinc-700">Admin / HRD</span>
                <span className="text-[11px] text-[#0D9488] font-medium">Kontrol &amp; Laporan</span>
              </div>
              <div className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-[#F4F7F5]">
                <span className="font-semibold text-zinc-700">Kepala Bagian</span>
                <span className="text-[11px] text-[#0D9488] font-medium">Penjadwalan &amp; Lembur</span>
              </div>
              <div className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-[#F4F7F5]">
                <span className="font-semibold text-zinc-700">Karyawan</span>
                <span className="text-[11px] text-[#0D9488] font-medium">Jadwal &amp; Riwayat Pribadi</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  )
}