import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

async function verifyAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin_hrd') return null
  return user
}

export async function POST(request: Request) {
  const adminUser = await verifyAdmin()
  if (!adminUser) {
    return NextResponse.json({ error: 'Akses ditolak. Khusus Admin/HRD.' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { employee_code, username, full_name, email, password, department, position, role } = body

    if (!employee_code || !username || !full_name || !email || !password || !department || !position || !role) {
      return NextResponse.json({ error: 'Semua kolom wajib diisi.' }, { status: 400 })
    }

    const supabaseAdmin = createAdminClient()

    // 1. Buat akun di Supabase Auth
    const { data: createdAuth, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password,
      email_confirm: true,
    })

    if (authError || !createdAuth.user) {
      return NextResponse.json(
        { error: authError?.message || 'Gagal membuat akun autentikasi.' },
        { status: 400 }
      )
    }

    // 2. Simpan data profil ke tabel public.profiles
    const { error: profileError } = await supabaseAdmin.from('profiles').insert({
      id: createdAuth.user.id,
      employee_code: employee_code.trim().toUpperCase(),
      username: username.trim().toLowerCase(),
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      department: department.trim(),
      position: position.trim(),
      role,
    })

    if (profileError) {
      // Rollback akun Auth jika insert profil gagal
      await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id)
      return NextResponse.json({ error: profileError.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, id: createdAuth.user.id })
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server.' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const adminUser = await verifyAdmin()
  if (!adminUser) {
    return NextResponse.json({ error: 'Akses ditolak. Khusus Admin/HRD.' }, { status: 403 })
  }

  try {
    const { id } = await request.json()
    if (!id) {
      return NextResponse.json({ error: 'ID karyawan tidak valid.' }, { status: 400 })
    }
    if (id === adminUser.id) {
      return NextResponse.json({ error: 'Tidak dapat menghapus akun sendiri.' }, { status: 400 })
    }

    const supabaseAdmin = createAdminClient()
    const { error } = await supabaseAdmin.auth.admin.deleteUser(id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server.' }, { status: 500 })
  }
}