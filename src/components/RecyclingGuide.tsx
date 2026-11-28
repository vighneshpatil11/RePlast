import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { RESIN_GUIDE_DATA } from '../data/replastData';

function ResinSymbol({ code }: { code: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-12 h-12 shrink-0 text-[#174D38]"
      fill="none"
      aria-label={`Resin identification code ${code}`}
    >
      <path
        d="M32 7L54 45H10L32 7Z"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M27 13L32 7L37 13"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M52 38L54 45L47 46"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 46L10 45L12 38"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="32"
        y="39"
        textAnchor="middle"
        fill="#202923"
        fontSize="16"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        {code}
      </text>
    </svg>
  );
}

export function RecyclingGuide() {
  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202923]">
          Plastic Identification &amp; Recycling Guide
        </h1>
        <p className="text-sm sm:text-base text-[#78847C] max-w-2xl">
          Learn what each stamped resin triangle (#1–#7) means, how to prepare containers safely, and why keeping unaccepted items out of curbside bins prevents bale contamination.
        </p>
      </div>

      {/* Prominent Local Rules Warning */}
      <div className="bg-[#FAF8F2] border border-[#E5DEC9] rounded-2xl p-5 flex items-start gap-3.5 text-sm text-[#4A380C]">
        <AlertTriangle className="w-5 h-5 text-[#9A5B13] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-[#332506]">
            Local Collection Rules Vary by Municipality
          </p>
          <p className="text-[#594412] leading-relaxed">
            A resin triangle identifies the plastic polymer—it does not guarantee curbside acceptance. Always verify cap, clamshell, and rigid tub rules with your local municipal waste or material recovery facility before sorting.
          </p>
        </div>
      </div>

      {/* Common Resin Symbols Grid */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#202923]">
          Resin Identification Symbols (#1–#7)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {RESIN_GUIDE_DATA.map((entry) => (
            <div
              key={entry.code}
              className="bg-white border border-[#E2E8E1] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start gap-4">
                <ResinSymbol code={entry.code} />
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-medium text-[#174D38] font-mono-tabular">
                    #{entry.code} {entry.shortName} · {entry.recyclability}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#202923]">
                    {entry.fullName}
                  </h3>
                  <p className="text-xs text-[#78847C]">
                    Common items: {entry.commonItems.join(', ')}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-sm text-[#202923] border-t border-[#E5EAE4] pt-3">
                <p>
                  <span className="font-semibold">Preparation: </span>
                  <span className="text-[#78847C]">{entry.preparation}</span>
                </p>
                <p>
                  <span className="font-semibold">Safe Reuse Idea: </span>
                  <span className="text-[#78847C]">{entry.reuseTip}</span>
                </p>
                <p className="text-xs text-[#6B5118]">
                  <span className="font-semibold">Note: </span>
                  {entry.caution}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Preparation Checklist + Recyclable vs Non-Recyclable */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8E1] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#174D38]">
            <CheckCircle2 className="w-5 h-5" />
            <h2 className="font-display text-lg font-bold text-[#202923]">
              Commonly Accepted &amp; How to Prepare
            </h2>
          </div>
          <ul className="space-y-3 text-sm text-[#78847C]">
            <li className="border-b border-[#E5EAE4] pb-2.5">
              <strong className="text-[#202923]">Empty &amp; Quick-Rinse:</strong> Remove food oils, dairy, and sugary drinks so they do not contaminate paper or cardboard in single-stream trucks.
            </li>
            <li className="border-b border-[#E5EAE4] pb-2.5">
              <strong className="text-[#202923]">Keep Bottles Loose:</strong> Never bag recyclables inside plastic trash bags—place rinsed containers loose in your recycling bin.
            </li>
            <li className="border-b border-[#E5EAE4] pb-2.5">
              <strong className="text-[#202923]">Caps On vs. Off:</strong> Most modern facilities prefer caps screwed back onto empty #1 PET and #2 HDPE bottles so small caps do not fall through sorting screens.
            </li>
            <li>
              <strong className="text-[#202923]">Clean Film Drop-Offs:</strong> Bundle dry #4 LDPE grocery bags and mailers separately for participating retail store drop-off bins.
            </li>
          </ul>
        </div>

        <div className="bg-white border border-[#E2E8E1] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#991B1B]">
            <XCircle className="w-5 h-5" />
            <h2 className="font-display text-lg font-bold text-[#202923]">
              Commonly Non-Recyclable Curbside
            </h2>
          </div>
          <ul className="space-y-3 text-sm text-[#78847C]">
            <li className="border-b border-[#E5EAE4] pb-2.5">
              <strong className="text-[#202923]">Multi-Layer Snack Pouches (#7):</strong> Chip bags, coffee pouches, and foil-lined wrappers fuse plastic and aluminum layers that standard sorting cannot separate.
            </li>
            <li className="border-b border-[#E5EAE4] pb-2.5">
              <strong className="text-[#202923]">Expanded Polystyrene Foam (#6):</strong> Foam takeout clamshells and shipping blocks crumble in sorting machinery—check for dedicated foam drop-offs.
            </li>
            <li className="border-b border-[#E5EAE4] pb-2.5">
              <strong className="text-[#202923]">Loose Plastic Bags &amp; Film:</strong> Shopping bags and stretch wrap jam rotating star-screen gears at material recovery facilities.
            </li>
            <li>
              <strong className="text-[#202923]">Small Loose Items (&lt; 5 cm):</strong> Loose straws, cutlery, and tiny caps fall straight into residue trash—reuse or bundle them safely instead.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
