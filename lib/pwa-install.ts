'use client'

import { useSyncExternalStore } from 'react'

/**
 * The browser's install offer, shared by the install banner and the side menu.
 *
 * `beforeinstallprompt` fires once, early in a visit, often before the side
 * menu has ever been opened, so it is caught here when this module loads and
 * held until something asks for it.
 */

// The `beforeinstallprompt` event isn't in the TS DOM lib yet.
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function set(event: BeforeInstallPromptEvent | null) {
  deferred = event
  listeners.forEach((listener) => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    set(event as BeforeInstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => set(null))
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The held install offer, or null when the browser has not made one. */
export function useInstallPrompt() {
  return useSyncExternalStore(subscribe, () => deferred, () => null)
}

/** Opens the browser's install dialog. An offer can only be used once. */
export async function promptInstall() {
  const event = deferred
  if (!event) return
  await event.prompt()
  await event.userChoice
  set(null)
}

/** Whether the site is already running as the installed app. */
export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}
