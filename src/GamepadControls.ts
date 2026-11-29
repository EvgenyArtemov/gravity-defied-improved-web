/**
 * Gamepad input adapter for Gravity Defied Web.
 *
 * Standard-mapping controls:
 *   A (0)            -> confirm / OK           (game key 8)
 *   B (1), Start (9) -> back (menu)
 *   D-pad up (12)    -> accelerate / up        (game key 1)
 *   D-pad down (13)  -> brake / down           (game key 6)
 *   D-pad left (14)  -> lean back / left       (game key 2)
 *   D-pad right (15) -> lean forward / right   (game key 5)
 *   RT (7)           -> accelerate / up        (game key 1)
 *   LT (6)           -> brake / down           (game key 6)
 *   Left stick X     -> lean back / forward    (game keys 2 / 5, 0.35 deadzone)
 *   Left stick Y     -> accelerate / brake     (game keys 1 / 6, 0.35 deadzone)
 *
 * Pressed sources are merged into a set of game key codes and diffed against
 * the previous poll, so handlers fire exactly once per press/release edge.
 * poll() is designed to be called from the main requestAnimationFrame loop;
 * this class owns no timers, event listeners, or dependencies.
 */

export type GamepadControlsHandlers = {
  keyPressed: (keyCode: number) => void
  keyReleased: (keyCode: number) => void
  back: () => void
}

const ACCELERATE_KEY = 1
const LEAN_BACK_KEY = 2
const LEAN_FORWARD_KEY = 5
const BRAKE_KEY = 6
const CONFIRM_KEY = 8

const BUTTON_A = 0
const BUTTON_B = 1
const BUTTON_LEFT_TRIGGER = 6
const BUTTON_RIGHT_TRIGGER = 7
const BUTTON_START = 9
const BUTTON_DPAD_UP = 12
const BUTTON_DPAD_DOWN = 13
const BUTTON_DPAD_LEFT = 14
const BUTTON_DPAD_RIGHT = 15

const AXIS_X = 0
const AXIS_Y = 1
const AXIS_DEADZONE = 0.35

function isButtonPressed(gamepad: Gamepad, index: number): boolean {
  const button: GamepadButton | undefined = gamepad.buttons[index]
  return button !== undefined && button.pressed
}

function readAxis(gamepad: Gamepad, index: number): number {
  const value: number | undefined = gamepad.axes[index]
  return value ?? 0
}

function findFirstGamepad(): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null
  }

  const gamepads: ArrayLike<Gamepad | null | undefined> | null = navigator.getGamepads()
  if (gamepads === null) {
    return null
  }

  for (let index = 0; index < gamepads.length; index += 1) {
    const gamepad = gamepads[index]
    if (gamepad) {
      return gamepad
    }
  }

  return null
}

export class GamepadControls {
  private readonly handlers: GamepadControlsHandlers
  private readonly pressedKeys: Set<number> = new Set<number>()
  private backPressed = false
  private connected = false

  constructor(handlers: GamepadControlsHandlers) {
    this.handlers = handlers
  }

  get isConnected(): boolean {
    return this.connected
  }

  poll(): boolean {
    const gamepad = findFirstGamepad()
    if (gamepad === null) {
      return this.releaseAll()
    }

    let changed = !this.connected
    this.connected = true

    const nextKeys: Set<number> = new Set<number>()

    if (isButtonPressed(gamepad, BUTTON_A)) {
      nextKeys.add(CONFIRM_KEY)
    }

    if (isButtonPressed(gamepad, BUTTON_DPAD_UP) || isButtonPressed(gamepad, BUTTON_RIGHT_TRIGGER)) {
      nextKeys.add(ACCELERATE_KEY)
    }

    if (isButtonPressed(gamepad, BUTTON_DPAD_DOWN) || isButtonPressed(gamepad, BUTTON_LEFT_TRIGGER)) {
      nextKeys.add(BRAKE_KEY)
    }

    if (isButtonPressed(gamepad, BUTTON_DPAD_LEFT)) {
      nextKeys.add(LEAN_BACK_KEY)
    }

    if (isButtonPressed(gamepad, BUTTON_DPAD_RIGHT)) {
      nextKeys.add(LEAN_FORWARD_KEY)
    }

    const axisX = readAxis(gamepad, AXIS_X)
    if (axisX <= -AXIS_DEADZONE) {
      nextKeys.add(LEAN_BACK_KEY)
    } else if (axisX >= AXIS_DEADZONE) {
      nextKeys.add(LEAN_FORWARD_KEY)
    }

    const axisY = readAxis(gamepad, AXIS_Y)
    if (axisY <= -AXIS_DEADZONE) {
      nextKeys.add(ACCELERATE_KEY)
    } else if (axisY >= AXIS_DEADZONE) {
      nextKeys.add(BRAKE_KEY)
    }

    for (const keyCode of nextKeys) {
      if (this.pressedKeys.has(keyCode)) {
        continue
      }
      this.pressedKeys.add(keyCode)
      this.handlers.keyPressed(keyCode)
      changed = true
    }

    for (const keyCode of Array.from(this.pressedKeys)) {
      if (nextKeys.has(keyCode)) {
        continue
      }
      this.pressedKeys.delete(keyCode)
      this.handlers.keyReleased(keyCode)
      changed = true
    }

    const backDown = isButtonPressed(gamepad, BUTTON_B) || isButtonPressed(gamepad, BUTTON_START)
    if (backDown && !this.backPressed) {
      this.handlers.back()
      changed = true
    }
    this.backPressed = backDown

    return changed
  }

  private releaseAll(): boolean {
    let changed = false

    if (this.connected) {
      this.connected = false
      changed = true
    }

    for (const keyCode of this.pressedKeys) {
      this.handlers.keyReleased(keyCode)
      changed = true
    }
    this.pressedKeys.clear()

    if (this.backPressed) {
      this.backPressed = false
      changed = true
    }

    return changed
  }
}
