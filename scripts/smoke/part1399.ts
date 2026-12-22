// smoke パート1399（BS32 u10：N7 ライフ0で敗北しない／F18 シンボル0化全体ルール／F19 bpAs 対象・条件拡張）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState } from "./helpers"
import { effectiveBp, instanceSymbolCount, timedContentsOn } from "../../shared/rules"
import { CARD_DB } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const RED_SP = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000・赤1）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・極1）
const SENKI = "BS31-055" // 戦国天使ムシャエル（黄・系統：天霊/戦姫・黄1）
const BUNSAN_SP = "BS29-031" // 天使ミスエル（黄・Lv2【分散：2】）
const X06 = "BS32-X06" // Lv2-3 自分のアタックステップ中、自分のネクサス1つにつき青シンボル+1（継続）
const TEST_YELLOW_ONE = "TEST-BS32-U10-YEL-ONE"
const TEST_DOUBLE_RED = "TEST-BS32-U10-DBL-RED"
const TEST_DOUBLE_YELLOW = "TEST-BS32-U10-DBL-YEL"
const TEST_YELLOW_REMAIN = "TEST-BS32-U10-REMAIN"

function registerTestCards(): void {
    const redBase = getCard(RED_SP)
    CARD_DB.set(TEST_DOUBLE_RED, {
        ...redBase,
        cardId: TEST_DOUBLE_RED,
        name: "テスト用赤ダブルシンボル",
        symbol: ["red", "red"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
    })
    const yelBase = getCard(SENKI)
    CARD_DB.set(TEST_YELLOW_ONE, {
        ...yelBase,
        cardId: TEST_YELLOW_ONE,
        name: "テスト用黄スピリット",
        family: ["天霊"],
        symbol: ["yellow"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [],
    })
    CARD_DB.set(TEST_DOUBLE_YELLOW, {
        ...yelBase,
        cardId: TEST_DOUBLE_YELLOW,
        name: "テスト用黄ダブルシンボル",
        family: ["天霊"],
        symbol: ["yellow", "yellow"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
    })
    // 自分のスピリットすべてが破壊時にフィールドに残る（XX02待機＆残存テスト用）
    CARD_DB.set(TEST_YELLOW_REMAIN, {
        ...yelBase,
        cardId: TEST_YELLOW_REMAIN,
        name: "テスト用黄残存サポーター",
        family: ["天霊"],
        symbol: ["yellow"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        effects: [
            {
                id: "TEST-BS32-U10-REMAIN-e1",
                kind: "reviveOnDestroy",
                levels: [1],
                scope: "ownAll",
                when: { byOpponent: true },
                revived: { keepState: true },
                optional: true,
            },
        ],
    })
}

registerTestCards()

const inst = (cardId: string, cores: number) => createInstance(cardId, 1, cores)

function mkGame(): GameState {
    const s = createGame("u10", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.turn = 2
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.burst = null
    s.players.p1.burstSet = false
    s.players.p2.burst = null
    s.players.p2.burstSet = false
    return s
}

function startTurnOf(s: GameState, pid: "p1" | "p2"): void {
    s.turnPlayer = pid
    runTurnStart(s)
}

function fillDeck(s: GameState, pid: "p1" | "p2", n = 15, cardId = RED_SP): void {
    s.players[pid].deck = Array.from({ length: n }, () => cardId)
}

function advanceToAttack(s: GameState, pid: "p1" | "p2"): void {
    s.turnPlayer = pid
    s.phase = "main"
    act(s, pid, { type: "nextPhase" })
    assert((s.phase as string) === "attack", `${pid}のアタックステップに入った`)
}

console.log("=== 0. カードデータ機械確認 ===")
{
    assert(getCard("BS32-068").name === "華黄の城門" && getCard("BS32-068").type === "nexus", "068は華黄の城門")
    assert(getCard("BS32-069").name === "No.11 ティップボール" && getCard("BS32-069").type === "nexus", "069はNo.11 ティップボール")
    assert(getCard("BS32-080").name === "妖雷スパーク" && getCard("BS32-080").effects.some((e) => e.kind === "burst" && e.sBurst === true), "080は妖雷スパーク（Sバースト）")
    assert(getCard("BS32-081").name === "聖天霊光破" && getCard("BS32-081").type === "magic", "081は聖天霊光破")
    assert(getCard("BS32-XX02").name === "六絶神 慈愛のエル・ラフィル" && getCard("BS32-XX02").type === "spirit", "XX02は六絶神 慈愛のエル・ラフィル")
}

console.log("=== 1. BS32-068 華黄の城門（068-1 / 068-2） ===")
{
    // 068-1: 自分のスタートステップに手札のスピリット/マジック1枚を手元に置いて1ドロー
    const s = mkGame()
    fillDeck(s, "p1", 10)
    s.players.p1.field.nexuses.push(inst("BS32-068", 0)) // Lv1
    s.players.p1.hand = [RED_SP, "BS32-081"]
    s.interactiveTargets = true
    startTurnOf(s, "p1")
    assert(s.pendingChoice !== null, "068-1: スタートステップでコスト支払い確認が出る")
    if (s.pendingChoice?.kind === "option") {
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(s.pendingChoice?.kind === "card", "068-1: 手元に置くカード選択が出る")
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p1.tegamoto.includes(RED_SP), "068-1: 選んだカードが手元に置かれた")
    assert(s.players.p1.hand.length === 3, `068-1: 手札1枚を出して1枚ドロー＋ドローステップ1枚（実際=${s.players.p1.hand.length}）`)
    // 断れば置かず引かない
    const s2 = mkGame()
    fillDeck(s2, "p1", 10)
    s2.players.p1.field.nexuses.push(inst("BS32-068", 0))
    s2.players.p1.hand = [RED_SP]
    s2.interactiveTargets = true
    startTurnOf(s2, "p1")
    assert(s2.pendingChoice !== null, "068-1: 確認が出る")
    act(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.tegamoto.length === 0, "068-1: 断れば手元に置かない")
    // ネクサスカードしか無ければ不発
    const s3 = mkGame()
    fillDeck(s3, "p1", 10)
    s3.players.p1.field.nexuses.push(inst("BS32-068", 0))
    s3.players.p1.hand = ["BS32-068"]
    s3.interactiveTargets = true
    startTurnOf(s3, "p1")
    assert(s3.players.p1.tegamoto.length === 0, "068-1: ネクサスのみでは不発")
    // 相手のスタートステップでは発揮しない
    const s4 = mkGame()
    fillDeck(s4, "p1", 10)
    fillDeck(s4, "p2", 10)
    s4.players.p1.field.nexuses.push(inst("BS32-068", 0))
    s4.players.p1.hand = [RED_SP]
    s4.interactiveTargets = true
    startTurnOf(s4, "p2")
    assert(s4.players.p1.tegamoto.length === 0, "068-1: 相手のスタートステップでは発揮しない")
}
{
    // 068-2: Lv2・相手のターンにスピリット/アルティメット/マジックの効果で回復した赤/緑/青のスピリット/アルティメットを破壊
    const s = mkGame()
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.field.nexuses.push(inst("BS32-068", 2)) // Lv2
    const oppRedSp = inst(RED_SP, 1)
    oppRedSp.isRested = true
    const oppRedUlt = inst(RED_ULT, 1)
    oppRedUlt.isRested = true
    const oppYelSp = inst(TEST_YELLOW_ONE, 1)
    oppYelSp.isRested = true
    const ownRedSp = inst(RED_SP, 1)
    ownRedSp.isRested = true
    s.players.p2.field.spirits.push(oppRedSp, oppYelSp)
    s.players.p2.field.ultimates.push(oppRedUlt)
    s.players.p1.field.spirits.push(ownRedSp)
    resolveAction(s, "p2", null, { type: "refresh", count: 1, all: true, filter: { kinds: ["spirit", "ultimate"] } }, undefined, undefined, "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRedSp.instanceId), "068-2: 相手の赤スピリットが破壊された")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppRedUlt.instanceId), "068-2: 相手の赤アルティメットが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppYelSp.instanceId), "068-2: 黄スピリットは破壊されない")
    resolveAction(s, "p1", null, { type: "refresh", count: 1, all: true }, undefined, undefined, "magic")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownRedSp.instanceId), "068-2: 自分の赤スピリットも相手のターンなら破壊される")
    const oppRed2 = inst(RED_SP, 1)
    oppRed2.isRested = true
    s.players.p2.field.spirits.push(oppRed2)
    resolveAction(s, "p2", null, { type: "refresh", count: 1, all: true }, undefined, undefined, "nexus")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRed2.instanceId), "068-2: ネクサス効果の回復では破壊されない")
    s.players.p1.field.nexuses[0]!.cores = 0 // Lv1
    oppRed2.isRested = true
    resolveAction(s, "p2", null, { type: "refresh", count: 1, all: true }, undefined, undefined, "magic")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRed2.instanceId), "068-2: Lv1では破壊されない")
    s.players.p1.field.nexuses[0]!.cores = 2 // Lv2
    s.turnPlayer = "p1"
    oppRed2.isRested = true
    resolveAction(s, "p2", null, { type: "refresh", count: 1, all: true }, undefined, undefined, "magic")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRed2.instanceId), "068-2: 自分のターンでは破壊されない")
}

console.log("=== 2. BS32-069 No.11 ティップボール（069-1 / 069-2 F18） ===")
{
    // 069-1: お互いのアタックステップに自分がマジックを使用すると自分のスピリット1体がBP+3000
    const s = mkGame()
    fillDeck(s, "p1", 10)
    fillDeck(s, "p2", 10)
    s.players.p1.field.nexuses.push(inst("BS32-069", 0)) // Lv1
    const ownSp = inst(RED_SP, 1) // Lv1 BP1000
    s.players.p1.field.spirits.push(ownSp)
    const oppSp = inst(RED_SP, 1)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p1.reserve = 6
    s.players.p1.hand = ["BS32-081"]
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: oppSp.instanceId })
    act(s, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: oppSp.instanceId })
    assert(effectiveBp(s, "p1", ownSp) === 4000, `069-1: アタックステップのマジック使用でBP+3000（実際=${effectiveBp(s, "p1", ownSp)}）`)
}
{
    // 069-2 (F18): 相手のアタックステップ開始時、ソウルコアを自分のスピリットに置くことで
    // シンボル2つ以上のスピリット/アルティメットすべてのシンボルを0にする
    const s = mkGame()
    enableSoulCore(s)
    fillDeck(s, "p1", 10)
    fillDeck(s, "p2", 10)
    const nx = inst("BS32-069", 1) // Lv2 (維持1)
    s.players.p1.field.nexuses.push(nx)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: nx.instanceId })
    const ownYel = inst(TEST_YELLOW_ONE, 1) // シンボル1
    const ownDbl = inst(TEST_DOUBLE_YELLOW, 1) // シンボル2
    s.players.p1.field.spirits.push(ownYel, ownDbl)
    const oppDbl = inst(TEST_DOUBLE_RED, 1) // シンボル2
    const oppOne = inst(RED_SP, 1) // シンボル1
    // 継続効果でシンボルが1→2になる BS32-X06（p2 のアタックステップ、p2 のネクサス1つで青+1 → 計2）
    const oppX06 = inst(X06, 3) // Lv2
    const oppNx = inst("BS32-068", 0)
    s.players.p2.field.spirits.push(oppDbl, oppOne, oppX06)
    s.players.p2.field.nexuses.push(oppNx)

    // p2 のメイン→アタックステップ開始（069-2 の任意確認）
    s.interactiveTargets = true
    s.turnPlayer = "p2"
    s.phase = "main"
    act(s, "p2", { type: "nextPhase" })
    assert(s.pendingChoice !== null, "069-2: 相手アタックステップ開始時に任意確認が出る")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", instanceId: ownYel.instanceId })
    refreshLevelAsOverrides(s)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === ownYel.instanceId, "069-2: ソウルコアが自分のスピリットへ移った")
    assert(instanceSymbolCount(oppDbl) === 0, `069-2: 相手のシンボル2つが0になった（実際=${instanceSymbolCount(oppDbl)}）`)
    assert(instanceSymbolCount(ownDbl) === 0, `069-2: 自分のシンボル2つも0になった（実際=${instanceSymbolCount(ownDbl)}）`)
    assert(instanceSymbolCount(oppOne) === 1 && instanceSymbolCount(ownYel) === 1, "069-2: シンボル1つのスピリットは変わらない")
    // 継続効果でシンボル2つになった X06 も0になる
    assert(instanceSymbolCount(oppX06) === 0, `069-2: 継続効果でシンボル2つになったX06も0になる（実際=${instanceSymbolCount(oppX06)}）`)
    // 継続効果が切れて1つに戻ったら0ではなく1つになる
    s.players.p2.field.nexuses = []
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppX06) === 1, `069-2: 継続効果が切れて1つに戻ったら0でなく1つ（実際=${instanceSymbolCount(oppX06)}）`)
    // 解決後に場に出たシンボル2つ以上の個体も0になる
    const lateDbl = inst(TEST_DOUBLE_RED, 1)
    s.players.p2.field.spirits.push(lateDbl)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(lateDbl) === 0, "069-2: 後から出たシンボル2つも0になる")
    // シンボル0になった相手ダブルシンボルがアタックしてもライフが減らない
    s.interactiveTargets = false
    const lifeBefore = s.players.p1.life
    act(s, "p2", { type: "attack", instanceId: oppDbl.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === lifeBefore, "069-2: シンボル0のアタックをブロックしなくてもライフが減らない")
    // 重なり：069-2 の後に1体指定の symbolSet(count:1) を掛けると後から掛けたほうが勝つ
    resolveAction(s, "p2", null, { type: "timedEffect", duration: "turn", side: "own", count: 1, content: [{ type: "symbolSet", scope: "all", count: 1, color: "red" }] }, oppDbl.instanceId)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppDbl) === 1, `069-2: 後から掛けた1体指定symbolSet(1)が勝つ（実際=${instanceSymbolCount(oppDbl)}）`)
    // ターン終了で戻る
    act(s, "p2", { type: "endTurn" })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(lateDbl) === 2 && instanceSymbolCount(ownDbl) === 2, "069-2: ターン終了でシンボルが戻る")
}
{
    // 069-2: 1体指定の symbolSet(count:2) の後に 069-2 を掛けると 069-2 が勝って0になる
    const s = mkGame()
    enableSoulCore(s)
    const nx = inst("BS32-069", 1)
    const ownSp = inst(TEST_YELLOW_ONE, 1)
    const oppOne = inst(RED_SP, 1) // 元はシンボル1
    s.players.p1.field.nexuses.push(nx)
    s.players.p1.field.spirits.push(ownSp)
    s.players.p2.field.spirits.push(oppOne)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: nx.instanceId })
    s.turnPlayer = "p2"
    s.phase = "main"
    resolveAction(s, "p2", null, { type: "timedEffect", duration: "turn", side: "own", count: 1, content: [{ type: "symbolSet", scope: "all", count: 2, color: "red" }] }, oppOne.instanceId)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppOne) === 2, "前提: 1体指定symbolSetでシンボル2")
    s.interactiveTargets = true
    act(s, "p2", { type: "nextPhase" })
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", instanceId: ownSp.instanceId })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppOne) === 0, "069-2: 先に掛けたsymbolSet(2)を上書きして0になる")
}
{
    // 069-2: ソウルコアがネクサスに無い・置き先の自分のスピリットが無いときは宣言できない
    const s1 = mkGame()
    enableSoulCore(s1)
    s1.players.p1.field.nexuses.push(inst("BS32-069", 1))
    s1.players.p1.field.spirits.push(inst(TEST_YELLOW_ONE, 1))
    s1.interactiveTargets = true
    s1.turnPlayer = "p2"
    s1.phase = "main"
    act(s1, "p2", { type: "nextPhase" })
    assert(s1.pendingChoice === null, "069-2: ソウルコアがネクサスに無いときは宣言できない")

    const s2 = mkGame()
    enableSoulCore(s2)
    const nx = inst("BS32-069", 1)
    s2.players.p1.field.nexuses.push(nx)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: nx.instanceId })
    s2.interactiveTargets = true
    s2.turnPlayer = "p2"
    s2.phase = "main"
    act(s2, "p2", { type: "nextPhase" })
    assert(s2.pendingChoice === null, "069-2: 自分のスピリットが無いときは宣言できない")
}

console.log("=== 3. BS32-080 妖雷スパーク（080-1 Sバースト / 080-2 フラッシュ） ===")
{
    // 080-1: ライフ減少後のSバースト → 相手スピリット2体をBP-5000＆BP0破壊 → コスト支払いフラッシュ発揮
    const s = mkGame()
    fillDeck(s, "p1", 10)
    fillDeck(s, "p2", 10)
    s.players.p1.burst = "BS32-080"
    s.players.p1.burstSet = true
    s.players.p1.reserve = 5
    const ownSp = inst(TEST_YELLOW_ONE, 1) // BP2000
    s.players.p1.field.spirits.push(ownSp)
    const opp1 = inst(RED_SP, 1) // BP1000 → -5000で0破壊
    const opp2 = inst(RED_SP, 2) // BP3000 → -5000で0破壊
    const oppUlt = inst(RED_ULT, 1) // アルティメットは選べない
    s.players.p2.field.spirits.push(opp1, opp2)
    s.players.p2.field.ultimates.push(oppUlt)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.interactiveTargets = true
    act(s, "p2", { type: "attack", instanceId: opp1.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "takeLife" })
    assert(s.pendingChoice !== null, "080-1: ライフ減少後にバースト発動確認が出る")
    // 選択待ちを順に回答（発動する → 対象選択 → フラッシュコスト支払い → BP+対象）
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            act(s, ch.pid, { type: "resolveChoice", option: ch.options[0]! })
        } else if (ch.candidates.length > 0) {
            act(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
        } else break
    }
    assert(s.players.p2.field.spirits.length === 0, "080-1: 相手のスピリット2体がBP-5000でBP0になり破壊された")
    assert(s.players.p2.field.ultimates.length === 1, "080-1: 相手のアルティメットは選ばれず残る")
    assert(s.players.p1.hand.length === 1, "080-1/080-2: thenPayでフラッシュ発揮し1ドロー")
    assert(effectiveBp(s, "p1", ownSp) === 4000, `080-2: スピリット1体がBP+2000された（実際=${effectiveBp(s, "p1", ownSp)}）`)
}

console.log("=== 4. BS32-081 聖天霊光破（通常 / ソウルコア / 分散） ===")
{
    // 通常支払い（ソウルコア未使用）→ 1体だけアタック/ブロック不可
    const s = mkGame()
    enableSoulCore(s)
    s.players.p1.reserve = 6
    s.players.p1.hand = ["BS32-081"]
    s.players.p1.field.spirits.push(inst(SENKI, 1), inst(SENKI, 1))
    const opp1 = inst(RED_SP, 1)
    const opp2 = inst(RED_ULT, 1)
    s.players.p2.field.spirits.push(opp1)
    s.players.p2.field.ultimates.push(opp2)
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: opp1.instanceId })
    act(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: false })
    const lockedCount = [opp1, opp2].filter((x) => timedContentsOn(s, x).some((c) => c.type === "cantAttack")).length
    assert(lockedCount === 1, `081-1: 通常支払いは1体だけ指定（実際=${lockedCount}）`)
}
{
    // ソウルコア使用＋戦姫2体 → 2体指定
    const s = mkGame()
    enableSoulCore(s)
    s.players.p1.reserve = 6
    s.players.p1.hand = ["BS32-081"]
    s.players.p1.field.spirits.push(inst(SENKI, 1), inst(SENKI, 1))
    const opp1 = inst(RED_SP, 1)
    const opp2 = inst(RED_ULT, 1)
    const opp3 = inst(RED_SP, 1)
    s.players.p2.field.spirits.push(opp1, opp3)
    s.players.p2.field.ultimates.push(opp2)
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: opp1.instanceId })
    act(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    const lockedCount = [opp1, opp2, opp3].filter((x) => timedContentsOn(s, x).some((c) => c.type === "cantAttack") && timedContentsOn(s, x).some((c) => c.type === "cantBlock")).length
    assert(lockedCount === 2, `081-1: ソウルコア使用＋戦姫2体で2体指定（実際=${lockedCount}）`)
}
{
    // ソウルコア使用＋戦姫0体 → 0体（誰も止まらない）
    const s = mkGame()
    enableSoulCore(s)
    s.players.p1.reserve = 6
    s.players.p1.hand = ["BS32-081"]
    const opp1 = inst(RED_SP, 1)
    s.players.p2.field.spirits.push(opp1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: opp1.instanceId })
    act(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    assert(!timedContentsOn(s, opp1).some((c) => c.type === "cantAttack"), "081-1: 戦姫0体なら誰も指定されない")
}
{
    // Q25439: 【分散：2】のバトル中にソウルコア支払い
    // 戦姫3体 → 対象3体なので分散しない（3体のまま）
    const s = mkGame()
    enableSoulCore(s)
    s.players.p1.reserve = 6
    s.players.p1.hand = ["BS32-081"]
    const bunsan = inst(BUNSAN_SP, 2) // Lv2 【分散：2】
    s.players.p1.field.spirits.push(bunsan, inst(SENKI, 1), inst(SENKI, 1), inst(SENKI, 1))
    const opps = Array.from({ length: 6 }, () => inst(RED_SP, 1))
    s.players.p2.field.spirits.push(...opps)
    advanceToAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: bunsan.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    const locked3 = opps.filter((x) => timedContentsOn(s, x).some((c) => c.type === "cantAttack")).length
    assert(locked3 === 3, `081-1(Q25439): 戦姫3体は分散せず3体のまま（実際=${locked3}）`)

    // 戦姫1体 → 対象1体なので分散で2体になる
    const s2 = mkGame()
    enableSoulCore(s2)
    s2.players.p1.reserve = 6
    s2.players.p1.hand = ["BS32-081"]
    const bunsan2 = inst(BUNSAN_SP, 2)
    s2.players.p1.field.spirits.push(bunsan2, inst(SENKI, 1))
    const opps2 = Array.from({ length: 4 }, () => inst(RED_SP, 1))
    s2.players.p2.field.spirits.push(...opps2)
    advanceToAttack(s2, "p1")
    act(s2, "p1", { type: "attack", instanceId: bunsan2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    const locked2 = opps2.filter((x) => timedContentsOn(s2, x).some((c) => c.type === "cantAttack")).length
    assert(locked2 === 2, `081-1(Q25439): 戦姫1体は分散して2体になる（実際=${locked2}）`)
}

console.log("=== 5. BS32-XX02 六絶神 慈愛のエル・ラフィル（N7 / XX02-2 / F19） ===")
{
    // XX02-1 (N7): 黄シンボルのみの場でライフ1→0になっても敗北せず、ライフ減少バーストも出る
    const s = mkGame()
    fillDeck(s, "p1", 15)
    fillDeck(s, "p2", 15)
    s.players.p1.life = 1
    s.players.p1.burst = "BS32-080"
    s.players.p1.burstSet = true
    const xx02 = inst("BS32-XX02", 1)
    s.players.p1.field.spirits.push(xx02)
    const oppAtk = inst(RED_SP, 1)
    s.players.p2.field.spirits.push(oppAtk)
    s.interactiveTargets = true
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 0 && s.winner === null, "N7: 黄シンボルのみでライフ1→0になっても敗北しない")
    assert(s.pendingChoice !== null, "N7: ライフ1→0で耐えたときはライフ減少バースト確認が出る")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })

    // ライフ0のまま相手のアタックをブロックしない（Q5488）→ 減らずバーストも出ない
    const oppAtk2 = inst(RED_SP, 1)
    s.players.p2.field.spirits.push(oppAtk2)
    act(s, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "takeLife" })
    assert(s.players.p1.life === 0 && s.winner === null, "N7(Q5488): ライフ0で受けても0のまま敗北しない")
    assert(s.pendingChoice === null, "N7(Q5488): 実際に減っていないのでバースト確認は出ない")

    // XX02-2: 自分のスタートステップにライフ0なら6枚破棄。同名2体でも重複しない（6枚だけ）
    s.players.p1.field.spirits.push(inst("BS32-XX02", 1))
    const deckBefore = s.players.p1.deck.length
    startTurnOf(s, "p1")
    assert(s.players.p1.trashCards.length === 6, `XX02-2: ライフ0のスタートステップで6枚破棄・重複なし（トラッシュ=${s.players.p1.trashCards.length}）`)
    assert(s.players.p1.deck.length === deckBefore - 7, `XX02-2: 6枚破棄＋1ドローで7枚減（減少=${deckBefore - s.players.p1.deck.length}）`)
}
{
    // N7: 効果ダメージ（lifeCrush）でライフ1→0でも敗北せず、ライフ減少バーストが出る
    const s = mkGame()
    s.players.p1.life = 1
    s.players.p1.burst = "BS32-080"
    s.players.p1.burstSet = true
    s.players.p1.field.spirits.push(inst("BS32-XX02", 1))
    const oppSp = inst(RED_SP, 1)
    s.players.p2.field.spirits.push(oppSp)
    s.interactiveTargets = true
    resolveAction(s, "p2", oppSp, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p1.life === 0 && s.winner === null, "N7: lifeCrush 1→0でも敗北しない")
    assert(s.pendingChoice !== null, "N7: lifeCrush 1→0でライフ減少バースト確認が出る")
}
{
    // N7: 破壊待機中はまだ場にいるので敗北せず、待機終了で場を離れた時点で敗北／残存効果で残ったら敗北しない
    const s = mkGame()
    s.players.p1.life = 0
    const xx02 = inst("BS32-XX02", 1)
    const remain = inst(TEST_YELLOW_REMAIN, 1)
    s.players.p1.field.spirits.push(xx02, remain)
    s.interactiveTargets = true
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, xx02.instanceId, ["red"], "magic")
    assert(s.pendingChoice !== null && xx02.waiting?.kind === "destroy", "N7待機: 破壊待機に入り確認が出る")
    assert(s.winner === null, "N7待機: 破壊待機中はまだ場にいるので敗北しない")
    // 残るを選ぶ → 敗北しない
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.winner === null && s.players.p1.field.spirits.some((x) => x.instanceId === xx02.instanceId), "N7残存: フィールドに残ったら敗北しない")

    // もう一度破壊して今度は残らない → 場を離れた時点で敗北
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, xx02.instanceId, ["red"], "magic")
    assert(s.winner === null && s.pendingChoice !== null, "N7待機2: 再び破壊待機中は敗北しない")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.winner === "p2", "N7離脱(Q5487): 待機終了で場を離れた時点で敗北する")
}
{
    // N7: 赤シンボルが出現／究極シンボルが出現／loseGame／デッキ0枚は敗北
    const sRed = mkGame()
    sRed.players.p1.life = 0
    sRed.players.p1.field.spirits.push(inst("BS32-XX02", 1))
    sRed.players.p1.hand = [RED_SP]
    sRed.players.p1.reserve = 5
    sRed.turnPlayer = "p1"
    sRed.phase = "main"
    act(sRed, "p1", { type: "summon", handIndex: 0 })
    assert(sRed.winner === "p2", "N7: 赤シンボルが現れたら即敗北")

    // 069-2 で赤ダブルシンボルのシンボルを0にすれば黄シンボルのみになり生き残る
    const sZero = mkGame()
    sZero.players.p1.life = 0
    sZero.players.p1.field.spirits.push(inst("BS32-XX02", 1), inst(TEST_DOUBLE_RED, 1))
    resolveAction(sZero, "p2", null, { type: "timedEffect", duration: "turn", side: "both", all: true, filter: { kinds: ["spirit", "ultimate"], minSymbols: 2 }, content: [{ type: "symbolSet", scope: "all", count: 0 }] })
    sZero.turnPlayer = "p1"
    sZero.phase = "main"
    act(sZero, "p1", { type: "nextPhase" })
    assert(sZero.winner === null, "N7×F18: 赤ダブルシンボルが0化されていれば黄シンボルのみで生き残る")

    // 究極シンボル（Q5485）
    const sUlt = mkGame()
    sUlt.players.p1.life = 0
    sUlt.players.p1.field.spirits.push(inst("BS32-XX02", 1))
    sUlt.players.p1.field.ultimates.push(inst(RED_ULT, 1))
    sUlt.turnPlayer = "p1"
    sUlt.phase = "main"
    act(sUlt, "p1", { type: "nextPhase" })
    assert(sUlt.winner === "p2", "N7(Q5485): 究極シンボルがあれば敗北")

    // loseGame（Q12487）
    const sLose = mkGame()
    sLose.players.p1.life = 0
    sLose.players.p1.field.spirits.push(inst("BS32-XX02", 1))
    resolveAction(sLose, "p2", null, { type: "loseGame", side: "opponent" })
    assert(sLose.winner === "p2", "N7(Q12487): 効果による敗北は防げない")

    // デッキ0枚のスタートステップ
    const sDeck = mkGame()
    sDeck.players.p1.life = 0
    sDeck.players.p1.deck = []
    sDeck.players.p1.field.spirits.push(inst("BS32-XX02", 1))
    startTurnOf(sDeck, "p1")
    assert(sDeck.winner === "p2", "N7: デッキ0枚のスタートステップは敗北")
}
{
    // XX02-3 (F19): Lv3・お互いのアタックステップ・黄シンボル10個以上で相手スピリット/アルティメットすべてBP0
    const s = mkGame()
    const xx02 = inst("BS32-XX02", 5) // Lv3 (黄1)
    s.players.p1.field.spirits.push(xx02)
    // 黄ダブルシンボル4体（計8）＋黄1（計9）＋もう1体（計10）
    const dbls = Array.from({ length: 4 }, () => inst(TEST_DOUBLE_YELLOW, 1))
    const extraYel = inst(TEST_YELLOW_ONE, 1)
    s.players.p1.field.spirits.push(...dbls, extraYel)
    const oppSp = inst(RED_SP, 2) // Lv2 BP3000
    const oppUlt = inst(RED_ULT, 1) // Lv3 BP6000
    s.players.p2.field.spirits.push(oppSp)
    s.players.p2.field.ultimates.push(oppUlt)

    // メインステップでは通常のBP
    s.turnPlayer = "p1"
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", oppSp) === 3000 && effectiveBp(s, "p2", oppUlt) === 6000, "F19: メインステップでは効かない")

    // アタックステップ：黄10個 → 相手のスピリットもアルティメットもBP0（破壊されない）
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", oppSp) === 0 && effectiveBp(s, "p2", oppUlt) === 0, "F19: 黄10個・Lv3・アタックステップで相手スピリット/アルティメットBP0")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.ultimates.length === 1, "F19(Q5489): BP0になっても破壊されない")
    // 自分のスピリットはBP0にならない
    assert(effectiveBp(s, "p1", xx02) === 10000, "F19: 自分のスピリットはBP0にならない")
    // 後のBP+は0の上に乗る
    resolveAction(s, "p2", null, { type: "timedEffect", duration: "turn", side: "own", count: 1, content: [{ type: "bp", amount: 2000 }] }, oppSp.instanceId)
    assert(effectiveBp(s, "p2", oppSp) === 2000, `F19: 後のBP+2000が0の上に乗る（実際=${effectiveBp(s, "p2", oppSp)}）`)
    // 後から場に出た相手のスピリットもBP0
    const lateOpp = inst(RED_SP, 2)
    s.players.p2.field.spirits.push(lateOpp)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", lateOpp) === 0, "F19: 後から出た相手スピリットもBP0")
    // 069-2 で黄ダブルシンボルが0化されると黄シンボルが10未満になり通常BPに戻る（F18×F19連携）
    resolveAction(s, "p2", null, { type: "timedEffect", duration: "turn", side: "both", all: true, filter: { kinds: ["spirit", "ultimate"], minSymbols: 2 }, content: [{ type: "symbolSet", scope: "all", count: 0 }] })
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", lateOpp) === 3000, "F19×F18: 069-2で黄シンボルが10未満になると通常BPに戻る")
    // ルール解除後、Lv2に下げると効かない
    s.timedEffects = []
    xx02.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", lateOpp) === 3000, "F19: Lv2では効かない")
    // Lv3に戻し、黄シンボル9個（extraYelを除く）では効かない
    xx02.cores = 5
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== extraYel.instanceId)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", lateOpp) === 3000, "F19: 黄シンボル9個では効かない")
}

summary()
