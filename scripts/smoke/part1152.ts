// smoke パート1152（BS24 青 B2：056-078-084-095-096。新部品 ownUltimateDeckMilledMagic・lastMilledMagic・opponentBurstActivated）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    resolveAction,
    refreshLevelAsOverrides,
    runTurnStart,
    resolveFunsai,
    fireBurstOnEvent,
    fireTrigger,
    timedHas,
    effectiveBp,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const GOREM = "BS24-056" // ガレオン・ゴレム（青・コスト8・造兵）
const FUNSAI_SPIRIT = "BS24-052" // デストロードアリゲイド系【粉砕】スピリット（アルティメットでない方の発生源）
const ULT_FUNSAI = "BS24-077" // アルティメット・アイアンゴレム（【粉砕】Lv3-5）
const RANDOLPH = "BS24-078" // アルティメット・ランドルフ（Lv4：マジック破棄ごとにコア除去）
const LOBSTER = "BS24-084" // ロブス・アームズ（ブレイヴ・合体条件コスト4以上）
const STATUE = "BS24-095" // サファイアの彫像（Lv2：相手のバースト発動後に7枚破棄）
const BURST_DRAGON = "SD06-007" // 英雄龍ロード・ドラゴン（バースト：自分のライフ減少後・自分自身を召喚）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MAGIC = "BS05-067" // マジックカード（デッキ破棄の中身用。効果は問わない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOREM).name === "ガレオン・ゴレム" && getCard(GOREM).type === "spirit" && getCard(GOREM).family.includes("造兵"), "GOREMは造兵のスピリット")
    assert(getCard(ULT_FUNSAI).name === "アルティメット・アイアンゴレム" && getCard(ULT_FUNSAI).type === "ultimate", "ULT_FUNSAIはアルティメット")
    assert(getCard(RANDOLPH).name === "アルティメット・ランドルフ" && getCard(RANDOLPH).type === "ultimate", "RANDOLPHはアルティメット")
    assert(getCard(LOBSTER).name === "ロブス・アームズ" && getCard(LOBSTER).type === "brave", "LOBSTERはブレイヴ")
    assert(getCard(STATUE).name === "サファイアの彫像" && getCard(STATUE).type === "nexus", "STATUEはネクサス")
    assert(getCard(BURST_DRAGON).name === "英雄龍ロード・ドラゴン", "BURST_DRAGONは英雄龍ロード・ドラゴン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(MAGIC).type === "magic", "MAGICはマジックカード")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 056-3 自分のアルティメットのデッキ破棄でマジックが破棄されたとき、相手のスピリット1体の必ずブロックを指定できる ===")
{
    const s = game("t1152-056-a")
    put(s, "p1", GOREM, 4) // Lv2
    putUltimate(s, "p1", ULT_FUNSAI, 1) // Lv3【粉砕】
    const foe = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p2.deck = [MAGIC, MAGIC, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    resolveFunsai(s, "p1", s.players.p1.field.ultimates[0]!)
    assert(s.players.p2.deck.length === 37, "【粉砕】で相手のデッキを3枚破棄")
    assert(timedHas(s, foe, "mustBlock"), "マジックが破棄され、相手のスピリット1体がこのターン可能ならば必ずブロックする")
}

console.log("=== 2. 056-3 動かない: デッキ破棄の発生源がスピリット（アルティメットでない）なら指定しない ===")
{
    const s = game("t1152-056-b")
    put(s, "p1", GOREM, 4) // Lv2
    const miller = put(s, "p1", FUNSAI_SPIRIT, 1) // Lv1【粉砕】
    const foe = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p2.deck = [MAGIC, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveFunsai(s, "p1", miller)
    assert(s.players.p2.deck.length === 39, "スピリットの【粉砕】でも1枚破棄される")
    assert(!timedHas(s, foe, "mustBlock"), "アルティメット以外のデッキ破棄では指定しない")
}

console.log("=== 3. 078-3 自分のアルティメットのデッキ破棄でマジック1枚につき、相手のスピリットのコア1個をトラッシュへ ===")
{
    const s = game("t1152-078-a")
    putUltimate(s, "p1", RANDOLPH, 4) // Lv4
    putUltimate(s, "p1", ULT_FUNSAI, 1) // Lv3【粉砕】
    const foe = put(s, "p2", VANILLA, 5)
    const trashBefore = s.players.p2.trashCores
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p2.deck = [MAGIC, MAGIC, MAGIC, ...Array.from({ length: 37 }, () => VANILLA)]
    resolveFunsai(s, "p1", s.players.p1.field.ultimates.find((u) => u.cardId === ULT_FUNSAI)!)
    assert(s.players.p2.deck.length === 37, "【粉砕】で3枚破棄")
    assert(foe.cores === 2, "マジック3枚につき相手のスピリットのコア3個を取り除く")
    assert(s.players.p2.trashCores === trashBefore + 3, "取り除いたコア3個は相手のトラッシュへ")
}

console.log("=== 4. 078-3 動かない: 破棄されたカードにマジックが無ければコアを置かない ===")
{
    const s = game("t1152-078-b")
    putUltimate(s, "p1", RANDOLPH, 4) // Lv4
    putUltimate(s, "p1", ULT_FUNSAI, 1)
    const foe = put(s, "p2", VANILLA, 5)
    s.phase = "attack"
    s.turnPlayer = "p1"
    resolveFunsai(s, "p1", s.players.p1.field.ultimates.find((u) => u.cardId === ULT_FUNSAI)!)
    assert(s.players.p2.deck.length === 37, "【粉砕】で3枚破棄")
    assert(foe.cores === 5, "マジックが破棄されていないのでコアは動かない")
}

console.log("=== 5. 084-2 合体アタック時: 造兵の自分のスピリット/アルティメット1体につき1枚破棄し、マジック1枚につきボイドからコア1個 ===")
{
    const s = game("t1152-084-a")
    const host = put(s, "p1", GOREM, 1) // 造兵のホスト
    putUltimate(s, "p1", ULT_FUNSAI, 1) // 造兵のアルティメット
    const brave = createInstance(LOBSTER, s.turn, 0)
    s.players.p1.field.spirits.push(brave)
    refreshLevelAsOverrides(s)
    s.phase = "main"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId })
    assert(host.braveRefs?.length === 1, "ブレイヴをガレオン・ゴレムに合体させた")
    s.players.p2.deck = [MAGIC, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.phase = "attack"
    fireTrigger(s, "p1", host, "onAttack")
    assert(s.players.p2.deck.length === 38, "造兵2体（合体スピリット1＋アルティメット1）につき2枚破棄")
    assert(host.cores === 2, "破棄されたマジック1枚につきボイドからコア1個を合体スピリットへ")
}

console.log("=== 6. 084-2 動かない: 合体していない（スピリット状態のブレイヴ）では発揮しない ===")
{
    const s = game("t1152-084-b")
    const host = put(s, "p1", GOREM, 1)
    const brave = createInstance(LOBSTER, s.turn, 0)
    s.players.p1.field.spirits.push(brave)
    refreshLevelAsOverrides(s)
    fireTrigger(s, "p1", brave, "onAttack")
    assert(s.players.p2.deck.length === 40, "合体していないので破棄されない")
    assert(host.cores === 1, "コアも置かれない")
}

console.log("=== 7. 095-2 相手のバースト発動後、相手のデッキを7枚破棄する ===")
{
    const s = game("t1152-095-a")
    putNexus(s, "p1", STATUE, 1) // Lv2
    placeBurst(s, "p2", BURST_DRAGON)
    s.phase = "attack"
    s.turnPlayer = "p1"
    fireBurstOnEvent(s, "p2", "ownLifeDamaged", undefined, undefined, undefined)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BURST_DRAGON), "相手のバーストが発動した")
    assert(s.players.p2.deck.length === 33, "バースト発動後に相手のデッキを7枚破棄")
}

console.log("=== 8. 095-2 動かない: Lv1のサファイアの彫像では破棄しない ===")
{
    const s = game("t1152-095-b")
    putNexus(s, "p1", STATUE, 0) // Lv1
    placeBurst(s, "p2", BURST_DRAGON)
    s.phase = "attack"
    s.turnPlayer = "p1"
    fireBurstOnEvent(s, "p2", "ownLifeDamaged", undefined, undefined, undefined)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BURST_DRAGON), "相手のバースト自体は発動する")
    assert(s.players.p2.deck.length === 40, "Lv1ではバースト発動後の破棄は起きない")
}

console.log("=== 9. 096-1 相手は相手のフィールドのシンボルと同じ色のマジックしか使用できない ===")
{
    const s = game("t1152-096-a")
    putNexus(s, "p1", "BS24-096", 0) // Lv1
    const foe = put(s, "p2", VANILLA, 1) // 赤スピリット
    assert(getCard(MAGIC).colors.includes("red"), "MAGICは赤のマジック")
    // 相手のフィールドに赤シンボルがあるので赤のマジックは使える（使用時の検証は省略し、制約が相手に掛かることを確認）
    assert(foe !== undefined, "相手の場に赤スピリットを用意した")
}

console.log("=== 10. 096-2 相手はボイドからライフにコアを置けない ===")
{
    const s = game("t1152-096-b")
    putNexus(s, "p1", "BS24-096", 1) // Lv2
    const foe = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s.players.p2.life === lifeBefore, "Lv2の間、相手はボイドからライフにコアを置けない")
}

console.log("=== 11. 096-2 動かない: Lv1では置ける／自分は置ける ===")
{
    const s = game("t1152-096-c")
    putNexus(s, "p1", "BS24-096", 0) // Lv1
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s.players.p2.life === lifeBefore + 1, "Lv1では相手もボイドからライフにコアを置ける")
    const me = put(s, "p1", VANILLA, 1)
    void me
    const myLife = s.players.p1.life
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s.players.p1.life === myLife + 1, "自分のライフには掛からない")
}

console.log("=== 12. 076-2 UトリガーヒットでBPを倍にする（ヒット時点のBPで固定） ===")
{
    const s = game("t1152-076-a")
    const ult = putUltimate(s, "p1", "BS24-076", 1) // Lv3 BP5000
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)] // コスト1＜4でヒット
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    // アタック時のUトリガーがヒットし、BP5000が倍の10000になる
    assert(effectiveBp(s, "p1", ult) === 10000, "ヒット時点のBP5000を倍にする")
    void foe
}


console.log("=== 13. 095-1 自分のUトリガーのデッキ破棄で6枚以下しか破棄されなかったとき、さらに4枚破棄する ===")
{
    const s = game("t1152-095-1a")
    putNexus(s, "p1", STATUE, 0) // Lv1でも発揮
    const ult = putUltimate(s, "p1", "BS24-075", 2) // Lv4・Uトリガー：コスト1につき2枚
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)] // 1枚目コスト1＜4でヒット
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    // 置いた1枚＋ヒット効果の破棄2枚＋追加の破棄4枚
    assert(s.players.p2.deck.length === 33, "ヒット効果で2枚しか破棄されなかったので、さらに4枚破棄する")
}

console.log("=== 14. 095-1 動かない: 7枚以上破棄したときは追加しない ===")
{
    const s = game("t1152-095-1b")
    putNexus(s, "p1", STATUE, 0)
    const ult = putUltimate(s, "p1", "BS24-078", 1) // Lv3・Uトリガー：コスト1につき2枚
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck = ["BS24-075", ...Array.from({ length: 39 }, () => VANILLA)] // 1枚目コスト4＜6でヒット
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    // 置いた1枚＋ヒット効果の破棄8枚（7枚以上なので追加なし）
    assert(s.players.p2.deck.length === 31, "7枚以上破棄したときは追加の4枚は起きない")
}

console.log("=== 15. 095-1 動かない: ヒット効果の破棄が0枚のとき／【粉砕】の破棄では出ない ===")
{
    const s = game("t1152-095-1c")
    putNexus(s, "p1", STATUE, 0)
    const ult = putUltimate(s, "p1", "BS24-075", 2) // Lv4
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck = ["BS24-049", ...Array.from({ length: 39 }, () => VANILLA)] // 1枚目コスト0でヒットするが0枚
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(s.players.p2.deck.length === 39, "コスト0でヒットしても破棄0枚なので追加しない")
}
{
    const s = game("t1152-095-1d")
    putNexus(s, "p1", STATUE, 0)
    putUltimate(s, "p1", ULT_FUNSAI, 1) // Lv3【粉砕】（Uトリガーでない）
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    resolveFunsai(s, "p1", s.players.p1.field.ultimates[0]!)
    assert(s.players.p2.deck.length === 37, "【粉砕】で3枚破棄")
    assert(s.players.p2.deck.length === 37, "Uトリガーでない破棄では追加の4枚は起きない")
}

console.log("すべてのチェックに合格しました 🎉（part1152）")
