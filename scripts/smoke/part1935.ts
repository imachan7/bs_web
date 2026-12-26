// smoke パート1935（BS43 u08：《煌臨》の条件を変える12枚。#2007）
// 全エントリ発火＋条件つき節の不発場面。設計は docs/design/BS43_PARTS.md §3
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB, currentLevel } from "../../server/src/logic/GameState"
import { kourinCheck, kourinCheckCard, kourinTargetCostOptions } from "../../shared/rules/kourin"
import type { KourinMode } from "../../server/src/type"

const C001 = "BS43-001"
const C002 = "BS43-002"
const C004 = "BS43-004"
const C005 = "BS43-005"
const C006 = "BS43-006"
const C007 = "BS43-007"
const C010 = "BS43-010"
const C085 = "BS43-085"
const C087 = "BS43-087"
const RV017 = "BS43-RV017"
const RV002 = "BS43-RV002"
const C008 = "BS43-008"

const VANILLA = "BS01-002" // 赤・コスト1・地竜・効果なし
const RED5 = "BS01-017" // 赤・コスト5・地竜
const SIEG9 = "BS40-X01" // 煌龍皇シン・ジークフリード（コスト9・《煌臨：コスト6以上》）
const KOURIN_COST6 = "BS42-013" // 星竜・《煌臨：赤＆コスト6以上》
const KOURIN_RED5 = "BS41-X01" // 赤・《煌臨：赤＆コスト5以上》
const BUSOU_KOURIN = "BS41-041" // 武装・《煌臨：武装》
const BUSOU_KOURIN6 = "BS40-043" // 武装・《煌臨：武装＆コスト6以上》
const TENREI_KOURIN5 = "BS41-058" // 天霊・《煌臨：天霊＆コスト5以上》
const SERAPH = "BS40-X05" // 火の熾天使アラフィエル（天霊）
const TENREI = "BS40-053" // 煌天使レジエル（天霊）
const KOUJU = "BS01-009" // 皇獣
const NEXUS = "BS01-098" // 赤ネクサス（召喚時を止めない）
const TENREI3 = "BS02-061" // 天霊・コスト3

// コスト10の「ジークフリード」と、武装アルティメットカードは実在しないので仮カードで見る
const SIEG10 = "TEST-BS43U08-SIEG10"
CARD_DB.set(SIEG10, {
    ...getCard(SIEG9),
    cardId: SIEG10,
    name: "テスト・ジークフリード",
    cost: 10,
} as never)
const BUSOU_ULT = "TEST-BS43U08-BUSOU-ULT"
CARD_DB.set(BUSOU_ULT, {
    ...getCard(BUSOU_KOURIN),
    cardId: BUSOU_ULT,
    name: "テスト武装アルティメット",
    type: "ultimate",
    effects: [{
        id: "TEST-BS43U08-BU-e1", kind: "kourin", kourinKind: "normal", from: ["hand"], levels: null, soul: "trash", onto: "ultimate",
        filter: { family: "武装" }, window: { phase: "attack", turn: "both", timing: "flash" },
    }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    const counts: Record<string, number> = {
        [C001]: 2, [C002]: 3, [C004]: 2, [C005]: 3, [C006]: 4, [C007]: 2,
        [C010]: 3, [C085]: 2, [C087]: 3, [RV017]: 2, [RV002]: 3, [C008]: 3,
    }
    for (const [id, n] of Object.entries(counts)) {
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
    assert(getCard(SIEG9).name.includes("ジークフリード") && getCard(SIEG9).cost === 9, "ジークフリードはコスト9")
    assert(getCard(C010).effects[0]?.kind === "kourin", "010は《煌臨》を持つ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const AS_PRINTED: KourinMode = { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" }

// フラッシュで重ねられる状態にして共通判定を見る
function canStack(s: GameState, pid: PlayerId, cardId: string, targetId: string): boolean {
    s.isFlashTiming = true
    s.priorityPlayer = pid
    return typeof kourinCheckCard(s, pid, cardId, AS_PRINTED, targetId) !== "string"
}

function answerOption(s: GameState, pid: PlayerId, includes: string): void {
    const opt = s.pendingChoice?.options?.find((o) => o.includes(includes))
    assert(opt !== undefined, `選択肢に「${includes}」がある（${s.pendingChoice?.prompt} / ${s.pendingChoice?.options?.join(",")}）`)
    if (opt !== undefined) {
        assert(handleAction(s, pid, { type: "resolveChoice", option: opt! }) === null, `「${opt}」を選ぶ`)
    }
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 12 && s.battle && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. 001・004・005・006：条件無視（cardFilter）とデッキ破棄不可 ===")
{
    const s = game("001-mill")
    put(s, "p1", C001, 1)
    const d1 = s.players.p1.deck.length
    const d2 = s.players.p2.deck.length
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["red"], "spirit")
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "own", count: 3 }, undefined, ["red"], "spirit")
    assert(s.players.p1.deck.length === d1 && s.players.p2.deck.length === d2, "001-e1: お互いのデッキは破棄されない")

    for (const [id, lv2Cores] of [[C001, 4], [C004, 3], [C005, 2], [C006, 2]] as const) {
        const g = game(`ignore-${id}`)
        const target = put(g, "p1", id, lv2Cores)
        g.players.p1.hand = [SIEG9]
        assert(canStack(g, "p1", SIEG9, target.instanceId), `${id}: Lv2ならコスト9ジークフリードを条件無視で重ねられる`)
        assert(!canStack(g, "p1", SIEG10, target.instanceId), `${id}: コスト10は条件無視できない`)
        assert(!canStack(g, "p1", KOURIN_COST6, target.instanceId), `${id}: ジークフリードでないカードは条件無視できない`)
        const g1 = game(`ignore-lv1-${id}`)
        const t1 = put(g1, "p1", id, 1)
        g1.players.p1.hand = [SIEG9]
        assert(!canStack(g1, "p1", SIEG9, t1.instanceId), `${id}: Lv1では条件無視できない`)
    }
}

console.log("=== 2. 002：アタック時BP+3000・ドロー／手札破棄でソウルコア代替 ===")
{
    const s = game("002-attack")
    const me = put(s, "p1", C002, 1)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "002がアタック")
    assert(effectiveBp(s, "p1", me) === getCard(C002).levels[0]!.bp + 3000, "002-e1: アタック中BP+3000")
    assert(s.players.p1.hand.length === handBefore + 1, "002-e2: アタック時1ドロー")

    // ソウルコアがトラッシュでも、手札1枚破棄で重ねられる（Q6876）
    const g = game("002-discard", true)
    const target = put(g, "p1", C002, 3) // Lv2
    const attacker = put(g, "p1", VANILLA, 1)
    g.players.p1.soulCore = { zone: "trash" }
    g.players.p1.hand = [C006, VANILLA, RED5]
    assert(handleAction(g, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "味方がアタックしてフラッシュへ")
    handleAction(g, "p2", { type: "pass" })
    assert(handleAction(g, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId }) === null, "006を002に重ねる宣言")
    answerOption(g, "p1", getCard(RED5).name)
    assert(target.cardId === C006 && target.kourinOrigins?.includes(C002) === true, "002-e3: 手札破棄で重ねられた")
    assert(g.players.p1.soulCore?.zone === "trash", "002-e3: ソウルコアはトラッシュのまま動かない")
    assert(g.players.p1.trashCards.includes(RED5), "002-e3: 選んだ手札が破棄された")

    // 通常どおり置ける場合も破棄を選べる／手札が無ければ使えない
    const g2 = game("002-nohand")
    const t2 = put(g2, "p1", C002, 3)
    const a2 = put(g2, "p1", VANILLA, 1)
    g2.players.p1.soulCore = { zone: "trash" }
    g2.players.p1.hand = [C006]
    assert(handleAction(g2, "p1", { type: "attack", instanceId: a2.instanceId }) === null, "味方がアタック")
    assert(handleAction(g2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: t2.instanceId }) !== null,
        "002-e3: 破棄する手札が無ければ重ねられない")
    const g3 = game("002-lv1")
    const t3 = put(g3, "p1", C002, 1)
    g3.players.p1.soulCore = { zone: "trash" }
    g3.players.p1.hand = [C006, VANILLA]
    assert(!canStack(g3, "p1", C006, t3.instanceId), "002-e3: Lv1では代替できない")
}

console.log("=== 3. 004：アクセル破壊・効果不発・手元へ ===")
{
    const s = game("004-accel")
    s.phase = "main"
    const victim = put(s, "p2", C005, 2) // 破壊時ドロー持ち・BP6000
    s.players.p1.hand = [C004]
    const p2Hand = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-004-e1" }) === null, "004アクセル使用")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "004-e1: BP10000以下を破壊")
    assert(s.players.p2.hand.length === p2Hand, "004-e1: 破壊したスピリットの効果は発揮されない")
    assert(s.players.p1.tegamoto.includes(C004), "004-e1: 発揮後オープンして手元に置く")
}

console.log("=== 4. 005：アタック/破壊時ドロー ===")
{
    const s = game("005-attack")
    const me = put(s, "p1", C005, 1)
    const before = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "005がアタック")
    assert(s.players.p1.hand.length === before + 1, "005-e1: アタック時1ドロー")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    const g = game("005-destroy")
    put(g, "p1", C005, 1)
    const b2 = g.players.p1.hand.length
    resolveAction(g, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    assert(g.players.p1.hand.length === b2 + 1, "005-e2: 破壊時1ドロー")
}

console.log("=== 5. 006：召喚/煌臨時ネクサス破壊 ===")
{
    const s = game("006-summon")
    s.phase = "main"
    put(s, "p2", NEXUS, 0)
    put(s, "p2", NEXUS, 0)
    s.players.p1.hand = [C006]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "006を召喚")
    assert(s.players.p2.field.nexuses.length === 1, "006-e2: 召喚時はネクサス1つだけ破壊")

    const g = game("006-kourin")
    const target = put(g, "p1", VANILLA, 1)
    const attacker = put(g, "p1", RED5, 1)
    put(g, "p2", NEXUS, 0)
    put(g, "p2", NEXUS, 0)
    g.players.p1.hand = [C006]
    assert(handleAction(g, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "味方がアタック")
    handleAction(g, "p2", { type: "pass" })
    assert(handleAction(g, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId }) === null, "006を重ねる")
    assert(target.cardId === C006, "006-e1: 赤スピリットに重ねられた")
    assert(g.players.p2.field.nexuses.length === 0, "006-e3: 煌臨時は追加でもう1つ破壊")
}

console.log("=== 6. 007：オープン回収／コスト6扱い ===")
{
    const s = game("007-reveal")
    const me = put(s, "p1", C007, 1)
    s.players.p1.deck = [KOURIN_COST6, VANILLA, VANILLA, ...s.players.p1.deck]
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "007がアタック")
    assert(s.players.p1.hand.includes(KOURIN_COST6), "007-e1: 星竜スピリットを手札に加える")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "007-e1: 残りは破棄")

    const g = game("007-costas")
    const target = put(g, "p1", C007, 3) // Lv2・コスト4
    g.players.p1.hand = [KOURIN_COST6]
    assert(canStack(g, "p1", KOURIN_COST6, target.instanceId), "007-e2: 星竜カードならコスト6として重ねられる")
    assert(!canStack(g, "p1", SIEG9, target.instanceId), "007-e2: 星竜でないカードには効かない")
    const g1 = game("007-costas-lv1")
    const t1 = put(g1, "p1", C007, 1)
    g1.players.p1.hand = [KOURIN_COST6]
    assert(!canStack(g1, "p1", KOURIN_COST6, t1.instanceId), "007-e2: Lv1では効かない")
}

console.log("=== 7. 010：ステップ開始時煌臨・指定アタック・皇獣追加 ===")
{
    const s = game("010-stepstart", true)
    s.phase = "main"
    const target = put(s, "p1", RED5, 1)
    s.players.p1.hand = [C010]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    answerOption(s, "p1", "に重ねる")
    assert(target.cardId === C010 && target.kourinOrigins?.includes(RED5) === true, "010-e1: 自分のアタックステップ開始時に重ねられる")
    assert(s.players.p1.soulCore?.zone === "trash", "010-e1: ソウルコアをトラッシュに置く")

    // 相手のアタックステップ開始時・2枚あれば1枚ずつ聞く・断れる
    const g = game("010-opp-step", true)
    g.phase = "main"
    g.turnPlayer = "p2"
    const t1 = put(g, "p1", RED5, 1)
    const t2 = put(g, "p1", RED5, 1)
    g.players.p1.hand = [C010, C010]
    assert(handleAction(g, "p2", { type: "nextPhase" }) === null, "相手のアタックステップへ")
    // 同時誘発の順序はターンプレイヤーが選ぶ（相手の手札は伏せ表示）
    answerOption(g, "p2", "手札の効果")
    assert(g.pendingChoice?.pid === "p1", "010-e1: 相手のステップ開始時にも聞かれる")
    answerOption(g, "p1", "煌臨しない")
    assert(g.pendingChoice?.pid === "p1", "010-e1: 2枚目も聞かれる")
    answerOption(g, "p1", "に重ねる")
    assert([t1, t2].filter((t) => t.cardId === C010).length === 1, "010-e1: 断った分は重ならず、2枚目だけ重なる")

    // フラッシュでは重ねられない
    const f = game("010-flash")
    const ft = put(f, "p1", RED5, 1)
    f.players.p1.hand = [C010]
    f.isFlashTiming = true
    f.priorityPlayer = "p1"
    assert(typeof kourinCheck(f, "p1", 0, ft.instanceId) === "string", "010-e1: フラッシュタイミングでは重ねられない")

    // 指定アタック・ブロックされたバトル終了時に煌臨元ぶんライフをリザーブへ／皇獣追加
    const b = game("010-attack")
    const me = put(b, "p1", C010, 3, [VANILLA, VANILLA])
    put(b, "p1", KOUJU, 1)
    const blocker = put(b, "p2", VANILLA, 1)
    blocker.isRested = true
    const lifeBefore = b.players.p2.life
    const reserveBefore = b.players.p2.reserve
    assert(handleAction(b, "p1", { type: "attack", instanceId: me.instanceId }) === null, "010がアタック")
    closeFlash(b)
    assert(b.players.p2.life === lifeBefore - 3, `010-e2: 煌臨元ぶん相手ライフが減る（${lifeBefore}→${b.players.p2.life}・元${me.kourinOrigins?.length}）`)
    assert(b.players.p2.reserve >= reserveBefore + 3, "010-e2: ライフのコアは相手のリザーブへ")
    assert(me.kourinOrigins?.includes(KOUJU) === true, "010-e3: 皇獣スピリットを煌臨元として追加")
}

console.log("=== 8. 085：相手の手札増加でドロー／ネクサスへ武装を条件無視 ===")
{
    const s = game("085-draw")
    s.turnPlayer = "p2"
    put(s, "p1", C085, 0)
    put(s, "p1", C085, 0)
    const opp = put(s, "p2", VANILLA, 1)
    const before = s.players.p1.hand.length
    resolveAction(s, "p2", opp, { type: "draw", count: 3 }, undefined, ["red"], "spirit")
    assert(s.players.p1.hand.length === before + 6, "085-e1: 増えた3枚×2つで6枚ドロー")

    const g = game("085-onto")
    const nexus = put(g, "p1", C085, 2) // Lv2・コア2
    g.players.p1.hand = [BUSOU_KOURIN]
    assert(canStack(g, "p1", BUSOU_KOURIN, nexus.instanceId), "085-e2: 武装カードを条件無視でネクサスに重ねられる")
    assert(canStack(g, "p1", BUSOU_ULT, nexus.instanceId), "085-e2: アルティメットカードでも重ねられる（Q22839）")
    assert(!canStack(g, "p1", SIEG9, nexus.instanceId), "085-e2: 武装でないカードは重ねられない")
    const g1 = game("085-onto-cores")
    const n1 = put(g1, "p1", C085, 1)
    g1.players.p1.hand = [BUSOU_KOURIN]
    assert(!canStack(g1, "p1", BUSOU_KOURIN, n1.instanceId), "085-e2: Lv1（コア1）では重ねられない")
    g.phase = "main"
    assert(!canStack(g, "p1", BUSOU_KOURIN, nexus.instanceId), "085-e2: アタックステップ以外では重ねられない")
}

console.log("=== 9. 087：配置/破壊時オープン／全体コスト+2 ===")
{
    const s = game("087-deploy")
    s.phase = "main"
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.deck = [SERAPH, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    s.players.p1.hand = [C087]
    resolveAction(s, "p1", null, { type: "deployNexus", from: "hand" }, undefined, ["yellow"], "nexus")
    assert(s.players.p1.hand.includes(SERAPH), "087-e1: 天霊スピリットを手札に加える")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "087-e1: 熾天使回収で相手1体をデッキの下へ")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "087-e1: 戻し先はデッキの下")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 3, "087-e1: 残りは破棄")

    const g = game("087-destroy")
    put(g, "p1", C087, 1)
    const gv = put(g, "p2", VANILLA, 1)
    g.players.p1.deck = [TENREI, VANILLA, VANILLA, VANILLA, ...g.players.p1.deck]
    resolveAction(g, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "spirit")
    assert(g.players.p1.hand.includes(TENREI), `087-e2: 破壊時も天霊を手札に加える（手札${g.players.p1.hand.join(",")}・ネクサス${g.players.p1.field.nexuses.length}）`)
    assert(g.players.p2.field.spirits.some((x) => x.instanceId === gv.instanceId), "087-e2: 熾天使でなければデッキ下戻しは起きない")

    const c = game("087-costas")
    put(c, "p1", C087, 1) // Lv2
    const target = put(c, "p1", TENREI3, 1) // 天霊・コスト3
    const target2 = put(c, "p1", VANILLA, 1) // コスト1
    c.players.p1.hand = [TENREI_KOURIN5]
    assert(canStack(c, "p1", TENREI_KOURIN5, target.instanceId), "087-e3: 全スピリットコスト+2で条件に届く")
    assert(!canStack(c, "p1", TENREI_KOURIN5, target2.instanceId), "087-e3: +2でも届かない個体は重ねられない")
    assert(!canStack(c, "p1", SIEG9, target.instanceId), "087-e3: 天霊でないカードには効かない")
    const c1 = game("087-costas-lv1")
    put(c1, "p1", C087, 0) // Lv1
    const t1 = put(c1, "p1", TENREI3, 1)
    c1.players.p1.hand = [TENREI_KOURIN5]
    assert(!canStack(c1, "p1", TENREI_KOURIN5, t1.instanceId), "087-e3: Lv1では効かない")
    // 「+2する」は2枚なら+4
    put(c, "p1", C087, 1)
    const costs = kourinTargetCostOptions(c, "p1", TENREI_KOURIN5, target2).map((o) => o.cost)
    assert(costs.length > 0 && costs.every((x) => x === 5), "087-e3: 2枚あれば+4（コスト1→5）")
}

console.log("=== 10. RV017：自身を煌臨元へ／コスト6扱い ===")
{
    const s = game("rv017-attack")
    const host = put(s, "p1", SIEG9, 1)
    const me = put(s, "p1", RV017, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "RV017がアタック")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "RV017-e1: 自身が場から下へ入る")
    assert(host.kourinOrigins?.includes(RV017) === true, "RV017-e1: 煌臨持ちスピリットの下に追加")

    const g = game("rv017-costas")
    const target = put(g, "p1", RV017, 4) // Lv3・コスト3
    g.players.p1.hand = [BUSOU_KOURIN6]
    assert(canStack(g, "p1", BUSOU_KOURIN6, target.instanceId), "RV017-e2: Lv3なら武装カードをコスト6として重ねられる")
    assert(!canStack(g, "p1", SIEG9, target.instanceId), "RV017-e2: 武装でないカードには効かない")
    const g2 = game("rv017-costas-lv2")
    const t2 = put(g2, "p1", RV017, 2)
    g2.players.p1.hand = [BUSOU_KOURIN6]
    assert(!canStack(g2, "p1", BUSOU_KOURIN6, t2.instanceId), "RV017-e2: Lv2では効かない")
}

console.log("=== 11. RV002：最高Lv・疲労耐性・アタック中コスト5 ===")
{
    const s = game("rv002-level")
    const me = put(s, "p1", RV002, 1)
    assert(currentLevel(me).level === 3, "RV002-e1: 自分が2体以下なら最高Lv")
    put(s, "p1", VANILLA, 1)
    put(s, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(currentLevel(me).level === 1, "RV002-e1: 3体いれば通常Lv")

    const g = game("rv002-immune")
    const rested = put(g, "p1", RV002, 3)
    rested.isRested = true
    put(g, "p1", VANILLA, 1)
    put(g, "p1", VANILLA, 1)
    resolveAction(g, "p2", null, { type: "destroy", count: 1, filter: { nameContains: "ティラノイド" } }, undefined, ["red"], "spirit")
    assert(g.players.p1.field.spirits.some((x) => x.instanceId === rested.instanceId), "RV002-e2: 疲労中は相手スピリットの効果を受けない")

    const b = game("rv002-attacking")
    const atk = put(b, "p1", RV002, 6) // Lv3・コスト3
    b.players.p1.hand = [KOURIN_RED5]
    assert(!canStack(b, "p1", KOURIN_RED5, atk.instanceId), "RV002-e3: アタックしていない間はコスト5にならない")
    assert(handleAction(b, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "RV002がアタック")
    handleAction(b, "p2", { type: "pass" })
    assert(handleAction(b, "p1", { type: "kourin", handIndex: 0, targetInstanceId: atk.instanceId }) === null,
        "RV002-e3: アタック中は赤カードをコスト5として重ねられる")
    assert(atk.kourinOrigins?.includes(RV002) === true, "RV002-e3: 重ねられた")
}

console.log("=== 12. 008：煌臨時破壊／手札追加コストで再発揮 ===")
{
    const s = game("008-kourin")
    const target = put(s, "p1", C002, 1) // 地竜・コスト3
    const attacker = put(s, "p1", VANILLA, 1)
    const big = put(s, "p2", C010, 3) // BP20000
    s.players.p1.hand = [C008]
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "味方がアタック")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId }) === null, "008を重ねる")
    assert(target.cardId === C008, "008-e1: 地竜コスト3以上に重ねられた")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "008-e2: 煌臨時にBP10000以上を破壊")

    const g = game("008-activated", true)
    const me = put(g, "p1", C008, 3) // Lv2
    const big2 = put(g, "p2", C010, 3)
    g.players.p1.hand = [VANILLA, RED5]
    assert(handleAction(g, "p1", { type: "attack", instanceId: me.instanceId }) === null, "008がアタック")
    // フラッシュ優先権が相手にある場合はパスさせる
    if (g.isFlashTiming && g.priorityPlayer === "p2" && !g.pendingChoice) {
        handleAction(g, "p2", { type: "pass" })
    }
    assert(handleAction(g, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS43-008-e3" }) === null,
        "008-e3: 手札の地竜を下に追加して起動")
    // 追加する手札の選択（候補2枚）
    for (let i = 0; i < 6 && g.pendingChoice; i++) {
        const pc = g.pendingChoice
        if (pc.kind === "option") {
            const opt = pc.options?.find((o) => o.includes(getCard(RED5).name)) ?? pc.options?.[0]
            handleAction(g, pc.pid, { type: "resolveChoice", option: opt! })
        } else if (pc.kind === "card") {
            handleAction(g, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![pc.cardIndices!.length - 1]! })
        } else {
            handleAction(g, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
    assert(me.kourinOrigins?.includes(RED5) === true, "008-e3: 選んだ地竜が煌臨元として追加された")
    assert(!g.players.p2.field.spirits.some((x) => x.instanceId === big2.instanceId), "008-e3: 煌臨時効果が再発揮して破壊")

    const n = game("008-nohand")
    const nm = put(n, "p1", C008, 3)
    put(n, "p2", C010, 3)
    n.players.p1.hand = [TENREI]
    assert(handleAction(n, "p1", { type: "attack", instanceId: nm.instanceId }) === null, "008がアタック")
    if (n.isFlashTiming && n.priorityPlayer === "p2" && !n.pendingChoice) {
        handleAction(n, "p2", { type: "pass" })
    }
    assert(handleAction(n, "p1", { type: "activateAbility", instanceId: nm.instanceId, effectId: "BS43-008-e3" }) !== null,
        "008-e3: 手札に地竜が無ければ起動できない")
}
