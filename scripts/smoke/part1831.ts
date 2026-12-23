// smoke パート1831（BSC26 u05：F6 ネクサス破壊の recordDestroyedLevel と 8枚の発火・挙動確認）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    draw,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instColors } from "../../shared/rules"

const BATTRA = "BSC26-031" // 破壊の魔獣バトラ（緑/赤・コスト4）
const KAIJU_APPEAR = "BSC26-044" // 怪獣王出現（赤/緑・ネクサス・コスト5）
const MOGERA = "BSC26-032" // ロボット怪獣モゲラ（白・コスト1・バニラ）
const GARUGARU = "BSC26-033" // ガルガル（白・コスト2）
const MECHAGODZILLA = "BSC26-034" // サイボーグ怪獣メカゴジラ（白・コスト3）
const MASER = "BSC26-035" // 92式メーサー戦車（白・コスト3）
const NISE_GODZILLA = "BSC26-036" // にせゴジラ（白・コスト3）
const SUPER_X2 = "BSC26-037" // スーパーXII（白・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・Lv1:0コア / Lv2:2コア）
const NIYORD = "BS11-027" // 海戦機ニヨルド（白・Lv2:2コア、自ネクサス1つだけの間破壊されない）
const LITTLE_GODZILLA = "BSC19-005" // リトルゴジラ（赤・コスト3）
const KIRYU = "BSC19-037" // 3式機龍（白・コスト6・Lv1 BP5000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BATTRA).name === "破壊の魔獣バトラ" && getCard(BATTRA).type === "spirit", "BSC26-031")
    assert(getCard(KAIJU_APPEAR).name === "怪獣王出現" && getCard(KAIJU_APPEAR).type === "nexus", "BSC26-044")
    assert(getCard(MOGERA).name === "ロボット怪獣モゲラ" && getCard(MOGERA).effects.length === 0, "BSC26-032")
    assert(getCard(GARUGARU).name === "ガルガル" && getCard(GARUGARU).type === "spirit", "BSC26-033")
    assert(getCard(MECHAGODZILLA).name === "サイボーグ怪獣メカゴジラ" && getCard(MECHAGODZILLA).type === "spirit", "BSC26-034")
    assert(getCard(MASER).name === "92式メーサー戦車" && getCard(MASER).cost === 3, "BSC26-035")
    assert(getCard(NISE_GODZILLA).name === "にせゴジラ" && getCard(NISE_GODZILLA).type === "spirit", "BSC26-036")
    assert(getCard(SUPER_X2).name === "スーパーXII" && getCard(SUPER_X2).type === "spirit", "BSC26-037")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "BS01-098")
    assert(getCard(NIYORD).name === "海戦機ニヨルド" && getCard(NIYORD).type === "spirit", "BS11-027")
    assert(getCard(LITTLE_GODZILLA).name === "リトルゴジラ" && getCard(LITTLE_GODZILLA).type === "spirit", "BSC19-005")
    assert(getCard(KIRYU).name === "3式機龍" && getCard(KIRYU).type === "spirit", "BSC19-037")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F6: BSC26-031 ネクサス破壊で破壊直前のLvと同じ数のコアを置く ===")
{
    // 動く場面1: Lv2ネクサス破壊 → +2コア、かつ[バトラ]扱い・Lv2のBP5000以下破壊も確認
    const s = game("f6-lv2")
    const battra = put(s, "p1", BATTRA, 3) // Lv2
    const oppNex = putNexus(s, "p2", NEXUS, 2) // Lv2 (2コア)
    const oppSp = put(s, "p2", VANILLA, 1) // BP1000
    assert(battra.namesAsContinuous?.includes("バトラ") === true, "BSC26-031-e1: [バトラ]としても扱う")
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: battra.instanceId })
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "相手ネクサスが破壊される")
    assert(battra.cores === 5, `Lv2ネクサス破壊でボイドから2コア置かれる（実際 ${battra.cores}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "BSC26-031-e3: Lv2アタック時でBP5000以下を破壊")
}
{
    // 動く場面2: Lv1ネクサス破壊 → +1コア
    const s = game("f6-lv1")
    const battra = put(s, "p1", BATTRA, 1) // Lv1
    const oppNex = putNexus(s, "p2", NEXUS, 0) // Lv1 (0コア)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: battra.instanceId })
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "Lv1ネクサスが破壊される")
    assert(battra.cores === 2, `Lv1ネクサス破壊でボイドから1コア置かれる（実際 ${battra.cores}）`)
}
{
    // 動く場面3（対話あり）: ネクサス2つ（Lv1・Lv2）からLv2を選んで破壊 → +2コア
    const s = game("f6-interactive", true)
    const battra = put(s, "p1", BATTRA, 1) // Lv1
    const nex1 = putNexus(s, "p2", NEXUS, 0) // Lv1
    const nex2 = putNexus(s, "p2", NEXUS, 2) // Lv2
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: battra.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "対話ありで破壊するネクサス選択待ちになる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: nex2.instanceId })
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === nex2.instanceId), "選んだLv2ネクサスが破壊される")
    assert(s.players.p2.field.nexuses.some((n) => n.instanceId === nex1.instanceId), "選ばなかったLv1ネクサスは残る")
    assert(battra.cores === 3, `選んだLv2ネクサス分の2コアが置かれる（実際 ${battra.cores}）`)
}
{
    // 動かない場面1: ネクサスが破壊耐性で破壊されなかった → 0コア
    const s = game("f6-indestructible")
    const battra = put(s, "p1", BATTRA, 1) // Lv1
    const oppNex = putNexus(s, "p2", NEXUS, 2) // Lv2
    put(s, "p2", NIYORD, 2) // Lv2: 自ネクサス1つだけの間破壊されない
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: battra.instanceId })
    assert(s.players.p2.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "破壊耐性でネクサスは残る")
    assert(battra.cores === 1, `破壊できなかったときは0コア（実際 ${battra.cores}）`)
}
{
    // 動かない場面2: 相手ネクサスが無い → 0コア
    const s = game("f6-no-nexus")
    const battra = put(s, "p1", BATTRA, 1) // Lv1
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: battra.instanceId })
    assert(battra.cores === 1, `相手ネクサスが無いときは0コア（実際 ${battra.cores}）`)
}

console.log("=== 2. BSC26-044 怪獣王出現 ===")
{
    const s = game("044-all")
    putNexus(s, "p1", KAIJU_APPEAR, 1) // Lv2
    const godzilla = put(s, "p1", LITTLE_GODZILLA, 1)
    godzilla.isRested = true
    draw(s, "p2", 1)
    assert(!godzilla.isRested, "BSC26-044-e1: 相手がドローすると「ゴジラ」スピリット1体が回復する")
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, "相手手札戻し")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === godzilla.instanceId), "BSC26-044-e2: 相手効果で手札に戻らない")
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1 }, "相手デッキ戻し")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === godzilla.instanceId), "BSC26-044-e2: 相手効果でデッキに戻らない")
}

console.log("=== 3. BSC26-033 ガルガル ===")
{
    const s = game("033-all")
    const garu = put(s, "p1", GARUGARU, 3) // Lv2
    assert(instColors(garu).includes("red") && instColors(garu).includes("white"), "BSC26-033-e2: Lv2で赤としても扱う")
    s.players.p1.deck = [VANILLA, GARUGARU, VANILLA, VANILLA, VANILLA, VANILLA]
    destroySpirit(s, "p1", garu.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GARUGARU), "BSC26-033-e1: 破壊時5枚オープンでガルガルを無償召喚")
    assert(s.players.p1.trashCards.length >= 4, "BSC26-033-e1: 残ったカードは破棄される")
}

console.log("=== 4. BSC26-034 サイボーグ怪獣メカゴジラ ===")
{
    const s = game("034-all")
    const mecha = put(s, "p1", MECHAGODZILLA, 3) // Lv2
    s.players.p1.soulCore = { zone: "instance", instanceId: mecha.instanceId }
    const kiryu = put(s, "p1", KIRYU, 1) // Lv1 BP5000
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", mecha) === 10000, `BSC26-034-e2: メカゴジラBP+5000（実際 ${effectiveBp(s, "p1", mecha)}）`)
    assert(effectiveBp(s, "p1", kiryu) === 10000, `BSC26-034-e2: 3式機龍BP+5000（実際 ${effectiveBp(s, "p1", kiryu)}）`)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(timedHas(s, oppSp, "mustAttack"), "BSC26-034-e1: 相手アタックステップ開始時に相手スピリットに強制アタック付与")
}

console.log("=== 5. BSC26-035 92式メーサー戦車 ===")
{
    const s = game("035-all")
    const maser = put(s, "p1", MASER, 1) // コスト3
    const oppLow = put(s, "p2", VANILLA, 1) // コスト1
    const oppHigh = put(s, "p2", KIRYU, 1) // コスト6
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: maser.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "BSC26-035-e1: コスト以下の相手スピリットを手札に戻す")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "コスト超過の相手スピリットは戻らない")
}

console.log("=== 6. BSC26-036 にせゴジラ ===")
{
    // 破壊時
    const s = game("036-destroy")
    const nise = put(s, "p1", NISE_GODZILLA, 1)
    assert(nise.namesAsContinuous?.includes("メカゴジラ") === true, "BSC26-036-e1: [メカゴジラ]としても扱う")
    s.players.p1.deck = [VANILLA, KIRYU, VANILLA, VANILLA]
    destroySpirit(s, "p1", nise.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(KIRYU), "BSC26-036-e2: 相手による破壊時で3式機龍を手札に加える")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "残った2枚は破棄される")
}
{
    // 消滅時
    const s = game("036-vanish")
    const nise = put(s, "p1", NISE_GODZILLA, 1)
    s.players.p1.deck = [VANILLA, MECHAGODZILLA, VANILLA, VANILLA]
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 1 }, "相手コア除去", ["purple"], "magic")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === nise.instanceId), "にせゴジラが消滅する")
    assert(s.players.p1.hand.includes(MECHAGODZILLA), "BSC26-036-e3: 相手による消滅時でメカゴジラを手札に加える")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "残った2枚は破棄される")
}

console.log("=== 7. BSC26-037 スーパーXII ===")
{
    // 超装甲：赤/紫 + バースト破棄→バウンス（動く）
    const s = game("037-hit")
    const sx2 = put(s, "p1", SUPER_X2, 2) // Lv2
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, "相手赤破壊", ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === sx2.instanceId), "BSC26-037-e1: 超装甲：赤で破壊されない")
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 2 }, "相手紫アルティメット除去", ["purple"], "ultimate")
    assert(sx2.cores === 2, "BSC26-037-e1: 超装甲：紫でアルティメットの効果も受けない")
    placeBurst(s, "p2", VANILLA)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: sx2.instanceId })
    assert(s.players.p2.burst === null, "BSC26-037-e2: 相手バーストを破棄する")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "BSC26-037-e2: そうしたとき相手スピリット1体を手札に戻す")
}
{
    // バースト無し → 手札に戻さない（動かない）
    const s = game("037-miss")
    const sx2 = put(s, "p1", SUPER_X2, 2) // Lv2
    const oppSp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: sx2.instanceId })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手バーストが無いときは手札に戻さない")
}

console.log("すべてのチェックに合格しました 🎉（part1831）")
