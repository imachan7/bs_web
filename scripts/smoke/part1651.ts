// smoke パート1651（BS35 u05：F8 効果召喚疲労の byEffectOnly/notOnlyColor・F9 相手トラッシュ凍結の opponentOnly/cardTypes・F10 opponentDrewByEffect の sourceTypes＋同弾カード）
import {
    assert,
    createGame,
    createInstance,
    draw,
    effectiveBp,
    enableSoulCore,
    fireFieldEventTriggers,
    fireSummonTrigger,
    fireTrigger,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    resolveMagic,
    runTurnStart,
    type GameState,
    type PlayerId,
} from "./helpers"
import { createSummoned } from "../../server/src/logic/summonInstance"
import { hasSuperArmorAgainst } from "../../shared/rules/armor"
import { trashCardEffectsDisabled, trashFrozen } from "../../shared/rules/constraints"
import { trashTakeableByEffect } from "../../server/src/logic/zones/trash"

const YURIKAMO = "BS35-026" // 癸の使徒ユリカモ（F8: summonExhausted byEffectOnly + notOnlyColor:"green"）
const HUSKY = "BS35-027" // シルフィードハスキー（F9: trashFrozen opponentOnly + cardTypes:["spirit"]）
const TENYOKUJU = "BS35-078" // 白雲に茂る天翼樹（F10: opponentDrewByEffect sourceTypes:["spirit"]）
const FOROFOLLOW = "BS35-032" // フォロフォロー（緑・爪鳥・バニラ・コスト6）
const FLAP_WING = "BS35-092" // フラップウィング（ソウルコア支払い分岐）
const SHIELD_SQUIRREL = "BS35-035" // シールド・スクーロル
const BIGHORN = "BS35-037" // ビッグホーンガード
const AIBERIXEN = "BS35-038" // 己械人アイベリクセン
const IMPERIZER = "BSC24-028" // 無双鉄神インペライザー
const ONMYODO = "BS32-011" // 陰陽童（ボイド→ライフ置換。Q5802）
const RED_SPIRIT = "BS01-002" // ライト・ブレイドラ（赤・コスト0）
const RED_GREEN = "BS23-009" // コーカサストリケラ（赤緑多色）
const MAGIC_CARD = "BS01-118" // フレイムダンス（赤マジック）

function setup(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F8：BS35-026 癸の使徒ユリカモ（相手の効果召喚で緑以外のスピリットを疲労召喚） ===")
{
    const s = setup("bs35-u05-f8")
    putSpirit(s, "p1", YURIKAMO, 1)

    // 1-a. 相手が効果で赤スピリットを召喚 → 疲労状態で召喚される（Q5792/Q5793/Q5794）
    const oppRedByEffect = createSummoned(s, "p2", RED_SPIRIT, 1, "hand", undefined, undefined, "p2")
    assert(oppRedByEffect.isRested === true, "相手が効果で赤スピリットを召喚すると疲労状態になる")

    // 1-b. 相手が通常召喚（byEffectActorPid なし）で赤スピリットを召喚 → 回復状態
    const oppRedNormal = createSummoned(s, "p2", RED_SPIRIT, 1, "hand")
    assert(oppRedNormal.isRested === false, "相手の通常召喚は回復状態のまま")

    // 1-c. 相手が効果で緑単色スピリットを召喚 → 回復状態
    const oppGreenByEffect = createSummoned(s, "p2", FOROFOLLOW, 1, "hand", undefined, undefined, "p2")
    assert(oppGreenByEffect.isRested === false, "相手が効果で緑単色スピリットを召喚すると回復状態")

    // 1-d. 相手が効果で緑を含む多色スピリット（赤/緑）を召喚 → 疲労状態（緑を含む多色も「緑以外」に入る。Q8271・2027-01-01 ユーザー確認）
    const oppMultiByEffect = createSummoned(s, "p2", RED_GREEN, 1, "hand", undefined, undefined, "p2")
    assert(oppMultiByEffect.isRested === true, "相手が効果で赤緑多色スピリットを召喚すると疲労状態")

    // 1-e. 自分（p1）の効果で相手（p2）に赤スピリットを召喚させる → 回復状態（Q5795）
    const oppRedByMyEffect = createSummoned(s, "p2", RED_SPIRIT, 1, "deck", undefined, undefined, "p1")
    assert(oppRedByMyEffect.isRested === false, "自分の効果で相手に赤スピリットを召喚させても疲労状態にならない（Q5795）")

    // 1-f. 自分（p1）が効果で赤スピリットを召喚 → opponentOnly のため回復状態
    const ownRedByEffect = createSummoned(s, "p1", RED_SPIRIT, 1, "hand", undefined, undefined, "p1")
    assert(ownRedByEffect.isRested === false, "自分が効果で赤スピリットを召喚しても回復状態のまま")
}

console.log("=== 2. F9：BS35-027 シルフィードハスキー（相手のトラッシュのスピリットのみ凍結） ===")
{
    const s = setup("bs35-u05-f9")
    const husky = putSpirit(s, "p1", HUSKY, 1)
    const oppLow = putSpirit(s, "p2", RED_SPIRIT, 1) // コスト0
    const oppHigh = putSpirit(s, "p2", FOROFOLLOW, 1) // コスト6

    // 2-a. 召喚時効果：コスト4以下の相手スピリットすべてを疲労、コスト6は残る
    fireSummonTrigger(s, "p1", husky)
    assert(oppLow.isRested === true, "召喚時効果でコスト4以下の相手スピリットが疲労する")
    assert(oppHigh.isRested === false, "コスト5以上の相手スピリットは疲労しない")

    // 2-b. トラッシュ凍結の範囲チェック（opponentOnly + cardTypes:["spirit"]）
    s.players.p2.trashCards.push(RED_SPIRIT, MAGIC_CARD)
    s.players.p1.trashCards.push(RED_SPIRIT)

    assert(trashFrozen(s, "p2", RED_SPIRIT) === true, "相手のトラッシュのスピリットカードは凍結されている")
    assert(trashCardEffectsDisabled(s, RED_SPIRIT, "p2") === true, "相手のトラッシュのスピリットカードは効果を使えない")
    assert(trashTakeableByEffect(s, RED_SPIRIT, "p2", "p2", null) === false, "相手のトラッシュのスピリットカードは効果で取り出せない")

    assert(trashFrozen(s, "p2", MAGIC_CARD) === false, "相手のトラッシュのマジックカードは凍結されない")
    assert(trashCardEffectsDisabled(s, MAGIC_CARD, "p2") === false, "相手のトラッシュのマジックカードは効果を使える")
    assert(trashTakeableByEffect(s, MAGIC_CARD, "p2", "p2", null) === true, "相手のトラッシュのマジックカードは効果で取り出せる")

    assert(trashFrozen(s, "p1", RED_SPIRIT) === false, "自分のトラッシュのスピリットカードは凍結されない")
    assert(trashCardEffectsDisabled(s, RED_SPIRIT, "p1") === false, "自分のトラッシュのスピリットカードは効果を使える")
    assert(trashTakeableByEffect(s, RED_SPIRIT, "p1", "p1", null) === true, "自分のトラッシュのスピリットカードは効果で取り出せる")

    // 2-c. 実際に moveCards でトラッシュ回収を試す
    const p2HandBefore = s.players.p2.hand.length
    resolveAction(s, "p2", null, {
        type: "moveCards",
        from: "trash",
        dest: "hand",
        count: 1,
        pick: { cardType: "spirit" },
    })
    assert(s.players.p2.hand.length === p2HandBefore, "相手は凍結されたトラッシュのスピリットを手札に回収できない")

    resolveAction(s, "p2", null, {
        type: "moveCards",
        from: "trash",
        dest: "hand",
        count: 1,
        pick: { cardType: "magic" },
    })
    assert(s.players.p2.hand.length === p2HandBefore + 1, "相手はトラッシュのマジックカードなら回収できる")

    const p1HandBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, {
        type: "moveCards",
        from: "trash",
        dest: "hand",
        count: 1,
        pick: { cardType: "spirit" },
    })
    assert(s.players.p1.hand.length === p1HandBefore + 1, "自分はトラッシュのスピリットカードを回収できる")
}

console.log("=== 3. F10：BS35-078 白雲に茂る天翼樹（相手がスピリットの効果でドローしたときのみ疲労） ===")
{
    const s = setup("bs35-u05-f10")
    // 3-a. 配置時効果（爪鳥なし→+1コア、爪鳥あり→+2コア）
    const res0 = s.players.p1.reserve
    const nx1 = putNexus(s, "p1", TENYOKUJU, 2)
    fireTrigger(s, "p1", nx1, "onDeploy")
    assert(s.players.p1.reserve === res0 + 1, "爪鳥なしで配置時はボイドからリザーブに+1コア")

    putSpirit(s, "p1", FOROFOLLOW, 1) // 爪鳥
    const res1 = s.players.p1.reserve
    const nx2 = putNexus(s, "p1", TENYOKUJU, 2)
    fireTrigger(s, "p1", nx2, "onDeploy")
    assert(s.players.p1.reserve === res1 + 2, "爪鳥ありで配置時はボイドからリザーブに+2コア")
    s.players.p1.field.nexuses = [nx1] // 天翼樹Lv2を1枚に絞る
    refreshLevelAsOverrides(s)

    // 3-b. Lv2 誘発：相手のスピリットの効果で2枚ドロー → 相手のスピリット2体を疲労
    const sp1 = putSpirit(s, "p2", RED_SPIRIT, 1)
    const sp2 = putSpirit(s, "p2", RED_SPIRIT, 1)
    const sp3 = putSpirit(s, "p2", RED_SPIRIT, 1)

    draw(s, "p2", 2, false, undefined, undefined, "spirit")
    // 選択待ちが2回（2体疲労）発生するので先頭を選び続ける
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
    const exhaustedAfterSpiritDraw = [sp1, sp2, sp3].filter((sp) => sp.isRested).length
    assert(exhaustedAfterSpiritDraw === 2, `スピリット効果で2枚ドローすると2体疲労する（実測: ${exhaustedAfterSpiritDraw}）`)

    // 3-c. 相手のマジックの効果で2枚ドロー → 発揮しない（残り1体は回復のまま）
    draw(s, "p2", 2, false, undefined, undefined, "magic")
    assert(s.pendingChoice === null, "マジック効果でのドローでは天翼樹Lv2は発揮しない")
    assert([sp1, sp2, sp3].filter((sp) => sp.isRested).length === 2, "マジック効果ドロー後は疲労数が増えない")

    // 3-d. 相手のネクサスの効果で1枚ドロー → 発揮しない
    draw(s, "p2", 1, false, undefined, undefined, "nexus")
    assert(s.pendingChoice === null, "ネクサス効果でのドローでは天翼樹Lv2は発揮しない")

    // 3-e. ドローステップの通常ドロー → 発揮しない
    draw(s, "p2", 1, true)
    assert(s.pendingChoice === null, "ドローステップのドローでは天翼樹Lv2は発揮しない")
}

console.log("=== 4. BS35-092 フラップウィング（ソウルコア支払いあり／なし） ===")
{
    // 4-a. ソウルコアなし：モード選択（1体疲労 or コスト4以下3体疲労）
    const s1 = setup("bs35-u05-flap-no-sc")
    s1.interactiveTargets = true
    putSpirit(s1, "p2", FOROFOLLOW, 1) // コスト6
    putSpirit(s1, "p2", RED_SPIRIT, 1) // コスト0
    resolveMagic(s1, "p1", FLAP_WING, "flash", undefined, true, undefined, undefined, true, undefined, false)
    assert(s1.pendingChoice?.kind === "option", "ソウルコアなしではモード選択が出る")

    // 4-b. ソウルコアあり：かわりに両方（1体疲労＋コスト4以下3体疲労）
    const s2 = setup("bs35-u05-flap-sc")
    s2.interactiveTargets = true
    const hi = putSpirit(s2, "p2", FOROFOLLOW, 1)
    const lo1 = putSpirit(s2, "p2", RED_SPIRIT, 1)
    const lo2 = putSpirit(s2, "p2", RED_SPIRIT, 1)
    const lo3 = putSpirit(s2, "p2", RED_SPIRIT, 1)
    resolveMagic(s2, "p1", FLAP_WING, "flash", undefined, true, undefined, undefined, true, undefined, true)
    // 最初の1体疲労で高コスト(hi)を選び、続けてコスト4以下3体(lo1..lo3)を疲労させる
    assert(s2.pendingChoice?.kind === "target", "ソウルコアありは1体目の疲労対象選択が出る")
    if (s2.pendingChoice?.kind === "target") {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: hi.instanceId })
    }
    for (let i = 0; i < 6 && s2.pendingChoice?.kind === "target"; i++) {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: s2.pendingChoice.candidates[0]! })
    }
    assert(hi.isRested && lo1.isRested && lo2.isRested && lo3.isRested, "ソウルコアありで1体＋コスト4以下3体の計4体が疲労する")
}

console.log("=== 5. BS35-038 己械人アイベリクセン / BSC24-028 無双鉄神インペライザー（Q5802：ソウルコア召喚で陰陽童バウンス時の同時処理） ===")
{
    // 5-a. BS35-038 非対話：ソウルコア召喚で陰陽童を戻すとライフから置かれる
    const s = setup("bs35-u05-aiberixen")
    enableSoulCore(s)
    const onmyodo = putSpirit(s, "p2", ONMYODO, 1)
    const lifeBefore = s.players.p1.life
    const aiberixen = putSpirit(s, "p1", AIBERIXEN, 1)
    const coresBefore = aiberixen.cores

    fireSummonTrigger(s, "p1", aiberixen, false, undefined, false, true)
    assert(!s.players.p2.field.spirits.includes(onmyodo), "陰陽童は手札に戻る")
    assert(aiberixen.cores === coresBefore + 1, "自分の白スピリットにコアが1個置かれる")
    assert(s.players.p1.life === lifeBefore - 1, "同時処理のため陰陽童の置換が働き、ボイドでなくライフから置かれる（Q5802）")

    // 5-b. BS35-038 対話あり：手札に戻す相手スピリット→コアを置く自分の白スピリットの順に選び、再開後に同時解決
    const si = setup("bs35-u05-aiberixen-interactive")
    enableSoulCore(si)
    si.interactiveTargets = true
    const oppOnmyodo = putSpirit(si, "p2", ONMYODO, 1)
    const oppOther = putSpirit(si, "p2", RED_SPIRIT, 1)
    const ownWhite1 = putSpirit(si, "p1", AIBERIXEN, 1)
    const ownWhite2 = putSpirit(si, "p1", SHIELD_SQUIRREL, 1)
    const lifeBeforeI = si.players.p1.life
    const coresBeforeI = ownWhite2.cores

    fireSummonTrigger(si, "p1", ownWhite1, false, undefined, false, true)
    assert(si.pendingChoice?.kind === "target" && si.pendingChoice.candidates.includes(oppOnmyodo.instanceId) && si.pendingChoice.candidates.includes(oppOther.instanceId), "1回目の選択は手札に戻す相手のスピリット")
    if (si.pendingChoice?.kind === "target") {
        handleAction(si, "p1", { type: "resolveChoice", instanceId: oppOnmyodo.instanceId })
    }
    assert(si.pendingChoice?.kind === "target" && si.pendingChoice.candidates.includes(ownWhite1.instanceId) && si.pendingChoice.candidates.includes(ownWhite2.instanceId), "2回目の選択はコアを置く自分の白スピリット")
    if (si.pendingChoice?.kind === "target") {
        handleAction(si, "p1", { type: "resolveChoice", instanceId: ownWhite2.instanceId })
    }
    assert(si.pendingChoice === null, "両方選び終えると同時解決が完了する")
    assert(!si.players.p2.field.spirits.includes(oppOnmyodo) && si.players.p2.field.spirits.includes(oppOther), "選んだ陰陽童のみが手札に戻る")
    assert(ownWhite2.cores === coresBeforeI + 1, "選んだ自分の白スピリットにコアが1個置かれる")
    assert(si.players.p1.life === lifeBeforeI - 1, "対話ありでも同時処理のためライフから置かれる（Q5802）")

    // 5-c. BS35-038 ソウルコアなし：バウンスのみでコアは置かれない
    const sno = setup("bs35-u05-aiberixen-nosc")
    enableSoulCore(sno)
    const oppNo = putSpirit(sno, "p2", ONMYODO, 1)
    const aibNo = putSpirit(sno, "p1", AIBERIXEN, 1)
    const lifeNo = sno.players.p1.life
    const coresNo = aibNo.cores
    fireSummonTrigger(sno, "p1", aibNo, false, undefined, false, false)
    assert(!sno.players.p2.field.spirits.includes(oppNo), "ソウルコアなしでも陰陽童は手札に戻る")
    assert(aibNo.cores === coresNo && sno.players.p1.life === lifeNo, "ソウルコアなしではコアは置かれずライフも減らない")

    // 5-d. BSC24-028 無双鉄神インペライザー：ソウルコア召喚で陰陽童を戻すと、このスピリット以外にライフから置かれる（Q5802）
    const sb = setup("bs35-u05-imperizer")
    enableSoulCore(sb)
    const oppB = putSpirit(sb, "p2", ONMYODO, 1)
    const allyB = putSpirit(sb, "p1", RED_SPIRIT, 1)
    const impB = putSpirit(sb, "p1", IMPERIZER, 1)
    const lifeBeforeB = sb.players.p1.life
    const allyCoresBeforeB = allyB.cores

    fireSummonTrigger(sb, "p1", impB, false, undefined, false, true)
    assert(!sb.players.p2.field.spirits.includes(oppB), "BSC24-028 でも陰陽童は手札に戻る")
    assert(allyB.cores === allyCoresBeforeB + 1, "BSC24-028 はこのスピリット以外の自分のスピリットにコアを1個置く")
    assert(sb.players.p1.life === lifeBeforeB - 1, "BSC24-028 も同時処理のためボイドでなくライフから置かれる（Q5802）")
}

console.log("=== 6. BS35-035 シールド・スクーロル / BS35-037 ビッグホーンガード ===")
{
    const s = setup("bs35-u05-white")
    const sq = putSpirit(s, "p1", SHIELD_SQUIRREL, 1)
    const bh = putSpirit(s, "p1", BIGHORN, 2) // Lv2
    const oppAtk = putSpirit(s, "p2", RED_SPIRIT, 1)

    // ブロック時 BP+
    s.battle = {
        attackerInstanceId: oppAtk.instanceId,
        attackerPid: "p2",
        blockerInstanceId: sq.instanceId,
        blockerPid: "p1",
        step: "battle",
        flashPassed: { p1: false, p2: false },
    } as never
    assert(effectiveBp(s, "p1", sq) === 2000 + 4000, "シールド・スクーロルはブロック時BP+4000")
    s.battle = null

    // ビッグホーンガード：Lv2 超装甲：紫/青 ＆ 相手スピリットアタック時に回復
    assert(hasSuperArmorAgainst(s, bh, ["purple"]) === true, "ビッグホーンガードLv2は紫に超装甲を持つ")
    assert(hasSuperArmorAgainst(s, bh, ["blue"]) === true, "ビッグホーンガードLv2は青に超装甲を持つ")
    assert(hasSuperArmorAgainst(s, bh, ["red"]) === false, "ビッグホーンガードLv2は赤には超装甲を持たない")

    bh.isRested = true
    s.turnPlayer = "p2"
    s.phase = "attack"
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p2", inst: oppAtk })
    assert(!(bh.isRested as boolean), "相手のアタックステップに相手スピリットがアタックするとビッグホーンガードが回復する")
}

console.log("すべてのチェックに合格しました 🎉（part1651）")
