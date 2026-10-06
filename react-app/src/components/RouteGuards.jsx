import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

export function GuestOnlyRoute({ children, redirectTo = '/home' }) {
  const { loading, guest } = useAuth()
  if (loading) return null
  if (!guest) return <Navigate to={redirectTo} replace />
  return children
}

export function AuthOnlyRoute({ children }) {
  const { loading, guest } = useAuth()
  if (loading) return null
  if (guest) return <Navigate to="/" replace />
  return children
}
