export interface VoiceLanguageOption {
  id: string;
  bcp47: string;
  label: string;
  nativeLabel: string;
  isCoreTarget: boolean;
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  {
    id: 'auto',
    bcp47: 'auto',
    label: 'Auto-Detect',
    nativeLabel: 'Auto',
    isCoreTarget: true,
  },
  {
    id: 'en-IN',
    bcp47: 'en-IN',
    label: 'English',
    nativeLabel: 'English',
    isCoreTarget: true,
  },
  {
    id: 'hi-IN',
    bcp47: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    isCoreTarget: true,
  },
  {
    id: 'mr-IN',
    bcp47: 'mr-IN',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    isCoreTarget: true,
  },
  {
    id: 'ta-IN',
    bcp47: 'ta-IN',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    isCoreTarget: false,
  },
  {
    id: 'bn-IN',
    bcp47: 'bn-IN',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    isCoreTarget: false,
  },
  {
    id: 'gu-IN',
    bcp47: 'gu-IN',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    isCoreTarget: false,
  },
  {
    id: 'es-ES',
    bcp47: 'es-ES',
    label: 'Spanish',
    nativeLabel: 'Español',
    isCoreTarget: false,
  },
  {
    id: 'fr-FR',
    bcp47: 'fr-FR',
    label: 'French',
    nativeLabel: 'Français',
    isCoreTarget: false,
  },
];

export type SpeechRecognitionConstructor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence?: number };
  }>;
}

export interface SpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function isVoiceRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

export function findMatchingSynthesisVoice(
  voices: SpeechSynthesisVoice[],
  langCode: string,
): SpeechSynthesisVoice | null {
  if (!voices.length || !langCode || langCode === 'auto') return null;
  const normalized = langCode.toLowerCase();
  const baseLang = normalized.split('-')[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === normalized);
  if (exact) return exact;

  const sameRegionOrPrefix = voices.find((v) => {
    const vLang = v.lang.toLowerCase();
    return vLang === baseLang || vLang.startsWith(`${baseLang}-`) || vLang.startsWith(`${baseLang}_`);
  });
  return sameRegionOrPrefix || null;
}

export function detectTranscriptLanguageHint(
  text: string,
): { code: string; name: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Tamil
  if (/[\u0B80-\u0BFF]/.test(trimmed)) {
    return { code: 'ta-IN', name: 'Tamil' };
  }
  // Bengali
  if (/[\u0980-\u09FF]/.test(trimmed)) {
    return { code: 'bn-IN', name: 'Bengali' };
  }
  // Gujarati
  if (/[\u0A80-\u0AFF]/.test(trimmed)) {
    return { code: 'gu-IN', name: 'Gujarati' };
  }

  // Devanagari (distinguish Marathi vs Hindi heuristically)
  if (/[\u0900-\u097F]/.test(trimmed)) {
    const marathiPattern =
      /(आहे|आहेत|नाही|कसे|काय|माझ्या|बाटली|तुम्ही|करता|करायचे|होते|पाहिजे|पण|याचे|त्याचे|ळ)/;
    if (marathiPattern.test(trimmed)) {
      return { code: 'mr-IN', name: 'Marathi' };
    }
    return { code: 'hi-IN', name: 'Hindi' };
  }

  return null;
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-•*]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .trim();
}

export function getLanguageOptionLabel(langId: string): string {
  const found = VOICE_LANGUAGES.find(
    (opt) => opt.id.toLowerCase() === langId.toLowerCase() || opt.bcp47.toLowerCase() === langId.toLowerCase(),
  );
  return found ? found.label : langId;
}

const VOICE_STOP_COMMANDS = new Set([
  'stop listening',
  'stop',
  'turn off microphone',
  'turn off the microphone',
  'बंद करो',
  'सुनना बंद करो',
  'ऐकणे थांबवा',
  'बंद करा',
]);

export function isVoiceStopCommand(transcript: string): boolean {
  const normalized = transcript
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'“”‘’।]+/g, '')
    .replace(/\s+/g, ' ');
  return VOICE_STOP_COMMANDS.has(normalized);
}
