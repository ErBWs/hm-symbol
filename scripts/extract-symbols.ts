import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { compress } from "wawoff2"

const ROOT_DIR = resolve(import.meta.dirname, "..")
export const DEFAULT_FONT_PATH = resolve(ROOT_DIR, "public/HMSymbolVF.ttf")
export const DEFAULT_WOFF2_PATH = resolve(ROOT_DIR, "public/HMSymbolVF.woff2")
export const DEFAULT_OUTPUT_PATH = resolve(ROOT_DIR, "public/symbols.json")
export const DEFAULT_OVERRIDES_PATH = resolve(ROOT_DIR, "src/overrides.json")

export const UPSTREAM_OWNER = "openharmony"
export const UPSTREAM_REPO = "global_system_resources"
export const UPSTREAM_REF = "master"
export const UPSTREAM_SYMBOL_JSON_URL = `https://raw.atomgit.com/${UPSTREAM_OWNER}/${UPSTREAM_REPO}/raw/${UPSTREAM_REF}/systemres/main/resources/base/element/symbol.json`

export const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent": "hm-symbol-sync/1.0",
}

export interface SymbolRecord {
  name: string
  value: string
  character: string
  aliases: string[]
}

export interface UpstreamSymbolItem {
  name?: string
  value?: string
}

export interface UpstreamSymbolPayload {
  symbol?: UpstreamSymbolItem[]
}

interface AliasOverride {
  name: string
  aliases?: string[]
}

export interface ExtractSymbolsOptions {
  symbolJsonUrl?: string
  upstream?: UpstreamSymbolPayload
  outputPath?: string
  overridesPath?: string
  dryRun?: boolean
}

export function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex")
}

export async function fetchUpstreamSymbolJson(
  url = UPSTREAM_SYMBOL_JSON_URL
): Promise<UpstreamSymbolPayload> {
  const res = await fetch(url, { headers: REQUEST_HEADERS })
  if (!res.ok) {
    throw new Error(
      `Failed to fetch upstream symbol.json (${res.status} ${res.statusText}): ${url}`
    )
  }

  const data = (await res.json()) as UpstreamSymbolPayload
  if (!Array.isArray(data?.symbol)) {
    throw new Error(
      `Unexpected format in upstream symbol.json: missing "symbol" array`
    )
  }

  return data
}

function loadAliasesMap(overridesPath: string): Map<string, string[]> {
  const aliasesMap = new Map<string, string[]>()
  if (!existsSync(overridesPath)) {
    return aliasesMap
  }

  const overrides = JSON.parse(
    readFileSync(overridesPath, "utf8")
  ) as AliasOverride[]

  for (const entry of overrides) {
    if (!entry?.name || !Array.isArray(entry.aliases)) continue
    const cleaned = entry.aliases
      .map((a) => a.trim())
      .filter((a) => a.length > 0)
    if (cleaned.length > 0) {
      aliasesMap.set(entry.name, cleaned)
    }
  }

  return aliasesMap
}

export function buildSymbols(
  upstream: UpstreamSymbolPayload,
  overridesPath = DEFAULT_OVERRIDES_PATH
): { symbols: SymbolRecord[]; mergedLegacyCount: number } {
  const items = upstream.symbol
  if (!Array.isArray(items)) {
    throw new Error('Upstream symbol payload is missing "symbol" array')
  }

  const aliasesMap = loadAliasesMap(overridesPath)
  const namesByCodePoint = new Map<number, string[]>()

  for (const entry of items) {
    const name = entry?.name?.trim()
    const rawValue = entry?.value?.trim()
    if (!name || !rawValue) continue

    const codePoint = Number.parseInt(rawValue, 16)
    if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff) {
      continue
    }

    const existing = namesByCodePoint.get(codePoint)
    if (existing) {
      if (!existing.includes(name)) {
        existing.push(name)
      }
    } else {
      namesByCodePoint.set(codePoint, [name])
    }
  }

  const sortedCodePoints = [...namesByCodePoint.keys()].sort((a, b) => a - b)
  const symbols: SymbolRecord[] = []
  let mergedLegacyCount = 0

  for (const codePoint of sortedCodePoints) {
    const names = namesByCodePoint.get(codePoint)!
    // Upstream symbol.json is append-only for resource ID compatibility,
    // so the last entry sharing a code point is the newest canonical name
    // and earlier entries are legacy compatible names.
    const primaryName = names[names.length - 1]
    const legacyNames = names.slice(0, -1)
    mergedLegacyCount += legacyNames.length

    const aliasSet = new Set<string>()
    for (const legacyName of legacyNames) {
      if (legacyName !== primaryName) {
        aliasSet.add(legacyName)
      }
    }
    for (const candidateName of [primaryName, ...legacyNames]) {
      for (const alias of aliasesMap.get(candidateName) ?? []) {
        if (alias !== primaryName) {
          aliasSet.add(alias)
        }
      }
    }

    const hex = codePoint.toString(16).toUpperCase().padStart(4, "0")
    symbols.push({
      name: primaryName,
      value: `0x${hex}`,
      character: String.fromCodePoint(codePoint),
      aliases: [...aliasSet],
    })
  }

  return { symbols, mergedLegacyCount }
}

export async function extractSymbols({
  symbolJsonUrl = UPSTREAM_SYMBOL_JSON_URL,
  upstream,
  outputPath = DEFAULT_OUTPUT_PATH,
  overridesPath = DEFAULT_OVERRIDES_PATH,
  dryRun = false,
}: ExtractSymbolsOptions = {}): Promise<{
  count: number
  changed: boolean
  mergedLegacyCount: number
}> {
  const payload = upstream ?? (await fetchUpstreamSymbolJson(symbolJsonUrl))
  const { symbols, mergedLegacyCount } = buildSymbols(payload, overridesPath)
  const serialized = `${JSON.stringify(symbols, null, 2)}\n`
  const previous = existsSync(outputPath)
    ? readFileSync(outputPath, "utf8")
    : null
  const changed = previous !== serialized

  if (!dryRun && (changed || previous === null)) {
    writeFileSync(outputPath, serialized, "utf8")
  }

  const withAliasesCount = symbols.filter((s) => s.aliases.length > 0).length
  console.log(
    `Generated ${symbols.length} symbols (${withAliasesCount} with aliases, ${mergedLegacyCount} legacy names merged) -> ${outputPath}${dryRun ? " (dry-run)" : ""}`
  )

  return { count: symbols.length, changed, mergedLegacyCount }
}

export async function buildWoff2(
  fontPath = DEFAULT_FONT_PATH,
  woff2Path = DEFAULT_WOFF2_PATH
): Promise<{ size: number }> {
  const ttfBuffer = readFileSync(fontPath)
  const woff2Bytes = await compress(ttfBuffer)
  writeFileSync(woff2Path, woff2Bytes)
  const ratio = ((woff2Bytes.length / ttfBuffer.length) * 100).toFixed(1)
  console.log(
    `Converted ${fontPath} (${ttfBuffer.length} bytes) -> ${woff2Path} (${woff2Bytes.length} bytes, ${ratio}%)`
  )
  return { size: woff2Bytes.length }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await extractSymbols()
  await buildWoff2()
}
