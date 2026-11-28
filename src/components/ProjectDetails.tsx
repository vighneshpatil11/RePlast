import { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  MessageSquare,
  ShieldAlert,
} from 'lucide-react';
import type { ProjectRecommendation } from '../types/replast';
import { ProjectIllustration } from './ProjectIllustration';

interface ProjectDetailsProps {
  project: ProjectRecommendation;
  isFavorite: boolean;
  isCompleted: boolean;
  onBack: () => void;
  onToggleFavorite: (project: ProjectRecommendation) => void;
  onToggleComplete: (project: ProjectRecommendation) => void;
  onAskAiAboutProject: (project: ProjectRecommendation) => void;
  onProjectImageResolved?: (projectId: string, imageUrl: string) => void;
}

export function ProjectDetails({
  project,
  isFavorite,
  isCompleted,
  onBack,
  onToggleFavorite,
  onToggleComplete,
  onAskAiAboutProject,
  onProjectImageResolved,
}: ProjectDetailsProps) {
  const [checkedMaterials, setCheckedMaterials] = useState<Record<number, boolean>>({});

  const toggleMaterial = (index: number) => {
    setCheckedMaterials((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8E1] bg-white text-sm font-semibold text-[#202923] hover:bg-[#F8F8F3] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(project)}
            className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
              isFavorite
                ? 'bg-[#E4EFE5] border-[#174D38] text-[#174D38]'
                : 'bg-white border-[#E2E8E1] text-[#202923] hover:bg-[#F8F8F3]'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
            {isFavorite ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={() => onAskAiAboutProject(project)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E4EFE5] text-[#174D38] text-sm font-semibold hover:bg-[#D5E6D7] inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            Ask AI
          </button>

          <button
            type="button"
            onClick={() => onToggleComplete(project)}
            className={`min-h-[44px] px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
              isCompleted
                ? 'bg-[#103B2B] text-white'
                : 'bg-[#174D38] text-white hover:bg-[#103B2B]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {isCompleted ? 'Completed (+50 pts)' : 'Mark Completed'}
          </button>
        </div>
      </div>

      {/* Main Project Card */}
      <article className="bg-white border border-[#E2E8E1] rounded-3xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 bg-[#E4EFE5] min-h-[250px] border-b lg:border-b-0 lg:border-r border-[#E2E8E1]">
            <ProjectIllustration
              project={project}
              shouldGenerate={
                project.category === 'Upcycle' ||
                project.category === 'Combined' ||
                Boolean(project.visualImagePrompt || project.visual_image_prompt)
              }
              className="w-full h-full min-h-[250px] aspect-[4/3] lg:aspect-auto"
              onImageResolved={onProjectImageResolved}
            />
          </div>

          <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-[#78847C] flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#174D38]">
                  {project.category === 'Upcycle' ? 'Create' : project.category}
                </span>
                <span aria-hidden="true">·</span>
                <span>{project.difficulty}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <Clock className="w-3.5 h-3.5" />
                  {project.estimatedTime}
                </span>
                {project.plasticTypes && project.plasticTypes.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {project.plasticTypes.join(', ')}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202923] text-balance">
                {project.name}
              </h1>

              <p className="text-sm sm:text-base text-[#78847C] leading-relaxed">
                {project.description}
              </p>

              {project.expectedResult && (
                <p className="text-sm text-[#202923]">
                  <span className="font-semibold">Expected outcome: </span>
                  {project.expectedResult}
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-[#FAF8F2] border border-[#E5DEC9] p-4 flex items-start gap-3 text-xs sm:text-sm text-[#574212]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#854D0E]" />
              <div>
                <p className="font-semibold text-[#422E07]">Safety Notes</p>
                <p className="mt-0.5 leading-relaxed">{project.safetyNotes}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-[#E5EAE4] p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Materials Checklist */}
          <div className="lg:col-span-4 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#202923]">
              Materials Checklist
            </h2>
            <ul className="space-y-1.5">
              {project.requiredMaterials.map((item, idx) => {
                const checked = Boolean(checkedMaterials[idx]);
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => toggleMaterial(idx)}
                      className="w-full min-h-[44px] text-left flex items-start gap-3 p-2.5 rounded-xl hover:bg-[#F8F8F3] transition-colors cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#174D38] border-[#174D38] text-white'
                            : 'border-[#A8C5A0] bg-white'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span
                        className={`text-sm ${
                          checked ? 'line-through text-[#78847C]' : 'text-[#202923]'
                        }`}
                      >
                        {item}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Numbered Instructions */}
          <div className="lg:col-span-8 space-y-3.5">
            <h2 className="font-display text-lg font-bold text-[#202923]">
              Step-by-Step Instructions
            </h2>
            <ol className="space-y-3">
              {project.steps.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3.5 p-4 rounded-2xl bg-[#F8F8F3] border border-[#E5EAE4]"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#174D38] text-white text-xs font-bold font-mono-tabular flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <p className="text-sm sm:text-base text-[#202923] leading-relaxed">{step}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </article>
    </div>
  );
}
