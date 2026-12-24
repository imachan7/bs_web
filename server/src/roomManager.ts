// 対戦ルーム生成・参加・破棄の管理
import { randomUUID } from "node:crypto"
import type { DeckSpec, GameState, PlayerId } from "./type"
import { NO_REGULATION, regulationKey, type Regulation } from "../../shared/rules/regulation"

export interface RoomPlayer {
    socketId: string
    name: string
    deck: DeckSpec // デッキレシピ名（"red" 等）またはカスタムデッキのカードリスト
    connected: boolean
    isAi?: true // AI が座っている席（socketId は実在しないダミー）。切断判定から除外する
    // 端末ごとの合言葉（クライアントが localStorage に持つ乱数）。接続が切れて socketId が変わっても、これが一致すれば同じ席に戻す。
    // 知っていれば席に座れる値なので、相手や一覧には出さない
    playerRef?: string
    disconnectedAt?: number
}

export interface Room {
    roomId: string
    // 部屋を作った人の禁止・制限の選択（#1292）。後から入る人のデッキもこれで確かめる
    regulation: Regulation
    players: Partial<Record<PlayerId, RoomPlayer>>
    game: GameState | null
    ai?: { pid: PlayerId } // AI戦のとき、AI が座っている席。無ければ人間同士の対戦
    // 誰が観戦できるか（spectators.ts）。合言葉ルームは一覧に出さず、同じ合言葉を入れた人にだけ案内する
    spectateAccess: { kind: "anyone" } | { kind: "passphrase"; word: string } | { kind: "none" }
    spectators: Map<string, PlayerId> // 観戦者の socketId → 画面の下側に出すプレイヤー
    shownHands: Set<PlayerId> // 観戦者に手札を見せると答えた対戦者
    lastActivityAt?: number // 最後に盤面が配信された時刻（admin.ts が放置の判定に使う）
}

export class RoomManager {
    private rooms = new Map<string, Room>()

    // 自動生成のルームID（ランダムマッチ・AI戦）。合言葉ルームと衝突しないよう接頭辞を付ける
    newRoomId(prefix: "match" | "ai"): string {
        return `${prefix}-${randomUUID().slice(0, 8)}`
    }

    // AI戦のルームを作る。人間が p1、AI が p2 に座る。
    // AI の席には実在しない socketId を入れる（配信先として使われても誰にも届かないだけで害はない）
    createAiRoom(
        socketId: string,
        name: string,
        deck: DeckSpec,
        aiName: string,
        aiDeck: DeckSpec,
        playerRef?: string,
        regulation: Regulation = NO_REGULATION,
    ): { room: Room; playerId: PlayerId } {
        const roomId = this.newRoomId("ai")
        const room: Room = {
            roomId,
            regulation,
            players: {
                p1: { socketId, name, deck, connected: true, ...(playerRef !== undefined && { playerRef }) },
                p2: { socketId: `ai:${roomId}`, name: aiName, deck: aiDeck, connected: true, isAi: true },
            },
            game: null,
            ai: { pid: "p2" },
            spectateAccess: { kind: "none" },
            spectators: new Map(),
            shownHands: new Set(),
        }
        this.rooms.set(roomId, room)
        return { room, playerId: "p1" }
    }

    list(): Room[] {
        return [...this.rooms.values()]
    }

    // 現在のルーム数を返す（ヘルスチェック用）
    get roomCount(): number {
        return this.rooms.size
    }

    // 人間2人がそろって接続中の部屋の数（AI戦は数えない）
    get playingCount(): number {
        let n = 0
        for (const room of this.rooms.values()) {
            const ps = [room.players.p1, room.players.p2]
            if (ps.every((p) => p && p.connected && !p.isAi)) n++
        }
        return n
    }

    // ルームに参加する。空いている席（p1 → p2）に割り当てる。
    //
    // **同じ socket が同じルームで2回目の join を送ってきたら「参加の取り消し」として席を空ける**
    // （2026-08-13 利用者報告）。ロビーの「対戦ルームに入る」は待機中も押せるため、
    // 2回押すと同じ人が p1 と p2 の両方に座り、自分対自分で何も操作できない状態になっていた。
    // 対戦が始まった後は取り消せない（席を空けると進行中のゲームが壊れるため）
    // regulation と spectateAccess は部屋を新しく作るときだけ使う（既にある部屋は作った人の選択のまま）
    join(
        roomId: string,
        socketId: string,
        name: string,
        deck: DeckSpec,
        playerRef?: string,
        regulation: Regulation = NO_REGULATION,
        spectateAccess: Room["spectateAccess"] = { kind: "passphrase", word: roomId },
    ): { room: Room; playerId: PlayerId } | { cancelled: PlayerId } | { error: string; full?: Room } {
        let room = this.rooms.get(roomId)
        if (!room) {
            room = { roomId, regulation, players: {}, game: null, spectateAccess, spectators: new Map(), shownHands: new Set() }
            this.rooms.set(roomId, room)
        }

        const alreadySeated = (["p1", "p2"] as const).find(
            (pid) => room.players[pid]?.socketId === socketId,
        )
        if (alreadySeated) {
            if (room.game) return { error: "対戦がすでに始まっているため、参加を取り消せません" }
            delete room.players[alreadySeated]
            // 誰もいなくなったルームは残さない（次の join で作り直される）
            if (!room.players.p1 && !room.players.p2) this.rooms.delete(roomId)
            return { cancelled: alreadySeated }
        }

        const seat: PlayerId | null = !room.players.p1
            ? "p1"
            : !room.players.p2
              ? "p2"
              : null
        if (!seat) return { error: "このルームは満員です", full: room }

        room.players[seat] = { socketId, name, deck, connected: true, ...(playerRef !== undefined && { playerRef }) }
        return { room, playerId: seat }
    }

    // gameId から進行中のルームを探す（バグ報告への対戦ログ添付用）
    // roomId でルームを取る（デバッグ用の盤面差し替えが使う）
    getRoom(roomId: string): Room | null {
        return this.rooms.get(roomId) ?? null
    }

    findByGameId(gameId: string): Room | null {
        for (const room of this.rooms.values()) {
            if (room.game?.gameId === gameId) return room
        }
        return null
    }

    // socketId からルームと座席を探す
    findBySocket(
        socketId: string,
    ): { room: Room; playerId: PlayerId } | null {
        for (const room of this.rooms.values()) {
            for (const pid of ["p1", "p2"] as const) {
                if (room.players[pid]?.socketId === socketId) {
                    return { room, playerId: pid }
                }
            }
        }
        return null
    }

    // 切断処理。全員いなくなったらルームを破棄する。
    // ただし決着前の対局は残す（席の持ち主が resume で戻れるように。片付けは sweepAbandoned）
    leave(socketId: string): { room: Room; playerId: PlayerId } | null {
        const found = this.findBySocket(socketId)
        if (!found) return null
        const { room, playerId } = found
        const player = room.players[playerId]
        if (player) {
            player.connected = false
            player.disconnectedAt = Date.now()
        }
        if (room.game && !room.game.winner) return found

        // AI の席は常に connected なので、これを数えるとAI戦のルームが永久に残る。
        // 「人間が誰も残っていなければ破棄する」で数える
        const anyHumanConnected = (["p1", "p2"] as const).some((pid) => {
            const p = room.players[pid]
            return p?.connected === true && p.isAi !== true
        })
        if (!anyHumanConnected) this.rooms.delete(room.roomId)
        return found
    }

    // 決着前の対局の席に、同じ端末（playerRef）の新しい接続を座らせ直す。
    // 前の接続がまだ生きて見えていても置き換える（回線が黙って切れたとき、サーバーが気づくより先にクライアントが繋ぎ直すため）。
    // replaced は置き換えられた前の socketId（呼び出し側が切る）
    resume(playerRef: string, socketId: string): { room: Room; playerId: PlayerId; replaced: string | null } | null {
        for (const room of this.rooms.values()) {
            if (!room.game || room.game.winner) continue
            for (const pid of ["p1", "p2"] as const) {
                const player = room.players[pid]
                if (!player || player.isAi || player.playerRef !== playerRef) continue
                const replaced = player.connected && player.socketId !== socketId ? player.socketId : null
                player.socketId = socketId
                player.connected = true
                delete player.disconnectedAt
                return { room, playerId: pid, replaced }
            }
        }
        return null
    }

    // 人間が全員切れたまま graceMs 経った対局を破棄する
    sweepAbandoned(now: number, graceMs: number): void {
        for (const room of this.rooms.values()) {
            const humans = (["p1", "p2"] as const).map((pid) => room.players[pid]).filter((p) => p && !p.isAi)
            if (humans.every((p) => !p!.connected && now - (p!.disconnectedAt ?? 0) >= graceMs)) this.rooms.delete(room.roomId)
        }
    }
}

// ---- ランダムマッチの待機キュー ----
// 合言葉を決めずに「先に待っていた2人」を突き合わせる。順番待ちだけを持ち、
// レーティングや条件指定は扱わない（2026-08-23 ユーザー判断）
export interface MatchQueueEntry {
    socketId: string
    name: string
    deck: DeckSpec
    // 禁止・制限の選択（#1292）。同じ選択同士だけ組む
    regulation: Regulation
    playerRef?: string
    queuedAt: number
}

export class MatchQueue {
    private entries: MatchQueueEntry[] = []

    get size(): number {
        return this.entries.length
    }

    // その選択で待っている人数（待ち人数の配信は同じ選択の人数だけにする）
    sizeFor(regulation: Regulation): number {
        const key = regulationKey(regulation)
        return this.entries.filter((e) => regulationKey(e.regulation) === key).length
    }

    list(): readonly MatchQueueEntry[] {
        return this.entries
    }

    has(socketId: string): boolean {
        return this.entries.some((e) => e.socketId === socketId)
    }

    // 待機列に加える。すでに並んでいれば二重には入れない
    add(entry: Omit<MatchQueueEntry, "queuedAt" | "regulation"> & { regulation?: Regulation }): void {
        if (this.has(entry.socketId)) return
        this.entries.push({ ...entry, regulation: entry.regulation ?? NO_REGULATION, queuedAt: Date.now() })
    }

    // 待機列から外す。外したら true（キャンセル・切断の両方から呼ぶ）
    remove(socketId: string): boolean {
        const before = this.entries.length
        this.entries = this.entries.filter((e) => e.socketId !== socketId)
        return this.entries.length !== before
    }

    // 同じ禁止・制限の選択の2人を取り出す（先に並んだ組から）。揃っていなければ null（列は変えない）
    takePair(): [MatchQueueEntry, MatchQueueEntry] | null {
        for (let i = 0; i < this.entries.length; i++) {
            const j = this.entries.findIndex(
                (e, k) => k > i && regulationKey(e.regulation) === regulationKey(this.entries[i]!.regulation),
            )
            if (j < 0) continue
            const second = this.entries.splice(j, 1)[0]!
            const first = this.entries.splice(i, 1)[0]!
            return [first, second]
        }
        return null
    }

    // 待機中の socketId 一覧（待ち人数の配信先）
    socketIds(): string[] {
        return this.entries.map((e) => e.socketId)
    }
}
