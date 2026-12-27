// smoke パート2102（CB06-041 除外選択 / CB06-068 仮面ライダーグリスブリザード / CB08-066 / CB06-074 ゲームエリア）
// 設計参照: docs/design/CB06_PLAN.md / docs/design/CB06_QA.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    handleAction,
    resolveAction,
    summary,
} from "./helpers"
import type { GameState } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveBp } from "../../shared/rules/bp"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"

const GEMDEUS = "CB06-041"
const GREASE_BLIZZARD = "CB06-068"
const GAME_AREA = "CB06-074"
const OOO_TATOBA = "CB08-066"

// テスト用ダミーカード
const D_SP_A = "ZTEST2102-SP-A"
const D_SP_B = "ZTEST2102-SP-B"
const D_MAGIC = "ZTEST2102-MAGIC"
const D_COST4 = "ZTEST2102-C4"
const D_COST5 = "ZTEST2102-C5"
const D_COST7 = "ZTEST2102-C7"
const D_COST3 = "ZTEST2102-C3"
const D_GREASE_ORIGIN = "ZTEST2102-GREASE"
const D_KOURIN_NEXT = "ZTEST2102-KOURIN-NEXT"
const D_ULT = "ZTEST2102-ULT"
const D_IMMUNE_HOST = "ZTEST2102-IMMUNE"
const D_GAMER_SP = "ZTEST2102-GAMER"
const D_GAMER_CHANGE = "ZTEST2102-GAMER-CHG"
const D_GAMER_KOURIN = "ZTEST2102-GAMER-KOURIN"
const D_OTHER_KOURIN = "ZTEST2102-OTHER-KOURIN"

function registerDummies(): void {
    const mkSpirit = (
        cardId: string,
        name: string,
        overrides: {
            colors?: CardData["colors"]
            cost?: number
            reduction?: CardData["reduction"]
            family?: string[]
            levels?: CardData["levels"]
            symbol?: CardData["symbol"]
            flash?: boolean
            effects?: CardData["effects"]
        } = {},
    ): CardData => ({
        cardId,
        name,
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...overrides,
    })
    CARD_DB.set(D_SP_A, mkSpirit(D_SP_A, "テストスピリットA", { cost: 2 }))
    CARD_DB.set(D_SP_B, mkSpirit(D_SP_B, "テストスピリットB", { cost: 2 }))
    CARD_DB.set(D_MAGIC, {
        cardId: D_MAGIC,
        name: "テストマジック",
        type: "magic",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(D_COST3, mkSpirit(D_COST3, "テストC3", { cost: 3 }))
    CARD_DB.set(D_COST4, mkSpirit(D_COST4, "テストC4", { cost: 4 }))
    CARD_DB.set(D_COST5, mkSpirit(D_COST5, "テストC5", { cost: 5 }))
    CARD_DB.set(D_COST7, mkSpirit(D_COST7, "テストC7", { cost: 7, levels: [{ level: 1, cores: 1, bp: 7000 }] }))
    CARD_DB.set(D_GREASE_ORIGIN, mkSpirit(D_GREASE_ORIGIN, "仮面ライダーグリス", { cost: 5 }))
    CARD_DB.set(D_KOURIN_NEXT, mkSpirit(D_KOURIN_NEXT, "テスト次煌臨", {
        cost: 7,
        effects: [{
            id: `${D_KOURIN_NEXT}-e1`,
            kind: "kourin",
            levels: null,
            kourinKind: "normal",
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 4 } },
            window: { phase: "attack", turn: "both", timing: "flash" },
            from: ["hand"],
        }],
    }))
    CARD_DB.set(D_ULT, {
        cardId: D_ULT,
        name: "テストアルティメット",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(D_IMMUNE_HOST, mkSpirit(D_IMMUNE_HOST, "テスト耐性ホスト", {
        cost: 5,
        effects: [{
            id: `${D_IMMUNE_HOST}-e1`,
            kind: "constraint",
            levels: [1],
            constraint: {
                type: "immuneToEffects",
                from: "opponent",
                against: ["spirit"],
            },
        }],
    }))
    CARD_DB.set(D_GAMER_SP, mkSpirit(D_GAMER_SP, "テストゲーマーLv1", { cost: 3, levels: [{ level: 1, cores: 1, bp: 4000 }] }))
    CARD_DB.set(D_GAMER_CHANGE, mkSpirit(D_GAMER_CHANGE, "テストゲーマーチェンジ", {
        cost: 4,
        flash: true,
        effects: [{
            id: `${D_GAMER_CHANGE}-e1`,
            kind: "handActivated",
            keyword: "change",
            timing: "flash",
            cost: { pay: 2, reduction: [] },
            asSpiritEffect: true,
            action: {
                type: "change",
                then: { type: "noop" },
                swap: { filter: { family: "仮面" }, state: "refreshed" },
            },
        }],
    }))
    CARD_DB.set(D_GAMER_KOURIN, mkSpirit(D_GAMER_KOURIN, "テストゲーマー煌臨", {
        cost: 6,
        effects: [{
            id: `${D_GAMER_KOURIN}-e1`,
            kind: "kourin",
            levels: null,
            kourinKind: "normal",
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 5 } },
            window: { phase: "attack", turn: "both", timing: "flash" },
            from: ["hand"],
        }],
    }))
    CARD_DB.set(D_OTHER_KOURIN, mkSpirit(D_OTHER_KOURIN, "テスト別煌臨", {
        cost: 6,
        effects: [{
            id: `${D_OTHER_KOURIN}-e1`,
            kind: "kourin",
            levels: null,
            kourinKind: "normal",
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 5 } },
            window: { phase: "attack", turn: "both", timing: "flash" },
            from: ["hand"],
        }],
    }))
}

function baseState(): GameState {
    const s = createGame("part2102", { p1: "P1", p2: "P2" }, { p1: "white", p2: "white" })
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

function openP1Flash(s: GameState, attackerInstanceId: string): void {
    const err = handleAction(s, "p1", { type: "attack", instanceId: attackerInstanceId })
    assert(err === null, `アタック宣言できるべき: ${err ?? ""}`)
    if (s.isFlashTiming && s.priorityPlayer === "p2") {
        const pErr = handleAction(s, "p2", { type: "pass" })
        assert(pErr === null, `p2 フラッシュパスできるべき: ${pErr ?? ""}`)
    }
}

function finishBattle(s: GameState): void {
    for (let i = 0; i < 12 && s.battle !== null; i++) {
        if (s.isFlashTiming) {
            const err = handleAction(s, s.priorityPlayer, { type: "pass" })
            assert(err === null, `バトル中パス: ${err ?? ""}`)
        } else {
            const err = handleAction(s, "p2", { type: "takeLife" })
            assert(err === null, `ライフ受け: ${err ?? ""}`)
        }
    }
}

registerDummies()

// ============================================================
// 1. CB06-041 ゲムデウスバグスター（除外する13枚の選択＋効果召喚ゲート）
// ============================================================
{
    // 1a. 通常召喚：トラッシュ14枚から持ち主が指定した13枚（末尾の D_SP_B を含む）を除外
    const s = baseState()
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.trashCards = [...Array(13).fill(D_SP_A), D_SP_B]
    const indices = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, extraExcludeTrashIndices: indices })
    assert(err === null, `CB06-041 指定13枚除外で召喚できるべき: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GEMDEUS), "CB06-041 が場に出るべき")
    assert(s.players.p1.excludedCards.length === 13, `除外13枚であるべき: ${s.players.p1.excludedCards.length}`)
    assert(s.players.p1.excludedCards.includes(D_SP_B), "指定した D_SP_B が除外されるべき")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === D_SP_A, "選ばなかった先頭の D_SP_A だけトラッシュに残るべき")
}

{
    // 1b. 通常召喚：不正な extraExcludeTrashIndices（12枚／重複／マジック混入）は拒否される
    const s = baseState()
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.trashCards = [...Array(13).fill(D_SP_A), D_MAGIC]
    const err12 = handleAction(s, "p1", { type: "summon", handIndex: 0, extraExcludeTrashIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] })
    assert(err12 !== null, "12枚指定は拒否されるべき")
    const errDup = handleAction(s, "p1", { type: "summon", handIndex: 0, extraExcludeTrashIndices: [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] })
    assert(errDup !== null, "重複インデックスは拒否されるべき")
    const errMagic = handleAction(s, "p1", { type: "summon", handIndex: 0, extraExcludeTrashIndices: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] })
    assert(errMagic !== null, "スピリット以外のカード指定は拒否されるべき")
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.excludedCards.length === 0, "拒否時は盤面が変わらないべき")
}

{
    // 1c. 通常召喚：トラッシュがちょうど13枚なら指定省略でも召喚できる（AI／自動経路）
    const s = baseState()
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.trashCards = Array(13).fill(D_SP_A)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `ちょうど13枚なら自動召喚できるべき: ${err}`)
    assert(s.players.p1.excludedCards.length === 13 && s.players.p1.trashCards.length === 0, "13枚すべて除外されるべき")
}

{
    // 1d. 効果召喚：トラッシュ12枚しか無いときは召喚できない（Q13349 等）
    const s = baseState()
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.trashCards = Array(12).fill(D_SP_A)
    resolveAction(s, "p1", null, { type: "summon", from: "hand", pick: { cardType: "spirit" } })
    assert(s.players.p1.field.spirits.length === 0, "トラッシュ12枚では効果召喚できないべき")
    assert(s.players.p1.hand.includes(GEMDEUS), "CB06-041 は手札に残るべき")
    assert(s.players.p1.excludedCards.length === 0, "除外は起きないべき")
}

{
    // 1e. 効果召喚（非対話）：トラッシュ13枚あれば効果召喚でき、13枚除外される
    const s = baseState()
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.trashCards = Array(13).fill(D_SP_A)
    resolveAction(s, "p1", null, { type: "summon", from: "hand", pick: { cardType: "spirit" } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GEMDEUS), "13枚あれば効果召喚できるべき")
    assert(s.players.p1.excludedCards.length === 13 && s.players.p1.trashCards.length === 0, "効果召喚でも13枚除外されるべき")
}

{
    // 1f. 効果召喚（対話 interactiveTargets: true）：14枚から持ち主が除外するカードを選べる
    const s = baseState()
    s.interactiveTargets = true
    s.players.p1.hand = [GEMDEUS]
    s.players.p1.trashCards = [...Array(13).fill(D_SP_A), D_SP_B]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", pick: { cardType: "spirit" } })
    // 1枚目：D_SP_B（index 13）を選ぶ
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "trash", "対話効果召喚ではトラッシュ選択待ちになるべき")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 13 }) === null, "1枚目選択が通るべき")
    // 2〜13枚目：index 1〜12 を選ぶ（0を残す）
    for (let idx = 1; idx <= 12; idx++) {
        if (!s.pendingChoice || s.pendingChoice.kind !== "card") break
        assert(s.pendingChoice.cardZone === "trash", `${idx}回目もトラッシュ選択待ちであるべき`)
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx }) === null, `index ${idx} 選択が通るべき`)
    }
    // 置くコア選択待ちが出たら1個置く
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! }) === null, "コア数選択が通るべき")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GEMDEUS), "選択完了後に CB06-041 が召喚されるべき")
    assert(s.players.p1.excludedCards.length === 13 && s.players.p1.excludedCards.includes(D_SP_B), "選んだ D_SP_B を含む13枚が除外されるべき")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === D_SP_A, "残した index 0 の D_SP_A がトラッシュに残るべき")
}

// ============================================================
// 2. CB06-068 仮面ライダーグリスブリザード + CB08-066
// ============================================================
{
    // 2a. コスト4（6以下）に《煌臨》：相手の最高コスト破壊＋エンドステップに自身破壊
    const s = baseState()
    enableSoulCore(s)
    s.phase = "attack"
    s.players.p1.hand = [GREASE_BLIZZARD]
    const host = createInstance(D_COST4, 1, 2)
    const atkDummy = createInstance(D_COST3, 1, 1)
    s.players.p1.field.spirits.push(host, atkDummy)
    const oppLow = createInstance(D_COST3, 1, 1)
    const oppHigh = createInstance(D_COST7, 1, 1)
    s.players.p2.field.spirits.push(oppLow, oppHigh)
    openP1Flash(s, atkDummy.instanceId)
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `CB06-068 煌臨できるべき: ${err}`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "最高コストの相手スピリット(C7)が破壊されるべき")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "低コストの相手スピリット(C3)は残るべき")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "エンドステップ前はまだ場にいるべき")
    finishBattle(s)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップに進めるべき")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "コスト6以下への煌臨なのでエンドステップに破壊されるべき")
}

{
    // 2b. コスト7（6より大）に《煌臨》：エンドステップに破壊されない
    const s = baseState()
    enableSoulCore(s)
    s.phase = "attack"
    s.players.p1.hand = [GREASE_BLIZZARD]
    const host = createInstance(D_COST7, 1, 2)
    const atkDummy = createInstance(D_COST3, 1, 1)
    s.players.p1.field.spirits.push(host, atkDummy)
    openP1Flash(s, atkDummy.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "コスト7への煌臨が通るべき")
    finishBattle(s)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップに進めるべき")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "コスト7への煌臨なのでエンドステップに破壊されないべき")
}

{
    // 2c. Q13403：コスト5に《煌臨》したあとさらに別スピリットを《煌臨》してもエンドステップに破壊される
    const s = baseState()
    enableSoulCore(s)
    s.phase = "attack"
    s.players.p1.hand = [GREASE_BLIZZARD, D_KOURIN_NEXT]
    const host = createInstance(D_COST5, 1, 2)
    const atkDummy = createInstance(D_COST3, 1, 1)
    s.players.p1.field.spirits.push(host, atkDummy)
    openP1Flash(s, atkDummy.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "1回目煌臨が通るべき")
    // 相手パス後にソウルコアをリザーブに戻してさらに煌臨
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    s.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "2回目煌臨が通るべき")
    assert(host.cardId === D_KOURIN_NEXT, "上に重ねたカードに差し替わっているべき")
    finishBattle(s)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップに進めるべき")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "Q13403: さらに煌臨してもエンドステップに破壊されるべき")
}

{
    // 2d. Q13403：アルティメットになっていたらエンドステップに破壊されない
    const s = baseState()
    enableSoulCore(s)
    s.phase = "attack"
    s.players.p1.hand = [GREASE_BLIZZARD]
    const host = createInstance(D_COST5, 1, 2)
    const atkDummy = createInstance(D_COST3, 1, 1)
    s.players.p1.field.spirits.push(host, atkDummy)
    openP1Flash(s, atkDummy.instanceId)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨が通るべき")
    finishBattle(s)
    // 同じ instanceId がアルティメットになった状態を再現
    host.cardId = D_ULT
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== host.instanceId)
    s.players.p1.field.ultimates.push(host)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップに進めるべき")
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === host.instanceId), "Q13403: アルティメットになっていれば破壊されないべき")
}

{
    // 2e. FCB06-17 / Q13407：Lv2アタック時フラッシュ（自分別スピリット／相手スピリット／耐性付き相手スピリット／対話選択）
    // Case 1: 自分の別スピリット下の「グリス」を破棄してブロック不可
    const s1 = baseState()
    s1.phase = "attack"
    const attacker = createInstance(GREASE_BLIZZARD, 1, 2) // Lv2
    const ally = createInstance(D_COST5, 1, 1)
    ally.kourinOrigins = [D_GREASE_ORIGIN]
    const blocker = createInstance(D_COST5, 1, 1)
    s1.players.p1.field.spirits.push(attacker, ally)
    s1.players.p2.field.spirits.push(blocker)
    openP1Flash(s1, attacker.instanceId)
    assert(handleAction(s1, "p1", { type: "activateAbility", instanceId: attacker.instanceId, effectId: "CB06-068-e3" }) === null, "別スピリット下のグリス破棄で起動できるべき")
    assert(s1.players.p1.trashCards.includes(D_GREASE_ORIGIN), "味方別スピリット下のグリスが破棄されるべき")
    assert((ally.kourinOrigins?.length ?? 0) === 0, "味方別スピリットの煌臨元が減るべき")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "パス2")
    const blockErr = handleAction(s1, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(blockErr !== null, "ブロック不可のためブロックは拒否されるべき")

    // Case 2: 相手スピリット下の「グリス」を破棄してブロック不可
    const s2 = baseState()
    s2.phase = "attack"
    const atk2 = createInstance(GREASE_BLIZZARD, 1, 2)
    const oppHost = createInstance(D_COST5, 1, 1)
    oppHost.kourinOrigins = [D_GREASE_ORIGIN]
    s2.players.p1.field.spirits.push(atk2)
    s2.players.p2.field.spirits.push(oppHost)
    openP1Flash(s2, atk2.instanceId)
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: atk2.instanceId, effectId: "CB06-068-e3" }) === null, "相手スピリット下のグリス破棄で起動できるべき")
    assert(s2.players.p2.trashCards.includes(D_GREASE_ORIGIN), "相手スピリット下のグリスが相手のトラッシュへ破棄されるべき")

    // Case 3: 相手スピリットがスピリット効果耐性を持つときは対象にできず起動不可
    const s3 = baseState()
    s3.phase = "attack"
    const atk3 = createInstance(GREASE_BLIZZARD, 1, 2)
    const oppImmune = createInstance(D_IMMUNE_HOST, 1, 1)
    oppImmune.kourinOrigins = [D_GREASE_ORIGIN]
    s3.players.p1.field.spirits.push(atk3)
    s3.players.p2.field.spirits.push(oppImmune)
    openP1Flash(s3, atk3.instanceId)
    const actErr = handleAction(s3, "p1", { type: "activateAbility", instanceId: atk3.instanceId, effectId: "CB06-068-e3" })
    assert(actErr !== null, "Q13407: 対象にできない相手スピリット下の煌臨元しか無いときは起動できないべき")

    // Case 4: 対話モードで自分と相手の両方に候補があるとき、p1（使用者）が相手側を選べる
    const s4 = baseState()
    s4.interactiveTargets = true
    s4.phase = "attack"
    const atk4 = createInstance(GREASE_BLIZZARD, 1, 2)
    atk4.kourinOrigins = [D_GREASE_ORIGIN]
    const oppHost4 = createInstance(D_COST5, 1, 1)
    oppHost4.kourinOrigins = [D_GREASE_ORIGIN]
    s4.players.p1.field.spirits.push(atk4)
    s4.players.p2.field.spirits.push(oppHost4)
    openP1Flash(s4, atk4.instanceId)
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: atk4.instanceId, effectId: "CB06-068-e3" }) === null, "起動4")
    assert(s4.pendingChoice?.kind === "option" && s4.pendingChoice.pid === "p1", "選択者は使用者 p1 であるべき")
    const oppOpt = s4.pendingChoice?.options?.find((o) => o.includes("相手の"))
    assert(oppOpt !== undefined, "相手スピリット下の選択肢が含まれるべき")
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: oppOpt! }) === null, "相手側選択が通るべき")
    assert(s4.players.p2.trashCards.includes(D_GREASE_ORIGIN) && (atk4.kourinOrigins?.length ?? 0) === 1, "相手側だけ破棄され自分側は残るべき")
}

{
    // 2f. CB08-066：エンドステップ自壊（Lv1アタック時でコスト6以下破壊＋エンドステップ破壊）
    const s = baseState()
    s.phase = "attack"
    const ooo = createInstance(OOO_TATOBA, 1, 1) // Lv1（Lv2耐性なし）
    const oppLow = createInstance(D_COST4, 1, 1)
    s.players.p1.field.spirits.push(ooo)
    s.players.p2.field.spirits.push(oppLow)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ooo.instanceId }) === null, "CB08-066 アタックできるべき")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "コスト6以下が破壊されるべき")
    finishBattle(s)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップへ")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId), "CB08-066 がエンドステップに破壊されるべき")
}

// ============================================================
// 3. CB06-074 ゲームエリア
// ============================================================
{
    // 3a. 手札配置：「ゲーマー」召喚でコスト不払い配置
    const s = baseState()
    s.players.p1.hand = [D_GAMER_SP, GAME_AREA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ゲーマー召喚が通るべき")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === GAME_AREA), "CB06-074 がコストを支払わずに配置されるべき")
    assert(!s.players.p1.hand.includes(GAME_AREA), "手札から減っているべき")
}

{
    // 3b. 手札配置：「ゲーマー」を含まないスピリット召喚では配置されない
    const s = baseState()
    s.players.p1.hand = [D_COST3, GAME_AREA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "非ゲーマー召喚が通るべき")
    assert(s.players.p1.field.nexuses.length === 0 && s.players.p1.hand.includes(GAME_AREA), "非ゲーマー召喚では配置されないべき")
}

{
    // 3c. 手札配置：【チェンジ】で手札から「ゲーマー」が入れ替わったときに配置される
    const s = baseState()
    s.phase = "attack"
    const atk = createInstance(D_COST3, 1, 1)
    s.players.p1.field.spirits.push(atk)
    s.players.p1.hand = [D_GAMER_CHANGE, GAME_AREA]
    openP1Flash(s, atk.instanceId)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${D_GAMER_CHANGE}-e1` }) === null, "チェンジ使用できるべき")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_GAMER_CHANGE), "ゲーマーと入れ替わっているべき")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === GAME_AREA), "手札からの入れ替えで CB06-074 が配置されるべき")
}

{
    // 3d. 手札配置（対話モード）：確認（「配置する」）で配置される
    const s = baseState()
    s.interactiveTargets = true
    s.players.p1.hand = [D_GAMER_SP, GAME_AREA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "召喚が通るべき")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0] === "配置する", "配置確認待ちになるべき")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "配置する" }) === null, "配置するを選択")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! }) === null, "置くコア数を選択")
    }
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === GAME_AREA), "対話確認後に配置されるべき")
}

{
    // 3e. Lv1-2 aura：自分の「ゲーマー」のみ BP+2000
    const s = baseState()
    const nex = createInstance(GAME_AREA, 1, 0)
    const gamer = createInstance(D_GAMER_SP, 1, 1)
    const other = createInstance(D_COST3, 1, 1)
    s.players.p1.field.nexuses.push(nex)
    s.players.p1.field.spirits.push(gamer, other)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", gamer) === 6000, `ゲーマーは BP+2000 で 6000 のはず: ${effectiveBp(s, "p1", gamer)}`)
    assert(effectiveBp(s, "p1", other) === 3000, `非ゲーマーは BP 変わらず 3000 のはず: ${effectiveBp(s, "p1", other)}`)
}

{
    // 3f. Lv2 kourinTargetCostAs：アタックステップで「ゲーマー」《煌臨》時のみ自分スピリットすべてのコスト+2
    const s = baseState()
    enableSoulCore(s)
    s.phase = "attack"
    const nex = createInstance(GAME_AREA, 1, 2) // Lv2
    const sp3 = createInstance(D_COST3, 1, 1) // 本来コスト3
    const atk = createInstance(D_COST3, 1, 1)
    s.players.p1.field.nexuses.push(nex)
    s.players.p1.field.spirits.push(sp3, atk)
    s.players.p1.hand = [D_GAMER_KOURIN, D_OTHER_KOURIN]
    refreshLevelAsOverrides(s)
    openP1Flash(s, atk.instanceId)
    // 非ゲーマー煌臨(コスト5以上)にはコスト3スピリットは対象外
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 1, targetInstanceId: sp3.instanceId }) !== null, "非ゲーマー煌臨にはコスト+2が効かないべき")
    // Lv1（コア0）ではゲーマー煌臨でもコスト+2が効かない
    nex.cores = 0
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp3.instanceId }) !== null, "Lv1ではコスト+2が効かないべき")
    // Lv2（コア2）ではゲーマー煌臨(コスト5以上)にコスト3スピリット(+2=5)が対象になる
    nex.cores = 2
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp3.instanceId }) === null, "Lv2アタックステップではゲーマー煌臨(コスト5以上)にコスト3スピリット(+2=5)が対象になるべき")
}

summary()
