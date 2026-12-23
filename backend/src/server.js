require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const axios = require('axios');

const app = express();
const PORT = parseInt(process.env.PORT || '8080', 10);

// Trust proxy headers from Azure Container Apps ingress
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// Strict CORS configuration
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  'https://acornwise.com.au,https://www.acornwise.com.au,http://localhost:3000,http://127.0.0.1:3000'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Client-Session']
  })
);

app.use(express.json({ limit: '64kb' }));

// Burst rate limiter per IP
const burstLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests. Please pause for a moment and try fixing your code first.',
    code: 'RATE_LIMITED'
  }
});

// ============================================================================
// Cost Control, Caching & Quota State (In-Memory with Daily Reset)
// ============================================================================
const DAILY_BUDGET_USD = parseFloat(process.env.DAILY_BUDGET_USD || '5.0');
const MAX_DAILY_REQUESTS_PER_IP = parseInt(process.env.MAX_DAILY_REQUESTS_PER_IP || '25', 10);
const MAX_DEBUG_HINTS_PER_PROBLEM = parseInt(process.env.MAX_DEBUG_HINTS_PER_PROBLEM || '3', 10);
const MAX_REVIEWS_PER_PROBLEM = parseInt(process.env.MAX_REVIEWS_PER_PROBLEM || '1', 10);
const MAX_SOLUTIONS_PER_PROBLEM = parseInt(process.env.MAX_SOLUTIONS_PER_PROBLEM || '2', 10);
const INPUT_COST_PER_1M = parseFloat(process.env.INPUT_COST_PER_1M_USD || '2.5');
const OUTPUT_COST_PER_1M = parseFloat(process.env.OUTPUT_COST_PER_1M_USD || '10.0');

const MAX_CACHE_ENTRIES = 2000;
const responseCache = new Map();

let currentDayKey = getUtcDayKey();
let dailySpendUsd = 0;
let dailyTotalCalls = 0;
let dailyCacheHits = 0;
const ipDailyCounts = new Map(); // key: ip -> count
const ipProblemCounts = new Map(); // key: `${ip}:${problemId}:${type}` -> count

function getUtcDayKey() {
  return new Date().toISOString().slice(0, 10);
}

function resetDailyCountersIfNeeded() {
  const today = getUtcDayKey();
  if (today !== currentDayKey) {
    currentDayKey = today;
    dailySpendUsd = 0;
    dailyTotalCalls = 0;
    dailyCacheHits = 0;
    ipDailyCounts.clear();
    ipProblemCounts.clear();
  }
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str || '')).digest('hex').slice(0, 24);
}

function cacheGet(key) {
  if (!responseCache.has(key)) return null;
  const val = responseCache.get(key);
  // Refresh LRU order
  responseCache.delete(key);
  responseCache.set(key, val);
  dailyCacheHits += 1;
  return val;
}

function cacheSet(key, value) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    responseCache.delete(oldestKey);
  }
  responseCache.set(key, value);
}

function getClientKey(req) {
  return req.ip || req.headers['x-forwarded-for'] || 'unknown';
}

function checkQuotas(req, problemId, actionType) {
  resetDailyCountersIfNeeded();

  if (dailySpendUsd >= DAILY_BUDGET_USD) {
    return {
      ok: false,
      status: 503,
      code: 'BUDGET_EXHAUSTED',
      error: 'Daily AI coaching capacity has been reached. Cached hints remain available, and live AI will reset tomorrow.'
    };
  }

  const clientKey = getClientKey(req);
  const ipCount = ipDailyCounts.get(clientKey) || 0;
  if (ipCount >= MAX_DAILY_REQUESTS_PER_IP) {
    return {
      ok: false,
      status: 429,
      code: 'DAILY_IP_LIMIT',
      error: `You have reached today's AI coaching limit (${MAX_DAILY_REQUESTS_PER_IP} requests). Keep practising and come back tomorrow!`
    };
  }

  if (actionType === 'hint_debug') {
    const pKey = `${clientKey}:${problemId}:hint_debug`;
    const pCount = ipProblemCounts.get(pKey) || 0;
    if (pCount >= MAX_DEBUG_HINTS_PER_PROBLEM) {
      return {
        ok: false,
        status: 429,
        code: 'PROBLEM_HINT_LIMIT',
        error: `You have used all ${MAX_DEBUG_HINTS_PER_PROBLEM} live debug hints for this problem. Try reviewing your previous hints and testing with custom inputs.`
      };
    }
  }

  if (actionType === 'review') {
    const pKey = `${clientKey}:${problemId}:review`;
    const pCount = ipProblemCounts.get(pKey) || 0;
    if (pCount >= MAX_REVIEWS_PER_PROBLEM) {
      return {
        ok: false,
        status: 429,
        code: 'PROBLEM_REVIEW_LIMIT',
        error: 'You have already received an AI Code Review for this problem today.'
      };
    }
  }

  if (actionType === 'solution') {
    const pKey = `${clientKey}:${problemId}:solution`;
    const pCount = ipProblemCounts.get(pKey) || 0;
    if (pCount >= MAX_SOLUTIONS_PER_PROBLEM) {
      return {
        ok: false,
        status: 429,
        code: 'PROBLEM_SOLUTION_LIMIT',
        error: `You have already unlocked the solution for this problem (${MAX_SOLUTIONS_PER_PROBLEM} max per problem).`
      };
    }
  }

  return { ok: true, ipCount };
}

function recordQuotaUsage(req, problemId, actionType) {
  const clientKey = getClientKey(req);
  ipDailyCounts.set(clientKey, (ipDailyCounts.get(clientKey) || 0) + 1);
  const pKey = `${clientKey}:${problemId}:${actionType}`;
  ipProblemCounts.set(pKey, (ipProblemCounts.get(pKey) || 0) + 1);
  dailyTotalCalls += 1;
}

function recordTokenCost(usage) {
  if (!usage) return 0;
  const promptTokens = usage.prompt_tokens || 0;
  const completionTokens = usage.completion_tokens || 0;
  const cost =
    (promptTokens / 1_000_000) * INPUT_COST_PER_1M +
    (completionTokens / 1_000_000) * OUTPUT_COST_PER_1M;
  dailySpendUsd += cost;
  return cost;
}

// ============================================================================
// Azure OpenAI Helper (Matches vce_english / optiwealth Azure setup)
// ============================================================================
function selectDeployment(purpose, ipDailyCount) {
  const primary = process.env.AZURE_OPENAI_DEPLOYMENT || 'gpt-6.1-terra';
  const light = process.env.AZURE_OPENAI_LIGHT_DEPLOYMENT || '';
  if (!light) return primary;

  // Use light deployment for hints/errors or heavy users (>5 calls/day)
  if (purpose === 'hint' || purpose === 'error' || ipDailyCount >= 5) {
    return light;
  }
  return primary;
}

function selectReasoningEffort(purpose) {
  if (purpose === 'review' || purpose === 'solution') {
    return process.env.AZURE_OPENAI_REVIEW_REASONING_EFFORT || 'low';
  }
  return process.env.AZURE_OPENAI_HINT_REASONING_EFFORT || 'none';
}

function getAzureRequestConfig(purpose, ipDailyCount) {
  const apiKey = process.env.AZURE_OPENAI_KEY || '';
  if (!apiKey) {
    const err = new Error('AZURE_OPENAI_KEY is not configured on the server.');
    err.statusCode = 503;
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }

  const endpoint = (
    process.env.AZURE_OPENAI_ENDPOINT ||
    'https://optiwealth-fairbid-resource.cognitiveservices.azure.com/'
  ).replace(/\/+$/, '');
  const deployment = selectDeployment(purpose, ipDailyCount);
  const apiVersion = process.env.AZURE_OPENAI_API_VERSION || '2024-06-01';
  const url = `${endpoint}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;
  return { url, apiKey, deployment, reasoningEffort: selectReasoningEffort(purpose) };
}

async function callAzureOpenAI({ messages, maxCompletionTokens = 450, purpose = 'hint', ipDailyCount = 0 }) {
  const { url, apiKey, deployment, reasoningEffort } = getAzureRequestConfig(purpose, ipDailyCount);

  const response = await axios.post(
    url,
    {
      messages,
      max_completion_tokens: maxCompletionTokens,
      reasoning_effort: reasoningEffort
    },
    {
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json'
      },
      timeout: 45000
    }
  );

  const content = response.data?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    const err = new Error('Empty response received from Azure OpenAI.');
    err.statusCode = 502;
    err.code = 'EMPTY_AI_RESPONSE';
    throw err;
  }

  const estimatedCost = recordTokenCost(response.data?.usage);
  return {
    content,
    deployment,
    usage: response.data?.usage || null,
    estimatedCostUsd: Number(estimatedCost.toFixed(6))
  };
}

async function streamAzureOpenAI({ res, messages, maxCompletionTokens = 450, purpose = 'hint', ipDailyCount = 0, onComplete }) {
  const { url, apiKey, deployment, reasoningEffort } = getAzureRequestConfig(purpose, ipDailyCount);

  const upstream = await axios.post(
    url,
    {
      messages,
      max_completion_tokens: maxCompletionTokens,
      reasoning_effort: reasoningEffort,
      stream: true,
      stream_options: { include_usage: true }
    },
    {
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json'
      },
      responseType: 'stream',
      timeout: 45000
    }
  );

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  let buffer = '';
  let fullContent = '';
  let finalUsage = null;

  return new Promise((resolve, reject) => {
    upstream.data.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.usage) {
            finalUsage = parsed.usage;
          }
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            res.write(`data: ${JSON.stringify({ delta })}\n\n`);
          }
        } catch {
          // ignore partial JSON frames
        }
      }
    });

    upstream.data.on('end', () => {
      const trimmed = fullContent.trim();
      if (finalUsage) {
        recordTokenCost(finalUsage);
      } else if (trimmed) {
        // Fallback usage estimate when stream_options is omitted by endpoint
        recordTokenCost({ prompt_tokens: 250, completion_tokens: Math.ceil(trimmed.length / 4) });
      }
      if (trimmed && typeof onComplete === 'function') {
        onComplete(trimmed, deployment);
      }
      res.write(`data: ${JSON.stringify({ done: true, model: deployment, cached: false })}\n\n`);
      res.end();
      resolve(trimmed);
    });

    upstream.data.on('error', (err) => {
      reject(err);
    });
  });
}

function sanitizeCode(code) {
  const raw = String(code || '').slice(0, 4000);
  const lines = raw.split('\n');
  if (lines.length > 150) {
    return lines.slice(0, 150).join('\n') + '\n# ... (truncated to 150 lines)';
  }
  return raw;
}

function truncateText(text, maxLen = 1500) {
  const str = String(text || '');
  return str.length > maxLen ? str.slice(0, maxLen) + '...' : str;
}

// ============================================================================
// Routes
// ============================================================================

app.get('/health', (_req, res) => {
  resetDailyCountersIfNeeded();
  res.status(200).json({
    status: 'ok',
    service: 'acornwise-ai-coach-backend',
    deployment: process.env.AZURE_OPENAI_DEPLOYMENT || 'gpt-6.1-terra',
    aiConfigured: Boolean(process.env.AZURE_OPENAI_KEY),
    day: currentDayKey,
    dailyCalls: dailyTotalCalls,
    dailyCacheHits,
    budgetRemainingUsd: Number(Math.max(0, DAILY_BUDGET_USD - dailySpendUsd).toFixed(4))
  });
});

/**
 * POST /api/coach/hint
 * Body: { problemId, title, description, level (1|2|3), code?, failedTest?, errorMessage? }
 */
app.post('/api/coach/hint', burstLimiter, async (req, res) => {
  try {
    const { problemId, title, description, level, code = '', failedTest = null, errorMessage = '' } = req.body || {};

    if (!problemId || !title || !description) {
      return res.status(400).json({ error: 'Missing required fields: problemId, title, description.' });
    }

    const hintLevel = parseInt(level, 10);
    if (![1, 2, 3].includes(hintLevel)) {
      return res.status(400).json({ error: 'Invalid hint level. Must be 1, 2, or 3.' });
    }

    const cleanCode = sanitizeCode(code);
    const cleanDesc = truncateText(description, 1500);
    const cleanErr = truncateText(errorMessage, 600);
    const failedSummary = failedTest
      ? truncateText(
          `Input: ${JSON.stringify(failedTest.input)}\nExpected: ${failedTest.expected}\nActual: ${failedTest.actual}`,
          500
        )
      : '';

    // Level 1 & 2 are globally cached per problem (costs $0 after first student!)
    // Level 3 is cached per (problem + code + error/failedTest)
    const cacheKey =
      hintLevel <= 2
        ? `hint:${problemId}:L${hintLevel}`
        : `hint:${problemId}:L3:${sha256(cleanCode)}:${sha256(cleanErr + failedSummary)}`;

    const cached = cacheGet(cacheKey);
    if (cached) {
      return res.status(200).json({
        ...cached,
        cached: true
      });
    }

    const actionType = hintLevel === 3 ? 'hint_debug' : `hint_L${hintLevel}`;
    const quota = checkQuotas(req, problemId, actionType);
    if (!quota.ok) {
      return res.status(quota.status).json({ error: quota.error, code: quota.code });
    }

    let systemPrompt =
      'You are a supportive Python Basics tutor at AcornWise teaching Australian school students. ' +
      'Use clear, encouraging, beginner-friendly English. Never reveal the complete final Python solution.';
    let userPrompt = '';

    if (hintLevel === 1) {
      userPrompt =
        `Problem: ${title}\n${cleanDesc}\n\n` +
        'Give Hint Level 1 (Concept & Approach ONLY):\n' +
        '- Explain the core idea needed to solve this problem in 2-3 short bullet points.\n' +
        '- Do NOT write any Python code.';
    } else if (hintLevel === 2) {
      userPrompt =
        `Problem: ${title}\n${cleanDesc}\n\n` +
        'Give Hint Level 2 (Step-by-Step Structure / Pseudocode):\n' +
        '- Break the solution into 3-5 numbered plain-English steps (input, processing, output).\n' +
        '- Mention which Python building blocks help (e.g., input(), int(), for loop, if/else, list), without writing the full code.';
    } else {
      userPrompt =
        `Problem: ${title}\n${cleanDesc}\n\n` +
        `Student's Python code:\n\`\`\`python\n${cleanCode || '# (empty)'}\n\`\`\`\n` +
        (cleanErr ? `\nError message:\n${cleanErr}\n` : '') +
        (failedSummary ? `\nFailed test case:\n${failedSummary}\n` : '') +
        '\nGive Hint Level 3 (Targeted Debugging):\n' +
        '- Point out the exact bug or logic mismatch in the student\'s code.\n' +
        '- Guide them on how to fix it in 2-4 concise sentences without giving away the entire finished script.';
    }

    const wantsStream = Boolean(req.body?.stream);
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ];

    if (wantsStream) {
      await streamAzureOpenAI({
        res,
        messages,
        maxCompletionTokens: 450,
        purpose: 'hint',
        ipDailyCount: quota.ipCount,
        onComplete: (content, deployment) => {
          recordQuotaUsage(req, problemId, actionType);
          cacheSet(cacheKey, {
            success: true,
            level: hintLevel,
            hint: content,
            model: deployment,
            cached: false
          });
        }
      });
      return;
    }

    const aiResult = await callAzureOpenAI({
      messages,
      maxCompletionTokens: 450,
      purpose: 'hint',
      ipDailyCount: quota.ipCount
    });

    recordQuotaUsage(req, problemId, actionType);

    const payload = {
      success: true,
      level: hintLevel,
      hint: aiResult.content,
      model: aiResult.deployment,
      cached: false
    };
    cacheSet(cacheKey, payload);

    return res.status(200).json(payload);
  } catch (err) {
    console.error('[POST /api/coach/hint] Error:', err.response?.data || err.message);
    return res.status(err.statusCode || 500).json({
      error: err.code === 'AI_NOT_CONFIGURED' ? err.message : 'Unable to generate hint right now. Please try again shortly.',
      code: err.code || 'INTERNAL_ERROR'
    });
  }
});

/**
 * POST /api/coach/explain-error
 * Body: { problemId, title, code, errorMessage }
 */
app.post('/api/coach/explain-error', burstLimiter, async (req, res) => {
  try {
    const { problemId, title, code = '', errorMessage = '' } = req.body || {};
    if (!problemId || !errorMessage) {
      return res.status(400).json({ error: 'Missing required fields: problemId, errorMessage.' });
    }

    const cleanCode = sanitizeCode(code);
    const cleanErr = truncateText(errorMessage, 800);
    const cacheKey = `err:${problemId}:${sha256(cleanCode)}:${sha256(cleanErr)}`;

    const cached = cacheGet(cacheKey);
    if (cached) {
      return res.status(200).json({ ...cached, cached: true });
    }

    const quota = checkQuotas(req, problemId, 'hint_debug');
    if (!quota.ok) {
      return res.status(quota.status).json({ error: quota.error, code: quota.code });
    }

    const wantsStream = Boolean(req.body?.stream);
    const messages = [
      {
        role: 'system',
        content:
          'You are a friendly Python Basics tutor. Explain Python error messages simply for beginners in 3 short parts: ' +
          '1) What this error means in plain English, 2) Why it happened in their code, 3) What to check/fix. Do not write the full solution.'
      },
      {
        role: 'user',
        content:
          `Problem: ${title || problemId}\n\n` +
          `Student code:\n\`\`\`python\n${cleanCode}\n\`\`\`\n\n` +
          `Python error:\n${cleanErr}`
      }
    ];

    if (wantsStream) {
      await streamAzureOpenAI({
        res,
        messages,
        maxCompletionTokens: 400,
        purpose: 'error',
        ipDailyCount: quota.ipCount,
        onComplete: (content, deployment) => {
          recordQuotaUsage(req, problemId, 'hint_debug');
          cacheSet(cacheKey, {
            success: true,
            explanation: content,
            model: deployment,
            cached: false
          });
        }
      });
      return;
    }

    const aiResult = await callAzureOpenAI({
      messages,
      maxCompletionTokens: 400,
      purpose: 'error',
      ipDailyCount: quota.ipCount
    });

    recordQuotaUsage(req, problemId, 'hint_debug');

    const payload = {
      success: true,
      explanation: aiResult.content,
      model: aiResult.deployment,
      cached: false
    };
    cacheSet(cacheKey, payload);

    return res.status(200).json(payload);
  } catch (err) {
    console.error('[POST /api/coach/explain-error] Error:', err.response?.data || err.message);
    return res.status(err.statusCode || 500).json({
      error: err.code === 'AI_NOT_CONFIGURED' ? err.message : 'Unable to explain error right now.',
      code: err.code || 'INTERNAL_ERROR'
    });
  }
});

/**
 * POST /api/coach/review
 * Body: { problemId, title, description, code }
 */
app.post('/api/coach/review', burstLimiter, async (req, res) => {
  try {
    const { problemId, title, description, code = '' } = req.body || {};
    if (!problemId || !title || !code.trim()) {
      return res.status(400).json({ error: 'Missing required fields: problemId, title, code.' });
    }

    const cleanCode = sanitizeCode(code);
    const cleanDesc = truncateText(description || '', 1500);
    const cacheKey = `review:${problemId}:${sha256(cleanCode)}`;

    const cached = cacheGet(cacheKey);
    if (cached) {
      return res.status(200).json({ ...cached, cached: true });
    }

    const quota = checkQuotas(req, problemId, 'review');
    if (!quota.ok) {
      return res.status(quota.status).json({ error: quota.error, code: quota.code });
    }

    const wantsStream = Boolean(req.body?.stream);
    const messages = [
      {
        role: 'system',
        content:
          'You are a senior Python educator reviewing a student\'s passing solution for AcornWise Python Basics. ' +
          'Keep feedback concise, encouraging, and practical. Format your response with these short markdown sections:\n' +
          '**What You Did Well** (1-2 bullets)\n' +
          '**How to Make It Cleaner / More Pythonic** (1-2 bullets)\n' +
          '**Complexity & Edge Cases** (1-2 sentences)\n' +
          '**Suggested Cleaner Version** (short Python code block, only if meaningful improvement exists)'
      },
      {
        role: 'user',
        content:
          `Problem: ${title}\n${cleanDesc}\n\n` +
          `Passing Student Solution:\n\`\`\`python\n${cleanCode}\n\`\`\``
      }
    ];

    if (wantsStream) {
      await streamAzureOpenAI({
        res,
        messages,
        maxCompletionTokens: 650,
        purpose: 'review',
        ipDailyCount: quota.ipCount,
        onComplete: (content, deployment) => {
          recordQuotaUsage(req, problemId, 'review');
          cacheSet(cacheKey, {
            success: true,
            review: content,
            model: deployment,
            cached: false
          });
        }
      });
      return;
    }

    const aiResult = await callAzureOpenAI({
      messages,
      maxCompletionTokens: 650,
      purpose: 'review',
      ipDailyCount: quota.ipCount
    });

    recordQuotaUsage(req, problemId, 'review');

    const payload = {
      success: true,
      review: aiResult.content,
      model: aiResult.deployment,
      cached: false
    };
    cacheSet(cacheKey, payload);

    return res.status(200).json(payload);
  } catch (err) {
    console.error('[POST /api/coach/review] Error:', err.response?.data || err.message);
    return res.status(err.statusCode || 500).json({
      error: err.code === 'AI_NOT_CONFIGURED' ? err.message : 'Unable to generate code review right now.',
      code: err.code || 'INTERNAL_ERROR'
    });
  }
});

/**
 * POST /api/coach/solution
 * Body: { problemId, title, description, code?, failedTest?, errorMessage?, stream? }
 * Generates a working solution adapted from the student's own code, plus a clear explanation.
 */
app.post('/api/coach/solution', burstLimiter, async (req, res) => {
  try {
    const { problemId, title, description, code = '', failedTest = null, errorMessage = '' } = req.body || {};
    if (!problemId || !title || !description) {
      return res.status(400).json({ error: 'Missing required fields: problemId, title, description.' });
    }

    const cleanCode = sanitizeCode(code);
    const cleanDesc = truncateText(description, 1500);
    const cleanErr = truncateText(errorMessage, 600);
    const failedSummary = failedTest
      ? truncateText(
          `Input: ${JSON.stringify(failedTest.input)}\nExpected: ${failedTest.expected}\nActual: ${failedTest.actual}`,
          500
        )
      : '';

    const cacheKey = `solution:${problemId}:${sha256(cleanCode)}:${sha256(cleanErr + failedSummary)}`;
    const cached = cacheGet(cacheKey);
    if (cached) {
      return res.status(200).json({ ...cached, cached: true });
    }

    const quota = checkQuotas(req, problemId, 'solution');
    if (!quota.ok) {
      return res.status(quota.status).json({ error: quota.error, code: quota.code });
    }

    const wantsStream = Boolean(req.body?.stream);
    const messages = [
      {
        role: 'system',
        content:
          'You are a supportive Python Basics tutor at AcornWise helping a student who could not solve the problem on their own. ' +
          'Build the complete working Python solution BASED DIRECTLY ON THE STUDENT\'S CODE—keep their variable names, structure, and approach wherever reasonable, fixing only what went wrong (if their code is empty or only comments, write a clean beginner-friendly solution). ' +
          'Make sure the solution reads from stdin with input() and matches the exact expected output format. ' +
          'Format your response concisely with these markdown sections:\n' +
          '**What Went Wrong** (1-2 clear sentences referencing their code)\n' +
          '**Working Solution (Based on Your Code)** (complete runnable ```python code block)\n' +
          '**How It Works** (2-4 short beginner-friendly bullet points explaining the key fixes)'
      },
      {
        role: 'user',
        content:
          `Problem: ${title}\n${cleanDesc}\n\n` +
          `Student's Attempt:\n\`\`\`python\n${cleanCode || '# (no code written yet)'}\n\`\`\`\n` +
          (cleanErr ? `\nError message:\n${cleanErr}\n` : '') +
          (failedSummary ? `\nFailed test case:\n${failedSummary}\n` : '')
      }
    ];

    if (wantsStream) {
      await streamAzureOpenAI({
        res,
        messages,
        maxCompletionTokens: 700,
        purpose: 'solution',
        ipDailyCount: quota.ipCount,
        onComplete: (content, deployment) => {
          recordQuotaUsage(req, problemId, 'solution');
          cacheSet(cacheKey, {
            success: true,
            solution: content,
            model: deployment,
            cached: false
          });
        }
      });
      return;
    }

    const aiResult = await callAzureOpenAI({
      messages,
      maxCompletionTokens: 700,
      purpose: 'solution',
      ipDailyCount: quota.ipCount
    });

    recordQuotaUsage(req, problemId, 'solution');

    const payload = {
      success: true,
      solution: aiResult.content,
      model: aiResult.deployment,
      cached: false
    };
    cacheSet(cacheKey, payload);

    return res.status(200).json(payload);
  } catch (err) {
    console.error('[POST /api/coach/solution] Error:', err.response?.data || err.message);
    return res.status(err.statusCode || 500).json({
      error: err.code === 'AI_NOT_CONFIGURED' ? err.message : 'Unable to generate solution right now.',
      code: err.code || 'INTERNAL_ERROR'
    });
  }
});

// CORS & generic error handler
app.use((err, _req, res, _next) => {
  if (err && err.message && err.message.startsWith('Origin not allowed by CORS')) {
    return res.status(403).json({ error: err.message, code: 'CORS_FORBIDDEN' });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
});

app.listen(PORT, () => {
  console.log(`AcornWise AI Coach Backend listening on port ${PORT}`);
});
