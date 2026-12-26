// smoke パート2038（BS45-u13 11枚：BS45の最終単位。G45-2・10・11・12・25〜34・36・37）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost } from "../../shared/cost"
import { countSymbols, instHasColor } from "../../shared/rules"
import { tegamotoUsageOptions } from "../../shared/rules/handUsage"

// 既存カード（すべて実カード、ダミー不使用）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・非界渡）
const VANILLA_YELLOW = "BS02-054" // ポム（黄1色・コスト2・BP2000）
const COST3_BLUE = "BS03-081" // 青・コスト3
const TENREI_COST4 = "BS45-049" // エジットの天使ハビエル（黄・コスト4・BP3000・天霊）
const SUPER_HEAVY_RED = "BS40-043" // Lv1 BP12000・【超重装甲：赤】
const ARMOR_RED = "BS02-044" // Lv1 BP2000・【装甲：赤】
const INDEST_BURST = "BS28-028" // バーストセット中破壊されない
const BP21000_SPIRIT = "BS45-033" // Lv3(5コア) BP21000
const MAGIC_NEGATE_XX = "BS36-XX01" // 相手ターンに相手マジック使用時デッキ3枚破棄で無効
const KOURIN_COST6 = "BS40-X01" // 《煌臨：コスト6以上》お互いのアタックステップ
const KOURIN_RED = "BS44-X01" // 太陽神星龍アポロヴルム（界渡・星竜・《煌臨》）
const ULT_UTRIGGER = "BS45-069" // バイナリースタードラゴン（Lv4(3コア)アタック時Uトリガー1）
const ULT_SHINSEI = "BS24-058" // アルティメット・ドラグサウルス（新生・アルティメット）
const TEGAMOTO_SYM = "BS37-060" // 青・手元シンボル
const NO_DECK_MILL = "BS18-002" // お互いのデッキは破棄されない
const JUKI_SPIRIT = "BS45-010" // 魔界預言者マル・ドロム（紫・呪鬼）
const MAKAI_SHOGUN = "BS01-X02" // 魔界七将デスペラード（紫）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色）
const GW_BLUE = "BS45-X09" // 創界神セト（青1色）
const GW_MULTI = "BS44-XX02" // 創界神ロロ（6色）
const ARTEMIC_SHIELD = "BS44-092" // アルテミックシールド（フラッシュ：アタックステップ終了）

// 対象11枚
const C_003 = "BS45-003" // 吟遊詩竜オルフェスタードラゴン
const C_051 = "BS45-051" // 神世界紀行 土の熾天使ラムディエル
const C_055 = "BS45-055" // エジットの天使モニファーエル
const C_CP02 = "BS45-CP02" // 一番星のレイ
const C_RV005 = "BS45-RV005" // 獣童パンザー
const C_X01 = "BS45-X01" // 龍星の射手リュキオース
const C_X02 = "BS45-X02" // 魔界神デスフェルミオン
const C_X03 = "BS45-X03" // 七大英雄獣 光速神王オデュッセイバー
const C_X06 = "BS45-X06" // 砂海嵐神タイフォーム
const C_X08 = "BS45-X08" // 創界神イシス
const C_XX02 = "BS45-XX02" // 創界神アレックス

function setup(seed: string, interactive = false): GameState {
    const state = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    state.turn = 3
    state.turnPlayer = "p1"
    state.phase = "main"
    state.interactiveTargets = interactive
    enableSoulCore(state)
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.reserve = 20
    state.players.p2.reserve = 20
    state.players.p1.life = 5
    state.players.p2.life = 5
    state.players.p1.deck = Array(20).fill(VANILLA_RED)
    state.players.p2.deck = Array(20).fill(VANILLA_RED)
    return state
}

function putSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    if (getCard(cardId).type === "ultimate") state.players[pid].field.ultimates.push(inst)
    else state.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function putNexus(state: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, 1, cores)
    const c = getCard(cardId)
    if (c.type === "nexus" && c.nexusKind === "grandwalker") state.players[pid].field.grandwalkers.push(inst)
    else state.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function mustAct(state: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(state, pid, action)
    assert(err === null, `${label} 失敗: ${err}`)
}

function answerChoice(state: GameState, pid: PlayerId, predicate: (opt: string) => boolean): void {
    const pc = state.pendingChoice
    assert(pc !== null, "選択待ちが立っていること")
    if (pc!.orderPick) {
        mustAct(state, pid, { type: "resolveChoice", order: pc!.orderPick.keys }, "resolveChoice(order)")
    } else if (pc!.kind === "option" && pc!.options) {
        const hit = pc!.options.find(predicate)
        assert(hit !== undefined, `選択肢が見つからない: ${pc!.options.join(" / ")}`)
        mustAct(state, pid, { type: "resolveChoice", option: hit! }, `resolveChoice(${hit})`)
    } else if (pc!.kind === "target") {
        const id = pc!.candidates[0]
        assert(id !== undefined, "対象候補が空")
        mustAct(state, pid, { type: "resolveChoice", instanceId: id! }, "resolveChoice(target)")
    } else if (pc!.kind === "card") {
        const idx = pc!.cardIndices?.[0] ?? 0
        mustAct(state, pid, { type: "resolveChoice", cardIndex: idx }, "resolveChoice(card)")
    } else {
        throw new Error(`想定外の pendingChoice.kind: ${pc!.kind}`)
    }
}

export function run(): void {
    // =========================================================================
    // 1. BS45-003 吟遊詩竜オルフェスタードラゴン（e1 / e2 / e3 / e4: G45-2 ignoreAllArmor）
    // =========================================================================
    console.log("=== 1. BS45-003 ===")
    {
        // 場面1-1 (BS45-003-e1): 召喚時 BP7000以下2体破壊＋トラッシュ界渡/化神1枚回収
        const state = setup("p2038-003-e1")
        putSpirit(state, "p2", VANILLA_RED, 1) // BP1000
        putSpirit(state, "p2", TENREI_COST4, 1) // BP3000
        putSpirit(state, "p2", BP21000_SPIRIT, 5) // BP21000（対象外）
        state.players.p1.trashCards.push(C_X01) // 界渡
        state.players.p1.hand.push(C_003)
        mustAct(state, "p1", { type: "summon", handIndex: 0 }, "BS45-003 召喚")
        assert(state.players.p2.field.spirits.length === 1 && state.players.p2.field.spirits[0]!.cardId === BP21000_SPIRIT, "BS45-003 e1: BP7000以下2体破壊、BP21000残存")
        assert(state.players.p1.hand.includes(C_X01), "BS45-003 e1: トラッシュの界渡を手札回収")
    }
    {
        // 場面1-2 (BS45-003-e2): 界渡スピリットが《煌臨》したとき1コスト支払って煌臨元から召喚できる
        const state = setup("p2038-003-e2", true)
        state.phase = "attack"
        state.isFlashTiming = true
        state.priorityPlayer = "p1"
        const base = putSpirit(state, "p1", C_003, 2)
        state.players.p1.hand.push(KOURIN_RED) // 界渡・星竜・《煌臨：星竜＆コスト3以上》
        mustAct(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }, "BS45-003 e2 煌臨")
        assert(state.pendingChoice !== null, "BS45-003 e2: 煌臨元召喚の確認が出る")
        answerChoice(state, "p1", (o) => o.includes("召喚"))
        for (let i = 0; i < 6 && state.pendingChoice; i++) {
            answerChoice(state, state.pendingChoice.pid, (o) => o.includes("コア1個") || o.includes("召喚") || o.includes("発揮") || o.includes("はい") || o.includes("支払"))
        }
        assert(state.players.p1.field.spirits.some((s) => s.cardId === C_003), "BS45-003 e2: 煌臨元から再召喚された")
    }
    {
        // 場面1-3 (BS45-003-e3 / BS45-003-e4): Lv2自分アタックステップ中、界渡スピリット・創界神のBP破壊が【超重装甲：赤】【装甲：赤】を貫通
        const state = setup("p2038-003-e34")
        state.phase = "attack"
        state.isFlashTiming = true
        state.priorityPlayer = "p1"
        const orph = putSpirit(state, "p1", C_003, 2) // Lv2
        const kw = putSpirit(state, "p1", KOURIN_RED, 1) // 界渡スピリット
        const pl = putSpirit(state, "p1", VANILLA_RED, 1) // 非界渡スピリット
        const gw = putNexus(state, "p1", GW_RED, 5) // 創界神アポローン
        const sh1 = putSpirit(state, "p2", SUPER_HEAVY_RED, 1) // 【超重装甲：赤】BP12000
        const ar1 = putSpirit(state, "p2", ARMOR_RED, 1) // 【装甲：赤】BP2000

        // e4: 界渡スピリットからのBP破壊は【超重装甲：赤】を貫通する
        resolveAction(state, "p1", kw, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 15000 } }, sh1.instanceId, ["red"], "spirit")
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === sh1.instanceId), "BS45-003 e4: 界渡スピリットのBP破壊が超重装甲を貫通")

        // 非対象: 非界渡スピリットからのBP破壊は【装甲：赤】に防がれる
        resolveAction(state, "p1", pl, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 6000 } }, ar1.instanceId, ["red"], "spirit")
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === ar1.instanceId), "BS45-003 e4: 非界渡スピリットは装甲を貫通しない")

        // e3: 創界神からのBP破壊は【装甲：赤】を貫通する
        resolveAction(state, "p1", gw, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 6000 } }, ar1.instanceId, ["red"], "nexus")
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === ar1.instanceId), "BS45-003 e3: 創界神のBP破壊が装甲を貫通")

        // 非発動: オルフェスターがLv1に下がると【超重装甲：赤】を貫通しない
        orph.cores = 1
        refreshLevelAsOverrides(state)
        const sh2 = putSpirit(state, "p2", SUPER_HEAVY_RED, 1)
        resolveAction(state, "p1", kw, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 15000 } }, sh2.instanceId, ["red"], "spirit")
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === sh2.instanceId), "BS45-003 Lv1では超重装甲を貫通しない")
    }

    // =========================================================================
    // 2. BS45-051 神世界紀行 土の熾天使ラムディエル（e1 / e2 / e3 / e4: G45-10 + G45-11）
    // =========================================================================
    console.log("=== 2. BS45-051 ===")
    {
        // 場面2-1 (BS45-051-e1 / e2(protectMagicUse) / e3 / e4): フラッシュマジック使用→magicNegate貫通→BP0デッキ下→ライフ1コアで召喚→Lv2でコスト6煌臨
        const state = setup("p2038-051-main", true)
        state.phase = "attack"
        const attacker = putSpirit(state, "p1", VANILLA_RED, 1)
        putSpirit(state, "p2", MAGIC_NEGATE_XX, 1) // 相手ターンに相手マジックをデッキ3枚破棄で無効にする
        const oppSp = putSpirit(state, "p2", TENREI_COST4, 1) // BP3000
        state.players.p1.hand.push(C_051)
        mustAct(state, "p1", { type: "attack", instanceId: attacker.instanceId }, "BS45-051 アタック")
        mustAct(state, "p2", { type: "pass" }, "BS45-051 相手パス")
        const lifeBefore = state.players.p1.life
        const p2DeckBefore = state.players.p2.deck.length
        mustAct(state, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppSp.instanceId }, "BS45-051 フラッシュ使用")
        // interactiveTargets: true のため BP-10000 対象選択(oppSp)が出たら選ぶ
        if (state.pendingChoice?.kind === "target") {
            mustAct(state, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId }, "BS45-051 BP-10000対象選択")
        }
        // Q7371: magicNegate の確認も出ずそのまま解決、ライフ1コアで召喚する確認が出る
        assert(state.pendingChoice !== null, "BS45-051 e3 (G45-11): ライフ1コアで召喚する確認が出る")
        answerChoice(state, "p1", (o) => o.includes("召喚") || o.includes("はい"))
        for (let i = 0; i < 6 && state.pendingChoice; i++) {
            answerChoice(state, state.pendingChoice.pid, (o) => o.includes("コア1個") || o.includes("召喚") || o.includes("はい"))
        }
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppSp.instanceId), "BS45-051 e2/e3: マジック無効を無視してBP0デッキ下")
        assert(state.players.p2.deck[state.players.p2.deck.length - 1] === TENREI_COST4 && state.players.p2.deck.length === p2DeckBefore + 1, "BS45-051 e3: 対象はデッキの下へ（magicNegateの3枚破棄も起きていない）")
        assert(state.players.p1.life === lifeBefore - 1, "BS45-051 e3: ライフ-1")
        assert(state.players.p1.field.spirits.some((s) => s.cardId === C_051), "BS45-051 e3: トラッシュに置かず召喚された")
        assert(!state.players.p1.trashCards.includes(C_051), "BS45-051 e3: トラッシュに行っていない")

        // e4: Lv2お互いのアタックステップでコスト6として実際の kourin 操作ができる
        const ram = state.players.p1.field.spirits.find((s) => s.cardId === C_051)
        if (ram) {
            state.players.p1.hand.push(KOURIN_COST6) // 《煌臨：コスト6以上》
            state.priorityPlayer = "p1"
            ram.cores = 1
            refreshLevelAsOverrides(state)
            const errLv1 = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ram.instanceId })
            assert(errLv1 !== null, "BS45-051 e4: Lv1ではコスト6扱いでないため煌臨拒否")
            ram.cores = 2
            refreshLevelAsOverrides(state)
            mustAct(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ram.instanceId }, "BS45-051 e4 Lv2コスト6煌臨")
            assert(ram.cardId === KOURIN_COST6 && (ram.kourinOrigins?.includes(C_051) ?? false), "BS45-051 e4: Lv2アタックステップでコスト6として実際に煌臨した")
        }
    }
    {
        // 場面2-2 (BS45-051-e2 Q7373 revealed & Q7374 kourinOrigin)
        const state = setup("p2038-051-zones")
        // Q7373: 相手が自分のデッキをオープンし、残りをデッキ下に戻すときラムディエルはトラッシュへ
        state.players.p1.deck.unshift(C_051, VANILLA_RED)
        resolveAction(state, "p2", null, {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", count: 2, from: "opponentDeck" },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "spirit" } },
                { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
            ],
        }, undefined, ["blue"], "magic")
        assert(!state.players.p2.hand.includes(C_051), "BS45-051 Q7373: 相手はオープンしたラムディエルを選べない")
        assert(state.players.p1.trashCards.includes(C_051), "BS45-051 Q7373: 相手によるrevealRestでトラッシュへ置かれる")

        // Q7374: 相手の効果で煌臨スピリットが手札に戻るとき、煌臨元のラムディエルは手札でなくトラッシュへ
        const host = putSpirit(state, "p1", KOURIN_RED, 2)
        host.kourinOrigins = [C_051]
        state.players.p1.trashCards = []
        resolveAction(state, "p2", null, { type: "return", to: "hand", count: 1 }, host.instanceId, ["white"], "magic")
        assert(state.players.p1.hand.includes(KOURIN_RED), "ホストは手札へ戻る")
        assert(!state.players.p1.hand.includes(C_051) && state.players.p1.trashCards.includes(C_051), "BS45-051 Q7374: 煌臨元ラムディエルはトラッシュへ")
    }

    // =========================================================================
    // 3. BS45-055 エジットの天使モニファーエル（e1: G45-12 burst.allowFromHand）
    // =========================================================================
    console.log("=== 3. BS45-055 ===")
    {
        // 場面3-1 (BS45-055-e1): トラッシュ黄1色なし→不発、あり→手札からバースト発動→召喚、同ターン2枚目→不発
        const state = setup("p2038-055", true)
        state.players.p1.hand.push(C_055, C_055)
        // トラッシュに黄1色が無い → 手札から発動できない
        resolveAction(state, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
        assert(state.pendingChoice === null, "BS45-055: トラッシュに黄1色無ければ手札バースト確認が出ない")

        // トラッシュに黄1色あり → 手札から発動できる
        state.players.p1.trashCards.push(VANILLA_YELLOW)
        const lifeBefore = state.players.p1.life
        resolveAction(state, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
        assert(state.pendingChoice !== null, "BS45-055: トラッシュに黄1色あれば手札バースト確認が出る")
        answerChoice(state, "p1", (o) => o.includes("発動する") || o.includes("モニファーエル"))
        // バーストから召喚時のコア配置選択が出たら選ぶ、最後の setBurstFromHand（ask:true）は断る
        for (let i = 0; i < 6 && state.pendingChoice; i++) {
            const opts = state.pendingChoice.options ?? []
            if (opts.some((o) => o.includes("コア1個"))) {
                answerChoice(state, state.pendingChoice.pid, (o) => o.includes("コア1個"))
            } else {
                answerChoice(state, state.pendingChoice.pid, (o) => o.includes("セットしない") || o.includes("いいえ") || o.includes("しない"))
            }
        }
        assert(state.players.p1.life === lifeBefore, "BS45-055: -1のあとボイドから+1で元に戻る")
        assert(state.players.p1.field.spirits.some((s) => s.cardId === C_055), "BS45-055: バーストから召喚された")
        assert(state.players.p1.burst === C_055, "BS45-055: 手札のバーストカード1枚をセットした")

        // 同ターン2枚目の手札モニファーエルは oncePerTurnByName で発動できない（セットバーストを外し手札に置いて確認）
        state.players.p1.burst = null
        state.players.p1.hand.push(C_055)
        resolveAction(state, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
        assert(state.pendingChoice === null, "BS45-055: 同ターン2枚目は手札から発動できない（oncePerTurnByName）")
    }

    // =========================================================================
    // 4. BS45-CP02 一番星のレイ（e1 + e1-grant: G45-25 grantEntry all:true / e2）
    // =========================================================================
    console.log("=== 4. BS45-CP02 ===")
    {
        // 場面4-1 (BS45-CP02-e2 / e1 / e1-grant)
        const state = setup("p2038-cp02")
        const rei = putNexus(state, "p1", C_CP02, 3) // Lv2
        const ult1 = putSpirit(state, "p1", ULT_UTRIGGER, 3) // Lv4 (Uトリガー1)
        const ult2 = putSpirit(state, "p1", ULT_UTRIGGER, 3) // Lv4
        // e2: スタートステップでデッキ上3枚オープン→アルティメット1枚手札、残りトラッシュ
        state.players.p1.deck.unshift(ULT_UTRIGGER, VANILLA_RED, VANILLA_RED)
        runTurnStart(state)
        assert(state.players.p1.hand.includes(ULT_UTRIGGER), "BS45-CP02 e2: アルティメットを手札へ")
        assert(state.players.p1.trashCards.length >= 2, "BS45-CP02 e2: 残り2枚はトラッシュへ")

        // e1: 自分のアタックステップ開始時にコア3個ボイド→全アルティメットにUトリガーヒット時ターン1回ライフ1削り付与
        state.phase = "main"
        mustAct(state, "p1", { type: "nextPhase" }, "BS45-CP02 attack移行")
        assert(rei.cores === 0, "BS45-CP02 e1: コア3個をボイドへ")

        // ult1 の1回目のアタック（p2デッキトップはコスト1 → コスト5のult1でUトリガーヒット！）
        state.players.p2.deck.unshift(VANILLA_RED, VANILLA_RED, VANILLA_RED)
        const p2Life0 = state.players.p2.life
        mustAct(state, "p1", { type: "attack", instanceId: ult1.instanceId }, "ult1 アタック1")
        assert(state.players.p2.life === p2Life0 - 1, "BS45-CP02 e1: ult1 1回目Uトリガーヒットで相手ライフ-1")

        // バトルを終わらせて ult1 を回復し、同ターン2回目のUトリガーヒット → ターン1回なので削れない
        state.battle = null
        state.isFlashTiming = false
        ult1.isRested = false
        mustAct(state, "p1", { type: "attack", instanceId: ult1.instanceId }, "ult1 アタック2")
        assert(state.players.p2.life === p2Life0 - 1, "BS45-CP02 e1: 同個体2回目のUトリガーヒットでは削れない")

        // ult2 の1回目のUトリガーヒット → 別個体なので削れる！
        state.battle = null
        state.isFlashTiming = false
        mustAct(state, "p1", { type: "attack", instanceId: ult2.instanceId }, "ult2 アタック")
        assert(state.players.p2.life === p2Life0 - 2, "BS45-CP02 e1: 2体目のアルティメットでは1回削れる")
    }

    // =========================================================================
    // 5. BS45-RV005 獣童パンザー（e1 2モード + e2 スピリットソウル：青）
    // =========================================================================
    console.log("=== 5. BS45-RV005 ===")
    {
        // 場面5-1 (BS45-RV005-e1 Mode2 + BS45-RV005-e2 実召喚軽減)
        const state = setup("p2038-rv005", true)
        state.players.p1.deck.unshift(ULT_UTRIGGER, GW_BLUE, VANILLA_RED, VANILLA_RED)
        state.players.p1.hand.push(C_RV005)
        mustAct(state, "p1", { type: "summon", handIndex: 0 }, "BS45-RV005 召喚")
        // 任意確認 → 発動する → モード選択 → 1コスト支払って青1色創界神 → pay確認 → 残りデッキ下順
        answerChoice(state, "p1", (o) => o.includes("発動する") || o.includes("発揮") || o.includes("はい"))
        for (let i = 0; i < 8 && state.pendingChoice; i++) {
            answerChoice(state, state.pendingChoice.pid, (o) => o.includes("創界神") || o.includes("発動する") || o.includes("支払う") || o.includes("はい"))
        }
        assert(state.players.p1.hand.includes(GW_BLUE), "BS45-RV005 e1: 1コスト支払って青1色創界神を手札へ")
        assert(!state.players.p1.hand.includes(ULT_UTRIGGER), "BS45-RV005 e1: アルティメットは手札に加えずデッキ下へ")

        // e2: 【スピリットソウル：青】アルティメット召喚時のみ青シンボル+1（実召喚でコア支払いを確認）
        const costUltWith = effectiveCost(state, "p1", getCard(C_X06))
        state.players.p1.trashCores = 0
        state.players.p1.hand = [C_X06] // 召喚条件：青スピリット1体以上（パンザーが満たす）、コスト8・青軽減2・神軽減1 → 8-2=6
        mustAct(state, "p1", { type: "summon", handIndex: 0 }, "BS45-RV005 e2 アルティメット実召喚")
        assert(state.players.p1.trashCores === costUltWith && costUltWith === 6, `BS45-RV005 e2: スピリットソウル青で青2軽減してコスト6召喚 (paid ${state.players.p1.trashCores}, cost ${costUltWith})`)
    }
    {
        // 場面5-2 (BS45-RV005-e1 Mode1): 系統「新生」を持つアルティメットを手札へ
        const state = setup("p2038-rv005-m1", true)
        state.players.p1.deck.unshift(ULT_SHINSEI, GW_BLUE, VANILLA_RED, VANILLA_RED) // BS24-058 は「新生」を持つアルティメット
        state.players.p1.hand.push(C_RV005)
        mustAct(state, "p1", { type: "summon", handIndex: 0 }, "BS45-RV005 召喚(Mode1)")
        answerChoice(state, "p1", (o) => o.includes("発動する") || o.includes("発揮") || o.includes("はい"))
        for (let i = 0; i < 8 && state.pendingChoice; i++) {
            answerChoice(state, state.pendingChoice.pid, (o) => o.includes("アルティメット") || o.includes("はい"))
        }
        assert(state.players.p1.hand.includes(ULT_SHINSEI), "BS45-RV005 e1 Mode1: 新生アルティメットを手札へ")
    }

    // =========================================================================
    // 6. BS45-X01 龍星の射手リュキオース（e1 / e2: G45-26 pierce:"all" / e3: G45-27 fireEffect.effectId）
    // =========================================================================
    console.log("=== 6. BS45-X01 ===")
    {
        // 場面6-1 (BS45-X01-e1 / e2 / e3)
        const state = setup("p2038-x01")
        const gwRed = putNexus(state, "p1", GW_RED, 0)
        const gwMulti = putNexus(state, "p1", GW_MULTI, 0) // 6色なので対象外
        state.players.p2.burst = VANILLA_RED // BS28-028 の indestructible を有効にする
        const indest = putSpirit(state, "p2", INDEST_BURST, 1) // 破壊されない
        const big = putSpirit(state, "p2", BP21000_SPIRIT, 5) // BP21000（対象外）
        state.players.p1.hand.push(C_X01, C_X01)
        mustAct(state, "p1", { type: "summon", handIndex: 0 }, "BS45-X01 召喚1")
        // アポローン自身の神託+1とBS45-X01-e1の+3で計4コア（6色ロロは神託+1のみで+3されない）
        const gwRedAfter1 = gwRed.cores
        const gwMultiAfter1 = gwMulti.cores
        assert(gwRedAfter1 === 4 && gwMultiAfter1 <= 1, `BS45-X01 e1: 赤1色創界神のみ+3コア (red=${gwRedAfter1}, multi=${gwMultiAfter1})`)
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === indest.instanceId), "BS45-X01 e2: 破壊されないを貫通破壊")
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === big.instanceId), "BS45-X01 e2: BP21000は破壊されない")

        // e1 oncePerGameByName: 2体目召喚では赤創界神に+3は乗らない（神託+1のみ→計5）
        mustAct(state, "p1", { type: "summon", handIndex: 0 }, "BS45-X01 召喚2")
        assert(gwRed.cores === gwRedAfter1 + 1, `BS45-X01 e1: ゲームに1回同名のため2体目では+3されない (red=${gwRed.cores})`)

        // e3: Lv3アタック時に【龍射撃】(BS45-X01-e2)だけを再発揮し、【超重装甲：赤】も貫通破壊（e1は再発揮しない）
        const state2 = setup("p2038-x01-e3")
        const gwRed2 = putNexus(state2, "p1", GW_RED, 0)
        const x01Lv3 = putSpirit(state2, "p1", C_X01, 4) // Lv3（召喚していないので e1 は未使用）
        const sh = putSpirit(state2, "p2", SUPER_HEAVY_RED, 1) // 【超重装甲：赤】BP12000
        state2.phase = "attack"
        mustAct(state2, "p1", { type: "attack", instanceId: x01Lv3.instanceId }, "BS45-X01 Lv3アタック")
        assert(!state2.players.p2.field.spirits.some((s) => s.instanceId === sh.instanceId), "BS45-X01 e3: Lv3アタック時に【龍射撃】を再発揮して超重装甲も貫通破壊")
        assert(gwRed2.cores === 0, "BS45-X01 e3: e1（創界神+3コア）は再発揮されない（effectId限定）")
    }

    // =========================================================================
    // 7. BS45-X02 魔界神デスフェルミオン（e1: G45-28 / e2+e3: G45-29 / e4: G45-30）
    // =========================================================================
    console.log("=== 7. BS45-X02 ===")
    {
        // 場面7-1 (BS45-X02-e1 / e2 / e3 / e4)
        const state = setup("p2038-x02")
        putSpirit(state, "p1", MAKAI_SHOGUN, 1) // 魔界七将（元シンボル1）
        // G45-28: デスフェルミオン召喚時は魔界七将に紫+1 → 軽減2でコスト 9-2=7
        const costX02 = effectiveCost(state, "p1", getCard(C_X02))
        assert(costX02 === 7, `BS45-X02 e1: 魔界七将が紫2軽減になる (got ${costX02})`)
        const costOther = effectiveCost(state, "p1", getCard(MAKAI_SHOGUN))
        assert(costOther === getCard(MAKAI_SHOGUN).cost - 1, "BS45-X02 e1: 他カードの召喚時は増えない")

        // e1 実召喚 + e2: 召喚時にコスト7支払い＋自身無色化＋相手1体のLvコスト+3
        const oppTarget = putSpirit(state, "p2", TENREI_COST4, 4) // Lv1維持1コア → +3で4コア必要、+6で7コア必要→消滅
        state.players.p1.trashCores = 0
        state.players.p1.hand.push(C_X02)
        mustAct(state, "p1", { type: "summon", handIndex: 0 }, "BS45-X02 実召喚")
        assert(state.players.p1.trashCores === 7, `BS45-X02 e1: 実召喚の支払いコストが7 (paid ${state.players.p1.trashCores})`)
        const x02 = state.players.p1.field.spirits.find((s) => s.cardId === C_X02)!
        assert(x02.colorless === true && !instHasColor(x02, "purple"), "BS45-X02 e2: 自身が無色化")
        assert(oppTarget.levelCostOpponentMinBonusContinuous === 3, "BS45-X02 e2: Lvコスト+3")

        // e3: アタック時にもう一度+3 → 累積+6で4コアの相手スピリットが消滅！
        x02.cores = 3 // Lv2
        const oppGw = putNexus(state, "p2", GW_RED, 2) // 相手創界神（e4でコアをボイドへ）
        refreshLevelAsOverrides(state)
        state.phase = "attack"
        const juki = putSpirit(state, "p1", JUKI_SPIRIT, 1)
        mustAct(state, "p1", { type: "attack", instanceId: x02.instanceId }, "BS45-X02 アタック")
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppTarget.instanceId), "BS45-X02 e3: Lvコスト+3累積+6で維持コア不足消滅")

        // e4 (G45-30): 呪鬼スピリットのアタック時に相手の創界神ネクサスのコア1個をボイドに置ける
        state.battle = null
        state.isFlashTiming = false
        const coresBefore = oppGw.cores
        mustAct(state, "p1", { type: "attack", instanceId: juki.instanceId }, "呪鬼アタック")
        assert(oppGw.cores === coresBefore - 1, "BS45-X02 e4: 相手の創界神のコア1個をボイドへ")
    }

    // =========================================================================
    // 8. BS45-X03 七大英雄獣 光速神王オデュッセイバー（e1 / e2: G45-31+32 / e3: G45-33）
    // =========================================================================
    console.log("=== 8. BS45-X03 ===")
    {
        // 場面8-1 (BS45-X03-e1 / e2 / e3)
        const state = setup("p2038-x03")
        // e1: 手札自身耐性（相手のハンデスで破棄されない）
        state.players.p1.hand.push(C_X03)
        resolveAction(state, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["purple"], "magic")
        assert(state.players.p1.hand.includes(C_X03), "BS45-X03 e1: 手札の自身は相手効果で破棄されない")

        // e2+e3: アタック時 相手2体を手元に置く＋【界放：1】で次の自分スタートステップまで相手手元使用不可＋相手手元2枚につき緑シンボル+1
        const x03 = putSpirit(state, "p1", C_X03, 3) // Lv2
        const gwGreen = putNexus(state, "p1", GW_MULTI, 2) // 緑含む創界神
        putSpirit(state, "p2", TEGAMOTO_SYM, 1) // 青の手元シンボル持ち
        putSpirit(state, "p2", VANILLA_RED, 1)
        state.players.p2.tegamoto.push(ARTEMIC_SHIELD, VANILLA_YELLOW) // 元から2枚 → +2枚で計4枚
        state.phase = "attack"
        mustAct(state, "p1", { type: "attack", instanceId: x03.instanceId }, "BS45-X03 アタック")
        assert(state.players.p2.field.spirits.length === 0, "BS45-X03 e2 (G45-31): 相手2体が手元に置かれた")
        assert(state.players.p2.tegamoto.length === 4, "BS45-X03 e2: 相手の手元が4枚になった")
        assert(gwGreen.cores === 1 && x03.cores === 4, "BS45-X03 e2: 【界放：1】でコア移動")
        // e3 (G45-33): 相手手元4枚 → 4/2 = +2緑シンボル → 元1+2=3シンボル
        assert(countSymbols(state.players.p1, ["green"]) >= 3, "BS45-X03 e3: 相手手元4枚で緑シンボル+2")
        // G45-32: 相手は手元のカードを使えず、手元シンボルも発揮されない
        const tegOpts = tegamotoUsageOptions(state, "p2", 0)
        assert(tegOpts.every((o) => !o.usable), "BS45-X03 e2 (G45-32): 相手の手元マジックは使用不可")
        assert(countSymbols(state.players.p2, ["blue"]) === 0, "BS45-X03 e2 (G45-32): 手元シンボルも無効")
        const badCast = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash", fromTegamoto: true })
        assert(badCast !== null, "BS45-X03 e2 (G45-32): サーバー側も手元マジック使用を拒否")

        // 次の自分のスタートステップで解除される
        state.battle = null
        state.isFlashTiming = false
        runTurnStart(state)
        assert(countSymbols(state.players.p2, ["blue"]) === 1, "BS45-X03 e2: 次の自分スタートステップで手元禁止が解除")
    }

    // =========================================================================
    // 9. BS45-X06 砂海嵐神タイフォーム（e1: G45-34 / e2: Q19496 Lv3降格・場離れ）
    // =========================================================================
    console.log("=== 9. BS45-X06 ===")
    {
        // 場面9-1 (BS45-X06-e1 / e2 + Q19496 Lv3降格)
        const state = setup("p2038-x06-a")
        putSpirit(state, "p2", NO_DECK_MILL, 1) // デッキ破棄不可（G45-34は破棄でないため貫通する）
        const gwBlue = putNexus(state, "p1", GW_BLUE, 4)
        const x06 = putSpirit(state, "p1", C_X06, 3) // Lv4
        const c3 = putSpirit(state, "p2", COST3_BLUE, 1) // コスト3（破壊対象）
        const c4 = putSpirit(state, "p2", TENREI_COST4, 1) // コスト4（対象外）
        state.players.p2.deck.unshift(COST3_BLUE, VANILLA_RED, VANILLA_RED) // コスト3含む → 回復
        state.phase = "attack"
        mustAct(state, "p1", { type: "attack", instanceId: x06.instanceId }, "BS45-X06 アタック")
        assert(state.players.p2.trashCards.includes(COST3_BLUE), "BS45-X06 e1 (G45-34): デッキ破棄不可を貫通して3枚トラッシュ置き")
        assert(!x06.isRested, "BS45-X06 e1: コスト3が置かれたので回復")
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === c3.instanceId), "BS45-X06 e2: コスト3スピリット破壊")
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === c4.instanceId), "BS45-X06 e2: コスト4スピリットは対象外")
        assert(gwBlue.cores === 2 && x06.cores === 5, "BS45-X06 e2: 【界放：2】でコア2個移動")

        // 相手が効果でアタックステップを終了しようとしても終了できない
        state.players.p2.hand.push(ARTEMIC_SHIELD, ARTEMIC_SHIELD)
        state.priorityPlayer = "p2"
        mustAct(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "アルテミックシールド1")
        assert(state.phase === "attack" && !state.endAttackStepAfterBattle, "BS45-X06 e2: Lv4のタイフォームが場にいる間はアタックステップ終了できない")

        // Q19496: タイフォームがLv3に下がったら相手は効果でアタックステップを終了できる
        x06.cores = 1 // Lv3
        refreshLevelAsOverrides(state)
        state.priorityPlayer = "p2"
        mustAct(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "アルテミックシールド2")
        assert(state.endAttackStepAfterBattle === true || state.phase !== "attack", "BS45-X06 Q19496: Lv3に下がった後はアタックステップ終了できる")
    }
    {
        // 場面9-2 (Q19496 場離れ + e1コスト3/6無し非回復)
        const state = setup("p2038-x06-b")
        putNexus(state, "p1", GW_BLUE, 4)
        const x06 = putSpirit(state, "p1", C_X06, 3) // Lv4
        state.players.p2.deck.unshift(VANILLA_RED, VANILLA_RED, VANILLA_RED) // コスト3/6なし → 疲労のまま
        state.phase = "attack"
        mustAct(state, "p1", { type: "attack", instanceId: x06.instanceId }, "BS45-X06 アタック(非回復)")
        assert(x06.isRested, "BS45-X06 e1: コスト3/6が無ければ回復しない")
        // タイフォームを場から離す
        state.players.p1.field.ultimates = []
        refreshLevelAsOverrides(state)
        state.players.p2.hand.push(ARTEMIC_SHIELD)
        state.priorityPlayer = "p2"
        mustAct(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "アルテミックシールド(場離れ後)")
        assert(state.endAttackStepAfterBattle === true || state.phase !== "attack", "BS45-X06 Q19496: 場を離れた後はアタックステップ終了できる")
    }

    // =========================================================================
    // 10. BS45-X08 創界神イシス（e1 / e2 / e3: G45-36 lifeLossSourceFilter + oncePerTurnPerSubject + uniqueByName）
    // =========================================================================
    console.log("=== 10. BS45-X08 ===")
    {
        // 場面10-1 (BS45-X08-e1 / e2 / e3)
        const state = setup("p2038-x08")
        const isis1 = putNexus(state, "p1", C_X08, 5) // Lv2
        putNexus(state, "p1", C_X08, 5) // 2枚目（uniqueByName で重複しない）
        // e1: 黄/究極シンボルとして扱う
        assert(countSymbols(state.players.p1, ["yellow"]) >= 2, "BS45-X08 e1: 黄シンボルとして扱う")
        assert(countSymbols(state.players.p1, ["ultimate"]) >= 2, "BS45-X08 e1: 究極シンボルとして扱う")

        // e3 (G45-36): 自分のアタックステップに天霊スピリットの効果で自分ライフ減少 → 相手ライフ1削り（重複なし、同個体2回目は不発、2体目は発火、非天霊は不発）
        state.phase = "attack"
        const tenrei1 = putSpirit(state, "p1", TENREI_COST4, 1) // 天霊
        const tenrei2 = putSpirit(state, "p1", TENREI_COST4, 1) // 天霊2体目
        const plain = putSpirit(state, "p1", VANILLA_RED, 1) // 非天霊
        const p2Life0 = state.players.p2.life

        resolveAction(state, "p1", tenrei1, { type: "removeCores", side: "own", from: ["life"], to: "reserve", target: "spread", count: 1, lifeAsEffect: true }, undefined, ["yellow"], "spirit")
        assert(state.players.p2.life === p2Life0 - 1, "BS45-X08 e3: 天霊1体目の自傷で相手ライフ-1（uniqueByNameで重複しない）")

        resolveAction(state, "p1", tenrei1, { type: "removeCores", side: "own", from: ["life"], to: "reserve", target: "spread", count: 1, lifeAsEffect: true }, undefined, ["yellow"], "spirit")
        assert(state.players.p2.life === p2Life0 - 1, "BS45-X08 e3: 同じ天霊の2回目は oncePerTurnPerSubject で不発")

        resolveAction(state, "p1", tenrei2, { type: "removeCores", side: "own", from: ["life"], to: "reserve", target: "spread", count: 1, lifeAsEffect: true }, undefined, ["yellow"], "spirit")
        assert(state.players.p2.life === p2Life0 - 2, "BS45-X08 e3: 2体目の天霊は発火して相手ライフ-1")

        resolveAction(state, "p1", plain, { type: "removeCores", side: "own", from: ["life"], to: "reserve", target: "spread", count: 1, lifeAsEffect: true }, undefined, ["red"], "spirit")
        assert(state.players.p2.life === p2Life0 - 2, "BS45-X08 e3: 非天霊スピリットの自傷では不発")

        // e2: 【神技：3】フラッシュでボイドからライフ+1（ターン1回）
        mustAct(state, "p1", { type: "attack", instanceId: plain.instanceId }, "BS45-X08 フラッシュ用アタック")
        mustAct(state, "p2", { type: "pass" }, "BS45-X08 相手パス")
        const p1LifeBefore = state.players.p1.life
        mustAct(state, "p1", { type: "activateAbility", instanceId: isis1.instanceId, effectId: "BS45-X08-e2" }, "BS45-X08 e2 神技")
        assert(state.players.p1.life === p1LifeBefore + 1 && isis1.cores === 2, "BS45-X08 e2: コア3個ボイドでライフ+1")
    }

    // =========================================================================
    // 11. BS45-XX02 創界神アレックス（e1 / e2 / e3: G45-37 effectDrawCap side:"both"）
    // =========================================================================
    console.log("=== 11. BS45-XX02 ===")
    {
        // 場面11-1 (BS45-XX02-e1 / e2 / e3)
        const state = setup("p2038-xx02")
        const alex = putNexus(state, "p1", C_XX02, 2) // Lv2
        // e1: 6色シンボルとして扱う
        assert(countSymbols(state.players.p1, ["red"]) >= 1 && countSymbols(state.players.p1, ["blue"]) >= 1, "BS45-XX02 e1: 6色シンボルとして扱う")

        // e3 (G45-37): Lv2でお互いの効果ドローが1枚上限
        const p1Hand0 = state.players.p1.hand.length
        const p2Hand0 = state.players.p2.hand.length
        resolveAction(state, "p1", null, { type: "draw", count: 3 }, undefined, ["blue"], "magic")
        resolveAction(state, "p2", null, { type: "draw", count: 3 }, undefined, ["blue"], "magic")
        assert(state.players.p1.hand.length === p1Hand0 + 1, "BS45-XX02 e3: 自分の効果ドローも1枚上限")
        assert(state.players.p2.hand.length === p2Hand0 + 1, "BS45-XX02 e3: 相手の効果ドローも1枚上限")

        // e2: 【神技：2】フラッシュでコア2個ボイド＋手札1枚を《煌臨》スピリットの下に追加→そのスピリット回復
        state.phase = "attack"
        const kourinSp = putSpirit(state, "p1", KOURIN_RED, 1)
        const attacker = putSpirit(state, "p1", VANILLA_RED, 1)
        kourinSp.isRested = true
        state.players.p1.hand.push(VANILLA_RED)
        mustAct(state, "p1", { type: "attack", instanceId: attacker.instanceId }, "BS45-XX02 フラッシュ用アタック")
        mustAct(state, "p2", { type: "pass" }, "BS45-XX02 相手パス")
        mustAct(state, "p1", { type: "activateAbility", instanceId: alex.instanceId, effectId: "BS45-XX02-e2" }, "BS45-XX02 e2 神技")
        assert(alex.cores === 0, "BS45-XX02 e2: アレックスのコア2個をボイドへ")
        assert((kourinSp.kourinOrigins?.length ?? 0) === 1, "BS45-XX02 e2: 手札1枚が煌臨元に追加された")
        assert(!kourinSp.isRested, "BS45-XX02 e2: 追加先のスピリットが回復した")

        // 非発動: コア0（Lv1）になったので効果ドロー上限は解除され3枚引ける
        const p1Hand1 = state.players.p1.hand.length
        resolveAction(state, "p1", null, { type: "draw", count: 3 }, undefined, ["blue"], "magic")
        assert(state.players.p1.hand.length === p1Hand1 + 3, "BS45-XX02 e3: Lv1ではドロー上限解除")
    }

    console.log("smoke part2038 (BS45-u13 11枚) 通過 ✅")
}

run()
