import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import { z } from 'zod';

export class AIProviderNotConfiguredError extends Error {
  public readonly code = 'AI_PROVIDER_NOT_CONFIGURED';
  constructor(message: string) {
    super(message);
    this.name = 'AIProviderNotConfiguredError';
  }
}

export class AIProviderRequestError extends Error {
  public readonly code = 'AI_PROVIDER_ERROR';
  public readonly upstreamStatus?: number;
  constructor(message: string, upstreamStatus?: number) {
    super(message);
    this.name = 'AIProviderRequestError';
    this.upstreamStatus = upstreamStatus;
  }
}

function sanitizeProviderError(err: unknown, providerName: string): AIProviderRequestError {
  if (err instanceof AIProviderRequestError) return err;
  const anyErr = err as { status?: number; code?: string; message?: string };
  const rawMsg = anyErr?.message || String(err);
  const redacted = rawMsg.replace(/sk-[A-Za-z0-9_-]{6,}/g, 'sk-***').replace(/AIza[A-Za-z0-9_-]{6,}/g, 'AIza***');
  const status = typeof anyErr?.status === 'number' ? anyErr.status : undefined;
  return new AIProviderRequestError(
    `${providerName} request failed${status ? ` (${status})` : ''}: ${redacted}`,
    status
  );
}

export interface LLMCompletionResult<T = string> {
  data: T;
  tokensUsed: number;
  provider: string;
  model: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface LLMProvider {
  readonly providerName: string;
  readonly modelName: string;
  generateStructured<T>(params: {
    schema: z.ZodType<T>;
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
  }): Promise<LLMCompletionResult<T>>;
  streamChat(params: {
    systemPrompt: string;
    history: ChatTurn[];
    onChunk: (delta: string) => void;
  }): Promise<{ fullText: string; tokensUsed: number }>;
}

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return raw.slice(firstBrace, lastBrace + 1);
  }
  return raw.trim();
}

export class GeminiLLMProvider implements LLMProvider {
  public readonly providerName = 'gemini';
  public readonly modelName: string;
  private client: GoogleGenerativeAI;

  constructor(apiKey: string, modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash') {
    this.client = new GoogleGenerativeAI(apiKey);
    this.modelName = modelName;
  }

  async generateStructured<T>(params: {
    schema: z.ZodType<T>;
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
  }): Promise<LLMCompletionResult<T>> {
    try {
      const model = this.client.getGenerativeModel({
        model: this.modelName,
        systemInstruction: params.systemPrompt,
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: params.temperature ?? 0.2,
        },
      });

      const result = await model.generateContent(params.userPrompt);
      const text = result.response.text();
      const tokensUsed = result.response.usageMetadata?.totalTokenCount ?? 0;
      const parsedJson = JSON.parse(extractJsonBlock(text));
      const validated = params.schema.parse(parsedJson);

      return {
        data: validated,
        tokensUsed,
        provider: this.providerName,
        model: this.modelName,
      };
    } catch (err) {
      throw sanitizeProviderError(err, 'Gemini');
    }
  }

  async streamChat(params: {
    systemPrompt: string;
    history: ChatTurn[];
    onChunk: (delta: string) => void;
  }): Promise<{ fullText: string; tokensUsed: number }> {
    try {
      const model = this.client.getGenerativeModel({
        model: this.modelName,
        systemInstruction: params.systemPrompt,
      });

      const contents = params.history
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        }));

      const streamRes = await model.generateContentStream({ contents });
      let fullText = '';
      for await (const chunk of streamRes.stream) {
        const delta = chunk.text();
        if (delta) {
          fullText += delta;
          params.onChunk(delta);
        }
      }
      const finalResp = await streamRes.response;
      const tokensUsed = finalResp.usageMetadata?.totalTokenCount ?? Math.ceil(fullText.length / 4);
      return { fullText, tokensUsed };
    } catch (err) {
      throw sanitizeProviderError(err, 'Gemini');
    }
  }
}

export class OpenAICompatibleProvider implements LLMProvider {
  public readonly providerName = 'openai';
  public readonly modelName: string;
  private client: OpenAI;

  constructor(
    apiKey: string,
    modelName = process.env.OPENAI_MODEL || 'gpt-4o-mini',
    baseURL = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
  ) {
    this.client = new OpenAI({ apiKey, baseURL });
    this.modelName = modelName;
  }

  async generateStructured<T>(params: {
    schema: z.ZodType<T>;
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
  }): Promise<LLMCompletionResult<T>> {
    try {
      const completion = await this.client.chat.completions.create({
        model: this.modelName,
        temperature: params.temperature ?? 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `${params.systemPrompt}\nAlways reply with valid JSON.` },
          { role: 'user', content: params.userPrompt },
        ],
      });

      const raw = completion.choices[0]?.message?.content ?? '{}';
      const parsedJson = JSON.parse(extractJsonBlock(raw));
      const validated = params.schema.parse(parsedJson);

      return {
        data: validated,
        tokensUsed: completion.usage?.total_tokens ?? 0,
        provider: this.providerName,
        model: this.modelName,
      };
    } catch (err) {
      throw sanitizeProviderError(err, 'OpenAI');
    }
  }

  async streamChat(params: {
    systemPrompt: string;
    history: ChatTurn[];
    onChunk: (delta: string) => void;
  }): Promise<{ fullText: string; tokensUsed: number }> {
    try {
      const stream = await this.client.chat.completions.create({
        model: this.modelName,
        stream: true,
        stream_options: { include_usage: true },
        messages: [
          { role: 'system', content: params.systemPrompt },
          ...params.history.filter((h) => h.role !== 'system'),
        ],
      });

      let fullText = '';
      let tokensUsed = 0;
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content ?? '';
        if (delta) {
          fullText += delta;
          params.onChunk(delta);
        }
        if (chunk.usage?.total_tokens) {
          tokensUsed = chunk.usage.total_tokens;
        }
      }

      return {
        fullText,
        tokensUsed: tokensUsed || Math.ceil(fullText.length / 4),
      };
    } catch (err) {
      throw sanitizeProviderError(err, 'OpenAI');
    }
  }
}

export function getLLMProvider(): LLMProvider {
  const preferred = (process.env.AI_PROVIDER || '').toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (preferred === 'gemini' && geminiKey) {
    return new GeminiLLMProvider(geminiKey);
  }
  if (preferred === 'openai' && openaiKey) {
    return new OpenAICompatibleProvider(openaiKey);
  }
  if (geminiKey) {
    return new GeminiLLMProvider(geminiKey);
  }
  if (openaiKey) {
    return new OpenAICompatibleProvider(openaiKey);
  }

  throw new AIProviderNotConfiguredError(
    'No AI provider API key is configured. Set GEMINI_API_KEY or OPENAI_API_KEY in .env to enable AI agents.'
  );
}
