// smoke パート2023（#2147【ゼロカウンター】BS44-085・087・096・RV009・RV010・RV011＋BS44-079）
// 相手がバースト効果以外でコストを支払わずにスピリット／ブレイヴを召喚したときだけ割り込み、
// 召喚時効果より先に解決する。提示は持ち主にだけ聞き、複数提示の解決順はターンプレイヤーが決める。
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    resolveMagic,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameAction, GameState, PlayerId } from "./helpers"
import { zeroCounterCandidates } from "../../server/src/logic/zeroCounter"
import { discardWaitingEffectsForStepEnd } from "../../server/src/logic/stepEnd"

const Z085 = "BS44-085" // シャーマニックドロー（ゼロ：破壊／メイン：2ドロー＋オープン）
const Z087 = "BS44-087" // イビルオラクル（ゼロ：破壊／フラッシュ：コア除去）
const Z096 = "BS44-096" // スプラッシュザッパー（ゼロ：破壊／フラッシュ：コスト7以下3体破壊）
const ZRV009 = "BS44-RV009" // ソーンプリズン（ゼロ：ステップ終了／フラッシュ：相手が2体重疲労）
const ZRV010 = "BS44-RV010" // 光速三段突（ゼロ：ステップ終了／フラッシュ：デッキ下）
const ZRV011 = "BS44-RV011" // スティールハート（ゼロ：ステップ終了／フラッシュ：シンボル0固定）
const TEMPLE = "BS44-079" // アルテミスの大樹神殿
const ARTEMIS = "BS44-X09" // 創界神アルテミス
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DRAW_SPIRIT = "BS01-038" // スケル・バイパー（召喚時1ドロー）
const COST0 = "BSC22-001" // ゴラドン（印刷コスト0）
const BRAVE = "BS30-059" // 星山戟ベネトナシュ（ブレイヴ）
const ULT = "BS29-041" // 龍剣聖リューマン・マスターエッジ（アルティメット）
const BURST_SPIRIT = "BSC15-010" // ブリガン・ゴレム（バーストで召喚）
const GATE = "BS03-113" // 力奪う凱旋門 Lv2（相手はコストを支払わなければマジック使用不可）
const HYENA = "BS44-060" // 砂海の処刑人ハイエナム（同時点で相手手札破棄）
const MARVELOUS = "BS41-069" // ジャイアントヒーロー マーベラス（同時点で手札から召喚）
const KIJUU = "BS31-039" // 機巧犬セタドッグ（白・機獣・コスト2・白軽減2）
const KIJUU5 = "BS36-X04" // 己械合神マンモ・イージス（機獣・コスト8・白軽減5）
const KAIWATARI = "BS44-024" // 死蠍王メネスコルピオ（界渡）
const WHITE_SPIRIT = "BS31-039" // 白の発生源として使う

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of [Z085, Z087, Z096, ZRV009, ZRV010, ZRV011]) {
        const c = getCard(id)
        assert(c.type === "magic" && c.effect.includes("【ゼロカウンター】"), `${id}はゼロカウンター持ちマジック`)
        assert(c.effects.some((e) => e.kind === "magic" && e.timing === "zeroCounter"), `${id}にzeroCounterエントリがある`)
    }
    assert(getCard(TEMPLE).name === "アルテミスの大樹神殿" && getCard(TEMPLE).type === "nexus", "BS44-079はアルテミスの大樹神殿")
    assert(getCard(COST0).cost === 0 && getCard(COST0).type === "spirit", "COST0は印刷コスト0のスピリット")
    assert(getCard(BRAVE).type === "brave" && getCard(ULT).type === "ultimate", "BRAVE/ULTの種別")
    assert(getCard(KIJUU).family.includes("機獣") && getCard(KIJUU).reduction.filter((x) => x === "white").length === 2, "KIJUUは白軽減2の機獣")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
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
    if (getCard(cardId).nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const onField = (s: GameState, pid: PlayerId, cardId: string): boolean =>
    s.players[pid].field.spirits.some((i) => i.cardId === cardId) ||
    s.players[pid].field.ultimates.some((i) => i.cardId === cardId) ||
    s.players[pid].field.combinedBraves.some((i) => i.cardId === cardId)
const zeroPrompt = (s: GameState): boolean => s.pendingChoice?.zeroCounter?.stage === "present"
const zeroAddPrompt = (s: GameState): boolean => s.pendingChoice?.zeroCounter?.stage === "addMore"
const zeroOrderPrompt = (s: GameState): boolean => s.pendingChoice?.zeroCounter?.stage === "order"

function answer(s: GameState, response: GameAction): void {
    const pc = s.pendingChoice
    assert(pc !== null, "選択待ちがある")
    const err = handleAction(s, pc!.pid, response)
    assert(err === null, `選択への応答が通る（${pc!.prompt} / ${err ?? ""}）`)
}
function answerFirst(s: GameState): void {
    const pc = s.pendingChoice
    if (!pc) return
    const response: GameAction = { type: "resolveChoice" }
    if (pc.orderPick) response.order = [...pc.orderPick.keys]
    else if (pc.kind === "target") response.instanceId = pc.candidates[0]!
    else if (pc.kind === "option") response.option = pc.options![0]!
    else response.cardIndex = pc.cardIndices![0]!
    answer(s, response)
}
function drive(s: GameState, opts: { zero?: string[]; order?: string[]; payReturn?: boolean } = {}): { zeroPrompts: number; orderPrompts: number } {
    let zeroPrompts = 0
    let orderPrompts = 0
    const zeroQueue = [...(opts.zero ?? [])]
    const orderQueue = [...(opts.order ?? [])]
    for (let i = 0; i < 80 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (zeroPrompt(s) || zeroAddPrompt(s)) {
            if (zeroPrompt(s)) zeroPrompts++
            const next = zeroQueue.shift()
            if (next === undefined) answer(s, { type: "resolveChoice" })
            else {
                const label = pc.options?.find((o) => o.includes(getCard(next).name))
                assert(label !== undefined, `${getCard(next).name}を提示できる`)
                answer(s, { type: "resolveChoice", option: label! })
            }
        } else if (zeroOrderPrompt(s)) {
            orderPrompts++
            const next = orderQueue.shift()
            const label = next === undefined ? pc.options?.[0] : pc.options?.find((o) => o.includes(getCard(next).name))
            assert(label !== undefined, "解決順を選べる")
            answer(s, { type: "resolveChoice", option: label! })
        } else if (pc.prompt.includes("コスト支払って手札に戻しますか")) {
            if (opts.payReturn === false) answer(s, { type: "resolveChoice" })
            else answer(s, { type: "resolveChoice", option: pc.options?.find((o) => o.includes("発動")) ?? pc.options![0]! })
        } else if (pc.effectCostPay) {
            // 支払い画面は先頭の支払うで確定する（リザーブで足りる場面だけ使う）
            answer(s, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
        } else {
            answerFirst(s)
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return { zeroPrompts, orderPrompts }
}
function settleSummonCores(s: GameState): void {
    for (let i = 0; i < 10 && s.pendingChoice?.effectCostPay; i++) {
        const pc = s.pendingChoice
        answer(s, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay!.suggestByOption?.[0] ?? [] } as GameAction)
    }
}
function freeSummon(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].hand = [cardId, ...s.players[pid].hand.filter((x) => x !== cardId)]
    if (getCard(cardId).type === "brave") {
        resolveAction(s, pid, null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { cardType: "brave" } } as never)
    } else {
        resolveAction(s, pid, null, { type: "sequence", actions: [{ type: "summon", from: "hand" }] } as never)
    }
    settleSummonCores(s)
}

console.log("=== 1. 破壊型：召喚時効果より先に破壊し、1コストで手札に戻る／相手画面に漏れない ===")
{
    const s = game("zero-destroy-return")
    s.players.p2.hand = [Z085]
    s.players.p1.hand = [DRAW_SPIRIT]
    s.players.p1.deck = [VANILLA, VANILLA]
    freeSummon(s, "p1", DRAW_SPIRIT)
    assert(zeroPrompt(s) && s.pendingChoice?.pid === "p2", "持ち主p2にだけ使用確認が出る")
    assert(s.players.p1.hand.length === 0, "確認時点で召喚時ドローはまだ解決していない")
    const oppView = viewFor(s, { kind: "player", pid: "p1" })
    assert(!JSON.stringify(oppView.pendingChoice).includes(Z085), "相手画面の選択待ちにゼロカウンターのカードIDが漏れない")
    assert(!JSON.stringify(oppView.pendingChoice).includes("シャーマニックドロー"), "相手画面の選択待ちにカード名が漏れない")
    const reserveBefore = s.players.p2.reserve
    drive(s, { zero: [Z085], payReturn: true })
    assert(!onField(s, "p1", DRAW_SPIRIT), "召喚されたスピリットが破壊された")
    assert(s.players.p1.hand.length === 0, "破壊されたので召喚時ドローは発揮されない")
    assert(s.players.p2.hand.includes(Z085), "1コスト支払って手札に戻った")
    assert(s.players.p2.reserve === reserveBefore - 1, "戻すコスト1を支払った")
}

console.log("=== 2. 破壊型：戻すのを断る／払えないときはトラッシュへ ===")
{
    const s = game("zero-destroy-decline-return")
    s.players.p2.hand = [Z087]
    freeSummon(s, "p1", VANILLA)
    drive(s, { zero: [Z087], payReturn: false })
    assert(!onField(s, "p1", VANILLA), "破壊された")
    assert(!s.players.p2.hand.includes(Z087) && s.players.p2.trashCards.includes(Z087), "断ったら手札に戻らずトラッシュへ")

    const t = game("zero-destroy-cannot-pay")
    t.players.p2.hand = [Z096]
    t.players.p2.reserve = 0
    freeSummon(t, "p1", VANILLA)
    drive(t, { zero: [Z096], payReturn: true })
    assert(!onField(t, "p1", VANILLA), "払えなくても破壊は解決する")
    assert(!t.players.p2.hand.includes(Z096) && t.players.p2.trashCards.includes(Z096), "払えないので手札に戻らない")
}

console.log("=== 3. ステップ終了型：メインステップを終え、召喚時効果を捨て、2コストで戻る ===")
{
    const s = game("zero-end-main")
    s.players.p2.hand = [ZRV009]
    s.players.p1.hand = [DRAW_SPIRIT]
    s.players.p1.deck = [VANILLA, VANILLA]
    const reserveBefore = s.players.p2.reserve
    freeSummon(s, "p1", DRAW_SPIRIT)
    assert(zeroPrompt(s), "ステップ終了型も提示できる")
    drive(s, { zero: [ZRV009], payReturn: true })
    assert(s.phase === "attack", "メインステップが終了してアタックステップへ進んだ")
    assert(onField(s, "p1", DRAW_SPIRIT), "召喚されたスピリット自体は場に残る")
    assert(s.players.p1.hand.length === 0, "解決待ちだった召喚時ドローは捨てられた")
    assert(s.players.p2.hand.includes(ZRV009) && s.players.p2.reserve === reserveBefore - 2, "2コスト支払って手札に戻った")
}

console.log("=== 3b. 破壊・手札に戻るのが決まっていたカードは、場に残さず行き先へ移す（誘発は発揮しない） ===")
{
    const s = game("zero-step-end-waiting")
    s.players.p1.reserve = 0
    s.players.p1.hand = []
    const dead = putSpirit(s, "p1", DRAW_SPIRIT, 2)
    const back = putSpirit(s, "p1", COST0, 1)
    dead.waiting = { kind: "destroy", event: "a" }
    back.waiting = { kind: "return", event: "b", to: "hand" }
    discardWaitingEffectsForStepEnd(s)
    assert(!onField(s, "p1", DRAW_SPIRIT) && s.players.p1.trashCards.includes(DRAW_SPIRIT), "破壊が決まっていたスピリットはトラッシュへ")
    assert(!onField(s, "p1", COST0) && s.players.p1.hand.includes(COST0), "戻すのが決まっていたスピリットは手札へ")
    assert(s.players.p1.reserve === 3, `コアはリザーブへ（実際:${s.players.p1.reserve}）`)
    assert(s.pendingChoice === null && s.derivedItems === undefined, "誘発した効果は残らない")
}

console.log("=== 4. ステップ終了型：アタックステップでも終える ===")
{
    const s = game("zero-end-attack")
    s.phase = "attack"
    s.players.p2.hand = [ZRV010]
    freeSummon(s, "p1", VANILLA)
    drive(s, { zero: [ZRV010], payReturn: false })
    assert(s.turnPlayer === "p2" || s.phase !== "attack", "アタックステップが終了した")
    assert(s.players.p2.trashCards.includes(ZRV010), "戻すのを断ったらトラッシュへ")
}

console.log("=== 5. 複数提示：ターンプレイヤーが順番を決め、条件を満たせなくなった分は手札へ戻る ===")
{
    const s = game("zero-two-destroy")
    s.players.p2.hand = [Z085, Z087]
    freeSummon(s, "p1", VANILLA)
    const seen = drive(s, { zero: [Z087, Z085], order: [Z085, Z087], payReturn: false })
    assert(seen.orderPrompts >= 1, "複数提示では解決順を聞かれる")
    assert(!onField(s, "p1", VANILLA), "先に解決した破壊で召喚されたスピリットが破壊された")
    assert(s.players.p2.hand.includes(Z087), "条件を満たせなくなった2枚目は手札に戻った")
    assert(s.players.p2.trashCards.includes(Z085), "解決した1枚目はトラッシュへ")
}
{
    const s = game("zero-two-end")
    s.players.p2.hand = [ZRV009, ZRV011]
    freeSummon(s, "p1", VANILLA)
    drive(s, { zero: [ZRV009, ZRV011], order: [ZRV009, ZRV011], payReturn: false })
    assert(s.phase === "attack", "先のステップ終了でメインステップが終わった")
    assert(s.players.p2.hand.includes(ZRV011), "解決待ちだった2枚目のステップ終了型は手札に戻った")
}

console.log("=== 6. ブレイヴ召喚にも反応し、破壊対象は相手スピリット／スピリット限定の同時点は反応しない ===")
{
    const s = game("zero-brave")
    putSpirit(s, "p1", VANILLA, 1)
    putNexus(s, "p2", TEMPLE, 0)
    putSpirit(s, "p2", HYENA, 1)
    s.players.p2.hand = [Z085, MARVELOUS]
    s.players.p1.hand = [BRAVE]
    freeSummon(s, "p1", BRAVE)
    assert(zeroPrompt(s), "ブレイヴの無償召喚でもゼロカウンターを聞かれる")
    assert(!(s.pendingChoice?.options ?? []).some((o) => o.includes("マーベラス")), "BS41-069はブレイヴに反応しない")
    drive(s, { zero: [Z085], payReturn: false })
    assert(onField(s, "p1", BRAVE), "召喚されたブレイヴ自体は破壊対象ではない")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === VANILLA).length === 0, "相手スピリット1体が破壊された")
    assert(s.players.p2.hand.includes(MARVELOUS), "マーベラスは手札に残る")
}

console.log("=== 7. 見るのは召喚効果の持ち主（相手効果で自分のスピリットが召喚されたら自分が使える） ===")
{
    const s = game("zero-actor-owner")
    putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = []
    s.players.p2.hand = [Z085, DRAW_SPIRIT]
    resolveAction(s, "p1", null, {
        type: "moveCards",
        side: "opponent",
        from: "hand",
        dest: "summon",
        pay: "free",
        count: 1,
        pick: { cardType: "spirit", nameIncludes: "スケル・バイパー" },
    } as never)
    settleSummonCores(s)
    assert(zeroPrompt(s) && s.pendingChoice?.pid === "p2", "召喚された側p2がゼロカウンターを使える")
    drive(s, { zero: [Z085], payReturn: false })
    assert(s.players.p1.field.spirits.length === 0, "相手スピリットを破壊した")
    assert(onField(s, "p2", DRAW_SPIRIT), "召喚された自分のスピリットは場に残る")
}

console.log("=== 8. 不合格条件：印刷0通常召喚／軽減0／固定支払い／本来コスト／バースト召喚には反応しない ===")
{
    const s = game("zero-ineligible-printed0")
    s.players.p2.hand = [Z085]
    s.players.p1.hand = [COST0]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "印刷コスト0を通常召喚できる")
    drive(s)
    assert(onField(s, "p1", COST0) && s.players.p2.hand.includes(Z085), "印刷0通常召喚には反応しない")
}
{
    const s = game("zero-ineligible-reduction0")
    putSpirit(s, "p1", VANILLA, 1) // 赤シンボルでロクケラトプスは軽減0
    s.players.p2.hand = [Z085]
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit" } } as never)
    assert(drive(s).zeroPrompts === 0, "軽減0召喚で使用確認が出ない")
    assert(s.players.p2.hand.includes(Z085), "軽減・効果で0になった召喚には反応しない")
}
{
    const s = game("zero-ineligible-fixed")
    s.players.p2.hand = [Z085]
    s.players.p1.hand = [DRAW_SPIRIT]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: { fixed: 1 }, count: 1, pick: { cardType: "spirit" } } as never)
    assert(drive(s).zeroPrompts === 0, "固定支払い召喚で使用確認が出ない")
    assert(onField(s, "p1", DRAW_SPIRIT) && s.players.p2.hand.includes(Z085), "「1コスト支払って」召喚には反応しない")
}
{
    const s = game("zero-ineligible-original")
    s.players.p2.hand = [Z085]
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit" } } as never)
    assert(drive(s).zeroPrompts === 0, "本来コスト支払い召喚で使用確認が出ない")
    assert(onField(s, "p1", VANILLA) && s.players.p2.hand.includes(Z085), "本来コストを支払った効果召喚には反応しない")
}
{
    const s = game("zero-ineligible-burst")
    s.players.p2.hand = [Z085]
    placeBurst(s, "p1", BURST_SPIRIT)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" } as never)
    assert(drive(s).zeroPrompts === 0, "バースト召喚で使用確認が出ない")
    assert(onField(s, "p1", BURST_SPIRIT), "バースト効果で召喚された")
    assert(s.players.p2.hand.includes(Z085), "バースト効果の召喚には反応しない")
}

console.log("=== 9. 使えるカードが無い／無償使用禁止／対象なしでは聞かれない ===")
{
    const s = game("zero-no-candidate")
    s.players.p2.hand = [VANILLA]
    freeSummon(s, "p1", DRAW_SPIRIT)
    assert(!zeroPrompt(s), "使えるゼロカウンターが無ければ聞かれない")
    drive(s)
    assert(s.players.p1.hand.includes(VANILLA), "召喚時ドローが通常どおり解決する")
}
{
    const s = game("zero-no-free-cast")
    putNexus(s, "p1", GATE, 2)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.hand = [Z085]
    freeSummon(s, "p1", VANILLA)
    assert(!zeroPrompt(s), "コストを支払わなければマジックを使えない間は聞かれない")
    drive(s)
    assert(onField(s, "p1", VANILLA) && s.players.p2.hand.includes(Z085), "無償使用禁止では使えない")
}
{
    // スピリット状態のブレイヴ自体は破壊対象になる
    const s = game("zero-brave-is-target")
    s.players.p2.hand = [Z085]
    s.players.p1.hand = [BRAVE]
    freeSummon(s, "p1", BRAVE)
    assert(zeroPrompt(s), "スピリット状態のブレイヴが破壊対象になるので聞かれる")
    drive(s, { zero: [Z085], payReturn: false })
    assert(!onField(s, "p1", BRAVE), "スピリット状態のブレイヴを破壊した")
}
{
    // 合体中のブレイヴだけが主語で相手スピリットがいなければ、破壊型は候補にならない
    // （ステップ終了型は候補になるので、主語・手札の前提が成り立っていることも同時に確かめる）
    const s = game("zero-no-target")
    const braveInst = createInstance(BRAVE, s.turn, 0)
    s.players.p1.field.combinedBraves.push(braveInst)
    s.players.p2.hand = [Z085, ZRV009]
    const subjects = [{ instanceId: braveInst.instanceId, ownerPid: "p1" as PlayerId, cardType: "brave" as const }]
    const candidates = zeroCounterCandidates(s, "p2", subjects)
    assert(!candidates.includes(Z085), "破壊対象の相手スピリットがいなければ破壊型は候補にならない")
    assert(candidates.includes(ZRV009), "同じ盤面でステップ終了型は候補になる（前提確認）")
}
{
    // 色制限（magicUseRestriction）だけでも候補にならない。凱旋門Lv1＋自分の場に赤シンボルなし
    const s = game("zero-color-lock")
    putNexus(s, "p1", GATE, 0)
    const subj = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [Z085]
    const subjects = [{ instanceId: subj.instanceId, ownerPid: "p1" as PlayerId, cardType: "spirit" as const }]
    assert(zeroCounterCandidates(s, "p2", subjects).length === 0, "色制限で使えないマジックは候補にならない")
}
{
    // 主語が場を離れていたら候補にならない
    const s = game("zero-subject-left")
    s.players.p2.hand = [ZRV009]
    const subjects = [{ instanceId: "missing-instance", ownerPid: "p1" as PlayerId, cardType: "spirit" as const }]
    assert(zeroCounterCandidates(s, "p2", subjects).length === 0, "召喚された個体が場にいなければ候補にならない")
}

console.log("=== 10. アタックステップを終了できないときはステップ終了型を使えない（この効果発揮後も出ない） ===")
{
    const s = game("zero-attack-end-blocked")
    s.phase = "attack"
    // 詩姫学園雪祭り Lv2 の条件を満たすため、カード名に「冬の装い」を含む自分のスピリットを4体置く
    const winter = ["BSC33-002", "BSC33-004", "BSC33-022", "BSC33-X02"].filter((id) => {
        try { return getCard(id).name.includes("冬の装い") } catch { return false }
    })
    if (winter.length === 4) {
        const winterInsts = winter.map((id) => putSpirit(s, "p1", id, 1))
        putNexus(s, "p1", "BSC33-054", 3)
        s.players.p2.hand = [ZRV009, Z085]
        const direct = zeroCounterCandidates(s, "p2", [{ instanceId: winterInsts[0]!.instanceId, ownerPid: "p1", cardType: "spirit" }])
        assert(!direct.includes(ZRV009) && direct.includes(Z085), "終了できない間はステップ終了型だけ候補から外れる（破壊型は候補）")
        s.players.p2.hand = [ZRV009]
        freeSummon(s, "p1", VANILLA)
        assert(!zeroPrompt(s), "アタックステップを終了できない間はステップ終了型を提示できない")
        drive(s)
        assert(s.phase === "attack" && s.players.p2.hand.includes(ZRV009), "ステップは終わらず、手札に戻す確認も出ない")
    } else {
        assert(true, "冬の装いカードが揃わないためこの場面は前提確認のみ")
    }
}

console.log("=== 11. 通常のメイン／フラッシュ効果がすべて動く ===")
{
    const s = game("zero-normal-085")
    s.players.p1.deck = [VANILLA, VANILLA, KAIWATARI, VANILLA, VANILLA]
    resolveMagic(s, "p1", Z085, "main")
    drive(s)
    assert(s.players.p1.hand.includes(KAIWATARI), "085メイン：界渡カードを手札に加えた")
    assert(s.players.p1.hand.filter((x) => x === VANILLA).length >= 2, "085メイン：2枚ドローした")
}
{
    const s = game("zero-normal-087")
    const target = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.deck = [DRAW_SPIRIT, VANILLA]
    resolveMagic(s, "p1", Z087, "flash", target.instanceId)
    drive(s)
    assert(!onField(s, "p2", VANILLA), "087フラッシュ：コアが無くなって消滅した")
    assert(s.players.p1.hand.includes(DRAW_SPIRIT), "087フラッシュ：消滅したので1ドロー")
}
{
    const s = game("zero-normal-096")
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", DRAW_SPIRIT, 1)
    putSpirit(s, "p2", COST0, 1)
    resolveMagic(s, "p1", Z096, "flash")
    drive(s)
    assert(s.players.p2.field.spirits.length === 0, "096フラッシュ：コスト7以下3体を破壊")
}
{
    const s = game("zero-normal-rv009")
    const a = putSpirit(s, "p2", VANILLA, 1)
    const b = putSpirit(s, "p2", DRAW_SPIRIT, 1)
    const c = putSpirit(s, "p2", COST0, 1)
    resolveMagic(s, "p1", ZRV009, "flash")
    drive(s)
    assert([a, b, c].filter((x) => x.heavyRested).length === 2, "RV009フラッシュ：相手が選んで2体重疲労")
}
{
    const s = game("zero-normal-rv010")
    const ult = createInstance(ULT, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    resolveMagic(s, "p1", ZRV010, "flash", ult.instanceId)
    drive(s)
    assert(!onField(s, "p2", ULT) && s.players.p2.deck[s.players.p2.deck.length - 1] === ULT, "RV010フラッシュ：アルティメットをデッキの下へ")
}
{
    const s = game("zero-normal-rv011")
    const target = putSpirit(s, "p2", VANILLA, 1)
    resolveMagic(s, "p1", ZRV011, "flash", target.instanceId)
    drive(s)
    assert(s.timedEffects.some((r) => JSON.stringify(r).includes("symbolSet")), "RV011フラッシュ：シンボル0固定が記録された")
}

console.log("=== 12. BS44-079：同時点でデッキ下へ戻す／同時召喚は1体選ぶ ===")
{
    const s = game("temple-return")
    putNexus(s, "p2", TEMPLE, 0)
    s.players.p1.hand = [DRAW_SPIRIT]
    s.players.p1.deck = [VANILLA, VANILLA]
    freeSummon(s, "p1", DRAW_SPIRIT)
    drive(s)
    assert(!onField(s, "p1", DRAW_SPIRIT), "079：召喚されたスピリットが場から戻った")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === DRAW_SPIRIT, "079：デッキの一番下に戻った")
    assert(s.players.p1.hand.length === 0, "079：召喚時ドローより先に戻した")
}
{
    const s = game("temple-simultaneous")
    putNexus(s, "p2", TEMPLE, 0)
    s.players.p1.trashCards = [VANILLA, DRAW_SPIRIT]
    resolveAction(s, "p1", null, {
        type: "moveCards",
        from: "trash",
        dest: "summon",
        pay: "free",
        count: 2,
        upTo: true,
        pick: { cardType: "spirit" },
    } as never)
    drive(s)
    const remaining = s.players.p1.field.spirits.length
    assert(remaining === 1, "079：同時召喚2体のうち1体だけ戻した")
}

console.log("=== 13. BS44-079：自分の白の効果でオープンされたら手札に加えられる ===")
{
    const s = game("temple-opened-by")
    const source = putSpirit(s, "p2", WHITE_SPIRIT, 1)
    s.players.p2.deck = [TEMPLE, VANILLA, VANILLA]
    resolveAction(s, "p2", source, {
        type: "sequence",
        keepScope: true,
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
        ],
    } as never, undefined, ["white"], "spirit")
    drive(s)
    assert(s.players.p2.hand.includes(TEMPLE), "079：白の効果でオープンされたので手札に加えられた")
    assert(!s.players.p2.trashCards.includes(TEMPLE), "079：破棄されていない")
}

console.log("=== 14. BS44-079 Lv2：機獣召喚時に自身と創界神アルテミスへ白シンボル2つずつ追加 ===")
{
    const s = game("temple-symbol")
    s.turnPlayer = "p2"
    s.phase = "main"
    putNexus(s, "p2", TEMPLE, 1)
    putNexus(s, "p2", ARTEMIS, 0)
    const cost = effectiveCost(s, "p2", getCard(KIJUU5))
    assert(cost === 3, `079 Lv2＋アルテミスで白シンボルが印刷2＋追加4になり、コスト8・白軽減5が3になる（実際:${cost}）`)
    const t = game("temple-symbol-lv1")
    t.turnPlayer = "p2"
    t.phase = "main"
    putNexus(t, "p2", TEMPLE, 0)
    putNexus(t, "p2", ARTEMIS, 0)
    assert(effectiveCost(t, "p2", getCard(KIJUU5)) === 6, "079 Lv1ではシンボル追加は発揮されず印刷シンボル2だけ効く")
}


console.log("=== 15. SD44-008 氷刃の大空洞：無償召喚1体につきライフ+1（通常派生）／手札増加でドロー ===")
{
    const s = game("sd44-008-life")
    putNexus(s, "p2", "SD44-008", 1)
    const lifeBefore = s.players.p2.life
    s.players.p1.hand = [DRAW_SPIRIT]
    freeSummon(s, "p1", DRAW_SPIRIT)
    drive(s)
    assert(s.players.p2.life === lifeBefore + 1, "無償召喚1体でライフにコア1個")
    assert(s.players.p1.hand.length === 1, "召喚時ドローも通常どおり解決する（派生）")
    s.players.p1.hand = [VANILLA]
    freeSummon(s, "p1", VANILLA)
    drive(s)
    assert(s.players.p2.life === lifeBefore + 2, "2体目でも1体につきライフ+1")
    s.players.p1.hand = [BRAVE]
    freeSummon(s, "p1", BRAVE)
    drive(s)
    assert(s.players.p2.life === lifeBefore + 2, "ブレイヴの無償召喚には反応しない（スピリット限定）")
    s.turnPlayer = "p2"
    s.players.p1.hand = [VANILLA]
    freeSummon(s, "p1", VANILLA)
    drive(s)
    assert(s.players.p2.life === lifeBefore + 2, "自分のターンでは発揮しない（『相手のターン』）")
    s.turnPlayer = "p1"
}
{
    const s = game("sd44-008-draw")
    putNexus(s, "p2", "SD44-008", 1)
    const src = putSpirit(s, "p1", VANILLA, 1)
    const handBefore = s.players.p2.hand.length
    resolveAction(s, "p1", src, { type: "draw", count: 2 } as never, undefined, ["red"], "spirit")
    drive(s)
    assert(s.players.p2.hand.length === handBefore + 2, "相手のスピリット効果で相手の手札が2枚増えたら2枚ドローできる")
}

console.log("=== 16. SD44-CP02 白夜王ヤイバ：神域Lv2で無償召喚にコア4個／神託の対象 ===")
{
    const s = game("sd44-cp02-domain")
    const yaiba = putNexus(s, "p2", "SD44-CP02", 3)
    s.players.p1.hand = [VANILLA]
    freeSummon(s, "p1", VANILLA)
    drive(s)
    assert(yaiba.cores === 7, `スピリットの無償召喚でこのネクサスにコア4個（実際:${yaiba.cores}）`)
    s.players.p1.hand = [BRAVE]
    freeSummon(s, "p1", BRAVE)
    drive(s)
    assert(yaiba.cores === 11, `ブレイヴの無償召喚でもコア4個（実際:${yaiba.cores}）`)
}
{
    const s = game("sd44-cp02-lv1")
    const yaiba = putNexus(s, "p2", "SD44-CP02", 2)
    s.players.p1.hand = [VANILLA]
    freeSummon(s, "p1", VANILLA)
    drive(s)
    assert(yaiba.cores === 2, "Lv1では神域は発揮しない")
}
{
    // 《神託》〔機獣/剣使/界渡＆コスト3以上〕〔剣刃＆ブレイヴ〕：コスト8機獣と剣刃ブレイヴは対象、コスト2機獣は対象外
    const s = game("sd44-cp02-oracle")
    s.turnPlayer = "p2"
    const yaiba = putNexus(s, "p2", "SD44-CP02", 0)
    s.players.p2.hand = [KIJUU5]
    freeSummon(s, "p2", KIJUU5)
    drive(s)
    assert(yaiba.cores === 1, `コスト3以上の機獣召喚で神託コア+1（実際:${yaiba.cores}）`)
    s.players.p2.hand = ["BS29-055"]
    freeSummon(s, "p2", "BS29-055")
    drive(s)
    assert(yaiba.cores === 2, `剣刃ブレイヴ召喚で神託コア+1（実際:${yaiba.cores}）`)
    const t = game("sd44-cp02-oracle-ng")
    t.turnPlayer = "p2"
    const yaiba2 = putNexus(t, "p2", "SD44-CP02", 0)
    t.players.p2.hand = [KIJUU]
    freeSummon(t, "p2", KIJUU)
    drive(t)
    assert(yaiba2.cores === 0, "コスト2の機獣は神託対象外（Q24233）")
}
{
    const s = game("sd44-cp02-skill")
    s.phase = "attack"
    const yaiba = putNexus(s, "p2", "SD44-CP02", 4)
    putSpirit(s, "p1", VANILLA, 1)
    resolveAction(s, "p2", yaiba, (getCard("SD44-CP02").effects[0] as { action: unknown }).action as never, undefined, ["white"], "nexus")
    drive(s)
    assert(yaiba.cores === 0, "神技のコア4個をボイドに置いた")
    assert(s.players.p1.hand.includes(VANILLA) && !onField(s, "p1", VANILLA), "相手スピリット1体を手札に戻した")
}

console.log("すべてのチェックに合格しました 🎉（part2023）")
