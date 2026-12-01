import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcRoot = path.resolve(__dirname, '../src');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(srcRoot, relPath), 'utf8');
}

describe('RepoVanta Public Landing Page & Routing Contracts', () => {
  it('mounts public routes (/ , /login, /register) outside AppLayout and keeps Dashboard at /dashboard', () => {
    const app = readSrc('App.tsx');
    assert.ok(app.includes('<Route path="/" element={<LandingPage />} />'));
    assert.ok(app.includes('<Route path="/login" element={<AuthPlaceholderPage mode="login" />} />'));
    assert.ok(app.includes('<Route path="/register" element={<AuthPlaceholderPage mode="register" />} />'));
    assert.ok(app.includes('path="/dashboard"'));
    assert.ok(app.includes('path="/workspace/python"'));
    assert.ok(app.includes('path="/learning"'));
    assert.ok(app.includes('path="/explorer"'));

    // Public routes appear before AppLayout wrapper
    assert.ok(app.indexOf('<LandingPage />') < app.indexOf('<AppLayout'));
    assert.ok(app.indexOf('<AuthPlaceholderPage mode="login"') < app.indexOf('<AppLayout'));

    const sidebar = readSrc('components/navigation/Sidebar.tsx');
    assert.ok(sidebar.includes("path: '/dashboard'"));
    assert.equal(sidebar.includes("path: '/'"), false);
  });

  it('uses RepoVanta warm dark palette without blue accents across landing and auth placeholder files', () => {
    const files = [
      'pages/LandingPage.tsx',
      'pages/AuthPlaceholderPage.tsx',
      'components/landing/LandingNavbar.tsx',
      'components/landing/ProductPreviewMockup.tsx',
    ];

    for (const file of files) {
      const content = readSrc(file);
      assert.ok(content.includes('#211A17'), `${file} should use dark bg #211A17`);
      assert.ok(content.includes('#B08401'), `${file} should use mustard gold #B08401`);
      assert.equal(content.includes('#007ACC'), false, `${file} must not use VS Code blue`);
      assert.equal(content.includes('FloatingAssistantWidget'), false, `${file} must not render FloatingAssistantWidget`);
    }
  });

  it('implements fixed top navbar, hero offset, and scroll-margin-top for anchor links', () => {
    const navbar = readSrc('components/landing/LandingNavbar.tsx');
    assert.ok(navbar.includes('fixed top-0'));
    assert.ok(navbar.includes('z-50'));
    for (const expected of ['Codebase Intelligence', 'Home', 'Features', 'How it Works', 'About', '/login', '/register', 'Log in', 'Get Started']) {
      assert.ok(navbar.includes(expected), `Navbar missing: ${expected}`);
    }

    const landing = readSrc('pages/LandingPage.tsx');
    assert.ok(landing.includes('pt-16'));
    assert.ok(landing.includes('scroll-mt-20'));
    const css = readSrc('index.css');
    assert.ok(css.includes('scroll-margin-top: 5rem'));
    const requiredText = [
      'PRODUCT INTERFACE PREVIEW',
      'Understand Your',
      'Build Smarter.',
      'Repository-aware exploration',
      'Adaptive learning',
      'Quality and security insights',
      'EXPLORE',
      'UNDERSTAND',
      'LEARN',
      'Everything You Need to Understand a Codebase.',
      'Repository Understanding',
      'AI-Powered Code Assistant',
      'Code Quality Analysis',
      'Security Analysis',
      'Git Insights',
      'Adaptive Learning',
      'Python Development Workspace',
      'From Repository to Understanding.',
      'CONNECT',
      'Codebases Should Be Easier to Understand.',
      "Your Next Codebase Shouldn&apos;t Feel Like a Mystery.",
      'https://github.com/Harshitha-G-846/RepoVanta',
    ];
    for (const text of requiredText) {
      assert.ok(landing.includes(text), `LandingPage missing: ${text}`);
    }
  });

  it('renders realistic 4-panel CSS/SVG RepoVanta dashboard mockup', () => {
    const mockup = readSrc('components/landing/ProductPreviewMockup.tsx');
    for (const marker of ['Explorer', 'Dependency Map', 'rag_service.py', 'Git Activity', 'Code Quality', 'Security', 'Learning', 'backend', 'frontend', 'tests']) {
      assert.ok(mockup.includes(marker), `ProductPreviewMockup missing: ${marker}`);
    }
  });

  it('keeps auth placeholders UI-only without implementing auth API calls and includes reduced-motion support', () => {
    const auth = readSrc('pages/AuthPlaceholderPage.tsx');
    assert.ok(auth.includes('Back to Home'));
    assert.ok(auth.includes('Make your codebase easier to learn.'));
    assert.ok(auth.includes('Open RepoVanta Workspace'));
    assert.equal(auth.includes('fetch('), false);

    const css = readSrc('index.css');
    assert.ok(css.includes('.rv-graph-edge'));
    assert.ok(css.includes('.rv-scroll-reveal'));
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  });
});
