// smoke パート1661（BS35 u09：F20 swapBattleBp 耐性判定、BS35-X05 BP0時全疲労、F22 AuraCondition ownHandAtMost）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FRUIT = "BS35-097" // フルーツチェンジ（黄・マジック・コスト3）
const DORIALBA = "BS35-X05" // 果物王ドリアルバ27世（黄・スピリット・コスト6・漂精）
const INOTSUCHI = "BS35-057" // イノツチブタ（青・スピリット・コスト3・Lv1 BP1000）
const SHAGA = "BS35-062" // 海傭師団シャーガ（青・スピリット・コスト5・Lv2=2コア）
const INOHYO = "BS35-061" // イノヒョウゾウ（青・スピリット・コスト4・バニラ・Lv1 BP9000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ・Lv1 BP1000）
const ARMOR_YELLOW = "BS25-X01" // 甲竜戦艦エンタープライズ（白・スピリット・超装甲：赤/紫/白/黄・Lv1 BP10000）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const FLASH_MAGIC = "BS01-116" // オフェンシブオーラ（赤・マジック・コスト4・フラッシュ）
const HYOSEI = "BS37-049" // レーシングペンタン（黄・スピリット・漂精）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FRUIT).name === "フルーツチェンジ" && getCard(FRUIT).type === "magic", "BS35-097 はマジック")
    assert(getCard(DORIALBA).name === "果物王ドリアルバ27世" && getCard(DORIALBA).type === "spirit", "BS35-X05 はスピリット")
    assert(getCard(INOTSUCHI).name === "イノツチブタ" && getCard(INOTSUCHI).type === "spirit", "BS35-057 はスピリット")
    assert(getCard(SHAGA).name === "海傭師団シャーガ" && getCard(SHAGA).type === "spirit", "BS35-062 はスピリット")
    assert(getCard(INOHYO).name === "イノヒョウゾウ" && getCard(INOHYO).levels[0]?.bp === 9000, "BS35-061 は BP9000 バニラ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).levels[0]?.bp === 1000, "BS01-002 は BP1000 バニラ")
    assert(getCard(ARMOR_YELLOW).name === "甲竜戦艦エンタープライズ" && getCard(ARMOR_YELLOW).levels[0]?.bp === 10000, "BS25-X01 は超装甲：黄持ち BP10000")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "BS24-058 はアルティメット")
    assert(getCard(FLASH_MAGIC).name === "オフェンシブオーラ" && getCard(FLASH_MAGIC).flash === true, "BS01-116 はフラッシュマジック")
    assert(getCard(HYOSEI).name === "レーシングペンタン" && getCard(HYOSEI).family.includes("漂精"), "BS37-049 は漂精")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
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
    const type = getCard(cardId).type
    if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    const first = s.priorityPlayer
    const second: PlayerId = first === "p1" ? "p2" : "p1"
    assert(handleAction(s, first, { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, second, { type: "pass" }) === null, "フラッシュパス2")
}

console.log("=== 1. F20 動く：BS35-097 フルーツチェンジでBP入れ替え（スピリット vs アルティメット） ===")
{
    const s = game("f20-ok")
    const att = put(s, "p1", VANILLA, 1) // BP1000
    const blk = put(s, "p2", ULTIMATE, 1) // Lv3 BP6000
    s.players.p1.hand = [FRUIT]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック宣言")
    closeFlash(s)
    // p2 がアルティメットでブロック → フラッシュ②で p1 がフルーツチェンジを使用 → BP比較
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "アルティメットでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    const castErr1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr1 === null, `フルーツチェンジ使用（err=${castErr1}）`)
    closeFlash(s)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === att.instanceId), "BP入れ替えで自分アタッカー（元BP1000→6000扱い）が生き残る")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === blk.instanceId), "BP入れ替えで相手アルティメット（元BP6000→1000扱い）が破壊される")
}

console.log("=== 2. F20 動かない：相手が【超装甲：黄】持ちのときは防がれて入れ替わらない（Q25483） ===")
{
    const s = game("f20-resisted")
    const att = put(s, "p1", VANILLA, 1) // BP1000
    const blk = put(s, "p2", ARMOR_YELLOW, 1) // 超装甲：赤/紫/白/黄・BP10000
    s.players.p1.hand = [FRUIT]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック宣言")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "超装甲：黄持ちでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    const castErr2 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr2 === null, `フルーツチェンジ使用（err=${castErr2}）`)
    closeFlash(s)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === att.instanceId), "超装甲：黄で入れ替えが防がれ、自分アタッカー（BP1000）が破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === blk.instanceId), "超装甲：黄持ちの相手ブロッカー（BP10000）が生き残る")
}

console.log("=== 3. X05-1/2 動く：Lv2 果物王ドリアルバ27世でBP0になった相手スピリット/アルティメットすべてが疲労 ===")
{
    const s = game("x05-ok")
    put(s, "p1", DORIALBA, 2) // Lv2・漂精
    put(s, "p1", HYOSEI, 1) // 漂精（計2体 → アタックステップ開始時に -6000）
    const oppSp = put(s, "p2", VANILLA, 1) // BP1000 → 0
    const oppUlt = put(s, "p2", ULTIMATE, 1) // Lv3 BP6000 → 0
    const oppHigh = put(s, "p2", INOHYO, 1) // BP9000 → 3000（BP0にならない）
    delete s.bpSeen
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップ開始時：漂精2体で -6000")
    assert(effectiveBp(s, "p2", oppSp) === 0 && effectiveBp(s, "p2", oppUlt) === 0 && effectiveBp(s, "p2", oppHigh) === 3000, "相手スピリット/アルティメットがBP0、高BPスピリットはBP3000")
    assert(oppSp.isRested === true && oppUlt.isRested === true, "同時にBP0になった相手スピリットとアルティメットの両方が疲労する")
    assert(oppHigh.isRested === false, "BP0になっていない相手スピリット（BP3000）は疲労しない")
}

console.log("=== 4. X05-2 動かない：Lv1 果物王ドリアルバ27世ではBP0になっても疲労しない ===")
{
    const s = game("x05-lv1")
    put(s, "p1", DORIALBA, 1) // Lv1（BP-3000のみ発揮、Lv2-3の疲労は発揮しない）
    const oppSp = put(s, "p2", VANILLA, 1) // BP1000 → 0
    delete s.bpSeen
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(effectiveBp(s, "p2", oppSp) === 0, "Lv1でもアタックステップ開始時のBP-3000は効く")
    assert(oppSp.isRested === false, "Lv1なのでBP0になっても疲労しない")
}

console.log("=== 5. F22 動く・動かない（aura）：BS35-057 イノツチブタの手札3枚以下でBP+5000 ===")
{
    const s = game("f22-aura")
    const pig = put(s, "p1", INOTSUCHI, 1) // Lv1 BP1000
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA] // 3枚
    assert(effectiveBp(s, "p1", pig) === 6000, "手札3枚以下でBP+5000（1000→6000）")
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    assert(effectiveBp(s, "p1", pig) === 1000, "手札4枚以上ではBP+5000が外れる（1000）")
}

console.log("=== 6. F22 動く（globalConstraint）：BS35-062 海傭師団シャーガ アタック中・手札2枚以下で相手は手札マジック使用不可 ===")
{
    const s = game("f22-lock-on")
    const shaga = put(s, "p1", SHAGA, 2) // Lv2
    s.players.p1.hand = [VANILLA, VANILLA] // 2枚
    s.players.p2.hand = [FLASH_MAGIC]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: shaga.instanceId }) === null, "アタック宣言")
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "手札2枚以下でアタック中は相手が手札マジックを使用できない")
    assert(s.players.p2.hand.length === 1, "マジックは手札に残ったまま")
}

console.log("=== 7. F22 動かない（globalConstraint）：手札3枚以上なら相手は手札マジックを使用できる ===")
{
    const s = game("f22-lock-off")
    const shaga = put(s, "p1", SHAGA, 2) // Lv2
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA] // 3枚
    s.players.p2.hand = [FLASH_MAGIC]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: shaga.instanceId }) === null, "アタック宣言")
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, "手札3枚以上なら相手は手札マジックを使用できる")
    assert(s.players.p2.hand.length === 0, "マジックが使用され手札から消える")
}

console.log("すべてのチェックに合格しました 🎉（part1661）")
