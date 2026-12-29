import { z } from 'zod';
import { ASSIST_ACTIONS, LIMITS } from '../../shared/types';

/** PostgreSQL text cannot store NUL, and it would otherwise surface as a server error. */
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((s) => !s.includes('\0'), 'Contains an unsupported character');

export const TagName = z
  .string()
  .transform((s) => s.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(1)
      .max(LIMITS.tag)
      .regex(/^[\p{L}\p{N}][\p{L}\p{N} _/+.-]*$/u, 'Use letters, numbers, spaces and - _ / + .')
  );

const Tags = z.array(TagName).max(LIMITS.tagsPerNote);
const Priority = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);

export const NoteId = z.uuid();

export const CreateNote = z.strictObject({
  title: text(LIMITS.title).default(''),
  body: text(LIMITS.body).default(''),
  tags: Tags.default([]),
});

export const UpdateNote = z.strictObject({
  revision: z.int().positive(),
  title: text(LIMITS.title).optional(),
  body: text(LIMITS.body).optional(),
  priority: Priority.optional(),
  pinned: z.boolean().optional(),
  tags: Tags.optional(),
  summary: text(400).optional(),
});

export const Question = z.strictObject({ question: text(LIMITS.question).pipe(z.string().trim().min(1)) });
export const SearchQuery = z.object({ q: text(200).pipe(z.string().trim().min(1)) });

export const TimeZone = z.object({
  tz: z
    .string()
    .max(64)
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'Unknown time zone'),
});

export const TaskChange = z.strictObject({ line: z.int().min(0), text: text(LIMITS.body), done: z.boolean() });

export const AssistRequest = z.strictObject({
  action: z.enum(ASSIST_ACTIONS),
  title: text(LIMITS.title),
  text: text(LIMITS.assist).refine((s) => s.trim() !== '', 'Write something first'),
});
