import WebsiteThemeSetting from '../components/WebsiteThemeSetting.jsx'
import { useEffect, useRef, useState } from 'react'
import { getFollowStatus, getProfile, setFollowing, setProfileHidden, updateProfile, uploadProfilePicture, profilePictureTypes, profilePictureMaxBytes } from '../lib/profileRepository.js'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import AchievementBadges from '../components/AchievementBadges.jsx'
import PublicProfileStatistics from '../components/PublicProfileStatistics.jsx'
import ReadingLibrary from '../components/ReadingLibrary.jsx'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { listFeedStories } from '../lib/storyRepository.js'
import {
  bookmarksChangedEvent,
  getBookmarks,
} from '../lib/bookmarkRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'
import { getReviewPriority } from '../lib/reviewPriorityRepository.js'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/useLocale.js'
import { LANGUAGE_OPTIONS } from '../locales/index.js'



export default function Profile() {
  const { username: requestedUsername } = useParams()
  const { username: signedInUsername, refresh } = useAuth()
  const { language: activeLanguage, setLanguage } = useLocale()
  const { t } = useTranslation()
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
  const [city, setCity] = useState('')
  const [selectedLanguage, setSelectedLanguage] = useState(activeLanguage)
  const [isEditing, setIsEditing] = useState(false)
  const [saveStatus, setSaveStatus] = useState('idle')
  const [saveError, setSaveError] = useState('')
  const [pictureFile, setPictureFile] = useState(null)
  const [readingList, setReadingList] = useState([])
  const [authoredStories, setAuthoredStories] = useState([])
  const [readingError, setReadingError] = useState('')
  const [privacyBusy, setPrivacyBusy] = useState(false)
  const [privacyMessage, setPrivacyMessage] = useState('')
  const [privacyError, setPrivacyError] = useState('')
  const privacyRequest = useRef(null)
  const [reviewPriority, setReviewPriority] = useState(null)
  const [reviewPriorityStatus, setReviewPriorityStatus] = useState('loading')
  const [reviewPriorityOpen, setReviewPriorityOpen] = useState(false)


  useEffect(() => {
    let active = true
    privacyRequest.current?.abort()
    privacyRequest.current = null

    async function loadProfile() {
      setStatus('loading')
      setProfile(null)
      setIsEditing(false)
      setPrivacyBusy(false)
      setPrivacyMessage('')
      setPrivacyError('')
      try {
        const result = await getProfile(isOwnProfile ? undefined : requestedUsername)
        if (!active) return
        const hiddenFromViewer = !isOwnProfile && [true, 1, '1', 'true'].includes(result?.hidden)
        if (result === null || hiddenFromViewer) {
          setStatus('not-found')
          return
        }
        setProfile(result)
        setDescription(result.description ?? '')
        setEmail(result.email ?? '')
        setCity(result.city ?? '')
        const following = isOwnProfile ? false : await getFollowStatus(result.username)
        if (!active) return
        setIsFollowing(following)
        setStatus('ready')
      } catch (error) {
        if (!active) return
        const responseStatus = Number(error?.status ?? error?.statusCode ?? error?.response?.status)
        // Private and missing profiles share one view. Other failures remain retryable errors.
        setStatus(responseStatus === 404 || (!isOwnProfile && responseStatus === 403) ? 'not-found' : 'error')
      }
    }

    loadProfile()
    return () => {
      active = false
      privacyRequest.current?.abort()
      privacyRequest.current = null
    }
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
          setReadingError(t('profile.readingListError'))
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
  }, [isOwnProfile, t])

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


  useEffect(() => {
    if (!isOwnProfile) return undefined
    let active = true
    async function refreshPriority() {
      try {
        const data = await getReviewPriority()
        if (active) {
          setReviewPriority(data)
          setReviewPriorityStatus('ready')
        }
      } catch {
        if (active) setReviewPriorityStatus('error')
      }
    }
    refreshPriority()
    window.addEventListener('focus', refreshPriority)
    return () => {
      active = false
      window.removeEventListener('focus', refreshPriority)
    }
  }, [isOwnProfile, location.key])

  if (requestedUsername && isOwnProfile) {
    return <Navigate to="/profile" replace />
  }

  if (status === 'not-found') {
    return (
      <section className="mx-auto w-full max-w-3xl px-5 py-16" aria-labelledby="user-not-found-heading">
        <div className="space-y-4 rounded-2xl border border-border bg-card p-8 text-center">
          <h1 id="user-not-found-heading" className="text-2xl font-semibold">{t('profile.userNotFound')}</h1>
          <p className="text-sm text-muted-foreground">{t('profile.thisProfileIsUnavailable')}</p>
          <Link to="/home" className="inline-block rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{t('profile.backToHome')}</Link>
        </div>
      </section>
    )
  }

  function startEditing() {
    setDescription(profile.description ?? '')
    setEmail(profile.email)
    setCity(profile.city ?? '')
    setSelectedLanguage(activeLanguage)
    setPictureFile(null)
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
          flash: t(wasFollowing ? 'profile.unfollowError' : 'profile.followError'),
          flashType: 'error',
        },
      })
    } finally {
      setFollowBusy(false)
    }
  }

  async function handleTogglePrivacy() {
    if (!isOwnProfile || privacyRequest.current || typeof profile?.hidden !== 'boolean') return

    const controller = new AbortController()
    privacyRequest.current = controller
    setPrivacyBusy(true)
    setPrivacyMessage('')
    setPrivacyError('')
    try {
      const hidden = await setProfileHidden(!profile.hidden, { signal: controller.signal })
      if (controller.signal.aborted) return
      setProfile((previous) => ({ ...previous, hidden }))
      setPrivacyMessage(t(hidden ? 'profile.privacyHiddenSuccess' : 'profile.privacyVisibleSuccess'))
    } catch {
      if (!controller.signal.aborted) {
        setPrivacyError(t('profile.privacyError'))
      }
    } finally {
      if (privacyRequest.current === controller) {
        privacyRequest.current = null
        setPrivacyBusy(false)
      }
    }
  }

  async function handleSave() {
    setSaveStatus('saving')
    setSaveError('')
    try {
      if (pictureFile && !profilePictureTypes.includes(pictureFile.type)) {
        throw new Error(t('profile.pictureTypeError'))
      }
      if (pictureFile && pictureFile.size > profilePictureMaxBytes) {
        throw new Error('Profile picture must be 2 MB or smaller.')
      }
      await updateProfile({ description, email, city })
      setProfile((prev) => ({ ...prev, description, email: email.trim(), city: city.trim() }))
      if (selectedLanguage !== activeLanguage) {
        await setLanguage(selectedLanguage)
      }
      if (pictureFile) {
        await uploadProfilePicture(pictureFile)
        const refreshed = await getProfile()
        if (refreshed) setProfile(refreshed)
      }
      setIsEditing(false)
    } catch (error) {
      setSaveError(error.message || t('profile.updateError'))
    } finally {
      setSaveStatus('idle')
    }
  }

  if (status === 'loading') {
    return <p className="mx-auto w-full max-w-3xl px-5 py-10 text-muted-foreground">{t('profile.loadingProfile')}</p>
  }

  if (status === 'error') {
    return <p className="mx-auto w-full max-w-3xl px-5 py-10" role="alert">{t('profile.couldNotLoadProfilePleaseTryAgain')}</p>
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          {profile.profilePictureUrl ? (
            <img
              src={profile.profilePictureUrl}
              alt={t('profile.pictureAlt', { username: profile.username })}
              className="h-16 w-16 flex-none rounded-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-16 w-16 flex-none items-center justify-center rounded-full bg-secondary text-2xl font-semibold text-secondary-foreground"
            >
              {profile.username.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-semibold">{profile.username}</h1>
            {!isEditing && isOwnProfile && <p className="text-sm text-muted-foreground">{profile.email}</p>}
          </div>
        </div>
        {isOwnProfile && !isEditing && (
          <button
            type="button"
            onClick={startEditing}
            className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
          >
            {t('profile.edit')}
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
            {t(isFollowing ? 'navigation.following' : 'profile.follow')}
          </button>
        )}
      </div>

      <PublicProfileStatistics profile={profile} />

      {isEditing ? (
        <div className="space-y-4">
          <div className="space-y-1">
            <span className="text-sm font-semibold text-muted-foreground">{t('profile.profilePicture')}</span>
            <div className="flex flex-wrap items-center gap-3">
              <input
                id="profile-picture"
                type="file"
                accept="image/png,image/jpeg"
                aria-describedby="profile-picture-help"
                className="peer sr-only"
                onChange={(e) => {
                  const selected = e.target.files?.[0] ?? null
                  if (selected && selected.size > profilePictureMaxBytes) {
                    setPictureFile(null)
                    setSaveError('Profile picture must be 2 MB or smaller.')
                    e.target.value = ''
                    return
                  }
                  setPictureFile(selected)
                  setSaveError('')
                }}
              />
              <label
                htmlFor="profile-picture"
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-sm font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
              >
                {t('profile.uploadPicture')}
              </label>
              <span className="text-sm text-muted-foreground">{pictureFile ? pictureFile.name : t('profile.noFile')}</span>
            </div>
            <p id="profile-picture-help" className="text-sm text-muted-foreground">JPG or PNG only. Maximum file size: 2 MB.</p>
            {saveError.startsWith('Profile picture') && <p className="text-sm text-red-600" role="alert">{saveError}</p>}
          </div>
          <div className="space-y-1">
            <label htmlFor="profile-email" className="text-sm font-semibold text-muted-foreground">{t('profile.email')}</label>
            <input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-border p-3 text-sm outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="profile-description" className="text-sm font-semibold text-muted-foreground">{t('profile.description')}</label>
            <textarea
              id="profile-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="w-full rounded-xl border border-border p-3 text-sm outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="profile-city" className="text-sm font-semibold text-muted-foreground">{t('profile.city')}</label>
            <input id="profile-city" type="text" maxLength={100} autoComplete="address-level2"
              value={city} onChange={(e) => setCity(e.target.value)}
              placeholder={t('profile.cityPlaceholder')}
              className="w-full rounded-xl border border-border p-3 text-sm outline-none" />
            <p className="text-xs text-muted-foreground">{t('profile.cityDescription')}</p>
          </div>
          <div className="space-y-1">
            <label htmlFor="profile-language" className="text-sm font-semibold text-muted-foreground">
              {t('profile.language')}
            </label>
            <select
              id="profile-language"
              value={selectedLanguage}
              onChange={(event) => setSelectedLanguage(event.target.value)}
              className="w-full rounded-xl border border-border bg-card p-3 text-sm text-foreground outline-none"
            >
              {LANGUAGE_OPTIONS.map(({ value, label, flag }) => (
                <option key={value} value={value}>{flag} {label}</option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">{t('profile.languageDescription')}</p>
          </div>
          {saveError && !saveError.startsWith('Profile picture') && <p className="text-sm text-red-600" role="alert">{saveError}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saveStatus === 'saving'}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              {saveStatus === 'saving' ? t('common.saving') : t('common.save')}
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-xl border border-border px-4 py-2 text-sm"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {isOwnProfile && <>
            <h2 className="text-sm font-semibold text-muted-foreground">{t('profile.city')}</h2>
            <p className="text-sm">{profile.city || t('profile.noCity')}</p>
          </>}
          <h2 className="text-sm font-semibold text-muted-foreground">{t('profile.description')}</h2>
          <p className="text-sm">
            {profile.description || t(isOwnProfile ? 'profile.noOwnDescription' : 'profile.noDescription')}
          </p>
        </div>
      )}

      {isOwnProfile && <WebsiteThemeSetting />}

      <AchievementBadges earnedBadges={profile.earned_badges} showCatalog={isOwnProfile} />

      {isOwnProfile && (
        <section aria-labelledby="profile-privacy-heading" className="space-y-3 rounded-xl border border-border p-4">
          <h2 id="profile-privacy-heading" className="text-sm font-semibold">{t('profile.profilePrivacy')}</h2>
          {typeof profile.hidden === 'boolean' ? (
            <>
              <p id="profile-privacy-description" className="text-sm text-muted-foreground">
                {profile.hidden
                  ? t('profile.hiddenDescription')
                  : t('profile.visibleDescription')}
              </p>
              <button
                type="button"
                onClick={handleTogglePrivacy}
                disabled={privacyBusy}
                aria-describedby="profile-privacy-description"
                aria-busy={privacyBusy}
                className="rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:cursor-wait disabled:opacity-60"
              >
                {privacyBusy ? t('common.saving') : t(profile.hidden ? 'profile.makeVisible' : 'profile.hideProfile')}
              </button>
            </>
          ) : (
            <p role="alert" className="text-sm text-destructive">{t('profile.profilePrivacySettingIsUnavailablePleaseTryAgain')}</p>
          )}
          <p role="status" aria-live="polite" className="text-sm">{privacyMessage}</p>
          {privacyError && <p role="alert" className="text-sm text-destructive">{privacyError}</p>}
        </section>
      )}

      {isOwnProfile && (
        <section aria-labelledby="review-priority-heading" className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="review-priority-heading" className="text-sm font-semibold">{t('profile.reviewPriority')}</h2>
              {reviewPriorityStatus === 'ready' && reviewPriority ? (
                <>
                  <p className="mt-1 text-sm font-semibold">{t(`profile.priority.${reviewPriority.priority}`)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{reviewPriority.message}</p>
                </>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground" role="status">
                  {t(reviewPriorityStatus === 'error' ? 'profile.priorityError' : 'profile.loadingPriority')}
                </p>
              )}
            </div>
            {reviewPriorityStatus === 'ready' && reviewPriority && (
              <button type="button" onClick={() => setReviewPriorityOpen(true)} className="rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">{t('profile.viewDetails')}</button>
            )}
          </div>
          {reviewPriorityOpen && reviewPriority && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setReviewPriorityOpen(false)}>
              <div role="dialog" aria-modal="true" aria-labelledby="review-priority-dialog-title" className="w-full max-w-md rounded-2xl border border-border bg-background p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
                <div className="flex items-center justify-between gap-3">
                  <h2 id="review-priority-dialog-title" className="text-xl font-semibold">{t('profile.reviewPriority2')}</h2>
                  <button type="button" aria-label={t('profile.closeReviewPriority')} onClick={() => setReviewPriorityOpen(false)} className="rounded-md border border-border px-3 py-1">{t('profile.x')}</button>
                </div>
                <p className="mt-4 font-semibold">{t(`profile.priority.${reviewPriority.priority}`)}</p>
                <p className="mt-2 text-sm">{reviewPriority.message}</p>
                <p className="mt-3 text-sm text-muted-foreground">{t('profile.distinctStoriesReviewed')}{reviewPriority.reviewCount}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t('profile.commentsAndAnnotationsOnAnotherAuthorsPublishedStory')}</p>
              </div>
            </div>
          )}
        </section>
      )}

      <ReadingLibrary key={isOwnProfile ? 'own' : profile.username} username={profile.username} isOwnProfile={isOwnProfile} />

      
  <div className="space-y-2">
    <h2 className="text-sm font-semibold text-muted-foreground">{t('profile.storiesAuthored')}</h2>

    <div className="space-y-3">
      {profile.stories_authored.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('profile.noPublishedStoriesYet')}</p>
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
              alt={t('storyFeedPage.coverOf', { title: story.storyTitle })}
              className="h-28 w-20 flex-none rounded-md object-cover"
            />

            <div className="flex min-w-0 flex-col items-start gap-2">
              <h3 className="text-lg font-semibold">
                {story.storyTitle}
              </h3>

              <p className="text-sm text-muted-foreground">{t('collaboratingStories.by')}{' '}{profile.username}
              </p>

              <Link
                to={
                  isOwnProfile
                    ? `/editor?storyId=${encodeURIComponent(story.storyId)}`
                    : `/story/${encodeURIComponent(story.storyId)}`
                }
                className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
              >
                {t(isOwnProfile ? 'profile.editStory' : 'profile.readStory')}
              </Link>
              {isOwnProfile && <Link
                to={`/statistics/${encodeURIComponent(story.storyId)}`}
                className="rounded-md border border-border px-3 py-2 text-sm font-semibold hover:bg-muted"
              >{t('profile.viewStatistics')}</Link>}
            </div>
          </article>
        )
      })}
    </div>
  </div>
      
  {isOwnProfile && (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-muted-foreground">{t('profile.readingList')}{readingList.length}{t('profile.text')}</h2>

      {readingError && (
        <p role="alert" className="text-sm text-destructive">
          {readingError}
        </p>
      )}

      {!readingError && readingList.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('profile.noBookmarkedStoriesYet')}</p>
      )}

      <div className="space-y-3">
        {readingList.map((story) => (
          <article
            key={story.storyId}
            className="flex gap-4 rounded-xl border border-border bg-card p-4"
          >
            <img
              src={story.coverUrl || placeholderCover}
              alt={t('storyFeedPage.coverOf', { title: story.storyTitle })}
              className="h-28 w-20 flex-none rounded-md object-cover"
            />

            <div className="flex min-w-0 flex-col items-start gap-2">
              <h3 className="text-lg font-semibold">
                {story.storyTitle}
              </h3>

              <p className="text-sm text-muted-foreground">{t('collaboratingStories.by')}{' '}{story.author}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/story/${encodeURIComponent(story.storyId)}`}
                  className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
                >{t('profile.readStory')}</Link>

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
