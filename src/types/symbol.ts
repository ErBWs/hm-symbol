export interface SymbolEntry {
  name: string
  value: string
  character: string
  aliases: string[]
}

export type CopyMode = "name" | "unicode" | "char"
