import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Flame, Trash2, FileBarChart, Loader2, ArrowRight, Trophy, Clock, Layers } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QuirkySticker } from '../components/QuirkySticker';
import type { WeeklyReport } from '../types';

interface ProgressViewProps {
  onOpenReport: (sessionId: string) => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({ onOpenReport }) => {
  const {
    profile,
    sessions,
    dailyActivity,
    mistakes,
    plans,
    savePlan,
    deleteSession,
    deleteMistake,
    notify,
  } = useApp();

  const [generatingReport, setGeneratingReport] = useState(false);
  const [range, setRange] = useState<'week' | 'month'>('week');

  const latestWeeklyReport = plans.find((p) => p.planType === 'weekly_report')?.content as WeeklyReport | undefined;

  const trendData = useMemo(() => {
    const ordered = [...sessions].reverse().slice(-20);
    return ordered.map((s, idx) => ({
      label: s.dateKey ? s.dateKey.slice(5) : `S${idx + 1}`,
      english: s.englishScore,
      interview: typeof s.interviewScore === 'number' ? s.interviewScore : null,
      grammar: s.grammarScore ?? null,
      vocabulary: s.vocabularyScore ?? null,
      fluency: s.fluencyScore ?? null,
    }));
  }, [sessions]);

  const calendarDays = useMemo(() => {
    const days: Array<{ key: string; dayNum: number; minutes: number; goalReached: boolean; isToday: boolean }> = [];
    const map = new Map(dailyActivity.map((a) => [a.dateKey, a]));
    const today = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const act = map.get(key);
      days.push({
        key,
        dayNum: d.getDate(),
        minutes: act?.minutesCompleted || 0,
        goalReached: Boolean(act?.goalReached),
        isToday: i === 0,
      });
    }
    return days;
  }, [dailyActivity]);

  const barData = useMemo(() => {
    const slice = range === 'week' ? calendarDays.slice(-7) : calendarDays;
    return slice.map((d) => ({
      date: d.key.slice(5),
      minutes: d.minutes,
    }));
  }, [calendarDays, range]);

  const totalRangeMinutes = useMemo(
    () => Math.round(barData.reduce((acc, b) => acc + b.minutes, 0) * 10) / 10,
    [barData]
  );

  const handleGenerateWeeklyReport = async () => {
    if (sessions.length === 0) {
      notify('Complete at least one speaking session first.', 'info');
      return;
    }
    setGeneratingReport(true);
    try {
      const res = await fetch('/api/reports/weekly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessions: sessions.slice(0, 25).map((s) => ({
            mode: s.mode,
            category: s.category,
            dateKey: s.dateKey,
            durationSeconds: s.durationSeconds,
            englishScore: s.englishScore,
            interviewScore: s.interviewScore,
            grammarScore: s.grammarScore,
            vocabularyScore: s.vocabularyScore,
            fluencyScore: s.fluencyScore,
            weaknesses: s.evaluation?.topWeaknesses?.slice(0, 3) || [],
          })),
          mistakes: mistakes.slice(0, 12).map((m) => ({ pattern: m.pattern, count: m.count })),
          totalMinutes: profile?.totalSpeakingMinutes || 0,
          streak: profile?.currentStreak || 0,
        }),
      });
      const data = (await res.json()) as { report?: WeeklyReport; error?: string };
      if (!res.ok || !data.report) throw new Error(data.error || 'Report generation failed.');

      await savePlan({
        planType: 'weekly_report',
        title: data.report.title || 'Weekly Performance Report',
        content: data.report as unknown as Record<string, unknown>,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not generate weekly report.', 'error');
    } finally {
      setGeneratingReport(false);
    }
  };

  const goalMinutes = profile?.dailyGoalMinutes || 30;

  return (
    <div className="animate-fade-in space-y-8 pb-28 md:pb-14">
      <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1E110E]">
              My Progress
            </h1>
            <QuirkySticker label="Real stats" tone="sunny" size="xs" />
          </div>
          <p className="text-sm text-[#5E4742]">
            Fluency trends, interview substance, daily streaks, and recurring mistakes.
          </p>
        </div>

        <button
          onClick={() => void handleGenerateWeeklyReport()}
          disabled={generatingReport || sessions.length === 0}
          className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E110E] hover:bg-[#3A231E] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40 min-h-[44px] whitespace-nowrap shrink-0"
        >
          {generatingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileBarChart className="w-4 h-4" />}
          Weekly Report
        </button>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl sticker-card-sm bg-[#FFF5F0] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5E4742]">
            <span>Streak</span>
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#FFE2DD] text-[#F15E48]">
              <Flame className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#1E110E]">
            {profile?.currentStreak || 0}<span className="text-sm font-normal text-[#5E4742]">d</span>
          </div>
        </div>
        <div className="rounded-3xl sticker-card-sm bg-[#FFF5F0] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5E4742]">
            <span>Best Streak</span>
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#FFE2DD] text-[#1E110E]">
              <Trophy className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#1E110E]">
            {profile?.bestStreak || 0}<span className="text-sm font-normal text-[#5E4742]">d</span>
          </div>
        </div>
        <div className="rounded-3xl sticker-card-sm bg-[#FFF5F0] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5E4742]">
            <span>Practice</span>
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#9CFF57] text-[#1E110E]">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#1E110E]">
            {Math.round(profile?.totalSpeakingMinutes || 0)}<span className="text-sm font-normal text-[#5E4742]">m</span>
          </div>
        </div>
        <div className="rounded-3xl sticker-card-sm bg-[#FFF5F0] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5E4742]">
            <span>Sessions</span>
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#FFE0EF] text-[#1E110E]">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#1E110E]">
            {sessions.length}
          </div>
        </div>
      </section>

      {latestWeeklyReport && (
        <section className="rounded-3xl sticker-card bg-[#FFF5F0] border-l-4 border-l-[#1E110E] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#1E110E]">{latestWeeklyReport.title}</h2>
            <QuirkySticker label={latestWeeklyReport.periodLabel || 'Weekly'} tone="violet" size="xs" />
          </div>
          <p className="text-sm text-[#5E4742] leading-relaxed max-w-prose">
            {latestWeeklyReport.executiveSummary}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#5E4742] pt-1">
            <div className="rounded-2xl bg-[#9CFF57] p-3.5 text-[#1E110E]">
              <span className="font-semibold text-[#1E110E]">English Trend:</span> {latestWeeklyReport.englishTrend}
            </div>
            <div className="rounded-2xl bg-[#FFE0EF] p-3.5 text-[#1E110E]">
              <span className="font-semibold text-[#1E110E]">Interview Trend:</span> {latestWeeklyReport.interviewTrend}
            </div>
          </div>
          {latestWeeklyReport.nextWeekPlan?.length > 0 && (
            <div className="pt-1">
              <div className="text-xs font-semibold text-[#1E110E] mb-1.5">Next Week Plan</div>
              <ul className="space-y-1 text-xs text-[#5E4742] list-disc pl-4">
                {latestWeeklyReport.nextWeekPlan.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#1E110E]">
              English &amp; Interview Scores
            </h2>
            <p className="text-xs text-[#5E4742]">Honest evaluation trend across sessions (0–100).</p>
          </div>
          {trendData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E110E22" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5E4742' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#5E4742' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="english" name="English" stroke="#58A81E" strokeWidth={2.5} dot={{ r: 3.5 }} />
                  <Line type="monotone" dataKey="interview" name="Interview" stroke="#F15E48" strokeWidth={2.5} dot={{ r: 3.5 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-sm text-[#5E4742]/70">
              Complete a session to unlock your score trend.
            </div>
          )}
        </div>

        <div className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#1E110E]">Speaking Minutes</h2>
              <p className="text-xs text-[#5E4742] font-mono tabular-nums">
                {totalRangeMinutes} min in last {range === 'week' ? '7' : '28'} days
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[#1E110E]/20 bg-[#FFE0EF] p-0.5 text-xs">
              <button
                onClick={() => setRange('week')}
                className={`px-3 py-1 rounded-lg font-semibold ${range === 'week' ? 'bg-white text-[#1E110E] shadow-xs' : 'text-[#5E4742]'}`}
              >
                7d
              </button>
              <button
                onClick={() => setRange('month')}
                className={`px-3 py-1 rounded-lg font-semibold ${range === 'month' ? 'bg-white text-[#1E110E] shadow-xs' : 'text-[#5E4742]'}`}
              >
                28d
              </button>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E110E22" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#5E4742' }} />
                <YAxis tick={{ fontSize: 11, fill: '#5E4742' }} />
                <Tooltip />
                <Bar dataKey="minutes" name="Minutes" fill="#F15E48" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {trendData.length > 0 && (
        <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#1E110E]">Language Skill Trends</h2>
            <p className="text-xs text-[#5E4742]">Grammar, vocabulary, and fluency progression.</p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E110E22" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5E4742' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#5E4742' }} />
                <Tooltip />
                <Line type="monotone" dataKey="grammar" name="Grammar" stroke="#F15E48" strokeWidth={2.5} connectNulls />
                <Line type="monotone" dataKey="vocabulary" name="Vocabulary" stroke="#F15E48" strokeWidth={2.5} connectNulls />
                <Line type="monotone" dataKey="fluency" name="Fluency" stroke="#58A81E" strokeWidth={2.5} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#1E110E]">28-Day Consistency</h2>
            <p className="text-xs text-[#5E4742]">
              Lime = {goalMinutes}m hit · Pink = practiced · Blush = rest day.
            </p>
          </div>
          <QuirkySticker label="Streak tracker" tone="mint" size="xs" />
        </div>
        <div className="grid grid-cols-7 gap-2">
          {calendarDays.map((d) => {
            const bg = d.goalReached
              ? 'bg-[#9CFF57] text-[#1E110E] border-[#1E110E]'
              : d.minutes > 0
              ? 'bg-[#FFA4D3] text-[#1E110E] border-[#F15E48]/20'
              : 'bg-[#FFE0EF] text-[#5E4742]/60 border-[#1E110E]/20';
            return (
              <div
                key={d.key}
                title={`${d.key}: ${d.minutes.toFixed(1)} min`}
                className={`rounded-2xl border p-2 sm:p-3 flex flex-col items-center justify-center ${bg} ${
                  d.isToday ? 'ring-2 ring-[#F15E48] ring-offset-2' : ''
                }`}
              >
                <span className="font-mono text-xs font-bold tabular-nums">{d.dayNum}</span>
                <span className="font-mono text-[10px] tabular-nums mt-0.5 opacity-85">
                  {d.minutes > 0 ? `${Math.round(d.minutes)}m` : '—'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#1E110E]">Recurring Mistakes</h2>
            <QuirkySticker label="Watchlist" tone="coral" size="xs" />
          </div>
          {mistakes.length === 0 ? (
            <p className="text-xs text-[#5E4742]">No recurring mistakes logged yet.</p>
          ) : (
            <div className="divide-y divide-[#1E110E]/15">
              {mistakes.map((m) => (
                <div key={m.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-[#1E110E]">{m.pattern}</p>
                    {m.correction && <p className="text-xs font-medium text-[#1E110E]">Fix: {m.correction}</p>}
                    <p className="text-[11px] font-mono tabular-nums text-[#5E4742]">
                      {m.count}x {m.lastSeenDate ? `· ${m.lastSeenDate}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => void deleteMistake(m.id)}
                    className="p-1.5 text-[#5E4742] hover:text-[#F15E48] rounded-lg min-w-[32px] min-h-[32px] flex items-center justify-center shrink-0"
                    aria-label="Remove mistake"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-[#1E110E]">Session History</h2>
          {sessions.length === 0 ? (
            <p className="text-xs text-[#5E4742]">No completed sessions yet.</p>
          ) : (
            <div className="divide-y divide-[#1E110E]/15">
              {sessions.map((s) => (
                <div key={s.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <button onClick={() => onOpenReport(s.id)} className="text-left min-w-0 flex-1 group">
                    <div className="text-sm font-semibold text-[#1E110E] group-hover:text-[#F15E48] truncate transition-colors">
                      {s.title}
                    </div>
                    <div className="text-xs text-[#5E4742] mt-0.5 font-mono tabular-nums">
                      {s.dateKey} · <span className="capitalize font-sans">{s.mode}</span> · {Math.round(s.durationSeconds / 60)}m
                      {' '}· Eng {s.englishScore}
                      {typeof s.interviewScore === 'number' ? ` · Int ${s.interviewScore}` : ''}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onOpenReport(s.id)}
                      className="p-2 text-[#5E4742] hover:text-[#F15E48] rounded-lg min-w-[36px] min-h-[36px] flex items-center justify-center"
                      aria-label="Open evaluation report"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => void deleteSession(s.id)}
                      className="p-2 text-[#5E4742] hover:text-[#F15E48] rounded-lg min-w-[36px] min-h-[36px] flex items-center justify-center"
                      aria-label="Delete session"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
