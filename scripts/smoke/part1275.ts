// smoke パート1275（BS28 u06：F11 【超装甲：可変】・armorEffectiveGrant の【超装甲】写し・
// F12 return to:"deckBottom" の budget・ownNexusIndestructible の selfOnly/alsoBounce。issue #847）
// 新しく足した部品だけを、動く場面と動かない場面で確認する
import { act, assert, createGame, createInstance, destroyNexus, fireSummonTrigger, getCard, placeBurst, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { hasSuperArmorAgainst } from "../../shared/rules"

const NORN = "BS28-031" // 運命合神ノルン（白スピリット・コスト4。Lv2･Lv3：運命姫神の【超装甲】をすべて与える）
const URUZ = "BS27-031" // 運命姫神ウルズ（Lv2･Lv3【超装甲：黄/青】）
const LOKI = "BS28-X02" // 魔星機神ロキ（白スピリット・コスト7。バースト＋Lv2･Lv3【超装甲：可変】）
const CASTLE = "BS28-068" // そびえる甲天城（緑ネクサス。Lv2：四甲天がいる間、相手の効果で破壊されず手札に戻らない）
const DAIKOKU = "BS28-025" // 四甲天ダイコク（名前に「四甲天」と入っているスピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const REDBRAVE = "SD26-009" // 火槍アルタイル（赤ブレイヴ・コスト2）
const PANDA = "BS21-063" // ぐるみパンダ（黄ブレイヴ・コスト4）
const DESTROY_MAGIC = "TEST-U06-DESTROY" // テスト用マジック：相手のスピリット1体を破壊する
const NEXUS_BOUNCE_MAGIC = "TEST-U06-NEXUS-BOUNCE" // テスト用マジック：相手のネクサス1つを手札に戻す
const HAND_BUDGET_SPIRIT = "TEST-U06-HAND-BUDGET" // テスト用スピリット：『召喚時』コスト合計4まで相手のスピリットを手札に戻す
const PLAIN_NEXUS = "TEST-U06-PLAIN-NEXUS" // テスト用ネクサス：効果なし
const C0 = "TEST-U06-C0" // テスト用バニラ：コスト0
const C3 = "TEST-U06-C3" // テスト用バニラ：コスト3
const C4 = "TEST-U06-C4" // テスト用バニラ：コスト4
const C5 = "TEST-U06-C5" // テスト用バニラ：コスト5

CARD_DB.set(DESTROY_MAGIC, {
    ...getCard("BS01-115"),
    cardId: DESTROY_MAGIC,
    name: "破壊テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-U06-DESTROY-e1", kind: "magic", timing: "main", action: { type: "destroy", count: 1 } }],
} as never)
CARD_DB.set(NEXUS_BOUNCE_MAGIC, {
    ...getCard("BS01-115"),
    cardId: NEXUS_BOUNCE_MAGIC,
    name: "ネクサス戻しテスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-U06-NEXUS-BOUNCE-e1", kind: "magic", timing: "main", action: { type: "return", to: "hand", count: 1, nexus: "only" } }],
} as never)
CARD_DB.set(HAND_BUDGET_SPIRIT, {
    ...getCard(VANILLA),
    cardId: HAND_BUDGET_SPIRIT,
    name: "手札予算テスト",
    colors: ["white"],
    cost: 1,
    reduction: ["white"],
    effects: [{ id: "TEST-U06-HAND-BUDGET-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], action: { type: "return", to: "hand", count: 1, budget: { by: "cost", amount: 4 } } }],
} as never)
CARD_DB.set(PLAIN_NEXUS, {
    ...getCard(CASTLE),
    cardId: PLAIN_NEXUS,
    name: "無効果ネクサステスト",
    effects: [],
} as never)
for (const [id, cost] of [[C0, 0], [C3, 3], [C4, 4], [C5, 5]] as const) {
    CARD_DB.set(id, {
        ...getCard(VANILLA),
        cardId: id,
        name: `コスト${cost}バニラ`,
        cost,
        reduction: [],
        effects: [],
    } as never)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NORN).name === "運命合神ノルン" && getCard(NORN).type === "spirit", "NORN")
    assert(getCard(LOKI).name === "魔星機神ロキ" && getCard(LOKI).type === "spirit", "LOKI")
    assert(getCard(CASTLE).name === "そびえる甲天城" && getCard(CASTLE).type === "nexus", "CASTLE")
    const n2 = getCard(NORN).effects.find((e) => e.id === "BS28-031-e2")
    assert(n2 !== undefined && n2.kind === "armorEffectiveGrant" && n2.armorKind === "superArmor" && n2.target === "self", "031-2 は armorEffectiveGrant（superArmor・self）")
    const x2 = getCard(LOKI).effects.find((e) => e.id === "BS28-X02-e2")
    assert(x2 !== undefined && x2.kind === "keyword" && x2.keyword === "superArmor" && x2.colorsFrom === "selfColors", "X02-2 は【超装甲：可変】")
    const c2 = getCard(CASTLE).effects.find((e) => e.id === "BS28-068-e2")
    assert(c2 !== undefined && c2.kind === "globalConstraint" && c2.constraint.type === "ownNexusIndestructible" && c2.constraint.selfOnly === true && c2.constraint.alsoBounce === true, "068-2 は ownNexusIndestructible（selfOnly・alsoBounce）")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
// 合体スピリット：ホストにブレイヴを合体させる
function putCombined(s: GameState, pid: PlayerId, hostId: string, hostCores: number, braveId: string) {
    const h = createInstance(hostId, s.turn - 1, hostCores)
    s.players[pid].field.spirits.push(h)
    const brave = createInstance(braveId, s.turn - 1, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    h.braveRefs = [{ slot: "single", instanceId: brave.instanceId } as never]
    refreshLevelAsOverrides(s)
    return h
}

console.log("=== F11-1 BS28-X02-2：Lv2 のロキは自分の色（白）の相手の効果を受けない ===")
{
    const s = game("f11-1")
    const loki = put(s, "p1", LOKI, 3) // Lv2
    assert(hasSuperArmorAgainst(s, loki, ["white"]) === true, "白の効果を受けない")
    assert(hasSuperArmorAgainst(s, loki, ["red"]) === false, "赤の効果は受ける")
    assert(hasSuperArmorAgainst(s, loki, ["blue"]) === false, "青の効果は受ける")
}

console.log("=== F11-2 BS28-X02-2：赤のブレイヴと合体すると赤の効果も受けなくなる（Q5098） ===")
{
    const s = game("f11-2")
    const loki = putCombined(s, "p1", LOKI, 3, REDBRAVE) // Lv2＋赤ブレイヴ
    assert(hasSuperArmorAgainst(s, loki, ["white"]) === true, "白の効果を受けない")
    assert(hasSuperArmorAgainst(s, loki, ["red"]) === true, "合体で得た赤の効果も受けない")
    assert(hasSuperArmorAgainst(s, loki, ["blue"]) === false, "青の効果は受ける")
}

console.log("=== F11-3 BS28-X02-2：Lv1 では【超装甲：可変】は無い ===")
{
    const s = game("f11-3")
    const loki = put(s, "p1", LOKI, 1) // Lv1
    assert(hasSuperArmorAgainst(s, loki, ["white"]) === false, "Lv1 では白の効果を受ける")
}

console.log("=== F11-4 BS28-031-2：Lv2 のノルンは、Lv2 の運命姫神ウルズが持つ【超装甲：黄/青】を得る ===")
{
    const s = game("f11-4")
    const norn = put(s, "p1", NORN, 2) // Lv2
    put(s, "p1", URUZ, 3) // Lv2【超装甲：黄/青】
    assert(hasSuperArmorAgainst(s, norn, ["yellow"]) === true, "黄の効果を受けない")
    assert(hasSuperArmorAgainst(s, norn, ["blue"]) === true, "青の効果を受けない")
    assert(hasSuperArmorAgainst(s, norn, ["red"]) === false, "ウルズの持たない赤の効果は受ける")
    assert(hasSuperArmorAgainst(s, norn, ["white"]) === false, "白の効果は受ける")
}

console.log("=== F11-5 BS28-031-2：ノルンが Lv1 では与えられない ===")
{
    const s = game("f11-5")
    const norn = put(s, "p1", NORN, 1) // Lv1
    put(s, "p1", URUZ, 3)
    assert(hasSuperArmorAgainst(s, norn, ["yellow"]) === false, "Lv1 では黄の効果を受ける")
}

console.log("=== F11-6 BS28-031-2：ウルズが Lv1 で【超装甲】を持たないときは与えられない ===")
{
    const s = game("f11-6")
    const norn = put(s, "p1", NORN, 2) // Lv2
    put(s, "p1", URUZ, 1) // Lv1（【超装甲】は Lv2 から）
    assert(hasSuperArmorAgainst(s, norn, ["yellow"]) === false, "写し元が持っていないので与えられない")
}

console.log("=== F11-7 BS28-031-2：名前に「運命姫神」と入らないスピリットの【超装甲】は与えられない ===")
{
    const s = game("f11-7")
    const norn = put(s, "p1", NORN, 2) // Lv2
    put(s, "p1", LOKI, 3) // Lv2 で【超装甲：白】を持つが、運命姫神ではない
    assert(hasSuperArmorAgainst(s, norn, ["white"]) === false, "白の効果を受ける")
}

console.log("=== F11-8 BS26-058：【超装甲】を持つブレイヴと合体したスピリットは、その色の効果を受けない ===")
{
    const s = game("f11-8")
    const host = putCombined(s, "p1", VANILLA, 1, "BS26-058") // 盾星鎧シールドタンク【超装甲：緑/白】（whileCombined）
    assert(hasSuperArmorAgainst(s, host, ["green"]) === true, "緑の効果を受けない")
    assert(hasSuperArmorAgainst(s, host, ["white"]) === true, "白の効果を受けない")
    assert(hasSuperArmorAgainst(s, host, ["red"]) === false, "赤の効果は受ける")
}

console.log("=== F11-9 BS26-058：合体していないブレイヴの【超装甲】は移らない ===")
{
    const s = game("f11-9")
    const host = put(s, "p1", VANILLA, 1)
    put(s, "p1", "BS26-058", 1) // スピリット状態のブレイヴ（合体していない）
    assert(hasSuperArmorAgainst(s, host, ["green"]) === false, "緑の効果を受ける")
}

console.log("=== F12-1 BS28-X02-1：ライフ3で、コスト合計8まで（0・5・3）を好きな順番でデッキの下に戻し、このスピリットを召喚する（Q5099） ===")
{
    const s = game("f12-1")
    placeBurst(s, "p2", LOKI)
    s.players.p2.life = 3
    put(s, "p2", VANILLA, 1) // 破壊される自分のスピリット
    put(s, "p1", C0, 1)
    put(s, "p1", C3, 1)
    put(s, "p1", C3, 1)
    put(s, "p1", C5, 1)
    s.players.p1.hand = [DESTROY_MAGIC]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破壊マジックを使用する")
    assert(s.players.p1.field.spirits.length === 1, "コスト3のスピリット1体だけが場に残る")
    assert(s.players.p1.field.spirits[0]?.cardId === C3, "残るのはコスト3")
    assert(s.players.p1.deck.slice(-3).join(",") === [C5, C3, C0].join(","), "選んだ順（5→3→0）でデッキの下に積まれる")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === LOKI), "ロキがバーストから召喚される")
    assert(s.players.p2.burst === null, "バースト枠は空")
}

console.log("=== F12-2 BS28-X02-1：ライフ4以上では効果が発揮せず、このスピリットも召喚できない（Q5096） ===")
{
    const s = game("f12-2")
    placeBurst(s, "p2", LOKI)
    s.players.p2.life = 4
    put(s, "p2", VANILLA, 1)
    put(s, "p1", C3, 1)
    s.players.p1.hand = [DESTROY_MAGIC]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破壊マジックを使用する")
    assert(s.players.p1.field.spirits.length === 1, "相手のスピリットは戻らない")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === LOKI), "ロキは召喚されない")
    assert(s.players.p2.trashCards.includes(LOKI), "発動したバーストはトラッシュへ")
}

console.log("=== F12-3 BS28-X02-1：合体スピリットはブレイヴ込みのコストで数えるため、予算8を超えて選べない ===")
{
    const s = game("f12-3")
    placeBurst(s, "p2", LOKI)
    s.players.p2.life = 3
    put(s, "p2", VANILLA, 1)
    const host = putCombined(s, "p1", C5, 1, PANDA) // コスト5＋ブレイヴ4＝9
    put(s, "p1", C3, 1)
    s.players.p1.hand = [DESTROY_MAGIC]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破壊マジックを使用する")
    assert(s.players.p1.field.spirits.includes(host), "合体スピリット（合計9）は戻らない")
    assert(s.players.p1.deck.at(-1) === C3, "コスト3のスピリットだけがデッキの下に戻る")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === LOKI), "ロキがバーストから召喚される")
}

console.log("=== F12-4 手札版 budget の重みも instBaseCost に揃えた：合体スピリットはブレイヴ込みで予算を超えて選べない ===")
{
    const s = game("f12-4")
    const host = putCombined(s, "p1", C3, 1, REDBRAVE) // コスト3＋ブレイヴ2＝5（予算4を超える）
    const src = put(s, "p2", HAND_BUDGET_SPIRIT, 1)
    fireSummonTrigger(s, "p2", src)
    assert(s.players.p1.field.spirits.includes(host), "合体スピリット（合計5）は手札に戻らない")
    assert(!s.players.p1.hand.includes(C3), "手札には戻らない")
}

console.log("=== F12-4b 手札版 budget：単体のコスト4は予算4で戻る（対照） ===")
{
    const s = game("f12-4b")
    put(s, "p1", C4, 1)
    const src = put(s, "p2", HAND_BUDGET_SPIRIT, 1)
    fireSummonTrigger(s, "p2", src)
    assert(s.players.p1.hand.includes(C4), "コスト4のスピリットは手札に戻る")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === C4), "コスト4のスピリットは場にない")
}

console.log("=== F12-5 BS28-068-2：Lv2 で四甲天のスピリットがいる間、このネクサスは相手の効果で破壊されない ===")
{
    const s = game("f12-5")
    const castle = putNexus(s, "p1", CASTLE, 2) // Lv2
    put(s, "p1", DAIKOKU, 1)
    const destroyed = destroyNexus(s, "p1", castle.instanceId, { sourcePid: "p2", sourceType: "magic" })
    assert(destroyed === false, "破壊されない")
    assert(s.players.p1.field.nexuses.includes(castle), "ネクサスは場に残る")
}

console.log("=== F12-6 BS28-068-2：相手の効果で手札に戻らない ===")
{
    const s = game("f12-6")
    putNexus(s, "p1", CASTLE, 2) // Lv2
    put(s, "p1", DAIKOKU, 1)
    s.players.p2.hand = [NEXUS_BOUNCE_MAGIC]
    s.turnPlayer = "p2"
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "ネクサス戻しマジックを使用する")
    assert(s.players.p1.field.nexuses.some((x) => x.cardId === CASTLE), "ネクサスは場に残る")
    assert(!s.players.p1.hand.includes(CASTLE), "手札には戻らない")
}

console.log("=== F12-7 BS28-068-2：四甲天のスピリットがいなければ、相手の効果で破壊される ===")
{
    const s = game("f12-7")
    const castle = putNexus(s, "p1", CASTLE, 2) // Lv2 だが四甲天なし
    const destroyed = destroyNexus(s, "p1", castle.instanceId, { sourcePid: "p2", sourceType: "magic" })
    assert(destroyed === true, "破壊される")
    assert(!s.players.p1.field.nexuses.includes(castle), "ネクサスは場にない")
}

console.log("=== F12-8 BS28-068-2：Lv1 では守られない ===")
{
    const s = game("f12-8")
    const castle = putNexus(s, "p1", CASTLE, 0) // Lv1
    put(s, "p1", DAIKOKU, 1)
    const destroyed = destroyNexus(s, "p1", castle.instanceId, { sourcePid: "p2", sourceType: "magic" })
    assert(destroyed === true, "Lv1 では破壊される")
}

console.log("=== F12-9 BS28-068-2：selfOnly なので、ほかのネクサスは守られない ===")
{
    const s = game("f12-9")
    putNexus(s, "p1", CASTLE, 2) // Lv2
    const other = putNexus(s, "p1", PLAIN_NEXUS, 0)
    put(s, "p1", DAIKOKU, 1)
    const destroyed = destroyNexus(s, "p1", other.instanceId, { sourcePid: "p2", sourceType: "magic" })
    assert(destroyed === true, "ほかのネクサスは破壊される")
    assert(s.players.p1.field.nexuses.some((x) => x.cardId === CASTLE), "甲天城は場に残る")
}

console.log("=== F12-10 BS28-068-2：四甲天のスピリットがいなければ、相手の効果で手札に戻る ===")
{
    const s = game("f12-10")
    putNexus(s, "p1", CASTLE, 2) // Lv2 だが四甲天なし
    s.players.p2.hand = [NEXUS_BOUNCE_MAGIC]
    s.turnPlayer = "p2"
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "ネクサス戻しマジックを使用する")
    assert(!s.players.p1.field.nexuses.some((x) => x.cardId === CASTLE), "ネクサスは場にない")
    assert(s.players.p1.hand.includes(CASTLE), "手札に戻る")
}
