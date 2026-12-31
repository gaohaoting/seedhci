"use client"

import { asset } from "@/lib/config"
import { Suspense, useEffect, useImperativeHandle, useMemo, useRef, type Ref, type RefObject } from "react"
import { Canvas, useFrame, useLoader } from "@react-three/fiber"
import * as THREE from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js"
import { TREE_ANCHORS, videoPoint, type SceneLayout } from "./scene-layout"

export type SeedFieldHandle = {
  release: (count: number) => number
  hitTest: (x: number, y: number) => number | null
  setHovered: (id: number | null) => void
  select: (id: number) => void
  deselect: () => void
  setPaused: (paused: boolean) => void
}

type Props = {
  layoutRef: RefObject<SceneLayout | null>
  onReady: () => void
  controlRef: Ref<SeedFieldHandle>
}

const SEED_URL = asset("/models/seed-animated.glb")
const PAPPUS_COLOR = new THREE.Color("#e4fbff")
const BODY_COLOR = new THREE.Color("#8fe0f2")
const GLOW_COLOR = new THREE.Color("#9fe6f5")
const TAU = Math.PI * 2
const FADE_OUT_S = 1.8
const GROW_S = 1.4
const MIN_HIT_PX = 22
const HOVER_BOOST = 0.06
const HOVER_BRIGHTEN = 0.9
const GLOW_REST = 0.7
const GLOW_HOVER = 1
const GLOW_SIZE = 2.9
const GLOW_SIZE_HOVER = 3.9
/** Fixed presentation tilt so the pappus reads as an open umbrella while staying upright. */
const VIEW_TILT = 0.42
/** Polar UV projection of the GLB's pappus sphere: the top pole maps to this point. */
const UV_CENTER = { u: 0.51, v: 0.5 }

type Slot = {
  id: number
  mode: "tree" | "air" | "empty"
  group: THREE.Group
  mixer: THREE.AnimationMixer
  pappusMats: THREE.MeshBasicMaterial[]
  bodyMats: THREE.MeshBasicMaterial[]
  glow: THREE.SpriteMaterial
  glowSprite: THREE.Sprite
  anchor: [number, number]
  bornAt: number
  releasedAt: number
  life: number
  emptyUntil: number
  startX: number
  startY: number
  startRadius: number
  dir: number
  speed: number
  lift: number
  rise: number
  bobAmp: number
  bobFreq: number
  bobPhase: number
  hoverMix: number
  sx: number
  sy: number
  radius: number
  opacity: number
}

type Controller = {
  slots: Slot[]
  simT: number
  paused: boolean
  hovered: number | null
  selected: number | null
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const smooth01 = (x: number) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}
/** Distance travelled when velocity eases from 0 to 1 with time constant tau (no overshoot, no stop). */
const easedTravel = (t: number, tau: number) => t - tau * (1 - Math.exp(-t / tau))

/**
 * Feathery pappus drawn in the GLB's polar UV layout: many long, hair-thin filaments that fade out
 * toward the tips, each with fine barbs along its outer half. White on black so it doubles as its
 * own alpha mask under additive blending.
 */
function makePappusTexture() {
  const size = 1024
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = size
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#000"
  ctx.fillRect(0, 0, size, size)
  ctx.lineCap = "round"

  const cx = UV_CENTER.u * size
  const cy = UV_CENTER.v * size
  const count = 72
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU + rand(-0.03, 0.03)
    const inner = size * 0.035
    const outer = size * rand(0.36, 0.46)
    const bend = rand(-0.06, 0.06)
    const strength = rand(0.55, 1)
    const point = (t: number) => {
      const r = lerp(inner, outer, t)
      const a = angle + bend * Math.sin(t * Math.PI)
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, a }
    }

    const steps = 28
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps
      const t1 = (s + 1) / steps
      const p0 = point(t0)
      const p1 = point(t1)
      const fade = Math.pow(1 - t0, 1.4) * Math.min(1, t0 * 6 + 0.25)
      ctx.strokeStyle = `rgba(255,255,255,${(0.95 * fade * strength).toFixed(3)})`
      ctx.lineWidth = lerp(9, 3, t0)
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()
    }

    for (let t = 0.42; t < 0.98; t += 0.022) {
      const p = point(t)
      const tipFade = Math.pow(1 - t, 0.9)
      const len = size * lerp(0.012, 0.026, Math.sin(((t - 0.42) / 0.56) * Math.PI))
      ctx.strokeStyle = `rgba(255,255,255,${(0.6 * tipFade * strength).toFixed(3)})`
      ctx.lineWidth = 3.5
      for (const side of [-1, 1]) {
        const a = p.a + side * 0.55
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len)
        ctx.stroke()
      }
    }
  }

  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.03)
  core.addColorStop(0, "rgba(255,255,255,0.55)")
  core.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = core
  ctx.fillRect(cx - size * 0.03, cy - size * 0.03, size * 0.06, size * 0.06)

  const tex = new THREE.CanvasTexture(canvas)
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function makeGlowTexture() {
  const size = 64
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = size
  const ctx = canvas.getContext("2d")!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, "rgba(255,255,255,1)")
  g.addColorStop(0.2, "rgba(255,255,255,0.6)")
  g.addColorStop(0.5, "rgba(255,255,255,0.2)")
  g.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Makes the seed body and tail meshes slimmer and shorter in bind space, anchored at their top
 * where they meet the pappus. Geometry is shared by every skinned clone, so this runs once.
 */
function slimSeedBody(scene: THREE.Object3D) {
  scene.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh
    if (!mesh.isMesh) return
    const mat = mesh.material as THREE.MeshStandardMaterial
    if (mat.map || mesh.geometry.userData.slimmed) return
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute
    mesh.geometry.computeBoundingBox()
    const top = mesh.geometry.boundingBox!.max.y
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, pos.getX(i) * 0.45, top + (pos.getY(i) - top) * 0.55, pos.getZ(i) * 0.45)
    }
    pos.needsUpdate = true
    mesh.geometry.computeBoundingBox()
    mesh.geometry.computeBoundingSphere()
    mesh.geometry.userData.slimmed = true
  })
}

function createSlot(
  id: number,
  source: THREE.Object3D,
  clip: THREE.AnimationClip,
  pappusTex: THREE.Texture,
  glowTex: THREE.Texture,
): Slot {
  const model = cloneSkinned(source)
  const pappusMats: THREE.MeshBasicMaterial[] = []
  const bodyMats: THREE.MeshBasicMaterial[] = []

  model.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh
    if (!mesh.isMesh) return
    const isPappus = Boolean((mesh.material as THREE.MeshStandardMaterial).map)
    const mat = new THREE.MeshBasicMaterial({
      color: isPappus ? PAPPUS_COLOR : BODY_COLOR,
      map: isPappus ? pappusTex : null,
      alphaMap: isPappus ? pappusTex : null,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    mesh.material = mat
    mesh.frustumCulled = false
    ;(isPappus ? pappusMats : bodyMats).push(mat)
  })

  const mixer = new THREE.AnimationMixer(model)
  mixer.clipAction(clip).play()
  mixer.update(Math.random() * clip.duration)

  const glow = new THREE.SpriteMaterial({
    map: glowTex,
    color: GLOW_COLOR,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0,
  })
  const sprite = new THREE.Sprite(glow)
  sprite.scale.setScalar(GLOW_SIZE)
  sprite.position.y = 0.25

  const tilt = new THREE.Group()
  tilt.rotation.x = VIEW_TILT
  tilt.add(model)
  const group = new THREE.Group()
  group.add(sprite, tilt)

  return {
    id,
    mode: "tree",
    group,
    mixer,
    pappusMats,
    bodyMats,
    glow,
    glowSprite: sprite,
    anchor: TREE_ANCHORS[id % TREE_ANCHORS.length],
    bornAt: -100,
    releasedAt: 0,
    life: 14,
    emptyUntil: 0,
    startX: 0,
    startY: 0,
    startRadius: 0,
    dir: 1,
    speed: 0,
    lift: 0,
    rise: 0,
    bobAmp: 0,
    bobFreq: 0,
    bobPhase: 0,
    hoverMix: 0,
    sx: 0,
    sy: 0,
    radius: 0,
    opacity: 0,
  }
}

/** World-units-to-pixels scale; the GLB seed spans roughly 1.7 units, so this yields ~22–36px tall seeds. */
function seedRadius(layout: SceneLayout) {
  return layout.portrait ? clamp(layout.vw * 0.034, 12, 15) : clamp(layout.tree.halfW * 0.06, 14, 20)
}

function releaseSeeds(c: Controller, layout: SceneLayout | null, count: number) {
  if (!layout) return 0
  const candidates = c.slots.filter((s) => s.mode === "tree" && c.simT - s.bornAt > GROW_S)
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
  }
  const airR = seedRadius(layout)
  const minX = Math.max(layout.safeLeft, 0) + airR * 2
  const maxX = layout.vw - airR * 2
  const minY = layout.safeTop + airR * 2

  const chosen = candidates.slice(0, count)
  for (const s of chosen) {
    s.mode = "air"
    s.releasedAt = c.simT
    s.life = rand(12, 16)
    s.startX = s.sx
    s.startY = s.sy
    s.startRadius = s.radius

    const roomRight = maxX - s.sx
    const roomLeft = s.sx - minX
    s.dir = Math.random() < roomRight / Math.max(1, roomRight + roomLeft) ? 1 : -1
    const room = Math.max(0, s.dir > 0 ? roomRight : roomLeft)
    // Speed is chosen so the seed never reaches the edge of its area before it fades out.
    s.speed = Math.min(rand(7, 15), (room * 0.9) / s.life)

    const roomUp = Math.max(0, s.sy - minY)
    s.lift = Math.min(rand(28, 56), roomUp * 0.5)
    s.rise = Math.min(rand(1.5, 4), Math.max(0, roomUp - s.lift) / s.life)
    s.bobAmp = rand(2, 5)
    s.bobFreq = rand(0.07, 0.12)
    s.bobPhase = Math.random() * TAU
  }
  return chosen.length
}

function stepSwarm(c: Controller, layout: SceneLayout | null, delta: number) {
  if (!layout) return
  const dt = c.paused ? 0 : delta
  c.simT += dt
  const t = c.simT
  const { vw, vh } = layout
  const airR = seedRadius(layout)
  const restR = airR * 0.8

  for (const s of c.slots) {
    if (s.id === c.selected) continue
    let px = s.sx
    let py = s.sy

    if (s.mode === "empty") {
      if (t >= s.emptyUntil) {
        s.mode = "tree"
        s.bornAt = t
      } else {
        s.group.visible = false
        continue
      }
    }

    if (s.mode === "tree") {
      const a = videoPoint(layout, s.anchor[0], s.anchor[1])
      const grow = smooth01((t - s.bornAt) / GROW_S)
      px = a.x
      py = a.y
      s.radius = restR * (0.6 + 0.4 * grow)
      s.opacity = 0.85 * grow
      s.hoverMix = 0
      s.mixer.update(dt)
    } else {
      const age = t - s.releasedAt
      px = s.startX + s.dir * s.speed * easedTravel(age, 2.5)
      const bobRamp = smooth01(age / 4)
      py =
        s.startY -
        s.lift * smooth01(age / 3.2) -
        s.rise * easedTravel(age, 3) +
        Math.sin(age * s.bobFreq * TAU + s.bobPhase) * s.bobAmp * bobRamp -
        Math.sin(s.bobPhase) * s.bobAmp * bobRamp

      const hovered = c.hovered === s.id ? 1 : 0
      s.hoverMix += (hovered - s.hoverMix) * Math.min(1, delta * 10)
      s.radius = lerp(s.startRadius, airR, smooth01(age / 2.5)) * (1 + HOVER_BOOST * s.hoverMix)
      const fade = 1 - smooth01((age - (s.life - FADE_OUT_S)) / FADE_OUT_S)
      s.opacity = fade * 0.9 * (1 + HOVER_BOOST * s.hoverMix)
      s.mixer.update(dt)

      if (age >= s.life) {
        s.mode = "empty"
        s.emptyUntil = t + 4 + Math.random() * 3
        s.opacity = 0
      }
    }

    px = clamp(px, s.radius * 2, vw - s.radius * 2)
    py = clamp(py, Math.min(layout.safeTop + s.radius * 2, vh * 0.5), vh - layout.safeBottom - s.radius * 2)
    s.sx = px
    s.sy = py
    s.group.visible = s.opacity > 0.001
    s.group.position.set(px - vw / 2, vh / 2 - py, 0)
    s.group.scale.setScalar(s.radius)
    const lit = 1 + HOVER_BRIGHTEN * s.hoverMix
    for (const m of s.pappusMats) {
      m.opacity = s.opacity
      m.color.copy(PAPPUS_COLOR).multiplyScalar(lit)
    }
    for (const m of s.bodyMats) {
      m.opacity = s.opacity * 0.6
      m.color.copy(BODY_COLOR).multiplyScalar(lit)
    }
    s.glow.opacity = s.opacity * lerp(GLOW_REST, GLOW_HOVER, s.hoverMix)
    s.glowSprite.scale.setScalar(lerp(GLOW_SIZE, GLOW_SIZE_HOVER, s.hoverMix))
  }
}

function SeedSwarm({
  ctrl,
  layoutRef,
  onReady,
}: {
  ctrl: RefObject<Controller>
  layoutRef: RefObject<SceneLayout | null>
  onReady: () => void
}) {
  const gltf = useLoader(GLTFLoader, SEED_URL)
  const pappusTex = useMemo(makePappusTexture, [])
  const glowTex = useMemo(makeGlowTexture, [])
  const slots = useMemo(() => {
    slimSeedBody(gltf.scene)
    const clip = gltf.animations.find((a) => a.name === "SeedFloatLoop") ?? gltf.animations[0]
    return TREE_ANCHORS.map((_, i) => createSlot(i, gltf.scene, clip, pappusTex, glowTex))
  }, [gltf, pappusTex, glowTex])

  useEffect(() => {
    const c = ctrl.current
    c.slots = slots
    stepSwarm(c, layoutRef.current, 0)
    onReady()
    return () => {
      c.slots = []
      for (const s of slots) {
        s.mixer.stopAllAction()
        s.pappusMats.forEach((m) => m.dispose())
        s.bodyMats.forEach((m) => m.dispose())
        s.glow.dispose()
      }
    }
  }, [slots, ctrl, layoutRef, onReady])

  useFrame((_, delta) => stepSwarm(ctrl.current, layoutRef.current, Math.min(delta, 0.05)))

  return (
    <>
      {slots.map((s) => (
        <primitive key={s.id} object={s.group} />
      ))}
    </>
  )
}

export function SeedField({ layoutRef, onReady, controlRef }: Props) {
  const ctrl = useRef<Controller>({ slots: [], simT: 0, paused: false, hovered: null, selected: null })

  useImperativeHandle(
    controlRef,
    () => ({
      release: (count) => releaseSeeds(ctrl.current, layoutRef.current, count),
      hitTest(x, y) {
        let best: number | null = null
        let bestDist = Infinity
        for (const s of ctrl.current.slots) {
          if (s.mode !== "air" || s.opacity < 0.3) continue
          const d = Math.hypot(x - s.sx, y - s.sy)
          if (d <= Math.max(s.radius * 1.4, MIN_HIT_PX) && d < bestDist) {
            best = s.id
            bestDist = d
          }
        }
        return best
      },
      setHovered(id) {
        ctrl.current.hovered = id
      },
      select(id) {
        const c = ctrl.current
        c.selected = id
        c.hovered = null
        const s = c.slots.find((slot) => slot.id === id)
        if (s) s.life = Math.max(s.life, c.simT - s.releasedAt + 4)
      },
      deselect() {
        ctrl.current.selected = null
      },
      setPaused(paused) {
        ctrl.current.paused = paused
      },
    }),
    [layoutRef],
  )

  return (
    <Canvas
      orthographic
      flat
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 0, 1000], near: 1, far: 4000, zoom: 1 }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <Suspense fallback={null}>
        <SeedSwarm ctrl={ctrl} layoutRef={layoutRef} onReady={onReady} />
      </Suspense>
    </Canvas>
  )
}
