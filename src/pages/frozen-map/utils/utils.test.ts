import {describe, expect, it} from 'vitest'

import {FROZEN_ERA_NODES, TOP_15_ALLIANCES} from '../model/frozenEraSeed'
import {parseCitiesSpec, parsePlanSnapshot, validatePlanSnapshot} from '../model/validation'
import {
    applyCitiesSpec,
    applyNodeOverrides,
    computeAllianceStats,
    computeDayDiff,
    splitSquarePolygon,
} from './utils'

describe('Frozen Era square map, Top-15, Diff & v3 validation', () => {
    it('содержит 169 квадратных территорий без турелей, с названиями, уровнями, бафами и сопротивлением', () => {
        const royal = FROZEN_ERA_NODES.filter((n) => n.kind === 'royal_city')
        const regular = FROZEN_ERA_NODES.filter((n) => n.kind === 'city' || n.kind === 'stronghold')
        const withTerritories = FROZEN_ERA_NODES.filter((n) => n.territoryPolygon.length > 0)

        expect(FROZEN_ERA_NODES).toHaveLength(169)
        expect(royal).toHaveLength(1)
        expect(regular).toHaveLength(168)
        expect(withTerritories).toHaveLength(169)

        for (const node of withTerritories) {
            expect(node.name.length).toBeGreaterThan(0)
            expect(node.production.length).toBeGreaterThan(0)
            expect(node.requiredResistance.length).toBeGreaterThan(0)
            expect(node.level).toBeGreaterThanOrEqual(1)
        }
    })

    it('содержит фиксированный список Топ-15 альянсов сервера #43', () => {
        expect(TOP_15_ALLIANCES).toHaveLength(15)
        expect(TOP_15_ALLIANCES[0]).toMatchObject({rank: 1, tag: 'MMP', name: 'ГРУППИРОВКА'})
        expect(TOP_15_ALLIANCES[14]).toMatchObject({rank: 15, tag: 'KIL', name: 'Re:Born'})
    })

    it('корректно считает статистику и связность цепочек от Lv.1', () => {
        const lv1 = FROZEN_ERA_NODES.find(
            (n) => n.level === 1 && n.neighbors.some((id) => id.startsWith('lv2-')),
        )
        expect(lv1).toBeDefined()
        const linkedLv2Id = lv1?.neighbors.find((id) => id.startsWith('lv2-'))
        expect(linkedLv2Id).toBeDefined()
        const isolatedLv6 = FROZEN_ERA_NODES.find((n) => n.level === 6)
        expect(isolatedLv6).toBeDefined()

        const assignments: Record<string, string> = {
            [lv1!.id]: 'ally-1',
            [linkedLv2Id!]: 'ally-1',
            [isolatedLv6!.id]: 'ally-1',
        }

        const stats = computeAllianceStats(TOP_15_ALLIANCES, FROZEN_ERA_NODES, assignments)
        expect(stats['ally-1'].totalNodes).toBe(3)
        expect(stats['ally-1'].hasLevel6City).toBe(true)
        expect(stats['ally-1'].disconnectedNodeIds).toEqual([isolatedLv6!.id])
    })

    it('применяет файл-спецификацию data/cities.json поверх базовой сетки', () => {
        const spec = parseCitiesSpec({
            version: 1,
            cities: [
                {
                    id: 'lv6-c7-r6',
                    kind: 'stronghold',
                    name: 'Бастион С43',
                    production: 'Уголь +25%',
                    requiredResistance: '14 500 RES',
                    fireCrystalsPerHour: 150,
                },
                {id: 'unknown-city', name: 'Игнорируется'},
            ],
        })
        expect(Object.keys(spec)).toEqual(['lv6-c7-r6'])
        const applied = applyCitiesSpec(FROZEN_ERA_NODES, spec)
        const target = applied.find((n) => n.id === 'lv6-c7-r6')
        expect(target).toMatchObject({
            kind: 'stronghold',
            name: 'Бастион С43',
            production: 'Уголь +25%',
            requiredResistance: '14 500 RES',
            fireCrystalsPerHour: 150,
        })
    })

    it('применяет пользовательские правки названия, бафа и сопротивления города', () => {
        const updated = applyNodeOverrides(FROZEN_ERA_NODES, {
            'royal-city': {
                name: 'Цитадель Севера',
                production: '+500 Кристаллов/ч · Баф +20%',
                requiredResistance: '18 000 RES',
            },
        })
        const royal = updated.find((n) => n.id === 'royal-city')
        expect(royal?.name).toBe('Цитадель Севера')
        expect(royal?.production).toBe('+500 Кристаллов/ч · Баф +20%')
        expect(royal?.requiredResistance).toBe('18 000 RES')
    })

    it('корректно вычисляет диф по дням: захват, перезахват A→B и снятие', () => {
        const [n1, n2, n3] = FROZEN_ERA_NODES
        const diff = computeDayDiff(
            {
                [n1.id]: 'ally-1',
                [n2.id]: 'ally-1',
            },
            {
                [n1.id]: 'ally-2', // перезахват
                [n3.id]: 'ally-3', // новый захват
            },
            FROZEN_ERA_NODES,
        )

        expect(diff.transferCount).toBe(1)
        expect(diff.capturedCount).toBe(1)
        expect(diff.releasedCount).toBe(1)
        expect(diff.byNodeId[n1.id]).toEqual({
            kind: 'transfer',
            prevAllianceId: 'ally-1',
            nextAllianceId: 'ally-2',
        })
        expect(diff.byNodeId[n2.id].kind).toBe('released')
        expect(diff.byNodeId[n3.id].kind).toBe('captured')
        expect(splitSquarePolygon('0,0 100,0 100,100 0,100')).toEqual({
            topLeft: '0,0 100,0 0,100',
            bottomRight: '100,0 100,100 0,100',
        })
    })

    it('строго валидирует plan.json v3 (коллизии дат и битые ID) и мигрирует v2', () => {
        expect(parsePlanSnapshot(null)).toBeNull()
        expect(parsePlanSnapshot({version: 99})).toBeNull()

        // Дубликат дат должен отклоняться
        const dupDates = validatePlanSnapshot(
            {
                version: 3,
                activeDate: '2026-12-07',
                days: [
                    {date: '2026-12-07', label: 'Д1', assignments: {}, notes: {}},
                    {date: '2026-12-07', label: 'Д2', assignments: {}, notes: {}},
                ],
            },
            true,
        )
        expect(dupDates.ok).toBe(false)
        expect(dupDates.errors.some((e) => e.includes('Коллизия дат'))).toBe(true)

        // Неизвестный альянс должен блокироваться в строгом режиме
        const badAlliance = validatePlanSnapshot(
            {
                version: 3,
                activeDate: '2026-12-07',
                days: [
                    {
                        date: '2026-12-07',
                        label: 'Д1',
                        assignments: {'royal-city': 'ally-999'},
                        notes: {},
                    },
                ],
            },
            true,
        )
        expect(badAlliance.ok).toBe(false)

        // Валидный capturePlan (очерёдность + ивент)
        const withQueue = validatePlanSnapshot(
            {
                version: 3,
                activeDate: '2026-12-07',
                days: [
                    {
                        date: '2026-12-07',
                        label: 'Д1',
                        assignments: {'royal-city': 'ally-1'},
                        notes: {},
                        capturePlan: {'royal-city': {order: 1, event: '20:00 МСК · Штурм RC'}},
                    },
                ],
            },
            true,
        )
        expect(withQueue.ok).toBe(true)
        expect(withQueue.snapshot?.days[0].capturePlan['royal-city']).toEqual({
            order: 1,
            event: '20:00 МСК · Штурм RC',
        })

        // Автомиграция v2 -> v3
        const migrated = parsePlanSnapshot({
            version: 2,
            updatedAt: '2026-12-06T12:00:00.000Z',
            assignments: {'royal-city': 'ally-1'},
            notes: {},
            nodeOverrides: {},
        })
        expect(migrated?.version).toBe(3)
        expect(migrated?.days).toHaveLength(1)
        expect(migrated?.days[0].assignments['royal-city']).toBe('ally-1')
    })
})
