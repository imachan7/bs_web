// smoke パート1408（#1217：常在効果による Lv1 コスト割れの消滅を、効果が1つ終わるたび・召喚完了時に処理する）
// Q29669・Q29690・Q5273（2026-12-14 ユーザー確認）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { resolveInOrder } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { fireSummonSequence, flushSummonBatch, startSummonBatch } from "../../server/src/logic/summon"

const RASHOU = "BS31-017" // 鎧闘鬼ラショウ（紫・コスト4・Lv2維持3・トラッシュにソウルコアで相手ネクサスLvコスト+2）
const NEXUS = "BS01-106" // 隠されたる賢者の樹（緑・ネクサス・Lv1維持0）
const OUDADOJI = "BS32-046" // 黄蛇童子（青・スピリット・相手によって自分ネクサス消滅/破壊でボイドから+2コア）
const BAALAL = "BS27-052" // アルティメット・バァラル（紫・アルティメット・召喚時このターン相手スピリットLvコスト+2）
const BUSTER = "BS01-114" // バスタースピア（赤・マジック・フラッシュ：ネクサス1つ破壊、相手なら1ドロー）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1維持1）
const PURPLE_SPIRIT = "BS01-027" // ウィル・オーブ（紫・コスト1・Lv1維持1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RASHOU).name === "鎧闘鬼ラショウ" && getCard(RASHOU).type === "spirit", "RASHOUは鎧闘鬼ラショウ")
    assert(getCard(NEXUS).name === "隠されたる賢者の樹" && getCard(NEXUS).type === "nexus", "NEXUSは隠されたる賢者の樹")
    assert(getCard(OUDADOJI).name === "黄蛇童子" && getCard(OUDADOJI).type === "spirit", "OUDADOJIは黄蛇童子")
    assert(getCard(BAALAL).name === "アルティメット・バァラル" && getCard(BAALAL).type === "ultimate", "BAALALはアルティメット・バァラル")
    assert(getCard(BUSTER).name === "バスタースピア" && getCard(BUSTER).type === "magic", "BUSTERはバスタースピア")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(PURPLE_SPIRIT).name === "ウィル・オーブ" && getCard(PURPLE_SPIRIT).colors.includes("purple"), "PURPLE_SPIRITは紫スピリット")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1a. ラショウをLv2で召喚（ソウルコアで支払い）→ 召喚時効果の確認時点で相手ネクサスが無い ===")
{
    const s = game("case1a", true)
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand = [RASHOU]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3, paySoulCoreFromReserve: true })
    assert(err === null, `ラショウ召喚に成功: ${err}`)
    assert(s.pendingChoice !== null, "ラショウの召喚時効果の確認が出ている")
    assert(s.players.p2.field.nexuses.length === 0, "召喚時効果の確認が出る時点で、相手のコア0個ネクサスがもう無い")
    assert(s.players.p2.trashCards.includes(NEXUS), "消滅したネクサスがトラッシュにある")
}

console.log("=== 1b. ラショウをLv2で召喚（ソウルコアはもともとトラッシュ）→ 召喚時効果の確認時点で相手ネクサスが無い ===")
{
    const s = game("case1b", true)
    putNexus(s, "p2", NEXUS, 0)
    moveSoulCore(s.players.p1, { zone: "trash" })
    s.players.p1.hand = [RASHOU]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(err === null, `ラショウ召喚に成功: ${err}`)
    assert(s.pendingChoice !== null, "ラショウの召喚時効果の確認が出ている")
    assert(s.players.p2.field.nexuses.length === 0, "もともとトラッシュの場合も召喚時効果の確認時点で相手ネクサスが無い")
}

console.log("=== 2. 消滅時の誘発（BS32-046 黄蛇童子）がラショウの召喚時効果より先に解決される ===")
{
    const s = game("case2", true)
    putNexus(s, "p2", NEXUS, 0)
    const doji = putSpirit(s, "p2", OUDADOJI, 1)
    moveSoulCore(s.players.p1, { zone: "trash" })
    s.players.p1.hand = [RASHOU]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(err === null, `ラショウ召喚に成功: ${err}`)
    assert(s.pendingChoice !== null, "ラショウの召喚時効果の確認が出ている")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサスが消滅している")
    assert(doji.cores === 3, `召喚時効果の確認が出る前に黄蛇童子のコアが+2されている（実測: ${doji.cores}）`)
}

console.log("=== 3. BS27-052 の召喚時効果の後に続く誘発の解決前に、Lv1コストを割った相手スピリットが消滅している ===")
{
    const s = game("case3", false)
    putSpirit(s, "p1", PURPLE_SPIRIT, 1)
    const baalal = createInstance(BAALAL, s.turn, 1)
    s.players.p1.field.ultimates.push(baalal)
    const low = putSpirit(s, "p2", VANILLA, 2) // Lv1コスト1 → +2で3になり消滅する
    const high = putSpirit(s, "p2", VANILLA, 3) // Lv1コスト3を満たすので残る
    let observedBeforeSecond = -1
    resolveInOrder(s, ["first", "second"] as const, {
        resolve: (step) => {
            if (step === "first") {
                fireSummonTrigger(s, "p1", baalal)
            } else {
                observedBeforeSecond = s.players.p2.field.spirits.length
            }
        },
        frame: () => ({ kind: "action", selfInstanceId: null, action: { type: "noop" } }),
    })
    assert(observedBeforeSecond === 1, `2つ目の誘発の解決前にコア2個の相手スピリットが消滅している（実測: ${observedBeforeSecond}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "コア2個のロクケラトプスは消滅している")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "コア3個のロクケラトプスは残っている")
}

console.log("=== 4. Q5273：マジックの支払いでソウルコアをトラッシュに置いたときは、マジックの効果を発揮した後に消滅する ===")
{
    const s = game("case4", true)
    putSpirit(s, "p1", RASHOU, 3) // Lv2
    const n1 = putNexus(s, "p2", NEXUS, 0)
    const n2 = putNexus(s, "p2", NEXUS, 0)
    s.players.p1.hand = [BUSTER]
    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `バスタースピア使用に成功: ${err}`)
    assert(s.players.p1.soulCore?.zone === "trash", "支払いでソウルコアがトラッシュへ移っている")
    assert(s.pendingChoice !== null, "バスタースピアの対象選択が出ている")
    assert(s.players.p2.field.nexuses.length === 2, `マジックの効果の途中では相手のネクサスが消滅しない（実測: ${s.players.p2.field.nexuses.length}）`)
    const err2 = handleAction(s, "p1", { type: "resolveChoice", instanceId: n1.instanceId })
    assert(err2 === null, `バスタースピアの対象選択に成功: ${err2}`)
    assert(s.pendingChoice === null, "選択待ちが解消した")
    assert(s.players.p1.hand.length === handBefore, `相手のネクサスを破壊して1枚ドローできた（手札: ${s.players.p1.hand.length}）`)
    assert(s.players.p2.field.nexuses.length === 0, "マジックの効果を発揮し終えた後、残った相手ネクサスが消滅している")
    assert(s.players.p2.trashCards.filter((id) => id === NEXUS).length === 2 && !s.players.p2.field.nexuses.some((n) => n.instanceId === n2.instanceId), "2つともトラッシュにある")
}

console.log("=== 5. Lv1 で召喚したときは消滅しない ===")
{
    const s = game("case5", true)
    putNexus(s, "p2", NEXUS, 0)
    moveSoulCore(s.players.p1, { zone: "trash" })
    s.players.p1.hand = [RASHOU]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `ラショウLv1召喚に成功: ${err}`)
    assert(s.pendingChoice !== null, "ラショウの召喚時効果の確認が出ている")
    assert(s.players.p2.field.nexuses.length === 1, "Lv1で召喚したときは相手ネクサスが消滅しない")
}

console.log("=== 6. 同時召喚（state.summonBatch）でも、召喚時効果を集める・順番を聞く前に消滅する ===")
{
    const s = game("case6", true)
    putNexus(s, "p2", NEXUS, 0)
    const doji = putSpirit(s, "p2", OUDADOJI, 1)
    moveSoulCore(s.players.p1, { zone: "trash" })
    startSummonBatch(s)
    const r = createInstance(RASHOU, s.turn, 3)
    const v = createInstance(VANILLA, s.turn, 1)
    s.players.p1.field.spirits.push(r, v)
    fireSummonSequence(s, "p1", r)
    fireSummonSequence(s, "p1", v)
    assert(s.players.p2.field.nexuses.length === 1, "バッチ収集中はまだ消滅していない")
    flushSummonBatch(s, "p1")
    assert(s.pendingChoice !== null, "同時召喚の順番選択（または召喚時効果の確認）が出ている")
    assert(s.players.p2.field.nexuses.length === 0, "同時召喚の召喚時効果に入る前に、相手のコア0個ネクサスが消滅している")
    assert(doji.cores === 3, `同時召喚でも消滅時の黄蛇童子が召喚時効果より先に解決されている（実測: ${doji.cores}）`)
}

console.log("=== 7. 効果の中の召喚（heldEffectId あり）：途中では消滅せず、元の効果の出口で「消滅 → 召喚時効果」の順 ===")
{
    const s = game("case7", true)
    const n1 = putNexus(s, "p2", NEXUS, 0)
    const n2 = putNexus(s, "p2", NEXUS, 0)
    const doji = putSpirit(s, "p2", OUDADOJI, 1)
    moveSoulCore(s.players.p1, { zone: "trash" })
    s.players.p1.hand = [RASHOU]
    // 1つの効果の中で「手札からラショウを無償召喚。その後、相手のネクサス1つを破壊する」を実行
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "summon", from: "hand", count: 1 },
            { type: "destroy", nexus: "only", count: 1 },
        ],
    })
    // 手1：手札が1枚なのでラショウに置くコア数（Lv2＝3個）の選択が出る
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", `手1：置くコア数の選択が出ている（kind=${s.pendingChoice?.kind}）`)
    const lv2Opt = s.pendingChoice?.options?.find((o) => o.includes("3"))
    assert(lv2Opt !== undefined, `Lv2（3個）の選択肢がある（options=${JSON.stringify(s.pendingChoice?.options)}）`)
    let err = handleAction(s, "p1", { type: "resolveChoice", option: lv2Opt! })
    assert(err === null, `手1のコア数選択に成功: ${err}`)
    // 手2の対象選択が出ている＝元の効果の途中。まだ消滅していない
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", `手2：破壊する相手ネクサスの選択が出ている（kind=${s.pendingChoice?.kind}）`)
    assert(s.players.p2.field.nexuses.length === 2, `効果の中の召喚では、元の効果の途中で相手ネクサスが消滅しない（実測: ${s.players.p2.field.nexuses.length}）`)
    assert(doji.cores === 1, `元の効果の途中では黄蛇童子のコアも増えていない（実測: ${doji.cores}）`)
    // 手2を解決して元の効果を終わらせる → 出口で「残りのネクサス消滅（＋黄蛇童子+2コア） → ラショウの召喚時効果の確認」
    err = handleAction(s, "p1", { type: "resolveChoice", instanceId: n1.instanceId })
    assert(err === null, `手2の破壊選択に成功: ${err}`)
    assert(s.pendingChoice !== null, "元の効果の出口でラショウの召喚時効果の確認（または派生列の順番選択）が出ている")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === n2.instanceId), "元の効果の出口で残った相手ネクサスが消滅している")
    assert(n1.waiting?.kind === "destroy", "手2で破壊した相手ネクサスは派生列の解決まで破壊待機中")
    // 消滅した1つぶん（+2）は出口のルール処理で、破壊した1つぶんの黄蛇童子は元の効果の派生（settleDerived）で解決される。
    // 消滅による+2コアが召喚時効果の確認前に付いている（cores >= 3）
    assert(doji.cores >= 3, `元の効果の出口で消滅時の黄蛇童子が召喚時効果より先に解決されている（実測: ${doji.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1408）")
