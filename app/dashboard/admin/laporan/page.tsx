'use client'

import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

const REPORT_ROWS = [
  {
    id: '1',
    nik: 'EMP-104',
    name: 'Alex Turner',
    department: 'Produksi',
    shiftA: 12,
    shiftB: 6,
    shiftC: 4,
    totalShifts: 22,
    verifiedOvertime: 12.5,
  },
  {
    id: '2',
    nik: 'EMP-108',
    name: "Liam O'Connor",
    department: 'Logistik & Gudang',
    shiftA: 8,
    shiftB: 10,
    shiftC: 4,
    totalShifts: 22,
    verifiedOvertime: 8.0,
  },
  {
    id: '3',
    nik: 'EMP-115',
    name: 'Sofia Patel',
    department: 'Quality Control',
    shiftA: 10,
    shiftB: 8,
    shiftC: 3,
    totalShifts: 21,
    verifiedOvertime: 6.5,
  },
]

export default function AdminLaporanPage() {
  const [month, setMonth] = useState('2026-12')

  function handleExportCSV() {
    const headers = [
      'NIK',
      'Nama Karyawan',
      'Bagian',
      'Shift A (Hari)',
      'Shift B (Hari)',
      'Shift C (Hari)',
      'Total Shift',
      'Lembur Terverifikasi (Jam)',
    ]

    const csvLines = [
      headers.join(','),
      ...REPORT_ROWS.map((r) =>
        [
          r.nik,
          `"${r.name}"`,
          `"${r.department}"`,
          r.shiftA,
          r.shiftB,
          r.shiftC,
          r.totalShifts,
          r.verifiedOvertime.toFixed(1),
        ].join(',')
      ),
    ]

    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Laporan-Bulanan-SHIFTWISE-${month}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Laporan Bulanan</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Menghasilkan laporan bulanan rekapitulasi Shift A, B, C dan total jam lembur karyawan.
          </p>
        </div>

        <div className="flex items-center gap-2.5 print:hidden">
          <Input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-40 h-9 bg-white text-xs"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="bg-white text-xs gap-1.5 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Cetak PDF
          </Button>
          <Button
            size="sm"
            onClick={handleExportCSV}
            className="bg-blue-600 hover:bg-blue-700 text-xs gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Excel (CSV)
          </Button>
        </div>
      </div>

      <Card className="shadow-2xs">
        <CardHeader>
          <CardTitle className="text-sm font-semibold text-slate-800">
            Periode Laporan: {month}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="text-xs">NIK</TableHead>
                <TableHead className="text-xs">Nama Karyawan</TableHead>
                <TableHead className="text-xs">Bagian</TableHead>
                <TableHead className="text-xs text-center">Shift A</TableHead>
                <TableHead className="text-xs text-center">Shift B</TableHead>
                <TableHead className="text-xs text-center">Shift C</TableHead>
                <TableHead className="text-xs text-center">Total Shift</TableHead>
                <TableHead className="text-xs text-right">Lembur Terverifikasi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {REPORT_ROWS.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs font-mono">{r.nik}</TableCell>
                  <TableCell className="text-sm font-medium text-slate-800">{r.name}</TableCell>
                  <TableCell className="text-xs text-slate-600">{r.department}</TableCell>
                  <TableCell className="text-xs text-center">{r.shiftA}</TableCell>
                  <TableCell className="text-xs text-center">{r.shiftB}</TableCell>
                  <TableCell className="text-xs text-center">{r.shiftC}</TableCell>
                  <TableCell className="text-xs text-center font-semibold">
                    {r.totalShifts} Hari
                  </TableCell>
                  <TableCell className="text-xs text-right font-bold text-blue-700">
                    {r.verifiedOvertime.toFixed(1)} Jam
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}