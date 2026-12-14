import type { ChapterId, VideoTapeDef } from './types.ts';

/**
 * Night 1 («Смена приёма») — 4 unique cassettes (16 distinct VHS image keys, zero repeats).
 */
export const VIDEO_TAPES: readonly VideoTapeDef[] = [
  {
    id: 'tape_1',
    chapterId: 1,
    number: 1,
    title: 'КАССЕТА №01 · ЗАПУСК ИЗОЛЯТОРА-4',
    date: '19.08.1989 · 14:22',
    durationLabel: '00:48',
    sectorHint: 'ДИСПЕТЧЕРСКАЯ · ЭТ.1',
    scenes: [
      {
        timecode: '00:00:04',
        speaker: 'ДИКТОР АРХИВА',
        visualTag: 'lab',
        imageKey: 'acoustic_chamber',
        caption:
          'Объект «Корпус-4», глубина минус сорок два метра. Ввод в эксплуатацию акустической камеры №4 и трёх одинаковых технологических ярусов.',
      },
      {
        timecode: '00:00:16',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'lab',
        imageKey: 'lab',
        caption:
          'При частоте 42 Гц внутри бетонной камеры возник стоячий резонанс. Приборы зафиксировали биологический отклик там, где никого не должно быть.',
      },
      {
        timecode: '00:00:31',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'lockdown',
        imageKey: 'dispatch_console',
        caption:
          'Перегородка загудела через два часа. На пульт Диспетчерской вывели аварийные рубильники крыльев и оставили центральные арки открытыми для отхода.',
      },
      {
        timecode: '00:00:44',
        speaker: 'ЗАПИСЬ ОБОРВАНА',
        visualTag: 'static',
        imageKey: 'corridor_silhouette',
        caption:
          '[ПОМЕХИ] ...не направляйте на него луч в упор! Оно реагирует на прямой свет фонаря и на резкие шаги...',
      },
    ],
  },
  {
    id: 'tape_2',
    chapterId: 1,
    number: 2,
    title: 'КАССЕТА №02 · ПОВЕДЕНИЕ ОБЪЕКТА-04',
    date: '02.11.1989 · 22:09',
    durationLabel: '00:54',
    sectorHint: 'АРХИВ · ЭТ.1',
    scenes: [
      {
        timecode: '00:00:05',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'lab',
        imageKey: 'lab_entity',
        caption:
          'Эксперимент №17. Проверка органов чувств Объекта-04. Вопреки панике охраны, оно НЕ видит сквозь бетон и стальные переборки.',
      },
      {
        timecode: '00:00:19',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'corridor',
        imageKey: 'corridor',
        caption:
          'В полной темноте, если сотрудник гасит фонарь и пригибается у стены, Объект проходит мимо в пяти метрах, не замечая человека.',
      },
      {
        timecode: '00:00:34',
        speaker: 'ТЕХНИК П. ГРОМОВ',
        visualTag: 'corridor',
        imageKey: 'medbay',
        caption:
          'Зато слух у него звериный! Стоит включить старый телевизор, радиоприёмник или разбить стеклянную бутылку — тварь бросает поиск и мчится на шум.',
      },
      {
        timecode: '00:00:49',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'anomaly',
        imageKey: 'entity_face',
        caption:
          'Зафиксируйте в протокол: отвлечение техникой и разбитым стеклом — единственный надёжный способ провести смену мимо него.',
      },
    ],
  },
  {
    id: 'tape_3',
    chapterId: 1,
    number: 3,
    title: 'КАССЕТА №03 · НОЧЬ АВАРИИ 14.11',
    date: '14.11.1989 · 03:11',
    durationLabel: '00:58',
    sectorHint: 'МЕДОТСЕК · ЭТ.1',
    scenes: [
      {
        timecode: '00:00:03',
        speaker: 'КАМЕРА ШЛЮЗА',
        visualTag: 'lockdown',
        imageKey: 'lockdown',
        caption:
          '03:11:04. Сработал аварийный сброс всех силовых предохранителей. Дежурные бросились вдоль южного коридора к Диспетчерской.',
      },
      {
        timecode: '00:00:18',
        speaker: 'ВРАЧ Л. МОРОЗОВА',
        visualTag: 'corridor',
        imageKey: 'medbay_wreckage',
        caption:
          'Савинов дополз до медотсека, сжимая журнал смены. Сказал, что тварь повредила правую ногу о гермозатвор, но слышит каждый скрип дверей.',
      },
      {
        timecode: '00:00:36',
        speaker: 'ВРАЧ Л. МОРОЗОВА',
        visualTag: 'corridor',
        imageKey: 'vent_grate',
        caption:
          'Мы выключили все лампы, нырнули в узкий короб вентиляции и проскочили в соседнее крыло. [СКРЕЖЕТ МЕТАЛЛА ПОЗАДИ]',
      },
      {
        timecode: '00:00:52',
        speaker: 'ПОТЕРЯ СИГНАЛА',
        visualTag: 'static',
        imageKey: 'entity_hood',
        caption:
          'Оно бьёт по решёткам... Не засиживайтесь в вентиляции, когда слышите тяжёлую поступь рядом!',
      },
    ],
  },
  {
    id: 'tape_4',
    chapterId: 1,
    number: 4,
    title: 'КАССЕТА №04 · ПАМЯТКА ОПЕРАТОРУ',
    date: '14.11.1989 · 04:05',
    durationLabel: '00:52',
    sectorHint: 'РЕАКТОРНАЯ · ЭТ.1',
    scenes: [
      {
        timecode: '00:00:04',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'lockdown',
        imageKey: 'lockdown_bulkhead',
        caption:
          'Говорит старший дежурный Кравцов. Связь с поверхностью отрезана. Южный шлюз встанет на питание, как только в щитке загорятся цепи.',
      },
      {
        timecode: '00:00:20',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'anomaly',
        imageKey: 'reactor',
        caption:
          'В ящиках на крыльях остались запасные батарейки «Элемент-373» и энергетики «Заряд-4». Не жгите свет впустую в пустых комнатах.',
      },
      {
        timecode: '00:00:35',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'corridor',
        imageKey: 'collector_flood',
        caption:
          'В коллекторе подтекает конденсат — следите за схемой [M] и не теряйте ориентиры, если освещение снова мигнёт.',
      },
      {
        timecode: '00:00:48',
        speaker: 'КОНЕЦ ПЛЁНКИ',
        visualTag: 'static',
        imageKey: 'reactor_breach',
        caption:
          'Подайте питание на рубильник в Диспетчерской и уходите через южный шлюз — но помните, что коридор за спиной не пуст. [ЩЕЛЧОК]',
      },
    ],
  },
];

/**
 * Night 2 («Первая встреча») — 4 unique cassettes about the multi-floor hunt, Archive safe, and vent keycard.
 */
const NIGHT_2_TAPES: readonly VideoTapeDef[] = [
  {
    id: 'tape_n2_1',
    chapterId: 2,
    number: 1,
    title: 'КАССЕТА №05 · ТРЕТИЙ ЯРУС',
    date: '14.11.1989 · 04:40',
    durationLabel: '00:56',
    sectorHint: 'ЛЕСТНИЦА · ЭТ.1–2',
    scenes: [
      {
        timecode: '00:00:04',
        speaker: 'ОПЕРАТОР И. БЕЛОВ',
        visualTag: 'corridor',
        imageKey: 'stairwell_drop',
        caption:
          'Второй час после прорыва. Оно больше не сидит на одном этаже — по обоим маршам слышно, как тяжёлая правая нога волочится по ступеням.',
      },
      {
        timecode: '00:00:19',
        speaker: 'ОПЕРАТОР И. БЕЛОВ',
        visualTag: 'lab',
        imageKey: 'archive_safe',
        caption:
          'Замначальника убрал ключ-карту А в кодовый сейф в «Архиве» на втором этаже. Листки с четырёхзначным кодом разбросаны по смене.',
      },
      {
        timecode: '00:00:35',
        speaker: 'ОПЕРАТОР И. БЕЛОВ',
        visualTag: 'corridor',
        imageKey: 'dispatch_console',
        caption:
          'Без хотя бы одной карты шлюз даже при включённом щитке не снимет засов. Сначала читайте записки, потом идите к сейфу.',
      },
      {
        timecode: '00:00:50',
        speaker: 'ПОМЕХИ',
        visualTag: 'static',
        imageKey: 'corridor_silhouette',
        caption:
          '[ХРИП] Оно пошло на звук моей рации вниз по лестнице... Выключаю микрофон.',
      },
    ],
  },
  {
    id: 'tape_n2_2',
    chapterId: 2,
    number: 2,
    title: 'КАССЕТА №06 · ЖЕТОН В ВЕНТИЛЯЦИИ',
    date: '14.11.1989 · 05:12',
    durationLabel: '00:51',
    sectorHint: 'ВЕНТИЛЯЦИЯ · ЭТ.2',
    scenes: [
      {
        timecode: '00:00:05',
        speaker: 'ЭЛЕКТРИК М. СЕДОВ',
        visualTag: 'corridor',
        imageKey: 'vent_grate',
        caption:
          'Лез по вытяжному коробу со второй картой Б, но решётку заклинило в соседнем стояке. Оставляю её прямо внутри короба — сам ухожу без света.',
      },
      {
        timecode: '00:00:18',
        speaker: 'ЭЛЕКТРИК М. СЕДОВ',
        visualTag: 'corridor',
        imageKey: 'collector_flood',
        caption:
          'Короба соединяют фланги, но внутри гул стоит такой, что сердце бьётся в ушах. Если тварь чует вас в трубе — начинайте ползти к выходу.',
      },
      {
        timecode: '00:00:34',
        speaker: 'ДИСПЕТЧЕРСКАЯ · ЗАПИСЬ',
        visualTag: 'anomaly',
        imageKey: 'lab_entity',
        caption:
          'Камера зафиксировала: когда человек прячется в стальной шкаф [E], необходимо сдерживать дыхание. При приближении твари воздух уходит вдвое быстрее.',
      },
      {
        timecode: '00:00:46',
        speaker: 'ПОТЕРЯ СИГНАЛА',
        visualTag: 'static',
        imageKey: 'entity_face',
        caption:
          'Не вылезайте из шкафа, пока скрежет за дверцей не утихнет и шаги не уйдут за угол.',
      },
    ],
  },
  {
    id: 'tape_n2_3',
    chapterId: 2,
    number: 3,
    title: 'КАССЕТА №07 · ЭВАКУАЦИЯ МЕДБЛОКА',
    date: '14.11.1989 · 05:48',
    durationLabel: '00:55',
    sectorHint: 'МЕДОТСЕК · ЭТ.2',
    scenes: [
      {
        timecode: '00:00:06',
        speaker: 'ВРАЧ Л. МОРОЗОВА',
        visualTag: 'corridor',
        imageKey: 'medbay_wreckage',
        caption:
          'Мы попытались запереть боковую дверь медотсека на навесной замок, но один из санитаров потерял связку ключей на втором ярусе.',
      },
      {
        timecode: '00:00:21',
        speaker: 'ВРАЧ Л. МОРОЗОВА',
        visualTag: 'corridor',
        imageKey: 'medbay',
        caption:
          'По дороге оставили включённым коротковолновый приёмник. Пока тварь металась на шипение эфира, двое успели уйти к лестнице.',
      },
      {
        timecode: '00:00:38',
        speaker: 'ВРАЧ Л. МОРОЗОВА',
        visualTag: 'lab',
        imageKey: 'acoustic_chamber',
        caption:
          'На втором и третьем ярусах комнаты выглядят одинаково — без бумажной схемы [M] в темноте мгновенно теряешь направление.',
      },
      {
        timecode: '00:00:50',
        speaker: 'КОНЕЦ ЗАПИСИ',
        visualTag: 'static',
        imageKey: 'lockdown_bulkhead',
        caption:
          'Третий предохранитель электрики спустили на верхний этаж, чтобы его не залило при аварии насоса.',
      },
    ],
  },
  {
    id: 'tape_n2_4',
    chapterId: 2,
    number: 4,
    title: 'КАССЕТА №08 · ЛОЖНЫЙ ВЫХОД',
    date: '14.11.1989 · 06:15',
    durationLabel: '00:49',
    sectorHint: 'РЕАКТОРНАЯ · ЭТ.3',
    scenes: [
      {
        timecode: '00:00:03',
        speaker: 'КАМ-06 · РЕАКТОР',
        visualTag: 'anomaly',
        imageKey: 'reactor_breach',
        caption:
          'Аварийные лампы в реакторном зале бьют красным пульсом. При проходе Объекта-04 рядом с кабелями индикация сходит с ума.',
      },
      {
        timecode: '00:00:18',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'lockdown',
        imageKey: 'lockdown',
        caption:
          'Если увидите рябь на камерах и треск в наушниках — не тратьте время на оглядку. Гасите фонарь и ищите шкаф или обходной коридор.',
      },
      {
        timecode: '00:00:33',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'corridor',
        imageKey: 'corridor',
        caption:
          'Не думайте, что открытие южного гермошлюза сразу дарит спасение: коридор карантина ведёт прямо к выходному порогу.',
      },
      {
        timecode: '00:00:45',
        speaker: 'ЗАПИСЬ ОБРЫВАЕТСЯ',
        visualTag: 'static',
        imageKey: 'entity_hood',
        caption:
          'Оно догоняет у самой двери... Закрывайте створки за спиной быстрее, чем оно наберёт ход!',
      },
    ],
  },
];

/**
 * Night 3 («Верхние ярусы») — 4 unique cassettes about ceiling ambushes, locked wings, and dual keycards.
 */
const NIGHT_3_TAPES: readonly VideoTapeDef[] = [
  {
    id: 'tape_n3_1',
    chapterId: 3,
    number: 1,
    title: 'КАССЕТА №09 · ТЕНИ ПОД ПОТОЛКОМ',
    date: '15.11.1989 · 01:14',
    durationLabel: '00:57',
    sectorHint: 'СЕВ. ГАЛЕРЕЯ · ЭТ.3',
    scenes: [
      {
        timecode: '00:00:04',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'anomaly',
        imageKey: 'stairwell_drop',
        caption:
          'Новые кадры с верхних маршей. Объект-04 научился цепляться когтями за бетонные швы и заползать на трубы под самым потолком.',
      },
      {
        timecode: '00:00:20',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'corridor',
        imageKey: 'corridor_silhouette',
        caption:
          'Оно замирает в тёмных углах галерей или висит над проходом, поджидая шаги. Если луч фонаря выхватил глаза сверху — бегите назад, не заходите под него.',
      },
      {
        timecode: '00:00:36',
        speaker: 'ТЕХНИК П. ГРОМОВ',
        visualTag: 'lockdown',
        imageKey: 'archive_safe',
        caption:
          'С этого дня требуется двойной допуск: карта А из кодового сейфа в «Архиве» И карта Б из вытяжной вентиляции.',
      },
      {
        timecode: '00:00:51',
        speaker: 'ПОМЕХИ',
        visualTag: 'static',
        imageKey: 'entity_hood',
        caption:
          'Одну дверь в крыло снова заперли на висячий замок — ключ оставлен на соседнем этаже.',
      },
    ],
  },
  {
    id: 'tape_n3_2',
    chapterId: 3,
    number: 2,
    title: 'КАССЕТА №10 · АКУСТИЧЕСКАЯ ЛОВУШКА',
    date: '15.11.1989 · 02:02',
    durationLabel: '00:53',
    sectorHint: 'ЛАБОРАТОРИЯ · ЭТ.2',
    scenes: [
      {
        timecode: '00:00:05',
        speaker: 'АКУСТИК Д. ОРЛОВ',
        visualTag: 'lab',
        imageKey: 'acoustic_chamber',
        caption:
          'Частота 42 Гц усиливается всякий раз, когда вы вкручиваете новый предохранитель в главный щиток Диспетчерской.',
      },
      {
        timecode: '00:00:20',
        speaker: 'АКУСТИК Д. ОРЛОВ',
        visualTag: 'lab',
        imageKey: 'lab',
        caption:
          'Каждый установленный предохранитель будит агрессию Объекта: скорость шага и чуткость слуха заметно растут.',
      },
      {
        timecode: '00:00:35',
        speaker: 'АКУСТИК Д. ОРЛОВ',
        visualTag: 'corridor',
        imageKey: 'dispatch_console',
        caption:
          'Монтаж в щитке длится пять секунд и сильно шумит. Перед тем как подойти к щитку, отведите тварь радиоприёмником или бутылкой в дальний сектор.',
      },
      {
        timecode: '00:00:48',
        speaker: 'СИГНАЛ СОРВАН',
        visualTag: 'static',
        imageKey: 'lab_entity',
        caption:
          'Не носите стеклянные бутылки зря: бросок [Q] на пересечении коридоров выигрывает целых полминуты тишины!',
      },
    ],
  },
  {
    id: 'tape_n3_3',
    chapterId: 3,
    number: 3,
    title: 'КАССЕТА №11 · ПРОРЫВ В КОЛЛЕКТОРЕ',
    date: '15.11.1989 · 02:49',
    durationLabel: '00:55',
    sectorHint: 'КОЛЛЕКТОР · ЭТ.3',
    scenes: [
      {
        timecode: '00:00:04',
        speaker: 'ДЕЖУРНЫЙ А. ВОЛКОВ',
        visualTag: 'corridor',
        imageKey: 'collector_flood',
        caption:
          'В южном коллекторе лопнула труба. Вода по щиколотку глушит шаги хуже, чем сухой бетон — осторожнее на поворотах.',
      },
      {
        timecode: '00:00:19',
        speaker: 'ДЕЖУРНЫЙ А. ВОЛКОВ',
        visualTag: 'corridor',
        imageKey: 'vent_grate',
        caption:
          'Тварь начала простукивать вентиляционные заслонки. Дольше нескольких секунд сидеть в одном коробе рядом с ней смертельно опасно.',
      },
      {
        timecode: '00:00:37',
        speaker: 'ДЕЖУРНЫЙ А. ВОЛКОВ',
        visualTag: 'corridor',
        imageKey: 'medbay',
        caption:
          'Энергетик «Заряд-4» спас нам смену на подъёме: выносливость держится вдвое дольше, а бутерброд быстро восстанавливает силы после рывка.',
      },
      {
        timecode: '00:00:50',
        speaker: 'ОБРЫВ ПЛЁНКИ',
        visualTag: 'static',
        imageKey: 'reactor_breach',
        caption:
          '[ТРЕСК] Она спрыгнула с трубы прямо передо мной! Бросаю камеру в шлюз—',
      },
    ],
  },
  {
    id: 'tape_n3_4',
    chapterId: 3,
    number: 4,
    title: 'КАССЕТА №12 · ПОСЛЕДНЯЯ СВОДКА',
    date: '15.11.1989 · 03:30',
    durationLabel: '00:50',
    sectorHint: 'ГЕРМОШЛЮЗ · ЭТ.1',
    scenes: [
      {
        timecode: '00:00:05',
        speaker: 'ПОСТ ОХРАНЫ',
        visualTag: 'lockdown',
        imageKey: 'lockdown_bulkhead',
        caption:
          'Надежда только на ночную смену приёма. Все три этажа вскрыты, но карты и запасные предохранители ещё на местах.',
      },
      {
        timecode: '00:00:19',
        speaker: 'ПОСТ ОХРАНЫ',
        visualTag: 'corridor',
        imageKey: 'corridor',
        caption:
          'Если шкаф заскрежетал снаружи — это проверка укрытия. Задержите дыхание и не шевелите дверцей, пока шаги не уйдут на другой ярус.',
      },
      {
        timecode: '00:00:34',
        speaker: 'ПОСТ ОХРАНЫ',
        visualTag: 'lockdown',
        imageKey: 'reactor',
        caption:
          'В щитке нужно 4 предохранителя и обе карты допуска. После поворота рубильника сирена поднимет объект прямо с верхнего этажа.',
      },
      {
        timecode: '00:00:46',
        speaker: 'КОНЕЦ КАССЕТЫ',
        visualTag: 'static',
        imageKey: 'entity_face',
        caption:
          'После тревоги не идите пешком. До южного шлюза остаётся рывок на пределе сил.',
      },
    ],
  },
];

/**
 * Night 4 («Изоляция (Кошмар)») — 4 unique cassettes covering the final 6-fuse protocol and near-miss escape.
 */
const NIGHT_4_TAPES: readonly VideoTapeDef[] = [
  {
    id: 'tape_n4_1',
    chapterId: 4,
    number: 1,
    title: 'КАССЕТА №13 · ПРОТОКОЛ «КОШМАР»',
    date: '16.11.1989 · 00:08',
    durationLabel: '00:59',
    sectorHint: 'АРХИВ · ЭТ.2',
    scenes: [
      {
        timecode: '00:00:04',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'lab',
        imageKey: 'archive_safe',
        caption:
          'Финальный протокол изоляции Корпуса-4. Потребление южного гермошлюза выросло: требуется все шесть силовых предохранителей с трёх ярусов.',
      },
      {
        timecode: '00:00:19',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'anomaly',
        imageKey: 'lab_entity',
        caption:
          'Объект-04 больше не тратит время на долгие паузы. Его реакция мгновенна — даже луч фонаря с дальнего конца галереи вызывает погоню.',
      },
      {
        timecode: '00:00:36',
        speaker: 'С.Н.С. Е. СОРОКИНА',
        visualTag: 'corridor',
        imageKey: 'medbay_wreckage',
        caption:
          'Любой громкий звук — хлопок двери, бег по бетону, вскрытие ящика — слышен на соседнем этаже. Двигайтесь в полуприседе [C], как только сближаетесь.',
      },
      {
        timecode: '00:00:52',
        speaker: 'ЗАПИСЬ ПРЕРВАНА',
        visualTag: 'static',
        imageKey: 'entity_face',
        caption:
          'Двойное заклинание: 6 цепей в щитке, две карты, и никакой гарантии, что коридор за спиной будет чист.',
      },
    ],
  },
  {
    id: 'tape_n4_2',
    chapterId: 4,
    number: 2,
    title: 'КАССЕТА №14 · ОБВАЛ РЕАКТОРА',
    date: '16.11.1989 · 01:19',
    durationLabel: '00:54',
    sectorHint: 'РЕАКТОРНАЯ · ЭТ.3',
    scenes: [
      {
        timecode: '00:00:05',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'anomaly',
        imageKey: 'reactor_breach',
        caption:
          'Реакторный контур перешёл на аварийный минимум. Все четыре крыла третьего этажа теперь обесточены, видны только красные маяки.',
      },
      {
        timecode: '00:00:21',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'corridor',
        imageKey: 'reactor',
        caption:
          'Монтаж каждого предохранителя занимает семь секунд — семь секунд открытого шума в центре бункера.',
      },
      {
        timecode: '00:00:36',
        speaker: 'ИНЖЕНЕР В. КРАВЦОВ',
        visualTag: 'corridor',
        imageKey: 'dispatch_console',
        caption:
          'Я оставил приёмник и ТВ в рабочих секторах. Перед тем как вкрутить последний предохранитель, обязательно запустите приманку в другом крыле.',
      },
      {
        timecode: '00:00:49',
        speaker: 'ПОТЕРЯ КАДРА',
        visualTag: 'static',
        imageKey: 'corridor_silhouette',
        caption:
          'Оно ждёт внизу у Диспетчерской, если вы поднимаетесь и спускаетесь одной и той же лестницей.',
      },
    ],
  },
  {
    id: 'tape_n4_3',
    chapterId: 4,
    number: 3,
    title: 'КАССЕТА №15 · ГОЛОС НА 42 ГЦ',
    date: '16.11.1989 · 02:41',
    durationLabel: '00:58',
    sectorHint: 'ЛАБОРАТОРИЯ · ЭТ.1',
    scenes: [
      {
        timecode: '00:00:06',
        speaker: 'АКУСТИК Д. ОРЛОВ',
        visualTag: 'lab',
        imageKey: 'acoustic_chamber',
        caption:
          'Магнитофон в камере №4 записал сам себя в пустом зале. Резонанс повторяет наши имена и шаги спустя часы после смены.',
      },
      {
        timecode: '00:00:22',
        speaker: 'АКУСТИК Д. ОРЛОВ',
        visualTag: 'anomaly',
        imageKey: 'stairwell_drop',
        caption:
          'Если видите ложный силуэт, который исчезает за поворотом со свистом — не паникуйте. Это галлюцинация от перегруза 42 Гц, она не смертельна.',
      },
      {
        timecode: '00:00:38',
        speaker: 'АКУСТИК Д. ОРЛОВ',
        visualTag: 'corridor',
        imageKey: 'vent_grate',
        caption:
          'Настоящую тварь выдают реальная дрожь ламп, тяжёлый хрип и скрип когтей о сталь вентиляции.',
      },
      {
        timecode: '00:00:53',
        speaker: 'КОНЕЦ ПЛЁНКИ',
        visualTag: 'static',
        imageKey: 'entity_hood',
        caption:
          'Храните одну батарейку и энергетик до самого финального рывка. В темноте без фонаря на шлюз не успеть.',
      },
    ],
  },
  {
    id: 'tape_n4_4',
    chapterId: 4,
    number: 4,
    title: 'КАССЕТА №16 · ВЫХОД ИЗ КАРАНТИНА',
    date: '16.11.1989 · 03:55',
    durationLabel: '00:52',
    sectorHint: 'ЮЖНЫЙ ШЛЮЗ · ЭТ.1',
    scenes: [
      {
        timecode: '00:00:04',
        speaker: 'КРАВЦОВ · ПОСЛЕДНЯЯ ЗАПИСЬ',
        visualTag: 'lockdown',
        imageKey: 'lockdown_bulkhead',
        caption:
          'Если эта лента у вас в руках — вы дожили до четвёртой ночи. За южным шлюзом только ночная лестница наружу и тишина.',
      },
      {
        timecode: '00:00:19',
        speaker: 'КРАВЦОВ · ПОСЛЕДНЯЯ ЗАПИСЬ',
        visualTag: 'lockdown',
        imageKey: 'lockdown',
        caption:
          'При открытии внешних створок реле даёт краткий импульс по всему коридору карантина. Объект бросится в последний прорыв.',
      },
      {
        timecode: '00:00:35',
        speaker: 'КРАВЦОВ · ПОСЛЕДНЯЯ ЗАПИСЬ',
        visualTag: 'corridor',
        imageKey: 'collector_flood',
        caption:
          'Не оглядывайтесь, пока не переступите внешний порог. На границе бетона и воздуха его когти не достанут.',
      },
      {
        timecode: '00:00:48',
        speaker: 'ТИШИНА В ЭФИРЕ',
        visualTag: 'static',
        imageKey: 'medbay',
        caption:
          'Корпус-4 должен быть запечатан навсегда. Уходите. [КОНЕЦ АРХИВА]',
      },
    ],
  },
];

export const VIDEO_TAPES_BY_CHAPTER: Record<ChapterId, readonly VideoTapeDef[]> = {
  1: VIDEO_TAPES,
  2: NIGHT_2_TAPES,
  3: NIGHT_3_TAPES,
  4: NIGHT_4_TAPES,
};

export const ALL_VIDEO_TAPES: readonly VideoTapeDef[] = [
  ...VIDEO_TAPES,
  ...NIGHT_2_TAPES,
  ...NIGHT_3_TAPES,
  ...NIGHT_4_TAPES,
];

export function getVideoTapesForChapter(chapter: ChapterId = 1): readonly VideoTapeDef[] {
  return VIDEO_TAPES_BY_CHAPTER[chapter] ?? VIDEO_TAPES;
}

export function getVideoTapeById(id: string): VideoTapeDef | undefined {
  return ALL_VIDEO_TAPES.find((t) => t.id === id);
}
