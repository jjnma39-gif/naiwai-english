import { useCompanion } from "../context/CompanionContext";
import { AppTab } from "../types";
import { CompanionAvatar } from "./CompanionAvatar";

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: "practice", label: "Practice" },
  { id: "scenarios", label: "Scenarios" },
  { id: "vocabulary", label: "Vocabulary" },
  { id: "progress", label: "Progress" },
];

export function TopNav({ activeTab, onSelectTab }: TopNavProps) {
  const { companion } = useCompanion();

  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-line">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab("practice")}
          className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0"
        >
          奶蛙教英语
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? "text-ink" : "text-ink-secondary hover:text-ink"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-accent rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (navigates to live chat with 奶蛙老师; no editing studio) */}
        <button
          type="button"
          onClick={() => onSelectTab("practice")}
          className="inline-flex items-center gap-2 pl-2 pr-4 py-1.5 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <CompanionAvatar size="xs" className="pointer-events-none" />
          <span>{companion.name}</span>
        </button>
      </div>

      {/* Compact mobile tab row */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t border-line px-2 h-11 bg-surface"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`px-2 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                active
                  ? "border-accent text-ink"
                  : "border-transparent text-ink-secondary"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
