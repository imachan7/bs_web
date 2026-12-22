// smoke パート1480（PROMO15 u02：F3 simultaneous の refresh メンバー／F4 swapOpponentCores の対象種別とソウルコア追従）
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
import { soulCoreOnInstance } from "../../server/src/logic/soulCore"

const SHIROHAGANE = "P15-10" // 裏・忍将軍シロハガネ（緑・スピリット・コスト7・Sバースト）
const FURIN = "P15-12" // ハロウィン・フーリン（黄・スピリット・コスト2・magicAs）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3=1コア）
const KIDO_ALL = "BS32-008" // 闘武龍チョウゲン（赤・コスト6・Lv1【起導：全色】アタック時）
const MAGIC_IMMUNE = "BS02-062" // ポークン（黄・コスト4・Lv2で漂精は相手のマジックの効果を受けない）
const SPIRIT_IMMUNE = "PX17" // 白亜元帥レイ・ザウラー（白・コスト7・Lv1で相手のスピリットの効果を受けない）
const CORES_LOCKED = "X007" // 天地神龍ガイ・アスラ（赤・コスト8・Lv1でコアを取り除けない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHIROHAGANE).name === "裏・忍将軍シロハガネ" && getCard(SHIROHAGANE).type === "spirit", "P15-10 は裏・忍将軍シロハガネ")
    assert(getCard(FURIN).name === "ハロウィン・フーリン" && getCard(FURIN).type === "spirit", "P15-12 はハロウィン・フーリン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA はロクケラトプス")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULT はアルティメット・ドラグサウルス")
    assert(getCard(KIDO_ALL).name === "闘武龍チョウゲン" && getCard(KIDO_ALL).type === "spirit", "KIDO_ALL は闘武龍チョウゲン")
    assert(getCard(MAGIC_IMMUNE).name === "ポークン" && getCard(MAGIC_IMMUNE).type === "spirit", "MAGIC_IMMUNE はポークン")
    assert(getCard(SPIRIT_IMMUNE).name === "白亜元帥レイ・ザウラー" && getCard(SPIRIT_IMMUNE).type === "spirit", "SPIRIT_IMMUNE は白亜元帥レイ・ザウラー")
    assert(getCard(CORES_LOCKED).name === "天地神龍ガイ・アスラ" && getCard(CORES_LOCKED).type === "spirit", "CORES_LOCKED は天地神龍ガイ・アスラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1. F3 動く場面: 起導発動で相手アルティメット疲労＋バトル外スピリット回復＋無償召喚（ソウルコアあり） ===")
{
    const s = game("f3-kido-ok")
    const attacker = putSpirit(s, "p1", KIDO_ALL, 1)
    setSoulCoreOn(s, "p1", attacker)
    const allyRested = putSpirit(s, "p1", VANILLA, 1, true)
    const enemyUlt = putUltimate(s, "p2", ULT, 1, false)
    placeBurst(s, "p1", SHIROHAGANE)
    handleAction(s, "p1", { type: "nextPhase" }) // main -> attack
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(s.players.p1.soulCore?.zone === "trash", "起導でソウルコアがトラッシュへ置かれる")
    assert(enemyUlt.isRested === true, "相手のアルティメットが疲労している")
    assert(allyRested.isRested === false, "バトルしていない自分のスピリットが回復している")
    assert(attacker.isRested === true, "バトル中のアタッカー自身は回復しない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHIROHAGANE), "裏・忍将軍シロハガネが無償召喚されている")
}

console.log("=== 2. F3 動かない場面①: 通常バースト発動時は回復せず召喚のみ ===")
{
    const s = game("f3-normal-burst")
    const victim = putSpirit(s, "p1", VANILLA, 1, false)
    const allyRested = putSpirit(s, "p1", VANILLA, 1, true)
    const enemyUlt = putUltimate(s, "p2", ULT, 1, false)
    placeBurst(s, "p1", SHIROHAGANE)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, victim.instanceId, ["red"], "magic")
    assert(enemyUlt.isRested === true, "相手のアルティメットが疲労している")
    assert(allyRested.isRested === true, "起導ではないためバトル外の自分スピリットは回復しない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHIROHAGANE), "通常バーストでも無償召喚される（Q17946）")
}

console.log("=== 3. F3 動かない場面②: バトル中の自分スピリットしかいなければ回復しない ===")
{
    const s = game("f3-battling-excluded")
    const attacker = putSpirit(s, "p1", KIDO_ALL, 1)
    setSoulCoreOn(s, "p1", attacker)
    const enemyUlt = putUltimate(s, "p2", ULT, 1, false)
    placeBurst(s, "p1", SHIROHAGANE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(enemyUlt.isRested === true, "相手のアルティメットが疲労している")
    assert(attacker.isRested === true, "バトル中のアタッカーは回復対象にならない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHIROHAGANE), "裏・忍将軍シロハガネが無償召喚されている")
}

console.log("=== 4. F4 動く場面: 相手スピリット(ソウルコア1)と相手アルティメット(コア1)でソウルコアが入れ替わる（Q17955） ===")
{
    const s = game("f4-swap-ult-soul")
    s.players.p1.hand = [FURIN]
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    setSoulCoreOn(s, "p2", oppSp)
    const oppUlt = putUltimate(s, "p2", ULT, 1)
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ハロウィン・フーリンをフラッシュ使用できる（実際: ${err ?? "ok"}）`)
    assert(oppSp.cores === 1 && oppUlt.cores === 1, "コア数はどちらも1個のまま")
    assert(!soulCoreOnInstance(s.players.p2, oppSp.instanceId) && soulCoreOnInstance(s.players.p2, oppUlt.instanceId), "ソウルコアがスピリットからアルティメットへ移っている")
}

console.log("=== 5. F4 動かない場面①: コア取り除き不可（全止め）では同数でも入れ替わらない（Q17956） ===")
{
    const s = game("f4-cores-protected")
    s.players.p1.hand = [FURIN]
    const locked = putSpirit(s, "p2", CORES_LOCKED, 1)
    setSoulCoreOn(s, "p2", locked)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `対象に取ることは防がないため使用自体はできる（実際: ${err ?? "ok"}）`)
    assert(soulCoreOnInstance(s.players.p2, locked.instanceId) && !soulCoreOnInstance(s.players.p2, oppSp.instanceId), "全止め保護により同数でもソウルコアは入れ替わらない")
}

console.log("=== 6. F4 動かない場面②: マジック耐性・スピリット耐性は対象外（Q17953） ===")
{
    const s = game("f4-immune")
    s.players.p1.hand = [FURIN]
    putSpirit(s, "p2", MAGIC_IMMUNE, 3) // Lv2: 漂精は相手のマジックの効果を受けない
    putSpirit(s, "p2", SPIRIT_IMMUNE, 1) // Lv1: 相手のスピリットの効果を受けない
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "マジック耐性・スピリット耐性しかいなければ対象が0体で使用できない")
}

console.log("=== 7. F4 動かない場面③: 相手1体なら使えるが何も起きず、0体なら使用不可（2026-12-16 確認） ===")
{
    const s1 = game("f4-one-target")
    s1.players.p1.hand = [FURIN]
    const oppUlt = putUltimate(s1, "p2", ULT, 2)
    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err1 === null, `相手が1体しかいなくても使用できる（実際: ${err1 ?? "ok"}）`)
    assert(oppUlt.cores === 2 && s1.players.p1.hand.length === 0, "入れ替える相手がいないので何も起きずカードは使用される")

    const s0 = game("f4-zero-target")
    s0.players.p1.hand = [FURIN]
    const err0 = handleAction(s0, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err0 !== null, "相手が0体なら対象が無く使用できない")
}

console.log("すべてのチェックに合格しました 🎉（part1480）")
