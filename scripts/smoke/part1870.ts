// smoke パート1870（BS40 u06a：F3 whileKourin 適用範囲拡大 ＋ BS40-021 / BS40-038 / BS40-045 / BS40-054 / BS40-RV006 / SD37-009）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { coreRemovalAllowed } from "../../server/src/logic/coreGate"

const REMUS = "BS40-021" // 煌魔竜フォール・ザ・レムス（紫・コスト7）
const ELK = "BS40-038" // 煌角獣ギガンテックエルク（白・コスト5）
const KAMICHU = "BS40-045" // カミチュー（黄・コスト2）
const CARDINCLE = "BS40-054" // 幻聖獣カーディンクル（黄・コスト8）
const ATLAS = "BS40-RV006" // カイザーアトラス皇帝（緑・コスト9）
const DIVALEON = "SD37-009" // 煌獅子ディバレオン（赤・コスト8）

const C1 = "BS01-002" // ロクケラトプス（赤・コスト1）
const C2_HYOSEI = "BS01-006" // メラット（赤・コスト2・漂精）
const C3_KOJU = "BS01-009" // ヴォルク・バブーン（赤・コスト3・皇獣）
const C4 = "BS01-012" // トライソードン（赤・コスト4）
const C5 = "BS01-016" // スケルトン・ジョウ（赤・コスト5）
const C6 = "BS01-020" // 翼刃竜スティラノドン（赤・コスト6）
const C7_KOJU = "BS02-012" // 地龍王ケンドラゴス（赤・コスト7・皇獣）
const WHITE_SP = "BS01-074" // バーサーカー・ガン（白・コスト1）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(REMUS).name === "煌魔竜フォール・ザ・レムス" && getCard(REMUS).cost === 7, "BS40-021 確認")
    assert(getCard(ELK).name === "煌角獣ギガンテックエルク" && getCard(ELK).cost === 5, "BS40-038 確認")
    assert(getCard(KAMICHU).name === "カミチュー" && getCard(KAMICHU).cost === 2, "BS40-045 確認")
    assert(getCard(CARDINCLE).name === "幻聖獣カーディンクル" && getCard(CARDINCLE).cost === 8, "BS40-054 確認")
    assert(getCard(ATLAS).name === "カイザーアトラス皇帝" && getCard(ATLAS).cost === 9, "BS40-RV006 確認")
    assert(getCard(DIVALEON).name === "煌獅子ディバレオン" && getCard(DIVALEON).cost === 8, "SD37-009 確認")
    assert(getCard(C2_HYOSEI).cost === 2 && getCard(C2_HYOSEI).family.includes("漂精"), "C2_HYOSEI 確認")
    assert(getCard(C3_KOJU).cost === 3 && getCard(C3_KOJU).family.includes("皇獣"), "C3_KOJU 確認")
    assert(getCard(C7_KOJU).cost === 7 && getCard(C7_KOJU).family.includes("皇獣"), "C7_KOJU 確認")
    assert(getCard(WHITE_SP).colors.includes("white"), "WHITE_SP 確認")
    assert(getCard(ULT).type === "ultimate", "ULT 確認")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => C1)
    s.players.p2.deck = Array.from({ length: 40 }, () => C1)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function enterBattleFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null && s.battle !== null && s.isFlashTiming, `アタック宣言が通る (${err ?? "ok"})`)
}

function finishBattle(s: GameState): void {
    for (let i = 0; i < 10 && s.battle !== null; i++) {
        if (s.isFlashTiming) {
            handleAction(s, s.priorityPlayer, { type: "pass" })
        } else {
            const defPid: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
            handleAction(s, defPid, { type: "takeLife" })
        }
    }
    assert(s.battle === null, "バトルを終了できた")
}

console.log("=== 1. BS40-021 煌魔竜フォール・ザ・レムス：immunityGrant(whileKourin) ＋ アタック/ブロック時 ===")
{
    const s = game("bs40-021")
    const low = put(s, "p1", C3_KOJU, 1) // コスト3（煌臨不可）
    const base = put(s, "p1", C4, 3) // コスト4・コア3（Lv2 維持）
    const att = put(s, "p2", C1, 3)
    s.players.p1.hand = [REMUS]

    // 相手アタック宣言 → 防御側 p1 のフラッシュで煌臨
    enterBattleFlash(s, "p2", att.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "BS40-021-e1: コスト3には煌臨できない")
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(ok === null && base.cardId === REMUS && (base.kourinOrigins?.length ?? 0) === 1, "BS40-021-e1: コスト4に煌臨できる")

    // 【煌臨中】相手の効果で破壊されない
    destroySpirit(s, "p1", base.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === base.instanceId), "BS40-021-e2: 煌臨元がある間は相手効果破壊されない")

    // Lv2 ブロック時：相手のスピリット/アルティメットのコア1個をリザーブへ
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const beforeCores = att.cores
    const blkErr = handleAction(s, "p1", { type: "block", instanceId: base.instanceId })
    assert(blkErr === null, `BS40-021-e4: ブロック宣言が通る (${blkErr ?? "ok"})`)
    assert(att.cores === beforeCores - 1, `BS40-021-e4: ブロック時に相手スピリットのコアが1個減る (${beforeCores} -> ${att.cores})`)

    // バトルを終えて自ターンに Lv2 アタック時
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    base.isRested = false
    const oppUlt = put(s, "p2", ULT, 4)
    const ultBefore = oppUlt.cores
    enterBattleFlash(s, "p1", base.instanceId)
    assert(oppUlt.cores === ultBefore - 1, `BS40-021-e3: アタック時に相手アルティメットのコアが1個減る (${ultBefore} -> ${oppUlt.cores})`)

    // 最後の煌臨元が無くなった時点で破壊耐性が止まる
    base.kourinOrigins = []
    destroySpirit(s, "p1", base.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === base.instanceId), "BS40-021-e2: 最後の煌臨元が無くなったら相手効果で破壊される")
}

console.log("=== 2. BS40-038 煌角獣ギガンテックエルク：煌臨時BP+5000 ＋ constraintGrant(whileKourin) ===")
{
    const s = game("bs40-038")
    const low = put(s, "p1", C2_HYOSEI, 1) // コスト2（煌臨不可）
    const base = put(s, "p1", C3_KOJU, 2) // コスト3・コア2（Lv2）
    const whiteAlly = put(s, "p1", WHITE_SP, 1) // 白スピリット
    const oppAtt = put(s, "p2", C1, 1)
    s.players.p1.hand = [ELK]

    const allyBaseBp = effectiveBp(s, "p1", whiteAlly)
    enterBattleFlash(s, "p2", oppAtt.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "BS40-038-e1: コスト2には煌臨できない")
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(ok === null && base.cardId === ELK, "BS40-038-e1: コスト3に煌臨できる")
    assert(effectiveBp(s, "p1", whiteAlly) === allyBaseBp + 5000, "BS40-038-e2: 煌臨時で自分のスピリットすべてBP+5000")

    // 【煌臨中】Lv2 相手アタックステップ：疲労状態の白スピリットでブロックできる
    whiteAlly.isRested = true
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blkOk = handleAction(s, "p1", { type: "block", instanceId: whiteAlly.instanceId })
    assert(blkOk === null, `BS40-038-e3: 煌臨元がある間は疲労状態の白スピリットでブロックできる (${blkOk ?? "ok"})`)

    // バトル終了後、最後の煌臨元が無くなった時点で疲労ブロック不可になる
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    const oppAtt2 = put(s, "p2", C1, 1)
    whiteAlly.isRested = true
    base.kourinOrigins = []
    enterBattleFlash(s, "p2", oppAtt2.instanceId)
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    const blkNg = handleAction(s, "p1", { type: "block", instanceId: whiteAlly.instanceId })
    assert(blkNg !== null, "BS40-038-e3: 最後の煌臨元が無くなったら疲労状態の白スピリットはブロックできない")
}

console.log("=== 3. BS40-045 カミチュー：煌臨時漂精回復 ＋ familyGrant(whileKourin) ===")
{
    const s = game("bs40-045")
    const low = put(s, "p1", C1, 1) // コスト1（煌臨不可）
    const base = put(s, "p1", C2_HYOSEI, 1) // コスト2
    const allyHyosei = put(s, "p1", C2_HYOSEI, 1)
    allyHyosei.isRested = true
    const oppAtt = put(s, "p2", C1, 1)
    s.players.p1.hand = [KAMICHU]

    enterBattleFlash(s, "p2", oppAtt.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "BS40-045-e1: コスト1には煌臨できない")
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(ok === null && base.cardId === KAMICHU, "BS40-045-e1: コスト2に煌臨できる")
    assert(!allyHyosei.isRested, "BS40-045-e2: 煌臨時で自分以外の漂精スピリット1体が回復する")

    // 【煌臨中】系統：「十冠」を得る
    assert(spiritHasFamily(s, "p1", base, "十冠"), "BS40-045-e3: 煌臨元がある間は系統「十冠」を持つ")

    // 最後の煌臨元が無くなった時点で「十冠」を失う
    base.kourinOrigins = []
    assert(!spiritHasFamily(s, "p1", base, "十冠"), "BS40-045-e3: 最後の煌臨元が無くなったら系統「十冠」を失う")
}

console.log("=== 4. BS40-054 幻聖獣カーディンクル：reviveOnDestroy(whileKourin) ＋ Lv3アタック時煌臨元破棄でアンブロッカブル ===")
{
    const s = game("bs40-054")
    const low = put(s, "p1", C4, 1) // コスト4（煌臨不可）
    const base = put(s, "p1", C5, 3) // コスト5・コア3（Lv3）
    const oppBlocker = put(s, "p2", C1, 1)
    s.players.p1.hand = [CARDINCLE]

    // 自アタックステップで別スピリットがアタック中に煌臨（または直接フラッシュで煌臨）
    const dummyAtt = put(s, "p1", C1, 1)
    enterBattleFlash(s, "p1", dummyAtt.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "BS40-054-e1: コスト4には煌臨できない")
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(ok === null && base.cardId === CARDINCLE && (base.kourinOrigins?.length ?? 0) === 1, "BS40-054-e1: コスト5に煌臨できる")

    // 【煌臨中】破壊時：同じ状態（疲労のまま）でフィールドに残る
    base.isRested = true
    destroySpirit(s, "p1", base.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === base.instanceId), "BS40-054-e2: 煌臨元がある間は破壊されてもフィールドに残る")
    assert(base.isRested, "BS40-054-e2: 同じ状態（疲労）で残る")

    // 前のバトルを終えてカーディンクル自身が Lv3 アタック → 煌臨元1枚を破棄してアンブロッカブル
    finishBattle(s)
    base.isRested = false
    enterBattleFlash(s, "p1", base.instanceId)
    assert((base.kourinOrigins?.length ?? 0) === 0 && s.players.p1.trashCards.includes(C5), "BS40-054-e3: Lv3アタック時に煌臨元1枚を破棄した")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blkNg = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blkNg !== null, "BS40-054-e3: ブロックされない")

    // 最後の煌臨元が無くなった直後：破壊されても残れない
    destroySpirit(s, "p1", base.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === base.instanceId), "BS40-054-e2: 最後の煌臨元が無くなったら破壊されてトラッシュへ行く")
}

console.log("=== 5. BS40-RV006 カイザーアトラス皇帝：BP勝ちライフ2トラッシュ ＋ globalConstraint(whileKourin) ===")
{
    const s = game("bs40-rv006")
    const low = put(s, "p1", C6, 1) // コスト6（煌臨不可）
    const base = put(s, "p1", C7_KOJU, 3) // コスト7・コア3（Lv2）
    const oppBlocker = put(s, "p2", C1, 2) // Lv1 BP1000（BP負けする）
    s.players.p1.hand = [ATLAS]

    enterBattleFlash(s, "p1", base.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "BS40-RV006-e1: コスト6には煌臨できない")
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(ok === null && base.cardId === ATLAS, "BS40-RV006-e1: コスト7に煌臨できる")

    // ブロックさせてバトル中状態を作る
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blkErr === null, `ブロック成立 (${blkErr ?? "ok"})`)

    // 【煌臨中】Lv2 バトル中：相手（ブロックした側）は、バトルしているスピリットのコアを取り除けない
    const removable = (actorPid: "p1" | "p2", cause: "effect" | "cost" | "player"): number =>
        coreRemovalAllowed(s, { ownerPid: "p2", target: oppBlocker, amount: 1, cause, actorPid, ...(cause === "effect" ? { sourceType: "magic" as const } : {}) })
    assert(removable("p2", "cost") === 0 && removable("p2", "effect") === 0 && removable("p2", "player") === 0, "BS40-RV006-e3: 相手はコスト・効果・移動のどれでも取り除けない")
    assert(removable("p1", "effect") === 1, "BS40-RV006-e3: こちらの効果では取り除ける")

    // 最後の煌臨元が無くなった時点で止まる
    base.kourinOrigins = []
    assert(removable("p2", "cost") === 1, "BS40-RV006-e3: 最後の煌臨元が無くなったら、相手もコストに使える")

    // バトル解決：BP勝ちで相手ライフ2個をトラッシュへ
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.life === lifeBefore - 2, `BS40-RV006-e2: BP勝ちで相手ライフが2減る (${lifeBefore} -> ${s.players.p2.life})`)
    assert(s.players.p2.trashCores === trashBefore + 2, `BS40-RV006-e2: 減ったライフ2個が相手トラッシュへ行く (${trashBefore} -> ${s.players.p2.trashCores})`)
}

console.log("=== 6. SD37-009 煌獅子ディバレオン：煌臨時BP合計20000破壊 ＋ triggered(whileKourin) ===")
{
    const s = game("sd37-009")
    const nonKoju = put(s, "p1", C5, 1) // 非皇獣・コスト5（煌臨不可）
    const lowKoju = put(s, "p1", C3_KOJU, 1) // 皇獣・コスト3（煌臨不可）
    const base = put(s, "p1", C7_KOJU, 3) // 皇獣・コスト7・コア3（Lv2 BP10000）
    const opp1 = put(s, "p2", C1, 1) // BP1000
    const opp2 = put(s, "p2", C4, 1) // BP3000
    s.players.p1.hand = [DIVALEON]

    const dummyAtt = put(s, "p1", C1, 1)
    enterBattleFlash(s, "p1", dummyAtt.instanceId)
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonKoju.instanceId }) !== null, "SD37-009-e1: 皇獣以外は煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowKoju.instanceId }) !== null, "SD37-009-e1: コスト4以下の皇獣には煌臨できない")
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(ok === null && base.cardId === DIVALEON, "SD37-009-e1: 皇獣かつコスト5以上に煌臨できる")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId || x.instanceId === opp2.instanceId), "SD37-009-e2: 煌臨時でBP合計20000までの相手スピリットを破壊")

    // 前のバトルを終える
    finishBattle(s)

    // 【煌臨中】Lv2 アタック時：自身のBP(10000)以下の相手スピリット1体を破壊
    const oppTarget1 = put(s, "p2", C4, 1)
    enterBattleFlash(s, "p1", base.instanceId)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget1.instanceId), "SD37-009-e3: 煌臨元がある間はアタック時にBP以下の相手1体を破壊する")

    // バトル終了後、最後の煌臨元が無くなった時点でアタック時効果が止まる
    finishBattle(s)
    base.isRested = false
    base.kourinOrigins = []
    const oppTarget2 = put(s, "p2", C4, 1)
    enterBattleFlash(s, "p1", base.instanceId)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget2.instanceId), "SD37-009-e3: 最後の煌臨元が無くなったらアタック時破壊が働かない")
}

console.log("✅ part1870 全件通過")
