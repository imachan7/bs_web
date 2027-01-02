import { fireSummonSequence } from "../../server/src/logic/summon"
// smoke パート2431：全両面カード（face:"front"）の自動一斉検証（《転醒》・裏返り後・非転醒・消滅・合体・zoneCardId・【根幻回帰】・相手視点マスク）
import {
    act as rawAct,
    assert,
    checkNoBackFaceOffField,
    createGame,
    getCard,
    placeBurst,
    putOnField,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { loadAllCards } from "../../data/loadCards"
import { CARD_DB, findInstanceAnywhere, viewFor } from "../../server/src/logic/GameState"
import type { CardData, Color, EffectAction, GameEvent, ResolvedTargetFilter } from "../../server/src/type"
import type { RebirthCores, RebirthDef, RebirthPay, RebirthWhen } from "../../server/src/types/cardFace"
import type { CardPick } from "../../server/src/types/cardPick"
import { addCount, countOf } from "../../server/src/logic/count"
import { notifyOwnCoresReached } from "../../server/src/logic/rebirth"
import { attachBrave } from "../../server/src/logic/brave"
import {
    effectiveBp,
    instanceSymbolColors,
    instanceSymbolCount,
    instColors,
} from "../../shared/rules"
import { currentLevel, hostsOf, instBaseCost } from "../../shared/rules/level"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"

type FrontCard = Extract<CardData, { face: "front" }>
type BackCard = Extract<CardData, { face: "back" }>

// ── ヘルパー用合成カード（handleAction の playMagic / activateAbility / attack で正規に出来事を起こすためだけに使用）──
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const H_DESTROY_SP = "SWEEP-MAGIC-DESTROY-SP"
const H_DESTROY_NX = "SWEEP-MAGIC-DESTROY-NX"
const H_EXHAUST_OPP = "SWEEP-MAGIC-EXHAUST-OPP"
const H_REFRESH_OWN = "SWEEP-MAGIC-REFRESH-OWN"
const H_DISCARD_OWN_HAND = "SWEEP-MAGIC-DISCARD-OWN-HAND"
const H_DISCARD_OPP_DECK = "SWEEP-MAGIC-DISCARD-OPP-DECK"
const H_RETURN_HAND_SP = "SWEEP-MAGIC-RET-HAND-SP"
const H_RETURN_TOP_SP = "SWEEP-MAGIC-RET-TOP-SP"
const H_RETURN_BOT_SP = "SWEEP-MAGIC-RET-BOT-SP"
const H_RETURN_TEG_SP = "SWEEP-MAGIC-RET-TEG-SP"
const H_EXCLUDE_SP = "SWEEP-MAGIC-EXCLUDE-SP"
const H_RETURN_HAND_NX = "SWEEP-MAGIC-RET-HAND-NX"
const H_RETURN_TOP_NX = "SWEEP-MAGIC-RET-TOP-NX"
const H_RETURN_BOT_NX = "SWEEP-MAGIC-RET-BOT-NX"
const H_LV_COST_UP_SP = "SWEEP-MAGIC-LV-UP-SP"
const H_LV_COST_UP_NX = "SWEEP-MAGIC-LV-UP-NX"
const H_BURST_DRAW = "SWEEP-BURST-DRAW"
const H_BRAVE_MATCH_ALL = "SWEEP-BRAVE-MATCH-ALL"
const H_HAND_PICK_MAGIC = "SWEEP-MAGIC-HAND-PICK"

function makeHelperMagic(cardId: string, action: EffectAction, timing: "main" | "flash" = "flash", cost = 0): CardData {
    return {
        cardId,
        name: cardId,
        type: "magic",
        colors: ["red"],
        cost,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: timing === "flash",
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: `${cardId}-e1`, kind: "magic", timing, action }],
    }
}

const STATIC_HELPERS: CardData[] = [
    // コスト10にして PS装甲：コスト7以下 などのコスト参照耐性に弾かれないようにする（CB13-038_B/039_B 等の場外テスト用）
    makeHelperMagic(H_DESTROY_SP, { type: "destroy", count: 1 }, "flash", 10),
    makeHelperMagic(H_DESTROY_NX, { type: "destroy", count: 1, nexus: "only" }),
    makeHelperMagic(H_EXHAUST_OPP, { type: "exhaust", count: 1, filter: { kinds: ["spirit", "ultimate"] } }),
    makeHelperMagic(H_REFRESH_OWN, { type: "refresh", count: 1 }),
    makeHelperMagic(H_DISCARD_OWN_HAND, { type: "discard", from: "hand", side: "own", count: 1 }),
    makeHelperMagic(H_DISCARD_OPP_DECK, { type: "discard", from: "deck", side: "opponent", count: 1 }),
    makeHelperMagic(H_RETURN_HAND_SP, { type: "return", to: "hand", count: 1 }, "flash", 10),
    makeHelperMagic(H_RETURN_TOP_SP, { type: "return", to: "deckTop", count: 1 }, "flash", 10),
    makeHelperMagic(H_RETURN_BOT_SP, { type: "return", to: "deckBottom", count: 1 }, "flash", 10),
    makeHelperMagic(H_RETURN_TEG_SP, { type: "return", to: "tegamoto", count: 1 }, "flash", 10),
    makeHelperMagic(H_EXCLUDE_SP, {
        type: "removeCores",
        side: "opponent",
        from: ["spirit"],
        to: "reserve",
        target: "one",
        count: "all",
        vanishTo: "excluded",
    }, "flash", 10),
    makeHelperMagic(H_RETURN_HAND_NX, { type: "return", to: "hand", count: 1, nexus: "only" }),
    makeHelperMagic(H_RETURN_TOP_NX, { type: "return", to: "deckTop", count: 1, nexus: "only" }),
    makeHelperMagic(H_RETURN_BOT_NX, { type: "return", to: "deckBottom", count: 1, nexus: "only" }),
    makeHelperMagic(H_LV_COST_UP_SP, {
        type: "timedEffect",
        duration: "turn",
        side: "opponent",
        content: [{ type: "levelCostUp", amount: 5 }],
    }),
    makeHelperMagic(H_LV_COST_UP_NX, {
        type: "timedEffect",
        duration: "turn",
        side: "opponent",
        content: [{ type: "levelCostUp", amount: 5, nexus: true }],
    }),
    makeHelperMagic(H_HAND_PICK_MAGIC, { type: "discard", from: "hand", side: "own", count: 1 }, "main"),
    {
        cardId: H_BURST_DRAW,
        name: H_BURST_DRAW,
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
                id: `${H_BURST_DRAW}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: H_BRAVE_MATCH_ALL,
        name: H_BRAVE_MATCH_ALL,
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

// テスト開始前にカードDBから自動抽出（合成カードを混ぜる前に取得）
// CI では複数の part を1つのプロセスで続けて回すので、CARD_DB にはほかの part が登録した架空のカードが残っている。実在のカードだけを見る
const FRONT_CARDS: FrontCard[] = loadAllCards()
    .filter((c): c is FrontCard => c.face === "front")
    .sort((a, b) => a.cardId.localeCompare(b.cardId))

const REGISTERED_TEMP_IDS: string[] = []
function registerTempCard(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        REGISTERED_TEMP_IDS.push(card.cardId)
    }
    return card.cardId
}
for (const h of STATIC_HELPERS) registerTempCard(h)

let synthCounter = 0

function makeMatchingSpirit(filter: ResolvedTargetFilter, opts?: { ability?: EffectAction; colors?: Color[]; family?: string[] }): string {
    synthCounter += 1
    const cardId = `SWEEP-SP-${synthCounter}`
    // 知らない条件を黙って落とすと、合わないカードで「転醒しない」ように見えるので止める
    const known = new Set(["color", "onlyColor", "family", "cost", "nameContains", "kinds", "minColors"])
    const unknown = Object.keys(filter).filter((k) => !known.has(k))
    if (unknown.length > 0) throw new Error(`makeMatchingSpirit が知らない条件：${unknown.join("・")}（作り方を足すこと）`)
    const baseColors: Color[] = opts?.colors ?? (
        typeof filter.onlyColor === "string"
            ? [filter.onlyColor]
            : typeof filter.color === "string"
                ? [filter.color]
                : Array.isArray(filter.color) && filter.color.length > 0
                    ? [filter.color[0]!]
                    : ["red"]
    )
    const others = (["red", "purple", "green", "white", "yellow", "blue"] as const).filter((c) => !baseColors.includes(c))
    const colors: Color[] = [...baseColors, ...others.slice(0, Math.max(0, (filter.minColors ?? 1) - baseColors.length))]
    const family: string[] = opts?.family ?? (
        typeof filter.family === "string"
            ? [filter.family]
            : Array.isArray(filter.family) && filter.family.length > 0
                ? [filter.family[0]!]
                : []
    )
    const cost = filter.cost?.min ?? filter.cost?.max ?? 5
    const name = filter.nameContains ? `テスト${filter.nameContains}` : cardId
    const isUltimate = filter.kinds !== undefined && !filter.kinds.includes("spirit") && filter.kinds.includes("ultimate")
    const card: CardData = {
        cardId,
        name,
        type: isUltimate ? "ultimate" : "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: isUltimate
            ? [{ level: 3, cores: 1, bp: 10000 }]
            : [{ level: 1, cores: 1, bp: 5000 }, { level: 2, cores: 3, bp: 8000 }],
        symbol: isUltimate ? ["ultimate"] : [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: opts?.ability
            ? [{ id: `${cardId}-e1`, kind: "activated", timing: "main", levels: [1, 2], action: opts.ability }]
            : [],
    }
    return registerTempCard(card)
}

function makeMatchingCardForPick(pick: CardPick): string {
    synthCounter += 1
    const cardId = `SWEEP-PICK-${synthCounter}`
    const colors: Color[] = typeof pick.color === "string"
        ? [pick.color]
        : Array.isArray(pick.color) && pick.color.length > 0
            ? [pick.color[0]!]
            : ["yellow"]
    const family: string[] = typeof pick.family === "string"
        ? [pick.family]
        : Array.isArray(pick.family) && pick.family.length > 0
            ? [pick.family[0]!]
            : []
    const cost = typeof pick.cost === "number" ? pick.cost : (pick.cost?.min ?? pick.cost?.max ?? 3)
    const cardType = Array.isArray(pick.cardType) ? (pick.cardType[0] ?? "spirit") : (pick.cardType ?? "spirit")
    const namePart =
        typeof pick.name === "string"
            ? pick.name
            : Array.isArray(pick.name)
                ? pick.name[0]
                : typeof pick.nameIncludes === "string"
                    ? pick.nameIncludes
                    : Array.isArray(pick.nameIncludes)
                        ? pick.nameIncludes[0]
                        : undefined
    const base = {
        cardId,
        name: namePart ? `テスト${namePart}` : cardId,
        colors,
        cost,
        reduction: [] as Color[],
        family,
        levels: cardType === "magic" ? [] : [{ level: 1, cores: 1, bp: 3000 }],
        symbol: cardType === "magic" ? [] : [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [] as CardData["effects"],
    }
    const card: CardData = cardType === "nexus"
        ? { ...base, type: "nexus", nexusKind: "normal" }
        : cardType === "brave"
            ? { ...base, type: "brave", braveKind: "normal", braveCondition: { minCost: 0 }, braveLevels: [{ level: 1, cores: 0, bp: 1000 }] }
            : { ...base, type: cardType }
    return registerTempCard(card)
}

function makeTenshinGrandwalker(name: string): string {
    synthCounter += 1
    const cardId = `SWEEP-GW-${synthCounter}`
    const card: CardData = {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        effects: [
            {
                id: `${cardId}-e1`,
                kind: "activated",
                timing: "main",
                levels: [1],
                action: { type: "tenshin", bp: 10000, until: "turn" },
            },
        ],
    }
    return registerTempCard(card)
}

function makeMismatchBraveFor(front: FrontCard, back: BackCard): string | null {
    // cardName は部分一致のため、裏名に表名が含まれない場合のみ使う。含まれる場合は色・コスト・系統の差を使う
    const lostFamily = front.family.find((f) => !back.family.includes(f))
    const cond = !back.name.includes(front.name)
        ? { cardName: front.name }
        : front.colors.length === 1 && (back.colors.length !== 1 || back.colors[0] !== front.colors[0])
            ? { onlyColor: front.colors[0]! }
            : front.cost !== back.cost
                ? { minCost: front.cost, maxCost: front.cost }
                : lostFamily !== undefined
                    ? { family: lostFamily }
                    : null
    if (cond === null) return null
    synthCounter += 1
    const cardId = `SWEEP-BRAVE-MISMATCH-${synthCounter}`
    const card: CardData = {
        cardId,
        name: cardId,
        type: "brave",
        braveKind: "normal",
        braveCondition: cond,
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }
    return registerTempCard(card)
}

// ── 盤面・操作ヘルパー ──
const DECK = { [VANILLA]: 40 }

type FlipEvent = Extract<GameEvent, { type: "flip" }>
const flipEventsByState = new WeakMap<GameState, FlipEvent[]>()
let totalObservedFlipEvents = 0
let totalExpectedFlips = 0

function act(s: GameState, pid: PlayerId, action: Parameters<typeof rawAct>[2]): ReturnType<typeof rawAct> {
    const err = rawAct(s, pid, action)
    const bucket = flipEventsByState.get(s)
    if (bucket) {
        for (const ev of s.events) {
            if (ev.type === "flip") {
                bucket.push(ev)
                totalObservedFlipEvents += 1
            }
        }
    }
    return err
}

function expectFlips(s: GameState, expected: number, label: string, expectedResult?: "stayed" | "vanished"): void {
    totalExpectedFlips += expected
    const got = flipEventsByState.get(s) ?? []
    assert(got.length === expected, `${label}: flip 出来事の回数が一致 (expected ${expected}, got ${got.length})`)
    if (expected === 1 && expectedResult !== undefined && got[0] !== undefined) {
        assert(got[0].result === expectedResult, `${label}: flip.result === ${expectedResult} (got ${got[0].result})`)
    }
}

function freshGame(phase: "main" | "attack" = "attack", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("sweep-2431", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = true
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    flipEventsByState.set(s, [])
    return s
}

function minCoresForLevel(card: CardData, level: number): number {
    const entry = card.levels.find((l) => l.level === level)
    return entry ? entry.cores : (card.levels[0]?.cores ?? 1)
}

function coresForRebirth(front: FrontCard, rb: RebirthDef): number {
    if (rb.levels === null) return 0
    const minLv = Math.min(...rb.levels)
    const need = minCoresForLevel(front, minLv)
    // スピリットは最低1コア、ネクサスはLv1なら0（または必要コア）
    return front.type === "nexus" ? need : Math.max(1, need)
}

function passBothFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && !s.pendingChoice && guard++ < 10) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

function playMagicViaAction(s: GameState, pid: PlayerId, magicId: string, targetInstanceId?: string): void {
    const idx = s.players[pid].hand.length
    s.players[pid].hand.push(magicId)
    const cost = CARD_DB.get(magicId)?.cost ?? 0
    if (cost > 0) s.players[pid].reserve += cost
    const err = act(s, pid, {
        type: "castMagic",
        handIndex: idx,
        paySources: [],
        ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
    })
    assert(err === null, `playMagic(${magicId}) 成功: ${err ?? ""}`)
}

function findRebirthOption(s: GameState, front: FrontCard): string | undefined {
    const pc = s.pendingChoice
    if (!pc || pc.kind !== "option" || !pc.options) return undefined
    if (!pc.prompt.includes("転醒")) return undefined
    return pc.options.find((o) => o.includes(front.name) && o !== "転醒しない")
}

// 転醒以外の途中選択（対象選択や任意確認）を安全に進め、転醒選択待ちが出たらそこで止める
function drainUntilRebirthOrDone(s: GameState, front: FrontCard, stopOnRebirth = true, preferredTargetId?: string): boolean {
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const pc = s.pendingChoice
        if (stopOnRebirth && findRebirthOption(s, front) !== undefined) return true
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            // 転醒以外の確認は最初（または任意ならキャンセル）を選ぶ
            const opt = pc.optional && pc.options.includes("発動しない") ? "発動しない" : pc.options[0]!
            const err = act(s, pc.pid, { type: "resolveChoice", option: opt })
            if (err !== null) break
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            const err = act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
            if (err !== null) break
        } else if (pc.candidates.length > 0) {
            const pickId = preferredTargetId && pc.candidates.includes(preferredTargetId) ? preferredTargetId : pc.candidates[0]!
            const err = act(s, pc.pid, { type: "resolveChoice", instanceId: pickId })
            if (err !== null) break
        } else if (pc.optional) {
            const err = act(s, pc.pid, { type: "resolveChoice" })
            if (err !== null) break
        } else {
            break
        }
    }
    return findRebirthOption(s, front) !== undefined
}

// 転醒を選んだ後のコア移動・支払い・転醒時効果の選択待ちをすべて処理し切る
function finishAfterRebirthChoice(s: GameState, acceptCoreMove = true): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 40) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            if (!acceptCoreMove && (pc.prompt.includes("復活") || pc.prompt.includes("残し"))) {
                // CB16-023_B：場を離れさせる場面では「残る」を断る
                const decline = pc.options.find((o) => o.includes("残らない") || o.includes("しない"))
                act(s, pc.pid, decline !== undefined ? { type: "resolveChoice", option: decline } : { type: "resolveChoice" })
                continue
            }
            if (!acceptCoreMove && pc.prompt.includes("コア")) {
                const decline = pc.options.find((o) => o.includes("置かない") || o.includes("しない"))
                if (decline !== undefined) {
                    act(s, pc.pid, { type: "resolveChoice", option: decline })
                    continue
                }
                if (pc.optional) {
                    act(s, pc.pid, { type: "resolveChoice" })
                    continue
                }
            }
            act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.optional) {
            act(s, pc.pid, { type: "resolveChoice" })
        } else {
            break
        }
    }
}

// 支払い条件の準備（RebirthPay を型で網羅）
function prepareRebirthPay(s: GameState, pay: RebirthPay | null): { beforeTrashExcluded: number; beforeTrashLen: number; beforeOppLife: number; beforeReserve: number } {
    if (pay !== null) {
        switch (pay.type) {
            case "cost":
                s.players.p1.reserve = Math.max(s.players.p1.reserve, pay.cost + 5)
                break
            case "excludeOwnTrash": {
                const cid = makeMatchingCardForPick(pay.pick)
                for (let i = 0; i < pay.count; i++) s.players.p1.trashCards.push(cid)
                break
            }
            case "discardOwnHand": {
                const cid = makeMatchingCardForPick(pay.pick)
                for (let i = 0; i < pay.count; i++) s.players.p1.hand.push(cid)
                break
            }
            case "opponentLifeIfSymbolColors": {
                const colors: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
                for (let i = 0; i < pay.minColors && i < colors.length; i++) {
                    const cid = makeMatchingSpirit({ color: colors[i]! }, { colors: [colors[i]!] })
                    putOnField(s, "p1", cid, 1)
                }
                break
            }
            case "destroySpirit": {
                const cid = makeMatchingSpirit(pay.filter)
                putOnField(s, "p1", cid, 1)
                break
            }
            default: {
                const _exhaustive: never = pay
                throw new Error(`未対応の RebirthPay: ${JSON.stringify(_exhaustive)}`)
            }
        }
    }
    return {
        beforeTrashExcluded: s.players.p1.excludedCards.length,
        beforeTrashLen: s.players.p1.trashCards.length,
        beforeOppLife: s.players.p2.life,
        beforeReserve: s.players.p1.reserve,
    }
}

// ── きっかけ（RebirthWhen["on"]）ごとの場面生成・発火（never で網羅）──
function fireRebirthWhen(
    s: GameState,
    front: FrontCard,
    self: CardInstance,
    when: RebirthWhen,
): string | undefined {
    switch (when.on) {
        case "selfAttacks": {
            if (when.condition === "hasOwnBurstSet") placeBurst(s, "p1", H_BURST_DRAW)
            else if (when.condition !== null && typeof when.condition === "object" && "count" in when.condition && when.condition.count === "allNexuses") putOnField(s, "p1", makeMatchingCardForPick({ cardType: "nexus" }), 1)
            else if (when.condition !== null && typeof when.condition === "object" && "count" in when.condition && when.condition.count === "ownHand" && when.condition.atLeast !== undefined) {
                while (s.players.p1.hand.length < when.condition.atLeast) s.players.p1.hand.push(H_BURST_DRAW)
            }
            s.turnPlayer = "p1"
            s.phase = "attack"
            const err = act(s, "p1", { type: "attack", instanceId: self.instanceId })
            assert(err === null, `${front.cardId} selfAttacks: ${err ?? ""}`)
            return
        }
        case "selfBlocks": {
            const atk = putOnField(s, "p2", makeMatchingSpirit({}), 2)
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "attack"
            let err = act(s, "p2", { type: "attack", instanceId: atk.instanceId })
            assert(err === null, `${front.cardId} selfBlocks attack: ${err ?? ""}`)
            err = act(s, "p1", { type: "pass" })
            assert(err === null, `${front.cardId} selfBlocks pass1: ${err ?? ""}`)
            err = act(s, "p2", { type: "pass" })
            assert(err === null, `${front.cardId} selfBlocks pass2: ${err ?? ""}`)
            err = act(s, "p1", { type: "block", instanceId: self.instanceId })
            assert(err === null, `${front.cardId} selfBlocks block: ${err ?? ""}`)
            return
        }
        case "ownAttacks": {
            if (when.kind === "spirit") {
                const atkCardId = makeMatchingSpirit(when.filter)
                const atk = putOnField(s, "p1", atkCardId, 2)
                s.turnPlayer = "p1"
                s.phase = "attack"
                const err = act(s, "p1", { type: "attack", instanceId: atk.instanceId })
                assert(err === null, `${front.cardId} ownAttacks(spirit): ${err ?? ""}`)
                return
            }
            if (when.kind === "grandwalker") {
                const gwId = makeTenshinGrandwalker(when.name)
                const gw = putOnField(s, "p1", gwId, 1)
                s.turnPlayer = "p1"
                s.phase = "main"
                const tErr = act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: `${gwId}-e1` })
                assert(tErr === null, `${front.cardId} ownAttacks(gw tenshin): ${tErr ?? ""}`)
                const nErr = act(s, "p1", { type: "nextPhase" })
                assert(nErr === null, `${front.cardId} ownAttacks(gw nextPhase): ${nErr ?? ""}`)
                const aErr = act(s, "p1", { type: "attack", instanceId: gw.instanceId })
                assert(aErr === null, `${front.cardId} ownAttacks(gw attack): ${aErr ?? ""}`)
                return
            }
            const _ex: never = when
            throw new Error(`未対応の ownAttacks: ${JSON.stringify(_ex)}`)
        }
        case "lifeReduced": {
            const attackerPid: PlayerId = when.side === "opponent" ? "p1" : "p2"
            const defenderPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
            const atk = putOnField(s, attackerPid, VANILLA, 1)
            s.turnPlayer = attackerPid
            s.priorityPlayer = attackerPid
            s.phase = "attack"
            const err = act(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
            assert(err === null, `${front.cardId} lifeReduced attack: ${err ?? ""}`)
            passBothFlash(s)
            const tErr = act(s, defenderPid, { type: "takeLife" })
            assert(tErr === null, `${front.cardId} lifeReduced takeLife: ${tErr ?? ""}`)
            return
        }
        case "ownLifeIncreased": {
            const helperId = makeMatchingSpirit(
                {},
                { family: [when.family], ability: { type: "placeCores", from: "void", to: "life", count: 1 } },
            )
            const helper = putOnField(s, "p1", helperId, 1)
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            const err = act(s, "p1", { type: "activateAbility", instanceId: helper.instanceId, effectId: `${helperId}-e1` })
            assert(err === null, `${front.cardId} ownLifeIncreased: ${err ?? ""}`)
            return
        }
        case "selfLeavesField": {
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "main"
            playMagicViaAction(s, "p2", front.type === "nexus" ? H_DESTROY_NX : H_DESTROY_SP, front.type === "nexus" ? undefined : self.instanceId)
            return
        }
        case "opponentSpiritGone": {
            const victim = putOnField(s, "p2", VANILLA, 1)
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            playMagicViaAction(s, "p1", H_DESTROY_SP, victim.instanceId)
            return
        }
        case "ownDestroysOpponent": {
            putOnField(s, "p2", VANILLA, 1)
            const killerId = makeMatchingSpirit(when.filter, { ability: { type: "destroy", count: 1 } })
            const killer = putOnField(s, "p1", killerId, 1)
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            const err = act(s, "p1", { type: "activateAbility", instanceId: killer.instanceId, effectId: `${killerId}-e1` })
            assert(err === null, `${front.cardId} ownDestroysOpponent: ${err ?? ""}`)
            return
        }
        case "exhausted": {
            if (when.side === "opponent") {
                const targetId = makeMatchingSpirit(when.filter)
                const target = putOnField(s, "p2", targetId, 1)
                s.turnPlayer = "p1"
                s.priorityPlayer = "p1"
                s.phase = "main"
                playMagicViaAction(s, "p1", H_EXHAUST_OPP, target.instanceId)
            } else {
                const targetId = makeMatchingSpirit(when.filter)
                const target = putOnField(s, "p1", targetId, 1)
                s.turnPlayer = "p2"
                s.priorityPlayer = "p2"
                s.phase = "main"
                playMagicViaAction(s, "p2", H_EXHAUST_OPP, target.instanceId)
            }
            return
        }
        case "ownBlocksOrRefreshed": { // ブロックの方は part2390 で見る
            const targetId = makeMatchingSpirit(when.filter)
            const target = putOnField(s, "p1", targetId, 1)
            target.isRested = true
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            playMagicViaAction(s, "p1", H_REFRESH_OWN)
            return target.instanceId
        }
        case "ownVoidCoreGained": {
            const helperId = makeMatchingSpirit(when.filter, { ability: { type: "placeCores", from: "void", to: "reserve", count: 1 } })
            const helper = putOnField(s, "p1", helperId, 1)
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            const err = act(s, "p1", { type: "activateAbility", instanceId: helper.instanceId, effectId: `${helperId}-e1` })
            assert(err === null, `${front.cardId} ownVoidCoreGained: ${err ?? ""}`)
            return helper.instanceId
        }
        case "ownBurstActivated": {
            placeBurst(s, "p1", H_BURST_DRAW)
            const atk = putOnField(s, "p2", VANILLA, 1)
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "attack"
            act(s, "p2", { type: "attack", instanceId: atk.instanceId })
            passBothFlash(s)
            act(s, "p1", { type: "takeLife" })
            if (s.pendingChoice && s.pendingChoice.kind === "option" && s.pendingChoice.options) {
                act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options[0]! })
            }
            return
        }
        case "trashGained": {
            const pickId = makeMatchingCardForPick(when.pick)
            s.players.p1.hand.push(pickId)
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            playMagicViaAction(s, "p1", H_DISCARD_OWN_HAND)
            return
        }
        case "opponentDeckDiscarded": {
            const atk = putOnField(s, "p1", VANILLA, 1)
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "attack"
            act(s, "p1", { type: "attack", instanceId: atk.instanceId })
            act(s, "p2", { type: "pass" }) // p1 にフラッシュ優先権
            playMagicViaAction(s, "p1", H_DISCARD_OPP_DECK)
            return
        }
        case "selfBattleEnd": {
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "attack"
            const err = act(s, "p1", { type: "attack", instanceId: self.instanceId })
            assert(err === null, `${front.cardId} selfBattleEnd attack: ${err ?? ""}`)
            passBothFlash(s)
            act(s, "p2", { type: "takeLife" })
            passBothFlash(s)
            return
        }
        case "selfBlockedBy": {
            const blk = putOnField(s, "p2", VANILLA, Math.max(1, when.minCores))
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "attack"
            const err = act(s, "p1", { type: "attack", instanceId: self.instanceId })
            assert(err === null, `${front.cardId} selfBlockedBy attack: ${err ?? ""}`)
            passBothFlash(s)
            const bErr = act(s, "p2", { type: "block", instanceId: blk.instanceId })
            assert(bErr === null, `${front.cardId} selfBlockedBy block: ${bErr ?? ""}`)
            return
        }
        case "flashTiming": {
            const atk = putOnField(s, "p1", VANILLA, 1)
            if (when.condition !== null && "anyFieldSpiritMinSymbols" in when.condition) {
                const minSym = when.condition.anyFieldSpiritMinSymbols
                const symCard = [...CARD_DB.values()].find((c) => c.type === "spirit" && c.symbol.length >= minSym)
                assert(symCard !== undefined, `${front.cardId} flashTiming: シンボル${minSym}以上のスピリットが見つからない`)
                putOnField(s, "p1", symCard!.cardId, 1)
            } else if (when.condition !== null && "ownNexusHasFamily" in when.condition) {
                const fam = when.condition.ownNexusHasFamily
                const nexus = [...CARD_DB.values()].find((c) => c.type === "nexus" && c.family.includes(fam))
                assert(nexus !== undefined, `${front.cardId} flashTiming: 系統「${fam}」のネクサスが見つからない`)
                putOnField(s, "p1", nexus!.cardId, 1)
            }
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "attack"
            act(s, "p1", { type: "attack", instanceId: atk.instanceId })
            act(s, "p2", { type: "pass" })
            const err = act(s, "p1", { type: "rebirthFlash", instanceId: self.instanceId })
            assert(err === null, `${front.cardId} flashTiming: ${err ?? ""}`)
            return
        }
        case "opponentSpiritAttacksOrBlocks": {
            const oppAtk = putOnField(s, "p2", VANILLA, 1)
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "attack"
            const err = act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
            assert(err === null, `${front.cardId} opponentSpiritAttacksOrBlocks: ${err ?? ""}`)
            return
        }
        case "ownCoresReached": {
            self.cores = when.count
            notifyOwnCoresReached(s, "p1", self)
            return
        }
        case "selfMagicDestroysOpponent":
        case "hadouSucceeded": {
            throw new Error(`${when.on} はマジック使用経路で別検証する`)
        }
        case "ownSpiritLeavesField": {
            const targetId = makeMatchingSpirit(when.filter)
            const target = putOnField(s, "p1", targetId, 1)
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "main"
            playMagicViaAction(s, "p2", H_DESTROY_SP, target.instanceId)
            return target.instanceId
        }
        case "opponentLifeReducedByOwnSpirit": {
            const atkId = makeMatchingSpirit(when.filter)
            const atk = putOnField(s, "p1", atkId, 1)
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "attack"
            act(s, "p1", { type: "attack", instanceId: atk.instanceId })
            passBothFlash(s)
            act(s, "p2", { type: "takeLife" })
            return
        }
        case "selfSummonedSpiritByEffect": {
            const sp = putOnField(s, "p1", VANILLA, 1)
            sp.summonedByEffectActor = "p1"
            sp.summonedByEffectSourceId = self.instanceId
            fireSummonSequence(s, "p1", sp)
            return
        }
        case "opponentUsedMagicOrAccel": {
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "main"
            s.players.p2.reserve = 10
            s.players.p2.hand.push("BS01-130")
            const err = act(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1 })
            assert(err === null, `${front.cardId} opponentUsedMagicOrAccel: ${err ?? ""}`)
            return
        }
        case "opponentDestroyed": {
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            if (when.targetKinds.includes("spirit")) {
                const victim = putOnField(s, "p2", VANILLA, 1)
                playMagicViaAction(s, "p1", H_DESTROY_SP, victim.instanceId)
            } else {
                putOnField(s, "p2", makeMatchingCardForPick({ cardType: "nexus" }), 1)
                playMagicViaAction(s, "p1", H_DESTROY_NX)
            }
            return
        }
        case "ownChangeResolved": {
            synthCounter += 1
            const chgId = `SWEEP-CHG-${synthCounter}`
            const family = typeof when.cardPick.family === "string"
                ? [when.cardPick.family]
                : Array.isArray(when.cardPick.family) && when.cardPick.family.length > 0
                    ? [when.cardPick.family[0]!]
                    : []
            registerTempCard({
                cardId: chgId,
                name: chgId,
                type: "spirit",
                colors: ["green"],
                cost: 3,
                reduction: [],
                family,
                levels: [{ level: 1, cores: 1, bp: 3000 }],
                symbol: ["green"],
                flash: true,
                rarity: "C",
                limited: false,
                effect: "",
                effects: [
                    {
                        id: `${chgId}-e1`,
                        kind: "handActivated",
                        timing: "flash",
                        keyword: "change",
                        cost: { pay: 1, reduction: [] },
                        action: { type: "change", then: { type: "draw", count: 1 }, swap: { filter: { family: "古竜" }, state: "refreshed" } },
                    },
                ],
            })
            s.turnPlayer = "p1"
            s.priorityPlayer = "p1"
            s.phase = "main"
            s.isFlashTiming = false
            s.players.p1.reserve = 10
            s.players.p1.hand.push(chgId)
            const err = act(s, "p1", { type: "useHandAbility", handIndex: s.players.p1.hand.length - 1, effectId: `${chgId}-e1` })
            assert(err === null, `${front.cardId} ownChangeResolved: ${err ?? ""}`)
            return
        }
        case "opponentEndStep": {
            // C16B-13：合体中ブレイヴの《零転醒》。ホストに合体させ、相手ターンでエンドステップへ進める
            const host = putOnField(s, "p1", VANILLA, 2)
            host.isRested = self.isRested
            attachBrave(s, "p1", host, self)
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "attack"
            const err = act(s, "p2", { type: "endTurn" })
            assert(err === null, `${front.cardId} opponentEndStep nextPhase: ${err ?? ""}`)
            return
        }
        case "selfOrHostLeavesField": {
            const host = putOnField(s, "p1", VANILLA, 2)
            attachBrave(s, "p1", host, self)
            s.turnPlayer = "p2"
            s.priorityPlayer = "p2"
            s.phase = "main"
            playMagicViaAction(s, "p2", H_DESTROY_SP, host.instanceId)
            return
        }
        default: {
            const _exhaustive: never = when
            throw new Error(`未対応の RebirthWhen.on: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

function fieldZoneHas(s: GameState, pid: PlayerId, back: BackCard, instanceId: string): boolean {
    const f = s.players[pid].field
    if (back.type === "spirit") return f.spirits.some((x) => x.instanceId === instanceId)
    if (back.type === "brave") return f.spirits.some((x) => x.instanceId === instanceId) || f.combinedBraves.some((x) => x.instanceId === instanceId)
    if (back.type === "nexus" && back.nexusKind === "grandwalker") return f.grandwalkers.some((x) => x.instanceId === instanceId)
    if (back.type === "nexus") return f.nexuses.some((x) => x.instanceId === instanceId)
    return false
}

function verifyCoresAfterFlip(
    s: GameState,
    inst: CardInstance,
    cores: RebirthCores,
    beforeCores: number,
    beforeReserve: number,
    cardId: string,
    back?: BackCard,
): void {
    switch (cores.type) {
        case "none":
            break
        case "soulCore":
            assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === inst.instanceId, `${cardId}: soulCore が裏返り先へ移動した`)
            break
        case "ownCore":
            assert(inst.cores >= beforeCores + 1, `${cardId}: ownCore でコア+1以上 (before=${beforeCores}, after=${inst.cores})`)
            break
        case "voidCore":
            assert(inst.cores >= beforeCores + 1, `${cardId}: voidCore でコア+1以上 (before=${beforeCores}, after=${inst.cores})`)
            break
        case "allToReserve":
            assert(s.players.p1.reserve >= beforeReserve + beforeCores, `${cardId}: allToReserve でコアがリザーブへ移った`)
            break
        case "allToVoid": {
            const backPlacesCoresOnFlip = back?.effects.some(
                (e) => e.kind === "triggered" && e.trigger === "onFlip" && JSON.stringify(e.action).includes('"type":"placeCores"'),
            ) ?? false
            if (!backPlacesCoresOnFlip) {
                assert(inst.cores === 0, `${cardId}: allToVoid でコアがすべてボイドへ移った (after=${inst.cores})`)
            }
            break
        }
        case "allButOneToVoid":
            assert(inst.cores >= 1, `${cardId}: allButOneToVoid で1個以上残った (after=${inst.cores})`)
            break
        case "ownSpiritOrReserveOnSpiritState":
        case "ownFieldOrReserveAny":
            break
        default: {
            const _exhaustive: never = cores
            throw new Error(`未対応の RebirthCores: ${JSON.stringify(_exhaustive)}`)
        }
    }
}

// ── 集計 ──
let scenarioCount = 0
const skipped: { cardId: string; item: string; reason: string }[] = []

console.log(`=== パート2431：全両面カード一斉検証（対象 ${FRONT_CARDS.length} 枚）===`)
assert(FRONT_CARDS.length > 0, "face:'front' のカードが1枚以上ある")

for (const front of FRONT_CARDS) {
    const backRaw = getCard(front.backFace)
    assert(backRaw.face === "back", `${front.cardId}: backFace(${front.backFace}) が face:"back"`)
    const back = backRaw as BackCard

    // 表面がマジックの転醒カード（例：BS54-TX04）：フィールドに置かずに手札から使用して転醒を検証する
    if (front.type === "magic") {
        // 【覇導】マジックは通常のフラッシュ使用では転醒できない（Q25751）。覇導経由の転醒は part2463 で検証する
        if (front.rebirth.every((r) => r.when.every((w) => w.on === "hadouSucceeded"))) {
            continue
        }
        const rb = front.rebirth[0]
        scenarioCount += 1
        const s = freshGame()
        s.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        s.priorityPlayer = "p1"
        s.players.p1.reserve = 10
        const oppSpirit = putOnField(s, "p2", VANILLA, 1)
        playMagicViaAction(s, "p1", front.cardId, oppSpirit.instanceId)
        const gotPrompt = drainUntilRebirthOrDone(s, front, true)
        assert(gotPrompt, `${front.cardId} (magic): 転醒の選択待ちが出る`)
        const opt = findRebirthOption(s, front)!
        const err = act(s, "p1", { type: "resolveChoice", option: opt })
        assert(err === null, `${front.cardId} (magic): 転醒選択の確定成功 (${err ?? ""})`)
        finishAfterRebirthChoice(s, true)
        const flipped = [...s.players.p1.field.spirits, ...s.players.p1.field.combinedBraves].find((x) => x.cardId === back.cardId)
        expectFlips(s, 1, `${front.cardId} (magic)`, "stayed")
        assert(flipped !== undefined, `${front.cardId} (magic): 裏面 ${back.cardId} がフィールドに出た`)
        assert(countOf(s, "p1") >= back.countOnFlip, `${front.cardId} (magic): カウントが +${back.countOnFlip} 以上増えた`)

        // カウント超過では転醒できない
        scenarioCount += 1
        const s2 = freshGame()
        s2.phase = "main" // バトル外のフラッシュ効果はメインステップで使う
        s2.priorityPlayer = "p1"
        s2.players.p1.reserve = 10
        s2.players.p1.count = rb.countMax + 1
        const oppSpirit2 = putOnField(s2, "p2", VANILLA, 1)
        playMagicViaAction(s2, "p1", front.cardId, oppSpirit2.instanceId)
        const gotPrompt2 = drainUntilRebirthOrDone(s2, front, true)
        assert(!gotPrompt2, `${front.cardId} (magic): カウント超過(${rb.countMax + 1})では転醒選択が出ない`)
        continue
    }

    // =========================================================================
    // 1 & 2. 《転醒》の各条件で裏返り、コア移動・支払い・状態引継ぎ・カウント・裏面能力を検証
    // =========================================================================
    for (const rb of front.rebirth) {
        for (const when of rb.when) {
            scenarioCount += 1
            const s = freshGame()
            const startCores = coresForRebirth(front, rb)
            const self = putOnField(s, "p1", front.cardId, startCores)
            // selfAttacks/selfBattleEnd/selfBlockedBy/selfBlocks 以外は疲労状態で置いて疲労引継ぎも確かめる
            const testRested = when.on !== "opponentEndStep" && when.on !== "selfAttacks" && when.on !== "selfBattleEnd" && when.on !== "selfBlockedBy" && when.on !== "selfBlocks"
            if (testRested) self.isRested = true
            const restedBefore = self.isRested
            const beforeCores = self.cores
            const paySnap = prepareRebirthPay(s, rb.pay)

            const pref = fireRebirthWhen(s, front, self, when)
            if (when.on !== "flashTiming") {
                const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
                assert(gotPrompt, `${front.cardId} (${when.on}): 転醒の選択待ちが出る`)
                const opt = findRebirthOption(s, front)!
                const err = act(s, "p1", { type: "resolveChoice", option: opt })
                assert(err === null, `${front.cardId} (${when.on}): 転醒選択の確定成功 (${err ?? ""})`)
            }
            finishAfterRebirthChoice(s, true)

            const flipped = findInstanceAnywhere(s, self.instanceId)
            assert(flipped !== undefined && flipped.cardId === back.cardId, `${front.cardId} (${when.on}): 裏面 ${back.cardId} に裏返った (got ${flipped?.cardId})`)
            assert(fieldZoneHas(s, "p1", back, self.instanceId), `${front.cardId} (${when.on}): 裏面の種類(${back.type})の置き場にいる`)
            assert(countOf(s, "p1") >= back.countOnFlip, `${front.cardId} (${when.on}): カウントが +${back.countOnFlip} 以上増えた (got ${countOf(s, "p1")})`)

            // 疲労引継ぎ（転醒時効果で自身を回復するカード、および疲労しない異魔神ブレイヴは除外して確認）
            const backSelfRefreshesOnFlip = back.effects.some(
                (e) => e.kind === "triggered" && e.trigger === "onFlip" && JSON.stringify(e.action).includes('"type":"refresh"'),
            )
            const backCannotRest = back.type === "brave" && back.braveKind === "imajin"
            if (testRested && !backSelfRefreshesOnFlip && !backCannotRest) {
                if (rb.refreshOnFlip === true) {
                    assert(flipped!.isRested === false, `${front.cardId} (${when.on}): refreshOnFlip で回復してから裏返った`)
                } else {
                    assert(flipped!.isRested === restedBefore, `${front.cardId} (${when.on}): 疲労状態が引き継がれた`)
                }
            }

            verifyCoresAfterFlip(s, flipped!, rb.cores, beforeCores, paySnap.beforeReserve, `${front.cardId} (${when.on})`, back)
            if (rb.pay?.type === "cost" && rb.whileCombined !== true) {
                assert(s.players.p1.reserve <= paySnap.beforeReserve - rb.pay.cost, `${front.cardId}: 転醒の支払いコストが引かれた`)
            } else if (rb.pay?.type === "excludeOwnTrash") {
                assert(s.players.p1.excludedCards.length >= paySnap.beforeTrashExcluded + rb.pay.count, `${front.cardId}: 転醒のトラッシュ除外が払われた`)
            } else if (rb.pay?.type === "discardOwnHand") {
                assert(s.players.p1.trashCards.length >= paySnap.beforeTrashLen + rb.pay.count, `${front.cardId}: 転醒の手札破棄が払われた`)
            } else if (rb.pay?.type === "opponentLifeIfSymbolColors") {
                assert(s.players.p2.life <= paySnap.beforeOppLife - 1, `${front.cardId}: 転醒の相手ライフ減少が払われた`)
            }

            // 裏面の Lv・BP・シンボル・色・コストで動いているか
            refreshLevelAsOverrides(s)
            assert(currentLevel(flipped!).level >= (back.levels[0]?.level ?? 1), `${front.cardId}: 裏面の Lv が有効`)
            if (back.type === "spirit") {
                assert(effectiveBp(s, "p1", flipped!) >= (back.levels[0]?.bp ?? 0), `${front.cardId}: 裏面の BP で動く`)
            }
            assert(instanceSymbolCount(flipped!) >= back.symbol.length, `${front.cardId}: 裏面のシンボル数で動く`)
            if (back.symbol.length > 0 && back.symbol[0] !== "god" && back.symbol[0] !== "ultimate") {
                assert(instanceSymbolColors(flipped!).includes(back.symbol[0]!), `${front.cardId}: 裏面のシンボル色で動く`)
            }
            assert(instColors(flipped!).includes(back.colors[0]!), `${front.cardId}: 裏面の色で動く`)
            assert(instBaseCost(flipped!) === back.cost, `${front.cardId}: 裏面のコスト(${back.cost})で動く (got ${instBaseCost(flipped!)})`)
            expectFlips(s, 1, `${front.cardId} (${when.on})`, "stayed")
            checkNoBackFaceOffField(s)
        }
    }

    const primaryRb = front.rebirth[0]
    const primaryWhen = primaryRb.when[0]

    // =========================================================================
    // 3. 裏返さない場面（count > countMax / Lv不足 / 断る）
    // =========================================================================
    // 3a. カウント超過
    {
        scenarioCount += 1
        const s = freshGame()
        const self = putOnField(s, "p1", front.cardId, coresForRebirth(front, primaryRb))
        addCount(s, "p1", primaryRb.countMax + 1)
        prepareRebirthPay(s, primaryRb.pay)
        if (primaryWhen.on === "flashTiming") {
            const atk = putOnField(s, "p1", VANILLA, 1)
            act(s, "p1", { type: "attack", instanceId: atk.instanceId })
            act(s, "p2", { type: "pass" })
            const err = act(s, "p1", { type: "rebirthFlash", instanceId: self.instanceId })
            assert(err !== null, `${front.cardId}: カウント超過では flashTiming 転醒不可`)
        } else {
            const pref = fireRebirthWhen(s, front, self, primaryWhen)
            const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
            assert(!gotPrompt, `${front.cardId}: カウント超過(${primaryRb.countMax + 1})では転醒選択が出ない`)
            const still = findInstanceAnywhere(s, self.instanceId)
            assert(still === undefined || still.cardId === front.cardId, `${front.cardId}: カウント超過で裏返らない`)
        }
        expectFlips(s, 0, `${front.cardId} カウント超過`)
    }

    // 3b. Lv 不足（最小Lvが2以上のカード）
    const minRbLv = primaryRb.levels === null ? 1 : Math.min(...primaryRb.levels)
    if (minRbLv > 1) {
        scenarioCount += 1
        const s = freshGame()
        const lowCores = front.type === "nexus" ? 0 : Math.max(1, minCoresForLevel(front, 1))
        const self = putOnField(s, "p1", front.cardId, lowCores)
        prepareRebirthPay(s, primaryRb.pay)
        if (primaryWhen.on === "flashTiming") {
            const atk = putOnField(s, "p1", VANILLA, 1)
            act(s, "p1", { type: "attack", instanceId: atk.instanceId })
            act(s, "p2", { type: "pass" })
            const err = act(s, "p1", { type: "rebirthFlash", instanceId: self.instanceId })
            assert(err !== null, `${front.cardId}: Lv不足では flashTiming 転醒不可`)
        } else {
            const pref = fireRebirthWhen(s, front, self, primaryWhen)
            const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
            assert(!gotPrompt, `${front.cardId}: Lv不足では転醒選択が出ない`)
            const still = findInstanceAnywhere(s, self.instanceId)
            assert(still === undefined || still.cardId === front.cardId, `${front.cardId}: Lv不足で裏返らない`)
        }
        expectFlips(s, 0, `${front.cardId} Lv不足`)
    }

    // 3c. 断る（"転醒しない"）
    if (primaryWhen.on !== "flashTiming") {
        scenarioCount += 1
        const s = freshGame()
        const self = putOnField(s, "p1", front.cardId, coresForRebirth(front, primaryRb))
        prepareRebirthPay(s, primaryRb.pay)
        const pref = fireRebirthWhen(s, front, self, primaryWhen)
        const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
        assert(gotPrompt, `${front.cardId}: 断る場面で転醒選択が出る`)
        const err = act(s, "p1", { type: "resolveChoice", option: "転醒しない" })
        assert(err === null, `${front.cardId}: 転醒を断れた (${err ?? ""})`)
        finishAfterRebirthChoice(s, false)
        assert(countOf(s, "p1") === 0, `${front.cardId}: 断ったらカウントは増えない`)
        const still = findInstanceAnywhere(s, self.instanceId)
        assert(still === undefined || still.cardId === front.cardId, `${front.cardId}: 断ったら表のまま（または離脱）`)
        expectFlips(s, 0, `${front.cardId} 断る`)
    }

    // =========================================================================
    // 4. コア不足で消滅（裏の最低Lvコアに足りない → トラッシュ・カウント+0・転醒時不発）
    // =========================================================================
    {
        scenarioCount += 1
        const s = freshGame()
        const startCores = coresForRebirth(front, primaryRb)
        const self = putOnField(s, "p1", front.cardId, startCores)
        if (back.type === "spirit" || (back.type === "nexus" && back.nexusKind === "normal")) {
            // 裏のカード名だけを狙って Lv コスト +5 を掛けるネクサスを相手側に置く（Q29459・Q30230）
            // これにより表の維持・発揮は邪魔せず、裏返った瞬間だけ最低Lvコスト不足になる
            const lvModId = registerTempCard({
                cardId: `SWEEP-LVMOD-${++synthCounter}`,
                name: `SWEEP-LVMOD-${synthCounter}`,
                type: "nexus",
                nexusKind: "normal",
                colors: ["purple"],
                cost: 0,
                reduction: [],
                family: [],
                levels: [{ level: 1, cores: 0, bp: 0 }],
                symbol: ["purple"],
                flash: false,
                rarity: "C",
                limited: false,
                effect: "",
                effects: [
                    {
                        id: `SWEEP-LVMOD-${synthCounter}-e1`,
                        kind: "levelCostMod",
                        levels: [1],
                        target: back.type === "nexus" ? "opponentNexusesAll" : "ownAll",
                        name: back.name,
                        amount: 5,
                        targetLevels: "all",
                    },
                ],
            })
            putOnField(s, back.type === "nexus" ? "p2" : "p1", lvModId, 0)
            refreshLevelAsOverrides(s)
            prepareRebirthPay(s, primaryRb.pay)
            const pref = fireRebirthWhen(s, front, self, primaryWhen)
            if (primaryWhen.on !== "flashTiming") {
                const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
                assert(gotPrompt, `${front.cardId} 消滅場面: 転醒選択が出る`)
                act(s, "p1", { type: "resolveChoice", option: findRebirthOption(s, front)! })
            }
            finishAfterRebirthChoice(s, false)
            assert(findInstanceAnywhere(s, self.instanceId) === undefined, `${front.cardId} 消滅場面: 場から消滅した`)
            assert(s.players.p1.trashCards.includes(front.cardId), `${front.cardId} 消滅場面: 表番号でトラッシュへ`)
            assert(countOf(s, "p1") === 0, `${front.cardId} 消滅場面: カウントは増えない`)
            expectFlips(s, 1, `${front.cardId} 消滅場面`, "vanished")
            checkNoBackFaceOffField(s)
        } else {
            // 裏が創界神ネクサス（allToReserve・維持コア0で消滅しない仕様）
            skipped.push({ cardId: front.cardId, item: "4.消滅", reason: "裏が創界神ネクサスのため維持コア0で消滅しない" })
        }
    }

    // =========================================================================
    // 5. 合体しているブレイヴ（スピリット→スピリット：維持＆分離 / スピリット→ネクサス・創界神：分離）
    // =========================================================================
    if (front.type === "spirit") {
        if (back.type === "spirit") {
            // 5a. 裏の条件に合うブレイヴ → 合体したまま
            {
                scenarioCount += 1
                const s = freshGame()
                const self = putOnField(s, "p1", front.cardId, coresForRebirth(front, primaryRb))
                const brave = putOnField(s, "p1", H_BRAVE_MATCH_ALL, 1)
                attachBrave(s, "p1", self, brave)
                prepareRebirthPay(s, primaryRb.pay)
                const pref = fireRebirthWhen(s, front, self, primaryWhen)
                if (primaryWhen.on !== "flashTiming") {
                    const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
                    assert(gotPrompt, `${front.cardId} 合体維持: 転醒選択が出る`)
                    act(s, "p1", { type: "resolveChoice", option: findRebirthOption(s, front)! })
                }
                finishAfterRebirthChoice(s, true)
                const flipped = findInstanceAnywhere(s, self.instanceId)
                assert(flipped?.cardId === back.cardId, `${front.cardId} 合体維持: 裏返った`)
                assert(hostsOf(s.players.p1, brave).some((h) => h.instanceId === self.instanceId), `${front.cardId} 合体維持: 条件に合うブレイヴが合体したまま`)
                expectFlips(s, 1, `${front.cardId} 合体維持`, "stayed")
            }
            // 5b. 裏の条件に合わないブレイヴ → 分離する
            {
                const mismatchId = makeMismatchBraveFor(front, back)
                if (mismatchId !== null) {
                    scenarioCount += 1
                    const s = freshGame()
                    const self = putOnField(s, "p1", front.cardId, coresForRebirth(front, primaryRb))
                    const brave = putOnField(s, "p1", mismatchId, 1)
                    attachBrave(s, "p1", self, brave)
                    prepareRebirthPay(s, primaryRb.pay)
                    const pref = fireRebirthWhen(s, front, self, primaryWhen)
                    if (primaryWhen.on !== "flashTiming") {
                        const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
                        assert(gotPrompt, `${front.cardId} 合体分離: 転醒選択が出る`)
                        act(s, "p1", { type: "resolveChoice", option: findRebirthOption(s, front)! })
                    }
                    finishAfterRebirthChoice(s, true)
                    const flipped = findInstanceAnywhere(s, self.instanceId)
                    assert(flipped?.cardId === back.cardId, `${front.cardId} 合体分離: 裏返った`)
                    assert(!hostsOf(s.players.p1, brave).some((h) => h.instanceId === self.instanceId), `${front.cardId} 合体分離: 条件に合わないブレイヴが分離した`)
                    expectFlips(s, 1, `${front.cardId} 合体分離`, "stayed")
                } else {
                    skipped.push({ cardId: front.cardId, item: "5b.合体分離", reason: "裏のカード名・色・コスト・系統がすべて表を包含するため不一致の合体条件を作れない" })
                }
            }
        } else {
            // スピリット → ネクサス／創界神ネクサス：通常ブレイヴは必ず離れる
            scenarioCount += 1
            const s = freshGame()
            const self = putOnField(s, "p1", front.cardId, coresForRebirth(front, primaryRb))
            const brave = putOnField(s, "p1", H_BRAVE_MATCH_ALL, 1)
            attachBrave(s, "p1", self, brave)
            prepareRebirthPay(s, primaryRb.pay)
            const pref = fireRebirthWhen(s, front, self, primaryWhen)
            if (primaryWhen.on !== "flashTiming") {
                const gotPrompt = drainUntilRebirthOrDone(s, front, true, pref)
                assert(gotPrompt, `${front.cardId} ネクサス化分離: 転醒選択が出る`)
                act(s, "p1", { type: "resolveChoice", option: findRebirthOption(s, front)! })
            }
            finishAfterRebirthChoice(s, true)
            const flipped = findInstanceAnywhere(s, self.instanceId)
            assert(flipped?.cardId === back.cardId, `${front.cardId} ネクサス化分離: 裏返った`)
            assert(!hostsOf(s.players.p1, brave).some((h) => h.instanceId === self.instanceId), `${front.cardId} ネクサス化分離: 通常ブレイヴが必ず離れた`)
            expectFlips(s, 1, `${front.cardId} ネクサス化分離`, "stayed")
        }
    }

    // =========================================================================
    // 6. 場の外へ出すとき（裏の状態から 破壊・手札・デッキ上・デッキ下・手元・除外 → 表番号）
    // =========================================================================
    {
        const destinations: ("destroy" | "hand" | "deckTop" | "deckBottom" | "tegamoto" | "excluded")[] = [
            "destroy",
            "hand",
            "deckTop",
            "deckBottom",
            "tegamoto",
            "excluded",
        ]
        for (const dest of destinations) {
            scenarioCount += 1
            const s = freshGame("main", "p2")
            const backCores = back.type === "nexus" ? 0 : Math.max(1, back.levels[0]?.cores ?? 1)
            const inst = putOnField(s, "p1", back.cardId, backCores)
            if (back.type === "spirit") {
                const magicId =
                    dest === "destroy" ? H_DESTROY_SP
                        : dest === "hand" ? H_RETURN_HAND_SP
                            : dest === "deckTop" ? H_RETURN_TOP_SP
                                : dest === "deckBottom" ? H_RETURN_BOT_SP
                                    : dest === "tegamoto" ? H_RETURN_TEG_SP
                                        : H_EXCLUDE_SP
                playMagicViaAction(s, "p2", magicId)
                // 【根幻回帰】を持つ裏は、使うと表のネクサスとして場に残る。ここでは使わずに場を離れさせる（使う場面は 7）
                // 場を離れるときの効果がほかにもあると（BS53-TX02_B。Q23120）、先に解決順を選ぶ選択が出る
                for (let i = 0; i < 6 && s.pendingChoice; i += 1) {
                    const pc = s.pendingChoice
                    if (pc.options?.includes("使わない")) act(s, pc.pid, { type: "resolveChoice", option: "使わない" })
                    else if (pc.options?.some((o) => o.includes("【根幻回帰】"))) act(s, pc.pid, { type: "resolveChoice", option: pc.options.find((o) => !o.includes("【根幻回帰】")) ?? pc.options[0]! })
                    else break
                }
                finishAfterRebirthChoice(s, false)
            } else if (back.type === "nexus" && back.nexusKind === "normal") {
                if (dest === "tegamoto" || dest === "excluded") {
                    skipped.push({
                        cardId: front.cardId,
                        item: `6.場外(${dest})`,
                        reason: "裏が通常ネクサス（現行エンジンにネクサスを場から手元・除外へ送る効果アクションが未存在のため）",
                    })
                    continue
                } else {
                    const magicId =
                        dest === "destroy" ? H_DESTROY_NX
                            : dest === "hand" ? H_RETURN_HAND_NX
                                : dest === "deckTop" ? H_RETURN_TOP_NX
                                    : H_RETURN_BOT_NX
                    playMagicViaAction(s, "p2", magicId)
                    finishAfterRebirthChoice(s, false)
                }
            } else {
                // 創界神ネクサスは通常除去を受けないため、付与した自己離脱で場外へ送る
                skipped.push({ cardId: front.cardId, item: `6.場外(${dest})`, reason: "裏が創界神ネクサス（通常除去対象外）" })
                continue
            }

            if (dest === "destroy") {
                assert(s.players.p1.trashCards.includes(front.cardId), `${front.cardId} 場外(destroy): トラッシュに表番号がある`)
            } else if (dest === "hand") {
                assert(s.players.p1.hand.includes(front.cardId), `${front.cardId} 場外(hand): 手札に表番号がある`)
            } else if (dest === "deckTop") {
                assert(s.players.p1.deck[0] === front.cardId, `${front.cardId} 場外(deckTop): デッキ上が表番号`)
            } else if (dest === "deckBottom") {
                assert(s.players.p1.deck[s.players.p1.deck.length - 1] === front.cardId, `${front.cardId} 場外(deckBottom): デッキ下が表番号`)
            } else if (dest === "tegamoto") {
                assert(s.players.p1.tegamoto.includes(front.cardId), `${front.cardId} 場外(tegamoto): 手元に表番号がある`)
            } else {
                assert(s.players.p1.excludedCards.includes(front.cardId), `${front.cardId} 場外(excluded): 除外に表番号がある`)
            }
            expectFlips(s, 0, `${front.cardId} 場外(${dest})`)
            checkNoBackFaceOffField(s)
        }
    }

    // =========================================================================
    // 7. 【根幻回帰】を持つ裏：相手効果離脱時にコスト支払い表ネクサス配置・カウント+0
    // =========================================================================
    if (back.effects.some((e) => e.kind === "kongenKaiki")) {
        scenarioCount += 1
        const s = freshGame("main", "p2")
        const backCores = Math.max(1, back.levels[0]?.cores ?? 1)
        const inst = putOnField(s, "p1", back.cardId, backCores)
        const oldInstId = inst.instanceId
        s.players.p1.reserve = front.cost + 5
        const trashCoresBefore = s.players.p1.trashCores
        playMagicViaAction(s, "p2", H_DESTROY_SP)
        assert(s.pendingChoice !== null, `${front.cardId} 根幻回帰: 配置の確認待ちが出る`)
        finishAfterRebirthChoice(s, true)
        const deployed = s.players.p1.field.nexuses.find((n) => n.cardId === front.cardId)
        assert(deployed !== undefined, `${front.cardId} 根幻回帰: 表ネクサスとして配置された`)
        assert(deployed!.instanceId !== oldInstId, `${front.cardId} 根幻回帰: 新しい instanceId で配置された`)
        assert(countOf(s, "p1") === 0, `${front.cardId} 根幻回帰: カウントは増えない`)
        assert(s.players.p1.trashCores === trashCoresBefore + front.cost, `${front.cardId} 根幻回帰: コストが支払われた`)
        expectFlips(s, 0, `${front.cardId} 根幻回帰`)
        checkNoBackFaceOffField(s)
    }

    // =========================================================================
    // 8. 相手から見た画面（viewFor / maskPendingChoiceForOpponent）：手札・デッキの両面カード非公開
    // =========================================================================
    {
        scenarioCount += 1
        const s = freshGame("main", "p1")
        s.players.p1.hand = [front.cardId, VANILLA]
        s.players.p1.deck = [front.cardId, ...s.players.p1.deck]
        const oppView = viewFor(s, { kind: "player", pid: "p2" })
        const raw = JSON.stringify(oppView)
        assert(!raw.includes(front.cardId), `${front.cardId} 相手視点: 手札・デッキの表番号が相手に見えない`)
        assert(!raw.includes(back.cardId), `${front.cardId} 相手視点: 手札・デッキの裏番号が相手に見えない`)

        // 手札選択の pendingChoice 中も maskPendingChoiceForOpponent で漏れない
        playMagicViaAction(s, "p1", H_HAND_PICK_MAGIC)
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", `${front.cardId} 相手視点: 手札選択待ちが出る`)
        const oppChoiceView = viewFor(s, { kind: "player", pid: "p2" })
        const choiceRaw = JSON.stringify(oppChoiceView.pendingChoice) + JSON.stringify(oppChoiceView.cardPick ?? null)
        assert(!choiceRaw.includes(front.cardId), `${front.cardId} 相手視点(pendingChoice): 表番号が漏れない`)
        assert(!choiceRaw.includes(back.cardId), `${front.cardId} 相手視点(pendingChoice): 裏番号が漏れない`)
        finishAfterRebirthChoice(s, false)
        expectFlips(s, 0, `${front.cardId} 相手視点`)
    }
}

assert(totalObservedFlipEvents === totalExpectedFlips, `全体の裏返り回数(${totalExpectedFlips})と flip 出来事数(${totalObservedFlipEvents})が一致`)

// 合成カードを掃除
for (const id of REGISTERED_TEMP_IDS) CARD_DB.delete(id)

console.log(`=== 集計：対象カード ${FRONT_CARDS.length} 枚 / 検証場面 ${scenarioCount} 件 / 飛ばし ${skipped.length} 件 ===`)
if (skipped.length > 0) {
    for (const sk of skipped) console.log(`  SKIP: ${sk.cardId} [${sk.item}] ${sk.reason}`)
}
console.log("part2431 OK")
