'use client'

import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { isStandalone, promptInstall, useInstallPrompt } from '@/lib/pwa-install'

/**
 * "Download Now" at the foot of the side menu: installs the app. Where the
 * browser offers no install dialog (iPhone and iPad, Firefox, or an app that is
 * already installed) a tap explains how to add it by hand. Hidden inside the
 * installed app.
 */
export function DownloadAppButton() {
  const offer = useInstallPrompt()
  // Decided after mount: the server cannot know how the page was opened.
  const [available, setAvailable] = useState(false)
  const [help, setHelp] = useState<string | null>(null)

  useEffect(() => setAvailable(!isStandalone()), [])

  if (!available) return null

  const download = () => {
    if (offer) return promptInstall()
    setHelp(
      /iphone|ipad|ipod/i.test(window.navigator.userAgent)
        ? 'Tap the Share button, then “Add to Home Screen”.'
        : 'Open your browser menu, then choose “Install app” or “Add to Home screen”.'
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={download}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c9a227] px-4 py-3 text-sm font-semibold text-[#161616] transition-colors hover:bg-[#e6c757] active:scale-[0.98]"
      >
        <Download size={18} aria-hidden="true" />
        Download Now
      </button>
      {help && (
        <p role="status" className="mt-2 text-center text-xs text-gray-300">
          {help}
        </p>
      )}
    </div>
  )
}
