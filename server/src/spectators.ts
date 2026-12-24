// 対戦中の卓の観戦（docs/design/SPECTATE.md）。
// 観戦者は席（Room.players）とは別に持つ。RoomManager.findBySocket は席しか探さないので、観戦者の action は今までどおり断られる
import type { Server, Socket } from "socket.io"
import type { PlayerId, Viewer } from "./type"
import { viewFor } from "./logic/GameState"
import type { Room, RoomManager } from "./roomManager"

// 配信の量の上限（Cloud Run の同時接続は80）
export const MAX_SPECTATORS = 20
// 決着してから観戦者の接続を切るまで。クライアントは結果の画面を出したままにする
const RESULT_MS = Number(process.env.SPECTATE_RESULT_MS ?? 10_000)

const SEATS = ["p1", "p2"] as const

export interface SpectateTable {
    roomId: string
    names: Record<PlayerId, string>
    turn: number
    spectators: number
}

// 待ち合わせの場所（matchTickets の pool）から、誰が観戦できる卓かを決める。
// null は待ち合わせを通らず socket の join で直接作られた部屋で、roomId そのものが合言葉
export function spectateAccessOf(pool: string | null, roomId: string): Room["spectateAccess"] {
    if (pool === null) return { kind: "passphrase", word: roomId }
    return pool.startsWith("room:") ? { kind: "passphrase", word: pool.slice("room:".length) } : { kind: "anyone" }
}

export function canSpectate(room: Room): boolean {
    return room.game !== null && !room.game.winner && room.spectateAccess.kind !== "none" && SEATS.some((pid) => room.players[pid]?.connected === true)
}

// ロビーの一覧に出す卓。合言葉ルームは載せない
export function spectateTables(rooms: Room[]): SpectateTable[] {
    return rooms
        .filter((r) => r.spectateAccess.kind === "anyone" && canSpectate(r))
        .map((r) => ({
            roomId: r.roomId,
            names: { p1: r.game!.players.p1.name, p2: r.game!.players.p2.name },
            turn: r.game!.turn,
            spectators: r.spectators.size,
        }))
}

// 同じ合言葉で対戦中の卓（同じ合言葉の卓がいくつもあれば、いちばん新しいもの）
export function passphraseTable(rooms: Room[], word: string): Room | null {
    return rooms.filter((r) => r.spectateAccess.kind === "passphrase" && r.spectateAccess.word === word && canSpectate(r)).at(-1) ?? null
}

export function spectatorViewer(room: Room, bottom: PlayerId): Viewer {
    return { kind: "spectator", bottom, shownHands: [...room.shownHands] }
}

export function findSpectated(rooms: Room[], socketId: string): Room | null {
    return rooms.find((r) => r.spectators.has(socketId)) ?? null
}

// 入れないときは理由を返す。入れたら null
export function addSpectator(room: Room | null, socketId: string, playerRef: string | undefined): string | null {
    if (!room || !canSpectate(room)) return "この対戦は終わっているか、観戦できません"
    // 同じブラウザの別のタブから入ると、相手が観戦者に見せている手札が見えてしまう
    if (playerRef !== undefined && SEATS.some((pid) => room.players[pid]?.playerRef === playerRef)) return "自分が対戦している卓は観戦できません"
    if (room.spectators.size >= MAX_SPECTATORS && !room.spectators.has(socketId)) return `観戦できる人数（${MAX_SPECTATORS}人）に達しています`
    room.spectators.set(socketId, "p1")
    return null
}

export interface Spectate {
    // 観戦者へ盤面を送る。決着していたら、少しあとに接続を切る予約をする
    broadcast: (room: Room) => void
    // 対戦者の画面の「観戦 N人・手札 …」を更新する
    notifySeat: (room: Room, pid: PlayerId) => void
    notice: (room: Room, message: string) => void
    leave: (socketId: string) => void
    // 対戦者が全員切れた卓の観戦者を帰す
    sweep: () => void
    attach: (socket: Socket, playerRef: string | undefined) => void
}

export function createSpectate(io: Server, rooms: RoomManager): Spectate {
    const closing = new WeakSet<Room>()

    const notifySeat = (room: Room, pid: PlayerId): void => {
        const player = room.players[pid]
        if (!player?.connected) return
        io.to(player.socketId).emit("spectators", { count: room.spectators.size, showing: room.shownHands.has(pid) })
    }
    const notifySeats = (room: Room): void => SEATS.forEach((pid) => notifySeat(room, pid))

    const sendView = (room: Room, socketId: string, bottom: PlayerId): void => {
        if (room.game) io.to(socketId).emit("state", viewFor(room.game, spectatorViewer(room, bottom)))
    }

    const close = (room: Room, message: string | null): void => {
        const ids = [...room.spectators.keys()]
        room.spectators.clear()
        for (const id of ids) {
            io.to(id).emit("spectateEnded", { message })
            io.sockets.sockets.get(id)?.disconnect(true)
        }
        notifySeats(room)
    }

    const broadcast = (room: Room): void => {
        if (room.spectators.size === 0 || !room.game) return
        // 向きは2通りしかないので、盤面のデータは向きごとに1回だけ作る
        for (const bottom of SEATS) {
            const ids = [...room.spectators].filter(([, b]) => b === bottom).map(([id]) => id)
            if (ids.length > 0) io.to(ids).emit("state", viewFor(room.game, spectatorViewer(room, bottom)))
        }
        if (room.game.winner && !closing.has(room)) {
            closing.add(room)
            setTimeout(() => close(room, null), RESULT_MS).unref()
        }
    }

    const leave = (socketId: string): void => {
        const room = findSpectated(rooms.list(), socketId)
        if (!room) return
        room.spectators.delete(socketId)
        notifySeats(room)
    }

    return {
        broadcast,
        notifySeat,
        notice: (room, message) => {
            for (const id of room.spectators.keys()) io.to(id).emit("spectateNotice", message)
        },
        leave,
        sweep: () => {
            for (const room of rooms.list()) {
                if (room.spectators.size === 0 || room.game?.winner) continue
                if (!SEATS.some((pid) => room.players[pid]?.connected)) close(room, "対戦している2人の接続が切れたため、観戦を終わりました")
            }
        },
        attach: (socket, playerRef) => {
            socket.on("spectate", (payload: { roomId?: unknown } | undefined) => {
                if (rooms.findBySocket(socket.id)) {
                    socket.emit("errorMessage", "対戦に参加している間は観戦できません")
                    return
                }
                leave(socket.id)
                const room = rooms.getRoom(String(payload?.roomId ?? ""))
                const error = addSpectator(room, socket.id, playerRef)
                if (error !== null || !room) {
                    socket.emit("spectateEnded", { message: error })
                    return
                }
                sendView(room, socket.id, "p1")
                notifySeats(room)
            })
            socket.on("stopSpectate", () => leave(socket.id))
            socket.on("swapSide", () => {
                const room = findSpectated(rooms.list(), socket.id)
                if (!room) return
                const bottom: PlayerId = room.spectators.get(socket.id) === "p1" ? "p2" : "p1"
                room.spectators.set(socket.id, bottom)
                sendView(room, socket.id, bottom)
            })
            socket.on("showHandToSpectators", (show: unknown) => {
                const found = rooms.findBySocket(socket.id)
                if (!found) return
                if (show === true) found.room.shownHands.add(found.playerId)
                else found.room.shownHands.delete(found.playerId)
                broadcast(found.room)
                notifySeat(found.room, found.playerId)
            })
            socket.on("disconnect", () => leave(socket.id))
        },
    }
}
