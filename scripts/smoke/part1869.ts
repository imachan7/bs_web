// smoke パート1869（BS40 u14b：BS40-042 巨神獣ファーゾルト[N4]・BS40-RV010 大天使イスフィール[F30/F31]。BS40_QA Q6401/6402/6438-6440）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    engineRunTurnStart,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FAZOLT = "BS40-042" // 巨神獣ファーゾルト（白・コスト8・N4）
const ISFIL = "BS40-RV010" // 大天使イスフィール（黄・コスト7・F30/F31）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DRAKE = "BS01-007" // ハンマドレイク（赤・Lv1 BP4000 / Lv2 BP5000 / Lv3 BP9000）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・メイン：2枚ドロー）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・フラッシュ：BP4000以下破壊）
const CORE_STEP_TRIG = "BS09-032" // コスト7以上がいると『自分のコアステップ』にコア+1（Q6402検証用）
const CORE_BONUS_NX = "SD01-030" // Lv2(3コア)『自分のコアステップ』得られるコア+1（N4置き換え検証用）
const ACCEL_CARD = "BS40-046" // 天使ビビビエル（黄・コスト3(1) フラッシュ【アクセル】BP-3000・BP0破壊・手元）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FAZOLT).name === "巨神獣ファーゾルト" && getCard(FAZOLT).cost === 8, "BS40-042は巨神獣ファーゾルト(コスト8)")
    assert(getCard(ISFIL).name === "大天使イスフィール" && getCard(ISFIL).cost === 7, "BS40-RV010は大天使イスフィール(コスト7)")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002はロクケラトプス")
    assert(getCard(DRAKE).name === "ハンマドレイク" && getCard(DRAKE).levels[1]?.bp === 5000, "BS01-007はLv2 BP5000")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー", "BS01-117はダブルドロー")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス", "BS01-121はフレイムダンス")
    assert(getCard(CORE_STEP_TRIG).effects.some((e) => e.kind === "step" && e.step === "core"), "BS09-032はコアステップ誘発持ち")
    assert(getCard(CORE_BONUS_NX).effects.some((e) => e.kind === "coreStepBonus"), "SD01-030はcoreStepBonus持ち")
    assert(getCard(ACCEL_CARD).name === "天使ビビビエル", "BS40-046は天使ビビビエル")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer!, { type: "pass" })
    }
}

console.log("=== 1. BS40-042-e1: バースト（相手の効果で相手の手札が増えた後→無償召喚＋ターン中相手の効果を受けない） ===")
{
    const s = game("bs40-042-e1")
    placeBurst(s, "p1", FAZOLT)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [DOUBLE_DRAW]
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, "p2がダブルドローを使用できる")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === FAZOLT)
    assert(summoned !== undefined, "BS40-042がバーストで無償召喚された")
    assert(s.players.p1.burst === null, "バーストエリアは空になった")
    // その後、このターンの間、相手の効果を受けない（p2からの手札バウンスを受けない）
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(
        s.players.p1.field.spirits.some((sp) => sp.instanceId === summoned?.instanceId),
        "召喚されたターン中、BS40-042は相手の効果を受けない",
    )
}

console.log("=== 2. BS40-042-e1 非成立: 通常のドローステップでは発動しない ===")
{
    const s = game("bs40-042-e1-normal-draw")
    placeBurst(s, "p1", FAZOLT)
    s.turnPlayer = "p2"
    runTurnStart(s)
    assert(s.players.p1.burst === FAZOLT, "相手の通常ドローでは相手の効果起因バーストは発動しない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === FAZOLT), "場には召喚されない")
}

console.log("=== 3. BS40-042-e2(N4): コアステップを2回続けて行う＋2回目もコアステップ誘発が発火(Q6402) ===")
{
    const s = game("bs40-042-e2-twice")
    putSpirit(s, "p1", FAZOLT, 1) // Lv1（コスト8）
    const trig = putSpirit(s, "p1", CORE_STEP_TRIG, 1) // 『自分のコアステップ』コスト7以上でコア+1
    s.turnPlayer = "p1"
    s.turn = 3
    s.players.p1.reserve = 5
    runTurnStart(s)
    assert(s.players.p1.reserve === 7, `コアステップ2回でリザーブが5→7になる（実際: ${s.players.p1.reserve}）`)
    assert(trig.cores === 3, `Q6402: 2回目のコアステップでも誘発しコアが1→3になる（実際: ${trig.cores}）`)
}

console.log("=== 4. BS40-042-e2(N4): 同名2体いてもターン1回（2回まで）・先攻1ターン目は増えない ===")
{
    const s = game("bs40-042-e2-once-by-name")
    putSpirit(s, "p1", FAZOLT, 1)
    putSpirit(s, "p1", FAZOLT, 1)
    s.turnPlayer = "p1"
    s.turn = 3
    s.players.p1.reserve = 5
    runTurnStart(s)
    assert(s.players.p1.reserve === 7, `同名2体でもターン1回なのでリザーブは5→7（実際: ${s.players.p1.reserve}）`)

    const s1 = game("bs40-042-e2-turn1")
    putSpirit(s1, "p1", FAZOLT, 1)
    s1.turnPlayer = "p1"
    s1.turn = 1
    s1.players.p1.reserve = 5
    engineRunTurnStart(s1)
    assert(s1.players.p1.reserve === 5, `先攻1ターン目はコアステップ無しのため5のまま（実際: ${s1.players.p1.reserve}）`)
}

console.log("=== 5. BS40-042-e3(N4): Lv2コアステップ置き換え（1回目置き換え＋coreStepBonus含め増えず / 2回目辞退で通常+ボーナス増える） ===")
{
    const s = game("bs40-042-e3-replace", true)
    putSpirit(s, "p1", FAZOLT, 2) // Lv2
    putNexus(s, "p1", CORE_BONUS_NX, 3) // Lv2: coreStepBonus +1
    const oppA = putSpirit(s, "p2", VANILLA, 1)
    const oppB = putSpirit(s, "p2", DRAKE, 1)
    s.turnPlayer = "p1"
    s.turn = 3
    s.players.p1.reserve = 5
    const oppHandBefore = s.players.p2.hand.length

    runTurnStart(s)
    assert(s.pendingChoice?.kind === "option", "1回目コアステップで置き換え確認が出る")
    // 1回目：置き換える
    handleAction(s, "p1", { type: "resolveChoice", option: "かわりに使う" })
    assert(s.pendingChoice?.kind === "target", "戻す相手のスピリット/アルティメット選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(
        !s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId),
        "1回目置き換えでoppAが場から離れた",
    )
    assert(s.players.p2.hand.length === oppHandBefore + 1, "oppAが相手の手札に戻った")
    assert(s.players.p1.reserve === 5, `1回目置き換え時は通常+coreStepBonus含め増えず5のまま（実際: ${s.players.p1.reserve}）`)

    // 2回目コアステップ：ターン1回制限が無いので再び置き換え確認が出る
    assert(s.pendingChoice?.kind === "option", "2回目コアステップでも置き換え確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "コアを増やす" })
    assert(s.pendingChoice === null, "ターン開始処理が完了した")
    assert(s.players.p1.reserve === 7, `2回目辞退で通常1+coreStepBonus1の+2増えて7になる（実際: ${s.players.p1.reserve}）`)
    assert(
        s.players.p2.field.spirits.some((sp) => sp.instanceId === oppB.instanceId),
        "2回目辞退でoppBは場に残る",
    )
}

console.log("=== 6. BS40-042-e3(N4) 非成立: Lv1または相手対象無しでは置き換え確認が出ない ===")
{
    const s1 = game("bs40-042-e3-lv1", true)
    putSpirit(s1, "p1", FAZOLT, 1) // Lv1
    putSpirit(s1, "p2", VANILLA, 1)
    s1.turnPlayer = "p1"
    s1.turn = 3
    s1.players.p1.reserve = 5
    runTurnStart(s1)
    assert(s1.pendingChoice === null, "Lv1では置き換え確認が出ない")
    assert(s1.players.p1.reserve === 7, "Lv1では通常通り2回分のコアが増える")

    const s2 = game("bs40-042-e3-no-target", true)
    putSpirit(s2, "p1", FAZOLT, 2) // Lv2だが相手スピリット無し
    s2.turnPlayer = "p1"
    s2.turn = 3
    s2.players.p1.reserve = 5
    runTurnStart(s2)
    assert(s2.pendingChoice === null, "相手に対象が無いときは置き換え確認が出ない")
    assert(s2.players.p1.reserve === 7, "対象無しなら通常通り2回分のコアが増える")
}

console.log("=== 7. BS40-RV010-e1(F30): バースト2回BP-5000で別々の2体をBP0にして同時破壊＋既存BP0は破壊しない＋召喚 ===")
{
    const s = game("bs40-rv010-e1-two-targets", true)
    placeBurst(s, "p1", ISFIL)
    const p1Victim = putSpirit(s, "p1", VANILLA, 1) // BP1000
    const oppA = putSpirit(s, "p2", DRAKE, 2) // Lv2 BP5000
    const oppB = putSpirit(s, "p2", DRAKE, 2) // Lv2 BP5000
    const oppZero = putSpirit(s, "p2", VANILLA, 1) // 先にBP0にしておく（既存BP0）
    oppZero.tempBpBuff = -1000
    assert(effectiveBp(s, "p2", oppZero) === 0, "oppZeroはバースト前からBP0")

    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [FLAME_DANCE]
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p2", { type: "resolveChoice", instanceId: p1Victim.instanceId })
    }
    // バースト発動確認（option: "発動する" / "発動しない"）
    assert(s.pendingChoice?.kind === "option", `BS40-RV010のバースト発動確認が出る（実際: ${s.pendingChoice?.kind}）`)
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })

    // 1回目 BP-5000：oppA を選ぶ（BP5000 → 0）
    assert(s.pendingChoice?.kind === "target", "1回目BP-5000の対象選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(
        s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId),
        "1回目終了時点ではまだ破壊されず2回目確認を待つ",
    )

    // もう1度確認 → もう1度発揮する
    assert(s.pendingChoice?.kind === "option", "もう1度発揮するかの確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "もう1度発揮する" })

    // 2回目 BP-5000：oppB を選ぶ（BP5000 → 0）
    assert(s.pendingChoice?.kind === "target", "2回目BP-5000の対象選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId })
    // バースト召喚の置くコア選択があれば解決
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
    }
    assert(s.pendingChoice === null, `バースト解決が完了した（残り: ${s.pendingChoice?.prompt}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId), "1回目でBP0になったoppAが破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppB.instanceId), "2回目でBP0になったoppBが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppZero.instanceId), "元からBP0だったoppZeroは破壊されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ISFIL), "効果発揮後にBS40-RV010が無償召喚された")
}

console.log("=== 8. BS40-RV010-e1(F30): 同一対象に2回BP-5000(BP8000→3000→0破壊) と 2回目辞退 ===")
{
    const s = game("bs40-rv010-e1-same-target", true)
    placeBurst(s, "p1", ISFIL)
    const p1Victim = putSpirit(s, "p1", VANILLA, 1)
    const oppBig = putSpirit(s, "p2", FAZOLT, 1) // Lv1 BP8000
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [FLAME_DANCE]
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p2", { type: "resolveChoice", instanceId: p1Victim.instanceId })
    }
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 1回目：oppBig(8000→3000)
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppBig.instanceId })
    assert(effectiveBp(s, "p2", oppBig) === 3000, "1回目でBP8000→3000")
    handleAction(s, "p1", { type: "resolveChoice", option: "もう1度発揮する" })
    // 2回目：oppBig(3000→0)
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppBig.instanceId })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "2回当ててBP0になったoppBigが破壊された")

    // 2回目辞退の場面
    const s2 = game("bs40-rv010-e1-decline", true)
    placeBurst(s2, "p1", ISFIL)
    const v2 = putSpirit(s2, "p1", VANILLA, 1)
    const oppA2 = putSpirit(s2, "p2", DRAKE, 2) // BP5000
    const oppB2 = putSpirit(s2, "p2", DRAKE, 2) // BP5000
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.hand = [FLAME_DANCE]
    handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s2.pendingChoice?.kind === "target") {
        handleAction(s2, "p2", { type: "resolveChoice", instanceId: v2.instanceId })
    }
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppA2.instanceId })
    handleAction(s2, "p1", { type: "resolveChoice", option: "発揮しない" })
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.length) {
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options[0]! })
    }
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppA2.instanceId), "1回目でBP0になったoppA2は破壊された")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppB2.instanceId), "2回目辞退のためoppB2は場に残る")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === ISFIL), "辞退後もBS40-RV010は無償召喚される")
}

console.log("=== 9. BS40-RV010-e1(F30): 相手による自分のスピリット消滅でも発動する ===")
{
    const s = game("bs40-rv010-e1-vanish")
    placeBurst(s, "p1", ISFIL)
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", DRAKE, 2) // BP5000
    s.turnPlayer = "p2"
    s.phase = "main"
    resolveAction(s, "p2", null, {
        type: "removeCores",
        side: "opponent",
        from: ["field"],
        to: "trash",
        target: "one",
        count: 1,
        filter: { kinds: ["spirit"] },
    })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ISFIL), "相手による消滅でもBS40-RV010バーストが発動・召喚される")
}

console.log("=== 10. BS40-RV010-e2/e3(F31): Lv3アタック時 手札の【アクセル】無償使用＋手元でもう1度発揮(Q6439)＋バトル1回制限 ===")
{
    const s = game("bs40-rv010-f31-attack", true)
    const isfil = putSpirit(s, "p1", ISFIL, 3) // Lv3
    const oppA = putSpirit(s, "p2", DRAKE, 2) // BP5000
    putSpirit(s, "p2", VANILLA, 1) // 対象選択を出させるための2体目
    s.players.p1.hand = [ACCEL_CARD, ACCEL_CARD]
    s.players.p1.reserve = 0 // 0コアなので無償化が無ければ使えない
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: isfil.instanceId })
    // 相手がフラッシュパス → p1にフラッシュ優先権
    handleAction(s, "p2", { type: "pass" })
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "p1のフラッシュタイミング")

    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" })
    assert(err === null, `Lv3アタック時は0コアで手札の【アクセル】を使用できる（err: ${err}）`)
    // 1回目解決：oppA を選ぶ（5000 → 2000）
    assert(s.pendingChoice?.kind === "target", "1回目【アクセル】の対象選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(effectiveBp(s, "p2", oppA) === 2000, `1回目でoppAが5000→2000（実際: ${effectiveBp(s, "p2", oppA)}）`)
    assert(s.players.p1.tegamoto.filter((c) => c === ACCEL_CARD).length === 1, "1回目解決後、手元に1枚置かれた")

    // 再発揮の確認 → もう1度発揮する（Q6439：手元で発揮）
    assert(s.pendingChoice?.kind === "option", "【アクセル】もう1度発揮の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "もう1度発揮する" })
    assert(s.pendingChoice?.kind === "target", "2回目【アクセル】の対象選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
    assert(s.pendingChoice === null, "2回目【アクセル】の解決が完了した")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId), "2回目でBP0になったoppAが破壊された")
    assert(
        s.players.p1.tegamoto.filter((c) => c === ACCEL_CARD).length === 1,
        "Q6439: 手元で2回目を発揮しても手元のカードは二重に増えない",
    )

    // 同じバトルで2枚目の【アクセル】は0コアでは使えない（oncePerBattle）
    handleAction(s, "p2", { type: "pass" })
    const err2 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" })
    assert(err2 !== null, "同じバトルで2枚目の【アクセル】は無償化されない")
}

console.log("=== 11. BS40-RV010-e2/e3(F31): ブロック時・辞退・Lv2非成立・Q6440(手元から離れたら2回目不発) ===")
{
    // ブロック時＋2回目辞退
    const s = game("bs40-rv010-f31-block", true)
    const isfil = putSpirit(s, "p1", ISFIL, 3) // Lv3
    const attacker = putSpirit(s, "p2", DRAKE, 2) // BP5000
    s.players.p1.hand = [ACCEL_CARD]
    s.players.p1.reserve = 0
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    closeFlash(s)
    handleAction(s, "p1", { type: "block", instanceId: isfil.instanceId })
    // ブロック後フラッシュ：p1が先手
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" })
    assert(err === null, `Lv3ブロック時も0コアで【アクセル】を使用できる（err: ${err}）`)
    handleAction(s, "p1", { type: "resolveChoice", instanceId: attacker.instanceId })
    assert(s.pendingChoice?.kind === "option", "ブロック時も2回目確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発揮しない" })
    assert(effectiveBp(s, "p2", attacker) === 2000, "2回目辞退のためattackerはBP2000のまま場に残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === attacker.instanceId), "attackerは破壊されない")
    // もう1度を断っても、同じバトルの2枚目には付かない（「【アクセル】1枚を」の1枚は使い切った）
    s.players.p1.hand = [ACCEL_CARD]
    s.players.p1.reserve = 10
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" }) === null, "2枚目はコストを払って使える")
    if (s.pendingChoice?.kind === "target") handleAction(s, "p1", { type: "resolveChoice", instanceId: attacker.instanceId })
    assert(s.players.p1.reserve < 10, "2枚目は無償にならない")
    assert(s.pendingChoice === null, "2枚目に、もう1度の確認は出ない")

    // Lv2非成立
    const s2 = game("bs40-rv010-f31-lv2", true)
    const isfil2 = putSpirit(s2, "p1", ISFIL, 2) // Lv2
    putSpirit(s2, "p2", DRAKE, 2)
    s2.players.p1.hand = [ACCEL_CARD]
    s2.players.p1.reserve = 0
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: isfil2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const errLv2 = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" })
    assert(errLv2 !== null, "Lv2では【アクセル】無償化は機能しない")

    // Q6440: もう1度発揮する前に手元から手札へ戻っていたら2回目は発揮しない
    const s3 = game("bs40-rv010-f31-q6440", true)
    const isfil3 = putSpirit(s3, "p1", ISFIL, 3) // Lv3
    const opp3 = putSpirit(s3, "p2", DRAKE, 2) // BP5000
    s3.players.p1.hand = [ACCEL_CARD]
    s3.players.p1.reserve = 0
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: isfil3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" })
    handleAction(s3, "p1", { type: "resolveChoice", instanceId: opp3.instanceId })
    // 1回目完了・2回目確認待ちの直前でカードが手札（非公開領域）へ移った状況を再現
    assert(s3.pendingChoice?.kind === "option", "2回目確認が出た")
    const moved = s3.players.p1.tegamoto.pop()!
    s3.players.p1.hand.push(moved)
    handleAction(s3, "p1", { type: "resolveChoice", option: "もう1度発揮する" })
    assert(s3.pendingChoice === null, "Q6440: 手元に無いため2回目の対象選択に進まず終了")
    assert(effectiveBp(s3, "p2", opp3) === 2000, "Q6440: 2回目は発揮せずopp3のBPは2000のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1869）")
