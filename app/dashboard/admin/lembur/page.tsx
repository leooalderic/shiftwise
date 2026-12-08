'use client'

import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type OvertimeItem = {
  id: string
  date: string
  nik: string
  employeeName: string
  department: string
  timeRange: string
  duration: number
  reason: string
  status: 'tercatat' | 'terverifikasi'
}

const INITIAL_OVERTIMES: OvertimeItem[] = [
  {
    id: '1',
    date: '2026-12-08',
    nik: 'EMP-104',
    employeeName: 'Alex Turner',
    department: 'Produksi',
    timeRange: '15:00 – 17:30',
    duration: 2.5,
    reason: 'Penyelesaian target batch produksi #12',
    status: 'tercatat',
  },
  {
    id: '2',
    date: '2026-12-07',
    nik: 'EMP-108',
    employeeName: "Liam O'Connor",
    department: 'Logistik & Gudang',
    timeRange: '23:00 – 02:00',
    duration: 3.0,
    reason: 'Bongkar muat kontainer bahan baku malam',
    status: 'tercatat',
  },
  {
    id: '3',
    date: '2026-12-05',
    nik: 'EMP-115',
    employeeName: 'Sofia Patel',
    department: 'Quality Control',
    timeRange: '15:00 – 17:00',
    duration: 2.0,
    reason: 'Inspeksi kualitas produk ekspor',
    status: 'terverifikasi',
  },
]

export default function AdminMonitoringLemburPage() {
  const [records, setRecords] = useState<OvertimeItem[]>(INITIAL_OVERTIMES)

  function handleVerify(id: string) {
    setRecords((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'terverifikasi' } : item))
    )
  }

  const totalHours = records.reduce((acc, r) => acc + r.duration, 0)
  const verifiedHours = records
    .filter((r) => r.status === 'terverifikasi')
    .reduce((acc, r) => acc + r.duration, 0)
  const unverifiedCount = records.filter((r) => r.status === 'tercatat').length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Monitoring Lembur</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Melihat total jam lembur yang diinput Kepala Bagian dan verifikasi untuk laporan bulanan.
        </p>
      </div>

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Total Jam Lembur Tercatat</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">{totalHours.toFixed(1)} Jam</p>
          </CardContent>
        </Card>
        <Card className="shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Sudah Diverifikasi HRD</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-600">{verifiedHours.toFixed(1)} Jam</p>
          </CardContent>
        </Card>
        <Card className="shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500">Menunggu Verifikasi</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-600">{unverifiedCount} Data</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabel Data Lembur */}
      <Card className="shadow-2xs">
        <CardHeader>
          <CardTitle className="text-sm font-semibold text-slate-800">
            Daftar Catatan Lembur Karyawan
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="text-xs">Tanggal</TableHead>
                <TableHead className="text-xs">Karyawan</TableHead>
                <TableHead className="text-xs">Bagian</TableHead>
                <TableHead className="text-xs">Jam & Durasi</TableHead>
                <TableHead className="text-xs">Kebutuhan Lembur</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-xs font-medium">{item.date}</TableCell>
                  <TableCell>
                    <p className="text-sm font-medium text-slate-800">{item.employeeName}</p>
                    <p className="text-[11px] font-mono text-slate-400">{item.nik}</p>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">{item.department}</TableCell>
                  <TableCell className="text-xs">
                    <span className="font-semibold text-slate-800">{item.duration.toFixed(1)} Jam</span>
                    <span className="block text-[11px] text-slate-400">{item.timeRange}</span>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 max-w-xs truncate">
                    {item.reason}
                  </TableCell>
                  <TableCell>
                    {item.status === 'terverifikasi' ? (
                      <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[11px]">
                        Terverifikasi
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[11px]">
                        Tercatat
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {item.status === 'tercatat' ? (
                      <Button
                        size="sm"
                        onClick={() => handleVerify(item.id)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verifikasi
                      </Button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Selesai</span>
                    )}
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