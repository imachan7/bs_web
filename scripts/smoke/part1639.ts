// smoke パート1639（BS37-X03 加速癸鳥エアイレイザー・BS38-XX02 黄の起源龍デルフィニュート）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    handleAction,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { validateUseHandAbility } from "../../server/src/logic/handAbilityGate"

const AIR_ERASER = "BS37-X03" // 加速癸鳥エアイレイザー（緑白・コスト5・【アクセル：5(緑2白2)】）
const DELPHINEWT = "BS38-XX02" // 黄の起源龍デルフィニュート（黄・コスト5・召喚時3枚までオープン手元置き＋ドロー＋全アクセル無償発揮・【封印中】Lv3耐性）
const HANUMARIN = "BS37-X05" // 申の十二神皇ハヌマーリン（手札【アクセル】無償＋手元置きのかわりに無償召喚）
const ACCEL_FLASH = "BS37-004" // スピノスレッガー（フラッシュ【アクセル】：自分のスピリットすべてBP+5000）
const ACCEL_MAIN = "BS37-060" // 巨人王子ラクシュマナ（メイン【アクセル】：2ドロー2破棄）
const MIST_BAT = "BS37-014" // ミストバット（自分の【アクセル】発揮後、リザーブ1コア→ライフ）
const HAND_IMMUNE_NEXUS = "BS28-071" // Lv1・Lv2 自分の手札は相手の効果を受けない
const MAGIC_DESTROY = "BS01-125" // フレイムテンペスト（フラッシュ：BP3000以下の相手スピリットすべて破壊）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NEXUS = "BS01-101" // 燃え盛る戦場（ネクサス）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス

console.log("=== 前提: カードの機械確認 ===")
{
    const x03 = getCard(AIR_ERASER)
    assert(x03.name === "加速癸鳥エアイレイザー" && x03.type === "spirit", "BS37-X03は加速癸鳥エアイレイザー")
    assert(
        x03.effects.some((e) => e.kind === "handActivated" && e.timing === "onOpponentMagicUse" && e.phase === "attack" && e.turn === "own"),
        "BS37-X03はonOpponentMagicUseのアクセルを持つ",
    )
    const xx02 = getCard(DELPHINEWT)
    assert(xx02.name === "黄の起源龍デルフィニュート" && xx02.type === "spirit", "BS38-XX02は黄の起源龍デルフィニュート")
    assert(
        xx02.effects.some((e) => e.kind === "triggered" && e.trigger === "onSummon" && e.action.type === "openHandToTegamotoAndFireAccels"),
        "BS38-XX02はopenHandToTegamotoAndFireAccelsを持つ",
    )
}

function newGame(): GameState {
    return createGame("g", { p1: "先攻", p2: "後攻" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
}

function setupAttackFlash(turnPlayer: PlayerId, priorityPlayer: PlayerId): GameState {
    const s = newGame()
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = priorityPlayer
    const atk = createInstance(VANILLA, s.turn, 1)
    s.players[turnPlayer].field.spirits.push(atk)
    s.battle = {
        attackerInstanceId: atk.instanceId,
        blockerInstanceId: null,
        directed: false,
    }
    return s
}

console.log("=== 1. BS37-X03: 自分のアタックステップで相手マジックを割り込み無効化＋手元置き（Q6068 対象確認含む） ===")
{
    const s = setupAttackFlash("p1", "p2")
    s.interactiveTargets = true
    const targetSp = s.players.p1.field.spirits[0]!
    s.players.p1.hand = [AIR_ERASER]
    s.players.p1.reserve = 5
    s.players.p2.hand = [MAGIC_DESTROY]
    s.players.p2.reserve = 6

    // p2 が対象指定付きでフラッシュマジックを使用
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: targetSp.instanceId })
    assert(err === null, `マジック使用成功: ${err}`)
    assert(s.pendingChoice !== null, "BS37-X03の割り込み確認待ちが立つ")
    assert(s.pendingChoice!.pid === "p1", "確認待ちの選択者はp1")
    assert(s.pendingChoice!.magicNegate?.source.from === "hand" && s.pendingChoice!.magicNegate!.source.cardId === AIR_ERASER, "handAccelにBS37-X03が乗っている")
    assert(s.pendingChoice!.magicNegate?.targetInstanceId === targetSp.instanceId, "Q6068: 相手マジックの対象情報が確認待ちに保持されている")

    // 無効にするを選ぶ → マジックは無効化され、スピリットは生存し、BS37-X03は手元に置かれる
    const resErr = handleAction(s, "p1", { type: "resolveChoice", option: "無効にする" })
    assert(resErr === null, `無効化選択成功: ${resErr}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === targetSp.instanceId), "マジックが無効になりp1のスピリットが生存")
    assert(s.players.p1.tegamoto.includes(AIR_ERASER), "使用したBS37-X03はオープンして手元に置かれた")
    assert(!s.players.p1.hand.includes(AIR_ERASER), "BS37-X03は手札から除かれた")
    assert(s.players.p1.reserve === 0, "コスト5が支払われた（軽減なし）")
}

console.log("=== 2. BS37-X03: 確認で断ればマジックは通常解決されBS37-X03は手札に残る ===")
{
    const s = setupAttackFlash("p1", "p2")
    s.interactiveTargets = true
    s.players.p1.hand = [AIR_ERASER]
    s.players.p1.reserve = 5
    s.players.p2.hand = [MAGIC_DESTROY]
    s.players.p2.reserve = 6

    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice?.magicNegate?.source.from === "hand" && s.pendingChoice.magicNegate.source.cardId === AIR_ERASER, "割り込み確認待ちが立つ")
    const skipErr = handleAction(s, "p1", { type: "resolveChoice" })
    assert(skipErr === null, `スキップ成功: ${skipErr}`)
    assert(s.players.p1.field.spirits.length === 0, "断ったのでフレイムテンペストが解決されBP1000が破壊された")
    assert(s.players.p1.hand.includes(AIR_ERASER), "BS37-X03は手札に残っている")
    assert(s.players.p1.trashCores === 0 && s.players.p1.reserve === 6, "コストは消費されていない（破壊スピリットのコア1がリザーブ戻り）")
}

console.log("=== 3. BS37-X03: Q6069 相手が「自分の手札は相手の効果を受けない」を持っていても無効化できる ===")
{
    const s = setupAttackFlash("p1", "p2")
    s.interactiveTargets = false
    s.players.p1.hand = [AIR_ERASER]
    s.players.p1.reserve = 5
    s.players.p2.field.nexuses.push(createInstance(HAND_IMMUNE_NEXUS, 1, 1))
    s.players.p2.hand = [MAGIC_DESTROY]
    s.players.p2.reserve = 6

    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.length === 1, "Q6069: 相手の手札耐性があってもマジックは無効化されスピリット生存")
    assert(s.players.p1.tegamoto.includes(AIR_ERASER), "BS37-X03は手元に置かれた")
}

console.log("=== 4. BS37-X03: Q6075 BS37-X05ハヌマーリン下でコスト0使用＋手元置きのかわりに無償召喚できる ===")
{
    const s = setupAttackFlash("p1", "p2")
    s.interactiveTargets = false
    s.players.p1.field.spirits.push(createInstance(HANUMARIN, 1, 1))
    s.players.p1.hand = [AIR_ERASER]
    s.players.p1.reserve = 1 // 召喚後の維持コア1個のみ（通常コスト5は払えない）
    s.players.p2.hand = [MAGIC_DESTROY]
    s.players.p2.reserve = 6

    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === AIR_ERASER), "Q6075: コスト0で無効化しつつハヌマーリンで無償召喚された")
    assert(!s.players.p1.tegamoto.includes(AIR_ERASER), "手元に置かれず召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "マジックは無効化されBP1000も生存")
}

console.log("=== 5. BS37-X03: 動かない場面（通常手札使用不可・相手ターンでは割り込めない・コア不足） ===")
{
    // 5a. handUsageOptions と validateUseHandAbility：メインステップでは通常使用不可
    const sMain = newGame()
    sMain.turn = 2
    sMain.turnPlayer = "p1"
    sMain.phase = "main"
    sMain.players.p1.hand = [AIR_ERASER]
    sMain.players.p1.reserve = 10
    const opts = handUsageOptions(sMain, "p1", 0)
    const accelOpt = opts.find((o) => o.kind === "handAbility")
    assert(accelOpt !== undefined, "handUsageOptionsにBS37-X03のアクセル項目が出る")
    assert(!accelOpt!.usable && accelOpt!.denial !== null, "通常時はusable=falseでdenialが入る")
    assert(validateUseHandAbility(sMain, "p1", 0, "BS37-X03-e1") !== null, "validateUseHandAbilityでも通常使用は拒否される")

    // 5b. 相手ターンのアタックステップで相手がマジック使用 → 割り込めない
    const sOpp = setupAttackFlash("p2", "p2")
    sOpp.interactiveTargets = false
    sOpp.players.p1.field.spirits.push(createInstance(VANILLA, 1, 1))
    sOpp.players.p1.hand = [AIR_ERASER]
    sOpp.players.p1.reserve = 10
    sOpp.players.p2.hand = [MAGIC_DESTROY]
    sOpp.players.p2.reserve = 6
    handleAction(sOpp, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sOpp.players.p1.field.spirits.length === 0, "相手ターンなので割り込めずマジックが解決された")
    assert(sOpp.players.p1.hand.includes(AIR_ERASER), "BS37-X03は使われず手札に残る")

    // 5c. 自分のアタックステップでもコア不足なら割り込めない
    const sLow = setupAttackFlash("p1", "p2")
    sLow.interactiveTargets = false
    sLow.players.p1.hand = [AIR_ERASER]
    sLow.players.p1.reserve = 2
    sLow.players.p2.hand = [MAGIC_DESTROY]
    sLow.players.p2.reserve = 6
    handleAction(sLow, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sLow.players.p1.field.spirits.length === 0, "コア不足なので割り込めずマジックが解決された")
    assert(sLow.players.p1.hand.includes(AIR_ERASER), "BS37-X03は手札に残る")
}

console.log("=== 6. BS37-X03: 召喚時効果（相手スピリット/アルティメット2体疲労） ===")
{
    const s = newGame()
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    const oppSp = createInstance(VANILLA, 1, 1)
    const oppUlt = createInstance(ULT_RED, 1, 1)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p2.field.ultimates.push(oppUlt)
    const x03 = createInstance(AIR_ERASER, 2, 1)
    s.players.p1.field.spirits.push(x03)
    fireTrigger(s, "p1", x03, "onSummon")
    assert(oppSp.isRested && oppUlt.isRested, "召喚時で相手スピリットとアルティメットの2体が疲労した")
}

console.log("=== 7. BS38-XX02: 召喚時3枚オープン手元置き＋同数ドロー＋アタックステップでもメイン含む全アクセル無償発揮（Q6161・Q6162） ===")
{
    const s = newGame()
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "attack" // Q6162: アタックステップ中の召喚でもメインアクセル発揮可
    s.interactiveTargets = false
    // 非対話では末尾から3枚選ぶので、先頭にネクサス、後ろにスピリット/マジック3枚を配置
    s.players.p1.hand = [NEXUS, MAGIC_DESTROY, ACCEL_MAIN, ACCEL_FLASH]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const delphi = createInstance(DELPHINEWT, 2, 1)
    s.players.p1.field.spirits.push(delphi)
    const eventsBefore = s.events.length

    fireTrigger(s, "p1", delphi, "onSummon")

    // ネクサスは対象外で残り、スピリット/マジック3枚が手元へ置かれる
    assert(s.players.p1.tegamoto.length === 3, `3枚が手元へ置かれた（実際: ${s.players.p1.tegamoto.length}）`)
    assert(s.players.p1.tegamoto.includes(ACCEL_MAIN) && s.players.p1.tegamoto.includes(ACCEL_FLASH) && s.players.p1.tegamoto.includes(MAGIC_DESTROY), "対象3枚すべてが手元にある")
    // Q6161: reveal イベントで相手にもオープン公開される
    const revealEvents = s.events.slice(eventsBefore).filter((ev) => ev.type === "reveal")
    assert(revealEvents.length >= 1, "Q6161: revealイベントが出ている")
    // Q6162: 3枚ドロー＋メインアクセル(BS37-060: 2ドロー2破棄)＋フラッシュアクセル(BS37-004: BP+5000)が両方発揮
    // 初期デッキ6枚 → 3ドロー(残3) → BS37-060で2ドロー(残1)
    assert(s.players.p1.deck.length === 1, `Q6162: 3ドロー＋メインアクセル2ドローでデッキ残1枚（実際: ${s.players.p1.deck.length}）`)
    // BS37-004 の BP+5000 が delphi に付与されている
    const hasBpBuff = s.timedEffects.some((te) => te.content.some((c) => c.type === "bp" && c.amount === 5000))
    assert(hasBpBuff, "フラッシュアクセル(BS37-004)のBP+5000も発揮された")
}

console.log("=== 8. BS38-XX02: Q6163 対話モードでターンプレイヤーが順序を決め、1つ目の派生効果解決後に2つ目へ ===")
{
    const s = newGame()
    s.turn = 2
    s.turnPlayer = "p2" // あえて相手ターン召喚にして「ターンプレイヤー(p2)が順序を決める」を検証
    s.phase = "attack"
    s.interactiveTargets = true
    const mistBat = createInstance(MIST_BAT, 1, 1) // アクセル発揮後にリザーブ1コア→ライフ（任意確認が出る）
    s.players.p1.field.spirits.push(mistBat)
    s.players.p1.reserve = 2
    s.players.p1.life = 3
    s.players.p1.hand = [ACCEL_FLASH, ACCEL_MAIN]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const delphi = createInstance(DELPHINEWT, 2, 1)
    s.players.p1.field.spirits.push(delphi)

    fireTrigger(s, "p1", delphi, "onSummon")
    // 1枚目（BS37-004）を手元に置く
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "1枚目の手札選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    // 2枚目（BS37-060）を手元に置く
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "2枚目の手札選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })

    // 2枚置き終えたので2ドローされ、次に2つの【アクセル】の解決順をターンプレイヤー(p2)が選ぶ（Q6163）
    assert(s.players.p1.tegamoto.length === 2, "2枚が手元に置かれた")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", `Q6163: 解決順の選択者はターンプレイヤーp2（実際: ${s.pendingChoice?.pid}）`)
    assert(s.pendingChoice!.options?.length === 2, "2枚のアクセルが選択肢に並ぶ")

    // ターンプレイヤーが1番目（BS37-004 スピノスレッガー）を先に選ぶ
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 持ち主(p1)に1つ目の発揮確認
    assert(s.pendingChoice?.pid === "p1" && !!s.pendingChoice.options?.includes("発揮する"), "p1に1つ目の発揮確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発揮する" })

    // Q6163: 2つ目のアクセルより先に、1つ目の派生効果（ミストバット）の確認待ちが出る
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("ミストバット"), `Q6163: 派生効果ミストバットが2つ目より先に割り込む（実際: ${s.pendingChoice?.prompt}）`)
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.players.p1.life === 4, "ミストバットの派生効果でライフが1増えた")

    // ミストバット解決後、2つ目のアクセル（巨人王子ラクシュマナ）の確認待ちへ進む
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("巨人王子ラクシュマナ"), `2つ目のアクセル確認待ちへ進む（実際: ${s.pendingChoice?.prompt}）`)
    // 2つ目は「発揮しない」を選ぶこともできる
    handleAction(s, "p1", { type: "resolveChoice", option: "発揮しない" })
    assert(s.pendingChoice === null, "2つ目をスキップして完了")
    assert(s.players.p1.deck.length === 3, "2つ目を発揮しなかったため2ドローのみ（残3枚）")
}

console.log("=== 9. BS38-XX02: 動かない場面（対象なし・アクセルなしカードのみ） ===")
{
    // 9a. 手札がネクサスのみ → 何も置かれずドローも起きない
    const s1 = newGame()
    s1.turn = 2
    s1.turnPlayer = "p1"
    s1.phase = "main"
    s1.players.p1.hand = [NEXUS]
    s1.players.p1.deck = [VANILLA, VANILLA]
    const d1 = createInstance(DELPHINEWT, 2, 1)
    s1.players.p1.field.spirits.push(d1)
    fireTrigger(s1, "p1", d1, "onSummon")
    assert(s1.players.p1.tegamoto.length === 0 && s1.players.p1.deck.length === 2, "対象なしなら手元置きもドローも起きない")

    // 9b. アクセルを持たないスピリットのみ → 手元置き＆ドローは起きるがアクセルは発揮しない
    const s2 = newGame()
    s2.turn = 2
    s2.turnPlayer = "p1"
    s2.phase = "main"
    s2.players.p1.hand = [VANILLA]
    s2.players.p1.deck = [VANILLA, VANILLA]
    const d2 = createInstance(DELPHINEWT, 2, 1)
    s2.players.p1.field.spirits.push(d2)
    fireTrigger(s2, "p1", d2, "onSummon")
    assert(s2.players.p1.tegamoto.length === 1 && s2.players.p1.deck.length === 1, "アクセルなしでも手元置きと1ドローは起きる")
}

console.log("=== 10. BS38-XX02: 【封印中】Lv3 相手の効果を受けない（動く場面／動かない場面） ===")
{
    // 10a. 封印中＋Lv3(コア4個) → 相手の破壊効果を受けない
    const s1 = newGame()
    s1.turn = 2
    s1.turnPlayer = "p2"
    s1.phase = "main"
    s1.players.p1.soulCore = { zone: "life" }
    const d1 = createInstance(DELPHINEWT, 1, 4)
    s1.players.p1.field.spirits.push(d1)
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, d1.instanceId, ["red"], "magic")
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === d1.instanceId), "封印中Lv3は相手の破壊効果を受けない")

    // 10b. 封印中でもLv2(コア2個) → 破壊される
    const s2 = newGame()
    s2.turn = 2
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p1.soulCore = { zone: "life" }
    const d2 = createInstance(DELPHINEWT, 1, 2)
    s2.players.p1.field.spirits.push(d2)
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, d2.instanceId, ["red"], "magic")
    assert(s2.players.p1.field.spirits.length === 0, "Lv2では耐性が働かず破壊される")

    // 10c. Lv3でも封印中でない(ソウルコアがリザーブ) → 破壊される
    const s3 = newGame()
    s3.turn = 2
    s3.turnPlayer = "p2"
    s3.phase = "main"
    s3.players.p1.soulCore = { zone: "reserve" }
    const d3 = createInstance(DELPHINEWT, 1, 4)
    s3.players.p1.field.spirits.push(d3)
    resolveAction(s3, "p2", null, { type: "destroy", count: 1 }, d3.instanceId, ["red"], "magic")
    assert(s3.players.p1.field.spirits.length === 0, "封印中でなければLv3でも破壊される")
}

console.log("✅ part1639 すべて通過")
