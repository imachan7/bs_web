// smoke パート2435（CPU 同士の対戦 scripts/ai-decks.ts で見つけた2つの不具合。1枚ずつのテストでは踏めていなかった）
//   1. 置き先を「スピリットかリザーブか」から選ぶ効果で、スピリットが2体以上いると質問が永遠に繰り返した
//   2. 手札・オープンしたカードのバーストを発動すると、セットしていたバーストが消えた
import { assert, createGame, getCard, handleAction, placeBurst, putOnField, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countCards } from "./countCards"
import { viewFor } from "../../server/src/logic/GameState"

const VAN = "BS01-002"
const SHIMOBE = "BS45-RV001" // 刀の覇王ムサシード・アシュライガー（召喚するバースト）
const SET = "BS15-076" // 妖華吸血爪（先にセットしておく札）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 30
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.burst = null
        p.burstSet = false
        p.deck = Array.from({ length: 20 }, () => VAN)
    }
    return s
}

// 選択待ちを答え切る。上限まで答えても残るなら、進まなくなっている
function finish(s: GameState, pick: (s: GameState) => { option?: string; instanceId?: string } | undefined, each?: () => void): number {
    let n = 0
    for (; n < 40 && s.pendingChoice; n++) {
        const pc = s.pendingChoice
        const want = pick(s)
        const answer = want ?? (pc.orderPick ? { order: pc.orderPick.keys } : pc.options?.[0] !== undefined ? { option: pc.options[0] } : pc.candidates[0] !== undefined ? { instanceId: pc.candidates[0] } : pc.cardIndices?.[0] !== undefined ? { cardIndex: pc.cardIndices[0] } : {})
        const err = handleAction(s, pc.pid, { type: "resolveChoice", ...answer })
        assert(err === null, `答えられる（${pc.prompt}：${err ?? ""}）`)
        each?.()
    }
    assert(s.pendingChoice === null, `選択が終わる（残り：${s.pendingChoice?.prompt ?? ""}）`)
    return n
}

console.log("=== 1. 「リザーブ/スピリットに置く」：スピリットが2体以上いても進む ===")
for (const source of ["BSC32-016", "CB11-021"]) {
    const placeAction = { type: "placeCores" as const, from: "void" as const, to: "spirit" as const, count: 1, orReserve: true as const }
    assert(JSON.stringify(getCard(source).effects).includes('"orReserve":true'), `${source}は「リザーブ/スピリットに置く」を持つ`)
    for (const spirits of [0, 1, 2, 3]) {
        for (const toSpirit of [true, false]) {
            if (spirits === 0 && toSpirit) continue
            const s = game(`or-reserve-${source}-${spirits}-${toSpirit}`)
            const nexus = putOnField(s, "p1", source, 0)
            const mine = Array.from({ length: spirits }, () => putOnField(s, "p1", VAN, 1))
            const reserve = s.players.p1.reserve
            resolveAction(s, "p1", nexus, placeAction)
            const last = mine.at(-1)
            const n = finish(s, (g) => {
                const pc = g.pendingChoice!
                if (pc.options) return { option: toSpirit ? "対象の上に置く" : "リザーブに置く" }
                return { instanceId: last!.instanceId }
            })
            assert(n === (spirits === 0 ? 0 : toSpirit && spirits >= 2 ? 2 : 1), `${source}：スピリット${spirits}体・${toSpirit ? "スピリット" : "リザーブ"}：聞く回数（${n}）`)
            assert(s.players.p1.reserve === reserve + (toSpirit ? 0 : 1), `${source}：リザーブは${toSpirit ? "そのまま" : "+1"}`)
            mine.forEach((m) => assert(m.cores === (toSpirit && m === last ? 2 : 1), `${source}：選んだスピリットだけ+1`))
        }
    }
}

console.log("=== 2. 手札・オープンしたバーストを発動しても、セットしていたバーストは残る ===")
{
    // オープンしたカード：メフィスト・フェレス（BS18-X05）の効果をそのまま解決する
    const s = game("keep-set-revealed")
    const entry = getCard("BS18-X05").effects.find((e) => JSON.stringify(e).includes('"activateBurstIgnoringCondition"')) as { action: Parameters<typeof resolveAction>[3] } | undefined
    assert(entry !== undefined, "BS18-X05 はオープンしたバーストを発動する効果を持つ")
    const me = putOnField(s, "p1", "BS18-X05", 5)
    placeBurst(s, "p1", SET)
    s.players.p1.deck = [SHIMOBE, SHIMOBE, SHIMOBE, SHIMOBE, SHIMOBE, ...s.players.p1.deck]
    const cards = countCards(s)
    resolveAction(s, "p1", me, entry!.action)
    finish(s, () => undefined, () => {
        assert(!JSON.stringify(viewFor(s, { kind: "player", pid: "p2" }).players.p1).includes(SET), "よけてある間も、相手には中身が見えない")
    })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SHIMOBE), "オープンしたバーストで召喚した")
    assert(s.players.p1.burst === SET && s.players.p1.burstSet && s.players.p1.burstRevealedCardId === undefined, "セットしていたバーストが、伏せたまま残っている")
    assert(s.players.p1.burstAside === undefined && countCards(s) === cards, `カードの総数が変わらない（${cards} → ${countCards(s)}）`)
}
for (const same of [false, true]) {
    // 手札から：セット中の札と同じカードでも、別の1枚として扱う
    const s = game(`keep-set-hand-${same}`)
    const set = same ? SHIMOBE : SET
    placeBurst(s, "p1", set)
    s.players.p1.hand = [SHIMOBE]
    const source = putOnField(s, "p1", VAN, 1)
    const cards = countCards(s)
    resolveAction(s, "p1", source, { type: "activateBurstIgnoringCondition", from: "hand", optional: true })
    finish(s, () => undefined)
    assert(s.players.p1.hand.length === 0 && s.players.p1.field.spirits.filter((x) => x.cardId === SHIMOBE).length === 1, "手札のバーストで召喚した")
    assert(s.players.p1.burst === set && countCards(s) === cards, `セットしていた札が残る（同じカード：${same}）`)
}
{
    // マジックのバースト：発動した札だけがトラッシュへ行き、セットしていた札は残る
    const MAGIC_BURST = "BS14-091" // 双光気弾
    const s = game("keep-set-magic")
    if (getCard(MAGIC_BURST).effects.some((e) => e.kind === "burst")) {
        placeBurst(s, "p1", SET)
        s.players.p1.hand = [MAGIC_BURST]
        const cards = countCards(s)
        resolveAction(s, "p1", putOnField(s, "p1", VAN, 1), { type: "activateBurstIgnoringCondition", from: "hand", optional: true })
        finish(s, () => undefined)
        assert(s.players.p1.trashCards.includes(MAGIC_BURST) && s.players.p1.burst === SET && countCards(s) === cards + 1, "発動した札だけトラッシュへ")
    } else assert(false, `${MAGIC_BURST}はバーストを持つマジック`)
}
{
    // 発動中の効果で新しくセットしたら、もとの札は上書きされてトラッシュへ
    const s = game("aside-overwritten")
    const p = s.players.p1
    p.burst = SHIMOBE
    p.burstSet = true
    p.burstAside = [{ cardId: SET }]
    placeBurst(s, "p1", VAN)
    assert(p.burst === VAN && p.trashCards.includes(SET) && p.burstAside === undefined, "新しくセットした札だけが残る")
}
console.log("smoke part2435: OK")
