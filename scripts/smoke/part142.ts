// smoke パート142（第七弾 白バッチ：新要素の発揮確認）
//
// 白14枚が持ち込んだ新要素を**実カードデータ経由**で確かめる:
//   lifeDamageMillGuard（デッキを1枚破棄してライフを守る）／
//   blockTriggersAsAttackGrant と blockTriggersAsAttackTargetThisTurn（『ブロック時』→『アタック時』）／
//   unblockableBy の maxBp ／ noRestWhenBlockingWithoutKeyword ／
//   returnToDeckTop の count ／ selfCoreToOwnLife
//
// カードIDは直書きせず、**カードデータから条件で引いて**使う（IDズレ事故の予防）。
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroyNexus,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve, bpGainOf,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { loadAllCards } from "../../data/loadCards"

interface CardRow {
    cardId: string
    name: string
    type?: string
    cost?: number
    colors?: string[]
    family?: string[]
    effects?: Record<string, unknown>[]
    levels?: { level?: number; cores?: number; bp?: number }[]
}
const CARDS = loadAllCards() as unknown as CardRow[]

function findByEffect(pred: (e: Record<string, unknown>, c: CardRow) => boolean): CardRow {
    const found = CARDS.find((c) => (c.effects ?? []).some((e) => pred(e, c)))
    if (!found) throw new Error("条件に合うカードが見つかりません")
    return found
}
function entryOf(c: CardRow, pred: (e: Record<string, unknown>) => boolean): Record<string, unknown> {
    const found = (c.effects ?? []).find(pred)
    if (!found) throw new Error(`${c.name} に該当エントリがありません`)
    return found
}
function coresFor(c: CardRow, level: number): number {
    return c.levels?.[level - 1]?.cores ?? 1
}

function base(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function resolveBattle(s: GameState): void {
    let guard = 0
    while (s.battle && guard++ < 10) {
        if (act(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
}

const FILLER = CARDS.find(
    (c) => c.type === "spirit" && (c.effects ?? []).length === 0 && (c.levels?.[0]?.cores ?? 99) === 1,
)!

// 「このスピリットをBP+」（量が固定）は timedEffect（target:"self"）の内容 bp に移してある
function isSelfBpFixed(e: Record<string, unknown>): boolean {
    const a = e["action"] as { type?: string; target?: string; content?: { type: string; amountCounter?: unknown }[] } | undefined
    return a?.type === "timedEffect" && a.target === "self" && a.content?.[0]?.type === "bp" && a.content[0].amountCounter === undefined
}
// 『このスピリットのブロック時』の固定量BP+（常時効果。見出し block）
function isBlockHeadingBp(e: Record<string, unknown>): boolean {
    const a = e["aura"] as { target?: string; heading?: string; amount?: number; condition?: unknown; filter?: unknown; phaseTurn?: unknown } | undefined
    return e["kind"] === "aura" && a?.target === "self" && a.heading === "block" && typeof a.amount === "number" && a.condition === undefined && a.filter === undefined && a.phaseTurn === undefined
}
function selfBpAmount(e: Record<string, unknown>): number {
    return Number(((e["action"] as { content: { amount: number }[] }).content)[0]!.amount)
}

console.log("=== BS07 白：デッキを1枚破棄し、白のマジックならライフが減らない（六花の司書長サーガ） ===")
{
    const saga = findByEffect((e) => e["kind"] === "lifeDamageMillGuard")
    const lv1Entry = entryOf(
        saga,
        (e) => e["kind"] === "lifeDamageMillGuard" && (e["levels"] as number[]).includes(1),
    )
    const match = (lv1Entry["match"] as Record<string, unknown>) as { color: string; cardType: string }
    const guardCard = CARDS.find(
        (c) => c.type === match.cardType && (c.colors ?? []).includes(match.color),
    )!
    const otherCard = CARDS.find(
        (c) => c.type !== match.cardType && (c.levels?.[0]?.cores ?? 99) === 1,
    )!

    // デッキの上が条件に合うとき：ライフが減らない
    const s = base("saga-guard")
    put(s, "p1", saga.cardId, coresFor(saga, 1))
    const attacker = put(s, "p2", FILLER.cardId, 1)
    s.players.p1.deck.unshift(guardCard.cardId)
    s.turnPlayer = "p2"
    s.phase = "main"
    const lifeBefore = s.players.p1.life
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2 のアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2 がアタック")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける宣言")
    assert(
        s.players.p1.life === lifeBefore,
        `デッキの上が${match.color}の${match.cardType}（${guardCard.name}）ならライフが減らない`,
    )
    assert(s.players.p1.trashCards.includes(guardCard.cardId), "破棄した1枚はトラッシュへ置かれる（Lv1）")

    // 条件に合わないとき：通常どおりライフが減る
    const s2 = base("saga-miss")
    put(s2, "p1", saga.cardId, coresFor(saga, 1))
    const attacker2 = put(s2, "p2", FILLER.cardId, 1)
    s2.players.p1.deck.unshift(otherCard.cardId)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    const life2 = s2.players.p1.life
    assert(act(s2, "p2", { type: "nextPhase" }) === null, "p2 のアタックステップへ")
    assert(act(s2, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "p2 がアタック")
    assert(takeLifeAndResolve(s2, "p1") === null, "ライフで受ける宣言")
    assert(s2.players.p1.life < life2, `対照実験：条件に合わない${otherCard.name}ならライフは減る`)
}
{
    // Lv2以上：破棄したカードがマジックなら手札に加える
    const saga = findByEffect((e) => e["kind"] === "lifeDamageMillGuard" && e["keepToHandIfType"] !== undefined)
    const entry = entryOf(saga, (e) => e["kind"] === "lifeDamageMillGuard" && e["keepToHandIfType"] !== undefined)
    const level = (entry["levels"] as number[])[0]!
    const keepType = String(entry["keepToHandIfType"])
    const magicCard = CARDS.find((c) => c.type === keepType)!

    const s = base("saga-keep")
    put(s, "p1", saga.cardId, coresFor(saga, level))
    const attacker = put(s, "p2", FILLER.cardId, 1)
    s.players.p1.deck.unshift(magicCard.cardId)
    s.turnPlayer = "p2"
    s.phase = "main"
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2 のアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2 がアタック")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける宣言")
    assert(s.players.p1.hand.length === handBefore + 1, `破棄した${keepType}カードが手札に加わる`)
    assert(!s.players.p1.trashCards.includes(magicCard.cardId), "トラッシュには置かれない")
}

console.log("=== BS07 白：『ブロック時』効果をアタック時に発揮させる（大械獣ギガ・テリウム） ===")
{
    const giga = findByEffect((e) => e["kind"] === "blockTriggersAsAttackGrant")
    const grant = entryOf(giga, (e) => e["kind"] === "blockTriggersAsAttackGrant")
    const families = grant["familyFilter"] as string[]
    // 『ブロック時』にBP+するスピリット（該当系統）を用意する
    const blockBuffer = findByEffect(
        (e, c) =>
            c.type === "spirit" &&
            families.some((f) => (c.family ?? []).includes(f)) &&
            isBlockHeadingBp(e),
    )
    const bufferEntry = entryOf(blockBuffer, isBlockHeadingBp)
    const bufferLevel = ((bufferEntry["levels"] as number[] | null) ?? [1])[0]!
    const amount = (bufferEntry["aura"] as { amount: number }).amount

    const s = base("giga-shift")
    put(s, "p1", giga.cardId, coresFor(giga, 1))
    const attacker = put(s, "p1", blockBuffer.cardId, coresFor(blockBuffer, bufferLevel))
    put(s, "p2", FILLER.cardId, 1)
    const raw = 0
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, `${blockBuffer.name}がアタック`)
    assert(
        bpGainOf(s, attacker) === raw + amount,
        `『ブロック時』のBP+${amount}がアタック時に発揮される（実際+${bpGainOf(s, attacker)}）`,
    )

    // 対照実験：付与元がなければアタック時には発揮しない
    const s2 = base("giga-shift-off")
    const attacker2 = put(s2, "p1", blockBuffer.cardId, coresFor(blockBuffer, bufferLevel))
    put(s2, "p2", FILLER.cardId, 1)
    assert(act(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "アタック")
    assert(bpGainOf(s2, attacker2) === 0, "対照実験：付与元がなければアタック時には発揮しない")
}

console.log("=== BS07 白：指定した1体の『ブロック時』効果をアタック時に移す（マクラーンスラッシュ） ===")
{
    const maclean = findByEffect(
        // マクラーンスラッシュ：timedEffect の内容 triggerSwap（ブロック時→アタック時・1体）に移した
        (e) => {
            const a = e["action"] as { type?: string; all?: true; content?: { type: string; from?: string }[] } | undefined
            return a?.type === "timedEffect" && a.all === undefined && a.content?.some((c) => c.type === "triggerSwap" && c.from === "onBlock") === true
        },
    )
    const blockBuffer = findByEffect(
        (e, c) =>
            c.type === "spirit" &&
            isBlockHeadingBp(e),
    )
    const bufferEntry = entryOf(blockBuffer, isBlockHeadingBp)
    const bufferLevel = ((bufferEntry["levels"] as number[] | null) ?? [1])[0]!
    const amount = (bufferEntry["aura"] as { amount: number }).amount

    const s = base("maclean")
    const attacker = put(s, "p1", blockBuffer.cardId, coresFor(blockBuffer, bufferLevel))
    put(s, "p2", FILLER.cardId, 1)
    s.players.p1.hand.push(maclean.cardId)
    assert(
        act(s, "p1", {
            type: "castMagic",
            handIndex: s.players.p1.hand.length - 1,
            targetInstanceId: attacker.instanceId,
        }) === null,
        `${maclean.name}をメインで使用`,
    )
    assert(timedHas(s, attacker, "triggerSwap"), "指定した1体に印が付く")
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(bpGainOf(s, attacker) === amount, `『ブロック時』のBP+${amount}がアタック時に発揮される`)
}

console.log("=== BS07 白：BP4000以下の相手からブロックされない（鋼翼魚オルカノン） ===")
{
    const orca = findByEffect(
        (e) => (e["constraint"] as { filter?: { maxBp?: number } } | undefined)?.filter?.maxBp !== undefined,
    )
    const grant = entryOf(orca, (e) => (e["constraint"] as { filter?: { maxBp?: number } } | undefined)?.filter?.maxBp !== undefined)
    const maxBp = Number((grant["constraint"] as { filter: { maxBp: number } }).filter.maxBp)
    const family = String((grant["filter"] as { family: string }).family)
    const level = (grant["levels"] as number[])[0]!
    const attackerCard = CARDS.find(
        (c) => c.type === "spirit" && c.cardId !== orca.cardId && (c.family ?? []).includes(family),
    )!
    const weak = CARDS.find(
        (c) =>
            c.type === "spirit" &&
            (c.effects ?? []).length === 0 &&
            (c.levels?.[0]?.cores ?? 99) === 1 &&
            (c.levels?.[0]?.bp ?? 99999) <= maxBp,
    )!
    const strong = CARDS.find(
        (c) =>
            c.type === "spirit" &&
            (c.effects ?? []).length === 0 &&
            (c.levels?.[0]?.cores ?? 99) === 1 &&
            (c.levels?.[0]?.bp ?? 0) > maxBp,
    )!

    const s = base("orca-unblockable")
    // 付与元（オルカノン）を条件が有効になるレベルで立てる。アタッカーは同じ系統の別カードでよい
    put(s, "p1", orca.cardId, coresFor(orca, level))
    const attacker = put(s, "p1", attackerCard.cardId, coresFor(attackerCard, 1))
    const weakBlocker = put(s, "p2", weak.cardId, 1)
    const strongBlocker = put(s, "p2", strong.cardId, 1)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "自分のアタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(declareBlock(s, "p2", weakBlocker.instanceId) !== null, `BP${maxBp}以下ではブロックできない`)
    assert(
        declareBlock(s, "p2", strongBlocker.instanceId) === null,
        `対照実験：BPが上回る${strong.name}ならブロックできる`,
    )
}

console.log("=== BS07 白：【転召】を持たない相手をブロックしても疲労しない（ブリシンガメンの首飾り） ===")
{
    const necklace = findByEffect(
        (e) =>
            (e["constraint"] as Record<string, unknown> | undefined)?.["type"] === "noRestWhenBlocking" &&
            (e["constraint"] as { filter?: { keywordExclude?: unknown } }).filter?.keywordExclude !== undefined,
    )
    const grant = entryOf(necklace, (e) => (e["constraint"] as Record<string, unknown> | undefined)?.["type"] === "noRestWhenBlocking")
    const kw = String((grant["constraint"] as { filter: { keywordExclude: string } }).filter.keywordExclude)
    const nexusCores = coresFor(necklace, (grant["levels"] as number[])[0]!)
    const withKw = CARDS.find(
        (c) =>
            c.type === "spirit" &&
            (c.effects ?? []).some((e) => e["kind"] === "keyword" && e["keyword"] === kw) &&
            (c.levels?.[0]?.cores ?? 99) === 1,
    )!

    // p2 のターン（＝ネクサスの持ち主 p1 から見て『相手のアタックステップ』）にブロックする
    const s = base("necklace")
    putNexus(s, "p1", necklace.cardId, nexusCores)
    const blocker = put(s, "p1", FILLER.cardId, 1)
    const attacker = put(s, "p2", FILLER.cardId, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2 のアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2 がアタック")
    assert(declareBlock(s, "p1", blocker.instanceId) === null, "ブロック")
    resolveBattle(s)
    assert(!blocker.isRested, `【${kw}】を持たない相手をブロックしたので疲労しない`)

    // 対照実験：【転召】持ちをブロックすると疲労する
    const s2 = base("necklace-tensho")
    putNexus(s2, "p1", necklace.cardId, nexusCores)
    const blocker2 = put(s2, "p1", FILLER.cardId, 1)
    const attacker2 = put(s2, "p2", withKw.cardId, coresFor(withKw, 1))
    s2.turnPlayer = "p2"
    s2.phase = "main"
    assert(act(s2, "p2", { type: "nextPhase" }) === null, "p2 のアタックステップへ")
    assert(act(s2, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "p2 がアタック")
    assert(declareBlock(s2, "p1", blocker2.instanceId) === null, "ブロック")
    resolveBattle(s2)
    assert(blocker2.isRested, `対照実験：【${kw}】持ちをブロックすると疲労する`)
}

console.log("=== BS07 白：ネクサス破壊で相手のスピリット3体をデッキの上へ戻す（ブリシンガメンの首飾り） ===")
{
    const necklace = findByEffect(
        (e) =>
            (e["action"] as Record<string, unknown> | undefined)?.["type"] === "return" && (e["action"] as Record<string, unknown>)["to"] === "deckTop" &&
            (e["action"] as Record<string, unknown>)["count"] !== undefined,
    )
    const count = Number(
        (entryOf(necklace, (e) => (e["action"] as Record<string, unknown> | undefined)?.["type"] === "return" && (e["action"] as Record<string, unknown>)["to"] === "deckTop")[
            "action"
        ] as Record<string, unknown>)["count"],
    )
    const s = base("necklace-bounce")
    putNexus(s, "p1", necklace.cardId, 0)
    const victimNexus = putNexus(s, "p1", CARDS.find((c) => c.type === "nexus" && c.cardId !== necklace.cardId)!.cardId, 0)
    for (let i = 0; i < count + 1; i++) put(s, "p2", FILLER.cardId, 1)
    const deckBefore = s.players.p2.deck.length
    // 発生源つきで破壊する：この誘発は「**相手の**スピリット/ネクサス/マジックの効果で
    // 破壊されたとき」限定（byOpponentEffectOnly）なので、相手(p2)の効果として渡す
    destroyNexus(s, "p1", victimNexus.instanceId, { sourcePid: "p2", sourceType: "magic" })
    assert(
        s.players.p2.field.spirits.length === 1,
        `相手のスピリット${count}体がデッキへ戻る（残り${s.players.p2.field.spirits.length}体）`,
    )
    assert(s.players.p2.deck.length === deckBefore + count, `相手のデッキが${count}枚増える`)
}

console.log("=== BS07 白：ブロックしたスピリットのコアを自分のライフに置く（ライフセービング） ===")
{
    const saving = findByEffect(
        (e) =>
            ((e["granted"] as Record<string, unknown> | undefined)?.["action"] as Record<string, unknown> | undefined)?.[
                "type"
            ] === "placeCores" &&
            ((e["granted"] as Record<string, unknown>)["action"] as Record<string, unknown>)["from"] === "self" &&
            ((e["granted"] as Record<string, unknown>)["action"] as Record<string, unknown>)["to"] === "life",
    )
    const grant = entryOf(saving, (e) => e["kind"] === "effectGrant")
    const family = String(grant["familyFilter"])
    const blockerCard = CARDS.find(
        (c) => c.type === "spirit" && (c.family ?? []).includes(family) && (c.levels?.[0]?.cores ?? 99) === 1,
    )!

    const s = base("life-saving")
    const blocker = put(s, "p1", blockerCard.cardId, 3)
    const attacker = put(s, "p2", FILLER.cardId, 1)
    s.players.p1.hand.push(saving.cardId)
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2 のアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2 がアタック")
    assert(
        act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 }) === null,
        `${saving.name}をフラッシュで使用`,
    )
    const lifeBefore = s.players.p1.life
    const coresBefore = blocker.cores
    assert(declareBlock(s, "p1", blocker.instanceId) === null, `系統「${family}」でブロック`)
    assert(
        s.players.p1.life === lifeBefore + 1 && blocker.cores === coresBefore - 1,
        `ブロックしたスピリットのコア1個が自分のライフへ（ライフ${lifeBefore}→${s.players.p1.life} / コア${coresBefore}→${blocker.cores}）`,
    )
}

console.log("=== BS07の各色ネクサス：fieldEvent.byOpponentEffectOnly（自分の効果で壊しても発揮しない） ===")
{
    // 2026-08-10 修正: 効果文は「自分のネクサスが、**相手の**スピリット/ネクサス/マジックの効果で
    // 破壊されたとき」だが、以前は破壊の発生源を問わず発火していた（自壊させるコンボが成立した）。
    // 第七弾の各色ネクサス6枚が同じ形なので、データから全部引いて同じ観点で回す
    const guarded = CARDS.filter((c) =>
        c.type === "nexus" &&
        (c.effects ?? []).some(
            (e) => e["kind"] === "fieldEvent" && e["event"] === "ownNexusDestroyed" && e["byOpponentEffectOnly"] === true,
        ),
    )
    assert(guarded.length >= 7, `byOpponentEffectOnly を持つネクサスは7枚以上（BS07の6枚＋BS21赤1枚。後の弾で増える）（実際は${guarded.length}枚）`)

    // 観測しやすい1枚（ライフが増えるもの）で、発生源の違いによる発火の有無を見る
    const garden = guarded.find((c) =>
        (c.effects ?? []).some(
            (e) =>
                (e["action"] as Record<string, unknown> | undefined)?.["type"] === "placeCores" &&
                (e["action"] as Record<string, unknown>)["to"] === "life",
        ),
    )!
    const spareNexus = CARDS.find(
        (c) =>
        c.type === "nexus" &&
        c.cardId !== garden.cardId &&
        // 効果を持たないネクサスは存在しないので、**盤面に干渉する kind を持たない**もので代用する
        !(c.effects ?? []).some((e) =>
            ["fieldEvent", "globalConstraint", "step", "triggered", "onMilledFromDeck", "constraintGrant"].includes(
                String(e["kind"]),
            ),
        ),
    )!

    // ① 相手の効果で壊された → 発揮する
    const s1 = base("nexus-destroyed-by-opponent")
    putNexus(s1, "p1", garden.cardId, 0)
    const victim1 = putNexus(s1, "p1", spareNexus.cardId, 0)
    const life1 = s1.players.p1.life
    destroyNexus(s1, "p1", victim1.instanceId, { sourcePid: "p2", sourceType: "magic" })
    assert(s1.players.p1.life === life1 + 1, "相手のマジックの効果で壊されたときは発揮する")

    // ② 自分の効果で壊した → 発揮しない
    const s2 = base("nexus-destroyed-by-self")
    putNexus(s2, "p1", garden.cardId, 0)
    const victim2 = putNexus(s2, "p1", spareNexus.cardId, 0)
    const life2 = s2.players.p1.life
    destroyNexus(s2, "p1", victim2.instanceId, { sourcePid: "p1", sourceType: "spirit" })
    assert(s2.players.p1.life === life2, "自分の効果で自分のネクサスを壊しても発揮しない")

    // ③ 発生源が分からない破壊 → 発揮しない（「相手の効果で」という限定を緩めない側に倒す）
    const s3 = base("nexus-destroyed-unknown-source")
    putNexus(s3, "p1", garden.cardId, 0)
    const victim3 = putNexus(s3, "p1", spareNexus.cardId, 0)
    const life3 = s3.players.p1.life
    destroyNexus(s3, "p1", victim3.instanceId)
    assert(s3.players.p1.life === life3, "発生源が渡されない破壊では発揮しない")
}
