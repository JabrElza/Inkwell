import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

const NAV_LINKS = [
  { to: '/home', label: 'Feed' },
  { to: '/search', label: 'Search' },
  { to: '/messages', label: 'Messages' },
  { to: '/write', label: 'Write' },

]

export default function Layout() {
  const { loading, guest } = useAuth()

  return (
    <div className="flex-1 flex flex-col">
      {!loading && !guest && (
        <header className="flex items-center gap-8 px-8 py-4 border-b border-border bg-background">
          <NavLink to="/home" className="font-serif text-xl font-bold" aria-label="Inkwell home">
            inkwell
          </NavLink>
          <nav className="flex items-center gap-5">
            {NAV_LINKS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `text-sm font-medium pb-1.5 border-b-2 transition-colors ${
                    isActive ? 'text-foreground border-primary' : 'text-muted-foreground border-transparent hover:text-foreground'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </header>
      )}
      <main className="flex-1 flex flex-col">
        <Outlet />
      </main>
    </div>
  )
}

