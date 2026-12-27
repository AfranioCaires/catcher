import rehypeShiki from '@shikijs/rehype'
import { rehypeToc } from 'fumadocs-core/mdx-plugins'
import { defineConfig } from 'fumadocs-mdx/config'
import { getSingletonHighlighter } from 'shiki'

import { plainTransformers } from '@/lib/shiki-transformers'

import rehypeCodeStyleFilter from './lib/rehype-code-style-filter'
import remarkTitledCode from './lib/remark-titled-code'

export default defineConfig({
  mdxOptions: {
    rehypeCodeOptions: false,
    remarkPlugins: [remarkTitledCode],
    rehypePlugins: [
      rehypeToc,
      [
        rehypeShiki,
        {
          getHighlighter: () =>
            getSingletonHighlighter({
              themes: ['github-light', 'github-dark'],
              langs: [
                'tsx',
                'jsx',
                'css',
                'bash',
                'json',
                'typescript',
                'javascript',
                'markdown',
                'md',
              ],
            }),
          themes: {
            dark: 'github-dark',
            light: 'github-light',
          },
          defaultColor: false,
          transformers: plainTransformers,
          defaultLang: 'tsx',
          inline: 'tailing-curly-colon',
        },
      ],
      rehypeCodeStyleFilter,
    ],
  },
})
