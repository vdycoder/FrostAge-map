import {
    AlertTriangle,
    CalendarClock,
    Compass,
    Flame,
    Shield,
    ShieldAlert,
    Sparkles,
} from 'lucide-react'
import {useState} from 'react'

import {APP_CONFIG} from '@/shared/config'
import {Badge} from '@/shared/ui/badge'
import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'
import {Textarea} from '@/shared/ui/textarea'

import {getFurnaceRequirement, hasValidCaptureAdjacency} from '../model/captureRules'
import {getSectorLabel} from '../model/frozenEraSeed'
import type {Alliance, MapCaptureStep, MapNode} from '../model/types'
import {formatCoords, formatNodeLevel, getNodeKindLabel} from '../utils/utils'

interface CityModalProps {
    node: MapNode | null
    allNodes: readonly MapNode[]
    assignments: Record<string, string>
    alliances: readonly Alliance[]
    assignedAllianceId: string | null
    captureStep: MapCaptureStep | null
    note: string
    readOnly: boolean
    onClose: () => void
    onSave: (
        nodeId: string,
        allianceId: string | null,
        note: string,
        captureStep: MapCaptureStep | null,
    ) => void
}

const UNASSIGNED_VALUE = '__unassigned__'

/**
 * Модальное окно редактирования города: назначение альянса из Топ-15,
 * очерёдность захвата (номер + ивент) и заметка офицера.
 */
export function CityModal({
    node,
    allNodes,
    assignments,
    alliances,
    assignedAllianceId,
    captureStep,
    note,
    readOnly,
    onClose,
    onSave,
}: CityModalProps) {
    const [draftAllianceId, setDraftAllianceId] = useState<string | null>(assignedAllianceId)
    const [draftOrder, setDraftOrder] = useState<string>(
        captureStep ? String(captureStep.order) : '',
    )
    const [draftEvent, setDraftEvent] = useState<string>(captureStep?.event ?? '')
    const [draftNote, setDraftNote] = useState(note)

    const furnace = node ? getFurnaceRequirement(node.kind, node.requiredResistance) : null
    const draftAdjacencyWarning =
        node && draftAllianceId
            ? !hasValidCaptureAdjacency(
                  node,
                  draftAllianceId,
                  assignments,
                  allNodes,
                  APP_CONFIG.captureRules.allowDiagonalAdjacency,
              )
            : false

    const handleConfirm = () => {
        if (!node) return
        const parsedOrder = Number(draftOrder.trim())
        const nextStep: MapCaptureStep | null =
            draftOrder.trim().length > 0 && Number.isFinite(parsedOrder) && parsedOrder >= 1
                ? {order: Math.min(999, Math.trunc(parsedOrder)), event: draftEvent.trim()}
                : null

        onSave(node.id, draftAllianceId, draftNote, nextStep)
        onClose()
    }

    return (
        <Dialog open={Boolean(node)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                {node && (
                    <>
                        <DialogHeader>
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="secondary" className="text-xs font-bold">
                                    {formatNodeLevel(node.level)}
                                </Badge>
                                <Badge variant="outline" className="gap-1 text-xs">
                                    <Shield className="size-3" />
                                    {getNodeKindLabel(node.kind)}
                                </Badge>
                                <Badge variant="outline" className="gap-1 text-xs">
                                    <Compass className="size-3" />
                                    {getSectorLabel(node.sector)} · {formatCoords(node.x, node.y)}
                                </Badge>
                            </div>
                            <DialogTitle className="pt-1 text-lg">{node.name}</DialogTitle>
                            <DialogDescription className="sr-only">
                                Назначение альянса из Топ-15 и очерёдности захвата
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
                            <div className="border-border/80 bg-background/60 rounded-lg border p-3">
                                <div className="text-primary flex items-center gap-1.5 text-xs font-semibold">
                                    <Sparkles className="size-3.5" />
                                    Производство и баф города
                                </div>
                                <p className="text-foreground mt-1 text-sm font-medium">
                                    {node.bonusLabel}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                                    <span className="inline-flex items-center gap-1 text-cyan-300">
                                        <ShieldAlert className="size-3.5" />
                                        Сопротивление: {node.requiredResistance}
                                    </span>
                                    {node.fireCrystalsPerHour > 0 && (
                                        <span className="inline-flex items-center gap-1 text-amber-300">
                                            <Flame className="size-3.5" />+
                                            {node.fireCrystalsPerHour} Fire Crystals / ч
                                        </span>
                                    )}
                                </div>
                                {furnace && (
                                    <div className="mt-1.5 space-y-0.5">
                                        <div
                                            className={`text-xs font-medium ${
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
                                            <p className="text-[11px] text-amber-200/85">
                                                ⚠️ {furnace.riskyLabel}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="city-alliance-select">
                                    Альянс (Топ-15 · Сервер #43)
                                </Label>
                                <Select
                                    disabled={readOnly}
                                    value={draftAllianceId ?? UNASSIGNED_VALUE}
                                    onValueChange={(value) =>
                                        setDraftAllianceId(
                                            value === UNASSIGNED_VALUE ? null : value,
                                        )
                                    }
                                >
                                    <SelectTrigger id="city-alliance-select" className="w-full">
                                        <SelectValue placeholder="Выберите альянс" />
                                    </SelectTrigger>
                                    <SelectContent position="popper" sideOffset={4}>
                                        <SelectItem value={UNASSIGNED_VALUE}>
                                            Свободен (нейтральный)
                                        </SelectItem>
                                        {alliances.map((alliance) => (
                                            <SelectItem key={alliance.id} value={alliance.id}>
                                                <span className="inline-flex items-center gap-2">
                                                    <span
                                                        className="inline-block size-2.5 shrink-0 rounded-xs border border-white/30"
                                                        style={{backgroundColor: alliance.color}}
                                                    />
                                                    <span>
                                                        {alliance.rank}. [{alliance.tag}]{' '}
                                                        {alliance.name}
                                                    </span>
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {draftAdjacencyWarning && (
                                    <div className="flex items-start gap-2 rounded-md border border-yellow-400/50 bg-yellow-950/35 px-2.5 py-2 text-[11px] text-yellow-200">
                                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-yellow-400" />
                                        <span>
                                            У выбранного альянса пока нет соседней клетки рядом с{' '}
                                            {formatNodeLevel(node.level)}. Сохранить можно, на карте
                                            появится метка «!».
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2 rounded-lg border border-sky-500/30 bg-sky-950/20 p-3">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                                    <CalendarClock className="size-3.5" />
                                    График захвата (цифра на схеме + ивент)
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="space-y-1">
                                        <Label htmlFor="city-capture-order" className="text-[11px]">
                                            № очереди
                                        </Label>
                                        <Input
                                            id="city-capture-order"
                                            type="number"
                                            min={1}
                                            max={999}
                                            disabled={readOnly}
                                            placeholder="1, 2..."
                                            value={draftOrder}
                                            onChange={(e) => setDraftOrder(e.target.value)}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                    <div className="col-span-2 space-y-1">
                                        <Label htmlFor="city-capture-event" className="text-[11px]">
                                            Ивент / время
                                        </Label>
                                        <Input
                                            id="city-capture-event"
                                            disabled={readOnly}
                                            placeholder="18:00 МСК · Взятие поста"
                                            value={draftEvent}
                                            onChange={(e) => setDraftEvent(e.target.value)}
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="city-modal-note">Заметка офицера</Label>
                                <Textarea
                                    id="city-modal-note"
                                    disabled={readOnly}
                                    rows={2}
                                    placeholder="Комментарий для офицеров..."
                                    value={draftNote}
                                    onChange={(e) => setDraftNote(e.target.value)}
                                />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={onClose}>
                                Отмена
                            </Button>
                            {!readOnly && (
                                <Button type="button" onClick={handleConfirm}>
                                    Зафиксировать
                                </Button>
                            )}
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}
