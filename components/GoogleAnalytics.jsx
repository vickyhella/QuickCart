'use client'

import Script from 'next/script'
import { useEffect } from 'react'
import { markAnalyticsReady } from '@/lib/analytics'

const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,}$/

export default function GoogleAnalytics({ measurementId }) {
  const id = String(measurementId || '').trim().toUpperCase()
  const enabled = MEASUREMENT_ID_PATTERN.test(id)

  useEffect(() => {
    if (!enabled) return
    const notifyReady = () => markAnalyticsReady()
    if (window.__quickcartGaReady) {
      notifyReady()
      return
    }
    window.addEventListener('quickcart:ga-ready', notifyReady)
    return () => window.removeEventListener('quickcart:ga-ready', notifyReady)
  }, [enabled])

  if (!enabled) return null

  return (
    <>
      <Script
        id="ga4-script"
        src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=window.gtag||gtag;gtag('js',new Date());gtag('config','${id}');window.__quickcartGaReady=true;window.dispatchEvent(new Event('quickcart:ga-ready'));`}
      </Script>
    </>
  )
}
