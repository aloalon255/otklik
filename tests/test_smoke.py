import importlib

import pytest


def test_backend_importable():
    from tests.conftest import _import_app
    application = _import_app()
    assert application is not None


def test_models_defined():
    models = None
    for name in ("src.backend.models", "models"):
        try:
            models = importlib.import_module(name)
            break
        except ImportError:
            continue

    assert models is not None, "Не удалось импортировать models.py"

    table_names = [
        n for n in dir(models)
        if not n.startswith("_")
        and isinstance(getattr(models, n), type)
        and hasattr(getattr(models, n), "__tablename__")
    ]
    assert len(table_names) >= 3, f"Ожидается >= 3 моделей, найдено: {table_names}"


def test_security_has_password_helpers():
    security = None
    for name in ("src.backend.security", "security"):
        try:
            security = importlib.import_module(name)
            break
        except ImportError:
            continue

    if security is None:
        pytest.skip("security.py не найден")

    helpers = [
        n for n in dir(security)
        if "pass" in n.lower() or "hash" in n.lower()
    ]
    assert helpers, "В security.py нет функций для работы с паролями"