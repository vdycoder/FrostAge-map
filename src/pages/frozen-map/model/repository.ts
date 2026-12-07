import {APP_CONFIG, getBundledPlanUrl, getGitHubRawUrl} from '@/shared/config'

import type {CitySpecEntry, MapPlanSnapshot} from './types'
import {
    createDefaultPlanSnapshot,
    parseCitiesSpec,
    parsePlanSnapshot,
    validateCitiesSpec,
    validatePlanSnapshot,
} from './validation'

export {
    createDefaultPlanSnapshot,
    parseCitiesSpec,
    parsePlanSnapshot,
    validateCitiesSpec,
    validatePlanSnapshot,
} from './validation'

/**
 * Интерфейс репозитория для чтения, локального черновика и публикации `plan.json` и `cities.json`.
 */
export interface MapPlanRepository {
    load(preferRemote?: boolean): Promise<MapPlanSnapshot>
    loadCitiesSpec(): Promise<Record<string, CitySpecEntry>>
    checkRemoteUpdate(): Promise<MapPlanSnapshot | null>
    save(snapshot: MapPlanSnapshot): Promise<void>
    reset(): Promise<MapPlanSnapshot>
    publish(snapshot: MapPlanSnapshot, token: string, forceOverwrite?: boolean): Promise<void>
    publishCitiesSpec(citiesSpec: Record<string, CitySpecEntry>, token: string): Promise<void>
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

function getGitHubFileUrl(filePath: string): string {
    const {owner, repo} = APP_CONFIG.github
    return `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`
}

/**
 * Репозиторий поверх GitHub Contents API + локальный черновик в localStorage.
 * Отслеживает базовый `SHA` файла `data/plan.json`, чтобы при ручной публикации
 * не затереть случайно чужой `git push`, и выполняет строгую верификацию перед PUT.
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

    private async fetchRemoteRaw(useConditionalEtag: boolean): Promise<{
        status: 'ok' | 'not_modified' | 'failed'
        snapshot: MapPlanSnapshot | null
    }> {
        try {
            const url = getGitHubRawUrl(APP_CONFIG.github.planFilePath)
            const headers: Record<string, string> = {}
            if (useConditionalEtag && this.lastEtag) {
                headers['If-None-Match'] = this.lastEtag
            }

            const response = await fetch(url, {
                cache: 'no-store',
                headers,
            })

            if (response.status === 304) {
                return {status: 'not_modified', snapshot: null}
            }
            if (!response.ok) {
                return {status: 'failed', snapshot: null}
            }

            const etag = response.headers.get('etag')
            if (etag) {
                this.lastEtag = etag
            }

            const rawJson: unknown = await response.json()
            const snapshot = parsePlanSnapshot(rawJson)
            return snapshot ? {status: 'ok', snapshot} : {status: 'failed', snapshot: null}
        } catch {
            return {status: 'failed', snapshot: null}
        }
    }

    private async fetchRemoteApi(useConditionalEtag: boolean): Promise<{
        changed: boolean
        snapshot: MapPlanSnapshot | null
    }> {
        try {
            const url = `${getGitHubFileUrl(APP_CONFIG.github.planFilePath)}?ref=${APP_CONFIG.github.branch}`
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

            if (response.status === 304 || !response.ok) {
                return {changed: false, snapshot: null}
            }

            const etag = response.headers.get('etag')
            if (etag) {
                this.lastEtag = etag
            }

            const data: unknown = await response.json()
            if (!isRecord(data) || typeof data.content !== 'string') {
                return {changed: false, snapshot: null}
            }

            const remoteSha = typeof data.sha === 'string' ? data.sha : null
            if (useConditionalEtag && remoteSha && remoteSha === this.lastSha) {
                return {changed: false, snapshot: null}
            }
            if (remoteSha) {
                this.lastSha = remoteSha
            }

            const jsonText = decodeUtf8Base64(data.content)
            const snapshot = parsePlanSnapshot(JSON.parse(jsonText))
            return {changed: Boolean(snapshot), snapshot}
        } catch {
            return {changed: false, snapshot: null}
        }
    }

    private async fetchRemoteBundled(): Promise<MapPlanSnapshot | null> {
        try {
            const response = await fetch(getBundledPlanUrl(), {cache: 'no-store'})
            if (!response.ok) return null
            const rawJson: unknown = await response.json()
            return parsePlanSnapshot(rawJson)
        } catch {
            return null
        }
    }

    private async fetchRemote(useConditionalEtag: boolean): Promise<{
        changed: boolean
        snapshot: MapPlanSnapshot | null
    }> {
        const rawResult = await this.fetchRemoteRaw(useConditionalEtag)
        if (rawResult.status === 'not_modified') {
            return {changed: false, snapshot: null}
        }
        if (rawResult.status === 'ok' && rawResult.snapshot) {
            return {changed: true, snapshot: rawResult.snapshot}
        }

        const bundled = await this.fetchRemoteBundled()
        if (bundled) {
            return {changed: true, snapshot: bundled}
        }

        return this.fetchRemoteApi(useConditionalEtag)
    }

    async load(preferRemote = true): Promise<MapPlanSnapshot> {
        const {snapshot: remote} = await this.fetchRemote(false)
        const local = this.loadLocal()

        if (preferRemote && remote) {
            return remote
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

    async loadCitiesSpec(): Promise<Record<string, CitySpecEntry>> {
        try {
            const rawRes = await fetch(getGitHubRawUrl(APP_CONFIG.github.citiesFilePath), {
                cache: 'no-store',
            })
            if (rawRes.ok) {
                const parsed: unknown = await rawRes.json()
                return parseCitiesSpec(parsed)
            }
        } catch {
            // Переходим к запасному каналу через GitHub REST API
        }

        try {
            const url = `${getGitHubFileUrl(APP_CONFIG.github.citiesFilePath)}?ref=${APP_CONFIG.github.branch}`
            const response = await fetch(url, {
                cache: 'no-store',
                headers: {
                    Accept: 'application/vnd.github+json',
                },
            })
            if (!response.ok) return {}
            const data: unknown = await response.json()
            if (!isRecord(data) || typeof data.content !== 'string') return {}
            const jsonText = decodeUtf8Base64(data.content)
            return parseCitiesSpec(JSON.parse(jsonText))
        } catch {
            return {}
        }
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

    private async putGitHubFile(
        filePath: string,
        jsonContent: string,
        commitMessage: string,
        token: string,
        expectedSha?: string | null,
    ): Promise<string | null> {
        const cleanToken = token.trim()
        if (!cleanToken) {
            throw new Error('Укажите GitHub Personal Access Token.')
        }

        const contentsUrl = getGitHubFileUrl(filePath)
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

        if (expectedSha && existingSha && existingSha !== expectedSha) {
            throw new Error(
                'CONFLICT: Файл на GitHub обновился после открытия страницы (например, через git push). Нажмите «Обновить с GitHub» или «Перезаписать всё равно».',
            )
        }

        const body: Record<string, unknown> = {
            message: commitMessage,
            content: encodeUtf8Base64(`${jsonContent}\n`),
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
                throw new Error(
                    'CONFLICT: Конфликт версий файла на GitHub — нажмите «Опубликовать» ещё раз.',
                )
            }
            throw new Error(`Ошибка GitHub API (${putRes.status}).`)
        }

        const putData: unknown = await putRes.json()
        if (
            isRecord(putData) &&
            isRecord(putData.content) &&
            typeof putData.content.sha === 'string'
        ) {
            return putData.content.sha
        }
        return null
    }

    async publish(snapshot: MapPlanSnapshot, token: string, forceOverwrite = false): Promise<void> {
        const payloadSnapshot: MapPlanSnapshot = {
            ...snapshot,
            updatedAt: new Date().toISOString(),
        }

        const validation = validatePlanSnapshot(payloadSnapshot, true)
        if (!validation.ok || !validation.snapshot) {
            throw new Error(`Верификация plan.json не пройдена: ${validation.errors.join(' ')}`)
        }

        const newSha = await this.putGitHubFile(
            APP_CONFIG.github.planFilePath,
            JSON.stringify(validation.snapshot, null, 2),
            `chore(карта): обновить распределение (${validation.snapshot.activeDate})`,
            token,
            forceOverwrite ? null : this.lastSha,
        )

        if (newSha) {
            this.lastSha = newSha
            this.lastEtag = null
        }

        await this.save(validation.snapshot)
    }

    async publishCitiesSpec(
        citiesSpec: Record<string, CitySpecEntry>,
        token: string,
    ): Promise<void> {
        const citiesArray = Object.values(citiesSpec).sort((a, b) => a.id.localeCompare(b.id))
        const payload = {version: 1, cities: citiesArray}
        const validation = validateCitiesSpec(payload)
        if (!validation.ok) {
            throw new Error(`Верификация cities.json не пройдена: ${validation.errors.join(' ')}`)
        }

        await this.putGitHubFile(
            APP_CONFIG.github.citiesFilePath,
            JSON.stringify(payload, null, 4),
            'chore(карта): обновить спецификацию городов cities.json',
            token,
            null,
        )
    }
}

/**
 * Экземпляр репозитория по умолчанию для страницы карты.
 */
export const mapPlanRepository: MapPlanRepository = new GitHubMapPlanRepository()
