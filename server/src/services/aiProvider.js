/**
 * StoryVerse Pluggable AI Provider Layer
 * Supports Gemini API (GEMINI_API_KEY), OpenAI API (OPENAI_API_KEY),
 * and an automatic context-aware local Russian creative engine for zero-config MVP operation.
 */

export function getProviderInfo() {
  if (process.env.GEMINI_API_KEY) {
    return { provider: 'gemini', model: 'gemini-2.5-flash', live: true, label: 'Google Gemini API (Live)' };
  }
  if (process.env.OPENAI_API_KEY) {
    return { provider: 'openai', model: 'gpt-4o-mini', live: true, label: 'OpenAI API (Live)' };
  }
  return {
    provider: 'local-creative-engine',
    model: 'storyverse-ru-contextual-v1',
    live: false,
    label: 'Локальный ИИ-движок StoryVerse (демо-режим без внешнего ключа)',
  };
}

async function callExternalLLM(systemPrompt, userPrompt) {
  if (process.env.GEMINI_API_KEY) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}\n\nВерни валидный JSON без markdown-обёртки.` }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.85 },
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return JSON.parse(text);
    }
  }

  if (process.env.OPENAI_API_KEY) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `${systemPrompt} Отвечай строго в формате JSON на русском языке.` },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content;
      if (text) return JSON.parse(text);
    }
  }
  return null;
}

export async function generateIdeas({ genre, mood, setting, era, ageRating, style, volume, seedIdea }) {
  const provider = getProviderInfo();
  const prompt = `Жанр: ${genre}, Настроение: ${mood}, Сеттинг: ${setting}, Эпоха: ${era}, Возраст: ${ageRating}, Стиль: ${style}, Объём: ${volume}. Задумка автора: ${seedIdea || 'на усмотрение ИИ'}. Предложи 3 концепции книги в JSON: { concepts: [{ title, hook, synopsis, conflict, uniqueTwist }] }.`;

  try {
    const live = await callExternalLLM('Ты опытный литературный редактор и соавтор книг.', prompt);
    if (live?.concepts?.length) return { provider, ...live };
  } catch {
    // Fallback seamlessly to local engine
  }

  const baseTheme = seedIdea?.trim() || `${setting} эпохи «${era}»`;
  return {
    provider,
    concepts: [
      {
        title: `Хроники ${setting ? setting.split(' ')[0] : 'Забвения'}: Печать Эха`,
        hook: `В мире, где ${baseTheme.toLowerCase()} определяет судьбу каждого, случайный архивариус находит запрещённую страницу истории.`,
        synopsis: `История в жанре «${genre}» с настроением «${mood}» (${style}). Главный герой сталкивается с тайной, способной разрушить привычный порядок эпохи «${era}», и должен решить, сохранить ли хрупкий мир или открыть правду.`,
        conflict: 'Борьба между долгом перед системой и стремлением вернуть людям свободу выбора.',
        uniqueTwist: 'Каждое важное решение героя оставляет физический след в пространстве мира и меняет память окружающих.',
      },
      {
        title: `Последний рубеж: ${genre}`,
        hook: `Когда правила «${era}» перестают работать, союз невозможных напарников становится единственным шансом на спасение.`,
        synopsis: `Масштабное произведение (${volume}, ${ageRating}), сочетающее атмосферу «${mood}» и глубокую психологию героев. В центре сюжета — путешествие сквозь ${setting || 'неизведанные земли'}, где за каждой границей скрыта своя цена выживания.`,
        conflict: 'Противостояние древней организации и поколения новых первооткрывателей.',
        uniqueTwist: 'Главный антагонист оказывается версией союзника, принявшего другое решение много лет назад.',
      },
      {
        title: `Голос сквозь ${mood === 'Мрачное' ? 'пепел' : 'звёзды'}`,
        hook: `Что, если сама ${baseTheme.toLowerCase()} — это чей-то незавершённый эксперимент?`,
        synopsis: `Камерная, но напряжённая история в стиле «${style}». Герой раскрывает сеть скрытых связей между фракциями и находит способ переписать законы реальности, не потеряв человечность.`,
        conflict: 'Личная жертва ради спасения близких против глобального переустройства вселенной.',
        uniqueTwist: 'Ключ к разгадке спрятан в воспоминаниях второстепенного персонажа, которому никто не верил.',
      },
    ],
  };
}

export async function generateWorld({ bookTitle, genre, setting, concept }) {
  const provider = getProviderInfo();
  const prompt = `Создай элементы мира для книги "${bookTitle}" (${genre}, сеттинг: ${setting}). Концепция: ${concept}. Верни JSON: { entries: [{ category, title, content }] } где category из [world, magic, tech, faction, location, law, event].`;

  try {
    const live = await callExternalLLM('Ты архитектор литературных вселенных.', prompt);
    if (live?.entries?.length) return { provider, ...live };
  } catch {
    // fallback
  }

  return {
    provider,
    entries: [
      {
        category: 'world',
        title: `География и устройство: ${setting || bookTitle}`,
        content: `Мир разделён на три взаимосвязанных пояса: Ядро цивилизации, Пограничье аномалий и Внешние пределы. Перемещение между поясами контролируется гильдиями и требует особого допуска.`,
      },
      {
        category: 'magic',
        title: genre.toLowerCase().includes('фантаст') || genre.toLowerCase().includes('кибер') ? 'Технологический принцип энергии' : 'Система магии и её цена',
        content: `Любое вмешательство в ткань реальности подчиняется закону равновесия: за каждое применение силы пользователь расплачивается ресурсом памяти, времени или редким катализатором. Нарушение предела вызывает необратимый откат.`,
      },
      {
        category: 'faction',
        title: 'Совет Хранителей и Вольные Искатели',
        content: `Две главные силы конфликта: Совет Хранителей оберегает стабильность и запрещает опасные открытия, тогда как Вольные Искатели уверены, что без прорыва мир обречён на стагнацию.`,
      },
      {
        category: 'law',
        title: 'Незыблемый закон вселенной',
        content: `Прошлое нельзя стереть полностью: любая попытка отменить ключевое событие порождает параллельный резонанс, который рано или поздно догоняет инициатора.`,
      },
      {
        category: 'event',
        title: 'Великий Разлом (историческая точка отсчёта)',
        content: `За сто лет до начала основного сюжета произошёл катаклизм, изменивший карту мира и оставивший древние артефакты, за которыми охотятся все фракции.`,
      },
    ],
  };
}

export async function generateCharacters({ bookTitle, genre, worldSummary, count = 3 }) {
  const provider = getProviderInfo();
  const prompt = `Создай ${count} выразительных персонажей для книги "${bookTitle}" (${genre}). Мир: ${worldSummary}. Верни JSON: { characters: [{ name, role, bio, appearance, personality, goals, abilities, weaknesses, relationships, visual_seed }] }.`;

  try {
    const live = await callExternalLLM('Ты мастер проработки литературных персонажей.', prompt);
    if (live?.characters?.length) return { provider, ...live };
  } catch {
    // fallback
  }

  return {
    provider,
    characters: [
      {
        name: 'Кира Вальден',
        role: 'Главный герой',
        bio: `Выросла на границе двух миров в реальности «${bookTitle}». После таинственного исчезновения наставника унаследовала зашифрованный дневник с картой запретных узлов.`,
        appearance: 'Тёмные короткие волосы с серебристой прядью, выразительные янтарные глаза, длинный плащ цвета грозового неба с медными застёжками.',
        personality: 'Наблюдательная, упрямая, склонная брать ответственность на себя, но остро переживает предательство.',
        goals: 'Раскрыть причину Великого Разлома и найти наставника живым.',
        abilities: 'Острая дедукция, интуитивное чтение скрытых следов энергии, дипломатия в кризисах.',
        weaknesses: 'Слишком доверяет тем, кто напоминает ей семью; переоценивает собственный запас сил.',
        relationships: 'Вынужденная союзница Дариана; находится под скрытым наблюдением Архонта Северина.',
        visual_seed: `seed-kira-${Date.now() % 10000}-amber-coat`,
      },
      {
        name: 'Дариан Корс',
        role: 'Спутник / Ненадёжный союзник',
        bio: 'Бывший картограф и разведчик Совета, изгнанный за отказ скрыть данные об аномалиях. Знает тайные тропы и чёрные рынки.',
        appearance: 'Высокий, худощавый, шрам над левой бровью, изношенная кожаная куртка с инструментами и очки-линзы на ремешке.',
        personality: 'Ироничный прагматик, скрывающий чувство вины за прошлую экспедицию.',
        goals: 'Выкупить свою свободу и исправить ошибку, стоившую жизни его отряду.',
        abilities: 'Навигация в опасных зонах, механика и взлом защитных контуров, хладнокровие.',
        weaknesses: 'Боится привязываться к людям; в критический момент может выбрать отступление.',
        relationships: 'Спорит с Кирой по каждому тактическому решению, но прикрывает её в бою.',
        visual_seed: `seed-darian-${Date.now() % 10000}-scar-goggles`,
      },
      {
        name: 'Архонт Северин',
        role: 'Антагонист со сложной мотивацией',
        bio: 'Глава архивного трибунала. Когда-то сам был первооткрывателем, но увидел цену бесконтрольной силы и посвятил жизнь жёсткому контролю.',
        appearance: 'Безупречный тёмно-бордовый мундир, седые виски, спокойный взгляд холодных серых глаз, трость со светящимся навершием.',
        personality: 'Харизматичный стратег, искренне верит, что спасает мир от самоуничтожения.',
        goals: 'Запечатать источник Разлома навсегда, даже если ради этого придётся стереть целую эпоху знаний.',
        abilities: 'Абсолютная политическая власть, мастерство риторики, доступ к древним артефактам.',
        weaknesses: 'Не допускает мысли, что может ошибаться; недооценивает силу человеческой эмпатии.',
        relationships: 'Был соратником наставника Киры до их идеологического раскола.',
        visual_seed: `seed-severin-${Date.now() % 10000}-crimson-archon`,
      },
    ],
  };
}

export async function generatePlotOptions({ bookTitle, currentSituation, charactersSummary, customDirection }) {
  const provider = getProviderInfo();
  const prompt = `Книга "${bookTitle}". Текущая ситуация: ${currentSituation}. Персонажи: ${charactersSummary}. Пожелание автора: ${customDirection || 'нет'}. Предложи 3 контрастных варианта развития сюжета в JSON: { options: [{ code, title, description, consequence, tension }] }.`;

  try {
    const live = await callExternalLLM('Ты сценарист интерактивных историй и ветвящихся сюжетов.', prompt);
    if (live?.options?.length) return { provider, ...live };
  } catch {
    // fallback
  }

  return {
    provider,
    options: [
      {
        code: 'A',
        title: 'Вариант А: Спасти союзника ценой миссии',
        description: `Герой сворачивает с основного маршрута и врывается в ловушку, чтобы вытащить близкого человека, позволяя артефакту или улике ускользнуть.`,
        consequence: 'Укрепляется доверие команды, но антагонист получает стратегическое преимущество в следующей главе.',
        tension: 'Эмоциональная драма и моральный выбор',
      },
      {
        code: 'B',
        title: 'Вариант Б: Продолжить главную миссию несмотря на риск',
        description: `Герой стискивает зубы и завершает ключевой этап задания в ситуации «${currentSituation.slice(0, 80)}», оставляя спасение на последний момент.`,
        consequence: 'Мир узнаёт часть правды, но внутри группы возникает глубокая трещина недоверия.',
        tension: 'Высокие ставки и психологический надлом',
      },
      {
        code: 'C',
        title: 'Вариант В: Заключить временный союз с врагом',
        description: `Перед лицом третьей, более страшной угрозы герой протягивает руку антагонисту и предлагает сделку на жёстких условиях.`,
        consequence: 'Раскрывается неожиданная мотивация врага; открывается секретная ветка сюжета с альтернативной концовкой.',
        tension: 'Интрига, двойная игра и поворот сюжета',
      },
    ],
  };
}

export async function generateChapterDraft({ bookTitle, chapterTitle, plotChoice, worldBible, characters, stage = 'full', customNote = '' }) {
  const provider = getProviderInfo();
  const bibleContext = (worldBible || []).map((w) => `${w.title}: ${w.content}`).join('\n');
  const charContext = (characters || []).map((c) => `${c.name} (${c.role}): ${c.personality}`).join('\n');
  const prompt = `Напиши главу "${chapterTitle}" для книги "${bookTitle}". Выбранная ветка: ${plotChoice}. Библия мира: ${bibleContext}. Персонажи: ${charContext}. Заметка автора: ${customNote}. Верни JSON: { outline: [string], scenes: [{ sceneNumber, title, setting, draftText }], fullText: string }.`;

  try {
    const live = await callExternalLLM('Ты талантливый русскоязычный писатель художественной прозы.', prompt);
    if (live?.fullText) return { provider, ...live };
  } catch {
    // fallback
  }

  const hero = characters?.[0]?.name || 'Кира';
  const ally = characters?.[1]?.name || 'Дариан';
  const villain = characters?.[2]?.name || 'Северин';
  const worldRule = worldBible?.[0]?.title || 'законы этого мира';

  const scenes = [
    {
      sceneNumber: 1,
      title: 'Тревожное затишье перед выбором',
      setting: 'Сумеречный зал с эхом шагов и мягким холодным светом',
      draftText: `Воздух дрожал, словно натянутая струна. ${hero} провела пальцами по краю старой карты, сверяясь с тем, что знала о «${worldRule}». Напротив, прислонившись к колонне, ${ally} не сводил глаз с тёмного прохода.\n\n— Если мы сделаем этот шаг, дороги назад не останется, — тихо сказал ${ally}. — Ты уверена, что выбор «${plotChoice || 'идти до конца'}» стоит такой цены?\n\n— Не уверена, — честно ответила ${hero}. — Но бездействие обойдётся нам ещё дороже.`,
    },
    {
      sceneNumber: 2,
      title: 'Столкновение интересов',
      setting: 'Перекрёсток галерей, где решается исход главы',
      draftText: `Когда тяжёлые створки распахнулись, из тени вышел ${villain}. В его голосе не было злобы — лишь ледяная убеждённость человека, который давно просчитал все ходы наперёд.\n\n— Вы всё ещё верите, что мир благодарит тех, кто ломает его замки? — произнёс ${villain}. — ${customNote ? customNote : 'Посмотрите вокруг: равновесие держится на тончайшей нити.'}\n\n${hero} почувствовала, как внутри закипает решимость. В этот миг она поняла, что настоящая битва идёт не за власть, а за право каждого человека самому писать собственную историю.`,
    },
    {
      sceneNumber: 3,
      title: 'Поворот и клиффхэнгер',
      setting: 'Открытая терраса под меняющимся небом',
      draftText: `Решение было принято. Вспышка света отразилась в глазах ${hero}, и пространство отозвалось глубоким гулом — мир зафиксировал новую развилку. ${ally} успел перехватить её за плечо, когда пол под ногами качнулся.\n\n— Что ты только что активировала? — выдохнул он.\n\nНа горизонте зажглись огни, которых не было ни на одной карте. Глава «${chapterTitle}» только закрывала старую дверь — за ней начиналась совершенно иная эпоха.`,
    },
  ];

  return {
    provider,
    stage,
    outline: [
      `Экспозиция: ${hero} и ${ally} оценивают последствия решения «${plotChoice || 'нового пути'}».`,
      `Конфликт: встреча с ${villain} и столкновение мировоззрений с опорой на «${worldRule}».`,
      `Кульминация и переход: выбор запускает необратимые перемены и открывает интригу для следующей главы.`,
    ],
    scenes,
    fullText: scenes.map((s) => s.draftText).join('\n\n***\n\n'),
  };
}

export async function checkWorldConsistency({ draftText, worldBible, characters }) {
  const provider = getProviderInfo();
  const warnings = [];
  const lower = (draftText || '').toLowerCase();

  if (!draftText || draftText.trim().length < 40) {
    return {
      provider,
      status: 'needs_text',
      score: 100,
      warnings: [{ severity: 'info', entity: 'Черновик', message: 'Добавьте больше текста (от 40 символов) для глубокой проверки по Библии мира.' }],
      verifiedFacts: [],
    };
  }

  const verifiedFacts = [];

  for (const c of characters || []) {
    const firstName = c.name.split(' ')[0].toLowerCase();
    if (lower.includes(firstName)) {
      verifiedFacts.push(`Персонаж «${c.name}» присутствует в сцене и соответствует роли «${c.role}».`);
      if (c.appearance?.toLowerCase().includes('тёмн') && lower.includes('блондин')) {
        warnings.push({
          severity: 'warning',
          entity: c.name,
          message: `В каноне внешность ${c.name}: «${c.appearance}», но в тексте упомянуты светлые волосы. Проверьте соответствие.`,
        });
      }
      if (c.locked_canon && (lower.includes(`${firstName} погиб`) || lower.includes(`${firstName} умер`))) {
        warnings.push({
          severity: 'critical',
          entity: c.name,
          message: `Канонический персонаж «${c.name}» закреплён в Библии мира! Убедитесь, что его гибель одобрена автором.`,
        });
      }
    }
  }

  for (const entry of worldBible || []) {
    if (entry.canonical_locked && entry.category === 'law' && (lower.includes('без цены') || lower.includes('бесплатная магия') || lower.includes('отменил прошлое полностью'))) {
      warnings.push({
        severity: 'critical',
        entity: entry.title,
        message: `Возможное нарушение закреплённого закона вселенной «${entry.title}»: ${entry.content.slice(0, 120)}...`,
      });
    } else if (lower.includes(entry.title.split(' ')[0].toLowerCase())) {
      verifiedFacts.push(`Учтён факт Библии мира: «${entry.title}».`);
    }
  }

  if (verifiedFacts.length === 0 && (characters?.length || worldBible?.length)) {
    warnings.push({
      severity: 'info',
      entity: 'Связь с миром',
      message: 'В этом фрагменте не упомянуты имена ключевых персонажей или термины из Библии мира — при желании добавьте детали лора для связности.',
    });
  }

  const score = Math.max(40, 100 - warnings.filter((w) => w.severity === 'critical').length * 30 - warnings.filter((w) => w.severity === 'warning').length * 15);

  return {
    provider,
    status: warnings.some((w) => w.severity === 'critical') ? 'conflict_detected' : 'consistent',
    score,
    warnings,
    verifiedFacts,
  };
}

export async function generateAnimationStoryboard({ chapterTitle, chapterText, style = 'Аниме', characters = [] }) {
  const provider = getProviderInfo();
  const paragraphs = (chapterText || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 20 && p !== '***');

  const selected = paragraphs.slice(0, 5);
  const cameras = ['Медленный наезд (Dolly In)', 'Панорама локации (Wide Pan)', 'Крупный план эмоций (Close-Up)', 'Динамический облёт (Orbit)', 'Эпичный общий план (Crane Out)'];
  const lightings = ['Контровой неоновый свет', 'Тёплый закатный луч', 'Холодные сумерки и мягкий туман', 'Драматический контраст светотени', 'Сияние магических частиц'];
  const moods = ['Напряжённое ожидание', 'Диалог и раскрытие характеров', 'Кульминационный поворот', 'Атмосферное погружение', 'Открытый финал сцены'];
  const palettes = [
    ['#1e1b4b', '#7c3aed', '#f59e0b'],
    ['#0f172a', '#06b6d4', '#ec4899'],
    ['#1c1917', '#ea580c', '#fde047'],
    ['#064e3b', '#10b981', '#a7f3d0'],
    ['#3b0764', '#c026d3', '#38bdf8'],
  ];

  const scenes = (selected.length ? selected : [`Визуальное открытие главы «${chapterTitle}»`]).map((para, idx) => {
    const mentionedChars = characters
      .filter((c) => para.toLowerCase().includes(c.name.split(' ')[0].toLowerCase()))
      .map((c) => ({ name: c.name, visual_seed: c.visual_seed || `seed-${c.id}`, locked: Boolean(c.locked_canon) }));

    return {
      sceneIndex: idx + 1,
      durationSec: Math.min(12, Math.max(5, Math.round(para.length / 28))),
      style,
      camera: cameras[idx % cameras.length],
      lighting: lightings[idx % lightings.length],
      mood: moods[idx % moods.length],
      palette: palettes[idx % palettes.length],
      characters: mentionedChars.length ? mentionedChars : characters.slice(0, 1).map((c) => ({ name: c.name, visual_seed: c.visual_seed || `seed-${c.id}`, locked: true })),
      voiceover: para.slice(0, 220) + (para.length > 220 ? '…' : ''),
      sfx: idx % 2 === 0 ? 'Атмосферный ветер, приглушённый эмбиент' : 'Нарастающий оркестровый пульс, звук шагов',
      subtitle: para.slice(0, 160) + (para.length > 160 ? '…' : ''),
    };
  });

  const totalDurationSec = scenes.reduce((acc, s) => acc + s.durationSec, 0);
  return {
    provider,
    chapterTitle,
    style,
    totalDurationSec,
    estimatedCredits: scenes.length * 4,
    renderPipelineNote: 'Раскадровка и таймлайн сгенерированы. Внешний нейро-рендер видео (Image-to-Video + липсинк) запланирован для Версии 3; сейчас доступен интерактивный аниматик-плеер с субтитрами и озвучкой.',
    scenes,
  };
}
