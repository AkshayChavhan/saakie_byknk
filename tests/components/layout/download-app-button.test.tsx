import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DownloadAppButton } from '@/components/pwa/download-app-button'

describe('DownloadAppButton', () => {
  it('explains how to add the app when the browser offers no install dialog', () => {
    render(<DownloadAppButton />)
    fireEvent.click(screen.getByRole('button', { name: 'Download Now' }))
    expect(screen.getByRole('status')).toHaveTextContent('Add to Home screen')
  })

  it('opens the install dialog the browser offered before the menu was opened', async () => {
    const prompt = vi.fn(() => Promise.resolve())
    window.dispatchEvent(
      Object.assign(new Event('beforeinstallprompt'), {
        prompt,
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      })
    )
    render(<DownloadAppButton />)
    fireEvent.click(screen.getByRole('button', { name: 'Download Now' }))
    await waitFor(() => expect(prompt).toHaveBeenCalledOnce())
  })
})
