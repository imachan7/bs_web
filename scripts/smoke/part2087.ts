// smoke パート2087（#2245：アタック中に煌臨したスピリットの『アタック時』バトル終了時効果）
// 『このスピリットのアタック時』でバトル終了時など別のタイミングに発揮する効果は、
// アタック宣言のあとに《煌臨》しても発揮する（公式Q&A《煌臨》編 Q38、CONFIRMED_RULES の③）。
// 予約（atBattleEnd）は宣言時の誘発でしか作られなかったため、バトル終了時の段で
// いまの参加者から集め直す。瞬間的な『アタック時』効果（BS46-X01-e3）は発揮しない。
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ZLEON = "BS46-X01" // 雷神獣皇サンダー・Z・レオン（赤・スピリット・コスト8）
const ZBOAR = "BS46-009" // サンダー・Z・ボアー（赤・コスト5・系統：皇獣）
const MUGENDRAMON = "CB02-035" // ムゲンドラモン（白・コスト8・『ブロック時』バトル終了時）
const SKULLSATAMON = "CB05-014" // スカルサタモン（紫・コスト5・系統：完全体）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZLEON).name === "雷神獣皇サンダー・Z・レオン" && getCard(ZLEON).type === "spirit", "ZLEONは雷神獣皇サンダー・Z・レオン")
    assert(getCard(ZBOAR).name === "サンダー・Z・ボアー" && getCard(ZBOAR).cost === 5, "ZBOARはコスト5のサンダー・Z・ボアー")
    assert(getCard(MUGENDRAMON).name === "ムゲンドラモン" && getCard(MUGENDRAMON).type === "spirit", "MUGENDRAMONはムゲンドラモン")
    assert(getCard(SKULLSATAMON).name === "スカルサタモン" && getCard(SKULLSATAMON).cost === 5, "SKULLSATAMONはコスト5のスカルサタモン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    const e2 = getCard(ZLEON).effects.find((e) => e.id === "BS46-X01-e2")
    assert(e2?.kind === "triggered" && e2.trigger === "onAttack" && e2.action.type === "atBattleEnd", "BS46-X01-e2はonAttack＋atBattleEndの予約型")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA]: 10 }, p2: { [VANILLA]: 10 } })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    enableSoulCore(s)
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

// 選択待ち・フラッシュ・ライフ受けを最後まで進める。任意確認は断り、
// 支払い確認と対象選択は先頭で答える。支払い確認が出た回数を返す
function drive(s: GameState): number {
    let payPrompts = 0
    for (let i = 0; i < 40; i++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            let act: Parameters<typeof handleAction>[2]
            if (pc.kind === "option" && pc.optional && pc.confirm && pc.prompt.includes("コストを支払って")) {
                payPrompts++
                act = { type: "resolveChoice", option: pc.options![0]! }
            } else if (pc.kind === "option" && pc.optional && pc.confirm) {
                act = { type: "resolveChoice" }
            } else if (pc.candidates?.length) {
                const c = pc.candidates[0] as { instanceId?: string } | string
                act = { type: "resolveChoice", instanceId: typeof c === "string" ? c : c.instanceId! }
            } else if (pc.options?.length) {
                act = { type: "resolveChoice", option: pc.options[0]! }
            } else {
                act = { type: "resolveChoice" }
            }
            const err = handleAction(s, pc.pid, act)
            assert(err === null, `選択への応答が通る（${pc.prompt}）: ${err}`)
        } else if (s.battle && s.isFlashTiming) {
            const err = handleAction(s, s.priorityPlayer, { type: "pass" })
            assert(err === null, `フラッシュのパスが通る: ${err}`)
        } else if (s.battle) {
            const err = handleAction(s, "p2", { type: "takeLife" })
            assert(err === null, `ライフ受けが通る: ${err}`)
        } else {
            break
        }
    }
    return payPrompts
}

console.log("=== 1. 報告場面: アタック中のスピリットにZレオンを煌臨し、バトル終了時に回復する ===")
{
    const s = game("mid-kourin")
    const atk = put(s, "p1", ZBOAR, 3)
    s.players.p1.hand = [ZLEON, ZBOAR]
    s.players.p2.life = 3 // e3（ライフ3以下でライフを減らす）が発揮すれば余分に減る
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "サンダー・Z・ボアーでアタックできる")
    // アタック時効果（任意のドロー）は断る
    if (s.pendingChoice) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice" })
    assert(s.battle?.attackerInstanceId === atk.instanceId && s.isFlashTiming, "前提: フラッシュタイミングでバトル中")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側がパスできる")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: atk.instanceId }) === null,
        "アタック中のスピリットにZレオンを煌臨できる",
    )
    assert(atk.cardId === ZLEON && (atk.kourinOrigins ?? []).includes(ZBOAR), "前提: アタッカーのカードがZレオンに変わっている")
    const payPrompts = drive(s)
    assert(payPrompts === 1, `バトル終了時の支払い確認が1回出る（実際 ${payPrompts} 回）`)
    assert(!s.battle, "バトルが終わっている")
    assert((atk.kourinOrigins ?? []).length === 2 && s.players.p1.hand.length === 0, "手札の皇獣が煌臨元に追加されている")
    assert(!atk.isRested, "Zレオンが回復している")
    assert(s.players.p2.life === 2, `瞬間的な『アタック時』効果（e3）は発揮せず、ライフは1だけ減る（実際 ${s.players.p2.life}）`)
}

console.log("=== 2. 対照: Zレオン自身がアタックした場合は1回だけ発揮する ===")
{
    const s = game("normal-attack")
    const atk = put(s, "p1", ZLEON, 3)
    atk.kourinOrigins = [ZBOAR]
    s.players.p1.hand = [ZBOAR]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "Zレオンでアタックできる")
    const payPrompts = drive(s)
    assert(payPrompts === 1, `支払い確認は二重に出ない（実際 ${payPrompts} 回）`)
    assert((atk.kourinOrigins ?? []).length === 2 && !atk.isRested, "手札の皇獣を追加して回復している")
}

console.log("=== 3. ブロッカー側: ブロック宣言のあとに煌臨したムゲンドラモンの『ブロック時』バトル終了時効果 ===")
{
    const s = game("mid-block")
    const atk = put(s, "p1", VANILLA, 1)
    const blk = put(s, "p2", SKULLSATAMON, 2)
    s.players.p2.hand = [MUGENDRAMON]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "バニラでアタックできる")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側がパスできる")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "アタック側がパスできる")
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "スカルサタモンでブロックできる")
    assert(s.battle?.blockerInstanceId === blk.instanceId && s.isFlashTiming, "前提: ブロック成立後のフラッシュ")
    // フラッシュの優先権が防御側に来るまでパスする
    for (let i = 0; i < 4 && s.priorityPlayer !== "p2" && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
    assert(s.priorityPlayer === "p2", "前提: 防御側に優先権がある")
    assert(
        handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: blk.instanceId }) === null,
        "ブロッカーにムゲンドラモンを煌臨できる",
    )
    assert(blk.cardId === MUGENDRAMON, "前提: ブロッカーのカードがムゲンドラモンに変わっている")
    drive(s)
    assert(!s.battle, "バトルが終わっている")
    assert(
        s.log.some((l) => l.includes("ムゲンドラモン") && l.includes("このバトルの終了時に効果を発揮する")),
        "『ブロック時』バトル終了時効果が集め直されて発揮している",
    )
}
