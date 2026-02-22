import type { ToolCallEntry } from '../tools/types'

interface ToolCallDisplayProps {
  toolCall: ToolCallEntry
}

export function ToolCallDisplay({ toolCall }: ToolCallDisplayProps) {
  return (
    <div className="tool-call">
      <div className="tool-call-header">
        <span className="icon">🔧</span>
        <span>{toolCall.name}</span>
      </div>
      {toolCall.params && Object.keys(toolCall.params).length > 0 && (
        <div className="tool-call-params">
          {JSON.stringify(toolCall.params, null, 2)}
        </div>
      )}
      {toolCall.result !== undefined && (
        <div className={`tool-call-result ${toolCall.error ? 'error' : ''}`}>
          {typeof toolCall.result === 'string'
            ? toolCall.result
            : JSON.stringify(toolCall.result, null, 2)}
        </div>
      )}
    </div>
  )
}
