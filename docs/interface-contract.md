# Контракт программного интерфейса

## Операция

- **Название:** регистрация пользователя.
- **Связанное требование:** FR-1.
- **Связанный сценарий:** US-1.
- **Реализация:** `src/backend/main.py`, функция `register` (маршрут `POST /api/auth/register`).
- **Схема:** `src/backend/schemas.py`, `RegisterRequest`.

## Кто вызывает и как

Frontend (`src/frontend/src/pages/AuthPage.jsx`) вызывает backend по HTTP.

```
POST /api/auth/register
Content-Type: application/json
```

## Входные данные

| Поле | Тип | Обязательное | Допустимые значения |
|---|---|---|---|
| contact | string | да | корректный email или телефон |
| login | string | да | 3–35 символов, уникальный |
| password | string | да | ≥8 символов, латиница, цифра, спецсимвол, без кириллицы |
| confirm_password | string | да | совпадает с password |

Условия вызова: пользователь не авторизован. Rate limit: 5 попыток в 60 секунд с одного IP, затем блок 300 секунд.

## Результат

### Успех

```
200 OK
{
  "token": "<jwt>",
  "user": {
    "id": 7,
    "unique_id": "123456789",
    "login": "pytest_user",
    "email": "user@example.com",
    "role": "user",
    "available_roles": ["user"],
    "active_role": "user"
  }
}
```

### Ошибка

```
400 Bad Request
{"detail": "Кириллица в пароле запрещена"}
```

Другие ошибки:
- `400` — пароли не совпадают, логин/email/телефон заняты, некорректный контакт, слабый пароль.
- `429` — превышен rate limit.
- `400` с `detail="Логин уже занят"` — если пользователь с таким `login` уже существует.

## Примеры

### Успешный вызов

```http
POST /api/auth/register
Content-Type: application/json

{
  "contact": "user@example.com",
  "login": "pytest_user",
  "password": "Password1!",
  "confirm_password": "Password1!"
}
```

Ожидаемый ответ: `200`, тело с `token` и `user`.

### Ошибка

```http
POST /api/auth/register
Content-Type: application/json

{
  "contact": "user@example.com",
  "login": "pytest_user",
  "password": "Пароль1!",
  "confirm_password": "Пароль1!"
}
```

Ожидаемый ответ: `400`, `{"detail": "Кириллица в пароле запрещена"}`.