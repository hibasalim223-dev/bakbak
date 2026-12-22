import React, { useState } from 'react';
import {
  FileText,
  Upload,
  Scale,
  ListChecks,
  Mic,
  Loader2,
  Trash2,
  CheckCircle2,
  Shuffle,
  Check,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QuirkySticker } from '../components/QuirkySticker';
import {
  INTERVIEW_CATEGORIES,
  type InterviewCategory,
  type InterviewDifficulty,
  type ResumeAnalysis,
  type JobDescriptionAnalysis,
  type ResumeJDComparison,
  type InterviewPlan,
} from '../types';

interface InterviewViewProps {
  onLaunchInterview: (config: {
    category: InterviewCategory;
    difficulty: InterviewDifficulty;
    mixedArenas?: string[];
    title: string;
    companyInfo?: string;
  }) => void;
}

const SINGLE_ARENAS = INTERVIEW_CATEGORIES.filter((c) => c !== 'Mixed Interview');

const CLASSIC_HR_SAMPLES = [
  'What is the most difficult thing you have ever faced?',
  'Tell me about a time you failed & what changed.',
  'Describe a conflict with a teammate or manager.',
  'What is your biggest weakness (honestly)?',
  'Why should we hire you over other candidates?',
  'Proudest achievement with measurable impact.',
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma !== -1 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const InterviewView: React.FC<InterviewViewProps> = ({ onLaunchInterview }) => {
  const {
    resumeDoc,
    jdDoc,
    comparisonDoc,
    saveUserDocument,
    deleteUserDocument,
    buildHistoryContext,
    savePlan,
    plans,
    notify,
  } = useApp();

  const [category, setCategory] = useState<InterviewCategory>('Behavioural Interview');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('medium');
  const [selectedMix, setSelectedMix] = useState<string[]>([
    'HR Interview',
    'Behavioural Interview',
    'Case-Based',
    'Situational',
    'Business Analyst',
  ]);
  const [resumeText, setResumeText] = useState('');
  const [jdText, setJdText] = useState('');
  const [companyInfo, setCompanyInfo] = useState('');
  const [analyzingResume, setAnalyzingResume] = useState(false);
  const [analyzingJD, setAnalyzingJD] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [activePlan, setActivePlan] = useState<InterviewPlan | null>(
    () => (plans.find((p) => p.planType === 'interview_plan')?.content as InterviewPlan) || null
  );

  const resumeAnalysis = resumeDoc?.analysis as ResumeAnalysis | undefined;
  const jdAnalysis = jdDoc?.analysis as JobDescriptionAnalysis | undefined;
  const comparison = comparisonDoc?.analysis as ResumeJDComparison | undefined;

  const isMixedActive = category === 'Mixed Interview';

  const toggleMixArena = (arena: string) => {
    setCategory('Mixed Interview');
    setSelectedMix((prev) => {
      if (prev.includes(arena)) {
        if (prev.length <= 2) {
          notify('Pick at least 2 arenas for a Mixed Interview.', 'info');
          return prev;
        }
        return prev.filter((a) => a !== arena);
      }
      return [...prev, arena];
    });
  };

  const handleLaunch = (forcedCategory?: InterviewCategory) => {
    const activeCat = forcedCategory || category;
    const isMix = activeCat === 'Mixed Interview';
    onLaunchInterview({
      category: activeCat,
      difficulty,
      mixedArenas: isMix ? selectedMix : undefined,
      title: isMix
        ? `Mixed Arena (${selectedMix.length} Tracks)`
        : `${activeCat.replace(/\s+Interview$/i, '')} Mock Interview`,
      companyInfo: companyInfo.trim() || jdDoc?.companyInfo || undefined,
    });
  };

  const handleResumeUpload = async (file?: File) => {
    if (!file && !resumeText.trim()) {
      notify('Upload a PDF resume or paste your resume text first.', 'info');
      return;
    }
    setAnalyzingResume(true);
    try {
      const payload: Record<string, string> = {};
      if (file) {
        if (file.type === 'application/pdf') {
          payload.pdfBase64 = await readFileAsBase64(file);
          payload.fileName = file.name;
        } else {
          payload.text = await file.text();
          payload.fileName = file.name;
        }
      } else {
        payload.text = resumeText.trim();
        payload.fileName = 'Pasted Resume';
      }

      const res = await fetch('/api/tools/analyse-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { data?: ResumeAnalysis; error?: string };
      if (!res.ok || !data.data) throw new Error(data.error || 'Resume analysis failed.');

      await saveUserDocument({
        docType: 'resume',
        title: data.data.candidateName ? `${data.data.candidateName} — Resume` : payload.fileName || 'Candidate Resume',
        fileName: payload.fileName,
        rawTextPreview: resumeText.slice(0, 5000),
        analysis: data.data as unknown as Record<string, unknown>,
      });
      setResumeText('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Resume analysis error.', 'error');
    } finally {
      setAnalyzingResume(false);
    }
  };

  const handleJDUpload = async (file?: File) => {
    if (!file && !jdText.trim()) {
      notify('Upload a PDF job description or paste the JD text first.', 'info');
      return;
    }
    setAnalyzingJD(true);
    try {
      const payload: Record<string, string> = { companyInfo: companyInfo.trim() };
      if (file) {
        if (file.type === 'application/pdf') {
          payload.pdfBase64 = await readFileAsBase64(file);
          payload.fileName = file.name;
        } else {
          payload.text = await file.text();
          payload.fileName = file.name;
        }
      } else {
        payload.text = jdText.trim();
        payload.fileName = 'Pasted Job Description';
      }

      const res = await fetch('/api/tools/analyse-jd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { data?: JobDescriptionAnalysis; error?: string };
      if (!res.ok || !data.data) throw new Error(data.error || 'JD analysis failed.');

      await saveUserDocument({
        docType: 'jd',
        title: data.data.roleTitle || 'Target Job Description',
        fileName: payload.fileName,
        companyInfo: companyInfo.trim(),
        rawTextPreview: jdText.slice(0, 5000),
        analysis: data.data as unknown as Record<string, unknown>,
      });
      setJdText('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'JD analysis error.', 'error');
    } finally {
      setAnalyzingJD(false);
    }
  };

  const handleCompare = async () => {
    if (!resumeAnalysis || !jdAnalysis) {
      notify('Analyze both your resume and job description first.', 'info');
      return;
    }
    setComparing(true);
    try {
      const res = await fetch('/api/tools/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeAnalysis,
          jdAnalysis,
          companyInfo: companyInfo.trim() || jdDoc?.companyInfo || '',
        }),
      });
      const data = (await res.json()) as { data?: ResumeJDComparison; error?: string };
      if (!res.ok || !data.data) throw new Error(data.error || 'Comparison failed.');

      await saveUserDocument({
        docType: 'comparison',
        title: `Fit Analysis: ${jdAnalysis.roleTitle || 'Target Role'}`,
        companyInfo: companyInfo.trim(),
        analysis: data.data as unknown as Record<string, unknown>,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Comparison error.', 'error');
    } finally {
      setComparing(false);
    }
  };

  const handleGeneratePlan = async () => {
    setPlanning(true);
    try {
      const res = await fetch('/api/tools/interview-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          difficulty,
          mixedArenas: isMixedActive ? selectedMix : undefined,
          companyInfo: companyInfo.trim() || jdDoc?.companyInfo || '',
          history: buildHistoryContext(),
        }),
      });
      const data = (await res.json()) as { data?: InterviewPlan; error?: string };
      if (!res.ok || !data.data) throw new Error(data.error || 'Plan generation failed.');

      setActivePlan(data.data);
      await savePlan({
        planType: 'interview_plan',
        title: data.data.title || `${category} Plan`,
        content: data.data as unknown as Record<string, unknown>,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Plan generation error.', 'error');
    } finally {
      setPlanning(false);
    }
  };

  return (
    <div className="animate-fade-in space-y-8 pb-28 md:pb-14">
      {/* Clean Minimalist Hero Header */}
      <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <QuirkySticker label="10 tracks + Mixed Arena" tone="violet" size="xs" />
            <QuirkySticker label="Real HR & behavioural" tone="mint" size="xs" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1E110E]">
            Placement Interview <span className="text-[#F15E48]">Simulator</span>
          </h1>
          <p className="text-sm text-[#5E4742] max-w-2xl leading-relaxed">
            Pick a focused track or launch a <strong className="font-semibold text-[#1E110E]">Mixed Arena</strong> that rotates HR, behavioural, case, strategy, and domain questions back-to-back.
          </p>

          {/* Difficulty Selector: Medium vs Difficult */}
          <div className="pt-2 space-y-2">
            <div className="inline-flex items-center gap-1 rounded-full border-2 border-[#1E110E] bg-[#FFE0EF] p-1">
              <button
                type="button"
                onClick={() => setDifficulty('medium')}
                className={`px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all min-h-[36px] whitespace-nowrap ${
                  difficulty === 'medium'
                    ? 'bg-[#9CFF57] text-[#1E110E] border-[1.5px] border-[#1E110E] shadow-[2px_2px_0px_#1E110E]'
                    : 'text-[#1E110E]/75 hover:text-[#1E110E]'
                }`}
              >
                Medium
              </button>
              <button
                type="button"
                onClick={() => setDifficulty('difficult')}
                className={`px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all min-h-[36px] whitespace-nowrap ${
                  difficulty === 'difficult'
                    ? 'bg-[#1E110E] text-[#FFF5F0] border-[1.5px] border-[#1E110E] shadow-[2px_2px_0px_#F15E48]'
                    : 'text-[#1E110E]/75 hover:text-[#1E110E]'
                }`}
              >
                Difficult
              </button>
            </div>
            <p className="text-xs text-[#5E4742]">
              {difficulty === 'difficult'
                ? 'Difficult mode: AI cross-questions vague claims, tests trade-offs, and puts you in tough scenarios.'
                : 'Medium mode: Normal intermediate pace with warm guidance and gentle corrections.'}
            </p>
          </div>
        </div>

        <button
          onClick={() => handleLaunch()}
          className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F15E48] hover:bg-[#D94B36] px-6 py-3.5 text-sm font-semibold text-white min-h-[48px] whitespace-nowrap shrink-0"
        >
          <Mic className="w-4 h-4" />
          {isMixedActive
            ? `Start ${difficulty === 'difficult' ? 'Difficult' : 'Medium'} Mixed`
            : `Start ${difficulty === 'difficult' ? 'Difficult' : 'Medium'} Interview`}
        </button>
      </section>

      {/* Choose Your Arena: 10 Single Tracks + Dedicated Mixed Arena Panel */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E110E]/20">
            <h2 className="font-display text-lg font-bold text-[#1E110E]">
              Choose Your Arena
            </h2>
            <QuirkySticker label="10 tracks" tone="coral" size="xs" />
          </div>

          <div className="flex flex-wrap gap-2">
            {SINGLE_ARENAS.map((cat) => {
              const active = cat === category;
              return (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap border ${
                    active
                      ? 'bg-[#1E110E] border-[#1E110E] text-white'
                      : 'bg-[#FFE0EF] border-[#1E110E]/20 text-[#1E110E] hover:border-[#F15E48]/40 hover:bg-[#FFE0EF]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Classic HR / Behavioural Question Coverage Preview */}
          <div className="pt-4 border-t border-[#1E110E]/20 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E110E]">
              <Sparkles className="w-3.5 h-3.5" />
              Classic HR &amp; Behavioural Questions Built In
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CLASSIC_HR_SAMPLES.map((q) => (
                <span
                  key={q}
                  className="rounded-lg bg-[#FFE0EF] border border-[#1E110E]/20 px-2.5 py-1.5 text-[11px] font-medium text-[#5E4742]"
                >
                  &ldquo;{q}&rdquo;
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Dedicated Mixed Arena Panel */}
        <div
          className={`lg:col-span-5 rounded-3xl sticker-card bg-[#FFF5F0] p-6 flex flex-col justify-between gap-4 border-l-4 transition-colors ${
            isMixedActive ? 'border-l-[#1E110E]' : 'border-l-[#F15E48]'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => setCategory('Mixed Interview')}
                className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#1E110E] text-left"
              >
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#FFE0EF] text-[#F15E48]">
                  <Shuffle className="w-4 h-4" />
                </span>
                <span>Mixed Arena</span>
              </button>
              <QuirkySticker
                label={isMixedActive ? 'Active' : 'Custom mix'}
                tone={isMixedActive ? 'mint' : 'pink'}
                size="xs"
              />
            </div>

            <p className="text-xs text-[#5E4742] leading-relaxed">
              The interviewer shifts angles every 1–2 questions across your chosen arenas. Toggle tracks below to customize your mix:
            </p>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {SINGLE_ARENAS.map((arena) => {
                const picked = selectedMix.includes(arena);
                return (
                  <button
                    key={arena}
                    onClick={() => toggleMixArena(arena)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors min-h-[32px] border ${
                      picked
                        ? 'bg-[#FFE0EF] border-[#F15E48]/30 text-[#1E110E]'
                        : 'bg-[#FFE0EF] border-[#1E110E]/20 text-[#5E4742] hover:text-[#1E110E]'
                    }`}
                  >
                    {picked && <Check className="w-3 h-3" />}
                    <span>{arena.replace(' Interview', '')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={() => handleLaunch('Mixed Interview')}
            className="sticker-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E110E] hover:bg-[#3A231E] py-3 text-xs font-semibold text-white min-h-[46px]"
          >
            <Shuffle className="w-4 h-4" />
            Launch Mixed Arena ({selectedMix.length} tracks)
          </button>
        </div>
      </section>

      {/* Resume + JD Upload Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-[#FFE2DD] text-[#1E110E]">
                <FileText className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-[#1E110E]">
                  Resume
                </h2>
                <p className="text-xs text-[#5E4742]">PDF or plain text</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <QuirkySticker label="Your profile" tone="sunny" size="xs" />
              {resumeDoc && (
                <button
                  onClick={() => void deleteUserDocument(resumeDoc.id)}
                  className="p-2 text-[#5E4742] hover:text-[#F15E48] rounded-lg min-w-[36px] min-h-[36px] flex items-center justify-center"
                  aria-label="Delete resume"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {resumeAnalysis ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E110E]">
                <CheckCircle2 className="w-4 h-4 text-[#58A81E]" />
                {resumeDoc?.title}
              </div>
              <p className="text-xs text-[#5E4742] leading-relaxed">{resumeAnalysis.summary}</p>
              {resumeAnalysis.skills?.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-[#1E110E]">Detected Skills</div>
                  <p className="text-xs text-[#5E4742] mt-1">{resumeAnalysis.skills.slice(0, 12).join(' · ')}</p>
                </div>
              )}
              {resumeAnalysis.interviewProbingTopics?.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-[#1E110E]">Recruiter Probes</div>
                  <ul className="mt-1 space-y-1 text-xs text-[#5E4742] list-disc pl-4">
                    {resumeAnalysis.interviewProbingTopics.slice(0, 4).map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <>
              <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#1E110E]/45 bg-[#FFE0EF] p-5 text-center cursor-pointer hover:bg-[#FFE2DD]/40 hover:border-[#F15E48] transition-colors">
                <Upload className="w-5 h-5 text-[#1E110E]" />
                <span className="mt-2 text-xs font-semibold text-[#1E110E]">Upload PDF Resume</span>
                <span className="text-[11px] text-[#5E4742] mt-0.5">Analyzed securely server-side</span>
                <input
                  type="file"
                  accept="application/pdf,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleResumeUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <textarea
                rows={4}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Or paste your resume text here..."
                className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] placeholder:text-[#5E4742]/60 focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0]"
              />
              <button
                onClick={() => void handleResumeUpload()}
                disabled={analyzingResume || !resumeText.trim()}
                className="sticker-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E110E] hover:bg-[#3A231E] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40 min-h-[44px]"
              >
                {analyzingResume && <Loader2 className="w-4 h-4 animate-spin" />}
                {analyzingResume ? 'Analyzing...' : 'Analyze Resume'}
              </button>
            </>
          )}
        </div>

        <div className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-[#9CFF57] text-[#1E110E]">
                <FileText className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-[#1E110E]">
                  Job Description
                </h2>
                <p className="text-xs text-[#5E4742]">PDF, text, and company context</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <QuirkySticker label="Target role" tone="sky" size="xs" />
              {jdDoc && (
                <button
                  onClick={() => void deleteUserDocument(jdDoc.id)}
                  className="p-2 text-[#5E4742] hover:text-[#F15E48] rounded-lg min-w-[36px] min-h-[36px] flex items-center justify-center"
                  aria-label="Delete job description"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {jdAnalysis ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E110E]">
                <CheckCircle2 className="w-4 h-4 text-[#58A81E]" />
                {jdAnalysis.roleTitle}
              </div>
              <p className="text-xs text-[#5E4742] leading-relaxed">{jdAnalysis.summary}</p>
              {jdAnalysis.keyCompetencies?.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-[#1E110E]">Key Competencies</div>
                  <p className="text-xs text-[#5E4742] mt-1">{jdAnalysis.keyCompetencies.slice(0, 10).join(' · ')}</p>
                </div>
              )}
              {jdAnalysis.responsibilities?.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-[#1E110E]">Core Responsibilities</div>
                  <ul className="mt-1 space-y-1 text-xs text-[#5E4742] list-disc pl-4">
                    {jdAnalysis.responsibilities.slice(0, 4).map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <>
              <input
                type="text"
                value={companyInfo}
                onChange={(e) => setCompanyInfo(e.target.value)}
                placeholder="Optional: Company & focus (e.g., Stripe, FinTech payments)"
                className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] placeholder:text-[#5E4742]/60 focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0] min-h-[44px]"
              />
              <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#1E110E]/45 bg-[#FFE0EF] p-4 text-center cursor-pointer hover:bg-[#9CFF57]/45 hover:border-[#58A81E] transition-colors">
                <Upload className="w-5 h-5 text-[#58A81E]" />
                <span className="mt-1.5 text-xs font-semibold text-[#1E110E]">Upload PDF Job Description</span>
                <input
                  type="file"
                  accept="application/pdf,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleJDUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <textarea
                rows={3}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="Or paste the job description text here..."
                className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] placeholder:text-[#5E4742]/60 focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0]"
              />
              <button
                onClick={() => void handleJDUpload()}
                disabled={analyzingJD || !jdText.trim()}
                className="sticker-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#9CFF57] hover:bg-[#86EA40] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#1E110E] disabled:opacity-40 min-h-[44px]"
              >
                {analyzingJD && <Loader2 className="w-4 h-4 animate-spin" />}
                {analyzingJD ? 'Analyzing...' : 'Analyze Job Description'}
              </button>
            </>
          )}
        </div>
      </section>

      {/* Gap Analysis */}
      <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-5 border-l-4 border-l-[#F15E48]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-[#FFE2DD] text-[#1E110E]">
              <Scale className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#1E110E]">
                Resume vs JD Fit Check
              </h2>
              <p className="text-xs text-[#5E4742]">Candid comparison of your strengths and blind spots.</p>
            </div>
          </div>

          <button
            onClick={() => void handleCompare()}
            disabled={comparing || !resumeAnalysis || !jdAnalysis}
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F15E48] hover:bg-[#D94B36] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40 min-h-[44px] whitespace-nowrap"
          >
            {comparing && <Loader2 className="w-4 h-4 animate-spin" />}
            {comparison ? 'Re-run Check' : 'Compare Resume & JD'}
          </button>
        </div>

        {comparison ? (
          <div className="space-y-5 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl bg-[#FFE0EF] border border-[#1E110E]/20 p-4">
              <div className="shrink-0">
                <div className="text-[11px] font-medium text-[#5E4742]">Fit Score</div>
                <div className="font-mono text-3xl font-bold tabular-nums text-[#F15E48]">
                  {Math.round(comparison.fitScore || 0)}
                  <span className="text-sm font-normal text-[#5E4742]">/100</span>
                </div>
              </div>
              <p className="text-sm text-[#1E110E] leading-relaxed">{comparison.summary}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="rounded-2xl bg-[#9CFF57] p-4">
                <h3 className="font-semibold text-[#1E110E] mb-2">Strengths</h3>
                <ul className="space-y-1.5 text-[#1E110E]/85 list-disc pl-4">
                  {(comparison.strengths || []).map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="rounded-2xl bg-[#FFE2DD] p-4">
                <h3 className="font-semibold text-[#1E110E] mb-2">Skill Gaps</h3>
                <ul className="space-y-1.5 text-[#1E110E]/85 list-disc pl-4">
                  {(comparison.skillGaps || []).map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="rounded-2xl bg-[#FFE2DD] p-4">
                <h3 className="font-semibold text-[#B3321F] mb-2">Missing Experience</h3>
                <ul className="space-y-1.5 text-[#1E110E]/85 list-disc pl-4">
                  {(comparison.missingExperience || []).map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="rounded-2xl bg-[#FFE0EF] p-4">
                <h3 className="font-semibold text-[#1E110E] mb-2">Expect Questions On</h3>
                <ul className="space-y-1.5 text-[#1E110E]/85 list-disc pl-4">
                  {(comparison.areasToQuestion || []).map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#5E4742]">
            Analyze both a resume and a job description above to generate your gap breakdown.
          </p>
        )}
      </section>

      {/* Interview Plan */}
      <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-[#FFA4D3] text-[#1E110E]">
              <ListChecks className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#1E110E]">
                Tailored Question Plan
              </h2>
              <p className="text-xs text-[#5E4742]">
                {isMixedActive
                  ? `Rotating across ${selectedMix.length} arenas (8 questions)`
                  : 'Includes real HR & behavioural follow-ups — no spoilers.'}
              </p>
            </div>
          </div>

          <button
            onClick={() => void handleGeneratePlan()}
            disabled={planning}
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F15E48] hover:bg-[#D94B36] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-45 min-h-[44px] whitespace-nowrap"
          >
            {planning && <Loader2 className="w-4 h-4 animate-spin" />}
            Generate {isMixedActive ? 'Mixed' : category} Plan
          </button>
        </div>

        {activePlan && activePlan.questions?.length > 0 ? (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[#F15E48]">
              {activePlan.difficulty} · Focus: {(activePlan.focusAreas || []).join(', ')}
            </p>
            <div className="divide-y divide-[#1E110E]/15">
              {activePlan.questions.map((q) => (
                <div key={q.number} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                  <QuirkySticker
                    label={`Q${q.number}`}
                    tone={q.number % 2 === 0 ? 'pink' : 'violet'}
                    size="xs"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#1E110E]">{q.question}</p>
                    <p className="text-xs text-[#5E4742]">Intent: {q.intent}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#5E4742]">
            Generate a personalized question plan to preview what a thoughtful interviewer will ask next.
          </p>
        )}
      </section>
    </div>
  );
};
