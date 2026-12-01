import os
import re
import json
import logging
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol

logger = logging.getLogger(__name__)

CANONICAL_REPOSITORY_TYPES = {
    "software_project": {
        "id": "software_project",
        "display_name": "Software Application / Project",
        "description": "Full-stack application, backend service, web/mobile app, or software system.",
        "icon": "Layers",
    },
    "dsa_collection": {
        "id": "dsa_collection",
        "display_name": "Algorithm & Data Structure Collection",
        "description": "Educational collection of algorithms, data structures, and problem solutions.",
        "icon": "Binary",
    },
    "educational_resource": {
        "id": "educational_resource",
        "display_name": "Educational / Tutorial / Learning Resource",
        "description": "Course materials, tutorials, guides, or instructional programming walk-throughs.",
        "icon": "GraduationCap",
    },
    "library_framework": {
        "id": "library_framework",
        "display_name": "Library / Framework",
        "description": "Reusable package, SDK, library, or framework distributed for other developers.",
        "icon": "Package",
    },
    "documentation": {
        "id": "documentation",
        "display_name": "Documentation / Knowledge Base",
        "description": "Curated technical documentation, wikis, cheat sheets, or knowledge repositories.",
        "icon": "BookOpen",
    },
    "research_dataset": {
        "id": "research_dataset",
        "display_name": "Dataset / Research Repository",
        "description": "Academic research code, datasets, machine learning experiments, or Jupyter notebooks.",
        "icon": "Database",
    },
    "developer_tool": {
        "id": "developer_tool",
        "display_name": "Developer Tool / CLI",
        "description": "Command-line utility, developer automation, script collection, or build tool.",
        "icon": "Terminal",
    },
    "general_other": {
        "id": "general_other",
        "display_name": "Other / General Repository",
        "description": "General-purpose repository or miscellaneous code collection.",
        "icon": "FolderGit2",
    },
}

PURPOSE_LEARNING_GOALS: Dict[str, List[Dict[str, str]]] = {
    "software_project": [
        {"key": "architecture", "name": "Project Architecture & Structure", "description": "Module topology, entry points, system boundaries, and architectural patterns."},
        {"key": "frontend", "name": "Frontend Development", "description": "Client-side components, state management, layouts, and UX workflows."},
        {"key": "backend", "name": "Backend Development", "description": "Server routing, business logic, services, and operational middleware."},
        {"key": "database", "name": "Database Design & Integration", "description": "Schema definitions, ORM models, migrations, and query patterns."},
        {"key": "api_development", "name": "API Development", "description": "REST endpoints, request/response contracts, and API validation."},
        {"key": "security", "name": "Authentication & Security", "description": "Access control, token verification, input sanitization, and secrets handling."},
        {"key": "testing", "name": "Testing & Debugging", "description": "Test suites, unit testing, mock fixtures, and error handling."},
        {"key": "devops", "name": "Deployment & DevOps", "description": "Containerization, CI/CD pipelines, configuration, and environment setup."},
    ],
    "educational_resource": [
        {"key": "core_concepts", "name": "Understand Core Concepts", "description": "Grasp foundational definitions, terminology, and key instructional models."},
        {"key": "sequential_topics", "name": "Learn Topics in Sequence", "description": "Progressively build knowledge chapter by chapter or module by module."},
        {"key": "practical_examples", "name": "Understand Practical Examples", "description": "Study illustrated sample problems, worked demonstrations, and walkthroughs."},
        {"key": "exercises_practice", "name": "Apply Concepts Through Exercises", "description": "Solidify skills through guided programming tasks and hands-on coding."},
        {"key": "knowledge_review", "name": "Review and Reinforce Knowledge", "description": "Synthesize acquired concepts with summaries, key takeaways, and quizzes."},
    ],
    "dsa_collection": [
        {"key": "data_structures", "name": "Data Structures", "description": "Arrays, linked lists, stacks, queues, trees, and graphs."},
        {"key": "algorithms", "name": "Algorithms & Problem Solving", "description": "Core problem-solving techniques and algorithmic design patterns."},
        {"key": "algorithms_problem_solving", "name": "Algorithms & Problem Solving", "description": "Core problem-solving techniques and algorithmic design patterns."},
        {"key": "time_space_complexity", "name": "Time and Space Complexity", "description": "Big-O asymptotic bounds, performance tradeoffs, and complexity proofs."},
        {"key": "searching_sorting", "name": "Searching and Sorting", "description": "Binary search, quicksort, mergesort, selection sort, and traversal patterns."},
        {"key": "recursion_backtracking", "name": "Recursion and Backtracking", "description": "Recursive decomposition, permutation trees, and pruning state spaces."},
        {"key": "dynamic_programming", "name": "Dynamic Programming", "description": "Overlapping subproblems, optimal substructure, memoization, and tabulation."},
        {"key": "graph_tree_algorithms", "name": "Graph and Tree Algorithms", "description": "BST operations, DFS/BFS traversals, shortest paths, and spanning trees."},
        {"key": "competitive_programming", "name": "Competitive Programming Techniques", "description": "Edge case mastery, bit manipulation, two pointers, and sliding window."},
        {"key": "complete", "name": "Comprehensive DSA Mastery", "description": "Full topic-by-topic progression across all data structures and algorithms."},
    ],
    "library_framework": [
        {"key": "library_architecture", "name": "Library Architecture", "description": "Internal package decomposition, component decoupling, and lifecycle management."},
        {"key": "core_apis", "name": "Core APIs and Functions", "description": "Exported classes, primary function signatures, and method contracts."},
        {"key": "usage_patterns", "name": "Usage Patterns", "description": "Idiomatic patterns, composition guidelines, and common client workflows."},
        {"key": "internal_implementation", "name": "Internal Implementation", "description": "Deep dive into internal algorithms, engine helpers, and state machines."},
        {"key": "config_extension", "name": "Configuration and Extension", "description": "Custom hooks, plugin mechanisms, subclassing, and configuration overrides."},
        {"key": "integration_examples", "name": "Practical Integration Examples", "description": "End-to-end integration with third-party tools and client applications."},
    ],
    "documentation": [
        {"key": "doc_structure", "name": "Understand Documentation Structure", "description": "Navigate sections, indexes, reference tables, and topic hierarchies."},
        {"key": "doc_sequential", "name": "Learn Topics Sequentially", "description": "Follow the structured handbook or guide in logical reading sequence."},
        {"key": "technical_concepts", "name": "Understand Technical Concepts", "description": "Clarify domain terminology, protocol specifications, and design rationale."},
        {"key": "practical_tutorials", "name": "Follow Practical Tutorials", "description": "Step-by-step instructional guides demonstrating specific workflows."},
        {"key": "advanced_topics", "name": "Explore Advanced Topics", "description": "In-depth specifications, architectural whitepapers, and operational nuances."},
    ],
    "research_dataset": [
        {"key": "dataset_exploration", "name": "Dataset Structure and Exploration", "description": "Feature schemas, distributions, target variables, and statistical properties."},
        {"key": "data_preprocessing", "name": "Data Preprocessing", "description": "Data cleaning, imputation, transformation, and normalization pipelines."},
        {"key": "research_methodology", "name": "Research Methodology", "description": "Hypothesis framing, experimental design, and analytical frameworks."},
        {"key": "model_understanding", "name": "Model or Algorithm Understanding", "description": "Computational model architecture, loss functions, and optimization routines."},
        {"key": "evaluation_metrics", "name": "Evaluation and Metrics", "description": "Benchmarking criteria, confusion matrices, accuracy, and error analysis."},
        {"key": "reproducibility", "name": "Reproducibility", "description": "Execution environments, dependency pinning, and replication pipelines."},
    ],
    "developer_tool": [
        {"key": "tool_architecture", "name": "Tool Architecture", "description": "CLI harness design, sub-process dispatch, and utility engines."},
        {"key": "core_functionality", "name": "Core Functionality", "description": "Primary task execution, file transforms, linting, or code analysis."},
        {"key": "cli_interface", "name": "Command-Line Interface", "description": "Flag parsing, arguments, options, interactive prompts, and terminal output."},
        {"key": "tool_configuration", "name": "Configuration", "description": "Config files (.toml, .yaml, .json), environment variables, and CLI overrides."},
        {"key": "internal_workflows", "name": "Internal Workflows", "description": "Pipeline execution, multi-stage tasks, and process orchestration."},
        {"key": "tool_extensibility", "name": "Extensibility and Integration", "description": "Custom formatters, plugin interfaces, API hooks, and automation integrations."},
    ],
    "general_other": [
        {"key": "repository_overview", "name": "Repository Overview", "description": "High-level summary of repository contents, scope, and objectives."},
        {"key": "core_concepts_general", "name": "Core Concepts", "description": "Primary ideas, techniques, and domain rules implemented in the repo."},
        {"key": "important_files", "name": "Important Files and Modules", "description": "Key entrypoints, utility scripts, and primary implementation files."},
        {"key": "practical_examples_general", "name": "Practical Examples", "description": "Demonstrations and sample use cases found in the repository."},
        {"key": "code_exploration", "name": "Code Exploration", "description": "Deep dive into classes, functions, and cross-file dependencies."},
    ],
}


class RepositoryClassifier:
    """
    Intelligent repository classifier that analyzes README content, folder structures,
    file extensions, dependencies, and Python AST symbols to determine repository purpose.
    Uses Groq LLM if available with a verified deterministic heuristic fallback.
    """

    @classmethod
    def get_canonical_types(cls) -> Dict[str, Dict[str, Any]]:
        return CANONICAL_REPOSITORY_TYPES

    @classmethod
    def get_all_learning_goals(cls) -> Dict[str, List[Dict[str, str]]]:
        result = {}
        for k, goals in PURPOSE_LEARNING_GOALS.items():
            result[k] = [
                {
                    "key": g["key"],
                    "name": g.get("name") or g.get("label", g["key"]),
                    "label": g.get("label") or g.get("name", g["key"]),
                    "description": g.get("description", ""),
                }
                for g in goals
            ]
        return result

    @classmethod
    def get_learning_goals(cls, purpose: Optional[str]) -> List[Dict[str, str]]:
        all_goals = cls.get_all_learning_goals()
        eff = purpose if (purpose and purpose in all_goals) else "software_project"
        return all_goals.get(eff, all_goals["software_project"])

    @classmethod
    def get_display_name(cls, type_id: Optional[str]) -> str:
        if not type_id:
            return CANONICAL_REPOSITORY_TYPES["software_project"]["display_name"]
        item = CANONICAL_REPOSITORY_TYPES.get(type_id)
        return item["display_name"] if item else type_id.replace("_", " ").title()

    @classmethod
    def classify_repository(cls, db: Session, repo: Repository) -> Dict[str, Any]:
        """
        Classifies a repository by analyzing database records (files, symbols)
        and local clone artifacts (README, config files).
        Updates and persists classification fields on the repository record.
        """
        files = db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo.id).all()
        file_paths = [f.file_path for f in files]

        symbols = db.query(CodeSymbol).filter(CodeSymbol.repository_id == repo.id).all()

        readme_text = ""
        clone_root = repo.clone_path or ""
        if clone_root and os.path.isdir(clone_root):
            for candidate in ["README.md", "readme.md", "README.rst", "README.txt", "README"]:
                cand_path = os.path.join(clone_root, candidate)
                if os.path.isfile(cand_path):
                    try:
                        with open(cand_path, "r", encoding="utf-8", errors="ignore") as f:
                            readme_text = f.read(4000)
                        break
                    except Exception:
                        pass

        intel = {
            "name": repo.name,
            "owner": repo.owner,
            "description": repo.description or "",
            "file_paths": file_paths,
            "symbols": symbols,
            "readme": readme_text,
            "clone_root": clone_root,
        }

        classification = cls.classify_from_intelligence(intel)

        # Update repository record
        repo.repository_type = classification["detected_type"]
        repo.type_confidence = classification["confidence"]
        repo.type_explanation = classification["explanation"]
        db.commit()

        logger.info(
            f"Classified repository {repo.owner}/{repo.name} as '{classification['detected_type']}' "
            f"(confidence {classification['confidence']:.2f}): {classification['explanation']}"
        )

        return classification

    @classmethod
    def classify_from_intelligence(cls, intel: Dict[str, Any]) -> Dict[str, Any]:
        """
        Pure intelligence classification method with optional AI augmentation
        and verified deterministic heuristic scoring.
        """
        # Try AI classification if configured
        api_key = settings.GROQ_API_KEY.strip() if settings.GROQ_API_KEY else ""
        if api_key:
            try:
                ai_result = cls._classify_with_groq(intel, api_key)
                if ai_result and ai_result.get("detected_type") in CANONICAL_REPOSITORY_TYPES:
                    return ai_result
            except Exception as e:
                logger.warning(f"Groq classification failed or timed out: {e}. Using deterministic heuristic.")

        # Deterministic heuristic classification
        return cls._classify_heuristic(intel)

    @classmethod
    def _classify_heuristic(cls, intel: Dict[str, Any]) -> Dict[str, Any]:
        """
        Robust, rule-based classifier scoring across multiple structural,
        lexical, and semantic evidence signals.
        """
        file_paths = [p.replace("\\", "/").lower() for p in intel.get("file_paths", [])]
        repo_name = (intel.get("name") or "").lower()
        repo_desc = (intel.get("description") or "").lower()
        readme = (intel.get("readme") or "").lower()
        symbols = intel.get("symbols", [])

        # Combined text corpus for keyword analysis
        text_corpus = f"{repo_name} {repo_desc} {readme[:3000]}"

        scores: Dict[str, float] = {k: 0.0 for k in CANONICAL_REPOSITORY_TYPES.keys()}
        signals: List[str] = []

        # ---------------------------------------------------------
        # Signal 1: DSA / Algorithms & Data Structures
        # ---------------------------------------------------------
        dsa_keywords = [
            "dsa", "data structure", "data-structure", "datastructure", "algorithm",
            "leetcode", "hackerrank", "codeforces", "competitive programming",
            "linked list", "linkedlist", "binary search", "binary tree", "sorting",
            "searching", "dynamic programming", "graph traversal", "stack", "queue",
            "heap", "trie", "big-o", "time complexity", "space complexity"
        ]
        dsa_dir_patterns = [
            "array", "linked_list", "linkedlist", "stack", "queue", "tree", "trees",
            "bst", "graph", "graphs", "heap", "sorting", "searching", "dp",
            "dynamic_programming", "recursion", "algorithms", "algorithm",
            "data_structures", "data_structure", "problems", "solutions", "backtracking"
        ]
        dsa_file_patterns = [
            "binary_search", "bubble_sort", "merge_sort", "quick_sort", "selection_sort",
            "insertion_sort", "singly_linked_list", "doubly_linked_list", "linked_list",
            "bst.py", "binary_tree", "dijkstra", "bfs.py", "dfs.py", "knapsack",
            "fibonacci", "two_sum", "valid_parentheses", "lru_cache"
        ]
        dsa_symbol_names = [
            "node", "listnode", "treenode", "linkedlist", "stack", "queue",
            "binarysearchtree", "bst", "graph", "bubble_sort", "quick_sort",
            "merge_sort", "binary_search", "linear_search", "dfs", "bfs", "heapify"
        ]

        dsa_kw_matches = [kw for kw in dsa_keywords if kw in text_corpus]
        if dsa_kw_matches:
            scores["dsa_collection"] += min(len(dsa_kw_matches) * 12.0, 48.0)
            signals.append(f"DSA keywords found in README/metadata: {', '.join(dsa_kw_matches[:4])}")

        matched_dsa_dirs = set()
        for path in file_paths:
            parts = path.split("/")
            for part in parts[:-1]:
                if any(dp == part or part.startswith(dp) or dp in part for dp in dsa_dir_patterns):
                    matched_dsa_dirs.add(part)

        if matched_dsa_dirs:
            scores["dsa_collection"] += min(len(matched_dsa_dirs) * 15.0, 50.0)
            signals.append(f"Topic-based algorithm/data-structure directories: {', '.join(list(matched_dsa_dirs)[:4])}")

        def _sym_name(s) -> str:
            if hasattr(s, "name"):
                return s.name or ""
            if isinstance(s, dict):
                return s.get("name") or ""
            return str(s)

        matched_dsa_files = [p for p in file_paths if any(df in p for df in dsa_file_patterns)]
        if matched_dsa_files:
            scores["dsa_collection"] += min(len(matched_dsa_files) * 8.0, 32.0)
            signals.append(f"Algorithm implementation files detected: {len(matched_dsa_files)} files")

        dsa_sym_matches = [_sym_name(s) for s in symbols if _sym_name(s).lower() in dsa_symbol_names]
        if dsa_sym_matches:
            scores["dsa_collection"] += min(len(dsa_sym_matches) * 6.0, 24.0)
            signals.append(f"DSA AST symbols found: {', '.join(dsa_sym_matches[:4])}")

        # ---------------------------------------------------------
        # Signal 2: Educational / Tutorial / Learning Resource
        # ---------------------------------------------------------
        edu_keywords = [
            "tutorial", "tutorials", "learn", "learning", "guide", "course",
            "bootcamp", "exercises", "lecture", "lesson", "curriculum", "syllabus",
            "beginner", "step by step", "walkthrough", "workshop", "cheatsheet", "notes"
        ]
        edu_dir_patterns = ["tutorial", "lesson", "chapter", "week", "day", "module", "exercise", "practice"]
        
        edu_kw_matches = [kw for kw in edu_keywords if kw in text_corpus]
        if edu_kw_matches:
            scores["educational_resource"] += min(len(edu_kw_matches) * 8.0, 32.0)

        matched_edu_dirs = [p for p in file_paths if any(ed in p for ed in edu_dir_patterns)]
        if matched_edu_dirs:
            scores["educational_resource"] += min(len(matched_edu_dirs) * 4.0, 24.0)
            signals.append("Instructional/tutorial directory structure detected")

        # ---------------------------------------------------------
        # Signal 3: Software Project / Application
        # ---------------------------------------------------------
        app_files = [
            "dockerfile", "docker-compose.yml", "package.json", "requirements.txt",
            "pipfile", "procfile", "manage.py", "server.py", "app.py", "main.py"
        ]
        app_dirs = ["frontend", "backend", "routes", "controllers", "services", "views", "components", "api", "migrations"]
        web_framework_imports = ["fastapi", "flask", "django", "tornado", "express", "react", "vue", "next"]

        matched_app_files = [f for f in app_files if any(p.endswith(f) or f in p for p in file_paths)]
        if matched_app_files:
            scores["software_project"] += min(len(matched_app_files) * 10.0, 35.0)
            signals.append(f"Application manifest/entrypoint files: {', '.join(matched_app_files[:3])}")

        matched_app_dirs = set()
        for path in file_paths:
            parts = path.split("/")
            for part in parts[:-1]:
                if part in app_dirs:
                    matched_app_dirs.add(part)

        if matched_app_dirs:
            scores["software_project"] += min(len(matched_app_dirs) * 12.0, 36.0)
            signals.append(f"Architectural application directories: {', '.join(list(matched_app_dirs)[:3])}")

        app_sym_matches = [_sym_name(s) for s in symbols if any(wf in _sym_name(s).lower() for wf in web_framework_imports)]
        if app_sym_matches:
            scores["software_project"] += 20.0

        # If repo is full-stack or web app
        if any(wf in text_corpus for wf in ["fullstack", "web app", "rest api", "backend service", "database"]):
            scores["software_project"] += 15.0

        # ---------------------------------------------------------
        # Signal 4: Library / Framework
        # ---------------------------------------------------------
        lib_files = ["setup.py", "pyproject.toml", "setup.cfg", "manifest.in", "flit.ini"]
        has_lib_manifest = any(any(p.endswith(lf) for p in file_paths) for lf in lib_files)
        if has_lib_manifest:
            scores["library_framework"] += 28.0
            signals.append("Package distribution manifest detected (setup.py/pyproject.toml)")

        if "pip install" in text_corpus or "npm install" in text_corpus or "library" in text_corpus:
            scores["library_framework"] += 18.0

        # ---------------------------------------------------------
        # Signal 5: Documentation / Knowledge Base
        # ---------------------------------------------------------
        total_file_count = max(len(file_paths), 1)
        doc_files = [p for p in file_paths if p.endswith((".md", ".rst", ".adoc", ".txt"))]
        doc_ratio = len(doc_files) / total_file_count
        if doc_ratio > 0.65 and len(file_paths) >= 3:
            scores["documentation"] += 45.0
            signals.append(f"Documentation-heavy repository ({int(doc_ratio*100)}% markdown/text files)")

        # ---------------------------------------------------------
        # Signal 6: Dataset / Research Repository
        # ---------------------------------------------------------
        data_files = [p for p in file_paths if p.endswith((".csv", ".tsv", ".parquet", ".h5", ".ipynb", ".jsonl"))]
        if data_files:
            scores["research_dataset"] += min(len(data_files) * 10.0, 40.0)
            signals.append(f"Research datasets/notebooks detected: {len(data_files)} files")

        if any(term in text_corpus for term in ["dataset", "benchmark", "paper", "arxiv", "reproducibility", "experiment"]):
            scores["research_dataset"] += 20.0

        # ---------------------------------------------------------
        # Signal 7: Developer Tool / CLI
        # ---------------------------------------------------------
        cli_terms = ["argparse", "click", "typer", "cli", "command line", "flags", "subcommand"]
        if any(p.endswith("cli.py") or "/cli/" in p or "/bin/" in p or "/cmd/" in p for p in file_paths):
            scores["developer_tool"] += 25.0
            signals.append("CLI entrypoint or bin/ command structure detected")

        if any(term in text_corpus for term in cli_terms):
            scores["developer_tool"] += 15.0

        # ---------------------------------------------------------
        # Determine Top Category
        # ---------------------------------------------------------
        sorted_scores = sorted(scores.items(), key=lambda item: item[1], reverse=True)
        top_type, top_score = sorted_scores[0]
        second_type, second_score = sorted_scores[1]

        # Default fallback if all scores are low
        if top_score < 15.0:
            top_type = "software_project" if any(p.endswith(".py") for p in file_paths) else "general_other"
            confidence = 0.70
            explanation = (
                f"Classified as {CANONICAL_REPOSITORY_TYPES[top_type]['display_name']} based on general code structure "
                "and file distribution."
            )
        else:
            # Calculate confidence score
            margin = top_score - second_score
            confidence = min(0.98, max(0.75, 0.75 + (margin / (top_score + 10.0)) * 0.23))

            # Synthesize clear, grounded explanation
            display = CANONICAL_REPOSITORY_TYPES[top_type]["display_name"]
            if top_type == "dsa_collection":
                folder_str = f"'{list(matched_dsa_dirs)[0]}'" if matched_dsa_dirs else "algorithm files"
                explanation = (
                    f"The repository is a {display} containing topic-oriented directories ({folder_str}) "
                    f"and algorithm implementations without conventional application service layers."
                )
            elif top_type == "educational_resource":
                explanation = (
                    f"The repository is an {display} structured with tutorials, guided exercises, "
                    "and instructional documentation."
                )
            elif top_type == "library_framework":
                explanation = (
                    f"The repository is a {display} configured for reusable distribution with "
                    "package manifests and public API definitions."
                )
            elif top_type == "documentation":
                explanation = (
                    f"The repository is a {display} containing predominantly Markdown and reference documentation files."
                )
            elif top_type == "research_dataset":
                explanation = (
                    f"The repository is a {display} featuring research datasets, experimental benchmarks, "
                    "or computational notebooks."
                )
            elif top_type == "developer_tool":
                explanation = (
                    f"The repository is a {display} structured around command-line interfaces and utility scripts."
                )
            else:
                explanation = (
                    f"The repository is a {display} featuring standard application orchestration, "
                    "modular entrypoints, and domain logic."
                )

        return {
            "detected_type": top_type,
            "type_display_name": CANONICAL_REPOSITORY_TYPES[top_type]["display_name"],
            "confidence": round(confidence, 2),
            "explanation": explanation,
            "signals": signals[:6],
        }

    @classmethod
    def _classify_with_groq(cls, intel: Dict[str, Any], api_key: str) -> Optional[Dict[str, Any]]:
        """
        Uses Groq LLM to analyze the repository context and produce canonical classification.
        """
        from groq import Groq

        client = Groq(api_key=api_key)
        model = settings.GROQ_MODEL or "openai/gpt-oss-120b"

        repo_name = intel.get("name") or "unknown"
        desc = intel.get("description") or "No description provided."
        readme = (intel.get("readme") or "")[:2000]
        sample_files = (intel.get("file_paths") or [])[:30]

        valid_types_str = ", ".join(CANONICAL_REPOSITORY_TYPES.keys())

        system_prompt = (
            "You are an expert codebase architectural analyzer. Your job is to classify GitHub repositories "
            "into their true architectural purpose based on files, README, and structure.\n\n"
            f"You MUST choose exactly ONE of the following canonical repository types:\n"
            f"{valid_types_str}\n\n"
            "Return valid JSON only in this exact format:\n"
            "{\n"
            '  "type": "<one of canonical types>",\n'
            '  "confidence": <float between 0.70 and 0.99>,\n'
            '  "explanation": "<concise 1-2 sentence factual explanation>"\n'
            "}"
        )

        user_content = (
            f"Repository Name: {repo_name}\n"
            f"Description: {desc}\n"
            f"Sample File Paths ({len(sample_files)}):\n" + "\n".join(sample_files[:25]) + "\n\n"
            f"README Excerpt:\n{readme}\n"
        )

        resp = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
            temperature=0.1,
            max_tokens=300,
            response_format={"type": "json_object"},
        )

        raw = resp.choices[0].message.content or ""
        parsed = json.loads(raw)

        c_type = parsed.get("type", "").strip().lower()
        if c_type in CANONICAL_REPOSITORY_TYPES:
            conf = float(parsed.get("confidence", 0.90))
            conf = min(0.99, max(0.70, conf))
            explanation = parsed.get("explanation") or f"Classified as {CANONICAL_REPOSITORY_TYPES[c_type]['display_name']}."
            return {
                "detected_type": c_type,
                "type_display_name": CANONICAL_REPOSITORY_TYPES[c_type]["display_name"],
                "confidence": round(conf, 2),
                "explanation": explanation,
                "signals": ["AI-assisted semantic evaluation via Groq"],
            }
        return None
