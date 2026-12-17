# Habits Tracker — контракт API

Frontend отправляет JSON-запросы на `http://127.0.0.1:8000` с `credentials: "include"`.
Все защищённые маршруты должны брать пользователя из JWT-cookie. Не принимай `user_id` от клиента.
Ошибки возвращай в формате `{"detail":"понятное сообщение"}`.

## Авторизация

- `POST /registration` — регистрация, тело: `{"username":"semen","password":"secret"}`.
- `POST /login` — вход с тем же телом; backend устанавливает JWT-cookie.
- `GET /me` — профиль: `{"id":1,"username":"semen"}`.

## Привычки

- `GET /habits` — привычки пользователя; каждая содержит `id`, `name`, `description`, `category`, `icon`, `completed_today`.
- `POST /habits` — создать привычку: `{"name":"Читать","description":"20 страниц","category":"Обучение","icon":"📚"}`.
- `PATCH /habits/{habit_id}` — изменить привычку, тело такое же, как у POST.
- `POST /habits/{habit_id}/toggle` — переключить выполнение за сегодня.
- `DELETE /habits/{habit_id}` — удалить привычку пользователя.

## Задачи

### POST /tasks

Создаёт задачу текущего пользователя.

```json
{"name":"Backend"}
```

Ответ должен содержать созданную задачу, например:

```json
{"id":1,"name":"Backend","is_archived":false,"created_at":"2026-12-17T14:00:00"}
```

### GET /tasks

Возвращает задачи пользователя. Желательно возвращать и архивные задачи, чтобы история не теряла названия.

```json
{
  "items": [
    {"id":1,"name":"Backend","is_archived":false,"created_at":"2026-12-17T14:00:00"}
  ]
}
```

### PATCH /tasks/{task_id}

Переименовывает задачу:

```json
{"name":"Backend development"}
```

### DELETE /tasks/{task_id}

Не удаляет задачу физически, а архивирует её. История времени должна остаться. Архивные задачи не должны появляться в селекторах Pomodoro и ручного добавления.

## Учёт времени

### POST /time-entries

Создаёт одну запись времени. Для завершённого Pomodoro frontend отправляет `source: "pomodoro"`, для ручного добавления — `source: "manual"`.

```json
{"task_id":1,"minutes":50,"source":"pomodoro"}
```

Проверяй, что задача принадлежит текущему пользователю, минуты — целое число от 1 до 1440, а источник — только `pomodoro` или `manual`.

### GET /time-entries

Возвращает отдельные записи, новые сначала:

```json
{
  "items": [
    {
      "id":44,
      "task_id":1,
      "task_name":"Backend",
      "minutes":50,
      "source":"pomodoro",
      "created_at":"2026-12-17T14:00:00"
    }
  ]
}
```

### GET /time-entries/summary

Сводка по задачам:

```json
{
  "items": [
    {"task_id":1,"task_name":"Backend","total_minutes":80}
  ]
}
```

Frontend также умеет считать суммы по отдельным записям, если сводка ещё не реализована.

### DELETE /time-entries/{entry_id}

Удаляет одну запись времени текущего пользователя. Обязательно проверяй принадлежность записи пользователю.

## Важные правила

- Все задачи и записи времени изолированы по пользователю из JWT-cookie.
- При архивировании задачи записи времени не удаляются.
- Время не сбрасывается по дням: каждая сессия хранится отдельной строкой.
- Не записывай время отдыха.
- Для `GET /time-entries/summary` регистрируй маршрут до `/time-entries/{entry_id}`, чтобы слово `summary` не попало в параметр ID.
- Существующие таблицы `users`, `habits` и `habit_done` должны продолжать работать.
