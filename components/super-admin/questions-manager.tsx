'use client'

/*
 * Recovery questions: numbered list with add/edit in place and two-tap
 * remove. Ids never change (player rows point at them) — only the
 * wording edits. Every word arrives via props — nothing hardcoded.
 */

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface QuestionsManagerCopy {
  heading: string
  body: string
  placeholder: string
  addLabel: string
  editLabel: string
  removeLabel: string
  confirmTitle: string
  confirmBody: string
  confirmLabel: string
  cancelLabel: string
  saveLabel: string
  savingLabel: string
  savedTitle: string
  removedTitle: string
  errLabel: string
  staleLabel: string
  failedLabel: string
}

interface QuestionRow {
  id: string
  question: string
}

const field =
  'min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const iconBtn =
  'flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60'

export function QuestionsManager({ copy }: { copy: QuestionsManagerCopy }) {
  const [rows, setRows] = useState<QuestionRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftBad, setDraftBad] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setFailed(false)
    try {
      const res = await authedFetch('/api/super-admin/questions', { session: true })
      if (!res.ok) {
        setFailed(true)
        setRows(null)
        return
      }
      const data = await res.json()
      setRows(data.questions ?? [])
    } catch {
      setFailed(true)
      setRows(null)
    }
  }

  useEffect(() => {
    let live = true
    const run = async () => {
      try {
        const res = await authedFetch('/api/super-admin/questions', { session: true })
        if (!live) return
        if (!res.ok) {
          setFailed(true)
          setRows(null)
          return
        }
        const data = await res.json()
        setRows(data.questions ?? [])
      } catch {
        if (!live) return
        setFailed(true)
        setRows(null)
      }
    }
    run()
    return () => {
      live = false
    }
  }, [])

  const valid = (v: string) => v.trim().length >= 1 && v.trim().length <= 300

  const onAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!valid(draft)) {
      setDraftBad(true)
      return
    }
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: draft.trim() }),
        session: true,
      })
      if (!res.ok) {
        setFailed(true)
        return
      }
      toast.show({ title: copy.savedTitle, body: '', tone: 'success' })
      setDraft('')
      setDraftBad(false)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const onEdit = async (id: string) => {
    if (busy) return
    if (!valid(draft)) {
      setDraftBad(true)
      return
    }
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/questions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, question: draft.trim() }),
        session: true,
      })
      if (!res.ok) {
        setFailed(true)
        return
      }
      toast.show({ title: copy.savedTitle, body: '', tone: 'success' })
      setEditingId(null)
      setDraft('')
      setDraftBad(false)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const onRemove = async (id: string) => {
    if (busy) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/questions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
        session: true,
      })
      if (!res.ok) {
        setFailed(true)
        setConfirmId(null)
        return
      }
      toast.show({ title: copy.removedTitle, body: '', tone: 'success' })
      setConfirmId(null)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const startEdit = (row: QuestionRow) => {
    setConfirmId(null)
    setEditingId(row.id)
    setDraft(row.question)
    setDraftBad(false)
    setFailed(false)
  }

  return (
    <section className="mt-4 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10 md:p-6">
      <h2 className="text-xl font-extrabold tracking-tight text-white">{copy.heading}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.body}</p>

      {failed && (
        <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {copy.failedLabel}
        </p>
      )}

      <ol className="mt-4 space-y-2">
        {rows?.map((row, i) => {
          const confirming = confirmId === row.id
          const editing = editingId === row.id
          return (
            <li key={row.id} className="rounded-2xl bg-white/[0.02] p-3.5 ring-1 ring-white/10">
              {editing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    onEdit(row.id)
                  }}
                  noValidate
                  className="flex flex-col gap-2"
                >
                  <input
                    suppressHydrationWarning
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value)
                      setDraftBad(false)
                    }}
                    aria-invalid={draftBad}
                    placeholder={copy.placeholder}
                    className={field}
                  />
                  {draftBad && <p role="alert" className="text-[13px] font-bold text-red-200">{copy.errLabel}</p>}
                  <div className="flex gap-2">
                    <button
                      suppressHydrationWarning
                      type="submit"
                      disabled={busy}
                      className={`${iconBtn} bg-gradient-to-b from-red to-[#a31212] px-5 text-white hover:scale-[1.02]`}
                    >
                      {busy ? copy.savingLabel : copy.saveLabel}
                    </button>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => {
                        setEditingId(null)
                        setDraftBad(false)
                      }}
                      disabled={busy}
                      className={`${iconBtn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
                    >
                      <X aria-hidden className="h-4 w-4" />
                      {copy.cancelLabel}
                    </button>
                  </div>
                </form>
              ) : confirming ? (
                <div>
                  <p className="text-[13px] font-extrabold text-red-100">{copy.confirmTitle}</p>
                  <p className="mt-0.5 text-xs font-semibold text-red-200/80">{copy.confirmBody}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => onRemove(row.id)}
                      disabled={busy}
                      className={`${iconBtn} bg-red px-5 text-white hover:scale-[1.02]`}
                    >
                      {copy.confirmLabel}
                    </button>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => setConfirmId(null)}
                      disabled={busy}
                      className={`${iconBtn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
                    >
                      <X aria-hidden className="h-4 w-4" />
                      {copy.cancelLabel}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.05] text-[13px] font-black text-white/70 ring-1 ring-white/10">
                    {i + 1}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-[14px] font-bold text-white">{row.question}</p>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => startEdit(row)}
                    aria-label={`${copy.editLabel} ${i + 1}`}
                    className={`${iconBtn} px-3 text-white/70 ring-white/15 hover:bg-white/[0.05] hover:text-white`}
                  >
                    <Pencil aria-hidden className="h-4 w-4" />
                  </button>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => setConfirmId(row.id)}
                    aria-label={`${copy.removeLabel} ${i + 1}`}
                    className={`${iconBtn} px-3 text-red-200/80 ring-red/30 hover:bg-red-500/10 hover:text-red-200`}
                  >
                    <Trash2 aria-hidden className="h-4 w-4" />
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ol>

      <form onSubmit={onAdd} noValidate className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          suppressHydrationWarning
          value={editingId ? '' : draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setDraftBad(false)
          }}
          disabled={editingId !== null}
          aria-invalid={draftBad && editingId === null}
          placeholder={copy.placeholder}
          aria-label={copy.addLabel}
          className={`${field} sm:flex-1`}
        />
        <button
          suppressHydrationWarning
          type="submit"
          disabled={busy || editingId !== null}
          className={`${iconBtn} justify-center bg-gradient-to-b from-red to-[#a31212] px-5 text-white hover:scale-[1.02] sm:w-auto`}
        >
          <Plus aria-hidden className="h-4 w-4" />
          {copy.addLabel}
        </button>
      </form>
      {draftBad && editingId === null && <p role="alert" className="mt-2 text-[13px] font-bold text-red-200">{copy.errLabel}</p>}
    </section>
  )
}
