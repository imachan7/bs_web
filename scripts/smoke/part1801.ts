// smoke パート1801（BS39 u09：F13 noReductionBySummonCost cardTypes／F14 lifeGuard per:"turnTotal"／F15 trashReturnAtStep optional+then）
import {
    act,
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { effectiveCost } from "../../shared/cost"
import { cantBlockReason, countSymbols, hasFullEffectImmunity, lifeLossAllowed } from "../../shared/rules"
import { recordLifeLoss } from "../../server/src/logic/lifeGate"
import { endTurn } from "../../server/src/logic/PhaseManager"
import { validateAttack } from "../../server/src/logic/RuleValidator"
import type { GameState } from "./helpers"

const PANGON = "BS39-025" // パンゴン（白・スピリット・コスト2）
const GIRAFFE = "BS39-026" // 探索機人ジラフ（白・スピリット・コスト3）
const ACROLIS = "BS39-027" // アクロリス（白・スピリット・コスト4）
const TRIPLE_HEAVY = "BS39-063" // No.24 トリプルヘビー（白・ネクサス・コスト3）
const BRY_BUSTER = "BS39-073" // ブライバスター（白・マジック・コスト5）

const IMAJIN = "BS36-057" // 火魔神（ブレイヴ・異魔神）
const ULT_C3 = "BS24-065" // アルティメット・ジガワスプ（緑・アルティメット・コスト3・軽減緑1）
const SPIRIT_C1 = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const SPIRIT_C3_G = "BS39-017" // ドクロスリーパー（緑・スピリット・コスト1）
const SPIRIT_C5 = "BS35-051" // 賢獣スピンクス（黄・スピリット・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PANGON).name === "パンゴン", "BS39-025 はパンゴン")
    assert(getCard(GIRAFFE).name === "探索機人ジラフ", "BS39-026 は探索機人ジラフ")
    assert(getCard(ACROLIS).name === "アクロリス", "BS39-027 はアクロリス")
    assert(getCard(TRIPLE_HEAVY).name === "No.24 トリプルヘビー", "BS39-063 は No.24 トリプルヘビー")
    assert(getCard(BRY_BUSTER).name === "ブライバスター", "BS39-073 はブライバスター")
    assert(getCard(IMAJIN).family.includes("異魔神") && getCard(IMAJIN).type === "brave", "BS36-057 は異魔神ブレイヴ")
    assert(getCard(ULT_C3).type === "ultimate" && getCard(ULT_C3).cost === 3, "BS24-065 はコスト3アルティメット")
    assert(getCard(SPIRIT_C5).type === "spirit" && getCard(SPIRIT_C5).cost === 5, "BS35-051 はコスト5スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

console.log("=== §1 BS39-025 パンゴン（ソウルコア耐性・アタック不可・F13 noReductionBySummonCost cardTypes） ===")
{
    const s = game("bs39-u09-025")
    const pangon = createInstance(PANGON, s.turn, 1)
    s.players.p1.field.spirits.push(pangon)
    // p1・p2 両方に白・緑シンボルを用意
    s.players.p1.field.nexuses.push(createInstance(TRIPLE_HEAVY, s.turn, 0))
    const greenSp = createInstance(SPIRIT_C3_G, s.turn, 1)
    s.players.p2.field.spirits.push(greenSp)
    refreshLevelAsOverrides(s)

    // F13 動く場面：コスト3以下のスピリット・アルティメットは軽減できない
    const costWhiteC3 = effectiveCost(s, "p1", getCard(GIRAFFE), false, [], false, true)
    assert(costWhiteC3 === 3, `コスト3スピリットは軽減不可（実際: ${costWhiteC3}）`)
    const costUltC3 = effectiveCost(s, "p2", getCard(ULT_C3), false, [], false, true)
    assert(costUltC3 === 3, `コスト3アルティメットも軽減不可（実際: ${costUltC3}）`)

    // F13 動かない場面：コスト4以上のスピリットは軽減できる
    const costWhiteC4 = effectiveCost(s, "p1", getCard(ACROLIS), false, [], false, true)
    assert(costWhiteC4 < 4, `コスト4スピリットは軽減可能（実際: ${costWhiteC4}）`)

    // ソウルコアが置かれている間：アタック不可・相手の効果を受けない
    s.players.p1.soulCore = { zone: "instance", instanceId: pangon.instanceId }
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const atkErr = validateAttack(s, "p1", pangon.instanceId)
    assert(atkErr !== null, `ソウルコア中はアタック不可（${atkErr}）`)
    assert(hasFullEffectImmunity(s, "p1", pangon, "spirit"), "ソウルコア中は相手の効果を受けない")
}

console.log("=== §2 BS39-026 探索機人ジラフ（召喚/ブロック時手札ブレイヴ→手元＆コア+1・疲労ブロッカー） ===")
{
    const s = game("bs39-u09-026")
    s.players.p1.hand = [GIRAFFE, IMAJIN]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(s.players.p1.tegamoto.includes(IMAJIN), "召喚時効果でブレイヴが手元に置かれた")
    const giraffe = s.players.p1.field.spirits.find((x) => x.cardId === GIRAFFE)!
    assert(giraffe.cores === 4, `召喚時効果でコア+1（実際: ${giraffe.cores}）`)

    // 疲労ブロッカー（Lv2・相手のアタックステップ）
    giraffe.isRested = true
    s.turnPlayer = "p2"
    s.phase = "attack"
    const attacker = createInstance(SPIRIT_C1, s.turn, 1)
    s.players.p2.field.spirits.push(attacker)
    refreshLevelAsOverrides(s)
    assert(cantBlockReason(s, "p1", giraffe, "p2", attacker) === null, "Lv2・相手アタックステップは疲労状態でもブロックできる")

    // ブロック時効果も手札ブレイヴ→手元＆コア+1
    s.players.p1.hand.push(IMAJIN)
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false }
    act(s, "p1", { type: "block", instanceId: giraffe.instanceId })
    assert(s.players.p1.tegamoto.length === 2, `ブロック時効果でブレイヴが手元に置かれた（実際: ${s.players.p1.tegamoto.length}）`)
    assert(giraffe.cores === 5, `ブロック時効果でコア+1（実際: ${giraffe.cores}）`)
}

console.log("=== §3 BS39-027 アクロリス（召喚/アタック時オープン異魔神→手元・アタック/ブロック時コスト3以下バウンス） ===")
{
    const s = game("bs39-u09-027")
    s.players.p1.hand = [ACROLIS]
    s.players.p1.deck.unshift(IMAJIN, SPIRIT_C1) // top は IMAJIN
    const oppSmall = createInstance(SPIRIT_C1, s.turn, 1)
    s.players.p2.field.spirits.push(oppSmall)
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.tegamoto.includes(IMAJIN), "召喚時効果で異魔神ブレイヴが手元に置かれた")
    assert(s.players.p1.deck.includes(SPIRIT_C1), "残ったカードがデッキに戻った")

    const acrolis = s.players.p1.field.spirits.find((x) => x.cardId === ACROLIS)!
    s.phase = "attack"
    s.players.p1.deck.unshift(IMAJIN, SPIRIT_C1)
    act(s, "p1", { type: "attack", instanceId: acrolis.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "アタック時効果でコスト3以下の相手スピリットを手札に戻した")

    // ブロック時効果も発火（e2b）
    const oppSmall2 = createInstance(SPIRIT_C1, s.turn, 1)
    const oppAttacker = createInstance(SPIRIT_C5, s.turn, 1)
    s.players.p2.field.spirits.push(oppSmall2, oppAttacker)
    acrolis.isRested = false
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.isFlashTiming = false
    s.battle = { attackerInstanceId: oppAttacker.instanceId, blockerInstanceId: null, directed: false }
    act(s, "p1", { type: "block", instanceId: acrolis.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSmall2.instanceId), "ブロック時効果でコスト3以下の相手スピリットを手札に戻した")
}

console.log("=== §4 BS39-063 No.24 トリプルヘビー（F14 lifeGuard per:turnTotal・symbolFix） ===")
{
    const s = game("bs39-u09-063")
    const nexus = createInstance(TRIPLE_HEAVY, s.turn, 1)
    s.players.p1.field.nexuses.push(nexus)
    s.players.p1.soulCore = { zone: "instance", instanceId: nexus.instanceId }
    refreshLevelAsOverrides(s)

    // Lv2・自分のメインステップ・ソウルコア：白シンボル3つ（スピリット/ブレイヴ召喚軽減時）
    const sym = countSymbols(s.players.p1, ["white"], true, true, getCard(GIRAFFE))
    assert(sym === 3, `Lv2ソウルコア中はスピリット召喚軽減で白3（実際: ${sym}）`)

    // F14：相手のアタックステップ、コスト4以下のスピリット/アルティメットのアタックはターン合計1まで
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk1 = createInstance(SPIRIT_C1, s.turn, 1)
    const atk2 = createInstance(ULT_C3, s.turn, 1)
    const atk5 = createInstance(SPIRIT_C5, s.turn, 1)
    s.players.p2.field.spirits.push(atk1, atk5)
    s.players.p2.field.ultimates.push(atk2)
    refreshLevelAsOverrides(s)

    const allowed1 = lifeLossAllowed(s, { pid: "p1", amount: 2, cause: "attack", actorPid: "p2", sourceType: "spirit", sourceInstance: atk1 })
    assert(allowed1 === 1, `1体目のコスト4以下アタックは最大1（実際: ${allowed1}）`)
    s.players.p1.life -= allowed1
    recordLifeLoss(s, "p1", allowed1, atk1, "attack", "p2")

    const allowed2 = lifeLossAllowed(s, { pid: "p1", amount: 1, cause: "attack", actorPid: "p2", sourceType: "ultimate", sourceInstance: atk2 })
    assert(allowed2 === 0, `2体目のコスト4以下（アルティメット）アタックは合計上限により0（実際: ${allowed2}）`)

    // 動かない場面：コスト5以上のアタックは制限されない
    const allowed5 = lifeLossAllowed(s, { pid: "p1", amount: 2, cause: "attack", actorPid: "p2", sourceType: "spirit", sourceInstance: atk5 })
    assert(allowed5 === 2, `コスト5以上のアタックは制限外（実際: ${allowed5}）`)

    // ターン終了でリセットされる
    endTurn(s)
    s.turnPlayer = "p2"
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const allowedNextTurn = lifeLossAllowed(s, { pid: "p1", amount: 1, cause: "attack", actorPid: "p2", sourceType: "spirit", sourceInstance: atk1 })
    assert(allowedNextTurn === 1, `次ターンは合計がリセットされ再び1減らせる（実際: ${allowedNextTurn}）`)
}

console.log("=== §5 BS39-073 ブライバスター（F15 trashReturnAtStep optional+then・フラッシュバウンス） ===")
{
    // 動かない場面：手札にブレイヴが無いときはトラッシュから戻せない
    const sNo = game("bs39-u09-073-no")
    sNo.players.p1.trashCards.push(BRY_BUSTER)
    sNo.phase = "end"
    fireStepTriggers(sNo, "end")
    assert(sNo.players.p1.trashCards.includes(BRY_BUSTER), "手札にブレイヴが無いので戻らない")
    assert(!sNo.players.p1.hand.includes(BRY_BUSTER), "手札には加わらない")

    // 動く場面（非対話）：手札にブレイヴがあれば戻り、ブレイヴが手元に置かれる
    const sYes = game("bs39-u09-073-yes")
    sYes.players.p1.trashCards.push(BRY_BUSTER)
    sYes.players.p1.hand.push(IMAJIN)
    sYes.phase = "end"
    fireStepTriggers(sYes, "end")
    assert(sYes.players.p1.hand.includes(BRY_BUSTER), "トラッシュから手札に戻った")
    assert(sYes.players.p1.tegamoto.includes(IMAJIN), "手札のブレイヴが手元に置かれた")

    // 動く場面（対話あり）：確認が出て、受ければ戻る
    const sInt = game("bs39-u09-073-int", true)
    sInt.players.p1.trashCards.push(BRY_BUSTER)
    sInt.players.p1.hand.push(IMAJIN)
    sInt.phase = "end"
    fireStepTriggers(sInt, "end")
    assert(sInt.pendingChoice !== null, "対話ありで確認が出る")
    act(sInt, "p1", { type: "resolveChoice", option: sInt.pendingChoice!.options![0]! })
    assert(sInt.players.p1.hand.includes(BRY_BUSTER), "確認に答えて手札に戻った")
    assert(sInt.players.p1.tegamoto.includes(IMAJIN), "手札のブレイヴが手元に置かれた")

    // フラッシュ効果：相手のスピリット/アルティメット1体を手札に戻す
    const sFl = game("bs39-u09-073-fl")
    sFl.players.p1.hand = [BRY_BUSTER]
    const oppUlt = createInstance(ULT_C3, sFl.turn, 1)
    sFl.players.p2.field.ultimates.push(oppUlt)
    act(sFl, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sFl.players.p2.field.ultimates.length === 0, "フラッシュ効果で相手アルティメットを手札に戻した")
    assert(sFl.players.p2.hand.includes(ULT_C3), "戻されたアルティメットが相手手札にある")
}

console.log("part1801 passed!")
