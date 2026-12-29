import { fmt } from '@/lib/format'

const WIDTH = 350
/** A label needs this much room inside its shape; below it, the caption says it instead. */
const LABEL_ROOM = 130

/**
 * Income pours in at the top; what was spent bends away to the right; what was kept falls
 * straight down (Livello spec, section 4). Geometry is the 350 x 318 drawing from the spec.
 */
export default function Flow({ income, expense }: { income: number; expense: number }) {
  if (income <= 0 && expense <= 0) return <NotEnoughData />

  const deficit = expense > income
  const saved = Math.max(0, income - expense)
  const pct = income > 0 ? Math.round((saved / income) * 100) : 0
  const kept = deficit ? 0 : WIDTH * (saved / income)
  const savedFits = kept >= LABEL_ROOM
  const spentFits = WIDTH - kept >= LABEL_ROOM
  // The bend keeps the proportions drawn in the spec at any width.
  const bend = kept + (WIDTH - kept) * 0.55
  const middle = (kept + WIDTH) / 2
  const curve = `C${bend} 212 ${kept} 150 ${kept} 0`

  return (
    <figure className="m-0" data-testid="flow">
      <svg viewBox="0 0 350 318" className="w-full block overflow-visible" role="img"
        aria-label={`Entrate € ${fmt(income)}, uscite € ${fmt(expense)}, ${deficit ? `deficit € ${fmt(expense - income)}` : `risparmio ${pct}%, € ${fmt(saved)}`}`}>
        <rect width="350" height="38" rx="14" className="fill-income" />
        <text x="16" y="23" className="fill-bg caps" style={{ fontWeight: 600 }}>Entrate</text>
        <text x="334" y="24" textAnchor="end" className="fill-bg font-display" fontSize="14" fontWeight="700">€ {fmt(income)}</text>

        <g transform="translate(0 44)">
          <g className="flow-pour">
            {kept > 0 && (
              <>
                <rect width={kept} height="274" className="fill-elevated" />
                <line x1={kept / 2} y1="0" x2={kept / 2} y2="274" className="stroke-income flow-dash-kept" strokeWidth="2" strokeDasharray="8 10" opacity={savedFits ? 0.45 : 1} />
              </>
            )}
            {kept < WIDTH && (
              <>
                <path d={`M${kept} 0 H350 V212 ${curve} Z`} className="fill-expense" />
                {/* Follows the middle of the outflow, from the top to the right edge. */}
                <path d={`M${middle} 0 C${middle} 90 ${(middle + WIDTH) / 2} 130 350 130`} fill="none" className="stroke-bg flow-dash-spent" strokeWidth="2" strokeDasharray="8 10" opacity="0.5" />
              </>
            )}
          </g>
          {spentFits && kept < WIDTH && (
            <g className="fill-bg" textAnchor="end">
              <text x="336" y="158" className="caps" style={{ fontWeight: 600 }}>Uscite</text>
              <text x="338" y="180" className="font-display" fontSize="15" fontWeight="600">€ {fmt(expense)}</text>
            </g>
          )}
          {savedFits && (
            <g className="fill-fg">
              <text x="14" y="206" className="font-display" fontSize="40" fontWeight="700" letterSpacing="-1.5">{pct}<tspan fontSize="20" fontWeight="300" dx="3">%</tspan></text>
              <text x="14" y="230" className="fill-muted" style={{ fontSize: 11, letterSpacing: '0.18em' }}>RISPARMIO</text>
              <text x="14" y="252" className="font-display" fontSize="13" fontWeight="600">€ {fmt(saved)}</text>
            </g>
          )}
          {deficit && (
            <g>
              <rect x="1" y="196" width="168" height="77" rx="14" fill="none" className="stroke-muted" strokeWidth="1.5" strokeDasharray="6 6" />
              <text x="16" y="226" className="fill-muted caps">Deficit</text>
              <text x="16" y="250" className="font-display fill-fg" fontSize="14" fontWeight="600">€ {fmt(expense - income)}</text>
            </g>
          )}
        </g>
      </svg>
      {!deficit && !savedFits && <figcaption className="mt-2 text-[13px] text-muted">Risparmio {pct}% · <span className="amount text-fg">€ {fmt(saved)}</span></figcaption>}
      {!spentFits && <figcaption className="mt-2 text-[13px] text-muted text-right">Uscite <span className="amount text-expense">−{fmt(expense)}</span></figcaption>}
    </figure>
  )
}

export function NotEnoughData() {
  return (
    <div className="min-h-[160px] rounded-[26px] border-[1.5px] border-dashed border-outline flex items-center justify-center">
      <p className="text-[15px] text-muted">Dati insufficienti</p>
    </div>
  )
}
