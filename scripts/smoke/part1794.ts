// smoke パート1794（BS39 u06：BS39-011・013・014・061・068 と F8・F9・F10）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolMarks } from "../../shared/rules/symbols"
import { attachBrave } from "../../server/src/logic/brave"

const C011 = "BS39-011" // 乙の整備士インフィニスネーク（紫・スピリット・コスト3）
const C013 = "BS39-013" // エグゼシード・リバース（紫・スピリット・コスト5・神皇）
const C014 = "BS39-014" // 黒壬龍オブシディアン・ドラゴン（紫・スピリット・コスト6）
const C061 = "BS39-061" // 神皇祀る霊廟（紫・ネクサス・コスト3）
const C068 = "BS39-068" // デッドリィアッシュ（紫・マジック・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・非神皇）
const JINOU = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・コスト7・神皇・十二神皇）
const ULT = "BS25-052" // アルティメット・ジークヴルム（赤・コスト6・アルティメット）
const BRAVE_SYM = "BS35-067" // 武龍魔神（赤・ブレイヴ・シンボル赤）
const BRAVE_PLAIN = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・合体条件コスト3以上）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C011).name === "乙の整備士インフィニスネーク" && getCard(C011).type === "spirit", "C011")
    assert(getCard(C013).name === "エグゼシード・リバース" && getCard(C013).type === "spirit", "C013")
    assert(getCard(C014).name === "黒壬龍オブシディアン・ドラゴン" && getCard(C014).type === "spirit", "C014")
    assert(getCard(C061).name === "神皇祀る霊廟" && getCard(C061).type === "nexus", "C061")
    assert(getCard(C068).name === "デッドリィアッシュ" && getCard(C068).type === "magic", "C068")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(JINOU).name === "酉の十二神皇ゲイル・フェニックス" && getCard(JINOU).family.includes("神皇"), "JINOU")
    assert(getCard(ULT).type === "ultimate", "ULT")
    assert(getCard(BRAVE_SYM).type === "brave", "BRAVE_SYM")
    assert(getCard(BRAVE_PLAIN).type === "brave", "BRAVE_PLAIN")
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 3, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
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

console.log("=== 1. BS39-011 相手による破壊で疲労状態の相手スピリットを破壊 ===")
{
    const s = game("c011-destroy")
    const me = putSpirit(s, "p1", C011, 1)
    const oppRested = putSpirit(s, "p2", VANILLA, 1, true)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "疲労状態の相手スピリットが破壊される")
}

console.log("=== 2. BS39-011 自分による破壊では誘発しない ===")
{
    const s = game("c011-own-destroy")
    const me = putSpirit(s, "p1", C011, 1)
    const oppRested = putSpirit(s, "p2", VANILLA, 1, true)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "自分の破壊では誘発しない")
}

console.log("=== 3. BS39-013 アタック時：十二神皇破棄で相手コア2個をリザーブへ ===")
{
    const s = game("c013-attack-hit")
    const me = putSpirit(s, "p1", C013, 2)
    const opp = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.deck = [JINOU, VANILLA, VANILLA, ...s.players.p1.deck]
    const beforeReserve = s.players.p2.reserve
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(opp.cores === 1, `十二神皇破棄で相手スピリットのコアが2個減る（実際: ${opp.cores}）`)
    assert(s.players.p2.reserve === beforeReserve + 2, "リザーブが2個増える")
}

console.log("=== 4. BS39-013 アタック時：十二神皇無しではコア移動しない ===")
{
    const s = game("c013-attack-miss")
    const me = putSpirit(s, "p1", C013, 2)
    const opp = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(opp.cores === 3, "十二神皇が破棄されなければコアは減らない")
}

console.log("=== 5. BS39-014 召喚時：神皇の数だけ相手コアをトラッシュへ ===")
{
    const s = game("c014-summon")
    const me = putSpirit(s, "p1", C014, 1)
    putSpirit(s, "p1", C013, 1)
    putSpirit(s, "p1", JINOU, 1)
    const opp = putSpirit(s, "p2", VANILLA, 3)
    const beforeTrash = s.players.p2.trashCores
    fireSummonTrigger(s, "p1", me)
    assert(opp.cores === 1, `神皇2体分でコア2個減る（実際: ${opp.cores}）`)
    assert(s.players.p2.trashCores === beforeTrash + 2, "トラッシュのコアが2個増える")
}

console.log("=== 6. BS39-014 【合体時】F8 addToSelf："symbols"：破壊した合体スピリットのシンボルを追加（BPは増えない） ===")
{
    const s = game("c014-f8-hit")
    const me = putSpirit(s, "p1", C014, 3)
    const myBrave = createInstance(BRAVE_PLAIN, s.turn, 0)
    s.players.p1.field.spirits.push(myBrave)
    attachBrave(s, "p1", me, myBrave)

    const opp = putSpirit(s, "p2", C013, 1, true)
    const oppBrave = createInstance(BRAVE_SYM, s.turn, 0)
    s.players.p2.field.spirits.push(oppBrave)
    attachBrave(s, "p2", opp, oppBrave)

    const bpBefore = effectiveBp(s, "p1", me)
    const symBefore = instanceSymbolMarks(me).length
    const oppSymCount = instanceSymbolMarks(opp).length
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "疲労状態の相手合体スピリットが破壊される")
    assert(effectiveBp(s, "p1", me) === bpBefore, `BPは増えない（前:${bpBefore} 後:${effectiveBp(s, "p1", me)}）`)
    assert(instanceSymbolMarks(me).length === symBefore + oppSymCount, `シンボルが${oppSymCount}個追加される（前:${symBefore} 後:${instanceSymbolMarks(me).length}）`)
}

console.log("=== 7. BS39-014 F8 動かない：破壊対象がいない／回復状態しかいない場合はシンボル追加なし ===")
{
    const s = game("c014-f8-miss")
    const me = putSpirit(s, "p1", C014, 3)
    const myBrave = createInstance(BRAVE_PLAIN, s.turn, 0)
    s.players.p1.field.spirits.push(myBrave)
    attachBrave(s, "p1", me, myBrave)

    putSpirit(s, "p2", VANILLA, 1, false)
    const symBefore = instanceSymbolMarks(me).length
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(instanceSymbolMarks(me).length === symBefore, "破壊対象がいなければシンボルは増えない")
}

console.log("=== 8. BS39-061 F9 reductionAlsoColor.familyFilter：Lv2で神皇スピリットを紫軽減できる ===")
{
    const s = game("c061-f9-hit")
    putNexus(s, "p1", C061, 1) // Lv2（紫シンボル1）
    putSpirit(s, "p1", C011, 1) // 紫シンボル1
    const baseCost = getCard(JINOU).cost
    const effCost = effectiveCost(s, "p1", getCard(JINOU))
    // 神皇（緑軽減4）は、C061＋C011の紫シンボル2つで2軽減される
    assert(effCost === baseCost - 2, `Lv2では神皇の緑軽減を紫シンボル2つで軽減できる（期待:${baseCost - 2} 実際:${effCost}）`)
}

console.log("=== 9. BS39-061 F9 動かない：Lv1／非神皇スピリットでは紫軽減できない ===")
{
    const s = game("c061-f9-miss")
    putNexus(s, "p1", C061, 0) // Lv1
    putSpirit(s, "p1", C011, 1) // 紫シンボル1
    const baseCost = getCard(JINOU).cost
    assert(effectiveCost(s, "p1", getCard(JINOU)) === baseCost, "Lv1では紫軽減できない")

    // Lv2 にしても非神皇は紫軽減できない（赤軽減1の BS01-002 を確認）
    s.players.p1.field.nexuses[0]!.cores = 1
    refreshLevelAsOverrides(s)
    const vanillaCost = getCard(VANILLA).cost
    assert(effectiveCost(s, "p1", getCard(VANILLA)) === vanillaCost, "非神皇スピリットは紫軽減できない")
}

console.log("=== 10. BS39-068 F10 remainRestedIfFilter：神皇スピリットを疲労状態で残す ===")
{
    const s = game("c068-f10-hit")
    const myJinou = putSpirit(s, "p1", C013, 1, false)
    const oppSp = putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p1.hand.push(C068)
    s.phase = "main"
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "相手のスピリットが破壊される")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === myJinou.instanceId), "自分の神皇スピリットはフィールドに残る")
    assert(myJinou.isRested === true, "疲労状態で残る")
}

console.log("=== 11. BS39-068 F10 動かない：非神皇スピリットは破壊されてトラッシュへ行く ===")
{
    const s = game("c068-f10-miss")
    const myNon = putSpirit(s, "p1", VANILLA, 1, false)
    const oppSp = putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p1.hand.push(C068)
    s.phase = "main"
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "相手のスピリットが破壊される")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === myNon.instanceId), "非神皇スピリットはフィールドに残らない")
}

console.log("=== 12. BS39-061 相手のメインステップ：合体した相手スピリットを疲労させる ===")
{
    const s = game("c061-combine")
    putNexus(s, "p1", C061, 0)
    const opp = putSpirit(s, "p2", C013, 1, false)
    const oppBrave = createInstance(BRAVE_PLAIN, s.turn, 0)
    s.players.p2.field.spirits.push(oppBrave)
    s.turnPlayer = "p2"
    s.phase = "main"
    attachBrave(s, "p2", opp, oppBrave)
    assert(opp.isRested === true, "相手のメインステップに合体した相手スピリットが疲労する")
}

console.log("すべてのチェックに合格しました 🎉（part1794）")
