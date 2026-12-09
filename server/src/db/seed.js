import 'dotenv/config';
import { initSchema, query, queryOne } from './postgres.js';
import { hashPassword } from '../services/authService.js';
import { encryptField, hashLookup } from '../services/cryptoService.js';

export async function seedIfEmpty() {
  await initSchema();

  const row = await queryOne('SELECT COUNT(*)::int AS c FROM users');
  if (row && row.c > 0) return;

  console.log('[StoryVerse PostgreSQL] Seeding encrypted initial database...');

  const demoPass = hashPassword('demo123');
  const createUser = async (username, email, role, displayName, bio, color, adLimit) => {
    const r = await queryOne(
      `INSERT INTO users (username, email_hash, email_enc, password_hash, role, display_name, bio_enc, avatar_color, voluntary_ad_daily_limit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [username, hashLookup(email), encryptField(email), demoPass, role, displayName, encryptField(bio), color, adLimit]
    );
    return r.id;
  };

  const u1 = await createUser(
    'elena_author',
    'elena@storyverse.app',
    'author',
    'Елена Соколова',
    'Автор тёмного фэнтези и стимпанк-вселенных. Открыта к талантливым фанатским развилкам!',
    '#7c3aed',
    3
  );
  const u2 = await createUser(
    'maxim_scifi',
    'maxim@storyverse.app',
    'author',
    'Максим Орлов',
    'Пишу киберпанк, ЛитРПГ и научную фантастику с нелинейными финалами.',
    '#0ea5e9',
    5
  );
  const u3 = await createUser(
    'alex_reader',
    'alex@storyverse.app',
    'reader',
    'Алексей Волков',
    'Читатель, ценитель аудиокниг и автор фанатских альтернативных концовок.',
    '#10b981',
    3
  );

  const genreList = [
    ['fantasy', 'Фэнтези', 'main', 'Магические миры, древние пророчества и мифические существа'],
    ['scifi', 'Научная фантастика', 'main', 'Космос, технологии будущего, ИИ и далёкие миры'],
    ['romance', 'Романтика', 'main', 'Истории о чувствах, выборе сердца и отношениях'],
    ['detective', 'Детектив', 'main', 'Загадки, расследования и интеллектуальные дуэли'],
    ['thriller', 'Триллер', 'main', 'Напряжение, тайны и непредсказуемые повороты'],
    ['horror', 'Ужасы', 'main', 'Мистический страх, саспенс и тёмные тайны'],
    ['adventure', 'Приключения', 'main', 'Экспедиции, открытия и опасные путешествия'],
    ['historical', 'Исторический роман', 'main', 'Эпохи прошлого, дворцовые интриги и судьбы'],
    ['mystic', 'Мистика', 'main', 'Потустороннее, знаки судьбы и тайные ордена'],
    ['comedy', 'Комедия', 'main', 'Ирония, юмор и лёгкие сюжетные перипетии'],
    ['drama', 'Драма', 'main', 'Глубокие человеческие конфликты и переживания'],
    ['psychology', 'Психология', 'subgenre', 'Внутренний мир героев, травмы и мотивации'],
    ['philosophy', 'Философия', 'subgenre', 'Вопросы смысла, морали и природы реальности'],
    ['action', 'Боевик', 'main', 'Динамика, сражения и высокие ставки'],
    ['postapoc', 'Постапокалипсис', 'subgenre', 'Выживание в мире после глобальной катастрофы'],
    ['cyberpunk', 'Киберпанк', 'subgenre', 'Мегаполисы будущего, нейросети и корпорации'],
    ['steampunk', 'Стимпанк', 'subgenre', 'Паровые механизмы, дирижабли и викторианский дух'],
    ['litrpg', 'ЛитРПГ', 'subgenre', 'Игровые механики, уровни, квесты и прокачка'],
    ['isekai', 'Исекай', 'subgenre', 'Перенос героя в совершенно иную реальность'],
    ['popadancy', 'Попаданцы', 'subgenre', 'Герои из нашего времени в других мирах или эпохах'],
    ['superhero', 'Супергероика', 'subgenre', 'Сверхспособности, ответственность и противостояние'],
    ['althistory', 'Альтернативная история', 'subgenre', 'Что, если история человечества пошла иначе?'],
    ['fanfic', 'Фанфики', 'community', 'Разрешённые истории по мотивам любимых вселенных'],
    ['visual-novel', 'Интерактивная новелла', 'format', 'Произведения с ветвящимися выборами и концовками'],
  ];

  const genreIds = {};
  for (const [slug, name, category, desc] of genreList) {
    const r = await queryOne(
      'INSERT INTO genres (slug, name, category, description) VALUES ($1, $2, $3, $4) RETURNING id',
      [slug, name, category, desc]
    );
    genreIds[slug] = r.id;
  }

  const createBook = async (params, gSlugs) => {
    const r = await queryOne(
      `INSERT INTO books (
        author_id, universe_name, series_name, title, synopsis, cover_gradient, cover_emoji,
        language, age_rating, mood, status, price_ebook, price_print, print_available, print_edition_info,
        license_json, ai_assisted, reads_count, listens_count, watches_count
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`,
      params
    );
    for (const s of gSlugs) {
      await query('INSERT INTO book_genres (book_id, genre_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [r.id, genreIds[s]]);
    }
    return r.id;
  };

  const b1 = await createBook(
    [
      u1, 'Хроники Астрального Паруса', 'Цикл Небесных Архивов', 'Хранительница Забытых Меридианов',
      'Над облачным морем дрейфуют города-архипелаги, связанные паровыми дирижаблями и хрупкой магией звёздных карт. Молодой картограф Лира находит запрещённый меридиан, ведущий к исчезнувшей столице — и узнаёт, что каждое воспоминание в этом мире имеет цену.',
      'linear-gradient(135deg, #312e81 0%, #6d28d9 52%, #db2777 100%)', '🧭', 'ru', '12+', 'Эпическое', 'ongoing',
      249, 1290, true, 'Твёрдый переплёт, тиснение фольгой, цветная карта мира',
      JSON.stringify({ allow_fan_branches: true, allow_char_redesign: true, allow_fan_animation: true, require_completion_to_fork: true, allow_commercial_fan_works: true, original_author_share_pct: 50, fan_creator_share_pct: 35, platform_share_pct: 15 }),
      true, 14820, 5340, 3910,
    ],
    ['fantasy', 'steampunk', 'adventure', 'mystic']
  );

  const b2 = await createBook(
    [
      u2, 'Нео-Арк 2149', 'Код Свободной Памяти', 'Протокол «Призрачный Голос»',
      'В неоновом мегаполисе Нео-Арк воспоминания продаются на бирже, а детектив-нейрокриминалист Кай расследует дело о человеке, чьё сознание существует сразу в двух телах.',
      'linear-gradient(135deg, #0f172a 0%, #0369a1 50%, #06b6d4 100%)', '⚡', 'ru', '16+', 'Напряжённое', 'ongoing',
      299, 1490, true, 'Коллекционное издание с неоновым обрезом',
      JSON.stringify({ allow_fan_branches: true, allow_char_redesign: true, allow_fan_animation: false, require_completion_to_fork: true, allow_commercial_fan_works: false, original_author_share_pct: 60, fan_creator_share_pct: 25, platform_share_pct: 15 }),
      true, 11240, 6120, 4850,
    ],
    ['cyberpunk', 'scifi', 'detective', 'thriller', 'philosophy']
  );

  const b3 = await createBook(
    [
      u2, 'Цитадель Девяти Уровней', 'Хроники Ранга Ноль', 'Архитектор Скрытого Класса',
      'Обычный тестировщик систем безопасности оказывается внутри живой игры с уникальным классом «Архитектор Подземелий». Чтобы выбраться домой, ему придётся переписать законы самой системы.',
      'linear-gradient(135deg, #064e3b 0%, #059669 50%, #eab308 100%)', '🛡️', 'ru', '12+', 'Динамичное', 'ongoing',
      0, 0, false, '',
      JSON.stringify({ allow_fan_branches: true, allow_char_redesign: false, allow_fan_animation: true, require_completion_to_fork: true, allow_commercial_fan_works: true, original_author_share_pct: 50, fan_creator_share_pct: 35, platform_share_pct: 15 }),
      false, 9840, 3190, 2100,
    ],
    ['litrpg', 'isekai', 'popadancy', 'action', 'comedy']
  );

  const b4 = await createBook(
    [
      u1, 'Зимний Санкт-Петербург 1899', 'Тайны Невского Света', 'Часовщик с набережной Мойки',
      'Альтернативный конец XIX века: в столице империи работают световые омнибусы, а орден часовщиков умеет замедлять время на три удара сердца.',
      'linear-gradient(135deg, #451a03 0%, #9a3412 52%, #d97706 100%)', '🕰️', 'ru', '12+', 'Атмосферное', 'completed',
      199, 1150, true, 'Подарочное издание на кремовой бумаге',
      JSON.stringify({ allow_fan_branches: false, allow_char_redesign: false, allow_fan_animation: false, require_completion_to_fork: true, allow_commercial_fan_works: false, original_author_share_pct: 100, fan_creator_share_pct: 0, platform_share_pct: 0 }),
      false, 7650, 2840, 1120,
    ],
    ['historical', 'althistory', 'romance', 'mystic', 'drama']
  );

  const storyboard = {
    style: 'Стилизованное фэнтези',
    totalDurationSec: 28,
    scenes: [
      { sceneIndex: 1, durationSec: 7, camera: 'Эпичный общий план (Crane Out)', lighting: 'Золотой рассвет сквозь облачное море', mood: 'Атмосферное погружение', palette: ['#312e81', '#6d28d9', '#f59e0b'], characters: [{ name: 'Лира Вейн', visual_seed: 'seed-lira-compass', locked: true }], voiceover: 'Ветер над Верхней Пристанью пах озоном, горячим паром и старым пергаментом.', sfx: 'Шум ветра, паровые турбины', subtitle: 'Лира ступает на трап дирижабля «Северный Маяк».' },
      { sceneIndex: 2, durationSec: 7, camera: 'Средний план (Two-Shot)', lighting: 'Тёплый свет латунных фонарей', mood: 'Диалог и интрига', palette: ['#1e1b4b', '#7c3aed', '#fbbf24'], characters: [{ name: 'Лира Вейн', visual_seed: 'seed-lira-compass', locked: true }, { name: 'Капитан Велес', visual_seed: 'seed-veles-coat', locked: true }], voiceover: '— Ты уверена, что этот меридиан существует? Совет вычеркнул его сорок лет назад.', sfx: 'Тиканье барометра', subtitle: 'Капитан Велес сомневается в вычеркнутом меридиане.' },
      { sceneIndex: 3, durationSec: 7, camera: 'Крупный план (Macro Insert)', lighting: 'Серебристое сияние карты', mood: 'Откровение', palette: ['#0f172a', '#4f46e5', '#38bdf8'], characters: [{ name: 'Лира Вейн', visual_seed: 'seed-lira-compass', locked: true }], voiceover: '— Карта не врёт. Звёздная сетка всё ещё помнит его координаты.', sfx: 'Кристальный резонанс', subtitle: 'На древней карте вспыхивают серебряные линии маршрута.' },
      { sceneIndex: 4, durationSec: 7, camera: 'Резкий наезд на тень (Whip Pan)', lighting: 'Контровой свет грозовых туч', mood: 'Клиффхэнгер', palette: ['#18181b', '#be123c', '#7c3aed'], characters: [{ name: 'Инквизитор Ренн', visual_seed: 'seed-renn-cloak', locked: true }], voiceover: 'На верхней палубе мелькнула тень человека в плаще Инквизиции Архивов.', sfx: 'Рёв турбин, тревожная виолончель', subtitle: 'За дирижаблем уже началась погоня!' },
    ],
  };

  const addChapter = async (bookId, chNum, title, content, summary, words, dur, aiGen) => {
    const r = await queryOne(
      `INSERT INTO chapters (book_id, chapter_number, title, content, summary, word_count, audio_duration_sec, storyboard_json, ai_generated)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [bookId, chNum, title, content, summary, words, dur, JSON.stringify(storyboard), aiGen]
    );
    return r.id;
  };

  const c1_1 = await addChapter(
    b1, 1, 'Глава 1. Вычеркнутый меридиан',
    `Ветер над Верхней Пристанью пах озоном, горячим паром и старым пергаментом. Лира крепче прижала к груди медный тубус и шагнула на узкий трап дирижабля «Северный Маяк».\n\nВнизу, сквозь молочную пелену облачного моря, мерцали огни торговых доков. Капитан Велес стоял у штурвала, разглядывая барометр.\n\n— Ты уверена, что этот меридиан вообще существует? — спросил он. — Совет Картографов вычеркнул его сорок лет назад.\n\n— Именно поэтому его и стоит искать, — ответила Лира, разворачивая лист со светящимися серебряными линиями. — Звёздная сетка всё ещё помнит координаты.\n\nТурбины взревели. В тот же миг на верхней палубе мелькнула тень агента Инквизиции Архивов.`,
    'Лира отправляется к забытому архипелагу, но на борту оказывается шпион.', 115, 150, true
  );
  const c1_2 = await addChapter(
    b1, 2, 'Глава 2. Письмо из Архива',
    `В трюме пахло машинным маслом и шалфеем. Бронзовый компас Лиры потеплел, откликаясь на печать Архивов.\n\nДверь распахнулась. Незнакомец с серыми глазами протянул ей запечатанное письмо с подписью её пропавшего отца.\n\n— Если бы я хотел вас арестовать, мисс Вейн, дирижабль бы не взлетел, — спокойно сказал он. — У вас три минуты, чтобы выбрать: сжечь письмо или сменить курс на Запретный Шторм.`,
    'Посланник передаёт письмо от отца Лиры и ставит её перед выбором.', 84, 120, true
  );
  const c2_1 = await addChapter(
    b2, 1, 'Глава 1. Зеркало 48-го уровня',
    `Дождь в Нижнем Нео-Арке превращал асфальт в зеркало голограмм. Кай вошёл в серверную клинику памяти.\n\nАрхитектор сетей Марк Соколов утверждал, что утром встретил самого себя в метро — и двойник передал ключ от несуществующего хранилища.\n\n— Это не сбой импланта, — сказала аналитик Нова. — Кто-то дописал в исходный код города новую сюжетную ветку.`,
    'Кай и Нова обнаруживают невозможное совпадение двух цифровых сознаний.', 78, 110, true
  );
  await addChapter(
    b2, 2, 'Глава 2. Станция вне расписания',
    `Подземный поезд остановился на станции, которой не было в расписании. На платформе стоял двойник Марка Соколова.\n\n— Открой файл «Протокол Призрачный Голос» и реши, на чьей ты стороне, Кай.`,
    'Встреча с двойником связывает самого детектива с Протоколом.', 48, 80, false
  );
  await addChapter(
    b3, 1, 'Глава 1. Циркуль вместо меча',
    `«Вы получили скрытый класс: Архитектор Подземелий (Ранг 0)».\n\nОстальные игроки разбирали мечи и посохи, а у Артёма лежали чертёжный циркуль и камень перестройки стен.\n\n— Отлично, — усмехнулся он. — Я просто переставлю двери так, чтобы босс сам пришёл за советом.`,
    'Артём получает нестандартный класс Архитектора.', 58, 90, false
  );
  await addChapter(
    b4, 1, 'Глава 1. Застывший снег на Мойке',
    `В ночь на тринадцатое декабря над Мойкой замер снег. Часовщик Глеб Арсеньев посмотрел на хронометр: секундная стрелка шла назад. Кто-то нарушил клятву Ордена.`,
    'Время в альтернативном Петербурге даёт сбой.', 40, 75, false
  );

  await query(
    `INSERT INTO world_bible_entries (book_id, category, title, content, canonical_locked) VALUES
     ($1,'world','Облачное море и Небесные Архипелаги','Цивилизация живёт на парящих островах над плотным слоем облаков. Сообщение поддерживается паровыми дирижаблями.',true),
     ($1,'law','Закон цены памяти','Ни одно магическое открытие не бывает бесплатным: попытка обойти цену вызывает «Эхо Забвения».',true),
     ($2,'tech','Нейрокристаллы памяти','Квантовые носители, хранящие слепки сознания. Дублирование запрещено Хартией 2130 года.',true)`,
    [b1, b2]
  );

  await query(
    `INSERT INTO characters (book_id, name, role, bio, appearance, personality, goals, abilities, weaknesses, relationships, visual_seed, locked_canon) VALUES
     ($1,'Лира Вейн','Главный герой','Дочь пропавшего картографа.','Тёмно-каштановые волосы в косе, зелёные глаза, плащ с латунным компасом.','Смелая и упрямая.','Найти отца и восстановить карту.','Чтение серебряных меридианов.','Слишком доверяет загадочным союзникам.','Союзница Велеса.','seed-lira-compass-2026',true),
     ($1,'Капитан Велес','Наставник','Ветеран воздушного флота.','Высокий, седая борода, тёмно-синий китель.','Суровый и надёжный.','Провести корабль через Шторм.','Пилотирование дирижаблей.','Боится потерять экипаж.','Наставник Лиры.','seed-veles-captain-2026',true),
     ($2,'Детектив Кай Рэйвен','Главный герой','Нейрокриминалист 48-го уровня.','Короткие тёмные волосы, кибер-линза, графитовый тренч.','Хладнокровный аналитик.','Раскрыть Протокол.','Считывание нейрокода.','Не доверяет ранней памяти.','Напарник Новы.','seed-kai-neoark-2026',true)`,
    [b1, b2]
  );

  const n1 = (
    await queryOne(
      'INSERT INTO story_nodes (book_id, parent_node_id, branch_label, title, content, is_ending) VALUES ($1,NULL,$2,$3,$4,false) RETURNING id',
      [b1, 'Старт', 'Письмо на борту «Северного Маяка»', 'Агент Ренн передаёт письмо отца Лиры и предлагает войти в Запретный Шторм.']
    )
  ).id;
  await query(
    `INSERT INTO story_nodes (book_id, parent_node_id, branch_label, title, content, is_ending) VALUES
     ($1,$2,'Вариант А (Канон)','Поверить Ренну и войти в Шторм','Лира активирует компас и направляет корабль в аномалию.',false),
     ($1,$2,'Вариант Б','Задержать Ренна','Капитан Велес арестовывает посланника, но в порту ждёт флот Инквизиции.',false),
     ($1,$2,'Вариант В (Секретная ветка)','Тайный союз с Инквизицией','Лира делает вид, что сдаётся, чтобы проникнуть в Главный Архив.',true)`,
    [b1, n1]
  );

  await query(
    `INSERT INTO reading_progress (user_id, book_id, last_chapter_id, last_mode, chapter_progress_json, completed_chapters_count, is_book_completed, completed_via) VALUES
     ($1,$2,$3,'read',$4,2,true,'read'),
     ($1,$5,$6,'read',$7,0,false,NULL)`,
    [
      u3, b1, c1_2,
      JSON.stringify({ [c1_1]: { read_pct: 100, dwell_sec: 45, listen_pct: 0, watch_pct: 0, verified_completed: true }, [c1_2]: { read_pct: 100, dwell_sec: 42, listen_pct: 0, watch_pct: 0, verified_completed: true } }),
      b2, c2_1,
      JSON.stringify({ [c2_1]: { read_pct: 40, dwell_sec: 12, listen_pct: 0, watch_pct: 0, verified_completed: false } }),
    ]
  );

  await query(
    `INSERT INTO story_branches (book_id, parent_chapter_id, author_id, branch_type, title, premise, content, character_changes_json, approval_status, verified_completion_proof, votes_count) VALUES
     ($1,$2,$3,'fan_branch','Если бы Лира сожгла письмо на глазах у Ренна','Альтернативная развилка после 2-й главы: Лира находит скрытые руны огня.','Пламя свечи лизнуло сургучную печать. В воздухе повисли три светящиеся руны координат, скрытые её отцом именно на случай сожжения!',NULL,'approved_canon','verified:read:2/2',47),
     ($1,$4,$3,'character_redesign','Кибер-стимпанк редизайн Лиры и Велеса (сохраняя канон сюжета)','Альтернативная стилистика арт-деко при сохранении событий оригинала.','Оригинальный сюжет сохранён полностью. Изменены костюмы и облик дирижабля.',$5,'community','verified:read:2/2',29)`,
    [b1, c1_2, u3, c1_1, JSON.stringify({ 'Лира Вейн': 'Бирюзовый плащ-накидка, голографический наручный компас', 'Капитан Велес': 'Белый мундир с золотыми нитями' })]
  );

  await query(
    `INSERT INTO reviews (book_id, user_id, rating, text) VALUES
     ($1,$3,5,'Потрясающая атмосфера облачного стимпанка и живая Библия мира!'),
     ($2,$4,5,'Настоящий киберпанк-нуар. Поворот на станции вне расписания — блеск.')`,
    [b1, b2, u3, u1]
  );

  await query('INSERT INTO comments (chapter_id, user_id, text) VALUES ($1,$2,$3)', [
    c1_1, u3, 'Сцена со светящимися серебряными линиями на карте просто просится в аниме-главу!',
  ]);

  const p1 = (
    await queryOne(
      'INSERT INTO community_polls (book_id, author_id, question, options_json) VALUES ($1,$2,$3,$4) RETURNING id',
      [b1, u1, 'Куда «Северному Маяку» направиться в 3-й главе?', JSON.stringify(['В эпицентр Запретного Шторма', 'В город Вольных Механиков', 'Тайно в Главный Архив'])]
    )
  ).id;
  await query('INSERT INTO poll_votes (poll_id, user_id, option_index) VALUES ($1,$2,0),($1,$3,1)', [p1, u3, u2]);
  await query('INSERT INTO subscriptions (follower_id, author_id) VALUES ($1,$2)', [u3, u1]);
  await query('INSERT INTO favorites (user_id, book_id) VALUES ($1,$2)', [u3, b1]);
  await query('INSERT INTO bookmarks (user_id, book_id, chapter_id, note_enc) VALUES ($1,$2,$3,$4)', [
    u3, b1, c1_2, encryptField('Сильный финал второй главы — перечитать перед написанием ветки'),
  ]);

  console.log('[StoryVerse PostgreSQL] Seed completed successfully.');
}

if (process.argv[1]?.endsWith('seed.js')) {
  seedIfEmpty()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
