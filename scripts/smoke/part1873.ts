// smoke パート1873（BS40 u07b：BS40-041・072・075・087・090・092・SD37-014・SD38-014）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import { timedContentsOn } from "../../shared/rules"
import type { GameState, PlayerId } from "./helpers"

const ELDA = "BS40-041" // 煌めきの女神エルダ（白・スピリット・コスト8・Lv2 BP11000）
const SEA = "BS40-072" // 凍りついた海原（白・ネクサス・コスト3）
const LUMINA = "BS40-075" // 天空都市ルミナ・エテルナ（黄・ネクサス・コスト4）
const ABDUCTION = "BS40-087" // ドリームアブダクション（白・マジック・コスト4）
const RECOVERY = "BS40-090" // リカバリースター（黄・マジック・コスト4）
const FULLFIRE = "BS40-092" // フルファイア（黄・マジック・コスト6）
const EVOL = "SD37-014" // エヴォリューションアタック（赤・マジック・コスト6）
const PETAL = "SD38-014" // バインディングペタル（緑・マジック・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000・Lv2 BP3000）
const MANTIS = "BS40-030" // マンティスレイダー（緑・コスト5）
const ANGEL = "BS02-061" // 天使エンジュ（黄・天霊・コスト3・Lv1 BP2000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000・Lv4 BP10000）
const BURST_CARD = "BS24-036" // バーストタートル（バースト持ち）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ELDA).name === "煌めきの女神エルダ" && getCard(ELDA).type === "spirit" && getCard(ELDA).cost === 8, "BS40-041")
    assert(getCard(SEA).name === "凍りついた海原" && getCard(SEA).type === "nexus", "BS40-072")
    assert(getCard(LUMINA).name === "天空都市ルミナ・エテルナ" && getCard(LUMINA).type === "nexus", "BS40-075")
    assert(getCard(ABDUCTION).name === "ドリームアブダクション" && getCard(ABDUCTION).type === "magic", "BS40-087")
    assert(getCard(RECOVERY).name === "リカバリースター" && getCard(RECOVERY).type === "magic", "BS40-090")
    assert(getCard(FULLFIRE).name === "フルファイア" && getCard(FULLFIRE).type === "magic", "BS40-092")
    assert(getCard(EVOL).name === "エヴォリューションアタック" && getCard(EVOL).type === "magic", "SD37-014")
    assert(getCard(PETAL).name === "バインディングペタル" && getCard(PETAL).type === "magic", "SD38-014")
    assert(getCard(MANTIS).cost === 5, "マンティスレイダーはコスト5")
    assert(getCard(ANGEL).family.includes("天霊") && getCard(ANGEL).colors.includes("yellow"), "天使エンジュは黄・天霊")
    assert(getCard(ULT).type === "ultimate", "アルティメット・ドラグサウルスはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, opts?: { kourinOrigins?: string[]; rested?: boolean }): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (opts?.kourinOrigins) inst.kourinOrigins = [...opts.kourinOrigins]
    if (opts?.rested) inst.isRested = true
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attacker: ReturnType<typeof createInstance>): void {
    const e1 = handleAction(s, "p1", { type: "nextPhase" })
    assert(!e1, `アタックステップ移行: ${e1}`)
    const e2 = handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(!e2, `アタック宣言: ${e2}`)
    const e3 = handleAction(s, "p2", { type: "pass" })
    assert(!e3, `p2フラッシュパス: ${e3}`)
}

console.log("=== 1. BS40-041 煌めきの女神エルダ（煌臨・バースト破棄・超装甲付与） ===")
{
    const s = game("elda-ok")
    const base = putSpirit(s, "p1", MANTIS, 2)
    const nonKourin = putSpirit(s, "p1", VANILLA, 1)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", BURST_CARD)
    s.players.p1.hand.push(ELDA)
    const handIdx = s.players.p1.hand.length - 1
    enterAttackFlash(s, attacker)

    const err = handleAction(s, "p1", { type: "kourin", handIndex: handIdx, targetInstanceId: base.instanceId })
    assert(!err, `コスト5以上へ煌臨できる: ${err}`)
    assert(base.cardId === ELDA && (base.kourinOrigins?.length ?? 0) === 1, "エルダが煌臨し煌臨元が1枚ある")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_CARD), "煌臨時で相手バーストが破棄された")

    // Lv2エルダにより、煌臨中の自分スピリットは相手の赤・緑の効果を受けず、煌臨中でないスピリットは受ける
    resolveAction(s, "p2", null, { type: "destroy", count: 1, all: true, filter: { maxBp: 20000 } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === base.instanceId), "煌臨中の自分スピリットは超装甲：赤で破壊されない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === nonKourin.instanceId), "煌臨中でない自分スピリットは破壊される")
    resolveAction(s, "p2", null, { type: "exhaust", count: 1, all: true }, undefined, ["green"], "magic")
    assert(!base.isRested, "煌臨中の自分スピリットは超装甲：緑で疲労しない")
}
{
    // コスト4以下には煌臨できない
    const s = game("elda-ng")
    const low = putSpirit(s, "p1", VANILLA, 2)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand.push(ELDA)
    const handIdx = s.players.p1.hand.length - 1
    enterAttackFlash(s, attacker)

    const err = handleAction(s, "p1", { type: "kourin", handIndex: handIdx, targetInstanceId: low.instanceId })
    assert(err !== null, "コスト1には煌臨：コスト5以上は重ねられない")
}

console.log("=== 2. BS40-072 凍りついた海原（手札耐性・超装甲：紫/黄付与） ===")
{
    const s = game("sea-ok")
    putNexus(s, "p1", SEA, 1) // Lv2
    const kourinSp = putSpirit(s, "p1", VANILLA, 2, { kourinOrigins: [MANTIS] })
    const plainSp = putSpirit(s, "p1", VANILLA, 2)
    s.players.p1.hand = [VANILLA, MANTIS]

    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["purple"], "magic")
    assert(s.players.p1.hand.length === 2, "Lv1・Lv2で相手の手札破棄を受けない")

    resolveAction(s, "p2", null, { type: "destroy", count: 1, all: true, filter: { maxBp: 10000 } }, undefined, ["yellow"], "ultimate")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === kourinSp.instanceId), "Lv2で煌臨中の自分スピリットは超装甲：黄でアルティメット効果を受けない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === plainSp.instanceId), "煌臨中でない自分スピリットは破壊される")

    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 1 }, undefined, ["purple"], "spirit")
    assert(kourinSp.cores === 2, "煌臨中の自分スピリットは超装甲：紫でコア除去を受けない")
}

console.log("=== 3. BS40-075 天空都市ルミナ・エテルナ（エンドステップ・天霊コア保護） ===")
{
    // e1 動く：このターン煌臨していたらトラッシュのソウルコアをリザーブへ戻し、BP3000以下の相手スピリットすべてをデッキ下へ
    const s = game("lumina-e1-ok")
    putNexus(s, "p1", LUMINA, 0) // Lv1
    const base = putSpirit(s, "p1", MANTIS, 2)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    const oppWeak = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const oppStrong = putSpirit(s, "p2", ELDA, 2) // BP11000
    s.players.p1.hand.push(ELDA)
    const handIdx = s.players.p1.hand.length - 1
    enterAttackFlash(s, attacker)
    const kErr = handleAction(s, "p1", { type: "kourin", handIndex: handIdx, targetInstanceId: base.instanceId })
    assert(!kErr, `煌臨成功: ${kErr}`)
    assert(s.players.p1.soulCore?.zone === "trash", "煌臨でソウルコアがトラッシュにある")

    const deckBefore = s.players.p2.deck.length
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(s.players.p1.soulCore?.zone === "reserve", "エンドステップでソウルコアがリザーブに戻った")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppWeak.instanceId), "BP3000以下の相手スピリットがデッキ下に戻った")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "デッキの一番下に戻っている")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppStrong.instanceId), "BP4000以上の相手スピリットは残る")
}
{
    // e1 動かない：このターン煌臨していなければ発揮しない
    const s = game("lumina-e1-ng")
    putNexus(s, "p1", LUMINA, 0)
    s.players.p1.soulCore = { zone: "trash" }
    const oppWeak = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(s.players.p1.soulCore.zone === "trash", "煌臨していないターンはソウルコアが戻らない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppWeak.instanceId), "相手スピリットも戻らない")
}
{
    // e2 動く：Lv2＋煌臨中の自分スピリットがいる間、天霊のコアは相手効果で2個以下にされない（3個残る）
    const s = game("lumina-e2-ok")
    putNexus(s, "p1", LUMINA, 1) // Lv2
    putSpirit(s, "p1", VANILLA, 1, { kourinOrigins: [MANTIS] })
    const angel = putSpirit(s, "p1", ANGEL, 4)

    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 3, filter: { family: "天霊" } }, undefined, ["purple"], "magic")
    assert(angel.cores === 3, `天霊は相手効果でコア2個以下にされず3個残る（実際: ${angel.cores}）`)
}
{
    // e2 動かない：煌臨中の自分スピリットがいなければ通常通り取り除かれる
    const s = game("lumina-e2-ng")
    putNexus(s, "p1", LUMINA, 1) // Lv2
    const angel = putSpirit(s, "p1", ANGEL, 4)

    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 3, filter: { family: "天霊" } }, undefined, ["purple"], "magic")
    assert(angel.cores === 1, `煌臨中がいなければ3個取り除かれて1個になる（実際: ${angel.cores}）`)
}

console.log("=== 4. BS40-087 ドリームアブダクション（通常／かわりに分岐） ===")
{
    // 通常：煌臨中の白スピリットがいないとき、相手スピリット1体を手札に戻す
    const s = game("abduction-normal")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(ABDUCTION)
    const idx = s.players.p1.hand.length - 1
    const oppHandBefore = s.players.p2.hand.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `通常使用: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "相手スピリットが場を離れた")
    assert(s.players.p2.hand.length === oppHandBefore + 1, "手札に戻った")
}
{
    // かわりに：煌臨中の自分の白スピリットがいるとき、かわりに相手アルティメットをデッキ下に戻す（手札戻しは起きない）
    const s = game("abduction-instead")
    putSpirit(s, "p1", ELDA, 1, { kourinOrigins: [MANTIS] })
    putSpirit(s, "p2", ULT, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(ABDUCTION)
    const idx = s.players.p1.hand.length - 1
    const oppHandBefore = s.players.p2.hand.length
    const oppDeckBefore = s.players.p2.deck.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `かわりに適用: ${err}`)
    assert(s.players.p2.hand.length === oppHandBefore, "かわりに発動なので手札には戻らない")
    assert(s.players.p2.deck.length === oppDeckBefore + 1, "かわりに1体だけがデッキ下に戻った")
    assert(s.players.p2.field.spirits.length === 1, "1体だけ残り両方同時には発動しない")
}
{
    // 動かない：煌臨中の白スピリットがおらず相手場にアルティメットしかいないときは使用できない
    const s = game("abduction-ng")
    putSpirit(s, "p1", VANILLA, 1, { kourinOrigins: [MANTIS] }) // 赤の煌臨中（白ではない）
    putSpirit(s, "p2", ULT, 1)
    s.players.p1.hand.push(ABDUCTION)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(err !== null, "煌臨中の白スピリットがいないとアルティメットは対象にできず使用不可")
}

console.log("=== 5. BS40-090 リカバリースター（回復＋煌臨中回復時ブロック不可） ===")
{
    // 動く：疲労した煌臨中スピリットを回復させると、その個体だけがLv1相手スピリットからブロックされない
    const s = game("recovery-ok")
    const otherSp = putSpirit(s, "p1", VANILLA, 1, { rested: false })
    const kourinSp = putSpirit(s, "p1", VANILLA, 1, { kourinOrigins: [MANTIS], rested: true })
    const oppLv1 = putSpirit(s, "p2", VANILLA, 1) // Lv1
    const oppLv2 = putSpirit(s, "p2", VANILLA, 3) // Lv2
    s.players.p1.hand.push(RECOVERY)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `リカバリースター使用: ${err}`)
    assert(!kourinSp.isRested, "疲労していた煌臨中スピリットが回復した")
    assert(timedContentsOn(s, kourinSp).some((c) => c.type === "unblockable"), "回復した煌臨中スピリットにブロック不可が付与された")
    assert(!timedContentsOn(s, otherSp).some((c) => c.type === "unblockable"), "回復させていないスピリットには付かない")

    // 実際にアタックして Lv1 でブロック不可・Lv2 でブロック可能を確かめる
    const e1 = handleAction(s, "p1", { type: "nextPhase" })
    assert(!e1, `アタックステップ移行: ${e1}`)
    const e2 = handleAction(s, "p1", { type: "attack", instanceId: kourinSp.instanceId })
    assert(!e2, `アタック宣言: ${e2}`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const b1 = declareBlock(s, "p2", oppLv1.instanceId)
    assert(b1 !== null, "Lv1の相手スピリットからはブロックできない")
    const b2 = declareBlock(s, "p2", oppLv2.instanceId)
    assert(b2 === null, `Lv2の相手スピリットからはブロックできる: ${b2}`)
}
{
    // 動かない1：煌臨中でない疲労スピリットを回復させてもブロック不可は付かない
    const s = game("recovery-not-kourin")
    const plain = putSpirit(s, "p1", VANILLA, 1, { rested: true })
    s.players.p1.hand.push(RECOVERY)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `使用成功: ${err}`)
    assert(!plain.isRested, "回復はする")
    assert(!timedContentsOn(s, plain).some((c) => c.type === "unblockable"), "煌臨中でないのでブロック不可は付かない")
}
{
    // 動かない2：元から回復状態の煌臨中スピリットを選んでもブロック不可は付かない
    const s = game("recovery-already-active")
    const kourinSp = putSpirit(s, "p1", VANILLA, 1, { kourinOrigins: [MANTIS], rested: false })
    s.players.p1.hand.push(RECOVERY)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `使用成功: ${err}`)
    assert(!timedContentsOn(s, kourinSp).some((c) => c.type === "unblockable"), "元から回復状態なら「回復させたとき」に当たらずブロック不可は付かない")
}

console.log("=== 6. BS40-092 フルファイア（BP-5000／かわりにBP-10000＋BP0破壊） ===")
{
    // 通常（-5000）：BP1000はBP0になり破壊、BP6000（アルティメットLv3）はBP1000で生存
    const s = game("fullfire-normal")
    const oppWeak = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const oppMid = putSpirit(s, "p2", ULT, 1) // Lv3 BP6000
    s.players.p1.hand.push(FULLFIRE)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `通常フルファイア: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppWeak.instanceId), "BP1000は-5000でBP0になり破壊された")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppMid.instanceId), "BP6000は-5000で残り破壊されない")
    assert(effectiveBp(s, "p2", oppMid) === 1000, `BP6000-5000=1000（実際: ${effectiveBp(s, "p2", oppMid)}）`)
}
{
    // かわりに（-10000）：煌臨中の黄スピリットがいればBP10000のアルティメットLv4も破壊、BP11000のエルダLv2はBP1000で残る（-5000と二重にならない）
    const s = game("fullfire-instead")
    putSpirit(s, "p1", ANGEL, 1, { kourinOrigins: [MANTIS] })
    const opp10k = putSpirit(s, "p2", ULT, 3) // Lv4 BP10000
    const opp11k = putSpirit(s, "p2", ELDA, 2) // Lv2 BP11000
    s.players.p1.hand.push(FULLFIRE)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `かわりにフルファイア: ${err}`)
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === opp10k.instanceId), "BP10000は-10000でBP0になり破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp11k.instanceId), "BP11000は-10000でBP1000残り破壊されない")
    assert(effectiveBp(s, "p2", opp11k) === 1000, `BP11000-10000=1000（実際: ${effectiveBp(s, "p2", opp11k)}）`)
}

console.log("=== 7. SD37-014 エヴォリューションアタック（破壊→煌臨中回復＋赤シンボル+1） ===")
{
    // 動く：BP10000以下の相手アルティメットを破壊し、煌臨中の自分スピリットだけが回復して赤シンボル+1
    const s = game("evol-ok")
    const otherSp = putSpirit(s, "p1", VANILLA, 1, { rested: false })
    const kourinSp = putSpirit(s, "p1", VANILLA, 1, { kourinOrigins: [MANTIS], rested: true })
    const oppUlt = putSpirit(s, "p2", ULT, 1) // BP6000
    s.players.p1.hand.push(EVOL)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `エヴォリューションアタック使用: ${err}`)
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "BP6000アルティメットを破壊した")
    assert(!kourinSp.isRested, "煌臨中の自分スピリットが回復した")
    assert(timedContentsOn(s, kourinSp).some((c) => c.type === "symbolAdd" && c.color === "red" && c.count === 1), "そのスピリットに赤シンボル+1が付いた")
    assert(!timedContentsOn(s, otherSp).some((c) => c.type === "symbolAdd"), "回復させていない別スピリットには付かない")
}
{
    // 動かない：破壊はしたが煌臨中でない自分スピリットしかいないとき、回復もシンボル追加も起きない
    const s = game("evol-no-kourin")
    const plain = putSpirit(s, "p1", VANILLA, 1, { rested: true })
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(EVOL)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `使用成功: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "相手スピリットは破壊された")
    assert(plain.isRested, "煌臨中でないスピリットは回復しない")
    assert(!timedContentsOn(s, plain).some((c) => c.type === "symbolAdd"), "シンボル追加も起きない")
}

console.log("=== 8. SD38-014 バインディングペタル（疲労→煌臨中がいれば疲労相手を手札戻し） ===")
{
    // 動く：煌臨中の自分スピリットがいるとき、相手スピリットを疲労させてそのまま手札に戻す
    const s = game("petal-ok")
    putSpirit(s, "p1", VANILLA, 1, { kourinOrigins: [MANTIS] })
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(PETAL)
    const idx = s.players.p1.hand.length - 1
    const oppHandBefore = s.players.p2.hand.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `バインディングペタル使用: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "疲労させた相手スピリットが手札に戻った")
    assert(s.players.p2.hand.length === oppHandBefore + 1, "相手手札が1枚増えた")
}
{
    // 動かない：煌臨中の自分スピリットがいないときは疲労するだけで手札に戻らない
    const s = game("petal-ng")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(PETAL)
    const idx = s.players.p1.hand.length - 1
    const oppHandBefore = s.players.p2.hand.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(!err, `使用成功: ${err}`)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId) && oppSp.isRested, "相手スピリットは疲労状態で場に残る")
    assert(s.players.p2.hand.length === oppHandBefore, "手札には戻らない")
}
{
    // 動かない2：相手アルティメットしかいないときは疲労の対象にできない
    const s = game("petal-ult")
    putSpirit(s, "p1", VANILLA, 1, { kourinOrigins: [MANTIS] })
    putSpirit(s, "p2", ULT, 1)
    s.players.p1.hand.push(PETAL)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(err !== null, "相手アルティメットは対象にできず使用不可")
}

console.log("すべてのチェックに合格しました 🎉（part1873）")
