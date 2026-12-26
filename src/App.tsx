import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import Fuse from "fuse.js"
import { MoonIcon, SearchIcon, SunIcon, XIcon } from "lucide-react"

import { SymbolCard } from "@/components/symbol-card"
import { SymbolInspector } from "@/components/symbol-inspector"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { SymbolEntry } from "@/types/symbol"

const INITIAL_BATCH_SIZE = 120
const LOAD_MORE_STEP = 120

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  const textarea = document.createElement("textarea")
  textarea.value = text
  textarea.style.position = "fixed"
  textarea.style.opacity = "0"
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand("copy")
  textarea.remove()
}

export function App() {
  const { theme, setTheme } = useTheme()
  const [symbols, setSymbols] = useState<SymbolEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState("")
  const deferredQuery = useDeferredValue(query)

  const [previewSize, setPreviewSize] = useState(48)
  const [previewWeight, setPreviewWeight] = useState(400)
  const [previewColor, setPreviewColor] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE)
  const [selectedSymbol, setSelectedSymbol] = useState<SymbolEntry | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const searchInputRef = useRef<HTMLInputElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const copiedTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    fetch("./symbols.json", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`加载失败 (${res.status})`)
        }
        return res.json() as Promise<SymbolEntry[]>
      })
      .then((data) => {
        setSymbols(
          data.filter(
            (item) =>
              item.unicode_hex !== "U+0020" && item.unicode_hex !== "U+00A0"
          )
        )
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return
        setError(err instanceof Error ? err.message : "加载图标数据失败")
        setLoading(false)
      })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        document.activeElement !== searchInputRef.current
      ) {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

  // Multi-token AND search using Fuse.js substring matching (matches name, aliases, unicode_hex).
  const fuse = useMemo(
    () =>
      new Fuse(symbols, {
        keys: ["name", "aliases", "unicode_hex"],
        threshold: 0,
        ignoreLocation: true,
        includeScore: false,
        minMatchCharLength: 1,
      }),
    [symbols]
  )

  const filteredSymbols = useMemo(() => {
    const term = deferredQuery.trim()
    if (!term) return symbols

    const tokens = term.split(/\s+/).filter(Boolean)
    if (tokens.length === 1) {
      return fuse.search(tokens[0]).map((result) => result.item)
    }

    const matchedSets = tokens.map(
      (token) =>
        new Set(fuse.search(token).map((result) => result.item.unicode_hex))
    )
    const intersection = matchedSets.reduce(
      (acc, set) => new Set([...acc].filter((hex) => set.has(hex)))
    )

    return symbols.filter((item) => intersection.has(item.unicode_hex))
  }, [symbols, fuse, deferredQuery])

  const hasMore = visibleCount < filteredSymbols.length

  useEffect(() => {
    if (!hasMore || loading) return
    const node = sentinelRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(prev + LOAD_MORE_STEP, filteredSymbols.length)
          )
        }
      },
      { rootMargin: "400px" }
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loading, filteredSymbols.length])

  const visibleSymbols = useMemo(
    () => filteredSymbols.slice(0, visibleCount),
    [filteredSymbols, visibleCount]
  )

  const handleSelect = useCallback((symbol: SymbolEntry) => {
    setSelectedSymbol(symbol)
    setCopiedKey(null)
  }, [])

  const handleCopy = useCallback(async (text: string, key: string) => {
    try {
      await copyText(text)
      setCopiedKey(key)
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopiedKey(null)
      }, 1400)
    } catch {
      // Clipboard API unavailable or denied.
    }
  }, [])

  const handleToggleTheme = () => {
    const isDark =
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches)
    setTheme(isDark ? "light" : "dark")
  }

  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col">
      <header className="bg-background/95 border-border sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-16 max-w-400 items-center gap-4 px-4 sm:px-6">
          <div className="flex shrink-0 flex-col justify-center">
            <h1 className="text-base leading-tight font-semibold tracking-tight whitespace-nowrap sm:text-lg">
              HM Symbol
            </h1>
            {!loading && !error && (
              <span className="text-muted-foreground font-mono text-[11px] leading-tight">
                {symbols.length} 个图标
              </span>
            )}
          </div>

          <div className="relative mx-auto w-full max-w-3xl flex-1">
            <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2" />
            <Input
              ref={searchInputRef}
              type="text"
              inputMode="search"
              role="searchbox"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setVisibleCount(INITIAL_BATCH_SIZE)
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  if (query) {
                    setQuery("")
                    setVisibleCount(INITIAL_BATCH_SIZE)
                  } else {
                    searchInputRef.current?.blur()
                  }
                }
              }}
              aria-label="搜索图标"
              className="bg-muted/60 hover:bg-muted focus-visible:bg-background h-11 rounded-full border-transparent pr-10 pl-11 text-sm shadow-none transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("")
                  setVisibleCount(INITIAL_BATCH_SIZE)
                  searchInputRef.current?.focus()
                }}
                aria-label="清空搜索"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3.5 -translate-y-1/2"
              >
                <XIcon className="size-4" />
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="rounded-full"
                    onClick={handleToggleTheme}
                    aria-label="切换深色模式"
                  />
                }
              >
                <SunIcon className="size-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
                <MoonIcon className="absolute size-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
              </TooltipTrigger>
              <TooltipContent>切换主题</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-400 flex-1 px-4 py-6 sm:px-8">
        <div className="mb-4 flex items-center justify-end">
          <span className="text-muted-foreground hidden text-xs sm:inline">
            按{" "}
            <kbd className="border-border rounded border px-1.5 py-0.5 font-mono text-[11px]">
              /
            </kbd>{" "}
            搜索 · 点击图标查看详情与复制
          </span>
        </div>

        {loading && (
          <div className="text-muted-foreground py-28 text-center text-sm">
            正在加载图标索引…
          </div>
        )}

        {error && (
          <div className="border-destructive/40 bg-destructive/5 text-destructive mx-auto max-w-md rounded-2xl border p-6 text-center text-sm">
            {error}
          </div>
        )}

        {!loading && !error && filteredSymbols.length === 0 && (
          <div className="text-muted-foreground flex flex-col items-center gap-3 py-28 text-center text-sm">
            <p>未找到与 “{query}” 匹配的图标</p>
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => {
                setQuery("")
                setVisibleCount(INITIAL_BATCH_SIZE)
              }}
            >
              清除搜索条件
            </Button>
          </div>
        )}

        {!loading && !error && filteredSymbols.length > 0 && (
          <>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-8">
              {visibleSymbols.map((symbol) => (
                <SymbolCard
                  key={symbol.unicode_hex}
                  symbol={symbol}
                  selected={selectedSymbol?.unicode_hex === symbol.unicode_hex}
                  onSelect={handleSelect}
                />
              ))}
            </div>

            {hasMore && (
              <div
                ref={sentinelRef}
                className="flex flex-col items-center gap-2.5 py-10"
              >
                <span className="text-muted-foreground text-xs">
                  已显示 {visibleSymbols.length} / {filteredSymbols.length}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full px-6"
                  onClick={() =>
                    setVisibleCount((prev) =>
                      Math.min(prev + LOAD_MORE_STEP, filteredSymbols.length)
                    )
                  }
                >
                  加载更多
                </Button>
              </div>
            )}
          </>
        )}
      </main>

      <Sheet
        open={selectedSymbol !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedSymbol(null)
        }}
      >
        <SheetContent side="right" className="w-full p-0 sm:max-w-sm">
          {selectedSymbol && (
            <SymbolInspector
              symbol={selectedSymbol}
              previewSize={previewSize}
              previewWeight={previewWeight}
              previewColor={previewColor}
              copiedKey={copiedKey}
              onPreviewSizeChange={setPreviewSize}
              onPreviewWeightChange={setPreviewWeight}
              onPreviewColorChange={setPreviewColor}
              onCopy={handleCopy}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

export default App
