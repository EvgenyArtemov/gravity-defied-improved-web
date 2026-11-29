import { flatTrack, validateTrack } from './EditorTrack.ts'
import type { EditorTrack, Point } from './EditorTrack.ts'
import type { LevelLoader } from './LevelLoader.ts'
import { TrackCanvas } from './TrackCanvas.ts'
import type { EditTool } from './TrackCanvas.ts'

const storagePrefix = 'gravity-defied.editor.v1.'
const hints: Record<EditTool, string> = {
  Terrain: 'Tap to add a point. Drag a point to shape the terrain.',
  Delete: 'Tap a terrain point to remove it.',
  Spawn: 'Tap or drag to place the rider above the terrain.',
  Finish: 'Tap or drag to put the flag on a terrain point.',
  Pan: 'Drag to move the view.',
}

function button(label: string, action: () => void): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.onclick = action
  return b
}

export class LevelEditor {
  mode: 'closed' | 'editing' | 'riding' | 'stopped' = 'closed'
  private track = flatTrack()
  private saved = ''
  private key = ''
  private past: string[] = []
  private future: string[] = []
  private readonly panel = document.createElement('section')
  private readonly ridePanel = document.createElement('section')
  private readonly name = document.createElement('input')
  private readonly status = document.createElement('output')
  private readonly library = document.createElement('select')
  private readonly canvas: TrackCanvas
  private readonly undoButton = button('Undo', () => this.history(false))
  private readonly redoButton = button('Redo', () => this.history(true))

  constructor(root: HTMLElement, loader: LevelLoader, ride: (track: EditorTrack) => void, leave: () => void) {
    this.canvas = new TrackCanvas(() => this.track, before => this.record(before), msg => this.message(msg))
    this.panel.className = 'level-editor'
    this.ridePanel.className = 'ride-result'
    this.panel.hidden = this.ridePanel.hidden = true
    root.append(this.panel, this.ridePanel)
    const row = (className: string) => {
      const el = document.createElement('div')
      el.className = className
      this.panel.append(el)
      return el
    }
    const header = row('editor-bar editor-heading')
    const title = document.createElement('h1')
    title.textContent = 'Level Editor'
    this.name.setAttribute('aria-label', 'Track name')
    this.name.placeholder = 'Track name'
    this.name.oninput = () => {
      const before = JSON.stringify(this.track)
      this.track.name = this.name.value
      this.record(before)
    }
    header.append(title, this.name, button('Save', () => this.attempt(() => this.save())),
      button('Test Ride', () => this.attempt(() => {
        this.canvas.endGesture()
        validateTrack(this.track)
        this.panel.hidden = true
        this.mode = 'riding'
        ride(this.track)
      })), button('Main Menu', () => {
        if (!this.canReplace()) return
        this.panel.hidden = true
        this.mode = 'closed'
        leave()
      }))

    const files = row('editor-bar')
    const remix = document.createElement('select')
    remix.setAttribute('aria-label', 'Remix a built-in track')
    remix.add(new Option('Remix built-in…', ''))
    loader.levelNames.forEach((tracks, league) => {
      const group = document.createElement('optgroup')
      group.label = ['Easy', 'Medium', 'Pro'][league]
      tracks.forEach((name, index) => group.append(new Option(name, [league, index].join(','))))
      remix.append(group)
    })
    remix.onchange = () => this.attempt(() => {
      const [league, index] = remix.value.split(',').map(Number)
      remix.selectedIndex = 0
      if (!this.canReplace()) return
      const level = loader.copyArchiveLevel(league, index)
      const points = Array.from({length: level.pointsCount}, (_, i): Point => [level.getPointX(i), level.getPointY(i)])
      const finish = points.find(p => p[0] > level.getFinishPosX())!
      this.replace(validateTrack({version: 1, name: loader.getName(league, index) + ' remix', points,
        spawn: [level.getStartPosX(), level.getStartPosY()], finish: [...finish]}), '', false)
    })
    this.library.setAttribute('aria-label', 'My Tracks')
    this.library.onchange = () => this.attempt(() => {
      const key = this.library.value
      this.library.selectedIndex = 0
      if (!this.canReplace()) return
      this.replace(validateTrack(JSON.parse(localStorage.getItem(key) ?? 'null')), key, true)
    })
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.hidden = true
    input.onchange = async () => {
      const file = input.files?.[0]
      input.value = ''
      if (!file) return
      try {
        const track = validateTrack(JSON.parse(await file.text()))
        if (this.mode === 'editing' && this.canReplace()) {
          const key = this.store(track)
          this.replace(track, key, true)
          this.refreshLibrary()
          this.message('Imported into My Tracks.')
        }
      } catch (err) { this.error(err) }
    }
    files.append(button('New track', () => {
      if (this.canReplace()) this.replace(flatTrack(), '', true)
    }), remix, this.library, button('Import', () => input.click()), input,
    button('Export', () => this.attempt(() => {
      validateTrack(this.track)
      const blob = new Blob([JSON.stringify(this.track, null, 2)], {type: 'application/json'})
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = this.track.name + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })))
    this.panel.append(this.canvas.element)
    const tools = row('editor-bar editor-tools')
    for (const tool of Object.keys(hints) as EditTool[]) {
      const b = button(tool, () => {
        this.canvas.endGesture()
        this.canvas.tool = tool
        for (const item of tools.querySelectorAll('[aria-pressed]')) item.setAttribute('aria-pressed', String(item === b))
        this.message(hints[tool])
      })
      b.setAttribute('aria-pressed', String(tool === this.canvas.tool))
      tools.append(b)
    }
    tools.append(this.undoButton, this.redoButton, button('−', () => this.canvas.zoom(1 / 1.4)),
      button('+', () => this.canvas.zoom(1.4)), button('Fit', () => this.canvas.fit()))
    this.status.setAttribute('aria-live', 'polite')
    this.panel.append(this.status)
    window.addEventListener('beforeunload', e => {
      if (this.mode !== 'closed' && this.dirty()) { e.preventDefault(); e.returnValue = '' }
    })
  }

  open(): void {
    this.mode = 'editing'
    this.panel.hidden = false
    this.replace(flatTrack(), '', true)
    this.attempt(() => this.refreshLibrary())
  }

  stopRide(title: string, retry: () => void): void {
    this.mode = 'stopped'
    const h = document.createElement('h2')
    h.textContent = title
    const back = button('Back to Editor', () => {
      this.mode = 'editing'
      this.ridePanel.hidden = true
      this.panel.hidden = false
      this.canvas.draw()
    })
    this.ridePanel.replaceChildren(h, button('Retry', () => {
      this.mode = 'riding'
      this.ridePanel.hidden = true
      retry()
    }), back)
    this.ridePanel.hidden = false
    back.focus()
  }

  private message(text: string): void { this.status.textContent = text }
  private dirty(): boolean { return JSON.stringify(this.track) !== this.saved }
  private canReplace(): boolean {
    this.canvas.endGesture()
    return !this.dirty() || window.confirm('Discard unsaved changes to this track?')
  }

  private replace(track: EditorTrack, key: string, clean: boolean): void {
    this.track = track
    this.key = key
    this.saved = clean ? JSON.stringify(track) : ''
    this.past = []
    this.future = []
    this.sync()
    this.canvas.fit()
    this.message(hints[this.canvas.tool])
  }

  private record(before: string): void {
    if (before === JSON.stringify(this.track)) return
    this.past.push(before)
    if (this.past.length > 80) this.past.shift()
    this.future = []
    this.sync()
    this.message('Unsaved changes')
  }

  private history(redo: boolean): void {
    this.canvas.endGesture()
    const snapshot = (redo ? this.future : this.past).pop()
    if (!snapshot) return
    const destination = redo ? this.past : this.future
    destination.push(JSON.stringify(this.track))
    this.track = JSON.parse(snapshot)
    this.sync()
    this.canvas.draw()
    this.message(hints[this.canvas.tool])
  }

  private sync(): void {
    if (this.name.value !== this.track.name) this.name.value = this.track.name
    this.undoButton.disabled = !this.past.length
    this.redoButton.disabled = !this.future.length
  }

  private store(track: EditorTrack, key = storagePrefix + crypto.getRandomValues(new Uint32Array(4)).join('-')): string {
    localStorage.setItem(key, JSON.stringify(track))
    return key
  }

  private save(): void {
    validateTrack(this.track)
    this.key = this.store(this.track, this.key || undefined)
    this.saved = JSON.stringify(this.track)
    this.refreshLibrary()
    this.message('Saved to My Tracks.')
  }

  private refreshLibrary(): void {
    this.library.replaceChildren(new Option('My Tracks…', ''))
    for (const key of Object.keys(localStorage).filter(k => k.startsWith(storagePrefix))) {
      try {
        const track = validateTrack(JSON.parse(localStorage.getItem(key)!))
        this.library.add(new Option(track.name, key))
      } catch { /* A damaged entry must not hide other saved tracks. */ }
    }
  }

  private attempt(action: () => void): void {
    try { action() } catch (err) { this.error(err) }
  }

  private error(err: unknown): void {
    this.message(err instanceof Error ? err.message : 'Could not complete this action.')
  }
}
