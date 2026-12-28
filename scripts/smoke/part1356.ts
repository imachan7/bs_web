// smoke パート1356（#1096 ソウルコア段1：ソウルコアありの場面25件）
// 仕様: docs/design/SOULCORE.md §1・§2・§4・§5・§8.3。既存 part は書き換えず、
// enableSoulCore でソウルコアありの場面だけをここに書く。
// 場面番号は issue #1096 の一覧どおり。各場面の最後に不変条件を確かめる。
import {
    act,
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    destroySpirit,
    endTurn,
    enableSoulCore,
    getCard,
    giveTimedToPlayer,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId} from "./helpers"
import { moveSoulCore, soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance} from "../../server/src/logic/soulCore"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { applyFushiSummon } from "../../server/src/logic/revive"

const VANILLA = "BS01-002" // ロクケラトプス（コスト1・Lv1維持コア1）
const PENDRAGON = "BS10-066" // 騎士王蛇ペンドラゴン（召喚時: 相手スピリット1体のコア2個をリザーブへ）
const MIIRABIRD = "BS12-011" // ミイラバード（召喚時: 相手の手元破棄1枚につき相手フィールド/リザーブのコア1個をボイドへ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（コスト4・赤軽減2。赤シンボル1つで実効3）
const ANGELA = "BS03-038" // アンジェラフィッシュ（コスト2・バニラ）
const CASTOR = "PB15-02" // イケメン双子カストル＆ポルックス（アタック時: このスピリットの[ソウルコア]をトラッシュに置くことで〜）
const TENSHO = "BS05-X17" // 幻獣王リーン（コスト6以上・行き先ボイド）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "purple"})
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
    return s
}

// pid の場にスピリットを置く。cores は通常コア数。soul=true ならソウルコアも載せる（合計 cores+1）
function put(s: GameState, pid: PlayerId, cardId: string, cores: number, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId})
    return inst
}

// 不変条件: ポインタの先にコアがある・写し soulCoreOn とポインタが一致する
function checkSoul(s: GameState, label: string): void {
    const problem = assertSoulCoreConsistent(s)
    assert(problem === null, `不変条件（${label}）: ${problem?? "健全"}`)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        for (const inst of [...p.field.spirits,...p.field.nexuses,...p.field.combinedBraves]) {
            const on = soulCoreOnInstance(p, inst.instanceId)
            assert((inst.soulCoreOn === true) === on, `写しとポインタが一致（${label} ${pid} ${inst.cardId}）`)
        }
    }
}

function totalCores(s: GameState, pid: PlayerId): number {
    const p = s.players[pid]
    return p.reserve + p.trashCores + p.life +
    [...p.field.spirits,...p.field.nexuses,...p.field.combinedBraves].reduce((n, i) => n + i.cores, 0)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA はロクケラトプス")
    assert(getCard(PENDRAGON).name === "騎士王蛇ペンドラゴン", "PENDRAGON は騎士王蛇ペンドラゴン")
    assert(getCard(MIIRABIRD).name === "ミイラバード", "MIIRABIRD はミイラバード")
    assert(getCard(TENSHO).name === "幻獣王リーン", "TENSHO は幻獣王リーン")
    assert(
        getCard(TENSHO).effects.some((e) => e.kind === "keyword" && e.keyword === "tensho" && e.dest === "void"),
        "幻獣王リーンは行き先ボイド",
    )
}

console.log("=== 場面1: ソウルコア＋通常1に「コア2個をボイドへ」→ 通常1個だけ動き、ソウルコアで残る ===")
{
    const s = game("soul1")
    const carrier = put(s, "p2", VANILLA, 1, true) // 合計2（通常1＋ソウル1）
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: 2, to: "void"})
    assert(carrier.cores === 1, `通常1個だけボイドへ（残り${carrier.cores}）`)
    assert(soulCoreOnInstance(s.players.p2, carrier.instanceId), "ソウルコアは残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), "ソウルコアで残る（消滅しない）")
    checkSoul(s, "場面1")
}

console.log("=== 場面2: ソウルコアだけに「コア1個をボイドへ」→ 不発 ===")
{
    const s = game("soul2")
    const carrier = put(s, "p2", VANILLA, 0, true) // ソウルコアだけ
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: 1, to: "void"})
    assert(carrier.cores === 1, "コアは動かない")
    assert(soulCoreOnInstance(s.players.p2, carrier.instanceId), "ソウルコアは残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), "スピリットは残る")
    checkSoul(s, "場面2")
}

console.log("=== 場面3: 「コアすべてをボイドへ」→ ソウルコアだけ残る ===")
{
    const s = game("soul3")
    const carrier = put(s, "p2", VANILLA, 3, true) // 合計4
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: "all", to: "void"})
    assert(carrier.cores === 1, `通常3個がボイドへ、ソウルコアだけ残る（残り${carrier.cores}）`)
    assert(soulCoreOnInstance(s.players.p2, carrier.instanceId), "ソウルコアは残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), "消滅しない")
    checkSoul(s, "場面3")
}

console.log("=== 場面4: 破壊されたコアはボイドへ、の下で破壊 → ソウルコアはリザーブへ ===")
{
    const s = game("soul4")
    const carrier = put(s, "p2", VANILLA, 1, true)
    // BS10-X01-e3 と同じ形（destroyedCoresTo void の期間つき効果）
    giveTimedToPlayer(s, "p2", { type: "destroyedCoresTo", to: "void" }, "battle")
    const reserveBefore = s.players.p2.reserve
    destroySpirit(s, "p2", carrier.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(soulCoreInReserve(s.players.p2), "ソウルコアはリザーブへ")
    assert(s.players.p2.reserve === reserveBefore + 1, "リザーブはソウルコア1個ぶんだけ増える（通常コアはボイドへ）")
    checkSoul(s, "場面4")
}

console.log("=== 場面5: リザーブからライフ／ボイドへは通常コアだけ。ソウルコアだけなら不発・コストは払えない ===")
{
    const s = game("soul5a")
    // p1 リザーブ: 通常1＋ソウル1（enableSoulCore 直後は合計4。数を合わせる）
    s.players.p1.reserve = 2
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", null, { type: "placeCores", from: "reserve", to: "life", count: 2})
    assert(s.players.p1.life === lifeBefore + 1, "通常1個だけライフへ")
    assert(s.players.p1.reserve === 1 && soulCoreInReserve(s.players.p1), "ソウルコアはリザーブに残る")
    checkSoul(s, "場面5a")
}
{
    const s = game("soul5b")
    s.players.p1.reserve = 1 // ソウルコアだけ
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", null, { type: "placeCores", from: "reserve", to: "life", count: 1})
    assert(s.players.p1.life === lifeBefore, "ソウルコアだけなら不発")
    assert(s.players.p1.reserve === 1 && soulCoreInReserve(s.players.p1), "ソウルコアは動かない")
    // コストとして払う形（pay の cost がリザーブ→ボイド）も払えない
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, {
            type: "pay",
            cost: { type: "removeCores", side: "own", from: ["reserve"], to: "void", count: 1},
            then: { type: "draw", count: 1},
        })
    assert(s.players.p1.hand.length === handBefore, "コストとして払えない（then が解決しない）")
    assert(s.players.p1.reserve === 1 && soulCoreInReserve(s.players.p1), "ソウルコアはリザーブに残る")
    checkSoul(s, "場面5b")
}

console.log("=== 場面6: 行き先ボイドではソウルコアの乗ったスピリットは候補に入らない ===")
{
    const s = game("soul6")
    s.players.p1.reserve = 10
    const carrier = put(s, "p1", VANILLA, 1, true)
    const other = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [TENSHO]
    // 召喚を試みる。転召の候補選択が出るなら carrier が含まれないこと
    s.interactiveTargets = true
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0})
    if (s.pendingChoice) {
        assert(!s.pendingChoice.candidates.includes(carrier.instanceId), "ソウルコアの乗ったスピリットは転召候補に入らない")
        assert(s.pendingChoice.candidates.includes(other.instanceId), "通常のスピリットは候補に入る")
    } else {
        // 選択が出ない経路なら、carrier が場に残っていることで確かめる
        assert(err!== null || s.players.p1.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), "carrier は転召に使われない")
    }
    checkSoul(s, "場面6")
}

console.log("=== 場面7: spread（ミイラバード型）でソウルコアしか無いスピリットは候補から外れる ===")
{
    const s = game("soul7")
    s.players.p1.reserve = 10
    s.players.p2.reserve = 1 // ソウルコア1個だけ（載せるとリザーブ0になる）
    const carrier = put(s, "p2", VANILLA, 0, true) // ソウルコアだけ
    s.players.p2.tegamoto = [VANILLA]
    s.players.p1.hand = [MIIRABIRD]
    s.interactiveTargets = true
    handleAction(s, "p1", { type: "summon", handIndex: 0})
    // 選択待ちが出るなら carrier が候補に無いこと。出なければ不発として carrier が無事なこと
    if (s.pendingChoice) {
        assert(!s.pendingChoice.candidates.includes(carrier.instanceId), "ソウルコアしか無いスピリットは spread 候補から外れる")
    }
    assert(carrier.cores === 1 && soulCoreOnInstance(s.players.p2, carrier.instanceId), "ソウルコアは動かない")
    checkSoul(s, "場面7")
}


console.log("=== 場面8: 相手効果でソウルコア＋通常2から2個リザーブへ → 持ち主に聞く（両方） ===")
for (const include of [false, true]) {
    const s = game(include ? "soul8-include" : "soul8-keep")
    s.interactiveTargets = true
    s.players.p1.reserve = 10
    const carrier = put(s, "p2", VANILLA, 2, true) // 合計3
    const reserveBefore = s.players.p2.reserve
    s.players.p1.hand = [PENDRAGON]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const pending = s.pendingChoice
    assert(pending !== null && pending.pid === "p2" && (pending.options ?? []).some((o) => o.includes("[ソウルコア]")), "持ち主(p2)に含めるか聞く")
    const option = (pending!.options ?? []).find((o) => o.includes(include ? "含める" : "残す"))!
    assert(handleAction(s, "p2", { type: "resolveChoice", option }) === null, "持ち主が答える")
    assert(carrier.cores === 1, "2個取り除かれて残り1")
    if (include) {
        assert(soulCoreInReserve(s.players.p2), "含める: ソウルコアはリザーブへ")
    } else {
        assert(soulCoreOnInstance(s.players.p2, carrier.instanceId), "含めない: ソウルコアは残る")
    }
    assert(s.players.p2.reserve === reserveBefore + 2, "リザーブへ2個")
    checkSoul(s, "場面8")
}

console.log("=== 場面9: 「コアすべて」／通常コアが足りない数は聞かない（必ず含む） ===")
{
    const s = game("soul9-all")
    s.interactiveTargets = true
    const carrier = put(s, "p2", VANILLA, 2, true)
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: "all", to: "reserve" })
    assert(s.pendingChoice === null, "すべて取る場合は聞かない")
    assert(soulCoreInReserve(s.players.p2), "ソウルコアもリザーブへ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), "コア0で消滅")
    checkSoul(s, "場面9-all")
}
{
    const s = game("soul9-short")
    s.interactiveTargets = true
    const carrier = put(s, "p2", VANILLA, 1, true) // 合計2、通常1
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: 2, to: "reserve" })
    assert(s.pendingChoice === null, "通常コアが足りない数は聞かない")
    assert(soulCoreInReserve(s.players.p2), "ソウルコアもリザーブへ")
    assert(carrier.cores === 0, "2個とも取り除かれた")
    checkSoul(s, "場面9-short")
}

console.log("=== 場面10: AI（非対話）は常に含めない ===")
{
    const s = game("soul10")
    s.players.p1.reserve = 10
    const carrier = put(s, "p2", VANILLA, 2, true)
    s.players.p1.hand = [PENDRAGON]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    assert(soulCoreOnInstance(s.players.p2, carrier.instanceId), "ソウルコアは含めない")
    assert(carrier.cores === 1, "通常2個だけ取り除かれた")
    checkSoul(s, "場面10")
}


console.log("=== 場面11: 自動の支払いはソウルコアを使わない（通常3＋ソウル1でコスト3） ===")
{
    const s = game("soul11")
    put(s, "p1", VANILLA, 1) // 赤シンボルで実効コスト3
    s.players.p1.reserve = 4 // 通常3＋ソウル1
    s.players.p1.hand = [DOUBLE_DRAW]
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "使用できる")
    assert(s.players.p1.hand.length === handBefore + 1, "2枚ドローした（-1+2）")
    assert(s.players.p1.reserve === 1 && soulCoreInReserve(s.players.p1), "ソウルコアがリザーブに残る")
    checkSoul(s, "場面11")
}

console.log("=== 場面12: 通常コアだけでは払えずソウルコアなら払える → 自動では払わない ===")
{
    const s = game("soul12")
    put(s, "p1", VANILLA, 1)
    s.players.p1.reserve = 3 // 通常2＋ソウル1、実効コスト3
    s.players.p1.hand = [DOUBLE_DRAW]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err !== null, `自動では払わずエラー（手動の支払いを求める）: ${err ?? "なし"}`)
    assert(s.players.p1.hand.length === 1, "カードは手札に残る")
    assert(s.players.p1.reserve === 3 && soulCoreInReserve(s.players.p1), "ソウルコアは使われていない")
    const aiMoves = enumerateLegalMoves(s, "p1")
    assert(!aiMoves.some((m) => m.action.type === "castMagic"), "AI はその手を選ばない")
    checkSoul(s, "場面12")
}

console.log("=== 場面13: 手動の支払いでソウルコアを含める → トラッシュへ ===")
{
    const s = game("soul13")
    put(s, "p1", VANILLA, 1)
    s.players.p1.reserve = 3
    s.players.p1.trashCores = 0
    s.players.p1.hand = [DOUBLE_DRAW]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true }) === null, "手動でソウルコアを含めて払える")
    assert(soulCoreInTrash(s.players.p1), "ポインタは trash")
    assert(s.players.p1.trashCores === 3, "コスト3個がトラッシュへ（ソウルコア込み）")
    assert(s.players.p1.reserve === 0, "リザーブは空")
    checkSoul(s, "場面13")
}

console.log("=== 場面14: 召喚で置く維持コアには自動でソウルコアを優先 ===")
{
    const s = game("soul14")
    s.players.p1.reserve = 4 // 通常3＋ソウル1。コスト2＋維持1
    s.players.p1.hand = [ANGELA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === ANGELA)!
    assert(soulCoreOnInstance(s.players.p1, summoned.instanceId), "維持コアはソウルコア")
    assert(s.players.p1.reserve === 1, "リザーブは通常1個が残る（コストは通常コアで払った）")
    checkSoul(s, "場面14")
}

console.log("=== 場面15: デメリットルール（ソウルコアを動かすと発揮したスピリット自身が消滅するなら発揮できない） ===")
{
    const s = game("soul15")
    s.phase = "attack"
    const castor = put(s, "p1", CASTOR, 0, true) // ソウルコアだけ（合計1）
    put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: castor.instanceId }) === null, "アタックできる")
    // モード選択が出るなら「ソウルコアをトラッシュに置いて〜」が選べないこと。
    // 出ない（自動でドロー側）なら、ソウルコアが動いていないことで確かめる
    const options = s.pendingChoice?.options ?? []
    assert(!options.some((o) => o.includes("[ソウルコア]をトラッシュに置いて")), "消滅するモードは提示されない")
    if (s.pendingChoice) {
        const draw = options.find((o) => o.includes("ドロー"))
        if (draw) handleAction(s, "p1", { type: "resolveChoice", option: draw })
    }
    assert(soulCoreOnInstance(s.players.p1, castor.instanceId), "ソウルコアは動いていない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === castor.instanceId), "消滅していない")
    void handBefore
    checkSoul(s, "場面15")
}


console.log("=== 場面16: 破壊 → ソウルコアはリザーブ、写しが残らない ===")
{
    const s = game("soul16")
    const carrier = put(s, "p2", VANILLA, 1, true)
    const totalBefore = totalCores(s, "p2")
    destroySpirit(s, "p2", carrier.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(soulCoreInReserve(s.players.p2), "ポインタは reserve")
    assert(carrier.soulCoreOn !== true, "写し soulCoreOn が残らない")
    assert(totalCores(s, "p2") === totalBefore, "コア総数は変わらない")
    checkSoul(s, "場面16")
}

console.log("=== 場面17: 手札に戻す・デッキの下に戻す → ソウルコアはリザーブ ===")
for (const dest of ["hand", "deckBottom"] as const) {
    const s = game(`soul17-${dest}`)
    const carrier = put(s, "p2", VANILLA, 1, true)
    const totalBefore = totalCores(s, "p2")
    resolveAction(s, "p1", null, dest === "hand" ? { type: "return", to: "hand", count: 1 } : { type: "return", to: "deckBottom", count: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), `場を離れた（${dest}）`)
    assert(soulCoreInReserve(s.players.p2), `ポインタは reserve（${dest}）`)
    assert(carrier.soulCoreOn !== true, `写しが残らない（${dest}）`)
    assert(totalCores(s, "p2") === totalBefore, `コア総数は変わらない（${dest}）`)
    checkSoul(s, `場面17-${dest}`)
}

console.log("=== 場面18: リフレッシュでトラッシュのソウルコアがリザーブへ ===")
{
    const s = game("soul18")
    // ソウルコアをトラッシュへ（手動支払い相当の状態を直接作る）
    moveSoulCore(s.players.p1, { zone: "trash" })
    assert(soulCoreInTrash(s.players.p1), "前提: ソウルコアはトラッシュ")
    const totalBefore = totalCores(s, "p1")
    endTurn(s) // p2 のターン開始リフレッシュは p2 分。p1 分は次の p1 ターンで戻る
    endTurn(s)
    assert(soulCoreInReserve(s.players.p1), "ポインタは reserve")
    assert(s.players.p1.trashCores === 0, "トラッシュのコアは戻った")
    void totalBefore
    checkSoul(s, "場面18")
}

console.log("=== 場面19: 手動のコア移動でソウルコアを別スピリットへ。元がコア0なら消滅 ===")
{
    const s = game("soul19")
    const from = put(s, "p1", VANILLA, 0, true) // ソウルコアだけ
    const to = put(s, "p1", VANILLA, 1)
    assert(act(s, "p1", { type: "moveCore", instanceId: from.instanceId, direction: "remove", soulCore: true, confirmDeplete: true }) === null, "リザーブへ戻せる")
    assert(act(s, "p1", { type: "moveCore", instanceId: to.instanceId, direction: "add", soulCore: true }) === null, "別スピリットへ置ける")
    assert(soulCoreOnInstance(s.players.p1, to.instanceId), "ポインタと写しが移った")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === from.instanceId), "元はコア0で消滅")
    checkSoul(s, "場面19")
}

console.log("=== 場面20: ブレイヴの合体・分離でポインタが追従 ===")
{
    const s = game("soul20")
    s.players.p1.reserve = 10
    const host = put(s, "p1", "BS01-008", 1, true) // メタルバーン（コスト3）＋ソウルコア
    s.players.p1.hand = [PENDRAGON] // ブレイヴ（合体条件コスト3以上）
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "直接合体で召喚できる")
    assert(s.players.p1.field.combinedBraves.length === 1, "合体している")
    assert(soulCoreOnInstance(s.players.p1, host.instanceId), "合体後もソウルコアはホストの上")
    checkSoul(s, "場面20-合体")
    // ホスト破壊でブレイヴ分離。ソウルコアはリザーブへ
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(soulCoreInReserve(s.players.p1), "分離・破壊後ポインタは reserve")
    checkSoul(s, "場面20-分離")
}

console.log("=== 場面21: 1:1交換（swapSoulCore）はコア1個のスピリットでも消滅しない ===")
{
    const s = game("soul21")
    const from = put(s, "p1", VANILLA, 0, true) // ソウルコアだけ
    const to = put(s, "p1", VANILLA, 1) // 通常1
    const totalBefore = totalCores(s, "p1")
    assert(act(s, "p1", { type: "swapSoulCore", fromInstanceId: from.instanceId, toInstanceId: to.instanceId }) === null, "交換できる")
    assert(soulCoreOnInstance(s.players.p1, to.instanceId), "ソウルコアは相手へ")
    assert(from.cores === 1 && to.cores === 1, "両方コア1個のまま")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === from.instanceId), "消滅しない")
    assert(totalCores(s, "p1") === totalBefore, "コア総数は変わらない")
    checkSoul(s, "場面21")
}


console.log("=== 場面22: 【覚醒】ではソウルコアも動かせる（ボイド行きと区別） ===")
{
    const s = game("soul22")
    s.phase = "attack"
    const attacker = put(s, "p1", "BS01-013", 1) // タウロスナイト【覚醒】
    const carrier = put(s, "p1", VANILLA, 1, true) // 通常1＋ソウル1
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックできる")
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "awaken", instanceId: attacker.instanceId, fromInstanceId: carrier.instanceId, count: 2 })
    assert(err === null, `覚醒で2個移せる: ${err ?? "ok"}`)
    assert(soulCoreOnInstance(s.players.p1, attacker.instanceId), "ソウルコアも覚醒で移った")
    checkSoul(s, "場面22")
}

console.log("=== 場面23: トークンの支払い元にソウルコアを使える・自動では使わない ===")
{
    // 自動: リザーブ通常1＋ソウル1でトークン（維持1）→ 通常コアで置き、ソウルコアはリザーブに残る
    const s = game("soul23-auto")
    s.players.p1.reserve = 2
    resolveAction(s, "p1", null, { type: "spawnToken", token: "分身スピリット", count: 1 })
    const token = s.players.p1.field.spirits.find((sp) => sp.cardId === "BS22-T001")
    assert(token !== undefined, "トークンが出た")
    assert(soulCoreInReserve(s.players.p1), "自動ではソウルコアを使わない")
    checkSoul(s, "場面23-auto")
}
{
    // リザーブがソウルコアだけ: 維持コアとしてソウルコアを置ける（支払い元にできる）
    const s = game("soul23-soul")
    s.players.p1.reserve = 1
    resolveAction(s, "p1", null, { type: "spawnToken", token: "分身スピリット", count: 1 })
    const token = s.players.p1.field.spirits.find((sp) => sp.cardId === "BS22-T001")
    assert(token !== undefined, "ソウルコアでトークンを出せる")
    if (token) assert(soulCoreOnInstance(s.players.p1, token.instanceId), "ソウルコアがトークンの維持コア")
    checkSoul(s, "場面23-soul")
}

console.log("=== 場面24: 公開経由の pay:\"cost\" がフィールドのコアから払える ===")
{
    const s = game("soul24")
    // フィールドに通常コア3のスピリット、リザーブはソウルコアだけ
    const payer = put(s, "p1", VANILLA, 3)
    s.players.p1.reserve = 1
    s.players.p1.deck = [ANGELA, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", null, {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", count: 1 },
                { type: "moveCards", from: "revealed", count: 1, dest: "summon", pay: "cost" },
            ],
        })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === ANGELA)
    assert(summoned !== undefined, "公開したスピリットを召喚できた")
    assert(payer.cores < 3, "フィールドのコアから払った")
    assert(summoned !== undefined && soulCoreOnInstance(s.players.p1, summoned.instanceId), "維持コアはソウルコア（場面14と同じ）")
    checkSoul(s, "場面24")
}

console.log("=== 場面24b: トラッシュからの pay:\"cost\" 召喚（summon.ts経由）でも同じ ===")
{
    const s = game("soul24b")
    const payer = put(s, "p1", VANILLA, 3)
    s.players.p1.reserve = 1 // ソウルコアだけ
    s.players.p1.trashCards = [ANGELA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "summon", count: 1, pay: "cost" })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === ANGELA)
    assert(summoned !== undefined, "トラッシュから召喚できた")
    assert(payer.cores < 3, "フィールドのコアから払った")
    assert(summoned !== undefined && soulCoreOnInstance(s.players.p1, summoned.instanceId), "維持コアはソウルコア")
    checkSoul(s, "場面24b")
}

console.log("=== 場面25: reserveOnly でも 11・12 と同じ（自動ではソウルコアを使わない） ===")
{
    const s = game("soul25")
    // BS12-075 型: トラッシュから【不死】を reserveOnly で召喚。ここでは器を直接使う
    s.players.p1.reserve = 2 // 通常1＋ソウル1
    s.players.p1.trashCards = [ANGELA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "summon", count: 1, pay: "cost", reserveOnly: true })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === ANGELA)
    assert(summoned === undefined, "通常コア1個ではコスト2＋維持1を払えない（ソウルコアを自動で使わない）")
    assert(soulCoreInReserve(s.players.p1), "ソウルコアはリザーブに残る")
    checkSoul(s, "場面25")
}

console.log("=== 場面26: 【不死】（revive）の自動計画でも維持コアはソウルコア ===")
{
    // フィールドに通常コア3のスピリット、リザーブはソウルコアだけ。
    // コスト2はフィールドから払い、維持コア1はリザーブのソウルコアが回る（場面24と同じ形）
    const s = game("soul26")
    const payer = put(s, "p1", VANILLA, 3)
    s.players.p1.reserve = 1
    s.players.p1.trashCards = [ANGELA]
    applyFushiSummon(s, { pid: "p1", cardId: ANGELA, trashIndex: 0 })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === ANGELA)
    assert(summoned !== undefined, "【不死】で召喚できた")
    assert(payer.cores < 3, "フィールドのコアから払った")
    assert(summoned !== undefined && soulCoreOnInstance(s.players.p1, summoned.instanceId), "維持コアはソウルコア")
    checkSoul(s, "場面26")
}

console.log("すべてのチェックに合格しました 🎉（part1356）")
