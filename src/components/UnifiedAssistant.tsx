import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  Globe,
  History,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  User as UserIcon,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ChatAttachment,
  ChatMessage,
  ConversationSession,
  ProjectRecommendation,
  ScanAnalysisResult,
} from '../types/replast';
import {
  getLanguageOptionLabel,
  VOICE_LANGUAGES,
} from '../lib/voiceLanguages';
import {
  type PendingImageAttachment,
  prepareChatImageAttachments,
  sendUnifiedAssistantTurn,
} from '../lib/unifiedAssistantApi';
import { useVoiceConversation } from '../hooks/useVoiceConversation';
import { SafeImage } from './SafeImage';

export type AssistantInteractionMode = 'text' | 'voice';

interface UnifiedAssistantProps {
  messages: ChatMessage[];
  attachedScans: ScanAnalysisResult[];
  selectedProject: ProjectRecommendation | null;
  selectedLanguage: string;
  interactionMode: AssistantInteractionMode;
  isKeyboardOpen?: boolean;
  variant?: 'fullscreen' | 'inline';
  conversations?: ConversationSession[];
  activeConversationId?: string;
  historyLoading?: boolean;
  historyError?: string | null;
  onAppendMessages: (
    newMessages: ChatMessage[],
    newlyAnalyzedScans?: ScanAnalysisResult[],
  ) => void;
  onSelectProject: (project: ProjectRecommendation | null) => void;
  onLanguageChange: (language: string) => void;
  onInteractionModeChange: (mode: AssistantInteractionMode) => void;
  onOpenProject: (project: ProjectRecommendation) => void;
  onResetConversation?: () => void;
  onSelectConversation?: (conversationId: string) => void;
  onDeleteConversation?: (conversationId: string) => void;
  onRetryLoadHistory?: () => void;
  onStartNewConversation?: () => void;
  onExpandFullAssistant?: () => void;
  onTriggerScannerRoute?: () => void;
}

const DEFAULT_GENERAL_SUGGESTIONS = [
  'Which plastics are curbside recyclable?',
  'Easy upcycling ideas for plastic bottles',
  'How do I clean greasy food containers?',
  'What does resin code #5 PP mean?',
];

function getContextSuggestions(
  attachedScans: ScanAnalysisResult[],
  selectedProject: ProjectRecommendation | null,
): string[] {
  if (selectedProject) {
    return [
      'Simplify these instructions',
      'What additional materials do I need?',
      'Suggest a cheaper alternative',
      'Is this reuse method safe?',
    ];
  }
  if (attachedScans.length > 1) {
    return [
      'Can I combine these items into one project?',
      'Compare the plastic types in my images',
      'Which item is easier to recycle curbside?',
      'Give me an easy DIY project idea',
    ];
  }
  if (attachedScans.length === 1) {
    return [
      'Give me easier ideas.',
      'Suggest something creative.',
      'What materials do I need?',
      'Explain the first project.',
      'Is this item curbside recyclable?',
    ];
  }
  return DEFAULT_GENERAL_SUGGESTIONS;
}

function formatMessageTime(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const UnifiedAssistant = forwardRef<HTMLElement, UnifiedAssistantProps>(
  function UnifiedAssistant(
    {
      messages,
      attachedScans,
      selectedProject,
      selectedLanguage,
      interactionMode,
      isKeyboardOpen = false,
      variant = 'fullscreen',
      conversations = [],
      activeConversationId,
      historyLoading = false,
      historyError = null,
      onAppendMessages,
      onSelectProject,
      onLanguageChange,
      onInteractionModeChange,
      onOpenProject,
      onResetConversation,
      onSelectConversation,
      onDeleteConversation,
      onRetryLoadHistory,
      onStartNewConversation,
      onExpandFullAssistant,
      onTriggerScannerRoute,
    },
    ref,
  ) {
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const galleryInputRef = useRef<HTMLInputElement>(null);
    const textInputRef = useRef<HTMLInputElement>(null);

    const [inputText, setInputText] = useState('');
    const [pendingImages, setPendingImages] = useState<PendingImageAttachment[]>([]);
    const [isSending, setIsSending] = useState(false);
    const [sendingHasImages, setSendingHasImages] = useState(false);
    const [errorState, setErrorState] = useState<{
      message: string;
      failedPrompt: string;
      failedFiles: File[];
    } | null>(null);
    const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);
    const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>(() =>
      getContextSuggestions(attachedScans, selectedProject),
    );
    const [showHistoryPanel, setShowHistoryPanel] = useState(false);
    const [voiceStoppedNotice, setVoiceStoppedNotice] = useState(false);

    const isFullscreen = variant === 'fullscreen';
    const isVoiceMode = interactionMode === 'voice';

    const welcomeGreeting = useMemo<ChatMessage>(() => {
      const latestScan = attachedScans[attachedScans.length - 1];
      if (selectedProject && latestScan) {
        return {
          id: `welcome_${latestScan.id}_${selectedProject.id}`,
          role: 'assistant',
          content: `Let's work on "${selectedProject.name}" for your ${latestScan.objectName} (${selectedProject.difficulty} · ${selectedProject.estimatedTime}).\n\nAsk me to simplify steps, swap materials, switch to voice, or attach another plastic photo anytime.`,
          createdAtIso: new Date().toISOString(),
        };
      }
      if (latestScan) {
        return {
          id: `welcome_${latestScan.id}`,
          role: 'assistant',
          content: `I have your ${latestScan.objectName} (${latestScan.resinCode}) in context. Ask follow-up questions, tap Voice Mode to talk naturally, or attach another plastic item photo to compare or combine.`,
          createdAtIso: latestScan.createdAtIso || new Date().toISOString(),
        };
      }
      return {
        id: 'unified_welcome',
        role: 'assistant',
        content:
          "Hi! I'm RePlast AI. Ask me about recycling rules, resin codes (#1–#7), sustainable swaps, or DIY crafts—or attach a photo or tap Voice Mode anytime.",
        createdAtIso: new Date().toISOString(),
      };
    }, [attachedScans, selectedProject]);

    const displayedMessages = useMemo(
      () => (messages.length > 0 ? messages : [welcomeGreeting]),
      [messages, welcomeGreeting],
    );

    const allContextRecommendations = useMemo(() => {
      const list: ProjectRecommendation[] = [];
      const seen = new Set<string>();
      for (const scan of attachedScans) {
        for (const rec of [...scan.reuseIdeas, ...scan.upcycleIdeas, ...scan.recycleGuidance]) {
          if (!seen.has(rec.id)) {
            seen.add(rec.id);
            list.push(rec);
          }
        }
      }
      if (selectedProject && !seen.has(selectedProject.id)) {
        list.unshift(selectedProject);
      }
      return list;
    }, [attachedScans, selectedProject]);

    useEffect(() => {
      setSuggestedQuestions(getContextSuggestions(attachedScans, selectedProject));
    }, [attachedScans.length, selectedProject?.id]);

    // Auto-scroll independent chat container on new messages
    useEffect(() => {
      if (!isFullscreen) return;
      const container = scrollContainerRef.current;
      if (!container) return;
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth',
      });
    }, [displayedMessages.length, isSending, isFullscreen]);

    const handleVoiceAppendMessages = useCallback(
      (newMsgs: ChatMessage[], newScans: ScanAnalysisResult[]) => {
        onAppendMessages(newMsgs, newScans);
      },
      [onAppendMessages],
    );

    const handleVoiceStopCommand = useCallback(() => {
      setVoiceStoppedNotice(true);
      onInteractionModeChange('text');
    }, [onInteractionModeChange]);

    const voice = useVoiceConversation({
      isActive: isVoiceMode,
      messages: displayedMessages,
      attachedScans,
      selectedProject,
      selectedLang: selectedLanguage,
      onLanguageChange,
      onAppendMessages: handleVoiceAppendMessages,
      onSuggestionsUpdated: setSuggestedQuestions,
      onStopRequested: handleVoiceStopCommand,
    });

    const handleToggleVoiceMode = useCallback(() => {
      if (isVoiceMode) {
        voice.stopAllMedia();
        setVoiceStoppedNotice(true);
        onInteractionModeChange('text');
      } else {
        setVoiceStoppedNotice(false);
        setErrorState(null);
        onInteractionModeChange('voice');
      }
    }, [isVoiceMode, onInteractionModeChange, voice]);

    // Attach files in Chat (queued for preview with persistent thumbnail before sending)
    const handleTextImageFilesSelected = async (fileList: FileList | null) => {
      setAttachmentNotice(null);
      setErrorState(null);
      if (!fileList || fileList.length === 0) return;
      const { valid, error } = await prepareChatImageAttachments(
        Array.from(fileList),
        pendingImages.length,
      );
      if (error) {
        setAttachmentNotice(error);
      }
      if (valid.length > 0) {
        if (isVoiceMode) {
          void voice.submitVoiceTurn({ pendingImages: valid });
        } else {
          setPendingImages((prev) => [...prev, ...valid]);
        }
      }
    };

    const removePendingImage = (id: string) => {
      setPendingImages((prev) => {
        const target = prev.find((item) => item.id === id);
        if (target && target.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(target.previewUrl);
        }
        return prev.filter((item) => item.id !== id);
      });
      setAttachmentNotice(null);
    };

    const sendTextTurn = async (
      rawPrompt: string,
      explicitFiles?: File[],
      appendUserBubble = true,
    ) => {
      const trimmed = rawPrompt.trim();
      const attachmentsToSend = explicitFiles
        ? explicitFiles.map((file, idx) => ({
            id: `retry_${Date.now()}_${idx}`,
            file,
            previewUrl: URL.createObjectURL(file),
            name: file.name,
            sizeBytes: file.size,
          }))
        : pendingImages;

      if ((!trimmed && attachmentsToSend.length === 0) || isSending) return;

      setErrorState(null);
      setAttachmentNotice(null);

      if (appendUserBubble) {
        setInputText('');
        if (!explicitFiles) {
          setPendingImages([]);
        }
      }

      const filesForUpload = attachmentsToSend.map((a) => a.file);
      const userAttachmentMeta: ChatAttachment[] = attachmentsToSend.map((a) => ({
        id: a.id,
        name: a.name,
        previewUrl: a.previewUrl,
      }));

      const userDisplayContent =
        trimmed ||
        (attachmentsToSend.length === 1
          ? 'Analyze this plastic item'
          : `Analyze these ${attachmentsToSend.length} plastic items`);

      const userBubble: ChatMessage = {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: userDisplayContent,
        createdAtIso: new Date().toISOString(),
        ...(userAttachmentMeta.length > 0 ? { attachments: userAttachmentMeta } : {}),
      };

      setIsSending(true);
      setSendingHasImages(filesForUpload.length > 0);

      try {
        const response = await sendUnifiedAssistantTurn({
          message: trimmed,
          files: filesForUpload,
          attachedScans,
          selectedProject,
          history: displayedMessages,
          language: selectedLanguage,
          voiceMode: false,
        });

        const analyzedWithPreviews: ScanAnalysisResult[] = (response.analyzedScans || []).map(
          (scan, idx) => ({
            ...scan,
            imageUrl: attachmentsToSend[idx]?.previewUrl || scan.imageUrl,
          }),
        );

        const enrichedAttachments: ChatAttachment[] = userAttachmentMeta.map((att, idx) => ({
          ...att,
          scanId: analyzedWithPreviews[idx]?.id,
          objectName: analyzedWithPreviews[idx]?.objectName,
          resinCode: analyzedWithPreviews[idx]?.resinCode,
        }));

        const finalUserBubble: ChatMessage = {
          ...userBubble,
          ...(enrichedAttachments.length > 0 ? { attachments: enrichedAttachments } : {}),
        };

        const aiBubble: ChatMessage = {
          id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          role: 'assistant',
          content: response.reply,
          createdAtIso: new Date().toISOString(),
          detectedLanguageCode: response.detectedLanguageCode,
          detectedLanguageName: response.detectedLanguageName,
          ...(response.refinedProject ? { refinedProject: response.refinedProject } : {}),
          ...(analyzedWithPreviews.length > 0 ? { analyzedScans: analyzedWithPreviews } : {}),
        };

        if (appendUserBubble) {
          onAppendMessages([finalUserBubble, aiBubble], analyzedWithPreviews);
        } else {
          onAppendMessages([aiBubble], analyzedWithPreviews);
        }

        if (response.suggestedQuestions.length > 0) {
          setSuggestedQuestions(response.suggestedQuestions);
        }
      } catch (err) {
        if (appendUserBubble) {
          onAppendMessages([userBubble], []);
        }
        setErrorState({
          message:
            err instanceof Error
              ? err.message
              : 'Unable to send your message right now. Please try again.',
          failedPrompt: trimmed,
          failedFiles: filesForUpload,
        });
      } finally {
        setIsSending(false);
        setSendingHasImages(false);
      }
    };

    const handleFormSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (isVoiceMode) {
        const trimmed = inputText.trim();
        if (!trimmed && pendingImages.length === 0) return;
        const currentPending = pendingImages;
        setInputText('');
        setPendingImages([]);
        setVoiceStoppedNotice(false);
        void voice.submitVoiceTurn({ text: trimmed, pendingImages: currentPending });
        return;
      }
      void sendTextTurn(inputText, undefined, true);
    };

    const voiceStatusLabel = voice.isAnalyzingImages
      ? 'Analyzing image…'
      : voice.phase === 'transcribing'
        ? 'Transcribing…'
        : voice.phase === 'listening'
          ? voice.hasDetectedSpeech
            ? 'Hearing you…'
            : 'Listening…'
          : voice.phase === 'thinking'
            ? 'Thinking…'
            : voice.phase === 'speaking'
              ? 'Speaking…'
              : voice.isMuted
                ? 'Microphone muted'
                : 'Voice ready';

    // ---------------- UNIFIED CHAT & VOICE INTERFACE ----------------
    return (
      <section
        ref={ref}
        aria-label="Unified RePlast AI Assistant"
        className={`relative bg-white border border-[#E2E8E1] overflow-hidden flex flex-col ${
          isFullscreen
            ? 'flex-1 min-h-0 rounded-none sm:rounded-3xl border-x-0 sm:border-x border-b-0 sm:border-b'
            : 'rounded-3xl'
        }`}
      >
        {/* Hidden Camera & Multi-Image Gallery Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            handleTextImageFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(e) => {
            handleTextImageFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Fixed Assistant Header */}
        <div className="shrink-0 px-3.5 sm:px-6 py-3 bg-[#F8F8F3] border-b border-[#E5EAE4] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#174D38] text-white flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#202923] truncate">
                RePlast AI Assistant
              </h2>
              <p className="text-[11px] sm:text-xs text-[#78847C] truncate">
                {attachedScans.length > 0
                  ? `${attachedScans.length} plastic item${attachedScans.length > 1 ? 's' : ''} in conversation`
                  : 'Text, voice & instant image scanning in one chat'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleVoiceMode}
              aria-pressed={isVoiceMode}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                isVoiceMode
                  ? 'bg-[#103B2B] text-white ring-2 ring-[#A8C5A0]'
                  : 'bg-[#174D38] text-white hover:bg-[#103B2B]'
              }`}
            >
              {isVoiceMode ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  <span>Voice</span>
                </>
              )}
            </button>

            <div className="relative inline-flex items-center">
              <Globe className="w-3.5 h-3.5 text-[#78847C] absolute left-2.5 pointer-events-none" />
              <label htmlFor={`unified-chat-lang-${variant}`} className="sr-only">
                Response language
              </label>
              <select
                id={`unified-chat-lang-${variant}`}
                value={selectedLanguage}
                onChange={(e) => onLanguageChange(e.target.value)}
                className="min-h-[36px] pl-7 pr-2.5 py-1 rounded-xl border border-[#E2E8E1] bg-white text-xs font-medium text-[#202923] focus:outline-none focus:border-[#174D38] cursor-pointer"
              >
                {VOICE_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            {onSelectConversation && (
              <button
                type="button"
                onClick={() => setShowHistoryPanel((prev) => !prev)}
                aria-expanded={showHistoryPanel}
                aria-label="Toggle conversation history"
                className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  showHistoryPanel
                    ? 'bg-[#E4EFE5] border-[#174D38] text-[#174D38]'
                    : 'bg-white border-[#E2E8E1] text-[#202923] hover:bg-[#E4EFE5]/60'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">History</span>
                {conversations.length > 0 && (
                  <span className="font-mono-tabular text-[11px] text-[#174D38]">
                    ({conversations.length})
                  </span>
                )}
              </button>
            )}

            {onExpandFullAssistant && !isFullscreen && (
              <button
                type="button"
                onClick={onExpandFullAssistant}
                aria-label="Open full screen assistant"
                className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#E2E8E1] bg-white text-xs font-semibold text-[#174D38] hover:bg-[#E4EFE5] inline-flex items-center gap-1 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Expand</span>
              </button>
            )}

            {(onStartNewConversation || onResetConversation) &&
              (messages.length > 0 || attachedScans.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    pendingImages.forEach((p) => {
                      if (p.previewUrl.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
                    });
                    setPendingImages([]);
                    setErrorState(null);
                    setAttachmentNotice(null);
                    setShowHistoryPanel(false);
                    if (onStartNewConversation) {
                      onStartNewConversation();
                    } else {
                      onResetConversation?.();
                    }
                  }}
                  aria-label="Start new conversation"
                  className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#E2E8E1] bg-white text-xs font-medium text-[#78847C] hover:text-[#202923] hover:bg-[#E4EFE5]/60 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Chat</span>
                </button>
              )}
          </div>
        </div>

        {/* Conversation History Panel (overlay in fullscreen so it never collapses the message list or overlaps wrapped header) */}
        {showHistoryPanel && onSelectConversation && (
          <div
            aria-label="Conversation history"
            className={`${
              isFullscreen
                ? 'absolute inset-x-0 top-14 sm:top-[61px] bottom-0 z-30 overflow-y-auto overscroll-y-contain bg-[#F8F8F3]/98 backdrop-blur-sm border-t border-[#D2E2D4]'
                : 'shrink-0 max-h-72 overflow-y-auto bg-[#F8F8F3] border-b border-[#D2E2D4]'
            } px-3.5 sm:px-6 py-3.5 space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#202923]">
                  Previous Conversations
                </h3>
                <p className="text-[11px] text-[#78847C]">
                  Resume past chats with their attached plastic photos and scan context.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {onResetConversation && (messages.length > 0 || attachedScans.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      onResetConversation();
                      setShowHistoryPanel(false);
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#E2E8E1] bg-white text-[11px] font-semibold text-[#78847C] hover:text-red-700 hover:border-red-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Clear Current
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowHistoryPanel(false)}
                  aria-label="Close history"
                  className="min-h-[32px] min-w-[32px] rounded-xl border border-[#E2E8E1] bg-white text-[#78847C] hover:text-[#202923] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {historyLoading && (
              <div className="flex items-center gap-2 py-4 text-xs text-[#78847C]">
                <Loader2 className="w-4 h-4 animate-spin text-[#174D38]" />
                <span>Loading conversation history…</span>
              </div>
            )}

            {historyError && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 flex items-center justify-between gap-2 text-xs text-red-900">
                <span>{historyError}</span>
                {onRetryLoadHistory && (
                  <button
                    type="button"
                    onClick={onRetryLoadHistory}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-red-200 font-semibold text-red-800 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {!historyLoading && !historyError && conversations.length === 0 && (
              <p className="text-xs text-[#78847C] py-3">
                No previous conversations saved yet. Send a message or attach a photo to start one.
              </p>
            )}

            {!historyLoading && conversations.length > 0 && (
              <div className="space-y-2">
                {conversations.map((conv) => {
                  const isCurrent = conv.id === activeConversationId;
                  const updatedLabel = (() => {
                    try {
                      return new Date(conv.updatedAtIso).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      });
                    } catch {
                      return '';
                    }
                  })();
                  return (
                    <div
                      key={conv.id}
                      className={`rounded-2xl border p-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                        isCurrent
                          ? 'bg-[#E4EFE5] border-[#174D38]'
                          : 'bg-white border-[#E2E8E1] hover:border-[#174D38]/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          setShowHistoryPanel(false);
                        }}
                        className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer"
                      >
                        {conv.attachedScans[0]?.imageUrl ? (
                          <img
                            src={conv.attachedScans[0].imageUrl}
                            alt={conv.attachedScans[0].objectName}
                            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-[#D2E2D4]"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0">
                            <MessageSquare className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#202923] truncate">
                            {conv.title}
                          </p>
                          <p className="text-[11px] text-[#78847C] truncate font-mono-tabular">
                            {conv.messages.length} msgs
                            {conv.attachedScans.length > 0
                              ? ` · ${conv.attachedScans.length} item${conv.attachedScans.length > 1 ? 's' : ''}`
                              : ''}
                            {updatedLabel ? ` · ${updatedLabel}` : ''}
                          </p>
                        </div>
                      </button>

                      {onDeleteConversation && (
                        <button
                          type="button"
                          onClick={() => onDeleteConversation(conv.id)}
                          aria-label={`Delete conversation ${conv.title}`}
                          className="min-h-[34px] min-w-[34px] rounded-xl text-[#78847C] hover:text-red-700 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Attached Context Strip (Items & Optional Focused Project) */}
        {(attachedScans.length > 0 || selectedProject) && !(isFullscreen && isKeyboardOpen) && (
          <div className="shrink-0 px-3.5 sm:px-6 py-2 bg-[#E4EFE5]/70 border-b border-[#D2E2D4] space-y-1.5">
            {attachedScans.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-[11px] font-semibold text-[#174D38] whitespace-nowrap shrink-0">
                  Items in chat:
                </span>
                {attachedScans.map((scan, idx) => (
                  <div
                    key={scan.id}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-[#D2E2D4] text-[11px] text-[#202923] whitespace-nowrap shrink-0"
                  >
                    {scan.imageUrl && (
                      <img
                        src={scan.imageUrl}
                        alt={scan.objectName}
                        className="w-4 h-4 rounded object-cover"
                      />
                    )}
                    <span className="font-semibold text-[#174D38]">#{idx + 1}</span>
                    <span className="max-w-[130px] truncate">{scan.objectName}</span>
                    <span className="text-[#78847C] font-mono-tabular">({scan.resinCode})</span>
                  </div>
                ))}
                {onTriggerScannerRoute && isFullscreen && (
                  <button
                    type="button"
                    onClick={onTriggerScannerRoute}
                    className="text-[11px] font-semibold text-[#174D38] hover:underline whitespace-nowrap shrink-0 cursor-pointer ml-auto"
                  >
                    Open Scanner →
                  </button>
                )}
              </div>
            )}

            {allContextRecommendations.length > 0 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor={`unified-project-focus-${variant}`}
                  className="text-[11px] font-semibold text-[#174D38] shrink-0"
                >
                  Focus:
                </label>
                <select
                  id={`unified-project-focus-${variant}`}
                  value={selectedProject?.id || ''}
                  onChange={(e) => {
                    const chosen =
                      allContextRecommendations.find((r) => r.id === e.target.value) || null;
                    onSelectProject(chosen);
                  }}
                  className="min-h-[30px] flex-1 max-w-[260px] px-2 py-0.5 rounded-lg border border-[#D2E2D4] bg-white text-xs font-medium text-[#202923] focus:outline-none focus:border-[#174D38] cursor-pointer"
                >
                  <option value="">All attached items &amp; ideas</option>
                  {allContextRecommendations.map((rec) => (
                    <option key={rec.id} value={rec.id}>
                      {rec.category}: {rec.name}
                    </option>
                  ))}
                </select>
                {selectedProject && (
                  <button
                    type="button"
                    onClick={() => onOpenProject(selectedProject)}
                    className="text-[11px] font-semibold text-[#174D38] hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Guide
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Message List: Independently scrollable in fullscreen, natural flow when inline (no nested double-scroll trap!) */}
        <div
          ref={scrollContainerRef}
          className={`px-3.5 sm:px-6 py-4 space-y-4 bg-[#F8F8F3]/60 ${
            isFullscreen ? 'flex-1 min-h-[120px] overflow-y-auto overscroll-y-contain' : ''
          }`}
        >
          {displayedMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const timeLabel = formatMessageTime(msg.createdAtIso);

            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 sm:gap-3 ${
                  isUser ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isUser
                      ? 'bg-[#174D38] text-white'
                      : 'bg-[#E4EFE5] text-[#174D38] border border-[#D2E2D4]'
                  }`}
                >
                  {isUser ? <UserIcon className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>

                <div
                  className={`max-w-[85%] sm:max-w-[78%] space-y-2 ${
                    isUser ? 'items-end' : 'items-start'
                  } flex flex-col`}
                >
                  {/* Attached Image Previews inside User Message */}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div
                      className={`flex flex-wrap gap-2 ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {msg.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="rounded-2xl overflow-hidden border border-[#D2E2D4] bg-white w-32 sm:w-36 shadow-2xs"
                        >
                          <div className="aspect-[4/3] bg-[#E4EFE5]">
                            <SafeImage
                              src={att.previewUrl}
                              alt={att.objectName || att.name}
                              className="w-full h-full object-cover"
                              fallbackLabel={att.resinCode || 'Photo'}
                            />
                          </div>
                          <div className="px-2 py-1.5 text-[11px] leading-tight">
                            <p className="font-semibold text-[#202923] truncate">
                              {att.objectName || att.name}
                            </p>
                            {att.resinCode && (
                              <p className="text-[#174D38] font-mono-tabular truncate">
                                {att.resinCode}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Text Bubble */}
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-[#174D38] text-white rounded-tr-sm'
                        : 'bg-white text-[#202923] border border-[#E2E8E1] rounded-tl-sm'
                    }`}
                  >
                    {msg.content.split(/(\*\*[^*\n]+\*\*)/g).map((segment, i) =>
                      segment.startsWith('**') &&
                      segment.endsWith('**') &&
                      segment.length > 4 ? (
                        <strong key={i} className="font-semibold">
                          {segment.slice(2, -2)}
                        </strong>
                      ) : (
                        <span key={i}>{segment}</span>
                      ),
                    )}
                  </div>

                  {/* Newly Analyzed Scan Summary Cards Inline in AI Reply */}
                  {msg.analyzedScans && msg.analyzedScans.length > 0 && (
                    <div className="w-full space-y-2">
                      {msg.analyzedScans.map((scan) => {
                        const topIdeas = [
                          ...scan.reuseIdeas.slice(0, 1),
                          ...scan.upcycleIdeas.slice(0, 2),
                        ];
                        return (
                          <div
                            key={scan.id}
                            className="rounded-2xl border border-[#D2E2D4] bg-white p-3.5 space-y-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-display text-sm font-bold text-[#202923] truncate">
                                  {scan.objectName}
                                </p>
                                <p className="text-[#174D38] font-mono-tabular font-semibold">
                                  {scan.resinCode} · {scan.confidence} ({scan.confidencePercent}%) ·{' '}
                                  {scan.recyclingEligibility}
                                </p>
                              </div>
                              <CheckCircle2 className="w-4 h-4 text-[#174D38] shrink-0" />
                            </div>

                            {topIdeas.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {topIdeas.map((idea) => (
                                  <button
                                    key={idea.id}
                                    type="button"
                                    onClick={() => onOpenProject(idea)}
                                    className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#E4EFE5] hover:bg-[#D2E2D4] text-[#174D38] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>
                                      {idea.category === 'Upcycle' ? 'Create' : idea.category}:{' '}
                                      {idea.name}
                                    </span>
                                    <ArrowRight className="w-3 h-3 shrink-0" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Refined Project Inline Card */}
                  {msg.refinedProject && (
                    <div className="w-full rounded-2xl border border-[#A8C5A0] bg-[#E4EFE5] p-3.5 space-y-2 text-xs text-[#202923]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#174D38] inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          Custom Project · {msg.refinedProject.difficulty} ·{' '}
                          {msg.refinedProject.estimatedTime}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenProject(msg.refinedProject!)}
                          className="min-h-[34px] px-3 py-1 rounded-xl bg-[#174D38] text-white font-semibold hover:bg-[#103B2B] inline-flex items-center gap-1 cursor-pointer"
                        >
                          Open Guide
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="font-display text-sm font-bold text-[#202923]">
                        {msg.refinedProject.name}
                      </p>
                      <p className="text-[#78847C] leading-relaxed">
                        {msg.refinedProject.description}
                      </p>
                    </div>
                  )}

                  {/* Message Timestamp & Metadata */}
                  <div className="flex items-center gap-2 px-1 text-[10px] text-[#78847C] font-mono-tabular">
                    {timeLabel && <span>{timeLabel}</span>}
                    {msg.isVoice && <span>· Voice</span>}
                    {msg.detectedLanguageName &&
                      msg.detectedLanguageName !== 'English' && (
                        <span>· {msg.detectedLanguageName}</span>
                      )}
                  </div>
                </div>
              </div>
            );
          })}

          {isSending && (
            <div className="flex items-start gap-2.5 sm:gap-3" aria-live="polite">
              <div className="w-8 h-8 rounded-xl bg-[#E4EFE5] text-[#174D38] border border-[#D2E2D4] flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="rounded-2xl rounded-tl-sm px-4 py-3 bg-white border border-[#E2E8E1] text-sm text-[#78847C] inline-flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#174D38] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#174D38] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#174D38] animate-bounce [animation-delay:300ms]" />
                </span>
                <span className="text-xs font-medium">
                  {sendingHasImages
                    ? 'Analyzing attached image(s) with Sarvam AI…'
                    : 'Thinking with Sarvam AI…'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Notices / Error Banner */}
        {(errorState || attachmentNotice || voice.errorBanner) && (
          <div className="shrink-0 mx-3.5 sm:mx-6 my-2 rounded-xl bg-red-50 border border-red-200 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorState?.message || attachmentNotice || voice.errorBanner}</span>
            </div>
            {errorState && (
              <button
                type="button"
                disabled={isSending}
                onClick={() =>
                  void sendTextTurn(
                    errorState.failedPrompt,
                    errorState.failedFiles,
                    false,
                  )
                }
                className="min-h-[32px] px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold text-red-800 hover:bg-red-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            )}
          </div>
        )}

        {/* Compact Chat-Native Voice Status Bar */}
        {(isVoiceMode || voiceStoppedNotice) && (
          <div
            aria-live="polite"
            className={`shrink-0 mx-3 sm:mx-6 mb-1.5 rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
              isVoiceMode
                ? 'bg-[#E4EFE5] border-[#A8C5A0] text-[#103B2B]'
                : 'bg-[#F8F8F3] border-[#E2E8E1] text-[#78847C]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {isVoiceMode ? (
                voice.phase === 'listening' ? (
                  <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#174D38] opacity-75" />
                    <span
                      className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#174D38] transition-transform"
                      style={{ transform: `scale(${1 + voice.micLevel * 0.4})` }}
                    />
                  </span>
                ) : voice.phase === 'speaking' ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#174D38] shrink-0 animate-pulse" />
                ) : voice.phase === 'thinking' || voice.phase === 'transcribing' ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#174D38] shrink-0 animate-spin" />
                ) : (
                  <MicOff className="w-3.5 h-3.5 text-[#78847C] shrink-0" />
                )
              ) : (
                <MicOff className="w-3.5 h-3.5 text-[#78847C] shrink-0" />
              )}

              <span className="font-semibold truncate">
                {isVoiceMode ? voiceStatusLabel : 'Listening stopped'}
              </span>

              {isVoiceMode && voice.interimTranscript && (
                <span className="text-[#174D38]/80 truncate hidden sm:inline">
                  · {voice.interimTranscript}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isVoiceMode ? (
                <>
                  {voice.phase === 'listening' && voice.hasDetectedSpeech && (
                    <button
                      type="button"
                      onClick={voice.handleOrbTap}
                      className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-[#174D38] text-white font-semibold hover:bg-[#103B2B] cursor-pointer"
                    >
                      Send
                    </button>
                  )}
                  {voice.phase === 'speaking' && (
                    <button
                      type="button"
                      onClick={voice.handleOrbTap}
                      className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-white border border-[#A8C5A0] text-[#174D38] font-semibold hover:bg-[#F8F8F3] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-2.5 h-2.5 fill-current" />
                      Interrupt
                    </button>
                  )}
                  {(voice.phase === 'idle' || voice.isMuted) && (
                    <button
                      type="button"
                      onClick={voice.handleOrbTap}
                      className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-[#174D38] text-white font-semibold hover:bg-[#103B2B] cursor-pointer"
                    >
                      Tap to Speak
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleVoiceMode}
                    aria-label="Stop voice listening"
                    className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-white border border-[#D2E2D4] text-[#202923] font-semibold hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
                  >
                    Stop
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleToggleVoiceMode}
                    className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-[#E4EFE5] text-[#174D38] font-semibold hover:bg-[#D2E2D4] cursor-pointer"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceStoppedNotice(false)}
                    aria-label="Dismiss listening stopped notice"
                    className="min-h-[28px] min-w-[28px] rounded-lg text-[#78847C] hover:text-[#202923] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Fixed Bottom Suggestions, Pending Image Previews & Composer */}
        <div
          className={`shrink-0 px-3 sm:px-6 bg-white border-t border-[#E5EAE4] ${
            isFullscreen && isKeyboardOpen ? 'py-2 space-y-1.5' : 'py-3 space-y-2.5 pb-safe'
          }`}
        >
          {/* Pending Image Previews Before Send */}
          {pendingImages.length > 0 && (
            <div
              aria-label="Pending image attachments"
              className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1"
            >
              {pendingImages.map((img) => (
                <div
                  key={img.id}
                  className="relative shrink-0 w-20 rounded-xl border border-[#D2E2D4] bg-[#F8F8F3] overflow-hidden"
                >
                  <img
                    src={img.previewUrl}
                    alt={img.name}
                    className="w-20 h-16 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePendingImage(img.id)}
                    aria-label={`Remove ${img.name}`}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#202923]/80 text-white hover:bg-[#103B2B] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <p className="px-1.5 py-1 text-[10px] text-[#78847C] truncate">
                    {img.name}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Suggested Prompts (collapsed when mobile keyboard is open to preserve message space) */}
          {!(isFullscreen && isKeyboardOpen) && (
            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
              aria-label="Suggested prompts"
            >
              {suggestedQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={isSending}
                  onClick={() => void sendTextTurn(question, undefined, true)}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F8F8F3] border border-[#E2E8E1] hover:border-[#174D38] hover:bg-[#E4EFE5] text-xs font-medium text-[#174D38] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {question}
                </button>
              ))}
            </div>
          )}

          {/* Unified Composer Bar (Camera + Gallery + Text + Voice + Send) */}
          <form onSubmit={handleFormSubmit} className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={isSending || pendingImages.length >= 3}
              onClick={() => cameraInputRef.current?.click()}
              aria-label="Take photo with camera"
              title="Take photo"
              className="min-h-[44px] min-w-[44px] rounded-2xl border border-[#E2E8E1] bg-[#F8F8F3] hover:bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
            >
              <Camera className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={isSending || pendingImages.length >= 3}
              onClick={() => galleryInputRef.current?.click()}
              aria-label="Attach plastic photo from device"
              title="Attach image"
              className="min-h-[44px] min-w-[44px] rounded-2xl border border-[#E2E8E1] bg-[#F8F8F3] hover:bg-[#E4EFE5] text-[#174D38] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
            >
              <ImagePlus className="w-4 h-4" />
            </button>

            <label htmlFor={`unified-chat-input-${variant}`} className="sr-only">
              Message RePlast AI
            </label>
            <input
              ref={textInputRef}
              id={`unified-chat-input-${variant}`}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={isSending}
              maxLength={1000}
              placeholder={
                pendingImages.length > 0
                  ? 'Add a note about your photo(s), or tap Send…'
                  : attachedScans.length > 0
                    ? `Ask about ${attachedScans[attachedScans.length - 1].objectName} or attach another…`
                    : `Ask in ${getLanguageOptionLabel(selectedLanguage)} or attach a photo…`
              }
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-2xl border border-[#E2E8E1] bg-[#F8F8F3] text-sm text-[#202923] placeholder:text-[#78847C] focus:outline-none focus:bg-white focus:border-[#174D38] disabled:opacity-60"
            />

            <button
              type="button"
              onClick={handleToggleVoiceMode}
              aria-pressed={isVoiceMode}
              aria-label={isVoiceMode ? 'Stop voice listening' : 'Start voice conversation'}
              title={isVoiceMode ? 'Stop listening' : 'Speak to RePlast'}
              className={`min-h-[44px] min-w-[44px] rounded-2xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                isVoiceMode
                  ? 'border-[#174D38] bg-[#174D38] text-white ring-2 ring-[#A8C5A0]'
                  : 'border-[#E2E8E1] bg-[#E4EFE5] hover:bg-[#D2E2D4] text-[#174D38]'
              }`}
            >
              {isVoiceMode ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="submit"
              disabled={(!inputText.trim() && pendingImages.length === 0) || isSending}
              aria-label="Send message"
              className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-2xl bg-[#174D38] text-white text-sm font-semibold hover:bg-[#103B2B] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </section>
    );
  },
);
