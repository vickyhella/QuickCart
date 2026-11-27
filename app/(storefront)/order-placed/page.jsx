'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Footer from '@/components/Footer'
import Navbar from '@/components/Navbar'
import { useAppContext } from '@/context/AppContext'
import { trackPurchase } from '@/lib/analytics'

export default function OrderPlaced() {
  const [orderNumber, setOrderNumber] = useState('')
  const { setCartItems } = useAppContext()
  const purchaseTrackedRef = useRef(false)

  useEffect(() => {
    const currentOrderNumber = new URLSearchParams(window.location.search).get('orderNumber') || ''
    setOrderNumber(currentOrderNumber)
    if (currentOrderNumber) setCartItems({})
  }, [setCartItems])

  useEffect(() => {
    if (!orderNumber || purchaseTrackedRef.current) return
    purchaseTrackedRef.current = true

    const storageKey = `ginnynana-ga-purchase:${orderNumber}`
    try {
      if (window.localStorage.getItem(storageKey)) return
    } catch {
      // Storage can be unavailable in private browsing; tracking is best effort.
    }

    fetch('/api/orders/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderNumber }),
    }).then(async (response) => {
      if (!response.ok) return null
      return response.json()
    }).then((order) => {
      if (!order) return
      trackPurchase(order)
      try {
        window.localStorage.setItem(storageKey, '1')
      } catch {
        // Storage can be unavailable in private browsing; tracking is best effort.
      }
    }).catch(() => {})
  }, [orderNumber])

  return (
    <main className="min-h-screen bg-[#fffdfa] text-[#302522]">
      <Navbar />
      <section className="px-5 py-24 text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-green-100 text-green-800 flex items-center justify-center text-3xl">✓</div>
        <h1 className="font-serif text-4xl mt-6">Payment confirmed</h1>
        <p className="text-[#6e5c55] mt-3">Thank you for your order. PayPal confirmed your payment.</p>
        {orderNumber && <p className="mt-4 text-sm">Order number: <strong>{orderNumber}</strong></p>}
        <Link href="/all-products" className="ui-button ui-button--primary mt-8">Continue shopping</Link>
      </section>
      <Footer />
    </main>
  )
}
