"use client"

import { memo, useEffect, useImperativeHandle, useRef, type CSSProperties, type Ref } from "react"
import { asset } from "@/lib/config"
import type { Rect } from "./scene-layout"

export type BackgroundVideoHandle = {
  /** Plays the tree sway from the reference clip, composited only inside the tree. Returns false if busy. */
  shake: () => boolean
  pause: () => void
  resume: () => void
}

type Props = {
  rect: Rect | null
  portrait: boolean
  onReady: () => void
  onShakeEnd: () => void
  ref?: Ref<BackgroundVideoHandle>
}

const PORTRAIT_MASK = "linear-gradient(to bottom, transparent 0%, #000 24%)"
/** Mask generated from the pixels that actually move in wisteria-shake.mp4: canopy, branches and trunk. */
const TREE_MASK = `url(${asset("/images/tree-sway-mask.png")})`
/** Frames 10–95 of the 24fps reference: skips the still pre-roll and ends once the tree has settled. */
const SWAY_START_S = 10 / 24
const SWAY_END_S = 95 / 24

type FrameVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number
  cancelVideoFrameCallback?: (id: number) => void
}

function BackgroundVideoImpl({ rect, portrait, onReady, onShakeEnd, ref }: Props) {
  const mainRef = useRef<HTMLVideoElement>(null)
  const swayRef = useRef<FrameVideo>(null)
  const callbacks = useRef({ onReady, onShakeEnd })
  const swaying = useRef(false)
  const frameHandle = useRef(0)

  useEffect(() => {
    callbacks.current = { onReady, onShakeEnd }
  }, [onReady, onShakeEnd])

  useEffect(() => {
    const video = mainRef.current
    const sway = swayRef.current
    if (!video || !sway) return
    let done = false
    const ready = () => {
      if (done) return
      done = true
      callbacks.current.onReady()
    }
    const fallback = window.setTimeout(() => {
      if (video.readyState >= 3) ready()
    }, 6000)
    if (video.readyState >= 4) ready()
    else video.addEventListener("canplaythrough", ready, { once: true })
    video.play().catch(() => {})

    const primeSway = () => {
      sway.currentTime = SWAY_START_S
    }
    if (sway.readyState >= 1) primeSway()
    else sway.addEventListener("loadedmetadata", primeSway, { once: true })

    return () => {
      video.removeEventListener("canplaythrough", ready)
      sway.removeEventListener("loadedmetadata", primeSway)
      window.clearTimeout(fallback)
      sway.cancelVideoFrameCallback?.(frameHandle.current)
      cancelAnimationFrame(frameHandle.current)
    }
  }, [])

  useImperativeHandle(ref, () => {
    const sway = () => swayRef.current

    const finish = () => {
      const v = sway()
      swaying.current = false
      if (v) {
        v.style.visibility = "hidden"
        v.pause()
        v.currentTime = SWAY_START_S
      }
      callbacks.current.onShakeEnd()
    }

    /** Reveals the tree layer exactly on its first presented frame and hides it on the settle frame. */
    const watch = (v: FrameVideo) => {
      if (v.requestVideoFrameCallback) {
        const tick = (_: number, meta: { mediaTime: number }) => {
          if (!swaying.current) return
          if (meta.mediaTime >= SWAY_END_S || v.ended) return finish()
          v.style.visibility = "visible"
          frameHandle.current = v.requestVideoFrameCallback!(tick)
        }
        frameHandle.current = v.requestVideoFrameCallback(tick)
      } else {
        const tick = () => {
          if (!swaying.current) return
          if (v.currentTime >= SWAY_END_S || v.ended) return finish()
          if (v.currentTime > SWAY_START_S) v.style.visibility = "visible"
          frameHandle.current = requestAnimationFrame(tick)
        }
        frameHandle.current = requestAnimationFrame(tick)
      }
    }

    return {
      shake() {
        const v = sway()
        if (!v || swaying.current || v.readyState < 2) return false
        swaying.current = true
        if (Math.abs(v.currentTime - SWAY_START_S) > 0.02) v.currentTime = SWAY_START_S
        v.play()
          .then(() => watch(v))
          .catch(finish)
        return true
      },
      pause() {
        mainRef.current?.pause()
        if (swaying.current) sway()?.pause()
      },
      resume() {
        mainRef.current?.play().catch(() => {})
        if (swaying.current) sway()?.play().catch(finish)
      },
    }
  }, [])

  const box: CSSProperties = rect
    ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h }
    : { inset: 0, width: "100%", height: "100%" }
  if (portrait) {
    box.maskImage = PORTRAIT_MASK
    box.WebkitMaskImage = PORTRAIT_MASK
  }

  const treeLayer: CSSProperties = {
    visibility: "hidden",
    maskImage: TREE_MASK,
    WebkitMaskImage: TREE_MASK,
    maskSize: "100% 100%",
    WebkitMaskSize: "100% 100%",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
  }

  return (
    <div aria-hidden className="pointer-events-none absolute" style={box}>
      <video
        ref={mainRef}
        className="absolute inset-0 h-full w-full object-cover"
        src={asset("/videos/wisteria-loop.mp4")}
        muted
        playsInline
        autoPlay
        loop
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
      />
      <video
        ref={swayRef}
        className="absolute inset-0 h-full w-full object-cover"
        style={treeLayer}
        src={asset("/videos/wisteria-shake.mp4")}
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
      />
    </div>
  )
}

export const BackgroundVideo = memo(BackgroundVideoImpl)
