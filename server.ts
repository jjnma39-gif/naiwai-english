import "dotenv/config";
import crypto from "crypto";
import express, { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";
const MODEL_NAME = "gemini-helium";
const OFFICIAL_TUTOR_NAME = "奶蛙老师";
const APP_BRAND_NAME = "奶蛙教英语";

// Persistent server-side directory for official avatar and owner credential hash
const DATA_DIR = path.resolve(isProduction ? path.join(__dirname, "..", "data") : path.join(__dirname, "data"));
const AVATAR_META_PATH = path.resolve(DATA_DIR, "official-avatar.json");
const OWNER_AUTH_PATH = path.resolve(DATA_DIR, "owner-auth.json");
const MAX_AVATAR_BYTES = 10 * 1024 * 1024; // 10 MB

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function resolveInsideDataDir(filename: string): string | null {
  const safeBase = path.basename(filename);
  const resolved = path.resolve(DATA_DIR, safeBase);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

interface AvatarMetadata {
  filename: string;
  mimeType: string;
  size: number;
  updatedAt: number;
}

interface OwnerAuthRecord {
  salt: string;
  hash: string;
  createdAt: number;
}

interface OwnerSession {
  expiresAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const activeSessions = new Map<string, OwnerSession>();

// Lightweight in-memory failed login throttling per IP
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_FAILED_ATTEMPTS = 8;
const LOCKOUT_MS = 10 * 60 * 1000;

function getClientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

function isRateLimited(ip: string): boolean {
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOCKOUT_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

function getEnvOwnerPasscode(): string {
  return (process.env.OWNER_PASSCODE || "").trim();
}

function readOwnerAuthRecord(): OwnerAuthRecord | null {
  try {
    if (!fs.existsSync(OWNER_AUTH_PATH)) return null;
    const raw = fs.readFileSync(OWNER_AUTH_PATH, "utf-8");
    const parsed = JSON.parse(raw) as OwnerAuthRecord;
    if (
      parsed &&
      typeof parsed.salt === "string" &&
      typeof parsed.hash === "string" &&
      parsed.salt.length > 0 &&
      parsed.hash.length > 0
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function scryptHash(password: string, saltHex: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, Buffer.from(saltHex, "hex"), 64, (err, derived) => {
      if (err) reject(err);
      else resolve(derived.toString("hex"));
    });
  });
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function safeEqualUtf8(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function issueSessionToken(): string {
  const token = crypto.randomBytes(32).toString("base64url");
  activeSessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const session = activeSessions.get(token);
  if (!session) return false;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

function requireOwnerAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: "Owner sign-in is required to modify the official avatar." });
    return;
  }
  next();
}

function readAvatarMetadata(): AvatarMetadata | null {
  try {
    if (!fs.existsSync(AVATAR_META_PATH)) return null;
    const raw = fs.readFileSync(AVATAR_META_PATH, "utf-8");
    const parsed = JSON.parse(raw) as AvatarMetadata;
    if (!parsed || typeof parsed.filename !== "string" || typeof parsed.mimeType !== "string") {
      return null;
    }
    const filePath = resolveInsideDataDir(parsed.filename);
    if (!filePath || !fs.existsSync(filePath)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Validates raster image bytes strictly by magic signature so exact original bytes
 * can be stored and served without re-encoding or executing active SVG/HTML content.
 */
function detectSafeImageFormat(
  buffer: Buffer
): { ext: string; mimeType: string } | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: "png", mimeType: "image/png" };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mimeType: "image/jpeg" };
  }

  // GIF: GIF87a or GIF89a
  const gifSig = buffer.subarray(0, 6).toString("ascii");
  if (gifSig === "GIF87a" || gifSig === "GIF89a") {
    return { ext: "gif", mimeType: "image/gif" };
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString("ascii");
  const webp = buffer.subarray(8, 12).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return { ext: "webp", mimeType: "image/webp" };
  }

  return null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const CUTE_TUTOR_VOICE_BASE_STYLE =
  "Cute, high-pitched, playful, cheerful original mascot voice inspired by the upbeat, innocent personality of a friendly little cartoon companion—warm, lively, adorable, and encouraging without imitating any existing character. Pronounce all English words with crisp, clear, accurate neutral pronunciation suitable for learners. Pronounce any Chinese words with warm, natural Mandarin pronunciation.";

function getApiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message:
        "Please check your API key in the Settings > Secrets panel and try again.",
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        "The AI tutor is temporarily rate-limited. Please wait a moment and try again.",
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 502,
      message: "The AI tutor model could not be reached. Please try again shortly.",
    };
  }
  return {
    status: 500,
    message: "Unable to reach the English tutor right now. Please try again.",
  };
}

interface IncomingHistoryItem {
  role: "user" | "assistant";
  content: string;
}

const STYLE_PROMPTS: Record<string, string> = {
  warm: "Warm, patient, and encouraging. Celebrate progress naturally without overdoing praise.",
  direct: "Concise, clear, and practical. Focus quickly on natural phrasing and crisp feedback.",
  playful: "Curious, lighthearted, and conversational. Keep dialogue engaging with everyday expressions.",
  academic: "Articulate, structured, and precise. Introduce refined vocabulary and nuanced phrasing.",
};

async function startServer() {
  ensureDataDir();

  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Public read-only endpoint for official avatar status + owner auth state
  app.get("/api/official-avatar/meta", (req: Request, res: Response) => {
    const meta = readAvatarMetadata();
    const envPasscode = getEnvOwnerPasscode();
    const hasClaimedHash = Boolean(readOwnerAuthRecord());
    const authSource = envPasscode
      ? "env"
      : hasClaimedHash
        ? "claimed"
        : "unconfigured";
    const isOwner = isTokenValid(extractBearerToken(req));

    res.setHeader("Cache-Control", "no-store");
    res.json({
      hasAvatar: Boolean(meta),
      avatarUrl: meta ? `/api/official-avatar?v=${meta.updatedAt}` : "",
      updatedAt: meta ? meta.updatedAt : null,
      setupRequired: authSource === "unconfigured",
      authSource,
      isOwner,
    });
  });

  // Public read-only endpoint serving exact unmodified original avatar bytes
  app.get("/api/official-avatar", (_req: Request, res: Response) => {
    const meta = readAvatarMetadata();
    if (!meta) {
      res.status(404).json({ error: "Official avatar has not been uploaded yet." });
      return;
    }
    const filePath = resolveInsideDataDir(meta.filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: "Official avatar file not found." });
      return;
    }
    res.setHeader("Content-Type", meta.mimeType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.status(404).json({ error: "Official avatar file not found." });
        return;
      }
      res.status(200).send(data);
    });
  });

  // First-run atomic owner password setup (locks immediately once claimed or when OWNER_PASSCODE env is set)
  app.post("/api/owner/setup", async (req: Request, res: Response) => {
    try {
      if (getEnvOwnerPasscode()) {
        res.status(403).json({
          error:
            "Owner passcode is already configured in server settings (OWNER_PASSCODE).",
        });
        return;
      }

      if (readOwnerAuthRecord()) {
        res.status(409).json({
          error: "Owner password has already been set. Please sign in instead.",
        });
        return;
      }

      const password =
        typeof req.body?.password === "string" ? req.body.password.trim() : "";
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({
          error: "Please choose an owner password between 8 and 128 characters.",
        });
        return;
      }

      ensureDataDir();
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = await scryptHash(password, salt);
      const record: OwnerAuthRecord = {
        salt,
        hash,
        createdAt: Date.now(),
      };

      // Atomic exclusive write prevents race conditions on double setup
      fs.writeFileSync(OWNER_AUTH_PATH, JSON.stringify(record, null, 2), {
        flag: "wx",
        mode: 0o600,
      });

      const token = issueSessionToken();
      res.status(201).json({ token, isOwner: true });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EEXIST") {
        res.status(409).json({
          error: "Owner password has already been set. Please sign in instead.",
        });
        return;
      }
      res.status(500).json({ error: "Could not save owner password." });
    }
  });

  // Owner sign-in returning an in-memory Bearer token
  app.post("/api/owner/login", async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        error: "Too many failed attempts. Please wait a few minutes and try again.",
      });
      return;
    }

    const password =
      typeof req.body?.password === "string" ? req.body.password.trim() : "";
    if (!password) {
      res.status(400).json({ error: "Please enter the owner password." });
      return;
    }

    try {
      const envPasscode = getEnvOwnerPasscode();
      let valid = false;

      if (envPasscode) {
        // Configured OWNER_PASSCODE always overrides any claimed fallback hash
        valid = safeEqualUtf8(password, envPasscode);
      } else {
        const stored = readOwnerAuthRecord();
        if (!stored) {
          res.status(400).json({
            error: "Owner password has not been set up yet.",
            setupRequired: true,
          });
          return;
        }
        const candidateHash = await scryptHash(password, stored.salt);
        valid = safeEqualHex(candidateHash, stored.hash);
      }

      if (!valid) {
        recordFailedAttempt(ip);
        res.status(401).json({ error: "Incorrect owner password." });
        return;
      }

      clearFailedAttempts(ip);
      const token = issueSessionToken();
      res.json({ token, isOwner: true });
    } catch {
      res.status(500).json({ error: "Unable to verify password right now." });
    }
  });

  app.post("/api/owner/logout", (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      activeSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // Owner-only exact binary image upload (zero redraw, zero compression, zero cropping)
  app.post(
    "/api/owner/avatar",
    requireOwnerAuth,
    express.raw({
      type: () => true,
      limit: MAX_AVATAR_BYTES,
    }),
    (req: Request, res: Response) => {
      try {
        const rawBody = req.body;
        if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
          res.status(400).json({
            error: "No image data was received. Please select a PNG, JPG, WebP, or GIF image.",
          });
          return;
        }

        if (rawBody.length > MAX_AVATAR_BYTES) {
          res.status(413).json({
            error: "That image exceeds the 10 MB limit. Please choose a smaller file.",
          });
          return;
        }

        const detected = detectSafeImageFormat(rawBody);
        if (!detected) {
          res.status(400).json({
            error:
              "Unsupported format. Please select a PNG, JPG, WebP, or GIF image (if using an iPhone HEIC photo, export or screenshot it as JPG/PNG).",
          });
          return;
        }

        ensureDataDir();

        // Clean up any previous avatar file safely
        const previous = readAvatarMetadata();
        if (previous) {
          const prevPath = resolveInsideDataDir(previous.filename);
          if (prevPath && fs.existsSync(prevPath)) {
            fs.unlinkSync(prevPath);
          }
        }

        const filename = `official-avatar.${detected.ext}`;
        const destPath = resolveInsideDataDir(filename);
        if (!destPath) {
          res.status(400).json({ error: "Invalid destination path." });
          return;
        }

        fs.writeFileSync(destPath, rawBody);

        const meta: AvatarMetadata = {
          filename,
          mimeType: detected.mimeType,
          size: rawBody.length,
          updatedAt: Date.now(),
        };
        fs.writeFileSync(AVATAR_META_PATH, JSON.stringify(meta, null, 2));

        res.json({
          ok: true,
          hasAvatar: true,
          avatarUrl: `/api/official-avatar?v=${meta.updatedAt}`,
          updatedAt: meta.updatedAt,
        });
      } catch {
        res.status(500).json({ error: "Could not save the official avatar." });
      }
    }
  );

  // Owner-only avatar removal
  app.delete(
    "/api/owner/avatar",
    requireOwnerAuth,
    (_req: Request, res: Response) => {
      try {
        const previous = readAvatarMetadata();
        if (previous) {
          const prevPath = resolveInsideDataDir(previous.filename);
          if (prevPath && fs.existsSync(prevPath)) {
            fs.unlinkSync(prevPath);
          }
        }
        if (fs.existsSync(AVATAR_META_PATH)) {
          fs.unlinkSync(AVATAR_META_PATH);
        }
        res.json({ ok: true, hasAvatar: false, avatarUrl: "" });
      } catch {
        res.status(500).json({ error: "Could not remove the official avatar." });
      }
    }
  );

  app.post("/api/tutor/chat", async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Your API key is not configured yet. Please check the Settings > Secrets panel to enable live AI tutoring.",
      });
      return;
    }

    try {
      const {
        message,
        history = [],
        companionStyle = "warm",
        level = "B1",
        scenarioTitle = "Everyday Conversation",
        scenarioGoal = "Practice natural, relaxed English dialogue.",
      } = req.body as {
        message?: string;
        history?: IncomingHistoryItem[];
        companionStyle?: string;
        level?: string;
        scenarioTitle?: string;
        scenarioGoal?: string;
      };

      const trimmedMessage = typeof message === "string" ? message.trim() : "";
      if (!trimmedMessage) {
        res.status(400).json({ error: "Please enter a message to practice." });
        return;
      }

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-12)
            .filter(
              (item) =>
                item &&
                (item.role === "user" || item.role === "assistant") &&
                typeof item.content === "string" &&
                item.content.trim().length > 0
            )
        : [];

      const safeName = OFFICIAL_TUTOR_NAME;
      const safeLevel = ["A2", "B1", "B2", "C1"].includes(level) ? level : "B1";
      const styleGuidance = STYLE_PROMPTS[companionStyle] || STYLE_PROMPTS.warm;

      const systemInstruction = [
        `You are ${safeName}, the official English learning tutor inside the ${APP_BRAND_NAME} app.`,
        `Personality: ${styleGuidance}`,
        `Target learner level: CEFR ${safeLevel}. Match your vocabulary and sentence complexity to ${safeLevel}.`,
        `Current scenario: "${scenarioTitle}". Goal: ${scenarioGoal}.`,
        `Keep your "reply" natural, concise (2-3 sentences), and end with a light follow-up question or prompt so the conversation flows naturally.`,
        `Only include "correction" if the learner's latest message has a real grammar, spelling, preposition, or awkward phrasing error. Otherwise set "correction" to null. Keep explanations short and kind.`,
        `Include a brief, practical "tip" (one short sentence) introducing a useful idiom, collocation, or pronunciation hint relevant to the turn, or set to null if unnecessary.`,
        `Provide exactly 3 short, natural "suggestedReplies" the learner could click to respond next at CEFR ${safeLevel}.`,
      ].join("\n");

      const transcript = safeHistory
        .map((turn) =>
          turn.role === "user"
            ? `Learner: ${turn.content.trim()}`
            : `${safeName}: ${turn.content.trim()}`
        )
        .join("\n");

      const inputText = transcript
        ? `Conversation so far:\n${transcript}\n\nLearner's latest message:\n${trimmedMessage}\n\nRespond as ${safeName} in JSON.`
        : `Learner's message:\n${trimmedMessage}\n\nRespond as ${safeName} in JSON.`;

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: inputText,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              reply: {
                type: "string",
                description:
                  "The companion's conversational English response (2-3 sentences).",
              },
              correction: {
                type: ["object", "null"],
                properties: {
                  original: { type: "string" },
                  improved: { type: "string" },
                  explanation: { type: "string" },
                },
                required: ["original", "improved", "explanation"],
              },
              tip: {
                type: ["string", "null"],
                description: "One short vocabulary, collocation, or phrasing tip.",
              },
              suggestedReplies: {
                type: "array",
                items: { type: "string" },
                description:
                  "Exactly 3 natural short English replies the learner can send next.",
              },
            },
            required: ["reply", "correction", "tip", "suggestedReplies"],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: "No response received from the tutor." });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({
        reply: typeof parsed.reply === "string" ? parsed.reply : "",
        correction:
          parsed.correction &&
          typeof parsed.correction === "object" &&
          parsed.correction.improved
            ? {
                original: String(parsed.correction.original || trimmedMessage),
                improved: String(parsed.correction.improved),
                explanation: String(parsed.correction.explanation || ""),
              }
            : null,
        tip:
          typeof parsed.tip === "string" && parsed.tip.trim()
            ? parsed.tip.trim()
            : null,
        suggestedReplies: Array.isArray(parsed.suggestedReplies)
          ? parsed.suggestedReplies
              .filter((r: unknown) => typeof r === "string" && r.trim().length > 0)
              .slice(0, 3)
          : [],
      });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/tutor/vocab", async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Your API key is not configured yet. Please check the Settings > Secrets panel to generate custom vocabulary.",
      });
      return;
    }

    try {
      const {
        topic = "Everyday Conversation",
        level = "B1",
        excludeWords = [],
      } = req.body as {
        topic?: string;
        level?: string;
        excludeWords?: string[];
      };

      const safeTopic =
        typeof topic === "string" && topic.trim()
          ? topic.trim().slice(0, 80)
          : "Everyday Conversation";
      const safeLevel = ["A2", "B1", "B2", "C1"].includes(level) ? level : "B1";
      const excluded = Array.isArray(excludeWords)
        ? excludeWords.slice(0, 40).filter((w) => typeof w === "string")
        : [];

      const prompt = [
        `Generate 5 practical, high-utility English vocabulary words or short phrases for the topic "${safeTopic}" at CEFR level ${safeLevel}.`,
        excluded.length > 0 ? `Avoid repeating these words: ${excluded.join(", ")}.` : "",
        `Keep definitions crisp and plain-English, and give a natural example sentence someone would actually say.`,
      ]
        .filter(Boolean)
        .join("\n");

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction:
          "You are a concise English lexicographer creating memorable flashcards for adult learners.",
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "array",
            items: {
              type: "object",
              properties: {
                word: { type: "string" },
                phonetic: {
                  type: "string",
                  description: "IPA pronunciation e.g. /ˈpɜː.sə.vɪər/",
                },
                partOfSpeech: {
                  type: "string",
                  description: "noun, verb, adjective, phrase, etc.",
                },
                definition: { type: "string" },
                example: { type: "string" },
                synonym: { type: "string" },
              },
              required: [
                "word",
                "phonetic",
                "partOfSpeech",
                "definition",
                "example",
                "synonym",
              ],
            },
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: "No vocabulary received from the tutor." });
        return;
      }

      const items = JSON.parse(rawJson);
      res.json({
        topic: safeTopic,
        level: safeLevel,
        cards: Array.isArray(items) ? items.slice(0, 5) : [],
      });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/tutor/check-sentence", async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Your API key is not configured yet. Please check the Settings > Secrets panel to evaluate sentences.",
      });
      return;
    }

    try {
      const {
        word = "",
        sentence = "",
        level = "B1",
      } = req.body as {
        word?: string;
        sentence?: string;
        level?: string;
      };

      const safeWord = typeof word === "string" ? word.trim().slice(0, 60) : "";
      const safeSentence =
        typeof sentence === "string" ? sentence.trim().slice(0, 400) : "";
      const safeLevel = ["A2", "B1", "B2", "C1"].includes(level) ? level : "B1";

      if (!safeWord || !safeSentence) {
        res.status(400).json({ error: "Please write a sentence using the target word." });
        return;
      }

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: `Target word/phrase: "${safeWord}"\nLearner level: CEFR ${safeLevel}\nLearner's sentence: "${safeSentence}"\n\nEvaluate how accurately and naturally the learner used the target word/phrase.`,
        system_instruction:
          "You are a supportive, sharp English writing tutor. Return concise, practical feedback in JSON.",
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              verdict: {
                type: "string",
                enum: ["natural", "polish", "retry"],
              },
              feedback: {
                type: "string",
                description:
                  "1-2 clear, encouraging sentences explaining what worked or what to adjust.",
              },
              improvedSentence: {
                type: "string",
                description:
                  "The learner's sentence polished to sound completely natural.",
              },
            },
            required: ["verdict", "feedback", "improvedSentence"],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: "No feedback received from the tutor." });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({
        verdict: ["natural", "polish", "retry"].includes(parsed.verdict)
          ? parsed.verdict
          : "polish",
        feedback: typeof parsed.feedback === "string" ? parsed.feedback : "",
        improvedSentence:
          typeof parsed.improvedSentence === "string"
            ? parsed.improvedSentence
            : safeSentence,
      });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/tutor/tts", async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      res.status(503).json({
        error:
          "Your API key is not configured yet. Please check the Settings > Secrets panel to enable 奶蛙老师's voice.",
      });
      return;
    }

    try {
      const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const slow = Boolean(req.body?.slow);
      if (!rawText) {
        res.status(400).json({ error: "Please provide text to speak." });
        return;
      }

      const text = rawText.slice(0, 1200);
      const chineseMatches = text.match(/[\u4e00-\u9fff]/g) || [];
      const latinMatches = text.match(/[A-Za-z]/g) || [];
      const primaryLanguage =
        chineseMatches.length > latinMatches.length ? "zh-CN" : "en-US";

      const style = slow
        ? `${CUTE_TUTOR_VOICE_BASE_STYLE} Speak slowly and extra clearly so every syllable is easy for a learner to hear and repeat, while staying cheerful and adorable.`
        : `${CUTE_TUTOR_VOICE_BASE_STYLE} Speak at a natural, upbeat, friendly pace.`;

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-tts",
        input: [
          {
            type: "text",
            text,
            annotations: [
              {
                type: "speech_metadata",
                style,
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: primaryLanguage,
              voice: "Puck",
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "No audio returned from the voice engine." });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
      });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname);
    app.use(express.static(distDir));
    app.get("*", (req: Request, res: Response) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found" });
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);

    app.get("*", async (req: Request, res: Response, next) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found" });
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, "index.html");
        const template = fs.readFileSync(indexPath, "utf-8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`${APP_BRAND_NAME} server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(`Failed to start ${APP_BRAND_NAME} server:`, err);
  process.exit(1);
});
