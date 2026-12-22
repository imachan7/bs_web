// smoke パート1473（BS34 u17：F28 treatAsUnblocked の陣営の軸 / F29 fieldEvent alsoOnVanishByOpponent / F30 reductionColorsAtLeast）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { effectiveBp, instanceSymbolColors } from "../../shared/rules"

const ITTAN = "BS34-047" // 一反モメン（黄・スピリット・コスト5・magicAs）
const TOTAL_SONG = "BS34-068" // No.30 トータルソングマウンテン（黄・ネクサス・コスト4）
const KOCHO = "BS34-043" // 戦国姫 胡蝶（黄・スピリット・コスト3）
const AYAME = "BS34-X05" // 戦国姫 綾芽（黄・スピリット・コスト6）
const ULT_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const GALE = "BS09-032" // 飛鋼獣ゲイル・フォッカー（白・スピリット・軽減 白2緑2＝2色）
const USSON = "BS34-021" // 側近衆ウッソン（緑・スピリット・軽減 緑+究極＝1色）
const HOMURA = "BS34-002" // 側近衆ホムラマンドリル（赤・スピリット・軽減 赤+究極＝1色）
const DRAKEN = "BS09-003" // 角竜人ドラケン（赤・スピリット・Lv2 reductionColorsAtLeast:2 BP+2000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ITTAN).name === "一反モメン" && getCard(ITTAN).type === "spirit", "ITTANは一反モメン")
    assert(getCard(TOTAL_SONG).name === "No.30 トータルソングマウンテン" && getCard(TOTAL_SONG).type === "nexus", "TOTAL_SONGはトータルソングマウンテン")
    assert(getCard(KOCHO).name === "戦国姫 胡蝶" && getCard(KOCHO).type === "spirit", "KOCHOは戦国姫 胡蝶")
    assert(getCard(AYAME).name === "戦国姫 綾芽" && getCard(AYAME).type === "spirit", "AYAMEは戦国姫 綾芽")
    assert(getCard(ULT_DRAG).name === "アルティメット・ドラグサウルス" && getCard(ULT_DRAG).type === "ultimate", "ULT_DRAGはアルティメット")
    assert(getCard(GALE).name === "飛鋼獣ゲイル・フォッカー" && getCard(GALE).reduction.includes("white") && getCard(GALE).reduction.includes("green"), "GALEは2色軽減")
    assert(getCard(USSON).name === "側近衆ウッソン" && getCard(USSON).reduction.includes("ultimate"), "USSONは緑+究極軽減")
    assert(getCard(HOMURA).name === "側近衆ホムラマンドリル" && getCard(HOMURA).reduction.includes("ultimate"), "HOMURAは赤+究極軽減")
    assert(getCard(DRAKEN).name === "角竜人ドラケン", "DRAKENは角竜人ドラケン")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F28（動く）：自分アタック中の BS34-047 使用で Lv>=ブロッカーならBP比べずライフを減らす ===")
{
    const s = game("f28-ok")
    s.phase = "attack"
    s.turnPlayer = "p1"
    // p1: アルティメット（Lv3 BP6000）、p2: 戦国姫 綾芽（Lv2 コア2 BP7000）。BPは負けているが Lv3 >= Lv2
    const atk = putUltimate(s, "p1", ULT_DRAG, 1)
    const blk = putSpirit(s, "p2", AYAME, 2)
    s.players.p1.hand = [ITTAN]
    const p2LifeBefore = s.players.p2.life

    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言成功")
    assert(declareBlock(s, "p2", blk.instanceId) === null, "ブロック宣言成功")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側がフラッシュ2をパス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ2で一反モメン使用")
    assert((s.battle?.treatAsUnblocked?.length ?? 0) === 1, "アタッカー側の使用なので treatAsUnblocked が記録される")
    while (s.isFlashTiming && s.battle) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュ2パス")

    assert(s.players.p2.life === p2LifeBefore - 1, "BP負けでもLv以上なのでブロックされなかった扱いとなりライフが減る")
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === atk.instanceId), "アタッカーも破壊されない")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === blk.instanceId), "ブロッカーも破壊されない")
}

console.log("=== 2. F28（動かない）：相手アタック中に防御側が BS34-047 を使用しても記録されない ===")
{
    const s = game("f28-ng")
    s.phase = "attack"
    s.turnPlayer = "p1"
    // p1: アタッカー（Lv3 BP8000）、p2: ブロッカー（Lv1 BP5000）
    const atk = putSpirit(s, "p1", KOCHO, 5)
    const blk = putSpirit(s, "p2", AYAME, 1)
    s.players.p2.hand = [ITTAN]
    const p2LifeBefore = s.players.p2.life

    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言成功")
    assert(declareBlock(s, "p2", blk.instanceId) === null, "ブロック宣言成功")
    // 防御側（p2）がフラッシュで一反モメンを使用しても、attackerSideOnly により記録されない
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "防御側が一反モメン使用")
    assert((s.battle?.treatAsUnblocked?.length ?? 0) === 0, "相手アタック中なので treatAsUnblocked は記録されない")
    while (s.isFlashTiming && s.battle) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュ2パス")

    assert(s.players.p2.life === p2LifeBefore, "通常どおりBP比較されライフは減らない")
}

console.log("=== 3. F29（動く）：相手効果による消滅＋破壊が同時に起きても1回だけ1枚ドローする ===")
{
    const s = game("f29-ok")
    s.phase = "attack"
    s.turnPlayer = "p2"
    putNexus(s, "p1", TOTAL_SONG, 0) // Lv1
    const y0 = putSpirit(s, "p1", KOCHO, 1)
    const y1 = putSpirit(s, "p1", KOCHO, 1)
    const y2 = putSpirit(s, "p1", KOCHO, 1)
    const src = putSpirit(s, "p2", VANILLA, 1)
    const handBefore0 = s.players.p1.hand.length

    // 相手の効果による消滅単体でも1枚ドローする
    resolveAction(s, "p2", src, {
        type: "removeCores", from: ["spirit"],
        count: 1,
        to: "trash",
        filter: { kinds: ["spirit"] },
    })
    assert(s.players.p1.hand.length === handBefore0 + 1, "相手の効果による消滅単体でも1枚ドローする")

    const handBefore = s.players.p1.hand.length
    // p2 の効果で y1 を消滅・y2 を破壊（同時の消滅・破壊）
    resolveAction(s, "p2", src, {
        type: "sequence",
        actions: [
            { type: "removeCores", from: ["spirit"], count: 1, to: "trash", filter: { kinds: ["spirit"] } },
            { type: "destroy", count: 1 },
        ],
    })
    assert(s.players.p1.hand.length === handBefore + 1, "同時の消滅と破壊でも1回だけ1枚ドローする")
}

console.log("=== 4. F29（動かない）：自分の効果による消滅やアタックステップ外ではドローしない ===")
{
    const s = game("f29-ng")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putNexus(s, "p1", TOTAL_SONG, 0)
    const y1 = putSpirit(s, "p1", KOCHO, 1)
    const handBefore = s.players.p1.hand.length

    // 自分の効果で自分の黄スピリットを消滅させてもドローしない
    resolveAction(s, "p1", y1, {
        type: "removeCores", from: ["spirit"],
        side: "own",
        count: 1,
        to: "trash",
    })
    assert(s.players.p1.hand.length === handBefore, "自分の効果による消滅ではドローしない")

    // メインステップに相手の効果で消滅してもドローしない
    s.phase = "main"
    s.turnPlayer = "p2"
    putSpirit(s, "p1", KOCHO, 1)
    const src = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, {
        type: "removeCores", from: ["spirit"],
        count: 1,
        to: "trash",
    })
    assert(s.players.p1.hand.length === handBefore, "アタックステップ以外ではドローしない")
}

console.log("=== 5. F30（動く・動かない）：軽減2色以上だけシンボル0になり、1色+究極は対象外 ===")
{
    const s = game("f30-filter")
    putNexus(s, "p1", TOTAL_SONG, 2) // Lv2
    const twoColor = putSpirit(s, "p2", GALE, 1) // 白2・緑2（2色）
    const oneColorUlt = putSpirit(s, "p2", USSON, 1) // 緑・究極（1色）

    // p1 のターンを終了して p2 のメインステップへ進める（相手メインステップ開始時）
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1ターン終了→p2メインステップ開始時誘発")
    assert((s.phase as string) === "main" && (s.turnPlayer as string) === "p2", "p2のメインステップに到達")

    assert(instanceSymbolColors(twoColor).length === 0, "軽減2色の飛鋼獣ゲイル・フォッカーはシンボル0になる")
    assert(instanceSymbolColors(oneColorUlt).length === 1, "軽減1色+究極の側近衆ウッソンはシンボル0にならない")

    // 後出しの軽減2色スピリットもシンボル0になる
    const lateTwoColor = putSpirit(s, "p2", GALE, 1)
    assert(instanceSymbolColors(lateTwoColor).length === 0, "後から場に出た軽減2色スピリットもシンボル0になる")
}

console.log("=== 6. F30（Aura側の直し）：BS09-003 Lv2 は赤+究極のスピリットをBP+2000しない ===")
{
    const s = game("f30-aura")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", DRAKEN, 3) // 角竜人ドラケン Lv2（自分のAS中、軽減2色以上の自分スピリットBP+2000）
    const homura = putSpirit(s, "p1", HOMURA, 1) // 赤+究極（1色）Lv1 BP3000
    const gale = putSpirit(s, "p1", GALE, 1) // 白2+緑2（2色）Lv1 BP4000

    assert(effectiveBp(s, "p1", homura) === getCard(HOMURA).levels[0]!.bp, "軽減1色+究極のホムラマンドリルはBP+2000されない")
    assert(effectiveBp(s, "p1", gale) === getCard(GALE).levels[0]!.bp + 2000, "軽減2色のゲイル・フォッカーはBP+2000される")
}

console.log("すべてのチェックに合格しました 🎉（part1473）")
