// smoke パート1579（BS38-CP01 超・炎魔神：【ダブルドライブ】連続アタック consecutiveAttack。Q20592〜Q20598）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    refreshSpirit,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ENMAJIN = "BS38-CP01" // 超・炎魔神（赤・ブレイヴ・コスト5・異魔神）
const SHINOU = "BS36-X02" // 辰の十二神皇ウロヴォリアス（紫・スピリット・コスト7・神皇・Lv1 BP11000）
const NON_SHINOU = "BS35-029" // 乙騎士エウロス・ファルコン（緑・スピリット・コスト4・十冠/爪鳥）
const ZEKKOU = "SD06-016" // 絶甲氷盾（白・マジック・コスト4・endAttackStepAfterBattle）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ENMAJIN).name === "超・炎魔神" && getCard(ENMAJIN).type === "brave", "ENMAJINは超・炎魔神(brave)")
    assert(getCard(SHINOU).name === "辰の十二神皇ウロヴォリアス" && getCard(SHINOU).family.includes("神皇") && getCard(SHINOU).cost >= 4, "SHINOUはコスト4以上の神皇")
    assert(getCard(NON_SHINOU).name === "乙騎士エウロス・ファルコン" && !getCard(NON_SHINOU).family.includes("神皇") && getCard(NON_SHINOU).cost >= 4, "NON_SHINOUはコスト4以上の非神皇")
    assert(getCard(ZEKKOU).name === "絶甲氷盾" && getCard(ZEKKOU).type === "magic", "ZEKKOUは絶甲氷盾")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p2.life = 10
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

function closeFlash(s: GameState): void {
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ: p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ: p1パス")
}

function setupImajin(s: GameState, leftCardId: string, rightCardId: string) {
    const wasInteractive = s.interactiveTargets
    s.interactiveTargets = false
    const left = put(s, "p1", leftCardId, 1)
    const right = put(s, "p1", rightCardId, 1)
    const brave = put(s, "p1", ENMAJIN, 1)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: left.instanceId }) === null, "左合体")
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: right.instanceId }) === null, "右合体")
    s.interactiveTargets = wasInteractive
    refreshLevelAsOverrides(s)
    return { left, right, brave }
}

console.log("=== 1. 召喚時効果（相手バースト1破棄）＋合体中アタック時 BP+5000 ===")
{
    const s = game("cp01-basic", false)
    placeBurst(s, "p2", VANILLA)
    s.players.p1.hand = [ENMAJIN]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "1: 超・炎魔神を召喚")
    assert(s.players.p2.burst === null, "1: 召喚時効果で相手のバーストが破棄された")
}

console.log("=== 2. 対話あり：左右が神皇で続けてアタックできる（疲労のまま）・2回目もBP+5000・2回目の後はもう出ない ===")
{
    const s = game("cp01-dd-interactive", true)
    const { left } = setupImajin(s, SHINOU, SHINOU)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "2: アタックステップへ")

    const bpBefore = effectiveBp(s, "p1", left)
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "2: 1回目アタック宣言")
    assert(effectiveBp(s, "p1", left) === bpBefore + 5000, `2: 1回目アタック時BP+5000（実際=${effectiveBp(s, "p1", left)}）`)
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2: 1回目ライフ受け")

    // バトル終了時に【ダブルドライブ】の確認が出る（他のアタックを挟めない：Q20593）
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("超・炎魔神"), `2: 確認待ちが立つ（prompt=${s.pendingChoice?.prompt}）`)
    assert(left.isRested === true, "2: 1回目終了時点で疲労状態")

    // 確認に「はい」で答えると、疲労のまま続けて2回目のアタックが始まる（Q20592）
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2: 連続アタックを承諾")
    assert(s.battle !== null && s.battle.attackerInstanceId === left.instanceId, "2: 同じスピリットで2回目のアタックが即開始")
    assert(s.attacksThisTurn === 2, `2: アタック回数=2（実際=${s.attacksThisTurn}）`)
    assert(effectiveBp(s, "p1", left) === bpBefore + 5000, `2: 2回目でもアタック時BP+5000発揮（Q20594。実際=${effectiveBp(s, "p1", left)}）`)

    // 2回目のバトルを終了させる → 3回目の確認はもう出ない（1ターンに1回）
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2: 2回目ライフ受け")
    assert(s.pendingChoice === null, "2: 2回目の後はもう連続アタックの確認が出ない")
    assert(s.battle === null, "2: バトルが終了して通常状態に戻る")

    // 回復して通常アタックをしても、同じターン中はもう出ない（1ターンに合計1回）
    refreshSpirit(s, "p1", left)
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "2: 回復後の通常アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2: 回復後アタックのライフ受け")
    assert(s.pendingChoice === null && s.battle === null, "2: 回復後の通常アタックでも2回目は出ない")
}

console.log("=== 3. 回復していれば2回目の連続アタックでも疲労する（Q20597） ===")
{
    const s = game("cp01-rest-on-2nd", true)
    const { left } = setupImajin(s, SHINOU, SHINOU)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "3: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "3: 1回目アタック")
    // 1回目のバトル中に回復した状態を再現
    refreshSpirit(s, "p1", left)
    assert(left.isRested === false, "3: 1回目バトル中に回復状態")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "3: 1回目ライフ受け")
    assert(s.pendingChoice !== null, "3: 確認待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "3: 連続アタックを承諾")
    assert(s.battle !== null && s.battle.attackerInstanceId === left.instanceId, "3: 2回目アタック開始")
    assert(left.isRested === true, "3: 回復状態から連続アタックしても疲労する（Q20597）")
}

console.log("=== 4. 片方だけ神皇なら出ない ===")
{
    const s = game("cp01-one-shinou", false)
    const { left } = setupImajin(s, SHINOU, NON_SHINOU)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "4: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "4: アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "4: ライフ受け")
    assert(s.battle === null && s.attacksThisTurn === 1, `4: 片方だけ神皇なので連続アタックは起きない（attacks=${s.attacksThisTurn}）`)
}

console.log("=== 5. 最初のバトル中に左右の片方が離れたら不可（Q20595） ===")
{
    const s = game("cp01-left-battle", false)
    const { left, right } = setupImajin(s, SHINOU, SHINOU)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "5: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "5: アタック")
    // 最初のバトル中に右合体先の神皇が破壊されて場を離れる
    destroySpirit(s, "p1", right.instanceId)
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "5: ライフ受け")
    assert(s.battle === null && s.attacksThisTurn === 1, `5: バトル中に片方が離れたので連続アタック不可（attacks=${s.attacksThisTurn}）`)
}

console.log("=== 6. アタックステップを終了する効果（絶甲氷盾）が働いたら不可（Q20596） ===")
{
    const s = game("cp01-zekkou", false)
    const { left } = setupImajin(s, SHINOU, SHINOU)
    s.players.p2.hand = [ZEKKOU]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "6: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "6: アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "6: 相手が絶甲氷盾を使用")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "6: p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "6: p2パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "6: ライフ受け")
    assert(s.battle === null && s.turnPlayer === "p2", `6: アタックステップが終了し相手ターンへ移行（turnPlayer=${s.turnPlayer}）`)
    assert(s.attacksThisTurn === 0, "6: 連続アタックは起きない")
}

console.log("=== 7. 断ったら通常の流れに戻り、回復していれば通常のアタックができる（Q20598） ===")
{
    const s = game("cp01-decline", true)
    const { left } = setupImajin(s, SHINOU, SHINOU)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "7: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "7: 1回目アタック")
    refreshSpirit(s, "p1", left)
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "7: 1回目ライフ受け")
    assert(s.pendingChoice !== null, "7: 確認待ち")
    // 確認を断る（option 省略）
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "7: 連続アタックを断る")
    assert(s.pendingChoice === null && s.battle === null, "7: 通常の流れ（アタックステップ）に戻る")
    assert(left.isRested === false, "7: 回復状態のまま")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "7: 回復しているので通常のアタックができる（Q20598）")
}

console.log("=== 8. 対話あり＋絶甲氷盾（Q20596）：確認に承諾してもアタックステップ終了により続けてアタックしない ===")
{
    const s = game("cp01-zekkou-interactive", true)
    const { left } = setupImajin(s, SHINOU, SHINOU)
    s.players.p2.hand = [ZEKKOU]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "8: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "8: アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "8: 相手が絶甲氷盾を使用")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "8: p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "8: p2パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "8: ライフ受け")
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("超・炎魔神"), "8: 確認待ちが立つ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "8: 連続アタックを承諾")
    assert(s.battle === null && s.turnPlayer === "p2", `8: アタックステップが終了し相手ターンへ移行（turnPlayer=${s.turnPlayer}）`)
    assert(s.attacksThisTurn === 0 && s.consecutiveAttackPending === undefined, "8: 連続アタックは起きず予約も消えている")
}

console.log("=== 9. 対話あり＋ほかの誘発（onLifeDealt／onBattleEnd）を挟んでも続けてアタックできる ===")
{
    const s = game("cp01-other-obe-interactive", true)
    const { left } = setupImajin(s, SHINOU, SHINOU)
    // step 3 の onLifeDealt（BS38-CP01-e3 より先に解決して drainResumeStack を経由させる）と、
    // step 5 の別 onBattleEnd 誘発の両方を付与する
    s.timedEffects.push(
        {
            ownerPid: "p1",
            until: "turn",
            target: { kind: "instance", instanceId: left.instanceId },
            content: [{ type: "grantTrigger", trigger: "onLifeDealt", optional: true, action: { type: "draw", count: 1 } }],
        },
        {
            ownerPid: "p1",
            until: "turn",
            target: { kind: "instance", instanceId: left.instanceId },
            content: [{ type: "grantTrigger", trigger: "onBattleEnd", optional: true, action: { type: "draw", count: 1 } }],
        },
    )
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "9: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: left.instanceId }) === null, "9: 1回目アタック")
    closeFlash(s)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "9: 1回目ライフ受け")

    // 先に onLifeDealt の確認が出て解決（ここで drainResumeStack が lifeDamageResolve を再開する）
    assert(s.pendingChoice !== null && !s.pendingChoice.prompt.includes("超・炎魔神"), `9: 先の誘発の確認（prompt=${s.pendingChoice?.prompt}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "9: 先の誘発を解決")
    assert(s.players.p1.hand.length === handBefore + 1, "9: 先の誘発で1枚ドローした")

    // 続いて超・炎魔神の確認が出て承諾 → まだ別の onBattleEnd 誘発が残っているので2回目アタックは始まらない
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("超・炎魔神"), `9: 超・炎魔神の確認が出る（prompt=${s.pendingChoice?.prompt}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "9: 連続アタックを承諾")
    assert(s.consecutiveAttackPending !== undefined, "9: 別の onBattleEnd 解決前なので予約のまま待機")

    // 残りの onBattleEnd 誘発を解決するとバトル終了後に2回目のアタックが始まる
    assert(s.pendingChoice !== null && !s.pendingChoice.prompt.includes("超・炎魔神"), `9: 別の onBattleEnd の確認（prompt=${s.pendingChoice?.prompt}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "9: 別の onBattleEnd を解決")
    assert(s.players.p1.hand.length === handBefore + 2, "9: 別の onBattleEnd でも1枚ドローした")
    assert(s.battle !== null && s.battle.attackerInstanceId === left.instanceId, "9: ほかの誘発を挟んでも2回目のアタックが開始")
    assert(s.attacksThisTurn === 2 && s.consecutiveAttackPending === undefined, `9: アタック回数=2・予約消費済み（実際=${s.attacksThisTurn}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1579）")
