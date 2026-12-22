import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src" / "backend"))


def _import_app():
    errors = []
    for modname in ("src.backend.main", "main"):
        try:
            module = __import__(modname, fromlist=["app"])
            if hasattr(module, "app"):
                return module.app
        except Exception as exc:
            errors.append(f"{modname}: {exc}")
    raise ImportError("Не удалось импортировать app:\n" + "\n".join(errors))


@pytest.fixture(scope="session")
def app():
    return _import_app()


@pytest.fixture(scope="session")
def client(app):
    from fastapi.testclient import TestClient
    return TestClient(app)