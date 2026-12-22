import React, { useState } from 'react';
import {
  Home,
  Briefcase,
  MessageSquare,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAInstallButton';
import { LiveSessionStudio } from './components/LiveSessionStudio';
import { EvaluationReportView } from './components/EvaluationReportView';
import { StarburstDoodle } from './components/QuirkySticker';
import { HomeView } from './views/HomeView';
import { InterviewView } from './views/InterviewView';
import { PracticeView } from './views/PracticeView';
import { ProgressView } from './views/ProgressView';
import { ProfileView } from './views/ProfileView';
import type { AppTab, InterviewDifficulty, SessionMode } from './types';

interface ActiveSessionConfig {
  mode: SessionMode;
  category?: string;
  difficulty?: InterviewDifficulty;
  mixedArenas?: string[];
  title: string;
  challengePrompt?: string;
  companyInfo?: string;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'interview', label: 'Interview', icon: Briefcase },
  { id: 'practice', label: 'Practice', icon: MessageSquare },
  { id: 'progress', label: 'Progress', icon: TrendingUp },
  { id: 'profile', label: 'Profile', icon: User },
];

const AppShell: React.FC = () => {
  const { user, signIn, sessions, toasts, dismissToast } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [activeSession, setActiveSession] = useState<ActiveSessionConfig | null>(null);
  const [openReportId, setOpenReportId] = useState<string | null>(null);

  const selectedSession = openReportId
    ? sessions.find((s) => s.id === openReportId) || null
    : null;

  const navigate = (tab: AppTab) => {
    setActiveSession(null);
    setOpenReportId(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-screen bg-[#FFA4D3] text-[#1E110E] flex flex-col">
      {/* Bold Coral Editorial Sticky Header */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 bg-[#F15E48] border-b-2 border-[#1E110E]">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-4">
          <button
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-2.5 font-display text-lg sm:text-xl font-black uppercase tracking-tight text-[#1E110E] whitespace-nowrap shrink-0"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#1E110E]">
              <StarburstDoodle className="w-4 h-4" color="#9CFF57" />
            </span>
            <span>Bakbak</span>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id && !activeSession && !openReportId;
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all whitespace-nowrap shrink-0 min-h-[38px] border-2 ${
                    active
                      ? 'bg-[#9CFF57] border-[#1E110E] text-[#1E110E] shadow-[2px_2px_0px_#1E110E]'
                      : 'border-transparent text-[#1E110E] hover:bg-[#1E110E]/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Signature Electric Lime Pill Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            {!user ? (
              <button
                onClick={() => void signIn()}
                className="lime-pill inline-flex items-center justify-center px-4 py-2 text-xs font-extrabold uppercase tracking-wider min-h-[38px] whitespace-nowrap"
              >
                Sign In
              </button>
            ) : (
              <button
                onClick={() => navigate('profile')}
                className="lime-pill inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider min-h-[38px] whitespace-nowrap"
              >
                <span className="w-5 h-5 rounded-full bg-[#1E110E] text-[#9CFF57] font-bold text-[10px] inline-flex items-center justify-center">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {(user.displayName || 'Account').split(/\s+/)[0]}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {activeSession ? (
          <LiveSessionStudio
            mode={activeSession.mode}
            category={activeSession.category}
            difficulty={activeSession.difficulty}
            mixedArenas={activeSession.mixedArenas}
            title={activeSession.title}
            challengePrompt={activeSession.challengePrompt}
            companyInfo={activeSession.companyInfo}
            onExit={() => setActiveSession(null)}
          />
        ) : selectedSession?.evaluation ? (
          <EvaluationReportView
            session={selectedSession}
            report={selectedSession.evaluation}
            title={selectedSession.title}
            mode={selectedSession.category || selectedSession.mode}
            durationSeconds={selectedSession.durationSeconds}
            onClose={() => setOpenReportId(null)}
          />
        ) : activeTab === 'home' ? (
          <HomeView
            onNavigate={navigate}
            onLaunchSession={(cfg) => setActiveSession(cfg)}
            onOpenReport={(id) => setOpenReportId(id)}
          />
        ) : activeTab === 'interview' ? (
          <InterviewView
            onLaunchInterview={(cfg) =>
              setActiveSession({
                mode: 'interview',
                category: cfg.category,
                difficulty: cfg.difficulty,
                mixedArenas: cfg.mixedArenas,
                title: cfg.title,
                companyInfo: cfg.companyInfo,
              })
            }
          />
        ) : activeTab === 'practice' ? (
          <PracticeView onLaunchSession={(cfg) => setActiveSession(cfg)} />
        ) : activeTab === 'progress' ? (
          <ProgressView onOpenReport={(id) => setOpenReportId(id)} />
        ) : (
          <ProfileView />
        )}
      </main>

      {/* Mobile Bottom 5-Tab Bar in Coral + Lime */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#F15E48] border-t-2 border-[#1E110E] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id && !activeSession && !openReportId;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className="flex flex-col items-center justify-center gap-1 min-h-[44px]"
              >
                <span
                  className={`inline-flex items-center justify-center w-9 h-7 rounded-full transition-colors border-[1.5px] ${
                    active
                      ? 'bg-[#9CFF57] border-[#1E110E] text-[#1E110E]'
                      : 'border-transparent text-[#1E110E]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span
                  className={`text-[10px] font-extrabold uppercase leading-none truncate max-w-full px-0.5 ${
                    active ? 'text-[#1E110E]' : 'text-[#1E110E]/80'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Editorial Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-20 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-2xl px-4 py-3 text-xs font-semibold border-2 border-[#1E110E] shadow-[3px_3px_0px_#1E110E] flex items-start justify-between gap-3 animate-fade-in ${
                t.tone === 'error'
                  ? 'bg-[#F15E48] text-[#FFF5F0]'
                  : t.tone === 'success'
                  ? 'bg-[#9CFF57] text-[#1E110E]'
                  : 'bg-[#FFF5F0] text-[#1E110E]'
              }`}
            >
              <span>{t.text}</span>
              <button
                onClick={() => dismissToast(t.id)}
                className="opacity-75 hover:opacity-100 shrink-0"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
