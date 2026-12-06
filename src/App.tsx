import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { EnvironmentContainer } from './components/3d/EnvironmentContainer';
import { Navbar } from './components/common/Navbar';
import { CustomCursor } from './components/common/CustomCursor';
import { ScrollProgress } from './components/common/ScrollProgress';
import { LoadingScreen } from './components/common/LoadingScreen';
import { ExperienceModeSelector } from './components/common/ExperienceModeSelector';
import { HeroSection } from './components/sections/HeroSection';
import { AboutSection } from './components/sections/AboutSection';
import { SkillsSection } from './components/sections/SkillsSection';
import { ExperienceSection } from './components/sections/ExperienceSection';
import { ProjectsSection } from './components/sections/ProjectsSection';
import { AISection } from './components/sections/AISection';
import { EducationCertSection } from './components/sections/EducationCertSection';
import { ContactSection } from './components/sections/ContactSection';
import { ThankYouSection } from './components/sections/ThankYouSection';
import { FooterSection } from './components/sections/FooterSection';
import { useScrollProgress } from './hooks/useScrollProgress';
import { useAudio } from './hooks/useAudio';
import { ExperienceModeProvider, useExperienceMode } from './context/ExperienceModeContext';
import type { ProjectItem } from './data/portfolioData';
import { trackSiteVisit, trackGAEvent } from './utils/analytics';

// Code-split heavy interactive modals & private admin page so they are loaded on-demand
const EasterEggModal = lazy(() =>
  import('./components/common/EasterEggModal').then((m) => ({ default: m.EasterEggModal }))
);
const ProjectModal = lazy(() =>
  import('./components/common/ProjectModal').then((m) => ({ default: m.ProjectModal }))
);
const ResumeModal = lazy(() =>
  import('./components/common/ResumeModal').then((m) => ({ default: m.ResumeModal }))
);
const AdminAnalyticsPage = lazy(() =>
  import('./components/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage }))
);

function isAdminPathname(pathname: string): boolean {
  return pathname === '/admin' || pathname === '/login';
}

function PortfolioContent() {
  const [isLoading, setIsLoading] = useState(true);
  const [isEasterEggOpen, setIsEasterEggOpen] = useState(false);
  const [isResumeOpen, setIsResumeOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [isAdminPage, setIsAdminPage] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isAdminPathname(window.location.pathname) : false
  );

  const { progress, activeSection, scrollToSection, isReducedMotion } = useScrollProgress();
  const { isPlaying: isAudioPlaying, toggleAudio, playBlip } = useAudio();
  const { activeMode, toggleSelector } = useExperienceMode();

  // Sync browser back/forward navigation between portfolio and /login
  useEffect(() => {
    const handlePopState = () => {
      setIsAdminPage(isAdminPathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Silently record visitor session & GA4 page_view on public portfolio
  useEffect(() => {
    if (!isAdminPage) {
      void trackSiteVisit(activeMode);
    }
  }, [isAdminPage, activeMode]);

  const handleOpenLogin = useCallback(() => {
    playBlip(640);
    setIsAdminPage(true);
    if (typeof window !== 'undefined' && !isAdminPathname(window.location.pathname)) {
      window.history.pushState({ admin: true }, '', '/login');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [playBlip]);

  const handleBackToPortfolio = useCallback(() => {
    setIsAdminPage(false);
    if (typeof window !== 'undefined' && isAdminPathname(window.location.pathname)) {
      window.history.pushState({ admin: false }, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  // Keyboard shortcut listener: 'F' opens Easter Egg, ESC closes modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in input or textarea
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') {
          setIsEasterEggOpen(false);
          setIsResumeOpen(false);
          setSelectedProject(null);
        }
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setIsEasterEggOpen((prev) => !prev);
        playBlip(720);
      } else if (e.key === 'Escape') {
        setIsEasterEggOpen(false);
        setIsResumeOpen(false);
        setSelectedProject(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playBlip]);

  const handleLoadingComplete = useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleNavigate = useCallback(
    (id: string) => {
      scrollToSection(id);
      playBlip(640);
    },
    [scrollToSection, playBlip]
  );

  if (isAdminPage) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#030712] flex items-center justify-center text-xs font-mono text-cyan-400">
            LOADING ANALYTICS...
          </div>
        }
      >
        <AdminAnalyticsPage onBackToPortfolio={handleBackToPortfolio} />
      </Suspense>
    );
  }

  return (
    <div className={`relative min-h-screen bg-[#030712] text-slate-100 overflow-x-hidden select-auto font-sans ${activeMode === 'cinematic' ? 'cinematic-experience' : ''}`}>
      {/* 1. Cinematic Loading Screen */}
      {isLoading && <LoadingScreen onComplete={handleLoadingComplete} />}

      {/* 2. Custom Glowing Desktop Cursor */}
      <CustomCursor />

      {/* 3. Interchangeable 3D WebGL World (Only 1 Active Environment at a time) */}
      <EnvironmentContainer scrollProgress={progress} isReducedMotion={isReducedMotion} />

      {/* 4. Experience Mode Selector (Floating Button + Glassmorphic Modal) */}
      <ExperienceModeSelector onAudioBlip={playBlip} />

      {/* 5. Floating Glass Navbar */}
      <Navbar
        activeSectionId={activeSection.id}
        onNavigate={handleNavigate}
        isAudioPlaying={isAudioPlaying}
        onToggleAudio={toggleAudio}
        onOpenEasterEgg={() => {
          setIsEasterEggOpen(true);
          playBlip(720);
        }}
        onOpenResume={() => {
          setIsResumeOpen(true);
          playBlip(540);
        }}
        onOpenLogin={handleOpenLogin}
        onOpenExperienceMode={toggleSelector}
        activeMode={activeMode}
      />

      {/* 6. Cinematic Scroll Progress Rail */}
      <ScrollProgress
        progress={progress}
        activeSection={activeSection}
        onNavigate={handleNavigate}
      />

      {/* 7. Continuous Shared Sections Stream */}
      <main className="relative z-10">
        <HeroSection
          onExploreProjects={() => handleNavigate('projects')}
          onOpenResume={() => {
            setIsResumeOpen(true);
            playBlip(540);
          }}
          onContactClick={() => handleNavigate('contact')}
        />

        <AboutSection />

        <SkillsSection />

        <ExperienceSection />

        <ProjectsSection
          onSelectProject={(project) => {
            setSelectedProject(project);
            trackGAEvent('project_view', { project_title: project.title, category: project.category });
            playBlip(800);
          }}
        />

        <AISection />

        <EducationCertSection />

        <ContactSection />
        <ThankYouSection onScrollToTop={() => handleNavigate('hero')} />
      </main>

      {/* 8. 3D Footer */}
      <FooterSection
        onScrollToTop={() => handleNavigate('hero')}
        onOpenEasterEgg={() => {
          setIsEasterEggOpen(true);
          playBlip(720);
        }}
      />

      {/* 9. Modals (Lazy Loaded on Demand) */}
      <Suspense fallback={null}>
        {isEasterEggOpen && (
          <EasterEggModal
            isOpen={isEasterEggOpen}
            onClose={() => setIsEasterEggOpen(false)}
          />
        )}

        {isResumeOpen && (
          <ResumeModal
            isOpen={isResumeOpen}
            onClose={() => setIsResumeOpen(false)}
          />
        )}

        {selectedProject && (
          <ProjectModal
            project={selectedProject}
            onClose={() => setSelectedProject(null)}
          />
        )}
      </Suspense>
    </div>
  );
}

export function App() {
  return (
    <ExperienceModeProvider>
      <PortfolioContent />
    </ExperienceModeProvider>
  );
}

export default App;
