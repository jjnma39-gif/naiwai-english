import { FormEvent, useState } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { useCompanion } from "../context/CompanionContext";
import { AppTab, CefrLevel } from "../types";
import { CompanionAvatar } from "./CompanionAvatar";

interface ScenariosViewProps {
  onStartScenario: (tab: AppTab) => void;
}

const CATEGORIES = ["All", "Daily Life", "Travel", "Workplace", "Social", "Custom"] as const;

export function ScenariosView({ onStartScenario }: ScenariosViewProps) {
  const {
    companion,
    scenarios,
    activeScenario,
    selectScenario,
    addCustomScenario,
    level,
  } = useCompanion();

  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>("All");
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customGoal, setCustomGoal] = useState("");
  const [customLevel, setCustomLevel] = useState<CefrLevel>(level);

  const visible =
    filter === "All"
      ? scenarios
      : scenarios.filter((s) => s.category === filter);

  const handleOpenScenario = (id: string) => {
    selectScenario(id);
    onStartScenario("practice");
  };

  const handleCreateCustom = (e: FormEvent) => {
    e.preventDefault();
    const title = customTitle.trim();
    if (!title) return;

    const goal =
      customGoal.trim() ||
      `Practice natural English dialogue about ${title.toLowerCase()}.`;

    addCustomScenario({
      title,
      category: "Custom",
      level: customLevel,
      duration: "Open",
      summary: goal,
      goal,
      starterPrompt: `Let's jump into "${title}". Take the lead whenever you're ready, or tell me how you'd like to begin.`,
      suggestedReplies: [
        "Hi, thanks for meeting with me today.",
        "I have a quick question before we get started.",
        "Could you walk me through what happens next?",
      ],
    });

    setCustomTitle("");
    setCustomGoal("");
    setShowCustomForm(false);
    onStartScenario("practice");
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Practice Scenarios
          </h1>
          <p className="text-[15px] text-ink-secondary leading-relaxed">
            Pick a real-world situation to rehearse with {companion.name}, or write your own topic to practice right away.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New custom scenario</span>
        </button>
      </div>

      {/* Inline Custom Scenario Creator */}
      {showCustomForm && (
        <form
          onSubmit={handleCreateCustom}
          className="bg-surface border border-line rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-3">
            <CompanionAvatar size="sm" />
            <div>
              <h2 className="text-base font-semibold text-ink">
                Create a practice situation
              </h2>
              <p className="text-xs text-ink-muted">
                {companion.name} will adapt vocabulary and tone to your goal.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label
                htmlFor="custom-scenario-title"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                Scenario title
              </label>
              <input
                id="custom-scenario-title"
                type="text"
                required
                maxLength={70}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g., Asking my landlord to fix the heater"
                className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-lg text-ink focus:bg-surface focus:border-accent focus:outline-none"
              />
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="custom-scenario-goal"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                What do you want to practice?
              </label>
              <input
                id="custom-scenario-goal"
                type="text"
                maxLength={140}
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                placeholder="Polite follow-up questions and scheduling"
                className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-lg text-ink focus:bg-surface focus:border-accent focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="custom-scenario-level"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                Level
              </label>
              <select
                id="custom-scenario-level"
                value={customLevel}
                onChange={(e) => setCustomLevel(e.target.value as CefrLevel)}
                className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-lg text-ink focus:bg-surface focus:border-accent focus:outline-none"
              >
                <option value="A2">A2</option>
                <option value="B1">B1</option>
                <option value="B2">B2</option>
                <option value="C1">C1</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="px-4 py-2 text-sm font-medium text-ink-secondary hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-hover rounded-lg transition-colors"
            >
              Start scenario
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-surface-muted rounded-lg overflow-x-auto w-fit max-w-full">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setFilter(category)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === category
                ? "bg-surface text-ink shadow-sm"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Scenario Grid */}
      {visible.length === 0 ? (
        <div className="bg-surface border border-line rounded-2xl p-10 text-center">
          <p className="text-sm text-ink-secondary">
            No scenarios in this category yet. Create a custom scenario above to get started.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visible.map((scenario) => {
            const isActive = scenario.id === activeScenario.id;
            return (
              <article
                key={scenario.id}
                className={`bg-surface border rounded-2xl overflow-hidden flex flex-col transition-colors ${
                  isActive
                    ? "border-accent"
                    : "border-line hover:border-ink/25"
                }`}
              >
                {scenario.imageUrl ? (
                  <div className="aspect-[4/3] w-full bg-canvas overflow-hidden border-b border-line">
                    <img
                      src={scenario.imageUrl}
                      alt={scenario.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="h-32 w-full bg-canvas border-b border-line px-6 flex items-end pb-4">
                    <span className="font-mono text-xs text-ink-muted tracking-wide">
                      {scenario.category} · CEFR {scenario.level}
                    </span>
                  </div>
                )}

                <div className="p-6 flex flex-col flex-1">
                  <p className="text-xs text-ink-muted">
                    {scenario.category}
                    <span aria-hidden="true"> · </span>
                    {scenario.level}
                    <span aria-hidden="true"> · </span>
                    {scenario.duration}
                    {isActive && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-accent font-medium">Current</span>
                      </>
                    )}
                  </p>

                  <h2 className="mt-2 font-display text-xl font-semibold text-ink">
                    {scenario.title}
                  </h2>

                  <p className="mt-2 text-sm text-ink-secondary leading-relaxed flex-1">
                    {scenario.summary}
                  </p>

                  <button
                    type="button"
                    onClick={() => handleOpenScenario(scenario.id)}
                    className="mt-5 pt-4 border-t border-line inline-flex items-center justify-between text-sm font-medium text-ink hover:text-accent transition-colors"
                  >
                    <span>
                      {isActive ? "Continue with " : "Practice with "}
                      {companion.name}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
