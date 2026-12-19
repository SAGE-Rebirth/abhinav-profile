import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { DISTRICTS } from './lib/districts.ts';

/** A file here is the owner's approval: no file, no building. */
export const collections = {
  projects: defineCollection({
    loader: glob({ pattern: '*.json', base: './src/data/projects' }),
    schema: z.strictObject({
      repo: z.string().regex(/^[\w.-]+$/),
      title: z.string().min(1).max(40),
      /** The first domain decides the street, unless `district` names another. */
      domains: z.array(z.enum(['devops', 'cloud', 'ai'])).min(1),
      district: z.enum(DISTRICTS).optional(),
      tools: z.array(z.string().min(1)).max(8),
    }),
  }),
};
