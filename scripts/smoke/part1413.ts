// smoke パート1413（BS33 u01：N2 ソウルドライブ一式／F1 発動したバーストの色／F2 コア数のカウンタ。#1231）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { instanceSymbolColors } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const NEXUS = "BS16-061" // 暗雲射す鬼ヶ島（ネクサス）
const RED_BURST = "TEST-BS33-RED-BURST"
const GREEN_BURST = "TEST-BS33-GREEN-BURST"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS33-021").name === "伝令ジェネット", "021は伝令ジェネット")
    assert(getCard("BS33-025").name === "甲殻武者シカク", "025は甲殻武者シカク")
    assert(getCard("BS33-029").name === "戦国六武将テンセイ" && getCard("BS33-029").type === "ultimate", "029は戦国六武将テンセイ（アルティメット）")
    assert(getCard(NEXUS).type === "nexus", "BS16-061はネクサス")
    // 場面用のバースト：色だけが違う「1枚ドロー」
    const base = getCard("BSC17-X01")
    for (const [id, colors] of [[RED_BURST, ["red"]], [GREEN_BURST, ["green"]]] as const) {
        CARD_DB.set(id, {
            ...base,
            cardId: id,
            name: `場面用バースト（${colors[0]}）`,
            colors: [...colors],
            effects: [{ id: `${id}-e1`, kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } } as never],
        })
    }
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = interactive
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
    return inst
}
const answer = (s: GameState, option: string): void => {
    assert(s.pendingChoice?.options?.includes(option) === true, `「${option}」を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(act(s, "p1", { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}
const battlerCores = (s: GameState, pid: PlayerId): number =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].reduce((n, i) => n + i.cores, 0)
const onField = (s: GameState, pid: PlayerId, cardId: string): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((sp) => sp.cardId === cardId)

console.log("=== N2+F2 動く：ソウルドライブで除外し、リザーブ＋自分のスピリット/アルティメットのコア数だけ置く。021-2でリザーブ+3 ===")
{
    const s = game("1413-drive-ok", false)
    put(s, "p1", "BS33-021", 2) // Lv2
    const tensei = put(s, "p1", "BS33-029", 2, true) // コア3個（うち1個がソウルコア）Lv4
    put(s, "p1", VANILLA, 1)
    put(s, "p1", NEXUS, 5) // ネクサスのコアは数えない
    s.players.p1.reserve = 4
    s.players.p1.trashCores = 6 // トラッシュのコアも数えない
    put(s, "p2", VANILLA, 1)
    // 数えるのは リザーブ4＋021の2＋029の3＋バニラの1＝10個（除外したソウルコアも含む）
    assert(act(s, "p1", { type: "attack", instanceId: tensei.instanceId }) === null, "029でアタックする")
    assert(s.players.p1.soulCore?.zone === "removed", "ソウルコアはゲームから除外された")
    assert(battlerCores(s, "p1") === 2 + 3 + 1 - 1 + 10, "ボイドから10個が自分のスピリット/アルティメットに置かれた")
    assert(s.players.p1.reserve === 4 + 3, "021-2でボイドからコア3個がリザーブに置かれた")
    assert(s.players.p1.trashCores === 6, "トラッシュのコアは変わらない")
}

console.log("=== N2 動かない：021がLv1では021-2は発揮しない ===")
{
    const s = game("1413-drive-lv1")
    put(s, "p1", "BS33-021", 1) // Lv1
    const tensei = put(s, "p1", "BS33-029", 2, true)
    const mine = put(s, "p1", VANILLA, 1)
    s.players.p1.reserve = 4
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: tensei.instanceId }) === null, "029でアタックする")
    // 配分先はバニラに寄せる（021に置くとLv2に上がって発揮時点の条件を満たしてしまう）
    while (s.pendingChoice) {
        if (s.pendingChoice.options?.includes("発動する")) answer(s, "発動する")
        else if (s.pendingChoice.candidates?.includes(mine.instanceId)) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: mine.instanceId }) === null, "バニラに置く")
        } else break
    }
    assert(s.players.p1.soulCore?.zone === "removed", "ソウルドライブ自体は発揮した")
    assert(s.players.p1.reserve === 4, "Lv1の021ではリザーブに置かれない")
}

console.log("=== N2 動かない：断れば除外されず、021-2も発揮しない ===")
{
    const s = game("1413-drive-decline")
    put(s, "p1", "BS33-021", 2)
    const tensei = put(s, "p1", "BS33-029", 0, true) // ソウルコアだけ Lv3
    s.players.p1.reserve = 4
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: tensei.instanceId }) === null, "029でアタックする")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "発動を断る（スキップ）")
    assert(s.players.p1.soulCore?.zone === "instance", "断ればソウルコアは除外されない")
    assert(onField(s, "p1", "BS33-029"), "029は場に残る")
    assert(s.players.p1.reserve === 4, "021-2は発揮しない")
}

console.log("=== N2 動く：ソウルコアだけを乗せて消滅しながらでも発揮し、021-2も起こる（Q983） ===")
{
    const s = game("1413-drive-vanish", false)
    put(s, "p1", "BS33-021", 2)
    const tensei = put(s, "p1", "BS33-029", 0, true) // ソウルコアだけ。除外すると消滅する
    put(s, "p1", VANILLA, 1)
    s.players.p1.reserve = 2
    put(s, "p2", VANILLA, 1)
    // 数えるのは リザーブ2＋021の2＋029の1＋バニラの1＝6個
    assert(act(s, "p1", { type: "attack", instanceId: tensei.instanceId }) === null, "029でアタックする")
    assert(!onField(s, "p1", "BS33-029"), "029は消滅した")
    assert(s.players.p1.soulCore?.zone === "removed", "ソウルコアはゲームから除外された")
    assert(battlerCores(s, "p1") === 2 + 1 + 6, "消滅してもボイドから6個が置かれた")
    assert(s.players.p1.reserve === 2 + 3, "発生源が消滅しても021-2でリザーブ+3")
}

console.log("=== F1 動く：赤のバーストで025-2の疲労と赤シンボル追加の両方が起きる ===")
{
    const s = game("1413-burst-red")
    put(s, "p1", "BS33-025", 1)
    const mine = put(s, "p1", "BS33-021", 1) // 緑シンボルだけ
    const foe = put(s, "p2", VANILLA, 1)
    assert(activateBurstCard(s, "p1", RED_BURST, "set", true), "赤のバーストを発動する")
    assert(foe.isRested, "相手のスピリット1体が疲労した")
    // 赤シンボル追加の置き先を選ぶ
    assert(s.pendingChoice?.candidates?.includes(mine.instanceId) === true, "自分のスピリットを選べる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: mine.instanceId }) === null, "021を選ぶ")
    assert(instanceSymbolColors(mine).includes("red"), "021に赤シンボル1つが追加された")
}

console.log("=== F1 動かない：赤でないバーストでは疲労だけ起きてシンボルは追加されない ===")
{
    const s = game("1413-burst-green", false)
    put(s, "p1", "BS33-025", 1)
    const mine = put(s, "p1", "BS33-021", 1)
    const foe = put(s, "p2", VANILLA, 1)
    assert(activateBurstCard(s, "p1", GREEN_BURST, "set", true), "緑のバーストを発動する")
    assert(foe.isRested, "相手のスピリット1体が疲労した")
    assert(!instanceSymbolColors(mine).includes("red"), "赤シンボルは追加されない")
    assert(!s.pendingChoice, "選択待ちは残らない")
}
