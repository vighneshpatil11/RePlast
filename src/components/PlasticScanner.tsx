import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Info,
  Loader2,
  MessageSquare,
  Mic,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ChatMessage,
  ConversationSession,
  ProjectRecommendation,
  RecommendationCategory,
  ScanAnalysisResult,
} from '../types/replast';
import { ProjectIllustration } from './ProjectIllustration';
import { SafeImage } from './SafeImage';
import {
  type AssistantInteractionMode,
  UnifiedAssistant,
} from './UnifiedAssistant';

interface PlasticScannerProps {
  activeScan: ScanAnalysisResult | null;
  user: User | null;
  chatMessages: ChatMessage[];
  attachedScans: ScanAnalysisResult[];
  selectedChatProject: ProjectRecommendation | null;
  assistantLanguage: string;
  showVisualDisclaimers?: boolean;
  conversations?: ConversationSession[];
  activeConversationId?: string;
  historyLoading?: boolean;
  historyError?: string | null;
  onScanComplete: (result: ScanAnalysisResult, file: File | null) => void;
  onOpenProject: (project: ProjectRecommendation) => void;
  onSavePhotoToCloud: (scan: ScanAnalysisResult, file: File) => Promise<string>;
  onProjectImageResolved?: (projectId: string, imageUrl: string) => void;
  onAppendChatMessages: (
    newMessages: ChatMessage[],
    newlyAnalyzedScans?: ScanAnalysisResult[],
  ) => void;
  onSelectChatProject: (project: ProjectRecommendation | null) => void;
  onAssistantLanguageChange: (language: string) => void;
  onSelectConversation?: (conversationId: string) => void;
  onDeleteConversation?: (conversationId: string) => void;
  onRetryLoadHistory?: () => void;
  onStartNewConversation?: () => void;
  onResetConversation?: () => void;
  onOpenAssistant: (mode: AssistantInteractionMode) => void;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const RESULT_TABS: Array<{ id: RecommendationCategory | 'All'; label: string }> = [
  { id: 'All', label: 'All' },
  { id: 'Reuse', label: 'Reuse' },
  { id: 'Upcycle', label: 'Create' },
  { id: 'Recycle', label: 'Recycle' },
];

export function PlasticScanner({
  activeScan,
  user,
  chatMessages,
  attachedScans,
  selectedChatProject,
  assistantLanguage,
  showVisualDisclaimers = true,
  conversations,
  activeConversationId,
  historyLoading,
  historyError,
  onScanComplete,
  onOpenProject,
  onSavePhotoToCloud,
  onProjectImageResolved,
  onAppendChatMessages,
  onSelectChatProject,
  onAssistantLanguageChange,
  onSelectConversation,
  onDeleteConversation,
  onRetryLoadHistory,
  onStartNewConversation,
  onResetConversation,
  onOpenAssistant,
}: PlasticScannerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const chatSectionRef = useRef<HTMLElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RecommendationCategory | 'All'>('All');
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoSavedNotice, setPhotoSavedNotice] = useState<string | null>(null);
  const [detailsExpanded, setDetailsExpanded] = useState(showVisualDisclaimers);

  const handleFileSelection = (file: File | undefined) => {
    setErrorMessage(null);
    setPhotoSavedNotice(null);
    if (!file) return;

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrorMessage('Unsupported file format. Please select a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMessage('Image is larger than 8 MB. Please choose a smaller photo.');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setErrorMessage('Choose or capture a photo first.');
      return;
    }

    setIsAnalyzing(true);
    setErrorMessage(null);
    setPhotoSavedNotice(null);

    try {
      const formData = new FormData();
      formData.append('image', selectedFile);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        result?: ScanAnalysisResult;
        error?: string;
      };

      if (!response.ok || !payload.result) {
        throw new Error(payload.error || 'Analysis failed. Please try again with a clear photo.');
      }

      onScanComplete(payload.result, selectedFile);
      setActiveTab('All');
      setDetailsExpanded(showVisualDisclaimers);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to analyze the image right now.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleResetUpload = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setErrorMessage(null);
    setPhotoSavedNotice(null);
  };

  const handleCloudPhotoSave = async () => {
    if (!activeScan || !selectedFile || !user) return;
    setSavingPhoto(true);
    setErrorMessage(null);
    try {
      await onSavePhotoToCloud(activeScan, selectedFile);
      setPhotoSavedNotice('Photo saved securely to your cloud archive.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not upload photo to cloud storage.',
      );
    } finally {
      setSavingPhoto(false);
    }
  };

  const visibleRecommendations: ProjectRecommendation[] = activeScan
    ? [
        ...(activeTab === 'All' || activeTab === 'Reuse' ? activeScan.reuseIdeas : []),
        ...(activeTab === 'All' || activeTab === 'Upcycle' ? activeScan.upcycleIdeas : []),
        ...(activeTab === 'All' || activeTab === 'Recycle' ? activeScan.recycleGuidance : []),
      ]
    : [];

  const displayObjectImage = previewUrl || activeScan?.imageUrl;
  const clampedConfidence = activeScan
    ? Math.max(8, Math.min(100, Math.round(activeScan.confidencePercent)))
    : 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202923]">
          AI Plastic Scanner
        </h1>
        <p className="text-sm text-[#78847C] max-w-2xl">
          Capture a bottle, tub, or wrapper in bright light. Sarvam AI identifies visible resin cues and generates safe Reuse, Create, and Recycle options.
        </p>
      </div>

      {/* Scanner + Results Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Camera-Viewfinder Capture Card */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8E1] rounded-3xl p-4 sm:p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => handleFileSelection(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelection(e.target.files?.[0])}
          />

          {previewUrl ? (
            <div className="space-y-3">
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#103B2B] border border-[#174D38]">
                <img
                  src={previewUrl}
                  alt="Selected plastic item preview"
                  className="w-full h-full object-contain"
                />
                {/* Viewfinder Frame Reticles */}
                <span className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-[#A8C5A0] rounded-tl-md pointer-events-none" />
                <span className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-[#A8C5A0] rounded-tr-md pointer-events-none" />
                <span className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-[#A8C5A0] rounded-bl-md pointer-events-none" />
                <span className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-[#A8C5A0] rounded-br-md pointer-events-none" />
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-[#78847C] px-1">
                <span className="truncate">{selectedFile?.name}</span>
                <span className="font-mono-tabular shrink-0">
                  {selectedFile ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB` : ''}
                </span>
              </div>
            </div>
          ) : (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileSelection(e.dataTransfer.files?.[0]);
              }}
              className="relative aspect-[4/3] w-full rounded-2xl bg-[#103B2B] border border-[#174D38] flex flex-col items-center justify-center p-6 text-center gap-3.5 overflow-hidden"
            >
              {/* Deep Green Viewfinder Reticles */}
              <span className="absolute top-3.5 left-3.5 w-6 h-6 border-t-2 border-l-2 border-[#A8C5A0] rounded-tl-lg pointer-events-none" />
              <span className="absolute top-3.5 right-3.5 w-6 h-6 border-t-2 border-r-2 border-[#A8C5A0] rounded-tr-lg pointer-events-none" />
              <span className="absolute bottom-3.5 left-3.5 w-6 h-6 border-b-2 border-l-2 border-[#A8C5A0] rounded-bl-lg pointer-events-none" />
              <span className="absolute bottom-3.5 right-3.5 w-6 h-6 border-b-2 border-r-2 border-[#A8C5A0] rounded-br-lg pointer-events-none" />

              <div className="w-14 h-14 rounded-2xl bg-[#174D38] border border-[#A8C5A0]/35 text-[#E4EFE5] flex items-center justify-center">
                <ScanLine className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  Frame plastic item or drop photo
                </p>
                <p className="text-xs text-[#A8C5A0] max-w-[240px] mx-auto leading-relaxed">
                  Show the full container silhouette or stamped #1–#7 base symbol in daylight.
                </p>
              </div>
            </div>
          )}

          {/* Camera & Gallery Triggers */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={isAnalyzing}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#E2E8E1] bg-[#F8F8F3] text-[#202923] text-sm font-semibold hover:bg-[#E4EFE5] hover:border-[#174D38]/30 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-4 h-4 text-[#174D38]" />
              Camera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isAnalyzing}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#E2E8E1] bg-[#F8F8F3] text-[#202923] text-sm font-semibold hover:bg-[#E4EFE5] hover:border-[#174D38]/30 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4 text-[#174D38]" />
              Gallery
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!selectedFile || isAnalyzing}
              className="flex-1 min-h-[50px] px-5 py-3 rounded-2xl bg-[#174D38] text-white text-sm font-semibold hover:bg-[#103B2B] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analyzing with Sarvam AI…
                </>
              ) : (
                <>Analyze Plastic Item</>
              )}
            </button>

            {selectedFile && !isAnalyzing && (
              <button
                type="button"
                onClick={handleResetUpload}
                aria-label="Clear selected photo"
                className="min-h-[50px] min-w-[50px] rounded-2xl border border-[#E2E8E1] text-[#78847C] hover:bg-[#F8F8F3] hover:text-[#202923] flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-sm text-red-900"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Identification & Recommendations Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Skeleton Loading State */}
          {isAnalyzing && (
            <div className="space-y-4">
              <div className="bg-white border border-[#E2E8E1] rounded-3xl p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <Loader2 className="w-5 h-5 text-[#174D38] animate-spin shrink-0" />
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#202923]">
                      Inspecting object &amp; polymer cues…
                    </h2>
                    <p className="text-xs text-[#78847C]">
                      Sarvam AI is preparing tailored Reuse, Create, and Recycle steps.
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5 pt-2 animate-pulse">
                  <div className="h-4 bg-[#E4EFE5] rounded-lg w-2/3" />
                  <div className="h-2.5 bg-[#E4EFE5] rounded-full w-full" />
                  <div className="h-3 bg-[#F8F8F3] rounded-lg w-5/6" />
                </div>
              </div>

              {[1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="bg-white border border-[#E2E8E1] rounded-2xl p-5 flex flex-col sm:flex-row gap-4 animate-pulse"
                >
                  <div className="sm:w-44 aspect-[4/3] bg-[#E4EFE5] rounded-xl shrink-0" />
                  <div className="flex-1 space-y-3 py-1">
                    <div className="h-3 bg-[#E4EFE5] rounded w-1/3" />
                    <div className="h-5 bg-[#E4EFE5] rounded w-3/4" />
                    <div className="h-3 bg-[#F8F8F3] rounded w-full" />
                    <div className="h-3 bg-[#F8F8F3] rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!isAnalyzing && !activeScan && (
            <div className="bg-white border border-[#E2E8E1] rounded-3xl p-7 sm:p-8 space-y-3">
              <h2 className="font-display text-xl font-bold text-[#202923]">
                Ready to inspect your item
              </h2>
              <p className="text-sm text-[#78847C] leading-relaxed">
                Select Camera or Gallery to capture a plastic container, cap, or wrapper. When visual polymer markers are hidden or unclear, RePlast honestly flags uncertainty instead of guessing.
              </p>
            </div>
          )}

          {/* Analysis Results */}
          {!isAnalyzing && activeScan && (
            <div className="space-y-6">
              {/* Identification Card with Visual Confidence Meter */}
              <div className="bg-white border border-[#E2E8E1] rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-20 h-20 rounded-2xl overflow-hidden border border-[#E2E8E1] bg-[#E4EFE5] shrink-0">
                      <SafeImage
                        src={displayObjectImage}
                        alt={activeScan.objectName}
                        className="w-full h-full object-cover"
                        fallbackLabel={activeScan.resinCode}
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-medium text-[#78847C] flex flex-wrap items-center gap-2 font-mono-tabular">
                        <span className="text-[#174D38] font-semibold">
                          {activeScan.resinCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activeScan.recyclingEligibility}</span>
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#202923]">
                        {activeScan.objectName}
                      </h2>
                    </div>
                  </div>

                  {selectedFile && user && !activeScan.imageUrl && (
                    <button
                      type="button"
                      onClick={handleCloudPhotoSave}
                      disabled={savingPhoto}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E2E8E1] bg-[#F8F8F3] hover:bg-[#E4EFE5] text-xs font-semibold text-[#174D38] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start cursor-pointer disabled:opacity-50"
                    >
                      {savingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5" />
                      )}
                      Save Photo
                    </button>
                  )}
                </div>

                {/* Visual Confidence Meter Bar */}
                <div className="rounded-2xl bg-[#F8F8F3] border border-[#E5EAE4] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#202923]">
                      Material Confidence
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#174D38]">
                      {activeScan.confidence} · {clampedConfidence}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#E4EFE5] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#174D38] transition-all duration-300"
                      style={{ width: `${clampedConfidence}%` }}
                    />
                  </div>
                </div>

                {/* Prominent Voice & Text Conversation Launchers */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenAssistant('voice')}
                    className="flex-1 min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#174D38] text-white text-sm font-semibold hover:bg-[#103B2B] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    Talk to RePlast
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      chatSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      })
                    }
                    className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#E4EFE5] text-[#174D38] text-sm font-semibold hover:bg-[#D5E6D7] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Ask Follow-Up
                  </button>
                </div>

                {photoSavedNotice && (
                  <div className="rounded-xl bg-[#E4EFE5] border border-[#A8C5A0] p-3 text-xs text-[#174D38] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{photoSavedNotice}</span>
                  </div>
                )}

                {activeScan.imageUrl && !previewUrl && (
                  <div className="rounded-xl bg-[#E4EFE5] border border-[#A8C5A0] p-3 text-xs text-[#174D38] flex items-center gap-2">
                    <BookmarkCheck className="w-4 h-4 shrink-0" />
                    <span>Saved scan photo attached to your profile archive.</span>
                  </div>
                )}

                {/* Concise Collapsible Inspection Notes */}
                <div className="border-t border-[#E5EAE4] pt-3">
                  <button
                    type="button"
                    onClick={() => setDetailsExpanded((prev) => !prev)}
                    className="w-full min-h-[36px] flex items-center justify-between text-xs font-semibold text-[#174D38] cursor-pointer"
                  >
                    <span>Polymer reasoning &amp; inspection cues</span>
                    {detailsExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {detailsExpanded && (
                    <div className="pt-3 space-y-3">
                      <p className="text-sm text-[#202923] leading-relaxed">
                        {activeScan.materialReasoning}
                      </p>

                      {(activeScan.shape ||
                        activeScan.estimatedSize ||
                        (activeScan.visibleCharacteristics &&
                          activeScan.visibleCharacteristics.length > 0)) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#78847C]">
                          {activeScan.shape && (
                            <div>
                              <span className="font-semibold text-[#202923]">Shape: </span>
                              <span>{activeScan.shape}</span>
                            </div>
                          )}
                          {activeScan.estimatedSize && (
                            <div>
                              <span className="font-semibold text-[#202923]">Est. Size: </span>
                              <span>{activeScan.estimatedSize}</span>
                            </div>
                          )}
                          {activeScan.visibleCharacteristics &&
                            activeScan.visibleCharacteristics.length > 0 && (
                              <div className="sm:col-span-2">
                                <span className="font-semibold text-[#202923]">
                                  Observed cues:{' '}
                                </span>
                                <span>{activeScan.visibleCharacteristics.join(' · ')}</span>
                              </div>
                            )}
                        </div>
                      )}

                      <div className="rounded-xl bg-[#F8F8F3] border border-[#E5EAE4] p-3 flex items-start gap-2.5 text-xs text-[#78847C]">
                        <Info className="w-4 h-4 text-[#174D38] shrink-0 mt-0.5" />
                        <span>{activeScan.visualDisclaimer}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Reuse / Create / Recycle Segmented Tabs */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="font-display text-xl font-bold text-[#202923]">
                    Recommendations
                  </h3>
                  <div
                    role="tablist"
                    aria-label="Filter recommendations by category"
                    className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 bg-[#E4EFE5] rounded-xl w-full sm:w-auto"
                  >
                    {RESULT_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          activeTab === tab.id
                            ? 'bg-white text-[#174D38] shadow-xs'
                            : 'text-[#78847C] hover:text-[#202923]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Compact Visual Recommendation Cards */}
                <div className="space-y-3.5">
                  {visibleRecommendations.map((rec) => {
                    const isFocusedInChat = selectedChatProject?.id === rec.id;
                    const displayCategory = rec.category === 'Upcycle' ? 'Create' : rec.category;

                    return (
                      <article
                        key={rec.id}
                        className={`bg-white rounded-2xl overflow-hidden flex flex-col sm:flex-row transition-colors border ${
                          isFocusedInChat
                            ? 'border-[#174D38] ring-1 ring-[#174D38]/20'
                            : 'border-[#E2E8E1]'
                        }`}
                      >
                        <div className="sm:w-48 shrink-0 bg-[#E4EFE5] border-b sm:border-b-0 sm:border-r border-[#E2E8E1]">
                          <ProjectIllustration
                            project={rec}
                            shouldGenerate={rec.category === 'Upcycle'}
                            className="aspect-[16/10] sm:aspect-auto sm:h-full w-full min-h-[150px]"
                            onImageResolved={onProjectImageResolved}
                          />
                        </div>

                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
                          <div className="space-y-1.5">
                            <div className="text-xs text-[#78847C] flex items-center gap-1.5">
                              <span className="font-semibold text-[#174D38]">
                                {displayCategory}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{rec.difficulty}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{rec.estimatedTime}</span>
                            </div>
                            <h4 className="font-display text-base sm:text-lg font-bold text-[#202923]">
                              {rec.name}
                            </h4>
                            <p className="text-sm text-[#78847C] leading-relaxed line-clamp-2">
                              {rec.description}
                            </p>
                          </div>

                          <div className="space-y-3">
                            <div className="pt-2 border-t border-[#E5EAE4] flex items-start gap-2 text-xs text-[#78847C]">
                              <ShieldAlert className="w-3.5 h-3.5 text-[#854D0E] shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{rec.safetyNotes}</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenProject(rec)}
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#174D38] text-white text-xs font-semibold hover:bg-[#103B2B] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                              >
                                Open Guide
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectChatProject(rec);
                                  chatSectionRef.current?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'start',
                                  });
                                }}
                                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                                  isFocusedInChat
                                    ? 'bg-[#E4EFE5] border-[#174D38] text-[#174D38]'
                                    : 'bg-white border-[#E2E8E1] text-[#202923] hover:bg-[#F8F8F3]'
                                }`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                {isFocusedInChat ? 'Focused in Chat' : 'Ask AI'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              {/* Embedded Unified Assistant Below Results (no nested scrollbars) */}
              <UnifiedAssistant
                ref={chatSectionRef}
                messages={chatMessages}
                attachedScans={
                  attachedScans.length > 0 ? attachedScans : [activeScan]
                }
                selectedProject={selectedChatProject}
                selectedLanguage={assistantLanguage}
                interactionMode="text"
                variant="inline"
                conversations={conversations}
                activeConversationId={activeConversationId}
                historyLoading={historyLoading}
                historyError={historyError}
                onAppendMessages={onAppendChatMessages}
                onSelectProject={onSelectChatProject}
                onLanguageChange={onAssistantLanguageChange}
                onSelectConversation={onSelectConversation}
                onDeleteConversation={onDeleteConversation}
                onRetryLoadHistory={onRetryLoadHistory}
                onStartNewConversation={onStartNewConversation}
                onResetConversation={onResetConversation}
                onInteractionModeChange={(mode) => {
                  if (mode === 'voice') {
                    onOpenAssistant('voice');
                  }
                }}
                onOpenProject={onOpenProject}
                onExpandFullAssistant={() => onOpenAssistant('text')}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
