import React, { useState } from 'react';
import { MessageSquare, Compass, Mic, Clock, ArrowRight } from 'lucide-react';
import { DAILY_CHALLENGES } from '../lib/challenges';
import { QuirkySticker, type StickerTone } from '../components/QuirkySticker';
import type { SessionMode } from '../types';

interface PracticeViewProps {
  onLaunchSession: (config: {
    mode: SessionMode;
    category?: string;
    title: string;
    challengePrompt?: string;
  }) => void;
}

const ENGLISH_TOPICS: Array<{
  title: string;
  prompt: string;
  tag: string;
  tone: StickerTone;
}> = [
  { title: 'Daily Life & Routines', prompt: 'Talk naturally about how your week went and one habit you are trying to build.', tag: 'Casual', tone: 'sunny' },
  { title: 'College & Campus Life', prompt: 'Discuss a project, course, or team experience from college and what it taught you.', tag: 'Story', tone: 'pink' },
  { title: 'Business & Startups', prompt: 'Share a company or product you admire and explain why customers keep choosing it.', tag: 'Strategy', tone: 'mint' },
  { title: 'Current Affairs', prompt: 'Pick a major global or tech trend this year and share your honest perspective.', tag: 'Opinion', tone: 'coral' },
  { title: 'Books & Movies', prompt: 'Describe a book or film that changed how you think about people or decisions.', tag: 'Culture', tone: 'sky' },
  { title: 'Professional Situations', prompt: 'Practice explaining a complex update or disagreement to a senior manager.', tag: 'Work', tone: 'violet' },
];

const CHALLENGE_TAGS: Array<{ label: string; tone: StickerTone }> = [
  { label: 'Hot Take', tone: 'coral' },
  { label: 'Clarity', tone: 'mint' },
  { label: 'Pitch', tone: 'pink' },
  { label: '60s Sprint', tone: 'sunny' },
  { label: 'Debate', tone: 'violet' },
  { label: 'Group Disc.', tone: 'sky' },
  { label: 'Case Study', tone: 'coral' },
  { label: 'Storytelling', tone: 'mint' },
];

export const PracticeView: React.FC<PracticeViewProps> = ({ onLaunchSession }) => {
  const [subTab, setSubTab] = useState<'english' | 'challenge' | 'free'>('english');

  return (
    <div className="animate-fade-in space-y-8 pb-28 md:pb-14">
      <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1E110E]">
            Practice <span className="text-[#58A81E]">Studio</span>
          </h1>
          <QuirkySticker label="Speak daily" tone="mint" size="xs" />
        </div>
        <p className="text-sm text-[#5E4742] max-w-2xl leading-relaxed">
          Build confident spoken English with everyday conversations, timed 60-second drills, or unscripted free talk.
        </p>

        {/* Clean Segmented Switcher */}
        <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-[#FFE0EF] border border-[#1E110E]/20 p-1">
          {(
            [
              { id: 'english', label: 'Everyday English' },
              { id: 'challenge', label: 'Challenges' },
              { id: 'free', label: 'Free Talk' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors min-h-[38px] whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-white text-[#1E110E] border-2 border-[#1E110E] shadow-[2px_2px_0px_#1E110E]'
                  : 'text-[#5E4742] hover:text-[#1E110E]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {subTab === 'english' && (
        <section className="space-y-6">
          <div className="rounded-3xl sticker-card bg-[#FFF5F0] border-l-4 border-l-[#9CFF57] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 text-[#1E110E]">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#9CFF57] text-[#1E110E]">
                  <MessageSquare className="w-4 h-4" />
                </span>
                <h2 className="font-display text-lg font-bold">
                  Everyday English Conversation
                </h2>
              </div>
              <p className="text-sm text-[#5E4742] max-w-xl leading-relaxed">
                Speak freely without mid-sentence interruptions. Natural corrections and sharper vocabulary come after you finish.
              </p>
            </div>
            <button
              onClick={() =>
                onLaunchSession({
                  mode: 'english',
                  title: 'Everyday English Conversation',
                })
              }
              className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#9CFF57] hover:bg-[#86EA40] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-[#1E110E] min-h-[46px] whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              Start Speaking
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ENGLISH_TOPICS.map((topic) => (
              <button
                key={topic.title}
                onClick={() =>
                  onLaunchSession({
                    mode: 'english',
                    title: topic.title,
                    challengePrompt: topic.prompt,
                  })
                }
                className="text-left rounded-3xl sticker-card bg-[#FFF5F0] p-5 flex flex-col justify-between gap-3 hover:border-[#F15E48]/35 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#1E110E]">
                    {topic.title}
                  </h3>
                  <QuirkySticker label={topic.tag} tone={topic.tone} size="xs" />
                </div>
                <p className="text-xs text-[#5E4742] leading-relaxed">{topic.prompt}</p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F15E48]">
                  Start topic <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {subTab === 'challenge' && (
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-[#5E4742]">
            <Compass className="w-4 h-4 text-[#F15E48]" />
            Timed speaking drills evaluated on clarity, structure, logic, vocabulary, and delivery.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {DAILY_CHALLENGES.map((ch, idx) => {
              const badge = CHALLENGE_TAGS[idx % CHALLENGE_TAGS.length];
              return (
                <div
                  key={ch.id}
                  className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <QuirkySticker label={badge.label} tone={badge.tone} size="xs" />
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-[#5E4742]">
                        <Clock className="w-3.5 h-3.5" />
                        {ch.durationSec}s
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#1E110E]">
                      {ch.title}
                    </h3>
                    <p className="text-sm text-[#5E4742] leading-relaxed">{ch.prompt}</p>
                    <p className="text-xs text-[#5E4742]/80 pt-1">
                      Evaluated on: {ch.criteria.join(' · ')}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      onLaunchSession({
                        mode: 'challenge',
                        category: ch.type,
                        title: ch.title,
                        challengePrompt: ch.prompt,
                      })
                    }
                    className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F15E48] hover:bg-[#D94B36] px-4 py-2.5 text-xs font-semibold text-white min-h-[44px]"
                  >
                    <Mic className="w-4 h-4" />
                    Attempt Challenge
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {subTab === 'free' && (
        <section className="rounded-3xl sticker-card bg-[#FFF5F0] border-l-4 border-l-[#F15E48] p-8 max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <QuirkySticker label="No rules" tone="pink" size="xs" />
            <QuirkySticker label="Unscripted" tone="violet" size="xs" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1E110E]">
              Free <span className="text-[#F15E48]">Conversation</span>
            </h2>
            <p className="text-sm text-[#5E4742] leading-relaxed">
              Ask anything, brainstorm ideas, debate movies, or practice thinking out loud—with no forced interview format or grammar interruptions.
            </p>
          </div>
          <button
            onClick={() =>
              onLaunchSession({
                mode: 'free',
                title: 'Free Conversation',
              })
            }
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E110E] hover:bg-[#3A231E] px-6 py-3 text-xs font-semibold text-white min-h-[46px]"
          >
            <Mic className="w-4 h-4" />
            Open Free Conversation
          </button>
        </section>
      )}
    </div>
  );
};
