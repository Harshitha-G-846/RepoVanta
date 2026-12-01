import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
  GitBranch,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const CODE_LINES = [
  { num: '01', parts: [{ text: 'from ', cls: 'text-[#B08401]' }, { text: 'app.rag ', cls: 'text-[#FAF6F2]' }, { text: 'import ', cls: 'text-[#B08401]' }, { text: 'VectorIndex', cls: 'text-[#D49E8D]' }] },
  { num: '02', parts: [{ text: 'from ', cls: 'text-[#B08401]' }, { text: 'app.ast ', cls: 'text-[#FAF6F2]' }, { text: 'import ', cls: 'text-[#B08401]' }, { text: 'extract_symbols', cls: 'text-[#D49E8D]' }] },
  { num: '03', parts: [{ text: '', cls: '' }] },
  { num: '04', parts: [{ text: 'def ', cls: 'text-[#B08401]' }, { text: 'analyze_module', cls: 'text-[#FAF6F2]' }, { text: '(repo_id: ', cls: 'text-[#DED1BD]' }, { text: 'int', cls: 'text-[#D49E8D]' }, { text: '):', cls: 'text-[#DED1BD]' }] },
  { num: '05', parts: [{ text: '    # Map dependencies & signals', cls: 'text-[#B8A89F] italic' }] },
  { num: '06', parts: [{ text: '    symbols ', cls: 'text-[#FAF6F2]' }, { text: '= extract_symbols(repo_id)', cls: 'text-[#DED1BD]' }] },
  { num: '07', parts: [{ text: '    chunks ', cls: 'text-[#FAF6F2]' }, { text: '= VectorIndex.query(', cls: 'text-[#DED1BD]' }] },
  { num: '08', parts: [{ text: '        query=', cls: 'text-[#DED1BD]' }, { text: '"auth_pipeline"', cls: 'text-[#D49E8D]' }, { text: ',', cls: 'text-[#DED1BD]' }] },
  { num: '09', parts: [{ text: '        top_k=', cls: 'text-[#DED1BD]' }, { text: '6', cls: 'text-[#B08401]' }] },
  { num: '10', parts: [{ text: '    )', cls: 'text-[#DED1BD]' }] },
  { num: '11', parts: [{ text: '    return ', cls: 'text-[#B08401]' }, { text: '{', cls: 'text-[#DED1BD]' }, { text: '"graph"', cls: 'text-[#D49E8D]' }, { text: ': symbols, ', cls: 'text-[#DED1BD]' }, { text: '"rag"', cls: 'text-[#D49E8D]' }, { text: ': chunks}', cls: 'text-[#DED1BD]' }] },
];

const GIT_BARS = [28, 42, 35, 64, 52, 78, 58, 88, 70, 92, 62, 74];

export const ProductPreviewMockup: React.FC = () => {
  return (
    <div
      aria-label="RepoVanta Product Interface Preview"
      className="w-full rounded-lg border border-[#4E3A32] bg-[#30231E] shadow-[0_24px_60px_-15px_rgba(12,8,6,0.75)] overflow-hidden select-none pointer-events-none"
    >
      {/* Top Workbench Header Chrome */}
      <div className="h-9 px-3.5 bg-[#261C18] border-b border-[#4E3A32] flex items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 mr-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#4E3A32]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#4E3A32]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#4E3A32]" />
          </div>
          <span className="text-[#FAF6F2] font-semibold truncate">fastapi / intelligence-core</span>
          <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#3D2C25] border border-[#4E3A32] text-[#DED1BD] text-[10px]">
            <GitBranch className="w-2.5 h-2.5 text-[#B08401]" />
            main
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-[10px] text-[#DED1BD]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#B08401]" />
            Indexed
          </span>
          <span className="hidden sm:inline text-[#B8A89F]">AST · RAG · Sandbox</span>
        </div>
      </div>

      {/* Main Three-Pane Intelligence Workspace */}
      <div className="grid grid-cols-1 sm:grid-cols-12 min-h-[310px] border-b border-[#4E3A32]">
        {/* 1. Repository Explorer */}
        <div className="sm:col-span-3 bg-[#281E1A] border-b sm:border-b-0 sm:border-r border-[#4E3A32] p-2.5 text-[11px] font-mono">
          <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[#B8A89F] mb-2 px-1">
            Explorer
          </div>
          <div className="space-y-1 text-[#DED1BD]">
            <div className="flex items-center gap-1.5 px-1 py-0.5 text-[#FAF6F2]">
              <ChevronDown className="w-3 h-3 text-[#B8A89F]" />
              <FolderOpen className="w-3.5 h-3.5 text-[#B08401]" />
              <span>backend</span>
            </div>
            <div className="pl-4 space-y-1">
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[#3D2C25] border-l-2 border-[#B08401] text-[#FAF6F2]">
                <FileCode2 className="w-3 h-3 text-[#B08401] shrink-0" />
                <span className="truncate">rag_service.py</span>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5">
                <FileCode2 className="w-3 h-3 text-[#D49E8D] shrink-0" />
                <span className="truncate">ast_parser.py</span>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5">
                <FileCode2 className="w-3 h-3 text-[#DED1BD]/80 shrink-0" />
                <span className="truncate">security.py</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-1 py-0.5">
              <ChevronDown className="w-3 h-3 text-[#B8A89F]" />
              <FolderOpen className="w-3.5 h-3.5 text-[#D49E8D]" />
              <span>frontend</span>
            </div>
            <div className="pl-4 space-y-1">
              <div className="flex items-center gap-1.5 px-1.5 py-0.5">
                <FileCode2 className="w-3 h-3 text-[#D49E8D] shrink-0" />
                <span className="truncate">src/App.tsx</span>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5">
                <FileCode2 className="w-3 h-3 text-[#DED1BD]/80 shrink-0" />
                <span className="truncate">src/Explorer.tsx</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-1 py-0.5">
              <ChevronRight className="w-3 h-3 text-[#B8A89F]" />
              <Folder className="w-3.5 h-3.5 text-[#DED1BD]/70" />
              <span>src</span>
            </div>

            <div className="flex items-center gap-1.5 px-1 py-0.5">
              <ChevronRight className="w-3 h-3 text-[#B8A89F]" />
              <Folder className="w-3.5 h-3.5 text-[#DED1BD]/70" />
              <span>tests</span>
            </div>
            <div className="pl-4 flex items-center gap-1.5 px-1.5 py-0.5 text-[#B8A89F]">
              <FileCode2 className="w-3 h-3 shrink-0" />
              <span className="truncate">test_pipeline.py</span>
            </div>
          </div>
        </div>

        {/* 2. Repository Relationship Visualization (Dependency Graph) */}
        <div className="sm:col-span-5 bg-[#251C18] border-b sm:border-b-0 sm:border-r border-[#4E3A32] p-3 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between text-[10px] font-mono text-[#B8A89F] z-10">
            <span className="uppercase tracking-wider">Dependency Map</span>
            <span className="text-[#D49E8D]">14 edges · 6 modules</span>
          </div>

          <svg
            viewBox="0 0 360 225"
            className="w-full h-48 sm:h-52 my-auto"
            role="img"
            aria-label="Repository module dependency graph"
          >
            {/* Subtle structural grid lines */}
            <line x1="0" y1="75" x2="360" y2="75" stroke="#4E3A32" strokeOpacity="0.25" strokeWidth="1" />
            <line x1="0" y1="150" x2="360" y2="150" stroke="#4E3A32" strokeOpacity="0.25" strokeWidth="1" />
            <line x1="120" y1="0" x2="120" y2="225" stroke="#4E3A32" strokeOpacity="0.25" strokeWidth="1" />
            <line x1="240" y1="0" x2="240" y2="225" stroke="#4E3A32" strokeOpacity="0.25" strokeWidth="1" />

            {/* Thin Connecting Dependency Lines */}
            <path
              d="M 72 52 C 120 52, 130 110, 178 110"
              fill="none"
              stroke="#B08401"
              strokeWidth="1.4"
              strokeOpacity="0.7"
              className="rv-graph-edge"
            />
            <path
              d="M 72 170 C 120 170, 130 116, 178 116"
              fill="none"
              stroke="#D49E8D"
              strokeWidth="1.3"
              strokeOpacity="0.65"
              className="rv-graph-edge"
            />
            <path
              d="M 184 110 C 232 110, 238 48, 286 48"
              fill="none"
              stroke="#DED1BD"
              strokeWidth="1.2"
              strokeOpacity="0.55"
            />
            <path
              d="M 184 114 C 236 114, 238 114, 286 114"
              fill="none"
              stroke="#B08401"
              strokeWidth="1.4"
              strokeOpacity="0.75"
              className="rv-graph-edge"
            />
            <path
              d="M 184 118 C 234 118, 238 180, 286 180"
              fill="none"
              stroke="#D49E8D"
              strokeWidth="1.3"
              strokeOpacity="0.65"
              className="rv-graph-edge"
            />

            {/* Left Layer Nodes */}
            <g>
              <rect x="16" y="34" width="96" height="34" rx="4" fill="#30231E" stroke="#B08401" strokeWidth="1.2" />
              <circle cx="28" cy="51" r="3.5" fill="#B08401" className="rv-graph-node" />
              <text x="38" y="48" fill="#FAF6F2" fontSize="9.5" fontFamily="monospace" fontWeight="600">
                routes.py
              </text>
              <text x="38" y="60" fill="#B8A89F" fontSize="7.5" fontFamily="monospace">
                API Router
              </text>
            </g>

            <g>
              <rect x="16" y="152" width="96" height="34" rx="4" fill="#30231E" stroke="#D49E8D" strokeWidth="1.1" />
              <circle cx="28" cy="169" r="3.5" fill="#D49E8D" className="rv-graph-node" />
              <text x="38" y="166" fill="#FAF6F2" fontSize="9.5" fontFamily="monospace" fontWeight="600">
                ast_parser
              </text>
              <text x="38" y="178" fill="#B8A89F" fontSize="7.5" fontFamily="monospace">
                42 symbols
              </text>
            </g>

            {/* Center Core Hub Node */}
            <g>
              <rect x="132" y="92" width="102" height="42" rx="4" fill="#3D2C25" stroke="#B08401" strokeWidth="1.6" />
              <circle cx="144" cy="108" r="4" fill="#B08401" className="rv-graph-node" />
              <text x="154" y="111" fill="#FAF6F2" fontSize="10" fontFamily="monospace" fontWeight="700">
                rag_service
              </text>
              <text x="144" y="125" fill="#D49E8D" fontSize="7.5" fontFamily="monospace">
                ChromaDB + Citations
              </text>
            </g>

            {/* Right Target Nodes */}
            <g>
              <rect x="256" y="30" width="92" height="34" rx="4" fill="#30231E" stroke="#DED1BD" strokeOpacity="0.6" strokeWidth="1" />
              <circle cx="268" cy="47" r="3.5" fill="#DED1BD" />
              <text x="277" y="45" fill="#FAF6F2" fontSize="9" fontFamily="monospace" fontWeight="600">
                quality
              </text>
              <text x="277" y="56" fill="#B8A89F" fontSize="7.5" fontFamily="monospace">
                Ruff pass
              </text>
            </g>

            <g>
              <rect x="256" y="97" width="92" height="34" rx="4" fill="#30231E" stroke="#B08401" strokeWidth="1.1" />
              <circle cx="268" cy="114" r="3.5" fill="#B08401" className="rv-graph-node" />
              <text x="277" y="112" fill="#FAF6F2" fontSize="9" fontFamily="monospace" fontWeight="600">
                learning
              </text>
              <text x="277" y="123" fill="#B8A89F" fontSize="7.5" fontFamily="monospace">
                Level 2/3
              </text>
            </g>

            <g>
              <rect x="256" y="164" width="92" height="34" rx="4" fill="#30231E" stroke="#D49E8D" strokeWidth="1.1" />
              <circle cx="268" cy="181" r="3.5" fill="#D49E8D" />
              <text x="277" y="179" fill="#FAF6F2" fontSize="9" fontFamily="monospace" fontWeight="600">
                bandit
              </text>
              <text x="277" y="190" fill="#B8A89F" fontSize="7.5" fontFamily="monospace">
                0 Critical
              </text>
            </g>
          </svg>

          <div className="flex items-center gap-4 text-[10px] font-mono text-[#B8A89F]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#B08401]" /> Core Modules
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#D49E8D]" /> Signals
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#DED1BD]" /> Quality
            </span>
          </div>
        </div>

        {/* 3. Code Preview */}
        <div className="sm:col-span-4 bg-[#211A17] p-2.5 flex flex-col justify-between font-mono text-[10.5px]">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#4E3A32]/80">
            <span className="text-[#FAF6F2] font-medium">rag_service.py</span>
            <span className="text-[10px] text-[#B08401]">Python</span>
          </div>

          <div className="space-y-1 leading-relaxed overflow-hidden">
            {CODE_LINES.map((line) => (
              <div key={line.num} className="flex items-start gap-2.5">
                <span className="text-[#B8A89F]/55 select-none w-4 text-right shrink-0">{line.num}</span>
                <span className="whitespace-pre truncate">
                  {line.parts.map((p, idx) => (
                    <span key={idx} className={p.cls}>
                      {p.text}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-2 pt-2 border-t border-[#4E3A32]/70 flex items-center justify-between text-[10px] text-[#B8A89F]">
            <span>Fn: analyze_module</span>
            <span className="text-[#D49E8D]">Citation #L4-L11</span>
          </div>
        </div>
      </div>

      {/* 4. Analytics Preview Strip */}
      <div className="bg-[#2C201C] px-4 py-3 grid grid-cols-2 lg:grid-cols-4 gap-3 items-center text-xs">
        {/* Circular Progress + Learning */}
        <div className="flex items-center gap-2.5">
          <svg width="36" height="36" viewBox="0 0 36 36" className="shrink-0">
            <circle cx="18" cy="18" r="14" fill="none" stroke="#3D2C25" strokeWidth="3.5" />
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="#B08401"
              strokeWidth="3.5"
              strokeDasharray="87.96"
              strokeDashoffset="19.35"
              strokeLinecap="round"
              transform="rotate(-90 18 18)"
            />
            <text x="18" y="21" textAnchor="middle" fill="#FAF6F2" fontSize="9" fontWeight="700" fontFamily="monospace">
              78%
            </text>
          </svg>
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#B8A89F]">
              <GraduationCap className="w-3 h-3 text-[#B08401]" />
              <span>Learning</span>
            </div>
            <div className="text-[11px] font-semibold text-[#FAF6F2] truncate">8/10 Modules</div>
          </div>
        </div>

        {/* Small Git Activity Graph */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#B8A89F]">
            <span className="uppercase tracking-wider">Git Activity</span>
            <span className="font-mono text-[#D49E8D]">142 commits</span>
          </div>
          <div className="h-5 flex items-end gap-1">
            {GIT_BARS.map((h, i) => (
              <div
                key={i}
                style={{ height: `${Math.max(20, h)}%` }}
                className={`flex-1 rounded-t-[1px] ${
                  i % 3 === 0 ? 'bg-[#B08401]' : i % 2 === 0 ? 'bg-[#D49E8D]' : 'bg-[#DED1BD]/45'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Quality Indicators */}
        <div className="space-y-0.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#B8A89F]">
            <Sparkles className="w-3 h-3 text-[#B08401]" />
            <span>Code Quality</span>
          </div>
          <div className="text-[11px] font-semibold text-[#FAF6F2]">Ruff: 96% Clean</div>
          <div className="text-[10px] font-mono text-[#DED1BD]/75">0 syntax errors</div>
        </div>

        {/* Security Findings Summary */}
        <div className="space-y-0.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#B8A89F]">
            <ShieldCheck className="w-3 h-3 text-[#D49E8D]" />
            <span>Security</span>
          </div>
          <div className="text-[11px] font-semibold text-[#FAF6F2]">Bandit: 2 Low</div>
          <div className="text-[10px] font-mono text-[#D49E8D]">0 High / Critical</div>
        </div>
      </div>
    </div>
  );
};
