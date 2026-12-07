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

/** Публичный URL plan.json (без лимита REST API 60 req/h на IP). */
export function getPlanRawUrl(): string {
    const {owner, repo, branch, planFilePath} = APP_CONFIG.github
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${planFilePath}`
}

/** Копия plan.json из сборки GitHub Pages (fallback). */
export function getBundledPlanUrl(): string {
    const base = import.meta.env.BASE_URL ?? '/'
    const normalized = base.endsWith('/') ? base : `${base}/`
    return `${normalized}data/plan.json`
}
