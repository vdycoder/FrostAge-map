/**
 * Централизованная конфигурация окружения приложения.
 * Секреты и токены сюда не помещаются: токен публикации вводится офицером локально в браузере.
 */
export const APP_CONFIG = {
    devPort: 5173,
    apiBaseUrl: '',
    storageKey: 'last-asylum-frozen-era-map-v2',
    tokenSessionKey: 'last-asylum-gh-token',
    github: {
        owner: 'vdycoder',
        repo: 'FrostAge-map',
        branch: 'main',
        planFilePath: 'data/plan.json',
    },
    mapCoordinateRange: {
        min: 1,
        max: 999,
        center: 500,
    },
} as const
