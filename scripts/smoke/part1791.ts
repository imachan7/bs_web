// smoke パート1791（BS39 u04：BS39-006・007・008・015・060 と部品 F3・F4・F5）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireFieldEventTriggers,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { grantedTargetKinds } from "../../shared/rules/targetKindsGrant"
import { instanceSymbolCount } from "../../shared/rules"
import { matchesPick } from "../../shared/rules/cardPick"

const FOX = "BS39-006" // 壬狐イマージュフォックス（赤・コスト5・十冠/皇獣）
const DEFER = "BS39-007" // 獄炎伯デフェール（赤・コスト5・古竜）
const HORSE = "BS39-008" // イマジンホース（赤・コスト6・皇獣）
const AMETHYST = "BS39-015" // 庚の水晶龍アメジスト・ドラゴン・ソニック（紫・コスト7・十冠/死竜）
const CIRCUIT = "BS39-060" // 情熱サーキット（赤・ネクサス・コスト4）

const IMAJIN = "BS39-048" // 雷魔神（異魔神ブレイヴ・コスト4・左右コスト4以上）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（通常ブレイヴ・コスト3）
const BRAM = "SD36-X02" // 獄炎の四魔卿ブラム・ザンド（赤・アルティメット・ソウルドライブ）
const LOW_ULT = "BS24-058" // アルティメット・ドラグサウルス（Lv3 BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS39-060" // ネクサス破壊テスト用

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FOX).name === "壬狐イマージュフォックス", "BS39-006 名前確認")
    assert(getCard(DEFER).name === "獄炎伯デフェール", "BS39-007 名前確認")
    assert(getCard(HORSE).name === "イマジンホース", "BS39-008 名前確認")
    assert(getCard(AMETHYST).name === "庚の水晶龍アメジスト・ドラゴン・ソニック", "BS39-015 名前確認")
    assert(getCard(CIRCUIT).name === "情熱サーキット", "BS39-060 名前確認")
    assert(getCard(IMAJIN).braveSlots !== undefined, "BS39-048 は異魔神ブレイヴ")
    assert(getCard(NORMAL_BRAVE).braveSlots === undefined, "BS10-061 は通常ブレイヴ")
    assert(getCard(BRAM).name === "獄炎の四魔卿ブラム・ザンド", "SD36-X02 名前確認")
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string, slot: "left" | "right" | "single" = "left") {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { instanceId: brave.instanceId, slot }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. F3: CardPick imajinOnly 判定 ===")
{
    assert(matchesPick(IMAJIN, { cardType: "brave", imajinOnly: true }) === true, "異魔神ブレイヴは imajinOnly に一致")
    assert(matchesPick(NORMAL_BRAVE, { cardType: "brave", imajinOnly: true }) === false, "通常ブレイヴは imajinOnly に不一致")
}

console.log("=== 2. BS39-006-1: 異魔神召喚でネクサス破壊 / 通常ブレイヴでは不発 ===")
{
    const s = game("fox-imajin")
    s.players.p1.hand = [IMAJIN]
    putNexus(s, "p2", NEXUS, 0)
    const fox = putSpirit(s, "p1", FOX, 1)
    fireSummonTrigger(s, "p1", fox)
    assert(s.players.p1.field.spirits.length + s.players.p1.field.combinedBraves.length === 2, "異魔神ブレイヴが無償召喚される")
    assert(s.players.p2.field.nexuses.length === 0, "異魔神召喚時は相手ネクサス1つを破壊")
}
{
    const s = game("fox-normal")
    s.players.p1.hand = [NORMAL_BRAVE]
    putNexus(s, "p2", NEXUS, 0)
    const fox = putSpirit(s, "p1", FOX, 1)
    fireSummonTrigger(s, "p1", fox)
    assert(s.players.p1.field.spirits.length + s.players.p1.field.combinedBraves.length === 2, "通常ブレイヴが無償召喚される")
    assert(s.players.p2.field.nexuses.length === 1, "通常ブレイヴ召喚時は相手ネクサスを破壊しない")
}

console.log("=== 3. BS39-006-2 (F4): targetKindsGrant whileCombined・phase ===")
{
    const s = game("fox-grant")
    const fox = putSpirit(s, "p1", FOX, 2) // Lv2
    s.phase = "attack"
    s.turnPlayer = "p1"
    // 合体していない間は不発
    assert(grantedTargetKinds(s, "p1", fox) === undefined, "合体していない間はアルティメット対象化が効かない")
    // 合体中＋メインステップは不発
    attachBrave(s, "p1", fox, IMAJIN, "left")
    s.phase = "main"
    assert(grantedTargetKinds(s, "p1", fox) === undefined, "メインステップ中はアルティメット対象化が効かない")
    // 合体中＋自分のアタックステップは有効
    s.phase = "attack"
    const granted = grantedTargetKinds(s, "p1", fox)
    assert(granted !== undefined && granted.kinds.includes("ultimate"), "合体中Lv2・自分のアタックステップでアルティメット対象化が有効")
    // 相手ターンは不発
    s.turnPlayer = "p2"
    assert(grantedTargetKinds(s, "p1", fox) === undefined, "相手ターン中はアルティメット対象化が効かない")
}

console.log("=== 4. BS39-007-1: トラッシュ耐性 ===")
{
    const s = game("defer-trash")
    s.players.p1.trashCards = [DEFER]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: "spirit" } })
    assert(s.players.p1.trashCards.includes(DEFER), "トラッシュのデフェールは回収されない")
}

console.log("=== 5. BS39-007-2 (F5): ブラム・ザンドの【ソウルドライブ】発揮 ===")
{
    const s = game("defer-sd-ok")
    s.players.p1.soulCore = { zone: "removed" }
    putUlt(s, "p1", BRAM, 1) // Lv3
    putSpirit(s, "p2", VANILLA, 1)
    const defer = putSpirit(s, "p1", DEFER, 1)
    fireSummonTrigger(s, "p1", defer)
    assert(s.players.p2.field.spirits.length === 0, "ソウルコア除外中ならブラム・ザンドの【ソウルドライブ】で相手スピリットを全破壊")
}
{
    const s = game("defer-sd-no-sc")
    s.players.p1.soulCore = { zone: "reserve" }
    putUlt(s, "p1", BRAM, 1)
    putSpirit(s, "p2", VANILLA, 1)
    const defer = putSpirit(s, "p1", DEFER, 1)
    fireSummonTrigger(s, "p1", defer)
    assert(s.players.p2.field.spirits.length === 1, "ソウルコアが除外されていなければ【ソウルドライブ】は発揮しない")
}

console.log("=== 6. BS39-007-3/4: 自分/アルティメットのアタック時 BP10000以上アルティメット破壊 ===")
{
    const s = game("defer-atk")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const defer = putSpirit(s, "p1", DEFER, 3) // Lv2
    putUlt(s, "p2", BRAM, 1) // BP16000
    putUlt(s, "p2", LOW_ULT, 1) // BP6000
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: defer })
    assert(s.players.p2.field.ultimates.length === 1 && s.players.p2.field.ultimates[0]!.cardId === LOW_ULT, "デフェール自身のアタックでBP10000以上のアルティメットのみ破壊")
}
{
    const s = game("defer-ult-atk")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", DEFER, 3) // Lv2
    const myUlt = putUlt(s, "p1", BRAM, 1)
    putUlt(s, "p2", BRAM, 1) // BP16000
    fireFieldEventTriggers(s, "p1", "ownUltimateAttacked", { pid: "p1", inst: myUlt })
    assert(s.players.p2.field.ultimates.length === 0, "自分のアルティメットのアタックでもBP10000以上の相手アルティメットを破壊")
}

console.log("=== 7. BS39-008: イマジンホース（合体スピリットBP+10000 / 赤シンボル追加） ===")
{
    const s = game("horse")
    const horse = putSpirit(s, "p1", HORSE, 4) // Lv2
    const baseBp = effectiveBp(s, "p1", horse)
    assert(baseBp === 10000, "合体前はBP10000")
    attachBrave(s, "p1", horse, IMAJIN, "left")
    assert(effectiveBp(s, "p1", horse) === 24000, "合体中はブレイヴBP4000＋BP+10000で24000")
    s.phase = "main"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    const mainSym = instanceSymbolCount(horse)
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const atkSym = instanceSymbolCount(horse)
    assert(atkSym === mainSym + 1, "自分のアタックステップ中は赤シンボルが1つ増える")
}

console.log("=== 8. BS39-015: アメジスト・ドラゴン・ソニック ===")
{
    const s = game("amethyst-imajin")
    s.players.p1.hand = []
    s.players.p1.trashCards = [IMAJIN]
    const oppUlt = putUlt(s, "p2", BRAM, 3)
    const am = putSpirit(s, "p1", AMETHYST, 1)
    fireSummonTrigger(s, "p1", am)
    assert(s.players.p1.hand.length === 2, "召喚時に2枚ドローする")
    assert(oppUlt.cores === 0, "トラッシュから異魔神を無償召喚し相手アルティメットのコアすべてをリザーブへ")
}
{
    const s = game("amethyst-normal")
    s.players.p1.hand = [NORMAL_BRAVE]
    const oppUlt = putUlt(s, "p2", BRAM, 3)
    const am = putSpirit(s, "p1", AMETHYST, 1)
    fireSummonTrigger(s, "p1", am)
    assert(oppUlt.cores === 3, "通常ブレイヴ召喚時は相手アルティメットのコアを動かさない")
}
{
    // 引いた2枚に異魔神がいても、召喚を断ったら「この効果で召喚したとき」にならない
    const s = game("amethyst-decline", true)
    s.players.p1.hand = []
    s.players.p1.trashCards = []
    s.players.p1.deck = [IMAJIN, IMAJIN, ...Array.from({ length: 20 }, () => VANILLA)]
    const oppUlt = putUlt(s, "p2", BRAM, 3)
    const am = putSpirit(s, "p1", AMETHYST, 1)
    fireSummonTrigger(s, "p1", am)
    let asked = 0
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        asked++
        const err = handleAction(s, "p1", { type: "resolveChoice" })
        assert(err === null, `断れる（${String(err)}）`)
        if (err !== null) break
    }
    assert(asked === 1, `召喚するかを聞かれるのは1回（${asked}回）`)
    assert(s.players.p1.hand.length === 2 && s.players.p1.field.spirits.length === 1, "2枚引いて、召喚は断った")
    assert(oppUlt.cores === 3, "召喚を断ったら相手のアルティメットのコアは動かない")
}
{
    const s = game("amethyst-atk")
    const am = putSpirit(s, "p1", AMETHYST, 2) // Lv2・十冠
    attachBrave(s, "p1", am, IMAJIN, "left")
    const opp = putSpirit(s, "p2", VANILLA, 2)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: am.instanceId })
    assert(opp.cores === 1, "十冠1体につき相手スピリットのコア1個をリザーブに置く")
}

console.log("=== 9. BS39-060: 情熱サーキット ===")
{
    const s = game("circuit-hit")
    putNexus(s, "p1", CIRCUIT, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.deck = [FOX, VANILLA]
    fireFieldEventTriggers(s, "p1", "ownLifeDamaged")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === FOX), "赤の十冠スピリットがめくれたら無償召喚される")
}
{
    const s = game("circuit-miss")
    putNexus(s, "p1", CIRCUIT, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.deck = [VANILLA, VANILLA]
    fireFieldEventTriggers(s, "p1", "ownLifeDamaged")
    assert(s.players.p1.field.spirits.length === 0, "対象外なら召喚されない")
    assert(s.players.p1.trashCards.includes(VANILLA), "対象外のカードは破棄される")
}
{
    const s = game("circuit-block")
    putNexus(s, "p1", CIRCUIT, 1) // Lv2
    s.turnPlayer = "p1"
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    const sp = putSpirit(s, "p1", VANILLA, 1)
    fireFieldEventTriggers(s, "p1", "ownSpiritBlocked", { pid: "p1", inst: sp })
    assert(s.players.p1.hand.length === handBefore + 1, "Lv2で自分のスピリットがブロックされたら1枚ドロー")
}

console.log("すべてのチェックに合格しました 🎉（part1791）")
