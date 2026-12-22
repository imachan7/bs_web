// smoke パート1378（BS31 u16：F16 絞り込みの否定軸 costNotSameAsSelf・nameNotContains。docs/design/BS31_UNITS.md）
import {
    assert,
    createGame,
    createInstance,
    effectSources,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"

const DORO = "BS31-060" // 泥ターボ（黄・スピリット・コスト8・系統：妖戒）
const NURIKABE = "BS31-057" // ヌリカベ（黄・スピリット・コスト4・系統：家臣・妖戒）
const MAYOI = "BS31-093" // マヨイ家（黄・ネクサス・コスト3）
const LOVE = "BS31-094" // No.38 ラブプリンセス（黄・ネクサス・コスト4）
const COST3 = "BS01-008" // メタルバーン（スピリット・コスト3・バニラ）
const COST5 = "BS03-009" // 火吹きメルト（スピリット・コスト5・バニラ）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（アルティメット・コスト4）
const ULT5 = "BS24-059" // アルティメット・プテラトマホーク（アルティメット・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DORO).name === "泥ターボ" && getCard(DORO).family.includes("妖戒"), "DOROは泥ターボ（系統：妖戒）")
    assert(getCard(NURIKABE).name === "ヌリカベ" && getCard(NURIKABE).cost === 4 && getCard(NURIKABE).family.includes("妖戒"), "NURIKABEはコスト4・系統：妖戒")
    assert(getCard(MAYOI).name === "マヨイ家" && getCard(MAYOI).type === "nexus", "MAYOIはマヨイ家（ネクサス）")
    assert(getCard(LOVE).name === "No.38 ラブプリンセス" && getCard(LOVE).type === "nexus", "LOVEはNo.38 ラブプリンセス（ネクサス）")
    assert(getCard(COST3).cost === 3 && getCard(COST5).cost === 5, "COST3/COST5はコスト3/5のスピリット")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "ULT4はコスト4のアルティメット")
    assert(getCard(ULT5).type === "ultimate" && getCard(ULT5).cost === 5, "ULT5はコスト5のアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => COST3)
    s.players.p2.deck = Array.from({ length: 40 }, () => COST3)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    const type = getCard(cardId).type
    if (type === "nexus") field.nexuses.push(inst)
    else if (type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 060-1 動く：ソウルコアが乗った泥ターボがいる間、コスト4の妖戒は同じコストでしかブロックできない ===")
{
    const s = game("f16-060-ok")
    const doro = put(s, "p1", DORO, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: doro.instanceId }
    const attacker = put(s, "p1", NURIKABE, 1)
    const sameSpirit = put(s, "p2", NURIKABE, 1)
    const lowSpirit = put(s, "p2", COST3, 1)
    const highSpirit = put(s, "p2", COST5, 1)
    const sameUlt = put(s, "p2", ULT4, 1)
    const highUlt = put(s, "p2", ULT5, 1)
    assert(canBlock(s, "p2", sameSpirit, "p1", attacker) === null, "同じコスト4のスピリットではブロックできる")
    assert(canBlock(s, "p2", sameUlt, "p1", attacker) === null, "同じコスト4のアルティメットではブロックできる")
    assert(canBlock(s, "p2", lowSpirit, "p1", attacker) !== null, "コスト3のスピリットではブロックできない")
    assert(canBlock(s, "p2", highSpirit, "p1", attacker) !== null, "コスト5のスピリットではブロックできない")
    assert(canBlock(s, "p2", highUlt, "p1", attacker) !== null, "コスト5のアルティメットではブロックできない")
}

console.log("=== 2. 060-1 動かない：ソウルコアがリザーブにある／妖戒でないアタッカーでは制限なし ===")
{
    const s = game("f16-060-ng-soul")
    put(s, "p1", DORO, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    const attacker = put(s, "p1", NURIKABE, 1)
    const lowSpirit = put(s, "p2", COST3, 1)
    assert(canBlock(s, "p2", lowSpirit, "p1", attacker) === null, "ソウルコアがリザーブにあればコスト違いでもブロックできる")

    const s2 = game("f16-060-ng-family")
    const doro2 = put(s2, "p1", DORO, 1)
    s2.players.p1.soulCore = { zone: "instance", instanceId: doro2.instanceId }
    const attacker2 = put(s2, "p1", COST5, 1)
    const lowSpirit2 = put(s2, "p2", COST3, 1)
    assert(canBlock(s2, "p2", lowSpirit2, "p1", attacker2) === null, "系統「妖戒」でないアタッカーには制限が掛からない")
}

console.log("=== 3. 094-2 動く：Lv2でソウルコアが乗っている間、相手の通常のネクサスの効果が止まる ===")
{
    const s = game("f16-094-ok")
    const love = put(s, "p1", LOVE, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: love.instanceId }
    const mayoi = put(s, "p2", MAYOI, 0)
    assert(!effectSources(s, "p2").some((x) => x.instanceId === mayoi.instanceId), "相手のマヨイ家の効果が止まる")
    const mayoi2 = put(s, "p2", MAYOI, 0)
    assert(!effectSources(s, "p2").some((x) => x.instanceId === mayoi2.instanceId), "後から配置した相手のネクサスも止まる")
}

console.log("=== 4. 094-2 動かない：No.入り・自分のネクサス・ソウルコア不在・Lv1では止まらない ===")
{
    const s = game("f16-094-ng-name")
    const love = put(s, "p1", LOVE, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: love.instanceId }
    const oppLove = put(s, "p2", LOVE, 0)
    const ownMayoi = put(s, "p1", MAYOI, 0)
    assert(effectSources(s, "p2").some((x) => x.instanceId === oppLove.instanceId), "カード名に「No.」が入っている相手のネクサスは止まらない")
    assert(effectSources(s, "p1").some((x) => x.instanceId === ownMayoi.instanceId), "自分のネクサスは止まらない")

    const s2 = game("f16-094-ng-soul")
    put(s2, "p1", LOVE, 2)
    s2.players.p1.soulCore = { zone: "reserve" }
    const mayoi2 = put(s2, "p2", MAYOI, 0)
    assert(effectSources(s2, "p2").some((x) => x.instanceId === mayoi2.instanceId), "ソウルコアが離れていれば効果は戻る")

    const s3 = game("f16-094-ng-level")
    const love3 = put(s3, "p1", LOVE, 0)
    s3.players.p1.soulCore = { zone: "instance", instanceId: love3.instanceId }
    const mayoi3 = put(s3, "p2", MAYOI, 0)
    assert(effectSources(s3, "p2").some((x) => x.instanceId === mayoi3.instanceId), "Lv1では止まらない")
}

console.log("すべてのチェックに合格しました 🎉（part1378）")
