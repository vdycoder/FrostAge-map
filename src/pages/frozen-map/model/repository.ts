import {APP_CONFIG, getBundledPlanUrl, getPlanRawUrl} from '@/shared/config'

import type {MapPlanSnapshot} from './types'
import {createDefaultPlanSnapshot, parsePlanSnapshot, validatePlanSnapshot} from './validation'

export {createDefaultPlanSnapshot, parsePlanSnapshot, validatePlanSnapshot} from './validation'

/**
 * Интерфейс репозитория для чтения, локального черновика и публикации плана карты.
 */
export interface MapPlanRepository {
    load(preferRemote?: boolean): Promise<MapPlanSnapshot>
    checkRemoteUpdate(): Promise<MapPlanSnapshot | null>
    save(snapshot: MapPlanSnapshot): Promise<void>
    reset(): Promise<MapPlanSnapshot>
    publish(snapshot: MapPlanSnapshot, token: string): Promise<void>
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function encodeUtf8Base64(text: string): string {
    const bytes = new TextEncoder().encode(text)
    let binary = ''
    for (const byte of bytes) {
        binary += String.fromCharCode(byte)
    }
    return btoa(binary)
}

function decodeUtf8Base64(base64: string): string {
    const cleaned = base64.replace(/\s+/g, '')
    const binary = atob(cleaned)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i)
    }
    return new TextDecoder().decode(bytes)
}

function getGitHubContentsUrl(): string {
    const {owner, repo, planFilePath} = APP_CONFIG.github
    return `https://api.github.com/repos/${owner}/${repo}/contents/${planFilePath}`
}

/**
 * Репозиторий: чтение plan.json с raw.githubusercontent.com / сборки,
 * публикация через GitHub Contents API + локальный черновик в localStorage.
 */
export class GitHubMapPlanRepository implements MapPlanRepository {
    private readonly storageKey: string
    private lastSha: string | null = null
    private lastEtag: string | null = null

    constructor(storageKey: string = APP_CONFIG.storageKey) {
        this.storageKey = storageKey
    }

    private loadLocal(): MapPlanSnapshot | null {
        try {
            const raw = window.localStorage.getItem(this.storageKey)
            if (!raw) return null
            return parsePlanSnapshot(JSON.parse(raw))
        } catch {
            return null
        }
    }

    private async fetchPlainJsonUrl(
        url: string,
        useConditionalEtag: boolean,
    ): Promise<{changed: boolean; snapshot: MapPlanSnapshot | null; notModified: boolean}> {
        const headers: Record<string, string> = {}
        if (useConditionalEtag && this.lastEtag) {
            headers['If-None-Match'] = this.lastEtag
        }

        const response = await fetch(url, {cache: 'no-store', headers})

        if (response.status === 304) {
            return {changed: false, snapshot: null, notModified: true}
        }
        if (!response.ok) {
            return {changed: false, snapshot: null, notModified: false}
        }

        const etag = response.headers.get('etag')
        if (etag) {
            this.lastEtag = etag
        }

        const jsonText = await response.text()
        const snapshot = parsePlanSnapshot(JSON.parse(jsonText))
        return {changed: Boolean(snapshot), snapshot, notModified: false}
    }

    private async fetchFromGitHubApi(useConditionalEtag: boolean): Promise<{
        changed: boolean
        snapshot: MapPlanSnapshot | null
        notModified: boolean
    }> {
        const url = `${getGitHubContentsUrl()}?ref=${APP_CONFIG.github.branch}`
        const headers: Record<string, string> = {
            Accept: 'application/vnd.github+json',
        }
        if (useConditionalEtag && this.lastEtag) {
            headers['If-None-Match'] = this.lastEtag
        }

        const response = await fetch(url, {
            cache: 'no-store',
            headers,
        })

        if (response.status === 304) {
            return {changed: false, snapshot: null, notModified: true}
        }
        if (!response.ok) {
            return {changed: false, snapshot: null, notModified: false}
        }

        const etag = response.headers.get('etag')
        if (etag) {
            this.lastEtag = etag
        }

        const data: unknown = await response.json()
        if (!isRecord(data) || typeof data.content !== 'string') {
            return {changed: false, snapshot: null, notModified: false}
        }

        const remoteSha = typeof data.sha === 'string' ? data.sha : null
        if (useConditionalEtag && remoteSha && remoteSha === this.lastSha) {
            return {changed: false, snapshot: null, notModified: true}
        }
        if (remoteSha) {
            this.lastSha = remoteSha
        }

        const jsonText = decodeUtf8Base64(data.content)
        const snapshot = parsePlanSnapshot(JSON.parse(jsonText))
        return {changed: Boolean(snapshot), snapshot, notModified: false}
    }

    private async fetchRemote(useConditionalEtag: boolean): Promise<{
        changed: boolean
        snapshot: MapPlanSnapshot | null
    }> {
        try {
            const sources = [getPlanRawUrl(), getBundledPlanUrl()]
            for (const url of sources) {
                const result = await this.fetchPlainJsonUrl(url, useConditionalEtag)
                if (result.notModified) {
                    return {changed: false, snapshot: null}
                }
                if (result.snapshot) {
                    return result
                }
            }

            const apiResult = await this.fetchFromGitHubApi(useConditionalEtag)
            if (apiResult.notModified) {
                return {changed: false, snapshot: null}
            }
            return {changed: apiResult.changed, snapshot: apiResult.snapshot}
        } catch {
            return {changed: false, snapshot: null}
        }
    }

    async load(preferRemote = true): Promise<MapPlanSnapshot> {
        const {snapshot: remote} = await this.fetchRemote(false)
        const local = this.loadLocal()

        if (preferRemote) {
            if (remote) {
                return remote
            }
            return createDefaultPlanSnapshot()
        }
        if (local && remote) {
            return local.updatedAt >= remote.updatedAt ? local : remote
        }
        return local ?? remote ?? createDefaultPlanSnapshot()
    }

    async checkRemoteUpdate(): Promise<MapPlanSnapshot | null> {
        const {changed, snapshot} = await this.fetchRemote(true)
        return changed ? snapshot : null
    }

    async save(snapshot: MapPlanSnapshot): Promise<void> {
        const next: MapPlanSnapshot = {
            ...snapshot,
            updatedAt: new Date().toISOString(),
        }
        window.localStorage.setItem(this.storageKey, JSON.stringify(next))
    }

    async reset(): Promise<MapPlanSnapshot> {
        const fresh = createDefaultPlanSnapshot()
        window.localStorage.setItem(this.storageKey, JSON.stringify(fresh))
        return fresh
    }

    async publish(snapshot: MapPlanSnapshot, token: string): Promise<void> {
        const cleanToken = token.trim()
        if (!cleanToken) {
            throw new Error('Укажите GitHub Personal Access Token.')
        }

        const payloadSnapshot: MapPlanSnapshot = {
            ...snapshot,
            updatedAt: new Date().toISOString(),
        }

        const validation = validatePlanSnapshot(payloadSnapshot, true)
        if (!validation.ok || !validation.snapshot) {
            throw new Error(`Верификация plan.json не пройдена: ${validation.errors.join(' ')}`)
        }

        const contentsUrl = getGitHubContentsUrl()
        let existingSha: string | undefined

        const getRes = await fetch(`${contentsUrl}?ref=${APP_CONFIG.github.branch}`, {
            cache: 'no-store',
            headers: {
                Accept: 'application/vnd.github+json',
                Authorization: `Bearer ${cleanToken}`,
            },
        })

        if (getRes.ok) {
            const data: unknown = await getRes.json()
            if (isRecord(data) && typeof data.sha === 'string') {
                existingSha = data.sha
            }
        } else if (getRes.status === 401 || getRes.status === 403) {
            throw new Error('Неверный токен или не хватает прав Contents (Read and write).')
        }

        const body: Record<string, unknown> = {
            message: `chore(карта): обновить распределение (${validation.snapshot.activeDate})`,
            content: encodeUtf8Base64(`${JSON.stringify(validation.snapshot, null, 2)}\n`),
            branch: APP_CONFIG.github.branch,
        }
        if (existingSha) {
            body.sha = existingSha
        }

        const putRes = await fetch(contentsUrl, {
            method: 'PUT',
            headers: {
                Accept: 'application/vnd.github+json',
                Authorization: `Bearer ${cleanToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        })

        if (!putRes.ok) {
            if (putRes.status === 401 || putRes.status === 403) {
                throw new Error(
                    'Отказано в доступе: проверьте права токена (Contents: Read & Write).',
                )
            }
            if (putRes.status === 409) {
                throw new Error('Конфликт версий файла — нажмите «Опубликовать» ещё раз.')
            }
            throw new Error(`Ошибка GitHub API (${putRes.status}).`)
        }

        await this.save(validation.snapshot)
    }
}

/**
 * Экземпляр репозитория по умолчанию для страницы карты.
 */
export const mapPlanRepository: MapPlanRepository = new GitHubMapPlanRepository()