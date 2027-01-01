// smoke パート1990（カードから選ぶ欄 CardPickView：選択待ちからの変換と、相手側へ送ってよい範囲。docs/design/CARD_PICK.md §4）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activeEffectText } from "../../shared/rules/activeEffect"

const VANILLA = "BS01-002" // ロクケラトプス
const LAMP = "BS12-083" // マジックランプ（3枚オープンし、ネクサス1枚を配置できる）
const NEXUS = "BS01-098" // 燃えさかる戦場
const SIGHT = "BS06-107" // セカンドサイト（3枚オープンし、好きな順番で戻す）
const X04 = "BS43-X04" // 闇輝石六将 機械獣神フェンリグ（相手のカード4枚を残す）
const MAJIRO = "BS43-040" // シールドマジロ
const VOLCANO = "BS43-084" // 凍れる火山
const JIRAIYA = "BS43-X03" // 忍煌龍ジークフリード・児雷也（【煌空蝉】）
const ORIGIN_A = "BS01-023" // 原始鳥フェニキオス
const ORIGIN_B = "BS01-038" // スケル・バイパー
const RIBBON = "BS01-146" // ドリームリボン（スピリット1体を手札に戻す）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [VANILLA, "ロクケラトプス"], [LAMP, "マジックランプ"], [NEXUS, "燃えさかる戦場"], [SIGHT, "セカンドサイト"],
        [X04, "闇輝石六将 機械獣神フェンリグ"], [MAJIRO, "シールドマジロ"], [VOLCANO, "凍れる火山"], [JIRAIYA, "忍煌龍ジークフリード・児雷也"],
        [ORIGIN_A, "原始鳥フェニキオス"], [ORIGIN_B, "スケル・バイパー"], [RIBBON, "ドリームリボン"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は ${name}`)
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 20 }, () => VANILLA)
    }
    return s
}

function cast(s: GameState, cardId: string, timing: "main" | "flash"): void {
    s.players.p1.hand.push(cardId)
    act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing })
}

console.log("=== 1. オープンしたカード：全部を並べ、選べないものは印だけ。相手には決定なしで届く ===")
{
    const s = game("open")
    s.players.p1.deck.unshift(NEXUS, VANILLA, VANILLA)
    cast(s, LAMP, "main")
    const mine = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(mine?.source?.cardId === LAMP && mine.audience === "both", "発生源はマジックランプ、二人に公開")
    assert(mine?.cards.map((c) => c.enabled).join() === "true,false,false", `ネクサスだけ選べる（${JSON.stringify(mine?.cards)}）`)
    assert(mine?.mode.kind === "one" && mine.decline !== null, "1枚選ぶ・断れる")
    const theirs = viewFor(s, { kind: "player", pid: "p2" }).cardPick
    assert(theirs?.cards.length === 3 && theirs.decline === null, "見ているだけの人にも3枚が届き、断るは無い")
    assert(theirs?.ask === "アキラがカードを選んでいます", `見ているだけの人の文（${theirs?.ask}）`)
    act(s, "p1", { type: "resolveChoice", cardIndex: Number(mine!.cards[0]!.key) })
    assert(s.pendingChoice?.kind !== "card" && viewFor(s, { kind: "player", pid: "p1" }).cardPick === undefined, "key をそのまま答えにして、配置の手順へ進む")
}

console.log("=== 2. 順番：断れない。答えは key の並び ===")
{
    const s = game("order")
    cast(s, SIGHT, "main")
    const cp = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(cp?.mode.kind === "order" && cp.decline === null && cp.cards.length === 3, "順番を決める・断れない・3枚")
    act(s, "p1", { type: "resolveChoice", order: cp!.cards.map((c) => c.key) })
    assert(s.pendingChoice === null, "順番を1回で送って終わる")
}

console.log("=== 3. 残すカード：相手の手札は裏向きで中身を送らない ===")
{
    const s = game("keep")
    const spirit = createInstance(VANILLA, 1, 1)
    s.players.p2.field.spirits = [spirit]
    s.players.p2.tegamoto = [VOLCANO]
    s.players.p2.hand = [ORIGIN_A, MAJIRO, ORIGIN_B, NEXUS]
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", null, { type: "keepAndReturnRest", side: "opponent", keep: 4, zones: ["hand", "tegamoto", "field"], to: "deckBottom" }, undefined, ["white"], "spirit", undefined, undefined, X04)
    const cp = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    const hidden = cp?.cards.filter((c) => c.zone === "oppHandHidden") ?? []
    assert(hidden.length === 4 && hidden.every((c) => c.cardId === null), "相手の手札4枚は cardId が null")
    assert(![ORIGIN_A, MAJIRO, ORIGIN_B, NEXUS].some((id) => JSON.stringify(cp).includes(id)), "相手の手札の番号が欄のどこにも無い")
    assert(cp?.audience === "none" && cp.mode.kind === "many" && cp.mode.min === 4, "裏向き・4枚選ぶ")
    assert(cp?.cards.some((c) => c.key === spirit.instanceId && c.zone === "field") === true, "場のカードも同じ欄に並ぶ")
    assert(viewFor(s, { kind: "player", pid: "p2" }).cardPick === undefined, "裏向きが混ざる選択は、見ているだけの人に送らない")
    act(s, "p1", { type: "resolveChoice", option: hidden[0]!.key })
    const after = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(after?.mode.kind === "many" && after.mode.min === 3 && after.cards.length === cp!.cards.length, "1枚送ると残り3枚。並ぶ枚数は同じ")
    assert(after?.cards.find((c) => c.key === hidden[0]!.key)?.enabled === false, "送り終えたカードは選べない")
}

console.log("=== 4. 【煌空蝉】：何の効果かは相手のマジックでなく児雷也 ===")
{
    const s = game("utsusemi")
    const j = createInstance(JIRAIYA, s.turn, 3)
    j.kourinOrigins = [ORIGIN_A, ORIGIN_B]
    s.players.p2.field.spirits = [j]
    refreshLevelAsOverrides(s)
    cast(s, RIBBON, "flash")
    if (s.pendingChoice?.pid === "p1") act(s, "p1", { type: "resolveChoice", instanceId: j.instanceId })
    const cp = viewFor(s, { kind: "player", pid: "p2" }).cardPick
    assert(cp?.source?.cardId === JIRAIYA, `発生源は児雷也（${cp?.source?.cardId}）`)
    assert(cp?.cards.map((c) => c.cardId).sort().join() === [ORIGIN_A, ORIGIN_B].sort().join(), "煌臨元の2枚が並ぶ")
    assert(viewFor(s, { kind: "player", pid: "p1" }).cardPick?.cards.length === 2, "煌臨元は公開なので、見ているだけの人にも届く")
}

console.log("=== 4.5 何の効果か：『煌臨時』の効果なら、その節だけを出す ===")
{
    const text = activeEffectText(getCard("BS41-023"), { by: "id", effectId: "BS41-023-e2" })!
    assert(text.includes("煌臨元カードとして") && !text.includes("ソウルコア"), `《煌臨》の文でなく『煌臨時』の文（${text}）`)
}

console.log("=== 4.6 「〜することで」の効果でも、通知に見出しが付く（付かないと《煌臨》の文が出る） ===")
{
    const s = game("payNotice")
    s.phase = "attack"
    s.players.p1.hand = ["BS42-013"]
    const x = createInstance("BS42-X05", 1, 2)
    s.players.p1.field.spirits = [x, createInstance("BS42-046", 1, 2)]
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "attack", instanceId: x.instanceId })
    const ev = s.events.find((e) => e.type === "effect")
    assert(ev?.type === "effect" && ev.heading?.includes("煌臨/アタック時") === true, `アタック時の見出しが付く（${JSON.stringify(ev)}）`)
}
{
    // グリードッグの『煌臨時』と『アタック時』は同じ中身の効果。アタックしたのに『煌臨時』の見出しを出さない
    const s = game("sameShape")
    s.phase = "attack"
    s.players.p2.hand = ["BS01-116"]
    const x = createInstance("BS42-071", 1, 4)
    const brave = createInstance("BS42-077", 1, 0)
    s.players.p1.field.combinedBraves = [brave]
    brave.braveCombined = true
    x.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players.p1.field.spirits = [x]
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "attack", instanceId: x.instanceId })
    const ev = s.events.find((e) => e.type === "effect" && e.cardId === "BS42-071")
    assert(ev?.type === "effect" && ev.heading?.includes("アタック時") === true, `合体アタック時の見出しが付く（${JSON.stringify(ev)}）`)
}

console.log("=== 5. 見た相手の手札：選ぶ人だけに届く ===")
{
    const s = game("seen")
    s.players.p2.hand = [ORIGIN_A, MAJIRO]
    s.pendingChoice = { pid: "p1", kind: "card", prompt: "破棄するカードを選んでください", cardZone: "hand", cardOwner: "p2", cardIndices: [0, 1], candidates: [], optional: false, selfInstanceId: null, sourceCardId: LAMP, action: { type: "draw", count: 1 } }
    const cp = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(cp?.audience === "you" && cp.cards.map((c) => c.cardId).join() === [ORIGIN_A, MAJIRO].join(), "あなただけに見えています・中身あり")
    assert(viewFor(s, { kind: "player", pid: "p2" }).cardPick === undefined, "見ているだけの人には送らない")
    s.pendingChoice = { ...s.pendingChoice, cardOwner: "p1" }
    s.players.p1.hand = [VANILLA, VANILLA]
    assert(viewFor(s, { kind: "player", pid: "p1" }).cardPick === undefined, "自分の手札は欄を出さず、そのまま押す")
}

console.log("=== 6. カードの付かない選択肢は欄の札にせず others に出す。相手には送らない ===")
{
    const s = game("others")
    s.players.p1.trashCards = [LAMP, NEXUS]
    s.pendingChoice = {
        pid: "p1", kind: "option", prompt: "配置するカードを選んでください", candidates: [], optional: false, selfInstanceId: null, sourceCardId: LAMP, action: { type: "noop" },
        options: [`[${getCard(NEXUS).name}]`, "配置しない"], optionCards: [{ cardId: NEXUS, zone: "trash", note: "コア3個" }, null],
    }
    const cp = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(cp?.cards.length === 1 && cp.cards[0]!.note === "コア3個" && cp.others.join() === "配置しない", `札は1枚・残りは others（${JSON.stringify(cp)}）`)
    assert(viewFor(s, { kind: "player", pid: "p2" }).cardPick?.others.length === 0, "見ているだけの人に、カードの付かない選択肢は送らない")
    s.pendingChoice = { ...s.pendingChoice, options: ["はい", "いいえ"], optionCards: [null, null] }
    assert(viewFor(s, { kind: "player", pid: "p1" }).cardPick === undefined, "カードの付いた選択肢が1つも無ければ欄を出さない")
}

console.log("=== 7. 手元・手札から選ぶ：手札が混ざるときは相手に送らない ===")
{
    const s = game("tegamoto")
    s.players.p2.tegamoto = [VOLCANO, MAJIRO]
    s.pendingChoice = { pid: "p1", kind: "target", prompt: "破棄する手元のカードを選んでください", candidates: [VOLCANO, MAJIRO], optional: false, selfInstanceId: null, sourceCardId: LAMP, action: { type: "noop" } }
    assert(viewFor(s, { kind: "player", pid: "p1" }).cardPick?.cards.map((c) => c.zone).join() === "tegamoto,tegamoto", "相手の手元のカードが欄に並ぶ")
    s.pendingChoice = { ...s.pendingChoice, kind: "option", candidates: [], options: ["手札の方", "手元の方"], optionCards: [{ cardId: ORIGIN_A, zone: "hand" }, { cardId: VOLCANO, zone: "tegamoto" }] }
    s.players.p1.hand = [ORIGIN_A]
    assert(viewFor(s, { kind: "player", pid: "p1" }).cardPick?.audience === "you", "手札が混ざれば「あなただけ」")
    assert(!JSON.stringify(viewFor(s, { kind: "player", pid: "p2" })).includes(ORIGIN_A), "手札の番号は相手に届かない")
}

console.log("=== 8. 見せている手札から選ぶ：オープンと区別する ===")
{
    const s = game("handOpen")
    s.revealedCards = { pid: "p2", cardIds: [MAJIRO, NEXUS], fromHand: true }
    s.pendingChoice = { pid: "p1", kind: "card", prompt: "破棄するカードを選んでください", cardZone: "reveal", cardIndices: [0], candidates: [], optional: false, selfInstanceId: null, sourceCardId: LAMP, action: { type: "noop" } }
    const cp = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(cp?.cards.every((c) => c.zone === "handOpen") === true && cp.cards.length === 2, "見せている手札の印になる")
}

console.log("=== 9. 発生源が分からなくても、選ぶ人の欄は出る（画面を止めない） ===")
{
    const s = game("noSource")
    s.players.p1.trashCards = [MAJIRO]
    s.pendingChoice = { pid: "p1", kind: "card", prompt: "手札に加えるカードを選んでください", cardZone: "trash", cardIndices: [0], candidates: [], optional: false, selfInstanceId: null, action: { type: "noop" } }
    const cp = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(cp?.source === null && cp.cards.length === 1, "source は null・カードは並ぶ")
    assert(viewFor(s, { kind: "player", pid: "p2" }).cardPick === undefined, "見ているだけの人には送らない")
}

console.log("=== 10. 何の効果か：海賊レッシャーの『アタック時』で【チェンジ】の文を出さない ===")
{
    const LESSHER = "CB04-050"
    assert(getCard(LESSHER).name === "仮面ライダービルド 海賊レッシャーフォーム", "CB04-050 は海賊レッシャーフォーム")
    const s = game("lessher")
    s.phase = "attack"
    const x = createInstance(LESSHER, 1, 3)
    s.players.p1.field.spirits = [x, createInstance("SD42-006", 1, 1)]
    s.players.p1.deck.unshift("SD42-CP09", VANILLA, "CB04-003")
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "attack", instanceId: x.instanceId })
    const ask = viewFor(s, { kind: "player", pid: "p1" }).pendingChoice
    assert(ask?.sourceCardId === LESSHER && ask.effectDefId === "CB04-050-e2", `発揮の確認に『アタック時』の番号が付く（${ask?.effectDefId}）`)
    act(s, "p1", { type: "resolveChoice", option: ask!.options![0]! })
    const cp = viewFor(s, { kind: "player", pid: "p1" }).cardPick
    assert(cp?.source?.cardId === LESSHER && cp.source.effectId === "CB04-050-e2", `続きの選択にも同じ番号が届く（${JSON.stringify(cp?.source)}）`)
    const text = activeEffectText(getCard(LESSHER), { by: "id", effectId: cp!.source!.effectId })!
    assert(text.startsWith("Lv2･Lv3『このスピリットのアタック時』"), `『アタック時』の節だけが出る（${text}）`)
}

{
    // 個体の無い効果（マジック・アクセル）で2枚選ぶとき、2枚目の待ちにも発生源・種類・使い方が残る（BS37-060）
    const s = createGame("cp1990", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    s.players.p1.hand = ["BS01-001", "BS01-002", "BS01-003"]
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "own", count: 2 }, undefined, ["blue"], "spirit", undefined, undefined, "BS37-060", undefined, undefined, undefined, "accel")
    const first = s.pendingChoice!
    assert(first.sourceCardId === "BS37-060" && first.effectSource?.usedVia === "accel", "1枚目：発生源とアクセルの使用が付いている")
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    const second = s.pendingChoice!
    assert(second.sourceCardId === "BS37-060" && second.effectSource?.type === "spirit" && second.effectSource.usedVia === "accel", "2枚目：発生源とアクセルの使用が残っている")
}

console.log("すべてのチェックに合格しました 🎉（part1990）")
