// smoke パート2419（BS53-t1 13枚18面 ＋ 部品 F53A-2・F53A-5・F53A-7 ＋ Q8358手札保護）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    getCard,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { exhaustSpirit, refreshSpirit } from "../../server/src/logic/state/exhaust"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { effectiveBp } from "../../shared/rules"
import { activeFlashSummonFromHand } from "../../shared/rules/keywordState"
import { soulCoreFromTrashBlocked } from "../../shared/rules/constraints"
import { validateSummon } from "../../server/src/logic/RuleValidator"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { effectiveCost } from "../../shared/cost"
import { currentLevel } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非起幻）
const RED_C5 = "BS01-018" // ドラグノ王（赤・コスト5）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤1色ネクサス）
const BLUE_NEXUS = "BS03-113" // 力奪う凱旋門（青1色ネクサス）
const RED_BLUE_NEXUS = "BS19-096" // 海魔巣食う海域（赤青2色ネクサス）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・コスト4・召喚条件：赤スピリット1体以上）
const ULT_BURST = "BS28-056" // アルティメット・ランスロット（バースト：魔影召喚後、自身召喚）
const ALEX_BURST = "BS52-RV007" // 選ばれし探索者アレックス（セット中無敵・ライフ減少後バースト）
const HAND_IMMUNE = "BS39-002" // 自分の手札は相手の効果を受けない（Lv1〜2）
const DEADLY_BALANCE = "BS01-125" // デッドリィバランス（お互い1体ずつ同時破壊）
const HEAVY_PURPLE = "BS12-027" // 近衛機クリザンテMk-VIII（【重装甲：紫】）
const WHITE_WALL = "BS01-144" // サイレントウォール（アタックステップ終了）
const PURPLE_KIGEN = "BS53-013" // キャメロット・ナイトX（紫1色・起幻）
const PURPLE_MULTI = "BS52-RV007" // 選ばれし探索者アレックス（6色・起幻）
const GREEN_C6 = "BS52-RV003" // 霊樹の守り神ブランボアー（緑・コスト7・起幻）
const MAGIC_DESTROY_4000 = "BS01-121" // フレイムダンス（赤マジック・BP4000以下破壊）
const MAGIC_GREEN_EXHAUST = "BS06-100" // ソーンプリズン（緑マジック・疲労）
const MAGIC_BOUNCE = "BS01-146" // ドリームリボン（相手スピリット1体手札戻し）
const MAGIC_EXCLUDE = "BS15-082" // 除外用マジック確認の代わりに resolveAction で除外も検証
const GW_APOLLO = "BS44-X07" // 創界神アポローン
const MAEI_SPIRIT = "BS02-018" // 魔影スピリット（BS28-056 バースト前半の候補）

// テスト専用カード（BS53-t1 時点で未実装の系統組み合わせ・同時アルティメット召喚の検証用）
const DUMMY_RED_SEIO = "TEST-2419-RED-SEIO"
const DUMMY_GREEN_KIGEN_KAKU = "TEST-2419-GREEN-KAKU"
const DUMMY_GREEN_KIGEN_SEIO = "TEST-2419-GREEN-SEIO"
const DUMMY_SIMULTANEOUS_ULT = "TEST-2419-SIMUL-ULT"
const DUMMY_RED_BRAVE = "TEST-2419-RED-BRAVE"

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

function makeDummySpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp1 = 3000,
): CardData {
    const firstColor = colors[0]
    assert(firstColor !== undefined, `${cardId}: 色が空`)
    if (firstColor === undefined) throw new Error(`${cardId}: 色が空`)
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [
            { level: 1, cores: 1, bp: bp1 },
            { level: 2, cores: 3, bp: bp1 + 3000 },
        ],
        symbol: [firstColor],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }
}

registerCard(makeDummySpirit(DUMMY_RED_SEIO, "テスト赤醒皇", ["red"], 4, ["起幻", "醒皇"]))
registerCard(makeDummySpirit(DUMMY_GREEN_KIGEN_KAKU, "テスト緑起幻殻人", ["green"], 4, ["起幻", "殻人"]))
registerCard(makeDummySpirit(DUMMY_GREEN_KIGEN_SEIO, "テスト緑起幻醒皇", ["green"], 4, ["起幻", "醒皇"]))
registerCard({
    cardId: DUMMY_SIMULTANEOUS_ULT,
    name: "テスト同時アルティメット召喚",
    type: "magic",
    colors: ["red"],
    cost: 0,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "TEST-2419-SIMUL-ULT-e1",
            kind: "magic",
            timing: "main",
            action: {
                type: "moveCards",
                from: "hand",
                dest: "summon",
                pay: "free",
                count: 2,
                pick: { cardType: "ultimate" },
            },
        },
    ],
})
registerCard({
    cardId: DUMMY_RED_BRAVE,
    name: "テスト赤限定ブレイヴ",
    type: "brave",
    braveKind: "normal",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["星魂"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    braveCondition: { minCost: 3, color: "red" },
    effect: "",
    effects: [],
})

function makeState(interactive = false): GameState {
    const s = createGame("bs53-t1", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 15 }, p2: { [VANILLA]: 15 } })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array(15).fill(VANILLA)
    s.players.p2.deck = Array(15).fill(VANILLA)
    return s
}

function passBattleToEnd(s: GameState): void {
    for (let i = 0; i < 16 && s.battle; i++) {
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
        } else {
            const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
            act(s, def, { type: "takeLife" })
        }
    }
}


function pickFirstChoice(s: GameState, pid: PlayerId): void {
    const pc = s.pendingChoice
    if (!pc) return
    if (pc.kind === "option") {
        const opt = pc.options?.[0]
        assert(opt !== undefined, "選択肢が空")
        if (opt === undefined) return
        act(s, pid, { type: "resolveChoice", option: opt })
    } else if (pc.kind === "card") {
        act(s, pid, { type: "resolveChoice", cardIndex: 0 })
    } else {
        const id = pc.candidates[0]
        assert(id !== undefined, "対象候補が空")
        if (id === undefined) return
        act(s, pid, { type: "resolveChoice", instanceId: id })
    }
}

function assertNoBackOffField(s: GameState, label: string): void {
    const err = checkNoBackFaceOffField(s)
    assert(err === null, `${label}: 裏面が場外に漏れていない (${err ?? ""})`)
}

// ============================================================
console.log("=== 1. BS53-002 ファイザードX ＋ F53A-2（Q8290〜Q8294） ===")
// ============================================================
{
    // 1-1. Lv1〜3 アタック時：カウント0はドローなし、カウント1以上で1ドロー
    const s = makeState(false)
    s.phase = "attack"
    const f0 = putOnField(s, "p1", "BS53-002", 1)
    const h0 = s.players.p1.hand.length
    act(s, "p1", { type: "attack", instanceId: f0.instanceId })
    assert(s.players.p1.hand.length === h0, "BS53-002-1: カウント0でアタック時はドローしない")
    passBattleToEnd(s)

    const s1 = makeState(false)
    s1.phase = "attack"
    addCount(s1, "p1", 1)
    const f1 = putOnField(s1, "p1", "BS53-002", 1)
    const h1 = s1.players.p1.hand.length
    act(s1, "p1", { type: "attack", instanceId: f1.instanceId })
    assert(s1.players.p1.hand.length === h1 + 1, "BS53-002-1: カウント1以上でアタック時に1枚ドロー")
    passBattleToEnd(s1)

    // 1-2. Lv2〜3 相手ターン：アルティメット召喚時にライフ1個をトラッシュへ（通常コア＆ソウルコアのみでも可）
    const s2 = makeState(false)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    putOnField(s2, "p1", "BS53-002", 3) // Lv2
    putOnField(s2, "p2", VANILLA, 1) // 赤アルティメットの召喚条件用
    s2.players.p2.hand = [ULT_RED]
    const lifeBefore = s2.players.p2.life
    const trashBefore = s2.players.p2.trashCores
    act(s2, "p2", { type: "summon", handIndex: 0 })
    assert(s2.players.p2.field.ultimates.length === 1, "BS53-002-2: ライフ1個をトラッシュへ置いてアルティメット召喚成功")
    assert(s2.players.p2.life === lifeBefore - 1 && s2.players.p2.trashCores === trashBefore + 4, "BS53-002-2: ライフ-1・トラッシュ+1（召喚コスト3+ライフ1）")

    // ソウルコアのみがライフにあってもトラッシュへ置ける（ボイド行きではないため）
    const s2sc = makeState(false)
    s2sc.turnPlayer = "p2"
    s2sc.priorityPlayer = "p2"
    putOnField(s2sc, "p1", "BS53-002", 3)
    putOnField(s2sc, "p2", VANILLA, 1)
    s2sc.players.p2.life = 1
    s2sc.players.p2.soulCore = { zone: "life" }
    s2sc.players.p2.hand = [ULT_RED]
    assert(validateSummon(s2sc, "p2", 0, undefined, 3) === null, "BS53-002-2: ライフがソウルコア1個だけでもトラッシュ行きなら召喚可")

    // 動かない：Lv1では効かない／自分ターンでは効かない／スピリット召喚では要求しない
    const sNo1 = makeState(false)
    sNo1.turnPlayer = "p2"
    sNo1.priorityPlayer = "p2"
    putOnField(sNo1, "p1", "BS53-002", 1) // Lv1
    putOnField(sNo1, "p2", VANILLA, 1)
    sNo1.players.p2.hand = [ULT_RED]
    act(sNo1, "p2", { type: "summon", handIndex: 0 })
    assert(sNo1.players.p2.life === 5, "BS53-002-2: Lv1ではライフ支払いを要求しない")

    const sNo2 = makeState(false)
    sNo2.turnPlayer = "p2"
    sNo2.priorityPlayer = "p2"
    putOnField(sNo2, "p1", "BS53-002", 3)
    sNo2.players.p2.hand = [VANILLA]
    act(sNo2, "p2", { type: "summon", handIndex: 0 })
    assert(sNo2.players.p2.life === 5, "BS53-002-2: スピリット召喚ではライフ支払いを要求しない")

    // Q8290：手札耐性があってもプレイヤー対象のためライフ1個をトラッシュへ置く
    const s8290 = makeState(false)
    s8290.turnPlayer = "p2"
    s8290.priorityPlayer = "p2"
    putOnField(s8290, "p1", "BS53-002", 3)
    putOnField(s8290, "p2", HAND_IMMUNE, 1) // p2手札は相手の効果を受けない
    putOnField(s8290, "p2", VANILLA, 1)
    s8290.players.p2.hand = [ULT_RED]
    act(s8290, "p2", { type: "summon", handIndex: 0 })
    assert(s8290.players.p2.life === 4 && s8290.players.p2.trashCores === 3, "Q8290: 手札保護があってもプレイヤー対象のためライフ1個をトラッシュへ置く")

    // Q8294：この効果でライフが減ったとき、セット中無敵のバースト（アレックス）を発動宣言しても効果を発揮せずトラッシュへ
    const s8294 = makeState(true)
    s8294.turnPlayer = "p2"
    s8294.priorityPlayer = "p2"
    putOnField(s8294, "p1", "BS53-002", 3)
    putOnField(s8294, "p2", VANILLA, 1)
    placeBurst(s8294, "p2", ALEX_BURST)
    s8294.players.p2.hand = [ULT_RED]
    const p2HandBefore = s8294.players.p2.hand.length
    act(s8294, "p2", { type: "summon", handIndex: 0 })
    assert(s8294.pendingChoice?.kind === "option" && s8294.pendingChoice.sourceCardId === "BS53-002" && s8294.pendingChoice.effectDefId === "BS53-002-e2", "F53A-2: 召喚時ライフ支払い確認に sourceCardId / effectDefId が載る")
    act(s8294, "p2", { type: "resolveChoice", option: "トラッシュに置く" })
    // ライフ減少でアレックス発動確認が出る（発動宣言自体は可能）
    assert(s8294.pendingChoice?.kind === "option" && (s8294.pendingChoice.options ?? []).includes("発動する"), "Q8294: セット中無敵バーストの発動確認自体は出る")
    act(s8294, "p2", { type: "resolveChoice", option: "発動する" })
    // アレックスは発動されたが効果を発揮せずトラッシュへ（ドローもコアブも起きない）
    assert(s8294.players.p2.burst === null, "Q8294: バーストエリアから消えている")
    assert(s8294.players.p2.trashCards.includes(ALEX_BURST), "Q8294: アレックスが効果を発揮せずトラッシュに置かれる")
    assert(s8294.players.p2.hand.length === p2HandBefore - 1, "Q8294: アレックスの1ドロー効果が発揮されていない")
    assert(s8294.players.p2.field.ultimates.length === 1, "Q8294: アルティメット召喚自体は完了している")

    // Q8292：2体同時召喚のときは1体につき1個ではなく合計1個だけトラッシュへ置く
    const s8292 = makeState(false)
    s8292.turnPlayer = "p2"
    s8292.priorityPlayer = "p2"
    putOnField(s8292, "p1", "BS53-002", 3)
    putOnField(s8292, "p2", VANILLA, 1)
    s8292.players.p2.hand = [DUMMY_SIMULTANEOUS_ULT, ULT_RED, ULT_RED]
    act(s8292, "p2", { type: "castMagic", handIndex: 0 })
    assert(s8292.players.p2.field.ultimates.length === 2, "Q8292: アルティメット2体が同時召喚された")
    assert(s8292.players.p2.life === 4 && s8292.players.p2.trashCores === 1, "Q8292: 同時召喚でトラッシュに置いたライフは合計1個のみ")

    // Q8291 & Q8293：バースト効果によるアルティメット召喚でもライフ1個要求／召喚だけ断って前半のバースト効果のみ発揮しカードはトラッシュへ
    const s8291 = makeState(true)
    s8291.turnPlayer = "p2"
    s8291.priorityPlayer = "p2"
    putOnField(s8291, "p1", "BS53-002", 3)
    putOnField(s8291, "p2", "BS53-011", 1) // 紫スピリット（BS28-056 召喚条件用）
    const p2Victim = putOnField(s8291, "p2", VANILLA, 1)
    s8291.players.p2.trashCards = [MAEI_SPIRIT]
    placeBurst(s8291, "p2", ULT_BURST)
    // p1 の効果で p2 のスピリットを破壊 → BS28-056 バースト発動
    const p1Src1 = putOnField(s8291, "p1", VANILLA, 1)
    resolveAction(s8291, "p1", p1Src1, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, p2Victim.instanceId)
    assert(s8291.pendingChoice?.kind === "option" && (s8291.pendingChoice.options ?? []).includes("発動する"), "Q8291/Q8293: BS28-056 バースト発動確認")
    act(s8291, "p2", { type: "resolveChoice", option: "発動する" })
    // 前半「トラッシュの魔影スピリット1体を召喚できる」を承諾
    for (let i = 0; i < 6 && s8291.pendingChoice; i++) {
        if (s8291.pendingChoice.kind === "option" && s8291.pendingChoice.options?.includes("置かない")) break
        pickFirstChoice(s8291, "p2")
    }
    // 後半「このアルティメットカードを召喚する」で lifeToll の確認（sourceCardId / effectDefId 付き）が立つ
    assert(s8291.pendingChoice?.kind === "option", "Q8293: バースト召喚時のライフ支払い確認が出る")
    assert(s8291.pendingChoice?.sourceCardId === "BS53-002" && s8291.pendingChoice?.effectDefId === "BS53-002-e2", "F53A-2: 選択待ちに sourceCardId と effectDefId が載っている")
    // 召喚を断る（Q8293）
    act(s8291, "p2", { type: "resolveChoice", option: "置かない" })
    assert(s8291.players.p2.life === 5, "Q8293: 召喚を断ればライフは減らない")
    assert(s8291.players.p2.field.ultimates.length === 0, "Q8293: アルティメットは召喚されない")
    assert(s8291.players.p2.trashCards.includes(ULT_BURST), "Q8293: 召喚しなかったバーストカードはトラッシュへ")
    assert(s8291.players.p2.field.spirits.some((x) => x.cardId === MAEI_SPIRIT), "Q8293: 召喚以外のバースト効果（魔影召喚）は発揮されている")

    // Q8291：承諾すればライフ1個をトラッシュへ置いてバースト召喚成功
    const s8291b = makeState(true)
    s8291b.turnPlayer = "p2"
    s8291b.priorityPlayer = "p2"
    putOnField(s8291b, "p1", "BS53-002", 3)
    putOnField(s8291b, "p2", "BS53-011", 1)
    const p2Victim2 = putOnField(s8291b, "p2", VANILLA, 1)
    placeBurst(s8291b, "p2", ULT_BURST)
    const p1Src2 = putOnField(s8291b, "p1", VANILLA, 1)
    resolveAction(s8291b, "p1", p1Src2, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, p2Victim2.instanceId)
    act(s8291b, "p2", { type: "resolveChoice", option: "発動する" })
    assert(s8291b.pendingChoice?.kind === "option", "Q8291: バースト召喚時のライフ支払い確認")
    act(s8291b, "p2", { type: "resolveChoice", option: "トラッシュに置く" })
    for (let i = 0; i < 4 && s8291b.pendingChoice; i++) {
        pickFirstChoice(s8291b, "p2")
    }
    assert(s8291b.players.p2.life === 4 && s8291b.players.p2.trashCores === 1, "Q8291: バースト召喚でライフ1個がトラッシュへ")
    assert(s8291b.players.p2.field.ultimates.some((x) => x.cardId === ULT_BURST), "Q8291: バーストのアルティメットが召喚された")
}

// ============================================================
console.log("=== 2. BS53-004(A/B) 火山恐竜ヴルガノン / 火山蒼竜ヴルガノン（Q8295〜Q8298） ===")
// ============================================================
{
    // 2-1. 召喚時：赤・醒皇スピリット1枚回収＋同名ターン1回（Q8298）
    const s = makeState(false)
    s.players.p1.trashCards = [DUMMY_RED_SEIO, DUMMY_RED_SEIO, VANILLA, RED_NEXUS]
    s.players.p1.hand = ["BS53-004", "BS53-004"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(DUMMY_RED_SEIO), "BS53-004-1: 召喚時にトラッシュの赤・醒皇スピリット1枚回収")
    const handAfter1 = s.players.p1.hand.length
    // 2体目召喚（同ターン）：同名ターン1回なので回収不可（Q8298）
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === handAfter1 - 1, "Q8298: 同ターン2体目の召喚では同名ターン1回のため発揮しない")

    // 2-2. 表アタック時：カウント3以下で1ドロー、カウント4以上で2ドロー（カウント4では転醒も不可）
    const sAtk = makeState(false)
    sAtk.phase = "attack"
    addCount(sAtk, "p1", 3)
    const v1 = putOnField(sAtk, "p1", "BS53-004", 1)
    const hBefore = sAtk.players.p1.hand.length
    act(sAtk, "p1", { type: "attack", instanceId: v1.instanceId })
    assert(sAtk.players.p1.hand.length === hBefore + 1, "BS53-004-3: カウント3以下でアタック時1ドロー")
    assert(v1.cardId === "BS53-004", "BS53-004-2: 自身コスト4のアタックでは転醒しない")
    passBattleToEnd(sAtk)

    const sAtk4 = makeState(false)
    sAtk4.phase = "attack"
    addCount(sAtk4, "p1", 4)
    const v4 = putOnField(sAtk4, "p1", "BS53-004", 1)
    const h4Before = sAtk4.players.p1.hand.length
    act(sAtk4, "p1", { type: "attack", instanceId: v4.instanceId })
    assert(sAtk4.players.p1.hand.length === h4Before + 2, "BS53-004-3: カウント4以上でアタック時2ドロー")
    passBattleToEnd(sAtk4)

    // 2-3. 転醒（動く：カウント3以下・赤コスト5以上アタック時）＋赤限定ブレイヴ分離（Q8297）＋裏面効果
    const sFlip = makeState(true)
    sFlip.phase = "attack"
    addCount(sFlip, "p1", 2)
    const vulg = putOnField(sFlip, "p1", "BS53-004", 2)
    const brave = putOnField(sFlip, "p1", DUMMY_RED_BRAVE, 1)
    attachBrave(sFlip, "p1", vulg, brave)
    const red5 = putOnField(sFlip, "p1", RED_C5, 1)
    const ownNex = putOnField(sFlip, "p1", RED_NEXUS, 0)
    const oppCost6 = putOnField(sFlip, "p2", "BS53-021", 1) // コスト6
    const oppCost7 = putOnField(sFlip, "p2", "BS53-033", 1) // コスト7
    act(sFlip, "p1", { type: "attack", instanceId: red5.instanceId })
    // 転醒確認（BS53-004）
    assert(sFlip.pendingChoice?.kind === "option" && (sFlip.pendingChoice.options ?? []).some((o) => o.includes("火山恐竜ヴルガノン")), "BS53-004-2: コスト5以上赤スピリットのアタック時に転醒確認が出る")
    act(sFlip, "p1", { type: "resolveChoice", option: sFlip.pendingChoice!.options!.find((o) => o.includes("火山恐竜ヴルガノン"))! })
    // 合体条件（赤）を外れたブレイヴの分離・転醒時対象選択を処理
    for (let i = 0; i < 8 && sFlip.pendingChoice; i++) {
        pickFirstChoice(sFlip, "p1")
    }
    assert(vulg.cardId === "BS53-004_B", "Q8295/Q8296: BS53-004 が裏返り BS53-004_B になった")
    assert(getCard(vulg.cardId).colors.length === 1 && getCard(vulg.cardId).colors[0] === "blue", "Q8297: 裏面は青1色")
    assert(countOf(sFlip, "p1") === 3, "BS53-004_B-0: 転醒してカウント+1（2→3）")
    assert(!sFlip.players.p1.field.combinedBraves.some((b) => b.instanceId === brave.instanceId), "Q8297/汎用Q1291: 赤限定ブレイヴは青になって分離した")
    // 転醒時効果（コスト6以下破壊＋自身＆自ネクサスにボイドから1個ずつ）
    assert(!sFlip.players.p2.field.spirits.some((x) => x.instanceId === oppCost6.instanceId), "BS53-004_B-1: 転醒時にコスト6以下を破壊")
    assert(sFlip.players.p2.field.spirits.some((x) => x.instanceId === oppCost7.instanceId), "BS53-004_B-1: コスト7以上は破壊されない")
    assert(vulg.cores === 4 && ownNex.cores === 1, `BS53-004_B-1: 自身と自ネクサスにボイドから1個ずつ配置 (vulg=${vulg.cores}, nex=${ownNex.cores})`)
    passBattleToEnd(sFlip)

    // 同ターンに裏面のヴルガノンがアタックしても、e1（転醒/アタック時ターン1回）は2回目発揮しない／Lv2 e2（赤1色/青1色ネクサス回収）は発揮する
    sFlip.players.p1.trashCards = [BLUE_NEXUS, RED_BLUE_NEXUS]
    const oppCost1 = putOnField(sFlip, "p2", VANILLA, 1)
    const coresBefore = vulg.cores
    act(sFlip, "p1", { type: "attack", instanceId: vulg.instanceId })
    // e2（任意）のみ確認が出る
    for (let i = 0; i < 4 && sFlip.pendingChoice; i++) {
        pickFirstChoice(sFlip, "p1")
    }
    assert(sFlip.players.p2.field.spirits.some((x) => x.instanceId === oppCost1.instanceId), "BS53-004_B-1: 同ターンに転醒時使用済みならアタック時は発揮しない")
    assert(vulg.cores === coresBefore, "BS53-004_B-1: 2回目のコア増加は起きない")
    assert(sFlip.players.p1.hand.includes(BLUE_NEXUS) && !sFlip.players.p1.hand.includes(RED_BLUE_NEXUS), "BS53-004_B-2: Lv2アタック時に青1色ネクサス回収・赤青2色は対象外")
    passBattleToEnd(sFlip)

    // 場外に出たら表面に戻る検査
    resolveAction(sFlip, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, vulg.instanceId)
    assertNoBackOffField(sFlip, "BS53-004_B バウンス後")
}

// 裏のまま迎えた別のターンのアタックでは、アタック時に1回発揮する
{
    const s = makeState(false)
    s.phase = "attack"
    const vulg = putOnField(s, "p1", "BS53-004_B", 1)
    const nex = putOnField(s, "p1", BLUE_NEXUS, 0)
    const target = putOnField(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: vulg.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "BS53-004_B-1: アタック時にコスト6以下を破壊")
    assert(vulg.cores === 2 && nex.cores === 1, `BS53-004_B-1: アタック時も自身と自ネクサスに1個ずつ（${vulg.cores}・${nex.cores}）`)
}

// ============================================================
console.log("=== 3. BS53-011 ナイト・ブレイドラ ===")
// ============================================================
{
    // 動く：カウント3以上で相手効果破壊時に2ドロー
    const s = makeState(false)
    addCount(s, "p1", 3)
    const bd = putOnField(s, "p1", "BS53-011", 1)
    const h = s.players.p1.hand.length
    const src11 = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src11, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, bd.instanceId)
    assert(s.players.p1.hand.length === h + 2, "BS53-011-1: カウント3以上で相手破壊時に2枚ドロー")

    // 動かない：カウント2以下／自分の効果による破壊／消滅
    const s2 = makeState(false)
    addCount(s2, "p1", 2)
    const bd2 = putOnField(s2, "p1", "BS53-011", 1)
    const h2 = s2.players.p1.hand.length
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, bd2.instanceId)
    assert(s2.players.p1.hand.length === h2, "BS53-011-1: カウント2以下ではドローしない")

    const s3 = makeState(false)
    addCount(s3, "p1", 3)
    const bd3 = putOnField(s3, "p1", "BS53-011", 1)
    const h3 = s3.players.p1.hand.length
    resolveAction(s3, "p1", null, { type: "destroy", side: "own", count: 1, filter: { kinds: ["spirit"] } }, bd3.instanceId)
    assert(s3.players.p1.hand.length === h3, "BS53-011-1: 自分の効果による破壊ではドローしない")

    const s4 = makeState(false)
    addCount(s4, "p1", 3)
    const bd4 = putOnField(s4, "p1", "BS53-011", 1)
    const h4 = s4.players.p1.hand.length
    resolveAction(s4, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, bd4.instanceId)
    assert(s4.players.p1.hand.length === h4, "BS53-011-1: 消滅ではドローしない")
}

// ============================================================
console.log("=== 4. BS53-017(A/B) 魔竜シュバルツィオーネ / 蒸気魔竜シュバルツィオーネ（Q8314〜Q8320） ===")
// ============================================================
{
    // Q8320：召喚時2枚破棄は強制、1ドローのみ任意（断れば破棄のみ）
    const s = makeState(true)
    s.players.p1.hand = ["BS53-017"]
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.deck.length === deckBefore - 2, "Q8320: 2枚破棄は確認なしで強制実行")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true, "Q8320: 1ドローのみ任意確認が出る")
    act(s, "p1", { type: "resolveChoice" })
    assert(s.players.p1.hand.length === 0, "Q8320: ドローを断れば破棄のみで終了")

    // 表 Lv2 アタック時：カウント2以下で相手1体から2個リザーブ／カウント3以上で相手スピリットから2個トラッシュ
    const sA2 = makeState(false)
    sA2.phase = "attack"
    addCount(sA2, "p1", 2)
    const sch = putOnField(sA2, "p1", "BS53-017", 2) // Lv2
    const opp1 = putOnField(sA2, "p2", VANILLA, 3)
    const rBefore = sA2.players.p2.reserve
    act(sA2, "p1", { type: "attack", instanceId: sch.instanceId })
    assert(opp1.cores === 1 && sA2.players.p2.reserve === rBefore + 2, "BS53-017-3: カウント2以下で相手1体から2個リザーブへ")
    passBattleToEnd(sA2)

    const sA3 = makeState(false)
    sA3.phase = "attack"
    addCount(sA3, "p1", 3)
    const sch3 = putOnField(sA3, "p1", "BS53-017", 2)
    const oppA = putOnField(sA3, "p2", VANILLA, 2)
    const tBefore = sA3.players.p2.trashCores
    act(sA3, "p1", { type: "attack", instanceId: sch3.instanceId })
    assert(sA3.players.p2.trashCores === tBefore + 2 && oppA.cores === 0, "BS53-017-3: カウント3以上で相手スピリットから2個トラッシュへ")
    passBattleToEnd(sA3)

    // Q8318：デッドリィバランス同時破壊でも破壊待機から転醒してフィールドに残る＋転醒時コア+1＆相手バースト破棄
    const sDeadly = makeState(false)
    sDeadly.turnPlayer = "p2"
    sDeadly.priorityPlayer = "p2"
    sDeadly.phase = "main"
    const schD = putOnField(sDeadly, "p1", "BS53-017", 1)
    putOnField(sDeadly, "p2", VANILLA, 1)
    placeBurst(sDeadly, "p2", VANILLA)
    sDeadly.players.p2.hand = [DEADLY_BALANCE]
    act(sDeadly, "p2", { type: "castMagic", handIndex: 0 })
    assert(sDeadly.players.p1.field.spirits.some((x) => x.instanceId === schD.instanceId && x.cardId === "BS53-017_B"), "Q8318: デッドリィバランス同時破壊でも転醒して場に残る")
    assert(countOf(sDeadly, "p1") === 1, "BS53-017_B-0: 転醒してカウント+1")
    assert(schD.cores === 2, "BS53-017_B-1: 転醒時にボイドから自身へコア+1")
    assert(sDeadly.players.p2.burst === null, "BS53-017_B-1: 転醒時に相手バースト1つを破棄")

    // Q8317：相手が自分のスピリットをコスト支払いで消滅させた場合でも転醒できる
    const s8317 = makeState(false)
    s8317.turnPlayer = "p2"
    s8317.priorityPlayer = "p2"
    const sch8317 = putOnField(s8317, "p1", "BS53-017", 1)
    const p2Van = putOnField(s8317, "p2", VANILLA, 1)
    s8317.players.p2.reserve = 1
    s8317.players.p2.hand = [VANILLA]
    // p2が場のVANILLAのコアを使って召喚し自スピリットを消滅させる
    act(s8317, "p2", { type: "summon", handIndex: 0, paySources: [{ instanceId: p2Van.instanceId, count: 1 }] })
    assert(sch8317.cardId === "BS53-017_B", "Q8317: 相手が自スピリットを消滅させたときも転醒できる")

    // BS53-017_B ブロック時（e1b）＋ Lv2【重装甲：緑/青】付与（Q8319：転醒後＆紫1色起幻には付与、紫多色には付与しない）
    const sBlk = makeState(false)
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    sBlk.phase = "attack"
    const schB = putOnField(sBlk, "p1", "BS53-017_B", 2) // Lv2
    const purKigen = putOnField(sBlk, "p1", PURPLE_KIGEN, 1)
    const purMulti = putOnField(sBlk, "p1", PURPLE_MULTI, 1)
    placeBurst(sBlk, "p2", VANILLA)
    const p2Atk = putOnField(sBlk, "p2", VANILLA, 1)
    act(sBlk, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    // 緑マジック（ソーンプリズン）で重装甲：緑の保護確認
    act(sBlk, "p1", { type: "pass" })
    sBlk.players.p2.hand = [MAGIC_GREEN_EXHAUST]
    act(sBlk, "p2", { type: "castMagic", handIndex: 0 })
    assert(!schB.isRested && !purKigen.isRested, "Q8319: 転醒後スピリットと紫1色起幻は【重装甲：緑/青】で緑マジックを受けない")
    assert(purMulti.isRested, "Q8319: 紫含む多色スピリットには【重装甲：緑/青】が付与されない")
    act(sBlk, "p1", { type: "pass" })
    act(sBlk, "p2", { type: "pass" })
    // ブロック時効果（自身コア+1＆相手バースト破棄）
    act(sBlk, "p1", { type: "block", instanceId: schB.instanceId })
    assert(schB.cores === 3 && sBlk.players.p2.burst === null, "BS53-017_B-1b: ブロック時にボイドからコア+1＆相手バースト破棄")
    passBattleToEnd(sBlk)
}

// ============================================================
console.log("=== 5. BS53-018 蒼の公爵ヴルンハルト（Q8321） ===")
// ============================================================
{
    // 召喚時2ドロー
    const s = makeState(false)
    s.players.p1.hand = ["BS53-018"]
    act(s, "p1", { type: "summon", handIndex: 0, level: 2 }) // Lv2
    assert(s.players.p1.hand.length === 2, "BS53-018-1: 召喚時に2枚ドロー")

    // 相手ネクサス耐性（相手スピリット/マジック効果は受ける）
    const vrun = s.players.p1.field.spirits[0]!
    const oppNex = putOnField(s, "p2", RED_NEXUS, 1)
    resolveAction(s, "p2", oppNex, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, vrun.instanceId)
    assert(s.players.p1.field.spirits.includes(vrun), "BS53-018-2: 相手ネクサスの効果を受けない")

    // Q8321：相手効果の破壊・バウンスで相手リザーブ/ネクサスのコア1個をトラッシュへ置いて同じ状態で残る
    const oppResBefore = s.players.p2.reserve
    const oppTrashBefore = s.players.p2.trashCores
    const p2Sp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", p2Sp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, vrun.instanceId)
    assert(s.players.p1.field.spirits.includes(vrun) && !vrun.isRested, "Q8321: 相手効果破壊時に相手コア1個トラッシュで同じ状態のまま残る")
    assert(s.players.p2.reserve === oppResBefore - 1 || oppNex.cores === 0, "Q8321: 相手リザーブまたはネクサスからコア1個消費")
    assert(s.players.p2.trashCores === oppTrashBefore + 1, "Q8321: 相手トラッシュにコア+1")

    // バウンスでも残る（疲労状態のまま残る）
    vrun.isRested = true
    const oppTrash2 = s.players.p2.trashCores
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [MAGIC_BOUNCE]
    act(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(s.players.p1.field.spirits.includes(vrun) && vrun.isRested, "Q8321: 相手効果バウンス時に同じ状態（疲労）で残る")
    assert(s.players.p2.trashCores === oppTrash2 + 5, "Q8321: バウンス耐えでも相手トラッシュにコア+1（マジックコスト4+残存コスト1）")

    // Q8321：消滅時はLv1維持コアがなく同じ状態で残れないため、コスト支払いもできず消滅する
    const sVan = makeState(false)
    const vrun2 = putOnField(sVan, "p1", "BS53-018", 2)
    const tVan = sVan.players.p2.trashCores
    resolveAction(sVan, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 2 }, vrun2.instanceId)
    assert(!sVan.players.p1.field.spirits.includes(vrun2), "Q8321: 消滅時はフィールドに残れない")
    assert(sVan.players.p2.trashCores === tVan, "Q8321: 消滅時は相手コアをトラッシュに置くこともできない")
}

// ============================================================
console.log("=== 6. BS53-021(A/B) ケルベロスモッグ / ケルベロッサ ＋ F53A-5（Q8325〜Q8328） ===")
// ============================================================
{
    // Q8328：召喚時に相手ソウルコアが【重装甲：紫】スピリット上で動かせなくても、カウント3以上ならその後コスト支払いでトラッシュへ行ったソウルコアをリフレッシュステップ・効果ともに場/リザーブへ置けない
    const s = makeState(false)
    addCount(s, "p1", 3)
    const heavy = putOnField(s, "p2", HEAVY_PURPLE, 1)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: heavy.instanceId })
    const oppSp = putOnField(s, "p2", VANILLA, 2)
    s.players.p1.hand = ["BS53-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(oppSp.cores === 0, "BS53-021-1: 相手スピリット1体のコア2個をリザーブへ")
    assert(s.players.p2.soulCore?.zone === "instance", "Q8328: 【重装甲：紫】上のソウルコアは召喚時効果では動かない")
    assert(soulCoreFromTrashBlocked(s, "p2", "reserve") && soulCoreFromTrashBlocked(s, "p2", "field"), "Q8328/F53A-5: カウント3以上でトラッシュのソウルコア移動封じが付与されている")

    // p2のターンへ移り、コスト支払いでソウルコアをトラッシュへ置いた後、効果でもリフレッシュステップでも戻せない
    moveSoulCore(s.players.p2, { zone: "trash" })
    s.players.p2.trashCores = 3 // 通常コア2個＋ソウルコア1個
    // 効果による回収（moveSoulCore）も止まる
    resolveAction(s, "p2", null, { type: "moveSoulCore", from: "trash", to: "reserve" })
    assert(s.players.p2.soulCore?.zone === "trash", "F53A-5: 効果でもトラッシュのソウルコアをリザーブへ置けない")
    resolveAction(s, "p2", null, { type: "moveSoulCore", from: "trash", to: "instance", target: "one", destKind: "spirit" })
    assert(s.players.p2.soulCore?.zone === "trash", "F53A-5: 効果でもトラッシュのソウルコアをフィールドへ置けない")
    // リフレッシュステップでも通常コアだけ戻り、ソウルコアはトラッシュに残る
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    runTurnStart(s)
    assert(s.players.p2.trashCores === 1, "F53A-5: リフレッシュステップで通常コア2個はリザーブへ戻り、ソウルコア1個のみトラッシュに残る")
    assert(s.players.p2.soulCore?.zone === "trash", "Q8328/F53A-5: リフレッシュステップでもソウルコアはトラッシュから動かない")

    // 次の相手エンドステップを越えると封じが切れる
    act(s, "p2", { type: "endTurn" })
    assert(!soulCoreFromTrashBlocked(s, "p2", "reserve"), "BS53-021-1: 次の相手エンドステップ後はソウルコア封じが切れる")

    // カウント2以下ではトラッシュ封じが付かない
    const sLow = makeState(false)
    addCount(sLow, "p1", 2)
    sLow.players.p1.hand = ["BS53-021"]
    act(sLow, "p1", { type: "summon", handIndex: 0 })
    assert(sLow.players.p2.soulCore?.zone === "trash", "BS53-021-1: リザーブの相手ソウルコアはトラッシュへ置かれる")
    assert(!soulCoreFromTrashBlocked(sLow, "p2", "reserve"), "BS53-021-1: カウント2以下ではトラッシュ封じは付かない")

    // 表 Lv2 アタック時（コア2個以下破壊）＋ 転醒 → 裏面転醒時ライフ+1（5以下）＋ アタック中フラッシュBP-10000/20000→新しくBP0でデッキ下
    const s21 = makeState(false)
    s21.phase = "attack"
    s21.players.p1.life = 4
    const cerb = putOnField(s21, "p1", "BS53-021", 2) // Lv2
    const oppC2 = putOnField(s21, "p2", VANILLA, 2)
    const oppBig = putOnField(s21, "p2", "BS53-033", 2) // BP8000
    act(s21, "p1", { type: "attack", instanceId: cerb.instanceId })
    assert(cerb.cardId === "BS53-021_B", "Q8325/Q8326: アタック時に転醒して BS53-021_B に")
    assert(getCard(cerb.cardId).colors[0] === "yellow", "Q8327: 裏面は黄1色")
    assert(countOf(s21, "p1") === 1 && s21.players.p1.life === 5, "BS53-021_B-1: ライフ5以下で転醒時にライフ+1")
    // フラッシュでBP-10000 → BP8000 が新しくBP0になりデッキ下へ
    if (s21.priorityPlayer === "p2") act(s21, "p2", { type: "pass" })
    const deckB = s21.players.p2.deck.length
    act(s21, "p1", { type: "activateAbility", instanceId: cerb.instanceId, effectId: "BS53-021_B-e2" })
    assert(!s21.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId) && s21.players.p2.deck.length === deckB + 1, "BS53-021_B-2: BP-10000で新しくBP0になった相手スピリットをデッキ下へ")
    passBattleToEnd(s21)

    // 動かない：ライフ6以上では転醒時ライフ+1しない／表アタック時コア2個以下破壊（転醒しないカウント4で検証）
    const s21a = makeState(false)
    s21a.phase = "attack"
    addCount(s21a, "p1", 4)
    const cerb4 = putOnField(s21a, "p1", "BS53-021", 2)
    const opp2c = putOnField(s21a, "p2", VANILLA, 2)
    const opp3c = putOnField(s21a, "p2", VANILLA, 3)
    act(s21a, "p1", { type: "attack", instanceId: cerb4.instanceId })
    assert(cerb4.cardId === "BS53-021", "BS53-021-2: カウント4では転醒しない")
    assert(!s21a.players.p2.field.spirits.some((x) => x.instanceId === opp2c.instanceId), "BS53-021-3: Lv2アタック時にコア2個以下を破壊")
    assert(s21a.players.p2.field.spirits.some((x) => x.instanceId === opp3c.instanceId), "BS53-021-3: コア3個以上は破壊しない")
    passBattleToEnd(s21a)
    assert(oppC2 !== undefined, "BS53-021 sanity")
}

// ============================================================
console.log("=== 7. BS53-027 オオミミフォックス（Q8338・Q8339） ===")
// ============================================================
{
    // 召喚/アタック時：相手トラッシュ1枚除外でコア+1、カウント2/3なら重疲労（除外できなくても重疲労する）
    const s = makeState(false)
    addCount(s, "p1", 2)
    s.players.p2.trashCards = [VANILLA]
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS53-027"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    const fox = s.players.p1.field.spirits[0]!
    assert(s.players.p2.trashCards.length === 0 && s.players.p2.excludedCards.includes(VANILLA), "BS53-027-1a: 相手トラッシュ1枚を除外")
    assert(fox.cores === 2, "BS53-027-1a: 除外によりボイドから自身へコア+1")
    assert(oppSp.isRested && oppSp.heavyRested === true, "Q8338: カウント2で相手スピリットを重疲労")

    // Q8338：1回の回復で疲労状態になり、もう1回の回復で回復状態になる
    refreshSpirit(s, "p2", oppSp)
    assert(oppSp.isRested && !oppSp.heavyRested, "Q8338: 1回目の回復で疲労状態へ")
    refreshSpirit(s, "p2", oppSp)
    assert(!oppSp.isRested, "Q8338: 2回目の回復で回復状態へ")

    // Q8339：Lv2アタック中、セット中無敵アレックスも発動しても効果を発揮せずトラッシュへ（＆アタック時 e1b 発火）
    s.phase = "attack"
    placeBurst(s, "p2", ALEX_BURST)
    const p2Hand = s.players.p2.hand.length
    act(s, "p1", { type: "attack", instanceId: fox.instanceId })
    assert(oppSp.heavyRested === true, "BS53-027-1b: 相手トラッシュ0枚でもアタック時重疲労は解決")
    // ライフ受けでアレックス発動→効果発揮せずトラッシュ
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(ALEX_BURST), "Q8339: アタック中のバースト効果封じでアレックスが効果不発でトラッシュへ")
    assert(s.players.p2.hand.length === p2Hand, "Q8339: アレックスのドロー効果が発揮されていない")
    passBattleToEnd(s)
}

// ============================================================
console.log("=== 8. BS53-028(A/B) 醒獣皇子レオーネエッジ / 炎獣皇子レオーネエッジ（Q8340〜Q8345） ===")
// ============================================================
{
    // 召喚/アタック時ターン1回（任意を断れば同ターンアタック時に使える）
    const s = makeState(true)
    s.players.p1.hand = ["BS53-028"]
    act(s, "p1", { type: "summon", handIndex: 0, level: 2 }) // Lv2
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.optional === true, "BS53-028-1a: 召喚時コア+1の任意確認")
    act(s, "p1", { type: "resolveChoice" })
    const leo = s.players.p1.field.spirits[0]!
    assert(leo.cores === 3, "BS53-028-1a: 断ればコアは増えない")

    // 表アタック時：e1b（コア+1）＋ e2（相手疲労＋カウント2/3ならターン1回回復）
    s.phase = "attack"
    addCount(s, "p1", 4) // 転醒させずに表のアタック時だけ見る
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: leo.instanceId })
    // 同時誘発選択 or e1b確認
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        if (s.pendingChoice.kind === "option" || s.pendingChoice.candidates.length > 0) pickFirstChoice(s, "p1")
        else break
    }
    assert(leo.cores === 4, "BS53-028-1b: 召喚時に断った分を同ターンアタック時に発揮してコア+1")
    assert(oppSp.isRested, "BS53-028-3: アタック時に相手1体を疲労")
    assert(leo.isRested, "BS53-028-3: カウント4では回復しない")
    passBattleToEnd(s)

    // カウント2でLv2アタック時回復
    const sRec = makeState(false)
    sRec.phase = "attack"
    addCount(sRec, "p1", 2)
    const leo2 = putOnField(sRec, "p1", "BS53-028", 3)
    act(sRec, "p1", { type: "attack", instanceId: leo2.instanceId })
    assert(!leo2.isRested, "BS53-028-3: カウント2でアタック時に回復する")
    passBattleToEnd(sRec)

    // Q8345：コスト6以上の自分の緑スピリットが疲労したとき転醒 → 裏面転醒時ネクサス2つまで破壊（創界神対象外）
    const s8345 = makeState(false)
    s8345.phase = "attack"
    const leoF = putOnField(s8345, "p1", "BS53-028", 3)
    const g6 = putOnField(s8345, "p1", GREEN_C6, 1)
    putOnField(s8345, "p2", RED_NEXUS, 0)
    putOnField(s8345, "p2", BLUE_NEXUS, 0)
    putOnField(s8345, "p2", GW_APOLLO, 0)
    act(s8345, "p1", { type: "attack", instanceId: g6.instanceId })
    assert(leoF.cardId === "BS53-028_B", "Q8345: コスト6以上の自分の緑スピリット疲労で転醒")
    assert(getCard(leoF.cardId).colors[0] === "red", "Q8342: 裏面は赤1色")
    assert(s8345.players.p2.field.nexuses.length === 0, "BS53-028_B-1: 転醒時に相手の通常ネクサス2つを破壊")
    assert(s8345.players.p2.field.grandwalkers.length === 1, "BS53-028_B-1: 創界神ネクサスは対象外")
    passBattleToEnd(s8345)

    // Q8343：相手スピリットのアタック疲労でも転醒できる
    const s8343 = makeState(false)
    s8343.turnPlayer = "p2"
    s8343.priorityPlayer = "p2"
    s8343.phase = "attack"
    const leoDef = putOnField(s8343, "p1", "BS53-028", 1)
    const p2Atk = putOnField(s8343, "p2", VANILLA, 1)
    act(s8343, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    assert(leoDef.cardId === "BS53-028_B", "Q8343: 相手スピリットのアタック疲労で転醒できる")
    passBattleToEnd(s8343)

    // Q8344：裏面フラッシュでBP7000以下破壊→相手が先に白晶防壁を撃っていてもアタックステップを終了させない
    const s8344 = makeState(false)
    s8344.phase = "attack"
    const leoB = putOnField(s8344, "p1", "BS53-028_B", 3) // Lv2
    putOnField(s8344, "p2", VANILLA, 1) // BP3000（破壊対象）
    s8344.players.p2.hand = [WHITE_WALL]
    act(s8344, "p1", { type: "attack", instanceId: leoB.instanceId })
    // 相手が先に白晶防壁を使用
    act(s8344, "p2", { type: "castMagic", handIndex: 0 })
    // その後から BS53-028_B のフラッシュで相手スピリット破壊 → 相手は効果でアタックステップを終了できない
    act(s8344, "p1", { type: "activateAbility", instanceId: leoB.instanceId, effectId: "BS53-028_B-e2" })
    assert(s8344.players.p2.field.spirits.length === 0, "BS53-028_B-2: BP7000以下を破壊")
    passBattleToEnd(s8344)
    assert(s8344.phase === "attack", "Q8344: 先に白晶防壁が発揮していても、後からアタックステップ終了不可を適用してアタックステップが終了しない")
}

// ============================================================
console.log("=== 9. BS53-030 ジサイドリ（Q8350） ===")
// ============================================================
{
    // 召喚時：疲労状態の相手スピリット1体をデッキ下に戻し自身コア+1（回復状態は戻さない）
    const s = makeState(false)
    const oppRested = putOnField(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    const oppRefreshed = putOnField(s, "p2", VANILLA, 1)
    const dBefore = s.players.p2.deck.length
    s.players.p1.hand = ["BS53-030"]
    act(s, "p1", { type: "summon", handIndex: 0, level: 2 }) // Lv2
    const jisa = s.players.p1.field.spirits[0]!
    assert(jisa.cores === 4, "BS53-030-1: 召喚時に自身コア+1")
    assert(!s.players.p2.field.spirits.includes(oppRested) && s.players.p2.field.spirits.includes(oppRefreshed) && s.players.p2.deck.length === dBefore + 1, "BS53-030-1: 疲労状態の相手のみデッキ下へ")

    // Q8350 & バトル終了時回復（カウント2/3のみターン1回）
    s.phase = "attack"
    addCount(s, "p1", 2)
    placeBurst(s, "p2", ALEX_BURST)
    const p2Hand = s.players.p2.hand.length
    act(s, "p1", { type: "attack", instanceId: jisa.instanceId })
    passBattleToEnd(s)
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(ALEX_BURST) && s.players.p2.hand.length === p2Hand, "Q8350: Lv2アタック中はアレックスの効果を封じる")
    assert(!jisa.isRested, "BS53-030-2: カウント2でバトル終了時に1回回復")
    // 同ターン2回目アタック後は回復しない
    act(s, "p1", { type: "attack", instanceId: jisa.instanceId })
    passBattleToEnd(s)
    assert(jisa.isRested, "BS53-030-2: 同ターン2回目バトル終了時は回復しない")
}

// ============================================================
console.log("=== 10. BS53-031(A/B) 殻醒剣士リノケロス / 闇ニ墜チシ者リノケロス（Q8351〜Q8353） ===")
// ============================================================
{
    // 召喚時：ボイドからコア2個
    const s = makeState(false)
    s.players.p1.hand = ["BS53-031"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    const rino = s.players.p1.field.spirits[0]!
    assert(rino.cores === 3 && currentLevel(rino).level === 2, "BS53-031-1: 召喚時にボイドからコア2個（1→3・Lv2）")

    // 表 Lv2 アタック時（2体疲労→疲労アルティメット1体デッキ下）：カウント4で転醒させず検証
    s.phase = "attack"
    addCount(s, "p1", 4)
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    const oppUlt = putOnField(s, "p2", ULT_RED, 3)
    const dBefore = s.players.p2.deck.length
    act(s, "p1", { type: "attack", instanceId: rino.instanceId })
    assert(oppSp.isRested, "BS53-031-3: 相手スピリットを疲労")
    assert(!s.players.p2.field.ultimates.includes(oppUlt) && s.players.p2.deck.length === dBefore + 1, "BS53-031-3: 疲労させた相手アルティメットをデッキ下へ")
    passBattleToEnd(s)

    // 転醒 → 裏面転醒時（同名以外の緑・起幻+殻人/醒皇を1コスト支払って召喚）＋ アタック中フラッシュ（疲労1体破壊）
    const sFlip = makeState(false)
    sFlip.phase = "attack"
    const rinoF = putOnField(sFlip, "p1", "BS53-031", 3) // Lv2
    sFlip.players.p1.trashCards = ["BS53-031", DUMMY_GREEN_KIGEN_KAKU] // 同名は不可、DUMMY_GREEN_KIGEN_KAKUは可
    const oppRested = putOnField(sFlip, "p2", VANILLA, 1)
    oppRested.isRested = true
    const resBefore = sFlip.players.p1.reserve
    act(sFlip, "p1", { type: "attack", instanceId: rinoF.instanceId })
    assert(rinoF.cardId === "BS53-031_B", "Q8351/Q8352: アタック時に転醒して BS53-031_B に")
    assert(getCard(rinoF.cardId).colors[0] === "purple", "Q8353: 裏面は紫1色")
    assert(sFlip.players.p1.field.spirits.some((x) => x.cardId === DUMMY_GREEN_KIGEN_KAKU), "BS53-031_B-1: トラッシュの緑・起幻+殻人スピリットを1コスト支払って召喚")
    assert(sFlip.players.p1.trashCards.includes("BS53-031"), "BS53-031_B-1: 同名「殻醒剣士リノケロス」は召喚されない")
    assert(sFlip.players.p1.reserve === resBefore - 2, "BS53-031_B-1: 1コスト支払い＋維持コア1個でリザーブ-2")
    // アタック中フラッシュで疲労スピリット破壊
    if (sFlip.priorityPlayer === "p2") act(sFlip, "p2", { type: "pass" })
    act(sFlip, "p1", { type: "activateAbility", instanceId: rinoF.instanceId, effectId: "BS53-031_B-e2" })
    assert(!sFlip.players.p2.field.spirits.includes(oppRested), "BS53-031_B-2: アタック中フラッシュで疲労状態の相手を破壊")
    passBattleToEnd(sFlip)
}

// ============================================================
console.log("=== 11. BS53-033 死翼の王デス・コンドル ＋ F53A-7（Q8356） ===")
// ============================================================
{
    // F53A-7：UI(activeFlashSummonFromHand) / サーバー(validateSummon) / CPU(enumerateLegalMoves) 一致確認
    const flashMode = { kind: "flashSummon" as const, effectId: "BS53-033-e1" }
    for (const cnt of [0, 1, 2, 3, 4]) {
        const s = makeState(false)
        s.phase = "attack"
        const atk = putOnField(s, "p1", VANILLA, 1)
        if (cnt > 0) addCount(s, "p1", cnt)
        s.players.p1.hand = ["BS53-033"]
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        act(s, "p2", { type: "pass" }) // p1 にフラッシュ優先権
        const expected = cnt === 2 || cnt === 3
        const uiOk = activeFlashSummonFromHand(s, "p1", "BS53-033", "hand") !== undefined
        const srvOk = validateSummon(s, "p1", 0, undefined, 1, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, flashMode) === null
        const cpuOk = enumerateLegalMoves(s, "p1").some((m) => m.action.type === "summon" && m.action.handIndex === 0)
        assert(uiOk === expected && srvOk === expected && cpuOk === expected, `F53A-7: カウント${cnt}で UI(${uiOk})/Server(${srvOk})/CPU(${cpuOk}) が ${expected} で一致`)
    }

    // 相手アタックステップのフラッシュでもカウント2で召喚可 → 召喚時（重疲労→疲労1体デッキ下）＋ バトル終了時（手札戻し→リザーブ+1）
    const s = makeState(false)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    s.players.p1.reserve = 15
    addCount(s, "p1", 2)
    s.players.p1.hand = ["BS53-033"]
    const p2Other = putOnField(s, "p2", VANILLA, 1)
    const p2Atk = putOnField(s, "p2", VANILLA, 1)
    act(s, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    // p1フラッシュでデス・コンドル召喚（Lv2＝コア3個で維持）
    const dBefore = s.players.p2.deck.length
    act(s, "p1", { type: "summon", handIndex: 0, level: 2, mode: flashMode })
    const condor = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-033")!
    assert(condor !== undefined, "BS53-033-1: 相手アタックステップのフラッシュで召喚成功")
    assert(s.players.p2.deck.length === dBefore + 1, "BS53-033-2/Q8356: 召喚時に重疲労→疲労状態の相手1体をデッキ下へ")
    assert(p2Other !== undefined, "sanity")
    // ブロックしてバトル終了時に手札に戻り、リザーブ+1
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    const resBeforeBlock = s.players.p1.reserve
    act(s, "p1", { type: "block", instanceId: condor.instanceId })
    passBattleToEnd(s)
    assert(s.players.p1.hand.includes("BS53-033"), "BS53-033-3: Lv2ブロック後のバトル終了時に手札へ戻る")
    // 戻ったコア3個 + ボイドからの1個 = +4
    assert(s.players.p1.reserve === resBeforeBlock + 4, "BS53-033-3: 手札に戻ったときボイドからリザーブ+1")
}

// ============================================================
console.log("=== 12. BS53-034 暴獣ブラックパンター（Q8357） ===")
// ============================================================
{
    // カウント2でLv2アタック時：重疲労→疲労1体デッキ下、さらにライフダメージ時に追加ライフ1個トラッシュ
    const s = makeState(false)
    s.phase = "attack"
    addCount(s, "p1", 2)
    const panther = putOnField(s, "p1", "BS53-034", 3) // Lv2
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    const dBefore = s.players.p2.deck.length
    act(s, "p1", { type: "attack", instanceId: panther.instanceId })
    assert(!s.players.p2.field.spirits.includes(oppSp) && s.players.p2.deck.length === dBefore + 1, "BS53-034-1/Q8357: アタック時重疲労→カウント2で疲労1体をデッキ下へ")
    passBattleToEnd(s)
    // 通常ライフダメージ1（リザーブへ）＋ Lv2追加ライフ1個（トラッシュへ）＝ライフ3、トラッシュ+1
    assert(s.players.p2.life === 3 && s.players.p2.trashCores === 1, "BS53-034-2: ライフを減らしたとき追加で相手ライフ1個をトラッシュへ")

    // 動かない：カウント1ではデッキ下戻しは起きない（重疲労のみ）
    const s1 = makeState(false)
    s1.phase = "attack"
    addCount(s1, "p1", 1)
    const panther1 = putOnField(s1, "p1", "BS53-034", 1) // Lv1
    const opp1 = putOnField(s1, "p2", VANILLA, 1)
    act(s1, "p1", { type: "attack", instanceId: panther1.instanceId })
    assert(s1.players.p2.field.spirits.includes(opp1) && opp1.heavyRested === true, "BS53-034-1: カウント1では重疲労のみ・デッキ下戻しなし")
    passBattleToEnd(s1)
    assert(s1.players.p2.life === 4 && s1.players.p2.trashCores === 0, "BS53-034-2: Lv1では追加ライフクラッシュなし")
}

// ============================================================
console.log("=== 13. BS53-035 ジャマーオウル（Q8358・Q8359） ===")
// ============================================================
{
    // 13-1. コスト3以下スピリット召喚の軽減封じ／コスト4以上・自分召喚・Q8358手札保護では軽減できる
    const s = makeState(false)
    putOnField(s, "p1", "BS53-035", 1)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1) // 赤シンボル2
    const cost3 = effectiveCost(s, "p2", getCard("BS53-002"), true) // コスト3・赤軽減2
    assert(cost3 === 3, `BS53-035-1: 相手のコスト3スピリット召喚で軽減が効かない (got ${cost3})`)
    const cost4 = effectiveCost(s, "p2", getCard("BS53-004"), true) // コスト4・赤軽減2
    assert(cost4 === 2, `BS53-035-1: コスト4以上は軽減できる (got ${cost4})`)

    // Q8358：手札保護があれば軽減できる
    putOnField(s, "p2", HAND_IMMUNE, 1)
    const cost3Protected = effectiveCost(s, "p2", getCard("BS53-002"), true)
    assert(cost3Protected === 1, `Q8358: 手札保護があれば軽減できる (got ${cost3Protected})`)

    // 13-2. Lv2：自分の転醒前スピリット/ネクサスが転醒したときリザーブ+1（Q8359：2体いても同名ターン1回のみ）
    const s2 = makeState(false)
    s2.phase = "attack"
    putOnField(s2, "p1", "BS53-035", 2) // Lv2 1体目
    putOnField(s2, "p1", "BS53-035", 2) // Lv2 2体目
    const cerb = putOnField(s2, "p1", "BS53-021", 1)
    const resBefore = s2.players.p1.reserve
    act(s2, "p1", { type: "attack", instanceId: cerb.instanceId })
    assert(cerb.cardId === "BS53-021_B", "BS53-035-2: 転醒成功")
    assert(s2.players.p1.reserve === resBefore + 1, `Q8359: ジャマーオウル2体いても同名ターン1回でリザーブ+1のみ (got +${s2.players.p1.reserve - resBefore})`)
    passBattleToEnd(s2)

    // クリーンアップ（他テストへの影響防止）
    for (const id of [DUMMY_RED_SEIO, DUMMY_GREEN_KIGEN_KAKU, DUMMY_GREEN_KIGEN_SEIO, DUMMY_SIMULTANEOUS_ULT, DUMMY_RED_BRAVE]) {
        CARD_DB.delete(id)
    }
    // 未使用定数の参照（型検査クリーン維持）
    void [MAGIC_DESTROY_4000, MAGIC_EXCLUDE, effectiveBp, exhaustSpirit]
}

console.log("✅ part2419: 全テスト合格")
