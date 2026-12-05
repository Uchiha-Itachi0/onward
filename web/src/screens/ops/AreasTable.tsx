import type { OpsSummary } from '@onward/shared'
import { colorOfArea, type Series } from './series'
import { formatCount } from './format'

interface AreasTableProps {
  areas: OpsSummary['areas'] | null
  series: readonly Series[]
}

export function AreasTable({ areas, series }: AreasTableProps) {
  if (areas === null) return <p className="ops-empty">Loading areas…</p>
  if (areas.length === 0) return <p className="ops-empty">No drop-off areas yet. Rows appear as riders book shared autos from this station.</p>
  return (
    <table className="zones">
      <thead>
        <tr>
          <th>Area</th>
          <th>Riders</th>
          <th>Per auto</th>
          <th>Share</th>
        </tr>
      </thead>
      <tbody>
        {areas.map((row) => {
          const color = colorOfArea(series, row.label)
          return (
            <tr key={row.label}>
              <td>
                <i className="zones__dot" style={{ background: color }} />
                <span className="zones__name">{row.label}</span>
              </td>
              <td className="mono">{formatCount(row.riders)}</td>
              <td className="mono">{row.avgPool.toFixed(1)}</td>
              <td>
                <span className="share">
                  <span className="share__bar" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, Math.max(0, row.share))}%`, background: color }} />
                  </span>
                  <span className="mono">{row.share}%</span>
                </span>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
