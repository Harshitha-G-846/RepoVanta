import os
import logging
from typing import Dict, Any, List, Optional, Set, Tuple

from app.analysis.redactor import redact_secrets

logger = logging.getLogger(__name__)


DIFFICULTY_ORDER = [
    "beginner",
    "elementary",
    "intermediate",
    "upper_intermediate",
    "advanced",
    "expert",
]

DIFFICULTY_DISPLAY = {
    "beginner": "Level 1 • Beginner",
    "elementary": "Level 2 • Elementary",
    "intermediate": "Level 3 • Intermediate",
    "upper_intermediate": "Level 4 • Upper Intermediate",
    "advanced": "Level 5 • Advanced",
    "expert": "Level 6 • Expert / Mastery",
}


class LevelProgressionSynthesizer:
    """
    Continuous, repository-purpose-aware multi-level curriculum synthesizer.
    Organizes learning content into a structured Coursera-inspired hierarchy:
      Learning Journey -> Levels -> Modules -> Lessons + Module/Level Assessments.
    """

    @staticmethod
    def get_snippet(intel: Dict[str, Any], rel_path: str, start: int = 1, end: int = 35) -> str:
        clone_root = intel.get("clone_root", "")
        if not clone_root or not os.path.isdir(clone_root):
            return f"# Source preview for {rel_path} (lines {start}-{end})"
        full_path = os.path.join(clone_root, rel_path.replace("/", os.sep))
        if not os.path.isfile(full_path):
            return f"# File located at {rel_path}"
        try:
            with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                lines = f.readlines()
            snippet_lines = lines[max(0, start - 1): min(len(lines), end)]
            joined = "".join(snippet_lines[:35])
            return redact_secrets(joined) if joined.strip() else f"# File located at {rel_path}"
        except Exception:
            return f"# Reference in {rel_path}"

    @staticmethod
    def make_ref(file_path: str, start: int = 1, end: int = 35, symbol_name: Optional[str] = None, desc: str = "") -> Dict[str, Any]:
        return {
            "file_path": str(file_path),
            "start_line": max(1, int(start)),
            "end_line": max(1, int(end)),
            "symbol_name": symbol_name,
            "description": desc or f"Source reference in {file_path}",
        }

    # -------------------------------------------------------------------------
    # Level Blueprints per Repository Type
    # -------------------------------------------------------------------------

    @classmethod
    def get_blueprints(cls, repo_type: str, repo_name: str, goal: str = "complete") -> List[Dict[str, Any]]:
        """
        Returns progressive level blueprints tailored to repository_type and learner goal.
        Each blueprint represents a logical stage from Beginner -> Expert/Mastery.
        """
        if repo_type == "dsa_collection":
            blueprints = [
                {
                    "level_number": 1,
                    "difficulty": "beginner",
                    "level_title": "Level 1 – Algorithmic Foundations & Searching",
                    "description": f"Build foundational Python & Big-O intuition (prerequisites) and master sequential and binary searching in {repo_name}.",
                    "prerequisites": [
                        "External Prerequisite: Basic Python variables, loops, functions, and lists",
                        "External Prerequisite: Big-O asymptotic time & space notation",
                    ],
                    "objectives": [
                        "Understand prerequisite Python & asymptotic complexity basics",
                        "Trace linear search and binary search algorithms step-by-step",
                        "Analyze O(n) vs O(log n) search efficiency",
                    ],
                    "topics": [
                        {
                            "id": "python_dsa_prereqs",
                            "title": "Python & Complexity Prerequisites for DSA",
                            "is_external_prereq": True,
                            "patterns": ["array", "basic", "intro", "readme"],
                            "analogy": "Learning musical scales and rhythm notation before performing a full symphony.",
                            "complexity": "Array index access: O(1) time. Linear scan: O(n) time.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Find Maximum Element in a Sequence",
                                "instructions": "Implement `find_max(nums)` using a single loop without calling built-in `max()`. Return `None` if `nums` is empty.",
                                "starter_code": "def find_max(nums):\n    # TODO: Handle empty list and return maximum value via iteration\n    pass\n",
                                "expected_behavior": "Return the largest integer in nums, or None if empty.",
                                "hints": ["Check `if not nums: return None`", "Initialize `best = nums[0]` and iterate."],
                                "test_cases": [
                                    {"name": "Positive list", "args": [[3, 9, 2, 7]], "expected": 9, "type": "normal"},
                                    {"name": "All negatives", "args": [[-10, -3, -25]], "expected": -3, "type": "edge"},
                                    {"name": "Empty list", "args": [[]], "expected": None, "type": "boundary"},
                                ],
                                "solution": "def find_max(nums):\n    if not nums:\n        return None\n    best = nums[0]\n    for val in nums:\n        if val > best:\n            best = val\n    return best\n",
                                "explanation": "Single-pass linear scan computes the extremum in O(n) time and O(1) space.",
                            },
                        },
                        {
                            "id": "searching_algorithms",
                            "title": "Searching Algorithms: Linear & Binary Search",
                            "is_external_prereq": False,
                            "patterns": ["search", "linear_search", "binary_search"],
                            "analogy": "Looking up a contact in an unsorted notebook page-by-page (Linear) vs opening a sorted dictionary in the middle (Binary).",
                            "complexity": "Linear Search: O(n) time, O(1) space. Binary Search: O(log n) time on sorted input.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Implement Iterative Binary Search",
                                "instructions": "Complete `binary_search(arr, target)` to return the index of `target` in sorted list `arr`, or `-1` if absent.",
                                "starter_code": "def binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    # TODO: Implement while loop halving the search space\n    pass\n",
                                "expected_behavior": "Return index of target or -1.",
                                "hints": ["Compute `mid = (low + high) // 2`", "Adjust `low = mid + 1` or `high = mid - 1`"],
                                "test_cases": [
                                    {"name": "Target present", "args": [[1, 3, 5, 7, 9], 7], "expected": 3, "type": "normal"},
                                    {"name": "Target missing", "args": [[1, 3, 5, 7, 9], 4], "expected": -1, "type": "normal"},
                                    {"name": "Empty list", "args": [[], 5], "expected": -1, "type": "edge"},
                                ],
                                "solution": "def binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n",
                                "explanation": "Halving the sorted search window on each comparison yields logarithmic O(log n) runtime.",
                            },
                        },
                    ],
                },
                {
                    "level_number": 2,
                    "difficulty": "elementary",
                    "level_title": "Level 2 – Elementary Sorting & Sequence Processing",
                    "description": f"Progress from searching to element ordering, invariant checks, and quadratic sorting algorithms in {repo_name}.",
                    "prerequisites": ["Level 1 – Algorithmic Foundations & Searching"],
                    "objectives": [
                        "Compare swap-based vs shift-based elementary sorting",
                        "Verify sorted sequence invariants and stability",
                        "Analyze O(n^2) worst-case vs best-case behavior",
                    ],
                    "topics": [
                        {
                            "id": "elementary_sorting",
                            "title": "Elementary Sorting: Bubble, Insertion & Selection Sort",
                            "is_external_prereq": False,
                            "patterns": ["bubble", "insertion", "selection", "sort"],
                            "analogy": "Sorting playing cards in your hand one card at a time (Insertion Sort) vs bubbling heavier objects upward.",
                            "complexity": "Bubble/Selection/Insertion Sort: O(n^2) average/worst time, O(1) auxiliary space.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Sort Order Verifier",
                                "instructions": "Implement `is_non_decreasing(items)` returning `True` if every element satisfies `items[i] <= items[i + 1]`.",
                                "starter_code": "def is_non_decreasing(items):\n    # TODO: Verify adjacent order across the sequence\n    pass\n",
                                "expected_behavior": "Return True if sorted in ascending order, else False.",
                                "hints": ["Loop `i` from 0 to `len(items) - 2`", "Return False immediately if `items[i] > items[i + 1]`"],
                                "test_cases": [
                                    {"name": "Sorted list", "args": [[1, 2, 2, 5]], "expected": True, "type": "normal"},
                                    {"name": "Unsorted list", "args": [[3, 1, 4]], "expected": False, "type": "normal"},
                                    {"name": "Empty list", "args": [[]], "expected": True, "type": "edge"},
                                ],
                                "solution": "def is_non_decreasing(items):\n    for i in range(len(items) - 1):\n        if items[i] > items[i + 1]:\n            return False\n    return True\n",
                                "explanation": "Invariant verification executes in single-pass O(n) time.",
                            },
                        },
                        {
                            "id": "two_pointer_sequences",
                            "title": "Two-Pointer Patterns & Sequence Partitioning",
                            "is_external_prereq": False,
                            "patterns": ["two_pointer", "palindrome", "array", "sort"],
                            "analogy": "Two runners starting from opposite ends of a track and converging toward the middle.",
                            "complexity": "Two-pointer scans achieve O(n) linear time with O(1) extra space.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Two-Pointer Sorted Pair Sum",
                                "instructions": "Given a sorted list `nums` and `target`, implement `has_pair_sum(nums, target)` using two pointers to return `True` if two elements sum to `target`.",
                                "starter_code": "def has_pair_sum(nums, target):\n    left, right = 0, len(nums) - 1\n    # TODO: Move pointers toward each other until sum matches target\n    pass\n",
                                "expected_behavior": "Return True if a pair sums to target, False otherwise.",
                                "hints": ["Compare `nums[left] + nums[right]` to `target`", "Increment `left` if too small; decrement `right` if too large"],
                                "test_cases": [
                                    {"name": "Pair exists", "args": [[1, 2, 4, 7, 11], 9], "expected": True, "type": "normal"},
                                    {"name": "No pair", "args": [[1, 2, 4, 7], 15], "expected": False, "type": "normal"},
                                    {"name": "Single item", "args": [[5], 5], "expected": False, "type": "edge"},
                                ],
                                "solution": "def has_pair_sum(nums, target):\n    left, right = 0, len(nums) - 1\n    while left < right:\n        curr = nums[left] + nums[right]\n        if curr == target:\n            return True\n        elif curr < target:\n            left += 1\n        else:\n            right -= 1\n    return False\n",
                                "explanation": "Exploiting sorted monotonicity reduces O(n^2) pair search to O(n) time.",
                            },
                        },
                    ],
                },
                {
                    "level_number": 3,
                    "difficulty": "intermediate",
                    "level_title": "Level 3 – Linear Data Structures: Linked Lists, Stacks & Queues",
                    "description": f"Master pointer-based linked structures and restricted-access LIFO/FIFO containers in {repo_name}.",
                    "prerequisites": ["Level 2 – Elementary Sorting & Sequence Processing"],
                    "objectives": [
                        "Understand node references in singly and doubly linked lists",
                        "Apply Stacks (LIFO) for balancing and backtracking problems",
                        "Apply Queues (FIFO) for level-order buffering",
                    ],
                    "topics": [
                        {
                            "id": "linked_lists_core",
                            "title": "Linked Lists & Dynamic Node Pointers",
                            "is_external_prereq": False,
                            "patterns": ["linked_list", "linkedlist", "node", "singly", "doubly"],
                            "analogy": "A train of railcars coupled via explicit connectors where cars can be uncoupled in O(1) time.",
                            "complexity": "Head insert/delete: O(1). Search by index: O(n).",
                            "exercise": {
                                "type": "bug_fixing",
                                "title": "Fix Stack Empty Pop Guard",
                                "instructions": "The `safe_pop` helper crashes with IndexError on an empty list. Fix it to return `None` when `stack` is empty.",
                                "starter_code": "def safe_pop(stack):\n    # BUG: Fails when stack is empty\n    return stack.pop()\n",
                                "expected_behavior": "Return popped element or None if empty.",
                                "hints": ["Check `if not stack:` before popping"],
                                "test_cases": [
                                    {"name": "Non-empty stack", "args": [[10, 20]], "expected": 20, "type": "normal"},
                                    {"name": "Empty stack", "args": [[]], "expected": None, "type": "edge"},
                                ],
                                "solution": "def safe_pop(stack):\n    if not stack:\n        return None\n    return stack.pop()\n",
                                "explanation": "Checking underflow conditions prevents runtime crashes in stack ADT operations.",
                            },
                        },
                        {
                            "id": "stacks_and_queues_core",
                            "title": "Stacks & Queues: LIFO vs FIFO Workflows",
                            "is_external_prereq": False,
                            "patterns": ["stack", "queue", "deque"],
                            "analogy": "An undo history stack (LIFO) versus a print-spooler waiting line (FIFO).",
                            "complexity": "Stack push/pop and Queue enqueue/dequeue operate in O(1) time with linked or deque backing.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Balanced Parentheses Validator with Stack",
                                "instructions": "Implement `is_balanced(expr)` returning `True` if parentheses `()` in `expr` are properly balanced.",
                                "starter_code": "def is_balanced(expr):\n    stack = []\n    # TODO: Push '(' and pop on ')' safely\n    pass\n",
                                "expected_behavior": "Return True if balanced, False otherwise.",
                                "hints": ["Push '(' onto stack", "On ')', return False if stack is empty else pop", "Return len(stack) == 0"],
                                "test_cases": [
                                    {"name": "Balanced", "args": ["((a+b)*c)"], "expected": True, "type": "normal"},
                                    {"name": "Unclosed", "args": ["(()"], "expected": False, "type": "edge"},
                                    {"name": "Extra closing", "args": [")("], "expected": False, "type": "boundary"},
                                ],
                                "solution": "def is_balanced(expr):\n    stack = []\n    for ch in expr:\n        if ch == '(':\n            stack.append(ch)\n        elif ch == ')':\n            if not stack:\n                return False\n            stack.pop()\n    return len(stack) == 0\n",
                                "explanation": "Stacks track nested state symmetry cleanly in O(n) time.",
                            },
                        },
                    ],
                },
                {
                    "level_number": 4,
                    "difficulty": "upper_intermediate",
                    "level_title": "Level 4 – Divide & Conquer, Recursion & Hierarchical Trees",
                    "description": f"Advance into recursive decomposition, O(n log n) sorting, and Binary Search Trees in {repo_name}.",
                    "prerequisites": ["Level 3 – Linear Data Structures: Linked Lists, Stacks & Queues"],
                    "objectives": [
                        "Master Merge Sort & Quick Sort divide-and-conquer partitioning",
                        "Construct and traverse Binary Trees and Binary Search Trees",
                        "Reason about recursion depth and balanced height log(n)",
                    ],
                    "topics": [
                        {
                            "id": "divide_conquer_sorts",
                            "title": "Divide & Conquer: Merge Sort & Quick Sort",
                            "is_external_prereq": False,
                            "patterns": ["merge", "quick", "recursion", "sort"],
                            "analogy": "Splitting an unsorted stack of exam papers between two graders and merging their sorted stacks cleanly.",
                            "complexity": "Merge Sort: O(n log n) guaranteed time, O(n) space. Quick Sort: O(n log n) average.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Merge Two Sorted Lists",
                                "instructions": "Implement `merge_sorted(a, b)` that combines two sorted lists into a single sorted list without calling `sorted()`.",
                                "starter_code": "def merge_sorted(a, b):\n    res = []\n    i = j = 0\n    # TODO: Compare elements and append remaining items\n    return res\n",
                                "expected_behavior": "Return sorted merged list of elements from a and b.",
                                "hints": ["Loop while `i < len(a) and j < len(b)`", "Extend `res` with `a[i:]` and `b[j:]`"],
                                "test_cases": [
                                    {"name": "Two sorted lists", "args": [[1, 4, 6], [2, 3, 5]], "expected": [1, 2, 3, 4, 5, 6], "type": "normal"},
                                    {"name": "One empty", "args": [[], [1, 2]], "expected": [1, 2], "type": "edge"},
                                ],
                                "solution": "def merge_sorted(a, b):\n    res = []\n    i = j = 0\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]:\n            res.append(a[i])\n            i += 1\n        else:\n            res.append(b[j])\n            j += 1\n    res.extend(a[i:])\n    res.extend(b[j:])\n    return res\n",
                                "explanation": "Two-way merge is the core O(n) combine step in Merge Sort.",
                            },
                        },
                        {
                            "id": "binary_trees_bst",
                            "title": "Binary Trees & Binary Search Tree Traversals",
                            "is_external_prereq": False,
                            "patterns": ["tree", "bst", "binary_tree", "binary_search_tree"],
                            "analogy": "A hierarchical decision flowchart where left branches hold smaller values and right branches hold larger values.",
                            "complexity": "BST Search/Insert: O(h) where h is height (O(log n) balanced). Traversals: O(n).",
                            "exercise": {
                                "type": "output_prediction",
                                "title": "Predict Recursive Factorial Trace",
                                "instructions": "Trace the recursive call stack below. What integer will be printed?",
                                "starter_code": "def fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\n\nprint(fact(4))\n",
                                "expected_behavior": "Predict printed integer value.",
                                "hints": ["4 * 3 * 2 * 1"],
                                "test_cases": [{"name": "Output Match", "expected_token": "24"}],
                                "solution": "24",
                                "expected_output": "24",
                                "explanation": "fact(4) evaluates 4 * 3 * 2 * 1 = 24.",
                            },
                        },
                    ],
                },
                {
                    "level_number": 5,
                    "difficulty": "advanced",
                    "level_title": "Level 5 – Hashing, Heaps, Balanced Trees & Graphs",
                    "description": f"Explore O(1) hash lookup engines, priority queues, self-balancing trees, and graph traversals in {repo_name}.",
                    "prerequisites": ["Level 4 – Divide & Conquer, Recursion & Hierarchical Trees"],
                    "objectives": [
                        "Understand hash collisions, load factors, and O(1) amortized lookup",
                        "Work with binary heaps / priority queues and prefix tries",
                        "Model graphs and traverse them via BFS and DFS",
                    ],
                    "topics": [
                        {
                            "id": "hashing_heaps_tries",
                            "title": "Hash Tables, Priority Heaps & Prefix Tries",
                            "is_external_prereq": False,
                            "patterns": ["hash", "heap", "trie", "avl", "red_black"],
                            "analogy": "A library locker key directly mapping a badge number to a shelf (Hash Table) vs an ER triage queue (Heap).",
                            "complexity": "Hash Lookup: O(1) average. Heap Push/Pop: O(log n). Trie Lookup: O(L) word length.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Frequency Counter with Hash Map",
                                "instructions": "Implement `char_frequency(text)` returning a dictionary mapping each non-space character to its frequency.",
                                "starter_code": "def char_frequency(text):\n    counts = {}\n    # TODO: Count frequencies skipping spaces\n    return counts\n",
                                "expected_behavior": "Return character frequency dictionary.",
                                "hints": ["Skip `if ch == ' ': continue`", "Use `counts[ch] = counts.get(ch, 0) + 1`"],
                                "test_cases": [
                                    {"name": "Basic word", "args": ["aab c"], "expected": {"a": 2, "b": 1, "c": 1}, "type": "normal"},
                                    {"name": "Empty string", "args": [""], "expected": {}, "type": "edge"},
                                ],
                                "solution": "def char_frequency(text):\n    counts = {}\n    for ch in text:\n        if ch != ' ':\n            counts[ch] = counts.get(ch, 0) + 1\n    return counts\n",
                                "explanation": "Dictionaries leverage hashing for O(1) average frequency increments.",
                            },
                        },
                    ],
                },
                {
                    "level_number": 6,
                    "difficulty": "expert",
                    "level_title": "Level 6 – Dynamic Programming & Advanced Problem Solving",
                    "description": f"Master overlapping subproblems, memoization, tabulation, and optimization problems in {repo_name}.",
                    "prerequisites": ["Level 5 – Hashing, Heaps, Balanced Trees & Graphs"],
                    "objectives": [
                        "Identify optimal substructure and overlapping subproblems",
                        "Convert top-down memoization to bottom-up DP tables",
                        "Solve classic optimization challenges like Knapsack, Coins & LCS",
                    ],
                    "topics": [
                        {
                            "id": "dynamic_programming_mastery",
                            "title": "Memoization, Tabulation & Dynamic Programming",
                            "is_external_prereq": False,
                            "patterns": ["dynamic_programming", "dp", "fib", "knapsack", "coin", "subsequence"],
                            "analogy": "Writing subproblem solutions into a ledger so identical questions are answered instantaneously instead of re-computed.",
                            "complexity": "Dynamic Programming turns exponential O(2^n) trees into O(n) or O(n * m) polynomial time.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Bottom-Up Climbing Stairs DP",
                                "instructions": "Implement `climb_stairs(n)`: each step you can climb 1 or 2 stairs. Return the number of distinct ways to reach the top (`n >= 0`).",
                                "starter_code": "def climb_stairs(n):\n    # TODO: Handle base cases n <= 1 and build bottom-up DP\n    pass\n",
                                "expected_behavior": "Return distinct ways to reach step n.",
                                "hints": ["For n=0 or n=1 return 1; for n=2 return 2", "dp[i] = dp[i-1] + dp[i-2]"],
                                "test_cases": [
                                    {"name": "n=4 stairs", "args": [4], "expected": 5, "type": "normal"},
                                    {"name": "n=1 stair", "args": [1], "expected": 1, "type": "edge"},
                                    {"name": "n=0 stairs", "args": [0], "expected": 1, "type": "boundary"},
                                ],
                                "solution": "def climb_stairs(n):\n    if n <= 1:\n        return 1\n    prev, curr = 1, 1\n    for _ in range(2, n + 1):\n        prev, curr = curr, prev + curr\n    return curr\n",
                                "explanation": "Rolling DP variables solve Fibonacci-style recurrences in O(n) time and O(1) space.",
                            },
                        },
                    ],
                },
            ]
            # Goal ordering bias for DSA
            if goal == "data_structures":
                # Keep progressive order while prioritizing data-structure-rich modules inside levels
                pass
            return blueprints

        # Software Project & General
        elif repo_type in ["software_project", "general_other"]:
            return [
                {
                    "level_number": 1,
                    "difficulty": "beginner",
                    "level_title": "Level 1 – Repository Orientation & Project Structure",
                    "description": f"Get oriented with {repo_name}, its entry points, directory taxonomy, and configuration layout.",
                    "prerequisites": ["Basic familiarity with reading project source trees"],
                    "objectives": [
                        f"Identify primary entry points and stack components in {repo_name}",
                        "Navigate directory boundaries cleanly",
                        "Understand dependency and environment configuration",
                    ],
                    "topics": [
                        {
                            "id": "repo_orientation",
                            "title": f"Architecture Orientation & Entry Points of {repo_name}",
                            "patterns": ["main.py", "app.py", "index", "readme", "config"],
                            "analogy": "Reading a building's lobby floor map before entering individual offices.",
                            "complexity": "Clean entry points decouple startup wiring from core domain rules.",
                            "exercise": {
                                "type": "output_prediction",
                                "title": "Predict Configuration Fallback Lookup",
                                "instructions": "Trace the config lookup below. What value will be printed?",
                                "starter_code": "config = {'env': 'development', 'port': 8000}\nprint(config.get('host', 'localhost'))\n",
                                "expected_behavior": "Predict printed fallback string.",
                                "hints": ["Key 'host' is absent, so dict.get returns the default argument."],
                                "test_cases": [{"name": "Default host", "expected_token": "localhost"}],
                                "solution": "localhost",
                                "expected_output": "localhost",
                                "explanation": "Using `.get(key, default)` safely resolves missing configuration fields.",
                            },
                        }
                    ],
                },
                {
                    "level_number": 2,
                    "difficulty": "elementary",
                    "level_title": "Level 2 – Core Components & Domain Modeling",
                    "description": f"Explore the primary classes, domain entities, and core functions driving {repo_name}.",
                    "prerequisites": ["Level 1 – Repository Orientation & Project Structure"],
                    "objectives": [
                        "Inspect primary classes and object encapsulation",
                        "Understand pure helper functions and parameter invariants",
                        "Trace symbol definitions across modules",
                    ],
                    "topics": [
                        {
                            "id": "core_domain_components",
                            "title": "Domain Models, Classes & Helper Mechanics",
                            "patterns": ["model", "schema", "domain", "calculator", "service", "utils"],
                            "analogy": "Standardized blueprints that enforce valid dimensions before construction begins.",
                            "complexity": "Encapsulated domain objects isolate invariant checks from transport layers.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Validate Non-Empty Domain Record",
                                "instructions": "Implement `is_valid_record(record)` returning `True` only when `record` is a dict containing a positive integer `'id'` and non-empty string `'name'`.",
                                "starter_code": "def is_valid_record(record):\n    # TODO: Validate id > 0 and non-empty stripped name\n    pass\n",
                                "expected_behavior": "Return True if record is valid, else False.",
                                "hints": ["Check isinstance(record, dict)", "Check record.get('id', 0) > 0 and bool(str(record.get('name', '')).strip())"],
                                "test_cases": [
                                    {"name": "Valid record", "args": [{"id": 1, "name": "Alpha"}], "expected": True, "type": "normal"},
                                    {"name": "Zero id", "args": [{"id": 0, "name": "Alpha"}], "expected": False, "type": "edge"},
                                    {"name": "Blank name", "args": [{"id": 2, "name": "   "}], "expected": False, "type": "boundary"},
                                ],
                                "solution": "def is_valid_record(record):\n    if not isinstance(record, dict):\n        return False\n    rec_id = record.get('id')\n    name = record.get('name')\n    return isinstance(rec_id, int) and rec_id > 0 and isinstance(name, str) and len(name.strip()) > 0\n",
                                "explanation": "Defensive boundary validation rejects malformed domain inputs early.",
                            },
                        }
                    ],
                },
                {
                    "level_number": 3,
                    "difficulty": "intermediate",
                    "level_title": "Level 3 – Backend Services, APIs & Data Workflows",
                    "description": f"Connect services, API boundaries, and database/storage pipelines in {repo_name}.",
                    "prerequisites": ["Level 2 – Core Components & Domain Modeling"],
                    "objectives": [
                        "Follow multi-layer request routing from API to service",
                        "Understand persistence models and transactional boundaries",
                        "Design clean service contracts",
                    ],
                    "topics": [
                        {
                            "id": "services_and_apis",
                            "title": "Service Orchestration & API Workflows",
                            "patterns": ["api", "route", "service", "database", "session", "repository"],
                            "analogy": "An airport control tower coordinating runways, schedules, and safety protocols.",
                            "complexity": "Layered service separation keeps controllers thin and testable.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Structured API Response Envelope",
                                "instructions": "Implement `build_api_response(ok, data=None, error=None)` returning `{'ok': bool(ok), 'data': data, 'error': error}`.",
                                "starter_code": "def build_api_response(ok, data=None, error=None):\n    # TODO: Return standardized response dictionary\n    pass\n",
                                "expected_behavior": "Return response dict with ok, data, error keys.",
                                "hints": ["Return a dict with keys 'ok', 'data', and 'error'"],
                                "test_cases": [
                                    {"name": "Success payload", "args": [True, {"count": 3}], "expected": {"ok": True, "data": {"count": 3}, "error": None}, "type": "normal"},
                                    {"name": "Error payload", "args": [False, None, "Not found"], "expected": {"ok": False, "data": None, "error": "Not found"}, "type": "edge"},
                                ],
                                "solution": "def build_api_response(ok, data=None, error=None):\n    return {'ok': bool(ok), 'data': data, 'error': error}\n",
                                "explanation": "Consistent response shapes simplify frontend and test assertions.",
                            },
                        }
                    ],
                },
                {
                    "level_number": 4,
                    "difficulty": "upper_intermediate",
                    "level_title": "Level 4 – Request Lifecycle, Security & Error Handling",
                    "description": f"Examine end-to-end request tracing, secret redaction, and defensive error handling in {repo_name}.",
                    "prerequisites": ["Level 3 – Backend Services, APIs & Data Workflows"],
                    "objectives": [
                        "Trace full execution from input request to persistence",
                        "Apply input sanitization and defensive guards",
                        "Design safe exception boundaries",
                    ],
                    "topics": [
                        {
                            "id": "lifecycle_and_security",
                            "title": "Defensive Guards & Exception Boundaries",
                            "patterns": ["auth", "security", "redact", "handler", "middleware"],
                            "analogy": "Circuit breakers that trip safely instead of letting surges burn out an entire building.",
                            "complexity": "Early validation short-circuits bad requests in O(1) time.",
                            "exercise": {
                                "type": "bug_fixing",
                                "title": "Fix Safe Division Guard",
                                "instructions": "Fix `safe_ratio(part, total)` so it returns `0.0` instead of raising ZeroDivisionError when `total == 0`.",
                                "starter_code": "def safe_ratio(part, total):\n    # BUG: Crashes when total is zero\n    return round(part / total, 2)\n",
                                "expected_behavior": "Return rounded ratio or 0.0 when total is 0.",
                                "hints": ["Check `if not total: return 0.0`"],
                                "test_cases": [
                                    {"name": "Valid ratio", "args": [3, 4], "expected": 0.75, "type": "normal"},
                                    {"name": "Zero denominator", "args": [5, 0], "expected": 0.0, "type": "edge"},
                                ],
                                "solution": "def safe_ratio(part, total):\n    if total == 0:\n        return 0.0\n    return round(part / total, 2)\n",
                                "explanation": "Guarding denominators prevents service-crashing ZeroDivisionError exceptions.",
                            },
                        }
                    ],
                },
                {
                    "level_number": 5,
                    "difficulty": "advanced",
                    "level_title": "Level 5 – Testing, Code Quality & Debugging",
                    "description": f"Strengthen reliability through automated tests, static analysis, and regression checks in {repo_name}.",
                    "prerequisites": ["Level 4 – Request Lifecycle, Security & Error Handling"],
                    "objectives": [
                        "Verify business invariants with boundary test cases",
                        "Apply static code quality checks",
                        "Refactor duplicated logic cleanly",
                    ],
                    "topics": [
                        {
                            "id": "testing_and_quality",
                            "title": "Automated Testing & Static Quality Verification",
                            "patterns": ["test", "pytest", "analysis", "ruff", "bandit"],
                            "analogy": "Pre-flight safety checklists every aircraft completes before takeoff.",
                            "complexity": "Fast isolated unit tests catch regressions before integration.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Test Suite Pass Rate Calculator",
                                "instructions": "Implement `pass_rate(passed, total)` returning percentage rounded to 1 decimal place (0.0 if `total <= 0`).",
                                "starter_code": "def pass_rate(passed, total):\n    # TODO: Compute percentage safely\n    pass\n",
                                "expected_behavior": "Return percentage 0.0..100.0 rounded to 1 decimal.",
                                "hints": ["Handle total <= 0", "Return round((passed / total) * 100.0, 1)"],
                                "test_cases": [
                                    {"name": "Three quarters", "args": [3, 4], "expected": 75.0, "type": "normal"},
                                    {"name": "Empty suite", "args": [0, 0], "expected": 0.0, "type": "edge"},
                                ],
                                "solution": "def pass_rate(passed, total):\n    if total <= 0:\n        return 0.0\n    return round((passed / total) * 100.0, 1)\n",
                                "explanation": "Reliable metrics protect quality dashboards from division-by-zero failures.",
                            },
                        }
                    ],
                },
                {
                    "level_number": 6,
                    "difficulty": "expert",
                    "level_title": "Level 6 – Design Patterns, Performance & Extensibility",
                    "description": f"Master architectural scalability, plugin extensibility, and production deployment readiness in {repo_name}.",
                    "prerequisites": ["Level 5 – Testing, Code Quality & Debugging"],
                    "objectives": [
                        "Design extensible strategy and factory abstractions",
                        "Eliminate redundant database or compute overhead",
                        "Prepare maintainable extension points",
                    ],
                    "topics": [
                        {
                            "id": "architecture_mastery",
                            "title": "Extensible Design Patterns & Optimization",
                            "patterns": ["synthesizer", "manager", "factory", "main"],
                            "analogy": "Modular electrical outlets allowing new appliances without rewiring the walls.",
                            "complexity": "Strategy dispatch achieves O(1) extensibility without modifying callers.",
                            "exercise": {
                                "type": "code_completion",
                                "title": "Strategy Dispatcher Helper",
                                "instructions": "Implement `dispatch_action(handlers, action, payload)` looking up `action` in `handlers` dict and calling it with `payload`, or returning `None` if unsupported.",
                                "starter_code": "def dispatch_action(handlers, action, payload):\n    # TODO: Look up handler and invoke with payload safely\n    pass\n",
                                "expected_behavior": "Invoke matching handler or return None.",
                                "hints": ["Use `fn = handlers.get(action)`", "Call `fn(payload)` if callable"],
                                "test_cases": [
                                    {"name": "Missing action", "args": [{}, "unknown", 10], "expected": None, "type": "edge"},
                                ],
                                "solution": "def dispatch_action(handlers, action, payload):\n    fn = handlers.get(action)\n    if callable(fn):\n        return fn(payload)\n    return None\n",
                                "explanation": "Table-driven dispatch eliminates brittle if/elif chains.",
                            },
                        }
                    ],
                },
            ]

        elif repo_type == "library_framework":
            titles = [
                ("beginner", "Level 1 – Installation, Packaging & Quickstart", "Package setup, manifest configuration, and first import.", ["setup", "pyproject", "__init__", "readme"]),
                ("elementary", "Level 2 – Core Public APIs & Interfaces", "Primary classes, exported symbols, and API contracts.", ["core", "client", "api", "interface"]),
                ("intermediate", "Level 3 – Common Usage Patterns & Workflows", "Idiomatic patterns and standard integrations.", ["utils", "helper", "pattern", "handler"]),
                ("upper_intermediate", "Level 4 – Internal Implementation & Architecture", "Under-the-hood execution flow and state handling.", ["engine", "internal", "base", "core"]),
                ("advanced", "Level 5 – Advanced Configuration & Error Handling", "Custom options, validation, and exception hierarchies.", ["config", "error", "exception", "settings"]),
                ("expert", "Level 6 – Extensibility, Plugins & Integration", "Building custom extensions and production packaging.", ["plugin", "extension", "adapter", "test"]),
            ]
        elif repo_type == "educational_resource":
            titles = [
                ("beginner", "Level 1 – Foundational Concepts & Setup", "Core introductory concepts and initial examples.", ["intro", "basic", "01", "part1"]),
                ("elementary", "Level 2 – Core Control Flow & Logic", "Conditional reasoning, iteration, and decomposition.", ["loop", "control", "flow", "02"]),
                ("intermediate", "Level 3 – Structured Data & Modularity", "Organizing state with collections and modular functions.", ["data", "func", "struct", "03"]),
                ("upper_intermediate", "Level 4 – Guided Practical Problem Solving", "Applying concepts to multi-step exercises.", ["exercise", "practice", "lab", "04"]),
                ("advanced", "Level 5 – Applied Intermediate Patterns", "Combining multiple concepts cleanly.", ["intermediate", "project", "pattern", "05"]),
                ("expert", "Level 6 – Mastery Capstone & Synthesis", "Integrating full-curriculum principles into complete solutions.", ["advanced", "capstone", "final", "06"]),
            ]
        elif repo_type == "documentation":
            titles = [
                ("beginner", "Level 1 – Documentation Overview & Getting Started", "Navigating documentation hierarchy and onboarding guides.", ["readme", "getting_started", "intro", "index"]),
                ("elementary", "Level 2 – Core Terminology & Foundations", "Key vocabulary, mental models, and structural conventions.", ["concept", "overview", "guide"]),
                ("intermediate", "Level 3 – Architecture & Reference Specifications", "System design specifications and module docs.", ["arch", "reference", "spec", "api"]),
                ("upper_intermediate", "Level 4 – Configuration & Operational Guides", "Deployment, environment, and usage guides.", ["config", "deploy", "usage", "ops"]),
                ("advanced", "Level 5 – Troubleshooting & Best Practices", "Diagnostics, pitfalls, and production guidelines.", ["troubleshoot", "faq", "security", "best"]),
                ("expert", "Level 6 – Deep Specification Mastery", "Contributing guidelines and advanced technical references.", ["contribut", "design", "rfc"]),
            ]
        elif repo_type == "research_dataset":
            titles = [
                ("beginner", "Level 1 – Research Objectives & Data Understanding", "Exploring dataset schemas, files, and problem framing.", [".csv", ".json", "data", "readme"]),
                ("elementary", "Level 2 – Data Cleaning & Preprocessing Pipelines", "Normalization, missing values, and feature extraction.", ["clean", "preprocess", "feature", "loader"]),
                ("intermediate", "Level 3 – Methodology & Baseline Implementation", "Core baseline models and experimental design.", ["model", "baseline", "train", "method"]),
                ("upper_intermediate", "Level 4 – Experiment Execution & Training Flow", "Running reproducible experiments and hyperparameter tuning.", ["experiment", "run", "pipeline", "trainer"]),
                ("advanced", "Level 5 – Evaluation Metrics & Error Analysis", "Quantitative benchmarking and statistical comparison.", ["eval", "metric", "score", "test"]),
                ("expert", "Level 6 – Advanced Experiments & Reproducibility", "Ablation studies and publication-ready reproducibility.", ["ablation", "paper", "report", "benchmark"]),
            ]
        else:  # developer_tool
            titles = [
                ("beginner", "Level 1 – CLI Orientation & Basic Usage", "Installing the tool, command flags, and basic execution.", ["cli", "main", "bin", "readme"]),
                ("elementary", "Level 2 – Core Commands & Argument Parsing", "Subcommands, flags, exit codes, and standard I/O.", ["cmd", "command", "parse", "arg"]),
                ("intermediate", "Level 3 – Configuration & Environment Profiles", "Config files, overrides, and workspace defaults.", ["config", "env", "settings", "profile"]),
                ("upper_intermediate", "Level 4 – Internal Execution Engine", "How the tool processes files and runs core tasks.", ["engine", "runner", "worker", "core"]),
                ("advanced", "Level 5 – Advanced Automation & Scripting", "Chaining workflows, CI hooks, and batch execution.", ["workflow", "batch", "script", "auto"]),
                ("expert", "Level 6 – Extensibility & Plugin Architecture", "Extending commands and writing custom integrations.", ["plugin", "hook", "ext", "test"]),
            ]

        # Build structured blueprint list for non-DSA / non-software types
        out = []
        for idx, (diff, ltitle, ldesc, pats) in enumerate(titles, start=1):
            prereqs = ["None (Entry Level)"] if idx == 1 else [titles[idx - 2][1]]
            out.append({
                "level_number": idx,
                "difficulty": diff,
                "level_title": ltitle,
                "description": ldesc,
                "prerequisites": prereqs,
                "objectives": [
                    f"Master core concepts in {ltitle}",
                    f"Examine grounded files matching {repo_name}",
                    "Complete coding exercises and assessments to unlock the next level",
                ],
                "topics": [
                    {
                        "id": f"{repo_type}_tier_{idx}",
                        "title": ltitle.split("–")[-1].strip(),
                        "is_external_prereq": False,
                        "patterns": pats,
                        "analogy": f"Progressing systematically through tier {idx} builds durable engineering fluency.",
                        "complexity": f"Stage {idx} emphasizes structured decomposition and predictable interfaces.",
                        "exercise": cls._tier_exercise(idx, repo_type, ltitle),
                    }
                ],
            })
        return out

    @staticmethod
    def _tier_exercise(tier_idx: int, repo_type: str, title: str) -> Dict[str, Any]:
        """Generates a deterministic, verified Python coding exercise with incomplete starter code."""
        exercises = [
            {
                "type": "output_prediction",
                "title": f"Trace Stage {tier_idx} Execution",
                "instructions": "Trace the dictionary configuration lookup below. What output value will be printed?",
                "starter_code": "settings = {'mode': 'strict', 'retries': 3}\nprint(settings['retries'] * 2)\n",
                "expected_behavior": "Predict the printed integer output.",
                "hints": ["Multiply settings['retries'] (3) by 2."],
                "test_cases": [{"name": "Output Match", "expected_token": "6"}],
                "solution": "6",
                "expected_output": "6",
                "explanation": "settings['retries'] is 3, and 3 * 2 = 6.",
            },
            {
                "type": "code_completion",
                "title": "Normalize Identifier String",
                "instructions": "Implement `normalize_key(raw)` to strip outer spaces, lowercase text, and replace spaces with underscores.",
                "starter_code": "def normalize_key(raw):\n    # TODO: Clean, lowercase, and replace internal spaces with '_'\n    pass\n",
                "expected_behavior": "Return normalized snake_case identifier string.",
                "hints": ["Use raw.strip().lower().replace(' ', '_')"],
                "test_cases": [
                    {"name": "Mixed case", "args": ["  Core Module  "], "expected": "core_module", "type": "normal"},
                    {"name": "Empty", "args": [""], "expected": "", "type": "edge"},
                ],
                "solution": "def normalize_key(raw):\n    return raw.strip().lower().replace(' ', '_')\n",
                "explanation": "Consistent key normalization avoids lookup mismatches.",
            },
            {
                "type": "code_completion",
                "title": "Bounded Value Clamping",
                "instructions": "Implement `clamp_score(value, low=0.0, high=100.0)` returning `value` constrained between `low` and `high`.",
                "starter_code": "def clamp_score(value, low=0.0, high=100.0):\n    # TODO: Return value clamped within [low, high]\n    pass\n",
                "expected_behavior": "Return clamped numeric score.",
                "hints": ["Use min(high, max(low, value))"],
                "test_cases": [
                    {"name": "In range", "args": [75.0], "expected": 75.0, "type": "normal"},
                    {"name": "Above max", "args": [120.0], "expected": 100.0, "type": "edge"},
                    {"name": "Below min", "args": [-5.0], "expected": 0.0, "type": "boundary"},
                ],
                "solution": "def clamp_score(value, low=0.0, high=100.0):\n    return min(high, max(low, value))\n",
                "explanation": "Clamping protects computed percentages from out-of-range drift.",
            },
            {
                "type": "bug_fixing",
                "title": "Fix Safe Dict Merge Bug",
                "instructions": "Fix `merge_defaults(user_cfg, defaults)` so user values override defaults without mutating `defaults`.",
                "starter_code": "def merge_defaults(user_cfg, defaults):\n    # BUG: Directly mutates defaults instead of copying\n    defaults.update(user_cfg)\n    return defaults\n",
                "expected_behavior": "Return merged dict without mutating defaults.",
                "hints": ["Copy `merged = dict(defaults)` before `.update(user_cfg)`"],
                "test_cases": [
                    {"name": "Override key", "args": [{"port": 9000}, {"port": 8000, "host": "0.0.0.0"}], "expected": {"port": 9000, "host": "0.0.0.0"}, "type": "normal"},
                ],
                "solution": "def merge_defaults(user_cfg, defaults):\n    merged = dict(defaults)\n    merged.update(user_cfg or {})\n    return merged\n",
                "explanation": "Defensive copying prevents side-effect mutation bugs across shared config templates.",
            },
            {
                "type": "code_completion",
                "title": "Unique Ordered Deduplicator",
                "instructions": "Implement `unique_ordered(items)` returning items with duplicates removed while preserving original first-seen order.",
                "starter_code": "def unique_ordered(items):\n    seen = set()\n    result = []\n    # TODO: Append unseen items while preserving order\n    return result\n",
                "expected_behavior": "Return deduplicated list preserving order.",
                "hints": ["Check `if x not in seen:` then add to both `seen` and `result`"],
                "test_cases": [
                    {"name": "Preserve order", "args": [["b", "a", "b", "c", "a"]], "expected": ["b", "a", "c"], "type": "normal"},
                    {"name": "Empty", "args": [[]], "expected": [], "type": "edge"},
                ],
                "solution": "def unique_ordered(items):\n    seen = set()\n    result = []\n    for item in items:\n        if item not in seen:\n            seen.add(item)\n            result.append(item)\n    return result\n",
                "explanation": "Combining a set with an output list deduplicates in O(n) time while preserving sequence order.",
            },
            {
                "type": "code_completion",
                "title": "Pipeline Stage Reducer",
                "instructions": "Implement `run_pipeline(value, steps)` that applies each function in `steps` sequentially to `value` and returns the final result.",
                "starter_code": "def run_pipeline(value, steps):\n    curr = value\n    # TODO: Apply each callable step in order\n    return curr\n",
                "expected_behavior": "Return transformed value after running all steps.",
                "hints": ["Loop `for fn in steps: curr = fn(curr)`"],
                "test_cases": [
                    {"name": "No steps", "args": [42, []], "expected": 42, "type": "edge"},
                ],
                "solution": "def run_pipeline(value, steps):\n    curr = value\n    for fn in steps:\n        curr = fn(curr)\n    return curr\n",
                "explanation": "Composable pipelines enable clean, extensible plugin chains.",
            },
        ]
        return exercises[(tier_idx - 1) % len(exercises)]

    # -------------------------------------------------------------------------
    # Level Materialization (Files, Lessons, Quizzes, Module & Level Assessments)
    # -------------------------------------------------------------------------

    @classmethod
    def _pick_target_file(
        cls,
        intel: Dict[str, Any],
        patterns: List[str],
        used_files: Set[str],
        prefer_unused: bool = True,
    ) -> str:
        all_files = intel.get("files") or []
        py_files = [f for f in all_files if f.endswith(".py")]
        candidates_pool = py_files if py_files else all_files
        if not candidates_pool:
            return "main.py"

        # 1. Exact/pattern match among unused files first
        if prefer_unused:
            for f in candidates_pool:
                if f not in used_files and any(p in f.lower() for p in patterns):
                    return f
            # Any unused file matching suffix/code
            for f in candidates_pool:
                if f not in used_files:
                    return f

        # 2. Any file matching pattern
        for f in candidates_pool:
            if any(p in f.lower() for p in patterns):
                return f

        return candidates_pool[0]

    @classmethod
    def _materialize_level(
        cls,
        bp: Dict[str, Any],
        intel: Dict[str, Any],
        daily_time: int,
        repo_type: str,
        covered_titles: Set[str],
        used_files: Set[str],
        level_number_override: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Materializes one full Level object with Modules, Lessons, Exercises, Quizzes, and Assessments."""
        repo_name = intel["repo_name"]
        lvl_num = level_number_override or bp["level_number"]
        modules_out: List[Dict[str, Any]] = []

        for t_idx, topic in enumerate(bp["topics"]):
            mod_title_base = topic["title"]
            # Guarantee non-duplicate module titles
            mod_title = mod_title_base
            if mod_title.lower() in covered_titles:
                mod_title = f"{mod_title_base} (Level {lvl_num})"
            covered_titles.add(mod_title.lower())

            target_file = cls._pick_target_file(
                intel,
                topic.get("patterns", []),
                used_files,
                prefer_unused=True,
            )
            used_files.add(target_file)

            is_prereq = bool(topic.get("is_external_prereq", False))
            prereq_banner = ""
            if is_prereq:
                prereq_banner = (
                    "> [!NOTE]\n"
                    "> **External Prerequisite Lesson**: Foundational concepts below prepare you to read the repository's actual source files effectively. "
                    "When grounded examples exist in `{}` they are referenced directly.\n\n".format(target_file)
                )

            snippet = cls.get_snippet(intel, target_file, 1, 35)
            lang = "markdown" if target_file.endswith((".md", ".rst")) else "python"

            lesson1_title = f"{topic['title']}: Foundations & Repository Context"
            if lesson1_title.lower() in covered_titles:
                lesson1_title = f"{lesson1_title} – Stage {lvl_num}"
            covered_titles.add(lesson1_title.lower())

            lesson1 = {
                "title": lesson1_title,
                "objectives": [
                    f"Understand the core principles of {topic['title']}",
                    f"Inspect how `{target_file}` applies or relates to these concepts in {repo_name}",
                    "Verify runtime behavior and edge-case invariants",
                ],
                "estimated_minutes": min(daily_time, 20),
                "explanation": (
                    f"{prereq_banner}"
                    f"## 1. Concept Overview\n\n"
                    f"**Level {lvl_num} Focus:** {topic['title']} in **{repo_name}**.\n\n"
                    f"**Real-World Analogy:** {topic['analogy']}\n\n"
                    f"## 2. Grounded Code Reference (`{target_file}`)\n\n"
                    f"Inspect how `{target_file}` structures its implementation in **{repo_name}**:\n\n"
                    f"```{lang}\n{snippet}\n```\n\n"
                    f"## 3. Complexity & Design Considerations\n\n"
                    f"> [!IMPORTANT]\n> {topic['complexity']}\n\n"
                    f"## 4. Boundary Conditions\n\n"
                    f"- Verify empty, zero, or null inputs before processing.\n"
                    f"- Maintain clean invariants across state transitions."
                ),
                "code_examples": [
                    {
                        "language": lang,
                        "filename": target_file,
                        "code": snippet,
                        "description": f"Grounded reference in {target_file}",
                    }
                ],
                "source_references": [
                    cls.make_ref(target_file, 1, 35, desc=f"Grounded source for {topic['title']}")
                ],
                "key_takeaways": [
                    topic["complexity"],
                    f"Directly linked to `{target_file}` in {repo_name}",
                    "Verify boundary inputs and preconditions before execution",
                ],
                "practical_activity": f"Open `{target_file}` in **Code Explorer** and trace its primary symbols and control flow.",
                "exercise": topic["exercise"],
                "quiz": {
                    "questions": [
                        {
                            "question": f"Which repository file is studied in '{topic['title']}'?",
                            "options": [
                                target_file,
                                "unrelated_binary_blob.bin",
                                "placeholder_fake_file.xyz",
                                "legacy_unused_script.bat",
                            ],
                            "correct_index": 0,
                            "explanation": f"`{target_file}` exists directly inside {repo_name}.",
                        },
                        {
                            "question": f"What is a core design or complexity characteristic of {topic['title']}?",
                            "options": [
                                topic["complexity"],
                                "Requires infinite memory allocation",
                                "Ignores all input boundary validation",
                                "Disables deterministic execution",
                            ],
                            "correct_index": 0,
                            "explanation": topic["complexity"],
                        },
                    ]
                },
            }

            # Module Assessment
            module_assessment = {
                "title": f"Module Assessment: {mod_title}",
                "description": f"Verify your mastery of {mod_title} before completing this module.",
                "passing_score": 60.0,
                "questions": [
                    {
                        "question": f"In **{repo_name}**, which grounded file anchors '{mod_title}'?",
                        "options": [
                            target_file,
                            "missing_module_placeholder.py",
                            "nonexistent_config.ini",
                            "external_mock_file.txt",
                        ],
                        "correct_index": 0,
                        "explanation": f"`{target_file}` was verified inside {repo_name}'s file tree.",
                    },
                    {
                        "question": f"Which statement accurately describes {topic['title']}?",
                        "options": [
                            topic["complexity"],
                            "Execution time scales exponentially O(n!) on empty inputs",
                            "Boundary conditions do not affect runtime safety",
                            "Hardcoded credentials should be embedded in code",
                        ],
                        "correct_index": 0,
                        "explanation": topic["complexity"],
                    },
                ],
            }

            modules_out.append({
                "title": mod_title,
                "description": f"Level {lvl_num} module covering {topic['title']} in {repo_name}.",
                "estimated_minutes": lesson1["estimated_minutes"] + 10,
                "lessons": [lesson1],
                "assessment": module_assessment,
            })

        # Level Completion Assessment synthesizing across the level's modules
        first_file = modules_out[0]["lessons"][0]["source_references"][0]["file_path"] if modules_out else "main.py"
        level_assessment = {
            "title": f"Level {lvl_num} Completion Assessment",
            "description": f"Pass this level assessment (>= 60%) along with all module exercises and quizzes to unlock Level {lvl_num + 1}.",
            "passing_score": 60.0,
            "questions": [
                {
                    "question": f"What is the primary goal of {bp['level_title']}?",
                    "options": [
                        bp["description"],
                        "Bypass all automated tests and static checks",
                        "Delete repository configuration files",
                        "Ignore algorithmic complexity and architecture boundaries",
                    ],
                    "correct_index": 0,
                    "explanation": bp["description"],
                },
                {
                    "question": f"Which verified repository file was explored in Level {lvl_num}?",
                    "options": [
                        first_file,
                        "fabricated_path/nowhere.py",
                        "kernel/interrupt_table.asm",
                        "vendor/untracked.dll",
                    ],
                    "correct_index": 0,
                    "explanation": f"`{first_file}` is a real file verified in {repo_name}.",
                },
                {
                    "question": "Why should boundary and edge-case checks be implemented in every module?",
                    "options": [
                        "They prevent runtime crashes on empty, zero, or null inputs",
                        "They slow down compilation purposefully",
                        "They remove docstrings from production code",
                        "They replace version control",
                    ],
                    "correct_index": 0,
                    "explanation": "Handling empty, zero, and boundary conditions ensures predictable behavior.",
                },
            ],
        }

        return {
            "level_number": lvl_num,
            "level_title": bp["level_title"],
            "difficulty": bp["difficulty"],
            "description": bp["description"],
            "prerequisites": bp.get("prerequisites", []),
            "learning_objectives": bp.get("objectives", []),
            "assessment": level_assessment,
            "modules": modules_out,
        }

    @classmethod
    def synthesize_initial_journey(
        cls,
        intel: Dict[str, Any],
        level: str,
        goal: str,
        daily_time: int,
        repo_type: str = "software_project",
        initial_levels_count: int = 3,
    ) -> Dict[str, Any]:
        """
        Generates the initial multi-level learning journey (Levels 1..3 by default).
        Level 1 is unlocked; Levels 2+ start locked until completion criteria are met.
        """
        repo_name = intel["repo_name"]
        blueprints = cls.get_blueprints(repo_type, repo_name, goal)

        # Ensure initial_levels_count does not exceed available blueprints
        count = min(max(2, initial_levels_count), len(blueprints))
        covered_titles: Set[str] = set()
        used_files: Set[str] = set()

        levels_out: List[Dict[str, Any]] = []
        flattened_modules: List[Dict[str, Any]] = []

        for bp in blueprints[:count]:
            lvl_data = cls._materialize_level(
                bp=bp,
                intel=intel,
                daily_time=daily_time,
                repo_type=repo_type,
                covered_titles=covered_titles,
                used_files=used_files,
            )
            levels_out.append(lvl_data)
            flattened_modules.extend(lvl_data["modules"])

        total_time = sum(m["estimated_minutes"] for m in flattened_modules)
        return {
            "title": f"Mastering {repo_name}: Progressive {goal.replace('_', ' ').title()} Journey",
            "description": (
                f"A structured, Coursera-style continuous learning journey through {repo_name}. "
                f"Progress from beginner foundations to advanced mastery."
            ),
            "estimated_total_minutes": total_time,
            "levels": levels_out,
            "modules": flattened_modules,
        }

    @classmethod
    def synthesize_next_level(
        cls,
        intel: Dict[str, Any],
        experience_level: str,
        goal: str,
        daily_time: int,
        repo_type: str,
        next_level_number: int,
        existing_titles: Set[str],
        existing_files: Set[str],
    ) -> Optional[Dict[str, Any]]:
        """
        Synthesizes the next progressive level for continuous curriculum expansion.
        Avoids duplicating any existing modules/lessons and prioritizes uncovered repository files.
        """
        repo_name = intel["repo_name"]
        blueprints = cls.get_blueprints(repo_type, repo_name, goal)
        covered_titles = {t.lower().strip() for t in existing_titles if t}
        used_files = set(existing_files)

        # Find blueprint matching next_level_number
        matching_bp = next((bp for bp in blueprints if bp["level_number"] == next_level_number), None)

        if matching_bp:
            return cls._materialize_level(
                bp=matching_bp,
                intel=intel,
                daily_time=daily_time,
                repo_type=repo_type,
                covered_titles=covered_titles,
                used_files=used_files,
                level_number_override=next_level_number,
            )

        # Beyond blueprint tier 6: check if repository has remaining uncovered Python/source files
        all_files = [f for f in (intel.get("files") or []) if f.endswith(".py")]
        uncovered = [f for f in all_files if f not in used_files]
        if not uncovered or next_level_number > 8:
            return None

        target_extra = uncovered[0]
        extra_bp = {
            "level_number": next_level_number,
            "difficulty": "expert",
            "level_title": f"Level {next_level_number} – Applied Deep Dive: {os.path.basename(target_extra)}",
            "description": f"Extended mastery exploration of remaining repository implementation in `{target_extra}`.",
            "prerequisites": [f"Level {next_level_number - 1}"],
            "objectives": [
                f"Analyze specialized implementation in `{target_extra}`",
                "Evaluate optimization & architectural tradeoffs",
                "Apply mastery-level verification",
            ],
            "topics": [
                {
                    "id": f"deep_dive_l{next_level_number}",
                    "title": f"Deep Dive: {target_extra}",
                    "is_external_prereq": False,
                    "patterns": [os.path.basename(target_extra)],
                    "analogy": "Inspecting specialized machinery inside a high-precision workshop.",
                    "complexity": f"Applies advanced implementation conventions directly from `{target_extra}`.",
                    "exercise": cls._tier_exercise(next_level_number, repo_type, target_extra),
                }
            ],
        }
        return cls._materialize_level(
            bp=extra_bp,
            intel=intel,
            daily_time=daily_time,
            repo_type=repo_type,
            covered_titles=covered_titles,
            used_files=used_files,
            level_number_override=next_level_number,
        )

    @classmethod
    def get_next_level_preview(
        cls,
        repo_type: str,
        repo_name: str,
        goal: str,
        current_max_level: int,
        uncovered_files_count: int = 0,
    ) -> Optional[Dict[str, Any]]:
        """Returns preview metadata for the next expandable level if available."""
        blueprints = cls.get_blueprints(repo_type, repo_name, goal)
        next_num = current_max_level + 1
        matching = next((bp for bp in blueprints if bp["level_number"] == next_num), None)
        if matching:
            return {
                "level_number": next_num,
                "level_title": matching["level_title"],
                "difficulty": matching["difficulty"],
                "description": matching["description"],
                "topics": [t["title"] for t in matching["topics"]],
            }
        if uncovered_files_count > 0 and next_num <= 8:
            return {
                "level_number": next_num,
                "level_title": f"Level {next_num} – Applied Deep Dive & Repository Mastery",
                "difficulty": "expert",
                "description": f"Continue exploring {uncovered_files_count} remaining repository files.",
                "topics": ["Extended Codebase Deep Dive"],
            }
        return None
