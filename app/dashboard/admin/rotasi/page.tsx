'use client'

import { useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

const INITIAL_ROTATIONS = [
  {
    id: '1',
    changedAt: '08 Des 2026, 14:20',
    nik: 'EMP-104',
    employeeName: 'Alex Turner',
    department: 'Produksi',
    workDate: '2026-12-10',
    prevShift: 'Shift A (Pagi)',
    newShift: 'Shift B (Siang)',
    changedBy: 'Hendra Pratama (Kabag Produksi)',
  },
  {
    id: '2',
    changedAt: '07 Des 2026, 16:05',
    nik: 'EMP-108',
    employeeName: "Liam O'Connor",
    department: 'Logistik & Gudang',
    workDate: '2026-12-11',
    prevShift: 'Shift B (Siang)',
    newShift: 'Shift C (Malam)',
    changedBy: 'Bima Sakti (Kabag Logistik)',
  },
  {
    id: '3',
    changedAt: '06 Des 2026, 09:45',
    nik: 'EMP-115',
    employeeName: 'Sofia Patel',
    department: 'Quality Control',
    workDate: '2026-12-09',
    prevShift: 'Shift A (Pagi)',
    newShift: 'Shift C (Malam)',
    changedBy: 'Dina Marlina (Kabag QC)',
  },
]

export default function AdminRiwayatRotasiPage() {
  const [search, setSearch] = useState('')

  const filtered = INITIAL_ROTATIONS.filter(
    (r) =>
      r.employeeName.toLowerCase().includes(search.toLowerCase()) ||
      r.nik.toLowerCase().includes(search.toLowerCase()) ||
      r.department.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Riwayat Rotasi Jadwal</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Melihat setiap perubahan jadwal dan pergantian shift karyawan di seluruh bagian.
        </p>
      </div>

      <Card className="shadow-2xs">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="text-sm font-semibold text-slate-800">
            Log Perubahan Jadwal ({filtered.length})
          </CardTitle>
          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Cari karyawan atau bagian..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="text-xs">Waktu Perubahan</TableHead>
                <TableHead className="text-xs">Karyawan</TableHead>
                <TableHead className="text-xs">Bagian</TableHead>
                <TableHead className="text-xs">Tanggal Shift</TableHead>
                <TableHead className="text-xs">Perubahan Shift</TableHead>
                <TableHead className="text-xs">Diubah Oleh</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-xs text-slate-500">{item.changedAt}</TableCell>
                  <TableCell>
                    <p className="text-sm font-medium text-slate-800">{item.employeeName}</p>
                    <p className="text-[11px] font-mono text-slate-400">{item.nik}</p>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">{item.department}</TableCell>
                  <TableCell className="text-xs font-medium">{item.workDate}</TableCell>
                  <TableCell>
                    <div className="inline-flex items-center gap-2 text-xs">
                      <Badge variant="outline" className="bg-slate-100 text-slate-600">
                        {item.prevShift}
                      </Badge>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">
                        {item.newShift}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">{item.changedBy}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}