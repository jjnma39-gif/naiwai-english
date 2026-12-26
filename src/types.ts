export type AppTab = "practice" | "scenarios" | "vocabulary" | "progress";

export type CefrLevel = "A2" | "B1" | "B2" | "C1";

export type TeachingStyle = "warm" | "direct" | "playful" | "academic";

export type FrameShape = "original" | "rounded" | "circle" | "portrait";

export type CompanionMood =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "celebrating";

export interface CompanionFraming {
  zoom: number; // 1 to 2.2
  offsetX: number; // -40 to 40 (%)
  offsetY: number; // -40 to 40 (%)
  shape: FrameShape;
  backdropColor: string;
}

export interface CompanionProfile {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  style: TeachingStyle;
  greeting: string;
  voiceName: string;
  framing: CompanionFraming;
}

export interface Scenario {
  id: string;
  title: string;
  category: "Daily Life" | "Travel" | "Workplace" | "Social" | "Custom";
  level: CefrLevel;
  duration: string;
  summary: string;
  goal: string;
  starterPrompt: string;
  suggestedReplies: string[];
  imageUrl?: string;
  isCustom?: boolean;
}

export interface GrammarCorrection {
  original: string;
  improved: string;
  explanation: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  correction?: GrammarCorrection | null;
  tip?: string | null;
  suggestedReplies?: string[];
  scenarioTitle?: string;
}

export interface VocabCard {
  id: string;
  word: string;
  phonetic: string;
  partOfSpeech: string;
  definition: string;
  example: string;
  synonym: string;
  topic: string;
  level: CefrLevel;
  mastered: boolean;
}

export interface PracticeActivityLog {
  date: string; // YYYY-MM-DD
  turns: number;
}

export interface CorrectionHistoryItem {
  id: string;
  original: string;
  improved: string;
  explanation: string;
  timestamp: number;
  scenarioTitle: string;
}
