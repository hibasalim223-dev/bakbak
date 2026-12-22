import React, { useState } from 'react';
import {
  Mic,
  MessageSquare,
  Flame,
  Upload,
  Compass,
  ArrowRight,
  Clock,
  CheckCircle2,
  Loader2,
  Calendar,
  Shuffle,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QuirkySticker, StarburstDoodle } from '../components/QuirkySticker';
import type { AppTab, DailyPracticePlan, SessionMode } from '../types';

interface HomeViewProps {
  onNavigate: (tab: AppTab) => void;
  onLaunchSession: (config: {
    mode: SessionMode;
    category?: string;
    mixedArenas?: string[];
    title: string;
    challengePrompt?: string;
  }) => void;
  onOpenReport: (sessionId: string) => void;
}

const MARQUEE_ROW_ONE = [
  'HR INTERVIEW',
  'CASE PREP',
  'BAKBAK',
  'MIXED ARENA',
  'ENGLISH COACH',
];

const MARQUEE_ROW_TWO = [
  'SPEAK BETTER',
  'THINK BETTER',
  'GET HIRED',
  'LIVE VOICE',
  'CONFIDENCE',
];

const ProgressRing: React.FC<{ value: number; max: number }> = ({ value, max }) => {
  const pct = Math.min(1, max > 0 ? value / max : 0);
  const size = 86;
  const stroke = 9;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#FFE0EF"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={pct >= 1 ? '#58A81E' : '#F15E48'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-base font-bold tabular-nums text-[#1E110E]">
          {Math.round(pct * 100)}%
        </span>
      </div>
    </div>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onLaunchSession,
  onOpenReport,
}) => {
  const {
    user,
    profile,
    sessions,
    todayActivity,
    resumeDoc,
    jdDoc,
    plans,
    buildHistoryContext,
    savePlan,
    signIn,
    notify,
  } = useApp();

  const [generatingPlan, setGeneratingPlan] = useState(false);

  const goalMinutes = profile?.dailyGoalMinutes || 30;
  const todayMinutes = todayActivity?.minutesCompleted || 0;
  const goalReached = todayMinutes >= goalMinutes;
  const currentStreak = profile?.currentStreak || 0;
  const totalMinutes = profile?.totalSpeakingMinutes || 0;

  const recentSession = sessions[0] || null;
  const latestDailyPlan = plans.find((p) => p.planType === 'daily_plan')
    ?.content as DailyPracticePlan | undefined;

  const last7 = sessions.slice(0, 7);
  const prev7 = sessions.slice(7, 14);
  const avg = (arr: typeof sessions, key: 'englishScore' | 'interviewScore') => {
    const vals = arr
      .map((s) => s[key])
      .filter((v): v is number => typeof v === 'number');
    return vals.length
      ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
      : null;
  };
  const recentEngAvg = avg(last7, 'englishScore');
  const prevEngAvg = avg(prev7, 'englishScore');
  const weeklyDelta =
    recentEngAvg !== null && prevEngAvg !== null
      ? recentEngAvg - prevEngAvg
      : null;

  const handleGenerateDailyPlan = async () => {
    setGeneratingPlan(true);
    try {
      const res = await fetch('/api/tools/daily-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: buildHistoryContext(),
          targetMinutes: goalMinutes,
        }),
      });
      const data = (await res.json()) as {
        data?: DailyPracticePlan;
        error?: string;
      };
      if (!res.ok || !data.data)
        throw new Error(data.error || 'Could not generate daily plan.');
      await savePlan({
        planType: 'daily_plan',
        title: data.data.title || `${goalMinutes}-Minute Daily Practice`,
        content: data.data as unknown as Record<string, unknown>,
      });
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to generate plan.',
        'error'
      );
    } finally {
      setGeneratingPlan(false);
    }
  };

  const firstName =
    (profile?.displayName || user?.displayName || '').trim().split(/\s+/)[0] ||
    '';

  return (
    <div className="animate-fade-in space-y-8 pb-28 md:pb-14">
      {/* Signature Double Coral Marquee Banner from Reference */}
      <section
        aria-label="Practice tracks ticker"
        className="rounded-3xl sticker-card bg-[#F15E48] py-5 sm:py-6 overflow-hidden space-y-2.5 select-none"
      >
        <div className="overflow-hidden">
          <div className="marquee-track items-center gap-6 sm:gap-9 pr-6 sm:pr-9">
            {[...MARQUEE_ROW_ONE, ...MARQUEE_ROW_ONE].map((word, idx) => (
              <React.Fragment key={`r1-${idx}`}>
                <span className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#1E110E] whitespace-nowrap leading-none">
                  {word}
                </span>
                <StarburstDoodle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" color="#1E110E" />
              </React.Fragment>
            ))}
          </div>
        </div>
        <div className="overflow-hidden">
          <div className="marquee-track-reverse items-center gap-6 sm:gap-9 pr-6 sm:pr-9">
            {[...MARQUEE_ROW_TWO, ...MARQUEE_ROW_TWO].map((word, idx) => (
              <React.Fragment key={`r2-${idx}`}>
                <span className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight text-outline-espresso whitespace-nowrap leading-none">
                  {word}
                </span>
                <StarburstDoodle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" color="#FFA4D3" />
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* Bold Bubblegum Pink Editorial Hero — Directly Inspired by Reference */}
      <section className="text-center py-6 sm:py-10 px-2 sm:px-6 space-y-7">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <QuirkySticker
            label={firstName ? `Welcome back, ${firstName}` : 'Voice-First AI Coach'}
            tone="lime"
            size="sm"
          />
          <QuirkySticker
            label={resumeDoc && jdDoc ? 'Resume + JD ready' : '10 Tracks + Mixed Arena'}
            tone="sky"
            size="sm"
          />
        </div>

        <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-black uppercase tracking-tight leading-[0.98] text-[#1E110E] max-w-4xl mx-auto text-balance">
          DO YOU HAVE{' '}
          <span className="text-[#FFE2DD]">A STRONG VOICE</span>{' '}
          IN EVERY INTERVIEW?
        </h1>

        {/* Iconic Editorial Serif NO / Coral Dotted Arrow / YES Interactive Choice */}
        <div className="flex items-center justify-center gap-8 sm:gap-16 pt-2">
          <button
            onClick={() =>
              onLaunchSession({
                mode: 'english',
                title: 'Everyday English Conversation',
              })
            }
            className="group flex flex-col items-center gap-1 focus:outline-none"
            title="Start a relaxed English chat to build confidence"
          >
            <span className="font-editorial-serif italic font-semibold text-4xl sm:text-6xl tracking-tight text-[#FFE2DD] group-hover:text-[#1E110E] transition-colors">
              NO
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E110E]/75 group-hover:text-[#1E110E]">
              Warm up chat
            </span>
          </button>

          {/* Dotted Coral Vertical Divider Accent from Reference */}
          <div className="flex flex-col items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F15E48]" />
            <span className="w-0.5 h-4 rounded-full bg-[#F15E48]" />
            <span className="w-3.5 h-3.5 rounded-full bg-[#F15E48]" />
            <span className="w-0.5 h-4 rounded-full bg-[#F15E48]" />
            <span className="w-2 h-2 rounded-full bg-[#F15E48]" />
          </div>

          <button
            onClick={() =>
              onLaunchSession({
                mode: 'interview',
                category: 'Mixed Interview',
                title: 'Mixed Arena Mock Interview',
              })
            }
            className="group flex flex-col items-center gap-1 focus:outline-none"
            title="Jump straight into a Mixed Arena mock interview"
          >
            <span className="font-editorial-serif italic font-semibold text-4xl sm:text-6xl tracking-tight text-[#FFE2DD] group-hover:text-[#1E110E] transition-colors">
              YES
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E110E]/75 group-hover:text-[#1E110E]">
              Mock interview
            </span>
          </button>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => onNavigate('interview')}
            className="lime-pill inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider min-h-[48px]"
          >
            <Mic className="w-4 h-4" />
            Start Mock Interview
          </button>
          <button
            onClick={() =>
              onLaunchSession({
                mode: 'interview',
                category: 'Mixed Interview',
                title: 'Mixed Arena Mock Interview',
              })
            }
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-full bg-[#F15E48] hover:bg-[#D94B36] px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#FFF5F0] min-h-[48px]"
          >
            <Shuffle className="w-4 h-4" />
            Mixed Arena
          </button>
          <button
            onClick={() =>
              onLaunchSession({
                mode: 'english',
                title: 'Everyday English Conversation',
              })
            }
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-full bg-[#FFF5F0] hover:bg-[#FFE2DD] px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#1E110E] min-h-[48px]"
          >
            <MessageSquare className="w-4 h-4 text-[#F15E48]" />
            English Chat
          </button>
        </div>

        {!user && (
          <div>
            <button
              onClick={() => void signIn()}
              className="text-xs font-bold text-[#1E110E] underline underline-offset-4 hover:opacity-75"
            >
              Sign in with Google to save streaks, evaluations, and resumes
            </button>
          </div>
        )}
      </section>

      {/* Daily Goal & Bold KPI Cards */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        <div className="md:col-span-5 rounded-3xl sticker-card bg-[#FFF5F0] p-5 flex items-center gap-5">
          <ProgressRing value={todayMinutes} max={goalMinutes} />
          <div className="min-w-0">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#F15E48]">
              Daily Goal
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1E110E]">
              {todayMinutes.toFixed(1)}{' '}
              <span className="text-sm font-medium text-[#5E4742]">
                / {goalMinutes}m
              </span>
            </div>
            <div className="mt-1 text-xs text-[#5E4742] flex items-center gap-1.5">
              {goalReached ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#58A81E]" />
                  <span className="font-bold text-[#1E110E]">
                    Daily target hit!
                  </span>
                </>
              ) : (
                `${Math.max(0, Math.round((goalMinutes - todayMinutes) * 10) / 10)} min left today`
              )}
            </div>
          </div>
        </div>

        <div className="md:col-span-7 grid grid-cols-3 gap-3 sm:gap-4">
          <div className="rounded-3xl sticker-card-sm bg-[#9CFF57] p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1E110E]">Streak</span>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#1E110E] text-[#9CFF57]">
                <Flame className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#1E110E]">
              {currentStreak}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#1E110E]/80">
              Best <span className="font-mono tabular-nums">{profile?.bestStreak || 0}d</span>
            </div>
          </div>

          <div className="rounded-3xl sticker-card-sm bg-[#F15E48] p-4 sm:p-5 flex flex-col justify-between text-[#FFF5F0]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FFF5F0]">Spoken</span>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#1E110E] text-[#FFE2DD]">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#FFF5F0]">
              {Math.round(totalMinutes)}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#FFE2DD]">Total min</div>
          </div>

          <div className="rounded-3xl sticker-card-sm bg-[#FFF5F0] p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1E110E]">English</span>
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#FFA4D3] border border-[#1E110E] text-[#1E110E]">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#1E110E]">
              {recentEngAvg ?? '—'}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[#5E4742] truncate">
              {weeklyDelta !== null
                ? `${weeklyDelta >= 0 ? '+' : ''}${weeklyDelta} this wk`
                : `${sessions.length} run${sessions.length === 1 ? '' : 's'}`}
            </div>
          </div>
        </div>
      </section>

      {/* Practice Modes Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-[#1E110E]">
            Practice Modes
          </h2>
          <button
            onClick={() => onNavigate('practice')}
            className="text-xs font-extrabold uppercase tracking-wider text-[#1E110E] underline underline-offset-4 hover:opacity-75"
          >
            Explore all drills →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() => onNavigate('interview')}
            className="text-left rounded-3xl sticker-card bg-[#FFF5F0] p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-transform"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full border-2 border-[#1E110E] bg-[#F15E48] text-[#FFF5F0]">
                <Upload className="w-4 h-4" />
              </span>
              <QuirkySticker label="10 + Mixed" tone="coral" size="xs" />
            </div>
            <div>
              <h3 className="font-display text-lg font-black uppercase text-[#1E110E]">
                Interview Lab
              </h3>
              <p className="mt-1 text-xs text-[#5E4742] leading-relaxed">
                Resume vs JD gaps, classic HR questions, and mixed multi-arena rounds.
              </p>
            </div>
          </button>

          <button
            onClick={() => onNavigate('practice')}
            className="text-left rounded-3xl sticker-card bg-[#FFF5F0] p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-transform"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full border-2 border-[#1E110E] bg-[#9CFF57] text-[#1E110E]">
                <Compass className="w-4 h-4" />
              </span>
              <QuirkySticker label="60s Drill" tone="lime" size="xs" />
            </div>
            <div>
              <h3 className="font-display text-lg font-black uppercase text-[#1E110E]">
                Challenges
              </h3>
              <p className="mt-1 text-xs text-[#5E4742] leading-relaxed">
                Elevator pitches, debates, group discussions, and quick cases.
              </p>
            </div>
          </button>

          <button
            onClick={() =>
              onLaunchSession({
                mode: 'english',
                title: 'Everyday English Conversation',
              })
            }
            className="text-left rounded-3xl sticker-card bg-[#FFF5F0] p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-transform"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full border-2 border-[#1E110E] bg-[#FFA4D3] text-[#1E110E]">
                <MessageSquare className="w-4 h-4" />
              </span>
              <QuirkySticker label="Natural Flow" tone="pink" size="xs" />
            </div>
            <div>
              <h3 className="font-display text-lg font-black uppercase text-[#1E110E]">
                English Chat
              </h3>
              <p className="mt-1 text-xs text-[#5E4742] leading-relaxed">
                Speak freely about daily life, books, or business with gentle corrections.
              </p>
            </div>
          </button>

          <button
            onClick={() =>
              onLaunchSession({
                mode: 'free',
                title: 'Free Conversation',
              })
            }
            className="text-left rounded-3xl sticker-card bg-[#1E110E] text-[#FFF5F0] p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-transform"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#9CFF57] text-[#1E110E]">
                <Mic className="w-4 h-4" />
              </span>
              <QuirkySticker label="Unscripted" tone="sunny" size="xs" />
            </div>
            <div>
              <h3 className="font-display text-lg font-black uppercase text-[#FFF5F0]">
                Free Talk
              </h3>
              <p className="mt-1 text-xs text-[#FFE2DD] leading-relaxed">
                Brainstorm ideas, debate viewpoints, or practice thinking aloud.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Latest Evaluation & Today's Plan */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-black uppercase text-[#1E110E]">
                Latest Evaluation
              </h2>
              <QuirkySticker label="Honest score" tone="coral" size="xs" />
            </div>

            {recentSession ? (
              <div className="mt-4 space-y-3">
                <div>
                  <p className="text-sm font-bold text-[#1E110E]">
                    {recentSession.title}
                  </p>
                  <p className="text-xs text-[#5E4742] mt-0.5 font-mono tabular-nums">
                    {recentSession.dateKey} ·{' '}
                    <span className="capitalize font-sans">
                      {recentSession.mode}
                    </span>{' '}
                    · {Math.round(recentSession.durationSeconds / 60)}m
                  </p>
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <div className="rounded-2xl border-2 border-[#1E110E] bg-[#9CFF57] px-4 py-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1E110E]">
                      English
                    </div>
                    <div className="font-mono text-2xl font-bold tabular-nums text-[#1E110E]">
                      {recentSession.englishScore}
                      <span className="text-xs font-medium text-[#1E110E]/70">
                        /100
                      </span>
                    </div>
                  </div>
                  {typeof recentSession.interviewScore === 'number' && (
                    <div className="rounded-2xl border-2 border-[#1E110E] bg-[#FFA4D3] px-4 py-2.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1E110E]">
                        Interview
                      </div>
                      <div className="font-mono text-2xl font-bold tabular-nums text-[#1E110E]">
                        {recentSession.interviewScore}
                        <span className="text-xs font-medium text-[#1E110E]/70">
                          /100
                        </span>
                      </div>
                    </div>
                  )}
                </div>
                {recentSession.evaluation?.summary && (
                  <p className="text-xs text-[#5E4742] leading-relaxed line-clamp-3">
                    {recentSession.evaluation.summary}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[#5E4742] leading-relaxed">
                Complete your first session to unlock a supportive, honest evaluation splitting English fluency from interview substance.
              </p>
            )}
          </div>

          <div className="mt-5 pt-4 border-t-2 border-[#1E110E]/15">
            {recentSession ? (
              <button
                onClick={() => onOpenReport(recentSession.id)}
                className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wide text-[#F15E48] hover:underline"
              >
                Open full report
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={() => onNavigate('interview')}
                className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wide text-[#F15E48] hover:underline"
              >
                Start first session
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-full border-2 border-[#1E110E] bg-[#FFE2DD] text-[#1E110E]">
                  <Calendar className="w-4 h-4" />
                </span>
                <h2 className="font-display text-xl font-black uppercase text-[#1E110E]">
                  Today&apos;s Plan
                </h2>
              </div>
              <button
                onClick={() => void handleGenerateDailyPlan()}
                disabled={generatingPlan}
                className="lime-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold uppercase tracking-wider disabled:opacity-50 min-h-[38px] whitespace-nowrap"
              >
                {generatingPlan && <Loader2 className="w-3 h-3 animate-spin" />}
                {latestDailyPlan ? 'Refresh' : `Build ${goalMinutes}m Plan`}
              </button>
            </div>

            {latestDailyPlan?.blocks?.length ? (
              <div className="mt-4 space-y-2.5">
                <p className="text-xs text-[#5E4742]">
                  {latestDailyPlan.focusSummary}
                </p>
                <div className="divide-y divide-[#1E110E]/15">
                  {latestDailyPlan.blocks.slice(0, 4).map((b, i) => (
                    <div
                      key={i}
                      className="py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#1E110E]">
                          {b.activity}
                        </div>
                        <div className="text-xs text-[#5E4742]">{b.goal}</div>
                      </div>
                      <QuirkySticker
                        label={`${b.minutes}m`}
                        tone={i % 2 === 0 ? 'coral' : 'lime'}
                        size="xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-[#5E4742] leading-relaxed">
                Generate a personalized {goalMinutes}-minute speaking plan built around your weak spots and placement goals.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
