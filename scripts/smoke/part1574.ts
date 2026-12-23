// smoke パート1574（#1567：ownSpiritSummoned の summonedBy 絞り込みと、
// 解決完了の出来事 ownKeywordResolved（オープンしたカードのコスト合計・
// トラッシュに置かれたカード・途中で出た個体は発生源にならない）。docs/design/TWELVE_GODS.md §4.2 F）
// BS36-047・BS36-X05 は #1568 マージ後に実カードで確かめる（場面3〜6・10）。
// 場面8・9 のコスト合計の節は【フレンド】版が実カードに無いため一時エントリで確かめる
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FRIEND = "BSC28-007" // ［学園制服］センリ・タイガ（黄・コスト5・詩姫。）
const SHIJI5 = "BS24-045" // 歌姫ココ（黄・スピリット・コスト5・詩姫）
const MANGO = "BS39-036" // 果物女王マンゴスティナ（黄・コスト4・漂精。ソウルコアがある間召喚でコアを置く）
const ZOUSHOKU = "BS35-045" // 果物人ストロ・ベリィ（黄・コスト1・漂精。）
const ZOUSHOKU4 = "BS35-047" // 果物人リンゴスター（）
const HYOSEI2 = "BS01-006" // メラット（黄・スピリット・コスト2・漂精）
const HYOSEI3 = "BS01-083" // ラビクリスタ（スピリット・コスト3・漂精）
const HYOSEI4 = "BS06-055" // コットン・キャンデル（スピリット・コスト4・漂精）
const COST7 = "BS01-023" // 原始鳥フェニキオス（スピリット・コスト7）
const COST8 = "BS01-025" // 要塞龍ギガ（スピリット・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KYOHORN = "BS36-047" // 果物人キョ・ホーン（黄・コスト8・漂精。でオープンされたらコスト4扱い／発揮で合計以下を戻す）
const FROMAGE = "BS36-X05" // 美食の妖精姫フロマージュ（黄・コスト5・楽族。でオープンされたら無償召喚／で召喚したらトラッシュを戻す）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FRIEND).name === "［学園制服］センリ・タイガ" && getCard(FRIEND).family.includes("詩姫"), "FRIENDはセンリ・タイガ")
    assert(getCard(SHIJI5).cost === 5 && getCard(SHIJI5).family.includes("詩姫") && getCard(SHIJI5).type === "spirit", "SHIJI5はコスト5の詩姫スピリット")
    assert(getCard(MANGO).name === "果物女王マンゴスティナ", "MANGOはマンゴスティナ")
    assert(getCard(HYOSEI2).cost === 2 && getCard(HYOSEI2).family.includes("漂精"), "HYOSEI2はコスト2の漂精")
    assert(getCard(HYOSEI3).cost === 3 && getCard(HYOSEI3).family.includes("漂精"), "HYOSEI3はコスト3の漂精")
    assert(getCard(HYOSEI4).cost === 4 && getCard(HYOSEI4).family.includes("漂精"), "HYOSEI4はコスト4の漂精")
    assert(getCard(COST7).cost === 7 && getCard(COST8).cost === 8, "COST7/8はコスト7/8")
    assert(getCard(KYOHORN).cost === 8 && getCard(FROMAGE).cost === 5, "KYOHORNはコスト8、FROMAGEはコスト5")
}

function game(seed: string, deckTop: string[]): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = [...deckTop, ...Array.from({ length: 40 }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    if (withSoul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちに答え続ける。発動確認は approve で、ほかは先頭の候補・選択肢で答える
function settle(s: GameState, label: string, approve = true): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            // 発動確認を断るのは選択肢を選ばずに終える（スキップ）
            if (pc.options?.includes("発動する") && !approve) {
                assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, `${label}: 発動を断る（${pc.prompt}）`)
                continue
            }
            const opt = pc.options?.includes("発動する") ? "発動する" : pc.options?.[0]
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt ?? "" }) === null, `${label}: 選択肢に答える（${pc.prompt}）`)
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 }) === null, `${label}: カードを選ぶ（${pc.prompt}）`)
        } else if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates?.[0] ?? "" }) === null, `${label}: 対象を選ぶ（${pc.prompt}）`)
        } else {
            assert(false, `${label}: 想定外の選択待ち ${pc.kind}`)
            break
        }
    }
    assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

// 既存カードへ一時的にエントリを足す（BS36-047／BS36-X05 の節の形。終わったら戻す）
function withEntry<T>(cardId: string, entry: unknown, f: () => T): T {
    const card = getCard(cardId) as { effects: unknown[] }
    const saved = card.effects
    card.effects = [...saved, entry]
    try {
        return f()
    } finally {
        card.effects = saved
    }
}

// コスト合計の節（BS36-047-e2 と同じ形）。場面8・9 は【フレンド】版が実カードに無いため一時エントリで使う
const RETURN_BY_OPENED_TOTAL = {
    id: "smoke1574-return",
    kind: "fieldEvent",
    event: "ownKeywordResolved",
    levels: [1, 2, 3],
    keywordActivatedFilter: "zoushoku",
    action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"], maxCostAsOpenedTotal: true } },
}

console.log("=== 1. summonedBy：で召喚したときだけ誘発する（BS39-036） ===")
{
    const s = game("1574-summoned-by", [HYOSEI2, VANILLA])
    put(s, "p1", MANGO, 2, true) // Lv2・ソウルコアあり
    const zo = put(s, "p1", ZOUSHOKU, 1)
    fireSummonTrigger(s, "p1", zo)
    settle(s, "1")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === HYOSEI2)
    assert(summoned !== undefined, "1: で漂精が召喚された")
    assert(summoned!.cores >= 2, "1: 召喚されたスピリットにボイドからコア1個が置かれた")
}
console.log("=== 2. summonedBy：手札から召喚では誘発しない ===")
{
    const s = game("1574-summoned-by-hand", [])
    put(s, "p1", MANGO, 2, true)
    s.players.p1.hand = [HYOSEI2]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "2: 手札から召喚する")
    settle(s, "2")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === HYOSEI2)
    assert(summoned !== undefined, "2: 手札から召喚された")
    assert(summoned!.cores === 1, "2: コアは置かれない（維持コア1個のまま）")
}

console.log("=== 3. ownKeywordResolved：コスト3と4をオープンしたら7以下が対象（BS36-047、Q5919） ===")
{
    const s = game("1574-opened-total", [HYOSEI3, HYOSEI4])
    put(s, "p1", KYOHORN, 1) // Lv1・メインステップ自分のターン
    const zo = put(s, "p1", ZOUSHOKU4, 1)
    put(s, "p2", COST7, 1)
    put(s, "p2", COST8, 1)
    fireSummonTrigger(s, "p1", zo)
    settle(s, "3")
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === COST7), "3: コスト7（3+4以下）は手札に戻された")
    assert(s.players.p2.field.spirits.some((i) => i.cardId === COST8), "3: コスト8は対象にならない")
    assert(s.players.p2.hand.includes(COST7), "3: コスト7は相手の手札にある")
}

console.log("=== 4. ownKeywordResolved：オープンを断ったら誘発しない（BS36-047） ===")
{
    const s = game("1574-decline", [HYOSEI3, HYOSEI4])
    put(s, "p1", KYOHORN, 1)
    const zo = put(s, "p1", ZOUSHOKU4, 1)
    put(s, "p2", COST7, 1)
    fireSummonTrigger(s, "p1", zo)
    settle(s, "4", false)
    assert(s.players.p2.field.spirits.some((i) => i.cardId === COST7), "4: 断ったらコスト7は戻されない")
    assert(s.players.p1.deck[0] === HYOSEI3, "4: オープンもされていない")
}

console.log("=== 5. ownKeywordResolved：トラッシュに置かれたカードすべてを手札に戻す（BS36-X05） ===")
{
    const s = game("1574-trash-return", [HYOSEI2, COST8])
    put(s, "p1", FROMAGE, 2) // Lv2・解決前から場にいる
    s.players.p1.trashCards = [COST7] // 前からトラッシュにある札は戻らない
    const zo = put(s, "p1", ZOUSHOKU, 1)
    fireSummonTrigger(s, "p1", zo)
    settle(s, "5")
    assert(s.players.p1.hand.includes(COST8), "5: そのでトラッシュに置かれたカードは手札に戻った")
    assert(s.players.p1.trashCards.includes(COST7), "5: 前からトラッシュにあったカードは戻らない")
}

console.log("=== 6. ownKeywordResolved：途中で出た個体では戻せない（BS36-X05、Q5952） ===")
{
    const s = game("1574-midway-source", [FROMAGE, COST8])
    const zo = put(s, "p1", ZOUSHOKU, 1)
    fireSummonTrigger(s, "p1", zo)
    settle(s, "6")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === FROMAGE), "6: BS36-X05 がでオープンされて召喚された")
    assert(s.players.p1.trashCards.includes(COST8), "6: そののトラッシュは戻せない")
    assert(!s.players.p1.hand.includes(COST8), "6: 手札にも戻っていない")
}

console.log("=== 7. BSC28-007：このスピリットので召喚したときBP7000以下を破壊 ===")
{
    const s = game("1574-friend-destroy", [SHIJI5])
    s.phase = "attack"
    const me = put(s, "p1", FRIEND, 1)
    const weak = put(s, "p2", VANILLA, 1) // BP1000
    fireTrigger(s, "p1", me, "onAttack")
    settle(s, "7")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === SHIJI5), "7: で詩姫が召喚された")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === weak.instanceId), "7: BP7000以下の相手は破壊された")
}

console.log("=== 8. ownKeywordResolved：keywordRevealRest でデッキの上に戻してもオープンしたコスト合計に入る ===")
// BSC28-CP01 Lv2：このスピリットの【フレンド】でオープンされたカードはデッキの上に戻せる（§4.2 E）。
// オープンした札は開いた時点で記録されるため、戻した札（コスト8）も合計に入る
const RETURN_BY_OPENED_TOTAL_FRIEND = { ...RETURN_BY_OPENED_TOTAL, id: "smoke1574-return-friend", keywordActivatedFilter: "friend" }
withEntry(VANILLA, RETURN_BY_OPENED_TOTAL_FRIEND, () => {
    const s = game("1574-rest-deck-top", [COST8])
    s.phase = "attack"
    put(s, "p1", VANILLA, 1) // コスト合計の節の持ち主役
    const cp = put(s, "p1", "BSC28-CP01", 2) // Lv2
    put(s, "p2", COST8, 1)
    fireTrigger(s, "p1", cp, "onAttack")
    settle(s, "8")
    assert(s.players.p1.deck[0] === COST8, "8: オープンしたカード（コスト8）はデッキの上に戻った")
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === COST8), "8: コスト8（オープンした合計以下）は手札に戻された")
    assert(s.players.p2.hand.includes(COST8), "8: コスト8は相手の手札にある")
})

console.log("=== 9. ownKeywordResolved：もう1度の発揮でも1回ごとに起こる（keywordRepeat の内側） ===")
// BSC28-017 Lv2：このスピリットの【フレンド】発揮後、もう1度だけ発揮する。
// 1回目（コスト8をオープン）でコスト8、2回目（コスト7をオープン）でコスト7が戻る
withEntry(VANILLA, RETURN_BY_OPENED_TOTAL_FRIEND, () => {
    const s = game("1574-repeat-resolved", ["PX14-03", "BSC28-X01"])
    s.phase = "attack"
    put(s, "p1", VANILLA, 1)
    const tenma = put(s, "p1", "BSC28-017", 2) // Lv2
    put(s, "p2", COST8, 1)
    put(s, "p2", COST7, 1)
    fireTrigger(s, "p1", tenma, "onAttack")
    settle(s, "9")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "PX14-03"), "9: 1回目でコスト8の詩姫が召喚された")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === "BSC28-X01"), "9: 2回目でコスト7の詩姫が召喚された")
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === COST8), "9: 1回目の合計8でコスト8が手札に戻された")
    assert(!s.players.p2.field.spirits.some((i) => i.cardId === COST7), "9: 2回目の合計7でコスト7が手札に戻された")
})

console.log("=== 10. openedBy：BS36-047 はでオープンされたらコスト4扱いで召喚できる ===")
{
    const s = game("1574-kyohorn-costas", [KYOHORN, COST8])
    const zo = put(s, "p1", ZOUSHOKU4, 1) // コスト4以下の漂精を召喚できる
    fireSummonTrigger(s, "p1", zo)
    settle(s, "10")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === KYOHORN), "10: コスト8の BS36-047 がコスト4扱いで召喚された")
}

console.log("=== 11. BS39-036：手札から使うフラッシュで BP-3000、BP0を破壊して手元へ ===")
{
    const s = game("1574-mango-flash", [])
    const attacker = put(s, "p1", HYOSEI4, 1)
    const weak = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [MANGO]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "11: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "11: アタック宣言")
    s.priorityPlayer = "p1"
    const effectId = getCard(MANGO).effects.find((e) => e.kind === "handActivated")!.id
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId }) === null, "11: 手札から使う")
    settle(s, "11")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === weak.instanceId), "11: BP0になった相手は破壊された")
    assert(s.players.p1.tegamoto.includes(MANGO), "11: 使った BS39-036 は手元へ置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part1574）")
