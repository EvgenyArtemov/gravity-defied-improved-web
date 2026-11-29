import { Image } from './lcdui/Image.ts'
import RIDER_URL from './assets/retro/rider-atlas.png?url'
import BIKE_URL from './assets/retro/bike-atlas.png?url'
import PLATE_URL from './assets/retro/front-plate.png?url'

type Region = { image: CanvasImageSource; x: number; y: number; w: number; h: number; cellX: number; cellY: number; cellSize: number }

/** Textured PS2-inspired cutouts, attached to the existing simulated joints. */
export class RetroArtwork {
  private readonly rider: Region[]
  private readonly bike: Region[]
  private readonly farRider: Region[]
  private readonly plate: Region
  private readonly rearFenderMask = new Path2D('M-4-12 3-11 10-8 12-6.7 10-6.2 3-8.7-4-9Z')
  private readonly plateOutline = new Path2D('M-.9-1 1-1 1.25 3.2-.95 3.2Z')
  private constructor(rider: Region[], bike: Region[], farRider: Region[], plate: Region) {
    this.rider = rider; this.bike = bike; this.farRider = farRider; this.plate = plate
  }

  static async create(): Promise<RetroArtwork> {
    const [rider, bike, plate] = await Promise.all([Image.load(RIDER_URL), Image.load(BIKE_URL), Image.load(PLATE_URL)])
    const image = rider.getElement()
    const regions = this.regions(image, 4, 2)
    const shaded = document.createElement('canvas')
    shaded.width = image.naturalWidth; shaded.height = image.naturalHeight
    const ctx = shaded.getContext('2d')!
    ctx.filter = 'brightness(0.76)';ctx.drawImage(image, 0, 0)
    const plateImage = plate.getElement(), w = plateImage.naturalWidth, h = plateImage.naturalHeight
    const bikeRegions = this.regions(bike.getElement(), 2, 2)
    bikeRegions[2] = this.roundRearWheel(bikeRegions[2])
    return new RetroArtwork(regions, bikeRegions, regions.map(region => ({ ...region, image: shaded })),
      { image: plateImage, x: w * 0.235, y: h * 0.275, w: w * 0.54, h: h * 0.47, cellX: 0, cellY: 0, cellSize: w })
  }

  private static roundRearWheel(region: Region): Region {
    // The painted wheel has an eccentric hub and an elliptical rim. Reproject
    // its diffuse texture onto concentric circles once, not on every rotation.
    const source = document.createElement('canvas')
    source.width = region.w;source.height = region.h
    const sourceCtx = source.getContext('2d', { willReadFrequently: true })!
    sourceCtx.drawImage(region.image, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h)
    const input = sourceCtx.getImageData(0, 0, region.w, region.h)
    const cx = region.w * 0.505, cy = region.h * 0.545
    const rimX = region.w * 0.30, rimY = region.h * 0.31
    const samples = 720, outer = new Float64Array(samples)
    for (let i = 0; i < samples; i++) {
      const angle = i * Math.PI * 2 / samples, cos = Math.cos(angle), sin = Math.sin(angle)
      for (let radius = Math.max(region.w, region.h); radius > 1; radius--) {
        const x = Math.round(cx + cos * radius), y = Math.round(cy + sin * radius)
        if (x >= 0 && x < region.w && y >= 0 && y < region.h && input.data[(y * region.w + x) * 4 + 3] > 128) {
          outer[i] = radius;break
        }
      }
    }
    const size = 512, radius = 251, rim = radius * 0.65
    const output = sourceCtx.createImageData(size, size)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - size / 2, dy = y + 0.5 - size / 2, distance = Math.hypot(dx, dy)
      if (distance > radius) continue
      const angle = Math.atan2(dy, dx), cos = Math.cos(angle), sin = Math.sin(angle)
      const theta = (angle / (Math.PI * 2) * samples + samples) % samples
      const index = Math.floor(theta), fraction = theta - index
      const outerRadius = outer[index] * (1 - fraction) + outer[(index + 1) % samples] * fraction
      const rimRadius = 1 / Math.hypot(cos / rimX, sin / rimY)
      const sampleRadius = distance <= rim ? distance / rim * rimRadius
        : rimRadius + (distance - rim) / (radius - rim) * (outerRadius - rimRadius)
      const sx = cx + cos * sampleRadius, sy = cy + sin * sampleRadius
      const left = Math.floor(sx), top = Math.floor(sy), fx = sx - left, fy = sy - top
      const destination = (y * size + x) * 4
      for (let channel = 0; channel < 4; channel++) {
        let value = 0
        for (let iy = 0; iy < 2; iy++) for (let ix = 0; ix < 2; ix++) {
          const px = left + ix, py = top + iy
          if (px >= 0 && px < region.w && py >= 0 && py < region.h)
            value += input.data[(py * region.w + px) * 4 + channel] * (ix ? fx : 1 - fx) * (iy ? fy : 1 - fy)
        }
        output.data[destination + channel] = value
      }
    }
    const canvas = document.createElement('canvas');canvas.width = size;canvas.height = size
    const ctx = canvas.getContext('2d')!
    // Consistent knobby shoulder around the normalized, truly circular tire.
    ctx.save();ctx.translate(size / 2, size / 2);ctx.fillStyle = '#34322e'
    for (let i = 0; i < 28; i++) { ctx.fillRect(246, -10, 9, 20);ctx.rotate(Math.PI / 14) }
    ctx.restore()
    const texture = document.createElement('canvas');texture.width = size;texture.height = size
    texture.getContext('2d')!.putImageData(output, 0, 0);ctx.drawImage(texture, 0, 0)
    // Discard the painted mechanism completely and bake truly concentric metal
    // geometry into the cache. Runtime rotation is then a single image draw.
    ctx.save();ctx.translate(size / 2, size / 2);ctx.scale(size / 2 / 7.35, size / 2 / 7.35)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath();ctx.arc(0, 0, 5.05, 0, Math.PI * 2);ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
    ctx.beginPath();ctx.arc(0, 0, 4.8, 0, Math.PI * 2)
    ctx.strokeStyle = '#34322f';ctx.lineWidth = 0.65;ctx.stroke()
    this.drawRearMechanics(ctx)
    ctx.restore()
    return { image: canvas, x: 0, y: 0, w: size, h: size, cellX: 0, cellY: 0, cellSize: size }
  }

  private static regions(image: HTMLImageElement, columns: number, rows: number): Region[] {
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth;canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(image, 0, 0)
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const cellWidth = canvas.width / columns, cellHeight = canvas.height / rows
    return Array.from({ length: columns * rows }, (_, index) => {
      const column = index % columns, row = Math.floor(index / columns)
      const cellX = Math.round(column * cellWidth), cellY = Math.round(row * cellHeight)
      const cellRight = Math.round((column + 1) * cellWidth), cellBottom = Math.round((row + 1) * cellHeight)
      let left = cellRight, top = cellBottom, right = cellX, bottom = cellY
      for (let y = cellY; y < cellBottom; y++) for (let x = cellX; x < cellRight; x++) {
        if (data[(y * canvas.width + x) * 4 + 3] > 24) {
          left = Math.min(left, x);top = Math.min(top, y);right = Math.max(right, x + 1);bottom = Math.max(bottom, y + 1)
        }
      }
      return { image, x: left, y: top, w: right - left, h: bottom - top, cellX, cellY, cellSize: cellWidth }
    })
  }

  private draw(ctx: CanvasRenderingContext2D, region: Region, x: number, y: number, width: number, height: number): void {
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(region.image, region.x, region.y, region.w, region.h, x, y, width, height)
  }

  /** Anchors are normalized to the original atlas cell, independent of alpha cropping. */
  private bone(ctx: CanvasRenderingContext2D, index: number, length: number, start: [number, number], end: [number, number], far = false): void {
    const r = (far ? this.farRider : this.rider)[index], size = r.cellSize
    const x1 = start[0] * size, y1 = start[1] * size, x2 = end[0] * size, y2 = end[1] * size
    const scale = length / Math.hypot(x2 - x1, y2 - y1)
    ctx.save()
    ctx.rotate(-Math.atan2(y2 - y1, x2 - x1));ctx.scale(scale, scale)
    this.draw(ctx, r, r.x - r.cellX - x1, r.y - r.cellY - y1, r.w, r.h)
    ctx.restore()
  }

  helmet(ctx: CanvasRenderingContext2D): void {
    const r = this.rider[5], width = 8.8, height = width * r.h / r.w
    this.draw(ctx, r, -3.7, -height * 0.58, width, height)
  }

  segment(ctx: CanvasRenderingContext2D, length: number, kind: number, pivot: number): void {
    ctx.save();ctx.translate(-length * pivot, 0)
    if (kind === 2) this.bone(ctx, 0, length, [0.17, 0.63], [0.77, 0.39])
    else if (kind === 3) this.bone(ctx, 2, length, [0.18, 0.59], [0.79, 0.54])
    else if (kind === 4 || kind === 1) this.bone(ctx, 1, length, [0.15, 0.62], [0.80, 0.49])
    else this.bone(ctx, 3, length, [0.15, 0.5], [0.81, 0.59])
    ctx.restore()
  }

  arm(ctx: CanvasRenderingContext2D, length: number, forearm: boolean, far: boolean): void {
    ctx.save()
    if (forearm) this.bone(ctx, 4, length, [0.17, 0.52], [0.82, 0.55], far)
    else this.bone(ctx, 3, length, [0.15, 0.5], [0.81, 0.59], far)
    ctx.restore()
  }

  glove(ctx: CanvasRenderingContext2D, far: boolean): void {
    const r = (far ? this.farRider : this.rider)[7]
    ctx.save()
    this.draw(ctx, r, -1.1, -0.8, 2.2, 2.2 * r.h / r.w)
    ctx.restore()
  }

  bootAnkleOffset(): { x: number; y: number } {
    const r = this.rider[6], height = 6.8, width = height * r.w / r.h
    return { x: (0.32 - 0.66) * width, y: (0.77 - 0.94) * height }
  }

  boot(ctx: CanvasRenderingContext2D): void {
    const r = this.rider[6], height = 6.8, width = height * r.w / r.h
    // Ball of the sole is the footpeg pivot; the ankle is a separate joint.
    this.draw(ctx, r, -width * 0.66, -height * 0.94, width, height)
  }

  swingarm(ctx: CanvasRenderingContext2D, axleX: number, axleY: number): void {
    const dx = 10.5 - axleX, dy = -2.2 - axleY, length = Math.hypot(dx, dy)
    ctx.save();ctx.translate(axleX, axleY);ctx.rotate(Math.atan2(dy, dx))
    ctx.beginPath();ctx.moveTo(0, -0.65);ctx.lineTo(length, -0.9);ctx.lineTo(length, 0.45);ctx.lineTo(0, 0.65);ctx.closePath()
    ctx.fillStyle = '#8b8880';ctx.fill()
    ctx.strokeStyle = '#4a4b46';ctx.lineWidth = 0.15;ctx.stroke()
    ctx.beginPath();ctx.moveTo(0.4, -0.4);ctx.lineTo(length - 0.4, -0.65)
    ctx.strokeStyle = '#c1bfb4';ctx.lineWidth = 0.22;ctx.stroke()
    ctx.beginPath();ctx.moveTo(0, 0.9);ctx.lineTo(length, 0.75)
    ctx.strokeStyle = '#55564d';ctx.lineWidth = 0.18;ctx.stroke()
    ctx.restore()
  }

  chassis(ctx: CanvasRenderingContext2D): void {
    const r = this.bike[0], scale = 28 / (r.cellSize * 1.04)
    // Omit the painted, fixed-position swingarm. Its replacement follows the
    // real rear axle, so suspension cannot leave a second axle in the artwork.
    ctx.save();ctx.beginPath();ctx.rect(-20, -30, 60, 26);ctx.rect(9, -30, 35, 60);ctx.clip()
    this.draw(ctx, r, (r.x - r.cellX - r.cellSize * 0.15) * scale,
      (r.y - r.cellY - r.cellSize * 0.71) * scale, r.w * scale, r.h * scale)
    ctx.restore()
  }

  rearFender(ctx: CanvasRenderingContext2D): void {
    // Repaint only the outer mudguard lip in front of the compressed rear tire.
    ctx.save();ctx.clip(this.rearFenderMask);this.chassis(ctx);ctx.restore()
  }

  frontPlate(ctx: CanvasRenderingContext2D): void {
    // Upright plate in the rigid steering-head coordinate system, below the bar.
    const outline = this.plateOutline
    ctx.save();ctx.clip(outline)
    ctx.fillStyle = '#ddd7c9';ctx.fill(outline)
    this.draw(ctx, this.plate, -0.78, -0.83, 1.9, 3.86)
    ctx.restore()
    ctx.strokeStyle = '#c8c1b1';ctx.lineWidth = 0.18;ctx.stroke(outline)
  }

  fender(ctx: CanvasRenderingContext2D): void {
    const r = this.bike[3]
    // Calibrated centre/radius of the curved sprite, rather than its alpha box.
    const scale = 8 / (r.h * 1.54)
    ctx.save()
    ctx.beginPath();ctx.moveTo(0, 0);ctx.arc(0, 0, 9, -2.36, -0.65);ctx.closePath();ctx.clip()
    this.draw(ctx, r, -r.w * 0.567 * scale, -r.h * 1.53 * scale, r.w * scale, r.h * scale)
    ctx.restore()
  }

  private static rearWheelSpokes(): Path2D {
    const path = new Path2D()
    for (let i = 0; i < 36; i++) {
      const rim = i * Math.PI / 18
      const hub = rim + (i % 2 ? 1 : -1) * Math.PI / 2
      path.moveTo(Math.cos(hub) * 0.9, Math.sin(hub) * 0.9)
      path.lineTo(Math.cos(rim) * 4.5, Math.sin(rim) * 4.5)
    }
    return path
  }

  private static drawRearMechanics(ctx: CanvasRenderingContext2D): void {
    ctx.beginPath();ctx.arc(0, 0, 4.65, 0, Math.PI * 2)
    ctx.strokeStyle = '#5d625e';ctx.lineWidth = 0.38;ctx.stroke()
    ctx.beginPath();ctx.arc(0, 0, 4.52, 0, Math.PI * 2)
    ctx.strokeStyle = '#bcbcaf';ctx.lineWidth = 0.16;ctx.stroke()
    ctx.strokeStyle = '#8c918b';ctx.lineWidth = 0.11;ctx.stroke(this.rearWheelSpokes())
    ctx.beginPath();ctx.arc(0, 0, 1.4, 0, Math.PI * 2)
    ctx.fillStyle = '#8b8a7d';ctx.fill();ctx.strokeStyle = '#575c55';ctx.lineWidth = 0.15;ctx.stroke()
    ctx.beginPath();ctx.arc(0, 0, 0.85, 0, Math.PI * 2)
    ctx.fillStyle = '#b0afa0';ctx.fill();ctx.stroke()
    ctx.beginPath();ctx.arc(0, 0, 0.4, 0, Math.PI * 2)
    ctx.fillStyle = '#444941';ctx.fill()
  }

  wheel(ctx: CanvasRenderingContext2D, thin: boolean, angle: number, league: number, rear: boolean): void {
    const r = this.bike[rear ? 2 : 1], radius = thin ? 7.05 : 7.35
    ctx.save();ctx.rotate(angle)
    this.draw(ctx, r, -radius, -radius, radius * 2, radius * 2)
    ctx.restore()
    if (league > 0) {
      ctx.beginPath();ctx.arc(0, 0, 0.3, 0, Math.PI * 2)
      ctx.fillStyle = league === 3 ? '#7a8195' : '#94524c';ctx.fill()
    }
  }
}
