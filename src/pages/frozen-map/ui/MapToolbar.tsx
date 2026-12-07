import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    CloudUpload,
    Download,
    Eye,
    FileJson,
    GitCompareArrows,
    Image as ImageIcon,
    Pencil,
    Plus,
    RotateCcw,
    Search,
    Trash2,
    Upload,
    ZoomIn,
    ZoomOut,
} from 'lucide-react'
import {type ChangeEvent, useRef} from 'react'

import {Badge} from '@/shared/ui/badge'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'
import {Switch} from '@/shared/ui/switch'

import type {MapDayPlan, MapNodeKind, MapNodeLevel} from '../model/types'
import type {MapFilters, MapLayers} from '../model/useMapStore'

interface MapToolbarProps {
    readOnly: boolean
    lockedReadOnly: boolean
    zoom: number
    days: readonly MapDayPlan[]
    activeDate: string
    hasPreviousDay: boolean
    showDiff: boolean
    diffCounts: {captured: number; transfer: number; released: number} | null
    filters: MapFilters
    layers: MapLayers
    isExporting: boolean
    hasUnderlay: boolean
    onReadOnlyChange: (readOnly: boolean) => void
    onSelectDate: (date: string) => void
    onOpenAddDay: () => void
    onOpenEditDay: () => void
    onRemoveActiveDay: () => void
    onShowDiffChange: (show: boolean) => void
    onZoomIn: () => void
    onZoomOut: () => void
    onResetViewport: () => void
    onFilterChange: <K extends keyof MapFilters>(key: K, value: MapFilters[K]) => void
    onToggleLayer: (key: keyof MapLayers) => void
    onOpenUnderlay: () => void
    onOpenPublish: () => void
    onExportPng: () => void
    onExportJson: () => void
    onImportJson: (file: File) => void
    onClearAssignments: () => void
}

const VALID_LEVELS = new Set<number>([1, 2, 3, 4, 5, 6, 7])
const VALID_KINDS = new Set<string>(['royal_city', 'city', 'stronghold'])

function parseLevelFilter(value: string): MapNodeLevel | 'all' {
    if (value === 'all') return 'all'
    const num = Number(value)
    if (VALID_LEVELS.has(num)) {
        return num as MapNodeLevel
    }
    return 'all'
}

function parseKindFilter(value: string): MapNodeKind | 'all' {
    if (value === 'all') return 'all'
    if (VALID_KINDS.has(value)) {
        return value as MapNodeKind
    }
    return 'all'
}

/**
 * Верхняя панель инструментов: версионность по дням, режим Diff (было/стало),
 * поиск и фильтры городов, слои, экспорт PNG/JSON, верифицированный импорт и публикация.
 */
export function MapToolbar({
    readOnly,
    lockedReadOnly,
    zoom,
    days,
    activeDate,
    hasPreviousDay,
    showDiff,
    diffCounts,
    filters,
    layers,
    isExporting,
    hasUnderlay,
    onReadOnlyChange,
    onSelectDate,
    onOpenAddDay,
    onOpenEditDay,
    onRemoveActiveDay,
    onShowDiffChange,
    onZoomIn,
    onZoomOut,
    onResetViewport,
    onFilterChange,
    onToggleLayer,
    onOpenUnderlay,
    onOpenPublish,
    onExportPng,
    onExportJson,
    onImportJson,
    onClearAssignments,
}: MapToolbarProps) {
    const jsonInputRef = useRef<HTMLInputElement | null>(null)
    const activeIndex = days.findIndex((d) => d.date === activeDate)

    const handleJsonFile = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        if (file) onImportJson(file)
        event.target.value = ''
    }

    return (
        <div className="border-border/80 bg-card/85 flex flex-col gap-2 rounded-xl border px-3 py-2">
            {/* Строка 1: Версионность по дням, Diff и публикация / экспорт */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                    <div className="border-border/70 bg-background/50 flex items-center gap-1 rounded-lg border p-0.5">
                        <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            disabled={activeIndex <= 0}
                            onClick={() =>
                                activeIndex > 0 && onSelectDate(days[activeIndex - 1].date)
                            }
                            aria-label="Предыдущий день"
                        >
                            <ChevronLeft className="size-4" />
                        </Button>

                        <Select value={activeDate} onValueChange={onSelectDate}>
                            <SelectTrigger className="h-7 w-48 border-none bg-transparent px-2 text-xs shadow-none">
                                <span className="inline-flex items-center gap-1.5 truncate">
                                    <CalendarDays className="text-primary size-3.5 shrink-0" />
                                    <SelectValue placeholder="Выберите день" />
                                </span>
                            </SelectTrigger>
                            <SelectContent position="popper" sideOffset={4}>
                                {days.map((day) => (
                                    <SelectItem key={day.date} value={day.date}>
                                        {day.date} · {day.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            disabled={activeIndex < 0 || activeIndex >= days.length - 1}
                            onClick={() =>
                                activeIndex >= 0 &&
                                activeIndex < days.length - 1 &&
                                onSelectDate(days[activeIndex + 1].date)
                            }
                            aria-label="Следующий день"
                        >
                            <ChevronRight className="size-4" />
                        </Button>
                    </div>

                    {!readOnly && (
                        <>
                            <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-8 gap-1 px-2.5 text-xs"
                                onClick={onOpenAddDay}
                                title="Создать день с произвольной датой"
                            >
                                <Plus className="size-3.5" />
                                День
                            </Button>
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="text-muted-foreground hover:text-foreground size-8"
                                onClick={onOpenEditDay}
                                aria-label="Редактировать дату и название дня"
                                title="Редактировать дату и название дня"
                            >
                                <Pencil className="size-3.5" />
                            </Button>
                            {days.length > 1 && (
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="text-muted-foreground hover:text-destructive size-8"
                                    onClick={onRemoveActiveDay}
                                    aria-label="Удалить текущий день"
                                    title="Удалить текущий день"
                                >
                                    <Trash2 className="size-3.5" />
                                </Button>
                            )}
                        </>
                    )}

                    <div className="border-border/60 flex items-center gap-1.5 rounded-md border px-2 py-1">
                        <GitCompareArrows className="size-3.5 text-amber-400" />
                        <Label htmlFor="diff-switch" className="cursor-pointer text-xs">
                            Диф
                        </Label>
                        <Switch
                            id="diff-switch"
                            disabled={!hasPreviousDay}
                            checked={showDiff && hasPreviousDay}
                            onCheckedChange={onShowDiffChange}
                        />
                    </div>

                    {showDiff && hasPreviousDay && diffCounts && (
                        <div className="flex items-center gap-1 text-[11px]">
                            <Badge
                                variant="outline"
                                className="border-emerald-500/40 text-emerald-300"
                            >
                                +{diffCounts.captured}
                            </Badge>
                            <Badge variant="outline" className="border-amber-500/40 text-amber-300">
                                ⇄{diffCounts.transfer}
                            </Badge>
                            <Badge variant="outline" className="border-red-500/40 text-red-300">
                                −{diffCounts.released}
                            </Badge>
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {!lockedReadOnly && (
                        <div className="border-border/60 flex items-center gap-1.5 rounded-md border px-2 py-1">
                            <Eye className="text-muted-foreground size-3.5" />
                            <Label htmlFor="readonly-switch" className="cursor-pointer text-xs">
                                Просмотр
                            </Label>
                            <Switch
                                id="readonly-switch"
                                checked={readOnly}
                                onCheckedChange={onReadOnlyChange}
                            />
                        </div>
                    )}

                    {!readOnly && (
                        <Button
                            type="button"
                            size="sm"
                            variant={hasUnderlay ? 'secondary' : 'outline'}
                            className="h-8 gap-1.5"
                            onClick={onOpenUnderlay}
                        >
                            <ImageIcon className="size-3.5" />
                            {hasUnderlay ? 'Подложка' : 'Скриншот'}
                        </Button>
                    )}

                    {!lockedReadOnly && !readOnly && (
                        <Button
                            type="button"
                            size="sm"
                            variant="default"
                            className="h-8 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-500"
                            onClick={onOpenPublish}
                        >
                            <CloudUpload className="size-3.5" />
                            Опубликовать
                        </Button>
                    )}

                    <Button
                        type="button"
                        size="sm"
                        variant={lockedReadOnly ? 'default' : 'secondary'}
                        disabled={isExporting}
                        className="h-8 gap-1.5"
                        onClick={onExportPng}
                    >
                        <Download className="size-3.5" />
                        {isExporting ? 'Экспорт...' : 'PNG'}
                    </Button>

                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5"
                        onClick={onExportJson}
                    >
                        <FileJson className="size-3.5" />
                        JSON
                    </Button>

                    {!readOnly && (
                        <>
                            <input
                                ref={jsonInputRef}
                                type="file"
                                accept="application/json,.json"
                                className="hidden"
                                onChange={handleJsonFile}
                            />
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1.5"
                                onClick={() => jsonInputRef.current?.click()}
                            >
                                <Upload className="size-3.5" />
                                Импорт
                            </Button>

                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-muted-foreground hover:text-destructive h-8 gap-1 text-xs"
                                onClick={onClearAssignments}
                            >
                                <RotateCcw className="size-3.5" />
                                Сброс
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {/* Строка 2: Поиск, фильтры, зум и слои */}
            <div className="border-border/60 flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-44">
                        <Search className="text-muted-foreground pointer-events-none absolute top-2 left-2.5 size-3.5" />
                        <Input
                            value={filters.search}
                            onChange={(e) => onFilterChange('search', e.target.value)}
                            placeholder="Город, баф, 500:500..."
                            className="h-7 pl-8 text-xs"
                        />
                    </div>

                    <Select
                        value={String(filters.level)}
                        onValueChange={(value) => onFilterChange('level', parseLevelFilter(value))}
                    >
                        <SelectTrigger className="h-7 w-28 text-xs">
                            <SelectValue placeholder="Уровень" />
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={4}>
                            <SelectItem value="all">Все уровни</SelectItem>
                            <SelectItem value="7">Королевский</SelectItem>
                            <SelectItem value="6">Lv.6 (8)</SelectItem>
                            <SelectItem value="5">Lv.5 (16)</SelectItem>
                            <SelectItem value="4">Lv.4 (24)</SelectItem>
                            <SelectItem value="3">Lv.3 (32)</SelectItem>
                            <SelectItem value="2">Lv.2 (40)</SelectItem>
                            <SelectItem value="1">Lv.1 (48)</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select
                        value={filters.kind}
                        onValueChange={(value) => onFilterChange('kind', parseKindFilter(value))}
                    >
                        <SelectTrigger className="h-7 w-32 text-xs">
                            <SelectValue placeholder="Тип узла" />
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={4}>
                            <SelectItem value="all">Все типы</SelectItem>
                            <SelectItem value="city">Города</SelectItem>
                            <SelectItem value="stronghold">Укрепления</SelectItem>
                            <SelectItem value="royal_city">Королевский</SelectItem>
                        </SelectContent>
                    </Select>

                    <div className="flex items-center gap-1.5 text-xs">
                        <Switch
                            id="unassigned-only"
                            checked={filters.onlyUnassigned}
                            onCheckedChange={(checked) => onFilterChange('onlyUnassigned', checked)}
                        />
                        <Label htmlFor="unassigned-only" className="cursor-pointer text-xs">
                            Свободные
                        </Label>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                    {(
                        [
                            ['showChains', 'Цепочки'],
                            ['showLabels', 'Подписи'],
                            ['showLegend', 'Легенда'],
                        ] as const
                    ).map(([key, label]) => (
                        <Button
                            key={key}
                            type="button"
                            size="sm"
                            variant={layers[key] ? 'secondary' : 'ghost'}
                            className="h-7 px-2 text-xs"
                            onClick={() => onToggleLayer(key)}
                        >
                            {label}
                        </Button>
                    ))}

                    <div className="bg-border mx-1 h-4 w-px" />

                    <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-7"
                        onClick={onZoomOut}
                        aria-label="Отдалить"
                    >
                        <ZoomOut className="size-3.5" />
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 font-mono text-xs"
                        onClick={onResetViewport}
                    >
                        {Math.round(zoom * 100)}%
                    </Button>
                    <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-7"
                        onClick={onZoomIn}
                        aria-label="Приблизить"
                    >
                        <ZoomIn className="size-3.5" />
                    </Button>
                </div>
            </div>
        </div>
    )
}
