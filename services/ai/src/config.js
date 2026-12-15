import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    CORS_ORIGIN: z.string().default('*'),
    BANKING_API_URL: z.string().url().default('http://api:4000'),
    KNOWLEDGE_BASE_DIR: z.string().default('/app/knowledge-base'),

    AI_PROVIDER: z.enum(['local', 'openai', 'ollama']).default('local'),
    RAG_TOP_K: z.coerce.number().int().min(1).max(10).default(4),
    RAG_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.1),

    OPENAI_API_KEY: z.string().optional(),
    OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
    OPENAI_CHAT_MODEL: z.string().default('gpt-4o-mini'),
    OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),

    OLLAMA_URL: z.string().url().default('http://ollama:11434'),
    OLLAMA_CHAT_MODEL: z.string().default('llama3.2'),
    OLLAMA_EMBEDDING_MODEL: z.string().default('nomic-embed-text'),
  })
  .superRefine((env, ctx) => {
    if (env.AI_PROVIDER === 'openai' && !env.OPENAI_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['OPENAI_API_KEY'],
        message: 'is required when AI_PROVIDER=openai',
      });
    }
  });

/**
 * @typedef {ReturnType<typeof loadConfig>} AiConfig
 */
export function loadConfig(env = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n${issues.join('\n')}`);
  }
  const c = parsed.data;

  return Object.freeze({
    env: c.NODE_ENV,
    port: c.PORT,
    logLevel: c.LOG_LEVEL,
    databaseUrl: c.DATABASE_URL,
    jwt: { secret: c.JWT_SECRET },
    corsOrigin: c.CORS_ORIGIN === '*' ? true : c.CORS_ORIGIN.split(',').map((o) => o.trim()),
    bankingApiUrl: c.BANKING_API_URL,
    knowledgeBaseDir: c.KNOWLEDGE_BASE_DIR,
    provider: c.AI_PROVIDER,
    rag: { topK: c.RAG_TOP_K, minScore: c.RAG_MIN_SCORE },
    openai: {
      apiKey: c.OPENAI_API_KEY,
      baseUrl: c.OPENAI_BASE_URL,
      chatModel: c.OPENAI_CHAT_MODEL,
      embeddingModel: c.OPENAI_EMBEDDING_MODEL,
    },
    ollama: {
      baseUrl: c.OLLAMA_URL,
      chatModel: c.OLLAMA_CHAT_MODEL,
      embeddingModel: c.OLLAMA_EMBEDDING_MODEL,
    },
  });
}
