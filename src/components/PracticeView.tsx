import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCompanion } from "../context/CompanionContext";
import { CEFR_LEVELS, TEACHING_STYLES } from "../data/presets";
import { AppTab, ChatMessage } from "../types";
import {
  createSpeechRecognition,
  speakText,
  SpeechRecognitionLike,
  stopSpeaking,
} from "../utils/speech";
import { CompanionAvatar } from "./CompanionAvatar";

interface PracticeViewProps {
  onNavigate: (tab: AppTab) => void;
}

export function PracticeView({ onNavigate }: PracticeViewProps) {
  const {
    companion,
    companionMood,
    setCompanionMood,
    level,
    setLevel,
    activeScenario,
    messages,
    appendMessages,
    resetActiveConversation,
    recordCorrection,
    todayTurns,
    streakDays,
    vocabCards,
  } = useCompanion();

  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [slowMode, setSlowMode] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, isSending]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      recognitionRef.current?.stop();
    };
  }, []);

  const masteredCount = vocabCards.filter((c) => c.mastered).length;
  const styleLabel =
    TEACHING_STYLES.find((s) => s.id === companion.style)?.label ||
    "Warm & encouraging";

  const lastAssistantMessage = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");
  const suggestedReplies = lastAssistantMessage?.suggestedReplies || [];

  const handleToggleSpeak = (msg: ChatMessage) => {
    if (speakingId === msg.id || loadingAudioId === msg.id) {
      stopSpeaking();
      setSpeakingId(null);
      setLoadingAudioId(null);
      setCompanionMood("idle");
      return;
    }

    setErrorMsg(null);
    void speakText(msg.content, {
      rate: slowMode ? 0.78 : 1,
      onLoading: () => {
        setLoadingAudioId(msg.id);
        setSpeakingId(null);
        setCompanionMood("thinking");
      },
      onStart: () => {
        setLoadingAudioId((prev) => (prev === msg.id ? null : prev));
        setSpeakingId(msg.id);
        setCompanionMood("speaking");
      },
      onEnd: () => {
        setLoadingAudioId((prev) => (prev === msg.id ? null : prev));
        setSpeakingId((prev) => (prev === msg.id ? null : prev));
        setCompanionMood("idle");
      },
      onError: (message) => {
        setErrorMsg(message);
      },
    });
  };

  const handleToggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setCompanionMood("idle");
      return;
    }

    const rec = createSpeechRecognition();
    if (!rec) {
      setErrorMsg(
        "Voice dictation is not supported in this browser. You can type your reply below."
      );
      return;
    }

    setErrorMsg(null);
    recognitionRef.current = rec;
    rec.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setDraft(transcript);
    };
    rec.onerror = () => {
      setIsListening(false);
      setCompanionMood("idle");
    };
    rec.onend = () => {
      setIsListening(false);
      setCompanionMood("idle");
    };
    setIsListening(true);
    setCompanionMood("listening");
    rec.start();
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isSending) return;

    setErrorMsg(null);
    stopSpeaking();
    setSpeakingId(null);

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: Date.now(),
      scenarioTitle: activeScenario.title,
    };

    const historyPayload = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    appendMessages([userMsg], activeScenario.id);
    setDraft("");
    setIsSending(true);
    setCompanionMood("thinking");

    try {
      const response = await fetch("/api/tutor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          companionName: companion.name,
          companionStyle: companion.style,
          level,
          scenarioTitle: activeScenario.title,
          scenarioGoal: activeScenario.goal,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "Unable to get a reply right now.");
      }

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: data.reply || "Could you tell me a bit more about that?",
        timestamp: Date.now(),
        correction: data.correction || null,
        tip: data.tip || null,
        suggestedReplies: Array.isArray(data.suggestedReplies)
          ? data.suggestedReplies
          : [],
        scenarioTitle: activeScenario.title,
      };

      appendMessages([assistantMsg], activeScenario.id);

      if (data.correction && data.correction.improved) {
        recordCorrection({
          original: data.correction.original || text,
          improved: data.correction.improved,
          explanation: data.correction.explanation || "",
          scenarioTitle: activeScenario.title,
        });
      }
      setCompanionMood("idle");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to connect to the tutor. Please try again."
      );
      setCompanionMood("idle");
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(draft);
  };

  const handleReset = () => {
    stopSpeaking();
    setSpeakingId(null);
    setErrorMsg(null);
    resetActiveConversation();
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left Zone: Customizable Companion Stage */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <div className="bg-surface border border-line rounded-2xl p-6 flex flex-col items-center text-center">
            <div className="w-full max-w-[240px]">
              <CompanionAvatar size="stage" mood={companionMood} />
            </div>

            <div className="mt-5">
              <h1 className="font-display text-2xl font-semibold text-ink">
                {companion.name}
              </h1>
              <p className="mt-1 text-sm text-ink-secondary">
                {companion.subtitle}
              </p>
              <p className="mt-1.5 text-xs text-ink-muted">
                {styleLabel}
                <span aria-hidden="true"> · </span>
                Level {level}
              </p>
            </div>

            {/* Level Selector */}
            <div className="mt-6 pt-5 border-t border-line w-full text-left">
              <span className="block text-xs font-medium text-ink-secondary mb-2">
                English level
              </span>
              <div className="grid grid-cols-4 gap-1 p-1 bg-surface-muted rounded-lg">
                {CEFR_LEVELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLevel(item.id)}
                    title={item.description}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      level === item.id
                        ? "bg-surface text-ink shadow-sm"
                        : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quiet Learning Summary */}
            <div className="mt-5 pt-5 border-t border-line w-full grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="font-mono text-lg font-medium tabular-nums text-ink">
                  {todayTurns}
                </p>
                <p className="text-xs text-ink-muted">Today</p>
              </div>
              <div>
                <p className="font-mono text-lg font-medium tabular-nums text-ink">
                  {streakDays}d
                </p>
                <p className="text-xs text-ink-muted">Streak</p>
              </div>
              <div>
                <p className="font-mono text-lg font-medium tabular-nums text-ink">
                  {masteredCount}
                </p>
                <p className="text-xs text-ink-muted">Mastered</p>
              </div>
            </div>
          </div>

          {/* Active Scenario Summary */}
          <div className="bg-surface border border-line rounded-2xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-ink-muted">
                  {activeScenario.category}
                  <span aria-hidden="true"> · </span>
                  {activeScenario.duration}
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                  {activeScenario.title}
                </h2>
              </div>
            </div>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {activeScenario.goal}
            </p>
            <button
              type="button"
              onClick={() => onNavigate("scenarios")}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:text-accent-hover transition-colors"
            >
              <span>Browse scenarios</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* Right Zone: Live Conversation Studio */}
        <section className="lg:col-span-8 bg-surface border border-line rounded-2xl flex flex-col min-h-[560px] lg:min-h-[680px] overflow-hidden">
          {/* Conversation Toolbar */}
          <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-line shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <CompanionAvatar size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">
                  {activeScenario.title}
                </p>
                <p className="text-xs text-ink-muted truncate">
                  Speaking with {companion.name}
                  <span aria-hidden="true"> · </span>
                  CEFR {level}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSlowMode((s) => !s)}
                aria-pressed={slowMode}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  slowMode
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-surface text-ink-secondary hover:text-ink"
                }`}
              >
                {slowMode ? "0.8× Slow" : "1.0× Normal"}
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Restart conversation"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink border border-line rounded-lg hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Restart</span>
              </button>
            </div>
          </div>

          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-6 space-y-6">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const isSpeaking = speakingId === msg.id;
              const isLoadingAudio = loadingAudioId === msg.id;

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] sm:max-w-[72%] bg-accent text-white rounded-2xl rounded-tr-sm px-4 py-3">
                      <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="space-y-3">
                  {/* Optional gentle grammar polish directly above companion reply */}
                  {msg.correction && (
                    <div className="ml-12 max-w-[86%] rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 space-y-1.5">
                      <p className="text-xs font-semibold text-amber-800">
                        Suggested polish
                      </p>
                      <p className="text-sm text-ink">
                        <span className="line-through text-ink-muted mr-2">
                          {msg.correction.original}
                        </span>
                        <span className="font-medium text-ink">
                          {msg.correction.improved}
                        </span>
                      </p>
                      {msg.correction.explanation && (
                        <p className="text-xs text-ink-secondary leading-relaxed">
                          {msg.correction.explanation}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <CompanionAvatar size="sm" className="mt-0.5 shrink-0" />
                    <div className="max-w-[84%] sm:max-w-[76%] space-y-2">
                      <div className="bg-canvas border border-line rounded-2xl rounded-tl-sm px-4 py-3.5">
                        <p className="text-[15px] leading-relaxed text-ink whitespace-pre-wrap">
                          {msg.content}
                        </p>

                        <div className="mt-3 pt-2.5 border-t border-line/80 flex items-center justify-between gap-4">
                          <span className="text-xs text-ink-muted">
                            {companion.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleSpeak(msg)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-accent transition-colors"
                          >
                            {isLoadingAudio ? (
                              <span className="text-accent">Loading audio...</span>
                            ) : isSpeaking ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5 text-accent" />
                                <span className="text-accent">Stop audio</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Listen</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {msg.tip && (
                        <p className="text-xs text-ink-secondary px-1 leading-relaxed">
                          <span className="font-semibold text-ink">Phrase note: </span>
                          {msg.tip}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start gap-3">
                <CompanionAvatar size="sm" className="mt-0.5 shrink-0" />
                <div className="bg-canvas border border-line rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-ink-secondary">
                  {companion.name} is replying...
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                {errorMsg}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Suggested Replies + Composer */}
          <div className="border-t border-line bg-surface px-5 sm:px-6 py-4 space-y-3 shrink-0">
            {suggestedReplies.length > 0 && !isSending && (
              <div className="flex flex-wrap gap-2">
                {suggestedReplies.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => sendMessage(reply)}
                    className="text-left text-xs font-medium text-ink-secondary hover:text-accent hover:border-accent/50 bg-canvas hover:bg-accent-soft/50 border border-line rounded-lg px-3 py-1.5 transition-colors"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={isListening ? "Stop voice input" : "Speak reply"}
                className={`w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                  isListening
                    ? "bg-rose-50 border-rose-300 text-rose-700"
                    : "bg-canvas border-line text-ink-secondary hover:text-ink"
                }`}
              >
                {isListening ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>

              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Reply to ${companion.name} in English...`}
                disabled={isSending}
                className="flex-1 min-w-0 h-11 px-4 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent focus:outline-none disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={!draft.trim() || isSending}
                className="h-11 px-4 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-45 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
