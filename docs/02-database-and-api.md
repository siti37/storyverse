# 2. Проект базы данных и REST API — StoryVerse

## 2.1. Схема базы данных (ER-диаграмма)

```mermaid
erDiagram
    USERS ||--o{ BOOKS : authors
    USERS ||--o{ READING_PROGRESS : tracks
    USERS ||--o{ STORY_BRANCHES : creates
    USERS ||--o{ ORDERS : places
    USERS ||--o{ AD_SUPPORT_LOGS : watches
    USERS ||--o{ SUBSCRIPTIONS : follows
    BOOKS ||--o{ BOOK_GENRES : has
    GENRES ||--o{ BOOK_GENRES : categorizes
    BOOKS ||--o{ CHAPTERS : contains
    BOOKS ||--o{ WORLD_BIBLE_ENTRIES : defines
    BOOKS ||--o{ CHARACTERS : features
    BOOKS ||--o{ STORY_BRANCHES : forks
    BOOKS ||--o{ REVIEWS : receives
    CHAPTERS ||--o{ COMMENTS : discusses
    CHAPTERS ||--o{ AI_JOBS : renders
    BOOKS ||--o{ COMMUNITY_POLLS : hosts
    COMMUNITY_POLLS ||--o{ POLL_VOTES : collects
```

## 2.2. Ключевые таблицы (SQLite / PostgreSQL совместимый DDL)

1. **`users`**: `id`, `username`, `email`, `password_hash`, `role` (`reader` | `author` | `admin`), `display_name`, `bio`, `avatar_color`, `voluntary_ad_daily_limit` (default 3), `age_filter` (`18+`), `preferred_theme` (`dark` | `light`), `created_at`.
2. **`genres`**: `id`, `slug`, `name`, `category` (основной/поджанр/тег), `description`, `is_active` — расширяемая таблица без деплоя кода.
3. **`books`**: `id`, `author_id`, `series_name`, `universe_name`, `title`, `synopsis`, `cover_gradient`, `cover_accent`, `language`, `age_rating` (`0+`, `12+`, `16+`, `18+`), `mood`, `status` (`draft`, `ongoing`, `completed`), `price_ebook`, `price_print`, `print_available`, `print_edition_info`, `license_json` (права на фанатские ветки, редизайн, анимацию, % роялти), `ai_assisted`, `reads_count`, `rating_avg`, `rating_count`, `created_at`, `updated_at`.
4. **`book_genres`**: составной ключ `(book_id, genre_id)` — поддержка многих жанров у одной книги.
5. **`chapters`**: `id`, `book_id`, `volume_number`, `part_title`, `chapter_number`, `title`, `content`, `summary`, `status` (`draft`, `scheduled`, `published`), `scheduled_at`, `published_at`, `word_count`, `audio_duration_sec`, `animation_status`, `storyboard_json`, `ai_generated`.
6. **`world_bible_entries`**: `id`, `book_id`, `category` (`world`, `magic`, `tech`, `faction`, `location`, `law`, `event`), `title`, `content`, `canonical_locked`, `updated_at`.
7. **`characters`**: `id`, `book_id`, `name`, `role`, `bio`, `appearance`, `personality`, `goals`, `abilities`, `weaknesses`, `relationships`, `visual_seed`, `locked_canon`.
8. **`story_nodes`**: `id`, `book_id`, `parent_node_id`, `branch_label`, `title`, `content`, `is_ending`, `created_at` — дерево сюжетных развилок для ИИ-генератора.
9. **`reading_progress`**: `id`, `user_id`, `book_id`, `last_chapter_id`, `last_mode` (`read` | `listen` | `watch`), `chapter_progress_json` (детально по каждой главе: `read_pct`, `dwell_sec`, `listen_pct`, `watch_pct`, `verified_completed`), `completed_chapters_count`, `is_book_completed`, `completed_via` (`read` | `listen` | `watch`), `updated_at`.
10. **`story_branches`**: `id`, `book_id`, `parent_chapter_id`, `author_id`, `branch_type` (`fan_branch`, `alt_ending`, `character_redesign`, `fan_animation`), `title`, `premise`, `content`, `character_changes_json`, `approval_status` (`community`, `approved_canon`, `rejected`), `verified_completion_proof`, `votes_count`, `created_at`.
11. **`bookmarks`**, **`favorites`**, **`subscriptions`**: персональная библиотека и подписки на авторов/серии.
12. **`reviews`**, **`comments`**, **`community_polls`**, **`poll_votes`**: социальный слой.
13. **`orders`**: `id`, `user_id`, `book_id`, `author_id`, `order_type` (`ebook`, `print`, `collector`, `donation`, `gift`), `amount_rub`, `platform_fee_rub`, `print_cost_rub`, `author_payout_rub`, `status`, `shipping_address`, `receipt_code`, `created_at`.
14. **`ad_support_logs`**: `id`, `user_id`, `author_id`, `book_id`, `ad_campaign_title`, `estimated_author_credit_rub`, `watched_date`, `created_at`.
15. **`ai_jobs`**: `id`, `user_id`, `book_id`, `chapter_id`, `job_type` (`storyboard`, `animation_render`, `audio_tts`), `style`, `status` (`queued`, `processing`, `completed`, `failed`), `progress_pct`, `estimated_cost_credits`, `result_json`, `created_at`.
16. **`moderation_reports`**: `id`, `reporter_id`, `target_type`, `target_id`, `reason` (`plagiarism`, `copyright_dmca`, `age_violation`, `unmarked_ai`, `abuse`), `details`, `status`, `created_at`.

---

## 2.3. Контракт REST API (v1)

### Аутентификация и профиль
- `POST /api/auth/register` — регистрация нового пользователя (reader/author)
- `POST /api/auth/login` — вход (выдача подписанного токена)
- `GET /api/auth/me` — текущий пользователь, его лимиты рекламы и статистика
- `PATCH /api/auth/preferences` — обновление настроек (лимит рекламы, тема, возрастной фильтр, роль автора)

### Библиотека, жанры и книги
- `GET /api/genres` — список всех жанров и поджанров
- `POST /api/genres` — добавление нового жанра/тега без переработки приложения
- `GET /api/books` — умный поиск, фильтрация (`q`, `genre`, `age`, `mood`, `sort`, `authorId`)
- `GET /api/books/:id` — полная карточка книги (главы, жанры, персонажи, Библия мира, лицензия, отзывы, прогресс пользователя)
- `POST /api/books` — создание книги в Студии автора
- `PATCH /api/books/:id` — обновление метаданных, цен и матрицы лицензий
- `POST /api/books/:id/chapters` — создание главы (с поддержкой отложенной публикации)
- `PATCH /api/chapters/:id` — автосохранение/редактирование главы
- `POST /api/books/:id/favorite` / `POST /api/books/:id/bookmarks` / `POST /api/authors/:id/subscribe`

### Прогресс и верификация прохождения (3 формата)
- `POST /api/progress` — синхронизация прогресса (`read` / `listen` / `watch`), анти-чит валидация времени и глубины прочтения, автоматический расчёт разблокировки фанатских развилок.
- `GET /api/progress/me` — история чтения и статус разблокировки по книгам.

### ИИ-помощник писателя (6 этапов) и Анимационная студия
- `POST /api/ai/stage/idea` — Этап 1: генерация концепций
- `POST /api/ai/stage/world` — Этап 2: генерация элементов мира (с сохранением в Библию мира)
- `POST /api/ai/stage/characters` — Этап 3: генерация карточек персонажей
- `POST /api/ai/stage/plot-options` — Этап 4: генерация 3+ сюжетных развилок для дерева решений
- `POST /api/ai/stage/chapter` — Этап 5: план → сцены → проза главы
- `POST /api/ai/check-consistency` — Этап 6: проверка текста на противоречия с Библией мира
- `POST /api/ai/animation/storyboard` — генерация раскадровки главы и постановка задачи рендера в очередь `ai_jobs`
- `GET /api/ai/jobs` — мониторинг очереди генерации

### Вселенные и фанатские развилки (с контролем прав)
- `GET /api/branches` — каталог канонических и фанатских развилок
- `POST /api/books/:id/branches` — создание фанатской ветки/редизайна (**проверяет лицензию автора + верифицированное прохождение оригинала!**)
- `POST /api/branches/:id/approve` — одобрение ветки автором оригинала в официальный канон
- `POST /api/branches/:id/vote` — голосование читателей за лучшую развилку

### Магазин, добровольная реклама и сообщество
- `POST /api/store/orders` — покупка eBook / предзаказ печатной версии / донат с расчётом комиссии
- `GET /api/store/orders/me` — история заказов и электронных чеков
- `POST /api/ads/watch` — добровольный просмотр рекламы в поддержку автора с проверкой дневного лимита
- `GET /api/community/polls` / `POST /api/community/polls` / `POST /api/community/polls/:id/vote`
- `POST /api/books/:id/reviews` / `POST /api/chapters/:id/comments`
- `POST /api/moderation/reports` — жалоба на плагиат, нарушение прав или непомеченный ИИ-контент
