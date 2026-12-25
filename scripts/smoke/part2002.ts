// smoke パート2002（神煌臨編 BS46 u02：046・051・053・RV004・054・057・059・061・063・070・071・080・086・RV006。処理順は docs/design/BS46_PLAN_basic.md）
import {
    act,
    assert,
    bpGainOf,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    fireStepTriggers,
    giveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const NEXUS = "BS04-086" // 古代闘技場（青ネクサス）

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "yellow" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some(
        (x) => x.instanceId === inst.instanceId,
    )

function ok(err: string | null, label: string) {
    assert(err === null, `${label}${err === null ? "" : `（${err}）`}`)
}

console.log("=== 前提: カードの機械確認 ===")
for (const [id, name, type] of [
    ["BS46-046", "鋼鉄機士アガピオス", "spirit"],
    ["BS46-051", "鋼鉄機王エリクトニオス", "spirit"],
    ["BS46-053", "百砲巨神機コットス", "spirit"],
    ["BS46-RV004", "調査員エウロー", "spirit"],
    ["BS46-054", "燃えぶどうトンボ", "spirit"],
    ["BS46-057", "首長虎マフート", "spirit"],
    ["BS46-059", "ペストコス", "spirit"],
    ["BS46-061", "神調査員 天使シラベル", "spirit"],
    ["BS46-063", "太陽の守護鳥ベンヌ", "spirit"],
    ["BS46-070", "砂海戦士イブン", "spirit"],
    ["BS46-071", "シー・キメラ", "spirit"],
    ["BS46-080", "砂海将軍ラァイード", "ultimate"],
    ["BS46-086", "砂海魔神", "brave"],
    ["BS46-RV006", "調査員ノルド", "spirit"],
] as const) {
    assert(getCard(id).name === name && getCard(id).type === type, `${id} は${name}`)
}
assert((getCard("BS46-054").effects ?? []).length === 0, "054 は効果なし")
assert(getCard("BS46-086").braveKind === "imajin", "086 は異魔神ブレイヴ")

console.log("=== 046: 相手ターン鋼鉄BP+・疲労ブロック・エンドステップ回復 ===")
{
    const s = game("046-aura", "main", "p2")
    const me = put(s, "p1", "BS46-046", 1) // 白・鋼鉄
    put(s, "p1", "BS46-051", 1) // 白・鋼鉄
    assert(bpGainOf(s, me) === 6000, "046-e1: 相手ターン中、白2体につき鋼鉄すべてBP+3000")
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(bpGainOf(s, me) === 0, "046-e1: 自分のターンでは効かない")
}
{
    const s = game("046-block", "attack", "p2")
    const me = put(s, "p1", "BS46-046", 1, true) // 疲労状態
    const atk = put(s, "p2", VAN, 1)
    ok(act(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手アタック")
    ok(declareBlock(s, "p1", me.instanceId), "046-e2: 疲労状態でブロックできる")
    while (s.isFlashTiming && s.battle) ok(act(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
}
{
    const s = game("046-end")
    put(s, "p1", "BS46-046", 2) // Lv2
    const ally = put(s, "p1", "BS46-051", 1, true)
    fireStepTriggers(s, "end")
    assert(!ally.isRested, "046-e3: 自分のエンドステップに鋼鉄すべてを回復")
}

console.log("=== 051: 煌臨・煌臨/アタック時選択・重装甲 ===")
{
    const s = game("051-kourin", "attack")
    enableSoulCore(s)
    const host = put(s, "p1", "BS46-046", 1) // 機人・コスト4
    const attacker = put(s, "p1", VAN, 1)
    placeBurst(s, "p2", VAN)
    s.players.p1.hand = ["BS46-051"]
    ok(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }), "アタックしてフラッシュを開く")
    ok(act(s, "p2", { type: "pass" }), "相手パス")
    ok(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), "051-e1: 機人・コスト4以上に煌臨")
    assert(host.cardId === "BS46-051", "051-e1: ホストが鋼鉄機王エリクトニオスになった")
    assert(s.players.p1.soulCore?.zone === "trash", "051-e1: ソウルコアをトラッシュに置く")
    assert(s.players.p2.burst === null || s.players.p2.burst === undefined, "051-e2: 煌臨時、相手のバースト1つを破棄")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    // アタック時は対話でデッキの下に戻す方を選ぶ（途中再開）
    const s = game("051-attack", "attack", "p1", true)
    const me = put(s, "p1", "BS46-051", 1)
    const opp = put(s, "p2", VAN, 1)
    ok(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }), "051アタック（対話）")
    assert(s.pendingChoice !== null, "051-e3: 選択肢が出る")
    const opt = s.pendingChoice!.options?.find((o) => o.includes("デッキの下"))
    assert(opt !== undefined, "051-e3: デッキの下に戻す選択肢がある")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: opt! }), "デッキの下を選ぶ")
    if (s.pendingChoice?.kind === "target") {
        ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }), "対象を選ぶ")
    }
    assert(!onField(s, "p2", opp) && s.players.p2.deck[s.players.p2.deck.length - 1] === VAN, "051-e3: 相手1体をデッキの下に戻す")
}
{
    const s = game("051-armor")
    const me = put(s, "p1", "BS46-051", 2) // Lv2
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(onField(s, "p1", me), "051-e4: 重装甲で赤のスピリットの効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["white"], "spirit")
    assert(!onField(s, "p1", me), "051-e4: 白の効果は受ける")
}

console.log("=== 053: BP合計手札戻し・バトル中BP+・バトル勝ち回復 ===")
{
    const s = game("053-return", "attack")
    const me = put(s, "p1", "BS46-053", 1)
    const opp = put(s, "p2", "BS46-051", 1) // BP7000
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "053アタック")
    assert(!onField(s, "p2", opp) && s.players.p2.hand.includes("BS46-051"), "053-e1: BP合計15000まで相手を手札に戻す")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    const s = game("053-win", "attack")
    const me = put(s, "p1", "BS46-053", 2) // Lv2 BP8000
    put(s, "p2", "BS46-051", 2) // BP11000（アタック時に手札へ戻る）
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "053 Lv2アタック")
    assert(bpGainOf(s, me) === 5000, "053-e2: アタックしている間BP+5000")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    // バトル勝ち回復：手札戻しの予算（BP15000）を超えるブロッカーとBP比較で勝つ
    const s = game("053-battlewin", "attack")
    const me = put(s, "p1", "BS46-053", 2) // Lv2 BP8000+5000
    giveBp(s, me, 10000)
    const opp = put(s, "p2", "BS46-080", 3) // アルティメット Lv4 BP17000
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "053アタック2")
    assert(onField(s, "p2", opp), "053-e1: BP15000超は手札に戻らない")
    ok(declareBlock(s, "p2", opp.instanceId), "相手ブロック")
    while (s.isFlashTiming && s.battle) ok(act(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    assert(!onField(s, "p2", opp), "053: BP勝ちで相手アルティメットを破壊")
    assert(!me.isRested, "053-e3: BPを比べ相手だけを破壊したとき回復")
}

console.log("=== RV004: 調査員耐性・相手アタックステップBP+ ===")
{
    const s = game("rv004-immune")
    const me = put(s, "p1", "BS46-RV004", 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["yellow"], "spirit")
    assert(onField(s, "p1", me), "RV004-e1: 調査員は相手のスピリットの効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["yellow"], "nexus")
    assert(!onField(s, "p1", me), "RV004-e1: ネクサスの効果は受ける")
}
{
    const s = game("rv004-aura", "attack", "p2")
    const me = put(s, "p1", "BS46-RV004", 2) // Lv2
    assert(bpGainOf(s, me) === 3000, "RV004-e2: 相手のアタックステップ中、調査員すべてBP+3000")
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(bpGainOf(s, me) === 0, "RV004-e2: 自分のアタックステップでは効かない")
}

console.log("=== 057: 召喚時BP-4000破壊・ブロックされない ===")
{
    const s = game("057-summon")
    const opp = put(s, "p2", VAN, 1) // BP1000
    s.players.p1.hand = ["BS46-057"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "057召喚")
    assert(!onField(s, "p2", opp), "057-e1: BP-4000でBP0になった相手を破壊")
}
{
    const s = game("057-summon2")
    const opp = put(s, "p2", "BS46-051", 1) // BP7000
    s.players.p1.hand = ["BS46-057"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "057召喚2")
    assert(onField(s, "p2", opp) && effectiveBp(s, "p2", opp) === 3000, "057-e1: BP7000はBP-4000で3000になり残る")
}
{
    const s = game("057-unblockable", "attack")
    const me = put(s, "p1", "BS46-057", 2) // Lv2
    const small = put(s, "p2", VAN, 1) // BP1000
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "057アタック")
    assert(declareBlock(s, "p2", small.instanceId) !== null, "057-e2: BP5000以下の相手ではブロックできない")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}

console.log("=== 059: 相手すべてBP-2000・想獣が離れたらドロー ===")
{
    const s = game("059-aura")
    put(s, "p1", "BS46-059", 1)
    const opp = put(s, "p2", "BS46-051", 1) // BP7000
    assert(effectiveBp(s, "p2", opp) === 5000, "059-e1: 相手すべてBP-2000")
}
{
    const s = game("059-draw")
    put(s, "p1", "BS46-059", 2) // Lv2
    const ally = put(s, "p1", "BS46-057", 1) // 想獣
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.length === handBefore + 1, "059-e2: 想獣が相手の効果で破壊されたときドロー")
}
{
    const s = game("059-draw-return")
    put(s, "p1", "BS46-059", 2)
    const ally = put(s, "p1", "BS46-057", 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { nameContains: "マフート" } }, undefined, ["yellow"], "spirit")
    assert(!onField(s, "p1", ally), "059: 想獣が手札に戻る")
    assert(s.players.p1.hand.length === handBefore + 2, "059-e2: 手札に戻るときもドロー（戻り1+ドロー1）")
}
{
    const s = game("059-nodraw")
    put(s, "p1", "BS46-059", 2)
    const ally = put(s, "p1", "BS46-057", 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p1.hand.length === handBefore, "059-e2: 自分の効果で破壊されたときはドローしない")
}

console.log("=== 061: オープンしてアンタークを加える・調査員召喚でドロー ===")
{
    const s = game("061-reveal")
    s.players.p1.deck = ["P15-15", VAN, VAN, ...Array.from({ length: 37 }, () => VAN)]
    s.players.p1.hand = ["BS46-061"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "061召喚")
    assert(s.players.p1.hand.includes("P15-15"), "061-e1: アンタークを含むカードを手札に加える")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VAN, "061-e1: 残りはデッキの下へ")
}
{
    const s = game("061-draw")
    put(s, "p1", "BS46-061", 2) // Lv2
    put(s, "p1", "BS46-061", 2) // 同名2体目
    s.players.p1.hand = ["BS46-RV004"] // 調査員
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "調査員召喚")
    assert(s.players.p1.hand.length === 1, "061-e2: 調査員召喚でドロー（同名2体でも1回、手札-1+1）")
    s.players.p1.hand.push("BS46-RV006")
    const hand2 = s.players.p1.hand.length
    ok(act(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1 }), "調査員2体目召喚")
    assert(s.players.p1.hand.length === hand2 - 1, "061-e2: ターンに1回で2回目はドローしない")
}
{
    // 自身をLv2で召喚したときは発揮しない
    const s = game("061-self")
    s.players.p1.hand = ["BS46-061"]
    ok(act(s, "p1", { type: "summon", handIndex: 0, level: 2 }), "061 Lv2召喚")
    assert(s.players.p1.hand.length === 0, "061-e2: 自身の召喚ではドローしない")
}

console.log("=== 063: 想獣コスト4/6/8破壊耐性・バウンス耐性・ブロックされない ===")
{
    const s = game("063-immune")
    const me = put(s, "p1", "BS46-063", 1) // 想獣・コスト4
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["yellow"], "spirit")
    assert(onField(s, "p1", me), "063-e1: コスト4の想獣は相手の効果で破壊されない")
    const small = put(s, "p1", "BS46-057", 1) // 想獣・コスト2
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { nameContains: "マフート" } }, undefined, ["yellow"], "spirit")
    assert(!onField(s, "p1", small), "063-e1: コスト2の想獣は破壊される")
}
{
    const s = game("063-bounce")
    const me = put(s, "p1", "BS46-063", 2) // Lv2
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["yellow"], "spirit")
    assert(onField(s, "p1", me), "063-e2: Lv2は相手の効果で手札に戻らない")
}
{
    const s = game("063-unblockable", "attack")
    const me = put(s, "p1", "BS46-063", 2) // Lv2
    const small = put(s, "p2", VAN, 1)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "063アタック")
    assert(declareBlock(s, "p2", small.instanceId) !== null, "063-e3: BP10000以下の相手ではブロックできない")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}

console.log("=== 070: ドロー破棄で破壊・砂海が破壊したらコア ===")
{
    const s = game("070-attack", "attack", "p1", true)
    const me = put(s, "p1", "BS46-070", 1)
    const opp = put(s, "p2", VAN, 1) // コスト1
    s.players.p1.hand = ["BS46-070"] // 獣頭
    ok(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }), "070アタック（対話）")
    // ドロー2枚のあと破棄選択：獣頭（手札の先頭）を選ぶ
    assert(s.pendingChoice !== null, "070-e1: 破棄選択が出る")
    const idx = s.players.p1.hand.indexOf("BS46-070")
    ok(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx }), "獣頭を破棄")
    assert(!onField(s, "p2", opp), "070-e1: 獣頭を破棄したときコスト4以下の相手を破壊")
}
{
    const s = game("070-core", "attack")
    const me = put(s, "p1", "BS46-070", 2) // Lv2・砂海
    const opp = put(s, "p2", VAN, 1)
    const coresBefore = s.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0)
    resolveAction(s, "p1", me, { type: "destroy", count: 1 }, undefined, ["blue"], "spirit")
    assert(!onField(s, "p2", opp), "070: 砂海の効果で相手を破壊")
    const coresAfter = s.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(coresAfter === coresBefore + 2, "070-e2: ボイドからコア2個を自分のスピリットに置く")
}

console.log("=== 071: ネクサスにコアを置いて回復・青ネクサスBP+ ===")
{
    const s = game("071", "attack")
    const me = put(s, "p1", "BS46-071", 3) // Lv2
    const nexus = put(s, "p1", NEXUS, 0) // 青
    put(s, "p1", NEXUS, 0)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "071アタック")
    assert(bpGainOf(s, me) === 6000, "071-e2: 青のネクサス2つにつきBP+3000")
    assert(nexus.cores === 1, "071-e1: ボイドからコア1個を自分のネクサスに置く")
    assert(!me.isRested, "071-e1: そうしたとき回復する")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}

console.log("=== 080: 召喚条件・バースト・エンドステップ回復 ===")
{
    const s = game("080-condition")
    s.players.p1.life = 1
    s.players.p1.hand = ["BS46-080"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "080: ライフ1では召喚できない")
    s.players.p1.life = 2
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "080: ライフ2以上で召喚できる")
}
{
    const s = game("080-burst")
    const a = put(s, "p2", VAN, 1)
    const b = put(s, "p2", VAN, 1)
    s.players.p2.hand = [VAN, VAN]
    placeBurst(s, "p1", "BS46-080")
    // 相手の効果で相手の手札が増える（2枚ドロー→手札4枚）
    resolveAction(s, "p2", null, { type: "draw", count: 2 }, undefined, ["blue"], "spirit")
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.[0]
        assert(opt !== undefined, "080-e1: バースト発動確認が出る")
        ok(handleAction(s, "p1", { type: "resolveChoice", option: opt! }), "バースト発動")
    }
    assert(!onField(s, "p2", a) && !onField(s, "p2", b), "080-e1: 相手の手札4枚につきコスト8以下の相手2体を破壊")
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === "BS46-080"), "080-e1: この効果発揮後、コストを支払わずに召喚")
}
{
    const s = game("080-end")
    put(s, "p1", "BS46-080", 3) // Lv4
    const ally = put(s, "p1", "BS46-070", 1, true) // 砂海
    fireStepTriggers(s, "end")
    assert(!ally.isRested, "080-e2: 自分のエンドステップに砂海すべてを回復")
}

console.log("=== 086: 合体中コスト0・アタック時獣頭にコア ===")
{
    const s = game("086", "attack")
    const host = put(s, "p1", "BS46-070", 1) // コスト4・獣頭
    const other = put(s, "p1", "BS46-080", 1) // アルティメット・コスト8
    const ally = put(s, "p1", "BS46-070", 1) // 獣頭
    const brave = createInstance("BS46-086", s.turn - 1, 0)
    attachBrave(s, "p1", host, brave, { slot: "left" })
    attachBrave(s, "p1", other, brave, { slot: "right" })
    assert(host.braveComposite?.cost === 0, "086-e1: 合体中このブレイヴをコスト0として扱う")
    const allyCores = ally.cores
    const otherCores = other.cores
    const hostCores = host.cores
    ok(act(s, "p1", { type: "attack", instanceId: host.instanceId }), "086ホストでアタック")
    assert(ally.cores + other.cores === allyCores + otherCores + 1 && host.cores === hostCores, "086-e2: このスピリット以外の獣頭にコア1個を置く")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}

console.log("=== RV006: 調査員アタックで破壊・Lv+1扱い ===")
{
    const s = game("rv006-attack", "attack")
    put(s, "p1", "BS46-RV006", 1)
    const atk = put(s, "p1", "BS46-RV004", 1) // 調査員2体
    const opp = put(s, "p2", "BS46-057", 1) // コスト2
    const big = put(s, "p2", "BS46-046", 1) // コスト4
    ok(act(s, "p1", { type: "attack", instanceId: atk.instanceId }), "調査員アタック")
    assert(!onField(s, "p2", opp), "RV006-e1: 調査員2体の体数以下のコストの相手を破壊")
    assert(onField(s, "p2", big), "RV006-e1: コスト4は破壊されない")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    // Lv2のRV006がいると、Lv1の調査員もLv2として扱われRV004-e2（Lv2）が効く
    const s = game("rv006-level", "attack", "p2")
    put(s, "p1", "BS46-RV006", 3) // Lv2（コア3）
    const ally = put(s, "p1", "BS46-RV004", 1) // コア1＝本来Lv1
    assert(bpGainOf(s, ally) === 3000, "RV006-e2: 調査員すべてのLvを1つ上として扱う（RV004-e2が効く）")
}
