// smoke パート1396（BS32 u07：N2【影武者】・F14・030/031/032/033/034/035/066/X04 全8枚）
import {
    act,
    assert,
    bpBuffOf,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    timedHas,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { attachBrave } from "../../server/src/logic/brave"

const ASHIGARU = "BS32-030" // アシガルスピアー（白・コスト3・軽減1・バニラ Lv1 BP6000 / Lv2 BP13000）
const S23 = "BS32-031" // 機巧武者S23（白・コスト3・軽減1・Lv1 BP5000）
const GENJI = "BS32-032" // 源氏八騎 月数ランサー（白・コスト4・軽減3・Lv1 BP4000 / Lv2 BP6000）
const SHIMOKAZE = "BS32-033" // 機巧軍師シモカゼ（白・コスト5・軽減3・Lv1 BP5000 / 相手スピリット/マジック耐性）
const HAKUDO = "BS32-034" // ハクドウトカゲ（白・コスト5・超装甲緑/白/黄・Lv2相手コスト3以下軽減不可）
const HIZAMARU = "BS32-035" // 源氏八騎 膝丸バスター（白・コスト6・起導全色＋マジック耐性・Lv2源氏アタック時バウンス）
const HAKUGEIN = "BS32-036" // 機巧要塞ハクゲイン（白・Sバースト：召喚）
const TENSHU = "BS32-066" // 天守ドッグ（白・ネクサス・疲労で影武者無償召喚・Lv2相手メイン手札増加破棄）
const TAIKOON = "BS32-X04" // 機巧大将軍タイクーン（白・コスト6・主君/家臣影武者緩和・Lv2フラッシュ機巧戻し回復＋BP+5000）
const KISHU = "BS32-029" // 機巧犬キシュードッグ（白・Lv2 効果で1度に2枚以上ドローで全戻し）
const FORCE_CLOAK = "BS32-079" // フォースクローク（白・フラッシュ：シンボル2つ以上の相手すべてを手札に戻す）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP2000）
const HIGH_BP = "BS01-023" // 原始鳥フェニキオス（赤・コスト7・Lv1 BP5000）
const NEXUS = "BS01-106" // 隠されたる賢者の樹（緑・ネクサス）
const MAOUJO = "BSC05-017" // 古の魔王城（紫・ネクサス・targetRedirect chosenOwn）
const BRAVE = "BS32-059" // 亀甲獣カブトガメ（ブレイヴ・シンボル白1）
const HANNIBAL = "BS18-052" // 雷光将軍ハンニ・ヴァル（青・手札/トラッシュのスピリットカードの効果が発揮されない）
const NORMAL_BURST = "BS14-090" // 絶甲氷盾（白・通常のバースト・Sバーストではない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ASHIGARU).name === "アシガルスピアー" && getCard(ASHIGARU).cost === 3 && getCard(ASHIGARU).effects.length === 0, "030はアシガルスピアー（バニラ）")
    assert(getCard(S23).name === "機巧武者S23" && getCard(S23).cost === 3, "031は機巧武者S23")
    assert(getCard(GENJI).name === "源氏八騎 月数ランサー" && getCard(GENJI).cost === 4, "032は源氏八騎 月数ランサー")
    assert(getCard(SHIMOKAZE).name === "機巧軍師シモカゼ" && getCard(SHIMOKAZE).cost === 5, "033は機巧軍師シモカゼ")
    assert(getCard(HAKUDO).name === "ハクドウトカゲ" && getCard(HAKUDO).cost === 5, "034はハクドウトカゲ")
    assert(getCard(HIZAMARU).name === "源氏八騎 膝丸バスター" && getCard(HIZAMARU).cost === 6, "035は源氏八騎 膝丸バスター")
    assert(getCard(HAKUGEIN).name === "機巧要塞ハクゲイン", "036は機巧要塞ハクゲイン（Sバースト）")
    assert(getCard(TENSHU).name === "天守ドッグ" && getCard(TENSHU).type === "nexus", "066は天守ドッグ")
    assert(getCard(TAIKOON).name === "機巧大将軍タイクーン" && getCard(TAIKOON).cost === 6, "X04は機巧大将軍タイクーン")
    assert(getCard(KISHU).name === "機巧犬キシュードッグ", "029は機巧犬キシュードッグ")
    assert(getCard(FORCE_CLOAK).name === "フォースクローク", "079はフォースクローク")
    assert(getCard(MAOUJO).name === "古の魔王城", "BSC05-017は古の魔王城")
    assert(getCard(BRAVE).type === "brave", "059はブレイヴ")
}

function setup(interactive = true): GameState {
    const state = createGame("u07", { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    state.interactiveTargets = interactive
    state.turn = 3
    state.turnPlayer = "p1"
    state.priorityPlayer = "p1"
    state.phase = "main"
    state.players.p1.field.spirits = []
    state.players.p2.field.spirits = []
    state.players.p1.field.nexuses = []
    state.players.p2.field.nexuses = []
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.trashCards = []
    state.players.p2.trashCards = []
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.soulCore = { zone: "reserve" }
    state.players.p2.soulCore = { zone: "reserve" }
    state.players.p1.deck = Array(20).fill(VANILLA)
    state.players.p2.deck = Array(20).fill(VANILLA)
    return state
}

function addSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1, soulCore = false): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    state.players[pid].field.spirits.push(inst)
    if (soulCore) {
        state.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(state)
    return inst
}

function addNexus(state: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    state.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function payFirstOption(state: GameState, pid: PlayerId): void {
    assert(state.pendingChoice?.pid === pid && state.pendingChoice.effectCostPay !== undefined, "支払い待ちが出ること")
    act(state, pid, { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
}

function totalCores(state: GameState, pid: PlayerId): number {
    const p = state.players[pid]
    const field =
        p.field.spirits.reduce((sum, s) => sum + s.cores, 0) +
        p.field.ultimates.reduce((sum, u) => sum + u.cores, 0) +
        p.field.nexuses.reduce((sum, n) => sum + n.cores, 0)
    return field + p.reserve + p.trashCores + p.life
}

// 1. 基本：ソウルコア持ちスピリットへの効果で【影武者】召喚→対象変更＋相手視点の秘匿＋断り
console.log("=== 1. 【影武者】基本・相手視点の秘匿・断り ===")
{
    const state = setup(true)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    state.players.p2.hand = [S23]

    // 相手（p1）のマジックで BP5000 以下破壊
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp.instanceId, ["red"], "magic")
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kagemusha !== undefined, "p2 に【影武者】の確認が出ること")

    // 相手視点（p1）では kagemusha・options・skipLabel が見えず、手札や【影武者】の存在が漏れないこと
    const oppView = viewFor(state, { kind: "player", pid: "p1" }).pendingChoice
    assert(oppView !== null && oppView.kagemusha === undefined, "相手視点に kagemusha が渡らない")
    assert(oppView!.options === undefined && oppView!.skipLabel === undefined, "相手視点に options/skipLabel が渡らない")
    assert(!oppView!.prompt.includes("影武者") && !oppView!.prompt.includes("機巧武者"), "相手視点の文言に影武者やカード名が出ない")

    // AI の enumerateLegalMoves でも止まらず合法手（使う・使わない）が返ること
    const moves = enumerateLegalMoves(state, "p2")
    assert(moves.length >= 2, "AI の legalMoves が影武者の選択肢とスキップを返すこと")

    // 【影武者】で S23 を召喚する
    const kOpt = state.pendingChoice!.options!.find((o) => o.includes("機巧武者S23"))!
    act(state, "p2", { type: "resolveChoice", option: kOpt })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")

    assert(state.pendingChoice === null, "選択待ちが残らないこと")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === p2Sp.instanceId), "元のスピリットは破壊されず場に残る")
    assert(state.players.p2.trashCards.includes(S23), "対象が S23 に替わり、S23 が破壊される")
    assert(state.players.p2.hand.length === 0, "S23 は手札から召喚済み")

    // 断ったときは元の対象がそのまま破壊される
    const state2 = setup(true)
    const p2Sp2 = addSpirit(state2, "p2", VANILLA, 2, true)
    state2.players.p2.hand = [S23]
    resolveAction(state2, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp2.instanceId, ["red"], "magic")
    assert(state2.pendingChoice?.kagemusha !== undefined, "確認が出ること")
    act(state2, "p2", { type: "resolveChoice" }) // 断る
    assert(state2.pendingChoice === null, "断ったら完了すること")
    assert(!state2.players.p2.field.spirits.some((s) => s.instanceId === p2Sp2.instanceId), "元のスピリットが破壊される")
    assert(state2.players.p2.hand.includes(S23), "S23 は手札に残る")
}

// 2. ソウルコアが置かれていないスピリットには【影武者】を使えない
console.log("=== 2. ソウルコアなしスピリットでは【影武者】不可 ===")
{
    const state = setup(true)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, false)
    state.players.p2.hand = [S23]
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp.instanceId, ["red"], "magic")
    assert(state.pendingChoice === null, "ソウルコアなしでは【影武者】の確認が出ない")
    assert(state.players.p2.field.spirits.length === 0, "元のスピリットがそのまま破壊される")
    assert(state.players.p2.hand.includes(S23), "S23 は手札に残る")
}

// 3. 条件不一致の不発（Q956・Q957：BP3000以下 vs S23 BP5000、および 079-2 Q25436：シンボル2つ以上 vs シンボル1つ）
console.log("=== 3. 条件不一致の不発（Q956・Q957・Q25436） ===")
{
    // 3a: 全体BP3000以下破壊に対し S23（BP5000）を【影武者】召喚 → 付け替え先が条件を満たさず両方残る
    const state = setup(true)
    const p2Sp = addSpirit(state, "p2", VANILLA, 1, true) // BP2000
    state.players.p2.hand = [S23]
    resolveAction(state, "p1", null, { type: "destroy", all: true, count: 0, filter: { maxBp: 3000 } }, undefined, ["red"], "magic")
    assert(state.pendingChoice?.kagemusha !== undefined, "全体BP3000以下破壊で【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === p2Sp.instanceId), "元のBP2000スピリットは残る")
    assert(state.players.p2.field.spirits.some((s) => s.cardId === S23), "S23（BP5000）はBP3000以下を満たさず破壊されない")

    // 3b: 079-2 フォースクローク（シンボル2つ以上すべて手札戻し）に対し S23（シンボル1）を【影武者】召喚 → 両方残る（Q25436）
    const state2 = setup(true)
    const host = addSpirit(state2, "p2", HIGH_BP, 1, true)
    const brv = createInstance(BRAVE, state2.turn, 0)
    attachBrave(state2, "p2", host, brv) // 合計シンボル2（赤1+白1）
    refreshLevelAsOverrides(state2)
    state2.players.p2.hand = [S23]
    const flashEff = getCard(FORCE_CLOAK).effects.find((e) => e.kind === "magic" && e.timing === "flash")
    assert(flashEff?.kind === "magic", "079-2 はマジック効果")
    if (flashEff?.kind !== "magic") throw new Error("079-2")
    resolveAction(state2, "p1", null, flashEff.action, undefined, ["white"], "magic", undefined, undefined, FORCE_CLOAK)
    assert(state2.pendingChoice?.kagemusha !== undefined, "079-2 で【影武者】が出る")
    act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice!.options![0]! })
    if (state2.pendingChoice?.effectCostPay) payFirstOption(state2, "p2")
    assert(state2.pendingChoice === null, "完了すること")
    assert(state2.players.p2.field.spirits.some((s) => s.instanceId === host.instanceId), "元の2シンボルスピリットは場に残る")
    assert(state2.players.p2.field.spirits.some((s) => s.cardId === S23), "S23（シンボル1）は手札に戻らず場に残る（Q25436）")
}

// 4. 033 機巧軍師シモカゼ：マジック耐性で効果を受けない（Q5418）＋Lv2ブロック時バウンス
console.log("=== 4. 033 シモカゼ 耐性（Q5418）＋Lv2ブロック時 ===")
{
    const state = setup(true)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    state.players.p2.hand = [SHIMOKAZE]
    resolveAction(state, "p1", null, { type: "exhaust", count: 1 }, p2Sp.instanceId, ["green"], "magic")
    assert(state.pendingChoice?.kagemusha !== undefined, "シモカゼの【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    const shimo = state.players.p2.field.spirits.find((s) => s.cardId === SHIMOKAZE)
    assert(shimo !== undefined && !shimo.isRested, "シモカゼは相手マジック耐性により疲労しない（Q5418）")
    assert(!p2Sp.isRested, "元のスピリットも疲労しない")

    // Lv2 ブロック時：BP15000以下の相手スピリット1体を手札に戻す
    const state2 = setup(false)
    state2.phase = "attack"
    const p1Atk = addSpirit(state2, "p1", VANILLA, 1, false)
    const p1Other = addSpirit(state2, "p1", HIGH_BP, 1, false)
    const p2Shimo = addSpirit(state2, "p2", SHIMOKAZE, 2, false) // Lv2
    act(state2, "p1", { type: "attack", instanceId: p1Atk.instanceId })
    act(state2, "p2", { type: "pass" })
    act(state2, "p1", { type: "pass" })
    act(state2, "p2", { type: "block", instanceId: p2Shimo.instanceId })
    assert(state2.players.p1.hand.length === 1 && (state2.players.p1.field.spirits.length === 1), "シモカゼLv2ブロック時で相手スピリット1体が手札に戻る")
    void p1Other
}

// 5. 複数枚同時提示（Q959）：1枚目にソウルコアを置くと2枚目も召喚／置かなければ2枚目は手札に残る
console.log("=== 5. 複数枚同時提示（Q959） ===")
{
    // 5a: 1枚目（S23）にソウルコアを移す → 2枚目（月数ランサー）も召喚され、対象は2枚目になる
    const state = setup(true)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true) // コア2（うち1個ソウルコア）
    state.players.p2.reserve = 12
    state.players.p2.hand = [S23, GENJI]
    const coresBefore = totalCores(state, "p2")
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 8000 } }, p2Sp.instanceId, ["red"], "magic")
    assert(state.pendingChoice?.kagemusha?.stage === "choose", "choose 段階")
    const optS23 = state.pendingChoice!.options!.find((o) => o.includes("機巧武者S23"))!
    act(state, "p2", { type: "resolveChoice", option: optS23 })
    assert(state.pendingChoice?.kagemusha?.stage === "addMore", "2枚目の追加提示確認が出る")
    const optGenji = state.pendingChoice!.options!.find((o) => o.includes("源氏八騎"))!
    act(state, "p2", { type: "resolveChoice", option: optGenji })
    // ターンプレイヤー（p1）が解決順を決める（S23 を先に）
    assert(state.pendingChoice?.pid === "p1" && state.pendingChoice.kagemusha?.stage === "order", "ターンプレイヤーに順番選択が出る（Q959）")
    act(state, "p1", { type: "resolveChoice", option: "機巧武者S23" })
    // 1枚目（S23）の支払い：p2Sp のソウルコアを S23 の維持コアに充てる（soulCoreToMaintain: true）
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.effectCostPay !== undefined, "1枚目の支払い待ち")
    act(state, "p2", {
        type: "resolveChoice",
        option: state.pendingChoice!.options![0]!,
        paySources: [{ instanceId: p2Sp.instanceId, count: 1, soulCoreToMaintain: true }],
    })
    // 2枚目（月数ランサー）も S23 にソウルコアが置かれたので召喚の支払い待ちが出る
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.effectCostPay?.sourceCardId === GENJI, "1枚目にソウルコアを置いたため2枚目も召喚できる（Q959）")
    payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    assert(totalCores(state, "p2") === coresBefore, "soulCoreToMaintain 経由でも総コア数が前後で変わらないこと")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === p2Sp.instanceId), "元のスピリットは残る")
    assert(state.players.p2.field.spirits.some((s) => s.cardId === S23), "1枚目のS23は対象が2枚目に移ったので残る")
    assert(state.players.p2.trashCards.includes(GENJI), "対象が2枚目の月数ランサーになり破壊される")

    // 5b: 1枚目（S23）にソウルコアを置かない → 2枚目（月数ランサー）は召喚されず手札に残り、対象は1枚目（S23）になる
    const state2 = setup(true)
    const p2Sp2 = addSpirit(state2, "p2", VANILLA, 2, true)
    state2.players.p2.reserve = 12
    state2.players.p2.hand = [S23, GENJI]
    resolveAction(state2, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 8000 } }, p2Sp2.instanceId, ["red"], "magic")
    act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice!.options!.find((o) => o.includes("機巧武者S23"))! })
    act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice!.options!.find((o) => o.includes("源氏八騎"))! })
    act(state2, "p1", { type: "resolveChoice", option: "機巧武者S23" })
    // 1枚目（S23）は通常リザーブから支払い、ソウルコアを載せない
    act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice!.options![0]!, paySources: [] })
    assert(state2.pendingChoice === null, "2枚目は条件を満たさず止まり完了する（Q959）")
    assert(state2.players.p2.hand.includes(GENJI), "2枚目の月数ランサーは手札に残る")
    assert(state2.players.p2.trashCards.includes(S23), "対象は1枚目のS23になり破壊される")
    assert(state2.players.p2.field.spirits.some((s) => s.instanceId === p2Sp2.instanceId), "元のスピリットは残る")
}

// 6. 同時破壊（スピリット＋ネクサス）を【影武者】で付け替えるとネクサスも助かる（Q962）
console.log("=== 6. 同時複数対象＋ネクサス（Q962） ===")
{
    const state = setup(true)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    const p2Nex = addNexus(state, "p2", NEXUS, 1)
    state.players.p2.hand = [S23]
    resolveAction(
        state,
        "p1",
        null,
        {
            type: "simultaneous",
            actions: [
                { type: "destroy", all: true, count: 0, filter: { maxBp: 5000 } },
                { type: "destroy", nexus: "only", count: 1 },
            ],
        },
        undefined,
        ["red"],
        "magic",
    )
    assert(state.pendingChoice?.kagemusha !== undefined, "同時破壊で【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === p2Sp.instanceId), "元のスピリットは残る")
    assert(state.players.p2.field.nexuses.some((n) => n.instanceId === p2Nex.instanceId), "ネクサスも対象から外れて破壊されない（Q962）")
    assert(state.players.p2.trashCards.includes(S23), "S23のみが破壊される")
}

// 7. 機巧犬キシュードッグ（029-2）＋【影武者】（Q5411・Q961）
console.log("=== 7. キシュードッグ＋【影武者】（Q5411・Q961） ===")
{
    const state = setup(true)
    addSpirit(state, "p1", KISHU, 2, false) // Lv2
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    const p2Nex = addNexus(state, "p2", NEXUS, 1)
    state.players.p2.hand = [S23, HIGH_BP]
    state.players.p2.deck = Array(10).fill(VANILLA)

    // p2 が効果で2枚ドロー → p1 のキシュードッグが誘発
    resolveAction(state, "p2", null, { type: "draw", count: 2 }, undefined, ["blue"], "magic")
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kagemusha !== undefined, "手札を戻す前に【影武者】が使える（Q5411）")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    // 残りの手札は通常どおりデッキの下に戻る（Q961）
    // 順番選択（#1784）は order で1回に全部返す（今の順のまま）
    if (state.pendingChoice?.orderPick) act(state, "p2", { type: "resolveChoice", order: [...state.pendingChoice.orderPick.keys] })
    assert(state.pendingChoice === null, "完了すること")
    assert(state.players.p2.hand.length === 0, "残りの手札は通常どおりデッキの下に戻る（Q961）")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === p2Sp.instanceId), "元のスピリットは場に残る")
    assert(state.players.p2.field.nexuses.some((n) => n.instanceId === p2Nex.instanceId), "ネクサスも場に残る")
    assert(!state.players.p2.field.spirits.some((s) => s.cardId === S23), "S23のみがデッキの下に戻る")
}

// 8. 一騎打（directAttack）＋033 シモカゼ（Q964）
console.log("=== 8. 一騎打＋シモカゼ（Q964） ===")
{
    const state = setup(true)
    state.phase = "attack"
    const p1Atk = addSpirit(state, "p1", HIGH_BP, 1, false)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    state.players.p2.hand = [SHIMOKAZE]
    state.battle = {
        attackerInstanceId: p1Atk.instanceId,
        blockerInstanceId: null,
        directed: false,
    }
    resolveAction(
        state,
        "p1",
        p1Atk,
        { type: "directAttack", constraint: { type: "canDirectAttack", targetFilter: "any" } },
        p2Sp.instanceId,
        ["red"],
        "spirit",
    )
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kagemusha !== undefined, "指定アタックに対して【影武者】が出る（Q964）")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    assert(state.players.p2.field.spirits.some((s) => s.cardId === SHIMOKAZE), "シモカゼが召喚されている")
    assert(state.battle?.directed === false && state.battle.directedTargetInstanceId === undefined, "シモカゼは相手スピリット耐性のため指定アタックにならず通常アタックになる（Q964）")
}

// 9. 032-2 源氏八騎 月数ランサー Lv2：自身を含む「源氏」破壊時に相手スピリット1体を手札に戻す（Q5416）
console.log("=== 9. 032-2 月数ランサー Lv2 自身破壊時（Q5416） ===")
{
    const state = setup(false)
    const p1Sp = addSpirit(state, "p1", VANILLA, 1, false)
    const p2Genji = addSpirit(state, "p2", GENJI, 2, false) // Lv2
    resolveAction(state, "p1", null, { type: "destroy", count: 1 }, p2Genji.instanceId, ["red"], "magic")
    assert(state.players.p2.trashCards.includes(GENJI), "月数ランサーが破壊される")
    assert(state.players.p1.field.spirits.length === 0 && state.players.p1.hand.includes(VANILLA), "032-2 で相手スピリット1体が手札に戻る（Q5416）")
    void p1Sp
}

// 10. 古の魔王城の既存動作＋【影武者】との合算確認（質問2）
console.log("=== 10. 古の魔王城 既存動作＋合算確認 ===")
{
    // 10a: 影武者なし → 従来どおり target 選択で古の魔王城が動く
    const state = setup(true)
    addNexus(state, "p2", MAOUJO, 1)
    const spA = addSpirit(state, "p2", VANILLA, 1, false)
    const spB = addSpirit(state, "p2", HIGH_BP, 1, false)
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, spA.instanceId, ["red"], "magic")
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kind === "target" && state.pendingChoice.kagemusha === undefined, "影武者なしなら従来の target 選択")
    act(state, "p2", { type: "resolveChoice", instanceId: spB.instanceId })
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === spA.instanceId), "spA は助かる")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === spB.instanceId), "spB に付け替わって破壊される")

    // 10b: 古の魔王城＋手札に S23 → 1回の確認に両方並び、場の付け替えを選べる
    const state2 = setup(true)
    addNexus(state2, "p2", MAOUJO, 1)
    const sp1 = addSpirit(state2, "p2", VANILLA, 2, true)
    const sp2 = addSpirit(state2, "p2", HIGH_BP, 1, false)
    state2.players.p2.hand = [S23]
    resolveAction(state2, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, sp1.instanceId, ["red"], "magic")
    assert(state2.pendingChoice?.kagemusha !== undefined, "合算確認が出る")
    const opts = state2.pendingChoice!.options!
    const sp2Name = getCard(HIGH_BP).name
    assert(opts.some((o) => o.includes("【影武者】")) && opts.some((o) => o.includes(sp2Name)), "場の付け替えと影武者が1回の確認に並ぶ")
    act(state2, "p2", { type: "resolveChoice", option: opts.find((o) => o.includes(sp2Name))! })
    assert(state2.players.p2.field.spirits.some((s) => s.instanceId === sp1.instanceId), "sp1 は助かる")
    assert(!state2.players.p2.field.spirits.some((s) => s.instanceId === sp2.instanceId), "場の付け替え先 sp2 が破壊される")
    assert(state2.players.p2.hand.includes(S23), "S23 は手札に残る")
}

// 11. 非対話（interactiveTargets: false）で止まらない（既定は使わない）
console.log("=== 11. 非対話で止まらない ===")
{
    const state = setup(false)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    state.players.p2.hand = [S23]
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp.instanceId, ["red"], "magic")
    assert(state.pendingChoice === null, "非対話では選択待ちで止まらない")
    assert(state.players.p2.field.spirits.length === 0 && state.players.p2.hand.includes(S23), "既定は影武者を使わず元の対象を処理する")
}

// 12. timedEffect（全体 BP-1000）を【影武者】で付け替え（S23／シモカゼ）
console.log("=== 12. timedEffect 全体 BP-1000 と【影武者】 ===")
{
    // 12a: S23 に付け替え → 元の2体のBPは変わらず、S23 のみ BP-1000
    const state = setup(true)
    const sp1 = addSpirit(state, "p2", VANILLA, 2, true)
    const sp2 = addSpirit(state, "p2", HIGH_BP, 1, false)
    state.players.p2.hand = [S23]
    resolveAction(
        state,
        "p1",
        null,
        { type: "timedEffect", side: "opponent", all: true, duration: "turn", content: [{ type: "bp", amount: -1000 }] },
        undefined,
        ["yellow"],
        "magic",
    )
    assert(state.pendingChoice?.kagemusha !== undefined, "全体 BP-1000 で【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    const s23 = state.players.p2.field.spirits.find((s) => s.cardId === S23)!
    assert(bpBuffOf(state, sp1) === 0 && bpBuffOf(state, sp2) === 0, "元のスピリット2体は BP-1000 されない")
    assert(bpBuffOf(state, s23) === -1000, "付け替え先の S23 のみ BP-1000 される")

    // 12b: シモカゼに付け替え → シモカゼはマジック耐性のため誰のBPも変わらない
    const state2 = setup(true)
    const spA = addSpirit(state2, "p2", VANILLA, 2, true)
    const spB = addSpirit(state2, "p2", HIGH_BP, 1, false)
    state2.players.p2.hand = [SHIMOKAZE]
    resolveAction(
        state2,
        "p1",
        null,
        { type: "timedEffect", side: "opponent", all: true, duration: "turn", content: [{ type: "bp", amount: -1000 }] },
        undefined,
        ["yellow"],
        "magic",
    )
    assert(state2.pendingChoice?.kagemusha !== undefined, "全体 BP-1000 でシモカゼの【影武者】が出る")
    act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice!.options![0]! })
    if (state2.pendingChoice?.effectCostPay) payFirstOption(state2, "p2")
    assert(state2.pendingChoice === null, "完了すること")
    const shimo = state2.players.p2.field.spirits.find((s) => s.cardId === SHIMOKAZE)!
    assert(bpBuffOf(state2, spA) === 0 && bpBuffOf(state2, spB) === 0 && bpBuffOf(state2, shimo) === 0, "シモカゼ耐性で誰のBPも変わらない")
}

// 13. timedEffect（単体 BP-1000）をシモカゼに付け替え → 誰のBPも変わらない
console.log("=== 13. timedEffect 単体 BP-1000 とシモカゼ ===")
{
    const state = setup(true)
    const sp = addSpirit(state, "p2", VANILLA, 2, true)
    state.players.p2.hand = [SHIMOKAZE]
    resolveAction(
        state,
        "p1",
        null,
        { type: "timedEffect", side: "opponent", count: 1, duration: "turn", content: [{ type: "bp", amount: -1000 }] },
        sp.instanceId,
        ["yellow"],
        "magic",
    )
    assert(state.pendingChoice?.kagemusha !== undefined, "単体 BP-1000 でシモカゼの【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    const shimo = state.players.p2.field.spirits.find((s) => s.cardId === SHIMOKAZE)!
    assert(bpBuffOf(state, sp) === 0 && bpBuffOf(state, shimo) === 0, "単体 BP-1000 でもシモカゼ耐性なら元の対象に戻らず誰にも効かない")
}

// 14. 手札のスピリットカードの効果が発揮されない間（BS18-052 ハンニ・ヴァル）は【影武者】の確認が出ない
console.log("=== 14. ハンニ・ヴァルで手札の【影武者】が発揮されない ===")
{
    const state = setup(true)
    addSpirit(state, "p1", HANNIBAL, 1, false)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    state.players.p2.hand = [S23]
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp.instanceId, ["red"], "magic")
    assert(state.pendingChoice === null, "ハンニ・ヴァルがいる間は【影武者】の確認が出ない")
    assert(state.players.p2.field.spirits.length === 0 && state.players.p2.hand.includes(S23), "元のスピリットがそのまま破壊され S23 は手札に残る")
}

// 15. timedEffect（全体 symbolLoss）を【影武者】で付け替え（S23／シモカゼ）
console.log("=== 15. timedEffect 全体 symbolLoss と【影武者】 ===")
{
    // 15a: S23 に付け替え → 元のスピリットはシンボルを失わず、S23 のみ symbolLoss
    const state = setup(true)
    const sp1 = addSpirit(state, "p2", VANILLA, 2, true)
    const sp2 = addSpirit(state, "p2", HIGH_BP, 1, false)
    state.players.p2.hand = [S23]
    resolveAction(
        state,
        "p1",
        null,
        { type: "timedEffect", side: "opponent", all: true, duration: "turn", content: [{ type: "symbolLoss", color: "white" }] },
        undefined,
        ["blue"],
        "magic",
    )
    assert(state.pendingChoice?.kagemusha !== undefined, "全体 symbolLoss で【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    const s23 = state.players.p2.field.spirits.find((s) => s.cardId === S23)!
    assert(!timedHas(state, sp1, "symbolLoss") && !timedHas(state, sp2, "symbolLoss"), "元のスピリットはシンボルを失わない")
    assert(timedHas(state, s23, "symbolLoss"), "付け替え先の S23 のみ symbolLoss が付く")

    // 15b: シモカゼに付け替え → 誰もシンボルを失わない
    const state2 = setup(true)
    const spA = addSpirit(state2, "p2", VANILLA, 2, true)
    state2.players.p2.hand = [SHIMOKAZE]
    resolveAction(
        state2,
        "p1",
        null,
        { type: "timedEffect", side: "opponent", all: true, duration: "turn", content: [{ type: "symbolLoss", color: "white" }] },
        undefined,
        ["blue"],
        "magic",
    )
    assert(state2.pendingChoice?.kagemusha !== undefined, "全体 symbolLoss でシモカゼの【影武者】が出る")
    act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice!.options![0]! })
    if (state2.pendingChoice?.effectCostPay) payFirstOption(state2, "p2")
    assert(state2.pendingChoice === null, "完了すること")
    const shimo = state2.players.p2.field.spirits.find((s) => s.cardId === SHIMOKAZE)!
    assert(!timedHas(state2, spA, "symbolLoss") && !timedHas(state2, shimo, "symbolLoss"), "シモカゼ耐性で誰もシンボルを失わない")
}

// 16. 030 アシガルスピアー（バニラ：Lv1 BP6000 / Lv2 BP13000）
console.log("=== 16. 030 アシガルスピアー ===")
{
    const state = setup(false)
    const sp1 = addSpirit(state, "p1", ASHIGARU, 1, false)
    assert(effectiveBp(state, "p1", sp1) === 6000, "アシガルスピアー Lv1 BP6000")
    sp1.cores = 4
    refreshLevelAsOverrides(state)
    assert(effectiveBp(state, "p1", sp1) === 13000, "アシガルスピアー Lv2 BP13000")
}

// 17. 034 ハクドウトカゲ（超装甲：緑/白/黄 ＋ F14：Lv2 相手のみ本来のコスト3以下軽減不可）
console.log("=== 17. 034 ハクドウトカゲ（超装甲＋F14 相手のみ軽減不可） ===")
{
    // 17a: 超装甲：緑/白/黄
    const state = setup(false)
    const p2Haku = addSpirit(state, "p2", HAKUDO, 1, false)
    resolveAction(state, "p1", null, { type: "destroy", count: 1 }, p2Haku.instanceId, ["white"], "magic")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === p2Haku.instanceId), "相手の白マジックは超装甲で防ぐ")
    resolveAction(state, "p1", null, { type: "destroy", count: 1 }, p2Haku.instanceId, ["red"], "magic")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === p2Haku.instanceId), "相手の赤マジックは受けて破壊される")

    // 17b: F14 noReductionBySummonCost side:"opponent"
    const state2 = setup(false)
    addSpirit(state2, "p1", HAKUDO, 2, false) // p1 側に Lv2 ハクドウトカゲ（白シンボル1）
    addNexus(state2, "p2", TENSHU, 0) // p2 側に白シンボル1
    const cost3Card = getCard(ASHIGARU) // 本来のコスト3・白軽減1
    const cost4Card = getCard(GENJI) // 本来のコスト4・白軽減3
    assert(effectiveCost(state2, "p2", cost3Card) === 3, "Lv2 ハクドウトカゲがいると相手は本来のコスト3の軽減ができない")
    assert(effectiveCost(state2, "p1", cost3Card) === 2, "自分（ハクドウトカゲの持ち主）は本来のコスト3を軽減できる")
    assert(effectiveCost(state2, "p2", cost4Card) === 3, "相手の本来のコスト4以上は通常どおり軽減できる")

    // Lv1 に下がると相手も軽減できる
    state2.players.p1.field.spirits[0]!.cores = 1
    refreshLevelAsOverrides(state2)
    assert(effectiveCost(state2, "p2", cost3Card) === 2, "Lv1 では相手のコスト3も軽減できる")
}

// 18. 035 源氏八騎 膝丸バスター（起導：全色＋バトル中マジック耐性／Lv2 源氏アタック時バウンス）
console.log("=== 18. 035 源氏八騎 膝丸バスター（起導＋Lv2 源氏アタック時） ===")
{
    // 18a: Lv1 起導でセット中の Sバースト（ハクゲイン）をただちに発動→バトル中マジック耐性
    const state = setup(true)
    state.phase = "attack"
    const hiza = addSpirit(state, "p1", HIZAMARU, 2, true) // Lv1（コア2、うち1ソウルコア）
    state.players.p1.burst = HAKUGEIN
    act(state, "p1", { type: "attack", instanceId: hiza.instanceId })
    assert(state.pendingChoice?.pid === "p1", "起導の確認が出ること")
    act(state, "p1", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    // ハクゲインの無償召喚の維持コア確認があれば選ぶ
    if (state.pendingChoice?.pid === "p1") {
        act(state, "p1", { type: "resolveChoice", option: state.pendingChoice.options![0]! })
    }
    assert(state.pendingChoice === null, "起導とSバースト解決が完了すること")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === HAKUGEIN), "セット中のSバースト（ハクゲイン）が発動して召喚される")
    assert(state.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュに置かれている")
    assert(timedHas(state, hiza, "immune"), "バースト発動後、このバトルの間マジック耐性が付く")
    // 相手のマジックで破壊されない
    resolveAction(state, "p2", null, { type: "destroy", count: 1 }, hiza.instanceId, ["red"], "magic")
    assert(state.players.p1.field.spirits.some((s) => s.instanceId === hiza.instanceId), "バトル中は相手のマジックの効果を受けない")

    // 18b: ソウルコア1個のみで消滅しながら起導しても Sバーストは発動する（Q952）
    const state2 = setup(true)
    state2.phase = "attack"
    const hiza2 = addSpirit(state2, "p1", HIZAMARU, 1, true) // コア1（ソウルコアのみ）
    state2.players.p1.burst = HAKUGEIN
    act(state2, "p1", { type: "attack", instanceId: hiza2.instanceId })
    assert(state2.pendingChoice?.pid === "p1", "消滅する状態でも起導の確認が出る（Q952）")
    act(state2, "p1", { type: "resolveChoice", option: state2.pendingChoice!.options![0]! })
    if (state2.pendingChoice?.pid === "p1") {
        act(state2, "p1", { type: "resolveChoice", option: state2.pendingChoice.options![0]! })
    }
    assert(!state2.players.p1.field.spirits.some((s) => s.instanceId === hiza2.instanceId), "膝丸バスターは消滅する")
    assert(state2.players.p1.field.spirits.some((s) => s.cardId === HAKUGEIN), "消滅してもSバーストは発動する（Q952）")

    // 18c: 通常バースト（Sバーストでない）は起導の対象にならない
    const state3 = setup(true)
    state3.phase = "attack"
    const hiza3 = addSpirit(state3, "p1", HIZAMARU, 2, true)
    state3.players.p1.burst = NORMAL_BURST
    act(state3, "p1", { type: "attack", instanceId: hiza3.instanceId })
    assert(state3.pendingChoice === null, "通常のバーストでは起導の確認が出ない")

    // 18d: Lv2 源氏アタック時：自身のBP(8000)以下の相手スピリットを手札に戻す（Q5421）、BP超過は戻せない
    const state4 = setup(false)
    state4.phase = "attack"
    const hiza4 = addSpirit(state4, "p1", HIZAMARU, 3, false) // Lv2 BP8000
    const p2Low = addSpirit(state4, "p2", HIGH_BP, 1, false) // BP5000 (<=8000)
    const p2High = addSpirit(state4, "p2", ASHIGARU, 4, false) // Lv2 BP13000 (>8000)
    act(state4, "p1", { type: "attack", instanceId: hiza4.instanceId })
    assert(state4.players.p2.hand.includes(HIGH_BP), "Lv2 膝丸バスター自身のアタックで BP8000 以下の相手が手札に戻る（Q5421）")
    assert(state4.players.p2.field.spirits.some((s) => s.instanceId === p2High.instanceId), "BP8000 を超える相手は戻らない")
    void p2Low
}

// 19. 066 天守ドッグ（066-1 疲労で【影武者】無償召喚 ＋ 066-2 Lv2 相手メイン手札増加破棄）
console.log("=== 19. 066 天守ドッグ（影武者無償召喚＋Lv2手札増加破棄） ===")
{
    // 19a: リザーブ1個（通常コスト3は払えない）でも回復状態の天守ドッグを疲労させて影武者召喚できる
    const state = setup(true)
    const p2Sp = addSpirit(state, "p2", VANILLA, 2, true)
    const tenshu = addNexus(state, "p2", TENSHU, 0) // Lv1・回復状態
    state.players.p2.reserve = 1 // 維持コア1個分だけ
    state.players.p2.hand = [S23]
    resolveAction(state, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp.instanceId, ["red"], "magic")
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kagemusha?.stage === "choose", "天守ドッグがあればリザーブ1個でも【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kagemusha?.stage === "freePay", "天守ドッグを疲労させるかの確認が出る")
    const exhaustOpt = state.pendingChoice!.options!.find((o) => o.includes("天守ドッグ"))!
    act(state, "p2", { type: "resolveChoice", option: exhaustOpt })
    // 無償召喚の維持コア確認が出たら選ぶ
    if (state.pendingChoice?.pid === "p2") {
        act(state, "p2", { type: "resolveChoice", option: state.pendingChoice.options![0]! })
    }
    assert(state.pendingChoice === null, "完了すること")
    assert(tenshu.isRested, "天守ドッグが疲労している")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === p2Sp.instanceId), "元のスピリットは助かる")
    assert(state.players.p2.trashCards.includes(S23), "対象が S23 に替わり破壊される")

    // 19b: 天守ドッグが疲労状態でも、ソウルコア込みで通常コスト＋維持コアが払えるなら【影武者】は出る（#1279）。
    // リザーブ1個＋対象スピリットのコア2個（うち1個ソウルコア）＝3個、S23は軽減後コスト2＋維持1＝3個でちょうど払える
    const state2 = setup(true)
    const p2Sp2 = addSpirit(state2, "p2", VANILLA, 2, true)
    const tenshu2 = addNexus(state2, "p2", TENSHU, 0)
    tenshu2.isRested = true
    state2.players.p2.reserve = 1
    state2.players.p2.hand = [S23]
    resolveAction(state2, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp2.instanceId, ["red"], "magic")
    assert(state2.pendingChoice?.pid === "p2" && state2.pendingChoice.kagemusha?.stage === "choose", "疲労状態の天守ドッグでもソウルコア込みで払えるなら【影武者】が出る")
    act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice!.options![0]! })
    // 無償召喚できないので確認を挟まず通常コスト支払いの召喚に入る。維持コア確認が出たら選ぶ
    for (let i = 0; i < 3 && state2.pendingChoice?.pid === "p2"; i++) {
        act(state2, "p2", { type: "resolveChoice", option: state2.pendingChoice.options![0]! })
    }
    assert(state2.pendingChoice === null, "通常コスト支払いで完了すること")
    assert(state2.players.p2.trashCards.includes(S23), "対象が S23 に替わり破壊される")

    // 19b2: ソウルコア込みでも通常コスト＋維持コアに足りなければ、疲労状態の天守ドッグでは【影武者】は出ない。
    // リザーブ1個＋対象スピリットのコア1個（ソウルコアのみ）＝2個 < 3個
    const state2b = setup(true)
    const p2Sp2b = addSpirit(state2b, "p2", VANILLA, 1, true)
    const tenshu2b = addNexus(state2b, "p2", TENSHU, 0)
    tenshu2b.isRested = true
    state2b.players.p2.reserve = 1
    state2b.players.p2.hand = [S23]
    resolveAction(state2b, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, p2Sp2b.instanceId, ["red"], "magic")
    assert(state2b.pendingChoice === null, "疲労状態の天守ドッグで通常コストも払えなければ【影武者】が出ない")
    assert(state2b.players.p2.hand.includes(S23), "S23 は手札に残る")

    // 19c: 066-2 Lv2 相手メインステップ：相手が3枚引いて2枚破棄→増えた3枚ぶん相手が手札を3枚破棄（Q22685）
    const state3 = setup(false)
    state3.turnPlayer = "p1"
    state3.phase = "main"
    addNexus(state3, "p2", TENSHU, 1) // Lv2
    state3.players.p1.hand = [VANILLA, HIGH_BP, ASHIGARU]
    state3.players.p1.deck = Array(10).fill(VANILLA)
    resolveAction(
        state3,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "draw", count: 3 },
                { type: "discard", from: "hand", side: "own", count: 2 },
            ],
        },
        undefined,
        ["blue"],
        "magic",
    )
    // 初期3 + ドロー3 - マジック破棄2 - 天守ドッグ破棄3 = 残り1枚
    assert(state3.players.p1.hand.length === 1, "3枚ドロー後に2枚破棄しても増えた3枚ぶん破棄され残り1枚（Q22685）")

    // 19d: 相手のアタックステップ・Lv1では 066-2 は発揮しない
    const state4 = setup(false)
    state4.turnPlayer = "p1"
    state4.phase = "attack"
    addNexus(state4, "p2", TENSHU, 1) // Lv2
    state4.players.p1.hand = [VANILLA]
    state4.players.p1.deck = Array(10).fill(VANILLA)
    resolveAction(state4, "p1", null, { type: "draw", count: 2 }, undefined, ["blue"], "magic")
    assert(state4.players.p1.hand.length === 3, "相手のアタックステップでは 066-2 は発揮しない")
}

// 20. X04 機巧大将軍タイクーン（X04-1 主君/家臣の影武者緩和 ＋ X04-2 フラッシュ機巧戻し回復＋BP+5000）
console.log("=== 20. X04 機巧大将軍タイクーン（影武者緩和＋フラッシュ効果） ===")
{
    // 20a: X04-1 タイクーン在場時、ソウルコアなしの「家臣」（ハクドウトカゲ）が対象でも【影武者】を使える
    const state = setup(true)
    const taikoon = addSpirit(state, "p2", TAIKOON, 1, false) // 主君・ソウルコアなし
    const haku = addSpirit(state, "p2", HAKUDO, 1, false) // 家臣・ソウルコアなし
    state.players.p2.hand = [S23]
    resolveAction(state, "p1", null, { type: "destroy", count: 1 }, haku.instanceId, ["red"], "magic")
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kagemusha !== undefined, "タイクーンがいるとソウルコアなしの家臣でも【影武者】が出る")
    act(state, "p2", { type: "resolveChoice", option: state.pendingChoice!.options![0]! })
    if (state.pendingChoice?.effectCostPay) payFirstOption(state, "p2")
    assert(state.pendingChoice === null, "完了すること")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === haku.instanceId), "元のハクドウトカゲは破壊されない")
    assert(state.players.p2.trashCards.includes(S23), "S23 に付け替わって破壊される")

    // タイクーン自身（「主君」・ソウルコアなし）が対象のときも使える
    state.players.p2.hand = [S23]
    resolveAction(state, "p1", null, { type: "destroy", count: 1 }, taikoon.instanceId, ["red"], "magic")
    assert(state.pendingChoice?.pid === "p2" && state.pendingChoice.kagemusha !== undefined, "タイクーン自身（主君・ソウルコアなし）でも【影武者】が出る")
    act(state, "p2", { type: "resolveChoice" }) // 断る → タイクーンが破壊される
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === taikoon.instanceId), "タイクーンが場を離れる")

    // タイクーンが場を離れた後は、ソウルコアなしの家臣では【影武者】が出ない
    resolveAction(state, "p1", null, { type: "destroy", count: 1 }, haku.instanceId, ["red"], "magic")
    assert(state.pendingChoice === null, "タイクーンが場を離れた後はソウルコアなしの家臣で【影武者】が出ない")

    // 20b: 系統「主君」「家臣」を持たないスピリット（アシガルスピアー・ソウルコアなし）はタイクーンがいても不可
    const state2 = setup(true)
    addSpirit(state2, "p2", TAIKOON, 1, false)
    const ashi = addSpirit(state2, "p2", ASHIGARU, 1, false)
    state2.players.p2.hand = [S23]
    resolveAction(state2, "p1", null, { type: "destroy", count: 1 }, ashi.instanceId, ["red"], "magic")
    assert(state2.pendingChoice === null, "主君/家臣を持たないソウルコアなしスピリットには【影武者】が出ない")

    // 20c: X04-2 自分のアタックステップ・フラッシュで「機巧」を戻し、回復＋味方すべてBP+5000
    const state3 = setup(true)
    state3.turnPlayer = "p1"
    state3.priorityPlayer = "p1"
    state3.phase = "attack"
    const t3 = addSpirit(state3, "p1", TAIKOON, 2, false) // Lv2
    const a3 = addSpirit(state3, "p1", ASHIGARU, 1, false) // 機巧
    const v3 = addSpirit(state3, "p1", VANILLA, 1, false)
    t3.isRested = true
    act(state3, "p1", { type: "attack", instanceId: v3.instanceId })
    act(state3, "p2", { type: "pass" })
    act(state3, "p1", { type: "activateAbility", instanceId: t3.instanceId, effectId: "BS32-X04-e2" })
    // 戻す機巧スピリットを選ぶ（アシガルスピアー）
    if (state3.pendingChoice?.pid === "p1") {
        act(state3, "p1", { type: "resolveChoice", instanceId: a3.instanceId })
    }
    assert(state3.pendingChoice === null, "X04-2 が完了すること")
    assert(state3.players.p1.hand.includes(ASHIGARU), "アシガルスピアーが手札に戻っている")
    assert(!t3.isRested, "タイクーンが回復している")
    assert(bpBuffOf(state3, t3) === 5000 && bpBuffOf(state3, v3) === 5000, "自分のスピリットすべてが BP+5000 される")

    // 20d: X04-2 疲労状態のタイクーン自身を手札に戻しても発揮でき、残りのスピリットが BP+5000（Q5473）
    const state4 = setup(true)
    state4.turnPlayer = "p1"
    state4.priorityPlayer = "p1"
    state4.phase = "attack"
    const t4 = addSpirit(state4, "p1", TAIKOON, 2, false) // Lv2・唯一の機巧
    const v4 = addSpirit(state4, "p1", VANILLA, 1, false)
    t4.isRested = true
    act(state4, "p1", { type: "attack", instanceId: v4.instanceId })
    act(state4, "p2", { type: "pass" })
    act(state4, "p1", { type: "activateAbility", instanceId: t4.instanceId, effectId: "BS32-X04-e2" })
    if (state4.pendingChoice?.pid === "p1") {
        act(state4, "p1", { type: "resolveChoice", instanceId: t4.instanceId })
    }
    assert(state4.pendingChoice === null, "自身を戻しても完了すること（Q5473）")
    assert(state4.players.p1.hand.includes(TAIKOON), "タイクーン自身が手札に戻っている")
    assert(bpBuffOf(state4, v4) === 5000, "自身を戻しても残りの自分のスピリットが BP+5000 される（Q5473）")
    assert(!JSON.stringify(state4.log).includes("タイクーンは回復した"), "場を離れた自身は回復しない（回復の誘発も起こさない）")
}

console.log("=== 21. 場を離れた自身は回復しない判定が、ネクサス自身の回復を止めない（BS27-075） ===")
{
    const state = setup(false)
    const nexus = addNexus(state, "p1", "BS27-075", 1)
    assert(getCard("BS27-075").name === "軍港都市オステア", "BS27-075は軍港都市オステア")
    nexus.isRested = true
    resolveAction(state, "p1", nexus, { type: "refresh", target: "self" }, undefined, ["blue"], "nexus")
    assert((nexus.isRested as boolean) === false, "ネクサス自身が回復する")
}

console.log("すべてのチェックに合格しました 🎉（part1396）")
