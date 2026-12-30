// smoke パート1950（対戦中の卓の観戦。docs/design/SPECTATE.md「確かめること」）
// 観戦者へ送るデータを文字列にして、見えてはいけないカードの番号を探す。
// 隠れたカードには目印つきの別番号（~h数字）を振る（同じ番号が場やトラッシュにあると漏れが見えないため。leakCheck.ts と同じ考え方）
import { act, assert, createGame, createInstance, getCard, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction, GameView, Viewer } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { fireFieldEventTriggers } from "../../server/src/logic/fieldEventTriggers"
import { MatchTickets } from "../../server/src/matchTickets"
import { RoomManager, type Room } from "../../server/src/roomManager"
import { MAX_SPECTATORS, addSpectator, canSpectate, findSpectated, passphraseTable, spectateAccessOf, spectateTables, spectatorViewer } from "../../server/src/spectators"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1）
const TODOL = "BS17-030" // トドール（白・コスト3）
const BURST = "BS14-096" // 冥皇封滅呪（バースト持ちのマジック）
const TARGET = "BS06-037" // 冥皇封滅呪の対象にするスピリット
const SEATS = ["p1", "p2"] as const

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VAN).name === "ロクケラトプス" && getCard(VAN).type === "spirit", "VAN はロクケラトプス")
    assert(getCard(TODOL).name === "トドール" && getCard(TODOL).type === "spirit", "TODOL はトドール")
    assert(getCard(BURST).name === "冥皇封滅呪" && getCard(BURST).effects.some((e) => e.kind === "burst"), "BURST は冥皇封滅呪")
    assert(getCard(TARGET).type === "spirit", "TARGET はスピリット")
}

let tagNo = 0
function tag(id: string): string {
    const t = `${id}~h${tagNo++}~`
    CARD_DB.set(t, { ...getCard(id), cardId: t })
    return t
}
const tagged = (id: string, n: number): string[] => Array.from({ length: n }, () => tag(id))

// 手札3枚・山札12枚・伏せたバーストを、両者とも1枚ずつ違う番号にした盤面
function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    for (const pid of SEATS) {
        const p = s.players[pid]
        p.reserve = 20
        p.hand = tagged(VAN, 3)
        p.deck = tagged(VAN, 12)
        p.burst = tag(BURST)
        p.burstSet = true
    }
    return s
}

const spectator = (shownHands: PlayerId[] = [], bottom: PlayerId = "p1"): Viewer => ({ kind: "spectator", bottom, shownHands })
const count = (v: GameView, ids: string[]): number => {
    const text = JSON.stringify(v)
    return ids.filter((id) => text.includes(id)).length
}

// 両方の向きで、見せていない手札・山札・伏せたバーストのどれも届かないこと。except は効果で公開されたカード
function noLeak(s: GameState, label: string, shownHands: PlayerId[] = [], except: string[] = []): void {
    for (const bottom of SEATS) {
        const v = viewFor(s, spectator(shownHands, bottom))
        const hidden = SEATS.flatMap((pid) => [
            ...(shownHands.includes(pid) ? [] : s.players[pid].hand),
            ...s.players[pid].deck,
            ...(s.players[pid].burst && s.players[pid].burstRevealedCardId !== s.players[pid].burst ? [s.players[pid].burst!] : []),
        ]).filter((id) => !except.includes(id))
        assert(hidden.length > 0 && count(v, hidden) === 0, `${label}：隠れたカード${hidden.length}枚の番号が、観戦者（下側 ${bottom}）のデータに無い`)
    }
}

console.log("=== 1. 手札は、見せると答えた対戦者の分だけ届く ===")
{
    const s = game("p1950-hand")
    const { p1, p2 } = s.players
    noLeak(s, "両方とも見せていない")
    assert(viewFor(s, spectator()).players.p1.hand === null && viewFor(s, spectator()).players.p1.handCount === 3, "枚数だけは届く")

    const one = viewFor(s, spectator(["p1"]))
    assert(count(one, p1.hand) === 3 && count(one, p2.hand) === 0, "p1 だけ見せる：p1 の3枚が届き、p2 は1枚も届かない")
    noLeak(s, "p1 だけ見せる", ["p1"])
    const both = viewFor(s, spectator(["p1", "p2"]))
    assert(count(both, [...p1.hand, ...p2.hand]) === 6, "両方が見せる：6枚とも届く")
    noLeak(s, "両方が見せる（山札とバーストは出ない）", ["p1", "p2"])
}

console.log("=== 2. 部屋の「見せる」は観戦者にだけ効き、「見せない」に戻すと次から届かない ===")
{
    const rooms = new RoomManager()
    const room = started(rooms, "r2")
    const s = room.game!
    const before = SEATS.map((pid) => JSON.stringify(viewFor(s, { kind: "player", pid })))
    room.shownHands.add("p1")
    addSpectator(room, "w1", undefined)
    assert(count(viewFor(s, spectatorViewer(room, "p2")), s.players.p1.hand) === 3, "見せると、観戦者には届く")
    assert(count(viewFor(s, { kind: "player", pid: "p2" }), s.players.p1.hand) === 0, "見せても、対戦相手には届かない")
    assert(SEATS.every((pid, i) => JSON.stringify(viewFor(s, { kind: "player", pid })) === before[i]), "対戦者に届くデータは、観戦者がいても・見せても1文字も変わらない")
    room.shownHands.delete("p1")
    assert(count(viewFor(s, spectatorViewer(room, "p2")), s.players.p1.hand) === 0, "見せないに戻すと届かない")
}

console.log("=== 3. 本人にだけ返す欄は、観戦者にはどちらの分も返らない ===")
{
    const s = game("p1950-own")
    s.players.p1.peekedOpponentCardIds = [s.players.p2.hand[0]!]
    s.players.p1.peekedOpponentBurstCardId = s.players.p2.burst!
    s.players.p1.payToNegate = true
    const own = viewFor(s, { kind: "player", pid: "p1" })
    assert(own.costSpendable !== undefined && own.players.p1.peekedOpponentCardIds !== undefined && own.players.p1.payToNegate === true, "前提：本人には返る")
    for (const bottom of SEATS) {
        const v = viewFor(s, spectator(["p1", "p2"], bottom))
        assert(v.spectating === true && v.you === bottom, `spectating が立ち、you は下側（${bottom}）`)
        for (const key of ["endTurnBlockedReason", "handUseDenials", "summonConditionRequiresSoulCore", "trashSummonable", "trashDeployable", "costSpendable", "costRemovalAllowed"] as const) {
            assert(v[key] === undefined, `GameView の ${key} が無い（下側 ${bottom}）`)
        }
        for (const pid of SEATS) {
            for (const key of ["tempHandKeywordGrants", "payToNegate", "peekedOpponentBurstCardId", "peekedOpponentDeckTopCardId", "peekedOpponentCardIds"] as const) {
                assert(v.players[pid][key] === undefined, `${pid} の ${key} が無い（下側 ${bottom}）`)
            }
        }
    }
    assert(viewFor(s, { kind: "player", pid: "p1" }).spectating === undefined, "対戦者のデータに spectating は付かない")
}

console.log("=== 4. 選択待ち（山札の候補・手札の候補）でも漏れない ===")
{
    const s = game("p1950-choice")
    const pickable = tag(TODOL)
    s.players.p1.deck.splice(5, 0, pickable)
    const fromDeck: EffectAction = { type: "moveCards", from: "deck", pick: { cardType: "spirit", nameIncludes: "トドール" }, count: 1, dest: "summon", pay: "free", optional: true }
    resolveAction(s, "p1", null, fromDeck)
    assert(s.pendingChoice?.cardZone === "deck" && count(viewFor(s, { kind: "player", pid: "p1" }), [pickable]) === 1, "前提：山札から選ぶ待ちが立ち、本人には候補が届く")
    noLeak(s, "山札から選ぶ待ち")
    const pc = viewFor(s, spectator()).pendingChoice!
    assert(pc.pid === "p1" && pc.candidates.length === 0 && (pc.cardIndices ?? []).length === 0, "候補は届かない")
    assert(pc.prompt === "アキラがカードを選択中…", `案内は「相手」ではなく対戦者の名前：${pc.prompt}`)
    assert(viewFor(s, { kind: "player", pid: "p2" }).pendingChoice?.prompt === "相手がカードを選択中…", "対戦相手への案内は今までどおり")

    const h = game("p1950-choice-hand")
    resolveAction(h, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "trash" } as EffectAction)
    assert(h.pendingChoice?.cardZone === "hand", "前提：手札から選ぶ待ちが立つ")
    noLeak(h, "手札から選ぶ待ち")
    assert((viewFor(h, spectator(["p1"])).pendingChoice?.cardIndices ?? []).length === 0, "手札を見せていても、選べる候補の印は届かない")
}

console.log("=== 5. オープンの場面：オープンしたカードだけが届く ===")
{
    const s = game("p1950-reveal")
    const opened = s.players.p1.deck.slice(0, 3)
    resolveAction(s, "p1", null, { type: "reveal", count: 3, pick: { cardType: "magic" }, rest: "deckBottom" })
    assert(s.pendingChoice !== null && s.revealedCards !== null, "前提：オープンして、戻す順番の選択待ちになる")
    assert(count(viewFor(s, spectator()), opened) === 3, "オープンした3枚は観戦者にも届く")
    noLeak(s, "オープン中", [], opened)
}

console.log("=== 6. バースト発動の場面：発動を宣言するまでは番号が届かない ===")
{
    const s = game("p1950-burst")
    s.turn = 1
    for (let i = 0; i < 2; i++) {
        const t = createInstance(TARGET, s.turn, 1)
        t.isRested = true
        s.players.p2.field.spirits.push(t)
    }
    const burst = s.players.p1.burst!
    fireFieldEventTriggers(s, "p1", "ownLifeDamaged")
    assert(s.pendingChoice?.burstActivate !== undefined && count(viewFor(s, { kind: "player", pid: "p1" }), [burst]) === 1, "前提：発動するかの待ちが立ち、本人には番号が届く")
    noLeak(s, "発動するか聞いている間")
    act(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(count(viewFor(s, spectator()), [burst]) === 1, "発動を宣言したら、観戦者にも届く")
    noLeak(s, "発動したあと")
}

console.log("=== 7. 手元（公開）は届き、手札・山札は届かない ===")
{
    const s = game("p1950-tegamoto")
    const open = tag(VAN)
    s.players.p2.tegamoto = [open]
    assert(count(viewFor(s, spectator()), [open]) === 1, "手元のカードは対戦者どうしでも見えるので届く")
    noLeak(s, "手元があるとき")
}

function started(rooms: RoomManager, roomId: string, access?: Room["spectateAccess"]): Room {
    rooms.join(roomId, `${roomId}-1`, "アキラ", "red", "ref-aaaaaaaaaaaaaaaa", undefined, access)
    const joined = rooms.join(roomId, `${roomId}-2`, "ユウキ", "purple", "ref-bbbbbbbbbbbbbbbb", undefined, access)
    if (!("room" in joined)) throw new Error("部屋を作れない")
    joined.room.game = game(roomId)
    return joined.room
}

console.log("=== 8. 見られる卓：ランダム・公開ルームは一覧に出て、合言葉ルームと AI 戦は出ない ===")
{
    const rooms = new RoomManager()
    const open = started(rooms, "open", spectateAccessOf("random", "open"))
    const pub = started(rooms, "pub", spectateAccessOf("pub:x", "pub"))
    const secret = started(rooms, "match-1", spectateAccessOf("room:ひみつ", "match-1"))
    const direct = started(rooms, "あいことば")
    const ai = rooms.createAiRoom("s-ai", "アキラ", "red", "AI", "purple").room
    ai.game = game("ai")
    const tables = spectateTables(rooms.list())
    assert(tables.map((t) => t.roomId).sort().join() === "open,pub", `一覧に出るのは2卓だけ：${tables.map((t) => t.roomId).join()}`)
    assert(tables[0]!.names.p1 === "アキラ" && tables[0]!.names.p2 === "ユウキ" && tables[0]!.turn === 3 && tables[0]!.spectators === 0, "名前・ターン・人数が入る")
    assert(passphraseTable(rooms.list(), "ひみつ") === secret && passphraseTable(rooms.list(), "あいことば") === direct, "同じ合言葉を入れた人には、その卓が見つかる")
    assert(passphraseTable(rooms.list(), "ちがう") === null && passphraseTable(rooms.list(), "open") === null, "合言葉が違えば見つからない")
    assert(!canSpectate(ai) && addSpectator(ai, "w", undefined) !== null, "AI 戦は番号を指定しても観戦できない")
    open.game!.winner = "p1"
    pub.players.p1!.connected = false
    assert(spectateTables(rooms.list()).map((t) => t.roomId).join() === "pub", "決着した卓は消え、片方が切れただけの卓は残る")

    const tickets = new MatchTickets(() => "match-9")
    const first = tickets.poll(undefined, "room:ひみつ")
    assert("ticket" in first && "roomId" in tickets.poll(undefined, "room:ひみつ"), "前提：同じ合言葉の2人が組まれる")
    assert(tickets.poolForRoom("match-9") === "room:ひみつ" && tickets.poolForRoom("知らない") === null, "部屋の番号から待ち合わせの場所が引ける")
}

console.log("=== 9. 観戦者は席を持たない（操作は断られ、部屋の片付けも止めない） ===")
{
    const rooms = new RoomManager()
    const room = started(rooms, "r9", { kind: "anyone" })
    assert(addSpectator(room, "w1", "ref-cccccccccccccccc") === null && findSpectated(rooms.list(), "w1") === room, "観戦に入れる")
    assert(rooms.findBySocket("w1") === null, "席は引けない＝ action は「ゲームが開始されていません」で断られる")
    assert(addSpectator(room, "w2", "ref-aaaaaaaaaaaaaaaa") !== null && !room.spectators.has("w2"), "対戦している人と同じ端末からは入れない")
    for (let i = room.spectators.size; i < MAX_SPECTATORS; i++) assert(addSpectator(room, `x${i}`, undefined) === null, `${i + 1}人目まで入れる`)
    assert(addSpectator(room, "over", undefined) !== null && room.spectators.size === MAX_SPECTATORS, "21人目は入れない")
    const full = rooms.join("r9", "s3", "ミナ", "red")
    assert("error" in full && full.full === room, "満員の返事に、どの部屋かが付く")
    room.game!.winner = "p1"
    rooms.leave("r9-1")
    rooms.leave("r9-2")
    assert(rooms.getRoom("r9") === null, "観戦者が残っていても、決着後に全員が切れたら部屋は消える")

    const room2 = started(rooms, "r10", { kind: "anyone" })
    addSpectator(room2, "w1", undefined)
    rooms.leave("r10-1")
    rooms.leave("r10-2")
    rooms.sweepAbandoned(Date.now() + 60 * 60_000, 1)
    assert(rooms.getRoom("r10") === null, "決着前に全員が切れた部屋も、観戦者が残っていても片付く")
}

console.log("すべてのチェックに合格しました 🎉（part1950）")
