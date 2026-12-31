// smoke パート2075（BS47 u14 の最後の7枚：X02 / X04 / X06 / X08 / X09 / XX02 / XX03）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { endTurn, toAttackPhase } from "../../server/src/logic/PhaseManager"
import { countSymbols, instanceSymbolMarks } from "../../shared/rules/symbols"
import { summonDenial } from "../../shared/rules/summonGate"
import { activatableAbilities } from "../../shared/rules/activation"

const CX02 = "BS47-X02" // 鬼刃皇デス・ザイア（紫・界渡/呪鬼・コスト9）
const CX04 = "BS47-X04" // 聖刻神機ジェフティック＝トト（白・アルティメット・化神/武装・コスト6）
const CX06 = "BS47-X06" // 神海獣皇グレートオーシャン（青・化神/異合・コスト7）
const CX08 = "BS47-X08" // 創界神トト（白・創界神/エジット・コスト2）
const CX09 = "BS47-X09" // 創界神ポセイドン（青・創界神/オリン・コスト2）
const CXX2 = "BS47-XX02" // 創界神マナカ（6色・創界神/ウル・コスト2）
const CXX3 = "BS47-XX03" // 創界神ケイ（6色・創界神/ウル・コスト3）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const JUKI = "BS47-019" // 剣帝ドール†アンシャンテ†（紫・呪鬼）
const GW_HERA = "BS46-X10" // 創界神ヘラ（【神技：4】手札破棄→召喚時効果発揮）
const BUSO_SP = "BS47-043" // 聖刻兵サージェント・メシュア（白・武装・スピリット）
const NO_MILL_NEXUS = "BS47-095" // トトの聖刻神殿（noDeckMill）
const BLUE_KYOKA = "BS19-057" // 青の【強化】（デッキ破棄+1）
const DAIFUNSAI_SP = "BS47-CP06" // 鉄の覇王サイゴード・ゴレム（青・化神・【大粉砕】）
const ACCEL_CARD = "BS47-050" // 鋼鉄機士フィロガトス（【アクセル：コスト4(2)】）
const KOURIN_SP = "BS40-008" // 《煌臨：コスト3以上》持ちスピリット
const SOKU_SP = "BS47-025" // ベリースズメ（【神速】）
const HAND_GUARD = "BS47-040" // 聖刻兵トルーパー・アージュ（手札破棄ライフガード）
const MAGIC_FLASH = "BS01-130" // フラッシュマジック
const BURST_MAGIC = "BS47-RV001" // 天翔龍神覇（バーストマジック）
const BURST_ULT = "BS47-083" // エジットの天使長マアトエル（バーストアルティメット）
const BURST_DESTROY = "BS47-XX01" // 六楯神龍ヒヨク（ライフ減少後バースト：BP10000以下2体破壊）
const COST3_SP = "BS47-040" // コスト3スピリット（武装）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (c.type === "nexus" && c.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passTo(s: GameState, pid: PlayerId): void {
    if (s.priorityPlayer !== pid) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `passTo(${pid}) 失敗: ${err}`)
    }
}

function answerYesNo(s: GameState, pid: PlayerId, yes: boolean): void {
    const pc = s.pendingChoice
    assert(pc !== null, "pendingChoice がある")
    if (!yes && (pc?.options?.length ?? 0) === 1 && pc?.optional) {
        const err = handleAction(s, pid, { type: "resolveChoice" })
        assert(err === null, `resolveChoice(skip) 失敗: ${err}`)
        return
    }
    const opt = pc?.options?.[yes ? 0 : 1]
    assert(opt !== undefined, `options[${yes ? 0 : 1}] がある`)
    const err = handleAction(s, pid, { type: "resolveChoice", option: opt! })
    assert(err === null, `resolveChoice(${yes}) 失敗: ${err}`)
}

console.log("=== 前提: BS47-u14 の7枚の機械確認 ===")
{
    assert(getCard(CX02).name === "鬼刃皇デス・ザイア" && getCard(CX02).cost === 9, "BS47-X02")
    assert(getCard(CX04).name === "聖刻神機ジェフティック＝トト" && getCard(CX04).type === "ultimate", "BS47-X04")
    assert(getCard(CX06).name === "神海獣皇グレートオーシャン" && getCard(CX06).cost === 7, "BS47-X06")
    assert(getCard(CX08).name === "創界神トト" && getCard(CX08).nexusKind === "grandwalker", "BS47-X08")
    assert(getCard(CX09).name === "創界神ポセイドン" && getCard(CX09).nexusKind === "grandwalker", "BS47-X09")
    assert(getCard(CXX2).name === "創界神マナカ" && getCard(CXX2).colors.length === 6, "BS47-XX02 6色")
    assert(getCard(CXX3).name === "創界神ケイ" && getCard(CXX3).colors.length === 6, "BS47-XX03 6色")
}

console.log("=== 1. BS47-X02 鬼刃皇デス・ザイア ===")
{
    // (a) 通常召喚時は自ライフ3以下でも相手トラッシュ送り（ボイドには行かない）
    const s = game("x02-normal")
    s.players.p1.life = 3
    s.players.p2.reserve = 0
    const oppSp = put(s, "p2", VANILLA, 4)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    s.players.p1.hand = [CX02]
    s.players.p1.reserve = 12
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `X02 通常召喚失敗: ${err}`)
    assert(oppSp.cores === 1, `通常召喚で3コア除去: ${oppSp.cores}`)
    assert(s.players.p2.trashCores === 3, `通常召喚時は3個すべてトラッシュ: ${s.players.p2.trashCores}`)
}
{
    // (b) 創界神ヘラの【神技：4】経由＋自ライフ3以下なら、ソウルコア以外がボイドへ
    const s = game("x02-hera-life3")
    s.players.p1.life = 3
    s.players.p2.reserve = 0
    const hera = put(s, "p1", GW_HERA, 5)
    const oppSp = put(s, "p2", VANILLA, 3)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    s.players.p1.hand = [CX02]
    const attacker = put(s, "p1", VANILLA, 1)
    toAttackPhase(s)
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(atkErr === null, `attack 失敗: ${atkErr}`)
    passTo(s, "p1")
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" })
    assert(actErr === null, `ヘラ神技失敗: ${actErr}`)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットが消滅している")
    // ソウルコア1個はトラッシュ、通常コア2個はボイドへ
    assert(s.players.p2.trashCores === 1 && (s.players.p2.soulCore?.zone as string) === "trash", `ソウルコアのみトラッシュ（実=${s.players.p2.trashCores}）`)
}
{
    // (c) 創界神ヘラの【神技：4】経由でも、自ライフ4以上ならトラッシュへ
    const s = game("x02-hera-life4")
    s.players.p1.life = 4
    s.players.p2.reserve = 0
    const hera = put(s, "p1", GW_HERA, 5)
    const oppSp = put(s, "p2", VANILLA, 3)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    s.players.p1.hand = [CX02]
    const attacker = put(s, "p1", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "attack")
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "ヘラ神技")
    assert(s.players.p2.trashCores === 3, `自ライフ4以上は3個すべてトラッシュ: ${s.players.p2.trashCores}`)
}
{
    // (d) e2 Lv2-3フラッシュ：手札の呪鬼1枚除外で自身回復（Lv1・呪鬼なしは不可）
    const s = game("x02-e2")
    const x02 = put(s, "p1", CX02, 3) // Lv2
    x02.isRested = true
    s.players.p1.hand = [JUKI]
    const attacker = put(s, "p1", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "attack")
    passTo(s, "p1")
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: x02.instanceId, effectId: "BS47-X02-e2" })
    assert(actErr === null, `X02-e2 失敗: ${actErr}`)
    assert(!x02.isRested, "X02 が回復している")
    assert(s.players.p1.excludedCards.includes(JUKI), "呪鬼カードが除外されている")
    // 呪鬼なしでは起動不可
    x02.isRested = true
    assert(activatableAbilities(s, "p1", x02).every((a) => a.effectId !== "BS47-X02-e2"), "手札に呪鬼なしでは起動不可")
}

console.log("=== 2. BS47-X04 聖刻神機ジェフティック＝トト（G47-22・Q19553/Q19554） ===")
{
    // (a) 召喚条件：武装0体では不可、1体以上で可
    const s = game("x04-cond")
    s.players.p1.hand = [CX04]
    assert(summonDenial(s, { pid: "p1", cardId: CX04, from: "hand", cause: "normal" }) !== null, "武装0体では召喚不可")
    put(s, "p1", BUSO_SP, 1)
    assert(summonDenial(s, { pid: "p1", cardId: CX04, from: "hand", cause: "normal" }) === null, "武装1体以上で召喚可")
}
{
    // (b) e1 【界放：2】で次の相手のコア・ドロー・リフレッシュに便乗（Q19553：nextRefresh期限切れなし・Q19554：1回のみ）
    const s = game("x04-mirror")
    const x04 = put(s, "p1", CX04, 1) // Lv3
    const thoth = put(s, "p1", CX08, 4) // 白の創界神
    const p1Sp = put(s, "p1", BUSO_SP, 1)
    p1Sp.isRested = true
    s.players.p1.trashCores = 2
    s.players.p1.reserve = 3
    // p1 の nextRefresh 耐性記録を置いておく（相手の便乗リフレッシュで消えないこと：Q19553）
    s.timedEffects.push({
        content: [{ type: "immune" }],
        target: { kind: "instance", instanceId: p1Sp.instanceId },
        until: "nextRefresh",
        ownerPid: "p1",
    })
    toAttackPhase(s)
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: x04.instanceId })
    assert(atkErr === null, `attack 失敗: ${atkErr}`)
    passTo(s, "p1")
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: x04.instanceId, effectId: "BS47-X04-e1" })
    assert(actErr === null, `X04-e1 失敗: ${actErr}`)
    assert(thoth.cores === 2 && x04.cores === 3, `界放でコア2移動: thoth=${thoth.cores}, x04=${x04.cores}`)
    // 同ターン2回目は不可
    assert(activatableAbilities(s, "p1", x04).every((a) => a.effectId !== "BS47-X04-e1"), "X04-e1 ターンに1回")
    // 相手ターンへ進める（endTurn → start → core → draw → refresh → main）
    const p1ReserveBefore = s.players.p1.reserve
    const p1HandBefore = s.players.p1.hand.length
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "main", `p2メインへ到達: ${s.turnPlayer}/${s.phase}`)
    // p1 もコア+1、ドロー+1、トラッシュコア2個回収＆回復が起きている
    assert(s.players.p1.reserve === p1ReserveBefore + 1 + 2, `便乗コア+1＆トラッシュ2回収: ${s.players.p1.reserve} (元${p1ReserveBefore})`)
    assert(s.players.p1.trashCores === 0, `便乗リフレッシュでトラッシュ空: ${s.players.p1.trashCores}`)
    assert(s.players.p1.hand.length === p1HandBefore + 1, `便乗ドロー+1: ${s.players.p1.hand.length}`)
    assert(!p1Sp.isRested, "便乗リフレッシュで回復")
    // Q19553：p1 の nextRefresh 記録は相手リフレッシュで消費されていない！
    assert(s.timedEffects.some((r) => r.until === "nextRefresh" && r.target.kind === "instance" && r.target.instanceId === p1Sp.instanceId), "Q19553: nextRefresh 記録が維持されている")
    // さらにターンを一巡させた次の相手ターンでは便乗しない（1回消費済み）
    endTurn(s) // p1 のターンへ（ここで p1 の nextRefresh は消費される）
    assert(!s.timedEffects.some((r) => r.until === "nextRefresh" && r.target.kind === "instance" && r.target.instanceId === p1Sp.instanceId), "p1自身の通常リフレッシュで nextRefresh 消費")
    const p1HandAfterOwn = s.players.p1.hand.length
    endTurn(s) // 再び p2 のターンへ
    assert(s.players.p1.hand.length === p1HandAfterOwn, "予約消費済みなので次の相手ターンは便乗しない")
}
{
    // (c) e2 Lv4-5アタック時：コア3個以下の相手スピリットをデッキ下へ戻して自身回復（4個以上は不可）
    const s = game("x04-e2")
    const x04 = put(s, "p1", CX04, 3) // Lv4
    put(s, "p2", VANILLA, 3)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x04.instanceId }) === null, "attack")
    assert(s.players.p2.field.spirits.length === 0, "コア3個の相手スピリットがデッキ下へ")
    assert(!x04.isRested, "戻したので X04 が回復")

    const s2 = game("x04-e2-4cores")
    const x04b = put(s2, "p1", CX04, 3) // Lv4
    put(s2, "p2", VANILLA, 4)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: x04b.instanceId }) === null, "attack")
    assert(s2.players.p2.field.spirits.length === 1, "コア4個は戻らない")
    assert(x04b.isRested, "戻らなかったので回復しない")
}

console.log("=== 3. BS47-X06 神海獣皇グレートオーシャン（G47-23・Q7651〜Q7656） ===")
{
    // (a) Lv3アタック時：相手トラッシュ全除外＋界放3で破棄→除外変換＋10枚除外＋シンボル0
    // Q7651: noDeckMill 貫通、Q7652: 青【強化】加算なし、G47-27: ポセイドンLv2(+3)は加算される！
    const s = game("x06-main")
    const x06 = put(s, "p1", CX06, 5) // Lv3
    const pos = put(s, "p1", CX09, 8) // 創界神ポセイドン（界放3後も5コア＝Lv2維持）
    put(s, "p1", BLUE_KYOKA, 1) // 青【強化】（Q7652：除外には乗らない）
    put(s, "p2", NO_MILL_NEXUS, 1) // Q7651：デッキ破棄耐性
    s.players.p2.trashCards = [VANILLA, VANILLA]
    const deckBefore = s.players.p2.deck.length
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x06.instanceId }) === null, "X06 attack")
    assert(s.players.p2.trashCards.length === 0, "相手トラッシュ全除外")
    assert(pos.cores === 5 && x06.cores === 8, `界放3成功: pos=${pos.cores}, x06=${x06.cores}`)
    // 10枚 + ポセイドンLv2(+3) = 13枚除外（青【強化】+1は乗らない！）、元トラッシュ2枚と合わせて15枚除外
    assert(s.players.p2.deck.length === deckBefore - 13, `13枚除外(10+ポセイドン3、青強化なし): 残${s.players.p2.deck.length} (元${deckBefore})`)
    assert(s.players.p2.excludedCards.length === 15, `除外15枚(トラッシュ2+デッキ13): ${s.players.p2.excludedCards.length}`)
    // シンボル0になっている
    assert(instanceSymbolMarks(x06).length === 0, "バトル中シンボル0")
}
{
    // (b) Q7656：【大粉砕】も除外に変換され、バーストカードが除外されても相手スピリットは破壊されない
    const s = game("x06-q7656")
    const x06 = put(s, "p1", CX06, 1) // Lv1（e2 は不発、e1 の界放のみ）
    put(s, "p1", CX09, 3) // 創界神ポセイドン Lv1（+3なし）
    const saigord = put(s, "p1", DAIFUNSAI_SP, 1) // Lv1（化神・【大粉砕】→5枚）
    const oppSp = put(s, "p2", VANILLA, 1)
    // 相手デッキ上にバーストカードを5枚積む
    s.players.p2.deck = [...Array.from({ length: 20 }, () => VANILLA), BURST_MAGIC, BURST_MAGIC, BURST_MAGIC, BURST_MAGIC, BURST_MAGIC]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x06.instanceId }) === null, "X06 attack")
    // バトル終了まで流す
    while (s.isFlashTiming && s.battle) handleAction(s, s.priorityPlayer, { type: "pass" })
    if (s.battle) handleAction(s, "p2", { type: "takeLife" })
    while (s.isFlashTiming && s.battle) handleAction(s, s.priorityPlayer, { type: "pass" })
    const excludedBefore = s.players.p2.excludedCards.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: saigord.instanceId }) === null, "サイゴード attack")
    assert(s.players.p2.excludedCards.length === excludedBefore + 5, `大粉砕が5枚除外に変換: ${s.players.p2.excludedCards.length - excludedBefore}`)
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "Q7656: 除外なのでバースト破棄による相手スピリット破壊は起きない")
}

console.log("=== 4. BS47-X08 創界神トト（G47-25・F47-9・Q22947/Q22948） ===")
{
    // (a) e1 白/究極シンボル扱い、e2 武装アルティメット召喚でコア2ボイド送り→nextRefresh まで相手効果耐性
    const s = game("x08-e1-e2")
    const thoth = put(s, "p1", CX08, 3)
    assert(countSymbols(s.players.p1, ["white"]) >= 1 && countSymbols(s.players.p1, ["ultimate"]) >= 1 && countSymbols(s.players.p1, ["god"]) >= 1, "トト白/究極/神シンボル")
    put(s, "p1", BUSO_SP, 1) // 召喚条件用
    s.players.p1.hand = [CX04]
    s.players.p1.reserve = 10
    const sumErr = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(sumErr === null, `武装アルティメット召喚失敗: ${sumErr}`)
    // 《神託》で+1コア(3→4)、e2 で2コアボイド送り(4→2)
    const u = s.players.p1.field.ultimates[0]!
    assert(thoth.cores === 2, `神託+1→神域-2で残り2コア: ${thoth.cores}`)
    // 相手の破壊効果を受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } }, undefined, ["red"], "magic")
    assert(s.players.p1.field.ultimates.some((x) => x.instanceId === u.instanceId), `相手の効果を受けない (immune=${u.immuneToOpponentThisTurn}, timed=${JSON.stringify(s.timedEffects)})`)
}
{
    // (b) e3 スタートステップ終了後・コアステップ前の追加アタックステップ（Q22947 3枚でも1回・Q22948 ターン中効果持続・attackStepSeq 増加）
    const s = game("x08-e3")
    // 創界神トト Lv2 を3枚配置（Q22947）
    put(s, "p1", CX08, 3)
    put(s, "p1", CX08, 3)
    put(s, "p1", CX08, 3)
    const buso = put(s, "p1", BUSO_SP, 1)
    s.turnPlayer = "p2"
    endTurn(s) // p1 のターンへ：スタートステップ終了後、コアステップ前に追加アタックステップで止まる！
    assert((s.turnPlayer as PlayerId) === "p1" && s.phase === "attack", `スタートステップ後に追加アタックステップ突入: ${s.turnPlayer}/${s.phase}`)
    const extraSeq = s.attackStepSeq ?? 0
    assert(extraSeq >= 1, `追加アタックステップの attackStepSeq: ${extraSeq}`)
    // Q22948：「このターンの間」の効果を追加アタックステップで付与し、メイン後のアタックステップでも持続することを確認
    s.timedEffects.push({
        content: [{ type: "bp", amount: 5000 }],
        target: { kind: "instance", instanceId: buso.instanceId },
        until: "turn",
        ownerPid: "p1",
    })
    const p1HandBeforeCore = s.players.p1.hand.length
    // 追加アタックステップを終了 → コア・ドロー・リフレッシュを通ってメインステップへ（2回目の追加アタックステップは起きない：Q22947）
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "追加アタックステップ終了")
    assert((s.turnPlayer as PlayerId) === "p1" && s.phase === "main", `追加アタック後に通常コア/ドロー/リフレッシュ→メインへ: ${s.phase}`)
    assert(s.players.p1.hand.length === p1HandBeforeCore + 1, "追加アタック後にドローステップが行われた")
    // メイン後の通常アタックステップへ
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "通常アタックステップへ")
    assert(s.phase === "attack" && (s.attackStepSeq ?? 0) > extraSeq, `メイン後アタックステップで attackStepSeq 増加: ${extraSeq} -> ${s.attackStepSeq}`)
    assert(s.timedEffects.some((r) => r.until === "turn" && r.target.kind === "instance" && r.target.instanceId === buso.instanceId), "Q22948: ターン中効果がメイン後アタックステップでも持続")
}
{
    // (c) e3 負例：非武装スピリットがいれば追加アタックステップは起きない
    const s = game("x08-e3-neg")
    put(s, "p1", CX08, 3)
    put(s, "p1", BUSO_SP, 1)
    put(s, "p1", VANILLA, 1) // 非武装
    s.turnPlayer = "p2"
    endTurn(s)
    assert((s.turnPlayer as PlayerId) === "p1" && s.phase === "main", `非武装ありなら追加アタックなしでメインへ: ${s.phase}`)
}

console.log("=== 5. BS47-X09 創界神ポセイドン（G47-26・G47-27・Q22949〜Q22958） ===")
{
    // (a) 対話モード：手札マジック使用に対する「無効にしない」→通常解決＆ターン1回未消費、「無効にする」→コア4ボイド送り＆無効＆2回目不可
    const s = game("x09-magic-interactive", true)
    const pos = put(s, "p1", CX09, 8)
    const atk = put(s, "p1", VANILLA, 2)
    s.players.p2.hand = [MAGIC_FLASH, MAGIC_FLASH]
    s.players.p2.reserve = 20
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    // 防御側 p2 がそのまま優先権を持つ
    passTo(s, "p2")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic 1")
    assert(s.pendingChoice?.kind === "option", `ポセイドン無効化確認が出る: ${s.pendingChoice?.kind}`)
    // 1回目は「無効にしない」
    answerYesNo(s, "p1", false)
    assert(pos.cores === 8, "無効にしなければコア減らない")
    assert(s.pendingChoice === null, "1枚目マジック解決完了")
    // p1 パス→p2 2枚目マジック使用→今度は「無効にする」
    passTo(s, "p2")
    const m2Err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(m2Err === null, `p2 magic 2: ${m2Err} (phase=${s.phase}, flash=${s.isFlashTiming}, prio=${s.priorityPlayer}, res=${s.players.p2.reserve})`)
    assert(s.pendingChoice?.kind === "option", "未消費なので2枚目で再び無効化確認が出る")
    answerYesNo(s, "p1", true)
    assert(pos.cores === 4, `無効化で4コアボイド送り: ${pos.cores}`)
    assert(s.players.p2.trashCards.includes(MAGIC_FLASH), "無効化されたマジックはトラッシュへ")
    // ターンに1回消費済み：3枚目は確認が出ない
    s.players.p2.hand.push(MAGIC_FLASH)
    passTo(s, "p2")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic 3")
    assert(s.pendingChoice === null, "ターン2回目は無効化確認が出ない")
}
{
    // (b) 【アクセル】無効化：手元に行かずトラッシュへ
    const s = game("x09-accel")
    const pos = put(s, "p1", CX09, 4)
    const atk = put(s, "p1", VANILLA, 2)
    s.players.p2.hand = [ACCEL_CARD]
    s.players.p2.reserve = 10
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    passTo(s, "p2")
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS47-050-e2" }) === null, "p2 accel")
    assert(pos.cores === 0, "アクセル無効化で4コア消費")
    assert(s.players.p2.tegamoto.length === 0 && s.players.p2.trashCards.includes(ACCEL_CARD), "無効化されたアクセルは手元でなくトラッシュへ")
    assert(s.players.p1.field.spirits.length === 1, "バウンス効果は発揮していない")
}
{
    // (c) Q22956：《煌臨》無効化→ソウルコアはトラッシュへ置かれず、煌臨カードは破棄される
    const s = game("x09-kourin")
    const pos = put(s, "p1", CX09, 4)
    const atk = put(s, "p1", VANILLA, 2)
    const base = put(s, "p2", COST3_SP, 1) // コスト3以上
    s.players.p2.hand = [KOURIN_SP]
    s.players.p2.soulCore = { zone: "reserve" }
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    passTo(s, "p2")
    assert(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "p2 kourin")
    assert(pos.cores === 0, "煌臨無効化で4コア消費")
    assert(s.players.p2.soulCore?.zone === "reserve", `Q22956: ソウルコアはトラッシュに置かれない (${s.players.p2.soulCore?.zone})`)
    assert(s.players.p2.trashCards.includes(KOURIN_SP), "Q22956: 煌臨カードはトラッシュへ")
    assert(base.cardId === COST3_SP, "重ねられていない")
}
{
    // (d) Q22954：【神速】無効化→召喚コストを支払わずにトラッシュへ
    const s = game("x09-soku")
    const pos = put(s, "p1", CX09, 4)
    const atk = put(s, "p1", VANILLA, 2)
    s.players.p2.hand = [SOKU_SP]
    s.players.p2.reserve = 10
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    passTo(s, "p2")
    const resBefore = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "p2 soku")
    assert(pos.cores === 0, "神速無効化で4コア消費")
    assert(s.players.p2.reserve === resBefore, `Q22954: 召喚コスト未払い (${s.players.p2.reserve} === ${resBefore})`)
    assert(s.players.p2.trashCards.includes(SOKU_SP) && s.players.p2.field.spirits.length === 0, "Q22954: 神速カードはトラッシュへ")
}
{
    // (e) Q22957：手札破棄ライフガード（BS47-040）も無効化できる→ライフは減る
    const s = game("x09-hand-guard")
    const pos = put(s, "p1", CX09, 4)
    s.players.p2.hand = [HAND_GUARD]
    s.players.p2.life = 5
    toAttackPhase(s)
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["blue"], "spirit")
    assert(pos.cores === 0, "手札ガード無効化で4コア消費")
    assert(s.players.p2.trashCards.includes(HAND_GUARD), "無効化された手札ガードはトラッシュへ")
    assert(s.players.p2.life === 4, `Q22957: ライフガードが無効になったのでライフ減少 (${s.players.p2.life})`)
}
{
    // (f) Q22955：相手の創界神ヘラ【神技：4】による手札破棄は手札の使用ではないので無効不可
    const s = game("x09-q22955")
    const pos = put(s, "p1", CX09, 4)
    const hera = put(s, "p2", GW_HERA, 5)
    s.players.p2.hand = [CX02]
    const atk = put(s, "p1", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    passTo(s, "p2")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: hera.instanceId, effectId: "BS46-X10-e2" }) === null, "p2 hera")
    assert(pos.cores === 4, "Q22955: ヘラ神技破棄にはポセイドン無効化が反応しない")
}
{
    // (g) e3 重複しない（2枚あっても+3のみ）
    const s = game("x09-e3-unique")
    const x06 = put(s, "p1", CX06, 5) // Lv3（10枚破棄）
    put(s, "p1", CX09, 8) // 1枚目 Lv2（界放後5コア）
    put(s, "p1", CX09, 5) // 2枚目 Lv2
    const deckBefore = s.players.p2.deck.length
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x06.instanceId }) === null, "attack")
    assert(s.players.p2.deck.length === deckBefore - 13, `重複しないので10+3=13枚: ${deckBefore - s.players.p2.deck.length}`)
}

console.log("=== 6. BS47-XX02 創界神マナカ（G47-28・Q22959〜Q22961） ===")
{
    // (a) 《神託》：コスト3以上スピリットでコア+1（ターン1回）、バースト持ちアルティメット・マジックは不可（Q22961）
    const s = game("xx02-oracle")
    const manaka = put(s, "p1", CXX2, 0)
    // バーストセットで e1 が+1コア
    s.players.p1.hand = [BURST_MAGIC]
    assert(handleAction(s, "p1", { type: "setBurst", handIndex: 0 }) === null, "setBurst")
    assert(manaka.cores === 1, `XX02-e1 バーストセットで+1コア: ${manaka.cores}`)
    // コスト3スピリット召喚で神託+1（1→2）
    s.players.p1.hand = [COST3_SP, COST3_SP]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "cost3 summon 1")
    assert(manaka.cores === 2, `神託1回目+1: ${manaka.cores}`)
    // 同ターン2回目の召喚では神託不可（ターンに1回）
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "cost3 summon 2")
    assert(manaka.cores === 2, `神託はターン1回制限: ${manaka.cores}`)
    // Q22961: 配置時3枚トラッシュ神託では、バースト持ちアルティメット・マジックは対象外
    const s2 = game("xx02-q22961")
    s2.players.p1.hand = [CXX2]
    s2.players.p1.deck = [COST3_SP, BURST_MAGIC, BURST_ULT, VANILLA] // 上3枚は COST3_SP, BURST_MAGIC, BURST_ULT
    assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "place manaka")
    const placed = s2.players.p1.field.grandwalkers[0]!
    assert(placed.cores === 1, `Q22961: スピリットのCOST3_SPのみ対象で1コア: ${placed.cores}`)
}
{
    // (b) e2 【神技：2】：バースト持ち相手スピリット／《煌臨》持ち相手スピリット破壊
    const s = game("xx02-e2", true)
    const manaka = put(s, "p1", CXX2, 4)
    const atk = put(s, "p1", VANILLA, 1)
    const oppBurstSp = put(s, "p2", BURST_DESTROY, 1)
    const oppKourinSp = put(s, "p2", KOURIN_SP, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    passTo(s, "p1")
    // モード0：バースト持ち破壊
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: manaka.instanceId, effectId: "BS47-XX02-e2" }) === null, "e2 mode 0")
    assert(s.pendingChoice?.kind === "option", "chooseActionMode が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "mode 0 選択")
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppBurstSp.instanceId }) === null, "target 0")
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBurstSp.instanceId), "バースト持ちスピリット破壊")
    assert(manaka.cores === 2, "コア2消費")
    // モード1：《煌臨》持ち破壊
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: manaka.instanceId, effectId: "BS47-XX02-e2" }) === null, "e2 mode 1")
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppKourinSp.instanceId }) === null, "target 1")
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppKourinSp.instanceId), "煌臨持ちスピリット破壊")
    assert(manaka.cores === 0, "コア2消費")
}
{
    // (c) e3 【神域】Lv2：自分のバースト効果で相手のスピリットが場を離れたとき相手ライフ-1（ターン1回）
    const s = game("xx02-e3")
    put(s, "p1", CXX2, 6) // Lv2
    placeBurst(s, "p1", BURST_DESTROY) // ライフ減少後バースト：BP10000以下2体破壊
    put(s, "p2", VANILLA, 1)
    s.players.p2.life = 5
    toAttackPhase(s)
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s.players.p2.field.spirits.length === 0, "バースト効果で相手スピリット破壊")
    assert(s.players.p2.life === 4, `G47-28: バースト離場で相手ライフ-1 (${s.players.p2.life})`)
    // バースト効果で破壊しても、フィールドに残ったら発揮しない（Q23045 と同じ規則）
    const s3 = game("xx02-e3-remain")
    put(s3, "p1", CXX2, 6)
    placeBurst(s3, "p1", BURST_DESTROY)
    const remain = put(s3, "p2", "BS40-RV009", 5)
    s3.players.p2.life = 5
    toAttackPhase(s3)
    resolveAction(s3, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s3.players.p1.burst === null, "前提：バーストを発動した")
    assert(s3.players.p2.field.spirits.includes(remain) && s3.players.p2.life === 5, `残ったら不発（ライフ${s3.players.p2.life}）`)
    // 非バースト効果による破壊では発火しない（Lv2別ゲームで確認）
    const s2 = game("xx02-e3-nonburst")
    put(s2, "p1", CXX2, 6) // Lv2
    put(s2, "p2", VANILLA, 1)
    s2.players.p2.life = 5
    toAttackPhase(s2)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.life === 5, "非バースト効果の離場では不発")
}

console.log("=== 7. BS47-XX03 創界神ケイ（Q22962〜Q22964） ===")
{
    // (a) e1 【神技：3】：セット中バースト即時発動→発動後に手札からバースト1枚セット可（対話でセット＆スキップ両確認）
    const s = game("xx03-e1", true)
    const kei = put(s, "p1", CXX3, 6)
    const atk = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p1", BURST_DESTROY)
    s.players.p1.hand = [BURST_MAGIC]
    put(s, "p2", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: kei.instanceId, effectId: "BS47-XX03-e1" }) === null, "XX03-e1")
    // 破棄後の手札バーストセット確認を承諾
    let guard = 0
    while (s.pendingChoice !== null && guard < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "option") assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "option 0")
        else if (pc.kind === "card") assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "card 0")
        else if (pc.kind === "target") assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "target 0")
        else break
        guard++
    }
    // 6コア - 神技3コア + バースト召喚されたヒヨク(コスト6)への神託+1コア = 4コア
    assert(kei.cores === 4, `コア3消費+神託1: ${kei.cores}`)
    assert(s.players.p1.burst === BURST_MAGIC, `発動後に手札からバーストセット済み: ${s.players.p1.burst}`)
}
{
    // (b) e2 【神域】Lv2『自分のメインステップ』：6色シンボル扱い（アタックステップやLv1では神シンボルのみ）
    const s = game("xx03-e2")
    const kei = put(s, "p1", CXX3, 3) // Lv2・メインステップ
    for (const c of ["red", "purple", "green", "white", "yellow", "blue"] as const) {
        assert(countSymbols(s.players.p1, [c]) >= 1, `メインステップLv2で${c}シンボル扱い`)
    }
    toAttackPhase(s)
    assert(countSymbols(s.players.p1, ["red"]) === 0 && countSymbols(s.players.p1, ["blue"]) === 0 && countSymbols(s.players.p1, ["god"]) >= 1, "アタックステップでは神シンボルのみ")
    kei.cores = 2 // Lv1
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"]) === 0 && countSymbols(s.players.p1, ["god"]) >= 1, "Lv1では神シンボルのみ")
}

console.log("✅ part2075 全ケース通過")
