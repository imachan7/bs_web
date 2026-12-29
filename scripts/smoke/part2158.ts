// smoke パート2158（BS48 u05b：F48-1・F48-6・F48-7・F49-22、BS48-010・BS48-040・BS49-093）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const PEDASOS = "BS48-010" // 勇猛の戦馬ペダソス・Z（赤・スピリット・コスト5）
const SLEEPER = "BS48-040" // 聖刻兵スリーパー・ウアーブ（白・スピリット・コスト3）
const ONIYURI = "BS49-093" // オニユリフィールド（黄・マジック・コスト5）
const SESHAT = "BS48-067" // 聖刻妃クイン・セシャト（白・アルティメット・コスト3・Lv3:4000/Lv4:6000）
const REMAIN_SPIRIT = "BS49-052" // 相手効果で離れるとき疲労状態で残るスピリット（Lv1:3000）
const EXTRA_STEP_SPIRIT = "BS15-X04" // アタックステップ後の追加ステップ持ち
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PEDASOS).name === "勇猛の戦馬ペダソス・Z" && getCard(PEDASOS).type === "spirit", "PEDASOS は勇猛の戦馬ペダソス・Z")
    assert(getCard(SLEEPER).name === "聖刻兵スリーパー・ウアーブ" && getCard(SLEEPER).type === "spirit", "SLEEPER は聖刻兵スリーパー・ウアーブ")
    assert(getCard(ONIYURI).name === "オニユリフィールド" && getCard(ONIYURI).type === "magic", "ONIYURI はオニユリフィールド")
    assert(getCard(SESHAT).name === "聖刻妃クイン・セシャト" && getCard(SESHAT).type === "ultimate", "SESHAT はアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA はロクケラトプス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F48-1 & BS48-010（勇猛の戦馬ペダソス・Z） ===")
{
    // 1a: 追加ターンの自分のアタックステップ開始時に手札から1コスト支払って召喚（対話あり）
    const s = game("f48-1-ok", true)
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    endTurn(s)
    assert(s.turnPlayer === "p1" && s.isExtraTurn === true, "1a: p1の追加ターンに入った")
    s.players.p1.hand = [PEDASOS]
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "1a: 対話ありで召喚確認が提示された")
    if (s.pendingChoice?.kind === "card") {
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! })
    } else if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            const err = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
            if (err) { console.error("1a resolveChoice err:", err, s.pendingChoice.prompt, s.pendingChoice.options); break }
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "1a: 選択を完了した")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PEDASOS), "1a: ペダソス・Zが召喚された")
    assert(!s.players.p1.hand.includes(PEDASOS), "1a: 手札から移動した")
    assert(s.players.p1.reserve === reserveBefore - 2, "1a: 固定1コスト＋維持1コア＝合計2コア消費")

    // 1b: BS48-010-e2 アタック時1ドロー
    const pedasos = s.players.p1.field.spirits.find((sp) => sp.cardId === PEDASOS)!
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: pedasos.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "1b: BS48-010-e2 アタック時1枚ドロー")
}
{
    // 1c: 任意なので断れば手札に残る
    const s = game("f48-1-decline", true)
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    endTurn(s)
    s.players.p1.hand = [PEDASOS]
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice !== null, "1c: 召喚確認が出た")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice === null, "1c: 断って再開した")
    assert(s.players.p1.hand.includes(PEDASOS), "1c: 断ったので手札に残った")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PEDASOS), "1c: 場に出ていない")
}
{
    // 1d: 通常の自分のターン（追加ターンでない）では召喚できない
    const s = game("f48-1-regular", true)
    assert(s.isExtraTurn !== true, "1d: 通常ターン")
    s.players.p1.hand = [PEDASOS]
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice === null, "1d: 通常ターンなので確認は出ない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PEDASOS), "1d: 通常ターンでは召喚されない")
}
{
    // 1e: 追加ターンでも支払うコアが足りないときは召喚できない（1コスト+維持1コア=2コア必要、1コアのみ）
    const s = game("f48-1-nocore", true)
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    endTurn(s)
    s.players.p1.hand = [PEDASOS]
    s.players.p1.reserve = 1
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice === null, "1e: コア不足なので召喚確認は出ない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PEDASOS), "1e: コア不足で召喚されない")
}

console.log("=== 2. F48-6 ① & ②・BS48-040-e1/e2（聖刻兵スリーパー・ウアーブ） ===")
{
    // 2a: 相手が追加ターン効果を発揮→手札のBS48-040を1コスト支払って召喚し、次の追加ターンを打ち消す（対話あり）
    const s = game("f48-6-cancel", true)
    s.players.p2.hand = [SLEEPER]
    const p2ReserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "2a: p2に手札召喚の確認が出た")
    handleAction(s, "p2", { type: "resolveChoice", option: "召喚する" })
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            const err = handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
            if (err) { console.error("2a resolveChoice err:", err, s.pendingChoice.prompt, s.pendingChoice.options); break }
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "2a: 召喚と再開が完了")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === SLEEPER), "2a: スリーパー・ウアーブが召喚された")
    assert(s.players.p2.reserve === p2ReserveBefore - 2, "2a: 固定1コスト＋維持1コア＝2コア消費")
    assert((s.extraTurns?.length ?? 0) === 0, "2a: 次の追加ターンが打ち消された")
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.isExtraTurn !== true, "2a: 通常どおりp2のターンへ移った")
}
{
    // 2b: 召喚を断ったときは相手の追加ターンが通常どおり行われる
    const s = game("f48-6-decline", true)
    s.players.p2.hand = [SLEEPER]
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "2b: p2に確認が出た")
    handleAction(s, "p2", { type: "resolveChoice" })
    assert(s.pendingChoice === null, "2b: 断って再開した")
    assert(s.players.p2.hand.includes(SLEEPER), "2b: 手札に残った")
    assert((s.extraTurns?.length ?? 0) === 1, "2b: 追加ターンが予約された")
    endTurn(s)
    assert(s.turnPlayer === "p1" && s.isExtraTurn === true, "2b: p1の追加ターンが行われた")
}
{
    // 2c: 1コスト+維持コアが足りないときは誘発せず、追加ターンが予約される
    const s = game("f48-6-nocore", true)
    s.players.p2.hand = [SLEEPER]
    s.players.p2.reserve = 1
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    assert(s.pendingChoice === null, "2c: コア不足で確認は出ない")
    assert((s.extraTurns?.length ?? 0) === 1, "2c: 追加ターンが予約された")
}
{
    // 2d: F48-6 ②（BS48-067 takeOpponentExtraTurn）が壊れていないことの確認
    const s = game("f48-6-take", false)
    putUltimate(s, "p2", SESHAT, 2) // Lv4
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack", skipSteps: ["main"] })
    assert(s.extraTurns?.length === 1 && s.extraTurns[0]!.pid === "p2" && s.extraTurns[0]!.skipSteps?.includes("main") === true, "2d: BS48-067でp2の追加ターンに書き換わりskipStepsも引き継ぐ")
}
{
    // 2e: BS48-040-e2 相手ターン中は相手の効果でライフが1しか減らされない（自分ターンは対象外）
    const s = game("f48-040-e2", false)
    putSpirit(s, "p2", SLEEPER, 1) // Lv1
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s.players.p2.life === lifeBefore - 1, "2e: p2にとって相手ターン（p1ターン）なので効果ダメージは1まで")
    // 同じターンにもう1回効果ダメージを与えても0（ターン合計1）
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === lifeBefore - 1, "2e: ターン合計1なので2回目は減らない")
    // p1側の場にいるときはp1のターン中なので制限されない
    putSpirit(s, "p1", SLEEPER, 1)
    const p1LifeBefore = s.players.p1.life
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s.players.p1.life === p1LifeBefore - 2, "2e: 自分のターン中なので2減る")
}

console.log("=== 3. F48-7（nextOwnMainStep）& BS48-040-e3 ===")
{
    // 3a: Lv2・自分のアタックステップ開始時に疲労させて耐性付与→相手ターンを耐え、次の自分のメインステップ開始時に切れる
    const s = game("f48-7-regular", true)
    const sleeper = putSpirit(s, "p1", SLEEPER, 2) // Lv2
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "3a: 任意確認が出た")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    if (s.pendingChoice) {
        // pay の確認が出た場合
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(s.pendingChoice === null, "3a: 解決完了")
    assert(sleeper.isRested === true, "3a: 疲労させた")
    assert(s.timedEffects.some((r) => r.until === "nextOwnMainStep" && r.ownerPid === "p1"), "3a: nextOwnMainStep 記録が置かれた")

    // p1 ターン終了→p2 ターンに入っても残る＆破壊されない
    endTurn(s)
    assert(s.turnPlayer === "p2", "3a: p2のターン")
    assert(s.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3a: 相手ターンでも耐性が残る")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === sleeper.instanceId), "3a: 相手ターン中は効果を受けず破壊されない")

    // p2 ターン終了→p1 の次のメインステップ開始時に切れる
    endTurn(s)
    assert(s.turnPlayer === "p1" && s.phase === "main", "3a: 次の自分のメインステップに入った")
    assert(!s.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3a: 次の自分のメインステップ開始時に切れた")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === sleeper.instanceId), "3a: 耐性が切れて破壊された")
}
{
    // 3b: 追加ターン（メインステップあり）で切れる vs メインステップ無し追加ターン（skipSteps: ["main"]）では切れない
    const s = game("f48-7-extra-turn", false)
    const sleeper = putSpirit(s, "p1", SLEEPER, 2)
    handleAction(s, "p1", { type: "nextPhase" })
    assert(sleeper.isRested === true && s.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3b: 耐性付与")
    // メインステップを飛ばす自分の追加ターンを予約
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack", skipSteps: ["main"] })
    endTurn(s)
    assert(s.turnPlayer === "p1" && s.isExtraTurn === true && s.phase === "attack", "3b: メインステップ無しの追加ターンはアタックステップへ直行")
    assert(s.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3b: メインステップを行わなかったので耐性が残っている")
    // 通常の自分の追加ターンを予約して入ると、メインステップ開始時に切れる
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    endTurn(s)
    assert(s.turnPlayer === "p1" && s.isExtraTurn === true && s.phase === "main", "3b: 通常追加ターンのメインステップに入った")
    assert(!s.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3b: 通常追加ターンのメインステップ開始時に切れた")
}
{
    // 3c: 入れ替わりターン（swappedStepsPid: "p1"、アタック→メイン→リフレッシュの順）で直後のメインステップ開始時に切れる
    const s = game("f48-7-swapped", false)
    s.swappedStepsPid = "p1"
    const sleeper = putSpirit(s, "p1", SLEEPER, 2)
    // p2ターンにしてからp1の入れ替わりターンを開始する
    endTurn(s)
    assert(s.turnPlayer === "p2", "3c: p2ターン")
    endTurn(s)
    // p1の入れ替わりターンはアタックステップから始まる（開始時にBS48-040-e3が自動発火）
    assert(s.turnPlayer === "p1" && s.phase === "attack", "3c: 入れ替わりターンでアタックステップに入った")
    assert(sleeper.isRested === true && s.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3c: アタックステップ開始時に耐性付与")
    // アタックステップを終えると本来のメインステップへ進み、そこで切れる
    handleAction(s, "p1", { type: "endTurn" })
    assert(s.turnPlayer === "p1" && s.phase === "main", "3c: 入れ替わりターンのアタック後にメインステップへ移行")
    assert(!s.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3c: 入れ替わりターンのメインステップ開始時に切れた")
}
{
    // 3d: Lv1 では発揮しない・すでに疲労していると支払えない・対話で断れば疲労しない
    const s1 = game("f48-7-lv1", false)
    const lv1 = putSpirit(s1, "p1", SLEEPER, 1)
    handleAction(s1, "p1", { type: "nextPhase" })
    assert(lv1.isRested === false && !s1.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3d: Lv1では発揮しない")

    const s2 = game("f48-7-rested", false)
    const rested = putSpirit(s2, "p1", SLEEPER, 2)
    rested.isRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    assert(!s2.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3d: すでに疲労していると支払えない")

    const s3 = game("f48-7-decline", true)
    const dec = putSpirit(s3, "p1", SLEEPER, 2)
    handleAction(s3, "p1", { type: "nextPhase" })
    assert(s3.pendingChoice !== null, "3d: 対話ありで確認が出る")
    handleAction(s3, "p1", { type: "resolveChoice", option: "発動しない" })
    assert(dec.isRested === false && !s3.timedEffects.some((r) => r.until === "nextOwnMainStep"), "3d: 断ったので疲労せず耐性も付かない")
}

console.log("=== 4. F49-22（noExtraTurnOrStep）& BS49-093（オニユリフィールド） ===")
{
    // 4a: フィールドにある間、相手の追加ターン・各種追加ステップが行えない（自分の追加ターン・ステップは可）
    const s = game("f49-22-block", false)
    putFieldMagic(s, "p2", ONIYURI)

    // 相手(p1)の追加ターンをブロック（創界神由来でもブロック：Q25651）
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" }, undefined, ["red"], "nexus", undefined, undefined, "BS46-X09")
    assert((s.extraTurns?.length ?? 0) === 0, "4a: 相手の追加ターン予約をブロック")

    // 相手(p1)の追加ステップ群をブロック
    resolveAction(s, "p1", null, { type: "extraTurnSteps" })
    assert(s.extraTurnStepsPending !== true, "4a: 相手の extraTurnSteps をブロック")
    resolveAction(s, "p1", null, { type: "extraAttackStep" })
    assert(s.extraAttackStepPending !== true, "4a: 相手の extraAttackStep をブロック")
    resolveAction(s, "p1", null, { type: "extraAttackStepAfterStart" })
    assert(s.extraAttackStepAfterStartPending !== true, "4a: 相手の extraAttackStepAfterStart をブロック")
    resolveAction(s, "p1", null, { type: "mirrorNextOpponentSteps", steps: ["core", "draw", "refresh"] })
    assert(s.mirrorOpponentSteps?.p1 === undefined, "4a: 相手の mirrorNextOpponentSteps（ジェフティック＝トト）をブロック")

    // 相手(p1)の extraStepAfterAttackStep（BS15-X04 Lv2）もアタックステップ終了後に発火しない
    putSpirit(s, "p1", EXTRA_STEP_SPIRIT, 3) // Lv2
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "endTurn" }) // endTurn → p2 のターンへ（追加ステップは起きない）
    assert(s.turnPlayer === "p2", "4a: extraStepAfterAttackStep もブロックされてp2ターンへ移った")

    // 自分(p2)自身の追加ターン・追加ステップは止められない
    resolveAction(s, "p2", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    assert(s.extraTurns?.length === 1 && s.extraTurns[0]!.pid === "p2", "4a: 自分の追加ターンは止められない")
    resolveAction(s, "p2", null, { type: "extraAttackStep" })
    assert(s.extraAttackStepPending === true, "4a: 自分の追加ステップは止められない")
}
{
    // 4b: 予約された後にオニユリフィールドが場に出ても、実行時に追加ターンが止められる
    const s = game("f49-22-after-reserve", false)
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    assert(s.extraTurns?.length === 1, "4b: いったん追加ターンが予約された")
    putFieldMagic(s, "p2", ONIYURI)
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.isExtraTurn !== true, "4b: 実行時に止められ、通常どおりp2のターンになった")
}
{
    // 4c: フィールド外（手札）にあるときは止められない
    const s = game("f49-22-in-hand", false)
    s.players.p2.hand = [ONIYURI]
    resolveAction(s, "p1", null, { type: "extraTurnAfterThis", sameTurn: "stack" })
    assert(s.extraTurns?.length === 1, "4c: 手札にあるときは止められない")
}
{
    // 4d: BS49-093-e2 フラッシュ効果（モード1：完全耐性スピリットを貫通してBP-6000→BP0でデッキ下戻し→フィールド配置）
    const s = game("bs49-093-flash-spirit", true)
    const immuneEnemy = putSpirit(s, "p2", VANILLA, 1) // BP1000
    // 完全耐性（相手の効果を受けない）を付与
    resolveAction(s, "p2", immuneEnemy, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "immune" }] })
    s.players.p1.hand = [ONIYURI]
    s.players.p1.reserve = 10
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // p2 フラッシュパス→p1 フラッシュでオニユリフィールド使用
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "4d: モード選択が出た")
    handleAction(s, "p1", { type: "resolveChoice", option: "相手のスピリット1体をBP-6000する" })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: immuneEnemy.instanceId })
    }
    assert(s.pendingChoice === null, "4d: 解決完了")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === immuneEnemy.instanceId), "4d: 完全耐性持ちでも貫通してデッキ下へ戻した")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "4d: デッキの一番下に戻った")
    assert(s.players.p1.field.magics.some((m) => m.cardId === ONIYURI), "4d: その後、自分のフィールドに置かれた")
}
{
    // 4e: BS49-093-e2 モード2（アルティメットをBP-12000→BP0でデッキ下戻し）＋残存効果（Q25652）
    const s = game("bs49-093-flash-ult", true)
    const enemyUlt = putUltimate(s, "p2", SESHAT, 2) // BP6000
    s.players.p1.hand = [ONIYURI]
    handleAction(s, "p1", { type: "nextPhase" })
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p1", { type: "resolveChoice", option: "相手のアルティメット1体をBP-12000する" })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: enemyUlt.instanceId })
    }
    assert(s.pendingChoice === null, "4e: モード2解決完了")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === enemyUlt.instanceId), "4e: アルティメットをBP0にしてデッキ下へ戻した")
    assert(s.players.p1.field.magics.some((m) => m.cardId === ONIYURI), "4e: 自分のフィールドに置かれた")

    // 残存効果（alsoOnReturn: "leave"）持ちスピリットは BP0 でデッキ下に戻るときに残れる（Q25652）
    const s2 = game("bs49-093-remain", false)
    const remainSp = putSpirit(s2, "p2", REMAIN_SPIRIT, 1) // BP3000
    s2.players.p1.hand = [ONIYURI]
    handleAction(s2, "p1", { type: "nextPhase" })
    const att2 = putSpirit(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: att2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === remainSp.instanceId) && remainSp.isRested === true, "4e: 残存効果持ちは疲労状態でフィールドに残れる（Q25652）")
}

console.log("すべてのチェックに合格しました 🎉（part2158）")
