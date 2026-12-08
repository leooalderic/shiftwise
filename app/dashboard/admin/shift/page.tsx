'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

const SCHEDULES = [
  {
    id: '1',
    date: '2026-12-09',
    nik: 'EMP-104',
    name: 'Alex Turner',
    department: 'Produksi',
    shiftCode: 'A',
    shiftName: 'Shift A (Pagi)',
    time: '07:00 – 15:00',
  },
  {
    id: '2',
    date: '2026-12-09',
    nik: 'EMP-108',
    name: "Liam O'Connor",
    department: 'Logistik & Gudang',
    shiftCode: 'B',
    shiftName: 'Shift B (Siang)',
    time: '15:00 – 23:00',
  },
  {
    id: '3',
    date: '2026-12-09',
    nik: 'EMP-115',
    name: 'Sofia Patel',
    department: 'Quality Control',
    shiftCode: 'C',
    shiftName: 'Shift C (Malam)',
    time: '23:00 – 07:00',
  },
  {
    id: '4',
    date: '2026-12-10',
    nik: 'EMP-104',
    name: 'Alex Turner',
    department: 'Produksi',
    shiftCode: 'B',
    shiftName: 'Shift B (Siang)',
    time: '15:00 – 23:00',
  },
]

const SHIFT_PILL: Record<string, string> = {
  A: 'bg-amber-100 text-amber-800 border-amber-200',
  B: 'bg-blue-100 text-blue-800 border-blue-200',
  C: 'bg-purple-100 text-purple-800 border-purple-200',
}

export default function AdminJadwalShiftPage() {
  const [filterDept, setFilterDept] = useState('all')
  const [filterDate, setFilterDate] = useState('')

  const filtered = SCHEDULES.filter((item) => {
    const matchDept = filterDept === 'all' || item.department === filterDept
    const matchDate = !filterDate || item.date === filterDate
    return matchDept && matchDate
  })

  const countA = filtered.filter((s) => s.shiftCode === 'A').length
  const countB = filtered.filter((s) => s.shiftCode === 'B').length
  const countC = filtered.filter((s) => s.shiftCode === 'C').length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Jadwal Shift Seluruh Bagian</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Melihat jadwal Shift A, B, dan C dari seluruh bagian secara terpusat.
        </p>
      </div>

      {/* Ringkasan per Shift */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Shift A (07:00 - 15:00)</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-600">
              {countA} <span className="text-xs font-normal text-slate-400">jadwal</span>
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Shift B (15:00 - 23:00)</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-blue-600">
              {countB} <span className="text-xs font-normal text-slate-400">jadwal</span>
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Shift C (23:00 - 07:00)</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-purple-600">
              {countC} <span className="text-xs font-normal text-slate-400">jadwal</span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Tabel Jadwal */}
      <Card className="shadow-2xs">
        <CardHeader className="flex flex-wrap flex-row items-center gap-3">
          <Select value={filterDept} onValueChange={(val) => setFilterDept(val ?? 'all')}>
            <SelectTrigger className="w-52 text-xs">
              <SelectValue placeholder="Semua Bagian" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Bagian</SelectItem>
              <SelectItem value="Produksi">Produksi</SelectItem>
              <SelectItem value="Logistik & Gudang">Logistik & Gudang</SelectItem>
              <SelectItem value="Quality Control">Quality Control</SelectItem>
            </SelectContent>
          </Select>

          <Input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="w-44 text-xs"
          />
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="text-xs">Tanggal Kerja</TableHead>
                <TableHead className="text-xs">NIK</TableHead>
                <TableHead className="text-xs">Nama Karyawan</TableHead>
                <TableHead className="text-xs">Bagian</TableHead>
                <TableHead className="text-xs">Shift</TableHead>
                <TableHead className="text-xs">Jam Kerja</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-xs font-medium">{row.date}</TableCell>
                  <TableCell className="text-xs font-mono text-slate-500">{row.nik}</TableCell>
                  <TableCell className="text-sm font-medium text-slate-800">{row.name}</TableCell>
                  <TableCell className="text-xs text-slate-600">{row.department}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`text-[11px] ${SHIFT_PILL[row.shiftCode]}`}>
                      {row.shiftName}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">{row.time}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}