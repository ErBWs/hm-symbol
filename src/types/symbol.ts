export interface SymbolEntry {
  name: string
  unicode_hex: string
  character: string
  aliases: string[]
}

export type CopyMode = "name" | "unicode" | "char"
