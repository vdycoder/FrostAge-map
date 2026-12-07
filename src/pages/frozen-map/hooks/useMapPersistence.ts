import {useCallback, useEffect, useRef, useState} from 'react'

import {type MapPlanRepository, mapPlanRepository} from '../model/repository'
import type {MapPlanSnapshot} from '../model/types'
import {useMapStore} from '../model/useMapStore'
import {validateCitiesSpec, validatePlanSnapshot} from '../model/validation'

const POLL_INTERVAL_MS = 30_000

/** Обновление с сервера без сброса выбранного в UI дня (activeDate в JSON — дефолт при открытии). */
function mergeRemotePlanPreservingViewDay(
    current: MapPlanSnapshot,
    remote: MapPlanSnapshot,
): MapPlanSnapshot {
    if (remote.days.some((day) => day.date === current.activeDate)) {
        return {...remote, activeDate: current.activeDate}
    }
    return remote
}

/**
 * Синхронизирует состояние планировщика с репозиторием:
 * загрузка `plan.json` и `cities.json`, автообновление по хешу,
 * автосохранение черновика, публикация на GitHub с защитой от конфликта SHA и импорт JSON.
 */
export function useMapPersistence(
    preferRemote = true,
    repository: MapPlanRepository = mapPlanRepository,
) {
    const hydrate = useMapStore((s) => s.hydrate)
    const setCitiesSpec = useMapStore((s) => s.setCitiesSpec)
    const setStatus = useMapStore((s) => s.setStatus)
    const status = useMapStore((s) => s.status)
    const plan = useMapStore((s) => s.plan)
    const readOnly = useMapStore((s) => s.readOnly)
    const hydratedRef = useRef(false)
    const [isPublishing, setIsPublishing] = useState(false)

    useEffect(() => {
        let cancelled = false
        setStatus('loading')
        Promise.all([repository.load(preferRemote), repository.loadCitiesSpec()])
            .then(([loadedPlan, loadedCities]) => {
                if (cancelled) return
                hydratedRef.current = true
                setCitiesSpec(loadedCities, false)
                hydrate(loadedPlan)
            })
            .catch(() => {
                if (cancelled) return
                setStatus('error', 'Не удалось загрузить план карты.')
            })

        return () => {
            cancelled = true
        }
    }, [hydrate, preferRemote, repository, setCitiesSpec, setStatus])

    useEffect(() => {
        if (!preferRemote || status !== 'ready') return
        const intervalId = window.setInterval(() => {
            if (document.hidden) return
            void repository.checkRemoteUpdate().then((updated) => {
                if (!updated) return
                const current = useMapStore.getState().plan
                hydrate(mergeRemotePlanPreservingViewDay(current, updated))
            })
        }, POLL_INTERVAL_MS)
        return () => window.clearInterval(intervalId)
    }, [hydrate, preferRemote, repository, status])

    useEffect(() => {
        if (!hydratedRef.current || status !== 'ready' || readOnly) return
        const timer = window.setTimeout(() => {
            void repository.save(plan)
        }, 250)
        return () => window.clearTimeout(timer)
    }, [plan, readOnly, repository, status])

    const syncFromGitHub = useCallback(async () => {
        const [remotePlan, remoteCities] = await Promise.all([
            repository.load(true),
            repository.loadCitiesSpec(),
        ])
        setCitiesSpec(remoteCities, false)
        hydrate(remotePlan)
        await repository.save(remotePlan)
    }, [hydrate, repository, setCitiesSpec])

    const exportJson = useCallback(() => {
        const currentPlan = useMapStore.getState().plan
        const blob = new Blob([JSON.stringify(currentPlan, null, 2)], {
            type: 'application/json;charset=utf-8',
        })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `plan-${currentPlan.activeDate}.json`
        link.click()
        URL.revokeObjectURL(url)
    }, [])

    const importJsonFile = useCallback(
        async (file: File): Promise<{ok: boolean; kind?: 'plan' | 'cities'; errors: string[]}> => {
            try {
                const text = await file.text()
                const parsed: unknown = JSON.parse(text)

                if (
                    typeof parsed === 'object' &&
                    parsed !== null &&
                    !Array.isArray(parsed) &&
                    'cities' in parsed
                ) {
                    const validation = validateCitiesSpec(parsed)
                    if (!validation.ok) {
                        return {ok: false, kind: 'cities', errors: validation.errors}
                    }
                    setCitiesSpec(validation.specById, true)
                    return {ok: true, kind: 'cities', errors: []}
                }

                const validation = validatePlanSnapshot(parsed, true)
                if (!validation.ok || !validation.snapshot) {
                    return {ok: false, kind: 'plan', errors: validation.errors}
                }
                hydrate(validation.snapshot)
                await repository.save(validation.snapshot)
                return {ok: true, kind: 'plan', errors: []}
            } catch {
                return {ok: false, errors: ['Некорректный синтаксис JSON-файла.']}
            }
        },
        [hydrate, repository, setCitiesSpec],
    )

    const publishPlan = useCallback(
        async (
            token: string,
            forceOverwrite = false,
        ): Promise<{ok: boolean; isConflict?: boolean; error?: string}> => {
            setIsPublishing(true)
            try {
                const state = useMapStore.getState()
                await repository.publish(state.plan, token, forceOverwrite)
                if (state.citiesDirty) {
                    await repository.publishCitiesSpec(state.citiesSpec, token)
                    setCitiesSpec(state.citiesSpec, false)
                }
                return {ok: true}
            } catch (err) {
                const message = err instanceof Error ? err.message : 'Ошибка публикации на GitHub.'
                return {
                    ok: false,
                    isConflict: message.startsWith('CONFLICT:'),
                    error: message.replace(/^CONFLICT:\s*/, ''),
                }
            } finally {
                setIsPublishing(false)
            }
        },
        [repository, setCitiesSpec],
    )

    const resetPlan = useCallback(async () => {
        const fresh = await repository.reset()
        hydrate(fresh)
    }, [hydrate, repository])

    return {
        isPublishing,
        exportJson,
        importJsonFile,
        publishPlan,
        syncFromGitHub,
        resetPlan,
    }
}
