// smoke パート2135（BS51 u05：F51-7 相手の効果でフィールドを離れるとき＋BS51-020・BS51-023。BS51_PLAN_basic.md・Q8051・Q8055）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { flushBounces } from "../../server/src/logic/bounce"

const BS51_020 = "BS51-020" // 冥府石像ボーン・ガルグイユ（紫・スピリット・コスト4・天渡/無魔）
const BS51_023 = "BS51-023" // 冥府烏人セギュール（紫・スピリット・コスト4・無魔）
const MUMA_LOW = "BS51-019" // ボーン・ジェヴォーダン（紫・スピリット・コスト3・無魔）
const MUMA_HIGH = "BS51-RV002" // 冥府三巨頭ザンデ・ミリオン（紫・スピリット・コスト8・天渡/無魔）
const SHEEP = "BS37-047" // グロリアス・シープ -機人モード-（白・スピリット・コスト8・手札/デッキ戻り限定）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS51_020).name === "冥府石像ボーン・ガルグイユ" && getCard(BS51_020).cost === 4, "BS51-020 確認")
    assert(getCard(BS51_023).name === "冥府烏人セギュール" && getCard(BS51_023).cost === 4, "BS51-023 確認")
    assert(getCard(MUMA_LOW).name === "ボーン・ジェヴォーダン" && getCard(MUMA_LOW).cost === 3, "BS51-019 確認")
    assert(getCard(MUMA_HIGH).name === "冥府三巨頭ザンデ・ミリオン" && getCard(MUMA_HIGH).cost === 8, "BS51-RV002 確認")
    assert(getCard(SHEEP).name === "グロリアス・シープ -機人モード-", "BS37-047 確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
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

function passAllFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard < 10) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
        guard++
    }
}

type LeaveMode = "destroy" | "vanish" | "hand" | "tegamoto" | "deckBottom" | "excludedByVanish" | "excludedByBounce"

// 相手（p2）の効果で p1 のスピリットを各離れ方で離す
function leaveByOpponent(s: GameState, target: ReturnType<typeof createInstance>, mode: LeaveMode): void {
    const oppSrc = put(s, "p2", VANILLA, 1)
    if (mode === "destroy") {
        resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 })
    } else if (mode === "vanish") {
        resolveAction(s, "p2", oppSrc, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2, filter: { kinds: ["spirit", "ultimate"] } })
    } else if (mode === "hand") {
        resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1 })
    } else if (mode === "tegamoto") {
        resolveAction(s, "p2", oppSrc, { type: "return", to: "tegamoto", count: 1 })
    } else if (mode === "deckBottom") {
        resolveAction(s, "p2", oppSrc, { type: "return", to: "deckBottom", count: 1 })
    } else if (mode === "excludedByVanish") {
        resolveAction(s, "p2", oppSrc, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2, vanishTo: "excluded", filter: { kinds: ["spirit", "ultimate"] } })
    } else {
        // bounceRedirect で除外へ振り替えられた戻し経路（bounce.ts の w.to === "excluded"）
        target.waiting = { kind: "return", event: target.instanceId, to: "excluded", byOpponent: true, sourcePid: "p2", sourceType: "spirit", sourceInstanceId: oppSrc.instanceId, sourceCardId: oppSrc.cardId, bounceRedirect: true }
        flushBounces(s)
    }
}

console.log("=== 1. BS51-023-e2（onLeaveField＋selfLeftByOpponentEffect）：離れ方6種＋除外2経路で各1回だけ誘発 ===")
{
    const modes: LeaveMode[] = ["destroy", "vanish", "hand", "tegamoto", "deckBottom", "excludedByVanish", "excludedByBounce"]
    for (const mode of modes) {
        const s = game(`023-e2-${mode}`)
        const seg = put(s, "p1", BS51_023, 1)
        s.players.p2.hand = [VANILLA, VANILLA]
        const p1DeckBefore = s.players.p1.deck.length
        const p1HandBefore = s.players.p1.hand.length
        const p2HandBefore = s.players.p2.hand.length
        leaveByOpponent(s, seg, mode)
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === seg.instanceId), `BS51-023 (${mode}): フィールドを離れたこと`)
        // 手札戻しは自身が手札に入るので +2（自身1＋ドロー1）、それ以外は +1（ドロー1）
        // デッキ下戻しは自身がデッキへ +1 された後にドロー -1 なので正味 0
        const expectedHandDelta = mode === "hand" ? 2 : 1
        const expectedDeckDelta = mode === "deckBottom" ? 0 : -1
        assert(s.players.p1.deck.length === p1DeckBefore + expectedDeckDelta, `BS51-023 (${mode}): 1回だけ1枚ドローしたこと (delta=${s.players.p1.deck.length - p1DeckBefore})`)
        assert(s.players.p1.hand.length === p1HandBefore + expectedHandDelta, `BS51-023 (${mode}): 手札枚数が一致すること`)
        assert(s.players.p2.hand.length === p2HandBefore - 1, `BS51-023 (${mode}): 相手が1回だけ手札1枚を破棄したこと (delta=${p2HandBefore - s.players.p2.hand.length})`)
        if (mode === "tegamoto") assert(s.players.p1.tegamoto.includes(BS51_023), "BS51-023 (tegamoto): 手元に置かれたこと")
        if (mode === "excludedByVanish" || mode === "excludedByBounce") assert(s.players.p1.excludedCards.includes(BS51_023), `BS51-023 (${mode}): 除外されたこと`)
    }
}

console.log("=== 2. BS51-023-e2：自分の効果・バトル破壊では誘発しない／任意を断ると相手も破棄しない ===")
{
    // 自分の効果で破壊
    const s1 = game("023-e2-own-destroy")
    const seg1 = put(s1, "p1", BS51_023, 1)
    s1.players.p2.hand = [VANILLA]
    const deck1 = s1.players.p1.deck.length
    resolveAction(s1, "p1", seg1, { type: "destroy", side: "own", count: 1 })
    assert(s1.players.p1.deck.length === deck1 && s1.players.p2.hand.length === 1, "BS51-023: 自分の効果で破壊されても誘発しない")

    // バトルの破壊
    const s2 = game("023-e2-battle")
    s2.phase = "attack"
    const seg2 = put(s2, "p1", BS51_023, 1) // BP3000
    const blocker = put(s2, "p2", MUMA_HIGH, 1) // BP7000
    s2.players.p2.hand = [VANILLA]
    const deck2 = s2.players.p1.deck.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: seg2.instanceId }) === null, "バトル用アタック")
    passAllFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    passAllFlash(s2)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === seg2.instanceId), "バトルで破壊されたこと")
    assert(s2.players.p1.deck.length === deck2 && s2.players.p2.hand.length === 1, "BS51-023: バトル破壊では誘発しない")

    // 対話ありで任意ドローを断る
    const s3 = game("023-e2-decline", true)
    const seg3 = put(s3, "p1", BS51_023, 1)
    s3.players.p2.hand = [VANILLA]
    const deck3 = s3.players.p1.deck.length
    leaveByOpponent(s3, seg3, "tegamoto")
    assert(s3.pendingChoice !== null && s3.pendingChoice.pid === "p1" && s3.pendingChoice.optional === true, "BS51-023: 任意ドローの確認が出ること")
    assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "任意を断る")
    assert(s3.players.p1.deck.length === deck3 && s3.players.p2.hand.length === 1, "BS51-023: ドローを断れば相手は手札を破棄しない")
}

console.log("=== 3. BS51-020-e1（fieldEvent＋alsoOnReturnByOpponent）：離れ方6種＋除外2経路で各1回だけ誘発 ===")
{
    const modes: LeaveMode[] = ["destroy", "vanish", "hand", "tegamoto", "deckBottom", "excludedByVanish", "excludedByBounce"]
    for (const mode of modes) {
        const s = game(`020-e1-${mode}`)
        put(s, "p1", BS51_020, 1)
        const victim = put(s, "p1", MUMA_LOW, 1) // コスト3・無魔
        s.players.p1.hand = [MUMA_HIGH] // コスト8・無魔
        const deckBefore = s.players.p1.deck.length
        const reserveBefore = s.players.p1.reserve
        // 相手効果で victim だけを狙う（BS51-020 は場に残す）
        if (mode === "excludedByBounce") {
            const oppSrc = put(s, "p2", VANILLA, 1)
            victim.waiting = { kind: "return", event: victim.instanceId, to: "excluded", byOpponent: true, sourcePid: "p2", sourceType: "spirit", sourceInstanceId: oppSrc.instanceId, sourceCardId: oppSrc.cardId, bounceRedirect: true }
            flushBounces(s)
        } else {
            // BS51-020 自身が離れる場合でも発火するので、victim 1体だけ置いて BS51-020 自身を離しても良いが、ここでは BS51-020 自身（コスト4・無魔）を離す
            s.players.p1.field.spirits = [victim]
            const garg = put(s, "p1", BS51_020, 1)
            s.players.p1.field.spirits = [garg]
            leaveByOpponent(s, garg, mode)
        }
        const summonedHigh = s.players.p1.field.spirits.filter((x) => x.cardId === MUMA_HIGH)
        assert(summonedHigh.length === 1, `BS51-020 (${mode}): コスト8の無魔が1体だけ召喚されたこと (count=${summonedHigh.length})`)
        const expectedDeckDelta = mode === "deckBottom" ? 0 : -1
        assert(s.players.p1.deck.length === deckBefore + expectedDeckDelta, `BS51-020 (${mode}): 召喚後に1回だけ1枚ドローしたこと (delta=${s.players.p1.deck.length - deckBefore})`)
        // 1コスト支払い＋召喚維持コア1個でリザーブは減り、離脱したスピリットのコア1個がリザーブに戻るため正味 -1
        assert(s.players.p1.reserve === reserveBefore - 1, `BS51-020 (${mode}): 1コスト支払って召喚したこと (reserve=${s.players.p1.reserve}, before=${reserveBefore})`)
    }
}

console.log("=== 4. BS51-020-e1：条件外（コスト7以上／無魔以外／手札にコスト6以下のみ／自分の効果・バトル破壊）は不発 ===")
{
    // 離れるのがコスト8の無魔（コスト6以下でない）
    const s1 = game("020-e1-cost7")
    put(s1, "p1", BS51_020, 2) // コア2個で消滅しにくくし、対象は高コスト側に限定
    const big = put(s1, "p1", MUMA_HIGH, 1) // コスト8・無魔
    s1.players.p1.hand = [MUMA_HIGH]
    const oppSrc1 = put(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", oppSrc1, { type: "destroy", count: 1, filter: { cost: { min: 7 } } })
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === big.instanceId), "コスト8無魔が破壊されたこと")
    assert(s1.players.p1.hand.length === 1, "BS51-020: コスト7以上の無魔が離れても召喚されない")

    // 離れるのが無魔以外（コスト1・バニラ）
    const s2 = game("020-e1-non-muma")
    put(s2, "p1", BS51_020, 1)
    const van = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [MUMA_HIGH]
    const oppSrc2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1, filter: { cost: { max: 2 } } })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === van.instanceId), "バニラが破壊されたこと")
    assert(s2.players.p1.hand.length === 1, "BS51-020: 無魔以外のスピリットが離れても召喚されない")

    // 手札に合わないカード（コスト3無魔）しか無い
    const s3 = game("020-e1-hand-mismatch")
    const garg3 = put(s3, "p1", BS51_020, 1)
    s3.players.p1.hand = [MUMA_LOW] // コスト3（7/8/9ではない）
    const deck3 = s3.players.p1.deck.length
    leaveByOpponent(s3, garg3, "destroy")
    assert(s3.players.p1.field.spirits.length === 0 && s3.players.p1.deck.length === deck3, "BS51-020: 手札にコスト7/8/9の無魔が無ければ召喚もドローもしない")

    // 自分の効果で破壊
    const s4 = game("020-e1-own-effect")
    const garg4 = put(s4, "p1", BS51_020, 1)
    s4.players.p1.hand = [MUMA_HIGH]
    resolveAction(s4, "p1", garg4, { type: "destroy", side: "own", count: 1 })
    assert(s4.players.p1.hand.length === 1, "BS51-020: 自分の効果で破壊されても誘発しない")

    // バトル破壊
    const s5 = game("020-e1-battle")
    s5.phase = "attack"
    const garg5 = put(s5, "p1", BS51_020, 1) // BP4000
    const blocker5 = put(s5, "p2", MUMA_HIGH, 1) // BP7000
    s5.players.p1.hand = [MUMA_HIGH]
    assert(handleAction(s5, "p1", { type: "attack", instanceId: garg5.instanceId }) === null, "バトル用アタック")
    passAllFlash(s5)
    assert(handleAction(s5, "p2", { type: "block", instanceId: blocker5.instanceId }) === null, "ブロック")
    passAllFlash(s5)
    assert(!s5.players.p1.field.spirits.some((x) => x.instanceId === garg5.instanceId), "バトル破壊されたこと")
    assert(s5.players.p1.hand.length === 1, "BS51-020: バトル破壊では誘発しない")
}

console.log("=== 5. BS51-020-e2：コア0個の自分のスピリットすべてをBP+5000 ===")
{
    const s = game("020-e2-bp")
    put(s, "p1", BS51_020, 1)
    const zeroOwn = put(s, "p1", VANILLA, 0) // コア0個（基礎BP0） → +5000 = 5000
    const oneOwn = put(s, "p1", VANILLA, 1) // BP1000 のまま
    const zeroOpp = put(s, "p2", VANILLA, 0) // 相手なので BP0 のまま
    assert(effectiveBp(s, "p1", zeroOwn) === 5000, `BS51-020-e2: コア0個の自スピリットがBP+5000 (bp=${effectiveBp(s, "p1", zeroOwn)})`)
    assert(effectiveBp(s, "p1", oneOwn) === 1000, `BS51-020-e2: コア1個の自スピリットは上がらない (bp=${effectiveBp(s, "p1", oneOwn)})`)
    assert(effectiveBp(s, "p2", zeroOpp) === 0, `BS51-020-e2: コア0個の相手スピリットは上がらない (bp=${effectiveBp(s, "p2", zeroOpp)})`)
}

console.log("=== 6. BS51-023-e1：トラッシュ回収（無魔が相手の効果で破壊→戻る／バトル・自効果・消滅・非無魔→戻らない） ===")
{
    // 成立：相手の効果で無魔が破壊
    const s1 = game("023-e1-ok")
    s1.players.p1.trashCards = [BS51_023]
    const low1 = put(s1, "p1", MUMA_LOW, 1)
    leaveByOpponent(s1, low1, "destroy")
    assert(s1.players.p1.hand.includes(BS51_023) && !s1.players.p1.trashCards.includes(BS51_023), "BS51-023-e1: 相手の効果で無魔が破壊されたとき手札に戻る")

    // 不成立：無魔以外のスピリットが破壊
    const s2 = game("023-e1-non-muma")
    s2.players.p1.trashCards = [BS51_023]
    const van2 = put(s2, "p1", VANILLA, 1)
    leaveByOpponent(s2, van2, "destroy")
    assert(s2.players.p1.trashCards.includes(BS51_023) && !s2.players.p1.hand.includes(BS51_023), "BS51-023-e1: 無魔以外の破壊では戻らない")

    // 不成立：相手の効果で消滅（破壊ではない）
    const s3 = game("023-e1-vanish")
    s3.players.p1.trashCards = [BS51_023]
    const low3 = put(s3, "p1", MUMA_LOW, 1)
    leaveByOpponent(s3, low3, "vanish")
    assert(s3.players.p1.trashCards.includes(BS51_023) && !s3.players.p1.hand.includes(BS51_023), "BS51-023-e1: 消滅では戻らない")

    // 不成立：自分の効果で破壊
    const s4 = game("023-e1-own")
    s4.players.p1.trashCards = [BS51_023]
    const low4 = put(s4, "p1", MUMA_LOW, 1)
    resolveAction(s4, "p1", low4, { type: "destroy", side: "own", count: 1 })
    assert(s4.players.p1.trashCards.includes(BS51_023) && !s4.players.p1.hand.includes(BS51_023), "BS51-023-e1: 自分の効果の破壊では戻らない")

    // 不成立：バトル破壊
    const s5 = game("023-e1-battle")
    s5.phase = "attack"
    s5.players.p1.trashCards = [BS51_023]
    const low5 = put(s5, "p1", MUMA_LOW, 1) // BP3000
    const blocker5 = put(s5, "p2", MUMA_HIGH, 1) // BP7000
    assert(handleAction(s5, "p1", { type: "attack", instanceId: low5.instanceId }) === null, "バトル用アタック")
    passAllFlash(s5)
    assert(handleAction(s5, "p2", { type: "block", instanceId: blocker5.instanceId }) === null, "ブロック")
    passAllFlash(s5)
    assert(s5.players.p1.trashCards.includes(BS51_023) && !s5.players.p1.hand.includes(BS51_023), "BS51-023-e1: バトル破壊では戻らない")
}

console.log("=== 7. 「手札/デッキに戻ったとき」のカード（BS37-047）は手元・除外では誘発しない ===")
{
    // 手札戻しでは誘発する
    const s1 = game("sheep-hand")
    const sheep1 = put(s1, "p1", SHEEP, 1)
    s1.players.p1.hand = [SHEEP]
    leaveByOpponent(s1, sheep1, "hand")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === SHEEP), "BS37-047: 手札戻しでは召喚される")

    // 手元戻しでは誘発しない
    const s2 = game("sheep-tegamoto")
    const sheep2 = put(s2, "p1", SHEEP, 1)
    s2.players.p1.hand = [SHEEP]
    leaveByOpponent(s2, sheep2, "tegamoto")
    assert(s2.players.p1.field.spirits.length === 0 && s2.players.p1.hand.includes(SHEEP), "BS37-047: 手元戻しでは誘発しない")

    // 除外（bounceRedirect 経路）では誘発しない
    const s3 = game("sheep-excluded")
    const sheep3 = put(s3, "p1", SHEEP, 1)
    s3.players.p1.hand = [SHEEP]
    leaveByOpponent(s3, sheep3, "excludedByBounce")
    assert(s3.players.p1.field.spirits.length === 0 && s3.players.p1.hand.includes(SHEEP), "BS37-047: 除外では誘発しない")
}

console.log("すべてのチェックに合格しました 🎉（part2135）")
