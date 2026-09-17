import { Route, Routes, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import { GuestOnlyRoute, AuthOnlyRoute } from './components/RouteGuards.jsx'
import Layout from './components/Layout.jsx'
import Landing from './pages/Landing.jsx'
import SignIn from './pages/SignIn.jsx'
import Home from './pages/Home.jsx'
import NotFound from './pages/NotFound.jsx'

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route
            path="/"
            element={(
              <GuestOnlyRoute>
                <Landing />
              </GuestOnlyRoute>
            )}
          />
          <Route
            path="/sign-in"
            element={(
              <GuestOnlyRoute>
                <SignIn />
              </GuestOnlyRoute>
            )}
          />
          <Route
            path="/home"
            element={(
              <AuthOnlyRoute>
                <Home />
              </AuthOnlyRoute>
            )}
          />
          <Route path="/404" element={<NotFound />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
