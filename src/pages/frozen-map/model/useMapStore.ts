import {create} from 'zustand'

import type {
    CitySpecEntry,
    MapCaptureStep,
    MapDataStatus,
    MapDayPlan,
    MapNodeKind,
    MapNodeLevel,
    MapNodeOverride,
    MapPlanSnapshot,
    MapSector,
    MapUnderlayConfig,
} from './types'
import {addDaysIso, createDefaultPlanSnapshot} from './validation'

export interface MapFilters {
    search: string
    level: MapNodeLevel | 'all'
    kind: MapNodeKind | 'all'
    sector: MapSector | 'all'
    onlyUnassigned: boolean
    highlightAllianceId: string | null
}

export interface MapLayers {
    showChains: boolean
    showLabels: boolean
    showUnderlay: boolean
    showLegend: boolean
}

interface FrozenMapState {
    status: MapDataStatus
    errorMessage: string | null
    plan: MapPlanSnapshot
    /** Спецификация городов из data/cities.json */
    citiesSpec: Record<string, CitySpecEntry>
    /** Флаг, что citiesSpec был импортирован локально и требует публикации */
    citiesDirty: boolean
    /** ID города, для которого показан тултип по клику */
    tooltipNodeId: string | null
    /** ID города, открытого в модалке выбора альянса */
    modalNodeId: string | null
    readOnly: boolean
    showDiff: boolean
    filters: MapFilters
    layers: MapLayers

    hydrate: (plan: MapPlanSnapshot) => void
    setCitiesSpec: (spec: Record<string, CitySpecEntry>, dirty?: boolean) => void
    setStatus: (status: MapDataStatus, errorMessage?: string | null) => void
    setTitle: (title: string) => void
    setTooltipNodeId: (nodeId: string | null) => void
    setModalNodeId: (nodeId: string | null) => void
    setReadOnly: (readOnly: boolean) => void
    setShowDiff: (showDiff: boolean) => void

    setActiveDate: (date: string) => void
    addNextDay: (customDate?: string, customLabel?: string) => void
    updateActiveDayMeta: (nextDate: string, nextLabel: string) => {ok: boolean; error?: string}
    removeActiveDay: () => void

    assignNode: (nodeId: string, allianceId: string | null) => void
    setNodeNote: (nodeId: string, note: string) => void
    setNodeCaptureStep: (nodeId: string, step: MapCaptureStep | null) => void
    updateNodeOverride: (nodeId: string, patch: MapNodeOverride) => void
    resetNodeOverride: (nodeId: string) => void
    clearAllAssignments: () => void

    setUnderlay: (patch: Partial<MapUnderlayConfig>) => void
    clearUnderlay: () => void

    setFilter: <K extends keyof MapFilters>(key: K, value: MapFilters[K]) => void
    resetFilters: () => void
    toggleLayer: (key: keyof MapLayers) => void
}

const DEFAULT_FILTERS: MapFilters = {
    search: '',
    level: 'all',
    kind: 'all',
    sector: 'all',
    onlyUnassigned: false,
    highlightAllianceId: null,
}

const DEFAULT_LAYERS: MapLayers = {
    showChains: false,
    showLabels: true,
    showUnderlay: true,
    showLegend: true,
}

function updateActiveDay(
    plan: MapPlanSnapshot,
    updater: (day: MapDayPlan) => MapDayPlan,
): MapPlanSnapshot {
    const nextDays = plan.days.map((day) => (day.date === plan.activeDate ? updater(day) : day))
    return {
        ...plan,
        days: nextDays,
        updatedAt: new Date().toISOString(),
    }
}

/**
 * Zustand store планировщика карты Frozen Era (Сервер #43, v3 с версионностью по дням и Diff).
 */
export const useMapStore = create<FrozenMapState>((set) => ({
    status: 'loading',
    errorMessage: null,
    plan: createDefaultPlanSnapshot(),
    citiesSpec: {},
    citiesDirty: false,
    tooltipNodeId: null,
    modalNodeId: null,
    readOnly: false,
    showDiff: false,
    filters: DEFAULT_FILTERS,
    layers: DEFAULT_LAYERS,

    hydrate: (plan) =>
        set({
            status: 'ready',
            errorMessage: null,
            plan,
        }),

    setCitiesSpec: (citiesSpec, dirty = false) => set({citiesSpec, citiesDirty: dirty}),

    setStatus: (status, errorMessage = null) => set({status, errorMessage}),

    setTitle: (title) =>
        set((state) => ({
            plan: {...state.plan, title, updatedAt: new Date().toISOString()},
        })),

    setTooltipNodeId: (tooltipNodeId) => set({tooltipNodeId}),

    setModalNodeId: (modalNodeId) => set({modalNodeId}),

    setReadOnly: (readOnly) => set({readOnly}),

    setShowDiff: (showDiff) => set({showDiff}),

    setActiveDate: (date) =>
        set((state) => {
            if (!state.plan.days.some((d) => d.date === date)) return state
            return {
                plan: {...state.plan, activeDate: date},
            }
        }),

    addNextDay: (customDate, customLabel) =>
        set((state) => {
            if (state.readOnly) return state
            const lastDay = state.plan.days[state.plan.days.length - 1]
            const activeDay =
                state.plan.days.find((d) => d.date === state.plan.activeDate) ?? lastDay
            let nextDate = customDate?.trim() || addDaysIso(lastDay.date, 1)
            while (state.plan.days.some((d) => d.date === nextDate)) {
                nextDate = addDaysIso(nextDate, 1)
            }
            const nextDay: MapDayPlan = {
                date: nextDate,
                label: customLabel?.trim() || `День ${state.plan.days.length + 1}`,
                assignments: {...activeDay.assignments},
                notes: {...activeDay.notes},
                capturePlan: {},
            }
            const days = [...state.plan.days, nextDay].sort((a, b) => a.date.localeCompare(b.date))
            return {
                plan: {
                    ...state.plan,
                    activeDate: nextDate,
                    days,
                    updatedAt: new Date().toISOString(),
                },
            }
        }),

    updateActiveDayMeta: (nextDate, nextLabel) => {
        let outcome: {ok: boolean; error?: string} = {ok: true}
        set((state) => {
            if (state.readOnly) {
                outcome = {ok: false, error: 'Режим только для чтения.'}
                return state
            }
            const trimmedDate = nextDate.trim()
            if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
                outcome = {ok: false, error: 'Укажите дату в формате ГГГГ-ММ-ДД.'}
                return state
            }
            const conflict = state.plan.days.some(
                (d) => d.date === trimmedDate && d.date !== state.plan.activeDate,
            )
            if (conflict) {
                outcome = {ok: false, error: `День с датой ${trimmedDate} уже существует.`}
                return state
            }

            const days = state.plan.days
                .map((d) =>
                    d.date === state.plan.activeDate
                        ? {
                              ...d,
                              date: trimmedDate,
                              label: nextLabel.trim() || d.label,
                          }
                        : d,
                )
                .sort((a, b) => a.date.localeCompare(b.date))

            return {
                plan: {
                    ...state.plan,
                    activeDate: trimmedDate,
                    days,
                    updatedAt: new Date().toISOString(),
                },
            }
        })
        return outcome
    },

    removeActiveDay: () =>
        set((state) => {
            if (state.readOnly || state.plan.days.length <= 1) return state
            const nextDays = state.plan.days.filter((d) => d.date !== state.plan.activeDate)
            return {
                plan: {
                    ...state.plan,
                    activeDate: nextDays[nextDays.length - 1].date,
                    days: nextDays,
                    updatedAt: new Date().toISOString(),
                },
            }
        }),

    assignNode: (nodeId, allianceId) =>
        set((state) => {
            if (state.readOnly) return state
            return {
                plan: updateActiveDay(state.plan, (day) => {
                    const nextAssignments = {...day.assignments}
                    if (allianceId === null) {
                        delete nextAssignments[nodeId]
                    } else {
                        nextAssignments[nodeId] = allianceId
                    }
                    return {...day, assignments: nextAssignments}
                }),
            }
        }),

    setNodeNote: (nodeId, note) =>
        set((state) => {
            if (state.readOnly) return state
            return {
                plan: updateActiveDay(state.plan, (day) => {
                    const nextNotes = {...day.notes}
                    const trimmed = note.trim()
                    if (!trimmed) {
                        delete nextNotes[nodeId]
                    } else {
                        nextNotes[nodeId] = trimmed
                    }
                    return {...day, notes: nextNotes}
                }),
            }
        }),

    setNodeCaptureStep: (nodeId, step) =>
        set((state) => {
            if (state.readOnly) return state
            return {
                plan: updateActiveDay(state.plan, (day) => {
                    const nextCapturePlan = {...day.capturePlan}
                    if (!step) {
                        delete nextCapturePlan[nodeId]
                    } else {
                        nextCapturePlan[nodeId] = {
                            order: Math.max(1, Math.min(999, Math.trunc(step.order))),
                            event: step.event.trim(),
                        }
                    }
                    return {...day, capturePlan: nextCapturePlan}
                }),
            }
        }),

    updateNodeOverride: (nodeId, patch) =>
        set((state) => {
            if (state.readOnly) return state
            const prev = state.plan.nodeOverrides[nodeId] ?? {}
            const merged: MapNodeOverride = {...prev, ...patch}
            return {
                plan: {
                    ...state.plan,
                    nodeOverrides: {
                        ...state.plan.nodeOverrides,
                        [nodeId]: merged,
                    },
                    updatedAt: new Date().toISOString(),
                },
            }
        }),

    resetNodeOverride: (nodeId) =>
        set((state) => {
            if (state.readOnly) return state
            const nextOverrides = {...state.plan.nodeOverrides}
            delete nextOverrides[nodeId]
            return {
                plan: {
                    ...state.plan,
                    nodeOverrides: nextOverrides,
                    updatedAt: new Date().toISOString(),
                },
            }
        }),

    clearAllAssignments: () =>
        set((state) => {
            if (state.readOnly) return state
            return {
                plan: updateActiveDay(state.plan, (day) => ({...day, assignments: {}})),
            }
        }),

    setUnderlay: (patch) =>
        set((state) => ({
            plan: {
                ...state.plan,
                underlay: {...state.plan.underlay, ...patch},
                updatedAt: new Date().toISOString(),
            },
        })),

    clearUnderlay: () =>
        set((state) => ({
            plan: {
                ...state.plan,
                underlay: {
                    imageDataUrl: null,
                    opacity: 0.75,
                    scale: 1,
                    offsetX: 0,
                    offsetY: 0,
                },
                updatedAt: new Date().toISOString(),
            },
        })),

    setFilter: (key, value) =>
        set((state) => ({
            filters: {...state.filters, [key]: value},
        })),

    resetFilters: () => set({filters: DEFAULT_FILTERS}),

    toggleLayer: (key) =>
        set((state) => ({
            layers: {...state.layers, [key]: !state.layers[key]},
        })),
}))
