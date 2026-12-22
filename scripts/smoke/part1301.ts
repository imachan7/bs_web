// smoke パート1301（#885 フォローアップ：効果の中で起きた出来事の誘発は、その効果の後）
// A：効果中のライフ減少（onLifeReduced / ownLifeDamaged / opponentLifeDamaged）は
//    同じ箇所の ownLifeLost と同じ扱い（HELD_EVENTS）。バトルのライフ減少は即時のまま。
// B：効果中のネクサス配置（onDeploy）は ownNexusDeployed と同じ扱い。
// C：効果で召喚したスピリットの『召喚時』は効果の後（else 分岐の付与分＋ onTenshoTarget）。
// D（番外）：grantEntry で借りた『召喚時』も、効果の中なら else 分岐で出口の列へ回る。
// E：効果中のライフ減少で、【自分のライフ減少後】のバーストを断っても確認は1回だけ（#887 指摘）。
// p2 に絶甲氷盾（SD06-016）をセット、ライフ5。p1 の効果 lifeCrush 1。
// #887 の時点では ownLifeDamaged 側と ownLifeLost 側で2回聞かれていた（断ると宣言済みの
// 重複防止が効かないため）。interactiveTargets=true で確認を数える。act は対話モードで
// 選択待ちを自動消化してしまうため、handleAction を直接使う。
import { act, assert, createGame, createInstance, giveTimed, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { fireSummonSequence } from "../../server/src/logic/EffectModules"
import { settleDerived } from "../../server/src/logic/derivedSettle"

const VAN = "BS01-002" // ロクケラトプス（バニラ・コスト1）

function logIndex(s: GameState, needle: string, from = 0): number {
    for (let i = from; i < s.log.length; i++) if (s.log[i]!.includes(needle)) return i
    return -1
}
function assertOrder(s: GameState, first: string, second: string, label: string, from = 0): void {
    const a = logIndex(s, first, from)
    const b = logIndex(s, second, from)
    assert(a >= 0, `${label}：ログに ${first} がある`)
    assert(b >= 0, `${label}：ログに ${second} がある`)
    assert(a < b, `${label}：${first} が ${second} より先（${a} < ${b}）`)
}
function baseGame(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array(40).fill(VAN)
    s.players.p2.deck = Array(40).fill(VAN)
    return s
}
function host(s: GameState): ReturnType<typeof createInstance> {
    const h = createInstance(VAN, s.turn, 1)
    s.players.p1.field.spirits.push(h)
    refreshLevelAsOverrides(s)
    return h
}

// A：効果中のライフ減少。p2 の命の果実（Lv2）は ownLifeDamaged でドロー＋リザーブへコアを置く。
// 効果のライフクラッシュ → 効果のドロー、の順でなければならず、命の果実はその後。
function sceneA(s: GameState): void {
    const h = host(s)
    s.players.p2.life = 5
    const fruit = createInstance("BS01-107", s.turn, 3)
    s.players.p2.field.nexuses.push(fruit)
    refreshLevelAsOverrides(s)
    const base = s.log.length
    resolveAction(s, "p1", h, { type: "sequence", actions: [{ type: "lifeCrush", dest: "reserve", count: 1 }, { type: "draw", count: 1 }] })
    assert(s.pendingChoice === null, "A: 選択待ちが残らない")
    assertOrder(s, "アキラは1枚ドローした。", "ユウキは1枚ドローした。", "A", base)
    assertOrder(s, "アキラは1枚ドローした。", "命の果実：ボイドからコア1個を自分のリザーブに置いた。", "A", base)
    assert(s.players.p1.hand.length === 1, "A: p1 は効果のドローで1枚")
    assert(s.players.p2.hand.length === 1, "A: p2 は命の果実で1枚")
    assert(s.players.p2.life === 4, "A: p2 ライフ4")
    // ライフクラッシュでライフからリザーブへ1個＋命の果実 Lv2 でボイドから1個
    assert(s.players.p2.reserve === 22, "A: p2 リザーブ22")
}

// B：効果中のネクサス配置。摩天楼（onDeploy：ドロー）と表彰台（ownNexusDeployed：コア置き）は
// どちらも効果の後。効果の placeCores が先、表彰台のコア置きと摩天楼のドローが後。
function sceneB(s: GameState): void {
    const h = host(s)
    s.players.p1.hand = ["BS12-063"] // 旅団の摩天楼
    const dais = createInstance("BS04-088", s.turn, 3)
    s.players.p1.field.nexuses.push(dais)
    refreshLevelAsOverrides(s)
    const base = s.log.length
    resolveAction(s, "p1", h, {
        type: "sequence",
        actions: [
            { type: "deployNexus", from: "hand", deployIndex: 0, placeCores: 0 },
            { type: "placeCores", from: "void", to: "reserve", count: 1 },
        ],
    })
    // 対話時は出口の列で同時発揮の順番を聞かれる（2件とも遅らせた証拠。非対話は摩天楼→表彰台の順で自動）
    if (s.pendingChoice !== null) {
        assert((s.pendingChoice.prompt ?? "").includes("同時に発揮する効果があります"), "B: 同時発揮の順番を聞かれる")
        const first = s.pendingChoice.options?.[0]
        assert(first !== undefined && first.includes("旅団の摩天楼"), "B: 1つ目は摩天楼")
        assert(act(s, "p1", { type: "resolveChoice", option: first! }) === null, "B: 摩天楼から解決する")
    }
    assert(s.pendingChoice === null, "B: 選択待ちが残らない")
    assertOrder(s, "ロクケラトプス：ボイドからコア1個を自分のリザーブに置いた。", "栄光の表彰台：ボイドからコア1個を自分のリザーブに置いた。", "B", base)
    assertOrder(s, "ロクケラトプス：ボイドからコア1個を自分のリザーブに置いた。", "アキラは1枚ドローした。", "B", base)
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === "BS12-063"), "B: 摩天楼が場に出る")
    assert(s.players.p1.hand.length === 1, "B: 摩天楼の配置時で1枚引く")
    assert(s.players.p1.reserve === 22, "B: リザーブ22（効果1＋表彰台1）")
}

// C：効果で召喚＋転召。オリフィア（onTenshoTarget：ライフにコア1個）は効果の後。
// 犠牲はオリフィアだけ（ホストはコスト1で転召の対象外）。召喚するのは召喚時効果のないマツノアラシ。
function sceneC(s: GameState): void {
    const h = host(s)
    s.players.p1.life = 5
    s.players.p1.hand = ["BS07-026"] // 烈針獣マツノアラシ（転召：コスト3以上／トラッシュ）
    const orifia = createInstance("BS08-040", s.turn, 1)
    s.players.p1.field.spirits.push(orifia)
    refreshLevelAsOverrides(s)
    const base = s.log.length
    resolveAction(s, "p1", h, {
        type: "sequence",
        actions: [{ type: "summon", from: "hand", nameIncludes: "マツノアラシ" }, { type: "placeCores", from: "void", to: "reserve", count: 1 }],
    })
    // 対話時は召喚の維持コアの数を聞かれる（非対話は Lv1 の1個で自動）。転召の対象は1体だけなので他に選択はない
    if (s.pendingChoice !== null) {
        assert(s.pendingChoice.prompt === "烈針獣マツノアラシ：置くコアの数を選んでください", "C: 維持コアの数を聞かれる")
        assert(act(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" }) === null, "C: コア1個で召喚")
    }
    assert(s.pendingChoice === null, "C: 選択待ちが残らない")
    assertOrder(s, "ロクケラトプス：ボイドからコア1個を自分のリザーブに置いた。", "天使オリフィア：ボイドからコア1個を自分のライフに置いた。", "C", base)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS07-026"), "C: マツノアラシが場に出る")
    assert(s.players.p1.trashCards.includes("BS08-040"), "C: オリフィアはトラッシュへ")
    assert(s.players.p1.life === 6, "C: ライフ6（オリフィアの転召対象）")
    assert(s.players.p1.reserve === 20, "C: リザーブ20（維持1−効果1）")
}

// D（番外・直接呼び出し）：grantEntry で借りた『召喚時』（BS01-030-e1：召喚時1枚ドロー）が
// バニラに付いている。効果の中なら fireSummonSequence の else 分岐でも出口の列へ回る。
function sceneD(s: GameState): void {
    const h = host(s)
    const vanilla = createInstance(VAN, s.turn, 1)
    s.players.p1.field.spirits.push(vanilla)
    refreshLevelAsOverrides(s)
    giveTimed(s, vanilla, { type: "grantEntry", cardId: "BS01-030", effectId: "BS01-030-e1" })
    // 効果の中を再現する（resolveAction が立てるのと同じ印）
    s.currentEffectSource = { effectId: "part1301-d", pid: "p1", instanceId: h.instanceId }
    fireSummonSequence(s, "p1", vanilla)
    assert(s.players.p1.hand.length === 0, "D: 借りた召喚時は効果の中ではまだ解決されない")
    assert((s.derivedItems ?? []).some((d) => d.effectId === "part1301-d"), "D: 借りた召喚時が出口の列に積まれる")
    delete s.currentEffectSource
    settleDerived(s, "part1301-d")
    assert(s.players.p1.hand.length === 1, "D: 出口で借りた召喚時が解決して1枚引く")
    assert(s.pendingChoice === null, "D: 選択待ちが残らない")
}

function sceneE(s: GameState): void {
    s.interactiveTargets = true
    const h = host(s)
    s.players.p2.life = 5
    s.players.p2.burst = "SD06-016"
    s.players.p2.burstSet = true
    resolveAction(s, "p1", h, { type: "lifeCrush", dest: "reserve", count: 1 })
    let bursts = 0
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && (pc.prompt ?? "").includes("バーストを発動しますか")) {
            bursts++
            assert(pc.prompt.includes("絶甲氷盾"), "E: バーストの確認は絶甲氷盾")
            assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "E: バーストを断る")
        } else {
            assert(false, `E: 想定外の選択待ちが出た（${pc.kind}: ${pc.prompt ?? ""}）`)
            break
        }
    }
    assert(bursts === 1, `E: バーストの確認は1回だけ（実際 ${bursts} 回）`)
    assert(s.pendingChoice === null, "E: 選択待ちが残らない")
    assert(s.players.p2.life === 4, "E: p2 ライフ4")
    assert(s.players.p2.burst === "SD06-016", "E: 断ったのでバーストはセットされたまま")
    assert((s.declaredBursts ?? []).length === 0, "E: バーストは宣言されていない")
    assert(s.players.p2.reserve === 21, "E: p2 リザーブ21（ライフクラッシュでライフから1個）")
}

const scenes: { name: string; seed: string; fn: (s: GameState) => void }[] = [
    { name: "A", seed: "part1301-a", fn: sceneA },
    { name: "B", seed: "part1301-b", fn: sceneB },
    { name: "C", seed: "part1301-c", fn: sceneC },
    { name: "D", seed: "part1301-d", fn: sceneD },
    { name: "E", seed: "part1301-e", fn: sceneE },
]
for (const { name, seed, fn } of scenes) {
    console.log(`=== part1301 ${name} ===`)
    fn(baseGame(seed))
}

console.log("すべてのチェックに合格しました 🎉（part1301）")
