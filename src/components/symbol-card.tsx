import { memo } from "react"

import { cn } from "@/lib/utils"
import type { SymbolEntry } from "@/types/symbol"

interface SymbolCardProps {
  symbol: SymbolEntry
  selected: boolean
  onSelect: (symbol: SymbolEntry) => void
}

export const SymbolCard = memo(function SymbolCard({
  symbol,
  selected,
  onSelect,
}: SymbolCardProps) {
  const displayName = symbol.name.replaceAll("_", "_\u200B")

  return (
    <button
      type="button"
      onClick={() => onSelect(symbol)}
      aria-pressed={selected}
      className={cn(
        "group focus-visible:ring-ring/50 flex h-full flex-col items-center justify-start gap-2.5 rounded-xl px-2 py-4 text-center transition-colors outline-none focus-visible:ring-2",
        selected
          ? "border-border bg-muted/80 ring-ring/40 border ring-1"
          : "hover:bg-muted/70 border border-transparent"
      )}
    >
      <span className="flex h-14 w-full shrink-0 items-center justify-center">
        <span
          className="hm-symbol-icon text-foreground select-none"
          aria-hidden="true"
        >
          {symbol.character}
        </span>
      </span>

      <span className="text-muted-foreground group-hover:text-foreground line-clamp-2 min-h-[2.75em] w-full text-sm leading-snug wrap-anywhere transition-colors">
        {displayName}
      </span>
    </button>
  )
})
