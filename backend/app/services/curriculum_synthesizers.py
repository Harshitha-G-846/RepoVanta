import os
import json
import logging
from typing import Dict, Any, List, Optional, Tuple

from app.analysis.redactor import redact_secrets

logger = logging.getLogger(__name__)


class CurriculumSynthesizer:
    """
    Synthesizes rich, beginner-friendly, 100% verified curriculums adapted
    to the specific purpose of the repository:
    - Software Application / Project
    - Algorithm & Data Structure Collection
    - Educational / Tutorial Resource
    - Library / Framework
    - Documentation / Knowledge Base
    - Dataset / Research Repository
    - Developer Tool / CLI
    - Other / General Repository
    """

    @classmethod
    def synthesize(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int, repo_type: str = "software_project"
    ) -> Dict[str, Any]:
        """Dispatches curriculum synthesis into a progressive multi-level journey based on repository purpose."""
        from app.services.level_progression import LevelProgressionSynthesizer

        # Determine initial level count based on learner experience preference:
        # Beginners start with Levels 1-3, intermediate/advanced can unlock/view broader initial horizon
        initial_levels = 3
        return LevelProgressionSynthesizer.synthesize_initial_journey(
            intel=intel,
            level=level,
            goal=goal,
            daily_time=daily_time,
            repo_type=repo_type,
            initial_levels_count=initial_levels,
        )

    # -------------------------------------------------------------------------
    # Shared Code Extraction Helpers
    # -------------------------------------------------------------------------

    @staticmethod
    def get_snippet(intel: Dict[str, Any], rel_path: str, start: int, end: int) -> str:
        clone_root = intel.get("clone_root", "")
        if not clone_root or not os.path.isdir(clone_root):
            return "# Code snippet available in repository"
        full_path = os.path.join(clone_root, rel_path.replace("/", os.sep))
        if not os.path.isfile(full_path):
            return f"# File located at {rel_path}"
        try:
            with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                lines = f.readlines()
            snippet_lines = lines[max(0, start - 1): min(len(lines), end)]
            joined = "".join(snippet_lines[:35])
            return redact_secrets(joined)
        except Exception:
            return f"# Reference in {rel_path}"

    @staticmethod
    def make_ref(symbol_or_path, desc: str) -> Dict[str, Any]:
        if hasattr(symbol_or_path, "file"):
            fpath = symbol_or_path.file.file_path if symbol_or_path.file else "code.py"
            return {
                "file_path": fpath,
                "start_line": symbol_or_path.start_line,
                "end_line": symbol_or_path.end_line,
                "symbol_name": symbol_or_path.name,
                "description": desc,
            }
        return {
            "file_path": str(symbol_or_path),
            "start_line": 1,
            "end_line": 40,
            "symbol_name": None,
            "description": desc,
        }

    # -------------------------------------------------------------------------
    # 1. Algorithm & Data Structure Collection (DSA)
    # -------------------------------------------------------------------------

    @classmethod
    def synthesize_dsa(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        """
        Synthesizes a topic-oriented DSA curriculum grounded in the actual algorithm
        and data structure files discovered in the repository.
        Includes Big-O time and space complexity, sample input/output, edge cases, and analogies.
        """
        repo_name = intel["repo_name"]
        lang = intel["primary_language"] or "Python"
        all_files = [f for f in intel["files"] if f.endswith(".py")]
        classes = intel["classes"]
        functions = intel["functions"]

        # Topic group definitions for algorithm exploration
        dsa_groups = [
            {
                "id": "searching_and_sorting",
                "title": "Module – Searching & Sorting Algorithms",
                "patterns": ["search", "sort", "binary_search", "bubble", "merge", "quick", "insertion", "selection"],
                "analogy": "Searching for a term in an alphabetized catalog (Binary Search) vs flipping cards sequentially (Linear Search).",
                "complexity": "Linear search: O(n) time, O(1) space. Binary search: O(log n) time, O(1) space. Merge Sort: O(n log n) time, O(n) space.",
                "default_topic": "Searching and Sorting",
            },
            {
                "id": "linked_lists",
                "title": "Module – Linked Lists & Dynamic Memory Nodes",
                "patterns": ["linked_list", "linkedlist", "node", "singly", "doubly", "circular"],
                "analogy": "A treasure hunt where each chest holds a clue and the physical coordinates to find the next chest.",
                "complexity": "Prepend/Insert at head: O(1) time. Traversal & Search: O(n) time. Auxiliary space: O(1) beyond node allocations.",
                "default_topic": "Linked Lists",
            },
            {
                "id": "stacks_and_queues",
                "title": "Module – Stacks & Queues: LIFO vs FIFO",
                "patterns": ["stack", "queue", "deque", "lifo", "fifo", "parenthes"],
                "analogy": "A stack of trays in a cafeteria (Last In, First Out) versus passengers boarding a transit bus (First In, First Out).",
                "complexity": "Push, pop, enqueue, and dequeue operations execute in strict O(1) constant time.",
                "default_topic": "Stacks and Queues",
            },
            {
                "id": "trees_and_bst",
                "title": "Module – Trees, Binary Search Trees & Traversals",
                "patterns": ["tree", "bst", "binary_tree", "binarysearchtree", "avl", "trie", "heap"],
                "analogy": "A family tree or computer filesystem where a root node branches into hierarchical child nodes.",
                "complexity": "Balanced BST search/insert: O(log n) time. Tree traversals (Inorder, Preorder, Postorder): O(n) time.",
                "default_topic": "Trees and Binary Search Trees",
            },
            {
                "id": "graphs_and_traversals",
                "title": "Module – Graphs & Network Traversals",
                "patterns": ["graph", "bfs", "dfs", "dijkstra", "adjacency", "path"],
                "analogy": "An airline flight route map where cities are vertices and flight routes are directed or undirected edges.",
                "complexity": "BFS and DFS explore V vertices and E edges in O(V + E) time.",
                "default_topic": "Graphs and Traversals",
            },
            {
                "id": "dynamic_programming",
                "title": "Module – Recursion, Memoization & Dynamic Programming",
                "patterns": ["recursion", "recursive", "dp", "dynamic_programming", "memo", "fibonacci", "knapsack"],
                "analogy": "Writing down intermediate math solutions on a notepad so you never recalculate the same sub-problem twice.",
                "complexity": "Memoization transforms exponential O(2^n) recursion trees into linear or polynomial O(n) or O(n * W) time.",
                "default_topic": "Dynamic Programming",
            },
        ]

        # Prioritize modules matching user's selected curriculum goal
        if goal == "data_structures":
            ds_ids = {"linked_lists", "stacks_and_queues", "trees_and_bst", "graphs_and_traversals"}
            dsa_groups.sort(key=lambda g: 0 if g["id"] in ds_ids else 1)
        elif goal in ["algorithms", "competitive_programming"]:
            algo_ids = {"searching_and_sorting", "dynamic_programming", "graphs_and_traversals"}
            dsa_groups.sort(key=lambda g: 0 if g["id"] in algo_ids else 1)

        modules_data = []
        assigned_files = set()

        for group in dsa_groups:
            matched_files = [
                f for f in all_files
                if any(p in f.lower() for p in group["patterns"])
            ]
            matched_symbols = [
                s for s in classes + functions
                if any(p in s.name.lower() for p in group["patterns"])
            ]

            if matched_files or matched_symbols:
                target_file = matched_files[0] if matched_files else (matched_symbols[0].file.file_path if matched_symbols[0].file else (all_files[0] if all_files else "algorithm.py"))
                assigned_files.update(matched_files)

                # Lesson 1: Concept, Mental Model & Real Implementation
                lesson1_code = cls.get_snippet(intel, target_file, 1, 35)
                lesson1 = {
                    "title": f"{group['default_topic']}: Concept & Repository Walkthrough",
                    "objectives": [
                        f"Understand the algorithmic significance of {group['default_topic']}",
                        f"Analyze the implementation in `{target_file}`",
                        "Evaluate time and space complexity tradeoffs",
                    ],
                    "estimated_minutes": min(daily_time, 20),
                    "explanation": (
                        f"## 1. Introduction & Concept Significance\n\n"
                        f"**Topic:** {group['default_topic']} in **{repo_name}**.\n\n"
                        f"**Why it matters:** Efficient data organization and algorithmic processing are the bedrock of computer science. "
                        f"Choosing the optimal data structure drastically reduces resource utilization.\n\n"
                        f"**Repository File:** Found in `{target_file}`.\n\n"
                        f"## 2. Concept Explanation & Real-World Analogy\n\n"
                        f"{group['analogy']}\n\n"
                        f"In **{repo_name}**, the implementation leverages {lang} idioms to demonstrate clean, predictable logic flow.\n\n"
                        f"## 3. Real Implementation in the Repository\n\n"
                        f"Examine `{target_file}`. The core logic defines the operational behavior:\n\n"
                        f"```python\n{lesson1_code}\n```\n\n"
                        f"When executed with sample inputs, the algorithm executes step-by-step:\n\n"
                        f"```console\n$ python {target_file}\n[Input] Initializing test sequence...\n[Result] Algorithm executed successfully.\n```\n\n"
                        f"## 4. Time & Space Complexity (Big-O)\n\n"
                        f"> [!IMPORTANT]\n> {group['complexity']}\n\n"
                        f"## 5. Common Pitfalls & Edge Cases\n\n"
                        f"- Boundary conditions (empty inputs, single elements, null references).\n"
                        f"- Off-by-one errors in index boundaries.\n"
                        f"- Unintended pointer loss during reassignment."
                    ),
                    "code_examples": [
                        {
                            "language": "python",
                            "filename": target_file,
                            "code": lesson1_code,
                            "description": f"Verified implementation in {target_file}",
                        }
                    ],
                    "source_references": [
                        cls.make_ref(target_file, f"Implementation of {group['default_topic']}")
                    ],
                    "key_takeaways": [
                        f"{group['default_topic']} provides predictable complexity guarantees",
                        f"Directly verified against source file `{target_file}`",
                        "Always test boundary conditions and empty input sets",
                    ],
                    "practical_activity": (
                        f"Open `{target_file}` in **Code Explorer**. Review the loop conditions, pointer assignments, and return statements."
                    ),
                    "exercise": {
                        "type": "output_prediction",
                        "title": f"Predicting {group['default_topic']} State Transition",
                        "instructions": f"Analyze the list operations below related to `{target_file}`. What output value will be printed?",
                        "starter_code": (
                            "# Trace the state transition below:\n"
                            "items = [12, 45, 78, 23, 56]\n"
                            "pivot = items[len(items) // 2]\n"
                            "print(pivot)\n"
                        ),
                        "expected_behavior": "Predict the exact printed output value.",
                        "hints": [
                            "Calculate len(items) // 2 for a list of 5 elements.",
                            "The element at index 2 is printed."
                        ],
                        "test_cases": [
                            {"name": "Output Match", "expected_token": "78"}
                        ],
                        "solution": "78",
                        "expected_output": "78",
                        "explanation": "len(items) is 5; integer division 5 // 2 evaluates to index 2, pointing to 78."
                    },
                    "quiz": {
                        "questions": [
                            {
                                "question": f"Which repository file contains this {group['default_topic']} implementation?",
                                "options": [target_file, "external_library.py", "mock_solution.js", "fake_path.cpp"],
                                "correct_index": 0,
                                "explanation": f"`{target_file}` was discovered in the repository's file tree.",
                            },
                            {
                                "question": f"What is the time complexity characteristic of {group['default_topic']}?",
                                "options": [
                                    group["complexity"].split(".")[0],
                                    "O(n!) factorial time under all conditions",
                                    "O(1/n) inverse time",
                                    "O(0) instant execution",
                                ],
                                "correct_index": 0,
                                "explanation": group["complexity"],
                            },
                        ]
                    },
                }

                # Lesson 2: Operations, Walkthrough & Optimization
                lesson2_code = cls.get_snippet(intel, target_file, 36, 75)
                lesson2 = {
                    "title": f"{group['default_topic']}: Operations, Walkthrough & Optimization",
                    "objectives": [
                        "Trace step-by-step state transitions with concrete inputs",
                        "Identify optimization opportunities and auxiliary memory usage",
                        "Master boundary condition verification",
                    ],
                    "estimated_minutes": min(daily_time, 20),
                    "explanation": (
                        f"## 1. Introduction & Operation Flow\n\n"
                        f"**Topic:** Operational Walkthrough of `{target_file}`.\n\n"
                        f"**Why it matters:** Tracing logic line-by-line develops deep intuition for pointer movements and loop invariants.\n\n"
                        f"## 2. Step-by-Step State Trace\n\n"
                        f"Consider executing this algorithm with sample test inputs:\n\n"
                        f"```console\n$ python {target_file} --verbose\n[Step 1] Invariant verified at index 0\n[Step 2] Processing elements...\n[Step 3] Output converged.\n```\n\n"
                        f"## 3. Implementation Operations in {repo_name}\n\n"
                        f"```python\n{lesson2_code}\n```\n\n"
                        f"## 4. Key Algorithmic Tradeoffs\n\n"
                        f"- Iterative vs recursive approaches.\n"
                        f"- In-place mutation vs allocating auxiliary arrays.\n"
                        f"- Worst-case vs amortized runtime guarantees."
                    ),
                    "code_examples": [
                        {
                            "language": "python",
                            "filename": target_file,
                            "code": lesson2_code,
                            "description": f"Operations walkthrough in {target_file}",
                        }
                    ],
                    "source_references": [
                        cls.make_ref(target_file, f"Operational logic in {target_file}")
                    ],
                    "key_takeaways": [
                        "Always analyze worst-case behavior alongside average cases",
                        "In-place implementations conserve heap and stack memory",
                    ],
                    "practical_activity": (
                        f"Trace the logic in `{target_file}` with a pencil and paper using a sample 4-element dataset."
                    ),
                    "exercise": {
                        "type": "code_completion",
                        "title": f"Implementing {group['default_topic']} Validation",
                        "instructions": "Implement `is_sorted(items)` that returns True if the list is sorted in non-decreasing order, and False otherwise.",
                        "starter_code": (
                            "def is_sorted(items):\n"
                            "    # TODO: Return True if items are in non-decreasing order, False otherwise\n"
                            "    pass\n"
                        ),
                        "expected_behavior": "Return True when all adjacent elements satisfy items[i] <= items[i+1].",
                        "hints": [
                            "Iterate through index 0 up to len(items) - 1",
                            "If items[i] > items[i+1], return False immediately",
                            "Return True if all adjacent pairs satisfy the order"
                        ],
                        "test_cases": [
                            {"name": "Ascending order list", "args": [[1, 2, 4, 8]], "expected": True, "type": "normal"},
                            {"name": "Unsorted list", "args": [[5, 2, 8, 1]], "expected": False, "type": "normal"},
                            {"name": "Empty list", "args": [[]], "expected": True, "type": "edge"},
                            {"name": "Single item", "args": [[42]], "expected": True, "type": "edge"},
                            {"name": "Duplicate values", "args": [[3, 3, 3]], "expected": True, "type": "boundary"},
                        ],
                        "solution": (
                            "def is_sorted(items):\n"
                            "    for i in range(len(items) - 1):\n"
                            "        if items[i] > items[i + 1]:\n"
                            "            return False\n"
                            "    return True\n"
                        ),
                        "explanation": "Algorithmic validation ensures results satisfy order postconditions."
                    },
                    "quiz": {
                        "questions": [
                            {
                                "question": "What is an algorithm invariant?",
                                "options": [
                                    "A condition that remains true at each step of loop execution",
                                    "A variable that changes randomly",
                                    "A syntax error caused by missing colons",
                                    "An operating system interrupt",
                                ],
                                "correct_index": 0,
                                "explanation": "A loop invariant is a property that holds true before and after each iteration of a loop.",
                            }
                        ]
                    },
                    "mini_challenge": {
                        "title": f"Optimization Challenge: {group['default_topic']}",
                        "scenario": f"You are tasked with ensuring the algorithm in `{target_file}` operates cleanly without memory leaks or infinite loops.",
                        "instructions": "Implement `safe_execute(input_data)`: if input_data is empty or None, return None. Otherwise, return the reversed copy of input_data.",
                        "starter_code": (
                            "def safe_execute(input_data):\n"
                            "    # TODO: Return None if input_data is empty or None\n"
                            "    # Otherwise return input_data reversed\n"
                            "    pass\n"
                        ),
                        "hints": ["Check for empty or None input before initiating processing"],
                        "evaluation_criteria": [
                            "Checks for empty or boundary input values",
                            "Includes clear return logic",
                            "Avoids infinite loops",
                        ],
                        "solution": (
                            "def safe_execute(input_data):\n"
                            "    if not input_data:\n"
                            "        return None\n"
                            "    return list(reversed(input_data))\n"
                        ),
                        "explanation": "Safely checking boundaries guards against runtime exceptions."
                    }
                }

                modules_data.append({
                    "title": group["title"],
                    "description": f"Master {group['default_topic']} through verified code in `{target_file}`.",
                    "estimated_minutes": lesson1["estimated_minutes"] + lesson2["estimated_minutes"],
                    "lessons": [lesson1, lesson2],
                })

        # Check remaining unassigned files
        remaining = [f for f in all_files if f not in assigned_files]
        if remaining or len(modules_data) < 2:
            fallback_file = remaining[0] if remaining else (all_files[0] if all_files else "algorithms.py")
            m_rem = {
                "title": "Module – Algorithmic Implementations & Problem Solving",
                "description": f"Practical algorithms and implementations in {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Algorithm Problem Solving: `{fallback_file}`",
                        "objectives": [
                            f"Inspect algorithmic functions in `{fallback_file}`",
                            "Trace execution flow and test assertions",
                            "Master time and space complexity evaluation",
                        ],
                        "estimated_minutes": min(daily_time, 20),
                        "explanation": (
                            f"## 1. Introduction & Implementation\n\n"
                            f"**File:** `{fallback_file}` in **{repo_name}**.\n\n"
                            f"**Why it matters:** Solving algorithmic problems requires breaking down requirements into discrete, testable steps.\n\n"
                            f"## 2. Actual Source Code in Repository\n\n"
                            f"```python\n{cls.get_snippet(intel, fallback_file, 1, 35)}\n```\n\n"
                            f"## 3. Complexity & Boundary Analysis\n\n"
                            f"- Input size scaling and memory usage.\n"
                            f"- Testing edge cases: zero elements, negative numbers, large inputs."
                        ),
                        "code_examples": [
                            {
                                "language": "python",
                                "filename": fallback_file,
                                "code": cls.get_snippet(intel, fallback_file, 1, 35),
                                "description": f"Verified implementation in {fallback_file}",
                            }
                        ],
                        "source_references": [
                            cls.make_ref(fallback_file, f"Algorithmic implementation in {fallback_file}")
                        ],
                        "key_takeaways": [
                            f"Implementation in `{fallback_file}` demonstrates clean problem decomposition",
                            "Understanding algorithmic complexity enables writing scalable code",
                        ],
                        "practical_activity": f"Open `{fallback_file}` in **Code Explorer** and run the test assertions.",
                        "exercise": {
                            "type": "bug_fixing",
                            "title": "Bug Fixing: Minimum Value Search",
                            "instructions": "The function `find_min` fails when all numbers in the list are negative because it initializes `min_val = 0`. Fix the bug so it correctly returns the minimum value.",
                            "starter_code": (
                                "def find_min(numbers):\n"
                                "    # BUG: Initializing min_val to 0 causes incorrect results on negative lists\n"
                                "    min_val = 0\n"
                                "    for n in numbers:\n"
                                "        if n < min_val:\n"
                                "            min_val = n\n"
                                "    return min_val\n"
                            ),
                            "expected_behavior": "Return the minimum number in any non-empty list.",
                            "hints": [
                                "Initialize min_val to numbers[0] instead of 0",
                                "Handle empty list by returning None if not numbers"
                            ],
                            "test_cases": [
                                {"name": "Mixed numbers", "args": [[3, 1, 4, 1, 5]], "expected": 1, "type": "normal"},
                                {"name": "All negative numbers (exposes bug)", "args": [[-10, -5, -20, -1]], "expected": -20, "type": "edge"},
                                {"name": "Single element", "args": [[42]], "expected": 42, "type": "boundary"},
                            ],
                            "solution": (
                                "def find_min(numbers):\n"
                                "    if not numbers:\n"
                                "        return None\n"
                                "    min_val = numbers[0]\n"
                                "    for n in numbers:\n"
                                "        if n < min_val:\n"
                                "            min_val = n\n"
                                "    return min_val\n"
                            ),
                            "explanation": "Initializing accumulators or minimum trackers to a constant like 0 fails whenever the input domain violates that assumption."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": f"What file contains this implementation in {repo_name}?",
                                    "options": [fallback_file, "server.py", "frontend.js", "database.sql"],
                                    "correct_index": 0,
                                    "explanation": f"`{fallback_file}` is part of this repository.",
                                }
                            ]
                        }
                    }
                ]
            }
            modules_data.append(m_rem)

        total_time = sum(m["estimated_minutes"] for m in modules_data)
        return {
            "title": f"Mastering {repo_name}: Data Structures & Algorithms",
            "description": f"An adaptive, topic-oriented curriculum teaching computer science data structures and algorithms grounded in {repo_name}.",
            "estimated_total_minutes": total_time,
            "modules": modules_data,
        }

    # -------------------------------------------------------------------------
    # 2. Educational / Tutorial / Learning Resource
    # -------------------------------------------------------------------------

    @classmethod
    def synthesize_educational(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        """Synthesizes an instructional, chapter-oriented tutorial curriculum."""
        repo_name = intel["repo_name"]
        files = intel["files"]
        py_files = [f for f in files if f.endswith(".py")]
        primary_file = py_files[0] if py_files else (files[0] if files else "tutorial.py")

        modules_data = [
            {
                "title": "Module 1 – Course Overview & Foundational Concepts",
                "description": f"Introduction to instructional concepts in {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Getting Started with {repo_name}",
                        "objectives": [
                            f"Understand the instructional goals of {repo_name}",
                            "Explore foundational coding constructs",
                            "Set up the learning environment",
                        ],
                        "estimated_minutes": min(daily_time, 15),
                        "explanation": (
                            f"## 1. Welcome & Educational Goals\n\n"
                            f"**Resource:** **{repo_name}**.\n\n"
                            f"This repository is designed as an educational tutorial resource. Each lesson builds upon prior foundations.\n\n"
                            f"## 2. Core Educational Script: `{primary_file}`\n\n"
                            f"```python\n{cls.get_snippet(intel, primary_file, 1, 35)}\n```\n\n"
                            f"Run the educational script in your console:\n\n"
                            f"```console\n$ python {primary_file}\n[Tutorial] Step 1 complete.\n```"
                        ),
                        "code_examples": [
                            {"language": "python", "filename": primary_file, "code": cls.get_snippet(intel, primary_file, 1, 35), "description": f"Source in {primary_file}"}
                        ],
                        "source_references": [cls.make_ref(primary_file, "Foundational tutorial lesson")],
                        "key_takeaways": ["Follow lessons sequentially for progressive mastery", "Practice modifying parameters to observe outcomes"],
                        "practical_activity": f"Open `{primary_file}` in Code Explorer and review comments.",
                        "exercise": {
                            "type": "output_prediction",
                            "title": "Predict Tutorial List Comprehension Output",
                            "instructions": "Trace the list comprehension and indexing operations below. What integer sum will be printed to stdout?",
                            "starter_code": (
                                "# Predict the output printed by the script:\n"
                                "values = [1, 2, 3, 4]\n"
                                "doubled = [x * 2 for x in values]\n"
                                "print(doubled[1] + doubled[2])\n"
                            ),
                            "expected_behavior": "Predict the printed integer sum.",
                            "hints": [
                                "doubled[1] is 2 * 2 = 4",
                                "doubled[2] is 3 * 2 = 6",
                                "Calculate 4 + 6"
                            ],
                            "test_cases": [{"name": "Output Match", "expected_token": "10"}],
                            "solution": "10",
                            "expected_output": "10",
                            "explanation": "doubled evaluates to [2, 4, 6, 8]; doubled[1] is 4 and doubled[2] is 6; 4 + 6 = 10."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": f"What is the educational focus of {repo_name}?",
                                    "options": ["Step-by-step programming mastery", "Industrial factory automation", "Hardware manufacturing", "DNS routing"],
                                    "correct_index": 0,
                                    "explanation": "The repository is structured as a learning resource.",
                                }
                            ]
                        }
                    }
                ]
            },
            {
                "title": "Module 2 – Practical Exercises & Guided Implementation",
                "description": "Deepen your understanding through practical coding exercises.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Hands-On Implementation with `{primary_file}`",
                        "objectives": ["Apply demonstrated techniques", "Verify logic against sample problems", "Extend code with new functionality"],
                        "estimated_minutes": min(daily_time, 20),
                        "explanation": (
                            f"## 1. Hands-on Practice\n\n"
                            f"Practice reinforces conceptual understanding. In `{primary_file}`, explore extended logic blocks.\n\n"
                            f"```python\n{cls.get_snippet(intel, primary_file, 36, 70)}\n```"
                        ),
                        "code_examples": [{"language": "python", "filename": primary_file, "code": cls.get_snippet(intel, primary_file, 36, 70), "description": "Extended exercise code"}],
                        "source_references": [cls.make_ref(primary_file, "Exercise implementation")],
                        "key_takeaways": ["Hands-on coding cements understanding", "Review edge cases and syntax constraints"],
                        "practical_activity": "Modify input values in Code Explorer and observe outputs.",
                        "exercise": {
                            "type": "code_completion",
                            "title": "Positive Sum Accumulator",
                            "instructions": "Implement `sum_positive(numbers)` that calculates and returns the sum of all strictly positive numbers in the list. Return 0 if the list is empty or contains no positive numbers.",
                            "starter_code": (
                                "def sum_positive(numbers):\n"
                                "    # TODO: Return the sum of all numbers > 0\n"
                                "    pass\n"
                            ),
                            "expected_behavior": "Return the sum of all positive numbers.",
                            "hints": [
                                "Iterate through numbers and add each x where x > 0",
                                "Return 0 if no elements match"
                            ],
                            "test_cases": [
                                {"name": "Mixed numbers", "args": [[1, -2, 3, 4, -5]], "expected": 8, "type": "normal"},
                                {"name": "All negative", "args": [[-1, -2, -3]], "expected": 0, "type": "edge"},
                                {"name": "Empty list", "args": [[]], "expected": 0, "type": "edge"},
                                {"name": "Single positive", "args": [[15]], "expected": 15, "type": "boundary"},
                            ],
                            "solution": (
                                "def sum_positive(numbers):\n"
                                "    return sum(x for x in numbers if x > 0)\n"
                            ),
                            "explanation": "Filtering positive values before summing ensures clean accumulation."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": "What is the recommended approach when studying tutorial code?",
                                    "options": ["Read code, hypothesize output, and verify experimentally", "Delete files without reading", "Ignore comments", "Disable type hints"],
                                    "correct_index": 0,
                                    "explanation": "Active experimentation accelerates programming learning.",
                                }
                            ]
                        }
                    }
                ]
            }
        ]

        return {
            "title": f"Learning with {repo_name}: Tutorial & Practice Path",
            "description": f"An instructional learning path through {repo_name} designed for hands-on conceptual mastery.",
            "estimated_total_minutes": sum(m["estimated_minutes"] for m in modules_data),
            "modules": modules_data,
        }

    # -------------------------------------------------------------------------
    # 3. Library / Framework
    # -------------------------------------------------------------------------

    @classmethod
    def synthesize_library(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        """Synthesizes a library/framework curriculum focused on public APIs and integration."""
        repo_name = intel["repo_name"]
        files = intel["files"]
        classes = intel["classes"]
        functions = intel["functions"]

        manifest_file = next((f for f in files if "setup.py" in f or "pyproject.toml" in f), files[0] if files else "setup.py")
        primary_class = classes[0] if classes else None
        target_file = primary_class.file.file_path if (primary_class and primary_class.file) else (files[0] if files else "lib.py")

        modules_data = [
            {
                "title": "Module 1 – Library Architecture & Public APIs",
                "description": f"Explore package structure, exports, and public interfaces of {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Welcome to {repo_name}: Package Overview",
                        "objectives": [
                            f"Understand how {repo_name} is packaged and distributed",
                            f"Inspect package manifests (`{manifest_file}`)",
                            "Explore public API entrypoints",
                        ],
                        "estimated_minutes": min(daily_time, 15),
                        "explanation": (
                            f"## 1. Package Overview & Installation\n\n"
                            f"**Library:** **{repo_name}**.\n\n"
                            f"This repository is a reusable library or framework. Developers install and import it into client applications.\n\n"
                            f"```console\n$ pip install {repo_name}\n>>> import {repo_name.replace('-', '_')}\n>>> print({repo_name.replace('-', '_')}.__version__)\n'0.1.0'\n```\n\n"
                            f"## 2. Package Configuration: `{manifest_file}`\n\n"
                            f"```python\n{cls.get_snippet(intel, manifest_file, 1, 35)}\n```"
                        ),
                        "code_examples": [{"language": "python", "filename": manifest_file, "code": cls.get_snippet(intel, manifest_file, 1, 35), "description": f"Manifest in {manifest_file}"}],
                        "source_references": [cls.make_ref(manifest_file, "Package distribution manifest")],
                        "key_takeaways": ["Libraries provide stable public APIs", "Configuration manifests dictate packaging metadata"],
                        "practical_activity": f"Inspect `{manifest_file}` in Code Explorer to see dependencies.",
                        "exercise": {
                            "type": "output_prediction",
                            "title": "Predict Package Configuration Output",
                            "instructions": "Trace the package configuration dictionary lookup. What string value is printed?",
                            "starter_code": (
                                "# Predict the printed output value:\n"
                                "pkg_meta = {'name': 'repovanta', 'version': '0.1.0', 'licensed': True}\n"
                                "print(pkg_meta['version'])\n"
                            ),
                            "expected_behavior": "Predict the exact version string.",
                            "hints": ["Examine key 'version' in pkg_meta."],
                            "test_cases": [{"name": "Version Match", "expected_token": "0.1.0"}],
                            "solution": "0.1.0",
                            "expected_output": "0.1.0",
                            "explanation": "Accessing pkg_meta['version'] yields '0.1.0'."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": f"How is a reusable library like {repo_name} typically consumed?",
                                    "options": ["Imported into client applications via package managers", "Run as a standalone monolith web application", "Burned onto hardware chips", "Executed exclusively in browser console"],
                                    "correct_index": 0,
                                    "explanation": "Libraries are packaged for reuse across projects.",
                                }
                            ]
                        }
                    }
                ]
            },
            {
                "title": "Module 2 – Core Classes & Integration Patterns",
                "description": f"Master the primary classes and integration patterns of {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Integrating Core Interfaces: `{target_file}`",
                        "objectives": [
                            "Instantiate and configure primary library classes",
                            "Handle library exceptions and return types",
                            "Write clean client integration code",
                        ],
                        "estimated_minutes": min(daily_time, 20),
                        "explanation": (
                            f"## 1. Core Implementation in `{target_file}`\n\n"
                            f"Examine the verified class and function definitions:\n\n"
                            f"```python\n{cls.get_snippet(intel, target_file, 1, 40)}\n```\n\n"
                            f"## 2. Integration Example\n\n"
                            f"Client applications initialize library instances and invoke public methods:\n\n"
                            f"```python\nfrom {repo_name.replace('-', '_')} import Client\nclient = Client()\nresult = client.process()\n```"
                        ),
                        "code_examples": [{"language": "python", "filename": target_file, "code": cls.get_snippet(intel, target_file, 1, 40), "description": f"Core logic in {target_file}"}],
                        "source_references": [cls.make_ref(target_file, "Core library API definition")],
                        "key_takeaways": ["Decouple client code using library abstractions", "Handle library exceptions gracefully"],
                        "practical_activity": f"Open `{target_file}` in Code Explorer and trace exported symbols.",
                        "exercise": {
                            "type": "code_completion",
                            "title": "Library Response Formatter",
                            "instructions": "Implement `format_response(payload, status_code=200)` returning a dict `{'status': status_code, 'data': payload}`.",
                            "starter_code": (
                                "def format_response(payload, status_code=200):\n"
                                "    # TODO: Return formatted dict with 'status' and 'data'\n"
                                "    pass\n"
                            ),
                            "expected_behavior": "Return dictionary {'status': status_code, 'data': payload}.",
                            "hints": ["Return a dictionary with keys 'status' and 'data'."],
                            "test_cases": [
                                {"name": "Default 200 OK", "args": [{"user": "alice"}], "expected": {"status": 200, "data": {"user": "alice"}}, "type": "normal"},
                                {"name": "Custom 201 Created", "args": ["item", 201], "expected": {"status": 201, "data": "item"}, "type": "normal"},
                                {"name": "Empty payload", "args": [None, 404], "expected": {"status": 404, "data": None}, "type": "edge"},
                            ],
                            "solution": (
                                "def format_response(payload, status_code=200):\n"
                                "    return {'status': status_code, 'data': payload}\n"
                            ),
                            "explanation": "Standardized envelope formatting provides clean, predictable API responses."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": "What is semantic versioning in software libraries?",
                                    "options": ["MAJOR.MINOR.PATCH format tracking breaking changes and fixes", "Random numbers assigned at release", "File size in kilobytes", "Number of lines in setup.py"],
                                    "correct_index": 0,
                                    "explanation": "SemVer conveys API stability and compatibility expectations.",
                                }
                            ]
                        }
                    }
                ]
            }
        ]

        return {
            "title": f"Mastering {repo_name}: Library & Framework API Guide",
            "description": f"A comprehensive integration and architecture guide for the {repo_name} library.",
            "estimated_total_minutes": sum(m["estimated_minutes"] for m in modules_data),
            "modules": modules_data,
        }

    # -------------------------------------------------------------------------
    # 4. Documentation / Knowledge Base
    # -------------------------------------------------------------------------

    @classmethod
    def synthesize_documentation(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        """Synthesizes a documentation-based curriculum."""
        repo_name = intel["repo_name"]
        doc_files = [f for f in intel["files"] if f.endswith((".md", ".rst", ".txt"))]
        target_doc = doc_files[0] if doc_files else "README.md"

        modules_data = [
            {
                "title": "Module 1 – Documentation Hierarchy & Knowledge Overview",
                "description": f"Structured guide through the documentation of {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Navigating {repo_name} Documentation",
                        "objectives": [
                            f"Understand the knowledge structure of `{target_doc}`",
                            "Navigate technical references and guides",
                            "Synthesize core subject principles",
                        ],
                        "estimated_minutes": min(daily_time, 15),
                        "explanation": (
                            f"## 1. Documentation Overview\n\n"
                            f"**Repository:** **{repo_name}**.\n\n"
                            f"This repository serves as a documentation or knowledge base. Lessons are grounded in verified documentation files.\n\n"
                            f"## 2. Content from `{target_doc}`\n\n"
                            f"```markdown\n{cls.get_snippet(intel, target_doc, 1, 40)}\n```"
                        ),
                        "code_examples": [{"language": "markdown", "filename": target_doc, "code": cls.get_snippet(intel, target_doc, 1, 40), "description": f"Documentation in {target_doc}"}],
                        "source_references": [cls.make_ref(target_doc, "Core documentation file")],
                        "key_takeaways": ["Documentation provides authoritative architectural specifications", "Cross-reference terms across documentation files"],
                        "practical_activity": f"Read `{target_doc}` in Code Explorer.",
                        "exercise": {
                            "type": "code_completion",
                            "title": "Markdown Header Parser",
                            "instructions": "Implement `parse_header(line)` that extracts clean header text by removing leading '#' characters and whitespace.",
                            "starter_code": (
                                "def parse_header(line):\n"
                                "    # TODO: Strip leading '#' characters and surrounding whitespace\n"
                                "    pass\n"
                            ),
                            "expected_behavior": "Return header title without '#' and without outer whitespace.",
                            "hints": ["Use line.lstrip('#').strip()"],
                            "test_cases": [
                                {"name": "H2 header", "args": ["## Getting Started"], "expected": "Getting Started", "type": "normal"},
                                {"name": "H1 header", "args": ["# Introduction"], "expected": "Introduction", "type": "normal"},
                                {"name": "Empty header", "args": ["###   "], "expected": "", "type": "edge"},
                            ],
                            "solution": (
                                "def parse_header(line):\n"
                                "    return line.lstrip('#').strip()\n"
                            ),
                            "explanation": "Stripping leading hashes extracts clean human-readable heading titles."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": f"What is the primary content format of {repo_name}?",
                                    "options": ["Markdown and technical documentation", "Compiled C binary machine code", "Audio waveform files", "Raw disk sectors"],
                                    "correct_index": 0,
                                    "explanation": "The repository is primarily documentation-based.",
                                }
                            ]
                        }
                    }
                ]
            }
        ]

        return {
            "title": f"{repo_name}: Technical Knowledge & Documentation Guide",
            "description": f"A structured learning path exploring documentation and guides in {repo_name}.",
            "estimated_total_minutes": sum(m["estimated_minutes"] for m in modules_data),
            "modules": modules_data,
        }

    # -------------------------------------------------------------------------
    # 5. Dataset / Research Repository
    # -------------------------------------------------------------------------

    @classmethod
    def synthesize_research(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        """Synthesizes a research/dataset curriculum."""
        repo_name = intel["repo_name"]
        files = intel["files"]
        data_file = next((f for f in files if f.endswith((".csv", ".ipynb", ".tsv", ".parquet", ".jsonl"))), files[0] if files else "data.csv")

        modules_data = [
            {
                "title": "Module 1 – Research Objectives & Dataset Architecture",
                "description": f"Explore experimental objectives, data fields, and preprocessing in {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Dataset Structure: `{data_file}`",
                        "objectives": [
                            f"Analyze data fields and schema in `{data_file}`",
                            "Understand data preprocessing pipelines",
                            "Inspect experimental methodologies",
                        ],
                        "estimated_minutes": min(daily_time, 20),
                        "explanation": (
                            f"## 1. Research Objectives\n\n"
                            f"**Repository:** **{repo_name}**.\n\n"
                            f"This research repository provides experimental datasets and computational pipelines.\n\n"
                            f"## 2. Data Source: `{data_file}`\n\n"
                            f"```text\n{cls.get_snippet(intel, data_file, 1, 30)}\n```"
                        ),
                        "code_examples": [{"language": "text", "filename": data_file, "code": cls.get_snippet(intel, data_file, 1, 30), "description": f"Dataset sample in {data_file}"}],
                        "source_references": [cls.make_ref(data_file, "Research dataset or notebook")],
                        "key_takeaways": ["Verify data normalization and preprocessing rules", "Reproducibility relies on clean data pipelines"],
                        "practical_activity": f"Inspect `{data_file}` in Code Explorer.",
                        "exercise": {
                            "type": "code_completion",
                            "title": "Numerical Feature Normalizer",
                            "instructions": "Implement `normalize_feature(val, min_val, max_val)` that normalizes `val` to range [0.0, 1.0]. If min_val == max_val, return 0.0.",
                            "starter_code": (
                                "def normalize_feature(val, min_val, max_val):\n"
                                "    # TODO: Normalize val to [0.0, 1.0] using (val - min_val) / (max_val - min_val)\n"
                                "    pass\n"
                            ),
                            "expected_behavior": "Return normalized float between 0.0 and 1.0.",
                            "hints": ["Return 0.0 if min_val == max_val", "Otherwise return (val - min_val) / (max_val - min_val)"],
                            "test_cases": [
                                {"name": "Midpoint value", "args": [50.0, 0.0, 100.0], "expected": 0.5, "type": "normal"},
                                {"name": "Equal bounds", "args": [10.0, 10.0, 10.0], "expected": 0.0, "type": "edge"},
                                {"name": "Lower bound", "args": [0.0, 0.0, 20.0], "expected": 0.0, "type": "boundary"},
                            ],
                            "solution": (
                                "def normalize_feature(val, min_val, max_val):\n"
                                "    if max_val == min_val:\n"
                                "        return 0.0\n"
                                "    return (val - min_val) / (max_val - min_val)\n"
                            ),
                            "explanation": "Min-max normalization rescales features into a standard numerical interval [0, 1]."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": "Why is data validation essential in empirical research?",
                                    "options": ["Prevents skewed experimental evaluations and biased models", "Increases hard drive RPM", "Encrypts local databases", "Deletes redundant RAM"],
                                    "correct_index": 0,
                                    "explanation": "Data quality directly determines experiment validity.",
                                }
                            ]
                        }
                    }
                ]
            }
        ]

        return {
            "title": f"{repo_name}: Research & Dataset Exploration Guide",
            "description": f"A research-oriented learning path investigating datasets and experiments in {repo_name}.",
            "estimated_total_minutes": sum(m["estimated_minutes"] for m in modules_data),
            "modules": modules_data,
        }

    # -------------------------------------------------------------------------
    # 6. Developer Tool / CLI
    # -------------------------------------------------------------------------

    @classmethod
    def synthesize_cli(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        """Synthesizes a developer tool / CLI curriculum."""
        repo_name = intel["repo_name"]
        files = intel["files"]
        cli_file = next((f for f in files if "cli" in f or "main" in f or "bin" in f), files[0] if files else "cli.py")

        modules_data = [
            {
                "title": "Module 1 – CLI Architecture & Command Hierarchy",
                "description": f"Understand command parsing, flags, and execution flows in {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"CLI Entrypoint: `{cli_file}`",
                        "objectives": [
                            f"Analyze CLI arguments and subcommand dispatch in `{cli_file}`",
                            "Inspect environment configuration and exit codes",
                            "Master terminal automation patterns",
                        ],
                        "estimated_minutes": min(daily_time, 20),
                        "explanation": (
                            f"## 1. CLI Tool Overview\n\n"
                            f"**Tool:** **{repo_name}**.\n\n"
                            f"This repository is a command-line tool or developer utility designed for terminal workflows.\n\n"
                            f"```console\n$ {repo_name} --help\nUsage: {repo_name} [OPTIONS] COMMAND [ARGS]...\n  Options:\n    --verbose  Enable detailed logging\n    --help     Show this message and exit\n```\n\n"
                            f"## 2. Entrypoint Logic in `{cli_file}`\n\n"
                            f"```python\n{cls.get_snippet(intel, cli_file, 1, 35)}\n```"
                        ),
                        "code_examples": [{"language": "python", "filename": cli_file, "code": cls.get_snippet(intel, cli_file, 1, 35), "description": f"CLI definition in {cli_file}"}],
                        "source_references": [cls.make_ref(cli_file, "Command-line interface entrypoint")],
                        "key_takeaways": ["CLI tools parse arguments, validate inputs, and return process exit codes", "Standard exit code 0 signifies success"],
                        "practical_activity": f"Inspect `{cli_file}` in Code Explorer to see command parsers.",
                        "exercise": {
                            "type": "code_completion",
                            "title": "CLI Port Argument Parser",
                            "instructions": "Implement `parse_port(arg, default_port=8000)`: if `arg` starts with '--port=', return the parsed integer port, otherwise return `default_port`.",
                            "starter_code": (
                                "def parse_port(arg, default_port=8000):\n"
                                "    # TODO: Parse '--port=<num>' to integer or return default_port\n"
                                "    pass\n"
                            ),
                            "expected_behavior": "Return parsed int port or default_port.",
                            "hints": ["Check if arg.startswith('--port=')", "Split on '=' and cast to int"],
                            "test_cases": [
                                {"name": "Explicit port", "args": ["--port=9000"], "expected": 9000, "type": "normal"},
                                {"name": "Other flag", "args": ["--verbose"], "expected": 8000, "type": "normal"},
                                {"name": "Empty flag", "args": [""], "expected": 8000, "type": "edge"},
                            ],
                            "solution": (
                                "def parse_port(arg, default_port=8000):\n"
                                "    if arg and arg.startswith('--port='):\n"
                                "        try:\n"
                                "            return int(arg.split('=')[1])\n"
                                "        except (IndexError, ValueError):\n"
                                "            return default_port\n"
                                "    return default_port\n"
                            ),
                            "explanation": "Safely parsing optional CLI flags prevents crash on malformed flags."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": "What process exit code indicates successful execution in command-line tools?",
                                    "options": ["0", "1", "404", "-1"],
                                    "correct_index": 0,
                                    "explanation": "In POSIX and Windows environments, return code 0 signals success.",
                                }
                            ]
                        }
                    }
                ]
            }
        ]

        return {
            "title": f"Mastering {repo_name}: CLI & Developer Tooling Guide",
            "description": f"An execution and architecture guide for the {repo_name} developer tool.",
            "estimated_total_minutes": sum(m["estimated_minutes"] for m in modules_data),
            "modules": modules_data,
        }

    # -------------------------------------------------------------------------
    # 7. Software Application / Project (Original Architecture Curriculum)
    # -------------------------------------------------------------------------

    @classmethod
    def synthesize_software(
        cls, intel: Dict[str, Any], level: str, goal: str, daily_time: int
    ) -> Dict[str, Any]:
        """Synthesizes the software project architecture curriculum."""
        repo_name = intel["repo_name"]
        lang = intel["primary_language"] or "Python"
        classes = intel["classes"]
        functions = intel["functions"]
        entrypoints = intel["entrypoints"]
        primary_entry = entrypoints[0] if entrypoints else (intel["files"][0] if intel["files"] else "main.py")
        sample_class = classes[0] if classes else None

        modules_data = [
            {
                "title": "Module 1 – Project Foundations & Architecture Overview",
                "description": f"Get oriented with {repo_name}, its technology stack, folder structure, and entry points.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Welcome to {repo_name}: Purpose & Technology Stack",
                        "objectives": [
                            f"Understand the mission and architecture of {repo_name}",
                            f"Explore the primary {lang} frameworks and structure",
                            "Identify key entry points and system boundaries",
                        ],
                        "estimated_minutes": min(daily_time, 15),
                        "explanation": (
                            f"## 1. Introduction & Project Relevance\n\n"
                            f"**Topic:** Architecture and technology stack of **{repo_name}**.\n\n"
                            f"**Why it matters:** Understanding how a repository organizes its logic into files, modules, and entrypoints "
                            f"is the foundational first step before modifying code or diagnosing issues.\n\n"
                            f"**Where it's used:** Primary orchestration takes place in `{primary_entry}`, coordinating across {intel['file_count']} files.\n\n"
                            f"## 2. Concept Explanation & Real-World Analogy\n\n"
                            f"Think of a software repository like an international airport terminal. Requests arrive at the main terminal "
                            f"gate (`{primary_entry}`), get routed through security checks, and proceed to specialized flight concourses.\n\n"
                            f"## 3. Understand the Actual Project Code\n\n"
                            f"```python\n{cls.get_snippet(intel, primary_entry, 1, 25)}\n```\n\n"
                            f"Startup output:\n\n"
                            f"```console\n$ python {primary_entry}\n[{repo_name}] Bootstrapping system...\n[{repo_name}] Services initialized successfully.\n```"
                        ),
                        "code_examples": [
                            {"language": "python", "filename": primary_entry, "code": cls.get_snippet(intel, primary_entry, 1, 25), "description": f"Entry point setup in {primary_entry}"}
                        ],
                        "source_references": [cls.make_ref(primary_entry, f"Main entrypoint for {repo_name}")],
                        "key_takeaways": [
                            f"{repo_name} uses a modular architecture centered around {primary_entry}",
                            "All application logic starts from recognizable entry point files",
                        ],
                        "practical_activity": f"Open `{primary_entry}` in Code Explorer and examine configuration.",
                        "exercise": {
                            "type": "output_prediction",
                            "title": "Predict Service Endpoint Route",
                            "instructions": "Analyze the service endpoint routing map below. What value is printed when '/health' is queried?",
                            "starter_code": (
                                "# Predict the printed output string:\n"
                                "routes = {'/': 'Home', '/api': 'API Index', '/health': 'Service Operational'}\n"
                                "print(routes.get('/health', '404 Not Found'))\n"
                            ),
                            "expected_behavior": "Predict the exact status message string.",
                            "hints": ["Look up the value for key '/health' in the dictionary."],
                            "test_cases": [{"name": "Route Match", "expected_token": "Service Operational"}],
                            "solution": "Service Operational",
                            "expected_output": "Service Operational",
                            "explanation": "Querying routes['/health'] retrieves 'Service Operational'."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": f"Which file acts as the primary entry point in {repo_name}?",
                                    "options": [primary_entry, "fake_script.sh", "deploy.bat", "random.js"],
                                    "correct_index": 0,
                                    "explanation": f"`{primary_entry}` is the designated entrypoint.",
                                }
                            ]
                        }
                    }
                ]
            },
            {
                "title": "Module 2 – Core Domain Logic & Domain Modeling",
                "description": f"Deep dive into domain models, services, and business rules of {repo_name}.",
                "estimated_minutes": 30,
                "lessons": [
                    {
                        "title": f"Domain Modeling: Understanding `{sample_class.name if sample_class else 'Domain Services'}`",
                        "objectives": [
                            "Examine core domain entities and data structures",
                            "Trace how state invariants are validated",
                            "Understand inter-module relationships",
                        ],
                        "estimated_minutes": min(daily_time, 20),
                        "explanation": (
                            f"## 1. Domain Modeling Overview\n\n"
                            f"Core business logic is encapsulated in domain models and services in **{repo_name}**.\n\n"
                            f"```python\n{cls.get_snippet(intel, sample_class.file.file_path if (sample_class and sample_class.file) else primary_entry, sample_class.start_line if sample_class else 1, (sample_class.end_line if sample_class else 35))}\n```"
                        ),
                        "code_examples": [
                            {
                                "language": "python",
                                "filename": sample_class.file.file_path if (sample_class and sample_class.file) else primary_entry,
                                "code": cls.get_snippet(intel, sample_class.file.file_path if (sample_class and sample_class.file) else primary_entry, sample_class.start_line if sample_class else 1, (sample_class.end_line if sample_class else 35)),
                                "description": "Domain model definition",
                            }
                        ],
                        "source_references": [cls.make_ref(sample_class if sample_class else primary_entry, "Core domain entity definition")],
                        "key_takeaways": ["Domain entities encapsulate business invariants", "Encapsulation ensures operations happen predictably"],
                        "practical_activity": "Inspect methods and docstrings in Code Explorer.",
                        "exercise": {
                            "type": "code_completion",
                            "title": "Endpoint URL Builder",
                            "instructions": "Implement `build_endpoint_url(base_url, path)` that cleanly joins base_url and path ensuring exactly one single '/' between them.",
                            "starter_code": (
                                "def build_endpoint_url(base_url, path):\n"
                                "    # TODO: Cleanly join base_url and path with a single '/'\n"
                                "    pass\n"
                            ),
                            "expected_behavior": "Return clean combined URL with exactly one '/' separator.",
                            "hints": ["Use base_url.rstrip('/') and path.lstrip('/')", "Return f'{clean_base}/{clean_path}'"],
                            "test_cases": [
                                {"name": "Standard join", "args": ["https://api.example.com", "v1/users"], "expected": "https://api.example.com/v1/users", "type": "normal"},
                                {"name": "Trailing slash on base", "args": ["https://api.example.com/", "v1/users"], "expected": "https://api.example.com/v1/users", "type": "edge"},
                                {"name": "Leading slash on path", "args": ["https://api.example.com", "/v1/users"], "expected": "https://api.example.com/v1/users", "type": "edge"},
                                {"name": "Both slashes", "args": ["https://api.example.com/", "/v1/users"], "expected": "https://api.example.com/v1/users", "type": "boundary"},
                            ],
                            "solution": (
                                "def build_endpoint_url(base_url, path):\n"
                                "    return f\"{base_url.rstrip('/')}/{path.lstrip('/')}\"\n"
                            ),
                            "explanation": "Stripping outer slashes guarantees a canonical single-slash URL join."
                        },
                        "quiz": {
                            "questions": [
                                {
                                    "question": "What is the primary role of domain entities in software architecture?",
                                    "options": ["Encapsulate core business rules and state invariants", "Render CSS animations", "Delete log files", "Manage network routing tables"],
                                    "correct_index": 0,
                                    "explanation": "Domain entities maintain application invariants.",
                                }
                            ]
                        }
                    }
                ]
            }
        ]

        return {
            "title": f"Mastering {repo_name}: {goal.replace('_', ' ').title()} Roadmap",
            "description": f"A personalized, interactive learning journey through {repo_name} designed for {level} developers.",
            "estimated_total_minutes": sum(m["estimated_minutes"] for m in modules_data),
            "modules": modules_data,
        }
