// smoke パート1611（手札・手元からの無償／手元フラッシュ召喚: BS35-033・BS37-026・BS37-028・tegamotoUsageOptions）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"

const MOA = "BS35-033" // 大鳥樹エンシェント・モア（緑・コスト8・軽減GGGGG・封印時お互いアタックFl手札から無償召喚）
const BASILY = "BS37-026" // ロードバシリー（緑・コスト2・軽減G・お互いアタックFl手元からリザーブ限定召喚＋アクセル3(2)疲労）
const RURIMON = "BS37-028" // 蜂人ルリモン・B（緑・コスト3・軽減GG・お互いアタックFl手元からリザーブ限定召喚＋アクセル2(1)BP+5000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_VANILLA = "BS01-053" // ビートビートル（緑・コスト1・緑シンボル1）
const SOKU_FREE = "BS19-087" // 【神速】の召喚コストを0にするネクサス（【神速】扱いしない確認用）
const SURCHARGE_NEXUS = "BSC22-100" // 相手は緑・白のカードを使用するとき1コスト余分に支払う（asSurcharge:true）
const FLASH_MAGIC = "BS01-141" // サイレントウォール（白・コスト4・フラッシュマジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MOA).name === "大鳥樹エンシェント・モア" && getCard(MOA).cost === 8 && getCard(MOA).symbol.length === 2, "BS35-033の基本値")
    assert(getCard(BASILY).name === "ロードバシリー" && getCard(BASILY).cost === 2 && getCard(BASILY).flash === true, "BS37-026の基本値")
    assert(getCard(RURIMON).name === "蜂人ルリモン・B" && getCard(RURIMON).cost === 3 && getCard(RURIMON).flash === true, "BS37-028の基本値")
    assert(getCard(SURCHARGE_NEXUS).type === "nexus", "BSC22-100はネクサス")
    assert(getCard(FLASH_MAGIC).type === "magic" && getCard(FLASH_MAGIC).flash === true, "BS01-141はフラッシュマジック")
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
    enableSoulCore(s, { zone: "reserve" })
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function seal(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, priorityPid: PlayerId): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const atk = s.players[attackerPid].field.spirits[0] ?? put(s, attackerPid, VANILLA, 1)
    s.battle = {
        attackerInstanceId: atk.instanceId,
        blockerInstanceId: null,
        directed: false,
    }
    s.isFlashTiming = true
    s.priorityPlayer = priorityPid
}

console.log("=== 1. BS35-033: 封印中・お互いのアタックフラッシュで手札から無償召喚 ===")
{
    // 1-a. 相手アタックステップのフラッシュ・封印中：コスト0、上に置くコア1個（リザーブから）で召喚できる
    const s = game("moa-free-opp-flash")
    seal(s, "p1")
    s.players.p1.hand = [MOA]
    s.players.p1.reserve = 1
    enterAttackFlash(s, "p2", "p1")

    const opts = handUsageOptions(s, "p1", 0)
    const sumOpt = opts.find((o) => o.kind === "summon")
    assert(sumOpt !== undefined && sumOpt.usable === true && sumOpt.cost === 0 && sumOpt.need === 1, "封印中フラッシュでhandUsageOptionsがコスト0・必要1で召喚可を返す")
    assert(effectiveCost(s, "p1", getCard(MOA), false, [], false, true) === 0, "effectiveCostが0")

    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS35-033-e1" }, handIndex: 0 })
    assert(err === null, `封印中フラッシュ無償召喚成功: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MOA), "BS35-033が場に出た")
    assert(s.players.p1.reserve === 0, "コスト0＋置くコア1個のみ消費（残り0）")
}
{
    // 1-b. 自分アタックステップのフラッシュ・封印中：上に置くコアはフィールドのコアからも払える（通常どおり）
    const s = game("moa-free-own-flash-field-core")
    seal(s, "p1")
    const helper = put(s, "p1", GREEN_VANILLA, 2)
    s.players.p1.hand = [MOA]
    s.players.p1.reserve = 0
    enterAttackFlash(s, "p1", "p1")

    const opts = handUsageOptions(s, "p1", 0)
    const sumOpt = opts.find((o) => o.kind === "summon")
    assert(sumOpt !== undefined && sumOpt.usable === false && sumOpt.usableField === true, "リザーブ0でも場のコアで置くコアを払える（usableField=true）")

    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS35-033-e1" }, handIndex: 0, paySources: [{ instanceId: helper.instanceId, count: 1 }] })
    assert(err === null, `場のコアで維持コアを払って無償フラッシュ召喚成功: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MOA), "BS35-033が場に出た")
    assert(helper.cores === 1, "場のスピリットから1コア移動した")
}
{
    // 1-c. 余分コスト（BSC22-100: +1）があるときは無償召喚でも余分1を支払う。足りなければ召喚不可
    const s = game("moa-free-surcharge")
    seal(s, "p1")
    put(s, "p2", SURCHARGE_NEXUS, 1)
    s.players.p1.hand = [MOA]
    s.players.p1.reserve = 1
    enterAttackFlash(s, "p2", "p1")

    const opts1 = handUsageOptions(s, "p1", 0)
    const sumOpt1 = opts1.find((o) => o.kind === "summon")
    assert(sumOpt1 !== undefined && sumOpt1.cost === 1 && sumOpt1.need === 2 && sumOpt1.usable === false, "余分コスト+1が残り必要コア2になる")

    const errShort = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS35-033-e1" }, handIndex: 0 })
    assert(errShort !== null, "余分コスト1+置くコア1に対してリザーブ1では召喚できない")

    s.players.p1.reserve = 2
    const errOk = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS35-033-e1" }, handIndex: 0 })
    assert(errOk === null, `リザーブ2なら余分1+置くコア1を払って召喚できる: ${errOk}`)
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 1, "余分1がトラッシュ、置くコア1がスピリット上")
}
{
    // 1-d. 動かない場面：未封印／メインステップ通常コスト／手元にあるとき
    const s = game("moa-nonworking")
    s.players.p1.hand = [MOA]
    enterAttackFlash(s, "p2", "p1")
    const unsealedOpt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(unsealedOpt?.denial !== null, "未封印ではフラッシュ召喚不可")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "未封印のフラッシュ召喚はサーバーも拒否")

    // メインステップでは封印中でも通常コスト8
    const sMain = game("moa-main-normal")
    seal(sMain, "p1")
    sMain.players.p1.hand = [MOA]
    sMain.turnPlayer = "p1"
    sMain.phase = "main"
    sMain.battle = null
    sMain.isFlashTiming = false
    assert(effectiveCost(sMain, "p1", getCard(MOA), false, [], false, true) === 8, "メインステップは封印中でも通常コスト8")

    // 手元からはフラッシュ召喚できない（from:"hand" 専用）
    const sTeg = game("moa-in-tegamoto")
    seal(sTeg, "p1")
    sTeg.players.p1.tegamoto = [MOA]
    enterAttackFlash(sTeg, "p2", "p1")
    const tegOpt = tegamotoUsageOptions(sTeg, "p1", 0).find((o) => o.kind === "summon")
    assert(tegOpt?.denial !== null, "手元のBS35-033はtegamotoUsageOptionsでフラッシュ召喚不可")
    assert(handleAction(sTeg, "p1", { type: "summon", handIndex: 0, fromTegamoto: true }) !== null, "手元のBS35-033フラッシュ召喚はサーバーも拒否")
}

console.log("=== 2. BS37-026: アクセル→手元置き＋手元からのリザーブ限定フラッシュ召喚 ===")
{
    // 2-a. アクセル：手札から使用→相手スピリット1体疲労→手元へ
    const s = game("basily-accel")
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BASILY]
    s.players.p1.reserve = 4 // ソウルコア1＋通常コア3
    enterAttackFlash(s, "p2", "p1")

    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-026-e2" })
    assert(err === null, `BS37-026アクセル使用成功: ${err}`)
    assert(oppSp.isRested === true, "相手スピリット1体が疲労した")
    assert(s.players.p1.tegamoto.includes(BASILY) && s.players.p1.hand.length === 0, "使用後オープンして手元に置かれた")
}
{
    // 2-b. 手元からアタックステップのフラッシュでリザーブ限定召喚（【神速】扱いしない）
    const s = game("basily-tegamoto-flash")
    const fieldSp = put(s, "p1", VANILLA, 5)
    put(s, "p1", SOKU_FREE, 1) // 緑ネクサス（緑軽減1が入ってコスト1）＋【神速】無償化ネクサス（対象外の確認）
    s.players.p1.tegamoto = [BASILY]
    s.players.p1.reserve = 1 // コスト1 + 置くコア1 = 2 に1足りない
    enterAttackFlash(s, "p2", "p1")

    const optShort = tegamotoUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(optShort !== undefined && optShort.denial === null && optShort.cost === 1 && optShort.usable === false && optShort.usableField === false, "リザーブ1では場のコアが5あってもusableField=false（リザーブ限定・BS19-087対象外でコスト1のまま）")

    const errField = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS37-026-e1" }, handIndex: 0, fromTegamoto: true, paySources: [{ instanceId: fieldSp.instanceId, count: 1 }] })
    assert(errField !== null, "手元フラッシュ召喚で場のコアをpaySourcesに使うと拒否される")

    s.players.p1.reserve = 2
    const optOk = tegamotoUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(optOk !== undefined && optOk.usable === true && optOk.action.type === "summon" && optOk.action.fromTegamoto === true, "リザーブ2でtegamotoUsageOptionsが召喚可を返す")

    const errOk = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS37-026-e1" }, handIndex: 0, fromTegamoto: true, placeSoulCoreFromReserve: true })
    assert(errOk === null, `手元からリザーブのみでフラッシュ召喚成功: ${errOk}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BASILY), "BS37-026が場に出た")
    assert(s.players.p1.tegamoto.length === 0 && s.players.p1.reserve === 0, "手元から消えリザーブ2消費")
}
{
    // 2-c. 動かない場面：手札にあるBS37-026はフラッシュ召喚不可／メインステップなら手元から場のコアで召喚可
    const sHand = game("basily-in-hand-no-flash")
    sHand.players.p1.hand = [BASILY]
    sHand.players.p1.reserve = 5
    enterAttackFlash(sHand, "p2", "p1")
    const handSumOpt = handUsageOptions(sHand, "p1", 0).find((o) => o.kind === "summon")
    assert(handSumOpt?.denial !== null, "手札のBS37-026はフラッシュ召喚不可")
    assert(handleAction(sHand, "p1", { type: "summon", handIndex: 0 }) !== null, "手札のBS37-026フラッシュ召喚はサーバーも拒否")

    const sMain = game("basily-tegamoto-main-field-ok")
    const fieldSp = put(sMain, "p1", VANILLA, 3)
    sMain.players.p1.tegamoto = [BASILY]
    sMain.players.p1.reserve = 1
    sMain.players.p1.soulCore = null
    sMain.turnPlayer = "p1"
    sMain.phase = "main"
    sMain.battle = null
    sMain.isFlashTiming = false
    const errMain = handleAction(sMain, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, paySources: [{ instanceId: fieldSp.instanceId, count: 2 }] })
    assert(errMain === null, `メインステップの手元召喚は場のコア使用可: ${errMain}`)
}

console.log("=== 3. BS37-028: アクセル（BP+5000）→手元置き＋手元からのリザーブ限定フラッシュ召喚 ===")
{
    const s = game("rurimon-accel-and-tegamoto-flash")
    const ownSp = put(s, "p1", GREEN_VANILLA, 1)
    const baseBp = effectiveBp(s, "p1", ownSp)
    s.players.p1.hand = [RURIMON]
    s.players.p1.reserve = 5
    enterAttackFlash(s, "p2", "p1")

    const errAccel = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-028-e2" })
    assert(errAccel === null, `BS37-028アクセル使用成功: ${errAccel}`)
    assert(effectiveBp(s, "p1", ownSp) === baseBp + 5000, "自分のスピリット1体がBP+5000された")
    assert(s.players.p1.tegamoto.includes(RURIMON), "使用後オープンして手元に置かれた")

    // 同じフラッシュで手元から召喚（リザーブ限定・緑シンボル1でコスト2+置くコア1=3）
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 3
    const errField = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS37-028-e1" }, handIndex: 0, fromTegamoto: true, paySources: [{ instanceId: ownSp.instanceId, count: 1 }] })
    assert(errField !== null, "BS37-028も手元フラッシュ召喚で場のコア使用は拒否")

    const errSum = handleAction(s, "p1", { type: "summon", mode: { kind: "flashSummon", effectId: "BS37-028-e1" }, handIndex: 0, fromTegamoto: true, placeSoulCoreFromReserve: true })
    assert(errSum === null, `BS37-028を手元からリザーブのみでフラッシュ召喚成功: ${errSum}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RURIMON), "BS37-028が場に出た")
}

console.log("=== 4. tegamotoUsageOptions: 既存の手元マジック使用が維持されている ===")
{
    const s = game("tegamoto-magic-ok")
    s.players.p1.tegamoto = [FLASH_MAGIC]
    s.players.p1.reserve = 5 // ソウルコア1＋通常コア4
    enterAttackFlash(s, "p2", "p1")

    const opts = tegamotoUsageOptions(s, "p1", 0)
    const magicOpt = opts.find((o) => o.kind === "magic")
    assert(magicOpt !== undefined && magicOpt.usable === true && magicOpt.action.type === "castMagic" && magicOpt.action.fromTegamoto === true, "手元のフラッシュマジックがtegamotoUsageOptionsでusable=true")

    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, fromTegamoto: true })
    assert(err === null, `手元のマジック使用成功: ${err}`)
    assert(s.players.p1.tegamoto.length === 0, "使用したマジックが手元から移動した")
}

console.log("✅ part1611 完了")
