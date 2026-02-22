import { Tldraw, Editor } from 'tldraw'
import 'tldraw/tldraw.css'

interface CanvasProps {
  onMount: (editor: Editor) => void
}

export function Canvas({ onMount }: CanvasProps) {
  return (
    <Tldraw
      onMount={onMount}
      autoFocus
    />
  )
}
