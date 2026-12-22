export type AppTab = 'home' | 'interview' | 'practice' | 'progress' | 'profile';

export type SessionMode = 'interview' | 'english' | 'challenge' | 'free';

export const INTERVIEW_CATEGORIES = [
  'HR Interview',
  'Behavioural Interview',
  'Business Analyst',
  'Product Management',
  'Marketing',
  'Consulting',
  'Strategy',
  'Case-Based',
  'Situational',
  'Technical & Domain',
  'Mixed Interview',
] as const;

export type InterviewCategory = (typeof INTERVIEW_CATEGORIES)[number];

export type InterviewDifficulty = 'medium' | 'difficult';

export interface UserProfile {
  uid: string;
  displayName?: string;
  email?: string;
  careerInterests?: string;
  targetRoles?: string;
  learningGoals?: string;
  preferredVoice?: string;
  preferredLanguage?: string;
  dailyGoalMinutes: number;
  currentStreak: number;
  bestStreak: number;
  totalSpeakingMinutes: number;
  lastActiveDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResumeAnalysis {
  candidateName?: string;
  summary: string;
  education: string[];
  experience: Array<{ role: string; company: string; highlights: string[] }>;
  achievements: string[];
  skills: string[];
  leadership: string[];
  projects: string[];
  interviewProbingTopics: string[];
}

export interface JobDescriptionAnalysis {
  roleTitle: string;
  companyName?: string;
  summary: string;
  responsibilities: string[];
  requiredQualifications: string[];
  technicalRequirements: string[];
  behaviouralRequirements: string[];
  keyCompetencies: string[];
}

export interface ResumeJDComparison {
  fitScore: number;
  summary: string;
  strengths: string[];
  skillGaps: string[];
  missingExperience: string[];
  potentialWeaknesses: string[];
  areasToQuestion: string[];
}

export interface UserDocumentRecord {
  id: string;
  ownerId: string;
  docType: 'resume' | 'jd' | 'comparison';
  title: string;
  fileName?: string;
  companyInfo?: string;
  rawTextPreview?: string;
  analysis: ResumeAnalysis | JobDescriptionAnalysis | ResumeJDComparison | Record<string, unknown>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TranscriptItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
}

export interface ToolExecutionLog {
  id: string;
  name: string;
  summary: string;
  status: 'running' | 'completed' | 'needs_confirmation' | 'error';
  result?: Record<string, unknown>;
  timestamp: string;
}

export interface EnglishEvaluation {
  overallScore: number;
  grammar: number;
  vocabulary: number;
  sentenceFormation: number;
  fluency: number;
  clarity: number;
  repetitionControl: number;
  fillerWordControl: number;
  fillerWordsDetected: Array<{ word: string; count: number }>;
  speakingPaceWpm?: number | null;
  paceNote: string;
  pronunciationNote: string;
  explanations: Record<string, string>;
}

export interface InterviewEvaluation {
  overallScore: number;
  relevance: number;
  answerStructure: number;
  logicalThinking: number;
  businessUnderstanding: number;
  roleKnowledge: number;
  problemSolving: number;
  useOfExamples: number;
  measurableAchievements: number;
  conciseness: number;
  handlingFollowUps: number;
  explanations: Record<string, string>;
}

export interface SentenceCorrection {
  original: string;
  improved: string;
  reason: string;
}

export interface VocabularyUpgrade {
  basic: string;
  better: string;
  contextExample: string;
}

export interface EvaluationReport {
  summary: string;
  english: EnglishEvaluation;
  interview?: InterviewEvaluation | null;
  topStrengths: string[];
  topWeaknesses: string[];
  repeatedMistakes: string[];
  sentenceCorrections: SentenceCorrection[];
  vocabularyAlternatives: VocabularyUpgrade[];
  recommendedFrameworks: Array<{ name: string; whenToUse: string; howToApply: string }>;
  tomorrowFocus: string[];
  transcriptHighlights: string[];
  limitationsNote: string;
}

export interface PracticeSessionRecord {
  id: string;
  ownerId: string;
  mode: SessionMode;
  category?: string;
  title: string;
  durationSeconds: number;
  wordCount?: number;
  englishScore: number;
  interviewScore?: number;
  grammarScore?: number;
  vocabularyScore?: number;
  fluencyScore?: number;
  clarityScore?: number;
  fillerCount?: number;
  transcript?: TranscriptItem[];
  toolsExecuted?: ToolExecutionLog[];
  evaluation?: EvaluationReport;
  dateKey: string;
  createdAt?: unknown;
}

export interface DailyActivityRecord {
  ownerId: string;
  dateKey: string;
  minutesCompleted: number;
  sessionCount: number;
  goalReached: boolean;
  updatedAt?: unknown;
}

export interface MistakeRecord {
  id: string;
  ownerId: string;
  category: string;
  pattern: string;
  correction?: string;
  count: number;
  lastSeenDate?: string;
  updatedAt?: unknown;
}

export interface InterviewPlan {
  title: string;
  category: string;
  difficulty: string;
  focusAreas: string[];
  questions: Array<{
    number: number;
    question: string;
    intent: string;
    followUpProbe: string;
  }>;
  coachingReminder: string;
}

export interface DailyPracticePlan {
  title: string;
  totalMinutes: number;
  focusSummary: string;
  blocks: Array<{
    minutes: number;
    mode: SessionMode;
    activity: string;
    goal: string;
  }>;
}

export interface WeeklyReport {
  title: string;
  periodLabel: string;
  executiveSummary: string;
  englishTrend: string;
  interviewTrend: string;
  wins: string[];
  persistentGaps: string[];
  nextWeekPlan: string[];
}

export interface SavedPlanRecord {
  id: string;
  ownerId: string;
  planType: 'interview_plan' | 'daily_plan' | 'weekly_report';
  title: string;
  content: InterviewPlan | DailyPracticePlan | WeeklyReport | Record<string, unknown>;
  createdAt?: unknown;
}

export interface VoiceOption {
  id: string;
  displayName: string;
  description?: string;
  gender?: string;
  languageCode?: string;
  accent?: string;
}

export interface CommunicationChallenge {
  id: string;
  title: string;
  type: string;
  durationSec: number;
  prompt: string;
  criteria: string[];
}
