import {memo} from 'react'

import type {MapNodeKind, MapNodeLevel} from '../model/types'

interface MapNodeIconProps {
    kind: MapNodeKind
    level: MapNodeLevel
    fillColor: string
    strokeColor: string
    isSelected: boolean
}

/**
 * Векторные тактические иконки объектов Frozen Era:
 * Королевский город (восьмиугольная цитадель), Город (башня обогрева),
 * Раскопка цитадели (бронированный бункер).
 */
export const MapNodeIcon = memo(function MapNodeIcon({
    kind,
    level,
    fillColor,
    strokeColor,
    isSelected,
}: MapNodeIconProps) {
    const baseRadius =
        kind === 'royal_city'
            ? 24
            : level === 6
              ? 15
              : level === 5
                ? 13
                : level === 4
                  ? 11.5
                  : level === 3
                    ? 10
                    : level === 2
                      ? 9
                      : 8

    return (
        <g>
            {isSelected && (
                <circle
                    r={baseRadius + 6}
                    fill="none"
                    stroke="#f8fafc"
                    strokeWidth={2.2}
                    strokeDasharray="4 3"
                />
            )}

            {kind === 'royal_city' && (
                <g>
                    <polygon
                        points="0,-24 17,-17 24,0 17,17 0,24 -17,17 -24,0 -17,-17"
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={2.5}
                    />
                    <polygon
                        points="0,-14 10,-10 14,0 10,10 0,14 -10,10 -14,0 -10,-10"
                        fill="#0b1320"
                        stroke="#fbbf24"
                        strokeWidth={1.6}
                    />
                    <circle r={5.5} fill="#fbbf24" />
                </g>
            )}

            {kind === 'city' && (
                <g>
                    <polygon
                        points={`0,${-baseRadius} ${baseRadius * 0.88},${-baseRadius * 0.48} ${baseRadius * 0.88},${baseRadius * 0.48} 0,${baseRadius} ${-baseRadius * 0.88},${baseRadius * 0.48} ${-baseRadius * 0.88},${-baseRadius * 0.48}`}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={level >= 5 ? 2 : 1.4}
                    />
                    <circle r={baseRadius * 0.34} fill="#0b1320" opacity={0.85} />
                    <circle r={baseRadius * 0.17} fill="#fb923c" />
                </g>
            )}

            {kind === 'stronghold' && (
                <g>
                    <rect
                        x={-baseRadius * 0.78}
                        y={-baseRadius * 0.78}
                        width={baseRadius * 1.56}
                        height={baseRadius * 1.56}
                        rx={2.5}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={1.4}
                    />
                    <path
                        d={`M ${-baseRadius * 0.35} 0 L 0 ${-baseRadius * 0.35} L ${baseRadius * 0.35} 0 L 0 ${baseRadius * 0.35} Z`}
                        fill="#0b1320"
                        opacity={0.85}
                    />
                </g>
            )}
        </g>
    )
})
