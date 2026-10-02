import { useEffect, useState } from 'react'
import { getProfile, updateDescription } from '../lib/profileRepository.js'

export default function Profile() {
  const [status, setStatus] = useState('loading')
  const [profile, setProfile] = useState(null)
  const [description, setDescription] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [saveStatus, setSaveStatus] = useState('idle')
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true

    async function loadProfile() {
      setStatus('loading')
      try {
        const result = await getProfile()
        if (!active) return
        setProfile(result)
        setDescription(result.description)
        setStatus('ready')
      } catch {
        if (active) setStatus('error')
      }
    }

    loadProfile()
    return () => { active = false }
  }, [])

  async function handleSave() {
    setSaveStatus('saving')
    setSaveError('')
    try {
      await updateDescription(description)
      setProfile((prev) => ({ ...prev, description }))
      setIsEditing(false)
      setSaveStatus('idle')
    } catch (error) {
      setSaveStatus('idle')
      setSaveError(error.message || 'Unable to update description')
    }
  }

  if (status === 'loading') {
    return <p className="mx-auto w-full max-w-3xl px-5 py-10 text-muted-foreground">Loading profile…</p>
  }

  if (status === 'error') {
    return <p className="mx-auto w-full max-w-3xl px-5 py-10" role="alert">Could not load profile. Please try again.</p>
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 space-y-6">
      <h1 className="text-2xl font-semibold">{profile.username}</h1>
      <p className="text-sm text-muted-foreground">{profile.email}</p>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Description</h2>
        {isEditing ? (
          <div className="space-y-2">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="w-full rounded-xl border border-border p-3 text-sm outline-none"
            />
            {saveError && <p className="text-sm text-red-600" role="alert">{saveError}</p>}
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saveStatus === 'saving'}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              >
                {saveStatus === 'saving' ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => { setIsEditing(false); setDescription(profile.description) }}
                className="rounded-xl border border-border px-4 py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p onClick={() => setIsEditing(true)} className="cursor-pointer text-sm">
            {profile.description}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Stories Authored</h2>
        <ul className="list-disc pl-5 text-sm">
          {profile.stories_authored.map((title) => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}