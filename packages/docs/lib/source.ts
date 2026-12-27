import { loader } from 'fumadocs-core/source'
import { pageSchema } from 'fumadocs-core/source/schema'
import { defineDocs } from 'fumadocs-mdx/macro'
import { z } from 'zod'

import { i18n } from './i18n'

const docs = defineDocs({
  dir: 'content',
  docs: {
    schema: pageSchema.extend({
      links: z
        .object({
          doc: z.string().optional(),
          api: z.string().optional(),
        })
        .optional(),
      components: z.array(z.string()).optional(),
      motion: z.boolean().optional(),
    }),
  },
})

export const source = loader(docs.toFumadocsSource(), {
  baseUrl: '/docs',
  i18n,
})

export function getPageImage(page: (typeof source)['$inferPage']) {
  const segments = [...page.slugs, 'image.png']

  return {
    segments,
    url: `/og/docs/${segments.join('/')}`,
  }
}
