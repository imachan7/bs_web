// smoke パート1940（BS43 u12：【アクセル】の8枚。BS43-018/025/049/056/062/068/074/077）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { countSymbols, ownSymbolColorUnits } from "../../shared/rules/symbols"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { kourinCheck } from "../../shared/rules/kourin"
import { attachBrave } from "../../server/src/logic/brave"

const C018 = "BS43-018" // 紫骸旅団アルマゲイズ（紫・スピリット・コスト6）
const C025 = "BS43-025" // 百刀衆ウマノオウ（緑・スピリット・コスト3・殻人）
const C049 = "BS43-049" // 不思議王国キングユニコーン（黄・スピリット・コスト2・輝属/四道）
const C056 = "BS43-056" // 不思議王国モックタートル（黄・スピリット・コスト5・四道）
const C062 = "BS43-062" // 三つ首海賊団ルキ（青・スピリット・コスト3・異合/剣獣）
const C068 = "BS43-068" // 龍皇海賊団 大砲のシロバンニ（青・スピリット・コスト6・異合）
const C074 = "BS43-074" // 死骸銃ドラグヘッド（紫・ブレイヴ・コスト5・神銃/死竜）
const C077 = "BS43-077" // 不思議銃パラソライカ（黄・ブレイヴ・コスト6・神銃/四道）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・BP1000/3000）
const TANSHOSHIN = "BS40-CP01" // 輝石十二晶 七月帝ジュライア（赤・誕晶神）
const SHIDO_SPIRIT = "BS43-048" // 不思議王国キングライオン（黄・四道）
const BLUE_NEXUS = "BS40-077" // 青の聖遺物（青・ネクサス・コスト4）
const ULTIMATE = "BS40-XX02" // 邪神皇デスピアズ・ゾーク（アルティメット・コスト9）
const CHANGE_CARD = "SD42-004" // ディケイドクウガ（赤・【チェンジ】持ち）
const FREE_ACCEL_TRASH = "BS42-026" // トラッシュの紫アクセルをコストを支払わず発揮するスピリット
const GREEN_KOURIN_COST5 = "BS41-035" // 緑・《煌臨：コスト5以上》（色・系統不問）
const YELLOW_KOURIN_COST8 = "BS41-059" // 黄/白・コスト8・《煌臨：白/黄＆コスト5以上》（077の合体条件コスト6以上を満たす）
const DISCARD_NEXUS = "BS38-065" // 自分の手札が効果で破棄されたときコア+1する青ネクサス
const DISCARD_FREE_SUMMON = "BS36-056" // 自分の効果で手札から破棄されたとき無償召喚できるスピリット

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C018).name === "紫骸旅団アルマゲイズ" && getCard(C018).type === "spirit", "018は紫骸旅団アルマゲイズ")
    assert(getCard(C025).name === "百刀衆ウマノオウ" && getCard(C025).type === "spirit", "025は百刀衆ウマノオウ")
    assert(getCard(C049).name === "不思議王国キングユニコーン" && getCard(C049).type === "spirit", "049は不思議王国キングユニコーン")
    assert(getCard(C056).name === "不思議王国モックタートル" && getCard(C056).type === "spirit", "056は不思議王国モックタートル")
    assert(getCard(C062).name === "三つ首海賊団ルキ" && getCard(C062).type === "spirit", "062は三つ首海賊団ルキ")
    assert(getCard(C068).name === "龍皇海賊団 大砲のシロバンニ" && getCard(C068).type === "spirit", "068は龍皇海賊団 大砲のシロバンニ")
    assert(getCard(C074).name === "死骸銃ドラグヘッド" && getCard(C074).type === "brave", "074は死骸銃ドラグヘッド")
    assert(getCard(C077).name === "不思議銃パラソライカ" && getCard(C077).type === "brave", "077は不思議銃パラソライカ")
    assert(getCard(TANSHOSHIN).family.includes("誕晶神"), "TANSHOSHINは誕晶神")
    assert(getCard(BLUE_NEXUS).type === "nexus" && getCard(BLUE_NEXUS).colors.includes("blue"), "BLUE_NEXUSは青ネクサス")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(CHANGE_CARD).name === "ディケイドクウガ", "CHANGE_CARDはディケイドクウガ")
    assert(getCard(GREEN_KOURIN_COST5).colors.includes("green") && !getCard(GREEN_KOURIN_COST5).colors.includes("yellow"), "GREEN_KOURIN_COST5は緑の《煌臨：コスト5以上》")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function startAttackFlash(s: GameState, attackerId: string) {
    s.turnPlayer = "p1"
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が成功する（${err ?? "ok"}）`)
    assert(s.battle !== null, "アタック宣言後のバトルに入っている")
}

function handAbilityId(cardId: string): string {
    const e = getCard(cardId).effects.find((x) => x.kind === "handActivated")
    if (!e) throw new Error(`handActivated not found on ${cardId}`)
    return e.id
}

// ---------------------------------------------------------------------------
console.log("=== 1. BS43-018 紫骸旅団アルマゲイズ ===")
// ---------------------------------------------------------------------------
{
    // 1-a: 1コスト以上支払って【アクセル】使用→相手アルティメットのコア1個をボイドへ＋手元に置く
    const s = game("018-pos-ult")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 3)
    s.players.p1.hand = [C018]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C018) })
    assert(err === null, `018のアクセルが使用できる（${err ?? "ok"}）`)
    assert(oppUlt.cores === 2, "相手アルティメットのコアが1個ボイドに置かれた")
    assert(s.players.p2.reserve === 12, "相手のリザーブではなくボイドに置かれている")
    assert(s.players.p1.tegamoto.includes(C018), "018が手元に置かれた")
}
{
    // 1-b: コストが0になっているときは【アクセル】を使えない（BS42-X02で2(1)化＋BS37-077左合体アタック中で-1＋紫シンボル1で実効コスト0）
    const s = game("018-neg-cost0")
    const atk = putSpirit(s, "p1", "BS42-X02", 1)
    const brave = createInstance("BS37-077", s.turn, 0)
    attachBrave(s, "p1", atk, brave, { slot: "left" })
    refreshLevelAsOverrides(s)
    putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [C018]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const opts = handUsageOptions(s, "p1", 0)
    const abilityOpt = opts.find((o) => o.kind === "handAbility")
    assert(abilityOpt !== undefined && abilityOpt.usable === false && abilityOpt.denial !== null, "実効コスト0の018は handUsageOptions で使用不可")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C018) })
    assert(err !== null, "実効コスト0の018はサーバーでも拒否される")
    assert(s.players.p1.hand.includes(C018), "拒否されたので手札に残っている")
}
{
    // 1-c: コストを支払わずに発揮する効果（BS42-026 のトラッシュ紫アクセル無償発揮）では使えない
    const s = game("018-neg-free")
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.trashCards = [C018]
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [FREE_ACCEL_TRASH]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS42-026を召喚できる（${err ?? "ok"}）`)
    assert(oppSp.cores === 2, "018は無償発揮できないため相手スピリットのコアは減らない")
}
{
    // 1-d: Lv2アタック時：コア3個以上の相手スピリットを破壊する（2個は破壊しない・Lv1では発火しない）
    const s1 = game("018-atk-lv2")
    const me = putSpirit(s1, "p1", C018, 2) // Lv2
    const opp3 = putSpirit(s1, "p2", VANILLA, 3)
    const opp2 = putSpirit(s1, "p2", VANILLA, 2)
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === opp3.instanceId), "コア3個の相手スピリットが破壊された")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "コア2個の相手スピリットは残る")

    const s2 = game("018-atk-lv1")
    const meLv1 = putSpirit(s2, "p1", C018, 1) // Lv1
    const opp3b = putSpirit(s2, "p2", VANILLA, 3)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: meLv1.instanceId })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp3b.instanceId), "Lv1では018のアタック時破壊は発火しない")
}

// ---------------------------------------------------------------------------
console.log("=== 2. BS43-025 百刀衆ウマノオウ ===")
// ---------------------------------------------------------------------------
{
    // 2-a: 対話モードで系統を指定→指定した系統の自分スピリット2体を回復、他系統は疲労のまま
    const s = game("025-interactive", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const k1 = putSpirit(s, "p1", C025, 1, true) // 殻人・疲労
    const k2 = putSpirit(s, "p1", C025, 1, true) // 殻人・疲労
    const other = putSpirit(s, "p1", C062, 1, true) // 異合/剣獣・疲労
    s.players.p1.hand = [C025]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C025) })
    assert(err === null, `025のアクセルを使用開始できる（${err ?? "ok"}）`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "系統指定の選択待ちで止まる")
    assert((s.pendingChoice!.leadOptions ?? 0) > 0 && s.pendingChoice!.options!.slice(0, s.pendingChoice!.leadOptions).includes("殻人"), "自分のスピリットの系統「殻人」が候補先頭（leadOptions）に出る")
    const err2 = handleAction(s, "p1", { type: "resolveChoice", option: "殻人" })
    assert(err2 === null, `系統「殻人」を選んで再開できる（${err2 ?? "ok"}）`)
    while (s.pendingChoice !== null && s.pendingChoice.kind === "target") {
        const cand = s.pendingChoice.candidates[0]
        assert(cand !== undefined, "回復対象の候補がある")
        handleAction(s, "p1", { type: "resolveChoice", instanceId: cand! })
    }
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(!k1.isRested && !k2.isRested, "指定系統「殻人」の2体が回復した")
    assert(other.isRested, "別系統のスピリットは疲労のまま")
    assert(s.players.p1.tegamoto.includes(C025), "025が手元に置かれた")
}

// ---------------------------------------------------------------------------
console.log("=== 3. BS43-049 不思議王国キングユニコーン ===")
// ---------------------------------------------------------------------------
{
    // 3-a: 誕晶神がいるとき（対話）：召喚するを選ぶ→手元に置かず無償召喚＋Lv1ブロック不可（後出し含む）
    const s = game("049-summon-instead", true)
    const tan = putSpirit(s, "p1", TANSHOSHIN, 1) // 誕晶神
    const otherAlly = putSpirit(s, "p1", VANILLA, 1) // 地竜（対象外）
    const oppLv1 = putSpirit(s, "p2", VANILLA, 1) // Lv1
    const oppLv2 = putSpirit(s, "p2", VANILLA, 3) // Lv2
    s.players.p1.hand = [C049]
    startAttackFlash(s, tan.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C049) })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "誕晶神がいるとき召喚するかの選択待ちになる")
    assert(s.pendingChoice!.options?.includes("召喚する") === true && s.pendingChoice!.options?.includes("手元に置く") === true, "選択肢が「召喚する」「手元に置く」")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    // 対話モードでは召喚時のコア配置選択が入る場合がある
    while (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        const opt = s.pendingChoice.options?.[0]
        assert(opt !== undefined, "召喚時の選択肢がある")
        handleAction(s, "p1", { type: "resolveChoice", option: opt! })
    }
    assert(s.pendingChoice === null, "召喚選択後に解決完了")
    assert(!s.players.p1.tegamoto.includes(C049), "手元に置かれていない")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === C049)
    assert(summoned !== undefined, "049がフィールドに無償召喚された")
    assert(canBlock(s, "p2", oppLv1, "p1", tan) !== null, "誕晶神はLv1相手スピリットからブロックされない")
    assert(canBlock(s, "p2", oppLv1, "p1", summoned!) !== null, "解決後に召喚された輝属/四道もLv1相手スピリットからブロックされない")
    assert(canBlock(s, "p2", oppLv2, "p1", tan) === null, "Lv2相手スピリットからはブロックされる")
    assert(canBlock(s, "p2", oppLv1, "p1", otherAlly) === null, "対象外系統（地竜）はLv1相手スピリットからブロックされる")
}
{
    // 3-b: 誕晶神がいるが「手元に置く」を選んだとき→手元に置かれる
    const s = game("049-decline", true)
    const tan = putSpirit(s, "p1", TANSHOSHIN, 1)
    s.players.p1.hand = [C049]
    startAttackFlash(s, tan.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C049) })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "召喚選択待ちになる")
    handleAction(s, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(s.pendingChoice === null, "選択待ち解消")
    assert(s.players.p1.tegamoto.includes(C049), "断ったため手元に置かれた")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === C049), "フィールドには出ていない")
}
{
    // 3-c: 誕晶神がいないとき→選択なしでそのまま手元に置かれる
    const s = game("049-no-tan", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C049]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C049) })
    assert(s.pendingChoice === null, "誕晶神がいないので召喚選択は出ない")
    assert(s.players.p1.tegamoto.includes(C049), "そのまま手元に置かれた")
}

// ---------------------------------------------------------------------------
console.log("=== 4. BS43-056 不思議王国モックタートル ===")
// ---------------------------------------------------------------------------
{
    // 4-a: 《煌臨：四道》＋煌臨時BP-6000＆BP0破壊（BP>6000は破壊されない）
    const s = game("056-kourin")
    const base = putSpirit(s, "p1", SHIDO_SPIRIT, 2) // 四道
    const oppWeak = putSpirit(s, "p2", VANILLA, 1) // BP1000 → BP0破壊
    s.players.p1.hand = [C056]
    s.players.p1.soulCore = { zone: "reserve" }
    startAttackFlash(s, base.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(err === null, `四道スピリットに056を煌臨できる（${err ?? "ok"}）`)
    assert(base.cardId === C056, "煌臨してトップが056になった")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "BP-6000でBP0になった相手スピリットが破壊された")

    // BP>6000 は減るだけで破壊されない
    const s2 = game("056-kourin-survive")
    const base2 = putSpirit(s2, "p1", SHIDO_SPIRIT, 2)
    const oppStrong = putSpirit(s2, "p2", C018, 2) // Lv2 BP7000
    s2.players.p1.hand = [C056]
    s2.players.p1.soulCore = { zone: "reserve" }
    startAttackFlash(s2, base2.instanceId)
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base2.instanceId })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppStrong.instanceId), "BP7000はBP-6000で1000になり破壊されない")
    assert(effectiveBp(s2, "p2", oppStrong) === 1000, "実効BPが1000に下がっている")
}
{
    // 4-b: Lv2アタック中：同じアタック中に【アクセル】2回使用しても両方もう1度発揮できる（対話含む）
    const s = game("056-repeat-twice", true)
    const turtle = putSpirit(s, "p1", C056, 2) // Lv2
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    const opp3 = putSpirit(s, "p2", VANILLA, 1)
    const opp4 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C062, C062]
    startAttackFlash(s, turtle.instanceId)
    handleAction(s, "p2", { type: "pass" })

    // 1枚目の062アクセル（疲労1体）→ 056で再発揮（疲労2体目）
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C062) })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1回目062の疲労対象選択")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "056の再発揮確認が出る（1回目）")
    const repOpt1 = s.pendingChoice!.options?.[0]
    assert(repOpt1 !== undefined, "再発揮の選択肢がある（1回目）")
    handleAction(s, "p1", { type: "resolveChoice", option: repOpt1! })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1回目再発揮の疲労対象選択")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId })
    assert(s.pendingChoice === null, "1回目再発揮が完了")
    assert(opp1.isRested && opp2.isRested, "1枚目のアクセル＋再発揮で2体が疲労した")

    // 2枚目の062アクセル（同じアタック中）→ 056で再度もう1度発揮できる
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C062) })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2回目062の疲労対象選択")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp3.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "同じアタック中でも2回目の再発揮確認が出る")
    const repOpt2 = s.pendingChoice!.options?.[0]
    assert(repOpt2 !== undefined, "再発揮の選択肢がある（2回目）")
    handleAction(s, "p1", { type: "resolveChoice", option: repOpt2! })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2回目再発揮の疲労対象選択")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp4.instanceId })
    assert(s.pendingChoice === null, "2回目再発揮が完了")
    assert(opp3.isRested && opp4.isRested, "2枚目のアクセル＋再発揮でさらに2体が疲労した")
}
{
    // 4-c: 056がアタック中でないとき（別スピリットがアタック中）は再発揮が出ない／Lv1でも出ない
    const s = game("056-neg-not-attacking", true)
    putSpirit(s, "p1", C056, 2) // Lv2だがアタックしていない
    const otherAtk = putSpirit(s, "p1", VANILLA, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C062]
    startAttackFlash(s, otherAtk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C062) })
    if (s.pendingChoice) handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(s.pendingChoice === null, "056がアタック中でないので再発揮確認は出ない")

    const sLv1 = game("056-neg-lv1", true)
    const turtleLv1 = putSpirit(sLv1, "p1", C056, 1) // Lv1
    const opp1b = putSpirit(sLv1, "p2", VANILLA, 1)
    putSpirit(sLv1, "p2", VANILLA, 1)
    sLv1.players.p1.hand = [C062]
    startAttackFlash(sLv1, turtleLv1.instanceId)
    handleAction(sLv1, "p2", { type: "pass" })
    handleAction(sLv1, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C062) })
    if (sLv1.pendingChoice) handleAction(sLv1, "p1", { type: "resolveChoice", instanceId: opp1b.instanceId })
    assert(sLv1.pendingChoice === null, "056がLv1なので再発揮確認は出ない")
}

// ---------------------------------------------------------------------------
console.log("=== 5. BS43-062 三つ首海賊団ルキ ===")
// ---------------------------------------------------------------------------
{
    // 5-a: 手元にある062のシンボルは青かつ緑として扱い、軽減は1つ分だけ（Q6991）、自身の召喚も軽減できる（Q6992）
    const s = game("062-symbol")
    s.players.p1.tegamoto = [C062]
    const units = ownSymbolColorUnits(s.players.p1)
    assert(units.length === 1 && units[0]!.includes("blue") && units[0]!.includes("green"), "手元の062のシンボル1つが青・緑の両方として扱われる")
    assert(countSymbols(s.players.p1, ["blue"]) === 1, "青シンボル数は1")
    assert(countSymbols(s.players.p1, ["green"]) === 1, "緑シンボル数も1")
    assert(effectiveCost(s, "p1", getCard(C062)) === 2, "手元062が1枚なら軽減は1つ分でコスト2（Q6991・Q6992）")
    s.turnPlayer = "p1"
    s.phase = "main"
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err === null, `手元から062を召喚できる（${err ?? "ok"}）`)
    assert(s.players.p1.reserve === 12 - 2 - 1, "軽減1でコスト2＋召喚時コア1＝計3コア使用（Q6992）")
}
{
    // 5-b: フラッシュ【アクセル】：コスト5以下の相手スピリット1体を疲労させる（コスト6は対象外）
    const s = game("062-accel")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const oppCost6 = putSpirit(s, "p2", C018, 1) // コスト6（対象外）
    const oppCost5 = putSpirit(s, "p2", C056, 1) // コスト5（対象）
    s.players.p1.hand = [C062]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C062) })
    assert(err === null, `062のアクセルを使用できる（${err ?? "ok"}）`)
    assert(oppCost5.isRested, "コスト5の相手スピリットが疲労した")
    assert(!oppCost6.isRested, "コスト6の相手スピリットは疲労しない")
    assert(s.players.p1.tegamoto.includes(C062), "062が手元に置かれた")
}

// ---------------------------------------------------------------------------
console.log("=== 6. BS43-068 龍皇海賊団 大砲のシロバンニ ===")
// ---------------------------------------------------------------------------
{
    // 6-a: メイン【アクセル】：手札1枚＋トラッシュ1枚の青ネクサス配置→コスト7以下の相手2体破壊（コスト8以上は対象外）
    const s = game("068-accel-2", true)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [C068, BLUE_NEXUS]
    s.players.p1.trashCards = [BLUE_NEXUS]
    const opp1 = putSpirit(s, "p2", VANILLA, 1) // コスト1
    const opp2 = putSpirit(s, "p2", C018, 1) // コスト6
    const oppCost8 = putSpirit(s, "p2", "BS40-011", 1) // コスト8（対象外）
    assert(getCard("BS40-011").cost >= 8, "BS40-011はコスト8以上")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C068) })
    assert(err === null, `メインステップで068のアクセルを使用できる（${err ?? "ok"}）`)
    // 手札の青ネクサス配置選択（＋配置時のコア選択があれば解決）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "手札の青ネクサス選択待ち")
    const handCardIdx = s.pendingChoice!.cardIndices?.[0]
    assert(handCardIdx !== undefined, "手札の青ネクサス候補がある")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: handCardIdx! })
    while (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        const opt = s.pendingChoice.options?.[0]
        assert(opt !== undefined, "配置時の選択肢がある")
        handleAction(s, "p1", { type: "resolveChoice", option: opt! })
    }
    // トラッシュの青ネクサス配置選択（＋配置時のコア選択があれば解決）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "トラッシュの青ネクサス選択待ち")
    const trashCardIdx = s.pendingChoice!.cardIndices?.[0]
    assert(trashCardIdx !== undefined, "トラッシュの青ネクサス候補がある")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: trashCardIdx! })
    while (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        const opt = s.pendingChoice.options?.[0]
        assert(opt !== undefined, "配置時の選択肢がある")
        handleAction(s, "p1", { type: "resolveChoice", option: opt! })
    }
    // コスト7以下を2体破壊
    while (s.pendingChoice !== null && s.pendingChoice.kind === "target") {
        const cand = s.pendingChoice.candidates[0]
        assert(cand !== undefined, "破壊対象の候補がある")
        handleAction(s, "p1", { type: "resolveChoice", instanceId: cand! })
    }
    assert(s.pendingChoice === null, "選択待ち解消")
    assert(s.players.p1.field.nexuses.length === 2, "青ネクサスが2つ配置された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "相手1体目が破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "相手2体目が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost8.instanceId), "コスト8以上は破壊されない")
    assert(s.players.p1.tegamoto.includes(C068), "068が手元に置かれた")
}
{
    // 6-b: 手札のみ配置（1つ）→1体破壊／トラッシュのみ配置（1つ）→1体破壊／0配置→0体破壊
    const sHandOnly = game("068-accel-hand-only")
    sHandOnly.turnPlayer = "p1"
    sHandOnly.phase = "main"
    sHandOnly.players.p1.hand = [C068, BLUE_NEXUS]
    putSpirit(sHandOnly, "p2", VANILLA, 1)
    putSpirit(sHandOnly, "p2", VANILLA, 1)
    handleAction(sHandOnly, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C068) })
    assert(sHandOnly.players.p1.field.nexuses.length === 1, "手札から1つ配置")
    assert(sHandOnly.players.p2.field.spirits.length === 1, "1つ配置したので1体だけ破壊")

    const sTrashOnly = game("068-accel-trash-only")
    sTrashOnly.turnPlayer = "p1"
    sTrashOnly.phase = "main"
    sTrashOnly.players.p1.hand = [C068]
    sTrashOnly.players.p1.trashCards = [BLUE_NEXUS]
    putSpirit(sTrashOnly, "p2", VANILLA, 1)
    putSpirit(sTrashOnly, "p2", VANILLA, 1)
    handleAction(sTrashOnly, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C068) })
    assert(sTrashOnly.players.p1.field.nexuses.length === 1, "トラッシュから1つ配置")
    assert(sTrashOnly.players.p2.field.spirits.length === 1, "1つ配置したので1体だけ破壊")

    const sNone = game("068-accel-none")
    sNone.turnPlayer = "p1"
    sNone.phase = "main"
    sNone.players.p1.hand = [C068]
    putSpirit(sNone, "p2", VANILLA, 1)
    handleAction(sNone, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C068) })
    assert(sNone.players.p2.field.spirits.length === 1, "0つ配置なので破壊しない")
}
{
    // 6-c: 【強襲：3】：自分のネクサス疲労でターン3回まで回復（4回目は回復しない）
    const s = game("068-kyoshu")
    const me = putSpirit(s, "p1", C068, 1)
    putNexus(s, "p1", BLUE_NEXUS)
    putNexus(s, "p1", BLUE_NEXUS)
    putNexus(s, "p1", BLUE_NEXUS)
    putNexus(s, "p1", BLUE_NEXUS)
    s.turnPlayer = "p1"
    s.phase = "attack"
    for (let i = 1; i <= 3; i++) {
        handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
        assert(!me.isRested, `強襲${i}回目で回復する`)
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
    }
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.isRested, "強襲はターン3回までなので4回目は回復しない")
}

// ---------------------------------------------------------------------------
console.log("=== 7. BS43-074 死骸銃ドラグヘッド ===")
// ---------------------------------------------------------------------------
{
    // 7-a: フラッシュ【アクセル】：相手スピリットのコア2個をリザーブへ＋手札1枚破棄で無償召喚（対話）
    const s = game("074-discard-summon", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C074, VANILLA, BLUE_NEXUS]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C074) })
    assert(opp1.cores === 1, "相手スピリットのコア2個がリザーブに置かれた")
    assert(s.players.p2.reserve === 14, "相手リザーブが2増えた")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "手札破棄して召喚するかの選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", option: "手札を破棄して召喚する" })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "破棄する手札1枚を選ぶ待ちになる")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }) // BLUE_NEXUS を破棄
    while (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        const opt = s.pendingChoice.options?.[0]
        assert(opt !== undefined, "召喚時の選択肢がある")
        handleAction(s, "p1", { type: "resolveChoice", option: opt! })
    }
    assert(s.pendingChoice === null, "選択待ち解消")
    assert(s.players.p1.trashCards.includes(BLUE_NEXUS), "選んだ手札1枚が破棄された")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "もう1枚は手札に残る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C074), "074がスピリット状態で無償召喚された")
    assert(!s.players.p1.tegamoto.includes(C074), "手元には置かれない")
}
{
    // 7-d: 手札破棄が「手札が効果で破棄されたとき」の誘発（BS38-065・BS36-056）を通り、
    // 破棄誘発の選択待ちを挟んでも続きの074召喚が抜けない（対話モード）
    const s = game("074-discard-trigger-resume", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const nex = putNexus(s, "p1", DISCARD_NEXUS)
    const nexCoresBefore = nex.cores
    putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C074, DISCARD_FREE_SUMMON]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C074) })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "手札破棄して召喚するかの選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", option: "手札を破棄して召喚する" })
    // 手札の残りは BS36-056 の1枚なので即破棄→BS38-065 が発火し、BS36-056 の無償召喚選択待ちで止まる
    assert(nex.cores === nexCoresBefore + 1, "手札破棄の通知（notifyHandDiscardedByEffect）でBS38-065にコアが1個置かれた")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "BS36-056の手札破棄時無償召喚の選択待ちで止まる")
    // BS36-056 の召喚を選ぶ→続きの再開フレームで BS43-074 も無償召喚される（合体先選択が出た場合はスピリット状態で召喚）
    while (s.pendingChoice !== null) {
        if (s.pendingChoice.kind === "option") {
            const opt = s.pendingChoice.options?.[0]
            assert(opt !== undefined, "破棄誘発・続きの召喚の選択肢がある")
            handleAction(s, "p1", { type: "resolveChoice", option: opt! })
        } else if (s.pendingChoice.kind === "target" && s.pendingChoice.optional) {
            handleAction(s, "p1", { type: "resolveChoice" })
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "選択待ちがすべて解消された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DISCARD_FREE_SUMMON), "BS36-056が手札破棄誘発で無償召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C074), "破棄誘発の選択待ちを経ても074が無償召喚された")
    assert(!s.players.p1.tegamoto.includes(C074), "074は手元に置かれていない")
}
{
    // 7-b: 手札破棄を断る→手元に置く／他に手札が無い→選択なしで手元に置く
    const sDec = game("074-decline", true)
    const atk = putSpirit(sDec, "p1", VANILLA, 1)
    putSpirit(sDec, "p2", VANILLA, 3)
    sDec.players.p1.hand = [C074, VANILLA]
    startAttackFlash(sDec, atk.instanceId)
    handleAction(sDec, "p2", { type: "pass" })
    handleAction(sDec, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C074) })
    assert(sDec.pendingChoice !== null && sDec.pendingChoice.kind === "option", "召喚選択待ち")
    handleAction(sDec, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(sDec.players.p1.tegamoto.includes(C074), "断ったため手元に置かれた")
    assert(sDec.players.p1.hand.length === 1, "手札は破棄されない")

    const sEmpty = game("074-no-hand", true)
    const atk2 = putSpirit(sEmpty, "p1", VANILLA, 1)
    putSpirit(sEmpty, "p2", VANILLA, 3)
    sEmpty.players.p1.hand = [C074]
    startAttackFlash(sEmpty, atk2.instanceId)
    handleAction(sEmpty, "p2", { type: "pass" })
    handleAction(sEmpty, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C074) })
    assert(sEmpty.pendingChoice === null, "他に手札が無いので選択待ちにならない")
    assert(sEmpty.players.p1.tegamoto.includes(C074), "手元に置かれた")
}
{
    // 7-c: 【装填】：スピリット状態の074（コスト5）に《煌臨：コスト5以上》すると合体できる
    const s = game("074-souten")
    const braveSp = putSpirit(s, "p1", C074, 2)
    s.players.p1.hand = [GREEN_KOURIN_COST5]
    s.players.p1.soulCore = { zone: "reserve" }
    startAttackFlash(s, braveSp.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const chk = kourinCheck(s, "p1", 0, braveSp.instanceId)
    assert(typeof chk !== "string", "装填によりスピリット状態の074が煌臨対象に入る")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: braveSp.instanceId })
    assert(err === null, `074に煌臨できる（${err ?? "ok"}）`)
    assert(braveSp.cardId === GREEN_KOURIN_COST5 && (braveSp.braveRefs?.length ?? 0) === 1, "装填により074が煌臨スピリットに合体した")
}

// ---------------------------------------------------------------------------
console.log("=== 8. BS43-077 不思議銃パラソライカ ===")
// ---------------------------------------------------------------------------
{
    // 8-a: 自分の【アクセル】発揮後、手札の077を無償召喚できる
    const s = game("077-accel-summon")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C062, C077]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C062) })
    assert(err === null, `062のアクセルを使用できる（${err ?? "ok"}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C077), "自分のアクセル発揮後に手札の077が無償召喚された")
}
{
    // 8-b: 相手の【アクセル】発揮後では077は召喚されない
    const s = game("077-neg-opp-accel")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C077]
    s.players.p2.hand = [C062]
    startAttackFlash(s, atk.instanceId)
    const err = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(C062) })
    assert(err === null, `相手が062のアクセルを使用できる（${err ?? "ok"}）`)
    assert(s.players.p1.hand.includes(C077), "相手のアクセルでは自分の077は召喚されない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === C077), "場に出ていない")
}
{
    // 8-c: 自分の【チェンジ】（isChangeEntry）では077は誘発しない
    const s = game("077-neg-change")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CHANGE_CARD, C077]
    startAttackFlash(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: handAbilityId(CHANGE_CARD) })
    assert(err === null, `自分の【チェンジ】（ディケイドクウガ）を使用できる（${err ?? "ok"}）`)
    assert(s.players.p1.hand.includes(C077), "【チェンジ】は【アクセル】ではないため077は誘発しない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === C077), "077は場に出ていない")
}
{
    // 8-d: 【装填】＋「黄のカードしか《煌臨》で重ねられない」制限（緑のコスト5以上煌臨は不可・黄は可）
    const s = game("077-kourin-restrict")
    const braveSp = putSpirit(s, "p1", C077, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [GREEN_KOURIN_COST5, C056]
    startAttackFlash(s, braveSp.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const greenChk = kourinCheck(s, "p1", 0, braveSp.instanceId)
    assert(typeof greenChk === "string", "緑の《煌臨：コスト5以上》は黄限定制限により077に重ねられない")
    const greenErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: braveSp.instanceId })
    assert(greenErr !== null, "サーバーでも緑の煌臨カードは077に重ねられない")
    const yellowChk = kourinCheck(s, "p1", 1, braveSp.instanceId)
    assert(typeof yellowChk !== "string", "黄の煌臨カードは077に重ねられる")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 1, targetInstanceId: braveSp.instanceId })
    assert(err === null, `黄の煌臨カードを077に重ねられる（${err ?? "ok"}）`)
    assert(braveSp.cardId === C056, "077に黄の056が煌臨した")
}
{
    // 8-e: 【装填】：077の合体条件（コスト6以上）を満たす黄の《煌臨》カード（BS41-059・コスト8）を重ねると合体する（077-e3）
    const s = game("077-souten-combine")
    const braveSp = putSpirit(s, "p1", C077, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [YELLOW_KOURIN_COST8]
    startAttackFlash(s, braveSp.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const chk = kourinCheck(s, "p1", 0, braveSp.instanceId)
    assert(typeof chk !== "string", "黄・コスト8のBS41-059が077に煌臨できる")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: braveSp.instanceId })
    assert(err === null, `077にBS41-059を煌臨できる（${err ?? "ok"}）`)
    assert(braveSp.cardId === YELLOW_KOURIN_COST8 && (braveSp.braveRefs?.length ?? 0) === 1, "【装填】（077-e3）により077がBS41-059に合体した")
}

console.log("すべてのチェックに合格しました 🎉（part1940）")
