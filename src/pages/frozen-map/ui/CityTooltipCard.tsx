import {
    AlertTriangle,
    ArrowRight,
    CalendarClock,
    Compass,
    Flame,
    Pencil,
    ShieldAlert,
    Sparkles,
    X,
} from 'lucide-react'

import {Badge} from '@/shared/ui/badge'
import {Button} from '@/shared/ui/button'

import {getFurnaceRequirement} from '../model/captureRules'
import {getSectorLabel} from '../model/frozenEraSeed'
import type {Alliance, MapCaptureStep, MapNode, NodeDiffEntry} from '../model/types'
import {formatCoords, formatNodeLevel, getNodeKindLabel} from '../utils/utils'

interface CityTooltipCardProps {
    node: MapNode
    alliance: Alliance | null
    prevAlliance: Alliance | null
    diffEntry: NodeDiffEntry | null
    captureStep: MapCaptureStep | null
    hasAdjacencyViolation: boolean
    note: string
    readOnly: boolean
    onEdit: () => void
    onClose: () => void
}

/**
 * Всплывающий тултип по клику на город/территорию: краткое описание, баф,
 * требуемое сопротивление, удерживающий альянс и кнопка «Изменить» для открытия модалки.
 */
export function CityTooltipCard({
    node,
    alliance,
    prevAlliance,
    diffEntry,
    captureStep,
    hasAdjacencyViolation,
    note,
    readOnly,
    onEdit,
    onClose,
}: CityTooltipCardProps) {
    const furnace = getFurnaceRequirement(node.kind, node.requiredResistance)
    return (
        <section
            aria-label={`Информация о городе ${node.name}`}
            className="border-border bg-card/95 absolute top-3 right-3 z-20 w-80 rounded-xl border p-3.5 shadow-2xl backdrop-blur-md"
        >
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary" className="text-[11px] font-bold">
                            {formatNodeLevel(node.level)}
                        </Badge>
                        <span className="text-muted-foreground text-[11px]">
                            {getNodeKindLabel(node.kind)}
                        </span>
                        <span className="text-muted-foreground inline-flex items-center gap-0.5 font-mono text-[11px]">
                            <Compass className="size-3" />
                            {getSectorLabel(node.sector)} · {formatCoords(node.x, node.y)}
                        </span>
                    </div>
                    <h3 className="text-foreground mt-1 truncate text-sm font-semibold">
                        {node.name}
                    </h3>
                </div>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-6 shrink-0"
                    onClick={onClose}
                    aria-label="Закрыть подсказку"
                >
                    <X className="size-3.5" />
                </Button>
            </div>

            <div className="mt-2.5 space-y-2 text-xs">
                <div className="border-border/70 bg-background/60 rounded-lg border p-2">
                    <div className="text-primary flex items-center gap-1 font-medium">
                        <Sparkles className="size-3" />
                        Производство и баф
                    </div>
                    <p className="text-foreground/90 mt-0.5">{node.production}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-cyan-300">
                            <ShieldAlert className="size-3" />
                            {node.requiredResistance}
                        </span>
                        {node.fireCrystalsPerHour > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-amber-300">
                                <Flame className="size-3" />+{node.fireCrystalsPerHour}/ч
                            </span>
                        )}
                    </div>
                    <div
                        className={`mt-1 text-[11px] font-medium ${
                            furnace.deficitAtMaxFurnace > 0
                                ? 'text-amber-300'
                                : furnace.minFurnaceLevel
                                  ? 'text-orange-300'
                                  : 'text-emerald-300'
                        }`}
                    >
                        🔥 {furnace.label}
                    </div>
                    {furnace.riskyLabel && (
                        <p className="mt-0.5 text-[10.5px] leading-snug text-amber-200/85">
                            ⚠️ {furnace.riskyLabel}
                        </p>
                    )}
                </div>

                {hasAdjacencyViolation && (
                    <div className="flex items-start gap-2 rounded-lg border border-yellow-400/50 bg-yellow-950/35 px-2.5 py-2 text-[11px] text-yellow-200">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-yellow-400" />
                        <span>
                            Нет касания территории: для захвата {formatNodeLevel(node.level)} нужна
                            смежная клетка этого альянса.
                        </span>
                    </div>
                )}

                <div className="border-border/70 bg-background/50 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2">
                    <span className="text-muted-foreground">Удерживает:</span>
                    {alliance ? (
                        <span
                            className="inline-flex items-center gap-1.5 font-semibold"
                            style={{color: alliance.color}}
                        >
                            <span
                                className="size-2.5 shrink-0 rounded-xs border border-white/40"
                                style={{backgroundColor: alliance.color}}
                            />
                            #{alliance.rank} [{alliance.tag}] {alliance.name}
                        </span>
                    ) : (
                        <span className="text-muted-foreground font-medium">Свободен</span>
                    )}
                </div>

                {diffEntry && diffEntry.kind !== 'unchanged' && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-2 text-[11px]">
                        {diffEntry.kind === 'transfer' && prevAlliance && alliance && (
                            <div className="space-y-1">
                                <div className="font-semibold text-amber-300">
                                    Перезахват (смена владельца)
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span style={{color: prevAlliance.color}}>
                                        [{prevAlliance.tag}]
                                    </span>
                                    <ArrowRight className="text-muted-foreground size-3" />
                                    <span className="font-bold" style={{color: alliance.color}}>
                                        [{alliance.tag}] {alliance.name}
                                    </span>
                                </div>
                            </div>
                        )}
                        {diffEntry.kind === 'captured' && alliance && (
                            <div className="font-semibold text-emerald-300">
                                Новый захват: [{alliance.tag}] {alliance.name}
                            </div>
                        )}
                        {diffEntry.kind === 'released' && prevAlliance && (
                            <div className="font-semibold text-red-300">
                                Освобождение: [{prevAlliance.tag}] → Свободен
                            </div>
                        )}
                    </div>
                )}

                {captureStep && (
                    <div className="flex items-start gap-2 rounded-lg border border-sky-500/40 bg-sky-950/35 px-2.5 py-2 text-[11px]">
                        <span
                            className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-white text-xs font-extrabold text-white shadow-sm"
                            style={{backgroundColor: alliance ? alliance.color : '#38bdf8'}}
                        >
                            {captureStep.order}
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 font-semibold text-sky-200">
                                <CalendarClock className="size-3" />
                                Очерёдность захвата: #{captureStep.order}
                            </div>
                            <p className="text-foreground/90 mt-0.5">
                                {captureStep.event || 'Ивент не указан'}
                            </p>
                        </div>
                    </div>
                )}

                {note && (
                    <p className="bg-background/40 text-muted-foreground rounded-md px-2 py-1.5 text-[11px]">
                        Заметка: {note}
                    </p>
                )}
            </div>

            {!readOnly && (
                <div className="mt-3 flex justify-end">
                    <Button type="button" size="sm" className="h-8 w-full gap-1.5" onClick={onEdit}>
                        <Pencil className="size-3.5" />
                        Изменить
                    </Button>
                </div>
            )}
        </section>
    )
}
