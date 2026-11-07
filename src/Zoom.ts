// Preserve the saved indexes of the original 1x–4x and Auto choices.
export const ZOOM_NAMES = ['1x', '2x', '3x', '4x', 'Mobile (Auto)', '0.5x', '0.25x', 'Whole track']
export const AUTO_ZOOM_INDEX = 4
export const WHOLE_TRACK_ZOOM_INDEX = 7

export type TrackViewBounds = { minX: number; minY: number; maxX: number; maxY: number }

export function mobileZoom(width: number, height: number): number {
  return Math.max(1, Math.min(16, Math.round(Math.min(width / 176, height / 192))))
}

export function worldZoom(option: number, width: number, height: number, bounds: TrackViewBounds | null): number {
  if (option >= 0 && option < 4) return option + 1
  if (option === 5) return 0.5
  if (option === 6) return 0.25
  if (option === WHOLE_TRACK_ZOOM_INDEX && bounds) {
    return Math.max(0.01, Math.min(
      Math.max(1, width - 32) / Math.max(1, bounds.maxX - bounds.minX),
      Math.max(1, height - 64) / Math.max(1, bounds.maxY - bounds.minY),
    ))
  }
  return mobileZoom(width, height)
}
