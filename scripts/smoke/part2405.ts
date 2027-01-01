// smoke パート2405（BS5253-u18：BS53-059・BS53-061・BS53-062 と部品 F5253-34・F5253-35・F5253-36。
// 設計：docs/design/BS5253_PLAN_basic.md BS53-059/061/062・docs/design/BS53_QA.md Q8401〜Q8405）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const MYSTERIO = "BS53-059" // WBSレスラー マスク・ザ・ミステリオ（青・コスト4）
const TIGER = "BS53-061" // WBSレジェンド タイガーマスター（青・コスト6）
const GABIA = "BS53-062" // WBSレスラー ガビーア（青・コスト7）
const SHURIA = "BS53-060" // WBSレスラー シュリア（青・コスト5）
const TREASURE = "BS28-071" // 海帝国の秘宝（青・ネクサス・Lv2自アタック時青スピリット等の手札破棄-1）
const VIRTUES = "BS38-065" // No.36 バーチャスアイランド（青・ネクサス・手札破棄時にコア+1）
const PASTURE = "BS11-065" // 満天の牧草地（緑・ネクサス・メインステップ手札破棄禁止）
const ARMOR_BLUE3 = "BS19-036" // 近衛機バイキング1号（白・コスト3・Lv1【重装甲：白/青】）
const VANILLA1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VANILLA2 = "BS01-003" // テラノセイバー（赤・コスト2・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MYSTERIO).name === "WBSレスラー マスク・ザ・ミステリオ" && getCard(MYSTERIO).cost === 4 && getCard(MYSTERIO).colors.includes("blue"), "BS53-059確認")
    assert(getCard(TIGER).name === "WBSレジェンド タイガーマスター" && getCard(TIGER).cost === 6 && getCard(TIGER).colors.includes("blue"), "BS53-061確認")
    assert(getCard(GABIA).name === "WBSレスラー ガビーア" && getCard(GABIA).cost === 7 && getCard(GABIA).colors.includes("blue"), "BS53-062確認")
    assert(getCard(SHURIA).name === "WBSレスラー シュリア" && getCard(SHURIA).cost === 5, "BS53-060確認")
    assert(getCard(TREASURE).name === "海帝国の秘宝" && getCard(TREASURE).type === "nexus", "BS28-071確認")
    assert(getCard(VIRTUES).name === "No.36 バーチャスアイランド" && getCard(VIRTUES).type === "nexus", "BS38-065確認")
    assert(getCard(PASTURE).name === "満天の牧草地" && getCard(PASTURE).type === "nexus", "BS11-065確認")
    assert(getCard(ARMOR_BLUE3).name === "近衛機バイキング1号" && getCard(ARMOR_BLUE3).cost === 3, "BS19-036確認")
    assert(getCard(VANILLA1).name === "ロクケラトプス" && getCard(VANILLA1).cost === 1, "BS01-002確認")
    assert(getCard(VANILLA2).name === "テラノセイバー" && getCard(VANILLA2).cost === 2, "BS01-003確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].trashCards = []
        s.players[pid].deck = Array.from({ length: 20 }, () => VANILLA1)
    }
    return s
}

console.log("=== 1. BS53-059（F5253-34：手札破棄/手元行き誘発・同名ターン1回・e2アタック時） ===")
{
    // 1-a. 動く：自分のWBSスピリットの効果で破棄され、ボイドからコア1個をリザーブに置く
    const s = game("u18-059-a")
    const wbs = putOnField(s, "p1", SHURIA, 1)
    s.players.p1.hand = [MYSTERIO]
    const before = s.players.p1.reserve
    resolveAction(s, "p1", wbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(s.players.p1.trashCards.includes(MYSTERIO), "1-a: BS53-059がトラッシュへ破棄された")
    assert(s.players.p1.reserve === before + 1, `1-a: WBSスピリットの効果で破棄されリザーブ+1 (got ${s.players.p1.reserve})`)

    // 1-b. 動かない：同じターンの2枚目は同名ターン1回で置かれない
    s.players.p1.hand = [MYSTERIO]
    const before2 = s.players.p1.reserve
    resolveAction(s, "p1", wbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(s.players.p1.reserve === before2, `1-b: 同ターンの2枚目はコアが増えない (got ${s.players.p1.reserve})`)

    // 1-c. 動く：自分のWBSスピリットの効果で手札から直接手元に置かれても誘発する
    const sTeg = game("u18-059-teg")
    const wbsTeg = putOnField(sTeg, "p1", SHURIA, 1)
    sTeg.players.p1.hand = [MYSTERIO]
    const resTegBefore = sTeg.players.p1.reserve
    resolveAction(sTeg, "p1", wbsTeg, { type: "toTegamoto", count: 1 }, undefined, ["blue"], "spirit")
    assert(sTeg.players.p1.tegamoto.includes(MYSTERIO), "1-c: BS53-059が手元に置かれた")
    assert(sTeg.players.p1.reserve === resTegBefore + 1, `1-c: WBSスピリットの効果で手元に置かれてリザーブ+1 (got ${sTeg.players.p1.reserve})`)

    // 1-d. 動く：自分の「創界神ラクシュミー」の効果で破棄されても誘発する
    const sLak = game("u18-059-lak")
    const lak = putOnField(sLak, "p1", VIRTUES, 1)
    lak.namesAsContinuous = ["創界神ラクシュミー"]
    sLak.players.p1.hand = [MYSTERIO]
    const resLakBefore = sLak.players.p1.reserve
    resolveAction(sLak, "p1", lak, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "nexus")
    assert(sLak.players.p1.reserve === resLakBefore + 1, `1-d: 創界神ラクシュミーの効果で破棄されリザーブ+1 (got ${sLak.players.p1.reserve})`)

    // 1-e. 動かない：相手の効果／WBSでない自分のスピリットの効果では誘発しない
    const sOpp = game("u18-059-opp")
    const oppWbs = putOnField(sOpp, "p2", SHURIA, 1)
    sOpp.players.p1.hand = [MYSTERIO]
    const resOppBefore = sOpp.players.p1.reserve
    resolveAction(sOpp, "p2", oppWbs, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["blue"], "spirit")
    assert(sOpp.players.p1.reserve === resOppBefore, "1-e: 相手の効果で破棄されてもコアは増えない")

    const sNonWbs = game("u18-059-nonwbs")
    const nonWbs = putOnField(sNonWbs, "p1", VANILLA1, 1)
    sNonWbs.players.p1.hand = [MYSTERIO]
    const resNonBefore = sNonWbs.players.p1.reserve
    resolveAction(sNonWbs, "p1", nonWbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["red"], "spirit")
    assert(sNonWbs.players.p1.reserve === resNonBefore, "1-e: WBSでない自分のスピリットの効果では増えない")

    // 1-f. BS53-059-e2（Lv1アタック時）：リザーブ+1
    const sAtk = game("u18-059-e2")
    const m = putOnField(sAtk, "p1", MYSTERIO, 1)
    const resAtkBefore = sAtk.players.p1.reserve
    handleAction(sAtk, "p1", { type: "attack", instanceId: m.instanceId })
    assert(sAtk.players.p1.reserve === resAtkBefore + 1, `1-f: BS53-059-e2アタック時でリザーブ+1 (got ${sAtk.players.p1.reserve})`)
}

console.log("=== 2. BS53-061（F5253-35：手元置き換え + e2召喚時 + F5253-36：重み付き手札破棄） ===")
{
    // 2-a. F5253-35 動く（非対話・Q8403）：WBSスピリットの効果で破棄され手元に置け、BS38-065も誘発する
    const s = game("u18-061-f35")
    const wbs = putOnField(s, "p1", SHURIA, 1)
    const nex = putOnField(s, "p1", VIRTUES, 0)
    s.players.p1.hand = [TIGER]
    resolveAction(s, "p1", wbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(s.players.p1.tegamoto.includes(TIGER) && !s.players.p1.trashCards.includes(TIGER), "2-a: BS53-061がトラッシュのかわりに手元に置かれた")
    assert(nex.cores === 1, `2-a(Q8403): 手元に置かれても手札破棄誘発（BS38-065）が発揮する (got ${nex.cores})`)

    // 2-b. F5253-35 動く（対話：置く／断るの両方確認）
    const sIntYes = game("u18-061-f35-int-yes", true)
    const wbsIY = putOnField(sIntYes, "p1", SHURIA, 1)
    const nexIY = putOnField(sIntYes, "p1", VIRTUES, 0)
    sIntYes.players.p1.hand = [TIGER]
    resolveAction(sIntYes, "p1", wbsIY, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(sIntYes.pendingChoice?.kind === "option" && (sIntYes.pendingChoice.options?.includes("手元に置く") ?? false), "2-b: 対話で手元置きの確認が出る")
    handleAction(sIntYes, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(sIntYes.players.p1.tegamoto.includes(TIGER) && !sIntYes.players.p1.trashCards.includes(TIGER), "2-b: 手元に置くを選んで手元へ")
    assert(nexIY.cores === 1, "2-b(Q8403): 対話で手元に置いた後も手札破棄誘発が発揮する")

    const sIntNo = game("u18-061-f35-int-no", true)
    const wbsIN = putOnField(sIntNo, "p1", SHURIA, 1)
    const nexIN = putOnField(sIntNo, "p1", VIRTUES, 0)
    sIntNo.players.p1.hand = [TIGER]
    resolveAction(sIntNo, "p1", wbsIN, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(sIntNo.pendingChoice?.kind === "option", "2-b: 断る側でも確認が出る")
    handleAction(sIntNo, "p1", { type: "resolveChoice", option: "トラッシュに置く" })
    assert(!sIntNo.players.p1.tegamoto.includes(TIGER) && sIntNo.players.p1.trashCards.includes(TIGER), "2-b: トラッシュに置くを選んでトラッシュへ")
    assert(nexIN.cores === 1, "2-b: トラッシュに置いた場合も手札破棄誘発が発揮する")

    // 2-c. F5253-35 動かない：相手の効果／WBSでない自分のスピリットの効果ではトラッシュへ行く
    const sOpp = game("u18-061-f35-opp")
    const oppWbs = putOnField(sOpp, "p2", SHURIA, 1)
    sOpp.players.p1.hand = [TIGER]
    resolveAction(sOpp, "p2", oppWbs, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["blue"], "spirit")
    assert(!sOpp.players.p1.tegamoto.includes(TIGER) && sOpp.players.p1.trashCards.includes(TIGER), "2-c: 相手の効果ではトラッシュへ行く")

    // 2-d. BS53-061-e2（Lv1召喚時）：自分のネクサスにボイドからコア2個を置く
    const sSum = game("u18-061-e2")
    sSum.phase = "main"
    const nexSum = putOnField(sSum, "p1", VIRTUES, 0)
    sSum.players.p1.hand = [TIGER]
    handleAction(sSum, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(nexSum.cores === 2, `2-d: BS53-061-e2召喚時でネクサスにコア+2 (got ${nexSum.cores})`)

    // 2-e. F5253-36 動く（非対話・BS53-061-e3）：Lv2アタック時、2枚ドロー後WBSスピリット1枚だけ破棄して済む
    const sW = game("u18-061-f36")
    const tiger = putOnField(sW, "p1", TIGER, 3) // Lv2
    sW.players.p1.hand = [VANILLA1, VANILLA2, SHURIA]
    sW.players.p1.deck = [VANILLA1, VANILLA2, VANILLA1, VANILLA2]
    handleAction(sW, "p1", { type: "attack", instanceId: tiger.instanceId })
    assert(sW.players.p1.trashCards.length === 1 && sW.players.p1.trashCards[0] === SHURIA, `2-e: WBSスピリット1枚だけ破棄して済む (got ${sW.players.p1.trashCards.join(",")})`)
    assert(sW.players.p1.hand.length === 4, `2-e: 手札は3+2-1=4枚残る (got ${sW.players.p1.hand.length})`)

    // 2-f. F5253-36 動く（対話・Q8401）：WBSスピリットを選べば1枚で完了／通常1枚目を選べば2枚目にWBSは選べない
    const sWI1 = game("u18-061-f36-int1", true)
    const tigerI1 = putOnField(sWI1, "p1", TIGER, 3)
    sWI1.players.p1.hand = [VANILLA1, SHURIA]
    sWI1.players.p1.deck = [VANILLA2, VANILLA1, VANILLA1]
    handleAction(sWI1, "p1", { type: "attack", instanceId: tigerI1.instanceId })
    assert(sWI1.pendingChoice?.kind === "card" && sWI1.pendingChoice.cardZone === "hand", "2-f(1): 1枚目の手札選択が出る")
    const shuriaIdx = sWI1.players.p1.hand.indexOf(SHURIA)
    assert(sWI1.pendingChoice?.cardIndices?.includes(shuriaIdx) ?? false, "2-f(1): 1枚目にWBSスピリットを選べる")
    handleAction(sWI1, "p1", { type: "resolveChoice", cardIndex: shuriaIdx })
    assert(sWI1.pendingChoice === null, "2-f(1)(Q8401): WBSスピリット1枚破棄で完了し2枚目は聞かれない")
    assert(sWI1.players.p1.trashCards.length === 1 && sWI1.players.p1.trashCards[0] === SHURIA, "2-f(1): WBSスピリット1枚のみ破棄")

    const sWI2 = game("u18-061-f36-int2", true)
    const tigerI2 = putOnField(sWI2, "p1", TIGER, 3)
    sWI2.players.p1.hand = [VANILLA1, SHURIA]
    sWI2.players.p1.deck = [VANILLA2, VANILLA1, VANILLA1]
    handleAction(sWI2, "p1", { type: "attack", instanceId: tigerI2.instanceId })
    assert(sWI2.pendingChoice?.kind === "card", "2-f(2): 1枚目の選択が出る")
    const nonWbsIdx = sWI2.players.p1.hand.indexOf(VANILLA1)
    handleAction(sWI2, "p1", { type: "resolveChoice", cardIndex: nonWbsIdx })
    assert(sWI2.pendingChoice?.kind === "card", "2-f(2): 通常1枚目破棄後、2枚目の選択が出る")
    const shuriaIdx2 = sWI2.players.p1.hand.indexOf(SHURIA)
    assert(!(sWI2.pendingChoice?.cardIndices?.includes(shuriaIdx2) ?? false), "2-f(2)(Q8401): 2枚目の候補にWBSスピリットは含まれない")
    handleAction(sWI2, "p1", { type: "resolveChoice", cardIndex: sWI2.pendingChoice!.cardIndices![0]! })
    assert(sWI2.pendingChoice === null && sWI2.players.p1.trashCards.length === 2, "2-f(2): 通常カード2枚破棄で完了")

    // 2-g. F5253-36 Q8402（海帝国の秘宝Lv2の下）：WBSスピリットは破棄できず、WBSでない手札1枚を破棄する
    const sQ8402a = game("u18-061-q8402-a", true)
    const tigerQ1 = putOnField(sQ8402a, "p1", TIGER, 3)
    putOnField(sQ8402a, "p1", TREASURE, 1) // Lv2（コア1）
    refreshLevelAsOverrides(sQ8402a)
    sQ8402a.players.p1.hand = [SHURIA]
    sQ8402a.players.p1.deck = [VANILLA1, VANILLA2, VANILLA1]
    handleAction(sQ8402a, "p1", { type: "attack", instanceId: tigerQ1.instanceId })
    assert(sQ8402a.pendingChoice?.kind === "card", "2-g(Q8402): 海帝国の秘宝Lv2の下で選択が出る")
    const wbsIndices = sQ8402a.players.p1.hand.map((id, i) => (id === SHURIA ? i : -1)).filter((i) => i !== -1)
    for (const wi of wbsIndices) {
        assert(!(sQ8402a.pendingChoice?.cardIndices?.includes(wi) ?? false), "2-g(Q8402): WBSスピリットは候補に含まれない")
    }
    const vanIdx = sQ8402a.players.p1.hand.indexOf(VANILLA1)
    assert(sQ8402a.pendingChoice?.cardIndices?.length === 2 && sQ8402a.pendingChoice.cardIndices.includes(vanIdx), "2-g(Q8402): WBSでない2枚だけが候補")
    handleAction(sQ8402a, "p1", { type: "resolveChoice", cardIndex: vanIdx })
    assert(sQ8402a.pendingChoice === null, "2-g(Q8402): 1枚破棄で完了")
    assert(sQ8402a.players.p1.trashCards.length === 1 && sQ8402a.players.p1.trashCards[0] === VANILLA1, "2-g(Q8402): WBSでない手札1枚のみ破棄")

    // 2-h. F5253-36 Q8402（海帝国の秘宝Lv2の下・手札がWBSのみ）：手札すべてを公開して破棄しない
    const sQ8402b = game("u18-061-q8402-b")
    const tigerQ2 = putOnField(sQ8402b, "p1", TIGER, 3)
    putOnField(sQ8402b, "p1", TREASURE, 1) // Lv2
    refreshLevelAsOverrides(sQ8402b)
    sQ8402b.players.p1.hand = [SHURIA]
    sQ8402b.players.p1.deck = [SHURIA, SHURIA, SHURIA]
    const logBefore = sQ8402b.log.length
    handleAction(sQ8402b, "p1", { type: "attack", instanceId: tigerQ2.instanceId })
    assert(sQ8402b.players.p1.trashCards.length === 0 && sQ8402b.players.p1.hand.length === 3, `2-h(Q8402): WBSのみなら破棄せず手札3枚のまま (trash=${sQ8402b.players.p1.trashCards.length}, hand=${sQ8402b.players.p1.hand.length})`)
    assert(sQ8402b.log.slice(logBefore).some((l) => l.includes("手札すべてを公開した")), "2-h(Q8402): 手札すべてを公開したログが出る")

    // 2-i. 既存禁止の連動：満天の牧草地（メインステップ手札破棄禁止）が重み付き手札破棄にも効く
    const sBan = game("u18-061-ban")
    sBan.phase = "main"
    const tigerBan = putOnField(sBan, "p1", TIGER, 3)
    putOnField(sBan, "p2", PASTURE, 0)
    refreshLevelAsOverrides(sBan)
    sBan.players.p1.hand = [SHURIA, VANILLA1]
    resolveAction(
        sBan,
        "p1",
        tigerBan,
        { type: "discard", from: "hand", side: "own", count: 2, weighted: { pick: { cardType: "spirit", nameIncludes: "WBS" }, weight: 2 } },
        undefined,
        ["blue"],
        "spirit",
    )
    assert(sBan.players.p1.trashCards.length === 0 && sBan.players.p1.hand.length === 2, "2-i: 満天の牧草地でメインステップの重み付き手札破棄が止まる")
}

console.log("=== 3. BS53-062（F5253-35：手元置き換え + e2 3ドロー2破棄 + e3 最低コスト破壊 Q8404） ===")
{
    // 3-a. BS53-062-e1（Q8405）：WBSスピリットの効果で破棄され手元に置け、手札破棄誘発も発揮する
    const s = game("u18-062-f35")
    const wbs = putOnField(s, "p1", TIGER, 1)
    const nex = putOnField(s, "p1", VIRTUES, 0)
    s.players.p1.hand = [GABIA]
    resolveAction(s, "p1", wbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(s.players.p1.tegamoto.includes(GABIA) && !s.players.p1.trashCards.includes(GABIA), "3-a: BS53-062がトラッシュのかわりに手元に置かれた")
    assert(nex.cores === 1, "3-a(Q8405): 手元に置かれてもBS38-065が発揮する")

    // 3-b. BS53-062-e1 動かない：相手の効果ではトラッシュへ行く
    const sOpp = game("u18-062-f35-opp")
    const oppWbs = putOnField(sOpp, "p2", SHURIA, 1)
    sOpp.players.p1.hand = [GABIA]
    resolveAction(sOpp, "p2", oppWbs, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["blue"], "spirit")
    assert(!sOpp.players.p1.tegamoto.includes(GABIA) && sOpp.players.p1.trashCards.includes(GABIA), "3-b: 相手の効果ではトラッシュへ行く")

    // 3-c. BS53-062-e2（Lv1アタック時）：3枚ドロー後2枚破棄（任意：断ればドローも破棄もなし）
    const sE2 = game("u18-062-e2")
    const gabia1 = putOnField(sE2, "p1", GABIA, 1) // Lv1
    sE2.players.p1.hand = [VANILLA1]
    handleAction(sE2, "p1", { type: "attack", instanceId: gabia1.instanceId })
    assert(sE2.players.p1.hand.length === 2 && sE2.players.p1.trashCards.length === 2, `3-c: 3ドロー2破棄で手札1+3-2=2枚・トラッシュ2枚 (hand=${sE2.players.p1.hand.length}, trash=${sE2.players.p1.trashCards.length})`)

    const sE2No = game("u18-062-e2-no", true)
    const gabiaNo = putOnField(sE2No, "p1", GABIA, 1)
    sE2No.players.p1.hand = [VANILLA1]
    handleAction(sE2No, "p1", { type: "attack", instanceId: gabiaNo.instanceId })
    assert(sE2No.pendingChoice?.kind === "option", "3-c: 対話で任意確認が出る")
    handleAction(sE2No, "p1", { type: "resolveChoice" })
    assert(sE2No.players.p1.hand.length === 1 && sE2No.players.p1.trashCards.length === 0, "3-c: 断ったときはドローも破棄もしない")

    // 3-d. BS53-062-e3（Lv2アタック時・Q8404）：最低コストが重装甲青なら次に低い受けられるスピリットを破壊
    const sE3 = game("u18-062-e3")
    const gabia2 = putOnField(sE3, "p1", GABIA, 3) // Lv2
    const armored = putOnField(sE3, "p2", ARMOR_BLUE3, 1) // コスト3・重装甲青
    const target5 = putOnField(sE3, "p2", SHURIA, 1) // コスト5
    refreshLevelAsOverrides(sE3)
    handleAction(sE3, "p1", { type: "attack", instanceId: gabia2.instanceId })
    assert(sE3.players.p2.field.spirits.some((sp) => sp.instanceId === armored.instanceId), "3-d(Q8404): 重装甲青のコスト3は残る")
    assert(!sE3.players.p2.field.spirits.some((sp) => sp.instanceId === target5.instanceId), "3-d(Q8404): 次に低いコスト5が破壊された")

    // 3-e. BS53-062-e3 動かない：全員が効果を受けなければ破壊なし
    const sE3None = game("u18-062-e3-none")
    const gabia3 = putOnField(sE3None, "p1", GABIA, 3)
    const onlyArmored = putOnField(sE3None, "p2", ARMOR_BLUE3, 1)
    refreshLevelAsOverrides(sE3None)
    handleAction(sE3None, "p1", { type: "attack", instanceId: gabia3.instanceId })
    assert(sE3None.players.p2.field.spirits.some((sp) => sp.instanceId === onlyArmored.instanceId), "3-e: 全員が重装甲青なら破壊なし")
}

console.log("=== 組み合わせ：BS53-056 がいるとき、破棄のかわりに手元に置いた・裏向きで手元に置いた場合も「手札から」として働く（Q8405） ===")
for (const how of ["破棄のかわりに手元", "裏向きで手元"] as const) {
    const s = game(`p2405-cross-${how}`)
    s.phase = "attack"
    const vihaan = putOnField(s, "p1", "BS53-056", 5) // Lv2
    const src = putOnField(s, "p1", GABIA, 1)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [GABIA]
    const before = vihaan.cores
    if (how === "裏向きで手元") resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "tegamotoFaceDown", count: 1 })
    else resolveAction(s, "p1", src, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 0, `${how}：トラッシュには置かれていない`)
    assert(vihaan.cores === before + 1, `${how}：BS53-056 にコアが1個だけ置かれる（${before}→${vihaan.cores}）`)
}

console.log("✅ part2405 完了")
