// smoke パート1429（BS33 u17：F39 skipSteps の refresh+main／F40 ownAttackerBeforeBlockHasFamily + onUnblocked／F41 lifeGuard total の全原因記録）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolCount } from "../../shared/rules"

const TIDAL = "BS33-X06" // 戦国六武将タイダル・ブルー（青・アルティメット・コスト8）
const KITSUNEBI = "BS33-080" // 狐火インパクト（黄・マジック・コスト5）
const HAKUSHO = "BS33-079" // 白晶防壁（白・マジック・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const YOKAI = "BS31-057" // ヌリカベ（黄・スピリット・コスト4・系統:家臣/妖戒）
const RED_BRAVE = "BS10-063" // 飛槍獣バリ・スター（赤・ブレイヴ・コスト5・赤シンボル1）
const COST6 = "BS01-X01" // 龍皇ジークフリード（赤・スピリット・コスト6）
const COST10 = "BS10-X01" // 幻羅星龍ガイ・アスラ（赤・スピリット・コスト10）
const KYUBI = "TEST-U17-KYUBI" // テスト用［九尾フォックス］（黄・妖戒・1シンボル）
CARD_DB.set(KYUBI, { ...getCard(YOKAI), cardId: KYUBI, name: "九尾フォックス", effects: [] } as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TIDAL).name === "戦国六武将タイダル・ブルー" && getCard(TIDAL).type === "ultimate", "TIDALは戦国六武将タイダル・ブルー")
    assert(getCard(KITSUNEBI).name === "狐火インパクト" && getCard(KITSUNEBI).type === "magic", "KITSUNEBIは狐火インパクト")
    assert(getCard(HAKUSHO).name === "白晶防壁" && getCard(HAKUSHO).type === "magic", "HAKUSHOは白晶防壁")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(YOKAI).name === "ヌリカベ" && getCard(YOKAI).family.includes("妖戒"), "YOKAIは系統「妖戒」")
    assert(getCard(RED_BRAVE).name === "飛槍獣バリ・スター" && getCard(RED_BRAVE).symbol.includes("red"), "RED_BRAVEは赤シンボル持ちブレイヴ")
    assert(getCard(COST6).name === "龍皇ジークフリード" && getCard(COST6).cost === 6, "COST6はコスト6スピリット")
    assert(getCard(COST10).name === "幻羅星龍ガイ・アスラ" && getCard(COST10).cost === 10, "COST10はコスト10スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

const hasSymbolSet = (s: GameState): boolean => s.timedEffects.some((r) => r.content.some((c) => c.type === "symbolSet"))

console.log("=== 1a. F39（BS33-X06）：ソウルコアありでリフレッシュ＋メインステップを行えない ===")
{
    const s = game("f39-hit")
    const tidal = putUltimate(s, "p1", TIDAL, 4)
    s.players.p1.soulCore = { zone: "instance", instanceId: tidal.instanceId }
    const oppTarget = putSpirit(s, "p2", COST6, 1)
    const oppRested = putSpirit(s, "p2", COST10, 1)
    oppRested.isRested = true
    s.players.p2.trashCores = 3

    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: tidal.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "コスト7以下の相手スピリットを破壊")
    assert((s.players.p1.soulCore?.zone as string) === "removed", "ソウルコアはゲームから除外された")

    // バトルを終わらせてターン終了 → 相手ターンへ
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    const p2ReserveBefore = s.players.p2.reserve
    const p2HandBefore = s.players.p2.hand.length
    handleAction(s, "p1", { type: "endTurn" })

    assert((s.turnPlayer as string) === "p2", "相手のターンになった")
    assert(s.players.p2.reserve === p2ReserveBefore + 1, "コアステップは通常どおり（+1）")
    assert(s.players.p2.hand.length === p2HandBefore + 1, "ドローステップは通常どおり（+1枚）")
    assert(oppRested.isRested === true, "リフレッシュステップを行えないため疲労スピリットは回復しない")
    assert(s.players.p2.trashCores === 3, "リフレッシュステップを行えないためトラッシュのコアは戻らない")
    assert((s.phase as string) === "attack", "メインステップを行えずアタックステップから始まる")
    assert(!s.timedEffects.some((r) => r.content.some((c) => c.type === "playerRule" && c.rule.type === "skipSteps")), "skipSteps 記録は使い切られている")

    // その次の相手ターンはリフレッシュ・メインステップを通常どおり行う
    handleAction(s, "p2", { type: "endTurn" })
    handleAction(s, "p1", { type: "endTurn" })
    assert((s.turnPlayer as string) === "p2", "次の相手のターンになった")
    assert((oppRested.isRested as boolean) === false, "その次のターンではリフレッシュステップで回復する")
    assert(s.players.p2.trashCores === 0, "その次のターンではトラッシュのコアがリザーブに戻る")
    assert((s.phase as string) === "main", "その次のターンではメインステップを行う")
}

console.log("=== 1b. F39（BS33-X06）：ソウルコア1個のみで消滅してもステップ飛ばしが発揮する（Q983） ===")
{
    const s = game("f39-vanish")
    const tidal = putUltimate(s, "p1", TIDAL, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: tidal.instanceId }
    const oppRested = putSpirit(s, "p2", COST10, 1)
    oppRested.isRested = true

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: tidal.instanceId })
    assert((s.players.p1.soulCore?.zone as string) === "removed", "ソウルコアを除外")
    assert(!s.players.p1.field.ultimates.some((x) => x.instanceId === tidal.instanceId), "コア0になり消滅した")

    // フラッシュ①を閉じてバトル終了→ターン終了
    if (s.battle) {
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
    }
    handleAction(s, "p1", { type: "endTurn" })
    assert((s.turnPlayer as string) === "p2" && (s.phase as string) === "attack" && oppRested.isRested === true, "消滅しても相手のリフレッシュ・メインステップを飛ばす")
}

console.log("=== 1c. F39（BS33-X06）：ソウルコアが自身に無いときはステップ飛ばしが発揮しない ===")
{
    const s = game("f39-nosoul")
    const tidal = putUltimate(s, "p1", TIDAL, 4)
    s.players.p1.soulCore = { zone: "reserve" }
    const oppRested = putSpirit(s, "p2", COST10, 1)
    oppRested.isRested = true
    s.players.p2.trashCores = 2

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: tidal.instanceId })
    assert((s.players.p1.soulCore?.zone as string) === "reserve", "ソウルコアはリザーブのまま")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "endTurn" })

    assert((s.turnPlayer as string) === "p2" && (s.phase as string) === "main", "通常どおりメインステップになる")
    assert((oppRested.isRested as boolean) === false && s.players.p2.trashCores === 0, "通常どおりリフレッシュステップを行う")
}

console.log("=== 2a. F40（BS33-080）：フラッシュ①で使用→ブロックされなかったとき黄シンボル2つ（合体ブレイヴ込み：Q25456） ===")
{
    const s = game("f40-unblocked")
    const yokai = putSpirit(s, "p1", YOKAI, 1)
    combineBrave(s, "p1", yokai, RED_BRAVE)
    assert(instanceSymbolCount(yokai) === 2, "合体直後は黄1＋赤1の2シンボル")
    s.players.p1.hand.push(KITSUNEBI)
    const idx = s.players.p1.hand.length - 1

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: yokai.instanceId })
    // 防御側パス→アタック側のフラッシュ①で狐火インパクトを使用
    handleAction(s, "p2", { type: "pass" })
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: idx })
    assert(castErr === null, `ブロック宣言前のフラッシュ①で使用できる: ${castErr}`)
    // この時点（予約だけ）ではまだ symbolSet されていない
    assert(!hasSymbolSet(s), "ブロック宣言前はまだ symbolSet されていない")

    // フラッシュ①を閉じてブロックせずライフで受ける
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const lifeBefore = s.players.p2.life
    handleAction(s, "p2", { type: "takeLife" })
    // onUnblocked で黄シンボル2つになり（赤ブレイヴのシンボルは足されない＝合計2）、ライフが2減る
    assert(s.players.p2.life === lifeBefore - 2, `相手のライフが2減る（残り${s.players.p2.life}）`)
    // バトル終了後は symbolSet が消える
    assert(s.battle === null && !hasSymbolSet(s), "バトル終了後は symbolSet が消える")
}

console.log("=== 2b. F40（BS33-080）：合体なし＋［九尾フォックス］ありで全軽減（コスト2）＆ブロックされなかったとき黄シンボル2つ ===")
{
    const s = game("f40-unblocked-single")
    const yokai = putSpirit(s, "p1", KYUBI, 1)
    assert(instanceSymbolCount(yokai) === 1, "合体前はシンボル1")
    s.players.p1.hand.push(KITSUNEBI)
    const idx = s.players.p1.hand.length - 1

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: yokai.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: idx }) === null, "フラッシュ①で使用できる")
    assert(s.players.p1.reserve === reserveBefore - 2, `九尾フォックスにより全軽減でコスト2支払い（残り${s.players.p1.reserve}）`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const lifeBefore = s.players.p2.life
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === lifeBefore - 2, `シンボルが黄2つになりライフが2減る（残り${s.players.p2.life}）`)
    assert(instanceSymbolCount(yokai) === 1, "バトル終了後はシンボル1に戻る")
}

console.log("=== 2c. F40（BS33-080）：ブロックされたときはシンボルが変わらない ===")
{
    const s = game("f40-blocked")
    const yokai = putSpirit(s, "p1", YOKAI, 1)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(KITSUNEBI)
    const idx = s.players.p1.hand.length - 1

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: yokai.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: idx })
    assert(castErr === null, `フラッシュ①で使用できる: ${castErr}`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(blockErr === null, `ブロック成功: ${blockErr}`)
    assert(instanceSymbolCount(yokai) === 1 && !hasSymbolSet(s), "ブロックされたのでシンボルは1のまま変わらない")
}

console.log("=== 2d. F40（BS33-080）：使用条件を満たさない場面（メイン・非妖戒アタック・ブロック後フラッシュ②）では使用不可 ===")
{
    // メインステップ
    const s1 = game("f40-main")
    putSpirit(s1, "p1", YOKAI, 1)
    s1.players.p1.hand.push(KITSUNEBI)
    s1.phase = "main"
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: s1.players.p1.hand.length - 1 }) !== null, "メインステップでは使用できない")

    // 系統「妖戒」を持たないスピリットのアタック中
    const s2 = game("f40-non-yokai")
    const van = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand.push(KITSUNEBI)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: van.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.length - 1 }) !== null, "妖戒でないスピリットのアタック中は使用できない")

    // ブロック宣言後のフラッシュ②
    const s3 = game("f40-after-block")
    const yokai = putSpirit(s3, "p1", YOKAI, 1)
    const blocker = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand.push(KITSUNEBI)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: yokai.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "block", instanceId: blocker.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: s3.players.p1.hand.length - 1 }) !== null, "ブロック宣言後のフラッシュ②では使用できない")
}

console.log("=== 3a. F41（BS33-079）：ソウルコア支払いで効果ライフ減少→アタック減少も合計1に収める（相手0体でも使用可） ===")
{
    const s = game("f41-effect-then-attack")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand.push(HAKUSHO)
    const idx = s.players.p1.hand.length - 1
    // 相手スピリットが0体でも、ソウルコア支払いなら使用できる（2026-12-14 ユーザー確認）
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットは0体")
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: idx, paySoulCoreFromReserve: true })
    assert(castErr === null, `相手スピリット0体でもソウルコア支払いなら使用できる: ${castErr}`)

    // 1回目：効果によるライフ減少（1減る）
    resolveAction(s, "p2", null, { type: "opponentLifeToReserve", count: 1 })
    assert(s.players.p1.life === 4, `効果でライフが1減る（残り${s.players.p1.life}）`)

    // 2回目：効果によるライフ減少（合計1に達しているので減らない）
    resolveAction(s, "p2", null, { type: "opponentLifeToReserve", count: 1 })
    assert(s.players.p1.life === 4, `2回目の効果ダメージでは減らない（残り${s.players.p1.life}）`)

    // 3回目：アタックによるライフ減少（すでに合計1減っているので減らない）
    const oppAtk = putSpirit(s, "p2", COST6, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 4, `続くアタックでも減らない（残り${s.players.p1.life}）`)
}

console.log("=== 3b. F41（BS33-079）：コスト支払いによるライフ減少→続く効果ダメージでも減らない ===")
{
    const s = game("f41-cost-then-effect")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand.push(HAKUSHO)
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, paySoulCoreFromReserve: true })
    assert(castErr === null, `ソウルコア支払いで使用: ${castErr}`)

    // コスト支払いで自分のライフ1個をリザーブに置く
    resolveAction(s, "p1", null, { type: "removeCores", from: ["life"], to: "reserve", count: 1, side: "own" })
    assert(s.players.p1.life === 4, `コスト支払いでライフが1減る（残り${s.players.p1.life}）`)

    // 続く効果によるライフ減少は合計1に達しているため減らない
    resolveAction(s, "p2", null, { type: "opponentLifeToReserve", count: 1 })
    assert(s.players.p1.life === 4, `コスト支払い後の効果ダメージでは減らない（残り${s.players.p1.life}）`)
}

console.log("=== 3c. F41（BS33-079）：ソウルコアを使わずに支払ったときはライフ制限が付かない ===")
{
    const s = game("f41-nosoul")
    s.players.p1.soulCore = { zone: "reserve" }
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(HAKUSHO)
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, targetInstanceId: oppSp.instanceId, paySoulCoreFromReserve: false })
    assert(castErr === null, `通常コアのみで相手スピリットを手札に戻せる: ${castErr}`)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットが手札に戻った")

    resolveAction(s, "p2", null, { type: "opponentLifeToReserve", count: 1 })
    resolveAction(s, "p2", null, { type: "opponentLifeToReserve", count: 1 })
    assert(s.players.p1.life === 3, `ソウルコア不使用時はライフ制限が付かず2減る（残り${s.players.p1.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1429）")
