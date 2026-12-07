import type {MapNode, MapNodeKind} from './types'

/**
 * Таблица сопротивления Пылающей печи по уровням (1–30):
 * 1–5: шаг +100 (100..500)
 * 6–15: шаг +250 (750..3000)
 * 16–20: шаг +400 (3400..5000)
 * 21–29: шаг +500 (5500..9500)
 * 30: 10250
 */
export const FURNACE_RESISTANCE_BY_LEVEL: Readonly<Record<number, number>> = {
    1: 100,
    2: 200,
    3: 300,
    4: 400,
    5: 500,
    6: 750,
    7: 1000,
    8: 1250,
    9: 1500,
    10: 1750,
    11: 2000,
    12: 2250,
    13: 2500,
    14: 2750,
    15: 3000,
    16: 3400,
    17: 3800,
    18: 4200,
    19: 4600,
    20: 5000,
    21: 5500,
    22: 6000,
    23: 6500,
    24: 7000,
    25: 7500,
    26: 8000,
    27: 8500,
    28: 9000,
    29: 9500,
    30: 10250,
}

/**
 * Требуемое сопротивление для раскопок цитаделей (Strongholds) по уровням 1–6.
 */
export const STRONGHOLD_RESISTANCE_BY_LEVEL: Readonly<Record<number, number>> = {
    1: 4000,
    2: 6000,
    3: 8000,
    4: 9500,
    5: 10000,
    6: 10500,
}

export interface FurnaceRequirementInfo {
    /** Числовое значение сопротивления (0 — сопротивление не требуется) */
    requiredRes: number
    /** Минимальный уровень печи (1..30) для чистого пробития, либо null если печь не требуется */
    minFurnaceLevel: number | null
    /** Сопротивление, которое даёт указанный уровень печи */
    furnaceRes: number | null
    /** Сколько не хватает даже при печи 30 ур. (0, если печь покрывает требование) */
    deficitAtMaxFurnace: number
    /** Минимальный порог сопротивления для попытки с большими потерями (requiredRes - 250) */
    riskyMinRes: number | null
    /** Минимальный уровень печи (1..30), попадающий в окно -250 RES (если есть) */
    riskyFurnaceLevel: number | null
    /** Краткая человекочитаемая подсказка для UI */
    label: string
    /** Подсказка про окно -250 RES с большими потерями */
    riskyLabel: string | null
}

/**
 * Форматирует числовое сопротивление в читаемую строку (например, `9 500 RES`).
 */
export function formatResistance(value: number): string {
    return `${value.toLocaleString('ru-RU')} RES`
}

/**
 * Извлекает числовое значение сопротивления из текстовой строки
 * (поддерживает форматы `9500`, `9 500 RES`, `10.5к`, `10,5k`, `Без сопротивления`).
 */
export function parseResistanceValue(raw: string): number {
    const normalized = raw.trim().toLowerCase()
    if (!normalized || normalized.includes('без сопротив')) return 0

    const kMatch = /(\d+(?:[.,]\d+)?)\s*[кk]/i.exec(normalized)
    if (kMatch) {
        const num = Number(kMatch[1].replace(',', '.'))
        return Number.isFinite(num) ? Math.round(num * 1000) : 0
    }

    const digitsMatch = /(\d[\d\s]*)/.exec(normalized)
    if (digitsMatch) {
        const num = Number(digitsMatch[1].replace(/\s+/g, ''))
        return Number.isFinite(num) ? num : 0
    }

    return 0
}

/**
 * Вычисляет минимальный уровень Пылающей печи (1–30), необходимый для пробития
 * сопротивления раскопки цитадели или города.
 */
export function getFurnaceRequirement(
    kind: MapNodeKind,
    requiredResistanceText: string,
): FurnaceRequirementInfo {
    const requiredRes = parseResistanceValue(requiredResistanceText)

    if (
        requiredRes <= 0 ||
        (kind === 'city' && requiredResistanceText.toLowerCase().includes('без'))
    ) {
        return {
            requiredRes: 0,
            minFurnaceLevel: null,
            furnaceRes: null,
            deficitAtMaxFurnace: 0,
            riskyMinRes: null,
            riskyFurnaceLevel: null,
            label: 'Печь не требуется (без сопротивления)',
            riskyLabel: null,
        }
    }

    const riskyMinRes = Math.max(0, requiredRes - 250)
    let riskyFurnaceLevel: number | null = null
    for (let level = 1; level <= 30; level++) {
        const res = FURNACE_RESISTANCE_BY_LEVEL[level]
        if (res >= riskyMinRes && res < requiredRes) {
            riskyFurnaceLevel = level
            break
        }
    }

    const riskyLabel = riskyFurnaceLevel
        ? `От ${riskyMinRes.toLocaleString('ru-RU')} RES (печь ${riskyFurnaceLevel} ур. · ${FURNACE_RESISTANCE_BY_LEVEL[riskyFurnaceLevel].toLocaleString('ru-RU')}): можно пробовать, но с большими потерями`
        : `При сопротивлении от ${riskyMinRes.toLocaleString('ru-RU')} RES (−250 от босса) можно пробовать, но с большими потерями`

    for (let level = 1; level <= 30; level++) {
        const res = FURNACE_RESISTANCE_BY_LEVEL[level]
        if (res >= requiredRes) {
            return {
                requiredRes,
                minFurnaceLevel: level,
                furnaceRes: res,
                deficitAtMaxFurnace: 0,
                riskyMinRes,
                riskyFurnaceLevel,
                label: `Печь ${level}+ ур. (${res.toLocaleString('ru-RU')} RES)`,
                riskyLabel,
            }
        }
    }

    const maxRes = FURNACE_RESISTANCE_BY_LEVEL[30]
    const deficit = requiredRes - maxRes
    return {
        requiredRes,
        minFurnaceLevel: 30,
        furnaceRes: maxRes,
        deficitAtMaxFurnace: deficit,
        riskyMinRes,
        riskyFurnaceLevel,
        label: `Печь 30 ур. (${maxRes.toLocaleString('ru-RU')}) + ${deficit.toLocaleString('ru-RU')} RES доп. бафом`,
        riskyLabel,
    }
}

/**
 * Проверяет, имеет ли конкретный узел допустимое касание с территорией указанного альянса:
 * - Lv.1 всегда допустим (касание внешнего края карты);
 * - Lv.2+ (включая Королевский город) требует касания хотя бы с одной соседней клеткой того же альянса.
 */
export function hasValidCaptureAdjacency(
    node: MapNode,
    allianceId: string,
    assignments: Record<string, string>,
    allNodes: readonly MapNode[],
    allowDiagonal = false,
): boolean {
    if (node.level === 1) return true

    // Быстрая проверка по предрасчитанным ортогональным соседям
    for (const neighborId of node.neighbors) {
        if (assignments[neighborId] === allianceId) {
            return true
        }
    }

    if (!allowDiagonal) return false

    // Опциональная проверка диагонального касания (клетка 13×13, шаг ~76.9 по X и Y)
    const maxDiagStep = 1000 / 13 + 12
    for (const candidate of allNodes) {
        if (candidate.id === node.id) continue
        if (assignments[candidate.id] !== allianceId) continue
        const dx = Math.abs(candidate.x - node.x)
        const dy = Math.abs(candidate.y - node.y)
        if (dx <= maxDiagStep && dy <= maxDiagStep) {
            return true
        }
    }

    return false
}

/**
 * Возвращает множество `nodeId` всех назначенных клеток Lv.2+, у которых нет
 * допустимого касания с соседней территорией своего альянса.
 */
export function computeAdjacencyViolations(
    nodes: readonly MapNode[],
    assignments: Record<string, string>,
    allowDiagonal = false,
): Set<string> {
    const violations = new Set<string>()
    for (const node of nodes) {
        const owner = assignments[node.id]
        if (!owner) continue
        if (!hasValidCaptureAdjacency(node, owner, assignments, nodes, allowDiagonal)) {
            violations.add(node.id)
        }
    }
    return violations
}
