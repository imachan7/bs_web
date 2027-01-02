// smoke パート2251（CB09-X02・041・075・077 と F0911-24/11/22/23）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities } from "../../shared/rules"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const GRAND_ZIO = "CB09-X02"    // 仮面ライダーグランドジオウ（赤・コスト8・仮面）
const LEO = "CB09-041"          // レオ・ゾディアーツ（紫・コスト6・光導/冥主）
const HELHEIM = "CB09-075"      // ヘルヘイムの産物（黄・ネクサス・コスト4）
const ROCKET_KICK = "CB09-077"  // ライダーロケットドリル宇宙キック（白・マジック・コスト4）

const VANILLA = "BS01-002"      // ロクケラトプス（赤・コスト1・バニラ）
const KABUTO_HF2 = "CB10-011"   // 仮面ライダーカブト ハイパーフォーム ［2］（赤・コスト8・仮面・煌臨中ゲーム中1回）
const BLADE_KF = "CB08-X03"     // 仮面ライダーブレイド キングフォーム（黄・コスト8・仮面・フラッシュアタック時）
const GARREN = "CB08-046"       // 仮面ライダーギャレン（黄・コスト4・仮面・Lv3アタック時BP-10000破壊）
const ZERO_ONE = "CB09-X06"     // 仮面ライダーゼロワン ライジングホッパー（緑・コスト5・仮面・アタック/ブロック時）
const METEOR = "CB09-054"       // 仮面ライダーメテオ（白・コスト6・仮面・召喚/アタック時）
const ELEK = "CB09-049"         // 仮面ライダーフォーゼ エレキステイツ（白・コスト4・仮面・合体中アタック時）
const LIBRA = "CB09-034"        // リブラ・ゾディアーツ（紫・コスト3・召喚時）
const CANCER = "CB09-035"       // キャンサー・ゾディアーツ（紫・コスト4・Lv2-3アタック時コア2個除去）
const TAURUS = "CB10-040"       // タウラス・ゾディアーツ（紫・コスト8・コスト6以上対照）
const GAIM_ORANGE = "CB09-056"  // 仮面ライダー鎧武 オレンジアームズ ［2］（黄・コスト3・アームズ）
const GRIDON = "CB09-058"       // 仮面ライダーグリドン ドングリアームズ（黄・コスト4・アームズ）
const NADESHIKO = "CB09-048"    // 仮面ライダーなでしこ（白・コスト3・召喚時4枚オープン）
const CANT_BOUNCE = "BS45-007"  // 古龍エン・フレイバー（赤・コスト7・手札/デッキに戻らない）
const ARMOR_WHITE = "BS44-046"  // 機獣（白・Lv1-2重装甲：紫/緑/白）
const ARMOR_RED = "BS44-RV004"  // Lv2重装甲：赤/青
const ARMOR_YELLOW = "BS38-028" // 丁戦機ゲンドゥル（白・Lv1-2超装甲：紫/黄・Lv1 BP5000）
const BP_MINUS2 = "BS46-059"    // ペストコス（黄・コスト2・常時相手スピリットBP-2000）
const BRAVE4 = "BS10-068"       // ビーム・ビートル（緑・コスト4ブレイヴ・合体条件コスト4以上）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRAND_ZIO).name === "仮面ライダーグランドジオウ" && getCard(GRAND_ZIO).type === "spirit", "CB09-X02")
    assert(getCard(LEO).name === "レオ・ゾディアーツ" && getCard(LEO).type === "spirit", "CB09-041")
    assert(getCard(HELHEIM).name === "ヘルヘイムの産物" && getCard(HELHEIM).type === "nexus", "CB09-075")
    assert(getCard(ROCKET_KICK).name === "ライダーロケットドリル宇宙キック" && getCard(ROCKET_KICK).type === "magic", "CB09-077")
    assert(getCard(KABUTO_HF2).deckName === "仮面ライダーカブト ハイパーフォーム ［2］", "CB10-011")
    assert(getCard(LIBRA).name === "リブラ・ゾディアーツ" && getCard(LIBRA).cost === 3, "CB09-034")
    assert(getCard(CANCER).name === "キャンサー・ゾディアーツ" && getCard(CANCER).cost === 4, "CB09-035")
    assert(getCard(TAURUS).name === "タウラス・ゾディアーツ" && getCard(TAURUS).cost === 8, "CB10-040")
    assert(getCard(NADESHIKO).name === "仮面ライダーなでしこ", "CB09-048")
    assert(getCard(ARMOR_YELLOW).name === "丁戦機ゲンドゥル", "BS38-028")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    enableSoulCore(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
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

function toAttack(s: GameState, pid: PlayerId = "p1"): void {
    s.turnPlayer = pid
    s.phase = "attack"
}

// ============================================================
// 1. CB09-X02 仮面ライダーグランドジオウ（e1 煌臨 / e2 借り効果・F0911-24 / e3 煌臨元召喚）
// ============================================================
console.log("=== 1. CB09-X02 仮面ライダーグランドジオウ ===")
{
    // 1a. e1 煌臨：自分のターンのフラッシュで仮面＆コスト5以上に重ねられる／コスト4・非仮面は不可
    const s = game("x02-kourin")
    const base5 = put(s, "p1", ZERO_ONE, 2) // 仮面・コスト5
    const base4 = put(s, "p1", GARREN, 2)   // 仮面・コスト4
    const baseOther = put(s, "p1", CANT_BOUNCE, 2) // 非仮面・コスト7
    s.players.p1.hand = [GRAND_ZIO]
    toAttack(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: base5.instanceId }) === null, "X02 e1: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "X02 e1: 相手フラッシュパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base4.instanceId }) !== null, "X02 e1: コスト4の仮面には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseOther.instanceId }) !== null, "X02 e1: 非仮面には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base5.instanceId }) === null, "X02 e1: 仮面コスト5以上に煌臨できる")
    assert(base5.cardId === GRAND_ZIO && (base5.kourinOrigins?.length ?? 0) === 1, "X02 e1: 煌臨成立")

    // 1b. e2 Q13793：『アタック/ブロック時』(CB09-X06) と『召喚/アタック時』(CB09-054) も選んで発揮できる
    const s2 = game("x02-q13793-ab")
    const zio = put(s2, "p1", GRAND_ZIO, 1) // Lv1
    const oppSmall = put(s2, "p2", VANILLA, 1) // BP1000
    s2.players.p1.hand = [ZERO_ONE] // Lv2-3 アタック/ブロック時 BP5000以下破壊
    toAttack(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: zio.instanceId }) === null, "X02 e2: アタック(アタック/ブロック時)")
    assert((zio.kourinOrigins ?? []).includes(ZERO_ONE), "X02 e2: 手札の仮面を煌臨元に追加した")
    assert(!s2.players.p2.field.spirits.includes(oppSmall), "X02 e2 Q13793/Q13794: Lv1でも『アタック/ブロック時』Lv2-3効果を発揮できた")

    const s2b = game("x02-q13793-sa")
    const zio2 = put(s2b, "p1", GRAND_ZIO, 1)
    const oppTarget = put(s2b, "p2", VANILLA, 1)
    s2b.players.p1.hand = [METEOR] // 召喚/アタック時 デッキ下戻し
    toAttack(s2b, "p1")
    assert(handleAction(s2b, "p1", { type: "attack", instanceId: zio2.instanceId }) === null, "X02 e2: アタック(召喚/アタック時)")
    assert(!s2b.players.p2.field.spirits.includes(oppTarget), "X02 e2 Q13793: 『召喚/アタック時』も発揮してデッキ下に戻した")

    // 1c. e2 Q13795：【煌臨中】【合体中】は自身が満たさないと出ない
    const s3 = game("x02-q13795-not-combined")
    const zio3 = put(s3, "p1", GRAND_ZIO, 1) // 合体していない
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [ELEK] // 【合体中】Lv2-3 アタック時 相手1体手札戻し
    toAttack(s3, "p1")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: zio3.instanceId }) === null, "X02 e2 Q13795: 合体なしでアタック")
    assert(s3.players.p2.field.spirits.includes(opp3), "X02 e2 Q13795: 合体していないので【合体中】効果は発揮されない")

    // 合体していれば発揮できる
    const s3b = game("x02-q13795-combined")
    const zio3b = put(s3b, "p1", GRAND_ZIO, 1)
    const brv = createInstance(BRAVE4, s3b.turn, 0)
    zio3b.braveRefs = [{ slot: "single", instanceId: brv.instanceId }]
    s3b.players.p1.field.combinedBraves.push(brv)
    const opp3b = put(s3b, "p2", VANILLA, 1)
    s3b.players.p1.hand = [ELEK]
    toAttack(s3b, "p1")
    assert(handleAction(s3b, "p1", { type: "attack", instanceId: zio3b.instanceId }) === null, "X02 e2 Q13795: 合体ありでアタック")
    assert(!s3b.players.p2.field.spirits.includes(opp3b), "X02 e2 Q13795: 合体していれば【合体中】効果を発揮できる")

    // 1d. e2 Q13796：黄のカードの効果を借りても効果の色は赤（【超装甲：黄】を貫通し、【重装甲：赤】で防がれる）
    const s4 = game("x02-q13796-yellow-armor")
    const zio4 = put(s4, "p1", GRAND_ZIO, 1)
    const oppYellowArmor = put(s4, "p2", ARMOR_YELLOW, 1) // 超装甲：紫/黄・BP5000
    s4.players.p1.hand = [GARREN] // 黄・Lv3アタック時 BP-10000＆破壊
    toAttack(s4, "p1")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: zio4.instanceId }) === null, "X02 e2 Q13796: 黄カード借用→超装甲：黄")
    assert(!s4.players.p2.field.spirits.includes(oppYellowArmor), "X02 e2 Q13796: 効果の色は赤なので【超装甲：黄】では防がれない")

    const s4b = game("x02-q13796-red-armor")
    const zio4b = put(s4b, "p1", GRAND_ZIO, 1)
    const oppRedArmor = put(s4b, "p2", ARMOR_RED, 3) // Lv2 重装甲：赤/青
    s4b.players.p1.hand = [GARREN]
    toAttack(s4b, "p1")
    assert(handleAction(s4b, "p1", { type: "attack", instanceId: zio4b.instanceId }) === null, "X02 e2 Q13796: 黄カード借用→重装甲：赤")
    assert(s4b.players.p2.field.spirits.includes(oppRedArmor), "X02 e2 Q13796: 効果の色は赤なので【重装甲：赤】で防がれる")

    // 1e. e2 Q13798：フラッシュ『このスピリットのアタック時』を選んだらフラッシュタイミングで何回でも使える
    const s5 = game("x02-q13798-flash", true)
    const zio5 = put(s5, "p1", GRAND_ZIO, 1)
    s5.players.p1.hand = [BLADE_KF]
    s5.players.p1.tegamoto = [VANILLA, VANILLA] // CB08-X03-e3 コスト用
    toAttack(s5, "p1")
    assert(handleAction(s5, "p1", { type: "attack", instanceId: zio5.instanceId }) === null, "X02 e2 Q13798: アタック")
    // 1) 手札の仮面1枚を煌臨元に追加する選択
    assert(s5.pendingChoice !== null, "X02 e2 Q13798: 煌臨元追加の選択待ち")
    assert(handleAction(s5, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "X02 e2 Q13798: ブレイドKFを煌臨元に追加")
    // 2) 借りる効果の選択（フラッシュ『アタック時』を選ぶ）
    assert(s5.pendingChoice !== null && s5.pendingChoice.kind === "option", "X02 e2 Q13798: 効果選択待ち")
    const flashOpt = (s5.pendingChoice?.options ?? []).find((o) => o.includes("フラッシュ"))
    assert(flashOpt !== undefined, "X02 e2 Q13798: フラッシュ『アタック時』が候補にある")
    assert(handleAction(s5, "p1", { type: "resolveChoice", option: flashOpt! }) === null, "X02 e2 Q13798: フラッシュ効果を選択")
    assert(handleAction(s5, "p2", { type: "pass" }) === null, "X02 e2 Q13798: 相手フラッシュパス")
    assert(activatableAbilities(s5, "p1", zio5).some((a) => a.effectId === "borrowed:CB08-X03:CB08-X03-e3"), "X02 e2 Q13798: 借りたフラッシュが起動可能")
    assert(handleAction(s5, "p1", { type: "activateAbility", instanceId: zio5.instanceId, effectId: "borrowed:CB08-X03:CB08-X03-e3" }) === null, "X02 e2 Q13798: 1回目起動")
    assert(handleAction(s5, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "X02 e2 Q13798: 1回目手元破棄")
    assert(handleAction(s5, "p2", { type: "pass" }) === null, "X02 e2 Q13798: 相手フラッシュパス2")
    assert(handleAction(s5, "p1", { type: "activateAbility", instanceId: zio5.instanceId, effectId: "borrowed:CB08-X03:CB08-X03-e3" }) === null, "X02 e2 Q13798: 2回目起動も可能")

    // 1f. e2 F0911-24 / Q13799：「ゲーム中に1回しか使えない」効果の判定と記録（使用済みなら候補に出さない）
    const s6 = game("x02-q13799-once-per-game", true)
    const zio6 = put(s6, "p1", GRAND_ZIO, 1)
    zio6.kourinOrigins = [VANILLA] // 【煌臨中】を満たす
    s6.players.p1.hand = [KABUTO_HF2, KABUTO_HF2]
    toAttack(s6, "p1")
    assert(handleAction(s6, "p1", { type: "attack", instanceId: zio6.instanceId }) === null, "X02 e2 Q13799: 1回目アタック")
    assert(handleAction(s6, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "X02 e2 Q13799: カブトHF2を煌臨元に追加")
    assert(s6.pendingChoice !== null && s6.pendingChoice.kind === "option", "X02 e2 Q13799: 1回目は候補に出る")
    const opt1 = (s6.pendingChoice?.options ?? []).find((o) => o !== "発揮しない")
    assert(opt1 !== undefined, "X02 e2 Q13799: カブトHF2のゲーム中1回効果が候補にある")
    assert(handleAction(s6, "p1", { type: "resolveChoice", option: opt1! }) === null, "X02 e2 Q13799: 1回目を発揮")
    assert((s6.players.p1.usedOncePerGameNames ?? []).includes(getCard(KABUTO_HF2).name), "X02 e2 Q13799: 効果元のカード名で使用済み記録される")
    assert((s6.extraTurns?.length ?? 0) === 1, "X02 e2 Q13799: 追加ターンが予約された")
    // バトルを終わらせて2回目のアタック：使用済みなので候補に出ない
    assert(handleAction(s6, "p2", { type: "pass" }) === null, "X02 e2 Q13799: フラッシュパスp2")
    assert(handleAction(s6, "p1", { type: "pass" }) === null, "X02 e2 Q13799: フラッシュパスp1")
    assert(handleAction(s6, "p2", { type: "takeLife" }) === null, "X02 e2 Q13799: ライフ受け")
    zio6.isRested = false
    assert(handleAction(s6, "p1", { type: "attack", instanceId: zio6.instanceId }) === null, "X02 e2 Q13799: 2回目アタック")
    assert(handleAction(s6, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "X02 e2 Q13799: 2枚目のカブトHF2を煌臨元に追加")
    assert(s6.pendingChoice === null, "X02 e2 Q13799: 使用済みなので候補に出ず選択待ちにならない")
    assert((s6.extraTurns?.length ?? 0) === 1, "X02 e2 Q13799: 2回目は発揮されず追加ターンは増えない")

    // 1g. e2 動かない：手札に非仮面しか無いときは追加されず発揮もしない
    const s7 = game("x02-no-kamen")
    const zio7 = put(s7, "p1", GRAND_ZIO, 1)
    s7.players.p1.hand = [VANILLA]
    toAttack(s7, "p1")
    assert(handleAction(s7, "p1", { type: "attack", instanceId: zio7.instanceId }) === null, "X02 e2 対照: 非仮面のみでアタック")
    assert((zio7.kourinOrigins?.length ?? 0) === 0, "X02 e2 対照: 非仮面は煌臨元に追加されない")

    // 1h. e3 Lv2-3 フラッシュ『アタック時』：煌臨元1枚を1コスト召喚→相手ライフ1個リザーブ（Lv1は不可）
    const s8 = game("x02-e3")
    const zio8 = put(s8, "p1", GRAND_ZIO, 3) // Lv2
    zio8.kourinOrigins = [VANILLA]
    const lifeBefore = s8.players.p2.life
    toAttack(s8, "p1")
    assert(handleAction(s8, "p1", { type: "attack", instanceId: zio8.instanceId }) === null, "X02 e3: アタック")
    assert(handleAction(s8, "p2", { type: "pass" }) === null, "X02 e3: 相手フラッシュパス")
    assert(handleAction(s8, "p1", { type: "activateAbility", instanceId: zio8.instanceId, effectId: "CB09-X02-e3" }) === null, "X02 e3: 起動できる")
    assert(s8.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "X02 e3: 煌臨元を召喚した")
    assert(s8.players.p2.life === lifeBefore - 1, "X02 e3: 相手ライフが1減った")
}

// ============================================================
// 2. CB09-041 レオ・ゾディアーツ（e1 トラッシュ借用・F0911-11 / e2 指定アタック）
// ============================================================
console.log("=== 2. CB09-041 レオ・ゾディアーツ ===")
{
    // 2a. e1 Q13730：Lv1でもトラッシュのコスト5以下「ゾディアーツ」のLv2-3『アタック時』を発揮できる
    const s = game("041-lv1-borrow-attack")
    const leo = put(s, "p1", LEO, 1) // Lv1
    const opp = put(s, "p2", VANILLA, 3)
    s.players.p1.trashCards = [CANCER] // コスト4・Lv2-3アタック時コア2個リザーブへ
    toAttack(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: leo.instanceId }) === null, "041 e1: Lv1でアタック")
    assert(opp.cores === 1, `041 e1 Q13730: Lv1でもトラッシュのLv2-3アタック時効果でコア2個除去できた (cores=${opp.cores})`)

    // 2b. e1 対話選択：トラッシュに『召喚時』(リブラ)と『アタック時』(キャンサー)の両方があるとき選べる
    const s2 = game("041-interactive-choose", true)
    const leo2 = put(s2, "p1", LEO, 1)
    const opp2 = put(s2, "p2", VANILLA, 3)
    s2.players.p1.trashCards = [LIBRA, CANCER]
    toAttack(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: leo2.instanceId }) === null, "041 e1 対話: アタック")
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option", "041 e1 対話: 選択待ちになる")
    const opts = s2.pendingChoice?.options ?? []
    const summonOpt = opts.find((o) => o.includes("リブラ") && o.includes("召喚時"))
    const attackOpt = opts.find((o) => o.includes("キャンサー") && o.includes("アタック時"))
    assert(summonOpt !== undefined && attackOpt !== undefined, `041 e1 対話: 召喚時とアタック時の両方が候補にある (${opts.join(" / ")})`)
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: summonOpt! }) === null, "041 e1 対話: 召喚時効果を選択")
    assert(opp2.cores === 3, "041 e1 対話: 選んでいないキャンサーのコア除去は起きない")

    // 2c. e1 動かない：コスト6以上の「ゾディアーツ」(CB10-040 コスト8)しかトラッシュに無いときは選べない
    const s3 = game("041-cost6-blocked", true)
    const leo3 = put(s3, "p1", LEO, 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.trashCards = [TAURUS] // コスト8
    toAttack(s3, "p1")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: leo3.instanceId }) === null, "041 e1 対照: コスト8のみでアタック")
    assert(s3.pendingChoice === null, "041 e1 対照: コスト6以上は選べず選択待ちにならない")
    assert(s3.players.p2.field.spirits.includes(opp3), "041 e1 対照: コスト8の効果は発揮されない")

    // 2d. e2a/e2b：Lv2で疲労相手を指定アタック→ブロックされたら破壊＋回復／通常アタックでは起きない(Q13732)
    const s4 = game("041-direct-attack")
    const leo4 = put(s4, "p1", LEO, 3) // Lv2
    const oppRested = put(s4, "p2", VANILLA, 1, true)
    toAttack(s4, "p1")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: leo4.instanceId, targetSpiritInstanceId: oppRested.instanceId }) === null, "041 e2: 疲労スピリットを指定アタック")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "041 e2: フラッシュパスp2")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "041 e2: フラッシュパスp1")
    assert(!s4.players.p2.field.spirits.includes(oppRested), "041 e2: ブロックした指定対象を破壊した")
    assert(leo4.isRested === false, "041 e2: レオ・ゾディアーツが回復した")

    const s4b = game("041-normal-attack-q13732")
    const leo4b = put(s4b, "p1", LEO, 3)
    const oppReady = put(s4b, "p2", CANT_BOUNCE, 3, false) // BP高い相手
    toAttack(s4b, "p1")
    assert(handleAction(s4b, "p1", { type: "attack", instanceId: leo4b.instanceId }) === null, "041 e2 Q13732: 通常アタック")
    assert(handleAction(s4b, "p2", { type: "pass" }) === null, "041 e2 Q13732: フラッシュパスp2")
    assert(handleAction(s4b, "p1", { type: "pass" }) === null, "041 e2 Q13732: フラッシュパスp1")
    assert(handleAction(s4b, "p2", { type: "block", instanceId: oppReady.instanceId }) === null, "041 e2 Q13732: ブロック")
    assert(s4b.players.p2.field.spirits.includes(oppReady), "041 e2 Q13732: 指定アタックでなければ破壊されない")
    assert(leo4b.isRested === true, "041 e2 Q13732: 指定アタックでなければ回復しない")
}

// ============================================================
// 3. CB09-075 ヘルヘイムの産物（e1 フラッシュBP+3000 / e2 F0911-22 通常ネクサスのコアで残す）
// ============================================================
console.log("=== 3. CB09-075 ヘルヘイムの産物 ===")
{
    // 3a. e1：お互いのアタックステップのフラッシュでコア1個を自スピリットに置きバトル中BP+3000
    const s = game("075-e1")
    const nex = putNexus(s, "p1", HELHEIM, 2)
    const sp = put(s, "p1", VANILLA, 3) // 最大Lv(Lv2)でBP変動を分離
    const bpBefore = effectiveBp(s, "p1", sp)
    toAttack(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "075 e1: アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "075 e1: 相手パス")
    const err075 = handleAction(s, "p1", { type: "activateAbility", instanceId: nex.instanceId, effectId: "CB09-075-e1" })
    assert(err075 === null, `075 e1: 起動できる (${err075})`)
    assert(nex.cores === 1 && sp.cores === 4, "075 e1: ネクサスからスピリットにコア1個移った")
    assert(effectiveBp(s, "p1", sp) === bpBefore + 3000, `075 e1: バトル中BP+3000された (${bpBefore} -> ${effectiveBp(s, "p1", sp)})`)

    // 3b. e2 Q23799：同時破壊の2体のうち1体だけ選んで残せる（対話）
    const s2 = game("075-e2-partial-q23799", true)
    const nex2 = putNexus(s2, "p1", HELHEIM, 2) // Lv2
    const a1 = put(s2, "p1", GAIM_ORANGE, 1, false)
    const a2 = put(s2, "p1", GRIDON, 1, true)
    toAttack(s2, "p1")
    resolveAction(s2, "p2", null, { type: "destroy", all: true }, undefined, ["red"], "magic", undefined, undefined, VANILLA)
    assert(s2.pendingChoice !== null && s2.pendingChoice.reviveLifeDistribute !== undefined, `075 e2 Q23799: コアを置くスピリット選択待ち (prompt=${s2.pendingChoice?.prompt})`)
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: a1.instanceId }) === null, "075 e2 Q23799: 1体目を選択")
    assert(s2.pendingChoice !== null, "075 e2 Q23799: 2体目も選べるがスキップ可能")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "075 e2 Q23799: 1体だけで完了")
    assert(s2.players.p1.field.spirits.includes(a1) && a1.cores === 2 && a1.isRested === false, "075 e2 Q23799: 選んだ1体は同じ状態で残った")
    assert(!s2.players.p1.field.spirits.includes(a2), "075 e2 Q23799: 選ばなかった1体は破壊された")
    assert(nex2.cores === 1, "075 e2 Q23799: ネクサスのコアが1個減った")

    // 3c. e2 Q23799：ネクサスがコア1個(Lv2)で、コアを置いてLv1(コア0)になっても残る
    const s3 = game("075-e2-drop-to-lv1")
    const nex3 = putNexus(s3, "p1", HELHEIM, 1) // Lv2（コア1個）
    const a3 = put(s3, "p1", GAIM_ORANGE, 1, true)
    toAttack(s3, "p1")
    destroySpirit(s3, "p1", a3.instanceId, "destroy", { sourcePid: "p2", sourceCardId: VANILLA })
    assert(nex3.cores === 0, `075 e2 Q23799: ネクサスはコア0(Lv1)になった (nex3=${nex3.cores})`)
    assert(s3.players.p1.field.spirits.includes(a3) && a3.cores === 2 && a3.isRested === true, "075 e2 Q23799: Lv1になっても同じ状態で残る")

    // 3d. e2 Q23798：相手の効果で手札/デッキに戻るとき・消滅するときも残せる
    const s4 = game("075-e2-bounce-q23798")
    const nex4 = putNexus(s4, "p1", HELHEIM, 2)
    const a4 = put(s4, "p1", GRIDON, 1, false)
    toAttack(s4, "p1")
    resolveAction(s4, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["white"], "magic", undefined, undefined, VANILLA)
    assert(s4.players.p1.field.spirits.includes(a4) && nex4.cores === 1, "075 e2 Q23798: 相手効果の手札戻しでも残る")
    resolveAction(s4, "p2", null, { type: "return", to: "deckBottom", count: 1 }, undefined, ["white"], "magic", undefined, undefined, VANILLA)
    assert(s4.players.p1.field.spirits.includes(a4) && nex4.cores === 0, "075 e2 Q23798: 相手効果のデッキ下戻しでも残る")

    const s4v = game("075-e2-vanish-q23798")
    const nex4v = putNexus(s4v, "p1", HELHEIM, 1)
    const a4v = put(s4v, "p1", GAIM_ORANGE, 1, false)
    toAttack(s4v, "p1")
    resolveAction(s4v, "p2", null, { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 }, undefined, ["purple"], "magic", undefined, undefined, VANILLA)
    assert(s4v.players.p1.field.spirits.includes(a4v) && a4v.cores === 1 && nex4v.cores === 0, "075 e2 Q23798: 相手効果の消滅でも残る")

    // 3e. e2 動かない：自分の効果・相手のアタックステップでは残せない
    const s5 = game("075-e2-own-effect")
    const nex5 = putNexus(s5, "p1", HELHEIM, 2)
    const a5 = put(s5, "p1", GAIM_ORANGE, 1)
    toAttack(s5, "p1")
    destroySpirit(s5, "p1", a5.instanceId, "destroy", { sourcePid: "p1", sourceCardId: VANILLA })
    assert(!s5.players.p1.field.spirits.includes(a5) && nex5.cores === 2, "075 e2 対照: 自分の効果では残せない")

    const s6 = game("075-e2-opp-attack-step")
    const nex6 = putNexus(s6, "p1", HELHEIM, 2)
    const a6 = put(s6, "p1", GAIM_ORANGE, 1)
    toAttack(s6, "p2") // 相手のアタックステップ
    destroySpirit(s6, "p1", a6.instanceId, "destroy", { sourcePid: "p2", sourceCardId: VANILLA })
    assert(!s6.players.p1.field.spirits.includes(a6) && nex6.cores === 2, "075 e2 対照: 相手のアタックステップでは残せない")
}

// ============================================================
// 4. CB09-077 ライダーロケットドリル宇宙キック（e1a オープン回収 / e2 手札戻し・無効化＋デッキ下戻し）
// ============================================================
console.log("=== 4. CB09-077 ライダーロケットドリル宇宙キック ===")
{
    // 4a. e1a：仮面ライダーなでしこの効果でデッキからオープンされたら手札に加えられる
    const s0 = game("077-e1a-open")
    s0.players.p1.hand = [NADESHIKO]
    s0.players.p1.deck = [ROCKET_KICK, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s0, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "077 e1a: なでしこ召喚")
    assert(s0.players.p1.hand.includes(ROCKET_KICK), "077 e1a: なでしこでオープンされた宇宙キックを手札に加えた")

    // 4a'. e1b：「変身!! 仮面ライダーフォーゼ」の《神託》で落ちたら手札に加えられる。別名の創界神ネクサスでは加えられない
    // CB09-CP02 はまだ収録していないので、名前だけ同じ仮カードで確かめる
    for (const [name, back] of [["変身!! 仮面ライダーフォーゼ", true], ["別の創界神", false]] as const) {
        const id = `ZTEST2251-${back ? "FOURZE" : "OTHER"}`
        CARD_DB.set(id, {
            ...getCard(VANILLA),
            cardId: id,
            name,
            type: "nexus",
            nexusKind: "grandwalker",
            coreLimit: null,
            cost: 2,
            reduction: [],
            family: ["創界神"],
            levels: [{ level: 1, cores: 0, bp: 0 }],
            symbol: ["god"],
            oracle: { targets: [], limit: null },
            effects: [],
        } as CardData)
        const s1 = game(`077-e1b-${back}`)
        s1.players.p1.hand = [id]
        s1.players.p1.deck.unshift(ROCKET_KICK, VANILLA, VANILLA)
        assert(handleAction(s1, "p1", { type: "setNexus", handIndex: 0 }) === null, `077 e1b: ${name}を配置`)
        assert(s1.players.p1.hand.includes(ROCKET_KICK) === back, `077 e1b: ${name}で落ちた宇宙キックは${back ? "手札に加わる" : "トラッシュに残る"}`)
        assert(s1.players.p1.trashCards.includes(ROCKET_KICK) === !back, `077 e1b: ${name}のトラッシュ`)
    }

    // 4b. e2 通常：「フォーゼ」「なでしこ」がアタックしていなければ手札戻し
    const s = game("077-e2-normal")
    const atk = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [ROCKET_KICK]
    toAttack(s, "p1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "077 e2 通常: アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "077 e2 通常: 相手パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "077 e2 通常: マジック使用")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "077 e2 通常: 手札に戻した")

    // 4c. e2 置換＋Q26298：「なでしこ」アタック中は「戻らない」相手をデッキ下に戻し、解決後は他スピリットの効果が戻る
    const s2 = game("077-e2-replace-q26298")
    const nade = put(s2, "p1", NADESHIKO, 2) // Lv1 BP2000 / Lv2 BP5000
    const oppCantBounce = put(s2, "p2", CANT_BOUNCE, 1)
    const oppAura = put(s2, "p2", BP_MINUS2, 1) // 常時相手スピリットBP-2000
    s2.players.p1.hand = [ROCKET_KICK]
    toAttack(s2, "p1")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: nade.instanceId }) === null, "077 e2 置換: なでしこアタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "077 e2 置換: 相手パス")
    const bpWithAura = effectiveBp(s2, "p1", nade)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "077 e2 置換: マジック使用")
    assert(!s2.players.p2.field.spirits.includes(oppCantBounce), "077 e2 置換: 戻らない効果持ちをデッキ下に戻した")
    assert(s2.players.p2.deck[s2.players.p2.deck.length - 1] === CANT_BOUNCE, "077 e2 置換: デッキの一番下に置かれた")
    assert(s2.players.p2.field.spirits.includes(oppAura), "077 e2 Q26298: ペストコスは場に残っている")
    assert(effectiveBp(s2, "p1", nade) === bpWithAura, "077 e2 Q26298: 解決が終わったら相手の効果（BP-2000）は戻る")

    // 4d. e2 Q26301：【重装甲：白】など効果を受けない相手は戻せない（他に有効対象がいなければ使用不可、いても装甲持ちは選べない）
    const s3 = game("077-e2-q26301-armor", true)
    const nade3 = put(s3, "p1", NADESHIKO, 1)
    const oppArmor = put(s3, "p2", ARMOR_WHITE, 1) // 重装甲：紫/緑/白
    const oppOther = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [ROCKET_KICK]
    toAttack(s3, "p1")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: nade3.instanceId }) === null, "077 e2 Q26301: なでしこアタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "077 e2 Q26301: 相手パス")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0 }) === null, "077 e2 Q26301: マジック使用")
    assert(s3.players.p2.field.spirits.includes(oppArmor), "077 e2 Q26301: 【重装甲：白】は効果を受けないので戻せない")
    assert(!s3.players.p2.field.spirits.includes(oppOther), "077 e2 Q26301: 装甲のない相手だけがデッキ下に戻された")
}

console.log("すべてのチェックに合格しました 🎉（part2251）")
