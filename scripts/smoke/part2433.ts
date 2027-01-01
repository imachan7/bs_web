// smoke パート2433：《転醒》演出の土台（GameEvent の flip・countUp・kongenKaiki と seq 順・非公開情報の非漏えい。docs/design/VFX_REBIRTH.md §2・§3）
import {
    act,
    assert,
    createGame,
    getCard,
    putOnField,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import type { CardData, GameEvent } from "../../server/src/type"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const BS52_007 = "BS52-007" // ワイズドラゴン（表：selfAttacks 転醒、裏：BS52-007_B onFlip 持ち・countOnFlip=1）
const BS52_007_B = "BS52-007_B"
const BS52_060 = "BS52-060" // 赤の世界（表：ネクサス、裏：BS52-060_B スピリット）
const BS52_060_B = "BS52-060_B"
const SD55_X01 = "SD55-X01" // 創界神（SD55-X01-e2 で「自分の転醒前ネクサス1つを裏返す」{ type: "flip" } 効果を持つ）
const SECRET_FRONT = "BS52-015" // 相手の手札・デッキに隠す別の両面カード（表）
const SECRET_BACK = "BS52-015_B"

const H_DESTROY_SP = "VFX2433-MAGIC-DESTROY-SP"
const H_ADD_COUNT_MAX3 = "VFX2433-MAGIC-ADD-COUNT-MAX3"
const H_BRAVE_MISMATCH = "VFX2433-BRAVE-MISMATCH"
const H_GW_FRONT = "VFX2433-GW-FRONT"
const H_GW_BACK = "VFX2433-GW-BACK"
const H_ROKUTEN_FRONT = "VFX2433-ROKUTEN-FRONT"
const H_ROKUTEN_BACK = "VFX2433-ROKUTEN-BACK"
const H_KONGEN_FRONT = "VFX2433-KONGEN-FRONT"
const H_KONGEN_BACK = "VFX2433-KONGEN-BACK"

const TEMP_CARDS: CardData[] = [
    {
        cardId: H_DESTROY_SP,
        name: H_DESTROY_SP,
        type: "magic",
        colors: ["red"],
        cost: 0,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: `${H_DESTROY_SP}-e1`, kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
    },
    {
        cardId: H_ADD_COUNT_MAX3,
        name: H_ADD_COUNT_MAX3,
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
        effects: [{ id: `${H_ADD_COUNT_MAX3}-e1`, kind: "magic", timing: "main", action: { type: "addCount", count: 2, max: 3 } }],
    },
    {
        // 表（コスト3以上）には合体できるが、裏（BS52-007_B は紫ではなく赤）には合体できないブレイヴ
        cardId: H_BRAVE_MISMATCH,
        name: H_BRAVE_MISMATCH,
        type: "brave",
        braveKind: "normal",
        braveCondition: { cardName: "テスト六天前" },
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
    // スピリット → 創界神ネクサス（onFlip＋《神託》持ち）
    {
        cardId: H_GW_FRONT,
        name: "テスト創界神前",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "CP",
        limited: false,
        effect: "",
        face: "front",
        backFace: H_GW_BACK,
        rebirth: [
            {
                name: "転醒",
                levels: [1],
                countMax: 3,
                when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
                cores: { type: "allToReserve" },
                pay: null,
            },
        ],
        effects: [],
    },
    {
        cardId: H_GW_BACK,
        name: "テスト創界神裏",
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "CP",
        limited: false,
        effect: "",
        face: "back",
        frontFace: H_GW_FRONT,
        countOnFlip: 1,
        oracle: {
            targets: [{ cardType: "spirit", cost: { min: 1 } }],
            limit: null,
        },
        effects: [
            {
                id: `${H_GW_BACK}-e1`,
                kind: "triggered",
                trigger: "onFlip",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    // 《六天転醒》
    {
        cardId: H_ROKUTEN_FRONT,
        name: "テスト六天前",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        face: "front",
        backFace: H_ROKUTEN_BACK,
        rebirth: [
            {
                name: "六天転醒",
                levels: [1],
                countMax: 3,
                when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
                cores: { type: "none" },
                pay: null,
            },
        ],
        effects: [],
    },
    {
        cardId: H_ROKUTEN_BACK,
        name: "テスト六天裏",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        face: "back",
        frontFace: H_ROKUTEN_FRONT,
        countOnFlip: 1,
        effects: [],
    },
    // 【根幻回帰】
    {
        cardId: H_KONGEN_FRONT,
        name: "テスト根幻ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        face: "front",
        backFace: H_KONGEN_BACK,
        rebirth: [
            {
                name: "転醒",
                levels: [1],
                countMax: 3,
                when: [{ on: "selfLeavesField", by: "opponent" }],
                cores: { type: "none" },
                pay: null,
            },
        ],
        effects: [],
    },
    {
        cardId: H_KONGEN_BACK,
        name: "テスト根幻スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        face: "back",
        frontFace: H_KONGEN_FRONT,
        countOnFlip: 1,
        effects: [
            {
                id: `${H_KONGEN_BACK}-e1`,
                kind: "kongenKaiki",
                levels: [1],
            },
        ],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

function makeGame(phase: "main" | "attack" = "attack", turnPlayer: PlayerId = "p1", interactive = true): GameState {
    const deck = { [VANILLA]: 40 }
    const s = createGame("vfx2433", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = interactive
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function runAndCollect(s: GameState, pid: PlayerId, action: Parameters<typeof act>[2], log: GameEvent[]): string | null {
    const err = act(s, pid, action)
    log.push(...s.events)
    return err
}

function castMagic(s: GameState, pid: PlayerId, magicId: string, log: GameEvent[]): void {
    const idx = s.players[pid].hand.length
    s.players[pid].hand.push(magicId)
    const err = runAndCollect(s, pid, { type: "castMagic", handIndex: idx, paySources: [] }, log)
    assert(err === null, `castMagic(${magicId}) 成功 (${err ?? ""})`)
}

console.log("=== パート2433：《転醒》演出の出来事（flip / countUp / kongenKaiki）===")

// =========================================================================
// 1. 《転醒》して場に残る（BS52-007）：flip → countUp → 転醒時効果の seq 順・1回だけ
// =========================================================================
{
    const s = makeGame("attack", "p1", true)
    const sp = putOnField(s, "p1", BS52_007, 2)
    putOnField(s, "p2", VANILLA, 1) // 転醒時効果（BP破壊）の対象
    // 相手の手札・デッキに別の両面カードを仕込む（非漏えい検証兼用）
    s.players.p2.hand = [SECRET_FRONT]
    s.players.p2.deck = [SECRET_FRONT, ...s.players.p2.deck]
    const allEvents: GameEvent[] = []

    const err1 = runAndCollect(s, "p1", { type: "attack", instanceId: sp.instanceId }, allEvents)
    assert(err1 === null, `1-a: アタック成功 (${err1 ?? ""})`)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("転醒"), "1-a: 転醒の選択待ちが出る")
    assert(allEvents.filter((e) => e.type === "flip").length === 0, "1-a: 選択確定前には flip が出ない")

    const opt = s.pendingChoice!.options!.find((o) => o.includes(getCard(BS52_007).name) && o !== "転醒しない")!
    const err2 = runAndCollect(s, "p1", { type: "resolveChoice", option: opt }, allEvents)
    assert(err2 === null, `1-a: 転醒確定成功 (${err2 ?? ""})`)

    // 残りの選択（転醒時破壊の対象選択など）があれば進める
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates.length > 0) {
            runAndCollect(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }, allEvents)
        } else if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            runAndCollect(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }, allEvents)
        } else {
            break
        }
    }

    const flips = allEvents.filter((e): e is Extract<GameEvent, { type: "flip" }> => e.type === "flip")
    const countUps = allEvents.filter((e): e is Extract<GameEvent, { type: "countUp" }> => e.type === "countUp")
    const onFlipEffects = allEvents.filter((e): e is Extract<GameEvent, { type: "effect" }> => e.type === "effect" && e.cardId === BS52_007_B)

    assert(flips.length === 1, `1-a: flip は1回だけ (got ${flips.length})`)
    const fl = flips[0]!
    assert(fl.pid === "p1", "1-a: flip.pid === p1")
    assert(fl.cause.kind === "rebirth" && fl.cause.name === "転醒", "1-a: flip.cause は rebirth(転醒)")
    assert(fl.fromCardId === BS52_007 && fl.toCardId === BS52_007_B, "1-a: fromCardId / toCardId が表→裏")
    assert(fl.cardName === getCard(BS52_007_B).name, "1-a: cardName は裏の名前")
    assert(fl.instanceId === sp.instanceId, "1-a: instanceId は裏返り前後で同じ")
    assert(fl.result === "stayed", "1-a: result === stayed")

    assert(countUps.length === 1, `1-a: countUp は1回だけ (got ${countUps.length})`)
    const cu = countUps[0]!
    assert(cu.pid === "p1" && cu.amount === 1 && cu.total === 1, "1-a: countUp の amount/total が一致")
    assert(cu.sourceInstanceId === sp.instanceId, "1-a: countUp.sourceInstanceId が裏返ったカードの番号")

    assert(onFlipEffects.length >= 1, "1-a: 転醒時効果の effect 出来事が出ている")
    assert(fl.seq < cu.seq && cu.seq < onFlipEffects[0]!.seq, `1-a: seq 順が flip(${fl.seq}) < countUp(${cu.seq}) < 転醒時効果(${onFlipEffects[0]!.seq})`)

    // 観戦・両プレイヤー視点・非漏えい確認
    const specView = viewFor(s, { kind: "spectator", bottom: "p1", shownHands: [] })
    const p1View = viewFor(s, { kind: "player", pid: "p1" })
    const p2View = viewFor(s, { kind: "player", pid: "p2" })
    assert(JSON.stringify(specView.events) === JSON.stringify(p1View.events), "1-a: 観戦と p1 で events が一致")
    assert(JSON.stringify(specView.events) === JSON.stringify(p2View.events), "1-a: 観戦と p2 で events が一致")
    const eventsRaw = JSON.stringify(allEvents)
    assert(!eventsRaw.includes(SECRET_FRONT) && !eventsRaw.includes(SECRET_BACK), "1-a: 出来事に相手の手札・デッキのカードが入っていない")
}

// =========================================================================
// 2. 《転醒》してコア不足で消滅する：flip(vanished) が1回だけ・countUp は出ない・destroy(vanish) より前
// =========================================================================
{
    const s = makeGame("attack", "p1", true)
    s.players.p1.reserve = 0
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    const nx = putOnField(s, "p1", BS52_060, 0) // 決闘者たちの戦場（赤スピリットが相手を破壊したとき転醒・0コアのままなら消滅）
    const atk = putOnField(s, "p1", "BS01-015", 1) // BP3000
    const blk = putOnField(s, "p2", VANILLA, 1) // BP1000
    const allEvents: GameEvent[] = []

    assert(runAndCollect(s, "p1", { type: "attack", instanceId: atk.instanceId }, allEvents) === null, "2: アタック成功")
    runAndCollect(s, "p2", { type: "pass" }, allEvents)
    runAndCollect(s, "p1", { type: "pass" }, allEvents)
    assert(runAndCollect(s, "p2", { type: "block", instanceId: blk.instanceId }, allEvents) === null, "2: ブロック成功")
    while (s.isFlashTiming && !s.pendingChoice) runAndCollect(s, s.priorityPlayer, { type: "pass" }, allEvents)
    // 転醒を選ぶ → コア移動の選択が出たら置かないを選んで0コアで消滅させる
    let guard2 = 0
    while (s.pendingChoice && guard2++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options) {
            const rb = pc.options.find((o) => o.includes(getCard(BS52_060).name) && o !== "転醒しない")
            const skipCore = pc.options.find((o) => o.includes("置かない"))
            const pick = rb ?? skipCore ?? pc.options[pc.options.length - 1]!
            runAndCollect(s, pc.pid, { type: "resolveChoice", option: pick }, allEvents)
        } else {
            break
        }
    }

    const flips = allEvents.filter((e): e is Extract<GameEvent, { type: "flip" }> => e.type === "flip")
    const countUps = allEvents.filter((e) => e.type === "countUp")
    const vanishes = allEvents.filter((e): e is Extract<GameEvent, { type: "destroy" }> => e.type === "destroy" && e.vanish === true)

    assert(flips.length === 1, `2: 消滅時も flip は1回だけ (got ${flips.length})`)
    assert(flips[0]!.result === "vanished", "2: result === vanished")
    assert(flips[0]!.instanceId === nx.instanceId, "2: 消滅時も instanceId が一致")
    assert(countUps.length === 0, `2: 消滅時は countUp が出ない (got ${countUps.length})`)
    assert(countOf(s, "p1") === 0, "2: 消滅時はカウントが増えない")
    assert(vanishes.length >= 1 && flips[0]!.seq < vanishes[0]!.seq, "2: flip(vanished) が消滅の destroy より前の seq で出る")
}

// =========================================================================
// 3. スピリット → 創界神ネクサス：instanceId 不変・flip → countUp → 転醒時効果 → 《神託》の順
// =========================================================================
{
    const s = makeGame("attack", "p1", false)
    const sp = putOnField(s, "p1", H_GW_FRONT, 2)
    const origId = sp.instanceId
    const allEvents: GameEvent[] = []

    const err = runAndCollect(s, "p1", { type: "attack", instanceId: sp.instanceId }, allEvents)
    assert(err === null, `3: 創界神転醒のアタック成功 (${err ?? ""})`)

    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === origId && g.cardId === H_GW_BACK), "3: 同じ instanceId のまま grandwalkers へ移った")
    const flips = allEvents.filter((e): e is Extract<GameEvent, { type: "flip" }> => e.type === "flip")
    const countUps = allEvents.filter((e): e is Extract<GameEvent, { type: "countUp" }> => e.type === "countUp")
    const onFlipEffects = allEvents.filter((e): e is Extract<GameEvent, { type: "effect" }> => e.type === "effect" && e.cardId === H_GW_BACK)
    const oracles = allEvents.filter((e): e is Extract<GameEvent, { type: "coreFlow" }> => e.type === "coreFlow" && e.reason === "oracle")

    assert(flips.length === 1 && flips[0]!.result === "stayed" && flips[0]!.instanceId === origId, "3: 創界神転醒の flip が1回・同一 instanceId")
    assert(countUps.length === 1 && countUps[0]!.sourceInstanceId === origId, "3: countUp が1回・sourceInstanceId が同一")
    assert(onFlipEffects.length >= 1, "3: 転醒時効果が出た")
    assert(oracles.length === 1 && oracles[0]!.toInstanceId === origId, "3: 《神託》の coreFlow が創界神に出た")
    assert(
        flips[0]!.seq < countUps[0]!.seq && countUps[0]!.seq < onFlipEffects[0]!.seq && onFlipEffects[0]!.seq < oracles[0]!.seq,
        `3: seq 順が flip(${flips[0]!.seq}) < countUp(${countUps[0]!.seq}) < 転醒時(${onFlipEffects[0]!.seq}) < 神託(${oracles[0]!.seq})`,
    )
}

// =========================================================================
// 4. 「裏返す」効果（SD55-X01-e2）：cause === { kind: "effect" } で flip が1回だけ
// =========================================================================
{
    const s = makeGame("main", "p1", true)
    const gw = putOnField(s, "p1", SD55_X01, 4) // Lv2・神託コア4
    const nx = putOnField(s, "p1", BS52_060, 1) // 転醒前ネクサス（裏が1コア以上要るので1コア置く）
    const allEvents: GameEvent[] = []

    const err1 = runAndCollect(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD55-X01-e2" }, allEvents)
    assert(err1 === null, `4: SD55-X01-e2 起動成功 (${err1 ?? ""})`)
    // モード選択「自分の転醒前ネクサス1つを裏返す」
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options !== undefined, "4: モード選択待ちが出る")
    const flipMode = s.pendingChoice!.options!.find((o) => o.includes("裏返す"))!
    runAndCollect(s, "p1", { type: "resolveChoice", option: flipMode }, allEvents)
    // 対象選択があれば選ぶ
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates.length > 0) {
            runAndCollect(s, pc.pid, { type: "resolveChoice", instanceId: nx.instanceId }, allEvents)
        } else if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            runAndCollect(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! }, allEvents)
        } else {
            break
        }
    }

    const flips = allEvents.filter((e): e is Extract<GameEvent, { type: "flip" }> => e.type === "flip")
    assert(flips.length === 1, `4: 裏返す効果でも flip は1回だけ (got ${flips.length})`)
    assert(flips[0]!.cause.kind === "effect", `4: cause.kind === effect (got ${flips[0]!.cause.kind})`)
    assert(flips[0]!.fromCardId === BS52_060 && flips[0]!.toCardId === BS52_060_B, "4: fromCardId/toCardId が赤の世界表→裏")
    assert(flips[0]!.instanceId === nx.instanceId, "4: instanceId が一致")
}

// =========================================================================
// 5. ブレイヴ分離の選択で中断→再開したときも flip は1回だけ（中断前0回、再開後1回）
// =========================================================================
{
    const s = makeGame("attack", "p1", true)
    const sp = putOnField(s, "p1", H_ROKUTEN_FRONT, 2)
    const br = putOnField(s, "p1", H_BRAVE_MISMATCH, 1)
    attachBrave(s, "p1", sp, br)
    const allEvents: GameEvent[] = []

    runAndCollect(s, "p1", { type: "attack", instanceId: sp.instanceId }, allEvents)
    const rbOpt = s.pendingChoice!.options!.find((o) => o.includes("テスト六天前") && o !== "転醒しない")!
    runAndCollect(s, "p1", { type: "resolveChoice", option: rbOpt }, allEvents)

    // ブレイヴ分離の選択待ちで中断しているはず → この時点ではまだ flip が出ていない
    assert(s.pendingChoice !== null, "5: ブレイヴ分離の選択待ちで中断する")
    assert(allEvents.filter((e) => e.type === "flip").length === 0, "5: 分離選択の中断中（再開前）は flip がまだ出ない")

    // 分離を解決して再開させる（残さずトラッシュに送る等、末尾の選択肢を選ぶ）
    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            runAndCollect(s, pc.pid, { type: "resolveChoice", option: pc.options[pc.options.length - 1]! }, allEvents)
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            runAndCollect(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }, allEvents)
        } else {
            break
        }
    }

    const flips = allEvents.filter((e): e is Extract<GameEvent, { type: "flip" }> => e.type === "flip")
    const countUps = allEvents.filter((e): e is Extract<GameEvent, { type: "countUp" }> => e.type === "countUp")
    assert(flips.length === 1, `5: 分離中断→再開後も flip は1回だけ (got ${flips.length})`)
    assert(flips[0]!.result === "stayed", "5: 分離再開後に残ったので result === stayed")
    assert(countUps.length === 1 && flips[0]!.seq < countUps[0]!.seq, "5: 再開後も flip → countUp の seq 順")
}

// =========================================================================
// 6. 《六天転醒》の cause.name === "六天転醒"
// =========================================================================
{
    const s = makeGame("attack", "p1", false)
    const sp = putOnField(s, "p1", H_ROKUTEN_FRONT, 2)
    const allEvents: GameEvent[] = []
    runAndCollect(s, "p1", { type: "attack", instanceId: sp.instanceId }, allEvents)
    const flips = allEvents.filter((e): e is Extract<GameEvent, { type: "flip" }> => e.type === "flip")
    assert(flips.length === 1, "6: 六天転醒で flip が1回出る")
    assert(flips[0]!.cause.kind === "rebirth" && flips[0]!.cause.name === "六天転醒", "6: cause.name === 六天転醒")
}

// =========================================================================
// 7. countUp：実際に増えた数だけ出る・増えなかったときは出ない・効果では sourceInstanceId: null
// =========================================================================
{
    const s = makeGame("main", "p1", false)
    // カウントを2にしておく（addCount 直接呼び出しは準備）
    addCount(s, "p1", 2)
    assert(countOf(s, "p1") === 2, "7: 初期カウント2")

    // max: 3 に対して +2 → 実際に増えるのは +1（total: 3）
    const ev1: GameEvent[] = []
    castMagic(s, "p1", H_ADD_COUNT_MAX3, ev1)
    const cu1 = ev1.filter((e): e is Extract<GameEvent, { type: "countUp" }> => e.type === "countUp")
    assert(cu1.length === 1, `7: max:3 に対して +1 だけ増えたので countUp が1回 (got ${cu1.length})`)
    assert(cu1[0]!.amount === 1 && cu1[0]!.total === 3 && cu1[0]!.sourceInstanceId === null, "7: amount=1, total=3, sourceInstanceId=null")

    // 既にカウント3なので、もう一度撃っても増えない → countUp は出ない
    const ev2: GameEvent[] = []
    castMagic(s, "p1", H_ADD_COUNT_MAX3, ev2)
    const cu2 = ev2.filter((e) => e.type === "countUp")
    assert(cu2.length === 0, `7: 増えなかったときは countUp が出ない (got ${cu2.length})`)

    // 連続アクション間で seq が単調増加していること（再接続・リプレイ互換）
    const lastSeq1 = Math.max(...ev1.map((e) => e.seq))
    const firstSeq2 = Math.min(...ev2.map((e) => e.seq))
    assert(firstSeq2 > lastSeq1, `7: 次アクションの seq(${firstSeq2}) が前アクション(${lastSeq1})より大きい`)
}

// =========================================================================
// 8. 【根幻回帰】：配置成功で kongenKaiki が1回出る・払えないときは出ない・相手非公開情報が漏れない
// =========================================================================
{
    // 8-a: コストを払って配置成功
    const s = makeGame("main", "p2", false)
    const sp = putOnField(s, "p1", H_KONGEN_BACK, 1)
    const origId = sp.instanceId
    s.players.p2.hand = [SECRET_FRONT]
    s.players.p2.deck = [SECRET_FRONT, ...s.players.p2.deck]
    const evs: GameEvent[] = []
    castMagic(s, "p2", H_DESTROY_SP, evs)

    const kgs = evs.filter((e): e is Extract<GameEvent, { type: "kongenKaiki" }> => e.type === "kongenKaiki")
    assert(kgs.length === 1, `8-a: 【根幻回帰】配置成功で kongenKaiki が1回出る (got ${kgs.length})`)
    const kg = kgs[0]!
    assert(kg.pid === "p1", "8-a: kongenKaiki.pid === p1")
    assert(kg.fromCardId === H_KONGEN_BACK && kg.toCardId === H_KONGEN_FRONT, "8-a: fromCardId/toCardId が裏→表")
    assert(kg.cardName === getCard(H_KONGEN_FRONT).name, "8-a: cardName は表ネクサスの名前")
    assert(kg.fromInstanceId === origId && kg.toInstanceId !== origId, "8-a: fromInstanceId と新しい toInstanceId が異なる")
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === kg.toInstanceId && n.cardId === H_KONGEN_FRONT), "8-a: toInstanceId の表ネクサスが場に配置されている")
    assert(evs.filter((e) => e.type === "countUp").length === 0, "8-a: 【根幻回帰】では countUp は出ない")
    const raw = JSON.stringify(evs)
    assert(!raw.includes(SECRET_FRONT) && !raw.includes(SECRET_BACK), "8-a: 出来事に相手の手札・デッキのカードが入っていない")

    // 8-b: コアが足りず払えないときは kongenKaiki が出ない
    const s2 = makeGame("main", "p2", false)
    s2.players.p1.reserve = 0
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.trashCores = 1
    putOnField(s2, "p1", H_KONGEN_BACK, 1) // 場の1コアだけではコスト3を払えない
    const evs2: GameEvent[] = []
    castMagic(s2, "p2", H_DESTROY_SP, evs2)
    const kgs2 = evs2.filter((e) => e.type === "kongenKaiki")
    assert(kgs2.length === 0, `8-b: 払えなかったときは kongenKaiki が出ない (got ${kgs2.length})`)
    assert(s2.players.p1.field.nexuses.length === 0, "8-b: ネクサスは配置されていない")
}

// 合成カードを掃除
for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)

console.log("part2433 OK")
