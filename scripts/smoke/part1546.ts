// smoke パート1546（#1476：ブレイヴ召喚の全経路で合体先を選べる。バースト召喚は以前
// 候補の先頭へ自動合体する簡略化で、スピリット状態も先頭以外の合体先も選べなかった。
// 共通ゲート braveCombineChoice を召喚の入口に置き、既に聞く経路では二重に聞かない。BRAVE.md §12.6）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeMissedBraveHostAsks,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MIKAZUKI = "BSC21-010" // 雷命刀ミカヅキ（ブレイヴ・コスト6・合体条件コスト5以上・Sバースト）
const GOMA = "BS34-055" // 降魔明王（スピリット・コスト5・Lv2起導）
const COST5 = "BS01-019" // ジュラシックル（赤・コスト5）
const COST6 = "BS01-020" // 翼刃竜スティラノドン（赤・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MIKAZUKI).name === "雷命刀ミカヅキ" && getCard(MIKAZUKI).type === "brave", "MIKAZUKIはブレイヴ")
    assert(getCard(GOMA).name === "降魔明王" && getCard(GOMA).type === "spirit" && getCard(GOMA).cost === 5, "GOMAはコスト5スピリット")
    assert(getCard(COST5).cost === 5 && getCard(COST6).cost === 6 && getCard(VANILLA).cost === 1, "合体先候補のコスト")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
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

// バースト召喚だけを直接解決する（発動経路によらない部分）
function burstSummon(s: GameState): void {
    s.players.p1.burst = MIKAZUKI
    s.players.p1.burstSet = true
    resolveAction(s, "p1", null, { type: "summon", from: "burst" }, undefined, undefined, undefined, undefined, undefined, MIKAZUKI)
}

function mikazuki(s: GameState) {
    return (
        s.players.p1.field.combinedBraves.find((i) => i.cardId === MIKAZUKI) ??
        s.players.p1.field.spirits.find((i) => i.cardId === MIKAZUKI)
    )
}

console.log("=== 1. 候補複数：2番目の合体先を選べる ===")
{
    const s = game("1476-second-host")
    const first = put(s, "p1", COST5)
    const second = put(s, "p1", COST6)
    burstSummon(s)
    assert(s.pendingChoice?.kind === "target", "合体先の選択待ちが出る")
    assert(
        s.pendingChoice!.candidates.includes(first.instanceId) && s.pendingChoice!.candidates.includes(second.instanceId),
        "候補に両方が入っている",
    )
    const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: second.instanceId })
    assert(err === null, `2番目を選べる: ${err}`)
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert(mikazuki(s) !== undefined && s.players.p1.field.combinedBraves.includes(mikazuki(s)!), "合体して召喚された")
    assert(second.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "2番目に合体している")
    assert(first.braveRefs === undefined || first.braveRefs.length === 0, "先頭には合体していない")
    assert(s.pendingChoice === null, "選択待ちが解消した")
}

console.log("=== 2. 選ばない：スピリット状態で召喚される ===")
{
    const s = game("1476-spirit-state")
    put(s, "p1", COST5)
    const reserveBefore = s.players.p1.reserve
    burstSummon(s)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional, "選ばないこともできる選択待ち")
    const err = handleAction(s, "p1", { type: "resolveChoice" })
    assert(err === null, `選ばずに進める: ${err}`)
    // 置くコア数の選択が出たら最小で答える
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        const e =
            pc.kind === "option"
                ? handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                : handleAction(s, pc.pid, { type: "resolveChoice" })
        assert(e === null, `追加選択解決: ${e}`)
    }
    assert(mikazuki(s) !== undefined && s.players.p1.field.spirits.includes(mikazuki(s)!), "スピリット状態で場に出た")
    assert(mikazuki(s)!.cores >= 1, "維持コアが置かれている")
    assert(s.players.p1.reserve < reserveBefore, "維持コアをリザーブから払った")
}

console.log("=== 3. 候補1つでも聞く ===")
{
    const s = game("1476-one-host")
    const host = put(s, "p1", COST5)
    burstSummon(s)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 1, "候補1つでも選択待ちが出る")
    const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId })
    assert(err === null, `合体先を選べる: ${err}`)
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert(host.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "その1体に合体した")
}

console.log("=== 4. 候補0：聞かずにスピリット状態 ===")
{
    const s = game("1476-no-host")
    put(s, "p1", VANILLA) // コスト1は合体条件（コスト5以上）を満たさない
    burstSummon(s)
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        assert(!pc.prompt.includes("合体させる"), "合体先は聞かれない")
        const e =
            pc.kind === "option"
                ? handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                : handleAction(s, pc.pid, { type: "resolveChoice" })
        assert(e === null, `追加選択解決: ${e}`)
    }
    assert(mikazuki(s) !== undefined && s.players.p1.field.spirits.includes(mikazuki(s)!), "スピリット状態で召喚された")
}

console.log("=== 5. 非対話：従来どおり先頭へ自動合体 ===")
{
    const s = game("1476-non-interactive", false)
    const first = put(s, "p1", COST5)
    put(s, "p1", COST6)
    burstSummon(s)
    assert(s.pendingChoice === null, "選択待ちは出ない")
    assert(first.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "先頭に自動合体した")
}

console.log("=== 6. 起導経路：降魔明王のアタック時→ミカヅキで合体先を選べる ===")
{
    const s = game("1476-kido")
    const goma = put(s, "p1", GOMA, 3) // ソウルコアを置いた後もLv2（コア2）
    goma.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: goma.instanceId }
    const other = put(s, "p1", COST6)
    placeBurst(s, "p1", MIKAZUKI)
    refreshLevelAsOverrides(s)
    let err = handleAction(s, "p1", { type: "attack", instanceId: goma.instanceId })
    assert(err === null, `attack 成功: ${err}`)
    // 起導の発動確認に答える
    assert(s.pendingChoice !== null, "起導の確認が出る")
    err = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(err === null, `起導承認: ${err}`)
    // 合体先の選択が出る（降魔明王本人と、もう1体）
    assert(s.pendingChoice?.kind === "target", `合体先の選択待ちが出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(
        s.pendingChoice!.candidates.includes(goma.instanceId) && s.pendingChoice!.candidates.includes(other.instanceId),
        "候補に降魔明王ともう1体が入っている",
    )
    err = handleAction(s, "p1", { type: "resolveChoice", instanceId: other.instanceId })
    assert(err === null, `合体先を選べる: ${err}`)
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        const e =
            pc.kind === "option"
                ? handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                : handleAction(s, pc.pid, { type: "resolveChoice" })
        assert(e === null, `追加選択解決: ${e}`)
    }
    assert(other.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "選んだ相手に合体した")
    assert(goma.braveRefs === undefined || goma.braveRefs.length === 0, "降魔明王には合体していない")
}

console.log("=== 7. moveCards picks（トラッシュ）：入口のゲートで合体先を聞く ===")
{
    const s = game("1476-picks-trash")
    const first = put(s, "p1", COST5)
    const second = put(s, "p1", COST6)
    s.players.p1.trashCards = [MIKAZUKI]
    resolveAction(s, "p1", null, {
        type: "moveCards",
        from: "trash",
        dest: "summon",
        pay: "free",
        count: 1,
        picks: [{ cardType: "brave" }],
    })
    assert(s.pendingChoice?.kind === "target", `合体先の選択待ちが出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`)
    const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: second.instanceId })
    assert(err === null, `合体先を選べる: ${err}`)
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert(second.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "選んだ相手に合体した")
    assert(first.braveRefs === undefined || first.braveRefs.length === 0, "先頭には合体していない")
}

console.log("=== 8. デッキから公開経由（revealApplyOne）：入口のゲートで合体先を聞く ===")
{
    const s = game("1476-reveal-deck")
    const first = put(s, "p1", COST5)
    const second = put(s, "p1", COST6)
    s.players.p1.deck = [MIKAZUKI, ...s.players.p1.deck]
    resolveAction(s, "p1", null, { type: "revealApplyOne", cardId: MIKAZUKI, srcPid: "p1", fromDeck: true, dest: "summon" })
    assert(s.pendingChoice?.kind === "target", `合体先の選択待ちが出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(s.players.p1.deck.includes(MIKAZUKI), "選択待ちの間カードはデッキに戻っている")
    const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: second.instanceId })
    assert(err === null, `合体先を選べる: ${err}`)
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert(second.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "選んだ相手に合体した")
    assert(first.braveRefs === undefined || first.braveRefs.length === 0, "先頭には合体していない")
    assert(!s.players.p1.deck.includes(MIKAZUKI), "召喚後にデッキへ残っていない")
}

console.log("=== 9. 両者オープン（openBothSummon）：ブレイヴなら合体先を聞く ===")
{
    const s = game("1476-open-both")
    const first = put(s, "p1", COST5)
    const second = put(s, "p1", COST6)
    s.players.p1.deck = [MIKAZUKI, ...s.players.p1.deck]
    s.players.p2.deck = [VANILLA, ...s.players.p2.deck]
    resolveAction(s, "p1", null, { type: "openBothSummon", pick: { cardType: "brave" } })
    // 自分の召喚確認に答える
    assert(s.pendingChoice?.kind === "option", `召喚確認が出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`)
    let err = handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    assert(err === null, `召喚確認: ${err}`)
    assert(s.pendingChoice?.kind === "target", `合体先の選択待ちが出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`)
    err = handleAction(s, "p1", { type: "resolveChoice", instanceId: second.instanceId })
    assert(err === null, `合体先を選べる: ${err}`)
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        const e =
            pc.kind === "option"
                ? handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                : handleAction(s, pc.pid, { type: "resolveChoice" })
        assert(e === null, `追加選択解決: ${e}`)
    }
    assert(second.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "選んだ相手に合体した")
    assert(first.braveRefs === undefined || first.braveRefs.length === 0, "先頭には合体していない")
}

console.log("=== 10. moveCards 手札：既に聞く経路で二重に聞かない ===")
{
    const s = game("1476-movecards-hand")
    put(s, "p1", COST5)
    put(s, "p1", COST6)
    s.players.p1.hand = [MIKAZUKI]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave" } })
    assert(s.pendingChoice?.kind === "target", "合体先の選択待ちが出る")
    let err = handleAction(s, "p1", { type: "resolveChoice" })
    assert(err === null, `選ばずに進める: ${err}`)
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        assert(!pc.prompt.includes("合体させる"), "合体先を二重に聞かない")
        const e =
            pc.kind === "option"
                ? handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                : handleAction(s, pc.pid, { type: "resolveChoice" })
        assert(e === null, `追加選択解決: ${e}`)
    }
    assert(mikazuki(s) !== undefined && s.players.p1.field.spirits.includes(mikazuki(s)!), "スピリット状態で召喚された")
}

console.log("=== 11. summon{from:hand,bravesOnly}：既に聞く経路で二重に聞かない ===")
{
    const s = game("1476-braves-only")
    put(s, "p1", COST5)
    const second = put(s, "p1", COST6)
    s.players.p1.hand = [MIKAZUKI]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", bravesOnly: true })
    assert(s.pendingChoice?.kind === "target", `合体先の選択待ちが出る（実際: ${s.pendingChoice?.prompt ?? "なし"}）`)
    const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: second.instanceId })
    assert(err === null, `合体先を選べる: ${err}`)
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        assert(!pc.prompt.includes("合体させる"), "合体先を二重に聞かない")
        const e =
            pc.kind === "option"
                ? handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
                : handleAction(s, pc.pid, { type: "resolveChoice" })
        assert(e === null, `追加選択解決: ${e}`)
    }
    assert(second.braveRefs?.some((r) => r.instanceId === mikazuki(s)!.instanceId) === true, "選んだ相手に合体した")
}

// 聞き漏れ検査（BS_DEBUG_CHECKS=1 のときだけ記録される）：全場面を通して、
// 合体先候補があるのに選択を通らず召喚されたブレイヴが無いこと
assert(takeMissedBraveHostAsks().length === 0, "合体先選択の聞き漏れが無い")

console.log("すべてのチェックに合格しました 🎉（part1546）")
