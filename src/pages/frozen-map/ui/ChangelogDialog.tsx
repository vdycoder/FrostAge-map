import {History, Sparkles} from 'lucide-react'
import {useState} from 'react'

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
import {Label} from '@/shared/ui/label'
import {Switch} from '@/shared/ui/switch'

import {CHANGELOG_RELEASES} from '../model/changelog'

interface ChangelogDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Модальное окно истории изменений проекта (Changelog)
 * с переключателем «Простым языком» для понятного описания обновлений.
 */
export function ChangelogDialog({open, onOpenChange}: ChangelogDialogProps) {
    const [simpleMode, setSimpleMode] = useState(true)

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                        <DialogTitle className="flex items-center gap-2">
                            <History className="text-primary size-5" />
                            История обновлений (Changelog)
                        </DialogTitle>
                        <div className="border-border/70 bg-background/60 flex items-center gap-2 rounded-lg border px-2.5 py-1">
                            <Sparkles className="size-3.5 text-amber-400" />
                            <Label
                                htmlFor="changelog-simple-switch"
                                className="cursor-pointer text-xs"
                            >
                                Простым языком
                            </Label>
                            <Switch
                                id="changelog-simple-switch"
                                checked={simpleMode}
                                onCheckedChange={setSimpleMode}
                            />
                        </div>
                    </div>
                    <DialogDescription>
                        {simpleMode
                            ? 'Кратко и по-человечески: что нового появилось на карте и как этим пользоваться.'
                            : 'Подробный список технических изменений по версиям проекта.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="max-h-[58vh] overflow-y-auto overscroll-contain pr-2">
                    <div className="space-y-3 py-1">
                        {CHANGELOG_RELEASES.map((release) => {
                            const items = simpleMode ? release.simpleItems : release.technicalItems
                            return (
                                <section
                                    key={release.version}
                                    className="border-border/70 bg-background/40 rounded-lg border p-3.5"
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge variant="secondary" className="font-mono text-xs">
                                            {release.version}
                                        </Badge>
                                        <span className="text-muted-foreground text-xs">
                                            {release.date}
                                        </span>
                                        <h3 className="text-foreground text-sm font-semibold">
                                            {release.title}
                                        </h3>
                                    </div>
                                    <ul className="text-foreground/90 mt-2.5 space-y-1.5 text-xs leading-relaxed">
                                        {items.map((text) => (
                                            <li key={text} className="flex gap-2">
                                                <span className="text-primary">•</span>
                                                <span>{text}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )
                        })}
                    </div>
                </div>

                <DialogFooter>
                    <Button type="button" onClick={() => onOpenChange(false)}>
                        Понятно
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
