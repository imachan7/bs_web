// smoke パート1650（BS35 u04：N2 summonSoulCoreAsTwo／F6 ownBraveOnlyDestroyed の相手効果限定と回収／BS35-024 異魔神2体合体分離 Q5791）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave, destroyCombinedBrave } from "../../server/src/logic/brave"
import { hasSummonSoulCoreAsTwo, summonSoulCoreDiscount } from "../../shared/cost"
import { handUsageOptions } from "../../shared/rules/handUsage"

const RYUGAI = "BS35-076" // 竜骸山脈（紫・ネクサス・コスト4・Lv1:0コア / Lv2:1コア）
const TASHIGI = "BS35-024" // 風魔タシギ（緑・スピリット・コスト2・軽減緑1・忍風/爪鳥）
const MANTIS = "BS35-028" // はぐれ忍者マンティスロウ（緑・スピリット・コスト4・忍風/殻人）
const MERCURIO = "BS35-014" // 義賊のメルクリオ（紫・スピリット・コスト3・軽減紫1・死竜）
const CRUSADER = "BS37-013" // クルセイダードラゴン（紫・スピリット・コスト1・軽減紫1・死竜）
const IMAJIN = "BS35-067" // 武龍魔神（赤・異魔神ブレイヴ・コスト5・左右合体条件コスト4以上）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RYUGAI).name === "竜骸山脈" && getCard(RYUGAI).type === "nexus", "RYUGAIは竜骸山脈")
    assert(getCard(TASHIGI).name === "風魔タシギ" && getCard(TASHIGI).cost === 2, "TASHIGIは風魔タシギ")
    assert(getCard(MANTIS).name === "はぐれ忍者マンティスロウ" && getCard(MANTIS).cost === 4, "MANTISはコスト4")
    assert(getCard(MERCURIO).name === "義賊のメルクリオ" && getCard(MERCURIO).family.includes("死竜") && getCard(MERCURIO).cost === 3, "MERCURIOは死竜コスト3")
    assert(getCard(CRUSADER).name === "クルセイダードラゴン" && getCard(CRUSADER).family.includes("死竜") && getCard(CRUSADER).cost === 1, "CRUSADERは死竜コスト1")
    assert(getCard(IMAJIN).name === "武龍魔神" && getCard(IMAJIN).type === "brave", "IMAJINは武龍魔神")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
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

console.log("=== 1. N2（竜骸山脈 Lv1・自分のメインステップ）：リザーブのソウルコア1個を2コストとして死竜を召喚 ===")
{
    const s = game("n2-reserve")
    putNexus(s, "p1", RYUGAI, 0) // Lv1、紫シンボル1
    s.players.p1.hand = [MERCURIO] // コスト3・軽減紫1 → 残りコスト2、Lv1維持コア1
    s.players.p1.reserve = 2 // 通常コア1＋ソウルコア1（計2個）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.trashCores = 0
    assert(effectiveCost(s, "p1", getCard(MERCURIO)) === 2, "軽減後コストは2")
    assert(hasSummonSoulCoreAsTwo(s, "p1", getCard(MERCURIO)), "死竜に summonSoulCoreAsTwo が効く")
    const opt = handUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt !== undefined && opt.usable === true, "handUsageOptions でもリザーブ2個（ソウルコア込み）で召喚可能と判定される")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア1個を2コスト分＋通常コア1個を維持コアで召喚できる（err=${String(err)}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MERCURIO), "義賊のメルクリオが召喚された")
    assert(s.players.p1.reserve === 0, "リザーブは0になった")
    assert(s.players.p1.trashCores === 1 && (s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "トラッシュにソウルコア1個だけ置かれた")
}

console.log("=== 2. N2：フィールド上のソウルコア1個を2コストとして死竜を召喚 ===")
{
    const s = game("n2-field")
    putNexus(s, "p1", RYUGAI, 0)
    const carrier = putSpirit(s, "p1", VANILLA, 2) // 通常コア1＋ソウルコア1
    carrier.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: carrier.instanceId }
    s.players.p1.hand = [MERCURIO]
    s.players.p1.reserve = 1 // 通常コア1（維持コア用）
    s.players.p1.trashCores = 0
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        level: 1,
        paySources: [{ instanceId: carrier.instanceId, count: 1, includeSoulCore: true }],
    })
    assert(err === null, `フィールドのソウルコア1個を2コスト分にして召喚できる（err=${String(err)}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MERCURIO), "義賊のメルクリオが召喚された")
    assert(carrier.cores === 1 && (s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコアだけがトラッシュへ移り、通常コア1個は残る")
}

console.log("=== 3. N2（Q22731）：支払うコストが1でも効果を発揮せずソウルコア1個で払える ===")
{
    const s = game("n2-q22731")
    const nx = putNexus(s, "p1", RYUGAI, 0)
    nx.colorless = true // 紫シンボルを無くし、CRUSADER の軽減後コストを1にする
    s.players.p1.hand = [CRUSADER]
    s.players.p1.reserve = 2 // 通常コア1＋ソウルコア1
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.trashCores = 0
    assert(effectiveCost(s, "p1", getCard(CRUSADER)) === 1, "軽減後コストは1")
    assert(summonSoulCoreDiscount(s, "p1", getCard(CRUSADER), 1, true) === 0, "コスト1のときは割引0")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err === null, `コスト1でもソウルコア1個で支払って召喚できる（err=${String(err)}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CRUSADER), "クルセイダードラゴンが召喚された")
    assert(s.players.p1.reserve === 0 && (s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコア1個消費＋維持コア1個配置")
}

console.log("=== 4. N2 動かない場面：死竜以外／ソウルコア未使用／ステップ違い／相手ターン ===")
{
    // 4-1. 死竜以外（風魔タシギ：コスト2・軽減緑1 → 残りコスト2）
    const s1 = game("n2-ng-family")
    putNexus(s1, "p1", RYUGAI, 0)
    s1.players.p1.hand = [TASHIGI]
    s1.players.p1.reserve = 2 // 通常1＋ソウル1
    s1.players.p1.soulCore = { zone: "reserve" }
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, level: 1, paySoulCoreFromReserve: true })
    assert(err1 !== null, "死竜以外のスピリットには適用されずコア不足になる")

    // 4-2. ソウルコアを使わない支払い（ソウルコアはトラッシュ）
    const s2 = game("n2-ng-nosoul")
    putNexus(s2, "p1", RYUGAI, 0)
    s2.players.p1.hand = [MERCURIO]
    s2.players.p1.reserve = 2 // 通常コア2個のみ
    s2.players.p1.soulCore = { zone: "trash" }
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err2 !== null, "ソウルコアを使わなければ2コストは減らずコア不足になる")

    // 4-3. アタックステップ（自分のメインステップ以外）
    const s3 = game("n2-ng-phase")
    putNexus(s3, "p1", RYUGAI, 0)
    s3.phase = "attack"
    assert(!hasSummonSoulCoreAsTwo(s3, "p1", getCard(MERCURIO)), "アタックステップでは適用されない")

    // 4-4. 相手ターン
    const s4 = game("n2-ng-turn")
    putNexus(s4, "p1", RYUGAI, 0)
    s4.turnPlayer = "p2"
    s4.phase = "main"
    assert(!hasSummonSoulCoreAsTwo(s4, "p1", getCard(MERCURIO)), "相手ターンでは適用されない")
}

console.log("=== 5. F6（竜骸山脈 Lv2・自分のアタックステップ）：相手の効果でブレイヴだけが破壊されたら手札に戻る ===")
{
    const s = game("f6-ok")
    putNexus(s, "p1", RYUGAI, 1) // Lv2
    const host = putSpirit(s, "p1", MANTIS, 1)
    const brave = createInstance(IMAJIN, s.turn, 0)
    s.players.p1.field.spirits.push(brave)
    attachBrave(s, "p1", host, brave)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.hand = []
    s.players.p1.trashCards = []
    destroyCombinedBrave(s, "p1", host, brave, { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.includes(IMAJIN), "相手の効果で破壊されたブレイヴが手札に戻った")
    assert(!s.players.p1.trashCards.includes(IMAJIN), "トラッシュには置かれていない")
}

console.log("=== 6. F6 動かない場面：自分の効果／相手のアタックステップ／Lv1 ===")
{
    // 6-1. 自分の効果による破壊
    const s1 = game("f6-ng-own")
    putNexus(s1, "p1", RYUGAI, 1) // Lv2
    const h1 = putSpirit(s1, "p1", MANTIS, 1)
    const b1 = createInstance(IMAJIN, s1.turn, 0)
    s1.players.p1.field.spirits.push(b1)
    attachBrave(s1, "p1", h1, b1)
    s1.phase = "attack"
    s1.turnPlayer = "p1"
    s1.players.p1.hand = []
    s1.players.p1.trashCards = []
    destroyCombinedBrave(s1, "p1", h1, b1, { sourcePid: "p1", sourceType: "magic" })
    assert(!s1.players.p1.hand.includes(IMAJIN) && s1.players.p1.trashCards.includes(IMAJIN), "自分の効果で破壊されたときは手札に戻らずトラッシュへ")

    // 6-2. 相手のアタックステップ
    const s2 = game("f6-ng-oppturn")
    putNexus(s2, "p1", RYUGAI, 1) // Lv2
    const h2 = putSpirit(s2, "p1", MANTIS, 1)
    const b2 = createInstance(IMAJIN, s2.turn, 0)
    s2.players.p1.field.spirits.push(b2)
    attachBrave(s2, "p1", h2, b2)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    s2.players.p1.hand = []
    s2.players.p1.trashCards = []
    destroyCombinedBrave(s2, "p1", h2, b2, { sourcePid: "p2", sourceType: "magic" })
    assert(!s2.players.p1.hand.includes(IMAJIN) && s2.players.p1.trashCards.includes(IMAJIN), "相手のアタックステップでは手札に戻らずトラッシュへ")

    // 6-3. Lv1（コア0）
    const s3 = game("f6-ng-lv1")
    putNexus(s3, "p1", RYUGAI, 0) // Lv1
    const h3 = putSpirit(s3, "p1", MANTIS, 1)
    const b3 = createInstance(IMAJIN, s3.turn, 0)
    s3.players.p1.field.spirits.push(b3)
    attachBrave(s3, "p1", h3, b3)
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    s3.players.p1.hand = []
    s3.players.p1.trashCards = []
    destroyCombinedBrave(s3, "p1", h3, b3, { sourcePid: "p2", sourceType: "magic" })
    assert(!s3.players.p1.hand.includes(IMAJIN) && s3.players.p1.trashCards.includes(IMAJIN), "Lv1では手札に戻らずトラッシュへ")
}

console.log("=== 7. BS35-024 風魔タシギ（Q5791）：異魔神ブレイヴが2体と合体しているときの分離（対話あり） ===")
{
    const s = game("tashigi-imajin", true)
    const hLeft = putSpirit(s, "p2", MANTIS, 1)
    const hRight = putSpirit(s, "p2", MANTIS, 1)
    const imajin = createInstance(IMAJIN, s.turn, 0)
    s.players.p2.field.spirits.push(imajin)
    attachBrave(s, "p2", hLeft, imajin, { slot: "left" })
    attachBrave(s, "p2", hRight, imajin, { slot: "right" })
    assert((hLeft.braveRefs?.length ?? 0) === 1 && (hRight.braveRefs?.length ?? 0) === 1, "前提：異魔神ブレイヴが左右2体と合体している")

    s.players.p1.hand = [TASHIGI]
    s.players.p1.reserve = 10
    s.players.p2.reserve = 5
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err === null, `風魔タシギを召喚できる（err=${String(err)}）`)
    // 合体スピリットが2体なので、まず分離対象を選ぶ選択待ちが出る
    assert(s.pendingChoice?.pid === "p1", "p1 に分離対象の合体スピリット選択待ちが出る")
    const errPick = handleAction(s, "p1", { type: "resolveChoice", instanceId: hLeft.instanceId })
    assert(errPick === null, `分離対象を選べる（err=${String(errPick)}）`)
    // 両方のホストから分離され、p2 にスピリット状態で残すかの選択待ちが出る
    assert((hLeft.braveRefs?.length ?? 0) === 0 && (hRight.braveRefs?.length ?? 0) === 0, "異魔神ブレイヴが左右両方のスピリットから分離された（Q5791）")
    assert(s.pendingChoice?.pid === "p2", "p2 にブレイヴをスピリット状態で残すかの選択待ちが出る")
    const keepOpt = s.pendingChoice?.options?.[0] ?? ""
    assert(keepOpt !== "", "残す選択肢がある")
    const errKeep = handleAction(s, "p2", { type: "resolveChoice", option: keepOpt })
    assert(errKeep === null, `p2 が残すを選べる（err=${String(errKeep)}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === IMAJIN), "武龍魔神がスピリット状態のブレイヴとして場に残った")
    assert(s.players.p2.field.combinedBraves.length === 0, "合体ブレイヴ領域は空になった")
}

console.log("すべてのチェックに合格しました 🎉（part1650）")
