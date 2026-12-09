# StoryVerse — Инновационная платформа для книг, интерактивных вселенных, ИИ и анимации

🌐 **Публичная версия на GitHub Pages:** https://siti37.github.io/storyverse/

## Архитектура безопасности и базы данных

1. **Серверная часть — PostgreSQL + шифрование AES-256-GCM (`server/`)**
   - Полная реляционная схема PostgreSQL (`server/src/db/postgres.js`), включая таблицы личного кабинета `users`, `user_sessions`, `user_audit_logs`, `orders`, `bookmarks`, `reading_progress`, `story_branches`, `world_bible_entries`.
   - Персональные данные (`email_enc`, `bio_enc`, `shipping_address_enc`, `note_enc`) шифруются перед записью в PostgreSQL алгоритмом **AES-256-GCM** (`server/src/services/cryptoService.js`) с ключом из переменной окружения `DB_ENCRYPTION_KEY`.
   - Пароли хранятся в виде salted `scrypt`-хешей, токены сессий — в виде `HMAC-SHA256`.

2. **Публичный режим GitHub Pages — Зашифрованная БД (`storyverse-db.enc`)**
   - При сборке (`client/scripts/build.mjs`) начальный снапшот базы данных шифруется алгоритмом **AES-256-GCM + PBKDF2-HMAC-SHA256 (100 000 итераций)** в файл `assets/storyverse-db.enc`.
   - В браузере расшифровка и сохранение всех изменений Личного кабинета выполняются через Web Crypto API в зашифрованное хранилище `localStorage` (`storyverse_enc_vault_v1`).
   - В разделе **Кабинет → Безопасность и БД PostgreSQL** можно подключить URL своего развёрнутого сервера Node.js + PostgreSQL (Render, Railway, VPS) или скачать зашифрованный `.enc`-бэкап личного кабинета.

---

## Локальный запуск с PostgreSQL

```bash
# 1. Поднять PostgreSQL 16 в Docker (или указать свой DATABASE_URL в server/.env)
docker compose up -d

# 2. Настроить переменные окружения
cp server/.env.example server/.env

# 3. Установить зависимости, собрать фронтенд и запустить сервер
npm run install:all
npm run build
npm start
```
Сервер поднимется на `http://localhost:4000`, автоматически создаст все таблицы в PostgreSQL и заполнит зашифрованный демо-каталог.

### Демо-аккаунты (пароль: `demo123`)
- `alex_reader` — читатель и фанат-творец (пройдена книга «Хранительница Забытых Меридианов» — фанатские развилки открыты).
- `elena_author` — писатель (Студия автора, одобрение фанатских веток в канон).
- `maxim_scifi` — писатель киберпанка и ЛитРПГ.
