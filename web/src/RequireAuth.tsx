import { Navigate, Outlet, useLocation } from 'react-router'

import { useAuth } from './auth'

export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <p>$ loading</p>
  if (status === 'signedOut') return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}
