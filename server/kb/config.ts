import { z } from 'zod';

const Env = z.object({
  /** Local development can point at its own schema so it never fights the deployed app over ownership. */
  KB_SCHEMA: z
    .string()
    .regex(/^[a-z_][a-z0-9_]{0,40}$/)
    .default('kb'),
  DATABRICKS_CHAT_ENDPOINT: z.string().regex(/^[\w.-]+$/),
  DATABRICKS_EMBEDDING_ENDPOINT: z
    .string()
    .regex(/^[\w.-]+$/)
    .default('databricks-gte-large-en'),
});

export interface KbConfig {
  schema: string;
  chatEndpoint: string;
  embeddingEndpoint: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): KbConfig {
  const parsed = Env.parse(env);
  return {
    schema: parsed.KB_SCHEMA,
    chatEndpoint: parsed.DATABRICKS_CHAT_ENDPOINT,
    embeddingEndpoint: parsed.DATABRICKS_EMBEDDING_ENDPOINT,
  };
}

/** Must match the embedding model. databricks-gte-large-en returns 1024 dimensions. */
export const EMBEDDING_DIMENSIONS = 1024;
