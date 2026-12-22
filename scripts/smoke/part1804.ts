// smoke パート1804（BS39 u12：N8 targetNegateByExhaust・F20 noSummonTriggerByCost の nexusMaxCost・F21 triggerCounterSummon の uTriggerAttackerCost・BS39-043/RV019/RV020/RV023）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { noSummonTriggerByCost } from "../../shared/rules/constraints"

const COLLIE = "BS39-043" // 甲戌兵ツインヘッドコリー（青・コスト4）
const CONDRAD = "BS39-RV019" // 大地の狩人コンドラッド（青・コスト3・Lv2コア3）
const CENTAUR = "BS39-RV020" // ケンタウロス・ゴレム（青・コスト4・【トリガーカウンター】）
const ARGO = "BS39-RV023" // 古代戦艦アルゴ・ゴレム（青・コスト10・Lv2コア5）

const VANILLA_C1 = "BS01-002" // ロクケラトプス（赤・コスト1）
const SPIRIT_C2 = "BS01-003" // テラノセイバー（赤・コスト2）
const GREEN_C0 = "BS01-050" // ビートビートル（緑・コスト0・緑シンボル）
const NEXUS_OTHER = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const NEXUS_C3_DEPLOY = "BS25-069" // コスト3・配置時ありネクサス
const NEXUS_C5_DEPLOY = "BS09-066" // 目覚める要塞城（青・ネクサス・コスト5・配置時あり）
const BRAVE_C3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3）
const ULT_C7 = "BS24-X03" // アルティメット・ジークフリーデン（コスト7・Uトリガー）
const SHIP_1 = "BS10-094" // 未完成の古代戦艦：竜骨
const SHIP_2 = "BS11-072" // 未完成の古代戦艦：船尾
const SHIP_3 = "BS12-071" // 未完成の古代戦艦：帆
const SHIP_4 = "BS13-072" // 未完成の古代戦艦：羅針盤

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(COLLIE).name === "甲戌兵ツインヘッドコリー" && getCard(COLLIE).cost === 4, "BS39-043")
    assert(getCard(CONDRAD).name === "大地の狩人コンドラッド" && getCard(CONDRAD).cost === 3, "BS39-RV019")
    assert(getCard(CENTAUR).name === "ケンタウロス・ゴレム" && getCard(CENTAUR).cost === 4, "BS39-RV020")
    assert(getCard(ARGO).name === "古代戦艦アルゴ・ゴレム" && getCard(ARGO).cost === 10, "BS39-RV023")
    assert(getCard(ULT_C7).type === "ultimate" && getCard(ULT_C7).cost === 7, "BS24-X03 はコスト7のアルティメット")
    assert(getCard(NEXUS_C3_DEPLOY).type === "nexus" && getCard(NEXUS_C3_DEPLOY).cost === 3, "BS25-069 はコスト3ネクサス")
    assert(getCard(NEXUS_C5_DEPLOY).type === "nexus" && getCard(NEXUS_C5_DEPLOY).cost === 5, "BS09-066 はコスト5ネクサス")
    assert(getCard(BRAVE_C3).type === "brave" && getCard(BRAVE_C3).cost === 3, "BS10-061 はコスト3ブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_C1)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_C1)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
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

console.log("=== 1. F20: BS39-RV019 noSummonTriggerByCost の nexusMaxCost ===")
{
    const s = game("f20")
    putSpirit(s, "p1", CONDRAD, 1) // Lv1
    const cheapSpirit = createInstance(SPIRIT_C2, s.turn, 1) // コスト2スピリット
    const priceySpirit = createInstance(COLLIE, s.turn, 1) // コスト4スピリット
    const cheapNexus = createInstance(NEXUS_C3_DEPLOY, s.turn, 0) // コスト3ネクサス
    const priceyNexus = createInstance(NEXUS_C5_DEPLOY, s.turn, 0) // コスト5ネクサス
    const cheapBrave = createInstance(BRAVE_C3, s.turn, 1) // コスト3ブレイヴ
    const ult = createInstance(ULT_C7, s.turn, 3) // アルティメット

    // 動く場面：コスト3以下のスピリット召喚時とコスト3以下のネクサス配置時を止める（両陣営）
    assert(noSummonTriggerByCost(s, cheapSpirit, "p1", false) === true, "自分のコスト2スピリット召喚時を止める")
    assert(noSummonTriggerByCost(s, cheapSpirit, "p2", false) === true, "相手のコスト2スピリット召喚時を止める")
    assert(noSummonTriggerByCost(s, cheapNexus, "p1", true) === true, "自分のコスト3ネクサス配置時を止める")
    assert(noSummonTriggerByCost(s, cheapNexus, "p2", true) === true, "相手のコスト3ネクサス配置時を止める")

    // 動かない場面：コスト4以上のスピリット・コスト5のネクサス・ブレイヴ・アルティメットは止めない
    assert(noSummonTriggerByCost(s, priceySpirit, "p2", false) === false, "コスト4スピリット召喚時は止めない")
    assert(noSummonTriggerByCost(s, priceyNexus, "p2", true) === false, "コスト5ネクサス配置時は止めない")
    assert(noSummonTriggerByCost(s, cheapBrave, "p2", false) === false, "コスト3ブレイヴ召喚時は止めない")
    assert(noSummonTriggerByCost(s, ult, "p2", false) === false, "アルティメット召喚時は止めない")
}

console.log("=== 2. N8: BS39-RV019 targetNegateByExhaust（非対話・対話・動かない場面） ===")
{
    // 2a. 動く場面（非対話）：回復状態のLv2が相手スピリット効果の対象になると、自身を疲労させて破壊を受けない
    const s = game("n8-auto", false)
    const condrad = putSpirit(s, "p1", CONDRAD, 3) // Lv2
    const foe = putSpirit(s, "p2", VANILLA_C1, 1)
    resolveAction(s, "p2", foe, { type: "destroy", count: 1 }, condrad.instanceId, ["red"], "spirit", undefined, undefined, foe.cardId)
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === condrad.instanceId), "非対話：疲労して破壊を受けない")
    assert(condrad.isRested === true, "非対話：コストとして疲労状態になる")

    // 2b. 動く場面（対話あり・疲労させるを選ぶ）：PendingChoice が立ち、選択後に再開して破壊を受けない
    const sPay = game("n8-interactive-pay", true)
    const condradPay = putSpirit(sPay, "p1", CONDRAD, 3)
    const foePay = putSpirit(sPay, "p2", VANILLA_C1, 1)
    resolveAction(sPay, "p2", foePay, { type: "destroy", count: 1 }, condradPay.instanceId, ["red"], "spirit", undefined, undefined, foePay.cardId)
    assert(sPay.pendingChoice !== null && sPay.pendingChoice.kind === "option", "対話：確認の選択肢が立つ")
    assert(sPay.pendingChoice?.pid === "p1", "対話：選ぶのは守る側（p1）")
    handleAction(sPay, "p1", { type: "resolveChoice", option: "疲労させる" })
    assert(sPay.pendingChoice === null, "対話（疲労させる）：再開が完了する")
    assert(sPay.players.p1.field.spirits.some((i) => i.instanceId === condradPay.instanceId), "対話（疲労させる）：場に残る")
    assert(condradPay.isRested === true, "対話（疲労させる）：疲労状態になる")

    // 2c. 対話あり・効果を受けるを選ぶ：回復状態のまま破壊される
    const sSkip = game("n8-interactive-skip", true)
    const condradSkip = putSpirit(sSkip, "p1", CONDRAD, 3)
    const foeSkip = putSpirit(sSkip, "p2", VANILLA_C1, 1)
    resolveAction(sSkip, "p2", foeSkip, { type: "destroy", count: 1 }, condradSkip.instanceId, ["red"], "spirit", undefined, undefined, foeSkip.cardId)
    assert(sSkip.pendingChoice !== null && sSkip.pendingChoice.kind === "option", "対話（受け入れる）：確認が立つ")
    handleAction(sSkip, "p1", { type: "resolveChoice", option: "効果を受ける" })
    assert(!sSkip.players.p1.field.spirits.some((i) => i.instanceId === condradSkip.instanceId), "対話（受け入れる）：破壊される")

    // 2d. 動かない場面：すでに疲労状態のLv2では払えず破壊される
    const sRested = game("n8-rested", false)
    const condradRested = putSpirit(sRested, "p1", CONDRAD, 3)
    condradRested.isRested = true
    const foeRested = putSpirit(sRested, "p2", VANILLA_C1, 1)
    resolveAction(sRested, "p2", foeRested, { type: "destroy", count: 1 }, condradRested.instanceId, ["red"], "spirit", undefined, undefined, foeRested.cardId)
    assert(!sRested.players.p1.field.spirits.some((i) => i.instanceId === condradRested.instanceId), "疲労状態では耐性を払えず破壊される")

    // 2e. 動かない場面：Lv1（コア1個）では発揮できず破壊される
    const sLv1 = game("n8-lv1", false)
    const condradLv1 = putSpirit(sLv1, "p1", CONDRAD, 1)
    const foeLv1 = putSpirit(sLv1, "p2", VANILLA_C1, 1)
    resolveAction(sLv1, "p2", foeLv1, { type: "destroy", count: 1 }, condradLv1.instanceId, ["red"], "spirit", undefined, undefined, foeLv1.cardId)
    assert(!sLv1.players.p1.field.spirits.some((i) => i.instanceId === condradLv1.instanceId), "Lv1では耐性を発揮できず破壊される")
}

console.log("=== 3. F21: BS39-RV020 triggerCounterSummon + uTriggerAttackerCost ===")
{
    // 3a. 動く場面：相手のコスト7アルティメットのUトリガーで青カードがヒット → 召喚してガード → 相手のデッキを7枚破棄
    const s = game("f21-guard", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const ult = putUltimate(s, "p2", ULT_C7, 3) // コスト7
    s.players.p1.hand = [CENTAUR]
    s.players.p1.deck = [CONDRAD, ...Array.from({ length: 20 }, () => VANILLA_C1)] // 先頭は青・コスト3（ヒット）
    const p2DeckBefore = s.players.p2.deck.length

    fireTrigger(s, "p2", ult, "onAttack")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "Uトリガーヒット時にトリガーカウンター確認が立つ")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    // 置くコア数などの選択待ちが出たら自動応答して完了させる
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            const opt = pc.options.find((o) => o !== "使わない") ?? pc.options[0]!
            handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.candidates[0] ? { targetInstanceId: pc.candidates[0] } : {}) })
        } else {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        }
    }
    assert(s.pendingChoice === null, "トリガーカウンター召喚とガード時破棄が最後まで解決する")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === CENTAUR), "ケンタウロス・ゴレムが召喚されている")
    assert(p2DeckBefore - s.players.p2.deck.length === 7, `コスト7アルティメットのコスト分7枚破棄される（実際: ${p2DeckBefore - s.players.p2.deck.length}）`)

    // 3b. 動かない場面：ヒットしたカードが赤（青以外）ならガードにならずデッキ破棄しない
    const sRed = game("f21-noguard", true)
    sRed.turnPlayer = "p2"
    sRed.phase = "attack"
    const ultRed = putUltimate(sRed, "p2", ULT_C7, 3)
    sRed.players.p1.hand = [CENTAUR]
    sRed.players.p1.deck = [VANILLA_C1, ...Array.from({ length: 20 }, () => VANILLA_C1)] // 先頭は赤・コスト1（ヒットだが青ではない）
    const p2DeckRedBefore = sRed.players.p2.deck.length

    fireTrigger(sRed, "p2", ultRed, "onAttack")
    assert(sRed.pendingChoice !== null && sRed.pendingChoice.kind === "option", "赤ヒットでもトリガーカウンター確認が立つ")
    handleAction(sRed, "p1", { type: "resolveChoice", option: "発動する" })
    let guard2 = 0
    while (sRed.pendingChoice !== null && guard2++ < 15) {
        const pc = sRed.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            const opt = pc.options.find((o) => o !== "使わない") ?? pc.options[0]!
            handleAction(sRed, pc.pid, { type: "resolveChoice", option: opt })
        } else if (pc.kind === "target") {
            handleAction(sRed, pc.pid, { type: "resolveChoice", ...(pc.candidates[0] ? { targetInstanceId: pc.candidates[0] } : {}) })
        } else {
            handleAction(sRed, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        }
    }
    assert(!sRed.players.p1.hand.includes(CENTAUR), "赤ヒットでもケンタウロス・ゴレムは手札から召喚される（ガード不成立のためヒット効果で破壊されうる）")
    assert(sRed.players.p2.deck.length === p2DeckRedBefore, "青以外のヒットではガードにならずデッキ破棄しない")
}

console.log("=== 4. BS39-043: アタック時破壊コスト→コア増加＋【連鎖：緑緑】最初のアタック回復 ===")
{
    const s = game("collie", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.attacksThisTurn = 1
    const collie = putSpirit(s, "p1", COLLIE, 1)
    collie.isRested = true // アタック宣言後の疲労状態
    putSpirit(s, "p1", GREEN_C0, 1)
    putSpirit(s, "p1", GREEN_C0, 1) // 緑シンボル2つ
    const foeC2 = putSpirit(s, "p2", SPIRIT_C2, 1) // コスト2

    fireTrigger(s, "p1", collie, "onAttack")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === foeC2.instanceId), "コスト2の相手スピリットを破壊する")
    assert(collie.cores === 2, "ボイドからコア1個がこのスピリットに置かれる")
    assert(!collie.isRested, "緑シンボル2つ＋最初のアタックで回復する")

    // 動かない場面：コスト3の相手は破壊できない・2回目のアタックでは回復しない
    collie.isRested = true
    s.attacksThisTurn = 2
    const foeC3 = putSpirit(s, "p2", CONDRAD, 1) // コスト3
    fireTrigger(s, "p1", collie, "onAttack")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === foeC3.instanceId), "コスト3の相手スピリットは破壊できない")
    assert(collie.cores === 2, "破壊できなかったのでコアは増えない")
    assert(collie.isRested === true, "2回目のアタックなので【連鎖】で回復しない")
}

console.log("=== 5. BS39-RV023: 召喚時全破壊（4種類）＋アタック/ブロック時『古代戦艦』ネクサス疲労で回復 ===")
{
    // 5a. 動く場面（召喚時）：古代戦艦4種類で相手のスピリット/アルティメットをすべて破壊
    const s = game("argo-summon", false)
    putNexus(s, "p1", SHIP_1)
    putNexus(s, "p1", SHIP_2)
    putNexus(s, "p1", SHIP_3)
    putNexus(s, "p1", SHIP_4)
    const argo = putSpirit(s, "p1", ARGO, 5) // Lv2
    const foeSpirit = putSpirit(s, "p2", VANILLA_C1, 1)
    const foeUlt = putUltimate(s, "p2", ULT_C7, 3)
    fireSummonTrigger(s, "p1", argo)
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === foeSpirit.instanceId), "相手のスピリットが破壊される")
    assert(!s.players.p2.field.ultimates.some((i) => i.instanceId === foeUlt.instanceId), "相手のアルティメットが破壊される")

    // 5b. 動かない場面（召喚時）：3種類（重複込みで4つ）では破壊しない
    const s3 = game("argo-summon-3", false)
    putNexus(s3, "p1", SHIP_1)
    putNexus(s3, "p1", SHIP_1)
    putNexus(s3, "p1", SHIP_2)
    putNexus(s3, "p1", SHIP_3)
    const argo3 = putSpirit(s3, "p1", ARGO, 1)
    const foe3 = putSpirit(s3, "p2", VANILLA_C1, 1)
    fireSummonTrigger(s3, "p1", argo3)
    assert(s3.players.p2.field.spirits.some((i) => i.instanceId === foe3.instanceId), "3種類では破壊しない")

    // 5c. 動く場面（アタック時・ブロック時）：『古代戦艦』ネクサスを疲労させて回復する
    const sAtk = game("argo-atk-blk", false)
    const ship = putNexus(sAtk, "p1", SHIP_1)
    const argo2 = putSpirit(sAtk, "p1", ARGO, 5) // Lv2
    argo2.isRested = true
    fireTrigger(sAtk, "p1", argo2, "onAttack")
    assert(ship.isRested && !argo2.isRested, "アタック時：古代戦艦ネクサスを疲労させて回復する")

    const ship2 = putNexus(sAtk, "p1", SHIP_2)
    argo2.isRested = true
    fireTrigger(sAtk, "p1", argo2, "onBlock")
    assert(ship2.isRested && !argo2.isRested, "ブロック時：古代戦艦ネクサスを疲労させて回復する")

    // 5d. 動かない場面：『古代戦艦』以外のネクサスしかないときは疲労コストを払えず回復しない
    const sOther = game("argo-other-nexus", false)
    const otherNexus = putNexus(sOther, "p1", NEXUS_OTHER)
    const argoOther = putSpirit(sOther, "p1", ARGO, 5)
    argoOther.isRested = true
    fireTrigger(sOther, "p1", argoOther, "onAttack")
    assert(
        otherNexus.isRested === false && argoOther.isRested === true,
        `古代戦艦以外のネクサスは疲労できず回復しない（otherNexus.isRested=${otherNexus.isRested}, argoOther.isRested=${argoOther.isRested}）`,
    )
}

console.log("すべてのチェックに合格しました 🎉（part1804）")
