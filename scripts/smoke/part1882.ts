// smoke パート1882（煌臨編 段1 最後の4枚のうち BS40-CP01〜CP03。docs/design/KOURIN.md §6）
// 【煌封印】（F5）・条件の無視（F6）・【輝石奥義・天】（F10）・期間つき制限（F11）・
// 効果で破壊されない（F17）を確認する。XX02 は part1883
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canKourinOnto } from "../../shared/rules/kourin"
import { summonDenial } from "../../server/src/logic/summonGate"
import { setBurstDenial } from "../../shared/rules/setBurst"
import { timedPlayerRules } from "../../shared/rules/constraints"
import type { EffectDef, KourinMode } from "../../server/src/type"

const CP01 = "BS40-CP01" // 輝石十二晶 七月帝ジュライア（赤・コスト6）
const CP02 = "BS40-CP02" // 輝石十二晶 五月王ロビン（緑・コスト6）
const CP03 = "BS40-CP03" // 輝石十二晶 六月女神ユノー（白・コスト6）
const ANGEL = "BS40-053" // 煌天使レジエル（黄・《煌臨：黄＆コスト3以上》）
const RED = "BS01-002" // ロクケラトプス（赤・コスト1・赤シンボル）
const GREEN = "BS01-050" // ビートビートル（緑・コスト0・緑シンボル）
const WHITE = "BS01-074" // バーサーカー・ガン（白・コスト1・白シンボル）
const BLUE = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・青シンボル）
const COST4 = "BS01-012" // トライソードン（赤・コスト4）
const HOST5 = "BS10-028" // マタンゴル（緑・コスト5・バニラ）
const BRAVE4 = "BS10-065" // ヘッジボルグ（ブレイヴ・コスト4）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（究極シンボル）
const FUUIN_WITNESS = "BS38-039" // 壬の道化ジャグリンガリアン（自分が《封印》したとき相手1体を手札へ）
const BURST_CARD = "PX16-01" // 古の神皇 豹のブライガン（バースト持ち）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP01).name === "輝石十二晶 七月帝ジュライア" && getCard(CP01).colors[0] === "red" && getCard(CP01).cost === 6, "CP01")
    assert(getCard(CP02).name === "輝石十二晶 五月王ロビン" && getCard(CP02).colors[0] === "green" && getCard(CP02).cost === 6, "CP02")
    assert(getCard(CP03).name === "輝石十二晶 六月女神ユノー" && getCard(CP03).colors[0] === "white" && getCard(CP03).cost === 6, "CP03")
    assert(getCard(ANGEL).name === "煌天使レジエル" && getCard(ANGEL).colors[0] === "yellow", "ANGEL")
    assert(getCard(RED).symbol[0] === "red" && getCard(GREEN).symbol[0] === "green" && getCard(WHITE).symbol[0] === "white" && getCard(BLUE).symbol[0] === "blue", "シンボル")
    assert(getCard(COST4).cost === 4 && getCard(HOST5).cost === 5 && getCard(BRAVE4).type === "brave" && getCard(BRAVE4).cost === 4, "コスト")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).symbol[0] === "ultimate", "ULT")
    assert(getCard(FUUIN_WITNESS).name === "壬の道化ジャグリンガリアン", "証人")
    assert(getCard(BURST_CARD).effects.some((e) => e.kind === "burst"), "バースト持ち")
    for (const id of [CP01, CP02, CP03]) {
        const kinds = getCard(id).effects.map((e) => e.kind)
        assert(kinds.join(",") === "kourinSoulToLife,immunityGrant,kourinOntoGrant,triggered", `${id} のエントリ構成`)
    }
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// アタック宣言→相手パスでフラッシュタイミングを開く（《煌臨》はフラッシュで使う）
function openFlash(s: GameState, attackerPid: PlayerId, attacker: ReturnType<typeof createInstance>): void {
    assert(handleAction(s, attackerPid, { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    const other: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    assert(handleAction(s, other, { type: "pass" }) === null, "相手がパスして優先権が戻る")
}

const AS_PRINTED: KourinMode = { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" }

console.log("=== 1. 【煌封印】リザーブの[ソウルコア]をライフに置いて重ねる（Q992） ===")
{
    const s = game("koufuuin-reserve", true)
    const cp01 = put(s, "p1", CP01, 4)
    put(s, "p1", FUUIN_WITNESS, 3)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    const opp = put(s, "p2", RED, 1)
    s.players.p1.hand = [ANGEL]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) === null, "煌臨を宣言")
    assert(s.pendingChoice?.kind === "option", "置き先を聞かれる")
    assert(s.pendingChoice?.options?.join("/") === "トラッシュに置く/ライフに置く", "選択肢はトラッシュ／ライフ")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "ライフを選ぶ")
    // 「《封印》したとき」の証人が相手1体を手札へ戻す選択を出す
    if (s.pendingChoice) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "証人の対象を選ぶ")
    }
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life", "[ソウルコア]はライフにある")
    assert(s.players.p1.life === 6, "ライフが1増えた")
    assert(cp01.cardId === ANGEL && cp01.kourinOrigins?.[0] === CP01, "重なった")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "「《封印》したとき」が起きた（相手が手札へ）")
    assert(s.players.p2.hand.includes(RED), "相手のスピリットは手札にある")
}

console.log("=== 2. 【煌封印】フィールドの[ソウルコア]をライフに置いて重ねる ===")
{
    const s = game("koufuuin-field", true)
    const cp01 = put(s, "p1", CP01, 4)
    s.players.p1.soulCore = { zone: "instance", instanceId: cp01.instanceId }
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.hand = [ANGEL]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) === null, "煌臨を宣言")
    assert(s.pendingChoice?.kind === "option", "置き先を聞かれる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "ライフを選ぶ")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life" && s.players.p1.life === 6, "ライフに置いてライフ+1")
    assert(cp01.cardId === ANGEL, "重なった（重ねる前に消滅しない）")
}

console.log("=== 3. 【煌封印】トラッシュを選ぶと通常どおり ===")
{
    const s = game("koufuuin-trash", true)
    const cp01 = put(s, "p1", CP01, 4)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.hand = [ANGEL]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) === null, "煌臨を宣言")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "トラッシュに置く" }) === null, "トラッシュを選ぶ")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "trash" && s.players.p1.life === 5, "トラッシュへ置いてライフは増えない")
    assert(cp01.cardId === ANGEL, "重なった")
}

console.log("=== 4. 【煌封印】すでにライフにあるときは聞かれずトラッシュへ（Q6466） ===")
{
    const s = game("koufuuin-in-life", true)
    const cp01 = put(s, "p1", CP01, 4)
    s.players.p1.soulCore = { zone: "life" }
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.hand = [ANGEL]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) === null, "煌臨できる")
    assert(s.pendingChoice === null, "置き先は聞かれない")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "trash", "通常どおりトラッシュへ払った")
    assert(cp01.cardId === ANGEL, "重なった")
}

console.log("=== 5. 【煌封印】トラッシュにあるときは重ねられない ===")
{
    const s = game("koufuuin-in-trash", true)
    const cp01 = put(s, "p1", CP01, 4)
    s.players.p1.soulCore = { zone: "trash" }
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.hand = [ANGEL]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) !== null, "煌臨できない")
    assert(s.players.p1.hand.includes(ANGEL), "手札に残る")
}

console.log("=== 6. 【煌封印】相手のアタックステップでは聞かれない ===")
{
    const s = game("koufuuin-opp-step", true)
    const cp01 = put(s, "p1", CP01, 4)
    s.turnPlayer = "p2"
    // 相手のアタック宣言直後のフラッシュは自分に優先権がある
    const oppAttacker = put(s, "p2", RED, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAttacker.instanceId }) === null, "相手がアタック")
    s.players.p1.hand = [ANGEL]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) === null, "通常の煌臨はできる")
    assert(s.pendingChoice === null, "置き先は聞かれない")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "trash" && s.players.p1.life === 5, "トラッシュへ払った")
    assert(cp01.cardId === ANGEL, "重なった")
}

console.log("=== 7. 条件の無視：コスト・色の合わないカードも重ねられる（F6） ===")
{
    const s = game("ignore-condition")
    const cp01 = put(s, "p1", CP01, 4) // 赤・コスト6。ANGEL は黄＆コスト3以上
    const angel = getCard(ANGEL).effects.find((e): e is Extract<EffectDef, { kind: "kourin" }> => e.kind === "kourin")!
    assert(canKourinOnto(s, "p1", ANGEL, angel, AS_PRINTED, cp01), "条件を無視して重ねられる")
    // 「自分のアルティメットに」と印刷されたカードは、条件無視でもスピリットに重ねられない（Q6463）
    const ontoUltimate = { ...angel, onto: "ultimate" as const }
    assert(!canKourinOnto(s, "p1", ANGEL, ontoUltimate, AS_PRINTED, cp01), "アルティメット専用は重ねられない")
    // 条件無視の無い通常のスピリットには重ねられない
    const plain = put(s, "p1", HOST5, 3)
    assert(!canKourinOnto(s, "p1", ANGEL, angel, AS_PRINTED, plain), "通常のスピリットには条件が要る")
}

console.log("=== 8. 効果で破壊されない：自他どちらの効果でも不可（F17） ===")
{
    const s = game("destroy-immunity")
    const cp01 = put(s, "p1", CP01, 4)
    const ownSource = put(s, "p1", HOST5, 3)
    const oppSource = put(s, "p2", HOST5, 3)
    resolveAction(s, "p2", oppSource, { type: "destroy", count: 1, filter: { color: "red" } } as never)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp01.instanceId), "相手の効果で破壊されない")
    resolveAction(s, "p1", ownSource, { type: "destroy", count: 1, side: "own", filter: { color: "red" } } as never)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp01.instanceId), "自分の効果でも破壊されない")
}
{
    // BP比較の破壊では破壊される
    const s = game("destroy-by-bp")
    const cp01 = put(s, "p1", CP01, 1) // Lv1 BP5000
    const attacker = put(s, "p2", HOST5, 3)
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    assert(declareBlock(s, "p1", cp01.instanceId) === null, "CP01でブロック")
    let guard = 0
    while (s.battle && guard++ < 10) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === cp01.instanceId), "BP比較で破壊された")
}

console.log("=== 9. 【輝石奥義・天】CP01：赤シンボルのみ3つ以上で働き、期間が切れる ===")
{
    const s = game("cp01-ougi")
    const cp01 = put(s, "p1", CP01, 4)
    put(s, "p1", RED, 1)
    put(s, "p1", RED, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp01.instanceId }) === null, "CP01でアタック")
    assert(
        timedPlayerRules(s, "p2").some((r) => r.type === "cantSummonByCostForPid"),
        "相手に召喚制限の記録が付いた",
    )
    assert(takeLifeAndResolve(s, "p2") === null, "相手がライフで受ける")
    endTurn(s)
    // 相手のターン：手札のコスト4以下は召喚できず、コスト5はできる
    s.phase = "main"
    s.players.p2.hand = [COST4, HOST5, BRAVE4]
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) !== null, "コスト4のスピリットは召喚できない")
    // 「手札の」なので、トラッシュ・バースト・デッキからの召喚は止めない
    for (const from of ["trash", "burst", "deck"] as const) {
        assert(summonDenial(s, { pid: "p2", cardId: COST4, from, cause: "effect" }) === null, `${from} からのコスト4は召喚できる`)
    }
    assert(summonDenial(s, { pid: "p2", cardId: COST4, from: "hand", cause: "effect" }) !== null, "効果でも、手札のコスト4は召喚できない")
    assert(handleAction(s, "p2", { type: "summon", handIndex: 2 }) !== null, "コスト4のブレイヴは召喚できない")
    assert(handleAction(s, "p2", { type: "summon", handIndex: 1 }) === null, "コスト5は召喚できる")
    endTurn(s)
    // 次の自分のターンには消えている
    assert(!timedPlayerRules(s, "p2").some((r) => r.type === "cantSummonByCostForPid"), "記録が消えた")
}

console.log("=== 10. 【輝石奥義・天】条件を1つ外すと働かない ===")
for (const [label, setup] of [
    ["シンボル2つ", (s: GameState) => { put(s, "p1", RED, 1) }],
    ["他色シンボルあり", (s: GameState) => { put(s, "p1", RED, 1); put(s, "p1", RED, 1); put(s, "p1", BLUE, 1) }],
    ["究極シンボルあり", (s: GameState) => { put(s, "p1", RED, 1); put(s, "p1", RED, 1); put(s, "p1", ULT, 1) }],
    ["別色扱いのシンボルあり", (s: GameState) => {
        const a = put(s, "p1", RED, 1)
        put(s, "p1", RED, 1)
        // 赤としても青としても扱う（期間つきの色付与の記録）
        resolveAction(s, "p1", a, {
            type: "timedEffect", duration: "turn", side: "own", count: 1,
            content: [{ type: "color", color: "blue" }], filter: { color: "red" },
        } as never)
    }],
] as const) {
    const s = game(`cp01-ougi-ng-${label}`)
    const cp01 = put(s, "p1", CP01, 4)
    setup(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp01.instanceId }) === null, `${label}：アタック`)
    assert(
        !timedPlayerRules(s, "p2").some((r) => r.type === "cantSummonByCostForPid"),
        `${label}：働かない`,
    )
}

console.log("=== 11. 【輝石奥義・天】CP02：疲労させて相手が手札1枚を破棄 ===")
{
    const s = game("cp02-ougi")
    const cp02 = put(s, "p1", CP02, 3)
    put(s, "p1", GREEN, 1)
    put(s, "p1", GREEN, 1)
    const oppUlt = put(s, "p2", ULT, 3)
    s.players.p2.hand = [RED]
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp02.instanceId }) === null, "CP02でアタック")
    assert(oppUlt.isRested, "相手のアルティメットが疲労した")
    assert(s.players.p2.hand.length === 0 && s.players.p2.trashCards.includes(RED), "相手が手札1枚を破棄した")
}
{
    // 緑シンボル2つでは働かない
    const s = game("cp02-ougi-ng")
    const cp02 = put(s, "p1", CP02, 3)
    put(s, "p1", GREEN, 1)
    const oppUlt = put(s, "p2", ULT, 3)
    s.players.p2.hand = [RED]
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp02.instanceId }) === null, "CP02でアタック")
    assert(!oppUlt.isRested && s.players.p2.hand.length === 1, "働かない")
}

console.log("=== 12. 【輝石奥義・天】CP03：相手はバーストをセットできない（Q6482） ===")
{
    const s = game("cp03-ougi")
    const cp03 = put(s, "p1", CP03, 4)
    put(s, "p1", WHITE, 1)
    put(s, "p1", WHITE, 1)
    // セット済みのバーストはそのまま残る
    s.players.p2.burstSet = true
    s.players.p2.burst = BURST_CARD
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp03.instanceId }) === null, "CP03でアタック")
    assert(timedPlayerRules(s, "p2").some((r) => r.type === "noBurstSetForPid"), "相手にセット禁止の記録が付いた")
    assert(s.players.p2.burstSet && s.players.p2.burst === BURST_CARD, "セット済みのバーストはそのまま")
    assert(takeLifeAndResolve(s, "p2") === null, "相手がライフで受ける")
    endTurn(s)
    s.phase = "main"
    s.players.p2.hand = [BURST_CARD]
    assert(setBurstDenial(s, "p2", 0) !== null, "新たにセットできない（判定）")
    assert(handleAction(s, "p2", { type: "setBurst", handIndex: 0 }) !== null, "新たにセットできない（操作）")
    endTurn(s)
    assert(!timedPlayerRules(s, "p2").some((r) => r.type === "noBurstSetForPid"), "次の自分のターンには消えている")
}

console.log("=== 13. CP02・CP03 でも【煌封印】と条件の無視が働く ===")
for (const [label, cardId, cores] of [["CP02", CP02, 3], ["CP03", CP03, 4]] as const) {
    const s = game(`koufuuin-${label}`, true)
    const host = put(s, "p1", cardId, cores)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.hand = [ANGEL] // 黄＆コスト3以上：条件を無視して重ねられる
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, `${label}へ煌臨`)
    assert(s.pendingChoice?.kind === "option", `${label}：置き先を聞かれる`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, `${label}：ライフを選ぶ`)
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life" && s.players.p1.life === 6, `${label}：ライフに置いてライフ+1`)
    assert(host.cardId === ANGEL && host.kourinOrigins?.[0] === cardId, `${label}：重なった`)
}

console.log("すべてのチェックに合格しました 🎉（part1882）")
