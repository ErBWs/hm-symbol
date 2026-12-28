import { useState } from "react"
import { HexColorPicker } from "react-colorful"
import {
  CheckIcon,
  CopyIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type { SymbolEntry } from "@/types/symbol"

interface SymbolInspectorProps {
  symbol: SymbolEntry
  previewSize: number
  previewWeight: number
  previewColor: string | null
  copiedKey: string | null
  onPreviewSizeChange: (size: number) => void
  onPreviewWeightChange: (weight: number) => void
  onPreviewColorChange: (color: string | null) => void
  onCopy: (text: string, key: string) => void
}

const SIZE_OPTIONS = [24, 32, 40, 48, 64, 72]
const WEIGHT_OPTIONS = [200, 300, 400, 500, 600, 700]
const PRESET_COLORS = [
  "#FFFFFF",
  "#A3A3A3",
  "#171717",
  "#FF5014",
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EC4899",
]

function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, "")
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toUpperCase()
  }
  return null
}

function getDefaultHex(): string {
  return document.documentElement.classList.contains("dark")
    ? "#FAFAFA"
    : "#171717"
}

export function SymbolInspector({
  symbol,
  previewSize,
  previewWeight,
  previewColor,
  copiedKey,
  onPreviewSizeChange,
  onPreviewWeightChange,
  onPreviewColorChange,
  onCopy,
}: SymbolInspectorProps) {
  const defaultHex = getDefaultHex()
  const activeHex = previewColor ?? defaultHex
  const [hexDraft, setHexDraft] = useState<string | null>(null)

  const unicodeValue = symbol.value.replace(/^0x/i, "U+")
  const arktsSnippet = `$r('sys.symbol.${symbol.name}')`
  const cangjieSnippet = `@r(sys.symbol.${symbol.name})`
  const snippets = [
    { key: "name", label: "名称", value: symbol.name },
    { key: "arkts", label: "ArkTS", value: arktsSnippet },
    { key: "cangjie", label: "Cangjie", value: cangjieSnippet },
    { key: "unicode", label: "Unicode", value: unicodeValue },
  ]

  const sizeIndex = SIZE_OPTIONS.indexOf(previewSize)
  const canDecrease = sizeIndex > 0
  const canIncrease = sizeIndex >= 0 && sizeIndex < SIZE_OPTIONS.length - 1

  const displayedHex = hexDraft ?? activeHex

  const handleHexChange = (value: string) => {
    setHexDraft(value)
    const normalized = normalizeHex(value)
    if (normalized) {
      onPreviewColorChange(normalized)
    }
  }

  const handleHexBlur = () => {
    const normalized = normalizeHex(hexDraft ?? "")
    if (normalized) {
      onPreviewColorChange(normalized)
    }
    setHexDraft(null)
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <SheetHeader className="pr-12 pb-2">
        <SheetTitle className="truncate text-base font-semibold tracking-tight">
          {symbol.name}
        </SheetTitle>
        <SheetDescription className="font-mono text-xs">
          {unicodeValue}
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-col gap-5 px-4 pb-6">
        <div className="flex items-stretch gap-4">
          <div className="border-border bg-muted/40 relative flex aspect-square w-36 shrink-0 items-center justify-center rounded-2xl border">
            <span
              className="text-foreground leading-none select-none"
              style={{
                fontFamily: "HMSymbolVF",
                fontSize: `${previewSize}px`,
                fontWeight: previewWeight,
                color: previewColor ?? undefined,
              }}
              aria-hidden="true"
            >
              {symbol.character}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground absolute right-1.5 bottom-1.5"
              onClick={() => onCopy(symbol.character, "char")}
              aria-label="复制字符"
              title="复制字符"
            >
              {copiedKey === "char" ? (
                <CheckIcon className="text-primary size-3.5" />
              ) : (
                <CopyIcon className="size-3.5" />
              )}
            </Button>
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-xs">预览大小</span>
              <div className="border-border flex h-9 items-center justify-between rounded-xl border px-1.5">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-6 rounded-lg"
                  disabled={!canDecrease}
                  onClick={() =>
                    canDecrease &&
                    onPreviewSizeChange(SIZE_OPTIONS[sizeIndex - 1])
                  }
                  aria-label="减小图标"
                >
                  <MinusIcon className="size-3.5" />
                </Button>
                <span className="font-mono text-xs font-medium">
                  {previewSize}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-6 rounded-lg"
                  disabled={!canIncrease}
                  onClick={() =>
                    canIncrease &&
                    onPreviewSizeChange(SIZE_OPTIONS[sizeIndex + 1])
                  }
                  aria-label="放大图标"
                >
                  <PlusIcon className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground text-xs">颜色</span>
                {previewColor && (
                  <button
                    type="button"
                    onClick={() => {
                      onPreviewColorChange(null)
                      setHexDraft(null)
                    }}
                    className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-[11px] transition-colors"
                    title="重置为默认颜色"
                  >
                    <RotateCcwIcon className="size-3" />
                    重置
                  </button>
                )}
              </div>
              <div className="border-border focus-within:ring-ring/50 flex h-9 items-center gap-2.5 rounded-xl border px-2.5 focus-within:ring-2">
                <Popover>
                  <PopoverTrigger
                    render={
                      <button
                        type="button"
                        className="border-border/60 size-5 shrink-0 cursor-pointer rounded-full border transition-transform hover:scale-105"
                        style={{ backgroundColor: activeHex }}
                        aria-label="选择图标颜色"
                        title="点击选择颜色"
                      />
                    }
                  />
                  <PopoverContent
                    align="end"
                    sideOffset={8}
                    className="hm-color-picker w-60 gap-3 rounded-2xl p-3"
                  >
                    <HexColorPicker
                      color={activeHex}
                      onChange={(color) => {
                        onPreviewColorChange(color.toUpperCase())
                        setHexDraft(null)
                      }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      {PRESET_COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => {
                            onPreviewColorChange(color)
                            setHexDraft(null)
                          }}
                          className="border-border/70 size-5 cursor-pointer rounded-full border transition-transform hover:scale-110"
                          style={{ backgroundColor: color }}
                          aria-label={`选择颜色 ${color}`}
                          title={color}
                        />
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
                <input
                  type="text"
                  value={displayedHex}
                  onChange={(e) => handleHexChange(e.target.value)}
                  onBlur={handleHexBlur}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur()
                    }
                  }}
                  maxLength={7}
                  spellCheck={false}
                  aria-label="十六进制颜色值"
                  className="text-foreground w-full min-w-0 bg-transparent font-mono text-xs uppercase outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-muted-foreground text-xs">字重</span>
          <div className="grid grid-cols-6 gap-1">
            {WEIGHT_OPTIONS.map((weight) => (
              <Button
                key={weight}
                variant={previewWeight === weight ? "default" : "ghost"}
                size="xs"
                className="font-mono text-[11px]"
                onClick={() => onPreviewWeightChange(weight)}
              >
                {weight}
              </Button>
            ))}
          </div>
        </div>

        {symbol.aliases.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground text-xs">别名</span>
            <div className="flex flex-wrap gap-1.5">
              {symbol.aliases.map((alias) => (
                <Badge key={alias} variant="secondary" className="font-mono">
                  {alias}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <Separator />

        <div className="flex flex-col gap-3">
          {snippets.map((snippet) => {
            const isCopied = copiedKey === snippet.key
            return (
              <div key={snippet.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs">
                    {snippet.label}
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="h-6 gap-1 text-xs"
                    onClick={() => onCopy(snippet.value, snippet.key)}
                  >
                    {isCopied ? (
                      <>
                        <CheckIcon className="text-primary size-3" />
                        已复制
                      </>
                    ) : (
                      <>
                        <CopyIcon className="size-3" />
                        复制
                      </>
                    )}
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => onCopy(snippet.value, snippet.key)}
                  className="border-border bg-muted/40 hover:bg-muted/80 text-foreground w-full rounded-xl border px-3 py-2.5 text-left font-mono text-xs break-all transition-colors"
                >
                  {snippet.value}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
