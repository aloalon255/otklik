# Тестирование

## Запуск

В контейнере:

```bash
docker compose run --build --rm -T tests
```

Локально:

```bash
PYTHONPATH=.:src/backend pytest tests/ -v
```

## Состав автотестов

- `tests/test_smoke.py`
  - `test_backend_importable` — приложение импортируется.
  - `test_models_defined` — в `models.py` не менее трёх моделей.
  - `test_security_has_password_helpers` — в `security.py` есть функции для работы с паролями.
- `tests/test_api.py`
  - `test_register_validation_and_success` — регистрация: слабый пароль → 400, некорректный контакт → 400, успешная регистрация → 200/400.
  - `test_login_and_me` — вход и `/api/auth/me`.
  - `test_feedback_flow_and_forbidden_admin` — создание отзыва и запрет `/api/admin/users` для обычного пользователя.

## Таблица проверки обязательных требований

| Требование и сценарий | Исходные данные и действие | Ожидаемый результат | Фактический результат |
|---|---|---|---|
| FR-1 / US-1 | `contact=user@example.com`, `login=pytest_user`, `password=Password1!` | 200, `token` и `user` | проверяется `tests/test_api.py::test_register_validation_and_success` |
| FR-2 / US-2 | `identifier=pytest_user`, `password=Password1!` | 200, `token` | проверяется `tests/test_api.py::test_login_and_me` |
| FR-3 / US-3 | авторизованный пользователь, `title`, `rating=5`, `text` | 200, `id` и `status` | проверяется `tests/test_api.py::test_feedback_flow_and_forbidden_admin` |
| FR-4 / US-4 | `GET /api/feedbacks?scope=my` | только отзывы пользователя | ручная проверка на главной |
| FR-5 / US-5 | модератор, `PATCH /api/feedbacks/{id}/status` | статус изменён, уведомление создано | ручная проверка |
| FR-6 / US-6 | пользователь, `POST /api/support/tickets` | 200, `ticket_id` | ручная проверка |
| FR-7 / US-7 | модератор, `POST /api/support/tickets/{id}/close` | 200, статус `resolved` | ручная проверка |
| FR-8 / US-8 | пользователь, `POST /api/shop/purchase` | 200, роль `feedback` | ручная проверка |
| NFR-2 | проверить `security.py` | пароль в виде bcrypt-хеша | проверяется `tests/test_smoke.py::test_security_has_password_helpers` |

## Протокол проверки свойства (ЛР5, вариант 1Б)

- Коммит: `e73d218`.
- Действие: модератор меняет статус отзыва на `approved`.
- Ожидание: у пользователя создаётся уведомление со статусом «Одобрен».
- Наблюдение: уведомление отображается в колокольчике.
- Вывод: FR-5 выполняется.

## Ручные проверки

Для строк таблицы с пометкой «ручная проверка»:

1. Запустить приложение (`docker compose up --build` или локально).
2. Войти под нужной ролью (`admin` / `Admin123!` для администратора, обычный пользователь — через регистрацию).
3. Выполнить действие из колонки «Исходные данные и действие».
4. Сравнить наблюдаемый результат с колонкой «Ожидаемый результат».
5. Записать результат в колонку «Фактический результат».