'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import {
  Dialog,
  DialogContent,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Check, Zap, X } from 'lucide-react'
import Link from 'next/link'
import { useSubscriptionStatus } from '@/hooks/use-subscription-status'

export function SubscriptionPopup() {
  const pathname = usePathname()
  const { user, loading } = useAuth()
  const { isSubscribed } = useSubscriptionStatus()
  const [isOpen, setIsOpen] = useState(false)
  const [hasChecked24h, setHasChecked24h] = useState(false)
  const [prices, setPrices] = useState({ onetimePkr: 300 })

  // Price comes from the admin paywall settings (same source as /pricing)
  useEffect(() => {
    let cancelled = false
    fetch('/api/public/pricing', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setPrices({
            onetimePkr: Number(data.onetimePkr) || Number(data.yearlyPkr) || 300,
          })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    // Only show to logged-in students (not admin/super_admin)
    if (!loading && user && user.role === 'student' && !hasChecked24h) {
      // Don't show if user already has active subscription
      if (isSubscribed) {
        setHasChecked24h(true)
        return
      }
      
      // Check 24-hour dismiss time
      const lastDismissTime = localStorage.getItem('subscription_popup_last_dismiss')
      if (lastDismissTime) {
        const lastDismiss = new Date(lastDismissTime)
        const now = new Date()
        const hoursSinceDismiss = (now.getTime() - lastDismiss.getTime()) / (1000 * 60 * 60)
        
        if (hoursSinceDismiss < 24) {
          setHasChecked24h(true)
          return // Don't show within 24 hours of last dismissal
        }
      }
      
      setHasChecked24h(true)
      
      // Show popup after 3 seconds
      const timer = setTimeout(() => {
        setIsOpen(true)
      }, 3000)
      return () => clearTimeout(timer)
    }
  }, [user, loading, isSubscribed, hasChecked24h])

  const handleClose = () => {
    setIsOpen(false)
    localStorage.setItem('subscription_popup_last_dismiss', new Date().toISOString())
  }

  // Close popup when user navigates to subscription page
  useEffect(() => {
    if (pathname === '/buy-subscription') {
      handleClose()
    }
  }, [pathname])

  if (!user || user.role !== 'student') {
    return null
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="w-[95vw] max-w-sm md:max-w-lg max-h-[85vh] overflow-hidden rounded-2xl p-0 gap-0 shadow-2xl border-0">
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 z-50 p-1 hover:bg-gray-100 rounded-full transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5 text-gray-600" />
        </button>

        <div className="overflow-y-auto max-h-[85vh] scrollbar-hide">
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 pt-8 pb-6 text-white">
            <h2 className="text-2xl md:text-3xl font-bold mb-2">Unlock Full Access</h2>
            <p className="text-blue-100 text-sm">One payment for lifetime access to all practice tests</p>
          </div>

          {/* Content */}
          <div className="px-6 py-6 space-y-6">
            {/* One-time plan */}
            <Link href="/buy-subscription" className="block">
              <div className="relative p-5 border-2 border-emerald-500 rounded-xl bg-gradient-to-br from-emerald-50 to-transparent hover:shadow-lg transition-all cursor-pointer group">
                <div className="absolute -top-3 right-4 bg-emerald-500 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  One-time
                </div>

                <div className="space-y-3 pt-1">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Full Access</h3>
                    <p className="text-xs text-gray-600">Lifetime access to every practice test</p>
                  </div>

                  <div className="border-t border-emerald-200 pt-3">
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-bold text-emerald-600">PKR {prices.onetimePkr.toLocaleString()}</span>
                      <span className="text-xs text-gray-600">one-time</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                      <span className="text-xs text-gray-700">All practice tests & mock tests</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                      <span className="text-xs text-gray-700">Progress saved</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                      <span className="text-xs text-gray-700">No recurring charges</span>
                    </div>
                  </div>

                  <Button className="w-full text-xs md:text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold group-hover:shadow-md transition-all">
                    Get Full Access
                  </Button>
                </div>
              </div>
            </Link>

            {/* Footer */}
            <div className="pt-4 border-t border-gray-200">
              <p className="text-xs text-gray-600 text-center mb-3">
                ✓ Secure payment via Nayapay, Easypaisa, Bank Transfer
              </p>
              <Button
                variant="ghost"
                onClick={handleClose}
                className="w-full text-gray-700 hover:bg-gray-100"
              >
                Maybe Later
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
