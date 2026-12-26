import { FormEvent, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCw,
  Trash2,
  Volume2,
} from "lucide-react";
import { useCompanion } from "../context/CompanionContext";
import { speakText } from "../utils/speech";
import { CompanionAvatar } from "./CompanionAvatar";

interface SentenceFeedback {
  verdict: "natural" | "polish" | "retry";
  feedback: string;
  improvedSentence: string;
}

export function VocabularyView() {
  const {
    companion,
    level,
    vocabCards,
    toggleVocabMastered,
    addVocabCards,
    removeVocabCard,
  } = useCompanion();

  const [topicFilter, setTopicFilter] = useState("All");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // AI deck generator state
  const [newTopic, setNewTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // AI sentence practice state
  const [sentenceDraft, setSentenceDraft] = useState("");
  const [checkingSentence, setCheckingSentence] = useState(false);
  const [sentenceFeedback, setSentenceFeedback] =
    useState<SentenceFeedback | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const topics = useMemo(() => {
    const unique = Array.from(new Set(vocabCards.map((c) => c.topic)));
    return ["All", ...unique];
  }, [vocabCards]);

  const filteredCards = useMemo(
    () =>
      topicFilter === "All"
        ? vocabCards
        : vocabCards.filter((c) => c.topic === topicFilter),
    [vocabCards, topicFilter]
  );

  const safeIndex =
    filteredCards.length === 0 ? 0 : selectedIndex % filteredCards.length;
  const activeCard = filteredCards[safeIndex] || null;

  const masteredCount = vocabCards.filter((c) => c.mastered).length;

  const goToCard = (nextIdx: number) => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setSentenceDraft("");
    setSentenceFeedback(null);
    setCheckError(null);
    setSelectedIndex((nextIdx + filteredCards.length) % filteredCards.length);
  };

  const handleSpeak = (text: string, slow = false) => {
    setGenError(null);
    void speakText(text, {
      rate: slow ? 0.78 : 1,
      onError: (msg) => setGenError(msg),
    });
  };

  const handleGenerateDeck = async (e: FormEvent) => {
    e.preventDefault();
    const topic = newTopic.trim();
    if (!topic || generating) return;
    setGenError(null);
    setGenerating(true);

    try {
      const response = await fetch("/api/tutor/vocab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          level,
          excludeWords: vocabCards.map((c) => c.word),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "Could not generate vocabulary cards.");
      }

      const incoming = Array.isArray(data.cards) ? data.cards : [];
      if (incoming.length === 0) {
        throw new Error("No vocabulary cards were returned.");
      }

      addVocabCards(
        incoming.map((item: {
          word: string;
          phonetic: string;
          partOfSpeech: string;
          definition: string;
          example: string;
          synonym: string;
        }) => ({
          word: item.word,
          phonetic: item.phonetic,
          partOfSpeech: item.partOfSpeech,
          definition: item.definition,
          example: item.example,
          synonym: item.synonym,
          topic: data.topic || topic,
          level: data.level || level,
        }))
      );
      setTopicFilter(data.topic || topic);
      setSelectedIndex(0);
      setIsFlipped(false);
      setNewTopic("");
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : "Unable to generate vocabulary right now."
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleCheckSentence = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeCard || !sentenceDraft.trim() || checkingSentence) return;
    setCheckError(null);
    setSentenceFeedback(null);
    setCheckingSentence(true);

    try {
      const response = await fetch("/api/tutor/check-sentence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: activeCard.word,
          sentence: sentenceDraft.trim(),
          level,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "Could not check that sentence.");
      }
      setSentenceFeedback({
        verdict: data.verdict,
        feedback: data.feedback,
        improvedSentence: data.improvedSentence,
      });
    } catch (err) {
      setCheckError(
        err instanceof Error
          ? err.message
          : "Unable to check your sentence right now."
      );
    } finally {
      setCheckingSentence(false);
    }
  };

  const verdictLabel =
    sentenceFeedback?.verdict === "natural"
      ? "Natural"
      : sentenceFeedback?.verdict === "retry"
        ? "Try again"
        : "Needs polish";

  const verdictColor =
    sentenceFeedback?.verdict === "natural"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : sentenceFeedback?.verdict === "retry"
        ? "border-rose-200 bg-rose-50 text-rose-900"
        : "border-amber-200 bg-amber-50 text-amber-900";

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header + Deck Generator */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Vocabulary Studio
          </h1>
          <p className="text-[15px] text-ink-secondary">
            <span className="font-mono tabular-nums text-ink">
              {masteredCount}/{vocabCards.length}
            </span>{" "}
            words mastered · Practice pronunciation and write sentences with {companion.name}.
          </p>
        </div>

        <form
          onSubmit={handleGenerateDeck}
          className="flex items-center gap-2 w-full lg:w-auto"
        >
          <input
            type="text"
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
            placeholder="Topic (e.g., Cooking, Design, Finance)"
            disabled={generating}
            className="flex-1 lg:w-64 h-11 px-3.5 text-sm bg-surface border border-line rounded-lg text-ink focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newTopic.trim() || generating}
            className="h-11 px-4 text-sm font-medium text-white bg-accent hover:bg-accent-hover disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{generating ? "Adding..." : "Add 5 words"}</span>
          </button>
        </form>
      </div>

      {genError && (
        <p role="alert" className="text-sm text-rose-700">
          {genError}
        </p>
      )}

      {/* Topic Filter */}
      <div className="flex items-center gap-1 p-1 bg-surface-muted rounded-lg overflow-x-auto w-fit max-w-full">
        {topics.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => {
              setTopicFilter(topic);
              setSelectedIndex(0);
              setIsFlipped(false);
              setSentenceFeedback(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              topicFilter === topic
                ? "bg-surface text-ink shadow-sm"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            {topic}
          </button>
        ))}
      </div>

      {/* Main Split Stage */}
      {activeCard ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Interactive Flashcard Column */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-surface border border-line rounded-2xl p-8 sm:p-10 min-h-[340px] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-ink-muted">
                  {activeCard.topic}
                  <span aria-hidden="true"> · </span>
                  {activeCard.partOfSpeech}
                  <span aria-hidden="true"> · </span>
                  CEFR {activeCard.level}
                </p>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {safeIndex + 1} / {filteredCards.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsFlipped((f) => !f)}
                className="my-8 text-left focus-visible:outline-accent rounded-xl w-full"
              >
                {!isFlipped ? (
                  <div className="text-center py-4 space-y-3">
                    <h2 className="font-display text-4xl sm:text-5xl font-semibold text-ink tracking-tight">
                      {activeCard.word}
                    </h2>
                    <p className="font-mono text-sm text-ink-muted">
                      {activeCard.phonetic}
                    </p>
                    <p className="pt-3 text-xs text-ink-secondary">
                      Click card to reveal definition and example
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs text-ink-muted mb-1">Definition</p>
                      <p className="text-lg text-ink leading-relaxed font-medium">
                        {activeCard.definition}
                      </p>
                    </div>
                    <div className="pt-4 border-t border-line">
                      <p className="text-xs text-ink-muted mb-1">In context</p>
                      <p className="text-[15px] text-ink-secondary leading-relaxed">
                        &ldquo;{activeCard.example}&rdquo;
                      </p>
                    </div>
                    <p className="text-xs text-ink-muted">
                      Similar words: {activeCard.synonym}
                    </p>
                  </div>
                )}
              </button>

              {/* Card Controls */}
              <div className="pt-5 border-t border-line flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSpeak(activeCard.word, false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-canvas hover:bg-surface-muted border border-line rounded-lg transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSpeak(activeCard.word, true)}
                    className="px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink border border-line rounded-lg transition-colors"
                  >
                    Slow
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFlipped((f) => !f)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink border border-line rounded-lg transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Flip</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleVocabMastered(activeCard.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      activeCard.mastered
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-line bg-surface text-ink hover:bg-surface-muted"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {activeCard.mastered ? "Mastered" : "Mark mastered"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => goToCard(safeIndex - 1)}
                    aria-label="Previous word"
                    className="w-8 h-8 rounded-lg border border-line flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToCard(safeIndex + 1)}
                    aria-label="Next word"
                    className="w-8 h-8 rounded-lg border border-line flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Practice in a Sentence */}
            <div className="bg-surface border border-line rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <CompanionAvatar size="sm" />
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    Use &ldquo;{activeCard.word}&rdquo; in a sentence
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {companion.name} will check how natural your sentence sounds.
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleCheckSentence}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={sentenceDraft}
                  onChange={(e) => setSentenceDraft(e.target.value)}
                  placeholder={`Write your own sentence using "${activeCard.word}"...`}
                  disabled={checkingSentence}
                  className="flex-1 h-11 px-4 text-sm bg-canvas border border-line rounded-lg text-ink focus:bg-surface focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!sentenceDraft.trim() || checkingSentence}
                  className="h-11 px-5 text-sm font-medium text-white bg-accent hover:bg-accent-hover disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {checkingSentence ? "Checking..." : "Check sentence"}
                </button>
              </form>

              {checkError && (
                <p role="alert" className="text-sm text-rose-700">
                  {checkError}
                </p>
              )}

              {sentenceFeedback && (
                <div
                  className={`rounded-xl border px-4 py-3.5 space-y-1.5 ${verdictColor}`}
                >
                  <p className="text-xs font-semibold">{verdictLabel}</p>
                  <p className="text-sm leading-relaxed">
                    {sentenceFeedback.feedback}
                  </p>
                  {sentenceFeedback.improvedSentence && (
                    <p className="text-sm pt-1">
                      <span className="font-medium">Suggested version: </span>
                      {sentenceFeedback.improvedSentence}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Deck Word List */}
          <aside className="lg:col-span-5 bg-surface border border-line rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                Deck words
              </h3>
              <span className="text-xs text-ink-muted font-mono tabular-nums">
                {filteredCards.length} total
              </span>
            </div>

            <div className="divide-y divide-line max-h-[520px] overflow-y-auto">
              {filteredCards.map((card, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <div
                    key={card.id}
                    className={`flex items-center justify-between gap-3 px-5 py-3.5 transition-colors ${
                      isSelected ? "bg-accent-soft/60" : "hover:bg-canvas"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => goToCard(idx)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-sm font-semibold text-ink truncate">
                        {card.word}
                      </p>
                      <p className="text-xs text-ink-muted truncate">
                        {card.partOfSpeech}
                        <span aria-hidden="true"> · </span>
                        {card.mastered ? "Mastered" : "Learning"}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeVocabCard(card.id)}
                      aria-label={`Delete ${card.word}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-rose-700 hover:bg-surface transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      ) : (
        <div className="bg-surface border border-line rounded-2xl p-10 text-center">
          <p className="text-sm text-ink-secondary">
            Your deck is empty. Type a topic above to generate 5 practical vocabulary cards.
          </p>
        </div>
      )}
    </div>
  );
}
