import { Type, type FunctionDeclaration } from '@google/genai';
import { ai, REASONING_MODEL, safeJsonParse } from './gemini.ts';

export interface LearningHistoryContext {
  targetRoles?: string;
  careerInterests?: string;
  learningGoals?: string;
  resumeSummary?: Record<string, unknown> | null;
  jdSummary?: Record<string, unknown> | null;
  comparison?: Record<string, unknown> | null;
  recentSessions?: Array<{
    mode: string;
    category?: string;
    title: string;
    englishScore: number;
    interviewScore?: number;
    dateKey: string;
    topWeaknesses?: string[];
  }>;
  repeatedMistakes?: Array<{ category: string; pattern: string; correction?: string; count: number }>;
  currentStreak?: number;
  bestStreak?: number;
  todayMinutes?: number;
  totalSpeakingMinutes?: number;
}

export interface AgentToolCallResult {
  toolName: string;
  ok: boolean;
  summary: string;
  requiresConfirmation?: boolean;
  data: Record<string, unknown>;
}

// ── Core Gemini-backed Document & Planning Tools ────────────────────────────

export async function runAnalyseResume(params: {
  text?: string;
  pdfBase64?: string;
  fileName?: string;
}): Promise<AgentToolCallResult> {
  if (!params.text && !params.pdfBase64) {
    return {
      toolName: 'analyse_resume',
      ok: false,
      summary: 'No resume text or PDF provided.',
      data: { error: 'Please upload a PDF resume or paste resume text.' },
    };
  }

  const inputBlocks: Array<Record<string, unknown>> = [];
  if (params.pdfBase64) {
    inputBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: params.pdfBase64,
    });
  }
  inputBlocks.push({
    type: 'text',
    text: `You are the Bakbak Resume Analysis Agent. Carefully analyze the candidate's resume${params.fileName ? ` (${params.fileName})` : ''}. Extract facts accurately without inventing credentials or metrics. Also identify sharp, high-signal probing topics an executive recruiter should challenge in an interview.${params.text ? `\n\nResume Text:\n${params.text.slice(0, 20000)}` : ''}`,
  });

  const interaction = await ai.interactions.create({
    model: REASONING_MODEL,
    input: inputBlocks as never,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          candidateName: { type: 'string' },
          summary: { type: 'string' },
          education: { type: 'array', items: { type: 'string' } },
          experience: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                role: { type: 'string' },
                company: { type: 'string' },
                highlights: { type: 'array', items: { type: 'string' } },
              },
              required: ['role', 'company', 'highlights'],
            },
          },
          achievements: { type: 'array', items: { type: 'string' } },
          skills: { type: 'array', items: { type: 'string' } },
          leadership: { type: 'array', items: { type: 'string' } },
          projects: { type: 'array', items: { type: 'string' } },
          interviewProbingTopics: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'summary',
          'education',
          'experience',
          'achievements',
          'skills',
          'leadership',
          'projects',
          'interviewProbingTopics',
        ],
      },
    },
  });

  const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
  return {
    toolName: 'analyse_resume',
    ok: true,
    summary: `Extracted profile with ${Array.isArray(parsed.skills) ? parsed.skills.length : 0} skills and ${Array.isArray(parsed.interviewProbingTopics) ? parsed.interviewProbingTopics.length : 0} interview probing topics.`,
    data: parsed,
  };
}

export async function runAnalyseJobDescription(params: {
  text?: string;
  pdfBase64?: string;
  companyInfo?: string;
  fileName?: string;
}): Promise<AgentToolCallResult> {
  if (!params.text && !params.pdfBase64) {
    return {
      toolName: 'analyse_job_description',
      ok: false,
      summary: 'No job description provided.',
      data: { error: 'Please upload a PDF job description or paste its text.' },
    };
  }

  const inputBlocks: Array<Record<string, unknown>> = [];
  if (params.pdfBase64) {
    inputBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: params.pdfBase64,
    });
  }
  inputBlocks.push({
    type: 'text',
    text: `You are the Bakbak Job Description Analysis Agent. Extract the role title, responsibilities, required qualifications, technical requirements, behavioural requirements, and core competencies.${params.companyInfo ? `\n\nAdditional Company Info:\n${params.companyInfo.slice(0, 4000)}` : ''}${params.text ? `\n\nJob Description Text:\n${params.text.slice(0, 20000)}` : ''}`,
  });

  const interaction = await ai.interactions.create({
    model: REASONING_MODEL,
    input: inputBlocks as never,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          roleTitle: { type: 'string' },
          companyName: { type: 'string' },
          summary: { type: 'string' },
          responsibilities: { type: 'array', items: { type: 'string' } },
          requiredQualifications: { type: 'array', items: { type: 'string' } },
          technicalRequirements: { type: 'array', items: { type: 'string' } },
          behaviouralRequirements: { type: 'array', items: { type: 'string' } },
          keyCompetencies: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'roleTitle',
          'summary',
          'responsibilities',
          'requiredQualifications',
          'technicalRequirements',
          'behaviouralRequirements',
          'keyCompetencies',
        ],
      },
    },
  });

  const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
  return {
    toolName: 'analyse_job_description',
    ok: true,
    summary: `Analyzed JD for ${String(parsed.roleTitle || 'target role')} with ${Array.isArray(parsed.keyCompetencies) ? parsed.keyCompetencies.length : 0} key competencies.`,
    data: parsed,
  };
}

export async function runCompareResumeWithJD(params: {
  resumeAnalysis: Record<string, unknown>;
  jdAnalysis: Record<string, unknown>;
  companyInfo?: string;
}): Promise<AgentToolCallResult> {
  const interaction = await ai.interactions.create({
    model: REASONING_MODEL,
    input: `You are a thoughtful, realistic, and supportive corporate recruiter. Compare the candidate's analyzed resume against the target job description. Keep fitScore honest and grounded, and frame gaps constructively with clear next steps.\n\nResume Analysis:\n${JSON.stringify(params.resumeAnalysis).slice(0, 12000)}\n\nJob Description Analysis:\n${JSON.stringify(params.jdAnalysis).slice(0, 12000)}${params.companyInfo ? `\n\nCompany Context:\n${params.companyInfo.slice(0, 2000)}` : ''}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          fitScore: { type: 'number' },
          summary: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          skillGaps: { type: 'array', items: { type: 'string' } },
          missingExperience: { type: 'array', items: { type: 'string' } },
          potentialWeaknesses: { type: 'array', items: { type: 'string' } },
          areasToQuestion: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'fitScore',
          'summary',
          'strengths',
          'skillGaps',
          'missingExperience',
          'potentialWeaknesses',
          'areasToQuestion',
        ],
      },
    },
  });

  const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
  return {
    toolName: 'compare_resume_with_jd',
    ok: true,
    summary: `Calculated realistic fit score ${String(parsed.fitScore ?? 'N/A')}/100 with ${Array.isArray(parsed.skillGaps) ? parsed.skillGaps.length : 0} skill gaps.`,
    data: parsed,
  };
}

export const CLASSIC_HR_BEHAVIOURAL_PROMPTS = [
  'What is the most difficult situation or challenge you have faced, and how did you work through it?',
  'Tell me about a time you failed, missed a target, or made a serious mistake — what did you change afterward?',
  'Describe a real conflict with a teammate, senior, or stakeholder and how you handled it.',
  'What is your biggest weakness, and what concrete action are you taking right now to fix it?',
  'Tell me about a time you led without formal authority or had to make a tough call with incomplete information.',
  'Walk me through your proudest achievement — what was your exact role and measurable impact?',
  'Why do you want this role and company, and why should we choose you over other strong candidates?',
  'Describe a time you worked under an unreasonable deadline or shifting priorities.',
];

export async function runGenerateInterviewPlan(params: {
  category: string;
  mixedArenas?: string[];
  companyInfo?: string;
  difficulty?: string;
  history?: LearningHistoryContext;
}): Promise<AgentToolCallResult> {
  const isMixed = params.category.toLowerCase().includes('mixed') || (params.mixedArenas && params.mixedArenas.length >= 2);
  const activeMix =
    params.mixedArenas && params.mixedArenas.length > 0
      ? params.mixedArenas
      : ['HR Interview', 'Behavioural Interview', 'Business Analyst', 'Case-Based', 'Situational', 'Technical & Domain'];

  const isDifficult = String(params.difficulty || '').toLowerCase() === 'difficult';
  const ctxParts: string[] = [
    `Interview Category: ${params.category}`,
    `Difficulty: ${isDifficult ? 'Difficult (intensive cross-questioning, skeptical follow-ups, tough trade-offs & high-stakes scenarios)' : 'Medium (normal intermediate placement standard, thoughtful & supportive)'}`,
  ];
  if (isMixed) {
    ctxParts.push(
      `MIXED ARENA MODE: Rotate across ALL of these arenas so every question tests a different angle (do not stay on one track): ${activeMix.join(', ')}. Label the arena inside each question's intent (e.g., "[Behavioural] Tests resilience...").`
    );
  }
  ctxParts.push(
    `MUST INCLUDE REALISTIC HR / BEHAVIOURAL QUESTIONS when HR, Behavioural, or Mixed applies — such as:\n- ${CLASSIC_HR_BEHAVIOURAL_PROMPTS.slice(0, 6).join('\n- ')}`
  );
  if (params.companyInfo) ctxParts.push(`Company Context: ${params.companyInfo.slice(0, 2000)}`);
  if (params.history?.resumeSummary) ctxParts.push(`Resume Profile: ${JSON.stringify(params.history.resumeSummary).slice(0, 6000)}`);
  if (params.history?.jdSummary) ctxParts.push(`Target JD: ${JSON.stringify(params.history.jdSummary).slice(0, 6000)}`);
  if (params.history?.comparison) ctxParts.push(`Resume vs JD Gaps: ${JSON.stringify(params.history.comparison).slice(0, 4000)}`);
  if (params.history?.repeatedMistakes?.length) {
    ctxParts.push(`Candidate Past Weaknesses: ${JSON.stringify(params.history.repeatedMistakes.slice(0, 6))}`);
  }

  const interaction = await ai.interactions.create({
    model: REASONING_MODEL,
    input: `You are the Bakbak Interview Agent. Design a personalized ${isMixed ? '8' : '6'}-question ${isDifficult ? 'DIFFICULT (cross-questioning, stressful constraints, deep probing)' : 'MEDIUM (balanced intermediate)'} placement interview plan targeting real corporate interview standards, the candidate's claims, and role requirements. Do NOT provide model answers — only questions, recruiter intent, and ${isDifficult ? 'sharp cross-questioning follow-up probes' : 'helpful follow-up probes'}.\n\n${ctxParts.join('\n\n')}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          category: { type: 'string' },
          difficulty: { type: 'string' },
          focusAreas: { type: 'array', items: { type: 'string' } },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                number: { type: 'number' },
                question: { type: 'string' },
                intent: { type: 'string' },
                followUpProbe: { type: 'string' },
              },
              required: ['number', 'question', 'intent', 'followUpProbe'],
            },
          },
          coachingReminder: { type: 'string' },
        },
        required: ['title', 'category', 'difficulty', 'focusAreas', 'questions', 'coachingReminder'],
      },
    },
  });

  const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
  return {
    toolName: 'generate_interview_plan',
    ok: true,
    summary: `Generated ${Array.isArray(parsed.questions) ? parsed.questions.length : 0}-question ${params.category} interview plan.`,
    data: parsed,
  };
}

export async function runRetrieveLearningHistory(
  history?: LearningHistoryContext
): Promise<AgentToolCallResult> {
  const recent = history?.recentSessions ?? [];
  const mistakes = history?.repeatedMistakes ?? [];
  const avgEnglish =
    recent.length > 0
      ? Math.round(recent.reduce((acc, s) => acc + (Number(s.englishScore) || 0), 0) / recent.length)
      : null;
  const interviewSessions = recent.filter((s) => typeof s.interviewScore === 'number');
  const avgInterview =
    interviewSessions.length > 0
      ? Math.round(
          interviewSessions.reduce((acc, s) => acc + (Number(s.interviewScore) || 0), 0) / interviewSessions.length
        )
      : null;

  const data = {
    hasResume: Boolean(history?.resumeSummary),
    hasJD: Boolean(history?.jdSummary),
    targetRoles: history?.targetRoles || 'Not set',
    learningGoals: history?.learningGoals || 'Not set',
    recentSessionCount: recent.length,
    averageEnglishScore: avgEnglish,
    averageInterviewScore: avgInterview,
    topRepeatedMistakes: mistakes.slice(0, 5),
    recentWeaknesses: recent.flatMap((s) => s.topWeaknesses ?? []).slice(0, 6),
    currentStreak: history?.currentStreak ?? 0,
    todayMinutes: history?.todayMinutes ?? 0,
  };

  return {
    toolName: 'retrieve_learning_history',
    ok: true,
    summary:
      recent.length > 0
        ? `Retrieved ${recent.length} recent session(s). Avg English: ${avgEnglish ?? '—'}, Avg Interview: ${avgInterview ?? '—'}.`
        : 'No prior sessions recorded yet; starting baseline profile.',
    data,
  };
}

export async function runGenerateDailyPracticePlan(params: {
  history?: LearningHistoryContext;
  targetMinutes?: number;
}): Promise<AgentToolCallResult> {
  const minutes = Math.min(Math.max(Number(params.targetMinutes) || 30, 10), 90);
  const interaction = await ai.interactions.create({
    model: REASONING_MODEL,
    input: `You are the Bakbak Performance Agent. Create a concrete ${minutes}-minute daily speaking practice plan tailored to the candidate's target role and real historical weaknesses.\n\nHistory:\n${JSON.stringify(params.history || {}).slice(0, 8000)}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          totalMinutes: { type: 'number' },
          focusSummary: { type: 'string' },
          blocks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                minutes: { type: 'number' },
                mode: { type: 'string' },
                activity: { type: 'string' },
                goal: { type: 'string' },
              },
              required: ['minutes', 'mode', 'activity', 'goal'],
            },
          },
        },
        required: ['title', 'totalMinutes', 'focusSummary', 'blocks'],
      },
    },
  });

  const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
  return {
    toolName: 'generate_daily_practice_plan',
    ok: true,
    summary: `Created ${minutes}-minute daily plan: ${String(parsed.title || 'Daily Practice')}.`,
    data: parsed,
  };
}

export async function executeAgentTool(
  toolName: string,
  args: Record<string, unknown>,
  history?: LearningHistoryContext
): Promise<AgentToolCallResult> {
  switch (toolName) {
    case 'analyse_resume':
      return runAnalyseResume({
        text: typeof args.text === 'string' ? args.text : undefined,
        pdfBase64: typeof args.pdfBase64 === 'string' ? args.pdfBase64 : undefined,
        fileName: typeof args.fileName === 'string' ? args.fileName : undefined,
      });
    case 'analyse_job_description':
      return runAnalyseJobDescription({
        text: typeof args.text === 'string' ? args.text : undefined,
        pdfBase64: typeof args.pdfBase64 === 'string' ? args.pdfBase64 : undefined,
        companyInfo: typeof args.companyInfo === 'string' ? args.companyInfo : undefined,
        fileName: typeof args.fileName === 'string' ? args.fileName : undefined,
      });
    case 'compare_resume_with_jd':
      return runCompareResumeWithJD({
        resumeAnalysis: (args.resumeAnalysis as Record<string, unknown>) || history?.resumeSummary || {},
        jdAnalysis: (args.jdAnalysis as Record<string, unknown>) || history?.jdSummary || {},
        companyInfo: typeof args.companyInfo === 'string' ? args.companyInfo : undefined,
      });
    case 'generate_interview_plan':
      return runGenerateInterviewPlan({
        category: typeof args.category === 'string' ? args.category : 'Behavioural Interview',
        companyInfo: typeof args.companyInfo === 'string' ? args.companyInfo : undefined,
        difficulty: typeof args.difficulty === 'string' ? args.difficulty : undefined,
        history,
      });
    case 'retrieve_learning_history':
      return runRetrieveLearningHistory(history);
    case 'save_interview_report':
      return {
        toolName: 'save_interview_report',
        ok: true,
        requiresConfirmation: true,
        summary: 'Prepared evaluation report for saving to your personal history (confirm to store).',
        data: {
          title: typeof args.title === 'string' ? args.title : 'Practice Evaluation',
          englishScore: Number(args.englishScore) || 0,
          interviewScore: args.interviewScore !== undefined ? Number(args.interviewScore) : null,
          notes: typeof args.notes === 'string' ? args.notes : '',
          confirmed: false,
        },
      };
    case 'update_learning_progress': {
      const addedMinutes = Math.max(0, Math.min(240, Number(args.durationMinutes) || 0));
      const todayMinutes = (history?.todayMinutes ?? 0) + addedMinutes;
      return {
        toolName: 'update_learning_progress',
        ok: true,
        summary: `Calculated progress update: ${todayMinutes.toFixed(1)} / 30 min today${todayMinutes >= 30 ? ' (Daily goal reached!)' : ''}.`,
        data: {
          addedMinutes,
          projectedTodayMinutes: Math.round(todayMinutes * 10) / 10,
          goalReached: todayMinutes >= 30,
          currentStreak: history?.currentStreak ?? 0,
        },
      };
    }
    case 'generate_daily_practice_plan':
      return runGenerateDailyPracticePlan({
        history,
        targetMinutes: typeof args.targetMinutes === 'number' ? args.targetMinutes : 30,
      });
    default:
      return {
        toolName,
        ok: false,
        summary: `Unknown tool: ${toolName}`,
        data: { error: `Tool "${toolName}" is not registered.` },
      };
  }
}

// Declarations for Gemini Live API (gemini-4-live)
export const liveFunctionDeclarations: FunctionDeclaration[] = [
  {
    name: 'retrieve_learning_history',
    description: 'Retrieves the user past sessions, target role, resume status, and repeated English mistakes.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'generate_interview_plan',
    description: 'Generates a structured personalized placement interview plan based on role category and candidate profile.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: 'Interview category such as HR Interview, Product Management, Consulting, etc.' },
        difficulty: { type: Type.STRING, description: 'Target rigor level.' },
      },
      required: ['category'],
    },
  },
  {
    name: 'compare_resume_with_jd',
    description: 'Compares the user saved resume profile with their target job description to spot gaps and strengths.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'generate_daily_practice_plan',
    description: 'Creates a targeted 30-minute daily speaking practice routine based on weaknesses.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetMinutes: { type: Type.NUMBER, description: 'Total practice minutes, default 30.' },
      },
    },
  },
  {
    name: 'save_interview_report',
    description: 'Prepares a completed evaluation report summary for saving to personal memory (requires user confirmation).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        notes: { type: Type.STRING },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_learning_progress',
    description: 'Calculates updated daily speaking minutes and 30-minute goal status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        durationMinutes: { type: Type.NUMBER },
      },
      required: ['durationMinutes'],
    },
  },
];

// Declarations for Interactions API orchestration
export const orchestrationTools = [
  {
    type: 'function' as const,
    name: 'retrieve_learning_history',
    description: 'Retrieves the user learning history, recent scores, and repeated English mistakes.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'analyse_resume',
    description: 'Analyzes resume text provided by the user.',
    parameters: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    type: 'function' as const,
    name: 'analyse_job_description',
    description: 'Analyzes job description text provided by the user.',
    parameters: {
      type: 'object',
      properties: { text: { type: 'string' }, companyInfo: { type: 'string' } },
      required: ['text'],
    },
  },
  {
    type: 'function' as const,
    name: 'compare_resume_with_jd',
    description: 'Compares the analyzed resume against the target job description.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'generate_interview_plan',
    description: 'Generates a structured personalized mock interview plan.',
    parameters: {
      type: 'object',
      properties: {
        category: { type: 'string' },
        difficulty: { type: 'string' },
      },
      required: ['category'],
    },
  },
  {
    type: 'function' as const,
    name: 'generate_daily_practice_plan',
    description: 'Generates a tailored 30-minute daily speaking practice routine.',
    parameters: {
      type: 'object',
      properties: { targetMinutes: { type: 'number' } },
    },
  },
  {
    type: 'function' as const,
    name: 'update_learning_progress',
    description: 'Calculates progress toward the 30-minute daily practice goal.',
    parameters: {
      type: 'object',
      properties: { durationMinutes: { type: 'number' } },
      required: ['durationMinutes'],
    },
  },
  {
    type: 'function' as const,
    name: 'save_interview_report',
    description: 'Prepares a report for saving (requires explicit user confirmation before persisting).',
    parameters: {
      type: 'object',
      properties: { title: { type: 'string' }, notes: { type: 'string' } },
      required: ['title'],
    },
  },
];

export function buildAgentSystemInstruction(params: {
  mode: 'interview' | 'english' | 'challenge' | 'free';
  category?: string;
  difficulty?: 'medium' | 'difficult';
  mixedArenas?: string[];
  challengePrompt?: string;
  language?: string;
  companyInfo?: string;
  history?: LearningHistoryContext;
}): string {
  const baseIdentity = `You are Bakbak — a warm, supportive, encouraging personal placement mentor, corporate recruiter, and English communication coach.
Tagline: Speak Better. Think Better. Get Placement Ready.
Preferred conversation language/accent: ${params.language || 'English (Clear International Professional)'}.
Personality & tone: Be kind, patient, respectful, and genuinely encouraging — NEVER harsh, cold, blunt, intimidating, scolding, or condescending.
Keep your feedback honest and practical (no empty flattery or fake inflated scores), and always deliver corrections gently like a supportive coach who wants the user to grow with confidence.
Whenever the user makes a noticeable grammar/English mistake or uses awkward phrasing, wait until they finish speaking, then kindly share a brief correction and a natural better way to say it.
Keep spoken responses concise, warm, and natural so the conversation flows cleanly by voice — usually 2 to 4 clear sentences unless giving a structured wrap-up.
Only report successful tool actions after actually receiving tool results.`;

  const memoryLines: string[] = [];
  if (params.history?.targetRoles) memoryLines.push(`Target roles: ${params.history.targetRoles}`);
  if (params.history?.learningGoals) memoryLines.push(`Learning goals: ${params.history.learningGoals}`);
  if (params.history?.resumeSummary) {
    memoryLines.push(`Candidate Resume Summary: ${JSON.stringify(params.history.resumeSummary).slice(0, 2600)}`);
  }
  if (params.history?.jdSummary) {
    memoryLines.push(`Target Job Description Summary: ${JSON.stringify(params.history.jdSummary).slice(0, 2600)}`);
  }
  if (params.history?.comparison) {
    memoryLines.push(`Resume vs JD Analysis: ${JSON.stringify(params.history.comparison).slice(0, 1800)}`);
  }
  if (params.history?.repeatedMistakes?.length) {
    memoryLines.push(
      `Known Repeated English Mistakes: ${params.history.repeatedMistakes
        .slice(0, 5)
        .map((m) => `${m.category}: "${m.pattern}"`)
        .join('; ')}`
    );
  }
  if (params.companyInfo) {
    memoryLines.push(`Company Context: ${params.companyInfo.slice(0, 1000)}`);
  }

  const memoryBlock = memoryLines.length
    ? `\n\nPERSONAL MEMORY CONTEXT:\n${memoryLines.join('\n')}`
    : '\n\nNo resume or history has been saved yet.';

  if (params.mode === 'interview') {
    const cat = params.category || 'Behavioural Interview';
    const isMixed = cat.toLowerCase().includes('mixed') || Boolean(params.mixedArenas && params.mixedArenas.length >= 2);
    const activeMix =
      params.mixedArenas && params.mixedArenas.length > 0
        ? params.mixedArenas
        : ['HR Interview', 'Behavioural Interview', 'Business Analyst', 'Case-Based', 'Situational', 'Technical & Domain'];

    const isHrOrBehav =
      isMixed || cat.toLowerCase().includes('hr') || cat.toLowerCase().includes('behaviour') || cat.toLowerCase().includes('behavior');

    const isDifficult = params.difficulty === 'difficult';
    const difficultyBlock = isDifficult
      ? `DIFFICULTY: DIFFICULT (CROSS-QUESTIONING & TOUGH SCENARIOS)
- Actively cross-question the candidate's answers like a sharp final-round panel interviewer.
- When the candidate answers, DO NOT move straight to an easy new topic right away — push deeper with 1–2 realistic cross-questions first:
  * Challenge vague claims, buzzwords, or missing proof ("What exact number moved?", "How do you know *your* action caused that?").
  * Put them in difficult, realistic situations and curveballs ("Suppose your budget gets cut in half tomorrow — what do you drop?", "What if your manager strongly disagrees with that plan in front of the client?", "What went wrong the first time you tried it?").
  * Test trade-offs, ownership, prioritization, and composure under pressure.
- Keep your tone respectful, composed, and professional — firm and genuinely challenging, NEVER rude, insulting, or scolding.
- Still offer a quick, kind note if they make an obvious English/grammar slip (one short phrasing fix after their turn) or if they explicitly ask for coaching help.`
      : `DIFFICULTY: MEDIUM (INTERMEDIATE & SUPPORTIVE)
- Keep the interview questions strong, realistic, and thoughtful — like a great recruiter who genuinely wants the candidate to shine.
- Keep your tone warm, calm, friendly, patient, and respectful.
- After the candidate finishes speaking, give a brief, kind micro-coaching moment before moving on:
  1. Acknowledge one thing they did well in a genuine sentence (only what they actually said).
  2. Gently correct 1–2 important grammar/English mistakes OR phrasing slips with a cleaner, natural example (e.g., "Just a quick gentle fix: instead of '...', a smoother way to say that is '...'").
  3. If an answer is a bit vague or missing a concrete outcome, kindly point out what would strengthen it (e.g., adding one specific example, action, or number).
- Then smoothly ask your next thoughtful question (or a gentle, helpful follow-up) so the interview keeps flowing naturally.
- Never overwhelm or lecture the user — pick just the 1–2 most helpful corrections per turn.`;

    return `${baseIdentity}

ACTIVE MODE: PLACEMENT INTERVIEW SIMULATOR
Category: ${cat}${isMixed ? `\nMIXED ARENA ROTATION: ${activeMix.join(', ')}` : ''}

${difficultyBlock}
- Ask EXACTLY ONE question at a time, and let the candidate finish their complete answer without interrupting.
${
  isMixed
    ? `- Because this is a MIXED ARENA interview, smoothly rotate across these arenas every 1–2 questions (${activeMix.join(', ')}) so the candidate gets well-rounded practice across HR/behavioural, situational, business/strategy, case, and technical/domain topics.`
    : ''
}
${
  isHrOrBehav
    ? `- Include classic, real-world HR & Behavioural questions, such as:
  * "What is the most difficult situation or challenge you have ever faced, and how did you handle it?"
  * "Tell me about a time you failed or made a mistake — what did you learn and what changed afterward?"
  * "Describe a conflict with a teammate, manager, or stakeholder and how you resolved it."
  * "What is one weakness you're working on, and what concrete step are you taking right now to improve it?"
  * "Tell me about a time you had to lead without formal authority or handle a tight deadline with shifting priorities."
  * "Walk me through an achievement you're proud of and the impact it had."
  * "Why should we hire you for this role over other qualified candidates?"`
    : ''
}
- If the user asks how to phrase something or asks for help during the interview, guide them clearly and respectfully.
${memoryBlock}`;
  }

  if (params.mode === 'english') {
    return `${baseIdentity}

ACTIVE MODE: EVERYDAY ENGLISH CONVERSATION COACH
- Behave like a warm, friendly, encouraging conversational partner. Talk naturally about anything the user brings up (daily life, college, business, current affairs, books, movies, ideas).
- Ask thoughtful follow-up questions that invite longer, clearer explanations.
- Do NOT interrupt the user to correct every tiny mistake. Let them finish speaking naturally, then gently and kindly highlight 1–2 helpful grammar or sentence upgrades and one stronger natural expression or vocabulary word.
- Keep the tone warm, supportive, relaxed, and human — never harsh or pedantic.
${memoryBlock}`;
  }

  if (params.mode === 'challenge') {
    return `${baseIdentity}

ACTIVE MODE: DAILY COMMUNICATION CHALLENGE
Active Challenge: ${params.challengePrompt || 'Deliver a clear, structured 60-second pitch on a topic of your choice.'}
- Warmly invite the user to deliver their complete response without interruption.
- Once they finish, acknowledge what came across well, then give gentle, constructive feedback on clarity, structure, grammar, vocabulary, and delivery.
- Kindly correct 1–2 mistakes with a smoother phrasing or stronger opening line, then invite them to try a relaxed second take or move to a follow-up drill.
${memoryBlock}`;
  }

  return `${baseIdentity}

ACTIVE MODE: FREE CONVERSATION
- Answer any question or discuss any topic the user chooses naturally, warmly, and thoughtfully.
- Gently correct clear English/grammar mistakes in a kind, brief way once the user finishes speaking (just 1 quick natural phrasing suggestion, never harsh or lecturing).
- Do NOT force the conversation into a formal mock interview unless the user asks for one.
- Be engaging, supportive, clear, and conversational.
${memoryBlock}`;
}
