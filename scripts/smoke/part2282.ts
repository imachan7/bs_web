// smoke パート2282（BS50-074・075・078・079：BP破壊上限+3000（赤1色・創界神）／合体中ブレイヴのシンボル0（本来のコスト3以下）／造兵の残留（疲労した創界神）／合体数の対象外（青1色ヘファイストス）と神域の召喚コスト+1。BS50_PLAN_gw の u13）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardData, CardInstance, GameState, PlayerId } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { canCombineBraveCount } from "../../shared/summon"
import { summonSurcharge } from "../../shared/cost"

setCardLookup(getCard)

const C074 = "BS50-074" // 騎龍魔弓サジットボウ（赤・神話ブレイヴ）
const C075 = "BS50-075" // 陰陽ノ御札（紫・神話ブレイヴ）
const C078 = "BS50-078" // 神変形アックス・アームズ（青・神話ブレイヴ）
const C079 = "BS50-079" // 神変形ランス・アームズ（青・神話ブレイヴ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト用カード（未収録の創界神・赤のBP破壊持ち・造兵・高BP相手は同名の仮カードを立てる）
const T_RED_SP = "ZTEST2282-RED-SP" // 赤1色・コスト3・【アタック時】BP6000以下を破壊
const T_RED_SP_MULTI = "ZTEST2282-RED-MULTI" // 赤と青の2色・同じ破壊
const T_PURPLE_SP = "ZTEST2282-PURPLE-SP" // 紫1色・同じ破壊
const T_OPP_BIG = "ZTEST2282-OPP-BIG" // 相手のBP8000のスピリット（破壊対象）
const T_GW_APOLLO = "ZTEST2282-GW-APOLLO" // 名前に「アポローン」を含む創界神（赤）・【神技】でBP6000以下を破壊
const T_GW_HEPH = "ZTEST2282-GW-HEPH" // 創界神ヘファイストス（青1色）
const T_GW_AMAHARA = "ZTEST2282-GW-AMAHARA" // 名前に「アマハラ」を含む創界神（青）
const T_ZOUHEI = "ZTEST2282-ZOUHEI" // 造兵のスピリット（コスト3）
const T_BLUE_BRAVE = "ZTEST2282-BLUE-BRAVE" // 青1色のブレイヴ（追加で合体させる側。コスト4以上の条件は無視）
const T_RED_BRAVE = "ZTEST2282-RED-BRAVE" // 赤1色のブレイヴ
const T_HOST_COST3 = "ZTEST2282-HOST-COST3" // 本来のコスト3の紫スピリット（075 の合体先）
const T_HOST_COST4 = "ZTEST2282-HOST-COST4" // 本来のコスト4の紫スピリット
const T_OPP_COST3 = "ZTEST2282-OPP-COST3" // 相手のコスト3のスピリット（079の召喚コスト対象）
const T_MAEI = "ZTEST2282-MAEI" // 魔影のコスト4のスピリット（075の神技で召喚する対象）

function base(cardId: string, name: string, type: CardData["type"], colors: CardData["colors"], cost: number): CardData {
    return { cardId, name, type, colors, cost, reduction: colors, family: [], levels: [{ level: 1, cores: 0, bp: 1000 }], symbol: colors, flash: false, rarity: "X", limited: false, effect: "", effects: [] } as unknown as CardData
}

const destroyOnAttack = (id: string, maxBp: number) => ({
    id,
    kind: "triggered",
    trigger: "onAttack",
    levels: null,
    optional: false,
    action: { type: "destroy", count: 1, filter: { maxBp, kinds: ["spirit"] } },
})

CARD_DB.set(T_RED_SP, { ...base(T_RED_SP, "テスト赤1色", "spirit", ["red"], 3), levels: [{ level: 1, cores: 0, bp: 3000 }], effects: [destroyOnAttack("ZTEST2282-RED-SP-e1", 6000)] } as unknown as CardData)
CARD_DB.set(T_RED_SP_MULTI, { ...base(T_RED_SP_MULTI, "テスト赤青2色", "spirit", ["red", "blue"], 3), levels: [{ level: 1, cores: 0, bp: 3000 }], effects: [destroyOnAttack("ZTEST2282-RED-MULTI-e1", 6000)] } as unknown as CardData)
CARD_DB.set(T_PURPLE_SP, { ...base(T_PURPLE_SP, "テスト紫1色", "spirit", ["purple"], 3), levels: [{ level: 1, cores: 0, bp: 3000 }], effects: [destroyOnAttack("ZTEST2282-PURPLE-e1", 6000)] } as unknown as CardData)
CARD_DB.set(T_OPP_BIG, { ...base(T_OPP_BIG, "テスト相手BP8000", "spirit", ["purple"], 3), levels: [{ level: 1, cores: 0, bp: 8000 }], effects: [] } as unknown as CardData)
CARD_DB.set(T_GW_APOLLO, {
    ...base(T_GW_APOLLO, "テスト創界神アポローン", "nexus", ["red"], 3),
    nexusKind: "grandwalker",
    oracle: { targets: [{ cardType: "spirit" }], limit: null },
    coreLimit: null,
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    effects: [
        {
            id: "ZTEST2282-GW-APOLLO-e1",
            kind: "activated",
            ability: "skill",
            timing: "flash",
            phaseTurn: { phase: "attack", turn: "own" },
            levels: null,
            action: { type: "pay", cost: { type: "grandwalkerCores", count: 1 }, then: { type: "destroy", count: 1, filter: { maxBp: 6000, kinds: ["spirit"] } } },
        },
    ],
} as unknown as CardData)
CARD_DB.set(T_GW_HEPH, { ...base(T_GW_HEPH, "創界神ヘファイストス", "nexus", ["blue"], 3), nexusKind: "grandwalker", oracle: { targets: [{ cardType: "spirit" }], limit: null }, coreLimit: null, levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["god"], effects: [] } as unknown as CardData)
CARD_DB.set(T_GW_AMAHARA, { ...base(T_GW_AMAHARA, "テストアマハラ創界神", "nexus", ["blue"], 3), nexusKind: "grandwalker", oracle: { targets: [{ cardType: "spirit" }], limit: null }, coreLimit: null, levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["god"], effects: [] } as unknown as CardData)
CARD_DB.set(T_ZOUHEI, { ...base(T_ZOUHEI, "テスト造兵", "spirit", ["blue"], 3), family: ["造兵"], levels: [{ level: 1, cores: 0, bp: 2000 }], effects: [] } as unknown as CardData)
CARD_DB.set(T_BLUE_BRAVE, { ...base(T_BLUE_BRAVE, "テスト青ブレイヴ", "brave", ["blue"], 2), braveKind: "normal", braveCondition: { minCost: 1 }, levels: [{ level: 1, cores: 1, bp: 1000 }], braveLevels: [{ level: 1, cores: 0, bp: 1000 }], effects: [] } as unknown as CardData)
CARD_DB.set(T_RED_BRAVE, { ...base(T_RED_BRAVE, "テスト赤ブレイヴ", "brave", ["red"], 2), braveKind: "normal", braveCondition: { minCost: 1 }, levels: [{ level: 1, cores: 1, bp: 1000 }], braveLevels: [{ level: 1, cores: 0, bp: 1000 }], effects: [] } as unknown as CardData)
CARD_DB.set(T_HOST_COST3, { ...base(T_HOST_COST3, "テスト紫コスト3", "spirit", ["purple"], 3), levels: [{ level: 1, cores: 0, bp: 3000 }], effects: [] } as unknown as CardData)
CARD_DB.set(T_HOST_COST4, { ...base(T_HOST_COST4, "テスト紫コスト4", "spirit", ["purple"], 4), levels: [{ level: 1, cores: 0, bp: 4000 }], effects: [] } as unknown as CardData)
CARD_DB.set(T_MAEI, { ...base(T_MAEI, "テスト魔影コスト4", "spirit", ["purple"], 4), family: ["魔影"], levels: [{ level: 1, cores: 0, bp: 4000 }], effects: [] } as unknown as CardData)
CARD_DB.set(T_OPP_COST3, { ...base(T_OPP_COST3, "テスト相手コスト3", "spirit", ["red"], 3), levels: [{ level: 1, cores: 0, bp: 3000 }], effects: [] } as unknown as CardData)

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(br)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return br
}

const alive = (s: GameState, pid: PlayerId, inst: CardInstance) => s.players[pid].field.spirits.some((x) => x.instanceId === inst.instanceId)
// 疲労していると相手は（ブロックせずに）アタックを受けるだけなので、場面の邪魔にならない
const target8000 = (s: GameState, pid: PlayerId): CardInstance => {
    const t = putSpirit(s, pid, T_OPP_BIG, 1)
    t.isRested = true
    return t
}

console.log("=== 0. 前提: カードの機械確認 ===")
{
    assert(getCard(C074).name === "騎龍魔弓サジットボウ" && getCard(C074).braveKind === "saga", "C074は騎龍魔弓・saga")
    assert(getCard(C075).name === "陰陽ノ御札" && getCard(C075).braveKind === "saga", "C075は陰陽ノ御札・saga")
    assert(getCard(C078).name === "神変形アックス・アームズ" && getCard(C078).braveKind === "saga", "C078はアックス・saga")
    assert(getCard(C079).name === "神変形ランス・アームズ" && getCard(C079).braveKind === "saga", "C079はランス・saga")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
}

console.log("=== 1. BS50-074-e2/e3: 創界神ネクサス（アポローン）合体中、赤1色のスピリットの BP破壊上限+3000 ===")
{
    // 赤1色のスピリットのアタック時の BP6000以下の破壊が、+3000 で BP8000 を破壊できる
    const s = game("c074-red")
    const gw = putNexus(s, "p1", T_GW_APOLLO, 1)
    attachBrave(s, "p1", gw, C074)
    const host = putSpirit(s, "p1", T_RED_SP, 1)
    const target = target8000(s, "p2")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "c074: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "c074: 赤1色スピリットでアタック")
    assert(!alive(s, "p2", target), "c074: 赤1色スピリットの効果はBP上限+3000でBP8000を破壊できる")

    // 同じ盤面で紫1色は増えない（色の条件）
    const s2 = game("c074-purple-control")
    attachBrave(s2, "p1", putNexus(s2, "p1", T_GW_APOLLO, 1), C074)
    const purple = putSpirit(s2, "p1", T_PURPLE_SP, 1)
    const target2 = target8000(s2, "p2")
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "c074-control: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: purple.instanceId }) === null, "c074-control: 紫1色でアタック")
    assert(alive(s2, "p2", target2), "c074-control: 紫1色は増えず BP8000 は残る")

    // 赤を含む多色は増えない（「赤1色」）
    const s3 = game("c074-multi")
    attachBrave(s3, "p1", putNexus(s3, "p1", T_GW_APOLLO, 1), C074)
    const multi = putSpirit(s3, "p1", T_RED_SP_MULTI, 1)
    const target3 = target8000(s3, "p2")
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "c074-multi: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: multi.instanceId }) === null, "c074-multi: 赤青でアタック")
    assert(alive(s3, "p2", target3), "c074-multi: 赤を含む多色は増えない")

    // 創界神ネクサス自身の【神技】（BP6000以下の破壊）でも増える。攻撃の宣言でフラッシュの窓を開けてから使う
    const s4 = game("c074-gw")
    const gw4 = putNexus(s4, "p1", T_GW_APOLLO, 1)
    attachBrave(s4, "p1", gw4, C074)
    const attacker = putSpirit(s4, "p1", VANILLA, 1)
    const target4 = target8000(s4, "p2")
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "c074-gw: アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "c074-gw: バニラでアタック（フラッシュを使うため）")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "c074-gw: 相手がフラッシュをパス")
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: gw4.instanceId, effectId: "ZTEST2282-GW-APOLLO-e1" }) === null, "c074-gw: 神技を発動")
    assert(!alive(s4, "p2", target4), "c074-gw: 創界神ネクサスの BP破壊も上限+3000でBP8000を破壊できる")
}

console.log("=== 2. BS50-075-e2: 本来のコスト3以下の合体先と合体中、ブレイヴ自身のシンボルを0 ===")
{
    const s = game("c075-cost3")
    const host = putSpirit(s, "p1", T_HOST_COST3, 1)
    const br = attachBrave(s, "p1", host, C075)
    refreshLevelAsOverrides(s)
    assert(br.symbolsZeroContinuous === true, "本来のコスト3の合体先ではブレイヴのシンボルが0")
    assert(host.braveComposite?.symbols.length === 0, "本来のコスト3の合体先：合体中のブレイヴのシンボルは0個")

    const s2 = game("c075-cost4")
    const host2 = putSpirit(s2, "p1", T_HOST_COST4, 1)
    const br2 = attachBrave(s2, "p1", host2, C075)
    refreshLevelAsOverrides(s2)
    assert(br2.symbolsZeroContinuous !== true, "本来のコスト4の合体先ではシンボルが残る")
    assert(host2.braveComposite?.symbols.length === 1, "本来のコスト4の合体先：ブレイヴのシンボルが1個（シンボル0より1つ多い）")
}

console.log("=== 3. BS50-078-e1: 召喚時に上から3枚オープンし、造兵のスピリットか青1色のネクサスを1枚手札へ ===")
{
    const s = game("c078-summon")
    s.players.p1.deck = [T_ZOUHEI, VANILLA, VANILLA]
    s.players.p1.hand = [C078]
    s.players.p1.reserve = 20
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "c078-e1: 手札から召喚する")
    assert(s.players.p1.hand.some((id) => id === T_ZOUHEI), "c078-e1: 造兵のスピリットを1枚手札に加える")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "c078-e1: 残りのカードは破棄する")
    assert(s.players.p1.deck.length === 0, "c078-e1: オープンした3枚はデッキから離れる")
}

console.log("=== 3a. BS50-078-e2: 創界神ネクサス合体中の【神域】。相手の効果で破壊された造兵を、創界神を疲労させて疲労状態で残す ===")
{
    const s = game("c078-revive")
    const gw = putNexus(s, "p1", T_GW_HEPH, 0)
    attachBrave(s, "p1", gw, C078)
    const zouhei = putSpirit(s, "p1", T_ZOUHEI, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "c078-e2: アタックステップへ（お互いのアタックステップ）")
    destroySpirit(s, "p1", zouhei.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(alive(s, "p1", zouhei), "c078-e2: 相手の効果で破壊された造兵が残る")
    assert(zouhei.isRested === true, "c078-e2: 残った造兵は疲労状態")
    assert(gw.isRested === true, "c078-e2: 支払いに創界神ネクサスが疲労した")

    // スピリットに合体中（創界神ネクサス合体中ではない）なら【神域】は働かない
    const s2 = game("c078-spirit-host")
    const host = putSpirit(s2, "p1", T_HOST_COST4, 1)
    attachBrave(s2, "p1", host, C078)
    const zouhei2 = putSpirit(s2, "p1", T_ZOUHEI, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "c078-spirit-host: アタックステップへ")
    destroySpirit(s2, "p1", zouhei2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!alive(s2, "p1", zouhei2), "c078-spirit-host: スピリット合体中の 078 は【神域】として働かない")

    // 創界神ネクサスが疲労していればコストを払えず残せない
    const s3 = game("c078-no-cost")
    const gw3 = putNexus(s3, "p1", T_GW_HEPH, 0)
    gw3.isRested = true
    attachBrave(s3, "p1", gw3, C078)
    const zouhei3 = putSpirit(s3, "p1", T_ZOUHEI, 1)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "c078-no-cost: アタックステップへ")
    destroySpirit(s3, "p1", zouhei3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!alive(s3, "p1", zouhei3), "c078-no-cost: 疲労した創界神しかいなければ残せない")

    // 自分の効果で破壊されたときは残せない
    const s4 = game("c078-own")
    attachBrave(s4, "p1", putNexus(s4, "p1", T_GW_HEPH, 0), C078)
    const zouhei4 = putSpirit(s4, "p1", T_ZOUHEI, 1)
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "c078-own: アタックステップへ")
    destroySpirit(s4, "p1", zouhei4.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!alive(s4, "p1", zouhei4), "c078-own: 自分の効果で破壊されたときは残らない")
}

console.log("=== 3b. BS50-075-e3: 創界神（天原）合体中、ターンに1回、コア4個を払いトラッシュの魔影のスピリットを支払わずに召喚 ===")
{
    const s = game("c075-summon")
    const gw = putNexus(s, "p1", T_GW_AMAHARA, 4)
    attachBrave(s, "p1", gw, C075)
    s.players.p1.trashCards.push(T_MAEI)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "c075-e3: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "c075-e3: バニラでアタック（フラッシュを使うため）")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "c075-e3: 相手がフラッシュをパス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: s.players.p1.field.combinedBraves[0]!.instanceId, effectId: "BS50-075-e3" }) === null, "c075-e3: 合体中のブレイヴの神技を発動")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === T_MAEI), "c075-e3: トラッシュの魔影のスピリットを支払わずに召喚する")
    assert(gw.cores === 0, "c075-e3: 4個のコストを払った")
}

console.log("=== 4. BS50-079: 青1色ヘファイストスの合体数に数えない／相手の召喚コスト+1 ===")
{
    // 青1色のブレイヴと合体中でも、青1色の 079 は数えられずに合体できる
    const s = game("c079-blue")
    const gw = putNexus(s, "p1", T_GW_HEPH, 0)
    attachBrave(s, "p1", gw, T_BLUE_BRAVE)
    assert(canCombineBraveCount(s, "p1", gw, C079), "c079: 青1色ヘファイストスは青のブレイヴ合体中でも 079 と合体できる")

    // 先に 079 が合体していて、赤いブレイヴを足そうとすると、ヘファイストスは青以外を含むので断られる
    const s2 = game("c079-red-incoming")
    const gw2 = putNexus(s2, "p1", T_GW_HEPH, 0)
    attachBrave(s2, "p1", gw2, C079)
    assert(!canCombineBraveCount(s2, "p1", gw2, T_RED_BRAVE), "c079: 079 が合体中に赤いブレイヴは合体できない")

    // 赤いブレイヴと合体中のヘファイストスには、079 は合体できない（判定の時点で青以外が混ざる）
    const s3 = game("c079-red-held")
    const gw3 = putNexus(s3, "p1", T_GW_HEPH, 0)
    attachBrave(s3, "p1", gw3, T_RED_BRAVE)
    assert(!canCombineBraveCount(s3, "p1", gw3, C079), "c079: 赤いブレイヴと合体中のヘファイストスには 079 は合体できない")

    // 相手の召喚コスト+1：コア3個以上で、手札のコスト3以下のスピリットの召喚に1コスト余分
    const s4 = game("c079-surcharge")
    attachBrave(s4, "p1", putNexus(s4, "p1", T_GW_HEPH, 3), C079)
    s4.turnPlayer = "p2" // 079 の【神域】は「相手のメインステップ」＝相手（召喚する側）のターン
    assert(summonSurcharge(s4, "p2", getCard(T_OPP_COST3), false, [], undefined) === 1, "c079: コア3個以上で相手のコスト3スピリットの召喚は1コスト余分")

    // コア2個では掛からない
    const s5 = game("c079-surcharge-2")
    attachBrave(s5, "p1", putNexus(s5, "p1", T_GW_HEPH, 2), C079)
    s5.turnPlayer = "p2"
    assert(summonSurcharge(s5, "p2", getCard(T_OPP_COST3), false, [], undefined) === 0, "c079: コア2個では余分に掛からない")
}

console.log("すべてのチェックに合格しました 🎉（part2282）")
