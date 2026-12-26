import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import opentype from "opentype.js"
import { compress } from "wawoff2"

const ROOT_DIR = resolve(import.meta.dirname, "..")
export const DEFAULT_FONT_PATH = resolve(ROOT_DIR, "public/HMSymbolVF.ttf")
export const DEFAULT_WOFF2_PATH = resolve(ROOT_DIR, "public/HMSymbolVF.woff2")
export const DEFAULT_OUTPUT_PATH = resolve(ROOT_DIR, "public/symbols.json")
export const DEFAULT_OVERRIDES_PATH = resolve(ROOT_DIR, "src/overrides.json")

export interface SymbolRecord {
  name: string
  unicode_hex: string
  character: string
  aliases: string[]
}

interface AliasOverride {
  name: string
  aliases?: string[]
}

export interface ExtractSymbolsOptions {
  fontPath?: string
  outputPath?: string
  overridesPath?: string
  sha256?: string
}

interface FontCmapTable {
  glyphIndexMap?: Record<string, number>
}

interface ParsedFont {
  tables?: {
    cmap?: FontCmapTable
  }
  glyphs: {
    get: (index: number) => { name?: string } | undefined
  }
}

export function sha256Hex(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex")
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

export function extractSymbols({
  fontPath = DEFAULT_FONT_PATH,
  outputPath = DEFAULT_OUTPUT_PATH,
  overridesPath = DEFAULT_OVERRIDES_PATH,
  sha256,
}: ExtractSymbolsOptions = {}): { count: number; sha256: string } {
  const buffer = readFileSync(fontPath)
  const digest = sha256 ?? sha256Hex(buffer)
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  )
  const font = opentype.parse(arrayBuffer) as unknown as ParsedFont
  const cmap = font.tables?.cmap?.glyphIndexMap

  if (!cmap) {
    throw new Error(`No cmap glyphIndexMap found in ${fontPath}`)
  }

  const aliasesMap = loadAliasesMap(overridesPath)
  const symbols: SymbolRecord[] = []
  const codePoints = Object.keys(cmap)
    .map(Number)
    .sort((a, b) => a - b)

  for (const codePoint of codePoints) {
    // Skip control chars, DEL, and non-icon whitespace glyphs (e.g. U+0020 / U+00A0).
    if (codePoint <= 31 || codePoint === 127) continue

    const glyphIndex = cmap[String(codePoint)]
    const glyph = font.glyphs.get(glyphIndex)
    const name = glyph?.name

    if (!name || name === "space" || name === ".notdef") continue

    const hex = codePoint.toString(16).toUpperCase().padStart(4, "0")
    symbols.push({
      name,
      unicode_hex: `U+${hex}`,
      character: String.fromCodePoint(codePoint),
      aliases: aliasesMap.get(name) ?? [],
    })
  }

  writeFileSync(outputPath, `${JSON.stringify(symbols, null, 2)}\n`, "utf8")
  console.log(
    `Extracted ${symbols.length} symbols (${aliasesMap.size} with aliases) -> ${outputPath} (sha256: ${digest.slice(0, 12)})`
  )

  return { count: symbols.length, sha256: digest }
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
  extractSymbols()
  await buildWoff2()
}
