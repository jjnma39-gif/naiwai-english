import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_SCENARIOS,
  OFFICIAL_COMPANION,
  STARTER_VOCABULARY,
} from "../data/presets";
import {
  CefrLevel,
  ChatMessage,
  CompanionMood,
  CompanionProfile,
  CorrectionHistoryItem,
  PracticeActivityLog,
  Scenario,
  VocabCard,
} from "../types";
import {
  clearLegacyCompanionOverrides,
  getTodayKey,
  readJsonStorage,
  writeJsonStorage,
} from "../utils/storage";

const KEYS = {
  level: "verba_level_v1",
  activeScenarioId: "verba_active_scenario_v1",
  customScenarios: "verba_custom_scenarios_v1",
  messagesByScenario: "verba_messages_by_scenario_v1",
  vocab: "verba_vocab_v1",
  activity: "verba_activity_v1",
  corrections: "verba_corrections_v1",
};

interface OwnerActionResult {
  ok: boolean;
  error?: string;
}

interface CompanionContextValue {
  /** Official app-controlled companion (奶蛙老师). Image comes from the server, never visitor localStorage. */
  companion: CompanionProfile;
  companionMood: CompanionMood;
  setCompanionMood: (mood: CompanionMood) => void;

  // Owner-only avatar management (session token kept strictly in JS memory)
  isOwnerModalOpen: boolean;
  openOwnerModal: () => void;
  closeOwnerModal: () => void;
  isOwnerAuthenticated: boolean;
  ownerSetupRequired: boolean;
  ownerAuthSource: "env" | "claimed" | "unconfigured";
  refreshOfficialAvatar: () => Promise<void>;
  setupOwnerPassword: (password: string) => Promise<OwnerActionResult>;
  loginOwner: (password: string) => Promise<OwnerActionResult>;
  logoutOwner: () => Promise<void>;
  uploadOfficialAvatar: (file: File) => Promise<OwnerActionResult>;
  removeOfficialAvatar: () => Promise<OwnerActionResult>;

  // Learning state (unchanged)
  level: CefrLevel;
  setLevel: (lvl: CefrLevel) => void;
  scenarios: Scenario[];
  activeScenario: Scenario;
  selectScenario: (scenarioId: string) => void;
  addCustomScenario: (scenario: Omit<Scenario, "id" | "isCustom">) => Scenario;
  messages: ChatMessage[];
  appendMessages: (items: ChatMessage[], targetScenarioId?: string) => void;
  resetActiveConversation: () => void;

  // Vocabulary
  vocabCards: VocabCard[];
  toggleVocabMastered: (cardId: string) => void;
  addVocabCards: (cards: Omit<VocabCard, "id" | "mastered">[]) => void;
  removeVocabCard: (cardId: string) => void;

  // Progress
  activityLog: PracticeActivityLog[];
  correctionHistory: CorrectionHistoryItem[];
  recordCorrection: (item: Omit<CorrectionHistoryItem, "id" | "timestamp">) => void;
  totalTurns: number;
  todayTurns: number;
  streakDays: number;
}

const CompanionContext = createContext<CompanionContextValue | null>(null);

function makeInitialMessages(scenario: Scenario): ChatMessage[] {
  const greeting =
    scenario.id === "everyday-free"
      ? OFFICIAL_COMPANION.greeting
      : scenario.starterPrompt;
  return [
    {
      id: `init-${scenario.id}`,
      role: "assistant",
      content: greeting,
      timestamp: Date.now(),
      suggestedReplies: scenario.suggestedReplies,
      scenarioTitle: scenario.title,
    },
  ];
}

function computeStreak(log: PracticeActivityLog[]): number {
  const activeDates = new Set(log.filter((e) => e.turns > 0).map((e) => e.date));
  if (activeDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayStr = getTodayKey();
  if (!activeDates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    const key = `${y}-${m}-${d}`;
    if (activeDates.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function CompanionProvider({ children }: { children: ReactNode }) {
  // Always clear legacy browser-local avatar overrides so visitors always see the server's official avatar
  useEffect(() => {
    clearLegacyCompanionOverrides();
  }, []);

  // Server-controlled official avatar URL + in-memory owner session
  const [officialAvatarUrl, setOfficialAvatarUrl] = useState<string>("");
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerSetupRequired, setOwnerSetupRequired] = useState<boolean>(false);
  const [ownerAuthSource, setOwnerAuthSource] = useState<
    "env" | "claimed" | "unconfigured"
  >("unconfigured");
  const [isOwnerModalOpen, setIsOwnerModalOpen] = useState<boolean>(false);

  const [level, setLevelState] = useState<CefrLevel>(() =>
    readJsonStorage<CefrLevel>(KEYS.level, "B1")
  );
  const [customScenarios, setCustomScenarios] = useState<Scenario[]>(() =>
    readJsonStorage<Scenario[]>(KEYS.customScenarios, [])
  );
  const [activeScenarioId, setActiveScenarioId] = useState<string>(() =>
    readJsonStorage<string>(KEYS.activeScenarioId, DEFAULT_SCENARIOS[0].id)
  );
  const [messagesByScenario, setMessagesByScenario] = useState<
    Record<string, ChatMessage[]>
  >(() =>
    readJsonStorage<Record<string, ChatMessage[]>>(KEYS.messagesByScenario, {})
  );
  const [vocabCards, setVocabCards] = useState<VocabCard[]>(() =>
    readJsonStorage<VocabCard[]>(KEYS.vocab, STARTER_VOCABULARY)
  );
  const [activityLog, setActivityLog] = useState<PracticeActivityLog[]>(() =>
    readJsonStorage<PracticeActivityLog[]>(KEYS.activity, [])
  );
  const [correctionHistory, setCorrectionHistory] = useState<
    CorrectionHistoryItem[]
  >(() => readJsonStorage<CorrectionHistoryItem[]>(KEYS.corrections, []));

  const [companionMood, setCompanionMood] = useState<CompanionMood>("idle");

  const refreshOfficialAvatar = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (ownerToken) {
        headers.Authorization = `Bearer ${ownerToken}`;
      }
      const res = await fetch("/api/official-avatar/meta", {
        cache: "no-store",
        headers,
      });
      if (!res.ok) return;
      const data = await res.json();
      setOfficialAvatarUrl(
        data.hasAvatar && typeof data.avatarUrl === "string" ? data.avatarUrl : ""
      );
      setOwnerSetupRequired(Boolean(data.setupRequired));
      if (
        data.authSource === "env" ||
        data.authSource === "claimed" ||
        data.authSource === "unconfigured"
      ) {
        setOwnerAuthSource(data.authSource);
      }
      if (ownerToken && !data.isOwner) {
        setOwnerToken(null);
      }
    } catch {
      // Keep current view stable if meta fetch fails momentarily.
    }
  }, [ownerToken]);

  useEffect(() => {
    refreshOfficialAvatar();
  }, [refreshOfficialAvatar]);

  const companion = useMemo<CompanionProfile>(
    () => ({
      ...OFFICIAL_COMPANION,
      name: "奶蛙老师",
      imageUrl: officialAvatarUrl,
    }),
    [officialAvatarUrl]
  );

  const setupOwnerPassword = useCallback(
    async (password: string): Promise<OwnerActionResult> => {
      try {
        const res = await fetch("/api/owner/setup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data?.error || "Could not set password." };
        }
        if (typeof data.token === "string") {
          setOwnerToken(data.token);
          setOwnerSetupRequired(false);
          setOwnerAuthSource("claimed");
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while saving password." };
      }
    },
    []
  );

  const loginOwner = useCallback(
    async (password: string): Promise<OwnerActionResult> => {
      try {
        const res = await fetch("/api/owner/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data?.setupRequired) {
            setOwnerSetupRequired(true);
            setOwnerAuthSource("unconfigured");
          }
          return { ok: false, error: data?.error || "Incorrect password." };
        }
        if (typeof data.token === "string") {
          setOwnerToken(data.token);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while signing in." };
      }
    },
    []
  );

  const logoutOwner = useCallback(async () => {
    const token = ownerToken;
    setOwnerToken(null);
    if (!token) return;
    try {
      await fetch("/api/owner/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Token cleared locally either way.
    }
  }, [ownerToken]);

  const uploadOfficialAvatar = useCallback(
    async (file: File): Promise<OwnerActionResult> => {
      if (!ownerToken) {
        return { ok: false, error: "Please sign in as the website owner first." };
      }
      if (file.size === 0) {
        return { ok: false, error: "That file appears to be empty. Please select another image." };
      }
      if (file.size > 10 * 1024 * 1024) {
        return {
          ok: false,
          error: "That image is larger than 10 MB. Please choose a smaller file.",
        };
      }

      try {
        // Send exact raw unmodified binary bytes directly to server (zero redraw/compression)
        const buffer = await file.arrayBuffer();
        const res = await fetch("/api/owner/avatar", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            Authorization: `Bearer ${ownerToken}`,
          },
          body: buffer,
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 401) setOwnerToken(null);
          return { ok: false, error: data?.error || "Upload failed." };
        }
        if (typeof data.avatarUrl === "string") {
          setOfficialAvatarUrl(data.avatarUrl);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while uploading image." };
      }
    },
    [ownerToken]
  );

  const removeOfficialAvatar = useCallback(async (): Promise<OwnerActionResult> => {
    if (!ownerToken) {
      return { ok: false, error: "Please sign in as the website owner first." };
    }
    try {
      const res = await fetch("/api/owner/avatar", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) setOwnerToken(null);
        return { ok: false, error: data?.error || "Could not remove avatar." };
      }
      setOfficialAvatarUrl("");
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error while removing avatar." };
    }
  }, [ownerToken]);

  // Persist learning progress only (never avatar or companion identity)
  useEffect(() => {
    writeJsonStorage(KEYS.level, level);
  }, [level]);

  useEffect(() => {
    writeJsonStorage(KEYS.customScenarios, customScenarios);
  }, [customScenarios]);

  useEffect(() => {
    writeJsonStorage(KEYS.activeScenarioId, activeScenarioId);
  }, [activeScenarioId]);

  useEffect(() => {
    writeJsonStorage(KEYS.messagesByScenario, messagesByScenario);
  }, [messagesByScenario]);

  useEffect(() => {
    writeJsonStorage(KEYS.vocab, vocabCards);
  }, [vocabCards]);

  useEffect(() => {
    writeJsonStorage(KEYS.activity, activityLog);
  }, [activityLog]);

  useEffect(() => {
    writeJsonStorage(KEYS.corrections, correctionHistory);
  }, [correctionHistory]);

  const scenarios = useMemo(
    () => [...customScenarios, ...DEFAULT_SCENARIOS],
    [customScenarios]
  );

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeScenarioId) || DEFAULT_SCENARIOS[0],
    [scenarios, activeScenarioId]
  );

  const messages = useMemo(() => {
    const existing = messagesByScenario[activeScenario.id];
    if (existing && existing.length > 0) return existing;
    return makeInitialMessages(activeScenario);
  }, [messagesByScenario, activeScenario]);

  const setLevel = useCallback((lvl: CefrLevel) => {
    setLevelState(lvl);
  }, []);

  const selectScenario = useCallback((scenarioId: string) => {
    setActiveScenarioId(scenarioId);
  }, []);

  const addCustomScenario = useCallback(
    (input: Omit<Scenario, "id" | "isCustom">) => {
      const created: Scenario = {
        ...input,
        id: `custom-scenario-${Date.now()}`,
        isCustom: true,
      };
      setCustomScenarios((prev) => [created, ...prev].slice(0, 12));
      setActiveScenarioId(created.id);
      return created;
    },
    []
  );

  const appendMessages = useCallback(
    (items: ChatMessage[], targetScenarioId?: string) => {
      const sid = targetScenarioId || activeScenario.id;
      const userTurnCount = items.filter((m) => m.role === "user").length;

      setMessagesByScenario((prev) => {
        const current =
          prev[sid] && prev[sid].length > 0
            ? prev[sid]
            : makeInitialMessages(activeScenario);
        return {
          ...prev,
          [sid]: [...current, ...items],
        };
      });

      if (userTurnCount > 0) {
        const today = getTodayKey();
        setActivityLog((prev) => {
          const existing = prev.find((e) => e.date === today);
          if (existing) {
            return prev.map((e) =>
              e.date === today ? { ...e, turns: e.turns + userTurnCount } : e
            );
          }
          return [...prev, { date: today, turns: userTurnCount }].slice(-60);
        });
      }
    },
    [activeScenario]
  );

  const resetActiveConversation = useCallback(() => {
    setMessagesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: makeInitialMessages(activeScenario),
    }));
  }, [activeScenario]);

  const toggleVocabMastered = useCallback((cardId: string) => {
    setVocabCards((prev) =>
      prev.map((card) =>
        card.id === cardId ? { ...card, mastered: !card.mastered } : card
      )
    );
  }, []);

  const addVocabCards = useCallback(
    (cards: Omit<VocabCard, "id" | "mastered">[]) => {
      const now = Date.now();
      const created: VocabCard[] = cards.map((card, i) => ({
        ...card,
        id: `vocab-${now}-${i}`,
        mastered: false,
      }));
      setVocabCards((prev) => [...created, ...prev]);
    },
    []
  );

  const removeVocabCard = useCallback((cardId: string) => {
    setVocabCards((prev) => prev.filter((c) => c.id !== cardId));
  }, []);

  const recordCorrection = useCallback(
    (item: Omit<CorrectionHistoryItem, "id" | "timestamp">) => {
      const entry: CorrectionHistoryItem = {
        ...item,
        id: `corr-${Date.now()}`,
        timestamp: Date.now(),
      };
      setCorrectionHistory((prev) => [entry, ...prev].slice(0, 30));
    },
    []
  );

  const totalTurns = useMemo(
    () => activityLog.reduce((sum, entry) => sum + entry.turns, 0),
    [activityLog]
  );

  const todayTurns = useMemo(() => {
    const today = getTodayKey();
    return activityLog.find((e) => e.date === today)?.turns || 0;
  }, [activityLog]);

  const streakDays = useMemo(() => computeStreak(activityLog), [activityLog]);

  const value = useMemo<CompanionContextValue>(
    () => ({
      companion,
      companionMood,
      setCompanionMood,
      isOwnerModalOpen,
      openOwnerModal: () => {
        refreshOfficialAvatar();
        setIsOwnerModalOpen(true);
      },
      closeOwnerModal: () => setIsOwnerModalOpen(false),
      isOwnerAuthenticated: Boolean(ownerToken),
      ownerSetupRequired,
      ownerAuthSource,
      refreshOfficialAvatar,
      setupOwnerPassword,
      loginOwner,
      logoutOwner,
      uploadOfficialAvatar,
      removeOfficialAvatar,
      level,
      setLevel,
      scenarios,
      activeScenario,
      selectScenario,
      addCustomScenario,
      messages,
      appendMessages,
      resetActiveConversation,
      vocabCards,
      toggleVocabMastered,
      addVocabCards,
      removeVocabCard,
      activityLog,
      correctionHistory,
      recordCorrection,
      totalTurns,
      todayTurns,
      streakDays,
    }),
    [
      companion,
      companionMood,
      isOwnerModalOpen,
      refreshOfficialAvatar,
      ownerToken,
      ownerSetupRequired,
      ownerAuthSource,
      setupOwnerPassword,
      loginOwner,
      logoutOwner,
      uploadOfficialAvatar,
      removeOfficialAvatar,
      level,
      setLevel,
      scenarios,
      activeScenario,
      selectScenario,
      addCustomScenario,
      messages,
      appendMessages,
      resetActiveConversation,
      vocabCards,
      toggleVocabMastered,
      addVocabCards,
      removeVocabCard,
      activityLog,
      correctionHistory,
      recordCorrection,
      totalTurns,
      todayTurns,
      streakDays,
    ]
  );

  return (
    <CompanionContext.Provider value={value}>
      {children}
    </CompanionContext.Provider>
  );
}

export function useCompanion() {
  const ctx = useContext(CompanionContext);
  if (!ctx) {
    throw new Error("useCompanion must be used inside CompanionProvider");
  }
  return ctx;
}
