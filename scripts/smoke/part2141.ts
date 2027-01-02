// smoke パート2141（BS48 小さい部品5つ: F48-5・F48-10・F48-11・F48-12・F48-14 ＋ BS48-033・056・058・093・094 全エントリ）
import { resetLedger } from "../../server/src/logic/zoneLedger"
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { runTurnStart as engineRunTurnStart, endTurn as engineEndTurn } from "../../server/src/logic/PhaseManager"
import { instanceSymbolCount } from "../../shared/rules"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { handAbilityEffectiveCost, magicFreeUseSurcharge, magicSurcharge } from "../../shared/cost"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { isBurstSetImmune } from "../../shared/rules/level"

const BENI = "BS48-033" // ベニテングジカ（緑・スピリット・コスト3・F48-5: 相手の手元にスピリット2枚以上でアタックライフ減少時追加-1）
const MARI = "BS48-056" // 神華の妖精女王マリーゴールド（黄・スピリット・コスト7・楽族・F48-10: バースト召喚＋場の楽族マジック無償発揮→手札戻し可＋Lv2/3アタック時下ドロー）
const SEMIR = "BS48-058" // 神海賊セミール（青・スピリット・コスト3・F48-12: 1ターン目召喚時疲労で4枚破棄＋粉砕＋アタック時シンボル0）
const CLOVER = "BS48-093" // クローバーフィールド（黄・マジック・コスト4・楽族付与・F48-11: 場の楽族マジック2/4/6枚でBP+2000/コア保護/バウンス耐性＋フラッシュBP-5000→0破壊可→場置き）
const IRIS = "BS48-094" // アイリスフィールド（黄・マジック・コスト5・楽族・F48-14: 楽族アタック中お互い黄以外のマジック/アクセル+1コスト＋フラッシュライフガード→場置き）
const BELLA = "BS48-095" // ベラドンナフィールド（黄・マジック・コスト7・楽族付与）
const UTA_MAGIC = "BSC18-042" // ヒーリングメロディ（黄・マジック・タイプ：歌・非楽族）
const UTA_SP = "BSC23-019" // 【歌】マジック参照（AuraCounter.ownFieldMagics { typeTag: "歌" } 既存互換確認用）
const MAGIC_USE_TRIGGER_NX = "BS02-081" // Lv1-2 アタックステップ: ownMagicUsed でボイドからリザーブ+1（F48-10 非使用確認用）
const HAND_IMMUNE_NX = "BS12-067" // 月光集める塔（Lv1: 自分の手札は相手の効果を受けない。Q25631 確認用）
const ULT_10K = "BS24-058" // アルティメット・ドラグサウルス（Lv3: BP6000 / Lv4: BP10000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000/3000/4000）
const RED_MAGIC = "BS01-118" // コールオブロスト（赤・マジック・コスト4・軽減赤2・メイン/フラッシュ）
const WHITE_MAGIC = "BS01-144" // サイレントウォール（白・マジック・コスト4・軽減白2・フラッシュ）
const RED_ACCEL = "BS37-005" // 壬獣アクセルエッジ（赤・スピリット・アクセルコスト5(赤2白2)）
const YELLOW_ACCEL = "BS37-049" // レーシングペンタン（黄・スピリット・アクセルコスト4(黄2)）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BENI).name === "ベニテングジカ" && getCard(BENI).cost === 3, "BENIはBS48-033")
    assert(getCard(MARI).name === "神華の妖精女王マリーゴールド" && getCard(MARI).family.includes("楽族"), "MARIはBS48-056")
    assert(getCard(SEMIR).name === "神海賊セミール" && getCard(SEMIR).cost === 3, "SEMIRはBS48-058")
    assert(getCard(CLOVER).name === "クローバーフィールド" && getCard(CLOVER).type === "magic", "CLOVERはBS48-093")
    assert(getCard(IRIS).name === "アイリスフィールド" && getCard(IRIS).family.includes("楽族"), "IRISはBS48-094")
    assert(getCard(UTA_MAGIC).type === "magic" && !getCard(UTA_MAGIC).family.includes("楽族"), "UTA_MAGICは非楽族の歌マジック")
    assert(getCard(HAND_IMMUNE_NX).type === "nexus", "HAND_IMMUNE_NXは月光集める塔")
    assert(getCard(ULT_10K).type === "ultimate" && getCard(ULT_10K).levels[1]?.bp === 10000, "ULT_10KはLv4でBP10000")
    assert(getCard(RED_ACCEL).colors[0] === "red" && getCard(YELLOW_ACCEL).colors[0] === "yellow", "アクセルカード色確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], msg: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${msg}: ${err ?? ""}`)
}

function accelCost(s: GameState, pid: PlayerId, cardId: string): number {
    const c = getCard(cardId)
    const fx = c.effects.find((e) => e.kind === "handActivated")
    if (!fx || fx.kind !== "handActivated" || !("pay" in fx.cost)) throw new Error(`no pay handActivated: ${cardId}`)
    return handAbilityEffectiveCost(s, pid, fx.cost.pay, fx.cost.reduction ?? [], c, "hand", "accel")
}

function startAttack(s: GameState, pid: PlayerId, attackerId: string): void {
    s.phase = "attack"
    act(s, pid, { type: "attack", instanceId: attackerId }, "アタック宣言")
}

// =========================================================================
// 1. F48-5（BS48-033 ベニテングジカ）: opponentTegamotoCards を CardPick で数える
// =========================================================================
console.log("=== 1. F48-5（BS48-033）相手手元スピリット2枚以上で追加ライフ-1 ===")
{
    // 1-A: 相手手元にスピリット2枚 → アタックでライフ減少時に追加で1個リザーブへ（計2減）
    const s = game("f48-5-hit")
    const beni = putSpirit(s, "p1", BENI, 1)
    s.players.p2.tegamoto.push(VANILLA, VANILLA)
    const lifeBefore = s.players.p2.life
    const resBefore = s.players.p2.reserve
    startAttack(s, "p1", beni.instanceId)
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore - 2, `相手ライフが2減る（アタック1＋BS48-033-e1で1）: ${s.players.p2.life}`)
    assert(s.players.p2.reserve === resBefore + 2, `相手リザーブに2個置かれる: ${s.players.p2.reserve}`)
}
{
    // 1-B: 相手手元にスピリット1枚＋マジック1枚（計2枚だがスピリットは1枚）→ 発揮しない
    const s = game("f48-5-miss")
    const beni = putSpirit(s, "p1", BENI, 1)
    s.players.p2.tegamoto.push(VANILLA, RED_MAGIC)
    const lifeBefore = s.players.p2.life
    startAttack(s, "p1", beni.instanceId)
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore - 1, `スピリット1枚＋マジック1枚では追加-1されない: ${s.players.p2.life}`)
}

// =========================================================================
// 2. F48-10（BS48-056 神華の妖精女王マリーゴールド）: 場のマジック無償発揮＋手札戻し可
// =========================================================================
console.log("=== 2. F48-10（BS48-056）セット耐性・バースト場マジック無償発揮・Lv2下ドロー ===")
{
    // 2-A: BS48-056-e1 トラッシュに楽族があるとセット中バーストが相手効果を受けない
    const s = game("f48-10-e1")
    placeBurst(s, "p1", MARI)
    assert(!isBurstSetImmune(s, "p1", MARI, "p2"), "トラッシュに楽族なし → バースト耐性なし")
    s.players.p1.trashCards.push(CLOVER) // familyGrant(alsoOutsideField) で楽族を持つ
    assert(isBurstSetImmune(s, "p1", MARI, "p2"), "トラッシュに楽族あり → セット中バーストが相手効果を受けない")
}
{
    // 2-B: BS48-056-e2 バースト召喚 → 場の楽族マジック（同名2枚のうち選んだ方）を無償発揮 → 途中で選択待ちになっても最後に手札戻しを聞く
    //      発揮中も場の枚数が減らず BS48-093 の BP+2000 が維持され、使用時誘発（BS02-081）も使用回数も動かない
    const s = game("f48-10-return-hand", true)
    s.phase = "attack"
    placeBurst(s, "p1", MARI)
    putNexus(s, "p1", MAGIC_USE_TRIGGER_NX, 1) // ownMagicUsed でリザーブ+1
    const clover1 = putFieldMagic(s, "p1", CLOVER)
    const clover2 = putFieldMagic(s, "p1", CLOVER) // 同名2枚目
    const uta = putFieldMagic(s, "p1", UTA_MAGIC) // 非楽族なので候補外
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1) // BP1000 → -5000 で BP0
    putSpirit(s, "p2", MARI, 1) // 2体目を置いて BP-5000 の対象選択を確実に出す
    s.players.p1.reserve = 5
    const magicUsedBefore = s.magicUsedThisTurn.p1 ?? 0

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0] === "発動する", `バースト発動確認が出る: ${JSON.stringify(s.pendingChoice?.options)}`)
    act(s, "p1", { type: "resolveChoice", option: "発動する" }, "バースト発動")
    act(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" }, "マリーゴールド召喚コア選択")
    const mariInst = s.players.p1.field.spirits.find((sp) => sp.cardId === MARI)
    assert(mariInst !== undefined, "マリーゴールドが召喚された")
    const resAfterSummon = s.players.p1.reserve

    // 場の楽族マジックを instanceId で選ぶ（非楽族 UTA_MAGIC は候補外、同名2枚とも候補に入る）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "場のマジック任意対象選択が出る")
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.includes(clover1.instanceId) && cands.includes(clover2.instanceId), "同名2枚とも候補に入る")
    assert(!cands.includes(uta.instanceId), "非楽族は候補外")
    act(s, "p1", { type: "resolveChoice", instanceId: clover1.instanceId }, "同名2枚のうち clover1 を選ぶ")

    // 効果解決途中（BP-5000 対象選択待ち）: 場のマジック枚数は減らず2枚のまま、BS48-093×2 の BP+2000×2=9000 が維持
    assert(s.pendingChoice?.kind === "target", "BS48-093 の BP-5000 対象選択で途中停止")
    assert(s.players.p1.field.magics.filter((m) => m.cardId === CLOVER).length === 2, "解決途中も場の楽族マジック枚数が減らない")
    assert(effectiveBp(s, "p1", mariInst!) === 9000, `解決途中も2枚以上のBP+2000×2が維持される: ${effectiveBp(s, "p1", mariInst!)}`)
    assert((s.magicUsedThisTurn.p1 ?? 0) === magicUsedBefore, "マジック使用回数に数えない")
    assert(s.players.p1.reserve === resAfterSummon, "使用時誘発（BS02-081）が起きていない")

    // BP-5000 対象選択 → BP0破壊する → 最後に手札に戻すかを聞く
    act(s, "p1", { type: "resolveChoice", instanceId: oppSp1.instanceId }, "BP-5000対象選択")
    assert(s.pendingChoice?.kind === "option", "BP0破壊の任意確認")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "BP0破壊する")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("手札に戻す") === true && s.pendingChoice.options?.includes("戻さない") === true, `途中で選択待ちを挟んでも最後に手札戻しを聞く: ${JSON.stringify(s.pendingChoice?.options)}`)
    act(s, "p1", { type: "resolveChoice", option: "手札に戻す" }, "手札に戻すを選ぶ")

    assert(s.pendingChoice === null, "選択終了")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp1.instanceId), "BP0になった相手スピリットが破壊された")
    assert(s.players.p1.hand.includes(CLOVER), "選んだ clover1 が手札に戻った")
    assert(!s.players.p1.field.magics.some((m) => m.instanceId === clover1.instanceId), "選んだ clover1 は場から消えた")
    assert(s.players.p1.field.magics.some((m) => m.instanceId === clover2.instanceId), "もう1枚の同名 clover2 は場に残る")
    assert(s.players.p1.field.magics.some((m) => m.instanceId === uta.instanceId), "別の場マジックはそのまま残る")
    assert((s.magicUsedThisTurn.p1 ?? 0) === magicUsedBefore, "解決後もマジック使用回数に数えない")
    assert(s.players.p1.reserve === resAfterSummon, "解決後も使用時誘発（BS02-081）は起きていない")
}
{
    // 2-C: BS48-056-e2 場のマジック発揮後に「戻さない」を選ぶ → フィールドに1枚のまま残る（重複しない）
    const s = game("f48-10-stay-field", true)
    placeBurst(s, "p1", MARI)
    const clover = putFieldMagic(s, "p1", CLOVER)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 5

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    act(s, "p1", { type: "resolveChoice", option: "発動する" }, "バースト発動")
    act(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" }, "マリーゴールド召喚コア選択")
    act(s, "p1", { type: "resolveChoice", instanceId: clover.instanceId }, "クローバー発揮")

    let askedReturn = false
    let steps = 0
    while (s.pendingChoice && steps++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            act(s, pc.pid, { type: "resolveChoice", instanceId: oppSp.instanceId }, "対象選択")
        } else if (pc.kind === "option" && pc.options) {
            if (pc.options.includes("戻さない")) {
                askedReturn = true
                act(s, pc.pid, { type: "resolveChoice", option: "戻さない" }, "戻さないを選ぶ")
            } else {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }, "破壊する")
            }
        }
    }
    assert(askedReturn, "「手札に戻す / 戻さない」の確認が出た")
    assert(!s.players.p1.hand.includes(CLOVER), "手札には戻らない")
    assert(s.players.p1.field.magics.filter((m) => m.cardId === CLOVER).length === 1, `フィールドに重複せず1枚のまま残る: ${s.players.p1.field.magics.length}`)
}
{
    // 2-D: BS48-056-e2 場のマジックを断る（スキップ）→ 発揮も戻しもしない
    const s = game("f48-10-decline", true)
    placeBurst(s, "p1", MARI)
    putFieldMagic(s, "p1", CLOVER)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 5

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    act(s, "p1", { type: "resolveChoice", option: "発動する" }, "バースト発動")
    act(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" }, "マリーゴールド召喚コア選択")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "場のマジック任意選択が出る")
    act(s, "p1", { type: "resolveChoice" }, "発揮しない（スキップ）を選ぶ")
    assert(s.pendingChoice === null, "断るとそのまま終了（戻し確認も出ない）")
    assert(effectiveBp(s, "p2", oppSp) === 1000, "相手スピリットはBP減少していない")
    assert(s.players.p1.field.magics.filter((m) => m.cardId === CLOVER).length === 1 && s.players.p1.hand.length === 0, "クローバーは場に残る")
}
{
    // 2-D2: BS48-056-e2 「楽族」のマジックが場に無い（非楽族だけ）→ 召喚だけで終了
    const s = game("f48-10-no-rakuzoku", true)
    placeBurst(s, "p1", MARI)
    putFieldMagic(s, "p1", UTA_MAGIC)
    s.players.p1.reserve = 5

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    act(s, "p1", { type: "resolveChoice", option: "発動する" }, "バースト発動")
    act(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" }, "マリーゴールド召喚コア選択")
    assert(s.pendingChoice === null, "楽族マジックが無いので召喚だけで選択待ちなし")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MARI), "マリーゴールドは召喚されている")
    assert(s.players.p1.field.magics.some((m) => m.cardId === UTA_MAGIC), "非楽族マジックはそのまま")
}
{
    // 2-D3: BS48-056-e2 効果の途中でそのカードがフィールドを離れていたら、手札に戻すかは聞かない
    const s = game("f48-10-left-midway", true)
    placeBurst(s, "p1", MARI)
    const clover = putFieldMagic(s, "p1", CLOVER)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", MARI, 1)
    s.players.p1.reserve = 5

    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    act(s, "p1", { type: "resolveChoice", option: "発動する" }, "バースト発動")
    act(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" }, "マリーゴールド召喚コア選択")
    act(s, "p1", { type: "resolveChoice", instanceId: clover.instanceId }, "クローバー発揮")
    assert(s.pendingChoice?.kind === "target", "BP-5000対象選択待ち")
    // 効果解決の途中でそのカードがフィールドから離れた状況を模擬
    s.players.p1.field.magics = s.players.p1.field.magics.filter((m) => m.instanceId !== clover.instanceId)
    s.players.p1.trashCards.push(CLOVER)
    resetLedger() // 解決の途中で、テストが直接トラッシュを書き換えたため
    act(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId }, "BP-5000対象選択")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }, "BP0破壊しない")
    assert(s.pendingChoice === null, "途中で場を離れていたので手札に戻すかは聞かずに終了")
    assert(!s.players.p1.hand.includes(CLOVER), "手札には戻らない")
}
{
    // 2-E: BS48-056-e3 Lv2アタック時にデッキの下から1枚ドロー（Lv1ではドローしない）
    const s = game("f48-10-e3")
    const mariLv2 = putSpirit(s, "p1", MARI, 2) // Lv2: cores 2
    s.players.p1.deck = [VANILLA, VANILLA, CLOVER] // 末尾がデッキの下
    startAttack(s, "p1", mariLv2.instanceId)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === CLOVER, `Lv2アタック時デッキの下からドロー: ${JSON.stringify(s.players.p1.hand)}`)

    const s1 = game("f48-10-e3-lv1")
    const mariLv1 = putSpirit(s1, "p1", MARI, 1) // Lv1
    s1.players.p1.deck = [VANILLA, CLOVER]
    startAttack(s1, "p1", mariLv1.instanceId)
    assert(s1.players.p1.hand.length === 0, "Lv1アタック時はドローしない")
}

// =========================================================================
// 3. F48-11（BS48-093 クローバーフィールド）: AuraCounter.ownFieldMagics の CardPick 化
// =========================================================================
console.log("=== 3. F48-11（BS48-093）場の楽族マジック2/4/6枚閾値・フラッシュ・歌マジック既存互換 ===")
{
    // 3-A: e1 系統：「楽族」付与（場外でも有効）
    const s = game("f48-11-e1")
    assert(cardHasFamily(s, "p1", getCard(CLOVER), "楽族"), "場外でもクローバーフィールドは系統：楽族を持つ")
}
{
    // 3-B: e2（2枚以上でBP+2000）、e3（4枚以上でコア1個以下にならない）、e4（6枚以上でバウンス耐性）
    const s = game("f48-11-thresholds")
    const mari = putSpirit(s, "p1", MARI, 1) // Lv1 BP5000（楽族）
    const vanilla = putSpirit(s, "p1", VANILLA, 1) // Lv1 BP1000（非楽族）

    // 楽族1枚＋非楽族1枚（計2枚だが楽族は1枚）→ BP+2000 は掛からない
    putFieldMagic(s, "p1", CLOVER)
    putFieldMagic(s, "p1", UTA_MAGIC)
    assert(effectiveBp(s, "p1", mari) === 5000, `楽族1枚＋非楽族1枚ではBP+2000なし: ${effectiveBp(s, "p1", mari)}`)

    // 楽族2枚目追加 → BP+2000（非楽族には掛からない）
    putFieldMagic(s, "p1", IRIS)
    assert(effectiveBp(s, "p1", mari) === 7000, `楽族2枚でBP+2000: ${effectiveBp(s, "p1", mari)}`)
    assert(effectiveBp(s, "p1", vanilla) === 1000, `非楽族スピリットはBP変化なし: ${effectiveBp(s, "p1", vanilla)}`)

    // 楽族3枚目（まだ4枚未満）→ 相手効果コア除去でコア0になり消滅する
    putFieldMagic(s, "p1", BELLA)
    mari.cores = 2
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 2 })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === mari.instanceId), "楽族3枚ではコア保護されず消滅する")

    // 楽族4枚目追加 → 相手効果コア除去でコア1個が残る
    const mari4 = putSpirit(s, "p1", MARI, 2)
    putFieldMagic(s, "p1", CLOVER)
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 2 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === mari4.instanceId) && mari4.cores === 1, `楽族4枚でコア1個以下にならない: cores=${mari4.cores}`)

    // 楽族5枚目（まだ6枚未満）→ 相手効果バウンスで手札に戻る
    putFieldMagic(s, "p1", IRIS)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { family: "楽族" } })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === mari4.instanceId), "楽族5枚では手札バウンスを受ける")

    // 楽族6枚目追加 → 手札バウンスもデッキバウンスも受けない
    const mari6 = putSpirit(s, "p1", MARI, 1)
    putFieldMagic(s, "p1", BELLA)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { family: "楽族" } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === mari6.instanceId), "楽族6枚で手札バウンス耐性")
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1, filter: { family: "楽族" } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === mari6.instanceId), "楽族6枚でデッキバウンス耐性")
}
{
    // 3-C: e5 クローバーフィールドを通常フラッシュ使用 → BP-5000 → 任意破壊を断る → フィールドに置かれる
    const s = game("f48-11-e5", true)
    const att = putSpirit(s, "p1", VANILLA, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    putSpirit(s, "p2", MARI, 1) // 2体目を置いて対象選択を確実に出す
    s.players.p1.hand = [CLOVER]
    startAttack(s, "p1", att.instanceId)
    act(s, "p2", { type: "pass" }, "p2フラッシュパス")
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "クローバーフィールド使用")
    // BP-5000 対象選択
    assert(s.pendingChoice?.kind === "target", "BP-5000対象選択")
    act(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId }, "対象選択OK")
    // BP0破壊するか → 断る
    assert(s.pendingChoice?.kind === "option", "BP0破壊の任意選択")
    const noOpt = s.pendingChoice?.options?.[1]!
    act(s, "p1", { type: "resolveChoice", option: noOpt }, "破壊しないを選ぶ")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId) && effectiveBp(s, "p2", oppSp) === 0, "破壊を断ったのでBP0で残る")
    assert(s.players.p1.field.magics.some((m) => m.cardId === CLOVER), "使用後に自分のフィールドに置かれた")
}
{
    // 3-D: 既存の typeTag: "歌" の ownFieldMagics 互換確認（BSC23-019）
    const s = game("f48-11-compat")
    putFieldMagic(s, "p1", UTA_MAGIC)
    putSpirit(s, "p2", VANILLA, 1)
    const utaSp = putSpirit(s, "p1", UTA_SP, 1)
    fireSummonTrigger(s, "p1", utaSp)
    assert(utaSp.cores === 2, `既存 typeTag:"歌" の ownFieldMagics でボイドからコア+1: cores=${utaSp.cores}`)
}

// =========================================================================
// 4. F48-12（BS48-058 神海賊セミール）: ゲームの1ターン目判定（Q7728）
// =========================================================================
console.log("=== 4. F48-12（BS48-058）1ターン目召喚時疲労4破棄・後攻1ターン目非発揮・粉砕・シンボル0 ===")
{
    // 4-A: 先攻1ターン目（turn === 1）召喚 → 疲労して相手デッキ4枚破棄
    const s = createGame("f48-12-turn1", { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    engineRunTurnStart(s)
    assert(s.turn === 1 && s.turnPlayer === "p1", `先攻1ターン目: turn=${s.turn}`)
    s.players.p1.reserve = 6
    s.players.p1.hand = [SEMIR]
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.phase = "main"
    const deckBefore = s.players.p2.deck.length
    act(s, "p1", { type: "summon", handIndex: 0 }, "1ターン目召喚")
    const semir = s.players.p1.field.spirits.find((sp) => sp.cardId === SEMIR)
    assert(semir !== undefined && semir.isRested, "1ターン目召喚時効果でセミールが疲労した")
    assert(s.players.p2.deck.length === deckBefore - 4, `相手デッキ4枚破棄: ${s.players.p2.deck.length}`)
}
{
    // 4-B: 先攻1ターン目 対話で疲労コストを断る → 回復のまま・デッキ破棄なし
    const s = createGame("f48-12-decline", { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = true
    engineRunTurnStart(s)
    s.players.p1.reserve = 6
    s.players.p1.hand = [SEMIR]
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.phase = "main"
    const deckBefore = s.players.p2.deck.length
    act(s, "p1", { type: "summon", handIndex: 0 }, "1ターン目召喚(対話)")
    assert(s.pendingChoice?.kind === "option", "疲労コストの支払確認が出る")
    const noOpt = s.pendingChoice?.options?.[1]!
    act(s, "p1", { type: "resolveChoice", option: noOpt }, "疲労しないを選ぶ")
    const semir = s.players.p1.field.spirits.find((sp) => sp.cardId === SEMIR)
    assert(semir !== undefined && !semir.isRested, "断ったのでセミールは回復のまま")
    assert(s.players.p2.deck.length === deckBefore, "相手デッキは破棄されない")
}
{
    // 4-C: 後攻1ターン目（turn === 2、Q7728）召喚 → 発揮しない
    const s = createGame("f48-12-turn2", { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    engineRunTurnStart(s)
    engineEndTurn(s)
    engineRunTurnStart(s)
    assert(s.turn === 2 && s.turnPlayer === "p2", `後攻の最初のターンは2ターン目: turn=${s.turn}`)
    s.players.p2.reserve = 6
    s.players.p2.hand = [SEMIR]
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.phase = "main"
    const deckBefore = s.players.p1.deck.length
    act(s, "p2", { type: "summon", handIndex: 0 }, "2ターン目召喚")
    const semir = s.players.p2.field.spirits.find((sp) => sp.cardId === SEMIR)
    assert(semir !== undefined && !semir.isRested, "後攻1ターン目(Q7728)では発揮せず疲労しない")
    assert(s.players.p1.deck.length === deckBefore, "後攻1ターン目(Q7728)ではデッキ破棄されない")
}
{
    // 4-D: BS48-058-e2【粉砕】＋ BS48-058-e3 アタック時シンボル0
    const s = game("f48-12-e2-e3")
    const semir = putSpirit(s, "p1", SEMIR, 3) // Lv2
    const deckBefore = s.players.p2.deck.length
    const lifeBefore = s.players.p2.life
    startAttack(s, "p1", semir.instanceId)
    assert(s.players.p2.deck.length === deckBefore - 2, `Lv2粉砕で2枚破棄: ${deckBefore - s.players.p2.deck.length}`)
    assert(instanceSymbolCount(semir) === 0, `アタック中シンボル0: ${instanceSymbolCount(semir)}`)
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore, "シンボル0なのでライフは減らない")
}

// =========================================================================
// 5. F48-14（BS48-094 アイリスフィールド）: お互い黄以外のマジック/アクセル +1コスト（Q25631）＋ ライフガード
// =========================================================================
console.log("=== 5. F48-14（BS48-094）黄以外のマジック/アクセル+1コスト（手札耐性貫通）・ライフガード ===")
{
    // 5-A: 楽族アタック中、お互い黄以外のマジック/アクセルが+1コスト。黄マジック/黄アクセルは+0。手札耐性を貫通（Q25631）
    const s = game("f48-14-surcharge")
    putFieldMagic(s, "p1", IRIS)
    const mari = putSpirit(s, "p1", MARI, 4) // 楽族 Lv3 BP10000（赤アクセルのBP6000以下破壊に耐える）
    putNexus(s, "p2", HAND_IMMUNE_NX, 1) // 相手手札が効果を受けない状態（白シンボル1あり。Q25631）

    // アタック前はまだ+0（p2は白シンボル1があるので白軽減1効く: 白マジック4-1=3、赤マジック4、赤アクセル5-1=4）
    assert(magicSurcharge(s, "p2", getCard(RED_MAGIC)) === 0, "アタック前はマジック余分コスト0")
    assert(accelCost(s, "p2", RED_ACCEL) === 4, `アタック前は赤アクセル通常コスト4(5-白軽減1): ${accelCost(s, "p2", RED_ACCEL)}`)

    // 楽族がアタック宣言 → フラッシュタイミング
    s.players.p1.hand = [RED_MAGIC, CLOVER, RED_ACCEL, YELLOW_ACCEL]
    s.players.p2.hand = [RED_MAGIC, CLOVER, RED_ACCEL, YELLOW_ACCEL]
    startAttack(s, "p1", mari.instanceId)

    // 相手側（p2、手札耐性あり）: 黄以外のマジック・アクセルが +1
    assert(magicSurcharge(s, "p2", getCard(RED_MAGIC)) === 1, "Q25631: 手札耐性があっても相手赤マジック+1")
    assert(magicFreeUseSurcharge(s, "p2", getCard(RED_MAGIC)) === 1, "無償使用時の余分コストも+1")
    assert(effectiveCost(s, "p2", getCard(RED_MAGIC), true) === 5, `赤マジック(コスト4)+1=5: ${effectiveCost(s, "p2", getCard(RED_MAGIC), true)}`)
    assert(effectiveCost(s, "p2", getCard(WHITE_MAGIC), true) === 4, `白マジック(コスト4-白軽減1)+1=4: ${effectiveCost(s, "p2", getCard(WHITE_MAGIC), true)}`)
    assert(effectiveCost(s, "p2", getCard(CLOVER), true) === 4, `黄マジックは+0のまま(コスト4): ${effectiveCost(s, "p2", getCard(CLOVER), true)}`)
    assert(accelCost(s, "p2", RED_ACCEL) === 5, `赤アクセル(コスト5-白軽減1)+1=5: ${accelCost(s, "p2", RED_ACCEL)}`)
    assert(accelCost(s, "p2", YELLOW_ACCEL) === 4, `黄アクセルは+0のまま(コスト4): ${accelCost(s, "p2", YELLOW_ACCEL)}`)

    // UI(handUsageOptions)・AI(enumerateLegalMoves)・サーバー(handleAction) が同じ数（5）を見る
    s.players.p2.reserve = 4 // 通常コスト4なら払えるが、余分+1で5要るので使用不可
    const p2RedAccelOpts = handUsageOptions(s, "p2", 2)
    const p2RedAccelOpt = p2RedAccelOpts.find((o) => o.kind === "handAbility")
    assert(p2RedAccelOpt !== undefined && p2RedAccelOpt.cost === 5 && !p2RedAccelOpt.usable, `UI: 赤アクセルコスト5・使用不可: ${JSON.stringify(p2RedAccelOpt)}`)
    const p2Moves = enumerateLegalMoves(s, "p2")
    assert(!p2Moves.some((m) => m.action.type === "useHandAbility" && m.action.handIndex === 2), "AI: コア4では赤アクセル(5)は合法手に出ない")
    const failAccel = handleAction(s, "p2", { type: "useHandAbility", handIndex: 2, effectId: "BS37-005-e1" })
    assert(failAccel !== null, "サーバー: コア4では赤アクセル(5)を拒否")

    // コア5にすれば赤アクセル使用でき、ちょうど5コア支払う
    s.players.p2.reserve = 5
    act(s, "p2", { type: "useHandAbility", handIndex: 2, effectId: "BS37-005-e1" }, "コア5で赤アクセル使用成功")
    assert(s.players.p2.reserve === 0, `5コア支払って残り0: ${s.players.p2.reserve}`)

    // 自分側（p1、黄シンボル1あり）にも「お互い」として掛かる（赤マジック4+1=5、赤アクセル5+1=6、黄アクセル4-1=3）
    assert(effectiveCost(s, "p1", getCard(RED_MAGIC), true) === 5, `自分側も赤マジック+1=5: ${effectiveCost(s, "p1", getCard(RED_MAGIC), true)}`)
    assert(accelCost(s, "p1", RED_ACCEL) === 6, `自分側も赤アクセル+1=6: ${accelCost(s, "p1", RED_ACCEL)}`)
    assert(accelCost(s, "p1", YELLOW_ACCEL) === 3, `自分側の黄アクセルは黄軽減1でコスト3(+0): ${accelCost(s, "p1", YELLOW_ACCEL)}`)
}
{
    // 5-B: 非楽族スピリットがアタック中は +1 されない
    const s = game("f48-14-non-rakuzoku")
    putFieldMagic(s, "p1", IRIS)
    const van = putSpirit(s, "p1", VANILLA, 1) // 非楽族
    startAttack(s, "p1", van.instanceId)
    assert(magicSurcharge(s, "p2", getCard(WHITE_MAGIC)) === 0, "非楽族アタック中は+0")
    assert(accelCost(s, "p2", RED_ACCEL) === 5, "非楽族アタック中は赤アクセル+0")
}
{
    // 5-C: BS48-094-e2 フラッシュ：BP5000以上の相手スピリット＆BP10000以上の相手アルティメットのアタックでライフ減らない（BP4000スピリットは減る）＋場置き
    const s = game("f48-14-e2")
    s.turnPlayer = "p2"
    s.players.p1.hand = [IRIS]
    const sp5k = putSpirit(s, "p2", MARI, 1) // BP5000
    const sp4k = putSpirit(s, "p2", VANILLA, 3) // BP4000
    const ult10k = putUltimate(s, "p2", ULT_10K, 3) // Lv4 BP10000

    // 1戦目: BP5000スピリットアタック → フラッシュでアイリスフィールド使用 → 場置き＋ライフ減らない
    const life0 = s.players.p1.life
    startAttack(s, "p2", sp5k.instanceId)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "アイリスフィールド使用")
    assert(s.players.p1.field.magics.some((m) => m.cardId === IRIS), "アイリスフィールドがフィールドに置かれた")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    assert(s.players.p1.life === life0, `BP5000スピリットのアタックではライフが減らない: ${s.players.p1.life}`)

    // 2戦目: BP10000アルティメットアタック → ライフ減らない
    startAttack(s, "p2", ult10k.instanceId)
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    assert(s.players.p1.life === life0, `BP10000アルティメットのアタックではライフが減らない: ${s.players.p1.life}`)

    // 3戦目: BP4000スピリットアタック → 対象外なのでライフが1減る
    startAttack(s, "p2", sp4k.instanceId)
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    assert(s.players.p1.life === life0 - 1, `BP4000スピリットのアタックではライフが減る: ${s.players.p1.life}`)
}

summary()
