// smoke パート2057（BSC32-003［五穀豊穣］コガネヒメ：003-1 コア除去不可／003-2 重疲労置換／003-3 相手疲労で効果を受けない。docs/design/SDBSC47_PLAN_basic.md・BSC32_QA.md Q12218〜Q12229）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const KOGANE = "BSC32-003" // ［五穀豊穣］コガネヒメ（緑・スピリット・コスト5・Lv2コア3・Lv3コア5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const HEAVY_GREEN = "BS12-030" // 機人フォルセティ（白・スピリット・Lv1【重装甲：紫/緑】）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KOGANE).name === "［五穀豊穣］コガネヒメ" && getCard(KOGANE).type === "spirit" && getCard(KOGANE).cost === 5, "BSC32-003 はコスト5の緑スピリット")
    assert(getCard(KOGANE).colors.includes("green"), "BSC32-003 は緑")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "BS01-002 はスピリット")
    assert(getCard(HEAVY_GREEN).name === "機人フォルセティ" && getCard(HEAVY_GREEN).type === "spirit", "BS12-030 はスピリット")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "BS01-098 はネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 003-1: 相手は疲労状態のスピリットすべての[ソウルコア]以外のコアを取り除けない ===")
{
    // 動く：相手（p2）の効果では、両陣営の疲労状態スピリットのコアを取り除けない（Q12218・Q12219）
    const s = game("003-1-effect")
    put(s, "p1", KOGANE, 1) // Lv1
    const ownRested = put(s, "p1", VANILLA, 3, true)
    const foeRested = put(s, "p2", VANILLA, 3, true)
    foeRested.heavyRested = true
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "removeCores", from: ["spirit"], count: 1, to: "trash", side: "any" }, ownRested.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
    assert(ownRested.cores === 3, "相手の効果では疲労状態の自分のスピリットのコアを取り除けない")
    resolveAction(s, "p2", foe, { type: "removeCores", from: ["spirit"], count: 1, to: "trash", side: "any" }, foeRested.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
    assert(foeRested.cores === 3, "相手の効果では重疲労状態の相手自身のスピリットのコアも取り除けない")
    // 動かない：発生源の持ち主（p1）自身の効果では取り除ける
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], count: 1, to: "trash", side: "any" }, foeRested.instanceId, ["green"], "spirit")
    assert(foeRested.cores === 2, "発生源の持ち主自身は疲労状態のスピリットのコアを取り除ける")
}
{
    // 動く：メインステップのコア移動・コスト支払いも止まる（Q12220）。動かない：回復状態・【重装甲：緑】持ちは取り除ける（Q12221）
    const s = game("003-1-main")
    put(s, "p1", KOGANE, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    const foeRested = put(s, "p2", VANILLA, 3, true)
    assert(act(s, "p2", { type: "moveCore", instanceId: foeRested.instanceId, direction: "remove" }) !== null, "メインステップで疲労状態のスピリットのコアを戻せない")
    assert(foeRested.cores === 3, "コアは減っていない")
    s.players.p2.hand = [VANILLA]
    assert(
        act(s, "p2", { type: "summon", handIndex: 0, paySources: [{ instanceId: foeRested.instanceId, count: 1 }] }) !== null,
        "疲労状態のスピリットのコアをコスト支払いに使えない",
    )
    const foeRefreshed = put(s, "p2", VANILLA, 3)
    assert(act(s, "p2", { type: "moveCore", instanceId: foeRefreshed.instanceId, direction: "remove" }) === null, "回復状態のスピリットのコアは戻せる")
    const foeHeavy = put(s, "p2", HEAVY_GREEN, 3, true)
    assert(act(s, "p2", { type: "moveCore", instanceId: foeHeavy.instanceId, direction: "remove" }) === null, "【重装甲：緑】を持つ疲労状態のスピリットのコアは取り除ける")
    assert(foeHeavy.cores === 2, "【重装甲：緑】持ちのコアが1個減る")
}
{
    // 動く：[ソウルコア]との入れ替えで疲労状態のスピリットの通常コアを取り除けない（Q12222）
    // 動かない：[ソウルコア]自体は対象外なので、疲労状態のスピリット上の[ソウルコア]は交換できる
    const s = game("003-1-soul")
    put(s, "p1", KOGANE, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    const soulHost = put(s, "p2", VANILLA, 2)
    const rested = put(s, "p2", VANILLA, 2, true)
    s.players.p2.soulCore = { zone: "instance", instanceId: soulHost.instanceId }
    soulHost.soulCoreOn = true
    assert(act(s, "p2", { type: "swapSoulCore", fromInstanceId: soulHost.instanceId, toInstanceId: rested.instanceId }) !== null, "疲労状態のスピリットの通常コアとは[ソウルコア]を入れ替えられない")
    delete soulHost.soulCoreOn
    s.players.p2.soulCore = { zone: "instance", instanceId: rested.instanceId }
    rested.soulCoreOn = true
    assert(act(s, "p2", { type: "swapSoulCore", fromInstanceId: rested.instanceId, toInstanceId: soulHost.instanceId }) === null, "[ソウルコア]自体は疲労状態のスピリットからでも交換できる")
}
{
    // 動かない：破壊された疲労状態スピリットのコアは通常どおりリザーブへ行く（Q12223）
    const s = game("003-1-destroyed")
    put(s, "p1", KOGANE, 1)
    const foeRested = put(s, "p2", VANILLA, 3, true)
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", null, { type: "destroy", count: 1 }, foeRested.instanceId, ["green"], "spirit")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === foeRested.instanceId), "疲労状態のスピリットは破壊される")
    assert(s.players.p2.reserve === reserveBefore + 3, "破壊されたスピリットのコア3個はリザーブへ行く")
}

console.log("=== 003-2: 自分の効果で疲労する相手のスピリットすべてを重疲労させる ===")
{
    // 動く：Lv2で自分の効果により疲労した相手は重疲労し、1回の回復で疲労状態になる
    const s = game("003-2-heavy")
    put(s, "p1", KOGANE, 3) // Lv2
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "exhaust", count: 1 }, foe.instanceId, ["green"], "spirit")
    assert(foe.isRested === true && foe.heavyRested === true, "自分の効果で疲労した相手のスピリットは重疲労する")
    refreshSpirit(s, "p2", foe)
    assert(foe.isRested === true && foe.heavyRested !== true, "1回の回復で疲労状態になる")
}
{
    // 動かない：Lv1では重疲労しない／すでに疲労状態のものは重疲労しない（Q12224）
    const s = game("003-2-lv1")
    put(s, "p1", KOGANE, 1) // Lv1
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "exhaust", count: 1 }, foe.instanceId, ["green"], "spirit")
    assert(foe.isRested === true && foe.heavyRested !== true, "Lv1では通常の疲労になる")
    const s2 = game("003-2-rested")
    put(s2, "p1", KOGANE, 3)
    const foeRested = put(s2, "p2", VANILLA, 1, true)
    resolveAction(s2, "p1", null, { type: "exhaust", count: 1 }, foeRested.instanceId, ["green"], "spirit")
    assert(foeRested.heavyRested !== true, "すでに疲労状態の相手は疲労させる効果で重疲労しない")
}
{
    // 動かない：【重装甲：緑】持ちを緑以外の自分の効果で疲労させても重疲労しない（Q12225）
    const s = game("003-2-armor")
    put(s, "p1", KOGANE, 3)
    const foeHeavy = put(s, "p2", HEAVY_GREEN, 1)
    resolveAction(s, "p1", null, { type: "exhaust", count: 1 }, foeHeavy.instanceId, ["red"], "magic")
    assert(foeHeavy.isRested === true && foeHeavy.heavyRested !== true, "【重装甲：緑】持ちは緑以外の効果で疲労しても重疲労しない")
}
{
    // 動かない：ブロックした相手は重疲労しない（Q12228）
    const s = game("003-2-block")
    put(s, "p1", KOGANE, 3)
    const attacker = put(s, "p1", VANILLA, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言できる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言できる")
    assert(blocker.isRested === true && blocker.heavyRested !== true, "ブロックした相手は重疲労しない")
}

console.log("=== 003-3: 相手のスピリット/マジックの効果の対象になるとき、相手のスピリット1体を疲労させて受けない ===")
{
    // 動く（非対話・スピリットの効果）：相手のスピリット1体を重疲労させて破壊を受けない（Q12229）
    const s = game("003-3-spirit")
    const kogane = put(s, "p1", KOGANE, 5) // Lv3
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "相手のスピリットを疲労させて破壊を受けない")
    assert(foe.isRested === true && foe.heavyRested === true, "疲労させた相手は重疲労する")
}
{
    // 動く（非対話・マジックの効果）
    const s = game("003-3-magic")
    const kogane = put(s, "p1", KOGANE, 5)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "マジックの効果でも相手を疲労させて受けない")
    assert(foe.heavyRested === true, "マジックの効果でも疲労させた相手は重疲労する")
}
{
    // 動かない：相手のネクサスの効果では発揮しない
    const s = game("003-3-nexus")
    const kogane = put(s, "p1", KOGANE, 5)
    const foe = put(s, "p2", VANILLA, 1)
    const nexusInst = createInstance(NEXUS, s.turn, 0)
    s.players.p2.field.nexuses.push(nexusInst)
    resolveAction(s, "p2", nexusInst, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "nexus", undefined, undefined, nexusInst.cardId)
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "ネクサスの効果では受けないことはできず破壊される")
    assert(foe.isRested === false, "ネクサスの効果では相手を疲労させない")
}
{
    // 動かない：同名しかいない／疲労させられる相手がいない／Lv2では受けないことはできない
    const sSame = game("003-3-same-name")
    const koganeSame = put(sSame, "p1", KOGANE, 5)
    const foeSame = put(sSame, "p2", KOGANE, 5)
    resolveAction(sSame, "p2", foeSame, { type: "destroy", count: 1 }, koganeSame.instanceId, ["green"], "spirit", undefined, undefined, foeSame.cardId)
    assert(!sSame.players.p1.field.spirits.some((i) => i.instanceId === koganeSame.instanceId), "同名の相手しかいなければ破壊される")
    assert(foeSame.isRested === false, "同名の相手は疲労させられない")

    const sRested = game("003-3-rested")
    const koganeRested = put(sRested, "p1", KOGANE, 5)
    const foeRested = put(sRested, "p2", VANILLA, 1, true)
    resolveAction(sRested, "p2", foeRested, { type: "destroy", count: 1 }, koganeRested.instanceId, ["red"], "spirit", undefined, undefined, foeRested.cardId)
    assert(!sRested.players.p1.field.spirits.some((i) => i.instanceId === koganeRested.instanceId), "疲労状態の相手しかいなければ破壊される")
    assert(foeRested.heavyRested !== true, "疲労状態の相手は重疲労させられない")

    const sLv2 = game("003-3-lv2")
    const koganeLv2 = put(sLv2, "p1", KOGANE, 3) // Lv2
    const foeLv2 = put(sLv2, "p2", VANILLA, 1)
    resolveAction(sLv2, "p2", foeLv2, { type: "destroy", count: 1 }, koganeLv2.instanceId, ["red"], "spirit", undefined, undefined, foeLv2.cardId)
    assert(!sLv2.players.p1.field.spirits.some((i) => i.instanceId === koganeLv2.instanceId), "Lv2では発揮せず破壊される")
}
{
    // 動かない：【重装甲：緑】持ちしかいなければ、その相手を疲労させて受けることはできない
    const s = game("003-3-armor")
    const kogane = put(s, "p1", KOGANE, 5)
    const foeHeavy = put(s, "p2", HEAVY_GREEN, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "magic")
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "【重装甲：緑】持ちしかいなければ破壊される")
    assert(foeHeavy.isRested === false, "【重装甲：緑】持ちは疲労させられない")
}
{
    // 動く（対話あり）：疲労させる相手を選んで再開し、破壊を受けない
    const s = game("003-3-interactive", true)
    const kogane = put(s, "p1", KOGANE, 5)
    const foeA = put(s, "p2", VANILLA, 1)
    const foeB = put(s, "p2", HEAVY_GREEN, 1)
    resolveAction(s, "p2", foeA, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "spirit", undefined, undefined, foeA.cardId)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "対話：疲労させる相手の選択肢が立つ")
    assert(s.pendingChoice?.pid === "p1", "対話：選ぶのは守る側（p1）")
    assert(s.pendingChoice?.options?.includes("効果を受ける") === true, "対話：効果を受ける選択肢もある")
    assert(s.pendingChoice?.options?.some((o) => o.includes("機人フォルセティ")) !== true, "対話：【重装甲：緑】持ちは候補に出ない")
    handleAction(s, "p1", { type: "resolveChoice", option: "疲労させる：ロクケラトプス" })
    assert(s.pendingChoice === null, "対話：再開が完了する")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "対話：選んだ相手を疲労させて破壊を受けない")
    assert(foeA.heavyRested === true && foeB.isRested === false, "対話：選んだ相手だけが重疲労する")
}
{
    // 対話あり・効果を受けるを選ぶ：相手を疲労させず破壊される
    const s = game("003-3-interactive-skip", true)
    const kogane = put(s, "p1", KOGANE, 5)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "destroy", count: 1 }, kogane.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "対話（受け入れる）：確認が立つ")
    handleAction(s, "p1", { type: "resolveChoice", option: "効果を受ける" })
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === kogane.instanceId), "対話（受け入れる）：破壊される")
    assert(foe.isRested === false, "対話（受け入れる）：相手は疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part2057）")
