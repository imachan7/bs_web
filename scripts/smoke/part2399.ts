// smoke パート2399（転醒編5段目：【根幻回帰】の型検査・離れ方7種・使えない条件・Q1369〜Q1372・Q31613・Q23120・対話あり/なし・コア合計・CPU）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    placeBurst,
    putOnField,
    resolveAction,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { pumpAiSync } from "../../server/src/ai/runner"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countOf } from "../../server/src/logic/count"
import { destroySpirit } from "../../server/src/logic/removal"
import { flushBounces } from "../../server/src/logic/bounce"
import { flipCard } from "../../server/src/logic/flip"
import { attachBrave } from "../../server/src/logic/brave"
import { isOnceUsed, markOnceUsed } from "../../server/src/logic/oncePerTurn"
import type { CardData, CardDataSource, Color, EffectDef, SoulCoreLocation } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_BRAVE = "BS10-062" // 砲竜バル・ガンナー（赤ブレイヴ・シンボル赤）

// =========================================================================
// 0. 型検査（CardDataSource：裏カードにしか kind: "kongenKaiki" を書けない）
// =========================================================================
const _normalCannotHaveKongen: CardDataSource = {
    cardId: "TEST-P2399-NG-NORMAL",
    name: "通常カード",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    // @ts-expect-error 通常カード（face なし）には kind: "kongenKaiki" を書けない
    effects: [{ id: "ng1", kind: "kongenKaiki", levels: [1] }],
}

const _frontCannotHaveKongen: CardDataSource = {
    cardId: "TEST-P2399-NG-FRONT",
    name: "表カード",
    type: "nexus",
    colors: ["red"],
    cost: 3,
    reduction: ["red"],
    family: ["起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "TX",
    limited: false,
    effect: "",
    face: "front",
    backFace: "TEST-P2399-NG-FRONT_B",
    rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", requireOwnBurstSet: false }], cores: { type: "none" }, pay: null }],
    // @ts-expect-error 表カード（face: "front"）には kind: "kongenKaiki" を書けない
    effects: [{ id: "ng2", kind: "kongenKaiki", levels: [1] }],
}

const _backEmptyLevelsNg: CardDataSource = {
    cardId: "TEST-P2399-NG-EMPTY_B",
    name: "裏カード空Lv",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "TX",
    limited: false,
    effect: "",
    face: "back",
    frontFace: "TEST-P2399-NG-EMPTY",
    countOnFlip: 1,
    // @ts-expect-error levels は空配列にできない
    effects: [{ id: "ng3", kind: "kongenKaiki", levels: [] }],
}

const _backValidKongen: CardDataSource = {
    cardId: "TEST-P2399-OK_B",
    name: "裏カード正常",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "TX",
    limited: false,
    effect: "",
    face: "back",
    frontFace: "TEST-P2399-OK",
    countOnFlip: 1,
    effects: [{ id: "ok1", kind: "kongenKaiki", levels: [1, 2, 3] }],
}
void _normalCannotHaveKongen
void _frontCannotHaveKongen
void _backEmptyLevelsNg
void _backValidKongen

// =========================================================================
// テスト用補助
// =========================================================================
function registerKongenPair(
    id: string,
    opts?: {
        color?: Color
        frontCost?: number
        frontReduction?: Color[]
        frontEffects?: EffectDef[]
        backEffects?: EffectDef[]
        kongenLevels?: [number, ...number[]]
        backLevels?: CardData["levels"]
        frontLevels?: CardData["levels"]
        frontFamily?: string[]
        backFamily?: string[]
    },
): { frontId: string; backId: string } {
    const frontId = `TEST-P2399-${id}`
    const backId = `TEST-P2399-${id}_B`
    const color = opts?.color ?? "red"
    const front: CardData = {
        cardId: frontId,
        name: `テスト世界${id}`,
        type: "nexus",
        nexusKind: "normal",
        colors: [color],
        cost: opts?.frontCost ?? 3,
        reduction: opts?.frontReduction ?? [color],
        family: opts?.frontFamily ?? ["起幻"],
        levels: opts?.frontLevels ?? [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
        symbol: [color],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: opts?.frontEffects ?? [],
        face: "front",
        backFace: backId,
        rebirth: [{ name: "転醒", levels: [1, 2], countMax: 3, when: [{ on: "selfLeavesField", by: "opponent" }], cores: { type: "none" }, pay: null }],
    } as unknown as CardData
    const back: CardData = {
        cardId: backId,
        name: `テスト龍皇${id}`,
        type: "spirit",
        colors: [color],
        cost: 6,
        reduction: [],
        family: opts?.backFamily ?? ["起幻"],
        levels: opts?.backLevels ?? [
            { level: 1, cores: 1, bp: 6000 },
            { level: 2, cores: 3, bp: 10000 },
            { level: 3, cores: 5, bp: 15000 },
        ],
        symbol: [color],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [
            { id: `${id}-kongen`, kind: "kongenKaiki", levels: opts?.kongenLevels ?? [1, 2, 3] },
            ...(opts?.backEffects ?? []),
        ],
        face: "back",
        frontFace: frontId,
        countOnFlip: 1,
    } as CardData
    CARD_DB.set(frontId, front)
    CARD_DB.set(backId, back)
    return { frontId, backId }
}

function makeState(interactive = false): GameState {
    const s = createGame("kongen-test", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 15 }, p2: { [VANILLA]: 15 } })
    s.interactiveTargets = interactive
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 15 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 15 }, () => VANILLA)
    s.players.p1.reserve = 6
    s.players.p1.trashCores = 0
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.reserve = 6
    s.players.p2.trashCores = 0
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function totalCoresOf(state: GameState, pid: PlayerId): number {
    const p = state.players[pid]
    const field =
        p.field.spirits.reduce((s, c) => s + c.cores, 0) +
        p.field.ultimates.reduce((s, c) => s + c.cores, 0) +
        p.field.nexuses.reduce((s, c) => s + c.cores, 0) +
        p.field.grandwalkers.reduce((s, c) => s + c.cores, 0)
    return p.reserve + p.trashCores + field
}

function assertSoulCoreValid(state: GameState, pid: PlayerId, label: string): void {
    const p = state.players[pid]
    const sc = p.soulCore
    if (sc === null || sc.zone === "removed") return
    if (sc.zone === "reserve") assert(p.reserve >= 1, `${label}: ソウルコアがリザーブにあるのに reserve=${p.reserve}`)
    else if (sc.zone === "trash") assert(p.trashCores >= 1, `${label}: ソウルコアがトラッシュにあるのに trashCores=${p.trashCores}`)
    else if (sc.zone === "instance") {
        const all = [...p.field.spirits, ...p.field.ultimates, ...p.field.nexuses, ...p.field.grandwalkers]
        const found = all.find((c) => c.instanceId === sc.instanceId)
        assert(found !== undefined && found.cores >= 1, `${label}: ソウルコア参照先 ${sc.instanceId} が場に無いまたはコア0`)
    }
}

// =========================================================================
// 1. 離れ方7種（破壊・消滅・手札・手元・デッキ上・デッキ下・除外）すべてで使える（対話なし）
// =========================================================================
console.log("=== 1. 離れ方7種すべてで【根幻回帰】が使える ===")
{
    const pair = registerKongenPair("BASIC", { frontCost: 3, frontReduction: ["red"] })
    const cases: { name: string; trigger: (s: GameState, sp: CardInstance) => void }[] = [
        {
            name: "破壊",
            trigger: (s, sp) => destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" }),
        },
        {
            name: "消滅",
            trigger: (s) => resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], target: "one", count: 2, to: "reserve" }, undefined, ["purple"], "spirit"),
        },
        {
            name: "手札戻し",
            trigger: (s) => resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["white"], "spirit"),
        },
        {
            name: "手元戻し",
            trigger: (s) => resolveAction(s, "p2", null, { type: "return", to: "tegamoto", count: 1 }, undefined, ["white"], "spirit"),
        },
        {
            name: "デッキの上戻し",
            trigger: (s) => resolveAction(s, "p2", null, { type: "return", to: "deckTop", count: 1 }, undefined, ["white"], "spirit"),
        },
        {
            name: "デッキの下戻し",
            trigger: (s) => resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1 }, undefined, ["white"], "spirit"),
        },
        {
            name: "除外",
            trigger: (s, sp) => {
                sp.waiting = { kind: "return", event: sp.instanceId, to: "excluded", byOpponent: true }
                flushBounces(s)
            },
        },
    ]

    for (const c of cases) {
        const s = makeState(false)
        const sp = putOnField(s, "p1", pair.backId, 2)
        const oldId = sp.instanceId
        const coresBefore = totalCoresOf(s, "p1")
        const handBefore = s.players.p1.hand.length
        const deckBefore = s.players.p1.deck.length
        const trashBefore = s.players.p1.trashCards.length
        const tegamotoBefore = s.players.p1.tegamoto.length
        const excludedBefore = s.players.p1.excludedCards.length

        c.trigger(s, sp)

        assert(s.players.p1.field.spirits.length === 0, `${c.name}: 元のスピリットは場から消えている`)
        assert(s.players.p1.field.nexuses.length === 1, `${c.name}: 表のネクサスが1つだけ配置されている`)
        const nx = s.players.p1.field.nexuses[0]!
        assert(nx.cardId === pair.frontId, `${c.name}: 表のカードIDになっている`)
        assert(nx.instanceId !== oldId, `${c.name}: 新しい instanceId で別の1枚になっている（Q1369）`)
        assert(s.players.p1.hand.length === handBefore, `${c.name}: 手札が増えていない（Q1370）`)
        assert(s.players.p1.deck.length === deckBefore, `${c.name}: デッキが増えていない（Q1370）`)
        assert(s.players.p1.trashCards.length === trashBefore, `${c.name}: トラッシュが増えていない（Q1370）`)
        assert(s.players.p1.tegamoto.length === tegamotoBefore, `${c.name}: 手元が増えていない（Q1370）`)
        assert(s.players.p1.excludedCards.length === excludedBefore, `${c.name}: 除外が増えていない（Q1370）`)
        assert(totalCoresOf(s, "p1") === coresBefore, `${c.name}: コア合計が一致（前${coresBefore} / 後${totalCoresOf(s, "p1")}）`)
        assertSoulCoreValid(s, "p1", c.name)
        assert(s.players.p1.trashCores === 3, `${c.name}: 自分のシンボルでは軽減されずコスト3を支払っている（Q31613）`)
        checkNoBackFaceOffField(s)
    }
}

// =========================================================================
// 2. 使えない条件（BP比べ・自分の効果・コスト支払い・転醒最低Lv不足消滅・効果停止・Lv不足・コスト不足・配置禁止）
// =========================================================================
console.log("=== 2. 使えない条件 ===")
{
    const pair = registerKongenPair("BLOCK", { frontCost: 3, frontReduction: ["red"], kongenLevels: [2, 3] })

    // (a) BP比べの負け（バトル破壊）
    {
        const s = makeState(false)
        const sp = putOnField(s, "p1", pair.backId, 3) // Lv2
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", battleLoser: true, bpCompare: true })
        assert(s.players.p1.field.nexuses.length === 0, "BP比べの負けでは【根幻回帰】を使えない")
        assert(s.players.p1.trashCards.includes(pair.frontId), "BP比べの負けでトラッシュに表で置かれる")
    }

    // (b) 自分の効果（破壊・手札戻し）
    {
        const s = makeState(false)
        const sp = putOnField(s, "p1", pair.backId, 3)
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
        assert(s.players.p1.field.nexuses.length === 0, "自分の効果による破壊では【根幻回帰】を使えない")
        assert(s.players.p1.trashCards.includes(pair.frontId), "自分の効果でトラッシュへ")
    }
    {
        const s = makeState(false)
        const sp = putOnField(s, "p1", pair.backId, 3)
        resolveAction(s, "p1", null, { type: "return", side: "own", to: "hand", count: 1 }, undefined, ["white"], "spirit")
        assert(s.players.p1.field.nexuses.length === 0, "自分の効果による手札戻しでは【根幻回帰】を使えない")
        assert(s.players.p1.hand.includes(pair.frontId), "自分の効果で手札へ表で戻る")
    }

    // (c) コストの支払いによる消滅
    {
        const lv1Pair = registerKongenPair("COSTVANISH", { frontCost: 3, frontReduction: ["red"], kongenLevels: [1, 2, 3] })
        const noRedId = "TEST-P2399-NORED"
        CARD_DB.set(noRedId, {
            ...getCard(VANILLA),
            cardId: noRedId,
            name: "軽減なしコスト1",
            cost: 1,
            reduction: [],
        })
        const s = makeState(false)
        s.turnPlayer = "p1"
        s.phase = "main"
        s.players.p1.reserve = 0
        s.players.p1.soulCore = null
        const sp = putOnField(s, "p1", lv1Pair.backId, 2)
        s.players.p1.hand.push(noRedId) // コスト1・軽減0・Lv1コア1 → 計2コア必要。spから2コア使って0にして消滅させる
        const err = act(s, "p1", { type: "summon", handIndex: 0, paySources: [{ instanceId: sp.instanceId, count: 2 }] })
        assert(err === null, `コスト支払い消滅の召喚が通る: ${err ?? ""}`)
        assert(s.players.p1.field.nexuses.length === 0, "コストの支払いによる消滅では【根幻回帰】を使えない")
        assert(s.players.p1.trashCards.includes(lv1Pair.frontId), "コスト支払い消滅でトラッシュへ")
    }

    // (d) Q1284・Q29459：《転醒》で最低Lvに足りず自分の効果で消滅した場合
    {
        const highLvPair = registerKongenPair("LOWFLIP", {
            frontCost: 3,
            frontReduction: ["red"],
            backLevels: [{ level: 1, cores: 2, bp: 6000 }],
            kongenLevels: [1],
        })
        const s = makeState(false)
        const nx = putOnField(s, "p1", highLvPair.frontId, 1) // コア1個（裏の最低Lv1はコア2個必要）
        const ok = flipCard(s, "p1", nx)
        assert(ok === false, "Q1284/Q29459: 裏の最低Lvに足りず自分の効果で消滅")
        assert(s.players.p1.field.nexuses.length === 0, "Q1284/Q29459: 転醒での最低Lv不足消滅では【根幻回帰】を使えない")
        assert(s.players.p1.trashCards.includes(highLvPair.frontId), "Q1284/Q29459: トラッシュへ")
    }

    // (e) Q1306：効果を発揮できない状態（破壊時効果無効 / 期間つき効果停止）
    {
        const s = makeState(false)
        const sp = putOnField(s, "p1", pair.backId, 3)
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", suppressOwnEffects: true })
        assert(s.players.p1.field.nexuses.length === 0, "Q1306: suppressOwnEffects では【根幻回帰】を使えない")
    }
    {
        const s = makeState(false)
        const sp = putOnField(s, "p1", pair.backId, 3)
        resolveAction(s, "p2", null, { type: "timedEffect", side: "opponent", duration: "turn", content: [{ type: "effectsDisabled" }] })
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(s.players.p1.field.nexuses.length === 0, "Q1306: 期間つきの効果停止中でも【根幻回帰】を使えない")
    }

    // (f) Lvが足りない（Lv2・Lv3の【根幻回帰】に対して Lv1）
    {
        const s = makeState(false)
        const sp = putOnField(s, "p1", pair.backId, 1) // Lv1
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(s.players.p1.field.nexuses.length === 0, "Lv不足では【根幻回帰】を使えない")
    }

    // (g) Q31613：コストが払えない（裏の自分のシンボルでは軽減できない）
    {
        const s = makeState(false)
        s.players.p1.reserve = 0
        s.players.p1.soulCore = null
        // 表コスト3・赤軽減1。裏スピリット上にコア2個だけ → 自分の赤シンボルで軽減できればコスト2で払えるが、Q31613 により軽減できず払えない
        const p31613 = registerKongenPair("Q31613", { frontCost: 3, frontReduction: ["red"] })
        const sp = putOnField(s, "p1", p31613.backId, 2)
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(s.players.p1.field.nexuses.length === 0, "Q31613: 裏の自分のシンボルでは軽減できず、2コアではコスト3の表ネクサスを配置できない")
        assert(s.players.p1.trashCards.includes(p31613.frontId), "Q31613: 払えないので通常どおりトラッシュへ")
        assert(s.players.p1.reserve === 2, "Q31613: コアはリザーブへ戻っている")
    }

    // (h) 配置禁止（cardCoreIntakeSelfOnly ＋ Lv1維持コア1以上により配置不可）
    {
        const bannedPair = registerKongenPair("BANNED", {
            frontCost: 1,
            frontReduction: [],
            frontLevels: [{ level: 1, cores: 1, bp: 0 }],
            frontEffects: [{ id: "self-only", kind: "globalConstraint", constraint: { type: "coreIntakeSelfOnly" }, levels: null }],
        })
        const s = makeState(false)
        const sp = putOnField(s, "p1", bannedPair.backId, 2)
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(s.players.p1.field.nexuses.length === 0, "配置できない禁止（coreIntakeSelfOnly＋Lv1コア1）では【根幻回帰】を使えない")
    }
}

// =========================================================================
// 3. Q1369：配置として扱う（配置時・配置したとき・神託は働く／カウント・転醒時は働かない／別個体で疲労・期間効果・ターン1回を引き継がない）
// =========================================================================
console.log("=== 3. Q1369：配置扱い・カウント増えない・別個体 ===")
{
    const onceEffect: Extract<EffectDef, { kind: "activated" }> = {
        id: "q1369-once",
        kind: "activated",
        timing: "main",
        levels: [1, 2],
        oncePerTurn: true,
        action: { type: "draw", count: 1 },
    }
    const pair = registerKongenPair("Q1369", {
        frontCost: 3,
        frontReduction: ["red"],
        frontEffects: [
            { id: "q1369-deploy", kind: "triggered", trigger: "onDeploy", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } },
            onceEffect,
        ],
        backEffects: [
            { id: "q1369-flip", kind: "triggered", trigger: "onFlip", levels: [1, 2, 3], optional: false, action: { type: "draw", count: 5 } },
        ],
    })
    // 「自分のネクサスが配置されたとき」と「自分が転醒したとき」の監視カード
    const watchDeployId = "TEST-P2399-WATCH-DEPLOY"
    const watchFlipId = "TEST-P2399-WATCH-FLIP"
    const gwId = "TEST-P2399-GW"
    CARD_DB.set(watchDeployId, {
        ...getCard(VANILLA),
        cardId: watchDeployId,
        name: "配置監視",
        effects: [{ id: "wd1", kind: "fieldEvent", event: "ownNexusDeployed", levels: [1], action: { type: "draw", count: 1 } }],
    })
    CARD_DB.set(watchFlipId, {
        ...getCard(VANILLA),
        cardId: watchFlipId,
        name: "転醒監視",
        effects: [{ id: "wf1", kind: "fieldEvent", event: "ownFlipped", levels: [1], action: { type: "draw", count: 5 } }],
    })
    CARD_DB.set(gwId, {
        cardId: gwId,
        name: "テスト創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ family: "起幻" }], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    } as unknown as CardData)

    const s = makeState(false)
    putOnField(s, "p1", watchDeployId, 1)
    putOnField(s, "p1", watchFlipId, 1)
    const gw = putOnField(s, "p1", gwId, 0)
    const sp = putOnField(s, "p1", pair.backId, 2)
    sp.isRested = true // 疲労状態
    // 期間効果と「ターンに1回」の使用記録を元の個体に付ける
    resolveAction(s, "p2", null, { type: "timedEffect", side: "opponent", count: 1, duration: "turn", content: [{ type: "bp", amount: -1000 }] }, sp.instanceId)
    markOnceUsed(s, "p1", sp, onceEffect, "activatedUsedTurn")
    const countBefore = countOf(s, "p1")

    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

    assert(s.players.p1.field.nexuses.length === 1, "Q1369: 表ネクサスが配置されている")
    const nx = s.players.p1.field.nexuses[0]!
    assert(nx.instanceId !== sp.instanceId, "Q1369: 新しい instanceId")
    assert(nx.isRested === false, "Q1369: 疲労状態を引き継がない")
    assert(countOf(s, "p1") === countBefore, "Q1369: 配置なのでカウントは増えない")
    // onDeploy(+1) + ownNexusDeployed(+1) = 2枚ドロー。onFlip(+5) / ownFlipped(+5) は動かない
    assert(s.players.p1.hand.length === 2, `Q1369: 配置時(+1)と配置されたとき(+1)だけ働き、転醒時/転醒したときは働かない（手札=${s.players.p1.hand.length}）`)
    assert(gw.cores === 1, `Q1369: 配置なので《神託》が働き創界神にコア1個置かれる（gw.cores=${gw.cores}）`)
    assert(!isOnceUsed(s, "p1", nx, onceEffect, "activatedUsedTurn"), "Q1369: ターンに1回の記録を引き継がない")
    assert(!s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === nx.instanceId), "Q1369: 受けていた期間効果を引き継がない")
}

// =========================================================================
// 4. Q1371：下の裏向きのカードはトラッシュへ置かれる
// =========================================================================
console.log("=== 4. Q1371：下の裏向きカードはトラッシュへ ===")
{
    const pair = registerKongenPair("Q1371", { frontCost: 3, frontReduction: [] })
    const s = makeState(false)
    const sp = putOnField(s, "p1", pair.backId, 2)
    sp.underCards = [VANILLA, VANILLA]
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.nexuses.length === 1, "Q1371: 表ネクサスが配置されている")
    const nx = s.players.p1.field.nexuses[0]!
    assert((nx.underCards?.length ?? 0) === 0, "Q1371: 配置されたネクサスの下には置かれない")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "Q1371: 下の裏向きカード2枚がトラッシュへ置かれる")
    assert(!s.players.p1.trashCards.includes(pair.frontId), "Q1371: 本体カードはトラッシュに行かない")
}

// =========================================================================
// 5. Q1372：合体ブレイヴを先にスピリット状態にし、そのシンボルで軽減できる（対話なし＆対話あり）
// =========================================================================
console.log("=== 5. Q1372：合体ブレイヴを先に残してシンボル軽減 ===")
{
    const pair = registerKongenPair("Q1372", { frontCost: 3, frontReduction: ["red"] })
    // 赤シンボル持ちのテストブレイヴ（BS10-062 はシンボルなしなので赤シンボル付きで登録）
    const symBraveId = "TEST-P2399-RED-BRAVE"
    CARD_DB.set(symBraveId, {
        ...getCard(RED_BRAVE),
        cardId: symBraveId,
        name: "テスト赤シンボルブレイヴ",
        symbol: ["red"],
    })
    // 対話なし：スピリット上2コア＋リザーブ1コア＝計3コア。ブレイヴ維持に1コア→残り2コア。ブレイヴの赤シンボルでコスト3→2に軽減されて配置できる！
    {
        const s = makeState(false)
        s.players.p1.reserve = 1
        s.players.p1.soulCore = null
        const sp = putOnField(s, "p1", pair.backId, 2)
        const brave = createInstance(symBraveId, 1, 0)
        attachBrave(s, "p1", sp, brave)
        const coresBefore = totalCoresOf(s, "p1")

        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

        assert(s.players.p1.field.spirits.some((c) => c.instanceId === brave.instanceId), "Q1372(非対話): 合体ブレイヴがスピリット状態で残っている")
        assert(s.players.p1.field.nexuses.length === 1 && s.players.p1.field.nexuses[0]!.cardId === pair.frontId, "Q1372(非対話): ブレイヴの赤シンボル軽減でコスト2を支払って配置できた")
        assert(s.players.p1.trashCores === 2, `Q1372(非対話): 軽減後コスト2を支払っている（trashCores=${s.players.p1.trashCores}）`)
        assert(totalCoresOf(s, "p1") === coresBefore, `Q1372(非対話): コア合計一致（前${coresBefore} / 後${totalCoresOf(s, "p1")}）`)
    }

    // 対話あり：「使う」→「ブレイヴを残す」→「支払い画面で配置（Lv1コア0）」
    {
        const s = makeState(true)
        s.players.p1.reserve = 1
        s.players.p1.soulCore = null
        const sp = putOnField(s, "p1", pair.backId, 2)
        const brave = createInstance(symBraveId, 1, 0)
        attachBrave(s, "p1", sp, brave)
        const coresBefore = totalCoresOf(s, "p1")

        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

        // 1. 【根幻回帰】を使うか選択
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "Q1372(対話): 【根幻回帰】の確認が出る")
        const useOpt = s.pendingChoice!.options!.find((o) => o.includes("根幻回帰"))!
        let err = act(s, "p1", { type: "resolveChoice", option: useOpt })
        assert(err === null, `Q1372(対話): 使う選択が通る: ${err ?? ""}`)

        // 2. ブレイヴを残すか選択
        assert(s.pendingChoice !== null && s.pendingChoice!.braveKeep !== undefined, "Q1372(対話): 配置より先にブレイヴを残す確認が出る")
        err = act(s, "p1", { type: "resolveChoice", option: "残す" })
        assert(err === null, `Q1372(対話): ブレイヴを残す選択が通る: ${err ?? ""}`)

        // 3. 支払い画面が出れば確定する（リザーブ2・コスト2・選択肢1つなのでそのまま配置または支払い画面）
        if (s.pendingChoice !== null && s.pendingChoice!.effectCostPay !== undefined) {
            assert(s.pendingChoice!.effectCostPay.need === 2, `Q1372(対話): ブレイヴのシンボルで軽減されたコスト2になっている（need=${s.pendingChoice!.effectCostPay.need}）`)
            err = act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
            assert(err === null, `Q1372(対話): 支払いが通る: ${err ?? ""}`)
        }
        assert(s.pendingChoice === null, "Q1372(対話): すべての選択が完了している")
        assert(s.players.p1.field.spirits.some((c) => c.instanceId === brave.instanceId), "Q1372(対話): ブレイヴがスピリット状態で残っている")
        assert(s.players.p1.field.nexuses.length === 1 && s.players.p1.field.nexuses[0]!.cardId === pair.frontId, "Q1372(対話): 表ネクサスが配置されている")
        assert(s.players.p1.trashCores === 2, `Q1372(対話): 軽減後コスト2を支払っている（trashCores=${s.players.p1.trashCores}）`)
        assert(totalCoresOf(s, "p1") === coresBefore, `Q1372(対話): コア合計一致（前${coresBefore} / 後${totalCoresOf(s, "p1")}）`)
    }
}

// =========================================================================
// 6. Q1370・Q23120：破壊後バースト不発／「離れるとき」との解決順をターンプレイヤーが選ぶ
// =========================================================================
console.log("=== 6. Q1370・Q23120：破壊後バースト不発＆解決順選択 ===")
{
    const burstId = "TEST-P2399-DEST-BURST"
    CARD_DB.set(burstId, {
        ...getCard(VANILLA),
        cardId: burstId,
        name: "破壊後ドローバースト",
        effects: [{ id: "db1", kind: "burst", event: "ownSpiritDestroyed", byOpponentEffectOnly: true, action: { type: "draw", count: 2 } }],
    })
    const pair = registerKongenPair("Q23120", {
        frontCost: 3,
        frontReduction: [],
        backEffects: [
            {
                id: "q23120-leave",
                kind: "fieldEvent",
                event: "ownSpiritDestroyed",
                selfOnly: true,
                byOpponentEffectOnly: true,
                alsoOnVanish: true,
                alsoOnReturnByOpponent: true,
                levels: [1, 2, 3],
                action: { type: "draw", count: 1 },
            },
        ],
    })

    // (a) 対話あり：【根幻回帰】を先に選ぶ → 離れるとき（1ドロー）も破壊後バーストも出ない（Q1370・Q23120）
    {
        const s = makeState(true)
        s.turnPlayer = "p2"
        placeBurst(s, "p1", burstId)
        const sp = putOnField(s, "p1", pair.backId, 2)

        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

        // ターンプレイヤー(p2)が解決順を選ぶ
        assert(s.pendingChoice !== null && s.pendingChoice!.pid === "p2", "Q23120: ターンプレイヤーが順番選択する")
        const kongenFirst = s.pendingChoice!.options!.find((o) => o.includes("根幻回帰"))!
        assert(kongenFirst !== undefined, "Q23120: 選択肢に【根幻回帰】がある")
        let err = act(s, "p2", { type: "resolveChoice", option: kongenFirst })
        assert(err === null, `Q23120: 【根幻回帰】先選びが通る: ${err ?? ""}`)

        // p1 が【根幻回帰】を使う
        assert(s.pendingChoice !== null && s.pendingChoice!.pid === "p1", "Q23120: p1に【根幻回帰】の確認が出る")
        const useOpt = s.pendingChoice!.options!.find((o) => o.includes("根幻回帰"))!
        err = act(s, "p1", { type: "resolveChoice", option: useOpt })
        assert(err === null, `Q23120: 使うが通る: ${err ?? ""}`)

        // 支払い画面（Lv1=0コア / Lv2=2コア 等）で Lv2（コア2個）を選んで配置する（Q1369: コアを置くこともできる）
        assert(s.pendingChoice !== null && s.pendingChoice!.effectCostPay !== undefined, "Q1369(対話): 支払い・置くコアの選択画面が出る")
        const lv2Opt = s.pendingChoice!.options!.find((o) => o.includes("コア2個"))!
        assert(lv2Opt !== undefined, "Q1369(対話): コア2個（Lv2）の選択肢がある")
        err = act(s, "p1", { type: "resolveChoice", option: lv2Opt })
        assert(err === null, `Q1369(対話): コア2個配置が通る: ${err ?? ""}`)

        assert(s.pendingChoice === null, "Q23120: すべて解決完了")
        assert(s.players.p1.field.nexuses.length === 1 && s.players.p1.field.nexuses[0]!.cores === 2, "Q1369(対話): ネクサスにコア2個置いて配置された")
        assert(s.players.p1.hand.length === 0, "Q23120/Q1370: 【根幻回帰】を先に解決したので、離れるときの1ドローも破壊後バーストも出ない")
        assert(s.players.p1.burst === burstId, "Q1370: 破壊後バーストはセットされたまま")
    }

    // (b) 対話あり：「離れるとき」を先に選ぶ → 1ドローが出たあと、【根幻回帰】も解決する（Q23120）
    {
        const s = makeState(true)
        s.turnPlayer = "p2"
        const sp = putOnField(s, "p1", pair.backId, 2)

        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

        assert(s.pendingChoice !== null && s.pendingChoice!.pid === "p2", "Q23120(逆順): ターンプレイヤーが順番選択する")
        const leaveFirst = s.pendingChoice!.options!.find((o) => !o.includes("根幻回帰"))!
        let err = act(s, "p2", { type: "resolveChoice", option: leaveFirst })
        assert(err === null, `Q23120(逆順): 離れるとき先選びが通る: ${err ?? ""}`)
        assert(s.players.p1.hand.length === 1, "Q23120(逆順): 先に選んだ離れるとき効果（1ドロー）が発揮された")

        // 続けて【根幻回帰】の確認が出る
        assert(s.pendingChoice !== null && s.pendingChoice!.pid === "p1", "Q23120(逆順): 続けて【根幻回帰】の確認が出る")
        const useOpt = s.pendingChoice!.options!.find((o) => o.includes("根幻回帰"))!
        err = act(s, "p1", { type: "resolveChoice", option: useOpt })
        assert(err === null, `Q23120(逆順): 使うが通る: ${err ?? ""}`)
        if (s.pendingChoice !== null && s.pendingChoice!.effectCostPay !== undefined) {
            err = act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
            assert(err === null, `Q23120(逆順): 支払いが通る: ${err ?? ""}`)
        }
        assert(s.pendingChoice === null, "Q23120(逆順): 解決完了")
        assert(s.players.p1.field.nexuses.length === 1, "Q23120(逆順): 表ネクサスが配置された")
    }

    // (c) 対話あり：【根幻回帰】を「使わない」→ 通常どおり破壊され破壊後バーストが発動する
    {
        const s = makeState(true)
        s.turnPlayer = "p2"
        placeBurst(s, "p1", burstId)
        const sp = putOnField(s, "p1", registerKongenPair("DECLINE", { frontCost: 3, frontReduction: [] }).backId, 2)

        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(s.pendingChoice !== null && s.pendingChoice!.pid === "p1", "断り: 確認が出る")
        let err = act(s, "p1", { type: "resolveChoice", option: "使わない" })
        assert(err === null, `断り: 使わないが通る: ${err ?? ""}`)
        // 破壊後バーストの発動確認が立つ
        assert(s.pendingChoice !== null && s.pendingChoice!.prompt.includes("バースト"), "断り: 通常どおり破壊され破壊後バースト確認が立つ")
        err = act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(err === null, `断り: バースト発動が通る: ${err ?? ""}`)
        assert(s.players.p1.hand.length === 2, "断り: 破壊後バーストの2ドローが発揮された")
        assert(s.players.p1.field.nexuses.length === 0, "断り: 表ネクサスは配置されていない")
    }
}

// =========================================================================
// 7. ソウルコアが元のスピリット上にあるときのコア合計・ソウルコア整合性（対話あり）
// =========================================================================
console.log("=== 7. ソウルコアが元のスピリット上にあるときの整合性 ===")
{
    const pair = registerKongenPair("SOUL", { frontCost: 3, frontReduction: [] })
    const s = makeState(true)
    s.players.p1.reserve = 2
    const sp = putOnField(s, "p1", pair.backId, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: sp.instanceId }
    const coresBefore = totalCoresOf(s, "p1") // 2 + 3 = 5

    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const useOpt = s.pendingChoice!.options!.find((o) => o.includes("根幻回帰"))!
    let err = act(s, "p1", { type: "resolveChoice", option: useOpt })
    assert(err === null, `ソウルコア: 使うが通る: ${err ?? ""}`)
    assert(s.pendingChoice !== null && s.pendingChoice!.effectCostPay !== undefined, "ソウルコア: 支払い画面が出る")
    // 元のスピリット上の3コア（ソウルコア含む）がリザーブへ戻っているので reserve=5。コスト3＋置くコア2＝5で Lv2配置ができる！
    const scMid = s.players.p1.soulCore as SoulCoreLocation | null
    assert(s.players.p1.reserve === 5 && scMid?.zone === "reserve", "ソウルコア: 支払い時点で前のスピリット上のコアとソウルコアがリザーブへ戻っている")
    const lv2Opt = s.pendingChoice!.options!.find((o) => o.includes("コア2個"))!
    err = act(s, "p1", { type: "resolveChoice", option: lv2Opt, placeSoulCoreFromReserve: true })
    assert(err === null, `ソウルコア: ソウルコアを置いてLv2配置が通る: ${err ?? ""}`)

    const nx = s.players.p1.field.nexuses[0]!
    assert(nx.cores === 2, "ソウルコア: ネクサスにコア2個")
    const scAfter = s.players.p1.soulCore as SoulCoreLocation | null
    assert(scAfter?.zone === "instance" && scAfter.instanceId === nx.instanceId, "ソウルコア: 新しいネクサス上にソウルコアがある")
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 3, "ソウルコア: 残リザーブ0・トラッシュコア3")
    assert(totalCoresOf(s, "p1") === coresBefore, `ソウルコア: コア合計一致（前${coresBefore} / 後${totalCoresOf(s, "p1")}）`)
    assertSoulCoreValid(s, "p1", "ソウルコア配置後")
}

// =========================================================================
// 8. CPU対戦（pumpAiSync）でも止まらないこと
// =========================================================================
console.log("=== 8. CPU対戦（pumpAiSync）で止まらない ===")
{
    const pair = registerKongenPair("CPU", { frontCost: 3, frontReduction: ["red"] })
    const s = makeState(true)
    const sp = putOnField(s, "p1", pair.backId, 2)
    const coresBefore = totalCoresOf(s, "p1")

    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.pendingChoice !== null, "CPU: 対話ありで確認が立っている")
    pumpAiSync(s, "p1")
    assert(s.pendingChoice === null, "CPU: pumpAiSync で【根幻回帰】と支払いが止まらず完了する")
    assert(totalCoresOf(s, "p1") === coresBefore, "CPU: コア合計一致")
    assertSoulCoreValid(s, "p1", "CPU後")
    checkNoBackFaceOffField(s)
}

console.log("✅ part2399 全テスト通過")
