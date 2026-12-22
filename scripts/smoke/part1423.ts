// smoke パート1423（BS33 u11：F23 keywordGrant selfHasSoulCore・N6 影武者由来の消滅/破壊追跡・F24 reviveOnDestroy 手札アルティメット提示・X04 return all アルティメット対象。docs/design/BS33_UNITS.md §1）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { hasSuperArmorAgainst } from "../../shared/rules/constraints"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { destroyTargetsBatch } from "../../server/src/logic/removal"

const ZAKURO = "BS33-031" // ザクロカブトカゲ（白・スピリット・コスト1・F23）
const SHOEN = "BS33-033" // 機巧獣ショウエン（白・スピリット・コスト3・Lv2は2コア BP3000・N6）
const MUSHA = "BS33-034" // ムシャリザード（白・スピリット・コスト3・F24）
const SENRYU = "BS33-X04" // 戦国六武将センリュウカク（白・アルティメット・コスト8・Lv4は2コア）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・Lv1 BP2000）
const HIGH_COST = "BS01-023" // 原始鳥フェニキオス（赤・スピリット・コスト7・Lv1 BP5000）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const GREEDY = "BSC05-022" // グリーディコア（紫・フラッシュ・コスト5・相手スピリットのコア2個をリザーブへ）
const LEO = "BS13-X04" // 獅機龍神ストライクヴルム・レオ（コスト8・【重装甲：紫/緑/白/黄】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZAKURO).name === "ザクロカブトカゲ" && getCard(ZAKURO).type === "spirit" && getCard(ZAKURO).cost === 1, "ZAKUROはBS33-031")
    assert(getCard(SHOEN).name === "機巧獣ショウエン" && getCard(SHOEN).type === "spirit" && getCard(SHOEN).cost === 3, "SHOENはBS33-033")
    assert(getCard(MUSHA).name === "ムシャリザード" && getCard(MUSHA).type === "spirit" && getCard(MUSHA).cost === 3, "MUSHAはBS33-034")
    assert(getCard(SENRYU).name === "戦国六武将センリュウカク" && getCard(SENRYU).type === "ultimate" && getCard(SENRYU).cost === 8, "SENRYUはBS33-X04")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(HIGH_COST).name === "原始鳥フェニキオス" && getCard(HIGH_COST).cost === 7, "HIGH_COSTはコスト7")
    assert(getCard(ULT4).name === "アルティメット・ドラグサウルス" && getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "ULT4はコスト4のアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, soulCore = false, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    if (soulCore) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, soulCore = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    if (soulCore) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

function answerKagemusha(s: GameState, pid: PlayerId, cardName: string, placeCores: number): void {
    assert(s.pendingChoice?.pid === pid && s.pendingChoice.kagemusha !== undefined, "影武者の確認が出ること")
    const kOpt = s.pendingChoice!.options!.find((o) => o.includes(cardName))
    assert(kOpt !== undefined, `${cardName}が影武者候補にあること`)
    act(s, pid, { type: "resolveChoice", option: kOpt! })
    while (s.pendingChoice?.pid === pid) {
        if (s.pendingChoice.effectCostPay) {
            const opts = s.pendingChoice.options ?? []
            const wanted = opts.find((o) => o.includes(`コア${placeCores}個`))
            assert(wanted !== undefined, `コア${placeCores}個の選択肢があること（候補: ${opts.join(", ")}）`)
            act(s, pid, { type: "resolveChoice", option: wanted! })
        } else {
            break
        }
    }
}

console.log("=== 1. F23: ザクロカブトカゲ（selfHasSoulCore 付きの keywordGrant 超装甲：赤/青） ===")
{
    const s = game("f23_on")
    const zakuro = putSpirit(s, "p2", ZAKURO, 1, true)
    const lowSp = putSpirit(s, "p2", VANILLA, 1)
    const highSp = putSpirit(s, "p2", HIGH_COST, 1)
    const lowUlt = putUltimate(s, "p2", ULT4, 1)

    assert(hasSuperArmorAgainst(s, zakuro, ["red"]), "ソウルコアありで自身に超装甲：赤が付く")
    assert(hasSuperArmorAgainst(s, zakuro, ["blue"]), "ソウルコアありで自身に超装甲：青が付く")
    assert(hasSuperArmorAgainst(s, lowSp, ["red"]), "コスト4以下の味方スピリットに超装甲：赤が付く")
    assert(hasSuperArmorAgainst(s, lowSp, ["blue"]), "コスト4以下の味方スピリットに超装甲：青が付く")
    assert(!hasSuperArmorAgainst(s, lowSp, ["green"]), "緑には超装甲が効かない")
    assert(!hasSuperArmorAgainst(s, highSp, ["red"]), "コスト5以上のスピリットには付かない")
    assert(!hasSuperArmorAgainst(s, lowUlt, ["red"]), "コスト4以下でもアルティメットには付かない")

    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 4000 } }, lowSp.instanceId, ["red"], "magic")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === lowSp.instanceId), "超装甲：赤により相手の赤マジックで破壊されない")

    const s2 = game("f23_reserve")
    const zakuro2 = putSpirit(s2, "p2", ZAKURO, 1, false)
    const lowSp2 = putSpirit(s2, "p2", VANILLA, 1)
    assert(!hasSuperArmorAgainst(s2, zakuro2, ["red"]), "ソウルコアがリザーブだと自身に超装甲が付かない")
    assert(!hasSuperArmorAgainst(s2, lowSp2, ["red"]), "ソウルコアがリザーブだと味方にも超装甲が付かない")

    const s3 = game("f23_other")
    const zakuro3 = putSpirit(s3, "p2", ZAKURO, 1, false)
    const otherSc = putSpirit(s3, "p2", VANILLA, 1, true)
    assert(!hasSuperArmorAgainst(s3, zakuro3, ["red"]), "別スピリットにソウルコアがあっても超装甲が付かない")
    assert(!hasSuperArmorAgainst(s3, otherSc, ["red"]), "別スピリット自身にも超装甲が付かない")
}

console.log("=== 2. N6: 機巧獣ショウエン（【影武者】で対象になった効果による破壊/消滅→バトル終了後にアタックステップ終了） ===")
{
    const s = game("n6_destroy", true)
    const atk = putSpirit(s, "p1", HIGH_COST, 1)
    const scSp = putSpirit(s, "p2", VANILLA, 2, true)
    s.players.p2.hand = [SHOEN]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.battle !== null, "バトル中であること")

    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 4000 } }, scSp.instanceId, ["red"], "magic")
    answerKagemusha(s, "p2", "機巧獣ショウエン", 2)
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(s.players.p2.trashCards.includes(SHOEN), "ショウエンが破壊されてトラッシュにある")
    assert(s.endAttackStepAfterBattle === true, "Lv2のショウエンが影武者の対象になった効果で破壊され、バトル後アタックステップ終了が立つ")

    const sVan = game("n6_vanish", true)
    const atkVan = putSpirit(sVan, "p1", HIGH_COST, 1)
    const scSpVan = putSpirit(sVan, "p2", VANILLA, 2, true)
    sVan.players.p2.hand = [SHOEN]
    sVan.phase = "attack"
    act(sVan, "p1", { type: "attack", instanceId: atkVan.instanceId })

    resolveAction(sVan, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: 3 }, scSpVan.instanceId, ["purple"], "magic")
    answerKagemusha(sVan, "p2", "機巧獣ショウエン", 2)
    assert(sVan.pendingChoice === null, "選択待ちが残らない（消滅）")
    assert(sVan.players.p2.trashCards.includes(SHOEN), "ショウエンが消滅してトラッシュにある")
    assert(sVan.endAttackStepAfterBattle === true, "Lv2のショウエンが影武者の対象になった効果で消滅し、バトル後アタックステップ終了が立つ")

    const sLv1 = game("n6_lv1", true)
    const atkLv1 = putSpirit(sLv1, "p1", HIGH_COST, 1)
    const scSpLv1 = putSpirit(sLv1, "p2", VANILLA, 2, true)
    sLv1.players.p2.hand = [SHOEN]
    sLv1.phase = "attack"
    act(sLv1, "p1", { type: "attack", instanceId: atkLv1.instanceId })

    resolveAction(sLv1, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 4000 } }, scSpLv1.instanceId, ["red"], "magic")
    answerKagemusha(sLv1, "p2", "機巧獣ショウエン", 1)
    assert(sLv1.players.p2.trashCards.includes(SHOEN), "Lv1のショウエンが破壊される")
    assert(sLv1.endAttackStepAfterBattle === false, "Lv1ではアタックステップ終了は発揮しない")

    const sBp = game("n6_bp", true)
    const atkBp = putSpirit(sBp, "p1", HIGH_COST, 1)
    const scSpBp = putSpirit(sBp, "p2", VANILLA, 2, true)
    sBp.players.p2.hand = [SHOEN]
    sBp.phase = "attack"
    act(sBp, "p1", { type: "attack", instanceId: atkBp.instanceId })

    resolveAction(sBp, "p1", null, { type: "timedEffect", side: "opponent", count: 1, duration: "turn", content: [{ type: "bp", amount: -1000 }] }, scSpBp.instanceId, ["yellow"], "magic")
    answerKagemusha(sBp, "p2", "機巧獣ショウエン", 2)
    const shoenOnField = sBp.players.p2.field.spirits.find((x) => x.cardId === SHOEN)
    assert(shoenOnField !== undefined, "BP減少効果なのでショウエンは場に残る")
    while (sBp.isFlashTiming && sBp.battle) act(sBp, sBp.priorityPlayer, { type: "pass" })
    act(sBp, "p2", { type: "block", instanceId: shoenOnField!.instanceId })
    while (sBp.isFlashTiming && sBp.battle) act(sBp, sBp.priorityPlayer, { type: "pass" })
    assert(sBp.players.p2.trashCards.includes(SHOEN), "BP比較でショウエンが破壊される")
    assert(sBp.endAttackStepAfterBattle === false, "影武者で受けた効果そのものの破壊ではないためアタックステップ終了は立たない")

    const sOut = game("n6_out", true)
    const scSpOut = putSpirit(sOut, "p2", VANILLA, 2, true)
    sOut.players.p2.hand = [SHOEN]
    sOut.phase = "attack"
    assert(sOut.battle === null, "バトル外であること")
    resolveAction(sOut, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 4000 } }, scSpOut.instanceId, ["red"], "magic")
    answerKagemusha(sOut, "p2", "機巧獣ショウエン", 2)
    assert(sOut.players.p2.trashCards.includes(SHOEN), "バトル外でショウエンが破壊される")
    assert(sOut.endAttackStepAfterBattle === false, "バトル外なのでアタックステップ終了は立たない")

    const sNorm = game("n6_norm", false)
    const atkNorm = putSpirit(sNorm, "p1", HIGH_COST, 1)
    const shoenNorm = putSpirit(sNorm, "p2", SHOEN, 2)
    sNorm.phase = "attack"
    act(sNorm, "p1", { type: "attack", instanceId: atkNorm.instanceId })
    resolveAction(sNorm, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 4000 } }, shoenNorm.instanceId, ["red"], "magic")
    assert(sNorm.players.p2.trashCards.includes(SHOEN), "通常のショウエンが破壊される")
    assert(sNorm.endAttackStepAfterBattle === false, "影武者で対象になった効果ではないためアタックステップ終了は立たない")

    // 【影武者】で付け替えられた1枚目（同じ cardId・effectId）で生き残った後、同じカードの2枚目で付け替え無しに消滅したときは 033-2 が出ない
    const sReuse = game("n6_reuse", true)
    const atkReuse = putSpirit(sReuse, "p1", HIGH_COST, 1)
    putSpirit(sReuse, "p2", VANILLA, 2, true)
    sReuse.players.p1.hand = [GREEDY, GREEDY]
    sReuse.players.p1.reserve = 15
    sReuse.players.p2.hand = [SHOEN]
    sReuse.players.p2.reserve = 15
    sReuse.phase = "attack"
    act(sReuse, "p1", { type: "attack", instanceId: atkReuse.instanceId })
    assert(sReuse.isFlashTiming && sReuse.priorityPlayer === "p2", "アタック宣言後のフラッシュは守る側から")
    act(sReuse, "p2", { type: "pass" })
    act(sReuse, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answerKagemusha(sReuse, "p2", "機巧獣ショウエン", 4)
    const shoenReuse = sReuse.players.p2.field.spirits.find((x) => x.cardId === SHOEN)
    assert(shoenReuse !== undefined && shoenReuse.cores === 2, `1枚目の影武者受けでコア4→2となりLv2のまま場に残る（実際: ${shoenReuse?.cores}）`)
    assert(sReuse.endAttackStepAfterBattle === false, "1枚目では消滅していないのでアタックステップ終了は立たない")
    act(sReuse, "p2", { type: "pass" })
    act(sReuse, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    while (sReuse.pendingChoice !== null) {
        act(sReuse, sReuse.pendingChoice.pid, { type: "resolveChoice", instanceId: shoenReuse!.instanceId })
    }
    assert(sReuse.players.p2.trashCards.includes(SHOEN), "2枚目の同カード（付け替え無し）でLv2のショウエンが消滅する")
    assert(sReuse.endAttackStepAfterBattle === false, "同じ効果の2枚目でも【影武者】の付け替え無しならアタックステップ終了は立たない")

    // 同じ effectId で再入・再使用された効果で付け替え無しに破壊されたときも 033-2 が出ない（個体への effectId 記録方式だと偽陽性になる）
    const sSameId = game("n6_same_id", true)
    const atkSame = putSpirit(sSameId, "p1", HIGH_COST, 1)
    const scSpSame = putSpirit(sSameId, "p2", VANILLA, 2, true)
    sSameId.players.p2.hand = [SHOEN]
    sSameId.players.p2.reserve = 15
    sSameId.phase = "attack"
    act(sSameId, "p1", { type: "attack", instanceId: atkSame.instanceId })
    sSameId.resumeEffectId = "test-same-effect-id"
    resolveAction(sSameId, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: 2 }, scSpSame.instanceId, ["purple"], "magic")
    answerKagemusha(sSameId, "p2", "機巧獣ショウエン", 4)
    const shoenSame = sSameId.players.p2.field.spirits.find((x) => x.cardId === SHOEN)
    assert(shoenSame !== undefined && shoenSame.cores === 2, `1回目の影武者受けでコア4→2となりLv2で残る（実際: ${shoenSame?.cores}）`)
    sSameId.resumeEffectId = "test-same-effect-id"
    resolveAction(sSameId, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 4000 } }, shoenSame!.instanceId, ["red"], "magic")
    assert(sSameId.players.p2.trashCards.includes(SHOEN), "2回目の同effectId（付け替え無し）でLv2のショウエンが破壊される")
    assert(sSameId.endAttackStepAfterBattle === false, "同じeffectIdでも【影武者】の付け替え無しならアタックステップ終了は立たない")
}

console.log("=== 3. F24: ムシャリザード（reviveOnDestroy の手札アルティメット提示＋ボイド3コア＋状態維持） ===")
{
    const s = game("f24_rested", false)
    const musha = putSpirit(s, "p2", MUSHA, 2, true, true)
    s.players.p2.hand = [ULT4]
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, musha.instanceId, ["red"], "magic")
    const kept = s.players.p2.field.spirits.find((x) => x.instanceId === musha.instanceId)
    assert(kept !== undefined, "アルティメット提示でムシャリザードがフィールドに残る")
    assert(kept!.cores === 5, `ボイドから3コア置かれて5コアになる（実際: ${kept?.cores}）`)
    assert(kept!.isRested === true, "疲労状態を維持して残る")
    const sc2 = s.players.p2.soulCore
    assert(kept!.soulCoreOn === true && sc2?.zone === "instance" && sc2.instanceId === kept!.instanceId, "ソウルコアが乗ったまま残る")
    assert(s.players.p2.hand.includes(ULT4), "提示したアルティメットは手札に残る（Q5553）")

    const sRef = game("f24_refreshed", false)
    const mushaRef = putSpirit(sRef, "p2", MUSHA, 1, false, false)
    sRef.players.p2.hand = [ULT4]
    resolveAction(sRef, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, mushaRef.instanceId, ["red"], "magic")
    const keptRef = sRef.players.p2.field.spirits.find((x) => x.instanceId === mushaRef.instanceId)
    assert(keptRef !== undefined && keptRef.cores === 4 && keptRef.isRested === false, "回復状態を維持し3コア増えて残る")

    const sTwo = game("f24_two", false)
    const m1 = putSpirit(sTwo, "p2", MUSHA, 1, false, false)
    const m2 = putSpirit(sTwo, "p2", MUSHA, 1, false, true)
    sTwo.players.p2.hand = [ULT4]
    destroyTargetsBatch(
        sTwo,
        "p1",
        [
            { pid: "p2", instanceId: m1.instanceId },
            { pid: "p2", instanceId: m2.instanceId },
        ],
        { sourcePid: "p1", sourceType: "magic" },
    )
    assert(sTwo.players.p2.field.spirits.length === 2, "同時破壊で2体とも同じアルティメットを提示して残る（Q5554）")
    assert(m1.cores === 4 && m2.cores === 4, "2体ともボイドから3コアずつ増える")
    assert(sTwo.players.p2.hand.includes(ULT4), "提示した1枚は手札に残る")

    const sNoUlt = game("f24_noult", false)
    const mNoUlt = putSpirit(sNoUlt, "p2", MUSHA, 1)
    sNoUlt.players.p2.hand = [VANILLA]
    resolveAction(sNoUlt, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, mNoUlt.instanceId, ["red"], "magic")
    assert(sNoUlt.players.p2.field.spirits.length === 0 && sNoUlt.players.p2.trashCards.includes(MUSHA), "アルティメットが無ければ残せず破壊される")

    const sBat = game("f24_battle", false)
    const mBat = putSpirit(sBat, "p2", MUSHA, 1)
    sBat.players.p2.hand = [ULT4]
    destroySpirit(sBat, "p2", mBat.instanceId, "destroy", { bpCompare: true })
    assert(sBat.players.p2.field.spirits.length === 0 && sBat.players.p2.trashCards.includes(MUSHA), "バトルのBP比較破壊では残らない")

    const sDep = game("f24_deplete", false)
    const mDep = putSpirit(sDep, "p2", MUSHA, 1)
    sDep.players.p2.hand = [ULT4]
    resolveAction(sDep, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: 1 }, mDep.instanceId, ["purple"], "magic")
    assert(sDep.players.p2.field.spirits.length === 0 && sDep.players.p2.trashCards.includes(MUSHA), "消滅では残らない")

    const sDec = game("f24_decline", true)
    const mDec = putSpirit(sDec, "p2", MUSHA, 1)
    sDec.players.p2.hand = [ULT4]
    resolveAction(sDec, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, mDec.instanceId, ["red"], "magic")
    assert(sDec.pendingChoice?.pid === "p2", "残す確認が出ること")
    handleAction(sDec, "p2", { type: "resolveChoice" })
    assert(sDec.players.p2.field.spirits.length === 0 && sDec.players.p2.trashCards.includes(MUSHA), "断れば破壊される")
}

console.log("=== 4. BS33-X04: 戦国六武将センリュウカク（ソウルドライブでスピリット＋アルティメット両方をデッキの上に戻す） ===")
{
    const s = game("x04_sd", true)
    const senryu = putUltimate(s, "p1", SENRYU, 2, true)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const oppUlt = putUltimate(s, "p2", ULT4, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: senryu.instanceId })
    assert(s.pendingChoice?.pid === "p1", "通常効果とソウルドライブの選択が出ること")
    const sdOpt = s.pendingChoice!.options!.find((o) => o.includes("ソウルドライブ"))
    assert(sdOpt !== undefined, "ソウルドライブの選択肢があること")
    act(s, "p1", { type: "resolveChoice", option: sdOpt! })
    for (let guard = 0; guard < 10 && s.pendingChoice?.pid === "p1"; guard++) {
        if (s.pendingChoice.orderPick) {
            // 順番選択（#1784）は order で1回に全部返す（今の順のまま）
            act(s, "p1", { type: "resolveChoice", order: [...s.pendingChoice.orderPick.keys] })
        } else if (s.pendingChoice.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
        } else {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
        }
    }
    assert(s.players.p1.soulCore?.zone === "removed", "ソウルコアがゲームから除外される")
    assert(senryu.cores === 1, "センリュウカクのコアが1個（Lv3）になっても効果は最後まで解決される")
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットがデッキ上に戻る")
    assert(s.players.p2.field.ultimates.length === 0, "相手のアルティメットもデッキ上に戻る（bounce.ts 修正）")
    const top2 = s.players.p2.deck.slice(0, 2)
    assert(top2.includes(VANILLA) && top2.includes(ULT4), `デッキの上2枚に戻った2体が並んでいる（実際: ${top2.join(",")}）`)
    assert(oppSp.cardId === VANILLA && oppUlt.cardId === ULT4, "参照カード確認")

    const sNoSc = game("x04_nosc", false)
    const senryu2 = putUltimate(sNoSc, "p1", SENRYU, 2, false)
    putSpirit(sNoSc, "p2", VANILLA, 1)
    putUltimate(sNoSc, "p2", ULT4, 1)
    sNoSc.phase = "attack"
    act(sNoSc, "p1", { type: "attack", instanceId: senryu2.instanceId })
    assert(sNoSc.players.p1.soulCore?.zone === "reserve", "ソウルコアは除外されない")
    assert(sNoSc.players.p2.hand.length === 1, "通常効果で1体だけ手札に戻る")
    assert(sNoSc.players.p2.field.spirits.length + sNoSc.players.p2.field.ultimates.length === 1, "残る1体は場に残る")
}

console.log("=== 5. #1266: 【重装甲】はアルティメットの効果を防げない（センリュウカクのソウルドライブでレオが戻る） ===")
{
    assert(getCard(LEO).name === "獅機龍神ストライクヴルム・レオ" && getCard(LEO).cost === 8, "LEOはBS13-X04")
    const s = game("x04_leo_sd", true)
    const senryu = putUltimate(s, "p1", SENRYU, 2, true)
    putSpirit(s, "p2", LEO, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: senryu.instanceId })
    const sdOpt = s.pendingChoice!.options!.find((o) => o.includes("ソウルドライブ"))
    assert(sdOpt !== undefined, "ソウルドライブの選択肢があること")
    act(s, "p1", { type: "resolveChoice", option: sdOpt! })
    for (let guard = 0; guard < 10 && s.pendingChoice?.pid === "p1"; guard++) {
        if (s.pendingChoice.orderPick) {
            // 順番選択（#1784）は order で1回に全部返す（今の順のまま）
            act(s, "p1", { type: "resolveChoice", order: [...s.pendingChoice.orderPick.keys] })
        } else if (s.pendingChoice.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
        } else {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
        }
    }
    assert(s.players.p2.field.spirits.length === 0, "【重装甲：白】のレオも白アルティメットの効果でデッキ上に戻る")
    const top2 = s.players.p2.deck.slice(0, 2)
    assert(top2.includes(LEO) && top2.includes(VANILLA), `デッキの上2枚にレオとバニラが並んでいる（実際: ${top2.join(",")}）`)

    // 判定表の両側：重装甲はスピリット/ブレイヴ/ネクサス/マジックを防ぎ、アルティメットは防げない。
    // 超装甲（センリュウカク自身【超装甲：赤/紫/白/青】）はアルティメットも防ぐがブレイヴは防げない（Q841）
    const s2 = game("armor_table")
    const leo = putSpirit(s2, "p2", LEO, 1)
    const senryu2 = putUltimate(s2, "p2", SENRYU, 2)
    for (const sourceType of ["spirit", "brave", "nexus", "magic"] as const) {
        const r = boardResistanceAgainst(s2, "p2", leo, { op: "bounce", scope: "area", actorPid: "p1", sourceType, sourceColors: ["white"] })
        assert(r !== null && r.label.includes("重装甲"), `【重装甲：白】は白の${sourceType}の効果を防ぐ`)
    }
    assert(
        boardResistanceAgainst(s2, "p2", leo, { op: "bounce", scope: "area", actorPid: "p1", sourceType: "ultimate", sourceColors: ["white"] }) === null,
        "【重装甲：白】は白アルティメットの効果を防げない",
    )
    const rSuper = boardResistanceAgainst(s2, "p2", senryu2, { op: "bounce", scope: "area", actorPid: "p1", sourceType: "ultimate", sourceColors: ["white"] })
    assert(rSuper !== null && rSuper.label.includes("超装甲"), "【超装甲：白】は白アルティメットの効果も防ぐ")
    assert(
        boardResistanceAgainst(s2, "p2", senryu2, { op: "bounce", scope: "area", actorPid: "p1", sourceType: "brave", sourceColors: ["white"] }) === null,
        "【超装甲：白】は白ブレイヴの効果を防げない",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1423）")
