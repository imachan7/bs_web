// smoke パート1933（BS42 u17：BS42-X05 不思議王ジークフリード・マッドハッター【煌革命】）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { nextStep, stepOrderFor } from "../../shared/rules/stepOrder"
import { activatableAbilities } from "../../shared/rules/activation"
import { restartGame } from "../../server/src/logic/gameRestart"
import { runTurnStart as engineRunTurnStart } from "../../server/src/logic/PhaseManager"
import { pumpAiSync } from "../../server/src/ai/runner"

const HATTER = "BS42-X05"      // 不思議王ジークフリード・マッドハッター（黄・コスト9・古竜/四道・《煌臨：コスト6以上》・【煌革命】）
const ALICE = "BS42-051"       // 不思議王国アリス（黄・コスト3・四道）
const SHIDOU_3 = "BS03-054"    // アルカナドール・トリア（黄・コスト3・四道）
const KORYU_3 = "BS01-012"     // 赤・コスト3・古竜（前提確認で検査）
const RED6 = "BS01-020"        // 翼刃竜スティラノドン（赤・コスト6）
const VANILLA = "BS01-002"     // ロクケラトプス（赤・コスト1・BP1000）
const ACCEL_MAIN = "BS42-019"  // 紫骸旅団デスリブドラゴン（コスト4・メインタイミングの【アクセル】）
const ACCEL_FLASH = "BS42-007" // 煌星竜スピキュールドラゴン（コスト4・フラッシュ【アクセル】）
const ACCEL_SUMMON = "BS38-X01" // 午の十二神皇エグゼシード（【アクセル】神皇がいれば手元に置かず召喚可）
const SHINOU = "BS37-047"      // グロリアス・シープ -機人モード-（系統：神皇）
const SILENT_WALL = "BS01-144" // サイレントウォール（バトル終了時アタックステップ終了）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（メイン：2枚ドロー）
const PROVOCATION = "BS15-079" // プロボケイション（相手のメインステップ終了時に使用可）
const BS15_X04 = "BS15-X04"    // 龍の覇王ジーク・ヤマト・フリード 等ではなく追加ステップ持ち（前提確認）
const LUNATIC = "BS10-108"     // ルナティックシール

function mkState(opts?: { turn?: number; turnPlayer?: PlayerId; phase?: GameState["phase"]; interactive?: boolean }): GameState {
    const deck = { [VANILLA]: 40 }
    const s = createGame("smoke1933", { p1: "A", p2: "B" }, { p1: deck, p2: deck }, "p1", { soulCore: true })
    s.turn = opts?.turn ?? 3
    s.turnPlayer = opts?.turnPlayer ?? "p1"
    s.priorityPlayer = s.turnPlayer
    s.phase = opts?.phase ?? "main"
    s.interactiveTargets = opts?.interactive ?? false
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function addSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 3, opts?: { rested?: boolean; kourinOrigins?: string[] }) {
    const inst = createInstance(cardId, s.turn, cores)
    if (opts?.rested) inst.isRested = true
    if (opts?.kourinOrigins) inst.kourinOrigins = [...opts.kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カード確認 ===")
{
    assert(getCard(HATTER).name === "不思議王ジークフリード・マッドハッター" && getCard(HATTER).cost === 9, "BS42-X05")
    assert(getCard(ALICE).cost === 3 && getCard(ALICE).family.includes("四道"), "ALICE コスト3四道")
    assert(getCard(SHIDOU_3).cost === 3 && getCard(SHIDOU_3).family.includes("四道"), "SHIDOU_3 コスト3四道")
    assert(getCard(ACCEL_MAIN).effects.some((e) => e.kind === "handActivated" && e.timing === "main"), "BS42-019はメイン【アクセル】")
    assert(getCard(ACCEL_SUMMON).effects.some((e) => e.kind === "handActivated"), "BS38-X01は【アクセル】持ち")
    assert(getCard(BS15_X04).effects.some((e) => e.kind === "extraStepAfterAttackStep"), "BS15-X04は追加ステップ持ち")
}

console.log("=== 1. X05-1《煌臨：コスト6以上》＆ X05-2 手札/フィールド【アクセル】無償発揮 → 回復 ===")
{
    // 1a: フィールドのメインタイミング【アクセル】（BS42-019）を発揮（Q6819・Q6821）
    const s = mkState({ phase: "attack" })
    const hatter = addSpirit(s, "p1", HATTER, 3)
    const fieldAccel = addSpirit(s, "p1", ACCEL_MAIN, 2)
    addSpirit(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 4
    const err = handleAction(s, "p1", { type: "attack", instanceId: hatter.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(!hatter.isRested, "フィールドの【アクセル】を発揮したことでマッドハッターが回復する")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === fieldAccel.instanceId), "発揮したフィールドの【アクセル】は場から離れる（Q6819）")
    assert(s.players.p1.tegamoto.includes(ACCEL_MAIN), "発揮したフィールドの【アクセル】はオープンして手元に置かれる（Q6819）")
    assert(s.players.p1.reserve === 6, `フィールドから手元へ置いたスピリットのコア2個がリザーブに戻る（実際: ${s.players.p1.reserve}）`)
}
{
    // 1a': 手札から《煌臨》する（コスト6以上）。煌臨時にも【アクセル】を発揮して回復する。コスト5以下・相手のターンでは重ねられない
    const s = mkState({ phase: "attack" })
    const base = addSpirit(s, "p1", RED6, 3)
    const low = addSpirit(s, "p1", VANILLA, 1)
    addSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [HATTER, ACCEL_FLASH]
    assert(handleAction(s, "p1", { type: "attack", instanceId: base.instanceId }) === null, "コスト6でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手はパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "X05-e1: コスト1には重ねられない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "X05-e1: コスト6に重ねられる")
    assert(base.cardId === HATTER && s.players.p1.soulCore?.zone === "trash", "X05-e1: [ソウルコア]をトラッシュに置いて重なる")
    assert(!base.isRested && s.players.p1.tegamoto.includes(ACCEL_FLASH), "X05-e2a: 煌臨時に手札の【アクセル】を発揮して回復する")
}
{
    // 1b: 手札の【アクセル】を発揮 → 手元へ置かれ、マッドハッター回復
    const s = mkState({ phase: "attack" })
    const hatter = addSpirit(s, "p1", HATTER, 3)
    s.players.p1.hand = [ACCEL_FLASH]
    addSpirit(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "attack", instanceId: hatter.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(!hatter.isRested, "手札の【アクセル】を発揮したことで回復する")
    assert(s.players.p1.hand.length === 0 && s.players.p1.tegamoto.includes(ACCEL_FLASH), "手札の【アクセル】が手元に置かれる")
}
{
    // 1c: 煌臨元カードや手元の【アクセル】は発揮できない（Q6820）→ 回復しない
    const s = mkState({ phase: "attack" })
    const hatter = addSpirit(s, "p1", HATTER, 3, { kourinOrigins: [ACCEL_FLASH] })
    s.players.p1.tegamoto = [ACCEL_MAIN]
    addSpirit(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "attack", instanceId: hatter.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(hatter.isRested, "煌臨元や手元の【アクセル】は発揮できず、回復しない（Q6820）")
    assert(s.players.p1.tegamoto.length === 1, "手元は変わらない")
}
{
    // 1d: フィールドの「手元に置かずに召喚する」【アクセル】（BS38-X01）で召喚を選ぶ → 場に残り、回復する（Q6823）
    const s = mkState({ phase: "attack", interactive: true })
    const hatter = addSpirit(s, "p1", HATTER, 3)
    const exeed = addSpirit(s, "p1", ACCEL_SUMMON, 3)
    addSpirit(s, "p1", SHINOU, 1) // 系統：「神皇」を持つ自分のスピリット
    addSpirit(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "attack", instanceId: hatter.instanceId })
    assert(err === null, `対話アタック成功: ${err}`)
    // pay 確認（「払う」）
    assert(s.pendingChoice !== null, "X05-2 の pay 確認が立つ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "pay 確認で発揮を選ぶ")
    // BS38-X01 の chooseActionMode（「手元に置かずにコストを支払わずに召喚する」を選ぶ）
    assert(s.pendingChoice !== null && s.pendingChoice.options!.some((o) => o.includes("召喚")), `召喚選択が出る: ${JSON.stringify(s.pendingChoice?.options)}`)
    const summonOpt = s.pendingChoice!.options!.find((o) => o.includes("召喚"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: summonOpt }) === null, "召喚を選ぶ")
    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === exeed.instanceId), "Q6823：すでに場にいるため手元に置かずフィールドに残る")
    assert(!s.players.p1.tegamoto.includes(ACCEL_SUMMON), "Q6823：手元に置かれない")
    assert(!hatter.isRested, "X05-2 でマッドハッターは回復する")
}
{
    // 1e: 対話モードで手札＋フィールドの2択からフィールドを選んで再開
    const s = mkState({ phase: "attack", interactive: true })
    const hatter = addSpirit(s, "p1", HATTER, 3)
    const fieldAccel = addSpirit(s, "p1", ACCEL_MAIN, 2)
    s.players.p1.hand = [ACCEL_FLASH]
    addSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: hatter.instanceId }) === null, "アタック開始")
    assert(s.pendingChoice !== null, "pay 確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "pay 承諾")
    assert(s.pendingChoice !== null && s.pendingChoice.options!.length === 2, "手札とフィールドの2候補が出る")
    const fieldOpt = s.pendingChoice!.options!.find((o) => o.includes("フィールド"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: fieldOpt }) === null, "フィールドのアクセルを選択")
    assert(s.pendingChoice === null, "解決完了")
    assert(!hatter.isRested, "回復した")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === fieldAccel.instanceId), "フィールドの個体が手元へ")
    assert(s.players.p1.tegamoto.includes(ACCEL_MAIN) && s.players.p1.hand.includes(ACCEL_FLASH), "選んだ方だけ手元へ")
}

console.log("=== 2. X05-3【煌革命】同コスト4枚破棄・条件・対話選択・相手の上書き ===")
{
    // 2a: コスト不一致（3が2枚 + 9が2枚）は起動不可
    const s = mkState({ phase: "attack" })
    const hatter = addSpirit(s, "p1", HATTER, 3, { kourinOrigins: [RED6] })
    s.players.p1.hand = [ALICE, SHIDOU_3, HATTER, HATTER]
    addSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: hatter.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(!activatableAbilities(viewFor(s, { kind: "player", pid: "p1" }), "p1", hatter).some((e) => e.effectId === "BS42-X05-e3"), "コストが揃わない4枚では共有判定も不可")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: hatter.instanceId, effectId: "BS42-X05-e3" })
    assert(err !== null, "サーバーでも拒否される")
}
{
    // 2b: 手札2枚＋手元2枚の同コスト4枚で発動（対話モードで別コストが候補から除外されることも検証）
    const s = mkState({ phase: "attack", interactive: true })
    const hatter = addSpirit(s, "p1", HATTER, 3, { kourinOrigins: [RED6] })
    s.players.p1.hand = [ALICE, SHIDOU_3, HATTER] // コスト3が2枚 + コスト9が1枚（コスト9は4枚揃わない）
    s.players.p1.tegamoto = [ALICE, SHIDOU_3]     // コスト3が2枚（合計コスト3が4枚）
    addSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: hatter.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(activatableAbilities(viewFor(s, { kind: "player", pid: "p1" }), "p1", hatter).some((e) => e.effectId === "BS42-X05-e3"), "同コスト4枚なら起動可")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: hatter.instanceId, effectId: "BS42-X05-e3" }) === null, "起動")
    // 1枚目〜4枚目を選ぶ（コスト9の HATTER は1枚目の候補に含まれないこと）
    for (let step = 0; step < 4; step++) {
        assert(s.pendingChoice !== null, `${step + 1}枚目の選択待ち`)
        assert(!s.pendingChoice!.options!.some((o) => o.includes("マッドハッター")), "4枚揃わないコスト9は候補に出ない")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, `${step + 1}枚目を選択`)
    }
    assert(s.pendingChoice === null, "4枚選び終えて完了")
    assert(s.swappedStepsPid === "p2", "p2 のステップが入れ替わる")
    assert(viewFor(s, { kind: "player", pid: "p2" }).swappedStepsPid === "p2", "GameView にも反映")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === HATTER, "コスト9は手札に残る")
    assert(s.players.p1.tegamoto.length === 0, "手元の2枚も破棄された")
    assert(s.players.p1.trashCards.length === 4, "4枚トラッシュへ")
}

console.log("=== 3. 入れ替わりターンの進行・同ターン回復・相手の上書き・AI完走 ===")
{
    // 3a: 入れ替わりターン（p2）のステップ順と、同ターンのリフレッシュで回復＆コア回収
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "start" })
    s.swappedStepsPid = "p2"
    const p2sp = addSpirit(s, "p2", VANILLA, 2)
    s.players.p2.reserve = 5
    s.players.p2.trashCores = 0
    assert(stepOrderFor(s).join(",") === "start,core,draw,attack,main,refresh,end", "stepOrderFor が入れ替わり順")
    runTurnStart(s)
    assert(s.phase === "attack", `入れ替わりターンはドロー後にアタックステップへ入る（実際: ${s.phase}）`)
    assert(nextStep(s) === "main", "アタックステップの次はメインステップ")
    // アタックして疲労させる
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2sp.instanceId }) === null, "アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(p2sp.isRested, "アタック後に疲労")
    // アタックステップ終了（endTurn）→ メインステップへ
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "アタック終了→メインへ")
    assert(s.phase === "main" && s.turnPlayer === "p2", `メインステップへ移行（phase=${s.phase}, turnPlayer=${s.turnPlayer}）`)
    assert(nextStep(s) === "refresh", "メインの次はリフレッシュ")
    // メインステップでコアをトラッシュへ使った状態を作る
    s.players.p2.reserve -= 3
    s.players.p2.trashCores += 3
    // メイン終了（endTurn）→ リフレッシュ（回復＆コア回収）→ エンド → p1 の通常ターンへ
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "メイン終了→リフレッシュ→エンド→ターン交代")
    assert(s.turnPlayer === "p1" && s.phase === "main", `p1 の通常ターン（メイン）へ移行（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
    assert(!p2sp.isRested, "入れ替わりターンでアタックしたスピリットが同じターンのリフレッシュで回復した")
    assert(s.players.p2.trashCores === 0, "入れ替わりターンのメインで使ったトラッシュコアが同じターンのリフレッシュで戻った")
}
{
    // 3b: 相手（p2）も【煌革命】を発動 → p2 が通常に戻り、p1 が入れ替わる（Q6817・Q6818）
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "attack" })
    s.swappedStepsPid = "p2"
    const hatter = addSpirit(s, "p2", HATTER, 3, { kourinOrigins: [RED6] })
    s.players.p2.hand = [ALICE, ALICE, SHIDOU_3, SHIDOU_3]
    addSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: hatter.instanceId }) === null, "p2 アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: hatter.instanceId, effectId: "BS42-X05-e3" }) === null, "p2 【煌革命】")
    assert((s.swappedStepsPid as PlayerId | null) === "p1", "swappedStepsPid が p1 に上書きされる（Q6818）")
    assert(stepOrderFor(s).join(",") === "start,core,draw,refresh,main,attack,end", "p2 の進行は通常に戻る")
}
{
    // 3c: AI戦で入れ替わりターンが止まらずに最後まで進む
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "start" })
    s.swappedStepsPid = "p2"
    addSpirit(s, "p2", VANILLA, 2)
    s.players.p2.hand = [VANILLA, VANILLA]
    runTurnStart(s)
    assert(s.phase === "attack" && s.turnPlayer === "p2", "AI 入れ替わりターン開始はアタック")
    let guard = 0
    while (s.turnPlayer === "p2" && !s.winner && guard++ < 40) {
        const a2 = pumpAiSync(s, "p2", 20)
        if (s.turnPlayer !== "p2" || s.winner) break
        const a1 = pumpAiSync(s, "p1", 20)
        if (a2 + a1 === 0) break
    }
    assert(s.turnPlayer === "p1" || s.winner !== null, `AI が入れ替わりターンを止まらず完走（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
}

console.log("=== 4. §5.1 の全組み合わせ（現行実装の注意点） ===")
{
    // 4a: skipSteps（BS33-X06：リフレッシュとメインをスキップ）→ 入れ替わりターンでもメインの後のリフレッシュが飛ばされる
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "start" })
    s.swappedStepsPid = "p2"
    const p2sp = addSpirit(s, "p2", VANILLA, 2, { rested: true })
    s.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p2" },
        until: "nextRefresh",
        content: [{ type: "playerRule", rule: { type: "skipSteps", steps: ["refresh", "main"] } }],
    })
    runTurnStart(s)
    assert(s.phase === "attack", "アタックには入る")
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "アタック終了→メインもリフレッシュもスキップしてターン交代")
    assert(s.turnPlayer === "p1", `p1 のターンへ進んだ（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
    assert(p2sp.isRested, "リフレッシュステップが飛ばされたので疲労のまま")
    assert(!s.timedEffects.some((r) => r.content.some((c) => c.type === "playerRule" && c.rule.type === "skipSteps")), "ターン終了で skipSteps は消費された")
}
{
    // 4b: skipMainStep（BS18-054 等）→ 入れ替わりターンでリフレッシュより先にメインが来るがスキップされ、リフレッシュは実行される
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "start" })
    s.swappedStepsPid = "p2"
    const p2sp = addSpirit(s, "p2", VANILLA, 2, { rested: true })
    s.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p2" },
        until: "nextRefresh",
        content: [{ type: "playerRule", rule: { type: "skipMainStep" } }],
    })
    runTurnStart(s)
    assert(s.phase === "attack", "アタックには入る")
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "アタック終了→メイン飛ばし→リフレッシュ→エンド→ターン交代")
    assert(s.turnPlayer === "p1", `メインを飛ばしてターン交代（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
    assert(!p2sp.isRested, "リフレッシュは行われて回復した")
}
{
    // 4c: endStepLock（BS10-108 ルナティックシール：attackStep）→ 入れ替わりターンではドロー後アタックを飛ばしてメインへ
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "start" })
    s.swappedStepsPid = "p2"
    s.endStepLocks.push({ pid: "p1", cardId: LUNATIC, remaining: 2, locks: ["attackStep"] })
    runTurnStart(s)
    assert(s.phase === "main" && s.turnPlayer === "p2", `ルナティックシール中はアタックを飛ばしてメインへ（phase=${s.phase}）`)
}
{
    // 4d: endAttackStepAfterBattle（BS01-144 サイレントウォール）→ アタックステップだけ終わりメインへ
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "attack" })
    s.swappedStepsPid = "p2"
    const p2sp = addSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [SILENT_WALL]
    s.players.p1.reserve = 6
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2sp.instanceId }) === null, "アタック")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "サイレントウォール")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフ減少→バトル終了")
    assert(s.turnPlayer === "p2" && s.phase === "main", `サイレントウォールでアタックのみ終了しメインへ（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
}
{
    // 4e: forceEndMainStep → 入れ替わりターンのメイン強制終了でリフレッシュ→エンド→ターン交代
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "main" })
    s.swappedStepsPid = "p2"
    const p2sp = addSpirit(s, "p2", VANILLA, 2, { rested: true })
    // 光導く巨塔（BS13-067 Lv2：相手がメインステップでドローしたとき相手のメインステップを終了する）を p1 に置く
    addSpirit(s, "p1", VANILLA, 2)
    s.players.p1.field.nexuses.push(createInstance("BS13-067", 1, 2))
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [DOUBLE_DRAW]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインでダブルドロー使用→光導く巨塔でメイン強制終了")
    assert(s.turnPlayer === "p1", `メイン強制終了後にリフレッシュ→エンド→ターン交代（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
    assert(!p2sp.isRested, "リフレッシュが行われて回復した")
}
{
    // 4f: usableAtOpponentMainEnd（BS15-079 挑発）→ 入れ替わりターンのメイン終了時に使用されてもリフレッシュ→エンドへ
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "main" })
    s.swappedStepsPid = "p2"
    addSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [PROVOCATION]
    s.players.p1.reserve = 6
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "メイン終了（挑発が自動使用されてもアタックへは行かない）")
    assert(s.turnPlayer === "p1", `挑発使用後もリフレッシュ→エンド→ターン交代（turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
    assert(s.players.p1.trashCards.includes(PROVOCATION), "挑発は実際に使用された")
}
{
    // 4g: extraStepAfterAttackStep（BS15-X04 で「メインステップ」選択）→ メインステップが2回続く
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "attack", interactive: true })
    s.swappedStepsPid = "p2"
    addSpirit(s, "p2", BS15_X04, 4) // Lv2 以上
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "アタック終了→BS15-X04のステップ選択")
    assert(s.pendingChoice !== null && s.pendingChoice.options!.includes("メインステップ"), "ステップ選択が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "メインステップ" }) === null, "メインステップを選択")
    assert(s.turnPlayer === "p2" && s.phase === "main" && s.extraMainStep === true, "1回目（追加）のメインステップに入る")
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "追加メイン終了→本来のメインへ")
    assert(s.turnPlayer === "p2" && s.phase === "main" && s.extraMainStep === undefined, "2回目（本来）のメインステップに入る")
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "本来のメイン終了→リフレッシュ→エンド→ターン交代")
    assert(s.turnPlayer === "p1", "ターン交代完了")
}
{
    // 4h: extraTurnSteps（GX08）(a) メイン（アタック後）で使っても何も起きない / (b) アタックで使えばコア→ドロー→リフレッシュ→メイン→アタックの順のあと本来のメインへ
    const s1 = mkState({ turn: 4, turnPlayer: "p2", phase: "main" })
    s1.swappedStepsPid = "p2"
    s1.extraTurnStepsPending = true
    assert(handleAction(s1, "p2", { type: "endTurn" }) === null, "メイン終了")
    assert(s1.turnPlayer === "p1" && s1.extraTurnStepsPending === undefined, "GX08(a)：メイン後にアタックが無いので何も起きずターン交代")

    const s2 = mkState({ turn: 4, turnPlayer: "p2", phase: "attack" })
    s2.swappedStepsPid = "p2"
    const p2sp = addSpirit(s2, "p2", VANILLA, 2, { rested: true })
    s2.extraTurnStepsPending = true
    const handBefore = s2.players.p2.hand.length
    const resBefore = s2.players.p2.reserve
    assert(handleAction(s2, "p2", { type: "endTurn" }) === null, "アタック1終了→GX08のコア→ドロー→リフレッシュ→追加メインへ")
    assert(s2.turnPlayer === "p2" && s2.phase === "main" && s2.gx08ExtraMain === true, "GX08 の追加メインに到着")
    assert(s2.players.p2.reserve === resBefore + 1, "GX08 でコアステップ実行")
    assert(s2.players.p2.hand.length === handBefore + 1, "GX08 でドローステップ実行")
    assert(!p2sp.isRested, "GX08 でリフレッシュステップ実行")
    assert(nextStep(s2) === "attack", "GX08 の追加メインの次は追加アタック")
    assert(handleAction(s2, "p2", { type: "nextPhase" }) === null, "追加アタックへ")
    assert(s2.phase === "attack" && s2.gx08ExtraMain === undefined, "追加アタックに入る")
    assert(handleAction(s2, "p2", { type: "endTurn" }) === null, "追加アタック終了→本来のメインへ")
    assert(s2.turnPlayer === "p2" && s2.phase === "main" && nextStep(s2) === "refresh", "本来のメインへ戻る")
    assert(handleAction(s2, "p2", { type: "endTurn" }) === null, "本来のメイン終了→リフレッシュ→エンド→ターン交代")
    assert(s2.turnPlayer === "p1", "ターン交代")
}
{
    // 4i: extraAttackStep（BS10-008 等）→ エンド後にアタック→エンドのみ（メイン・リフレッシュを挟まない）
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "main" })
    s.swappedStepsPid = "p2"
    s.extraAttackStepPending = true
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "メイン→リフレッシュ→エンド→追加アタックへ")
    assert(s.turnPlayer === "p2" && s.phase === "attack" && s.inExtraAttackStep === true, "追加アタックステップに入る")
    assert(nextStep(s) === "end", "追加アタックの次はメインではなくエンド")
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "追加アタック終了→そのままエンド→ターン交代")
    assert(s.turnPlayer === "p1" && s.inExtraAttackStep === undefined, "メイン・リフレッシュを挟まずターン交代")
}
{
    // 4j: endTurn（BS37-X06）→ 入れ替わりターンのアタックステップで即ターン終了
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "attack" })
    s.swappedStepsPid = "p2"
    const p2sp = addSpirit(s, "p2", VANILLA, 2, { rested: true })
    s.endTurnPending = true
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2sp.instanceId }) !== null, "疲労中なので攻撃不可（代わりに pass 以外の通常経路で確認）")
    // 未疲労スピリットでバトル終了時に endTurnPending が発火するケースを確認
    const s2 = mkState({ turn: 4, turnPlayer: "p2", phase: "attack" })
    s2.swappedStepsPid = "p2"
    const atk = addSpirit(s2, "p2", VANILLA, 2)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    s2.endTurnPending = true
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス1で endTurnPending が発火し即ターン終了")
    assert(s2.turnPlayer === "p1", "メイン・リフレッシュ・エンドを飛ばして p1 のターンへ")
    assert(atk.isRested, "リフレッシュは行われず疲労のまま")
}
{
    // 4k: restartGame（PB13-05）→ swappedStepsPid が null に戻る
    const s = mkState({ turn: 4, turnPlayer: "p2", phase: "main" })
    s.swappedStepsPid = "p2"
    restartGame(s)
    assert(s.swappedStepsPid === null, "restartGame で swappedStepsPid は null に戻る")
}
{
    // 4l: 先攻1ターン目に入れ替わり状態でもアタックは飛ばす（start → draw → main → refresh → end）
    const s = mkState({ turn: 1, turnPlayer: "p1", phase: "start" })
    s.swappedStepsPid = "p1"
    engineRunTurnStart(s)
    assert(s.phase === "main" && s.turnPlayer === "p1", `先攻1ターン目はアタックを飛ばしてメインへ（phase=${s.phase}, turnPlayer=${s.turnPlayer}）`)
    assert(nextStep(s) === "refresh", `次はリフレッシュ（next=${nextStep(s)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1933）")
