// smoke パート1675（BS36 u05 後半：BS36-X04 己械合神マンモ・イージス＋新キーワード N5【超重装甲】superHeavyArmor）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { boardResistanceAgainst } from "../../shared/rules"
import { attachBrave } from "../../server/src/logic/brave"
import type { CardType } from "../../server/src/type"

const X04 = "BS36-X04" // 己械合神マンモ・イージス（白・スピリット・コスト8・Lv1:1 / Lv2:2 / Lv3:4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const POISON_SHOOT = "BS01-129" // ポイズンシュート（紫・マジック・コスト5・スピリット1体のコア1個をリザーブへ）
const IMAJIN_BRAVE = "BS35-070" // 機巧魔神（白・異魔神ブレイヴ・コスト4以上合体）
const NORMAL_BRAVE = "BS10-071" // フェンリルキャノンType-B（白・機獣ブレイヴ・コスト4以上合体）
const HEAVY_WHITE = "BS12-028" // セイルフィッシュ（白・Lv1-2【重装甲：赤/白】）

console.log("=== 前提: カードの機械確認 ===")
{
    const c = getCard(X04)
    assert(c.name === "己械合神マンモ・イージス" && c.type === "spirit" && c.colors.includes("white") && c.cost === 8, "X04は己械合神マンモ・イージス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    const ps = getCard(POISON_SHOOT)
    assert(ps.name === "ポイズンシュート" && ps.type === "magic" && ps.colors.includes("purple"), "POISON_SHOOTは紫マジック")
    const ib = getCard(IMAJIN_BRAVE)
    assert(ib.name === "機巧魔神" && ib.type === "brave" && ib.family.includes("異魔神"), "IMAJIN_BRAVEは異魔神ブレイヴ")
    const nb = getCard(NORMAL_BRAVE)
    assert(nb.name === "フェンリルキャノンType-B" && nb.type === "brave" && !nb.family.includes("異魔神"), "NORMAL_BRAVEは非異魔神ブレイヴ")
    assert(getCard(HEAVY_WHITE).name === "セイルフィッシュ", "HEAVY_WHITEはセイルフィッシュ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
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

console.log("=== 1. X04-1 召喚時：相手の手札枚数ぶんボイドからコアをこのスピリットに置く ===")
{
    // 動く場面：相手の手札3枚 → 維持1コア + 3コア = 4コア
    const s = game("x04-summon-3")
    s.players.p1.hand = [X04]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === X04)
    assert(summoned !== undefined && summoned.cores === 4, `相手手札3枚でボイドから3個置かれ4コア（実際: ${summoned?.cores}）`)

    // 動かない場面：相手の手札0枚 → 維持1コアのまま
    const s0 = game("x04-summon-0")
    s0.players.p1.hand = [X04]
    s0.players.p2.hand = []
    handleAction(s0, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const summoned0 = s0.players.p1.field.spirits.find((sp) => sp.cardId === X04)
    assert(summoned0 !== undefined && summoned0.cores === 1, `相手手札0枚ならコアが増えず1コア（実際: ${summoned0?.cores}）`)
}

console.log("=== 2. N5【超重装甲：紫】動く場面：Lv3で相手の紫の全カード種別を防ぐ（Q5950） ===")
{
    const s = game("x04-superheavy-all-types")
    const x04 = put(s, "p1", X04, 4) // Lv3
    assert(spiritHasKeyword(s, "p1", x04, "superHeavyArmor"), "Lv3でsuperHeavyArmorを持つ")

    const allTypes: CardType[] = ["spirit", "ultimate", "brave", "nexus", "magic"]
    for (const srcType of allTypes) {
        const res = boardResistanceAgainst(s, "p1", x04, {
            op: "destroy",
            scope: "targeted",
            actorPid: "p2",
            sourceType: srcType,
            sourceColors: ["purple"],
        })
        assert(res !== null && res.category === "armor" && res.label === "【超重装甲】", `相手の紫${srcType}の効果を【超重装甲】で防ぐ（実際: ${res?.label}）`)
    }

    // ignoreSuperArmor（【超装甲】貫通）や armorDisabledForPid（アーマーパージ）でも防ぐ
    const resIgnoreSuper = boardResistanceAgainst(s, "p1", x04, {
        op: "destroy",
        scope: "targeted",
        actorPid: "p2",
        sourceType: "spirit",
        sourceColors: ["purple"],
        pierce: { notStoppedBy: ["superArmor"] },
    })
    assert(resIgnoreSuper !== null && resIgnoreSuper.label === "【超重装甲】", "ignoreSuperArmorでは【超重装甲】を貫通できない")

    // 実手順：相手（p2）が紫マジック（ポイズンシュート）を使ってもX04のコアは減らない
    s.turnPlayer = "p2"
    s.players.p2.hand = [POISON_SHOOT]
    const p2Dummy = put(s, "p2", VANILLA, 2)
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(x04.cores === 4, `Lv3のX04は相手の紫マジックの効果を受けず4コアのまま（実際: ${x04.cores}）`)
    assert(p2Dummy.cores === 1, `対象は自分のスピリットにのみ当たり1コア（実際: ${p2Dummy.cores}）`)
}

console.log("=== 3. N5【超重装甲：紫】動かない場面：Lv2以下・指定色以外・自分の効果・効果無効 ===")
{
    const s = game("x04-superheavy-off")
    const x04Lv2 = put(s, "p1", X04, 2) // Lv2
    assert(!spiritHasKeyword(s, "p1", x04Lv2, "superHeavyArmor"), "Lv2ではsuperHeavyArmorを持たない")

    for (const srcType of ["spirit", "ultimate", "brave", "nexus", "magic"] as CardType[]) {
        const res = boardResistanceAgainst(s, "p1", x04Lv2, {
            op: "destroy",
            scope: "targeted",
            actorPid: "p2",
            sourceType: srcType,
            sourceColors: ["purple"],
        })
        assert(res === null, `Lv2では相手の紫${srcType}の効果を受ける`)
    }

    // Lv3でも赤の効果・自分の紫の効果は受ける
    x04Lv2.cores = 4
    refreshLevelAsOverrides(s)
    const resRed = boardResistanceAgainst(s, "p1", x04Lv2, {
        op: "destroy",
        scope: "targeted",
        actorPid: "p2",
        sourceType: "ultimate",
        sourceColors: ["red"],
    })
    assert(resRed === null, "Lv3でも相手の赤アルティメットの効果は受ける")

    const resOwn = boardResistanceAgainst(s, "p1", x04Lv2, {
        op: "destroy",
        scope: "targeted",
        actorPid: "p1",
        sourceType: "magic",
        sourceColors: ["purple"],
    })
    assert(resOwn === null, "Lv3でも自分の紫マジックの効果は受ける")

    // 効果無効状態では防がない
    x04Lv2.effectsDisabledContinuous = true
    const resSuppressed = boardResistanceAgainst(s, "p1", x04Lv2, {
        op: "destroy",
        scope: "targeted",
        actorPid: "p2",
        sourceType: "magic",
        sourceColors: ["purple"],
    })
    assert(resSuppressed === null, "効果無効状態では【超重装甲】が働かない")
}

console.log("=== 4. X04-2【合体中】Lv2-3『アタック時』異魔神ブレイヴとの合体中、相手1体手札戻しで回復 ===")
{
    // 動く場面：異魔神ブレイヴ（機巧魔神・左）と合体したLv2でアタック → 相手スピリットを手札に戻し自身回復
    const s = game("x04-attack-imajin-ok")
    const x04 = put(s, "p1", X04, 2) // Lv2
    const imajin = createInstance(IMAJIN_BRAVE, s.turn, 0)
    attachBrave(s, "p1", x04, imajin, { slot: "left" })
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = []
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: x04.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手スピリットが手札に戻る")
    assert(s.players.p2.hand.includes(VANILLA), "相手の手札にVANILLAが戻る")
    assert(!x04.isRested, "異魔神合体中のアタック時効果でX04自身が回復する")

    // 動かない場面①：異魔神でないブレイヴ（フェンリルキャノンType-B）との合体時は発動せず回復しない
    const sNonImajin = game("x04-attack-non-imajin")
    const x04b = put(sNonImajin, "p1", X04, 2)
    const normalBrave = createInstance(NORMAL_BRAVE, sNonImajin.turn, 0)
    attachBrave(sNonImajin, "p1", x04b, normalBrave)
    const oppSp2 = put(sNonImajin, "p2", VANILLA, 1)
    handleAction(sNonImajin, "p1", { type: "nextPhase" })
    handleAction(sNonImajin, "p1", { type: "attack", instanceId: x04b.instanceId })
    assert(sNonImajin.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp2.instanceId), "非異魔神ブレイヴ合体では相手スピリットが戻らない")
    assert(x04b.isRested, "非異魔神ブレイヴ合体ではX04は回復しない")

    // 動かない場面②：相手スピリットが【重装甲：白】で戻せない場合は回復しない
    const sArmored = game("x04-attack-armored-opp")
    const x04c = put(sArmored, "p1", X04, 2)
    const imajin2 = createInstance(IMAJIN_BRAVE, sArmored.turn, 0)
    attachBrave(sArmored, "p1", x04c, imajin2, { slot: "left" })
    const armoredOpp = put(sArmored, "p2", HEAVY_WHITE, 1)
    handleAction(sArmored, "p1", { type: "nextPhase" })
    handleAction(sArmored, "p1", { type: "attack", instanceId: x04c.instanceId })
    assert(sArmored.players.p2.field.spirits.some((sp) => sp.instanceId === armoredOpp.instanceId), "重装甲：白の相手は戻らない")
    assert(x04c.isRested, "戻せなければX04は回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1675）")
