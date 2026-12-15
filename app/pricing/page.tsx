'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Navigation } from '@/components/navigation'
import { PRICING_COPY } from '@/lib/copy'
import { GRANDFATHER_UNTIL } from '@/lib/config'
import { useAuth } from '@/lib/auth-context'

type Prices = { monthlyPkr: number; yearlyPkr: number }

type AccessInfo = {
  access: 'full' | 'readonly' | 'blocked'
  paidUntil: string | null
  grandfatheredUntil: string | null
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000

function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export default function PricingPage() {
  const { user } = useAuth()
  const [prices, setPrices] = useState<Prices>({ monthlyPkr: 300, yearlyPkr: 300 })
  const [accessInfo, setAccessInfo] = useState<AccessInfo | null>(null)
  const [countdown, setCountdown] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  })

  // Fetch public pricing prices (no auth needed)
  useEffect(() => {
    let cancelled = false
    fetch('/api/public/pricing', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setPrices({ monthlyPkr: data.monthlyPkr ?? 300, yearlyPkr: data.yearlyPkr ?? 300 })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Countdown to grandfather deadline
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date()
      const diff = GRANDFATHER_UNTIL.getTime() - now.getTime()
      if (diff <= 0) {
        setCountdown({ days: 0, hours: 0, minutes: 0, seconds: 0 })
        clearInterval(interval)
        return
      }
      const days = Math.floor(diff / ONE_DAY_MS)
      const hours = Math.floor((diff % ONE_DAY_MS) / (60 * 60 * 1000))
      const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000))
      const seconds = Math.floor((diff % (60 * 1000)) / 1000)
      setCountdown({ days, hours, minutes, seconds })
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  // Check user access when logged in (non-blocking)
  useEffect(() => {
    if (!user) {
      setAccessInfo(null)
      return
    }
    fetch('/api/me/access', { credentials: 'include', cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setAccessInfo({
          access: data.access,
          paidUntil: data.paidUntil ?? null,
          grandfatheredUntil: data.grandfatheredUntil ?? null,
        })
      })
      .catch(() => setAccessInfo(null))
  }, [user])

  const isLoggedIn = Boolean(user)
  const now = Date.now()
  const isPaid = Boolean(
    accessInfo?.paidUntil && new Date(accessInfo.paidUntil).getTime() > now
  )
  const isGrandfathered = Boolean(
    accessInfo?.grandfatheredUntil && new Date(accessInfo.grandfatheredUntil).getTime() > now
  )
  // Grandfathered users still have free access, but must be able to pay early.
  const hasPaidAccess = isLoggedIn && isPaid

  const handleChoosePlan = (plan: 'monthly' | 'yearly') => {
    if (!isLoggedIn) {
      window.location.href = '/auth/login'
      return
    }
    if (isPaid) {
      window.location.href = '/dashboard'
      return
    }
    const buyPlan = plan === 'monthly' ? 'one_month' : 'lifetime'
    window.location.href = `/buy-subscription?plan=${buyPlan}`
  }

  return (
    <div className="min-h-screen bg-background-light">
      <Navigation />

      <main className="pt-[90px] pb-16">
        {/* Header */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-text-dark mb-6 tracking-tight">
            {PRICING_COPY.pageTitle}
          </h1>
          <p className="text-lg text-text-light max-w-2xl mx-auto">
            {PRICING_COPY.pageSubtitle}
          </p>
        </div>

        {/* Grandfather banner */}
        {countdown.days > 0 || countdown.hours > 0 || countdown.minutes > 0 || countdown.seconds > 0 ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-10">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-6 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-3 mb-2">
                <span className="text-emerald-700">🎓</span>
                <span className="font-semibold text-emerald-800 text-sm">
                  {PRICING_COPY.grandfatherBanner}
                </span>
              </div>
              <div className="flex items-center justify-center sm:justify-start gap-2 mt-2">
                <span className="text-xs font-bold text-emerald-700">
                  {PRICING_COPY.grandfatherCountdownPrefix}
                </span>
                <span className="text-sm font-mono text-emerald-800">
                  {String(countdown.days).padStart(2, '0')}d{' '}
                  {String(countdown.hours).padStart(2, '0')}h{' '}
                  {String(countdown.minutes).padStart(2, '0')}m{' '}
                  {String(countdown.seconds).padStart(2, '0')}s
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mb-10">
            <div className="rounded-xl border border-green-100 bg-green-50 p-6 text-center">
              <p className="font-semibold text-green-800 text-sm">
                Grandfathered access ended on 31 January 2027. Choose a plan below to continue.
              </p>
            </div>
          </div>
        )}

        {/* Plans */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-xl sm:text-2xl font-bold text-text-dark mb-8 text-center">
            {PRICING_COPY.plansHeading}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* Monthly Card */}
            <Card className="border-primary-green/20 hover:border-primary-green/40 transition-all relative group">
              <CardHeader className="pt-6 pb-4">
                <div className="flex items-start gap-2 mb-3">
                  <Badge variant="default" className="bg-primary-green/10 text-primary-green border-primary-green/20">
                    {PRICING_COPY.monthly.badge}
                  </Badge>
                </div>
                <CardTitle className="text-2xl font-bold text-text-dark">
                  {PRICING_COPY.monthly.name}
                </CardTitle>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-4xl font-bold text-text-dark">PKR {prices.monthlyPkr}</span>
                  <span className="text-lg text-text-light">{PRICING_COPY.monthly.priceLabel}</span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-3">
                  {PRICING_COPY.monthly.features.map((feature, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-text-light">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary-green shrink-0 mt-1"></span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter className="pb-6 pt-4">
                <Button
                  className="w-full bg-primary-green text-white hover:bg-green-800 text-sm font-medium py-3"
                  onClick={() => handleChoosePlan('monthly')}
                  disabled={hasPaidAccess}
                >
                  {hasPaidAccess ? 'You have access' : PRICING_COPY.ctaMonthly}
                </Button>
              </CardFooter>
            </Card>

            {/* Yearly Card */}
            <Card className="border-primary-green hover:bg-primary-green/5 transition-all relative group ring-2 ring-primary-green/10">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10">
                <Badge variant="default" className="bg-primary-green/10 text-primary-green border-primary-green/20">
                  {PRICING_COPY.yearly.badge}
                </Badge>
              </div>
              <CardHeader className="pt-10 pb-4">
                <CardTitle className="text-2xl font-bold text-text-dark">
                  {PRICING_COPY.yearly.name}
                </CardTitle>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-4xl font-bold text-text-dark">PKR {prices.yearlyPkr}</span>
                  <span className="text-lg text-text-light">{PRICING_COPY.yearly.priceLabel}</span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-3">
                  {PRICING_COPY.yearly.features.map((feature, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-text-light">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary-green shrink-0 mt-1"></span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter className="pb-6 pt-4">
                <Button
                  className="w-full bg-primary-green text-white hover:bg-green-800 text-sm font-medium py-3"
                  onClick={() => handleChoosePlan('yearly')}
                  disabled={hasPaidAccess}
                >
                  {hasPaidAccess ? 'You have access' : PRICING_COPY.ctaYearly}
                </Button>
              </CardFooter>
            </Card>
          </div>

          {/* Grandfathered user: free access now, can pay early */}
          {isLoggedIn && isGrandfathered && !isPaid && (
            <div className="mt-12 rounded-xl border border-emerald-100 bg-emerald-50 p-6 text-center">
              <p className="font-semibold text-emerald-800 text-sm mb-2">
                You have free access until {formatDate(accessInfo?.grandfatheredUntil ?? GRANDFATHER_UNTIL)}.
              </p>
              <p className="text-emerald-700 text-xs">
                You can pay now — your paid plan starts after your free access ends, so you lose nothing.
                Your progress is always saved.
              </p>
            </div>
          )}

          {/* Logged in but no free/paid access */}
          {isLoggedIn && !isPaid && !isGrandfathered && (
            <div className="mt-12 rounded-xl border border-amber-100 bg-amber-50 p-6 text-center">
              <p className="font-semibold text-amber-800 text-sm mb-2">
                You don&apos;t have active access yet. Make a payment and share your transaction reference
                with support to activate.
              </p>
              <Button
                variant="outline"
                asChild
                className="border-amber-200 text-amber-700 hover:bg-amber-100"
              >
                <Link href="/buy-subscription">Buy subscription</Link>
              </Button>
            </div>
          )}

          {/* Footer notes */}
          <div className="mt-12 text-center">
            <p className="text-sm text-text-light mb-2">{PRICING_COPY.footerNote}</p>
            <p className="text-sm text-text-light italic">{PRICING_COPY.contactNote}</p>
          </div>
        </div>
      </main>
    </div>
  )
}
