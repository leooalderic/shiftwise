'use client'

import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export function LogoutButton({ className = '' }: { className?: string }) {
  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.href = '/login'
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      className={`flex items-center gap-2 text-xs font-medium rounded-lg px-3 py-2 transition-colors cursor-pointer ${className}`}
    >
      <LogOut className="h-4 w-4" />
      <span>Keluar</span>
    </button>
  )
}