import type { IGameMenuElement } from './IGameMenuElement.ts'
import { Micro } from './Micro.ts'
import { Font } from './lcdui/Font.ts'
import { Graphics } from './lcdui/Graphics.ts'

export class TextRender implements IGameMenuElement {
  multilineGroup: { text: string } | null = null
  private text: string
  private static defaultFont: Font
  private font: Font | null = null
  private dx = 0
  private static fieldMaxWidth = 100
  private static fieldMaxHeightUnused = 100
  private isDrawSprite = false
  private spriteNo = 0
  private readonly micro: Micro

  constructor(text: string, var2: Micro) {
    this.text = text
    this.micro = var2
  }

  static getBaselinePosition(): number {
    return TextRender.defaultFont.getBaselinePosition()
  }

  setFont(font: Font): void {
    this.font = font
  }

  static setDefaultFont(font: Font): void {
    TextRender.defaultFont = font
  }

  static setMaxArea(w: number, h: number): void {
    TextRender.fieldMaxWidth = w
    TextRender.fieldMaxHeightUnused = h
    void TextRender.fieldMaxHeightUnused
  }

  setText(text: string): void {
    this.text = text
  }

  isNotTextRender(): boolean {
    return false
  }

  menuElemMethod(_var1: number): void {}

  render(graphics: Graphics, y: number, x: number): void {
    const preservedFont = graphics.getFont()
    graphics.setFont(TextRender.defaultFont)
    if (this.font !== null) {
      graphics.setFont(this.font)
    }

    graphics.drawString(this.text, x + this.dx, y, Graphics.LEFT | Graphics.TOP)
    if (this.isDrawSprite && this.micro.gameCanvas !== null) {
      this.micro.gameCanvas.drawSprite(graphics, this.spriteNo, x, y)
    }

    graphics.setFont(preservedFont)
  }

  static makeMultilineTextRenders(text: string, micro: Micro, group = { text }): TextRender[] {
    const maxWidth = Math.max(1, TextRender.fieldMaxWidth - 25)
    const lines: string[] = []
    let line = ''
    for (const word of text.trim().split(/\s+/)) {
      const candidate = line ? `${line}${word}` : word
      if (line && TextRender.defaultFont.stringWidth(candidate) > maxWidth) {
        lines.push(line)
        line = ''
      }
      // Split oversized words as well, guaranteeing progress on narrow screens.
      for (const char of word) {
        if (line && TextRender.defaultFont.stringWidth(line + char) > maxWidth) {
          lines.push(line)
          line = ''
        }
        line += char
      }
      line += ' '
    }
    if (line.trim() || lines.length === 0) lines.push(line.trimEnd())
    return lines.map((text) => {
      const render = new TextRender(text.trimEnd(), micro)
      render.multilineGroup = group
      return render
    })
  }

  setDx(var1: number): void {
    this.dx = var1
  }

  setDrawSprite(isDrawSprite: boolean, spriteNo: number): void {
    this.isDrawSprite = isDrawSprite
    this.spriteNo = spriteNo
  }
}
