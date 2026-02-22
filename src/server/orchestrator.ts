/**
 * Fairy orchestrator — decides when to use fairies and runs the sequential pipeline.
 */

import type { AgentSession } from '@mariozechner/pi-coding-agent'
import { FAIRY_PIPELINE, FAIRY_CONFIGS, buildFairyPrompt, type FairyName } from './fairy-config.js'
import type { ServerMessage } from './ws-protocol.js'

/** Keywords that trigger multi-fairy mode — STRUCTURED diagrams only */
const FAIRY_KEYWORDS = [
  'diagram', 'flowchart', 'architecture', 'workflow',
  'mind map', 'mindmap', 'org chart', 'orgchart',
  'sequence diagram', 'swimlane', 'kanban board',
  'tree', 'hierarchy', 'network topology',
  'system design', 'data flow', 'er diagram', 'entity relationship',
  'class diagram', 'state machine', 'pipeline',
]

/** Keywords that force single-agent mode — creative/artistic/simple tasks */
const SINGLE_AGENT_KEYWORDS = [
  // Read-only / simple operations
  'overview', 'what\'s on', 'show me', 'undo', 'redo',
  'delete', 'remove', 'export', 'screenshot', 'zoom',
  'select', 'how many', 'list',
  // Creative/artistic — single agent is better
  'greeting', 'card', 'illustration', 'drawing', 'sketch',
  'art', 'creative', 'fun', 'firework', 'celebration',
  'holiday', 'birthday', 'new year', 'christmas', 'lunar',
  'freehand', 'doodle', 'hand-drawn', 'organic',
  'solar system', 'map of', 'scene', 'landscape',
]

/**
 * Determine if a user message should trigger the multi-fairy pipeline.
 * 
 * Fairies excel at STRUCTURED diagrams (architecture, flowcharts, etc.)
 * where structure → style → polish is the natural workflow.
 * 
 * Creative/artistic prompts stay single-agent — one agent with full
 * tool freedom produces much better creative output than three
 * restricted specialists.
 */
export function shouldUseFairies(message: string): boolean {
  const lower = message.toLowerCase()

  // Single-agent keywords take priority — creative tasks should never use fairies
  if (SINGLE_AGENT_KEYWORDS.some(k => lower.includes(k))) {
    return false
  }

  // Only trigger fairies for structured diagram keywords
  return FAIRY_KEYWORDS.some(k => lower.includes(k))
}

/**
 * Execute the sequential fairy pipeline: Wire → Spark → Pixel.
 *
 * Each fairy gets a role-specific prompt prefix and the user's task.
 * The session accumulates context across prompts, so each fairy
 * can see what previous fairies did via tool call history.
 *
 * @param session - Pi SDK agent session (reused across fairies)
 * @param userMessage - Original user message
 * @param canvasContext - Current canvas state summary
 * @param sendWs - Function to send WS messages to the browser
 * @param currentFairyRef - Mutable ref to track which fairy is active (for event tagging)
 */
export async function executeFairyPipeline(
  session: AgentSession,
  userMessage: string,
  canvasContext: string,
  sendWs: (msg: ServerMessage) => void,
  currentFairyRef: { current: FairyName | null },
): Promise<void> {
  for (const fairy of FAIRY_PIPELINE) {
    const config = FAIRY_CONFIGS[fairy]

    // Signal fairy phase start to the browser
    sendWs({
      type: 'fairy_start',
      fairy,
      task: getFairyTaskDescription(fairy, userMessage),
    })

    // Set the current fairy so the event subscriber can tag messages
    currentFairyRef.current = fairy

    // Build the fairy-specific prompt
    const prompt = buildFairyPrompt(fairy, userMessage, canvasContext)

    try {
      console.log(`[pi-tldraw] ${config.emoji} ${config.name} starting...`)
      await session.prompt(prompt)
      console.log(`[pi-tldraw] ${config.emoji} ${config.name} finished`)
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      console.error(`[pi-tldraw] ${config.emoji} ${config.name} failed:`, errMsg)
      // Continue to next fairy — don't let one failure stop the pipeline
    }

    // Signal fairy phase end
    sendWs({ type: 'fairy_end', fairy })

    // Brief pause between fairies for visual transition
    await sleep(300)
  }

  // Clear the fairy reference
  currentFairyRef.current = null
}

/**
 * Generate a brief task description for each fairy phase.
 */
function getFairyTaskDescription(fairy: FairyName, userMessage: string): string {
  switch (fairy) {
    case 'wire':
      return 'Building structure and layout'
    case 'spark':
      return 'Adding colors and visual style'
    case 'pixel':
      return 'Validating and polishing'
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}
