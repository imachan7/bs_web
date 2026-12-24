// smoke パート1958（プロモ4枚：P17-06 創造神ロロ / P17-07 生還者ティベリウス / PX17-05 煌空帝ル・シエル / SJ17-10 紫骸旅団 黒竜サイファードラゴン）
// Q18012 / Q18013 / Q18017 / Q18019 / Q18024 / Q18548 / Q18550 / Q18733
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameAction, GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { effectiveCost } from "../../shared/cost"
import { instanceSymbolCount, instanceSymbolUnits } from "../../shared/rules/symbols"
import { summonDenial } from "../../server/src/logic/summonGate"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { kourinCheck } from "../../shared/rules/kourin"

const LOLO = "P17-06" // 創造神ロロ（6色・メイン《煌臨：「道化神」/「探索者」》・6色1シンボル）
const TIBERIUS = "P17-07" // 生還者ティベリウス（青・緑扱い・破壊耐性・緑/青煌臨重ね時スピリット効果召喚封じ）
const LUCIEL = "PX17-05" // 煌空帝ル・シエル（白・白＆コスト6以上煌臨・誕晶神はソウルコア不要・煌臨元2枚までデッキ下→同数相手スピリットデッキ下）
const CIPHER = "SJ17-10" // 紫骸旅団 黒竜サイファードラゴン（紫・【アクセル】持ち煌臨・煌臨元1枚手元＆無料発揮・Lv2アタックバトル終了時手元破棄→ライフ）

const EDWICK = "BS40-004" // 赤の探索者エドウィック（赤・コスト3・「探索者」）
const GINGER_XX = "BS40-XX01" // 道化神ギンガー（青・コスト8・「道化神」）
const JUNO = "BS40-CP03" // 輝石十二晶 六月女神ユノー（白・コスト6・系統：誕晶神）
const RED_KOURIN = "BS40-008" // 煌速龍マッハドラゴン（赤・コスト6・フラッシュ《煌臨：コスト3以上》）
const BLUE_KOURIN = "BS40-064" // 鯱鎧のハイラム（青・コスト6・フラッシュ《煌臨：コスト3以上》）
const ACCEL_MAIN = "BS37-012" // 庚の加速龍タービュランス（赤・メイン【アクセル】2ドロー）
const ACCEL_FLASH = "BS37-004" // 音速の突撃兵（赤・フラッシュ【アクセル】自スピリットBP+5000）
const BURST_SPIRIT = "BS40-RV008" // バースト：相手アタック後に召喚される白スピリット
const RED_BLUE_BRAVE = "BS39-048" // 雷魔神（赤・コスト4・軽減：赤1青1・ブレイヴ）
const HACHI = "BS34-039" // 源氏八騎 八龍（白・Lv2・symbolCopy）
const GENJI_1 = "BS31-041" // 源氏八騎 日数ディフェンダー（白・「源氏」）
const KOMA = "PB16-DD01" // 光魔神（ブレイヴ・symbolAddFromOwn）
const RED_GOD = "BS37-X01" // 寅の十二神皇リボル・ティーガ（赤・神皇）
const PURPLE_GOD = "BS36-X02" // 辰の十二神皇ウロヴォリアス（紫・神皇）
const ASHURA = "SJ15-09" // 戦国龍皇バーニング・ソウルドラゴン（赤・destroy.addToSelf）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LOLO).name === "創造神ロロ", "LOLO確認")
    assert(getCard(TIBERIUS).name === "生還者ティベリウス", "TIBERIUS確認")
    assert(getCard(LUCIEL).name === "煌空帝ル・シエル", "LUCIEL確認")
    assert(getCard(CIPHER).name === "紫骸旅団 黒竜サイファードラゴン", "CIPHER確認")
    assert(getCard(EDWICK).name.includes("探索者"), "EDWICK確認")
    assert(getCard(GINGER_XX).name.includes("道化神"), "GINGER_XX確認")
    assert(getCard(JUNO).family.includes("誕晶神") && getCard(JUNO).colors.includes("white") && getCard(JUNO).cost >= 6, "JUNO確認")
    assert(getCard(RED_KOURIN).colors.includes("red"), "RED_KOURIN確認")
    assert(getCard(BLUE_KOURIN).colors.includes("blue"), "BLUE_KOURIN確認")
    assert(getCard(ACCEL_MAIN).effects.some((e) => e.kind === "handActivated" && e.timing === "main"), "ACCEL_MAIN確認")
    assert(getCard(ACCEL_FLASH).effects.some((e) => e.kind === "handActivated" && e.timing === "flash"), "ACCEL_FLASH確認")
    assert(getCard(BURST_SPIRIT).type === "spirit", "BURST_SPIRIT確認")
    assert(getCard(RED_BLUE_BRAVE).type === "brave" && getCard(RED_BLUE_BRAVE).reduction.includes("red") && getCard(RED_BLUE_BRAVE).reduction.includes("blue"), "RED_BLUE_BRAVE確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function act(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}${err ? `: ${err}` : ""}`)
}

function startAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.phase = "attack"
    s.turnPlayer = attackerPid
    act(s, attackerPid, { type: "attack", instanceId: attackerId }, "アタック宣言成功")
    assert(s.battle !== null && s.isFlashTiming, "アタック後フラッシュに入ること")
}

// =========================================================================
// 1. P17-06 創造神ロロ — F17-1 メインステップ《煌臨》
// =========================================================================
console.log("=== 1. P17-06 F17-1: メインステップ《煌臨》の可否・実行・AI合法手 ===")
{
    const s = game("p17-06-main-kourin")
    const edwick = put(s, "p1", EDWICK, 2)
    const ginger = put(s, "p1", GINGER_XX, 2)
    const vanilla = put(s, "p1", VANILLA, 2)
    s.players.p1.hand = [LOLO, RED_KOURIN]

    // 自分メインステップ：P17-06 は探索者・道化神のみ対象で煌臨可能、フラッシュ煌臨は不可
    const loloOpts = handUsageOptions(viewFor(s, { kind: "player", pid: "p1" }), "p1", 0)
    const loloKourin = loloOpts.find((o) => o.kind === "kourin")
    assert(loloKourin !== undefined && loloKourin.usable, "メインステップで P17-06 の煌臨が使える")
    assert(loloKourin!.candidateIds.includes(edwick.instanceId), "探索者が候補に含まれる")
    assert(loloKourin!.candidateIds.includes(ginger.instanceId), "道化神が候補に含まれる")
    assert(!loloKourin!.candidateIds.includes(vanilla.instanceId), "非対象バニラは候補外")

    const redKourinOpts = handUsageOptions(viewFor(s, { kind: "player", pid: "p1" }), "p1", 1)
    const redKourinOpt = redKourinOpts.find((o) => o.kind === "kourin")
    assert(redKourinOpt !== undefined && !redKourinOpt.usable, "フラッシュ煌臨はメインステップでは使えない")

    // AI 合法手にメインステップ煌臨が含まれる
    const moves = enumerateLegalMoves(s, "p1")
    assert(moves.some((m) => m.action.type === "kourin" && m.action.handIndex === 0 && m.action.targetInstanceId === edwick.instanceId), "AIメインステップ合法手に P17-06 煌臨が含まれる")

    // 実際に探索者へ煌臨する（バトルなし・フラッシュなし）
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: edwick.instanceId }, "P17-06 メインステップ煌臨成功")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュへ移動")
    const stacked = s.players.p1.field.spirits.find((sp) => sp.cardId === LOLO)
    assert(stacked !== undefined && stacked.kourinOrigins?.includes(EDWICK) === true, "P17-06 が探索者の上に重なり煌臨元を持つ")

    // 道化神へもメインステップ煌臨できる
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand.unshift(LOLO)
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ginger.instanceId }, "P17-06 道化神へメインステップ煌臨成功")
}

{
    // メインステップ以外（アタックステップフラッシュ・相手ターン・pendingChoice中）では使えない
    const s = game("p17-06-timing-neg")
    const edwick = put(s, "p1", EDWICK, 2)
    const attacker = put(s, "p1", VANILLA, 2)
    s.players.p1.hand = [LOLO]

    // pendingChoice 中は不可
    const pendingOpts = handUsageOptions(viewFor(s, { kind: "player", pid: "p1" }), "p1", 0, { pendingChoice: true })
    assert(!pendingOpts.find((o) => o.kind === "kourin")!.usable, "pendingChoice中は不可")

    // アタックステップ・フラッシュ（自分ターン）では不可
    startAttackFlash(s, "p1", attacker.instanceId)
    act(s, "p2", { type: "pass" }, "p2フラッシュパス")
    assert(s.priorityPlayer === "p1", "p1にフラッシュ優先権")
    const flashCheck = kourinCheck(s, "p1", 0)
    assert(typeof flashCheck === "string", "アタックステップのフラッシュではメイン煌臨不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: edwick.instanceId }) !== null, "実行も拒否される")

    // 相手ターン・メインステップでは不可
    const s2 = game("p17-06-opp-main")
    put(s2, "p1", EDWICK, 2)
    s2.players.p1.hand = [LOLO]
    s2.turnPlayer = "p2"
    s2.phase = "main"
    assert(typeof kourinCheck(s2, "p1", 0) === "string", "相手メインステップではメイン煌臨不可")
}

// =========================================================================
// 2. P17-06 創造神ロロ — F17-2 6色1シンボル・他煌臨中への追加・Lv3耐性
// =========================================================================
console.log("=== 2. P17-06 F17-2: 6色1シンボル（Q18024）・Lv2他煌臨中追加・Lv3耐性 ===")
{
    const s = game("p17-06-symbols")
    const lolo = put(s, "p1", LOLO, 1) // Lv1

    // シンボル数は1つ
    assert(instanceSymbolCount(lolo) === 1, `P17-06 のシンボル数は1（実際: ${instanceSymbolCount(lolo)}）`)

    // 軽減：赤も青も軽減できるが、赤1青1の雷魔神（コスト4）は1つしか軽減できない（Q18024）
    assert(effectiveCost(s, "p1", getCard(EDWICK)) === 2, "赤軽減1（3→2）")
    assert(effectiveCost(s, "p1", getCard(TIBERIUS)) === 2, "青/緑軽減1（3→2）")
    assert(effectiveCost(s, "p1", getCard(RED_BLUE_BRAVE)) === 3, `Q18024: 6色1シンボルで赤1青1軽減は1だけ軽減（4→3、実際: ${effectiveCost(s, "p1", getCard(RED_BLUE_BRAVE))}）`)

    // 2体目の P17-06 を置くと、雷魔神は2軽減（4→2）
    put(s, "p1", LOLO, 1)
    assert(effectiveCost(s, "p1", getCard(RED_BLUE_BRAVE)) === 2, "6色1シンボル×2で赤1青1は2軽減（4→2）")
    s.players.p1.field.spirits.pop() // 2体目を除去
    refreshLevelAsOverrides(s)

    // ライフダメージは1点（6点ではない）
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "attack", instanceId: lolo.instanceId }, "ロロアタック")
    act(s, "p2", { type: "pass" }, "p2フラッシュパス")
    act(s, "p1", { type: "pass" }, "p1フラッシュパス")
    act(s, "p2", { type: "takeLife" }, "ブロックしない")
    assert(s.players.p2.life === lifeBefore - 1, `6色1シンボルのライフダメージは1点（${lifeBefore}→${s.players.p2.life}）`)
}

{
    // Lv2・Lv3: このスピリット以外の【煌臨中】の自分スピリットすべてに6色1シンボル追加
    const s = game("p17-06-lv2-grant")
    const lolo = put(s, "p1", LOLO, 1) // Lv1
    lolo.kourinOrigins = [EDWICK] // 自分も煌臨中にして excludeSelf を確認
    const otherKourin = put(s, "p1", RED_KOURIN, 1) // 赤シンボル1つ
    otherKourin.kourinOrigins = [EDWICK]
    const nonKourin = put(s, "p1", VANILLA, 1) // 煌臨中ではない
    refreshLevelAsOverrides(s)

    // Lv1 のときは追加されない
    assert(instanceSymbolCount(lolo) === 1, "Lv1: ロロ自身は1")
    assert(instanceSymbolCount(otherKourin) === 1, "Lv1: 他の煌臨中も増えない")
    assert(instanceSymbolCount(nonKourin) === 1, "Lv1: 非煌臨中も増えない")

    // Lv2（コア3個）にすると、他の煌臨中だけ +1（ロロ自身と非煌臨中は増えない）
    lolo.cores = 3
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(lolo) === 1, "Lv2: ロロ自身には追加されない（excludeSelf）")
    assert(instanceSymbolCount(otherKourin) === 2, `Lv2: 他の煌臨中に6色1シンボルが追加され合計2（実際: ${instanceSymbolCount(otherKourin)}）`)
    assert(instanceSymbolCount(nonKourin) === 1, "Lv2: 非煌臨中には追加されない")

    // 追加された6色シンボルが青軽減にも使える
    assert(effectiveCost(s, "p1", getCard(RED_BLUE_BRAVE)) === 2, "追加された6色シンボルが青軽減にも使える")
}

{
    // 【煌臨中】Lv3: 相手の効果を受けない（Lv2や非煌臨中は受ける）
    const s1 = game("p17-06-lv3-immune")
    const lolo = put(s1, "p1", LOLO, 6)
    lolo.kourinOrigins = [EDWICK]
    const oppSrc1 = put(s1, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s1)
    resolveAction(s1, "p2", oppSrc1, { type: "destroy", count: 1 })
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === lolo.instanceId), "Lv3・煌臨中は相手破壊を受けない")

    // Lv2（コア3）は破壊される
    const s2 = game("p17-06-lv2-not-immune")
    const loloLv2 = put(s2, "p1", LOLO, 3)
    loloLv2.kourinOrigins = [EDWICK]
    const oppSrc2 = put(s2, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1 })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === loloLv2.instanceId), "Lv2は耐性なし（破壊される）")

    // Lv3 でも非煌臨中は破壊される
    const s3 = game("p17-06-lv3-no-kourin")
    const loloPlain = put(s3, "p1", LOLO, 6)
    const oppSrc3 = put(s3, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p2", oppSrc3, { type: "destroy", count: 1 })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === loloPlain.instanceId), "非煌臨中は耐性なし（破壊される）")
}

// =========================================================================
// 3. P17-07 生還者ティベリウス — 緑扱い・破壊耐性・F17-3 スピリット効果召喚封じ
// =========================================================================
console.log("=== 3. P17-07 F17-3: 緑扱い（Q18012/Q18013）・破壊耐性・スピリット効果召喚封じ ===")
{
    const s = game("p17-07-color-immunity")
    const tib = put(s, "p1", TIBERIUS, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)

    // Q18012: 青かつ緑として扱う
    const units = instanceSymbolUnits(tib)
    assert(units.length === 1 && units[0]!.includes("blue") && units[0]!.includes("green"), `Q18012: シンボル1つが青と緑の両方（実際: ${JSON.stringify(units)}）`)
    // Q18013: 軽減は緑か青のどちらか1つだけ（2体目のティベリウスはコスト3・軽減緑1青2 → コスト2）
    assert(effectiveCost(s, "p1", getCard(TIBERIUS)) === 2, `Q18013: ティベリウス1体で緑青両方同時には軽減しない（3→2、実際: ${effectiveCost(s, "p1", getCard(TIBERIUS))}）`)

    // 相手の効果で破壊されない
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === tib.instanceId), "相手の効果で破壊されない")
}

{
    // Lv2・Lv3『お互いのアタックステップ』緑/青《煌臨》重ね時：このターン相手は効果でスピリットカードを召喚できない
    const s = game("p17-07-no-effect-summon")
    const tib = put(s, "p1", TIBERIUS, 2) // Lv2
    const attacker = put(s, "p1", VANILLA, 2)
    s.players.p1.hand = [BLUE_KOURIN]
    s.players.p2.hand = [VANILLA, RED_BLUE_BRAVE]
    placeBurst(s, "p2", BURST_SPIRIT)

    startAttackFlash(s, "p1", attacker.instanceId)
    if (s.pendingChoice?.kind === "option") {
        act(s, "p2", { type: "resolveChoice" }, "バーストを見送る")
    }
    act(s, "p2", { type: "pass" }, "p2フラッシュパス")

    // p1 がティベリウス（Lv2）に青の煌臨（BS40-064）を重ねる
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: tib.instanceId }, "ティベリウスへ青煌臨成功")

    // 相手の効果によるスピリット召喚は封じられている
    const oppSpiritDenial = summonDenial(s, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" })
    assert(oppSpiritDenial !== null, "相手の効果によるスピリット召喚が封じられている")
    const oppBurstDenial = summonDenial(s, { pid: "p2", cardId: BURST_SPIRIT, from: "burst", cause: "effect" })
    assert(oppBurstDenial !== null, "相手のバーストからのスピリット召喚も封じられている")

    // 相手の効果によるブレイヴ召喚は封じられない
    const oppBraveDenial = summonDenial(s, { pid: "p2", cardId: RED_BLUE_BRAVE, from: "hand", cause: "effect" })
    assert(oppBraveDenial === null, `相手の効果によるブレイヴ召喚は封じられない: ${oppBraveDenial ?? ""}`)

    // 相手の通常召喚は封じられない（cause: "normal"）
    const oppNormalDenial = summonDenial(s, { pid: "p2", cardId: VANILLA, from: "hand", cause: "normal", paid: true })
    assert(oppNormalDenial === null, `相手の通常召喚は封じられない: ${oppNormalDenial ?? ""}`)

    // 自分の効果によるスピリット召喚は封じられない
    const ownSpiritDenial = summonDenial(s, { pid: "p1", cardId: VANILLA, from: "hand", cause: "effect" })
    assert(ownSpiritDenial === null, `自分の効果によるスピリット召喚は封じられない: ${ownSpiritDenial ?? ""}`)

    // ターン終了後は解除される
    endTurn(s)
    assert(summonDenial(s, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) === null, "次ターンには相手のスピリット効果召喚封じが解除される")
}

{
    // 非対象：Lv1 のティベリウスでは発動しない／赤の煌臨では発動しない
    const sLv1 = game("p17-07-lv1-neg")
    const tib1 = put(sLv1, "p1", TIBERIUS, 1) // Lv1
    const atk1 = put(sLv1, "p1", VANILLA, 2)
    sLv1.players.p1.hand = [BLUE_KOURIN]
    startAttackFlash(sLv1, "p1", atk1.instanceId)
    act(sLv1, "p2", { type: "pass" }, "p2パス")
    act(sLv1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: tib1.instanceId }, "Lv1に青煌臨")
    assert(summonDenial(sLv1, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) === null, "Lv1では封じが発動しない")

    const sRed = game("p17-07-red-neg")
    const tib2 = put(sRed, "p1", TIBERIUS, 2) // Lv2
    const atk2 = put(sRed, "p1", VANILLA, 2)
    sRed.players.p1.hand = [RED_KOURIN]
    startAttackFlash(sRed, "p1", atk2.instanceId)
    act(sRed, "p2", { type: "pass" }, "p2パス")
    act(sRed, "p1", { type: "kourin", handIndex: 0, targetInstanceId: tib2.instanceId }, "Lv2に赤煌臨")
    assert(summonDenial(sRed, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) === null, "赤の煌臨では封じが発動しない")
}

// =========================================================================
// 4. PX17-05 煌空帝ル・シエル — 誕晶神ソウルコア不要（Q18548）＆ F17-6 煌臨元デッキ下戻し（Q18550）
// =========================================================================
console.log("=== 4. PX17-05 F17-6: 誕晶神ソウルコア不要（Q18548）・煌臨元デッキ下戻し＋同数相手戻し（Q18550） ===")
{
    // Q18548: 誕晶神にはソウルコアをトラッシュに置かずに重ねられるが、ソウルコアがトラッシュにあると重ねられない
    const s = game("px17-05-soul-keep")
    const juno = put(s, "p1", JUNO, 2)
    const atk = put(s, "p1", VANILLA, 2)
    s.players.p1.hand = [LUCIEL]
    startAttackFlash(s, "p1", atk.instanceId)
    act(s, "p2", { type: "pass" }, "p2パス")

    // ソウルコアがトラッシュにあると不可（Q18548）
    s.players.p1.soulCore = { zone: "trash" }
    assert(typeof kourinCheck(s, "p1", 0) === "string", "Q18548: ソウルコアがトラッシュにあると誕晶神にも煌臨できない")

    // リザーブにあれば、ソウルコアを置かずに重ねられる
    s.players.p1.soulCore = { zone: "reserve" }
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: juno.instanceId }, "誕晶神への煌臨成功")
    assert(s.players.p1.soulCore.zone === "reserve", "誕晶神への煌臨ではソウルコアがリザーブに残る")
}

{
    // Q18550: 煌臨元2枚ある状態で1枚だけ戻し、相手スピリット1体だけデッキ下に戻す（対話モード）
    const s = game("px17-05-return-1", true)
    const juno = put(s, "p1", JUNO, 2)
    juno.kourinOrigins = [EDWICK] // 合計2枚の煌臨元（JUNO + EDWICK）になる
    const atk = put(s, "p1", VANILLA, 2)
    const opp1 = put(s, "p2", EDWICK, 1)
    put(s, "p2", TIBERIUS, 1)
    s.players.p1.hand = [LUCIEL]
    const p1DeckBefore = s.players.p1.deck.length
    const p2DeckBefore = s.players.p2.deck.length

    startAttackFlash(s, "p1", atk.instanceId)
    act(s, "p2", { type: "pass" }, "p2パス")
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: juno.instanceId }, "ル・シエル煌臨")

    // 誕晶神のソウルコア置き先選択（トラッシュに置かない）
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("トラッシュに置かない")) {
        act(s, "p1", { type: "resolveChoice", option: "トラッシュに置かない" }, "ソウルコアをトラッシュに置かない")
    }

    // 任意効果の発動確認（使う）
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.confirm === true, `任意トリガー確認待ち: ${s.pendingChoice?.prompt}`)
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "煌臨時効果を使う")

    // 煌臨元1枚目を選び、2枚目は完了 → 1枚だけデッキ下へ
    assert(s.pendingChoice?.kind === "option", `煌臨元選択待ち: ${s.pendingChoice?.kind}`)
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "煌臨元1枚目を選ぶ")
    assert(s.pendingChoice?.kind === "option", "煌臨元2枚目選択待ち（完了可）")
    act(s, "p1", { type: "resolveChoice" }, "1枚で完了")

    // 相手スピリット1体を選ぶ
    assert(s.pendingChoice?.kind === "target", `相手スピリット1体選択待ち: ${s.pendingChoice?.kind}`)
    act(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId }, "相手スピリット1体を戻す")
    assert(s.pendingChoice === null, "選択完了")

    assert(s.players.p1.deck.length === p1DeckBefore + 1, "Q18550: 自分のデッキ下に1枚戻った")
    assert(s.players.p2.deck.length === p2DeckBefore + 1, "Q18550: 相手のデッキ下に1枚戻った")
    assert(s.players.p2.field.spirits.length === 1, "相手スピリットは1体残る")
}

{
    // 2枚戻し：自分の煌臨元2枚の順番選択（orderPick）＋相手スピリット2体をデッキ下へ
    const s = game("px17-05-return-2", true)
    const juno = put(s, "p1", JUNO, 2)
    juno.kourinOrigins = [EDWICK]
    const atk = put(s, "p1", VANILLA, 2)
    put(s, "p2", EDWICK, 1)
    put(s, "p2", TIBERIUS, 1)
    s.players.p1.hand = [LUCIEL]
    const p1DeckBefore = s.players.p1.deck.length
    const p2DeckBefore = s.players.p2.deck.length

    startAttackFlash(s, "p1", atk.instanceId)
    act(s, "p2", { type: "pass" }, "p2パス")
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: juno.instanceId }, "ル・シエル煌臨")

    // 誕晶神のソウルコア置き先選択（トラッシュに置かない）
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("トラッシュに置かない")) {
        act(s, "p1", { type: "resolveChoice", option: "トラッシュに置かない" }, "ソウルコアをトラッシュに置かない")
    }

    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.confirm === true, "任意トリガー待ち")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "使う")
    assert(s.pendingChoice?.kind === "option", "煌臨元1枚目")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "1枚目")
    assert(s.pendingChoice?.kind === "option", "煌臨元2枚目")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "2枚目")

    // 自分の煌臨元2枚のデッキ下順番選択
    assert(s.pendingChoice?.orderPick !== undefined, `煌臨元の順番選択待ち: ${JSON.stringify(s.pendingChoice?.prompt)}`)
    const ownKeys = s.pendingChoice!.orderPick!.keys
    act(s, "p1", { type: "resolveChoice", order: [ownKeys[1]!, ownKeys[0]!] }, "煌臨元の順番を決定")

    // 相手スピリット2体をデッキ下へ戻す（2体とも戻る）
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        if (pc.orderPick !== undefined) {
            act(s, "p1", { type: "resolveChoice", order: [...pc.orderPick.keys] }, "相手デッキ下順番決定")
        } else if (pc.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: pc.candidates[0]! }, "相手スピリット対象選択")
        } else {
            throw new Error(`想定外の選択待ち: ${pc.kind} / ${pc.prompt}`)
        }
    }
    assert(s.players.p1.deck.length === p1DeckBefore + 2, "自分のデッキ下に2枚戻った")
    assert(s.players.p2.deck.length === p2DeckBefore + 2, "相手のデッキ下に2枚戻った")
    assert(s.players.p2.field.spirits.length === 0, "相手スピリット2体とも戻った")
}

// =========================================================================
// 5. SJ17-10 紫骸旅団 黒竜サイファードラゴン — F17-7 手元置き＆【アクセル】無料発揮（Q18733）・バトル終了時ライフ
// =========================================================================
console.log("=== 5. SJ17-10 F17-7: 【アクセル】持ち煌臨・煌臨元手元置き＆メイン/フラッシュ無料発揮（Q18733）・Lv2アタック時 ===")
{
    // 非【アクセル】持ちには煌臨できない
    const s = game("sj17-10-filter")
    const vanilla = put(s, "p1", VANILLA, 2)
    const accelSp = put(s, "p1", ACCEL_MAIN, 2)
    s.players.p1.hand = [CIPHER]
    startAttackFlash(s, "p1", vanilla.instanceId)
    act(s, "p2", { type: "pass" }, "p2パス")
    const chk = kourinCheck(s, "p1", 0)
    assert(typeof chk !== "string" && chk.candidates.some((c) => c.instanceId === accelSp.instanceId) && !chk.candidates.some((c) => c.instanceId === vanilla.instanceId), "【アクセル】持ちのみ煌臨対象")
}

{
    // Q18733: 煌臨元（メイン【アクセル】2ドロー）を手元に置き、コストを支払わず発揮して手元に残る
    const s = game("sj17-10-main-accel", true)
    const accelSp = put(s, "p1", ACCEL_MAIN, 2)
    const atk = put(s, "p1", VANILLA, 2)
    // すでに手元に同名カードがあっても lastMovedOnly で既存手元は選べないことも同時検証
    s.players.p1.tegamoto = [ACCEL_MAIN]
    s.players.p1.hand = [CIPHER]
    const handBefore = s.players.p1.hand.length - 1

    startAttackFlash(s, "p1", atk.instanceId)
    act(s, "p2", { type: "pass" }, "p2パス")
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: accelSp.instanceId }, "サイファードラゴン煌臨")
    const reserveAfterKourin = s.players.p1.reserve

    // 煌臨元は1枚なので自動で手元へ移動し、useAccel の任意選択が出る（候補は新しく置かれた1枚のみ）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "tegamoto", `手元アクセル選択待ち: ${s.pendingChoice?.kind} / ${s.pendingChoice?.cardZone}`)
    assert(s.pendingChoice!.cardIndices?.length === 1, `既存同名手元は対象外で候補1枚のみ（実際: ${s.pendingChoice!.cardIndices?.length}）`)
    assert(s.pendingChoice!.cardIndices![0] === 1, `新しく置かれた末尾index=1のみ候補（実際: ${s.pendingChoice!.cardIndices![0]}）`)
    act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }, "メイン【アクセル】を無料発揮")
    assert(s.pendingChoice === null, "選択完了")

    assert(s.players.p1.hand.length === handBefore + 2, `Q18733: メイン【アクセル】で2枚ドロー（${handBefore}→${s.players.p1.hand.length}）`)
    assert(s.players.p1.tegamoto.length === 2, "効果発揮後も手元に留まる（2枚のまま）")
    assert(s.players.p1.reserve === reserveAfterKourin, "コストを支払わずに発揮（アクセル分でリザーブ減らない）")
}

{
    // フラッシュ【アクセル】（BP+5000）を無料発揮＆辞退ケース＆非アクセル煌臨元は既存手元アクセルを選べない
    const sFlash = game("sj17-10-flash-accel", true)
    const accelFlash = put(sFlash, "p1", ACCEL_FLASH, 2)
    const atk = put(sFlash, "p1", VANILLA, 2)
    sFlash.players.p1.hand = [CIPHER]
    startAttackFlash(sFlash, "p1", atk.instanceId)
    act(sFlash, "p2", { type: "pass" }, "p2パス")
    act(sFlash, "p1", { type: "kourin", handIndex: 0, targetInstanceId: accelFlash.instanceId }, "フラッシュアクセル上に煌臨")
    assert(sFlash.pendingChoice?.kind === "card", "フラッシュアクセル選択待ち")
    act(sFlash, "p1", { type: "resolveChoice", cardIndex: sFlash.pendingChoice!.cardIndices![0]! }, "フラッシュ【アクセル】発揮")
    assert(sFlash.players.p1.tegamoto.includes(ACCEL_FLASH), "フラッシュアクセルも手元に留まる")
    assert(sFlash.timedEffects.some((te) => te.content.some((c) => c.type === "bp" && c.amount === 5000)), "BP+5000 が発揮された")

    // 辞退ケース
    const sDecline = game("sj17-10-decline", true)
    const accelDecl = put(sDecline, "p1", ACCEL_MAIN, 2)
    const atk2 = put(sDecline, "p1", VANILLA, 2)
    sDecline.players.p1.hand = [CIPHER]
    startAttackFlash(sDecline, "p1", atk2.instanceId)
    act(sDecline, "p2", { type: "pass" }, "p2パス")
    act(sDecline, "p1", { type: "kourin", handIndex: 0, targetInstanceId: accelDecl.instanceId }, "煌臨")
    assert(sDecline.pendingChoice?.kind === "card", "選択待ち")
    act(sDecline, "p1", { type: "resolveChoice" }, "発揮しない")
    assert(sDecline.players.p1.hand.length === 0 && sDecline.players.p1.tegamoto.length === 1, "辞退時はドローせず手元にのみ置かれる")

    // 非アクセル煌臨元を手元に置いたとき、既存手元にアクセルがあっても選べない
    const sNonAccel = game("sj17-10-non-accel-origin", true)
    const host = put(sNonAccel, "p1", ACCEL_MAIN, 2)
    host.kourinOrigins = [VANILLA] // 2枚の煌臨元（ACCEL_MAIN と VANILLA）
    const atk3 = put(sNonAccel, "p1", VANILLA, 2)
    sNonAccel.players.p1.tegamoto = [ACCEL_MAIN] // 既存手元にアクセルあり
    sNonAccel.players.p1.hand = [CIPHER]
    startAttackFlash(sNonAccel, "p1", atk3.instanceId)
    act(sNonAccel, "p2", { type: "pass" }, "p2パス")
    act(sNonAccel, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }, "煌臨")
    assert(sNonAccel.pendingChoice?.kind === "option", "煌臨元選択待ち")
    const vanillaOpt = sNonAccel.pendingChoice!.options!.find((o) => o.includes("ロクケラトプス"))
    assert(vanillaOpt !== undefined, "煌臨元候補にバニラがある")
    act(sNonAccel, "p1", { type: "resolveChoice", option: vanillaOpt! }, "バニラを手元に置く")
    assert(sNonAccel.pendingChoice === null, "非アクセルを置いたときは既存手元のアクセルの発揮選択が出ない")
}

{
    // Lv2・Lv3 アタック時：バトル終了時、手元1枚破棄で相手ライフ1個をリザーブへ（Lv1・手元0枚では不発）
    const s = game("sj17-10-attack-lv2")
    const cipher = put(s, "p1", CIPHER, 3) // Lv2
    const blocker = put(s, "p2", JUNO, 1) // BP6000（サイファーBP8000が勝つ）
    s.players.p1.tegamoto = [ACCEL_MAIN]
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve

    startAttackFlash(s, "p1", cipher.instanceId)
    act(s, "p2", { type: "pass" }, "p2パス")
    act(s, "p1", { type: "pass" }, "p1パス")
    act(s, "p2", { type: "block", instanceId: blocker.instanceId }, "相手ブロック")
    act(s, "p2", { type: "pass" }, "バトルフラッシュp2パス")
    act(s, "p1", { type: "pass" }, "バトルフラッシュp1パス")

    assert(s.players.p1.tegamoto.length === 0, "バトル終了時に手元1枚を破棄")
    assert(s.players.p1.trashCards.includes(ACCEL_MAIN), "破棄されたカードがトラッシュにある")
    // バトル破壊されたブロッカーのコア1個 + ライフ1個 = リザーブ+2
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.reserve === reserveBefore + 2, `相手ライフ1個がリザーブに置かれた（life:${lifeBefore}→${s.players.p2.life}, reserve:${reserveBefore}→${s.players.p2.reserve}）`)

    // Lv1 では発動しない
    const sLv1 = game("sj17-10-attack-lv1")
    const cipher1 = put(sLv1, "p1", CIPHER, 1) // Lv1
    const blocker1 = put(sLv1, "p2", JUNO, 2) // BP9000
    sLv1.players.p1.tegamoto = [ACCEL_MAIN]
    const life1 = sLv1.players.p2.life
    startAttackFlash(sLv1, "p1", cipher1.instanceId)
    act(sLv1, "p2", { type: "pass" }, "p2パス")
    act(sLv1, "p1", { type: "pass" }, "p1パス")
    act(sLv1, "p2", { type: "block", instanceId: blocker1.instanceId }, "ブロック")
    act(sLv1, "p2", { type: "pass" }, "p2パス")
    act(sLv1, "p1", { type: "pass" }, "p1パス")
    assert(sLv1.players.p1.tegamoto.length === 1 && sLv1.players.p2.life === life1, "Lv1では手元破棄もライフ貫通もしない")
}

// =========================================================================
// 7. 6色シンボルが赤1色に潰れない確認（symbolCopy / symbolAddFromOwn / destroy.addToSelf）
// =========================================================================
console.log("=== 7. 6色シンボル保持：symbolCopy / symbolAddFromOwn / destroy.addToSelf ===")
{
    // ① symbolCopy（BS34-039 八龍）：6色シンボルを写した先で青の軽減に使える
    const s = game("p17-06-symbol-copy")
    const lolo = put(s, "p1", LOLO, 3) // Lv2（自分の【煌臨中】すべてに6色1シンボル追加）
    lolo.kourinOrigins = [EDWICK]
    const hachi = put(s, "p1", HACHI, 3) // Lv2・白2シンボル
    hachi.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: hachi.instanceId }
    hachi.kourinOrigins = [VANILLA] // 【煌臨中】なので6色シンボルが付く
    const genji = put(s, "p1", GENJI_1, 1) // 写し先（白1→白2＋6色1に上書き）
    refreshLevelAsOverrides(s)

    const genjiUnits = instanceSymbolUnits(genji)
    assert(genjiUnits.length === 3, `symbolCopy後のシンボル数は3（実測: ${genjiUnits.length}）`)
    assert(genjiUnits.some((u) => u.length === 6 && u.includes("blue")), "symbolCopy後の写し先も6色シンボルを保持する")
    // 場の青軽減に使えるシンボル：ロロ1 + 八龍1 + 写し先の源氏1 = 3（コスト6・青3軽減 → 3）
    assert(effectiveCost(s, "p1", getCard(BLUE_KOURIN)) === 3, `symbolCopy先で青軽減に使える（実測: ${effectiveCost(s, "p1", getCard(BLUE_KOURIN))}）`)
    // 写し先単体でも赤+青の軽減に使えるのは6色シンボル1つ分だけ（コスト4・赤1青1 → 3）
    s.players.p1.field.spirits = [genji]
    assert(effectiveCost(s, "p1", getCard(BLUE_KOURIN)) === 5, "写し先単体で青1軽減できる")
    assert(effectiveCost(s, "p1", getCard(RED_BLUE_BRAVE)) === 3, "写し先の6色シンボル1つは赤+青で1軽減だけ")
}

{
    // ② placeSymbolAddFromOwn（PB16-DD01 光魔神）：6色シンボルを足した先で青の軽減に使える
    const s = game("p17-06-symbol-add-from-own")
    const lolo = put(s, "p1", LOLO, 3) // Lv2
    lolo.kourinOrigins = [EDWICK]
    const left = put(s, "p1", RED_GOD, 1) // 赤・神皇
    left.kourinOrigins = [VANILLA] // 【煌臨中】なので6色シンボルが付く
    const right = put(s, "p1", PURPLE_GOD, 1) // 紫・神皇
    const koma = createInstance(KOMA, s.turn, 0)
    s.players.p1.field.combinedBraves.push(koma)
    left.braveRefs = [{ instanceId: koma.instanceId, slot: "left" }]
    right.braveRefs = [{ instanceId: koma.instanceId, slot: "right" }]
    refreshLevelAsOverrides(s)

    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: left.instanceId }, "光魔神合体アタック")
    const leftSixColors = instanceSymbolUnits(left).filter((u) => u.length === 6 && u.includes("blue")).length
    assert(leftSixColors === 2, `placeSymbolAddFromOwn で6色シンボルが追加され計2つになる（実測: ${leftSixColors}）`)
    // 場の青軽減に使えるシンボル：ロロ1 + leftの継続6色1 + symbolAddFromOwnで足した6色1 = 3（コスト6・青3軽減 → 3）
    assert(effectiveCost(s, "p1", getCard(BLUE_KOURIN)) === 3, `symbolAddFromOwnで足した6色シンボルが青軽減に使える（実測: ${effectiveCost(s, "p1", getCard(BLUE_KOURIN))}）`)
}

{
    // ③ destroy.ts の addToSelf（SJ15-09）：破壊したスピリットの6色シンボルをそのまま追加し青軽減に使える
    const s = game("p17-06-destroy-add-to-self")
    const self = put(s, "p1", ASHURA, 2) // 赤1シンボル
    self.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: self.instanceId }
    const lolo = put(s, "p1", LOLO, 3) // Lv2・【煌臨中】で6色シンボル1つを持つ
    lolo.kourinOrigins = [EDWICK]
    refreshLevelAsOverrides(s)

    s.battle = { attackerInstanceId: self.instanceId, blockerInstanceId: null, directed: false }
    const e = getCard(ASHURA).effects.find((x) => x.id === "SJ15-09-e1")
    if (!e || !("action" in e)) throw new Error("SJ15-09-e1 が無い")
    resolveAction(s, "p1", self, e.action)

    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === lolo.instanceId), "ロロが破壊された")
    const selfUnits = instanceSymbolUnits(self)
    assert(selfUnits.length === 2 && selfUnits.some((u) => u.length === 6 && u.includes("blue")), "破壊したロロの6色シンボルがそのまま追加された")
    assert(effectiveCost(s, "p1", getCard(BLUE_KOURIN)) === 5, `destroy.addToSelf で追加された6色シンボルが青軽減に使える（実測: ${effectiveCost(s, "p1", getCard(BLUE_KOURIN))}）`)
    assert(effectiveCost(s, "p1", getCard(RED_BLUE_BRAVE)) === 2, "自赤1＋追加6色1で赤+青を2軽減できる")
}

console.log("✅ part1958 完了")
