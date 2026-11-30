import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'replast-illustrations')
  : path.resolve(process.cwd(), '.cache', 'illustrations');

export interface IllustrationResult {
  imageUrl: string;
  cached: boolean;
}

export class IllustrationApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'IllustrationApiError';
    this.status = status;
    this.code = code;
  }
}

const memoryUrlCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<IllustrationResult>>();

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function buildCacheHash(projectName: string, visualPrompt: string): string {
  const normalized = `${projectName.trim().toLowerCase()}::${visualPrompt.trim().toLowerCase()}`;
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
}

function findExistingCachedFile(hash: string): string | null {
  ensureCacheDir();
  for (const ext of ['png', 'jpg', 'webp']) {
    const filename = `${hash}.${ext}`;
    const fullPath = path.resolve(CACHE_DIR, filename);
    if (!fullPath.startsWith(CACHE_DIR + path.sep)) {
      continue;
    }
    if (fs.existsSync(fullPath)) {
      return filename;
    }
  }
  return null;
}

export function resolveCachedIllustrationPath(filename: string): string | null {
  if (!/^[a-f0-9]{24}\.(png|jpg|webp)$/.test(filename)) {
    return null;
  }
  ensureCacheDir();
  const fullPath = path.resolve(CACHE_DIR, filename);
  if (!fullPath.startsWith(CACHE_DIR + path.sep)) {
    return null;
  }
  return fs.existsSync(fullPath) ? fullPath : null;
}

function extensionFromMime(mimeType: string): 'png' | 'jpg' | 'webp' {
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('webp')) return 'webp';
  return 'png';
}

function buildDiyIllustrationPrompt(params: {
  projectName: string;
  visualPrompt?: string;
  description?: string;
  plasticTypes?: string[];
}): string {
  const baseScene = params.visualPrompt?.trim()
    ? params.visualPrompt.trim()
    : `A finished DIY upcycled craft project: ${params.projectName}. ${params.description || ''}`.trim();

  const materialContext =
    params.plasticTypes && params.plasticTypes.length > 0
      ? `Clearly crafted from recycled ${params.plasticTypes.join(' and ')} household plastic.`
      : 'Clearly showing the transformed recycled plastic container as the primary structure.';

  return [
    baseScene,
    materialContext,
    'Clean, realistic DIY editorial product photography on a bright wooden craft table or pale stone surface with soft natural window daylight and shallow depth of field.',
    'Show the finished, practical, tidy handmade object cleanly centered in frame.',
    'Strictly no text, no labels, no typography, no watermarks, no brand logos, and no overlaid graphics anywhere in the image.',
  ].join(' ');
}

export async function getOrGenerateProjectIllustration(params: {
  projectName: string;
  visualPrompt?: string;
  description?: string;
  plasticTypes?: string[];
}): Promise<IllustrationResult> {
  const cleanName = params.projectName.trim().slice(0, 140);
  const cleanPrompt = (params.visualPrompt || params.description || cleanName).trim().slice(0, 500);
  const hash = buildCacheHash(cleanName, cleanPrompt);

  const memHit = memoryUrlCache.get(hash);
  if (memHit) {
    return { imageUrl: memHit, cached: true };
  }

  const diskFilename = findExistingCachedFile(hash);
  if (diskFilename) {
    const url = `/api/illustrations/${diskFilename}`;
    memoryUrlCache.set(hash, url);
    return { imageUrl: url, cached: true };
  }

  const pending = inFlightCache.get(hash);
  if (pending) {
    return pending;
  }

  const generationPromise = (async (): Promise<IllustrationResult> => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new IllustrationApiError(
        'Image generation is unavailable because GEMINI_API_KEY is not configured on the server.',
        503,
        'MISSING_GEMINI_KEY',
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const fullPrompt = buildDiyIllustrationPrompt({
      projectName: cleanName,
      visualPrompt: cleanPrompt,
      description: params.description,
      plasticTypes: params.plasticTypes,
    });

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_IMAGE_MODEL,
        contents: {
          parts: [{ text: fullPrompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: '4:3',
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          const ext = extensionFromMime(mime);
          const filename = `${hash}.${ext}`;
          ensureCacheDir();
          const targetPath = path.resolve(CACHE_DIR, filename);
          if (!targetPath.startsWith(CACHE_DIR + path.sep)) {
            throw new IllustrationApiError('Invalid cache path.', 500, 'CACHE_PATH_ERROR');
          }
          fs.writeFileSync(targetPath, Buffer.from(part.inlineData.data, 'base64'));
          const imageUrl = `/api/illustrations/${filename}`;
          memoryUrlCache.set(hash, imageUrl);
          return { imageUrl, cached: false };
        }
      }

      throw new IllustrationApiError(
        'Gemini did not return an image part for this project.',
        502,
        'NO_IMAGE_RETURNED',
      );
    } catch (err) {
      if (err instanceof IllustrationApiError) {
        throw err;
      }

      const message = err instanceof Error ? err.message : String(err);
      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        throw new IllustrationApiError(
          'Image generation quota reached. Showing illustrated craft blueprint instead.',
          429,
          'QUOTA_EXCEEDED',
        );
      }
      if (message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID') || message.includes('400')) {
        throw new IllustrationApiError(
          'A billing-enabled Gemini API key in Settings → Secrets is required for live project illustrations.',
          403,
          'KEY_OR_BILLING_REQUIRED',
        );
      }
      throw new IllustrationApiError(
        'Unable to generate project illustration right now.',
        502,
        'IMAGE_GENERATION_FAILED',
      );
    } finally {
      inFlightCache.delete(hash);
    }
  })();

  inFlightCache.set(hash, generationPromise);
  return generationPromise;
}
