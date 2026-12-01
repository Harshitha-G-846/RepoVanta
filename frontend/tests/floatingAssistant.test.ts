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

describe('Floating AI Chatbot Integration Contracts', () => {
  it('removes AI Assistant from permanent Sidebar navigation', () => {
    const sidebar = readSrc('components/navigation/Sidebar.tsx');
    assert.equal(sidebar.includes("name: 'AI Assistant'"), false);
    assert.equal(sidebar.includes("path: '/assistant'"), false);
  });

  it('mounts AssistantChatProvider at app root and preserves /assistant route', () => {
    const app = readSrc('App.tsx');
    assert.ok(app.includes('<AssistantChatProvider'));
    assert.ok(app.includes('path="/assistant"'));
  });

  it('renders FloatingAssistantWidget globally inside AppLayout', () => {
    const layout = readSrc('layouts/AppLayout.tsx');
    assert.ok(layout.includes('FloatingAssistantWidget'));
    assert.ok(layout.includes('<FloatingAssistantWidget />'));
  });

  it('preserves conversation & repo state across open/close without duplicate fetches', () => {
    const ctx = readSrc('contexts/AssistantChatContext.tsx');
    assert.ok(ctx.includes('loadedRepoRef'));
    assert.ok(ctx.includes('loadedConvRef'));
    // Preserves input on error
    assert.ok(ctx.includes('setInputQuestion(text)'));
    // Reuses real backend API methods
    assert.ok(ctx.includes('api.sendChatMessage'));
    assert.ok(ctx.includes('api.getConversations'));
    assert.ok(ctx.includes('api.getConversationMessages'));
    assert.ok(ctx.includes('api.getIndexingStatus'));
    assert.ok(ctx.includes('api.startIndexing'));
  });

  it('floating widget implements accessibility, launcher, panel states, and existing RAG components', () => {
    const widget = readSrc('components/assistant/FloatingAssistantWidget.tsx');
    assert.ok(widget.includes('Ask RepoVanta AI'));
    assert.ok(widget.includes("e.key === 'Escape'"));
    assert.ok(widget.includes("e.key === 'Enter' && !e.shiftKey"));
    assert.ok(widget.includes('role="dialog"'));
    assert.ok(widget.includes('<MarkdownRenderer'));
    assert.ok(widget.includes('<CitationCard'));
    assert.ok(widget.includes('<StarterPrompts'));
    assert.ok(widget.includes('bg-rv-gold'));
    assert.ok(widget.includes('dark:bg-rv-darkSurface'));
  });

  it('includes reduced-motion support in CSS animations', () => {
    const css = readSrc('index.css');
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
    assert.ok(css.includes('rv-chatbot-launcher-pulse'));
    assert.ok(css.includes('rv-chatbot-panel-open'));
  });
});
