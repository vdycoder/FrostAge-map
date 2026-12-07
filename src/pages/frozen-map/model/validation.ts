import {FROZEN_ERA_NODES, TOP_15_ALLIANCES} from './frozenEraSeed'
import type {
    CitySpecEntry,
    MapCaptureStep,
    MapDayPlan,
    MapNodeKind,
    MapNodeOverride,
    MapPlanSnapshot,
    MapUnderlayConfig,
} from './types'

const VALID_NODE_IDS = new Set(FROZEN_ERA_NODES.map((n) => n.id))
const VALID_ALLIANCE_IDS = new Set(TOP_15_ALLIANCES.map((a) => a.id))
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_PUBLISH_BYTES = 1_800_000

export interface PlanValidationResult {
    ok: boolean
    snapshot: MapPlanSnapshot | null
    errors: string[]
    warnings: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Возвращает текущую дату в формате YYYY-MM-DD.
 */
export function getTodayIsoDate(): string {
    return new Date().toISOString().slice(0, 10)
}

/**
 * Добавляет указанное число дней к дате в формате YYYY-MM-DD.
 */
export function addDaysIso(isoDate: string, deltaDays: number): string {
    const base = ISO_DATE_RE.test(isoDate) ? new Date(`${isoDate}T00:00:00Z`) : new Date()
    base.setUTCDate(base.getUTCDate() + deltaDays)
    return base.toISOString().slice(0, 10)
}

/**
 * Создаёт дефолтный пустой план распределения версии 3 (с одним стартовым днём).
 */
export function createDefaultPlanSnapshot(): MapPlanSnapshot {
    const today = getTodayIsoDate()
    return {
        version: 3,
        title: 'Сервер #43 — Распределение городов (Frozen Era)',
        eraName: 'Frozen Era (Snow Realm)',
        updatedAt: new Date().toISOString(),
        activeDate: today,
        days: [
            {
                date: today,
                label: 'День 1',
                assignments: {},
                notes: {},
                capturePlan: {},
            },
        ],
        nodeOverrides: {},
        underlay: {
            imageDataUrl: null,
            opacity: 0.75,
            scale: 1,
            offsetX: 0,
            offsetY: 0,
        },
    }
}

function parseUnderlay(raw: unknown): MapUnderlayConfig {
    const fallback = createDefaultPlanSnapshot().underlay
    if (!isRecord(raw)) return fallback
    return {
        imageDataUrl: typeof raw.imageDataUrl === 'string' ? raw.imageDataUrl : null,
        opacity:
            typeof raw.opacity === 'number'
                ? Math.max(0, Math.min(1, raw.opacity))
                : fallback.opacity,
        scale:
            typeof raw.scale === 'number' ? Math.max(0.5, Math.min(2, raw.scale)) : fallback.scale,
        offsetX: typeof raw.offsetX === 'number' ? raw.offsetX : fallback.offsetX,
        offsetY: typeof raw.offsetY === 'number' ? raw.offsetY : fallback.offsetY,
    }
}

function sanitizeStringRecord(
    raw: unknown,
    allowedKeys: ReadonlySet<string>,
    allowedValues: ReadonlySet<string> | null,
    contextLabel: string,
    strict: boolean,
    errors: string[],
    warnings: string[],
): Record<string, string> {
    const result: Record<string, string> = {}
    if (!isRecord(raw)) return result

    for (const [key, value] of Object.entries(raw)) {
        if (typeof value !== 'string') {
            errors.push(`${contextLabel}: значение для "${key}" должно быть строкой.`)
            continue
        }
        if (!allowedKeys.has(key)) {
            const msg = `${contextLabel}: неизвестный ID города "${key}".`
            if (strict) errors.push(msg)
            else warnings.push(msg)
            continue
        }
        if (allowedValues && !allowedValues.has(value)) {
            const msg = `${contextLabel}: неизвестный ID альянса "${value}" у города "${key}".`
            if (strict) errors.push(msg)
            else warnings.push(msg)
            continue
        }
        result[key] = value
    }

    return result
}

function parseCapturePlan(
    raw: unknown,
    contextLabel: string,
    strict: boolean,
    errors: string[],
    warnings: string[],
): Record<string, MapCaptureStep> {
    const result: Record<string, MapCaptureStep> = {}
    if (!isRecord(raw)) return result

    for (const [key, value] of Object.entries(raw)) {
        if (!VALID_NODE_IDS.has(key)) {
            const msg = `${contextLabel}: неизвестный ID города "${key}".`
            if (strict) errors.push(msg)
            else warnings.push(msg)
            continue
        }
        if (!isRecord(value)) {
            if (strict) errors.push(`${contextLabel}: шаг для "${key}" должен быть объектом.`)
            continue
        }
        const order = typeof value.order === 'number' ? Math.trunc(value.order) : NaN
        if (!Number.isFinite(order) || order < 1 || order > 999) {
            if (strict) {
                errors.push(`${contextLabel}: некорректный номер очереди для "${key}" (1..999).`)
            }
            continue
        }
        const event = typeof value.event === 'string' ? value.event.trim() : ''
        result[key] = {order, event}
    }

    return result
}

function parseOverrides(
    raw: unknown,
    strict: boolean,
    errors: string[],
    warnings: string[],
): Record<string, MapNodeOverride> {
    const result: Record<string, MapNodeOverride> = {}
    if (!isRecord(raw)) return result

    for (const [key, value] of Object.entries(raw)) {
        if (!VALID_NODE_IDS.has(key)) {
            const msg = `nodeOverrides: неизвестный ID города "${key}".`
            if (strict) errors.push(msg)
            else warnings.push(msg)
            continue
        }
        if (!isRecord(value)) continue
        const item: MapNodeOverride = {}
        if (typeof value.name === 'string') item.name = value.name
        if (typeof value.production === 'string') item.production = value.production
        if (typeof value.requiredResistance === 'string') {
            item.requiredResistance = value.requiredResistance
        }
        if (Object.keys(item).length > 0) {
            result[key] = item
        }
    }

    return result
}

/**
 * Выполняет полную валидацию и нормализацию снимка `plan.json` (v1/v2 → v3).
 * В режиме `strict = true` (для импорта и перед публикацией) любые коллизии дат,
 * неизвестные ID городов или альянсов блокируют операцию и возвращаются в `errors`.
 * В режиме `strict = false` (при загрузке с сервера) неизвестные ключи безопасно отбрасываются,
 * чтобы фронт никогда не падал.
 */
export function validatePlanSnapshot(raw: unknown, strict = false): PlanValidationResult {
    const errors: string[] = []
    const warnings: string[] = []

    if (!isRecord(raw)) {
        return {
            ok: false,
            snapshot: null,
            errors: ['Файл должен содержать JSON-объект.'],
            warnings,
        }
    }

    const version = raw.version
    if (version !== 1 && version !== 2 && version !== 3) {
        return {
            ok: false,
            snapshot: null,
            errors: [`Неподдерживаемая версия формата: ${String(version)} (ожидается 1, 2 или 3).`],
            warnings,
        }
    }

    const title =
        typeof raw.title === 'string' && raw.title.trim().length > 0
            ? raw.title
            : 'Сервер #43 — Распределение городов (Frozen Era)'
    const eraName = typeof raw.eraName === 'string' ? raw.eraName : 'Frozen Era (Snow Realm)'
    const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
    const nodeOverrides = parseOverrides(raw.nodeOverrides, strict, errors, warnings)
    const underlay = parseUnderlay(raw.underlay)

    const days: MapDayPlan[] = []

    if (version === 3) {
        if (!Array.isArray(raw.days) || raw.days.length === 0) {
            errors.push('Поле "days" должно быть непустым массивом дней.')
        } else {
            const seenDates = new Set<string>()
            for (let i = 0; i < raw.days.length; i++) {
                const entry = raw.days[i]
                if (!isRecord(entry)) {
                    errors.push(`days[${i}]: ожидается объект дня.`)
                    continue
                }
                const date = typeof entry.date === 'string' ? entry.date.trim() : ''
                if (!ISO_DATE_RE.test(date)) {
                    errors.push(`days[${i}]: некорректная дата "${date}" (формат YYYY-MM-DD).`)
                    continue
                }
                if (seenDates.has(date)) {
                    errors.push(`Коллизия дат: дата "${date}" указана более одного раза.`)
                    continue
                }
                seenDates.add(date)

                const label =
                    typeof entry.label === 'string' && entry.label.trim().length > 0
                        ? entry.label.trim()
                        : `День ${days.length + 1}`

                const assignments = sanitizeStringRecord(
                    entry.assignments,
                    VALID_NODE_IDS,
                    VALID_ALLIANCE_IDS,
                    `День ${date} (assignments)`,
                    strict,
                    errors,
                    warnings,
                )
                const notes = sanitizeStringRecord(
                    entry.notes,
                    VALID_NODE_IDS,
                    null,
                    `День ${date} (notes)`,
                    strict,
                    errors,
                    warnings,
                )
                const capturePlan = parseCapturePlan(
                    entry.capturePlan,
                    `День ${date} (capturePlan)`,
                    strict,
                    errors,
                    warnings,
                )

                days.push({date, label, assignments, notes, capturePlan})
            }
        }
    } else {
        // Автомиграция v1 / v2 -> v3
        const migratedDate = ISO_DATE_RE.test(updatedAt.slice(0, 10))
            ? updatedAt.slice(0, 10)
            : getTodayIsoDate()
        const assignments = sanitizeStringRecord(
            raw.assignments,
            VALID_NODE_IDS,
            VALID_ALLIANCE_IDS,
            'assignments',
            strict,
            errors,
            warnings,
        )
        const notes = sanitizeStringRecord(
            raw.notes,
            VALID_NODE_IDS,
            null,
            'notes',
            strict,
            errors,
            warnings,
        )
        days.push({
            date: migratedDate,
            label: 'День 1',
            assignments,
            notes,
            capturePlan: {},
        })
    }

    days.sort((a, b) => a.date.localeCompare(b.date))

    if (days.length === 0) {
        return {ok: false, snapshot: null, errors, warnings}
    }

    let activeDate =
        typeof raw.activeDate === 'string' && days.some((d) => d.date === raw.activeDate)
            ? raw.activeDate
            : days[days.length - 1].date

    if (strict && version === 3 && typeof raw.activeDate === 'string') {
        if (!days.some((d) => d.date === raw.activeDate)) {
            errors.push(`activeDate "${raw.activeDate}" отсутствует в списке days.`)
        } else {
            activeDate = raw.activeDate
        }
    }

    const snapshot: MapPlanSnapshot = {
        version: 3,
        title,
        eraName,
        updatedAt,
        activeDate,
        days,
        nodeOverrides,
        underlay,
    }

    if (strict) {
        const approxBytes = new TextEncoder().encode(JSON.stringify(snapshot)).length
        if (approxBytes > MAX_PUBLISH_BYTES) {
            errors.push(
                `Размер файла (${Math.round(approxBytes / 1024)} КБ) превышает безопасный лимит 1.8 МБ (проверьте размер скриншота-подложки).`,
            )
        }
    }

    if (errors.length > 0) {
        return {ok: false, snapshot: null, errors, warnings}
    }

    return {ok: true, snapshot, errors: [], warnings}
}

/**
 * Безопасный парсер для чтения из внешних источников (без падений UI).
 */
export function parsePlanSnapshot(raw: unknown): MapPlanSnapshot | null {
    const result = validatePlanSnapshot(raw, false)
    return result.ok ? result.snapshot : null
}

const VALID_KINDS = new Set<string>(['royal_city', 'city', 'stronghold'])

export interface CitiesValidationResult {
    ok: boolean
    specById: Record<string, CitySpecEntry>
    citiesArray: CitySpecEntry[]
    errors: string[]
}

/**
 * Строгая верификация `data/cities.json` при импорте и перед публикацией с фронта.
 */
export function validateCitiesSpec(raw: unknown): CitiesValidationResult {
    const errors: string[] = []
    if (!isRecord(raw) || !Array.isArray(raw.cities) || raw.cities.length === 0) {
        return {
            ok: false,
            specById: {},
            citiesArray: [],
            errors: ['Файл cities.json должен содержать непустой массив "cities".'],
        }
    }

    const specById: Record<string, CitySpecEntry> = {}
    const citiesArray: CitySpecEntry[] = []

    for (let i = 0; i < raw.cities.length; i++) {
        const item = raw.cities[i]
        if (!isRecord(item) || typeof item.id !== 'string') {
            errors.push(`cities[${i}]: отсутствует строковый "id".`)
            continue
        }
        if (!VALID_NODE_IDS.has(item.id)) {
            errors.push(`cities[${i}]: неизвестный ID города "${item.id}".`)
            continue
        }
        if (specById[item.id]) {
            errors.push(`cities[${i}]: дубликат ID города "${item.id}".`)
            continue
        }

        const entry: CitySpecEntry = {id: item.id}
        if (item.kind !== undefined) {
            if (typeof item.kind !== 'string' || !VALID_KINDS.has(item.kind)) {
                errors.push(`cities[${i}] (${item.id}): некорректный kind.`)
                continue
            }
            entry.kind = item.kind as MapNodeKind
        }
        if (typeof item.name === 'string' && item.name.trim().length > 0) {
            entry.name = item.name.trim()
        }
        if (typeof item.production === 'string' && item.production.trim().length > 0) {
            entry.production = item.production.trim()
        }
        if (
            typeof item.requiredResistance === 'string' &&
            item.requiredResistance.trim().length > 0
        ) {
            entry.requiredResistance = item.requiredResistance.trim()
        }
        if (item.fireCrystalsPerHour !== undefined) {
            if (
                typeof item.fireCrystalsPerHour !== 'number' ||
                !Number.isFinite(item.fireCrystalsPerHour) ||
                item.fireCrystalsPerHour < 0
            ) {
                errors.push(`cities[${i}] (${item.id}): некорректный fireCrystalsPerHour.`)
                continue
            }
            entry.fireCrystalsPerHour = Math.round(item.fireCrystalsPerHour)
        }

        specById[item.id] = entry
        citiesArray.push(entry)
    }

    if (errors.length > 0) {
        return {ok: false, specById: {}, citiesArray: [], errors}
    }

    return {ok: true, specById, citiesArray, errors: []}
}

/**
 * Безопасно разбирает файл-спецификацию городов `data/cities.json` в словарь по `nodeId`.
 * Невалидные записи игнорируются, чтобы ошибка в одном городе не ломала карту.
 */
export function parseCitiesSpec(raw: unknown): Record<string, CitySpecEntry> {
    const result: Record<string, CitySpecEntry> = {}
    if (!isRecord(raw) || !Array.isArray(raw.cities)) return result

    for (const item of raw.cities) {
        if (!isRecord(item) || typeof item.id !== 'string' || !VALID_NODE_IDS.has(item.id)) {
            continue
        }
        const entry: CitySpecEntry = {id: item.id}
        if (typeof item.kind === 'string' && VALID_KINDS.has(item.kind)) {
            entry.kind = item.kind as MapNodeKind
        }
        if (typeof item.name === 'string' && item.name.trim().length > 0) {
            entry.name = item.name.trim()
        }
        if (typeof item.production === 'string' && item.production.trim().length > 0) {
            entry.production = item.production.trim()
        }
        if (
            typeof item.requiredResistance === 'string' &&
            item.requiredResistance.trim().length > 0
        ) {
            entry.requiredResistance = item.requiredResistance.trim()
        }
        if (
            typeof item.fireCrystalsPerHour === 'number' &&
            Number.isFinite(item.fireCrystalsPerHour) &&
            item.fireCrystalsPerHour >= 0
        ) {
            entry.fireCrystalsPerHour = Math.round(item.fireCrystalsPerHour)
        }
        result[item.id] = entry
    }

    return result
}
