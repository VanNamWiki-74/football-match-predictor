import type { MatchSummary } from '../../types'
import { Crest } from '../ui'

export default function PreviewThumb({ m, className = 'h-16 w-[104px]' }: { m: MatchSummary; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative flex shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg border border-line bg-[radial-gradient(circle_at_50%_120%,#2a2a2a,#121212_70%)] ${className}`}>
      <Crest team={m.home} size={26} /><span className="text-[10px] font-semibold text-muted">vs</span><Crest team={m.away} size={26} />
    </span>
  )
}
