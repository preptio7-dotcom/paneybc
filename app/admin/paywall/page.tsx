'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminHeader } from '@/components/admin-header'

type QueueItem = {
  userId: string
  name: string
  email: string
  status: string
  paidUntil: string | null
  grandfatheredUntil: string | null
  effectiveAccess: string
}

type AuditLog = {
  id: number
  action: string
  actorId: string
  note: string | null
  createdAt: string
}

type Prices = { monthlyPkr: number; yearlyPkr: number }

const METHODS = ['JazzCash', 'Easypaisa', 'Bank', 'Cash'] as const
const FILTERS: { key: string; label: string }[] = [
  { key: 'pending_payment', label: 'Pending payment' },
  { key: 'expired_unpaid', label: 'Expired / unpaid' },
  { key: 'locked', label: 'Locked' },
  { key: 'paid', label: 'Paid' },
]

export default function AdminPaywallPage() {
  const [filter, setFilter] = useState('pending_payment')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [items, setItems] = useState<QueueItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState({ text: '', kind: 'info' as 'info' | 'error' | 'success' })
  const [prices, setPrices] = useState<Prices>({ monthlyPkr: 300, yearlyPkr: 300 })
  const [priceEditorOpen, setPriceEditorOpen] = useState(false)
  const [monthlyInput, setMonthlyInput] = useState('')
  const [yearlyInput, setYearlyInput] = useState('')
  const [savingPrices, setSavingPrices] = useState(false)

  // Modals
  const [markPaidOpen, setMarkPaidOpen] = useState(false)
  const [markPaidUserId, setMarkPaidUserId] = useState('')
  const [markPaidPlan, setMarkPaidPlan] = useState<'monthly' | 'yearly'>('monthly')
  const [markPaidAmount, setMarkPaidAmount] = useState('')
  const [markPaidMethod, setMarkPaidMethod] = useState('JazzCash')
  const [markPaidReference, setMarkPaidReference] = useState('')
  const [markPaidPreview, setMarkPaidPreview] = useState<string | null>(null)
  const [markPaidLoading, setMarkPaidLoading] = useState(false)

  const [lockOpen, setLockOpen] = useState(false)
  const [lockUserId, setLockUserId] = useState('')
  const [lockNote, setLockNote] = useState('')

  const [unlockOpen, setUnlockOpen] = useState(false)
  const [unlockUserId, setUnlockUserId] = useState('')
  const [unlockNote, setUnlockNote] = useState('')

  const [auditOpen, setAuditOpen] = useState(false)
  const [auditUserId, setAuditUserId] = useState('')
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])

  const fetchQueue = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/admin/paywall/queue?filter=${filter}&page=${page}&pageSize=${pageSize}`,
        { credentials: 'include', cache: 'no-store' }
      )
      if (!res.ok) throw new Error('Failed to load queue')
      const data = await res.json()
      setItems(data.items || [])
      setTotal(data.total || 0)
    } catch (e) {
      setMsg({ text: String((e as Error)?.message || 'Failed to load queue'), kind: 'error' })
    } finally {
      setLoading(false)
    }
  }, [filter, page, pageSize])

  const fetchPrices = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/paywall/prices', { credentials: 'include', cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setPrices({ monthlyPkr: Number(data.monthlyPkr) || 300, yearlyPkr: Number(data.yearlyPkr) || 300 })
      }
    } catch {}
  }, [])

  const computePreview = useCallback(() => {
    const months = markPaidPlan === 'monthly' ? 1 : 12
    const d = new Date()
    d.setMonth(d.getMonth() + months)
    return d.toISOString()
  }, [markPaidPlan])

  useEffect(() => {
    setMarkPaidPreview(computePreview())
  }, [computePreview])

  useEffect(() => {
    fetchQueue()
    fetchPrices()
  }, [filter, page, pageSize, fetchQueue, fetchPrices])

  async function api(path: string, body: unknown) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Request failed')
    return data
  }

  async function handleMarkPaid() {
    if (!markPaidReference.trim()) {
      setMsg({ text: 'Reference is required', kind: 'error' })
      return
    }
    setMarkPaidLoading(true)
    try {
      await api('/api/admin/paywall/mark-paid', {
        userId: markPaidUserId,
        plan: markPaidPlan,
        amountPkr: Number(markPaidAmount) || undefined,
        method: markPaidMethod,
        reference: markPaidReference,
      })
      setMsg({ text: 'Marked paid successfully', kind: 'success' })
      closeMarkPaid()
      fetchQueue()
    } catch (e) {
      setMsg({ text: String((e as Error)?.message || 'Failed to mark paid'), kind: 'error' })
    } finally {
      setMarkPaidLoading(false)
    }
  }

  async function handleLock() {
    if (!lockNote.trim()) {
      setMsg({ text: 'Note is required to lock', kind: 'error' })
      return
    }
    try {
      await api('/api/admin/paywall/lock', { userId: lockUserId, note: lockNote })
      setMsg({ text: 'User locked', kind: 'success' })
      setLockOpen(false)
      setLockNote('')
      fetchQueue()
    } catch (e) {
      setMsg({ text: String((e as Error)?.message || 'Failed to lock'), kind: 'error' })
    }
  }

  async function handleUnlock() {
    if (!unlockNote.trim()) {
      setMsg({ text: 'Note is required to unlock', kind: 'error' })
      return
    }
    try {
      await api('/api/admin/paywall/unlock', { userId: unlockUserId, note: unlockNote })
      setMsg({ text: 'User unlocked', kind: 'success' })
      setUnlockOpen(false)
      setUnlockNote('')
      fetchQueue()
    } catch (e) {
      setMsg({ text: String((e as Error)?.message || 'Failed to unlock'), kind: 'error' })
    }
  }

  async function handleUpdatePrices() {
    setSavingPrices(true)
    try {
      await api('/api/admin/paywall/prices', { monthlyPkr: Number(monthlyInput), yearlyPkr: Number(yearlyInput) })
      setMsg({ text: 'Prices updated', kind: 'success' })
      setPriceEditorOpen(false)
      fetchPrices()
    } catch (e) {
      setMsg({ text: String((e as Error)?.message || 'Failed to update prices'), kind: 'error' })
    } finally {
      setSavingPrices(false)
    }
  }

  async function loadAudit(userId: string) {
    setAuditUserId(userId)
    try {
      const res = await fetch(`/api/admin/paywall/audit?userId=${encodeURIComponent(userId)}`, {
        credentials: 'include',
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        setAuditLogs(data.logs || [])
      }
      setAuditOpen(true)
    } catch {
      setMsg({ text: 'Failed to load audit history', kind: 'error' })
    }
  }

  function openMarkPaid(userId: string) {
    setMarkPaidUserId(userId)
    setMarkPaidPlan('monthly')
    setMarkPaidAmount(String(prices.monthlyPkr))
    setMarkPaidMethod('JazzCash')
    setMarkPaidReference('')
    setMarkPaidPreview(null)
    setMarkPaidOpen(true)
  }

  function closeMarkPaid() {
    setMarkPaidOpen(false)
    setMarkPaidPreview(null)
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800'
      case 'locked': return 'bg-amber-100 text-amber-800'
      case 'grandfathered': return 'bg-emerald-100 text-emerald-800'
      case 'pending_payment': return 'bg-slate-100 text-slate-700'
      default: return 'bg-slate-100 text-slate-700'
    }
  }

  const accessColor = (access: string) => {
    switch (access) {
      case 'full': return 'text-green-700'
      case 'readonly': return 'text-amber-700'
      case 'blocked': return 'text-red-700'
      default: return 'text-slate-500'
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <>
      <AdminHeader />
      <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: '#0B1120' }}>Paywall Access</h1>
          <p className="text-slate-600 text-sm">Admin-controlled paid access. Feature flag gated: no user-visible change until <code className="font-mono text-xs">PAYWALL_ENFORCED=true</code>.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setMonthlyInput(String(prices.monthlyPkr))
              setYearlyInput(String(prices.yearlyPkr))
              setPriceEditorOpen((v) => !v)
            }}
            className="px-3 py-1.5 rounded text-sm border border-slate-200 bg-white hover:bg-slate-50"
            title="Edit default prices"
          >
            Edit prices
          </button>
          <span className="text-xs text-slate-500">
            Monthly {prices.monthlyPkr} PKR · Yearly {prices.yearlyPkr} PKR
          </span>
        </div>
      </div>

      {priceEditorOpen && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-semibold text-slate-700 mb-3">
            Default plan prices (used on the public /pricing page and as mark-paid defaults)
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-slate-600">
              Monthly (PKR)
              <input
                type="number"
                min={0}
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                className="mt-1 block w-40 rounded border border-slate-300 px-3 py-1.5 text-sm"
              />
            </label>
            <label className="text-sm text-slate-600">
              Yearly (PKR)
              <input
                type="number"
                min={0}
                value={yearlyInput}
                onChange={(e) => setYearlyInput(e.target.value)}
                className="mt-1 block w-40 rounded border border-slate-300 px-3 py-1.5 text-sm"
              />
            </label>
            <button
              onClick={handleUpdatePrices}
              disabled={savingPrices}
              className="px-3 py-1.5 rounded text-sm bg-[#0B1120] text-white disabled:opacity-50"
            >
              {savingPrices ? 'Saving...' : 'Save prices'}
            </button>
            <button
              onClick={() => setPriceEditorOpen(false)}
              className="px-3 py-1.5 rounded text-sm border border-slate-200 bg-white hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {msg.text && (
        <div className={`mb-4 p-3 rounded text-sm border ${
          msg.kind === 'success' ? 'bg-green-50 border-green-200 text-green-800' :
          msg.kind === 'error' ? 'bg-red-50 border-red-200 text-red-800' :
          'bg-slate-50 border-slate-200 text-slate-800'
        }`}>{msg.text}</div>
      )}

      {/* Queue table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap sm:justify-start">
          <span className="text-sm font-semibold text-slate-700">Access queue</span>
          <div className="flex gap-1 overflow-x-auto sm:overflow-visible">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => { setFilter(f.key); setPage(1) }}
                className={`px-3 py-1 rounded-md text-sm border transition ${
                  filter === f.key ? 'bg-[#0B1120] text-white border-[#0B1120]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="p-6 text-center text-slate-500">Loading…</div>
        ) : (
          <table className="w-full text-sm divide-y divide-slate-100">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">User</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-left font-semibold">Access</th>
                <th className="px-4 py-3 text-left font-semibold">Paid until</th>
                <th className="px-4 py-3 text-left font-semibold">Grandfathered until</th>
                <th className="px-4 py-3 text-left font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No users in this queue.</td></tr>
              ) : (
                items.map((it) => (
                  <tr key={it.userId} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3">
                      <div className="font-medium">{it.name}</div>
                      <div className="text-xs text-slate-500">{it.email} · {it.userId}</div>
                    </td>
                    <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${statusColor(it.status)}`}><span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />{it.status}</span></td>
                    <td className="px-4 py-3"><span className={`font-medium ${accessColor(it.effectiveAccess)}`}>{it.effectiveAccess}</span></td>
                    <td className="px-4 py-3 text-slate-600">{it.paidUntil ? new Date(it.paidUntil).toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{it.grandfatheredUntil ? new Date(it.grandfatheredUntil).toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-3 flex gap-2 flex-wrap">
                      <button onClick={() => openMarkPaid(it.userId)} className="px-2.5 py-1 rounded text-xs border border-green-200 bg-green-50 text-green-700 hover:bg-green-100">Mark paid</button>
                      {it.status !== 'locked' ? (
                        <button onClick={() => { setLockUserId(it.userId); setLockNote(''); setLockOpen(true) }} className="px-2.5 py-1 rounded text-xs border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100">Lock</button>
                      ) : (
                        <button onClick={() => { setUnlockUserId(it.userId); setUnlockNote(''); setUnlockOpen(true) }} className="px-2.5 py-1 rounded text-xs border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100">Unlock</button>
                      )}
                      <button onClick={() => loadAudit(it.userId)} className="px-2.5 py-1 rounded text-xs border border-slate-200 bg-white text-slate-700 hover:bg-slate-50">Audit</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
          <span className="text-xs text-slate-600">Showing {items.length} of {total}</span>
          <div className="flex gap-2">
            <button disabled={page === 1} onClick={() => setPage(p => p - 1)} className="px-3 py-1 rounded text-sm border border-slate-200 bg-white disabled:opacity-50 disabled:cursor-not-allowed">Prev</button>
            <span className="px-3 py-1 text-xs text-slate-600">Page {page} of {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="px-3 py-1 rounded text-sm border border-slate-200 bg-white disabled:opacity-50 disabled:cursor-not-allowed">Next</button>
            <label className="flex items-center gap-1 text-xs text-slate-600">
              <span>Page size</span>
              <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1) }} className="border border-slate-200 rounded px-1 py-0.5 text-xs bg-white">
                {[10, 20, 50].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Mark paid modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ display: markPaidOpen ? 'flex' : 'none' }}>
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={closeMarkPaid} />
        <div className="relative bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl border border-slate-200">
          <h2 className="text-lg font-bold mb-4" style={{ color: '#0B1120' }}>Mark user paid</h2>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Plan</label>
              <div className="flex gap-2">
                {['monthly', 'yearly'].map((p) => (
                  <button
                    key={p}
                    onClick={() => setMarkPaidPlan(p === 'monthly' ? 'monthly' : 'yearly')}
                    className={`flex-1 py-2 rounded border text-sm font-medium transition ${
                      markPaidPlan === p ? 'bg-[#0B1120] text-white border-[#0B1120]' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {p === 'monthly' ? 'Monthly (1 month)' : 'Yearly (12 months)'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (PKR)</label>
              <input
                type="number"
                value={markPaidAmount}
                onChange={e => setMarkPaidAmount(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 bg-white focus:border-[#0B1120] focus:ring-1 focus:ring-[#0B1120] outline-none text-sm"
                placeholder={String(markPaidPlan === 'monthly' ? prices.monthlyPkr : prices.yearlyPkr)}
              />
              <p className="text-xs text-slate-500">Defaults to plan price from settings; editable per payment.</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Method</label>
              <select value={markPaidMethod} onChange={e => setMarkPaidMethod(e.target.value as any)} className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-sm">
                {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction reference <span className="text-red-600">*</span></label>
              <input
                value={markPaidReference}
                onChange={e => setMarkPaidReference(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 bg-white focus:border-[#0B1120] focus:ring-1 focus:ring-[#0B1120] outline-none text-sm"
                placeholder="e.g. JazzCash txn reference"
              />
            </div>
            {markPaidPreview && (
              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Resulting paid_until</label>
                <p className="text-sm text-slate-600">{new Date(markPaidPreview).toLocaleString()}</p>
              </div>
            )}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button onClick={closeMarkPaid} className="px-4 py-2 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50">Cancel</button>
            <button onClick={handleMarkPaid} disabled={markPaidLoading || !markPaidReference.trim()} className="px-5 py-2 rounded bg-[#0B1120] text-white font-semibold disabled:opacity-60 disabled:cursor-not-allowed hover:bg-slate-800">{markPaidLoading ? 'Saving…' : 'Mark paid'}</button>
          </div>
        </div>
      </div>

      {/* Lock / Unlock modals */}
      <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ display: lockOpen || unlockOpen ? 'flex' : 'none' }}>
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { setLockOpen(false); setUnlockOpen(false) }} />
        <div className="relative bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl border border-slate-200">
          <h2 className="text-lg font-bold mb-4" style={{ color: '#0B1120' }}>{lockOpen ? 'Lock user' : 'Unlock user'}</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Note <span className="text-red-600">*</span></label>
            <textarea
              value={lockOpen ? lockNote : unlockNote}
              onChange={e => { if (lockOpen) setLockNote(e.target.value); else setUnlockNote(e.target.value) }}
              rows={3}
              className="w-full px-3 py-2 rounded border border-slate-300 bg-white focus:border-[#0B1120] focus:ring-1 focus:ring-[#0B1120] outline-none text-sm"
              placeholder="Reason for lock/unlock"
            />
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button onClick={() => { setLockOpen(false); setUnlockOpen(false) }} className="px-4 py-2 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50">Cancel</button>
            <button
              onClick={lockOpen ? handleLock : handleUnlock}
              className={`px-5 py-2 rounded font-semibold disabled:opacity-60 disabled:cursor-not-allowed ${
                lockOpen ? 'bg-amber-600 text-white hover:bg-amber-700' : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {lockOpen ? 'Lock user' : 'Unlock user'}
            </button>
          </div>
        </div>
      </div>

      {/* Audit history modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ display: auditOpen ? 'flex' : 'none' }}>
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setAuditOpen(false)} />
        <div className="relative bg-white rounded-xl p-6 max-w-lg w-full mx-4 shadow-xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold" style={{ color: '#0B1120' }}>Access audit — {auditUserId}</h2>
            <button onClick={() => setAuditOpen(false)} className="p-1 rounded hover:bg-slate-100 text-slate-500">✕</button>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-slate-500 text-center py-8">No audit records.</p>
          ) : (
            <table className="w-full text-sm divide-y divide-slate-100">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-3 text-left font-semibold">Action</th><th className="px-4 py-3 text-left font-semibold">Actor</th><th className="px-4 py-3 text-left font-semibold">Note</th><th className="px-4 py-3 text-left font-semibold">At</th></tr>
              </thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id} className="text-sm">
                    <td className="px-4 py-2 font-medium text-slate-700 capitalize">{l.action.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2 text-slate-600">{l.actorId}</td>
                    <td className="px-4 py-2 text-slate-600">{l.note || '—'}</td>
                    <td className="px-4 py-2 text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      </div>
    </>
  )
}
