// smoke パート1331（BSC16-u02：F14 カード名の異なる系統Xの自分のスピリットが N 体以上。issue #1055）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { ownFamilyNameKindsAtLeast } from "../../shared/rules/level"

const X01 = "BSC16-X01" // ［超神星アイドル］ノア・フルール（衣装）
const HILDA = "BSC16-011" // ［パペットアイドル］ヒルダ・マーガレット（衣装）
const DERIS = "BSC16-013" // ［アイドル七将］デリス・ペルティオ（衣装）
const NOA = "BSC16-009" // ノア・フルール（私服）
const VANILLA = "BS01-002" // ロクケラトプス

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X01).family.includes("衣装") && getCard(HILDA).family.includes("衣装") && getCard(DERIS).family.includes("衣装"), "3枚とも衣装")
    assert(getCard(NOA).family.includes("私服") && !getCard(NOA).family.includes("衣装"), "NOAは私服")
    assert(new Set([X01, HILDA, DERIS].map((id) => getCard(id).name)).size === 3, "名前が3種類")
}

console.log("=== F14 動く: 名前の異なる衣装3体でアタック時シンボルが2つになる ===")
{
    const s = game("f14-three-kinds")
    const me = put(s, "p1", X01, 4) // Lv3
    put(s, "p1", HILDA, 1)
    put(s, "p1", DERIS, 1)
    assert(ownFamilyNameKindsAtLeast(s, "p1", { family: "衣装", count: 3 }), "衣装の名前が3種類")
    assert(instanceSymbolCount(me) === 1, "アタック前はシンボル1つ")
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    assert(instanceSymbolCount(me) === 2, "黄シンボルが1つ追加されて2つ")
}

console.log("=== F14 動かない: 同名を含み2種類なら追加しない（私服も数えない） ===")
{
    const s = game("f14-two-kinds")
    const me = put(s, "p1", X01, 4) // Lv3
    put(s, "p1", HILDA, 1)
    put(s, "p1", HILDA, 1) // 同名2体目
    put(s, "p1", NOA, 1) // 私服は数えない
    assert(!ownFamilyNameKindsAtLeast(s, "p1", { family: "衣装", count: 3 }), "衣装の名前は2種類だけ")
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    assert(instanceSymbolCount(me) === 1, "シンボルは追加されない")
}

console.log("=== BSC16-013-e1: アブソリューツ3体でアタック時、相手のコア1個がリザーブへ ===")
{
    const s = game("bsc16-013-e1")
    const me = put(s, "p1", DERIS, 1)
    put(s, "p1", HILDA, 1)
    put(s, "p1", "BSC16-015", 1)
    const foe = put(s, "p2", VANILLA, 2)
    const reserveBefore = s.players.p2.reserve
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    assert(foe.cores === 1 && s.players.p2.reserve === reserveBefore + 1, "相手のコア1個がリザーブへ")
}

console.log("すべてのチェックに合格しました 🎉（part1331）")
