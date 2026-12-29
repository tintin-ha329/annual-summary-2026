import { config } from './config.mjs';
import { AppError } from './errors.mjs';
import {
  buildFullMessages,
  buildLetterMessages,
  buildSectionMessages,
  maxTokensFor,
} from './prompts.mjs';
import { sanitizeFull, sanitizeLetter, sanitizeSection } from './sanitize.mjs';
import { mockFull, mockLetterPolish, mockSection } from './mock.mjs';
import { extractionMessages, verifiedQuotes, writingMessages } from './facts.mjs';

function logEvent(event) {
  // Never log prompts, content, photo descriptions, or IP addresses.
  console.log(JSON.stringify(event));
}

function parseModelJson(content) {
  if (content && typeof content === 'object' && !Array.isArray(content)) return content;
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('');
    return parseModelJson(joined);
  }
  if (typeof content !== 'string' || !content.trim()) {
    throw new AppError('AI_BAD_OUTPUT', 502, 'AI 返回的内容格式不完整，请再试一次。');
  }
  let s = content.trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) s = s.slice(start, end + 1);
  try {
    return JSON.parse(s);
  } catch {
    throw new AppError('AI_BAD_OUTPUT', 502, 'AI 返回的内容格式不完整，请再试一次。');
  }
}

function extractContent(data) {
  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  return { content, finishReason: choice?.finish_reason };
}

async function callModel({ messages, maxTokens, temperature, kind }) {
  if (!config.ai.apiKey) {
    throw new AppError(
      'AI_NOT_CONFIGURED',
      503,
      'AI 服务尚未配置，暂时无法生成。你的内容仍然保留在本机，请稍后再试。',
    );
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);
  let response;
  try {
    response = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: config.ai.model,
        messages,
        temperature,
        max_tokens: maxTokens,
        // DeepSeek's current chat models enable thinking by default. This site
        // only needs fast, predictable JSON prose, so keep thinking off.
        thinking: { type: 'disabled' },
        response_format: { type: 'json_object' },
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    const aborted =
      controller.signal.aborted ||
      error?.name === 'AbortError' ||
      error?.name === 'TimeoutError' ||
      error?.cause?.name === 'AbortError';
    logEvent({
      event: 'ai_error',
      kind,
      model: config.ai.model,
      reason: aborted ? 'timeout' : 'network',
      durationMs: Date.now() - startedAt,
    });
    if (aborted) {
      throw new AppError(
        'AI_TIMEOUT',
        504,
        'AI 生成超时了，你的内容仍然保留在本机，请稍后再试一次。',
      );
    }
    throw new AppError('AI_UPSTREAM', 502, 'AI 服务暂时不可用，请稍后再试。');
  }
  clearTimeout(timer);

  const durationMs = Date.now() - startedAt;
  if (!response.ok) {
    let errorCode = '';
    let requestId = '';
    try {
      const body = await response.json();
      errorCode = String(body?.error?.code || body?.error?.type || '').slice(0, 60);
      requestId = String(body?.error?.request_id || response.headers.get('x-request-id') || '').slice(0, 80);
    } catch {
      // Ignore unreadable error bodies; never log their contents.
    }
    logEvent({
      event: 'ai_error',
      kind,
      model: config.ai.model,
      status: response.status,
      errorCode,
      requestId,
      durationMs,
    });
    if (response.status === 401 || response.status === 403) {
      throw new AppError(
        'AI_CONFIG',
        503,
        'AI 服务配置有误，请联系站点维护者。你的内容仍然保留在本机。',
      );
    }
    if (response.status === 429) {
      throw new AppError('AI_BUSY', 503, 'AI 服务现在有点忙，请稍后再试一次。');
    }
    throw new AppError('AI_UPSTREAM', 502, 'AI 服务暂时不可用，请稍后再试。');
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new AppError('AI_UPSTREAM', 502, 'AI 服务返回了无法识别的内容，请稍后再试。');
  }

  const { content, finishReason } = extractContent(data);
  const usage = data?.usage || {};
  logEvent({
    event: 'ai_call',
    kind,
    model: config.ai.model,
    durationMs,
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
    finishReason,
    mock: false,
  });

  if (finishReason === 'length') {
    // The JSON is very likely truncated. Give a clearer message than a parse failure.
    try {
      return parseModelJson(content);
    } catch {
      throw new AppError(
        'AI_TRUNCATED',
        502,
        'AI 写得太长被截断了，请再试一次，或把篇幅选短一点。',
      );
    }
  }
  return parseModelJson(content);
}

// The comparison runner opts into this branch. Normal generation remains a single call.
export async function extractFacts(input) {
  const raw = await callModel({
    messages: extractionMessages(input), maxTokens: 2400, temperature: 0, kind: 'extract',
  });
  return verifiedQuotes(input, raw);
}

export async function generateFull({ input, style, facts }) {
  let raw;
  if (config.ai.mock) {
    const startedAt = Date.now();
    raw = await mockFull({ input, style, delayMs: config.mockDelayMs });
    logEvent({
      event: 'ai_call',
      kind: 'full',
      model: 'mock',
      durationMs: Date.now() - startedAt,
      mock: true,
    });
  } else {
    raw = await callModel({
      messages: facts ? writingMessages(input, style, facts) : buildFullMessages({ input, style }),
      maxTokens: maxTokensFor(style.length),
      temperature: 1.0,
      kind: 'full',
    });
  }
  return sanitizeFull(
    raw,
    input.photos.map((photo) => photo.id),
  );
}

export async function generateSection({ target, style, revision }) {
  let raw;
  if (config.ai.mock) {
    const startedAt = Date.now();
    raw = await mockSection({ target, delayMs: config.mockDelayMs, revision });
    logEvent({
      event: 'ai_call',
      kind: 'section',
      model: 'mock',
      durationMs: Date.now() - startedAt,
      mock: true,
    });
  } else {
    raw = await callModel({
      messages: buildSectionMessages({ target, style, revision }),
      maxTokens: 1600,
      temperature: revision ? (revision.kind === 'keep_voice' ? 0.4 : 0.65) : 0.95,
      kind: 'section',
    });
  }
  return sanitizeSection(raw);
}

export async function generateLetterPolish({ text }) {
  let raw;
  if (config.ai.mock) {
    const startedAt = Date.now();
    raw = await mockLetterPolish({ text, delayMs: config.mockDelayMs });
    logEvent({
      event: 'ai_call',
      kind: 'letter',
      model: 'mock',
      durationMs: Date.now() - startedAt,
      mock: true,
    });
  } else {
    raw = await callModel({
      messages: buildLetterMessages({ text }),
      maxTokens: 5000,
      temperature: 0.45,
      kind: 'letter',
    });
  }
  return sanitizeLetter(raw);
}
