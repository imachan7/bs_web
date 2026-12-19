// smoke パート1605（PB16-DD01 光魔神：imajinPartnerBp・symbolAddFromOwn・doubleDrive。docs/design/STAGE4_KEYWORDS.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolColors, instanceSymbolCount } from "../../shared/rules"

const KOMA = "PB16-DD01" // 光魔神（ブレイヴ・コスト12・6色・左右合体条件：コスト5以上）
const RED_GOD = "BS37-X01" // 寅の十二神皇リボル・ティーガ（赤・コスト7・神皇・Lv1 BP10000）
const PURPLE_GOD = "BS36-X02" // 辰の十二神皇ウロヴォリアス（紫・コスト7・神皇・Lv1 BP11000）
const GREEN_GOD = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・コスト7・神皇・Lv1 BP10000）
const NON_GOD = "BS39-RV022" // 巨人猟兵オライオン（青・コスト7・十冠／非神皇・Lv1 BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KOMA).name === "光魔神" && getCard(KOMA).type === "brave" && getCard(KOMA).cost === 12, "KOMAは光魔神")
    assert(getCard(RED_GOD).name === "寅の十二神皇リボル・ティーガ" && getCard(RED_GOD).colors.includes("red"), "RED_GODはリボル・ティーガ")
    assert(getCard(PURPLE_GOD).name === "辰の十二神皇ウロヴォリアス" && getCard(PURPLE_GOD).colors.includes("purple"), "PURPLE_GODはウロヴォリアス")
    assert(getCard(GREEN_GOD).name === "酉の十二神皇ゲイル・フェニックス" && getCard(GREEN_GOD).colors.includes("green"), "GREEN_GODはゲイル・フェニックス")
    assert(getCard(NON_GOD).name === "巨人猟兵オライオン" && !getCard(NON_GOD).family.includes("神皇"), "NON_GODは非神皇")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 10 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 10 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineImajin(s: GameState, pid: PlayerId, left: ReturnType<typeof createInstance>, right: ReturnType<typeof createInstance>): ReturnType<typeof createInstance> {
    const brave = createInstance(KOMA, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    left.braveRefs = [{ instanceId: brave.instanceId, slot: "left" }]
    right.braveRefs = [{ instanceId: brave.instanceId, slot: "right" }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. 【ダブルドライブ】成立：左右に神皇が合体してアタック（BP合計＋自神皇すべてのシンボル獲得） ===")
{
    const s = game("dd-hit")
    const left = putSpirit(s, "p1", RED_GOD, 1) // Lv1 BP10000 + 合体6000 = 16000, 赤1
    const right = putSpirit(s, "p1", PURPLE_GOD, 1) // Lv1 BP11000 + 合体6000 = 17000, 紫1
    putSpirit(s, "p1", GREEN_GOD, 1) // 場の別神皇（緑1）
    putSpirit(s, "p1", NON_GOD, 1) // 非神皇（青1：数えない）
    combineImajin(s, "p1", left, right)

    assert(spiritHasKeyword(s, "p1", left, "doubleDrive"), "左合体スピリットは【ダブルドライブ】を持つ")
    assert(effectiveBp(s, "p1", left) === 16000, `アタック前の左BPは16000（実測: ${effectiveBp(s, "p1", left)}）`)
    assert(effectiveBp(s, "p1", right) === 17000, `アタック前の右BPは17000（実測: ${effectiveBp(s, "p1", right)}）`)

    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: left.instanceId })
    assert(err === null, `アタック宣言成功: ${err ?? ""}`)

    // 左右合体スピリットのBP合計（16000 + 17000 = 33000）
    assert(effectiveBp(s, "p1", left) === 33000, `アタック中の左BPは33000（実測: ${effectiveBp(s, "p1", left)}）`)

    // 自場の神皇3体（赤・紫・緑）のシンボルをすべて得る（元の赤1＋赤1・紫1・緑1＝計4、青は含まない）
    const colors = instanceSymbolColors(left)
    const count = instanceSymbolCount(left)
    assert(count === 4, `シンボル合計は4つ（実測: ${count}, colors=${colors.join(",")}）`)
    assert(colors.filter((c) => c === "red").length === 2, `赤シンボルが2つ（実測: ${colors.join(",")}）`)
    assert(colors.filter((c) => c === "purple").length === 1, `紫シンボルが1つ（実測: ${colors.join(",")}）`)
    assert(colors.filter((c) => c === "green").length === 1, `緑シンボルが1つ（実測: ${colors.join(",")}）`)
    assert(!colors.includes("blue"), `非神皇の青シンボルは含まない（実測: ${colors.join(",")}）`)

    // バトル終了後はBP・シンボルともに元に戻る
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 1, `相手ライフが4減って1になる（実測: ${s.players.p2.life}）`)
    assert(effectiveBp(s, "p1", left) === 16000, `バトル終了後の左BPは16000に戻る（実測: ${effectiveBp(s, "p1", left)}）`)
    assert(instanceSymbolCount(left) === 1, `バトル終了後のシンボルは1つに戻る（実測: ${instanceSymbolCount(left)}）`)
}

console.log("=== 2. 【ダブルドライブ】不発：片方が神皇でないときはBP合計もシンボル獲得も起きない ===")
{
    const s = game("dd-miss")
    const left = putSpirit(s, "p1", RED_GOD, 1) // Lv1 BP10000 + 合体6000 = 16000
    const right = putSpirit(s, "p1", NON_GOD, 1) // 非神皇
    combineImajin(s, "p1", left, right)

    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: left.instanceId })
    assert(err === null, `アタック宣言成功: ${err ?? ""}`)
    assert(effectiveBp(s, "p1", left) === 16000, `条件未達のため左BPは16000のまま（実測: ${effectiveBp(s, "p1", left)}）`)
    assert(instanceSymbolCount(left) === 1, `条件未達のためシンボルは1つのまま（実測: ${instanceSymbolCount(left)}）`)
}

console.log("=== 3. 召喚時効果：自デッキ全破棄→トラッシュの神皇を無償召喚（召喚時効果不発） ===")
{
    const s = game("summon-effect")
    s.players.p1.deck = [VANILLA, RED_GOD, PURPLE_GOD, NON_GOD]
    s.players.p1.hand = [KOMA]
    s.players.p1.reserve = 15
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "main"

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 0 })
    assert(err === null, `光魔神の召喚成功: ${err ?? ""}`)
    assert(s.players.p1.deck.length === 0, `デッキがすべて破棄されている（実測: ${s.players.p1.deck.length}）`)
    const godNames = s.players.p1.field.spirits.map((sp) => sp.cardId)
    assert(godNames.includes(RED_GOD) && godNames.includes(PURPLE_GOD), `トラッシュの神皇2体が無償召喚された（実測: ${godNames.join(",")}）`)
    assert(!godNames.includes(NON_GOD), `非神皇は召喚されない（実測: ${godNames.join(",")}）`)
    // ウロヴォリアスの召喚時【封印】は skipOnSummon により発揮されないため、ソウルコアはライフに移っていない
    const soulZone: string = s.players.p1.soulCore.zone
    assert(soulZone !== "life", `召喚時効果は発揮されない（soulCore.zone=${soulZone}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1605）")
