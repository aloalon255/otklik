# Архитектура

## Компоненты

```mermaid
flowchart LR
    U[Пользователь] --> FE[Frontend React]
    M[Модератор] --> FE
    A[Администратор] --> FE
    FE -->|HTTP http://127.0.0.1:8000| BE[Backend FastAPI]
    BE --> DB[(SQLite otklik.db)]
    BE --> FS[(uploads/)]
```

- **Frontend** (`src/frontend/`) — React + Vite, `src/api.js` ходит на `API_BASE`.
- **Backend** (`src/backend/main.py`) — FastAPI, маршруты `/api/...`.
- **Models** (`src/backend/models.py`) — 14 сущностей, ключевые: `User`, `Feedback`, `SupportTicket`, `SupportMessage`, `Announcement`.
- **Security** (`src/backend/security.py`) — bcrypt, JWT, rate limit.
- **DB** — SQLite, `otklik.db` в рабочем каталоге backend.
- **FS** — `uploads/{avatars,feedback,support,profiles}`.

## Связь с CR

Разбор CR-1 ссылается на эту схему: затронуты `main.py`, `models.py`, `Layout.jsx`.