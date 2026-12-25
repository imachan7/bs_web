// smoke パート1973（BSC31 u06：002・003・005・007・036・039。F31-1 場のスピリットから始める手札との入れ替え。処理順は docs/design/BSC31_PLAN.md、部品は docs/design/BSC31_PARTS.md F31-1）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { activatableAbilities } from "../../shared/rules/activation"
import { handCardBanned } from "../../shared/rules/constraints"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PRIV = "BSC16-001" // ラン・ブレイセア（黄・コスト0・詩姫/私服）

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => RED1)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const hasCard = (s: GameState, pid: PlayerId, cardId: string) => s.players[pid].field.spirits.some((x) => x.cardId === cardId)
const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }) =>
    s.players[pid].field.spirits.some((x) => x.instanceId === inst.instanceId)

function ok(err: string | null, label: string) {
    assert(err === null, `${label}${err === null ? "" : `（${err}）`}`)
}

// 自分のアタックでフラッシュを開き、防御側がパスして自分の優先権にする
function ownFlash(s: GameState, attacker: { instanceId: string }) {
    ok(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }), "アタックしてフラッシュを開く")
    if (s.pendingChoice === null && s.isFlashTiming && s.priorityPlayer === "p2") {
        ok(handleAction(s, "p2", { type: "pass" }), "防御側パス")
    }
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "自分のフラッシュ優先権")
}

console.log("=== 前提: カードの機械確認 ===")
for (const [id, name, cost] of [
    ["BSC31-002", "［夏休み］エマ・ジーン", 3],
    ["BSC31-003", "［夏休み］グリーフィア・ダルク", 3],
    ["BSC31-005", "［サマーフレンド］センリ・タイガ", 3],
    ["BSC31-007", "［学園制服］ライザ・ダイノーブ", 4],
    ["BSC31-036", "［夏休み］ローリア・シープス", 3],
    ["BSC31-039", "［学園制服］マウ・チュッチュ", 2],
    ["BSC28-005", "［みんなのお姉さん］エマ・ジーン", 5],
    ["BSC28-002", "［学園制服］グリーフィア・ダルク", 4],
    ["BSC28-008", "［焔姫］センリ・タイガ", 7],
    ["BSC28-041", "［シャイガール］ローリア・シープス", 5],
    ["BSC31-040", "［アイドルマジシャン］マウ・チュッチュ", 2],
] as const) {
    const c = getCard(id)
    assert(c.name === name && c.type === "spirit" && c.cost === cost, `${id} は ${name}（コスト${cost}）`)
}
assert(getCard("BSC28-005").family.includes("衣装") && !getCard("BSC31-040").family.includes("制服"), "入れ替え先の系統確認")

console.log("=== 002 エマ・ジーン ===")
{
    // e1: メインに「夏休み」を含む味方が召喚されたらドロー。2体いても重複しない。自身の召喚では引かない
    const s = game("002-draw")
    put(s, "p1", "BSC31-002", 1)
    put(s, "p1", "BSC31-002", 1)
    s.players.p1.hand = ["BSC31-003"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "夏休みグリーフィアを召喚")
    assert(s.players.p1.hand.length === 1, "002-e1: 重複せず1枚ドロー")
    const s2 = game("002-self")
    s2.players.p1.hand = ["BSC31-002"]
    ok(act(s2, "p1", { type: "summon", handIndex: 0 }), "002自身を召喚")
    assert(s2.players.p1.hand.length === 0, "002-e1: 自身の召喚では発揮しない（Q12164）")
}
{
    // e2: Lv3・自分のアタックステップのフラッシュで衣装版と入れ替え。疲労・コアを引き継ぐ
    const s = game("002-swap", "attack")
    const me = put(s, "p1", "BSC31-002", 3, true)
    const atk = put(s, "p1", RED1, 1)
    s.players.p1.hand = ["BSC28-005"]
    ownFlash(s, atk)
    assert(activatableAbilities(s, "p1", me).some((a) => a.effectId === "BSC31-002-e2"), "002-e2: 起動ボタン候補に出る")
    assert(enumerateLegalMoves(s, "p1").some((m) => m.action.type === "activateAbility" && m.action.effectId === "BSC31-002-e2"), "002-e2: AIが列挙できる")
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-002-e2" }), "002-e2: 入れ替え")
    assert(me.cardId === "BSC28-005" && me.isRested && me.cores === 3, "002-e2: 同じ状態（疲労・コア3）で入れ替わる")
    assert(s.players.p1.hand.includes("BSC31-002"), "002-e2: 元のスピリットは手札に戻る")
    // Lv2では使えない
    const s2 = game("002-swap-lv2", "attack")
    const me2 = put(s2, "p1", "BSC31-002", 2)
    const atk2 = put(s2, "p1", RED1, 1)
    s2.players.p1.hand = ["BSC28-005"]
    ownFlash(s2, atk2)
    assert(!activatableAbilities(s2, "p1", me2).some((a) => a.effectId === "BSC31-002-e2"), "002-e2: Lv2では候補に出ない")
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-002-e2" }) !== null, "002-e2: Lv2ではサーバーも拒否")
    // 相手のアタックステップでは使えない（自分のアタックステップ限定）
    const s3 = game("002-swap-opp", "attack", "p2")
    const me3 = put(s3, "p1", "BSC31-002", 3)
    const atk3 = put(s3, "p2", RED1, 1)
    s3.players.p1.hand = ["BSC28-005"]
    ok(act(s3, "p2", { type: "attack", instanceId: atk3.instanceId }), "相手アタック")
    assert(s3.priorityPlayer === "p1", "防御側の優先権")
    assert(act(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BSC31-002-e2" }) !== null, "002-e2: 相手のアタックステップでは使えない")
}
{
    // e2 対話: 手札候補2枚から選ぶ。選ばなければ入れ替わらない
    const s = game("002-swap-choice", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-002", 3)
    const atk = put(s, "p1", RED1, 1)
    s.players.p1.hand = ["BSC28-004", "BSC28-005"]
    ownFlash(s, atk)
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-002-e2" }), "002-e2: 起動（対話）")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardIndices?.length === 2, "002-e2: 手札2枚の選択待ち")
    ok(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }), "002-e2: 2枚目を選ぶ")
    assert(me.cardId === "BSC28-005" && s.players.p1.hand.includes("BSC31-002") && s.players.p1.hand.includes("BSC28-004"), "002-e2: 選んだ1枚と入れ替わる")
    const s2 = game("002-swap-skip", "attack", "p1", true)
    const me2 = put(s2, "p1", "BSC31-002", 3)
    const atk2 = put(s2, "p1", RED1, 1)
    s2.players.p1.hand = ["BSC28-004", "BSC28-005"]
    ownFlash(s2, atk2)
    ok(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-002-e2" }), "002-e2: 起動（対話2）")
    ok(handleAction(s2, "p1", { type: "resolveChoice" }), "002-e2: 選ばない")
    assert(me2.cardId === "BSC31-002" && s2.players.p1.hand.length === 2, "002-e2: 選ばなければ入れ替わらない")
}

{
    // e2: 合体ブレイヴも引き継ぐ
    const s = game("002-swap-brave", "attack")
    const me = put(s, "p1", "BSC31-002", 3)
    attachBrave(s, "p1", me, createInstance("BS10-062", s.turn - 1, 0))
    refreshLevelAsOverrides(s)
    const atk = put(s, "p1", RED1, 1)
    s.players.p1.hand = ["BSC28-005"]
    ownFlash(s, atk)
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-002-e2" }), "002-e2: 合体中に入れ替え")
    assert(me.cardId === "BSC28-005" && (me.braveRefs?.length ?? 0) === 1, "002-e2: 合体ブレイヴを引き継ぐ")
}

console.log("=== 003 グリーフィア・ダルク ===")
{
    // e1: マイユニットで私服を並べ、BP7000以下の相手を手札へ
    const s = game("003-myunit", "attack")
    const me = put(s, "p1", "BSC31-003", 1)
    put(s, "p1", PRIV, 1)
    const opp = put(s, "p2", RED1, 1)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "003でアタック")
    assert(!onField(s, "p2", opp) && s.players.p2.hand.includes(RED1), "003-e1: BP7000以下を手札に戻す")
    const s2 = game("003-myunit-none", "attack")
    const me2 = put(s2, "p1", "BSC31-003", 1)
    const opp2 = put(s2, "p2", RED1, 1)
    ok(act(s2, "p1", { type: "attack", instanceId: me2.instanceId }), "003でアタック（私服なし）")
    assert(onField(s2, "p2", opp2), "003-e1: 並べられなければ戻さない")
}
{
    // e2: Lv2で衣装版と入れ替え。Lv1では使えない。衣装でない同名（私服）とは入れ替えられない
    const s = game("003-swap", "attack")
    const me = put(s, "p1", "BSC31-003", 3)
    const atk = put(s, "p1", RED1, 1)
    s.players.p1.hand = ["BSC28-002"]
    ownFlash(s, atk)
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-003-e2" }), "003-e2: 入れ替え")
    assert(me.cardId === "BSC28-002" && s.players.p1.hand.includes("BSC31-003"), "003-e2: 衣装版と入れ替わる")
    const s2 = game("003-swap-lv1", "attack")
    const me2 = put(s2, "p1", "BSC31-003", 1)
    const atk2 = put(s2, "p1", RED1, 1)
    s2.players.p1.hand = ["BSC28-002"]
    ownFlash(s2, atk2)
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-003-e2" }) !== null, "003-e2: Lv1では使えない")
}

console.log("=== 005 センリ・タイガ ===")
{
    // e1: 自分のフレンド（コスト5/6/7）でオープンされたとき、コスト3の005がコスト5としても扱われて召喚できる
    const s = game("005-friend", "attack")
    const src = put(s, "p1", "BSC28-006", 1)
    s.players.p1.deck = ["BSC31-005", ...s.players.p1.deck]
    ok(act(s, "p1", { type: "attack", instanceId: src.instanceId }), "フレンド持ちでアタック")
    assert(hasCard(s, "p1", "BSC31-005"), "005-e1: コスト5としても扱われフレンドで召喚できる")
}
{
    // e2: 入れ替えるときBP10000以下の相手1体を手札へ。入れ替え先の『召喚時』は発揮しない
    const s = game("005-swap", "attack")
    const me = put(s, "p1", "BSC31-005", 3)
    const atk = put(s, "p1", RED1, 1)
    const opp = put(s, "p2", RED1, 1)
    const opp2 = put(s, "p2", RED1, 1)
    const opp2Bp = effectiveBp(s, "p2", opp2)
    s.players.p1.hand = ["BSC28-008"]
    ownFlash(s, atk)
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-005-e2" }), "005-e2: 入れ替え")
    assert(me.cardId === "BSC28-008" && s.players.p1.hand.includes("BSC31-005"), "005-e2: 衣装版と入れ替わる")
    assert([opp, opp2].filter((o) => onField(s, "p2", o)).length === 1 && s.players.p2.hand.includes(RED1), "005-e2: 入れ替えと同時に相手1体を手札へ")
    const rest = [opp, opp2].find((o) => onField(s, "p2", o))!
    assert(effectiveBp(s, "p2", rest) === opp2Bp, "005-e2: 入れ替え先の『召喚時』BP-12000は発揮しない")
    // 入れ替えなければバウンスもしない（Lv1では起動できない）
    const s2 = game("005-swap-lv1", "attack")
    const me2 = put(s2, "p1", "BSC31-005", 1)
    const atk2 = put(s2, "p1", RED1, 1)
    const oppB = put(s2, "p2", RED1, 1)
    s2.players.p1.hand = ["BSC28-008"]
    ownFlash(s2, atk2)
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-005-e2" }) !== null, "005-e2: Lv1では使えない")
    assert(onField(s2, "p2", oppB), "005-e2: 入れ替えなければバウンスしない")
}
{
    // e2 対話: 入れ替え後のバウンス対象を選ぶ（途中再開）
    const s = game("005-swap-choice", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-005", 3)
    const atk = put(s, "p1", RED1, 1)
    const opp = put(s, "p2", RED1, 1)
    const opp2 = put(s, "p2", "BSC16-001", 1)
    s.players.p1.hand = ["BSC28-008"]
    ownFlash(s, atk)
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-005-e2" }), "005-e2: 起動（対話）")
    assert(me.cardId === "BSC28-008", "005-e2: 先に入れ替わる")
    assert(s.pendingChoice?.kind === "target", "005-e2: バウンス対象の選択待ち")
    ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId }), "005-e2: 対象を選ぶ")
    assert(onField(s, "p2", opp) && !onField(s, "p2", opp2) && s.players.p2.hand.includes("BSC16-001"), "005-e2: 選んだ相手が手札へ")
}

console.log("=== 007 ライザ・ダイノーブ ===")
{
    // e1: 制服版自身（制服を持つ同名）とは入れ替えられない
    const s = game("007-swap-uniform", "attack")
    const me = put(s, "p1", "BSC31-007", 1)
    const atk = put(s, "p1", RED1, 1)
    s.players.p1.hand = ["BSC31-007"]
    ownFlash(s, atk)
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-007-e1" }) !== null, "007-e1: 制服版とは入れ替えられない")
    // 制服を持たない同名（BSC31-008）は1本目PR #2062側。入った枝では入れ替え＋破壊まで確かめる
    let has008 = true
    try {
        getCard("BSC31-008")
    } catch {
        has008 = false
    }
    if (has008) {
        const s2 = game("007-swap", "attack")
        const me2 = put(s2, "p1", "BSC31-007", 1)
        const atk2 = put(s2, "p1", RED1, 1)
        const opp = put(s2, "p2", RED1, 1)
        s2.players.p1.hand = ["BSC31-008"]
        ownFlash(s2, atk2)
        ok(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-007-e1" }), "007-e1: 入れ替え")
        assert(me2.cardId === "BSC31-008" && !onField(s2, "p2", opp), "007-e1: 入れ替えと同時にBP4000以下を破壊")
    } else {
        console.log("007-e1: BSC31-008 がまだ無い枝のため、入れ替え成立場面は #2062 取り込み後に有効")
    }
}
{
    // e2: Lv2・疲労状態で相手のスピリット/ブレイヴ効果を受けない。マジックと回復状態は受ける
    const s = game("007-immune")
    const me = put(s, "p1", "BSC31-007", 2, true)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["yellow"], "spirit")
    assert(onField(s, "p1", me), "007-e2: Lv2疲労は相手スピリット効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["yellow"], "brave")
    assert(onField(s, "p1", me), "007-e2: Lv2疲労は相手ブレイヴ効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["yellow"], "magic")
    assert(!onField(s, "p1", me), "007-e2: 相手マジック効果は受ける")
    const s2 = game("007-immune-active")
    const me2 = put(s2, "p1", "BSC31-007", 2, false)
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["yellow"], "spirit")
    assert(!onField(s2, "p1", me2), "007-e2: 回復状態は相手スピリット効果を受ける")
}

console.log("=== 036 ローリア・シープス ===")
{
    // e1: マイユニットで並べられたとき、このバトルの間アタッカーと自身をBP+3000
    const s = game("036-myunit", "attack")
    const atk = put(s, "p1", "BSC31-004", 2)
    const me = put(s, "p1", "BSC31-036", 1)
    const atkBp = effectiveBp(s, "p1", atk)
    const meBp = effectiveBp(s, "p1", me)
    ok(act(s, "p1", { type: "attack", instanceId: atk.instanceId }), "マイユニットでアタックし036を並べる")
    assert(effectiveBp(s, "p1", atk) === atkBp + 3000, "036-e1: アタックしている自分のスピリットをBP+3000")
    assert(effectiveBp(s, "p1", me) === meBp + 3000, "036-e1: このスピリットもBP+3000")
}
{
    // e2: お互いのアタックステップ。相手のアタック中（防御側の優先権）でも入れ替えられる。Lv1では使えない
    const s = game("036-swap-opp", "attack", "p2")
    const me = put(s, "p1", "BSC31-036", 2)
    const atk = put(s, "p2", RED1, 1)
    s.players.p1.hand = ["BSC28-041"]
    ok(act(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手アタック")
    assert(activatableAbilities(s, "p1", me).some((a) => a.effectId === "BSC31-036-e2"), "036-e2: 相手のアタックステップでも候補に出る")
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-036-e2" }), "036-e2: 入れ替え")
    assert(me.cardId === "BSC28-041" && s.players.p1.hand.includes("BSC31-036"), "036-e2: 衣装版と入れ替わる")
    const s2 = game("036-swap-lv1", "attack", "p2")
    const me2 = put(s2, "p1", "BSC31-036", 1)
    const atk2 = put(s2, "p2", RED1, 1)
    s2.players.p1.hand = ["BSC28-041"]
    ok(act(s2, "p2", { type: "attack", instanceId: atk2.instanceId }), "相手アタック2")
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-036-e2" }) !== null, "036-e2: Lv1では使えない")
}

console.log("=== 039 マウ・チュッチュ ===")
{
    // e1: 召喚時、トラッシュの2名を1枚ずつ手札へ
    const s = game("039-summon")
    s.players.p1.trashCards = ["BSC31-043", "BSC31-044", RED1]
    s.players.p1.hand = ["BSC31-039"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "039を召喚")
    assert(s.players.p1.hand.includes("BSC31-043") && s.players.p1.hand.includes("BSC31-044"), "039-e1: 2名を1枚ずつ手札へ")
    assert(s.players.p1.trashCards.length === 1, "039-e1: 他のトラッシュは残る")
    const s2 = game("039-summon-none")
    s2.players.p1.hand = ["BSC31-039"]
    ok(act(s2, "p1", { type: "summon", handIndex: 0 }), "039を召喚（トラッシュなし）")
    assert(s2.players.p1.hand.length === 0, "039-e1: トラッシュに無ければ何も起きない")
}
{
    // e2: Lv3・お互いのアタックステップ。制服を持たない同名と入れ替え。制服版自身とは不可
    const s = game("039-swap-opp", "attack", "p2")
    const me = put(s, "p1", "BSC31-039", 3)
    const atk = put(s, "p2", RED1, 1)
    s.players.p1.hand = ["BSC31-040"]
    ok(act(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手アタック")
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-039-e2" }), "039-e2: 入れ替え")
    assert(me.cardId === "BSC31-040" && s.players.p1.hand.includes("BSC31-039"), "039-e2: 制服を持たない同名と入れ替わる")
    const s2 = game("039-swap-uniform", "attack", "p2")
    const me2 = put(s2, "p1", "BSC31-039", 3)
    const atk2 = put(s2, "p2", RED1, 1)
    s2.players.p1.hand = ["BSC31-039"]
    ok(act(s2, "p2", { type: "attack", instanceId: atk2.instanceId }), "相手アタック2")
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-039-e2" }) !== null, "039-e2: 制服版とは入れ替えられない")
    const s3 = game("039-swap-lv2", "attack", "p2")
    const me3 = put(s3, "p1", "BSC31-039", 2)
    const atk3 = put(s3, "p2", RED1, 1)
    s3.players.p1.hand = ["BSC31-040"]
    ok(act(s3, "p2", { type: "attack", instanceId: atk3.instanceId }), "相手アタック3")
    assert(act(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BSC31-039-e2" }) !== null, "039-e2: Lv2では使えない")
}

console.log("=== 「相手は手札のカードを使用できない」中でも、場のスピリットの効果なので入れ替えられる ===")
{
    const s = game("swap-under-hand-ban", "attack", "p1")
    const me = put(s, "p1", "BSC31-039", 3)
    s.players.p1.hand = ["BSC31-040"]
    put(s, "p2", "BSC31-CP04", 2) // 詩姫。2体として数える
    for (let i = 0; i < 4; i++) put(s, "p2", PRIV, 1)
    assert(handCardBanned(s, "p1", "BSC31-040") !== null, "前提：詩姫6体以上で、p1 は手札のカードを使用できない")
    ownFlash(s, me)
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-039-e2" }), "入れ替え")
    assert(me.cardId === "BSC31-040", "入れ替わった")
}

console.log("すべてのチェックに合格しました 🎉（part1973）")
