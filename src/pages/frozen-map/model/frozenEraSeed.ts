import {formatResistance, STRONGHOLD_RESISTANCE_BY_LEVEL} from './captureRules'
import type {Alliance, MapNode, MapNodeKind, MapNodeLevel, MapSector} from './types'

const SECTOR_LABELS: Record<MapSector, string> = {
    N: 'Север',
    NE: 'Северо-Восток',
    E: 'Восток',
    SE: 'Юго-Восток',
    S: 'Юг',
    SW: 'Юго-Запад',
    W: 'Запад',
    NW: 'Северо-Запад',
    CENTER: 'Центр',
}

/**
 * Фиксированный список Топ-15 альянсов сервера #43.
 */
export const TOP_15_ALLIANCES: readonly Alliance[] = [
    {id: 'ally-1', rank: 1, tag: 'MMP', name: 'ГРУППИРОВКА', color: '#ef4444'},
    {id: 'ally-2', rank: 2, tag: 'GOP', name: 'STOP-idi-SUDA', color: '#f97316'},
    {id: 'ally-3', rank: 3, tag: 'UPS', name: 'Legends-UP', color: '#eab308'},
    {id: 'ally-4', rank: 4, tag: 'Hits', name: 'Silence', color: '#22c55e'},
    {id: 'ally-5', rank: 5, tag: 'END', name: 'Enigма', color: '#14b8a6'},
    {id: 'ally-6', rank: 6, tag: 'MTP', name: 'MadHouse', color: '#06b6d4'},
    {id: 'ally-7', rank: 7, tag: 'Defi', name: 'Инквизиция', color: '#3b82f6'},
    {id: 'ally-8', rank: 8, tag: 'BeAr', name: '«СССР»', color: '#dc2626'},
    {id: 'ally-9', rank: 9, tag: '4yma', name: 'ЧумныеДоктора', color: '#84cc16'},
    {id: 'ally-10', rank: 10, tag: 'RuS', name: 'Сибирь', color: '#38bdf8'},
    {id: 'ally-11', rank: 11, tag: 'ZCR0', name: 'Zona Cero', color: '#a855f7'},
    {id: 'ally-12', rank: 12, tag: 'wars', name: 'spartans', color: '#ec4899'},
    {id: 'ally-13', rank: 13, tag: 'ИоН', name: 'Орион', color: '#6366f1'},
    {id: 'ally-14', rank: 14, tag: 'Thor', name: 'ВолчьяСтая', color: '#f59e0b'},
    {id: 'ally-15', rank: 15, tag: 'KIL', name: 'Re:Born', color: '#10b981'},
]

interface LevelSpec {
    fireCrystalsPerHour: number
    requiredResistance: string
}

/**
 * Размер квадратной сетки Frozen Era: 13×13 = 169 квадратных территорий
 * (1 центр RC + 8 Lv.6 + 16 Lv.5 + 24 Lv.4 + 32 Lv.3 + 40 Lv.2 + 48 Lv.1).
 */
export const FROZEN_GRID_SIZE = 13
const GRID_CENTER = 6

const LEVEL_SPECS: Record<Exclude<MapNodeLevel, 7>, LevelSpec> = {
    6: {
        fireCrystalsPerHour: 120,
        requiredResistance: formatResistance(STRONGHOLD_RESISTANCE_BY_LEVEL[6]),
    },
    5: {
        fireCrystalsPerHour: 80,
        requiredResistance: formatResistance(STRONGHOLD_RESISTANCE_BY_LEVEL[5]),
    },
    4: {
        fireCrystalsPerHour: 55,
        requiredResistance: formatResistance(STRONGHOLD_RESISTANCE_BY_LEVEL[4]),
    },
    3: {
        fireCrystalsPerHour: 35,
        requiredResistance: formatResistance(STRONGHOLD_RESISTANCE_BY_LEVEL[3]),
    },
    2: {
        fireCrystalsPerHour: 20,
        requiredResistance: formatResistance(STRONGHOLD_RESISTANCE_BY_LEVEL[2]),
    },
    1: {
        fireCrystalsPerHour: 10,
        requiredResistance: formatResistance(STRONGHOLD_RESISTANCE_BY_LEVEL[1]),
    },
}

const CITY_NAME_PREFIXES = [
    'Ледяной',
    'Северный',
    'Мёрзлый',
    'Кристальный',
    'Стальной',
    'Снежный',
    'Вьюжный',
    'Багряный',
    'Теневой',
    'Полярный',
    'Сумрачный',
    'Гранитный',
] as const

const CITY_NAME_NOUNS = [
    'Бастион',
    'Цитадель',
    'Оплот',
    'Форт',
    'Приют',
    'Узел',
    'Рубеж',
    'Аванпост',
] as const

const STRONGHOLD_NAME_NOUNS = ['Бункер', 'Редут', 'Шахта', 'Застава', 'Пост', 'Арсенал'] as const

const CITY_BUFFS = [
    'Обогрев · +Дерево',
    'Обогрев · +Зерно',
    'Обогрев · +Сталь',
    'Обогрев · +Нефть',
    'Обогрев · +Скорость марша',
    'Обогрев · +Скорость стройки',
] as const

const STRONGHOLD_BUFFS = [
    'Добыча угля · +Атака войск',
    'Добыча угля · +Защита войск',
    'Добыча угля · +ОЗ отряда',
    'Добыча угля · +Скорость сбора',
] as const

const CENTER = 500

/**
 * Возвращает человекочитаемое название сектора карты.
 */
export function getSectorLabel(sector: MapSector): string {
    return SECTOR_LABELS[sector]
}

function clampCoord(value: number): number {
    return Math.max(1, Math.min(999, Math.round(value)))
}

function detectSector(x: number, y: number): MapSector {
    const dx = x - CENTER
    const dy = y - CENTER
    if (dx === 0 && dy === 0) return 'CENTER'
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI
    if (angle >= -112.5 && angle < -67.5) return 'N'
    if (angle >= -67.5 && angle < -22.5) return 'NE'
    if (angle >= -22.5 && angle < 22.5) return 'E'
    if (angle >= 22.5 && angle < 67.5) return 'SE'
    if (angle >= 67.5 && angle < 112.5) return 'S'
    if (angle >= 112.5 && angle < 157.5) return 'SW'
    if (angle >= -157.5 && angle < -112.5) return 'NW'
    return 'W'
}

function formatSquarePolygon(col: number, row: number, cellSize: number): string {
    const x0 = col * cellSize
    const y0 = row * cellSize
    const x1 = (col + 1) * cellSize
    const y1 = (row + 1) * cellSize
    return `${x0.toFixed(1)},${y0.toFixed(1)} ${x1.toFixed(1)},${y0.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)} ${x0.toFixed(1)},${y1.toFixed(1)}`
}

/**
 * Генерирует квадратную карту Frozen Era (Snow Realm) в виде строгой сетки 13×13
 * одинаковых квадратных территорий (1 Королевский город в центре + 168 городов и постов Lv.1–Lv.6)
 * с ортогональными связями между соседними квадратами.
 */
export function buildFrozenEraNodes(): MapNode[] {
    const nodes: MapNode[] = []
    const byCell = new Map<string, MapNode>()
    const cellSize = 1000 / FROZEN_GRID_SIZE
    const indexByLevel = new Map<number, number>()

    for (let row = 0; row < FROZEN_GRID_SIZE; row++) {
        for (let col = 0; col < FROZEN_GRID_SIZE; col++) {
            const ring = Math.max(Math.abs(col - GRID_CENTER), Math.abs(row - GRID_CENTER))
            const x = clampCoord((col + 0.5) * cellSize)
            const y = clampCoord((row + 0.5) * cellSize)
            const territoryPolygon = formatSquarePolygon(col, row, cellSize)

            if (ring === 0) {
                const royal: MapNode = {
                    id: 'royal-city',
                    name: 'Королевский город',
                    kind: 'royal_city',
                    level: 7,
                    sector: 'CENTER',
                    x: CENTER,
                    y: CENTER,
                    territoryPolygon,
                    production: '+300 Кристаллов/ч · Контроль сервера',
                    bonusLabel: 'Максимальный обогрев +100% · Атака/Защита альянса +15%',
                    requiredResistance: 'Без сопротивления (нужен Lv.6)',
                    fireCrystalsPerHour: 300,
                    neighbors: [],
                }
                nodes.push(royal)
                byCell.set(`${col}:${row}`, royal)
                continue
            }

            const level = (7 - ring) as Exclude<MapNodeLevel, 7>
            const spec = LEVEL_SPECS[level]
            const idx = (indexByLevel.get(level) ?? 0) + 1
            indexByLevel.set(level, idx)

            const kind: MapNodeKind =
                level === 6 ? 'city' : (row + col) % 2 === 0 ? 'city' : 'stronghold'

            const prefix = CITY_NAME_PREFIXES[(idx + level * 3) % CITY_NAME_PREFIXES.length]
            const noun =
                kind === 'city'
                    ? CITY_NAME_NOUNS[(idx + level) % CITY_NAME_NOUNS.length]
                    : STRONGHOLD_NAME_NOUNS[(idx + level) % STRONGHOLD_NAME_NOUNS.length]

            const crystals =
                kind === 'city'
                    ? spec.fireCrystalsPerHour
                    : Math.round(spec.fireCrystalsPerHour * 0.5)
            const buffText =
                kind === 'city'
                    ? CITY_BUFFS[(idx + level) % CITY_BUFFS.length]
                    : STRONGHOLD_BUFFS[(idx + level) % STRONGHOLD_BUFFS.length]

            const buffPct = level * 3
            const production = `+${crystals} Кристаллов/ч · ${buffText} +${buffPct}%`

            const node: MapNode = {
                id: `lv${level}-c${col + 1}-r${row + 1}`,
                name: `${prefix} ${noun} #${idx}`,
                kind,
                level,
                sector: detectSector(x, y),
                x,
                y,
                territoryPolygon,
                production,
                bonusLabel:
                    level === 6 ? `${production} · Доступ к Королевскому городу` : production,
                requiredResistance:
                    kind === 'stronghold' ? spec.requiredResistance : 'Без сопротивления',
                fireCrystalsPerHour: crystals,
                neighbors: [],
            }

            nodes.push(node)
            byCell.set(`${col}:${row}`, node)
        }
    }

    // Ортогональные связи (верх, низ, лево, право) между соседними квадратами
    const dirs: readonly [number, number][] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ]

    for (let row = 0; row < FROZEN_GRID_SIZE; row++) {
        for (let col = 0; col < FROZEN_GRID_SIZE; col++) {
            const current = byCell.get(`${col}:${row}`)
            if (!current) continue
            for (const [dc, dr] of dirs) {
                const neighbor = byCell.get(`${col + dc}:${row + dr}`)
                if (neighbor && !current.neighbors.includes(neighbor.id)) {
                    current.neighbors.push(neighbor.id)
                }
            }
        }
    }

    return nodes
}

/**
 * Кэшированный детерминированный список всех 169 квадратных территорий Frozen Era.
 */
export const FROZEN_ERA_NODES: readonly MapNode[] = buildFrozenEraNodes()
