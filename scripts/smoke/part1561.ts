// smoke パート1561（#1523 PR2：貸与された誘発の条件判定 C-7 と、entryActive の selfHasSoulCore 待機中判定 #1532）
// 貸与：フィンヴェール（BS23-031 Lv3）がブレイヴの『合体アタック時』効果を武装コスト5以上の
// 合体していない自分のスピリットに与える。貸される P031-e2 は「自分のターンの最初のアタックのとき、
// このスピリットは回復する」なので、最初のアタックでは回復し、2回目のアタックでは回復しない。
// entryActive：ヤイバード（BS31-002）『破壊時』このスピリットに[ソウルコア]が置かれているとき、
// BP6000以下の相手のスピリット/アルティメット1体を破壊する。ソウルコアを置いたまま破壊されて発揮するか。
import { act, assert, createGame, createInstance, destroySpirit, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attack, board, closeFlash, combine, put, toAttackStep } from "./bs23b2"

const FINVEL = "BS23-031" // 大空の剣聖フィンヴェール（白・コスト4・剣使/武装）
const ITTOU = "P031" // 飛甲虫イットウカブト（緑ブレイヴ・コスト4・殻虫。合体条件コスト4以上）
const WINGAL = "BS02-046" // ウィンガル（白・コスト6・武装・Lv1 BP5000）
const YAIBIRD = "BS31-002" // ヤイバード（赤・コスト2・皇獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FINVEL).name === "大空の剣聖フィンヴェール" && getCard(FINVEL).type === "spirit", "FINVELは大空の剣聖フィンヴェール")
    assert(getCard(ITTOU).name === "飛甲虫イットウカブト" && getCard(ITTOU).type === "brave", "ITTOUは飛甲虫イットウカブト（ブレイヴ）")
    assert(getCard(WINGAL).name === "ウィンガル" && getCard(WINGAL).cost === 6 && getCard(WINGAL).family.includes("武装"), "WINGALは武装コスト6のウィンガル")
    assert(getCard(YAIBIRD).name === "ヤイバード" && getCard(YAIBIRD).type === "spirit", "YAIBIRDはヤイバード")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLAは効果なしのロクケラトプス")
    const lent = getCard(ITTOU).effects.find((e) => e.id === "P031-e2")
    assert(lent?.kind === "triggered" && typeof lent.condition === "object" && "firstAttackOfTurn" in lent.condition, "P031-e2はfirstAttackOfTurn条件の誘発")
    const destroy = getCard(YAIBIRD).effects.find((e) => e.id === "BS31-002-e1")
    assert(destroy?.kind === "triggered" && destroy.trigger === "onDestroy" && typeof destroy.condition === "object" && "selfHasSoulCore" in destroy.condition, "BS31-002-e1はselfHasSoulCore条件の破壊時誘発")
}

console.log("=== 1. 貸与で条件が効く：最初のアタックでは回復する ===")
{
    const s = board("1561-lend-first")
    const f = put(s, "p1", FINVEL, 4)
    combine(s, "p1", f, ITTOU)
    const a = put(s, "p1", WINGAL, 1)
    toAttackStep(s, "p1")
    assert(attack(s, "p1", a) === null, "ウィンガルがアタックできる")
    assert(a.isRested === false, "最初のアタックなので貸された効果で回復する")
}

console.log("=== 2. 貸与で条件が効かない：2回目のアタックでは回復しない（C-7） ===")
{
    const s = board("1561-lend-second")
    const f = put(s, "p1", FINVEL, 4)
    combine(s, "p1", f, ITTOU)
    const first = put(s, "p1", VANILLA, 1)
    const a = put(s, "p1", WINGAL, 1)
    toAttackStep(s, "p1")
    assert(attack(s, "p1", first) === null, "ロクケラトプスが最初のアタックをする")
    closeFlash(s)
    assert(act(s, "p2", { type: "takeLife" }) === null, "相手がライフを受ける")
    assert(attack(s, "p1", a) === null, "ウィンガルが2回目のアタックをする")
    assert(a.isRested === true, "最初のアタックではないので貸された効果は発揮せず疲労したまま")
}

function soulGame(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSoul(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 3. entryActive：ソウルコアを置いたまま破壊されたヤイバードの『破壊時』が発揮する ===")
{
    const s = soulGame("1561-soul-destroy")
    const me = putSoul(s, "p1", YAIBIRD, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    me.soulCoreOn = true
    const opp = putSoul(s, "p2", VANILLA, 1)
    destroySpirit(s, "p1", me.instanceId)
    assert(!s.players.p2.field.spirits.includes(opp), "BP6000以下の相手スピリットが破壊される")
}

console.log("=== 4. entryActive：ソウルコアが無ければ発揮しない ===")
{
    const s = soulGame("1561-nosoul-destroy")
    const me = putSoul(s, "p1", YAIBIRD, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    const opp = putSoul(s, "p2", VANILLA, 1)
    destroySpirit(s, "p1", me.instanceId)
    assert(s.players.p2.field.spirits.includes(opp), "ソウルコアが無いので相手スピリットは残る")
}

console.log("すべてのチェックに合格しました 🎉（part1561）")
