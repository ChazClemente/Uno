'use client'

import { useEffect } from 'react'

export function RegisterServiceWorker() {
  useEffect(() => {
    // Hindi sinusunod ng iPhone Safari ang userScalable, kaya hinaharang dito ang pinch.
    const stop = (event: Event) => event.preventDefault()
    document.addEventListener('gesturestart', stop)
    return () => document.removeEventListener('gesturestart', stop)
  }, [])
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
  }, [])
  return null
}
