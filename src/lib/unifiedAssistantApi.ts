import type {
  ChatMessage,
  PlasticChatResponse,
  ProjectRecommendation,
  ScanAnalysisResult,
} from '../types/replast';

export const ACCEPTED_CHAT_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
export const MAX_CHAT_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_CHAT_IMAGES_PER_TURN = 3;

export interface PendingImageAttachment {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  sizeBytes: number;
}

export function validateChatImageFiles(
  incomingFiles: File[],
  existingCount = 0,
): { valid: PendingImageAttachment[]; error: string | null } {
  if (!incomingFiles.length) {
    return { valid: [], error: null };
  }

  const remainingSlots = MAX_CHAT_IMAGES_PER_TURN - existingCount;
  if (remainingSlots <= 0) {
    return {
      valid: [],
      error: `You can attach up to ${MAX_CHAT_IMAGES_PER_TURN} images per message.`,
    };
  }

  const slice = incomingFiles.slice(0, remainingSlots);
  const valid: PendingImageAttachment[] = [];

  for (const file of slice) {
    if (!ACCEPTED_CHAT_IMAGE_TYPES.has(file.type)) {
      return {
        valid: [],
        error: `Unsupported format for "${file.name}". Please choose JPEG, PNG, WebP, or GIF.`,
      };
    }
    if (file.size > MAX_CHAT_IMAGE_BYTES) {
      return {
        valid: [],
        error: `"${file.name}" exceeds the 8 MB limit. Please choose a smaller photo.`,
      };
    }
    valid.push({
      id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name || 'plastic-photo.jpg',
      sizeBytes: file.size,
    });
  }

  const truncatedNotice =
    incomingFiles.length > remainingSlots
      ? `Only the first ${remainingSlots} image(s) were added (max ${MAX_CHAT_IMAGES_PER_TURN} per turn).`
      : null;

  return { valid, error: truncatedNotice };
}

export async function createCompactImageThumbnail(file: File): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return URL.createObjectURL(file);
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return objectUrl;
    }
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.66);
    URL.revokeObjectURL(objectUrl);
    return dataUrl;
  } catch {
    return objectUrl;
  }
}

export async function prepareChatImageAttachments(
  incomingFiles: File[],
  existingCount = 0,
): Promise<{ valid: PendingImageAttachment[]; error: string | null }> {
  const { valid, error } = validateChatImageFiles(incomingFiles, existingCount);
  if (valid.length === 0) {
    return { valid, error };
  }

  const enriched = await Promise.all(
    valid.map(async (item) => {
      const persistentThumb = await createCompactImageThumbnail(item.file);
      if (persistentThumb !== item.previewUrl && item.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(item.previewUrl);
      }
      return {
        ...item,
        previewUrl: persistentThumb,
      };
    }),
  );

  return { valid: enriched, error };
}

function serializeScanForApi(scan: ScanAnalysisResult) {
  return {
    objectName: scan.objectName,
    shape: scan.shape,
    estimatedSize: scan.estimatedSize,
    visibleCharacteristics: scan.visibleCharacteristics,
    plasticType: scan.plasticType,
    resinCode: scan.resinCode,
    confidence: scan.confidence,
    confidencePercent: scan.confidencePercent,
    materialReasoning: scan.materialReasoning,
    recyclingEligibility: scan.recyclingEligibility,
    reuseIdeas: scan.reuseIdeas,
    upcycleIdeas: scan.upcycleIdeas,
    recycleGuidance: scan.recycleGuidance,
  };
}

export async function sendUnifiedAssistantTurn(params: {
  message: string;
  files?: File[];
  attachedScans: ScanAnalysisResult[];
  selectedProject: ProjectRecommendation | null;
  history: ChatMessage[];
  language: string;
  voiceMode?: boolean;
}): Promise<PlasticChatResponse> {
  const {
    message,
    files = [],
    attachedScans,
    selectedProject,
    history,
    language,
    voiceMode = false,
  } = params;

  const trimmed = message.trim();
  if (!trimmed && files.length === 0) {
    throw new Error('Please type a message or attach an image first.');
  }

  const historyPayload = history
    .filter((m) => !m.isError)
    .slice(-12)
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));

  const serializedScans = attachedScans.slice(-8).map(serializeScanForApi);

  let response: Response;
  if (files.length > 0) {
    const formData = new FormData();
    formData.append('message', trimmed);
    formData.append('attachedScans', JSON.stringify(serializedScans));
    formData.append('selectedProject', JSON.stringify(selectedProject));
    formData.append('history', JSON.stringify(historyPayload));
    formData.append('language', language);
    formData.append('voiceMode', voiceMode ? 'true' : 'false');
    for (const file of files) {
      formData.append('images', file);
    }
    response = await fetch('/api/chat/unified', {
      method: 'POST',
      body: formData,
    });
  } else {
    response = await fetch('/api/chat/unified', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: trimmed,
        attachedScans: serializedScans,
        selectedProject,
        history: historyPayload,
        language,
        voiceMode,
      }),
    });
  }

  const payload = (await response.json().catch(() => ({}))) as Partial<PlasticChatResponse> & {
    error?: string;
  };

  if (!response.ok || !payload.reply) {
    throw new Error(
      payload.error || 'Could not reach RePlast AI right now. Please try again.',
    );
  }

  return {
    reply: payload.reply,
    suggestedQuestions: Array.isArray(payload.suggestedQuestions) ? payload.suggestedQuestions : [],
    detectedLanguageCode: payload.detectedLanguageCode,
    detectedLanguageName: payload.detectedLanguageName,
    ...(payload.refinedProject ? { refinedProject: payload.refinedProject } : {}),
    ...(Array.isArray(payload.analyzedScans) ? { analyzedScans: payload.analyzedScans } : {}),
  };
}

export async function transcribeVoiceAudio(params: {
  audioBlob: Blob;
  language: string;
}): Promise<{
  transcript: string;
  languageCode: string;
  languageProbability: number | null;
}> {
  const formData = new FormData();
  const ext = params.audioBlob.type.includes('mp4')
    ? 'm4a'
    : params.audioBlob.type.includes('ogg')
      ? 'ogg'
      : 'webm';
  formData.append('audio', params.audioBlob, `recording.${ext}`);
  formData.append('language', params.language);

  const response = await fetch('/api/voice/stt', {
    method: 'POST',
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    transcript?: string;
    languageCode?: string;
    languageProbability?: number | null;
    error?: string;
    code?: string;
  };

  if (!response.ok) {
    const err = new Error(
      payload.error || `Speech transcription failed (HTTP ${response.status}).`,
    ) as Error & { code?: string };
    err.code = payload.code;
    throw err;
  }

  return {
    transcript: typeof payload.transcript === 'string' ? payload.transcript : '',
    languageCode: payload.languageCode || 'en-IN',
    languageProbability:
      typeof payload.languageProbability === 'number' ? payload.languageProbability : null,
  };
}

export async function synthesizeVoiceSpeech(params: {
  text: string;
  languageCode: string;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  languageCode: string;
}> {
  const response = await fetch('/api/voice/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      languageCode: params.languageCode,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    audioBase64?: string;
    mimeType?: string;
    languageCode?: string;
    error?: string;
    code?: string;
  };

  if (!response.ok || !payload.audioBase64) {
    const err = new Error(
      payload.error || `Speech synthesis failed (HTTP ${response.status}).`,
    ) as Error & { code?: string };
    err.code = payload.code;
    throw err;
  }

  return {
    audioBase64: payload.audioBase64,
    mimeType: payload.mimeType || 'audio/wav',
    languageCode: payload.languageCode || params.languageCode,
  };
}
