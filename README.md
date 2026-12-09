# StoryVerse — Приложение для iOS, Android, Desktop (macOS/Windows) и Web (PWA)

🌐 **Открыть веб-приложение / установить PWA:** https://siti37.github.io/storyverse/

## Все форматы приложения в этом репозитории

### 1. Устанавливаемое приложение (PWA) для iPhone, Android и ПК — работает прямо сейчас
- Откройте https://siti37.github.io/storyverse/ в Safari (iPhone) → **Поделиться → На экран «Домой»**, либо в Chrome/Edge (Android / ПК) → кнопка **«Приложение»** в шапке.
- Имеет иконки (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), `manifest.webmanifest`, оффлайн Service Worker (`sw.js`) и зашифрованную базу данных **AES-256-GCM** (`storyverse-db.enc`).

### 2. Нативное мобильное приложение iOS и Android (`mobile/` — Capacitor 7)
- **iOS (Xcode, Swift Package Manager):**
  ```bash
  npm run mobile:ios
  ```
  Откроется нативный проект `mobile/ios/App/App.xcodeproj` в Xcode — можно сразу запускать на iPhone или симуляторе.
- **Android (Gradle / APK):**
  ```bash
  npm run mobile:android
  ```
  Также готовый **Android Debug APK (`StoryVerse-Android-APK`)** автоматически собирается в разделе **Actions** этого репозитория GitHub!

### 3. Десктопное приложение macOS / Windows / Linux (`desktop/` — Electron)
- Локальный запуск окна приложения:
  ```bash
  npm --prefix desktop install
  npm run desktop:start
  ```
- Сборка установщиков (`.dmg` для macOS, `.exe` для Windows):
  ```bash
  npm run desktop:build:mac
  npm run desktop:build:win
  ```
  Готовые установщики `StoryVerse-Desktop-macOS` (`.dmg`) и `StoryVerse-Desktop-Windows` (`.exe`) также автоматически собираются в **GitHub Actions** (`Build Native Apps`).

### 4. Серверная часть — PostgreSQL + шифрование AES-256-GCM (`server/`)
- Личный кабинет, профили, сессии, журнал безопасности и персональные данные (`email_enc`, `bio_enc`, `shipping_address_enc`, `note_enc`) шифруются алгоритмом **AES-256-GCM** перед записью в PostgreSQL.
- Подключить свой развёрнутый сервер PostgreSQL можно прямо внутри приложения: **Кабинет → Безопасность и БД PostgreSQL**.

```bash
docker compose up -d
cp server/.env.example server/.env
npm --prefix server install
npm run build && npm start
```
