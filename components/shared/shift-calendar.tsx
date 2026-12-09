'use client'

import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export interface CalendarEventDot {
  date: string // YYYY-MM-DD
  shift_code: 'A' | 'B' | 'C'
}

interface ShiftCalendarProps {
  selectedDate: string
  onSelectDate: (date: string) => void
  events: CalendarEventDot[]
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

export function ShiftCalendar({ selectedDate, onSelectDate, events }: ShiftCalendarProps) {
  const [todayStr, setTodayStr] = useState('')
  const [viewYear, setViewYear] = useState<number>(() =>
    selectedDate ? Number(selectedDate.split('-')[0]) : 2026
  )
  const [viewMonth, setViewMonth] = useState<number>(() =>
    selectedDate ? Number(selectedDate.split('-')[1]) - 1 : 0
  )

  useEffect(() => {
    const now = new Date()
    setTodayStr(now.toISOString().split('T')[0])

    if (selectedDate) {
      const [y, m] = selectedDate.split('-').map(Number)
      if (y && m) {
        setViewYear(y)
        setViewMonth(m - 1)
      }
    } else {
      setViewYear(now.getFullYear())
      setViewMonth(now.getMonth())
    }
  }, [selectedDate])

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const cells: (number | null)[] = []
  for (let i = 0; i < firstDayOfMonth; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-zinc-900">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </h4>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={prevMonth}
            className="h-7 w-7 rounded-full border border-slate-200 flex items-center justify-center text-zinc-600 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={nextMonth}
            className="h-7 w-7 rounded-full border border-slate-200 flex items-center justify-center text-zinc-600 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {DAY_LABELS.map((day) => (
          <div key={day} className="text-[11px] font-medium text-zinc-400 py-1">
            {day}
          </div>
        ))}

        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="h-10" />

          const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const isSelected = selectedDate === dateStr
          const isToday = todayStr === dateStr
          const dayEvents = events.filter((e) => e.date === dateStr)
          const uniqueShifts = Array.from(new Set(dayEvents.map((e) => e.shift_code)))

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => onSelectDate(dateStr)}
              className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs font-semibold transition-all cursor-pointer relative ${
                isSelected
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : isToday
                  ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-300'
                  : 'text-zinc-700 hover:bg-slate-100'
              }`}
            >
              <span>{day}</span>
              {uniqueShifts.length > 0 && (
                <span className="flex items-center gap-0.5 mt-0.5">
                  {uniqueShifts.map((code) => (
                    <span
                      key={code}
                      className={`h-1.5 w-1.5 rounded-full ${
                        code === 'A' ? 'bg-sky-400' : code === 'B' ? 'bg-amber-400' : 'bg-indigo-400'
                      }`}
                    />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px] text-zinc-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky-400" /> Shift A
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Shift B
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-indigo-400" /> Shift C
        </span>
      </div>
    </div>
  )
}