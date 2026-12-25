// smoke パート2011（SDBSC47 u01 の13枚：SD43-001〜009・RV002〜004・SD44-002・004。docs/design/SDBSC47_PLAN_basic.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
    fireTrigger,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const HOST4 = "BS32-050" // ブル庵和尚（青・コスト4・BP8000・効果なし）
const HOST5 = "BS32-025" // 異牙忍カンガル（緑・コスト5・BP12000・効果なし）
const SYM2 = "BS33-059" // マッコウセラス（青・コスト9・シンボル2つ・効果なし）
const DRAW_ON_DESTROY = "BSC22-042" // ミストウィゼル（BP2000・破壊時3枚ドロー）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）

// SD43-CP01 馬神 弾（ネクサス）は未実装のため、名前だけ同じテスト用ネクサスで配置先を確かめる
const T_MASHIN = "TEST-SD43U01-MASHIN"
CARD_DB.set(T_MASHIN, { ...getCard(NEXUS), cardId: T_MASHIN, name: "馬神 弾", effects: [] } as never)

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string, number][] = [
        ["SD43-001", "イグア・ドラゴン", 2], ["SD43-002", "ドラド・ドラゴン", 2],
        ["SD43-003", "照準機兵ミューゼス", 3], ["SD43-004", "スライダーベア", 3],
        ["SD43-006", "王蛇ペンド・ヴァイパー", 2], ["SD43-007", "白砲凰フェニック・ブラスター", 2],
        ["SD43-008", "双牙皇オルト・ロード", 1], ["SD43-009", "ブレイドロー", 2],
        ["SD43-RV002", "炎星神龍マルス・ドラグーン", 3], ["SD43-RV003", "天王神獣スレイ・ウラノス", 2],
        ["SD43-RV004", "砲竜バル・ガンナー", 1], ["SD44-002", "太陽の守護者オーレオール・ドラゴン", 3],
        ["SD44-004", "飛刃の剣使いエッジマスター", 2],
    ]
    for (const [id, name, n] of names) {
        assert(getCard(id).name === name, `${id} は ${name}`)
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effects.length === 0, "VANILLA")
    assert(getCard(HOST4).cost === 4 && getCard(HOST4).effects.length === 0, "HOST4")
    assert(getCard(HOST5).cost === 5 && getCard(HOST5).effects.length === 0, "HOST5")
    assert(getCard(SYM2).symbol.length === 2 && getCard(SYM2).effects.length === 0, "SYM2")
    assert(getCard(DRAW_ON_DESTROY).name === "ミストウィゼル", "DRAW_ON_DESTROY")
    assert(getCard("SD43-001").family.includes("星竜") && getCard("SD43-001").cost === 4, "001は星竜・コスト4")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: CardInstance, braveId: string): CardInstance {
    const brave = createInstance(braveId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((i) => i.cardId === cardId)
}

// 選択待ちを「発動する／指定の選択肢／先頭」で答え続ける（対話場面の再開確認用）
function answerAll(s: GameState, prefer?: string): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (prefer && pc.options?.find((o) => o.includes(prefer)))
                ?? pc.options?.find((o) => o.includes("発動する")) ?? pc.options?.[0]
            act(s, pc.pid, { type: "resolveChoice", option: opt! })
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

function answerTarget(s: GameState, instanceId: string): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind !== "option" && pc.kind !== "card" && pc.candidates.includes(instanceId)) {
            act(s, pc.pid, { type: "resolveChoice", instanceId })
        } else {
            answerAll(s)
            return
        }
    }
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function attack(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.phase = "attack"
    s.turnPlayer = pid
    s.priorityPlayer = pid
    handleAction(s, pid, { type: "attack", instanceId: inst.instanceId })
    answerAll(s)
}

console.log("=== 1. SD43-001：アタック時ドロー／合体中 星魂・神星・光導BP+5000 ===")
{
    const s = game("001a")
    const me = put(s, "p1", "SD43-001", 1)
    attack(s, "p1", me)
    assert(s.players.p1.hand.length === 1, "001-e1: アタック時に1枚ドロー")
}
{
    const s = game("001b")
    const me = put(s, "p1", "SD43-001", 1)
    const ally = put(s, "p1", "SD43-002", 1) // 星魂
    const other = put(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", ally) === 4000, "001-e2: 合体前はBP+5000なし")
    combine(s, "p1", me, "SD43-008")
    assert(effectiveBp(s, "p1", ally) === 4000 + 5000, "001-e2: 星魂の味方すべてBP+5000")
    assert(effectiveBp(s, "p1", me) === 3000 + 5000 + 5000, "001-e2: 自身（星魂）も含む（合体ブレイヴBP5000込み）")
    assert(effectiveBp(s, "p1", other) === 1000, "001-e2: 星魂/神星/光導でない味方には付かない")
}

console.log("=== 2. SD43-002：召喚時 BP5000以下破壊することでドロー／色とシンボルは白としても ===")
{
    const s = game("002a", true)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["SD43-002"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!onField(s, "p2", VANILLA), "002-e1: BP5000以下の相手スピリットを破壊")
    assert(s.players.p1.hand.length === 1, "002-e1: 破壊することで1枚ドロー")
    assert(countSymbols(s.players.p1, ["red"]) === 1 && countSymbols(s.players.p1, ["white"]) === 1,
        "002-e2: 赤シンボルが白としても数える（数は1）")
}
{
    // 断った場面：破壊もドローもしない
    const s = game("002b", true)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["SD43-002"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    if (s.pendingChoice?.kind === "option") act(s, s.pendingChoice.pid, { type: "resolveChoice" })
    answerAll(s)
    assert(onField(s, "p2", VANILLA) && s.players.p1.hand.length === 0, "002-e1: 断れば破壊もドローもしない")
}
{
    // 対象がいなければドローもしない（BP5000超のみ）
    const s = game("002c")
    put(s, "p2", HOST4, 1) // BP8000
    s.players.p1.hand = ["SD43-002"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p2", HOST4) && s.players.p1.hand.length === 0, "002-e1: 対象がいなければドローしない")
}

console.log("=== 3. SD43-003：召喚時 相手手札3枚につきコア／無償召喚禁止／重装甲：赤・緑 ===")
{
    const s = game("003a")
    s.players.p2.hand = Array.from({ length: 7 }, () => VANILLA)
    s.players.p1.hand = ["SD43-003"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "SD43-003")!
    assert(me.cores === 1 + 2, `003-e1: 相手手札7枚でコア2個置く（${me.cores}）`)
}
{
    const s = game("003b")
    s.players.p2.hand = [VANILLA, VANILLA]
    s.players.p1.hand = ["SD43-003"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "SD43-003")!
    assert(me.cores === 1, "003-e1: 相手手札2枚では0個")
}
{
    const s = game("003c")
    put(s, "p1", "SD43-003", 1)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit" } })
    assert(s.players.p1.hand.includes(VANILLA) && !onField(s, "p1", VANILLA), "003-e2: バースト以外でスピリットを無償召喚できない")
    s.players.p2.hand = [VANILLA]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit" } })
    assert(s.players.p2.hand.includes(VANILLA), "003-e2: 相手も無償召喚できない（お互い）")
    s.players.p1.hand = ["SD43-006"]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "brave" } })
    assert(onField(s, "p1", "SD43-006"), "003-e2: ブレイヴの無償召喚は止めない")
}
{
    const s = game("003d")
    const me = put(s, "p1", "SD43-003", 2) // Lv2
    assert(spiritHasKeyword(s, "p1", me, "heavyArmor"), "003-e3: Lv2で【重装甲】")
    assert(hasHeavyArmorAgainst(me, ["red"], s) && hasHeavyArmorAgainst(me, ["green"], s)
        && !hasHeavyArmorAgainst(me, ["blue"], s), "003-e3: 赤/緑の重装甲")
    const s1 = game("003e")
    const lv1 = put(s1, "p1", "SD43-003", 1)
    assert(!spiritHasKeyword(s1, "p1", lv1, "heavyArmor"), "003-e3: Lv1では付かない")
}

console.log("=== 4. SD43-004：色とシンボルは赤としても／重装甲：赤・紫・青／疲労状態でブロック ===")
{
    const s = game("004a")
    const me = put(s, "p1", "SD43-004", 1)
    assert(countSymbols(s.players.p1, ["white"]) === 1 && countSymbols(s.players.p1, ["red"]) === 1,
        "004-e1: 白シンボルが赤としても数える")
    assert(hasHeavyArmorAgainst(me, ["red"], s) && hasHeavyArmorAgainst(me, ["purple"], s)
        && hasHeavyArmorAgainst(me, ["blue"], s) && !hasHeavyArmorAgainst(me, ["green"], s),
        "004-e2: 赤/紫/青の重装甲")
    void me
}
{
    const s = game("004b")
    const atk = put(s, "p2", HOST4, 1)
    const me = put(s, "p1", "SD43-004", 2) // Lv2
    me.isRested = true
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    const err = handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    answerAll(s)
    assert(err === null, `004-e1 の連鎖: Lv2は疲労状態でブロックできる（err=${err}）`)
}
{
    const s = game("004c")
    const atk = put(s, "p2", HOST4, 1)
    const me = put(s, "p1", "SD43-004", 1) // Lv1
    me.isRested = true
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    const err = handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    assert(err !== null, "004-e1 の連鎖: Lv1は疲労状態でブロックできない")
}

console.log("=== 5. SD43-006：召喚時 疲労状態を破壊／合体中アタック時 コアをリザーブへ・消滅でドロー ===")
{
    const s = game("006a")
    const rested = put(s, "p2", VANILLA, 1)
    rested.isRested = true
    const refreshed = put(s, "p2", HOST4, 1)
    s.players.p1.hand = ["SD43-006"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!s.players.p2.field.spirits.includes(rested), "006-e1: 疲労状態の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.includes(refreshed), "006-e1: 回復状態は破壊しない")
}
{
    const s = game("006b")
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, "SD43-006")
    const opp = put(s, "p2", VANILLA, 1)
    const reserveBefore = s.players.p2.reserve
    attack(s, "p1", host)
    assert(!s.players.p2.field.spirits.includes(opp), "006-e2: コア1個を置いて消滅")
    assert(s.players.p2.reserve === reserveBefore + 1, "006-e2: コアは相手のリザーブへ")
    assert(s.players.p1.hand.length === 1, "006-e2: 消滅したので1枚ドロー")
}
{
    const s = game("006c")
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, "SD43-006")
    const opp = put(s, "p2", VANILLA, 2)
    attack(s, "p1", host)
    assert(opp.cores === 1 && s.players.p2.field.spirits.includes(opp), "006-e2: コア2個なら1個減って残る")
    assert(s.players.p1.hand.length === 0, "006-e2: 消滅しなければドローしない")
}

console.log("=== 6. SD43-007：召喚時 2体手札へ or 1体デッキの下へ／合体中 重装甲：紫・白 ===")
{
    const s = game("007a", true)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", HOST4, 1)
    s.players.p1.hand = ["SD43-007"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, "手札に戻す")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 2,
        "007-e1: 相手スピリット2体を手札に戻す")
}
{
    const s = game("007b", true)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", HOST4, 1)
    s.players.p1.hand = ["SD43-007"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, "デッキの下に戻す")
    assert(s.players.p2.field.spirits.length === 1, "007-e1: デッキの下へは1体だけ")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] !== undefined
        && s.players.p2.deck.length === 41, "007-e1: 戻したカードはデッキの下（枚数+1）")
}
{
    const s = game("007c")
    const host = put(s, "p1", HOST4, 1)
    assert(!spiritHasKeyword(s, "p1", host, "heavyArmor"), "007-e2: 合体前は付かない")
    combine(s, "p1", host, "SD43-007")
    assert(spiritHasKeyword(s, "p1", host, "heavyArmor"), "007-e2: 合体中【重装甲】")
    assert(hasHeavyArmorAgainst(host, ["purple"], s) && hasHeavyArmorAgainst(host, ["white"], s)
        && !hasHeavyArmorAgainst(host, ["red"], s), "007-e2: 紫/白の重装甲")
}

console.log("=== 7. SD43-008：合体中アタック時 手札3枚破棄できる・そうしたとき回復 ===")
{
    const s = game("008a", true)
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, "SD43-008")
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    attack(s, "p1", host)
    assert(s.players.p1.hand.length === 1, "008-e1: 手札3枚を破棄")
    assert(host.isRested !== true, "008-e1: 破棄したので回復する")
}
{
    const s = game("008b", true)
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, "SD43-008")
    s.players.p1.hand = [VANILLA, VANILLA]
    attack(s, "p1", host)
    assert(s.players.p1.hand.length === 2 && host.isRested === true,
        "008-e1: 手札2枚では破棄も回復もしない")
    assert(!s.pendingChoice, "008-e1: 手札が足りなければ聞かない")
}
{
    const s = game("008c", true)
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, "SD43-008")
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    if (s.pendingChoice?.kind === "option") act(s, s.pendingChoice.pid, { type: "resolveChoice" })
    answerAll(s)
    assert(s.players.p1.hand.length === 3 && host.isRested === true, "008-e1: 断れば破棄も回復もしない")
}

console.log("=== 8. SD43-009：メイン 2枚ドロー→4枚オープンし馬神 弾を配置／フラッシュ BP+2000 ===")
{
    const s = game("009a", true)
    s.players.p1.deck = [VANILLA, VANILLA, T_MASHIN, VANILLA, VANILLA, VANILLA,
        ...Array.from({ length: 34 }, () => VANILLA)]
    s.players.p1.hand = ["SD43-009"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    answerAll(s)
    assert(s.players.p1.hand.length === 2, "009-e1: 2枚ドロー")
    assert(onField(s, "p1", T_MASHIN), "009-e1: オープンした馬神 弾をコストを支払わずに配置")
    assert(s.players.p1.deck.length === 37, `009-e1: 残りはデッキの下へ（${s.players.p1.deck.length}）`)
}
{
    const s = game("009b", true)
    s.players.p1.hand = ["SD43-009"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    answerAll(s)
    assert(s.players.p1.hand.length === 2 && s.players.p1.field.nexuses.length === 0,
        "009-e1: 該当が無ければ配置しない")
    assert(s.players.p1.deck.length === 38, "009-e1: オープンした4枚はデッキの下へ")
}
{
    const s = game("009c", true)
    const me = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["SD43-009"]
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answerTarget(s, me.instanceId)
    answerAll(s)
    assert(effectiveBp(s, "p1", me) === 1000 + 2000, "009-e2: このターンの間スピリット1体BP+2000")
}

console.log("=== 9. SD43-RV002：《煌臨：星竜＆コスト4以上》・煌臨時シンボル1つ2体破壊／煌臨中Lv2アタック時シンボル2つ以上破壊 ===")
{
    const s = game("rv002a", true)
    s.players.p1.soulCore = { zone: "reserve" }
    const host = put(s, "p1", "SD43-001", 3) // 星竜・コスト4・Lv2
    put(s, "p2", VANILLA, 1)
    put(s, "p2", HOST4, 1)
    const sym2 = put(s, "p2", SYM2, 1)
    s.players.p1.hand = ["SD43-RV002"]
    s.phase = "attack"
    s.isFlashTiming = true
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    answerAll(s)
    assert(err === null && onField(s, "p1", "SD43-RV002"), `RV002-e1: 星竜コスト4以上に《煌臨》（err=${err}）`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0] === sym2,
        "RV002-e2: 煌臨時にシンボル1つの相手スピリット2体を破壊（シンボル2つは残る）")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "SD43-RV002")!
    attack(s, "p1", me)
    assert(!s.players.p2.field.spirits.includes(sym2), "RV002-e3: 煌臨中Lv2アタック時にシンボル2つ以上1体を破壊")
}
{
    // 煌臨中でなければアタック時破壊は出ない
    const s = game("rv002b")
    const me = put(s, "p1", "SD43-RV002", 3) // Lv2
    const sym2 = put(s, "p2", SYM2, 1)
    attack(s, "p1", me)
    assert(s.players.p2.field.spirits.includes(sym2), "RV002-e3: 煌臨中でなければ破壊しない")
}
{
    // 星竜でないスピリットには重ねられない／メインステップでは重ねられない
    const s = game("rv002c")
    s.players.p1.soulCore = { zone: "reserve" }
    const host = put(s, "p1", HOST4, 1)
    s.players.p1.hand = ["SD43-RV002"]
    s.phase = "attack"
    s.isFlashTiming = true
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.players.p1.hand.includes("SD43-RV002"), "RV002-e1: 星竜でない対象には《煌臨》できない")
    const s2 = game("rv002d")
    s2.players.p1.soulCore = { zone: "reserve" }
    const host2 = put(s2, "p1", "SD43-001", 1)
    s2.players.p1.hand = ["SD43-RV002"]
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId })
    assert(s2.players.p1.hand.includes("SD43-RV002"), "RV002-e1: メインステップでは《煌臨》できない")
}

console.log("=== 10. SD43-RV003：重装甲：緑・白・黄／Lv2アタック時 手札に戻しコスト4以下なら星魂・神星・光導1体回復 ===")
{
    const s = game("rv003a", true)
    const me = put(s, "p1", "SD43-RV003", 2) // Lv2
    assert(hasHeavyArmorAgainst(me, ["green"], s) && hasHeavyArmorAgainst(me, ["white"], s)
        && hasHeavyArmorAgainst(me, ["yellow"], s) && !hasHeavyArmorAgainst(me, ["red"], s),
        "RV003-e1: 緑/白/黄の重装甲")
    const ally = put(s, "p1", "SD43-001", 1) // 星魂
    ally.isRested = true
    put(s, "p2", HOST4, 1) // コスト4
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerTarget(s, ally.instanceId)
    answerAll(s)
    assert(!onField(s, "p2", HOST4) && s.players.p2.hand.includes(HOST4), "RV003-e2: 相手スピリット1体を手札に戻す")
    assert(ally.isRested !== true, "RV003-e2: 戻したのがコスト4以下なので星魂1体を回復")
}
{
    const s = game("rv003b")
    const me = put(s, "p1", "SD43-RV003", 2)
    const ally = put(s, "p1", "SD43-001", 1)
    ally.isRested = true
    put(s, "p2", HOST5, 1) // コスト5
    attack(s, "p1", me)
    assert(!onField(s, "p2", HOST5), "RV003-e2: コスト5も手札に戻す")
    assert(ally.isRested === true, "RV003-e2: コスト5以上なら回復しない")
}
{
    const s = game("rv003c")
    const me = put(s, "p1", "SD43-RV003", 1) // Lv1
    put(s, "p2", HOST4, 1)
    attack(s, "p1", me)
    assert(onField(s, "p2", HOST4), "RV003-e2: Lv1では戻さない")
}

console.log("=== 11. SD43-RV004：合体中アタック時 ドローしBP6000以下破壊・破壊した効果は発揮されない ===")
{
    const s = game("rv004a")
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, "SD43-RV004")
    put(s, "p2", DRAW_ON_DESTROY, 1)
    attack(s, "p1", host)
    assert(!onField(s, "p2", DRAW_ON_DESTROY), "RV004-e1: BP6000以下の相手スピリットを破壊")
    assert(s.players.p1.hand.length === 1, "RV004-e1: 1枚ドロー")
    assert(s.players.p2.hand.length === 0, "RV004-e1: 破壊したスピリットの効果は発揮されない")
}
{
    const s = game("rv004b")
    const host = put(s, "p1", HOST4, 1)
    combine(s, "p1", host, "SD43-RV004")
    put(s, "p2", HOST5, 1) // BP12000
    attack(s, "p1", host)
    assert(onField(s, "p2", HOST5) && s.players.p1.hand.length === 1,
        "RV004-e1: BP6000超は破壊せずドローだけ")
}

console.log("=== 12. SD44-002：コスト3以下すべて相手効果破壊で疲労状態で残る／無償召喚禁止／Lv2手札・デッキに戻らない ===")
{
    const s = game("sd44002a", true)
    const me = put(s, "p1", "SD44-002", 1) // コスト3
    const ally = put(s, "p1", "SD43-004", 1) // コスト3
    resolveAction(s, "p2", null, { type: "destroy", count: 2, filter: { cost: { max: 3 } } })
    answerAll(s)
    assert(s.players.p1.field.spirits.includes(me) && s.players.p1.field.spirits.includes(ally),
        "002-e1: 同時破壊されたコスト3以下すべてが残る")
    assert(me.isRested === true && ally.isRested === true, "002-e1: 疲労状態でフィールドに残る")
}
{
    const s = game("sd44002b", true)
    put(s, "p1", "SD44-002", 1)
    const ally = put(s, "p1", "SD43-004", 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 2, filter: { cost: { max: 3 } } })
    answerAll(s, "残さない")
    assert(!s.players.p1.field.spirits.includes(ally), "002-e1: 残さないを選べば誰も残らない（Q16959）")
}
{
    // コスト4は残らない／自分の効果による破壊では残らない
    const s = game("sd44002c")
    put(s, "p1", "SD44-002", 1)
    const ally = put(s, "p1", HOST4, 1) // コスト4
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { nameContains: "ブル庵和尚" } })
    answerAll(s)
    assert(!s.players.p1.field.spirits.includes(ally), "002-e1: コスト4は残らない")
    const s2 = game("sd44002d")
    put(s2, "p1", "SD44-002", 1)
    const ally2 = put(s2, "p1", "SD43-004", 1)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1, anySide: true, filter: { nameContains: "スライダーベア" } })
    answerAll(s2)
    assert(!s2.players.p1.field.spirits.includes(ally2), "002-e1: 自分の効果による破壊では残らない")
}
{
    const s = game("sd44002e")
    put(s, "p1", "SD44-002", 1)
    s.players.p2.hand = [VANILLA]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit" } })
    assert(s.players.p2.hand.includes(VANILLA), "002-e2: お互いバースト以外でスピリットを無償召喚できない")
}
{
    const s = game("sd44002f")
    const me = put(s, "p1", "SD44-002", 3) // Lv2
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { nameContains: "オーレオール" } })
    answerAll(s)
    assert(s.players.p1.field.spirits.includes(me), "002-e3: Lv2は相手の効果で手札に戻らない")
    const s1 = game("sd44002g")
    const lv1 = put(s1, "p1", "SD44-002", 1)
    resolveAction(s1, "p2", null, { type: "return", to: "hand", count: 1, filter: { nameContains: "オーレオール" } })
    answerAll(s1)
    assert(!s1.players.p1.field.spirits.includes(lv1), "002-e3: Lv1は手札に戻る")
}

console.log("=== 13. SD44-004：Lv2アタック/ブロック時 ターンに1回回復＋連鎖：赤シンボルでドロー ===")
{
    const s = game("sd44004a")
    const me = put(s, "p1", "SD44-004", 3) // Lv2
    put(s, "p1", VANILLA, 1) // 赤シンボル
    attack(s, "p1", me)
    assert(me.isRested !== true, "004-e1: アタック時に回復する")
    assert(s.players.p1.hand.length === 1, "004-e1 の連鎖: 連鎖《赤シンボル》で1枚ドロー")
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    assert(me.isRested === true, "004-e1: ターンに1回なので2回目は回復しない")
    assert(s.players.p1.hand.length === 2, "004-e1 の連鎖: 連鎖のドローはターンに1回に掛からない")
}
{
    const s = game("sd44004b")
    const me = put(s, "p1", "SD44-004", 3) // Lv2・白シンボルのみ
    attack(s, "p1", me)
    assert(me.isRested !== true, "004-e1: 赤シンボルが無くても回復する")
    assert(s.players.p1.hand.length === 0, "004-e1 の連鎖: 赤シンボルが無ければドローしない")
}
{
    const s = game("sd44004c")
    const atk = put(s, "p2", HOST4, 1)
    const me = put(s, "p1", "SD44-004", 3) // Lv2
    put(s, "p1", VANILLA, 1) // 赤シンボル
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    answerAll(s)
    assert(me.isRested !== true, "004-e2: ブロック時に回復する")
    assert(s.players.p1.hand.length === 1, "004-e2 の連鎖: ブロック時も連鎖で1枚ドロー")
    me.isRested = true
    fireTrigger(s, "p1", me, "onBlock", "blocker")
    assert(me.isRested === true, "004-e2: アタック/ブロック共有でターンに1回")
    answerAll(s)
    assert(s.players.p1.hand.length === 2, "004-e2 の連鎖: 2回目は回復しないが、ドローはする（Q16962）")
}
{
    const s = game("sd44004d")
    const me = put(s, "p1", "SD44-004", 1) // Lv1
    put(s, "p1", VANILLA, 1)
    attack(s, "p1", me)
    assert(me.isRested === true && s.players.p1.hand.length === 0, "004: Lv1では回復もドローもしない")
}

console.log("すべてのチェックに合格しました 🎉（part2011）")
