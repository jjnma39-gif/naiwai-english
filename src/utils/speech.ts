let activeAudio: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
const ttsCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 40;

export function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return [];
  }
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith("en"));
}

export function stopSpeaking(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function cacheAudio(key: string, dataUrl: string): void {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, dataUrl);
}

/**
 * Plays 奶蛙老师's cute, high-pitched, playful cartoon-style voice generated server-side
 * by Gemini 3.8 Flash TTS (clear English pronunciation + natural Mandarin Chinese).
 */
export async function speakText(
  text: string,
  options?: {
    voiceName?: string;
    rate?: number;
    onLoading?: () => void;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (message: string) => void;
  }
): Promise<boolean> {
  const clean = text.trim();
  if (!clean) return false;

  stopSpeaking();

  const slow = (options?.rate ?? 1) < 0.88;
  const cacheKey = `${slow ? "slow" : "normal"}:${clean}`;

  const playDataUrl = (dataUrl: string): Promise<boolean> =>
    new Promise((resolve) => {
      const audio = new Audio(dataUrl);
      activeAudio = audio;
      audio.onplay = () => options?.onStart?.();
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        options?.onEnd?.();
        resolve(true);
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        options?.onEnd?.();
        options?.onError?.("Could not play 奶蛙老师's audio clip.");
        resolve(false);
      };
      audio.play().catch(() => {
        if (activeAudio === audio) activeAudio = null;
        options?.onEnd?.();
        options?.onError?.(
          "Audio playback was blocked by the browser. Tap Listen again."
        );
        resolve(false);
      });
    });

  const cached = ttsCache.get(cacheKey);
  if (cached) {
    return playDataUrl(cached);
  }

  const controller = new AbortController();
  activeAbortController = controller;
  options?.onLoading?.();

  try {
    const response = await fetch("/api/tutor/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean, slow }),
      signal: controller.signal,
    });

    if (controller.signal.aborted) return false;

    const data = await response.json();
    if (!response.ok || !data?.audioBase64) {
      options?.onEnd?.();
      options?.onError?.(
        data?.error || "Unable to generate 奶蛙老师's voice right now."
      );
      return false;
    }

    const mimeType = typeof data.mimeType === "string" ? data.mimeType : "audio/wav";
    const dataUrl = `data:${mimeType};base64,${data.audioBase64}`;
    cacheAudio(cacheKey, dataUrl);
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
    return await playDataUrl(dataUrl);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return false;
    }
    options?.onEnd?.();
    options?.onError?.("Unable to reach 奶蛙老师's voice right now.");
    return false;
  }
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function createSpeechRecognition(): SpeechRecognitionLike | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = "en-US";
  rec.interimResults = true;
  rec.continuous = false;
  return rec;
}
