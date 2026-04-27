import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { randomUUID } from 'node:crypto'
import { AuthStorage, ModelRegistry } from '@mariozechner/pi-coding-agent'

type AspectRatio = '1:1' | '4:3' | '16:9' | '9:16'
type ImageProviderName = 'mock' | 'openai-api' | 'pi-codex-direct'

interface StoryboardPanelRequest {
  prompt: string
  caption?: string
  x: number
  y: number
  width?: number
  height?: number
  shotType?: string
  cameraAngle?: string
  mood?: string
}

interface GenerateImagesRequest {
  panels: StoryboardPanelRequest[]
  stylePrompt?: string
  aspectRatio?: AspectRatio
  quality?: 'low' | 'medium' | 'high' | 'auto'
}

interface GeneratedPanel {
  id: string
  panelIndex: number
  assetUrl: string
  fileName: string
  width: number
  height: number
  mimeType: string
  prompt: string
  revisedPrompt?: string
}

interface ImageCallResult {
  base64: string
  revisedPrompt?: string
}

interface RequestAuth {
  apiKey?: string
  headers?: Record<string, string>
}

const GENERATED_ASSET_DIR = join(process.cwd(), '.pi', 'generated-assets')
const MAX_PANELS = 6

const DISPLAY_SIZE_BY_ASPECT: Record<AspectRatio, { width: number; height: number }> = {
  '1:1': { width: 512, height: 512 },
  '4:3': { width: 640, height: 480 },
  '16:9': { width: 768, height: 432 },
  '9:16': { width: 432, height: 768 },
}

const IMAGE_SIZE_BY_ASPECT: Record<AspectRatio, string> = {
  '1:1': '1024x1024',
  '4:3': '1024x768',
  '16:9': '1536x864',
  '9:16': '864x1536',
}

export async function handleGenerateImageRequest(req: Request): Promise<Response> {
  try {
    const body = await req.json()
    const request = parseGenerateRequest(body)
    const provider = getProviderName()
    const panels = await generatePanels(request, provider, req.signal)

    return jsonResponse({
      provider,
      panels,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return jsonResponse({ error: message }, 400)
  }
}

export async function serveGeneratedAsset(pathname: string): Promise<Response> {
  const fileName = basename(decodeURIComponent(pathname.replace('/generated-assets/', '')))
  if (!fileName || fileName === '.' || fileName === '..') {
    return new Response('Not found', { status: 404 })
  }

  const filePath = join(GENERATED_ASSET_DIR, fileName)
  try {
    const data = await readFile(filePath)
    return new Response(data, {
      headers: {
        'content-type': contentTypeForFile(fileName),
        'cache-control': 'public, max-age=31536000, immutable',
      },
    })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}

function parseGenerateRequest(body: unknown): GenerateImagesRequest {
  if (!body || typeof body !== 'object') {
    throw new Error('Request body must be an object')
  }

  const input = body as Record<string, unknown>
  if (!Array.isArray(input.panels) || input.panels.length === 0) {
    throw new Error('panels must be a non-empty array')
  }
  if (input.panels.length > MAX_PANELS) {
    throw new Error(`panels is limited to ${MAX_PANELS} items`)
  }

  const aspectRatio = parseAspectRatio(input.aspectRatio)
  const panels = input.panels.map((panel, index) => parsePanel(panel, index, aspectRatio))

  return {
    panels,
    aspectRatio,
    stylePrompt: typeof input.stylePrompt === 'string' ? input.stylePrompt.trim() : undefined,
    quality: parseQuality(input.quality),
  }
}

function parsePanel(panel: unknown, index: number, aspectRatio: AspectRatio): StoryboardPanelRequest {
  if (!panel || typeof panel !== 'object') {
    throw new Error(`panels[${index}] must be an object`)
  }

  const raw = panel as Record<string, unknown>
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : ''
  if (!prompt) {
    throw new Error(`panels[${index}].prompt is required`)
  }

  const fallback = DISPLAY_SIZE_BY_ASPECT[aspectRatio]
  return {
    prompt,
    caption: typeof raw.caption === 'string' ? raw.caption.trim() : undefined,
    x: finiteNumber(raw.x, index * (fallback.width + 48)),
    y: finiteNumber(raw.y, 0),
    width: clampNumber(raw.width, 160, 1600, fallback.width),
    height: clampNumber(raw.height, 120, 1600, fallback.height),
    shotType: typeof raw.shotType === 'string' ? raw.shotType.trim() : undefined,
    cameraAngle: typeof raw.cameraAngle === 'string' ? raw.cameraAngle.trim() : undefined,
    mood: typeof raw.mood === 'string' ? raw.mood.trim() : undefined,
  }
}

async function generatePanels(
  request: GenerateImagesRequest,
  provider: ImageProviderName,
  signal: AbortSignal,
): Promise<GeneratedPanel[]> {
  const panels: GeneratedPanel[] = []
  for (let i = 0; i < request.panels.length; i++) {
    if (signal.aborted) throw new Error('Image generation aborted')

    const panel = request.panels[i]
    const prompt = composePrompt(panel, request)
    const dimensions = {
      width: panel.width ?? DISPLAY_SIZE_BY_ASPECT[request.aspectRatio ?? '16:9'].width,
      height: panel.height ?? DISPLAY_SIZE_BY_ASPECT[request.aspectRatio ?? '16:9'].height,
    }

    if (provider === 'mock') {
      panels.push(await createMockPanel(i, panel, prompt, dimensions))
      continue
    }

    const generated =
      provider === 'openai-api'
        ? await generateWithOpenAI(prompt, request, signal)
        : await generateWithPiCodex(prompt, request, signal)

    panels.push(await persistBase64Panel(i, panel, prompt, generated, dimensions))
  }

  return panels
}

function composePrompt(panel: StoryboardPanelRequest, request: GenerateImagesRequest): string {
  const parts = [
    'Draw a single cinematic storyboard panel.',
    `Panel prompt: ${panel.prompt}`,
  ]

  if (panel.shotType) parts.push(`Shot type: ${panel.shotType}.`)
  if (panel.cameraAngle) parts.push(`Camera angle: ${panel.cameraAngle}.`)
  if (panel.mood) parts.push(`Mood: ${panel.mood}.`)
  if (request.stylePrompt) parts.push(`Visual style: ${request.stylePrompt}.`)
  parts.push(`Aspect ratio: ${request.aspectRatio ?? '16:9'}.`)
  parts.push('No captions, labels, UI, borders, or speech bubbles inside the image.')

  return parts.join('\n')
}

async function createMockPanel(
  panelIndex: number,
  panel: StoryboardPanelRequest,
  prompt: string,
  dimensions: { width: number; height: number },
): Promise<GeneratedPanel> {
  await mkdir(GENERATED_ASSET_DIR, { recursive: true })

  const id = randomUUID()
  const fileName = `${id}.svg`
  const filePath = join(GENERATED_ASSET_DIR, fileName)
  const title = escapeXml(panel.prompt.slice(0, 90))
  const caption = escapeXml(panel.caption ?? 'Storyboard image placeholder')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dimensions.width}" height="${dimensions.height}" viewBox="0 0 ${dimensions.width} ${dimensions.height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#243447"/>
      <stop offset="1" stop-color="#0f766e"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <rect x="24" y="24" width="${dimensions.width - 48}" height="${dimensions.height - 48}" fill="none" stroke="#f8fafc" stroke-width="3"/>
  <text x="40" y="62" fill="#f8fafc" font-family="Arial, sans-serif" font-size="24" font-weight="700">Storyboard Panel ${panelIndex + 1}</text>
  <foreignObject x="40" y="86" width="${dimensions.width - 80}" height="${Math.max(90, dimensions.height - 170)}">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Arial, sans-serif; color: #f8fafc; font-size: 20px; line-height: 1.3;">${title}</div>
  </foreignObject>
  <text x="40" y="${dimensions.height - 42}" fill="#ccfbf1" font-family="Arial, sans-serif" font-size="16">${caption}</text>
</svg>`

  await writeFile(filePath, svg)
  await writeMetadata(id, {
    provider: 'mock',
    prompt,
    panelIndex,
    createdAt: new Date().toISOString(),
  })

  return {
    id,
    panelIndex,
    assetUrl: `/generated-assets/${fileName}`,
    fileName,
    width: dimensions.width,
    height: dimensions.height,
    mimeType: 'image/svg+xml',
    prompt,
  }
}

async function persistBase64Panel(
  panelIndex: number,
  _panel: StoryboardPanelRequest,
  prompt: string,
  generated: ImageCallResult,
  dimensions: { width: number; height: number },
): Promise<GeneratedPanel> {
  await mkdir(GENERATED_ASSET_DIR, { recursive: true })

  const id = randomUUID()
  const fileName = `${id}.png`
  const filePath = join(GENERATED_ASSET_DIR, fileName)
  await writeFile(filePath, Buffer.from(generated.base64, 'base64'))
  await writeMetadata(id, {
    provider: getProviderName(),
    prompt,
    revisedPrompt: generated.revisedPrompt,
    panelIndex,
    createdAt: new Date().toISOString(),
  })

  return {
    id,
    panelIndex,
    assetUrl: `/generated-assets/${fileName}`,
    fileName,
    width: dimensions.width,
    height: dimensions.height,
    mimeType: 'image/png',
    prompt,
    revisedPrompt: generated.revisedPrompt,
  }
}

async function generateWithOpenAI(
  prompt: string,
  request: GenerateImagesRequest,
  signal: AbortSignal,
): Promise<ImageCallResult> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is required when IMAGE_PROVIDER=openai-api')
  }

  const model = process.env.OPENAI_RESPONSES_MODEL ?? 'gpt-5.5'
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: prompt,
      tools: [createImageGenerationTool(request)],
      tool_choice: { type: 'image_generation' },
    }),
    signal,
  })

  return parseImageResponse(response)
}

async function generateWithPiCodex(
  prompt: string,
  request: GenerateImagesRequest,
  signal: AbortSignal,
): Promise<ImageCallResult> {
  const authStorage = AuthStorage.create()
  const modelRegistry = ModelRegistry.create(authStorage)

  const all = modelRegistry.getAvailable()
  const pattern = process.env.PI_IMAGE_MODEL ?? process.env.PI_MODEL ?? 'openai-codex'
  const model = selectCodexImageModel(all, pattern)

  if (!model) {
    throw new Error('No authenticated openai-codex model found. Log in with Pi/Codex or set PI_IMAGE_MODEL.')
  }

  const auth = await getRequestAuth(modelRegistry, model)
  if (!auth.apiKey) {
    throw new Error('No Codex OAuth token found for selected model')
  }

  const sessionId = randomUUID()
  const response = await fetch(resolveCodexUrl((model as any).baseUrl), {
    method: 'POST',
    headers: buildCodexHeaders((model as any).headers, auth.headers, auth.apiKey, sessionId),
    body: JSON.stringify({
      model: (model as any).id,
      store: false,
      stream: true,
      instructions: 'You generate image assets for a local TLDraw storyboard canvas.',
      input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }] }],
      text: { verbosity: 'low' },
      include: ['reasoning.encrypted_content'],
      prompt_cache_key: sessionId,
      tools: [createImageGenerationTool(request)],
      tool_choice: { type: 'image_generation' },
      parallel_tool_calls: false,
    }),
    signal,
  })

  return parseImageResponse(response)
}

async function getRequestAuth(modelRegistry: ModelRegistry, model: any): Promise<RequestAuth> {
  const result = await modelRegistry.getApiKeyAndHeaders(model)
  if (!result.ok) throw new Error(result.error ?? 'Failed to resolve Codex auth')

  return {
    apiKey: result.apiKey,
    headers: result.headers,
  }
}

function createImageGenerationTool(request: GenerateImagesRequest): Record<string, unknown> {
  return {
    type: 'image_generation',
    model: getImageGenerationModel(),
    output_format: 'png',
    size: IMAGE_SIZE_BY_ASPECT[request.aspectRatio ?? '16:9'],
    quality: request.quality ?? 'auto',
    action: 'generate',
  }
}

function getImageGenerationModel(): string {
  return process.env.OPENAI_IMAGE_MODEL ??
    process.env.PI_IMAGE_GENERATION_MODEL ??
    'gpt-image-2'
}

async function parseImageResponse(response: Response): Promise<ImageCallResult> {
  const text = await response.text().catch(() => '')
  if (!response.ok) {
    throw new Error(`Image provider returned ${response.status}: ${text || response.statusText}`)
  }

  const contentType = response.headers.get('content-type') ?? ''
  const isSse = contentType.includes('text/event-stream') || /^\s*(event:|data:)/m.test(text)
  const payloads = isSse
    ? parseSsePayloads(text)
    : [parseJsonText(text)]

  for (let i = payloads.length - 1; i >= 0; i--) {
    const call = findImageGenerationCall(payloads[i])
    if (call?.result) {
      return {
        base64: call.result,
        revisedPrompt: call.revised_prompt,
      }
    }
  }

  throw new Error(`Image provider did not return an image_generation_call result: ${text.slice(0, 500)}`)
}

function parseSsePayloads(text: string): unknown[] {
  const payloads: unknown[] = []

  for (const block of text.split('\n\n')) {
    const data = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('\n')
      .trim()

    if (!data || data === '[DONE]') continue
    try {
      payloads.push(JSON.parse(data))
    } catch {}
  }

  return payloads
}

function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`Failed to parse image provider response: ${text.slice(0, 500)}`)
  }
}

function findImageGenerationCall(value: unknown): { result?: string; revised_prompt?: string } | null {
  if (!value || typeof value !== 'object') return null

  const record = value as Record<string, unknown>
  if (record.type === 'image_generation_call' && typeof record.result === 'string') {
    return {
      result: record.result,
      revised_prompt: typeof record.revised_prompt === 'string' ? record.revised_prompt : undefined,
    }
  }

  for (const child of Object.values(record)) {
    if (Array.isArray(child)) {
      for (const item of child) {
        const found = findImageGenerationCall(item)
        if (found) return found
      }
    } else if (child && typeof child === 'object') {
      const found = findImageGenerationCall(child)
      if (found) return found
    }
  }

  return null
}

function getProviderName(): ImageProviderName {
  const raw = process.env.IMAGE_PROVIDER ?? 'mock'
  if (raw === 'mock' || raw === 'openai-api' || raw === 'pi-codex-direct') return raw
  throw new Error(`Unsupported IMAGE_PROVIDER "${raw}"`)
}

function matchesModelPattern(model: any, pattern: string): boolean {
  const full = `${model.provider}/${model.id}`
  return full === pattern || model.id === pattern || full.includes(pattern)
}

function selectCodexImageModel(models: any[], pattern: string): any | undefined {
  const isExplicitPattern = pattern !== 'openai-codex' && pattern !== 'codex'
  if (isExplicitPattern) {
    return models.find((candidate) => matchesModelPattern(candidate, pattern))
  }

  const codexModels = models.filter((candidate) => String(candidate.provider).includes('codex'))
  const preferredIds = [
    'gpt-5.5',
    'gpt-5.4',
    'gpt-5.2',
    'gpt-5.3-codex',
    'gpt-5.2-codex',
    'gpt-5.1-codex-max',
    'gpt-5.1-codex-mini',
  ]

  for (const id of preferredIds) {
    const match = codexModels.find((candidate) => candidate.id === id)
    if (match) return match
  }

  return codexModels.find((candidate) => Array.isArray(candidate.input) && candidate.input.includes('image')) ??
    codexModels[0]
}

function resolveCodexUrl(baseUrl?: string): string {
  const raw = baseUrl && baseUrl.trim().length > 0 ? baseUrl : 'https://chatgpt.com/backend-api'
  const normalized = raw.replace(/\/+$/, '')
  if (normalized.endsWith('/codex/responses')) return normalized
  if (normalized.endsWith('/codex')) return `${normalized}/responses`
  return `${normalized}/codex/responses`
}

function buildCodexHeaders(
  modelHeaders: Record<string, string> | undefined,
  authHeaders: Record<string, string> | undefined,
  token: string,
  sessionId: string,
): Headers {
  const headers = new Headers(modelHeaders)
  for (const [key, value] of Object.entries(authHeaders ?? {})) {
    headers.set(key, value)
  }

  headers.set('Authorization', `Bearer ${token}`)
  const accountId = extractAccountId(token)
  if (accountId) headers.set('chatgpt-account-id', accountId)
  headers.set('originator', 'pi')
  headers.set('User-Agent', 'pi-for-tldraw')
  headers.set('OpenAI-Beta', 'responses=experimental')
  headers.set('accept', 'text/event-stream')
  headers.set('content-type', 'application/json')
  headers.set('session_id', sessionId)
  headers.set('x-client-request-id', sessionId)

  return headers
}

function extractAccountId(token: string): string | undefined {
  try {
    const payload = token.split('.')[1]
    if (!payload) return undefined
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const decoded = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Record<string, unknown>
    const authClaim = decoded['https://api.openai.com/auth'] as Record<string, unknown> | undefined
    return typeof authClaim?.chatgpt_account_id === 'string'
      ? authClaim.chatgpt_account_id
      : undefined
  } catch {
    return undefined
  }
}

async function writeMetadata(id: string, metadata: Record<string, unknown>) {
  await writeFile(
    join(GENERATED_ASSET_DIR, `${id}.json`),
    `${JSON.stringify(metadata, null, 2)}\n`,
  )
}

function parseAspectRatio(value: unknown): AspectRatio {
  if (value === '1:1' || value === '4:3' || value === '16:9' || value === '9:16') {
    return value
  }
  return '16:9'
}

function parseQuality(value: unknown): 'low' | 'medium' | 'high' | 'auto' {
  if (value === 'low' || value === 'medium' || value === 'high' || value === 'auto') {
    return value
  }
  return 'auto'
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = finiteNumber(value, fallback)
  return Math.min(max, Math.max(min, num))
}

function contentTypeForFile(fileName: string): string {
  if (fileName.endsWith('.svg')) return 'image/svg+xml'
  if (fileName.endsWith('.json')) return 'application/json'
  if (fileName.endsWith('.webp')) return 'image/webp'
  if (fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')) return 'image/jpeg'
  return 'image/png'
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
