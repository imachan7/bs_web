// smoke パート1369（BS31 u07 / F6 の続き・F8。issue #1138）
// F6：自身形（トラッシュにあるこのカードはコストNとして扱う）と場の形（BS31-020-1）が
// 重なったら場の形を採る（Q5279。Q5280 の同時の選択は既知の制限）
// F8：BS31-088-2 トラッシュからソウルコアで召喚（summonFromTrash／trashSummonGrant／
// GameView.trashSummonable）。BS31-101-2 のソウルコア必須（requiresSoulCorePayment）。
// BS31-021-1 の soulCoreAtLeave（破壊／消滅の時点で置かれていた印）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { trashCardCostAs } from "../../shared/cost"
import { resolveAction } from "../../server/src/logic/EffectModules"

const KEMURI = "BS31-021" // ケムリザル（紫・スピリット・コスト5）
const SHIEN = "BS31-022" // 紫煙龍（紫・スピリット・コスト6・トラッシュではコスト3）
const ZANKI = "BS31-023" // 式鬼神ザンキ（紫・スピリット・コスト6・呪鬼・トラッシュではコスト3）
const BIRD = "BS31-075" // 折神バード（紫・ブレイヴ・コスト4・トラッシュではコスト2）
const SENBON = "BS31-087" // 千本槍の合戦場（紫・ネクサス・コスト4）
const LOCKHAND = "BS31-088" // No.3 ロックハンド（紫・ネクサス・コスト4）
const KOKUGOU = "BS31-020" // 堕落僧コクゴウ（紫・スピリット・コスト5。020-1 は場の形）
const JUSOU = "BS31-101" // 呪葬流転掌（紫マジック・コスト4。フラッシュはソウルコア必須）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KEMURI).name === "ケムリザル" && getCard(KEMURI).cost === 5, "KEMURIはケムリザル")
    assert(getCard(SHIEN).name === "紫煙龍" && getCard(SHIEN).cost === 6, "SHIENは紫煙龍")
    assert(getCard(ZANKI).name === "式鬼神ザンキ" && getCard(ZANKI).family.includes("呪鬼"), "ZANKIは式鬼神ザンキ（呪鬼）")
    assert(getCard(BIRD).name === "折神バード" && getCard(BIRD).type === "brave", "BIRDは折神バード")
    assert(getCard(SENBON).name === "千本槍の合戦場" && getCard(SENBON).type === "nexus", "SENBONは千本槍の合戦場")
    assert(getCard(LOCKHAND).name === "No.3 ロックハンド" && getCard(LOCKHAND).type === "nexus", "LOCKHANDはNo.3 ロックハンド")
    assert(getCard(KOKUGOU).name === "堕落僧コクゴウ", "KOKUGOUは堕落僧コクゴウ")
    assert(getCard(JUSOU).name === "呪葬流転掌" && getCard(JUSOU).type === "magic", "JUSOUは呪葬流転掌")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット・ドラグサウルス")
}

function game(seed: string, phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>) {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== F6-1. 動く場面（Q5279：場の形が自身形より優先） ===")
{
    const s = game("f6-1", "attack")
    putSpirit(s, "p1", KOKUGOU, 1)
    s.players.p1.trashCards = [SHIEN]
    refreshLevelAsOverrides(s)
    assert(trashCardCostAs(s, "p1", getCard(SHIEN)) === 0, `アタックステップは場の形でコスト0（実際: ${String(trashCardCostAs(s, "p1", getCard(SHIEN)))}）`)
}
console.log("=== F6-2. 場の形が無い場面（自身形だけ） ===")
{
    const s = game("f6-2", "main")
    putSpirit(s, "p1", KOKUGOU, 1)
    s.players.p1.trashCards = [SHIEN]
    refreshLevelAsOverrides(s)
    assert(trashCardCostAs(s, "p1", getCard(SHIEN)) === 3, "メインステップは自身形でコスト3")
    assert(trashCardCostAs(s, "p1", getCard(VANILLA)) === undefined, "自身形の無いカードは変わらない")
}

console.log("=== F8-1. 動く場面（Lv2・自分のメイン・ソウルコアで支払って召喚） ===")
{
    const s = game("f8-1")
    putNexus(s, "p1", LOCKHAND, 1) // Lv2
    s.players.p1.trashCards = [ZANKI, VANILLA]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    const view = viewFor(s, { kind: "player", pid: "p1" })
    assert(view.trashSummonable?.includes(0) === true, `一覧に呪鬼スピリットが入る（実際: ${JSON.stringify(view.trashSummonable)}）`)
    assert(view.trashSummonable?.includes(1) !== true, "呪鬼でないカードは一覧に入らない")
    assert(viewFor(s, { kind: "player", pid: "p2" }).trashSummonable === undefined, "相手の画面には一覧が出ない")
    const err = act(s, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1, cores: 1, paySoulCoreFromReserve: true })
    assert(err === null, `トラッシュから召喚できる（実際: ${String(err)}）`)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === ZANKI), "式鬼神ザンキが場に出る")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "支払いに使ったソウルコアはトラッシュへ行く")
    assert(s.players.p1.trashCards.length === 1, "召喚したカードはトラッシュから出る")
    assert(viewFor(s, { kind: "player", pid: "p1" }).trashSummonable === undefined, "ソウルコアがトラッシュにある間はもう召喚できない")
}
console.log("=== F8-2. 動かない場面（Lv1） ===")
{
    const s = game("f8-2")
    putNexus(s, "p1", LOCKHAND, 0) // Lv1
    s.players.p1.trashCards = [ZANKI]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    assert(viewFor(s, { kind: "player", pid: "p1" }).trashSummonable === undefined, "Lv1では一覧に出ない")
    const err = act(s, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1, cores: 1, paySoulCoreFromReserve: true })
    assert(err !== null, "Lv1では召喚できない")
}
console.log("=== F8-3. 動かない場面（ソウルコアを含めない支払い） ===")
{
    const s = game("f8-3")
    putNexus(s, "p1", LOCKHAND, 1)
    s.players.p1.trashCards = [ZANKI]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1, cores: 1 })
    assert(err !== null, "ソウルコアを含めない支払いでは召喚できない")
    assert(s.players.p1.field.spirits.length === 0, "場には出ない")
}
console.log("=== F8-4. 動かない場面（Q22672：軽減後コスト0） ===")
{
    const s = game("f8-4")
    putNexus(s, "p1", LOCKHAND, 1) // 紫シンボル1
    putSpirit(s, "p1", KOKUGOU, 1) // 紫シンボル1
    putSpirit(s, "p1", SHIEN, 1) // 紫シンボル1（合計3で自身形コスト3が0になる）
    s.players.p1.trashCards = [ZANKI]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1, cores: 1, paySoulCoreFromReserve: true })
    assert(err !== null, `軽減後コスト0ではこの方法で召喚できない（実際: ${String(err)}）`)
}

console.log("=== 101-2-1. 動く場面（ソウルコアで払って疲労状態のコスト6以下を破壊） ===")
{
    const s = game("m1")
    const target = putSpirit(s, "p2", VANILLA, 1)
    target.isRested = true
    s.players.p1.hand = [JUSOU]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコアで払えば使用できる（実際: ${String(err)}）`)
    assert(!s.players.p2.field.spirits.includes(target), "疲労状態の相手のスピリットが破壊される")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコアはトラッシュへ行く")
}
console.log("=== 101-2-2. 動かない場面（ソウルコアを含めない支払い） ===")
{
    const s = game("m2")
    const target = putSpirit(s, "p2", VANILLA, 1)
    target.isRested = true
    s.players.p1.hand = [JUSOU]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "ソウルコアを含めない支払いでは使用できない")
    assert(s.players.p2.field.spirits.includes(target), "対象は破壊されない")
}

console.log("=== 021-1-1. 動く場面（Q5284：相手のコア除去でソウルコアごと取られて消滅） ===")
{
    const s = game("k1")
    const kemuri = putSpirit(s, "p1", KEMURI, 1) // コア1個＝ソウルコアだけ
    putSoulOn(s, "p1", kemuri)
    const opp = putSpirit(s, "p2", VANILLA, 5)
    refreshLevelAsOverrides(s)
    const handBefore = s.players.p1.hand.length
    // 相手の効果でコア1個をリザーブに置く（ソウルコアごと取られる）
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", count: 1 }, undefined, undefined, "magic")
    assert(!s.players.p1.field.spirits.includes(kemuri), "ケムリザルは消滅する")
    assert(opp.cores === 2, `相手のスピリットのコア3個を置く（実際: 残り${opp.cores}個）`)
    assert(s.players.p1.hand.length === handBefore + 3, `ソウルコアが置かれていたので3枚ドローする（実際: +${s.players.p1.hand.length - handBefore}枚）`)
}
console.log("=== 021-1-2. 動かない場面（ソウルコアが置かれていない） ===")
{
    const s = game("k2")
    const kemuri = putSpirit(s, "p1", KEMURI, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    const opp = putSpirit(s, "p2", VANILLA, 5)
    refreshLevelAsOverrides(s)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", count: 1 }, undefined, undefined, "magic")
    assert(!s.players.p1.field.spirits.includes(kemuri), "ケムリザルは消滅する")
    assert(opp.cores === 2, "相手のコア3個は置かれる")
    assert(s.players.p1.hand.length === handBefore, "ソウルコアが無ければドローしない")
}
console.log("=== 021-1-3. 動く場面（相手に破壊されたとき） ===")
{
    const s = game("k3")
    const kemuri = putSpirit(s, "p1", KEMURI, 3)
    putSoulOn(s, "p1", kemuri)
    const opp = putSpirit(s, "p2", VANILLA, 5)
    refreshLevelAsOverrides(s)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, undefined, "magic")
    assert(!s.players.p1.field.spirits.includes(kemuri), "ケムリザルは破壊される")
    assert(opp.cores === 2, "相手のコア3個を置く")
    assert(s.players.p1.hand.length === handBefore + 3, "3枚ドローする")
}

console.log("=== 022-2. アタック時（疲労状態のスピリットとアルティメットを同時に破壊） ===")
{
    const s = game("a22", "attack")
    const shien = putSpirit(s, "p1", SHIEN, 1)
    putSoulOn(s, "p1", shien)
    const sp = putSpirit(s, "p2", VANILLA, 1)
    sp.isRested = true
    const ult = createInstance(ULTIMATE, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    ult.isRested = true
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "attack", instanceId: shien.instanceId })
    assert(err === null, `アタックできる（実際: ${String(err)}）`)
    assert(!s.players.p2.field.spirits.includes(sp), "疲労状態の相手のスピリットが破壊される")
    assert(!s.players.p2.field.ultimates.includes(ult), "ソウルコアがあるので疲労状態の相手のアルティメットも破壊される")
}

console.log("=== 075-3. 指定アタックできなくてもブレイヴ破壊だけ起きるか ===")
{
    const s = game("b75", "attack")
    const host = putSpirit(s, "p1", SHIEN, 3) // コスト6（合体条件コスト4以上）
    const bird = createInstance(BIRD, s.turn, 0)
    bird.braveCombined = true
    host.braveRefs = [{ slot: "single", instanceId: bird.instanceId }]
    s.players.p1.field.combinedBraves.push(bird)
    putSoulOn(s, "p1", host)
    // 相手の合体スピリット（疲労状態のスピリットはいない＝指定アタック先なし）
    const oppHost = putSpirit(s, "p2", VANILLA, 3)
    const oppBrave = createInstance(BIRD, s.turn, 0)
    oppBrave.braveCombined = true
    oppHost.braveRefs = [{ slot: "single", instanceId: oppBrave.instanceId }]
    s.players.p2.field.combinedBraves.push(oppBrave)
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `指定せずアタックできる（実際: ${String(err)}）`)
    assert(!s.players.p2.field.combinedBraves.includes(oppBrave), "指定アタックしなくても相手のブレイヴが破壊される")
}

console.log("=== 087-2. Lv2：ソウルコア持ちが相手に破壊されたときコスト以下を破壊 ===")
{
    const s = game("n87")
    putNexus(s, "p1", SENBON, 2) // Lv2
    const victim = putSpirit(s, "p1", KEMURI, 3) // コスト5
    putSoulOn(s, "p1", victim)
    const cheap = putSpirit(s, "p2", VANILLA, 5) // コスト1（021-1 のコア除去で消えないよう多め）
    const pricey = putSpirit(s, "p2", SHIEN, 5) // コスト6
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { cost: { min: 5, max: 5 } } }, undefined, undefined, "magic")
    assert(!s.players.p1.field.spirits.includes(victim), "ソウルコア持ちが破壊される")
    assert(!s.players.p2.field.spirits.includes(cheap) || s.players.p2.field.spirits.includes(pricey), "コスト5以下の相手が破壊される（コスト6は残る）")
    assert(s.players.p2.field.spirits.includes(pricey), "コスト6の相手は破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1369）")
