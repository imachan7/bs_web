// smoke パート2001（神煌臨編 BS46 u01：009・013・015・016・019・022・RV008・032・034・035・037・083・RV003・039・045。処理順は docs/design/BS46_PLAN_basic.md）
import {
    act,
    assert,
    bpGainOf,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    lockedFor,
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
const ULT = "BSC17-001" // アルティメット・ブレイドラ（Lv3 BP3000）
const WHITE = "BS31-037" // アシガルウォーリアー（白・バニラ）

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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
    ["BS46-009", "サンダー・Z・ボアー", "spirit"],
    ["BS46-013", "ペロロザウラス", "spirit"],
    ["BS46-015", "サンダー・Z・マンモス", "spirit"],
    ["BS46-016", "スモッグ・コック", "spirit"],
    ["BS46-019", "デモティック・スネーク", "spirit"],
    ["BS46-022", "黒嫁ドール†ザンシア†", "spirit"],
    ["BS46-RV008", "シキツル", "spirit"],
    ["BS46-032", "タケノコヨーテ", "spirit"],
    ["BS46-034", "タゲリジアンタイム", "spirit"],
    ["BS46-035", "岩樹獣イワボタン", "spirit"],
    ["BS46-037", "七大英雄獣 覇王獣テセウス", "spirit"],
    ["BS46-083", "剣獣魔神", "brave"],
    ["BS46-RV003", "調査員ラーテン", "spirit"],
    ["BS46-039", "スコレステッドゲッコー", "spirit"],
    ["BS46-045", "ブラックツリーナイトリザード", "spirit"],
] as const) {
    assert(getCard(id).name === name && getCard(id).type === type, `${id} は${name}`)
}
assert((getCard("BS46-015").effects ?? []).length === 0, "015 は効果なし")
assert(getCard("BS46-083").braveKind === "imajin", "083 は異魔神ブレイヴ")

console.log("=== 009: 召喚時ネクサス2つ破壊・アタック時BP+5000と指定アタック・Lv2ドロー ===")
{
    const s = game("009-summon")
    put(s, "p2", NEXUS, 0)
    put(s, "p2", NEXUS, 0)
    s.players.p1.hand = ["BS46-009"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "009召喚")
    assert(s.players.p2.field.nexuses.length === 0, "009-e1: 相手のネクサス2つを破壊")
}
{
    const s = game("009-attack", "attack")
    const me = put(s, "p1", "BS46-009", 3) // Lv2 BP5000
    const opp = put(s, "p2", VAN, 1)
    const handBefore = s.players.p1.hand.length
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: opp.instanceId }), "009指定アタック")
    assert(bpGainOf(s, me) === 5000, "009-e2: アタック中BP+5000")
    assert(s.players.p1.hand.length === handBefore + 1, "009-e4: Lv2アタック時1枚ドロー")
    // 指定された相手はフラッシュ①終了時にブロックし、BP比較で破壊される
    while (s.isFlashTiming && s.battle) ok(act(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    assert(!onField(s, "p2", opp), "009: 指定アタックで相手を破壊")
    assert(s.players.p2.life === 5, "009: ライフは減らない")
}
{
    // Lv1ではドローしない
    const s = game("009-lv1", "attack")
    const me = put(s, "p1", "BS46-009", 1)
    const handBefore = s.players.p1.hand.length
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "009 Lv1アタック")
    assert(s.players.p1.hand.length === handBefore, "009-e4: Lv1ではドローしない")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}

console.log("=== 013: アタック時BP以下破壊・地竜BP+5000 ===")
{
    const s = game("013", "attack")
    const me = put(s, "p1", "BS46-013", 3) // Lv2 BP8000
    const dino = put(s, "p1", VAN, 1) // 地竜
    const ult = put(s, "p2", ULT, 1) // BP3000
    assert(bpGainOf(s, dino) === 5000, "013-e2: 自分の地竜すべてBP+5000（アタックステップ）")
    assert(bpGainOf(s, me) === 5000, "013-e2: 自身も地竜でBP+5000")
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "013アタック")
    assert(!onField(s, "p2", ult), "013-e1: BP以下の相手アルティメットを破壊")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    // 自分のメインステップでは地竜BP+は効かない
    const s = game("013-main")
    put(s, "p1", "BS46-013", 3)
    const dino = put(s, "p1", VAN, 1)
    assert(bpGainOf(s, dino) === 0, "013-e2: メインステップでは効かない")
}

console.log("=== 016・019-1・039: 相手による破壊/消滅時 ===")
{
    const s = game("016")
    const me = put(s, "p1", "BS46-016", 1)
    const opp = put(s, "p2", VAN, 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(opp.isRested, "016-e1: 相手による破壊時、相手1体を疲労")
}
{
    // 自分の効果による破壊では発揮しない
    const s = game("016-own")
    const me = put(s, "p1", "BS46-016", 1)
    const opp = put(s, "p2", VAN, 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!opp.isRested, "016-e1: 自分の効果の破壊では発揮しない")
}
{
    const s = game("019-1")
    const me = put(s, "p1", "BS46-019", 1)
    const opp = put(s, "p2", VAN, 2)
    const trashBefore = s.players.p2.trashCores
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(opp.cores === 1 && s.players.p2.trashCores === trashBefore + 1, "019-e1: 相手のコア1個を相手のトラッシュへ")
}
{
    const s = game("039-destroy")
    const me = put(s, "p1", "BS46-039", 1)
    const ally = put(s, "p1", VAN, 1, true)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!ally.isRested, "039-e1: 相手による破壊時、自分のスピリット1体を回復")
}
{
    // 消滅（コア0）でも回復する
    const s = game("039-vanish")
    const me = put(s, "p1", "BS46-039", 1)
    const ally = put(s, "p1", VAN, 1, true)
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, undefined, ["purple"], "spirit")
    assert(!onField(s, "p1", me), "039: コア除去で消滅")
    assert(!ally.isRested, "039-e2: 相手による消滅時、自分のスピリット1体を回復")
}

console.log("=== 019-2: アタック時コア移動＋ネクサスがあればドロー（ターンに1回） ===")
{
    const s = game("019-2", "attack")
    const me = put(s, "p1", "BS46-019", 2) // Lv2
    put(s, "p1", NEXUS, 0)
    const a = put(s, "p2", VAN, 2)
    const b = put(s, "p2", VAN, 1)
    const handBefore = s.players.p1.hand.length
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "019アタック")
    assert(a.cores + b.cores === 3 && (a.cores === 1 || b.cores === 2), "019-e2: 相手のコア1個を他の相手へ移動")
    assert(s.players.p1.hand.length === handBefore + 1, "019-e2: 自分のネクサスがあるのでドロー")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
    // 回復させてもう一度アタックしてもターンに1回で発揮しない
    me.isRested = false
    const hand2 = s.players.p1.hand.length
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "019再アタック")
    assert(s.players.p1.hand.length === hand2, "019-e2: ターンに1回で2回目はドローしない")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける2")
}
{
    // 移動先がいなくてもネクサスがあればドローする
    const s = game("019-2-nodest", "attack")
    const me = put(s, "p1", "BS46-019", 2)
    put(s, "p1", NEXUS, 0)
    put(s, "p2", VAN, 2)
    const handBefore = s.players.p1.hand.length
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "019アタック（移動先なし）")
    assert(s.players.p1.hand.length === handBefore + 1, "019-e2: 移動できなくてもドローする")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}

console.log("=== 022: 召喚時ドロー・呪鬼バウンス耐性・破壊時相手が選んで破壊 ===")
{
    const s = game("022-summon")
    s.players.p1.hand = ["BS46-022"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "022召喚")
    assert(s.players.p1.hand.length === 1, "022-e1: 召喚時1枚ドロー（手札-1+1）")
}
{
    const s = game("022-bounce")
    const me = put(s, "p1", "BS46-022", 1) // 呪鬼
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["purple"], "spirit")
    assert(onField(s, "p1", me), "022-e2: 呪鬼は相手の効果で手札に戻らない")
    assert(!s.players.p1.hand.includes("BS46-022"), "022-e2: 手札にも入らない")
}
{
    const s = game("022-destroy")
    const me = put(s, "p1", "BS46-022", 3) // Lv2
    const a = put(s, "p2", VAN, 1)
    const b = put(s, "p2", VAN, 2)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!onField(s, "p2", a) !== !onField(s, "p2", b), "022-e3: 破壊時、相手のスピリット1体を相手が破壊")
}
{
    // Lv1では破壊時効果なし
    const s = game("022-lv1")
    const me = put(s, "p1", "BS46-022", 1)
    const a = put(s, "p2", VAN, 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(onField(s, "p2", a), "022-e3: Lv1では発揮しない")
}

console.log("=== RV008: 召喚時ドロー ===")
{
    const s = game("rv008")
    s.players.p1.hand = ["BS46-RV008"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "RV008召喚")
    assert(s.players.p1.hand.length === 1, "RV008-e1: 召喚時1枚ドロー")
}

console.log("=== 032: 召喚時コア・相手効果破壊で残る・ライフ減少時コア ===")
{
    const s = game("032-summon")
    s.players.p1.hand = ["BS46-032"]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "032召喚")
    const me = s.players.p1.field.spirits.find((x) => x.cardId === "BS46-032")!
    assert(me.cores === 2, "032-e1: ボイドからコア1個を置く（維持1+1）")
}
{
    const s = game("032-revive")
    const me = put(s, "p1", "BS46-032", 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(onField(s, "p1", me) && me.isRested && me.cores === 2, "032-e2: 相手の効果で破壊されたとき、コア1個を置いて疲労状態で残る")
}
{
    // バトルのBP比較による破壊では残らない（destroySpirit の battle 経路）
    const s = game("032-battle")
    const me = put(s, "p1", "BS46-032", 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", bpCompare: true })
    assert(!onField(s, "p1", me), "032-e2: バトル破壊では残らない")
}
{
    // 相手のアタックステップに相手の効果でライフが減ったらコアを置く
    const s = game("032-life", "attack", "p2")
    const me = put(s, "p1", "BS46-032", 3) // Lv2
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "trash" }, undefined, ["purple"], "spirit")
    assert(s.players.p1.life === lifeBefore - 1 || me.cores === 4, "032-e3: ライフ減少時にコアを置く（自身かライフ）")
    assert(me.cores === 4 || s.players.p1.life === lifeBefore, "032-e3: 置き先は自身かライフのどちらか")
}

console.log("=== 034: 爪鳥バトル中バースト封じ・消滅/破壊でリザーブにコア ===")
{
    const s = game("034-lock", "attack")
    const me = put(s, "p1", "BS46-034", 1) // 爪鳥
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "034アタック")
    assert(lockedFor(s, "p2", "burst"), "034-e1: 爪鳥がバトルしている間、相手はバーストを発動できない")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    const s = game("034-core")
    put(s, "p1", "BS46-034", 2) // Lv2
    const bird = put(s, "p1", "BS46-034", 1)
    const reserveBefore = s.players.p1.reserve
    destroySpirit(s, "p1", bird.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.reserve === reserveBefore + 1 + 1, "034-e2: 爪鳥が相手の効果で破壊されたときリザーブにコア1個（+破壊分の戻り1）")
}

{
    // 「相手の効果で」なので、バトルで負けて破壊されたときは発揮しない
    const s = game("034-battle", "attack")
    s.turnPlayer = "p2"
    put(s, "p1", "BS46-034", 2) // Lv2
    const bird = put(s, "p1", "BS46-034", 1)
    const strong = put(s, "p2", "BS35-061", 5) // イノヒョウゾウ BP9000以上
    const reserveBefore = s.players.p1.reserve
    ok(act(s, "p2", { type: "attack", instanceId: strong.instanceId }), "相手がアタック")
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    ok(act(s, "p1", { type: "block", instanceId: bird.instanceId }), "爪鳥でブロック")
    for (let i = 0; i < 6 && s.battle; i++) {
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "pass" })
    }
    assert(!onField(s, "p1", bird), "爪鳥がバトルで破壊される")
    assert(s.players.p1.reserve === reserveBefore + 1, "034-e2: バトルで破壊されたときは増えない（破壊分の戻り1だけ）")
}

console.log("=== 035: Lv1耐性・Lv2アタック時選択 ===")
{
    const s = game("035-immune")
    const me = put(s, "p1", "BS46-035", 1) // Lv1
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["green"], "spirit")
    assert(onField(s, "p1", me), "035-e1: Lv1は相手のスピリットの効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["green"], "magic")
    assert(!onField(s, "p1", me), "035-e1: マジックの効果は受ける")
}
{
    const s = game("035-attack", "attack")
    const me = put(s, "p1", "BS46-035", 3) // Lv2
    const opp = put(s, "p2", VAN, 1)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "035アタック")
    assert(opp.isRested, "035-e2: 相手1体を疲労させる（選択肢の1つ目）")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    // 対話: デッキの上に戻す方を選ぶ（途中再開）
    const s = game("035-choice", "attack", "p1", true)
    const me = put(s, "p1", "BS46-035", 3)
    const opp = put(s, "p2", VAN, 1, true)
    ok(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }), "035アタック（対話）")
    assert(s.pendingChoice !== null, "035-e2: 選択肢が出る")
    const opt = s.pendingChoice!.options?.find((o) => o.includes("デッキの上"))
    assert(opt !== undefined, "035-e2: デッキの上に戻す選択肢がある")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: opt! }), "デッキの上を選ぶ")
    if (s.pendingChoice?.kind === "target") {
        ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }), "対象を選ぶ")
    }
    assert(!onField(s, "p2", opp) && s.players.p2.deck[0] === VAN, "035-e2: 疲労状態の相手をデッキの上に戻す")
}

console.log("=== 037: バースト召喚＋疲労＋剣獣BP+・バトル勝ち回復・手札耐性 ===")
{
    const s = game("037-burst", "attack", "p2")
    const ally = put(s, "p1", "BS46-032", 1) // 剣獣
    const a = put(s, "p2", VAN, 1)
    const b = put(s, "p2", VAN, 1)
    placeBurst(s, "p1", "BS46-037")
    ok(act(s, "p2", { type: "attack", instanceId: a.instanceId }), "相手アタック")
    ok(takeLifeAndResolve(s, "p1"), "ライフで受ける")
    // バースト発動確認が出ていれば発動する
    if (s.pendingChoice) {
        const opt = s.pendingChoice.options?.[0]
        assert(opt !== undefined, "037-e2: バースト発動確認が出る")
        ok(handleAction(s, "p1", { type: "resolveChoice", option: opt! }), "バースト発動")
    }
    const me = s.players.p1.field.spirits.find((x) => x.cardId === "BS46-037")
    assert(me !== undefined, "037-e2: バーストでコストを支払わずに召喚")
    assert(a.isRested && b.isRested, "037-e2: 相手2体を疲労")
    assert(bpGainOf(s, ally) === 10000, "037-e2: このターンの間、剣獣すべてBP+10000")
}
{
    const s = game("037-win", "attack")
    const me = put(s, "p1", "BS46-037", 4) // Lv2 BP12000
    const opp = put(s, "p2", VAN, 1)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "037アタック")
    ok(declareBlock(s, "p2", opp.instanceId), "相手ブロック")
    while (s.isFlashTiming && s.battle) ok(act(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    assert(!onField(s, "p2", opp), "037: BP勝ちで相手を破壊")
    assert(!me.isRested, "037-e3: BPを比べ相手だけを破壊したとき回復")
}
{
    // 手札にある間は相手の効果を受けない（手札破棄の対象にならない）
    const s = game("037-hand")
    s.players.p1.hand = ["BS46-037", VAN]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 2 }, undefined, ["purple"], "spirit")
    assert(s.players.p1.hand.includes("BS46-037"), "037-e1: 手札にあるこのカードは相手の効果を受けない")
}

console.log("=== 083: 左右合体中バトル勝ちでライフのコアをトラッシュへ ===")
for (const slot of ["left", "right"] as const) {
    const s = game(`083-${slot}`, "attack")
    const host = put(s, "p1", "BS46-037", 1) // コスト7・Lv1 BP7000
    const other = put(s, "p1", "BS46-035", 1) // コスト5
    const brave = createInstance("BS46-083", s.turn - 1, 0)
    attachBrave(s, "p1", slot === "left" ? host : other, brave, { slot: "left" })
    attachBrave(s, "p1", slot === "left" ? other : host, brave, { slot: "right" })
    const opp = put(s, "p2", VAN, 1)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    ok(act(s, "p1", { type: "attack", instanceId: host.instanceId }), `083 ${slot}ホストでアタック`)
    ok(declareBlock(s, "p2", opp.instanceId), "相手ブロック")
    while (s.isFlashTiming && s.battle) ok(act(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    assert(!onField(s, "p2", opp), `083-${slot}: BP勝ちで相手を破壊`)
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.trashCores === trashBefore + 1, `083-${slot}: 相手のライフのコア1個を相手のトラッシュへ`)
}

console.log("=== RV003: 調査員アタック中バースト封じ・エンドステップ回復 ===")
{
    const s = game("rv003-lock", "attack")
    const me = put(s, "p1", "BS46-RV003", 1)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "RV003アタック")
    assert(lockedFor(s, "p2", "burst"), "RV003-e1: 調査員がアタックしている間、相手はバーストを発動できない")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    const s = game("rv003-end")
    put(s, "p1", "BS46-RV003", 3) // Lv2
    const ally = put(s, "p1", "BS46-RV003", 1, true)
    fireStepTriggers(s, "end")
    assert(!ally.isRested, "RV003-e2: 自分のエンドステップに調査員すべてを回復")
}

console.log("=== 045: 白の数だけBP+・アタック/ブロック時手札に戻す ===")
{
    const s = game("045-bp")
    const me = put(s, "p1", "BS46-045", 1) // 白
    put(s, "p1", WHITE, 1)
    assert(effectiveBp(s, "p1", me) === 3000 + 2000, "045-e1: 自分の白1体につきBP+1000（自身含む2体）")
}
{
    const s = game("045-attack", "attack")
    const me = put(s, "p1", "BS46-045", 3) // Lv2 BP5000
    const opp = put(s, "p2", VAN, 1) // BP1000
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "045アタック")
    assert(!onField(s, "p2", opp) && s.players.p2.hand.includes(VAN), "045-e2: アタック時、BP以下の相手を手札に戻す")
    ok(takeLifeAndResolve(s, "p2"), "ライフで受ける")
}
{
    const s = game("045-block", "attack", "p2")
    const me = put(s, "p1", "BS46-045", 3)
    const atk = put(s, "p2", "BS46-015", 1) // BP12000（045のBP5000超で戻らない）
    const small = put(s, "p2", VAN, 1)
    ok(act(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手アタック")
    ok(declareBlock(s, "p1", me.instanceId), "045でブロック")
    assert(!onField(s, "p2", small) && s.players.p2.hand.includes(VAN), "045-e3: ブロック時、BP以下の相手を手札に戻す")
    while (s.isFlashTiming && s.battle) ok(act(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
}
