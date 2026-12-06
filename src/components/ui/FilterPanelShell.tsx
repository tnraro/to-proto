import { useState, type ReactNode } from 'react'

interface FilterPanelShellProps {
  activeCount: number
  resultLabel: string
  onReset: () => void
  action?: ReactNode
  children: ReactNode
}

export function FilterPanelShell({ activeCount, resultLabel, onReset, action, children }: FilterPanelShellProps) {
  const [open, setOpen] = useState(false)

  return (
    <div className="shrink-0 border-b border-gray-200 bg-white">
      <div className="flex min-h-12 items-center gap-1 px-4">
        <button
          type="button"
          data-testid="filter-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-12 flex-1 items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <span className="text-sm font-semibold text-gray-900">필터</span>
            {activeCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">
                {activeCount}
              </span>
            )}
          </span>
          <span className="flex items-center gap-2 text-xs text-gray-400">
            {resultLabel}
            <span className={`text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}>▼</span>
          </span>
        </button>
        {action}
      </div>

      {open && (
        <div className="space-y-4 border-t border-gray-100 px-4 py-4">
          {children}
          <button
            type="button"
            onClick={onReset}
            className="min-h-9 w-full rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-50"
          >
            필터 초기화
          </button>
        </div>
      )}
    </div>
  )
}

interface FilterSectionProps {
  label: string
  groupLabel?: string
  children: ReactNode
}

export function FilterSection({ label, groupLabel, children }: FilterSectionProps) {
  return (
    <div>
      <span className="mb-2 block text-xs font-medium text-gray-500">{label}</span>
      <div
        className="flex flex-wrap gap-2"
        role={groupLabel ? 'group' : undefined}
        aria-label={groupLabel}
      >
        {children}
      </div>
    </div>
  )
}
