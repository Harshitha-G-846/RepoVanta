export interface ExamplePythonProgram {
  id: string;
  title: string;
  fileName: string;
  category: string;
  description: string;
  code: string;
}

export const EXAMPLE_PYTHON_PROGRAMS: ExamplePythonProgram[] = [
  {
    id: 'hello_world',
    title: 'Hello World',
    fileName: 'hello_world.py',
    category: 'Basics',
    description: 'Simple greeting with formatted strings and interactive input.',
    code: `# Hello World in Python
name = input("Enter your name: ") or "Developer"
print(f"Hello, {name}! Welcome to RepoVanta Python Workspace.")
`,
  },
  {
    id: 'calculator',
    title: 'Calculator',
    fileName: 'calculator.py',
    category: 'Control Flow',
    description: 'Command-line arithmetic calculator using functions and dispatch.',
    code: `def add(a: float, b: float) -> float:
    return a + b


def subtract(a: float, b: float) -> float:
    return a - b


def multiply(a: float, b: float) -> float:
    return a * b


def divide(a: float, b: float) -> float:
    if b == 0:
        raise ValueError("Cannot divide by zero")
    return a / b


OPERATIONS = {
    "+": add,
    "-": subtract,
    "*": multiply,
    "/": divide,
}


def main():
    print("Simple Calculator")
    a = float(input("First number (e.g. 12): ") or 12)
    op = (input("Operator (+, -, *, /): ") or "+").strip()
    b = float(input("Second number (e.g. 8): ") or 8)

    if op not in OPERATIONS:
        print(f"Unsupported operator: {op}")
        return

    result = OPERATIONS[op](a, b)
    print(f"Result: {a} {op} {b} = {result}")


if __name__ == "__main__":
    main()
`,
  },
  {
    id: 'guessing_game',
    title: 'Number Guessing Game',
    fileName: 'guessing_game.py',
    category: 'Interactive',
    description: 'Interactive loop using random numbers and stdin prompts.',
    code: `import random


def play_game():
    secret = random.randint(1, 20)
    print("I picked a number between 1 and 20. Try to guess it!")

    attempts = 0
    while attempts < 5:
        raw = input(f"Attempt {attempts + 1}/5 - Enter your guess: ").strip()
        if not raw.isdigit():
            print("Please enter a valid whole number.")
            continue

        guess = int(raw)
        attempts += 1

        if guess == secret:
            print(f"Correct! You guessed {secret} in {attempts} attempts.")
            return
        elif guess < secret:
            print("Too low!")
        else:
            print("Too high!")

    print(f"Out of attempts! The secret number was {secret}.")


if __name__ == "__main__":
    play_game()
`,
  },
  {
    id: 'fibonacci',
    title: 'Fibonacci Series',
    fileName: 'fibonacci.py',
    category: 'Algorithms',
    description: 'Iterative generator vs memoized recursion timing comparison.',
    code: `from functools import lru_cache


def fibonacci_sequence(count: int) -> list[int]:
    if count <= 0:
        return []
    seq = [0, 1]
    while len(seq) < count:
        seq.append(seq[-1] + seq[-2])
    return seq[:count]


@lru_cache(maxsize=None)
def fibonacci_nth(n: int) -> int:
    if n < 2:
        return n
    return fibonacci_nth(n - 1) + fibonacci_nth(n - 2)


if __name__ == "__main__":
    terms = 12
    print(f"First {terms} Fibonacci numbers:", fibonacci_sequence(terms))
    print("20th Fibonacci number:", fibonacci_nth(20))
`,
  },
  {
    id: 'sorting_algorithms',
    title: 'Sorting Algorithms',
    fileName: 'sorting_algorithms.py',
    category: 'Data Structures & Algorithms',
    description: 'Clean implementations of Merge Sort and Quick Sort.',
    code: `def merge_sort(items: list[int]) -> list[int]:
    if len(items) <= 1:
        return items[:]

    mid = len(items) // 2
    left = merge_sort(items[:mid])
    right = merge_sort(items[mid:])

    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    merged.extend(left[i:])
    merged.extend(right[j:])
    return merged


def quick_sort(items: list[int]) -> list[int]:
    if len(items) <= 1:
        return items[:]
    pivot = items[len(items) // 2]
    less = [x for x in items if x < pivot]
    equal = [x for x in items if x == pivot]
    greater = [x for x in items if x > pivot]
    return quick_sort(less) + equal + quick_sort(greater)


if __name__ == "__main__":
    sample = [38, 27, 43, 3, 9, 82, 10]
    print("Original:  ", sample)
    print("Merge Sort:", merge_sort(sample))
    print("Quick Sort:", quick_sort(sample))
`,
  },
  {
    id: 'file_handling',
    title: 'File Handling',
    fileName: 'file_handling.py',
    category: 'Standard Library',
    description: 'Write and read structured notes inside the sandboxed workspace.',
    code: `from pathlib import Path


def main():
    notes_file = Path("workspace_notes.txt")

    lines = [
        "1. Functions keep code modular.",
        "2. Always handle edge cases cleanly.",
        "3. Sandbox restricts file access strictly inside this workspace.",
    ]
    notes_file.write_text("\\n".join(lines) + "\\n", encoding="utf-8")
    print(f"Wrote {len(lines)} lines to {notes_file.name}")

    content = notes_file.read_text(encoding="utf-8")
    print("\\n--- Reading Back File ---")
    print(content.strip())


if __name__ == "__main__":
    main()
`,
  },
  {
    id: 'oop_example',
    title: 'Object-Oriented Programming',
    fileName: 'bank_account_oop.py',
    category: 'OOP',
    description: 'Classes, properties, methods, and clean state validation.',
    code: `class BankAccount:
    def __init__(self, owner: str, initial_balance: float = 0.0):
        self.owner = owner
        self._balance = float(initial_balance)
        self.history: list[str] = []

    @property
    def balance(self) -> float:
        return self._balance

    def deposit(self, amount: float) -> float:
        if amount <= 0:
            raise ValueError("Deposit amount must be positive")
        self._balance += amount
        self.history.append(f"+{amount:.2f}")
        return self._balance

    def withdraw(self, amount: float) -> float:
        if amount <= 0:
            raise ValueError("Withdrawal amount must be positive")
        if amount > self._balance:
            raise ValueError("Insufficient funds")
        self._balance -= amount
        self.history.append(f"-{amount:.2f}")
        return self._balance

    def __repr__(self) -> str:
        return f"BankAccount(owner={self.owner!r}, balance={self._balance:.2f})"


if __name__ == "__main__":
    acct = BankAccount("Ada Lovelace", 500.0)
    acct.deposit(250.0)
    acct.withdraw(120.5)
    print(acct)
    print("Transactions:", acct.history)
`,
  },
];
