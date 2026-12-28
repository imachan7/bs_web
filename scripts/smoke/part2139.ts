// smoke パート2139（BS50 u08：F50-11・14・15・16・17 と BS50-046・053・063・093・RV013）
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
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities, nexusEffectsDisabledFor } from "../../shared/rules"
import { moveCardsPayableShared } from "../../shared/rules/payMoveCards"
import { fieldMagicCandidates, trashFieldMagic } from "../../server/src/logic/zones/fieldMagic"
import { refreshByEffectDenial } from "../../shared/rules/cantRefresh"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"

const BS50_046 = "BS50-046" // 聖刻猟兵ジェット・ベイク（白・コスト6・界渡/武装）
const BS50_053 = "BS50-053" // あずきウォッシャー（黄・コスト3・妖戒）
const BS50_063 = "BS50-063" // アマゾナイト・ゴレム（青・コスト3・天渡/造兵）
const BS50_093 = "BS50-093" // ゼフィランサスフィールド（黄・コスト5・マジック・タイプ：華）
const BS50_RV013 = "BS50-RV013" // とうせんぼウォール（黄・コスト4・マジック）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_C3 = "BS01-081" // 銀燐竜ニーズホッグ（白・コスト3・甲竜/甲獣）
const NEXUS_C3 = "BS01-098" // 燃えさかる戦場（赤・コスト3・ネクサス）
const NEXUS_C5 = "BS01-100" // ルビーの太陽（赤・コスト5・ネクサス）
const BRAVE_C3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・コスト3・ブレイヴ）
const NURIKABE = "BS50-RV006" // ヌリカベ（黄・コスト3・バニラ）
const ZOHEI = "BS50-067" // シンナバー・ゴレム（青・コスト4・造兵）
const SUMMON_TRIGGER = "BS01-011" // ドラグサウルス（赤・コスト3・召喚時効果あり）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS50_046).name === "聖刻猟兵ジェット・ベイク" && getCard(BS50_046).cost === 6, "BS50-046")
    assert(getCard(BS50_053).name === "あずきウォッシャー" && getCard(BS50_053).cost === 3, "BS50-053")
    assert(getCard(BS50_063).name === "アマゾナイト・ゴレム" && getCard(BS50_063).cost === 3, "BS50-063")
    assert(getCard(BS50_093).name === "ゼフィランサスフィールド" && getCard(BS50_093).type === "magic", "BS50-093")
    assert(getCard(BS50_RV013).name === "とうせんぼウォール" && getCard(BS50_RV013).type === "magic", "BS50-RV013")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(WHITE_C3).name === "銀燐竜ニーズホッグ" && getCard(WHITE_C3).cost === 3 && getCard(WHITE_C3).colors.includes("white"), "WHITE_C3")
    assert(getCard(NEXUS_C3).name === "燃えさかる戦場" && getCard(NEXUS_C3).type === "nexus" && getCard(NEXUS_C3).cost === 3, "NEXUS_C3")
    assert(getCard(NEXUS_C5).name === "ルビーの太陽" && getCard(NEXUS_C5).type === "nexus" && getCard(NEXUS_C5).cost === 5, "NEXUS_C5")
    assert(getCard(BRAVE_C3).name === "剣鎧竜バスター・ドラゴン" && getCard(BRAVE_C3).type === "brave", "BRAVE_C3")
    assert(getCard(NURIKABE).name === "ヌリカベ" && getCard(NURIKABE).type === "spirit", "NURIKABE")
    assert(getCard(ZOHEI).name === "シンナバー・ゴレム" && getCard(ZOHEI).family.includes("造兵"), "ZOHEI")
    assert(getCard(SUMMON_TRIGGER).type === "spirit" && getCard(SUMMON_TRIGGER).effects.some((e) => e.kind === "triggered" && e.trigger === "onSummon"), "SUMMON_TRIGGER")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterBattleFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.phase = "attack"
    s.turnPlayer = attackerPid
    s.attackStepSeq = (s.attackStepSeq ?? 0) + 1
    s.battle = {
        attackerInstanceId: attackerId,
        blockerInstanceId: null,
        directed: false,
    }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
}

console.log("=== 1. F50-11 & BS50-046: 煌臨・煌臨/アタック時・ステップに1回の起動回復 ===")
{
    // (a) e1（煌臨）＋ e2a（煌臨時：相手を手札に戻してボイドから1コア）
    const s = game("f50_11_kourin")
    const base = putSpirit(s, "p1", WHITE_C3, 2)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BS50_046]
    s.players.p1.soulCore = { zone: "reserve" }
    enterBattleFlash(s, "p2", oppAtk.instanceId)
    const kourinErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kourinErr === null, `BS50-046 煌臨成功: ${kourinErr}`)
    const jet = s.players.p1.field.spirits.find((sp) => sp.cardId === BS50_046)
    assert(jet !== undefined, "BS50-046 が場に煌臨した")
    assert(s.players.p2.hand.includes(VANILLA), "e2a 煌臨時で相手スピリットを手札に戻した")
    assert(jet!.cores === 3, `e2a 煌臨時でボイドから+1コア (2→3): ${jet!.cores}`)
    assert(oppSp.instanceId !== "" && s.players.p2.field.spirits.length === 1, "相手スピリットが1体減った")

    // (b) e2b（アタック時）：戻せる相手がいないときはコアが増えない／いるときは+1コア
    const s2 = game("f50_11_attack")
    const jet2 = putSpirit(s2, "p1", BS50_046, 2)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: jet2.instanceId })
    assert(jet2.cores === 2, `相手0体では e2b 不発でコア不変: ${jet2.cores}`)

    const s3 = game("f50_11_attack_hit")
    const jet3 = putSpirit(s3, "p1", BS50_046, 2)
    putSpirit(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: jet3.instanceId })
    assert(s3.players.p2.field.spirits.length === 0 && s3.players.p2.hand.includes(VANILLA), "e2b アタック時で相手を手札に戻した")
    assert(jet3.cores === 3, `e2b アタック時でボイドから+1コア: ${jet3.cores}`)

    // (c) e3（F50-11: activated oncePerAttackStep）：同ステップで1回のみ、次アタックステップで再び使える
    const s4 = game("f50_11_once_step")
    const jet4 = putSpirit(s4, "p1", BS50_046, 2) // Lv2
    jet4.isRested = true
    const nonFamilyWhite = putSpirit(s4, "p1", WHITE_C3, 1)
    nonFamilyWhite.isRested = true
    enterBattleFlash(s4, "p1", jet4.instanceId)
    assert(activatableAbilities(s4, "p1", jet4).some((a) => a.effectId === "BS50-046-e3"), "Lv2アタックステップフラッシュで e3 起動可能")
    const act1 = handleAction(s4, "p1", { type: "activateAbility", instanceId: jet4.instanceId, effectId: "BS50-046-e3" })
    assert(act1 === null, `e3 1回目成功: ${act1}`)
    assert(!jet4.isRested, "白・界渡のジェット・ベイクが回復")
    assert(nonFamilyWhite.isRested, "系統外の白スピリットは回復していない")

    // 同ステップで再び疲労させても2回目は使えない
    jet4.isRested = true
    s4.priorityPlayer = "p1"
    assert(!activatableAbilities(s4, "p1", jet4).some((a) => a.effectId === "BS50-046-e3"), "同ステップ内では e3 がボタンに出ない")
    const act2 = validateActivateAbility(s4, "p1", jet4.instanceId, "BS50-046-e3")
    assert(act2 !== null, `同ステップ2回目は拒否される: ${act2}`)

    // 次のアタックステップ（attackStepSeq 増加）では再び使える
    enterBattleFlash(s4, "p2", putSpirit(s4, "p2", VANILLA, 1).instanceId)
    assert(activatableAbilities(s4, "p1", jet4).some((a) => a.effectId === "BS50-046-e3"), "次のアタックステップでは再び e3 起動可能")
    const act3 = handleAction(s4, "p1", { type: "activateAbility", instanceId: jet4.instanceId, effectId: "BS50-046-e3" })
    assert(act3 === null && !jet4.isRested, "次のアタックステップで e3 が再び成功")

    // 条件外のみ：Lv1では起動不可／対象が系統外・白以外しかいないときは回復しない
    const s5 = game("f50_11_nonmatch")
    const jet5 = putSpirit(s5, "p1", BS50_046, 2)
    const badWhite = putSpirit(s5, "p1", WHITE_C3, 1)
    badWhite.isRested = true
    const badRed = putSpirit(s5, "p1", VANILLA, 1)
    badRed.isRested = true
    enterBattleFlash(s5, "p1", badRed.instanceId)
    handleAction(s5, "p1", { type: "activateAbility", instanceId: jet5.instanceId, effectId: "BS50-046-e3" })
    assert(badWhite.isRested && badRed.isRested, "系統外/白以外しか疲労していなければ誰も回復しない")
}

console.log("=== 2. F50-15 & BS50-053: マジック扱い・フラッシュ後召喚（ターン1回）・自ターン限定ネクサス無効 ===")
{
    // (a) e1 & e2：フラッシュで相手Lv1スピリットを手札に戻し、コストなしで召喚する／Lv2相手は戻せない
    const s = game("f50_15_magic")
    const oppLv1 = putSpirit(s, "p2", VANILLA, 1) // Lv1
    const oppLv2 = putSpirit(s, "p2", WHITE_C3, 2) // Lv2
    s.players.p1.hand = [BS50_053, BS50_053]
    const cast1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(cast1 === null, `BS50-053 フラッシュ使用成功: ${cast1}`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppLv2.instanceId, "Lv1のみ戻り、Lv2は残る")
    assert(s.players.p2.hand.includes(VANILLA) && oppLv1.cardId === VANILLA, "Lv1が相手手札に戻った")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS50_053), "効果発揮後に無償召喚された")

    // 同名2枚目は同ターン中に使えない（Q7957）
    const cast2 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(cast2 !== null, `同名2枚目はターン1回制限で拒否: ${cast2}`)

    // (b) e2 対話で召喚を断った場面でも、同名2枚目は使えない（Q7957）
    const sDec = game("f50_15_decline", true)
    putSpirit(sDec, "p2", VANILLA, 1)
    sDec.players.p1.hand = [BS50_053, BS50_053]
    handleAction(sDec, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(Boolean(sDec.pendingChoice?.options?.includes("トラッシュに置く")), "召喚するか確認が出る")
    handleAction(sDec, "p1", { type: "resolveChoice", option: "トラッシュに置く" })
    assert(!sDec.players.p1.field.spirits.some((sp) => sp.cardId === BS50_053), "召喚を断ったので場に出ない")
    assert(sDec.players.p1.trashCards.includes(BS50_053), "召喚を断ったのでトラッシュへ置かれた")
    const castDeclined2 = handleAction(sDec, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castDeclined2 !== null, `召喚を断っても同名2枚目は使えない（Q7957）: ${castDeclined2}`)

    // (c) e3（F50-15: nexusEffectsDisabled turn:"own"）：2条件（自ターン＆ソウルコア）＋コスト3/4絞り
    const sN = game("f50_15_nexus")
    const azuki = putSpirit(sN, "p1", BS50_053, 2) // Lv2
    sN.players.p1.soulCore = { zone: "instance", instanceId: azuki.instanceId }
    const oppNex3 = putNexus(sN, "p2", NEXUS_C3, 1) // コスト3
    const oppNex5 = putNexus(sN, "p2", NEXUS_C5, 1) // コスト5
    sN.turnPlayer = "p1"
    refreshLevelAsOverrides(sN)
    assert(nexusEffectsDisabledFor(sN, "p2", oppNex3) === true, "自ターン・Lv2・ソウルコアあり：相手コスト3ネクサスは無効")
    assert(nexusEffectsDisabledFor(sN, "p2", oppNex5) === false, "相手コスト5ネクサスは対象外")

    // 片方だけ満たす①：相手ターン（ソウルコアあり・Lv2）→ 無効にならない
    sN.turnPlayer = "p2"
    refreshLevelAsOverrides(sN)
    assert(nexusEffectsDisabledFor(sN, "p2", oppNex3) === false, "相手ターン中は無効にならない（turn:'own'）")

    // 片方だけ満たす②：自ターン・Lv2・ソウルコアなし → 無効にならない
    sN.turnPlayer = "p1"
    sN.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(sN)
    assert(nexusEffectsDisabledFor(sN, "p2", oppNex3) === false, "ソウルコアが無ければ無効にならない")

    // Lv1（自ターン・ソウルコアあり）→ 無効にならない
    azuki.cores = 1
    sN.players.p1.soulCore = { zone: "instance", instanceId: azuki.instanceId }
    refreshLevelAsOverrides(sN)
    assert(nexusEffectsDisabledFor(sN, "p2", oppNex3) === false, "Lv1では無効にならない")
}

console.log("=== 3. F50-17 & BS50-063: ブレイヴ召喚時コア獲得・ownAllBattlersHaveFamily（起動＆if） ===")
{
    // (a) e1：自ターンに自分のブレイヴ召喚で+1コア（同名ターン1回）
    const s = game("f50_17_brave")
    const golem1 = putSpirit(s, "p1", BS50_063, 1)
    const golem2 = putSpirit(s, "p1", BS50_063, 1)
    s.players.p1.hand = [BRAVE_C3, BRAVE_C3]
    const sum1 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(sum1 === null, `ブレイヴ1体目召喚成功: ${sum1}`)
    assert(golem1.cores + golem2.cores === 3, `同名ターン1回のため片方だけ+1コア (合計3): ${golem1.cores + golem2.cores}`)
    const sum2 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(sum2 === null, `ブレイヴ2体目召喚成功: ${sum2}`)
    assert(golem1.cores + golem2.cores === 3, "同ターン2体目のブレイヴ召喚では増えない")

    // (b) e2（F50-17: activated condition ownAllBattlersHaveFamily）：造兵のみ＋ネクサスありで成立、非造兵スピリットありで不成立
    const s2 = game("f50_17_act")
    const golem = putSpirit(s2, "p1", BS50_063, 3) // Lv2
    putSpirit(s2, "p1", ZOHEI, 1) // 造兵
    putNexus(s2, "p1", NEXUS_C3, 1) // 系統「造兵」を持たないネクサス（数えない）
    s2.players.p1.hand = [VANILLA, VANILLA]
    assert(activatableAbilities(s2, "p1", golem).some((a) => a.effectId === "BS50-063-e2"), "ネクサスがあっても全スピリット/アルティメットが造兵なら起動可能")
    const actErr = handleAction(s2, "p1", { type: "activateAbility", instanceId: golem.instanceId, effectId: "BS50-063-e2" })
    assert(actErr === null, `BS50-063-e2 起動成功: ${actErr}`)
    assert(golem.isRested, "疲労コストを払った")
    assert(s2.players.p1.hand.length === 2 && s2.players.p1.trashCards.length === 2, "2枚ドローして2枚破棄した")

    // 非造兵スピリットがいると起動できない
    const s3 = game("f50_17_act_fail")
    const golem3 = putSpirit(s3, "p1", BS50_063, 3) // Lv2
    putSpirit(s3, "p1", VANILLA, 1) // 非造兵
    assert(!activatableAbilities(s3, "p1", golem3).some((a) => a.effectId === "BS50-063-e2"), "非造兵スピリットがいると起動不可")
    assert(validateActivateAbility(s3, "p1", golem3.instanceId, "BS50-063-e2") !== null, "サーバーでも拒否される")

    // (c) F50-17: if 条件の ownAllBattlersHaveFamily
    const sIf = game("f50_17_if")
    putSpirit(sIf, "p1", BS50_063, 1)
    putNexus(sIf, "p1", NEXUS_C3, 1)
    const handBefore = sIf.players.p1.hand.length
    resolveAction(sIf, "p1", null, {
        type: "if",
        cond: { ownAllBattlersHaveFamily: "造兵" },
        then: { type: "draw", count: 1 },
    })
    assert(sIf.players.p1.hand.length === handBefore + 1, "if ownAllBattlersHaveFamily：造兵のみ＋ネクサスで真")
    putSpirit(sIf, "p1", VANILLA, 1)
    resolveAction(sIf, "p1", null, {
        type: "if",
        cond: { ownAllBattlersHaveFamily: "造兵" },
        then: { type: "draw", count: 1 },
    })
    assert(sIf.players.p1.hand.length === handBefore + 1, "if ownAllBattlersHaveFamily：非造兵ありで偽")
}

console.log("=== 4. F50-14 & BS50-093: フィールドマジック破棄耐性・バースト・フラッシュ ===")
{
    // (a) e1（F50-14: cardSelfImmunity zones:["fieldMagic"] from:"opponent"）
    const s = game("f50_14_immune")
    const fm = createInstance(BS50_093, s.turn, 0)
    s.players.p1.field.magics.push(fm)
    const oppDiscardAction = { type: "moveCards" as const, from: "fieldMagic" as const, side: "opponent" as const, dest: "trash" as const, count: 1 }
    // 候補側（共有・サーバーの両方）から除外される
    assert(moveCardsPayableShared(s, "p2", null, oppDiscardAction, "spirit") === false, "共有候補判定：相手の破棄対象にならない")
    assert(fieldMagicCandidates(s, "p2", oppDiscardAction).length === 0, "サーバー候補判定：相手の破棄対象にならない")
    // 実行側（moveCards・trashFieldMagic 直接）でも破棄されない
    resolveAction(s, "p2", null, oppDiscardAction)
    assert(s.players.p1.field.magics.length === 1, "相手効果の moveCards で破棄されない")
    trashFieldMagic(s, "p1", fm, "p2")
    assert(s.players.p1.field.magics.length === 1, "trashFieldMagic 直接呼び出しでも相手効果なら破棄されない")

    // 自分の効果では破棄される
    const ownDiscardAction = { type: "moveCards" as const, from: "fieldMagic" as const, dest: "trash" as const, count: 1 }
    assert(moveCardsPayableShared(s, "p1", null, ownDiscardAction, "spirit") === true, "自分の破棄効果の対象にはなる")
    resolveAction(s, "p1", null, ownDiscardAction)
    assert(s.players.p1.field.magics.length === 0 && s.players.p1.trashCards.includes(BS50_093), "自分の効果では破棄された")

    // (b) e2（バースト）：フィールドに置くを選ぶと thenPay は出ない（Q25676）
    const sB1 = game("f50_14_burst_place", true)
    placeBurst(sB1, "p2", BS50_093)
    sB1.players.p1.hand = [SUMMON_TRIGGER]
    const lowBp = putSpirit(sB1, "p1", VANILLA, 1) // BP1000 <= 10000
    handleAction(sB1, "p1", { type: "summon", handIndex: 0 })
    assert(sB1.pendingChoice?.pid === "p2", "p2 のバースト発動確認")
    handleAction(sB1, "p2", { type: "resolveChoice", option: "発動する" })
    assert(Boolean(sB1.pendingChoice?.pid === "p2" && sB1.pendingChoice.options?.includes("置く")), "フィールドに置く確認")
    handleAction(sB1, "p2", { type: "resolveChoice", option: "置く" })
    assert(sB1.pendingChoice === null, "フィールドに置いた後は thenPay 確認が出ない（Q25676）")
    assert(sB1.players.p2.field.magics.some((m) => m.cardId === BS50_093), "バースト後にフィールドへ置かれた")
    sB1.phase = "attack"
    const atkBlocked = handleAction(sB1, "p1", { type: "attack", instanceId: lowBp.instanceId })
    assert(atkBlocked !== null, `BP10000以下はアタックできない: ${atkBlocked}`)

    // (c) e2（バースト）：フィールドに置くを断る → thenPay でコストを払いフラッシュ発揮 → フィールドに置かれる
    const sB2 = game("f50_14_burst_flash", true)
    placeBurst(sB2, "p2", BS50_093)
    sB2.players.p1.hand = [SUMMON_TRIGGER]
    const notMax = putSpirit(sB2, "p1", WHITE_C3, 1) // Lv1 (最高Lv2未満)
    handleAction(sB2, "p1", { type: "summon", handIndex: 0 })
    handleAction(sB2, "p2", { type: "resolveChoice", option: "発動する" })
    handleAction(sB2, "p2", { type: "resolveChoice" }) // フィールドに置くを断る
    assert(sB2.pendingChoice?.pid === "p2", "断った後にコストを払ってフラッシュ発揮する確認が出る")
    handleAction(sB2, "p2", { type: "resolveChoice", option: sB2.pendingChoice!.options![0]! })
    if (sB2.pendingChoice?.kind === "target") {
        handleAction(sB2, "p2", { type: "resolveChoice", instanceId: notMax.instanceId })
    }
    assert(!sB2.players.p1.field.spirits.some((sp) => sp.instanceId === notMax.instanceId), "フラッシュで最高Lvではないスピリットをデッキ下に戻した")
    assert(sB2.players.p2.field.magics.some((m) => m.cardId === BS50_093), "フラッシュ解決後にフィールドへ置かれた")

    // (d) e3（フラッシュ直接）：最高Lvのスピリットしかいなければ戻らず、自身はフィールドに置かれる
    const sF = game("f50_14_flash_max")
    const maxOnly = putSpirit(sF, "p2", WHITE_C3, 2) // 最高Lv2
    sF.players.p1.hand = [BS50_093]
    const fErr = handleAction(sF, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(fErr === null, `BS50-093 フラッシュ直接使用成功: ${fErr}`)
    assert(sF.players.p2.field.spirits.some((sp) => sp.instanceId === maxOnly.instanceId), "最高Lvのスピリットは戻らない")
    assert(sF.players.p1.field.magics.some((m) => m.cardId === BS50_093), "自身はフィールドに置かれた")
}

console.log("=== 5. F50-16 & BS50-RV013: nameIs 完全一致トラッシュ回収・使用マジック除外 ===")
{
    // (a) e1（F50-16 ①: trashReturnOnNameSummoned nameIs:"ヌリカベ"）
    // 成立：「ヌリカベ」召喚でトラッシュから手札に戻る
    const s = game("f50_16_exact")
    s.players.p1.trashCards = [BS50_RV013]
    s.players.p1.hand = [NURIKABE]
    const sumOk = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(sumOk === null, `ヌリカベ召喚成功: ${sumOk}`)
    assert(s.players.p1.hand.includes(BS50_RV013) && !s.players.p1.trashCards.includes(BS50_RV013), "ヌリカベ召喚でトラッシュから手札に戻った")

    // 任意を断る場面（対話モード）
    const sDecline = game("f50_16_decline", true)
    sDecline.players.p1.trashCards = [BS50_RV013]
    sDecline.players.p1.hand = [NURIKABE]
    handleAction(sDecline, "p1", { type: "summon", handIndex: 0 })
    assert(sDecline.pendingChoice !== null && sDecline.pendingChoice.optional === true, "手札に戻すか任意確認が出る")
    handleAction(sDecline, "p1", { type: "resolveChoice" })
    assert(sDecline.players.p1.trashCards.includes(BS50_RV013) && !sDecline.players.p1.hand.includes(BS50_RV013), "断ったのでトラッシュに残った")

    // 不成立：別名のスピリット召喚では戻らない
    const sOther = game("f50_16_other")
    sOther.players.p1.trashCards = [BS50_RV013]
    sOther.players.p1.hand = [VANILLA]
    handleAction(sOther, "p1", { type: "summon", handIndex: 0 })
    assert(sOther.players.p1.trashCards.includes(BS50_RV013) && !sOther.players.p1.hand.includes(BS50_RV013), "別名スピリット召喚では戻らない")

    // (b) e2（F50-16 ②: redirectUsedMagic to:"excluded"）：ソウルコアなし使用 → 除外＋アタック不可（回復は可）
    const sM1 = game("f50_16_no_sc")
    const oppSp1 = putSpirit(sM1, "p2", VANILLA, 1)
    oppSp1.isRested = true
    sM1.players.p1.hand = [BS50_RV013]
    sM1.players.p1.soulCore = null
    const castNoSc = handleAction(sM1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castNoSc === null, `BS50-RV013 ソウルコアなし使用成功: ${castNoSc}`)
    assert(sM1.players.p1.excludedCards.includes(BS50_RV013), "使用したマジックがゲームから除外された")
    assert(!sM1.players.p1.trashCards.includes(BS50_RV013), "トラッシュには置かれていない")
    assert(refreshByEffectDenial(sM1, "p2", oppSp1, "magic") === null, "ソウルコアなしでは回復不可は付かない")
    oppSp1.isRested = false
    sM1.turnPlayer = "p2"
    sM1.phase = "attack"
    assert(handleAction(sM1, "p2", { type: "attack", instanceId: oppSp1.instanceId }) !== null, "相手スピリットはアタックできない")

    // (c) e2：ソウルコア支払いあり → 除外＋アタック不可＋回復不可
    const sM2 = game("f50_16_with_sc")
    const oppSp2 = putSpirit(sM2, "p2", VANILLA, 1)
    oppSp2.isRested = true
    sM2.players.p1.hand = [BS50_RV013]
    sM2.players.p1.soulCore = { zone: "reserve" }
    const castSc = handleAction(sM2, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(castSc === null, `BS50-RV013 ソウルコアあり使用成功: ${castSc}`)
    assert(sM2.players.p1.excludedCards.includes(BS50_RV013) && !sM2.players.p1.trashCards.includes(BS50_RV013), "除外されトラッシュには行かない")
    assert(refreshByEffectDenial(sM2, "p2", oppSp2, "magic") !== null, "ソウルコア支払いありでは回復できない")
}

console.log("すべてのチェックに合格しました 🎉（part2139）")
