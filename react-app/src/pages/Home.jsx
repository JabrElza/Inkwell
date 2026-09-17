import { useAuth } from '../context/useAuth.js'

export default function Home() {
  const { username } = useAuth()
  return (
    <>
      <h1>Welcome{username ? `, ${username}` : ''}</h1>
      <p>This is your home page.</p>
    </>
  )
}
