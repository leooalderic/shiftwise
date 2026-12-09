'use client'

import { LucideIcon, RefreshCw } from 'lucide-react'
import { LogoutButton } from '@/components/shared/logout-button'

export interface NavTabItem {
  id: string
  label: string
  shortLabel?: string
  icon: LucideIcon
  badge?: number
}

interface TopNavProps {
  roleLabel: string
  userName: string
  userSubLabel: string
  tabs: NavTabItem[]
  activeTab: string
  onTabChange: (id: string) => void
  onRefresh?: () => void
  loading?: boolean
}

export function TopNav({
  roleLabel,
  userName,
  userSubLabel,
  tabs,
  activeTab,
  onTabChange,
  onRefresh,
  loading,
}: TopNavProps) {
  const initials = userName
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <>
      {/* TOP FLOATING HEADER (Desktop & Mobile Top Bar) */}
      <header className="sticky top-0 z-30 bg-[#F4F7F5]/85 backdrop-blur-md border-b border-slate-200/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="h-9 w-9 rounded-xl overflow-hidden shadow-xs shrink-0 bg-[#778B69]">
              <img
                src="/logo.png"
                alt="Logo SHIFTWISE"
                className="h-full w-full object-cover scale-[1.08]"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-extrabold tracking-tight text-zinc-900">
                  SHIFT<span className="text-[#0D9488]">WISE</span>
                </span>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-[10px] font-semibold text-teal-700">
                  {roleLabel}
                </span>
              </div>
              <p className="text-[10px] text-zinc-400 sm:hidden">{roleLabel}</p>
            </div>
          </div>

          {/* Center Floating Pill Menu (Desktop) */}
          <nav className="hidden md:flex items-center bg-white p-1.5 rounded-full border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.06)]">
            {tabs.map((tab) => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#18181B] text-white shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900 hover:bg-slate-100/70'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#2DD4BF]' : ''}`} />
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isActive ? 'bg-[#0D9488] text-white' : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Right User Profile & Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {onRefresh && (
              <button
                onClick={onRefresh}
                title="Segarkan Data"
                className="h-9 w-9 rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[#0D9488]' : ''}`} />
              </button>
            )}

            <div className="hidden sm:flex items-center gap-2.5 bg-white pl-1.5 pr-3 py-1 rounded-full border border-slate-200/80">
              <div className="h-7 w-7 rounded-full bg-teal-600 text-white text-[11px] font-bold flex items-center justify-center">
                {initials || 'SW'}
              </div>
              <div className="text-left leading-tight">
                <p className="text-xs font-semibold text-zinc-800 max-w-[120px] truncate">{userName}</p>
                <p className="text-[10px] text-zinc-400 max-w-[120px] truncate">{userSubLabel}</p>
              </div>
            </div>

            <LogoutButton className="rounded-full bg-white hover:bg-rose-50 text-zinc-600 hover:text-rose-600 border border-slate-200/80 px-3 py-2 text-xs font-semibold shadow-none" />
          </div>
        </div>
      </header>

      {/* FLOATING BOTTOM NAVIGATION BAR (Mobile Android) */}
      <nav className="md:hidden fixed bottom-3 left-3 right-3 z-40 bg-[#18181B]/95 backdrop-blur-md text-white rounded-2xl p-1.5 shadow-xl border border-white/10">
        <div className="grid grid-flow-col auto-cols-fr gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-xl text-[10px] font-medium transition-all cursor-pointer ${
                  isActive ? 'bg-[#0D9488] text-white font-semibold shadow-xs' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 mb-0.5" />
                <span className="truncate max-w-full">{tab.shortLabel || tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="absolute top-1 right-2 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>
            )
          })}
        </div>
      </nav>
    </>
  )
}