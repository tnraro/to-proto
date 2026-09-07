import { formatAbsoluteTime } from '../../lib/dates'

interface Props {
  iso: string
  className?: string
}

const DEFAULT_CLASS = 'text-xs text-gray-500'

export function Time({ iso, className = DEFAULT_CLASS }: Props) {
  return <span className={className}>{formatAbsoluteTime(iso)}</span>
}
