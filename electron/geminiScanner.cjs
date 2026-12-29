const https = require('https');

// Default Gemini 2.5 Flash free-tier settings & published paid-fallback rates (USD per 1M tokens)
const DEFAULT_GEMINI_CONFIG = {
  apiKey: '',
  model: 'gemini-3.5-flash-lite',
  freeDailyLimit: 250,     // Conservative default RPD (verify live at aistudio.google.com/rate-limit)
  freeRpmLimit: 10,        // Conservative default RPM
  freeTpmLimit: 250000,    // Typical Flash TPM
  inrPerUsd: 85,
  inputUsdPer1M: 0.30,
  outputUsdPer1M: 2.50,
  disableThinking: true    // Uses minimal/default reasoning (no invalid thinkingBudget:0 on Gemini 3.x)
};

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function monthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function ensureGeminiState(db) {
  db.settings = db.settings || {};
  db.settings.gemini = {
    ...DEFAULT_GEMINI_CONFIG,
    ...(db.settings.gemini || {})
  };
  // Auto-migrate retired legacy model ID for new users
  const rawModel = String(db.settings.gemini.model || '').trim().replace(/^models\//, '');
  if (!rawModel || rawModel === 'gemini-2.5-flash') {
    db.settings.gemini.model = 'gemini-3.5-flash-lite';
  } else {
    db.settings.gemini.model = rawModel;
  }
  db.geminiUsage = {
    dayKey: todayKey(),
    monthKey: monthKey(),
    requestsToday: 0,
    inputTokensToday: 0,
    outputTokensToday: 0,
    requestsThisMonth: 0,
    inputTokensThisMonth: 0,
    outputTokensThisMonth: 0,
    totalRequestsAllTime: 0,
    recentTimestamps: [],
    history: [],
    lastScanAt: null,
    lastError: null,
    ...(db.geminiUsage || {})
  };

  // Auto-rollover daily/monthly counters cleanly
  const tk = todayKey();
  const mk = monthKey();
  if (db.geminiUsage.dayKey !== tk) {
    db.geminiUsage.dayKey = tk;
    db.geminiUsage.requestsToday = 0;
    db.geminiUsage.inputTokensToday = 0;
    db.geminiUsage.outputTokensToday = 0;
  }
  if (db.geminiUsage.monthKey !== mk) {
    db.geminiUsage.monthKey = mk;
    db.geminiUsage.requestsThisMonth = 0;
    db.geminiUsage.inputTokensThisMonth = 0;
    db.geminiUsage.outputTokensThisMonth = 0;
  }
  // Prune rolling 60-second RPM window
  const cutoff = Date.now() - 60000;
  db.geminiUsage.recentTimestamps = (db.geminiUsage.recentTimestamps || []).filter(t => t >= cutoff);
  return { config: db.settings.gemini, usage: db.geminiUsage };
}

function maskApiKey(key) {
  const clean = String(key || '').trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

function estimatePaidCost(inputTokens, outputTokens, config) {
  const inUsd = (Number(inputTokens || 0) / 1_000_000) * Number(config.inputUsdPer1M || 0.30);
  const outUsd = (Number(outputTokens || 0) / 1_000_000) * Number(config.outputUsdPer1M || 2.50);
  const totalUsd = inUsd + outUsd;
  const totalInr = totalUsd * Number(config.inrPerUsd || 85);
  return {
    usd: Number(totalUsd.toFixed(6)),
    inr: Number(totalInr.toFixed(4))
  };
}

function buildPublicStatus(db) {
  const { config, usage } = ensureGeminiState(db);
  const dailyLimit = Math.max(1, Number(config.freeDailyLimit) || 250);
  const rpmLimit = Math.max(1, Number(config.freeRpmLimit) || 10);
  const tpmLimit = Math.max(1000, Number(config.freeTpmLimit) || 250000);

  const todayCostIfPaid = estimatePaidCost(usage.inputTokensToday, usage.outputTokensToday, config);
  const monthCostIfPaid = estimatePaidCost(usage.inputTokensThisMonth, usage.outputTokensThisMonth, config);
  const dailyPct = Math.min(100, Math.round((usage.requestsToday / dailyLimit) * 100));
  const rpmUsed = usage.recentTimestamps.length;

  return {
    configured: Boolean(String(config.apiKey || '').trim()),
    apiKeyMasked: maskApiKey(config.apiKey),
    model: config.model || 'gemini-3.5-flash-lite',
    freeDailyLimit: dailyLimit,
    freeRpmLimit: rpmLimit,
    freeTpmLimit: tpmLimit,
    disableThinking: config.disableThinking !== false,
    inrPerUsd: Number(config.inrPerUsd || 85),
    inputUsdPer1M: Number(config.inputUsdPer1M || 0.30),
    outputUsdPer1M: Number(config.outputUsdPer1M || 2.50),
    liveQuotaUrl: 'https://aistudio.google.com/rate-limit',
    aliasesCount: Object.keys(ensureAliases(db)).length,
    usage: {
      dayKey: usage.dayKey,
      monthKey: usage.monthKey,
      requestsToday: usage.requestsToday,
      remainingToday: Math.max(0, dailyLimit - usage.requestsToday),
      dailyPercentUsed: dailyPct,
      rpmUsedThisMinute: rpmUsed,
      rpmRemaining: Math.max(0, rpmLimit - rpmUsed),
      inputTokensToday: usage.inputTokensToday,
      outputTokensToday: usage.outputTokensToday,
      tokensToday: usage.inputTokensToday + usage.outputTokensToday,
      requestsThisMonth: usage.requestsThisMonth,
      inputTokensThisMonth: usage.inputTokensThisMonth,
      outputTokensThisMonth: usage.outputTokensThisMonth,
      tokensThisMonth: usage.inputTokensThisMonth + usage.outputTokensThisMonth,
      totalRequestsAllTime: usage.totalRequestsAllTime,
      todayCostIfPaidInr: todayCostIfPaid.inr,
      monthCostIfPaidInr: monthCostIfPaid.inr,
      monthCostIfPaidUsd: monthCostIfPaid.usd,
      lastScanAt: usage.lastScanAt,
      lastError: usage.lastError,
      history: (usage.history || []).slice(0, 20)
    }
  };
}

function recordUsageEntry(db, { inputTokens = 0, outputTokens = 0, status = 'OK', itemsCount = 0, summary = '', error = null }) {
  const { usage } = ensureGeminiState(db);
  const now = Date.now();
  usage.recentTimestamps.push(now);
  usage.requestsToday += 1;
  usage.requestsThisMonth += 1;
  usage.totalRequestsAllTime += 1;
  usage.inputTokensToday += Number(inputTokens) || 0;
  usage.outputTokensToday += Number(outputTokens) || 0;
  usage.inputTokensThisMonth += Number(inputTokens) || 0;
  usage.outputTokensThisMonth += Number(outputTokens) || 0;
  usage.lastScanAt = new Date(now).toISOString();
  usage.lastError = error || null;
  usage.history = [
    {
      at: new Date(now).toISOString(),
      status,
      itemsCount,
      summary: String(summary || '').slice(0, 80),
      inputTokens: Number(inputTokens) || 0,
      outputTokens: Number(outputTokens) || 0,
      error: error ? String(error).slice(0, 140) : null
    },
    ...(usage.history || [])
  ].slice(0, 25);
}

function postGeminiJson(model, apiKey, payload) {
  return new Promise((resolve, reject) => {
    const cleanModel = encodeURIComponent(String(model || 'gemini-3.5-flash-lite').trim().replace(/^models\//, ''));
    const bodyStr = JSON.stringify(payload);
    const req = https.request({
      hostname: 'generativelanguage.googleapis.com',
      port: 443,
      path: `/v1beta/models/${cleanModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyStr)
      },
      timeout: 35000
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = JSON.parse(data || '{}');
        } catch (e) {
          return reject(new Error(`Invalid response from Gemini API (HTTP ${res.statusCode})`));
        }
        if (res.statusCode >= 400) {
          const msg = parsed?.error?.message || `Gemini API HTTP ${res.statusCode}`;
          const err = new Error(msg);
          err.statusCode = res.statusCode;
          err.raw = parsed;
          return reject(err);
        }
        resolve(parsed);
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Gemini API request timed out after 35s. Please try again.'));
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

function extractTextJson(apiResp) {
  const candidates = apiResp?.candidates || [];
  const parts = candidates[0]?.content?.parts || [];
  const text = parts.map(p => p.text || '').join('\n').trim();
  if (!text) throw new Error('Gemini returned an empty response for this image.');
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (_) {}
    }
    throw new Error('Could not parse structured JSON from Gemini output.');
  }
}

function normalizeAliasKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s\-\/+]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ensureAliases(db) {
  if (!db.productAliases || typeof db.productAliases !== 'object' || Array.isArray(db.productAliases)) {
    db.productAliases = {};
  }
  return db.productAliases;
}

function saveProductAlias(db, { alias, englishAlias = '', partCode }) {
  const aliases = ensureAliases(db);
  const code = String(partCode || '').trim();
  if (!code) throw new Error('Part code is required to save an alias.');
  const prod = db.products?.[code] || Object.values(db.products || {}).find(p => String(p?.partCode || '').toUpperCase() === code.toUpperCase());
  if (!prod) throw new Error(`Product "${code}" not found in catalog.`);

  const canonicalCode = prod.partCode;
  const savedKeys = [];
  const candidates = [alias, englishAlias];
  for (const raw of candidates) {
    const label = String(raw || '').trim();
    if (!label || label.length < 2) continue;
    const key = normalizeAliasKey(label);
    if (!key || key.length < 2) continue;
    aliases[key] = {
      key,
      label,
      partCode: canonicalCode,
      updatedAt: new Date().toISOString()
    };
    savedKeys.push(key);
  }
  if (savedKeys.length === 0) {
    throw new Error('Alias text must be at least 2 characters.');
  }
  return { savedKeys, partCode: canonicalCode, aliases: listProductAliases(db) };
}

function deleteProductAlias(db, keyOrLabel) {
  const aliases = ensureAliases(db);
  const raw = String(keyOrLabel || '').trim();
  const norm = normalizeAliasKey(raw);
  let removed = false;
  if (raw && aliases[raw]) {
    delete aliases[raw];
    removed = true;
  } else if (norm && aliases[norm]) {
    delete aliases[norm];
    removed = true;
  }
  return { removed, aliases: listProductAliases(db) };
}

function listProductAliases(db) {
  const aliases = ensureAliases(db);
  const productsMap = db.products || {};
  return Object.entries(aliases)
    .map(([key, entry]) => {
      const prod = entry?.partCode ? productsMap[entry.partCode] : null;
      const isRegular = Boolean(prod?.isRegularlySold);
      const msp = prod ? Number(prod.msp ?? prod.tip ?? prod.ndp ?? 0) : 0;
      const catalogRate = prod && isRegular ? Number(prod.finalPriceWithTax || prod.mrp || 0) : null;
      return {
        key,
        label: entry?.label || key,
        partCode: entry?.partCode || '',
        updatedAt: entry?.updatedAt || null,
        exists: Boolean(prod),
        description: prod?.description || '',
        brand: prod?.brand || '',
        isRegularlySold: isRegular,
        catalogRate,
        msp
      };
    })
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

const GENERIC_STOP_TOKENS = new Set([
  'tyre', 'tire', 'tyres', 'tires', 'battery', 'batt', 'batteries',
  'oil', 'engine', 'charge', 'charges', 'labour', 'labor', 'service',
  'other', 'misc', 'item', 'items', 'part', 'parts', 'spare', 'spares',
  'new', 'old', 'pcs', 'nos', 'ltr', 'litre', 'liter', 'set', 'kit',
  'exide', 'ceat', 'mrf', 'bkt', 'amaron', 'amron', 'bajaj', 'cat', 'mg', 'india',
  'cleaner', 'fluid', 'water', 'acid', 'fitting', 'repair', 'work'
]);

function extractSearchTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\-\/+.\s]/g, ' ')
    .split(/\s+/)
    .map(t => t.replace(/^[.\-+]+|[.\-+]+$/g, ''))
    .filter(t => t.length >= 2);
}

function buildProductSummary(p) {
  const isRegular = Boolean(p.isRegularlySold);
  return {
    partCode: p.partCode,
    description: p.description || p.partCode,
    brand: p.brand || '',
    gst: p.gst || '18%',
    isRegularlySold: isRegular,
    catalogRate: isRegular ? Number(p.finalPriceWithTax || p.mrp || 0) : null,
    msp: Number(p.msp ?? p.tip ?? p.ndp ?? 0)
  };
}

function matchExtractedItemsToCatalog(rawItems, productsMap, aliasesMap = {}) {
  const products = Object.values(productsMap || {});
  const byCode = new Map();
  const indexed = [];
  for (const p of products) {
    if (!p?.partCode) continue;
    const upperCode = String(p.partCode).trim().toUpperCase();
    byCode.set(upperCode, p);
    if (Array.isArray(p.previousPartCodes)) {
      for (const old of p.previousPartCodes) {
        const oc = String(old || '').trim().toUpperCase();
        if (oc && !byCode.has(oc)) byCode.set(oc, p);
      }
    }
    const hay = `${p.partCode || ''} ${p.description || ''} ${p.brand || ''}`.toLowerCase();
    indexed.push({ p, hay, isRegular: Boolean(p.isRegularlySold) });
  }

  return (Array.isArray(rawItems) ? rawItems : []).map((it) => {
    const codeRaw = String(it.partCode || '').trim().toUpperCase();
    const descRaw = String(it.description || it.name || '').trim();
    const englishName = String(it.englishName || '').trim();
    const brandHint = String(it.brand || '').trim();
    const modelHint = String(it.modelHint || '').trim();

    let matched = null;
    let matchSource = '';
    let suggestedMatches = [];

    // 1. Exact Part Code (or previousPartCodes)
    if (codeRaw && byCode.has(codeRaw)) {
      matched = byCode.get(codeRaw);
      matchSource = 'CODE';
    }

    // 2. Saved Alias Memory (works for Hindi, Hinglish, and English shorthand)
    if (!matched) {
      const aliasCandidates = [descRaw, englishName, `${brandHint} ${modelHint}`.trim(), codeRaw];
      for (const cand of aliasCandidates) {
        const normKey = normalizeAliasKey(cand);
        if (!normKey || !aliasesMap?.[normKey]) continue;
        const targetCode = aliasesMap[normKey].partCode;
        const targetProd = productsMap?.[targetCode] || byCode.get(String(targetCode || '').toUpperCase());
        if (targetProd) {
          matched = targetProd;
          matchSource = 'ALIAS';
          break;
        }
      }
    }

    // 3. Smart English / Model / Brand token matching
    if (!matched) {
      const combinedQuery = [codeRaw, modelHint, brandHint, englishName, descRaw].filter(Boolean).join(' ');
      const uniqueTokens = [...new Set(extractSearchTokens(combinedQuery))];
      const specificTokens = uniqueTokens.filter(t => !GENERIC_STOP_TOKENS.has(t));
      const modelTokens = [...new Set(extractSearchTokens(`${codeRaw} ${modelHint}`))];

      if (uniqueTokens.length > 0) {
        const scored = [];
        for (const row of indexed) {
          const { p, hay, isRegular } = row;
          let matchedSpecific = 0;
          let matchedGeneric = 0;
          let matchedModel = 0;
          let exactPartSubstring = false;

          const pCodeLower = String(p.partCode || '').toLowerCase();
          for (const t of modelTokens) {
            if (t.length >= 3 && (pCodeLower === t || pCodeLower.includes(t))) {
              matchedModel += 1;
              if (pCodeLower === t) exactPartSubstring = true;
            }
          }
          for (const t of uniqueTokens) {
            if (hay.includes(t)) {
              if (GENERIC_STOP_TOKENS.has(t)) matchedGeneric += 1;
              else matchedSpecific += 1;
            }
          }
          if (matchedSpecific === 0 && matchedGeneric === 0 && matchedModel === 0) continue;

          // Score strongly favors specific/model tokens and Regular Store items
          const score =
            (exactPartSubstring ? 20 : 0) +
            matchedModel * 5 +
            matchedSpecific * 3 +
            matchedGeneric * 1 +
            (isRegular ? 0.5 : 0);

          scored.push({ p, score, matchedSpecific, matchedGeneric, matchedModel, exactPartSubstring, isRegular });
        }

        scored.sort((a, b) => b.score - a.score);
        suggestedMatches = scored.slice(0, 6).map(s => buildProductSummary(s.p));

        const top = scored[0];
        const second = scored[1];
        if (top) {
          const hasStrongModelHit = top.exactPartSubstring || (top.matchedModel >= 1 && modelTokens.length >= 1 && (!second || top.score - second.score >= 3));
          const hasStrongSpecificHit =
            specificTokens.length >= 2 &&
            top.matchedSpecific >= Math.max(2, Math.ceil(specificTokens.length * 0.7)) &&
            (!second || top.score - second.score >= 2);
          const hasSingleUniquePartHit =
            specificTokens.length === 1 &&
            specificTokens[0].length >= 4 &&
            /\d/.test(specificTokens[0]) &&
            top.matchedSpecific === 1 &&
            (!second || top.score - second.score >= 2.5);

          if (hasStrongModelHit || hasStrongSpecificHit || hasSingleUniquePartHit) {
            matched = top.p;
            matchSource = 'NAME';
          }
        }
      }
    }

    const qty = Number(it.qty) > 0 ? Number(it.qty) : 1;
    const extractedRate = it.rate !== undefined && it.rate !== null && it.rate !== '' && !Number.isNaN(Number(it.rate))
      ? Number(it.rate)
      : null;

    if (matched) {
      const isRegular = Boolean(matched.isRegularlySold);
      const msp = Number(matched.msp ?? matched.tip ?? matched.ndp ?? 0);
      const catalogRate = isRegular ? Number(matched.finalPriceWithTax || matched.mrp || 0) : null;
      const finalRate = extractedRate !== null ? extractedRate : (isRegular ? catalogRate : '');
      const rateSource = extractedRate !== null ? 'PAPER' : (isRegular ? 'CATALOG' : 'MISSING');
      const belowMsp = msp > 0 && finalRate !== '' && Number(finalRate) < msp;
      return {
        partCode: matched.partCode,
        description: matched.description || descRaw || matched.partCode,
        subDescription: String(it.note || '').trim(),
        qty,
        rate: finalRate,
        paperRate: extractedRate,
        rateSource,
        gst: matched.gst || it.gst || '18%',
        confidence: String(it.confidence || 'check').toLowerCase() === 'high' ? 'high' : 'check',
        matchType: isRegular ? 'REGULAR' : 'MASTER_ONLY',
        matchSource,
        isMasterOnly: !isRegular,
        msp,
        catalogRate,
        belowMsp,
        rawText: descRaw || codeRaw,
        englishName,
        brandHint,
        modelHint,
        suggestedMatches: suggestedMatches.filter(s => s.partCode !== matched.partCode).slice(0, 5)
      };
    }

    return {
      partCode: codeRaw,
      description: descRaw || codeRaw || 'Item',
      subDescription: String(it.note || '').trim(),
      qty,
      rate: extractedRate !== null ? extractedRate : '',
      paperRate: extractedRate,
      rateSource: extractedRate !== null ? 'PAPER' : 'MISSING',
      gst: it.gst ? (String(it.gst).includes('%') ? String(it.gst) : `${it.gst}%`) : '18%',
      confidence: String(it.confidence || 'check').toLowerCase() === 'high' ? 'high' : 'check',
      matchType: 'CUSTOM',
      matchSource: '',
      isMasterOnly: false,
      msp: 0,
      catalogRate: null,
      belowMsp: false,
      rawText: descRaw || codeRaw,
      englishName,
      brandHint,
      modelHint,
      suggestedMatches
    };
  });
}

function buildThinkingConfig(model, minimal) {
  if (!minimal) return {};
  const clean = String(model || '').toLowerCase();
  // Gemini 3.x rejects thinkingBudget: 0 with 400 INVALID_ARGUMENT — omit thinkingConfig to use default MINIMAL
  if (clean.includes('gemini-3')) return {};
  return { thinkingConfig: { thinkingBudget: 0 } };
}

async function testGeminiKey(db) {
  const { config } = ensureGeminiState(db);
  const apiKey = String(config.apiKey || '').trim();
  if (!apiKey) throw new Error('Please enter and save your Gemini API key first.');

  const payload = {
    contents: [{ parts: [{ text: 'Reply with exactly: OK' }] }],
    generationConfig: {
      maxOutputTokens: 64,
      ...buildThinkingConfig(config.model, config.disableThinking !== false)
    }
  };

  let resp;
  try {
    resp = await postGeminiJson(config.model, apiKey, payload);
  } catch (err) {
    const errLower = String(err.message || '').toLowerCase();
    if (payload.generationConfig.thinkingConfig && (errLower.includes('thinking') || errLower.includes('invalid argument') || err.statusCode === 400)) {
      delete payload.generationConfig.thinkingConfig;
      resp = await postGeminiJson(config.model, apiKey, payload);
    } else {
      recordUsageEntry(db, { status: 'ERROR', summary: 'API key test', error: err.message });
      throw err;
    }
  }

  const meta = resp?.usageMetadata || {};
  recordUsageEntry(db, {
    inputTokens: meta.promptTokenCount || 0,
    outputTokens: meta.candidatesTokenCount || 0,
    status: 'OK',
    itemsCount: 0,
    summary: 'API key test ping'
  });
  return { ok: true, model: config.model };
}

async function scanBillImageWithGemini(db, { imageBase64, mimeType = 'image/jpeg', preferredDocType = 'BILL' }) {
  const { config, usage } = ensureGeminiState(db);
  const apiKey = String(config.apiKey || '').trim();
  if (!apiKey) {
    throw new Error('Gemini API key not configured. Open the "Setup" tab inside Photo → Bill to paste your free Google AI Studio key.');
  }
  if (!imageBase64) {
    throw new Error('No bill photo received.');
  }

  const dailyLimit = Math.max(1, Number(config.freeDailyLimit) || 250);
  if (usage.requestsToday >= dailyLimit) {
    throw new Error(`Daily free-plan limit reached (${usage.requestsToday}/${dailyLimit} scans today). Check live quota at aistudio.google.com/rate-limit or adjust your cap in Setup.`);
  }
  const rpmLimit = Math.max(1, Number(config.freeRpmLimit) || 10);
  const nowMs = Date.now();
  const recentWindow = (usage.recentTimestamps || []).filter(ts => nowMs - Number(ts) < 60000);
  usage.recentTimestamps = recentWindow;
  if (recentWindow.length >= rpmLimit) {
    const err = new Error(`Per-minute free-plan limit reached (${recentWindow.length}/${rpmLimit} scans in last 60s). Please wait a few seconds and retry.`);
    err.statusCode = 429;
    throw err;
  }

  const cleanBase64 = String(imageBase64).replace(/^data:[^;]+;base64,/, '').trim();
  const promptText = [
    'You are extracting line items from an Indian auto spare parts / battery / tyre shop paper bill, handwritten counter slip, mechanic chit, or supplier invoice.',
    'Return ONLY valid JSON matching this exact schema (no markdown, no explanation):',
    '{"docType":"BILL or ESTIMATE","billNumber":"","customerName":"","customerPhone":"","customerAddress":"","vehicleNumber":"","vehicleModel":"","notes":"","items":[{"partCode":"","description":"","englishName":"","brand":"","modelHint":"","qty":1,"rate":null,"gst":"18%","note":"","confidence":"high or check"}]}',
    'Rules:',
    '- Read handwritten Hindi, English, or Hinglish carefully. If a digit is unclear or smudged, set confidence to "check".',
    '- Keep "description" faithful to what is written on the paper.',
    '- Always fill "englishName" with a short English translation/name for catalog search (e.g. "टायर (CEAT)" -> "CEAT Tyre", "बैटरी (Exide)" -> "Exide Battery", "ऑयल (Engine Oil)" -> "Engine Oil").',
    '- Fill "brand" if present (e.g. "Exide", "CEAT", "MRF", "BKT", "MG"), and "modelHint" with any exact model, Ah rating, or tyre size (e.g. "XP800", "45Ah", "12.4-28"). Leave blank if not written.',
    '- If rate/price is missing or crossed out ambiguously, set rate to null so the app can auto-fill from the store price list.',
    '- Keep qty numeric (default 1 if omitted). Keep rate as unit price if shown (if only total for qty>1 is shown, divide by qty).',
    '- Extract slip/bill number into "billNumber" if visible.',
    '- Do NOT invent items not present in the image.'
  ].join('\n');

  const payload = {
    contents: [{
      parts: [
        { text: promptText },
        { inline_data: { mime_type: mimeType || 'image/jpeg', data: cleanBase64 } }
      ]
    }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      ...buildThinkingConfig(config.model, config.disableThinking !== false)
    }
  };

  let resp;
  try {
    resp = await postGeminiJson(config.model, apiKey, payload);
  } catch (err) {
    const errLower = String(err.message || '').toLowerCase();
    if (payload.generationConfig.thinkingConfig && (errLower.includes('thinking') || errLower.includes('invalid argument') || err.statusCode === 400)) {
      delete payload.generationConfig.thinkingConfig;
      resp = await postGeminiJson(config.model, apiKey, payload);
    } else {
      const friendly = err.statusCode === 429
        ? 'Gemini Free Tier limit hit (HTTP 429). Wait 1 minute (RPM) or check live daily quota in Google AI Studio.'
        : err.message;
      recordUsageEntry(db, { status: 'ERROR', summary: 'Photo bill scan failed', error: friendly });
      const wrapped = new Error(friendly);
      wrapped.statusCode = err.statusCode || 500;
      throw wrapped;
    }
  }

  const parsed = extractTextJson(resp);
  const meta = resp?.usageMetadata || {};
  const inputTokens = Number(meta.promptTokenCount) || 0;
  const outputTokens = Number(meta.candidatesTokenCount) || 0;
  const matchedItems = matchExtractedItemsToCatalog(parsed.items, db.products, ensureAliases(db));

  recordUsageEntry(db, {
    inputTokens,
    outputTokens,
    status: 'OK',
    itemsCount: matchedItems.length,
    summary: `${parsed.customerName || 'Walk-in'} (${matchedItems.length} items)`
  });

  return {
    docType: String(parsed.docType || preferredDocType || 'BILL').toUpperCase() === 'ESTIMATE' ? 'ESTIMATE' : 'BILL',
    billNumber: String(parsed.billNumber || '').trim(),
    customerName: String(parsed.customerName || '').trim(),
    customerPhone: String(parsed.customerPhone || '').trim(),
    customerAddress: String(parsed.customerAddress || '').trim(),
    vehicleNumber: String(parsed.vehicleNumber || '').trim(),
    vehicleModel: String(parsed.vehicleModel || '').trim(),
    notes: String(parsed.notes || '').trim(),
    items: matchedItems,
    tokensUsed: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }
  };
}

const HINDI_NUM_WORDS = {
  ek: 1, one: 1, 'एक': 1,
  do: 2, two: 2, 'दो': 2,
  teen: 3, three: 3, 'तीन': 3,
  char: 4, chaar: 4, four: 4, 'चार': 4,
  paanch: 5, panch: 5, five: 5, 'पांच': 5, 'पाँच': 5,
  chhe: 6, cheh: 6, six: 6, 'छह': 6,
  saat: 7, sat: 7, seven: 7, 'सात': 7,
  aath: 8, eight: 8, 'आठ': 8,
  nau: 9, nine: 9, 'नौ': 9,
  das: 10, ten: 10, 'दस': 10,
  barah: 12, dozen: 12, 'बारह': 12
};

function extractQtyFromSpeech(text) {
  const lower = String(text || '').toLowerCase();
  const numQty = lower.match(/\b(\d{1,3})\s*(?:pc|pcs|piece|pieces|pis|nos|no|unit|units|nag|qty|battery|batteries|tyre|tyres|tire|litre|liter|l)?\b/);
  if (numQty) {
    const n = Number(numQty[1]);
    if (n > 0 && n < 500) return n;
  }
  for (const [word, val] of Object.entries(HINDI_NUM_WORDS)) {
    const re = new RegExp(`(?:^|\\s)${word}(?:\\s|$)`, 'i');
    if (re.test(lower)) return val;
  }
  return 1;
}

function extractRateFromSpeech(text) {
  const lower = String(text || '').toLowerCase().replace(/,/g, '');
  // Match explicit rate cues like "7500 ke hisaab se", "rate 8200", "₹500", "500 rs", "8 hazaar"
  const hazaarMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:hazaar|hazar|k)\b/);
  if (hazaarMatch) return Math.round(Number(hazaarMatch[1]) * 1000);
  const explicitMatch = lower.match(/(?:rate|price|rupee|rupees|rs\.?|₹|ka|ke|for|at)\s*(\d+(?:\.\d{1,2})?)/i)
    || lower.match(/(\d+(?:\.\d{1,2})?)\s*(?:rs\.?|rupee|rupees|ka|ke\s*hisaab|ke\s*hisab|mein|me)\b/i);
  if (explicitMatch) {
    const val = Number(explicitMatch[1]);
    if (val > 0 && val < 1000000) return val;
  }
  const standalone = lower.match(/\b(\d{2,6}(?:\.\d{1,2})?)\b/);
  if (standalone) {
    const val = Number(standalone[1]);
    if (val > 0 && val < 1000000) return val;
  }
  return null;
}

function parseVoiceTurnLocal(transcript, stage = 'CUSTOMER', db = {}) {
  const raw = String(transcript || '').trim();
  const lower = raw.toLowerCase();

  const isFinish = /\b(bas|done|finish|final|save|bill bana|save bill|complete|ho gaya|khatam|ready|banao)\b|बस|हो गया|खत्म|सेव|फाइनल/i.test(raw);
  const isSkip = /\b(skip|walk\s*in|walkin|cash customer|chhod|chhodo|nahi chahiye|blank|next|aage)\b|स्किप|छोड़ो|आगे|कैश/i.test(raw);
  const isAddNew = /\b(naya|new product|add new|add karo|naya product|register|jod|jodo)\b|नया|जोड़ो|ऐड/i.test(raw);
  const isBillOnly = /\b(bill only|sirf bill|custom|direct|aise hi|bina add)\b|सिर्फ बिल|ऐसे ही/i.test(raw);
  const isYes = /\b(haan|han|ha|yes|yep|yeah|ok|okay|theek|thik|sahi|confirm|correct|bilkul|pakka)\b|हाँ|हां|ठीक|सही|कन्फर्म/i.test(raw);
  const isNo = /\b(nahi|nahin|na|no|nope|wrong|galat|badal|change|retry|phir se|dubara)\b|नहीं|गलत|बदलो|दोबारा/i.test(raw);

  const phoneMatch = raw.replace(/\s+/g, '').match(/(?:\+?91)?([6-9]\d{9})/);
  const vehMatch = raw.toUpperCase().match(/\b([A-Z]{2}[\s\-]?\d{1,2}[\s\-]?[A-Z]{1,3}[\s\-]?\d{3,4})\b/);
  const isEstimate = /\b(estimate|kacha|kutcha|quotation|quote)\b|एस्टिमेट|कच्चा/i.test(raw);

  let intent = 'PROVIDE_INFO';
  let confirmAction = '';

  if (isAddNew && (stage === 'NOT_FOUND' || stage === 'PRODUCT' || stage === 'CONFIRM_ITEM')) {
    intent = 'ADD_NEW_PRODUCT';
    confirmAction = 'add_new';
  } else if (isBillOnly && (stage === 'NOT_FOUND' || stage === 'CONFIRM_ITEM')) {
    intent = 'BILL_ONLY';
    confirmAction = 'bill_only';
  } else if (isFinish && stage !== 'CUSTOMER') {
    intent = 'FINISH';
    confirmAction = 'finish';
  } else if (isSkip && (stage === 'CUSTOMER' || stage === 'DETAILS' || stage === 'MORE_OR_FINISH')) {
    intent = 'SKIP';
    confirmAction = 'skip';
  } else if (isYes && ['CONFIRM_ITEM', 'QTY_RATE', 'MORE_OR_FINISH', 'SUMMARY', 'NOT_FOUND'].includes(stage)) {
    intent = 'CONFIRM';
    confirmAction = 'yes';
  } else if (isNo && ['CONFIRM_ITEM', 'QTY_RATE', 'NOT_FOUND', 'SUMMARY'].includes(stage)) {
    intent = 'REJECT';
    confirmAction = 'no';
  }

  let customerName = '';
  if (stage === 'CUSTOMER' && intent === 'PROVIDE_INFO') {
    customerName = raw
      .replace(/\b(customer|ka|naam|name|hai|he|ji|mr|bhai|sahab|is|my|bill|for)\b/gi, ' ')
      .replace(/[^\p{L}\p{N}\s\.]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!customerName) customerName = raw;
  }

  let items = [];
  if (['PRODUCT', 'NOT_FOUND', 'MORE_OR_FINISH'].includes(stage) && intent === 'PROVIDE_INFO') {
    const qty = extractQtyFromSpeech(raw);
    const rate = /(?:rate|rs|₹|hisaab|hisab|hazaar|hazar)/i.test(raw) ? extractRateFromSpeech(raw) : null;
    const cleanedSearch = raw
      .replace(/\b(aur|and|ek|do|teen|char|paanch|chhe|saat|aath|nau|das|piece|pieces|pcs|pc|pis|nag|rate|price|rs|rupee|rupees|ke|ka|hisaab|hisab|se|hai|dena|dijiye|chahiye|daal|dal|add|karo|product|item|naam)\b/gi, ' ')
      .replace(/\b\d+(?:\.\d+)?\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const queryText = cleanedSearch || raw;
    items = matchExtractedItemsToCatalog(
      [{ partCode: '', description: queryText, englishName: queryText, qty, rate }],
      db.products || {},
      ensureAliases(db)
    );
  } else if (stage === 'QTY_RATE' && intent === 'PROVIDE_INFO') {
    const qty = extractQtyFromSpeech(raw);
    const rate = extractRateFromSpeech(raw);
    items = [{ qty, rate, rawOnly: true }];
  }

  return {
    intent,
    confirmAction,
    docType: isEstimate ? 'ESTIMATE' : '',
    customerName,
    customerPhone: phoneMatch ? phoneMatch[1] : '',
    vehicleNumber: vehMatch ? vehMatch[1].replace(/[\s\-]+/g, '').toUpperCase() : '',
    vehicleModel: '',
    items,
    qty: stage === 'QTY_RATE' ? extractQtyFromSpeech(raw) : null,
    rate: stage === 'QTY_RATE' ? extractRateFromSpeech(raw) : null,
    replyHinglish: '',
    usedAi: false,
    fallbackReason: 'LOCAL_MODE'
  };
}

async function parseVoiceBillingTurn(db, { transcript, stage = 'CUSTOMER', currentDraft = {} }) {
  const cleanText = String(transcript || '').trim();
  if (!cleanText) {
    throw new Error('Empty voice transcript.');
  }

  const { config, usage } = ensureGeminiState(db);
  const apiKey = String(config.apiKey || '').trim();
  const dailyLimit = Math.max(1, Number(config.freeDailyLimit) || 250);
  const rpmLimit = Math.max(1, Number(config.freeRpmLimit) || 10);
  const nowMs = Date.now();
  const recentWindow = (usage.recentTimestamps || []).filter(ts => nowMs - Number(ts) < 60000);
  usage.recentTimestamps = recentWindow;

  // Seamless ₹0 fallback when no Gemini key or quota reached
  if (!apiKey) {
    return parseVoiceTurnLocal(cleanText, stage, db);
  }
  if (usage.requestsToday >= dailyLimit) {
    return { ...parseVoiceTurnLocal(cleanText, stage, db), fallbackReason: 'DAILY_LIMIT_HIT' };
  }
  if (recentWindow.length >= rpmLimit) {
    return { ...parseVoiceTurnLocal(cleanText, stage, db), fallbackReason: 'RPM_LIMIT_HIT' };
  }

  const promptText = [
    'You are the brain of a Hindi/Hinglish/English voice billing assistant for an Indian auto spare parts, battery & tyre shop ("Shrisaimotor").',
    `Current guided step: ${stage}`,
    `Current bill draft: ${JSON.stringify({
      customerName: currentDraft?.customerName || '',
      customerPhone: currentDraft?.customerPhone || '',
      vehicleNumber: currentDraft?.vehicleNumber || '',
      itemsCount: Array.isArray(currentDraft?.items) ? currentDraft.items.length : 0,
      pendingProduct: currentDraft?.pendingProduct?.description || ''
    })}`,
    `User spoke: "${cleanText}"`,
    'Return ONLY valid JSON matching this exact schema (no markdown, no explanation):',
    '{"intent":"PROVIDE_INFO|CONFIRM|REJECT|ADD_NEW_PRODUCT|BILL_ONLY|FINISH|SKIP|UNKNOWN","confirmAction":"yes|no|add_new|bill_only|finish|skip|","docType":"BILL|ESTIMATE|","customerName":"","customerPhone":"","vehicleNumber":"","vehicleModel":"","qty":null,"rate":null,"items":[{"partCode":"","description":"","englishName":"","brand":"","modelHint":"","qty":1,"rate":null}],"replyHinglish":""}',
    'Rules:',
    '- Understand Hindi, Hinglish, and English naturally (e.g. "do" = 2, "paanch" = 5, "saat hazaar paanch sau" = 7500).',
    '- If the user gives customer name, phone, vehicle, AND products all in one sentence, extract ALL of them into customerName/customerPhone/vehicleNumber/items[] and set intent="PROVIDE_INFO".',
    '- If stage is CUSTOMER and user just says a person/shop name (e.g. "Ramesh Patel" or "Sharma Tractor"), put it in customerName (do NOT invent products).',
    '- If stage is DETAILS and user says phone number or vehicle number/model, fill customerPhone/vehicleNumber/vehicleModel.',
    '- If stage is QTY_RATE and user only states quantity/rate (e.g. "2 piece 7500 ke hisaab se"), fill qty and rate and keep items=[].',
    '- For each item, fill "englishName" with concise English search text (e.g. "Exide 35L battery" -> "Exide 35L", "fitting" -> "Fitting Charge"), fill "brand" and "modelHint" if mentioned, leave rate=null if not spoken.',
    '- If user wants to add an unknown product to the catalog ("naya product add karo"), set intent="ADD_NEW_PRODUCT", confirmAction="add_new".',
    '- If user says put it only on bill ("sirf bill pe likh do"), set intent="BILL_ONLY", confirmAction="bill_only".',
    '- If user says "bas / final / save / bill bana do / done", set intent="FINISH", confirmAction="finish".',
    '- If user confirms ("haan / ok / theek hai / yes / confirm"), set intent="CONFIRM", confirmAction="yes".',
    '- If user rejects ("nahi / galat / retry / no"), set intent="REJECT", confirmAction="no".',
    '- If user skips ("skip / walk in / cash / chhod do"), set intent="SKIP", confirmAction="skip".',
    '- Keep replyHinglish very short, polite, and natural (1 short sentence).'
  ].join('\n');

  const payload = {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      ...buildThinkingConfig(config.model, config.disableThinking !== false)
    }
  };

  try {
    let resp;
    try {
      resp = await postGeminiJson(config.model, apiKey, payload);
    } catch (err) {
      const errLower = String(err.message || '').toLowerCase();
      if (payload.generationConfig.thinkingConfig && (errLower.includes('thinking') || errLower.includes('invalid argument') || err.statusCode === 400)) {
        delete payload.generationConfig.thinkingConfig;
        resp = await postGeminiJson(config.model, apiKey, payload);
      } else {
        throw err;
      }
    }

    const parsed = extractTextJson(resp);
    const meta = resp?.usageMetadata || {};
    const inputTokens = Number(meta.promptTokenCount) || 0;
    const outputTokens = Number(meta.candidatesTokenCount) || 0;
    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    const matchedItems = rawItems.length > 0
      ? matchExtractedItemsToCatalog(rawItems, db.products || {}, ensureAliases(db))
      : [];

    recordUsageEntry(db, {
      inputTokens,
      outputTokens,
      status: 'OK',
      itemsCount: matchedItems.length,
      summary: `Voice: "${cleanText.slice(0, 40)}"`
    });

    return {
      intent: String(parsed.intent || 'PROVIDE_INFO').toUpperCase(),
      confirmAction: String(parsed.confirmAction || '').toLowerCase(),
      docType: String(parsed.docType || '').toUpperCase() === 'ESTIMATE' ? 'ESTIMATE' : (String(parsed.docType || '').toUpperCase() === 'BILL' ? 'BILL' : ''),
      customerName: String(parsed.customerName || '').trim(),
      customerPhone: String(parsed.customerPhone || '').replace(/\D/g, '').slice(-10),
      vehicleNumber: String(parsed.vehicleNumber || '').trim().toUpperCase(),
      vehicleModel: String(parsed.vehicleModel || '').trim(),
      qty: parsed.qty !== null && parsed.qty !== undefined && parsed.qty !== '' ? Number(parsed.qty) : null,
      rate: parsed.rate !== null && parsed.rate !== undefined && parsed.rate !== '' ? Number(parsed.rate) : null,
      items: matchedItems,
      replyHinglish: String(parsed.replyHinglish || '').trim(),
      usedAi: true,
      tokensUsed: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }
    };
  } catch (err) {
    // Never break counter billing on transient Gemini network/quota errors
    return {
      ...parseVoiceTurnLocal(cleanText, stage, db),
      fallbackReason: err.message || 'AI_ERROR'
    };
  }
}

module.exports = {
  DEFAULT_GEMINI_CONFIG,
  ensureGeminiState,
  buildPublicStatus,
  testGeminiKey,
  scanBillImageWithGemini,
  parseVoiceBillingTurn,
  parseVoiceTurnLocal,
  normalizeAliasKey,
  ensureAliases,
  saveProductAlias,
  deleteProductAlias,
  listProductAliases,
  matchExtractedItemsToCatalog
};
