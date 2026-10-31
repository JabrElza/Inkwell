import { useEffect, useState } from 'react'
import { getFollowStatus, getProfile, setFollowing, updateProfile } from '../lib/profileRepository.js'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import AchievementBadges from '../components/AchievementBadges.jsx'

export default function Profile() {
  const { username: requestedUsername } = useParams()
  const { username: signedInUsername, refresh } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [isFollowing, setIsFollowing] = useState(false)
  const [followBusy, setFollowBusy] = useState(false)
  const isOwnProfile = !requestedUsername
    || requestedUsername.toLocaleLowerCase() === signedInUsername?.toLocaleLowerCase()
  const [status, setStatus] = useState('loading')
  const [profile, setProfile] = useState(null)
  const [description, setDescription] = useState('')
  const [email, setEmail] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [saveStatus, setSaveStatus] = useState('idle')
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true

    async function loadProfile() {
      setStatus('loading')
      try {
        const result = await getProfile(isOwnProfile ? undefined : requestedUsername)
        if (!active) return
        if (result === null) {
          setStatus('not-found')
          return
        }
        setProfile(result)
        setDescription(result.description ?? '')
        setEmail(result.email ?? '')
        const following = isOwnProfile ? false : await getFollowStatus(result.username)
        if (!active) return
        setIsFollowing(following)
        setStatus('ready')
      } catch {
        if (active) setStatus('error')
      }
    }

    loadProfile()
    return () => { active = false }
  }, [isOwnProfile, requestedUsername])

  if (requestedUsername && isOwnProfile) {
    return <Navigate to="/profile" replace />
  }

  if (status === 'not-found') {
    return <Navigate to="/404" replace />
  }

  function startEditing() {
    setDescription(profile.description ?? '')
    setEmail(profile.email)
    setSaveError('')
    setIsEditing(true)
  }

  async function handleToggleFollow() {
    if (followBusy) return
    const wasFollowing = isFollowing
    setFollowBusy(true)
    try {
      const result = await setFollowing(profile.username, !wasFollowing)
      if (result.loggedOut) {
        await refresh()
        navigate('/', { replace: true })
        return
      }
      setIsFollowing(result.following)
    } catch {
      navigate(location.pathname, {
        state: {
          flash: `Could not ${wasFollowing ? 'unfollow' : 'follow'} this user, try again later`,
          flashType: 'error',
        },
      })
    } finally {
      setFollowBusy(false)
    }
  }

  async function handleSave() {
    setSaveStatus('saving')
    setSaveError('')
    try {
      await updateProfile({ description, email })
      setProfile((prev) => ({ ...prev, description, email: email.trim() }))
      setIsEditing(false)
    } catch (error) {
      setSaveError(error.message || 'Unable to update profile')
    } finally {
      setSaveStatus('idle')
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
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{profile.username}</h1>
          {!isEditing && <p className="text-sm text-muted-foreground">{profile.email}</p>}
        </div>
        {isOwnProfile && !isEditing && (
          <button
            type="button"
            onClick={startEditing}
            className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
          >
            Edit Profile
          </button>
        )}
        {!isOwnProfile && (
          <button
            type="button"
            onClick={handleToggleFollow}
            disabled={followBusy}
            className={`shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition disabled:cursor-wait ${
              isFollowing
                ? 'brightness-90 hover:brightness-75 active:brightness-60'
                : 'hover:brightness-90 active:brightness-75'
            }`}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="profile-email" className="text-sm font-semibold text-muted-foreground">Email</label>
            <input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-border p-3 text-sm outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="profile-description" className="text-sm font-semibold text-muted-foreground">Description</label>
            <textarea
              id="profile-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="w-full rounded-xl border border-border p-3 text-sm outline-none"
            />
          </div>
          {saveError && <p className="text-sm text-red-600" role="alert">{saveError}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saveStatus === 'saving'}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              {saveStatus === 'saving' ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-xl border border-border px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Description</h2>
          <p className="text-sm">
            {profile.description || (isOwnProfile ? 'No description yet. Click Edit Profile to add one.' : 'No description provided.')}
          </p>
        </div>
      )}

      <AchievementBadges earnedBadges={profile.earned_badges} />

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Stories Authored</h2>
        <ul className="list-disc pl-5 text-sm">
          {profile.stories_authored.map((story) => (
            <li key={story.storyId}>
              <Link
                to={isOwnProfile
                  ? `/editor?storyId=${encodeURIComponent(story.storyId)}`
                  : `/story/${encodeURIComponent(story.storyId)}`}
                className="underline"
              >
                {story.storyTitle}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
