import { useCallback, useState } from 'react'
import { findCell, photoAt, type Cell } from '../lib/lens'
import { glideTo, type Rig } from '../lib/rig'

export function usePhotoFocus(rig: Rig, count: number) {
  const [focus, setFocus] = useState<number | null>(null)

  /** Bring a cell into the lens, then lift its photo out. */
  const select = useCallback(
    (cell: Cell) => {
      rig.focusCell = cell
      rig.focus = photoAt(rig.field, cell)
      glideTo(rig, cell)
      setFocus(rig.focus)
    },
    [rig],
  )

  const close = useCallback(() => {
    rig.focus = null
    setFocus(null)
  }, [rig])

  const step = useCallback(
    (dir: 1 | -1) => {
      if (rig.focus !== null) select(findCell(rig.field, (rig.focus + dir + count) % count, rig.view))
    },
    [rig, count, select],
  )

  return { focus, select, close, step }
}
