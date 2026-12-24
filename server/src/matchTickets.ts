// 接続を張らずに対戦相手を待つための受付。クライアントは数秒おきに問い合わせ（poll）、同じ待ち場所（pool）に
// 2人そろったら同じ roomId を受け取り、そこで初めて socket をつないでそのルームへ入る。
// 待っている間 WebSocket を張らないので、Cloud Run の課金は問い合わせを処理する一瞬だけになる（docs/ops/DEPLOY_CLOUDRUN.md §5.2）。
// 受付はメモリ上にしか無い。インスタンスが止まって消えても、クライアントの次の問い合わせで新しく並び直す
import { randomUUID } from "node:crypto"
import { NO_REGULATION, regulationKey, regulationLabel, type Regulation } from "../../shared/rules/regulation"

// この時間問い合わせが無い待ちは、閉じられたものとして捨てる（クライアントの間隔は3秒）
export const TICKET_ALIVE_MS = 10_000

export type PollResult = { ticket: string; waiting: number } | { roomId: string } | { gone: true } | { error: string }
// regulation は禁止・制限の選択（#1292）。joinOnly（公開ルームへ入るだけ）の人は選んでいないので送らず、部屋のものに従う
export type PollOpts = { host?: { name: string } | undefined; joinOnly?: boolean; regulation?: Regulation }

// host は公開ルームの一覧に出す名前（公開ルームを作った側だけが持つ）。since は並んだ時刻で、seenAt と違い問い合わせのたびには変わらない
type Ticket = { pool: string; regulation: Regulation; seenAt: number; since: number; roomId?: string; host?: { name: string } | undefined }

export class MatchTickets {
    private tickets = new Map<string, Ticket>()
    // 相手が決まった部屋の禁止・制限と待ち合わせの場所（socket で join してくる2人を部屋の選択で確かめ、誰が観戦できるかを決めるため。入室までの短い間だけ持つ）
    private matchedRooms = new Map<string, { regulation: Regulation; pool: string; at: number }>()

    constructor(
        private readonly newRoomId: () => string,
        private readonly now: () => number = Date.now,
    ) {}

    // その ticket が今も待ちとして残っているか（残っていなければ、次の poll は新しく並ぶ扱いになる）
    has(ticket: unknown): boolean {
        this.sweep()
        return typeof ticket === "string" && this.tickets.has(ticket)
    }

    // その待ち場所で先に待っている人の禁止・制限（いなければ null）。入るだけの人のデッキを部屋の選択で確かめるのに使う
    poolRegulation(pool: string): Regulation | null {
        this.sweep()
        for (const t of this.tickets.values()) {
            if (t.pool === pool && t.roomId === undefined) return t.regulation
        }
        return null
    }

    // 相手が決まった部屋の禁止・制限（待ち合わせを通っていない部屋は null）
    regulationForRoom(roomId: string): Regulation | null {
        this.sweep()
        return this.matchedRooms.get(roomId)?.regulation ?? null
    }

    // 相手が決まった部屋の待ち合わせの場所（待ち合わせを通っていない部屋は null）
    poolForRoom(roomId: string): string | null {
        this.sweep()
        return this.matchedRooms.get(roomId)?.pool ?? null
    }

    // 問い合わせ1回。相手が決まっていれば roomId、まだなら自分の ticket と待ち人数（自分を含む）を返す。
    // 知らない ticket（初回・期限切れ・サーバーの再起動後）は、新しく列の最後に並ぶ
    poll(ticket: unknown, givenPool: string, opts: PollOpts = {}): PollResult {
        this.sweep()
        // ランダムマッチは禁止・制限の選択ごとに待ち場所を分ける（同じ選択同士だけ組む）
        const pool = givenPool === "random" ? `random:${regulationKey(opts.regulation ?? NO_REGULATION)}` : givenPool
        const id = typeof ticket === "string" && this.tickets.has(ticket) ? ticket : randomUUID()
        const t0 = this.now()
        const existing = this.tickets.get(id)
        if (!existing && !opts.joinOnly && givenPool !== "random") {
            // 合言葉・公開ルームは最初に待った人の選択がその部屋のもの。食い違う人は待ち始めで弾く
            // （相手が決まってから分かると、相手だけがルームに残されるため）
            const hostRegulation = this.poolRegulation(pool)
            if (hostRegulation && regulationKey(hostRegulation) !== regulationKey(opts.regulation ?? NO_REGULATION)) {
                return {
                    error: `この部屋の対戦条件は「${regulationLabel(hostRegulation)}」です`,
                }
            }
        }
        const mine: Ticket = existing ?? {
            pool,
            // 入るだけの人は部屋の選択に従う（選んでいないため）
            regulation: opts.joinOnly ? (this.poolRegulation(pool) ?? NO_REGULATION) : (opts.regulation ?? NO_REGULATION),
            seenAt: 0,
            since: t0,
            host: opts.host,
        }
        mine.seenAt = t0
        this.tickets.set(id, mine)
        if (mine.roomId !== undefined) {
            this.tickets.delete(id)
            return { roomId: mine.roomId }
        }
        // 先に待っていた人から当てる（Map は入れた順）
        for (const [otherId, other] of this.tickets) {
            if (otherId === id || other.pool !== mine.pool || other.roomId !== undefined) continue
            const roomId = this.newRoomId()
            this.matchedRooms.set(roomId, { regulation: other.regulation, pool: other.pool, at: t0 })
            other.roomId = roomId // 相手は次の問い合わせで受け取る
            this.tickets.delete(id)
            return { roomId }
        }
        // 一覧で見えた部屋を訪ねただけの人は、空振りなら列に残さない（残すと、入りに来た人が新しい公開ルームの主になってしまう）
        if (opts.joinOnly) {
            this.tickets.delete(id)
            return { gone: true }
        }
        let waiting = 0
        for (const t of this.tickets.values()) if (t.pool === mine.pool && t.roomId === undefined) waiting++
        return { ticket: id, waiting }
    }

    // ロビー表示用。公開ルームの名前は利用者の入力なので、表示側で必ずエスケープする
    // rooms には部屋の対戦条件（regulation そのものと表示用ラベル）も載せる（画面が自分のデッキで入れるか判定する材料。#1483）
    lobby(): {
        random: number
        rooms: { pool: string; name: string; since: number; regulation: Regulation; regulationLabel: string }[]
    } {
        this.sweep()
        let random = 0
        const rooms: { pool: string; name: string; since: number; regulation: Regulation; regulationLabel: string }[] = []
        for (const t of this.tickets.values()) {
            if (t.roomId !== undefined) continue
            if (t.pool.startsWith("random:")) random++
            else if (t.pool.startsWith("pub:") && t.host) {
                rooms.push({
                    pool: t.pool,
                    name: t.host.name,
                    since: t.since,
                    regulation: t.regulation,
                    regulationLabel: regulationLabel(t.regulation),
                })
            }
        }
        return { random, rooms: rooms.sort((a, b) => a.since - b.since) }
    }

    cancel(ticket: unknown): void {
        if (typeof ticket === "string") this.tickets.delete(ticket)
    }

    private sweep(): void {
        const limit = this.now() - TICKET_ALIVE_MS
        for (const [id, t] of this.tickets) if (t.seenAt < limit) this.tickets.delete(id)
        // 部屋の選択は入室が済むまでの保持で足りる（長く残すと部屋IDの再利用と食い違う）
        const roomLimit = this.now() - 10 * 60_000
        for (const [roomId, r] of this.matchedRooms) if (r.at < roomLimit) this.matchedRooms.delete(roomId)
    }
}
