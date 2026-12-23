// smoke パート1174（BS25 赤 U03：001-2/003-2/005-2 coresProtected leaveAtLeast／007-1 赤アルティメット条件のコスト置換／008-1・008-2 コストNとして扱う／005-3 名前絞り込みのLv6扱い。docs/design/BS25_PLAN_red.md）
import { act, assert, createGame, createInstance, effectiveBp, effectiveCost, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance } from "../../server/src/type"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { coreRemovalAllowed } from "../../server/src/logic/coreGate"
import { instBaseCost } from "../../shared/rules"

const DEBRI = "BS25-001" // デブリ・ザード（赤・コスト1）
const NEOARK = "BS25-003" // 生還者ネオ・アーク（赤・コスト3）
const DARK = "BS25-005" // ダークマタードラゴン（赤・コスト4）
const MAXIMUS = "BS25-007" // 爆炎象マキシマス（赤・コスト6）
const APATO = "BS25-008" // 恐竜空母アパト（赤・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_ULT = "SD19-010" // アルティメット・マ・グー（赤・新生・コスト6）
const PURPLE_ULT = "BS24-062" // アルティメット・ダークウィッチ（紫・新生・コスト5）
const SHORAI_ULT = "BS24-065" // アルティメット・ジガワスプ（緑・新生・コスト3）
const GAIA = "TEST-GAIA" // カード名に「ガイ・アスラ」を含むアルティメット（偽）
const OTHER_ULT = "TEST-OTHER" // 名前に「ガイ・アスラ」を含まない・新生でないアルティメット（偽）

const lv = (bp: number) => [{ level: 1, cores: 1, bp }, { level: 2, cores: 2, bp: bp + 1000 }, { level: 3, cores: 3, bp: bp + 2000 }, { level: 4, cores: 4, bp: bp + 3000 }, { level: 5, cores: 5, bp: bp + 4000 }, { level: 6, cores: 6, bp: bp + 5000 }]
CARD_DB.set(GAIA, { ...getCard(VANILLA), cardId: GAIA, name: "アルティメット・ガイ・アスラ", type: "ultimate", cost: 8, levels: lv(45000) } as never)
CARD_DB.set(OTHER_ULT, { ...getCard(VANILLA), cardId: OTHER_ULT, name: "アルティメット・モドキ", type: "ultimate", cost: 5, family: ["古竜"], levels: lv(1000) } as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DEBRI).name === "デブリ・ザード" && getCard(DEBRI).cost === 1, "DEBRIはデブリ・ザード")
    assert(getCard(NEOARK).name === "生還者ネオ・アーク" && getCard(NEOARK).cost === 3, "NEOARKは生還者ネオ・アーク")
    assert(getCard(DARK).name === "ダークマタードラゴン" && getCard(DARK).cost === 4, "DARKはダークマタードラゴン")
    assert(getCard(MAXIMUS).name === "爆炎象マキシマス" && getCard(MAXIMUS).cost === 6, "MAXIMUSは爆炎象マキシマス")
    assert(getCard(APATO).name === "恐竜空母アパト" && getCard(APATO).cost === 6, "APATOは恐竜空母アパト")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(RED_ULT).type === "ultimate" && getCard(RED_ULT).colors.includes("red"), "RED_ULTは赤のアルティメット")
    assert(getCard(PURPLE_ULT).type === "ultimate" && getCard(PURPLE_ULT).colors.includes("purple"), "PURPLE_ULTは紫のアルティメット")
    assert(getCard(SHORAI_ULT).type === "ultimate" && getCard(SHORAI_ULT).family.includes("新生") && getCard(SHORAI_ULT).cost === 3, "SHORAI_ULTは新生のコスト3")
    assert(getCard(GAIA).name.includes("ガイ・アスラ") && getCard(GAIA).type === "ultimate", "GAIAは名前にガイ・アスラを含むアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 001-2 お互いの効果で、このスピリットのコアは0個にならない ===")
{
    // 動く：相手の効果で3個取り除こうとしても2個だけ取れて1個残る
    const s = game("001a")
    const src = put(s, "p1", VANILLA, 1)
    const foe = put(s, "p2", DEBRI, 3)
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 3 })
    assert(foe.cores === 1, `相手の効果では1個残る（実際: ${foe.cores}）`)
    // 自分の効果でも同じ（Q4734）
    const src2 = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src2, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "spread", count: 1 })
    assert(foe.cores === 1, `自分の効果でも最後の1個は取れない（実際: ${foe.cores}）`)
}
{
    // 動かない：効果でなければ0個にできる（コスト支払い）。保護のないスピリットは効果でも0個になる
    const s = game("001b")
    const foe = put(s, "p2", DEBRI, 3)
    assert(
        coreRemovalAllowed(s, { ownerPid: "p2", target: foe, amount: 3, cause: "cost", actorPid: "p2" }) === 3,
        "コスト支払いでは3個とも使える",
    )
    const s2 = game("001b2")
    const plain = put(s2, "p2", VANILLA, 3)
    const src = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 3 })
    assert(plain.cores === 0, "保護のないスピリットは効果で0個になる")
}

console.log("=== 2. 007-1 自分の赤のアルティメットがいる間、手札のこのカードをコスト3にする ===")
{
    // 動く：赤のアルティメットがいて手札のコストが3
    const s = game("007a")
    putUlt(s, "p1", RED_ULT, 1)
    assert(effectiveCost(s, "p1", getCard(MAXIMUS)) === 3, "赤のアルティメットがいる間はコスト3")
}
{
    // 動かない：赤でないアルティメットだけではコスト6のまま
    const s = game("007b")
    putUlt(s, "p1", PURPLE_ULT, 1)
    assert(effectiveCost(s, "p1", getCard(MAXIMUS)) === 6, "紫のアルティメットではコスト6のまま")
    const s2 = game("007c")
    assert(effectiveCost(s2, "p1", getCard(MAXIMUS)) === 6, "アルティメットがいなければコスト6のまま")
}

console.log("=== 3. 008-1・008-2 新生のアルティメットすべてをコスト6/7として扱う ===")
{
    // 動く：自分のアタックステップの間、新生のアルティメット（コスト3）がコスト6扱い
    const s = game("008a")
    put(s, "p1", APATO, 1) // Lv1
    const ult = putUlt(s, "p1", SHORAI_ULT, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(instBaseCost(ult) === 6, `アタックステップ中はコスト6扱い（実際: ${instBaseCost(ult)}）`)
    // Lv3 のアパトは7として扱う
    const apato = s.players.p1.field.spirits.find((x) => x.cardId === APATO)!
    apato.cores = 3
    refreshLevelAsOverrides(s)
    assert(instBaseCost(ult) === 7, `Lv3のアパトはコスト7扱い（実際: ${instBaseCost(ult)}）`)
}
{
    // 動かない：メインステップでは印刷のコストのまま。新生でないアルティメットには効かない
    const s = game("008b")
    put(s, "p1", APATO, 1)
    const ult = putUlt(s, "p1", SHORAI_ULT, 1)
    assert(instBaseCost(ult) === 3, "メインステップではコスト3のまま")
    const other = putUlt(s, "p1", OTHER_ULT, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(instBaseCost(other) === 5, "新生でないアルティメットには効かない")
}

console.log("=== 4. 005-3 「ガイ・アスラ」のアルティメットすべてをLv6として扱う ===")
{
    // 動く：自分のアタックステップの間、Lv6扱いでBP50000
    const s = game("005a")
    put(s, "p1", DARK, 1)
    const gaia = putUlt(s, "p1", GAIA, 3) // Lv3
    act(s, "p1", { type: "nextPhase" })
    assert(instBaseCost(gaia) === 8, "コストは置き換えない（8のまま）")
    assert(effectiveBp(s, "p1", gaia) === 50000, `アタックステップ中はLv6扱いのBP50000（実際: ${effectiveBp(s, "p1", gaia)}）`)
}
{
    // 動かない：メインステップではLv3のまま。名前に「ガイ・アスラ」が入っていないアルティメットには効かない
    const s = game("005b")
    put(s, "p1", DARK, 1)
    const gaia = putUlt(s, "p1", GAIA, 3)
    const other = putUlt(s, "p1", OTHER_ULT, 3)
    assert(effectiveBp(s, "p1", gaia) === 47000, "メインステップではLv3のまま")
    act(s, "p1", { type: "nextPhase" })
    assert(effectiveBp(s, "p1", other) === 3000, "名前が違うアルティメットには効かない")
}

console.log("すべてのチェックに合格しました 🎉（part1174）")
