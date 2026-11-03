import { useEffect, useState } from 'react'
import { getFollowStatus, getProfile, setFollowing, updateProfile } from '../lib/profileRepository.js'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import AchievementBadges from '../components/AchievementBadges.jsx'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { listFeedStories } from '../lib/storyRepository.js'
import {
  bookmarksChangedEvent,
  getBookmarks,
} from '../lib/bookmarkRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'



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
  const [readingList, setReadingList] = useState([])
  const [authoredStories, setAuthoredStories] = useState([])
  const [readingError, setReadingError] = useState('')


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

  useEffect(() => {
    let active = true

    async function refreshReadingList() {
      if (!isOwnProfile) return

      try {
        const stories = await getBookmarks()

        if (active) {
          setReadingList(stories)
          setReadingError('')
        }
      } catch {
        if (active) {
          setReadingError('Unable to load your reading list.')
        }
      }
    }

    refreshReadingList()

    window.addEventListener(
      bookmarksChangedEvent,
      refreshReadingList
    )

    return () => {
      active = false
      window.removeEventListener(
        bookmarksChangedEvent,
        refreshReadingList
      )
    }
  }, [isOwnProfile])

  useEffect(() => {
    let active = true

    async function refreshAuthored() {
      try {
        const stories = await listFeedStories()
        if (active) setAuthoredStories(stories)
      } catch {
        if (active) setAuthoredStories([])
      }
    }

    refreshAuthored()

    return () => {
      active = false
    }
  }, [])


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
    <h2 className="text-sm font-semibold text-muted-foreground">
      Stories Authored
    </h2>

    <div className="space-y-3">
      {profile.stories_authored.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No published stories yet.
        </p>
      )}

      {profile.stories_authored.map((story) => {
        const details = authoredStories.find(
          (item) => String(item.storyId) === String(story.storyId)
        )

        return (
          <article
            key={story.storyId}
            className="flex gap-4 rounded-xl border border-border bg-card p-4"
          >
            <img
              src={details?.coverUrl || placeholderCover}
              alt={`Cover of ${story.storyTitle}`}
              className="h-28 w-20 flex-none rounded-md object-cover"
            />

            <div className="flex min-w-0 flex-col items-start gap-2">
              <h3 className="text-lg font-semibold">
                {story.storyTitle}
              </h3>

              <p className="text-sm text-muted-foreground">
                by {profile.username}
              </p>

              <Link
                to={
                  isOwnProfile
                    ? `/editor?storyId=${encodeURIComponent(story.storyId)}`
                    : `/story/${encodeURIComponent(story.storyId)}`
                }
                className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
              >
                {isOwnProfile ? 'Edit story' : 'Read story'}
              </Link>
            </div>
          </article>
        )
      })}
    </div>
  </div>
      
  {isOwnProfile && (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-muted-foreground">
        Reading List ({readingList.length})
      </h2>

      {readingError && (
        <p role="alert" className="text-sm text-destructive">
          {readingError}
        </p>
      )}

      {!readingError && readingList.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No bookmarked stories yet.
        </p>
      )}

      <div className="space-y-3">
        {readingList.map((story) => (
          <article
            key={story.storyId}
            className="flex gap-4 rounded-xl border border-border bg-card p-4"
          >
            <img
              src={story.coverUrl || placeholderCover}
              alt={`Cover of ${story.storyTitle}`}
              className="h-28 w-20 flex-none rounded-md object-cover"
            />

            <div className="flex min-w-0 flex-col items-start gap-2">
              <h3 className="text-lg font-semibold">
                {story.storyTitle}
              </h3>

              <p className="text-sm text-muted-foreground">
                by {story.author}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/story/${encodeURIComponent(story.storyId)}`}
                  className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Read story
                </Link>

                <BookmarkButton storyId={story.storyId} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )}
    </div>
  )
}
