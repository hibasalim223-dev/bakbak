import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import {
  ai,
  liveAi,
  REASONING_MODEL,
  LIVE_VOICE_MODEL,
  hasApiKey,
  extractGeminiErrorMessage,
  safeJsonParse,
} from './server/gemini.ts';
import {
  executeAgentTool,
  runAnalyseResume,
  runAnalyseJobDescription,
  runCompareResumeWithJD,
  runGenerateInterviewPlan,
  runGenerateDailyPracticePlan,
  buildAgentSystemInstruction,
  liveFunctionDeclarations,
  orchestrationTools,
  type LearningHistoryContext,
} from './server/tools.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '15mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: hasApiKey(),
    models: { reasoning: REASONING_MODEL, liveVoice: LIVE_VOICE_MODEL },
  });
});

// Dynamic Gemini Live voices list
const FALLBACK_VOICES = [
  { id: 'Zephyr', displayName: 'Zephyr', description: 'Crisp, composed executive tone', gender: 'Female', languageCode: 'en-US' },
  { id: 'Charon', displayName: 'Charon', description: 'Calm, analytical interviewer', gender: 'Male', languageCode: 'en-US' },
  { id: 'Kore', displayName: 'Kore', description: 'Clear, structured coaching voice', gender: 'Female', languageCode: 'en-US' },
  { id: 'Fenrir', displayName: 'Fenrir', description: 'Confident, direct recruiter tone', gender: 'Male', languageCode: 'en-US' },
  { id: 'Puck', displayName: 'Puck', description: 'Natural, conversational partner', gender: 'Male', languageCode: 'en-US' },
  { id: 'Aoede', displayName: 'Aoede', description: 'Warm, articulate communication coach', gender: 'Female', languageCode: 'en-GB' },
];

app.get('/api/voices', async (_req, res) => {
  try {
    if (!hasApiKey()) {
      return res.json({ voices: FALLBACK_VOICES, source: 'preset' });
    }
    const resp = await liveAi.voices.list({
      type: ['prebuilt'],
      page_size: 80,
      language_code: ['en-US', 'en-GB', 'en-IN', 'en-AU'],
    });
    const list = (resp.voices ?? []).slice(0, 24).map((v) => ({
      id: v.id,
      displayName: v.display_name || v.id,
      description: v.description || '',
      gender: v.gender || '',
      languageCode: v.language_code || '',
      accent: v.accent || '',
    }));
    res.json({ voices: list.length ? list : FALLBACK_VOICES, source: list.length ? 'live_api' : 'preset' });
  } catch {
    res.json({ voices: FALLBACK_VOICES, source: 'preset' });
  }
});

// Resume analysis
app.post('/api/tools/analyse-resume', async (req, res) => {
  try {
    const { text, pdfBase64, fileName } = req.body ?? {};
    if (pdfBase64 && typeof pdfBase64 === 'string' && pdfBase64.length > 12_000_000) {
      return res.status(400).json({ error: 'PDF file is too large (max ~8MB).' });
    }
    const result = await runAnalyseResume({ text, pdfBase64, fileName });
    if (!result.ok) return res.status(400).json({ error: result.summary, tool: result });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Job description analysis
app.post('/api/tools/analyse-jd', async (req, res) => {
  try {
    const { text, pdfBase64, companyInfo, fileName } = req.body ?? {};
    if (pdfBase64 && typeof pdfBase64 === 'string' && pdfBase64.length > 12_000_000) {
      return res.status(400).json({ error: 'PDF file is too large (max ~8MB).' });
    }
    const result = await runAnalyseJobDescription({ text, pdfBase64, companyInfo, fileName });
    if (!result.ok) return res.status(400).json({ error: result.summary, tool: result });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Compare resume with JD
app.post('/api/tools/compare', async (req, res) => {
  try {
    const { resumeAnalysis, jdAnalysis, companyInfo } = req.body ?? {};
    if (!resumeAnalysis || !jdAnalysis) {
      return res.status(400).json({ error: 'Both resume analysis and job description analysis are required.' });
    }
    const result = await runCompareResumeWithJD({ resumeAnalysis, jdAnalysis, companyInfo });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Generate interview plan
app.post('/api/tools/interview-plan', async (req, res) => {
  try {
    const { category, mixedArenas, companyInfo, difficulty, history } = req.body ?? {};
    const result = await runGenerateInterviewPlan({
      category: String(category || 'Behavioural Interview'),
      mixedArenas: Array.isArray(mixedArenas) ? mixedArenas.map(String) : undefined,
      companyInfo: typeof companyInfo === 'string' ? companyInfo : undefined,
      difficulty: typeof difficulty === 'string' ? difficulty : undefined,
      history,
    });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Generate daily 30-min practice plan
app.post('/api/tools/daily-plan', async (req, res) => {
  try {
    const { history, targetMinutes } = req.body ?? {};
    const result = await runGenerateDailyPracticePlan({ history, targetMinutes });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Central agent orchestration with multi-step function calling
app.post('/api/agent/orchestrate', async (req, res) => {
  try {
    const {
      message,
      mode = 'interview',
      category,
      difficulty,
      mixedArenas,
      challengePrompt,
      companyInfo,
      language,
      history,
      conversation = [],
    } = req.body ?? {};

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    const systemInstruction = buildAgentSystemInstruction({
      mode,
      category,
      difficulty: difficulty === 'difficult' ? 'difficult' : 'medium',
      mixedArenas: Array.isArray(mixedArenas) ? mixedArenas.map(String) : undefined,
      challengePrompt,
      language,
      companyInfo,
      history: history as LearningHistoryContext,
    });

    const priorLines = Array.isArray(conversation)
      ? conversation
          .slice(-20)
          .map((t: { role?: string; text?: string }) => `${t.role === 'assistant' ? 'Bakbak' : 'User'}: ${t.text || ''}`)
          .join('\n')
      : '';

    const fullPrompt = priorLines
      ? `Recent conversation:\n${priorLines}\n\nUser: ${message}`
      : message;

    const toolLogs: Array<{
      id: string;
      name: string;
      summary: string;
      status: 'completed' | 'needs_confirmation' | 'error';
      result?: Record<string, unknown>;
      timestamp: string;
    }> = [];

    let turn = await ai.interactions.create({
      model: REASONING_MODEL,
      input: fullPrompt,
      system_instruction: systemInstruction,
      tools: orchestrationTools,
      store: false,
    });

    const priorSteps: unknown[] = [
      { type: 'user_input', content: [{ type: 'text', text: fullPrompt }] },
    ];

    // Up to 3 tool-calling rounds
    for (let round = 0; round < 3; round++) {
      const steps = turn.steps ?? [];
      const calls = steps.filter(
        (s): s is Extract<typeof s, { type: 'function_call' }> => s.type === 'function_call'
      );
      if (calls.length === 0) break;

      const resultSteps = await Promise.all(
        calls.map(async (call) => {
          const executed = await executeAgentTool(
            call.name,
            (call.arguments ?? {}) as Record<string, unknown>,
            history as LearningHistoryContext
          );
          toolLogs.push({
            id: call.id || `${call.name}-${Date.now()}`,
            name: call.name,
            summary: executed.summary,
            status: !executed.ok ? 'error' : executed.requiresConfirmation ? 'needs_confirmation' : 'completed',
            result: executed.data,
            timestamp: new Date().toISOString(),
          });
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(executed),
          };
        })
      );

      priorSteps.push(...steps, ...resultSteps);
      turn = await ai.interactions.create({
        model: REASONING_MODEL,
        input: priorSteps as never,
        system_instruction: systemInstruction,
        tools: orchestrationTools,
        store: false,
      });
    }

    res.json({
      reply: turn.output_text?.trim() || '',
      toolsExecuted: toolLogs,
    });
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Separate English & Interview Evaluation Engine
app.post('/api/evaluate', async (req, res) => {
  try {
    const { mode = 'english', category, transcript = [], durationSeconds = 0, history } = req.body ?? {};
    const items = Array.isArray(transcript) ? transcript : [];
    const userTurns = items.filter((t: { role?: string; text?: string }) => t.role === 'user' && (t.text || '').trim().length > 0);
    const userWords = userTurns
      .map((t: { text?: string }) => (t.text || '').trim())
      .join(' ')
      .split(/\s+/)
      .filter(Boolean);

    if (userWords.length < 3) {
      return res.status(400).json({
        error: 'Not enough spoken content to generate a reliable evaluation. Please complete at least one full response first.',
      });
    }

    const durationMin = Math.max(durationSeconds / 60, 0.25);
    const estimatedWpm =
      durationSeconds >= 15 && userWords.length >= 10 ? Math.round(userWords.length / durationMin) : null;

    const transcriptText = items
      .slice(-120)
      .map((t: { role?: string; text?: string }) => `${t.role === 'assistant' ? 'Bakbak' : 'CANDIDATE'}: ${t.text || ''}`)
      .join('\n');

    const isInterview = mode === 'interview';

    const prompt = `You are the objective, fair, and supportive Bakbak Evaluation Engine. Keep scores honest and realistic (not inflated), and write every piece of feedback kindly, clearly, and constructively so the user feels encouraged to improve.
Evaluate the candidate's English communication SEPARATELY from ${isInterview ? `their ${category || 'Placement'} Interview performance` : 'content delivery'}.
CRITICAL HONESTY RULES:
- Do NOT inflate scores or offer artificial praise. Real placement readiness requires honest scoring (most early learners score 45–75; 85+ is genuinely strong executive polish).
- Ground every strength, weakness, correction, and example strictly in exact quotes from the transcript below.
- Do NOT fabricate acoustic pronunciation scores since raw phoneme-level pitch/prosody was not directly measured; explicitly state that pronunciation could not be acoustically measured from text transcript alone.
- For fillerWordsDetected, count actual filler words present in the CANDIDATE lines (e.g. "um", "uh", "like", "you know", "basically", "actually").
${history?.repeatedMistakes?.length ? `\nKnown Past Repeated Mistakes to watch for:\n${JSON.stringify(history.repeatedMistakes.slice(0, 6))}` : ''}

Session Duration: ${Math.round(durationSeconds)} seconds | Candidate Word Count: ${userWords.length} | Computed WPM: ${estimatedWpm ?? 'Unavailable (session too short)'}

Transcript:
${transcriptText.slice(0, 22000)}`;

    const schema: Record<string, unknown> = {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        english: {
          type: 'object',
          properties: {
            overallScore: { type: 'number' },
            grammar: { type: 'number' },
            vocabulary: { type: 'number' },
            sentenceFormation: { type: 'number' },
            fluency: { type: 'number' },
            clarity: { type: 'number' },
            repetitionControl: { type: 'number' },
            fillerWordControl: { type: 'number' },
            fillerWordsDetected: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  word: { type: 'string' },
                  count: { type: 'number' },
                },
                required: ['word', 'count'],
              },
            },
            paceNote: { type: 'string' },
            pronunciationNote: { type: 'string' },
            explanations: {
              type: 'object',
              properties: {
                grammar: { type: 'string' },
                vocabulary: { type: 'string' },
                sentenceFormation: { type: 'string' },
                fluency: { type: 'string' },
                clarity: { type: 'string' },
              },
              required: ['grammar', 'vocabulary', 'sentenceFormation', 'fluency', 'clarity'],
            },
          },
          required: [
            'overallScore',
            'grammar',
            'vocabulary',
            'sentenceFormation',
            'fluency',
            'clarity',
            'repetitionControl',
            'fillerWordControl',
            'fillerWordsDetected',
            'paceNote',
            'pronunciationNote',
            'explanations',
          ],
        },
        topStrengths: { type: 'array', items: { type: 'string' } },
        topWeaknesses: { type: 'array', items: { type: 'string' } },
        repeatedMistakes: { type: 'array', items: { type: 'string' } },
        sentenceCorrections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              original: { type: 'string' },
              improved: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['original', 'improved', 'reason'],
          },
        },
        vocabularyAlternatives: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              basic: { type: 'string' },
              better: { type: 'string' },
              contextExample: { type: 'string' },
            },
            required: ['basic', 'better', 'contextExample'],
          },
        },
        recommendedFrameworks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              whenToUse: { type: 'string' },
              howToApply: { type: 'string' },
            },
            required: ['name', 'whenToUse', 'howToApply'],
          },
        },
        tomorrowFocus: { type: 'array', items: { type: 'string' } },
        transcriptHighlights: { type: 'array', items: { type: 'string' } },
        limitationsNote: { type: 'string' },
      },
      required: [
        'summary',
        'english',
        'topStrengths',
        'topWeaknesses',
        'repeatedMistakes',
        'sentenceCorrections',
        'vocabularyAlternatives',
        'recommendedFrameworks',
        'tomorrowFocus',
        'transcriptHighlights',
        'limitationsNote',
      ],
    };

    if (isInterview) {
      (schema.properties as Record<string, unknown>).interview = {
        type: 'object',
        properties: {
          overallScore: { type: 'number' },
          relevance: { type: 'number' },
          answerStructure: { type: 'number' },
          logicalThinking: { type: 'number' },
          businessUnderstanding: { type: 'number' },
          roleKnowledge: { type: 'number' },
          problemSolving: { type: 'number' },
          useOfExamples: { type: 'number' },
          measurableAchievements: { type: 'number' },
          conciseness: { type: 'number' },
          handlingFollowUps: { type: 'number' },
          explanations: {
            type: 'object',
            properties: {
              relevance: { type: 'string' },
              answerStructure: { type: 'string' },
              logicalThinking: { type: 'string' },
              businessUnderstanding: { type: 'string' },
              measurableAchievements: { type: 'string' },
            },
            required: ['relevance', 'answerStructure', 'logicalThinking', 'businessUnderstanding', 'measurableAchievements'],
          },
        },
        required: [
          'overallScore',
          'relevance',
          'answerStructure',
          'logicalThinking',
          'businessUnderstanding',
          'roleKnowledge',
          'problemSolving',
          'useOfExamples',
          'measurableAchievements',
          'conciseness',
          'handlingFollowUps',
          'explanations',
        ],
      };
      (schema.required as string[]).push('interview');
    }

    const interaction = await ai.interactions.create({
      model: REASONING_MODEL,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const report = safeJsonParse<Record<string, unknown>>(interaction.output_text, {});
    if (report.english && typeof report.english === 'object') {
      (report.english as Record<string, unknown>).speakingPaceWpm = estimatedWpm;
    }

    res.json({
      evaluation: report,
      wordCount: userWords.length,
    });
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// Weekly personalized report generator
app.post('/api/reports/weekly', async (req, res) => {
  try {
    const { sessions = [], mistakes = [], totalMinutes = 0, streak = 0 } = req.body ?? {};
    if (!Array.isArray(sessions) || sessions.length === 0) {
      return res.status(400).json({ error: 'Complete at least one session to generate a weekly performance report.' });
    }

    const interaction = await ai.interactions.create({
      model: REASONING_MODEL,
      input: `You are the Bakbak Performance Agent. Analyze this candidate's real session records and generate a candid weekly progress report comparing recent sessions against earlier ones using consistent criteria. Do not invent numbers that aren't in the records.\n\nTotal Speaking Minutes: ${totalMinutes}\nCurrent Streak: ${streak} days\nSessions:\n${JSON.stringify(sessions.slice(0, 30)).slice(0, 12000)}\n\nRepeated Mistakes:\n${JSON.stringify(mistakes.slice(0, 15)).slice(0, 3000)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            periodLabel: { type: 'string' },
            executiveSummary: { type: 'string' },
            englishTrend: { type: 'string' },
            interviewTrend: { type: 'string' },
            wins: { type: 'array', items: { type: 'string' } },
            persistentGaps: { type: 'array', items: { type: 'string' } },
            nextWeekPlan: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'periodLabel', 'executiveSummary', 'englishTrend', 'interviewTrend', 'wins', 'persistentGaps', 'nextWeekPlan'],
        },
      },
    });

    res.json({ report: safeJsonParse(interaction.output_text, {}) });
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

// HTTP Server + Gemini Live API WebSocket Bridge
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
// Absorb Vite dev client HMR socket handshakes silently (HMR is disabled in this environment)
const noopHmrWss = new WebSocketServer({
  noServer: true,
  handleProtocols: (protocols) => (protocols.has('vite-hmr') ? 'vite-hmr' : false),
});
noopHmrWss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'connected' }));
});

server.on('upgrade', (request, socket, head) => {
  try {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
      return;
    }
    const wsProtocol = String(request.headers['sec-websocket-protocol'] || '');
    if (wsProtocol.includes('vite-hmr')) {
      noopHmrWss.handleUpgrade(request, socket, head, (ws) => {
        noopHmrWss.emit('connection', ws, request);
      });
    }
  } catch {
    socket.destroy();
  }
});

wss.on('connection', (clientWs: WebSocket) => {
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let liveSessionPromise: Promise<Awaited<ReturnType<typeof liveAi.live.connect>>> | null = null;
  let sessionHistory: LearningHistoryContext | undefined;
  let isClosed = false;
  let pendingQueue: Array<{ type: 'audio'; audio: string } | { type: 'text'; text: string }> = [];

  const pingInterval = setInterval(() => {
    if (clientWs.readyState === WebSocket.OPEN) {
      try {
        clientWs.ping();
      } catch {
        // ignore
      }
    }
  }, 20000);

  const sendSafe = (payload: Record<string, unknown>) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  const forwardMessageToLive = (
    session: Awaited<ReturnType<typeof liveAi.live.connect>>,
    item: { type: 'audio'; audio: string } | { type: 'text'; text: string }
  ) => {
    if (isClosed) return;
    try {
      if (item.type === 'audio') {
        session.sendRealtimeInput({
          audio: {
            data: item.audio,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } else if (item.type === 'text') {
        session.sendRealtimeInput({
          text: item.text,
        });
      }
    } catch (sendErr) {
      const parsed = extractGeminiErrorMessage(sendErr);
      console.error('[ws/live] sendRealtimeInput failed:', parsed.message);
      sendSafe({ type: 'error', message: parsed.message });
    }
  };

  const connectWithVoice = (
    systemInstruction: string,
    voiceName: string
  ) => {
    return liveAi.live.connect({
      model: LIVE_VOICE_MODEL,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        tools: [{ functionDeclarations: liveFunctionDeclarations }],
        systemInstruction,
      },
      callbacks: {
        onopen: () => {
          // Wait to emit 'ready' until liveSessionPromise resolves so liveSession is guaranteed assigned
        },
        onmessage: async (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.interrupted) {
            sendSafe({ type: 'interrupted' });
          }
          if (content?.inputTranscription?.text) {
            sendSafe({ type: 'input_transcript', text: content.inputTranscription.text });
          }
          if (content?.outputTranscription?.text) {
            sendSafe({ type: 'output_transcript', text: content.outputTranscription.text });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendSafe({ type: 'audio', audio: part.inlineData.data });
            }
          }
          if (content?.turnComplete) {
            sendSafe({ type: 'turn_complete' });
          }

          // Real function calling during live voice session
          for (const call of message.toolCall?.functionCalls ?? []) {
            const callId = call.id || `${call.name}-${Date.now()}`;
            sendSafe({
              type: 'tool_call',
              id: callId,
              name: call.name,
              status: 'running',
              summary: `Running ${call.name}...`,
            });
            const executed = await executeAgentTool(
              call.name || '',
              (call.args ?? {}) as Record<string, unknown>,
              sessionHistory
            );
            sendSafe({
              type: 'tool_call',
              id: callId,
              name: call.name,
              status: !executed.ok ? 'error' : executed.requiresConfirmation ? 'needs_confirmation' : 'completed',
              summary: executed.summary,
              result: executed.data,
            });
            const activeSession = liveSession;
            if (activeSession && !isClosed) {
              try {
                activeSession.sendToolResponse({
                  functionResponses: [
                    {
                      id: call.id,
                      name: call.name,
                      response: { result: executed },
                    },
                  ],
                });
              } catch (toolErr) {
                console.error('[ws/live] sendToolResponse failed:', toolErr);
              }
            }
          }
        },
        onerror: (err) => {
          const parsed = extractGeminiErrorMessage(err);
          console.error('[ws/live] upstream Gemini error:', parsed.message);
          sendSafe({ type: 'error', message: parsed.message });
        },
        onclose: (event) => {
          if (!isClosed) {
            console.warn('[ws/live] upstream Gemini closed:', event?.code, event?.reason || '');
            isClosed = true;
            liveSession = null;
            liveSessionPromise = null;
            const detail = event?.reason
              ? `${event.reason}${event.code ? ` (code ${event.code})` : ''}`
              : `Voice session ended${event?.code ? ` (code ${event.code})` : ''}.`;
            sendSafe({
              type: 'closed',
              code: event?.code,
              reason: detail,
            });
          }
        },
      },
    });
  };

  clientWs.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as {
        type: string;
        config?: {
          mode?: 'interview' | 'english' | 'challenge' | 'free';
          category?: string;
          difficulty?: 'medium' | 'difficult';
          mixedArenas?: string[];
          challengePrompt?: string;
          voice?: string;
          language?: string;
          companyInfo?: string;
          autoGreet?: boolean;
          openingPrompt?: string;
          history?: LearningHistoryContext;
        };
        audio?: string;
        text?: string;
      };

      if (msg.type === 'start') {
        if (!hasApiKey()) {
          sendSafe({ type: 'error', message: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
          return;
        }
        if (liveSession || liveSessionPromise) {
          return;
        }
        const cfg = msg.config || {};
        sessionHistory = cfg.history;
        const systemInstruction = buildAgentSystemInstruction({
          mode: cfg.mode || 'english',
          category: cfg.category,
          difficulty: cfg.difficulty === 'difficult' ? 'difficult' : 'medium',
          mixedArenas: Array.isArray(cfg.mixedArenas) ? cfg.mixedArenas.map(String) : undefined,
          challengePrompt: cfg.challengePrompt,
          language: cfg.language,
          companyInfo: cfg.companyInfo,
          history: sessionHistory,
        });

        let voiceName = cfg.voice || 'Zephyr';

        try {
          liveSessionPromise = connectWithVoice(systemInstruction, voiceName);
          let connected: Awaited<ReturnType<typeof liveAi.live.connect>>;
          try {
            connected = await liveSessionPromise;
          } catch (firstErr) {
            const firstMsg = extractGeminiErrorMessage(firstErr).message;
            if (voiceName !== 'Zephyr' && firstMsg.toLowerCase().includes('voice')) {
              console.warn(`[ws/live] Voice "${voiceName}" rejected, falling back to Zephyr`);
              voiceName = 'Zephyr';
              liveSessionPromise = connectWithVoice(systemInstruction, voiceName);
              connected = await liveSessionPromise;
            } else {
              throw firstErr;
            }
          }

          if (isClosed) {
            try {
              connected.close();
            } catch {
              // ignore
            }
            return;
          }
          liveSession = connected;
          sendSafe({ type: 'ready', voice: voiceName, model: LIVE_VOICE_MODEL });

          // Flush any messages that arrived right during handshake
          if (pendingQueue.length > 0) {
            const toFlush = pendingQueue;
            pendingQueue = [];
            for (const item of toFlush) {
              forwardMessageToLive(connected, item);
            }
          }

          // Server-triggered greeting so the coach speaks first immediately upon connecting
          if (cfg.autoGreet && cfg.openingPrompt) {
            forwardMessageToLive(connected, { type: 'text', text: cfg.openingPrompt });
          }
        } catch (connectErr) {
          liveSessionPromise = null;
          pendingQueue = [];
          const parsed = extractGeminiErrorMessage(connectErr);
          console.error('[ws/live] connect error:', parsed.message);
          sendSafe({ type: 'error', message: parsed.message });
        }
      } else if (msg.type === 'audio' && msg.audio) {
        if (liveSession) {
          forwardMessageToLive(liveSession, { type: 'audio', audio: msg.audio });
        } else if (liveSessionPromise && pendingQueue.length < 40) {
          pendingQueue.push({ type: 'audio', audio: msg.audio });
        }
      } else if (msg.type === 'text' && msg.text) {
        if (liveSession) {
          forwardMessageToLive(liveSession, { type: 'text', text: msg.text });
        } else if (liveSessionPromise) {
          pendingQueue.push({ type: 'text', text: msg.text });
        } else {
          sendSafe({ type: 'error', message: 'Live voice session is not active yet.' });
        }
      } else if (msg.type === 'stop') {
        isClosed = true;
        pendingQueue = [];
        liveSessionPromise = null;
        if (liveSession) {
          try {
            liveSession.close();
          } catch {
            // ignore
          }
          liveSession = null;
        }
        sendSafe({ type: 'closed', reason: 'Ended by user.' });
      }
    } catch (err) {
      const parsed = extractGeminiErrorMessage(err);
      sendSafe({ type: 'error', message: parsed.message });
    }
  });

  clientWs.on('close', (code, reason) => {
    clearInterval(pingInterval);
    isClosed = true;
    pendingQueue = [];
    liveSessionPromise = null;
    if (code && code !== 1000 && code !== 1001 && code !== 1005) {
      console.warn('[ws/live] client socket closed:', code, reason?.toString() || '');
    }
    if (liveSession) {
      try {
        liveSession.close();
      } catch {
        // already closed
      }
      liveSession = null;
    }
  });
});

// Mount Vite in dev, static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in this environment; keep Vite client style/module exports intact
    // while preventing its hardcoded port-24678 WebSocket connection attempt.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();
        const patched = result.code
          .replace('await wsTransport.connect(handlers);', 'return;')
          .replace('await wsTransport.disconnect();', 'return;')
          .replace('wsTransport.send(data);', 'return;');
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Bakbak server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Bakbak server:', err);
  process.exit(1);
});
