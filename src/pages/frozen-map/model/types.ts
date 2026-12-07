/**
 * Тип объекта на карте Frozen Era (Snow Realm).
 */
export type MapNodeKind = 'royal_city' | 'city' | 'stronghold'

/**
 * Уровень захватываемого узла (1..6 — города и посты, 7 — Королевский город).
 */
export type MapNodeLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7

/**
 * Сектор карты по сторонам света (8 симметричных секторов Frozen Era).
 */
export type MapSector = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'CENTER'

/**
 * Описание одного города/поста и его территории на квадратной карте.
 */
export interface MapNode {
    id: string
    name: string
    kind: MapNodeKind
    level: MapNodeLevel
    sector: MapSector
    x: number
    y: number
    /** Полигон границ территории в координатах SVG 0..1000 (строка для SVG points) */
    territoryPolygon: string
    /** Производство ресурсов / баф, который даёт удержание города */
    production: string
    bonusLabel: string
    /** Ориентировочное требование по сопротивлению (RES) для захвата */
    requiredResistance: string
    fireCrystalsPerHour: number
    neighbors: string[]
}

/**
 * Описание альянса из фиксированного Топ-15 сервера #43.
 */
export interface Alliance {
    id: string
    rank: number
    tag: string
    name: string
    color: string
}

/**
 * Настройки пользовательской подложки карты (скриншота из игры).
 */
export interface MapUnderlayConfig {
    imageDataUrl: string | null
    opacity: number
    scale: number
    offsetX: number
    offsetY: number
}

/**
 * Запись из файла-спецификации городов `data/cities.json`.
 */
export interface CitySpecEntry {
    id: string
    kind?: MapNodeKind
    name?: string
    production?: string
    requiredResistance?: string
    fireCrystalsPerHour?: number
}

/**
 * Пользовательские правки параметров конкретного города (сохраняются локально и в plan.json).
 */
export interface MapNodeOverride {
    name?: string
    production?: string
    requiredResistance?: string
}

/**
 * Шаг очерёдности захвата города в рамках конкретного дня.
 */
export interface MapCaptureStep {
    /** Порядковый номер захвата (целое число >= 1) */
    order: number
    /** Название ивента / время захвата (отображается в тултипе) */
    event: string
}

/**
 * Снимок распределения городов на конкретный день / этап ивента.
 */
export interface MapDayPlan {
    /** Дата этапа в формате YYYY-MM-DD */
    date: string
    /** Название этапа (например, «День 1 · Старт») */
    label: string
    /** Отображение nodeId -> allianceId */
    assignments: Record<string, string>
    /** Отображение nodeId -> заметка офицера */
    notes: Record<string, string>
    /** Очерёдность и ивент захвата по nodeId */
    capturePlan: Record<string, MapCaptureStep>
}

/**
 * Тип изменения территории между предыдущим и текущим днём в режиме Diff.
 */
export type NodeDiffKind = 'unchanged' | 'captured' | 'released' | 'transfer'

/**
 * Результат сравнения владения конкретным узлом между двумя днями.
 */
export interface NodeDiffEntry {
    kind: NodeDiffKind
    prevAllianceId: string | null
    nextAllianceId: string | null
}

/**
 * Полное состояние плана распределения городов (версия 3 с историей по дням).
 */
export interface MapPlanSnapshot {
    version: 3
    title: string
    eraName: string
    updatedAt: string
    /** Текущий активный день (YYYY-MM-DD), должен существовать в days */
    activeDate: string
    /** Упорядоченный список дней плана (минимум 1) */
    days: MapDayPlan[]
    /** Пользовательские правки названия, бафа и сопротивления по nodeId */
    nodeOverrides: Record<string, MapNodeOverride>
    underlay: MapUnderlayConfig
}

/**
 * Состояние загрузки данных плана карты.
 */
export type MapDataStatus = 'loading' | 'ready' | 'empty' | 'error'
