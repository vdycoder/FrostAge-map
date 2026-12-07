import {AlertCircle, Snowflake} from 'lucide-react'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'

import {Badge} from '@/shared/ui/badge'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'

import {useMapExport} from '../hooks/useMapExport'
import {useMapPersistence} from '../hooks/useMapPersistence'
import {useMapViewport} from '../hooks/useMapViewport'
import {FROZEN_ERA_NODES, TOP_15_ALLIANCES} from '../model/frozenEraSeed'
import type {MapCaptureStep} from '../model/types'
import {useMapStore} from '../model/useMapStore'
import {
    applyNodeOverrides,
    computeAllianceStats,
    computeDayDiff,
    getActiveDayPlan,
    getPreviousDayPlan,
    matchesNodeFilters,
} from '../utils/utils'
import {AllianceSidebar} from './AllianceSidebar'
import {CitiesSidebar} from './CitiesSidebar'
import {CityModal} from './CityModal'
import {CityTooltipCard} from './CityTooltipCard'
import {MapCanvas} from './MapCanvas'
import {MapToolbar} from './MapToolbar'
import {PublishDialog} from './PublishDialog'
import {UnderlayDialog} from './UnderlayDialog'

interface FrozenMapPageProps {
    initialReadOnly?: boolean
    lockedReadOnly?: boolean
}

/**
 * Главная страница планировщика распределения городов для Frozen Era (Сервер #43).
 * Поддерживает версионность по дням, режим Diff (было/стало с перезахватом A→B),
 * верифицированный импорт JSON и публикацию в GitHub.
 */
export function FrozenMapPage({
    initialReadOnly = false,
    lockedReadOnly = false,
}: FrozenMapPageProps) {
    const svgRef = useRef<SVGSVGElement | null>(null)
    const [underlayOpen, setUnderlayOpen] = useState(false)
    const [publishOpen, setPublishOpen] = useState(false)
    const [importFeedback, setImportFeedback] = useState<{ok: boolean; text: string} | null>(null)

    const status = useMapStore((s) => s.status)
    const errorMessage = useMapStore((s) => s.errorMessage)
    const plan = useMapStore((s) => s.plan)
    const tooltipNodeId = useMapStore((s) => s.tooltipNodeId)
    const modalNodeId = useMapStore((s) => s.modalNodeId)
    const readOnly = useMapStore((s) => s.readOnly)
    const showDiff = useMapStore((s) => s.showDiff)
    const filters = useMapStore((s) => s.filters)
    const layers = useMapStore((s) => s.layers)

    const setTitle = useMapStore((s) => s.setTitle)
    const setTooltipNodeId = useMapStore((s) => s.setTooltipNodeId)
    const setModalNodeId = useMapStore((s) => s.setModalNodeId)
    const setReadOnly = useMapStore((s) => s.setReadOnly)
    const setShowDiff = useMapStore((s) => s.setShowDiff)
    const setActiveDate = useMapStore((s) => s.setActiveDate)
    const addNextDay = useMapStore((s) => s.addNextDay)
    const removeActiveDay = useMapStore((s) => s.removeActiveDay)
    const assignNode = useMapStore((s) => s.assignNode)
    const setNodeNote = useMapStore((s) => s.setNodeNote)
    const setNodeCaptureStep = useMapStore((s) => s.setNodeCaptureStep)
    const updateNodeOverride = useMapStore((s) => s.updateNodeOverride)
    const resetNodeOverride = useMapStore((s) => s.resetNodeOverride)
    const clearAllAssignments = useMapStore((s) => s.clearAllAssignments)
    const setUnderlay = useMapStore((s) => s.setUnderlay)
    const clearUnderlay = useMapStore((s) => s.clearUnderlay)
    const setFilter = useMapStore((s) => s.setFilter)
    const toggleLayer = useMapStore((s) => s.toggleLayer)

    useEffect(() => {
        setReadOnly(initialReadOnly)
    }, [initialReadOnly, setReadOnly])

    const {isPublishing, exportJson, importJsonFile, publishPlan, resetPlan} =
        useMapPersistence(lockedReadOnly)
    const {
        viewport,
        zoomIn,
        zoomOut,
        resetViewport,
        handleWheel,
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
    } = useMapViewport()
    const {isExporting, exportError, exportPng} = useMapExport(svgRef)

    const effectiveNodes = useMemo(
        () => applyNodeOverrides(FROZEN_ERA_NODES, plan.nodeOverrides),
        [plan.nodeOverrides],
    )

    const activeDay = useMemo(() => getActiveDayPlan(plan), [plan])
    const prevDay = useMemo(() => getPreviousDayPlan(plan), [plan])

    const dayDiff = useMemo(() => {
        if (!prevDay) return null
        return computeDayDiff(prevDay.assignments, activeDay.assignments, effectiveNodes)
    }, [activeDay.assignments, effectiveNodes, prevDay])

    const statsByAlliance = useMemo(
        () => computeAllianceStats(TOP_15_ALLIANCES, effectiveNodes, activeDay.assignments),
        [activeDay.assignments, effectiveNodes],
    )

    const disconnectedNodeIds = useMemo(() => {
        const set = new Set<string>()
        for (const stats of Object.values(statsByAlliance)) {
            for (const id of stats.disconnectedNodeIds) {
                set.add(id)
            }
        }
        return set
    }, [statsByAlliance])

    const visibleNodeIds = useMemo(() => {
        const set = new Set<string>()
        for (const node of effectiveNodes) {
            if (matchesNodeFilters(node, filters, activeDay.assignments)) {
                set.add(node.id)
            }
        }
        return set
    }, [activeDay.assignments, effectiveNodes, filters])

    const tooltipNode = useMemo(
        () => effectiveNodes.find((node) => node.id === tooltipNodeId) ?? null,
        [effectiveNodes, tooltipNodeId],
    )

    const tooltipAlliance = useMemo(() => {
        if (!tooltipNode) return null
        const allianceId = activeDay.assignments[tooltipNode.id]
        if (!allianceId) return null
        return TOP_15_ALLIANCES.find((a) => a.id === allianceId) ?? null
    }, [activeDay.assignments, tooltipNode])

    const tooltipDiffEntry =
        tooltipNode && showDiff && dayDiff ? (dayDiff.byNodeId[tooltipNode.id] ?? null) : null

    const tooltipPrevAlliance = useMemo(() => {
        if (!tooltipDiffEntry?.prevAllianceId) return null
        return TOP_15_ALLIANCES.find((a) => a.id === tooltipDiffEntry.prevAllianceId) ?? null
    }, [tooltipDiffEntry])

    const modalNode = useMemo(
        () => effectiveNodes.find((node) => node.id === modalNodeId) ?? null,
        [effectiveNodes, modalNodeId],
    )

    const assignedCount = Object.keys(activeDay.assignments).length

    const handleSaveCity = useCallback(
        (
            nodeId: string,
            allianceId: string | null,
            note: string,
            captureStep: MapCaptureStep | null,
        ) => {
            assignNode(nodeId, allianceId)
            setNodeNote(nodeId, note)
            setNodeCaptureStep(nodeId, captureStep)
        },
        [assignNode, setNodeCaptureStep, setNodeNote],
    )

    const handleImportJson = useCallback(
        async (file: File) => {
            const result = await importJsonFile(file)
            if (result.ok) {
                setImportFeedback({ok: true, text: 'plan.json проверен и успешно загружен.'})
            } else {
                setImportFeedback({
                    ok: false,
                    text: `Ошибка верификации: ${result.errors.slice(0, 2).join(' ')}`,
                })
            }
            window.setTimeout(() => setImportFeedback(null), 6000)
        },
        [importJsonFile],
    )

    if (status === 'loading') {
        return (
            <div className="bg-background text-muted-foreground flex h-screen items-center justify-center text-sm">
                Загрузка карты Frozen Era...
            </div>
        )
    }

    if (status === 'error') {
        return (
            <div className="bg-background flex h-screen flex-col items-center justify-center gap-3 p-6 text-center">
                <AlertCircle className="text-destructive size-8" />
                <p className="text-foreground text-sm">
                    {errorMessage ?? 'Ошибка загрузки плана.'}
                </p>
                <Button onClick={() => void resetPlan()}>Сбросить и создать новый план</Button>
            </div>
        )
    }

    return (
        <div className="bg-background flex h-screen flex-col gap-2 overflow-hidden p-2.5">
            <header className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                    <div className="bg-primary/15 text-primary flex size-7 items-center justify-center rounded-lg">
                        <Snowflake className="size-4" />
                    </div>
                    <Input
                        value={plan.title}
                        disabled={readOnly}
                        onChange={(e) => setTitle(e.target.value)}
                        aria-label="Название плана карты"
                        className="hover:border-border focus-visible:border-ring h-7 w-72 border-transparent bg-transparent px-1.5 text-sm font-semibold"
                    />
                    <Badge variant="outline" className="text-xs">
                        {activeDay.date} · {activeDay.label}
                    </Badge>
                </div>

                <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                    <span>
                        Назначено: <strong className="text-foreground">{assignedCount}</strong> /{' '}
                        {effectiveNodes.length}
                    </span>
                    {exportError && (
                        <Badge variant="destructive" className="text-xs">
                            {exportError}
                        </Badge>
                    )}
                    {importFeedback && (
                        <Badge
                            variant={importFeedback.ok ? 'secondary' : 'destructive'}
                            className="text-xs"
                        >
                            {importFeedback.text}
                        </Badge>
                    )}
                </div>
            </header>

            <MapToolbar
                readOnly={readOnly}
                lockedReadOnly={lockedReadOnly}
                zoom={viewport.zoom}
                days={plan.days}
                activeDate={activeDay.date}
                hasPreviousDay={Boolean(prevDay)}
                showDiff={showDiff}
                diffCounts={
                    dayDiff
                        ? {
                              captured: dayDiff.capturedCount,
                              transfer: dayDiff.transferCount,
                              released: dayDiff.releasedCount,
                          }
                        : null
                }
                filters={filters}
                layers={layers}
                isExporting={isExporting}
                hasUnderlay={Boolean(plan.underlay.imageDataUrl)}
                onReadOnlyChange={setReadOnly}
                onSelectDate={setActiveDate}
                onAddNextDay={() => addNextDay()}
                onRemoveActiveDay={removeActiveDay}
                onShowDiffChange={setShowDiff}
                onZoomIn={zoomIn}
                onZoomOut={zoomOut}
                onResetViewport={resetViewport}
                onFilterChange={setFilter}
                onToggleLayer={toggleLayer}
                onOpenUnderlay={() => setUnderlayOpen(true)}
                onOpenPublish={() => setPublishOpen(true)}
                onExportPng={() => void exportPng(`last-asylum-${activeDay.date}`)}
                onExportJson={exportJson}
                onImportJson={(file) => void handleImportJson(file)}
                onClearAssignments={clearAllAssignments}
            />

            <main className="flex min-h-0 flex-1 gap-2">
                <AllianceSidebar
                    alliances={TOP_15_ALLIANCES}
                    statsByAlliance={statsByAlliance}
                    highlightAllianceId={filters.highlightAllianceId}
                    onToggleHighlight={(id) => setFilter('highlightAllianceId', id)}
                />

                <div className="relative min-w-0 flex-1">
                    <MapCanvas
                        svgRef={svgRef}
                        title={plan.title}
                        activeDateLabel={`${activeDay.date} · ${activeDay.label}`}
                        nodes={effectiveNodes}
                        visibleNodeIds={visibleNodeIds}
                        alliances={TOP_15_ALLIANCES}
                        assignments={activeDay.assignments}
                        capturePlan={activeDay.capturePlan}
                        disconnectedNodeIds={disconnectedNodeIds}
                        selectedNodeId={tooltipNodeId ?? modalNodeId}
                        showDiff={showDiff}
                        diffByNodeId={dayDiff?.byNodeId ?? null}
                        layers={layers}
                        underlay={plan.underlay}
                        viewport={viewport}
                        onNodeClick={setTooltipNodeId}
                        onWheel={handleWheel}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onHideLegend={() => toggleLayer('showLegend')}
                    />
                    {tooltipNode && (
                        <CityTooltipCard
                            node={tooltipNode}
                            alliance={tooltipAlliance}
                            prevAlliance={tooltipPrevAlliance}
                            diffEntry={tooltipDiffEntry}
                            captureStep={activeDay.capturePlan[tooltipNode.id] ?? null}
                            note={activeDay.notes[tooltipNode.id] ?? ''}
                            readOnly={readOnly}
                            onEdit={() => setModalNodeId(tooltipNode.id)}
                            onClose={() => setTooltipNodeId(null)}
                        />
                    )}
                </div>

                <CitiesSidebar
                    nodes={effectiveNodes}
                    alliances={TOP_15_ALLIANCES}
                    assignments={activeDay.assignments}
                    overrides={plan.nodeOverrides}
                    selectedNodeId={tooltipNodeId ?? modalNodeId}
                    readOnly={readOnly}
                    onSelectNode={setTooltipNodeId}
                    onUpdateOverride={updateNodeOverride}
                    onResetOverride={resetNodeOverride}
                />
            </main>

            <footer className="text-muted-foreground flex items-center justify-between px-1 text-[11px]">
                <span>Last Asylum: Plague · Сервер #43 · Топ-15 альянсов · Frozen Era</span>
                <span className="text-foreground/80 font-medium">© by Yopta</span>
            </footer>

            <CityModal
                key={modalNode?.id ?? 'closed'}
                node={modalNode}
                alliances={TOP_15_ALLIANCES}
                assignedAllianceId={
                    modalNode ? (activeDay.assignments[modalNode.id] ?? null) : null
                }
                captureStep={modalNode ? (activeDay.capturePlan[modalNode.id] ?? null) : null}
                note={modalNode ? (activeDay.notes[modalNode.id] ?? '') : ''}
                readOnly={readOnly}
                onClose={() => setModalNodeId(null)}
                onSave={handleSaveCity}
            />

            <PublishDialog
                open={publishOpen}
                onOpenChange={setPublishOpen}
                isPublishing={isPublishing}
                onPublish={publishPlan}
            />

            <UnderlayDialog
                open={underlayOpen}
                onOpenChange={setUnderlayOpen}
                underlay={plan.underlay}
                onUpdateUnderlay={setUnderlay}
                onClearUnderlay={clearUnderlay}
            />
        </div>
    )
}
