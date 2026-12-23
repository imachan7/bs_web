// smoke パート1853（BS40 u17：BS40-037/044/046/048/050/088/089/RV007/RV008 とバースト lifeReduced 受け渡し）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activateBurstCard, applyDeclaredBursts, declareHandIgnoredBurst } from "../../server/src/logic/keywords/burst"
import { instanceSymbolCount } from "../../server/src/logic/EffectModules"
import { hasSuperArmorAgainst } from "../../shared/rules/constraints"

const C037 = "BS40-037" // 勇輝メカスマニアデビル（白・コスト4・武装）
const C044 = "BS40-044" // 天使キューリン（黄・コスト1・天霊）
const C046 = "BS40-046" // 天使ビビビエル（黄・コスト3・天霊）
const C048 = "BS40-048" // 天使レムリエル（黄・コスト4・天霊）
const C050 = "BS40-050" // 果物人スター・ルーツ（黄・コスト5・漂精）
const C088 = "BS40-088" // エクスティンクションウォール（白・コスト5・マジック）
const C089 = "BS40-089" // ビームゲート（白・コスト5・マジック）
const RV007 = "BS40-RV007" // 神機ミョルニール（白・コスト2・武装）
const RV008 = "BS40-RV008" // 巨神機トール（白・コスト7・武装）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const HYOUSEI = "BS01-006" // メラット（赤・コスト2・漂精・BP3000）
const BUSOU_3 = "BS01-084" // ガトリングスタンド（白・コスト3・武装・BP3000）
const BUSOU_4 = "BS01-089" // デュアルキャノン・ベル（白・コスト4・武装・BP3000）
const DOUBLE_SYM = "BS04-X13" // 魔龍帝ジークフリード（赤・コスト9・ダブルシンボル）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C037).name === "勇輝メカスマニアデビル" && getCard(C037).type === "spirit", "C037は勇輝メカスマニアデビル")
    assert(getCard(C044).name === "天使キューリン" && getCard(C044).type === "spirit", "C044は天使キューリン")
    assert(getCard(C046).name === "天使ビビビエル" && getCard(C046).type === "spirit", "C046は天使ビビビエル")
    assert(getCard(C048).name === "天使レムリエル" && getCard(C048).type === "spirit", "C048は天使レムリエル")
    assert(getCard(C050).name === "果物人スター・ルーツ" && getCard(C050).type === "spirit", "C050は果物人スター・ルーツ")
    assert(getCard(C088).name === "エクスティンクションウォール" && getCard(C088).type === "magic", "C088はエクスティンクションウォール")
    assert(getCard(C089).name === "ビームゲート" && getCard(C089).type === "magic", "C089はビームゲート")
    assert(getCard(RV007).name === "神機ミョルニール" && getCard(RV007).type === "spirit", "RV007は神機ミョルニール")
    assert(getCard(RV008).name === "巨神機トール" && getCard(RV008).type === "spirit", "RV008は巨神機トール")
    assert(getCard(DOUBLE_SYM).symbol.length === 2, "DOUBLE_SYMはダブルシンボル")
    assert(getCard(HYOUSEI).family.includes("漂精") && getCard(HYOUSEI).cost <= 6, "HYOUSEIは漂精コスト6以下")
    assert(getCard(BUSOU_3).family.includes("武装") && getCard(BUSOU_3).cost === 3, "BUSOU_3は武装コスト3")
    assert(getCard(BUSOU_4).family.includes("武装") && getCard(BUSOU_4).cost === 4, "BUSOU_4は武装コスト4")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "yellow" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS40-088: ライフが2減ってバースト発動 → ライフに2個置き、フラッシュ効果でアタックステップ終了 ===")
{
    const s = game("bs40-088-life2", true)
    const atk = put(s, "p1", DOUBLE_SYM, 1)
    put(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", C088)
    s.players.p2.life = 5
    s.players.p2.reserve = 6

    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    // ライフが5→3に減り、バースト発動の確認が出る
    assert(s.players.p2.life === 3, `ダブルシンボルでライフが5→3（実測: ${s.players.p2.life}）`)
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.burstActivate?.cardId === C088, "BS40-088の発動確認が出る")
    assert(s.pendingChoice?.burstActivate?.lifeReduced === 2, `DeclaredBurst.lifeReduced に 2 が乗る（実測: ${s.pendingChoice?.burstActivate?.lifeReduced}）`)

    // バーストを発動する
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // ボイドから2個ライフに置かれ、フラッシュ効果の支払い確認が出る
    assert(s.players.p2.life === 5, `減った2個ぶんボイドからライフに置き3→5（実測: ${s.players.p2.life}）`)
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "option", "続けてフラッシュ効果の支払い確認が出る")

    // コストを支払ってフラッシュ効果を発揮する
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 支払い確認があれば支払う
    if (s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.[0] !== undefined) {
        handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    // バトル終了後、アタックステップが終了してエンドステップへ（または次のターンへ）
    assert(s.phase !== "attack" || s.turnPlayer !== "p1", `アタックステップが終了する（実測: phase=${s.phase}, turnPlayer=${s.turnPlayer}）`)
}

console.log("=== 2. BS40-088: 条件を無視して発動（宣言経路・直接経路）→ ライフ0個置き、フラッシュ効果の確認は出る ===")
{
    // 2a: declareHandIgnoredBurst（DeclaredBurst.ignoreCondition: true）
    const s = game("bs40-088-ignore-declared", true)
    s.players.p1.life = 3
    s.players.p1.reserve = 6
    s.players.p1.hand = [C088]
    const ok = declareHandIgnoredBurst(s, "p1", C088)
    assert(ok, "条件無視の宣言ができる")
    assert(s.declaredBursts?.[0]?.lifeReduced === 0, "ignoreCondition の DeclaredBurst.lifeReduced は 0")
    applyDeclaredBursts(s, true)
    assert(s.players.p1.life === 3, "条件無視発動ではライフに0個置く（増えない）")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "0個置きでもフラッシュ効果の確認が出る")

    // 2b: activateBurstCard(..., ignoreCondition = true)（直接発動経路）
    const s2 = game("bs40-088-ignore-direct", true)
    s2.players.p1.life = 3
    s2.players.p1.reserve = 6
    placeBurst(s2, "p1", C088)
    const ok2 = activateBurstCard(s2, "p1", C088, "set", true)
    assert(ok2, "直接発動（ignoreCondition）ができる")
    assert(s2.players.p1.life === 3, "直接の条件無視発動でもライフに0個置く（増えない）")
    assert(s2.pendingChoice?.pid === "p1" && s2.pendingChoice.kind === "option", "直接発動でもフラッシュ効果の確認が出る")
}

console.log("=== 3. BS40-037: 相手アタックステップ開始時の強制アタック指定（e1）とLv2相手破壊時召喚（e2） ===")
{
    const s = game("bs40-037", false)
    const dev = put(s, "p2", C037, 2) // Lv2
    const oppA = put(s, "p1", VANILLA, 1)
    const oppB = put(s, "p1", VANILLA, 1)

    // p1 のアタックステップ開始時に p2 の BS40-037-e1 が発火し、p1 のスピリット1体に mustAttack が付く
    handleAction(s, "p1", { type: "nextPhase" })
    const marked = [oppA, oppB].find((x) => s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === x.instanceId && t.content.some((c) => c.type === "mustAttack")))
    assert(marked !== undefined, "BS40-037-e1: 相手のスピリット1体に最初のアタック強制が付く")

    // Lv2 で相手によって破壊されると e2 が発火する
    const beforeLog = s.log.length
    destroySpirit(s, "p2", dev.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s.log.length > beforeLog, "BS40-037-e2: 相手による破壊時に効果が処理される")
}

console.log("=== 4. BS40-044: アタック不可（e1）と相手による破壊時のライフ+1（e2） ===")
{
    const s = game("bs40-044", false)
    const q = put(s, "p1", C044, 1)
    s.players.p1.life = 4
    handleAction(s, "p1", { type: "nextPhase" })
    const err = handleAction(s, "p1", { type: "attack", instanceId: q.instanceId })
    assert(err !== null, "BS40-044-e1: アタックできない")

    // 相手によって破壊されるとライフ+1
    destroySpirit(s, "p1", q.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.life === 5, "BS40-044-e2: 相手による破壊でボイドからライフにコア1個")
}

console.log("=== 5. BS40-046: アクセル（e1）・召喚時（e2）・アタック時（e3）のBP-3000破壊 ===")
{
    const s = game("bs40-046", false)
    const e1Target = put(s, "p2", BUSOU_3, 1) // BP3000
    s.players.p1.hand = [C046, C046]
    s.players.p1.reserve = 10

    // アクセル使用（メインステップでもフラッシュ効果として使える）
    const accErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" })
    assert(accErr === null, `BS40-046-e1: アクセルを使用できる（${accErr}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === e1Target.instanceId), "BS40-046-e1: BP-3000でBP0になった相手スピリットを破壊")
    assert(s.players.p1.tegamoto.includes(C046), "BS40-046-e1: 発揮後に手元へ置かれる")

    // 召喚時（e2）
    const e2Target = put(s, "p2", BUSOU_3, 1) // BP3000
    const sumErr = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sumErr === null, `BS40-046-e2: 召喚できる（${sumErr}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === e2Target.instanceId), "BS40-046-e2: 召喚時BP-3000でBP0破壊")

    // アタック時（e3）
    const bibi = s.players.p1.field.spirits.find((x) => x.cardId === C046)!
    const e3Target = put(s, "p2", BUSOU_3, 1) // BP3000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: bibi.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === e3Target.instanceId), "BS40-046-e3: アタック時BP-3000でBP0破壊")
}

console.log("=== 6. BS40-048: 召喚時3枚オープン、天霊の数までスピリットを手札に加え残りを破棄（Q6410） ===")
{
    const s = game("bs40-048", false)
    s.players.p1.hand = [C048]
    s.players.p1.reserve = 10
    // デッキ上3枚をスピリット2枚＋マジック1枚にする（自身のみ＝天霊1体なので1枚手札・2枚破棄）
    s.players.p1.deck = [VANILLA, BUSOU_3, C089, VANILLA]
    const sumErr = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sumErr === null, `BS40-048: 召喚できる（${sumErr}）`)
    assert(s.players.p1.hand.length === 1, `BS40-048-e1: 自身1体ぶん1枚を手札に加える（実測: ${s.players.p1.hand.length}）`)
    assert(s.players.p1.trashCards.length === 2, `BS40-048-e1: 残り2枚を破棄する（実測: ${s.players.p1.trashCards.length}）`)
}

console.log("=== 7. BS40-050: 【増食：コスト6以下】（e1）と漂精5体以上BP+15000・黄シンボル+1（e2・e3） ===")
{
    const s = game("bs40-050", false)
    s.players.p1.hand = [C050]
    s.players.p1.reserve = 10
    // デッキ上2枚に漂精コスト2と非漂精を置く
    s.players.p1.deck = [HYOUSEI, VANILLA, VANILLA]
    const sumErr = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) // Lv2
    assert(sumErr === null, `BS40-050: 召喚できる（${sumErr}）`)
    const star = s.players.p1.field.spirits.find((x) => x.cardId === C050)!
    assert(s.players.p1.field.spirits.some((x) => x.cardId === HYOUSEI), "BS40-050-e1: 増食で漂精コスト6以下を無償召喚")
    assert(s.players.p1.trashCards.includes(VANILLA), "BS40-050-e1: 残ったカードを破棄")

    // 漂精4体（star + HYOUSEI + 2体）ではまだ発動しない
    put(s, "p1", HYOUSEI, 1)
    put(s, "p1", HYOUSEI, 1)
    assert(effectiveBp(s, "p1", star) === 5000, "BS40-050-e2: 漂精4体ではBP+15000されない")
    assert(instanceSymbolCount(star) === 1, "BS40-050-e3: 漂精4体ではシンボルが増えない")

    // 5体目を出すと BP+15000 & 黄シンボル+1
    put(s, "p1", HYOUSEI, 1)
    assert(effectiveBp(s, "p1", star) === 20000, `BS40-050-e2: 漂精5体でBP+15000（実測: ${effectiveBp(s, "p1", star)}）`)
    assert(instanceSymbolCount(star) === 2, `BS40-050-e3: 漂精5体で黄シンボル+1（実測: ${instanceSymbolCount(star)}）`)
}

console.log("=== 8. BS40-089: メインで武装をコスト合計8まで無償召喚（e1）・フラッシュでスピリットBP+5000（e2） ===")
{
    const s = game("bs40-089", false)
    s.players.p1.hand = [C089, C089]
    s.players.p1.reserve = 10
    // デッキ上2枚に武装コスト3と武装コスト4（合計7 <= 8）
    s.players.p1.deck = [BUSOU_3, BUSOU_4, VANILLA]
    const mainErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(mainErr === null, `BS40-089-e1: メイン効果を使用できる（${mainErr}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BUSOU_3) && s.players.p1.field.spirits.some((x) => x.cardId === BUSOU_4), "BS40-089-e1: コスト合計8以下の武装2体を無償召喚")

    // フラッシュ効果（相手スピリットも対象に取れる）
    const oppSp = put(s, "p2", VANILLA, 1) // BP1000
    const flErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(flErr === null, `BS40-089-e2: フラッシュ効果を使用できる（${flErr}）`)
    const buffed = s.players.p1.field.spirits.some((x) => effectiveBp(s, "p1", x) >= 8000) || effectiveBp(s, "p2", oppSp) === 6000
    assert(buffed, "BS40-089-e2: スピリット1体がBP+5000される")
}

console.log("=== 9. BS40-RV007: 【超装甲：赤/緑】（e1）とLv2フラッシュ疲労コストで武装回復＋BP+5000（e2） ===")
{
    const s = game("bs40-rv007", false)
    const mj = put(s, "p1", RV007, 2) // Lv2
    const ally = put(s, "p1", BUSOU_3, 1) // BP3000
    ally.isRested = true

    assert(hasSuperArmorAgainst(s, mj, ["red"]) && hasSuperArmorAgainst(s, mj, ["green"]), "BS40-RV007-e1: 超装甲：赤/緑を持つ")
    assert(!hasSuperArmorAgainst(s, mj, ["white"]), "BS40-RV007-e1: 白は超装甲の対象外")

    // アタックステップのフラッシュで起動（防御側p2がパスしてp1に優先権が回る）
    const atk = put(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: mj.instanceId, effectId: "BS40-RV007-e2" })
    assert(actErr === null, `BS40-RV007-e2: アタックステップのフラッシュで起動できる（${actErr}）`)
    assert(mj.isRested, "BS40-RV007-e2: 自身が疲労する")
    assert(!ally.isRested, "BS40-RV007-e2: 神機ミョルニール以外の武装スピリットが回復する")
    assert(effectiveBp(s, "p1", ally) === 8000, `BS40-RV007-e2: 回復したスピリットがBP+5000（実測: ${effectiveBp(s, "p1", ally)}）`)
}

console.log("=== 10. BS40-RV008: 相手アタック後バースト召喚＋BP+10000（e1）・超装甲赤（e2）・アタック/ブロック時ターン1回復（e3・e4） ===")
{
    const s = game("bs40-rv008", false)
    const oppAtk = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", RV008)
    s.players.p2.reserve = 6

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: oppAtk.instanceId })

    const thor = s.players.p2.field.spirits.find((x) => x.cardId === RV008)!
    assert(thor !== undefined, "BS40-RV008-e1: 相手スピリットのアタック後にバースト召喚")
    assert(effectiveBp(s, "p2", thor) === getCard(RV008).levels[0]!.bp + 10000, `BS40-RV008-e1: ターン終了時までBP+10000（実測: ${effectiveBp(s, "p2", thor)}）`)
    assert(hasSuperArmorAgainst(s, thor, ["red"]) && !hasSuperArmorAgainst(s, thor, ["blue"]), "BS40-RV008-e2: 超装甲：赤を持つ")

    // Lv2 に上げてブロック時回復（e4）を確認
    thor.cores = 2
    refreshLevelAsOverrides(s)
    passBothFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: thor.instanceId })
    assert(!thor.isRested, "BS40-RV008-e4: Lv2ブロック時にターン1回回復する")

    // バトル解決後、次の p2 ターンでアタック時回復（e3）を確認
    passBothFlash(s)
    endTurn(s)
    if (s.phase !== "main") runTurnStart(s)
    handleAction(s, "p2", { type: "nextPhase" })
    const atk1Err = handleAction(s, "p2", { type: "attack", instanceId: thor.instanceId })
    assert(atk1Err === null && !thor.isRested, `BS40-RV008-e3: Lv2アタック時にターン1回回復する（err=${atk1Err}, rested=${thor.isRested}, phase=${s.phase}, turnPlayer=${s.turnPlayer}）`)
    passBothFlash(s)
    takeLifeAndResolve(s, "p1")
    // 同じターン2回目のアタックでは回復しない（ターンに1回）
    const atk2Err = handleAction(s, "p2", { type: "attack", instanceId: thor.instanceId })
    assert(atk2Err === null && thor.isRested, "BS40-RV008-e3: 同じターン2回目のアタックでは回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1853）")
