// smoke パート1553（異魔神ブレイヴ 3a：braveSlots・左右枠選択と2体目自動合体・whileCombined "left"/"right"/true・braveBothSlots・ホストごとのシンボル/BP。Q565・Q566・Q11853・Q29235）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB, countSymbols } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { effectiveBp, IMAJIN_SLOT_LEFT, IMAJIN_SLOT_RIGHT, instanceSymbolCount } from "../../shared/rules"

// 全体の smoke では先に読まれる画面側のコードがカードの引き先を差し替えるので、テスト用カードを足したサーバー側に戻す（part1552 と同じ）
setCardLookup(getCard)

const BASE_SPIRIT = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TEST_IMAJIN = "TEST-IMAJIN-3A"
const TEST_HOST_BOTH = "TEST-IMAJIN-HOST-BOTH"
const TEST_HOST_LEFT_ONLY = "TEST-IMAJIN-HOST-LEFT"
const TEST_HOST_RIGHT_ONLY = "TEST-IMAJIN-HOST-RIGHT"
const TEST_HOST_NEITHER = "TEST-IMAJIN-HOST-NONE"

function registerTestCards(): void {
    const base = getCard(BASE_SPIRIT)
    CARD_DB.set(TEST_HOST_BOTH, {
        ...base,
        cardId: TEST_HOST_BOTH,
        name: "テスト合体元・両方可",
        colors: ["red"],
        cost: 5,
        family: ["星竜"],
        symbol: ["red"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [],
    })
    CARD_DB.set(TEST_HOST_LEFT_ONLY, {
        ...base,
        cardId: TEST_HOST_LEFT_ONLY,
        name: "テスト合体元・左のみ",
        colors: ["blue"],
        cost: 5,
        family: ["闘神"],
        symbol: ["blue"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        effects: [],
    })
    CARD_DB.set(TEST_HOST_RIGHT_ONLY, {
        ...base,
        cardId: TEST_HOST_RIGHT_ONLY,
        name: "テスト合体元・右のみ",
        colors: ["red"],
        cost: 2,
        family: ["星竜"],
        symbol: ["red"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [],
    })
    CARD_DB.set(TEST_HOST_NEITHER, {
        ...base,
        cardId: TEST_HOST_NEITHER,
        name: "テスト合体元・不可",
        colors: ["blue"],
        cost: 2,
        symbol: ["blue"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [],
    })
    CARD_DB.set(TEST_IMAJIN, {
        ...base,
        cardId: TEST_IMAJIN,
        name: "テスト異魔神ブレイヴ",
        type: "brave",
        colors: ["red"],
        cost: 4,
        reduction: [],
        symbol: ["red"],
        family: [], // 系統「異魔神」は見ず braveSlots の有無だけで判定する（Q29235）
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveKind: "imajin", braveSlots: {
            left: { minCost: 4 },
            right: { symbolColor: "red" },
        },
        effects: [
            {
                id: `${TEST_IMAJIN}-e1`,
                kind: "triggered",
                optional: false,
                trigger: "onAttack",
                whileCombined: "left",
                levels: null,
                action: { type: "draw", count: 1 },
            },
            {
                id: `${TEST_IMAJIN}-e2`,
                kind: "triggered",
                optional: false,
                trigger: "onAttack",
                whileCombined: "right",
                levels: null,
                action: { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 },
            },
            {
                id: `${TEST_IMAJIN}-e3`,
                kind: "aura",
                whileCombined: true,
                levels: null,
                aura: { type: "bp", target: "self", amount: 1000 },
            },
            {
                id: `${TEST_IMAJIN}-e4`,
                kind: "aura",
                whileCombined: true,
                levels: null,
                aura: {
                    type: "bp",
                    target: "self",
                    amount: 5000,
                    condition: { braveBothSlots: { family: "星竜" } },
                },
            },
            {
                id: `${TEST_IMAJIN}-e5`,
                kind: "triggered",
                optional: false,
                trigger: "onAttack",
                whileCombined: "left",
                levels: null,
                condition: { braveBothSlots: { family: "星竜" } },
                action: { type: "draw", count: 2 },
            },
        ],
    } as never)
}

registerTestCards()

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE_SPIRIT)
    s.players.p2.deck = Array.from({ length: 40 }, () => BASE_SPIRIT)
    return s
}

function put(s: GameState, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players.p1.field.spirits.push(inst)
    return inst
}

console.log("=== 1. 1体目の合体：両方満たす→選択／片方のみ→自動／不適合→拒否／直接合体召喚 ===")
{
    // 1a: 両方満たすホスト → 左右選択プロンプトが出て、選んだ枠に入る
    const s1 = game("imajin-1a", true)
    const hostBoth = put(s1, TEST_HOST_BOTH)
    const brave = put(s1, TEST_IMAJIN)
    const err = handleAction(s1, "p1", {
        type: "combineBrave",
        braveInstanceId: brave.instanceId,
        hostInstanceId: hostBoth.instanceId,
    })
    assert(err === null, `1a: 合体開始に成功（err=${err}）`)
    assert(s1.pendingChoice !== null && s1.pendingChoice.kind === "option", "1a: 両方満たすときは左右選択が立つ")
    assert(
        Boolean(s1.pendingChoice!.options?.includes(IMAJIN_SLOT_LEFT) && s1.pendingChoice!.options?.includes(IMAJIN_SLOT_RIGHT)),
        "1a: 左・右の両方が選択肢に出る",
    )
    const pickErr = handleAction(s1, "p1", { type: "resolveChoice", option: IMAJIN_SLOT_RIGHT })
    assert(pickErr === null, `1a: 右枠選択に成功（err=${pickErr}）`)
    assert(s1.pendingChoice === null, "1a: 選択完了で pendingChoice が解消")
    assert(hostBoth.braveRefs?.length === 1 && hostBoth.braveRefs[0]!.slot === "right", "1a: 選んだ right 枠に入る")
    assert(s1.players.p1.field.combinedBraves.length === 1, "1a: combinedBraves に1体")

    // 1b: 片方だけ満たすホスト → 選択なしで自動でその枠へ
    const s2 = game("imajin-1b", true)
    const hostLeft = put(s2, TEST_HOST_LEFT_ONLY)
    const brave2 = put(s2, TEST_IMAJIN)
    const err2 = handleAction(s2, "p1", {
        type: "combineBrave",
        braveInstanceId: brave2.instanceId,
        hostInstanceId: hostLeft.instanceId,
    })
    assert(err2 === null, `1b: 片方一致の合体に成功（err=${err2}）`)
    assert(s2.pendingChoice === null, "1b: 片方だけ満たすときは選択を出さず自動合体")
    assert(hostLeft.braveRefs?.length === 1 && hostLeft.braveRefs[0]!.slot === "left", "1b: 自動で left 枠に入る")

    // 1c: どちらの枠も満たさないホスト → 拒否
    const s3 = game("imajin-1c", true)
    const hostNone = put(s3, TEST_HOST_NEITHER)
    const brave3 = put(s3, TEST_IMAJIN)
    const err3 = handleAction(s3, "p1", {
        type: "combineBrave",
        braveInstanceId: brave3.instanceId,
        hostInstanceId: hostNone.instanceId,
    })
    assert(err3 !== null, "1c: どちらの枠も満たさないホストには合体できない")

    // 1d: 直接合体召喚でも1体だけ合体し、両方満たすホストなら左右を選ばせる
    const s4 = game("imajin-1d", true)
    const hostDirect = put(s4, TEST_HOST_BOTH)
    s4.players.p1.hand = [TEST_IMAJIN]
    const err4 = handleAction(s4, "p1", {
        type: "summon",
        handIndex: 0,
        braveTargetInstanceId: hostDirect.instanceId,
    })
    assert(err4 === null, `1d: 直接合体召喚に成功（err=${err4}）`)
    assert(s4.pendingChoice !== null && s4.pendingChoice.kind === "option", "1d: 直接合体召喚でも左右選択が立つ")
    const pickErr4 = handleAction(s4, "p1", { type: "resolveChoice", option: IMAJIN_SLOT_LEFT })
    assert(pickErr4 === null, `1d: 左枠選択に成功（err=${pickErr4}）`)
    assert(hostDirect.braveRefs?.length === 1 && hostDirect.braveRefs[0]!.slot === "left", "1d: 直接合体召喚で left 枠に入る")
}

console.log("=== 2. 2体目は空いた枠に自動合体・同一ホストや3体目は合体できない（Q565・Q11853） ===")
{
    const s = game("imajin-2", true)
    const hostLeft = put(s, TEST_HOST_LEFT_ONLY)
    const hostBoth = put(s, TEST_HOST_BOTH)
    const hostThird = put(s, TEST_HOST_RIGHT_ONLY)
    const brave = put(s, TEST_IMAJIN)

    // 1体目：左のみ一致 → 自動で left
    assert(
        handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostLeft.instanceId }) === null,
        "2: 1体目の合体成功",
    )
    assert(hostLeft.braveRefs?.[0]?.slot === "left", "2: 1体目は left")

    // すでに合体している同じホストには重ねて合体できない
    const dupErr = handleAction(s, "p1", {
        type: "combineBrave",
        braveInstanceId: brave.instanceId,
        hostInstanceId: hostLeft.instanceId,
    })
    assert(dupErr !== null, "2: 同じホストには2重に合体できない")

    // 2体目：両方満たすホストでも、空いている right 枠に自動で入る（選択なし）
    const err2 = handleAction(s, "p1", {
        type: "combineBrave",
        braveInstanceId: brave.instanceId,
        hostInstanceId: hostBoth.instanceId,
    })
    assert(err2 === null, `2: 2体目の合体に成功（err=${err2}）`)
    assert(s.pendingChoice === null, "2: 2体目は空いた枠へ自動合体（選択なし）")
    assert(hostBoth.braveRefs?.length === 1 && hostBoth.braveRefs[0]!.slot === "right", "2: 2体目は right 枠に入る")
    assert(s.players.p1.field.combinedBraves.length === 1, "2: 異魔神の実体は1つのまま")

    // 3体目：両枠埋まっているので合体できない
    const err3 = handleAction(s, "p1", {
        type: "combineBrave",
        braveInstanceId: brave.instanceId,
        hostInstanceId: hostThird.instanceId,
    })
    assert(err3 !== null, "2: 3体目は合体できない")
}

console.log("=== 3. whileCombined の門（left / right / true）と braveBothSlots 偽のケース ===")
{
    const s = game("imajin-3", false)
    const hostLeft = put(s, TEST_HOST_LEFT_ONLY) // 青・コスト5・BP4000
    const hostRight = put(s, TEST_HOST_RIGHT_ONLY) // 赤・コスト2・BP2000
    const brave = put(s, TEST_IMAJIN)

    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostLeft.instanceId }) === null, "3: 左合体")
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostRight.instanceId }) === null, "3: 右合体")
    refreshLevelAsOverrides(s)

    // whileCombined:true のオーラ (+1000) と braveLevels (+3000) は両ホストに乗る。
    // 左が青なので braveBothSlots:{color:"red"} は偽 → +5000 は乗らない
    assert(effectiveBp(s, "p1", hostLeft) === 8000, `3a: 左ホスト BP=4000+3000+1000=8000（実際=${effectiveBp(s, "p1", hostLeft)}）`)
    assert(effectiveBp(s, "p1", hostRight) === 6000, `3a: 右ホスト BP=2000+3000+1000=6000（実際=${effectiveBp(s, "p1", hostRight)}）`)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "3: アタックステップへ")
    // 3b: 左ホストでアタック → left のドロー1だけ発火、right のコアブ・braveBothSlots のドロー2は不発
    const handBeforeL = s.players.p1.hand.length
    const coresBeforeL = hostLeft.cores
    assert(handleAction(s, "p1", { type: "attack", instanceId: hostLeft.instanceId }) === null, "3b: 左ホストのアタック")
    assert(s.players.p1.hand.length === handBeforeL + 1, `3b: left 効果のみ発火し手札+1（実際=+${s.players.p1.hand.length - handBeforeL}）`)
    assert(hostLeft.cores === coresBeforeL, "3b: right 効果は左ホストでは発揮しない")

    // バトルを終わらせて右ホストでアタック
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })

    // 3c: 右ホストでアタック → right のコアブ1だけ発火、left のドロー1は不発
    const handBeforeR = s.players.p1.hand.length
    const coresBeforeR = hostRight.cores
    assert(handleAction(s, "p1", { type: "attack", instanceId: hostRight.instanceId }) === null, "3c: 右ホストのアタック")
    assert(hostRight.cores === coresBeforeR + 1, `3c: right 効果のみ発火しコア+1（実際=+${hostRight.cores - coresBeforeR}）`)
    assert(s.players.p1.hand.length === handBeforeR, "3c: left 効果は右ホストでは発揮しない")
}

console.log("=== 4. braveBothSlots（片方だけ合体→偽／両方満たす→真） ===")
{
    const s = game("imajin-4", false)
    const hostLeftRed = put(s, TEST_HOST_BOTH) // 赤・コスト5・BP4000
    const hostRightRed = put(s, TEST_HOST_RIGHT_ONLY) // 赤・コスト2・BP2000
    const brave = put(s, TEST_IMAJIN)

    // 4a: 片方だけ合体（左のみ赤）→ braveBothSlots は偽
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostLeftRed.instanceId }) === null, "4a: 1体目合体")
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", hostLeftRed) === 8000, `4a: 片方合体では braveBothSlots 偽で BP=8000（実際=${effectiveBp(s, "p1", hostLeftRed)}）`)

    // 4b: 2体目も赤を右に合体 → 両方赤で braveBothSlots 真（オーラ +5000＆誘発追加ドロー2）
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostRightRed.instanceId }) === null, "4b: 2体目合体")
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", hostLeftRed) === 13000, `4b: 両方赤で左ホスト BP=13000（実際=${effectiveBp(s, "p1", hostLeftRed)}）`)
    assert(effectiveBp(s, "p1", hostRightRed) === 11000, `4b: 両方赤で右ホスト BP=11000（実際=${effectiveBp(s, "p1", hostRightRed)}）`)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "4b: アタックステップへ")
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: hostLeftRed.instanceId }) === null, "4b: 左ホストのアタック")
    assert(s.players.p1.hand.length === handBefore + 3, `4b: left ドロー1＋braveBothSlots ドロー2＝計3枚（実際=+${s.players.p1.hand.length - handBefore}）`)
}

console.log("=== 5. シンボル：2体それぞれにブレイヴのシンボルが足される ===")
{
    const s = game("imajin-5", false)
    const hostLeft = put(s, TEST_HOST_LEFT_ONLY) // 青1
    const hostRight = put(s, TEST_HOST_RIGHT_ONLY) // 赤1
    const uncombined = put(s, TEST_HOST_NEITHER) // 青1（合体しない）
    const brave = put(s, TEST_IMAJIN) // 赤1

    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostLeft.instanceId }) === null, "5: 左合体")
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostRight.instanceId }) === null, "5: 右合体")
    refreshLevelAsOverrides(s)

    assert(instanceSymbolCount(hostLeft) === 2, `5: 左ホストは青1+赤1=2シンボル（実際=${instanceSymbolCount(hostLeft)}）`)
    assert(instanceSymbolCount(hostRight) === 2, `5: 右ホストは赤1+赤1=2シンボル（実際=${instanceSymbolCount(hostRight)}）`)
    assert(instanceSymbolCount(uncombined) === 1, `5: 非合体スピリットには足されない（実際=${instanceSymbolCount(uncombined)}）`)
    assert(countSymbols(s.players.p1, ["red"]) === 3, `5: 盤面の赤シンボル合計=3（実際=${countSymbols(s.players.p1, ["red"])}）`)
    assert(countSymbols(s.players.p1, ["blue"]) === 2, `5: 盤面の青シンボル合計=2（実際=${countSymbols(s.players.p1, ["blue"])}）`)
    // Q579：「白としても扱う」ホストは、足された異魔神のシンボルも白として数える（timedColors は refreshLevelAsOverrides が作り直すので、その後に置く）
    hostLeft.timedColors = ["white"]
    assert(countSymbols(s.players.p1, ["white"]) === 2, `5: 白としても扱う左ホストは青1+赤1を白2つとして数える（実際=${countSymbols(s.players.p1, ["white"])}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1553）")
