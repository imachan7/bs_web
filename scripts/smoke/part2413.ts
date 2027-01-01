// smoke パート2413（《転醒》のコアの移動と合体ブレイヴ：場を離れるときの転醒・Lvコスト増・ソウルコアの誘発・予告・異魔神。Q1284・Q1285・Q1291・Q1292・Q1315・Q29459・Q30230）
import { act, assert, createGame, createInstance, getCard, resolveAction, type CardInstance, type GameState, type PlayerId } from "./helpers"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { countOf } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveBp } from "../../shared/rules"
import type { CardData, Color, EffectAction, EffectDef, RebirthCores, RebirthDef, RebirthPay, RebirthWhen } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BLUE_VANILLA = "BS01-085" // ガリレオ（青・コスト1・バニラ）

// テスト用の両面カード組を CARD_DB へ登録する補助
function registerPair(
    id: string,
    opts: {
        frontType?: "spirit" | "nexus"
        backType?: "spirit" | "nexus"
        backNexusKind?: "normal" | "grandwalker"
        color?: Color
        frontLevels?: CardData["levels"]
        backLevels?: CardData["levels"]
        family?: string[]
        when: [RebirthWhen, ...RebirthWhen[]]
        cores?: RebirthCores
        pay?: RebirthPay | null
        rebirthLevels?: [number, ...number[]]
        countMax?: 3 | 5
        frontEffects?: EffectDef[]
        backEffects?: EffectDef[]
    },
): { frontId: string; backId: string } {
    const frontId = `TEST-P2413-${id}(A)`
    const backId = `TEST-P2413-${id}(B)`
    const color = opts.color ?? "red"
    const frontType = opts.frontType ?? "spirit"
    const backType = opts.backType ?? "spirit"
    const rebirth: RebirthDef = {
        name: "転醒",
        levels: opts.rebirthLevels ?? [1, 2],
        countMax: opts.countMax ?? 3,
        when: opts.when,
        cores: opts.cores ?? { type: "none" },
        pay: opts.pay ?? null,
    }
    const front: CardData = {
        cardId: frontId,
        name: `テスト表${id}`,
        type: frontType,
        colors: [color],
        cost: 3,
        reduction: [],
        family: opts.family ?? ["起幻"],
        levels: opts.frontLevels ?? (frontType === "nexus" ? [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }] : [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 5000 }]),
        symbol: [color],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: opts.frontEffects ?? [],
        face: "front",
        backFace: backId,
        rebirth: [rebirth],
    } as CardData
    const back: CardData = {
        cardId: backId,
        name: `テスト裏${id}`,
        type: backType,
        ...(backType === "nexus" && opts.backNexusKind ? { nexusKind: opts.backNexusKind } : {}),
        colors: [color],
        cost: 5,
        reduction: [],
        family: opts.family ?? ["起幻"],
        levels: opts.backLevels ?? (backType === "nexus" ? [{ level: 1, cores: 0, bp: 0 }] : [{ level: 1, cores: 1, bp: 7000 }, { level: 2, cores: 3, bp: 10000 }]),
        symbol: [color],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: opts.backEffects ?? [],
        face: "back",
        frontFace: frontId,
        countOnFlip: 1,
    } as CardData
    CARD_DB.set(frontId, front)
    CARD_DB.set(backId, back)
    return { frontId, backId }
}

function makeState(interactive = false): GameState {
    const s = createGame("rebirth-test", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 10 }, p2: { [VANILLA]: 10 } })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 5
    s.players.p2.reserve = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

const BRAVE = "TEST-P2413-BRAVE"
CARD_DB.set(BRAVE, {
    ...getCard(VANILLA), cardId: BRAVE, name: "テストブレイヴ", type: "brave", braveKind: "normal", cost: 3, symbol: [],
    levels: [{ level: 1, cores: 1, bp: 2000 }], braveLevels: [{ level: 1, cores: 0, bp: 2000 }], braveCondition: { minCost: 3 }, effects: [],
} as unknown as CardData)
const IMAJIN = "TEST-P2413-IMAJIN"
CARD_DB.set(IMAJIN, { ...getCard("BS35-067"), cardId: IMAJIN, effects: [], braveSlots: { left: { minCost: 3 }, right: { minCost: 3 } } } as unknown as CardData)

const leavePair = (id: string, cores: RebirthCores, o: Partial<Parameters<typeof registerPair>[1]> = {}) =>
    registerPair(id, { when: [{ on: "selfLeavesField", by: "opponentEffect" }], cores, ...o })
const ATTACKS: [RebirthWhen] = [{ on: "selfAttacks", requireOwnBurstSet: false }]
function combine(s: GameState, host: CardInstance): CardInstance {
    const b = createInstance(BRAVE, s.turn, 0)
    attachBrave(s, "p1", host, b)
    return b
}
const isCombined = (h: CardInstance, b: CardInstance): boolean => (h.braveRefs ?? []).some((r) => r.instanceId === b.instanceId)
const preview = (s: GameState) => viewFor(s, { kind: "player", pid: "p1" }).cardPick?.cards[0]?.rebirth
const VANISH: EffectAction = { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", count: 1 }

console.log("=== 1. 合体スピリットが相手の効果で場を離れるときの転醒：ブレイヴもコアもそのまま（Q1284・Q1291） ===")
for (const [name, act1, cores, coresLeft] of [
    ["破壊", { type: "destroy", count: 1 }, { type: "none" }, 2],
    ["手札戻し", { type: "return", to: "hand", count: 1 }, { type: "none" }, 2],
    ["消滅", VANISH, { type: "voidCore" }, 1],
] as [string, EffectAction, RebirthCores, number][]) {
    const p = leavePair(`LEAVE-${name}`, cores)
    const s = makeState()
    const h = putSpirit(s, "p1", p.frontId, name === "消滅" ? 1 : 2)
    const b = combine(s, h)
    resolveAction(s, "p2", putSpirit(s, "p2", VANILLA, 1), act1)
    assert(h.cardId === p.backId && isCombined(h, b) && h.cores === coresLeft && countOf(s, "p1") === 1, `${name}：転醒して残り、ブレイヴは合体したまま（コア${coresLeft}個）`)
}

console.log("=== 2. コアが足りず中断：カウントは増えず、ブレイヴは残すか選べる（Q1285・Q1315） ===")
{
    const p = leavePair("SHORT", { type: "none" })
    const s = makeState(true)
    const h = putSpirit(s, "p1", p.frontId, 1)
    const b = combine(s, h)
    resolveAction(s, "p2", putSpirit(s, "p2", VANILLA, 1), VANISH)
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.braveKeep?.instanceId === b.instanceId, "消滅した後、ブレイヴを残すか聞く")
    act(s, "p1", { type: "resolveChoice", option: "残す" })
    assert(s.players.p1.field.spirits.includes(b) && b.cores === 1, "残したブレイヴはスピリット状態になる")
    assert(s.players.p1.trashCards.includes(p.frontId) && countOf(s, "p1") === 0, "裏返したカードは表の番号でトラッシュへ、カウントは0のまま")
}

console.log("=== 3. 裏がネクサスで、Lvコストを上げられていて足りない（BS15-015。Q1315・Q29459） ===")
for (const raised of [true, false]) {
    const p = leavePair(`NEXUS-${raised}`, { type: "none" }, { backType: "nexus" })
    const s = makeState()
    putSpirit(s, "p1", p.frontId, 1)
    const src = putSpirit(s, "p2", raised ? "BS15-015" : VANILLA, 9)
    resolveAction(s, "p2", src, VANISH)
    assert(s.players.p1.field.nexuses.length === (raised ? 0 : 1) && countOf(s, "p1") === (raised ? 0 : 1), raised ? "足りなければ消滅し、カウントも増えない" : "上げられていなければネクサスとして残る")
}

console.log("=== 4. 予告：Lvコストの増減と、付いたままのブレイヴを数える（Q30230） ===")
{
    const p = registerPair("PRE-COST", { frontType: "nexus", when: [{ on: "ownAttacks", kind: "spirit", filter: { color: "red" } }], cores: { type: "voidCore" } })
    const s = makeState(true)
    putNexus(s, "p1", p.frontId, 0)
    const atk = putSpirit(s, "p1", VANILLA, 3)
    putSpirit(s, "p2", "BS09-017", 9)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(preview(s)?.willDeplete === true, "Lvコスト+1なら、ボイドから1個置いても「消滅します」と出る")

    const p2 = registerPair("PRE-BRAVE", { when: ATTACKS })
    const s2 = makeState(true)
    const h2 = putSpirit(s2, "p1", p2.frontId, 1)
    combine(s2, h2)
    act(s2, "p1", { type: "attack", instanceId: h2.instanceId })
    const shown = preview(s2)?.afterBp
    act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    assert(shown === 9000 && effectiveBp(s2, "p1", h2) === shown, "予告のBPが、裏返した後の合体スピリットのBPと同じ")
}

console.log("=== 5. 裏が創界神：ソウルコアがリザーブに置かれたときの手札召喚も、転醒時と並ぶ（CB09-037） ===")
{
    const p = registerPair("SOUL", { backType: "nexus", backNexusKind: "grandwalker", when: ATTACKS, cores: { type: "allToReserve" } })
    Object.assign(getCard(p.backId), { oracle: { targets: [{ color: "red" }], limit: null } })
    const s = makeState(true)
    const h = putSpirit(s, "p1", p.frontId, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: h.instanceId }
    h.soulCoreOn = true
    s.players.p1.hand = ["CB09-037"]
    act(s, "p1", { type: "attack", instanceId: h.instanceId })
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(h.cardId === p.backId && s.players.p1.field.grandwalkers.includes(h), "先に裏返し終えている")
    assert(s.pendingChoice?.options?.some((o) => o.includes(getCard("CB09-037").name)) === true, "手札の召喚を聞く")
}

console.log("=== 6. 2体と合体中の異魔神：条件を外れた側だけ分離し、もう1体とは合体したまま（Q1292） ===")
for (const lost of [true, false]) {
    const p = registerPair(`IMAJIN-${lost}`, { when: ATTACKS })
    if (lost) getCard(p.backId).cost = 1
    const s = makeState()
    const h = putSpirit(s, "p1", p.frontId, 2)
    const other = putSpirit(s, "p1", p.frontId, 2)
    const b = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", h, b, { slot: "left" })
    attachBrave(s, "p1", other, b, { slot: "right" })
    act(s, "p1", { type: "attack", instanceId: h.instanceId })
    assert(isCombined(h, b) === !lost && isCombined(other, b) && s.players.p1.field.combinedBraves.includes(b), lost ? "転醒した側だけ外れる" : "条件を満たせば両方と合体したまま")
}

console.log("=== 7. コストを払う転醒：使うと決めたら二度聞かず、共通の支払い画面で払う（COST_MODEL §12） ===")
{
    const p = registerPair("PAY", { when: ATTACKS, pay: { type: "cost", cost: 1 } })
    const start = (): { s: GameState; h: CardInstance } => {
        const s = makeState(true)
        const h = putSpirit(s, "p1", p.frontId, 2)
        act(s, "p1", { type: "attack", instanceId: h.instanceId })
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        return { s, h }
    }
    const a = start()
    assert(a.s.pendingChoice?.effectCostPay?.need === 1, "選んだら、すぐ支払い画面になる")
    const reserve = a.s.players.p1.reserve
    act(a.s, "p1", { type: "resolveChoice", option: "支払う" })
    assert(a.h.cardId === p.backId && a.h.cores === 2 && a.s.players.p1.reserve === reserve - 1 && a.s.players.p1.trashCores === 1, "おまかせならリザーブから払い、転醒する")

    const b = start()
    act(b.s, "p1", { type: "resolveChoice", option: "支払う", paySources: [{ instanceId: b.h.instanceId, count: 1 }] })
    assert(b.h.cardId === p.backId && b.h.cores === 1 && b.s.players.p1.reserve === reserve, "フィールドのコアを選んでも払える")

    const c = start()
    act(c.s, "p1", { type: "resolveChoice" })
    assert(c.h.cardId === p.frontId && countOf(c.s, "p1") === 0 && c.s.players.p1.reserve === reserve, "支払い画面でやめると、払わず転醒もしない")
}
{
    const p = registerPair("PAY-EXCLUDE", { when: ATTACKS, pay: { type: "excludeOwnTrash", pick: { color: "red" }, count: 1 } })
    const s = makeState(true)
    const h = putSpirit(s, "p1", p.frontId, 2)
    s.players.p1.trashCards = [VANILLA, VANILLA, BLUE_VANILLA]
    act(s, "p1", { type: "attack", instanceId: h.instanceId })
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice?.options?.includes("発動する") !== true, "トラッシュを除外する転醒でも、二度聞かない")
}

console.log("すべてのチェックに合格しました 🎉（part2413）")
