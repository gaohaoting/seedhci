"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react"
import { createMessageDeck, fetchMessages, type SeedMessage } from "@/lib/seed-messages"
import { BackgroundVideo, type BackgroundVideoHandle } from "./background-video"
import { HeroCopy } from "./hero-copy"
import { buildLayout, isInTree, type SceneLayout } from "./scene-layout"
import type { SeedFieldHandle } from "./seed-field"
import { SeedReader } from "./seed-reader"
import { SiteHeader } from "./site-header"

const SeedField = dynamic(() => import("./seed-field").then((m) => m.SeedField), { ssr: false })

const COOLDOWN_MS = 1000
const REFRESH_MS = 20000
const randomBetween = (min: number, max: number) => min + Math.random() * (max - min)
const seedBurst = () => 3 + Math.floor(Math.random() * 3)

export function SeedExperience() {
  const [layout, setLayout] = useState<SceneLayout | null>(null)
  const [videoReady, setVideoReady] = useState(false)
  const [seedsReady, setSeedsReady] = useState(false)
  const [reading, setReading] = useState<SeedMessage | null>(null)
  const [, setLocked] = useState(false)
  const [deck] = useState(createMessageDeck)

  const layoutRef = useRef<SceneLayout | null>(null)
  const videoRef = useRef<BackgroundVideoHandle>(null)
  const seedsRef = useRef<SeedFieldHandle>(null)
  const copyRef = useRef<HTMLDivElement>(null)
  const readingRef = useRef(false)
  const lockedRef = useRef(false)
  const lockStartRef = useRef(0)

  const ready = videoReady && seedsReady

  useEffect(() => {
    const measure = () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const portrait = vw / vh < 1
      const copy = copyRef.current?.getBoundingClientRect()
      const next = buildLayout(vw, vh, {
        left: !portrait && copy ? copy.right + 16 : 0,
        top: portrait && copy ? copy.bottom + 12 : 72,
        bottom: portrait ? 96 : 24,
      })
      layoutRef.current = next
      setLayout(next)
    }
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  // Messages left in VR appear here without reloading the page. If they can't be loaded, the last ones stay.
  useEffect(() => {
    const abort = new AbortController()
    const refresh = () => {
      if (document.hidden) return
      fetchMessages(abort.signal)
        .then(deck.update)
        .catch((e) => !abort.signal.aborted && console.warn(e))
    }
    refresh()
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      abort.abort()
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [deck])

  const unlock = useCallback(() => {
    const wait = Math.max(0, COOLDOWN_MS - (performance.now() - lockStartRef.current))
    window.setTimeout(() => {
      lockedRef.current = false
      setLocked(false)
    }, wait)
  }, [])

  const shakeTree = useCallback(() => {
    if (lockedRef.current || readingRef.current) return
    lockedRef.current = true
    lockStartRef.current = performance.now()
    setLocked(true)
    const shaking = videoRef.current?.shake() ?? false
    seedsRef.current?.release(seedBurst())
    if (!shaking) unlock()
  }, [unlock])

  // Ambient wind only carries seeds off the tree; it never sways the tree and runs on its own clock.
  useEffect(() => {
    if (!ready) return
    let timer = 0
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!readingRef.current) seedsRef.current?.release(seedBurst())
        schedule()
      }, randomBetween(5000, 7000))
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [ready])

  const openSeed = useCallback(
    (id: number) => {
      readingRef.current = true
      seedsRef.current?.select(id)
      seedsRef.current?.setPaused(true)
      videoRef.current?.pause()
      setReading(deck.next())
    },
    [deck],
  )

  const closeReader = useCallback(() => {
    readingRef.current = false
    setReading(null)
    seedsRef.current?.deselect()
    seedsRef.current?.setPaused(false)
    videoRef.current?.resume()
  }, [])

  const handlePointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const l = layoutRef.current
    if (!l || readingRef.current) return
    const hit = seedsRef.current?.hitTest(e.clientX, e.clientY) ?? null
    seedsRef.current?.setHovered(hit)
    const overTree = !lockedRef.current && isInTree(l, e.clientX, e.clientY)
    e.currentTarget.style.cursor = hit !== null || overTree ? "pointer" : "default"
  }, [])

  const handlePointerLeave = useCallback(() => seedsRef.current?.setHovered(null), [])

  const handleClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const l = layoutRef.current
      if (!l || readingRef.current) return
      const hit = seedsRef.current?.hitTest(e.clientX, e.clientY) ?? null
      if (hit !== null) openSeed(hit)
      else if (isInTree(l, e.clientX, e.clientY)) shakeTree()
    },
    [openSeed, shakeTree],
  )

  const handleVideoReady = useCallback(() => setVideoReady(true), [])
  const handleSeedsReady = useCallback(() => setSeedsReady(true), [])

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-background text-foreground">
      <div
        className="absolute inset-0 z-0 transition-opacity duration-1000"
        style={{ opacity: ready ? 1 : 0 }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      >
        <BackgroundVideo
          ref={videoRef}
          rect={layout?.video ?? null}
          portrait={layout?.portrait ?? false}
          onReady={handleVideoReady}
          onShakeEnd={unlock}
        />
        <div aria-hidden className="scene-scrim pointer-events-none absolute inset-0" />
        {layout && <SeedField controlRef={seedsRef} layoutRef={layoutRef} onReady={handleSeedsReady} />}
      </div>

      <SiteHeader />
      <HeroCopy ref={copyRef} visible={ready && reading === null} />

      {reading && <SeedReader key={reading.id} message={reading} onClose={closeReader} />}

      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center transition-opacity duration-700"
        style={{ opacity: ready ? 0 : 1 }}
      >
        {!ready && (
          <p className="flex items-center gap-3 font-mono text-xs tracking-[0.2em] text-muted-foreground">
            <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-seed" />
            Planting the tree…
          </p>
        )}
      </div>
    </main>
  )
}
