import type {
  ChatMessage,
  ConversationSession,
  ProjectRecommendation,
  ScanAnalysisResult,
} from '../types/replast';
import type { AppRoute } from './Header';
import {
  type AssistantInteractionMode,
  UnifiedAssistant,
} from './UnifiedAssistant';

interface AIAssistantScreenProps {
  messages: ChatMessage[];
  attachedScans: ScanAnalysisResult[];
  selectedProject: ProjectRecommendation | null;
  selectedLanguage: string;
  interactionMode: AssistantInteractionMode;
  isKeyboardOpen?: boolean;
  conversations: ConversationSession[];
  activeConversationId: string;
  historyLoading: boolean;
  historyError: string | null;
  onAppendMessages: (
    newMessages: ChatMessage[],
    newlyAnalyzedScans?: ScanAnalysisResult[],
  ) => void;
  onSelectProject: (project: ProjectRecommendation | null) => void;
  onLanguageChange: (language: string) => void;
  onInteractionModeChange: (mode: AssistantInteractionMode) => void;
  onOpenProject: (project: ProjectRecommendation) => void;
  onResetConversation: () => void;
  onSelectConversation: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  onRetryLoadHistory: () => void;
  onStartNewConversation: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function AIAssistantScreen({
  messages,
  attachedScans,
  selectedProject,
  selectedLanguage,
  interactionMode,
  isKeyboardOpen = false,
  conversations,
  activeConversationId,
  historyLoading,
  historyError,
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
  onNavigate,
}: AIAssistantScreenProps) {
  return (
    <div className="h-full flex flex-col min-h-0">
      <UnifiedAssistant
        messages={messages}
        attachedScans={attachedScans}
        selectedProject={selectedProject}
        selectedLanguage={selectedLanguage}
        interactionMode={interactionMode}
        isKeyboardOpen={isKeyboardOpen}
        variant="fullscreen"
        conversations={conversations}
        activeConversationId={activeConversationId}
        historyLoading={historyLoading}
        historyError={historyError}
        onAppendMessages={onAppendMessages}
        onSelectProject={onSelectProject}
        onLanguageChange={onLanguageChange}
        onInteractionModeChange={onInteractionModeChange}
        onOpenProject={onOpenProject}
        onResetConversation={onResetConversation}
        onSelectConversation={onSelectConversation}
        onDeleteConversation={onDeleteConversation}
        onRetryLoadHistory={onRetryLoadHistory}
        onStartNewConversation={onStartNewConversation}
        onTriggerScannerRoute={() => onNavigate('scanner')}
      />
    </div>
  );
}
