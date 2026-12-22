// smoke パート1468（BS34 u16：F25・F26・F27・046-2 の thenLevels）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const DON = "BS34-044" // ドンぬらりひょん（黄・コスト4・家臣/妖戒）
const KIRA = "BS34-046" // 戦国姫 綺羅＆沙羅（黄・コスト5・戦姫/楽族・Lv1:1/Lv2:3/Lv3:4）
const TAMAKI = "BS34-040" // 戦国姫 珠希（黄・コスト2・戦姫/楽族）
const WANKOMA = "BS34-041" // 側近衆ワンコマ吽（黄・コスト2・妖戒/戯狩）
const GYUKI = "BS34-042" // ギュウキ（黄・コスト2・妖戒/機獣）
const NOPPERA = "BS34-045" // のっぺらガール（黄・コスト4・家臣/妖戒）
const BAKERU = "BS33-049" // 戦国六武将バケルカッツェ（黄・アルティメット・コスト6）
const SOKU = "BS02-026" // マッハジー（緑・コスト1・【神速】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000）
const TEMPEST = "BS01-122" // フレイムテンペスト（赤・マジック・BP3000以下すべて破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DON).name === "ドンぬらりひょん" && getCard(DON).type === "spirit", "DONはドンぬらりひょん")
    assert(getCard(KIRA).name === "戦国姫 綺羅＆沙羅" && getCard(KIRA).type === "spirit", "KIRAは戦国姫 綺羅＆沙羅")
    assert(getCard(TAMAKI).name === "戦国姫 珠希" && getCard(TAMAKI).type === "spirit", "TAMAKIは戦国姫 珠希")
    assert(getCard(WANKOMA).name === "側近衆ワンコマ吽" && getCard(WANKOMA).type === "spirit", "WANKOMAは側近衆ワンコマ吽")
    assert(getCard(GYUKI).name === "ギュウキ" && getCard(GYUKI).type === "spirit", "GYUKIはギュウキ")
    assert(getCard(NOPPERA).name === "のっぺらガール" && getCard(NOPPERA).type === "spirit", "NOPPERAはのっぺらガール")
    assert(getCard(BAKERU).name === "戦国六武将バケルカッツェ" && getCard(BAKERU).type === "ultimate", "BAKERUは戦国六武将バケルカッツェ")
    assert(getCard(SOKU).name === "マッハジー" && getCard(SOKU).type === "spirit", "SOKUはマッハジー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(TEMPEST).name === "フレイムテンペスト" && getCard(TEMPEST).type === "magic", "TEMPESTはフレイムテンペスト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoulCore = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    if (withSoulCore) {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F25 動く場面: 【神速】で召喚したとき手札のドンぬらりひょん2枚が連鎖して無償召喚される ===")
{
    const s = game("f25-ok")
    const v = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [SOKU, DON, DON]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: v.instanceId })
    handleAction(s, "p2", { type: "pass" })
    // フラッシュタイミングで【神速】のマッハジーを召喚
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    assert(err === null, `【神速】召喚成功: ${err} (priority=${s.priorityPlayer})`)
    const donCount = s.players.p1.field.spirits.filter((sp) => sp.cardId === DON).length
    assert(donCount === 2, `【神速】召喚からドンぬらりひょん2枚が召喚される (got ${donCount})`)
}

console.log("=== 2. F25 動かない場面: 手札からの通常の召喚ではドンぬらりひょんは召喚されない ===")
{
    const s = game("f25-ng")
    s.players.p1.hand = [VANILLA, DON]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const donCount = s.players.p1.field.spirits.filter((sp) => sp.cardId === DON).length
    assert(donCount === 0, `通常の召喚ではドンぬらりひょんは召喚されない (got ${donCount})`)
}

console.log("=== 3. F26 動く場面: ソウルコアなしは疲労状態、ソウルコアありは回復状態で残る ===")
{
    const s1 = game("f26-ok-rested")
    const v1 = put(s1, "p1", VANILLA, 1)
    const don1 = put(s1, "p1", DON, 1, false)
    s1.players.p2.hand = [TEMPEST]
    s1.players.p2.reserve = 10
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: v1.instanceId })
    const err3a = handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    const alive1 = s1.players.p1.field.spirits.find((sp) => sp.instanceId === don1.instanceId)
    assert(alive1 !== undefined && alive1.isRested === true, `ソウルコアなしのドンぬらりひょんは疲労状態で残る (err=${err3a}, alive=${Boolean(alive1)}, log=${s1.log.slice(-5).join(" | ")})`)

    const s2 = game("f26-ok-active")
    const don2 = put(s2, "p1", DON, 1, true)
    s2.players.p2.hand = [TEMPEST]
    s2.players.p2.reserve = 10
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: don2.instanceId })
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    const alive2 = s2.players.p1.field.spirits.find((sp) => sp.instanceId === don2.instanceId)
    assert(alive2 !== undefined && alive2.isRested === false, "ソウルコアありのドンぬらりひょんは回復状態で残る")
}

console.log("=== 4. F26 動かない場面: ソウルコアが置かれているときは疲労状態の選択肢は出ない ===")
{
    const s = game("f26-ng", true)
    const don = put(s, "p1", DON, 1, true)
    s.players.p2.hand = [TEMPEST]
    s.players.p2.reserve = 10
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: don.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "残るかどうかの選択が出る")
    const hasRestedOption = s.pendingChoice?.options?.some((o) => o.includes("疲労")) ?? false
    assert(!hasRestedOption, `ソウルコアありでは疲労状態で残る選択肢が出ない (options=${JSON.stringify(s.pendingChoice?.options)})`)
}

console.log("=== 5. F27 動く場面: カード名の異なる戦姫/楽族スピリット1枚ずつを手札に加え残りは破棄 ===")
{
    const s = game("f27-ok")
    s.players.p1.hand = [KIRA]
    s.players.p1.deck = [TAMAKI, TAMAKI, KIRA, VANILLA, TEMPEST, ...Array.from({ length: 35 }, () => VANILLA)]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const handNames = s.players.p1.hand.map((id) => getCard(id).name).sort()
    assert(s.players.p1.hand.length === 2, `異なる名前の2枚が手札に加わる (got ${s.players.p1.hand.length}: ${handNames.join(",")})`)
    assert(handNames[0] === "戦国姫 珠希" && handNames[1] === "戦国姫 綺羅＆沙羅", "戦国姫 珠希1枚と戦国姫 綺羅＆沙羅1枚が手札に入る")
    assert(s.players.p1.trashCards.length === 3, `残り3枚が破棄される (got ${s.players.p1.trashCards.length})`)
}

console.log("=== 6. F27 動かない場面: オープンした5枚がすべて同名なら1枚だけ手札に加わり残り4枚が破棄される ===")
{
    const s = game("f27-ng")
    s.players.p1.hand = [KIRA]
    s.players.p1.deck = [TAMAKI, TAMAKI, TAMAKI, TAMAKI, TAMAKI, ...Array.from({ length: 35 }, () => VANILLA)]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === TAMAKI, `同名5枚なら1枚だけ手札に加わる (got ${s.players.p1.hand.length})`)
    assert(s.players.p1.trashCards.length === 4, `残り4枚が破棄される (got ${s.players.p1.trashCards.length})`)
}

console.log("=== 7. 046-2 動く場面: Lv3（コア4個うちソウルコア1個）ならソウルコアを置いてLv2になり2回目を発揮できる ===")
{
    const s = game("046-2-ok")
    const kira = put(s, "p1", KIRA, 4, true) // Lv3 (4 cores, 1 soul core)
    put(s, "p2", VANILLA, 1) // BP 1000
    put(s, "p2", VANILLA, 1) // BP 1000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kira.instanceId })
    assert(s.players.p2.field.spirits.length === 0, `2体ともBP-5000で破壊される (remaining=${s.players.p2.field.spirits.length})`)
    assert(s.players.p1.soulCore?.zone === "trash", `ソウルコアはトラッシュへ置かれる (zone=${s.players.p1.soulCore?.zone})`)
}

console.log("=== 8. 046-2 動かない場面: Lv2（コア3個うちソウルコア1個）で置くとLv1になるのでソウルコアを置けない ===")
{
    const s = game("046-2-ng")
    const kira = put(s, "p1", KIRA, 3, true) // Lv2 (3 cores, 1 soul core)
    put(s, "p2", VANILLA, 1) // BP 1000
    put(s, "p2", VANILLA, 1) // BP 1000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kira.instanceId })
    assert(s.players.p2.field.spirits.length === 1, `1回目だけ破壊され2回目は発揮しない (remaining=${s.players.p2.field.spirits.length})`)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === kira.instanceId, "ソウルコアはこのスピリットに残る")
}

console.log("=== 9. BS34-u16 収録カードの未計測効果（041-e1・042-e1/e2・045-e1/e2）の確認 ===")
{
    // BS34-041-e1: ソウルコアを召喚コストに使えば召喚条件（ライフ3以下）を無視して戦国六武将を召喚できる
    const s1 = game("041-e1")
    put(s1, "p1", WANKOMA, 1)
    s1.players.p1.soulCore = { zone: "reserve" }
    s1.players.p1.hand = [BAKERU]
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err1 === null, `BS34-041-e1 召喚条件無視でバケルカッツェ召喚: ${err1}`)
    assert(s1.players.p1.field.ultimates.some((u) => u.cardId === BAKERU), "戦国六武将バケルカッツェが場に出た")

    // BS34-042-e1/e2 & BS34-045-e1/e2: ギュウキ・のっぺらガールのフラッシュマジック使用
    const s2 = game("042-045-magic")
    const atk = put(s2, "p1", KIRA, 1)
    put(s2, "p2", VANILLA, 1)
    const opp1 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [GYUKI, NOPPERA]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: opp1.instanceId, timing: "flash" })
    assert(err2 === null, `BS34-042 ギュウキ使用: ${err2}`)
    assert(s2.players.p2.field.spirits.length === 1, `ギュウキのBP-3000で相手スピリット1体が破壊された (remaining=${s2.players.p2.field.spirits.length})`)
    const remainingOpp = s2.players.p2.field.spirits[0]!
    handleAction(s2, "p2", { type: "pass" })
    const err3 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: remainingOpp.instanceId, timing: "flash" })
    assert(err3 === null, `BS34-045 のっぺらガール使用: ${err3}`)
    assert(remainingOpp.timedEffectsDisabled === true || s2.timedEffects.length > 0, "のっぺらガールで相手スピリットの効果が無効化された")
}

console.log("すべてのチェックに合格しました 🎉（part1468）")
