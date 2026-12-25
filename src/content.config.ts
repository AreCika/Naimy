import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      order: z.number(),
      summary: z.string(),
      intro: z.string(),
      scope: z.string(),
      tag: z.string(),
      short: z.string().optional(),
      lift: z.array(z.string()),
      pictures: z.array(image()),
      screenAlt: z.string(),
      cover: image(),
      coverAlt: z.string(),
    }),
});

export const collections = { projects };
