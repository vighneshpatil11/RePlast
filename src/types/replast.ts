export type PlasticType =
  | 'PET'
  | 'HDPE'
  | 'PVC'
  | 'LDPE'
  | 'PP'
  | 'PS'
  | 'OTHER'
  | 'UNKNOWN';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low' | 'Uncertain';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

export type RecommendationCategory = 'Reuse' | 'Upcycle' | 'Recycle' | 'Combined';

export type RecyclingEligibility =
  | 'Commonly Curbside Recyclable'
  | 'Check Local Drop-Off'
  | 'Rarely Accepted Curbside'
  | 'Uncertain';

export interface ProjectRecommendation {
  id: string;
  name: string;
  category: RecommendationCategory;
  description: string;
  difficulty: DifficultyLevel;
  estimatedTime: string;
  requiredMaterials: string[];
  steps: string[];
  safetyNotes: string;
  expectedResult?: string;
  visualImagePrompt?: string;
  plasticTypes?: string[];
  imageUrl?: string;
  // Structured aliases for consumers inspecting API responses directly
  project_name?: string;
  materials_required?: string[];
  estimated_time?: string;
  step_by_step_instructions?: string[];
  safety_precautions?: string;
  expected_result?: string;
  visual_image_prompt?: string;
}

export interface ScanAnalysisResult {
  id: string;
  objectName: string;
  shape?: string;
  estimatedSize?: string;
  visibleCharacteristics?: string[];
  plasticType: PlasticType;
  resinCode: string;
  confidence: ConfidenceLevel;
  confidencePercent: number;
  materialReasoning: string;
  visualDisclaimer: string;
  recyclingEligibility: RecyclingEligibility;
  reuseIdeas: ProjectRecommendation[];
  upcycleIdeas: ProjectRecommendation[];
  recycleGuidance: ProjectRecommendation[];
  createdAtIso: string;
  imageUrl?: string;
  storagePath?: string;
}

export interface CombinedDetectedItem {
  index: number;
  objectName: string;
  shape?: string;
  estimatedSize?: string;
  visibleCharacteristics?: string[];
  plasticType: PlasticType;
  confidence: ConfidenceLevel;
}

export interface CombinedProjectResult {
  id: string;
  detectedItems: CombinedDetectedItem[];
  projects: ProjectRecommendation[];
  safetyReminder: string;
  createdAtIso: string;
}

export interface SavedProjectRecord extends ProjectRecommendation {
  isFavorite: boolean;
  isCompleted: boolean;
  updatedAtIso: string;
}

export interface CommunityChallenge {
  id: string;
  title: string;
  summary: string;
  targetLabel: string;
  targetCount: number;
  ecoPointsReward: number;
  timeframe: string;
  participantsCount: number;
  category: string;
}

export interface ChallengeProgressState {
  challengeId: string;
  joined: boolean;
  progress: number;
  completed: boolean;
}

export interface UserActivitySummary {
  ecoPoints: number;
  scannedCount: number;
  completedCount: number;
  savedCount: number;
}

export type ChatRole = 'user' | 'assistant';

export interface ChatAttachment {
  id: string;
  name: string;
  previewUrl?: string;
  scanId?: string;
  objectName?: string;
  resinCode?: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAtIso: string;
  attachments?: ChatAttachment[];
  analyzedScans?: ScanAnalysisResult[];
  refinedProject?: ProjectRecommendation;
  detectedLanguageCode?: string;
  detectedLanguageName?: string;
  isVoice?: boolean;
  isError?: boolean;
}

export interface PlasticChatResponse {
  reply: string;
  suggestedQuestions: string[];
  refinedProject?: ProjectRecommendation;
  analyzedScans?: ScanAnalysisResult[];
  detectedLanguageCode?: string;
  detectedLanguageName?: string;
}

export interface ConversationSession {
  id: string;
  title: string;
  createdAtIso: string;
  updatedAtIso: string;
  language: string;
  messages: ChatMessage[];
  attachedScans: ScanAnalysisResult[];
  focusedProjectId?: string | null;
}

export type DiscoverCategory =
  | 'All'
  | 'Trending'
  | 'Beginner-friendly'
  | 'Gardening'
  | 'Home organization'
  | 'Study accessories'
  | 'Creative DIY'
  | 'Beginner projects';

export interface DiscoverProject extends ProjectRecommendation {
  discoverCategory:
    | 'Gardening'
    | 'Home organization'
    | 'Study accessories'
    | 'Creative DIY'
    | 'Beginner projects';
  trending?: boolean;
}

export interface UserPreferences {
  beginnerOnlyExplore: boolean;
  showVisualDisclaimers: boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'success' | 'info' | 'error';
}


