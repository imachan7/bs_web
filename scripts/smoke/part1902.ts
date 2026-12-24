// smoke パート1902（BS41 u19：BS41-CP01・BS41-CP02・BS41-RV009 と 5部品）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    getCard,
    giveTimed,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { instCostCantAct } from "../../shared/rules"

const CP01 = "BS41-CP01" // 輝石十二晶 十月騎神ホロゥ・ウェイン（紫・コスト6）
const CP02 = "BS41-CP02" // 輝石十二晶 八月皇帝アウグスター（緑・コスト6）
const RV009 = "BS41-RV009" // 大天使ガブリエレン（黄・コスト5・Lv1:1/5000 Lv2:2/7000 Lv3:4/10000）

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000）
const PURPLE_DRAW = "BS01-030" // グリプ・ハンズ（紫・コスト3・召喚時1ドロー）
const PURPLE_VANILLA = "BS01-031" // デス・ハーデス（紫・コスト3・Lv1 BP4000 / Lv2:4 BP7000）
const GREEN_VANILLA = "BS01-055" // エメアント（緑・コスト2・Lv1 BP1000）
const SYMBOL_LESS = "BS01-114" // バスタースピア（赤マジック・シンボルなし）
const NO_SUMMON_NEXUS = "BS08-061" // 共鳴する音叉の塔（白ネクサス・コスト4以下の召喚時封じ）
const SUMMON_BURST = "BS14-010" // 召喚時発揮後バースト持ち
const DUAL_SYM = "BS36-X01" // 五賢龍帝アウレリウス（赤＋紫シンボル）
const KOURIN_CHIRYU = "BS40-011" // 地竜指定の煌臨持ちスピリット
const ARMOR_Y = "BS05-028" // アーメットクラブ（白・Lv1 BP1000・【装甲：黄】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP01).name === "輝石十二晶 十月騎神ホロゥ・ウェイン" && getCard(CP01).cost === 6, "BS41-CP01確認")
    assert(getCard(CP02).name === "輝石十二晶 八月皇帝アウグスター" && getCard(CP02).cost === 6, "BS41-CP02確認")
    assert(getCard(RV009).name === "大天使ガブリエレン" && getCard(RV009).cost === 5, "BS41-RV009確認")
    assert(getCard(PURPLE_DRAW).symbol.includes("purple") && getCard(PURPLE_DRAW).cost === 3, "BS01-030確認")
    assert(getCard(SYMBOL_LESS).symbol.length === 0, "BS01-114シンボルなし確認")
    assert(getCard(DUAL_SYM).symbol.includes("red") && getCard(DUAL_SYM).symbol.includes("purple"), "BS36-X01複色シンボル確認")
    assert(getCard(ARMOR_Y).name === "アーメットクラブ", "BS05-028確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].excludedCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED_VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function openOwnFlash(s: GameState, pid: PlayerId, attacker: CardInstance): void {
    s.turnPlayer = pid
    s.phase = "attack"
    assert(handleAction(s, pid, { type: "attack", instanceId: attacker.instanceId }) === null, "フラッシュ用アタック宣言")
    const other: PlayerId = pid === "p1" ? "p2" : "p1"
    assert(handleAction(s, other, { type: "pass" }) === null, "相手パスで自分フラッシュへ")
}

console.log("=== 1. BS41-CP01: 効果破壊耐性（e2）・煌臨元条件無視（e3）・【煌封印】（e1） ===")
{
    const s = game("cp01-base", true)
    const cp01 = putSpirit(s, "p1", CP01, 3)

    // 効果破壊耐性（相手効果・自分効果ともに破壊されず、バトル破壊はされる）
    destroySpirit(s, "p1", cp01.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp01.instanceId), "CP01-e2: 相手効果では破壊されない")
    destroySpirit(s, "p1", cp01.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp01.instanceId), "CP01-e2: 自分効果でも破壊されない")

    // 条件無視煌臨（地竜指定の BS40-011 を CP01 へ重ねる）＋【煌封印】（ソウルコアをライフへ）
    const atk = putSpirit(s, "p1", PURPLE_VANILLA, 1)
    openOwnFlash(s, "p1", atk)
    s.players.p1.hand = [KOURIN_CHIRYU]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) === null, "CP01-e3: 地竜条件を無視して煌臨できる")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("ライフに置く") === true, "CP01-e1: ライフに置く選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "CP01-e1: ライフに置くを選ぶ")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life" && s.players.p1.life === 6, "CP01-e1: ソウルコアがライフへ行きライフ+1")
    assert(cp01.cardId === KOURIN_CHIRYU && cp01.kourinOrigins?.[0] === CP01, "CP01が煌臨元になった")

    // バトル破壊は耐性外
    const sBat = game("cp01-battle")
    const cp01Bat = putSpirit(sBat, "p1", CP01, 1)
    destroySpirit(sBat, "p1", cp01Bat.instanceId, "destroy", { bpCompare: true, sourcePid: "p2" })
    assert(!sBat.players.p1.field.spirits.some((x) => x.instanceId === cp01Bat.instanceId), "CP01-e2: バトル破壊は防がない")
}

console.log("=== 2. BS41-CP01: 【輝石奥義・天】（e4: fireEffect asAttackEffect） ===")
{
    // 2a. 紫シンボルのみ3つ以上で紫スピリットの召喚時効果を『アタック時』効果として1つ発揮
    const s = game("cp01-ougi-ok")
    const cp01 = putSpirit(s, "p1", CP01, 1)
    putSpirit(s, "p1", PURPLE_DRAW, 1)
    putSpirit(s, "p1", PURPLE_VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp01.instanceId }) === null, "CP01アタック宣言")
    assert(s.players.p1.hand.length === 1, "CP01-e4: 紫スピリットの召喚時効果で1ドロー")

    // 2b. 共鳴する音叉の塔（コスト4以下の召喚時封じ）があっても『アタック時』として発揮する
    const sSuppress = game("cp01-ougi-suppress")
    const cp01Sup = putSpirit(sSuppress, "p1", CP01, 1)
    putSpirit(sSuppress, "p1", PURPLE_DRAW, 1)
    putSpirit(sSuppress, "p1", PURPLE_VANILLA, 1)
    putNexus(sSuppress, "p2", NO_SUMMON_NEXUS, 1)
    assert(handleAction(sSuppress, "p1", { type: "attack", instanceId: cp01Sup.instanceId }) === null, "召喚時封じ下でCP01アタック")
    assert(sSuppress.players.p1.hand.length === 1, "asAttackEffect: 召喚時封じ（noSummonTriggerByCost）をすり抜けて1ドロー")

    // 2c. 相手の『召喚時』発揮後バーストは発動しない
    const sBurst = game("cp01-ougi-burst")
    const cp01B = putSpirit(sBurst, "p1", CP01, 1)
    putSpirit(sBurst, "p1", PURPLE_DRAW, 1)
    putSpirit(sBurst, "p1", PURPLE_VANILLA, 1)
    placeBurst(sBurst, "p2", SUMMON_BURST)
    assert(handleAction(sBurst, "p1", { type: "attack", instanceId: cp01B.instanceId }) === null, "召喚時バースト下でCP01アタック")
    assert(sBurst.players.p1.hand.length === 1, "効果は発揮する")
    assert(sBurst.players.p2.burst !== null, "asAttackEffect: 相手の召喚時発揮後バーストは開かない")

    // 2d. 紫以外のシンボルが混じると不発（Q6657）・紫2つ以下でも不発
    const sMixed = game("cp01-ougi-mixed")
    const cp01M = putSpirit(sMixed, "p1", CP01, 1)
    putSpirit(sMixed, "p1", PURPLE_DRAW, 1)
    putSpirit(sMixed, "p1", DUAL_SYM, 1) // 赤＋紫シンボル
    assert(handleAction(sMixed, "p1", { type: "attack", instanceId: cp01M.instanceId }) === null, "複色混在でアタック")
    assert(sMixed.players.p1.hand.length === 0, "Q6657: 紫以外のシンボルが混じると不発")

    const sFew = game("cp01-ougi-few")
    const cp01F = putSpirit(sFew, "p1", CP01, 1)
    putSpirit(sFew, "p1", PURPLE_DRAW, 1)
    assert(handleAction(sFew, "p1", { type: "attack", instanceId: cp01F.instanceId }) === null, "紫2つでアタック")
    assert(sFew.players.p1.hand.length === 0, "紫シンボル2つ以下では不発")
}

console.log("=== 3. BS41-CP02: 効果破壊耐性（e2）・煌臨元条件無視（e3）・【煌封印】（e1） ===")
{
    const s = game("cp02-base", true)
    const cp02 = putSpirit(s, "p1", CP02, 3)

    destroySpirit(s, "p1", cp02.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp02.instanceId), "CP02-e2: 相手効果では破壊されない")

    const atk = putSpirit(s, "p1", GREEN_VANILLA, 1)
    openOwnFlash(s, "p1", atk)
    s.players.p1.hand = [KOURIN_CHIRYU]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp02.instanceId }) === null, "CP02-e3: 地竜条件を無視して煌臨できる")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("ライフに置く") === true, "CP02-e1: ライフに置く選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "CP02-e1: ライフに置くを選ぶ")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life" && s.players.p1.life === 6, "CP02-e1: ソウルコアがライフへ行きライフ+1")
    assert(cp02.cardId === KOURIN_CHIRYU && cp02.kourinOrigins?.[0] === CP02, "CP02が煌臨元になった")
}

console.log("=== 4. BS41-CP02: 【輝石奥義・地】（e4: トラッシュシンボル条件＋相手トラッシュ/手元2枚除外→回復） ===")
{
    // 4a. 非対話：緑シンボル3つ＋シンボルなしマジック1枚、相手トラッシュ1＋手元1を除外して回復＋除外ゾーン公開（Q6662・Q6664）
    const s = game("cp02-ougi-auto")
    const cp02 = putSpirit(s, "p1", CP02, 1)
    s.players.p1.trashCards = [GREEN_VANILLA, GREEN_VANILLA, GREEN_VANILLA, SYMBOL_LESS]
    s.players.p2.trashCards = [RED_VANILLA]
    s.players.p2.tegamoto = [PURPLE_VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp02.instanceId }) === null, "CP02アタック宣言")
    assert(s.players.p2.trashCards.length === 0 && s.players.p2.tegamoto.length === 0, "相手トラッシュ1枚と手元1枚が取り除かれた")
    assert(
        s.players.p2.excludedCards.length === 2 &&
        s.players.p2.excludedCards.includes(RED_VANILLA) &&
        s.players.p2.excludedCards.includes(PURPLE_VANILLA),
        "取り除かれた2枚は相手の excludedCards にある",
    )
    assert(cp02.isRested === false, "CP02-e4: 自分の緑スピリット（CP02自身）が回復した")
    const v1 = viewFor(s, { kind: "player", pid: "p1" })
    const v2 = viewFor(s, { kind: "player", pid: "p2" })
    assert(v1.players.p2.excludedCards.length === 2 && v2.players.p2.excludedCards.length === 2, "Q6664: 除外カードは両プレイヤーから公開情報として見える")

    // 4b. 対話モード（interactiveTargets: true）：トラッシュ1枚＋手元1枚を選んで除外し、指定した緑スピリットを回復
    const sInt = game("cp02-ougi-interactive", true)
    const cp02I = putSpirit(sInt, "p1", CP02, 1)
    const greenAlly = putSpirit(sInt, "p1", GREEN_VANILLA, 1, true)
    sInt.players.p1.trashCards = [GREEN_VANILLA, GREEN_VANILLA, GREEN_VANILLA]
    sInt.players.p2.trashCards = [RED_VANILLA, PURPLE_DRAW]
    sInt.players.p2.tegamoto = [PURPLE_VANILLA, SYMBOL_LESS]
    assert(handleAction(sInt, "p1", { type: "attack", instanceId: cp02I.instanceId }) === null, "対話CP02アタック")
    // 任意効果の確認
    assert(sInt.pendingChoice?.kind === "option" && sInt.pendingChoice.options?.includes("発動する") === true, "任意効果の発動確認が出る")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動するを選ぶ")
    // 1枚目：トラッシュから RED_VANILLA を選ぶ
    assert(sInt.pendingChoice?.kind === "option" && sInt.pendingChoice.options?.includes("トラッシュから選ぶ") === true, "1枚目のゾーン選択が出る")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", option: "トラッシュから選ぶ" }) === null, "トラッシュから選ぶ")
    assert(sInt.pendingChoice?.kind === "card", "1枚目のカード選択が出る")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "トラッシュ1枚目を選ぶ")
    // 2枚目：手元から PURPLE_VANILLA を選ぶ
    assert(sInt.pendingChoice?.kind === "option" && sInt.pendingChoice.options?.includes("手元から選ぶ") === true, "2枚目のゾーン選択が出る")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", option: "手元から選ぶ" }) === null, "手元から選ぶ")
    assert(sInt.pendingChoice?.kind === "card", "2枚目のカード選択が出る")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手元1枚目を選ぶ")
    // 回復対象の選択
    assert(sInt.pendingChoice?.kind === "target", "回復する緑スピリットの対象選択が出る")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", instanceId: greenAlly.instanceId }) === null, "greenAllyを回復対象に選ぶ")
    assert(sInt.pendingChoice === null, "すべての選択が解消された")
    assert(
        sInt.players.p2.excludedCards.length === 2 &&
        sInt.players.p2.excludedCards.includes(RED_VANILLA) &&
        sInt.players.p2.excludedCards.includes(PURPLE_VANILLA),
        "対話で選んだトラッシュ1枚＋手元1枚が除外された",
    )
    assert(greenAlly.isRested === false && cp02I.isRested === true, "選んだ greenAlly だけが回復した")

    // 4c. 不発：他色シンボル混在・緑シンボル2つ以下
    const sMix = game("cp02-ougi-mixed")
    const cp02M = putSpirit(sMix, "p1", CP02, 1)
    sMix.players.p1.trashCards = [GREEN_VANILLA, GREEN_VANILLA, GREEN_VANILLA, RED_VANILLA]
    sMix.players.p2.trashCards = [RED_VANILLA, PURPLE_VANILLA]
    assert(handleAction(sMix, "p1", { type: "attack", instanceId: cp02M.instanceId }) === null, "赤混在でアタック")
    assert(sMix.players.p2.excludedCards.length === 0 && cp02M.isRested === true, "他色シンボル混在で不発")

    const sFew = game("cp02-ougi-few")
    const cp02F = putSpirit(sFew, "p1", CP02, 1)
    sFew.players.p1.trashCards = [GREEN_VANILLA, GREEN_VANILLA]
    sFew.players.p2.trashCards = [RED_VANILLA, PURPLE_VANILLA]
    assert(handleAction(sFew, "p1", { type: "attack", instanceId: cp02F.instanceId }) === null, "緑2つでアタック")
    assert(sFew.players.p2.excludedCards.length === 0 && cp02F.isRested === true, "緑シンボル2つ以下で不発")

    // 4d. コスト不足：相手のトラッシュ＋手元が合計1枚
    const sShort = game("cp02-ougi-short")
    const cp02S = putSpirit(sShort, "p1", CP02, 1)
    sShort.players.p1.trashCards = [GREEN_VANILLA, GREEN_VANILLA, GREEN_VANILLA]
    sShort.players.p2.trashCards = [RED_VANILLA]
    sShort.players.p2.tegamoto = []
    assert(handleAction(sShort, "p1", { type: "attack", instanceId: cp02S.instanceId }) === null, "相手1枚でアタック")
    assert(sShort.players.p2.excludedCards.length === 0 && sShort.players.p2.trashCards.length === 1 && cp02S.isRested === true, "合計2枚未満なのでコスト不成立・不発")
}

console.log("=== 5. BS41-RV009: 大天使ガブリエレン（e1: ステップ開始BP-5000 / e2: filterCantAct BP0行動不可） ===")
{
    // 5a & 5b: Lv2で相手アタックステップ開始 → BP-5000 → BP0はアタック/ブロック不可、BP残存や【装甲：黄】は行動可
    const s = game("rv009-step-cantact")
    const gab = putSpirit(s, "p1", RV009, 2) // Lv2
    const oppSmall = putSpirit(s, "p2", RED_VANILLA, 1) // BP1000 → -5000 で 0
    const oppBig = putSpirit(s, "p2", PURPLE_VANILLA, 4) // Lv2 BP7000 → -5000 で 2000
    const oppArmor = putSpirit(s, "p2", ARMOR_Y, 1) // BP1000・【装甲：黄】

    s.turnPlayer = "p2"
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    refreshLevelAsOverrides(s)

    assert(effectiveBp(s, "p2", oppSmall) === 0, "RV009-e1: 相手スピリットがBP-5000で0になる")
    assert(effectiveBp(s, "p2", oppBig) === 2000, "RV009-e1: BP7000の相手スピリットは2000になる")
    // 【装甲：黄】持ちは別経路でBP0にしてもRV009の行動不可効果は受けない
    if (effectiveBp(s, "p2", oppArmor) > 0) {
        giveTimed(s, oppArmor, { type: "bp", amount: -2000 }, "turn", "p1")
        refreshLevelAsOverrides(s)
    }
    assert(effectiveBp(s, "p2", oppArmor) === 0, "装甲持ちのBPを0にした")

    // BP0の相手スピリットはアタック不可
    assert(instCostCantAct(s, oppSmall) === true, "RV009-e2: BP0の相手スピリットは instCostCantAct === true")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppSmall.instanceId }) !== null, "RV009-e2: BP0の相手スピリットはアタックできない")
    // BP残存はアタックできる
    assert(instCostCantAct(s, oppBig) === false, "BP2000の相手スピリットは行動できる")
    assert(instCostCantAct(s, oppArmor) === false, "RV009-e2: 【装甲：黄】持ちはBP0でも行動不可を受けない")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppArmor.instanceId }) === null, "装甲持ちはBP0でもアタックできる")

    // ブロック不可も確認（自分アタックステップ）
    const sBlk = game("rv009-block")
    putSpirit(sBlk, "p1", RV009, 2) // Lv2
    const myAtk = putSpirit(sBlk, "p1", PURPLE_VANILLA, 1)
    const oppBlkZero = putSpirit(sBlk, "p2", RED_VANILLA, 1)
    const oppBlkBig = putSpirit(sBlk, "p2", PURPLE_VANILLA, 4)
    sBlk.turnPlayer = "p1"
    sBlk.phase = "attack"
    fireStepTriggers(sBlk, "attack")
    assert(handleAction(sBlk, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "自分スピリットでアタック")
    // フラッシュをパスしてブロック宣言へ
    assert(handleAction(sBlk, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(sBlk, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(sBlk, "p2", { type: "block", instanceId: oppBlkZero.instanceId }) !== null, "RV009-e2: BP0の相手スピリットはブロックできない")
    assert(handleAction(sBlk, "p2", { type: "block", instanceId: oppBlkBig.instanceId }) === null, "BP2000の相手スピリットはブロックできる")

    // Lv1では行動不可にならず、メインステップでも行動不可にならない
    gab.cores = 1
    refreshLevelAsOverrides(s)
    assert(instCostCantAct(s, oppSmall) === false, "RV009-e2: Lv1ではBP0の行動不可は働かない")
    gab.cores = 2
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(instCostCantAct(s, oppSmall) === false, "RV009-e2: メインステップでは働かない")
}

console.log("=== 6. BS41-RV009: Lv3 相手効果で離れるとき（e3: 破壊・バウンス残存＋1ドロー／消滅は残らず1ドロー） ===")
{
    // 6a. 相手の効果による破壊 → 疲労で残り1ドロー
    const sDes = game("rv009-destroy")
    const gab = putSpirit(sDes, "p1", RV009, 4) // Lv3
    destroySpirit(sDes, "p1", gab.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sDes.players.p1.field.spirits.some((x) => x.instanceId === gab.instanceId), "RV009-e3: 相手効果破壊で場に残る")
    assert(gab.isRested === true, "RV009-e3: 疲労状態で残る")
    assert(sDes.players.p1.hand.length === 1, "RV009-e3: 破壊残存時に1ドロー")

    // 6b. 相手の効果による手札バウンス → 疲労で残り1ドロー
    const sHand = game("rv009-bounce-hand")
    const gabH = putSpirit(sHand, "p1", RV009, 4) // Lv3
    const oppSrcH = putSpirit(sHand, "p2", RED_VANILLA, 1)
    resolveAction(sHand, "p2", oppSrcH, { type: "return", to: "hand", count: 1 })
    assert(sHand.players.p1.field.spirits.some((x) => x.instanceId === gabH.instanceId), "RV009-e3: 相手効果手札バウンスで場に残る")
    assert(gabH.isRested === true, "RV009-e3: 手札バウンス残存で疲労する")
    assert(sHand.players.p1.hand.length === 1, "RV009-e3: 手札バウンス残存時に1ドロー（bounceGate.then）")

    // 6c. 相手の効果によるデッキバウンス → 疲労で残り1ドロー
    const sDeck = game("rv009-bounce-deck")
    const gabD = putSpirit(sDeck, "p1", RV009, 4) // Lv3
    const oppSrcD = putSpirit(sDeck, "p2", RED_VANILLA, 1)
    resolveAction(sDeck, "p2", oppSrcD, { type: "return", to: "deckBottom", count: 1 })
    assert(sDeck.players.p1.field.spirits.some((x) => x.instanceId === gabD.instanceId), "RV009-e3: 相手効果デッキバウンスで場に残る")
    assert(gabD.isRested === true && sDeck.players.p1.hand.length === 1, "RV009-e3: デッキバウンス残存で疲労＆1ドロー")

    // 6d. 相手の効果によるコア除去での消滅 → 場には残らないが1ドローする（Q6619・thenOnlyOnVanishByOpponent）
    const sVan = game("rv009-vanish")
    const gabV = putSpirit(sVan, "p1", RV009, 4) // Lv3（4コア）
    const oppSrcV = putSpirit(sVan, "p2", RED_VANILLA, 1)
    resolveAction(sVan, "p2", oppSrcV, { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", count: 4 })
    assert(!sVan.players.p1.field.spirits.some((x) => x.instanceId === gabV.instanceId), "Q6619: 消滅時はフィールドに残らない")
    assert(sVan.players.p1.trashCards.includes(RV009), "Q6619: 消滅してトラッシュへ行く")
    assert(sVan.players.p1.hand.length === 1, "Q6619: 消滅前Lv3のため1ドローだけは発揮する")

    // 6e. 不発ケース：Lv2での破壊/消滅、BP比較破壊、自分効果破壊
    const sLv2Des = game("rv009-lv2-des")
    const gab2 = putSpirit(sLv2Des, "p1", RV009, 2) // Lv2
    destroySpirit(sLv2Des, "p1", gab2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!sLv2Des.players.p1.field.spirits.some((x) => x.instanceId === gab2.instanceId) && sLv2Des.players.p1.hand.length === 0, "Lv2は相手効果破壊で残らずドローしない")

    const sLv2Van = game("rv009-lv2-van")
    const gab2V = putSpirit(sLv2Van, "p1", RV009, 2) // Lv2
    const oppSrc2V = putSpirit(sLv2Van, "p2", RED_VANILLA, 1)
    resolveAction(sLv2Van, "p2", oppSrc2V, { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", count: 2 })
    assert(!sLv2Van.players.p1.field.spirits.some((x) => x.instanceId === gab2V.instanceId) && sLv2Van.players.p1.hand.length === 0, "Lv2は相手効果消滅でドローしない")

    const sBat = game("rv009-battle")
    const gabB = putSpirit(sBat, "p1", RV009, 4) // Lv3
    destroySpirit(sBat, "p1", gabB.instanceId, "destroy", { bpCompare: true, sourcePid: "p2" })
    assert(!sBat.players.p1.field.spirits.some((x) => x.instanceId === gabB.instanceId) && sBat.players.p1.hand.length === 0, "バトル破壊は対象外")

    const sOwn = game("rv009-own")
    const gabO = putSpirit(sOwn, "p1", RV009, 4) // Lv3
    destroySpirit(sOwn, "p1", gabO.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!sOwn.players.p1.field.spirits.some((x) => x.instanceId === gabO.instanceId) && sOwn.players.p1.hand.length === 0, "自分効果破壊は対象外")
}

console.log("part1902 OK")
