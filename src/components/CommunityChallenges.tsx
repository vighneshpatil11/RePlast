import { CheckCircle2, Users } from 'lucide-react';
import { SAMPLE_CHALLENGES } from '../data/replastData';
import type { ChallengeProgressState } from '../types/replast';

interface CommunityChallengesProps {
  challengeStates: Record<string, ChallengeProgressState>;
  onJoinChallenge: (challengeId: string) => void;
  onAdvanceChallenge: (challengeId: string, targetCount: number, reward: number) => void;
}

export function CommunityChallenges({
  challengeStates,
  onJoinChallenge,
  onAdvanceChallenge,
}: CommunityChallengesProps) {
  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202923]">
          Community Challenges
        </h1>
        <p className="text-sm sm:text-base text-[#78847C] max-w-2xl">
          Join focused weekly and monthly plastic-diversion goals. Sample challenges below track your personal progress and award Eco Points on completion.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {SAMPLE_CHALLENGES.map((challenge) => {
          const state = challengeStates[challenge.id] || {
            challengeId: challenge.id,
            joined: false,
            progress: 0,
            completed: false,
          };
          const pct = Math.min(
            100,
            Math.round((state.progress / challenge.targetCount) * 100),
          );

          return (
            <div
              key={challenge.id}
              className="bg-white border border-[#E2E8E1] rounded-2xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="text-xs text-[#78847C] flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#174D38]">{challenge.category}</span>
                  <span>{challenge.timeframe}</span>
                </div>

                <h2 className="font-display text-xl font-bold text-[#202923]">
                  {challenge.title}
                </h2>

                <p className="text-sm text-[#78847C] leading-relaxed">
                  {challenge.summary}
                </p>

                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#78847C] font-mono-tabular">
                    <span>{challenge.targetLabel}</span>
                    <span>
                      {state.progress}/{challenge.targetCount}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#E4EFE5] overflow-hidden">
                    <div
                      className="h-full bg-[#174D38] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#E5EAE4]">
                <div className="flex items-center justify-between text-xs text-[#78847C]">
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                    <Users className="w-3.5 h-3.5" />
                    {challenge.participantsCount + (state.joined ? 1 : 0)} joined
                  </span>
                  <span className="font-semibold text-[#174D38] font-mono-tabular">
                    +{challenge.ecoPointsReward} Eco Points
                  </span>
                </div>

                {!state.joined ? (
                  <button
                    type="button"
                    onClick={() => onJoinChallenge(challenge.id)}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#174D38] text-white text-sm font-semibold hover:bg-[#103B2B] transition-colors cursor-pointer"
                  >
                    Join Challenge
                  </button>
                ) : state.completed ? (
                  <div className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E4EFE5] text-[#174D38] text-sm font-semibold inline-flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Challenge Completed
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onAdvanceChallenge(
                        challenge.id,
                        challenge.targetCount,
                        challenge.ecoPointsReward,
                      )
                    }
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E4EFE5] text-[#174D38] text-sm font-semibold hover:bg-[#D5E6D7] transition-colors cursor-pointer"
                  >
                    Log Progress (+1)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
