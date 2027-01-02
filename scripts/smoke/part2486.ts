// smoke パート2486（CB15 u03：C15A-7/8/9/10/11/13/14/15/16/18・BurstAlsoOnTrigger ownSpiritAttacked nameIncludes、および CB15-017/018/020/021/022/023/024/025/026/027/028/029/030/031/032 の15枚全効果。docs/design/TENSEI_PLAN_CB15A.md・TENSEI_PARTS_CB15A.md・CB15_QA.md）
import {
    assert,
    createGame,
    destroySpirit,
    handleAction,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { effectiveCost } from "../../shared/cost"
import { instanceSymbolMarks, symbolUnitsForInstance } from "../../shared/rules/symbols"
import { canBlock } from "../../shared/block"
import { trashSummonableIndices } from "../../server/src/logic/trashSummon"

const CB15_017 = "CB15-017" // サイクロン・ドーパント
const CB15_018 = "CB15-018" // オルタナティブ・ゼロ
const CB15_020 = "CB15-020" // ファイティングジャッカルレイダー
const CB15_021 = "CB15-021" // ドードーマギア改
const CB15_022 = "CB15-022" // 仮面ライダーアークゼロ
const CB15_023 = "CB15-023" // 仮面ライダーリュウガ
const CB15_024 = "CB15-024" // テラー・ドーパント ［2］
const CB15_025 = "CB15-025" // 仮面ライダー迅 バーニングファルコン
const CB15_026 = "CB15-026" // 仮面ライダーアークワン
const CB15_027 = "CB15-027" // 仮面ライダーネクロム 友情バースト魂
const CB15_028 = "CB15-028" // テラードラゴン
const CB15_029 = "CB15-029" // 仮面ライダーシンスペクター
const CB15_030 = "CB15-030" // 仮面ライダーゴースト テンカトウイツ魂
const CB15_031 = "CB15-031" // ケツァルコアトルス・ドーパント
const CB15_032 = "CB15-032" // 仮面ライダーウィザード ハリケーンスタイル

const VANILLA = "BS01-002" // ロクケラトプス（コスト1・赤・BP1000）
const GW_PLAIN = "BS44-CP02" // 創界神ネクサス

// テスト用の架空カード
const T_RED_SP = "T2486-RED-SP"
const T_GREEN_SP = "T2486-GREEN-SP"
const T_YELLOW_SP = "T2486-YELLOW-SP"
const T_PURPLE_KAMEN = "T2486-PURPLE-KAMEN"
const T_DUAL_KAMEN = "T2486-DUAL-KAMEN"
const T_KAMEN_DESTROYER = "T2486-KAMEN-DESTROYER"
const T_KAMEN_DESTROYER_2 = "T2486-KAMEN-DESTROYER-2"
const T_VALKYRIE = "T2486-VALKYRIE"
const T_DODO_MAGIA = "T2486-DODO-MAGIA"
const T_METSU = "T2486-METSU"
const T_ZERO_ONE = "T2486-ZERO-ONE"
const T_SPECTER = "T2486-SPECTER"
const T_WIZARD = "T2486-WIZARD"
const T_ARMOR_PURPLE = "T2486-ARMOR-PURPLE"
const T_NO_ARMOR_CHECK = "T2486-PURPLE-CHECK"
const T_TERROR_DOPANT = "T2486-TERROR-DOPANT"
const T_BURST_DRAW = "T2486-BURST-DRAW"

function registerTestCards(): void {
    const defs: CardData[] = [
        {
            cardId: T_RED_SP,
            name: "テスト赤スピリット",
            type: "spirit",
            colors: ["red"],
            cost: 1,
            reduction: [],
            family: ["地竜"],
            levels: [{ level: 1, cores: 1, bp: 2000 }],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_GREEN_SP,
            name: "テスト緑スピリット",
            type: "spirit",
            colors: ["green"],
            cost: 1,
            reduction: [],
            family: ["剣獣"],
            levels: [{ level: 1, cores: 1, bp: 2000 }],
            symbol: ["green"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_YELLOW_SP,
            name: "テスト黄スピリット",
            type: "spirit",
            colors: ["yellow"],
            cost: 1,
            reduction: [],
            family: ["想獣"],
            levels: [{ level: 1, cores: 1, bp: 2000 }],
            symbol: ["yellow"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_PURPLE_KAMEN,
            name: "テスト紫仮面",
            type: "spirit",
            colors: ["purple"],
            cost: 2,
            reduction: [],
            family: ["仮面", "魔影"],
            levels: [{ level: 1, cores: 1, bp: 2000 }],
            symbol: ["purple"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_DUAL_KAMEN,
            name: "テスト紫赤仮面",
            type: "spirit",
            colors: ["purple", "red"],
            cost: 2,
            reduction: [],
            family: ["仮面", "魔影"],
            levels: [{ level: 1, cores: 1, bp: 2000 }],
            symbol: ["purple"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_KAMEN_DESTROYER,
            name: "テスト仮面破壊者",
            type: "spirit",
            colors: ["red"],
            cost: 3,
            reduction: [],
            family: ["仮面"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_KAMEN_DESTROYER_2,
            name: "テスト仮面破壊者 ［2］",
            type: "spirit",
            colors: ["red"],
            cost: 3,
            reduction: [],
            family: ["仮面"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_VALKYRIE,
            name: "テスト仮面ライダーバルキリー",
            type: "spirit",
            colors: ["green"],
            cost: 3,
            reduction: [],
            family: ["仮面"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["green"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_DODO_MAGIA,
            name: "ドードーマギア",
            type: "spirit",
            colors: ["purple"],
            cost: 3,
            reduction: [],
            family: ["冥主"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["purple"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_METSU,
            name: "テスト仮面ライダー滅",
            type: "spirit",
            colors: ["purple"],
            cost: 4,
            reduction: [],
            family: ["仮面", "冥主"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["purple"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_ZERO_ONE,
            name: "テスト仮面ライダーゼロワン",
            type: "spirit",
            colors: ["green"],
            cost: 4,
            reduction: [],
            family: ["仮面"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["green"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_SPECTER,
            name: "テスト仮面ライダースペクター",
            type: "spirit",
            colors: ["purple"],
            cost: 4,
            reduction: [],
            family: ["仮面", "魔影"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["purple"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_WIZARD,
            name: "テスト仮面ライダーウィザード",
            type: "spirit",
            colors: ["yellow"],
            cost: 3,
            reduction: [],
            family: ["仮面", "導魔"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["yellow"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_ARMOR_PURPLE,
            name: "テスト重装甲紫スピリット",
            type: "spirit",
            colors: ["white"],
            cost: 4,
            reduction: [],
            family: ["武装"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                {
                    id: "T2486-ARMOR-PURPLE-e1",
                    kind: "keyword",
                    keyword: "heavyArmor",
                    levels: [1],
                    colors: ["purple"],
                },
            ],
        },
        {
            cardId: T_NO_ARMOR_CHECK,
            name: "テスト紫以外対象不可",
            type: "spirit",
            colors: ["white"],
            cost: 4,
            reduction: [],
            family: ["武装"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_TERROR_DOPANT,
            name: "テラー・ドーパント",
            type: "spirit",
            colors: ["purple"],
            cost: 6,
            reduction: [],
            family: ["冥主"],
            levels: [{ level: 1, cores: 1, bp: 6000 }],
            symbol: ["purple"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_BURST_DRAW,
            name: "テスト破壊後バースト",
            type: "magic",
            colors: ["red"],
            cost: 3,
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
                    id: "T2486-BURST-DRAW-e1",
                    kind: "burst",
                    event: "ownSpiritDestroyed",
                    byOpponentEffectOnly: true,
                    action: { type: "draw", count: 1 },
                },
            ],
        },
    ]
    for (const d of defs) CARD_DB.set(d.cardId, d)
}

function setupMain(turn: PlayerId = "p1"): GameState {
    const deck = { [VANILLA]: 40 }
    const s = createGame("cb15u03", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turnPlayer = turn
    s.phase = "main"
    s.turn = 2
    s.interactiveTargets = false
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 15 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 15 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function drainChoices(s: GameState, maxSteps = 20): void {
    for (let step = 0; step < maxSteps && s.pendingChoice; step++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = pc.options?.[0]
            if (opt === undefined) throw new Error("drainChoices option has no options")
            const err = handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
            assert(!err, `drainChoices option failed: ${err}`)
        } else if (pc.kind === "target") {
            const id = pc.candidates[0]
            if (id === undefined) throw new Error("drainChoices target has no candidates")
            const err = handleAction(s, pc.pid, { type: "resolveChoice", instanceId: id })
            assert(!err, `drainChoices target failed: ${err}`)
        } else if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0] ?? 0
            const err = handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: idx })
            assert(!err, `drainChoices card failed: ${err}`)
        } else {
            break
        }
    }
    assert(!s.pendingChoice, `drainChoices did not finish: ${s.pendingChoice?.kind}`)
}

function passFlash(s: GameState): void {
    for (let step = 0; step < 10 && s.isFlashTiming && !s.pendingChoice; step++) {
        const actor = s.priorityPlayer
        const err = handleAction(s, actor, { type: "pass" })
        if (err) break
    }
}

export function run(): void {
    registerTestCards()

    // =========================================================================
    // 1. CB15-017 サイクロン・ドーパント（e1 召喚時3枚破棄→該当枚数ドロー、e2 C15A-10 ownTrashCardPlaced ターン1同名）
    // =========================================================================
    {
        const s = setupMain("p1")
        // デッキ上から3枚: ドーパント2枚 + 無関係1枚 → 2枚ドロー、かつ Lv2 で召喚すれば ownTrashCardPlaced が発火して相手手札1枚破棄
        s.players.p1.deck = [CB15_024, VANILLA, CB15_031, VANILLA, VANILLA, VANILLA] // shift が先頭から
        s.players.p1.hand = [CB15_017]
        s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 })
        assert(!err, `CB15-017 summon failed: ${err}`)
        drainChoices(s)
        assert(s.players.p1.hand.length === 2, `CB15-017 e1: expected 2 draws for 2 Dopants milled, got ${s.players.p1.hand.length}`)
        assert(s.players.p2.hand.length === 2, `CB15-017 e2 (C15A-10): expected opponent hand 3->2 on ownTrashCardPlaced, got ${s.players.p2.hand.length}`)
        // Q14405: 同じターンに2体目の CB15-017 がいてもう一度ドーパントがトラッシュに置かれても、同名ターン1なので相手手札は減らない
        putOnField(s, "p1", CB15_017, 2)
        s.players.p1.deck.unshift(CB15_024)
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "own", count: 1 })
        drainChoices(s)
        assert(s.players.p2.hand.length === 2, `CB15-017 e2 onceScope:name should not fire twice in same turn, got ${s.players.p2.hand.length}`)
    }
    {
        // 動かないケース: 相手ターンに自分のトラッシュへドーパントが置かれても e2 は発火しない
        const s = setupMain("p2")
        putOnField(s, "p1", CB15_017, 2)
        s.players.p1.deck.push(CB15_024)
        s.players.p2.hand = [VANILLA, VANILLA]
        resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
        drainChoices(s)
        assert(s.players.p2.hand.length === 2, `CB15-017 e2 should not fire on opponent turn, got ${s.players.p2.hand.length}`)
    }

    // =========================================================================
    // 2. CB15-018 オルタナティブ・ゼロ（e1 赤シンボル・赤軽減、e2 C15A-11 相手トラッシュ仮面同名耐性［2］含む、e3 アタック時3コア）
    // =========================================================================
    {
        const s = setupMain("p1")
        // e1a: 赤スピリットで軽減できる
        putOnField(s, "p1", T_RED_SP, 1)
        const costWithRed = effectiveCost(s, "p1", CARD_DB.get(CB15_018)!, true)
        assert(costWithRed === 5, `CB15-018 e1a: red symbol should reduce cost 6->5, got ${costWithRed}`)
        // e1b: 場のシンボルが赤としても扱われる（Q14406）
        const alt = putOnField(s, "p1", CB15_018, 4)
        const syms = symbolUnitsForInstance(alt).flat()
        assert(syms.includes("purple") && syms.includes("red"), `CB15-018 e1b: symbols should include purple & red, got ${JSON.stringify(syms)}`)
        // e2 (C15A-11 / Q14407): 相手トラッシュに「テスト仮面破壊者」（仮面）があるとき、「テスト仮面破壊者 ［2］」の効果を受けない
        s.players.p2.trashCards.push(T_KAMEN_DESTROYER)
        const oppKamen2 = putOnField(s, "p2", T_KAMEN_DESTROYER_2, 1)
        resolveAction(s, "p2", oppKamen2, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === alt.instanceId), "CB15-018 e2 (C15A-11): should be immune to same canonical name [2] in opponent trash")
        // 動かないケース: 相手トラッシュに無いカード名の効果は受ける
        const oppOther = putOnField(s, "p2", T_RED_SP, 1)
        resolveAction(s, "p2", oppOther, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
        assert(alt.cores === 3, `CB15-018 e2: should NOT be immune to card not in opponent trash (cores 4->3), got ${alt.cores}`)
        // e3: Lv2-3 アタック時 相手スピリット1体のコア3個をリザーブに置く
        const oppTarget = putOnField(s, "p2", VANILLA, 4)
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: alt.instanceId })
        assert(!atkErr, `CB15-018 attack failed: ${atkErr}`)
        drainChoices(s)
        // 相手スピリットのうち1体から3コア取られている
        const totalOppCores = s.players.p2.field.spirits.reduce((sum, sp) => sum + sp.cores, 0)
        assert(totalOppCores <= 3, `CB15-018 e3: expected 3 cores removed from opponent spirit, total remaining=${totalOppCores}`)
    }

    // =========================================================================
    // 3. CB15-020 ファイティングジャッカルレイダー（e1a バルキリー扱い、e1b チェンジ緑軽減、e2 無色チェンジで紫重装甲を破壊＆入替）
    // =========================================================================
    {
        const s = setupMain("p1")
        putOnField(s, "p1", T_GREEN_SP, 1)
        putOnField(s, "p1", T_GREEN_SP, 1)
        putOnField(s, "p1", T_GREEN_SP, 1)
        const valk = putOnField(s, "p1", T_VALKYRIE, 2)
        const oppArmor = putOnField(s, "p2", T_ARMOR_PURPLE, 2)
        oppArmor.isRested = true
        s.players.p1.hand = [CB15_020]
        s.players.p1.reserve = 3 // コスト6 - 緑軽減3 = 3 で足りる！
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: valk.instanceId })
        assert(!atkErr, `CB15-020 setup attack failed: ${atkErr}`)
        passFlash(s)
        // 相手優先権をパスして自分フラッシュでチェンジ使用
        if (s.isFlashTiming && s.priorityPlayer === "p2") {
            handleAction(s, "p2", { type: "pass" })
        }
        if (!s.isFlashTiming) {
            // バトル進行前フラッシュを作り直す
            s.isFlashTiming = true
            s.priorityPlayer = "p1"
        }
        const chErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-020-e2" })
        assert(!chErr, `CB15-020 e1b/e2 useChange with green reduction failed: ${chErr}`)
        drainChoices(s)
        // 無色扱い（Q14413）なので重装甲:紫の疲労スピリットを破壊できた
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "CB15-020 e2: colorless change should destroy heavyArmor:purple rested spirit")
        // バルキリーと回復状態で入れ替わった
        const swapped = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_020)
        assert(swapped !== undefined && !swapped.isRested, "CB15-020 e2: should swap with Valkyrie in refreshed state")
    }

    // =========================================================================
    // 4. CB15-021 ドードーマギア改（e1 召喚時「ドードーマギア」完全一致ドロー、e2 アタックステップ破壊時ハンデス、e3 アタック時マギア枚数コアシュート）
    // =========================================================================
    {
        const s = setupMain("p1")
        // Q14414: 「ドードーマギア」2枚 + 「ドードーマギア改」1枚 → e1は完全一致で2枚ドロー、e3は「マギア」含む3枚で3コア除去
        s.players.p1.trashCards.push(T_DODO_MAGIA, T_DODO_MAGIA, CB15_021)
        s.players.p1.hand = [CB15_021]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 })
        assert(!err, `CB15-021 summon failed: ${err}`)
        drainChoices(s)
        assert(s.players.p1.hand.length === 2, `CB15-021 e1 (Q14414): exact name 'ドードーマギア' should draw 2 (not 3), got ${s.players.p1.hand.length}`)
        const kai = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_021)!
        // e3: アタック時「マギア」含む3枚 → 相手のスピリットから3コア除去
        const oppSp = putOnField(s, "p2", VANILLA, 5)
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: kai.instanceId })
        assert(!atkErr, `CB15-021 attack failed: ${atkErr}`)
        drainChoices(s)
        assert(oppSp.cores === 2, `CB15-021 e3: expected 3 cores removed (5->2), got ${oppSp.cores}`)
        // e2: 自分のアタックステップで「マギア」含む自分のスピリットが相手によって破壊されたとき相手手札1枚破棄
        s.players.p2.hand = [VANILLA, VANILLA]
        const dodo = putOnField(s, "p1", T_DODO_MAGIA, 1)
        destroySpirit(s, "p1", dodo.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        drainChoices(s)
        assert(s.players.p2.hand.length === 1, `CB15-021 e2: expected opponent hand 2->1, got ${s.players.p2.hand.length}`)
    }

    // =========================================================================
    // 5. CB15-022 仮面ライダーアークゼロ（e1 煌臨、e2 滅亡迅雷扱い、e3 C15A-13 破壊時トラッシュからソウルコア置いた扱い煌臨＋バースト、e4a/e4b 煌臨/アタック時2コア）
    // =========================================================================
    {
        const s = setupMain("p1")
        s.players.p1.soulCore = { zone: "reserve" }
        const metsu = putOnField(s, "p1", T_METSU, 2)
        const oppSp = putOnField(s, "p2", VANILLA, 5)
        s.players.p1.hand = [CB15_022]
        s.phase = "attack"
        // e1: 手札からフラッシュ《煌臨》＋ e4a 煌臨時2コア除去
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: metsu.instanceId })
        assert(!atkErr, `CB15-022 setup attack failed: ${atkErr}`)
        if (s.isFlashTiming && s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const kErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: metsu.instanceId })
        assert(!kErr, `CB15-022 e1 kourin failed: ${kErr}`)
        drainChoices(s)
        assert(oppSp.cores === 3, `CB15-022 e4a onKourin: expected 2 cores removed (5->3), got ${oppSp.cores}`)
        // e4b: アタック時2コア除去
        const arkZero = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_022)!
        arkZero.isRested = false
        s.battle = null
        s.isFlashTiming = false
        const atk2Err = handleAction(s, "p1", { type: "attack", instanceId: arkZero.instanceId })
        assert(!atk2Err, `CB15-022 e4b attack failed: ${atk2Err}`)
        drainChoices(s)
        assert(oppSp.cores === 1, `CB15-022 e4b onAttack: expected 2 cores removed (3->1), got ${oppSp.cores}`)
    }
    {
        // e3 (C15A-13 / Q14416-14418): 破壊されてトラッシュに置かれたとき、ソウルコアが場にあってもトラッシュに置いたものとして《煌臨》でき、さらに破壊後バーストも発動する
        const s = setupMain("p1")
        const ark = putOnField(s, "p1", CB15_022, 1)
        const metsu = putOnField(s, "p1", T_METSU, 2)
        s.players.p1.soulCore = { zone: "instance", instanceId: metsu.instanceId } // ソウルコアは場（トラッシュにはない）
        s.players.p1.burst = T_BURST_DRAW
        s.players.p1.hand = []
        destroySpirit(s, "p1", ark.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        drainChoices(s)
        // メツの上にアークゼロが煌臨している
        const stacked = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_022)
        assert(stacked !== undefined && (stacked.kourinOrigins?.length ?? 0) >= 1, "CB15-022 e3 (C15A-13): should kourin from trash onto Metsu treating soul core as placed")
        // ソウルコアは動いていない（treatAsPlaced）
        assert(s.players.p1.soulCore?.zone === "instance", "CB15-022 e3 (Q14417): soul core should remain where it was (treatAsPlaced)")
        // Q14418: 破壊後バーストも発動して1ドローしている
        assert(s.players.p1.burst === null && s.players.p1.hand.length === 1, `CB15-022 e3 (Q14418): destroy burst should also activate, hand=${s.players.p1.hand.length}`)
    }
    {
        // 動かないケース (Q14416): 消滅（コア0）ではトラッシュからの《煌臨》は発揮しない
        const s = setupMain("p1")
        const ark = putOnField(s, "p1", CB15_022, 1)
        putOnField(s, "p1", T_METSU, 2)
        resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
        drainChoices(s)
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === CB15_022), "CB15-022 e3 (Q14416): vanish must NOT trigger kourinFromTrashOnDestroyed")
    }

    // =========================================================================
    // 6. CB15-023 仮面ライダーリュウガ（e1 赤シンボル・赤軽減、e2 召喚時全体2コア→消滅数ドロー、e3 アタック時コア2以下破壊→ライフ1ボイド）
    // =========================================================================
    {
        const s = setupMain("p1")
        putOnField(s, "p1", T_RED_SP, 1)
        assert(effectiveCost(s, "p1", CARD_DB.get(CB15_023)!, true) === 6, "CB15-023 e1a: red symbol should reduce cost 7->6")
        putOnField(s, "p2", VANILLA, 2) // 消滅する
        putOnField(s, "p2", VANILLA, 1) // 消滅する
        const survivor = putOnField(s, "p2", VANILLA, 4) // 4->2 で生き残る
        s.players.p1.hand = [CB15_023]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 })
        assert(!err, `CB15-023 summon failed: ${err}`)
        drainChoices(s)
        assert(s.players.p1.hand.length === 2, `CB15-023 e2: expected 2 draws for 2 vanished spirits, got ${s.players.p1.hand.length}`)
        const ryuga = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_023)!
        assert(symbolUnitsForInstance(ryuga).flat().includes("red"), "CB15-023 e1b: symbol should also be red")
        // e3: アタック時 コア2以下の生存スピリットを破壊し、相手ライフ1個をボイドへ
        const lifeBefore = s.players.p2.life
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: ryuga.instanceId })
        assert(!atkErr, `CB15-023 attack failed: ${atkErr}`)
        drainChoices(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === survivor.instanceId), "CB15-023 e3: should destroy opponent spirit with <=2 cores")
        assert(s.players.p2.life === lifeBefore - 1, `CB15-023 e3: expected opponent life ${lifeBefore - 1}, got ${s.players.p2.life}`)
    }

    // =========================================================================
    // 7. CB15-024 テラー・ドーパント ［2］（e1a/e1b 召喚/アタック時ドーパント無償召喚、e2 C15A-14 相手メインコア上限1、e3 アタック時1コアトラッシュ）
    // =========================================================================
    {
        const s = setupMain("p1")
        s.players.p1.reserve = 15
        s.players.p1.hand = [CB15_024, CB15_031] // ケツァルコアトルス・ドーパントを手札に
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 })
        assert(!err, `CB15-024 summon failed: ${err}`)
        drainChoices(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB15_031), "CB15-024 e1a: should free-summon Dopant from hand on summon")
        // e1b + e3: アタック時にもう1体のドーパント召喚 & 相手スピリット1コアをトラッシュへ
        const terror = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_024)!
        s.players.p1.hand = [CB15_017]
        const oppSp = putOnField(s, "p2", VANILLA, 3)
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: terror.instanceId })
        assert(!atkErr, `CB15-024 attack failed: ${atkErr}`)
        drainChoices(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB15_017), "CB15-024 e1b: should free-summon Dopant on attack")
        assert(oppSp.cores === 2 && s.players.p2.trashCores >= 1, `CB15-024 e3: expected 1 core to trash, terrorCores=${terror.cores}, oppCores=${oppSp.cores}, trashCores=${s.players.p2.trashCores}`)
    }
    {
        // e2 (C15A-14 / Q14421-14424): 相手のメインステップ中、相手のスピリットのコアは1個より多くならない（コア移動もボイドからのコアブーストも不可）
        const s = setupMain("p2")
        putOnField(s, "p1", CB15_024, 2)
        const p2Sp = putOnField(s, "p2", VANILLA, 1)
        handleAction(s, "p2", { type: "moveCore", instanceId: p2Sp.instanceId, direction: "add" })
        assert(p2Sp.cores === 1, `CB15-024 e2 (C15A-14): opponent spirit core must stay capped at 1 after moveCore in opponent main step, got ${p2Sp.cores}`)
        // Q14424: ボイドから置く効果でも2個目以上は置けない
        resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "spirit", target: "one", count: 1 })
        assert(p2Sp.cores === 1, `CB15-024 e2 (Q14424): void core boost must NOT raise opponent spirit above 1 core in opponent main step, got ${p2Sp.cores}`)
        // 動かないケース: 自分のメインステップには効かない
        s.turnPlayer = "p1"
        const p1Sp = putOnField(s, "p1", VANILLA, 1)
        const okMove = handleAction(s, "p1", { type: "moveCore", instanceId: p1Sp.instanceId, direction: "add" })
        assert(!okMove && p1Sp.cores === 2, `CB15-024 e2: should NOT block own spirit in own main step: ${okMove}`)
    }

    // =========================================================================
    // 8. CB15-025 仮面ライダー迅 バーニングファルコン（e1 C15A-8 全軽減フラッシュ召喚、e2 召喚時疲労破壊＋ボイド1、e3 アタック時バースト不可）
    // =========================================================================
    {
        const s = setupMain("p1")
        const zeroOne = putOnField(s, "p1", T_ZERO_ONE, 1) // 緑1シンボルのみ（通常ならコスト6）
        const oppRested = putOnField(s, "p2", VANILLA, 2)
        oppRested.isRested = true
        s.players.p1.hand = [CB15_025]
        s.players.p1.reserve = 3 // コスト7 - 全軽減5 = 2 + 維持1 = 3 で足りる！（C15A-8が無ければ6+1=7必要で失敗）
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: zeroOne.instanceId })
        assert(!atkErr, `CB15-025 setup attack failed: ${atkErr}`)
        if (s.isFlashTiming && s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const flErr = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB15-025-e1" } })
        assert(!flErr, `CB15-025 e1 (C15A-8) fullReduction flashSummon failed: ${flErr}`)
        drainChoices(s)
        const jin = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_025)!
        assert(jin !== undefined, "CB15-025 e1: should be summoned")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB15-025 e2: should destroy rested opponent spirit")
        assert(jin.cores === 2, `CB15-025 e2: expected 1 core + 1 void core = 2, got ${jin.cores}`)
        // e3: Lv2-3 アタック時 相手はバースト効果を発揮できない（Q14425）
        jin.cores = 3
        s.battle = null
        s.isFlashTiming = false
        s.players.p2.burst = T_BURST_DRAW
        const oppVictim = putOnField(s, "p2", VANILLA, 1)
        const atk2Err = handleAction(s, "p1", { type: "attack", instanceId: jin.instanceId })
        assert(!atk2Err, `CB15-025 e3 attack failed: ${atk2Err}`)
        destroySpirit(s, "p2", oppVictim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
        drainChoices(s)
        assert(s.players.p2.hand.length === 0, `CB15-025 e3 (Q14425): opponent burst effect must NOT activate while Jin is attacking, hand=${s.players.p2.hand.length}`)
    }
    // CB15-025 動かない：ゼロワン/滅を含まないスピリットしかいないときはフラッシュ召喚できない
    {
        const s = setupMain("p1")
        const nonZeroOne = putOnField(s, "p1", VANILLA, 1)
        s.players.p1.hand = [CB15_025]
        s.players.p1.reserve = 10
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: nonZeroOne.instanceId })
        assert(!atkErr, `CB15-025 neg setup attack failed: ${atkErr}`)
        if (s.isFlashTiming && s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const flErr = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB15-025-e1" } })
        assert(flErr !== null, "CB15-025 e1 neg: must NOT flashSummon without ゼロワン/滅 spirit on field")
    }

    // =========================================================================
    // 9. CB15-026 仮面ライダーアークワン（e1 ゼロワン扱い、e2 チェンジ疲労→疲労破壊＆入替、e3 アタック時バトル終了時ライフ1トラッシュ）
    // =========================================================================
    {
        const s = setupMain("p1")
        const z1 = putOnField(s, "p1", T_ZERO_ONE, 3)
        const oppSp = putOnField(s, "p2", VANILLA, 2)
        s.players.p1.hand = [CB15_026]
        s.players.p1.reserve = 10
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: z1.instanceId })
        if (s.isFlashTiming && s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const chErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-026-e2" })
        assert(!chErr, `CB15-026 e2 useChange failed: ${chErr}`)
        drainChoices(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "CB15-026 e2: should exhaust then destroy opponent spirit")
        const arkOne = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_026)!
        assert(arkOne !== undefined && !arkOne.isRested, "CB15-026 e2: should swap in refreshed state")
        // e3: バトル終了時、相手のライフ1個をトラッシュへ（バトル継続中→ブロックしない→ライフ減少→バトル終了時にもう1個トラッシュへ）
        const lifeBefore = s.players.p2.life
        passFlash(s)
        if (s.battle && !s.battle.blockerInstanceId) {
            handleAction(s, "p2", { type: "takeLife" }) // ブロックしない
        }
        passFlash(s)
        drainChoices(s)
        // アタック1点 + バトル終了時1点 = 2点減少、かつトラッシュコアが1以上増えている
        assert(s.players.p2.life === lifeBefore - 2 && s.players.p2.trashCores >= 1, `CB15-026 e3: expected life ${lifeBefore - 2} & trashCores>=1, got life=${s.players.p2.life}, trash=${s.players.p2.trashCores}`)
    }

    // =========================================================================
    // 10. CB15-027 仮面ライダーネクロム 友情バースト魂（e1 ownSpiritAttacked nameIncludes バースト、e2 仮面＆魔影ブロック時3コア）
    // =========================================================================
    {
        const s = setupMain("p1")
        const spec = putOnField(s, "p1", T_SPECTER, 2)
        const oppWeak = putOnField(s, "p2", VANILLA, 3)
        const oppBlocker = putOnField(s, "p2", VANILLA, 5)
        s.players.p1.burst = CB15_027
        s.phase = "attack"
        // e1 (Q14428): 「スペクター」含む自分のスピリットがアタック → バースト発動 → コア3以下破壊＆無償召喚
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: spec.instanceId })
        assert(!atkErr, `CB15-027 e1 attack failed: ${atkErr}`)
        drainChoices(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "CB15-027 e1: burst should destroy <=3 cores spirit")
        const necrom = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_027)!
        assert(necrom !== undefined, "CB15-027 e1: burst should free-summon self")
        // e2: Lv2-3 で自分の仮面＆魔影スピリット（スペクター）がブロックされたとき、ブロックした相手のスピリットのコア3個をリザーブに置く
        necrom.cores = 2
        passFlash(s)
        const blkErr = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
        assert(!blkErr, `CB15-027 e2 block failed: ${blkErr}`)
        drainChoices(s)
        assert(oppBlocker.cores === 2, `CB15-027 e2: blocker should lose 3 cores (5->2), got ${oppBlocker.cores}`)
    }

    // =========================================================================
    // 11. CB15-028 テラードラゴン（e1 ドーパント扱い、e2 C15A-18 テラー・ドーパントの効果召喚でコア2以下全破壊、e3 C15A-15 ブロック時1体破壊コスト）
    // =========================================================================
    {
        const s = setupMain("p1")
        // e1 + e2 (C15A-18): テラー・ドーパント ［2］ の召喚時効果でテラードラゴンを召喚 → 全体1コア除去後、さらにコア2以下すべて破壊
        s.players.p1.hand = [CB15_024, CB15_028]
        const opp1 = putOnField(s, "p2", VANILLA, 3) // 1コア除去→2コア→破壊される！
        const opp2 = putOnField(s, "p2", VANILLA, 4) // 1コア除去→3コア→生き残る
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 })
        assert(!err, `CB15-028 via CB15-024 summon failed: ${err}`)
        drainChoices(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB15_028), "CB15-028 e1: should be summonable as Dopant")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "CB15-028 e2 (C15A-18): should destroy <=2 cores spirit when summoned by Terror Dopant [2]")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "CB15-028 e2: 3-core spirit should survive")
    }
    {
        // e2 動かないケース: 通常召喚では後半の全破壊は起きない
        const s = setupMain("p1")
        s.players.p1.reserve = 15
        s.players.p1.hand = [CB15_028]
        const opp1 = putOnField(s, "p2", VANILLA, 3)
        handleAction(s, "p1", { type: "summon", handIndex: 0, level: 2 })
        drainChoices(s)
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId) && opp1.cores === 2, "CB15-028 e2: normal summon must NOT trigger Terror Dopant bonus destroy")
        // e3 (C15A-15 / Q14429-14432): Lv2 自分のアタックステップ、相手はスピリット1体を破壊しなければブロックできない（1体しかいなければブロック不可、2体いれば1体破壊してブロック可）
        const td = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_028)!
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: td.instanceId })
        passFlash(s)
        assert(canBlock(s, "p2", opp1, "p1", td) !== null, "CB15-028 e3 (C15A-15/Q14430): opponent with only 1 spirit must NOT be able to block (cannot destroy itself)")
        assert(handleAction(s, "p2", { type: "block", instanceId: opp1.instanceId }) !== null, "CB15-028 e3 (Q14430): server must reject block with only 1 spirit")
        // Q14431: 重装甲:紫を持つスピリットがブロックする場合も別の1体破壊が必要（重装甲持ちだけではブロック不可）
        const oppArmorBlocker = putOnField(s, "p2", T_ARMOR_PURPLE, 1)
        const sArm = setupMain("p1")
        const tdArm = putOnField(sArm, "p1", CB15_028, 3)
        const soloArm = putOnField(sArm, "p2", T_ARMOR_PURPLE, 1)
        sArm.phase = "attack"
        handleAction(sArm, "p1", { type: "attack", instanceId: tdArm.instanceId })
        passFlash(sArm)
        assert(canBlock(sArm, "p2", soloArm, "p1", tdArm) !== null, "CB15-028 e3 (Q14431): heavyArmor:purple blocker alone still cannot block")
        s.players.p2.field.spirits = s.players.p2.field.spirits.filter((sp) => sp.instanceId !== oppArmorBlocker.instanceId)
        const oppSac = putOnField(s, "p2", VANILLA, 1)
        assert(canBlock(s, "p2", opp1, "p1", td) === null, "CB15-028 e3 (C15A-15): opponent with 2 spirits CAN block by destroying 1")
        const blkErr = handleAction(s, "p2", { type: "block", instanceId: opp1.instanceId })
        assert(!blkErr, `CB15-028 e3 block with sacrifice failed: ${blkErr}`)
        drainChoices(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSac.instanceId), "CB15-028 e3: sacrifice spirit should be destroyed on block")
    }

    // =========================================================================
    // 12. CB15-029 仮面ライダーシンスペクター（e1 C15A-9 トラッシュ紫1色仮面/魔影7枚除外無償召喚、e2/e3 C15A-16 無色化で紫重装甲貫通）
    // =========================================================================
    {
        const s = setupMain("p1")
        // 紫1色仮面6枚 + 紫赤2色仮面1枚 + 自身 → 6枚しか対象にならないので召喚不可
        s.players.p1.trashCards = [CB15_029, T_PURPLE_KAMEN, T_PURPLE_KAMEN, T_PURPLE_KAMEN, T_PURPLE_KAMEN, T_PURPLE_KAMEN, T_PURPLE_KAMEN, T_DUAL_KAMEN]
        assert(trashSummonableIndices(s, "p1").length === 0, "CB15-029 e1 (C15A-9): 6 mono-purple + 1 dual-color must NOT be summonable")
        // もう1枚紫1色仮面を追加 → 7枚揃って召喚可能！
        s.players.p1.trashCards.push(T_PURPLE_KAMEN)
        assert(trashSummonableIndices(s, "p1").includes(0), "CB15-029 e1 (C15A-9): 7 mono-purple Kamen/Maei should make index 0 summonable")
        const oppArmor = putOnField(s, "p2", T_ARMOR_PURPLE, 5)
        const sumErr = handleAction(s, "p1", { type: "summonFromTrash", trashIndex: 0, level: 2 })
        assert(!sumErr, `CB15-029 e1 summonFromTrash failed: ${sumErr}`)
        drainChoices(s)
        assert(s.players.p1.excludedCards.length === 7, `CB15-029 e1: expected 7 excluded cards, got ${s.players.p1.excludedCards.length}`)
        // e2 (C15A-16 / Q14433-14434): 召喚時は無色として扱うため重装甲:紫を貫通して3コア除去（5->2）
        assert(oppArmor.cores === 2, `CB15-029 e2 (C15A-16): colorlessColorOnly should pierce heavyArmor:purple (5->2), got ${oppArmor.cores}`)
        // 除外する7枚はプレイヤーが選べる（選ばなかった札は残る）。足りない・条件に合わない札の指定は断る
        {
            const s2 = setupMain("p1")
            const other = "CB10-027" // 仮面ライダーナイト ［2］（紫1色・仮面）
            s2.players.p1.trashCards = [CB15_029, other, ...Array<string>(8).fill(T_PURPLE_KAMEN), T_DUAL_KAMEN]
            const act2 = (ids: number[]) => handleAction(s2, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1, extraExcludeTrashIndices: ids })
            assert(act2([1, 2, 3, 4, 5, 6]) !== null, "CB15-029 e1: 6枚だけの指定は断る")
            assert(act2([1, 2, 3, 4, 5, 6, 10]) !== null, "CB15-029 e1: 2色のカードの指定は断る")
            const r2 = s2.players.p1.reserve
            assert(act2([2, 3, 4, 5, 6, 7, 8]) === null, "CB15-029 e1: 選んだ7枚で召喚できる")
            assert(s2.players.p1.trashCards.includes(other) && !s2.players.p1.excludedCards.includes(other), "CB15-029 e1: 選ばなかった札は残る")
            assert(r2 - s2.players.p1.reserve === 1 && s2.players.p1.trashCores === 0, "CB15-029 e1: コストは払わず、置くコア1個だけを使う")
        }
        // e3 (C15A-16): アタック時も無色として扱うため重装甲:紫（コア2）を破壊できる
        const sinSpec = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_029)!
        s.phase = "attack"
        const atkErr = handleAction(s, "p1", { type: "attack", instanceId: sinSpec.instanceId })
        assert(!atkErr, `CB15-029 e3 attack failed: ${atkErr}`)
        drainChoices(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "CB15-029 e3 (C15A-16): colorlessColorOnly attack should destroy heavyArmor:purple spirit")
    }

    // =========================================================================
    // 13. CB15-030 仮面ライダーゴースト テンカトウイツ魂（e1 チェンジ3体×3コア＆入替、e2 アタック時2択モード［リザーブ→トラッシュ / 創界神→ボイド］）
    // =========================================================================
    {
        const s = setupMain("p1")
        const host = putOnField(s, "p1", T_SPECTER, 2)
        const o1 = putOnField(s, "p2", VANILLA, 4)
        const o2 = putOnField(s, "p2", VANILLA, 4)
        const o3 = putOnField(s, "p2", VANILLA, 4)
        s.players.p1.hand = [CB15_030]
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
        if (s.isFlashTiming && s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const chErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-030-e1" })
        assert(!chErr, `CB15-030 e1 useChange failed: ${chErr}`)
        drainChoices(s)
        assert(o1.cores === 1 && o2.cores === 1 && o3.cores === 1, `CB15-030 e1: expected all 3 spirits to lose 3 cores (4->1), got ${o1.cores},${o2.cores},${o3.cores}`)
        // e2: アタック時 相手リザーブ3コア→トラッシュ（非対話時は先頭モード）
        const ghost = s.players.p1.field.spirits.find((sp) => sp.cardId === CB15_030)!
        ghost.cores = 2
        s.battle = null
        s.isFlashTiming = false
        s.players.p2.reserve = 5
        s.players.p2.trashCores = 0
        handleAction(s, "p1", { type: "attack", instanceId: ghost.instanceId })
        drainChoices(s)
        assert(s.players.p2.reserve === 2 && s.players.p2.trashCores === 3, `CB15-030 e2 mode1: expected reserve 5->2 & trash 3, got res=${s.players.p2.reserve}, trash=${s.players.p2.trashCores}`)
        // モード2（対話選択で創界神ネクサスから3コアボイド）
        const s2 = setupMain("p1")
        s2.interactiveTargets = true
        const g2 = putOnField(s2, "p1", CB15_030, 2)
        const gw = putOnField(s2, "p2", GW_PLAIN, 4)
        s2.phase = "attack"
        handleAction(s2, "p1", { type: "attack", instanceId: g2.instanceId })
        assert(s2.pendingChoice?.kind === "option" && (s2.pendingChoice.options?.length ?? 0) === 2, "CB15-030 e2 should present 2 modes")
        const m2Err = handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
        assert(!m2Err, `CB15-030 e2 mode2 failed: ${m2Err}`)
        drainChoices(s2)
        assert(gw.cores === 1, `CB15-030 e2 mode2: expected grandwalker cores 4->1, got ${gw.cores}`)
    }

    // =========================================================================
    // 14. CB15-031 ケツァルコアトルス・ドーパント（e1 C15A-7 トラッシュ5枚以上でコスト5、e2 Lv3アタック時10枚以上で紫3シンボル）
    // =========================================================================
    {
        const s = setupMain("p1")
        // 4枚ではコスト10のまま
        s.players.p1.trashCards = [CB15_017, CB15_017, CB15_017, CB15_017]
        assert(effectiveCost(s, "p1", CARD_DB.get(CB15_031)!, true) === 10, "CB15-031 e1 (C15A-7): 4 Dopants must stay cost 10")
        // 5枚でコスト5になる！
        s.players.p1.trashCards.push(CB15_017)
        assert(effectiveCost(s, "p1", CARD_DB.get(CB15_031)!, true) === 5, `CB15-031 e1 (C15A-7): 5 Dopants should set cost to 5, got ${effectiveCost(s, "p1", CARD_DB.get(CB15_031)!, true)}`)
        // e2: Lv3アタック時 10枚以上で紫シンボル3つ
        const q = putOnField(s, "p1", CB15_031, 5)
        s.players.p1.trashCards = Array.from({ length: 10 }, () => CB15_017)
        assert(instanceSymbolMarks(q).length === 1, "CB15-031 e2: not attacking yet should stay 1 symbol")
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: q.instanceId })
        const atkSyms = instanceSymbolMarks(q)
        assert(atkSyms.length === 3 && atkSyms.every((c) => c === "purple"), `CB15-031 e2: attacking Lv3 with 10 Dopants should have 3 purple symbols, got ${JSON.stringify(atkSyms)}`)
    }

    // =========================================================================
    // 15. CB15-032 仮面ライダーウィザード ハリケーンスタイル（e1a マジック扱い、e1b 黄軽減、e2 フラッシュ3体疲労、e3 召喚時ボイド1［トラッシュ / ウィザード・ビースト］）
    // =========================================================================
    {
        const s = setupMain("p1")
        // e1b: 黄シンボルで軽減できる（コスト3 - 黄1 = 2）
        putOnField(s, "p1", T_YELLOW_SP, 1)
        assert(effectiveCost(s, "p1", CARD_DB.get(CB15_032)!, true) === 2, "CB15-032 e1b: yellow symbol should reduce cost 3->2")
        // e1a + e2: フラッシュマジックとして使用でき、コスト3以下の相手スピリット3体を疲労させる
        const o1 = putOnField(s, "p2", VANILLA, 1)
        const o2 = putOnField(s, "p2", VANILLA, 1)
        const o3 = putOnField(s, "p2", VANILLA, 1)
        const oHigh = putOnField(s, "p2", CB15_028, 1) // コスト8は対象外
        s.players.p1.hand = [CB15_032]
        const atk = putOnField(s, "p1", T_YELLOW_SP, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        if (s.isFlashTiming && s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const mErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(!mErr, `CB15-032 e1a/e2 castMagic failed: ${mErr}`)
        drainChoices(s)
        assert(o1.isRested && o2.isRested && o3.isRested && !oHigh.isRested, "CB15-032 e2: should exhaust 3 spirits of cost<=3 and leave cost 8 refreshed")
    }
    {
        // e3: 召喚時 モード1（ボイド→トラッシュ）とモード2（ボイド→他のウィザード）
        const s = setupMain("p1")
        s.players.p1.hand = [CB15_032]
        s.players.p1.trashCores = 0
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        drainChoices(s)
        assert(s.players.p1.trashCores === 4, `CB15-032 e3 mode1: expected trashCores=4 (summon cost 3 + void 1), got ${s.players.p1.trashCores}`)
        const s2 = setupMain("p1")
        s2.interactiveTargets = true
        const wiz = putOnField(s2, "p1", T_WIZARD, 1)
        s2.players.p1.hand = [CB15_032]
        handleAction(s2, "p1", { type: "summon", handIndex: 0 })
        assert(s2.pendingChoice?.kind === "option" && (s2.pendingChoice.options?.length ?? 0) === 2, "CB15-032 e3 should offer 2 choices")
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
        drainChoices(s2)
        assert(wiz.cores === 2, `CB15-032 e3 mode2: expected Wizard cores 1->2, got ${wiz.cores}`)
    }
}

run()
console.log("part2486 OK")
