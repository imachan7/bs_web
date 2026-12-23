// smoke パート1895（BS41 u14：紫4枚 BS41-015・017・018・086 と足した部品4つの確認）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { fireSummonSequence } from "../../server/src/logic/summon"
import { magicEffectiveColors } from "../../shared/cost"

const C015 = "BS41-015" // 勇輝ヘルソーサラー（紫・コスト3・輝属/呪鬼）
const C017 = "BS41-017" // トゥーバイトスネーク（紫・コスト4・妖蛇）
const C018 = "BS41-018" // 魔界剣士ザルツェルク（紫・コスト4・呪鬼）
const C086 = "BS41-086" // ブレイヴサクリファイス（紫・マジック・コスト3）

const KIZOKU = "BS40-003" // 勇輝ヒートホーンドラゴン（赤・コスト3・輝属/翼竜）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・合体条件：コスト3以上）
const ARMOR_P = "BS02-045" // 【装甲：紫】を持つ白・コスト6スピリット
const KOURIN1 = "BS40-008" // 《煌臨》持ちスピリット1（赤・コスト5）
const KOURIN2 = "BS40-009" // 《煌臨》持ちスピリット2（赤・コスト7・Lv1 BP7000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C015).name === "勇輝ヘルソーサラー" && getCard(C015).type === "spirit" && getCard(C015).cost === 3, "BS41-015")
    assert(getCard(C017).name === "トゥーバイトスネーク" && getCard(C017).type === "spirit" && getCard(C017).cost === 4, "BS41-017")
    assert(getCard(C018).name === "魔界剣士ザルツェルク" && getCard(C018).type === "spirit" && getCard(C018).cost === 4, "BS41-018")
    assert(getCard(C086).name === "ブレイヴサクリファイス" && getCard(C086).type === "magic" && getCard(C086).cost === 3, "BS41-086")
    assert(getCard(KIZOKU).family.includes("輝属"), "KIZOKU は輝属")
    assert(getCard(BRAVE).type === "brave", "BRAVE はブレイヴ")
    assert(getCard(ARMOR_P).cost === 6 && getCard(ARMOR_P).type === "spirit", "ARMOR_P はコスト6スピリット")
    assert(getCard(KOURIN1).effects.some((e) => e.kind === "kourin"), "KOURIN1 は煌臨持ち")
    assert(getCard(KOURIN2).effects.some((e) => e.kind === "kourin"), "KOURIN2 は煌臨持ち")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. BS41-015（e1a 召喚時・e1b 破壊時）：combinedBrave と countCounter ===")
{
    // 1a. 召喚時：輝属が2体（既存1体＋召喚した015自身）→ 合体中のブレイヴ2つを破壊、スピリット状態のブレイヴは残る
    const s = game("c015-summon-2")
    put(s, "p1", KIZOKU, 1)
    const h1 = put(s, "p2", KOURIN1, 1)
    const h2 = put(s, "p2", KOURIN1, 1)
    attachBrave(s, "p2", h1, BRAVE)
    attachBrave(s, "p2", h2, BRAVE)
    const spiritBrave = put(s, "p2", BRAVE, 1) // スピリット状態のブレイヴ
    s.players.p1.hand = [C015]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "015召喚が通る")
    assert(s.players.p2.field.combinedBraves.length === 0, "輝属2体で合体中のブレイヴ2つが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === spiritBrave.instanceId), "スピリット状態のブレイヴは破壊されない")

    // 1b. 召喚時（対話あり）：候補に合体中ブレイヴだけが出て、スピリット状態のブレイヴは出ない
    const sInt = game("c015-interactive", true)
    const ih1 = put(sInt, "p2", KOURIN1, 1)
    const ih2 = put(sInt, "p2", KOURIN1, 1)
    const ib1 = attachBrave(sInt, "p2", ih1, BRAVE)
    const ib2 = attachBrave(sInt, "p2", ih2, BRAVE)
    const iSpiritBrave = put(sInt, "p2", BRAVE, 1)
    sInt.players.p1.hand = [C015]
    const errInt = handleAction(sInt, "p1", { type: "summon", handIndex: 0 })
    assert(errInt === null, "対話召喚が通る")
    assert(sInt.pendingChoice !== null && sInt.pendingChoice.kind === "target", "合体ブレイヴ2つから選ぶ選択待ち")
    assert(
        sInt.pendingChoice!.candidates.length === 2 &&
            sInt.pendingChoice!.candidates.includes(ib1.instanceId) &&
            sInt.pendingChoice!.candidates.includes(ib2.instanceId) &&
            !sInt.pendingChoice!.candidates.includes(iSpiritBrave.instanceId),
        "候補は合体中ブレイヴ2つのみ（スピリット状態のブレイヴは選べない）",
    )
    const pickErr = handleAction(sInt, "p1", { type: "resolveChoice", instanceId: ib2.instanceId })
    assert(pickErr === null, "2つ目の合体ブレイヴを選択できた")
    assert(sInt.players.p2.field.combinedBraves.length === 1 && sInt.players.p2.field.combinedBraves[0]!.instanceId === ib1.instanceId, "選んだ合体ブレイヴだけ破壊された")
    assert(sInt.players.p2.field.spirits.some((sp) => sp.instanceId === iSpiritBrave.instanceId), "スピリット状態のブレイヴは残る")

    // 1c. 破壊時：輝属が015自身だけ → 破壊時は自分自身を数えないのでカウント0で不発
    const sDes0 = game("c015-destroy-self-only")
    const selfOnly = put(sDes0, "p1", C015, 1)
    const dh = put(sDes0, "p2", KOURIN1, 1)
    attachBrave(sDes0, "p2", dh, BRAVE)
    destroySpirit(sDes0, "p1", selfOnly.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sDes0.players.p2.field.combinedBraves.length === 1, "破壊時は自分自身を数えないため0体→破壊されない")

    // 1d. 破壊時：ほかに輝属が1体いる → 1体ぶんだけ合体中ブレイヴ1つを破壊（2つ目は残る）
    const sDes1 = game("c015-destroy-with-ally")
    put(sDes1, "p1", KIZOKU, 1)
    const selfWithAlly = put(sDes1, "p1", C015, 1)
    const dh1 = put(sDes1, "p2", KOURIN1, 1)
    const dh2 = put(sDes1, "p2", KOURIN1, 1)
    attachBrave(sDes1, "p2", dh1, BRAVE)
    attachBrave(sDes1, "p2", dh2, BRAVE)
    destroySpirit(sDes1, "p1", selfWithAlly.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sDes1.players.p2.field.combinedBraves.length === 1, "破壊時は自分以外の輝属1体ぶんだけ破壊し1つ残る")
}

console.log("=== 2. BS41-017（e1 召喚時）：selfSummonedByEffect: 'any' ===")
{
    // 2a. 自分の効果で召喚 → コア1個リザーブ＋1枚ドロー
    const sOwn = game("c017-own-effect")
    const oppSp1 = put(sOwn, "p2", VANILLA, 2)
    sOwn.players.p1.hand = [C017]
    resolveAction(sOwn, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { cardType: "spirit" } })
    assert(oppSp1.cores === 1, "自分の効果で召喚：相手スピリットのコア1個をリザーブへ")
    assert(sOwn.players.p1.hand.length === 1, "自分の効果で召喚：1枚ドローする")

    // 2b. 相手の効果で召喚 → コア1個リザーブ＋1枚ドロー
    const sOpp = game("c017-opp-effect")
    const oppSp2 = put(sOpp, "p2", VANILLA, 2)
    const instOpp = createInstance(C017, sOpp.turn, 1, "freeEffect", "hand")
    instOpp.summonedByEffectActor = "p2"
    sOpp.players.p1.field.spirits.push(instOpp)
    sOpp.players.p1.hand = []
    fireSummonSequence(sOpp, "p1", instOpp)
    assert(oppSp2.cores === 1, "相手の効果で召喚：相手スピリットのコア1個をリザーブへ")
    assert(sOpp.players.p1.hand.length === 1, "相手の効果で召喚：1枚ドローする")

    // 2c. 通常の召喚 → コア1個リザーブのみ、ドローしない
    const sNorm = game("c017-normal")
    const oppSp3 = put(sNorm, "p2", VANILLA, 2)
    sNorm.players.p1.hand = [C017]
    const errNorm = handleAction(sNorm, "p1", { type: "summon", handIndex: 0 })
    assert(errNorm === null, "通常召喚が通る")
    assert(oppSp3.cores === 1, "通常召喚：相手スピリットのコア1個をリザーブへ")
    assert(sNorm.players.p1.hand.length === 0, "通常召喚：ドローしない")
}

console.log("=== 3. BS41-018（e1 破壊時残り・e2 Lv3アタック時）：trashCardsToHand count: 1 ===")
{
    // 3a. 相手の効果で破壊 → トラッシュの《煌臨》持ちスピリット1枚を手札に戻して疲労状態で残る
    const sEff = game("c018-opp-effect")
    const sp = put(sEff, "p1", C018, 1)
    sEff.players.p1.trashCards = [KOURIN1, VANILLA]
    sEff.players.p1.hand = []
    destroySpirit(sEff, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sEff.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "相手の効果で破壊：フィールドに残る")
    assert(sp.isRested === true, "疲労状態で残る")
    assert(sEff.players.p1.hand.includes(KOURIN1) && !sEff.players.p1.trashCards.includes(KOURIN1), "《煌臨》持ち1枚が手札に戻った")
    assert(sEff.players.p1.trashCards.includes(VANILLA), "非《煌臨》はトラッシュに残る")

    // 3b. BPを比べる破壊でも残れる
    const sBp = game("c018-bp-battle")
    const atk = put(sBp, "p1", C018, 1) // Lv1 BP4000
    const blk = put(sBp, "p2", KOURIN2, 1) // Lv1 BP7000
    sBp.players.p1.trashCards = [KOURIN1]
    sBp.players.p1.hand = []
    handleAction(sBp, "p1", { type: "nextPhase" })
    handleAction(sBp, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(sBp, "p2", { type: "pass" })
    handleAction(sBp, "p1", { type: "pass" })
    handleAction(sBp, "p2", { type: "block", instanceId: blk.instanceId })
    handleAction(sBp, "p2", { type: "pass" })
    handleAction(sBp, "p1", { type: "pass" })
    assert(sBp.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "BP比べの破壊でもフィールドに残る")
    assert(atk.isRested === true && sBp.players.p1.hand.includes(KOURIN1), "疲労状態で残り《煌臨》持ちが手札に戻る")

    // 3c. 対話あり・候補2枚 → 確認に答えたあとトラッシュの2枚から1枚を選んで再開
    const sInt = game("c018-interactive-2", true)
    const spInt = put(sInt, "p1", C018, 1)
    sInt.players.p1.trashCards = [VANILLA, KOURIN1, KOURIN2]
    sInt.players.p1.hand = []
    destroySpirit(sInt, "p1", spInt.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sInt.pendingChoice !== null && sInt.pendingChoice.reviveConfirm !== undefined, "まず復活確認が出る")
    const c1 = handleAction(sInt, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(c1 === null, "復活確認に承諾")
    assert(
        sInt.pendingChoice !== null &&
            sInt.pendingChoice.kind === "card" &&
            sInt.pendingChoice.cardZone === "trash" &&
            sInt.pendingChoice.cardIndices?.length === 2 &&
            sInt.pendingChoice.cardIndices.includes(1) &&
            sInt.pendingChoice.cardIndices.includes(2),
        "トラッシュの《煌臨》持ち2枚だけを選ぶ選択待ちが出る",
    )
    const c2 = handleAction(sInt, "p1", { type: "resolveChoice", cardIndex: 2 }) // KOURIN2 を選択
    assert(c2 === null, "2枚目を選択して再開できた")
    assert(sInt.pendingChoice === null, "選択待ちが解消された")
    assert(sInt.players.p1.field.spirits.some((x) => x.instanceId === spInt.instanceId) && spInt.isRested, "疲労状態でフィールドに残る")
    assert(sInt.players.p1.hand.length === 1 && sInt.players.p1.hand[0] === KOURIN2, "選んだ KOURIN2 だけが手札に戻った")
    assert(sInt.players.p1.trashCards.includes(KOURIN1) && sInt.players.p1.trashCards.includes(VANILLA), "選ばなかった KOURIN1 と VANILLA はトラッシュに残る")

    // 3d. 動かない：トラッシュに《煌臨》持ちスピリットが無い（対話でも確認が出ない）
    const sNo = game("c018-no-kourin", true)
    const spNo = put(sNo, "p1", C018, 1)
    sNo.players.p1.trashCards = [VANILLA]
    destroySpirit(sNo, "p1", spNo.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sNo.pendingChoice === null, "候補が無いので確認を出さない")
    assert(!sNo.players.p1.field.spirits.some((x) => x.instanceId === spNo.instanceId), "残れず破壊される")

    // 3e. 動かない：自分の効果で破壊されたとき
    const sOwn = game("c018-own-destroy", true)
    const spOwn = put(sOwn, "p1", C018, 1)
    sOwn.players.p1.trashCards = [KOURIN1]
    destroySpirit(sOwn, "p1", spOwn.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(sOwn.pendingChoice === null, "自分の効果による破壊では確認を出さない")
    assert(!sOwn.players.p1.field.spirits.some((x) => x.instanceId === spOwn.instanceId), "自分の効果では残れない")

    // 3f. e2（Lv3アタック時）：Lv3で疲労相手1体を破壊／Lv2では発揮しない
    const sLv3 = game("c018-e2-lv3")
    const spLv3 = put(sLv3, "p1", C018, 3) // Lv3 (維持3)
    const restedOpp = put(sLv3, "p2", VANILLA, 1)
    restedOpp.isRested = true
    const readyOpp = put(sLv3, "p2", VANILLA, 1)
    handleAction(sLv3, "p1", { type: "nextPhase" })
    handleAction(sLv3, "p1", { type: "attack", instanceId: spLv3.instanceId })
    assert(!sLv3.players.p2.field.spirits.some((x) => x.instanceId === restedOpp.instanceId), "Lv3アタック時：疲労状態の相手スピリットを破壊")
    assert(sLv3.players.p2.field.spirits.some((x) => x.instanceId === readyOpp.instanceId), "回復状態の相手スピリットは破壊しない")

    const sLv2 = game("c018-e2-lv2")
    const spLv2 = put(sLv2, "p1", C018, 2) // Lv2
    const restedOpp2 = put(sLv2, "p2", VANILLA, 1)
    restedOpp2.isRested = true
    handleAction(sLv2, "p1", { type: "nextPhase" })
    handleAction(sLv2, "p1", { type: "attack", instanceId: spLv2.instanceId })
    assert(sLv2.players.p2.field.spirits.some((x) => x.instanceId === restedOpp2.instanceId), "Lv2ではアタック時破壊は発揮しない")
}

console.log("=== 4. BS41-086（e1 フラッシュ）：magic.colorless とブレイヴ破壊＋ドロー ===")
{
    // 4a. 【装甲：紫】を持つ合体スピリットのブレイヴを破壊して1枚ドロー（Q25536）。軽減計算は紫が効く
    const s = game("c086-armor-purple")
    put(s, "p1", C015, 1) // 紫シンボル1つ（軽減の確認用）
    const armorHost = put(s, "p2", ARMOR_P, 1) // Lv1【装甲：紫】
    attachBrave(s, "p2", armorHost, BRAVE)
    const card86 = getCard(C086)
    assert(magicEffectiveColors(s, "p1", card86).length === 0, "magicEffectiveColors は無色（[]）を返す")
    assert(effectiveCost(s, "p1", card86) === 2, "軽減やコスト計算には効かない（紫1軽減でコスト3→2）")
    s.players.p1.hand = [C086]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, "フラッシュ使用が通る")
    assert(s.players.p2.field.combinedBraves.length === 0, "【装甲：紫】を持つ合体スピリットのブレイヴを破壊できた")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === armorHost.instanceId), "ホストは無傷で残る")
    assert(s.players.p1.hand.length === 1, "破壊したので1枚ドローした")

    // 4a'. 色のある効果（紫の015）は、ホストの【装甲：紫】で防がれる。ホストに【装甲】が無いブレイヴだけが破壊される
    const sArm = game("c015-armor-purple")
    put(sArm, "p1", KIZOKU, 1)
    const armored = put(sArm, "p2", ARMOR_P, 1)
    const plain = put(sArm, "p2", KOURIN1, 1)
    const kept = attachBrave(sArm, "p2", armored, BRAVE)
    attachBrave(sArm, "p2", plain, BRAVE)
    sArm.players.p1.hand = [C015]
    handleAction(sArm, "p1", { type: "summon", handIndex: 0 })
    assert(sArm.players.p2.field.combinedBraves.length === 1 && sArm.players.p2.field.combinedBraves[0]!.instanceId === kept.instanceId, "【装甲：紫】を持つホストのブレイヴは紫の効果で破壊されない")

    // 4b. スピリット状態のブレイヴも破壊して1枚ドロー（Q25537）
    const sSp = game("c086-spirit-brave")
    const spBrave = put(sSp, "p2", BRAVE, 1)
    sSp.players.p1.hand = [C086]
    const errSp = handleAction(sSp, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errSp === null, "スピリット状態のブレイヴへの使用が通る")
    assert(!sSp.players.p2.field.spirits.some((x) => x.instanceId === spBrave.instanceId), "スピリット状態のブレイヴを破壊できた")
    assert(sSp.players.p1.hand.length === 1, "破壊したので1枚ドローした")

    // 4c. 動かない：ブレイヴが無ければ破壊できずドローしない
    const sNone = game("c086-no-brave")
    put(sNone, "p2", VANILLA, 1)
    sNone.players.p1.hand = []
    const effect86 = card86.effects.find((e) => e.kind === "magic")!
    resolveAction(sNone, "p1", null, effect86.action, undefined, [], "magic", undefined, undefined, C086)
    assert(sNone.players.p1.hand.length === 0, "ブレイヴが無ければドローしない")
}

console.log("すべてのチェックに合格しました 🎉（part1895）")
