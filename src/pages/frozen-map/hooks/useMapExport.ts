import {useCallback, useState} from 'react'
import type {RefObject} from 'react'

/**
 * Экспортирует текущую SVG-карту (включая рельеф, подложку, узлы и легенду)
 * в высокоразрешающий PNG-файл для публикации в Discord или чат альянса.
 */
export function useMapExport(svgRef: RefObject<SVGSVGElement | null>) {
    const [isExporting, setIsExporting] = useState(false)
    const [exportError, setExportError] = useState<string | null>(null)

    const exportPng = useCallback(
        async (fileNamePrefix = 'last-asylum-frozen-era') => {
            const svg = svgRef.current
            if (!svg) return
            setIsExporting(true)
            setExportError(null)

            try {
                const clone = svg.cloneNode(true) as SVGSVGElement
                clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
                clone.setAttribute('viewBox', '0 0 1000 1000')
                clone.setAttribute('width', '2000')
                clone.setAttribute('height', '2000')

                // Сбрасываем интерактивный pan/zoom трансформ, чтобы экспортировалась вся карта целиком
                const viewportGroup = clone.querySelector('[data-export-viewport="true"]')
                if (viewportGroup) {
                    viewportGroup.setAttribute('transform', '')
                }
                for (const el of clone.querySelectorAll('[data-export-hide="true"]')) {
                    el.remove()
                }

                const serialized = new XMLSerializer().serializeToString(clone)
                const svgBlob = new Blob([serialized], {type: 'image/svg+xml;charset=utf-8'})
                const svgUrl = URL.createObjectURL(svgBlob)

                await new Promise<void>((resolve, reject) => {
                    const img = new Image()
                    img.onload = () => {
                        const canvas = document.createElement('canvas')
                        canvas.width = 2000
                        canvas.height = 2000
                        const ctx = canvas.getContext('2d')
                        if (!ctx) {
                            URL.revokeObjectURL(svgUrl)
                            reject(new Error('Canvas 2D недоступен'))
                            return
                        }
                        ctx.fillStyle = '#09111f'
                        ctx.fillRect(0, 0, canvas.width, canvas.height)
                        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
                        URL.revokeObjectURL(svgUrl)

                        const pngUrl = canvas.toDataURL('image/png')
                        const link = document.createElement('a')
                        link.href = pngUrl
                        link.download = `${fileNamePrefix}-${new Date().toISOString().slice(0, 10)}.png`
                        link.click()
                        resolve()
                    }
                    img.onerror = () => {
                        URL.revokeObjectURL(svgUrl)
                        reject(new Error('Ошибка рендеринга SVG в PNG'))
                    }
                    img.src = svgUrl
                })
            } catch (err) {
                setExportError(err instanceof Error ? err.message : 'Не удалось экспортировать PNG')
            } finally {
                setIsExporting(false)
            }
        },
        [svgRef],
    )

    return {
        isExporting,
        exportError,
        exportPng,
    }
}
