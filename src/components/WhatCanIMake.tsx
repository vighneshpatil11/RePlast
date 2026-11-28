import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Layers,
  Loader2,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  CombinedProjectResult,
  ProjectRecommendation,
} from '../types/replast';
import { ProjectIllustration } from './ProjectIllustration';

interface WhatCanIMakeProps {
  lastResult: CombinedProjectResult | null;
  onResultReady: (result: CombinedProjectResult) => void;
  onOpenProject: (project: ProjectRecommendation) => void;
  onProjectImageResolved?: (projectId: string, imageUrl: string) => void;
}

interface PendingUploadItem {
  id: string;
  file: File;
  previewUrl: string;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function WhatCanIMake({
  lastResult,
  onResultReady,
  onOpenProject,
  onProjectImageResolved,
}: WhatCanIMakeProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<PendingUploadItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleAddFiles = (fileList: FileList | null) => {
    setErrorMessage(null);
    if (!fileList || fileList.length === 0) return;

    const incoming = Array.from(fileList);
    const next = [...items];

    for (const file of incoming) {
      if (next.length >= 5) {
        setErrorMessage('You can combine up to 5 items at a time.');
        break;
      }
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setErrorMessage(`"${file.name}" is not a supported image (JPEG, PNG, WebP, GIF).`);
        continue;
      }
      if (file.size > 8 * 1024 * 1024) {
        setErrorMessage(`"${file.name}" exceeds 8 MB.`);
        continue;
      }
      next.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setItems(next);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleCombine = async () => {
    if (items.length < 2 || items.length > 5) {
      setErrorMessage('Please add between 2 and 5 plastic items to generate combined ideas.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      for (const item of items) {
        formData.append('images', item.file);
      }

      const response = await fetch('/api/combine', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        result?: CombinedProjectResult;
        error?: string;
      };

      if (!response.ok || !payload.result) {
        throw new Error(payload.error || 'Could not generate combined projects.');
      }

      onResultReady(payload.result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to analyze uploaded items.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202923]">
          What Can I Make?
        </h1>
        <p className="text-sm sm:text-base text-[#78847C] max-w-2xl">
          Upload 2 to 5 photos of plastic containers, caps, or packaging you have on hand. RePlast suggests practical builds that combine them safely without melting.
        </p>
      </div>

      <div className="bg-white border border-[#E2E8E1] rounded-3xl p-5 sm:p-8 space-y-6">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => handleAddFiles(e.target.files)}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleAddFiles(e.target.files)}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-[#202923]">
              Available Plastic Items ({items.length}/5)
            </h2>
            <p className="text-xs text-[#78847C]">
              Add at least 2 photos (maximum 5).
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={items.length >= 5 || isGenerating}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8E1] text-sm font-medium text-[#202923] hover:bg-[#F8F8F3] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4 text-[#174D38]" />
              Add Photos
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={items.length >= 5 || isGenerating}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8E1] text-sm font-medium text-[#202923] hover:bg-[#F8F8F3] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-4 h-4 text-[#174D38]" />
              Capture
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#A8C5A0] bg-[#F8F8F3] py-12 px-6 text-center space-y-2">
            <Layers className="w-8 h-8 text-[#174D38] mx-auto" />
            <p className="text-sm font-medium text-[#202923]">
              No items added yet
            </p>
            <p className="text-xs text-[#78847C]">
              Upload 2–5 bottles, tubs, jugs, or lids to generate multi-part builds.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="relative rounded-2xl overflow-hidden border border-[#E2E8E1] bg-[#F8F8F3] aspect-square"
              >
                <img
                  src={item.previewUrl}
                  alt={`Plastic item ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Remove item ${idx + 1}`}
                  className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-white/95 border border-[#E2E8E1] text-[#202923] hover:text-red-700 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#E5EAE4]">
          <p className="text-xs text-[#78847C]">
            Projects focus exclusively on safe cutting, weaving, taping, and mechanical assembly.
          </p>
          <button
            type="button"
            onClick={handleCombine}
            disabled={items.length < 2 || isGenerating}
            className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#174D38] text-white text-sm font-semibold hover:bg-[#103B2B] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Combining Items…
              </>
            ) : (
              <>Generate Combined Projects</>
            )}
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5 text-sm text-red-900"
          >
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {lastResult && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8E1] rounded-2xl p-5 sm:p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#202923]">
              Detected Items in Your Batch
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {lastResult.detectedItems.map((det) => (
                <div
                  key={det.index}
                  className="p-3.5 rounded-xl bg-[#F8F8F3] border border-[#E5EAE4] space-y-1"
                >
                  <div className="text-xs text-[#78847C] font-mono-tabular">
                    Item {det.index} · {det.plasticType} · {det.confidence}
                  </div>
                  <p className="text-sm font-semibold text-[#202923]">{det.objectName}</p>
                </div>
              ))}
            </div>
            <div className="pt-2 flex items-start gap-2 text-xs text-[#78847C]">
              <ShieldAlert className="w-4 h-4 text-[#854D0E] shrink-0 mt-0.5" />
              <span>{lastResult.safetyReminder}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {lastResult.projects.map((proj) => (
              <div
                key={proj.id}
                className="bg-white border border-[#E2E8E1] rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <ProjectIllustration
                  project={proj}
                  shouldGenerate={true}
                  className="aspect-[4/3] w-full border-b border-[#E2E8E1]"
                  onImageResolved={onProjectImageResolved}
                />
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-xs text-[#78847C] flex items-center gap-1.5">
                      <span className="font-semibold text-[#174D38]">{proj.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{proj.estimatedTime}</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#202923]">
                      {proj.name}
                    </h3>
                    <p className="text-sm text-[#78847C] leading-relaxed">{proj.description}</p>
                    <p className="text-xs text-[#78847C] pt-1">
                      Materials: {proj.requiredMaterials.slice(0, 4).join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E4EFE5] text-[#174D38] text-xs font-semibold hover:bg-[#D5E6D7] transition-colors inline-flex items-center justify-center gap-1.5 self-start whitespace-nowrap cursor-pointer"
                  >
                    View Step-by-Step Guide
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
