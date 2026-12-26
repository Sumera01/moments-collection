import { hasFailed } from '../../lib/photos'
import type { PhotoRow } from '../../lib/types'

export type Filter = 'all' | 'published' | 'draft' | 'failed'

export const matches = (row: PhotoRow, filter: Filter) =>
  filter === 'all' || (filter === 'failed' ? hasFailed(row) : row.status === filter)

const TILES: [Filter, string][] = [['all', 'Total'], ['published', 'Published'], ['draft', 'Drafts'], ['failed', 'Failed']]

/** Counts that double as filters. */
export default function AdminDashboard({ rows, filter, onFilter }: { rows: PhotoRow[]; filter: Filter; onFilter: (f: Filter) => void }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {TILES.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={filter === key}
          onClick={() => onFilter(key)}
          className={`rounded-xl border p-2 text-left ${filter === key ? 'border-paper' : 'border-white/15'}`}
        >
          <span data-count={key} className="block text-xl font-bold tabular-nums">{rows.filter((r) => matches(r, key)).length}</span>
          <span className="text-xs text-ash">{label}</span>
        </button>
      ))}
    </div>
  )
}
