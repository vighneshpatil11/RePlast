import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { ProjectRecommendation } from '../types/replast';

const clientUrlCache = new Map<string, string>();
const clientInFlight = new Map<string, Promise<string>>();
const clientUnavailableReason = new Map<string, string>();

function getCacheKey(project: ProjectRecommendation): string {
  const prompt = (
    project.visualImagePrompt ||
    project.visual_image_prompt ||
    project.description ||
    project.name
  )
    .trim()
    .toLowerCase();
  return `${project.name.trim().toLowerCase()}::${prompt}`;
}

async function fetchProjectIllustration(project: ProjectRecommendation): Promise<string> {
  const key = getCacheKey(project);

  const cachedUrl = clientUrlCache.get(key);
  if (cachedUrl) {
    return cachedUrl;
  }

  const existingPromise = clientInFlight.get(key);
  if (existingPromise) {
    return existingPromise;
  }

  const requestPromise = (async () => {
    const response = await fetch('/api/project-illustration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: project.project_name || project.name,
        visualPrompt: project.visual_image_prompt || project.visualImagePrompt || '',
        description: project.description,
        plasticTypes: project.plasticTypes,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      imageUrl?: string;
      error?: string;
      code?: string;
    };

    if (!response.ok || !data.imageUrl) {
      const reason = data.error || 'Illustration preview unavailable.';
      clientUnavailableReason.set(key, reason);
      throw new Error(reason);
    }

    clientUnavailableReason.delete(key);
    clientUrlCache.set(key, data.imageUrl);
    return data.imageUrl;
  })();

  clientInFlight.set(key, requestPromise);
  try {
    return await requestPromise;
  } finally {
    clientInFlight.delete(key);
  }
}

function BlueprintFallbackSvg({ project }: { project: ProjectRecommendation }) {
  const text = `${project.name} ${project.description}`.toLowerCase();
  const isPlant = /\b(plant|herb|seed|garden|drip|flower|planter)\b/.test(text);
  const isFeeder = /\b(bird|feeder|hanging|spinner|mobile)\b/.test(text);

  return (
    <svg
      viewBox="0 0 320 240"
      className="w-full h-full"
      fill="none"
      role="img"
      aria-label={`DIY craft blueprint illustration for ${project.name}`}
    >
      <defs>
        <pattern id="craftGrid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" stroke="#DCE5DC" strokeWidth="0.75" />
        </pattern>
      </defs>
      <rect width="320" height="240" fill="#F2F6F1" />
      <rect width="320" height="240" fill="url(#craftGrid)" />

      {/* Workbench base line */}
      <line x1="36" y1="192" x2="284" y2="192" stroke="#1B5E3A" strokeWidth="2" strokeLinecap="round" />

      {isPlant ? (
        <g stroke="#1B5E3A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {/* Recycled bottle planter silhouette */}
          <rect x="118" y="106" width="84" height="86" rx="10" fill="#FFFFFF" fillOpacity="0.85" />
          <path d="M120 112 L160 148 L200 112" fill="#E3EDE3" />
          <path d="M160 148 V176" strokeDasharray="4 3" />
          {/* Sprouting herb leaves */}
          <path d="M160 106 V68" />
          <path d="M160 88 C142 84, 134 70, 146 62 C156 66, 160 78, 160 88 Z" fill="#C9DEC9" />
          <path d="M160 80 C178 76, 188 60, 174 52 C164 56, 160 68, 160 80 Z" fill="#C9DEC9" />
        </g>
      ) : isFeeder ? (
        <g stroke="#1B5E3A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M160 34 V54" />
          <path d="M132 76 L146 54 H174 L188 76 V174 C188 184, 180 192, 170 192 H150 C140 192, 132 184, 132 174 Z" fill="#FFFFFF" fillOpacity="0.85" />
          <line x1="104" y1="154" x2="216" y2="154" strokeWidth="3" />
          <circle cx="160" cy="126" r="14" fill="#E3EDE3" />
        </g>
      ) : (
        <g stroke="#1B5E3A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {/* Modular trimmed container caddy silhouette */}
          <rect x="94" y="92" width="66" height="100" rx="10" fill="#FFFFFF" fillOpacity="0.85" />
          <rect x="168" y="118" width="58" height="74" rx="10" fill="#E6EFE6" />
          <line x1="112" y1="92" x2="118" y2="58" />
          <line x1="132" y1="92" x2="132" y2="54" />
          <path d="M188 118 V86 H204 V118" />
        </g>
      )}
    </svg>
  );
}

interface ProjectIllustrationProps {
  project: ProjectRecommendation;
  shouldGenerate: boolean;
  className?: string;
  onImageResolved?: (projectId: string, imageUrl: string) => void;
}

export function ProjectIllustration({
  project,
  shouldGenerate,
  className = 'aspect-[4/3] w-full',
  onImageResolved,
}: ProjectIllustrationProps) {
  const key = getCacheKey(project);
  const projectRef = useRef(project);
  projectRef.current = project;

  const initialUrl = project.imageUrl || clientUrlCache.get(key) || null;
  const initialReason = clientUnavailableReason.get(key) || null;

  const [imageUrl, setImageUrl] = useState<string | null>(initialUrl);
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(shouldGenerate && !initialUrl && !initialReason),
  );
  const [fallbackReason, setFallbackReason] = useState<string | null>(initialReason);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);

  useEffect(() => {
    const currentProject = projectRef.current;
    const existing = currentProject.imageUrl || clientUrlCache.get(key) || null;
    if (existing) {
      setImageUrl(existing);
      setIsLoading(false);
      setImgLoadFailed(false);
      return;
    }

    const prevFailed = clientUnavailableReason.get(key) || null;
    if (prevFailed) {
      setFallbackReason(prevFailed);
      setIsLoading(false);
      return;
    }

    if (!shouldGenerate) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setFallbackReason(null);

    fetchProjectIllustration(currentProject)
      .then((resolvedUrl) => {
        if (cancelled) return;
        setImageUrl(resolvedUrl);
        setIsLoading(false);
        onImageResolved?.(currentProject.id, resolvedUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setFallbackReason(
          err instanceof Error ? err.message : 'Illustration preview unavailable.',
        );
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [key, project.id, project.imageUrl, shouldGenerate, onImageResolved]);

  const handleManualRetry = () => {
    clientUnavailableReason.delete(key);
    setFallbackReason(null);
    setImgLoadFailed(false);
    setIsLoading(true);
    fetchProjectIllustration(project)
      .then((resolvedUrl) => {
        setImageUrl(resolvedUrl);
        setIsLoading(false);
        onImageResolved?.(project.id, resolvedUrl);
      })
      .catch((err) => {
        setFallbackReason(
          err instanceof Error ? err.message : 'Illustration preview unavailable.',
        );
        setIsLoading(false);
      });
  };

  if (isLoading) {
    return (
      <div
        className={`relative overflow-hidden bg-[#E4EFE5] flex flex-col items-center justify-center gap-2.5 p-4 text-center ${className}`}
      >
        <div className="absolute inset-0 bg-[#E4EFE5] animate-pulse" />
        <div className="relative z-10 flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 text-[#174D38] animate-spin" />
          <span className="text-xs font-medium text-[#202923]">
            Generating project illustration…
          </span>
        </div>
      </div>
    );
  }

  if (imageUrl && !imgLoadFailed) {
    return (
      <div className={`overflow-hidden bg-[#E4EFE5] ${className}`}>
        <img
          src={imageUrl}
          alt={`Finished ${project.name} DIY upcycling illustration`}
          referrerPolicy="no-referrer"
          onError={() => setImgLoadFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#F8F8F3] ${className}`}>
      <BlueprintFallbackSvg project={project} />
      <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-white/95 backdrop-blur-xs border-t border-[#E2E8E0] flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#78847C] truncate">
          {fallbackReason ? 'Craft Blueprint · Preview unavailable' : `Craft Blueprint · ${project.name}`}
        </span>
        {shouldGenerate && fallbackReason && (
          <button
            type="button"
            onClick={handleManualRetry}
            aria-label="Retry illustration generation"
            className="text-[11px] font-semibold text-[#174D38] hover:text-[#103B2B] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
