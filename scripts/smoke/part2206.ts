// smoke パート2206（BS49 b04：WSB-3・WSB-4・WSB-5・WS-13 と BS49-028・BS49-034・BS49-XX01。Q7789・Q7872・Q7873）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    fireSummonTrigger,
    fireTrigger,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { effectiveBp } from "../../shared/rules/bp"
import { soulCoreToTrashBlocked } from "../../shared/rules/constraints"
import { canBlock } from "../../shared/block"
import { validateBlock, validatePaySources } from "../../server/src/logic/RuleValidator"

setCardLookup(getCard)

const C028 = "BS49-028" // 蜂人騎士コアシナ・ワスプA（緑・コスト3）
const C034 = "BS49-034" // 凸騎士カブドルム（緑・コスト5）
const CXX01 = "BS49-XX01" // 聖剣刃龍ゴウ・グレン（赤・コスト6）
const C022 = "BS49-022" // 白姫ドール†アルディラ†（紫・リザーブ2個ボイドのブロックコスト）
const C015 = "BS49-015" // ドール名称スピリット（BS49-022 連携用）

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const VANILLA_PURPLE = "BS01-028" // 紫バニラ（確認する）
const VANILLA_WHITE = "BS01-077" // 白バニラ（確認する）
const VANILLA_GREEN = "BS01-053" // 緑バニラ（確認する）
const VANILLA_YELLOW = "BS01-097" // 黄バニラ（確認する）
const VANILLA_BLUE = "BS01-121" // 青バニラ（確認する）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GW_WHITE = "BS47-X08" // 創界神トト（白・創界神ネクサス）
const SAGA_RED = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤・神話ブレイヴ・合体条件コスト4以上・BP+5000）
const SAGA_PURPLE = "BS48-076" // 神魔爪ゴッドネイル（紫1色・神話ブレイヴ）
const NORMAL_BRAVE = "BS10-061" // 通常ブレイヴ
const IMMUNE_SPIRIT = "BS04-043" // ワルキューレ・ヒルド（白・Lv1 BP4000・相手のスピリット/マジック効果を受けない）

// テスト用カード（実在カードをベースに最小限の差分で用意）
const T_RED_CARD = "TEST-2206-RED"
const T_PURPLE_CARD = "TEST-2206-PURPLE"
const T_WHITE_CARD = "TEST-2206-WHITE"
const T_GREEN_CARD = "TEST-2206-GREEN"
const T_YELLOW_CARD = "TEST-2206-YELLOW"
const T_BLUE_CARD = "TEST-2206-BLUE"
const T_RED_GREEN = "TEST-2206-RED-GREEN" // 赤・緑の2色スピリット
const T_BP5000 = "TEST-2206-BP5000"
const T_BP10000 = "TEST-2206-BP10000"
const T_HEAVY_ARMOR_RED = "TEST-2206-HEAVY-RED" // 【重装甲：赤】
const T_SUPER_ARMOR_RED = "TEST-2206-SUPER-RED" // 【超装甲：赤】
const T_HIGH_COND_BRAVE = "TEST-2206-HIGH-BRAVE" // 合体条件：コスト8以上の神話ブレイヴ

function registerTestCards(): void {
    const base = getCard(VANILLA_RED)
    const makeSpirit = (cardId: string, name: string, colors: CardData["colors"], bp: number, effects: CardData["effects"] = []): CardData => ({
        ...base,
        cardId,
        name,
        colors,
        cost: 4,
        reduction: [],
        levels: [{ level: 1, cores: 1, bp }],
        effects,
    })
    const baseBrave = getCard(SAGA_RED)
    const highCondBrave = {
        ...baseBrave,
        cardId: T_HIGH_COND_BRAVE,
        name: "テスト高条件神話ブレイヴ",
        braveCondition: { minCost: 8 },
        effects: [],
    } as CardData
    const defs: CardData[] = [
        makeSpirit(T_RED_CARD, "テスト赤", ["red"], 2000),
        makeSpirit(T_PURPLE_CARD, "テスト紫", ["purple"], 2000),
        makeSpirit(T_WHITE_CARD, "テスト白", ["white"], 2000),
        makeSpirit(T_GREEN_CARD, "テスト緑", ["green"], 2000),
        makeSpirit(T_YELLOW_CARD, "テスト黄", ["yellow"], 2000),
        makeSpirit(T_BLUE_CARD, "テスト青", ["blue"], 2000),
        makeSpirit(T_RED_GREEN, "テスト赤緑2色", ["red", "green"], 3000),
        makeSpirit(T_BP5000, "テストBP5000", ["white"], 5000),
        makeSpirit(T_BP10000, "テストBP10000", ["white"], 10000),
        makeSpirit(T_HEAVY_ARMOR_RED, "テスト重装甲赤", ["white"], 4000, [
            {
                id: "TEST-2206-HEAVY-RED-e1",
                kind: "keyword",
                keyword: "heavyArmor",
                levels: [1],
                colors: ["red"],
            },
        ]),
        makeSpirit(T_SUPER_ARMOR_RED, "テスト超装甲赤", ["white"], 4000, [
            {
                id: "TEST-2206-SUPER-RED-e1",
                kind: "keyword",
                keyword: "superArmor",
                levels: [1],
                colors: ["red"],
            },
        ]),
        highCondBrave,
    ]
    for (const d of defs) CARD_DB.set(d.cardId, d)
}

registerTestCards()

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachTestBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 10 && s.isFlashTiming && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

console.log("=== 0. カードデータ確認 ===")
{
    assert(getCard(C028).name === "蜂人騎士コアシナ・ワスプA" && getCard(C028).cost === 3, "BS49-028確認")
    assert(getCard(C034).name === "凸騎士カブドルム" && getCard(C034).cost === 5, "BS49-034確認")
    assert(getCard(CXX01).name === "聖剣刃龍ゴウ・グレン" && getCard(CXX01).cost === 6, "BS49-XX01確認")
    void VANILLA_PURPLE; void VANILLA_WHITE; void VANILLA_GREEN; void VANILLA_YELLOW; void VANILLA_BLUE
}

console.log("=== 1. WSB-3 & BS49-028-1: 手元フラッシュ召喚（有償）＋トラッシュ/手元表/手元裏から合計4枚除外 ===")
{
    // 1-1: 手元召喚はコストを支払う（軽減なしコスト3）。コア不足で不可、コア4(コスト3+維持1)で成立し、
    // 相手のトラッシュ(赤)・手元表(紫・白)・手元裏(中身は緑)の合計4枚を除外し、表向きの緑・黄・青は残る
    const sFail = game("028-1-cost-short")
    sFail.turnPlayer = "p2"
    sFail.players.p1.tegamoto = [C028]
    sFail.players.p1.reserve = 3 // コスト3＋維持1＝4が必要
    const attacker0 = putSpirit(sFail, "p2", VANILLA_RED, 1)
    assert(handleAction(sFail, "p2", { type: "attack", instanceId: attacker0.instanceId }) === null, "アタック開始")
    const failRes = handleAction(sFail, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, cores: 1, mode: { kind: "flashSummon", effectId: "BS49-028-e1" } })
    assert(failRes !== null, "028-1: コスト不足なら手元召喚できない")

    const s = game("028-1-ok")
    s.turnPlayer = "p2"
    s.players.p1.tegamoto = [C028]
    s.players.p1.reserve = 4 // コスト3＋維持1
    s.players.p2.trashCards = [T_RED_CARD, T_GREEN_CARD]
    s.players.p2.tegamoto = [T_PURPLE_CARD, T_WHITE_CARD, T_GREEN_CARD, T_YELLOW_CARD, T_BLUE_CARD]
    s.players.p2.tegamotoFaceDown = [T_GREEN_CARD] // 裏向きは緑でも色を問わず除外できる
    const attacker = putSpirit(s, "p2", VANILLA_RED, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック開始")
    const res = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, cores: 1, mode: { kind: "flashSummon", effectId: "BS49-028-e1" } })
    assert(res === null, `028-1: 手元召喚が成立 (${res})`)
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 3, `028-1: コスト3を支払い、維持コア1を置いた (reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C028), "028-1: コアシナ・ワスプAが場に出た")
    assert(s.players.p2.excludedCards.length === 4, `028-1: 3か所合計4枚が除外された (got ${s.players.p2.excludedCards.length})`)
    assert(s.players.p2.trashCards.length === 1 && s.players.p2.trashCards[0] === T_GREEN_CARD, "028-1: トラッシュの緑は残る")
    assert(s.players.p2.tegamoto.length === 3 && s.players.p2.tegamoto.includes(T_GREEN_CARD) && s.players.p2.tegamoto.includes(T_YELLOW_CARD) && s.players.p2.tegamoto.includes(T_BLUE_CARD), "028-1: 表向きの緑・黄・青は選ばれない")
    assert(s.players.p2.tegamotoFaceDown.length === 0, "028-1: 裏向き手元の緑も色を問わず除外された")
}
{
    // 1-2: 対象外しか無い場面（表向きの緑・黄・青のみ、トラッシュも緑・黄・青のみ、裏向き手元0枚）→ 0枚除外
    const s = game("028-1-none-match")
    s.turnPlayer = "p2"
    s.players.p1.tegamoto = [C028]
    s.players.p1.reserve = 4
    s.players.p2.trashCards = [T_GREEN_CARD, T_YELLOW_CARD, T_BLUE_CARD]
    s.players.p2.tegamoto = [T_GREEN_CARD, T_YELLOW_CARD, T_BLUE_CARD]
    s.players.p2.tegamotoFaceDown = []
    const attacker = putSpirit(s, "p2", VANILLA_RED, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック開始")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, cores: 1, mode: { kind: "flashSummon", effectId: "BS49-028-e1" } }) === null, "召喚成立")
    assert(s.players.p2.excludedCards.length === 0, "028-1: 対象外しか無いときは1枚も除外されない")
    assert(s.players.p2.tegamoto.length === 3 && s.players.p2.trashCards.length === 3, "028-1: 緑・黄・青はすべて残る")
}
{
    // 1-3: 対話選択（interactiveTargets: true）でトラッシュ1枚＋裏向き手元1枚を選んで途中で終了できる
    const s = game("028-1-interactive", true)
    s.turnPlayer = "p2"
    s.players.p1.tegamoto = [C028]
    s.players.p1.reserve = 4
    s.players.p2.trashCards = [T_RED_CARD]
    s.players.p2.tegamoto = [T_WHITE_CARD, T_GREEN_CARD]
    s.players.p2.tegamotoFaceDown = [T_BLUE_CARD]
    const attacker = putSpirit(s, "p2", VANILLA_RED, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック開始")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, cores: 1, mode: { kind: "flashSummon", effectId: "BS49-028-e1" } }) === null, "召喚開始")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "028-1: 1枚目の選択待ちが出る")
    // 候補はトラッシュ(赤)＋手元表(白)＋手元裏(青)の3件（手元表の緑は出ない）
    assert(s.pendingChoice!.options!.length === 3, `028-1: 候補は3件（緑は含まない）(got ${s.pendingChoice!.options!.length})`)
    const fdOpt = s.pendingChoice!.options!.find((o) => o.includes("裏向き"))
    assert(fdOpt !== undefined, "028-1: 裏向き手元が候補にある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: fdOpt! }) === null, "1枚目：裏向き手元を選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "028-1: 2枚目の選択待ちが出る")
    const trashOpt = s.pendingChoice!.options!.find((o) => o.includes("トラッシュ"))
    assert(trashOpt !== undefined, "028-1: トラッシュが候補にある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: trashOpt! }) === null, "2枚目：トラッシュを選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "028-1: 3枚目の選択待ちが出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "2枚で終了")
    assert(s.pendingChoice === null, "選択終了")
    assert(s.players.p2.excludedCards.length === 2, "028-1: 選んだ2枚だけ除外")
    assert(s.players.p2.tegamotoFaceDown.length === 0 && s.players.p2.trashCards.length === 0, "裏向き手元とトラッシュが除外された")
    assert(s.players.p2.tegamoto.length === 2, "選ばなかった手元表の白と対象外の緑は残る")
}

console.log("=== 2. WSB-4 & BS49-028-2: 【アクセル】バトル中の創界神ネクサス／スピリットのブレイヴを手札に戻す ===")
{
    // 2-1: バトルしている相手の【転神】創界神ネクサスのブレイヴを手札に戻し、自身はオープンして手元へ
    const s = game("028-2-gw-battling")
    s.turnPlayer = "p2"
    const oppGw = putGw(s, "p2", GW_RED, 2)
    oppGw.tenshin = { bp: 5000, until: "turn" }
    const br = attachTestBrave(s, "p2", oppGw, SAGA_RED)
    s.players.p1.hand = [C028]
    s.players.p1.reserve = 5
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw.instanceId }) === null, "p2【転神】創界神でアタック")
    assert(s.battle?.attackerInstanceId === oppGw.instanceId, "創界神ネクサスがバトル中")
    const res = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-028-e2" })
    assert(res === null, "028-2: 【アクセル】発動成功")
    assert(s.players.p2.hand.includes(SAGA_RED), "028-2: バトル中の創界神ネクサスのブレイヴが手札に戻った")
    assert((oppGw.braveRefs ?? []).length === 0 && !s.players.p2.field.combinedBraves.some((b) => b.instanceId === br.instanceId), "028-2: 創界神から分離された")
    assert(s.players.p1.tegamoto.includes(C028) && !s.players.p1.hand.includes(C028), "028-2: 発揮後にオープンして手元に置かれた")
}
{
    // 2-2: バトルしていない創界神ネクサスのブレイヴは選べない
    const s = game("028-2-gw-not-battling")
    s.turnPlayer = "p2"
    const oppSp = putSpirit(s, "p2", VANILLA_RED, 1) // ブレイヴなしのスピリットがアタック
    const oppGw = putGw(s, "p2", GW_RED, 2)
    attachTestBrave(s, "p2", oppGw, SAGA_RED) // バトルしていない創界神にブレイヴ
    s.players.p1.hand = [C028]
    s.players.p1.reserve = 5
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "p2スピリットでアタック")
    const res = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-028-e2" })
    assert(res === null, "028-2: 【アクセル】発動自体は成立")
    assert(!s.players.p2.hand.includes(SAGA_RED) && (oppGw.braveRefs ?? []).length === 1, "028-2: バトルしていない創界神のブレイヴは戻らない")
    assert(s.players.p1.tegamoto.includes(C028), "028-2: 発揮後に手元へ置かれる")
}
{
    // 2-3: バトルしている相手スピリットのブレイヴも手札に戻せる
    const s = game("028-2-spirit-battling")
    s.turnPlayer = "p2"
    const oppSp = putSpirit(s, "p2", T_BP5000, 1)
    attachTestBrave(s, "p2", oppSp, SAGA_RED)
    s.players.p1.hand = [C028]
    s.players.p1.reserve = 5
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "p2合体スピリットでアタック")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-028-e2" }) === null, "028-2発動")
    assert(s.players.p2.hand.includes(SAGA_RED) && (oppSp.braveRefs ?? []).length === 0, "028-2: バトル中スピリットのブレイヴが手札に戻った")
}

console.log("=== 3. BS49-034-1: 召喚時「神話ブレイヴ無償召喚」または「ボイドからコア1個」（どちらか片方・不発可） ===")
{
    // 3-1: モード0（神話ブレイヴ召喚）を選ぶとコアは増えない
    const s = game("034-1-mode0", true)
    s.players.p1.hand = [SAGA_RED]
    const me = putSpirit(s, "p1", C034, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "034-1: 任意発揮確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "034-1: 発揮する")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "034-1: モード選択待ち")
    const summonOpt = s.pendingChoice!.options!.find((o) => o.includes("召喚"))
    assert(summonOpt !== undefined, "034-1: 神話ブレイヴ召喚モードがある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: summonOpt! }) === null, "モード0選択")
    // 置くコア数などの選択待ちが出たら1個で通す
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        if (s.pendingChoice.kind === "option") {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "続行選択")
        } else if (s.pendingChoice.kind === "card") {
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! }) === null, "カード選択")
        } else {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! }) === null, "対象選択")
        }
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SAGA_RED) || s.players.p1.field.combinedBraves.some((b) => b.cardId === SAGA_RED), "034-1: 神話ブレイヴが召喚された")
    assert(me.cores === 1, "034-1: モード0ではコアは増えない（または＝片方のみ）")
}
{
    // 3-2: モード1（ボイドからコア1個）を選ぶと手札の神話ブレイヴは召喚されない
    const s = game("034-1-mode1", true)
    s.players.p1.hand = [SAGA_RED]
    const me = putSpirit(s, "p1", C034, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "034-1: 任意発揮確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "034-1: 発揮する")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "034-1: モード選択待ち")
    const coreOpt = s.pendingChoice!.options!.find((o) => o.includes("コア"))
    assert(coreOpt !== undefined, "034-1: コア+1モードがある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: coreOpt! }) === null, "モード1選択")
    assert(me.cores === 2, "034-1: ボイドからコア1個が置かれた")
    assert(s.players.p1.hand.includes(SAGA_RED), "034-1: モード1では神話ブレイヴは手札に残る")
}
{
    // 3-3: どちらも選ばない（発揮しない）ことができる
    const s = game("034-1-skip", true)
    s.players.p1.hand = [SAGA_RED]
    const me = putSpirit(s, "p1", C034, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "034-1: 任意選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "どちらも選ばない")
    assert(me.cores === 1 && s.players.p1.hand.includes(SAGA_RED), "034-1: どちらもしなかった")
}
{
    // 3-4: 手札に通常ブレイヴ（神話でない）しか無いときは、viableOnly により召喚モードが出ずコア+1のみ
    const s = game("034-1-non-saga", true)
    s.players.p1.hand = [NORMAL_BRAVE]
    const me = putSpirit(s, "p1", C034, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "034-1: 任意発揮確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "034-1: 発揮する")
    // viableOnly で実行可能なモードがコア+1の1択になるため即座にコア+1され、通常ブレイヴは手札に残る
    assert(s.players.p1.hand.includes(NORMAL_BRAVE) && !s.players.p1.field.spirits.some((sp) => sp.cardId === NORMAL_BRAVE), "034-1: 通常ブレイヴは召喚できない")
    assert(me.cores === 2, "034-1: 実行可能なコア+1のみが選ばれた")
}

console.log("=== 4. WSB-5 & BS49-034-2: 疲労＋このターンの間、相手は[ソウルコア]をトラッシュに置けない ===")
{
    // 4-1: Lv2アタック時で相手スピリットを疲労＋ソウルコアのトラッシュ移動禁止。
    // 発生源(BS49-034)が場を離れてもターン中は続き、自分には効かず、次のターンには切れる
    const s = game("034-2-lock")
    const me = putSpirit(s, "p1", C034, 3) // Lv2
    const enemy = putSpirit(s, "p2", T_BP5000, 1)
    assert(!soulCoreToTrashBlocked(s, "p2"), "発動前は禁止されていない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "034 Lv2アタック")
    assert(enemy.isRested === true, "034-2: 相手スピリットが疲労した")
    assert(soulCoreToTrashBlocked(s, "p2") === true, "034-2: 相手はソウルコアをトラッシュに置けない")
    assert(soulCoreToTrashBlocked(s, "p1") === false, "034-2: 自分には効かない")

    // 発生源が場を離れてもこのターンの間は続く
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== me.instanceId)
    assert(soulCoreToTrashBlocked(s, "p2") === true, "034-2: 発生源が場を離れてもターン中は続く")

    // 4-2: コストの支払いでも効果でも、相手は[ソウルコア]をトラッシュに置けない
    s.players.p2.reserve = 1
    s.players.p2.soulCore = { zone: "reserve" }
    const payErr = validatePaySources(s, "p2", 1, [], true, undefined, undefined, true)
    assert(payErr !== null && payErr.includes("トラッシュに置けません"), `034-2: ソウルコアをトラッシュに置くコスト支払いは不可 (${payErr})`)

    // 効果でリザーブからトラッシュへ2個置くときも通常コア1個だけが移り、ソウルコアはリザーブに残る
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 0
    s.players.p2.soulCore = { zone: "reserve" }
    resolveAction(s, "p2", null, { type: "placeCores", from: "reserve", to: "trash", count: 2 } as never)
    assert(s.players.p2.soulCore.zone === "reserve" && s.players.p2.trashCores === 1, `034-2: 効果でもソウルコアはトラッシュに置けず通常コアのみ移動 (trash=${s.players.p2.trashCores})`)

    // 4-3: 次のターンには切れる（バトルを閉じてターン終了→次ターンへ）
    closeFlash(s)
    if (s.battle) assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバトル終了")
    const endErr = handleAction(s, "p1", { type: "endTurn" })
    assert(endErr === null, `アタックステップから次ターンへ (err=${endErr})`)
    assert(soulCoreToTrashBlocked(s, "p2") === false, "034-2: 次のターンには切れる")
}
{
    // 4-4: BS49-022 の「リザーブのコア2個をボイドに置く」ブロックコストは WSB-5 で止まらない
    const s = game("034-2-vs-022")
    const me = putSpirit(s, "p1", C034, 3) // Lv2
    fireTrigger(s, "p1", me, "onAttack")
    assert(soulCoreToTrashBlocked(s, "p2") === true, "034-2: 相手ソウルコアトラッシュ禁止中")

    putSpirit(s, "p1", C022, 3) // Lv2
    putSpirit(s, "p1", SAGA_PURPLE, 1) // 紫1色神話ブレイヴ条件を満たす
    const doll = putSpirit(s, "p1", C015, 1)
    const blocker = putSpirit(s, "p2", VANILLA_RED, 1)
    s.players.p2.reserve = 3
    s.players.p2.soulCore = { zone: "reserve" } // 通常2個＋ソウル1個
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p1", { type: "attack", instanceId: doll.instanceId }) === null, "ドールアタック")
    closeFlash(s)
    assert(canBlock(s, "p2", blocker, "p1", doll) === null, "034-2×022: 画面判定でボイド支払いは止まらない")
    assert(validateBlock(s, "p2", blocker.instanceId) === null, "034-2×022: サーバー判定でボイド支払いは止まらない")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "034-2×022: ブロック成立")
    assert(s.players.p2.reserve === 1 && s.players.p2.trashCores === trashBefore && s.players.p2.soulCore.zone === "reserve", "034-2×022: 通常2個がボイドへ行き、ソウルコアはリザーブに残る")
}

console.log("=== 5. WS-13 & BS49-XX01-1: 創界神／スピリットのブレイヴを分離合体→BP以下破壊（重装甲/超装甲のみ防ぐ・Q7872/Q7873） ===")
{
    // 5-1: 自分の創界神ネクサスに合体中の神話ブレイヴ(BP+5000)を分離して合体させ、合体後のBP10000で相手BP10000を破壊
    const s = game("xx01-1-from-gw")
    const gw = putGw(s, "p1", GW_RED, 3)
    const br = attachTestBrave(s, "p1", gw, SAGA_RED)
    const xx = putSpirit(s, "p1", CXX01, 1) // Lv1 BP5000
    const enemy10k = putSpirit(s, "p2", T_BP10000, 1)
    assert(effectiveBp(s, "p1", xx) === 5000, "合体前BPは5000")
    fireTrigger(s, "p1", xx, "onAttack")
    assert((gw.braveRefs ?? []).length === 0 && gw.cores === 3, "WS-13: 創界神から分離され、創界神のコアはそのまま")
    assert((xx.braveRefs ?? []).some((r) => r.instanceId === br.instanceId), "WS-13: ゴウ・グレンに合体した")
    assert(effectiveBp(s, "p1", xx) === 10000, "WS-13: 合体後BPは10000")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy10k.instanceId), "XX01-1: 合体後のBP10000で相手BP10000を破壊した")
}
{
    // 5-2: 自分のスピリットに合体中のブレイヴも分離して合体できる
    const s = game("xx01-1-from-spirit")
    const ally = putSpirit(s, "p1", T_BP5000, 1)
    const br = attachTestBrave(s, "p1", ally, SAGA_RED)
    const xx = putSpirit(s, "p1", CXX01, 1)
    const enemy10k = putSpirit(s, "p2", T_BP10000, 1)
    fireTrigger(s, "p1", xx, "onAttack")
    assert((ally.braveRefs ?? []).length === 0, "WS-13: 味方スピリットから分離された")
    assert((xx.braveRefs ?? []).some((r) => r.instanceId === br.instanceId), "WS-13: ゴウ・グレンに合体した")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy10k.instanceId), "XX01-1: 合体後BP10000で破壊")
}
{
    // 5-3: 合体させない選択（__skip）をしても破壊は実行される（合体前BP5000なのでBP5000は破壊、BP10000は残る）
    const s = game("xx01-1-skip-combine", true)
    const gw = putGw(s, "p1", GW_RED, 2)
    attachTestBrave(s, "p1", gw, SAGA_RED)
    const ally = putSpirit(s, "p1", T_BP5000, 1)
    attachTestBrave(s, "p1", ally, SAGA_RED)
    const xx = putSpirit(s, "p1", CXX01, 1) // Lv1 BP5000
    const enemy5k = putSpirit(s, "p2", T_BP5000, 1)
    const enemy10k = putSpirit(s, "p2", T_BP10000, 1)
    fireTrigger(s, "p1", xx, "onAttack")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target" && s.pendingChoice.candidates.length === 2 && s.pendingChoice.optional, "WS-13: 2候補の任意選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "合体しないを選択")
    assert((gw.braveRefs ?? []).length === 1 && (ally.braveRefs ?? []).length === 1 && (xx.braveRefs ?? []).length === 0, "WS-13: 合体していない")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy5k.instanceId), "XX01-1: 合体しなくてもBP5000以下は破壊される")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy10k.instanceId), "XX01-1: 合体前BP5000ではBP10000は破壊されない")
}
{
    // 5-4a (Q17051): 合体条件（minCost: 8）を満たさないブレイヴを選び、コアを置いてスピリット状態にする → その後に破壊も行われる
    const s = game("xx01-1-q17051-keep", true)
    const gw = putGw(s, "p1", GW_RED, 2)
    const highBr = attachTestBrave(s, "p1", gw, T_HIGH_COND_BRAVE) // コスト8以上（XX01はコスト6）
    const xx = putSpirit(s, "p1", CXX01, 1) // Lv1 BP5000
    const enemy5k = putSpirit(s, "p2", T_BP5000, 1)
    const enemy10k = putSpirit(s, "p2", T_BP10000, 1)
    const reserveBefore = s.players.p1.reserve
    fireTrigger(s, "p1", xx, "onAttack")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target" && s.pendingChoice.candidates.includes(highBr.instanceId), "Q17051: 合体条件を満たさないブレイヴも候補に出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: highBr.instanceId }) === null, "Q17051: 合体できないブレイヴを選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.braveKeep !== undefined, "Q17051: 残すか破棄するかの選択待ちが出る")
    // まだ破壊は実行されていない（選択が終わってからその時点のBPで破壊）
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy5k.instanceId), "Q17051: 残す/破棄の選択前は破壊がまだ走っていない")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "Q17051: コアを置いてスピリット状態で残すを選択")
    // コア配置元の選択待ちが出た場合は進める
    for (let i = 0; i < 4 && s.pendingChoice; i++) {
        if (s.pendingChoice.kind === "option") {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "Q17051: コア配置選択")
        } else {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! }) === null, "Q17051: 破壊対象選択")
        }
    }
    assert((gw.braveRefs ?? []).length === 0 && (xx.braveRefs ?? []).length === 0, "Q17051: 創界神から分離され、XX01には合体していない")
    const spiritBrave = s.players.p1.field.spirits.find((sp) => sp.instanceId === highBr.instanceId)
    assert(spiritBrave !== undefined && spiritBrave.cores >= 1 && s.players.p1.reserve < reserveBefore, "Q17051: Lv1コスト以上のコアを置いてスピリット状態になった")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy5k.instanceId), "Q17051: その後の破壊も行われた（BP5000以下破壊）")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy10k.instanceId), "Q17051: 合体していないのでBP10000は残る")
}
{
    // 5-4b (Q17051): 同じ場面で破棄を選ぶ → ブレイヴはトラッシュ、その後の破壊も行われる
    const s = game("xx01-1-q17051-discard", true)
    const gw = putGw(s, "p1", GW_RED, 2)
    const highBr = attachTestBrave(s, "p1", gw, T_HIGH_COND_BRAVE)
    const xx = putSpirit(s, "p1", CXX01, 1) // Lv1 BP5000
    const enemy5k = putSpirit(s, "p2", T_BP5000, 1)
    const reserveBefore = s.players.p1.reserve
    fireTrigger(s, "p1", xx, "onAttack")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target" && s.pendingChoice.candidates.includes(highBr.instanceId), "Q17051破棄: 候補に出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: highBr.instanceId }) === null, "Q17051破棄: 選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.braveKeep !== undefined, "Q17051破棄: 残す/破棄選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "Q17051破棄: コアを置かずに破棄を選択")
    assert((gw.braveRefs ?? []).length === 0 && (xx.braveRefs ?? []).length === 0, "Q17051破棄: 分離され未合体")
    assert(s.players.p1.trashCards.includes(T_HIGH_COND_BRAVE) && !s.players.p1.field.spirits.some((sp) => sp.instanceId === highBr.instanceId), "Q17051破棄: ブレイヴはトラッシュへ")
    assert(s.players.p1.reserve === reserveBefore, "Q17051破棄: コアは消費しない")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy5k.instanceId), "Q17051破棄: その後の破壊も行われた")
}
{
    // 5-4c (Q17051): 発生源がすでに合体していて、もう1つ合体できない場面でも、別のブレイヴを選べる
    const s = game("xx01-1-q17051-already-combined", true)
    const gw = putGw(s, "p1", GW_RED, 2)
    const otherBr = attachTestBrave(s, "p1", gw, SAGA_RED)
    const xx = putSpirit(s, "p1", CXX01, 1) // Lv1 BP5000
    attachTestBrave(s, "p1", xx, SAGA_RED) // 既に1つ合体中 → BP10000
    const enemy10k = putSpirit(s, "p2", T_BP10000, 1)
    fireTrigger(s, "p1", xx, "onAttack")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target" && s.pendingChoice.candidates.includes(otherBr.instanceId), "Q17051既合体: 既合体でも別のブレイヴを候補に選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: otherBr.instanceId }) === null, "Q17051既合体: 別のブレイヴを選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.braveKeep !== undefined, "Q17051既合体: 合体上限のため残す/破棄の選択待ちが出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "Q17051既合体: 破棄を選択")
    assert((gw.braveRefs ?? []).length === 0 && (xx.braveRefs ?? []).length === 1, "Q17051既合体: 創界神から分離され、XX01の合体は1つのまま")
    assert(s.players.p1.trashCards.includes(SAGA_RED), "Q17051既合体: 分離したブレイヴはトラッシュへ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy10k.instanceId), "Q17051既合体: 既合体BP10000で相手BP10000を破壊")
}
{
    // 5-4d (Q17051): 合体できなかったときは then を実行しない
    const s = game("xx01-1-q17051-no-then", false)
    const gw = putGw(s, "p1", GW_RED, 2)
    attachTestBrave(s, "p1", gw, T_HIGH_COND_BRAVE)
    const xx = putSpirit(s, "p1", CXX01, 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", xx, {
        type: "transferGrandwalkerBraveToSelf",
        hostKinds: ["grandwalker"],
        then: { type: "draw", count: 1 },
    })
    assert((gw.braveRefs ?? []).length === 0 && (xx.braveRefs ?? []).length === 0, "Q17051 then: 分離され合体していない")
    assert(s.players.p1.hand.length === handBefore, "Q17051 then: 合体できなかったときは then を実行しない")
}
{
    // 5-5 (Q7872): 無名耐性（装甲以外）は貫通して破壊するが、【重装甲：赤】・【超装甲：赤】は防ぐ
    const s = game("xx01-1-q7872-immune")
    const xx = putSpirit(s, "p1", CXX01, 1)
    const immune = putSpirit(s, "p2", IMMUNE_SPIRIT, 1) // Lv1 BP4000・相手スピリット/マジック効果を受けない
    fireTrigger(s, "p1", xx, "onAttack")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === immune.instanceId), "Q7872: 装甲以外の効果耐性では防げず破壊される")

    const sHeavy = game("xx01-1-q7872-heavy")
    const xxH = putSpirit(sHeavy, "p1", CXX01, 1)
    const heavy = putSpirit(sHeavy, "p2", T_HEAVY_ARMOR_RED, 1)
    fireTrigger(sHeavy, "p1", xxH, "onAttack")
    assert(sHeavy.players.p2.field.spirits.some((sp) => sp.instanceId === heavy.instanceId), "Q7872: 【重装甲：赤】は防ぐ")

    const sSuper = game("xx01-1-q7872-super")
    const xxS = putSpirit(sSuper, "p1", CXX01, 1)
    const superA = putSpirit(sSuper, "p2", T_SUPER_ARMOR_RED, 1)
    fireTrigger(sSuper, "p1", xxS, "onAttack")
    assert(sSuper.players.p2.field.spirits.some((sp) => sp.instanceId === superA.instanceId), "Q7872: 【超装甲：赤】は防ぐ")
}
{
    // 5-6 (Q7873): 【転神】している相手の創界神ネクサスは破壊できない
    const s = game("xx01-1-q7873-tenshin")
    const xx = putSpirit(s, "p1", CXX01, 1) // BP5000
    const oppGw = putGw(s, "p2", GW_RED, 2)
    oppGw.tenshin = { bp: 3000, until: "turn" } // BP3000 <= 5000
    fireTrigger(s, "p1", xx, "onAttack")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw.instanceId), "Q7873: 【転神】創界神ネクサスは破壊できない")
}

console.log("=== 6. BS49-XX01-2: 【界放：2】赤の創界神コア2個→赤1色スピリット1体につきBP+5000 ===")
{
    // 6-1: Lv2アタック時、赤の創界神からコア2個を自身に置き、赤1色スピリット2体（自身＋赤バニラ）のみ数えてBP+10000（赤緑2色は数えない）
    const s = game("xx01-2-kaihou-ok")
    const gwRed = putGw(s, "p1", GW_RED, 2)
    const xx = putSpirit(s, "p1", CXX01, 3) // Lv2 BP7000
    const redMono = putSpirit(s, "p1", VANILLA_RED, 1) // 赤1色
    putSpirit(s, "p1", T_RED_GREEN, 1) // 赤・緑の2色（数えない）
    assert(handleAction(s, "p1", { type: "attack", instanceId: xx.instanceId }) === null, "XX01 Lv2アタック")
    // コア2個移動で xx.cores = 5 → Lv3（素BP10000）＋赤1色2体×5000＝BP20000
    assert(gwRed.cores === 0 && xx.cores === 5, `XX01-2: 赤の創界神からコア2個が置かれた (gw=${gwRed.cores}, xx=${xx.cores})`)
    assert(effectiveBp(s, "p1", xx) === 20000, `XX01-2: Lv3素10000 + 赤1色2体×5000 = 20000（2色スピリットは数えない）(got ${effectiveBp(s, "p1", xx)})`)

    // バトル中に他の赤1色スピリットが場を離れると BP も再計算される（20000 → 15000）
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== redMono.instanceId)
    assert(effectiveBp(s, "p1", xx) === 15000, `XX01-2: バトル中に赤1色スピリットが減るとBP再計算 (got ${effectiveBp(s, "p1", xx)})`)
}
{
    // 6-2: 白の創界神ネクサスしか無いときは【界放：2】を使えない
    const s = game("xx01-2-wrong-color-gw")
    const gwWhite = putGw(s, "p1", GW_WHITE, 2)
    const xx = putSpirit(s, "p1", CXX01, 3) // Lv2 BP7000
    assert(handleAction(s, "p1", { type: "attack", instanceId: xx.instanceId }) === null, "XX01 Lv2アタック")
    assert(gwWhite.cores === 2 && xx.cores === 3, "XX01-2: 白の創界神からはコアを置けない")
    assert(effectiveBp(s, "p1", xx) === 7000, "XX01-2: BPは変わらない")
}
{
    // 6-3: Lv1では【界放：2】は発揮しない
    const s = game("xx01-2-lv1")
    const gwRed = putGw(s, "p1", GW_RED, 2)
    const xx = putSpirit(s, "p1", CXX01, 1) // Lv1 BP5000
    assert(handleAction(s, "p1", { type: "attack", instanceId: xx.instanceId }) === null, "XX01 Lv1アタック")
    assert(gwRed.cores === 2 && xx.cores === 1, "XX01-2: Lv1では【界放：2】は発揮しない")
    assert(effectiveBp(s, "p1", xx) === 5000, "XX01-2: Lv1ではBP+5000されない")
}

console.log("part2206 OK")
