import {describe, expect, it} from 'vitest'

import {
    computeAdjacencyViolations,
    FURNACE_RESISTANCE_BY_LEVEL,
    getFurnaceRequirement,
    hasValidCaptureAdjacency,
    parseResistanceValue,
} from './captureRules'
import {FROZEN_ERA_NODES} from './frozenEraSeed'

describe('captureRules: Пылающая печь 1–30, раскопки цитаделей и касание Lv.2+', () => {
    it('содержит точную шкалу сопротивления печи для уровней 1–30', () => {
        expect(FURNACE_RESISTANCE_BY_LEVEL[1]).toBe(100)
        expect(FURNACE_RESISTANCE_BY_LEVEL[5]).toBe(500)
        expect(FURNACE_RESISTANCE_BY_LEVEL[6]).toBe(750)
        expect(FURNACE_RESISTANCE_BY_LEVEL[15]).toBe(3000)
        expect(FURNACE_RESISTANCE_BY_LEVEL[16]).toBe(3400)
        expect(FURNACE_RESISTANCE_BY_LEVEL[20]).toBe(5000)
        expect(FURNACE_RESISTANCE_BY_LEVEL[21]).toBe(5500)
        expect(FURNACE_RESISTANCE_BY_LEVEL[29]).toBe(9500)
        expect(FURNACE_RESISTANCE_BY_LEVEL[30]).toBe(10250)
    })

    it('правильно вычисляет уровень печи для всех уровней раскопок и городов', () => {
        expect(parseResistanceValue('10.5к')).toBe(10500)
        expect(parseResistanceValue('9 500 RES')).toBe(9500)
        expect(parseResistanceValue('Без сопротивления')).toBe(0)

        expect(getFurnaceRequirement('city', 'Без сопротивления').minFurnaceLevel).toBeNull()
        const lv1 = getFurnaceRequirement('stronghold', '4 000 RES')
        expect(lv1.minFurnaceLevel).toBe(18)
        expect(lv1.riskyMinRes).toBe(3750)
        expect(lv1.riskyFurnaceLevel).toBe(17)
        expect(lv1.riskyLabel).toContain('большими потерями')

        expect(getFurnaceRequirement('stronghold', '6 000 RES').minFurnaceLevel).toBe(22)
        expect(getFurnaceRequirement('stronghold', '8 000 RES').minFurnaceLevel).toBe(26)
        expect(getFurnaceRequirement('stronghold', '9 500 RES').minFurnaceLevel).toBe(29)
        expect(getFurnaceRequirement('stronghold', '10 000 RES').minFurnaceLevel).toBe(30)

        const lv6 = getFurnaceRequirement('stronghold', '10 500 RES')
        expect(lv6.minFurnaceLevel).toBe(30)
        expect(lv6.deficitAtMaxFurnace).toBe(250)
        expect(lv6.riskyMinRes).toBe(10250)
        expect(lv6.riskyFurnaceLevel).toBe(30)
    })

    it('проверяет правило касания: Lv.1 всегда валиден, Lv.2+ требует соседа (и поддерживает режим диагонали)', () => {
        const cornerLv1 = FROZEN_ERA_NODES.find((n) => n.id === 'lv1-c1-r1')!
        const diagLv2 = FROZEN_ERA_NODES.find((n) => n.id === 'lv2-c2-r2')!
        const sideLv1 = FROZEN_ERA_NODES.find((n) => n.id === 'lv1-c2-r1')!

        // Lv.1 у края всегда валиден
        expect(hasValidCaptureAdjacency(cornerLv1, 'ally-1', {}, FROZEN_ERA_NODES, false)).toBe(
            true,
        )

        // Только угол (c1,r1) занят -> для (c2,r2) нет прямого касания, но есть диагональное!
        const onlyCorner = {[cornerLv1.id]: 'ally-1', [diagLv2.id]: 'ally-1'}
        expect(
            hasValidCaptureAdjacency(diagLv2, 'ally-1', onlyCorner, FROZEN_ERA_NODES, false),
        ).toBe(false)
        expect(
            hasValidCaptureAdjacency(diagLv2, 'ally-1', onlyCorner, FROZEN_ERA_NODES, true),
        ).toBe(true)

        const violations = computeAdjacencyViolations(FROZEN_ERA_NODES, onlyCorner, false)
        expect(violations.has(diagLv2.id)).toBe(true)
        expect(violations.has(cornerLv1.id)).toBe(false)

        // Добавляем прямого соседа (c2,r1) -> касание стороной появилось
        const withSide = {...onlyCorner, [sideLv1.id]: 'ally-1'}
        expect(hasValidCaptureAdjacency(diagLv2, 'ally-1', withSide, FROZEN_ERA_NODES, false)).toBe(
            true,
        )
    })
})
