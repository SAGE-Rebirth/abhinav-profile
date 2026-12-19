import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** A file here is the owner's approval: no file, no building. */
export const collections = {
  projects: defineCollection({
    loader: glob({ pattern: '*.json', base: './src/data/projects' }),
    schema: z.strictObject({
      repo: z.string().regex(/^[\w.-]+$/),
      title: z.string().min(1).max(40),
      /** The first domain decides the building's style. */
      domains: z.array(z.enum(['devops', 'cloud', 'ai'])).min(1),
      tools: z.array(z.string().min(1)).max(8),
    }),
  }),
};
