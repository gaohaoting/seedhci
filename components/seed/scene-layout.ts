export const VIDEO_ASPECT = 16 / 9

/** Tree geometry in normalized video coordinates (0–1), measured from the wisteria footage. */
export const TREE = {
  cx: 0.75,
  cy: 0.55,
  halfW: 0.25,
  halfH: 0.25,
  hit: { cx: 0.75, cy: 0.6, rx: 0.26, ry: 0.33 },
}

/** Where the 12 resting seeds sit on the canopy, branches and around the trunk. */
export const TREE_ANCHORS: [number, number][] = [
  [0.57, 0.46],
  [0.63, 0.37],
  [0.7, 0.33],
  [0.79, 0.35],
  [0.87, 0.39],
  [0.93, 0.48],
  [0.61, 0.6],
  [0.69, 0.5],
  [0.83, 0.53],
  [0.9, 0.63],
  [0.67, 0.73],
  [0.84, 0.75],
]

export type Rect = { x: number; y: number; w: number; h: number }

export type SceneLayout = {
  vw: number
  vh: number
  portrait: boolean
  video: Rect
  tree: { cx: number; cy: number; halfW: number; halfH: number }
  safeLeft: number
  safeTop: number
  safeBottom: number
}

export function computeVideoRect(vw: number, vh: number): { portrait: boolean; rect: Rect } {
  const portrait = vw / vh < 1
  if (portrait) {
    // Keep the whole tree in frame: the video must span at least 2× the viewport width
    // (tree center sits at 75%), and is anchored to the bottom so the title owns the top.
    const w = Math.max(vw * 2, Math.min(vw * 2.3, vh * 0.8 * VIDEO_ASPECT))
    const h = w / VIDEO_ASPECT
    return { portrait, rect: { x: vw * 0.5 - TREE.cx * w, y: vh - h * 0.94, w, h } }
  }
  const scale = Math.max(vw / VIDEO_ASPECT, vh) / vh
  const h = vh * scale
  const w = h * VIDEO_ASPECT
  return { portrait, rect: { x: (vw - w) * 0.95, y: (vh - h) * 0.5, w, h } }
}

export function buildLayout(
  vw: number,
  vh: number,
  safe: { left: number; top: number; bottom: number },
): SceneLayout {
  const { portrait, rect } = computeVideoRect(vw, vh)
  return {
    vw,
    vh,
    portrait,
    video: rect,
    tree: {
      cx: rect.x + TREE.cx * rect.w,
      cy: rect.y + TREE.cy * rect.h,
      halfW: TREE.halfW * rect.w,
      halfH: TREE.halfH * rect.h,
    },
    safeLeft: safe.left,
    safeTop: safe.top,
    safeBottom: safe.bottom,
  }
}

export function videoPoint(layout: SceneLayout, u: number, v: number) {
  return { x: layout.video.x + u * layout.video.w, y: layout.video.y + v * layout.video.h }
}

export function isInTree(layout: SceneLayout, x: number, y: number) {
  const { video: r } = layout
  const dx = (x - (r.x + TREE.hit.cx * r.w)) / (TREE.hit.rx * r.w)
  const dy = (y - (r.y + TREE.hit.cy * r.h)) / (TREE.hit.ry * r.h)
  return dx * dx + dy * dy <= 1
}
