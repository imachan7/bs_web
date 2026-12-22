// smoke パート1773（removeCores の from 必須化と lifeCrush 等の dest 必須化：アルティメット漏れ6件＋SD32-X02＋BS37-029）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const SD34_010 = "SD34-010" // 死龍大帝バスカール（紫・スピリット）
const SD34_013 = "SD34-013" // ナイトメアドレイン（紫・マジック）
const BSC20_005 = "BSC20-005" // 蛇法師ズダ（紫・スピリット）
const BS34_019 = "BS34-019" // 後鬼（紫・スピリット）
const BS35_090 = "BS35-090" // アメジストライディーン（紫・マジック）
const SD32_X02 = "SD32-X02" // 天魔王ゴッド・ゼクス（6色・スピリット）
const BS37_029 = "BS37-029" // ハイカラ忍者バーバリホッパー（緑・スピリット）
const ULT_COST4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・スピリット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SD34_010).name === "死龍大帝バスカール", "SD34-010 は死龍大帝バスカール")
    assert(getCard(SD34_013).name === "ナイトメアドレイン", "SD34-013 はナイトメアドレイン")
    assert(getCard(BSC20_005).name === "蛇法師ズダ", "BSC20-005 は蛇法師ズダ")
    assert(getCard(BS34_019).name === "後鬼", "BS34-019 は後鬼")
    assert(getCard(BS35_090).name === "アメジストライディーン", "BS35-090 はアメジストライディーン")
    assert(getCard(SD32_X02).name === "天魔王ゴッド・ゼクス", "SD32-X02 は天魔王ゴッド・ゼクス")
    assert(getCard(BS37_029).name === "ハイカラ忍者バーバリホッパー", "BS37-029 はハイカラ忍者バーバリホッパー")
    assert(getCard(ULT_COST4).name === "アルティメット・ドラグサウルス" && getCard(ULT_COST4).type === "ultimate" && getCard(ULT_COST4).cost === 4, "BS24-058 はコスト4アルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function effectAction(cardId: string, effectId: string): EffectAction {
    const e = (getCard(cardId).effects ?? []).find((x) => x.id === effectId) as { action?: EffectAction } | undefined
    assert(e?.action !== undefined, `${effectId} の action が見つかる`)
    return e!.action!
}

console.log("=== 1. SD34-010-e1: 相手のアルティメットのコア4個を相手のトラッシュに置く ===")
{
    const s = game("sd34-010")
    const src = putSpirit(s, "p1", SD34_010, 1)
    const ult = putUlt(s, "p2", ULT_COST4, 5)
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p1", src, effectAction(SD34_010, "SD34-010-e1"), undefined, ["purple"], "spirit")
    assert(ult.cores === 1, `アルティメットのコアが 5→1 になるはず（実際: ${ult.cores}）`)
    assert(s.players.p2.trashCores === trashBefore + 4, `相手のトラッシュが +4 されるはず（前:${trashBefore}, 後:${s.players.p2.trashCores}）`)
}

console.log("=== 2. SD34-013-e1: バーストで相手のアルティメットのコア2個を相手のトラッシュに置く ===")
{
    const s = game("sd34-013-e1")
    const ult = putUlt(s, "p2", ULT_COST4, 4)
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p1", null, effectAction(SD34_013, "SD34-013-e1"), undefined, ["purple"], "magic")
    assert(ult.cores === 2, `アルティメットのコアが 4→2 になるはず（実際: ${ult.cores}）`)
    assert(s.players.p2.trashCores === trashBefore + 2, `相手のトラッシュが +2 されるはず（前:${trashBefore}, 後:${s.players.p2.trashCores}）`)
}

console.log("=== 3. SD34-013-e2: フラッシュでコスト4以下の相手のアルティメットのコア1個を相手のリザーブに置く ===")
{
    const s = game("sd34-013-e2")
    const ult = putUlt(s, "p2", ULT_COST4, 3)
    const resBefore = s.players.p2.reserve
    resolveAction(s, "p1", null, effectAction(SD34_013, "SD34-013-e2"), undefined, ["purple"], "magic")
    assert(ult.cores === 2, `アルティメットのコアが 3→2 になるはず（実際: ${ult.cores}）`)
    assert(s.players.p2.reserve === resBefore + 1, `相手のリザーブが +1 されるはず（前:${resBefore}, 後:${s.players.p2.reserve}）`)
}

console.log("=== 4. BSC20-005-e2: 相手のアルティメット1体のコアを1個だけになるように相手のリザーブに置く ===")
{
    const s = game("bsc20-005")
    const src = putSpirit(s, "p1", BSC20_005, 2)
    const ult = putUlt(s, "p2", ULT_COST4, 4)
    const resBefore = s.players.p2.reserve
    resolveAction(s, "p1", src, effectAction(BSC20_005, "BSC20-005-e2"), undefined, ["purple"], "spirit")
    assert(ult.cores === 1, `アルティメットのコアが 4→1 になるはず（実際: ${ult.cores}）`)
    assert(s.players.p2.reserve === resBefore + 3, `相手のリザーブが +3 されるはず（前:${resBefore}, 後:${s.players.p2.reserve}）`)
}

console.log("=== 5. BS34-019-e3: 呪鬼スピリット数ぶん相手のアルティメットのコアを相手のリザーブに置く ===")
{
    const s = game("bs34-019")
    const src = putSpirit(s, "p1", BS34_019, 1)
    const ult = putUlt(s, "p2", ULT_COST4, 3)
    const resBefore = s.players.p2.reserve
    resolveAction(s, "p1", src, effectAction(BS34_019, "BS34-019-e3"), undefined, ["purple"], "spirit")
    assert(ult.cores === 2, `アルティメットのコアが 3→2 になるはず（実際: ${ult.cores}）`)
    assert(s.players.p2.reserve === resBefore + 1, `相手のリザーブが +1 されるはず（前:${resBefore}, 後:${s.players.p2.reserve}）`)
}

console.log("=== 6. BS35-090-e1: 疲労状態の相手のアルティメットのコア3個を相手のトラッシュに置く ===")
{
    const s = game("bs35-090")
    const ult = putUlt(s, "p2", ULT_COST4, 5)
    ult.isRested = true
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p1", null, effectAction(BS35_090, "BS35-090-e1"), undefined, ["purple"], "magic")
    assert(ult.cores === 2, `疲労アルティメットのコアが 5→2 になるはず（実際: ${ult.cores}）`)
    assert(s.players.p2.trashCores === trashBefore + 3, `相手のトラッシュが +3 されるはず（前:${trashBefore}, 後:${s.players.p2.trashCores}）`)
}

console.log("=== 7. SD32-X02-e3 と二重持ち防止: アルティメットのコア2個が相手のトラッシュに置かれる ===")
{
    const s = game("sd32-x02")
    const src = putSpirit(s, "p1", SD32_X02, 2)
    const ult = putUlt(s, "p2", ULT_COST4, 4)
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p1", src, effectAction(SD32_X02, "SD32-X02-e3"), undefined, ["purple"], "spirit")
    assert(ult.cores === 2, `SD32-X02-e3 でアルティメットのコアが 4→2 になるはず（実際: ${ult.cores}）`)
    assert(s.players.p2.trashCores === trashBefore + 2, `相手のトラッシュが +2 されるはず（前:${trashBefore}, 後:${s.players.p2.trashCores}）`)

    // from:["spirit"] に filter.kinds:["spirit","ultimate"] を書いた場合でもアルティメットが漏れない
    const s2 = game("double-hold")
    const ult2 = putUlt(s2, "p2", ULT_COST4, 3)
    resolveAction(s2, "p1", null, { type: "removeCores", from: ["spirit"], to: "trash", target: "spread", count: 1, filter: { kinds: ["spirit", "ultimate"] } })
    assert(ult2.cores === 2, `from:["spirit"] でも filter.kinds に ultimate があれば漏れない（実際: ${ult2.cores}）`)
}

console.log("=== 8. BS37-029-e1: 付与したバトル勝利効果で相手のライフのコア1個を相手のトラッシュに置く ===")
{
    const s = game("bs37-029")
    const attacker = putSpirit(s, "p1", SD34_010, 1) // BP 7000
    const blocker = putSpirit(s, "p2", VANILLA, 1) // BP 1000
    // BS37-029-e1 の timedEffect（grantTrigger onBattleWin）を解決して付与する
    const seq = effectAction(BS37_029, "BS37-029-e1")
    assert(seq.type === "sequence", "BS37-029-e1 は sequence")
    const grantAct = (seq as Extract<EffectAction, { type: "sequence" }>).actions[0]!
    resolveAction(s, "p1", null, grantAct, attacker.instanceId, ["green"], "magic")
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    const resBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    let guard = 0
    while (s.battle && guard++ < 10) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    assert(s.players.p2.life === lifeBefore - 1, `相手のライフが 1 減るはず（前:${lifeBefore}, 後:${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 1, `減ったコアは相手のトラッシュに置かれるはず（前:${trashBefore}, 後:${s.players.p2.trashCores}）`)
    assert(s.players.p2.reserve === resBefore + 1, `相手のリザーブは破壊されたブロッカーのコア1個ぶんだけ増えるはず（前:${resBefore}, 後:${s.players.p2.reserve}）`)
}

console.log("✅ part1773 完了")
