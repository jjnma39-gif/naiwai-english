import { ArrowRight } from "lucide-react";
import { useCompanion } from "../context/CompanionContext";
import { TEACHING_STYLES } from "../data/presets";
import { AppTab } from "../types";
import { getLastSevenDayKeys } from "../utils/storage";
import { CompanionAvatar } from "./CompanionAvatar";

interface ProgressViewProps {
  onNavigate: (tab: AppTab) => void;
}

export function ProgressView({ onNavigate }: ProgressViewProps) {
  const {
    companion,
    level,
    totalTurns,
    todayTurns,
    streakDays,
    vocabCards,
    activityLog,
    correctionHistory,
  } = useCompanion();

  const masteredCount = vocabCards.filter((c) => c.mastered).length;
  const styleLabel =
    TEACHING_STYLES.find((s) => s.id === companion.style)?.label ||
    "Warm & encouraging";

  const weekDays = getLastSevenDayKeys().map((day) => {
    const entry = activityLog.find((e) => e.date === day.key);
    return {
      ...day,
      turns: entry?.turns || 0,
    };
  });
  const maxTurns = Math.max(4, ...weekDays.map((d) => d.turns));

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
          Learning Progress
        </h1>
        <p className="text-[15px] text-ink-secondary">
          Track your conversation turns, vocabulary mastery, and phrasing notes saved locally in this browser.
        </p>
      </div>

      {/* Overview Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="bg-surface border border-line rounded-2xl p-5">
          <p className="text-xs text-ink-muted">Total replies practiced</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-ink">
            {totalTurns}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-2xl p-5">
          <p className="text-xs text-ink-muted">Today&rsquo;s replies</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-ink">
            {todayTurns}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-2xl p-5">
          <p className="text-xs text-ink-muted">Current streak</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-ink">
            {streakDays} {streakDays === 1 ? "day" : "days"}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-2xl p-5">
          <p className="text-xs text-ink-muted">Words mastered</p>
          <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-ink">
            {masteredCount} / {vocabCards.length}
          </p>
        </div>
      </div>

      {/* Two-Column Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Weekly Chart & Correction Log */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-surface border border-line rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-semibold text-ink">
                Last 7 days
              </h2>
              <span className="text-xs text-ink-muted">
                Replies sent per day
              </span>
            </div>

            <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
              {weekDays.map((day) => {
                const heightPct =
                  day.turns === 0 ? 6 : Math.max(14, (day.turns / maxTurns) * 100);
                return (
                  <div
                    key={day.key}
                    className="flex flex-col items-center justify-end h-full gap-2"
                  >
                    <span className="font-mono text-xs tabular-nums text-ink-secondary">
                      {day.turns > 0 ? day.turns : "–"}
                    </span>
                    <div className="w-full max-w-[44px] h-28 bg-canvas rounded-lg flex items-end overflow-hidden border border-line/60">
                      <div
                        className={`w-full rounded-t-md transition-[height] duration-300 ${
                          day.turns > 0 ? "bg-accent" : "bg-line"
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-xs text-ink-muted">
                      {day.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Phrasing Feedback */}
          <div className="bg-surface border border-line rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-semibold text-ink">
                Recent phrasing notes
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("practice")}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
              >
                <span>Practice now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {correctionHistory.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm text-ink-secondary">
                  As you chat with {companion.name}, grammar and phrasing suggestions will appear here for easy review.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {correctionHistory.slice(0, 8).map((item) => (
                  <div key={item.id} className="px-6 py-4 space-y-1.5">
                    <p className="text-xs text-ink-muted">
                      {item.scenarioTitle}
                    </p>
                    <p className="text-sm text-ink">
                      <span className="line-through text-ink-muted mr-2">
                        {item.original}
                      </span>
                      <span className="font-medium text-ink">
                        {item.improved}
                      </span>
                    </p>
                    {item.explanation && (
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {item.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Official Companion Profile Card */}
        <aside className="lg:col-span-4 bg-surface border border-line rounded-2xl p-6 flex flex-col items-center text-center space-y-4">
          <div className="w-full max-w-[190px]">
            <CompanionAvatar size="stage" />
          </div>

          <div>
            <h2 className="font-display text-2xl font-semibold text-ink">
              {companion.name}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {companion.subtitle}
            </p>
            <p className="mt-1.5 text-xs text-ink-muted">
              {styleLabel}
              <span aria-hidden="true"> · </span>
              Level {level}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
