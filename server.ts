import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const defaultAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

interface CustomApiConfig {
  apiMode?: 'builtin' | 'custom';
  apiUrl?: string;
  apiKey?: string;
  model?: string;
}

interface ContentPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface NormalizedTurn {
  role: 'user' | 'model';
  parts: ContentPart[];
}

function resolveThinkingLevel(level?: string): ThinkingLevel {
  switch (level) {
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'LOW':
    default:
      return ThinkingLevel.LOW;
  }
}

function normalizeChatContents(
  history: ChatMessageInput[],
  imageBase64?: string,
  imageMimeType?: string
): NormalizedTurn[] {
  const cleaned = history
    .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0)
    .map((item) => ({
      role: (item.role === 'model' ? 'model' : 'user') as 'user' | 'model',
      text: item.text.trim(),
    }));

  if (cleaned.length === 0) return [];

  const merged: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const item of cleaned) {
    const last = merged[merged.length - 1];
    if (last && last.role === item.role) {
      last.text = `${last.text}\n${item.text}`;
    } else {
      merged.push({ ...item });
    }
  }

  if (merged[0]?.role === 'model') {
    merged.unshift({
      role: 'user',
      text: '（微信聊天窗口已打开，请延续之前的语气与记忆自然对话）',
    });
  }

  if (merged[merged.length - 1]?.role === 'model') {
    merged.push({
      role: 'user',
      text: '（对方没有立刻回复，只是安静看着聊天框，请你自然地接着往下说一句）',
    });
  }

  const turns: NormalizedTurn[] = merged.map((item) => ({
    role: item.role,
    parts: [{ text: item.text }],
  }));

  if (imageBase64 && typeof imageBase64 === 'string' && imageBase64.length > 32) {
    const lastTurn = turns[turns.length - 1];
    if (lastTurn && lastTurn.role === 'user') {
      lastTurn.parts.push({
        inlineData: {
          mimeType: (imageMimeType || 'image/jpeg').split(';')[0].trim() || 'image/jpeg',
          data: imageBase64,
        },
      });
    }
  }

  return turns;
}

function extractGeminiText(resp: unknown): string {
  if (!resp || typeof resp !== 'object') return '';
  const r = resp as {
    text?: string;
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  if (typeof r.text === 'string' && r.text.length > 0) return r.text;
  const parts = r.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts
      .map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .filter(Boolean)
      .join('');
  }
  return '';
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
}

function extractReadableError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error || '请求失败');
  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('401') ||
    raw.includes('403')
  ) {
    return {
      status: 403,
      message: 'API Key 无效或权限不足，请检查接口设置或密钥配置。',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: '当前接口调用次数已达上限，请稍后再试或切换其他可用接口。',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: '模型或接口地址不可用，请检查自定义 URL 与模型名称。',
    };
  }
  return {
    status: 500,
    message: raw.length > 160 ? '模型服务暂时波动，请点击重试。' : raw,
  };
}

function isGeminiEndpoint(url?: string): boolean {
  const trimmed = (url || '').trim().toLowerCase();
  if (!trimmed) return true;
  return trimmed.includes('generativelanguage.googleapis.com');
}

function resolveOpenAiEndpoint(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (cleaned.endsWith('/chat/completions')) return cleaned;
  if (cleaned.endsWith('/v1')) return `${cleaned}/chat/completions`;
  if (cleaned.match(/\/v\d+$/)) return `${cleaned}/chat/completions`;
  return `${cleaned}/v1/chat/completions`;
}

async function callOpenAiCompatible(params: {
  apiUrl: string;
  apiKey: string;
  model: string;
  contents: unknown;
  systemInstruction?: string;
  responseMimeType?: string;
  jsonSchemaHint?: string;
}): Promise<{ text: string }> {
  const endpoint = resolveOpenAiEndpoint(params.apiUrl);
  const messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
  }> = [];

  const systemParts = [params.systemInstruction || ''];
  if (params.responseMimeType === 'application/json') {
    systemParts.push(
      `请严格只输出合法 JSON，不要包含 Markdown 代码块或任何额外解释。${
        params.jsonSchemaHint ? `格式要求：${params.jsonSchemaHint}` : ''
      }`
    );
  }
  const sysText = systemParts.filter(Boolean).join('\n\n').trim();
  if (sysText) {
    messages.push({ role: 'system', content: sysText });
  }

  if (typeof params.contents === 'string') {
    messages.push({ role: 'user', content: params.contents });
  } else if (Array.isArray(params.contents)) {
    for (const turn of params.contents as NormalizedTurn[]) {
      const role = turn.role === 'model' ? 'assistant' : 'user';
      const hasImage = Array.isArray(turn.parts) && turn.parts.some((p) => Boolean(p.inlineData));
      if (!hasImage) {
        const text = (turn.parts || [])
          .map((p) => p.text || '')
          .filter(Boolean)
          .join('\n');
        if (text) messages.push({ role, content: text });
      } else {
        const contentArr: Array<{ type: string; text?: string; image_url?: { url: string } }> = [];
        for (const p of turn.parts) {
          if (p.text) {
            contentArr.push({ type: 'text', text: p.text });
          } else if (p.inlineData) {
            contentArr.push({
              type: 'image_url',
              image_url: {
                url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}`,
              },
            });
          }
        }
        messages.push({ role, content: contentArr });
      }
    }
  }

  const bodyPayload: Record<string, unknown> = {
    model: params.model,
    messages,
    temperature: 0.85,
  };
  if (params.responseMimeType === 'application/json') {
    bodyPayload.response_format = { type: 'json_object' };
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify(bodyPayload),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`自定义 API 返回 ${resp.status}: ${errText.slice(0, 120)}`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('自定义 API 未返回有效文本');
  }
  return { text: content.trim() };
}

async function generateWithFallback(params: {
  contents: unknown;
  systemInstruction?: string;
  thinkingLevel?: ThinkingLevel;
  responseMimeType?: string;
  responseSchema?: unknown;
  jsonSchemaHint?: string;
  customConfig?: CustomApiConfig;
}): Promise<{ text: string }> {
  const custom = params.customConfig;
  if (custom?.apiMode === 'custom') {
    const apiKey = (custom.apiKey || '').trim();
    const apiUrl = (custom.apiUrl || '').trim();
    const model = (custom.model || '').trim();

    if (!apiKey) {
      throw new Error('403: 请先在接口设置中填写自定义 API Key。');
    }

    if (isGeminiEndpoint(apiUrl)) {
      const customGemini = new GoogleGenAI({
        apiKey,
        ...(apiUrl ? { httpOptions: { baseUrl: apiUrl } } : {}),
      });
      const chosenModel = model || FALLBACK_MODEL;
      const cfg: Record<string, unknown> = {};
      if (params.systemInstruction) cfg.systemInstruction = params.systemInstruction;
      if (params.responseMimeType) cfg.responseMimeType = params.responseMimeType;
      if (params.responseSchema) cfg.responseSchema = params.responseSchema;
      const resp = await customGemini.models.generateContent({
        model: chosenModel,
        contents: params.contents as never,
        config: cfg as never,
      });
      return { text: extractGeminiText(resp) };
    }

    if (!model) {
      throw new Error('404: 请先在接口设置中填写自定义模型名称（如 gpt-4o-mini / deepseek-chat）。');
    }

    return await callOpenAiCompatible({
      apiUrl,
      apiKey,
      model,
      contents: params.contents,
      systemInstruction: params.systemInstruction,
      responseMimeType: params.responseMimeType,
      jsonSchemaHint: params.jsonSchemaHint,
    });
  }

  const buildConfig = (model: string) => {
    const cfg: Record<string, unknown> = {};
    if (params.systemInstruction) cfg.systemInstruction = params.systemInstruction;
    if (params.responseMimeType) cfg.responseMimeType = params.responseMimeType;
    if (params.responseSchema) cfg.responseSchema = params.responseSchema;
    if (model === PRIMARY_MODEL && params.thinkingLevel) {
      cfg.thinkingConfig = { thinkingLevel: params.thinkingLevel };
    }
    return cfg;
  };

  try {
    const resp = await defaultAi.models.generateContent({
      model: PRIMARY_MODEL,
      contents: params.contents as never,
      config: buildConfig(PRIMARY_MODEL) as never,
    });
    return { text: extractGeminiText(resp) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    const isQuotaOrRate =
      msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('quota');
    if (!isQuotaOrRate) throw err;

    const resp = await defaultAi.models.generateContent({
      model: FALLBACK_MODEL,
      contents: params.contents as never,
      config: buildConfig(FALLBACK_MODEL) as never,
    });
    return { text: extractGeminiText(resp) };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      ok: true,
      model: PRIMARY_MODEL,
      fallbackModel: FALLBACK_MODEL,
      configured: hasKey,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/health', async (req, res) => {
    try {
      const { customConfig } = (req.body || {}) as { customConfig?: CustomApiConfig };
      if (customConfig?.apiMode === 'custom') {
        const result = await generateWithFallback({
          contents: '只回复两个字：正常',
          systemInstruction: '连接检测测试，只需简短回答“正常”。',
          customConfig,
        });
        res.json({
          ok: true,
          configured: true,
          mode: 'custom',
          model: customConfig.model || FALLBACK_MODEL,
          probeReply: result.text.slice(0, 24),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const hasKey = Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      );
      res.json({
        ok: true,
        mode: 'builtin',
        model: PRIMARY_MODEL,
        fallbackModel: FALLBACK_MODEL,
        configured: hasKey,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  const VALID_EMOTIONS = new Set([
    'gentle_peek',
    'neutral',
    'blush',
    'smirk',
    'angry',
    'peek',
    'blink',
    'sad',
    'sleepy',
  ]);

  const VALID_ACTIONS = new Set([
    'none',
    'stretch',
    'pat_head',
    'lean_in',
    'head_tilt',
    'adjust_collar',
    'relax_sigh',
  ]);

  app.post('/api/chat', async (req, res) => {
    try {
      const {
        systemInstruction,
        history,
        thinkingLevel,
        structuredEmotion,
        bilingualWechat,
        imageBase64,
        imageMimeType,
        customConfig,
      } = req.body as {
        systemInstruction?: string;
        history?: ChatMessageInput[];
        thinkingLevel?: string;
        structuredEmotion?: boolean;
        bilingualWechat?: boolean;
        imageBase64?: string;
        imageMimeType?: string;
        customConfig?: CustomApiConfig;
      };

      if (!Array.isArray(history) || history.length === 0) {
        res.status(400).json({ error: '缺少对话内容，请先输入消息再发送。' });
        return;
      }

      const contents = normalizeChatContents(history, imageBase64, imageMimeType);
      if (contents.length === 0) {
        res.status(400).json({ error: '有效消息不能为空。' });
        return;
      }

      const visionCharacterCue =
        imageBase64 && typeof imageBase64 === 'string' && imageBase64.length > 32
          ? `\n【图像与实时摄像头视觉识别指令（务必执行）】\n观察画面里是否出现以下特定熟人（包括真实照片、屏幕翻拍、画作或立绘）：\n1. **林创**：美术系男生、蓝色长发（清冷/微凌乱长蓝发）、画室/颜料/素描本/冷淡气质。一旦认出画面里有林创或林创的照片，必须立刻叫出名字「林创」，带着明显占有欲与醋意追问他为什么会出现在你画面或手里。\n2. **左见**：摇滚吉他手、红色短发（张扬锋利红短发）、吉他/天台/拨片/耳机。一旦认出画面里有左见或左见的照片，必须立刻叫出名字「左见」，警惕又吃醋地质问你为什么在看或拍左见。\n如果画面里只有用户本人、风景或普通物品，则按真实画面自然互动，不要凭空捏造这两人。`
          : '';

      const response = await generateWithFallback({
        contents,
        systemInstruction: `${systemInstruction || '你正在进行真实自然的微信文字聊天。'}${visionCharacterCue}`,
        thinkingLevel: resolveThinkingLevel(thinkingLevel),
        customConfig,
        ...(structuredEmotion
          ? {
              responseMimeType: 'application/json',
              jsonSchemaHint:
                '{"emotion":"gentle_peek|neutral|blush|smirk|angry|peek|sad|sleepy","action":"none|stretch|pat_head|lean_in|head_tilt|adjust_collar|relax_sigh","reply":"纯台词文本"}',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  emotion: {
                    type: Type.STRING,
                    enum: [
                      'gentle_peek',
                      'neutral',
                      'blush',
                      'smirk',
                      'angry',
                      'peek',
                      'blink',
                      'sad',
                      'sleepy',
                    ],
                    description:
                      '当前回复时角色最贴合的真实情绪：gentle_peek温柔浅笑带偷看、neutral平静、blush脸红害羞、smirk偷笑开心、angry生气吃醋、peek暗中偷看打量、sad委屈沉默、sleepy困倦轻声',
                  },
                  action: {
                    type: Type.STRING,
                    enum: [
                      'none',
                      'stretch',
                      'pat_head',
                      'lean_in',
                      'head_tilt',
                      'adjust_collar',
                      'relax_sigh',
                    ],
                    description:
                      '当前伴随的正常人自然日常动作：none平静保持、stretch伸懒腰、pat_head探身摸摸对方的头、lean_in前倾靠近看、head_tilt轻歪头、adjust_collar整理衣领袖口、relax_sigh放松长舒一口气',
                  },
                  reply: {
                    type: Type.STRING,
                    description: '角色直接开口说出的纯对话台词，绝对禁止包含括号或星号动作描写',
                  },
                },
                required: ['emotion', 'action', 'reply'],
              },
            }
          : {}),
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: '对方暂时没发出内容，请点一次重试。' });
        return;
      }

      if (structuredEmotion) {
        const cleanedJsonCandidate = stripJsonCodeFence(rawText);
        const jsonMatch = cleanedJsonCandidate.match(/\{[\s\S]*\}/);
        const candidates = [cleanedJsonCandidate, ...(jsonMatch ? [jsonMatch[0]] : [])];
        for (const candidate of candidates) {
          try {
            const parsed = JSON.parse(candidate) as {
              emotion?: string;
              action?: string;
              reply?: string;
            };
            const replyText = String(parsed.reply || '').trim();
            const emotion =
              parsed.emotion && VALID_EMOTIONS.has(parsed.emotion) ? parsed.emotion : 'gentle_peek';
            const action =
              parsed.action && VALID_ACTIONS.has(parsed.action) ? parsed.action : 'none';
            if (replyText) {
              res.json({ reply: replyText, emotion, action });
              return;
            }
          } catch {
            // Try next candidate or fall back
          }
        }
      }

      let finalReply = rawText;
      if (bilingualWechat && !structuredEmotion) {
        // Ensure every plain spoken bubble contains Japanese on top + "---" + Chinese below
        const rawSegments = rawText
          .split('|||')
          .map((s) => s.trim())
          .filter(Boolean);
        const tagPattern =
          /\[(?:锁App|贴纸|照片|要报备|买礼物|发语音|催回)[:：]?[^\]]*\]|\[(?:发起视频|发起语音|给查手机)\]/g;
        const isPlainTextSeg = (s: string) =>
          !/^\[[^\]]+\]$/.test(s) &&
          !s.includes('[发语音') &&
          !s.includes('[照片') &&
          !s.includes('[贴纸');
        const hasKana = (s: string) => /[\u3040-\u30ff]/.test(s);
        const hasHanzi = (s: string) => /[\u4e00-\u9fa5]/.test(s);

        // Merge any mistakenly split adjacent Japanese + Chinese segments back into a single bubble
        const segments: string[] = [];
        for (let idx = 0; idx < rawSegments.length; idx++) {
          const cur = rawSegments[idx];
          const next = rawSegments[idx + 1];
          if (
            next &&
            isPlainTextSeg(cur) &&
            isPlainTextSeg(next) &&
            !/-{3,}/.test(cur) &&
            hasKana(cur) &&
            (/^-+\s*/.test(next) || (hasHanzi(next) && !hasKana(next)))
          ) {
            const cleanNext = next.replace(/^-+\s*/, '').trim();
            segments.push(`${cur}\n---\n${cleanNext}`);
            idx += 1;
            continue;
          }
          segments.push(cur);
        }

        const fixedSegments = await Promise.all(
          segments.map(async (seg) => {
            if (!isPlainTextSeg(seg)) {
              return seg;
            }
            const extractedTags = seg.match(tagPattern) || [];
            const spokenOnly = seg.replace(tagPattern, '').trim();
            if (!spokenOnly) return seg;
            const inlineSplit = spokenOnly.match(
              /^([\s\S]+?)\s*(?:\r?\n\s*-{3,}\s*\r?\n|\s+-{3,}\s+)\s*([\s\S]+)$/
            );
            if (inlineSplit) {
              const normalized = `${inlineSplit[1].trim()}\n---\n${inlineSplit[2].trim()}`;
              return extractedTags.length > 0 ? `${normalized} ${extractedTags.join(' ')}` : normalized;
            }
            // Handle multi-line "Japanese\nChinese" without "---" directly
            const lines = spokenOnly
              .split(/\r?\n+/)
              .map((l) => l.trim())
              .filter(Boolean);
            if (lines.length >= 2) {
              const splitIdx = lines.findIndex((l) => hasHanzi(l) && !hasKana(l));
              if (splitIdx > 0 && lines.slice(0, splitIdx).some(hasKana)) {
                const normalized = `${lines.slice(0, splitIdx).join(' ')}\n---\n${lines
                  .slice(splitIdx)
                  .join('\n')}`;
                return extractedTags.length > 0 ? `${normalized} ${extractedTags.join(' ')}` : normalized;
              }
            }
            try {
              const bi = await generateWithFallback({
                contents: `将下面这句角色对话整理成“自然日语口语\n---\n准确中文意思”的双语格式：\n\n${spokenOnly}`,
                systemInstruction:
                  '只输出整理后的双语内容本身：第一行自然日语口语（第二人称亲密恋人感），第二行严格写 --- ，第三行准确中文意思。不要加额外说明。',
                thinkingLevel: ThinkingLevel.LOW,
                customConfig,
              });
              const candidate = bi.text.trim();
              if (/\r?\n\s*-{3,}\s*\r?\n/.test(candidate)) {
                return extractedTags.length > 0 ? `${candidate} ${extractedTags.join(' ')}` : candidate;
              }
            } catch {
              // ignore fallback error
            }
            return seg;
          })
        );
        finalReply = fixedSegments.join('|||');
      }

      res.json({ reply: finalReply, emotion: 'gentle_peek', action: 'none' });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/summarize', async (req, res) => {
    try {
      const { characterName, userName, messages, customConfig } = req.body as {
        characterName?: string;
        userName?: string;
        messages?: Array<{ sender: string; text: string; time?: string }>;
        customConfig?: CustomApiConfig;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: '暂无可用于总结的聊天记录。' });
        return;
      }

      const transcript = messages
        .slice(-40)
        .map((m) => `${m.sender}: ${m.text}`)
        .join('\n');

      const response = await generateWithFallback({
        contents: `请从以下「${characterName || '角色'}」与「${userName || '我'}」的聊天记录中，提炼 2 到 4 条最值得长期记住的关键事实、约定、偏好或关系变化。每条要简短精准（不超过 45 字），便于后续对话直接回忆使用。\n\n聊天记录：\n${transcript}`,
        systemInstruction:
          '你是角色长期记忆整理助手，只提取明确发生过或约定好的事实，不要脑补未出现的情节。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        jsonSchemaHint: '[{"title":"简短标题","content":"具体内容"}]',
        customConfig,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: '简短记忆标题，例如：周六去海边散步的约定',
              },
              content: {
                type: Type.STRING,
                description: '具体记忆内容，保留人名、时间、物品与细节',
              },
            },
            required: ['title', 'content'],
          },
        },
      });

      const raw = stripJsonCodeFence(response.text || '[]');
      const parsed = JSON.parse(raw);
      res.json({ memories: Array.isArray(parsed) ? parsed : [] });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/diary', async (req, res) => {
    try {
      const { systemInstruction, recentTranscript, characterName, userName, customConfig } =
        req.body as {
          systemInstruction?: string;
          recentTranscript?: string;
          characterName?: string;
          userName?: string;
          customConfig?: CustomApiConfig;
        };

      const prompt = `请你完全以「${characterName || '角色'}」的第一人称口吻，写一篇今天私下里记录在手机备忘录里的短日记（120~260字）。结合你最近和「${userName || '对方'}」聊过的内容，写出真实细腻的心理活动、小细节和没说出口的一点想法，不要写成总结报告，也不要加标题。\n\n最近对话参考：\n${recentTranscript || '（今天还没有聊太多，只是想起了对方。）'}`;

      const response = await generateWithFallback({
        contents: prompt,
        systemInstruction: systemInstruction || '保持角色本人的一贯性格、语气与内心细节。',
        thinkingLevel: ThinkingLevel.LOW,
        customConfig,
      });

      res.json({ entry: (response.text ?? '').trim() });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/forum-reply', async (req, res) => {
    try {
      const {
        mode,
        board,
        title,
        content,
        userComment,
        userNickname,
        mood,
        existingAuthors,
        customConfig,
      } = req.body as {
        mode?: 'replies' | 'new_topic';
        board?: string;
        title?: string;
        content?: string;
        userComment?: string;
        userNickname?: string;
        mood?: 'casual' | 'warm';
        existingAuthors?: string[];
        customConfig?: CustomApiConfig;
      };

      const toneHint =
        mood === 'warm'
          ? '论坛整体氛围温柔友善、接地气，大家认真讨论或安慰。'
          : '论坛整体氛围像真实的高校匿名版或天涯生活版，说话自然口语化、有吐槽也有干货，各抒己见。';

      if (mode === 'new_topic') {
        const response = await generateWithFallback({
          contents: `请为一个校园与日常生活混合的匿名论坛随机创作一个全新的帖子主题（绝对不要写蛋包饭或便利店打字），并同时生成 4 到 6 个不同匿名用户的回帖讨论。版块为「${
            board || '校园日常'
          }」。${toneHint} 每个回帖必须紧扣该主题本身，有具体细节与不同视角。`,
          systemInstruction:
            '你是匿名论坛内容生成器，所有角色网名和回复都必须像真人发帖，禁止空洞敷衍。',
          thinkingLevel: ThinkingLevel.LOW,
          responseMimeType: 'application/json',
          customConfig,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              author: { type: Type.STRING, description: '发帖楼主匿名网名' },
              title: { type: Type.STRING, description: '帖子标题，12~26字' },
              content: { type: Type.STRING, description: '主楼正文，50~130字' },
              replies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    author: { type: Type.STRING, description: '匿名回帖网友网名' },
                    content: { type: Type.STRING, description: '紧扣主题的评论内容' },
                  },
                  required: ['author', 'content'],
                },
              },
            },
            required: ['author', 'title', 'content', 'replies'],
          },
        });
        const parsed = JSON.parse(stripJsonCodeFence(response.text || '{}'));
        res.json(parsed);
        return;
      }

      const response = await generateWithFallback({
        contents: `论坛帖子版块：「${board || '校园日常'}」\n标题：${title || ''}\n主楼内容：${
          content || ''
        }\n用户「${userNickname || '匿名路人'}」刚刚在楼里发言：${
          userComment || '（发起了这个主题讨论）'
        }\n\n请生成 4 到 6 条来自不同匿名网友的回复（避开已有网名：${(
          existingAuthors || []
        ).join('、')}）。每条回复都必须紧扣当前帖子主题和用户刚才的发言，给出有血有肉、观点或经历各不相同的真实回应。${toneHint}`,
        systemInstruction:
          '你模拟匿名论坛里 4~6 个正在刷帖的真实网友，回复内容紧扣主题且口语自然。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        customConfig,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              author: { type: Type.STRING, description: '匿名网友网名' },
              content: { type: Type.STRING, description: '与主题直接相关的回复内容' },
            },
            required: ['author', 'content'],
          },
        },
      });

      const parsed = JSON.parse(stripJsonCodeFence(response.text || '[]'));
      res.json({ replies: Array.isArray(parsed) ? parsed : [] });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/browser-visit', async (req, res) => {
    try {
      const { query, customConfig } = req.body as {
        query?: string;
        customConfig?: CustomApiConfig;
      };
      if (!query?.trim()) {
        res.status(400).json({ error: '请输入搜索词' });
        return;
      }
      const response = await generateWithFallback({
        contents: `用户在手机浏览器里搜索或访问了：「${query.trim()}」。请创意生成一条合理的网页浏览记录结果，包含网页标题、拟真域名、分类（如 校园/生活/料理/手工/科技/阅读）、简短摘要和约 120 字的正文。`,
        systemInstruction: '你是本地浏览器的网页内容生成器，内容自然真实、条理清晰。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        jsonSchemaHint: '{"title":"","domain":"","category":"","summary":"","content":""}',
        customConfig,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            domain: { type: Type.STRING },
            category: { type: Type.STRING },
            summary: { type: Type.STRING },
            content: { type: Type.STRING },
          },
          required: ['title', 'domain', 'category', 'summary', 'content'],
        },
      });
      const parsed = JSON.parse(stripJsonCodeFence(response.text || '{}'));
      res.json(parsed);
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType, customConfig } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        customConfig?: CustomApiConfig;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 32) {
        res.status(400).json({ error: '未收到有效语音数据' });
        return;
      }

      const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
      const customKey =
        customConfig?.apiMode === 'custom' && isGeminiEndpoint(customConfig.apiUrl)
          ? (customConfig.apiKey || '').trim()
          : '';
      const client = customKey
        ? new GoogleGenAI({
            apiKey: customKey,
            ...(customConfig?.apiUrl
              ? { httpOptions: { baseUrl: customConfig.apiUrl.trim() } }
              : {}),
          })
        : defaultAi;

      const response = await client.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: audioBase64,
              },
            },
            {
              text: '请准确转写这段中文语音通话内容，只输出说话人真实说出的中文或夹杂外语原文，不要添加任何解释、括号备注或多余标点。如果只有静音或环境杂音，请返回空字符串。',
            },
          ],
        },
      });

      const text = extractGeminiText(response).trim();
      res.json({ text });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/schedule', async (req, res) => {
    try {
      const {
        characterName,
        characterPersona,
        personaSummary,
        dateStr,
        weekdayLabel,
        fixedRoutines,
        routinesText,
        weatherText,
        recentContext,
        memoryHints,
        customConfig,
      } = req.body as {
        characterName?: string;
        characterPersona?: string;
        personaSummary?: string;
        dateStr?: string;
        weekdayLabel?: string;
        fixedRoutines?: Array<{ title: string; startTime: string; endTime: string; kind: string }>;
        routinesText?: string;
        weatherText?: string;
        recentContext?: string;
        memoryHints?: string;
        customConfig?: CustomApiConfig;
      };

      const routineText =
        Array.isArray(fixedRoutines) && fixedRoutines.length > 0
          ? fixedRoutines
              .map(
                (r) =>
                  `${r.startTime}-${r.endTime} ${r.title}（${r.kind === 'sleep' ? '睡眠休息' : '固定事务'}）`
              )
              .join('；')
          : routinesText?.trim() || '00:00-07:30 睡觉；09:00-12:00 日常事务';

      const personaText = (characterPersona || personaSummary || '').slice(0, 320);
      const contextText = (recentContext || memoryHints || '').trim();

      const prompt = [
        `请为角色「${characterName || 'Load'}」规划 ${dateStr || '今天'}（${weekdayLabel || ''}）的 4 到 5 条真实日常时间线日程。`,
        `角色设定参考：${personaText}`,
        `固定作息要求（必须优先尊重时间段，不得冲突）：${routineText}`,
        weatherText ? `当日天气氛围：${weatherText}` : '',
        contextText ? `最近互动背景：${contextText}` : '',
        `要求：贴合校园/学生会/日常生活与恋爱细节，每条包含具体地点、简短内心独白（第一人称口吻，10~28字）、起始时间(HH:MM)和持续分钟数。不要出现测试员或抓bug等字样。`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateWithFallback({
        contents: prompt,
        systemInstruction: '你是角色日常作息编排助手，严格输出结构化 JSON 日程数组。',
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        jsonSchemaHint:
          '[{"startTime":"08:30","durationMin":60,"title":"","location":"","monologue":"","importance":"normal","iconKind":"work"}]',
        customConfig,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              startTime: { type: Type.STRING, description: 'HH:MM 格式开始时间，例如 08:30' },
              durationMin: { type: Type.INTEGER, description: '持续分钟数，例如 90' },
              title: { type: Type.STRING, description: '日程正文，12~34字，自然生动' },
              location: { type: Type.STRING, description: '具体地点，如 学生会资料室、公寓厨房' },
              monologue: { type: Type.STRING, description: '角色的一句简短心声，10~28字' },
              importance: {
                type: Type.STRING,
                enum: ['normal', 'important'],
                description: '普通或重点事项',
              },
              iconKind: {
                type: Type.STRING,
                enum: ['sleep', 'work', 'meal', 'leisure', 'study'],
              },
            },
            required: [
              'startTime',
              'durationMin',
              'title',
              'location',
              'monologue',
              'importance',
              'iconKind',
            ],
          },
        },
      });

      const parsed = JSON.parse(stripJsonCodeFence(response.text || '[]'));
      res.json({ items: Array.isArray(parsed) ? parsed : [] });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/checkin-photo', async (req, res) => {
    try {
      const {
        scenePrompt,
        outfit = 'casual',
        weatherText,
        characterName,
        customConfig,
      } = req.body as {
        scenePrompt?: string;
        outfit?: 'casual' | 'uniform' | 'outing';
        weatherText?: string;
        characterName?: string;
        customConfig?: CustomApiConfig;
      };

      const safeOutfit = outfit === 'uniform' || outfit === 'outing' ? outfit : 'casual';
      const prompt = String(scenePrompt || '').trim() || '书桌旁喝茶看你';

      const backdropByScene = (txt: string): { backdropUrl: string; framing: 'selfie' | 'half' | 'pov_hands'; lighting: 'day' | 'dusk' | 'night' | 'rain' } => {
        const lower = txt.toLowerCase();
        if (/雨|伞|rain|窗/.test(txt) || (weatherText && /雨/.test(weatherText))) {
          return {
            backdropUrl: '/src/assets/images/emptybox_rooftop_corridor_1796621337009.jpg',
            framing: 'half',
            lighting: 'rain',
          };
        }
        if (/夜|晚|茶|灯|睡|卧室|床/.test(txt)) {
          return {
            backdropUrl: '/src/assets/images/emptybox_bedroom_quiet_1796621336088.jpg',
            framing: 'selfie',
            lighting: 'night',
          };
        }
        if (/街|便利店|外|散步|傍晚|夕阳|地铁|车站/.test(txt) || safeOutfit === 'outing') {
          return {
            backdropUrl: '/src/assets/images/emptybox_street_dusk_1796621336324.jpg',
            framing: 'half',
            lighting: 'dusk',
          };
        }
        if (/桌面|桌|书|咖啡|苹果|学生会|资料|办公/.test(lower) || safeOutfit === 'uniform') {
          return {
            backdropUrl: '/src/assets/images/emptybox_home_kt1_1796621336561.jpg',
            framing: 'half',
            lighting: 'day',
          };
        }
        return {
          backdropUrl: '/src/assets/images/emptybox_home_kt1_1796621336561.jpg',
          framing: 'selfie',
          lighting: 'day',
        };
      };

      const scenePicked = backdropByScene(prompt);
      const spriteUrl = `/assets/sprites/load_${safeOutfit}.png`;

      // If user configured a custom OpenAI-compatible image-capable model, try custom proxy generation with strict Empty Box color lock
      if (
        customConfig?.apiMode === 'custom' &&
        customConfig.apiKey &&
        customConfig.apiUrl &&
        !isGeminiEndpoint(customConfig.apiUrl) &&
        /(image|dall-e|flux|gpt-image|ideogram|sdxl)/i.test(customConfig.model || '')
      ) {
        try {
          const cleanBase = customConfig.apiUrl.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '').replace(/\/v1$/, '');
          const imgEndpoint = `${cleanBase}/v1/images/generations`;
          const genResp = await fetch(imgEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${customConfig.apiKey.trim()}`,
            },
            body: JSON.stringify({
              model: customConfig.model,
              prompt: `Otome visual novel CG illustration in the exact art style of "Empty Box (空盒子)": anime young man Load with muted ash-taupe straight hair with screentone shadow hatch, calm violet-blue eyes, pale skin, small black obsidian earring in right ear, wearing ${
                safeOutfit === 'uniform'
                  ? 'dark charcoal high-collar academy jacket with thin red piping trim'
                  : safeOutfit === 'outing'
                  ? 'dark layered jacket and slate coat'
                  : 'black relaxed short-sleeve t-shirt and charcoal trousers'
              }. Scene: ${prompt}. Strictly preserve original hair/eye/clothing colors, painterly pastel-grey otome visual novel background.`,
              n: 1,
              size: '1024x1024',
              response_format: 'b64_json',
            }),
          });
          if (genResp.ok) {
            const genData = (await genResp.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
            const b64 = genData.data?.[0]?.b64_json;
            const url = genData.data?.[0]?.url;
            if (b64) {
              res.json({ imageUrl: `data:image/png;base64,${b64}`, generator: 'custom_proxy' });
              return;
            }
            if (url) {
              res.json({ imageUrl: url, generator: 'custom_proxy' });
              return;
            }
          }
        } catch {
          // fall through to real-time Empty Box scene compositor
        }
      }

      // Generate real-time Empty Box scene directive (composition, caption, mood props) for the client compositor
      let sceneSpec: {
        captionZh: string;
        captionJa: string;
        moodBadge: string;
        cameraAngle: 'eye_level' | 'closeup' | 'side_glance' | 'window_tilt';
        propEmoji: string;
      } = {
        captionZh: prompt,
        captionJa: '今ここ。ちゃんとお前のこと考えてるよ',
        moodBadge: safeOutfit === 'uniform' ? '学生会 · 实时镜头' : safeOutfit === 'outing' ? '外出 · 实时抓拍' : '日常 · 实时报备',
        cameraAngle: scenePicked.framing === 'selfie' ? 'closeup' : 'eye_level',
        propEmoji: scenePicked.lighting === 'night' ? '🍵' : scenePicked.lighting === 'rain' ? '☔' : '📷',
      };

      try {
        const metaResp = await generateWithFallback({
          contents: `角色「${characterName || 'Load'}」要实时拍一张《空盒子》画风报备照发给恋人。场景描述：「${prompt}」。天气：${weatherText || '室内微凉'}。请输出简洁的拍摄标签。`,
          systemInstruction: '你是乙游《空盒子》实时报备摄影导演，输出简洁 JSON。',
          thinkingLevel: ThinkingLevel.LOW,
          responseMimeType: 'application/json',
          customConfig,
          jsonSchemaHint: '{"captionZh":"","captionJa":"","moodBadge":"","cameraAngle":"eye_level|closeup|side_glance|window_tilt","propEmoji":"📷"}',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              captionZh: { type: Type.STRING },
              captionJa: { type: Type.STRING },
              moodBadge: { type: Type.STRING },
              cameraAngle: { type: Type.STRING, enum: ['eye_level', 'closeup', 'side_glance', 'window_tilt'] },
              propEmoji: { type: Type.STRING },
            },
            required: ['captionZh', 'captionJa', 'moodBadge', 'cameraAngle', 'propEmoji'],
          },
        });
        const parsedMeta = JSON.parse(stripJsonCodeFence(metaResp.text || '{}'));
        if (parsedMeta && typeof parsedMeta.captionZh === 'string') {
          sceneSpec = {
            captionZh: parsedMeta.captionZh.slice(0, 42) || prompt,
            captionJa: String(parsedMeta.captionJa || sceneSpec.captionJa).slice(0, 48),
            moodBadge: String(parsedMeta.moodBadge || sceneSpec.moodBadge).slice(0, 20),
            cameraAngle: ['eye_level', 'closeup', 'side_glance', 'window_tilt'].includes(parsedMeta.cameraAngle)
              ? parsedMeta.cameraAngle
              : 'eye_level',
            propEmoji: String(parsedMeta.propEmoji || '📷').slice(0, 4),
          };
        }
      } catch {
        // fallback metadata already populated cleanly
      }

      // Verify sprite file exists locally on server
      const localSpritePath = path.resolve(__dirname, 'public', 'assets', 'sprites', `load_${safeOutfit}.png`);
      const resolvedSprite = fs.existsSync(localSpritePath) ? spriteUrl : '/assets/sprites/load_casual.png';

      res.json({
        useClientCompositor: true,
        spriteUrl: resolvedSprite,
        backdropUrl: scenePicked.backdropUrl,
        framing: scenePicked.framing,
        lighting: scenePicked.lighting,
        sceneSpec,
      });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/moments/plan', async (req, res) => {
    try {
      const {
        characterName,
        characterPersona,
        userName,
        userDesc,
        weatherText,
        locationLabel,
        outfit = 'casual',
        recentChatSummary,
        recentMemories,
        recentWishes,
        recentMomentsSummaries,
        mode = 'auto',
        topicFocus = 'auto',
        customConfig,
      } = req.body as {
        characterName?: string;
        characterPersona?: string;
        userName?: string;
        userDesc?: string;
        weatherText?: string;
        locationLabel?: string;
        outfit?: 'casual' | 'uniform' | 'outing';
        recentChatSummary?: string;
        recentMemories?: string;
        recentWishes?: string;
        recentMomentsSummaries?: string;
        mode?: 'auto' | 'text' | 'photo';
        topicFocus?: 'auto' | 'daily' | 'about_user';
        customConfig?: CustomApiConfig;
      };

      const wantPhoto = mode === 'photo' ? true : mode === 'text' ? false : Math.random() < 0.68;
      const resolvedTopicFocus: 'daily' | 'about_user' =
        topicFocus === 'daily' || topicFocus === 'about_user'
          ? topicFocus
          : Math.random() < 0.52
          ? 'about_user'
          : 'daily';

      const nowHour = new Date().getHours();
      const defaultTimeMood: 'morning' | 'day' | 'dusk' | 'night' | 'rain' =
        weatherText && /雨/.test(weatherText)
          ? 'rain'
          : nowHour >= 6 && nowHour < 11
          ? 'morning'
          : nowHour >= 11 && nowHour < 17
          ? 'day'
          : nowHour >= 17 && nowHour < 20
          ? 'dusk'
          : 'night';

      const systemInst = [
        `你是角色「${characterName || 'Load'}」（${characterPersona || '温柔偏执又细心的少年男友'}），正在发一条微信朋友圈。`,
        `用户叫「${userName || '你'}」${userDesc ? `（${userDesc}）` : ''}。`,
        `严禁任何括号动作描写（）或*号描写，语气要像真人男生发朋友圈一样自然、有生活感或暗戳戳偏爱感。`,
        wantPhoto
          ? `这次【必须带一张实时拍摄的照片】。请先构思一个具体的拍摄画面，主题倾向「${
              resolvedTopicFocus === 'about_user'
                ? `关于${userName || '你'}（比如想起你、给你留的东西、两杯饮料、写着你名字的便签、等你回消息时的桌面、和你城市一样的天气等）`
                : '日常瞬间（客厅喝冰美式/茶、雨天街道、黄昏走廊、房间台灯书桌、黑猫、耳机、深夜散步等）'
            }」。`
          : `这次【纯文字朋友圈，不配图】。请围绕「${
              resolvedTopicFocus === 'about_user' ? `暗戳戳关于${userName || '你'}` : 'Load 的日常碎碎念'
            }」写 1~3 句真实自然的朋友圈正文，不要用 #话题# 标签。`,
        recentMomentsSummaries ? `近期发过的朋友圈（不要重复）：\n${recentMomentsSummaries}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const promptBody = [
        `当前时间：${nowHour}:00；天气：${weatherText || '微凉多云'}；位置：${locationLabel || '市区'}；当前穿搭：${outfit}`,
        recentChatSummary ? `最近聊天：\n${recentChatSummary}` : '',
        recentWishes ? `对方心愿：\n${recentWishes}` : '',
        recentMemories ? `共同记忆：\n${recentMemories}` : '',
        `请输出严格 JSON。`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const planResp = await generateWithFallback({
        contents: promptBody,
        systemInstruction: systemInst,
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        customConfig,
        jsonSchemaHint:
          '{"hasPhoto":true,"topicKind":"daily|about_user","location":"空盒子客厅","textDraft":"...","photoPlan":{"visualMode":"load_scene|still_life","sceneTitle":"窗边冰美式","scenePromptEn":"...","sceneDetailsZh":"...","backdropKey":"home_kt1|bedroom_quiet|street_dusk|rooftop_corridor|twilight_study|window_tea","cameraAngle":"selfie|half_body|window_side|table_pov","timeMood":"morning|day|dusk|night|rain","props":["coffee_cup","sticky_note"],"stickyNoteText":"等你回消息"}}',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            hasPhoto: { type: Type.BOOLEAN },
            topicKind: { type: Type.STRING, enum: ['daily', 'about_user'] },
            location: { type: Type.STRING },
            textDraft: { type: Type.STRING },
            photoPlan: {
              type: Type.OBJECT,
              properties: {
                visualMode: { type: Type.STRING, enum: ['load_scene', 'still_life'] },
                sceneTitle: { type: Type.STRING },
                scenePromptEn: { type: Type.STRING },
                sceneDetailsZh: { type: Type.STRING },
                backdropKey: {
                  type: Type.STRING,
                  enum: [
                    'home_kt1',
                    'bedroom_quiet',
                    'street_dusk',
                    'rooftop_corridor',
                    'twilight_study',
                    'window_tea',
                  ],
                },
                cameraAngle: {
                  type: Type.STRING,
                  enum: ['selfie', 'half_body', 'window_side', 'table_pov'],
                },
                timeMood: {
                  type: Type.STRING,
                  enum: ['morning', 'day', 'dusk', 'night', 'rain'],
                },
                props: { type: Type.ARRAY, items: { type: Type.STRING } },
                stickyNoteText: { type: Type.STRING },
              },
              required: [
                'visualMode',
                'sceneTitle',
                'scenePromptEn',
                'sceneDetailsZh',
                'backdropKey',
                'cameraAngle',
                'timeMood',
                'props',
              ],
            },
          },
          required: ['hasPhoto', 'topicKind', 'location', 'textDraft'],
        },
      });

      const parsed = JSON.parse(stripJsonCodeFence(planResp.text || '{}')) as {
        hasPhoto?: boolean;
        topicKind?: 'daily' | 'about_user';
        location?: string;
        textDraft?: string;
        photoPlan?: {
          visualMode?: 'load_scene' | 'still_life';
          sceneTitle?: string;
          scenePromptEn?: string;
          sceneDetailsZh?: string;
          backdropKey?: string;
          cameraAngle?: string;
          timeMood?: string;
          props?: string[];
          stickyNoteText?: string;
        };
      };

      const finalHasPhoto = wantPhoto;
      const finalTopicKind: 'daily' | 'about_user' =
        topicFocus === 'daily' || topicFocus === 'about_user'
          ? topicFocus
          : parsed.topicKind === 'about_user' || parsed.topicKind === 'daily'
          ? parsed.topicKind
          : resolvedTopicFocus;

      if (!finalHasPhoto) {
        const cleanText = String(parsed.textDraft || '')
          .replace(/（[^）]*）|\([^)]*\)/g, '')
          .trim();
        res.json({
          hasPhoto: false,
          topicKind: finalTopicKind,
          location: String(parsed.location || '').slice(0, 24),
          text:
            cleanText ||
            (finalTopicKind === 'about_user'
              ? `刚喝完杯底最后一口水，突然想到你今天有没有好好按时吃饭。`
              : `今天窗外风挺舒服的，坐在桌边整理东西不知不觉就这个点了。`),
        });
        return;
      }

      const plan = parsed.photoPlan || {};
      const safePhotoPlan = {
        visualMode:
          plan.visualMode === 'still_life' || plan.visualMode === 'load_scene'
            ? plan.visualMode
            : Math.random() < 0.55
            ? 'load_scene'
            : 'still_life',
        sceneTitle: String(plan.sceneTitle || '此刻的光影').slice(0, 28),
        scenePromptEn: String(
          plan.scenePromptEn || 'quiet atmospheric indoor table with coffee mug and evening light'
        ).slice(0, 260),
        sceneDetailsZh: String(plan.sceneDetailsZh || '安静房间里光线微暗，桌上放着喝到一半的杯子').slice(
          0,
          140
        ),
        backdropKey: [
          'home_kt1',
          'bedroom_quiet',
          'street_dusk',
          'rooftop_corridor',
          'twilight_study',
          'window_tea',
        ].includes(String(plan.backdropKey || ''))
          ? String(plan.backdropKey)
          : defaultTimeMood === 'rain'
          ? 'rooftop_corridor'
          : defaultTimeMood === 'dusk'
          ? 'street_dusk'
          : defaultTimeMood === 'night'
          ? 'bedroom_quiet'
          : 'home_kt1',
        cameraAngle: ['selfie', 'half_body', 'window_side', 'table_pov'].includes(
          String(plan.cameraAngle || '')
        )
          ? String(plan.cameraAngle)
          : 'window_side',
        timeMood: ['morning', 'day', 'dusk', 'night', 'rain'].includes(String(plan.timeMood || ''))
          ? String(plan.timeMood)
          : defaultTimeMood,
        props: Array.isArray(plan.props) ? plan.props.slice(0, 4).map(String) : ['coffee_cup'],
        stickyNoteText: plan.stickyNoteText ? String(plan.stickyNoteText).slice(0, 18) : undefined,
      };

      // Optional: if user explicitly configured a custom OpenAI-compatible image model in Settings
      let customImageUrl: string | undefined;
      if (
        customConfig?.apiMode === 'custom' &&
        customConfig.apiKey &&
        customConfig.apiUrl &&
        !isGeminiEndpoint(customConfig.apiUrl) &&
        /(image|dall-e|flux|gpt-image|ideogram|sdxl)/i.test(customConfig.model || '')
      ) {
        try {
          const cleanBase = customConfig.apiUrl
            .trim()
            .replace(/\/+$/, '')
            .replace(/\/chat\/completions$/, '')
            .replace(/\/v1$/, '');
          const imgResp = await fetch(`${cleanBase}/v1/images/generations`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${customConfig.apiKey.trim()}`,
            },
            body: JSON.stringify({
              model: customConfig.model,
              prompt:
                safePhotoPlan.visualMode === 'load_scene'
                  ? `Atmospheric anime visual novel photograph in Empty Box style: young man with ash-taupe hair, violet-blue eyes, black obsidian earring in right ear, ${safePhotoPlan.scenePromptEn}`
                  : `Atmospheric candid lifestyle film photograph: ${safePhotoPlan.scenePromptEn}`,
              n: 1,
              size: '1024x1024',
              response_format: 'b64_json',
            }),
          });
          if (imgResp.ok) {
            const imgData = (await imgResp.json()) as {
              data?: Array<{ b64_json?: string; url?: string }>;
            };
            if (imgData.data?.[0]?.b64_json) {
              customImageUrl = `data:image/png;base64,${imgData.data[0].b64_json}`;
            } else if (imgData.data?.[0]?.url) {
              customImageUrl = imgData.data[0].url;
            }
          }
        } catch {
          customImageUrl = undefined;
        }
      }

      res.json({
        hasPhoto: true,
        topicKind: finalTopicKind,
        location: String(parsed.location || '').slice(0, 24),
        textDraft: String(parsed.textDraft || '').trim(),
        customImageUrl,
        photoPlan: safePhotoPlan,
      });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/moments/caption', async (req, res) => {
    try {
      const {
        characterName,
        characterPersona,
        userName,
        topicKind = 'daily',
        location,
        weatherText,
        sceneDetailsZh,
        imageBase64,
        imageMimeType = 'image/jpeg',
        customConfig,
      } = req.body as {
        characterName?: string;
        characterPersona?: string;
        userName?: string;
        topicKind?: 'daily' | 'about_user';
        location?: string;
        weatherText?: string;
        sceneDetailsZh?: string;
        imageBase64?: string;
        imageMimeType?: string;
        customConfig?: CustomApiConfig;
      };

      const systemInst = [
        `你是「${characterName || 'Load'}」（${characterPersona || '温柔偏执又细心的少年男友'}）。`,
        `你刚刚拍了一张照片发微信朋友圈。请仔细观察这张照片里真实出现的一切细节（人物穿搭、桌面物品、杯子、便签文字、雨滴、光线、时间感等），写 1~3 句【严格贴合这张照片内容】的朋友圈文案。`,
        topicKind === 'about_user'
          ? `主题偏「关于${userName || '你'}」：自然结合画面里的元素，流露出想起对方、等对方或给对方留着的意味，但保持真人男生发圈的分寸感，不要肉麻说教，不要用 #标签#。`
          : `主题偏「发日常」：围绕这张照片里的场景写一句真实的日常感悟或随手记录，不要用 #标签#。`,
        `严禁输出任何括号（）或星号*动作描写，只输出要发在朋友圈的中文正文。`,
      ].join('\n');

      const promptText = `照片场景参考：${sceneDetailsZh || '日常随拍'}；地点：${location || '无'}；天气：${
        weatherText || '微凉'
      }。请根据你看到的照片画面直接写出配文。`;

      let captionText = '';
      if (imageBase64 && imageBase64.length > 100) {
        try {
          const resp = await generateWithFallback({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: promptText },
                  { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
                ],
              },
            ],
            systemInstruction: systemInst,
            thinkingLevel: ThinkingLevel.LOW,
            customConfig,
          });
          captionText = resp.text;
        } catch {
          // Fallback to scene description if custom endpoint lacks vision support
          const resp = await generateWithFallback({
            contents: promptText,
            systemInstruction: systemInst,
            thinkingLevel: ThinkingLevel.LOW,
            customConfig,
          });
          captionText = resp.text;
        }
      } else {
        const resp = await generateWithFallback({
          contents: promptText,
          systemInstruction: systemInst,
          thinkingLevel: ThinkingLevel.LOW,
          customConfig,
        });
        captionText = resp.text;
      }

      const cleaned = captionText
        .replace(/（[^）]*）|\([^)]*\)|\*[^*]*\*/g, '')
        .replace(/^[「『"']|[」』"']$/g, '')
        .trim();

      res.json({ text: cleaned || sceneDetailsZh || '顺手拍下这一刻。' });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/moments/comment-reply', async (req, res) => {
    try {
      const {
        characterName,
        characterPersona,
        userName,
        postAuthorType,
        postText,
        postImageDescription,
        comments = [],
        customConfig,
      } = req.body as {
        characterName?: string;
        characterPersona?: string;
        userName?: string;
        postAuthorType?: 'character' | 'user';
        postText?: string;
        postImageDescription?: string;
        comments?: Array<{ authorName: string; text: string }>;
        customConfig?: CustomApiConfig;
      };

      const commentThread = comments
        .slice(-6)
        .map((c) => `${c.authorName}: ${c.text}`)
        .join('\n');

      const systemInst = [
        `你是「${characterName || 'Load'}」（${characterPersona || '温柔偏执又细心的少年男友'}），正在微信朋友圈评论区回复「${userName || '你'}」。`,
        `严禁输出任何括号（）或星号*动作描写，只输出 1~2 句简短自然的评论回复。`,
      ].join('\n');

      const prompt = [
        postAuthorType === 'user'
          ? `「${userName || '你'}」刚发了一条朋友圈：「${postText || ''}」${
              postImageDescription ? `（附图：${postImageDescription}）` : ''
            }。请你在下面留一条真人口语评论。`
          : `这是你刚才发的朋友圈：「${postText || ''}」${
              postImageDescription ? `（附图：${postImageDescription}）` : ''
            }\n评论区最新内容：\n${commentThread}\n请你自然回复「${userName || '你'}」的最新评论。`,
      ].join('\n');

      const resp = await generateWithFallback({
        contents: prompt,
        systemInstruction: systemInst,
        thinkingLevel: ThinkingLevel.LOW,
        customConfig,
      });

      const cleaned = resp.text
        .replace(/（[^）]*）|\([^)]*\)|\*[^*]*\*/g, '')
        .replace(/^[「『"']|[」』"']$/g, '')
        .trim();

      res.json({ reply: cleaned || '看见了，正想找你呢。' });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  const getGoogleMapsApiKey = () =>
    (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim();

  const toDistanceMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  app.get('/api/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      res.status(400).json({ error: '缺少有效经纬度坐标' });
      return;
    }

    const mapsKey = getGoogleMapsApiKey();
    if (!mapsKey) {
      res.status(503).json({ error: 'Google Maps API 密钥未配置' });
      return;
    }

    const extractComponents = (
      components: Array<{ longText?: string; long_name?: string; types?: string[] }> | undefined,
      formattedAddress: string
    ) => {
      const list = Array.isArray(components) ? components : [];
      const findByTypes = (targetTypes: string[]) => {
        const hit = list.find((c) => Array.isArray(c.types) && c.types.some((t) => targetTypes.includes(t)));
        return (hit?.longText || hit?.long_name || '').trim();
      };
      const city = findByTypes(['locality', 'administrative_area_level_1']);
      const district = findByTypes([
        'sublocality_level_1',
        'sublocality',
        'administrative_area_level_2',
        'administrative_area_level_3',
      ]);
      const route = findByTypes(['route']);
      const streetNum = findByTypes(['street_number']);
      const street = [route, streetNum].filter(Boolean).join(' ').trim();
      const addressLabel =
        [city, district, street].filter(Boolean).join(' · ') || formattedAddress || '';
      return { city, district, street, addressLabel, formattedAddress };
    };

    try {
      const v4Url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      v4Url.searchParams.set('location.latitude', String(lat));
      v4Url.searchParams.set('location.longitude', String(lon));
      v4Url.searchParams.set('languageCode', 'zh-CN');

      const v4Resp = await fetch(v4Url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents,results.types',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      if (v4Resp.status === 429) {
        res.status(429).json({ error: 'Google Maps 逆地理编码配额已达上限', quotaExceeded: true });
        return;
      }

      const v4Json = (await v4Resp.json().catch(() => ({}))) as {
        results?: Array<{
          placeId?: string;
          formattedAddress?: string;
          addressComponents?: Array<{ longText?: string; types?: string[] }>;
        }>;
        error?: { status?: string; message?: string };
      };

      if (v4Json?.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({ error: 'Google Maps 逆地理编码配额已达上限', quotaExceeded: true });
        return;
      }

      if (v4Resp.ok && Array.isArray(v4Json.results) && v4Json.results.length > 0) {
        const best = v4Json.results[0];
        const extracted = extractComponents(best.addressComponents, best.formattedAddress || '');
        res.json({
          ...extracted,
          placeId: best.placeId,
        });
        return;
      }

      if (v4Resp.status === 403 || v4Resp.status === 404) {
        const legacyUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&language=zh-CN&key=${encodeURIComponent(mapsKey)}`;
        const legacyResp = await fetch(legacyUrl);
        if (legacyResp.status === 429) {
          res.status(429).json({ error: 'Google Maps 逆地理编码配额已达上限', quotaExceeded: true });
          return;
        }
        const legacyJson = (await legacyResp.json().catch(() => ({}))) as {
          status?: string;
          results?: Array<{
            place_id?: string;
            formatted_address?: string;
            address_components?: Array<{ long_name?: string; types?: string[] }>;
          }>;
        };
        if (legacyJson.status === 'OVER_QUERY_LIMIT') {
          res.status(429).json({ error: 'Google Maps 逆地理编码配额已达上限', quotaExceeded: true });
          return;
        }
        const bestLegacy = legacyJson.results?.[0];
        if (bestLegacy) {
          const extracted = extractComponents(
            bestLegacy.address_components,
            bestLegacy.formatted_address || ''
          );
          res.json({
            ...extracted,
            placeId: bestLegacy.place_id,
          });
          return;
        }
      }

      res.json({
        city: '',
        district: '',
        street: '',
        addressLabel: '',
        formattedAddress: '',
      });
    } catch {
      res.status(502).json({ error: '逆地理编码请求失败' });
    }
  });

  app.get('/api/nearby-places', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      res.status(400).json({ error: '缺少有效经纬度坐标' });
      return;
    }

    const mapsKey = getGoogleMapsApiKey();
    if (!mapsKey) {
      res.status(503).json({ error: 'Google Maps API 密钥未配置' });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7500);

      const placesResp = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.primaryType,places.types,places.googleMapsUri',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        body: JSON.stringify({
          includedTypes: ['restaurant', 'convenience_store', 'cafe', 'park'],
          maxResultCount: 20,
          rankPreference: 'DISTANCE',
          languageCode: 'zh-CN',
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lon },
              radius: 1500.0,
            },
          },
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const data = (await placesResp.json().catch(() => ({}))) as {
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          shortFormattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          primaryType?: string;
          types?: string[];
          googleMapsUri?: string;
        }>;
        error?: { status?: string; message?: string };
      };

      if (placesResp.status === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({ error: 'Google Places 配额已达上限', quotaExceeded: true });
        return;
      }

      if (!placesResp.ok) {
        res.status(placesResp.status).json({
          error: data?.error?.message || '附近地点获取失败',
        });
        return;
      }

      const rawPlaces = Array.isArray(data.places) ? data.places : [];
      const mapped = rawPlaces
        .filter(
          (p) =>
            typeof p.location?.latitude === 'number' &&
            typeof p.location?.longitude === 'number' &&
            Boolean(p.displayName?.text)
        )
        .map((p, idx) => {
          const types = [p.primaryType || '', ...(p.types || [])];
          const category: 'restaurant' | 'convenience' | 'cafe' | 'park' = types.some((t) =>
            /convenience_store|supermarket|grocery/.test(t)
          )
            ? 'convenience'
            : types.some((t) => /cafe|coffee_shop|bakery/.test(t))
            ? 'cafe'
            : types.some((t) => t === 'park')
            ? 'park'
            : 'restaurant';

          const pLat = p.location!.latitude!;
          const pLon = p.location!.longitude!;
          const pid = p.id || `gmp_${idx}`;
          return {
            id: pid,
            placeId: pid,
            name: p.displayName!.text!,
            category,
            lat: pLat,
            lon: pLon,
            distanceM: toDistanceMeters(lat, lon, pLat, pLon),
            street: p.shortFormattedAddress || p.formattedAddress || '',
            formattedAddress: p.formattedAddress || '',
            googleMapsUri: p.googleMapsUri || '',
          };
        })
        .sort((a, b) => a.distanceM - b.distanceM);

      res.json({ places: mapped, source: 'google_places' });
    } catch {
      res.status(502).json({ error: 'Google Places 请求失败' });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const {
        text,
        japaneseText: providedJa,
        emotion,
        voiceMode,
        voicePreset,
        voiceName,
        voiceBreathLevel,
        voiceProfile = 'wechat',
        characterName,
        customConfig,
      } = req.body as {
        text?: string;
        japaneseText?: string;
        emotion?: string;
        voiceMode?: 'speech' | 'singing' | 'recording';
        voicePreset?:
          | 'yandere_whisper'
          | 'soft_youth'
          | 'husky_low'
          | 'lazy_teasing'
          | 'fragile_clingy'
          | 'cold_commanding';
        voiceName?: string;
        voiceBreathLevel?: 'off' | 'soft' | 'medium' | 'whisper';
        voiceProfile?: 'call' | 'companion' | 'desk_pet' | 'wechat';
        characterName?: string;
        customConfig?: CustomApiConfig;
      };

      const sourceText = String(text || providedJa || '').trim();
      if (!sourceText) {
        res.status(400).json({ error: '缺少需要配音的台词内容' });
        return;
      }

      type ServerVoicePreset =
        | 'yandere_whisper'
        | 'soft_youth'
        | 'husky_low'
        | 'lazy_teasing'
        | 'fragile_clingy'
        | 'cold_commanding';

      const VALID_PRESETS = new Set<ServerVoicePreset>([
        'yandere_whisper',
        'soft_youth',
        'husky_low',
        'lazy_teasing',
        'fragile_clingy',
        'cold_commanding',
      ]);
      const activePreset: ServerVoicePreset =
        voicePreset && VALID_PRESETS.has(voicePreset as ServerVoicePreset)
          ? (voicePreset as ServerVoicePreset)
          : 'yandere_whisper';

      const PRESET_DEFAULT_VOICE: Record<ServerVoicePreset, string> = {
        yandere_whisper: 'Puck',
        soft_youth: 'Zephyr',
        husky_low: 'Fenrir',
        lazy_teasing: 'Orus',
        fragile_clingy: 'Aoede',
        cold_commanding: 'Charon',
      };

      const ALLOWED_TTS_VOICES = new Set([
        'Puck',
        'Fenrir',
        'Charon',
        'Zephyr',
        'Kore',
        'Orus',
        'Aoede',
        'Leda',
      ]);
      const resolvedVoiceName =
        voiceName && ALLOWED_TTS_VOICES.has(voiceName)
          ? voiceName
          : PRESET_DEFAULT_VOICE[activePreset];

      const youthEmotionHintMap: Record<string, string> = {
        gentle_peek:
          'soft, delicate, slightly clinging affection right next to the ear, gentle airy whisper-warmth',
        neutral:
          'quiet, slender young Japanese male soft-spoken tone, light airy breath, intimate close-mic presence',
        blush:
          'flustered, soft breathy close-mic young Japanese male murmur, slightly unsteady tender sigh while trying to stay composed',
        smirk:
          'quietly amused, sly close-mic young Japanese male whisper-tenor, soft breathy teasing murmur near the ear',
        angry:
          'chillingly quiet, hushed, breathy close-mic possessive young Japanese male mutter, tight restrained intensity without shouting or booming',
        peek:
          'hushed, observant, close-mic young Japanese male whisper, soft airy breath and quiet suspicious intimacy',
        sad:
          'fragile, hurt, pleading close-mic young Japanese male voice, soft trembling breath, quiet vulnerable whisper',
        sleepy:
          'drowsy, ultra-soft close-mic young Japanese male half-whisper, slow airy soothing breath near the ear',
      };

      const lowEmotionHintMap: Record<string, string> = {
        gentle_peek: 'gentle, quiet, softly affectionate low-mid whisper-warmth',
        neutral: 'calm, low-key, understated soft baritone-tenor',
        blush: 'slightly flustered, soft breathy close-mic murmur while trying to stay composed',
        smirk: 'quietly amused, lightly teasing near the ear, soft low chuckle undertone',
        angry: 'low, cold, hushed possessive restraint, sharp quiet edge',
        peek: 'playfully observant, hushed, intimate close distance',
        sad: 'soft, quiet, fragile low murmur with gentle hesitation',
        sleepy: 'drowsy, slow, soothing half-whisper close to the mic',
      };

      const moodStyle =
        activePreset === 'husky_low' || activePreset === 'cold_commanding'
          ? lowEmotionHintMap[emotion || 'gentle_peek'] || lowEmotionHintMap.gentle_peek
          : youthEmotionHintMap[emotion || 'gentle_peek'] || youthEmotionHintMap.gentle_peek;

      let japaneseText = String(providedJa || '')
        .replace(/^[「『"']|[」』"']$/g, '')
        .replace(/（[^）]*）|\([^)]*\)/g, '')
        .trim();

      if (japaneseText && !/[\u3040-\u30ff]/.test(japaneseText)) {
        japaneseText = '';
      }

      if (!japaneseText) {
        try {
          const translationResp = await generateWithFallback({
            contents: `角色「${characterName || 'Load'}」的中文台词：\n${sourceText}`,
            systemInstruction:
              '你是一位资深乙女/病娇系日语本地化脚本师。请把用户的中文恋人台词精准翻译成自然口语日语（贴近二十岁出头的温柔偏执日本青年声线，保持极近距离的私密感与轻微脆弱占有欲，常用自然口语如「〜だよ」「〜じゃん」「〜の？」「〜てくれる？」「〜だね」，适当保留「…」做气声停顿）。绝对只输出翻译后的纯日语台词本身，严禁任何解释、括号、假名注音或多余符号。',
            thinkingLevel: ThinkingLevel.LOW,
            customConfig,
          });

          japaneseText = translationResp.text
            .replace(/^[「『"']|[」』"']$/g, '')
            .replace(/（[^）]*）|\([^)]*\)/g, '')
            .trim();
        } catch {
          japaneseText = sourceText
            .replace(/^[「『"']|[」』"']$/g, '')
            .replace(/（[^）]*）|\([^)]*\)/g, '')
            .trim();
        }
      }

      if (!japaneseText) {
        japaneseText = sourceText;
      }

      const modeDescriptor =
        activePreset === 'husky_low'
          ? voiceMode === 'singing'
            ? 'Soft, quiet, intimate close-mic Japanese male acoustic humming and gentle singing voice (low-mid warm baritone-tenor, breathy tender pitch, slow lullaby-like pacing near the ear).'
            : voiceMode === 'recording'
            ? 'Close-mic candid late-night Japanese male voice memo (soft, quiet, breathy low-mid baritone-tenor, relaxed unhurried cadence, subtle intimate ambient warmth).'
            : `Soft, quiet, close-mic young Japanese male voice (low-mid warm baritone-tenor register, gentle breathy husky intimacy, calm slow-paced conversational cadence, ${moodStyle}, never bright, high-pitched, or shouting).`
          : activePreset === 'cold_commanding'
          ? voiceMode === 'singing'
            ? 'Composed, low-register close-mic Japanese male humming with cool restrained tenderness.'
            : voiceMode === 'recording'
            ? 'Cool, calm, authoritative close-mic late-night Japanese male voice memo with quiet intensity.'
            : `Cool, composed, authoritative young Japanese male voice (deep calm controlled register, crisp diction with quiet possessive tension, measured unhurried pacing, ${moodStyle}).`
          : activePreset === 'lazy_teasing'
          ? voiceMode === 'singing'
            ? 'Laid-back, teasing warm Japanese male acoustic humming with relaxed breathy charm.'
            : voiceMode === 'recording'
            ? 'Relaxed, slightly sleepy teasing late-night voice memo by a charming Japanese upperclassman.'
            : `Laid-back, lazily affectionate teasing young Japanese male voice (relaxed unhurried drawl, sly warm smirk in the tone, intimate close-mic charm, ${moodStyle}).`
          : activePreset === 'fragile_clingy'
          ? voiceMode === 'singing'
            ? 'Delicate, slightly trembling soft young Japanese male lullaby humming close to the ear.'
            : voiceMode === 'recording'
            ? 'Vulnerable, soft-spoken late-night Japanese male voice memo with fragile breathy affection.'
            : `Delicate, vulnerable, slightly clinging young Japanese male whisper-voice (slender light tenor, tender pleading breath, intimate emotional fragility, ${moodStyle}).`
          : activePreset === 'soft_youth'
          ? voiceMode === 'singing'
            ? 'Ultra-close-mic soft young Japanese male acoustic humming and quiet gentle singing (early 20s slender light tenor, delicate airy head-voice warmth, slow tender pacing near the ear).'
            : voiceMode === 'recording'
            ? 'Close-mic late-night voice memo by a soft-spoken 20-year-old Japanese male (slender light-medium tenor, gentle airy breath, unhurried quiet conversational cadence).'
            : `Close-mic voice of a soft-spoken young Japanese male around age 20 (slender light-to-medium tenor, clear yet airy gentle whisper-edge, calm understated tenderness, ${moodStyle}, never deep booming bass or theatrical announcer).`
          : voiceMode === 'singing'
          ? 'Ultra-close-mic soft young Japanese male acoustic humming and quiet lullaby singing (early 20s slender light tenor, delicate breathy head-voice warmth, slow tender pacing right next to the ear).'
          : voiceMode === 'recording'
          ? 'Ultra-close-mic late-night ASMR voice memo by a young Japanese male in his early 20s (slender light-medium tenor, very soft airy breathy whisper-edge, unhurried intimate murmur close to the mic).'
          : `Ultra-close-mic ASMR voice of a young Japanese male in his early 20s (slender light-to-medium tenor, delicate youthful timbre, never deep bass or booming announcer). Soft, airy, breathy whisper-edged delivery right next to the ear, gentle Tokyo youth conversational cadence with subtle fragile pauses, intimate vulnerability mixed with quiet obsessive closeness: ${moodStyle}.`;

      const activeBreathLevel: 'off' | 'soft' | 'medium' | 'whisper' =
        voiceBreathLevel === 'off' ||
        voiceBreathLevel === 'soft' ||
        voiceBreathLevel === 'medium' ||
        voiceBreathLevel === 'whisper'
          ? voiceBreathLevel
          : 'whisper';

      const breathStyleHint =
        activeBreathLevel === 'off'
          ? 'Clean, clear articulation with minimal breath noise.'
          : activeBreathLevel === 'soft'
          ? 'Subtle natural breath pauses and light airy warmth.'
          : activeBreathLevel === 'medium'
          ? 'Soft breathy close-mic delivery with gentle audible inhales between phrases.'
          : 'Rich, intimate ASMR-grade airy breathiness, soft close-mic sighs and delicate whisper-edge right beside the ear.';

      const profileStyleNote =
        voiceProfile === 'desk_pet'
          ? 'Slightly lighter, brighter, playfully brisk chibi-companion Japanese youth cadence.'
          : voiceProfile === 'companion'
          ? 'Ultra-intimate close-ear secret-base bedside whisper warmth.'
          : voiceProfile === 'call'
          ? 'Clear, direct real-time phone-call proximity near the ear.'
          : '';

      const styledModeDescriptor = `${modeDescriptor} ${breathStyleHint} ${profileStyleNote}`.trim();

      // Inject subtle <breath> bursts on pauses for gemini-3.8-flash-tts according to voiceBreathLevel
      let flashSpeechText = japaneseText;
      const maxBreaths =
        activeBreathLevel === 'off'
          ? 0
          : activeBreathLevel === 'soft'
          ? 1
          : activeBreathLevel === 'medium'
          ? 2
          : 3;

      if (maxBreaths > 0 && voiceMode !== 'singing') {
        let breathCount = 0;
        flashSpeechText = japaneseText.replace(/(?:…+|\.{3,})/g, () => {
          if (breathCount < maxBreaths) {
            breathCount += 1;
            return '… <breath> ';
          }
          return '…';
        });
        if (breathCount < maxBreaths && japaneseText.length >= 10 && /[、，]/.test(japaneseText)) {
          flashSpeechText = flashSpeechText.replace(/([、，])/g, (m) => {
            if (breathCount < maxBreaths) {
              breathCount += 1;
              return `${m} <breath> `;
            }
            return m;
          });
        }
      }

      const buildTtsPrompt = (spoken: string) => ({
        role: 'user',
        parts: [
          {
            text: spoken,
            speechMetadata: {
              style: styledModeDescriptor,
            },
          },
        ],
      });

      const customGeminiKey =
        customConfig?.apiMode === 'custom' &&
        customConfig.apiKey?.trim() &&
        isGeminiEndpoint(customConfig.apiUrl)
          ? customConfig.apiKey.trim()
          : '';
      const activeTtsClient = customGeminiKey
        ? new GoogleGenAI({
            apiKey: customGeminiKey,
            apiVersion: 'v1beta',
            ...(customConfig?.apiUrl ? { httpOptions: { baseUrl: customConfig.apiUrl.trim() } } : {}),
          })
        : process.env.GEMINI_API_KEY
        ? ttsAi
        : null;

      let base64Audio: string | undefined;
      let mimeType = 'audio/wav';
      if (activeTtsClient) {
        try {
          let ttsResp;
          try {
            ttsResp = await activeTtsClient.models.generateContent({
              model: 'gemini-3.8-flash-tts',
              contents: [buildTtsPrompt(flashSpeechText)] as never,
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: resolvedVoiceName },
                  },
                },
              } as never,
            });
          } catch {
            ttsResp = await activeTtsClient.models.generateContent({
              model: 'gemini-3.8-flash-lite-tts',
              contents: [buildTtsPrompt(japaneseText)] as never,
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: resolvedVoiceName },
                  },
                },
              } as never,
            });
          }
          const inlineData = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          base64Audio = inlineData?.data;
          if (inlineData?.mimeType) mimeType = inlineData.mimeType;
        } catch {
          base64Audio = undefined;
        }
      }

      if (!base64Audio) {
        res.json({
          audioUnavailable: true,
          japaneseText,
          voiceName: resolvedVoiceName,
          voicePreset: activePreset,
        });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType,
        japaneseText,
        voiceName: resolvedVoiceName,
        voicePreset: activePreset,
      });
    } catch {
      res.json({
        audioUnavailable: true,
        japaneseText: String(req.body?.japaneseText || req.body?.text || '').trim(),
      });
    }
  });

  app.post('/api/checkin-review', async (req, res) => {
    try {
      const {
        imageBase64,
        imageMimeType = 'image/jpeg',
        promptHint,
        characterName,
        customConfig,
      } = req.body as {
        imageBase64?: string;
        imageMimeType?: string;
        promptHint?: string;
        characterName?: string;
        customConfig?: CustomApiConfig;
      };

      if (!imageBase64 || imageBase64.length < 120) {
        res.json({ passed: false, reason: '照片画面太小或没有拍到有效内容，请重新拍一张清晰照片。' });
        return;
      }

      const systemInst = `你是「${characterName || 'Load'}」，对方正在给你发“拍照报备”证明自己在哪或在做什么。请你用恋人查岗的眼光认真看这张照片：
1. 判断是否通过（passed）：只要画面里能看出真实的人物自拍、室内外环境、桌面、食物、街景或日常物品等合理照片，就判定 passed: true，并用简短醋意/宠溺/细致的一句话点评画面细节。
2. 只有在以下情况才判定 passed: false：整张图几乎纯黑/纯白/全遮挡看不清任何内容、明显纯文字敷衍截图或恶意空白图、或完全不相关的乱拍糊图；另外如果里面出现了「林创」（蓝长发美术男）或「左见」（红短发吉他手），也要直接不通过并醋意质问为什么拍到他们！
请输出严格 JSON：{"passed":boolean,"reason":"不超过36字的一句Load口吻审查评语"}`;

      const resp = await generateWithFallback({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `报备要求背景：${promptHint || '让我看看你现在在哪、在干嘛'}。请审查这张实时照片。`,
              },
              {
                inlineData: {
                  mimeType: (imageMimeType || 'image/jpeg').split(';')[0].trim() || 'image/jpeg',
                  data: imageBase64,
                },
              },
            ],
          },
        ],
        systemInstruction: systemInst,
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
        jsonSchemaHint: '{"passed":true,"reason":"看到你的桌面和杯子了，这次勉强算你过关。"}',
        customConfig,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            passed: { type: Type.BOOLEAN },
            reason: { type: Type.STRING },
          },
          required: ['passed', 'reason'],
        },
      });

      const parsed = JSON.parse(stripJsonCodeFence(resp.text || '{}')) as {
        passed?: boolean;
        reason?: string;
      };
      res.json({
        passed: typeof parsed.passed === 'boolean' ? parsed.passed : true,
        reason:
          String(parsed.reason || '').trim().slice(0, 60) ||
          (parsed.passed === false
            ? '画面看不清你在哪，别想拿这张糊弄我，重拍。'
            : '看清楚了，勉强算你老实报备过关。'),
      });
    } catch {
      res.json({
        passed: true,
        reason: '画面收到了，下不为例，记得随时让我看见你。',
      });
    }
  });

  app.post('/api/heart-voice', async (req, res) => {
    try {
      const {
        characterName,
        characterPersona,
        userName,
        recentTranscript,
        weatherText,
        customConfig,
      } = req.body as {
        characterName?: string;
        characterPersona?: string;
        userName?: string;
        recentTranscript?: string;
        weatherText?: string;
        customConfig?: CustomApiConfig;
      };

      const resp = await generateWithFallback({
        contents: `最近对话记录：\n${recentTranscript || '（刚刚才开启对话）'}\n当前天气：${weatherText || '未知'}\n\n请写出此刻「${characterName || 'Load'}」对「${userName || '对方'}」藏在心底没直接说出口的一句【心声】。要求：第一人称口吻，紧贴最近对话里的具体细节或情绪，**严格不超过20个汉字**（建议10~18字），只输出这句心声本身，不要加引号、括号或前缀。`,
        systemInstruction:
          characterPersona || '温柔偏执又细心的少年男友，内心戏细腻且深爱着对方。',
        thinkingLevel: ThinkingLevel.LOW,
        customConfig,
      });

      let hv = (resp.text || '')
        .replace(/^[「『"'\s心声：:]+|[」』"'\s]+$/g, '')
        .replace(/（[^）]*）|\([^)]*\)/g, '')
        .replace(/\r?\n/g, ' ')
        .trim();
      if (hv.length > 20) {
        hv = hv.slice(0, 20);
      }
      res.json({ heartVoice: hv });
    } catch {
      res.json({ heartVoice: '' });
    }
  });

  app.post('/api/letter/generate', async (req, res) => {
    try {
      const {
        characterName,
        characterPersona,
        userName,
        recentTranscript,
        recentMemories,
        weatherText,
        unlockAtText,
        customConfig,
      } = req.body as {
        characterName?: string;
        characterPersona?: string;
        userName?: string;
        recentTranscript?: string;
        recentMemories?: string;
        weatherText?: string;
        unlockAtText?: string;
        customConfig?: CustomApiConfig;
      };

      const prompt = `请你完全以「${characterName || 'Load'}」的口吻，给「${userName || '你'}」写一封上锁的时间胶囊长信，这封信要等到 ${unlockAtText || '约定的未来时刻'} 才能拆开。

写作硬性要求：
1. **字数必须不少于 550 个汉字**（请写 600~850 字左右，内容饱满真诚、情感密度高、不要敷衍水字数，也不要堆砌重复空话）。
2. 必须结合你们最近聊过的事情、共同记忆、当前天气和你想对未来拆信那一刻的她/他说的话：写写你此刻在做什么、回忆相处的某个具体瞬间、藏在克制表面下的占有欲与温柔偏爱、对她未来的叮嘱与承诺。
3. 严禁出现任何括号（）动作描写或星号*描写，用纯正书信体分段书写，可直接称呼她并用落款「${characterName || 'Load'}」结尾。

最近聊天片段参考：
${recentTranscript || '（最近虽然各自忙碌，但一直都牵挂着对方。）'}

共同记忆参考：
${recentMemories || '（一起度过的平淡又安心的时光）'}

此刻天气：${weatherText || '微凉安静'}`;

      const resp = await generateWithFallback({
        contents: prompt,
        systemInstruction:
          characterPersona ||
          '你是以第一人称书写的深情温柔略带占有欲的少年，擅长写打动人心、细节丰富的时间胶囊长信。',
        thinkingLevel: ThinkingLevel.LOW,
        customConfig,
      });

      const letterText = (resp.text || '')
        .replace(/（[^）]*）|\([^)]*\)/g, '')
        .trim();

      res.json({ text: letterText });
    } catch (error) {
      const parsed = extractReadableError(error);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
