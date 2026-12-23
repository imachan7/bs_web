// smoke パート1861（BS40 u11a：F12 全体疲労の対象記録／F21 特定Lvだけの levelCostMod＋全7枚12エントリの発火）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instLevels } from "../../shared/rules"
import { summonLevels } from "../../shared/rules/summonLevelCost"
import { lastMovedOf, lastTargetsOf } from "../../server/src/logic/record"

const PHALANX = "BS40-055" // ファランクス巨人部隊（青・コスト1・闘神）
const BOAR = "BS40-058" // チェーンド・ボア（青・コスト3・爆蒼）
const STANLEY = "BS40-059" // 大地の巨人スタンレー（青・コスト4・闘神）
const KIMABEROS = "BS40-060" // 合成獣キマベロス（青・コスト5・異合/剣獣）
const ESALRED = "BS40-065" // 自動強化鎧のエサルレッド（青・コスト8・闘神）
const ROSE = "BS40-068" // 最後の薔薇水晶（紫・ネクサス・コスト4）
const RUINS = "BS40-076" // 水没都市遺跡（青・ネクサス・コスト3）

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED4 = "BS01-015" // スピノアックス（赤・コスト4・Lv1:1, Lv2:3）
const GREEN1 = "BS01-051" // フライングミラージュ（緑・コスト1・バニラ）
const PURPLE_LV2_2 = "BS01-030" // グリプ・ハンズ（紫・Lv1:1, Lv2:2）
const PURPLE_LV2_4 = "BS01-031" // デス・ハーデス（紫・Lv1:1, Lv2:4）
const PURPLE_LV3 = "BS09-017" // 蛇凰神バァラル（紫・Lv1:1, Lv2:5, Lv3:10）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const MAGIC = "BS01-116" // マジック

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PHALANX).name === "ファランクス巨人部隊" && getCard(PHALANX).type === "spirit", "PHALANX確認")
    assert(getCard(BOAR).name === "チェーンド・ボア" && getCard(BOAR).family.includes("爆蒼"), "BOAR確認")
    assert(getCard(STANLEY).name === "大地の巨人スタンレー" && getCard(STANLEY).cost === 4, "STANLEY確認")
    assert(getCard(KIMABEROS).name === "合成獣キマベロス" && getCard(KIMABEROS).family.includes("異合"), "KIMABEROS確認")
    assert(getCard(ESALRED).name === "自動強化鎧のエサルレッド" && getCard(ESALRED).cost === 8, "ESALRED確認")
    assert(getCard(ROSE).name === "最後の薔薇水晶" && getCard(ROSE).type === "nexus", "ROSE確認")
    assert(getCard(RUINS).name === "水没都市遺跡" && getCard(RUINS).type === "nexus", "RUINS確認")
    assert(getCard(RED1).cost === 1 && getCard(RED4).cost === 4 && getCard(RED4).levels[1]!.cores === 3 && getCard(GREEN1).colors.includes("green"), "補助カード確認")
    assert(getCard(PURPLE_LV2_2).levels[1]!.cores === 2 && getCard(PURPLE_LV2_4).levels[1]!.cores === 4, "紫Lv2確認")
    assert(getCard(PURPLE_LV3).levels[2]!.cores === 10 && getCard(ULT4).type === "ultimate" && getCard(MAGIC).type === "magic", "紫Lv3・U・マジック確認")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED1)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED1)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F12 + BS40-059（動く）：コスト3以下2体が回復状態なら2体疲労＆2枚破棄 ===")
{
    const s = game("f12-ok")
    const e1 = putSpirit(s, "p2", RED1, 1, false)
    const e2 = putSpirit(s, "p2", RED1, 1, false)
    s.players.p1.hand = [STANLEY]
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(e1.isRested && e2.isRested, "コスト3以下の相手2体が疲労する")
    assert(s.players.p2.deck.length === deckBefore - 2, `実際に疲労した2体ぶん2枚破棄（残${s.players.p2.deck.length}）`)
}

console.log("=== 2. F12 + BS40-059（動かない・一部除外）：既疲労・コスト4・アルティメットは数えない ===")
{
    const s = game("f12-partial")
    const fresh = putSpirit(s, "p2", RED1, 1, false)
    const alreadyRested = putSpirit(s, "p2", RED1, 1, true)
    const cost4 = putSpirit(s, "p2", RED4, 1, false)
    const ult = putUltimate(s, "p2", ULT4, 1, false)
    s.players.p1.hand = [STANLEY]
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(fresh.isRested && alreadyRested.isRested, "コスト1の回復個体だけ新たに疲労")
    assert(!cost4.isRested && !ult.isRested, "コスト4スピリットとアルティメットは疲労しない")
    assert(s.players.p2.deck.length === deckBefore - 1, `実際に疲労した1体ぶん1枚だけ破棄（残${s.players.p2.deck.length}）`)

    // F12 直接検証：exhaust all:true が recordTargets（lastTargets）にも実際に疲労した個体だけを記録する
    const s2 = game("f12-targets")
    const tFresh = putSpirit(s2, "p2", RED1, 1, false)
    putSpirit(s2, "p2", RED1, 1, true)
    resolveAction(s2, "p1", null, { type: "exhaust", count: 1, all: true, filter: { cost: { max: 3 } } })
    assert(lastTargetsOf(s2).length === 1 && lastTargetsOf(s2)[0] === tFresh.instanceId, "exhaust all:true が実際に疲労した1体を lastTargets に記録する")
    assert(lastMovedOf(s2).length === 1 && lastMovedOf(s2)[0] === RED1, "exhaust all:true が実際に疲労した1体を lastMoved に記録する")
}

console.log("=== 3. F21 + BS40-068-e2（動く）：1枚でLv2コスト-1（Q22796）、2枚で-2＆下限1（Q22795） ===")
{
    const s = game("f21-ok")
    putNexus(s, "p1", ROSE, 1) // Lv2
    const p2 = putSpirit(s, "p1", PURPLE_LV2_2, 1) // 元 Lv1:1, Lv2:2 → Lv2:1
    const p4 = putSpirit(s, "p1", PURPLE_LV2_4, 3) // 元 Lv1:1, Lv2:4 → Lv2:3
    const p3 = putSpirit(s, "p1", PURPLE_LV3, 9) // 元 Lv1:1, Lv2:5, Lv3:10 → Lv2:4, Lv3:10
    assert(currentLevel(p2).level === 2, "コア1個でLv2になる（Q22796）")
    assert(currentLevel(p4).level === 2, "Lv2コスト4が3になりコア3個でLv2")
    assert(instLevels(p3).find((l) => l.level === 2)!.cores === 4, "Lv2コスト5が4になる")
    assert(instLevels(p3).find((l) => l.level === 1)!.cores === 1, "Lv1コストは変わらない")
    assert(instLevels(p3).find((l) => l.level === 3)!.cores === 10 && currentLevel(p3).level === 2, "Lv3コストは変わらない")
    assert(summonLevels(s, "p1", getCard(PURPLE_LV2_2)).find((l) => l.level === 2)!.cores === 1, "召喚時のLv表にも反映")

    // 2枚目配置で重ね掛け -2＆下限1（Q22795）
    putNexus(s, "p1", ROSE, 1)
    p4.cores = 2
    refreshLevelAsOverrides(s)
    assert(instLevels(p4).find((l) => l.level === 2)!.cores === 2 && currentLevel(p4).level === 2, "2枚でLv2コスト4→2（Q22795）")
    assert(instLevels(p2).find((l) => l.level === 2)!.cores === 1, "2枚でもLv2コスト2→1止まりで0にならない（Q22795）")
}

console.log("=== 4. F21 + BS40-068-e2（動かない）：Lv1時・紫以外・相手側には効かない ===")
{
    const s = game("f21-ng")
    const nx = putNexus(s, "p1", ROSE, 0) // Lv1
    const p2 = putSpirit(s, "p1", PURPLE_LV2_2, 1)
    const red = putSpirit(s, "p1", RED4, 2) // 赤・元Lv2コスト3
    const oppPurple = putSpirit(s, "p2", PURPLE_LV2_2, 1)
    assert(currentLevel(p2).level === 1, "ネクサスLv1では効かない")

    nx.cores = 1 // Lv2に上げる
    refreshLevelAsOverrides(s)
    assert(currentLevel(p2).level === 2, "自分の紫には効く")
    assert(currentLevel(red).level === 1, "紫以外のスピリットには効かない")
    assert(currentLevel(oppPurple).level === 1, "相手の紫スピリットには効かない")
}

console.log("=== 5. BS40-068-e1：相手のアタックでライフ減少時、相手スピリット/アルティメットのコア1個をトラッシュへ ===")
{
    const s = game("068-e1")
    putNexus(s, "p1", ROSE, 0) // Lv1でも有効
    const attacker = putUltimate(s, "p2", ULT4, 3, false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    const trashBefore = s.players.p2.trashCores
    takeLifeAndResolve(s, "p1")
    assert(attacker.cores === 2 && s.players.p2.trashCores === trashBefore + 1, "相手アルティメットのコア1個が相手のトラッシュへ置かれる")
}

console.log("=== 6. BS40-055：相手破壊時、相手デッキ上1枚破棄→スピリットなら疲労残存／マジックなら破壊 ===")
{
    const s1 = game("055-ok")
    const ph1 = putSpirit(s1, "p1", PHALANX, 1, false)
    s1.players.p2.deck.unshift(RED1)
    destroySpirit(s1, "p1", ph1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s1.players.p1.field.spirits.includes(ph1) && ph1.isRested, "スピリット破棄で疲労状態で残る")

    const s2 = game("055-ng")
    const ph2 = putSpirit(s2, "p1", PHALANX, 1, false)
    s2.players.p2.deck.unshift(MAGIC)
    const deckBefore = s2.players.p2.deck.length
    destroySpirit(s2, "p1", ph2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p2.deck.length === deckBefore - 1, "マジックでも1枚は破棄する")
    assert(!s2.players.p1.field.spirits.includes(ph2), "マジック破棄では残らず破壊される")
}

console.log("=== 7. BS40-058：相手破壊時、系統「爆蒼」の自分スピリット数ぶん相手デッキ破棄 ===")
{
    const s = game("058-ok")
    const b1 = putSpirit(s, "p1", BOAR, 1)
    putSpirit(s, "p1", BOAR, 1) // 自身含め2体
    const deckBefore = s.players.p2.deck.length
    destroySpirit(s, "p1", b1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p2.deck.length === deckBefore - 2, `爆蒼2体ぶん2枚破棄（残${s.players.p2.deck.length}）`)
}

console.log("=== 8. BS40-060：煌臨（異合/剣獣）＋煌臨時（コスト4以下破壊＋緑スピリットありで回復） ===")
{
    const s = game("060-ok")
    const host = putSpirit(s, "p1", KIMABEROS, 2, true) // 異合/剣獣・疲労状態
    putSpirit(s, "p1", GREEN1, 1) // 緑スピリットあり
    const oppUlt = putUltimate(s, "p2", ULT4, 2) // コスト4アルティメット
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KIMABEROS]
    s.phase = "attack"
    const atk = putSpirit(s, "p1", RED1, 1, false)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `煌臨が通る: ${err}`)
    assert(!s.players.p2.field.ultimates.includes(oppUlt), "コスト4以下の相手アルティメットを破壊")
    assert(!host.isRested, "緑スピリットがいるので煌臨したスピリットが回復する")
}

console.log("=== 9. BS40-065：煌臨（青＆コスト5以上）＋煌臨時（5枚破棄＆マジックでソウルコア回収）＋Lv2破壊時残存 ===")
{
    const s = game("065-ok")
    const host = putSpirit(s, "p1", KIMABEROS, 2, false) // 青・コスト5（Lv2になるコア2個）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [ESALRED]
    s.players.p2.deck.unshift(RED1, MAGIC, RED1, RED1, RED1)
    s.phase = "attack"
    const atk = putSpirit(s, "p1", RED1, 1, false)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const deckBefore = s.players.p2.deck.length
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `煌臨が通る: ${err}`)
    assert(s.players.p2.deck.length === deckBefore - 5, "相手デッキを上から5枚破棄")
    assert(host.soulCoreOn === true, "マジック破棄でトラッシュのソウルコアを自身に置く")

    // Lv2破壊時：相手デッキ3枚破棄して疲労状態で残る
    const deckBefore2 = s.players.p2.deck.length
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p2.deck.length === deckBefore2 - 3, "相手デッキを3枚破棄")
    assert(s.players.p1.field.spirits.includes(host) && host.isRested, "疲労状態でフィールドに残る")
}

console.log("=== 10. BS40-076：闘神アタック時コアブースト（Lv2）＋エンドステップ闘神すべて回復 ===")
{
    const s = game("076-ok")
    putNexus(s, "p1", RUINS, 2) // Lv2
    const t1 = putSpirit(s, "p1", PHALANX, 1, false) // 闘神
    const t2 = putSpirit(s, "p1", STANLEY, 1, true) // 闘神・疲労状態
    const other = putSpirit(s, "p1", RED1, 1, true) // 闘神でない・疲労状態
    s.phase = "attack"
    const totalCoresBefore = t1.cores + t2.cores + other.cores
    handleAction(s, "p1", { type: "attack", instanceId: t1.instanceId })
    assert(t1.cores + t2.cores + other.cores === totalCoresBefore + 1, "闘神アタック時にボイドからコア1個を自分スピリットへ")

    // バトルを終えてエンドステップへ
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    const endErr = handleAction(s, "p1", { type: "endTurn" })
    assert(endErr === null, `エンドステップ遷移: ${endErr}`)
    assert(!t1.isRested && !t2.isRested, `自分のエンドステップに闘神すべてが回復する (t1=${t1.isRested}, t2=${t2.isRested})`)
    assert(other.isRested, "闘神でないスピリットは回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1861）")
