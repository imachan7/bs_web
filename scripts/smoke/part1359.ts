// smoke パート1359（#1103 ソウルコア段2：部品 A・B・C・D・E・G）
//   A selfHasSoulCore（AuraCondition／IfCond／誘発条件で同一判定）
//   B filter.hasSoulCore
//   C paidWithSoulCore（召喚の発動確認・マジックの対象選択をまたいでも消えない）
//   D moveSoulCore（reserve／trash／instance・pay の cost・デメリット・chooseActionMode）
//   E soulCoreIn {whose, zone}
//   G soulCorePlaced（【覚醒】でこのスピリット／別の自分のスピリット・効果でトラッシュ・支払いでトラッシュ）
import { act, assert, createGame, createInstance, enableSoulCore, fireTrigger, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { checkAuraCondition, matchesTarget } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MAGIC = "BS01-123" // part545 で使用実績のあるマジック
const AWAKENER = "BS01-013" // タウロスナイト【覚醒】

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.field.spirits = []
        p.field.nexuses = []
    }
    enableSoulCore(s)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 2) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== A. selfHasSoulCore（継続・if・誘発条件） ===")
{
    const s = game("1359a")
    const me = put(s, "p1", VANILLA)
    assert(!checkAuraCondition(s, "p1", { selfHasSoulCore: true }, me), "載っていなければ継続条件は不成立")
    resolveAction(s, "p1", me, { type: "if", cond: { selfHasSoulCore: true }, then: { type: "draw", count: 1 } } as never)
    assert(s.players.p1.hand.length === 0, "載っていなければ if は引かない")
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    assert(checkAuraCondition(s, "p1", { selfHasSoulCore: true }, me), "載っていれば継続条件が成立")
    resolveAction(s, "p1", me, { type: "if", cond: { selfHasSoulCore: true }, then: { type: "draw", count: 1 } } as never)
    assert(s.players.p1.hand.length === 1, "載っていれば if が引く")
    // 誘発条件
    const effects = getCard(VANILLA).effects as unknown as object[]
    effects.push({ id: "t-a", kind: "triggered", trigger: "onAttack", levels: [1, 2, 3], optional: false, condition: { selfHasSoulCore: true }, action: { type: "draw", count: 1 } })
    try {
        fireTrigger(s, "p1", me, "onAttack")
        assert(s.players.p1.hand.length === 2, "載っていれば誘発条件を通って引く")
        moveSoulCore(s.players.p1, { zone: "reserve" })
        fireTrigger(s, "p1", me, "onAttack")
        assert(s.players.p1.hand.length === 2, "載っていなければ誘発しない")
    } finally {
        effects.pop()
    }
}

console.log("=== B. filter.hasSoulCore ===")
{
    const s = game("1359b")
    const foe = put(s, "p2", VANILLA)
    assert(matchesTarget(s, "p2", foe, { hasSoulCore: false } as never), "載っていない相手は hasSoulCore:false に合う")
    assert(!matchesTarget(s, "p2", foe, { hasSoulCore: true } as never), "載っていない相手は hasSoulCore:true に合わない")
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: foe.instanceId })
    assert(matchesTarget(s, "p2", foe, { hasSoulCore: true } as never), "載っている相手は hasSoulCore:true に合う")
    assert(!matchesTarget(s, "p2", foe, { hasSoulCore: false } as never), "載っている相手は hasSoulCore:false に合わない")
}

console.log("=== C. paidWithSoulCore：召喚の発動確認をまたぐ ===")
function summonPaid(seed: string, withSoul: boolean): number {
    const s = game(seed, true)
    const effects = getCard(VANILLA).effects as unknown as object[]
    effects.push({ id: "t-c", kind: "triggered", trigger: "onSummon", levels: [1], optional: true, action: { type: "if", cond: { paidWithSoulCore: true }, then: { type: "draw", count: 1 } } })
    try {
        s.players.p1.hand = [VANILLA]
        assert(act(s, "p1", { type: "summon", handIndex: 0, ...(withSoul ? { paySoulCoreFromReserve: true } : {}) }) === null, `召喚できる（ソウルコア使用=${withSoul}）`)
        assert(s.pendingChoice?.confirm === true, "任意の召喚時効果の発動確認で止まる")
        assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動確認に答える")
        return s.players.p1.hand.length
    } finally {
        effects.pop()
    }
}
assert(summonPaid("1359c1", true) === 1, "ソウルコアで払った召喚は確認をまたいでも paidWithSoulCore が残り引く")
assert(summonPaid("1359c2", false) === 0, "通常コアで払った召喚は引かない")

console.log("=== C. paidWithSoulCore：マジックの対象選択をまたぐ ===")
function magicPaid(seed: string, withSoul: boolean): number {
    const s = game(seed, true)
    const card = getCard(MAGIC)
    const saved = card.effects
    ;(card as { effects: unknown }).effects = [
        { id: "t-m", kind: "magic", timing: "main", action: { type: "sequence", actions: [
            { type: "exhaust", count: 1 },
            { type: "if", cond: { paidWithSoulCore: true }, then: { type: "draw", count: 1 } },
        ] } },
    ]
    try {
        put(s, "p2", VANILLA)
        put(s, "p2", VANILLA)
        s.players.p1.hand = [MAGIC]
        assert(act(s, "p1", { type: "castMagic", handIndex: 0, ...(withSoul ? { paySoulCoreFromReserve: true } : {}) }) === null, `マジックを使用できる（ソウルコア使用=${withSoul}）`)
        assert(s.pendingChoice !== null && s.pendingChoice.candidates.length >= 2, "疲労させる対象の選択で止まる")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice!.candidates[0]! }) === null, "対象を選ぶ")
        return s.players.p1.hand.length
    } finally {
        ;(card as { effects: unknown }).effects = saved
    }
}
assert(magicPaid("1359c3", true) === 1, "ソウルコアで払ったマジックは対象選択をまたいでも paidWithSoulCore が残り引く")
assert(magicPaid("1359c4", false) === 0, "通常コアで払ったマジックは引かない")

console.log("=== D. moveSoulCore ===")
{
    const s = game("1359d")
    const me = put(s, "p1", VANILLA, 3)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    resolveAction(s, "p1", me, { type: "moveSoulCore", from: "self", to: "reserve" } as never)
    assert(s.players.p1.soulCore?.zone === "reserve" && me.cores === 3, "自身の上からリザーブへ移る")
    resolveAction(s, "p1", me, { type: "moveSoulCore", from: "trash", to: "instance", target: "self" } as never)
    assert(s.players.p1.soulCore?.zone === "reserve", "from が合わなければ不発")
    resolveAction(s, "p1", me, { type: "pay", cost: { type: "moveSoulCore", from: "reserve", to: "trash" }, then: { type: "draw", count: 1 } } as never)
    assert(s.players.p1.soulCore?.zone === "trash" && s.players.p1.hand.length === 1, "pay の cost としてトラッシュへ置いて引く")
    resolveAction(s, "p1", me, { type: "moveSoulCore", from: "trash", to: "instance", target: "self" } as never)
    assert(s.players.p1.soulCore?.zone === "instance" && me.cores === 4, "トラッシュから自身の上へ置く")
    // 維持コアちょうどで自身のソウルコアを払うと、消滅しながら発揮できる（ルールマニュアル Ver.17.0・Q952。2026-12-13 に逆の期待値から直した）
    const s2 = game("1359d2")
    const me2 = put(s2, "p1", VANILLA, 0)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: me2.instanceId })
    resolveAction(s2, "p1", me2, { type: "pay", cost: { type: "moveSoulCore", from: "self", to: "trash" }, then: { type: "draw", count: 1 } } as never)
    assert(s2.players.p1.hand.length === 1 && s2.players.p1.soulCore?.zone === "trash" && s2.players.p1.field.spirits.length === 0, "消滅しながら払って発揮できる")
    // 「コア2個か、ソウルコア1個」は chooseActionMode で並べる
    const s3 = game("1359d3", true)
    const me3 = put(s3, "p1", VANILLA, 3)
    resolveAction(s3, "p1", me3, { type: "chooseActionMode", modes: [
        { label: "コア2個", actions: [{ type: "pay", cost: { type: "removeCores", from: ["spirit"], count: 2, target: "self", to: "trash" }, then: { type: "draw", count: 1 } }] },
        { label: "ソウルコア1個", actions: [{ type: "pay", cost: { type: "moveSoulCore", to: "trash" }, then: { type: "draw", count: 1 } }] },
    ] } as never)
    assert(s3.pendingChoice?.options?.length === 2, "2つのモードが出る")
    assert(act(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! }) === null, "ソウルコアのモードを選ぶ")
    if (s3.pendingChoice?.confirm === true) act(s3, "p1", { type: "resolveChoice", option: "発動する" })
    assert(s3.players.p1.soulCore?.zone === "trash" && s3.players.p1.hand.length === 1, "ソウルコア1個で払って引く")
}

console.log("=== E. soulCoreIn {whose, zone} ===")
{
    const s = game("1359e")
    const me = put(s, "p1", VANILLA)
    assert(checkAuraCondition(s, "p1", { soulCoreIn: { whose: "own", zone: "reserve" } }, me), "自分のリザーブにある")
    assert(!checkAuraCondition(s, "p1", { soulCoreIn: { whose: "own", zone: "trash" } }, me), "自分のトラッシュにはない")
    assert(checkAuraCondition(s, "p1", { soulCoreIn: { whose: "opponent", zone: "reserve" } }, me), "相手のリザーブにある")
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    assert(checkAuraCondition(s, "p1", { soulCoreIn: { whose: "own", zone: "field" } }, me), "自分のフィールドにある")
    assert(!checkAuraCondition(s, "p1", { soulCoreIn: { whose: "own", zone: "reserve" } }, me), "リザーブにはもうない")
    moveSoulCore(s.players.p2, { zone: "trash" })
    resolveAction(s, "p1", me, { type: "if", cond: { soulCoreIn: { whose: "opponent", zone: "trash" } }, then: { type: "draw", count: 1 } } as never)
    assert(s.players.p1.hand.length === 1, "相手のトラッシュにあるとき if が引く")
}

console.log("=== G. soulCorePlaced ===")
{
    // 場面1・2：【覚醒】でこのスピリット（selfOnly）と、別の自分のスピリット（subjectSide own）
    const s = game("1359g", true)
    const awakener = put(s, "p1", AWAKENER, 1)
    const watcher = put(s, "p1", VANILLA, 2)
    const source = put(s, "p1", "BS01-001", 3)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: source.instanceId })
    const effectsA = getCard(AWAKENER).effects as unknown as object[]
    const effectsW = getCard(VANILLA).effects as unknown as object[]
    effectsA.push({ id: "t-g1", kind: "fieldEvent", event: "soulCorePlaced", levels: [1, 2, 3], selfOnly: true, soulCorePlacedBy: "awaken", action: { type: "draw", count: 1 } })
    effectsW.push({ id: "t-g2", kind: "fieldEvent", event: "soulCorePlaced", levels: [1, 2, 3], subjectSide: "own", subjectFilter: { kinds: ["spirit"] }, soulCorePlacedBy: "awaken", selfMode: "source", action: { type: "draw", count: 1 } })
    try {
        // 効果で置いても、【覚醒】でないのでどちらも発揮しない
        resolveAction(s, "p1", awakener, { type: "moveSoulCore", from: "field", to: "instance", target: "self" } as never)
        assert(s.players.p1.hand.length === 0, "効果で置かれたときは【覚醒】限定の誘発は発揮しない")
        moveSoulCore(s.players.p1, { zone: "instance", instanceId: source.instanceId })
        source.cores = 1
        s.phase = "attack"
        assert(act(s, "p1", { type: "attack", instanceId: awakener.instanceId }) === null, "アタックしてフラッシュへ")
        assert(act(s, "p2", { type: "pass" }) === null, "防御側がパス")
        assert(act(s, "p1", { type: "awaken", instanceId: awakener.instanceId, fromInstanceId: source.instanceId, count: 1 }) === null, "覚醒でコアを移す")
        while (s.pendingChoice?.options) assert(act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! }) === null, "同時発揮の順番を選ぶ")
        assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.hand.length === 2, "【覚醒】でこのスピリットに置かれたら selfOnly が、別の自分のスピリットに置かれたら subjectSide own が発揮して引く")
        assert(watcher.cores === 2, "見ている側の個体は変わらない")
    } finally {
        effectsA.pop()
        effectsW.pop()
    }
    // 場面3・4：自分のスピリットの効果（pay の cost を含む）で自分のトラッシュ（動く）／召喚コストの支払いでトラッシュ（動かない）
    const s2 = game("1359g2")
    const me = put(s2, "p1", VANILLA, 2)
    const effects2 = getCard(VANILLA).effects as unknown as object[]
    effects2.push({ id: "t-g3", kind: "fieldEvent", event: "soulCorePlaced", levels: [1, 2, 3], subjectSide: "own", soulCorePlacedTo: "trash", causedByOwnEffect: "spirit", selfMode: "source", action: { type: "draw", count: 1 } })
    try {
        resolveAction(s2, "p1", me, { type: "moveSoulCore", from: "reserve", to: "trash" } as never)
        assert(s2.players.p1.soulCore?.zone === "trash" && s2.players.p1.hand.length === 1, "自分のスピリットの効果でトラッシュに置かれたら発揮して引く")
        moveSoulCore(s2.players.p1, { zone: "reserve" })
        resolveAction(s2, "p1", me, { type: "pay", cost: { type: "moveSoulCore", from: "reserve", to: "trash" }, then: { type: "draw", count: 1 } } as never)
        assert(s2.players.p1.soulCore?.zone === "trash" && s2.players.p1.hand.length === 3, "スピリット効果の pay の cost でトラッシュに置かれたときも発揮する（then 1枚＋誘発 1枚）")
        moveSoulCore(s2.players.p1, { zone: "reserve" })
        s2.players.p1.hand.push(AWAKENER)
        const handBefore = s2.players.p1.hand.length
        assert(act(s2, "p1", { type: "summon", handIndex: handBefore - 1, paySoulCoreFromReserve: true }) === null, "ソウルコアでコストを払って召喚できる")
        assert(s2.players.p1.soulCore?.zone === "trash" && s2.players.p1.hand.length === handBefore - 1, "召喚のコスト支払いでトラッシュへ送っても発揮しない")
    } finally {
        effects2.pop()
    }
}
