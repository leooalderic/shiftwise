import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

function getDashboardByRole(role?: string | null) {
  if (role === 'admin_hrd') return '/dashboard/admin'
  if (role === 'kepala_bagian') return '/dashboard/kabag'
  return '/dashboard/karyawan'
}

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname

  // 1. Jika belum login dan mencoba membuka /dashboard/* -> lempar ke /login
  if (!user && pathname.startsWith('/dashboard')) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // 2. Jika sudah login -> cek role dari tabel profiles
  if (user && (pathname === '/login' || pathname === '/' || pathname.startsWith('/dashboard'))) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    const targetDashboard = getDashboardByRole(profile?.role)

    if (pathname === '/login' || pathname === '/') {
      const url = request.nextUrl.clone()
      url.pathname = targetDashboard
      return NextResponse.redirect(url)
    }

    // Cegah akses silang antar-role
    if (pathname.startsWith('/dashboard/admin') && profile?.role !== 'admin_hrd') {
      const url = request.nextUrl.clone()
      url.pathname = targetDashboard
      return NextResponse.redirect(url)
    }
    if (pathname.startsWith('/dashboard/kabag') && profile?.role !== 'kepala_bagian') {
      const url = request.nextUrl.clone()
      url.pathname = targetDashboard
      return NextResponse.redirect(url)
    }
    if (pathname.startsWith('/dashboard/karyawan') && profile?.role !== 'karyawan') {
      const url = request.nextUrl.clone()
      url.pathname = targetDashboard
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/', '/login', '/dashboard/:path*'],
}