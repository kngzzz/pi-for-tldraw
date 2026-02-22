import { useState, useCallback } from 'react'
import { Editor } from 'tldraw'
import { Canvas } from './components/Canvas'
import { Sidebar } from './components/Sidebar'

export default function App() {
  const [editor, setEditor] = useState<Editor | null>(null)

  const handleEditorMount = useCallback((e: Editor) => {
    setEditor(e)
  }, [])

  return (
    <div className="app-container">
      <div className="canvas-panel">
        <Canvas onMount={handleEditorMount} />
      </div>
      <div className="sidebar-panel">
        <Sidebar editor={editor} />
      </div>
    </div>
  )
}
