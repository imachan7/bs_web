// smoke パート1380（BS31 u18：magicFreeGrant の selfHasSoulCore / allMagicHand / oncePerStep・Q5343 と moveSoulCore.fromFilter）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MUSHAEL = "BS31-055" // 戦国天使ムシャエル（黄・スピリット・系統：天霊・戦姫）
const KASHANEKO = "BS31-056" // カシャネコ（黄・スピリット・系統：家臣・妖戒）
const NAYUTA = "BS31-X05" // 戦国姫 那由多（黄・スピリット・系統：楽族・戦姫）
const FLASH_MAGIC = "BS01-118" // コールオブロスト（赤・コスト4・フラッシュBP+2000）
const MAIN_ONLY_MAGIC = "SD06-013" // 双翼乱舞（赤・コスト4・flash:false・メインのみ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・非戦姫）
const HIGH_BP = "BS01-X01" // 龍皇ジークフリード（赤・コア3＝Lv2 BP6000）
const ULTIMATE_SHINSEI = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・系統：新生・爬獣）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MUSHAEL).name === "戦国天使ムシャエル" && getCard(MUSHAEL).family.includes("戦姫"), "MUSHAELは戦国天使ムシャエル（戦姫）")
    assert(getCard(KASHANEKO).name === "カシャネコ" && getCard(KASHANEKO).family.includes("妖戒"), "KASHANEKOはカシャネコ（妖戒）")
    assert(getCard(NAYUTA).name === "戦国姫 那由多" && getCard(NAYUTA).family.includes("戦姫"), "NAYUTAは戦国姫 那由多（戦姫）")
    assert(getCard(FLASH_MAGIC).type === "magic" && getCard(FLASH_MAGIC).flash === true, "FLASH_MAGICはフラッシュ可能マジック")
    assert(getCard(MAIN_ONLY_MAGIC).type === "magic" && getCard(MAIN_ONLY_MAGIC).flash === false, "MAIN_ONLY_MAGICはメイン専用マジック")
    assert(getCard(ULTIMATE_SHINSEI).type === "ultimate" && getCard(ULTIMATE_SHINSEI).family.includes("新生"), "ULTIMATE_SHINSEIは新生アルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s, { zone: "reserve" })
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeSoulCoreOn(s: GameState, pid: PlayerId, instanceId: string): void {
    s.players[pid].soulCore = { zone: "instance", instanceId }
}

console.log("=== 1. X05-2: magicFreeGrant（selfHasSoulCore / allMagicHand / oncePerStep / Q5343） ===")
{
    const s = game("u18-x05-main")
    const nayuta = putSpirit(s, "p1", NAYUTA, 2) // Lv2
    placeSoulCoreOn(s, "p1", nayuta.instanceId)
    s.players.p1.reserve = 0
    s.players.p1.hand = [MAIN_ONLY_MAGIC, FLASH_MAGIC, FLASH_MAGIC]
    s.players.p1.tegamoto = [FLASH_MAGIC]

    // メインステップでは無償化されない
    assert(effectiveCost(s, "p1", getCard(FLASH_MAGIC)) > 0, "メインステップ中は無償化されない")

    // アタックステップへ移行し、アタック→相手フラッシュパス→p1フラッシュへ
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(handleAction(s, "p1", { type: "attack", instanceId: nayuta.instanceId }) === null, "那由多でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がフラッシュパス")

    // 1a. 手元(tegamoto)・トラッシュのマジックは allMagicHand の対象外（コスト0にならず、リザーブ0では使用不可）
    assert(effectiveCost(s, "p1", getCard(FLASH_MAGIC), false, [], false, false) > 0, "手元のマジックはallMagicHandで無償化されない")
    assert(effectiveCost(s, "p1", getCard(FLASH_MAGIC), false, [], false, true, false, "trash") > 0, "トラッシュから使うマジックはallMagicHandで無償化されない")
    const errTegamoto = handleAction(s, "p1", { type: "castMagic", handIndex: 0, fromTegamoto: true, targetInstanceId: nayuta.instanceId })
    assert(errTegamoto !== null, "リザーブ0では手元のマジックを無償使用できない")

    // 1b. Q5343: メイン専用マジックはフラッシュタイミングで使用不可（無償枠も消費しない）
    const errMainOnly = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(errMainOnly !== null, "Q5343: メイン専用マジックはフラッシュタイミングで使用できない")
    assert((s.oncePerStepMagicFreeUsed?.length ?? 0) === 0, "使用失敗ではoncePerStep枠を消費しない")

    // 1c. 手札の1枚目フラッシュマジックは色不問でコスト0使用できる
    assert(effectiveCost(s, "p1", getCard(FLASH_MAGIC)) === 0, "手札の赤フラッシュマジックがコスト0になる")
    const errCast1 = handleAction(s, "p1", { type: "castMagic", handIndex: 1, targetInstanceId: nayuta.instanceId })
    assert(errCast1 === null, `手札1枚目の無償使用が成功する（err=${errCast1}）`)
    assert(s.oncePerStepMagicFreeUsed?.includes(nayuta.instanceId) === true, "oncePerStepMagicFreeUsedに那由多が記録される")

    // 1d. 同じアタックステップ中の2枚目は無償化されない（oncePerStep）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2が再度フラッシュパス")
    assert(effectiveCost(s, "p1", getCard(FLASH_MAGIC)) > 0, "同じアタックステップ内の2枚目はコスト0にならない")
    const errCast2 = handleAction(s, "p1", { type: "castMagic", handIndex: 1, targetInstanceId: nayuta.instanceId })
    assert(errCast2 !== null, "リザーブ0では同じステップ内の2枚目を無償使用できない")

    // 1e. ステップ遷移（相手のアタックステップ）で oncePerStep がリセットされ、相手のアタックステップでも無償使用できる
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1がフラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2がライフで受ける")
    endTurn(s)
    assert(s.oncePerStepMagicFreeUsed === undefined, "ターン終了・ステップ遷移でoncePerStepMagicFreeUsedがクリアされる")
    assert(s.turnPlayer === "p2", "p2のターンに移行")
    const oppAttacker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 0
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2がアタックステップへ移行")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAttacker.instanceId }) === null, "p2がアタック")
    assert(effectiveCost(s, "p1", getCard(FLASH_MAGIC)) === 0, "相手のアタックステップで再び無償化される")
    const errOppStep = handleAction(s, "p1", { type: "castMagic", handIndex: 1, targetInstanceId: nayuta.instanceId })
    assert(errOppStep === null, `相手のアタックステップで手札マジックを無償使用できる（err=${errOppStep}）`)
}

console.log("=== 2. X05-2: selfHasSoulCore が無いときは無償化されない ===")
{
    const s = game("u18-x05-no-sc")
    putSpirit(s, "p1", NAYUTA, 2) // Lv2、ただしソウルコアはリザーブ
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [FLASH_MAGIC]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(effectiveCost(s, "p1", getCard(FLASH_MAGIC)) > 0, "那由多にソウルコアが無ければ無償化されない")
}

console.log("=== 3. 055-2: moveSoulCore.fromFilter（戦姫スピリットのみ可、非戦姫・アルティメット不可） ===")
{
    // 3a. 効く：戦姫スピリット上のソウルコアをトラッシュへ置いて相手スピリットを BP-5000
    const s = game("u18-055-ok")
    const mushael = putSpirit(s, "p1", MUSHAEL, 3) // Lv3
    const senki = putSpirit(s, "p1", NAYUTA, 2) // 戦姫スピリット
    placeSoulCoreOn(s, "p1", senki.instanceId)
    const enemy = putSpirit(s, "p2", HIGH_BP, 3) // Lv2 BP6000
    assert(effectiveBp(s, "p2", enemy) === 6000, "起動前の相手BPは6000")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mushael.instanceId }) === null, "ムシャエルでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がフラッシュパス")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: mushael.instanceId, effectId: "BS31-055-e2" })
    assert(err === null, `戦姫スピリットのソウルコアで055-2起動成功（err=${err}）`)
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュへ移動した")
    assert(effectiveBp(s, "p2", enemy) === 1000, `相手スピリットがBP-5000された（got ${effectiveBp(s, "p2", enemy)}）`)
}

{
    // 3b. 効かない：非戦姫スピリット上のソウルコアでは起動不可
    const s = game("u18-055-non-senki")
    const mushael = putSpirit(s, "p1", MUSHAEL, 3) // Lv3
    const nonSenki = putSpirit(s, "p1", VANILLA, 2) // 非戦姫
    placeSoulCoreOn(s, "p1", nonSenki.instanceId)
    const enemy = putSpirit(s, "p2", HIGH_BP, 3) // Lv2 BP6000
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mushael.instanceId }) === null, "ムシャエルでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がフラッシュパス")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: mushael.instanceId, effectId: "BS31-055-e2" })
    assert(err !== null, "非戦姫スピリットのソウルコアでは055-2を起動できない")
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === nonSenki.instanceId, "ソウルコアは移動しない")
    assert(effectiveBp(s, "p2", enemy) === 6000, "相手スピリットのBPは変化しない")
}

{
    // 3c. 効かない：fromFilter の kinds 未指定はアルティメットを除外する（ULTIMATE_PLAN B1）
    const s = game("u18-055-ultimate")
    const ult = putUltimate(s, "p1", ULTIMATE_SHINSEI, 2) // 系統「新生」のアルティメット
    placeSoulCoreOn(s, "p1", ult.instanceId)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, {
        type: "pay",
        cost: { type: "moveSoulCore", from: "field", to: "trash", fromFilter: { family: "新生" } },
        then: { type: "draw", count: 1 },
    })
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === ult.instanceId, "kinds未指定のfromFilterはアルティメットのソウルコアを動かさない")
    assert(s.players.p1.hand.length === handBefore, "cost不成立のためthenも実行されない")
}

summary()
