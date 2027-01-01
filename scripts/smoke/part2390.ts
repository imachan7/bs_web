// smoke パート2390（転醒編4段目：《転醒》の発動・15種類のきっかけ・同時転醒制限・コア移動・支払い・場離れ・アタック時裏返し・CPU）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    placeBurst,
    resolveAction,
    runTurnStart,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { pumpAiSync } from "../../server/src/ai/runner"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { addCount, countOf } from "../../server/src/logic/count"
import { destroyNexus, destroySpirit } from "../../server/src/logic/removal"
import { attachBrave, flushBraveKeeps } from "../../server/src/logic/brave"
import { vanishNexus } from "../../server/src/logic/nexusVanish"
import { exhaustSpirit, refreshSpirit } from "../../server/src/logic/state/exhaust"
import { millDeck, excludeFromDeckCards } from "../../server/src/logic/zones/mill"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import { beginMagicUse, finishMagicUseOrDefer } from "../../server/src/logic/magic/inUse"
import { fireLifeReducedByEffect } from "../../server/src/logic/lifeReducedTriggers"
import { effectiveBp } from "../../shared/rules"
import { validateRebirthFlash } from "../../server/src/logic/rebirth"
import type { CardData, Color, EffectDef, RebirthCores, RebirthDef, RebirthPay, RebirthWhen } from "../../server/src/type"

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
    const frontId = `TEST-P2390-${id}(A)`
    const backId = `TEST-P2390-${id}(B)`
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

// ============================================================
console.log("=== 1. 15種類のきっかけ（動く / 動かない） ===")
// ============================================================

// 1-1. selfAttacks（requireOwnBurstSet: false / true）
{
    const p1 = registerPair("SELF_ATK", { when: [{ on: "selfAttacks", requireOwnBurstSet: false }] })
    const p2 = registerPair("SELF_ATK_BURST", { when: [{ on: "selfAttacks", requireOwnBurstSet: true }] })

    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", p1.frontId, 1)
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(sp1.cardId === p1.backId && countOf(s1, "p1") === 1, "selfAttacks: アタックで転醒する")

    // requireOwnBurstSet: true でバースト未セット → 転醒しない
    const s2 = makeState(false)
    const sp2 = putSpirit(s2, "p1", p2.frontId, 1)
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(sp2.cardId === p2.frontId, "selfAttacks(requireOwnBurstSet): バースト未セットでは転醒しない")

    // requireOwnBurstSet: true でバーストセット済み → 転醒する
    const s3 = makeState(false)
    placeBurst(s3, "p1", VANILLA)
    const sp3 = putSpirit(s3, "p1", p2.frontId, 1)
    act(s3, "p1", { type: "attack", instanceId: sp3.instanceId })
    assert(sp3.cardId === p2.backId, "selfAttacks(requireOwnBurstSet): バーストセット済みで転醒する")
}

// 1-2. ownAttacks（kind: "spirit"）
{
    const p = registerPair("OWN_ATK_SP", {
        frontType: "nexus",
        backType: "spirit",
        when: [{ on: "ownAttacks", kind: "spirit", filter: { color: "red" } }],
        cores: { type: "voidCore" },
    })
    const s1 = makeState(false)
    const nx = putNexus(s1, "p1", p.frontId, 0)
    const blue = putSpirit(s1, "p1", BLUE_VANILLA, 1)
    act(s1, "p1", { type: "attack", instanceId: blue.instanceId })
    assert(nx.cardId === p.frontId, "ownAttacks(spirit): 色違いのアタックでは転醒しない")

    const s2 = makeState(false)
    const nx2 = putNexus(s2, "p1", p.frontId, 0)
    const red = putSpirit(s2, "p1", VANILLA, 1)
    act(s2, "p1", { type: "attack", instanceId: red.instanceId })
    assert(nx2.cardId === p.backId && s2.players.p1.field.spirits.includes(nx2) && nx2.cores === 1, "ownAttacks(spirit): 赤スピリットのアタックで転醒しボイドコア+1でスピリット化")
}

// 1-3. ownAttacks（kind: "grandwalker"）
{
    const gwId = "TEST-P2390-GW"
    CARD_DB.set(gwId, {
        cardId: gwId,
        name: "創界神ラクシュミー",
        type: "nexus",
        nexusKind: "grandwalker",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    } as unknown as CardData)
    const p = registerPair("OWN_ATK_GW", {
        frontType: "nexus",
        backType: "spirit",
        when: [{ on: "ownAttacks", kind: "grandwalker", name: "創界神ラクシュミー" }],
        cores: { type: "voidCore" },
    })
    const s = makeState(false)
    const nx = putNexus(s, "p1", p.frontId, 0)
    const gw = createInstance(gwId, s.turn, 1)
    gw.tenshin = { bp: 10000, until: "turn" }
    s.players.p1.field.grandwalkers.push(gw)
    act(s, "p1", { type: "attack", instanceId: gw.instanceId })
    assert(nx.cardId === p.backId, "ownAttacks(grandwalker): 創界神のアタックで転醒する")
}

// 1-4. lifeReduced（own / opponent / both）＋カウント上限（countMax）
{
    const pOwn = registerPair("LIFE_OWN", { when: [{ on: "lifeReduced", side: "own" }], countMax: 3 })
    const pOpp = registerPair("LIFE_OPP", { when: [{ on: "lifeReduced", side: "opponent" }], countMax: 3 })

    const s1 = makeState(false)
    const spOwn = putSpirit(s1, "p1", pOwn.frontId, 1)
    const spOpp = putSpirit(s1, "p2", pOpp.frontId, 1)
    s1.players.p1.life -= 1
    fireLifeReducedByEffect(s1, "p1", "p2", 1, "spirit", null)
    assert(spOwn.cardId === pOwn.backId, "lifeReduced(own): 自分のライフ減少で転醒する")
    assert(spOpp.cardId === pOpp.backId, "lifeReduced(opponent): 相手のライフ減少で転醒する")

    // カウント超過では転醒しない
    const s2 = makeState(false)
    addCount(s2, "p1", 4)
    const spOver = putSpirit(s2, "p1", pOwn.frontId, 1)
    s2.players.p1.life -= 1
    fireLifeReducedByEffect(s2, "p1", "p2", 1, "spirit", null)
    assert(spOver.cardId === pOwn.frontId, "lifeReduced: カウントが上限を超えていると転醒しない")
}

// 1-5. ownLifeIncreased（指定系統の効果でライフ増加）
{
    const p = registerPair("LIFE_INC", { when: [{ on: "ownLifeIncreased", family: "起幻" }] })
    const kigenSrcId = "TEST-P2390-KIGEN-SRC"
    CARD_DB.set(kigenSrcId, {
        ...getCard(VANILLA),
        cardId: kigenSrcId,
        name: "起幻ライフ増",
        family: ["起幻"],
        effects: [],
    })
    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", p.frontId, 1)
    const nonKigen = putSpirit(s1, "p1", VANILLA, 1)
    resolveAction(s1, "p1", nonKigen, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(sp1.cardId === p.frontId, "ownLifeIncreased: 系統が違う効果のライフ増加では転醒しない")

    const kigen = putSpirit(s1, "p1", kigenSrcId, 1)
    resolveAction(s1, "p1", kigen, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(sp1.cardId === p.backId, "ownLifeIncreased: 起幻を持つ効果のライフ増加で転醒する")
}

// 1-6. opponentSpiritGone（Q8187・Q8317：相手自身が消滅/破壊したときも含む）
{
    const p = registerPair("OPP_GONE", { when: [{ on: "opponentSpiritGone" }] })
    // 相手が自分のスピリットを消滅させた
    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", p.frontId, 1)
    const oppSp1 = putSpirit(s1, "p2", VANILLA, 1)
    destroySpirit(s1, "p2", oppSp1.instanceId, "deplete")
    assert(sp1.cardId === p.backId, "opponentSpiritGone(Q8187/Q8317): 相手自身の消滅でも転醒する")

    // 相手が自分のスピリットを効果で破壊した
    const s2 = makeState(false)
    const sp2 = putSpirit(s2, "p1", p.frontId, 1)
    const oppSp2 = putSpirit(s2, "p2", VANILLA, 1)
    destroySpirit(s2, "p2", oppSp2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sp2.cardId === p.backId, "opponentSpiritGone(Q8187/Q8317): 相手自身の破壊でも転醒する")
}

// 1-7. ownDestroysOpponent
{
    const p = registerPair("OWN_DEST", { when: [{ on: "ownDestroysOpponent", filter: { color: "red" } }] })
    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", p.frontId, 1)
    const blueKiller = putSpirit(s1, "p1", BLUE_VANILLA, 1)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    destroySpirit(s1, "p2", opp1.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceInstanceId: blueKiller.instanceId })
    assert(sp1.cardId === p.frontId, "ownDestroysOpponent: 色違いのスピリット破壊では転醒しない")

    const redKiller = putSpirit(s1, "p1", VANILLA, 1)
    const opp2 = putSpirit(s1, "p2", VANILLA, 1)
    destroySpirit(s1, "p2", opp2.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceInstanceId: redKiller.instanceId })
    assert(sp1.cardId === p.backId, "ownDestroysOpponent: 自分の赤スピリットの効果で相手破壊で転醒する")
}

// 1-8. exhausted（Q8202・Q8343：アタック・ブロック疲労も含む）
{
    const pOwnEx = registerPair("EX_OWN", { when: [{ on: "exhausted", side: "own", filter: { color: "red" } }] })
    const pOppEx = registerPair("EX_OPP", { when: [{ on: "exhausted", side: "opponent", filter: { color: "red" } }] })

    // 効果による疲労
    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", pOwnEx.frontId, 1)
    const ally = putSpirit(s1, "p1", VANILLA, 1)
    exhaustSpirit(s1, "p1", ally, { kind: "effect", source: { actorPid: "p2", sourceType: "spirit", sourceColors: ["green"], sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "targeted", pierce: null } })
    assert(sp1.cardId === pOwnEx.backId, "exhausted: 効果による疲労で転醒する")

    // Q8202: アタックによる疲労で相手側の exhausted(opponent) が反応する
    const s2 = makeState(false)
    const atk = putSpirit(s2, "p1", VANILLA, 1)
    const oppWatcher = putSpirit(s2, "p2", pOppEx.frontId, 1)
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(oppWatcher.cardId === pOppEx.backId, "exhausted(Q8202): アタック宣言の疲労で転醒する")

    // Q8343: ブロックによる疲労で反応する
    const s3 = makeState(false)
    const atk3 = putSpirit(s3, "p1", BLUE_VANILLA, 1)
    const blk3 = putSpirit(s3, "p2", VANILLA, 1)
    const p1Watcher = putSpirit(s3, "p1", pOppEx.frontId, 1)
    act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "block", instanceId: blk3.instanceId })
    assert(p1Watcher.cardId === pOppEx.backId, "exhausted(Q8343): ブロック宣言の疲労で転醒する")
}

// 1-9. ownBlocksOrRefreshed（Q23098「ブロックするか効果で回復したとき」。リフレッシュステップは不可）
{
    const p = registerPair("REFRESH", { when: [{ on: "ownBlocksOrRefreshed", filter: { color: "red" } }] })
    // リフレッシュステップでは転醒しない
    const s1 = makeState(false)
    s1.phase = "start"
    const sp1 = putSpirit(s1, "p1", p.frontId, 1)
    const ally1 = putSpirit(s1, "p1", VANILLA, 1)
    ally1.isRested = true
    runTurnStart(s1)
    assert(sp1.cardId === p.frontId && !ally1.isRested, "ownBlocksOrRefreshed(Q23098): リフレッシュステップの回復では転醒しない")

    // 効果による回復では転醒する
    ally1.isRested = true
    refreshSpirit(s1, "p1", ally1, "spirit")
    assert(sp1.cardId === p.backId, "ownBlocksOrRefreshed(Q23098): 効果による回復で転醒する")

    // ブロックしただけでも転醒する。条件に合わないスピリットのブロックでは転醒しない
    const nonRed = "TEST-P2390-WHITE"
    CARD_DB.set(nonRed, { ...getCard(VANILLA), cardId: nonRed, name: "白のテスト", colors: ["white"] })
    for (const [blocker, flips] of [[VANILLA, true], [nonRed, false]] as const) {
        const s2 = makeState(false)
        s2.turnPlayer = "p2"
        s2.priorityPlayer = "p2"
        s2.phase = "attack"
        const self = putSpirit(s2, "p1", p.frontId, 1)
        const blk = putSpirit(s2, "p1", blocker, 1)
        const atk = putSpirit(s2, "p2", VANILLA, 1)
        act(s2, "p2", { type: "attack", instanceId: atk.instanceId })
        act(s2, "p1", { type: "pass" })
        act(s2, "p2", { type: "pass" })
        act(s2, "p1", { type: "block", instanceId: blk.instanceId })
        assert((self.cardId === p.backId) === flips, `ownBlocksOrRefreshed(Q23098): ${getCard(blocker).name}のブロックで転醒${flips ? "する" : "しない"}`)
    }

    // 公開中の3枚（「自分の白のスピリットがブロック/効果で回復した」）も、ブロックで転醒を選べる
    const whiteKigen = "TEST-P2390-WHITE-KIGEN"
    CARD_DB.set(whiteKigen, { ...getCard(VANILLA), cardId: whiteKigen, name: "白起幻のテスト", colors: ["white"], family: ["起幻"] })
    for (const cardId of ["BS52-063", "BS52-TX02", "BS53-038"]) {
        const s3 = makeState(true)
        s3.turnPlayer = "p2"
        s3.priorityPlayer = "p2"
        s3.phase = "attack"
        const self = createInstance(cardId, 0, 5)
        if (getCard(cardId).type === "nexus") s3.players.p1.field.nexuses.push(self)
        else s3.players.p1.field.spirits.push(self)
        const blk = putSpirit(s3, "p1", whiteKigen, 1)
        const atk = putSpirit(s3, "p2", VANILLA, 1)
        act(s3, "p2", { type: "attack", instanceId: atk.instanceId })
        act(s3, "p1", { type: "pass" })
        act(s3, "p2", { type: "pass" })
        act(s3, "p1", { type: "block", instanceId: blk.instanceId })
        assert(s3.pendingChoice?.pid === "p1" && JSON.stringify(s3.pendingChoice).includes("転醒"), `${cardId}(Q23098): 白のスピリットのブロックで転醒を選べる`)
    }
}

// 1-10. ownBurstActivated
{
    const burstId = "TEST-P2390-BURST"
    CARD_DB.set(burstId, {
        ...getCard(VANILLA),
        cardId: burstId,
        name: "テストバースト",
        effects: [{ id: "b1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } }],
    })
    const p = registerPair("BURST_ACT", { when: [{ on: "ownBurstActivated" }] })
    const s = makeState(false)
    const sp = putSpirit(s, "p1", p.frontId, 1)
    placeBurst(s, "p1", burstId)
    activateBurstCard(s, "p1", burstId, "set", true)
    assert(sp.cardId === p.backId, "ownBurstActivated: 自分のバースト発動後に転醒する")
}

// 1-11. trashGained（黄の起幻カードが増えた）
{
    const yellowKigenId = "TEST-P2390-YK"
    CARD_DB.set(yellowKigenId, { ...getCard(VANILLA), cardId: yellowKigenId, name: "黄起幻", colors: ["yellow"], family: ["起幻"] })
    const p = registerPair("TRASH_GAIN", {
        frontType: "nexus",
        backType: "spirit",
        when: [{ on: "trashGained", pick: { color: "yellow", family: "起幻" } }],
        cores: { type: "voidCore" },
    })
    const s = makeState(false)
    const nx = putNexus(s, "p1", p.frontId, 0)
    // 赤の非起幻カードがトラッシュに行っても転醒しない
    s.players.p1.deck = [VANILLA, VANILLA]
    millDeck(s, "p1", 1, "p2")
    assert(nx.cardId === p.frontId, "trashGained: 条件に合わないカードでは転醒しない")
    // 黄の起幻カードがトラッシュに行くと転醒する
    s.players.p1.deck = [yellowKigenId, VANILLA]
    millDeck(s, "p1", 1, "p2")
    assert(nx.cardId === p.backId, "trashGained: 条件に合うカードがトラッシュに増えて転醒する")
}

// 1-12. opponentDeckDiscarded（自分のアタックステップでの破棄/除外）
{
    const p = registerPair("OPP_MILL", { when: [{ on: "opponentDeckDiscarded" }] })
    // メインステップでは転醒しない
    const s1 = makeState(false)
    s1.phase = "main"
    const sp1 = putSpirit(s1, "p1", p.frontId, 1)
    millDeck(s1, "p2", 1, "p1")
    assert(sp1.cardId === p.frontId, "opponentDeckDiscarded: メインステップでは転醒しない")

    // 自分のアタックステップの破棄で転醒する
    s1.phase = "attack"
    millDeck(s1, "p2", 1, "p1")
    assert(sp1.cardId === p.backId, "opponentDeckDiscarded: 自分のアタックステップのデッキ破棄で転醒する")

    // 自分のアタックステップのデッキ除外でも転醒する
    const s2 = makeState(false)
    const sp2 = putSpirit(s2, "p1", p.frontId, 1)
    excludeFromDeckCards(s2, "p2", [VANILLA], true)
    assert(sp2.cardId === p.backId, "opponentDeckDiscarded: 自分のアタックステップのデッキ除外で転醒する")
}

// 1-13. selfBattleEnd
{
    const p = registerPair("BATTLE_END", { when: [{ on: "selfBattleEnd" }] })
    const s = makeState(false)
    const sp = putSpirit(s, "p1", p.frontId, 1)
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(sp.cardId === p.backId, "selfBattleEnd: バトル終了時に転醒する")
}

// 1-14. selfBlockedBy（minCores: 2）
{
    const p = registerPair("BLOCKED_2", { when: [{ on: "selfBlockedBy", minCores: 2 }] })
    // コア1個のブロッカーでは転醒しない
    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", p.frontId, 2)
    const blk1 = putSpirit(s1, "p2", VANILLA, 1)
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    act(s1, "p2", { type: "pass" })
    act(s1, "p1", { type: "pass" })
    act(s1, "p2", { type: "block", instanceId: blk1.instanceId })
    assert(sp1.cardId === p.frontId, "selfBlockedBy: コア1個のブロッカーでは転醒しない")

    // コア2個のブロッカーで転醒する
    const s2 = makeState(false)
    const sp2 = putSpirit(s2, "p1", p.frontId, 2)
    const blk2 = putSpirit(s2, "p2", VANILLA, 2)
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "block", instanceId: blk2.instanceId })
    assert(sp2.cardId === p.backId, "selfBlockedBy: コア2個以上のブロッカーで転醒する")
}

// 1-15. flashTiming（BS52-034：フラッシュ効果ではないのでフラッシュ使用禁止でも使える）
{
    const p = registerPair("FLASH_REB", {
        when: [{ on: "flashTiming" }],
        pay: { type: "cost", cost: 1 },
    })
    const s = makeState(false)
    const sp = putSpirit(s, "p1", p.frontId, 1)
    // メインステップでは使えない
    s.phase = "main"
    assert(validateRebirthFlash(s, "p1", sp.instanceId) !== null, "flashTiming: メインステップでは使えない")

    // アタックステップのフラッシュタイミングで「相手はフラッシュ効果を使えない」を受けていても使える
    s.phase = "attack"
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const noFlashId = "TEST-P2390-NO-FLASH"
    CARD_DB.set(noFlashId, {
        ...getCard(VANILLA),
        cardId: noFlashId,
        name: "フラッシュ禁止",
        effects: [{ id: "nf1", kind: "magicRestriction", levels: [1], restriction: "noFlashOpponent" }],
    })
    putSpirit(s, "p2", noFlashId, 1)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    const resBefore = s.players.p1.reserve
    act(s, "p1", { type: "rebirthFlash", instanceId: sp.instanceId })
    assert(sp.cardId === p.backId && s.players.p1.reserve === resBefore - 1, "flashTiming: フラッシュ効果禁止中でも1コスト払って転醒できる")
}

// ============================================================
console.log("=== 2. 同時転醒制限（Q1279）と cardPickView ===")
// ============================================================
{
    const pA = registerPair("SIM_A", { when: [{ on: "ownAttacks", kind: "spirit", filter: {} }], cores: { type: "voidCore" } })
    const pB = registerPair("SIM_B", {
        when: [{ on: "ownAttacks", kind: "spirit", filter: {} }],
        frontType: "nexus",
        backType: "spirit",
        cores: { type: "none" }, // コア0で裏返るので willDeplete: true（Q1315）
    })
    const s = makeState(true)
    const a = putSpirit(s, "p1", pA.frontId, 1)
    const b = putNexus(s, "p1", pB.frontId, 0)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })

    // 1つの選択待ちに2枚が束ねられ、cardPickView に必要情報が載っている
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "Q1279: 同時条件の2枚が1つの選択に束ねられる")
    const view = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(view !== undefined && view.cards.length === 2, "cardPickView: 候補2枚が載っている")
    assert(view!.ask.includes("アタックしたとき"), "cardPickView: 見出しにきっかけが入っている")
    assert(view!.others.includes("転醒しない"), "cardPickView: 「転醒しない」が others にある")
    const infoA = view!.cards.find((c) => c.rebirth?.instanceId === a.instanceId)?.rebirth
    const infoB = view!.cards.find((c) => c.rebirth?.instanceId === b.instanceId)?.rebirth
    assert(infoA?.backCardId === pA.backId && infoA.afterLevel === 1 && infoA.afterBp === 7000 && !infoA.willDeplete, "cardPickView: 候補Aの裏番号・Lv・BP・非消滅が正しい")
    assert(infoB?.backCardId === pB.backId && infoB.willDeplete === true, "cardPickView(Q1315): 候補Bのコア不足消滅フラグが true")

    // 候補Aを選ぶとAだけ裏返り、Bはその出来事ではもう使えない
    act(s, "p1", { type: "resolveChoice", option: view!.cards[0]!.key })
    assert(a.cardId === pA.backId && b.cardId === pB.frontId && s.pendingChoice === null, "Q1279: 選んだ1枚だけ裏返り、残り1枚は再提示されない")

    // 「転醒しない」を選べば両方裏返らない
    const s2 = makeState(true)
    const a2 = putSpirit(s2, "p1", pA.frontId, 1)
    const b2 = putNexus(s2, "p1", pB.frontId, 0)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    act(s2, "p1", { type: "resolveChoice", option: "転醒しない" })
    assert(a2.cardId === pA.frontId && b2.cardId === pB.frontId && s2.pendingChoice === null, "Q1279: 「転醒しない」でどちらも裏返らない")

    // 両者が同じ出来事で条件を満たしたとき、ターンプレイヤーが順番を決める
    const pBoth = registerPair("BOTH_LIFE", { when: [{ on: "lifeReduced", side: "both" }] })
    const s3 = makeState(true)
    const p1Sp = putSpirit(s3, "p1", pBoth.frontId, 1)
    const p2Sp = putSpirit(s3, "p2", pBoth.frontId, 1)
    s3.players.p2.life -= 1
    fireLifeReducedByEffect(s3, "p2", "p1", 1, "spirit", null)
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.pid === "p1" && (s3.pendingChoice.options?.length ?? 0) === 2, "Q1279: 両者同時達成時はターンプレイヤーが順番を決める")
    // ターンプレイヤーが順番を選び、1人目・2人目が順に解決する
    while (s3.pendingChoice) {
        const pc = s3.pendingChoice
        act(s3, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
    }
    assert(p1Sp.cardId === pBoth.backId && p2Sp.cardId === pBoth.backId, "Q1279: 両者の転醒が順番に解決する")
}

// ============================================================
console.log("=== 3. コア移動（RebirthCores：soulCore / ownCore / voidCore / allToReserve） ===")
// ============================================================
{
    // soulCore（Q23094: リザーブから強制移動 / Q1284・Q30230: 動かせなくても裏返る / ライフから動かしてバースト発動）
    const pSoul = registerPair("CORE_SOUL", { when: [{ on: "selfAttacks", requireOwnBurstSet: false }], cores: { type: "soulCore" } })
    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", pSoul.frontId, 1)
    s1.players.p1.soulCore = { zone: "reserve" }
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    const sc1 = s1.players.p1.soulCore as GameState["players"]["p1"]["soulCore"]
    assert(sp1.cardId === pSoul.backId && sp1.cores === 2 && sc1?.zone === "instance" && sc1.instanceId === sp1.instanceId, "soulCore(Q23094): リザーブのソウルコアを強制移動")

    // Q1284・Q30230: ソウルコアが除外済みで動かせなくてもそのまま裏返る
    const s2 = makeState(false)
    const sp2 = putSpirit(s2, "p1", pSoul.frontId, 1)
    s2.players.p1.soulCore = { zone: "removed" }
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(sp2.cardId === pSoul.backId && sp2.cores === 1, "soulCore(Q1284/Q30230): ソウルコアが動かせなくても裏返る")

    // ライフのソウルコアを動かすとライフが減り、ライフ減少後バーストが発動する
    const lifeBurstId = "TEST-P2390-LIFE-BURST"
    CARD_DB.set(lifeBurstId, {
        ...getCard(VANILLA),
        cardId: lifeBurstId,
        name: "ライフ減少バースト",
        effects: [{ id: "lb1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } }],
    })
    const s3 = makeState(false)
    const sp3 = putSpirit(s3, "p1", pSoul.frontId, 1)
    s3.players.p1.soulCore = { zone: "life" }
    placeBurst(s3, "p1", lifeBurstId)
    const handBefore = s3.players.p1.hand.length
    act(s3, "p1", { type: "attack", instanceId: sp3.instanceId })
    assert(s3.players.p1.life === 4 && sp3.cardId === pSoul.backId && s3.players.p1.hand.length === handBefore + 1, "soulCore: ライフのソウルコア移動でライフ減少とバーストが起きる")

    // ownCore: 対話でフィールドのスピリットから取り、維持コア割れで消滅する
    const pOwnCore = registerPair("CORE_OWN", { when: [{ on: "selfAttacks", requireOwnBurstSet: false }], cores: { type: "ownCore" } })
    const s4 = makeState(true)
    const sp4 = putSpirit(s4, "p1", pOwnCore.frontId, 1)
    const donor = putSpirit(s4, "p1", VANILLA, 1)
    s4.players.p1.reserve = 0
    s4.players.p1.soulCore = { zone: "removed" }
    act(s4, "p1", { type: "attack", instanceId: sp4.instanceId })
    act(s4, "p1", { type: "resolveChoice", option: s4.pendingChoice!.options![0]! })
    const donorOpt = s4.pendingChoice!.options!.find((o) => o.includes("ロクケラトプス"))!
    act(s4, "p1", { type: "resolveChoice", option: donorOpt })
    assert(sp4.cardId === pOwnCore.backId && sp4.cores === 2 && !s4.players.p1.field.spirits.includes(donor), "ownCore: 選んだスピリットからコアを取り、維持コア割れで消滅する")

    // allToReserve（Q8277: 「コアは取り除けない」を受けていてもすべてリザーブへ）
    const pAll = registerPair("CORE_ALL", {
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        backType: "nexus",
        cores: { type: "allToReserve" },
    })
    const s5 = makeState(false)
    const sp5 = putSpirit(s5, "p1", pAll.frontId, 3)
    s5.players.p1.soulCore = { zone: "instance", instanceId: sp5.instanceId }
    sp5.soulCoreOn = true
    const coreProtId = "TEST-P2390-CORE-PROT"
    CARD_DB.set(coreProtId, {
        ...getCard(VANILLA),
        cardId: coreProtId,
        name: "コア保護",
        effects: [{ id: "cp1", kind: "globalConstraint", levels: [1], constraint: { type: "coresProtected", side: "own", by: "any" } }],
    })
    putSpirit(s5, "p1", coreProtId, 1)
    const res5 = s5.players.p1.reserve
    act(s5, "p1", { type: "attack", instanceId: sp5.instanceId })
    const sc5 = s5.players.p1.soulCore as GameState["players"]["p1"]["soulCore"]
    assert(sp5.cardId === pAll.backId && sp5.cores === 0 && s5.players.p1.reserve === res5 + 3 && sc5?.zone === "reserve", "allToReserve(Q8277): コア除去不可を受けていても全コアがリザーブへ戻る")
}

// ============================================================
console.log("=== 4. 支払い（RebirthPay：excludeOwnTrash / opponentLifeIfSymbolColors） ===")
// ============================================================
{
    // excludeOwnTrash
    const pEx = registerPair("PAY_EX", {
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        pay: { type: "excludeOwnTrash", pick: { color: "red" }, count: 1 },
    })
    const s1 = makeState(false)
    const sp1 = putSpirit(s1, "p1", pEx.frontId, 1)
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(sp1.cardId === pEx.frontId, "excludeOwnTrash: トラッシュに対象カードが無いと転醒できない")

    const s2 = makeState(false)
    s2.players.p1.trashCards = [VANILLA]
    const sp2 = putSpirit(s2, "p1", pEx.frontId, 1)
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(sp2.cardId === pEx.backId && s2.players.p1.excludedCards.includes(VANILLA), "excludeOwnTrash: トラッシュの1枚を除外して転醒する")

    // opponentLifeIfSymbolColors（SD57-TX01：5色未満はライフ減少なし、5色以上は必ず相手のライフ1個をトラッシュへ）
    const p5c = registerPair("PAY_5C", {
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        pay: { type: "opponentLifeIfSymbolColors", minColors: 5 },
    })
    const s3 = makeState(false)
    const sp3 = putSpirit(s3, "p1", p5c.frontId, 1)
    act(s3, "p1", { type: "attack", instanceId: sp3.instanceId })
    assert(sp3.cardId === p5c.backId && s3.players.p2.life === 5, "opponentLifeIfSymbolColors: 5色未満なら相手ライフを減らさず転醒する")

    const s4 = makeState(false)
    const sp4 = putSpirit(s4, "p1", p5c.frontId, 1)
    for (const c of ["purple", "green", "white", "yellow"] as Color[]) {
        const cid = `TEST-P2390-SYM-${c}`
        CARD_DB.set(cid, { ...getCard(VANILLA), cardId: cid, name: `シン${c}`, colors: [c], symbol: [c] })
        putSpirit(s4, "p1", cid, 1)
    }
    const oppTrashCoresBefore = s4.players.p2.trashCores
    act(s4, "p1", { type: "attack", instanceId: sp4.instanceId })
    assert(sp4.cardId === p5c.backId && s4.players.p2.life === 4 && s4.players.p2.trashCores === oppTrashCoresBefore + 1, "opponentLifeIfSymbolColors: 5色以上なら必ず相手ライフ1個をトラッシュに置いて転醒する")
}

// ============================================================
console.log("=== 5. フィールドを離れるとき（selfLeavesField：Q1299・Q1284・Q29459・Q1306・Q23094） ===")
// ============================================================
{
    const pOpp = registerPair("LEAVE_OPP", { when: [{ on: "selfLeavesField", by: "opponent" }] })
    const pOppEff = registerPair("LEAVE_EFF", { when: [{ on: "selfLeavesField", by: "opponentEffect" }] })

    // BP比べの負けは opponent のみ可、opponentEffect は不可
    const s1 = makeState(false)
    const spOpp = putSpirit(s1, "p1", pOpp.frontId, 1)
    const strong = putSpirit(s1, "p2", VANILLA, 3)
    destroySpirit(s1, "p1", spOpp.instanceId, "destroy", { bpCompare: true, battleOpponent: { pid: "p2", instanceId: strong.instanceId } })
    assert(spOpp.cardId === pOpp.backId && s1.players.p1.field.spirits.includes(spOpp), "selfLeavesField(opponent): BP比べの負けで転醒して残る")

    const s2 = makeState(false)
    const spEff = putSpirit(s2, "p1", pOppEff.frontId, 1)
    destroySpirit(s2, "p1", spEff.instanceId, "destroy", { bpCompare: true, battleOpponent: { pid: "p2", instanceId: strong.instanceId } })
    assert(!s2.players.p1.field.spirits.includes(spEff), "selfLeavesField(opponentEffect): BP比べの負けでは転醒できない")

    // Q1299: 裏返って残ると「破壊後」バーストは発動しない
    const destBurstId = "TEST-P2390-DEST-BURST"
    CARD_DB.set(destBurstId, {
        ...getCard(VANILLA),
        cardId: destBurstId,
        name: "破壊後バースト",
        effects: [{ id: "db1", kind: "burst", event: "ownSpiritDestroyed", action: { type: "draw", count: 1 } }],
    })
    const s3 = makeState(false)
    const sp3 = putSpirit(s3, "p1", pOppEff.frontId, 1)
    placeBurst(s3, "p1", destBurstId)
    const h3 = s3.players.p1.hand.length
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sp3.cardId === pOppEff.backId && s3.players.p1.burst === destBurstId && s3.players.p1.hand.length === h3, "selfLeavesField(Q1299): 裏返って残ると破壊後バーストは発動しない")

    // Q1306: 「破壊したスピリットは効果を発揮できない」（suppressOwnEffects）で破壊されたら使えない
    const s4 = makeState(false)
    const sp4 = putSpirit(s4, "p1", pOppEff.frontId, 1)
    destroySpirit(s4, "p1", sp4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", suppressOwnEffects: true })
    assert(!s4.players.p1.field.spirits.includes(sp4), "selfLeavesField(Q1306): 効果発揮不可の破壊では転醒できない")

    // Q1306: 期間つきで効果を発揮できない間（SD56-CP01 のバースト発動後まで）も使えない
    const s4b = makeState(false)
    const sp4b = putSpirit(s4b, "p1", pOppEff.frontId, 1)
    s4b.burstEffectSuppressions = [{ id: "t", stopperPid: "p2", cardTypes: ["spirit", "nexus"], maxCost: 5 }]
    destroySpirit(s4b, "p1", sp4b.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(getCard(pOppEff.frontId).cost <= 5 && !s4b.players.p1.field.spirits.includes(sp4b), "Q1306: 期間つきで効果を発揮できない間は転醒できない")

    // Q1284・Q29459: 最低Lvに足りずに消滅した場合、「自分の効果で消滅」扱いになりカウントは増えない
    const pDeplete = registerPair("LEAVE_DEPLETE", {
        frontType: "nexus",
        backType: "spirit",
        when: [{ on: "selfLeavesField", by: "opponentEffect" }],
        cores: { type: "none" },
    })
    const s5 = makeState(false)
    const nx5 = putNexus(s5, "p1", pDeplete.frontId, 0)
    destroyNexus(s5, "p1", nx5.instanceId, { sourcePid: "p2", sourceType: "spirit" })
    assert(!s5.players.p1.field.nexuses.includes(nx5) && !s5.players.p1.field.spirits.includes(nx5) && countOf(s5, "p1") === 0, "selfLeavesField(Q1284/Q29459): 最低Lv不足は自分の効果で消滅しカウントも増えない")

    // Q23094: バウンス（手札戻し）・消滅除外・ネクサス破壊・ネクサス消滅でも転醒して残る
    const s6 = makeState(false)
    const sp6 = putSpirit(s6, "p1", pOppEff.frontId, 1)
    const opp6 = putSpirit(s6, "p2", VANILLA, 1)
    resolveAction(s6, "p2", opp6, { type: "return", to: "hand", count: 1 })
    assert(sp6.cardId === pOppEff.backId && s6.players.p1.field.spirits.includes(sp6), "selfLeavesField(Q23094): 手札戻しで転醒して残る")

    const pVanishEx = registerPair("LEAVE_VAN_EX", {
        when: [{ on: "selfLeavesField", by: "opponentEffect" }],
        cores: { type: "voidCore" },
    })
    const s7 = makeState(false)
    const sp7 = putSpirit(s7, "p1", pVanishEx.frontId, 1)
    const opp7 = putSpirit(s7, "p2", VANILLA, 1)
    resolveAction(s7, "p2", opp7, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", count: 1, vanishTo: "excluded" })
    assert(sp7.cardId === pVanishEx.backId && s7.players.p1.field.spirits.includes(sp7), "selfLeavesField(Q23094): 消滅除外で転醒して残る")

    const pNxLeave = registerPair("NX_LEAVE", {
        frontType: "nexus",
        backType: "spirit",
        when: [{ on: "selfLeavesField", by: "opponentEffect" }],
        cores: { type: "voidCore" },
    })
    const s8 = makeState(false)
    const nx8 = putNexus(s8, "p1", pNxLeave.frontId, 0)
    vanishNexus(s8, "p1", nx8.instanceId, "p2")
    assert(nx8.cardId === pNxLeave.backId && s8.players.p1.field.spirits.includes(nx8), "selfLeavesField: 相手によるネクサス消滅で転醒して残る")
}

// ============================================================
console.log("=== 6. アタックで裏返ったとき（Q1297・Q8177） ===")
// ============================================================
{
    const pAtk = registerPair("ATK_FLIP", {
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        backEffects: [
            // その場で起きる『アタック時』→ 裏返ったアタックでは出ない（Q1297）
            { id: "e-atk", kind: "triggered", trigger: "onAttack", levels: [1, 2], optional: false, action: { type: "draw", count: 2 } },
            // 『転醒時』（転醒/アタック時）→ 1回だけ出る（Q8177）
            { id: "e-flip", kind: "triggered", trigger: "onFlip", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } },
            // アタック中ずっと働く BP+ → 働く
            { id: "e-bp", kind: "aura", levels: [1, 2], aura: { type: "bp", amount: 3000, target: "self", filter: { inBattle: true } } },
            // バトル終了時 → 働く
            { id: "e-end", kind: "triggered", trigger: "onBattleEnd", levels: [1, 2], optional: false, action: { type: "placeCores", from: "void", to: "reserve", count: 1 } },
        ],
    })
    const s = makeState(false)
    const sp = putSpirit(s, "p1", pAtk.frontId, 1)
    const handBefore = s.players.p1.hand.length
    const resBefore = s.players.p1.reserve
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(sp.cardId === pAtk.backId, "Q1297: アタックで裏返る")
    assert(s.players.p1.hand.length === handBefore + 1, "Q1297/Q8177: onFlipの1枚だけ引き、裏のonAttackの2枚は引かない")
    assert(effectiveBp(s, "p1", sp) === 10000, "Q1297: アタック中ずっと働くBP+3000（7000+3000=10000）は働く")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p1.reserve === resBefore + 1, "Q1297: バトル終了時の効果は働く")
}

// ============================================================
console.log("=== 7. CPU（pumpAiSync）が選択待ちで止まらないこと ===")
// ============================================================
{
    const pCpu = registerPair("CPU_REB", {
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        cores: { type: "ownCore" },
    })
    const s = makeState(true)
    const sp = putSpirit(s, "p1", pCpu.frontId, 1)
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.pendingChoice !== null, "CPU: 転醒の選択待ちが立っている")
    pumpAiSync(s, "p1")
    assert(s.pendingChoice === null, "CPU: pumpAiSync が転醒・コア取り元選択で止まらず解決しきる")
    checkNoBackFaceOffField(s)
}

// ============================================================
console.log("=== 8. レビュー指摘の回帰確認（ライフ減少順・フィールド1コスト払い・トラッシュ増加経路・効果中バースト後） ===")
// ============================================================
{
    // 8-1. ライフが減り、《転醒》とライフ減少バーストの両方が使えるとき、バーストの効果は《転醒》の後に適用する（効果減少・バトル減少）
    const pLifeOrder = registerPair("LIFE_ORDER", { when: [{ on: "lifeReduced", side: "own" }] })
    const lifeBurstId = "TEST-P2390-LIFE-ORDER-BURST"
    CARD_DB.set(lifeBurstId, {
        ...getCard(VANILLA),
        cardId: lifeBurstId,
        name: "ライフ減少順バースト",
        effects: [{ id: "lob1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } }],
    })

    // (a) 効果でのライフ減少（lifeCrush）
    {
        const s = makeState(true)
        const sp = putSpirit(s, "p2", pLifeOrder.frontId, 1)
        const src = putSpirit(s, "p1", VANILLA, 1)
        placeBurst(s, "p2", lifeBurstId)
        const handBefore = s.players.p2.hand.length
        resolveAction(s, "p1", src, { type: "lifeCrush", count: 1, dest: "reserve" })
        // 宣言はライフが減った時点、《転醒》は効果の出口、バーストの適用はその後（BURST.md §1.4）
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("バースト"), "ライフ減少(効果): 減った時点でバーストの宣言が聞かれる")
        act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        const viewEff = viewFor(s, { kind: "player", pid: "p2" }).cardPick
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "option" && viewEff?.cards[0]?.rebirth !== undefined, "ライフ減少(効果): 宣言の後、効果の出口で《転醒》が聞かれる")
        assert(s.declaredBursts?.length === 1 && s.players.p2.hand.length === handBefore, "ライフ減少(効果): 《転醒》の時点では、宣言したバーストの効果はまだ適用していない")
        act(s, "p2", { type: "resolveChoice", option: viewEff!.cards[0]!.key })
        assert(sp.cardId === pLifeOrder.backId, "ライフ減少(効果): 《転醒》が解決する")
        assert(s.players.p2.hand.length === handBefore + 1 && s.pendingChoice === null, "ライフ減少(効果): 《転醒》の後にバーストの効果を適用し、選択待ちが残らない")
    }

    // (b) バトルでのライフ減少
    {
        const s = makeState(true)
        const sp = putSpirit(s, "p2", pLifeOrder.frontId, 1)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        placeBurst(s, "p2", lifeBurstId)
        const handBefore = s.players.p2.hand.length
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        const viewBat = viewFor(s, { kind: "player", pid: "p2" }).cardPick
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "option" && viewBat !== undefined && viewBat.cards[0]?.rebirth !== undefined, "ライフ減少(バトル): バーストより先に《転醒》が聞かれる")
        assert(s.players.p2.burst === lifeBurstId && s.players.p2.hand.length === handBefore, "ライフ減少(バトル): 《転醒》の時点ではバーストはまだ発動していない")
        act(s, "p2", { type: "resolveChoice", option: viewBat!.cards[0]!.key })
        assert(sp.cardId === pLifeOrder.backId, "ライフ減少(バトル): 《転醒》が解決する")
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("バースト"), "ライフ減少(バトル): 《転醒》の後にライフ減少バーストが聞かれる")
        act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        assert(s.players.p2.hand.length === handBefore + 1 && s.pendingChoice === null, "ライフ減少(バトル): バーストも解決して選択待ちが残らない")
    }

    // 8-2. リザーブが0個でも、フィールドのコアで1コストを払って転醒できる（BS52-034）
    {
        const pFieldPay = registerPair("FLASH_FIELD_PAY", {
            frontType: "nexus",
            backType: "spirit",
            when: [{ on: "flashTiming" }],
            cores: { type: "voidCore" },
            pay: { type: "cost", cost: 1 },
        })
        const s = makeState(false)
        const nx = putNexus(s, "p1", pFieldPay.frontId, 0)
        const donor = putSpirit(s, "p1", VANILLA, 2)
        s.players.p1.reserve = 0
        s.players.p1.soulCore = { zone: "removed" }
        const trashBefore = s.players.p1.trashCores
        act(s, "p1", { type: "attack", instanceId: donor.instanceId })
        act(s, "p2", { type: "pass" })
        assert(validateRebirthFlash(s, "p1", nx.instanceId) === null, "フィールド1コスト払い: リザーブ0でもフラッシュ転醒できる")
        act(s, "p1", { type: "rebirthFlash", instanceId: nx.instanceId })
        assert(nx.cardId === pFieldPay.backId && donor.cores === 1 && s.players.p1.trashCores === trashBefore + 1, "フィールド1コスト払い: フィールドのコア1個を払って転醒する")
    }

    // 8-3. 使い終わったバースト・場を離れたブレイヴ・使い終わったマジックで転醒できる。トラッシュから戻すだけでは転醒しない
    {
        const pTrash = registerPair("TRASH_GAINED_ALL", { when: [{ on: "trashGained", pick: {} }] })
        const pTrashBrave = registerPair("TRASH_GAINED_BRAVE", { when: [{ on: "trashGained", pick: { cardType: "brave" } }] })
        const drawBurstId = "TEST-P2390-TRASH-BURST"
        CARD_DB.set(drawBurstId, {
            ...getCard(VANILLA),
            cardId: drawBurstId,
            name: "トラッシュ確認バースト",
            effects: [{ id: "tb1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } }],
        })
        const freeMagicId = "TEST-P2390-FREE-MAGIC"
        CARD_DB.set(freeMagicId, {
            ...getCard("BS01-120"),
            cardId: freeMagicId,
            name: "0コスト確認マジック",
            cost: 0,
            reduction: [],
            effects: [{ id: "fm1", kind: "magic", timing: "main", action: { type: "draw", count: 1 } }],
        })
        const braveId = "TEST-P2390-LEAVE-BRAVE"
        CARD_DB.set(braveId, {
            ...getCard("BS10-062"),
            cardId: braveId,
            name: "場離れ確認ブレイヴ",
            levels: [{ level: 1, cores: 3, bp: 2000 }],
            effects: [],
        })

        // (a) 使い終わったバースト
        const sBurst = makeState(false)
        const spBurst = putSpirit(sBurst, "p1", pTrash.frontId, 1)
        placeBurst(sBurst, "p1", drawBurstId)
        activateBurstCard(sBurst, "p1", drawBurstId, "set")
        assert(sBurst.players.p1.trashCards.includes(drawBurstId) && spBurst.cardId === pTrash.backId, "trashGained: 使い終わったバーストがトラッシュに増えて転醒する")

        // (b) 場を離れたブレイヴ（ブレイヴ限定の pick で本体破壊ではなくブレイヴ離脱による転醒を確かめる）
        const sBrave = makeState(false)
        const spBrave = putSpirit(sBrave, "p1", pTrashBrave.frontId, 1)
        const host = putSpirit(sBrave, "p1", VANILLA, 1)
        const braveInst = createInstance(braveId, 1, 0)
        attachBrave(sBrave, "p1", host, braveInst)
        sBrave.players.p1.reserve = 0
        sBrave.players.p1.soulCore = { zone: "removed" }
        destroySpirit(sBrave, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        flushBraveKeeps(sBrave)
        assert(sBrave.players.p1.trashCards.includes(braveId) && spBrave.cardId === pTrashBrave.backId, "trashGained: 場を離れたブレイヴがトラッシュに増えて転醒する")

        // (c) 使い終わったマジック
        const sMagic = makeState(false)
        const spMagic = putSpirit(sMagic, "p1", pTrash.frontId, 1)
        sMagic.phase = "main"
        sMagic.players.p1.hand.push(freeMagicId)
        act(sMagic, "p1", { type: "castMagic", handIndex: sMagic.players.p1.hand.length - 1 })
        assert(sMagic.players.p1.trashCards.includes(freeMagicId) && spMagic.cardId === pTrash.backId, "trashGained: 使い終わったマジックがトラッシュに増えて転醒する")

        // (d) トラッシュから戻すだけでは転醒しない（トラッシュから使ったマジックの戻し：fromTrash: true）
        const sReturnMagic = makeState(false)
        const spReturnMagic = putSpirit(sReturnMagic, "p1", pTrash.frontId, 1)
        const useId = beginMagicUse(sReturnMagic, "p1", freeMagicId, { fromTrash: true })
        finishMagicUseOrDefer(sReturnMagic, useId)
        assert(sReturnMagic.players.p1.trashCards.includes(freeMagicId) && spReturnMagic.cardId === pTrash.frontId, "trashGained: トラッシュから使ったマジックの戻しでは転醒しない")
    }

    // 8-4. 効果の中でバーストを発動したとき、「自分のバースト発動後」の効果が今までと同じ時点で解決する
    {
        const pBurstTiming = registerPair("BURST_TIMING", { when: [{ on: "ownBurstActivated" }] })
        const watcherId = "TEST-P2390-BURST-WATCHER"
        CARD_DB.set(watcherId, {
            ...getCard(VANILLA),
            cardId: watcherId,
            name: "バースト後監視",
            effects: [{
                id: "bw1",
                kind: "fieldEvent",
                event: "ownBurstActivated",
                levels: [1, 2],
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            }],
        })
        const burstId = "TEST-P2390-IN-EFF-BURST"
        CARD_DB.set(burstId, {
            ...getCard(VANILLA),
            cardId: burstId,
            name: "効果中バースト",
            effects: [{ id: "ieb1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } }],
        })
        const s = makeState(false)
        putSpirit(s, "p1", watcherId, 1)
        const rebSp = putSpirit(s, "p1", pBurstTiming.frontId, 1)
        placeBurst(s, "p1", burstId)
        const resBefore = s.players.p1.reserve
        // 効果解決中（currentEffectSource が立っている間）にバーストを発動する
        s.currentEffectSource = { pid: "p1", type: "spirit", effectId: "eff-burst-timing" }
        try {
            activateBurstCard(s, "p1", burstId, "set")
            // 効果の出口を待たずにその場で解決していること
            assert(s.players.p1.reserve === resBefore + 1, "効果中バースト: ownBurstActivated が効果の出口を待たずにその場で解決する")
            assert(rebSp.cardId === pBurstTiming.backId, "効果中バースト: 同じ列の《転醒》もその場で解決する")
            assert((s.derivedItems?.length ?? 0) === 0, "効果中バースト: derivedItems へ遅らされていない")
        } finally {
            delete s.currentEffectSource
        }
    }
}

console.log("✅ part2390 すべて通過")
