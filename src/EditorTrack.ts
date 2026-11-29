import { GameLevel } from './GameLevel.ts'

export type Point = [number, number]
export type EditorTrack = {
  version: 1
  name: string
  points: Point[]
  spawn: Point
  finish: Point
}

export function flatTrack(): EditorTrack {
  return {
    version: 1, name: 'Untitled track',
    points: [-120, -50, 0, 60, 120, 180, 240, 300, 360].map(x => [x, 0]),
    spawn: [-50, 16], finish: [300, 0],
  }
}

function isPoint(value: unknown): value is Point {
  return Array.isArray(value) && value.length === 2 &&
    value.every(n => Number.isInteger(n) && n >= -32768 && n <= 32767)
}

export function groundAt(points: Point[], x: number): number {
  const right = points.findIndex(p => p[0] >= x)
  if (right < 0) return points[points.length - 1][1]
  if (!right) return points[0][1]
  const [ax, ay] = points[right - 1]
  const [bx, by] = points[right]
  return ay + (x - ax) * (by - ay) / (bx - ax)
}

// Wheel centers are 14 terrain units either side of the spawn. Allow for the
// tire radius horizontally and for the perspective collision offset vertically.
export function spawnClearance(points: Point[], x: number): number {
  const left = x - 22
  const right = x + 22
  let highest = Math.max(groundAt(points, left), groundAt(points, right))
  for (const [px, py] of points) {
    if (px > right) break
    if (px > left) highest = Math.max(highest, py)
  }
  return Math.ceil(highest) + 16
}

export function rideSpawn(track: Pick<EditorTrack, 'points' | 'spawn'>): Point {
  const [x, y] = track.spawn
  return [x, Math.max(y, spawnClearance(track.points, x))]
}

export function validateTrack(value: unknown): EditorTrack {
  const t = value as Partial<EditorTrack> | null
  if (t?.version !== 1) throw new Error('Expected a version 1 track file.')
  if (typeof t.name !== 'string' || !t.name.trim()) throw new Error('Give your track a name.')
  const p = t.points
  if (!Array.isArray(p) || p.length < 4 || p.length > 32767 || !p.every(isPoint))
    throw new Error('Use 4–32767 terrain points with integer coordinates from −32768 to 32767.')
  if (p.some(([x], i) => i > 0 && x <= p[i - 1][0]))
    throw new Error('Terrain points must run from left to right.')
  // Collision projection squares segment lengths in signed 16.16 arithmetic.
  if (p.some(([x, y], i) => i > 0 && Math.hypot(x - p[i - 1][0], y - p[i - 1][1]) >= Math.sqrt(2 ** 21)))
    throw new Error('Add intermediate terrain points to shorten long segments.')
  if (!isPoint(t.spawn) || !isPoint(t.finish)) throw new Error('Spawn and finish need valid integer coordinates.')
  const [sx] = t.spawn
  const [fx, fy] = t.finish
  const finish = p.findIndex(([x, y]) => x === fx && y === fy)
  if (finish < 2 || finish >= p.length - 1) throw new Error('Place the finish on a terrain point with ground beyond it.')
  if (sx <= p[0][0] || sx >= p[finish - 1][0])
    throw new Error('Place the spawn on the course with a point between it and the finish.')
  if (rideSpawn({points: p, spawn: t.spawn})[1] > 32767)
    throw new Error('Lower the terrain under the spawn or move the spawn to a lower section.')
  return {version: 1, name: t.name, points: p, spawn: t.spawn, finish: t.finish}
}

export function playableLevel(track: EditorTrack): GameLevel {
  const level = new GameLevel()
  level.setStartAndFinishPositions(...rideSpawn(track), ...track.finish)
  for (const [x, y] of track.points) level.addPointSimple(x, y)
  level.finishFlagPoint = track.points.findIndex(([x]) => x === track.finish[0])
  const afterSpawn = track.points.findIndex(([x]) => x > track.spawn[0])
  level.startFlagPoint = Math.min(afterSpawn + 1, level.finishFlagPoint - 1)
  return level
}
