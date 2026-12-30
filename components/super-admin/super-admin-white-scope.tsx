'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/*
 * Marks every Super-Admin console page (except the login door) so the
 * light-mode `.staff-pure-white` rules turn its neutral grey panels and
 * small boxes pure white. Dark mode and other routes are untouched.
 */
export function SuperAdminWhiteScope({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const onSuperAdmin =
    pathname === '/super-admin' ||
    (pathname.startsWith('/super-admin/') && pathname !== '/super-admin/login')
  return <div className={onSuperAdmin ? 'staff-pure-white' : undefined}>{children}</div>
}
