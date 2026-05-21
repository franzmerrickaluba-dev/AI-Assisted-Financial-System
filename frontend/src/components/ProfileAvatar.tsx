import { useEffect, useState } from 'react'
import {
  AUTH_SESSION_CHANGED_EVENT,
  getCurrentIdentity,
  getCurrentProfileImage,
  getDisplayNameFromIdentity,
} from '../auth/rbac'

type ProfileAvatarProps = {
  className: string
  name: string
  imageSrc?: string | null
  fallback?: string
  ariaLabel?: string
}

export function buildInitials(name: string): string {
  return (
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((chunk) => chunk[0]?.toUpperCase() ?? '')
      .join('') || '--'
  )
}

export function ProfileAvatar({
  className,
  name,
  imageSrc,
  fallback,
  ariaLabel,
}: ProfileAvatarProps) {
  const initials = fallback || buildInitials(name)

  return (
    <div
      className={className}
      aria-label={ariaLabel}
      style={{
        overflow: 'hidden',
        position: 'relative',
        borderRadius: '50%',
        aspectRatio: '1 / 1',
      }}
    >
      {imageSrc ? (
        <img
          src={imageSrc}
          alt=""
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
            borderRadius: 'inherit',
            display: 'block',
          }}
        />
      ) : (
        initials
      )}
    </div>
  )
}

type CurrentUserAvatarProps = {
  className: string
  ariaLabel?: string
}

export function CurrentUserAvatar({ className, ariaLabel }: CurrentUserAvatarProps) {
  const readCurrent = () => {
    const identity = getCurrentIdentity()
    const name = getDisplayNameFromIdentity(identity)
    return {
      name,
      imageSrc: getCurrentProfileImage(),
    }
  }

  const [current, setCurrent] = useState(readCurrent)

  useEffect(() => {
    const sync = () => setCurrent(readCurrent())
    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return (
    <ProfileAvatar
      className={className}
      name={current.name}
      imageSrc={current.imageSrc}
      ariaLabel={ariaLabel}
    />
  )
}
