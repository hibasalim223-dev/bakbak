import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Send,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Wrench,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AudioWaveform } from './AudioWaveform';
import { EvaluationReportView } from './EvaluationReportView';
import { QuirkySticker } from './QuirkySticker';
import type {
  EvaluationReport,
  InterviewDifficulty,
  SessionMode,
  ToolExecutionLog,
  TranscriptItem,
} from '../types';

interface LiveSessionStudioProps {
  mode: SessionMode;
  category?: string;
  difficulty?: InterviewDifficulty;
  mixedArenas?: string[];
  title: string;
  challengePrompt?: string;
  companyInfo?: string;
  onExit: () => void;
}

function downsampleTo16kHz(input: Float32Array, inputSampleRate: number): Float32Array {
  const targetRate = 16000;
  if (!inputSampleRate || Math.abs(inputSampleRate - targetRate) < 100) {
    return input;
  }
  const ratio = inputSampleRate / targetRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Float32Array(outputLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outputLength) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      sum += input[i];
      count++;
    }
    result[offsetResult] = count > 0 ? sum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function floatTo16BitPCMBase64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodePCMChunk(base64: string, pendingByte: number | null): {
  floats: Float32Array;
  nextPendingByte: number | null;
} {
  const binary = atob(base64);
  const extra = pendingByte !== null ? 1 : 0;
  const totalLen = binary.length + extra;
  const bytes = new Uint8Array(totalLen);
  if (pendingByte !== null) {
    bytes[0] = pendingByte;
  }
  for (let i = 0; i < binary.length; i++) {
    bytes[i + extra] = binary.charCodeAt(i);
  }
  const usableBytes = totalLen - (totalLen % 2);
  const nextPendingByte = totalLen % 2 === 1 ? bytes[totalLen - 1] : null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, usableBytes);
  const sampleCount = usableBytes / 2;
  const floats = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    floats[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return { floats, nextPendingByte };
}

function unlockAudioContext(ctx: AudioContext) {
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate || 24000);
    const src = ctx.createBufferSource();
    src.buffer = silentBuffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore unlock errors
  }
}

export const LiveSessionStudio: React.FC<LiveSessionStudioProps> = ({
  mode,
  category,
  difficulty = 'medium',
  mixedArenas,
  title,
  challengePrompt,
  companyInfo,
  onExit,
}) => {
  const {
    profile,
    voices,
    buildHistoryContext,
    saveCompletedSession,
    notify,
  } = useApp();

  const [connState, setConnState] = useState<'idle' | 'connecting' | 'live' | 'error' | 'ended'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [speaker, setSpeaker] = useState<'idle' | 'user' | 'assistant'>('idle');
  const [selectedVoice, setSelectedVoice] = useState(profile?.preferredVoice || 'Zephyr');
  const [selectedLanguage, setSelectedLanguage] = useState(profile?.preferredLanguage || 'en-US');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [toolsExecuted, setToolsExecuted] = useState<ToolExecutionLog[]>([]);
  const [textInput, setTextInput] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationReport, setEvaluationReport] = useState<EvaluationReport | null>(null);
  const [pendingConfirmTool, setPendingConfirmTool] = useState<ToolExecutionLog | null>(null);
  const [showTools, setShowTools] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const pendingPcmByteRef = useRef<number | null>(null);
  const levelRef = useRef(0);
  const isMutedRef = useRef(false);
  const manualCloseRef = useRef(false);
  const autoStartedRef = useRef(false);
  const openingGraceUntilRef = useRef(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const activeInputTurnIdRef = useRef<string | null>(null);
  const activeOutputTurnIdRef = useRef<string | null>(null);
  const userSpokeRef = useRef(false);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    if (profile?.preferredVoice) setSelectedVoice(profile.preferredVoice);
    if (profile?.preferredLanguage) setSelectedLanguage(profile.preferredLanguage);
  }, [profile?.preferredVoice, profile?.preferredLanguage]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  // Real active practice timer
  useEffect(() => {
    if (connState !== 'live') return;
    const id = window.setInterval(() => {
      if (!isMutedRef.current) {
        setElapsedSec((s) => s + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [connState]);

  const stopAudioPlayback = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    activeSourcesRef.current.clear();
    pendingPcmByteRef.current = null;
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setSpeaker('idle');
  }, []);

  const teardownMedia = useCallback(() => {
    manualCloseRef.current = true;
    stopAudioPlayback();
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // ignore
      }
      silentGainRef.current = null;
    }
    if (outputGainRef.current) {
      try {
        outputGainRef.current.disconnect();
      } catch {
        // ignore
      }
      outputGainRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setAudioBlocked(false);
    levelRef.current = 0;
  }, [stopAudioPlayback]);

  useEffect(() => {
    return () => teardownMedia();
  }, [teardownMedia]);

  const ensureAudioUnlocked = useCallback(() => {
    const outCtx = outputCtxRef.current;
    const inCtx = inputCtxRef.current;
    if (outCtx) {
      unlockAudioContext(outCtx);
      outCtx.resume().then(() => {
        if (outCtx.state === 'running') setAudioBlocked(false);
      }).catch(() => {});
    }
    if (inCtx && inCtx.state === 'suspended') {
      void inCtx.resume().catch(() => {});
    }
  }, []);

  const appendStreamingText = useCallback((role: 'user' | 'assistant', chunk: string) => {
    if (!chunk) return;
    if (role === 'user') userSpokeRef.current = true;
    const ref = role === 'user' ? activeInputTurnIdRef : activeOutputTurnIdRef;
    const otherRef = role === 'user' ? activeOutputTurnIdRef : activeInputTurnIdRef;
    otherRef.current = null;

    setTranscript((prev) => {
      if (ref.current) {
        const idx = prev.findIndex((t) => t.id === ref.current);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], text: copy[idx].text + chunk };
          return copy;
        }
      }
      const newId = `${role}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      ref.current = newId;
      return [
        ...prev,
        {
          id: newId,
          role,
          text: chunk,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    });
  }, []);

  const playPCMChunk = useCallback((base64: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      setAudioBlocked(true);
      outCtx.resume().then(() => {
        if (outCtx.state === 'running') setAudioBlocked(false);
      }).catch(() => {});
    } else if (outCtx.state === 'running') {
      setAudioBlocked(false);
    }

    let decoded: { floats: Float32Array; nextPendingByte: number | null };
    try {
      decoded = decodePCMChunk(base64, pendingPcmByteRef.current);
    } catch {
      return;
    }
    pendingPcmByteRef.current = decoded.nextPendingByte;
    const floats = decoded.floats;
    if (!floats.length) return;

    // Compute RMS for live waveform animation
    let sum = 0;
    const step = Math.max(1, Math.floor(floats.length / 64));
    let count = 0;
    for (let i = 0; i < floats.length; i += step) {
      sum += floats[i] * floats[i];
      count++;
    }
    const rms = Math.sqrt(sum / Math.max(1, count));
    levelRef.current = Math.min(1, Math.max(0.18, rms * 4.2));
    setSpeaker('assistant');

    const buffer = outCtx.createBuffer(1, floats.length, 24000);
    buffer.getChannelData(0).set(floats);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outputGainRef.current || outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(nextStartTimeRef.current, now + 0.02);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
      if (activeSourcesRef.current.size === 0) {
        setSpeaker('idle');
        levelRef.current = 0;
      }
    };
  }, []);

  const buildOpeningPrompt = useCallback(() => {
    if (mode === 'interview') {
      const isDiff = difficulty === 'difficult';
      if (category?.toLowerCase().includes('mixed')) {
        return isDiff
          ? `Begin this DIFFICULT Mixed Arena interview now rotating across: ${(mixedArenas && mixedArenas.length ? mixedArenas : ['HR', 'Behavioural', 'Case', 'Strategy', 'Technical']).join(', ')}. Greet me briefly, let me know you will cross-question me and throw realistic curveballs, and ask your first sharp question.`
          : `Begin this Mixed Arena interview now rotating across: ${(mixedArenas && mixedArenas.length ? mixedArenas : ['HR', 'Behavioural', 'Case', 'Strategy', 'Technical']).join(', ')}. Greet me warmly as the interviewer and open with your first thoughtful question.`;
      }
      return isDiff
        ? `Begin this DIFFICULT ${category || 'placement'} interview now. Greet me briefly, let me know you will probe deeply and cross-question my answers with realistic tough scenarios, and ask your first challenging question.`
        : `Begin this ${category || 'placement'} interview now. Greet me warmly as the interviewer and ask your first thoughtful question.`;
    }
    if (mode === 'challenge') {
      return `Introduce today's communication challenge concisely and invite me to begin speaking.`;
    }
    if (mode === 'english') {
      return `Greet me warmly in one or two sentences and invite me to talk about anything on my mind today.`;
    }
    return `Greet me briefly and ask what I'd like to discuss today.`;
  }, [mode, category, difficulty, mixedArenas]);

  const startVoiceSession = useCallback(async () => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      ensureAudioUnlocked();
      return;
    }
    setErrorMsg('');
    setAudioBlocked(false);
    setConnState('connecting');
    manualCloseRef.current = false;
    pendingPcmByteRef.current = null;

    try {
      // Create & unlock AudioContexts immediately
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      let inCtx: AudioContext;
      let outCtx: AudioContext;
      try {
        inCtx = new AudioCtx({ sampleRate: 16000 });
      } catch {
        inCtx = new AudioCtx();
      }
      try {
        outCtx = new AudioCtx({ sampleRate: 24000 });
      } catch {
        outCtx = new AudioCtx();
      }
      const outGain = outCtx.createGain();
      outGain.gain.value = 1.0;
      outGain.connect(outCtx.destination);

      inputCtxRef.current = inCtx;
      outputCtxRef.current = outCtx;
      outputGainRef.current = outGain;
      nextStartTimeRef.current = outCtx.currentTime;

      outCtx.onstatechange = () => {
        if (outputCtxRef.current === outCtx) {
          setAudioBlocked(outCtx.state !== 'running');
        }
      };

      unlockAudioContext(outCtx);
      // Do not hang forever if browser blocks autoplay outside a direct gesture
      const resumeWithTimeout = (ctx: AudioContext) =>
        Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 350)),
        ]);
      await Promise.all([resumeWithTimeout(inCtx), resumeWithTimeout(outCtx)]);
      setAudioBlocked(outCtx.state !== 'running');

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (manualCloseRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            config: {
              mode,
              category,
              difficulty,
              mixedArenas,
              challengePrompt,
              voice: selectedVoice,
              language: selectedLanguage,
              companyInfo,
              autoGreet: true,
              openingPrompt: buildOpeningPrompt(),
              history: buildHistoryContext(),
            },
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: {
          type: string;
          audio?: string;
          text?: string;
          message?: string;
          code?: number;
          reason?: string;
          id?: string;
          name?: string;
          status?: 'running' | 'completed' | 'needs_confirmation' | 'error';
          summary?: string;
          result?: Record<string, unknown>;
        };
        try {
          msg = JSON.parse(event.data as string);
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          if (manualCloseRef.current || inCtx.state === 'closed') return;
          setConnState('live');
          // Brief grace window so speaker pops don't interrupt the coach's opening greeting
          openingGraceUntilRef.current = Date.now() + 900;

          if (inCtx.state === 'suspended') void inCtx.resume().catch(() => {});
          if (outCtx.state === 'suspended') {
            unlockAudioContext(outCtx);
            setAudioBlocked(true);
          }

          const source = inCtx.createMediaStreamSource(stream);
          const processor = inCtx.createScriptProcessor(4096, 1, 1);
          const silentGain = inCtx.createGain();
          silentGain.gain.value = 0;
          sourceNodeRef.current = source;
          processorRef.current = processor;
          silentGainRef.current = silentGain;

          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(inCtx.destination);

          processor.onaudioprocess = (e) => {
            if (isMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
            // Avoid sending initial startup click/pop while coach starts greeting
            if (Date.now() < openingGraceUntilRef.current) return;

            const raw = e.inputBuffer.getChannelData(0);
            const pcm16k = downsampleTo16kHz(raw, e.inputBuffer.sampleRate || inCtx.sampleRate);
            let sum = 0;
            for (let i = 0; i < pcm16k.length; i += 8) sum += pcm16k[i] * pcm16k[i];
            const rms = Math.sqrt(sum / Math.max(1, pcm16k.length / 8));
            if (rms > 0.015) {
              levelRef.current = Math.min(1, rms * 5.2);
              if (activeSourcesRef.current.size === 0) {
                setSpeaker('user');
              }
            } else if (activeSourcesRef.current.size === 0) {
              levelRef.current = Math.max(0.04, levelRef.current * 0.85);
            }
            const base64 = floatTo16BitPCMBase64(pcm16k);
            ws.send(JSON.stringify({ type: 'audio', audio: base64 }));
          };
        } else if (msg.type === 'audio' && msg.audio) {
          playPCMChunk(msg.audio);
        } else if (msg.type === 'interrupted') {
          stopAudioPlayback();
          activeOutputTurnIdRef.current = null;
        } else if (msg.type === 'input_transcript' && msg.text) {
          appendStreamingText('user', msg.text);
        } else if (msg.type === 'output_transcript' && msg.text) {
          appendStreamingText('assistant', msg.text);
        } else if (msg.type === 'turn_complete') {
          activeInputTurnIdRef.current = null;
          activeOutputTurnIdRef.current = null;
        } else if (msg.type === 'tool_call' && msg.id && msg.name) {
          const log: ToolExecutionLog = {
            id: msg.id,
            name: msg.name,
            summary: msg.summary || msg.name,
            status: msg.status || 'completed',
            result: msg.result,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setToolsExecuted((prev) => {
            const idx = prev.findIndex((t) => t.id === log.id);
            if (idx !== -1) {
              const copy = [...prev];
              copy[idx] = log;
              return copy;
            }
            return [...prev, log];
          });
          if (log.status === 'needs_confirmation') {
            setPendingConfirmTool(log);
          }
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message || 'Voice connection error.');
          setConnState('error');
          teardownMedia();
        } else if (msg.type === 'closed') {
          if (!manualCloseRef.current) {
            setErrorMsg(
              msg.reason && msg.reason !== 'Ended by user.'
                ? msg.reason
                : 'Voice session closed. Tap Reconnect Voice to continue.'
            );
            setConnState('ended');
            teardownMedia();
          }
        }
      };

      ws.onerror = () => {
        if (!manualCloseRef.current) {
          setErrorMsg('Voice connection failed. Check your connection and tap Reconnect Voice.');
          setConnState('error');
          teardownMedia();
        }
      };

      ws.onclose = (ev) => {
        if (!manualCloseRef.current) {
          setErrorMsg(
            ev.reason
              ? `${ev.reason} (code ${ev.code})`
              : `Live voice connection closed${ev.code ? ` (code ${ev.code})` : ''}. Tap Reconnect Voice to continue.`
          );
          setConnState('ended');
          teardownMedia();
        }
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone access failed.';
      setErrorMsg(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')
          ? 'Microphone permission was blocked. Allow microphone access in your browser bar, then tap Start Live Voice.'
          : msg
      );
      setConnState('error');
      teardownMedia();
    }
  }, [
    mode,
    category,
    difficulty,
    mixedArenas,
    challengePrompt,
    selectedVoice,
    selectedLanguage,
    companyInfo,
    buildOpeningPrompt,
    buildHistoryContext,
    playPCMChunk,
    stopAudioPlayback,
    appendStreamingText,
    teardownMedia,
    ensureAudioUnlocked,
  ]);

  // Auto-start Live Voice once on mount so the AI coach greets & speaks first automatically
  useEffect(() => {
    if (autoStartedRef.current) return;
    autoStartedRef.current = true;
    void startVoiceSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendText = async () => {
    const trimmed = textInput.trim();
    if (!trimmed || sendingText) return;
    ensureAudioUnlocked();
    setTextInput('');
    userSpokeRef.current = true;
    const userItem: TranscriptItem = {
      id: `user_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setTranscript((prev) => [...prev, userItem]);

    // If live WebSocket is open, send straight through Live API so AI responds with voice!
    if (connState === 'live' && wsRef.current?.readyState === WebSocket.OPEN) {
      activeInputTurnIdRef.current = null;
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
      return;
    }

    // Otherwise run via central Agent Orchestration API (real tool calling!)
    setSendingText(true);
    try {
      const res = await fetch('/api/agent/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          mode,
          category,
          difficulty,
          mixedArenas,
          challengePrompt,
          companyInfo,
          language: selectedLanguage,
          history: buildHistoryContext(),
          conversation: transcript.slice(-16),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        toolsExecuted?: ToolExecutionLog[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Agent request failed.');

      if (data.toolsExecuted?.length) {
        setToolsExecuted((prev) => [...prev, ...data.toolsExecuted!]);
        const needsConfirm = data.toolsExecuted.find((t) => t.status === 'needs_confirmation');
        if (needsConfirm) setPendingConfirmTool(needsConfirm);
      }
      if (data.reply) {
        setTranscript((prev) => [
          ...prev,
          {
            id: `asst_${Date.now()}`,
            role: 'assistant',
            text: data.reply!,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
      setElapsedSec((s) => s + 25);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send message.', 'error');
    } finally {
      setSendingText(false);
    }
  };

  const handleEndAndEvaluate = async () => {
    teardownMedia();
    setConnState('ended');

    const userWords = transcript
      .filter((t) => t.role === 'user')
      .map((t) => t.text)
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (userWords.length < 3) {
      notify('Session ended. Speak or type at least one full answer to generate an evaluation report.', 'info');
      return;
    }

    setEvaluating(true);
    try {
      const res = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          category,
          transcript,
          durationSeconds: Math.max(elapsedSec, 20),
          history: buildHistoryContext(),
        }),
      });
      const data = (await res.json()) as {
        evaluation?: EvaluationReport;
        wordCount?: number;
        error?: string;
      };
      if (!res.ok || !data.evaluation) {
        throw new Error(data.error || 'Could not generate evaluation.');
      }

      setEvaluationReport(data.evaluation);
      await saveCompletedSession({
        mode,
        category,
        title,
        durationSeconds: Math.max(elapsedSec, 20),
        wordCount: data.wordCount || userWords.length,
        transcript,
        toolsExecuted,
        evaluation: data.evaluation,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Evaluation failed.', 'error');
    } finally {
      setEvaluating(false);
    }
  };

  if (evaluationReport) {
    return (
      <EvaluationReportView
        report={evaluationReport}
        title={title}
        mode={category || mode}
        durationSeconds={Math.max(elapsedSec, 20)}
        onClose={onExit}
        onStartNext={() => {
          setEvaluationReport(null);
          setTranscript([]);
          setToolsExecuted([]);
          setElapsedSec(0);
          autoStartedRef.current = false;
          void startVoiceSession();
        }}
      />
    );
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  const modeSticker =
    mode === 'interview'
      ? { label: category?.toLowerCase().includes('mixed') ? 'Mixed Arena' : 'Interview', tone: 'coral' as const }
      : mode === 'challenge'
      ? { label: 'Challenge', tone: 'sunny' as const }
      : mode === 'english'
      ? { label: 'English Chat', tone: 'mint' as const }
      : { label: 'Free Talk', tone: 'pink' as const };

  return (
    <div
      className="animate-fade-in space-y-5 pb-24 md:pb-8"
      onClick={ensureAudioUnlocked}
    >
      {/* Minimalist Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl sticker-card bg-[#FFF5F0] p-4 sm:p-5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                teardownMedia();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3 py-1.5 text-xs font-semibold text-[#1E110E] hover:bg-[#FFE0EF]/50 transition-colors min-h-[34px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Exit
            </button>
            <QuirkySticker label={modeSticker.label} tone={modeSticker.tone} size="xs" />
            {mode === 'interview' && (
              <QuirkySticker
                label={difficulty === 'difficult' ? 'Difficult' : 'Medium'}
                tone={difficulty === 'difficult' ? 'ink' : 'lime'}
                size="xs"
              />
            )}
            {connState === 'live' && <QuirkySticker label="Live" tone="mint" size="xs" />}
            {connState === 'connecting' && <QuirkySticker label="Connecting" tone="sunny" size="xs" />}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#1E110E] truncate pt-0.5">
            {title}
          </h1>
          <p className="text-xs text-[#5E4742]">
            <span className="capitalize">{category || mode}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="font-mono tabular-nums font-semibold text-[#1E110E]">{mm}:{ss}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              {connState === 'live'
                ? speaker === 'assistant'
                  ? 'Coach speaking'
                  : speaker === 'user'
                  ? 'Hearing you'
                  : 'Live audio connected'
                : connState === 'connecting'
                ? 'Connecting live voice...'
                : connState === 'error'
                ? 'Voice unavailable'
                : connState === 'ended'
                ? 'Voice session ended'
                : 'Starting live voice...'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select voice"
            value={selectedVoice}
            onChange={(e) => setSelectedVoice(e.target.value)}
            disabled={connState === 'live' || connState === 'connecting'}
            className="rounded-xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3 py-2 text-xs font-semibold text-[#1E110E] min-h-[40px] disabled:opacity-60 focus:outline-none focus:border-[#F15E48]"
          >
            {(voices.length > 0
              ? voices
              : [
                  { id: 'Zephyr', displayName: 'Zephyr' },
                  { id: 'Charon', displayName: 'Charon' },
                  { id: 'Kore', displayName: 'Kore' },
                  { id: 'Fenrir', displayName: 'Fenrir' },
                ]
            ).map((v) => (
              <option key={v.id} value={v.id}>
                {v.displayName}
              </option>
            ))}
          </select>

          <select
            aria-label="Select language"
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            disabled={connState === 'live' || connState === 'connecting'}
            className="rounded-xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3 py-2 text-xs font-semibold text-[#1E110E] min-h-[40px] disabled:opacity-60 focus:outline-none focus:border-[#F15E48]"
          >
            <option value="en-US">English (US)</option>
            <option value="en-GB">English (UK)</option>
            <option value="en-IN">English (India)</option>
            <option value="en-AU">English (AU)</option>
          </select>

          {(connState === 'live' || transcript.length > 0) && (
            <button
              onClick={() => void handleEndAndEvaluate()}
              disabled={evaluating}
              className="sticker-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E110E] hover:bg-[#3A231E] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white disabled:opacity-60 min-h-[40px] whitespace-nowrap"
            >
              {evaluating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PhoneOff className="w-3.5 h-3.5" />}
              {evaluating ? 'Evaluating...' : 'End & Report'}
            </button>
          )}
        </div>
      </div>

      {challengePrompt && (
        <div className="rounded-2xl sticker-card-sm bg-[#FFF5F0] border-l-4 border-l-[#F15E48] p-4 sm:p-5 text-sm text-[#1E110E]">
          <div className="mb-1.5">
            <QuirkySticker label="Prompt" tone="sunny" size="xs" />
          </div>
          {challengePrompt}
        </div>
      )}

      {pendingConfirmTool && (
        <div className="rounded-2xl sticker-card-sm bg-[#FFF5F0] border-l-4 border-l-[#1E110E] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm text-[#1E110E]">
            <p className="font-semibold text-xs text-[#1E110E]">Confirm Agent Action</p>
            <p className="text-xs text-[#5E4742] mt-0.5">{pendingConfirmTool.summary}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setPendingConfirmTool(null);
                notify('Cancelled agent save request.', 'info');
              }}
              className="rounded-xl border border-[#1E110E]/25 bg-[#FFF5F0] px-3.5 py-2 text-xs font-semibold text-[#1E110E] min-h-[40px]"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                setPendingConfirmTool(null);
                void handleEndAndEvaluate();
              }}
              className="sticker-btn rounded-xl bg-[#1E110E] hover:bg-[#3A231E] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
            >
              Confirm &amp; Evaluate
            </button>
          </div>
        </div>
      )}

      {/* Unified Single Conversation + Voice Studio Card */}
      <section className="rounded-3xl sticker-card bg-[#FFF5F0] flex flex-col min-h-[480px] h-[calc(100vh-14.5rem)] max-h-[760px] overflow-hidden">
        {/* Compact Card Header */}
        <div className="px-4 sm:px-5 py-3 border-b-2 border-[#1E110E]/15 bg-[#FFE0EF] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1E110E]">
            {audioBlocked && connState === 'live' ? (
              <VolumeX className="w-4 h-4 text-[#F15E48]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#F15E48]" />
            )}
            <span>
              {speaker === 'assistant'
                ? 'Coach speaking'
                : speaker === 'user'
                ? 'Listening to you'
                : connState === 'live'
                ? isMuted
                  ? 'Mic muted'
                  : 'Connected — speak or type'
                : connState === 'connecting'
                ? 'Connecting live voice...'
                : connState === 'ended'
                ? 'Voice ended'
                : 'Ready to connect'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-semibold tabular-nums text-[#5E4742]">
              {transcript.length} {transcript.length === 1 ? 'turn' : 'turns'}
            </span>
            <button
              type="button"
              onClick={() => setShowTools((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#1E110E] px-2.5 py-1 text-[11px] font-bold transition-colors ${
                showTools || toolsExecuted.length > 0
                  ? 'bg-[#9CFF57] text-[#1E110E]'
                  : 'bg-[#FFF5F0] text-[#1E110E] hover:bg-[#FFA4D3]'
              }`}
            >
              <Wrench className="w-3 h-3" />
              Tools ({toolsExecuted.length})
            </button>
          </div>
        </div>

        {/* Collapsible Agent Tools Drawer */}
        {showTools && (
          <div className="px-4 sm:px-5 py-3 border-b-2 border-[#1E110E]/15 bg-[#FFE2DD] shrink-0">
            {toolsExecuted.length === 0 ? (
              <p className="text-xs text-[#5E4742]">
                Backend agent actions (history lookup, resume check, plan builder) appear here when triggered.
              </p>
            ) : (
              <ul className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {toolsExecuted.map((tool) => (
                  <li key={tool.id} className="rounded-xl bg-[#FFF5F0] border border-[#1E110E]/20 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#1E110E]">{tool.name}</span>
                      <span className="text-[#5E4742] font-mono tabular-nums">{tool.timestamp}</span>
                    </div>
                    <p className="text-[#5E4742] mt-1">{tool.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Inline Notices */}
        {audioBlocked && connState === 'live' && (
          <button
            onClick={ensureAudioUnlocked}
            className="mx-4 mt-3 rounded-2xl border-2 border-[#1E110E] bg-[#9CFF57] px-4 py-2.5 text-left flex items-center justify-between gap-3 text-xs font-bold text-[#1E110E] shrink-0"
          >
            <span>Browser paused speaker audio. Tap here to hear your coach.</span>
            <span className="rounded-full bg-[#1E110E] px-3 py-1 text-[#9CFF57] shrink-0">
              Enable Audio
            </span>
          </button>
        )}

        {errorMsg && connState !== 'live' && (
          <div className="mx-4 mt-3 rounded-2xl border border-[#F15E48]/40 bg-[#FFE2DD] p-3 flex items-start justify-between gap-3 text-xs text-[#8F2414] shrink-0">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-[#F15E48] shrink-0 mt-0.5" />
              <p className="break-words leading-relaxed">{errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => void startVoiceSession()}
              className="rounded-full bg-[#F15E48] px-3 py-1 text-[11px] font-bold text-white shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Scrollable Transcript Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
          {transcript.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
              <p className="font-display text-lg font-black text-[#1E110E]">
                {connState === 'connecting'
                  ? 'Connecting — your coach will greet you first...'
                  : 'Speak into the mic or type below.'}
              </p>
              <p className="text-xs text-[#5E4742] mt-1.5 max-w-md leading-relaxed">
                {mode === 'interview'
                  ? category?.toLowerCase().includes('mixed')
                    ? 'Mixed Arena active — realistic questions across HR, behavioural, case, strategy, and domain topics with gentle tips after each answer.'
                    : 'One thoughtful question at a time, with kind feedback and gentle corrections after you finish speaking.'
                  : mode === 'english'
                  ? 'No mid-sentence interruptions. Warm, gentle upgrades after you finish.'
                  : mode === 'challenge'
                  ? 'Deliver your full response first, then get supportive, practical feedback.'
                  : 'Talk about anything you like — with gentle corrections whenever helpful.'}
              </p>
            </div>
          ) : (
            transcript.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col ${item.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className="text-[11px] font-medium text-[#5E4742] mb-1 px-1">
                  {item.role === 'user' ? 'You' : 'Bakbak'} · {item.timestamp}
                </div>
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap border border-[#1E110E]/15 ${
                    item.role === 'user'
                      ? 'bg-[#F15E48] text-white border-[#1E110E]'
                      : 'bg-[#FFE0EF] text-[#1E110E]'
                  }`}
                >
                  {item.text}
                </div>
              </div>
            ))
          )}
          {sendingText && (
            <div className="flex items-center gap-2 text-xs font-medium text-[#F15E48]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Thinking...
            </div>
          )}
          <div ref={transcriptEndRef} />
        </div>

        {/* Integrated Waveform + Mic + Chat Composer Bar */}
        <div className="border-t-2 border-[#1E110E]/15 bg-[#FFE0EF] px-3 sm:px-4 pt-2 pb-3 shrink-0 space-y-2">
          <div className="h-10 flex items-center px-1">
            <AudioWaveform
              active={connState === 'live'}
              muted={isMuted}
              levelRef={levelRef}
              speaker={speaker}
              className="w-full h-9 block"
            />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendText();
            }}
            className="flex items-center gap-2"
          >
            {/* Mic / Mute / Reconnect Button Right Inside the Chat Bar */}
            {connState === 'live' ? (
              <button
                type="button"
                onClick={() => {
                  ensureAudioUnlocked();
                  setIsMuted((m) => !m);
                }}
                className={`sticker-btn inline-flex items-center justify-center rounded-full w-11 h-11 shrink-0 ${
                  isMuted
                    ? 'bg-[#FFE2DD] hover:bg-[#FFA4D3] text-[#1E110E]'
                    : 'bg-[#9CFF57] hover:bg-[#86EA40] text-[#1E110E]'
                }`}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startVoiceSession()}
                disabled={connState === 'connecting' || evaluating}
                className="sticker-btn inline-flex items-center justify-center rounded-full bg-[#F15E48] hover:bg-[#D94B36] text-white w-11 h-11 disabled:opacity-70 shrink-0"
                aria-label={connState === 'connecting' ? 'Connecting live voice' : 'Start or reconnect live voice'}
                title={connState === 'connecting' ? 'Connecting...' : 'Start / Reconnect Live Voice'}
              >
                {connState === 'connecting' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
            )}

            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                connState === 'live'
                  ? isMuted
                    ? 'Mic muted — tap mic to speak, or type here...'
                    : 'Speak freely or type a message...'
                  : connState === 'connecting'
                  ? 'Optional: type while voice connects...'
                  : 'Type here or tap mic to reconnect...'
              }
              className="flex-1 rounded-full border-2 border-[#1E110E]/25 bg-[#FFF5F0] px-4 py-2.5 text-sm text-[#1E110E] placeholder:text-[#5E4742]/65 focus:outline-none focus:border-[#1E110E] min-h-[44px]"
            />

            <button
              type="submit"
              disabled={!textInput.trim() || sendingText}
              className="sticker-btn inline-flex items-center justify-center rounded-full bg-[#1E110E] hover:bg-[#3A231E] text-white w-11 h-11 disabled:opacity-40 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};
