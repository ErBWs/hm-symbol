import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import {
  DEFAULT_FONT_PATH,
  DEFAULT_OUTPUT_PATH,
  DEFAULT_WOFF2_PATH,
  buildWoff2,
  extractSymbols,
  sha256Hex,
} from "./extract-symbols.ts"

const OWNER = "openharmony"
const REPO = "global_system_resources"
const REF = "master"
const FILE_PATH = "fonts/HMSymbolVF.ttf"

const CONTENTS_API_URL = `https://atomgit.com/api/v5/repos/${OWNER}/${REPO}/contents/${FILE_PATH}?ref=${REF}`
const LFS_BATCH_URL = `https://atomgit.com/${OWNER}/${REPO}.git/info/lfs/objects/batch`

const REQUEST_HEADERS: Record<string, string> = {
  "User-Agent": "hm-symbol-sync/1.0",
}

interface LfsPointer {
  oid: string
  size: number
}

interface UpstreamMeta {
  content?: string
  encoding?: string
}

interface LfsBatchResponse {
  objects?: Array<{
    actions?: {
      download?: {
        href?: string
      }
    }
  }>
}

function parseLfsPointer(text: string): LfsPointer | null {
  if (!text.startsWith("version https://git-lfs.github.com/spec/v1")) {
    return null
  }
  const oidMatch = text.match(/oid sha256:([a-f0-9]{64})/i)
  const sizeMatch = text.match(/size (\d+)/)
  if (!oidMatch || !sizeMatch) {
    return null
  }
  return {
    oid: oidMatch[1].toLowerCase(),
    size: Number(sizeMatch[1]),
  }
}

async function fetchUpstreamMeta(): Promise<UpstreamMeta> {
  const res = await fetch(CONTENTS_API_URL, { headers: REQUEST_HEADERS })
  if (!res.ok) {
    throw new Error(
      `Failed to fetch upstream metadata (${res.status} ${res.statusText})`
    )
  }
  return (await res.json()) as UpstreamMeta
}

async function fetchLfsDownloadUrl(oid: string, size: number): Promise<string> {
  const res = await fetch(LFS_BATCH_URL, {
    method: "POST",
    headers: {
      ...REQUEST_HEADERS,
      Accept: "application/vnd.git-lfs+json",
      "Content-Type": "application/vnd.git-lfs+json",
    },
    body: JSON.stringify({
      operation: "download",
      transfers: ["basic"],
      objects: [{ oid, size }],
    }),
  })

  if (!res.ok) {
    throw new Error(
      `Git LFS batch request failed (${res.status} ${res.statusText})`
    )
  }

  const data = (await res.json()) as LfsBatchResponse
  const obj = data.objects?.[0]
  const href = obj?.actions?.download?.href
  if (!href) {
    throw new Error(
      `No download URL returned by Git LFS batch API: ${JSON.stringify(obj)}`
    )
  }
  return href
}

async function downloadBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: REQUEST_HEADERS })
  if (!res.ok) {
    throw new Error(`Download failed (${res.status} ${res.statusText}): ${url}`)
  }
  const arrayBuffer = await res.arrayBuffer()
  return Buffer.from(arrayBuffer)
}

function writeGithubOutput(key: string, value: string): void {
  const outputFile = process.env.GITHUB_OUTPUT
  if (outputFile) {
    appendFileSync(outputFile, `${key}=${value}\n`, "utf8")
  }
}

async function main(): Promise<void> {
  const checkOnly = process.argv.includes("--check")
  const forceExtract = process.argv.includes("--force-extract")

  console.log(`Checking upstream: ${CONTENTS_API_URL}`)
  const meta = await fetchUpstreamMeta()

  if (!meta.content || meta.encoding !== "base64") {
    throw new Error("Unexpected response format from AtomGit Contents API")
  }

  const decodedContent = Buffer.from(meta.content, "base64")
  const pointer = parseLfsPointer(decodedContent.toString("utf8"))

  const localDigest = existsSync(DEFAULT_FONT_PATH)
    ? sha256Hex(readFileSync(DEFAULT_FONT_PATH))
    : null

  const remoteDigest = pointer ? pointer.oid : sha256Hex(decodedContent)
  const needsDownload = localDigest !== remoteDigest

  console.log(`Local  sha256: ${localDigest ?? "(missing)"}`)
  console.log(`Remote sha256: ${remoteDigest}`)

  if (!needsDownload) {
    console.log("HMSymbolVF.ttf is already up to date.")
    writeGithubOutput("updated", "false")
    writeGithubOutput("sha256", remoteDigest)

    if (forceExtract || !existsSync(DEFAULT_OUTPUT_PATH)) {
      extractSymbols({ sha256: localDigest ?? undefined })
    }
    if (forceExtract || !existsSync(DEFAULT_WOFF2_PATH)) {
      await buildWoff2()
    }
    return
  }

  if (checkOnly) {
    console.log("Update available (check-only mode, skipping download).")
    writeGithubOutput("updated", "true")
    writeGithubOutput("sha256", remoteDigest)
    return
  }

  let fontBuffer: Buffer
  if (pointer) {
    console.log(`Resolving Git LFS object (${pointer.size} bytes)...`)
    const downloadUrl = await fetchLfsDownloadUrl(pointer.oid, pointer.size)
    console.log("Downloading HMSymbolVF.ttf from Git LFS...")
    fontBuffer = await downloadBuffer(downloadUrl)
  } else {
    fontBuffer = decodedContent
  }

  const actualDigest = sha256Hex(fontBuffer)
  if (actualDigest !== remoteDigest) {
    throw new Error(
      `SHA-256 mismatch after download: expected ${remoteDigest}, got ${actualDigest}`
    )
  }

  writeFileSync(DEFAULT_FONT_PATH, fontBuffer)
  console.log(
    `Updated ${DEFAULT_FONT_PATH} (${fontBuffer.length} bytes, sha256: ${actualDigest})`
  )

  const payload = extractSymbols({ sha256: actualDigest })
  await buildWoff2()
  writeGithubOutput("updated", "true")
  writeGithubOutput("sha256", actualDigest)
  writeGithubOutput("count", String(payload.count))
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
