// smoke パート1176（BS25 U05：002-1 スピリット/アルティメットの効果での消滅/破壊でドロー（fieldEvent の removedByEffectSourceTypes）・
// 064-1 軽減シンボル[赤]1つを[極]としても扱う（reductionAlsoColor の ultimate＋limitPerSource）・
// 052-2 【真・激突】の付与（mustBlockGrant の includeUltimate）・072-1 マジックからの【真・激突】付与（アタック時を過ぎていたらそのアタックでは義務が付かない））
import { scenario } from "./scenario"
import { assert, createGame, createInstance, destroySpirit, effectiveCost, getCard, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MOONBOW = "BS25-002" // ムーンボウ・ドラグーン（赤・星竜・コスト2・Lv1 BP1000）
const SIEG = "BS25-052" // アルティメット・ジークヴルム（赤・アルティメット・星竜・Lv3 BP10000）
const PLANET = "BS25-064" // 惑星十字直列（赤・ネクサス・コスト3・Lv1 コア0）
const RAGE = "BS25-072" // ネオ・アグレッシブレイジ（赤・マジック・コスト4・フラッシュ）
const DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000・シンボル[極]）
const TSUKUYOMI = "BS17-006" // ツクヨミドラグーン（赤・コスト5・軽減[赤][赤][赤]）
const SWORDMASTER = "BS17-009" // ソードマスター・ドラゴン（赤・コスト8・軽減[赤]4つ）
const METAL = "BS01-008" // メタルバーン（赤・コスト3・Lv2 BP4000）
const JAD = "BS17-026" // ジャドバルジャー（緑・コスト5・Lv1 BP7000）
const SOGEK = "BS14-091" // 双光気弾（赤・マジック・コスト3・軽減[赤]）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MOONBOW).name === "ムーンボウ・ドラグーン" && getCard(MOONBOW).levels?.[0]?.bp === 1000, "MOONBOWはLv1 BP1000")
    assert(getCard(SIEG).type === "ultimate" && getCard(SIEG).levels?.[0]?.bp === 10000, "SIEGはLv3 BP10000のアルティメット")
    assert(getCard(PLANET).type === "nexus" && getCard(PLANET).levels?.[0]?.cores === 0, "PLANETはLv1 コア0のネクサス")
    assert(getCard(RAGE).type === "magic" && getCard(RAGE).flash === true, "RAGEはフラッシュ持ちのマジック")
    assert(getCard(DRAG).type === "ultimate" && getCard(DRAG).symbol?.[0] === "ultimate", "DRAGはシンボル[極]のアルティメット")
    assert(getCard(TSUKUYOMI).cost === 5 && getCard(TSUKUYOMI).reduction.join() === "red,red,red", "TSUKUYOMIはコスト5・軽減[赤]3つ")
    assert(getCard(SWORDMASTER).cost === 8 && getCard(SWORDMASTER).reduction.length === 4, "SWORDMASTERはコスト8・軽減[赤]4つ")
    assert(getCard(METAL).levels?.[1]?.bp === 4000 && getCard(METAL).levels?.[1]?.cores === 3, "METALはLv2(3コア) BP4000")
    assert(getCard(JAD).colors?.[0] === "green" && getCard(JAD).levels?.[0]?.bp === 7000, "JADは緑のLv1 BP7000")
    assert(getCard(SOGEK).type === "magic" && getCard(SOGEK).reduction?.[0] === "red", "SOGEKは赤のマジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = false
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

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 002-1 動く：相手のスピリットの効果で破壊されたら1枚ドローする ===")
{
    const s = game("moonbow-opp-spirit")
    const moonbow = put(s, "p1", MOONBOW, 1)
    destroySpirit(s, "p1", moonbow.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.deck.length === 39, "相手のスピリットの効果で破壊されて1枚ドローした")
}
console.log("=== 1b. 002-1 動く：自分のアルティメットの効果でも引く（両陣営） ===")
{
    const s = game("moonbow-own-ult")
    const moonbow = put(s, "p1", MOONBOW, 1)
    destroySpirit(s, "p1", moonbow.instanceId, "destroy", { sourcePid: "p1", sourceType: "ultimate" })
    assert(s.players.p1.deck.length === 39, "自分のアルティメットの効果で破壊されても1枚ドローした")
}
console.log("=== 1c. 002-1 動く：相手のスピリットの効果で消滅しても引く（Q4733） ===")
{
    const s = game("moonbow-vanish")
    const moonbow = put(s, "p1", MOONBOW, 1)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1 })
    assert(s.players.p1.trashCards.includes(MOONBOW) === true, "コア0で消滅しトラッシュへ置かれた")
    assert(s.players.p1.deck.length === 39, "相手のスピリットの効果で消滅して1枚ドローした")
}
console.log("=== 1d. 002-1 動かない：マジックの効果での破壊では引かない ===")
{
    const s = game("moonbow-magic")
    const moonbow = put(s, "p1", MOONBOW, 1)
    destroySpirit(s, "p1", moonbow.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.deck.length === 40, "マジックの効果ではドローしない")
}
console.log("=== 1e. 002-1 動かない：バトルのBP比較で破壊されても引かない ===")
{
    const s = game("moonbow-battle")
    const moonbow = put(s, "p1", MOONBOW, 1)
    destroySpirit(s, "p1", moonbow.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", battle: { attackerColors: ["red"] } })
    assert(s.players.p1.deck.length === 40, "バトルでの破壊ではドローしない")
}
console.log("=== 1f. 002-1 動かない：原因の分からない消滅では引かない ===")
{
    const s = game("moonbow-plain-vanish")
    const moonbow = put(s, "p1", MOONBOW, 1)
    destroySpirit(s, "p1", moonbow.instanceId, "deplete")
    assert(s.players.p1.deck.length === 40, "維持コア割れ（原因なし）ではドローしない")
}

console.log("=== 2. 064-1 動く：[赤]1つを[極]として扱い、アルティメットのシンボルで軽減が増える ===")
{
    const s = game("planet-ult")
    put(s, "p1", VANILLA, 1) // 赤シンボル1つ
    putUlt(s, "p1", DRAG, 1) // 極シンボル1つ
    assert(effectiveCost(s, "p1", getCard(TSUKUYOMI)) === 4, "ネクサスが無ければ赤1つでコスト4")
    putNexus(s, "p1", PLANET, 0) // ネクサス自身の赤シンボルでも軽減1つ分
    assert(effectiveCost(s, "p1", getCard(TSUKUYOMI)) === 2, "ネクサスで[赤]1つが[極]としても扱われ、赤2+極1=3軽減でコスト2")
    s.players.p1.field.ultimates.pop()
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(TSUKUYOMI)) === 3, "アルティメットがいなければ[極]では軽減されず赤2つでコスト3")
}
console.log("=== 2b. 064-1 動く：ネクサス2つ・アルティメット2体で[赤]4つが4軽減される（Q22588） ===")
{
    const s = game("planet-cap")
    putUlt(s, "p1", DRAG, 1)
    putUlt(s, "p1", DRAG, 1)
    putNexus(s, "p1", PLANET, 0)
    putNexus(s, "p1", PLANET, 0)
    assert(effectiveCost(s, "p1", getCard(SWORDMASTER)) === 4, "ネクサスの赤2+極2=4軽減されコスト4（Q22588）")
    s.players.p1.field.ultimates.pop()
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(SWORDMASTER)) === 5, "アルティメット1体なら極1つ分だけなので3軽減でコスト5")
}
console.log("=== 2c. 064-1 動かない：マジックカードには効かない ===")
{
    const s = game("planet-magic")
    put(s, "p1", VANILLA, 1)
    putUlt(s, "p1", DRAG, 1)
    putNexus(s, "p1", PLANET, 0)
    assert(effectiveCost(s, "p1", getCard(SOGEK)) === 2, "マジックは赤1つだけの軽減でコスト2")
}

console.log("=== 3. 052-2 動く：星竜のスピリットのアタックで、回復状態のアルティメットしかいなければ必ずブロックする ===")
scenario({
    name: "sieg-mustblock-spirit",
    start: {
        phase: "attack",
        me: { spirits: [{ card: MOONBOW, label: "ムーンボウ" }], ultimates: [{ card: SIEG, label: "ジークヴルム" }] },
        opp: { ultimates: [{ card: DRAG, label: "相手のU" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムーンボウ") })
        t.closeFlash()
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手のU") })
        t.closeFlash()
    },
    expect: [
        "自分.ムーンボウ.場所: フィールド → なし",
        "自分.トラッシュ: なし → ムーンボウ・ドラグーン",
        "相手.相手のU.疲労: false → true",
    ],
    ignore: /リザーブ|トラッシュのコア|\.コア$|\.Lv$/,
})
console.log("=== 3b. 052-2 動く：ジークヴルム自身のアタックでも義務は掛かる（Q19125） ===")
scenario({
    name: "sieg-mustblock-self",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: SIEG, label: "ジークヴルム" }] },
        opp: { ultimates: [{ card: DRAG, label: "相手のU" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ジークヴルム") })
        t.closeFlash()
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手のU") })
        t.closeFlash()
    },
    expect: [
        "自分.ジークヴルム.疲労: false → true",
        "相手.相手のU.場所: アルティメット → なし",
        "相手.トラッシュ: なし → アルティメット・ドラグサウルス",
    ],
    ignore: /リザーブ|トラッシュのコア|\.コア$|\.Lv$|デッキ/,
})
console.log("=== 3c. 052-2 動かない：ジークヴルムがいなければ義務は掛からない ===")
scenario({
    name: "sieg-mustblock-none",
    start: {
        phase: "attack",
        me: { spirits: [{ card: MOONBOW, label: "ムーンボウ" }] },
        opp: { ultimates: [{ card: DRAG, label: "相手のU" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムーンボウ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.ムーンボウ.疲労: false → true", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})

console.log("=== 4. 072-1 動く：フラッシュでBP+3000と【真・激突】を与え、次のアタックで義務が掛かる ===")
scenario({
    name: "rage-before-attack",
    start: {
        phase: "attack",
        me: {
            hand: [RAGE],
            spirits: [
                { card: JAD, label: "先発" },
                { card: METAL, label: "メタルバーン", cores: 3 },
            ],
        },
        opp: { ultimates: [{ card: DRAG, label: "相手のU" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("先発") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id("メタルバーン") })
        t.closeFlash()
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手のU") })
        t.closeFlash()
    },
    expect: [
        "自分.手札: ネオ・アグレッシブレイジ → なし",
        "自分.トラッシュ: なし → ネオ・アグレッシブレイジ",
        "自分.先発.疲労: false → true",
        "相手.ライフ: 5 → 4",
        "自分.メタルバーン.BP: 4000 → 7000",
        "自分.メタルバーン.疲労: false → true",
        "相手.相手のU.場所: アルティメット → なし",
        "相手.トラッシュ: なし → アルティメット・ドラグサウルス",
    ],
    ignore: /リザーブ|トラッシュのコア|\.コア$|\.Lv$|デッキ/,
})
console.log("=== 4b. 072-1 動かない：アタック宣言の後に使っても、そのアタックでは義務が掛からない ===")
scenario({
    name: "rage-after-attack",
    start: {
        phase: "attack",
        me: { hand: [RAGE], spirits: [{ card: METAL, label: "メタルバーン", cores: 3 }] },
        opp: { ultimates: [{ card: DRAG, label: "相手のU" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("メタルバーン") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.手札: ネオ・アグレッシブレイジ → なし",
        "自分.トラッシュ: なし → ネオ・アグレッシブレイジ",
        "自分.リザーブ: 10 → 7",
        "自分.メタルバーン.BP: 4000 → 7000",
        "自分.メタルバーン.疲労: false → true",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
    ignore: /トラッシュのコア/,
})

console.log("すべてのチェックに合格しました 🎉（part1176）")
