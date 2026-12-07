# Мануал по заполнению `data/plan.json` и обновлению через Git

Документ для автоматизации и ручного обновления карты распределения городов **Frozen Era (Сервер #43)** без использования `curl` и веб-интерфейса.

---

## 1. Как работает обновление карты

- Все данные распределения хранятся в одном файле репозитория: `data/plan.json`.
- При изменении **только** `data/plan.json` GitHub Actions **не пересобирает** сайт (в `.github/workflows/deploy.yml` настроено `paths-ignore: ['data/plan.json']`).
- Главная страница (`https://punkyopt-cpu.github.io/last-asylum-map/`) сама проверяет хеш (`ETag`/`SHA`) файла раз в 30 секунд и автоматически обновляет карту у всех игроков.

---

## 2. Полная структура `data/plan.json` (версия 3)

```json
{
    "version": 3,
    "title": "Сервер #43 — Распределение городов (Frozen Era)",
    "eraName": "Frozen Era (Snow Realm)",
    "updatedAt": "2026-12-07T19:00:00.000Z",
    "activeDate": "2026-12-08",
    "days": [
        {
            "date": "2026-12-07",
            "label": "День 1 · Старт",
            "assignments": {
                "lv1-c1-r2": "ally-6",
                "lv2-c2-r2": "ally-6"
            },
            "notes": {
                "lv2-c2-r2": "Берём первым ралли"
            },
            "capturePlan": {
                "lv1-c1-r2": {
                    "order": 1,
                    "event": "18:00 МСК · Открытие зоны Lv.1"
                },
                "lv2-c2-r2": {
                    "order": 2,
                    "event": "20:00 МСК · Переход на Lv.2"
                }
            }
        },
        {
            "date": "2026-12-08",
            "label": "День 2 · Перезахват",
            "assignments": {
                "lv1-c1-r2": "ally-6",
                "lv2-c2-r2": "ally-1"
            },
            "notes": {},
            "capturePlan": {
                "lv2-c2-r2": {
                    "order": 1,
                    "event": "19:00 МСК · Передача MMP"
                }
            }
        }
    ],
    "nodeOverrides": {
        "royal-city": {
            "name": "Королевский город",
            "production": "+300 Кристаллов/ч · Контроль сервера",
            "requiredResistance": "18 000 RES"
        }
    },
    "underlay": {
        "imageDataUrl": null,
        "opacity": 0.75,
        "scale": 1,
        "offsetX": 0,
        "offsetY": 0
    }
}
```

### Описание полей

| Поле | Обязательно | Формат / Описание |
| :--- | :--- | :--- |
| `version` | Да | Всегда число `3` (старые `1` и `2` автоматически мигрируются при чтении). |
| `title` | Да | Заголовок плана на карте и в легенде PNG. |
| `eraName` | Да | Название сезона (например, `"Frozen Era (Snow Realm)"`). |
| `updatedAt` | Да | Время обновления в ISO 8601 (`YYYY-MM-DDTHH:mm:ss.sssZ`). |
| `activeDate` | Да | Дата дня по умолчанию (`YYYY-MM-DD`), **обязательно должна существовать** в `days`. |
| `days` | Да | Непустой массив дней (отсортированный по дате, **без дубликатов `date`**). |
| `days[].date` | Да | Уникальная дата дня в формате `YYYY-MM-DD`. |
| `days[].label` | Да | Короткое название этапа (отображается в переключателе дней). |
| `days[].assignments` | Да | Словарь `{ "<nodeId>": "<allianceId>" }`. Свободные города в объект **не добавляются**. |
| `days[].notes` | Да | Словарь заметок `{ "<nodeId>": "текст" }`. |
| `days[].capturePlan` | Нет | Словарь графика захватов `{ "<nodeId>": { "order": 1..999, "event": "текст" } }`. Цифра рисуется в кружке цвета альянса на карте, текст `event` — в тултипе. |
| `nodeOverrides` | Нет | Общие для всех дней правки названия (`name`), бафа (`production`) и сопротивления (`requiredResistance`) по `nodeId`. |
| `underlay` | Нет | Настройки подложки-скриншота (для автоматизации оставляйте `imageDataUrl: null`). |

---

## 3. Справочник ID альянсов (`allianceId`, Топ-15 Сервера #43)

Используйте **строго эти ID** в `assignments`:

| `allianceId` | Ранг | Тег | Название |
| :--- | :--- | :--- | :--- |
| `ally-1` | 1 | `[MMP]` | ГРУППИРОВКА |
| `ally-2` | 2 | `[GOP]` | STOP-idi-SUDA |
| `ally-3` | 3 | `[UPS]` | Legends-UP |
| `ally-4` | 4 | `[Hits]` | Silence |
| `ally-5` | 5 | `[END]` | Enigма |
| `ally-6` | 6 | `[MTP]` | MadHouse |
| `ally-7` | 7 | `[Defi]` | Инквизиция |
| `ally-8` | 8 | `[BeAr]` | «СССР» |
| `ally-9` | 9 | `[4yma]` | ЧумныеДоктора |
| `ally-10` | 10 | `[RuS]` | Сибирь |
| `ally-11` | 11 | `[ZCR0]` | Zona Cero |
| `ally-12` | 12 | `[wars]` | spartans |
| `ally-13` | 13 | `[ИоН]` | Орион |
| `ally-14` | 14 | `[Thor]` | ВолчьяСтая |
| `ally-15` | 15 | `[KIL]` | Re:Born |

---

## 4. Как формируются ID городов (`nodeId`, сетка `13 × 13`)

Карта — это квадратная сетка из **13 колонок (`c1..c13`, слева направо)** и **13 строк (`r1..r13`, сверху вниз)**:

- Центральная клетка (`c7`, `r7`) имеет фиксированный ID: **`royal-city`** (Королевский город).
- Все остальные 168 клеток имеют шаблон:
  ```text
  lv<LEVEL>-c<COL>-r<ROW>
  ```
  где:
  - `COL` — номер колонки от `1` до `13` (слева направо);
  - `ROW` — номер строки от `1` до `13` (сверху вниз);
  - `LEVEL = 7 - max(|COL - 7|, |ROW - 7|)` — уровень пояса от `1` (внешний край) до `6` (вокруг Королевского города).

**Примеры:**
- Левый верхний угол (`col=1, row=1`): `lv1-c1-r1`
- Клетка `Lv.2` (`col=2, row=2`): `lv2-c2-r2`
- Клетка `Lv.6` над Королевским городом (`col=7, row=6`): `lv6-c7-r6`
- Центр (`col=7, row=7`): `royal-city`

---

## 5. Правила верификации (чтобы фронт не отклонял файл)

При импорте и перед публикацией выполняется строгая проверка (`validatePlanSnapshot`):
1. `version` равен `3`, `days` — непустой массив.
2. Все `days[].date` в формате `YYYY-MM-DD` и **не повторяются** (дубликаты дат запрещены).
3. `activeDate` обязан совпадать с одной из дат в `days`.
4. Все ключи `nodeId` в `assignments`, `notes`, `capturePlan`, `nodeOverrides` должны существовать в сетке `13 × 13`.
5. Все значения `allianceId` в `assignments` должны быть из диапазона `ally-1` .. `ally-15`.
6. В `capturePlan` поле `order` — целое число от `1` до `999`.
7. Общий размер файла не превышает `1.8 МБ`.

> **Совет для автоматизации:** чтобы увидеть diff (было/стало и перезахват `A → B`), просто добавляйте в массив `days` новый объект со следующей датой (`YYYY-MM-DD`) и обновляйте `activeDate` на эту дату, не удаляя предыдущие дни.

---

## 6. Пошаговая инструкция по обновлению `data/plan.json` через Git (без `curl`)

### Шаг 1. Разовая настройка на машине/сервере автоматизации

Клонируйте репозиторий один раз:

```bash
git clone https://github.com/punkyopt-cpu/last-asylum-map.git
cd last-asylum-map
```

- `git clone <URL>` — скачивает репозиторий в локальную папку `last-asylum-map`.
- `cd last-asylum-map` — переход в каталог репозитория.

Если автоматизация будет пушить в неинтерактивном режиме (бот / cron / скрипт), один раз задайте remote с Fine-grained токеном (права `Contents: Read and write` только на `last-asylum-map`) или SSH-ключом:

```bash
git config user.name "map-bot"
git config user.email "map-bot@users.noreply.github.com"
```

- `git config user.name` / `user.email` — задаёт имя и email автора автоматических коммитов внутри этого репозитория.

### Шаг 2. Обновление и отправка `data/plan.json` (цикл автоматизации)

Каждый раз, когда скрипт сгенерировал новый файл и перезаписал `data/plan.json`, выполните 4 команды:

```bash
git pull --rebase origin main
git add data/plan.json
git commit -m "chore(карта): обновить plan.json"
git push origin main
```

Пояснение каждой команды:
1. `git pull --rebase origin main` — забирает свежие изменения из удалённой ветки `main` перед отправкой, чтобы избежать конфликтов, если кто-то правил карту через `/#/change` (если автоматизация перезаписывает `data/plan.json` целиком, делайте `git pull --rebase origin main` **до** записи нового файла!).
2. `git add data/plan.json` — добавляет в индекс Git **только** файл с планом, не затрагивая код фронтенда.
3. `git commit -m "chore(карта): обновить plan.json"` — фиксирует изменение в локальной истории Git с сообщением `-m` в формате Conventional Commits.
4. `git push origin main` — отправляет коммит в ветку `main` на GitHub.

### Рекомендуемый порядок в скрипте автоматизации (PowerShell / Bash)

```bash
cd /path/to/last-asylum-map
git pull --rebase origin main
# 1) Здесь ваш скрипт записывает новый JSON в data/plan.json
# 2) Проверяем, что файл действительно изменился, и пушим:
git diff --quiet data/plan.json || (
  git add data/plan.json &&
  git commit -m "chore(карта): обновить расписание $(date +%F)" &&
  git push origin main
)
```

Пояснение проверки `git diff --quiet data/plan.json || (...)`:
- `git diff --quiet data/plan.json` — проверяет, изменился ли файл `data/plan.json` (возвращает код `0`, если изменений нет, и `1`, если файл обновился; флаг `--quiet` подавляет вывод текста diff).
- `|| (...)` — выполняет коммит и пуш только если файл действительно изменился (иначе скрипт спокойно завершается без ошибки пустого коммита).
- `$(date +%F)` — подставляет текущую дату в формате `YYYY-MM-DD`.

---

## 7. Файл-спецификация городов `data/cities.json`

Чтобы массово прописать реальные названия, бафы, типы и сопротивление всех 169 городов без правок через GUI, редактируйте файл **`data/cities.json`**:

```json
{
    "version": 1,
    "cities": [
        {
            "id": "lv6-c7-r6",
            "level": 6,
            "sector": "N",
            "coords": "500:423",
            "kind": "city",
            "name": "Северный Цитадель",
            "production": "+120 Кристаллов/ч · Обогрев VI +18%",
            "requiredResistance": "15 000 RES",
            "fireCrystalsPerHour": 120
        }
    ]
}
```

- Поля `level`, `sector`, `coords` — справочные (для удобства поиска нужной клетки при редактировании).
- Приложение автоматически применяет из `data/cities.json` поля `kind` (`"city"` | `"stronghold"` | `"royal_city"`), `name`, `production`, `requiredResistance`, `fireCrystalsPerHour`.
- `data/cities.json` также добавлен в `paths-ignore` — пушить его можно так же отдельно (`git add data/cities.json && git commit ... && git push`), сайт подтянет обновлённые характеристики сразу без пересборки.

