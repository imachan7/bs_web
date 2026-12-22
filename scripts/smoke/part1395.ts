// smoke パート1395（BS32 u06：F11 自身バウンス起動コスト・F12 ownFieldOnlySymbolColor・F13 ownCoresTotalAtLeast+anySpiritExhausted同時破壊・027-1 returnToBurst.optional・X03-1 起導判定）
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
import { activatableAbilities, ownFieldOnlySymbolColor } from "../../shared/rules"
import { coreStepBonusFor } from "../../server/src/logic/EffectModules"

const TOKIZANE = "BS32-027" // 風魔上忍トキザネ（緑・Lv1:1/Lv2:3/Lv3:5・起導+自身手札戻し回復）
const SHINOBIOU = "BS32-X03" // 風魔頭首シノビオウ（緑・Sバースト・起導追加効果）
const JIAS = "BS32-XX01" // 六絶神 豊穣のジアス（緑・Lv1:1/Lv2:4/Lv3:7・F12+F13）
const CANT_BOUNCE = "BS16-012" // 紫・自分のアタックステップ中 cantBounce
const ARMOR_GREEN = "BS02-045" // 白・Lv2【装甲：赤/紫/緑】
const ULT_RED = "BS24-058" // 赤・アルティメット（究極シンボル持ち）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const VANILLA_GREEN = "BS32-025" // 異牙忍カンガル（緑・スピリット・コスト5・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TOKIZANE).name === "風魔上忍トキザネ", "TOKIZANEは風魔上忍トキザネ")
    assert(getCard(SHINOBIOU).name === "風魔頭首シノビオウ", "SHINOBIOUは風魔頭首シノビオウ")
    assert(getCard(JIAS).name === "六絶神 豊穣のジアス", "JIASは六絶神 豊穣のジアス")
    assert(getCard(CANT_BOUNCE).effects.some((e) => e.kind === "globalConstraint" && e.constraint.type === "cantBounce"), "CANT_BOUNCEはcantBounce持ち")
    assert(getCard(ARMOR_GREEN).effects.some((e) => e.kind === "keyword" && e.keyword === "armor" && e.colors?.includes("green")), "ARMOR_GREENは装甲：緑持ち")
    assert(getCard(ULT_RED).type === "ultimate" && getCard(ULT_RED).symbol.includes("ultimate"), "ULT_REDは究極シンボル持ちアルティメット")
    assert(getCard(VANILLA_RED).type === "spirit" && getCard(VANILLA_RED).symbol.includes("red"), "VANILLA_REDは赤スピリット")
    assert(getCard(VANILLA_GREEN).type === "spirit" && getCard(VANILLA_GREEN).symbol.includes("green"), "VANILLA_GREENは緑スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_RED)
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

function enterBattleFlash(s: GameState, attackerPid: PlayerId, attackerId: string, priorityPid: PlayerId): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言成功 (${err ?? ""})`)
    s.isFlashTiming = true
    s.priorityPlayer = priorityPid
}

console.log("=== 1. F11（027-2）: 動く（自身手札戻し＋他スピリット回復） ===")
{
    const s = game("u06-f11-ok")
    const tok = putSpirit(s, "p1", TOKIZANE, 3) // Lv2
    s.players.p1.soulCore = { zone: "instance", instanceId: tok.instanceId }
    const ally = putSpirit(s, "p1", VANILLA_GREEN, 1)
    ally.isRested = true
    const oppAtk = putSpirit(s, "p2", VANILLA_RED, 1)
    enterBattleFlash(s, "p2", oppAtk.instanceId, "p1")

    const acts = activatableAbilities(s, "p1", tok)
    assert(acts.some((a) => a.effectId === "BS32-027-e2"), "F11: 起動ボタンが出る")

    const r = handleAction(s, "p1", { type: "activateAbility", instanceId: tok.instanceId, effectId: "BS32-027-e2" })
    assert(r === null, `F11: 起動成功 (${r ?? ""})`)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === tok.instanceId), "F11: トキザネが場を離れた")
    assert(s.players.p1.hand.includes(TOKIZANE), "F11: トキザネが手札に戻った")
    const scZone: string | undefined = s.players.p1.soulCore?.zone
    assert(scZone === "reserve", "F11: ソウルコアがリザーブへ戻った")
    assert(!(ally as { isRested: boolean }).isRested, "F11: 他の自分のスピリットが回復した")
}

console.log("=== 2. F11（027-2）: 動かない（自分のスピリットがトキザネだけ／cantBounce 中） ===")
{
    // 自分のスピリットがトキザネだけ
    const s1 = game("u06-f11-alone")
    const tok = putSpirit(s1, "p1", TOKIZANE, 3)
    const oppAtk = putSpirit(s1, "p2", VANILLA_RED, 1)
    enterBattleFlash(s1, "p2", oppAtk.instanceId, "p1")

    const acts1 = activatableAbilities(s1, "p1", tok)
    assert(!acts1.some((a) => a.effectId === "BS32-027-e2"), "F11: 単独では起動ボタンが出ない")
    const r1 = handleAction(s1, "p1", { type: "activateAbility", instanceId: tok.instanceId, effectId: "BS32-027-e2" })
    assert(r1 !== null, "F11: 単独ではサーバーも起動を拒否する")

    // cantBounce が効いているとき
    const s2 = game("u06-f11-cantbounce")
    const tok2 = putSpirit(s2, "p1", TOKIZANE, 3)
    const ally2 = putSpirit(s2, "p1", VANILLA_GREEN, 1)
    ally2.isRested = true
    const oppAtk2 = putSpirit(s2, "p2", CANT_BOUNCE, 1) // p2 のアタックステップ中 cantBounce
    enterBattleFlash(s2, "p2", oppAtk2.instanceId, "p1")

    const acts2 = activatableAbilities(s2, "p1", tok2)
    assert(!acts2.some((a) => a.effectId === "BS32-027-e2"), "F11: cantBounce中は起動ボタンが出ない")
    const r2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: tok2.instanceId, effectId: "BS32-027-e2" })
    assert(r2 !== null, "F11: cantBounce中はサーバーも起動を拒否する")
}

console.log("=== 3. F12（XX01-1）: 動く／動かない（Q5481〜Q5483・シンボル喪失・シンボル色変更） ===")
{
    const s = game("u06-f12")
    const j1 = putSpirit(s, "p1", JIAS, 1)
    putSpirit(s, "p1", JIAS, 1)
    assert(ownFieldOnlySymbolColor(s, "p1", "green"), "F12: 緑シンボルのみなら true")
    assert(coreStepBonusFor(s, "p1") === 6, "F12: ジアス2体で+6（Q5483：通常1と合わせ7個）")

    // Q5481: 緑スピリットが赤としても扱う
    j1.timedColors = ["red"]
    assert(!ownFieldOnlySymbolColor(s, "p1", "green"), "F12(Q5481): 赤としても扱うシンボルがあれば false")
    assert(coreStepBonusFor(s, "p1") === 0, "F12(Q5481): ボーナス0")
    j1.timedColors = []

    // Q5482: 究極シンボルを持つ自分のアルティメットがいる
    const ult = putUltimate(s, "p1", ULT_RED, 1)
    assert(!ownFieldOnlySymbolColor(s, "p1", "green"), "F12(Q5482): 究極シンボルがあれば false")
    assert(coreStepBonusFor(s, "p1") === 0, "F12(Q5482): ボーナス0")
    s.players.p1.field.ultimates = s.players.p1.field.ultimates.filter((u) => u.instanceId !== ult.instanceId)

    // シンボルを失った他色スピリットは妨げにならない
    const redSp = putSpirit(s, "p1", VANILLA_RED, 1)
    assert(!ownFieldOnlySymbolColor(s, "p1", "green"), "F12: 赤シンボルがあると false")
    redSp.timedSymbolLoss = ["red"]
    assert(ownFieldOnlySymbolColor(s, "p1", "green"), "F12: 赤シンボルを失えば緑のみになり true")
    assert(coreStepBonusFor(s, "p1") === 6, "F12: 赤シンボル喪失で+6が戻る")

    // シンボルの色を変えた個体（赤→緑なら true、緑→赤なら false）
    delete redSp.timedSymbolLoss
    redSp.timedSymbolsOverride = ["green"]
    assert(ownFieldOnlySymbolColor(s, "p1", "green"), "F12: 赤のシンボルを緑に変えれば true")
    j1.timedSymbolsOverride = ["red"]
    assert(!ownFieldOnlySymbolColor(s, "p1", "green"), "F12: 緑のシンボルを赤に変えられると false")
}

console.log("=== 4. F13（XX01-2）: 動く（コア30個ちょうどでスピリット＋アルティメット同時破壊） ===")
{
    const s = game("u06-f13-ok")
    const jias = putSpirit(s, "p1", JIAS, 7) // Lv3 (7コア)
    s.players.p1.reserve = 13 // ソウルコア1個含む
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.trashCores = 10 // 合計 7 + 13 + 10 = 30個ちょうど
    const oppSp = putSpirit(s, "p2", VANILLA_RED, 1)
    const oppUlt = putUltimate(s, "p2", ULT_RED, 1)

    resolveAction(s, "p1", jias, { type: "exhaust", count: 2, filter: { kinds: ["spirit", "ultimate"] } }, undefined, getCard(JIAS).colors, getCard(JIAS).type)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "F13: 相手スピリットが破壊された")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "F13: 相手アルティメットも同時に破壊された")
}

console.log("=== 5. F13（XX01-2）: 既疲労相手は破壊しない／装甲：緑には防がれる ===")
{
    // 1つの効果で既疲労1体＋回復状態1体を選んだとき、新しく疲労した方だけ破壊される
    const s1 = game("u06-f13-already-rested")
    const jias1 = putSpirit(s1, "p1", JIAS, 7)
    s1.players.p1.reserve = 23
    s1.players.p1.trashCores = 0 // 合計30
    const alreadyRested = putSpirit(s1, "p2", VANILLA_RED, 1)
    alreadyRested.isRested = true
    const fresh = putSpirit(s1, "p2", VANILLA_RED, 1)

    resolveAction(s1, "p1", jias1, { type: "exhaust", count: 0, all: true }, undefined, getCard(JIAS).colors, getCard(JIAS).type)
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === alreadyRested.instanceId), "F13: もともと疲労していた相手は破壊されない")
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === fresh.instanceId), "F13: 新しく疲労した相手だけ破壊される")

    // 装甲：緑を持つ相手は白の効果で疲労させてもジアス（緑）では破壊されない
    const s2 = game("u06-f13-armor")
    putSpirit(s2, "p1", JIAS, 7)
    const whiteSrc = putSpirit(s2, "p1", "BS32-028", 1) // 白スピリット発生源
    s2.players.p1.reserve = 22
    s2.players.p1.trashCores = 0 // 合計30
    const armored = putSpirit(s2, "p2", ARMOR_GREEN, 4) // Lv2【装甲：赤/紫/緑】
    const normal = putSpirit(s2, "p2", VANILLA_RED, 1)

    resolveAction(s2, "p1", whiteSrc, { type: "exhaust", count: 0, all: true }, undefined, getCard("BS32-028").colors, getCard("BS32-028").type)
    assert(armored.isRested, "F13(装甲): 白の効果で疲労はする")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === armored.instanceId), "F13(装甲): 装甲：緑によりジアスの破壊は防がれる")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === normal.instanceId), "F13(装甲): 装甲の無いもう1体は破壊される")
}

console.log("=== 6. F13（XX01-2）: 動かない（コア29個以下・Lv2・バトル疲労） ===")
{
    // コア29個
    const s1 = game("u06-f13-29")
    const j1 = putSpirit(s1, "p1", JIAS, 7)
    s1.players.p1.reserve = 22
    s1.players.p1.trashCores = 0 // 合計29
    const opp1 = putSpirit(s1, "p2", VANILLA_RED, 1)
    resolveAction(s1, "p1", j1, { type: "exhaust", count: 1 }, undefined, getCard(JIAS).colors, getCard(JIAS).type)
    assert(opp1.isRested && s1.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "F13: コア29個では破壊されない")

    // Lv2（コア30個以上）
    const s2 = game("u06-f13-lv2")
    const j2 = putSpirit(s2, "p1", JIAS, 4) // Lv2
    s2.players.p1.reserve = 26
    s2.players.p1.trashCores = 0 // 合計30
    const opp2 = putSpirit(s2, "p2", VANILLA_RED, 1)
    resolveAction(s2, "p1", j2, { type: "exhaust", count: 1 }, undefined, getCard(JIAS).colors, getCard(JIAS).type)
    assert(opp2.isRested && s2.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "F13: Lv2では破壊されない")

    // バトル（アタック）による疲労
    const s3 = game("u06-f13-battle")
    putSpirit(s3, "p1", JIAS, 7)
    s3.players.p1.reserve = 23
    s3.players.p1.trashCores = 0 // 合計30
    const opp3 = putSpirit(s3, "p2", VANILLA_RED, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    const atk = handleAction(s3, "p2", { type: "attack", instanceId: opp3.instanceId })
    assert(atk === null, "F13: 相手のアタック成功")
    assert(opp3.isRested && s3.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "F13: バトル疲労では破壊されない")
}

console.log("=== 7. 027-1（起導＋returnToBurst.optional）＆ X03-1（起導時追加効果） ===")
{
    // 起導発動→X03追加効果（デッキ下戻し）→召喚→027-1 後半の任意セット（対話でキャンセル可＆同ターン既セットでも可）
    const s = game("u06-kido-x03", true)
    const tok = putSpirit(s, "p1", TOKIZANE, 2) // 消滅しない（コア2うちソウルコア1）
    s.players.p1.soulCore = { zone: "instance", instanceId: tok.instanceId }
    placeBurst(s, "p1", SHINOBIOU)
    s.players.p1.burstSetThisTurn = true // Q5405：同ターン既にバーストをセット済み
    putSpirit(s, "p2", VANILLA_RED, 1)
    putSpirit(s, "p2", VANILLA_RED, 1)
    const oppDeckBefore = s.players.p2.deck.length

    s.turnPlayer = "p1"
    s.phase = "attack"
    const atk = handleAction(s, "p1", { type: "attack", instanceId: tok.instanceId })
    assert(atk === null, `起導アタック成功 (${atk ?? ""})`)
    // 起導の確認に「はい」
    const kidoChoice = s.pendingChoice
    assert(kidoChoice?.kind === "option", "起導の確認待ちが出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: kidoChoice?.options?.[0] ?? "" }) === null, "起導を承認")
    // X03-1 は相手2体しかいないので疲労・デッキ下・召喚まで進み、027-1 後半の returnToBurst(optional:true) で選択待ちになる
    // （途中に維持コア選択や順番選択があれば自動で進める）
    let guard = 0
    while (s.pendingChoice && !(s.pendingChoice.kind === "target" && s.pendingChoice.optional === true) && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "target") handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "option") handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else break
    }
    assert(s.players.p2.field.spirits.length === 0, "X03-1(起導): 相手スピリット2体がデッキ下に戻った")
    assert(s.players.p2.deck.length === oppDeckBefore + 2, "X03-1(起導): 相手デッキが2枚増えた")
    const summonedX03 = s.players.p1.field.spirits.find((x) => x.cardId === SHINOBIOU)
    assert(summonedX03 !== undefined, "X03-1(起導): シノビオウが召喚された")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true && s.pendingChoice.candidates.length === 1, "027-1: 候補1体でも任意選択（キャンセル可）が出る")

    // セットを選ぶ（Q5405: burstSetThisTurn=true でもセットできる）
    if (summonedX03) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: summonedX03.instanceId }) === null, "027-1: バーストとしてセット成功")
        assert(s.players.p1.burstSet && s.players.p1.burst === SHINOBIOU, "027-1: シノビオウがバーストエリアにセットされた")
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === summonedX03.instanceId), "027-1: 場から離れた")
    }

    // キャンセルを選べることも確認（別盤面）
    const sCancel = game("u06-kido-cancel", true)
    const tokC = putSpirit(sCancel, "p1", TOKIZANE, 2)
    sCancel.players.p1.soulCore = { zone: "instance", instanceId: tokC.instanceId }
    placeBurst(sCancel, "p1", SHINOBIOU)
    sCancel.turnPlayer = "p1"
    sCancel.phase = "attack"
    handleAction(sCancel, "p1", { type: "attack", instanceId: tokC.instanceId })
    if (sCancel.pendingChoice?.kind === "option") {
        handleAction(sCancel, "p1", { type: "resolveChoice", option: sCancel.pendingChoice.options?.[0] ?? "" })
    }
    let guardC = 0
    while (sCancel.pendingChoice && !(sCancel.pendingChoice.kind === "target" && sCancel.pendingChoice.optional === true) && guardC++ < 10) {
        const pc = sCancel.pendingChoice
        if (pc.kind === "target") handleAction(sCancel, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "option") handleAction(sCancel, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else break
    }
    assert(sCancel.pendingChoice?.kind === "target" && sCancel.pendingChoice.optional === true, "027-1(キャンセル): 任意選択が出る")
    assert(handleAction(sCancel, "p1", { type: "resolveChoice" }) === null, "027-1(キャンセル): セットしないを選択できる")
    assert(!sCancel.players.p1.burstSet, "027-1(キャンセル): バーストはセットされない")
    assert(sCancel.players.p1.field.spirits.some((x) => x.cardId === SHINOBIOU), "027-1(キャンセル): シノビオウは場に残る")

    // 消滅しながら起導した場合は後半不発（Q952）
    const sVanish = game("u06-kido-vanish", false)
    const tokV = putSpirit(sVanish, "p1", TOKIZANE, 1) // ソウルコア1個のみ→消滅
    sVanish.players.p1.soulCore = { zone: "instance", instanceId: tokV.instanceId }
    placeBurst(sVanish, "p1", SHINOBIOU)
    sVanish.turnPlayer = "p1"
    sVanish.phase = "attack"
    handleAction(sVanish, "p1", { type: "attack", instanceId: tokV.instanceId })
    assert(!sVanish.players.p1.field.spirits.some((x) => x.instanceId === tokV.instanceId), "027-1(Q952): トキザネは消滅")
    assert(sVanish.players.p1.field.spirits.some((x) => x.cardId === SHINOBIOU), "027-1(Q952): バースト発動＋召喚は起き、後半セットは不発で場に残る")
    assert(!sVanish.players.p1.burstSet, "027-1(Q952): バースト再セットは起きない")

    // X03-1 を通常条件（ライフ減少）で発動した場合はデッキ下戻しが起きない
    const sNormal = game("u06-x03-normal", false)
    placeBurst(sNormal, "p1", SHINOBIOU)
    const oppN1 = putSpirit(sNormal, "p2", VANILLA_RED, 1)
    const oppN2 = putSpirit(sNormal, "p2", VANILLA_RED, 1)
    const deckBefore = sNormal.players.p2.deck.length
    resolveAction(sNormal, "p2", oppN1, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(oppN1.isRested && oppN2.isRested, "X03-1(通常): 相手2体は疲労する")
    assert(sNormal.players.p2.field.spirits.length === 2 && sNormal.players.p2.deck.length === deckBefore, "X03-1(通常): デッキ下戻しは起きない")
    assert(sNormal.players.p1.field.spirits.some((x) => x.cardId === SHINOBIOU), "X03-1(通常): 召喚は起きる")
}

console.log("すべてのチェックに合格しました 🎉（part1395）")
