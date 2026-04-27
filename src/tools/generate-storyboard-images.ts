import type { Editor, TLShapeId, TLShapePartial } from 'tldraw'
import { AssetRecordType, createShapeId } from 'tldraw'
import type { ToolDefinition, ToolResult } from './types'

interface GeneratedPanelAsset {
  id: string
  panelIndex: number
  assetUrl: string
  width: number
  height: number
  mimeType: string
  prompt: string
  revisedPrompt?: string
}

interface GenerateImagesResponse {
  provider: string
  panels: GeneratedPanelAsset[]
}

function toRichText(text: string) {
  const lines = text.split('\n')
  const content = lines.map((line) => {
    if (!line) return { type: 'paragraph' }
    return { type: 'paragraph', content: [{ type: 'text', text: line }] }
  })
  return { type: 'doc', content }
}

function normalizePanels(params: Record<string, unknown>): Array<Record<string, unknown>> {
  if (Array.isArray(params.panels) && params.panels.length > 0) {
    return params.panels as Array<Record<string, unknown>>
  }

  // Some models flatten a single panel despite the declared panels[] schema.
  // Accept that shape so the tool remains useful instead of failing before
  // the server-side image generation request.
  if (typeof params.prompt === 'string') {
    return [params]
  }

  throw new Error('panels must be a non-empty array')
}

function normalizeRequestParams(params: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(params.panels)) return params
  return {
    ...params,
    panels: normalizePanels(params),
  }
}

export function createGenerateStoryboardImagesTool(): ToolDefinition {
  return {
    name: 'generate_storyboard_images',
    description:
      'Generate one or more storyboard panel images from prompts, save them as server-hosted canvas assets, and place them on the tldraw canvas.',
    parameters: {
      type: 'object',
      properties: {
        panels: {
          type: 'array',
          items: { type: 'object' },
        },
      },
      required: ['panels'],
    },
    execute: async (editor: Editor, params: Record<string, unknown>): Promise<ToolResult> => {
      try {
        const requestParams = normalizeRequestParams(params)
        const requestedPanels = normalizePanels(requestParams)
        const response = await fetch('/api/images/generate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(requestParams),
        })

        if (!response.ok) {
          const text = await response.text()
          throw new Error(text || `Image request failed with ${response.status}`)
        }

        const result = (await response.json()) as GenerateImagesResponse
        if (!Array.isArray(result.panels) || result.panels.length === 0) {
          throw new Error('Image request returned no panels')
        }

        const created: Array<{
          imageShapeId: TLShapeId
          captionShapeId?: TLShapeId
          assetId: string
          assetUrl: string
          width: number
          height: number
          prompt: string
          revisedPrompt?: string
        }> = []

        for (const generated of result.panels) {
          const requested = requestedPanels[generated.panelIndex] ?? requestedPanels[0]
          const x = typeof requested.x === 'number' ? requested.x : 0
          const y = typeof requested.y === 'number' ? requested.y : 0
          const width = typeof requested.width === 'number' ? requested.width : generated.width
          const height = typeof requested.height === 'number' ? requested.height : generated.height
          const caption = typeof requested.caption === 'string' ? requested.caption.trim() : ''

          const asset = AssetRecordType.create({
            id: AssetRecordType.createId(),
            type: 'image',
            props: {
              src: generated.assetUrl,
              w: width,
              h: height,
              mimeType: generated.mimeType,
              name: `storyboard-${generated.id}`,
              isAnimated: false,
            },
          })

          editor.createAssets([asset])

          const imageShapeId = createShapeId()
          editor.createShape({
            id: imageShapeId,
            type: 'image',
            x,
            y,
            props: {
              assetId: asset.id,
              w: width,
              h: height,
            },
          } as TLShapePartial)

          let captionShapeId: TLShapeId | undefined
          if (caption) {
            captionShapeId = createShapeId()
            editor.createShape({
              id: captionShapeId,
              type: 'text',
              x,
              y: y + height + 12,
              props: {
                richText: toRichText(caption),
                color: 'black',
                w: width,
                autoSize: false,
                scale: 1,
              },
            } as TLShapePartial)
          }

          created.push({
            imageShapeId,
            captionShapeId,
            assetId: asset.id,
            assetUrl: generated.assetUrl,
            width,
            height,
            prompt: generated.prompt,
            revisedPrompt: generated.revisedPrompt,
          })
        }

        editor.setSelectedShapes(created.flatMap((item) => (
          item.captionShapeId ? [item.imageShapeId, item.captionShapeId] : [item.imageShapeId]
        )))

        return {
          success: true,
          data: {
            provider: result.provider,
            panels: created,
            count: created.length,
          },
        }
      } catch (error) {
        return {
          success: false,
          error: `Failed to generate storyboard images: ${error instanceof Error ? error.message : String(error)}`,
        }
      }
    },
  }
}
