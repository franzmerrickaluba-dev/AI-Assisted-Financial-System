import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AUTH_SESSION_CHANGED_EVENT,
  getCurrentIdentity,
  getCurrentProfileImage,
  getDisplayNameFromIdentity,
  updateProfileImage,
} from '../auth/rbac'
import { ProfileAvatar, buildInitials } from '../components/ProfileAvatar'
import './settings.css'

const tabItems = ['All', 'About', 'Friends', 'Photos', 'Reels', 'More']

async function fileToProfileData(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const nextImage = new Image()
      nextImage.onload = () => resolve(nextImage)
      nextImage.onerror = () => reject(new Error('Unable to load selected image.'))
      nextImage.src = objectUrl
    })

    const canvas = document.createElement('canvas')
    const size = 320
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Unable to prepare profile image.')
    }

    const cropSize = Math.min(image.width, image.height)
    const cropX = (image.width - cropSize) / 2
    const cropY = (image.height - cropSize) / 2
    context.drawImage(image, cropX, cropY, cropSize, cropSize, 0, 0, size, size)
    return canvas.toDataURL('image/jpeg', 0.86)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function SettingsPage() {
  const readCurrentUser = () => {
    const identity = getCurrentIdentity()
    return {
      identity,
      displayName: getDisplayNameFromIdentity(identity) || 'Guest User',
      profileImage: getCurrentProfileImage(),
    }
  }

  const [{ identity, displayName, profileImage }, setCurrentUser] = useState(readCurrentUser)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const sync = () => setCurrentUser(readCurrentUser())
    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const handleRemovePhoto = async () => {
    if (!identity) return
    if (!profileImage) return

    setProfileError('')
    setIsSavingProfile(true)
    try {
      const updatedAccount = await updateProfileImage(identity, null)
      setCurrentUser({
        identity,
        displayName: updatedAccount?.name || displayName,
        profileImage: updatedAccount?.profileImageData || '',
      })
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Unable to remove profile image.')
    } finally {
      setIsSavingProfile(false)
    }
  }

  const handleProfileFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !identity) return

    setProfileError('')
    setIsSavingProfile(true)
    try {
      const profileData = await fileToProfileData(file)
      const updatedAccount = await updateProfileImage(identity, profileData)
      setCurrentUser({
        identity,
        displayName: updatedAccount?.name || displayName,
        profileImage: updatedAccount?.profileImageData || profileData,
      })
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Unable to update profile image.')
    } finally {
      setIsSavingProfile(false)
      event.target.value = ''
    }
  }

  return (
    <main className="settings-page">
      <div className="settings-shell">
        <section className="settings-hero">
          <div className="settings-cover" />

          <div className="settings-profile-row">
            <div className="settings-profile-main centered">
              <div className="settings-avatar-wrap">
                <ProfileAvatar
                  className="settings-avatar"
                  name={displayName}
                  imageSrc={profileImage}
                  fallback={buildInitials(displayName)}
                  ariaLabel={`${displayName} profile picture`}
                />
                <button
                  type="button"
                  className="settings-avatar-edit"
                  aria-label="Edit profile picture"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSavingProfile}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 20h4.5L19 9.5 14.5 5 4 15.5z" />
                    <path d="M12.5 7 17 11.5" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="settings-avatar-remove"
                  onClick={handleRemovePhoto}
                  disabled={isSavingProfile || !profileImage}
                  aria-label="Remove profile picture"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 3h6l1 2h4" />
                    <path d="M5 5h14" />
                    <path d="M7 7v13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
                </button>
                <input
                  ref={fileInputRef}
                  className="settings-hidden-input"
                  type="file"
                  accept="image/*"
                  onChange={handleProfileFileChange}
                />
              </div>
              <div className="settings-profile-copy centered">
                <h1>{displayName}</h1>
                <p>Profile and account preferences</p>
                {isSavingProfile ? (
                  <span className="settings-profile-note">Saving profile photo...</span>
                ) : null}
                {profileError ? (
                  <span className="settings-profile-note error">{profileError}</span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="settings-tabbar">
            <div className="settings-tabs">
              {tabItems.map((item, index) => (
                <button key={item} type="button" className={index === 0 ? 'active' : ''}>
                  {item}
                </button>
              ))}
            </div>
            <button type="button" className="settings-more-button" aria-label="More tab actions">
              ...
            </button>
          </div>
        </section>

        <section className="settings-grid">
          <aside className="settings-left-column">
            <article className="settings-card settings-lock-card">
              <div className="settings-lock-icon">⛨</div>
              <div>
                <strong>You locked your profile</strong>
                <button type="button">Learn more</button>
              </div>
            </article>

            <Link to="/home" className="settings-back-link">
              Back to Home
            </Link>
          </aside>

          <div className="settings-right-column">
            <article className="settings-card settings-composer-card">
              <div className="settings-composer-top">
                <ProfileAvatar
                  className="settings-composer-mini-avatar"
                  name={displayName}
                  imageSrc={profileImage}
                  fallback={buildInitials(displayName)}
                />
                <div className="settings-newsfeed-label">News Feed</div>
              </div>
            </article>

            <article className="settings-card settings-post-card empty">
              <div className="settings-post-body empty" />
            </article>
          </div>
        </section>
      </div>
    </main>
  )
}

export default SettingsPage
