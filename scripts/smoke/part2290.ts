// smoke パート2290（BS51 gw10：BS51-009・049・084。G51-1 whileInTrash／G51-8 トラッシュ召喚の条件／G51-9 相手の《神託》1ターン1回／G51-20 色1色のシンボル0）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyBpThresholdBonusFor } from "../../server/src/logic/EffectModules"
import { flushBounces, markBounce } from "../../server/src/logic/bounce"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"

const C009 = "BS51-009" // 暴走竜バリオウ（赤・地竜/天渡）
const C049 = "BS51-049" // ヴィシュナーガ・マツヤ（白・甲竜）
const C084 = "BS51-084" // アマテラスの太陽神殿（赤・白・創界神ネクサスではないネクサス）
const KIKOU = "BS51-050" // 攻性・天照機巧タジカラオ（白・コスト4・家臣/機巧）
const C004 = "BS50-004" // 冥界の恐竜人ヴェロキック（赤・天渡/地竜）
const C021 = "BS49-021" // 蛇術師ヘム・ネセル（紫・コスト5・妖蛇。アタック時にコアを取り除く相手スピリット）
const C037 = "BSC35-037" // プロデューサーヘラ（黄・創界神ネクサス。配置時に詩姫2体ぶんの《神託》）
const SHIKI_A = "BSC35-003" // ［スターフェス］フォンニーナ（詩姫。《神託》の対象）
const SHIKI_B = "BSC35-006" // ［スターフェス］ネイ・ランテイル（詩姫。《神託》の対象）
const RED_GW = "BS44-X07" // 創界神アポローン（赤1色・創界神ネクサス）
const WHITE_GW = "BS44-X09" // 創界神アルテミス（白1色・創界神ネクサス）
const YELLOW_GW = "BSC33-CP02" // プロデューサーリリ（黄1色・創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_BRAVE = "CB09-066" // ランチャーモジュール（白・コスト2・ブレイヴ）。赤の創界神に合体させて2色にする

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C009).name === "暴走竜バリオウ" && getCard(C009).type === "spirit", "BS51-009 確認")
    assert(getCard(C049).name === "ヴィシュナーガ・マツヤ" && getCard(C049).type === "spirit", "BS51-049 確認")
    assert(getCard(C084).name === "アマテラスの太陽神殿" && getCard(C084).type === "nexus", "BS51-084 確認")
    assert(getCard(C084).colors.length === 2 && getCard(C084).colors.includes("red") && getCard(C084).colors.includes("white"), "BS51-084 は赤白の2色")
    assert(getCard(KIKOU).family.includes("機巧"), "BS51-050 は機巧")
    assert(getCard(C004).family.includes("地竜"), "BS50-004 は地竜")
    assert(getCard(C037).nexusKind === "grandwalker" && getCard(C037).oracle !== undefined, "BSC35-037 は《神託》を持つ創界神ネクサス")
    assert(getCard(RED_GW).nexusKind === "grandwalker" && getCard(RED_GW).colors.length === 1 && getCard(RED_GW).colors[0] === "red", "RED_GW は赤1色の創界神")
    assert(getCard(WHITE_GW).nexusKind === "grandwalker" && getCard(WHITE_GW).colors[0] === "white", "WHITE_GW は白1色の創界神")
    assert(getCard(YELLOW_GW).nexusKind === "grandwalker" && getCard(YELLOW_GW).colors[0] === "yellow", "YELLOW_GW は黄1色の創界神")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function levelCores(cardId: string, level: number): number {
    return getCard(cardId).levels.find((l) => l.level === level)!.cores
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summon(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].hand.unshift(cardId)
    const err = handleAction(s, pid, { type: "summon", handIndex: 0 })
    assert(err === null, `${cardId} 召喚 (${err})`)
}

// ---- BS51-009：トラッシュにある間の BP破壊上限 +1000（G51-1）／疲労中の効果耐性（BS49-010 と同形）----
console.log("=== 1. BS51-009 暴走竜バリオウ（e1：トラッシュにある間の上限+1000 ／ e2：疲労中は相手の効果を受けない） ===")
{
    const s = game("bs51-009-trash")
    const src = put(s, "p1", C004, levelCores(C004, 1))
    s.players.p1.trashCards = [C009]
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, src.cardId, src) === 1000, "e1 動く：トラッシュにある間、地竜スピリットのBP破壊上限+1000")

    const s2 = game("bs51-009-field")
    const src2 = put(s2, "p1", C004, levelCores(C004, 1))
    put(s2, "p1", C009, levelCores(C009, 1))
    assert(destroyBpThresholdBonusFor(s2, "p1", "spirit", true, src2.cardId, src2) === 0, "e1 動かない：場にいる間は上がらない")

    // e1a：発生源が「創界神アヌビス」の効果のBP破壊上限+1000（トラッシュにある間だけ）。カードデータに無いので、テスト用ダミーを CARD_DB に一時登録する
    const ANUBIS = "TEST-BS51-ANUBIS"
    CARD_DB.set(ANUBIS, { ...getCard(RED_GW), cardId: ANUBIS, name: "創界神アヌビス" })
    const sa = game("bs51-009-anubis")
    sa.players.p1.trashCards = [C009]
    const anubis = putGw(sa, "p1", ANUBIS, 1)
    assert(destroyBpThresholdBonusFor(sa, "p1", "nexus", true, ANUBIS, anubis) === 1000, "e1a 動く：トラッシュにある間、創界神アヌビスの BP破壊上限+1000")
    const sa2 = game("bs51-009-anubis-field")
    const anubis2 = putGw(sa2, "p1", ANUBIS, 1)
    put(sa2, "p1", C009, levelCores(C009, 1))
    assert(destroyBpThresholdBonusFor(sa2, "p1", "nexus", true, ANUBIS, anubis2) === 0, "e1a 動かない：場にいる間は上がらない")
    CARD_DB.delete(ANUBIS)

    // e2 動く：疲労中は相手スピリットの効果を受けない（BS49-010 の場面と同じ組み立て）
    const s3 = game("bs51-009-e2")
    const sp = put(s3, "p1", C009, levelCores(C009, 1), true)
    refreshLevelAsOverrides(s3)
    s3.turnPlayer = "p2"
    const opp = put(s3, "p2", C021, 1)
    act(s3, "p2", { type: "nextPhase" })
    act(s3, "p2", { type: "attack", instanceId: opp.instanceId })
    assert(sp.cores === levelCores(C009, 1), "e2 動く：疲労中は相手スピリットの効果を受けない")

    // e2 動かない：回復中なら受ける
    const s4 = game("bs51-009-e2-active")
    const sp4 = put(s4, "p1", C009, levelCores(C009, 1), false)
    s4.turnPlayer = "p2"
    const opp4 = put(s4, "p2", C021, 1)
    act(s4, "p2", { type: "nextPhase" })
    act(s4, "p2", { type: "attack", instanceId: opp4.instanceId })
    assert(sp4.cores < levelCores(C009, 1), "e2 動かない：回復中は相手スピリットの効果を受ける")
}

// ---- BS51-009 e3：Lv2 のアタック時に1枚ドロー→BP5000以下の相手スピリット1体を破壊（対象がいなくてもドローは済む）----
{
    const s = game("bs51-009-e3")
    const atk = put(s, "p1", C009, levelCores(C009, 2))
    const target = put(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.players.p1.hand.length === 1 && s.players.p1.deck.length === deckBefore - 1, "e3 動く：アタック時に1枚ドロー")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "e3 動く：BP3000の相手スピリットを破壊")

    const s2 = game("bs51-009-e3-none")
    const atk2 = put(s2, "p1", C009, levelCores(C009, 2))
    const deckBefore2 = s2.players.p1.deck.length
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(s2.players.p1.hand.length === 1 && s2.players.p1.deck.length === deckBefore2 - 1, "e3 対象なし：ドローは済む")

    // Lv1 では e3 は働かない
    const s3 = game("bs51-009-e3-lv1")
    const atk3 = put(s3, "p1", C009, levelCores(C009, 1))
    const target3 = put(s3, "p2", VANILLA, 1)
    act(s3, "p1", { type: "nextPhase" })
    act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(s3.players.p1.hand.length === 0 && s3.players.p2.field.spirits.some((x) => x.instanceId === target3.instanceId), "e3 動かない：Lv1ではドローも破壊もない")
}

// ---- BS51-049 e3：Lv2 のみ【重装甲：赤/黄】 ----
{
    const s = game("bs51-049-e3")
    const low = put(s, "p1", C049, levelCores(C049, 1))
    assert(!spiritHasKeyword(s, "p1", low, "heavyArmor"), "e3 動かない：Lv1では【重装甲】が無い")
    const high = put(s, "p1", C049, levelCores(C049, 2))
    assert(spiritHasKeyword(s, "p1", high, "heavyArmor"), "e3 動く：Lv2では【重装甲】が付く")
}

// ---- BS51-049：トラッシュ召喚の条件（G51-8）----
console.log("=== 2. BS51-049 ヴィシュナーガ・マツヤ（e1：手札/手元の合計が相手と同じか少ないとき、自分のエンドステップにトラッシュから召喚） ===")
{
    // 動く：両者とも手札0で同じ。自分のエンドステップにトラッシュから召喚される
    const s = game("bs51-049-equal")
    s.players.p1.trashCards = [C049]
    endTurn(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C049), "e1 動く：合計が同じなら自分のエンドステップにトラッシュから召喚")

    // 動かない：自分の手札が1枚多い
    const s2 = game("bs51-049-more")
    s2.players.p1.trashCards = [C049]
    s2.players.p1.hand = [VANILLA]
    endTurn(s2)
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === C049) && s2.players.p1.trashCards.includes(C049), "e1 動かない：自分の合計が多いと召喚されない")
    assert(s2.pendingChoice === null, "e1 動かない：条件に合わないので聞かれない")

    // 動く：自分の手札1枚・相手の手札1枚で同じ（合計が等しい）
    const s3 = game("bs51-049-equal-one")
    s3.players.p1.trashCards = [C049]
    s3.players.p1.hand = [VANILLA]
    s3.players.p2.hand = [VANILLA]
    endTurn(s3)
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === C049), "e1 動く：自分と相手の合計が同じ1枚ずつなら召喚される")
}

// ---- BS51-049 e2：相手の創界神ネクサスの《神託》はターンに1回（G51-9・Q8086）----
// 相手（p2）が BSC35-037 を配置して《神託》→ 同じターンに詩姫を召喚しても《神託》できない
function oracleScene(seed: string, with049: boolean): GameState {
    const s = game(seed)
    if (with049) put(s, "p1", C049, levelCores(C049, 1))
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.deck = [SHIKI_A, SHIKI_B, VANILLA, ...s.players.p2.deck]
    s.players.p2.hand = [C037]
    return s
}

console.log("=== 3. BS51-049 e2：相手の《神託》はターン1回（Q8086） ===")
{
    // 動く：相手が配置の《神託》をした後、同じターンの召喚では《神託》できない
    const s = oracleScene("bs51-049-oracle", true)
    assert(handleAction(s, "p2", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "相手が 037 を配置")
    const gw = s.players.p2.field.grandwalkers.find((x) => x.cardId === C037)!
    assert(gw.cores === 2, `配置時の《神託》で詩姫2体ぶんコア+2 (cores=${gw.cores})`)
    summon(s, "p2", SHIKI_A)
    assert(gw.cores === 2, `e2 動く：同じターンの詩姫召喚では《神託》できない (cores=${gw.cores})`)

    // 動く：次のターンは《神託》できる
    s.turn = 4
    summon(s, "p2", SHIKI_B)
    assert(gw.cores === 3, `e2 動く：次のターンは《神託》できる (cores=${gw.cores})`)

    // 動かない：自分（049の持ち主）の創界神ネクサスは止まらない
    const own = game("bs51-049-own")
    put(own, "p1", C049, levelCores(C049, 1))
    own.players.p1.deck = [SHIKI_A, SHIKI_B, VANILLA, ...own.players.p1.deck]
    own.players.p1.hand = [C037]
    assert(handleAction(own, "p1", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "自分が 037 を配置")
    const ownGw = own.players.p1.field.grandwalkers.find((x) => x.cardId === C037)!
    summon(own, "p1", SHIKI_A)
    assert(ownGw.cores === 3, `e2 動かない：自分の創界神ネクサスは同じターンでも《神託》できる (cores=${ownGw.cores})`)

    // 動かない：049 が無ければ相手の《神託》も同じターンに2回できる
    const none = oracleScene("bs51-049-none", false)
    assert(handleAction(none, "p2", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "049なし：相手が 037 を配置")
    const noneGw = none.players.p2.field.grandwalkers.find((x) => x.cardId === C037)!
    summon(none, "p2", SHIKI_A)
    assert(noneGw.cores === 3, `e2 動かない：049が無ければ同じターンでも《神託》できる (cores=${noneGw.cores})`)

    // 《神託》した後から 049 が出ても、そのターンの1回に数える
    const late = oracleScene("bs51-049-late", false)
    assert(handleAction(late, "p2", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "049が出る前に相手が 037 を配置")
    const lateGw = late.players.p2.field.grandwalkers.find((x) => x.cardId === C037)!
    put(late, "p1", C049, levelCores(C049, 1))
    summon(late, "p2", SHIKI_A)
    assert(lateGw.cores === 2, `e2 動く：後から出た049でも、済ませた《神託》を数える (cores=${lateGw.cores})`)

    // 「置かない」と答えた《神託》は1回に数えない
    const ask = oracleScene("bs51-049-decline", true)
    const askGw = createInstance(C037, 1, 0)
    ask.players.p2.field.grandwalkers.push(askGw)
    ask.players.p2.oracleMode = "ask"
    ask.interactiveTargets = true
    refreshLevelAsOverrides(ask)
    summon(ask, "p2", SHIKI_A)
    assert(ask.pendingChoice?.prompt.includes("《神託》") === true, "召喚の《神託》を置くか聞かれる")
    assert(handleAction(ask, "p2", { type: "resolveChoice", decline: true } as never) === null, "置かない")
    assert(askGw.cores === 0, "置かなければコアは増えない")
    // SHIKI_B は自分の『召喚時』も持つので、《神託》は解決順の候補に並ぶ
    summon(ask, "p2", SHIKI_B)
    assert(JSON.stringify(ask.pendingChoice).includes("《神託》"), "e2 動かない：置かなかった《神託》は数えないので、同じターンでも発揮できる")
}

// ---- BS51-084 e3：相手のメインの、相手の赤1色／白1色の創界神ネクサスのシンボルを0（G51-20・Q23055）----
console.log("=== 4. BS51-084 アマテラスの太陽神殿（e3：相手のメインで赤1色・白1色の創界神ネクサスのシンボル0） ===")
{
    assert(cardHasFamily(game("bs51-084-family"), "p1", getCard(C084), "天渡"), "e1：場の外でも系統「天渡」を持つ")
    const base = (seed: string, turnPlayer: PlayerId): GameState => {
        const s = game(seed)
        s.players.p1.field.nexuses.push(createInstance(C084, s.turn, levelCores(C084, 2)))
        s.turnPlayer = turnPlayer
        s.phase = "main"
        return s
    }

    // 動く：相手のメインで赤1色の相手の創界神はシンボル0
    const s = base("bs51-084-red", "p2")
    const red = putGw(s, "p2", RED_GW, 1)
    refreshLevelAsOverrides(s)
    assert(red.symbolsZeroContinuous === true, "e3 動く：相手メインで赤1色の創界神のシンボル0")

    // 動く：白1色も0
    const s2 = base("bs51-084-white", "p2")
    const white = putGw(s2, "p2", WHITE_GW, 1)
    refreshLevelAsOverrides(s2)
    assert(white.symbolsZeroContinuous === true, "e3 動く：相手メインで白1色の創界神のシンボル0")

    // 動かない：黄1色は0にならない
    const s3 = base("bs51-084-yellow", "p2")
    const yellow = putGw(s3, "p2", YELLOW_GW, 1)
    refreshLevelAsOverrides(s3)
    assert(yellow.symbolsZeroContinuous !== true, "e3 動かない：黄1色の創界神は対象外")

    // 動かない：2色以上（効果で白が加わった赤の創界神）は0にならない（Q23055）
    const s4 = base("bs51-084-twocolor", "p2")
    const mixed = putGw(s4, "p2", RED_GW, 1)
    attachBrave(s4, "p2", mixed, createInstance(WHITE_BRAVE, s4.turn, 0))
    assert(mixed.braveComposite !== undefined, "合体先の創界神にブレイヴが付いた")
    refreshLevelAsOverrides(s4)
    assert(mixed.symbolsZeroContinuous !== true, "e3 動かない：2色になった赤の創界神は0にならない")

    // 動かない：自分のメインでは効かない
    const s5 = base("bs51-084-own", "p1")
    const own = putGw(s5, "p2", RED_GW, 1)
    refreshLevelAsOverrides(s5)
    assert(own.symbolsZeroContinuous !== true, "e3 動かない：自分のメインステップでは0にならない")

    // 動かない：Lv1 では効かない
    const s6 = game("bs51-084-lv1")
    s6.players.p1.field.nexuses.push(createInstance(C084, s6.turn, levelCores(C084, 1)))
    s6.turnPlayer = "p2"
    s6.phase = "main"
    const lv1 = putGw(s6, "p2", RED_GW, 1)
    refreshLevelAsOverrides(s6)
    assert(lv1.symbolsZeroContinuous !== true, "e3 動かない：Lv1では0にならない")
}

// ---- BS51-084 e2：相手の効果で手札に戻るとき、手札1枚の破棄で同じ状態で残る ----
console.log("=== 5. BS51-084 e2：武竜/機巧が相手の効果で手札へ戻るとき、手札1枚破棄で残る ===")
{
    // 動く：破棄すると機巧は同じ状態（疲労）で残り、手札1枚がトラッシュへ
    const s = game("bs51-084-e2-keep", true)
    s.players.p1.field.nexuses.push(createInstance(C084, s.turn, levelCores(C084, 1)))
    const kikou = put(s, "p1", KIKOU, 1, true)
    s.players.p1.hand = [VANILLA]
    const oppSrc = put(s, "p2", VANILLA, 1)
    s.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSrc.instanceId, type: "spirit", colors: ["red"] }
    markBounce(s, "p1", kikou, "hand", "テスト相手効果の手札戻し")
    delete s.currentEffectSource
    flushBounces(s)
    assert(s.pendingChoice?.kind === "option", "e2 対話：残すかどうかを聞かれる")
    handleAction(s, "p1", { type: "resolveChoice", option: "フィールドに残る" })
    if (s.pendingChoice?.kind === "card") handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice === null, "e2 対話：完了")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === kikou.instanceId) && kikou.isRested === true, "e2 動く：疲労のまま残る")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(VANILLA), "e2 動く：手札1枚は破棄された")

    // 動かない：残さない（破棄しない）と手札へ戻る
    const s2 = game("bs51-084-e2-return", true)
    s2.players.p1.field.nexuses.push(createInstance(C084, s2.turn, levelCores(C084, 1)))
    const kikou2 = put(s2, "p1", KIKOU, 1, true)
    s2.players.p1.hand = [VANILLA]
    const src2 = put(s2, "p2", VANILLA, 1)
    s2.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: src2.instanceId, type: "spirit", colors: ["red"] }
    markBounce(s2, "p1", kikou2, "hand", "テスト相手効果の手札戻し")
    delete s2.currentEffectSource
    flushBounces(s2)
    handleAction(s2, "p1", { type: "resolveChoice", option: "残らない" })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === kikou2.instanceId) && s2.players.p1.hand.includes(KIKOU), "e2 動かない：残らなければ手札へ戻る")
    assert(s2.players.p1.hand.includes(VANILLA) && s2.players.p1.trashCards.length === 0, "e2 動かない：手札は破棄されない")
}

console.log("すべてのチェックに合格しました 🎉（part2290）")
