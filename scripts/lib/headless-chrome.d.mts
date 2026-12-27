// ヘッドレス Chrome と開発サーバーの起動・CDP 接続・終了時の後始末（型定義）
export interface BrowserEnvOptions {
    profilePrefix: string
    portEnv: string | undefined
    serverCheckPath: string
    serverEnv: Record<string, string>
    target: "browser" | "page"
}

export interface BrowserEnv {
    port: number
    base: string
    ws: WebSocket
    cdp: <T = unknown>(method: string, params?: Record<string, unknown>, sessionId?: string | undefined) => Promise<T>
    on: <P = unknown>(method: string, handler: (params: P, sessionId?: string | undefined) => unknown) => void
    addCleanup: (fn: () => void) => void
    close: () => Promise<void>
}

export function findChrome(): string | null
export function startBrowserEnv(options: BrowserEnvOptions): Promise<BrowserEnv>
