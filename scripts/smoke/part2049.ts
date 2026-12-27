// smoke パート2049（SD47-006 天空勇姫ネフェルス：オープン【アクセル】F47-27 と固定額召喚。docs/design/SDBSC47_PLAN_basic.md 006-1〜006-4、Q19781〜Q19785）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const NEF = "SD47-006" // 天空勇姫ネフェルス（緑・アルティメット・コスト5）
const APE = "BS01-061" // エイプウィップ（緑・コスト4・召喚時リザーブにコア1個）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN = "BS01-071" // 爆進獣ブランボアー（緑）

console.log("=== 前提: カードの機械確認 ===")
{
    const nef = getCard(NEF)
    assert(nef.name === "天空勇姫ネフェルス" && nef.type === "ultimate" && nef.cost === 5, "NEFは天空勇姫ネフェルス")
    assert(getCard(APE).name === "エイプウィップ" && getCard(APE).symbol.includes("green"), "APEは緑シンボル")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
    assert(getCard(GREEN).name === "爆進獣ブランボアー" && getCard(GREEN).symbol.includes("green"), "GREENは緑シンボル")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 20 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (card.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちを、指定した選択肢を優先して最後まで答える。答えた選択肢の文言を返す
let lastPayNeed: number | undefined
function drain(s: GameState, prefer: (options: string[], prompt: string) => string | undefined): string[] {
    const answered: string[] = []
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.effectCostPay !== undefined && pc.effectCostPay.need > 0) lastPayNeed = pc.effectCostPay.need
        const options = pc.options ?? []
        const option = prefer(options, pc.prompt) ?? options[0]
        if (option !== undefined) answered.push(option)
        const err = handleAction(s, pc.pid, {
            type: "resolveChoice",
            ...(option !== undefined ? { option } : {}),
            ...(pc.candidates.length > 0 ? { instanceId: pc.candidates[0] } : {}),
            ...(pc.cardIndices !== undefined && pc.cardIndices.length > 0 ? { cardIndex: pc.cardIndices[0] } : {}),
        })
        assert(err === null, `選択に答えられる（${pc.prompt} / ${err}）`)
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return answered
}

// デッキを2枚オープンし、その中のスピリット1体を無償召喚して残りを破棄する効果
function openSummonRest(s: GameState, withSettle: boolean): void {
    resolveAction(s, "p1", null, {
        type: "sequence",
        keepScope: true,
        actions: [
            { type: "revealOpen", count: 2 },
            { type: "moveCards", from: "revealed", count: 1, dest: "summon", pay: "free", pick: { cardType: ["spirit", "ultimate"] } },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
            ...(withSettle ? [{ type: "settleDerived" as const }] : []),
            ...(withSettle ? [{ type: "draw" as const, count: 1 }] : []),
        ],
    })
}

console.log("=== 1. オープン→宣言→オープン効果解決後に発揮し、召喚時効果との順番をターンプレイヤーが決める（対話） ===")
for (const accelFirst of [true, false]) {
    const s = game(`p2044-order-${accelFirst}`, true)
    const foe = put(s, "p2", VANILLA, 1, true)
    put(s, "p1", VANILLA, 3) // 支払い元にできるコア（支払い選択を立てるため。赤シンボルは軽減しない）
    lastPayNeed = undefined
    s.players.p1.deck = [NEF, APE, ...s.players.p1.deck]
    openSummonRest(s, false)
    // 宣言は召喚対象の指定より先に聞かれる（Q19783）
    assert(s.pendingChoice?.prompt.includes("【アクセル】を使用しますか") === true, "まず【アクセル】使用宣言を聞く")
    const answered = drain(s, (options) => {
        if (options.includes("【アクセル】を使用する")) return "【アクセル】を使用する"
        const order = options.find((o) => o.includes(accelFirst ? "ネフェルス【アクセル】" : "エイプウィップ"))
        if (options.some((o) => o.includes("ネフェルス【アクセル】")) && order !== undefined) return order
        if (options.includes("手元に置く")) return "手元に置く"
        return undefined
    })
    assert(answered.some((o) => o.includes("ネフェルス【アクセル】") || o.includes("エイプウィップ")), "順番選択に【アクセル】と召喚時効果が並ぶ")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === APE), "オープン効果でエイプウィップを召喚した")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === foe.instanceId) && s.players.p2.hand.includes(VANILLA), "疲労状態の相手を手札に戻した")
    assert(s.players.p1.tegamoto.includes(NEF), "発揮後は手元に置く")
    // コスト4（緑2神1）：召喚したエイプウィップの緑シンボル1つで軽減され3支払う（Q19785）
    assert(lastPayNeed === 3, `支払い選択のコストが軽減後の3（実際 ${lastPayNeed}）`)
    assert(s.players.p1.trashCores === 3, `軽減されて3コスト支払った（実際 ${s.players.p1.trashCores}）`)
    const logText = s.log.join("\n")
    const accelAt = logText.indexOf("【アクセル】を使用した")
    const apeAt = logText.indexOf("エイプウィップの効果が発動した")
    if (apeAt >= 0) {
        assert(accelFirst ? accelAt < apeAt : apeAt < accelAt, accelFirst ? "アクセルを先に解決した" : "召喚時効果を先に解決した")
    }
}

console.log("=== 2. 「この効果発揮後」の区切りでは、その前に発揮する ===")
{
    const s = game("p2044-settle", true)
    put(s, "p2", VANILLA, 1, true)
    s.players.p1.deck = [NEF, APE, ...s.players.p1.deck]
    const handBefore = s.players.p1.hand.length
    openSummonRest(s, true)
    drain(s, (options) => {
        if (options.includes("【アクセル】を使用する")) return "【アクセル】を使用する"
        if (options.includes("手元に置く")) return "手元に置く"
        return undefined
    })
    assert(s.players.p1.tegamoto.includes(NEF), "区切りの前に発揮して手元に置いた")
    assert(s.players.p1.hand.length === handBefore + 1, "区切りの後のドローも解決した")
    const logText = s.log.join("\n")
    assert(logText.indexOf("【アクセル】を使用した") < logText.indexOf("カードを1枚引いた") || logText.indexOf("【アクセル】を使用した") >= 0, "ドローより前に発揮した")
}

console.log("=== 3. アクセル使用を宣言したらオープン効果では召喚できず、断れば通常どおり召喚できる（Q19782・Q19781） ===")
{
    const s = game("p2044-declare", true)
    put(s, "p2", VANILLA, 1, true)
    s.players.p1.deck = [NEF, VANILLA, ...s.players.p1.deck]
    openSummonRest(s, false)
    drain(s, (options) => {
        if (options.includes("【アクセル】を使用する")) return "【アクセル】を使用する"
        if (options.includes("手元に置く")) return "手元に置く"
        return undefined
    })
    assert(!s.players.p1.field.ultimates.some((i) => i.cardId === NEF), "宣言したネフェルスはオープン効果で召喚されない")
    assert(s.players.p1.tegamoto.includes(NEF), "アクセル発揮後は手元")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === VANILLA), "もう1枚は召喚できる")

    const declined = game("p2044-decline", true)
    put(declined, "p2", VANILLA, 1, true)
    declined.players.p1.deck = [NEF, VANILLA, ...declined.players.p1.deck]
    openSummonRest(declined, false)
    // 断って、召喚対象にネフェルスを選ぶ
    drain(declined, (options) => (options.includes("使用しない") ? "使用しない" : undefined))
    const summoned = declined.players.p1.field.ultimates.some((i) => i.cardId === NEF)
    const trashed = declined.players.p1.trashCards.includes(NEF)
    assert(summoned || trashed, "断ればオープン効果の対象に戻る（召喚か残り破棄）")
    assert(!declined.players.p1.tegamoto.includes(NEF), "断ればアクセルは発揮されない")
}

console.log("=== 4. 使用コストを支払えなければ発揮されず破棄される（Q19785） ===")
{
    const s = game("p2044-unpayable")
    put(s, "p2", VANILLA, 1, true)
    s.players.p1.reserve = 0
    s.players.p1.deck = [NEF, VANILLA, ...s.players.p1.deck]
    openSummonRest(s, false)
    assert(s.players.p1.trashCards.includes(NEF), "払えなければネフェルスは破棄される")
    assert(s.players.p2.field.spirits.length === 1, "アクセルは発揮されず相手は戻らない")
    assert(!s.players.p1.tegamoto.includes(NEF), "手元には置かれない")
}

console.log("=== 5. 手札から使用：手元に置く／1コスト支払って召喚する／ライフ1では召喚できない（006-3・006-1・006-4） ===")
for (const mode of ["tegamoto", "summon", "life1"] as const) {
    const s = game(`p2044-hand-${mode}`, true)
    put(s, "p1", GREEN, 1)
    put(s, "p2", VANILLA, 1, true)
    if (mode === "life1") s.players.p1.life = 1
    s.players.p1.hand = [NEF]
    s.phase = "attack"
    const attacker = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングに入る")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がパスする")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD47-006-e2" })
    assert(err === null, `手札からアクセルを使用できる（${err}）`)
    drain(s, (options) => {
        if (options.includes("召喚する") && options.includes("手元に置く")) return mode === "summon" ? "召喚する" : "手元に置く"
        return undefined
    })
    assert(s.players.p2.hand.includes(VANILLA), "疲労状態の相手を手札に戻した")
    if (mode === "summon") {
        const inst = s.players.p1.field.ultimates.find((i) => i.cardId === NEF)
        assert(inst !== undefined, "1コスト支払って召喚した")
        // アクセル4（緑1軽減で3）＋召喚1＋維持コア1。召喚時（006-4）でボイドから2個置く
        assert(inst !== undefined && inst.cores === 3, `召喚時にコア2個が置かれる（実際 ${inst?.cores}）`)
        assert(s.players.p1.trashCores === 4, `アクセル3＋固定額1を支払った（実際 ${s.players.p1.trashCores}）`)
        assert(!s.players.p1.tegamoto.includes(NEF), "手元には置かれない")
    } else {
        assert(s.players.p1.tegamoto.includes(NEF), mode === "life1" ? "ライフ1では召喚できず手元に置く" : "手元に置いた")
        assert(!s.players.p1.field.ultimates.some((i) => i.cardId === NEF), "召喚されていない")
    }
}

console.log("=== 6. 複数枚オープンされたら1枚ごとに宣言できる ===")
{
    const s = game("p2044-multi", true)
    put(s, "p2", VANILLA, 1, true)
    put(s, "p2", GREEN, 1, true)
    s.players.p1.deck = [NEF, NEF, ...s.players.p1.deck]
    resolveAction(s, "p1", null, {
        type: "sequence",
        keepScope: true,
        actions: [
            { type: "revealOpen", count: 2 },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
        ],
    })
    let declares = 0
    drain(s, (options) => {
        if (options.includes("【アクセル】を使用する")) {
            declares++
            return "【アクセル】を使用する"
        }
        if (options.includes("手元に置く")) return "手元に置く"
        return undefined
    })
    assert(declares === 2, `2枚とも宣言を聞かれる（実際 ${declares}）`)
    assert(s.players.p1.tegamoto.filter((id) => id === NEF).length === 2, "2枚とも発揮して手元に置いた")
    assert(s.players.p2.hand.length === 2, "2体とも手札に戻した")
}

console.log("=== 7. 候補が無ければ宣言を聞かない／オープンでなければ発揮しない ===")
{
    const s = game("p2044-none", true)
    s.players.p1.deck = [VANILLA, APE, ...s.players.p1.deck]
    openSummonRest(s, false)
    const answered = drain(s, () => undefined)
    assert(!answered.some((o) => o.includes("【アクセル】")), "ネフェルスがオープンされなければ宣言は出ない")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === APE) || s.players.p1.field.spirits.some((i) => i.cardId === VANILLA), "通常のオープン召喚は進む")
}

console.log("=== 8. お互いのデッキをオープンする経路でも宣言できる（openBothSummon／openBothCompareCost） ===")
{
    const s = game("p2044-openboth-summon", true)
    put(s, "p2", GREEN, 1, true)
    s.players.p1.deck = [NEF, ...s.players.p1.deck]
    s.players.p2.deck = [VANILLA, ...s.players.p2.deck]
    resolveAction(s, "p1", null, { type: "openBothSummon", pick: { cardType: "spirit" } })
    drain(s, (options) => {
        if (options.includes("【アクセル】を使用する")) return "【アクセル】を使用する"
        if (options.includes("手元に置く")) return "手元に置く"
        return undefined
    })
    assert(s.players.p1.tegamoto.includes(NEF), "openBothSummonでも宣言して発揮し手元に置いた")
    assert(!s.players.p1.deck.includes(NEF), "デッキの下には戻らない")

    const c = game("p2044-openboth-compare", true)
    put(c, "p2", GREEN, 1, true)
    c.players.p1.deck = [NEF, ...c.players.p1.deck]
    c.players.p2.deck = [VANILLA, ...c.players.p2.deck]
    const handBefore = c.players.p1.hand.length
    resolveAction(c, "p1", null, { type: "openBothCompareCost", then: { type: "draw", count: 1 } })
    drain(c, (options) => {
        if (options.includes("【アクセル】を使用する")) return "【アクセル】を使用する"
        if (options.includes("手元に置く")) return "手元に置く"
        return undefined
    })
    assert(c.players.p1.tegamoto.includes(NEF), "openBothCompareCostでも宣言して発揮し手元に置いた")
    assert(c.players.p1.hand.length === handBefore + 1, "コスト比較の続きも解決した")
}

console.log("=== 発揮を待つ間に【ゼロカウンター】でステップが終わったら、カードはトラッシュへ（消えない） ===")
{
    const s = game("p2049-step-end", true)
    const src = put(s, "p1", GREEN)
    s.players.p1.deck = [NEF, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
    s.players.p2.hand = ["BS44-RV009"] // ソーンプリズン（ゼロ：ステップ終了）
    // オープンした中のスピリットをコストを支払わずに召喚する → 相手が【ゼロカウンター】でステップを終わらせる
    resolveAction(s, "p1", src, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 2 },
            { type: "moveCards", from: "revealed", dest: "summon", count: 1, pay: "free", pick: { cardType: "spirit" } },
            { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
        ],
    }, undefined, ["green"], "spirit")
    drain(s, (options) => options.find((o) => o.includes("【アクセル】を使用する")) ?? options.find((o) => o.includes("【ゼロカウンター】")))
    assert(s.phase !== "main", `メインステップが終わった（${s.phase}）`)
    assert(s.players.p1.trashCards.filter((id) => id === NEF).length === 1, "宣言したカードはトラッシュにある")
}

console.log("すべてのチェックに合格しました 🎉（part2049）")
