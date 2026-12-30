// smoke パート2262（REST_GW u03: CB11-017・020・021・022・CB10-X02・CB09-CP01・CP02・CP04）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { setCardLookup } from "../../shared/cardDb"
import { countSymbols, isTenshin } from "../../shared/rules"
import { validateActivateAbility, validateBlock } from "../../server/src/logic/RuleValidator"
import { effectiveCost, handAbilityEffectiveCost } from "../../shared/cost"

setCardLookup(getCard)

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const VANILLA_WHITE = "BS01-077" // ミストウィゼル（白・コスト1・バニラ）
const RED_KYUKYOKU = "CB07-009" // メギドラモン（赤・究極体）
const GREEN_BLUE_KANZENTAI = "CB05-X04" // パイルドラモン（青/緑・完全体）
const WHITE_KANZENTAI = "CB07-027" // ラピッドモン（白・完全体）
const RED_ARMOR = "CB05-005" // ホルスモン（赤・アーマー体）
const KAMEN_GATACK = "CB09-024" // 仮面ライダーガタック ライダーフォーム［2］（仮面・ガタック・コスト4）
const KAMEN_ROCKET = "CB09-050" // 仮面ライダーフォーゼ ロケットステイツ（白・仮面・チェンジ[白][白][白]）
const MODULE_BRAVE = "CB10-068" // クローモジュール（白・ブレイヴ・モジュール）
const SIMPLE_BRAVE = "BS10-074" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・合体条件コスト4以上）
const EFFECT_OPP_SPIRIT = "CB07-001" // ギルモン（赤・効果記述あり）
const OPP_GW = "BS45-X08" // 創界神イシス（相手創界神用）
const OPP_GW2 = "BS48-X08" // 創造の創界神ブラフマー（相手創界神2枚目用）

function makeState(turnPlayer: PlayerId = "p1", phase: GameState["phase"] = "attack"): GameState {
    const deck = { [VANILLA_RED]: 40 }
    const s = createGame("p2262", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.field.combinedBraves = []
    s.players.p2.field.combinedBraves = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombinedSpirit(s: GameState, pid: PlayerId, spiritId: string, braveId: string, cores = 2): CardInstance {
    const host = createInstance(spiritId, s.turn, cores)
    const brave = createInstance(braveId, s.turn, 0)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.spirits.push(host)
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return host
}

function mustAct(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}: 失敗 err=${err}`)
}

function enterFlash(s: GameState, attackerPid: PlayerId, attacker: CardInstance, label: string): void {
    mustAct(s, attackerPid, { type: "attack", instanceId: attacker.instanceId }, `${label}: アタック`)
    assert(s.battle !== null, `${label}: バトル開始`)
}

function drainChoices(s: GameState, accept = true): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "option") {
            if (!accept && c.optional) {
                mustAct(s, c.pid, { type: "resolveChoice" }, "option スキップ")
            } else if (c.options && c.options.length > 0) {
                mustAct(s, c.pid, { type: "resolveChoice", option: c.options[0]! }, "option 応答")
            } else {
                break
            }
        } else if (c.kind === "card") {
            if (c.cardIndices && c.cardIndices.length > 0) {
                mustAct(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }, "card 応答")
            } else if (c.optional) {
                mustAct(s, c.pid, { type: "resolveChoice" }, "card スキップ")
            } else {
                break
            }
        } else if (c.kind === "target") {
            if (c.candidates.length > 0) {
                mustAct(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }, "target 応答")
            } else if (c.optional) {
                mustAct(s, c.pid, { type: "resolveChoice" }, "target スキップ")
            } else {
                break
            }
        }
    }
}

// =========================================================================
// 1. CB11-017 メイクラックモン ヴィシャスモード
// =========================================================================
console.log("--- 1. CB11-017 ---")
{
    const s = makeState("p1", "attack")
    const meic = putSpirit(s, "p1", "CB11-017", 4) // Lv3 (cores 4)
    const gw1 = putGw(s, "p2", OPP_GW, 2)
    const gw2 = putGw(s, "p2", OPP_GW2, 2)
    s.players.p2.hand = [VANILLA_RED, VANILLA_RED]
    const deckBefore = s.players.p1.deck.length

    mustAct(s, "p1", { type: "attack", instanceId: meic.instanceId }, "CB11-017 1回目アタック")
    drainChoices(s, true)

    assert(s.players.p1.hand.length === 1 && s.players.p1.deck.length === deckBefore - 1, "CB11-017-e1: 1枚ドロー")
    assert(gw1.cores === 1 && gw2.cores === 1, "CB11-017-e2: 相手の創界神すべてから1個ずつボイド")
    assert(s.players.p2.hand.length === 1, "CB11-017-e2: コアを1個以上置いたので相手手札1枚ランダム破棄")
    assert(!meic.isRested, "CB11-017-e3: 3コスト支払って回復")

    // バトルを終わらせて2回目アタック（ハンデスはターンに1回なので不発）
    mustAct(s, "p2", { type: "pass" }, "p2 フラッシュパス")
    mustAct(s, "p1", { type: "pass" }, "p1 フラッシュパス")
    mustAct(s, "p2", { type: "takeLife" }, "p2 ブロックパス")
    mustAct(s, "p1", { type: "attack", instanceId: meic.instanceId }, "CB11-017 2回目アタック")
    drainChoices(s, false)
    assert(gw1.cores === 0 && gw2.cores === 0, "CB11-017-e2: 2回目アタックでもコア除去は発動")
    assert(s.players.p2.hand.length === 1, "CB11-017-e2: ハンデスはターンに1回のため2回目は不発")
}
{
    // 相手の創界神コアが0個のときはハンデス不発
    const s = makeState("p1", "attack")
    const meic = putSpirit(s, "p1", "CB11-017", 2) // Lv2
    putGw(s, "p2", OPP_GW, 0)
    s.players.p2.hand = [VANILLA_RED]
    mustAct(s, "p1", { type: "attack", instanceId: meic.instanceId }, "CB11-017 創界神コア0アタック")
    drainChoices(s, true)
    assert(s.players.p2.hand.length === 1, "CB11-017-e2: 置いたコアが0個なら相手手札は破棄されない")
}

// =========================================================================
// 2. CB11-020 石田 ヤマト
// =========================================================================
console.log("--- 2. CB11-020 ---")
{
    // 《神託》・e1 赤シンボル扱い
    const s = makeState("p1", "main")
    const yamato = putGw(s, "p1", "CB11-020", 0)
    assert(countSymbols(s.players.p1, ["red"]) >= 1, "CB11-020-e1: 赤シンボルとしても扱う")
    assert(countSymbols(s.players.p1, ["purple"]) >= 1, "CB11-020-e1: 元の紫シンボルもある")

    s.players.p1.hand = [RED_KYUKYOKU]
    mustAct(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "CB11-020 神託対象召喚")
    drainChoices(s, true)
    assert(yamato.cores === 1, "CB11-020 oracle: 赤/究極体召喚でコア+1")

    s.players.p1.hand = [VANILLA_RED]
    mustAct(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "CB11-020 神託対象外召喚")
    drainChoices(s, true)
    assert(yamato.cores === 1, "CB11-020 oracle: 対象外スピリット召喚では増えない")
}
{
    // e2【神技：3】：コア3個以下の相手スピリット破壊（4個は不可・ターン1回）
    const s = makeState("p1", "attack")
    const yamato = putGw(s, "p1", "CB11-020", 6)
    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    const opp3 = putSpirit(s, "p2", VANILLA_RED, 3)
    const opp4 = putSpirit(s, "p2", VANILLA_WHITE, 4)

    enterFlash(s, "p1", atk, "CB11-020-e2")
    mustAct(s, "p2", { type: "pass" }, "CB11-020-e2 p2パス")
    mustAct(s, "p1", { type: "activateAbility", instanceId: yamato.instanceId, effectId: "CB11-020-e2" }, "CB11-020-e2 起動")
    drainChoices(s, true)

    assert(yamato.cores === 3, "CB11-020-e2: コア3個をボイドへ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "CB11-020-e2: コア3個の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp4.instanceId), "CB11-020-e2: コア4個の相手スピリットは破壊されない")
    assert(validateActivateAbility(s, "p1", yamato.instanceId, "CB11-020-e2") !== null, "CB11-020-e2: ターンに1回のため2回目は起動不可")
}
{
    // e3【神域】：動く場面（2枚あっても回復1回につき1回だけ）と動かない場面
    const s = makeState("p1", "attack")
    putGw(s, "p1", "CB11-020", 5) // Lv2（1枚目）
    putGw(s, "p1", "CB11-020", 5) // Lv2（2枚目）
    const megidra = putSpirit(s, "p1", RED_KYUKYOKU, 1, true) // 疲労状態の赤・究極体
    const nonKyukyoku = putSpirit(s, "p1", VANILLA_RED, 1, true) // 非究極体

    const p2Life0 = s.players.p2.life
    const p2Res0 = s.players.p2.reserve
    resolveAction(s, "p1", megidra, { type: "refresh", target: "self" })
    drainChoices(s, true)
    assert(s.players.p2.life === p2Life0 - 1 && s.players.p2.reserve === p2Res0 + 1, "CB11-020-e3: 同名2枚あっても回復1回でライフ-1のみ（uniqueByName）")

    // 非究極体が回復しても不発
    resolveAction(s, "p1", nonKyukyoku, { type: "refresh", target: "self" })
    drainChoices(s, true)
    assert(s.players.p2.life === p2Life0 - 1, "CB11-020-e3: 非究極体の回復では不発")

    // Lv1 では不発
    const sLv1 = makeState("p1", "attack")
    putGw(sLv1, "p1", "CB11-020", 4) // Lv1 (Lv2は5)
    const megidra2 = putSpirit(sLv1, "p1", RED_KYUKYOKU, 1, true)
    resolveAction(sLv1, "p1", megidra2, { type: "refresh", target: "self" })
    drainChoices(sLv1, true)
    assert(sLv1.players.p2.life === 5, "CB11-020-e3: Lv1では不発")
}

// =========================================================================
// 3. CB11-021 一乗寺 賢
// =========================================================================
console.log("--- 3. CB11-021 ---")
{
    // e1 青シンボル・oracle・e2【神技：4】
    const s = makeState("p1", "attack")
    const ken = putGw(s, "p1", "CB11-021", 4)
    assert(countSymbols(s.players.p1, ["blue"]) >= 1, "CB11-021-e1: 青シンボルとしても扱う")

    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    const oppSp = putSpirit(s, "p2", VANILLA_RED, 1, false)
    const resBefore = s.players.p1.reserve
    const spCoresBefore = atk.cores

    enterFlash(s, "p1", atk, "CB11-021-e2")
    mustAct(s, "p2", { type: "pass" }, "CB11-021-e2 p2パス")
    mustAct(s, "p1", { type: "activateAbility", instanceId: ken.instanceId, effectId: "CB11-021-e2" }, "CB11-021-e2 起動")
    drainChoices(s, true)

    assert(ken.cores === 0, "CB11-021-e2: コア4個をボイドへ")
    assert(oppSp.isRested, "CB11-021-e2: 相手スピリット1体を疲労")
    assert(s.players.p1.reserve === resBefore + 1 || atk.cores === spCoresBefore + 1, "CB11-021-e2: ボイドからコア1個を自分のスピリット/リザーブへ")

    // 疲労させる相手スピリットがいないときは起動不可
    const sNoTarget = makeState("p1", "attack")
    const ken2 = putGw(sNoTarget, "p1", "CB11-021", 4)
    const atk2 = putSpirit(sNoTarget, "p1", VANILLA_RED, 1)
    enterFlash(sNoTarget, "p1", atk2, "CB11-021-e2 対象なし")
    mustAct(sNoTarget, "p2", { type: "pass" }, "CB11-021-e2 対象なし p2パス")
    assert(validateActivateAbility(sNoTarget, "p1", ken2.instanceId, "CB11-021-e2") !== null, "CB11-021-e2: 疲労させる相手スピリットがいなければ起動不可")
}
{
    // e3【神域】（Q23819）：動く場面（バースト発動できるが効果発揮せずトラッシュへ）と動かない場面
    const s = makeState("p1", "attack")
    putGw(s, "p1", "CB11-021", 7) // Lv2
    const pail = putSpirit(s, "p1", GREEN_BLUE_KANZENTAI, 1) // 緑/青・完全体（Lv1）
    s.players.p2.burst = "CB10-X02" // 自分のライフ減少後バースト

    enterFlash(s, "p1", pail, "CB11-021-e3 緑完全体アタック")
    mustAct(s, "p2", { type: "pass" }, "CB11-021-e3 p2パス")
    mustAct(s, "p1", { type: "pass" }, "CB11-021-e3 p1パス")
    mustAct(s, "p2", { type: "takeLife" }, "CB11-021-e3 ライフ受け")
    drainChoices(s, true)

    assert(s.players.p2.burst === null, "CB11-021-e3: セットしていたバーストは開かれた（発動できた。Q23819）")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === "CB10-X02"), "CB11-021-e3: バースト効果を発揮できず召喚されない（Q23819）")
    assert(s.players.p2.trashCards.includes("CB10-X02"), "CB11-021-e3: 効果発揮できずにトラッシュに置かれる")
    assert(pail.cores === 1, "CB11-021-e3: バーストのコア除去効果も発揮しない")

    // 動かない場面：白の完全体（緑でない）がアタックしたときはバースト効果が発揮して召喚される
    const sWhite = makeState("p1", "attack")
    putGw(sWhite, "p1", "CB11-021", 7) // Lv2
    const rapid = putSpirit(sWhite, "p1", WHITE_KANZENTAI, 3) // 白・完全体
    sWhite.players.p2.burst = "CB10-X02"

    enterFlash(sWhite, "p1", rapid, "CB11-021-e3 非緑完全体アタック")
    mustAct(sWhite, "p2", { type: "pass" }, "CB11-021-e3 非緑 p2パス")
    mustAct(sWhite, "p1", { type: "pass" }, "CB11-021-e3 非緑 p1パス")
    mustAct(sWhite, "p2", { type: "takeLife" }, "CB11-021-e3 非緑 ライフ受け")
    drainChoices(sWhite, true)

    assert(sWhite.players.p2.field.spirits.some((x) => x.cardId === "CB10-X02"), "CB11-021-e3: 緑でない完全体のアタックではバースト効果が発揮して召喚される")
}

// =========================================================================
// 4. CB11-022 本宮 大輔
// =========================================================================
console.log("--- 4. CB11-022 ---")
{
    // oracle（アーマー体は色不問 Q23820）・e1 緑シンボル
    const s = makeState("p1", "main")
    const daisuke = putGw(s, "p1", "CB11-022", 0)
    assert(countSymbols(s.players.p1, ["green"]) >= 1, "CB11-022-e1: 緑シンボルとしても扱う")

    s.players.p1.hand = [RED_ARMOR] // 赤のアーマー体
    mustAct(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "CB11-022 赤アーマー体召喚")
    drainChoices(s, true)
    assert(daisuke.cores === 1, "CB11-022 oracle: 赤のアーマー体でも神託でコア+1（Q23820）")
}
{
    // e2【神技：3】：効果記述あり相手スピリットからブロック不可、バニラからはブロック可
    const s = makeState("p1", "attack")
    const daisuke = putGw(s, "p1", "CB11-022", 3)
    const pail = putSpirit(s, "p1", GREEN_BLUE_KANZENTAI, 1) // 青/緑・完全体
    const oppVanilla = putSpirit(s, "p2", VANILLA_RED, 1)
    const oppEffect = putSpirit(s, "p2", EFFECT_OPP_SPIRIT, 1)

    enterFlash(s, "p1", pail, "CB11-022-e2")
    mustAct(s, "p2", { type: "pass" }, "CB11-022-e2 p2パス")
    mustAct(s, "p1", { type: "activateAbility", instanceId: daisuke.instanceId, effectId: "CB11-022-e2" }, "CB11-022-e2 起動")
    drainChoices(s, true)
    mustAct(s, "p2", { type: "pass" }, "CB11-022-e2 フラッシュ終了 p2パス")
    mustAct(s, "p1", { type: "pass" }, "CB11-022-e2 フラッシュ終了 p1パス")

    assert(validateBlock(s, "p2", oppEffect.instanceId) !== null, "CB11-022-e2: 効果記述のある相手スピリットではブロックできない")
    assert(validateBlock(s, "p2", oppVanilla.instanceId) === null, "CB11-022-e2: 効果記述の無いバニラスピリットではブロックできる")
}
{
    // e3【神域】：自ターンLv2、青・完全体は相手マジック/ネクサス耐性あり、相手スピリット効果は受ける
    const s = makeState("p1", "attack")
    putGw(s, "p1", "CB11-022", 6) // Lv2
    const pail = putSpirit(s, "p1", GREEN_BLUE_KANZENTAI, 1)
    const oppSpirit = putSpirit(s, "p2", EFFECT_OPP_SPIRIT, 1)

    // 相手マジックの破壊効果は受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === pail.instanceId), "CB11-022-e3: 相手のマジックの効果を受けない")

    // 相手ネクサスの破壊効果も受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "nexus")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === pail.instanceId), "CB11-022-e3: 相手のネクサスの効果を受けない")

    // 相手スピリットの破壊効果は受ける
    resolveAction(s, "p2", oppSpirit, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === pail.instanceId), "CB11-022-e3: 相手のスピリットの効果は受ける")
}

// =========================================================================
// 5. CB10-X02 ロード・バロン
// =========================================================================
console.log("--- 5. CB10-X02 ---")
{
    // e1 openedBy（自分のスピリットの効果でオープンされたら手札に加える）
    const s = makeState("p1", "main")
    const opener = putSpirit(s, "p1", VANILLA_RED, 1)
    s.players.p1.deck = ["CB10-X02", VANILLA_RED, VANILLA_RED]
    resolveAction(s, "p1", opener, { type: "revealOpen", count: 1 }, undefined, ["red"], "spirit")
    drainChoices(s, true)
    assert(s.players.p1.hand.includes("CB10-X02"), "CB10-X02-e1: 自分スピリット効果のオープンで手札に加わる")

    // e2a・e2b：シンボルと軽減シンボルは黄としても扱うが、カードの色は赤/紫のまま（Q13936）
    putSpirit(s, "p1", "CB10-X02", 3) // Lv2
    assert(countSymbols(s.players.p1, ["yellow"]) >= 1, "CB10-X02-e2b: シンボルは黄としても扱う")
    assert(getCard("CB10-X02").colors.join(",") === "red,purple", "CB10-X02: カードの色は赤/紫のまま（Q13936）")

    // 黄シンボルだけでロード・バロンの軽減が入るか確認
    const sRed = makeState("p1", "main")
    putGw(sRed, "p1", OPP_GW, 0) // 創界神イシス（黄シンボル）
    sRed.players.p1.hand = ["CB10-X02"]
    const costWithYellow = effectiveCost(sRed, "p1", getCard("CB10-X02"))
    assert(costWithYellow < 8, `CB10-X02-e2a: 黄シンボルで軽減される（cost=${costWithYellow}）`)

    // e4 Lv2 アタック時：最もBPの高い相手スピリット1体を破壊
    const sAtk = makeState("p1", "attack")
    const baronAtk = putSpirit(sAtk, "p1", "CB10-X02", 3) // Lv2
    const lowOpp = putSpirit(sAtk, "p2", VANILLA_RED, 1) // BP1000
    const highOpp = putSpirit(sAtk, "p2", RED_KYUKYOKU, 1) // BP7000
    mustAct(sAtk, "p1", { type: "attack", instanceId: baronAtk.instanceId }, "CB10-X02-e4 アタック")
    drainChoices(sAtk, true)
    assert(!sAtk.players.p2.field.spirits.some((x) => x.instanceId === highOpp.instanceId), "CB10-X02-e4: 最もBPの高い相手スピリットを破壊")
    assert(sAtk.players.p2.field.spirits.some((x) => x.instanceId === lowOpp.instanceId), "CB10-X02-e4: BPが低い相手スピリットは残る")
}
{
    // e3【バースト】（Q13945）：相手創界神複数体のコア合計分を除去して召喚／0個でも召喚
    const s = makeState("p2", "attack")
    s.players.p1.burst = "CB10-X02"
    putGw(s, "p2", OPP_GW, 2)
    putGw(s, "p2", OPP_GW2, 1) // 合計3コア
    const oppAtk = putSpirit(s, "p2", VANILLA_RED, 5) // コア5個
    const oppTrashBefore = s.players.p2.trashCores

    enterFlash(s, "p2", oppAtk, "CB10-X02-e3 複数創界神")
    mustAct(s, "p1", { type: "pass" }, "CB10-X02-e3 p1パス")
    mustAct(s, "p2", { type: "pass" }, "CB10-X02-e3 p2パス")
    mustAct(s, "p1", { type: "takeLife" }, "CB10-X02-e3 ライフ受け")
    drainChoices(s, true)

    assert(oppAtk.cores === 2 && s.players.p2.trashCores === oppTrashBefore + 3, `CB10-X02-e3: 相手創界神2体の合計3コア分をトラッシュへ（cores=${oppAtk.cores}, trashCores=${s.players.p2.trashCores}, before=${oppTrashBefore}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB10-X02"), "CB10-X02-e3: コア除去後にノーコスト召喚")

    // 動かない/0個場面：相手創界神のコアが0個ならコア除去0個だが召喚は行う
    const s0 = makeState("p2", "attack")
    s0.players.p1.burst = "CB10-X02"
    putGw(s0, "p2", OPP_GW, 0)
    const oppAtk0 = putSpirit(s0, "p2", RED_KYUKYOKU, 3)

    enterFlash(s0, "p2", oppAtk0, "CB10-X02-e3 創界神コア0")
    mustAct(s0, "p1", { type: "pass" }, "CB10-X02-e3 0個 p1パス")
    mustAct(s0, "p2", { type: "pass" }, "CB10-X02-e3 0個 p2パス")
    mustAct(s0, "p1", { type: "takeLife" }, "CB10-X02-e3 0個 ライフ受け")
    drainChoices(s0, true)

    assert(oppAtk0.cores === 3, "CB10-X02-e3: 相手創界神コア0個ならコアは減らない")
    assert(s0.players.p1.field.spirits.some((x) => x.cardId === "CB10-X02"), "CB10-X02-e3: コア除去0個でも召喚は行う")
}

// =========================================================================
// 6. CB09-CP01 変身!! 仮面ライダーカブト
// =========================================================================
console.log("--- 6. CB09-CP01 ---")
{
    // oracle
    const s = makeState("p1", "main")
    const kabuto = putGw(s, "p1", "CB09-CP01", 0)
    s.players.p1.hand = [KAMEN_GATACK]
    mustAct(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "CB09-CP01 ガタック召喚")
    drainChoices(s, true)
    assert(kabuto.cores === 1, "CB09-CP01 oracle: 「ガタック」召喚でコア+1")
}
{
    // e1【転神：1】・e2【神技：3】
    const s = makeState("p1", "attack")
    const kabuto = putGw(s, "p1", "CB09-CP01", 5)
    const atk = putSpirit(s, "p1", VANILLA_WHITE, 1) // 白スピリット（元は赤シンボル0）
    const oppBlocker = putSpirit(s, "p2", VANILLA_RED, 1)

    enterFlash(s, "p1", atk, "CB09-CP01 フラッシュ")
    mustAct(s, "p2", { type: "pass" }, "CB09-CP01 p2パス")
    mustAct(s, "p1", { type: "activateAbility", instanceId: kabuto.instanceId, effectId: "CB09-CP01-e2" }, "CB09-CP01-e2 神技3")
    drainChoices(s, true)
    assert(kabuto.cores === 2, "CB09-CP01-e2: コア3個をボイドへ")
    // カブト(赤1) + atk(赤2) = 赤3シンボル
    const redSyms = countSymbols(s.players.p1, ["red"])
    assert(redSyms === 3, `CB09-CP01-e2: 赤シンボル2つになった（赤合計=${redSyms}）`)

    mustAct(s, "p2", { type: "pass" }, "CB09-CP01 転神前 p2パス")
    mustAct(s, "p1", { type: "activateAbility", instanceId: kabuto.instanceId, effectId: "CB09-CP01-e1" }, "CB09-CP01-e1 転神1")
    assert(isTenshin(kabuto) && effectiveBp(s, "p1", kabuto) === 3000 && kabuto.cores === 1, "CB09-CP01-e1: 転神してBP3000・コア-1")
    assert(validateActivateAbility(s, "p1", kabuto.instanceId, "CB09-CP01-e1") !== null, "CB09-CP01-e1: ゲーム中1回のため再使用不可")

    // バトルを終えてカブト自身でアタック → 相手スピリットからブロック不可
    mustAct(s, "p2", { type: "pass" }, "CB09-CP01 バトル1終了 p2パス")
    mustAct(s, "p1", { type: "pass" }, "CB09-CP01 バトル1終了 p1パス")
    mustAct(s, "p2", { type: "takeLife" }, "CB09-CP01 バトル1 ブロックパス")
    mustAct(s, "p1", { type: "attack", instanceId: kabuto.instanceId }, "CB09-CP01 転神アタック")
    mustAct(s, "p2", { type: "pass" }, "CB09-CP01 転神アタック p2パス")
    mustAct(s, "p1", { type: "pass" }, "CB09-CP01 転神アタック p1パス")
    assert(validateBlock(s, "p2", oppBlocker.instanceId) !== null, "CB09-CP01-e1: 転神アタック時は相手スピリットからブロックされない")
}

// =========================================================================
// 7. CB09-CP02 変身!! 仮面ライダーフォーゼ
// =========================================================================
console.log("--- 7. CB09-CP02 ---")
{
    // oracle（「モジュール」ブレイヴ）
    const s = makeState("p1", "main")
    const fourze = putGw(s, "p1", "CB09-CP02", 0)
    s.players.p1.hand = [MODULE_BRAVE]
    mustAct(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "CB09-CP02 モジュール召喚")
    drainChoices(s, true)
    assert(fourze.cores === 1, "CB09-CP02 oracle: モジュールブレイヴ召喚でコア+1")
}
{
    // e1【転神：2】＋アタック時バウンス
    const s = makeState("p1", "attack")
    const fourze = putGw(s, "p1", "CB09-CP02", 3)
    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    const oppSp = putSpirit(s, "p2", VANILLA_WHITE, 1)

    enterFlash(s, "p1", atk, "CB09-CP02-e1")
    mustAct(s, "p2", { type: "pass" }, "CB09-CP02-e1 p2パス")
    mustAct(s, "p1", { type: "activateAbility", instanceId: fourze.instanceId, effectId: "CB09-CP02-e1" }, "CB09-CP02-e1 転神2")
    assert(isTenshin(fourze) && fourze.cores === 1, "CB09-CP02-e1: 転神してコア-2")

    mustAct(s, "p2", { type: "pass" }, "CB09-CP02 バトル1終了 p2パス")
    mustAct(s, "p1", { type: "pass" }, "CB09-CP02 バトル1終了 p1パス")
    mustAct(s, "p2", { type: "takeLife" }, "CB09-CP02 バトル1 ブロックパス")
    mustAct(s, "p1", { type: "attack", instanceId: fourze.instanceId }, "CB09-CP02 転神アタック")
    drainChoices(s, true)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId) && s.players.p2.hand.includes(VANILLA_WHITE), "CB09-CP02-e1: 転神アタック時に相手スピリット1体を手札に戻す")
}
{
    // e2【神域】（Q23806）：相手による破壊・消滅・デッキバウンスで手札に戻る／非合体・自分効果では不発
    // (a) 相手による破壊
    const sDes = makeState("p1", "attack")
    const gwDes = putGw(sDes, "p1", "CB09-CP02", 3) // Lv2
    putCombinedSpirit(sDes, "p1", RED_KYUKYOKU, SIMPLE_BRAVE, 2)
    resolveAction(sDes, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    drainChoices(sDes, true)
    assert(gwDes.cores === 0, "CB09-CP02-e2(破壊): コア3個をボイドへ")
    assert(sDes.players.p1.hand.includes(RED_KYUKYOKU), "CB09-CP02-e2(破壊): 合体スピリットが手札に戻った")

    // (b) 相手による消滅
    const sVan = makeState("p1", "attack")
    const gwVan = putGw(sVan, "p1", "CB09-CP02", 3) // Lv2
    putCombinedSpirit(sVan, "p1", RED_KYUKYOKU, SIMPLE_BRAVE, 1)
    resolveAction(sVan, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1 }, undefined, ["purple"], "magic")
    drainChoices(sVan, true)
    assert(gwVan.cores === 0, "CB09-CP02-e2(消滅): コア3個をボイドへ")
    assert(sVan.players.p1.hand.includes(RED_KYUKYOKU), "CB09-CP02-e2(消滅): 消滅時も手札に戻った（Q23806）")

    // (c) 相手によるデッキ下バウンス
    const sBnc = makeState("p1", "attack")
    const gwBnc = putGw(sBnc, "p1", "CB09-CP02", 3) // Lv2
    putCombinedSpirit(sBnc, "p1", RED_KYUKYOKU, SIMPLE_BRAVE, 2)
    resolveAction(sBnc, "p2", null, { type: "return", to: "deckBottom", count: 1 }, undefined, ["white"], "magic")
    drainChoices(sBnc, true)
    assert(gwBnc.cores === 0, "CB09-CP02-e2(デッキ戻し): コア3個をボイドへ")
    assert(sBnc.players.p1.hand.includes(RED_KYUKYOKU), "CB09-CP02-e2(デッキ戻し): デッキ戻し時も手札に戻った（Q23806）")

    // (d) 動かない場面：非合体スピリットの破壊では不発
    const sPlain = makeState("p1", "attack")
    const gwPlain = putGw(sPlain, "p1", "CB09-CP02", 3)
    putSpirit(sPlain, "p1", RED_KYUKYOKU, 2)
    resolveAction(sPlain, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    drainChoices(sPlain, true)
    assert(gwPlain.cores === 3 && !sPlain.players.p1.hand.includes(RED_KYUKYOKU), "CB09-CP02-e2: 非合体スピリットでは不発")

    // (e) 動かない場面：自分の効果による破壊では不発
    const sOwn = makeState("p1", "attack")
    const gwOwn = putGw(sOwn, "p1", "CB09-CP02", 3)
    putCombinedSpirit(sOwn, "p1", RED_KYUKYOKU, SIMPLE_BRAVE, 2)
    resolveAction(sOwn, "p1", null, { type: "destroy", side: "own", count: 1 }, undefined, ["red"], "magic")
    drainChoices(sOwn, true)
    assert(gwOwn.cores === 3 && !sOwn.players.p1.hand.includes(RED_KYUKYOKU), "CB09-CP02-e2: 自分の効果では不発")
}

// =========================================================================
// 8. CB09-CP04 変身!! 仮面ライダージオウ
// =========================================================================
console.log("--- 8. CB09-CP04 ---")
{
    // oracle（召喚/煌臨はターンに1回）・e2【神域】（仮面召喚＆チェンジで白軽減）
    const s = makeState("p1", "main")
    s.players.p1.reserve = 20
    const zio = putGw(s, "p1", "CB09-CP04", 1) // Lv2
    s.players.p1.hand = [KAMEN_ROCKET, KAMEN_GATACK, KAMEN_GATACK]

    // 白軽減を持つ仮面カード（CB09-050 ロケットステイツ：コスト6、軽減 白×3）がジオウの【神域】で1軽減される
    const costKamen = effectiveCost(s, "p1", getCard(KAMEN_ROCKET))
    assert(costKamen === getCard(KAMEN_ROCKET).cost - 1, `CB09-CP04-e2: 仮面召喚で白軽減が効く（cost=${costKamen}）`)

    // 仮面でない白カード（VANILLA_WHITE）はジオウ（元は赤シンボル）では白軽減されない
    const costNonKamen = effectiveCost(s, "p1", getCard(VANILLA_WHITE))
    assert(costNonKamen === getCard(VANILLA_WHITE).cost, `CB09-CP04-e2: 非仮面カードには白軽減が効かない（cost=${costNonKamen}）`)

    // 召喚/煌臨の神託はターンに1回
    mustAct(s, "p1", { type: "summon", handIndex: 1, cores: 1 }, "CB09-CP04 1体目仮面召喚")
    drainChoices(s, true)
    assert(zio.cores === 2, "CB09-CP04 oracle: 1体目の仮面（コスト3以上）召喚でコア+1")

    mustAct(s, "p1", { type: "summon", handIndex: 1, cores: 1 }, "CB09-CP04 2体目仮面召喚")
    drainChoices(s, true)
    assert(zio.cores === 2, "CB09-CP04 oracle: 同一ターン2体目の召喚では神託しない（ターンに1回）")
}
{
    // e2【神域】：【チェンジ】使用時にも軽減が効く ＋ e1【転神：3】
    const s = makeState("p1", "attack")
    const zio = putGw(s, "p1", "CB09-CP04", 3) // Lv2 & コア3
    const atk = putSpirit(s, "p1", KAMEN_GATACK, 1)
    s.players.p1.hand = [KAMEN_ROCKET] // チェンジ：コスト5[白][白][白]
    const changeCost = handAbilityEffectiveCost(s, "p1", 5, ["white", "white", "white"], getCard(KAMEN_ROCKET), "hand", "change")
    assert(changeCost === 4, `CB09-CP04-e2: 仮面の【チェンジ】でも白軽減が効く（cost=${changeCost}）`)

    enterFlash(s, "p1", atk, "CB09-CP04-e1 転神確認")
    mustAct(s, "p2", { type: "pass" }, "CB09-CP04 転神前 p2パス")

    // e1【転神：3】
    mustAct(s, "p1", { type: "activateAbility", instanceId: zio.instanceId, effectId: "CB09-CP04-e1" }, "CB09-CP04-e1 転神3")
    assert(isTenshin(zio) && effectiveBp(s, "p1", zio) === 3000 && zio.cores === 0, "CB09-CP04-e1: 転神してBP3000・コア-3")
}

console.log("✅ part2262 passed!")
