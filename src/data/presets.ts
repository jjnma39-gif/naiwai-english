import {
  CefrLevel,
  CompanionProfile,
  Scenario,
  TeachingStyle,
  VocabCard,
} from "../types";

export const BACKDROP_OPTIONS = [
  { id: "transparent", label: "None", value: "transparent" },
  { id: "mist", label: "Mist", value: "#EEF2F6" },
  { id: "alabaster", label: "Alabaster", value: "#F3F4F6" },
  { id: "indigo", label: "Soft Indigo", value: "#E8ECF8" },
  { id: "sage", label: "Quiet Sage", value: "#EAF1ED" },
  { id: "stone", label: "Warm Stone", value: "#F0EEE9" },
];

export const TEACHING_STYLES: Array<{
  id: TeachingStyle;
  label: string;
  description: string;
}> = [
  {
    id: "warm",
    label: "Warm & encouraging",
    description: "Patient guidance with gentle corrections and supportive prompts.",
  },
  {
    id: "direct",
    label: "Concise & direct",
    description: "Short replies focused on crisp, natural phrasing right away.",
  },
  {
    id: "playful",
    label: "Curious & light",
    description: "Conversational everyday tone with idioms and casual dialogue.",
  },
  {
    id: "academic",
    label: "Refined & precise",
    description: "Structured feedback introducing nuanced vocabulary and register.",
  },
];

export const CEFR_LEVELS: Array<{
  id: CefrLevel;
  label: string;
  description: string;
}> = [
  { id: "A2", label: "A2", description: "Elementary" },
  { id: "B1", label: "B1", description: "Intermediate" },
  { id: "B2", label: "B2", description: "Upper Int." },
  { id: "C1", label: "C1", description: "Advanced" },
];

/**
 * Path or URL to the exact uploaded official mascot image for 奶蛙老师.
 * Left empty until the original uploaded file is attached so no substitute or generated character is ever shown.
 */
export const OFFICIAL_AVATAR_URL = "";

export const OFFICIAL_COMPANION: CompanionProfile = {
  id: "official-naiwa-teacher",
  name: "奶蛙老师",
  subtitle: "Official AI English tutor",
  imageUrl: OFFICIAL_AVATAR_URL,
  style: "warm",
  greeting:
    "Welcome back! I'm 奶蛙老师. We can keep things relaxed today—tell me a little about your morning, or pick a real-life scenario to practice together.",
  voiceName: "",
  framing: {
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    shape: "original",
    backdropColor: "transparent",
  },
};

export const DEFAULT_SCENARIOS: Scenario[] = [
  {
    id: "cafe-order",
    title: "Morning at a Neighborhood Café",
    category: "Daily Life",
    level: "A2",
    duration: "5 min",
    summary: "Order a customized drink, ask about pastries, and make natural small talk with the barista.",
    goal: "Practice polite requests, food vocabulary, and natural follow-up phrases.",
    starterPrompt:
      "Good morning! Welcome in. We just pulled a fresh batch of cardamom buns out of the oven—what can I get started for you today?",
    suggestedReplies: [
      "Could I get a flat white with oat milk, please?",
      "What kind of pastries do you recommend today?",
      "I'm in a bit of a hurry—just a black coffee to go.",
    ],
    imageUrl: "/src/assets/images/lesson_cafe_scene_1798289684893.jpg",
  },
  {
    id: "transit-station",
    title: "Navigating a Railway Concourse",
    category: "Travel",
    level: "B1",
    duration: "7 min",
    summary: "Confirm a delayed platform change, ask about transfer timing, and reserve a window seat.",
    goal: "Ask clear clarifying questions and understand travel timing smoothly.",
    starterPrompt:
      "Hi there, I noticed you looking at the departure board. If you're heading toward Oxford or Bristol, the track just changed—where are you trying to get to?",
    suggestedReplies: [
      "My ticket says Platform 4, has the 10:15 train moved?",
      "Will I still have enough time to catch my connection?",
      "Is there a quieter carriage where I can work?",
    ],
    imageUrl: "/src/assets/images/lesson_transit_scene_1798289685064.jpg",
  },
  {
    id: "workplace-update",
    title: "Weekly Studio Check-in",
    category: "Workplace",
    level: "B2",
    duration: "8 min",
    summary: "Share project progress clearly, flag a scheduling constraint, and propose a practical next step.",
    goal: "Use diplomatic phrasing, active verbs, and concise status updates.",
    starterPrompt:
      "Thanks for hopping on early. Before we bring the rest of the team in, how is the client presentation coming along on your end?",
    suggestedReplies: [
      "We're mostly on track, though I'd like one more day to review the copy.",
      "Could we push the design handoff back by two hours?",
      "I finished the draft yesterday and would love your quick feedback.",
    ],
    imageUrl: "/src/assets/images/lesson_work_scene_1798289686359.jpg",
  },
  {
    id: "tech-interview",
    title: "Talking Through a Proud Project",
    category: "Workplace",
    level: "C1",
    duration: "10 min",
    summary: "Explain a past challenge concisely, describe your trade-offs, and reflect on what you learned.",
    goal: "Structure a clear story using cause, action, and measurable outcome.",
    starterPrompt:
      "I'd love to hear about a recent project that pushed you out of your comfort zone. What were you trying to build, and what made it tricky?",
    suggestedReplies: [
      "We had a tight deadline and had to rethink how two teams collaborated.",
      "At first I underestimated the scope, so I broke it into smaller milestones.",
      "Looking back, the biggest lesson was communicating trade-offs earlier.",
    ],
  },
  {
    id: "gallery-smalltalk",
    title: "Small Talk at an Art Opening",
    category: "Social",
    level: "B1",
    duration: "6 min",
    summary: "Share first impressions of an exhibit, ask thoughtful questions, and keep conversation effortless.",
    goal: "Express opinions gracefully and transition smoothly between everyday topics.",
    starterPrompt:
      "That blue painting in the corner has been catching everyone's eye all evening. What did you think of the show so far?",
    suggestedReplies: [
      "I really like the lighting, though I'm still deciding on the newer pieces.",
      "I've never been to this gallery before—do you come here often?",
      "The brushwork reminds me of a coastal town I visited last summer.",
    ],
  },
  {
    id: "everyday-free",
    title: "Open Everyday Conversation",
    category: "Daily Life",
    level: "B1",
    duration: "Open",
    summary: "Chat freely about your day, hobbies, books, or plans while receiving gentle natural phrasing tips.",
    goal: "Build fluency and confidence speaking about your real interests.",
    starterPrompt:
      "Let's catch up without any script today. What is something small that made your week a little better?",
    suggestedReplies: [
      "I finally tried cooking a new recipe and it turned out well.",
      "I took a long walk after work instead of looking at my phone.",
      "I started reading a book that I can't put down.",
    ],
  },
];

export const STARTER_VOCABULARY: VocabCard[] = [
  {
    id: "vocab-1",
    word: "straightforward",
    phonetic: "/ˌstreɪtˈfɔː.wəd/",
    partOfSpeech: "adjective",
    definition: "Easy to understand or simple to do without unnecessary complications.",
    example: "The check-in instructions were surprisingly straightforward once we arrived.",
    synonym: "clear, simple",
    topic: "Workplace",
    level: "B1",
    mastered: false,
  },
  {
    id: "vocab-2",
    word: "catch up",
    phonetic: "/kætʃ ʌp/",
    partOfSpeech: "phrasal verb",
    definition: "To talk with someone you haven't seen recently and share news.",
    example: "Let's grab coffee on Friday and catch up properly.",
    synonym: "reconnect",
    topic: "Daily Life",
    level: "A2",
    mastered: true,
  },
  {
    id: "vocab-3",
    word: "itinerary",
    phonetic: "/aɪˈtɪn.ə.rər.i/",
    partOfSpeech: "noun",
    definition: "A planned route or schedule of places to visit during a trip.",
    example: "I left Tuesday afternoon open in our itinerary so we can wander freely.",
    synonym: "schedule, plan",
    topic: "Travel",
    level: "B2",
    mastered: false,
  },
  {
    id: "vocab-4",
    word: "nuance",
    phonetic: "/ˈnjuː.ɑːns/",
    partOfSpeech: "noun",
    definition: "A subtle difference in meaning, tone, expression, or feeling.",
    example: "Listening to podcasts helps you pick up the nuance of polite disagreement.",
    synonym: "subtlety",
    topic: "Conversation",
    level: "C1",
    mastered: false,
  },
  {
    id: "vocab-5",
    word: "push back",
    phonetic: "/pʊʃ bæk/",
    partOfSpeech: "phrasal verb",
    definition: "To delay an event or meeting to a later time, or gently object to an idea.",
    example: "Could we push back our call until four so I have time to prepare notes?",
    synonym: "postpone, defer",
    topic: "Workplace",
    level: "B2",
    mastered: false,
  },
  {
    id: "vocab-6",
    word: "wrap up",
    phonetic: "/ræp ʌp/",
    partOfSpeech: "phrasal verb",
    definition: "To bring something, such as a meeting or task, to a smooth conclusion.",
    example: "We have five minutes left, so let's wrap up with next week's priorities.",
    synonym: "finish, conclude",
    topic: "Workplace",
    level: "B1",
    mastered: true,
  },
  {
    id: "vocab-7",
    word: "cozy",
    phonetic: "/ˈkəʊ.zi/",
    partOfSpeech: "adjective",
    definition: "Warm, comfortable, and inviting—often used for small cafés or rooms.",
    example: "We found a cozy corner table by the window while it rained outside.",
    synonym: "snug, welcoming",
    topic: "Daily Life",
    level: "A2",
    mastered: false,
  },
  {
    id: "vocab-8",
    word: "layover",
    phonetic: "/ˈleɪ.əʊ.vər/",
    partOfSpeech: "noun",
    definition: "A short wait between two flights or train connections during a journey.",
    example: "We only have a ninety-minute layover in Amsterdam before boarding.",
    synonym: "stopover",
    topic: "Travel",
    level: "B1",
    mastered: false,
  },
];
