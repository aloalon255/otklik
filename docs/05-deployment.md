# Развёртывание

## Требования

- Docker с плагином Compose.

## Запуск приложения

```bash
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend: http://localhost:8000

## Автотесты

```bash
docker compose run --build --rm -T tests
```

Контейнер завершается с кодом 0 при успехе и ненулевым при ошибке.

## Демонстрационные данные

При первом запуске `Base.metadata.create_all` создаёт таблицы. Админ `admin` / `Admin123!` создаётся командой:

```bash
docker compose exec app python seed.py
```

## Остановка

```bash
docker compose down
```

## Проверка выпуска

1. `git clone <repo> && cd otklick`
2. `git switch --detach <SHA>`
3. `docker compose run --build --rm -T tests`
4. `docker compose up --build`
5. Пройти сценарий из таблицы в `docs/04-testing.md`
