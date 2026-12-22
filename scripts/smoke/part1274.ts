// smoke パート1274（#837：BS28 u05 WUトリガーのヒット回数・最高Lv扱い・究極シンボルの色・全体耐性）
// F8：WUトリガーのヒット回数を期間つき効果へ（symbolAdd の countCounter・level の upCounter）
// F9：levelAs に nameExcludes、期間で上がったLvも読む（sourceLevels は timedLevel を読む）
// F10：ultimateSymbolAs に phaseTurn、期間つき全体耐性の走査をアルティメットにも広げる
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MEGALON = "BS05-006" // 城塞龍メガロン（赤・コスト5・バニラ・Lv1でBP5000）
const MUGEN = "BS28-X03" // アルティメット・ムゲンドラゴン（赤・コスト7）
const DRYAN = "BS28-X08" // アルティメット・ドライアン（青・コスト7）
const JERONIMOND = "BS28-059" // アルティメット・ジェロニモンド（白・コスト5）
const ELGINIAS = "BS28-063" // アルティメット・エルギニアス（青・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MUGEN).name === "アルティメット・ムゲンドラゴン" && getCard(DRYAN).name === "アルティメット・ドライアン", "BS28-X03はムゲンドラゴン、BS28-X08はドライアン")
    assert(getCard(JERONIMOND).name === "アルティメット・ジェロニモンド" && getCard(ELGINIAS).name === "アルティメット・エルギニアス", "BS28-059はジェロニモンド、BS28-063はエルギニアス")
    assert(getCard(MEGALON).name === "城塞龍メガロン" && getCard(VANILLA).name === "ロクケラトプス", "BS05-006はメガロン、BS01-002はロクケラトプス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attackUlt(s: GameState, ult: ReturnType<typeof createInstance>): void {
    const err = handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId } as never)
    assert(err === null || err === undefined || typeof err !== "string", `（前提）アタックできる ${String(err)}`)
    refreshLevelAsOverrides(s)
}

const redsAdded = (inst: ReturnType<typeof createInstance>): number =>
    (inst.timedSymbolsAdded ?? []).filter((x) => x === "red").length

console.log("=== F8a-1. ムゲンドラゴン：WUが2回ヒットすると赤シンボルが2つ追加され、BP5000以下の相手スピリットが破壊される ===")
{
    const s = game("f8a-hit")
    const mugen = putUltimate(s, "p1", MUGEN, 1)
    const megalon = put(s, "p2", MEGALON, 1)
    s.players.p2.deck = [VANILLA, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    attackUlt(s, mugen)
    assert(redsAdded(mugen) === 2, `ヒット2回で赤シンボルが2つ追加される（${redsAdded(mugen)}つ）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === megalon.instanceId), "ダブルヒットでBP5000のメガロンが破壊される")
}

console.log("=== F8a-2. ムゲンドラゴン：WUがヒットしないと赤シンボルは追加されず、相手スピリットも残る ===")
{
    const s = game("f8a-miss")
    const mugen = putUltimate(s, "p1", MUGEN, 1)
    const megalon = put(s, "p2", MEGALON, 1)
    s.players.p2.deck = [MUGEN, MUGEN, ...Array.from({ length: 38 }, () => VANILLA)]
    attackUlt(s, mugen)
    assert(redsAdded(mugen) === 0, `ヒット0回で赤シンボルは追加されない（${redsAdded(mugen)}つ）`)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === megalon.instanceId), "ヒットしないとメガロンは残る")
}

console.log("=== F8b-1. ドライアン：WUが2回ヒットするとLvが2つ上がり、ダブルヒットで回復する ===")
{
    const s = game("f8b-hit")
    const dryan = putUltimate(s, "p1", DRYAN, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [VANILLA, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    attackUlt(s, dryan)
    assert(dryan.timedLevel === 5, `ヒット2回でLv3がLv5として扱われる（timedLevel=${dryan.timedLevel}）`)
    assert(dryan.isRested === false, "ダブルヒットでドライアンが回復する")
}

console.log("=== F8b-2. ドライアン：WUがヒットしないとLvは上がらず、回復もしない ===")
{
    const s = game("f8b-miss")
    const dryan = putUltimate(s, "p1", DRYAN, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [DRYAN, DRYAN, ...Array.from({ length: 38 }, () => VANILLA)]
    attackUlt(s, dryan)
    assert(dryan.timedLevel === undefined, `ヒット0回でLvは上がらない（timedLevel=${dryan.timedLevel}）`)
    assert(dryan.isRested === true, "ヒットしないとドライアンは疲労したまま")
}

console.log("=== F9-1. ドライアン：WUでLv6として扱われる間、別のアルティメットが最高Lvとして扱われる ===")
{
    const s = game("f9-timed")
    const dryan = putUltimate(s, "p1", DRYAN, 4)
    const mugen = putUltimate(s, "p1", MUGEN, 1)
    put(s, "p2", VANILLA, 1)
    assert(mugen.levelAsContinuous === undefined, "攻撃前はLv5のドライアンではムゲンドラゴンは最高Lvにならない")
    s.players.p2.deck = [VANILLA, DRYAN, ...Array.from({ length: 38 }, () => VANILLA)]
    attackUlt(s, dryan)
    assert(dryan.timedLevel === 6, `ヒット1回でLv5がLv6として扱われる（timedLevel=${dryan.timedLevel}）`)
    assert(mugen.levelAsContinuous === 6, `期間でLv6になったドライアンのおかげでムゲンドラゴンが最高Lv6として扱われる（${mugen.levelAsContinuous}）`)
    assert(dryan.levelAsContinuous === undefined, "ドライアン自身は名前除外で最高Lv扱いにならない")
}

console.log("=== F9-2. ドライアン：Lv6でなければ別のアルティメットは最高Lvにならない ===")
{
    const s = game("f9-not6")
    putUltimate(s, "p1", DRYAN, 4)
    const mugen = putUltimate(s, "p1", MUGEN, 1)
    assert(mugen.levelAsContinuous === undefined, "Lv5のドライアンではムゲンドラゴンは最高Lvにならない")
}

console.log("=== F9-3. ドライアン：コアでLv6のとき、別のアルティメットは最高Lvになり、自身は除外される ===")
{
    const s = game("f9-core6")
    const dryan = putUltimate(s, "p1", DRYAN, 7)
    const mugen = putUltimate(s, "p1", MUGEN, 1)
    assert(mugen.levelAsContinuous === 6, `コアでLv6のドライアンがいるとムゲンドラゴンが最高Lv6になる（${mugen.levelAsContinuous}）`)
    assert(dryan.levelAsContinuous === undefined, "ドライアン自身は名前除外で最高Lv扱いにならない")
}

console.log("=== F10a-1. エルギニアス：自分のメインステップは究極シンボルが赤/青としても扱われる ===")
{
    const s = game("f10a-main")
    s.phase = "main"
    const elg = putUltimate(s, "p1", ELGINIAS, 1)
    assert((elg.ultimateSymbolAsContinuous ?? []).includes("red"), "メインステップは究極シンボルが赤としても扱われる")
    assert((elg.ultimateSymbolAsContinuous ?? []).includes("blue"), "メインステップは究極シンボルが青としても扱われる")
}

console.log("=== F10a-2. エルギニアス：アタックステップでは究極シンボルは赤/青として扱われない ===")
{
    const s = game("f10a-attack")
    const elg = putUltimate(s, "p1", ELGINIAS, 1)
    assert((elg.ultimateSymbolAsContinuous ?? []).length === 0, `アタックステップは究極シンボルは色として扱われない（${elg.ultimateSymbolAsContinuous}）`)
}

console.log("=== F10b-1. ジェロニモンド：相手のアタックステップ開始時のUトリガーがヒットすると、自分のアルティメットすべてが相手のマジックを受けない ===")
{
    const s = game("f10b-hit")
    const jero = putUltimate(s, "p1", JERONIMOND, 3)
    const mugen = putUltimate(s, "p1", MUGEN, 1)
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終える")
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2をアタックステップへ進める")
    refreshLevelAsOverrides(s)
    assert((mugen.immuneAgainstThisTurn ?? []).includes("magic"), "ヒットするとムゲンドラゴンが相手のマジックを受けない")
    assert((jero.immuneAgainstThisTurn ?? []).includes("magic"), "ヒットするとジェロニモンド自身も相手のマジックを受けない")
}

console.log("=== F10b-2. ジェロニモンド：Uトリガーがヒットしないと、自分のアルティメットに耐性はつかない ===")
{
    const s = game("f10b-miss")
    putUltimate(s, "p1", JERONIMOND, 3)
    const mugen = putUltimate(s, "p1", MUGEN, 1)
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終える")
    s.players.p2.deck = [JERONIMOND, ...Array.from({ length: 39 }, () => VANILLA)]
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2をアタックステップへ進める")
    refreshLevelAsOverrides(s)
    assert(!(mugen.immuneAgainstThisTurn ?? []).includes("magic"), "ヒットしないとムゲンドラゴンに耐性はつかない")
}
