// smoke パート2183（#2386 u02 BS48・SD48・SD49・SD51 創界神に触れる14枚）
import {
    assert,
    createGame,
    createInstance,
    bpGainOf,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { offerMilledSourceToHand } from "../../server/src/logic/zones/mill"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const PLAIN_NEXUS = "BS01-099"
const RED_GW = "SD43-CP01" // 馬神 弾（赤の創界神）
const DAN = "BS47-10thX02" // 創界神ダン（光導の創界神）
const KODO5 = "BS10-X06" // 天蠍神騎スコル・スピア（光導・コスト5）
const CHOSEI4 = "SD51-002" // 煌星第三使徒ガニメデ（超星・コスト4）
const VIOLE = "BSC32-022" // ヴィオレ魔ゐ（創界神ネクサスカード）
const SHIRYU6 = "SD34-008" // 水晶龍アメジスト・ドラゴン（死竜・コスト6）
const SEIRYU = "BSC24-011" // 宇宙恐竜ハイパーゼットン（イマーゴ）（星竜・コスト8・スピリット）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
type Inst = ReturnType<typeof createInstance>
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    const f = s.players[pid].field
    if (getCard(cardId).type === "ultimate") f.ultimates.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putN(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putGW(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function toAttack(s: GameState): void {
    if (s.phase === "main") handleAction(s, s.turnPlayer, { type: "nextPhase" })
}
function toFlash(s: GameState): void {
    const dummy = put(s, "p1", VANILLA, 1)
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    passTo(s, "p1")
}
function passTo(s: GameState, pid: PlayerId): void {
    let guard = 0
    while (s.isFlashTiming && s.priorityPlayer !== pid && guard++ < 10) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" })) break
    }
}
function cast(s: GameState, pid: PlayerId, cardId: string, timing: "main" | "flash"): string | null {
    s.players[pid].hand.push(cardId)
    return handleAction(s, pid, { type: "castMagic", handIndex: s.players[pid].hand.length - 1, timing })
}

console.log("=== 前提 ===")
{
    assert(getCard(KODO5).family.includes("光導") && getCard(KODO5).cost >= 5, "光導コスト5以上")
    assert(getCard(CHOSEI4).family.includes("超星") && getCard(CHOSEI4).cost >= 4, "超星コスト4以上")
    assert(getCard(VIOLE).name === "ヴィオレ魔ゐ", "ヴィオレ魔ゐ")
    assert(getCard(DAN).name === "創界神ダン" && getCard(DAN).family.includes("光導"), "創界神ダンは光導")
    assert(getCard(SHIRYU6).family.includes("死竜") && getCard(SHIRYU6).cost >= 6, "死竜コスト6以上")
    assert(getCard(SEIRYU).family.includes("星竜") && getCard(SEIRYU).cost >= 3, "星竜コスト3以上")
}

console.log("=== BS48-SP02 神技2・神域 ===")
{
    const s = game("2183-sp02")
    const gw = putGW(s, "p1", "BS48-SP02", 2)
    const me = put(s, "p1", KODO5, 1)
    me.isRested = true
    const dummy = put(s, "p1", VANILLA, 1)
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-SP02-e1" }) === null, "神技2発揮")
    assert(!me.isRested && gw.cores === 0, "光導スピリット回復・コア2個ボイド")
    const s2 = game("2183-sp02b")
    putGW(s2, "p1", "BS48-SP02", 4) // Lv2
    const atk = put(s2, "p1", KODO5, 1)
    const blk = put(s2, "p2", VANILLA, 1)
    toAttack(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    passTo(s2, "p1")
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "block", instanceId: blk.instanceId })
    assert(!atk.isRested, "神域：ブロックされた光導スピリット回復")
}

console.log("=== SD48-013 メイン・バースト ===")
{
    const s = game("2183-48013")
    putGW(s, "p1", RED_GW, 2)
    const handBefore = s.players.p1.hand.length
    assert(cast(s, "p1", "SD48-013", "main") === null, "メイン使用")
    assert(s.players.p1.hand.length === handBefore + 3, "2枚ドロー＋創界神コア2個で1枚ドロー")
    const s2 = game("2183-48013b")
    placeBurst(s2, "p1", "SD48-013")
    const opp = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    resolveAction(s2, "p2", opp, { type: "draw", count: 0 })
    // バースト発動は相手の召喚時発揮後。直接イベントを起こす代わりに手札の相手召喚で確認する
    const s3 = game("2183-48013c")
    placeBurst(s3, "p1", "SD48-013")
    s3.turnPlayer = "p2"
    s3.players.p2.hand = ["BS45-010"] // 召喚時効果を持つ
    putN(s3, "p1", PLAIN_NEXUS, 1)
    handleAction(s3, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p2.field.spirits.length === 0 || s3.pendingChoice !== null, "バーストでBP12000以下を破壊（または選択待ち）")
}

console.log("=== SD48-014 2択 ===")
{
    const s = game("2183-48014")
    put(s, "p2", VANILLA, 1)
    toFlash(s)
    assert(cast(s, "p1", "SD48-014", "flash") === null, "フラッシュ使用")
    assert(s.players.p2.field.spirits.length === 0, "BP8000以下の相手スピリット破壊")
    const s2 = game("2183-48014b")
    const gw = putGW(s2, "p1", RED_GW, 1)
    const big = put(s2, "p2", "BS32-036", 1) // BP20000
    toFlash(s2)
    cast(s2, "p1", "SD48-014", "flash")
    assert(s2.players.p2.field.spirits.length === 1 && gw.cores === 1, "BP15000超は赤創界神があっても破壊できない")
    assert(big.cores >= 1, "残る")
}

console.log("=== SD49-006 予算破壊＋光導創界神ドロー ===")
{
    const s = game("2183-49006")
    putGW(s, "p1", DAN, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    toFlash(s)
    assert(cast(s, "p1", "SD49-006", "flash") === null, "フラッシュ使用")
    assert(s.players.p2.field.spirits.length === 0, "BP合計12000まで破壊")
    assert(s.players.p1.hand.length === handBefore + 2, "光導創界神があるので破壊した数だけドロー")
    const s2 = game("2183-49006b")
    put(s2, "p2", VANILLA, 1)
    const hb2 = s2.players.p1.hand.length
    toFlash(s2)
    cast(s2, "p1", "SD49-006", "flash")
    assert(s2.players.p1.hand.length === hb2, "光導創界神がなければドローなし")
}

console.log("=== SD49-007 メインオープン・フラッシュ2択 ===")
{
    const s = game("2183-49007")
    s.players.p1.deck = [KODO5, VANILLA, ...s.players.p1.deck]
    assert(cast(s, "p1", "SD49-007", "main") === null, "メイン使用")
    assert(s.players.p1.hand.includes(KODO5), "光導カードを手札へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りは破棄")
    const s2 = game("2183-49007b")
    put(s2, "p2", VANILLA, 1)
    toFlash(s2)
    assert(cast(s2, "p1", "SD49-007", "flash") === null, "フラッシュ使用")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.hand.includes(VANILLA), "BP12000以下を手札へ")
    // 「このカードは系統：「光導」を持つ」：静的系統は空なので、オープンで光導として拾えるのは付与の分だけ
    const s3 = game("2183-49006fam")
    s3.players.p1.deck = ["SD49-006", VANILLA, ...s3.players.p1.deck]
    assert(cast(s3, "p1", "SD49-007", "main") === null, "メイン使用（SD49-006をオープン）")
    assert(s3.players.p1.hand.includes("SD49-006"), "SD49-006 は光導を持つので手札に加えられる")
    assert(s3.players.p1.trashCards.includes(VANILLA), "残りは破棄")
    const s4 = game("2183-49007fam")
    s4.players.p1.deck = ["SD49-007", VANILLA, ...s4.players.p1.deck]
    assert(cast(s4, "p1", "SD49-007", "main") === null, "メイン使用（SD49-007をオープン）")
    assert(s4.players.p1.hand.includes("SD49-007"), "SD49-007 自身も光導を持つので手札に加えられる")
    assert(s4.players.p1.trashCards.includes(VANILLA), "残りは破棄")
}

console.log("=== SD49-CP01 アタックBP+5000・ダン耐性 ===")
{
    const s = game("2183-cp01")
    const me = put(s, "p1", "SD49-CP01", 1)
    const base = bpGainOf(s, me)
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(bpGainOf(s, me) === base + 5000, "アタック時BP+5000")
    const s2 = game("2183-cp01b")
    putGW(s2, "p1", DAN, 1)
    const me2 = put(s2, "p1", "SD49-CP01", 2) // Lv2
    const oppSp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === me2.instanceId), "創界神ダンがある間相手スピリットの効果を受けない")
}

console.log("=== SD49-X01 ライフドロー・界放・バトル勝利ライフ ===")
{
    const s = game("2183-x01")
    const me = put(s, "p1", "SD49-X01", 1)
    const handBefore = s.players.p1.hand.length
    toAttack(s)
    resolveAction(s, "p1", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p1.hand.length === handBefore + 1, "相手ライフ減少で1枚ドロー")
    const s2 = game("2183-x01b")
    const gw = putGW(s2, "p1", RED_GW, 1)
    const me2 = put(s2, "p1", "SD49-X01", 1)
    put(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(s2.players.p2.field.spirits.length === 0, "界放：創界神コア1個を置いてBP12000以下破壊")
    assert(gw.cores === 0, "創界神コアがこのスピリットへ")
    const s3 = game("2183-x01c")
    const me3 = put(s3, "p1", "SD49-X01", 3) // Lv2
    const blk = put(s3, "p2", VANILLA, 1)
    const lifeBefore = s3.players.p2.life
    toAttack(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    passTo(s3, "p1")
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "block", instanceId: blk.instanceId })
    let guard = 0
    while (s3.isFlashTiming && guard++ < 10) {
        if (handleAction(s3, s3.priorityPlayer, { type: "pass" })) break
    }
    assert(s3.players.p2.life === lifeBefore - 1, "アタックで破壊したとき相手ライフのコア1個をリザーブへ")
    // Q17059：コア2個でアタックし、【界放：1】で置いたコアで Lv2 になって破壊したら、その破壊で働く
    const kaihou = (cores: number): number => {
        const g = game(`2183-x01d-${cores}`)
        putGW(g, "p1", RED_GW, 1)
        const atk = put(g, "p1", "SD49-X01", cores)
        put(g, "p2", VANILLA, 1)
        const life = g.players.p2.life
        toAttack(g)
        assert(handleAction(g, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックできる")
        assert(g.players.p2.field.spirits.length === 0, "【界放：1】で破壊した")
        return life - g.players.p2.life
    }
    const lv2 = getCard("SD49-X01").levels[1]!.cores
    assert(kaihou(lv2 - 1) === 1, "Q17059：【界放：1】でLv2になって破壊したら、相手のライフのコア1個をリザーブへ")
    assert(kaihou(lv2 - 2) === 0, "Lv1のままなら働かない")
}

console.log("=== SD49-X02 セット耐性・バースト・ターン1回 ===")
{
    const s = game("2183-x02s")
    putGW(s, "p1", RED_GW, 5)
    placeBurst(s, "p1", "SD49-X02")
    const oppGw = putGW(s, "p2", RED_GW, 3)
    s.turnPlayer = "p2"
    const atk = put(s, "p2", VANILLA, 1)
    toAttack(s)
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(oppGw.cores === 0, "バースト：相手創界神1つのコアすべてをボイドへ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "SD49-X02"), "この効果発揮後コストを支払わずに召喚")
    const s2 = game("2183-x02t")
    const me = put(s2, "p1", "SD49-X02", 3) // Lv2
    const base = bpGainOf(s2, me)
    toAttack(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId })
    assert(bpGainOf(s2, me) === base + 5000, "アタック時BP+5000")
    me.isRested = true
    fireTrigger(s2, "p1", me, "onBlock")
    assert(me.isRested, "ターンに1回（ブロックでは出ない）")
}

console.log("=== SD51-001/005 オープン・シンボル・制約 ===")
{
    const s = game("2183-51001")
    const me = put(s, "p1", "SD51-001", 1)
    s.players.p1.deck = [VIOLE, CHOSEI4, VANILLA, ...s.players.p1.deck]
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p1.hand.includes(VIOLE) && s.players.p1.hand.includes(CHOSEI4), "ヴィオレ魔ゐと超星コスト4以上を手札へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りは破棄")
    CARD_DB.set("TEST-2183-SIDE", { ...getCard(VIOLE), cardId: "TEST-2183-SIDE", name: "ヴィオレ魔ゐ -魔族side-" })
    for (const id of ["SD51-001", "SD51-005"]) {
        const g = game(`2183-side-${id}`)
        g.players.p1.deck = ["TEST-2183-SIDE", VANILLA, VANILLA, ...g.players.p1.deck]
        fireTrigger(g, "p1", put(g, "p1", id, 1), "onSummon")
        assert(g.players.p1.hand.includes("TEST-2183-SIDE"), `${id}：「ヴィオレ魔ゐ -魔族side-」も手札に加わる`)
    }
    const s2 = game("2183-51005")
    const me2 = put(s2, "p1", "SD51-005", 1)
    s2.players.p1.deck = [VIOLE, CHOSEI4, VANILLA, ...s2.players.p1.deck]
    fireTrigger(s2, "p1", me2, "onSummon")
    assert(s2.players.p1.hand.includes(VIOLE), "005も同じオープン")
    const small = put(s2, "p1", "SD51-001", 1) // 超星コスト3
    toAttack(s2)
    const err = handleAction(s2, "p1", { type: "attack", instanceId: small.instanceId })
    assert(err !== null, "超星コスト3以下はアタックできない")
}

console.log("=== SD51-006 召喚/煌臨時2択・耐性 ===")
{
    const s = game("2183-51006")
    const me = put(s, "p1", "SD51-006", 1)
    const opp = put(s, "p2", VANILLA, 3)
    fireTrigger(s, "p1", me, "onSummon")
    assert(opp.cores === 1, "相手1体のコア2個を相手トラッシュへ")
    const s2 = game("2183-51006b")
    const me2 = put(s2, "p1", "SD51-006", 1)
    const oppGw = putGW(s2, "p2", RED_GW, 3)
    fireTrigger(s2, "p1", me2, "onKourin")
    assert(oppGw.cores === 1, "煌臨時も相手創界神コア2個をボイドへ（対象がいない側は選ばれない）")
}

console.log("=== SD51-010 神託落ち回収・フラッシュ2択 ===")
{
    const mk = (cardId: string, name: string): CardData => ({
        cardId, name, type: "nexus", colors: ["purple"], cost: 2, reduction: [], family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 4, bp: 0 }],
        symbol: ["god"], flash: false, rarity: "X", limited: false, effect: "", effects: [],
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit", family: ["超星"], cost: { min: 3 } }], limit: null },
    } as unknown as CardData)
    CARD_DB.set("TEST-2183-VIOLE", mk("TEST-2183-VIOLE", "ヴィオレ魔ゐ -魔族side-"))
    // 2択（0：リザーブへ／1：創界神のコアを払ってトラッシュへ）
    for (const pick of [0, 1]) {
        const s = game(`2183-51010-${pick}`)
        const gw = putGW(s, "p1", "TEST-2183-VIOLE", 1)
        const opp = put(s, "p2", VANILLA, 3)
        const { reserve, trashCores } = s.players.p2
        toFlash(s)
        s.interactiveTargets = true
        assert(cast(s, "p1", "SD51-010", "flash") === null, "フラッシュ使用")
        for (let g = 0; g < 10 && s.pendingChoice; g++) {
            const ch = s.pendingChoice
            const option = ch.options?.find((o) => (pick === 1 ? o.includes("トラッシュ") : o.includes("リザーブ"))) ?? ch.options?.[0]
            const err = handleAction(s, ch.pid, option !== undefined ? { type: "resolveChoice", option } : { type: "resolveChoice", instanceId: opp.instanceId })
            assert(err === null, `選べる: ${err}`)
        }
        assert(opp.cores === 1, "相手のコア2個を置く")
        assert(gw.cores === 1 - pick, pick === 1 ? "ヴィオレ魔ゐのコア1個を払う" : "払わなければ創界神のコアは残る")
        assert(s.players.p2.trashCores - trashCores === pick * 2 && s.players.p2.reserve - reserve === (1 - pick) * 2, pick === 1 ? "払うとトラッシュへ" : "払わなければリザーブへ")
    }
    const s2 = game("2183-51010b")
    const opp2 = put(s2, "p2", VANILLA, 3)
    const reserveBefore = s2.players.p2.reserve
    toFlash(s2)
    cast(s2, "p1", "SD51-010", "flash")
    assert(opp2.cores === 1 && s2.players.p2.reserve === reserveBefore + 2, "支払いがなければリザーブへ")
    // 自分の創界神ネクサスの《神託》でトラッシュに置かれたこのカードは手札に加えられる
    const s3 = game("2183-51010oracle")
    s3.players.p1.deck = ["SD51-010", VANILLA, VANILLA, ...s3.players.p1.deck]
    s3.players.p1.hand = ["TEST-2183-VIOLE"]
    assert(handleAction(s3, "p1", { type: "setNexus", handIndex: 0 }) === null, "創界神ネクサス配置")
    assert(s3.players.p1.hand.includes("SD51-010"), "《神託》で落ちた SD51-010 を手札に加える")
    assert(!s3.players.p1.trashCards.includes("SD51-010"), "トラッシュには残らない")
    assert(s3.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "対象外の2枚はトラッシュのまま")
    for (const byOracle of [true, false]) {
        const g = game(`2183-51010-oracle-${byOracle}`)
        const src = putGW(g, "p1", RED_GW, 1)
        g.players.p1.trashCards = ["SD51-010"]
        offerMilledSourceToHand(g, "p1", ["SD51-010"], { actorPid: "p1", instance: src, cardId: src.cardId, type: "nexus" }, byOracle, "deck")
        assert(g.players.p1.hand.includes("SD51-010") === byOracle, byOracle ? "《神託》でトラッシュに置かれたら手札に加わる" : "《神託》でない創界神の効果では手札に加わらない")
    }
}

console.log("=== SD49-X02 ブロック時・軽減 / SD51-006 煌臨 ===")
{
    const s = game("2183-x02block")
    const me = put(s, "p1", "SD49-X02", 3) // Lv2
    s.turnPlayer = "p2"
    const atk = put(s, "p2", VANILLA, 1)
    toAttack(s)
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passTo(s, "p2")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    assert(!me.isRested, "ブロック時ターン1回回復")
    const s2 = game("2183-x02red")
    putGW(s2, "p1", RED_GW, 1)
    s2.players.p1.hand = ["SD49-X02"]
    s2.players.p1.reserve = 10
    const err = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `軽減シンボルを他色としても扱い召喚: ${err}`)
    const s3 = game("2183-51006k")
    const host = put(s3, "p1", SEIRYU, 1)
    s3.players.p1.hand = ["SD51-006"]
    s3.players.p1.soulCore = { zone: "reserve" }
    toAttack(s3)
    const aerr = handleAction(s3, "p1", { type: "attack", instanceId: host.instanceId })
    assert(aerr === null, `ホストアタック: ${aerr}`)
    handleAction(s3, "p2", { type: "pass" })
    const kerr = handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kerr === null, `星竜コスト3以上に煌臨: ${kerr}`)
    assert(host.cardId === "SD51-006", "重なった")
}

console.log("すべてのチェックに合格しました 🎉（part2183）")
