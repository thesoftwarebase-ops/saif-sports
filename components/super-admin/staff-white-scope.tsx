'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/*
 * Marks every Super-Admin and Admin console page (except the login doors)
 * so the light-mode `.staff-pure-white` rules turn the neutral grey panels
 * and small boxes pure white. Dark mode and other routes are untouched.
 */
export function StaffWhiteScope({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const onStaff =
    pathname === '/super-admin' ||
    pathname === '/admin' ||
    ((pathname.startsWith('/super-admin/') || pathname.startsWith('/admin/')) &&
      pathname !== '/super-admin/login' &&
      pathname !== '/admin/login')
  return <div className={onStaff ? 'staff-pure-white' : undefined}>{children}</div>
}
