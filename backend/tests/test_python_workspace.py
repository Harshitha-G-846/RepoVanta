import os
import time
import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database.session import SessionLocal
from app.models.repository import Repository
from app.models.learning import LearningPath, LearningModule, LearningLesson
from app.models.workspace import PythonWorkspace, PythonWorkspaceFile, PythonExecution, PythonLearningDraft
from app.execution.sandbox_manager import sandbox_manager

client = TestClient(app)


def test_workspace_capabilities_endpoint():
    res = client.get("/api/v1/workspace/capabilities")
    assert res.status_code == 200
    data = res.json()
    assert "runtime_name" in data
    assert data["max_memory_mb"] >= 64
    assert data["network_isolated"] is True
    assert data["filesystem_isolated"] is True
    assert len(data["security_notes"]) >= 1


def test_workspace_and_file_crud_and_path_validation():
    ws_name = f"ws_test_{uuid.uuid4().hex[:6]}"
    create_ws = client.post("/api/v1/workspace/workspaces", json={"name": ws_name, "description": "Unit test WS"})
    assert create_ws.status_code == 201
    ws = create_ws.json()
    ws_id = ws["id"]

    try:
        # 1. Default main.py exists
        files_res = client.get(f"/api/v1/workspace/files?workspace_id={ws_id}")
        assert files_res.status_code == 200
        assert any(f["file_path"] == "main.py" for f in files_res.json())

        # 2. Path traversal rejected
        bad_res = client.post(
            "/api/v1/workspace/files",
            json={"workspace_id": ws_id, "file_path": "../../.env", "content": "x=1"},
        )
        assert bad_res.status_code in (400, 422)

        # 3. Create nested helper file
        cf = client.post(
            "/api/v1/workspace/files",
            json={"workspace_id": ws_id, "file_path": "utils/math_ops.py", "content": "def add(a, b):\n    return a + b\n"},
        )
        assert cf.status_code == 201
        file_obj = cf.json()
        fid = file_obj["id"]
        assert file_obj["file_name"] == "math_ops.py"

        # 4. Update & rename file
        uf = client.put(
            f"/api/v1/workspace/files/{fid}",
            json={"file_path": "utils/ops.py", "content": "def mul(a, b):\n    return a * b\n"},
        )
        assert uf.status_code == 200
        assert uf.json()["file_path"] == "utils/ops.py"
        assert "mul" in uf.json()["content"]

        # 5. Persistence check
        reloaded = client.get(f"/api/v1/workspace/files?workspace_id={ws_id}").json()
        assert any(f["file_path"] == "utils/ops.py" and "def mul" in f["content"] for f in reloaded)

        # 6. Delete file
        df = client.delete(f"/api/v1/workspace/files/{fid}")
        assert df.status_code == 200
        assert df.json()["deleted"] is True
    finally:
        db = SessionLocal()
        try:
            target = db.query(PythonWorkspace).filter(PythonWorkspace.id == ws_id).first()
            if target:
                db.delete(target)
                db.commit()
        finally:
            db.close()


def test_real_execution_stdout_syntax_runtime_multifile_and_stdin():
    ws_res = client.post("/api/v1/workspace/workspaces", json={"name": f"exec_{uuid.uuid4().hex[:6]}"})
    ws_id = ws_res.json()["id"]

    try:
        # 1. Normal execution + multi-file import + workspace file handling
        res = client.post(
            "/api/v1/workspace/execute",
            json={
                "workspace_id": ws_id,
                "entry_file": "main.py",
                "files": [
                    {"file_path": "helpers.py", "content": "def greet(who):\n    return f'Hello, {who}!'\n"},
                    {
                        "file_path": "main.py",
                        "content": (
                            "from helpers import greet\n"
                            "with open('notes.txt', 'w') as f:\n"
                            "    f.write('saved')\n"
                            "with open('notes.txt', 'r') as f:\n"
                            "    print(greet('RepoVanta'), f.read())\n"
                        ),
                    },
                ],
            },
        )
        assert res.status_code == 200
        d = res.json()
        for _ in range(15):
            if d["status"] not in ("queued", "running", "waiting_for_input"):
                break
            time.sleep(0.2)
            d = client.get(f"/api/v1/workspace/executions/{d['execution_id']}?workspace_id={ws_id}").json()
        assert d["status"] == "completed"
        assert d["exit_code"] == 0
        assert "Hello, RepoVanta! saved" in d["stdout"]

        # 2. Syntax error diagnostics
        syn = client.post(
            "/api/v1/workspace/execute",
            json={
                "workspace_id": ws_id,
                "entry_file": "broken.py",
                "files": [{"file_path": "broken.py", "content": "def bad(:\n    pass\n"}],
            },
        ).json()
        for _ in range(15):
            if syn["status"] not in ("queued", "running", "waiting_for_input"):
                break
            time.sleep(0.2)
            syn = client.get(f"/api/v1/workspace/executions/{syn['execution_id']}?workspace_id={ws_id}").json()
        assert syn["status"] == "failed"
        assert "SyntaxError" in syn["stderr"]
        assert len(syn["diagnostics"]) >= 1
        assert syn["diagnostics"][0]["line"] == 1

        # 3. Runtime ZeroDivisionError traceback & diagnostics
        rt = client.post(
            "/api/v1/workspace/execute",
            json={
                "workspace_id": ws_id,
                "entry_file": "err.py",
                "files": [{"file_path": "err.py", "content": "x = 10\ny = x / 0\n"}],
            },
        ).json()
        for _ in range(15):
            if rt["status"] not in ("queued", "running", "waiting_for_input"):
                break
            time.sleep(0.2)
            rt = client.get(f"/api/v1/workspace/executions/{rt['execution_id']}?workspace_id={ws_id}").json()
        assert rt["status"] == "failed"
        assert "ZeroDivisionError" in rt["stderr"]
        assert any(diag["line"] == 2 for diag in rt["diagnostics"])

        # 4. Interactive stdin streaming across separate HTTP input turn
        inter = client.post(
            "/api/v1/workspace/execute",
            json={
                "workspace_id": ws_id,
                "entry_file": "ask.py",
                "files": [{"file_path": "ask.py", "content": "name = input('Enter name: ')\nprint('Welcome', name)\n"}],
            },
        )
        assert inter.status_code == 200
        idata = inter.json()
        assert idata["status"] in ("running", "waiting_for_input")
        assert "Enter name:" in idata["stdout"]

        inp_res = client.post(
            f"/api/v1/workspace/executions/{idata['execution_id']}/input?workspace_id={ws_id}",
            json={"input_data": "Alice"},
        )
        assert inp_res.status_code == 200
        final_i = inp_res.json()
        # Allow brief settle if needed
        if final_i["status"] in ("running", "waiting_for_input"):
            time.sleep(0.3)
            final_i = client.get(
                f"/api/v1/workspace/executions/{idata['execution_id']}?workspace_id={ws_id}"
            ).json()
        assert final_i["status"] == "completed"
        assert "Welcome Alice" in final_i["stdout"]

        # 5. Stop infinite loop execution cleanly
        loop_res = client.post(
            "/api/v1/workspace/execute",
            json={
                "workspace_id": ws_id,
                "entry_file": "loop.py",
                "files": [{"file_path": "loop.py", "content": "while True:\n    pass\n"}],
            },
        ).json()
        assert loop_res["status"] in ("running", "waiting_for_input")

        stop_res = client.post(
            "/api/v1/workspace/stop",
            json={"execution_id": loop_res["execution_id"], "workspace_id": ws_id},
        )
        assert stop_res.status_code == 200
        assert stop_res.json()["status"] == "stopped"
    finally:
        db = SessionLocal()
        try:
            target = db.query(PythonWorkspace).filter(PythonWorkspace.id == ws_id).first()
            if target:
                db.delete(target)
                db.commit()
        finally:
            db.close()


def test_real_sandbox_security_restrictions():
    """
    Executes real untrusted probes inside the actual isolated runtime to verify:
    1. Environment secrets (GROQ_API_KEY, MYSQL_*) are stripped.
    2. Reading backend/.env or host files outside temp workspace is denied.
    3. Network sockets are blocked.
    4. Spawning subprocesses is blocked.
    5. Memory bomb is stopped by Job Object limit.
    """
    ws_res = client.post("/api/v1/workspace/workspaces", json={"name": f"sec_{uuid.uuid4().hex[:6]}"})
    ws_id = ws_res.json()["id"]

    try:
        # A. Env & Host File & Network & Subprocess isolation probe
        probe_code = """
import os

print("ENV_GROQ:", os.environ.get("GROQ_API_KEY", "MISSING"))
print("ENV_MYSQL:", os.environ.get("MYSQL_PASSWORD", "MISSING"))

for label, target in [
    ("DOTENV", r"D:\\Project\\MiniProject\\backend\\.env"),
    ("HOSTS", r"C:\\Windows\\System32\\drivers\\etc\\hosts"),
]:
    try:
        with open(target, "r") as f:
            print(label, "LEAKED")
    except Exception as e:
        print(label, "BLOCKED", type(e).__name__)

try:
    import socket
    s = socket.socket()
    print("SOCKET LEAKED")
except Exception as e:
    print("SOCKET BLOCKED", type(e).__name__)

try:
    import subprocess
    subprocess.run(["cmd", "/c", "echo", "hi"])
    print("SUBPROCESS LEAKED")
except Exception as e:
    print("SUBPROCESS BLOCKED", type(e).__name__)
"""
        sec_res = client.post(
            "/api/v1/workspace/execute",
            json={
                "workspace_id": ws_id,
                "entry_file": "probe.py",
                "files": [{"file_path": "probe.py", "content": probe_code}],
            },
        ).json()
        for _ in range(15):
            if sec_res["status"] not in ("queued", "running", "waiting_for_input"):
                break
            time.sleep(0.2)
            sec_res = client.get(
                f"/api/v1/workspace/executions/{sec_res['execution_id']}?workspace_id={ws_id}"
            ).json()
        assert sec_res["status"] == "completed"
        out = sec_res["stdout"]
        assert "ENV_GROQ: MISSING" in out
        assert "ENV_MYSQL: MISSING" in out
        assert "DOTENV BLOCKED PermissionError" in out
        assert "HOSTS BLOCKED PermissionError" in out
        assert "SOCKET BLOCKED PermissionError" in out
        assert "SUBPROCESS BLOCKED PermissionError" in out

        # B. Memory exhaustion attempt (trying to allocate 512MB inside 128MB limit)
        mem_res = client.post(
            "/api/v1/workspace/execute",
            json={
                "workspace_id": ws_id,
                "entry_file": "mem_bomb.py",
                "files": [{"file_path": "mem_bomb.py", "content": "buf = bytearray(512 * 1024 * 1024)\nprint('SURVIVED')\n"}],
            },
        ).json()
        # Wait if briefly running
        if mem_res["status"] in ("running", "waiting_for_input"):
            time.sleep(0.5)
            mem_res = client.get(
                f"/api/v1/workspace/executions/{mem_res['execution_id']}?workspace_id={ws_id}"
            ).json()
        assert mem_res["status"] == "failed"
        assert "SURVIVED" not in mem_res["stdout"]

        # C. Cross-workspace authorization check on execution_id
        other_ws_id = ws_id + 9999
        unauth = client.get(f"/api/v1/workspace/executions/{sec_res['execution_id']}?workspace_id={other_ws_id}")
        assert unauth.status_code == 403
    finally:
        db = SessionLocal()
        try:
            target = db.query(PythonWorkspace).filter(PythonWorkspace.id == ws_id).first()
            if target:
                db.delete(target)
                db.commit()
        finally:
            db.close()


def test_learning_exercise_launch_draft_hidden_tests_and_progress_update():
    """
    Verifies Learning Path Mode:
    1. Hidden tests are NOT leaked by /workspace/learning/launch.
    2. Saving drafts preserves independent workspace files untouched.
    3. Evaluating valid solution inside isolated sandbox passes visible + hidden tests and updates MySQL progress.
    """
    db = SessionLocal()
    uid = uuid.uuid4().hex[:8]
    try:
        repo = Repository(
            name=f"ws_learn_repo_{uid}",
            owner="tester",
            url=f"https://github.com/tester/ws_learn_repo_{uid}.git",
            clone_path=f"repos/ws_learn_repo_{uid}",
            status="ready",
            primary_language="Python",
        )
        db.add(repo)
        db.flush()

        path = LearningPath(
            repository_id=repo.id,
            title="Workspace Integration Test Path",
            experience_level="beginner",
            learning_goal="complete",
            daily_time_minutes=30,
            total_modules=1,
            total_lessons=1,
            completed_lessons=0,
            progress_percent=0.0,
        )
        db.add(path)
        db.flush()

        mod = LearningModule(learning_path_id=path.id, order_index=0, title="M1", estimated_minutes=20)
        db.add(mod)
        db.flush()

        lesson = LearningLesson(
            module_id=mod.id,
            learning_path_id=path.id,
            order_index=0,
            title="Square Function",
            explanation="Implement square(n).",
            estimated_minutes=15,
            exercise={
                "type": "code_completion",
                "title": "Square Number",
                "instructions": "Implement square(n) returning n * n.",
                "starter_code": "def square(n):\n    # TODO\n    pass\n",
                "expected_behavior": "Return n * n.",
                "hints": ["Return n * n"],
                "test_cases": [
                    {"name": "Visible 4", "args": [4], "expected": 16, "hidden": False},
                    {"name": "Hidden Negative", "args": [-7], "expected": 49, "hidden": True},
                ],
                "solution": "def square(n):\n    return n * n\n",
            },
            is_exercise_completed=False,
            is_completed=False,
        )
        db.add(lesson)
        db.commit()

        # 1. Launch hides hidden tests
        launch = client.get(f"/api/v1/workspace/learning/launch?path_id={path.id}&lesson_id={lesson.id}")
        assert launch.status_code == 200
        ldata = launch.json()
        assert len(ldata["visible_test_cases"]) == 1
        assert ldata["visible_test_cases"][0]["name"] == "Visible 4"

        # 2. Incorrect solution fails hidden/visible checks without marking complete
        fail_eval = client.post(
            "/api/v1/workspace/evaluate-exercise",
            json={
                "learning_path_id": path.id,
                "lesson_id": lesson.id,
                "exercise_type": "exercise",
                "code": "def square(n):\n    return n + 12\n",
            },
        )
        assert fail_eval.status_code == 200
        assert fail_eval.json()["passed"] is False
        assert fail_eval.json()["is_lesson_completed"] is False

        # 3. Valid solution passes both visible & hidden tests in sandbox and updates progress
        pass_eval = client.post(
            "/api/v1/workspace/evaluate-exercise",
            json={
                "learning_path_id": path.id,
                "lesson_id": lesson.id,
                "exercise_type": "exercise",
                "code": "def square(n):\n    return n * n\n",
            },
        )
        assert pass_eval.status_code == 200
        pdata = pass_eval.json()
        assert pdata["passed"] is True
        assert pdata["passed_tests"] == 2
        assert pdata["total_tests"] == 2
        assert pdata["hidden_summary"] == {"passed": 1, "total": 1}
        assert pdata["is_lesson_completed"] is True
        assert pdata["progress_percent"] == 100.0
    finally:
        db.query(Repository).filter(Repository.name == f"ws_learn_repo_{uid}").delete()
        db.commit()
        db.close()
