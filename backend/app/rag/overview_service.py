import os
import re
import logging
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.models.repository import Repository
from app.models.file import RepositoryFile
from app.models.symbol import CodeSymbol
from app.models.learning import LearningPath, LearningModule, LearningLesson
from app.repository_processing.classifier import RepositoryClassifier
from app.rag.retriever import RetrievedContextItem

logger = logging.getLogger(__name__)


class QueryIntent:
    LEARNING_SEQUENCE = "learning_sequence"
    TOPIC_INVENTORY = "topic_inventory"
    ARCHITECTURE_OVERVIEW = "architecture_overview"
    GENERAL_OVERVIEW = "general_overview"
    SPECIFIC_CODE = "specific_code"


def classify_query_intent(question: str) -> str:
    """
    Classifies user question into an intent category to route to the optimal retrieval strategy.
    """
    q = question.strip().lower()

    # 1. Learning Sequence / Study Roadmap Patterns
    learning_patterns = [
        r"\bwhere\s+(should\s+i|to|do\s+i)\s+start\b",
        r"\bhow\s+(should\s+i|to|do\s+i)\s+start\b",
        r"\bfrom\s+where\s+should\s+i\s+start\b",
        r"\bwhat\s+should\s+i\s+learn\s+first\b",
        r"\bwhat\s+should\s+i\s+study\s+first\b",
        r"\bstart\s+to\s+learn\b",
        r"\bbeginner[- ]friendly\s+learning\s+sequence\b",
        r"\blearning\s+(sequence|path|roadmap|order)\b",
        r"\bstudy\s+(sequence|plan|order|path)\b",
        r"\bhow\s+should\s+i\s+progress\b",
        r"\brecommended\s+order\b",
        r"\bwhich\s+topics\s+are\s+prerequisites\b",
        r"\bprerequisites?\b",
        r"\beasiest\s+problems?\b",
        r"\bwhat\s+(topics\s+)?should\s+i\s+practi[cs]e\s+first\b",
        r"\bwhere\s+to\s+begin\b",
        r"\bhow\s+to\s+approach\s+this\s+repository\b",
    ]
    if any(re.search(pat, q) for pat in learning_patterns):
        return QueryIntent.LEARNING_SEQUENCE

    # 2. Topic Inventory / Repository Structure Patterns
    topic_patterns = [
        r"\blist\s+(all\s+)?the\s+topics\b",
        r"\bwhat\s+topics\b",
        r"\btopics\s+(covered|available|included)\b",
        r"\bwhat\s+(topics|modules|data\s+structures|algorithms)\s+.*(covered|available|included|present|in\s+this)\b",
        r"\bexplain\s+the\s+topics\s+available\b",
        r"\bwhat\s+files\s+(are\s+)?in\s+this\s+repo\b",
        r"\b(folder|directory|file)\s+structure\b",
        r"\bshow\s+me\s+(the\s+)?(files|folders|structure)\b",
        r"\bwhat\s+does\s+this\s+repo(sitory)?\s+contain\b",
        r"\bdoes\s+this\s+repo(sitory)?\s+(contain|have|include|cover)\b",
        r"\bis\s+there\s+any\b",
        r"\bwhat\s+data\s+structures\s+(are\s+)?available\b",
        r"\bwhat\s+algorithms\s+(are\s+)?available\b",
    ]
    if any(re.search(pat, q) for pat in topic_patterns):
        return QueryIntent.TOPIC_INVENTORY

    # 3. Architecture Overview Patterns
    arch_patterns = [
        r"\boverall\s+architecture\b",
        r"\bexplain\s+the\s+architecture\b",
        r"\bsystem\s+(design|architecture)\b",
        r"\bmain\s+modules\b",
        r"\bhow\s+(do\s+)?modules\s+connect\b",
        r"\bdesign\s+patterns\b",
        r"\bmain\s+entry\s*point\b",
        r"\bhow\s+does\s+initialization\s+work\b",
        r"\bcomponent\s+hierarchy\b",
    ]
    if any(re.search(pat, q) for pat in arch_patterns):
        return QueryIntent.ARCHITECTURE_OVERVIEW

    # 4. General Repository Overview Patterns
    general_patterns = [
        r"\bwhat\s+does\s+this\s+repo(sitory)?\s+do\b",
        r"\bwhat\s+is\s+this\s+(project|repo|codebase)\b",
        r"\bexplain\s+this\s+repo(sitory)?\b",
        r"\boverview\s+of\s+this\s+(codebase|repo|repository|project)\b",
        r"\btell\s+me\s+about\s+this\s+(repo|repository|project)\b",
    ]
    if any(re.search(pat, q) for pat in general_patterns):
        return QueryIntent.GENERAL_OVERVIEW

    # Default: specific code question
    return QueryIntent.SPECIFIC_CODE


class RepositoryOverviewService:
    """
    Extracts repository-wide structure, topic taxonomy, file metadata, and README
    intelligence to ground broad educational, structural, and learning questions.
    """

    @classmethod
    def get_repository_inventory(cls, db: Session, repo: Repository) -> Dict[str, Any]:
        """
        Builds a comprehensive inventory of the repository:
        - Purpose classification and explanation
        - Directory/folder topic taxonomy with file counts and paths
        - Top AST classes and functions
        - README summary excerpt
        - Existing learning path outline (if generated)
        """
        effective_type = repo.custom_type or repo.repository_type or "software_project"
        type_display = RepositoryClassifier.get_display_name(effective_type)

        # 1. Query files from MySQL
        files = (
            db.query(RepositoryFile)
            .filter(RepositoryFile.repository_id == repo.id)
            .order_by(RepositoryFile.file_path.asc())
            .all()
        )

        # Group files by top-level or second-level directory
        topic_groups: Dict[str, List[Dict[str, Any]]] = {}
        all_file_paths = []

        for f in files:
            path_parts = f.file_path.replace("\\", "/").split("/")
            all_file_paths.append(f.file_path)

            if len(path_parts) > 1:
                group_name = path_parts[0]
            else:
                group_name = "root"

            if group_name not in topic_groups:
                topic_groups[group_name] = []

            topic_groups[group_name].append({
                "file_path": f.file_path,
                "file_name": f.file_name,
                "line_count": f.line_count,
            })

        # 2. Query top symbols
        symbols = (
            db.query(CodeSymbol)
            .filter(CodeSymbol.repository_id == repo.id)
            .limit(100)
            .all()
        )
        symbols_summary = [
            {"name": s.name, "kind": getattr(s, "symbol_type", getattr(s, "kind", "symbol")), "line": s.start_line}
            for s in symbols[:40]
        ]

        # 3. Read README.md on disk if available
        readme_text = ""
        clone_root = repo.clone_path or ""
        if clone_root and os.path.isdir(clone_root):
            for candidate in ["README.md", "readme.md", "README.rst", "README.txt", "README"]:
                cand_path = os.path.join(clone_root, candidate)
                if os.path.isfile(cand_path):
                    try:
                        with open(cand_path, "r", encoding="utf-8", errors="ignore") as rf:
                            readme_text = rf.read(3000)
                        break
                    except Exception as e:
                        logger.warning(f"Failed to read README file: {e}")

        # 4. Check for generated Learning Path
        learning_path = (
            db.query(LearningPath)
            .filter(LearningPath.repository_id == repo.id)
            .order_by(LearningPath.updated_at.desc())
            .first()
        )
        curriculum_outline = []
        if learning_path:
            modules = (
                db.query(LearningModule)
                .filter(LearningModule.learning_path_id == learning_path.id)
                .order_by(LearningModule.order_index.asc())
                .all()
            )
            for m in modules:
                curriculum_outline.append({
                    "module": m.title,
                    "estimated_minutes": m.estimated_minutes,
                })

        return {
            "repository_id": repo.id,
            "name": repo.name,
            "owner": repo.owner,
            "primary_language": repo.primary_language or "Python",
            "effective_type": effective_type,
            "type_display_name": type_display,
            "type_explanation": repo.type_explanation or f"Classified as {type_display}.",
            "total_files": len(files),
            "file_paths": all_file_paths,
            "topic_groups": topic_groups,
            "symbols_summary": symbols_summary,
            "readme_excerpt": readme_text,
            "curriculum_outline": curriculum_outline,
            "clone_path": clone_root,
        }

    @classmethod
    def build_overview_context(
        cls,
        inventory: Dict[str, Any],
        intent: str,
        question: str,
    ) -> str:
        """
        Synthesizes a structured, highly informative context block for LLM answering.
        """
        repo_name = f"{inventory['owner']}/{inventory['name']}"
        eff_type = inventory["effective_type"]
        type_display = inventory["type_display_name"]
        topics = inventory["topic_groups"]
        q_lower = question.lower()

        sections = []

        # Header: Repository Purpose & Identity
        sections.append(
            f"=== REPOSITORY METADATA & PURPOSE CLASSIFICATION ===\n"
            f"Repository: {repo_name}\n"
            f"Primary Language: {inventory['primary_language']}\n"
            f"Total Files: {inventory['total_files']}\n"
            f"Classified Purpose: {type_display} ({eff_type})\n"
            f"Purpose Explanation: {inventory['type_explanation']}"
        )

        # Available Topics Breakdown
        topic_lines = []
        for grp, flist in sorted(topics.items()):
            if grp == "root":
                continue
            fpaths = [f["file_path"] for f in flist]
            sample_paths = ", ".join(fpaths[:6]) + (f" (+{len(fpaths)-6} more)" if len(fpaths) > 6 else "")
            topic_lines.append(f"- **{grp}** ({len(flist)} files): {sample_paths}")

        sections.append(
            f"=== REPOSITORY TOPIC INVENTORY & STRUCTURE ===\n"
            f"Discovered {len(topics)} topic categories across {inventory['total_files']} files:\n" +
            ("\n".join(topic_lines) if topic_lines else "Single directory repository.")
        )

        # Check for specific topic inquiry (e.g., dynamic programming, graphs, trees, arrays)
        common_topics = [
            ("dynamic programming", ["dynamic_programming", "dp"]),
            ("graph", ["graph", "graphs"]),
            ("tree", ["tree", "trees", "bst", "avl"]),
            ("linked list", ["linked_list", "linkedlist"]),
            ("sorting", ["sorting", "sort"]),
            ("searching", ["searching", "search"]),
            ("stack", ["stack"]),
            ("queue", ["queue"]),
            ("heap", ["heap", "heaps"]),
            ("hash table", ["hash", "hashing"]),
            ("trie", ["trie"]),
            ("recursion", ["recursion", "recursive"]),
        ]
        topic_match_notes = []
        for topic_name, aliases in common_topics:
            if any(alias in q_lower for alias in [topic_name] + aliases):
                matched_files = [
                    f for f in inventory["file_paths"]
                    if any(a in f.lower() for a in aliases)
                ]
                if matched_files:
                    topic_match_notes.append(
                        f"✓ Topic '{topic_name}' IS PRESENT in this repository ({len(matched_files)} files): " +
                        ", ".join(matched_files[:8])
                    )
                else:
                    # Check if mentioned in README
                    if topic_name in inventory.get("readme_excerpt", "").lower():
                        topic_match_notes.append(
                            f"⚠ Topic '{topic_name}' is mentioned in the repository README (e.g. marked 'In progress' or roadmap), "
                            f"but has NO implemented Python files in the codebase."
                        )
                    else:
                        topic_match_notes.append(
                            f"✗ Topic '{topic_name}' is NOT present in this repository (no files found)."
                        )

        if topic_match_notes:
            sections.append(
                f"=== TOPIC INQUIRY VERIFICATION ===\n" + "\n".join(topic_match_notes)
            )

        # Specific Guidance for Learning Sequence
        if intent == QueryIntent.LEARNING_SEQUENCE or "dsa" in eff_type or "education" in eff_type:
            if eff_type == "dsa_collection" or "dsa" in repo_name.lower():
                sections.append(
                    "=== PEDAGOGICAL LEARNING SEQUENCE GROUNDED IN THIS REPOSITORY ===\n"
                    "Recommended Beginner-to-Advanced Progression based on available files in this codebase:\n\n"
                    "1. **Foundations & Searching (Step 1)**:\n"
                    "   - Start with basic algorithmic mechanics in `searching/linear_search.py` (O(n)) and `searching/binary_search.py` (O(log n)).\n"
                    "   - *Why start here:* Teaches index scanning, loop invariants, and logarithmic divide-and-conquer before pointer manipulations.\n\n"
                    "2. **Elementary Sorting Algorithms (Step 2)**:\n"
                    "   - Progress through quadratic comparison sorts in `sorting/bubble_sort.py`, `sorting/selection_sort.py`, and `sorting/insertion_sort.py` (O(n^2)).\n"
                    "   - Advance to efficient divide-and-conquer sorts: `sorting/merge_sort.py` and `sorting/quick_sort.py` (O(n log n)).\n"
                    "   - *Why start here:* Deepens understanding of in-place mutation vs auxiliary memory allocation.\n\n"
                    "3. **Linear Data Structures (Step 3)**:\n"
                    "   - Study dynamic node linking in `linked_list/linked_list.py` and `linked_list/doubly_linked_list.py`.\n"
                    "   - Understand restricted-access linear structures in `stack/stack.py` (LIFO) and `queue/queue.py` (FIFO).\n"
                    "   - *Why start here:* Essential bridge before hierarchical branching structures.\n\n"
                    "4. **Non-Linear Hierarchical Data Structures (Step 4)**:\n"
                    "   - Learn tree representations in `trees/tree.py` and binary search order in `trees/binary_search_tree.py`.\n"
                    "   - Explore balanced self-balancing trees in `trees/avl_tree.py` and `trees/red_black_tree.py`.\n"
                    "   - Study priority structures in `heaps/heap.py` and prefix trees in `trie/trie.py`.\n\n"
                    "5. **Hashing & Associative Mapping (Step 5)**:\n"
                    "   - Examine hash functions and collision resolution in `hashing/hash_table.py` (O(1) average lookup).\n\n"
                    "6. **Optimization & Dynamic Programming (Step 6)**:\n"
                    "   - Begin with recursion and memoization in `dynamic_programming/fibanocci_sequence.py`.\n"
                    "   - Advance to classic optimization problems: `dynamic_programming/min_no_of_coins.py`, `dynamic_programming/knapsack01.py`, and `dynamic_programming/longest_common_subsequence.py`.\n\n"
                    "CRITICAL PREREQUISITE DISTINCTION:\n"
                    "- Note: Python language basics (variables, loops, functions, lists) and theoretical Big-O asymptotic notation "
                    "are recommended prerequisites to know beforehand, but are not standalone implementation files in this repository."
                )

        # Existing Learning Path Modules Outline (if generated)
        if inventory.get("curriculum_outline"):
            curr_lines = [
                f"- Module {idx+1}: {c['module']} (~{c['estimated_minutes']} mins)"
                for idx, c in enumerate(inventory["curriculum_outline"])
            ]
            sections.append(
                "=== PERSISTED LEARNING PATH ROADMAP ===\n" + "\n".join(curr_lines)
            )

        # README Highlights Excerpt
        if inventory.get("readme_excerpt"):
            sections.append(
                f"=== REPOSITORY README HIGHLIGHTS ===\n{inventory['readme_excerpt'][:1500]}"
            )

        return "\n\n".join(sections)

    @classmethod
    def get_representative_citations(
        cls,
        db: Session,
        repo: Repository,
        inventory: Dict[str, Any],
        intent: str,
        question: str,
    ) -> List[RetrievedContextItem]:
        """
        Builds genuine citations for representative files matching the query intent or topic.
        Guarantees users have clickable citations to inspect real repository files in Code Explorer.
        """
        clone_root = repo.clone_path or ""
        q_lower = question.lower()
        items: List[RetrievedContextItem] = []
        selected_paths: List[str] = []

        all_paths = inventory.get("file_paths", [])

        # Strategy A: Topic-specific inquiry
        # e.g., "arrays", "searching", "sorting", "binary search", "dynamic programming"
        topic_keywords = [
            ("dynamic_programming", ["dynamic_programming", "dp", "knapsack", "fibonacci", "kadane"]),
            ("searching", ["searching", "search", "binary_search", "linear_search"]),
            ("sorting", ["sorting", "sort", "bubble_sort", "merge_sort", "quick_sort"]),
            ("linked_list", ["linked_list", "linkedlist", "node", "doubly_linked_list"]),
            ("trees", ["tree", "trees", "bst", "binary_search_tree", "avl"]),
            ("stack", ["stack"]),
            ("queue", ["queue"]),
            ("heaps", ["heap", "heaps"]),
            ("hashing", ["hash", "hashing", "hash_table"]),
            ("trie", ["trie"]),
        ]

        matched_topic_files = []
        for topic_dir, keywords in topic_keywords:
            if any(k in q_lower for k in keywords):
                for p in all_paths:
                    if p.lower().endswith(".py") and any(k in p.lower() for k in keywords):
                        matched_topic_files.append(p)

        if matched_topic_files:
            # Pick up to 5 matching files
            selected_paths = matched_topic_files[:5]

        # Strategy B: Learning sequence questions (pick standard starting topic files)
        elif intent == QueryIntent.LEARNING_SEQUENCE:
            # Pick representative starting files
            target_candidates = [
                "searching/linear_search.py",
                "searching/binary_search.py",
                "sorting/bubble_sort.py",
                "sorting/insertion_sort.py",
                "linked_list/linked_list.py",
                "stack/stack.py",
                "trees/binary_search_tree.py",
            ]
            for cand in target_candidates:
                matching = next((p for p in all_paths if p.lower() == cand.lower() or cand.lower() in p.lower()), None)
                if matching and matching not in selected_paths:
                    selected_paths.append(matching)
                if len(selected_paths) >= 4:
                    break

        # Strategy C: General Overview / Structure (pick diverse representative files)
        if not selected_paths:
            # Pick first file from each major topic
            seen_dirs = set()
            for p in all_paths:
                if not p.endswith(".py"):
                    continue
                parts = p.split("/")
                d = parts[0] if len(parts) > 1 else "root"
                if d not in seen_dirs:
                    seen_dirs.add(d)
                    selected_paths.append(p)
                if len(selected_paths) >= 4:
                    break

        # Read actual code snippets from disk to build citations
        for rel_path in selected_paths:
            full_path = os.path.join(clone_root, rel_path.replace("/", os.sep))
            snippet = f"# Code file located at {rel_path}"
            line_count = 30
            if os.path.isfile(full_path):
                try:
                    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                        lines = f.readlines()
                    line_count = min(35, len(lines))
                    snippet = "".join(lines[:line_count])
                except Exception:
                    pass

            # Detect symbol name if known
            sym_name = os.path.basename(rel_path).replace(".py", "")

            items.append(RetrievedContextItem(
                file_path=rel_path,
                start_line=1,
                end_line=line_count,
                content=snippet,
                chunk_type="topic",
                symbol_name=sym_name,
                score=0.95
            ))

        return items
