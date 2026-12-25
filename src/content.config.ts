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
      screen: image(),
      screenAlt: z.string(),
      cover: image(),
      coverAlt: z.string(),
      linkLabel: z.string(),
    }),
});

export const collections = { projects };
