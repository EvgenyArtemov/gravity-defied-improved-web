import { Image } from './lcdui/Image.ts'
import PROPS_URL from './assets/woodland/props-atlas.png?url'
import type { GameLevel } from './GameLevel.ts'

const PALETTES = [
  { sky: '#c9dee0', haze: '#edf0dc', hill: '#a6bcb1', far: '#92aaa0', forest: '#6d897c', tree: '#627a5b', treeLight: '#81906a', dirt: '#b2a17a', soil: '#8a7760', strata: '#a28b6c', edge: '#4f4a37', grass: '#899364', stone: '#9b9d8b' },
  { sky: '#dbd9cc', haze: '#f4e5c9', hill: '#b8b6a1', far: '#a4a088', forest: '#8e9272', tree: '#a57443', treeLight: '#c79a58', dirt: '#bf9d71', soil: '#8e6c54', strata: '#a88461', edge: '#584332', grass: '#b5995c', stone: '#a89c87' },
  { sky: '#c1cfd0', haze: '#e1e8e3', hill: '#a2b4b3', far: '#94aaa8', forest: '#7b9390', tree: '#657f79', treeLight: '#819990', dirt: '#a4ada4', soil: '#707c78', strata: '#8b9690', edge: '#3d514e', grass: '#8d9f89', stone: '#9aa6a0' },
]
type Palette = typeof PALETTES[number]
type Point = { x: number; y: number }
type Prop = Point & { size: number; kind: number; variant: number }
type Sprite = { x: number; y: number; w: number; h: number }
type Materials = { soil: CanvasPattern; dirt: CanvasPattern }
type Scene = { key: string; points: Point[]; far: Point[]; face: Path2D; edge: Path2D; strata: Path2D; stones: Path2D; props: Prop[]; palette: Palette; facetsLight: Path2D; facetsDark: Path2D }
export type EnvironmentFrame = {
  level: GameLevel; revision: number; difficulty: number; track: number
  width: number; height: number; zoom: number; pixelRatio: number
  dx: number; dy: number; riderX: number; riderY: number
  perspective: boolean; shadows: boolean; overview: boolean
}

/** Faceted terrain, textured woodland props, and cached distant forest layers. */
export class EnvironmentRenderer {
  private scene: Scene | null = null
  private backgroundKey = ''
  private sky: HTMLCanvasElement | null = null
  private readonly layers: HTMLCanvasElement[] = []
  private readonly materials = new WeakMap<CanvasRenderingContext2D, Map<number, Materials>>()
  private readonly sprites: Sprite[]
  private readonly propsImage: HTMLImageElement

  static async create(): Promise<EnvironmentRenderer> {
    const image = await Image.load(PROPS_URL)
    return new EnvironmentRenderer(image.getElement())
  }

  private constructor(image: HTMLImageElement) {
    this.propsImage = image
    const canvas = document.createElement('canvas');canvas.width = image.naturalWidth;canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;ctx.drawImage(image, 0, 0)
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    this.sprites = Array.from({ length: 6 }, (_, index) => {
      const left = Math.round(index % 3 * canvas.width / 3), right = Math.round((index % 3 + 1) * canvas.width / 3)
      const top = index < 3 ? 0 : Math.round(canvas.height * 0.60), bottom = index < 3 ? Math.round(canvas.height * 0.53) : canvas.height
      let minX = right, minY = bottom, maxX = left, maxY = top
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (data[(y * canvas.width + x) * 4 + 3] > 128) {
        minX = Math.min(minX, x);minY = Math.min(minY, y);maxX = Math.max(maxX, x + 1);maxY = Math.max(maxY, y + 1)
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
    })
  }

  private shade(hex: string, shift: number): string {
    const value = parseInt(hex.slice(1), 16)
    const channel = (n: number) => Math.max(0, Math.min(255, n + shift))
    return `rgb(${channel(value >> 16)} ${channel(value >> 8 & 255)} ${channel(value & 255)})`
  }

  private material(ctx: CanvasRenderingContext2D, difficulty: number, palette: Palette): Materials {
    let cache = this.materials.get(ctx)
    if (!cache) { cache = new Map();this.materials.set(ctx, cache) }
    const cached = cache.get(difficulty);if (cached) return cached
    const make = (color: string, seed: number) => {
      const canvas = document.createElement('canvas');canvas.width = 256;canvas.height = 256
      const context = canvas.getContext('2d')!
      let state = seed
      const random = () => { state = (Math.imul(state, 1664525) + 1013904223) | 0;return (state >>> 0) / 4294967296 }
      context.fillStyle = color;context.fillRect(0, 0, 256, 256)
      for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) {
        context.fillStyle = this.shade(color, Math.floor(random() * 17) - 8);context.fillRect(x, y, 4, 4)
      }
      for (let i = 0; i < 48; i++) {
        const x = random() * 256, y = random() * 256, size = 3 + random() * 15
        context.beginPath();context.moveTo(x, y);context.lineTo(x + size, y + size * 0.2);context.lineTo(x + size * 0.4, y + size * 0.6);context.closePath()
        context.fillStyle = this.shade(color, Math.floor(random() * 20) - 10);context.fill()
      }
      const pattern = ctx.createPattern(canvas, 'repeat')!
      pattern.setTransform(new DOMMatrix().scale(0.125, 0.125))
      return pattern
    }
    const result = { soil: make(palette.soil, 1009 + difficulty), dirt: make(palette.dirt, 3301 + difficulty) }
    cache.set(difficulty, result);return result
  }

  private prepare(f: EnvironmentFrame): Scene {
    const key = `${f.revision}:${f.difficulty}:${f.track}`
    if (this.scene?.key === key) return this.scene
    const points = f.level.pointPositions.slice(0, f.level.pointsCount).map(([x, y]) => ({ x: x / 8192, y: y / 8192 }))
    let state = Math.imul(f.difficulty + 1, 1039) + Math.imul(f.track + 1, 7919)
    const random = () => { state = (Math.imul(state, 1664525) + 1013904223) | 0; return (state >>> 0) / 4294967296 }
    const face = new Path2D(), edge = new Path2D(), strata = new Path2D(), stones = new Path2D(), facetsLight = new Path2D(), facetsDark = new Path2D()
    const first = points[0] ?? { x: 0, y: 0 }, last = points.at(-1) ?? first
    const bottom = Math.min(...points.map(p => p.y), 0) - 65536
    face.moveTo(first.x - 65536, first.y); face.lineTo(first.x, first.y)
    edge.moveTo(first.x, first.y)
    for (const p of points) { face.lineTo(p.x, p.y); edge.lineTo(p.x, p.y) }
    face.lineTo(last.x + 65536, last.y); face.lineTo(last.x + 65536, bottom); face.lineTo(first.x - 65536, bottom); face.closePath()
    for (const depth of [12, 31, 61, 106]) {
      strata.moveTo(first.x - 65536, first.y - depth)
      for (const p of points) strata.lineTo(p.x, p.y - depth)
      strata.lineTo(last.x + 65536, last.y - depth)
    }
    const props: Prop[] = []
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1], length = Math.hypot(b.x - a.x, b.y - a.y)
      const facet = i % 2 ? facetsDark : facetsLight
      facet.moveTo(a.x, a.y - 2);facet.lineTo(b.x, b.y - 2)
      facet.lineTo((a.x + b.x) / 2 + 10, (a.y + b.y) / 2 - 26 - random() * 36);facet.closePath()
      // Stones belong to the front soil face, well below the riding edge.
      for (let d = 0; d < length; d += 18 + random() * 20) {
        const t = d / Math.max(1, length), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - 9 - random() * 65
        const size = 0.7 + random() * 1.7
        stones.moveTo(x - size, y); stones.lineTo(x, y + size * 0.6); stones.lineTo(x + size * 1.5, y); stones.lineTo(x + size * 0.5, y - size * 0.6); stones.closePath()
      }
    }
    // Sample by world x rather than track tessellation, so dense corners do not grow forests.
    let segment = 0
    for (let x = first.x + 15; x < last.x; x += 100 + random() * 110) {
      while (segment + 1 < points.length - 1 && points[segment + 1].x < x) segment++
      const a = points[segment], b = points[segment + 1]
      if (!b) break
      const y = a.y + (b.y - a.y) * (x - a.x) / Math.max(0.01, b.x - a.x)
      props.push({ x, y: y + 23, size: 0.65 + random() * 0.7, kind: 0, variant: random() })
      props.push({ x: x + 26, y: y + 29, size: 0.45 + random() * 0.45, kind: 2 + Math.floor(random() * 2), variant: random() })
    }
    this.scene = { key, points, far: points.map(() => ({ x: 0, y: 0 })), face, edge, strata, stones, props, palette: PALETTES[Math.min(2, Math.max(0, f.difficulty))], facetsLight, facetsDark }
    return this.scene
  }

  private surfaceY(points: Point[], x: number): number {
    let low = 0, high = points.length - 1
    while (low + 1 < high) { const middle = (low + high) >> 1; if (points[middle].x < x) low = middle; else high = middle }
    const a = points[low], b = points[Math.min(low + 1, points.length - 1)]
    if (!a || !b) return 0
    const t = Math.max(0, Math.min(1, (x - a.x) / Math.max(0.01, b.x - a.x)))
    return a.y + (b.y - a.y) * t
  }

  private createLayer(width: number, height: number, ratio: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.ceil(width * ratio)); canvas.height = Math.max(1, Math.ceil(height * ratio))
    const ctx = canvas.getContext('2d')!
    ctx.scale(ratio, ratio)
    return [canvas, ctx]
  }

  private prepareBackground(f: EnvironmentFrame, palette: Palette): void {
    const width = f.width * f.zoom, height = f.height * f.zoom
    const key = `${width}:${height}:${f.pixelRatio}:${f.difficulty}:${f.track}`
    if (key === this.backgroundKey) return
    this.backgroundKey = key
    const [sky, ctx] = this.createLayer(width, height, f.pixelRatio)
    const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.85)
    gradient.addColorStop(0, palette.sky); gradient.addColorStop(1, palette.haze)
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height)
    this.sky = sky
    this.layers.length = 0
    // Seamless 768px tiles are rasterized once at the effective device ratio.
    for (let layer = 0; layer < 2; layer++) {
      const [canvas, context] = this.createLayer(768, height * 1.3, f.pixelRatio)
      const horizon = height * ((layer ? 0.64 : 0.49) + 0.15)
      const amplitude = Math.min(height * 0.2, layer ? 70 : 130)
      context.beginPath();context.moveTo(0, height * 1.3)
      for (let x = 0; x <= 768; x += 32) {
        const y = horizon + Math.sin(x / 768 * Math.PI * 2 + layer) * amplitude + Math.sin(x / 768 * Math.PI * 4) * amplitude * 0.22
        context.lineTo(x, y)
      }
      context.lineTo(768, height * 1.3);context.closePath()
      context.fillStyle = layer ? palette.far : palette.hill;context.fill()
      const sprite = this.sprites[f.difficulty]
      for (let i = 0; i < 35; i++) {
        const x = i * 768 / 34 + Math.sin(i * 13 + f.track) * 6
        const y = horizon + Math.sin(x / 768 * Math.PI * 2 + layer) * amplitude + Math.sin(x / 768 * Math.PI * 4) * amplitude * 0.22
        const treeHeight = (layer ? 48 : 25) * (0.6 + ((i * 17 + f.track * 13) % 23) / 30)
        const treeWidth = treeHeight * sprite.w / sprite.h
        context.drawImage(this.propsImage, sprite.x, sprite.y, sprite.w, sprite.h, x - treeWidth / 2, y - treeHeight + 3, treeWidth, treeHeight)
      }
      context.globalCompositeOperation = 'source-atop'
      context.globalAlpha = layer ? 0.68 : 0.82
      context.fillStyle = layer ? palette.far : palette.hill
      context.fillRect(0, 0, 768, height * 1.3)
      context.globalAlpha = 1;context.globalCompositeOperation = 'source-over'
      this.layers.push(canvas)
    }
  }

  draw(ctx: CanvasRenderingContext2D, f: EnvironmentFrame): void {
    const scene = this.prepare(f), { palette, points } = scene
    this.prepareBackground(f, palette)
    const cssWidth = f.width * f.zoom, cssHeight = f.height * f.zoom
    const cameraX = -f.dx + f.width / 2, cameraY = f.dy - f.height / 2
    ctx.save()
    ctx.scale(1 / f.zoom, 1 / f.zoom)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(this.sky!, 0, 0, cssWidth, cssHeight)
    for (let layer = 0; layer < this.layers.length; layer++) {
      const offset = ((cameraX * f.zoom * (layer ? 0.14 : 0.055)) % 768 + 768) % 768
      const vertical = Math.max(-cssHeight * 0.1, Math.min(cssHeight * 0.1, cameraY * f.zoom * (layer ? 0.035 : 0.015)))
      for (let x = -offset - 768; x < cssWidth; x += 768) ctx.drawImage(this.layers[layer], x, vertical - cssHeight * 0.15, 768, cssHeight * 1.3)
    }
    ctx.restore()
    if (!points.length) return
    // Perspective collision uses an eight-unit elevation above the stored course.
    ctx.save();ctx.translate(f.dx, f.dy - (f.perspective ? 8 : 0));ctx.scale(1, -1)
    const projectionX = f.overview ? cameraX : f.riderX
    const projectionY = (f.overview ? cameraY : f.riderY) - (f.perspective ? 8 : 0)
    const project = (x: number, y: number): Point => {
      const dx = projectionX - x, dy = projectionY + 400 - y
      const norm = Math.max(0.01, Math.max(Math.abs(dx), Math.abs(dy)) * 64448 / 65536 + Math.min(Math.abs(dx), Math.abs(dy)) * 28224 / 65536)
      return { x: x + 32 * dx / norm, y: y + 32 * dy / norm }
    }
    if (f.perspective) for (let i = 0; i < points.length; i++) {
      const projected = project(points[i].x, points[i].y)
      scene.far[i].x = projected.x;scene.far[i].y = projected.y
    }
    for (const prop of scene.props) {
      if (prop.x + f.dx < -100 || prop.x + f.dx > f.width + 100) continue
      const index = prop.kind === 0 ? f.difficulty : prop.kind === 2 ? 3 : f.difficulty === 1 ? 5 : 4
      const sprite = this.sprites[index]
      const height = prop.size * (prop.kind === 0 ? 80 : prop.kind === 2 ? 9 : 11), width = height * sprite.w / sprite.h
      if (height * f.zoom < 1) continue
      const groundY = this.surfaceY(points, prop.x)
      const root = f.perspective ? project(prop.x, groundY) : { x: prop.x, y: groundY }
      ctx.save();ctx.translate(root.x, root.y - 1.5);ctx.scale(1, -1)
      ctx.imageSmoothingEnabled = true;ctx.imageSmoothingQuality = 'low'
      ctx.drawImage(this.propsImage, sprite.x, sprite.y, sprite.w, sprite.h, -width / 2, -height, width, height)
      ctx.restore()
    }
    const material = this.material(ctx, f.difficulty, palette)
    ctx.fillStyle = material.soil;ctx.fill(scene.face)
    ctx.save();ctx.clip(scene.face)
    ctx.globalAlpha = 0.10;ctx.fillStyle = '#e6dac3';ctx.fill(scene.facetsLight)
    ctx.fillStyle = '#2e3934';ctx.fill(scene.facetsDark);ctx.restore()
    ctx.save();ctx.clip(scene.face)
    if (f.zoom >= 0.35) {
      ctx.strokeStyle = palette.strata;ctx.lineWidth = 0.65;ctx.globalAlpha = 0.45;ctx.stroke(scene.strata)
      if (f.zoom >= 0.65) { ctx.globalAlpha = 0.5;ctx.fillStyle = palette.stone;ctx.fill(scene.stones) }
    }
    ctx.restore()
    if (f.perspective) {
      ctx.beginPath();ctx.moveTo(points[0].x, points[0].y)
      for (const p of points) ctx.lineTo(p.x, p.y)
      for (let i = scene.far.length - 1; i >= 0; i--) ctx.lineTo(scene.far[i].x, scene.far[i].y)
      ctx.closePath();ctx.fillStyle = material.dirt;ctx.fill()
      // Sparse gravel is placed toward the back of the trail, away from tire contact.
      if (f.zoom >= 0.75) {
        ctx.save();ctx.clip();ctx.fillStyle = palette.stone
        for (let i = 1; i < points.length; i += 2) {
          const p = points[i], far = scene.far[i]
          ctx.fillRect(p.x * 0.3 + far.x * 0.7, p.y * 0.3 + far.y * 0.7, 1.6, 0.6)
        }
        ctx.restore()
      }
      // Trace the original track joints across the trail. At overview scale,
      // leave enough screen space between joints to keep narrow valleys clear.
      ctx.save()
      ctx.clip()
      ctx.beginPath()
      let lastJointX = -Infinity
      for (let i = 1; i < points.length - 1; i++) {
        const near = points[i]
        if ((near.x - lastJointX) * f.zoom < 7) continue
        const far = scene.far[i]
        ctx.moveTo(near.x, near.y)
        ctx.lineTo(far.x, far.y)
        lastJointX = near.x
      }
      ctx.strokeStyle = palette.edge
      ctx.globalAlpha = 0.24
      ctx.lineWidth = Math.max(0.35, 0.9 / f.zoom)
      ctx.stroke()
      ctx.restore()
      ctx.beginPath()
      for (let i = 0; i < scene.far.length; i++) { const p = scene.far[i]; if (i) ctx.lineTo(p.x, p.y);else ctx.moveTo(p.x, p.y) }
      ctx.strokeStyle = palette.grass;ctx.lineWidth = 0.9;ctx.stroke()
    }
    if (!f.perspective) { ctx.strokeStyle = material.dirt;ctx.lineWidth = 3;ctx.stroke(scene.edge) }
    if (f.shadows) {
      const y = this.surfaceY(points, f.riderX)
      ctx.save()
      const slope = (this.surfaceY(points, f.riderX + 1) - this.surfaceY(points, f.riderX - 1)) / 2
      ctx.beginPath();ctx.ellipse(f.riderX, y + (f.perspective ? 1 : -0.5), 17, f.perspective ? 1.3 : 0.7, Math.atan(slope), 0, Math.PI * 2)
      ctx.fillStyle = '#24302b';ctx.globalAlpha = 0.2 / (1 + Math.max(0, f.riderY - y - 18) * 0.03);ctx.fill();ctx.restore()
    }
    ctx.restore()
  }

  drawEdge(ctx: CanvasRenderingContext2D, f: EnvironmentFrame): void {
    const scene = this.prepare(f)
    // Perspective collision uses an eight-unit elevation above the stored course.
    ctx.save();ctx.translate(f.dx, f.dy - (f.perspective ? 8 : 0));ctx.scale(1, -1)
    ctx.strokeStyle = scene.palette.edge
    ctx.lineWidth = Math.max(0.3, 1 / f.zoom)
    ctx.lineJoin = 'round';ctx.stroke(scene.edge)
    ctx.restore()
  }
}
