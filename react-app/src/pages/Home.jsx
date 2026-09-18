import { useAuth } from '../context/useAuth.js'

export default function Home() {
  const { username } = useAuth()
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 py-8 text-center">
      <h1>Recommended for You</h1>
      <p className="text-muted-foreground">
        Welcome{username ? `, ${username}` : ''} — your personalized feed will appear here.
      </p>
    </div>
  )
}

