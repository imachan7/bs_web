// smoke パート1721（BS38 u03：N4 combineLimit imajinLeftAndRight・F5 EffectCounter ownDistinctNameSpirits・全9枚の効果発火）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { attachBrave, detachBravesOnLeave } from "../../server/src/logic/brave"
import { braveCombineCandidates, canCombineBraveCount } from "../../shared/summon"
import { IMAJIN_SLOT_LEFT, imajinSwapTargetSlot, instanceSymbolCount } from "../../shared/rules"
import { validateSummon } from "../../server/src/logic/RuleValidator"
import { validateCombineBrave } from "../../server/src/logic/validateBrave"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PURPLE_SPIRIT = "BS38-013" // 獄土騎士団（紫・コスト4）
const NORMAL_BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・通常ブレイヴ・合体条件コスト3以上）
const IMAJIN_1 = "BS35-067" // 武龍魔神（赤・異魔神・左右コスト4以上・BP+4000・赤シンボル）
const IMAJIN_2 = "BS35-068" // 式鬼魔神（紫・異魔神・左右コスト4以上・BP+6000・紫シンボル）
const IMAJIN_3 = "BS35-069" // 忍魔神（緑・異魔神・左右コスト4以上・BP+3000・緑シンボル）
const SHIKIRYU_1 = "BS38-012" // 戊の四騎龍ブルーライダー
const SHIKIRYU_2 = "BS37-017" // 戊の四騎龍ブラックライダー
const SHIKIRYU_3 = "TEST-SHIKIRYU-1721-3"
const SHIKIRYU_4 = "TEST-SHIKIRYU-1721-4"
const PURPLE_BURST = "BS14-020" // 紫・ライフ減少後バースト（トラッシュ紫4枚以上で召喚）
const WHITE_BURST = "BS14-105" // 白・ライフ減少後バースト（相手スピリット1体をデッキ上）

const C066 = "BS38-066" // リボルドロー
const RVX01 = "BS38-RVX01" // 光龍騎神サジット・アポロドラゴン
const C012 = "BS38-012" // 戊の四騎龍ブルーライダー
const C013 = "BS38-013" // 獄土騎士団
const C014 = "BS38-014" // 式鬼神ウラ
const C050 = "BS38-050" // 暗極天スピネルドラゴン
const C051 = "BS38-051" // 獄土の魔導師ディナイアル
const C061 = "BS38-061" // No.45 パレスケープ
const C068 = "BS38-068" // インフェクションシュート

function registerTestShikiryu(): void {
    const base = getCard(SHIKIRYU_1)
    CARD_DB.set(SHIKIRYU_3, { ...base, cardId: SHIKIRYU_3, name: "戊の四騎龍レッドライダー（テスト）", effects: [] })
    CARD_DB.set(SHIKIRYU_4, { ...base, cardId: SHIKIRYU_4, name: "戊の四騎龍ホワイトライダー（テスト）", effects: [] })
}
registerTestShikiryu()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C066).name === "リボルドロー" && getCard(C066).type === "magic", "C066はリボルドロー")
    assert(getCard(RVX01).name === "光龍騎神サジット・アポロドラゴン" && getCard(RVX01).type === "spirit", "RVX01は光龍騎神サジット・アポロドラゴン")
    assert(getCard(C012).name === "戊の四騎龍ブルーライダー" && getCard(C012).type === "spirit", "C012は戊の四騎龍ブルーライダー")
    assert(getCard(C013).name === "獄土騎士団" && getCard(C013).type === "spirit", "C013は獄土騎士団")
    assert(getCard(C014).name === "式鬼神ウラ" && getCard(C014).type === "spirit", "C014は式鬼神ウラ")
    assert(getCard(C050).name === "暗極天スピネルドラゴン" && getCard(C050).type === "ultimate", "C050は暗極天スピネルドラゴン")
    assert(getCard(C051).name === "獄土の魔導師ディナイアル" && getCard(C051).type === "ultimate", "C051は獄土の魔導師ディナイアル")
    assert(getCard(C061).name === "No.45 パレスケープ" && getCard(C061).type === "nexus", "C061はNo.45 パレスケープ")
    assert(getCard(C068).name === "インフェクションシュート" && getCard(C068).type === "magic", "C068はインフェクションシュート")
    assert(getCard(IMAJIN_1).name === "武龍魔神" && getCard(IMAJIN_2).name === "式鬼魔神" && getCard(IMAJIN_3).name === "忍魔神", "異魔神3種が揃う")
    assert(getCard(SHIKIRYU_2).name === "戊の四騎龍ブラックライダー", "SHIKIRYU_2はブラックライダー")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

console.log("=== 1. N4: BS38-RVX01-e1 異魔神ブレイヴ左右2つ合体（成立・不成立・別スピリット合体・離脱） ===")
{
    const s = game("n4-ok", true)
    const rvx = putSpirit(s, "p1", RVX01, 1) // Lv1 BP12000 コスト8
    const b1 = putSpirit(s, "p1", IMAJIN_1, 1) // 武龍魔神 BP+4000 赤
    const b2 = putSpirit(s, "p1", IMAJIN_2, 1) // 式鬼魔神 BP+6000 紫
    const b3 = putSpirit(s, "p1", IMAJIN_3, 1) // 忍魔神
    const ally1 = putSpirit(s, "p1", PURPLE_SPIRIT, 1) // コスト4
    const ally2 = putSpirit(s, "p1", C014, 1) // コスト5

    // 1つ目の異魔神を左枠へ合体（対話で左を選択）
    assert(canCombineBraveCount(s, "p1", rvx, IMAJIN_1), "1つ目の異魔神は合体可")
    const e1 = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: b1.instanceId, hostInstanceId: rvx.instanceId })
    assert(e1 === null && s.pendingChoice !== null, "1つ目は左右選択の待ちが立つ")
    const e1b = handleAction(s, "p1", { type: "resolveChoice", option: IMAJIN_SLOT_LEFT })
    assert(e1b === null && s.pendingChoice === null, "左を選択して合体完了")
    assert(rvx.braveRefs?.length === 1 && rvx.braveRefs[0]!.slot === "left", "1つ目は left 枠に入る")

    // 2つ目の異魔神は right 枠のみ空きのため、対話でも自動合体する
    assert(canCombineBraveCount(s, "p1", rvx, IMAJIN_2), "異魔神1つ合体中の RVX01 に2つ目の異魔神は合体可")
    assert(braveCombineCandidates(s, "p1", IMAJIN_2, { braveInstanceId: b2.instanceId }).includes(rvx.instanceId), "候補にも入る")
    const e2 = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: b2.instanceId, hostInstanceId: rvx.instanceId })
    assert(e2 === null && s.pendingChoice === null, "2つ目は空いた right 枠へ自動合体する")
    assert(
        rvx.braveRefs?.length === 2 &&
        rvx.braveRefs.some((r) => r.instanceId === b1.instanceId && r.slot === "left") &&
        rvx.braveRefs.some((r) => r.instanceId === b2.instanceId && r.slot === "right"),
        "左右に1つずつ計2つの異魔神が合体している",
    )
    assert(effectiveBp(s, "p1", rvx) === 20000 + 4000 + 6000, "2つの異魔神の合体時BP+が両方乗る（コア引き継ぎでLv2=20000）")
    assert(instanceSymbolCount(rvx) === 3, "自身の赤＋武龍魔神の赤＋式鬼魔神の紫でシンボル3")
    assert(imajinSwapTargetSlot(s, "p1", b1.instanceId) === null, "左右両方埋まっているため入れ替え不可")

    // 3つ目の異魔神・通常ブレイヴは合体不可
    assert(!canCombineBraveCount(s, "p1", rvx, IMAJIN_3), "3つ目の異魔神は合体不可")
    assert(!canCombineBraveCount(s, "p1", rvx, NORMAL_BRAVE), "通常ブレイヴは合体不可")
    assert(validateCombineBrave(s, "p1", b3.instanceId, rvx.instanceId) !== null, "3つ目の異魔神はサーバー検証も拒否")

    // それぞれの異魔神のもう片側（b1 の right、b2 の left）に別の自分のスピリットを合体できる
    const e3 = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: b1.instanceId, hostInstanceId: ally1.instanceId })
    assert(e3 === null && ally1.braveRefs?.[0]?.slot === "right", "b1 の右枠に別のスピリットを合体できる")
    // b2 のもう片側には合体させず、RVX01 離脱時の挙動を確認（b1 は ally1 と継続、b2 は離脱処理へ）
    s.interactiveTargets = false
    const idx = s.players.p1.field.spirits.findIndex((x) => x.instanceId === rvx.instanceId)
    s.players.p1.field.spirits.splice(idx, 1)
    detachBravesOnLeave(s, "p1", rvx)
    assert(ally1.braveRefs?.some((r) => r.instanceId === b1.instanceId) === true, "もう片方にホストがいる異魔神は合体を継続する")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === b2.instanceId), "もう片方にホストがいない異魔神は通常どおりスピリット状態で残る")
    void ally2
}

console.log("=== 2. N4 不成立: 通常ブレイヴ併用・通常2つ目・同一枠埋まり ===")
{
    const s = game("n4-ng")
    const rvx = putSpirit(s, "p1", RVX01, 1)
    const nb = putSpirit(s, "p1", NORMAL_BRAVE, 1)
    attachBrave(s, "p1", rvx, nb)
    assert(!canCombineBraveCount(s, "p1", rvx, IMAJIN_1), "通常ブレイヴ合体中は異魔神と合体不可")
    assert(!canCombineBraveCount(s, "p1", rvx, NORMAL_BRAVE), "通常ブレイヴ同士の2つ目も不可（異魔神専用枠）")

    // 異魔神合体中は通常ブレイヴ不可
    const s2 = game("n4-ng2")
    const rvx2 = putSpirit(s2, "p1", RVX01, 1)
    const b1 = putSpirit(s2, "p1", IMAJIN_1, 1)
    attachBrave(s2, "p1", rvx2, b1, { slot: "left" })
    assert(!canCombineBraveCount(s2, "p1", rvx2, NORMAL_BRAVE), "異魔神合体中は通常ブレイヴと合体不可")

    // 2つ目の異魔神が既に right 枠を別のスピリットに取られていて left しか空いていない場合、left 使用済みの RVX01 には合体不可
    const b2 = putSpirit(s2, "p1", IMAJIN_2, 1)
    const other = putSpirit(s2, "p1", PURPLE_SPIRIT, 1)
    attachBrave(s2, "p1", other, b2, { slot: "right" })
    assert(!braveCombineCandidates(s2, "p1", IMAJIN_2, { braveInstanceId: b2.instanceId }).includes(rvx2.instanceId), "b2 の空き枠(left)が RVX01 側で埋まっているため合体不可")
    assert(validateCombineBrave(s2, "p1", b2.instanceId, rvx2.instanceId) !== null, "サーバー検証も拒否")
}

console.log("=== 3. BS38-RVX01-e2・e3（合体中アタック時破壊→ライフ減／合体中Lv3フラッシュ6枚破棄→回復） ===")
{
    const s = game("rvx-e2-e3")
    const rvx = putSpirit(s, "p1", RVX01, 5) // Lv3
    const b1 = putSpirit(s, "p1", IMAJIN_2, 1)
    attachBrave(s, "p1", rvx, b1, { slot: "left" })
    const oppSp = putSpirit(s, "p2", VANILLA, 1) // BP1000 <= 10000
    // デッキ上に神皇スピリットを仕込む（e3 で回復）
    s.players.p1.deck = [RVX01, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const lifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: rvx.instanceId })
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== oppSp.instanceId), "e2: 相手スピリットを破壊した")
    assert(s.players.p2.life === lifeBefore - 1, "e2: 相手ライフ1個をリザーブへ")
    assert(rvx.isRested, "アタック宣言で疲労している")
    // フラッシュで e3 を起動（相手パス→自分のフラッシュ優先権）
    handleAction(s, "p2", { type: "pass" })
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: rvx.instanceId, effectId: "BS38-RVX01-e3" })
    assert(actErr === null, "e3: アタック中のフラッシュで起動できる")
    assert(!rvx.isRested, "e3: 神皇スピリットが破棄されたので回復する")

    // 不成立：神皇/十冠が破棄されなければ回復しない
    const s2 = game("rvx-e3-miss")
    const rvx2 = putSpirit(s2, "p1", RVX01, 5)
    const b2 = putSpirit(s2, "p1", IMAJIN_2, 1)
    attachBrave(s2, "p1", rvx2, b2, { slot: "left" })
    s2.players.p1.deck = Array.from({ length: 10 }, () => VANILLA)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: rvx2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "activateAbility", instanceId: rvx2.instanceId, effectId: "BS38-RVX01-e3" })
    assert(rvx2.isRested, "e3 不成立: 神皇/十冠が破棄されなければ回復しない")
}

console.log("=== 4. BS38-066 リボルドロー（e1 メイン上下2択・0枚不発／e2 フラッシュBP+3000） ===")
{
    const s = game("c066-bottom", true)
    s.players.p1.deck = [VANILLA, VANILLA, PURPLE_SPIRIT, C014] // 下2枚は PURPLE_SPIRIT, C014
    s.players.p1.hand = [C066]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null && s.pendingChoice !== null, "メイン効果で上/下の2択が出る")
    const err2 = handleAction(s, "p1", { type: "resolveChoice", option: "デッキの下から2枚ドロー" }) // 下から2枚
    assert(err2 === null && s.pendingChoice === null, "下から2枚ドロー完了")
    assert(s.players.p1.hand.includes(C014) && s.players.p1.hand.includes(PURPLE_SPIRIT), "デッキの下2枚を手札に加えた")

    // デッキ0枚：引かない・敗北しない
    const s0 = game("c066-empty")
    s0.players.p1.deck = []
    s0.players.p1.hand = [C066]
    handleAction(s0, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s0.players.p1.hand.length === 0 && s0.winner === null, "デッキ0枚では引かず敗北もしない")

    // e2 フラッシュ：BP+3000
    const sf = game("c066-flash")
    const sp = putSpirit(sf, "p1", VANILLA, 1) // BP1000
    sf.players.p1.hand = [C066]
    handleAction(sf, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(sf, "p1", sp) === 4000, "e2: フラッシュでBP+3000される")
}

console.log("=== 5. F5: BS38-012 戊の四騎龍ブルーライダー（e1 対象拡張・e2 ownDistinctNameSpirits 4種成立/重複3種・相手込み不成立） ===")
{
    // e1: 系統「十冠」を持つ紫スピリット（BS37-017 等）の代わりに BS38-012-e2 経由でアルティメット対象拡張を確かめる
    const s = game("c012-ok")
    putSpirit(s, "p1", SHIKIRYU_1, 2) // Lv2
    putSpirit(s, "p1", SHIKIRYU_2, 1)
    putSpirit(s, "p1", SHIKIRYU_3, 1)
    putSpirit(s, "p1", SHIKIRYU_4, 1)
    const oppUlt = putUltimate(s, "p2", C050, 3) // 相手スピリット不在・相手アルティメットのみ（e1 で対象にできる）
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    fireStepTriggers(s, "end")
    assert(s.players.p2.field.ultimates.every((x) => x.instanceId !== oppUlt.instanceId), "e1+e2: 相手アルティメットのコアすべてをトラッシュへ置き消滅させた")
    assert(s.players.p2.trashCores >= trashBefore + 3, "コア3個が相手トラッシュへ行った")
    assert(s.players.p2.life === lifeBefore - 1, "e2: 相手ライフ1個減少")

    // F5 不成立1: 同名重複で3種類（計4体）では発揮しない
    const sDup = game("c012-dup")
    putSpirit(sDup, "p1", SHIKIRYU_1, 2)
    putSpirit(sDup, "p1", SHIKIRYU_1, 1) // 同名
    putSpirit(sDup, "p1", SHIKIRYU_2, 1)
    putSpirit(sDup, "p1", SHIKIRYU_3, 1)
    const oppSp1 = putSpirit(sDup, "p2", VANILLA, 2)
    const lifeDup = sDup.players.p2.life
    fireStepTriggers(sDup, "end")
    assert(oppSp1.cores === 2 && sDup.players.p2.life === lifeDup, "同名重複で3種類しか無いため発揮しない")

    // F5 不成立2: 4種類目が相手の場にあるだけでは発揮しない（ownDistinctNameSpirits は自分側のみ）
    const sOpp = game("c012-opp")
    putSpirit(sOpp, "p1", SHIKIRYU_1, 2)
    putSpirit(sOpp, "p1", SHIKIRYU_2, 1)
    putSpirit(sOpp, "p1", SHIKIRYU_3, 1)
    putSpirit(sOpp, "p2", SHIKIRYU_4, 2)
    const lifeOpp = sOpp.players.p2.life
    fireStepTriggers(sOpp, "end")
    assert(sOpp.players.p2.life === lifeOpp, "4種類目が相手の場にあるため ownDistinctNameSpirits は3で発揮しない")
}

console.log("=== 6. BS38-013 獄土騎士団（アルティメット有無の分岐） ===")
{
    const s1 = game("c013-no-ult")
    const opp1 = putSpirit(s1, "p2", VANILLA, 4)
    const me1 = putSpirit(s1, "p1", C013, 1)
    fireSummonTrigger(s1, "p1", me1)
    assert(opp1.cores === 3, "自分のアルティメット無し：コア1個をリザーブへ")

    const s2 = game("c013-with-ult")
    putUltimate(s2, "p1", C050, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 4)
    const me2 = putSpirit(s2, "p1", C013, 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(opp2.cores === 1, "自分のアルティメット有り：かわりに1体のコア3個をリザーブへ")
}

console.log("=== 7. BS38-014 式鬼神ウラ（e1 呪撃・e2 疲労指定アタック） ===")
{
    const s = game("c014")
    const ura = putSpirit(s, "p1", C014, 3) // Lv2 BP6000
    const opp = putSpirit(s, "p2", RVX01, 1) // BP12000（ウラより大きい）
    opp.isRested = true
    handleAction(s, "p1", { type: "nextPhase" })
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: ura.instanceId, targetSpiritInstanceId: opp.instanceId })
    assert(atkErr === null, "e2: 疲労状態の相手スピリットを指定してアタックできる")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== opp.instanceId), "e1: 【呪撃】でブロックしていた相手スピリットがバトル終了時に破壊される")
}

console.log("=== 8. BS38-050 暗極天スピネルドラゴン（召喚条件・Uハンド紫/白・アタック/ブロック時Uトリガー） ===")
{
    // 召喚条件：コスト1以上の自分スピリット1体以上
    const sCond = game("c050-cond")
    sCond.players.p1.hand = [C050]
    assert(validateSummon(sCond, "p1", 0) !== null, "スピリット0体では召喚条件を満たさない")
    putSpirit(sCond, "p1", VANILLA, 1) // コスト1
    assert(validateSummon(sCond, "p1", 0) === null, "コスト1以上のスピリット1体で召喚できる")

    // e1 (Uハンド紫)
    const sUp = game("c050-uhand-purple")
    putUltimate(sUp, "p1", C050, 1) // Lv3
    sUp.players.p1.hand = [PURPLE_BURST]
    sUp.players.p1.trashCards = [C013, C013, C013, C013]
    const atk1 = putSpirit(sUp, "p2", VANILLA, 1)
    sUp.turnPlayer = "p2"
    sUp.phase = "attack"
    handleAction(sUp, "p2", { type: "attack", instanceId: atk1.instanceId })
    handleAction(sUp, "p1", { type: "pass" })
    handleAction(sUp, "p2", { type: "pass" })
    takeLifeAndResolve(sUp, "p1")
    assert(sUp.players.p1.field.spirits.some((x) => x.cardId === PURPLE_BURST), "e1: Uハンドで手札の紫バーストを発動・召喚した")

    // e2 (Uハンド白)
    const sUw = game("c050-uhand-white")
    putUltimate(sUw, "p1", C050, 1) // Lv3
    sUw.players.p1.hand = [WHITE_BURST]
    const atk2 = putSpirit(sUw, "p2", VANILLA, 1)
    sUw.turnPlayer = "p2"
    sUw.phase = "attack"
    handleAction(sUw, "p2", { type: "attack", instanceId: atk2.instanceId })
    handleAction(sUw, "p1", { type: "pass" })
    handleAction(sUw, "p2", { type: "pass" })
    takeLifeAndResolve(sUw, "p1")
    assert(sUw.players.p2.field.spirits.every((x) => x.instanceId !== atk2.instanceId), "e2: Uハンドで手札の白バーストを発動し相手スピリットをデッキ上へ")

    // e3 (アタック時Uトリガー) + BS38-061-e1 (パレスケープ重複しない)
    const sAtk = game("c050-e3-061-e1")
    const spn = putUltimate(sAtk, "p1", C050, 3) // Lv4 コスト5
    putNexus(sAtk, "p1", C061, 0)
    putNexus(sAtk, "p1", C061, 0) // 同名2つ配置（重複しない）
    sAtk.players.p2.deck = [VANILLA, VANILLA] // コスト1 < 5 でヒット
    sAtk.players.p2.reserve = 7
    const handBefore = sAtk.players.p1.hand.length
    handleAction(sAtk, "p1", { type: "nextPhase" })
    handleAction(sAtk, "p1", { type: "attack", instanceId: spn.instanceId })
    assert(sAtk.players.p2.reserve === 0 && sAtk.players.p2.trashCores >= 7, "e3: Uトリガーヒットで相手リザーブのコアすべてを相手トラッシュへ")
    assert(sAtk.players.p1.hand.length === handBefore + 1, "061-e1: Uトリガーヒットで1枚ドロー（同名2つでも重複しない）")

    // e4 (ブロック時Uトリガー)
    const sBlk = game("c050-e4")
    const spnB = putUltimate(sBlk, "p1", C050, 3) // Lv4
    const oppAtk = putSpirit(sBlk, "p2", VANILLA, 1)
    sBlk.players.p2.deck = [VANILLA, VANILLA]
    sBlk.players.p2.reserve = 5
    sBlk.turnPlayer = "p2"
    sBlk.phase = "attack"
    handleAction(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(sBlk, "p1", { type: "pass" })
    handleAction(sBlk, "p2", { type: "pass" })
    handleAction(sBlk, "p1", { type: "block", instanceId: spnB.instanceId })
    assert(sBlk.players.p2.reserve === 0 && sBlk.players.p2.trashCores >= 5, "e4: ブロック時Uトリガーヒットで相手リザーブのコアすべてを相手トラッシュへ")
}

console.log("=== 9. BS38-051 獄土の魔導師ディナイアル（e1 ソウルドライブ・e2 アタック時破壊） + BS38-061-e2 ===")
{
    const s = game("c051-061-e2")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.trashCards = [C013, C014] // 紫スピリット2枚
    const opp = putSpirit(s, "p2", VANILLA, 2) // コア2個
    const dnl = putUltimate(s, "p1", C051, 2) // Lv4
    fireSummonTrigger(s, "p1", dnl)
    assert((s.players.p1.soulCore as { zone: string }).zone === "removed", "051-e1: リザーブのソウルコアをゲームから除外")
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== opp.instanceId), "051-e1: 相手スピリットのコア2個すべてをリザーブへ")
    assert(s.players.p1.field.spirits.length === 2, "051-e1: 置いたコア2個ぶんトラッシュの紫スピリット2枚を無償召喚")

    // 051-e2（疲労相手破壊）
    const s2 = game("c051-e2")
    const dnl2 = putUltimate(s2, "p1", C051, 2) // Lv4
    const oppRested = putSpirit(s2, "p2", VANILLA, 1)
    oppRested.isRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: dnl2.instanceId })
    assert(s2.players.p2.field.spirits.every((x) => x.instanceId !== oppRested.instanceId), "051-e2: 疲労状態の相手スピリットを破壊")

    // 061-e2（ソウルコア付きアルティメットのアタックでコア2個除去）
    const s3 = game("c061-e2")
    putNexus(s3, "p1", C061, 2) // Lv2
    const dnl3 = putUltimate(s3, "p1", C051, 2) // Lv4
    s3.players.p1.soulCore = { zone: "instance", instanceId: dnl3.instanceId }
    const oppOther = putSpirit(s3, "p2", RVX01, 4)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: dnl3.instanceId })
    assert(oppOther.cores === 2, "061-e2: ソウルコア付きアルティメットのアタックで相手スピリット1体のコア2個をリザーブへ")
}

console.log("=== 10. BS38-068 インフェクションシュート（3段連鎖／1段目不消滅で停止） ===")
{
    const s = game("c068-chain")
    const sp1 = putSpirit(s, "p2", VANILLA, 1) // 1個で消滅
    const sp2 = putSpirit(s, "p2", VANILLA, 1) // 2段目で消滅
    const ult = putUltimate(s, "p2", C050, 4) // 3個除去で残り1
    s.players.p1.hand = [C068]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== sp1.instanceId && x.instanceId !== sp2.instanceId), "1段目・2段目で2体消滅")
    assert(ult.cores === 1, "3段目でアルティメットからコア3個除去")

    const sStop = game("c068-stop")
    const spBig = putSpirit(sStop, "p2", VANILLA, 5) // 1個では消滅しない
    const ult2 = putUltimate(sStop, "p2", C050, 4)
    sStop.players.p1.hand = [C068]
    handleAction(sStop, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(spBig.cores === 4 && ult2.cores === 4, "1段目で消滅しなければ2段目以降は発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1721）")
