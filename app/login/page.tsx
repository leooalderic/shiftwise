'use client'

import { useState } from 'react'
import { Eye, EyeOff, Monitor, Trophy, Check, Sparkles } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!username.trim() || !password.trim()) {
      setError('Username dan password wajib diisi.')
      return
    }

    setLoading(true)
    const supabase = createClient()

    try {
      let emailToLogin = username.trim()

      // Jika input berupa username, ambil email lewat fungsi RPC
      if (!emailToLogin.includes('@')) {
        const { data: resolvedEmail, error: rpcError } = await supabase.rpc(
          'get_email_by_username',
          { p_username: emailToLogin }
        )

        if (rpcError) {
          setError(`Gagal memeriksa username: ${rpcError.message}`)
          setLoading(false)
          return
        }

        if (!resolvedEmail) {
          setError('Username tidak ditemukan.')
          setLoading(false)
          return
        }
        emailToLogin = resolvedEmail
      }

      // Login ke Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: emailToLogin,
        password,
      })

      if (authError || !authData.user) {
        setError('Username atau password salah.')
        setLoading(false)
        return
      }

      // Ambil role pengguna dari tabel profiles
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', authData.user.id)
        .single()

      if (profileError || !profile) {
        setError('Profil pengguna belum terdaftar di database.')
        setLoading(false)
        return
      }

      // Navigasi penuh agar cookie sesi langsung terbaca middleware
      if (profile.role === 'admin_hrd') {
        window.location.href = '/dashboard/admin'
      } else if (profile.role === 'kepala_bagian') {
        window.location.href = '/dashboard/kabag'
      } else {
        window.location.href = '/dashboard/karyawan'
      }
    } catch {
      setError('Terjadi kesalahan koneksi ke server.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#1E3356] flex items-center justify-center p-6">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
        {/* Panel Kiri: Informasi Sistem */}
        <div className="text-white space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#134E4A]/80 border border-teal-500/30 text-teal-300 text-xs font-semibold tracking-wide">
            <Sparkles className="h-3.5 w-3.5" />
            INTEGRATED WORKFORCE MANAGEMENT
          </div>

          <h1 className="text-4xl sm:text-5xl font-bold leading-tight">
            Smart Shift &amp; Overtime Management System
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-md">
            Satu platform terpadu untuk pengaturan rotasi jadwal kerja dan monitoring jam lembur karyawan.
          </p>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 max-w-md">
            <div className="flex flex-col items-center gap-2">
              <div className="h-12 w-12 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300">
                <Monitor className="h-6 w-6" />
              </div>
              <span className="text-xs text-slate-300">Shift Management</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="h-14 w-14 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                <Trophy className="h-7 w-7" />
              </div>
              <span className="text-xs font-semibold text-amber-300">Kinerja Tim</span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="px-3 py-1.5 rounded-lg bg-teal-600/40 border border-teal-400/30 text-teal-100 flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" /> Jadwal Shift A, B, C
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-teal-600/40 border border-teal-400/30 text-teal-100 flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" /> Rekap Lembur Otomatis
              </div>
            </div>
          </div>
        </div>

        {/* Panel Kanan: Card Form Login */}
        <div className="flex flex-col items-center">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8 sm:p-10 space-y-6">
            <div className="text-center space-y-1">
              <h2 className="text-2xl font-extrabold tracking-tight">
                <span className="text-[#0D9488]">SHIFT</span>
                <span className="text-slate-800">WISE</span>
              </h2>
              <p className="text-xs text-slate-400">HR &amp; Workforce Portal</p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600 text-center">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-800 pr-10 focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer shadow-sm"
              >
                {loading ? 'Memproses...' : 'Login'}
              </button>
            </form>
          </div>

          <p className="text-[11px] text-slate-400 mt-4">
            © 2026 SHIFTWISE. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  )
}