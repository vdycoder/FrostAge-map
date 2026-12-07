import {memo, useMemo} from 'react'
import type {PointerEvent, RefObject, WheelEvent} from 'react'

import type {MapViewport} from '../hooks/useMapViewport'
import type {
    Alliance,
    MapCaptureStep,
    MapNode,
    MapUnderlayConfig,
    NodeDiffEntry,
} from '../model/types'
import type {MapLayers} from '../model/useMapStore'
import {buildUniqueEdges, formatNodeLevel, splitSquarePolygon} from '../utils/utils'
import {MapNodeIcon} from './MapIcons'

interface MapCanvasProps {
    svgRef: RefObject<SVGSVGElement | null>
    title: string
    activeDateLabel: string
    nodes: readonly MapNode[]
    visibleNodeIds: ReadonlySet<string>
    alliances: readonly Alliance[]
    assignments: Record<string, string>
    capturePlan: Record<string, MapCaptureStep>
    adjacencyViolationIds: ReadonlySet<string>
    selectedNodeId: string | null
    showDiff: boolean
    diffByNodeId: Record<string, NodeDiffEntry> | null
    layers: MapLayers
    underlay: MapUnderlayConfig
    viewport: MapViewport
    onNodeClick: (nodeId: string) => void
    onWheel: (event: WheelEvent<SVGSVGElement>) => void
    onPointerDown: (event: PointerEvent<SVGSVGElement>) => void
    onPointerMove: (event: PointerEvent<SVGSVGElement>) => void
    onPointerUp: (event: PointerEvent<SVGSVGElement>) => void
    onHideLegend?: () => void
}

/**
 * Интерактивная квадратная карта Frozen Era (13×13 = 169 территорий).
 * В режиме Diff показывает новые захваты (+TAG), снятия (−TAG) и перезахваты (диагональный
 * сплит A→B с жирной рамкой нового владельца B).
 */
export const MapCanvas = memo(function MapCanvas({
    svgRef,
    title,
    activeDateLabel,
    nodes,
    visibleNodeIds,
    alliances,
    assignments,
    capturePlan,
    adjacencyViolationIds,
    selectedNodeId,
    showDiff,
    diffByNodeId,
    layers,
    underlay,
    viewport,
    onNodeClick,
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onHideLegend,
}: MapCanvasProps) {
    const allianceById = useMemo(() => {
        const map = new Map<string, Alliance>()
        for (const alliance of alliances) {
            map.set(alliance.id, alliance)
        }
        return map
    }, [alliances])

    const edges = useMemo(() => buildUniqueEdges(nodes), [nodes])
    const territoryNodes = useMemo(() => nodes.filter((n) => Boolean(n.territoryPolygon)), [nodes])

    const assignedAlliances = useMemo(() => {
        const usedIds = new Set(Object.values(assignments))
        return alliances.filter((a) => usedIds.has(a.id))
    }, [alliances, assignments])

    const isDiffActive = Boolean(showDiff && diffByNodeId)
    const transform = `translate(${500 + viewport.panX * viewport.zoom}, ${500 + viewport.panY * viewport.zoom}) scale(${viewport.zoom}) translate(-500, -500)`

    return (
        <div className="border-border/80 relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border bg-[#060d19]">
            <svg
                ref={svgRef}
                viewBox="0 0 1000 1000"
                className="aspect-square h-full max-h-full w-full max-w-full cursor-grab touch-none select-none"
                onWheel={onWheel}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                role="img"
                aria-label="Квадратная карта распределения территорий Frozen Era"
            >
                <defs>
                    <pattern
                        id="releasedHatch"
                        width="8"
                        height="8"
                        patternTransform="rotate(45 0 0)"
                        patternUnits="userSpaceOnUse"
                    >
                        <rect width="8" height="8" fill="#0d1728" />
                        <line x1="0" y1="0" x2="0" y2="8" stroke="#64748b" strokeWidth="2.5" />
                    </pattern>
                </defs>

                <rect x="0" y="0" width="1000" height="1000" fill="#081120" />

                <g data-export-viewport="true" transform={transform}>
                    {layers.showUnderlay && underlay.imageDataUrl && (
                        <image
                            href={underlay.imageDataUrl}
                            x={underlay.offsetX + (1000 - 1000 * underlay.scale) / 2}
                            y={underlay.offsetY + (1000 - 1000 * underlay.scale) / 2}
                            width={1000 * underlay.scale}
                            height={1000 * underlay.scale}
                            opacity={underlay.opacity}
                            preserveAspectRatio="xMidYMid meet"
                        />
                    )}

                    {/* Слой 1: Чёткие квадратные полигоны 169 территорий + визуализация Diff */}
                    <g>
                        {territoryNodes.map((node) => {
                            const assignedId = assignments[node.id]
                            const alliance = assignedId ? allianceById.get(assignedId) : null
                            const diff = isDiffActive ? diffByNodeId?.[node.id] : undefined
                            const prevAlliance = diff?.prevAllianceId
                                ? allianceById.get(diff.prevAllianceId)
                                : null
                            const isVisible = visibleNodeIds.has(node.id)
                            const isSelected = selectedNodeId === node.id

                            const neutralFill =
                                node.kind === 'royal_city'
                                    ? '#17253d'
                                    : node.level % 2 === 0
                                      ? '#0d1a2e'
                                      : '#11223a'

                            // Режим перезахвата (A -> B): диагональный сплит квадрата + жирная рамка нового владельца B
                            if (diff?.kind === 'transfer' && prevAlliance && alliance) {
                                const halves = splitSquarePolygon(node.territoryPolygon)
                                return (
                                    <g
                                        key={`terr-${node.id}`}
                                        data-map-node="true"
                                        data-node-id={node.id}
                                        opacity={isVisible ? 1 : 0.15}
                                        className="cursor-pointer"
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            onNodeClick(node.id)
                                        }}
                                    >
                                        <title>
                                            {`${node.name} (${formatNodeLevel(node.level)})\nПЕРЕЗАХВАТ: [${prevAlliance.tag}] → [${alliance.tag}] (захватывает ${alliance.name})`}
                                        </title>
                                        {halves && (
                                            <>
                                                <polygon
                                                    points={halves.topLeft}
                                                    fill={prevAlliance.color}
                                                    fillOpacity={0.28}
                                                />
                                                <polygon
                                                    points={halves.bottomRight}
                                                    fill={alliance.color}
                                                    fillOpacity={0.62}
                                                />
                                            </>
                                        )}
                                        <polygon
                                            points={node.territoryPolygon}
                                            fill="none"
                                            stroke={isSelected ? '#ffffff' : alliance.color}
                                            strokeWidth={isSelected ? 4 : 3.6}
                                            strokeLinejoin="round"
                                        />
                                    </g>
                                )
                            }

                            const isDimmedByDiff = isDiffActive && diff?.kind === 'unchanged'
                            const isReleased = diff?.kind === 'released'
                            const isCaptured = diff?.kind === 'captured'

                            const fill = isReleased
                                ? 'url(#releasedHatch)'
                                : alliance
                                  ? alliance.color
                                  : neutralFill

                            const fillOpacity = !isVisible
                                ? 0.1
                                : isDimmedByDiff
                                  ? alliance
                                      ? 0.12
                                      : 0.45
                                  : isCaptured
                                    ? 0.48
                                    : isReleased
                                      ? 0.85
                                      : alliance
                                        ? 0.28
                                        : underlay.imageDataUrl && layers.showUnderlay
                                          ? 0.22
                                          : 0.9

                            const stroke = isSelected
                                ? '#ffffff'
                                : isReleased && prevAlliance
                                  ? prevAlliance.color
                                  : alliance
                                    ? alliance.color
                                    : '#2c415e'

                            const strokeWidth = isSelected
                                ? 3.5
                                : isCaptured
                                  ? 3.4
                                  : isReleased
                                    ? 2.2
                                    : isDimmedByDiff
                                      ? 0.9
                                      : alliance
                                        ? 2.6
                                        : 1.1

                            return (
                                <polygon
                                    key={`terr-${node.id}`}
                                    data-map-node="true"
                                    data-node-id={node.id}
                                    points={node.territoryPolygon}
                                    fill={fill}
                                    fillOpacity={fillOpacity}
                                    stroke={stroke}
                                    strokeWidth={strokeWidth}
                                    strokeDasharray={isReleased ? '5 3' : undefined}
                                    strokeLinejoin="round"
                                    className="cursor-pointer transition-opacity hover:brightness-125"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        onNodeClick(node.id)
                                    }}
                                >
                                    <title>
                                        {`${node.name} (${formatNodeLevel(node.level)}) [${node.x}:${node.y}]\nПроизводство / баф: ${node.production}\nВладелец: ${alliance ? `[${alliance.tag}] ${alliance.name}` : 'Свободен'}`}
                                    </title>
                                </polygon>
                            )
                        })}
                    </g>

                    {/* Слой 2: Чёткие рамки квадратных поясов Lv.1..Lv.6 и центра (сетка 13×13) */}
                    <g pointerEvents="none" fill="none">
                        {[6.5, 5.5, 4.5, 3.5, 2.5, 1.5, 0.5].map((cellsHalf, idx) => {
                            const half = (cellsHalf * 1000) / 13
                            return (
                                <rect
                                    key={cellsHalf}
                                    x={500 - half}
                                    y={500 - half}
                                    width={half * 2}
                                    height={half * 2}
                                    stroke={idx === 6 ? '#fbbf24' : '#475569'}
                                    strokeOpacity={idx === 6 ? 0.85 : 0.55}
                                    strokeWidth={idx === 0 || idx === 6 ? 2 : 1.1}
                                />
                            )
                        })}
                    </g>

                    {/* Слой 3: Опциональные линии цепочек захвата */}
                    {layers.showChains && (
                        <g pointerEvents="none">
                            {edges.map(([a, b]) => {
                                const ownerA = assignments[a.id]
                                const ownerB = assignments[b.id]
                                const sharedOwner = ownerA && ownerA === ownerB ? ownerA : null
                                const alliance = sharedOwner ? allianceById.get(sharedOwner) : null
                                return (
                                    <line
                                        key={`${a.id}-${b.id}`}
                                        x1={a.x}
                                        y1={a.y}
                                        x2={b.x}
                                        y2={b.y}
                                        stroke={alliance ? alliance.color : '#64748b'}
                                        strokeOpacity={alliance ? 0.85 : 0.28}
                                        strokeWidth={alliance ? 2 : 0.8}
                                    />
                                )
                            })}
                        </g>
                    )}

                    {/* Слой 4: Иконки и подписи городов */}
                    <g>
                        {nodes.map((node) => {
                            const assignedId = assignments[node.id]
                            const alliance = assignedId ? allianceById.get(assignedId) : null
                            const captureStep = capturePlan[node.id]
                            const diff = isDiffActive ? diffByNodeId?.[node.id] : undefined
                            const prevAlliance = diff?.prevAllianceId
                                ? allianceById.get(diff.prevAllianceId)
                                : null
                            const isVisible = visibleNodeIds.has(node.id)
                            const isSelected = selectedNodeId === node.id
                            const hasAdjacencyViolation = adjacencyViolationIds.has(node.id)
                            const isDimmedByDiff = isDiffActive && diff?.kind === 'unchanged'

                            const fillColor = alliance
                                ? alliance.color
                                : node.kind === 'royal_city'
                                  ? '#334155'
                                  : node.kind === 'city'
                                    ? '#1e3a5f'
                                    : '#1e293b'

                            const strokeColor = alliance
                                ? '#ffffff'
                                : node.kind === 'royal_city'
                                  ? '#fbbf24'
                                  : '#94a3b8'

                            const primaryLabel =
                                diff?.kind === 'transfer' && prevAlliance && alliance
                                    ? `${prevAlliance.tag}→${alliance.tag}`
                                    : diff?.kind === 'captured' && alliance
                                      ? `+${alliance.tag}`
                                      : diff?.kind === 'released' && prevAlliance
                                        ? `−${prevAlliance.tag}`
                                        : alliance
                                          ? `[${alliance.tag}] ${formatNodeLevel(node.level)}`
                                          : formatNodeLevel(node.level)

                            return (
                                <g
                                    key={node.id}
                                    data-map-node="true"
                                    data-node-id={node.id}
                                    transform={`translate(${node.x}, ${node.y})`}
                                    opacity={!isVisible ? 0.16 : isDimmedByDiff ? 0.42 : 1}
                                    className="cursor-pointer"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        onNodeClick(node.id)
                                    }}
                                >
                                    <title>
                                        {`${node.name} (${formatNodeLevel(node.level)}) [${node.x}:${node.y}]\nПроизводство / баф: ${node.production}\nСопротивление: ${node.requiredResistance}\nВладелец: ${alliance ? `[${alliance.tag}] ${alliance.name}` : 'Свободен'}`}
                                    </title>
                                    <MapNodeIcon
                                        kind={node.kind}
                                        level={node.level}
                                        fillColor={fillColor}
                                        strokeColor={strokeColor}
                                        isSelected={isSelected}
                                    />
                                    {hasAdjacencyViolation && (
                                        <g transform="translate(-24, -24)" pointerEvents="none">
                                            <polygon
                                                points="0,-10 10,8 -10,8"
                                                fill="#facc15"
                                                stroke="#050b16"
                                                strokeWidth={1.8}
                                                strokeLinejoin="round"
                                            />
                                            <text
                                                y={5}
                                                textAnchor="middle"
                                                fill="#050b16"
                                                fontSize={11}
                                                fontWeight={900}
                                            >
                                                !
                                            </text>
                                        </g>
                                    )}
                                    {captureStep && (
                                        <g transform="translate(24, -24)" pointerEvents="none">
                                            <circle
                                                r={10.5}
                                                fill={alliance ? alliance.color : '#38bdf8'}
                                                stroke="#ffffff"
                                                strokeWidth={1.6}
                                            />
                                            <text
                                                y={3.5}
                                                textAnchor="middle"
                                                fill="#ffffff"
                                                fontSize={captureStep.order >= 100 ? 7.5 : 9.5}
                                                fontWeight={800}
                                                paintOrder="stroke"
                                                stroke="#050b16"
                                                strokeWidth={2}
                                            >
                                                {captureStep.order}
                                            </text>
                                        </g>
                                    )}
                                    {layers.showLabels && (
                                        <g pointerEvents="none">
                                            <text
                                                y={
                                                    node.kind === 'royal_city'
                                                        ? 34
                                                        : node.level >= 5
                                                          ? 21
                                                          : 15.5
                                                }
                                                textAnchor="middle"
                                                fill={
                                                    diff?.kind === 'transfer'
                                                        ? '#fef08a'
                                                        : diff?.kind === 'captured'
                                                          ? '#86efac'
                                                          : diff?.kind === 'released'
                                                            ? '#fca5a5'
                                                            : alliance
                                                              ? '#ffffff'
                                                              : '#cbd5e1'
                                                }
                                                fontSize={
                                                    node.kind === 'royal_city'
                                                        ? 11
                                                        : node.level >= 5
                                                          ? 8.5
                                                          : 7
                                                }
                                                fontWeight={
                                                    alliance ||
                                                    node.level >= 5 ||
                                                    (diff && diff.kind !== 'unchanged')
                                                        ? 700
                                                        : 500
                                                }
                                                paintOrder="stroke"
                                                stroke="#050b16"
                                                strokeWidth={2.4}
                                            >
                                                {primaryLabel}
                                            </text>
                                            {(node.level >= 5 || viewport.zoom >= 1.5) && (
                                                <text
                                                    y={
                                                        node.kind === 'royal_city'
                                                            ? 45
                                                            : node.level >= 5
                                                              ? 30
                                                              : 23
                                                    }
                                                    textAnchor="middle"
                                                    fill="#94a3b8"
                                                    fontSize={node.level >= 5 ? 6.8 : 5.8}
                                                    paintOrder="stroke"
                                                    stroke="#050b16"
                                                    strokeWidth={2}
                                                >
                                                    {node.name.slice(0, 18)}
                                                </text>
                                            )}
                                        </g>
                                    )}
                                </g>
                            )
                        })}
                    </g>
                </g>

                {/* Легенда для PNG-экспорта */}
                {layers.showLegend && (
                    <g transform="translate(14, 14)" pointerEvents="none">
                        <rect
                            x="0"
                            y="0"
                            width="238"
                            height={
                                44 + assignedAlliances.length * 18 + (isDiffActive ? 42 : 0) + 8
                            }
                            rx="8"
                            fill="#060d19"
                            fillOpacity="0.9"
                            stroke="#1e293b"
                            strokeWidth="1.2"
                        />
                        {onHideLegend && (
                            <g
                                data-export-hide="true"
                                transform="translate(216, 8)"
                                pointerEvents="all"
                                className="cursor-pointer"
                                role="button"
                                aria-label="Скрыть легенду"
                                onClick={(event) => {
                                    event.stopPropagation()
                                    onHideLegend()
                                }}
                                onPointerDown={(event) => event.stopPropagation()}
                            >
                                <rect
                                    x="-4"
                                    y="-6"
                                    width="22"
                                    height="22"
                                    rx="5"
                                    fill="#1e293b"
                                    stroke="#334155"
                                    strokeWidth="1"
                                />
                                <text
                                    x="7"
                                    y="9"
                                    textAnchor="middle"
                                    fill="#cbd5e1"
                                    fontSize="14"
                                    fontWeight="700"
                                >
                                    ×
                                </text>
                            </g>
                        )}
                        <text x="10" y="18" fill="#f8fafc" fontSize="10.5" fontWeight="700">
                            {title.slice(0, 32)}
                        </text>
                        <text x="10" y="33" fill="#38bdf8" fontSize="9.5" fontWeight="600">
                            {activeDateLabel}
                            {isDiffActive ? ' · Режим Diff' : ''}
                        </text>
                        {assignedAlliances.map((alliance, idx) => (
                            <g key={alliance.id} transform={`translate(10, ${44 + idx * 18})`}>
                                <rect width="11" height="11" rx="2.5" fill={alliance.color} />
                                <text x="16" y="9.5" fill="#e2e8f0" fontSize="10" fontWeight="600">
                                    #{alliance.rank} [{alliance.tag}] {alliance.name.slice(0, 16)}
                                </text>
                            </g>
                        ))}
                        {isDiffActive && (
                            <g
                                transform={`translate(10, ${48 + assignedAlliances.length * 18})`}
                                fontSize="9"
                                fill="#cbd5e1"
                            >
                                <text y="8">+TAG — новый захват</text>
                                <text y="21" fill="#fef08a">
                                    A→B + рамка B — перезахват (берёт B)
                                </text>
                                <text y="34" fill="#fca5a5">
                                    −TAG (штрих) — освобождение
                                </text>
                            </g>
                        )}
                    </g>
                )}

                <g transform="translate(892, 966)" pointerEvents="none">
                    <rect
                        x="0"
                        y="0"
                        width="94"
                        height="22"
                        rx="6"
                        fill="#060d19"
                        fillOpacity="0.86"
                        stroke="#1e293b"
                        strokeWidth="1"
                    />
                    <text
                        x="47"
                        y="14.5"
                        textAnchor="middle"
                        fill="#94a3b8"
                        fontSize="10.5"
                        fontWeight="600"
                    >
                        by Yopta
                    </text>
                </g>
            </svg>
        </div>
    )
})
