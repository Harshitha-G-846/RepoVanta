import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Compass,
  FolderTree,
  GitBranch,
  GitCommitHorizontal,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { ProductPreviewMockup } from '../components/landing/ProductPreviewMockup';

const HERO_STRIP = [
  {
    num: '01',
    label: 'EXPLORE',
    description: 'Map the parts and relationships in a repository.',
  },
  {
    num: '02',
    label: 'UNDERSTAND',
    description: 'Bring code assistance, history, and quality into context.',
  },
  {
    num: '03',
    label: 'LEARN',
    description: 'Turn unfamiliar code into a guided learning journey.',
  },
];

const FEATURES = [
  {
    title: 'Repository Understanding',
    description: 'Explore repository structures, files, functions, classes, and relationships.',
    icon: FolderTree,
    tag: 'AST & Structure',
  },
  {
    title: 'AI-Powered Code Assistant',
    description: 'Ask repository-specific questions and receive contextual answers with source citations.',
    icon: Bot,
    tag: 'RAG Citations',
  },
  {
    title: 'Code Quality Analysis',
    description: 'Identify code-quality issues using Ruff.',
    icon: Sparkles,
    tag: 'Ruff Diagnostics',
  },
  {
    title: 'Security Analysis',
    description: 'Discover potential security vulnerabilities using Bandit.',
    icon: ShieldCheck,
    tag: 'Bandit Audit',
  },
  {
    title: 'Git Insights',
    description: 'Understand commit history, contributors, code activity, and frequently changed files.',
    icon: GitCommitHorizontal,
    tag: 'Evolution & Churn',
  },
  {
    title: 'Adaptive Learning',
    description: 'Follow repository-specific learning journeys with progressive levels, exercises, quizzes, and assessments.',
    icon: GraduationCap,
    tag: 'Level Progression',
  },
  {
    title: 'Python Development Workspace',
    description: 'Write, run, and experiment with Python code in an integrated development environment.',
    icon: Terminal,
    tag: 'Isolated Sandbox',
    wide: true,
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'CONNECT',
    description: 'Import your GitHub repository.',
  },
  {
    step: '02',
    title: 'EXPLORE',
    description: 'Understand code structure, inspect quality, review security, and ask questions.',
  },
  {
    step: '03',
    title: 'LEARN',
    description: 'Follow your adaptive learning journey and practise in the Python workspace.',
  },
];

export const LandingPage: React.FC = () => {
  // Subtle scroll-triggered section reveal respecting reduced motion
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll('.rv-scroll-reveal'));
    if (typeof IntersectionObserver === 'undefined') {
      elements.forEach((el) => el.classList.add('rv-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('rv-revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#211A17] text-[#FAF6F2] relative overflow-x-clip">
      {/* Subtle Architectural Grid Texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[680px] opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 72% 24%, rgba(176, 132, 1, 0.14), transparent 46%), radial-gradient(circle at 18% 18%, rgba(212, 158, 141, 0.08), transparent 40%)',
        }}
      />

      <LandingNavbar onNavigateSection={scrollToSection} />

      <main className="relative z-10 pt-16">
        {/* SECTION 4: HERO */}
        <section id="home" className="scroll-mt-20 max-w-[1360px] mx-auto px-5 sm:px-8 pt-10 pb-14 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
            {/* LEFT COLUMN (approx 38% width on desktop) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-[#4E3A32] bg-[#30231E]/70 text-[11px] font-mono font-medium uppercase tracking-[0.14em] text-[#DED1BD]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B08401]" />
                <span>PRODUCT INTERFACE PREVIEW</span>
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-[3.25rem] font-bold tracking-tight leading-[1.08] text-[#FAF6F2]">
                Understand Your
                <br />
                Codebase. Learn
                <br />
                What Matters.
                <br />
                <span className="text-[#D49E8D]">Build Smarter.</span>
              </h1>

              <p className="text-base text-[#DED1BD] leading-relaxed max-w-md">
                One focused workspace to explore how a repository fits together, review its signals, and build a learning path around the code.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded bg-[#B08401] hover:bg-[#967001] text-[#211A17] text-sm font-semibold transition-all duration-150 group shadow-sm"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>

                <button
                  type="button"
                  onClick={() => scrollToSection('features')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded border border-[#4E3A32] bg-[#30231E]/75 hover:border-[#B08401]/60 hover:bg-[#3D2C25] text-[#FAF6F2] text-sm font-medium transition-colors"
                >
                  Explore Features
                </button>
              </div>

              {/* Compact 3 Feature Indicators */}
              <div className="pt-2 flex flex-wrap gap-x-5 gap-y-2.5 text-xs text-[#DED1BD]/90">
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#B08401]" />
                  Repository-aware exploration
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#D49E8D]" />
                  Adaptive learning
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#B08401]" />
                  Quality and security insights
                </span>
              </div>
            </div>

            {/* RIGHT COLUMN (approx 62% width on desktop) */}
            <div className="lg:col-span-7">
              <ProductPreviewMockup />
            </div>
          </div>
        </section>

        {/* SECTION 5: THREE-COLUMN FEATURE STRIP */}
        <section className="border-y border-[#4E3A32] bg-[#281E1A]/60">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#4E3A32]">
            {HERO_STRIP.map((col) => (
              <div key={col.num} className="py-5 md:px-6 first:md:pl-0 last:md:pr-0 space-y-1.5">
                <div className="text-[11px] font-mono font-semibold tracking-[0.14em] text-[#B08401]">
                  {col.num} / {col.label}
                </div>
                <p className="text-sm text-[#DED1BD] leading-relaxed">{col.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 6: FEATURES */}
        <section id="features" className="scroll-mt-20 max-w-[1360px] mx-auto px-5 sm:px-8 py-20 rv-scroll-reveal">
          <div className="max-w-2xl space-y-3 mb-12">
            <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#D49E8D]">
              Platform Capabilities
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#FAF6F2]">
              Everything You Need to Understand a Codebase.
            </h2>
            <p className="text-base text-[#DED1BD] leading-relaxed">
              From repository exploration to hands-on learning, bring your development workflow into one focused workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <article
                  key={feat.title}
                  className={`rounded-md border border-[#4E3A32] bg-[#30231E] p-6 transition-all duration-200 hover:border-[#B08401]/70 hover:bg-[#3D2C25]/80 flex flex-col justify-between gap-4 ${
                    feat.wide ? 'md:col-span-2 lg:col-span-3 lg:flex-row lg:items-center' : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-9 h-9 rounded border border-[#4E3A32] bg-[#211A17] flex items-center justify-center text-[#B08401]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#211A17] border border-[#4E3A32] text-[#D49E8D]">
                        {feat.tag}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-[#FAF6F2]">{feat.title}</h3>
                    <p className="text-sm text-[#DED1BD] leading-relaxed">{feat.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION 7: HOW IT WORKS */}
        <section id="how-it-works" className="scroll-mt-20 border-y border-[#4E3A32] bg-[#281E1A]/50 py-20 rv-scroll-reveal">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8">
            <div className="max-w-xl space-y-2 mb-12">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#B08401]">
                Workflow
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#FAF6F2]">
                From Repository to Understanding.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
              {WORKFLOW_STEPS.map((item, idx) => (
                <div
                  key={item.step}
                  className="relative rounded-md border border-[#4E3A32] bg-[#30231E] p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold tracking-[0.16em] text-[#B08401]">
                      {item.step} – {item.title}
                    </span>
                    {idx < WORKFLOW_STEPS.length - 1 && (
                      <ArrowRight className="hidden md:block w-4 h-4 text-[#D49E8D]/70" />
                    )}
                  </div>
                  <p className="text-sm sm:text-base text-[#DED1BD] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 8: ABOUT */}
        <section id="about" className="scroll-mt-20 max-w-[1360px] mx-auto px-5 sm:px-8 py-20 rv-scroll-reveal">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start border border-[#4E3A32] bg-[#30231E] rounded-md p-7 sm:p-10">
            <div className="lg:col-span-5 space-y-2">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#D49E8D]">
                About RepoVanta
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FAF6F2] leading-snug">
                Codebases Should Be Easier to Understand.
              </h2>
            </div>

            <div className="lg:col-span-7 space-y-4 text-base text-[#DED1BD] leading-relaxed">
              <p>
                Understanding an unfamiliar codebase can be overwhelming, especially for students and developers working with complex repositories.
              </p>
              <p>
                RepoVanta brings repository exploration, AI-powered assistance, code analysis, Git insights, and structured learning into one workspace.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 9: FINAL CALL TO ACTION */}
        <section className="max-w-[1360px] mx-auto px-5 sm:px-8 pb-20 rv-scroll-reveal">
          <div className="rounded-md border border-[#B08401]/45 bg-[#30231E] p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FAF6F2]">
                Your Next Codebase Shouldn&apos;t Feel Like a Mystery.
              </h2>
              <p className="text-base text-[#DED1BD] leading-relaxed">
                Explore repositories, understand how everything connects, and build your development skills with RepoVanta.
              </p>
            </div>

            <div className="shrink-0">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded bg-[#B08401] hover:bg-[#967001] text-[#211A17] text-sm font-semibold transition-all duration-150 group"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 10: FOOTER */}
      <footer className="border-t border-[#4E3A32] bg-[#1B1512]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded bg-[#30231E] border border-[#4E3A32] flex items-center justify-center text-[#B08401]">
                <GitBranch className="w-3.5 h-3.5" />
              </div>
              <span className="font-mono font-bold text-sm text-[#FAF6F2]">
                Repo<span className="text-[#B08401]">Vanta</span>
              </span>
            </div>
            <p className="text-xs text-[#DED1BD]/80">
              Understand your codebase. See the bigger picture.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#DED1BD]">
            <a href="#home" onClick={(e) => { e.preventDefault(); scrollToSection('home'); }} className="hover:text-[#FAF6F2]">
              Home
            </a>
            <a href="#features" onClick={(e) => { e.preventDefault(); scrollToSection('features'); }} className="hover:text-[#FAF6F2]">
              Features
            </a>
            <a href="#how-it-works" onClick={(e) => { e.preventDefault(); scrollToSection('how-it-works'); }} className="hover:text-[#FAF6F2]">
              How it Works
            </a>
            <a href="#about" onClick={(e) => { e.preventDefault(); scrollToSection('about'); }} className="hover:text-[#FAF6F2]">
              About
            </a>
            <a
              href="https://github.com/Harshitha-G-846/RepoVanta"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D49E8D] hover:text-[#FAF6F2] font-mono"
            >
              GitHub ↗
            </a>
          </div>

          <div className="text-xs text-[#B8A89F]">
            © {new Date().getFullYear()} RepoVanta.
          </div>
        </div>
      </footer>
    </div>
  );
};
