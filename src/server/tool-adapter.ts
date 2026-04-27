/**
 * Converts our tool schemas into Pi SDK ToolDefinition format.
 * Each tool's execute() sends the call to the browser via WebSocket
 * and waits for the result to come back.
 */

import { Type, type TSchema } from '@sinclair/typebox'
import type { ToolDefinition, ExtensionContext, AgentToolResult, AgentToolUpdateCallback } from '@mariozechner/pi-coding-agent'
import type { ToolSchema } from './tool-manifest.js'

const TOOL_CALL_TIMEOUT_MS = 30_000

/** Callback type for sending a tool call to the browser and awaiting result */
export type SendToolCall = (
  callId: string,
  name: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
  options?: { timeoutMs?: number },
) => Promise<{ success: boolean; data?: unknown; error?: string }>

/**
 * Convert an array of ToolSchema into Pi SDK ToolDefinition[].
 * Each tool proxies execution to the browser via the provided sendToolCall function.
 */
export function adaptTools(
  schemas: ToolSchema[],
  sendToolCall: SendToolCall,
): ToolDefinition[] {
  return schemas.map((schema) => adaptSingleTool(schema, sendToolCall))
}

function adaptSingleTool(
  schema: ToolSchema,
  sendToolCall: SendToolCall,
): ToolDefinition {
  // Wrap raw JSON Schema with Type.Unsafe() for TypeBox compatibility
  const piParams: TSchema = Type.Unsafe(schema.parameters)

  return {
    name: schema.name,
    label: schema.name.replace(/_/g, ' '),
    description: schema.description,
    parameters: piParams,

    async execute(
      toolCallId: string,
      params: Record<string, unknown>,
      signal: AbortSignal | undefined,
      _onUpdate: AgentToolUpdateCallback | undefined,
      _ctx: ExtensionContext,
    ): Promise<AgentToolResult<undefined>> {
      try {
        const result = await sendToolCall(toolCallId, schema.name, params, signal, {
          timeoutMs: schema.timeoutMs,
        })

        if (result.success) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify(result.data ?? { success: true }) }],
            details: undefined,
          }
        } else {
          return {
            content: [{ type: 'text' as const, text: `Error: ${result.error ?? 'Unknown error'}` }],
            details: undefined,
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        return {
          content: [{ type: 'text' as const, text: `Tool execution failed: ${message}` }],
          details: undefined,
        }
      }
    },
  }
}

/**
 * Creates a sendToolCall function backed by a WebSocket connection.
 * Manages pending calls with timeout and abort signal support.
 */
export function createWsSendToolCall(
  getWs: () => { send(data: string): void } | null,
): SendToolCall {
  const pendingCalls = new Map<
    string,
    {
      resolve: (result: { success: boolean; data?: unknown; error?: string }) => void
      timer: ReturnType<typeof setTimeout>
    }
  >()

  const sendToolCall: SendToolCall & {
    resolvePending: (callId: string, result: { success: boolean; data?: unknown; error?: string }) => void
  } = Object.assign(
    (
      callId: string,
      name: string,
      params: Record<string, unknown>,
      signal?: AbortSignal,
      options?: { timeoutMs?: number },
    ): Promise<{ success: boolean; data?: unknown; error?: string }> => {
      const ws = getWs()
      if (!ws) {
        return Promise.resolve({ success: false, error: 'No browser connected' })
      }

      return new Promise((resolve) => {
        // Timeout
        const timeoutMs = options?.timeoutMs ?? TOOL_CALL_TIMEOUT_MS
        const timer = setTimeout(() => {
          pendingCalls.delete(callId)
          resolve({ success: false, error: `Tool call timed out after ${timeoutMs}ms` })
        }, timeoutMs)

        // Abort signal
        if (signal) {
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              pendingCalls.delete(callId)
              resolve({ success: false, error: 'Tool call aborted' })
            },
            { once: true },
          )
        }

        pendingCalls.set(callId, { resolve, timer })

        // Send the tool call to the browser
        ws.send(
          JSON.stringify({
            type: 'tool_call',
            callId,
            name,
            params,
          }),
        )
      })
    },
    {
      /** Called when a tool_result message arrives from the browser */
      resolvePending(
        callId: string,
        result: { success: boolean; data?: unknown; error?: string },
      ) {
        const pending = pendingCalls.get(callId)
        if (pending) {
          clearTimeout(pending.timer)
          pendingCalls.delete(callId)
          pending.resolve(result)
        }
      },
    },
  )

  return sendToolCall
}
