import {CalendarDays} from 'lucide-react'
import {useState} from 'react'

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

interface DayDialogProps {
    open: boolean
    mode: 'create' | 'edit'
    initialDate: string
    initialLabel: string
    existingDates: readonly string[]
    onOpenChange: (open: boolean) => void
    onConfirm: (date: string, label: string) => {ok: boolean; error?: string}
}

/**
 * Диалог создания нового дня с произвольной датой (можно пропускать филлерные дни
 * или вставлять день между уже существующими) и редактирования текущего дня.
 */
export function DayDialog({
    open,
    mode,
    initialDate,
    initialLabel,
    existingDates,
    onOpenChange,
    onConfirm,
}: DayDialogProps) {
    const [date, setDate] = useState(initialDate)
    const [label, setLabel] = useState(initialLabel)
    const [error, setError] = useState<string | null>(null)

    const handleSubmit = () => {
        setError(null)
        const trimmedDate = date.trim()
        if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
            setError('Выберите корректную дату (ГГГГ-ММ-ДД).')
            return
        }
        if (mode === 'create' && existingDates.includes(trimmedDate)) {
            setError(`День с датой ${trimmedDate} уже существует.`)
            return
        }
        const result = onConfirm(trimmedDate, label.trim())
        if (!result.ok) {
            setError(result.error ?? 'Не удалось сохранить день.')
            return
        }
        onOpenChange(false)
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <CalendarDays className="text-primary size-4" />
                        {mode === 'create' ? 'Добавить день плана' : 'Редактировать день'}
                    </DialogTitle>
                    <DialogDescription>
                        {mode === 'create'
                            ? 'Можно указать любую будущую дату (пропустив филлерные дни) или вставить дату между уже существующими — дни отсортируются автоматически.'
                            : 'Измените дату или название этапа. Дни пересортируются автоматически.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="day-dialog-date">Дата этапа</Label>
                        <Input
                            id="day-dialog-date"
                            type="date"
                            value={date}
                            onChange={(e) => {
                                setDate(e.target.value)
                                setError(null)
                            }}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="day-dialog-label">Название этапа</Label>
                        <Input
                            id="day-dialog-label"
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="например, День 4 · Выход к Lv.4"
                        />
                    </div>

                    {error && (
                        <div className="border-destructive/50 bg-destructive/15 rounded-md border px-3 py-2 text-xs text-red-200">
                            {error}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                        Отмена
                    </Button>
                    <Button type="button" onClick={handleSubmit}>
                        {mode === 'create' ? 'Создать день' : 'Сохранить'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
