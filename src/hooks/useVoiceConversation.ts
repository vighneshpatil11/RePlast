import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChatAttachment,
  ChatMessage,
  ProjectRecommendation,
  ScanAnalysisResult,
} from '../types/replast';
import {
  detectTranscriptLanguageHint,
  findMatchingSynthesisVoice,
  getLanguageOptionLabel,
  isSpeechSynthesisSupported,
  isVoiceRecordingSupported,
  isVoiceStopCommand,
  pickSupportedAudioMimeType,
  stripMarkdownForSpeech,
} from '../lib/voiceLanguages';
import {
  type PendingImageAttachment,
  sendUnifiedAssistantTurn,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
} from '../lib/unifiedAssistantApi';

export type VoicePhase =
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'idle';

interface UseVoiceConversationOptions {
  isActive: boolean;
  messages: ChatMessage[];
  attachedScans: ScanAnalysisResult[];
  selectedProject: ProjectRecommendation | null;
  selectedLang: string;
  onLanguageChange: (lang: string) => void;
  onAppendMessages: (newMessages: ChatMessage[], newlyAnalyzedScans: ScanAnalysisResult[]) => void;
  onSuggestionsUpdated?: (suggestions: string[]) => void;
  onStopRequested?: () => void;
}

const SPEECH_THRESHOLD = 0.045;
const SILENCE_HANGOVER_MS = 1350;
const NO_SPEECH_TIMEOUT_MS = 12000;
const MAX_RECORDING_MS = 25000;
const MIN_AUDIO_BYTES = 800;

function formatMicrophoneError(err: unknown): string {
  if (err instanceof DOMException || (err && typeof err === 'object' && 'name' in err)) {
    const name = (err as { name: string }).name;
    const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
    switch (name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return `Microphone permission was denied (${name}). Allow microphone access in your browser site settings, or type/attach an image below.`;
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return `No microphone device was found (${name}). Connect a microphone or type/attach an image below.`;
      case 'NotReadableError':
      case 'TrackStartError':
        return `Microphone is busy or could not be opened (${name}${detail}). Close other apps using the mic and tap the microphone to retry.`;
      case 'SecurityError':
        return `Microphone access requires a secure HTTPS or localhost origin (${name}).`;
      default:
        return `Microphone error (${name}${detail}). Tap the microphone to try again.`;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Unable to access the microphone. Check browser permissions and try again.';
}

function base64ToAudioBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function useVoiceConversation({
  isActive,
  messages,
  attachedScans,
  selectedProject,
  selectedLang,
  onLanguageChange,
  onAppendMessages,
  onSuggestionsUpdated,
  onStopRequested,
}: UseVoiceConversationOptions) {
  const recordingSupported = useMemo(() => isVoiceRecordingSupported(), []);
  const synthesisSupported = useMemo(() => isSpeechSynthesisSupported(), []);

  const [phase, setPhase] = useState<VoicePhase>(recordingSupported ? 'listening' : 'idle');
  const [isMuted, setIsMuted] = useState(false);
  const [isAnalyzingImages, setIsAnalyzingImages] = useState(false);
  const [hasDetectedSpeech, setHasDetectedSpeech] = useState(false);
  const [activeDetectedLang, setActiveDetectedLang] = useState<{ code: string; name: string }>({
    code: 'en-IN',
    name: 'English',
  });
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastUserTranscript, setLastUserTranscript] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [micLevel, setMicLevel] = useState(0);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const maxDurationTimerRef = useRef<number | null>(null);
  const speechDetectedRef = useRef(false);
  const speechStartedAtRef = useRef<number>(0);
  const lastSoundAtRef = useRef<number>(0);
  const listenStartedAtRef = useRef<number>(0);
  const cancelRecordingReasonRef = useRef<'discard' | 'submit' | null>(null);

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const queuedImagesRef = useRef<PendingImageAttachment[]>([]);

  const isActiveRef = useRef(isActive);
  const isMutedRef = useRef(isMuted);
  const phaseRef = useRef<VoicePhase>(phase);
  const messagesRef = useRef(messages);
  const attachedScansRef = useRef(attachedScans);
  const selectedProjectRef = useRef(selectedProject);
  const selectedLangRef = useRef(selectedLang);
  const activeDetectedLangRef = useRef(activeDetectedLang);

  isActiveRef.current = isActive;
  isMutedRef.current = isMuted;
  phaseRef.current = phase;
  messagesRef.current = messages;
  attachedScansRef.current = attachedScans;
  selectedProjectRef.current = selectedProject;
  selectedLangRef.current = selectedLang;
  activeDetectedLangRef.current = activeDetectedLang;

  useEffect(() => {
    if (!synthesisSupported) return;
    const syncVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, [synthesisSupported]);

  const effectiveLangCode =
    selectedLang === 'auto' ? activeDetectedLang.code : selectedLang;
  const effectiveLangName =
    selectedLang === 'auto'
      ? activeDetectedLang.name
      : getLanguageOptionLabel(selectedLang);

  const stopRecordingResources = useCallback((reason: 'discard' | 'submit' = 'discard') => {
    cancelRecordingReasonRef.current = reason;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (maxDurationTimerRef.current !== null) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    mediaRecorderRef.current = null;

    if (reason === 'discard') {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    }
    setMicLevel(0);
    setHasDetectedSpeech(false);
  }, []);

  const stopSpeechOutput = useCallback(() => {
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.currentTime = 0;
        audioPlayerRef.current.onended = null;
        audioPlayerRef.current.onerror = null;
      } catch {
        // Ignore audio element cleanup errors
      }
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    if (synthesisSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }, [synthesisSupported]);

  const stopAllMedia = useCallback(() => {
    stopRecordingResources('discard');
    stopSpeechOutput();
  }, [stopRecordingResources, stopSpeechOutput]);

  const startListeningRef = useRef<() => Promise<void>>(async () => {});
  const submitVoiceTurnRef = useRef<
    (params: { text?: string; pendingImages?: PendingImageAttachment[] }) => Promise<void>
  >(async () => {});

  const resumeListeningIfReady = useCallback(() => {
    if (!isActiveRef.current) return;
    if (queuedImagesRef.current.length > 0 && !inFlightRef.current) {
      const queued = queuedImagesRef.current.splice(0, 3);
      void submitVoiceTurnRef.current({ pendingImages: queued });
      return;
    }
    if (!isMutedRef.current && recordingSupported && !inFlightRef.current) {
      void startListeningRef.current();
    } else {
      setPhase(isMutedRef.current ? 'muted' : 'idle');
    }
  }, [recordingSupported]);

  const speakWithBrowserFallback = useCallback(
    (cleanSpeech: string, langCode: string, langName: string) => {
      if (!synthesisSupported) {
        setStatusNotice('Voice playback is unavailable; reply is shown below.');
        resumeListeningIfReady();
        return;
      }
      const availableVoices = voices.length > 0 ? voices : window.speechSynthesis.getVoices();
      const chosenVoice = findMatchingSynthesisVoice(availableVoices, langCode);
      if (availableVoices.length > 0 && !chosenVoice) {
        setStatusNotice(
          `${langName} reply shown below. Audio playback fell back because no ${langName} voice was available.`,
        );
        resumeListeningIfReady();
        return;
      }

      setPhase('speaking');
      const utterance = new SpeechSynthesisUtterance(cleanSpeech);
      utterance.lang = chosenVoice?.lang || langCode || 'en-IN';
      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }
      utterance.onend = () => {
        if (!isActiveRef.current) return;
        resumeListeningIfReady();
      };
      utterance.onerror = () => {
        if (!isActiveRef.current) return;
        resumeListeningIfReady();
      };
      window.speechSynthesis.speak(utterance);
    },
    [resumeListeningIfReady, synthesisSupported, voices],
  );

  const speakResponse = useCallback(
    async (rawText: string, langCode: string, langName: string) => {
      const cleanSpeech = stripMarkdownForSpeech(rawText);
      if (!cleanSpeech) {
        resumeListeningIfReady();
        return;
      }

      stopSpeechOutput();
      setPhase('speaking');

      try {
        const ttsResult = await synthesizeVoiceSpeech({
          text: cleanSpeech,
          languageCode: langCode,
        });

        if (!isActiveRef.current) return;

        const audioBlob = base64ToAudioBlob(ttsResult.audioBase64, ttsResult.mimeType);
        const audioUrl = URL.createObjectURL(audioBlob);
        activeAudioUrlRef.current = audioUrl;

        const player = audioPlayerRef.current || new Audio();
        audioPlayerRef.current = player;
        player.src = audioUrl;

        player.onended = () => {
          if (activeAudioUrlRef.current === audioUrl) {
            URL.revokeObjectURL(audioUrl);
            activeAudioUrlRef.current = null;
          }
          if (!isActiveRef.current) return;
          resumeListeningIfReady();
        };

        player.onerror = () => {
          if (activeAudioUrlRef.current === audioUrl) {
            URL.revokeObjectURL(audioUrl);
            activeAudioUrlRef.current = null;
          }
          if (!isActiveRef.current) return;
          setStatusNotice('Audio playback failed on this device; reply is shown below.');
          resumeListeningIfReady();
        };

        await player.play();
      } catch (err) {
        if (!isActiveRef.current) return;
        const message = err instanceof Error ? err.message : 'Sarvam TTS unavailable';
        setStatusNotice(`${message} Falling back to device speech if available.`);
        speakWithBrowserFallback(cleanSpeech, langCode, langName);
      }
    },
    [resumeListeningIfReady, speakWithBrowserFallback, stopSpeechOutput],
  );

  const submitVoiceTurn = useCallback(
    async (params: { text?: string; pendingImages?: PendingImageAttachment[] }) => {
      const trimmed = (params.text || '').trim();
      const pendingImages = params.pendingImages || [];
      if (!trimmed && pendingImages.length === 0) return;
      if (!isActiveRef.current) return;

      if (inFlightRef.current) {
        if (pendingImages.length > 0) {
          queuedImagesRef.current.push(...pendingImages);
          setStatusNotice('Image queued — analyzing as soon as the current response finishes.');
        }
        return;
      }

      inFlightRef.current = true;
      stopRecordingResources('discard');
      stopSpeechOutput();
      setErrorBanner(null);
      setStatusNotice(null);
      setInterimTranscript('');
      setIsAnalyzingImages(pendingImages.length > 0);
      setPhase('thinking');

      const hint =
        selectedLangRef.current === 'auto' && trimmed
          ? detectTranscriptLanguageHint(trimmed)
          : null;
      if (hint) {
        setActiveDetectedLang(hint);
      }

      const requestLanguage =
        selectedLangRef.current === 'auto'
          ? hint?.code || activeDetectedLangRef.current.code || 'auto'
          : selectedLangRef.current;

      const userAttachments: ChatAttachment[] = pendingImages.map((img) => ({
        id: img.id,
        name: img.name,
        previewUrl: img.previewUrl,
      }));

      const displayUserText =
        trimmed ||
        (pendingImages.length === 1
          ? 'Attached an image during voice chat'
          : `Attached ${pendingImages.length} images during voice chat`);

      setLastUserTranscript(displayUserText);

      const userMsg: ChatMessage = {
        id: `voice_usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        content: displayUserText,
        createdAtIso: new Date().toISOString(),
        isVoice: true,
        ...(userAttachments.length > 0 ? { attachments: userAttachments } : {}),
      };

      try {
        const response = await sendUnifiedAssistantTurn({
          message: trimmed,
          files: pendingImages.map((p) => p.file),
          attachedScans: attachedScansRef.current,
          selectedProject: selectedProjectRef.current,
          history: messagesRef.current,
          language: requestLanguage,
          voiceMode: true,
        });

        if (!isActiveRef.current) return;

        const replyLangCode =
          response.detectedLanguageCode ||
          (selectedLangRef.current === 'auto'
            ? hint?.code || activeDetectedLangRef.current.code || 'en-IN'
            : selectedLangRef.current);
        const replyLangName =
          response.detectedLanguageName ||
          (selectedLangRef.current === 'auto'
            ? hint?.name || activeDetectedLangRef.current.name || 'English'
            : getLanguageOptionLabel(selectedLangRef.current));

        if (selectedLangRef.current === 'auto') {
          setActiveDetectedLang({ code: replyLangCode, name: replyLangName });
        }

        const analyzedWithPreviews: ScanAnalysisResult[] = (response.analyzedScans || []).map(
          (scan, idx) => ({
            ...scan,
            imageUrl: pendingImages[idx]?.previewUrl || scan.imageUrl,
          }),
        );

        const enrichedAttachments = userAttachments.map((att, idx) => ({
          ...att,
          scanId: analyzedWithPreviews[idx]?.id,
          objectName: analyzedWithPreviews[idx]?.objectName,
          resinCode: analyzedWithPreviews[idx]?.resinCode,
        }));

        const finalUserMsg: ChatMessage = {
          ...userMsg,
          ...(enrichedAttachments.length > 0 ? { attachments: enrichedAttachments } : {}),
        };

        const aiMsg: ChatMessage = {
          id: `voice_ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content: response.reply,
          createdAtIso: new Date().toISOString(),
          isVoice: true,
          detectedLanguageCode: replyLangCode,
          detectedLanguageName: replyLangName,
          ...(response.refinedProject ? { refinedProject: response.refinedProject } : {}),
          ...(analyzedWithPreviews.length > 0 ? { analyzedScans: analyzedWithPreviews } : {}),
        };

        onAppendMessages([finalUserMsg, aiMsg], analyzedWithPreviews);
        if (response.suggestedQuestions.length > 0) {
          onSuggestionsUpdated?.(response.suggestedQuestions);
        }

        inFlightRef.current = false;
        setIsAnalyzingImages(false);
        await speakResponse(response.reply, replyLangCode, replyLangName);
      } catch (err) {
        inFlightRef.current = false;
        setIsAnalyzingImages(false);
        if (!isActiveRef.current) return;
        setErrorBanner(
          err instanceof Error ? err.message : 'Unable to get a voice reply right now.',
        );
        setPhase(isMutedRef.current ? 'muted' : 'idle');
      }
    },
    [onAppendMessages, onSuggestionsUpdated, speakResponse, stopRecordingResources, stopSpeechOutput],
  );

  submitVoiceTurnRef.current = submitVoiceTurn;

  const processRecordedAudio = useCallback(async (audioBlob: Blob) => {
    if (!isActiveRef.current || inFlightRef.current) return;
    if (audioBlob.size < MIN_AUDIO_BYTES || !speechDetectedRef.current) {
      setStatusNotice('No speech detected. Tap the microphone when you are ready to speak.');
      setPhase(isMutedRef.current ? 'muted' : 'idle');
      return;
    }

    inFlightRef.current = true;
    setPhase('transcribing');
    setInterimTranscript('Transcribing with Sarvam AI…');
    setErrorBanner(null);
    setStatusNotice(null);

    try {
      const stt = await transcribeVoiceAudio({
        audioBlob,
        language: selectedLangRef.current,
      });

      if (!isActiveRef.current) return;

      if (!stt.transcript.trim()) {
        inFlightRef.current = false;
        setInterimTranscript('');
        setStatusNotice('Could not hear clear speech. Tap the microphone and speak again.');
        setPhase(isMutedRef.current ? 'muted' : 'idle');
        return;
      }

      if (isVoiceStopCommand(stt.transcript)) {
        inFlightRef.current = false;
        setInterimTranscript('');
        stopAllMedia();
        setPhase('idle');
        setStatusNotice('Listening stopped');
        onStopRequested?.();
        return;
      }

      if (selectedLangRef.current === 'auto' && stt.languageCode) {
        setActiveDetectedLang({
          code: stt.languageCode,
          name: getLanguageOptionLabel(stt.languageCode),
        });
      }

      inFlightRef.current = false;
      await submitVoiceTurnRef.current({ text: stt.transcript });
    } catch (err) {
      inFlightRef.current = false;
      setInterimTranscript('');
      if (!isActiveRef.current) return;
      setErrorBanner(
        err instanceof Error ? err.message : 'Speech-to-text failed. Tap the microphone to retry.',
      );
      setPhase(isMutedRef.current ? 'muted' : 'idle');
    }
  }, [onStopRequested, stopAllMedia]);

  const startListening = useCallback(async () => {
    if (!isActiveRef.current || isMutedRef.current || inFlightRef.current) return;

    if (!recordingSupported) {
      setPhase('idle');
      setErrorBanner(
        'Audio recording (MediaRecorder / getUserMedia) is not supported in this browser. Type or attach an image below.',
      );
      return;
    }

    stopSpeechOutput();
    stopRecordingResources('discard');
    setErrorBanner(null);
    setStatusNotice(null);
    setInterimTranscript('');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      if (!isActiveRef.current) return;
      const isDenied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      if (isDenied) {
        setIsMuted(true);
        isMutedRef.current = true;
        setPhase('muted');
      } else {
        setPhase('idle');
      }
      setErrorBanner(formatMicrophoneError(err));
      return;
    }

    if (!isActiveRef.current || isMutedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    mediaStreamRef.current = stream;
    audioChunksRef.current = [];
    speechDetectedRef.current = false;
    setHasDetectedSpeech(false);
    listenStartedAtRef.current = Date.now();
    lastSoundAtRef.current = Date.now();

    const mimeType = pickSupportedAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      setPhase('idle');
      setErrorBanner(formatMicrophoneError(err));
      return;
    }

    mediaRecorderRef.current = recorder;
    cancelRecordingReasonRef.current = null;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        audioChunksRef.current.push(event.data);
      }
    };

    recorder.onerror = (event) => {
      const recErr = (event as Event & { error?: unknown }).error;
      stopRecordingResources('discard');
      if (!isActiveRef.current) return;
      setPhase('idle');
      setErrorBanner(formatMicrophoneError(recErr || new Error('MediaRecorder failed')));
    };

    recorder.onstop = () => {
      const reason = cancelRecordingReasonRef.current;
      const chunks = audioChunksRef.current.slice();
      audioChunksRef.current = [];

      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }

      if (reason === 'submit' && isActiveRef.current && chunks.length > 0) {
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
        void processRecordedAudio(blob);
      }
    };

    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (
            !isActiveRef.current ||
            isMutedRef.current ||
            phaseRef.current !== 'listening' ||
            !mediaRecorderRef.current
          ) {
            return;
          }

          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / Math.max(1, data.length));
          const level = Math.min(1, rms * 4.5);
          setMicLevel(level);

          const now = Date.now();
          if (rms >= SPEECH_THRESHOLD) {
            if (!speechDetectedRef.current) {
              speechDetectedRef.current = true;
              speechStartedAtRef.current = now;
              setHasDetectedSpeech(true);
            }
            lastSoundAtRef.current = now;
          } else if (
            speechDetectedRef.current &&
            now - lastSoundAtRef.current >= SILENCE_HANGOVER_MS &&
            now - speechStartedAtRef.current >= 450
          ) {
            stopRecordingResources('submit');
            return;
          } else if (
            !speechDetectedRef.current &&
            now - listenStartedAtRef.current >= NO_SPEECH_TIMEOUT_MS
          ) {
            stopRecordingResources('discard');
            setStatusNotice('No speech detected. Tap the microphone when you are ready to speak.');
            setPhase('idle');
            return;
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        recorder.start(250);
        setPhase('listening');
        phaseRef.current = 'listening';
        tick();
      } else {
        recorder.start(250);
        setPhase('listening');
        phaseRef.current = 'listening';
      }

      maxDurationTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current === 'listening' && mediaRecorderRef.current) {
          stopRecordingResources(speechDetectedRef.current ? 'submit' : 'discard');
          if (!speechDetectedRef.current) {
            setStatusNotice('No speech detected. Tap the microphone to speak.');
            setPhase('idle');
          }
        }
      }, MAX_RECORDING_MS);
    } catch (err) {
      stopRecordingResources('discard');
      setPhase('idle');
      setErrorBanner(formatMicrophoneError(err));
    }
  }, [processRecordedAudio, recordingSupported, stopRecordingResources, stopSpeechOutput]);

  startListeningRef.current = startListening;

  useEffect(() => {
    if (!isActive) {
      inFlightRef.current = false;
      queuedImagesRef.current = [];
      setIsAnalyzingImages(false);
      stopAllMedia();
      return;
    }

    setErrorBanner(null);
    setStatusNotice(null);
    setInterimTranscript('');

    if (recordingSupported && !isMutedRef.current) {
      void startListening();
    } else if (!recordingSupported) {
      setPhase('idle');
      setErrorBanner(
        'Microphone recording is not supported in this browser. Type or attach an image below.',
      );
    }

    return () => {
      inFlightRef.current = false;
      queuedImagesRef.current = [];
      setIsAnalyzingImages(false);
      stopAllMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const handleLanguageSelect = useCallback(
    (nextLang: string) => {
      onLanguageChange(nextLang);
      selectedLangRef.current = nextLang;
      setStatusNotice(null);
      setErrorBanner(null);

      if (nextLang !== 'auto') {
        setActiveDetectedLang({
          code: nextLang,
          name: getLanguageOptionLabel(nextLang),
        });
      }

      if (phaseRef.current === 'speaking') {
        stopSpeechOutput();
      }
      if (!isMutedRef.current && recordingSupported && !inFlightRef.current) {
        void startListening();
      }
    },
    [onLanguageChange, recordingSupported, startListening, stopSpeechOutput],
  );

  const toggleMute = useCallback(() => {
    if (isMutedRef.current) {
      setIsMuted(false);
      isMutedRef.current = false;
      setErrorBanner(null);
      if (recordingSupported && !inFlightRef.current) {
        void startListening();
      } else {
        setPhase('idle');
      }
    } else {
      setIsMuted(true);
      isMutedRef.current = true;
      stopRecordingResources('discard');
      if (phaseRef.current !== 'speaking' && !inFlightRef.current) {
        setPhase('muted');
      }
    }
  }, [recordingSupported, startListening, stopRecordingResources]);

  const handleOrbTap = useCallback(() => {
    if (!audioPlayerRef.current) {
      audioPlayerRef.current = new Audio();
    }

    if (phaseRef.current === 'speaking') {
      stopSpeechOutput();
      if (isMutedRef.current) {
        setIsMuted(false);
        isMutedRef.current = false;
      }
      if (recordingSupported) {
        void startListening();
      } else {
        setPhase('idle');
      }
      return;
    }

    if (phaseRef.current === 'thinking' || phaseRef.current === 'transcribing') return;

    if (isMutedRef.current) {
      toggleMute();
      return;
    }

    if (phaseRef.current === 'listening') {
      if (speechDetectedRef.current) {
        stopRecordingResources('submit');
      } else {
        stopRecordingResources('discard');
        setPhase('idle');
      }
    } else {
      void startListening();
    }
  }, [recordingSupported, startListening, stopRecordingResources, stopSpeechOutput, toggleMute]);

  return {
    phase,
    isMuted,
    isAnalyzingImages,
    hasDetectedSpeech,
    recognitionSupported: recordingSupported,
    synthesisSupported: true,
    effectiveLangCode,
    effectiveLangName,
    activeDetectedLang,
    ttsMissingForLang: false,
    interimTranscript,
    lastUserTranscript,
    micLevel,
    statusNotice,
    errorBanner,
    submitVoiceTurn,
    handleLanguageSelect,
    toggleMute,
    handleOrbTap,
    stopAllMedia,
  };
}
