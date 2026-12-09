'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

// Domain cadangan jika akun dibuat memakai pola username@shiftwise.com
const FALLBACK_DOMAIN = '@shiftwise.com'

export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg(null)

    try {
      const cleanInput = identifier.trim().toLowerCase()
      let targetEmail = cleanInput

      // Jika input tidak mengandung '@', perlakukan sebagai username
      if (!cleanInput.includes('@')) {
        // 1. Cari email lewat fungsi RPC (tetap jalan meski RLS tabel profiles ketat)
        const { data: rpcEmail } = await supabase.rpc('get_email_by_username', {
          p_username: cleanInput,
        })

        if (typeof rpcEmail === 'string' && rpcEmail.includes('@')) {
          targetEmail = rpcEmail
        } else {
          // 2. Cari langsung di kolom username & email pada tabel profiles
          const { data: profileData } = await supabase
            .from('profiles')
            .select('email')
            .ilike('username', cleanInput)
            .maybeSingle()

          if (profileData?.email) {
            targetEmail = profileData.email
          } else {
            // 3. Fallback ke format domain standar
            targetEmail = `${cleanInput}${FALLBACK_DOMAIN}`
          }
        }
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password,
      })

      if (error) {
        setErrorMsg('Email/username atau kata sandi tidak sesuai. Silakan periksa kembali.')
        setLoading(false)
        return
      }

      if (data.user) {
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

  const inputClass =
    'w-full h-12 rounded-xl bg-white border border-zinc-300 text-[15px] text-zinc-900 placeholder:text-zinc-400 ' +
    'hover:border-zinc-400 focus:outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/15 transition'

  return (
    <main className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* ===== PANEL KIRI: BRAND (hanya desktop) ===== */}
      <aside className="relative hidden lg:flex flex-col overflow-hidden bg-[#0B2926] text-white p-12 xl:p-16">
        {/* dekorasi latar */}
        <div className="pointer-events-none absolute -top-32 -right-32 h-[28rem] w-[28rem] rounded-full bg-teal-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-[26rem] w-[26rem] rounded-full bg-emerald-400/10 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />

        {/* logo */}
        <div className="relative flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl overflow-hidden bg-white/10 ring-1 ring-white/15">
            <img src="/logo.png" alt="Logo SHIFTWISE" className="h-full w-full object-cover" />
          </div>
          <span className="text-lg font-extrabold tracking-tight">
            SHIFT<span className="text-teal-300">WISE</span>
          </span>
        </div>

        {/* headline (rata tengah vertikal) */}
        <div className="relative my-auto">
          <h2 className="text-4xl xl:text-5xl font-extrabold tracking-tight leading-[1.1]">
            Atur shift.
            <br />
            <span className="text-teal-300">Maksimalkan waktumu.</span>
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/60">
            Pantau jadwal kerja, rotasi shift, dan verifikasi lembur secara real-time dalam satu platform.
          </p>
        </div>
      </aside>

      {/* ===== PANEL KANAN: FORM ===== */}
      <section className="flex items-center justify-center px-6 py-12 sm:px-10 bg-[#FAFBFA]">
        <div className="w-full max-w-[400px]">
          {/* logo untuk mobile */}
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <div className="h-10 w-10 rounded-xl overflow-hidden bg-[#778B69] shrink-0">
              <img src="/logo.png" alt="Logo SHIFTWISE" className="h-full w-full object-cover" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-zinc-900">
                SHIFT<span className="text-teal-600">WISE</span>
              </span>
              <p className="text-[11px] text-zinc-500 font-medium">Manajemen Shift &amp; Lembur</p>
            </div>
          </div>

          <h1 className="text-[28px] font-extrabold tracking-tight text-zinc-900">
            Selamat datang kembali
          </h1>
          <p className="mt-2 text-sm text-zinc-500 leading-relaxed">
            Masuk dengan email atau username untuk melihat jadwal shift dan lembur Anda.
          </p>

          {/* Notifikasi Error */}
          {errorMsg && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-[13px] font-medium text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Form Autentikasi */}
          <form onSubmit={handleLogin} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="identifier"
                className="block text-[13px] font-semibold text-zinc-800 mb-2"
              >
                Email atau Username
              </label>
              <div className="relative">
                <User className="h-[18px] w-[18px] text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Username atau Email"
                  className={`${inputClass} pl-11 pr-4`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-[13px] font-semibold text-zinc-800 mb-2"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="h-[18px] w-[18px] text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className={`${inputClass} pl-11 pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 grid place-items-center rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-[18px] w-[18px]" />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="group w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white text-[15px] font-semibold shadow-sm shadow-teal-900/20 transition cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-600/30"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memverifikasi Akun...</span>
                </>
              ) : (
                <>
                  <span>Masuk ke Dashboard</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}