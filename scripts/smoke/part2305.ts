// smoke パート2305（超煌臨編 gw3 の5枚：BS50-021・BS50-031・BS50-045・BS50-CP01・BS51-025。docs/design/REST_PARTS_gw3.md）
import { assert, createGame, createInstance, effectiveBp, endTurn, fireTrigger, getCard, handleAction, playerHas, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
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
    assert(!me.isRested, "Lv2・最初のアタックでこのスピリットが回復する")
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
    assert(!v.isRested && !k.isRested, "甲竜のスピリットとインディーダの創界神ネクサスが回復")
    assert(van.isRested === true, "関係ない系統のスピリットは回復しない")
}
{
    const s = game("veda-2")
    const v = put(s, "p1", VEDA, 1)
    v.isRested = true
    v.cores = 1
    endTurn(s)
    assert(!v.isRested, "Lv1でも回復する（回復はLv1〜3）")
}
{
    const s = game("veda-3")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const k = putGw(s, "p1", KRISHNA, { rested: true })
    const life = s.players.p2.life
    endTurn(s)
    answerOptional(s, true)
    assert(!k.isRested, "白1色の創界神ネクサスが回復")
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
    assert(!k1.isRested && !k2.isRested, "白1色の創界神2つが回復")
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
    assert(!k.isRested, "Lv1でも創界神ネクサスは回復する")
}
{
    const s = game("veda-6")
    const v = put(s, "p1", VEDA, 2)
    v.isRested = true
    const m = putGw(s, "p1", MULTI_GW, { rested: true })
    const life = s.players.p2.life
    endTurn(s)
    answerOptional(s, true)
    assert(!m.isRested, "甲竜・インディーダの多色の創界神も回復する")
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
    assert(!t.isRested, "【転神】中の別の創界神ネクサスを回復")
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

// バニラでアタックし、相手がパスして自分のフラッシュの番にする
function openFlash(s: GameState): void {
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: put(s, "p1", VANILLA, 1).instanceId })
    handleAction(s, "p2", { type: "pass" })
}

console.log("=== 6. BS50-CP01：【神技：3】のコスト支払いと起動条件 ===")
{
    const skill = (s: GameState, id: string) => handleAction(s, "p1", { type: "activateAbility", instanceId: id, effectId: "BS50-CP01-e3" })
    const s = game("alex-4", true)
    openFlash(s)
    const alex = putGw(s, "p1", ALEX, { cores: 5 })
    const t = putGw(s, "p1", KRISHNA, { tenshin: true, rested: true })
    const err = skill(s, alex.instanceId)
    assert(err === null, `【神技】を起動できる（${String(err)}）`)
    if (s.pendingChoice !== null) handleAction(s, "p1", { type: "resolveChoice", instanceId: t.instanceId })
    assert(alex.cores === 2 && !t.isRested, "コア3個をボイドに置き、【転神】中の創界神ネクサスを回復")
    while (s.priorityPlayer !== "p1") handleAction(s, "p2", { type: "pass" })
    alex.cores = 5
    t.isRested = true
    const again = skill(s, alex.instanceId)
    assert(again !== null && again.includes("すでに使いました"), `ターンに1回だけ（${String(again)}）`)

    const s2 = game("alex-5", true)
    openFlash(s2)
    const alex2 = putGw(s2, "p1", ALEX, { cores: 5, tenshin: true, rested: true })
    putGw(s2, "p1", KRISHNA, { rested: true })
    const none = skill(s2, alex2.instanceId)
    assert(none !== null && !none.includes("フラッシュ"), `選べる創界神ネクサスが無ければ起動できない（${String(none)}）`)
    assert(alex2.cores === 5, "コアは減らない")
}
{
    const s = game("alex-6", true)
    openFlash(s)
    const alex = putGw(s, "p1", ALEX, { cores: 3 })
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: alex.instanceId, effectId: "BS50-CP01-e2" }) === null, "【転神：3】を起動")
    assert(alex.cores === 0 && alex.tenshin?.bp === 3000, "コア3個でBP3000のスピリットとしても扱う")
}

console.log("=== 創界神ネクサスの回復は、【転神】中だけ「自分のスピリットが回復したとき」を起こす ===")
for (const tenshin of [true, false]) {
    const YUKIMURA = "BS13-024" // 武神獣ディアル・ユキムラ（Lv2：ほかの自分のスピリットが回復したとき、自身を回復する）
    assert(getCard(YUKIMURA).name === "武神獣ディアル・ユキムラ", "YUKIMURAの確認")
    const s = game(`refresh-event-${tenshin}`)
    const yuki = put(s, "p1", YUKIMURA, 3)
    yuki.isRested = true
    const k = putGw(s, "p1", KRISHNA, { tenshin, rested: true })
    resolveAction(s, "p1", k, { type: "refreshGrandwalkers", pick: { side: "own" } })
    assert(!k.isRested, "創界神ネクサスが回復する")
    assert(yuki.isRested === !tenshin, tenshin ? "【転神】中はスピリットの回復として働く" : "【転神】していなければスピリットの回復として働かない")
}

console.log("=== 7. BS51-025：手札・手元・トラッシュの「剣刃」ブレイヴ1枚を無償召喚し、したら1枚ドロー ===")
{
    const BLADE = "BSC21-008" // 一期一振（剣刃のブレイヴ）
    const OTHER = "BS49-X09"
    assert(getCard(BLADE).type === "brave" && getCard(BLADE).family.includes("剣刃"), "BLADEは剣刃のブレイヴ")
    const fire = (zone: "hand" | "tegamoto" | "trash" | "faceDown" | "none") => {
        const s = game(`rode-${zone}`, true)
        const p = s.players.p1
        p.hand = zone === "hand" ? [BLADE] : [OTHER]
        p.tegamoto = zone === "tegamoto" ? [BLADE] : []
        p.trashCards = zone === "trash" ? [BLADE] : []
        p.tegamotoFaceDown = zone === "faceDown" ? [BLADE] : []
        const me = put(s, "p1", "BS51-025", 2)
        const reserve = p.reserve
        fireTrigger(s, "p1", me, "onSummon")
        return { s, p, reserve }
    }
    const count = (p: GameState["players"]["p1"]) => p.field.spirits.filter((x) => x.cardId === BLADE).length + p.field.combinedBraves.filter((x) => x.cardId === BLADE).length
    for (const zone of ["hand", "tegamoto", "trash"] as const) {
        const { s, p } = fire(zone)
        const deck = p.deck.length
        for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
            const pc = s.pendingChoice
            handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.options?.length ? { option: pc.options[0] } : pc.kind === "card" ? { cardIndex: 0 } : pc.candidates.length ? { instanceId: pc.candidates[0] } : {}) } as never)
        }
        assert(count(p) === 1, `${zone}から召喚できる`)
        assert(p.deck.length === deck - 1, `${zone}：召喚したので1枚ドロー`)
    }
    for (const zone of ["faceDown", "none"] as const) {
        const { s, p } = fire(zone)
        const deck = p.deck.length
        for (let i = 0; i < 6 && s.pendingChoice !== null; i++) answerOptional(s, true)
        assert(count(p) === 0 && p.deck.length === deck, `${zone}：召喚できず、ドローもしない（裏向きの手元は選べない。Q653）`)
    }
    const { s, p } = fire("trash")
    const deck = p.deck.length
    answerOptional(s, false)
    assert(count(p) === 0 && p.deck.length === deck, "断ったら召喚もドローもしない")
}
console.log("すべてのチェックに合格しました 🎉（part2305）")
