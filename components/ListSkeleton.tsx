/** Loading rows: plain surface bars, no shimmer, so the first paint already looks like the page. */
export default function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="Caricamento">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-[52px] rounded-[26px] bg-surface border border-outline" />)}
    </div>
  )
}
