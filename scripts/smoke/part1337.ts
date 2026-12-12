// smoke パート1337（BSC18-u02：新部品 F24＝levelAs の条件にチーム数。あわせて pay の then の timedEffect の数どおりの成立判定と、
// fieldEvent エントリの whileEntry。issue #1051）
import { act, assert, createGame, createInstance, currentLevel, effectiveBp, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const WENDY_DOG = "BSC18-017" // ［パワフルドッグ］ウェンディ・ケイト（Lv2・Lv3：プリティアニマルズ5体で最高Lv扱い）
const DIA = "BSC18-018" // ダイヤ・ルーン（プリティアニマルズ・Lv2まで）
const DIA_CROC = "BSC18-019" // ［レディークロコダイル］ダイヤ・ルーン（プリティアニマルズ・衣装・Lv3まで）
const SHU = "BSC18-022" // シュウ（プリティアニマルズ）
const SHU_COW = "BSC18-023" // ［カウガール］シュウ（プリティアニマルズ）
const TRICK = "BSC18-X03" // ［トップアイドル］トリックスター（マイユニット：2）
const WENDY = "BSC18-016" // ウェンディ・ケイト（詩姫・衣装でない。Lv1 は効果なし）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const HADES = "BS01-031" // デス・ハーデス（紫・コスト3・BP4000・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of [WENDY_DOG, DIA, DIA_CROC, SHU, SHU_COW]) assert((getCard(id).team ?? []).includes("プリティアニマルズ"), `${id} はプリティアニマルズ`)
    assert(getCard(DIA).levels.length === 2 && getCard(DIA_CROC).levels.length === 3, "ダイヤ・ルーンは Lv2 まで、レディークロコダイルは Lv3 まで")
    assert(getCard(DIA_CROC).family.includes("衣装") && getCard(WENDY_DOG).family.includes("衣装") && !getCard(WENDY).family.includes("衣装"), "衣装の詩姫と衣装でない詩姫")
    assert(getCard(HADES).effect === "" && getCard(HADES).levels[0]!.bp === 4000, "HADESはバニラ（BP4000）")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const order = (s: GameState, pid: PlayerId): string[] => s.players[pid].field.spirits.map((sp) => sp.instanceId)
const attack = (s: GameState, inst: CardInstance): void => {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, `${getCard(inst.cardId).name}でアタック`)
}
const yellowAdded = (inst: CardInstance): number => (inst.timedSymbolsAdded ?? []).filter((c) => c === "yellow").length

console.log("=== F24 BSC18-017-3 プリティアニマルズ5体で、自分のスピリットすべてを最高Lvとして扱う／4体では扱わない ===")
{
    const s = game("f24-five")
    put(s, "p1", WENDY_DOG, 3) // Lv2
    const dia = put(s, "p1", DIA)
    const croc = put(s, "p1", DIA_CROC)
    put(s, "p1", SHU)
    put(s, "p1", SHU_COW)
    const opp = put(s, "p2", DIA_CROC)
    assert(currentLevel(croc).level === 3 && currentLevel(dia).level === 2, "コア1個でも、Lv3 まであるものは Lv3、Lv2 までのものは Lv2 として扱う")
    assert(currentLevel(opp).level === 1, "相手のスピリットは変わらない")

    const s2 = game("f24-four")
    put(s2, "p1", WENDY_DOG, 3)
    put(s2, "p1", DIA)
    const croc2 = put(s2, "p1", DIA_CROC)
    put(s2, "p1", SHU)
    assert(currentLevel(croc2).level === 1, "プリティアニマルズが4体なら最高Lvとして扱わない")
}

console.log("=== pay の then の timedEffect は数どおり：BSC18-X03-1 相手2体なら BP-5000、1体なら並べない（Q11625） ===")
{
    const s = game("x03-two")
    const trick = put(s, "p1", TRICK)
    const left = put(s, "p1", WENDY)
    const right = put(s, "p1", WENDY)
    const a = put(s, "p2", HADES)
    const b = put(s, "p2", HADES)
    attack(s, trick)
    assert(effectiveBp(s, "p2", a) === 0 && effectiveBp(s, "p2", b) === 0, "相手2体が BP-5000（BP4000 は 0 になる）")
    assert(s.players.p2.field.spirits.length === 2, "BP0 になっても破壊されない（Q11622）")
    assert(JSON.stringify(order(s, "p1")) === JSON.stringify([left.instanceId, trick.instanceId, right.instanceId]), "詩姫2体を両隣に並べた")

    const s2 = game("x03-one")
    const trick2 = put(s2, "p1", TRICK)
    put(s2, "p1", WENDY)
    put(s2, "p1", WENDY)
    const only = put(s2, "p2", HADES)
    const before = order(s2, "p1")
    attack(s2, trick2)
    assert(effectiveBp(s2, "p2", only) === 4000, "相手が1体だけなら BP- しない")
    assert(JSON.stringify(order(s2, "p1")) === JSON.stringify(before), "並べない")
}

console.log("=== fieldEvent の whileEntry：BSC18-X03-3 衣装を並べた黄シンボルは、アタック中に Lv1 へ下がると消える ===")
{
    const s = game("x03-symbol")
    const trick = put(s, "p1", TRICK, 3) // Lv2
    put(s, "p1", WENDY_DOG) // 衣装（Lv1）
    put(s, "p1", DIA_CROC) // 衣装（Lv1）
    put(s, "p2", HADES)
    put(s, "p2", HADES)
    attack(s, trick)
    assert(yellowAdded(trick) === 1, "衣装を2体並べても黄シンボルは1つだけ（Q11624）")
    trick.cores = 1
    refreshLevelAsOverrides(s)
    assert(yellowAdded(trick) === 0, "Lv1 に下がるとシンボル追加は止まる")
    trick.cores = 3
    refreshLevelAsOverrides(s)
    assert(yellowAdded(trick) === 1, "Lv2 に戻ると効く")
}
