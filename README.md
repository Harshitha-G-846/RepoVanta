# RepoVanta

**Understand your codebase. See the bigger picture.**

RepoVanta is an AI-powered software repository understanding and analysis platform designed for developers and students. It enables users to import public GitHub repositories, navigate their code structure, understand complex architectural patterns, detect code quality and security vulnerabilities, inspect Git history, and ask context-grounded questions using Retrieval-Augmented Generation (RAG).

---

## Brand Identity & Color System

RepoVanta uses a distinct, warm, professional developer palette:
- **Mustard Gold** (`#B08401`): Primary Accent / Actions / Highlights
- **Dusty Rose** (`#D49E8D`): Secondary Accent / Tags / Citations
- **Warm Beige** (`#DED1BD`): Light Surface Borders / Cards
- **Soft Ivory** (`#FAF6F2`): Light Mode Main Background
- **Deep Brown** (`#683B2B`): Light Mode Main Text
- **Deep Dark Palette** (`#211A17` / `#30231E` / `#3D2C25`): Dark Mode Surfaces

---

## Architecture & Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite, TypeScript, Tailwind CSS, Lucide React Icons |
| **Backend** | Python 3.14+, FastAPI, SQLAlchemy 2.0, PyMySQL, Pydantic v2 |
| **Relational Database** | MySQL 8.0 (Database: `repovanta`) |
| **Repository Processing** | GitPython, Python AST (`ast` module), File Scanner |
| **Vector Database (Phase 3)** | ChromaDB (Persistent storage at `backend/storage/chroma/`) |
| **AI / LLM (Phase 3)** | Groq API (`openai/gpt-oss-120b` / configurable) & Sentence-Transformers |
| **Code Analysis (Phase 4)** | Ruff (Code Quality), Bandit (Security Analysis), GitPython |

---

## Project Structure

```
RepoVanta/
│
├── backend/
│   ├── app/
│   │   ├── api/                     # FastAPI route controllers
│   │   │   ├── routes_health.py     # System & MySQL health diagnostics
│   │   │   ├── routes_dashboard.py  # Live metrics computation
│   │   │   ├── routes_repositories.py # Full repository lifecycle & explorer APIs
│   │   │   ├── routes_chat.py       # Phase 3: AI Assistant & RAG Q&A endpoints
│   │   │   ├── routes_analysis.py   # Phase 4: Code Quality & Security endpoints
│   │   │   ├── routes_git.py        # Phase 5: Git Insights & Evolution endpoints
│   │   │   └── routes_learning.py   # Phase 6: Personalized Learning Path & Quiz endpoints
│   │   ├── core/config.py           # App configuration and settings (.env loader with URL.create)
│   │   ├── database/session.py      # SQLAlchemy session, engine & auto-creation logic
│   │   ├── models/                  # Normalized SQLAlchemy ORM models (13 tables)
│   │   │   ├── repository.py, file.py, symbol.py, analysis.py, commit.py, chat.py, learning.py
│   │   ├── schemas/                 # Pydantic v2 schemas for request/response validation
│   │   │   ├── repository.py, chat.py, analysis.py, git.py, learning.py, __init__.py
│   │   ├── services/                # Business logic services
│   │   │   ├── repository_service.py # Repository business logic & dashboard aggregation
│   │   │   ├── git_service.py       # Phase 5: Incremental Git sync, churn & activity analytics
│   │   │   └── learning_service.py  # Phase 6: AI & structural curriculum generation, quizzes & progress tracking
│   │   ├── repository_processing/   # Phase 2 Core Engine
│   │   │   ├── cloner.py            # GitPython cloning & Windows readonly cleanup handler
│   │   │   ├── scanner.py           # Recursive file scanner with directory & size filters
│   │   │   ├── parser.py            # Python AST parser for classes, functions, and imports
│   │   │   └── manager.py           # Pipeline orchestrator, tree builder & file reader
│   │   ├── rag/                     # Phase 3: RAG & AI Assistant Engine
│   │   │   ├── chunker.py           # AST-aligned code chunker & windowed text chunker
│   │   │   ├── embeddings.py        # Local Sentence Transformers (all-MiniLM-L6-v2)
│   │   │   ├── vector_store.py      # Persistent ChromaDB vector storage & search
│   │   │   ├── indexer.py           # Concurrency-safe background repository indexer
│   │   │   ├── retriever.py         # Semantic search, deduplication & context builder
│   │   │   └── answer_generator.py  # Grounded answer generation using Groq API
│   │   └── analysis/                # Phase 4: Code Quality & Security Analysis Engine
│   │       ├── ruff_analyzer.py     # Ruff linting & style violation analyzer
│   │       ├── bandit_analyzer.py   # Bandit AST security vulnerability analyzer
│   │       ├── redactor.py          # Sensitive credential & secret token redactor
│   │       └── analysis_service.py  # Orchestrator, status tracker & MySQL persistence
│   │
│   ├── storage/
│   │   ├── repositories/            # Dedicated local storage for cloned repositories
│   │   └── chroma/                  # Dedicated persistent vector storage (collections per repo)
│   │
│   ├── tests/                       # Automated pytest test suites (39 tests passing)
│   │   ├── test_api.py
│   │   ├── test_phase2_endpoints.py
│   │   ├── test_processor.py
│   │   ├── test_rag.py
│   │   ├── test_analysis.py         # Phase 4 unit & integration tests
│   │   ├── test_git_insights.py     # Phase 5 Git Insights unit & integration tests
│   │   └── test_learning.py         # Phase 6 Learning Path & Quiz unit & integration tests
│   ├── init_db.py                   # Standalone database initialization script
│   ├── requirements.txt             # Python dependencies
│   ├── .env.example                 # Environment variables template
│   └── .env                         # Active local environment variables
│
├── frontend/
│   ├── public/brand/                # SVG Brand icons & RV monogram
│   └── src/
│       ├── components/              # Reusable UI components
│       │   ├── common/BrandLogo.tsx # Centralized RV Monogram logo
│       │   ├── navigation/          # Sidebar & Header
│       │   ├── repositories/        # ImportRepoModal with live validation
│       │   ├── explorer/            # Code Explorer (FileTreeItem, CodeViewer, SymbolInspector)
│       │   ├── assistant/           # Phase 3: AI Assistant (CitationCard, MarkdownRenderer, StarterPrompts)
│       │   ├── analysis/            # Phase 4: FindingCard, SeverityBadge
│       │   ├── git/                 # Phase 5: CommitActivityChart, CommitHistoryList, CommitDetailsModal, ContributorLeaderboard, FrequentlyChangedFiles
│       │   └── learning/            # Phase 6: GenerateLearningPathModal, ModuleRoadmapCard, LessonContent, LessonQuizCard, LearningRoadmapSidebar
│       ├── contexts/ThemeContext.tsx # Light/Dark theme provider (Default: light)
│       ├── layouts/AppLayout.tsx    # Master responsive layout
│       ├── pages/                   # DashboardPage, RepositoriesPage, CodeExplorerPage, AssistantPage, CodeQualityPage, SecurityPage, GitInsightsPage, LearningDashboardPage, LessonDetailPage, SettingsPage
│       ├── services/api.ts          # Typed API client with tree, symbol, RAG, and analysis endpoints
│       ├── types/index.ts           # TypeScript data interfaces
│       ├── App.tsx                  # Client-side router configuration (/explorer/:repoId, /assistant, /quality, /security)
│       ├── main.tsx, index.css      # Mount point & custom brand styling
│       └── vite.config.ts           # Vite proxy configuration
│
├── .gitignore                       # Safety rules excluding cloned code, venvs, and secrets
└── README.md                        # Documentation and run instructions
```

---

## Quickstart Guide (Windows)

### Prerequisites
1. **Python 3.10+** (verified on Python 3.14)
2. **Node.js 18+** & **npm** (verified on Node v26)
3. **MySQL Server 8.0+** running locally on port `3306`
4. **Git** installed and available in PATH

---

### Step 1: Run Backend Server

From the `backend` folder:
```powershell
cd d:\Project\MiniProject\backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- Interactive Swagger API Documentation: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- API Health Status: [http://127.0.0.1:8000/api/v1/health](http://127.0.0.1:8000/api/v1/health)

---

### Step 2: Run Frontend Application

Open a second terminal window in the `frontend` folder:
```powershell
cd d:\Project\MiniProject\frontend
npm run dev
```
Open your browser and navigate to:
**[http://localhost:5173](http://localhost:5173)**

---

## Phase 2 Features Implemented

1. **GitHub Repository Cloning**:
   - Clones public repositories safely using GitPython into `backend/storage/repositories/{owner}_{name}_{id}`.
   - Non-blocking background execution with live status updates (`pending` -> `cloning` -> `processing` -> `completed` / `failed`).
   - Bulletproof Windows deletion handler overcoming read-only Git object permissions.
2. **Recursive File Scanner**:
   - Excludes `.git`, `__pycache__`, virtual environments, `node_modules`, build artifacts, and binary files.
   - Computes relative paths, file types, line counts, and file sizes.
   - Strict path traversal prevention ensuring file access stays within the repository root.
3. **Python AST Parsing**:
   - Parses Python files using Python's built-in `ast` module.
   - Extracts functions, methods, classes, function signatures, docstrings, parameters, and imports.
   - Stores extracted symbols in the `code_symbols` MySQL table.
   - Catches syntax errors gracefully without halting repository processing.
4. **Interactive Code Explorer**:
   - 3-pane responsive layout:
     - **Left Pane**: Collapsible Folder and File Tree with search filter and file-type icons.
     - **Center Pane**: Monospaced Code Viewer with line numbers, breadcrumbs, and clipboard copy.
     - **Right Pane**: AST Symbol Inspector with tabs for Classes, Functions, and Imports. Clicking any symbol jumps directly to the line in the code viewer!
5. **My Repositories & Real-time Polling**:
   - Live badge indicators showing cloning and processing states.
   - "Explore Code" action navigating directly to the explorer for completed repositories.
   - Full repository deletion removing physical directories and cascading MySQL records.

---

## Phase 3 Features Implemented (AI Assistant & RAG)

1. **AST-Aligned Code Chunking Engine (`backend/app/rag/chunker.py`)**:
   - Breaks code along logical boundaries (classes, functions, methods, and module headers) using extracted AST metadata.
   - Chunks documentation (`README.md`, `.txt`, `.rst`) and configs (`.toml`, `.yaml`, `.ini`) with sliding window and overlap.
   - Deterministic chunk IDs (`repo_{id}:{file_path}:{start}_{end}`) ensuring reproducible, deduplicated storage.
2. **Local Embedding Generation (`backend/app/rag/embeddings.py`)**:
   - Powered by `sentence-transformers/all-MiniLM-L6-v2`.
   - Runs 100% locally with zero paid API costs, automatic local caching, and vector L2 normalization.
3. **Isolated Vector Storage with ChromaDB (`backend/app/rag/vector_store.py`)**:
   - Persistent vector storage in `backend/storage/chroma/`.
   - Distinct, isolated collections per repository (`repovanta_repo_{id}`) with cosine similarity metric (`hnsw:space: cosine`).
   - Clean cascading deletion when a repository is deleted from RepoVanta.
4. **Non-blocking Background Indexer & Live Status Tracker (`backend/app/rag/indexer.py`)**:
   - Indexes repositories asynchronously via FastAPI `BackgroundTasks`.
   - Dedicated indexing lifecycle tracker (`not_indexed` -> `indexing` -> `indexed` / `failed`) independent of Phase 2 repository processing.
   - Real-time chunk counting and thread-safe concurrency locking.
5. **RAG Retrieval & Answer Generation with Groq API (`backend/app/rag/retriever.py` & `backend/app/rag/answer_generator.py`)**:
   - Dense semantic search retrieving top relevant code chunks.
   - Grounded LLM generation via the official `groq` SDK (`openai/gpt-oss-120b`).
   - Strict citation grounding prompt requiring verifiable file paths and line ranges.
   - Graceful fallback when `GROQ_API_KEY` is not configured or when insufficient context exists.
6. **Frontend AI Assistant Page (`/assistant`)**:
   - Repository switcher with real-time vector indexing status badge ("Index Repository" button, auto-polling).
   - Multi-turn conversation threads sidebar with "+ New Conversation" button.
   - Interactive starter question cards for instant repository exploration.
   - Rich Markdown answer formatting with code blocks and copy buttons.
   - Clickable source citations with line numbers (`L45-80`), chunk types, and snippet previews.
   - **Click-to-Explorer Navigation**: Clicking "View in Explorer" on any citation opens the exact file in the Code Explorer (`/explorer/:repoId?file=...&line=...&end_line=...`) and scrolls to and highlights the cited line range!

---

## Phase 4 Features Implemented (Code Quality & Security Analysis)

1. **Ruff Static Code Quality Analyzer (`backend/app/analysis/ruff_analyzer.py`)**:
   - Controlled subprocess invocation (`ruff check <dir> --output-format=json --no-fix`) using safe argument lists.
   - Detects linting violations, unused imports (`F401`), syntax deprecations, and code style violations without executing code.
   - Extracts rule code, rule name, message, severity (`error`, `warning`, `info`), file path, line and column numbers.
2. **Bandit Static Security Analyzer (`backend/app/analysis/bandit_analyzer.py`)**:
   - Controlled subprocess invocation (`bandit -r <dir> -f json -q`) using safe argument lists.
   - Identifies security vulnerabilities including hardcoded passwords (`B105`/`B106`), dangerous subprocess executions (`B602` `shell=True`), insecure temporary files, and unsafe deserialization.
   - Extracts Bandit test ID, test name, severity (`high`, `medium`, `low`), confidence level, file path, line numbers, and code snippet.
3. **Secret Redaction Engine (`backend/app/analysis/redactor.py`)**:
   - Defensively redacts sensitive credentials, API keys, tokens (`ghp_`, `gsk_`, `sk-`, `AKIA`), Bearer tokens, and connection strings from finding messages and source snippets.
4. **Analysis Orchestrator & Safe Persistence (`backend/app/analysis/analysis_service.py`)**:
   - Independent tool execution: a failure in Ruff does not block Bandit, and vice-versa.
   - Python support verification: clearly reports unsupported status when no Python files exist instead of reporting false zero-issue passes.
   - Atomic replacement: successfully replaces previous findings for the same tool without duplicating records, while preserving previous findings if a new analysis fails.
5. **Real-time Live Dashboard Metrics (`backend/app/services/repository_service.py`)**:
   - Real, live SQL aggregation of total quality findings, total security vulnerabilities, and high-severity issues on the main dashboard with direct shortcuts.
6. **Frontend Code Quality (`/quality`) and Security Analysis (`/security`) Pages**:
   - Repository selector with real-time status badges and "Run Analysis" buttons.
   - Breakdown metric cards (Total, Errors, Warnings, High Severity, Medium, Low).
   - Filter bar with severity tabs and real-time file search filter.
   - Detailed finding cards with expandable code snippets, line numbers, and severity badges.
   - **Click-to-Explorer Navigation**: Every finding includes a "View in Explorer" action that navigates to `/explorer/:repoId?file=...&line=...` and highlights the exact cited code lines in the 3-pane Code Explorer.

---

## Phase 5 Features Implemented (Git Insights & Repository Evolution)

1. **Incremental Git History Synchronization (`backend/app/services/git_service.py`)**:
   - Safe, local GitPython read-only commit parsing with branch tracking and secret redaction.
   - Extracts full commit hash, short hash, parent hash, author name, author email, commit timestamp, and commit message.
   - Tracks file changes (`added`, `modified`, `deleted`, `renamed`) and line churn (`insertions`, `deletions`).
   - Incremental synchronization: skips already indexed commits using unique database constraints (`repository_id`, `commit_hash`) to avoid duplicate records.
2. **Repository Evolution Metrics & Churn Analytics**:
   - Calculates aggregate metrics: Total Commits, Total Contributors, Active Contributors (30-day window relative to project lifecycle), Total Files Changed, Total Additions, and Total Deletions.
   - Date-grouped commit activity trends with time range filtering (`7d`, `30d`, `90d`, `all`).
3. **Searchable & Filterable Commit History**:
   - Search commits by commit message substring or hash.
   - Filter commits by specific author with paginated browsing.
   - Safe, bounded diff preview for inspected commits (capped at 10 files, 300 lines/file, 60KB total) with automated credential redaction.
4. **Contributor Leaderboard & Recent Activity Drawer**:
   - Ranked author leaderboard by commit volume with lines added/deleted metrics and contribution timeline.
   - Inspect individual contributor profiles and view their latest 10 commits.
5. **Frequently Changed Files (Hotspots)**:
   - Identifies frequently modified files with commit frequency badges, churn numbers, and last modified dates.
   - **Click-to-Explorer Integration**: Directly jump into the 3-pane Code Explorer for any existing hotspot file (`/explorer/:repoId?file=...`).
6. **Dashboard Integration & Sidebar Activation**:
   - Live Git summary metrics on the main dashboard (`/`) displaying Total Commits Analyzed, Contributors, and History Sync Status.
   - Active "Git Insights" sidebar navigation item (`/git-insights`).

---

## Phase 6 Features Implemented (Personalized Learning Path & Interactive Platform)

1. **Personalized Learning Path Generator (`backend/app/services/learning_service.py`)**:
   - Customizable by **Experience Level** (`Beginner`, `Intermediate`, `Advanced`), **Learning Goal** (`Architecture`, `Backend`, `Frontend`, `AI/ML`, `Complete Project`), and **Daily Time** (15, 30, 60 minutes).
   - AI-powered curriculum generation using Groq API (`openai/gpt-oss-120b`) with a fully verified deterministic fallback engine.
   - Grounded strictly in verified repository files, AST classes, functions, and line numbers without hallucinations.
2. **Multi-Module Roadmap & Lesson Progression**:
   - Sequenced modules covering Project Foundations, Domain Modeling, Core Functions, Services & Security, and Practical Extensibility.
   - Each lesson includes clear learning objectives, estimated duration, beginner-friendly explanation, verified code snippets, and key takeaways.
3. **Interactive Lesson Experience with Code Explorer Integration (`/learning/:pathId/lesson/:lessonId`)**:
   - Syntax-styled code examples with one-click clipboard copying.
   - Verified source references cards with direct **"Open in Code Explorer"** actions navigating to `/explorer/:repoId?file=...&line=...` with line-range highlighting.
   - Step-by-step practical hands-on exercises to guide real exploration.
4. **Dynamic Knowledge Checks & Quizzes (`backend/app/models/learning.py`)**:
   - Multi-choice quizzes generated from real repository concepts (4 options per question).
   - Instant grading, passing score validation (>= 60%), per-question explanations, and retake functionality.
   - Automatic lesson completion on passing a quiz.
5. **Persistent Progress Tracking in MySQL**:
   - Stores progress across sessions: completed lessons, overall completion percentage, module stats, and last accessed lesson.
   - "Resume Learning" button immediately redirects to the next incomplete lesson.
6. **Dedicated Learning Dashboard (`/learning`)**:
   - Repository switcher with real-time curriculum status.
   - Hero overview banner with progress bar, goal badges, and quick resume action.
   - Module roadmap cards with lesson checklist, completion checkmarks, and duration indicators.
   - Customization modal for instant regeneration or goal switching.
   - Active "Learning Path" sidebar navigation item.

---

## Phase 7 Features Implemented (Learning Experience Enhancement & UI Refinement)

1. **Complete Pedagogical Lesson Sequence**:
   - Structured flow: *Learn the concept → Understand the actual project code → Practise → Take a quiz → Complete a challenge*.
   - **Section A: Introduction & Relevance**: Explains why the concept matters, where it is used in the repository, and learning objectives.
   - **Section B: Concept Explanation**: Beginner-friendly explanations with real-world analogies and clear terminology.
   - **Section C: Understand the Actual Project Code**: Grounded in verified repository files, AST symbols, line numbers, syntax-highlighted snippets, line-by-line breakdown, and direct **"View in Code Explorer"** actions.
   - **Section D: Practical Coding Exercise (`CodingExerciseCard`)**: Structured code completion, bug fixing, and output prediction with starter code, hints, test cases, and real-time evaluation.
   - **Section E: Topic-based Quiz (`LessonQuizCard`)**: Multiple-choice knowledge checks with instant grading, hints, detailed explanations, and retakes.
   - **Section F: Milestone Mini-Challenge (`MiniChallengeCard`)**: Module capstones combining concepts across modules with scenario framing, starter code, and criteria verification.
2. **Safe, Isolated Code Evaluation**:
   - **Zero Untrusted Code Execution**: Evaluates submitted code safely through Python AST parsing, token matching, and structural assertions without executing untrusted code or arbitrary `exec()`.
3. **Educational Markdown & Dedicated Terminal Output Renderer (`EducationalMarkdownRenderer`)**:
   - Renders headings (`#`, `##`, `###`, `####`), ordered/unordered lists, bold text, inline code badges, and callout blocks (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`).
   - Dedicated **Terminal Console / Program Output** container for ```console and ```output code blocks with title bar, monospace font, syntax coloring for commands and test outputs, line numbers, and horizontal scrolling.
4. **Separate Activity Progress Tracking**:
   - Tracked independently in MySQL and displayed in a 5-card activity grid on the Learning Dashboard (`/learning`):
     1. Lessons completed (`X / Y`)
     2. Coding exercises completed (`X / Y`)
     3. Quiz score average (`X%` or `No attempts`)
     4. Mini challenges completed (`X / Y`)
     5. Modules completed (`X / Y`)
     6. Overall curriculum progress bar (`X%`)
5. **Collapsible Sidebar with Smooth Layout Transition**:
   - Sidebar expand/collapse toggle button with icon-only monogram mode (`w-20`) vs full expanded mode (`w-64`).
   - Floating tooltips on navigation items when collapsed.
   - Persistent collapse state stored in `localStorage` (`repovanta_sidebar_collapsed`).
   - Smooth layout transitions without horizontal layout shifting in `AppLayout`.
6. **Revamped Settings Page (`/settings`)**:
   - **Appearance & Theme**: Instant switching between Soft Ivory (Light) and Deep Brown (Dark) palettes.
   - **Learning Preferences**: Configure default experience level, learning goal, and daily study commitment (15, 30, 60 mins/day), persisted to MySQL.
   - **AI Assistant Preferences**: Live Groq configuration status, model display (`openai/gpt-oss-120b`), and security guarantee.
   - **Repository Storage & Safety Policy**: Storage paths, retention policy, and explanation of safe AST static analysis.
   - **Database Diagnostics**: Live MySQL ping check, connection health, total repositories count, and platform version.
   - **Local Storage & Privacy**: Transparent display of cached keys and one-click cache clearing dialog.

---

## Running Automated Backend Tests

RepoVanta includes a comprehensive 41-test automated test suite covering all seven implemented phases:

```powershell
cd d:\Project\MiniProject\backend
python -m pytest tests/
```
Expected result: `41 passed in ~25s`.


