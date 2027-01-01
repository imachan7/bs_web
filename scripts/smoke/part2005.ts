// smoke パート2005（BS44 S2・S3 と BS44-u05.json 7枚の全エントリ・QA・不発場面）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { fireQueuedDestroyBursts } from "../../server/src/logic/destroyedBursts"
import { effectiveCost } from "../../shared/cost"
import { isBurstSetImmune } from "../../shared/rules/level"

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const BLUE_NEXUS = "BS44-084" // 砂海の人工オアシス（青ネクサス）
const YELLOW_SPIRIT = "BS44-051" // 天使ルルエル（黄・コスト3・天霊）
const KOURIN_WITH_EFFECT = "BS40-009" // 煌臨:コスト4以上・onKourin 持ち
const KOURIN_NO_EFFECT = "BS40-RV006" // カイザーアトラス皇帝（煌臨:コスト7以上・onKourin なし）
const SUMMON_ONLY_BURST = "BS37-X06" // opponentSummonEffectResolved（alsoOnKourin なし）
const TRASH_FREEZE_AND_HAND_IMMUNE = "BS44-078" // Lv2: trashFrozen + handImmuneForPid
const HASTURK = "BS23-X06" // 異海双龍ハスターク（バースト発動にカードコスト支払い＝プレイヤー対象）
const BRAVE_COST4 = "BS44-071" // 天戦車メルカバー（黄・コスト4ブレイヴ、合体BP+あり）
const MAGIC_BURST = "BS44-093" // ヒーリングエイド（マジック）
const OWN_BURST_ACTIVATE = "BS18-016" // 相手エンドステップ、アタック0回なら自分の紫バーストを条件無視で発動

console.log("=== 前提: BS44 u05 カードとテスト用カードの機械確認 ===")
{
    assert(getCard("BS44-012").name === "超弩級星艦シュバルツシルト・ドラゴン" && getCard("BS44-012").family.includes("星竜"), "BS44-012")
    assert(getCard("BS44-019").name === "カイゼルマスタッシュスネーク" && getCard("BS44-019").family.includes("妖蛇"), "BS44-019")
    assert(getCard("BS44-034").name === "七大英雄獣ライオ・アイアース" && getCard("BS44-034").family.includes("剣獣"), "BS44-034")
    assert(getCard("BS44-057").name === "水の天使ティファニエル" && getCard("BS44-057").family.includes("天霊"), "BS44-057")
    assert(getCard("BS44-064").name === "砂海賊王クロコヘテプ" && getCard("BS44-064").family.includes("獣頭"), "BS44-064")
    assert(getCard("BS44-059").name === "砂海の神官キジマーム" && getCard("BS44-059").type === "spirit", "BS44-059")
    assert(getCard("BS44-X06").name === "闇輝石六将 砂海賊神ファラオム" && getCard("BS44-X06").type === "spirit", "BS44-X06")
    assert(getCard("BS43-071").effects.some((e) => e.kind === "burstSetImmunity" && e.from === "any"), "BS43-071 は from:any に移行済み")
    assert(getCard(KOURIN_WITH_EFFECT).effects.some((e) => e.kind === "triggered" && e.trigger === "onKourin"), "BS40-009 は onKourin 持ち")
    assert(!getCard(KOURIN_NO_EFFECT).effects.some((e) => e.kind === "triggered" && e.trigger === "onKourin"), "BS40-RV006 は onKourin なし")
    assert(getCard(SUMMON_ONLY_BURST).effects.some((e) => e.kind === "burst" && e.event === "opponentSummonEffectResolved" && e.alsoOnKourin !== true), "BS37-X06 は alsoOnKourin なし")
    assert(getCard(HASTURK).name === "異海双龍ハスターク", "BS23-X06")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_RED)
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

function setBurst(s: GameState, pid: PlayerId, cardId: string) {
    s.players[pid].burst = cardId
    s.players[pid].burstSet = true
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 10 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) break
    }
}

function resolveAllChoices(s: GameState, accept = true) {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (!accept && c.optional) {
            handleAction(s, c.pid, { type: "resolveChoice" })
        } else if (c.kind === "option") {
            const opts = c.options ?? []
            const isDecline = (o: string) => /使わない|しない|発動しない|キャンセル|払わない|置かない|戻さない|破棄しない|ドローしない|いいえ|スキップ/.test(o)
            const picked = accept
                ? (opts.find((o) => !isDecline(o)) ?? opts[0]!)
                : (opts.find((o) => isDecline(o)) ?? opts[opts.length - 1]!)
            handleAction(s, c.pid, { type: "resolveChoice", option: picked })
        } else if (c.kind === "target") {
            handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        } else if (c.kind === "card") {
            handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 })
        } else {
            break
        }
    }
}

function isBurstPromptFor(s: GameState, pid: PlayerId): boolean {
    return (
        s.pendingChoice !== null &&
        s.pendingChoice.pid === pid &&
        s.pendingChoice.kind === "option" &&
        (s.pendingChoice.options ?? []).some((o) => o.includes("発動"))
    )
}

// ---------------------------------------------------------------------------
// 1. S2: burstSetImmunity（from:"any" vs from:"opponent" / condition / Q7171 / Q7170 / Q7172-Q7181）
// ---------------------------------------------------------------------------
console.log("=== 1. S2: burstSetImmunity（from・condition・Q7171・Q7170・Q7172/Q7181） ===")
{
    // 1a. BS43-071 (from:"any") は相手の効果にも自分の効果にも耐性
    const s1 = game("s2-any")
    setBurst(s1, "p2", "BS43-071")
    assert(isBurstSetImmune(s1, "p2", "BS43-071", "p1") === true, "BS43-071 は相手効果を受けない")
    assert(isBurstSetImmune(s1, "p2", "BS43-071", "p2") === true, "BS43-071 は自分効果も受けない")

    // 1b. BS44-012 (from:"opponent", condition: 星竜スピリット) の有無と自他判定
    const s2 = game("s2-cond")
    setBurst(s2, "p2", "BS44-012")
    assert(isBurstSetImmune(s2, "p2", "BS44-012", "p1") === false, "トラッシュ空なら相手効果を受ける")
    s2.players.p2.trashCards.push(YELLOW_SPIRIT) // 天霊（星竜ではない）
    assert(isBurstSetImmune(s2, "p2", "BS44-012", "p1") === false, "別系統スピリットでは耐性なし")
    s2.players.p2.trashCards.push("BS44-012") // 星竜スピリット
    assert(isBurstSetImmune(s2, "p2", "BS44-012", "p1") === true, "トラッシュに星竜スピリットがあれば相手効果を受けない")
    assert(isBurstSetImmune(s2, "p2", "BS44-012", "p2") === false, "from:opponent なので自分の効果は受ける")

    // 1c. Q7171: trashFrozen 中でもトラッシュの参照はできる
    putNexus(s2, "p1", TRASH_FREEZE_AND_HAND_IMMUNE, 3) // Lv2: trashFrozen
    assert(isBurstSetImmune(s2, "p2", "BS44-012", "p1") === true, "Q7171: trashFrozen 中でも条件を満たし耐性あり")

    // 1d. 自分の効果（BS18-016: 相手エンドステップに紫バーストを条件無視で発動）は from:"opponent" を発動できる
    const sOwn = game("s2-own-effect", true)
    sOwn.turnPlayer = "p1"
    sOwn.phase = "attack"
    putSpirit(sOwn, "p2", OWN_BURST_ACTIVATE, 2)
    setBurst(sOwn, "p2", "BS44-019")
    sOwn.players.p2.trashCards.push("BS44-019") // 妖蛇あり→耐性有効だが自分効果は通る
    assert(isBurstSetImmune(sOwn, "p2", "BS44-019", "p2") === false, "BS44-019 は自分の効果は受ける")
    handleAction(sOwn, "p1", { type: "endTurn" }) // end ステップへ（p2 の BS18-016 が誘発）
    assert(
        sOwn.pendingChoice !== null && sOwn.pendingChoice.pid === "p2",
        `BS18-016 が条件を満たした BS44-019 に対して確認を出す（actual=${sOwn.pendingChoice?.kind}）`,
    )
    resolveAllChoices(sOwn, true)
    assert(sOwn.players.p2.field.spirits.some((sp) => sp.cardId === "BS44-019"), "自分の効果で BS44-019 が発動して召喚された")

    // 1e. 相手効果のバースト発動不可（BS44-034 Lv2 アタック時）に対する耐性あり／なし
    const sLockOk = game("s2-lock-immune", true)
    sLockOk.turnPlayer = "p1"
    sLockOk.phase = "attack"
    const lion1 = putSpirit(sLockOk, "p1", "BS44-034", 2) // Lv2: アタック時相手のバースト発動不可
    setBurst(sLockOk, "p2", "BS44-012")
    sLockOk.players.p2.trashCards.push("BS44-012") // 星竜あり→耐性あり
    handleAction(sLockOk, "p1", { type: "attack", instanceId: lion1.instanceId })
    closeFlash(sLockOk)
    handleAction(sLockOk, "p2", { type: "takeLife" })
    assert(isBurstPromptFor(sLockOk, "p2"), `耐性ありの BS44-012 は BS44-034 のバースト発動不可を受けず発動確認が出る（choice=${JSON.stringify(sLockOk.pendingChoice?.options)}）`)

    const sLockNo = game("s2-lock-no-immune", true)
    sLockNo.turnPlayer = "p1"
    sLockNo.phase = "attack"
    const lion2 = putSpirit(sLockNo, "p1", "BS44-034", 2)
    setBurst(sLockNo, "p2", "BS44-012") // トラッシュ空→耐性なし
    handleAction(sLockNo, "p1", { type: "attack", instanceId: lion2.instanceId })
    closeFlash(sLockNo)
    handleAction(sLockNo, "p2", { type: "takeLife" })
    assert(sLockNo.pendingChoice === null, "耐性なしの BS44-012 は BS44-034 のアタック中バースト発動不可で発動できない")

    // 1f. Q7170: プレイヤー対象の発動コスト追加（ハスターク BS23-X06）は耐性があっても防げない
    const sFee = game("s2-fee-q7170", true)
    sFee.turnPlayer = "p1"
    sFee.phase = "attack"
    putSpirit(sFee, "p1", HASTURK, 5) // Lv3: 相手はバースト発動にカードコスト支払い
    const atkFee = putSpirit(sFee, "p1", VANILLA_RED, 1)
    setBurst(sFee, "p2", "BS44-012")
    sFee.players.p2.trashCards.push("BS44-012") // 耐性あり
    sFee.players.p2.reserve = 0 // コスト払えない
    handleAction(sFee, "p1", { type: "attack", instanceId: atkFee.instanceId })
    closeFlash(sFee)
    handleAction(sFee, "p2", { type: "takeLife" })
    assert(sFee.pendingChoice === null, "Q7170: 耐性があってもハスタークのコストを払えなければ発動できない")

    // 1g. Q7172/Q7181: 破壊待機状態では破壊されたカードはまだトラッシュに置かれていないため、
    //     トラッシュ空＋相手バースト発動不可（BS44-034アタック中）で妖蛇スピリットが破壊されても BS44-019 は発動できない
    const sWait = game("s2-destroy-wait-q7181", true)
    sWait.turnPlayer = "p1"
    sWait.phase = "attack"
    const lion3 = putSpirit(sWait, "p1", "BS44-034", 2) // Lv2: アタック時相手のバースト発動不可
    const snakeVictim = putSpirit(sWait, "p2", "BS44-019", 1) // 妖蛇スピリット（まだ場にいてトラッシュは空）
    setBurst(sWait, "p2", "BS44-019")
    sWait.players.p2.trashCards = []
    handleAction(sWait, "p1", { type: "attack", instanceId: lion3.instanceId })
    destroySpirit(sWait, "p2", snakeVictim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    fireQueuedDestroyBursts(sWait)
    assert(sWait.pendingChoice === null, "Q7172/Q7181: 破壊宣言時点でトラッシュに妖蛇がなかったため BS44-019 は発動不可を防げない")
}

// ---------------------------------------------------------------------------
// 2. S3: 召喚/煌臨時発揮後バースト（alsoOnKourin）と hasTrigger 配列
// ---------------------------------------------------------------------------
{
    // S2 を持つ5枚：相手の破棄で残る（トラッシュに条件の系統のスピリットカードがあるとき）／破棄される（無いとき）
    const SET_IMMUNE: [string, string][] = [["BS44-012", "BS44-012"], ["BS44-019", "BS44-019"], ["BS44-034", "BS44-034"], ["BS44-057", "BS44-057"], ["BS44-064", "BS44-064"]]
    for (const [cardId, trash] of SET_IMMUNE) {
        const keep = game(`set-immune-${cardId}`)
        keep.players.p2.burst = cardId
        keep.players.p2.trashCards = [trash] // 自分自身と同じ系統を条件に見るので、同じカードを置く
        resolveAction(keep, "p1", null, { type: "discard", from: "burst", side: "opponent" }, undefined, ["white"], "spirit")
        assert(keep.players.p2.burst === cardId, `${cardId}: トラッシュに条件のカードがあれば、相手の効果で破棄されない`)
        const lose = game(`set-lose-${cardId}`)
        lose.players.p2.burst = cardId
        lose.players.p2.trashCards = [VANILLA_RED]
        resolveAction(lose, "p1", null, { type: "discard", from: "burst", side: "opponent" }, undefined, ["white"], "spirit")
        assert(lose.players.p2.burst === null, `${cardId}: 条件のカードが無ければ破棄される`)
    }
}

console.log("=== 2. S3: 召喚/煌臨時発揮後バースト（alsoOnKourin）と BS44-034 / BS44-X06 ===")
{
    // 2a. 相手の《煌臨》で『煌臨時』効果が発揮されたとき、alsoOnKourin:true（BS44-034）は反応する
    const sKourinHit = game("s3-kourin-hit", true)
    sKourinHit.turnPlayer = "p1"
    sKourinHit.phase = "attack"
    const base1 = putSpirit(sKourinHit, "p1", "BS44-064", 2) // コスト5（煌臨元）
    sKourinHit.players.p1.soulCore = { zone: "reserve" }
    sKourinHit.players.p1.hand.push(KOURIN_WITH_EFFECT) // BS40-009（コスト4以上に煌臨・onKourin 持ち）
    putSpirit(sKourinHit, "p2", VANILLA_RED, 1) // BS40-009 の BP7000 以下破壊の対象
    const atk1 = putSpirit(sKourinHit, "p1", VANILLA_RED, 1)
    setBurst(sKourinHit, "p2", "BS44-034")
    handleAction(sKourinHit, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(sKourinHit, "p2", { type: "pass" }) // フラッシュ権利を p1 へ
    const errKr1 = handleAction(sKourinHit, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base1.instanceId })
    assert(errKr1 === null, `BS40-009 煌臨成功（err=${errKr1}）`)
    resolveAllChoices(sKourinHit, true)
    assert(sKourinHit.players.p2.field.spirits.some((sp) => sp.cardId === "BS44-034"), "S3: 相手の『煌臨時』発揮後に BS44-034 がバースト発動・召喚される")
    assert(sKourinHit.players.p1.field.spirits.every((sp) => sp.isRested), "BS44-034 バースト効果で相手スピリットが疲労した")

    // 2b. 既存の『召喚時』発揮後バースト（alsoOnKourin なし：BS37-X06）は『煌臨時』発揮後に反応しない
    const sKourinNo = game("s3-kourin-no-mark", true)
    sKourinNo.turnPlayer = "p1"
    sKourinNo.phase = "attack"
    const base2 = putSpirit(sKourinNo, "p1", "BS44-064", 2)
    sKourinNo.players.p1.soulCore = { zone: "reserve" }
    sKourinNo.players.p1.hand.push(KOURIN_WITH_EFFECT)
    putSpirit(sKourinNo, "p2", VANILLA_RED, 1)
    const atk2 = putSpirit(sKourinNo, "p1", VANILLA_RED, 1)
    setBurst(sKourinNo, "p2", SUMMON_ONLY_BURST)
    handleAction(sKourinNo, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(sKourinNo, "p2", { type: "pass" })
    const errKr2 = handleAction(sKourinNo, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base2.instanceId })
    assert(errKr2 === null, `BS40-009 煌臨成功（err=${errKr2}）`)
    resolveAllChoices(sKourinNo, true)
    assert(sKourinNo.players.p2.burst === SUMMON_ONLY_BURST, "S3: alsoOnKourin の無い既存バースト（BS37-X06）は『煌臨時』に反応しない")

    // 2c. 『煌臨時』効果を持たないスピリット（BS40-RV006）の《煌臨》では alsoOnKourin:true も反応しない
    const sKourinEmpty = game("s3-kourin-no-effect", true)
    sKourinEmpty.turnPlayer = "p1"
    sKourinEmpty.phase = "attack"
    const base3 = putSpirit(sKourinEmpty, "p1", "BS44-034", 2) // コスト7（煌臨元）
    sKourinEmpty.players.p1.soulCore = { zone: "reserve" }
    sKourinEmpty.players.p1.hand.push(KOURIN_NO_EFFECT)
    const atk3 = putSpirit(sKourinEmpty, "p1", VANILLA_RED, 1)
    setBurst(sKourinEmpty, "p2", "BS44-X06")
    handleAction(sKourinEmpty, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(sKourinEmpty, "p2", { type: "pass" })
    const errKr3 = handleAction(sKourinEmpty, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base3.instanceId })
    assert(errKr3 === null, `BS40-RV006 煌臨成功（err=${errKr3}）`)
    assert(sKourinEmpty.pendingChoice === null, "S3: 『煌臨時』効果を持たない煌臨では BS44-X06 は反応しない")
    assert(sKourinEmpty.players.p2.burst === "BS44-X06", "BS44-X06 はセットされたまま")

    // 2d. BS44-X06 砂海賊神ファラオム：相手『煌臨時』発揮後に召喚 → 『煌臨時』持ちを破壊（バニラは対象外）→ 相手ターン終了
    const sPharaoh = game("s3-pharaoh-kourin", true)
    sPharaoh.turnPlayer = "p1"
    sPharaoh.phase = "attack"
    const turnBefore = sPharaoh.turn
    const base4 = putSpirit(sPharaoh, "p1", "BS44-064", 2)
    sPharaoh.players.p1.soulCore = { zone: "reserve" }
    sPharaoh.players.p1.hand.push(KOURIN_WITH_EFFECT)
    putSpirit(sPharaoh, "p2", VANILLA_RED, 1) // BS40-009 の破壊対象
    const p1Vanilla = putSpirit(sPharaoh, "p1", VANILLA_RED, 1)
    setBurst(sPharaoh, "p2", "BS44-X06")
    handleAction(sPharaoh, "p1", { type: "attack", instanceId: p1Vanilla.instanceId })
    handleAction(sPharaoh, "p2", { type: "pass" })
    const errKr4 = handleAction(sPharaoh, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base4.instanceId })
    assert(errKr4 === null, `BS40-009 煌臨成功（err=${errKr4}）`)
    resolveAllChoices(sPharaoh, true)
    assert(sPharaoh.players.p2.field.spirits.some((sp) => sp.cardId === "BS44-X06"), "BS44-X06 が相手『煌臨時』発揮後に召喚された")
    assert(!sPharaoh.players.p1.field.spirits.some((sp) => sp.cardId === KOURIN_WITH_EFFECT), "BS44-X06 の hasTrigger:[onSummon,onKourin] で煌臨時持ちスピリットを破壊")
    assert(sPharaoh.players.p1.field.spirits.some((sp) => sp.instanceId === p1Vanilla.instanceId), "バニラは破壊されず残る")
    assert((sPharaoh.turnPlayer as PlayerId) === "p2" && sPharaoh.turn > turnBefore, "相手ターンが終了して p2 のターンへ移った")
}

// ---------------------------------------------------------------------------
// 3. BS44-012 超弩級星艦シュバルツシルト・ドラゴン（e2・e3）
// ---------------------------------------------------------------------------
console.log("=== 3. BS44-012 超弩級星艦シュバルツシルト・ドラゴン ===")
{
    const s = game("bs44-012", true)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const oppSmall1 = putSpirit(s, "p1", VANILLA_RED, 1) // BP3000 <= 13000
    const oppSmall2 = putSpirit(s, "p1", "BS44-019", 1) // BP4000 <= 13000
    const oppBig = putSpirit(s, "p1", "BS44-X06", 4) // Lv3 BP16000 > 13000
    setBurst(s, "p2", "BS44-012")
    handleAction(s, "p1", { type: "attack", instanceId: oppBig.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(isBurstPromptFor(s, "p2"), "BS44-012 ライフ減少後バースト確認")
    resolveAllChoices(s, true)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === oppSmall1.instanceId), "BP13000以下1体目を破壊")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === oppSmall2.instanceId), "BP13000以下2体目を破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "BP16000は破壊されない")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === "BS44-012"), "BS44-012 が召喚された")

    // e3: Lv2 アタック時（ターン1回、トラッシュのコスト8以下星竜を手札に戻して回復）
    const sAtk = game("bs44-012-e3", true)
    sAtk.turnPlayer = "p1"
    sAtk.phase = "attack"
    const dragon = putSpirit(sAtk, "p1", "BS44-012", 3) // Lv2
    sAtk.players.p1.trashCards.push("BS44-012", "BS44-012") // コスト8星竜2枚
    handleAction(sAtk, "p1", { type: "attack", instanceId: dragon.instanceId })
    assert(sAtk.pendingChoice?.kind === "option" && sAtk.pendingChoice.pid === "p1", `BS44-012 Lv2 アタック時確認が出る（actual=${sAtk.pendingChoice?.kind}）`)
    resolveAllChoices(sAtk, true)
    assert(dragon.isRested === false, "星竜を回収して回復した")
    assert(sAtk.players.p1.hand.includes("BS44-012"), "トラッシュの星竜が手札に戻った")
    // バトル終了後、同じターン2回目のアタックではターン1回制限で誘発しない
    closeFlash(sAtk)
    handleAction(sAtk, "p2", { type: "takeLife" })
    handleAction(sAtk, "p1", { type: "attack", instanceId: dragon.instanceId })
    assert(sAtk.pendingChoice === null, "2回目のアタックではターン1回制限で出ない")
}

// ---------------------------------------------------------------------------
// 4. BS44-019 カイゼルマスタッシュスネーク（e2・e3）
// ---------------------------------------------------------------------------
console.log("=== 4. BS44-019 カイゼルマスタッシュスネーク ===")
{
    const s = game("bs44-019", true)
    s.turnPlayer = "p1"
    s.phase = "main"
    const p1Target = putSpirit(s, "p1", VANILLA_RED, 4)
    const p2Victim = putSpirit(s, "p2", VANILLA_RED, 1)
    setBurst(s, "p2", "BS44-019")
    destroySpirit(s, "p2", p2Victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    fireQueuedDestroyBursts(s)
    assert(isBurstPromptFor(s, "p2"), "BS44-019 破壊後バースト確認")
    resolveAllChoices(s, true)
    assert(p1Target.cores === 1, "相手スピリットのコア3個をリザーブへ（4→1）")
    const snake = s.players.p2.field.spirits.find((sp) => sp.cardId === "BS44-019")!
    assert(snake !== undefined, "BS44-019 が召喚された")

    // e3: Lv2 アタック時コア1個除去（別盤面で対象を1体に絞って確認）
    const sAtk = game("bs44-019-e3", true)
    sAtk.turnPlayer = "p2"
    sAtk.phase = "attack"
    const snake2 = putSpirit(sAtk, "p2", "BS44-019", 2) // Lv2
    const oppSp = putSpirit(sAtk, "p1", VANILLA_RED, 2)
    handleAction(sAtk, "p2", { type: "attack", instanceId: snake2.instanceId })
    resolveAllChoices(sAtk, true)
    assert(oppSp.cores === 1, "BS44-019 Lv2 アタック時でコア1個除去")
}

// ---------------------------------------------------------------------------
// 5. BS44-034 七大英雄獣ライオ・アイアース（e3 召喚時疲労バウンス）
// ---------------------------------------------------------------------------
console.log("=== 5. BS44-034 召喚時（疲労スピリットのみデッキ下へ） ===")
{
    const s = game("bs44-034-e3", true)
    s.turnPlayer = "p1"
    s.phase = "main"
    const activeOpp = putSpirit(s, "p2", VANILLA_RED, 1)
    const restedOpp = putSpirit(s, "p2", "BS44-019", 1)
    restedOpp.isRested = true
    s.players.p1.hand.push("BS44-034")
    const errSum = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(errSum === null, `BS44-034 召喚成功（err=${errSum}）`)
    resolveAllChoices(s, true)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === restedOpp.instanceId), "疲労状態の相手スピリットをデッキ下へ戻した")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === "BS44-019", "デッキの一番下に置かれた")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === activeOpp.instanceId), "回復状態のスピリットは残る")
}

// ---------------------------------------------------------------------------
// 6. BS44-057 水の天使ティファニエル（e2 Lv1/Lv2BP3000・Q7242/Q7243・e3a/e3b）
// ---------------------------------------------------------------------------
console.log("=== 6. BS44-057 水の天使ティファニエル ===")
{
    const s = game("bs44-057", true)
    s.turnPlayer = "p1"
    s.phase = "attack"
    // Lv2 合体スピリット（Q7242: 合体BP+を含めて3000）と Lv3 スピリット（Lv3は変わらない）
    const lv2Combined = putSpirit(s, "p1", "BS44-034", 2) // Lv2 元BP11000
    const brave = createInstance(BRAVE_COST4, s.turn, 0)
    attachBrave(s, "p1", lv2Combined, brave)
    const lv3Sp = putSpirit(s, "p1", "BS44-X06", 4) // Lv3 BP16000
    setBurst(s, "p2", "BS44-057")
    handleAction(s, "p1", { type: "attack", instanceId: lv3Sp.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(isBurstPromptFor(s, "p2"), "BS44-057 バースト確認")
    resolveAllChoices(s, true)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", lv2Combined) === 3000, `Q7242: 合体中Lv2スピリットのBPがブレイヴBP+込みで3000になる（実測: ${effectiveBp(s, "p1", lv2Combined)}）`)
    assert(effectiveBp(s, "p1", lv3Sp) === 16000, `Lv3スピリットのBPは変わらない（実測: ${effectiveBp(s, "p1", lv3Sp)}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === "BS44-057"), "BS44-057 が召喚された")

    // e3a (onAttack) & e3b (onBlock): BP-10000→BP0破壊→ライフ+1
    const sE3 = game("bs44-057-e3", true)
    sE3.turnPlayer = "p1"
    sE3.phase = "attack"
    const tifa = putSpirit(sE3, "p1", "BS44-057", 2) // Lv2
    const oppWeak = putSpirit(sE3, "p2", "BS44-019", 3) // Lv2 BP6000 <= 10000
    const lifeBefore = sE3.players.p1.life
    handleAction(sE3, "p1", { type: "attack", instanceId: tifa.instanceId })
    resolveAllChoices(sE3, true)
    assert(!sE3.players.p2.field.spirits.includes(oppWeak), "e3a: BP-10000 でBP0になり破壊")
    assert(sE3.players.p1.life === lifeBefore + 1, "e3a: 破壊してボイドからライフ+1")

    // e3b: onBlock でも同様に発動（BPが残る相手は破壊されずライフも増えない）
    const sBlk = game("bs44-057-e3b", true)
    sBlk.turnPlayer = "p1"
    sBlk.phase = "attack"
    const p1Big = putSpirit(sBlk, "p1", "BS44-X06", 4) // Lv3 BP16000（-10000しても6000残る）
    const tifaBlk = putSpirit(sBlk, "p2", "BS44-057", 2) // Lv2
    const p2LifeBefore = sBlk.players.p2.life
    handleAction(sBlk, "p1", { type: "attack", instanceId: p1Big.instanceId })
    closeFlash(sBlk)
    handleAction(sBlk, "p2", { type: "block", instanceId: tifaBlk.instanceId })
    resolveAllChoices(sBlk, true)
    assert(sBlk.players.p1.field.spirits.includes(p1Big), "e3b: BP0にならなければ破壊されない")
    assert(sBlk.players.p2.life === p2LifeBefore, "e3b: 破壊できなかったのでライフは増えない")
}

// ---------------------------------------------------------------------------
// 7. BS44-064 砂海賊王クロコヘテプ（e2 ブレイヴコスト無視破壊・e3 【強襲：1】）
// ---------------------------------------------------------------------------
console.log("=== 7. BS44-064 砂海賊王クロコヘテプ ===")
{
    const s = game("bs44-064", true)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const combinedCost7 = putSpirit(s, "p1", "BS44-034", 1) // 本体コスト7＋ブレイヴコスト4＝合計11だが本体8以下
    const brave = createInstance(BRAVE_COST4, s.turn, 0)
    attachBrave(s, "p1", combinedCost7, brave)
    setBurst(s, "p2", "BS44-064")
    handleAction(s, "p1", { type: "attack", instanceId: combinedCost7.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(isBurstPromptFor(s, "p2"), "BS44-064 バースト確認")
    resolveAllChoices(s, true)
    assert(!s.players.p1.field.spirits.includes(combinedCost7), "ブレイヴのコストを無視してコスト7合体スピリットを破壊")
    const croco = s.players.p2.field.spirits.find((sp) => sp.cardId === "BS44-064")!
    assert(croco !== undefined, "BS44-064 が召喚された")

    // e3: 【強襲：1】
    const sKyoshu = game("bs44-064-kyoshu", true)
    sKyoshu.turnPlayer = "p1"
    sKyoshu.phase = "attack"
    const c = putSpirit(sKyoshu, "p1", "BS44-064", 2) // Lv2
    const nx = putNexus(sKyoshu, "p1", BLUE_NEXUS, 0)
    handleAction(sKyoshu, "p1", { type: "attack", instanceId: c.instanceId })
    assert(sKyoshu.pendingChoice?.kind === "option" && sKyoshu.pendingChoice.pid === "p1", "【強襲：1】の確認が出る")
    resolveAllChoices(sKyoshu, true)
    assert(nx.isRested === true && c.isRested === false, "ネクサスを疲労させて回復した")
}

// ---------------------------------------------------------------------------
// 8. BS44-059 砂海の神官キジマーム（覗き見てスピリットなら手札へ・マジックなら残る・耐性で防ぐ）
// ---------------------------------------------------------------------------
console.log("=== 8. BS44-059 砂海の神官キジマーム ===")
{
    // 8a. 相手バーストがスピリット（耐性なし）→ 手札に戻る
    const sSp = game("bs44-059-spirit")
    sSp.turnPlayer = "p1"
    sSp.phase = "main"
    putSpirit(sSp, "p1", "BS44-059", 1)
    setBurst(sSp, "p2", "BS44-012") // トラッシュ空なので耐性なし
    handleAction(sSp, "p1", { type: "nextPhase" }) // main → attack
    assert(sSp.players.p2.burst === null, "スピリットバーストが剥がされた")
    assert(sSp.players.p2.hand.includes("BS44-012"), "スピリットバーストが手札に戻った")

    // 8b. 相手バーストがマジック → 残る
    const sMg = game("bs44-059-magic")
    sMg.turnPlayer = "p1"
    sMg.phase = "main"
    putSpirit(sMg, "p1", "BS44-059", 1)
    setBurst(sMg, "p2", MAGIC_BURST)
    handleAction(sMg, "p1", { type: "nextPhase" })
    assert(sMg.players.p2.burst === MAGIC_BURST, "マジックのバーストは手札に戻らず残る")

    // 8c. 相手バーストが耐性あり（BS44-012＋トラッシュに星竜）→ 覗き見もバウンスも受けない
    const sImm = game("bs44-059-immune")
    sImm.turnPlayer = "p1"
    sImm.phase = "main"
    putSpirit(sImm, "p1", "BS44-059", 1)
    setBurst(sImm, "p2", "BS44-012")
    sImm.players.p2.trashCards.push("BS44-012")
    handleAction(sImm, "p1", { type: "nextPhase" })
    assert(sImm.players.p2.burst === "BS44-012", "耐性ありのバーストは BS44-059 の効果を受けず残る")
}

// ---------------------------------------------------------------------------
// 9. BS44-X06-e2 【闇奥義・天獄】（noReductionOpponentAll + Q7290 手札保護）
// ---------------------------------------------------------------------------
console.log("=== 9. BS44-X06-e2 【闇奥義・天獄】（全カード軽減不可・条件境界・Q7290） ===")
{
    const s = game("bs44-x06-e2")
    s.turnPlayer = "p1"
    s.phase = "attack"
    // p1: 青カードのみ5枚（ファラオムLv2 + 青ネクサス3 + 手元に青1）
    const pharaoh = putSpirit(s, "p1", "BS44-X06", 2) // Lv2
    putNexus(s, "p1", BLUE_NEXUS, 0)
    putNexus(s, "p1", BLUE_NEXUS, 0)
    putNexus(s, "p1", BLUE_NEXUS, 0)
    s.players.p1.tegamoto.push("BS44-059")
    // p2: 赤シンボル2つ（通常なら BS44-012 コスト8を2軽減して6、マジック BS44-093 も軽減可能）
    putSpirit(s, "p2", VANILLA_RED, 1)
    putSpirit(s, "p2", VANILLA_RED, 1)
    putSpirit(s, "p2", YELLOW_SPIRIT, 1)

    // アタック前は軽減できる
    assert(effectiveCost(s, "p2", getCard("BS44-012")) === 6, "アタック前は通常どおり2軽減（8→6）")

    // 青スピリット（ファラオム自身）がアタック中 → 全カード軽減不可！
    handleAction(s, "p1", { type: "attack", instanceId: pharaoh.instanceId })
    assert(effectiveCost(s, "p2", getCard("BS44-012")) === 8, "闇奥義・天獄中：相手スピリットも軽減不可（8のまま）")
    assert(effectiveCost(s, "p2", getCard("BS44-093")) === 3, "闇奥義・天獄中：相手マジックも軽減不可（3のまま）")
    assert(effectiveCost(s, "p2", getCard("BS44-081")) === 3, "闇奥義・天獄中：相手ネクサスも軽減不可（3のまま）")

    // Q7290: 相手に手札保護（BS44-078 Lv2）があれば手札カードは軽減できる
    const guardNx = putNexus(s, "p2", TRASH_FREEZE_AND_HAND_IMMUNE, 3) // Lv2: handImmuneForPid
    assert(effectiveCost(s, "p2", getCard("BS44-012")) === 6, "Q7290: 手札保護があれば手札のカードは軽減できる（8→6）")
    s.players.p2.field.nexuses = s.players.p2.field.nexuses.filter((n) => n.instanceId !== guardNx.instanceId)

    // 境界: 4枚になると不発
    s.players.p1.tegamoto = []
    assert(effectiveCost(s, "p2", getCard("BS44-012")) === 6, "青カード4枚以下では不発（軽減できる）")

    // 境界: 青以外が混ざると不発
    s.players.p1.tegamoto.push(VANILLA_RED)
    assert(effectiveCost(s, "p2", getCard("BS44-012")) === 6, "青以外のカードが混ざると不発（軽減できる）")
}

console.log("part2005 すべて通過 ✅")
