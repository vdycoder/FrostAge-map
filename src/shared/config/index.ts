const DEFAULT_GITHUB_OWNER = 'vdycoder'
const DEFAULT_GITHUB_REPO = 'FrostAge-map'

/**
 * Автоматически определяет GitHub owner/repo из URL GitHub Pages (`<owner>.github.io/<repo>/`).
 * На localhost или стороннем домене возвращает репозиторий по умолчанию.
 */
export function resolveGitHubRepo(): {owner: string; repo: string} {
    if (typeof window !== 'undefined') {
        const host = window.location.hostname.toLowerCase()
        if (host.endsWith('.github.io')) {
            const owner = host.slice(0, -'.github.io'.length)
            const firstSegment = window.location.pathname.split('/').filter(Boolean)[0]
            if (owner && firstSegment) {
                return {owner, repo: firstSegment}
            }
            if (owner) {
                return {owner, repo: `${owner}.github.io`}
            }
        }
    }
    return {owner: DEFAULT_GITHUB_OWNER, repo: DEFAULT_GITHUB_REPO}
}

const detectedGitHub = resolveGitHubRepo()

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
        owner: detectedGitHub.owner,
        repo: detectedGitHub.repo,
        branch: 'main',
        planFilePath: 'data/plan.json',
        citiesFilePath: 'data/cities.json',
    },
    mapCoordinateRange: {
        min: 1,
        max: 999,
        center: 500,
    },
    captureRules: {
        /** false = только прямое касание стороной (верх/низ/лево/право); true = включая диагонали */
        allowDiagonalAdjacency: true,
    },
} as const

/**
 * Возвращает прямой raw-URL файла в репозитории GitHub (без лимита REST API 60 req/h на IP).
 */
export function getGitHubRawUrl(filePath: string): string {
    const {owner, repo, branch} = APP_CONFIG.github
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`
}

/** Копия plan.json из сборки GitHub Pages (fallback). */
export function getBundledPlanUrl(): string {
    const base = import.meta.env.BASE_URL ?? '/'
    const normalized = base.endsWith('/') ? base : `${base}/`
    return `${normalized}data/plan.json`
}