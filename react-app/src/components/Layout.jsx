import { Link, Outlet } from 'react-router-dom'
import inkwellLogo from '../assets/inkwell-logo.svg'
import './Layout.css'

export default function Layout() {
  return (
    <div className="page">
      <header className="page-header">
        <Link to="/" className="brand" aria-label="Inkwell home">
          <img src={inkwellLogo} alt="" className="brand-logo" />
          <span className="brand-name">Inkwell</span>
        </Link>
      </header>
      <main className="page-content">
        <Outlet />
      </main>
    </div>
  )
}
