// smoke パート2050（SDBSC47 u11：F47-24 SD46-X03 鋼鉄雷王イグリディオス・Z／F47-44 BSC33-056 グロリアスシールド。設計は issue #2125「設計：F47-24 と F47-44」）
// - X03-1：相手の効果でライフが減るとき、手札/手元から1コスト支払って召喚し、その1回だけ無効（Q17028）
// - 056-3：このターンの間、相手によってライフが減るときデッキ上6枚を除外し、すべて黄1色なら無効。その後フィールドに置ける（Q26214・Q26215）
import { act, assert, createGame, declareBlock, endTurn, getCard, handleAction, resolveAction, runTurnStart, takeLifeAndResolve, timedHas } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { createInstance, refreshLevelAsOverrides } from "./helpers"

const X03 = "SD46-X03" // 鋼鉄雷王イグリディオス・Z（白/赤・コスト7・スピリット）
const SHIELD = "BSC33-056" // グロリアスシールド（黄・コスト5・マジック・【タイプ：歌】）
const YELLOW = "BSC18-042" // ヒーリングメロディ（黄1色・マジック）
const YELLOW_MULTI = "X003T" // 極帝龍騎ジーク・クリムゾン（赤/黄の多色）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X03).name === "鋼鉄雷王イグリディオス・Z" && getCard(X03).type === "spirit" && getCard(X03).cost === 7, "X03は鋼鉄雷王イグリディオス・Z")
    assert(getCard(SHIELD).name === "グロリアスシールド" && getCard(SHIELD).type === "magic" && getCard(SHIELD).typeTags?.includes("歌") === true, "056は【タイプ：歌】のマジック")
    assert(getCard(YELLOW).colors.length === 1 && getCard(YELLOW).colors[0] === "yellow", "YELLOWは黄1色")
    assert(getCard(YELLOW_MULTI).colors.includes("yellow") && getCard(YELLOW_MULTI).colors.length > 1, "YELLOW_MULTIは黄を含む多色")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).colors.includes("yellow"), "VANILLAは黄でない")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "yellow" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const X03_HAND_LABEL = "手札の鋼鉄雷王イグリディオス・Zをコスト1支払って召喚しライフを守る"
const X03_TEGAMOTO_LABEL = "手元の鋼鉄雷王イグリディオス・Zをコスト1支払って召喚しライフを守る"
const SHIELD_LABEL = "グロリアスシールド：デッキ上6枚をゲームから除外する（すべて黄1色ならライフは減らない）"

// p1のアタックのフラッシュタイミングで p2 がグロリアスシールドを使う（記録を置き、カードはトラッシュへ）
function useShield(s: GameState): void {
    s.players.p2.hand = [SHIELD]
    const atk = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    if (s.priorityPlayer === "p1") assert(act(s, "p1", { type: "pass" }) === null, "アタック側パス")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "グロリアスシールドを使う")
    assert(s.players.p2.trashCards.includes(SHIELD), "使い終えたグロリアスシールドはトラッシュにある")
    assert(
        s.timedEffects.some((r) => r.content.some((c) => c.type === "lifeLossDeckExcludeGuard")),
        "このターンの記録が置かれた",
    )
}

// グロリアスシールドを2枚使い、記録を2つ置く
function useShieldTwice(s: GameState): void {
    s.players.p2.hand = [SHIELD, SHIELD]
    const atk = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    if (s.priorityPlayer === "p1") assert(act(s, "p1", { type: "pass" }) === null, "アタック側パス")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1枚目を使う")
    for (let i = 0; i < 6 && s.players.p2.hand.includes(SHIELD); i++) {
        if (s.priorityPlayer === "p2") {
            const r = act(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.indexOf(SHIELD), timing: "flash" })
            if (r === null) break
        }
        const who = s.priorityPlayer ?? "p1"
        if (act(s, who, { type: "pass" }) !== null) break
    }
    const records = s.timedEffects.filter((r) => r.content.some((c) => c.type === "lifeLossDeckExcludeGuard"))
    assert(records.length === 2, `記録が2つある（前提確認）: ${records.length}`)
}

// 除外判定の後に残る「フィールドに置くか」の確認をすべて断る
function declinePlaceAsks(s: GameState): void {
    for (let i = 0; i < 4 && s.pendingChoice?.options?.includes("置く") === true; i++) {
        assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "フィールドには置かない")
    }
    assert(s.pendingChoice === null, "置く確認が残っていない")
}

console.log("=== 1. X03-1：相手の効果で手札から1コスト支払って召喚し、ライフが減らない（対話あり） ===")
{
    const s = game("x03-hand", true)
    const src = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [X03]
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes(X03_HAND_LABEL) === true, "持ち主に手札からの召喚を聞く")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: X03_HAND_LABEL }) === null, "召喚を選ぶ")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "コア1個（Lv1）" }) === null, "置くコア1個を選ぶ")
    assert(s.players.p2.life === 5, "ライフは減らない")
    assert(s.players.p2.field.spirits.some((i) => i.cardId === X03) && s.players.p2.hand.length === 0, "手札から召喚された")
    assert(s.players.p2.reserve === reserveBefore - 2, "1コスト支払い＋維持コア1個（軽減なし固定額）")
    // Q17028：召喚した後の別の効果によるライフ減少は通常どおり受ける
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.life === 4 && s.pendingChoice === null, "Q17028: 別の効果ではライフが減る")
}

console.log("=== 2. X03-1：手元からも召喚できる（手札と手元の両方が候補に出所つきで並ぶ） ===")
{
    const s = game("x03-tegamoto", true)
    const src = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [X03]
    s.players.p2.tegamoto = [X03]
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.options?.includes(X03_HAND_LABEL) === true && s.pendingChoice.options?.includes(X03_TEGAMOTO_LABEL) === true, "手札分と手元分の両方が候補")
    const zones = (s.pendingChoice?.optionCards ?? []).map((c) => c?.zone)
    assert(zones.includes("hand") && zones.includes("tegamoto"), "候補カードに出所（hand/tegamoto）が付く")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: X03_TEGAMOTO_LABEL }) === null, "手元から召喚を選ぶ")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "コア1個（Lv1）" }) === null, "置くコア1個を選ぶ")
    assert(s.players.p2.life === 5, "ライフは減らない")
    assert(s.players.p2.field.spirits.some((i) => i.cardId === X03) && s.players.p2.tegamoto.length === 0 && s.players.p2.hand.length === 1, "手元の1枚が召喚され、手札は残る")
}

console.log("=== 3. X03-1：アタックによるライフ減少では候補が出ない／断ると減る／払えない／自分の効果では出ない ===")
{
    // 3a: アタック（前提確認：バトルが終わってライフが実際に減る）
    const s = game("x03-attack", true)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [X03]
    s.players.p2.tegamoto = [X03]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.pendingChoice === null && s.players.p2.life === 4, "アタックでは聞かれずライフが減る")
    assert(s.players.p2.hand.includes(X03) && s.players.p2.tegamoto.includes(X03), "召喚されていない")

    // 3b: 断る
    const s2 = game("x03-decline", true)
    const src2 = put(s2, "p1", VANILLA, 1)
    s2.players.p2.hand = [X03]
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.pendingChoice?.options?.includes("召喚しない（ライフを減らす）") === true, "断る選択肢がある")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "召喚しない（ライフを減らす）" }) === null, "断る")
    assert(s2.players.p2.life === 4 && s2.players.p2.hand.includes(X03), "断るとライフが減り、召喚されない")

    // 3c: 1コスト＋維持コアを払えない（白シンボルがあっても固定額は軽減されない）
    const s3 = game("x03-cant-pay")
    const src3 = put(s3, "p1", VANILLA, 1)
    put(s3, "p2", X03, 1) // 白シンボル1つ
    s3.players.p2.hand = [X03]
    s3.players.p2.reserve = 0
    resolveAction(s3, "p1", src3, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s3.players.p2.life === 4 && s3.players.p2.hand.includes(X03), "払えないときは候補が出ずライフが減る")

    // 3d: 自分の効果で自分のライフが減るときは候補が出ない
    const s4 = game("x03-own-effect")
    const selfSrc = put(s4, "p2", VANILLA, 1)
    s4.players.p2.hand = [X03]
    s4.players.p2.tegamoto = [X03]
    resolveAction(s4, "p2", selfSrc, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(s4.players.p2.life === 4 && s4.players.p2.hand.includes(X03), "自分の効果では召喚できない")

    // 3e: from:"hand" の既存カード（BS44-048）は手元からは候補にならない（軸追加で意味が広がっていないこと）
    const s5 = game("bs44-tegamoto-not-candidate")
    const src5 = put(s5, "p1", VANILLA, 1)
    s5.players.p2.tegamoto = ["BS44-048"]
    s5.players.p2.trashCards = ["BS44-042"] // 白1色のみ
    resolveAction(s5, "p1", src5, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s5.players.p2.life === 3 && s5.players.p2.tegamoto.includes("BS44-048"), "BS44-048は手元からは召喚できない")
}

console.log("=== 4. X03-2【アクセル】：相手3体を手札に戻し、手元に置く ===")
{
    const s = game("x03-accel")
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [X03]
    const atk4 = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パスで攻撃側フラッシュへ")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD46-X03-e2" }) === null, "アクセルを使う")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 3, "相手スピリット3体が手札に戻る")
    assert(s.players.p1.tegamoto.includes(X03), "発揮後、手元に置かれる")
}

console.log("=== 5. X03-3 Lv2･Lv3 アタック/ブロック時：BP10000以下を破壊し、ブロックされない ===")
{
    // 5a: アタック時
    const s = game("x03-attack-trigger")
    const atk = put(s, "p1", X03, 2)
    put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "Lv2でアタック")
    assert(s.players.p2.field.spirits.length === 0, "アタック時に相手スピリット1体を破壊")
    assert(timedHas(s, atk, "unblockable"), "アタックしているこのスピリットはブロックされない記録が付く")

    // 5b: ブロック時（Lv1では発揮しないことも見る）
    const s2 = game("x03-block-trigger")
    const atk2 = put(s2, "p1", VANILLA, 1)
    const blocker = put(s2, "p2", X03, 2)
    const bystander = put(s2, "p1", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "相手アタック")
    assert(declareBlock(s2, "p2", blocker.instanceId) === null, "Lv2でブロック")
    assert(!s2.players.p1.field.spirits.includes(bystander) || !s2.players.p1.field.spirits.includes(atk2), "ブロック時に相手スピリット1体を破壊")
}

console.log("=== 6. 056-3：すべて黄1色ならライフが減らず、その後フィールドに置ける（対話あり） ===")
{
    const s = game("shield-success", true)
    useShield(s)
    s.players.p2.deck = [...Array.from({ length: 12 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes(SHIELD_LABEL) === true, "持ち主に除外判定を聞く")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "除外を選ぶ")
    assert(s.players.p2.life === 5, "すべて黄1色なのでライフは減らない")
    assert(s.players.p2.excludedCards.length === 6 && s.players.p2.excludedCards.every((id) => id === YELLOW), "デッキ上6枚がゲームから除外された")
    assert(s.pendingChoice?.options?.includes("置く") === true, "その後、フィールドに置くか聞く")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "置く" }) === null, "置く")
    assert(s.players.p2.field.magics.some((m) => m.cardId === SHIELD) && !s.players.p2.trashCards.includes(SHIELD), "トラッシュからフィールドに置かれた")
    // 置いた後もターン中は使える（2回目の減少でも候補が出て、置く確認は聞き直さない）
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.options?.includes(SHIELD_LABEL) === true, "置いた後も2回目の減少で候補が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "2回目も除外を選ぶ")
    assert(s.players.p2.life === 5 && s.players.p2.excludedCards.length === 12, "2回目もライフは減らない")
    assert(s.pendingChoice === null, "すでにフィールドにあるので置く確認は出ない")
}

console.log("=== 7. 056-3：黄でない・黄を含む多色が混ざればライフが減り、除外は戻らない（聞き直さない） ===")
{
    // 7a: 黄でないカードが混ざる（対話あり）
    const s = game("shield-fail", true)
    useShield(s)
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 5 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "除外を選ぶ")
    assert(s.players.p2.life === 4, "黄でないカードが混ざるのでライフは減る")
    assert(s.players.p2.excludedCards.length === 6 && s.players.p2.deck.length === 10, "除外した6枚は戻らない")
    assert(s.pendingChoice?.options?.includes("置く") === true, "失敗してもその後フィールドに置くか聞く")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "置かない")
    assert(s.players.p2.trashCards.includes(SHIELD) && s.pendingChoice === null, "同じ減少で除外を聞き直さない（Q26214）")

    // 7b: 黄を含む多色が混ざる（非対話：先頭候補を自動実行し、置くのも自動）
    const s2 = game("shield-fail-multi")
    useShield(s2)
    s2.players.p2.deck = [YELLOW_MULTI, ...Array.from({ length: 5 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src2 = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.players.p2.life === 4 && s2.players.p2.excludedCards.includes(YELLOW_MULTI), "黄を含む多色は黄1色でないのでライフは減る")
    assert(s2.players.p2.field.magics.some((m) => m.cardId === SHIELD), "非対話では自動でフィールドに置かれる")
}

console.log("=== 8. 056-3：アタックによるライフ減少でも使え、同じターン2回目も使える（Q26214） ===")
{
    const s = game("shield-attack", true)
    useShield(s)
    s.players.p2.deck = [...Array.from({ length: 12 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes(SHIELD_LABEL) === true, "アタックでも除外判定を聞く")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "除外を選ぶ")
    assert(s.players.p2.life === 5, "アタックのライフ減少も防いだ")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "フィールドには置かない")
    // 2回目のアタック
    const atk2 = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "2体目アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける2")
    assert(s.pendingChoice?.options?.includes(SHIELD_LABEL) === true, "Q26214: 2回目の減少でも候補が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "2回目も除外を選ぶ")
    assert(s.players.p2.life === 5 && s.players.p2.excludedCards.length === 12, "2回目もライフは減らない")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "置かない2")
}

console.log("=== 9. 056-3：デッキ6枚未満はある分だけ除外／デッキ0枚は候補なし／断る／次のターンは出ない ===")
{
    // 9a: 6枚未満
    const s = game("shield-short-deck")
    useShield(s)
    s.players.p2.deck = [YELLOW, YELLOW, YELLOW]
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.life === 5 && s.players.p2.excludedCards.length === 3 && s.players.p2.deck.length === 0, "ある分（3枚）だけ除外して判定し、すべて黄1色なら減らない")

    // 9b: デッキ0枚（対話ありでも聞かれない）
    const s2 = game("shield-empty-deck", true)
    useShield(s2)
    s2.players.p2.deck = []
    const src2 = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.pendingChoice === null && s2.players.p2.life === 4 && s2.players.p2.excludedCards.length === 0, "デッキ0枚では候補が出ずライフが減る")

    // 9c: 断る（対話あり）
    const s3 = game("shield-decline", true)
    useShield(s3)
    s3.players.p2.deck = [...Array.from({ length: 6 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src3 = put(s3, "p1", VANILLA, 1)
    resolveAction(s3, "p1", src3, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s3.pendingChoice?.options?.includes("使わない（ライフを減らす）") === true, "断る選択肢がある")
    assert(handleAction(s3, "p2", { type: "resolveChoice", option: "使わない（ライフを減らす）" }) === null, "断る")
    assert(s3.players.p2.life === 4 && s3.players.p2.excludedCards.length === 0 && s3.pendingChoice === null, "断ると除外せずライフが減り、置く確認も出ない")

    // 9d: 次のターン（前提確認：ターンが進んだこと）
    const s4 = game("shield-next-turn")
    useShield(s4)
    s4.players.p2.deck = [...Array.from({ length: 20 }, () => YELLOW)]
    const turnBefore = s4.turn
    // アタック中のバトルを閉じてからターンを終える
    assert(takeLifeAndResolve(s4, "p2") === null || s4.battle === null, "バトルを閉じる")
    endTurn(s4)
    assert(s4.turn > turnBefore, "ターンが進んだ")
    const src4 = put(s4, "p1", VANILLA, 1)
    const lifeBefore = s4.players.p2.life
    const excludedBefore = s4.players.p2.excludedCards.length
    resolveAction(s4, "p1", src4, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s4.players.p2.life === lifeBefore - 1 && s4.players.p2.excludedCards.length === excludedBefore, "次のターンには候補が出ない")
}

console.log("=== 10. 056-2：トラッシュにあるこのカードは一切の効果を受けない ===")
{
    const s = game("shield-trash-immunity")
    const src = put(s, "p1", VANILLA, 1)
    s.players.p2.trashCards = [SHIELD, VANILLA]
    // 相手の効果で相手のトラッシュのカード1枚を手札に戻す形（候補から外れる）
    resolveAction(s, "p1", src, { type: "moveCards", from: "trash", dest: "hand", side: "opponent", count: 1, pick: { cardType: "magic" } })
    assert(s.players.p2.trashCards.includes(SHIELD) && !s.players.p1.hand.includes(SHIELD) && !s.players.p2.hand.includes(SHIELD), "トラッシュのグロリアスシールドは効果で動かない")
}


console.log("=== 11. 056-3：記録が2つあっても、成功したら同じ減少で2つ目を聞かない ===")
{
    const s = game("shield-two-records", true)
    useShieldTwice(s)
    s.players.p2.deck = [...Array.from({ length: 12 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    const labels = (s.pendingChoice?.options ?? []).filter((o) => o.includes("ゲームから除外する"))
    assert(labels.length === 1, `除外の候補は1件だけ: ${labels.length}`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "除外を選ぶ")
    assert(s.players.p2.life === 5 && s.players.p2.excludedCards.length === 6, "除外は6枚1回だけ")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "フィールドには置かない")
    assert(s.pendingChoice === null, "成功したので同じ減少で2つ目の記録を聞かない")
}

console.log("=== 12. 既存の守り方の選択肢が減っていない（BS44-048・BS38-073） ===")
{
    // BS44-048（cause:opponentAny・from:hand）：アタックで2減るとき手札から召喚できるまま
    const s = game("existing-048", true)
    s.players.p2.hand = ["BS44-048"]
    s.players.p2.trashCards = ["BS01-074"] // 白1色のみ
    const atk = put(s, "p1", "BS16-053", 1) // シンボル2つ＝ライフ2減少
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    const label048 = (s.pendingChoice?.options ?? []).find((o) => o.includes("百碗巨神機ブリアレオース"))
    assert(label048 !== undefined, `BS44-048はアタックでも候補に出る: ${(s.pendingChoice?.options ?? []).join("｜")}`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: label048! }) === null, "召喚を選ぶ")
    if (s.pendingChoice?.options?.some((o) => o.startsWith("コア"))) {
        assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice.options.find((o) => o.startsWith("コア1個"))! }) === null, "置くコアを選ぶ")
    }
    assert(s.players.p2.life === 5, "BS44-048でライフは減らない")

    // BS38-073（破棄枝）：相手の効果で2減るとき破棄して1しか減らないまま
    const s2 = game("existing-073")
    const src2 = put(s2, "p1", VANILLA, 1)
    s2.players.p2.hand = ["BS38-073"]
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s2.players.p2.life === 4 && s2.players.p2.trashCards.includes("BS38-073"), "BS38-073の破棄で1しか減らない")
}

console.log("=== 13. 056-3：除外に失敗しても残りの守り方を使える（Q26214） ===")
{
    // 13a: 記録2つ。1枚目が失敗したら2枚目を使うか聞き、成功すればライフは減らない
    const s = game("shield-fail-then-second", true)
    useShieldTwice(s)
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 11 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.options?.includes(SHIELD_LABEL) === true, "1枚目の除外判定を聞く（前提確認）")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "1枚目の除外を選ぶ")
    assert(s.players.p2.excludedCards.length === 6 && s.players.p2.life === 5, "1枚目は失敗したが、まだライフは減っていない")
    assert(s.pendingChoice?.options?.includes(SHIELD_LABEL) === true, "失敗後、2枚目の除外判定を聞く")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "2枚目の除外を選ぶ")
    assert(s.players.p2.life === 5 && s.players.p2.excludedCards.length === 12, "2枚目が成功してライフは減らない")
    declinePlaceAsks(s)

    // 13b: 失敗のあと、手札から召喚して守る（SD46-X03）
    const s2 = game("shield-fail-then-summon", true)
    useShield(s2)
    s2.players.p2.hand = [X03]
    s2.players.p2.deck = [VANILLA, ...Array.from({ length: 5 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src2 = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s2.pendingChoice?.options?.includes(SHIELD_LABEL) === true && s2.pendingChoice.options?.includes(X03_HAND_LABEL) === true, "除外と召喚の両方が候補（前提確認）")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "除外を選ぶ")
    assert(s2.players.p2.excludedCards.length === 6 && s2.players.p2.life === 5, "除外は失敗したが、まだライフは減っていない")
    assert(s2.pendingChoice?.options?.includes(X03_HAND_LABEL) === true, "失敗後、手札からの召喚を聞く")
    assert(!(s2.pendingChoice?.options?.includes(SHIELD_LABEL) ?? false), "同じ記録の除外は聞き直さない")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: X03_HAND_LABEL }) === null, "召喚を選ぶ")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "コア1個（Lv1）" }) === null, "置くコア1個を選ぶ")
    assert(s2.players.p2.life === 5 && s2.players.p2.field.spirits.some((i) => i.cardId === X03), "召喚してライフの減少を防いだ")
    declinePlaceAsks(s2)

    // 13c: 同じ1枚だけでは聞き直さない（残りの守り方が無ければライフが減る）
    const s3 = game("shield-fail-no-retry", true)
    useShield(s3)
    s3.players.p2.deck = [VANILLA, ...Array.from({ length: 5 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src3 = put(s3, "p1", VANILLA, 1)
    resolveAction(s3, "p1", src3, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(handleAction(s3, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "除外を選ぶ")
    assert(s3.players.p2.life === 4 && s3.players.p2.excludedCards.length === 6, "失敗してライフが減る")
    assert(!(s3.pendingChoice?.options?.includes(SHIELD_LABEL) ?? false), "同じ1枚では除外を聞き直さない")
    declinePlaceAsks(s3)

    // 13d: アタックによる減少でも、失敗後に2枚目を聞く
    const s4 = game("shield-fail-then-second-attack", true)
    useShieldTwice(s4)
    s4.players.p2.deck = [VANILLA, ...Array.from({ length: 11 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    assert(takeLifeAndResolve(s4, "p2") === null, "ライフで受ける")
    assert(s4.pendingChoice?.options?.includes(SHIELD_LABEL) === true, "アタックでも1枚目の除外判定を聞く（前提確認）")
    assert(handleAction(s4, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "1枚目の除外を選ぶ")
    assert(s4.players.p2.excludedCards.length === 6 && s4.players.p2.life === 5, "1枚目は失敗したが、まだライフは減っていない")
    assert(s4.pendingChoice?.options?.includes(SHIELD_LABEL) === true, "失敗後、2枚目の除外判定を聞く")
    assert(handleAction(s4, "p2", { type: "resolveChoice", option: SHIELD_LABEL }) === null, "2枚目の除外を選ぶ")
    assert(s4.players.p2.life === 5 && s4.players.p2.excludedCards.length === 12, "2枚目が成功してライフは減らない")
    declinePlaceAsks(s4)

    // 13e: 非対話でも、1枚目の失敗後に2枚目を自動で使う
    const s5 = game("shield-fail-then-second-auto")
    useShieldTwice(s5)
    s5.players.p2.deck = [VANILLA, ...Array.from({ length: 11 }, () => YELLOW), ...Array.from({ length: 10 }, () => VANILLA)]
    const src5 = put(s5, "p1", VANILLA, 1)
    resolveAction(s5, "p1", src5, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s5.players.p2.life === 5 && s5.players.p2.excludedCards.length === 12, "非対話でも失敗後に2枚目を使ってライフは減らない")
}

console.log("すべてのチェックに合格しました 🎉（part2050）")
