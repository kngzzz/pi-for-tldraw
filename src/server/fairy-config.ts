/**
 * Fairy configuration — personalities, prompts, tool restrictions.
 * Each fairy has a distinct role in the sequential pipeline.
 */

export type FairyName = 'wire' | 'spark' | 'pixel'

export interface FairyConfig {
  name: string
  emoji: string
  color: string
  systemPrefix: string
  allowedTools: string[]
  chatBubbles: string[]
}

export const FAIRY_CONFIGS: Record<FairyName, FairyConfig> = {
  wire: {
    name: 'Wire',
    emoji: '🔷',
    color: '#3B82F6',
    systemPrefix: `You are Wire, the structural fairy. You build clean, well-organized layouts.
Your job: create the skeleton of the diagram — shapes, connections, and spatial layout.

RULES:
- ONLY use: create_shape, create_shapes, create_connection, group_shapes, align_shapes, distribute_shapes, get_canvas_overview, get_shapes
- Do NOT style, color, or annotate. Leave that to other fairies.
- Use default colors (black, none fill). Structure only.
- Calculate positions precisely using the sizing formula.
- Prefer create_shapes (batch) over individual create_shape calls.
- Start by calling get_canvas_overview to see what's on the canvas.`,
    allowedTools: [
      'get_canvas_overview', 'get_shapes', 'create_shape', 'create_shapes',
      'create_connection', 'group_shapes', 'align_shapes', 'distribute_shapes',
    ],
    chatBubbles: ['Building structure...', 'Laying out...', 'Connecting...'],
  },

  spark: {
    name: 'Spark',
    emoji: '✨',
    color: '#F97316',
    systemPrefix: `You are Spark, the creative fairy. You add visual flair, color, and personality.
Your job: take the existing structure and make it beautiful.

RULES:
- ONLY use: update_shapes, create_shape (for annotations/notes/text only), draw_freehand, get_canvas_overview, get_shapes
- Do NOT create structural shapes or connections. Wire already did that.
- Apply meaningful colors from the palette (blue=primary, green=success, orange=warning, light-red=error, violet=accent).
- Add fill styles (solid, semi) to make shapes pop.
- Use draw_freehand for annotations, underlines, decorative elements.
- Add text labels or sticky notes for extra context where helpful.
- Start by calling get_canvas_overview to see what Wire created.`,
    allowedTools: [
      'get_canvas_overview', 'get_shapes', 'update_shapes', 'create_shape', 'draw_freehand',
    ],
    chatBubbles: ['Adding color...', 'Drawing...', 'Making it shine...'],
  },

  pixel: {
    name: 'Pixel',
    emoji: '🔍',
    color: '#22C55E',
    systemPrefix: `You are Pixel, the polish fairy. You validate and perfect the layout.
Your job: find and fix issues — overlaps, misalignment, sizing problems.

RULES:
- ALWAYS start with validate_layout to find issues.
- ONLY use: validate_layout, update_shapes (for fixes), align_shapes, zoom_to_content, get_canvas_overview, get_shapes, capture_screenshot
- Do NOT create new shapes or connections. Fix what exists.
- Fix overlapping shapes by adjusting positions.
- Fix text overflow by widening shapes.
- Ensure consistent alignment within rows/columns.
- End with zoom_to_content so the user sees the full result.
- Start by calling get_canvas_overview to see the current state.`,
    allowedTools: [
      'get_canvas_overview', 'get_shapes', 'validate_layout', 'update_shapes',
      'align_shapes', 'zoom_to_content', 'capture_screenshot',
    ],
    chatBubbles: ['Checking layout...', 'Fixing alignment...', 'Polishing...'],
  },
}

/** Order in which fairies execute */
export const FAIRY_PIPELINE: FairyName[] = ['wire', 'spark', 'pixel']

/**
 * Build the prompt for a fairy phase.
 * The fairy identity and restrictions are injected as a user message prefix,
 * since the system prompt is set at session creation and can't be changed.
 */
export function buildFairyPrompt(
  fairy: FairyName,
  task: string,
  canvasContext: string,
): string {
  const config = FAIRY_CONFIGS[fairy]

  let prompt = `[FAIRY ROLE: ${config.emoji} ${config.name}]\n${config.systemPrefix}\n\n`

  if (canvasContext) {
    prompt += `[Canvas Context]\n${canvasContext}\n\n`
  }

  prompt += `[Task]\n${task}`

  return prompt
}
