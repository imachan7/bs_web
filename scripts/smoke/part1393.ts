// smoke パート1393（BS32 u04：N5 ブロックのルール変更 blockersMustBeRested・F7 levelCostMod の costIn と
// condition.selfHasSoulCore、装甲判定の追加。issue #1196、Q5392・Q320・Q5469）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { cantBlockReason } from "../../shared/rules"
import { validateAttack } from "../../server/src/logic/RuleValidator"
import { summonLevelCostBonus } from "../../shared/rules/summonLevelCost"

const RINNE = "BS32-018" // 裏巫女リンネ（紫・スピリット・コスト7・系統 家臣/夜族。Lv2コア2）
const X02 = "BS32-X02" // 神霊王アメホシノミコト（紫・スピリット・コスト8・系統 主君/霊獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const HEAVY_PURPLE = "BS12-027" // 近衛機クリザンテMk-VIII（白・コスト3・重装甲：紫 Lv1〜）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const COST2 = "BS10-032" // ガドファント（白・コスト2・装甲：青はLv2だけ）
const ARMOR_PURPLE2 = "BS11-026" // サウザンニードル（白・コスト2・装甲：紫/青 Lv1〜）
const COST3 = "BS01-008" // メタルバーン（赤・コスト3・バニラ。costIn の対象外）
const COST4_ARMOR_TOGGLE = "BS08-033" // 守護機獣スノパルド（白・コスト4・装甲：紫/青はLv2だけ）
const IMMUNE_SPIRIT = "BS22-028" // キャリバラー（白・コスト2・Lv2で相手のスピリットの効果を受けない）
const BAARARU = "BS09-017" // 蛇凰神バァラル（紫・コスト10・Lv2で相手のスピリットすべてのLvコスト+1）
const DARK = "BS32-074" // ダークイニシエーション（紫・マジック。好きなだけ破壊→破壊数だけトラッシュのスピリットを手札へ）
const PEGAS = "PB13-02" // 光翼の騎神ペガシオーネ・カスタム（白・コスト8。召喚時：好きなだけ破壊→破壊数だけ相手を手札へ）
const DENEBOLA = "EX014" // 幻羅獅龍アポロドラゴン・デネボラ（自分のスピリットすべてに指定アタックを付与）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RINNE).name === "裏巫女リンネ" && getCard(RINNE).family.includes("家臣"), "BS32-018は裏巫女リンネ（系統 家臣）")
    assert(getCard(X02).name === "神霊王アメホシノミコト" && getCard(X02).cost === 8, "BS32-X02は神霊王アメホシノミコト（コスト8）")
    assert(getCard(HEAVY_PURPLE).name === "近衛機クリザンテMk-VIII" && getCard(HEAVY_PURPLE).cost === 3, "BS12-027はコスト3")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-058はアルティメット")
    assert(getCard(COST2).cost === 2 && getCard(ARMOR_PURPLE2).cost === 2, "コスト2の2枚")
    assert(getCard(COST4_ARMOR_TOGGLE).cost === 4, "BS08-033はコスト4")
    assert(getCard(IMMUNE_SPIRIT).cost === 2, "BS22-028はコスト2")
    assert(getCard(BAARARU).name === "蛇凰神バァラル" && getCard(BAARARU).colors.includes("purple"), "BS09-017は紫の蛇凰神バァラル")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s, { zone: "reserve" })
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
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

function setSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

console.log("=== 1. N5 動く：回復状態ではブロックできず、疲労状態（重装甲：紫）でブロックして回復する ===")
{
    const s = game("n5-ok")
    const rinne = putSpirit(s, "p1", RINNE, 2) // Lv2
    setSoulCoreOn(s, "p1", rinne)
    const refreshed = putSpirit(s, "p2", VANILLA, 5)
    const rested = putSpirit(s, "p2", HEAVY_PURPLE, 3)
    rested.isRested = true
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    const atk = handleAction(s, "p1", { type: "attack", instanceId: rinne.instanceId })
    assert(atk === null, `アタック宣言が通る（実際: ${atk}）`)
    const errRefreshed = declareBlock(s, "p2", refreshed.instanceId)
    assert(errRefreshed !== null, "回復状態のスピリットではブロックできない")
    const errRested = declareBlock(s, "p2", rested.instanceId)
    assert(errRested === null, `疲労状態のスピリットでブロックできる（重装甲：紫でも防げない。実際: ${errRested}）`)
    assert(s.battle?.blockerInstanceId === rested.instanceId, "疲労状態だったスピリットがブロッカー")
    assert((rested.isRested as boolean) === false, "ブロックしたスピリットは回復状態でバトルする")
}

console.log("=== 2. N5 動かない：ソウルコアなしでは通常どおり回復状態でブロックできる ===")
{
    const s = game("n5-no-soul")
    const rinne = putSpirit(s, "p1", RINNE, 2) // Lv2、ソウルコアはリザーブ
    const refreshed = putSpirit(s, "p2", VANILLA, 5)
    const rested = putSpirit(s, "p2", HEAVY_PURPLE, 3)
    rested.isRested = true
    refreshLevelAsOverrides(s)
    assert(canBlock(s, "p2", rested, "p1", rinne) !== null, "ソウルコアが無ければ疲労状態ではブロックできない")
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: rinne.instanceId }) === null, "アタック宣言が通る")
    assert(declareBlock(s, "p2", refreshed.instanceId) === null, "回復状態で通常どおりブロックできる")
    assert(refreshed.isRested === true, "通常のブロックではブロッカーは疲労する")
}

console.log("=== 3. N5 の範囲：Lv1・系統の合わないアタッカー・アルティメットには効かない／指定アタックの候補判定 ===")
{
    const s = game("n5-scope")
    const rinne = putSpirit(s, "p1", RINNE, 2)
    setSoulCoreOn(s, "p1", rinne)
    s.phase = "attack"
    const refreshed = putSpirit(s, "p2", VANILLA, 3)
    const rested = putSpirit(s, "p2", VANILLA, 3)
    rested.isRested = true
    const ult = putUltimate(s, "p2", ULTIMATE, 1)
    refreshLevelAsOverrides(s)
    // 指定アタックの指定可否は cantBlockReason（ignoreRested）を通る（Q320）：回復状態は外れ、疲労状態は指定できる
    assert(cantBlockReason(s, "p2", refreshed, "p1", rinne, { ignoreRested: true }) !== null, "指定アタックで回復状態のスピリットは指定できない")
    assert(cantBlockReason(s, "p2", rested, "p1", rinne, { ignoreRested: true }) === null, "指定アタックで疲労状態のスピリットは指定できる")
    // アルティメットは通常どおり（回復状態でブロックでき、疲労状態ではできない）
    assert(canBlock(s, "p2", ult, "p1", rinne) === null, "回復状態のアルティメットではブロックできる")
    ult.isRested = true
    assert(canBlock(s, "p2", ult, "p1", rinne) !== null, "疲労状態のアルティメットではブロックできない")
    // 系統の合わないアタッカー（バニラ）には付かない
    const vanillaAtk = putSpirit(s, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(canBlock(s, "p2", refreshed, "p1", vanillaAtk) === null, "系統の合わないアタッカーは回復状態でブロックできる")
    // 018 が Lv1 なら効かない
    rinne.cores = 1
    refreshLevelAsOverrides(s)
    assert(canBlock(s, "p2", refreshed, "p1", rinne) === null, "Lv1では回復状態でブロックできる")
    assert(canBlock(s, "p2", rested, "p1", rinne) !== null, "Lv1では疲労状態でブロックできない")
}

console.log("=== 4. F7 動く：ソウルコアを乗せた X02 でコスト2の相手スピリットすべてのLvコストが+3し、維持コア割れで消滅する ===")
{
    const s = game("f7-ok")
    const x02 = putSpirit(s, "p1", X02, 1)
    const oppA = putSpirit(s, "p2", COST2, 3)
    const oppB = putSpirit(s, "p2", COST2, 3)
    const oppCost3 = putSpirit(s, "p2", COST3, 1)
    const ownCost2 = putSpirit(s, "p1", COST2, 3)
    setSoulCoreOn(s, "p1", x02)
    assert(oppA.levelCostBonusContinuous === 3 && oppB.levelCostBonusContinuous === 3, "コスト2の相手スピリット2体ともLvコスト+3（すべて）")
    assert(oppCost3.levelCostBonusContinuous === undefined, "コスト3の相手スピリットは上がらない")
    assert(ownCost2.levelCostBonusContinuous === undefined, "自分のスピリットは上がらない")
    // 次の操作の事後フックで維持コア割れの掃除が走る
    handleAction(s, "p1", { type: "nextPhase" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId), "コア3個のコスト2はLvコストを満たせず消滅する（1体目）")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppB.instanceId), "コア3個のコスト2はLvコストを満たせず消滅する（2体目）")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost3.instanceId), "コスト3は残る")
}

console.log("=== 5. F7 動かない：ソウルコアなしでは効かない／召喚で置くコア数と装甲（Q5469） ===")
{
    const s = game("f7-no-soul")
    const x02 = putSpirit(s, "p1", X02, 1)
    const opp = putSpirit(s, "p2", COST2, 3)
    refreshLevelAsOverrides(s)
    assert(opp.levelCostBonusContinuous === undefined, "ソウルコアが乗っていなければLvコストは上がらない")
    assert(summonLevelCostBonus(s, "p2", getCard(COST4_ARMOR_TOGGLE)) === 0, "ソウルコアが無ければ召喚で置くコアも増えない")
    setSoulCoreOn(s, "p1", x02)
    assert(summonLevelCostBonus(s, "p2", getCard(COST4_ARMOR_TOGGLE)) === 3, "コスト4は召喚で置くコアが+3（印刷コストで見る）")
    assert(summonLevelCostBonus(s, "p2", getCard(COST3)) === 0, "コスト3は召喚で置くコアが増えない")
    // 装甲：紫のコスト2は召喚時にはコアを置く必要があるが、場に出た後は効果を受けない（Q5469）
    assert(summonLevelCostBonus(s, "p2", getCard(ARMOR_PURPLE2)) === 3, "装甲：紫でも召喚で置くコアは+3")
    const armored = putSpirit(s, "p2", ARMOR_PURPLE2, 4)
    refreshLevelAsOverrides(s)
    assert(armored.levelCostBonusContinuous === undefined, "装甲：紫の相手スピリットは場ではLvコストが上がらない")
}

console.log("=== 6. 装甲判定の追加（既存カード）：BS09-017 のLvコスト+1を装甲：紫で防げ、色が違えば防げない ===")
{
    const s = game("armor-existing")
    putSpirit(s, "p1", BAARARU, 5) // Lv2
    const armored = putSpirit(s, "p2", ARMOR_PURPLE2, 2)
    const otherColor = putSpirit(s, "p2", COST2, 3) // Lv2で装甲：青
    refreshLevelAsOverrides(s)
    assert(armored.levelCostBonusContinuous === undefined, "装甲：紫で BS09-017 のLvコスト+1を防げる")
    assert(otherColor.levelCostBonusContinuous === 1, "装甲：青では紫の効果を防げずLvコスト+1")
}

console.log("=== 7. 発生源の種別：相手のスピリットの効果を受けない個体には X02（スピリット）の加算が届かない ===")
{
    const s = game("f7-source-kind")
    const x02 = putSpirit(s, "p1", X02, 1)
    setSoulCoreOn(s, "p1", x02)
    const immune = putSpirit(s, "p2", IMMUNE_SPIRIT, 2) // Lv2
    refreshLevelAsOverrides(s)
    assert(immune.levelCostBonusContinuous === undefined, "スピリットの効果を受けないコスト2にはLvコスト+3が届かない")
}

console.log("=== 8. 装甲の着脱で加算が切り替わる（再計算の順番） ===")
{
    const s = game("armor-toggle")
    const x02 = putSpirit(s, "p1", X02, 1)
    setSoulCoreOn(s, "p1", x02)
    const target = putSpirit(s, "p2", COST4_ARMOR_TOGGLE, 1) // Lv1、装甲なし
    refreshLevelAsOverrides(s)
    assert(target.levelCostBonusContinuous === 3, "Lv1（装甲なし）ではLvコスト+3")
    target.cores = 5 // Lv2になって装甲：紫が付く
    refreshLevelAsOverrides(s)
    assert(target.levelCostBonusContinuous === undefined, "Lv2で装甲：紫が付くと加算が消える")
    target.cores = 1 // Lv1に戻って装甲が外れる
    refreshLevelAsOverrides(s)
    assert(target.levelCostBonusContinuous === 3, "装甲が外れると加算が戻る")
}


console.log("=== 9. 074-1 上限：トラッシュ1枚・場3体なら1体まで（自動・対話）／0枚なら破壊しない ===")
{
    // 自動：上限1体だけ破壊し、トラッシュのスピリット1枚が手札に戻る
    const s = game("dark-cap-auto")
    const own = [putSpirit(s, "p1", VANILLA, 1), putSpirit(s, "p1", VANILLA, 1), putSpirit(s, "p1", VANILLA, 1)]
    s.players.p1.trashCards = [ARMOR_PURPLE2]
    s.players.p1.hand = [DARK]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "074を使う")
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(s.players.p1.field.spirits.length === 2, `破壊は1体まで（残り${s.players.p1.field.spirits.length}体）`)
    assert(s.players.p1.hand.includes(ARMOR_PURPLE2), "トラッシュのスピリットが手札に戻る")
    assert(!s.players.p1.hand.includes(VANILLA), "破壊したスピリットは戻らない（Q25428）")
    void own
}
{
    // 対話：1体選んだら2体目は選べない
    const s = game("dark-cap-interactive")
    s.interactiveTargets = true
    const own = [putSpirit(s, "p1", VANILLA, 1), putSpirit(s, "p1", VANILLA, 1), putSpirit(s, "p1", VANILLA, 1)]
    s.players.p1.trashCards = [ARMOR_PURPLE2]
    s.players.p1.hand = [DARK]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "074を使う（対話）")
    assert(s.pendingChoice?.kind === "target", "破壊するスピリットの選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: own[0]!.instanceId }) === null, "1体目を選ぶ")
    assert((s.pendingChoice?.selectedIds ?? []).length === 1, "1体選ばれている")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: own[1]!.instanceId }) === null, "2体目を押す")
    assert((s.pendingChoice?.selectedIds ?? []).length === 1, "上限1体なので2体目は選べない")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "これで破壊する")
    // 後半のトラッシュ回収の選択を答える
    for (let i = 0; i < 5 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "option") handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
    }
    assert(s.pendingChoice === null, "選択待ちが残らない（対話）")
    assert(s.players.p1.field.spirits.length === 2, "対話でも破壊は1体まで")
    assert(s.players.p1.hand.includes(ARMOR_PURPLE2), "トラッシュのスピリットが手札に戻る（対話）")
}
{
    // トラッシュ0枚：破壊しない（0体で終わる）
    const s = game("dark-cap-zero")
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = []
    s.players.p1.hand = [DARK]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "074を使う（トラッシュ0枚）")
    assert(s.pendingChoice === null, "選択待ちが残らない（0枚）")
    assert(s.players.p1.field.spirits.length === 2, "トラッシュにスピリットが無ければ破壊しない")
}

console.log("=== 10. 074-1 上限内：トラッシュ2枚・場2体なら2体破壊して2枚戻る（破壊したものは戻らない） ===")
{
    const s = game("dark-cap-full")
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [ARMOR_PURPLE2, COST2]
    s.players.p1.hand = [DARK]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "074を使う（2枚・2体）")
    assert(s.pendingChoice === null, "選択待ちが残らない（2枚・2体）")
    assert(s.players.p1.field.spirits.length === 0, "2体とも破壊する")
    assert(s.players.p1.hand.includes(ARMOR_PURPLE2) && s.players.p1.hand.includes(COST2), "トラッシュの2枚が手札に戻る")
    assert(!s.players.p1.hand.includes(VANILLA), "破壊したスピリットは戻らない（2枚・2体）")
}

console.log("=== 11. PB13-02 上限：相手1体・自分の場3体＋召喚で、破壊は1体まで ===")
{
    const s = game("pegas-cap")
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [PEGAS]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "PB13-02を召喚する")
    assert(s.pendingChoice === null, "選択待ちが残らない（PB13-02）")
    assert(s.players.p1.field.spirits.length === 3, `破壊は1体まで（自分の場${s.players.p1.field.spirits.length}体）`)
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリット1体が手札に戻る")
    assert(s.players.p2.hand.includes(VANILLA), "戻ったスピリットは相手の手札にある")
}

console.log("=== 12. N5＋指定アタック：validateAttack 経由でも回復状態の相手を指定できない ===")
{
    const s = game("n5-directed")
    const rinne = putSpirit(s, "p1", RINNE, 2)
    setSoulCoreOn(s, "p1", rinne)
    putSpirit(s, "p1", DENEBOLA, 1) // 自分のスピリットすべてに指定アタック
    const refreshed = putSpirit(s, "p2", VANILLA, 1)
    const rested = putSpirit(s, "p2", VANILLA, 1)
    rested.isRested = true
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(validateAttack(s, "p1", rinne.instanceId, refreshed.instanceId) !== null, "回復状態の相手は指定アタックで指定できない")
    assert(validateAttack(s, "p1", rinne.instanceId, rested.instanceId) === null, "疲労状態の相手は指定アタックで指定できる")
    assert(validateAttack(s, "p1", rinne.instanceId) === null, "通常のアタックはできる")
}

console.log("すべてのチェックに合格しました 🎉（part1393）")
