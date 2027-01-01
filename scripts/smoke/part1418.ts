// smoke パート1418（BS33 u06：F11 moveCards.fullReduction／F12 selfSummonCost millDeckUpTo／F13 costMod notOnlyColor＋effectSummonOnly）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { payingMillDeckCountAffordable, payingMillDeckMax, payingStageNeeds, type PayingState } from "../../public/src/ui/paying"
import { setCardDb } from "../../public/src/renderer"
import { setCardLookup } from "../../shared/cardDb"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"

setCardDb([...CARD_DB.values()])
setCardLookup(getCard)

const KURAMA = "BS33-017" // 闇修験クラマ（紫・スピリット・コスト5）
const KOBUSHI = "BS33-018" // 式鬼神コブシ（紫・スピリット・コスト6、トラッシュでコスト3・軽減紫2）
const SHISHIEN = "BS33-019" // 紫煙獅子（紫・スピリット・コスト6・軽減紫3）
const ONIIWA = "BS33-063" // 鬼岩要塞（紫・ネクサス・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PURPLE_RED = "BS09-018" // 暗空の勇者皇ザンバ（紫/赤・スピリット・コスト6）
const RED_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KURAMA).name === "闇修験クラマ" && getCard(KURAMA).type === "spirit" && getCard(KURAMA).cost === 5, "KURAMAはBS33-017")
    assert(getCard(KOBUSHI).name === "式鬼神コブシ" && getCard(KOBUSHI).type === "spirit" && getCard(KOBUSHI).cost === 6, "KOBUSHIはBS33-018")
    assert(getCard(SHISHIEN).name === "紫煙獅子" && getCard(SHISHIEN).type === "spirit" && getCard(SHISHIEN).cost === 6, "SHISHIENはBS33-019")
    assert(getCard(ONIIWA).name === "鬼岩要塞" && getCard(ONIIWA).type === "nexus" && getCard(ONIIWA).cost === 6, "ONIIWAはBS33-063")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAは赤コスト1")
    assert(getCard(PURPLE_RED).name === "暗空の勇者皇ザンバ" && getCard(PURPLE_RED).colors.includes("purple") && getCard(PURPLE_RED).colors.includes("red"), "PURPLE_REDは紫赤多色")
    assert(getCard(RED_BRAVE).name === "剣鎧竜バスター・ドラゴン" && getCard(RED_BRAVE).type === "brave", "RED_BRAVEは赤ブレイヴ")
    assert(getCard(RED_ULT).name === "アルティメット・ドラグサウルス" && getCard(RED_ULT).type === "ultimate", "RED_ULTは赤アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F11: moveCards.fullReduction（BS33-017 闇修験クラマ） ===")
{
    // 1a. 動く場面：ソウルコアが自分のトラッシュにあるとき、紫シンボル1つでも軽減2すべてを満たしてコスト1＋維持1＝2コアで召喚できる
    const s = game("f11-ok")
    const kurama = put(s, "p1", KURAMA, 1)
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    s.players.p1.reserve = 2
    s.players.p1.trashCards = [KOBUSHI]
    handleAction(s, "p1", { type: "nextPhase" })
    const err = handleAction(s, "p1", { type: "attack", instanceId: kurama.instanceId })
    assert(err === null, `アタック成功 (${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KOBUSHI), "全軽減によりコスト1＋維持1＝2コアでコブシが召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KURAMA), "クラマを消滅させずに残せる")
    assert(s.players.p1.reserve === 0, `リザーブが2→0になった (actual=${s.players.p1.reserve})`)
    assert(s.players.p1.trashCards.length === 0, "トラッシュからコブシが移動した")
}
{
    // 1b. 動かない場面：ソウルコアがリザーブにあるとき、全軽減にならずコスト2＋維持1＝3必要なのでリザーブ1＋場1＝合計2では召喚できない
    const s = game("f11-no-soul-trash")
    const kurama = put(s, "p1", KURAMA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 1
    s.players.p1.trashCards = [KOBUSHI]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kurama.instanceId })
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === KOBUSHI), "ソウルコアがリザーブなので全軽減にならず、合計2コアでは召喚できない")
    assert(s.players.p1.trashCards.includes(KOBUSHI), "コブシはトラッシュに残る")
}
{
    // 1c. 動かない場面：コスト5紫・紫以外・アルティメットは候補にならない
    const s = game("f11-filter-out")
    const kurama = put(s, "p1", KURAMA, 1)
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    s.players.p1.reserve = 10
    s.players.p1.trashCards = [KURAMA, VANILLA, RED_ULT]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kurama.instanceId })
    assert(s.players.p1.field.spirits.length === 1, "コスト5紫・赤スピリット・アルティメットはいずれも召喚されない")
}

console.log("=== 2. F12: selfSummonCost mode:millDeckUpTo（BS33-019 紫煙獅子） ===")
{
    // 2a. 動く場面：3枚破棄でコスト6→3、さらに紫シンボル2つで軽減して支払い1＋維持1＝2コアで召喚できる（Q5521）
    const s = game("f12-mill3")
    put(s, "p1", KURAMA, 1)
    put(s, "p1", KOBUSHI, 1)
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.reserve = 2
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, millDeckCount: 3 })
    assert(err === null, `3枚破棄＋軽減2で召喚成功 (${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHISHIEN), "紫煙獅子が場に出た")
    assert(s.players.p1.deck.length === deckBefore - 3, "デッキが3枚減った")
    assert(s.players.p1.trashCards.length === 3, "トラッシュに3枚置かれた")
    assert(s.players.p1.reserve === 0, `支払い1＋維持1＝2コア消費 (actual=${s.players.p1.reserve})`)
}
{
    // 2b. 動く場面：1枚だけ破棄してコスト5→軽減2で支払い3＋維持1＝4コアで召喚できる
    const s = game("f12-mill1")
    put(s, "p1", KURAMA, 1)
    put(s, "p1", KOBUSHI, 1)
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.reserve = 4
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, millDeckCount: 1 })
    assert(err === null, `1枚破棄で召喚成功 (${err})`)
    assert(s.players.p1.trashCards.length === 1, "トラッシュに1枚置かれた")
    assert(s.players.p1.reserve === 0, `支払い3＋維持1＝4コア消費 (actual=${s.players.p1.reserve})`)
}
{
    // 2c. 動かない場面：4枚破棄は上限3を超えてエラー（デッキは減らない）
    const s = game("f12-mill4")
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.reserve = 10
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, millDeckCount: 4 })
    assert(err !== null, "4枚破棄は上限超えで拒否される")
    assert(s.players.p1.deck.length === deckBefore, "エラー時はデッキが減らない")
}
{
    // 2d. 動かない場面：召喚できないコストになる枚数は選べず、破棄も起きない（Q5530）
    const s = game("f12-unpayable")
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.reserve = 2
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, millDeckCount: 2 })
    assert(err !== null, "支払えないコストになる2枚破棄は拒否される")
    assert(s.players.p1.deck.length === deckBefore, "召喚できない枚数ではデッキ破棄も起きない")
    assert(s.players.p1.hand.includes(SHISHIEN), "紫煙獅子は手札に残る")
}
{
    // 2e. 動かない場面：デッキ0枚では破棄できず、破棄なしならコスト6のまま召喚できる
    const s = game("f12-empty-deck")
    s.players.p1.deck = []
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.reserve = 7
    const err1 = handleAction(s, "p1", { type: "summon", handIndex: 0, millDeckCount: 1 })
    assert(err1 !== null, "デッキ0枚では1枚破棄できない")
    const err2 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err2 === null, `破棄なしならコスト6＋維持1＝7コアで召喚できる (${err2})`)
    assert(s.players.p1.reserve === 0, "コスト6＋維持1＝7コア消費")
}

console.log("=== 3. F13: costMod notOnlyColor＋effectSummonOnly（BS33-019 紫煙獅子 Lv2-3） ===")
{
    // 3a. 動く場面：Lv2紫煙獅子が場にいるとき、効果で紫以外のスピリットを無償召喚すると5コスト余分が掛かる
    const s = game("f13-effect-spirit")
    put(s, "p2", SHISHIEN, 2) // 相手のLv2紫煙獅子（お互い対象）
    s.players.p1.hand = [VANILLA]
    s.players.p1.reserve = 5
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 }, undefined)
    assert(s.players.p1.field.spirits.length === 0, "維持1＋余分5＝6必要なのでリザーブ5では召喚できない")

    s.players.p1.reserve = 6
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 }, undefined)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "リザーブ6なら5コスト余分＋維持1を払って召喚できる")
    assert(s.players.p1.reserve === 0, `余分5＋維持1＝6消費 (actual=${s.players.p1.reserve})`)
}
{
    // 3b. 動く場面：効果で紫以外のスピリット2体を同時に無償召喚するとき、余分は合計5コストだけ（Q5524。自分のLv2紫煙獅子でも効く）
    const s = game("f13-batch-2")
    put(s, "p1", SHISHIEN, 2)
    s.players.p1.hand = [VANILLA, VANILLA]
    s.players.p1.reserve = 7 // 維持1×2 + 余分5 = 7
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 2 }, undefined)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === VANILLA).length === 2, "同時2体召喚は余分合計5コスト＋維持2＝7コアで両方召喚できる")
    assert(s.players.p1.reserve === 0, `リザーブ7→0 (actual=${s.players.p1.reserve})`)
}
{
    // 3c. 動く場面：効果で紫以外のブレイヴを無償召喚するときも5コスト余分が掛かる
    const s = game("f13-effect-brave")
    put(s, "p2", SHISHIEN, 2)
    s.players.p1.hand = [RED_BRAVE]
    s.players.p1.reserve = 6 // 維持1 + 余分5 = 6
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 }, undefined)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RED_BRAVE), "赤ブレイヴの効果召喚でも5コスト余分を払って召喚できる")
    assert(s.players.p1.reserve === 0, `リザーブ6→0 (actual=${s.players.p1.reserve})`)
}
{
    // 3d. 動かない場面：通常のメインステップ召喚には掛からない
    const s = game("f13-normal-summon")
    put(s, "p2", SHISHIEN, 2)
    s.players.p1.hand = [VANILLA]
    s.players.p1.reserve = 2 // コスト1 + 維持1 = 2
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `通常召喚には5コスト余分は掛からない (${err})`)
    assert(s.players.p1.reserve === 0, "通常コスト1＋維持1＝2コアのみ消費")
}
{
    // 3e. 紫単色の効果召喚には掛からない。紫を含む多色は「紫以外」に入るので掛かる（Q8271・2027-01-01 ユーザー確認）
    const s = game("f13-purple-exempt")
    put(s, "p2", SHISHIEN, 2)
    s.players.p1.hand = [KOBUSHI, PURPLE_RED]
    s.players.p1.reserve = 2 // 維持1×2 のみ
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 2 }, undefined)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KOBUSHI), "紫単色の効果召喚には余分は掛からない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE_RED), "紫を含む多色カードの効果召喚には余分が掛かり、払えず召喚できない")
    assert(s.players.p1.reserve === 1, "紫単色の維持コア1個だけ消費")
}
{
    // 3f. 動かない場面：Lv1の紫煙獅子では掛からない
    const s = game("f13-lv1-off")
    put(s, "p2", SHISHIEN, 1) // Lv1
    s.players.p1.hand = [VANILLA]
    s.players.p1.reserve = 1 // 維持1のみ
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 }, undefined)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "Lv1の紫煙獅子では余分は掛からない")
    assert(s.players.p1.reserve === 0, "維持コア1個のみ消費")
}

console.log("=== 4. F12 クライアント支払い計算とAIの破棄枚数選択 ===")
{
    // 4a. クライアント：0〜3枚（デッキ残数上限）と Q5530 の召喚不能枚数の除外
    const s = game("f12-client-pay")
    s.players.p1.hand = [SHISHIEN, VANILLA]
    s.players.p1.deck = [VANILLA, VANILLA] // デッキ残り2枚 → 上限2
    s.players.p1.reserve = 6 // 0枚(コスト6+維持1=7)は不可、1枚(5+1=6)・2枚(4+1=5)は可
    const v = viewFor(s, { kind: "player", pid: "p1" })
    const basePay: PayingState = { handIndex: 0, assigned: {}, discardHandIndices: [], millPay: 0 }
    assert(payingMillDeckMax(v, basePay) === 2, `デッキ2枚なら上限2 (actual=${payingMillDeckMax(v, basePay)})`)
    assert(!payingMillDeckCountAffordable(v, basePay, 0), "Q5530：0枚破棄では召喚できないので選べない")
    assert(payingMillDeckCountAffordable(v, basePay, 1), "1枚破棄なら召喚できるので選べる")
    assert(payingMillDeckCountAffordable(v, basePay, 2), "2枚破棄なら召喚できるので選べる")
    assert(!payingMillDeckCountAffordable(v, basePay, 3), "デッキ上限超えの3枚は選べない")
    assert(payingStageNeeds(v, { ...basePay, millDeckCount: 2 }).cost === 4, "2枚破棄時の支払いコストは4")
    const nonMillPay: PayingState = { handIndex: 1, assigned: {}, discardHandIndices: [], millPay: 0 }
    assert(payingMillDeckMax(v, nonMillPay) === 0, "通常カードではデッキ破棄UIは出ない")
}
{
    // 4b. AI：支払えるうちで一番コストが下がる破棄枚数（3枚）を選んで召喚手を作る
    const s = game("f12-ai-pick")
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.reserve = 4 // 0〜2枚では払えず、3枚破棄（コスト3＋維持1＝4）でのみ召喚可
    const moves = enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "summon" && m.action.handIndex === 0)
    assert(moves.length > 0, "AIは3枚破棄で紫煙獅子の召喚手を列挙できる")
    assert(moves.every((m) => m.action.type === "summon" && m.action.millDeckCount === 3), "AIは最小コストの破棄枚数3を選ぶ")
}
{
    // 4c. AI：軽減でコスト0に届くときは余計に破棄しない（最小枚数を選ぶ）
    const s = game("f12-ai-min-mill")
    put(s, "p1", KOBUSHI, 1)
    put(s, "p1", KURAMA, 1)
    put(s, "p1", ONIIWA, 1) // 紫シンボル3 → 軽減3。3枚破棄でコスト0（6-3-3=0）
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.deck = [VANILLA, VANILLA] // デッキ2枚 → 2枚破棄が最小コスト1
    s.players.p1.reserve = 3
    const moves = enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "summon" && m.action.handIndex === 0)
    assert(moves.length > 0 && moves.every((m) => m.action.type === "summon" && m.action.millDeckCount === 2), "デッキ2枚なら2枚破棄を選ぶ")
}

console.log("=== 5. F12 効果召喚コスト支払い時の選択待ち（PendingChoice） ===")
{
    // 5a. 動く場面：効果でコストを払って召喚するとき枚数の選択待ちが出て、選んだ枚数だけ破棄されてコストが下がる
    const s = game("f12-effect-summon-choice")
    s.interactiveTargets = true
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.reserve = 7 // 0〜3枚すべて召喚可
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost" }, undefined)
    if (s.pendingChoice?.kind === "card") {
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "召喚するカード（紫煙獅子）を選べる")
    }
    assert(s.pendingChoice?.kind === "option", `破棄枚数の選択待ちが立つ (actual=${s.pendingChoice?.kind})`)
    assert((s.pendingChoice?.options?.length ?? 0) === 4, `0〜3枚の4択が出る (actual=${s.pendingChoice?.options?.join(",")})`)
    const err1 = handleAction(s, "p1", { type: "resolveChoice", option: "3枚破棄（コスト3）" })
    assert(err1 === null, `3枚破棄の選択が通る (${err1})`)
    assert(s.players.p1.deck.length === 1 && s.players.p1.trashCards.length === 3, "デッキから3枚破棄された")
    if (s.pendingChoice?.kind === "option") {
        const err2 = handleAction(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" })
        assert(err2 === null, `置くコア選択が通る (${err2})`)
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHISHIEN), "紫煙獅子が効果召喚された")
    assert(s.players.p1.reserve === 3, `コスト3＋維持1＝4消費でリザーブ7→3 (actual=${s.players.p1.reserve})`)
}
{
    // 5b. 動く場面（Q5530）：召喚できなくなる枚数は選択肢に出ない
    const s = game("f12-effect-summon-q5530")
    s.interactiveTargets = true
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.reserve = 5 // 0枚(7)と1枚(6)は不可、2枚(5)と3枚(4)のみ可
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost" }, undefined)
    if (s.pendingChoice?.kind === "card") {
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "破棄すれば払える紫煙獅子が候補に出る")
    }
    assert(s.pendingChoice?.kind === "option", "破棄枚数の選択待ちが立つ")
    const opts = s.pendingChoice?.options ?? []
    assert(opts.length === 2 && opts.includes("2枚破棄（コスト4）") && opts.includes("3枚破棄（コスト3）"), `召喚可能な2〜3枚のみ選択肢に出る (actual=${opts.join(",")})`)
    const err = handleAction(s, "p1", { type: "resolveChoice", option: "2枚破棄（コスト4）" })
    assert(err === null, `2枚破棄で召喚完了 (${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHISHIEN), "2枚破棄で紫煙獅子が召喚された")
    assert(s.players.p1.deck.length === 2 && s.players.p1.reserve === 0, "デッキ2枚破棄・コスト4＋維持1＝5消費")
}
{
    // 5c. 動かない場面：コストを支払わない召喚では破棄枚数の選択待ちが出ない
    const s = game("f12-effect-summon-free")
    s.interactiveTargets = true
    s.players.p1.hand = [SHISHIEN]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.reserve = 1 // Lv1維持のみ
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1 }, undefined)
    assert(s.pendingChoice === null, "無償召喚では破棄枚数の選択待ちは出ない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHISHIEN), "そのまま無償召喚される")
    assert(s.players.p1.deck.length === 4, "デッキは破棄されない")
}

console.log("すべてのチェックに合格しました 🎉（part1418）")
