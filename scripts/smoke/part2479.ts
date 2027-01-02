// smoke パート2479：CB13 u06 両面カード8枚（16面）と部品（C13A-1・2・6・7・8）＋Q14163 の検証
import { act as rawAct, assert, createGame, getCard, putOnField, type GameState, type PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { attachBrave } from "../../server/src/logic/brave"
import { addCount, countOf } from "../../server/src/logic/count"
import { validateRebirthFlash } from "../../server/src/logic/rebirth"
import { fireSummonSequence } from "../../server/src/logic/summon"
import {
    boardResistanceAgainst,
    cardNameIs,
    effectiveBp,
    instBaseCost,
    instanceSymbolCount,
} from "../../shared/rules"
import { summonModesFor } from "../../shared/rules/summonModes"
import { grantedZoneNames } from "../../shared/rules/cardPick"
import { trashCardNameMatches } from "../../shared/rules/targetFilter"
import { refreshBlocked, refreshBlockedByRule } from "../../shared/rules/cantRefresh"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import type { CardData, GameAction } from "../../server/src/type"

const VANILLA = "BS01-001" // 赤コスト0 バニラ（BP1000）

// テスト用架空カード（本物と同じ必須の欄をすべて持つ）
const TEST_CARDS: CardData[] = [
    {
        cardId: "T2479-SODE",
        name: "テスト袖付き機",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["MS", "袖付き"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-PILOT-RIDDHE",
        name: "リディ・マーセナス［テスト］",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 1, bp: 3000 }],
        braveCondition: { minCost: 4 },
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-PILOT-OTHER",
        name: "一般パイロット［テスト］",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 1, bp: 3000 }],
        braveCondition: { minCost: 4 },
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-MINEVA",
        name: "ミネバ・ラオ・ザビ［テスト］",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        braveLevels: [{ level: 1, cores: 1, bp: 2000 }],
        braveCondition: { minCost: 4 },
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-UNICORN-MS",
        name: "テスト・ユニコーンMS",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-DOUBLE-SYM",
        name: "テスト2シンボル機",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-WHITE-ORB",
        name: "テスト白オーブ機",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["MS", "オーブ"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-COST4-KILL",
        name: "テストコスト4破壊機",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-COST5-KILL",
        name: "テストコスト5破壊機",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-HIGHBP-HEAVY",
        name: "テスト高BP重装甲機",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 9000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            { id: "T2479-HH-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["white"] },
        ],
    },
    {
        cardId: "T2479-HIGHBP-PS",
        name: "テスト高BP・PS装甲機",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 9000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            { id: "T2479-HPS-e1", kind: "keyword", keyword: "psArmor", levels: [1], sourceMaxCost: 4 },
        ],
    },
    {
        cardId: "T2479-HIGHBP-VPS",
        name: "テスト高BP・VPS装甲機",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 9000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            { id: "T2479-HVPS-e1", kind: "keyword", keyword: "vpsArmor", levels: [1], sourceMaxCost: 4 },
        ],
    },
    {
        cardId: "T2479-ZAFT-OPEN",
        name: "テストザフトオープン機",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["MS", "ザフト"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-MOTHERSHIP-W",
        name: "アークエンジェル［テスト白母艦］",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["母艦"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-MOTHERSHIP-R",
        name: "テスト赤母艦",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["母艦"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-NON-KANSOU-SWAP",
        name: "テスト非換装入れ替え機",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2479-NKS-e1",
                kind: "handSwapOnEvent",
                levels: null,
                event: "ownSpiritAttackOrBlock",
                subjectFilter: { nameContains: "ストライクガンダム" },
                posture: "refreshed",
                turnLimit: "none",
            },
        ],
    },
    {
        cardId: "T2479-COST6-SP",
        name: "テストコスト6機",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2479-COST5-BRAVE",
        name: "テストコスト5条件ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 1, bp: 3000 }],
        braveCondition: { minCost: 5 },
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]
for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)

function makeState(interactive = false): GameState {
    const s = createGame(
        "test-part2479",
        { p1: "P1", p2: "P2" },
        {
            p1: { [VANILLA]: 40 },
            p2: { [VANILLA]: 40 },
        },
    )
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

function act(s: GameState, pid: PlayerId, ev: GameAction): string | null {
    return rawAct(s, pid, ev)
}

function drainChoices(s: GameState, pickOption?: (prompt: string, options: string[]) => string | undefined): void {
    for (let guard = 0; guard < 30 && s.pendingChoice; guard++) {
        const ch = s.pendingChoice
        if (ch.kind === "option") {
            const picked = pickOption?.(ch.prompt, ch.options ?? []) ?? ch.options?.[0]
            assert(picked !== undefined, `option が空: ${ch.prompt}`)
            if (picked === undefined) break
            const err = act(s, ch.pid, { type: "resolveChoice", option: picked })
            assert(err === null, `resolveChoice(option=${picked}): ${err ?? ""}`)
        } else if (ch.kind === "card") {
            const err = act(s, ch.pid, { type: "resolveChoice", cardIndex: 0 })
            assert(err === null, `resolveChoice(cardIndex=0): ${err ?? ""}`)
        } else if (ch.kind === "target") {
            const tid = ch.candidates[0]
            const err = act(s, ch.pid, tid !== undefined ? { type: "resolveChoice", instanceId: tid } : { type: "resolveChoice" })
            assert(err === null, `resolveChoice(target): ${err ?? ""}`)
        } else {
            const err = act(s, ch.pid, { type: "resolveChoice" })
            assert(err === null, `resolveChoice(skip): ${err ?? ""}`)
        }
    }
    assert(!s.pendingChoice, "pendingChoice が30手で解消しなかった")
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId, flashPid: PlayerId, attackerId?: string): void {
    const opp: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    const atk = attackerId !== undefined
        ? s.players[attackerPid].field.spirits.find((sp) => sp.instanceId === attackerId)!
        : putOnField(s, attackerPid, VANILLA, 1)
    s.turnPlayer = attackerPid
    s.priorityPlayer = attackerPid
    s.phase = "attack"
    const err = act(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `enterAttackFlash attack: ${err ?? ""}`)
    drainChoices(s)
    if (s.priorityPlayer !== flashPid) {
        const pErr = act(s, opp, { type: "pass" })
        assert(pErr === null, `enterAttackFlash pass: ${pErr ?? ""}`)
    }
    assert(s.isFlashTiming && s.priorityPlayer === flashPid, `フラッシュ優先権が ${flashPid} になっていない`)
}

// =========================================================================
// 1. CB13-004 (A)(B) クシャトリヤ・ベッセルング / リペアード（C13A-1含む）
// =========================================================================
console.log("=== 1. CB13-004 (A)(B) ===")
{
    const s = makeState(false)
    // C13A-1: カード状態（手札・デッキ・トラッシュ）では「クシャトリヤ」として扱う（Q14104）
    assert(grantedZoneNames(s, "p1", "CB13-004").includes("クシャトリヤ"), "CB13-004(A): ゾーンでクシャトリヤ名を持つ")
    assert(trashCardNameMatches("CB13-004", "クシャトリヤ", s, true), "CB13-004(A): トラッシュ完全一致でクシャトリヤに当たる")
    // フィールドでは「クシャトリヤ」として扱わない（Q14104）
    const sp = putOnField(s, "p1", "CB13-004", 1)
    refreshLevelAsOverrides(s)
    assert(!cardNameIs(sp, "クシャトリヤ"), "CB13-004(A): フィールドではカード名「クシャトリヤ」として扱わない（Q14104）")

    // 召喚時：トラッシュから袖付きスピリット or 赤パイロットブレイヴを1枚手札に戻す
    s.players.p1.trashCards.push("T2479-SODE", VANILLA)
    fireSummonSequence(s, "p1", sp)
    assert(s.players.p1.hand.includes("T2479-SODE"), "CB13-004(A) 召喚時: 袖付きスピリットをトラッシュから手札に戻す")
    assert(!s.players.p1.hand.includes(VANILLA), "CB13-004(A) 召喚時: 対象外は戻さない")

    // 赤パイロットブレイヴも回収できる
    s.players.p1.trashCards = ["T2479-PILOT-OTHER"]
    const sp2 = putOnField(s, "p1", "CB13-004", 1)
    fireSummonSequence(s, "p1", sp2)
    assert(s.players.p1.hand.includes("T2479-PILOT-OTHER"), "CB13-004(A) 召喚時: 赤パイロットブレイヴも回収")

    // 《零転醒：自分のカウント0》相手によってフィールドを離れるとき＋コア1個置き＋転醒時トラッシュコア置き
    const s2 = makeState(false)
    const ksha = putOnField(s2, "p1", "CB13-004", 1)
    s2.players.p1.trashCores = 3
    const oppKill = putOnField(s2, "p2", "T2479-COST5-KILL", 1)
    resolveAction(s2, "p2", oppKill, { type: "destroy", count: 1 })
    assert(ksha.cardId === "CB13-004_B", "CB13-004(A): 相手破壊で零転醒して(B)になる")
    assert(countOf(s2, "p1") === 0, "CB13-004(B): 零転醒はカウントしない（countOnFlip:0）")
    assert(ksha.cores >= 4, `CB13-004(B) 転醒時: トラッシュのコアが赤MSスピリットに置かれた（cores=${ksha.cores}）`)

    // カウント1以上なら零転醒できない
    const s2ng = makeState(false)
    addCount(s2ng, "p1", 1)
    const kshaNg = putOnField(s2ng, "p1", "CB13-004", 1)
    const oppKillNg = putOnField(s2ng, "p2", "T2479-COST5-KILL", 1)
    resolveAction(s2ng, "p2", oppKillNg, { type: "destroy", count: 1 })
    assert(!s2ng.players.p1.field.spirits.some((x) => x.instanceId === kshaNg.instanceId), "CB13-004(A): カウント1以上では零転醒できず破壊される")

    // (B) フラッシュ（自分のアタックステップ）：3コストで赤MS回復＋「ユニコーン」回復なら2ドロー
    const s3 = makeState(false)
    const kshaB = putOnField(s3, "p1", "CB13-004_B", 1)
    const uni = putOnField(s3, "p1", "T2479-UNICORN-MS", 1)
    enterAttackFlash(s3, "p1", "p1", uni.instanceId) // uni がアタックして疲労
    assert(uni.isRested, "ユニコーンMSがアタックで疲労している")
    const handBefore = s3.players.p1.hand.length
    const err = act(s3, "p1", { type: "activateAbility", instanceId: kshaB.instanceId, effectId: "CB13-004_B-e2" })
    assert(err === null, `CB13-004(B) フラッシュ起動: ${err ?? ""}`)
    assert(!uni.isRested, "CB13-004(B) フラッシュ: ユニコーンMSが回復")
    assert(s3.players.p1.hand.length === handBefore + 2, "CB13-004(B) フラッシュ: ユニコーン回復で2ドロー")

    // ユニコーン以外の赤MSを回復しても2ドローしない
    const s4 = makeState(false)
    const kshaB4 = putOnField(s4, "p1", "CB13-004_B", 1)
    const sode = putOnField(s4, "p1", "T2479-SODE", 1)
    enterAttackFlash(s4, "p1", "p1", sode.instanceId)
    const handBefore4 = s4.players.p1.hand.length
    const err4 = act(s4, "p1", { type: "activateAbility", instanceId: kshaB4.instanceId, effectId: "CB13-004_B-e2" })
    assert(err4 === null, `CB13-004(B) 非ユニコーン回復: ${err4 ?? ""}`)
    assert(!sode.isRested, "CB13-004(B) フラッシュ: 袖付きMSが回復")
    assert(s4.players.p1.hand.length === handBefore4, "CB13-004(B) フラッシュ: 非ユニコーン回復ではドローしない")
}

// =========================================================================
// 2. CB13-010 (A)(B) ユニコーンガンダム（C13A-2 flashTiming condition含む）
// =========================================================================
console.log("=== 2. CB13-010 (A)(B) ===")
{
    const s = makeState(false)
    // 召喚時：4枚オープン→赤パイロットブレイヴ1枚手札→残りデッキ下
    s.players.p1.deck = [VANILLA, "T2479-PILOT-OTHER", VANILLA, VANILLA, VANILLA]
    const uni = putOnField(s, "p1", "CB13-010", 2) // Lv2
    fireSummonSequence(s, "p1", uni)
    assert(s.players.p1.hand.includes("T2479-PILOT-OTHER"), "CB13-010(A) 召喚時: 4枚オープンから赤パイロットブレイヴを手札に加える")

    // C13A-2 flashTiming + anyFieldSpiritMinSymbols: 2
    const oppWeak = putOnField(s, "p2", VANILLA, 1) // BP1000（転醒時破壊の対象）
    enterAttackFlash(s, "p1", "p1")
    // シンボル2以上のスピリットがいない→零転醒不可
    assert(validateRebirthFlash(s, "p1", uni.instanceId) !== null, "CB13-010(A): シンボル2以上のスピリットがいないと零転醒できない")
    // 相手の場にシンボル2スピリットを置く→零転醒可！
    putOnField(s, "p2", "T2479-DOUBLE-SYM", 1)
    assert(validateRebirthFlash(s, "p1", uni.instanceId) === null, "CB13-010(A): 相手の場にシンボル2スピリットがいれば零転醒できる")
    const rErr = act(s, "p1", { type: "rebirthFlash", instanceId: uni.instanceId })
    assert(rErr === null, `CB13-010(A) 零転醒: ${rErr ?? ""}`)
    assert(uni.cardId === "CB13-010_B", "CB13-010(A): (B)に裏返った")
    assert(countOf(s, "p1") === 0, "CB13-010(B): カウント0のまま")
    // 転醒時：BP以下（Lv2=8000以下）の相手スピリット1体破壊
    assert(s.players.p2.field.spirits.length === 1, "CB13-010(B) 転醒時: 相手のスピリット1体を破壊")
    assert(oppWeak.instanceId !== "" && s.players.p2.field.spirits.length === 1, "CB13-010(B) 転醒時破壊完了")

    // (B) アタック時破壊＋Lv2アタック中シンボル追加（赤+1→計2）
    const s2 = makeState(false)
    const uniB = putOnField(s2, "p1", "CB13-010_B", 2) // Lv2: BP8000
    const oppTarget = putOnField(s2, "p2", "T2479-DOUBLE-SYM", 1) // BP7000 <= 8000
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(uniB) === 1, "CB13-010(B): アタック前はシンボル1")
    s2.phase = "attack"
    const aErr = act(s2, "p1", { type: "attack", instanceId: uniB.instanceId })
    assert(aErr === null, `CB13-010(B) アタック: ${aErr ?? ""}`)
    refreshLevelAsOverrides(s2)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "CB13-010(B) アタック時: BP以下の相手スピリットを破壊")
    assert(instanceSymbolCount(uniB) === 2, "CB13-010(B) Lv2アタック時: 赤シンボル+1で計2になる（Q14112）")
}

// =========================================================================
// 3. CB13-014 (A)(B) デルタプラス
// =========================================================================
console.log("=== 3. CB13-014 (A)(B) ===")
{
    // 召喚時：リディ召喚→ミネバも連鎖無償召喚
    const s = makeState(false)
    s.players.p1.hand.push("T2479-PILOT-RIDDHE", "T2479-MINEVA")
    const dp = putOnField(s, "p1", "CB13-014", 3) // Lv2
    fireSummonSequence(s, "p1", dp)
    assert(!s.players.p1.hand.includes("T2479-PILOT-RIDDHE"), "CB13-014(A) 召喚時: リディを無償召喚")
    assert(!s.players.p1.hand.includes("T2479-MINEVA"), "CB13-014(A) 召喚時: リディ召喚に連鎖してミネバも無償召喚")

    // 非リディ召喚→ミネバは召喚しない
    const sNo = makeState(false)
    sNo.players.p1.hand.push("T2479-PILOT-OTHER", "T2479-MINEVA")
    const dpNo = putOnField(sNo, "p1", "CB13-014", 3)
    fireSummonSequence(sNo, "p1", dpNo)
    assert(!sNo.players.p1.hand.includes("T2479-PILOT-OTHER"), "CB13-014(A) 召喚時: 一般パイロットは無償召喚")
    assert(sNo.players.p1.hand.includes("T2479-MINEVA"), "CB13-014(A) 召喚時: リディ以外ではミネバを召喚しない")

    // Lv2アタック→零転醒→転醒時（赤合体スピリットに相手スピリットからブロック不可）→バトル終了時【合体中】表に戻す
    const s2 = makeState(false)
    const dp2 = putOnField(s2, "p1", "CB13-014", 3) // Lv2
    const brv = putOnField(s2, "p1", "T2479-PILOT-RIDDHE", 1)
    attachBrave(s2, "p1", dp2, brv)
    const oppBlk = putOnField(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    const aErr = act(s2, "p1", { type: "attack", instanceId: dp2.instanceId })
    assert(aErr === null, `CB13-014(A) アタック: ${aErr ?? ""}`)
    assert(dp2.cardId === "CB13-014_B", "CB13-014(A): Lv2アタックで零転醒して(B)になる")
    // フラッシュ両方パス→相手スピリットはブロック不可（転醒時効果）
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    assert(act(s2, "p2", { type: "block", instanceId: oppBlk.instanceId }) !== null, "CB13-014(B) 転醒時: 相手のスピリットからブロックされない")
    const lErr = act(s2, "p2", { type: "takeLife" })
    assert(lErr === null, `CB13-014(B) ライフ受け: ${lErr ?? ""}`)
    assert(dp2.cardId === "CB13-014", "CB13-014(B) 合体中Lv2バトル終了時: 表（CB13-014）に戻った（Q14115）")
}

// =========================================================================
// 4. CB13-027 (A)(B) ストライクガンダム / エールストライクガンダム（C13A-2含む）
// =========================================================================
console.log("=== 4. CB13-027 (A)(B) ===")
{
    const s = makeState(false)
    // 召喚時：2枚オープン→白の連合/オーブ/パイロット1枚手札
    s.players.p1.deck = ["T2479-WHITE-ORB", VANILLA, VANILLA]
    const st = putOnField(s, "p1", "CB13-027", 2) // Lv2
    fireSummonSequence(s, "p1", st)
    assert(s.players.p1.hand.includes("T2479-WHITE-ORB"), "CB13-027(A) 召喚時: 白のオーブを手札に加える")

    // Lv2【PS装甲：コスト4以下】
    refreshLevelAsOverrides(s)
    const c4 = putOnField(s, "p2", "T2479-COST4-KILL", 1)
    const c5 = putOnField(s, "p2", "T2479-COST5-KILL", 1)
    assert(boardResistanceAgainst(s, "p1", st, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4.cardId, sourceInstanceId: c4.instanceId }) !== null, "CB13-027(A) Lv2: コスト4以下をPS装甲で防ぐ")
    assert(boardResistanceAgainst(s, "p1", st, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c5.cardId, sourceInstanceId: c5.instanceId }) === null, "CB13-027(A) Lv2: コスト5は防げない")

    // C13A-2 opponentSpiritAttacksOrBlocks + Q14137（自身2コアから1コア払ってLv1になっても転醒できる）
    const s2 = makeState(false)
    const st2 = putOnField(s2, "p1", "CB13-027", 2) // Lv2（2コア）
    s2.players.p1.reserve = 0
    s2.players.p1.soulCore = { zone: "removed" }
    const oppAtk = putOnField(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "attack"
    const aErr = act(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(aErr === null, `CB13-027(A) 相手アタック: ${aErr ?? ""}`)
    assert(st2.cardId === "CB13-027_B", "CB13-027(A): 相手スピリットのアタックで1コア払ってLv1になっても零転醒できる（Q14137）")
    // 転醒時：ボイドからコア1個置き＋BP+5000（2 - 1 + 1 = 2コア＝Lv2＝7000 + 5000 = 12000）
    assert(st2.cores === 2, `CB13-027(B) 転醒時: ボイドからコア1個置かれた（cores=${st2.cores}）`)
    assert(effectiveBp(s2, "p1", st2) === 12000, `CB13-027(B) 転醒時: BP+5000（bp=${effectiveBp(s2, "p1", st2)}）`)

    // 相手スピリットのブロックでも零転醒できる
    const s3 = makeState(false)
    const st3 = putOnField(s3, "p1", "CB13-027", 2)
    const ownAtk = putOnField(s3, "p1", VANILLA, 1)
    const oppBlk = putOnField(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: ownAtk.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "block", instanceId: oppBlk.instanceId })
    assert(st3.cardId === "CB13-027_B", "CB13-027(A): 相手スピリットのブロックでも零転醒できる")

    // (B) アタック時（e2）＋PS装甲（e3）
    const s4 = makeState(false)
    const stB = putOnField(s4, "p1", "CB13-027_B", 2) // Lv2: BP7000
    s4.phase = "attack"
    const a4Err = act(s4, "p1", { type: "attack", instanceId: stB.instanceId })
    assert(a4Err === null, `CB13-027(B) アタック: ${a4Err ?? ""}`)
    assert(stB.cores === 3 && effectiveBp(s4, "p1", stB) === 12000, `CB13-027(B) アタック時: コア+1かつBP+5000（cores=${stB.cores}, bp=${effectiveBp(s4, "p1", stB)}, pending=${JSON.stringify(s4.pendingChoice?.kind)}, log=${s4.log.slice(-4).join(" / ")}）`)
    const c4b = putOnField(s4, "p2", "T2479-COST4-KILL", 1)
    assert(boardResistanceAgainst(s4, "p1", stB, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4b.cardId, sourceInstanceId: c4b.instanceId }) !== null, "CB13-027(B) Lv2: PS装甲有効")
}

// =========================================================================
// 5. CB13-028 (A)(B) デュエルガンダム アサルトシュラウド / デュエルガンダム（C13A-6含む）
// =========================================================================
console.log("=== 5. CB13-028 (A)(B) ===")
{
    const s = makeState(false)
    const duel = putOnField(s, "p1", "CB13-028", 2) // Lv2
    const oppAtk = putOnField(s, "p2", VANILLA, 1) // BP1000
    const oppSmall = putOnField(s, "p2", "T2479-COST4-KILL", 1) // BP4000 <= 5000
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "block", instanceId: duel.instanceId })
    assert(s.players.p2.field.spirits.length <= 1, "CB13-028(A) ブロック時: BP5000以下の相手スピリットを手札に戻す")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "canBlockWhileRested")), "CB13-028(A) ブロック時: ザフトに疲労ブロック付与")
    assert(oppSmall.instanceId !== "", "oppSmall参照")

    // Lv2 自分のエンドステップ：ザフト全回復
    const sEnd = makeState(false)
    const duelE = putOnField(sEnd, "p1", "CB13-028", 2)
    duelE.isRested = true
    sEnd.phase = "attack"
    act(sEnd, "p1", { type: "endTurn" }) // attack → end
    assert(!duelE.isRested, "CB13-028(A) 自分のエンドステップLv2: ザフトスピリット回復")

    // 相手破壊で零転醒→(B)転醒時（C13A-6：PS装甲/VPS装甲以外では防げない）
    const s2 = makeState(false)
    const duel2 = putOnField(s2, "p1", "CB13-028", 2)
    const oppHeavy = putOnField(s2, "p2", "T2479-HIGHBP-HEAVY", 1) // BP9000 + 重装甲:白
    const oppKill = putOnField(s2, "p2", "T2479-COST5-KILL", 1)
    resolveAction(s2, "p2", oppKill, { type: "destroy", count: 1 })
    assert(duel2.cardId === "CB13-028_B", "CB13-028(A): 相手破壊で零転醒して(B)になる")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppHeavy.instanceId), "CB13-028(B) 転醒時: 重装甲:白を貫通してBP9000をデッキ下へ（C13A-6）")

    // C13A-6: PS装甲・VPS装甲には防がれる
    for (const [label, armorId] of [["PS装甲", "T2479-HIGHBP-PS"], ["VPS装甲", "T2479-HIGHBP-VPS"]] as const) {
        const sa = makeState(false)
        const dA = putOnField(sa, "p1", "CB13-028", 2)
        const oppArmor = putOnField(sa, "p2", armorId, 1) // BP9000 + PS/VPS装甲(コスト4以下)
        const kA = putOnField(sa, "p2", "T2479-COST5-KILL", 1)
        resolveAction(sa, "p2", kA, { type: "destroy", count: 1 })
        assert(dA.cardId === "CB13-028_B", `${label}: 転醒成立`)
        assert(sa.players.p2.field.spirits.some((x) => x.instanceId === oppArmor.instanceId), `CB13-028(B) 転醒時: ${label}には防がれる（C13A-6）`)
    }

    // (B) PS装甲（e2）＋相手の効果で離れるときターン1回復残存（e3）
    const s3 = makeState(false)
    const dB = putOnField(s3, "p1", "CB13-028_B", 2) // Lv2
    dB.isRested = true
    const c4 = putOnField(s3, "p2", "T2479-COST4-KILL", 1)
    const c5 = putOnField(s3, "p2", "T2479-COST5-KILL", 1)
    assert(boardResistanceAgainst(s3, "p1", dB, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4.cardId, sourceInstanceId: c4.instanceId }) !== null, "CB13-028(B) Lv2: PS装甲有効")
    resolveAction(s3, "p2", c5, { type: "return", to: "hand", count: 1 })
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === dB.instanceId) && !dB.isRested, "CB13-028(B) e3: 相手の効果で離れるとき1回目は回復状態で残る")
    resolveAction(s3, "p2", c5, { type: "return", to: "hand", count: 1 })
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === dB.instanceId), "CB13-028(B) e3: ターン2回目は残らず離れる")
}

// =========================================================================
// 6. CB13-029 (A)(B) イージスガンダム（C13A-2 flashTiming turn:"own"含む）
// =========================================================================
console.log("=== 6. CB13-029 (A)(B) ===")
{
    // 自分の白の「ザフト」効果でデッキからオープンされたら無償召喚（e1）
    const s = makeState(false)
    const opener = putOnField(s, "p1", "T2479-ZAFT-OPEN", 1)
    s.players.p1.deck = ["CB13-029", VANILLA]
    resolveAction(s, "p1", opener, {
        type: "sequence",
        keepScope: true,
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
        ],
    })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB13-029"), "CB13-029(A) e1: 白のザフト効果でオープンされて無償召喚")

    // C13A-2 flashTiming turn:"own"：相手のアタックステップでは使えない、自分のアタックステップで使える
    const s2 = makeState(false)
    const aegis = putOnField(s2, "p1", "CB13-029", 2) // Lv2
    const c4 = putOnField(s2, "p2", "T2479-COST4-KILL", 1)
    assert(boardResistanceAgainst(s2, "p1", aegis, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4.cardId, sourceInstanceId: c4.instanceId }) !== null, "CB13-029(A) Lv2: PS装甲有効")
    enterAttackFlash(s2, "p2", "p1")
    assert(validateRebirthFlash(s2, "p1", aegis.instanceId) !== null, "CB13-029(A): 相手のアタックステップでは零転醒不可（C13A-2 turn:own）")

    // Q14147: 1コア（Lv1）でリザーブ0のとき自身から1コア支払うと消滅して転醒しない
    const sVanish = makeState(false)
    const aegisV = putOnField(sVanish, "p1", "CB13-029", 1)
    sVanish.players.p1.reserve = 0
    sVanish.players.p1.soulCore = { zone: "removed" }
    enterAttackFlash(sVanish, "p1", "p1")
    act(sVanish, "p1", { type: "rebirthFlash", instanceId: aegisV.instanceId })
    assert(!sVanish.players.p1.field.spirits.some((x) => x.instanceId === aegisV.instanceId), "CB13-029(A): 1コアしか無く自身から払うと消滅して転醒しない（Q14147）")

    // 自分のアタックステップフラッシュで零転醒→(B)転醒時（疲労＋次の相手エンドステップまで回復不可）→バトル終了時表戻し
    const s3 = makeState(false)
    const aegis3 = putOnField(s3, "p1", "CB13-029", 2)
    const oppSp = putOnField(s3, "p2", VANILLA, 1)
    enterAttackFlash(s3, "p1", "p1", aegis3.instanceId)
    const rErr = act(s3, "p1", { type: "rebirthFlash", instanceId: aegis3.instanceId })
    assert(rErr === null, `CB13-029(A) 零転醒: ${rErr ?? ""}`)
    assert(aegis3.cardId === "CB13-029_B", "CB13-029(A): 自分のアタックステップで零転醒して(B)になる")
    assert(
        oppSp.isRested && refreshBlocked(s3, "p2", oppSp, "spirit") && refreshBlockedByRule(s3, "p2", oppSp, { by: "step" }),
        `CB13-029(B) 転醒時: 相手スピリット疲労＋回復不可（rested=${oppSp.isRested}, eff=${refreshBlocked(s3, "p2", oppSp, "spirit")}, step=${refreshBlockedByRule(s3, "p2", oppSp, { by: "step" })}）`,
    )
    assert(boardResistanceAgainst(s3, "p1", aegis3, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4.cardId, sourceInstanceId: c4.instanceId }) !== null, "CB13-029(B) Lv2: PS装甲有効")
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "takeLife" })
    assert(aegis3.cardId === "CB13-029", "CB13-029(B) バトル終了時: 表（CB13-029）に戻った（Q14151）")

    // 指定した相手スピリットがすでに疲労していても「次の相手のエンドステップまで回復できない」は付く
    const sRested = makeState(false)
    const aegisR = putOnField(sRested, "p1", "CB13-029", 2)
    const oppRested = putOnField(sRested, "p2", VANILLA, 1)
    oppRested.isRested = true
    enterAttackFlash(sRested, "p1", "p1", aegisR.instanceId)
    const rrErr = act(sRested, "p1", { type: "rebirthFlash", instanceId: aegisR.instanceId })
    assert(rrErr === null, `CB13-029(A) 疲労相手へ零転醒: ${rrErr ?? ""}`)
    assert(
        oppRested.isRested && refreshBlocked(sRested, "p2", oppRested, "spirit") && refreshBlockedByRule(sRested, "p2", oppRested, { by: "step" }),
        "CB13-029(B) 転醒時: すでに疲労中の相手スピリットにも回復不可が付く",
    )
}

// =========================================================================
// 7. CB13-030 (A)(B) エールストライク / ランチャーストライク（C13A-7【換装】割り込み含む）
// =========================================================================
console.log("=== 7. CB13-030 (A)(B) ===")
{
    // (A) PS装甲＋フラッシュ零転醒→(B) 転醒時BP10000以下デッキ下＋PS装甲
    const s = makeState(false)
    const aile = putOnField(s, "p1", "CB13-030", 2) // Lv2
    const c4 = putOnField(s, "p2", "T2479-COST4-KILL", 1)
    assert(boardResistanceAgainst(s, "p1", aile, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4.cardId, sourceInstanceId: c4.instanceId }) !== null, "CB13-030(A) Lv2: PS装甲有効")
    enterAttackFlash(s, "p1", "p1")
    const rErr = act(s, "p1", { type: "rebirthFlash", instanceId: aile.instanceId })
    assert(rErr === null, `CB13-030(A) 零転醒: ${rErr ?? ""}`)
    assert(aile.cardId === "CB13-030_B", "CB13-030(A): (B)に零転醒")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === c4.instanceId), "CB13-030(B) 転醒時: BP10000以下をデッキ下に戻す")
    aile.cores = 3 // Lv2
    assert(boardResistanceAgainst(s, "p1", aile, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4.cardId, sourceInstanceId: c4.instanceId }) !== null, "CB13-030(B) Lv2: PS装甲有効")

    // C13A-7: Lv2 の CB13-030_B が自分の【換装】（手札の CB13-030）で入れ替わるとき、手札に戻る前に転醒時効果を発揮（Q14158）
    const sK = makeState(false)
    const launcher = putOnField(sK, "p1", "CB13-030_B", 3) // Lv2（3コア）
    sK.players.p1.hand.push("CB13-030")
    const oppTarget = putOnField(sK, "p2", "T2479-COST5-KILL", 1) // BP5000 <= 10000
    sK.phase = "attack"
    const aErr = act(sK, "p1", { type: "attack", instanceId: launcher.instanceId })
    assert(aErr === null, `CB13-030(B) アタック→換装: ${aErr ?? ""}`)
    assert(!sK.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "CB13-030(B) C13A-7: 【換装】で手札に戻る前に転醒時効果を発揮して相手をデッキ下へ（Q14158）")
    assert(launcher.cardId === "CB13-030" && !launcher.isRested, "CB13-030(B) C13A-7: 転醒時効果の後に【換装】でCB13-030と回復状態で入れ替わった")
    assert(sK.players.p1.hand.includes("CB13-030"), "CB13-030(B) C13A-7: 手札に戻ったカードは表のCB13-030になる")

    // C13A-7 動かない①：Lv1では割り込み不発
    const sK1 = makeState(false)
    const launcherLv1 = putOnField(sK1, "p1", "CB13-030_B", 1) // Lv1
    sK1.players.p1.hand.push("CB13-030")
    const oppT1 = putOnField(sK1, "p2", "T2479-COST5-KILL", 1)
    sK1.phase = "attack"
    act(sK1, "p1", { type: "attack", instanceId: launcherLv1.instanceId })
    assert(sK1.players.p2.field.spirits.some((x) => x.instanceId === oppT1.instanceId), "CB13-030(B) C13A-7: Lv1では転醒時効果を発揮しない")
    assert(launcherLv1.cardId === "CB13-030", "CB13-030(B) Lv1でも【換装】自体は成立")

    // C13A-7 動かない②：【換装】以外の入れ替えでは不発（Q14158）
    const sKN = makeState(false)
    const launcherN = putOnField(sKN, "p1", "CB13-030_B", 3) // Lv2
    sKN.players.p1.hand.push("T2479-NON-KANSOU-SWAP")
    const oppTN = putOnField(sKN, "p2", "T2479-COST5-KILL", 1)
    sKN.phase = "attack"
    act(sKN, "p1", { type: "attack", instanceId: launcherN.instanceId })
    assert(sKN.players.p2.field.spirits.some((x) => x.instanceId === oppTN.instanceId), "CB13-030(B) C13A-7: 【換装】以外の入れ替えでは割り込み不発（Q14158）")
    assert(launcherN.cardId === "T2479-NON-KANSOU-SWAP", "非換装入れ替え自体は成立")

    // C13A-7 対話モードで「発揮しない」を選べる
    const sKDecline = makeState(true)
    const launcherD = putOnField(sKDecline, "p1", "CB13-030_B", 3)
    sKDecline.players.p1.hand.push("CB13-030")
    const oppTD = putOnField(sKDecline, "p2", "T2479-COST5-KILL", 1)
    sKDecline.phase = "attack"
    act(sKDecline, "p1", { type: "attack", instanceId: launcherD.instanceId })
    drainChoices(sKDecline, (prompt, opts) => {
        if (prompt.includes("転醒時効果")) return "発揮しない"
        return opts[0]
    })
    assert(sKDecline.players.p2.field.spirits.some((x) => x.instanceId === oppTD.instanceId), "CB13-030(B) C13A-7: 「発揮しない」を選ぶと転醒時効果は不発")
    assert(launcherD.cardId === "CB13-030", "CB13-030(B) C13A-7: 断っても【換装】は完了する")
}

// =========================================================================
// 8. CB13-031 (A)(B) ソードストライク / エールストライク（C13A-8 + Q14163含む）
// =========================================================================
console.log("=== 8. CB13-031 (A)(B) ===")
{
    // C13A-8: 回復状態の自分の白「母艦」ネクサスが無ければ使えない
    const sNg = makeState(false)
    sNg.players.p1.hand.push("CB13-031")
    putOnField(sNg, "p1", "T2479-MOTHERSHIP-R", 0) // 赤の母艦（対象外）
    const restedW = putOnField(sNg, "p1", "T2479-MOTHERSHIP-W", 0)
    restedW.isRested = true // 疲労済み（対象外）
    enterAttackFlash(sNg, "p1", "p1")
    assert(summonModesFor(sNg, "p1", "CB13-031").length === 0, "CB13-031(A) C13A-8: 赤母艦・疲労済み白母艦ではフラッシュ無償召喚不可")

    // C13A-8: 回復状態の自分の白「母艦」ネクサス1つを疲労→コスト0無償召喚→手札1枚破棄→相手1体バウンス＋1ドロー
    const s = makeState(false)
    const mother = putOnField(s, "p1", "T2479-MOTHERSHIP-W", 0)
    const oppSp = putOnField(s, "p2", "T2479-COST5-KILL", 1)
    s.players.p1.hand.push("CB13-031", VANILLA)
    s.players.p1.reserve = 2 // 維持コア分だけ（通常コスト5は払えない）
    enterAttackFlash(s, "p1", "p1")
    const modes = summonModesFor(s, "p1", "CB13-031")
    const flashMode = modes.find((m) => m.mode.kind === "flashSummon" && m.mode.exhaustNexusInstanceId === mother.instanceId)
    assert(flashMode !== undefined, "CB13-031(A) C13A-8: 白母艦を疲労させて無償召喚するモードが出る")
    const deckBefore = s.players.p1.deck.length
    const sErr = act(s, "p1", { type: "summon", handIndex: 0, level: 2, mode: flashMode!.mode })
    assert(sErr === null, `CB13-031(A) フラッシュ無償召喚: ${sErr ?? ""}`)
    assert(mother.isRested, "CB13-031(A) C13A-8: 白母艦ネクサスが疲労した")
    assert(s.players.p1.reserve === 0, "CB13-031(A) C13A-8: コスト0＋Lv2維持コア2個のみで召喚")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "CB13-031(A) then: 手札1枚破棄で相手スピリットを手札に戻した")
    assert(s.players.p1.deck.length === deckBefore - 1, "CB13-031(A) then: 1枚ドローした")

    // PS装甲（e2）＋《零転醒》（コスト支払い無し！リザーブ0で転醒できる）
    const sword = s.players.p1.field.spirits.find((x) => x.cardId === "CB13-031")!
    const c4 = putOnField(s, "p2", "T2479-COST4-KILL", 1)
    assert(boardResistanceAgainst(s, "p1", sword, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4.cardId, sourceInstanceId: c4.instanceId }) !== null, "CB13-031(A) Lv2: PS装甲有効")
    act(s, "p2", { type: "pass" }) // 優先権をp1へ戻す
    const rErr = act(s, "p1", { type: "rebirthFlash", instanceId: sword.instanceId })
    assert(rErr === null, `CB13-031(A) 零転醒（コスト無し）: ${rErr ?? ""}`)
    assert(sword.cardId === "CB13-031_B", "CB13-031(A): コスト支払い無しで(B)に零転醒できた")

    // (B) 相手アタックステップ開始時：相手スピリット1体をコスト4にする→合体条件「コスト5以上」のブレイヴが分離（Q14163）
    //     ＋相手スピリットアタック時：白の「ガンダム」1体回復＋PS装甲
    const s2 = makeState(false)
    const aileB = putOnField(s2, "p1", "CB13-031_B", 2) // Lv2
    aileB.isRested = true
    const oppCost6 = putOnField(s2, "p2", "T2479-COST6-SP", 2) // コスト6
    const oppBrv = putOnField(s2, "p2", "T2479-COST5-BRAVE", 1) // 合体条件：コスト5以上
    attachBrave(s2, "p2", oppCost6, oppBrv)
    assert(s2.players.p2.field.combinedBraves.length === 1, "Q14163前提: コスト6スピリットにコスト5条件ブレイヴが合体中")
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "main"
    act(s2, "p2", { type: "nextPhase" }) // main → attack（お互いのアタックステップ開始時が発火）
    assert(instBaseCost(oppCost6) === 4, `CB13-031(B) e3: 相手のスピリットがコスト4になった（cost=${instBaseCost(oppCost6)}）`)
    assert(s2.players.p2.field.combinedBraves.length === 0, "CB13-031(B) e3 (Q14163): コスト4になり合体条件を満たさなくなったブレイヴが分離した")
    // 相手スピリットがアタック→白「ガンダム」1体回復（e1）
    const atkErr = act(s2, "p2", { type: "attack", instanceId: oppCost6.instanceId })
    assert(!aileB.isRested, `CB13-031(B) e1: 相手スピリットのアタックで白の「ガンダム」が回復（err=${atkErr ?? "null"}, rested=${aileB.isRested}, log=${s2.log.slice(-5).join(" / ")}）`)
    const c4b = putOnField(s2, "p2", "T2479-COST4-KILL", 1)
    assert(boardResistanceAgainst(s2, "p1", aileB, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceCardId: c4b.cardId, sourceInstanceId: c4b.instanceId }) !== null, "CB13-031(B) Lv2: PS装甲有効")
}

console.log("✅ part2479: CB13 u06 両面8枚（16面）＋部品5種＋Q14163 全通過")
