import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, GitBranch } from 'lucide-react';

interface AuthPlaceholderPageProps {
  mode: 'login' | 'register';
}

export const AuthPlaceholderPage: React.FC<AuthPlaceholderPageProps> = ({ mode }) => {
  const isLogin = mode === 'login';

  return (
    <div className="min-h-screen bg-[#211A17] text-[#FAF6F2] flex flex-col justify-between">
      {/* Slim Top Header */}
      <header className="border-b border-[#4E3A32]/70 bg-[#211A17]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-[#30231E] border border-[#4E3A32] flex items-center justify-center text-[#B08401]">
              <GitBranch className="w-4 h-4" />
            </div>
            <span className="font-mono font-bold text-base tracking-tight text-[#FAF6F2]">
              Repo<span className="text-[#B08401]">Vanta</span>
            </span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DED1BD] hover:text-[#FAF6F2] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      {/* Main Two-Column Auth Language Composition */}
      <main className="flex-1 flex items-center">
        <div className="max-w-[1200px] w-full mx-auto px-5 sm:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Editorial Side */}
          <div className="lg:col-span-6 space-y-6">
            <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#B08401]">
              RepoVanta Workspace
            </span>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#FAF6F2] leading-tight">
              {isLogin ? 'Welcome back to your workspace.' : 'Make your codebase easier to learn.'}
            </h1>

            <p className="text-base text-[#DED1BD] leading-relaxed max-w-md">
              {isLogin
                ? 'Continue exploring repository architecture, quality signals, and adaptive learning modules.'
                : 'Create a workspace for repository exploration and focused learning.'}
            </p>

            <blockquote className="border-l-2 border-[#B08401] pl-4 py-1 text-sm font-medium text-[#D49E8D]">
              &ldquo;Understand your codebase. Learn what matters. Build smarter.&rdquo;
            </blockquote>
          </div>

          {/* Right Compact Card Placeholder (Authentication deferred to future phase) */}
          <div className="lg:col-span-6 lg:pl-8">
            <div className="max-w-md w-full mx-auto rounded-md border border-[#4E3A32] bg-[#30231E] p-6 sm:p-8 space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-[#FAF6F2]">
                  {isLogin ? 'Log in to RepoVanta' : 'Get Started with RepoVanta'}
                </h2>
                <p className="text-xs text-[#DED1BD]/80">
                  User accounts and multi-user authentication will be enabled in a future phase.
                </p>
              </div>

              <div className="space-y-3.5 opacity-85">
                {!isLogin && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#DED1BD]">Full Name</label>
                    <input
                      type="text"
                      disabled
                      placeholder="Developer Name"
                      className="w-full px-3 py-2.5 rounded border border-[#4E3A32] bg-[#211A17] text-sm text-[#DED1BD] placeholder-[#B8A89F]/50 cursor-not-allowed"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#DED1BD]">Email Address</label>
                  <input
                    type="email"
                    disabled
                    placeholder="you@example.com"
                    className="w-full px-3 py-2.5 rounded border border-[#4E3A32] bg-[#211A17] text-sm text-[#DED1BD] placeholder-[#B8A89F]/50 cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#DED1BD]">Password</label>
                  <input
                    type="password"
                    disabled
                    placeholder="••••••••"
                    className="w-full px-3 py-2.5 rounded border border-[#4E3A32] bg-[#211A17] text-sm text-[#DED1BD] placeholder-[#B8A89F]/50 cursor-not-allowed"
                  />
                </div>
              </div>

              <Link
                to="/dashboard"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded bg-[#B08401] hover:bg-[#967001] text-[#211A17] text-sm font-semibold transition-colors"
              >
                <span>Open RepoVanta Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <div className="pt-2 border-t border-[#4E3A32]/70 flex items-center justify-between text-xs text-[#DED1BD]/80">
                <span>
                  {isLogin ? 'New to RepoVanta?' : 'Already have an account?'}
                </span>
                <Link
                  to={isLogin ? '/register' : '/login'}
                  className="text-[#D49E8D] hover:text-[#FAF6F2] font-medium"
                >
                  {isLogin ? 'Create workspace →' : 'Log in →'}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#4E3A32]/70 bg-[#1B1512]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-14 flex items-center justify-between text-xs text-[#B8A89F]">
          <span>RepoVanta · Understand your codebase. See the bigger picture.</span>
          <span>© {new Date().getFullYear()} RepoVanta</span>
        </div>
      </footer>
    </div>
  );
};
