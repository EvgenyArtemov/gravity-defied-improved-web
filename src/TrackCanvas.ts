import { rideSpawn, spawnClearance } from './EditorTrack.ts'
import type { EditorTrack, Point } from './EditorTrack.ts'

export type EditTool = 'Terrain' | 'Delete' | 'Spawn' | 'Finish' | 'Pan'
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export class TrackCanvas {
  readonly element = document.createElement('canvas')
  tool: EditTool = 'Terrain'
  private x = 0
  private y = 0
  private scale = 1
  private drag: {id: number, index: number, previous: Point, before: string} | null = null
  private readonly current: () => EditorTrack
  private readonly commit: (before: string) => void
  private readonly report: (message: string) => void

  constructor(current: () => EditorTrack, commit: (before: string) => void, report: (message: string) => void) {
    this.current = current
    this.commit = commit
    this.report = report
    const el = this.element
    el.setAttribute('aria-label', 'Track terrain and markers')
    new ResizeObserver(() => this.draw()).observe(el)
    el.onpointerdown = e => this.down(e)
    el.onpointermove = e => this.move(e)
    el.onlostpointercapture = e => {
      if (this.drag?.id === e.pointerId) this.endGesture()
    }
    el.onwheel = e => {
      e.preventDefault()
      this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, this.local(e))
    }
  }

  endGesture(): void {
    if (!this.drag) return
    const {id, before} = this.drag
    this.drag = null
    if (this.element.hasPointerCapture(id)) this.element.releasePointerCapture(id)
    if (before) this.commit(before)
  }

  fit(): void {
    const t = this.current()
    const xs = t.points.map(p => p[0]), ys = [...t.points.map(p => p[1]), rideSpawn(t)[1]]
    const left = xs[0], right = xs[xs.length - 1], bottom = Math.min(...ys), top = Math.max(...ys)
    this.x = (left + right) / 2
    this.y = (top + bottom) / 2
    this.scale = clamp(Math.min(this.element.clientWidth * .86 / (right - left), this.element.clientHeight * .65 / Math.max(24, top - bottom)), .001, 16)
    this.draw()
  }

  zoom(factor: number, anchor: Point = [this.element.clientWidth / 2, this.element.clientHeight / 2]): void {
    const [x, y] = this.world(anchor)
    this.scale = clamp(this.scale * factor, .001, 32)
    const after = this.world(anchor)
    this.x += x - after[0]
    this.y += y - after[1]
    this.draw()
  }

  private local(e: MouseEvent): Point {
    const rect = this.element.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top]
  }

  private world([x, y]: Point): Point {
    return [this.x + (x - this.element.clientWidth / 2) / this.scale, this.y - (y - this.element.clientHeight / 2) / this.scale]
  }

  private screen([x, y]: Point): Point {
    return [(x - this.x) * this.scale + this.element.clientWidth / 2, (this.y - y) * this.scale + this.element.clientHeight / 2]
  }

  private down(e: PointerEvent): void {
    if (this.drag || e.button !== 0) return
    const screen = this.local(e), [wx, wy] = this.world(screen)
    const t = this.current()
    let index = -1, distance = e.pointerType === 'touch' ? 20 : 10
    t.points.forEach((p, i) => {
      const d = Math.hypot(p[0] - wx, p[1] - wy) * this.scale
      if (d < distance) { index = i; distance = d }
    })
    const before = this.tool === 'Pan' ? '' : JSON.stringify(t)
    if (this.tool === 'Delete') {
      if (index < 0) return
      if (t.points.length <= 4 || t.points[index][0] === t.finish[0]) {
        this.report('Keep at least four points and move the finish before deleting its point.')
        return
      }
      t.points.splice(index, 1)
      this.commit(before)
      this.draw()
      return
    }
    if (this.tool === 'Terrain' && index < 0) {
      const x = clamp(Math.round(wx), -32768, 32767)
      index = t.points.findIndex(p => p[0] >= x)
      if (index < 0) index = t.points.length
      if (t.points[index]?.[0] !== x) {
        if (t.points.length >= 32767) {
          this.report('This track has reached the 32767-point limit.')
          return
        }
        t.points.splice(index, 0, [x, clamp(Math.round(wy), -32768, 32767)])
      } else {
        t.points[index][1] = clamp(Math.round(wy), -32768, 32767)
        if (t.finish[0] === x) t.finish = [...t.points[index]]
      }
    }
    this.element.setPointerCapture(e.pointerId)
    this.drag = {id: e.pointerId, index, previous: screen, before}
    if (this.tool === 'Spawn' || this.tool === 'Finish') this.move(e)
    this.draw()
  }

  private move(e: PointerEvent): void {
    const drag = this.drag
    if (!drag || drag.id !== e.pointerId) return
    const p = this.local(e), w = this.world(p)
    const x = clamp(Math.round(w[0]), -32768, 32767), y = clamp(Math.round(w[1]), -32768, 32767)
    const t = this.current()
    if (this.tool === 'Pan') {
      this.x -= (p[0] - drag.previous[0]) / this.scale
      this.y += (p[1] - drag.previous[1]) / this.scale
    } else if (this.tool === 'Terrain') {
      const i = drag.index
      const next: Point = [clamp(x, (t.points[i - 1]?.[0] ?? -32769) + 1, (t.points[i + 1]?.[0] ?? 32768) - 1), y]
      if (t.finish[0] === t.points[i][0]) t.finish = [...next]
      t.points[i] = next
    } else if (this.tool === 'Spawn') {
      t.spawn = [x, Math.min(32767, Math.max(y, spawnClearance(t.points, x)))]
    } else if (this.tool === 'Finish') {
      const candidates = t.points.slice(2, -1)
      t.finish = [...candidates.reduce((a, b) => Math.abs(a[0] - x) <= Math.abs(b[0] - x) ? a : b)]
    }
    drag.previous = p
    this.draw()
  }

  draw(): void {
    const el = this.element, w = el.clientWidth, h = el.clientHeight
    if (!w || !h) return
    const ratio = window.devicePixelRatio || 1
    if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
      el.width = Math.round(w * ratio)
      el.height = Math.round(h * ratio)
    }
    const ctx = el.getContext('2d')!
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.fillStyle = '#eff2e3'
    ctx.fillRect(0, 0, w, h)
    const step = this.scale * 2 ** Math.ceil(Math.log2(40 / this.scale))
    const origin = this.screen([0, 0])
    ctx.beginPath()
    for (let x = origin[0] % step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h) }
    for (let y = origin[1] % step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y) }
    ctx.lineWidth = 1
    ctx.strokeStyle = '#d6dcc8'
    ctx.stroke()
    const t = this.current(), pts = t.points.map(p => this.screen(p))
    ctx.beginPath()
    ctx.moveTo(...pts[0])
    for (const p of pts) ctx.lineTo(...p)
    ctx.strokeStyle = '#30573a'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.lineTo(pts[pts.length - 1][0], h)
    ctx.lineTo(pts[0][0], h)
    ctx.fillStyle = 'rgba(107,140,83,.2)'
    ctx.fill()
    for (const [x, y] of pts) {
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fillStyle = '#30573a'
      ctx.fill()
    }
    for (const [label, point, color] of [['Spawn', rideSpawn(t), '#216586'], ['Finish', t.finish, '#963f25']] as const) {
      const [x, y] = this.screen(point)
      ctx.fillStyle = color
      ctx.fillRect(x - 1, y - 28, 2, 28)
      ctx.font = 'bold 12px system-ui'
      ctx.fillRect(x, y - 33, ctx.measureText(label).width + 12, 18)
      ctx.fillStyle = 'white'
      ctx.fillText(label, x + 6, y - 20)
    }
  }
}
