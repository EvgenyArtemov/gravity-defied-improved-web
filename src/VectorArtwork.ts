/** Shared grip positions keep the hands attached to the fork-mounted bar. */
export function trialsGrips(forkX: number, forkY: number, axleX: number, axleY: number, scale = 1) {
  const length = Math.hypot(forkX - axleX, forkY - axleY) || 1
  const upX = (forkX - axleX) / length
  const upY = (forkY - axleY) / length
  const rightX = upY
  const rightY = -upX
  const x = forkX + (upX * 4.2 - rightX * 2.8) * scale
  const y = forkY + (upY * 4.2 - rightY * 2.8) * scale
  return { x, y, farX: x + (rightX * 0.75 + upX * 0.45) * scale,
    farY: y + (rightY * 0.75 + upY * 0.45) * scale, angle: Math.atan2(-rightY, rightX) }
}

/** Resolution-independent artwork. Coordinates are logical game pixels. */
export class VectorArtwork {
  private readonly paths = new Map<string, Path2D>()
  private readonly spokePaths = new Map<string, Path2D>()

  private path(data: string): Path2D {
    let path = this.paths.get(data)
    if (!path) {
      path = new Path2D(data)
      this.paths.set(data, path)
    }
    return path
  }

  private paint(ctx: CanvasRenderingContext2D, top: string, bottom: string, halfHeight = 8): CanvasGradient {
    // Canvas gradients capture the current transform. Create them in each part's
    // local coordinates so moving, rotating, or resizing never strands the paint.
    const paint = ctx.createLinearGradient(0, -halfHeight, 0, halfHeight)
    paint.addColorStop(0, top)
    paint.addColorStop(1, bottom)
    return paint
  }

  private shape(ctx: CanvasRenderingContext2D, data: string, fill: string | CanvasGradient, stroke = '#182534', width = 0.6): void {
    const path = this.path(data)
    ctx.fillStyle = fill
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.fill(path)
    ctx.stroke(path)
  }

  helmet(ctx: CanvasRenderingContext2D): void {
    this.shape(ctx, 'M-3.7 1 Q-5-4-1-5 Q3-6 4-2 L3.6 2.5 0 3.4-2.7 2.5Z', this.paint(ctx, '#f9fafc', '#899daf'))
    this.shape(ctx, 'M0-2.6 4-2 4.2-.1 1.3.8-.8-.5Z', this.paint(ctx, '#9bdfed', '#1e4054'), '#263a48', 0.35)
    this.shape(ctx, 'M-3.5-2.7 Q-1-5 1.4-4.2 L.8-3.2 Q-1.7-3.8-3.5-1.4Z', '#da403b', '#da403b', 0.15)
    this.shape(ctx, 'M.3 1 3.7.4 3.1 2.2 1.1 2.7Z', '#edf2f5', '#637889', 0.3)
  }

  segment(ctx: CanvasRenderingContext2D, length: number, kind: number, pivot: number): void {
    // The local x axis follows the actual joint segment, not a sprite frame.
    const thickness = kind === 2 ? 3.5 : kind === 1 ? 2.6 : 1.8
    ctx.translate(-length * pivot, 0)
    ctx.scale(length, thickness)
    this.shape(ctx, 'M0-.65 Q.18-1 .5-.85 L.91-.55 Q1-.4 1 0 L.95.6 Q.5 1 .08.6Z', this.paint(ctx, '#5ba8ed', '#163f88', 1), '#152c48', 0.035)
    this.shape(ctx, 'M.08-.55 .76-.45 .9-.2 .19-.2Z', '#a7d8f6', '#a7d8f6', 0.01)
    if (kind === 2) {
      this.shape(ctx, 'M.3-.15 .65-.1 .73.4 .35.45Z', '#2354a0', '#173d77', 0.02)
    } else {
      this.shape(ctx, 'M.73-.48 .95-.3 1 .05 .91.51 .73.52Z', '#24384d', '#152c48', 0.025)
    }
  }

  arm(ctx: CanvasRenderingContext2D, length: number, forearm: boolean, far: boolean): void {
    const shoulder = forearm ? 0.95 : 1.2
    const wrist = forearm ? 0.6 : 0.95
    ctx.beginPath()
    ctx.moveTo(0, -shoulder)
    ctx.quadraticCurveTo(length * 0.45, -shoulder * 1.08, length, -wrist)
    ctx.quadraticCurveTo(length + 0.35, 0, length, wrist)
    ctx.quadraticCurveTo(length * 0.4, shoulder, 0, shoulder)
    ctx.closePath()
    ctx.fillStyle = far ? '#25558b' : this.paint(ctx, '#67afe5', '#265d9b', 1.5)
    ctx.strokeStyle = '#233c54'
    ctx.lineWidth = 0.22
    ctx.fill();ctx.stroke()
    if (!far) {
      ctx.beginPath();ctx.moveTo(0.5, -shoulder * 0.6);ctx.lineTo(length - 0.6, -wrist * 0.6)
      ctx.strokeStyle = '#b0d9ee';ctx.lineWidth = 0.22;ctx.stroke()
    }
  }

  glove(ctx: CanvasRenderingContext2D, far: boolean): void {
    this.shape(ctx, 'M-1.1-.65 Q-.4-1.05 .7-.7 L1-.2 .8.65 Q0 1-1 .35Z', far ? '#384957' : '#e8e9e4', '#283a46', 0.18)
    this.shape(ctx, 'M-.8-.45 .25-.6 .6-.2 .25.1-.7 0Z', '#354958', '#354958', 0.08)
    ctx.strokeStyle = far ? '#71828d' : '#8b999f'
    ctx.lineWidth = 0.12
    ctx.stroke(this.path('M.3.15 .6.55 M-.1.2 .1.65'))
  }

  /** Seatless TXT-style trials chassis, in a 28-unit wheelbase. */
  trialsBike(ctx: CanvasRenderingContext2D, forkX: number, forkY: number, crashed: boolean): void {
    // Swingarm, chain, and compact rear suspension sit behind the engine.
    this.shape(ctx, 'M0-.5 12-5.3 13-3.7 1 .7Z', '#abb2b5', '#43494d', 0.25)
    ctx.strokeStyle = '#4c5050'
    ctx.lineWidth = 0.2
    ctx.stroke(this.path('M0 .8 12-2.7 M0-1 12-4.3'))
    this.shape(ctx, 'M7-9 8-9.4 12-4.5 11-4Z', '#34383c', '#24282a', 0.2)
    ctx.strokeStyle = '#d8dce0'
    ctx.lineWidth = 0.35
    ctx.stroke(this.path('M8-8.7 9.1-8.9 M8.5-7.9 9.6-8.1 M9-7.1 10.1-7.3 M9.5-6.3 10.6-6.5'))

    // Red tubular frame, with daylight through the triangle above the engine.
    ctx.strokeStyle = '#961821'
    ctx.lineWidth = 1.05
    ctx.stroke(this.path('M8-8.5 18-11.6 21-12.4 M8-8.5 11-3.5 17-3.6 21-12.4'))
    ctx.strokeStyle = '#ef343d'
    ctx.lineWidth = 0.5
    ctx.stroke(this.path('M8-8.8 18-11.9 21-12.7 M8-8.5 11-3.7 17-3.8 21-12.4'))

    // Small water-cooled single, magnesium cases, and aluminium sump guard.
    this.shape(ctx, 'M13-7.5 14-10 17-9.7 17.8-7 16-5.8Z', '#777e81', '#303639', 0.25)
    ctx.strokeStyle = '#c4c9cb'
    ctx.lineWidth = 0.2
    ctx.stroke(this.path('M14-9.3 16.9-9 M13.8-8.6 17.1-8.3 M13.6-7.9 17.3-7.6'))
    this.shape(ctx, 'M10-5.9 Q11-8 14-7.1 L17-6.3 18-4.2 16-2.5 11-2.8 9.8-4Z', this.paint(ctx, '#c7cbcd', '#666d70'), '#343a3d', 0.3)
    this.shape(ctx, 'M10.5-4.9 Q10.5-6.8 12.7-6.6 Q15-6.3 14.9-4.6 Q14.6-2.9 12.5-3 Q10.7-3 10.5-4.9Z', '#969da1', '#444b50', 0.25)
    ctx.strokeStyle = '#d7dcde'
    ctx.lineWidth = 0.2
    ctx.stroke(this.path('M11.4-5.8 13.4-5.7 M11.6-5.2 13.5-5.1'))
    this.shape(ctx, 'M9.3-2.9 17.8-2.8 18.7-3.8 19-2.7 17.4-1.8 10.1-1.9Z', '#c4c9cb', '#525b5f', 0.25)

    // Tucked exhaust expansion chamber and silencer, rather than a large engine block.
    this.shape(ctx, 'M17-8.8 Q20-8.3 18.6-6.4 Q17.8-5 16.5-5.8 Q15.5-6.6 17.1-7.4 Q18.6-7.9 17-8.3Z', '#b4aaa0', '#575754', 0.22)
    this.shape(ctx, 'M4-9.5 9-10.5 10-8.8 5-7.7Z', '#a1a6a8', '#43494d', 0.25)

    // Long, raised rear mudguard and low airbox: no saddle or motocross tank.
    this.shape(ctx, 'M-3-12.2 Q2-12.5 7-10.8 L13-9.8 17-10.9 19-11.1 17-8.2 11-7.9 6-9.4 Q1-11.2-3-11.7Z', '#e3212d', '#861a21', 0.28)
    this.shape(ctx, 'M-2-12 3-11.9 9-10.1 12-9.5 10-9 4-10.9Z', '#faf9f4', '#faf9f4', 0.08)
    this.shape(ctx, 'M10.6-9.4 17.8-10.8 16.4-8.7 12-8.4Z', '#f8f7f2', '#d1ceca', 0.12)
    this.shape(ctx, 'M13-9.1 17.3-10.1 16.8-9.1 14-8.6Z', '#e3212d', '#e3212d', 0.1)
    ctx.save()
    ctx.translate(11.5, -8.7)
    ctx.rotate(-0.19)
    ctx.font = 'italic bold 1.35px Arial, sans-serif'
    ctx.fillStyle = '#ffffff'
    ctx.fillText('GASGAS', 0, 0)
    ctx.restore()
    this.shape(ctx, 'M17.6-11.1 19.4-13.4 21.4-13 20.5-10.6 18.9-9.8Z', '#e3212d', '#8f2027', 0.2)
    this.shape(ctx, 'M18.6-11.1 19.8-12.6 20.5-12.5 20-10.9Z', '#fffaf2', '#fffaf2', 0.08)
    ctx.strokeStyle = '#262b2e'
    ctx.lineWidth = 0.35
    ctx.stroke(this.path('M19.2-10.6 18.7-8.1 M19.8-10.9 19.4-8.6 M20.3-11.2 20-9.2'))

    if (!crashed) {
      // Both fork legs follow the simulated steering joint and front axle.
      ctx.strokeStyle = '#363b3d'
      ctx.lineWidth = 1.15
      ctx.beginPath();ctx.moveTo(forkX, forkY);ctx.lineTo(28, 0);ctx.stroke()
      ctx.strokeStyle = '#d0b46a'
      ctx.lineWidth = 0.7
      ctx.beginPath();ctx.moveTo(forkX, forkY);ctx.lineTo(forkX * 0.45 + 28 * 0.55, forkY * 0.45);ctx.stroke()
      ctx.strokeStyle = '#c4cbd0'
      ctx.lineWidth = 0.6
      ctx.beginPath();ctx.moveTo(forkX * 0.48 + 28 * 0.52, forkY * 0.48);ctx.lineTo(28, 0);ctx.stroke()
      ctx.save()
      ctx.translate(forkX, forkY)
      ctx.rotate(Math.atan2(forkY, forkX - 28) + Math.PI / 2)
      // Short clamps and a swept aluminium trials bar, with two visible grips.
      this.shape(ctx, 'M-.55-.2 .55-.2 .5-1.5-.5-1.5Z', '#6c777d', '#343d43', 0.16)
      ctx.strokeStyle = '#7b858b';ctx.lineWidth = 0.42
      ctx.stroke(this.path('M0-1.3 0-2.6 Q0-3.55-1.25-3.75 L-3.65-4.2 M0-2.6 Q.55-3.6-.55-4.05 L-2.8-4.7'))
      ctx.strokeStyle = '#e0e4e4';ctx.lineWidth = 0.15
      ctx.stroke(this.path('M-.12-1.5-.12-2.6 Q-.12-3.4-1.3-3.6 L-2.2-3.8'))
      ctx.strokeStyle = '#26343c';ctx.lineWidth = 0.65
      ctx.stroke(this.path('M-3.65-4.2-2-4.2 M-2.85-4.65-1.25-4.65'))
      ctx.strokeStyle = '#bdc5c7';ctx.lineWidth = 0.18
      ctx.stroke(this.path('M-3.1-4.7 Q-2.15-5.4-1.1-4.8'))
      ctx.restore()
      this.shape(ctx, 'M20.8-13.3 22.7-13.7 24-10 22-10Z', '#faf9f5', '#c4c6c4', 0.2)
      this.shape(ctx, 'M21.5-12.8 22.5-13 23.1-11.2 22.3-11Z', '#e3212d', '#e3212d', 0.1)
      // Mount the mudguard to the fork above the axle. Its circular profile
      // follows the tire instead of forming a flat wing across the wheel.
      ctx.save()
      ctx.translate(28, 0)
      ctx.rotate(Math.atan2(forkY, forkX - 28) + Math.PI / 2)
      this.shape(ctx, 'M-4.9-6.25 C-2.1-8.45 1.65-8.6 4.45-6.9 L6.1-5.25 5.9-5.15 4.2-6.55 C1.55-8.1-2-8-4.75-5.95Z', '#e92330', '#971b25', 0.18)
      ctx.strokeStyle = '#ff8b8c'
      ctx.lineWidth = 0.14
      ctx.stroke(this.path('M-3.8-6.9 Q0-8.9 3.5-7.3'))
      ctx.strokeStyle = '#555d60'
      ctx.lineWidth = 0.35
      ctx.stroke(this.path('M-.5-6.4 0-7.8 .8-7.75'))
      ctx.restore()
    }
    ctx.strokeStyle = '#343a3d'
    ctx.lineWidth = 0.45
    ctx.stroke(this.path('M10.8-3.3 8.9-2.6 7.8-2.7'))
  }

  private spokes(rear: boolean, far: boolean): Path2D {
    const key = `${rear}:${far}`
    let path = this.spokePaths.get(key)
    if (!path) {
      path = new Path2D()
      const rimRadius = (rear ? 4.75 : 5.45) - 0.08
      // 18 spokes on each hub flange, alternating leading/trailing tangents.
      // Offset the far flange half a pair so both sides form crossed lacing.
      for (let i = 0; i < 18; i++) {
        const rimAngle = (i * 2 + (far ? 1 : 0)) * Math.PI / 18
        const hubAngle = rimAngle + (i % 2 === 0 ? 1 : -1) * Math.PI / 2
        path.moveTo(Math.cos(hubAngle) * 0.95, Math.sin(hubAngle) * 0.95)
        path.lineTo(Math.cos(rimAngle) * rimRadius, Math.sin(rimAngle) * rimRadius)
      }
      this.spokePaths.set(key, path)
    }
    return path
  }

  wheel(ctx: CanvasRenderingContext2D, thin: boolean, angle: number, league: number, rear: boolean): void {
    const rimRadius = rear ? 4.75 : 5.45
    const outerRadius = thin ? 7 : 7.25
    ctx.save()
    ctx.rotate(angle)
    ctx.strokeStyle = '#bac1c3'
    ctx.lineWidth = 0.085
    ctx.stroke(this.spokes(rear, true))
    ctx.strokeStyle = '#7a858a'
    ctx.lineWidth = 0.11
    ctx.stroke(this.spokes(rear, false))
    ctx.restore()
    // The smaller rear rim leaves a deeper, high-volume rubber sidewall.
    ctx.beginPath();ctx.arc(0, 0, (rimRadius + outerRadius) / 2, 0, Math.PI * 2)
    ctx.strokeStyle = '#25282a';ctx.lineWidth = outerRadius - rimRadius;ctx.stroke()
    ctx.beginPath();ctx.arc(0, 0, rimRadius, 0, Math.PI * 2)
    ctx.strokeStyle = '#647076';ctx.lineWidth = 0.32;ctx.stroke()
    ctx.beginPath();ctx.arc(0, 0, rimRadius - 0.1, 0, Math.PI * 2)
    ctx.strokeStyle = '#d1d6d7';ctx.lineWidth = 0.12;ctx.stroke()
    // Raised, separated shoulder blocks give the tire a knobby silhouette.
    // Rotate them with the spokes so the tread visibly rolls with the wheel.
    ctx.save()
    ctx.rotate(angle)
    ctx.fillStyle = '#292d2d'
    ctx.strokeStyle = '#151a1b'
    ctx.lineWidth = 0.12
    const tread = this.path(thin
      ? 'M6.45-.5 6.98-.55 7.15-.3 7.15.3 6.55.5Z'
      : 'M6.5-.57 7.18-.62 7.42-.32 7.42.34 6.6.57Z')
    const treadFace = this.path(thin ? 'M6.88-.4 7.02-.3 7.02.22' : 'M7.08-.47 7.27-.3 7.27.25')
    for (let i = 0; i < 24; i++) {
      ctx.fill(tread)
      ctx.stroke(tread)
      ctx.strokeStyle = '#626867'
      ctx.lineWidth = 0.1
      ctx.stroke(treadFace)
      ctx.strokeStyle = '#151a1b'
      ctx.lineWidth = 0.12
      ctx.rotate(Math.PI / 12)
    }
    ctx.restore()
    ctx.beginPath();ctx.arc(0, 0, rimRadius + 0.55, 0, Math.PI * 2)
    ctx.strokeStyle = '#505655';ctx.lineWidth = 0.14;ctx.stroke()
    ctx.beginPath();ctx.arc(0, 0, 1.55, 0, Math.PI * 2)
    ctx.strokeStyle = '#a8adae';ctx.lineWidth = 0.45;ctx.stroke()
    ctx.beginPath();ctx.arc(0, 0, 0.65, 0, Math.PI * 2)
    ctx.fillStyle = league === 3 ? '#727eaa' : league > 0 ? '#c32932' : '#727a7e';ctx.fill()
    ctx.beginPath();ctx.arc(0, 0, 0.25, 0, Math.PI * 2)
    ctx.fillStyle = '#d9ddde';ctx.fill()
  }

  contact(ctx: CanvasRenderingContext2D): void {
    this.shape(ctx, 'M-1.5-1.2 1-.9 1.8.5 1.1 1.3-1.6 1Z', '#263545', '#142231', 0.4)
  }

  flag(ctx: CanvasRenderingContext2D, finish: boolean, phase: number): void {
    const wave = Math.sin(phase) * 1.4
    ctx.strokeStyle = '#34495b'
    ctx.lineWidth = 0.8
    ctx.stroke(this.path('M0 0V-32'))
    ctx.translate(0, -32)
    // A continuous cloth wave keeps the original flag animation cadence.
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(4, wave - 1, 8, 2 - wave, 12, wave)
    ctx.lineTo(12, 8 + wave)
    ctx.bezierCurveTo(8, 10 - wave, 4, 7 + wave, 0, 8)
    ctx.closePath()
    ctx.fillStyle = finish ? '#f0f5f6' : '#e44949'
    ctx.fill()
    ctx.save()
    ctx.clip()
    if (finish) {
      ctx.fillStyle = '#263543'
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          if ((row + col) % 2 === 0) ctx.fillRect(col * 3, row * 3 + wave * col / 4, 3, 3)
        }
      }
    } else {
      ctx.strokeStyle = '#ffd2c2'
      ctx.lineWidth = 0.6
      ctx.beginPath()
      ctx.moveTo(2, 1)
      ctx.quadraticCurveTo(6, wave, 10, 2)
      ctx.stroke()
    }
    ctx.restore()
    ctx.strokeStyle = '#34495b'
    ctx.lineWidth = 0.45
    ctx.stroke()
  }
}
