// smoke パート1272（#831：BS28 u03 リビング・ガーゴイル／堕天姫エルシャ）
// N3：下にカードがある相手の合体は、合体できない付与があると即座に分離する（Q5003/Q5004）。
// F6：毒刃持ちの自分のスピリットがいる間、Lv2・Lv3のガーゴイルはアタックできず、相手の効果で破壊・手札/デッキ戻しされない。
// F7：Lv2・Lv3のエルシャは、相手のアタックステップに限り、下に2枚以上ある相手のスピリット/アルティメットすべての効果を発揮させない（Q5012）。
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GARGOYLE = "BS28-010" // リビング・ガーゴイル（紫・コスト0）
const ELSHA = "BS28-015" // 堕天姫エルシャ（紫・コスト5）
const ARIEL = "BS27-010" // 堕天騎士アリエル（毒刃。アタック開始時に相手の合体スピリットの下に1枚置く）
const MEGALON = "BS05-006" // 城塞龍メガロン（赤・コスト5・バニラ・Lv1でBP5000。合体ホスト役）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（ブレイヴ・Lv1維持1。合体条件：バニラ）
const BRAVE_LOW = "BS17-057" // ギョクジーグ（ブレイヴ。合体条件：コスト2以下）
const BRAVE_ULT = "P14-41" // 星王剣アルフェッカ（ブレイヴ。スピリット/アルティメット・コスト3以上に合体可）
const BRAVE_COST4 = "BS10-065" // ヘッジボルグ（ブレイヴ。合体条件：コスト4以上）
const PYTHON = "BS01-034" // バイ・パイソン（アタック時に1枚ドロー）
const VIZO = "BS04-034" // ヴィゾフニル（装甲：紫）
const PAFUEL = "BS27-057" // 超天使パフエル（アルティメット・Lv3でBP5000）
const FLAME = "BS03-120" // フレイムサイクロン（フラッシュ・BP5000以下のスピリット1体を破壊）
const RIBBON = "BS01-146" // ドリームリボン（フラッシュ・相手のスピリット1体を手札に戻す）
const COCKATRICE = "BS07-027" // 突風侯爵コカトリーフ（Lv2でBP8000。BP負けの相手役）
const BAALOR = "BS22-018" // 魔王バロール（相手全体に合体できないを付与）
const REMNANT = "BS25-016" // ダークヴルム・ノヴァ・レムナント（相手全体に合体できないを付与）
const REIBYO = "BS22-068" // 万魔の霊廟（ネクサス。相手全体に合体できないを付与）
const NOVA = "BS11-X02" // 滅神星龍ダークヴルム・ノヴァ（自分自身に合体できない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GARGOYLE).name === "リビング・ガーゴイル" && getCard(ELSHA).name === "堕天姫エルシャ", "BS28-010はリビング・ガーゴイル、BS28-015は堕天姫エルシャ")
    assert(getCard(ARIEL).name === "堕天騎士アリエル" && getCard(PYTHON).name === "バイ・パイソン", "BS27-010はアリエル、BS01-034はバイ・パイソン")
    assert(getCard(MEGALON).name === "城塞龍メガロン" && getCard(BRAVE).name === "剣鎧竜バスター・ドラゴン", "BS05-006はメガロン、BS10-061はバスター・ドラゴン")
    assert(getCard(FLAME).name === "フレイムサイクロン" && getCard(RIBBON).name === "ドリームリボン", "BS03-120はフレイムサイクロン、BS01-146はドリームリボン")
    assert(getCard(BAALOR).name === "魔王バロール" && getCard(REMNANT).name === "ダークヴルム・ノヴァ・レムナント", "BS22-018はバロール、BS25-016はレムナント")
    assert(getCard(REIBYO).name === "万魔の霊廟" && getCard(NOVA).name === "滅神星龍ダークヴルム・ノヴァ", "BS22-068は万魔の霊廟、BS11-X02はダークヴルム・ノヴァ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string, under: string[] = []): ReturnType<typeof createInstance> {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    host.underCards = [...under]
    refreshLevelAsOverrides(s)
    return brave
}

// フラッシュタイミングを両者パスで閉じる
function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じるパスに失敗: ${err}`)
    }
}

// 相手（p2）のターンに切り替えてアタックステップまで進める
function toOpponentAttack(s: GameState): void {
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "nextPhase" })
}

// 条件に関係しない操作（別スピリットへのコア移動）で、操作後のフックだけを走らせる
function noop(s: GameState): void {
    const other = put(s, "p1", VANILLA, 1)
    assert(act(s, "p1", { type: "moveCore", instanceId: other.instanceId, direction: "add" }) === null, "別スピリットへコアを足す")
}

const onField = (s: GameState, pid: PlayerId, instanceId: string): boolean =>
    s.players[pid].field.spirits.some((x) => x.instanceId === instanceId)

console.log("=== N3-1. 召喚：ガーゴイルを召喚すると、下1枚の合体が即座に分離する（Q5004） ===")
{
    const s = game("n3-summon")
    s.players.p1.hand = [GARGOYLE]
    const host = put(s, "p2", MEGALON, 1)
    const brave = combine(s, "p2", host, BRAVE, [VANILLA])
    assert((host.braveRefs ?? []).length === 1, "召喚前は合体している")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ガーゴイルを召喚できる")
    assert((host.braveRefs ?? []).length === 0, "合体が分離した")
    assert(onField(s, "p2", brave.instanceId), "ブレイヴはスピリット状態で残った")
    assert(brave.cores === 1, "残したブレイヴには維持コア1個が置かれた")
    assert(host.cores === 1, "分離したスピリット側に余分なコアは置かれない")
    assert(s.players.p2.reserve === 9, "リザーブから維持コア1個を払った")
}

console.log("=== N3-1b. 分離：リザーブが足りなければブレイヴはトラッシュへ（残さない） ===")
{
    const s = game("n3-trash")
    s.players.p1.hand = [GARGOYLE]
    s.players.p2.reserve = 0
    const host = put(s, "p2", MEGALON, 1)
    combine(s, "p2", host, BRAVE, [VANILLA])
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ガーゴイルを召喚できる")
    assert((host.braveRefs ?? []).length === 0, "合体が分離した")
    assert(s.players.p2.trashCards.includes(BRAVE), "残せないブレイヴはトラッシュへ行く")
    assert(host.cores === 1, "分離したスピリット側に余分なコアは置かれない")
}

console.log("=== N3-2. 毒刃で下に置く：アリエルのアタック開始時に下に置かれ、即座に分離する（Q5003） ===")
{
    const s = game("n3-place-under")
    const ariel = put(s, "p1", ARIEL, 1)
    put(s, "p1", GARGOYLE, 1)
    const host = put(s, "p2", MEGALON, 1)
    const brave = combine(s, "p2", host, BRAVE, [])
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ移行")
    assert(act(s, "p1", { type: "attack", instanceId: ariel.instanceId }) === null, "アリエルでアタックできる")
    closeFlash(s)
    assert((host.braveRefs ?? []).length === 0, "下に置かれた直後に合体が分離した")
    assert(onField(s, "p2", brave.instanceId), "ブレイヴはスピリット状態で残った")
    takeLifeAndResolve(s, "p2")
}

console.log("=== N3-3. 下にカードが無い：合体したまま ===")
{
    const s = game("n3-no-under")
    put(s, "p1", GARGOYLE, 1)
    const host = put(s, "p2", MEGALON, 1)
    combine(s, "p2", host, BRAVE, [])
    noop(s)
    assert((host.braveRefs ?? []).length === 1, "下にカードが無ければ合体したまま")
}

console.log("=== N3-4. 装甲：紫のホストは合体したまま（Q5007） ===")
{
    const s = game("n3-armor")
    put(s, "p1", GARGOYLE, 1)
    const host = put(s, "p2", VIZO, 1)
    combine(s, "p2", host, BRAVE_LOW, [VANILLA])
    noop(s)
    assert((host.braveRefs ?? []).length === 1, "装甲：紫のホストは合体したまま")
}

console.log("=== N3-5. アルティメットは対象外 ===")
{
    const s = game("n3-ultimate")
    put(s, "p1", GARGOYLE, 1)
    const host = putUltimate(s, "p2", PAFUEL, 1)
    combine(s, "p2", host, BRAVE_ULT, [VANILLA])
    noop(s)
    assert((host.braveRefs ?? []).length === 1, "アルティメットは合体したまま")
}

console.log("=== N3-6. 他の合体できない付与では分離しない ===")
{
    const s = game("n3-other-baalar")
    put(s, "p1", BAALOR, 1)
    const host = put(s, "p2", MEGALON, 1)
    combine(s, "p2", host, BRAVE, [VANILLA])
    noop(s)
    assert((host.braveRefs ?? []).length === 1, "バロールの付与では分離しない")
}
{
    const s = game("n3-other-remnant")
    put(s, "p1", REMNANT, 1)
    const host = put(s, "p2", MEGALON, 1)
    combine(s, "p2", host, BRAVE, [VANILLA])
    noop(s)
    assert((host.braveRefs ?? []).length === 1, "レムナントの付与では分離しない")
}
{
    const s = game("n3-other-reibyo")
    putNexus(s, "p1", REIBYO, 0)
    const host = put(s, "p2", MEGALON, 1)
    combine(s, "p2", host, BRAVE, [VANILLA])
    noop(s)
    assert((host.braveRefs ?? []).length === 1, "万魔の霊廟の付与では分離しない")
}
{
    const s = game("n3-other-nova")
    const host = put(s, "p2", NOVA, 1)
    combine(s, "p2", host, BRAVE_COST4, [VANILLA])
    noop(s)
    assert((host.braveRefs ?? []).length === 1, "ダークヴルム・ノヴァ自身の合体できないでは分離しない")
}

console.log("=== F6-1. 毒刃あり・Lv2：相手のフラッシュ破壊を受けない ===")
{
    const s = game("f6-destroy-immune")
    s.players.p2.hand = [FLAME]
    const garg = put(s, "p1", GARGOYLE, 2)
    put(s, "p1", ARIEL, 1)
    const atk = put(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ロクケラトプスでアタックできる")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: garg.instanceId }) === null, "p2がフレイムサイクロンを使う")
    closeFlash(s)
    assert(onField(s, "p1", garg.instanceId), "ガーゴイルは破壊されていない")
    takeLifeAndResolve(s, "p2")
    assert(onField(s, "p1", garg.instanceId), "攻撃の解決後もガーゴイルは場に残る")
}

console.log("=== F6-2. 毒刃あり・Lv2：相手のフラッシュで手札に戻されない ===")
{
    const s = game("f6-bounce-immune")
    s.players.p2.hand = [RIBBON]
    const garg = put(s, "p1", GARGOYLE, 2)
    put(s, "p1", ARIEL, 1)
    const atk = put(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ロクケラトプスでアタックできる")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: garg.instanceId }) === null, "p2がドリームリボンを使う")
    closeFlash(s)
    assert(onField(s, "p1", garg.instanceId), "ガーゴイルは手札に戻されていない")
    assert(!s.players.p1.hand.includes(GARGOYLE), "ガーゴイルは手札にない")
    takeLifeAndResolve(s, "p2")
}

console.log("=== F6-3. 毒刃あり・Lv2：ガーゴイルはアタックできない ===")
{
    const s = game("f6-cant-attack")
    const garg = put(s, "p1", GARGOYLE, 2)
    put(s, "p1", ARIEL, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: garg.instanceId }) !== null, "毒刃持ちがいる間、ガーゴイルはアタックできない")
}

console.log("=== F6-4. 毒刃なし・Lv2：相手のフラッシュ破壊を受ける ===")
{
    const s = game("f6-no-dokuba")
    s.players.p2.hand = [FLAME]
    const garg = put(s, "p1", GARGOYLE, 2)
    const atk = put(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ロクケラトプスでアタックできる")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: garg.instanceId }) === null, "p2がフレイムサイクロンを使う")
    closeFlash(s)
    assert(!onField(s, "p1", garg.instanceId), "毒刃持ちがいなければ破壊される")
}

console.log("=== F6-5. 毒刃あり・Lv1：相手のフラッシュ破壊を受ける ===")
{
    const s = game("f6-lv1")
    s.players.p2.hand = [FLAME]
    const garg = put(s, "p1", GARGOYLE, 1)
    put(s, "p1", ARIEL, 1)
    const atk = put(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ロクケラトプスでアタックできる")
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: garg.instanceId }) === null, "p2がフレイムサイクロンを使う")
    closeFlash(s)
    assert(!onField(s, "p1", garg.instanceId), "Lv1では破壊される")
}

console.log("=== F6-6. 毒刃あり・Lv2：BP負けでは破壊される ===")
{
    const s = game("f6-bp-loss")
    const garg = put(s, "p1", GARGOYLE, 2)
    put(s, "p1", ARIEL, 1)
    const cock = put(s, "p2", COCKATRICE, 2)
    toOpponentAttack(s)
    assert(act(s, "p2", { type: "attack", instanceId: cock.instanceId }) === null, "コカトリーフでアタックできる")
    assert(declareBlock(s, "p1", garg.instanceId) === null, "ガーゴイルでブロックできる")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(!onField(s, "p1", garg.instanceId), "BP負けでは破壊される")
}

console.log("=== F6-7. 毒刃あり・Lv2：自分の効果では破壊される ===")
{
    const s = game("f6-own-effect")
    s.players.p1.hand = [FLAME]
    const garg = put(s, "p1", GARGOYLE, 2)
    put(s, "p1", ARIEL, 1)
    const atk = put(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ロクケラトプスでアタックできる")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側がパスする")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: garg.instanceId }) === null, "p1が自分のガーゴイルにフレイムサイクロンを使う")
    closeFlash(s)
    assert(!onField(s, "p1", garg.instanceId), "自分の効果では破壊される")
}

console.log("=== F7-1. 相手のアタックステップ：下2枚のスピリットのアタック時ドローが発揮されない ===")
{
    const s = game("f7-python-disabled")
    put(s, "p1", ELSHA, 2)
    const python = put(s, "p2", PYTHON, 1)
    python.underCards = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    s.players.p2.hand = []
    toOpponentAttack(s)
    assert(python.effectsDisabledContinuous === true, "アタックステップに入ると下2枚のパイソンの効果は無効になる")
    assert(s.players.p2.hand.length === 1, "手札はターン開始のドロー1枚だけ")
    assert(act(s, "p2", { type: "attack", instanceId: python.instanceId }) === null, "パイソンでアタックできる")
    closeFlash(s)
    assert(s.players.p2.hand.length === 1, "アタック時ドローは発揮されなかった")
    takeLifeAndResolve(s, "p1")
    assert(s.players.p2.hand.length === 1, "攻撃の解決後もドローはない")
}

console.log("=== F7-2. 相手のアタックステップ：下3枚のアルティメットも効果無効になる ===")
{
    const s = game("f7-ultimate-disabled")
    put(s, "p1", ELSHA, 2)
    const pafuel = putUltimate(s, "p2", PAFUEL, 1)
    pafuel.underCards = [VANILLA, VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    toOpponentAttack(s)
    assert(pafuel.effectsDisabledContinuous === true, "下3枚のアルティメットも効果無効になる")
}

console.log("=== F7-3. 下1枚：アタック時ドローが発揮される ===")
{
    const s = game("f7-under-one")
    put(s, "p1", ELSHA, 2)
    const python = put(s, "p2", PYTHON, 1)
    python.underCards = [VANILLA]
    refreshLevelAsOverrides(s)
    s.players.p2.hand = []
    toOpponentAttack(s)
    assert(python.effectsDisabledContinuous !== true, "下1枚では効果無効にならない")
    assert(act(s, "p2", { type: "attack", instanceId: python.instanceId }) === null, "パイソンでアタックできる")
    closeFlash(s)
    assert(s.players.p2.hand.length === 2, "アタック時ドローが発揮された")
    takeLifeAndResolve(s, "p1")
}

console.log("=== F7-4. Lv1のエルシャ：アタック時ドローが発揮される ===")
{
    const s = game("f7-lv1")
    put(s, "p1", ELSHA, 1)
    const python = put(s, "p2", PYTHON, 1)
    python.underCards = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    s.players.p2.hand = []
    toOpponentAttack(s)
    assert(python.effectsDisabledContinuous !== true, "Lv1のエルシャでは効果無効にならない")
    assert(act(s, "p2", { type: "attack", instanceId: python.instanceId }) === null, "パイソンでアタックできる")
    closeFlash(s)
    assert(s.players.p2.hand.length === 2, "アタック時ドローが発揮された")
    takeLifeAndResolve(s, "p1")
}

console.log("=== F7-5. 装甲：紫のスピリットは効果無効にならない（Q5012） ===")
{
    const s = game("f7-armor")
    put(s, "p1", ELSHA, 2)
    const vizo = put(s, "p2", VIZO, 1)
    vizo.underCards = [VANILLA, VANILLA]
    const python = put(s, "p2", PYTHON, 1)
    python.underCards = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    toOpponentAttack(s)
    assert(vizo.effectsDisabledContinuous !== true, "装甲：紫のヴィゾフニルは効果無効にならない")
    assert(python.effectsDisabledContinuous === true, "同じ場面のパイソンは効果無効になる")
}

console.log("=== F7-6. 自分のターン：相手のアタックステップでない間は効果無効にならない ===")
{
    const s = game("f7-own-turn")
    put(s, "p1", ELSHA, 2)
    const python = put(s, "p2", PYTHON, 1)
    python.underCards = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    assert(python.effectsDisabledContinuous !== true, "自分のメインステップでは効果無効にならない")
}

console.log("すべてのチェックに合格しました 🎉（part1272）")
