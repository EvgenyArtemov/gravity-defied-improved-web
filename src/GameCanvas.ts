import { EnvironmentRenderer } from './EnvironmentRenderer.ts'
import type { EnvironmentFrame } from './EnvironmentRenderer.ts'
import type { LevelLoader } from './LevelLoader.ts'
import { RetroArtwork } from './RetroArtwork.ts'
import { VectorArtwork, trialsGrips } from './VectorArtwork.ts'
import type { MenuManager } from './MenuManager.ts'
import { Micro } from './Micro.ts'
import { Timer } from './Timer.ts'
import { toInt } from './cpp.ts'
import type { GamePhysics } from './GamePhysics.ts'
import { Font } from './lcdui/Font.ts'
import { FontStorage } from './lcdui/FontStorage.ts'
import { Graphics } from './lcdui/Graphics.ts'
import { Image } from './lcdui/Image.ts'
import SPLASH_URL from './assets/splash.png?url'
import LOGO_URL from './assets/logo.png?url'
import SPRITES_URL from './assets/sprites.png?url'

type GameCanvasAssetCaches = {
  splashImage: Image
  logoImage: Image
  spritesImage: Image
  retroArtwork: RetroArtwork
  environment: EnvironmentRenderer
}

type DisplayMetrics = {
  width: number
  height: number
  zoom: number
  pixelRatio: number
  renderScale: number
  backingWidth: number
  backingHeight: number
}

export class GameCanvas {
  static readonly spriteOffsetX = [0, 0, 15, 15, 15, 0, 6, 12, 18, 18, 25, 25, 25, 37, 37, 37, 15, 32]
  static readonly spriteOffsetY = [10, 25, 16, 20, 10, 0, 0, 0, 8, 0, 0, 6, 12, 0, 6, 12, 29, 18]
  static readonly spriteSizeX = [15, 15, 8, 8, 3, 6, 6, 6, 7, 7, 12, 12, 12, 12, 12, 12, 16, 17]
  static readonly spriteSizeY = [15, 15, 4, 4, 3, 10, 10, 10, 8, 8, 6, 6, 6, 6, 6, 6, 11, 22]

  private readonly artwork: VectorArtwork
  private readonly environment: EnvironmentRenderer
  private environmentFrame: EnvironmentFrame | null = null
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly graphics: Graphics
  private readonly micro: Micro
  private menuManager: MenuManager | null = null
  private dx = 0
  private dy = 0
  private gamePhysics: GamePhysics | null = null
  private cameraOffsetX = 0
  private cameraOffsetY = 0
  private loadingScreenMode = 1
  private static defaultFontWidth00 = 25
  private timerTriggered = false
  private screenFont = FontStorage.getFont(Font.STYLE_BOLD, Font.SIZE_MEDIUM)
  private isUiOverlayEnabled = true
  private timerMessage = ''
  private timerId = 0
  private readonly timers: Timer[] = []
  private isMenuButtonVisible = false
  private isBackButtonVisible = false
  private repaintHandler: (() => void) | null = null
  private trackOverview: { x: number; y: number } | null = null
  private zoom = 1
  private pixelRatio = 1
  private renderScale = 1
  private static readonly maxDevicePixelRatio = 4
  private static readonly maxCanvasPixels = 16_000_000
  private static readonly minPixelRatio = 0.25
  private static stringWithTime = ''
  private readonly time10MsToStringCache = new Array<string>(100).fill('')
  private timeInSeconds = -1
  private static flagAnimationPhase = 0
  private readonly actionInputDelta = [[0, 0], [1, 0], [0, -1], [0, 0], [0, 0], [0, 1], [-1, 0]]
  private readonly keyInputDeltaByMode = [
    [[0, 0], [1, -1], [1, 0], [1, 1], [0, -1], [-1, 0], [0, 1], [-1, -1], [-1, 0], [-1, 1]],
    [[0, 0], [1, 0], [0, 0], [0, 0], [-1, 0], [0, -1], [0, 1], [0, 0], [0, 0], [0, 0]],
    [[0, 0], [0, 0], [0, 0], [1, 0], [0, -1], [0, 1], [-1, 0], [0, 0], [0, 0], [0, 0]],
  ]
  private inputMode = 2
  private readonly activeActions = new Array<boolean>(7).fill(false)
  private readonly activeKeys = new Array<boolean>(10).fill(false)

  width: number
  height2: number
  height: number
  isDrawingTime = true
  splashImage: Image | null
  logoImage: Image | null
  private detailedBike = false
  private trialsBikeScale = 1
  private trialsFrontAxle = { x: 28, y: 0, crashed: false }
  private trialsBody = { x: 0, y: 0, angle: 0 }
  private trialsControls: ReturnType<typeof trialsGrips> | null = null
  private trialsFootpeg = { x: 0, y: 0 }
  spritesImage: Image

  static async create(canvas: HTMLCanvasElement, micro: Micro): Promise<GameCanvas> {
    const [
      splashImage,
      logoImage,
      spritesImage,
      retroArtwork,
      environment,
    ] = await Promise.all([
      Image.load(SPLASH_URL),
      Image.load(LOGO_URL),
      Image.load(SPRITES_URL),
      RetroArtwork.create(),
      EnvironmentRenderer.create(),
    ])

    return new GameCanvas(canvas, micro, {
      splashImage,
      logoImage,
      spritesImage,
      retroArtwork,
      environment,
    })
  }

  private constructor(canvas: HTMLCanvasElement, micro: Micro, assetCaches: GameCanvasAssetCaches) {
    const ctx = canvas.getContext('2d')
    if (ctx === null) {
      throw new Error('Canvas 2D context is not available')
    }

    this.artwork = new VectorArtwork(assetCaches.retroArtwork)
    this.environment = assetCaches.environment
    this.canvas = canvas
    this.ctx = ctx
    this.graphics = new Graphics(ctx)
    this.micro = micro
    this.splashImage = assetCaches.splashImage
    this.logoImage = assetCaches.logoImage
    this.spritesImage = assetCaches.spritesImage
    this.width = canvas.width
    this.height = canvas.height
    this.height2 = canvas.height
    this.dy = this.height2
    GameCanvas.defaultFontWidth00 = 25
  }

  /**
   * Resizes the drawing surface. `width` and `height` are CSS pixels, `requestedZoom`
   * is the game-world scale in CSS pixels per world unit, and the canvas backing store
   * is sized in device pixels with `pixelRatio`. World zoom is independent of DPR.
   */
  resize(width: number, height: number, requestedZoom: number, devicePixelRatio = window.devicePixelRatio || 1): void {
    const metrics = GameCanvas.computeDisplayMetrics(width, height, requestedZoom, devicePixelRatio)
    const backingChanged = this.canvas.width !== metrics.backingWidth || this.canvas.height !== metrics.backingHeight

    if (this.canvas.width !== metrics.backingWidth) {
      this.canvas.width = metrics.backingWidth
    }

    if (this.canvas.height !== metrics.backingHeight) {
      this.canvas.height = metrics.backingHeight
    }

    if (backingChanged) {
      // Assigning canvas.width/height resets the 2D context state.
      this.graphics.resetContextState()
    }

    this.zoom = metrics.zoom
    this.pixelRatio = metrics.pixelRatio
    this.renderScale = metrics.renderScale
    this.width = metrics.width
    this.height = metrics.height
    this.height2 = metrics.height
    this.graphics.setClip(0, 0, metrics.width, metrics.height)
    this.canvas.dataset.zoom = String(metrics.zoom)
    this.canvas.dataset.pixelRatio = String(metrics.pixelRatio)
    this.canvas.dataset.renderScale = String(metrics.renderScale)
  }

  /**
   * Converts a CSS-pixel viewport and a requested world scale into canvas metrics.
   *
   * `pixelRatio` is the effective number of backing-store pixels per CSS pixel. It
   * starts at the device pixel ratio, is never allowed above it, and is reduced only
   * when a very large viewport would exceed the pixel budget. Fractional render scales
   * preserve the requested CSS world size on fractional-DPR displays.
   */
  static computeDisplayMetrics(cssWidth: number, cssHeight: number, requestedZoom: number, devicePixelRatio: number): DisplayMetrics {
    const width = Number.isFinite(cssWidth) ? Math.max(1, Math.floor(cssWidth)) : 1
    const height = Number.isFinite(cssHeight) ? Math.max(1, Math.floor(cssHeight)) : 1
    const zoom = Number.isFinite(requestedZoom) ? Math.max(0.01, requestedZoom) : 1
    const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1

    let pixelRatio = Math.min(dpr, GameCanvas.maxDevicePixelRatio)
    const budgetRatio = Math.sqrt(GameCanvas.maxCanvasPixels / (width * height))
    pixelRatio = Math.max(GameCanvas.minPixelRatio, Math.min(pixelRatio, budgetRatio))

    const backingWidth = Math.max(1, Math.round(width * pixelRatio))
    const backingHeight = Math.max(1, Math.round(height * pixelRatio))
    const renderScale = zoom * pixelRatio

    return {
      width: Math.max(1, Math.ceil(width / zoom)),
      height: Math.max(1, Math.ceil(height / zoom)),
      zoom,
      pixelRatio,
      renderScale,
      backingWidth,
      backingHeight,
    }
  }

  setTrackOverview(center: { x: number; y: number } | null): void {
    this.trackOverview = center
  }

  getZoom(): number {
    return this.zoom
  }

  getPixelRatio(): number {
    return this.pixelRatio
  }

  getRenderScale(): number {
    return this.renderScale
  }

  getWidth(): number {
    return this.width
  }

  getHeight(): number {
    return this.height2
  }

  getGraphics(): Graphics {
    return this.graphics
  }

  beginFrame(): void {
    void this.micro
    void this.cameraOffsetX
    void this.cameraOffsetY
    void this.loadingScreenMode
    this.ctx.setTransform(1, 0, 0, 1, 0, 0)
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0)
    this.ctx.imageSmoothingEnabled = false
    this.processTimers()
  }

  drawSprite(g: Graphics, spriteNo: number, x: number, y: number): void {
    g.setClip(x, y, GameCanvas.spriteSizeX[spriteNo], GameCanvas.spriteSizeY[spriteNo])
    g.drawImage(
      this.spritesImage,
      x - GameCanvas.spriteOffsetX[spriteNo],
      y - GameCanvas.spriteOffsetY[spriteNo],
      Graphics.LEFT | Graphics.TOP,
    )
    g.setClip(0, 0, this.getWidth(), this.getHeight())
  }

  requestRepaint(var1: number): void {
    this.loadingScreenMode = var1
    if (var1 === 0) {
      this.splashImage = null
      this.logoImage = null
    } else {
      this.repaint()
      this.serviceRepaints()
    }
  }

  setUiOverlayEnabled(var1: boolean): void {
    this.isUiOverlayEnabled = var1
    void this.isUiOverlayEnabled
    this.repaint()
  }

  init(gamePhysics: GamePhysics): void {
    this.gamePhysics = gamePhysics
    gamePhysics.setMinimalScreenWH(this.width < this.height2 ? this.width : this.height2)
  }

  async loadSprites(flags: number): Promise<number> {
    // Keep the existing saved option bits; detailed artwork is now vector based.
    this.detailedBike = (flags & 1) !== 0
    return flags
  }

  resetInputState(): void {
    this.clearActiveInputs()
  }

  setViewPosition(dx: number, dy: number): void {
    this.dx = dx
    this.dy = dy
    this.gamePhysics?.setRenderMinMaxX(-dx, -dx + this.width)
  }

  getDx(): number {
    return this.dx
  }

  addDx(x: number): number {
    return x + this.dx
  }

  addDy(y: number): number {
    return -y + this.dy
  }

  drawLine(x: number, y: number, x2: number, y2: number): void {
    this.graphics.drawLine(this.addDx(x), this.addDy(y), this.addDx(x2), this.addDy(y2))
  }

  drawLineF16(x: number, y: number, x2: number, y2: number): void {
    this.graphics.drawLine(this.addDx(x / 16384), this.addDy(y / 16384), this.addDx(x2 / 16384), this.addDy(y2 / 16384))
  }

  renderBodyPart(x1F16: number, y1F16: number, x2F16: number, y2F16: number, bodyPartNo: number, tF16 = 32768): void {
    const x1 = x1F16 / 65536
    const y1 = y1F16 / 65536
    const x2 = x2F16 / 65536
    const y2 = y2F16 / 65536
    const t = tF16 / 65536
    const x = this.addDx(x1 * (1 - t) + x2 * t)
    const y = this.addDy(y1 * (1 - t) + y2 * t)
    this.graphics.drawVector(x, y, Math.atan2(y1 - y2, x2 - x1), (ctx) => {
      this.artwork.segment(ctx, Math.hypot(x2 - x1, y2 - y1), bodyPartNo, t)
    })
  }

  renderRiderArms(shoulderX: number, shoulderY: number, forkX: number, forkY: number, axleX: number, axleY: number): void {
    const grips = this.trialsControls ?? trialsGrips(forkX, forkY, axleX, axleY, this.trialsBikeScale)
    const drawArm = (sx: number, sy: number, hx: number, hy: number, far: boolean) => {
      const dx = hx - sx
      const dy = hy - sy
      const distance = Math.max(0.001, Math.hypot(dx, dy))
      // Two-bone visual IK: the shoulder follows the pose; the wrist stays on
      // the grip. Elbows bend down/back in the bike's coordinate system.
      const reachScale = Math.max(1, distance / 14.1)
      const upper = 7.2 * reachScale
      const lower = 7 * reachScale
      const along = (upper * upper - lower * lower + distance * distance) / (2 * distance)
      const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
      const elbowX = sx + dx / distance * along + dy / distance * bend
      const elbowY = sy + dy / distance * along - dx / distance * bend
      const segment = (x1: number, y1: number, x2: number, y2: number, forearm: boolean) => {
        this.graphics.drawVector(this.addDx(x1), this.addDy(y1), Math.atan2(y1 - y2, x2 - x1),
          (ctx) => this.artwork.arm(ctx, Math.hypot(x2 - x1, y2 - y1), forearm, far))
      }
      segment(sx, sy, elbowX, elbowY, false)
      segment(elbowX, elbowY, hx, hy, true)
      this.graphics.drawVector(this.addDx(hx), this.addDy(hy), grips.angle,
        (ctx) => this.artwork.glove(ctx, far))
    }
    const cos = Math.cos(grips.angle)
    const sin = Math.sin(grips.angle)
    drawArm(shoulderX + 0.6 * cos + 0.25 * sin, shoulderY - 0.6 * sin + 0.25 * cos, grips.farX, grips.farY, true)
    drawArm(shoulderX, shoulderY, grips.x, grips.y, false)
  }

  drawWheelArc(var1: number, var2: number, var3: number, var4: number): void {
    ++var3
    const var5 = this.addDx(var1 - var3)
    const var6 = this.addDy(var2 + var3)
    const var7 = var3 * 2
    const angle = -var4 / 65536 * 180 / Math.PI
    this.graphics.drawArc(var5, var6, var7, var7, angle + 170, 90)
  }

  drawCircle(x: number, y: number, size: number): void {
    const radius = size / 2
    const localX = this.addDx(x - radius)
    const localY = this.addDy(y + radius)
    this.graphics.drawArc(localX, localY, size, size, 0, 360)
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    this.graphics.fillRect(this.addDx(x), this.addDy(y), w, h)
  }

  drawForthSpriteByCenter(centerX: number, centerY: number): void {
    this.graphics.drawVector(this.addDx(centerX), this.addDy(centerY), 0, (ctx) => this.artwork.contact(ctx))
  }

  getRiderBootPose(ankleX: number, ankleY: number, kneeX: number, kneeY: number, bodyAngle: number, attached: boolean): { x: number; y: number; angle: number; ankleX: number; ankleY: number } {
    const offset = this.artwork.bootAnkleOffset()
    let angle = bodyAngle
    let x = this.trialsFootpeg.x, y = this.trialsFootpeg.y
    if (!attached) {
      const cos = Math.cos(angle), sin = Math.sin(angle)
      x = ankleX - (cos * offset.x - sin * offset.y)
      y = ankleY + sin * offset.x + cos * offset.y
    }
    // Fit the calf toward the knee while keeping the sole seated on the peg.
    for (let i = 0; i < 4 && attached; i++) {
      const cos = Math.cos(angle), sin = Math.sin(angle)
      ankleX = x + cos * offset.x - sin * offset.y
      ankleY = y - sin * offset.x - cos * offset.y
      const target = Math.atan2(kneeX - ankleX, kneeY - ankleY)
      const bend = Math.atan2(Math.sin(target - bodyAngle), Math.cos(target - bodyAngle))
      angle = bodyAngle + Math.max(-0.6, Math.min(0.6, bend))
    }
    const cos = Math.cos(angle), sin = Math.sin(angle)
    return { x, y, angle, ankleX: x + cos * offset.x - sin * offset.y, ankleY: y - sin * offset.x - cos * offset.y }
  }

  renderRiderBoot(x: number, y: number, angle: number): void {
    this.graphics.drawVector(this.addDx(x), this.addDy(y), angle, (ctx) => this.artwork.boot(ctx))
  }

  drawRiderHead(shoulderX: number, shoulderY: number, headX: number, headY: number, angleF16: number): void {
    // Keep the illustrated neck short as the legacy pose tables lean forward.
    const dx = headX - shoulderX, dy = headY - shoulderY
    const distance = Math.hypot(dx, dy)
    const scale = distance > 5 ? 5 / distance : 1
    const x = shoulderX + dx * scale, y = shoulderY + dy * scale
    this.graphics.drawVector(this.addDx(shoulderX), this.addDy(shoulderY), Math.atan2(-dy, dx), (ctx) => {
      const length = distance * scale
      ctx.beginPath();ctx.moveTo(0, -0.85);ctx.lineTo(length, -0.7);ctx.lineTo(length, 0.7);ctx.lineTo(0, 0.85);ctx.closePath()
      ctx.fillStyle = '#9c8267';ctx.fill()
    })
    this.drawHelmet(x, y, angleF16)
  }

  drawHelmet(x: number, y: number, angleF16: number): void {
    this.graphics.drawVector(this.addDx(x), this.addDy(y), angleF16 / 65536 - Math.PI / 2, (ctx) => this.artwork.helmet(ctx))
  }

  drawMenuCursor(graphics: Graphics, x: number, y: number, phase: number): void {
    graphics.drawVector(x, y, Math.sin(phase) * 0.12, (ctx) => {
      // Keep the illustration inside the original 8x8 cursor footprint.
      ctx.scale(0.72, 0.72)
      this.artwork.helmet(ctx)
    })
  }

  drawTime(time10Ms: number): void {
    const seconds = Math.trunc(time10Ms / 100)
    const time10MsPart = Math.trunc(time10Ms % 100)

    if (this.timeInSeconds !== seconds || GameCanvas.stringWithTime.length === 0) {
      const zeroPadding = seconds % 60 >= 10 ? '' : '0'
      GameCanvas.stringWithTime = `${Math.trunc(seconds / 60)}:${zeroPadding}${seconds % 60}.`
      this.timeInSeconds = seconds
    }

    if (this.time10MsToStringCache[time10MsPart].length === 0) {
      const zeroPadding = time10MsPart >= 10 ? '' : '0'
      this.time10MsToStringCache[time10MsPart] = `${zeroPadding}${time10Ms % 100}`
    }

    this.setColor(0, 0, 0)
    this.graphics.setFont(FontStorage.getFont(Font.STYLE_BOLD, Font.SIZE_MEDIUM))

    if (time10Ms > 3600000) {
      this.graphics.drawString('0:00.', this.width - GameCanvas.defaultFontWidth00, this.height2 - 5, Graphics.RIGHT | Graphics.BOTTOM)
      this.graphics.drawString('00', this.width - GameCanvas.defaultFontWidth00, this.height2 - 5, Graphics.LEFT | Graphics.BOTTOM)
    } else {
      this.graphics.drawString(GameCanvas.stringWithTime, this.width - GameCanvas.defaultFontWidth00, this.height2 - 5, Graphics.RIGHT | Graphics.BOTTOM)
      this.graphics.drawString(this.time10MsToStringCache[time10MsPart], this.width - GameCanvas.defaultFontWidth00, this.height2 - 5, Graphics.LEFT | Graphics.BOTTOM)
    }
  }

  handleTimerFired(var1: number): void {
    if (this.timerId === var1) {
      this.timerTriggered = true
    }
  }

  static advanceFlagAnimation(): void {
    GameCanvas.flagAnimationPhase += 655

  }

  renderStartFlag(x: number, y: number): void {
    this.graphics.drawVector(this.addDx(x), this.addDy(y), 0,
      (ctx) => this.artwork.flag(ctx, false, GameCanvas.flagAnimationPhase / 65536))
  }

  renderFinishFlag(x: number, y: number): void {
    this.graphics.drawVector(this.addDx(x), this.addDy(y), 0,
      (ctx) => this.artwork.flag(ctx, true, GameCanvas.flagAnimationPhase / 65536))
  }

  drawWheelTires(x: number, y: number, wheelIsThin: number, angle = 0, league = 0, rear = false): void {
    this.graphics.drawVector(this.addDx(x), this.addDy(y), 0, (ctx) => {
      if (this.detailedBike) this.artwork.wheel(ctx, wheelIsThin === 1, -angle / 65536, league, rear)
      else {
        ctx.beginPath()
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2)
        ctx.strokeStyle = '#17232d'
        ctx.lineWidth = wheelIsThin === 1 ? 1.5 : 2.1
        ctx.stroke()
      }
    })
  }

  renderTrialsBike(rearX: number, rearY: number, frontX: number, frontY: number, forkX: number, forkY: number, frameRearX: number, frameRearY: number, crashed: boolean): void {
    // The steering head and rear frame joint define a rigid chassis. Wheel
    // movement changes suspension length, never the body's scale or controls.
    const frameX = forkX - frameRearX, frameY = forkY - frameRearY
    const length = Math.hypot(frameX, frameY)
    if (length < 0.01) return
    const forwardX = frameX / length, forwardY = frameY / length
    const upX = -forwardY, upY = forwardX
    const originX = forkX - forwardX * 22 - upX * 12
    const originY = forkY - forwardY * 22 - upY * 12
    this.trialsBikeScale = 1
    this.trialsFootpeg = { x: originX + forwardX * 9 + upX * 2.6,
      y: originY + forwardY * 9 + upY * 2.6 }
    this.trialsControls = trialsGrips(forkX, forkY, originX + forwardX * 28, originY + forwardY * 28)
    const axleX = (frontX - originX) * forwardX + (frontY - originY) * forwardY
    const axleY = -((frontX - originX) * upX + (frontY - originY) * upY)
    const rearAxleX = (rearX - originX) * forwardX + (rearY - originY) * forwardY
    const rearAxleY = -((rearX - originX) * upX + (rearY - originY) * upY)
    this.trialsFrontAxle = { x: axleX, y: axleY, crashed }
    this.trialsBody = { x: originX, y: originY, angle: Math.atan2(-forwardY, forwardX) }
    this.graphics.drawVector(this.addDx(originX), this.addDy(originY), this.trialsBody.angle, (ctx) => {
      this.artwork.trialsBike(ctx, 22, -12, crashed, axleX, axleY, rearAxleX, rearAxleY)
    })
  }

  renderTrialsWheelOverlays(): void {
    const { x, y, angle } = this.trialsBody
    this.graphics.drawVector(this.addDx(x), this.addDy(y), angle, (ctx) => {
      this.artwork.rearFender(ctx)
      if (!this.trialsFrontAxle.crashed) this.artwork.nearFork(ctx, this.trialsFrontAxle.x, this.trialsFrontAxle.y)
    })
  }

  renderEnvironment(loader: LevelLoader, riderX: number, riderY: number, perspective: boolean, shadows: boolean): void {
    if (!loader.gameLevel) { this.clearScreenWithWhite();this.environmentFrame = null;return }
    const frame: EnvironmentFrame = { level: loader.gameLevel, revision: loader.viewRevision,
      difficulty: loader.currentLeagueIndex, track: loader.currentTrackIndex,
      width: this.width, height: this.height2, zoom: this.zoom, pixelRatio: this.pixelRatio,
      dx: this.dx, dy: this.dy, riderX, riderY, perspective, shadows, overview: this.trackOverview !== null }
    this.environmentFrame = frame
    this.graphics.drawVector(0, 0, 0, ctx => this.environment.draw(ctx, frame))
  }

  renderEnvironmentForeground(): void {
    const frame = this.environmentFrame
    if (!frame) return
    this.graphics.drawVector(0, 0, 0, ctx => this.environment.drawEdge(ctx, frame))
    const level = frame.level
    const start = level.pointPositions[level.startFlagPoint], finish = level.pointPositions[level.finishFlagPoint]
    if (start) this.renderStartFlag(start[0] / 8192, start[1] / 8192 + (frame.perspective ? 8 : 0))
    if (finish) this.renderFinishFlag(finish[0] / 8192, finish[1] / 8192 + (frame.perspective ? 8 : 0))
  }

  drawMenuBackdrop(): void {
    this.graphics.drawVector(0, 0, 0, ctx => {
      ctx.fillStyle = 'rgba(239, 235, 222, 0.86)'
      ctx.fillRect(0, 0, this.width, this.height2)
    })
  }

  clearScreenWithWhite(): void {
    this.graphics.setColor(255, 255, 255)
    this.graphics.fillRect(0, 0, this.width, this.height2)
  }

  setColor(red: number, green: number, blue: number): void {
    if (Micro.isInGameMenu) {
      red += 128
      green += 128
      blue += 128
      if (red > 240) {
        red = 240
      }
      if (green > 240) {
        green = 240
      }
      if (blue > 240) {
        blue = 240
      }
    }

    this.graphics.setColor(red, green, blue)
  }

  drawProgressBar(var1: number, mode: boolean): void {
    const h = mode ? this.height : this.height2
    this.setColor(0, 0, 0)
    this.graphics.fillRect(1, h - 4, this.width - 2, 3)
    this.setColor(255, 255, 255)
    this.graphics.fillRect(2, h - 3, toInt((BigInt((this.width - 4) << 16) * BigInt(var1)) >> 16n) >> 16, 1)
  }

  drawTimerMessage(): void {
    if (this.timerMessage.length === 0) {
      return
    }

    this.setColor(0, 0, 0)
    this.graphics.setFont(this.screenFont)
    if (this.height2 <= 128) {
      this.graphics.drawString(this.timerMessage, Math.trunc(this.width / 2), 1, Graphics.HCENTER | Graphics.TOP)
    } else {
      this.graphics.drawString(this.timerMessage, Math.trunc(this.width / 2), Math.trunc(this.height2 / 4), Graphics.HCENTER | Graphics.VCENTER)
    }

    if (this.timerTriggered) {
      this.timerTriggered = false
      this.timerMessage = ''
    }
  }

  setInputMode(var1: number): void {
    this.inputMode = var1
  }

  drawGame(g: Graphics): void {
    if (!Micro.isGameVisible || this.micro.isLoadingBlocked || this.gamePhysics === null) {
      return
    }

    if (this.loadingScreenMode !== 0) {
      g.setColor(255, 255, 255)
      g.fillRect(0, 0, this.getWidth(), this.getHeight())
      if (this.loadingScreenMode === 1) {
        if (this.logoImage !== null) {
          g.drawImage(this.logoImage, this.getWidth() >> 1, this.getHeight() >> 1, Graphics.HCENTER | Graphics.VCENTER)
          this.drawSprite(g, 16, this.getWidth() - GameCanvas.spriteSizeX[16] - 5, this.getHeight() - GameCanvas.spriteSizeY[16] - 7)
          this.drawSprite(
            g,
            17,
            this.getWidth() - GameCanvas.spriteSizeX[17] - 4,
            this.getHeight() - GameCanvas.spriteSizeY[17] - GameCanvas.spriteSizeY[16] - 9,
          )
        }
      } else if (this.splashImage !== null) {
        g.drawImage(this.splashImage, this.getWidth() >> 1, this.getHeight() >> 1, Graphics.HCENTER | Graphics.VCENTER)
      }

      const var3 = toInt(((BigInt(Micro.gameLoadingStateStage << 16) << 32n) / 655360n) >> 16n)
      this.drawProgressBar(var3, true)
      return
    }

    this.gamePhysics.setMotoComponents()
    const cameraX = this.trackOverview?.x ?? this.gamePhysics.getCamPosX() - this.cameraOffsetX
    const cameraY = this.trackOverview?.y ?? this.gamePhysics.getCamPosY() + this.cameraOffsetY
    this.setViewPosition(-cameraX + this.width / 2, cameraY + this.height2 / 2)
    this.gamePhysics.renderGame(this)
    // HUD text stays legible at overview scales, independent of world zoom.
    const width = this.width
    const height = this.height2
    const hudScale = Math.max(1, this.zoom) / this.zoom
    this.ctx.save()
    try {
      this.ctx.scale(hudScale, hudScale)
      this.width /= hudScale
      this.height2 /= hudScale
      this.graphics.setClip(0, 0, this.width, this.height2)
      if (this.isDrawingTime) {
        this.ctx.fillStyle = 'rgba(241, 237, 222, 0.88)'
        this.ctx.fillRect(Math.max(0, this.width - 96), this.height2 - 27, 96, 23)
        this.drawTime(this.micro.gameTimeMs / 10)
      }
      this.drawTimerMessage()
      this.drawProgressBar(this.gamePhysics.getProgressF16(), false)
    } finally {
      this.width = width
      this.height2 = height
      this.ctx.restore()
      this.graphics.setClip(0, 0, width, height)
    }
  }

  paint(g: Graphics): void {
    this.beginFrame()
    if (Micro.isInGameMenu && this.menuManager !== null) {
      this.menuManager.renderCurrentMenu(g)
      return
    }

    this.drawGame(g)
  }

  clearActiveInputs(): void {
    for (let var1 = 0; var1 < 10; ++var1) {
      this.activeKeys[var1] = false
    }

    for (let var1 = 0; var1 < 7; ++var1) {
      this.activeActions[var1] = false
    }
  }

  handleUpdatedInput(): void {
    let var1 = 0
    let var2 = 0
    const var3 = this.inputMode

    for (let var4 = 0; var4 < 10; ++var4) {
      if (this.activeKeys[var4]) {
        var1 += this.keyInputDeltaByMode[var3][var4][0]
        var2 += this.keyInputDeltaByMode[var3][var4][1]
      }
    }

    for (let var4 = 0; var4 < 7; ++var4) {
      if (this.activeActions[var4]) {
        var1 += this.actionInputDelta[var4][0]
        var2 += this.actionInputDelta[var4][1]
      }
    }

    this.gamePhysics?.setInputDirection(var1, var2)
  }

  processTimers(): void {
    for (let i = 0; i < this.timers.length; ) {
      if (this.timers[i].ready()) {
        this.handleTimerFired(this.timers[i].getId())
        this.timers.splice(i, 1)
      } else {
        ++i
      }
    }
  }

  processKeyPressed(keyCode: number): void {
    const action = this.getGameAction(keyCode)
    const numKey = keyCode - 48
    if (numKey >= 0 && numKey < 10) {
      this.activeKeys[numKey] = true
    } else if (action >= 0 && action < 7) {
      this.activeActions[action] = true
    }

    this.handleUpdatedInput()
  }

  processKeyReleased(keyCode: number): void {
    const action = this.getGameAction(keyCode)
    const numKey = keyCode - 48
    if (numKey >= 0 && numKey < 10) {
      this.activeKeys[numKey] = false
    } else if (action >= 0 && action < 7) {
      this.activeActions[action] = false
    }

    this.handleUpdatedInput()
  }

  getGameAction(keyCode: number): number {
    switch (keyCode) {
      case 1:
      case 2:
      case 5:
      case 6:
      case 8:
        return keyCode
      default:
        return -1
    }
  }

  scheduleGameTimerTask(timerMessage: string, delayMs: number): void {
    this.timerTriggered = false
    ++this.timerId
    this.timerMessage = timerMessage
    this.timers.push(new Timer(this.timerId, delayMs))
  }

  setMenuManager(menuManager: MenuManager | null): void {
    this.menuManager = menuManager
  }

  setRepaintHandler(repaintHandler: (() => void) | null): void {
    this.repaintHandler = repaintHandler
  }

  openPauseMenu(): void {
    if (this.menuManager !== null) {
      this.menuManager.isOpeningPauseMenu = true
      this.micro.gameToMenu()
    }
  }

  handleBackAction(): void {
    if (Micro.isInGameMenu) {
      this.menuManager?.handleBackAction()
    }
  }

  keyPressed(var1: number): void {
    if (Micro.isInGameMenu && this.menuManager !== null) {
      this.menuManager.processKeyCode(var1)
    }

    this.processKeyPressed(var1)
  }

  keyReleased(var1: number): void {
    this.processKeyReleased(var1)
  }

  showMenuButton(): void {
    this.isMenuButtonVisible = true
  }

  hideMenuButton(): void {
    this.isMenuButtonVisible = false
  }

  hasMenuButton(): boolean {
    return this.isMenuButtonVisible
  }

  showBackButton(): void {
    this.isBackButtonVisible = true
  }

  hideBackButton(): void {
    this.isBackButtonVisible = false
  }

  hasBackButton(): boolean {
    return this.isBackButtonVisible
  }

  repaint(): void {
    this.repaintHandler?.()
  }

  serviceRepaints(): void {
    this.repaintHandler?.()
  }
}
