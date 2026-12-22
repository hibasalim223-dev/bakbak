import React, { useEffect, useState } from 'react';
import { LogIn, LogOut, Trash2, Save, ShieldCheck, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { QuirkySticker } from '../components/QuirkySticker';

export const ProfileView: React.FC = () => {
  const {
    user,
    profile,
    voices,
    documents,
    sessions,
    plans,
    signIn,
    logOut,
    updateProfile,
    deleteUserDocument,
    deletePlan,
    clearAllMemory,
  } = useApp();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [targetRoles, setTargetRoles] = useState(profile?.targetRoles || '');
  const [careerInterests, setCareerInterests] = useState(profile?.careerInterests || '');
  const [learningGoals, setLearningGoals] = useState(profile?.learningGoals || '');
  const [preferredVoice, setPreferredVoice] = useState(profile?.preferredVoice || 'Zephyr');
  const [preferredLanguage, setPreferredLanguage] = useState(profile?.preferredLanguage || 'en-US');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(profile?.dailyGoalMinutes || 30);
  const [saving, setSaving] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setTargetRoles(profile.targetRoles || '');
    setCareerInterests(profile.careerInterests || '');
    setLearningGoals(profile.learningGoals || '');
    setPreferredVoice(profile.preferredVoice || 'Zephyr');
    setPreferredLanguage(profile.preferredLanguage || 'en-US');
    setDailyGoalMinutes(profile.dailyGoalMinutes || 30);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        displayName,
        targetRoles,
        careerInterests,
        learningGoals,
        preferredVoice,
        preferredLanguage,
        dailyGoalMinutes: Number(dailyGoalMinutes) || 30,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fade-in space-y-8 pb-28 md:pb-14 max-w-4xl">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1E110E]">
            Profile &amp; Settings
          </h1>
          <QuirkySticker label="Your HQ" tone="sky" size="xs" />
        </div>
        <p className="text-sm text-[#5E4742]">
          Manage your voice coach, target roles, app installation, and saved data.
        </p>
      </div>

      <section className="rounded-3xl sticker-card bg-[#FFF5F0] border-l-4 border-l-[#F15E48] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="font-display text-lg font-bold text-[#1E110E]">
            {user ? user.displayName || 'Signed-In Candidate' : 'Guest Mode'}
          </div>
          <p className="text-sm text-[#5E4742]">
            {user
              ? `${user.email} — synced across your devices.`
              : 'Sign in with Google to save resumes, evaluations, mistakes, and streaks.'}
          </p>
        </div>

        {user ? (
          <button
            onClick={() => void logOut()}
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E110E]/25 bg-[#FFF5F0] hover:bg-[#FFE0EF] px-5 py-2.5 text-xs font-semibold text-[#1E110E] min-h-[44px] whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        ) : (
          <button
            onClick={() => void signIn()}
            className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F15E48] hover:bg-[#D94B36] px-5 py-2.5 text-xs font-semibold text-white min-h-[44px] whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            Sign in with Google
          </button>
        )}
      </section>

      <form onSubmit={(e) => void handleSave(e)} className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#1E110E]">Voice &amp; Goals</h2>
          <QuirkySticker label="Customize" tone="violet" size="xs" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[#5E4742]">Display Name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0] min-h-[44px]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[#5E4742]">Daily Goal (Minutes)</span>
            <input
              type="number"
              min={5}
              max={180}
              value={dailyGoalMinutes}
              onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
              className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#1E110E] focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0] min-h-[44px]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[#5E4742]">AI Coach Voice</span>
            <select
              value={preferredVoice}
              onChange={(e) => setPreferredVoice(e.target.value)}
              className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0] min-h-[44px]"
            >
              {(voices.length > 0
                ? voices
                : [
                    { id: 'Zephyr', displayName: 'Zephyr' },
                    { id: 'Charon', displayName: 'Charon' },
                    { id: 'Kore', displayName: 'Kore' },
                    { id: 'Fenrir', displayName: 'Fenrir' },
                    { id: 'Puck', displayName: 'Puck' },
                  ]
              ).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.displayName}{v.accent ? ` (${v.accent})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[#5E4742]">Language / Accent</span>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0] min-h-[44px]"
            >
              <option value="en-US">English (United States)</option>
              <option value="en-GB">English (United Kingdom)</option>
              <option value="en-IN">English (India)</option>
              <option value="en-AU">English (Australia)</option>
            </select>
          </label>
        </div>

        <label className="space-y-1.5 block">
          <span className="text-xs font-medium text-[#5E4742]">Target Job Roles</span>
          <input
            type="text"
            value={targetRoles}
            onChange={(e) => setTargetRoles(e.target.value)}
            placeholder="e.g., Business Analyst, Product Manager, Strategy Consultant"
            className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0] min-h-[44px]"
          />
        </label>

        <label className="space-y-1.5 block">
          <span className="text-xs font-medium text-[#5E4742]">Career Interests</span>
          <input
            type="text"
            value={careerInterests}
            onChange={(e) => setCareerInterests(e.target.value)}
            placeholder="e.g., FinTech, SaaS, Consumer Strategy"
            className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0] min-h-[44px]"
          />
        </label>

        <label className="space-y-1.5 block">
          <span className="text-xs font-medium text-[#5E4742]">Learning Goals</span>
          <textarea
            rows={2}
            value={learningGoals}
            onChange={(e) => setLearningGoals(e.target.value)}
            placeholder="e.g., Cut filler words, quantify impact, structure STAR answers."
            className="w-full rounded-2xl border border-[#1E110E]/20 bg-[#FFE0EF] px-3.5 py-2.5 text-sm text-[#1E110E] focus:outline-none focus:border-[#F15E48] focus:bg-[#FFF5F0]"
          />
        </label>

        <button
          type="submit"
          disabled={saving || !user}
          className="sticker-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E110E] hover:bg-[#3A231E] px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-40 min-h-[44px]"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Preferences
        </button>
      </form>

      <section className="rounded-3xl sticker-card bg-[#FFF5F0] border-l-4 border-l-[#F15E48] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold text-[#1E110E]">Install App</h2>
          <p className="text-xs text-[#5E4742]">
            Add Bakbak to your home screen on iPhone, Android, or desktop.
          </p>
        </div>
        <PWAInstallButton />
      </section>

      <section className="rounded-3xl sticker-card bg-[#FFF5F0] p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#9CFF57] text-[#1E110E]">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#1E110E]">Memory Vault</h2>
              <p className="text-xs text-[#5E4742]">Review or delete anything saved under your account.</p>
            </div>
          </div>
          <QuirkySticker label="Private" tone="mint" size="xs" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="rounded-2xl bg-[#FFE2DD] p-4">
            <div className="text-xs font-medium text-[#1E110E]">Documents</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1E110E]">{documents.length}</div>
          </div>
          <div className="rounded-2xl bg-[#9CFF57] p-4">
            <div className="text-xs font-medium text-[#1E110E]">Sessions</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1E110E]">{sessions.length}</div>
          </div>
          <div className="rounded-2xl bg-[#FFA4D3] p-4">
            <div className="text-xs font-medium text-[#1E110E]">Saved Plans</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1E110E]">{plans.length}</div>
          </div>
        </div>

        {documents.length > 0 && (
          <div className="divide-y divide-[#1E110E]/15">
            {documents.map((d) => (
              <div key={d.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <span className="font-semibold text-[#1E110E] truncate block">{d.title}</span>
                  <span className="text-xs text-[#5E4742] capitalize">{d.docType}</span>
                </div>
                <button
                  onClick={() => void deleteUserDocument(d.id)}
                  className="p-2 text-[#5E4742] hover:text-[#F15E48] rounded-lg min-w-[36px] min-h-[36px] flex items-center justify-center"
                  aria-label="Delete document"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {plans.length > 0 && (
          <div className="divide-y divide-[#1E110E]/15 pt-2 border-t border-[#1E110E]/20">
            {plans.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <span className="font-semibold text-[#1E110E] truncate block">{p.title}</span>
                  <span className="text-xs text-[#5E4742]">{p.planType.replace('_', ' ')}</span>
                </div>
                <button
                  onClick={() => void deletePlan(p.id)}
                  className="p-2 text-[#5E4742] hover:text-[#F15E48] rounded-lg min-w-[36px] min-h-[36px] flex items-center justify-center"
                  aria-label="Delete plan"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="pt-4 border-t border-[#1E110E]/20 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#5E4742]">
            Permanently deletes all saved resumes, sessions, mistakes, plans, and streaks.
          </p>
          {!confirmWipe ? (
            <button
              onClick={() => setConfirmWipe(true)}
              className="rounded-xl border border-[#F15E48]/40 px-4 py-2 text-xs font-semibold text-[#B3321F] hover:bg-[#FFE2DD] min-h-[40px] transition-colors"
            >
              Delete All Saved Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setConfirmWipe(false)}
                className="rounded-xl border border-[#1E110E]/25 bg-[#FFF5F0] px-3.5 py-2 text-xs font-semibold text-[#1E110E] min-h-[40px]"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setConfirmWipe(false);
                  void clearAllMemory();
                }}
                className="sticker-btn rounded-xl bg-[#F15E48] hover:bg-[#D94B36] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
              >
                Confirm Delete All
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
