/**
 * AgentCursor — manages a fake peer cursor on the tldraw canvas.
 * Uses InstancePresenceRecordType to show a "collaborator" cursor
 * that animates to positions where tools are operating.
 */

import type { Editor, VecModel } from 'tldraw'
import { InstancePresenceRecordType } from '@tldraw/tlschema'
import type { FairyName } from '../server/ws-protocol'

/** Fairy identity for cursor swapping */
export interface FairyIdentity {
  name: string
  color: string
  emoji: string
}

/** Map of fairy names to cursor identities */
export const FAIRY_IDENTITIES: Record<FairyName, FairyIdentity> = {
  wire: { name: 'Wire 🔷', color: '#3B82F6', emoji: '🔷' },
  spark: { name: 'Spark ✨', color: '#F97316', emoji: '✨' },
  pixel: { name: 'Pixel 🔍', color: '#22C55E', emoji: '🔍' },
}

/** Default cursor identity (non-fairy mode) */
export const DEFAULT_IDENTITY: FairyIdentity = {
  name: 'Pi',
  color: '#BD54C6',
  emoji: '🧚',
}

export class AgentCursor {
  private editor: Editor
  private presence: ReturnType<typeof InstancePresenceRecordType.create>
  private animationFrame: number | null = null
  private visible = false

  constructor(
    editor: Editor,
    name = 'Pi',
    color = '#BD54C6',
  ) {
    this.editor = editor
    this.presence = InstancePresenceRecordType.create({
      id: InstancePresenceRecordType.createId('pi-agent-cursor'),
      currentPageId: editor.getCurrentPageId(),
      userId: 'pi-agent',
      userName: name,
      cursor: { x: 0, y: 0, type: 'default' as const, rotation: 0 },
      chatMessage: '',
      color,
    })
  }

  /** Show the agent cursor on the canvas */
  show() {
    if (this.visible) return
    this.visible = true
    // Ensure we're on the right page
    this.presence = {
      ...this.presence,
      currentPageId: this.editor.getCurrentPageId(),
    }
    this.editor.store.mergeRemoteChanges(() => {
      this.editor.store.put([{
        ...this.presence,
        lastActivityTimestamp: Date.now(),
      }])
    })
  }

  /** Hide the agent cursor */
  hide() {
    if (!this.visible) return
    this.cancelAnimation()
    this.visible = false
    this.editor.store.mergeRemoteChanges(() => {
      this.editor.store.remove([this.presence.id])
    })
  }

  /** Update the chat message bubble near the cursor */
  setMessage(msg: string) {
    this.presence = { ...this.presence, chatMessage: msg }
    if (!this.visible) return
    this.editor.store.mergeRemoteChanges(() => {
      this.editor.store.put([{
        ...this.presence,
        lastActivityTimestamp: Date.now(),
      }])
    })
  }

  /**
   * Swap the cursor identity (name and color).
   * Used for fairy transitions — changes the visible cursor identity
   * without recreating it.
   */
  setIdentity(name: string, color: string) {
    this.presence = {
      ...this.presence,
      userName: name,
      color,
    }
    if (this.visible) {
      this.editor.store.mergeRemoteChanges(() => {
        this.editor.store.put([{
          ...this.presence,
          lastActivityTimestamp: Date.now(),
        }])
      })
    }
  }

  /** Animate the cursor to a target position with ease-out cubic */
  async moveTo(target: VecModel, durationMs = 400): Promise<void> {
    this.cancelAnimation()

    return new Promise<void>((resolve) => {
      const startX = this.presence.cursor?.x ?? 0
      const startY = this.presence.cursor?.y ?? 0
      const startTime = performance.now()

      const animate = (now: number) => {
        const elapsed = now - startTime
        const t = Math.min(elapsed / durationMs, 1)
        // Ease-out cubic: 1 - (1 - t)^3
        const ease = 1 - Math.pow(1 - t, 3)

        const x = startX + (target.x - startX) * ease
        const y = startY + (target.y - startY) * ease

        const cursor = {
          x,
          y,
          type: (this.presence.cursor?.type ?? 'default') as string,
          rotation: (this.presence.cursor?.rotation ?? 0) as number,
        }
        this.presence = { ...this.presence, cursor }

        if (this.visible) {
          this.editor.store.mergeRemoteChanges(() => {
            this.editor.store.put([{
              ...this.presence,
              lastActivityTimestamp: Date.now(),
            }])
          })
        }

        if (t < 1) {
          this.animationFrame = requestAnimationFrame(animate)
        } else {
          this.animationFrame = null
          resolve()
        }
      }

      this.animationFrame = requestAnimationFrame(animate)
    })
  }

  /** Cancel any in-flight animation */
  private cancelAnimation() {
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame)
      this.animationFrame = null
    }
  }

  /** Clean up: cancel animations and hide the cursor */
  dispose() {
    this.cancelAnimation()
    if (this.visible) {
      this.hide()
    }
  }
}
