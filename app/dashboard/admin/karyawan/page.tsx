'use client'

import { useState } from 'react'
import { Search, UserPlus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type RoleType = 'admin_hrd' | 'kepala_bagian' | 'karyawan'

type Employee = {
  id: string
  employee_code: string
  username: string
  full_name: string
  email: string
  department: string
  position: string
  role: RoleType
}

const DEPARTMENTS = ['Produksi', 'Logistik & Gudang', 'Quality Control', 'Maintenance']

const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: '1',
    employee_code: 'EMP-001',
    username: 'admin.hrd',
    full_name: 'Rina Wijaya',
    email: 'rina@shiftwise.id',
    department: 'HRD',
    position: 'HR Manager',
    role: 'admin_hrd',
  },
  {
    id: '2',
    employee_code: 'EMP-012',
    username: 'kabag.produksi',
    full_name: 'Hendra Pratama',
    email: 'hendra@shiftwise.id',
    department: 'Produksi',
    position: 'Kepala Bagian Produksi',
    role: 'kepala_bagian',
  },
  {
    id: '3',
    employee_code: 'EMP-104',
    username: 'alex.turner',
    full_name: 'Alex Turner',
    email: 'alex@shiftwise.id',
    department: 'Produksi',
    position: 'Operator Produksi',
    role: 'karyawan',
  },
  {
    id: '4',
    employee_code: 'EMP-108',
    username: 'liam.oconnor',
    full_name: "Liam O'Connor",
    email: 'liam@shiftwise.id',
    department: 'Logistik & Gudang',
    position: 'Staff Logistik',
    role: 'karyawan',
  },
]

const ROLE_BADGE: Record<RoleType, { label: string; style: string }> = {
  admin_hrd: { label: 'Admin / HRD', style: 'bg-blue-100 text-blue-800' },
  kepala_bagian: { label: 'Kepala Bagian', style: 'bg-purple-100 text-purple-800' },
  karyawan: { label: 'Karyawan', style: 'bg-slate-100 text-slate-700' },
}

export default function DataKaryawanPage() {
  const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES)
  const [search, setSearch] = useState('')
  const [filterDept, setFilterDept] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Employee | null>(null)

  const [empCode, setEmpCode] = useState('')
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [department, setDepartment] = useState('Produksi')
  const [position, setPosition] = useState('')
  const [role, setRole] = useState<RoleType>('karyawan')

  const filtered = employees.filter((emp) => {
    const matchText =
      emp.full_name.toLowerCase().includes(search.toLowerCase()) ||
      emp.employee_code.toLowerCase().includes(search.toLowerCase()) ||
      emp.username.toLowerCase().includes(search.toLowerCase())
    const matchDept = filterDept === 'all' || emp.department === filterDept
    return matchText && matchDept
  })

  function openCreate() {
    setEditing(null)
    setEmpCode(`EMP-${Math.floor(110 + Math.random() * 800)}`)
    setUsername('')
    setFullName('')
    setEmail('')
    setDepartment('Produksi')
    setPosition('')
    setRole('karyawan')
    setModalOpen(true)
  }

  function openEdit(emp: Employee) {
    setEditing(emp)
    setEmpCode(emp.employee_code)
    setUsername(emp.username)
    setFullName(emp.full_name)
    setEmail(emp.email)
    setDepartment(emp.department)
    setPosition(emp.position)
    setRole(emp.role)
    setModalOpen(true)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (editing) {
      setEmployees((prev) =>
        prev.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                employee_code: empCode,
                username,
                full_name: fullName,
                email,
                department,
                position,
                role,
              }
            : item
        )
      )
    } else {
      const newEmp: Employee = {
        id: String(Date.now()),
        employee_code: empCode,
        username,
        full_name: fullName,
        email,
        department,
        position,
        role,
      }
      setEmployees((prev) => [newEmp, ...prev])
    }
    setModalOpen(false)
  }

  function handleDelete(id: string) {
    setEmployees((prev) => prev.filter((item) => item.id !== id))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Data Karyawan</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Menambahkan dan mengubah data karyawan serta pembagian hak akses role.
          </p>
        </div>
        <Button onClick={openCreate} className="bg-blue-600 hover:bg-blue-700 text-xs gap-1.5 cursor-pointer">
          <UserPlus className="h-4 w-4" /> Tambah Karyawan
        </Button>
      </div>

      <Card className="shadow-2xs">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
          <div className="relative w-full sm:w-80">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Cari nama, NIK, atau username..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <Select value={filterDept} onValueChange={(val) => setFilterDept(val ?? 'all')}>
            <SelectTrigger className="w-full sm:w-52 text-xs">
              <SelectValue placeholder="Semua Bagian" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Bagian</SelectItem>
              {DEPARTMENTS.map((dept) => (
                <SelectItem key={dept} value={dept}>
                  {dept}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="text-xs">NIK</TableHead>
                <TableHead className="text-xs">Nama & Username</TableHead>
                <TableHead className="text-xs">Bagian</TableHead>
                <TableHead className="text-xs">Jabatan</TableHead>
                <TableHead className="text-xs">Hak Akses</TableHead>
                <TableHead className="text-xs text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((emp) => {
                const rb = ROLE_BADGE[emp.role]
                return (
                  <TableRow key={emp.id}>
                    <TableCell className="text-xs font-mono font-medium">
                      {emp.employee_code}
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-slate-800">{emp.full_name}</p>
                      <p className="text-[11px] text-slate-400">
                        @{emp.username} • {emp.email}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">{emp.department}</TableCell>
                    <TableCell className="text-xs text-slate-600">{emp.position}</TableCell>
                    <TableCell>
                      <Badge className={`${rb.style} hover:${rb.style} text-[11px]`}>
                        {rb.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(emp)}>
                        <Pencil className="h-3.5 w-3.5 text-slate-600" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(emp.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal Tambah / Ubah Karyawan */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Ubah Data Karyawan' : 'Tambah Karyawan Baru'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">NIK Karyawan</Label>
                <Input value={empCode} onChange={(e) => setEmpCode(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Username Login</Label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="budi.santoso"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Nama Lengkap</Label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Budi Santoso"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Email</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="budi@shiftwise.id"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Bagian / Departemen</Label>
                <Select value={department} onValueChange={(val) => setDepartment(val ?? 'Produksi')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEPARTMENTS.map((dept) => (
                      <SelectItem key={dept} value={dept}>
                        {dept}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Role Sistem</Label>
                <Select value={role} onValueChange={(val) => setRole((val as RoleType) ?? 'karyawan')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="karyawan">Karyawan</SelectItem>
                    <SelectItem value="kepala_bagian">Kepala Bagian</SelectItem>
                    <SelectItem value="admin_hrd">Admin / HRD</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Jabatan</Label>
              <Input
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Contoh: Operator Produksi"
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" className="bg-blue-600 hover:bg-blue-700">
                Simpan Data
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}