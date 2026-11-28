import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  SarvamApiError,
  analyzePlasticImage,
  chatWithGeneralAssistant,
  chatWithPlasticAssistant,
  chatWithUnifiedAssistant,
  generateCombinedProjects,
  synthesizeSpeechWithSarvam,
  transcribeAudioWithSarvam,
} from './server/sarvam.ts';
import {
  IllustrationApiError,
  getOrGenerateProjectIllustration,
  resolveCachedIllustrationPath,
} from './server/illustrations.ts';

const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Please upload a JPEG, PNG, WebP, or GIF image.'));
    }
  },
});

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
]);

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (ALLOWED_AUDIO_MIME_TYPES.has(baseMime) || baseMime.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format for speech recognition.'));
    }
  },
});

function verifyImageMagicBytes(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 12) return false;
  if (mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimetype === 'image/gif') {
    const header = buffer.subarray(0, 6).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
  }
  if (mimetype === 'image/webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    return riff === 'RIFF' && webp === 'WEBP';
  }
  return false;
}

// Simple in-memory per-IP sliding window rate limiter for AI endpoints
const rateWindowMs = 60_000;
const maxRequestsPerWindow = 20;
const requestLog = new Map<string, number[]>();

function rateLimitMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const timestamps = (requestLog.get(ip) || []).filter((ts) => now - ts < rateWindowMs);
  if (timestamps.length >= maxRequestsPerWindow) {
    res.status(429).json({
      error: 'Too many scan requests in a short period. Please wait a minute before trying again.',
      code: 'LOCAL_RATE_LIMIT',
    });
    return;
  }
  timestamps.push(now);
  requestLog.set(ip, timestamps);
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      sarvamConfigured: Boolean(process.env.SARVAM_API_KEY?.trim()),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() &&
          process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY',
      ),
    });
  });

  app.get('/api/illustrations/:filename', (req, res) => {
    const filePath = resolveCachedIllustrationPath(req.params.filename);
    if (!filePath) {
      res.status(404).json({ error: 'Cached illustration not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post('/api/project-illustration', rateLimitMiddleware, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const projectName = typeof body.projectName === 'string' ? body.projectName.trim() : '';
    const visualPrompt = typeof body.visualPrompt === 'string' ? body.visualPrompt.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const plasticTypes = Array.isArray(body.plasticTypes)
      ? body.plasticTypes.filter((t): t is string => typeof t === 'string').slice(0, 6)
      : undefined;

    if (!projectName && !visualPrompt) {
      res.status(400).json({ error: 'projectName or visualPrompt is required.' });
      return;
    }

    try {
      const result = await getOrGenerateProjectIllustration({
        projectName: projectName || 'Upcycled Plastic Project',
        visualPrompt,
        description,
        plasticTypes,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof IllustrationApiError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      console.error('Unexpected /api/project-illustration error:', err);
      res.status(500).json({ error: 'Failed to generate project illustration.' });
    }
  });

  app.post('/api/analyze', rateLimitMiddleware, (req, res) => {
    upload.single('image')(req, res, async (uploadErr) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'Image exceeds the 8 MB limit. Please choose a smaller photo.' });
          return;
        }
        res.status(400).json({ error: uploadErr.message || 'Invalid image upload.' });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select or capture a plastic item photo to analyze.' });
        return;
      }

      if (!verifyImageMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Uploaded file does not match a valid JPEG, PNG, WebP, or GIF image.' });
        return;
      }

      try {
        const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
        const result = await analyzePlasticImage(dataUri);
        res.json({ result });
      } catch (err) {
        if (err instanceof SarvamApiError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        console.error('Unexpected /api/analyze error:', err);
        res.status(500).json({ error: 'Failed to analyze image. Please try again.' });
      }
    });
  });

  app.post('/api/combine', rateLimitMiddleware, (req, res) => {
    upload.array('images', 5)(req, res, async (uploadErr) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError) {
          if (uploadErr.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({ error: 'One of the images exceeds the 8 MB limit.' });
            return;
          }
          if (uploadErr.code === 'LIMIT_UNEXPECTED_FILE') {
            res.status(400).json({ error: 'Please upload between 2 and 5 images.' });
            return;
          }
        }
        res.status(400).json({ error: uploadErr.message || 'Invalid multi-image upload.' });
        return;
      }

      const files = Array.isArray(req.files) ? req.files : [];
      if (files.length < 2 || files.length > 5) {
        res.status(400).json({ error: 'Upload between 2 and 5 plastic item photos to generate combined projects.' });
        return;
      }

      for (const file of files) {
        if (!verifyImageMagicBytes(file.buffer, file.mimetype)) {
          res.status(400).json({ error: `File "${file.originalname}" is not a valid image.` });
          return;
        }
      }

      try {
        const dataUris = files.map(
          (file) => `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
        );
        const result = await generateCombinedProjects(dataUris);
        res.json({ result });
      } catch (err) {
        if (err instanceof SarvamApiError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        console.error('Unexpected /api/combine error:', err);
        res.status(500).json({ error: 'Failed to generate combined projects. Please try again.' });
      }
    });
  });

  app.post('/api/chat', rateLimitMiddleware, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message) {
      res.status(400).json({ error: 'Please enter a follow-up question to ask RePlast AI.' });
      return;
    }

    if (message.length > 1000) {
      res.status(400).json({ error: 'Question is too long. Please keep follow-up questions under 1,000 characters.' });
      return;
    }

    const scanContextRaw =
      body.scanContext && typeof body.scanContext === 'object' && !Array.isArray(body.scanContext)
        ? (body.scanContext as Record<string, unknown>)
        : null;

    if (!scanContextRaw || typeof scanContextRaw.objectName !== 'string') {
      res.status(400).json({ error: 'Scan analysis context is required before asking follow-up questions.' });
      return;
    }

    const selectedProject =
      body.selectedProject && typeof body.selectedProject === 'object' && !Array.isArray(body.selectedProject)
        ? (body.selectedProject as Parameters<typeof chatWithPlasticAssistant>[0]['selectedProject'])
        : null;

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (entry): entry is { role: 'user' | 'assistant'; content: string } =>
              Boolean(entry) &&
              typeof entry === 'object' &&
              ((entry as { role?: unknown }).role === 'user' ||
                (entry as { role?: unknown }).role === 'assistant') &&
              typeof (entry as { content?: unknown }).content === 'string',
          )
          .slice(-10)
      : [];

    const language = typeof body.language === 'string' ? body.language.trim().slice(0, 32) : 'auto';
    const voiceMode = body.voiceMode === true;

    try {
      const chatResponse = await chatWithPlasticAssistant({
        message,
        scanContext: scanContextRaw as unknown as Parameters<typeof chatWithPlasticAssistant>[0]['scanContext'],
        selectedProject,
        history,
        language,
        voiceMode,
      });
      res.json(chatResponse);
    } catch (err) {
      if (err instanceof SarvamApiError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      console.error('Unexpected /api/chat error:', err);
      res.status(500).json({ error: 'Unable to get a response from RePlast AI right now. Please try again.' });
    }
  });

  app.post('/api/chat/general', rateLimitMiddleware, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message) {
      res.status(400).json({ error: 'Please enter a message to ask RePlast AI.' });
      return;
    }

    if (message.length > 1000) {
      res.status(400).json({ error: 'Message is too long. Please keep questions under 1,000 characters.' });
      return;
    }

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (entry): entry is { role: 'user' | 'assistant'; content: string } =>
              Boolean(entry) &&
              typeof entry === 'object' &&
              ((entry as { role?: unknown }).role === 'user' ||
                (entry as { role?: unknown }).role === 'assistant') &&
              typeof (entry as { content?: unknown }).content === 'string',
          )
          .slice(-12)
      : [];

    const language = typeof body.language === 'string' ? body.language.trim().slice(0, 32) : 'auto';

    try {
      const chatResponse = await chatWithGeneralAssistant({
        message,
        history,
        language,
      });
      res.json(chatResponse);
    } catch (err) {
      if (err instanceof SarvamApiError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      console.error('Unexpected /api/chat/general error:', err);
      res.status(500).json({ error: 'Unable to get a response from RePlast AI right now. Please try again.' });
    }
  });

  app.post('/api/chat/unified', rateLimitMiddleware, (req, res) => {
    const parseMultipartIfNeeded = (next: () => void) => {
      if (req.is('multipart/form-data')) {
        upload.array('images', 3)(req, res, (uploadErr) => {
          if (uploadErr) {
            if (uploadErr instanceof multer.MulterError) {
              if (uploadErr.code === 'LIMIT_FILE_SIZE') {
                res.status(400).json({ error: 'One of the attached images exceeds the 8 MB limit.' });
                return;
              }
              if (uploadErr.code === 'LIMIT_UNEXPECTED_FILE') {
                res.status(400).json({ error: 'You can attach up to 3 images per message.' });
                return;
              }
            }
            res.status(400).json({ error: uploadErr.message || 'Invalid image attachment.' });
            return;
          }
          next();
        });
      } else {
        next();
      }
    };

    parseMultipartIfNeeded(async () => {
      try {
        const rawBody = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const parseJsonField = <T,>(val: unknown, fallback: T): T => {
          if (typeof val === 'string') {
            try {
              return JSON.parse(val) as T;
            } catch {
              return fallback;
            }
          }
          return (val as T) ?? fallback;
        };

        const message = typeof rawBody.message === 'string' ? rawBody.message.trim() : '';
        if (message.length > 1000) {
          res.status(400).json({ error: 'Message is too long. Keep messages under 1,000 characters.' });
          return;
        }

        const files = Array.isArray(req.files) ? req.files : [];
        if (files.length > 3) {
          res.status(400).json({ error: 'Attach up to 3 images at a time.' });
          return;
        }

        for (const file of files) {
          if (!verifyImageMagicBytes(file.buffer, file.mimetype)) {
            res.status(400).json({
              error: `Attached file "${file.originalname}" is not a valid JPEG, PNG, WebP, or GIF image.`,
            });
            return;
          }
        }

        if (!message && files.length === 0) {
          res.status(400).json({ error: 'Enter a message or attach at least one image.' });
          return;
        }

        const existingScansRaw = parseJsonField<unknown[]>(rawBody.attachedScans, []);
        const existingScans = Array.isArray(existingScansRaw)
          ? existingScansRaw.filter(
              (s): s is Parameters<typeof chatWithPlasticAssistant>[0]['scanContext'] =>
                Boolean(s) && typeof s === 'object' && typeof (s as { objectName?: unknown }).objectName === 'string',
            )
          : [];

        const selectedProjectRaw = parseJsonField<unknown>(rawBody.selectedProject, null);
        const selectedProject =
          selectedProjectRaw && typeof selectedProjectRaw === 'object' && !Array.isArray(selectedProjectRaw)
            ? (selectedProjectRaw as Parameters<typeof chatWithPlasticAssistant>[0]['selectedProject'])
            : null;

        const historyRaw = parseJsonField<unknown[]>(rawBody.history, []);
        const history = Array.isArray(historyRaw)
          ? historyRaw
              .filter(
                (entry): entry is { role: 'user' | 'assistant'; content: string } =>
                  Boolean(entry) &&
                  typeof entry === 'object' &&
                  ((entry as { role?: unknown }).role === 'user' ||
                    (entry as { role?: unknown }).role === 'assistant') &&
                  typeof (entry as { content?: unknown }).content === 'string',
              )
              .slice(-12)
          : [];

        const language =
          typeof rawBody.language === 'string' ? rawBody.language.trim().slice(0, 32) : 'auto';
        const voiceMode =
          rawBody.voiceMode === true || rawBody.voiceMode === 'true';

        // Analyze newly attached images using existing Sarvam AI vision pipeline
        const analyzedScans =
          files.length > 0
            ? await Promise.all(
                files.map((file) => {
                  const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
                  return analyzePlasticImage(dataUri);
                }),
              )
            : [];

        const combinedScans = [...existingScans, ...analyzedScans];

        const chatResponse = await chatWithUnifiedAssistant({
          message,
          scans: combinedScans,
          newlyAddedCount: analyzedScans.length,
          selectedProject,
          history,
          language,
          voiceMode,
        });

        res.json({
          ...chatResponse,
          ...(analyzedScans.length > 0 ? { analyzedScans } : {}),
        });
      } catch (err) {
        if (err instanceof SarvamApiError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        console.error('Unexpected /api/chat/unified error:', err);
        res.status(500).json({ error: 'Unable to get a response from RePlast AI right now. Please try again.' });
      }
    });
  });

  app.post('/api/voice/stt', rateLimitMiddleware, (req, res) => {
    audioUpload.single('audio')(req, res, async (uploadErr) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'Audio recording exceeds the 10 MB limit.', code: 'AUDIO_TOO_LARGE' });
          return;
        }
        res.status(400).json({ error: uploadErr.message || 'Invalid audio recording.', code: 'INVALID_AUDIO' });
        return;
      }

      const file = req.file;
      if (!file || file.buffer.length < 100) {
        res.status(400).json({ error: 'No speech audio was captured. Please try speaking again.', code: 'EMPTY_AUDIO' });
        return;
      }

      const language =
        typeof req.body?.language === 'string' ? req.body.language.trim().slice(0, 32) : 'auto';

      try {
        const result = await transcribeAudioWithSarvam({
          buffer: file.buffer,
          mimetype: (file.mimetype || 'audio/webm').split(';')[0].trim(),
          originalname: file.originalname,
          language,
        });
        res.json(result);
      } catch (err) {
        if (err instanceof SarvamApiError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        console.error('Unexpected /api/voice/stt error:', err);
        res.status(500).json({ error: 'Failed to transcribe speech.', code: 'STT_ERROR' });
      }
    });
  });

  app.post('/api/voice/tts', rateLimitMiddleware, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const languageCode =
      typeof body.languageCode === 'string' ? body.languageCode.trim().slice(0, 32) : 'en-IN';

    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.', code: 'EMPTY_TTS_TEXT' });
      return;
    }

    try {
      const result = await synthesizeSpeechWithSarvam({ text, languageCode });
      res.json(result);
    } catch (err) {
      if (err instanceof SarvamApiError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      console.error('Unexpected /api/voice/tts error:', err);
      res.status(500).json({ error: 'Failed to synthesize voice response.', code: 'TTS_ERROR' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RePlast server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RePlast server:', err);
  process.exit(1);
});
