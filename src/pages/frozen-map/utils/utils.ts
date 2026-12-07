import type {
    Alliance,
    CitySpecEntry,
    MapDayPlan,
    MapNode,
    MapNodeKind,
    MapNodeLevel,
    MapNodeOverride,
    MapPlanSnapshot,
    NodeDiffEntry,
} from '../model/types'
import type {MapFilters} from '../model/useMapStore'

export interface AllianceStats {
    allianceId: string
    totalNodes: number
    citiesCount: number
    strongholdsCount: number
    byLevel: Record<number, number>
    fireCrystalsPerHour: number
    hasLevel6City: boolean
    holdsRoyalCity: boolean
    /** Узлы альянса, не связанные цепочкой ни с одним его узлом Lv1 */
    disconnectedNodeIds: string[]
}

const NODE_KIND_LABELS: Record<MapNodeKind, string> = {
    royal_city: 'Королевский город',
    city: 'Город',
    stronghold: 'Раскопка цитадели',
}

/**
 * Возвращает локализованное название типа узла карты.
 */
export function getNodeKindLabel(kind: MapNodeKind): string {
    return NODE_KIND_LABELS[kind]
}

/**
 * Форматирует координаты узла в игровой формат X:Y.
 */
export function formatCoords(x: number, y: number): string {
    return `${x}:${y}`
}

/**
 * Возвращает строковую метку уровня узла для бейджей и фильтров.
 */
export function formatNodeLevel(level: MapNodeLevel): string {
    if (level === 7) return 'RC'
    return `Lv.${level}`
}

/**
 * Проверяет, подходит ли узел под текущие фильтры планировщика.
 */
export function matchesNodeFilters(
    node: MapNode,
    filters: MapFilters,
    assignments: Record<string, string>,
): boolean {
    if (filters.level !== 'all' && node.level !== filters.level) return false
    if (filters.kind !== 'all' && node.kind !== filters.kind) return false
    if (filters.sector !== 'all' && node.sector !== filters.sector) return false
    if (filters.onlyUnassigned && assignments[node.id]) return false
    if (filters.highlightAllianceId && assignments[node.id] !== filters.highlightAllianceId) {
        return false
    }

    const query = filters.search.trim().toLowerCase()
    if (!query) return true

    const coords = formatCoords(node.x, node.y)
    return (
        node.name.toLowerCase().includes(query) ||
        node.id.toLowerCase().includes(query) ||
        coords.includes(query) ||
        node.production.toLowerCase().includes(query) ||
        node.bonusLabel.toLowerCase().includes(query)
    )
}

/**
 * Рассчитывает сводную статистику и проверяет связность цепочек захвата
 * для каждого альянса на карте Frozen Era.
 */
export function computeAllianceStats(
    alliances: readonly Alliance[],
    nodes: readonly MapNode[],
    assignments: Record<string, string>,
): Record<string, AllianceStats> {
    const nodeById = new Map<string, MapNode>()
    for (const node of nodes) {
        nodeById.set(node.id, node)
    }

    const ownedByAlliance = new Map<string, MapNode[]>()
    for (const alliance of alliances) {
        ownedByAlliance.set(alliance.id, [])
    }

    for (const [nodeId, allianceId] of Object.entries(assignments)) {
        const node = nodeById.get(nodeId)
        const list = ownedByAlliance.get(allianceId)
        if (node && list) {
            list.push(node)
        }
    }

    const result: Record<string, AllianceStats> = {}

    for (const alliance of alliances) {
        const owned = ownedByAlliance.get(alliance.id) ?? []
        const ownedSet = new Set(owned.map((n) => n.id))
        const byLevel: Record<number, number> = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0}

        let citiesCount = 0
        let strongholdsCount = 0
        let fireCrystalsPerHour = 0
        let hasLevel6City = false
        let holdsRoyalCity = false

        for (const node of owned) {
            if (node.kind === 'city') citiesCount += 1
            if (node.kind === 'stronghold') strongholdsCount += 1
            if (node.level >= 1 && node.level <= 6) {
                byLevel[node.level] = (byLevel[node.level] ?? 0) + 1
            }
            if (node.level === 6 && node.kind === 'city') hasLevel6City = true
            if (node.kind === 'royal_city') holdsRoyalCity = true
            fireCrystalsPerHour += node.fireCrystalsPerHour
        }

        // BFS от всех узлов Lv1 альянса для проверки цепочки захвата
        const reachable = new Set<string>()
        const queue: string[] = []
        for (const node of owned) {
            if (node.level === 1) {
                reachable.add(node.id)
                queue.push(node.id)
            }
        }

        while (queue.length > 0) {
            const currentId = queue.shift()
            if (!currentId) continue
            const current = nodeById.get(currentId)
            if (!current) continue
            for (const neighborId of current.neighbors) {
                if (ownedSet.has(neighborId) && !reachable.has(neighborId)) {
                    reachable.add(neighborId)
                    queue.push(neighborId)
                }
            }
        }

        const disconnectedNodeIds = owned
            .filter((node) => !reachable.has(node.id))
            .map((node) => node.id)

        result[alliance.id] = {
            allianceId: alliance.id,
            totalNodes: owned.length,
            citiesCount,
            strongholdsCount,
            byLevel,
            fireCrystalsPerHour,
            hasLevel6City,
            holdsRoyalCity,
            disconnectedNodeIds,
        }
    }

    return result
}

/**
 * Возвращает список уникальных рёбер (пар соседних узлов) для отрисовки линий цепочек на карте.
 */
export function buildUniqueEdges(nodes: readonly MapNode[]): Array<[MapNode, MapNode]> {
    const byId = new Map<string, MapNode>()
    for (const node of nodes) {
        byId.set(node.id, node)
    }

    const seen = new Set<string>()
    const edges: Array<[MapNode, MapNode]> = []

    for (const node of nodes) {
        for (const neighborId of node.neighbors) {
            const key =
                node.id < neighborId ? `${node.id}::${neighborId}` : `${neighborId}::${node.id}`
            if (seen.has(key)) continue
            const neighbor = byId.get(neighborId)
            if (!neighbor) continue
            seen.add(key)
            edges.push([node, neighbor])
        }
    }

    return edges
}

/**
 * Применяет файл-спецификацию городов `data/cities.json` поверх базовой сетки `13×13`.
 */
export function applyCitiesSpec(
    nodes: readonly MapNode[],
    specById: Record<string, CitySpecEntry>,
): MapNode[] {
    if (Object.keys(specById).length === 0) {
        return [...nodes]
    }
    return nodes.map((node) => {
        const spec = specById[node.id]
        if (!spec) return node
        const nextProduction = spec.production ?? node.production
        return {
            ...node,
            kind: spec.kind ?? node.kind,
            name: spec.name ?? node.name,
            production: nextProduction,
            bonusLabel:
                node.level === 6 && !nextProduction.includes('Королевскому')
                    ? `${nextProduction} · Доступ к Королевскому городу`
                    : nextProduction,
            requiredResistance: spec.requiredResistance ?? node.requiredResistance,
            fireCrystalsPerHour: spec.fireCrystalsPerHour ?? node.fireCrystalsPerHour,
        }
    })
}

/**
 * Применяет пользовательские переопределения названия, производства/бафа и сопротивления
 * поверх базового набора узлов карты.
 */
export function applyNodeOverrides(
    nodes: readonly MapNode[],
    overrides: Record<string, MapNodeOverride>,
): MapNode[] {
    if (Object.keys(overrides).length === 0) {
        return [...nodes]
    }
    return nodes.map((node) => {
        const patch = overrides[node.id]
        if (!patch) return node
        const nextProduction =
            patch.production !== undefined && patch.production.trim().length > 0
                ? patch.production
                : node.production
        return {
            ...node,
            name: patch.name !== undefined && patch.name.trim().length > 0 ? patch.name : node.name,
            production: nextProduction,
            bonusLabel:
                patch.production !== undefined && patch.production.trim().length > 0
                    ? nextProduction
                    : node.bonusLabel,
            requiredResistance:
                patch.requiredResistance !== undefined && patch.requiredResistance.trim().length > 0
                    ? patch.requiredResistance
                    : node.requiredResistance,
        }
    })
}

export interface DayDiffSummary {
    byNodeId: Record<string, NodeDiffEntry>
    capturedCount: number
    transferCount: number
    releasedCount: number
}

/**
 * Возвращает активный день плана по `activeDate` (или последний доступный день).
 */
export function getActiveDayPlan(plan: MapPlanSnapshot): MapDayPlan {
    return plan.days.find((d) => d.date === plan.activeDate) ?? plan.days[plan.days.length - 1]
}

/**
 * Возвращает предыдущий день относительно активного дня (или null, если активный день первый).
 */
export function getPreviousDayPlan(plan: MapPlanSnapshot): MapDayPlan | null {
    const idx = plan.days.findIndex((d) => d.date === plan.activeDate)
    if (idx <= 0) return null
    return plan.days[idx - 1] ?? null
}

/**
 * Вычисляет диф (было → стало) между предыдущим и текущим днём для всех узлов карты.
 */
export function computeDayDiff(
    prevAssignments: Record<string, string>,
    nextAssignments: Record<string, string>,
    nodes: readonly MapNode[],
): DayDiffSummary {
    const byNodeId: Record<string, NodeDiffEntry> = {}
    let capturedCount = 0
    let transferCount = 0
    let releasedCount = 0

    for (const node of nodes) {
        const prev = prevAssignments[node.id] ?? null
        const next = nextAssignments[node.id] ?? null

        if (prev === next) {
            byNodeId[node.id] = {kind: 'unchanged', prevAllianceId: prev, nextAllianceId: next}
        } else if (prev === null && next !== null) {
            capturedCount += 1
            byNodeId[node.id] = {kind: 'captured', prevAllianceId: null, nextAllianceId: next}
        } else if (prev !== null && next === null) {
            releasedCount += 1
            byNodeId[node.id] = {kind: 'released', prevAllianceId: prev, nextAllianceId: null}
        } else {
            transferCount += 1
            byNodeId[node.id] = {kind: 'transfer', prevAllianceId: prev, nextAllianceId: next}
        }
    }

    return {byNodeId, capturedCount, transferCount, releasedCount}
}

/**
 * Делит квадратный полигон территории на два диагональных треугольника:
 * верхний-левый (старый владелец) и нижний-правый (новый владелец при перезахвате).
 */
export function splitSquarePolygon(polygon: string): {topLeft: string; bottomRight: string} | null {
    const pts = polygon.trim().split(/\s+/)
    if (pts.length !== 4) return null
    const [p0, p1, p2, p3] = pts
    return {
        topLeft: `${p0} ${p1} ${p3}`,
        bottomRight: `${p1} ${p2} ${p3}`,
    }
}
