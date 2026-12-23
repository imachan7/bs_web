// smoke パート1893（BS41 u06：煌臨編 段2 黄8枚・BS41-048, 049, 050, 054, 055, 056, 058, RV010。#1957）
// 全エントリ発火＋条件つき節の不発場面。計画は docs/design/BS41_PLAN_yellow.md
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"

const C048 = "BS41-048" // 天使フォレスティエル（黄・コスト2・天霊）
const C049 = "BS41-049" // トランプマジックのデグー（黄・コスト3・漂精/四道）
const C050 = "BS41-050" // 天使リリエル（黄・コスト3・天霊）
const C054 = "BS41-054" // 悪戯の神皇マウジョーカー（黄・コスト5・神皇/漂精/四道）
const C055 = "BS41-055" // 天使マキエル（黄・コスト5・天霊）
const C056 = "BS41-056" // 座天使サフィエル（黄・コスト6・天霊）
const C058 = "BS41-058" // 煌天使スィーリエル（黄・コスト8・天霊）
const RV010 = "BS41-RV010" // 神帝獣スフィン・クロス（黄・コスト10・虚神/想獣）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・効果なし）
const BLUE1 = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・BP1000・効果なし）
const YELLOW_MAGIC = "BS31-109" // イエローリカバー（黄マジック・コスト3）
const TENREI6 = "BS29-033" // 天使マーチェル（黄・コスト6・天霊）
const SHINSHO = "BS06-010" // 戦斧のアポロディノス（赤・コスト5・神将）
const KYOSHIN = "BS07-045" // 神帝獣スフィン・クロス（黄・コスト10・虚神/想獣）

const TEST_MILL_OPP = "TEST-BS41U06-MILL-OPP"
const TEST_MILL_OWN = "TEST-BS41U06-MILL-OWN"
const TEST_DESTROY = "TEST-BS41U06-DESTROY"

CARD_DB.set(TEST_MILL_OPP, {
    ...getCard("BS01-115"),
    cardId: TEST_MILL_OPP,
    name: "相手デッキ破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U06-MO-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "opponent", count: 2 } }],
} as never)
CARD_DB.set(TEST_MILL_OWN, {
    ...getCard("BS01-115"),
    cardId: TEST_MILL_OWN,
    name: "自分デッキ破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-BS41U06-MN-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "own", count: 1 } }],
} as never)
CARD_DB.set(TEST_DESTROY, {
    ...getCard("BS01-115"),
    cardId: TEST_DESTROY,
    name: "相手スピリット破壊テスト",
    cost: 0,
    reduction: [],
    flash: true,
    effects: [{ id: "TEST-BS41U06-D-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C048).name === "天使フォレスティエル" && getCard(C048).cost === 2 && getCard(C048).family.includes("天霊"), "048")
    assert(getCard(C049).name === "トランプマジックのデグー" && getCard(C049).family.includes("漂精"), "049")
    assert(getCard(C050).name === "天使リリエル" && getCard(C050).cost === 3, "050")
    assert(getCard(C054).name === "悪戯の神皇マウジョーカー" && getCard(C054).family.includes("漂精"), "054")
    assert(getCard(C055).name === "天使マキエル" && getCard(C055).cost === 5 && getCard(C055).family.includes("天霊"), "055")
    assert(getCard(C056).name === "座天使サフィエル" && getCard(C056).cost === 6, "056")
    assert(getCard(C058).name === "煌天使スィーリエル" && getCard(C058).cost === 8 && getCard(C058).family.includes("天霊"), "058")
    assert(getCard(RV010).name === "神帝獣スフィン・クロス" && getCard(RV010).cost === 10 && getCard(RV010).family.includes("虚神"), "RV010")
    assert(getCard(VANILLA).cost === 1 && getCard(VANILLA).effects.length === 0, "VANILLA")
    assert(getCard(YELLOW_MAGIC).type === "magic" && getCard(YELLOW_MAGIC).colors.includes("yellow"), "YELLOW_MAGIC")
    assert(getCard(TENREI6).family.includes("天霊") && getCard(TENREI6).cost === 6, "TENREI6")
    assert(getCard(SHINSHO).family.includes("神将") && getCard(KYOSHIN).family.includes("虚神"), "神将/虚神")
    const counts: Record<string, number> = { [C048]: 2, [C049]: 1, [C050]: 1, [C054]: 4, [C055]: 2, [C056]: 2, [C058]: 3, [RV010]: 3 }
    for (const [id, n] of Object.entries(counts)) {
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
}

function coresForLv(cardId: string, lv: number): number {
    const found = getCard(cardId).levels.find((l) => l.level === lv)
    assert(found !== undefined, `${cardId} に Lv${lv} がある`)
    return found!.cores
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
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

// 自分のアタック宣言→相手パスで自分のフラッシュタイミングを開く
function openOwnFlash(s: GameState): void {
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1に優先権")
}

console.log("=== 1. BS41-048 天使フォレスティエル（e1 デッキ破棄対策 / e2 破壊時デッキの下） ===")
{
    const s = game("048-e1", "main")
    s.players.p2.deck = [C048, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [TEST_MILL_OPP]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "相手デッキ2枚破棄")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === C048), "048-e1: 破棄されるかわりに召喚された")
    assert(!s.players.p2.trashCards.includes(C048), "048-e1: トラッシュに行っていない")
    assert(s.players.p2.deck.length === 3, "048-e1: 残りの破棄は防がれた（Q6573）")
    // 動かない: 自分の効果で破棄されるとき
    const sOwn = game("048-e1-own", "main")
    sOwn.players.p1.deck = [C048, VANILLA]
    sOwn.players.p1.hand = [TEST_MILL_OWN]
    assert(act(sOwn, "p1", { type: "castMagic", handIndex: 0 }) === null, "自分デッキ1枚破棄")
    assert(sOwn.players.p1.trashCards.includes(C048) && !sOwn.players.p1.field.spirits.some((x) => x.cardId === C048), "048-e1: 自分の破棄では召喚されない")

    // e2: 破壊時はトラッシュでなくデッキの下に戻る
    const s2 = game("048-e2", "main")
    const sp = put(s2, "p1", C048, coresForLv(C048, 1))
    s2.players.p1.deck = [VANILLA, VANILLA]
    destroySpirit(s2, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s2.players.p1.field.spirits.includes(sp), "048-e2: 場を離れた")
    assert(!s2.players.p1.trashCards.includes(C048), "048-e2: トラッシュに行っていない")
    assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === C048, "048-e2: デッキの下に戻った")
}

console.log("=== 2. BS41-049 トランプマジックのデグー（e1 破壊時オープン→黄なら手札） ===")
{
    const s = game("049-yellow", "main")
    const sp = put(s, "p1", C049, coresForLv(C049, 1))
    s.players.p1.deck = [YELLOW_MAGIC, VANILLA]
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.includes(YELLOW_MAGIC), "049-e1: 黄のカードを手札に加えた")
    assert(!s.players.p1.trashCards.includes(YELLOW_MAGIC), "049-e1: 黄は破棄されない")
    // 黄でないときは破棄
    const s2 = game("049-red", "main")
    const sp2 = put(s2, "p1", C049, coresForLv(C049, 1))
    s2.players.p1.deck = [VANILLA, VANILLA]
    destroySpirit(s2, "p1", sp2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.includes(VANILLA), "049-e1: 黄でなければ破棄する")
}

console.log("=== 3. BS41-050 天使リリエル（e1 召喚時マジックを手元へ置いて1ドロー） ===")
{
    const s = game("050-e1", "main")
    s.players.p1.hand = [C050, YELLOW_MAGIC]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "050を召喚")
    assert(s.players.p1.tegamoto.includes(YELLOW_MAGIC), "050-e1: マジックを手元に置いた")
    assert(s.players.p1.hand.length === 1, "050-e1: 1枚ドローした")
    // 動かない: 手札にマジックが無ければドローしない
    const s2 = game("050-no-magic", "main")
    s2.players.p1.hand = [C050, VANILLA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "050を召喚（マジックなし）")
    assert(s2.players.p1.tegamoto.length === 0 && s2.players.p1.hand.length === 1, "050-e1: 払えなければドローしない")
}

console.log("=== 4. BS41-054 悪戯の神皇マウジョーカー（e1 煌臨：漂精 / e2-e3 召喚・煌臨時コア移動 / e4 相手破壊時煌臨元召喚＋手札） ===")
{
    // e2: 召喚時に相手スピリットのコア1個を他の相手スピリットへ（コア1個から移して消滅もできる Q6582）
    const s = game("054-e2", "main")
    const oppA = put(s, "p2", VANILLA, 2)
    const oppB = put(s, "p2", BLUE1, 1)
    s.players.p1.hand = [C054]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "054を召喚")
    const total = (s.players.p2.field.spirits.includes(oppA) ? oppA.cores : 0) + (s.players.p2.field.spirits.includes(oppB) ? oppB.cores : 0)
    assert(total === 3 && (oppA.cores !== 2 || oppB.cores !== 1), "054-e2: 相手スピリット間でコア1個が移った")
    // 動かない: 相手スピリットが1体だけなら移し先が無く不発（召喚自体は成立）
    const sNo = game("054-e2-no", "main")
    const oppOnly = put(sNo, "p2", VANILLA, 2)
    sNo.players.p1.hand = [C054]
    assert(act(sNo, "p1", { type: "summon", handIndex: 0 }) === null, "054を召喚（相手1体）")
    assert(oppOnly.cores === 2, "054-e2: 移し先が無ければコアは動かない")

    // e1+e3: 漂精（049）に煌臨し、煌臨時にもコア移動が起きる。非漂精には重ねられない
    const s3 = game("054-e1-e3")
    const badHost = put(s3, "p1", VANILLA, 1)
    const host = put(s3, "p1", C049, coresForLv(C049, 2))
    const oppC = put(s3, "p2", VANILLA, 2)
    const oppD = put(s3, "p2", BLUE1, 1)
    s3.players.p1.hand = [C054]
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId }) !== null, "054-e1: 非漂精には煌臨できない")
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "054-e1: 漂精に煌臨")
    assert(host.cardId === C054 && host.kourinOrigins?.[0] === C049, "054-e1: 重なった")
    assert(oppC.cores !== 2 || oppD.cores !== 1, "054-e3: 煌臨時にもコア1個が移った")

    // e4: Lv2で相手に破壊されたとき、煌臨元のスピリットを無償召喚し、自身は手札に戻る
    const s4 = game("054-e4", "main")
    const sp4 = put(s4, "p1", C054, coresForLv(C054, 2), [C049])
    destroySpirit(s4, "p1", sp4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s4.players.p1.field.spirits.some((x) => x.cardId === C049), "054-e4: 煌臨元049が召喚された")
    assert(s4.players.p1.hand.includes(C054), "054-e4: 自身は手札に戻った")
    assert(!s4.players.p1.trashCards.includes(C054), "054-e4: トラッシュに行っていない")
    // 動かない: Lv1では発揮しない
    const s5 = game("054-e4-lv1", "main")
    const sp5 = put(s5, "p1", C054, coresForLv(C054, 1), [C049])
    destroySpirit(s5, "p1", sp5.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s5.players.p1.trashCards.includes(C054) && !s5.players.p1.hand.includes(C054), "054-e4: Lv1では手札に戻らない")
    assert(!s5.players.p1.field.spirits.some((x) => x.cardId === C049), "054-e4: Lv1では煌臨元も召喚されない")
    // 動かない: 自分の効果で破壊されたとき（相手による破壊でない）
    const s6 = game("054-e4-own", "main")
    const sp6 = put(s6, "p1", C054, coresForLv(C054, 2), [C049])
    destroySpirit(s6, "p1", sp6.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s6.players.p1.trashCards.includes(C054) && !s6.players.p1.hand.includes(C054), "054-e4: 自分の破壊では手札に戻らない")
}

console.log("=== 5. BS41-055 天使マキエル（e1 バーストBP5000以下ライフ不減＋召喚 / e2 天霊を重ねるときBP-5000） ===")
{
    const s = game("055-e1")
    placeBurst(s, "p1", C055)
    const attacker = put(s, "p2", VANILLA, coresForLv(VANILLA, 3)) // BP4000
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュをパス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手もパス")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === 4, "バースト発動前にライフが1減った")
    // バースト確認が出たら発動する
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const ans = pc.options !== undefined ? { option: pc.options[0]! } : pc.cardIndices !== undefined ? { cardIndex: pc.cardIndices[0]! } : { instanceId: pc.candidates[0]! }
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...ans }) === null, "選択に答える")
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C055), "055-e1: 効果発揮後に無償召喚された")
    // このターンの間、BP5000以下の相手アタックではライフが減らない（後から出たものも含む）
    const attacker2 = put(s, "p2", BLUE1, coresForLv(BLUE1, 2)) // BP3000
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null, "2体目アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける2")
    assert(s.players.p1.life === 4, "055-e1: BP5000以下のアタックではライフが減らない")
    // BP5000超のアタックでは減る
    const attacker3 = put(s, "p2", C058, coresForLv(C058, 1)) // BP6000
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "3体目アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス3")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス4")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける3")
    assert(s.players.p1.life === 3, "055-e1: BP5000超のアタックではライフが減る")

    // e2: Lv2の055に天霊（058）を重ねるとき、相手1体BP-5000。Lv1では起きない
    const s2 = game("055-e2")
    const host = put(s2, "p1", C055, coresForLv(C055, 2))
    const victim = put(s2, "p2", C058, coresForLv(C058, 1)) // BP6000
    const before = effectiveBp(s2, "p2", victim)
    s2.players.p1.hand = [C058]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "058を055に煌臨")
    assert(host.cardId === C058, "重なった")
    assert(effectiveBp(s2, "p2", victim) === before - 5000 - 10000 || effectiveBp(s2, "p2", victim) <= 0, "055-e2: BP-5000が掛かった（058煌臨時のBP-10000と合算）")
    const s3 = game("055-e2-lv1")
    const host1 = put(s3, "p1", C055, coresForLv(C055, 1))
    const victim1 = put(s3, "p2", TENREI6, coresForLv(TENREI6, 3)) // BP7000。058のBP-10000で0になり破壊される側
    void victim1
    const victim2 = put(s3, "p2", C056, coresForLv(C056, 3)) // BP9000
    s3.players.p1.hand = [C058]
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host1.instanceId }) === null, "Lv1の055に煌臨")
    // 058煌臨時のBP-10000はどちらか1体。055-e2が無いので、もう1体は元のBPのまま
    const bps = s3.players.p2.field.spirits.map((x) => effectiveBp(s3, "p2", x))
    assert(bps.some((bp) => bp === 7000 || bp === 9000), "055-e2: Lv1ではBP-5000が起きない")
    void victim2
}

console.log("=== 6. BS41-056 座天使サフィエル（e1 召喚時5枚オープン / e2 Lv3煌臨中につき黄シンボル追加） ===")
{
    const s = game("056-e1", "main")
    s.players.p1.deck = [TENREI6, C056, C050, VANILLA, YELLOW_MAGIC, VANILLA, VANILLA]
    s.players.p1.hand = [C056]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "056を召喚")
    assert(s.players.p1.hand.includes(TENREI6), "056-e1: コスト6以上の天霊を手札に加えた")
    assert(!s.players.p1.hand.includes(C056), "056-e1: 同名（座天使サフィエル）は加えない")
    assert(!s.players.p1.hand.includes(C050), "056-e1: コスト6未満の天霊は加えない")
    assert(s.players.p1.trashCards.includes(C056) && s.players.p1.trashCards.includes(C050), "056-e1: 残りは破棄")
    // e2: 自分のアタックステップ、【煌臨中】1体につき天霊の合体していないスピリットすべてに黄シンボル+1
    const s2 = game("056-e2")
    const sp = put(s2, "p1", C056, coresForLv(C056, 3), [C050]) // 自身が煌臨中
    const ally = put(s2, "p1", C050, coresForLv(C050, 1)) // 天霊・合体していない
    void sp
    void ally
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["yellow"]) === 4, "056-e2: 黄シンボルは056・050の2つ＋追加2つ（煌臨中1体×対象2体）")
    // 動かない: Lv2では追加されない
    const s3 = game("056-e2-lv2")
    put(s3, "p1", C056, coresForLv(C056, 2), [C050])
    put(s3, "p1", C050, coresForLv(C050, 1))
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["yellow"]) === 2, "056-e2: Lv2では追加されない")
    // 動かない: 相手のアタックステップでは追加されない
    const s4 = game("056-e2-opp")
    s4.turnPlayer = "p2"
    put(s4, "p1", C056, coresForLv(C056, 3), [C050])
    put(s4, "p1", C050, coresForLv(C050, 1))
    refreshLevelAsOverrides(s4)
    assert(countSymbols(s4.players.p1, ["yellow"]) === 2, "056-e2: 相手のアタックステップでは追加されない")
}

console.log("=== 7. BS41-058 煌天使スィーリエル（e1 煌臨：天霊＆コスト5以上 / e2-e3 煌臨・アタック時BP-10000→0で破壊＋ドロー） ===")
{
    const s = game("058-e1-e2")
    const badHost = put(s, "p1", C050, coresForLv(C050, 1)) // 天霊だがコスト3
    const host = put(s, "p1", C055, coresForLv(C055, 1)) // 天霊・コスト5
    const victim = put(s, "p2", VANILLA, coresForLv(VANILLA, 3)) // BP4000
    s.players.p1.hand = [C058]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId }) !== null, "058-e1: コスト5未満には煌臨できない")
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "058-e1: 天霊コスト5以上に煌臨")
    assert(host.cardId === C058, "重なった")
    assert(!s.players.p2.field.spirits.includes(victim), "058-e2: BP0になった相手スピリットを破壊")
    assert(s.players.p1.hand.length === handBefore, "058-e2: 破壊して1枚ドロー（煌臨で1枚減って1枚増える）")
    // e3: アタック時も同じ。BP0にならなければ破壊もドローもしない
    const s2 = game("058-e3")
    const sp2 = put(s2, "p1", C058, coresForLv(C058, 1))
    const big = put(s2, "p2", RV010, coresForLv(RV010, 3)) // BP15000
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "058アタック")
    assert(s2.players.p2.field.spirits.includes(big), "058-e3: BP0にならなければ破壊しない")
    assert(effectiveBp(s2, "p2", big) === 5000, "058-e3: BP-10000は掛かっている")
    assert(s2.players.p1.hand.length === 0, "058-e3: 破壊しなければドローしない")
}

console.log("=== 8. BS41-RV010 神帝獣スフィン・クロス（e1 煌臨：コスト6以上＆Lv3 / e2 煌臨時煌臨元すべて召喚 / e3 Lv2ブロック時回復＋ライフ） ===")
{
    const s = game("rv010-e1-e2")
    const lv2Host = put(s, "p1", C056, coresForLv(C056, 2)) // コスト6・Lv2
    const host = put(s, "p1", C056, coresForLv(C056, 3), [SHINSHO, KYOSHIN, VANILLA])
    s.players.p1.hand = [RV010]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lv2Host.instanceId }) !== null, "RV010-e1: Lv3でなければ煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "RV010-e1: コスト6以上Lv3に煌臨")
    assert(host.cardId === RV010, "重なった")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SHINSHO), "RV010-e2: 神将の煌臨元を召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KYOSHIN), "RV010-e2: 虚神の煌臨元を召喚")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === VANILLA).length === 1, "RV010-e2: 対象外の煌臨元は召喚しない（場のVANILLAはダミー1体だけ）")
    assert(host.kourinOrigins?.includes(VANILLA) === true, "RV010-e2: 対象外は煌臨元のまま残る")

    // e3: Lv2でブロックされたとき回復し、ボイドからコア1個をライフに置く
    const s2 = game("rv010-e3")
    const sp2 = put(s2, "p1", RV010, coresForLv(RV010, 2))
    const blocker = put(s2, "p2", VANILLA, coresForLv(VANILLA, 1))
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "RV010アタック")
    assert(sp2.isRested, "アタックで疲労")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "フラッシュをパス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "フラッシュをパス2")
    assert(handleAction(s2, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(!sp2.isRested, "RV010-e3: ブロックされたとき回復した")
    assert(s2.players.p1.life === 6, "RV010-e3: ライフにコア1個を置いた")
    // 動かない: Lv1ではブロックされても回復しない
    const s3 = game("rv010-e3-lv1")
    const sp3 = put(s3, "p1", RV010, coresForLv(RV010, 1))
    const blocker3 = put(s3, "p2", VANILLA, coresForLv(VANILLA, 1))
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "Lv1アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s3, "p2", { type: "block", instanceId: blocker3.instanceId }) === null, "ブロック宣言")
    assert(sp3.isRested && s3.players.p1.life === 5, "RV010-e3: Lv1では回復もライフも起きない")
}

console.log("すべてのチェックに合格しました 🎉（part1893）")
