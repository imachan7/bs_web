// smoke パート2305（超煌臨編 gw3 の5枚：BS50-021・BS50-031・BS50-045・BS50-CP01。BS51-025 は未実装。docs/design/REST_PARTS_gw3.md）
import { assert, createGame, createInstance, effectiveBp, endTurn, getCard, handleAction, playerHas, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHAST = "BS50-021" // シャストラドラゴン（紫・コスト4・死竜）
const WASP = "BS50-031" // 光速騎士ワスピーダー（緑・コスト4・天渡/殻人）
const VEDA = "BS50-045" // 神樹龍機ヴェーダーンガ（白・コスト5・天渡/甲竜）
const ALEX = "BS50-CP01" // 天翔ける創界神アレックス（ネクサス・6色）
const KRISHNA = "BS49-X09" // 創界神クリシュナ（白1色・インディーダ）
const WHITE_GW2 = "BS50-X12" // 維持の創界神ヴィシュヌ（白1色・インディーダ）
const MULTI_GW = "SD48-X03" // 創界神ブラフマー（6色・インディーダ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）
const HIGH_BP = "BS44-048" // 百碗巨神機ブリアレオース（白・コスト9・BP10000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHAST).name === "シャストラドラゴン" && getCard(SHAST).type === "spirit" && getCard(SHAST).colors[0] === "purple", "SHASTは紫のスピリット")
    assert(getCard(WASP).name === "光速騎士ワスピーダー" && getCard(WASP).colors[0] === "green", "WASPは緑のスピリット")
    assert(getCard(VEDA).name === "神樹龍機ヴェーダーンガ" && getCard(VEDA).family?.includes("甲竜") === true, "VEDAは甲竜")
    assert(getCard(ALEX).name === "天翔ける創界神アレックス" && getCard(ALEX).nexusKind === "grandwalker", "ALEXは創界神ネクサス")
    assert(getCard(KRISHNA).name === "創界神クリシュナ" && getCard(KRISHNA).colors.join() === "white", "KRISHNAは白1色の創界神")
    assert(getCard(WHITE_GW2).colors.join() === "white" && getCard(MULTI_GW).colors.length === 6, "白1色の創界神と6色の創界神")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 任意（optional）の確認に答える。承認は選択肢の先頭
function answerOptional(s: GameState, accept: boolean): void {
    const pc = s.pendingChoice
    if (pc === null) return
    if (accept) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] } as never)
    else handleAction(s, pc.pid, { type: "resolveChoice" })
}

function putGw(s: GameState, pid: PlayerId, cardId: string, opts: { cores?: number; tenshin?: boolean; rested?: boolean } = {}): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, opts.cores ?? 0)
    if (opts.tenshin === true) inst.tenshin = { bp: 3000, until: "turn" }
    if (opts.rested === true) inst.isRested = true
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS50-021-1：アタック時、手元の裏向きの枚数ぶん相手のスピリットのコアをリザーブへ ===")
{
    const s = game("shast-1")
    const me = put(s, "p1", SHAST, 3)
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA]
    const foe = put(s, "p2", VANILLA, 3)
    foe.isRested = true
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "SHASTのアタック")
    assert(foe.cores === 1 && s.players.p2.reserve === 12, "裏向き2枚ぶん、相手のスピリットのコアが2個リザーブへ")
}
{
    const s = game("shast-1b")
    const me = put(s, "p1", SHAST, 3)
    s.players.p1.tegamoto = [VANILLA, VANILLA] // 表向きは数えない
    s.players.p1.tegamotoFaceDown = []
    const foe = put(s, "p2", VANILLA, 3)
    foe.isRested = true
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(foe.cores === 3 && s.players.p2.reserve === 10, "表向きの手元は数えず、コアは動かない")
}

console.log("=== 2. BS50-021-2：Lv2 で相手に破壊されたとき、デッキの上を裏向きで手元に置いて疲労で残る ===")
{
    const s = game("shast-2")
    const me = put(s, "p1", SHAST, 3)
    const src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.includes(me), "Lv2・相手による破壊で残る")
    assert(me.isRested === true && s.players.p1.tegamotoFaceDown?.length === 1 && s.players.p1.deck.length === 39, "疲労状態・デッキ1枚が裏向きの手元へ")
}
{
    const s = game("shast-2b")
    const me = put(s, "p1", SHAST, 1)
    const src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.includes(me), "Lv1では残れない")
}
{
    const s = game("shast-2c")
    const me = put(s, "p1", SHAST, 3)
    s.players.p1.deck = []
    resolveAction(s, "p1", me, { type: "destroy", side: "own", count: 1 })
    assert(!s.players.p1.field.spirits.includes(me), "自分の効果による破壊では残れない")
}

console.log("=== 3. BS50-031：アタック中、相手のバーストがセットされている間 BP+3000。相手はバースト効果を発揮できない ===")
{
    const s = game("wasp-1")
    const me = put(s, "p1", WASP, 1)
    s.players.p2.burstSet = true
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(playerHas(s, "p2", "noBurstEffectForPid"), "アタック時、相手はバースト効果を発揮できない")
    assert(me.cores === 2, "ボイドからコア1個をこのスピリットに置く")
}
{
    const s = game("wasp-1b")
    const me = put(s, "p1", WASP, 1)
    s.players.p2.burstSet = false
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(playerHas(s, "p2", "noBurstEffectForPid"), "「さらに」の制限は相手のバーストの有無に関係なく付く（BP+3000だけが条件つき）")
}
{
    const s = game("wasp-2")
    const me = put(s, "p1", WASP, 3)
    s.players.p2.burstSet = true
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.isRested === false, "Lv2・最初のアタックでこのスピリットが回復する")
    assert(effectiveBp(s, "p1", me) === 8000, "Lv2（BP5000）＋相手のバーストがセット中のBP+3000（アタック中）")
}

console.log("=== 4. BS50-045：相手のリフレッシュステップに甲竜／インディーダの自分のスピリットと創界神ネクサスが回復する ===")
{
    const s = game("veda-1")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const van = put(s, "p1", VANILLA, 1)
    van.isRested = true
    const k = putGw(s, "p1", KRISHNA, { rested: true })
    endTurn(s) // p1 のターンを終え、p2 のリフレッシュステップが来る
    assert(v.isRested === false && k.isRested === false, "甲竜のスピリットとインディーダの創界神ネクサスが回復")
    assert(van.isRested === true, "関係ない系統のスピリットは回復しない")
}
{
    const s = game("veda-2")
    const v = put(s, "p1", VEDA, 1)
    v.isRested = true
    v.cores = 1
    endTurn(s)
    assert(v.isRested === false, "Lv1でも回復する（回復はLv1〜3）")
}
{
    const s = game("veda-3")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const k = putGw(s, "p1", KRISHNA, { rested: true })
    const life = s.players.p2.life
    endTurn(s)
    answerOptional(s, true)
    assert(k.isRested === false, "白1色の創界神ネクサスが回復")
    assert(s.players.p2.life === life - 1, "Lv2・白1色の回復で相手のライフのコア1個をリザーブへ（任意）")
}
{
    const s = game("veda-4")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const k1 = putGw(s, "p1", KRISHNA, { rested: true })
    const k2 = putGw(s, "p1", WHITE_GW2, { rested: true })
    const life = s.players.p2.life
    endTurn(s)
    answerOptional(s, true)
    assert(k1.isRested === false && k2.isRested === false, "白1色の創界神2つが回復")
    assert(s.players.p2.life === life - 1, "2つ回復しても1回だけ")
}
{
    const s = game("veda-5")
    const v = put(s, "p1", VEDA, 1)
    v.isRested = true
    const k = putGw(s, "p1", KRISHNA, { rested: true })
    const life = s.players.p2.life
    endTurn(s)
    answerOptional(s, true)
    assert(s.players.p2.life === life, "Lv1では白の回復で置かない")
    assert(k.isRested === false, "Lv1でも創界神ネクサスは回復する")
}
{
    const s = game("veda-6")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const m = putGw(s, "p1", MULTI_GW, { rested: true })
    const life = s.players.p2.life
    endTurn(s)
    answerOptional(s, true)
    assert(m.isRested === false, "甲竜・インディーダの多色の創界神も回復する")
    assert(s.players.p2.life === life, "白を含む多色では置かない（白1色だけ）")
}
{
    const s = game("veda-7")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const k = putGw(s, "p1", KRISHNA, { rested: false })
    const life = s.players.p2.life
    endTurn(s)
    answerOptional(s, true)
    assert(s.players.p2.life === life, "元から回復状態の創界神では置かない")
}
{
    const s = game("veda-8")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const k = putGw(s, "p1", KRISHNA, { rested: true })
    k.heavyRested = true
    endTurn(s)
    assert(k.isRested === true && k.heavyRested === undefined, "重疲労の創界神は疲労状態に戻るだけ")
    assert(s.pendingChoice === null, "重疲労から戻るだけの回復では確認が出ない")
}

console.log("=== 5. BS50-CP01：【神技】で【転神】中の別の創界神ネクサスを回復させる（同名は選べない） ===")
{
    const s = game("alex-1")
    const alex = putGw(s, "p1", ALEX, { cores: 3 })
    const t = putGw(s, "p1", KRISHNA, { tenshin: true, rested: true })
    resolveAction(s, "p1", alex, { type: "refreshGrandwalkers", pick: { side: "own", tenshin: true, excludeName: "天翔ける創界神アレックス" } })
    assert(t.isRested === false, "【転神】中の別の創界神ネクサスを回復")
}
{
    const s = game("alex-2")
    const alex = putGw(s, "p1", ALEX, { cores: 3 })
    const t = putGw(s, "p1", KRISHNA, { tenshin: false, rested: true })
    resolveAction(s, "p1", alex, { type: "refreshGrandwalkers", pick: { side: "own", tenshin: true, excludeName: "天翔ける創界神アレックス" } })
    assert(t.isRested === true, "【転神】していないものは選べない")
}
{
    const s = game("alex-3")
    const alex = putGw(s, "p1", ALEX, { cores: 3, tenshin: true, rested: true })
    resolveAction(s, "p1", alex, { type: "refreshGrandwalkers", pick: { side: "own", tenshin: true, excludeName: "天翔ける創界神アレックス" } })
    assert(alex.isRested === true, "同名（アレックス自身）は選べない")
}

console.log("=== 6. 未テスト（書けなかった場面）：BS50-021-1 の『相手のスピリットのみ・アルティメット不可』、BS50-CP01 の【神技】のコスト支払い（アクティベーション経路）・ターンに1回、BS50-031 の最初のアタック以外での回復 ===")
console.log("=== 7. BS51-025（未実装。手元の裏向きの剣刃は選べない等は未テスト） ===")
console.log("すべてのチェックに合格しました 🎉（part2305）")
