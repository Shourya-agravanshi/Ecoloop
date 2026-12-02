import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai';
import type {
  AiBagAnalysisResult,
  BagColor,
  DetectedItem,
  RecyclingRewardConfig,
  WasteMaterialCategory,
} from '../src/types.js';
import {
  calculateBagPurity,
  classifyPurity,
  DEFAULT_CLASSIFICATION_RULES,
  getBagColorRatePerKg,
  getPurityQualityFactor,
} from '../src/utils/recyclingPerformance.js';

export type RawVisionDetection = {
  nameEn: string;
  nameHi: string;
  materialType: 'organic' | 'plastic' | 'paper' | 'cardboard' | 'metal' | 'glass' | 'other';
  confidencePct: number;
  estimatedSharePct: number;
  segmentRegion?: string;
  noteEn?: string;
  noteHi?: string;
};

export interface VisionProviderOutput {
  modelUsed: string;
  provider: 'gemini' | 'ollama' | 'test_adapter';
  rawItems: RawVisionDetection[];
  advisoryNote?: string;
}

export type VisionAnalyzerFn = (params: {
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png';
  bagColor: BagColor;
  rewardConfig: RecyclingRewardConfig;
}) => Promise<VisionProviderOutput>;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function parseAndValidateImageDataUrl(input: {
  imageData?: string;
  mimeType?: string;
}): { ok: true; base64: string; mimeType: 'image/jpeg' | 'image/png'; bytesLength: number } | { ok: false; code: string; error: string } {
  const raw = String(input.imageData || '').trim();
  if (!raw) {
    return { ok: false, code: 'INVALID_IMAGE', error: 'No image data provided.' };
  }

  let mime = String(input.mimeType || '').toLowerCase().trim();
  let base64 = raw;

  const dataUrlMatch = raw.match(/^data:([^;]+);base64,(.+)$/s);
  if (dataUrlMatch) {
    mime = dataUrlMatch[1].toLowerCase().trim();
    base64 = dataUrlMatch[2].replace(/\s+/g, '');
  }

  if (mime === 'image/jpg') mime = 'image/jpeg';
  if (mime !== 'image/jpeg' && mime !== 'image/png') {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      error: `Unsupported image format '${mime || 'unknown'}'. Only JPG, JPEG, and PNG photographs are allowed.`,
    };
  }

  let buf: Buffer;
  try {
    buf = Buffer.from(base64, 'base64');
  } catch {
    return { ok: false, code: 'INVALID_IMAGE', error: 'Image payload is not valid base64 data.' };
  }

  if (buf.length < 32) {
    return { ok: false, code: 'INVALID_IMAGE', error: 'Uploaded image file appears empty or corrupted.' };
  }
  if (buf.length > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      code: 'IMAGE_TOO_LARGE',
      error: `Image size (${(buf.length / (1024 * 1024)).toFixed(1)} MB) exceeds 8.0 MB limit.`,
    };
  }

  // Verify magic bytes match claimed format to catch corrupted or spoofed files
  const isJpegMagic = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPngMagic =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;

  if (mime === 'image/jpeg' && !isJpegMagic) {
    return {
      ok: false,
      code: 'CORRUPTED_IMAGE',
      error: 'Corrupted or invalid JPEG image signature detected. Please upload a valid JPG/PNG photo.',
    };
  }
  if (mime === 'image/png' && !isPngMagic) {
    return {
      ok: false,
      code: 'CORRUPTED_IMAGE',
      error: 'Corrupted or invalid PNG image signature detected. Please upload a valid JPG/PNG photo.',
    };
  }

  return { ok: true, base64, mimeType: mime, bytesLength: buf.length };
}

export function classifyWasteMaterialForBag(
  item: RawVisionDetection,
  bagColor: BagColor,
  rewardConfig: RecyclingRewardConfig
): { isCorrectForBag: boolean; noteEn: string; noteHi: string } {
  const rules = rewardConfig.classificationRules || DEFAULT_CLASSIFICATION_RULES;
  const labelLower = `${item.nameEn} ${item.materialType}`.toLowerCase();

  const matchesGreenRule =
    item.materialType === 'organic' ||
    rules.greenAllowed.some((kw) => labelLower.includes(kw.toLowerCase()));
  const matchesBlueRule =
    ['plastic', 'paper', 'cardboard', 'metal', 'glass'].includes(item.materialType) ||
    rules.blueAllowed.some((kw) => labelLower.includes(kw.toLowerCase()));

  if (bagColor === 'green') {
    if (matchesGreenRule && !['plastic', 'paper', 'cardboard', 'metal', 'glass'].includes(item.materialType)) {
      return {
        isCorrectForBag: true,
        noteEn: item.noteEn || 'Accepted biodegradable / wet waste for Green bag',
        noteHi: item.noteHi || 'हरे बैग के लिए स्वीकार्य जैविक कचरा',
      };
    }
    return {
      isCorrectForBag: false,
      noteEn: item.noteEn || 'Contaminant for Green bag — non-biodegradable / dry item belongs in Blue bag',
      noteHi: item.noteHi || 'हरे बैग में मिलावट — यह सामग्री नीले बैग में डालें',
    };
  }

  // Blue Bag
  if (matchesBlueRule && !matchesGreenRule) {
    return {
      isCorrectForBag: true,
      noteEn: item.noteEn || 'Accepted dry recyclable material for Blue bag',
      noteHi: item.noteHi || 'नीले बैग के लिए स्वीकार्य सूखा पुनर्चक्रण योग्य कचरा',
    };
  }
  if (matchesGreenRule || item.materialType === 'organic') {
    return {
      isCorrectForBag: false,
      noteEn: item.noteEn || 'Wet/organic contaminant in Blue bag — belongs in Green biodegradable bag',
      noteHi: item.noteHi || 'नीले बैग में गीला/जैविक कचरा — इसे हरे बैग में डालें',
    };
  }
  return {
    isCorrectForBag: item.materialType !== 'other' ? true : false,
    noteEn:
      item.materialType !== 'other'
        ? item.noteEn || 'Dry recyclable material for Blue bag'
        : item.noteEn || 'Unrecognized / potentially contaminated item — requires physical inspection',
    noteHi:
      item.materialType !== 'other'
        ? item.noteHi || 'नीले बैग के लिए सूखा कचरा'
        : item.noteHi || 'अस्पष्ट सामग्री — भौतिक जांच आवश्यक',
  };
}

export function buildStructuredBagAnalysis(params: {
  bagColor: BagColor;
  measuredWeightKg?: number | null;
  mimeType: string;
  vision: VisionProviderOutput;
  rewardConfig: RecyclingRewardConfig;
}): AiBagAnalysisResult {
  const { bagColor, measuredWeightKg, mimeType, vision, rewardConfig } = params;
  const rawItems = vision.rawItems.slice(0, 16);

  const rawShareSum = rawItems.reduce(
    (s, it) => s + Math.max(1, Number(it.estimatedSharePct) || 0),
    0
  );

  const detectedItems: DetectedItem[] = rawItems.map((it) => {
    const normalizedShare =
      rawShareSum > 0
        ? Number(((Math.max(1, Number(it.estimatedSharePct) || 0) / rawShareSum) * 100).toFixed(1))
        : Number((100 / Math.max(1, rawItems.length)).toFixed(1));
    const conf = Math.max(1, Math.min(99, Math.round(Number(it.confidencePct) || 80)));
    const cls = classifyWasteMaterialForBag(it, bagColor, rewardConfig);
    return {
      nameEn: it.nameEn,
      nameHi: it.nameHi || it.nameEn,
      confidencePct: conf,
      isCorrectForBag: cls.isCorrectForBag,
      noteEn: cls.noteEn,
      noteHi: cls.noteHi,
      materialCategory: it.materialType,
      estimatedSharePct: normalizedShare,
      segmentRegion: it.segmentRegion,
    };
  });

  // Ensure shares sum cleanly to 100.0
  const shareTotal = detectedItems.reduce((s, d) => s + (d.estimatedSharePct || 0), 0);
  if (detectedItems.length > 0 && Math.abs(shareTotal - 100) >= 0.05) {
    detectedItems[0].estimatedSharePct = Number(
      Math.max(0, (detectedItems[0].estimatedSharePct || 0) + (100 - shareTotal)).toFixed(1)
    );
  }

  const averageConfidencePct =
    detectedItems.length > 0
      ? Math.round(
          detectedItems.reduce((s, it) => s + it.confidencePct, 0) / detectedItems.length
        )
      : 0;

  const estimatedCleanSharePct = Number(
    Math.min(
      100,
      Math.max(
        0,
        detectedItems
          .filter((d) => d.isCorrectForBag)
          .reduce((s, d) => s + (d.estimatedSharePct || 0), 0)
      )
    ).toFixed(1)
  );
  const estimatedContaminatedSharePct = Number(Math.max(0, 100 - estimatedCleanSharePct).toFixed(1));

  const validMeasured =
    typeof measuredWeightKg === 'number' && Number.isFinite(measuredWeightKg) && measuredWeightKg > 0
      ? Number(measuredWeightKg.toFixed(2))
      : null;

  const acceptedWeightKg =
    validMeasured !== null
      ? Number(((validMeasured * estimatedCleanSharePct) / 100).toFixed(2))
      : null;
  const contaminatedWeightKg =
    validMeasured !== null && acceptedWeightKg !== null
      ? Number(Math.max(0, validMeasured - acceptedWeightKg).toFixed(2))
      : null;

  const purityPct =
    validMeasured !== null && acceptedWeightKg !== null
      ? calculateBagPurity(acceptedWeightKg, validMeasured)
      : estimatedCleanSharePct;

  const purityCategory = classifyPurity(purityPct, rewardConfig);
  const band = getPurityQualityFactor(purityPct, rewardConfig);
  const ratePerKgInr = getBagColorRatePerKg(bagColor, rewardConfig);
  const estimatedRewardInr =
    validMeasured !== null
      ? Number((validMeasured * ratePerKgInr * band.factor).toFixed(2))
      : null;

  // Determine dominant accepted waste category (defaults to 'other' for green bag)
  let primaryWasteCategory: WasteMaterialCategory = 'other';
  if (bagColor === 'blue') {
    const validMats: WasteMaterialCategory[] = ['plastic', 'paper', 'cardboard', 'glass', 'metal'];
    const bestItem = [...detectedItems]
      .filter((i) => i.isCorrectForBag && validMats.includes(i.materialCategory as WasteMaterialCategory))
      .sort((a, b) => (b.estimatedSharePct || 0) - (a.estimatedSharePct || 0))[0];
    primaryWasteCategory = (bestItem?.materialCategory as WasteMaterialCategory) || 'plastic';
  }

  return {
    analysisId: `AI-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    modelUsed: vision.modelUsed,
    provider: vision.provider,
    bagColor,
    analyzedAt: new Date().toISOString(),
    imageMimeType: mimeType,
    detectedItems,
    averageConfidencePct,
    purityPct,
    purityCategory,
    estimatedCleanSharePct,
    estimatedContaminatedSharePct,
    weightMeasurementSource: validMeasured !== null ? 'measured_input' : 'visual_estimate_no_scale',
    totalWeightKg: validMeasured,
    acceptedWeightKg,
    contaminatedWeightKg,
    primaryWasteCategory,
    ratePerKgInr,
    payoutBandLabel: band.label,
    payoutMultiplier: band.factor,
    estimatedRewardInr,
    verificationStatus: 'awaiting_worker_verification',
    advisoryNote:
      vision.advisoryNote ||
      (validMeasured !== null
        ? 'Estimated purity & weights combine computer-vision composition segmentation with the entered bag weight. Physical weighing scale verification is still required before wallet credit.'
        : 'Photo analysis alone cannot measure physical weight. Showing visual composition estimate; connect a weighing scale or submit for worker weight verification before wallet credit.'),
  };
}

export class AiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function buildWasteInspectionPrompt(
  bagColor: BagColor,
  rules: RecyclingRewardConfig['classificationRules']
): string {
  return [
    `You are an expert municipal solid-waste visual inspector for EcoLoop (India).`,
    `Carefully inspect the uploaded photograph and identify every distinct visible waste item or object group inside it.`,
    `Selected bag colour: ${bagColor.toUpperCase()} (${bagColor === 'green' ? 'Biodegradable Wet Waste' : 'Dry Recyclable Waste'}).`,
    `Green Bag rules allow: ${rules.greenAllowed.join(', ')}.`,
    `Blue Bag rules allow: ${rules.blueAllowed.join(', ')}.`,
    `For each distinct waste object or material segment visible in the photograph, estimate:`,
    `- nameEn (specific item name, e.g. "Clear PET Plastic Bottle", "Banana Peels", "Foil Snack Wrapper")`,
    `- nameHi (Hindi translation of item name)`,
    `- materialType: strictly one of "organic" | "plastic" | "paper" | "cardboard" | "metal" | "glass" | "other"`,
    `- confidencePct: your visual recognition certainty from 1 to 99 (do NOT confuse with bag purity)`,
    `- estimatedSharePct: estimated visual area/volume share of the bag occupied by this item (all shares should sum roughly to 100)`,
    `- segmentRegion: where in the image it appears (e.g. "center", "top-left", "bottom-right")`,
    `- noteEn / noteHi: short segregation note relative to ${bagColor} bag.`,
    `Only report waste items genuinely visible in this image. If the image shows no waste at all, return an empty rawItems list and explain in advisoryNote.`,
  ].join('\n');
}

function getFirebaseAiApp(): FirebaseApp | null {
  const apiKey = (process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY)?.trim();
  const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID)?.trim();
  const appId = (process.env.FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID)?.trim();
  if (!apiKey || !projectId || !appId) {
    return null;
  }

  const existing = getApps().find((a) => a.name === 'ecoloop-ai-logic');
  if (existing) return existing;

  return initializeApp(
    {
      apiKey,
      authDomain: (process.env.FIREBASE_AUTH_DOMAIN || process.env.VITE_FIREBASE_AUTH_DOMAIN)?.trim(),
      projectId,
      storageBucket: (process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET)?.trim(),
      messagingSenderId: (process.env.FIREBASE_MESSAGING_SENDER_ID || process.env.VITE_FIREBASE_MESSAGING_SENDER_ID)?.trim(),
      appId,
    },
    'ecoloop-ai-logic'
  );
}

export const defaultGeminiVisionAnalyzer: VisionAnalyzerFn = async ({
  imageBase64,
  mimeType,
  bagColor,
  rewardConfig,
}) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const hasRealGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  const ollamaModel = process.env.OLLAMA_VISION_MODEL?.trim();
  const rules = rewardConfig.classificationRules || DEFAULT_CLASSIFICATION_RULES;
  const configuredModel = process.env.GEMINI_VISION_MODEL?.trim();
  const candidateModels = Array.from(
    new Set(
      [
        configuredModel,
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
      ].filter((m): m is string => Boolean(m))
    )
  );
  const prompt = buildWasteInspectionPrompt(bagColor, rules);

  if (hasRealGeminiKey) {
    const ai = new GoogleGenAI({ apiKey });

    let lastErr: any = null;
    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType, data: imageBase64 } },
                { text: prompt },
              ],
            },
          ],
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                rawItems: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      nameEn: { type: Type.STRING },
                      nameHi: { type: Type.STRING },
                      materialType: {
                        type: Type.STRING,
                        enum: ['organic', 'plastic', 'paper', 'cardboard', 'metal', 'glass', 'other'],
                      },
                      confidencePct: { type: Type.NUMBER },
                      estimatedSharePct: { type: Type.NUMBER },
                      segmentRegion: { type: Type.STRING },
                      noteEn: { type: Type.STRING },
                      noteHi: { type: Type.STRING },
                    },
                    required: ['nameEn', 'materialType', 'confidencePct', 'estimatedSharePct'],
                  },
                },
                advisoryNote: { type: Type.STRING },
              },
              required: ['rawItems'],
            },
          },
        });

        const text = response.text || '';
        let parsed: { rawItems?: RawVisionDetection[]; advisoryNote?: string } = {};
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new AiServiceError(
            502,
            'AI_PARSE_ERROR',
            'Vision model returned an unreadable response. Please retry scanning the photograph.'
          );
        }

        return {
          modelUsed: model,
          provider: 'gemini',
          rawItems: Array.isArray(parsed.rawItems) ? parsed.rawItems : [],
          advisoryNote: parsed.advisoryNote,
        };
      } catch (err: any) {
        if (err instanceof AiServiceError) {
          throw err;
        }
        lastErr = err;
        const status = Number(err?.status || err?.statusCode || 0);
        const msg = String(err?.message || '');
        const isRetryableModelErr =
          status === 404 ||
          status === 429 ||
          status === 503 ||
          /not found|quota|rate limit|resource_exhausted|overloaded|unavailable/i.test(msg);
        if (isRetryableModelErr) {
          continue;
        }
        if (status === 401 || status === 403 || /api key|permission_denied/i.test(msg)) {
          throw new AiServiceError(
            401,
            'INVALID_GEMINI_KEY',
            'Gemini API key was rejected or lacks access. Create a free API key at https://aistudio.google.com/apikey (no billing required) and save it as GEMINI_API_KEY.'
          );
        }
        throw err;
      }
    }

    const lastStatus = Number(lastErr?.status || lastErr?.statusCode || 0);
    const lastMsg = String(lastErr?.message || '');
    if (lastStatus === 429 || /quota|rate limit|resource_exhausted/i.test(lastMsg)) {
      throw new AiServiceError(
        429,
        'GEMINI_FREE_TIER_LIMIT',
        'Gemini Free Tier request quota is temporarily full. Wait 30–60 seconds and click Retry Analysis (you are on the $0 Free Tier and will not be charged).'
      );
    }
    throw new AiServiceError(
      502,
      'GEMINI_VISION_ERROR',
      lastMsg || 'All Gemini vision models failed to analyze this photo. Please retry in a moment.'
    );
  }

  // Free Spark-tier Firebase AI Logic (Gemini Developer API) when Firebase Web App config is present
  const firebaseAiApp = getFirebaseAiApp();
  if (firebaseAiApp) {
    const fbAi = getAI(firebaseAiApp, { backend: new GoogleAIBackend() });
    const fbSchema = Schema.object({
      properties: {
        rawItems: Schema.array({
          items: Schema.object({
            properties: {
              nameEn: Schema.string(),
              nameHi: Schema.string(),
              materialType: Schema.enumString({
                enum: ['organic', 'plastic', 'paper', 'cardboard', 'metal', 'glass', 'other'],
              }),
              confidencePct: Schema.number(),
              estimatedSharePct: Schema.number(),
              segmentRegion: Schema.string(),
              noteEn: Schema.string(),
              noteHi: Schema.string(),
            },
            optionalProperties: ['nameHi', 'segmentRegion', 'noteEn', 'noteHi'],
          }),
        }),
        advisoryNote: Schema.string(),
      },
      optionalProperties: ['advisoryNote'],
    });

    let lastFbErr: any = null;
    for (const modelName of candidateModels) {
      try {
        const model = getGenerativeModel(fbAi, {
          model: modelName,
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: fbSchema,
          },
        });
        const response = await model.generateContent([
          { type: 'inlineData', inlineData: { mimeType, data: imageBase64 } },
          prompt,
        ]);
        const text = response.response.text() || '';
        let parsed: { rawItems?: RawVisionDetection[]; advisoryNote?: string } = {};
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new AiServiceError(
            502,
            'AI_PARSE_ERROR',
            'Vision model returned an unreadable response. Please retry scanning the photograph.'
          );
        }

        return {
          modelUsed: modelName,
          provider: 'gemini',
          rawItems: Array.isArray(parsed.rawItems) ? parsed.rawItems : [],
          advisoryNote: parsed.advisoryNote,
        };
      } catch (err: any) {
        if (err instanceof AiServiceError) {
          throw err;
        }
        lastFbErr = err;
        const msg = String(err?.message || '');
        if (/404|429|503|not found|no longer available|quota|rate limit|resource_exhausted|overloaded|unavailable/i.test(msg)) {
          continue;
        }
        throw new AiServiceError(
          502,
          'GEMINI_VISION_ERROR',
          msg || 'Firebase AI Logic vision inspection failed. Please retry.'
        );
      }
    }

    const lastFbMsg = String(lastFbErr?.message || '');
    if (/429|quota|rate limit|resource_exhausted/i.test(lastFbMsg)) {
      throw new AiServiceError(
        429,
        'GEMINI_FREE_TIER_LIMIT',
        'Firebase AI Logic free-tier rate limit reached. Wait 30–60 seconds and click Retry Analysis (no billing/charges incurred).'
      );
    }
    throw new AiServiceError(
      502,
      'GEMINI_VISION_ERROR',
      lastFbMsg || 'Firebase AI Logic Gemini models could not analyze this photo right now.'
    );
  }

  if (ollamaModel) {
    const ollamaUrl = process.env.OLLAMA_URL?.trim() || 'http://127.0.0.1:11434/api/chat';
    const res = await fetch(ollamaUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: ollamaModel,
        stream: false,
        format: 'json',
        messages: [
          {
            role: 'user',
            content: `Analyze this ${bagColor} waste bag image and return JSON {"rawItems":[{"nameEn","nameHi","materialType":"organic|plastic|paper|cardboard|metal|glass|other","confidencePct":number,"estimatedSharePct":number,"segmentRegion","noteEn","noteHi"}],"advisoryNote":string}.`,
            images: [imageBase64],
          },
        ],
      }),
    });
    if (!res.ok) {
      throw new AiServiceError(
        502,
        'OLLAMA_VISION_FAILED',
        `Local Ollama vision model request failed (HTTP ${res.status}).`
      );
    }
    const json = (await res.json()) as any;
    const content = json?.message?.content || '{}';
    const parsed = JSON.parse(content);
    return {
      modelUsed: ollamaModel,
      provider: 'ollama',
      rawItems: Array.isArray(parsed.rawItems) ? parsed.rawItems : [],
      advisoryNote: parsed.advisoryNote,
    };
  }

  throw new AiServiceError(
    503,
    'AI_MODEL_NOT_CONFIGURED',
    'AI vision service is not configured on this server. Set GEMINI_API_KEY (or OLLAMA_VISION_MODEL for local Ollama vision) in .env / environment secrets to analyze real waste photographs.'
  );
};
