/**
 * Static tool schemas extracted from the tool files.
 * These are the JSON schemas only — no tldraw/Editor dependency.
 * Used by the server to register tools with the Pi SDK.
 */

export interface ToolSchema {
  name: string
  description: string
  parameters: Record<string, unknown> // JSON Schema object
  timeoutMs?: number
}

export const toolManifest: ToolSchema[] = [
  {
    name: 'get_canvas_overview',
    description:
      'Returns a summary of all shapes on the current page, including shape counts by type, bounding box, and page name.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'get_shapes',
    description:
      'Get shapes matching a query — filter by type, text content, or bounding area.',
    parameters: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          description: 'Filter by shape type (e.g. geo, text, note, frame, arrow)',
        },
        textContains: {
          type: 'string',
          description: 'Filter shapes whose text contains this string (case-insensitive)',
        },
        area: {
          type: 'object',
          description: 'Filter shapes within a bounding area',
          properties: {
            x: { type: 'number' },
            y: { type: 'number' },
            width: { type: 'number' },
            height: { type: 'number' },
          },
        },
      },
      required: [],
    },
  },
  {
    name: 'get_selection',
    description: 'Get the currently selected shapes on the canvas.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'create_shape',
    description:
      'Create a shape on the canvas. Supports geo shapes (rectangle, ellipse, diamond, triangle, trapezoid, rhombus, pentagon, hexagon, octagon, star, cloud, heart, x-box, arrow-left, arrow-right, arrow-up, arrow-down), text, note, and frame.',
    parameters: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['geo', 'text', 'note', 'frame'],
          description: 'The shape type to create',
        },
        x: { type: 'number', description: 'X position (default: 0)' },
        y: { type: 'number', description: 'Y position (default: 0)' },
        width: { type: 'number', description: 'Width (default: 200)' },
        height: { type: 'number', description: 'Height (default: 200)' },
        text: { type: 'string', description: 'Text content for the shape' },
        geo: {
          type: 'string',
          enum: [
            'rectangle', 'ellipse', 'diamond', 'triangle', 'trapezoid',
            'rhombus', 'pentagon', 'hexagon', 'octagon', 'star',
            'cloud', 'heart', 'x-box', 'arrow-left', 'arrow-right',
            'arrow-up', 'arrow-down',
          ],
          description: 'Geo shape type (only for type=geo, default: rectangle)',
        },
        color: {
          type: 'string',
          enum: [
            'black', 'grey', 'light-violet', 'violet', 'blue', 'light-blue',
            'yellow', 'orange', 'green', 'light-green', 'light-red', 'red', 'white',
          ],
          description: 'Shape color (default: black)',
        },
        fill: {
          type: 'string',
          enum: ['none', 'semi', 'solid', 'pattern'],
          description: 'Fill style (default: solid)',
        },
        label: { type: 'string', description: 'Alias for text' },
      },
      required: ['type'],
    },
  },
  {
    name: 'create_shapes',
    description:
      'Batch create multiple shapes at once. Accepts an array of shape definitions (same params as create_shape).',
    parameters: {
      type: 'object',
      properties: {
        shapes: {
          type: 'array',
          description: 'Array of shape definitions',
          items: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                enum: ['geo', 'text', 'note', 'frame'],
                description: 'The shape type',
              },
              x: { type: 'number', description: 'X position (default: 0)' },
              y: { type: 'number', description: 'Y position (default: 0)' },
              width: { type: 'number', description: 'Width (default: 200)' },
              height: { type: 'number', description: 'Height (default: 200)' },
              text: { type: 'string', description: 'Text content' },
              geo: { type: 'string', description: 'Geo shape type (for type=geo)' },
              color: { type: 'string', description: 'Shape color' },
              fill: {
                type: 'string',
                enum: ['none', 'semi', 'solid', 'pattern'],
                description: 'Fill style',
              },
            },
            required: ['type'],
          },
        },
      },
      required: ['shapes'],
    },
  },
  {
    name: 'create_connection',
    description:
      'Create an arrow connecting two shapes. The arrow will bind to the specified shapes.',
    parameters: {
      type: 'object',
      properties: {
        fromShapeId: {
          type: 'string',
          description: 'ID of the shape where the arrow starts',
        },
        toShapeId: {
          type: 'string',
          description: 'ID of the shape where the arrow ends',
        },
        text: { type: 'string', description: 'Optional label text on the arrow' },
        color: {
          type: 'string',
          enum: [
            'black', 'grey', 'light-violet', 'violet', 'blue', 'light-blue',
            'yellow', 'orange', 'green', 'light-green', 'light-red', 'red', 'white',
          ],
          description: 'Arrow color (default: black)',
        },
        arrowheadStart: {
          type: 'string',
          enum: ['none', 'arrow', 'triangle', 'square', 'dot', 'diamond', 'inverted', 'bar', 'pipe'],
          description: 'Start arrowhead style (default: none)',
        },
        arrowheadEnd: {
          type: 'string',
          enum: ['none', 'arrow', 'triangle', 'square', 'dot', 'diamond', 'inverted', 'bar', 'pipe'],
          description: 'End arrowhead style (default: arrow)',
        },
      },
      required: ['fromShapeId', 'toShapeId'],
    },
  },
  {
    name: 'update_shapes',
    description:
      'Modify existing shapes — change position, size, text, color, or style properties.',
    parameters: {
      type: 'object',
      properties: {
        updates: {
          type: 'array',
          description: 'Array of updates, each with an id and properties to change',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', description: 'Shape ID to update' },
              x: { type: 'number', description: 'New X position' },
              y: { type: 'number', description: 'New Y position' },
              width: { type: 'number', description: 'New width (sets props.w)' },
              height: { type: 'number', description: 'New height (sets props.h)' },
              text: { type: 'string', description: 'New text content' },
              color: { type: 'string', description: 'New color' },
              fill: {
                type: 'string',
                enum: ['none', 'semi', 'solid', 'pattern'],
                description: 'Fill style',
              },
              opacity: { type: 'number', description: 'Opacity (0-1)' },
            },
            required: ['id'],
          },
        },
      },
      required: ['updates'],
    },
  },
  {
    name: 'delete_shapes',
    description: 'Delete shapes by their IDs.',
    parameters: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Shape IDs to delete',
        },
      },
      required: ['ids'],
    },
  },
  {
    name: 'select_shapes',
    description: 'Select shapes by ID, select all shapes, or clear the selection.',
    parameters: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Shape IDs to select. Omit to select all or none.',
        },
        mode: {
          type: 'string',
          enum: ['set', 'all', 'none'],
          description:
            'Selection mode: "set" (select specific ids, default), "all" (select all), "none" (clear selection)',
        },
      },
      required: [],
    },
  },
  {
    name: 'group_shapes',
    description: 'Group multiple shapes together into a group.',
    parameters: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Shape IDs to group together',
        },
      },
      required: ['ids'],
    },
  },
  {
    name: 'ungroup_shapes',
    description: 'Ungroup a group shape, releasing its children.',
    parameters: {
      type: 'object',
      properties: {
        groupId: {
          type: 'string',
          description: 'ID of the group to ungroup',
        },
      },
      required: ['groupId'],
    },
  },
  {
    name: 'align_shapes',
    description:
      'Align shapes along an axis (left, center-horizontal, right, top, center-vertical, bottom).',
    parameters: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Shape IDs to align',
        },
        alignment: {
          type: 'string',
          enum: ['left', 'center-horizontal', 'right', 'top', 'center-vertical', 'bottom'],
          description: 'Alignment direction',
        },
      },
      required: ['ids', 'alignment'],
    },
  },
  {
    name: 'distribute_shapes',
    description: 'Distribute shapes evenly along an axis (horizontal or vertical).',
    parameters: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Shape IDs to distribute',
        },
        axis: {
          type: 'string',
          enum: ['horizontal', 'vertical'],
          description: 'Distribution axis',
        },
      },
      required: ['ids', 'axis'],
    },
  },
  {
    name: 'export_canvas',
    description: 'Export the canvas or specific shapes as SVG, PNG, or JSON.',
    parameters: {
      type: 'object',
      properties: {
        format: {
          type: 'string',
          enum: ['svg', 'png', 'json'],
          description: 'Export format',
        },
        ids: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Specific shape IDs to export. If omitted, exports all shapes on current page.',
        },
      },
      required: ['format'],
    },
  },
  {
    name: 'validate_layout',
    description:
      'Check the current canvas for layout issues: overlapping shapes, text overflow, inconsistent alignment, tight spacing. Returns a list of issues to fix. Call this AFTER creating shapes to verify quality.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'zoom_to_content',
    description:
      'Zoom and pan the viewport to fit all shapes on the current page. Call this after creating a diagram so the user can see everything.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'undo',
    description: 'Undo the last action on the canvas.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'redo',
    description: 'Redo the last undone action on the canvas.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'draw_freehand',
    description:
      'Draw a freehand stroke on the canvas. Provide a list of waypoints (x, y coordinates) and the tool will interpolate smooth curves between them. Use this for illustrations, annotations, underlines, circles, or any organic/hand-drawn content.',
    parameters: {
      type: 'object',
      properties: {
        points: {
          type: 'array',
          description:
            'Waypoints for the stroke. Provide 2-30 points; the tool interpolates between them.',
          items: {
            type: 'object',
            properties: {
              x: { type: 'number', description: 'X coordinate' },
              y: { type: 'number', description: 'Y coordinate' },
            },
            required: ['x', 'y'],
          },
        },
        color: {
          type: 'string',
          enum: [
            'black', 'grey', 'light-violet', 'violet', 'blue', 'light-blue',
            'yellow', 'orange', 'green', 'light-green', 'light-red', 'red', 'white',
          ],
          description: 'Stroke color (default: black)',
        },
        size: {
          type: 'string',
          enum: ['s', 'm', 'l', 'xl'],
          description: 'Stroke thickness (default: s)',
        },
        style: {
          type: 'string',
          enum: ['smooth', 'straight'],
          description: 'Interpolation style: smooth (curves) or straight (linear). Default: smooth',
        },
        closed: {
          type: 'boolean',
          description: 'Close the path (connect last point to first). Default: false',
        },
        fill: {
          type: 'string',
          enum: ['none', 'semi', 'solid', 'pattern'],
          description: 'Fill style for closed shapes (default: none)',
        },
      },
      required: ['points'],
    },
  },
  {
    name: 'capture_screenshot',
    description:
      'Capture a screenshot of the current canvas as a JPEG image. Returns a base64 data URL. Use this to see what the canvas looks like after making changes, or to verify a diagram visually.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'generate_storyboard_images',
    description:
      'Generate one or more storyboard panel images from prompts, save them as server-hosted canvas assets, and place them on the tldraw canvas. Use this for visual storyboards, shot concepts, cinematic panels, or image-backed scene beats.',
    timeoutMs: 180_000,
    parameters: {
      type: 'object',
      properties: {
        panels: {
          type: 'array',
          description: 'Storyboard panels to generate and place on the canvas.',
          minItems: 1,
          maxItems: 6,
          items: {
            type: 'object',
            properties: {
              prompt: {
                type: 'string',
                description: 'Visual prompt for this panel image.',
              },
              caption: {
                type: 'string',
                description: 'Optional caption to place below the generated image.',
              },
              x: { type: 'number', description: 'Canvas X position for the image.' },
              y: { type: 'number', description: 'Canvas Y position for the image.' },
              width: { type: 'number', description: 'Displayed image width on the canvas.' },
              height: { type: 'number', description: 'Displayed image height on the canvas.' },
              shotType: {
                type: 'string',
                description: 'Optional shot type, such as close-up, wide shot, insert, or over-the-shoulder.',
              },
              cameraAngle: {
                type: 'string',
                description: 'Optional camera angle, such as low angle, eye level, overhead, or dutch angle.',
              },
              mood: {
                type: 'string',
                description: 'Optional mood or lighting direction.',
              },
            },
            required: ['prompt', 'x', 'y'],
          },
        },
        stylePrompt: {
          type: 'string',
          description: 'Shared visual style for all generated panels.',
        },
        aspectRatio: {
          type: 'string',
          enum: ['1:1', '4:3', '16:9', '9:16'],
          description: 'Image aspect ratio. Default: 16:9.',
        },
        quality: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'auto'],
          description: 'Image generation quality. Default: auto.',
        },
      },
      required: ['panels'],
    },
  },
]
