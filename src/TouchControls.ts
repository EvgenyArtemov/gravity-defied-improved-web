type TouchControlsHandlers = {
  keyPressed: (keyCode: number) => void
  keyReleased: (keyCode: number) => void
  back: () => void
  fullscreen: () => void
}

export class TouchControls {
  private readonly container: HTMLDivElement
  private readonly canFullscreen: boolean

  constructor(root: HTMLElement, handlers: TouchControlsHandlers) {
    this.container = document.createElement('div')
    this.canFullscreen = document.fullscreenEnabled === true
    this.container.className = this.buildClassName(false, false)
    this.container.addEventListener('contextmenu', (event) => event.preventDefault())

    const keys: Array<[string, string, number]> = [
      ['touch-left', 'Lean backward', 2],
      ['touch-right', 'Lean forward', 5],
      ['touch-up', 'Accelerate', 1],
      ['touch-down', 'Brake', 6],
      ['touch-ok', 'Select', 8],
    ]

    for (const [className, label, keyCode] of keys) {
      const button = this.addButton(className, label)
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault()
        button.setPointerCapture(event.pointerId)
        button.classList.add('pressed')
        handlers.keyPressed(keyCode)
      })

      const release = (): void => {
        button.classList.remove('pressed')
        handlers.keyReleased(keyCode)
      }
      button.addEventListener('pointerup', release)
      button.addEventListener('pointercancel', release)
    }

    this.addButton('touch-back', 'Menu or back').addEventListener('pointerdown', (event) => {
      event.preventDefault()
      handlers.back()
    })

    if (this.canFullscreen) {
      this.addButton('touch-fullscreen', 'Toggle fullscreen').addEventListener('pointerdown', (event) => {
        event.preventDefault()
        handlers.fullscreen()
      })
    }

    root.append(this.container)
  }

  update(isInMenu: boolean, isBackAvailable: boolean): void {
    const className = this.buildClassName(isInMenu, isBackAvailable)
    if (this.container.className !== className) {
      this.container.className = className
    }
  }

  private buildClassName(isInMenu: boolean, isBackAvailable: boolean): string {
    return `touch-controls${isInMenu ? ' in-menu' : ''}${isBackAvailable ? ' has-back' : ''}${this.canFullscreen ? ' can-fullscreen' : ''}`
  }

  private addButton(className: string, label: string): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = className
    button.setAttribute('aria-label', label)
    this.container.append(button)
    return button
  }
}
