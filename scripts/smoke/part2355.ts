// smoke パート2355（BS51-083 エイジスの盾：6色軽減・スピリット合体中破壊耐性・創界神ネクサス合体中【神域】の破壊耐性＆コア下限3。docs/design/REST_PARTS_gw21.md）
import {
    assert,
    cardHasColor,
    createGame,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const AEGIS = "BS51-083" // エイジスの盾（赤紫緑白黄青・ブレイヴ・コスト5・神話/神装）
const APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス・【神技：2】）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白・創界神ネクサス）
const COST5_SPIRIT = "BS01-016" // スケルトン・ジョウ（赤・スピリット・コスト5・BP5000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000）
const PENTAN = "BS44-054" // ペンタン皇帝 ～オリン放浪中～（黄・コスト4・召喚時：相手創界神のコア1個をボイドへ）
const VIRTUE = "SD53-006" // ガンダムヴァーチェ［トランザム］（青・コスト5・召喚時モード2：相手創界神のコア4個をボイドへ）
const ZODIAC = "BS51-XX01" // 魔星神ゾディアック・デスペリア（紫・コスト7・創界神破壊 keepPerName:0）
const VARIVARS = "BS44-013" // 雷轟龍ヴァリヴァース（赤・コスト8・召喚時：BP20000以下1体破壊）

const ALL_COLORS = ["red", "purple", "green", "white", "yellow", "blue"] as const

console.log("=== 前提: カードの機械確認 ===")
{
    const aegis = getCard(AEGIS)
    assert(aegis.name === "エイジスの盾" && aegis.type === "brave" && aegis.cost === 5, "AEGISはエイジスの盾・コスト5")
    assert(aegis.colors.length === 6 && ALL_COLORS.every((c) => aegis.colors.includes(c)), "AEGISは6色")
    assert(getCard(APOLLO).name === "創界神アポローン" && getCard(APOLLO).nexusKind === "grandwalker", "APOLLOは創界神アポローン")
    assert(getCard(ARTEMIS).name === "創界神アルテミス" && getCard(ARTEMIS).nexusKind === "grandwalker", "ARTEMISは創界神アルテミス")
    assert(getCard(COST5_SPIRIT).name === "スケルトン・ジョウ" && getCard(COST5_SPIRIT).cost === 5, "COST5_SPIRITはコスト5")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(PENTAN).name === "ペンタン皇帝 ～オリン放浪中～", "PENTANはBS44-054")
    assert(getCard(VIRTUE).name === "ガンダムヴァーチェ［トランザム］", "VIRTUEはSD53-006")
    assert(getCard(ZODIAC).name === "魔星神ゾディアック・デスペリア", "ZODIACはBS51-XX01")
    assert(getCard(VARIVARS).name === "雷轟龍ヴァリヴァース", "VARIVARSはBS44-013")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function summonAegisOnto(s: GameState, pid: PlayerId, host: CardInstance): void {
    const handIdx = s.players[pid].hand.length
    s.players[pid].hand.push(AEGIS)
    const err = handleAction(s, pid, { type: "summon", handIndex: handIdx, braveTargetInstanceId: host.instanceId })
    assert(err === null, `エイジスの盾を合体召喚できる: ${err ?? ""}`)
    assert((host.braveRefs?.length ?? 0) === 1, "合体先にエイジスの盾が合体している")
}

function oppDestroyAllGrandwalkers(s: GameState): void {
    const zodiac = putOnField(s, "p2", ZODIAC, 1)
    resolveAction(s, "p2", zodiac, { type: "destroyGrandwalker", side: "any", keepPerName: 0, optional: false })
}

function oppSummonCard(s: GameState, cardId: string): void {
    s.turnPlayer = "p2"
    s.phase = "main"
    const idx = s.players.p2.hand.length
    s.players.p2.hand.push(cardId)
    const err = handleAction(s, "p2", { type: "summon", handIndex: idx, cores: 1 })
    assert(err === null, `相手が${cardId}を召喚できる: ${err ?? ""}`)
}

console.log("=== 1. 創界神ネクサスに合体・コア3個：相手の効果で破壊されず、コアを取り除けない ===")
{
    const s = game("case1_destroy")
    const gw = putOnField(s, "p1", APOLLO, 3)
    summonAegisOnto(s, "p1", gw)
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "破壊前に創界神が場にいる")
    oppDestroyAllGrandwalkers(s)
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "コア3個の創界神は相手の効果で破壊されない")

    const s2 = game("case1_core")
    const gw2 = putOnField(s2, "p1", APOLLO, 3)
    summonAegisOnto(s2, "p1", gw2)
    oppSummonCard(s2, PENTAN)
    assert(gw2.cores === 3, `コア3個の創界神は相手の効果でコアを取り除けない（実際=${gw2.cores}）`)
}

console.log("=== 2. 創界神ネクサスに合体・コア2個：相手の効果で減らない ===")
{
    const s = game("case2_cores2")
    const gw = putOnField(s, "p1", APOLLO, 2)
    summonAegisOnto(s, "p1", gw)
    oppSummonCard(s, PENTAN)
    assert(gw.cores === 2, `コア2個の創界神は相手の効果で減らない（実際=${gw.cores}）`)
}

console.log("=== 3. 創界神ネクサスに合体・コア4個：相手の効果で破壊され、1個取り除くと3個になる ===")
{
    const s = game("case3_destroy4")
    const gw = putOnField(s, "p1", APOLLO, 4)
    summonAegisOnto(s, "p1", gw)
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "破壊前に創界神が場にいる")
    oppDestroyAllGrandwalkers(s)
    assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "コア4個の創界神は相手の効果で破壊される")

    const s2 = game("case3_core4")
    const gw2 = putOnField(s2, "p1", APOLLO, 4)
    summonAegisOnto(s2, "p1", gw2)
    oppSummonCard(s2, PENTAN)
    assert(gw2.cores === 3, `コア4個の創界神から1個取り除くと3個になる（実際=${gw2.cores}）`)
}

console.log("=== 4. 創界神ネクサスに合体・コア5個から相手の1つの効果で4個取ろうとして3個残る ===")
{
    const s = game("case4_cores5_take4", true)
    const gw = putOnField(s, "p1", APOLLO, 5)
    summonAegisOnto(s, "p1", gw)
    // 相手が SD53-006（ガンダムヴァーチェ［トランザム］）を召喚し、モード2（相手の創界神ネクサスのコア4個をボイドに置く）を選ぶ
    oppSummonCard(s, VIRTUE)
    const m1 = s.pendingChoice?.options?.[1]
    assert(m1 !== undefined, "SD53-006のモード選択待ちになる")
    const pickMode = handleAction(s, "p2", { type: "resolveChoice", option: m1! })
    assert(pickMode === null, `モード2を選べる: ${pickMode ?? ""}`)
    assert(gw.cores === 3, `コア5個から4個取る効果でも2個だけ取られて3個残る（実際=${gw.cores}）`)
}

console.log("=== 5. コア3個で、自分の【神技】のコストは払える ===")
{
    const s = game("case5_own_skill")
    const gw = putOnField(s, "p1", APOLLO, 3)
    summonAegisOnto(s, "p1", gw)
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    const myAttacker = putOnField(s, "p1", VANILLA, 1)
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手スピリットが場にいる")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: myAttacker.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    const handBefore = s.players.p1.hand.length
    const skillErr = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-X07-e2" })
    assert(skillErr === null, `コア3個でも自分の【神技：2】を発動できる: ${skillErr ?? ""}`)
    assert(gw.cores === 1, `自分の【神技：2】でコア2個が払われて1個になる（実際=${gw.cores}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "【神技：2】で相手スピリットを破壊した")
    assert(s.players.p1.hand.length === handBefore + 1, "【神技：2】で1枚ドローした")
}

console.log("=== 6. 合体していない別の創界神ネクサスは守られない ===")
{
    const s = game("case6_other_gw_destroy")
    const protectedGw = putOnField(s, "p1", APOLLO, 3)
    const otherGw = putOnField(s, "p1", ARTEMIS, 3)
    summonAegisOnto(s, "p1", protectedGw)
    assert(s.players.p1.field.grandwalkers.length === 2, "創界神2つが場にある")
    oppDestroyAllGrandwalkers(s)
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === protectedGw.instanceId), "合体先の創界神は残る")
    assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === otherGw.instanceId), "合体していない別の創界神は破壊される")

    const s2 = game("case6_other_gw_core")
    const protectedGw2 = putOnField(s2, "p1", APOLLO, 3)
    const otherGw2 = putOnField(s2, "p1", ARTEMIS, 3)
    summonAegisOnto(s2, "p1", protectedGw2)
    oppSummonCard(s2, PENTAN)
    assert(protectedGw2.cores === 3, `合体先の創界神のコアは3個のまま（実際=${protectedGw2.cores}）`)
    assert(otherGw2.cores === 2, `合体していない別の創界神はコアが3→2に減る（実際=${otherGw2.cores}）`)
}

console.log("=== 7. スピリットに合体：相手の効果で破壊されず、創界神ネクサスは守られない ===")
{
    const s = game("case7_spirit_combine")
    const sp = putOnField(s, "p1", COST5_SPIRIT, 1)
    const gw = putOnField(s, "p1", APOLLO, 3)
    summonAegisOnto(s, "p1", sp)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "合体スピリットが場にいる")
    // 7a: 相手の雷轟龍ヴァリヴァース召喚（BP20000以下1体破壊）→ 合体スピリットは破壊されない
    oppSummonCard(s, VARIVARS)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "スピリット合体中は相手の効果で破壊されない")
    // 7b: 創界神ネクサスはコア除去も破壊も守られない
    oppSummonCard(s, PENTAN)
    assert(gw.cores === 2, `スピリット合体中は創界神ネクサスのコアは守られない（実際=${gw.cores}）`)
    oppDestroyAllGrandwalkers(s)
    assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === gw.instanceId), "スピリット合体中は創界神ネクサスは破壊から守られない")
}

console.log("=== 8. 手札にあるとき6色のカードとして扱い（Q20717）、軽減シンボルも6色として扱う（083-1） ===")
{
    const s = game("case8_six_colors")
    s.players.p1.hand.push(AEGIS)
    for (const c of ALL_COLORS) {
        assert(cardHasColor(getCard(AEGIS), c, "hand"), `手札のエイジスの盾は${c}としても扱う（Q20717）`)
        assert(cardHasColor(getCard(AEGIS), c, "other"), `トラッシュ等のエイジスの盾は${c}としても扱う（Q20717）`)
    }
    // 赤スピリット3体（神シンボルなし）で軽減3つが効き、コスト5→2（＋維持コア1＝計3消費）で召喚できる
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", VANILLA, 1)
    const reserveBefore = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 })
    assert(err === null, `赤シンボル3つで軽減して召喚できる: ${err ?? ""}`)
    assert(reserveBefore - s.players.p1.reserve === 3, `コスト5−軽減3＋維持コア1＝3コア消費（実際=${reserveBefore - s.players.p1.reserve}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2355）")
