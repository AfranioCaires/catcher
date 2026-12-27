import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Root } from 'mdast'
import { visit } from 'unist-util-visit'

/**
 * Renders fenced code with a title as a `CodeBlock`.
 * MDX removes indentation from multi-line `code={...}` props; fenced code keeps it.
 * `files="a.md,b.md"` shows files of the repository, so they are not copied into the page.
 */
export default function remarkTitledCode() {
  return (tree: Root) => {
    visit(tree, 'code', (node, index, parent) => {
      const filename = node.meta?.match(/title="([^"]+)"/)?.[1]
      if (!filename || !parent || index === undefined) return

      const files = node.meta?.match(/files="([^"]+)"/)?.[1]
      const code = files
        ? files
            .split(',')
            .map((file) => readFileSync(join(process.cwd(), '../..', file), 'utf8').trim())
            .join('\n\n')
        : node.value
      const props = { filename, language: node.lang ?? 'tsx', code }
      parent.children[index] = {
        type: 'mdxJsxFlowElement',
        name: 'CodeBlock',
        attributes: Object.entries(props).map(([name, value]) => ({
          type: 'mdxJsxAttribute',
          name,
          value,
        })),
        children: [],
      } as unknown as (typeof parent.children)[number]
    })
  }
}
