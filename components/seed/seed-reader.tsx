"use client"

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import type { SeedMessage } from "@/lib/seed-messages"

type Props = { message: SeedMessage; onClose: () => void }

const CHAR_MS = 24

export function SeedReader({ message, onClose }: Props) {
  const chars = useMemo(() => Array.from(message.text), [message.text])
  const [shown, setShown] = useState(0)
  const closeRef = useRef<HTMLButtonElement>(null)
  const done = shown >= chars.length

  useEffect(() => {
    if (done) return
    const id = window.setTimeout(() => setShown((n) => n + 1), CHAR_MS)
    return () => window.clearTimeout(id)
  }, [shown, done])

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      previous?.focus?.({ preventScroll: true })
    }
  }, [onClose])

  const trapFocus = (e: KeyboardEvent) => {
    if (e.key === "Tab") {
      e.preventDefault()
      closeRef.current?.focus()
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Seed message"
      aria-describedby="seed-reader-body"
      className="fixed inset-0 z-40 flex animate-in fade-in duration-500"
      onKeyDown={trapFocus}
    >
      <div aria-hidden className="absolute inset-0 bg-background/70 backdrop-blur-[3px]" onClick={onClose} />
      <div className="pointer-events-none relative flex h-full w-full max-w-3xl flex-col justify-center px-6 md:px-12 lg:px-16">
        <div className="pointer-events-auto flex flex-col gap-6">
          <p
            id="seed-reader-body"
            onClick={() => setShown(chars.length)}
            className="text-[21px] font-normal leading-[1.6] text-foreground text-pretty max-h-[65dvh] overflow-y-auto break-words"
          >
            <span className="sr-only">{message.text}</span>
            <span aria-hidden>
              {chars.slice(0, shown).join("")}
              {!done && <span className="caret ml-0.5 inline-block h-[0.9em] w-[0.06em] translate-y-[0.1em] bg-accent-glow" />}
            </span>
          </p>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-foreground/25 px-4 py-2 text-sm text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            Close <span aria-hidden>↖</span>
          </button>
        </div>
      </div>
    </div>
  )
}
