import React from 'react';
import { ArrowLeft, CheckCircle2, AlertCircle, BookOpen, Compass, ArrowRight } from 'lucide-react';
import { QuirkySticker, type StickerTone } from './QuirkySticker';
import type { EvaluationReport, PracticeSessionRecord } from '../types';

interface EvaluationReportViewProps {
  session?: PracticeSessionRecord | null;
  report: EvaluationReport;
  title: string;
  mode: string;
  durationSeconds: number;
  onClose: () => void;
  onStartNext?: () => void;
}

const ScoreBar: React.FC<{ label: string; score: number; note?: string }> = ({ label, score, note }) => {
  const clamped = Math.min(100, Math.max(0, Math.round(score || 0)));
  const color =
    clamped >= 80 ? 'bg-[#58A81E]' : clamped >= 60 ? 'bg-[#9CFF57]' : 'bg-[#F15E48]';
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-[#1E110E]">{label}</span>
        <span className="font-mono text-sm font-bold tabular-nums text-[#1E110E]">{clamped}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-[#FFE0EF] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${color}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {note && <p className="text-xs text-[#5E4742] leading-relaxed">{note}</p>}
    </div>
  );
};

function getVerdict(score: number): { label: string; tone: StickerTone } {
  if (score >= 85) return { label: 'Standout', tone: 'mint' };
  if (score >= 70) return { label: 'Strong', tone: 'sunny' };
  if (score >= 55) return { label: 'Building', tone: 'violet' };
  return { label: 'Keep going', tone: 'coral' };
}

export const EvaluationReportView: React.FC<EvaluationReportViewProps> = ({
  report,
  title,
  mode,
  durationSeconds,
  onClose,
  onStartNext,
}) => {
  const eng = report.english;
  const intv = report.interview;
  const mins = Math.floor(durationSeconds / 60);
  const secs = Math.round(durationSeconds % 60);
  const verdict = getVerdict(Math.round(eng.overallScore || 0));

  return (
    <div className="animate-fade-in space-y-6 pb-24">
      {/* Header Card */}
      <div className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
        <div className="space-y-3">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-1.5 text-xs font-semibold text-[#1E110E] hover:bg-[#FFE0EF]/60 transition-colors min-h-[36px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#1E110E] text-balance">
              {title}
            </h1>
            <QuirkySticker label={verdict.label} tone={verdict.tone} size="xs" />
          </div>
          <p className="text-xs text-[#5E4742]">
            <span className="capitalize">{mode}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="font-mono tabular-nums">{mins}m {secs}s</span>
            {eng.speakingPaceWpm ? (
              <>
                <span aria-hidden="true" className="mx-2">·</span>
                <span className="font-mono tabular-nums">{eng.speakingPaceWpm} WPM</span>
              </>
            ) : null}
          </p>
        </div>

        {onStartNext && (
          <button
            onClick={onStartNext}
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F15E48] hover:bg-[#D94B36] px-6 py-3 text-xs font-semibold text-white min-h-[44px] whitespace-nowrap shrink-0"
          >
            Practice Again
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Executive Summary + Separate Primary Scores */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-3xl sticker-card bg-[#FFF5F0] p-6">
          <div className="text-xs font-semibold text-[#5E4742]">
            Coach Summary
          </div>
          <p className="mt-2.5 text-sm sm:text-base text-[#1E110E] leading-relaxed max-w-prose">
            {report.summary}
          </p>
          {report.limitationsNote && (
            <p className="mt-4 pt-3 border-t border-[#1E110E]/20 text-xs text-[#5E4742]">
              Measurement note: {report.limitationsNote}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
          <div className="rounded-3xl bg-[#9CFF57] p-5 text-[#1E110E]">
            <div className="text-xs font-semibold text-[#1E110E]">
              English Communication
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-mono text-4xl font-bold tabular-nums leading-none">
                {Math.round(eng.overallScore || 0)}
              </span>
              <span className="font-mono text-sm text-[#1E110E]/70">/100</span>
            </div>
          </div>

          {intv && (
            <div className="rounded-3xl bg-[#FFE0EF] p-5 text-[#1E110E]">
              <div className="text-xs font-semibold text-[#1E110E]">
                Interview Performance
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-mono text-4xl font-bold tabular-nums leading-none">
                  {Math.round(intv.overallScore || 0)}
                </span>
                <span className="font-mono text-sm text-[#1E110E]/70">/100</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Separate Breakdowns */}
      <div className={`grid grid-cols-1 ${intv ? 'lg:grid-cols-2' : ''} gap-5`}>
        <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-[#1E110E]/20">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1E110E]">
                English Evaluation
              </h2>
              <p className="text-xs text-[#5E4742] mt-0.5">
                Language mechanics, clarity, and delivery discipline.
              </p>
            </div>
            <QuirkySticker label="Fluency" tone="mint" size="xs" />
          </div>
          <div className="space-y-4">
            <ScoreBar label="Grammar" score={eng.grammar} note={eng.explanations?.grammar} />
            <ScoreBar label="Vocabulary" score={eng.vocabulary} note={eng.explanations?.vocabulary} />
            <ScoreBar label="Sentence Formation" score={eng.sentenceFormation} note={eng.explanations?.sentenceFormation} />
            <ScoreBar label="Fluency" score={eng.fluency} note={eng.explanations?.fluency} />
            <ScoreBar label="Clarity" score={eng.clarity} note={eng.explanations?.clarity} />
            <ScoreBar label="Repetition Control" score={eng.repetitionControl} />
            <ScoreBar label="Filler Word Control" score={eng.fillerWordControl} />
          </div>

          <div className="pt-4 border-t border-[#1E110E]/20 space-y-2 text-xs text-[#5E4742]">
            <p><strong className="text-[#1E110E]">Speaking Pace:</strong> {eng.paceNote}</p>
            <p><strong className="text-[#1E110E]">Pronunciation:</strong> {eng.pronunciationNote}</p>
            {eng.fillerWordsDetected && eng.fillerWordsDetected.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center gap-1.5">
                <strong className="text-[#1E110E]">Detected Fillers:</strong>
                {eng.fillerWordsDetected.map((f, idx) => (
                  <span
                    key={`${f.word}-${idx}`}
                    className="rounded-md bg-[#FFE2DD] px-2 py-0.5 font-mono text-[11px] font-medium text-[#B3321F]"
                  >
                    &ldquo;{f.word}&rdquo; ×{f.count}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {intv && (
          <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-[#1E110E]/20">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1E110E]">
                  Interview Evaluation
                </h2>
                <p className="text-xs text-[#5E4742] mt-0.5">
                  Content substance, structure, and commercial rigor.
                </p>
              </div>
              <QuirkySticker label="Substance" tone="violet" size="xs" />
            </div>
            <div className="space-y-4">
              <ScoreBar label="Relevance" score={intv.relevance} note={intv.explanations?.relevance} />
              <ScoreBar label="Answer Structure" score={intv.answerStructure} note={intv.explanations?.answerStructure} />
              <ScoreBar label="Logical Thinking" score={intv.logicalThinking} note={intv.explanations?.logicalThinking} />
              <ScoreBar label="Business Understanding" score={intv.businessUnderstanding} note={intv.explanations?.businessUnderstanding} />
              <ScoreBar label="Role-Specific Knowledge" score={intv.roleKnowledge} />
              <ScoreBar label="Problem-Solving" score={intv.problemSolving} />
              <ScoreBar label="Use of Examples" score={intv.useOfExamples} />
              <ScoreBar label="Measurable Achievements" score={intv.measurableAchievements} note={intv.explanations?.measurableAchievements} />
              <ScoreBar label="Conciseness" score={intv.conciseness} />
              <ScoreBar label="Handling Follow-Ups" score={intv.handlingFollowUps} />
            </div>
          </section>
        )}
      </div>

      {/* Top Strengths & Weaknesses */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-3xl sticker-card bg-[#FFF5F0] border-t-4 border-t-[#9CFF57] p-6">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E110E]/20">
            <div className="flex items-center gap-2 text-[#1E110E]">
              <CheckCircle2 className="w-4 h-4 text-[#58A81E]" />
              <h2 className="font-display text-base font-bold">
                Top Strengths
              </h2>
            </div>
            <QuirkySticker label="Keep doing" tone="mint" size="xs" />
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-[#1E110E]">
            {(report.topStrengths || []).slice(0, 5).map((item, i) => (
              <li key={i} className="flex gap-3 items-start">
                <span className="font-mono text-xs font-bold rounded-md bg-[#9CFF57] text-[#1E110E] px-1.5 py-0.5 tabular-nums shrink-0 leading-none mt-0.5">
                  0{i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl sticker-card bg-[#FFF5F0] border-t-4 border-t-[#F15E48] p-6">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E110E]/20">
            <div className="flex items-center gap-2 text-[#1E110E]">
              <AlertCircle className="w-4 h-4 text-[#F15E48]" />
              <h2 className="font-display text-base font-bold">
                Top Weaknesses
              </h2>
            </div>
            <QuirkySticker label="Fix first" tone="coral" size="xs" />
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-[#1E110E]">
            {(report.topWeaknesses || []).slice(0, 5).map((item, i) => (
              <li key={i} className="flex gap-3 items-start">
                <span className="font-mono text-xs font-bold rounded-md bg-[#FFE2DD] text-[#B3321F] px-1.5 py-0.5 tabular-nums shrink-0 leading-none mt-0.5">
                  0{i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Sentence Corrections */}
      {report.sentenceCorrections && report.sentenceCorrections.length > 0 && (
        <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-[#1E110E]/20">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1E110E]">
                Sentence Upgrades
              </h2>
              <p className="text-xs text-[#5E4742] mt-0.5">
                Direct improvements grounded in your transcript.
              </p>
            </div>
            <QuirkySticker label="Before → After" tone="coral" size="xs" />
          </div>
          <div className="mt-4 divide-y divide-[#1E110E]/15">
            {report.sentenceCorrections.map((sc, i) => (
              <div key={i} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                <p className="text-sm text-[#5E4742] line-through">{sc.original}</p>
                <p className="text-sm font-semibold text-[#1E110E]">{sc.improved}</p>
                <p className="text-xs text-[#5E4742]">{sc.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Better Vocabulary + Answer Frameworks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {report.vocabularyAlternatives && report.vocabularyAlternatives.length > 0 && (
          <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E110E]/20">
              <div className="flex items-center gap-2 text-[#1E110E]">
                <BookOpen className="w-4 h-4 text-[#F15E48]" />
                <h2 className="font-display text-base font-bold">
                  Vocabulary Upgrades
                </h2>
              </div>
              <QuirkySticker label="Level up" tone="pink" size="xs" />
            </div>
            <div className="mt-4 divide-y divide-[#1E110E]/15">
              {report.vocabularyAlternatives.map((v, i) => (
                <div key={i} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline gap-2 text-sm">
                    <span className="text-[#5E4742]">{v.basic}</span>
                    <span className="font-semibold text-[#F15E48]">→</span>
                    <span className="font-semibold text-[#1E110E]">
                      {v.better}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#5E4742]">{v.contextExample}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {report.recommendedFrameworks && report.recommendedFrameworks.length > 0 && (
          <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E110E]/20">
              <div className="flex items-center gap-2 text-[#1E110E]">
                <Compass className="w-4 h-4 text-[#F15E48]" />
                <h2 className="font-display text-base font-bold">
                  Recommended Frameworks
                </h2>
              </div>
              <QuirkySticker label="Playbook" tone="sky" size="xs" />
            </div>
            <div className="mt-4 space-y-4">
              {report.recommendedFrameworks.map((fw, i) => (
                <div key={i} className="space-y-1">
                  <div className="text-sm font-semibold text-[#1E110E]">{fw.name}</div>
                  <div className="text-xs font-medium text-[#1E110E]">
                    {fw.whenToUse}
                  </div>
                  <p className="text-sm text-[#5E4742] leading-relaxed">{fw.howToApply}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Tomorrow's Focus */}
      {report.tomorrowFocus && report.tomorrowFocus.length > 0 && (
        <section className="rounded-3xl bg-[#1E110E] text-white p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold tracking-tight">
              Practice <span className="text-[#9CFF57]">tomorrow</span>
            </h2>
            <QuirkySticker label="Next focus" tone="mint" size="xs" />
          </div>
          <ul className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-white/95">
            {report.tomorrowFocus.map((item, i) => (
              <li
                key={i}
                className="flex gap-3 items-start rounded-2xl border border-white/15 bg-white/[0.06] p-4"
              >
                <span className="font-mono text-xs font-bold text-[#58A81E] pt-0.5 tabular-nums shrink-0">
                  0{i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
