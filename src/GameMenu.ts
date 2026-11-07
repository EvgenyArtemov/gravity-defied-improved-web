import type { IGameMenuElement } from './IGameMenuElement.ts'
import { TextRender } from './TextRender.ts'
import type { Micro } from './Micro.ts'
import { Font } from './lcdui/Font.ts'
import { FontStorage } from './lcdui/FontStorage.ts'
import { Graphics } from './lcdui/Graphics.ts'
import { GameCanvas } from './GameCanvas.ts'

export class GameMenu {
  private static readonly instances = new WeakMap<Micro, Set<GameMenu>>()

  static resizeAll(micro: Micro): void {
    for (const menu of GameMenu.instances.get(micro) ?? []) menu.resize()
  }

  private parentMenu: GameMenu | null
  private title: string
  private selectedIndex: number
  private readonly vector: IGameMenuElement[] = []
  private readonly micro: Micro
  private readonly font: Font
  private font2: Font
  private readonly font3: Font
  private topPadding: number
  private rowSpacing = 0
  private contentX: number
  private firstVisibleIndex = 0
  private lastVisibleIndex = 0
  private visibleItemCount: number
  private canvasWidth: number
  private canvasHeight: number
  private cursorAnimationFrame: number
  private readonly isNameEntryMenu: boolean
  private nameCursorPos = 0
  private readonly strArr: Uint8Array | null

  xPos: number

  constructor(var1: string, micro: Micro, var3: GameMenu | null, inputString?: Uint8Array | null) {
    this.title = var1
    this.selectedIndex = -1
    this.micro = micro
    let menus = GameMenu.instances.get(micro)
    if (!menus) {
      menus = new Set()
      GameMenu.instances.set(micro, menus)
    }
    menus.add(this)
    this.parentMenu = var3
    this.canvasWidth = micro.gameCanvas?.getWidth() ?? 0
    this.canvasHeight = micro.gameCanvas?.getHeight() ?? 0

    this.font = FontStorage.getFont(Font.STYLE_BOLD, Font.SIZE_LARGE)
    this.font3 = FontStorage.getFont(Font.STYLE_PLAIN, Font.SIZE_SMALL)
    if (this.canvasWidth >= 128) {
      this.font2 = FontStorage.getFont(Font.STYLE_BOLD, Font.SIZE_MEDIUM)
    } else {
      this.font2 = this.font3
    }

    TextRender.setDefaultFont(this.font3)
    TextRender.setMaxArea(this.canvasWidth, this.canvasHeight)
    this.topPadding = 1
    this.xPos = this.canvasWidth <= 100 ? 6 : 9


    this.contentX = this.xPos + 7
    this.rowSpacing = 2
    this.cursorAnimationFrame = 0
    if (this.title !== '' && this.canvasHeight > 100) {
      this.visibleItemCount = Math.trunc((this.canvasHeight - (this.topPadding << 1) - 10 - this.font.getBaselinePosition()) / (this.font2.getBaselinePosition() + this.rowSpacing))
    } else {
      this.visibleItemCount = Math.trunc((this.canvasHeight - (this.topPadding << 1) - 10) / (this.font2.getBaselinePosition() + this.rowSpacing))
    }

    if (inputString !== undefined && inputString !== null) {
      this.isNameEntryMenu = true
      this.nameCursorPos = 0
      this.xPos = 8
      this.strArr = inputString
    } else {
      this.isNameEntryMenu = false
      this.strArr = null
    }

    if (this.visibleItemCount > 13) {
      this.visibleItemCount = 13
    }
  }

  private resize(): void {
    const width = this.micro.gameCanvas?.getWidth() ?? this.canvasWidth
    const height = this.micro.gameCanvas?.getHeight() ?? this.canvasHeight
    if (width === this.canvasWidth && height === this.canvasHeight) return
    const selected = this.vector[this.selectedIndex]
    const selectedGroup = selected instanceof TextRender ? selected.multilineGroup : null
    const selectedGroupRows = selectedGroup ? this.vector.filter((item) => item instanceof TextRender && item.multilineGroup === selectedGroup) : []
    const groupOffset = selectedGroupRows.indexOf(selected)
    this.canvasWidth = width
    this.canvasHeight = height
    this.font2 = width >= 128 ? FontStorage.getFont(Font.STYLE_BOLD, Font.SIZE_MEDIUM) : this.font3
    this.xPos = this.isNameEntryMenu ? 8 : width <= 100 ? 6 : 9
    this.contentX = this.xPos + 7
    TextRender.setMaxArea(width, height)
    const items: IGameMenuElement[] = []
    let previousGroup: TextRender['multilineGroup'] = null
    for (const item of this.vector) {
      const group = item instanceof TextRender ? item.multilineGroup : null
      if (group) {
        if (group !== previousGroup) items.push(...TextRender.makeMultilineTextRenders(group.text, this.micro, group))
      } else {
        items.push(item)
      }
      previousGroup = group
    }
    this.vector.splice(0, this.vector.length, ...items)
    const newGroupRows = selectedGroup ? items.filter((item) => item instanceof TextRender && item.multilineGroup === selectedGroup) : []
    const anchor = selectedGroup ? newGroupRows[Math.min(Math.max(0, groupOffset), newGroupRows.length - 1)] : selected
    const index = Math.max(0, items.indexOf(anchor))
    this.updateVisibleItemCount()
    if (items.length) this.scrollToSelection(index)
  }

  private rowHeight(item: IGameMenuElement): number {
    return (item.isNotTextRender() ? this.font2.getBaselinePosition() : Math.max(TextRender.getBaselinePosition(), GameCanvas.spriteSizeY[5])) + this.rowSpacing
  }

  private updateVisibleItemCount(start = 0): void {
    const titleHeight = this.title && this.canvasHeight > 100 ? this.font.getBaselinePosition() + 2 : this.topPadding
    const available = Math.max(1, this.canvasHeight - titleHeight - (this.canvasHeight < 100 ? 1 : 4) - 10)
    let used = 0
    let count = 0
    // Use the tallest row so mixed menus never overflow when scrolled.
    const rowHeight = Math.max(1, ...this.vector.map((item) => this.rowHeight(item)))
    while (count < 13 && start + count < this.vector.length && used + rowHeight <= available) {
      used += rowHeight
      count++
    }
    this.visibleItemCount = Math.max(1, count)
  }

  setRowSpacing(var1: number): void {
    this.rowSpacing = var1
  }

  setTitle(var1: string): void {
    this.title = var1
  }

  selectFirstMenuItem(): void {
    if (this.isNameEntryMenu) {
      this.nameCursorPos = 0
    } else if (this.vector.length !== 0) {
      this.selectedIndex = 0

      for (let var1 = 0; var1 < this.vector.length && var1 < this.visibleItemCount; ++var1) {
        if (this.vector[var1].isNotTextRender()) {
          this.selectedIndex = var1
          break
        }
      }

      this.firstVisibleIndex = 0
      this.lastVisibleIndex = this.vector.length - 1
      if (this.lastVisibleIndex > this.visibleItemCount - 1) {
        this.lastVisibleIndex = this.visibleItemCount - 1
      }
    }
  }

  selectLastMenuItem(): void {
    this.selectedIndex = this.vector.length - 1

    for (let var1 = this.vector.length - 1; var1 > 0; --var1) {
      if (this.vector[var1].isNotTextRender()) {
        this.selectedIndex = var1
        break
      }
    }

    this.firstVisibleIndex = this.vector.length - this.visibleItemCount
    if (this.firstVisibleIndex < 0) {
      this.firstVisibleIndex = 0
    }

    this.lastVisibleIndex = this.vector.length - 1
    if (this.lastVisibleIndex > this.selectedIndex + this.visibleItemCount) {
      this.lastVisibleIndex = this.selectedIndex + this.visibleItemCount
    }
  }

  addMenuElement(item: IGameMenuElement): void {
    this.vector.push(item)
    this.updateVisibleItemCount()
    this.selectFirstMenuItem()
  }

  processGameActionDown(): void {
    if (this.isNameEntryMenu && this.strArr !== null) {
      if (this.strArr[this.nameCursorPos] === 32) {
        this.strArr[this.nameCursorPos] = 90
        return
      }

      --this.strArr[this.nameCursorPos]
      if (this.strArr[this.nameCursorPos] < 65) {
        this.strArr[this.nameCursorPos] = 32
      }
      return
    }

    if (this.vector.length === 0) {
      return
    }

    if (!this.vector[this.selectedIndex].isNotTextRender()) {
      if (this.lastVisibleIndex >= this.vector.length - 1) {
        this.selectFirstMenuItem()
        return
      }
      ++this.lastVisibleIndex
      this.selectedIndex = this.lastVisibleIndex
      ++this.firstVisibleIndex
      return
    }

    ++this.selectedIndex
    if (this.selectedIndex > this.vector.length - 1) {
      this.selectFirstMenuItem()
      return
    }

    let var3 = false
    let var2 = this.selectedIndex
    for (var2 = this.selectedIndex; var2 <= this.lastVisibleIndex + 1 && var2 < this.vector.length; ++var2) {
      if (this.vector[var2].isNotTextRender()) {
        var3 = true
        break
      }
    }

    if (var3) {
      this.selectedIndex = var2
    } else if (this.lastVisibleIndex < this.vector.length - 1) {
      ++this.lastVisibleIndex
      ++this.firstVisibleIndex
    } else {
      --this.selectedIndex
    }

    if (this.selectedIndex > this.lastVisibleIndex) {
      ++this.firstVisibleIndex
      ++this.lastVisibleIndex
      if (this.lastVisibleIndex > this.vector.length - 1) {
        this.lastVisibleIndex = this.vector.length - 1
      }
      this.selectedIndex = this.lastVisibleIndex
    }
  }

  processGameActionUp(): void {
    if (this.isNameEntryMenu && this.strArr !== null) {
      if (this.strArr[this.nameCursorPos] === 32) {
        this.strArr[this.nameCursorPos] = 65
        return
      }

      ++this.strArr[this.nameCursorPos]
      if (this.strArr[this.nameCursorPos] > 90) {
        this.strArr[this.nameCursorPos] = 32
      }
      return
    }

    if (this.vector.length === 0) {
      return
    }

    --this.selectedIndex
    if (this.selectedIndex < 0) {
      this.selectLastMenuItem()
      return
    }

    let var3 = false
    let var2 = this.selectedIndex
    for (var2 = this.selectedIndex; var2 >= this.firstVisibleIndex; --var2) {
      if (this.vector[var2].isNotTextRender()) {
        var3 = true
        break
      }
    }

    if (!var3) {
      if (this.firstVisibleIndex > 0) {
        --this.firstVisibleIndex
        if (this.vector.length > this.visibleItemCount - 1) {
          --this.lastVisibleIndex
          return
        }
      } else {
        this.selectLastMenuItem()
      }
      return
    }

    this.selectedIndex = var2
    if (this.selectedIndex < this.firstVisibleIndex) {
      --this.firstVisibleIndex
      if (this.firstVisibleIndex < 0) {
        this.selectedIndex = 0
        this.firstVisibleIndex = 0
      }

      if (this.vector.length > this.visibleItemCount - 1) {
        --this.lastVisibleIndex
      }
    }
  }

  processGameActionUpd(var1: number): void {
    if (this.isNameEntryMenu) {
      switch (var1) {
        case 1:
          if (this.nameCursorPos === 2) {
            ;(this.micro.menuManager as { openMenu(menu: GameMenu | null, preserveSelection: boolean): void } | null)?.openMenu(this.parentMenu, false)
            return
          }
          ++this.nameCursorPos
          return
        case 2:
          ++this.nameCursorPos
          if (this.nameCursorPos > 2) {
            this.nameCursorPos = 2
          }
          return
        case 3:
          --this.nameCursorPos
          if (this.nameCursorPos < 0) {
            this.nameCursorPos = 0
          }
          return
        default:
          return
      }
    }

    if (this.selectedIndex !== -1) {
      for (let var2 = this.selectedIndex; var2 < this.vector.length; ++var2) {
        const var3 = this.vector[var2]
        if (var3 !== null && var3.isNotTextRender()) {
          var3.menuElemMethod(var1)
          return
        }
      }
    }
  }

  render(graphics: Graphics): void {
    if (this.isNameEntryMenu && this.strArr !== null) {
      graphics.setColor(0, 0, 20)
      graphics.setFont(this.font)
      const var7 = 1
      graphics.drawString('Enter Name', this.xPos, var7, Graphics.LEFT | Graphics.TOP)
      const var2 = var7 + this.font.getHeight() + (this.rowSpacing << 2)
      graphics.setFont(this.font2)

      for (let i = 0; i < 3; ++i) {
        graphics.drawChar(String.fromCharCode(this.strArr[i]), this.xPos + i * this.font2.charWidth('W') + 1, var2, Graphics.HCENTER | Graphics.TOP)
        if (i === this.nameCursorPos) {
          graphics.drawChar('^', this.xPos + i * this.font2.charWidth('W') + 1, var2 + this.font2.getHeight(), Graphics.HCENTER | Graphics.TOP)
        }
      }
      return
    }

    graphics.setColor(0, 0, 0)
    let var2 = this.topPadding
    if (this.title !== '' && this.canvasHeight > 100) {
      graphics.setFont(this.font)
      graphics.drawString(this.title, this.xPos, var2, Graphics.LEFT | Graphics.TOP)
      var2 += this.font.getBaselinePosition() + 2
    }

    if (this.firstVisibleIndex > 0 && this.micro.gameCanvas !== null) {
      this.micro.gameCanvas.drawSprite(graphics, 2, this.xPos - 3, var2)
    }

    if (this.canvasHeight < 100) {
      ++var2
    } else {
      var2 += 4
    }

    graphics.setFont(this.font2)

    for (let i = this.firstVisibleIndex; i < this.lastVisibleIndex + 1; ++i) {
      const var4 = this.vector[i]
      graphics.setColor(0, 0, 0)
      var4.render(graphics, var2, this.contentX)
      if (i === this.selectedIndex && var4.isNotTextRender() && this.micro.gameCanvas !== null) {
        this.micro.gameCanvas.drawMenuCursor(graphics, this.xPos,
          var2 + this.font2.getBaselinePosition() / 2, this.cursorAnimationFrame / 5)
        ++this.cursorAnimationFrame
        if (this.cursorAnimationFrame > 30) {
          this.cursorAnimationFrame = 0
        }
      }

      if (var4.isNotTextRender()) {
        var2 += this.font2.getBaselinePosition() + this.rowSpacing
      } else {
        var2 += (TextRender.getBaselinePosition() < GameCanvas.spriteSizeY[5] ? GameCanvas.spriteSizeY[5] : TextRender.getBaselinePosition()) + this.rowSpacing
      }
    }

    if (this.vector.length > this.lastVisibleIndex && this.lastVisibleIndex !== this.vector.length - 1 && this.micro.gameCanvas !== null) {
      if (GameCanvas.spriteSizeY[3] + var2 > this.canvasHeight) {
        this.micro.gameCanvas.drawSprite(graphics, 3, this.xPos - 3, this.canvasHeight - GameCanvas.spriteSizeY[3])
        return
      }

      this.micro.gameCanvas.drawSprite(graphics, 3, this.xPos - 3, var2 - 2)
    }
  }

  setParentMenu(gameMenu: GameMenu | null): void {
    this.parentMenu = gameMenu
  }

  getParentMenu(): GameMenu | null {
    return this.parentMenu
  }

  getSelectedIndex(): number {
    return this.selectedIndex
  }

  clearVector(): void {
    this.vector.length = 0
    this.firstVisibleIndex = 0
    this.lastVisibleIndex = 0
    this.selectedIndex = -1
  }

  makeString(): string {
    return this.strArr === null ? '' : String.fromCharCode(...this.strArr)
  }

  getStrArr(): Uint8Array | null {
    return this.strArr
  }

  scrollToSelection(var1: number): void {
    this.selectedIndex = var1
    this.firstVisibleIndex = var1 - Math.trunc(this.visibleItemCount / 2)
    if (this.firstVisibleIndex < 0) {
      this.firstVisibleIndex = 0
    }
    this.lastVisibleIndex = this.firstVisibleIndex + this.visibleItemCount - 1
    if (this.lastVisibleIndex > this.vector.length - 1) {
      this.lastVisibleIndex = this.vector.length - 1
      this.firstVisibleIndex = this.lastVisibleIndex - this.visibleItemCount + 1
      if (this.firstVisibleIndex < 0) {
        this.firstVisibleIndex = 0
      }
    }
  }
}
