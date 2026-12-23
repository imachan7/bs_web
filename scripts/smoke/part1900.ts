// smoke パート1900（BS41 u15：BS41-074・BS41-RV003・BS41-RV004 と 4部品）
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
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { notifyKourinOriginDiscarded } from "../../server/src/logic/keywords/kourinOriginEffect"
import { summonMinCores } from "../../shared/rules/summonLevelCost"

const SHED = "BS41-074" // 巨大蛇の抜け殻（紫・ネクサス・コスト4）
const PANDEMIUM = "BS41-RV003" // 魔界七将パンデミウム（紫・コスト5・魔神/妖蛇）
const BAARU_RV = "BS41-RV004" // 蛇凰神バァラル（紫・コスト10・虚神/妖蛇）
const BAARU_OLD = "BS09-017" // 蛇凰神バァラル（旧・levelCostMod 相手スピリット+1）
const ULT_BAARU = "BS27-052" // アルティメット・バァラル（紫・アルティメット・levelCostUp +2）
const PYTHON = "BS01-034" // バイ・パイソン（紫・コスト3・妖蛇）
const GAS_OWL = "BS31-013" // ガスミミズク（紫・コスト1・霊獣・相手による消滅/破壊時コア1除去）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BIG_RED = "BS01-001" // ゴラドン（赤・BP高め）
const ULT_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const ARMOR_P = "P14-10" // タンク・モービル・チャーチル（白・【超装甲：紫】）
const STAY_SPIRIT = "BS19-X02" // 紫・コスト8・Lv3=5コア・下のカード破棄で破壊/バウンスから残る
const TITUS = "BS40-X06" // タイタス・エル・グランデ（青・煌臨元破棄）
const JAZZ = "BS40-019" // ジャズワース（アタック時 pay コストで煌臨元破棄）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHED).name === "巨大蛇の抜け殻" && getCard(SHED).type === "nexus", "BS41-074確認")
    assert(getCard(PANDEMIUM).name === "魔界七将パンデミウム" && getCard(PANDEMIUM).cost === 5, "BS41-RV003確認")
    assert(getCard(BAARU_RV).name === "蛇凰神バァラル" && getCard(BAARU_RV).cost === 10, "BS41-RV004確認")
    assert(getCard(BAARU_OLD).name === "蛇凰神バァラル" && getCard(BAARU_OLD).type === "spirit", "BS09-017確認")
    assert(getCard(ULT_BAARU).name === "アルティメット・バァラル" && getCard(ULT_BAARU).type === "ultimate", "BS27-052確認")
    assert(getCard(PYTHON).name === "バイ・パイソン" && getCard(PYTHON).family.includes("妖蛇"), "BS01-034確認")
    assert(getCard(GAS_OWL).name === "ガスミミズク" && getCard(GAS_OWL).colors.includes("purple"), "BS31-013確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002確認")
    assert(getCard(ULT_DRAG).type === "ultimate", "BS24-058確認")
    assert(getCard(ARMOR_P).name === "タンク・モービル・チャーチル", "P14-10確認")
    assert(getCard(STAY_SPIRIT).cost === 8 && getCard(STAY_SPIRIT).colors.includes("purple"), "BS19-X02確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins && kourinOrigins.length > 0) inst.kourinOrigins = [...kourinOrigins]
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS41-074-e1（巨大蛇の抜け殻）：相手による妖蛇の離場（破壊/消滅/バウンス/バトル破壊/同時離場） ===")
{
    // 破壊・消滅・手札バウンス・デッキ下バウンスでそれぞれ1枚ドロー
    const s1 = game("shed-destroy")
    putNexus(s1, "p1", SHED, 0)
    putSpirit(s1, "p1", PYTHON, 1)
    const opp = putSpirit(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", opp, { type: "destroy", count: 1 })
    assert(s1.players.p1.hand.length === 1, `破壊で1枚ドロー: ${s1.players.p1.hand.length}`)

    const s2 = game("shed-vanish")
    putNexus(s2, "p1", SHED, 0)
    putSpirit(s2, "p1", PYTHON, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "spread", count: 1 })
    assert(s2.players.p1.hand.length === 1, `消滅で1枚ドロー: ${s2.players.p1.hand.length}`)

    const s3 = game("shed-bounce-hand")
    putNexus(s3, "p1", SHED, 0)
    putSpirit(s3, "p1", PYTHON, 1)
    const opp3 = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3, { type: "return", to: "hand", count: 1 })
    // 手札に戻ったバイ・パイソン(1)＋ドロー(1)＝2枚
    assert(s3.players.p1.hand.length === 2, `手札バウンスで1枚ドロー（戻った1枚+ドロー1枚=2）: ${s3.players.p1.hand.length}`)

    const s4 = game("shed-bounce-deck")
    putNexus(s4, "p1", SHED, 0)
    putSpirit(s4, "p1", PYTHON, 1)
    const opp4 = putSpirit(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", opp4, { type: "return", to: "deckBottom", count: 1 })
    assert(s4.players.p1.hand.length === 1, `デッキ下バウンスで1枚ドロー: ${s4.players.p1.hand.length}`)
}
{
    // BP比べのバトル破壊でも1枚ドロー（byOpponentOnly はバトル破壊を含む）
    const s = game("shed-battle")
    s.phase = "attack"
    putNexus(s, "p1", SHED, 0)
    const snake = putSpirit(s, "p1", PYTHON, 1) // BP2000
    const blocker = putSpirit(s, "p2", STAY_SPIRIT, 1) // BP6000
    assert(handleAction(s, "p1", { type: "attack", instanceId: snake.instanceId }) === null, "妖蛇がアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "高BPでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ2パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ2パス(p1)")
    // バトル破壊で1枚（バイ・パイソンのアタック時1枚＋抜け殻1枚＝2枚）
    assert(!s.players.p1.field.spirits.includes(snake), "妖蛇がバトル破壊された")
    assert(s.players.p1.hand.length === 2, `バトル破壊でもドロー（アタック時1+抜け殻1=2）: ${s.players.p1.hand.length}`)
}
{
    // 同時2体離場（破壊・バウンス）は1回（1枚ドロー）だけ
    const s1 = game("shed-simul-destroy")
    putNexus(s1, "p1", SHED, 0)
    putSpirit(s1, "p1", PYTHON, 1)
    putSpirit(s1, "p1", PYTHON, 1)
    const oppD = putSpirit(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", oppD, { type: "destroy", count: 2 })
    assert(s1.players.p1.hand.length === 1, `同時2体破壊でも1枚ドロー: ${s1.players.p1.hand.length}`)

    const s2 = game("shed-simul-bounce")
    putNexus(s2, "p1", SHED, 0)
    putSpirit(s2, "p1", PYTHON, 1)
    putSpirit(s2, "p1", PYTHON, 1)
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "return", to: "deckBottom", count: 2 })
    assert(s2.players.p1.hand.length === 1, `同時2体バウンスでも1枚ドロー: ${s2.players.p1.hand.length}`)
}
{
    // 動かない場面：自分の効果／系統違い
    const s1 = game("shed-own-effect")
    putNexus(s1, "p1", SHED, 0)
    const a = putSpirit(s1, "p1", PYTHON, 1)
    destroySpirit(s1, "p1", a.instanceId, "destroy", { sourcePid: "p1" })
    assert(s1.players.p1.hand.length === 0, "自分の破壊ではドローしない")

    const s2 = game("shed-own-bounce")
    putNexus(s2, "p1", SHED, 0)
    const src = putSpirit(s2, "p1", VANILLA, 1)
    putSpirit(s2, "p1", PYTHON, 1)
    resolveAction(s2, "p1", src, { type: "return", to: "deckBottom", side: "own", count: 1, filter: { family: "妖蛇" } })
    assert(s2.players.p1.hand.length === 0, "自分の効果によるバウンスではドローしない")

    const s3 = game("shed-non-youja")
    putNexus(s3, "p1", SHED, 0)
    putSpirit(s3, "p1", GAS_OWL, 1) // 霊獣（妖蛇でない）
    const opp = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1 })
    assert(s3.players.p1.hand.length === 0, "妖蛇以外ではドローしない")
}

console.log("=== 2. BS41-074-e2（巨大蛇の抜け殻 Lv2 自分エンドステップ）：バァラル破棄で相手コア1除去 ===")
{
    // 動く（対話で発動）
    const s = game("shed-e2-works", true)
    s.phase = "attack"
    putNexus(s, "p1", SHED, 1) // Lv2
    s.players.p1.hand = [BAARU_OLD]
    const opp = putSpirit(s, "p2", VANILLA, 2)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップへ進む")
    assert(s.pendingChoice?.kind === "option", `Lv2エンドステップの任意確認が出る: ${s.pendingChoice?.kind}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "発動する")
    if (s.pendingChoice?.cardIndices !== undefined) {
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices[0]! }) === null, "バァラルを選ぶ")
    }
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "相手スピリットを選ぶ")
    }
    assert(s.pendingChoice === null, "選択完了")
    assert(s.players.p1.trashCards.includes(BAARU_OLD), "バァラルがトラッシュに破棄された")
    assert(opp.cores === 1, `相手スピリットのコアが1個減った: ${opp.cores}`)
}
{
    // 動く（任意を断る）
    const s = game("shed-e2-decline", true)
    s.phase = "attack"
    putNexus(s, "p1", SHED, 1)
    s.players.p1.hand = [BAARU_RV]
    const opp = putSpirit(s, "p2", VANILLA, 2)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップへ")
    assert(s.pendingChoice?.kind === "option", "任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "断る")
    assert(s.players.p1.hand.includes(BAARU_RV), "断ったので手札に残る")
    assert(opp.cores === 2, "断ったのでコアは減らない")
}
{
    // 動かない：Lv1／手札がアルティメット・バァラルのみ／相手スピリット不在
    const s1 = game("shed-e2-lv1", true)
    s1.phase = "attack"
    putNexus(s1, "p1", SHED, 0) // Lv1
    s1.players.p1.hand = [BAARU_OLD]
    putSpirit(s1, "p2", VANILLA, 2)
    assert(handleAction(s1, "p1", { type: "endTurn" }) === null, "エンドステップへ")
    assert(s1.pendingChoice === null && s1.players.p1.hand.includes(BAARU_OLD), "Lv1では発揮しない")

    const s2 = game("shed-e2-ult-baaru", true)
    s2.phase = "attack"
    putNexus(s2, "p1", SHED, 1) // Lv2
    s2.players.p1.hand = [ULT_BAARU] // アルティメットカード（スピリットでない）
    putSpirit(s2, "p2", VANILLA, 2)
    assert(handleAction(s2, "p1", { type: "endTurn" }) === null, "エンドステップへ")
    assert(s2.pendingChoice === null && s2.players.p1.hand.includes(ULT_BAARU), "アルティメットのバァラルは破棄できない")

    const s3 = game("shed-e2-no-target", true)
    s3.phase = "attack"
    putNexus(s3, "p1", SHED, 1)
    s3.players.p1.hand = [BAARU_OLD]
    // 相手スピリットなし（後段が解決できない）
    assert(handleAction(s3, "p1", { type: "endTurn" }) === null, "エンドステップへ")
    assert(s3.pendingChoice === null && s3.players.p1.hand.includes(BAARU_OLD), "後段対象が無ければコストを払えない")
}

console.log("=== 3. BS41-RV003-e1（パンデミウム 煌臨元）：自分の効果で破棄されたとき相手手札1枚ランダム破棄 ===")
{
    // ホスト自身の効果で破棄 → 相手手札1枚破棄
    const s = game("pan-origin-host")
    const titus = putSpirit(s, "p1", TITUS, 3, [PANDEMIUM])
    s.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s, "p1", titus, {
        type: "moveKourinOrigin",
        source: { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" },
        dest: { to: "trash" },
    })
    assert(s.players.p1.trashCards.includes(PANDEMIUM), "パンデミウムが破棄された")
    assert(s.players.p2.hand.length === 1, `ホスト効果破棄で相手手札1枚破棄: ${s.players.p2.hand.length}`)
}
{
    // 自分の別スピリットの効果で破棄 → 相手手札1枚破棄（discardedByHost との差）
    const s = game("pan-origin-other-own")
    const host = putSpirit(s, "p1", TITUS, 3, [PANDEMIUM])
    const other = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s, "p1", other, {
        type: "moveKourinOrigin",
        source: { from: "kourinOrigin", host: "ownAll", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" },
        dest: { to: "trash" },
    })
    assert(s.players.p1.trashCards.includes(PANDEMIUM) && host.kourinOrigins === undefined, "別スピリット効果で破棄")
    assert(s.players.p2.hand.length === 1, `自分の別カード効果でも相手手札1枚破棄: ${s.players.p2.hand.length}`)
}
{
    // ホスト効果のコスト（「〜することで」）で破棄 → 相手手札1枚破棄
    const s = game("pan-origin-cost")
    s.phase = "attack"
    const jazz = putSpirit(s, "p1", JAZZ, 2, [PANDEMIUM])
    putSpirit(s, "p2", VANILLA, 4)
    s.players.p2.hand = [VANILLA, BIG_RED]
    assert(handleAction(s, "p1", { type: "attack", instanceId: jazz.instanceId }) === null, "ジャズワースがアタック")
    assert(s.players.p1.trashCards.includes(PANDEMIUM), "コストで破棄された")
    assert(s.players.p2.hand.length === 1, `コスト破棄でも相手手札1枚破棄: ${s.players.p2.hand.length}`)
}
{
    // 動かない：相手の効果で破棄／ホスト離場に同行
    const s1 = game("pan-origin-opp-effect")
    const host1 = putSpirit(s1, "p1", TITUS, 3, [PANDEMIUM])
    const opp = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p2.hand = [VANILLA, BIG_RED]
    delete host1.kourinOrigins
    s1.players.p1.trashCards.push(PANDEMIUM)
    notifyKourinOriginDiscarded(s1, "p1", host1, PANDEMIUM, "p2", opp, "spirit")
    assert(s1.players.p1.trashCards.includes(PANDEMIUM), "相手効果で破棄された")
    assert(s1.players.p2.hand.length === 2, `相手の効果による破棄では発揮しない: ${s1.players.p2.hand.length}`)

    const s2 = game("pan-origin-leave")
    const host = putSpirit(s2, "p1", TITUS, 3, [PANDEMIUM])
    s2.players.p2.hand = [VANILLA, BIG_RED]
    destroySpirit(s2, "p1", host.instanceId, "destroy")
    assert(s2.players.p1.trashCards.includes(PANDEMIUM), "離場に同行してトラッシュへ")
    assert(s2.players.p2.hand.length === 2, "ホスト離場同行では発揮しない")
}

console.log("=== 4. BS41-RV003-e2（召喚時：疲労状態の相手スピリット/アルティメット1体破壊） ===")
{
    // 疲労スピリットを破壊、回復スピリットは残る
    const s = game("pan-e2-spirit")
    s.phase = "main"
    s.players.p1.hand = [PANDEMIUM]
    const rested = putSpirit(s, "p2", VANILLA, 1)
    rested.isRested = true
    const active = putSpirit(s, "p2", BIG_RED, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "パンデミウム召喚")
    assert(!s.players.p2.field.spirits.includes(rested), "疲労スピリットが破壊された")
    assert(s.players.p2.field.spirits.includes(active), "回復スピリットは破壊されない")
}
{
    // 疲労アルティメットも破壊できる
    const s = game("pan-e2-ultimate")
    s.phase = "main"
    s.players.p1.hand = [PANDEMIUM]
    const ult = putSpirit(s, "p2", ULT_DRAG, 3)
    ult.isRested = true
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "パンデミウム召喚(U対象)")
    assert(!s.players.p2.field.ultimates.includes(ult), "疲労アルティメットが破壊された")
}

console.log("=== 5. BS41-RV003-e3（Lv2・3：相手の効果で紫スピリット離場時ハンデス／自身離場・残る・バトル破壊） ===")
{
    // 破壊・消滅・バウンスでそれぞれ1枚ハンデス
    for (const [label, action] of [
        ["破壊", { type: "destroy", count: 1, filter: { nameContains: "バイ・パイソン" } }],
        ["消滅", { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "spread", count: 1, filter: { nameContains: "バイ・パイソン" } }],
        ["バウンス", { type: "return", to: "hand", count: 1, filter: { nameContains: "バイ・パイソン" } }],
    ] as const) {
        const s = game(`pan-e3-${label}`)
        putSpirit(s, "p1", PANDEMIUM, 3) // Lv2
        putSpirit(s, "p1", PYTHON, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p2.hand = [VANILLA, BIG_RED]
        resolveAction(s, "p2", opp, action as any)
        assert(s.players.p2.hand.length === 1, `${label}で相手手札1枚破棄: ${s.players.p2.hand.length}`)
    }
}
{
    // パンデミウム自身が相手の効果で離れるときも発揮（Q6604：破壊・バウンス両方）
    const s1 = game("pan-e3-self-destroy")
    putSpirit(s1, "p1", PANDEMIUM, 3) // Lv2
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s1, "p2", opp1, { type: "destroy", count: 1 })
    assert(s1.players.p2.hand.length === 1, `自身破壊でもハンデス（Q6604）: ${s1.players.p2.hand.length}`)

    const s2 = game("pan-e3-self-bounce")
    putSpirit(s2, "p1", PANDEMIUM, 3) // Lv2
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s2, "p2", opp2, { type: "return", to: "hand", count: 1 })
    assert(s2.players.p2.hand.length === 1, `自身バウンスでもハンデス（Q6604）: ${s2.players.p2.hand.length}`)
}
{
    // 同時2体離場は1枚だけ／「残る」効果で場に残ったら発揮しない
    const s1 = game("pan-e3-simul")
    putSpirit(s1, "p1", PANDEMIUM, 3)
    putSpirit(s1, "p1", PYTHON, 1)
    putSpirit(s1, "p1", PYTHON, 1)
    const oppS = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p2.hand = [VANILLA, BIG_RED, PYTHON]
    resolveAction(s1, "p2", oppS, { type: "destroy", count: 2, filter: { nameContains: "バイ・パイソン" } })
    assert(s1.players.p2.hand.length === 2, `同時2体離場でも1枚だけ破棄: ${s1.players.p2.hand.length}`)

    // 残る（破壊・バウンスとも）では発揮しない（破壊は対話で「残る」を先に解決する）
    const s2 = game("pan-e3-stay-destroy", true)
    putSpirit(s2, "p1", PANDEMIUM, 3)
    const stay = putSpirit(s2, "p1", STAY_SPIRIT, 1)
    stay.underCards = [VANILLA]
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { cost: { min: 8 } } })
    if (s2.pendingChoice?.kind === "option") {
        const stayOpt = s2.pendingChoice.options?.find((o) => o.includes("残る"))
        assert(stayOpt !== undefined, `順番選択にBS19-X02が出る: ${JSON.stringify(s2.pendingChoice.options)}`)
        assert(handleAction(s2, s2.pendingChoice.pid, { type: "resolveChoice", option: stayOpt! }) === null, "「残る」を先に解決する")
    }
    if (s2.pendingChoice?.kind === "option") {
        assert(handleAction(s2, s2.pendingChoice.pid, { type: "resolveChoice", option: s2.pendingChoice.options![0]! }) === null, "下のカード破棄で場に残る")
    }
    assert(s2.pendingChoice === null, "破壊残存の選択完了")
    assert(s2.players.p1.field.spirits.includes(stay), "下のカード破棄で場に残った（破壊）")
    assert(s2.players.p2.hand.length === 2, `場に残ったのでハンデスしない（破壊）: ${s2.players.p2.hand.length}`)

    const s3 = game("pan-e3-stay-bounce")
    putSpirit(s3, "p1", PANDEMIUM, 3)
    const stay2 = putSpirit(s3, "p1", STAY_SPIRIT, 1)
    stay2.underCards = [VANILLA]
    const opp2 = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s3, "p2", opp2, { type: "return", to: "hand", count: 1, filter: { cost: { min: 8 } } })
    assert(s3.players.p1.field.spirits.includes(stay2), "下のカード破棄で場に残った（バウンス）")
    assert(s3.players.p2.hand.length === 2, `場に残ったのでハンデスしない（バウンス）: ${s3.players.p2.hand.length}`)
}
{
    // 動かない：BP比べのバトル破壊／Lv1／紫以外のスピリット
    const s1 = game("pan-e3-battle")
    s1.phase = "attack"
    putSpirit(s1, "p1", PANDEMIUM, 3) // Lv2
    const snake = putSpirit(s1, "p1", PYTHON, 1) // BP2000
    const blocker = putSpirit(s1, "p2", STAY_SPIRIT, 1) // BP6000
    s1.players.p2.hand = [VANILLA, BIG_RED]
    assert(handleAction(s1, "p1", { type: "attack", instanceId: snake.instanceId }) === null, "アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "F1p2")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "F1p1")
    assert(handleAction(s1, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "F2p2")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "F2p1")
    assert(!s1.players.p1.field.spirits.includes(snake), "バトル破壊された")
    assert(s1.players.p2.hand.length === 2, `バトル破壊では発揮しない: ${s1.players.p2.hand.length}`)

    const s2 = game("pan-e3-lv1")
    putSpirit(s2, "p1", PANDEMIUM, 1) // Lv1
    putSpirit(s2, "p1", PYTHON, 1)
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "バイ・パイソン" } })
    assert(s2.players.p2.hand.length === 2, "Lv1ではハンデスしない")

    const s3 = game("pan-e3-non-purple")
    putSpirit(s3, "p1", PANDEMIUM, 3) // Lv2
    putSpirit(s3, "p1", VANILLA, 1) // 赤
    const opp3 = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p2.hand = [VANILLA, BIG_RED]
    resolveAction(s3, "p2", opp3, { type: "destroy", count: 1, filter: { color: "red" } })
    assert(s3.players.p2.hand.length === 2, "紫以外ではハンデスしない")
}

console.log("=== 6. BS41-RV004-e1/e3（蛇凰神バァラル 煌臨＋煌臨時：相手リザーブ全トラッシュ） ===")
{
    // 自分アタックステップ：コスト6以上＆Lv3に煌臨 → 相手リザーブ全コア（ソウルコア含む）が相手トラッシュへ
    const s = game("baaru-kourin-own-atk")
    s.phase = "attack"
    const host = putSpirit(s, "p1", STAY_SPIRIT, 5) // コスト8・Lv3
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [BAARU_RV]
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.reserve = 5
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.trashCores = 0
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→自分にフラッシュ権")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null,
        "コスト8・Lv3に煌臨できる",
    )
    assert(host.cardId === BAARU_RV, "ホストが蛇凰神バァラルになった")
    const soulZone = (pid: PlayerId) => s.players[pid].soulCore?.zone
    assert(soulZone("p1") === "trash", "自分のソウルコアがトラッシュに置かれた")
    assert(s.players.p2.reserve === 0, `相手リザーブが空になった: ${s.players.p2.reserve}`)
    assert(s.players.p2.trashCores === 5, `相手リザーブ5個が相手トラッシュへ: ${s.players.p2.trashCores}`)
    assert(soulZone("p2") === "trash", "相手リザーブのソウルコアも相手トラッシュへ")
}
{
    // 相手アタックステップでも煌臨できる／Lv2やコスト5には煌臨できない
    const s = game("baaru-kourin-opp-atk")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const hostLv3 = putSpirit(s, "p1", STAY_SPIRIT, 5) // コスト8・Lv3
    const hostLv2 = putSpirit(s, "p1", STAY_SPIRIT, 3) // コスト8・Lv2
    const hostCost5 = putSpirit(s, "p1", PANDEMIUM, 5) // コスト5・Lv3
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BAARU_RV]
    s.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLv2.instanceId }) !== null, "Lv2には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostCost5.instanceId }) !== null, "コスト5には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLv3.instanceId }) === null, "相手アタックステップでもコスト8・Lv3に煌臨できる")
}

console.log("=== 7. BS41-RV004-e2（トラッシュから戻る：同ターン2回・複数枚を1枚ずつ対話・非妖蛇は不発） ===")
{
    // 同ターン2回戻せる（ターン1制限なし）
    const s = game("baaru-trash-twice")
    const y1 = putSpirit(s, "p1", PYTHON, 1)
    const y2 = putSpirit(s, "p1", PYTHON, 1)
    s.players.p1.trashCards = [BAARU_RV]
    destroySpirit(s, "p1", y1.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.players.p1.hand.includes(BAARU_RV), "1回目の妖蛇破壊でトラッシュから戻る")
    // もう1度トラッシュに置いて同ターン2回目
    s.players.p1.hand = []
    s.players.p1.trashCards.push(BAARU_RV)
    destroySpirit(s, "p1", y2.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.players.p1.hand.includes(BAARU_RV), "同じターン2回目もトラッシュから戻せる")
}
{
    // トラッシュに同名2枚あるとき、対話モードで1枚ずつ確認が出て両方戻せる（1枚断り・1枚戻しも確認）
    const s = game("baaru-trash-multi-interactive", true)
    const y = putSpirit(s, "p1", PYTHON, 1)
    s.players.p1.trashCards = [BAARU_RV, BAARU_RV]
    destroySpirit(s, "p1", y.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.pendingChoice?.kind === "option", "1枚目の戻す確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "1枚目を戻す")
    assert(s.pendingChoice?.kind === "option", "2枚目の戻す確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "2枚目は断る")
    assert(s.pendingChoice === null, "確認完了")
    assert(s.players.p1.hand.filter((c) => c === BAARU_RV).length === 1, "1枚だけ手札に戻った")
    assert(s.players.p1.trashCards.filter((c) => c === BAARU_RV).length === 1, "断った1枚はトラッシュに残る")
}
{
    // 動かない：妖蛇でないスピリット破壊では戻らない
    const s = game("baaru-trash-non-youja")
    const non = putSpirit(s, "p1", GAS_OWL, 1)
    s.players.p1.trashCards = [BAARU_RV]
    destroySpirit(s, "p1", non.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s.players.p1.hand.includes(BAARU_RV), "妖蛇以外では戻らない")
}

console.log("=== 8. BS41-RV004-e4（Lv2・3：相手スピリット/アルティメットLvコスト+1・Q6607・Q6610・Q6611） ===")
{
    // 相手スピリット＆アルティメットの召喚時最小コア+1・場でのLvコスト+1・【超装甲：紫】の挙動（Q6607）
    const s = game("baaru-e4-lv-and-armor")
    putSpirit(s, "p1", BAARU_RV, 3) // Lv2
    const oppSp = putSpirit(s, "p2", PYTHON, 2) // 素Lv1=1, Lv2=2 → +1でLv1=2, Lv2=3
    const oppUlt = putSpirit(s, "p2", ULT_DRAG, 2) // 素Lv3=1, Lv4=3 → +1でLv3=2, Lv4=4
    const oppArmor = putSpirit(s, "p2", ARMOR_P, 1) // 【超装甲：紫】→ 場では+1されない
    const ownUlt = putSpirit(s, "p1", ULT_DRAG, 1) // 自分側は変わらない

    assert(currentLevel(oppSp).level === 1, `相手スピリット2コアはLv1（+1適用）: Lv${currentLevel(oppSp).level}`)
    assert(currentLevel(oppUlt).level === 3, `相手アルティメット2コアはLv3（+1適用）: Lv${currentLevel(oppUlt).level}`)
    assert(s.players.p2.field.spirits.includes(oppArmor), "【超装甲：紫】はコア1個で消滅せず場に残る（Q6607）")
    assert(s.players.p1.field.ultimates.includes(ownUlt), "自分のアルティメットは+1されない")

    // 召喚時の最小コア：通常スピリット・アルティメット・【超装甲：紫】すべて+1（手札では装甲が効かない：Q6607）
    assert(summonMinCores(s, "p2", getCard(PYTHON)) === 2, `相手スピリット召喚最小コア+1: ${summonMinCores(s, "p2", getCard(PYTHON))}`)
    assert(summonMinCores(s, "p2", getCard(ULT_DRAG)) === 2, `相手アルティメット召喚最小コア+1: ${summonMinCores(s, "p2", getCard(ULT_DRAG))}`)
    assert(summonMinCores(s, "p2", getCard(ARMOR_P)) === 2, `【超装甲：紫】も召喚時は最小コア+1（Q6607）: ${summonMinCores(s, "p2", getCard(ARMOR_P))}`)
    assert(summonMinCores(s, "p1", getCard(ULT_DRAG)) === 1, "自分のアルティメット召喚最小コアは変わらない")
}
{
    // 相手アルティメットがコア1個で場にいて、バァラルがLv2になると消滅する
    const s = game("baaru-e4-ult-vanish")
    s.phase = "main"
    const oppUlt = putSpirit(s, "p2", ULT_DRAG, 1) // 素Lv3=1
    const baaru = putSpirit(s, "p1", BAARU_RV, 1) // Lv1 のうちは消滅しない
    assert(s.players.p2.field.ultimates.includes(oppUlt), "バァラルLv1では相手アルティメットは消滅しない")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: baaru.instanceId, direction: "add" }) === null, "バァラルにコア+1")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: baaru.instanceId, direction: "add" }) === null, "バァラルにコア+2でLv2へ")
    assert(!s.players.p2.field.ultimates.includes(oppUlt), "バァラルLv2で相手アルティメット（コア1）が消滅する")
}
{
    // Q6610：BS41-RV004 の Lvコスト+1 による維持コア割れ消滅は「相手による消滅」になり、消滅時効果が発揮する
    const s = game("baaru-e4-q6610")
    s.phase = "main"
    const owl = putSpirit(s, "p2", GAS_OWL, 1) // コア1個（素のLv1は維持できている）
    const baaru = putSpirit(s, "p1", BAARU_RV, 2) // あと1個でLv2
    const resBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: baaru.instanceId, direction: "add" }) === null, "バァラルLv2へ")
    assert(!s.players.p2.field.spirits.includes(owl), "ガスミミズクが消滅した")
    assert(baaru.cores === 2 && s.players.p1.reserve === resBefore, `相手による消滅時が発揮しバァラルのコア1個除去（Q6610）: cores=${baaru.cores}`)
}
{
    // Q6611：自分の側の理由（コア0個）で維持できなかった消滅は「相手による消滅」にしない
    const s = game("baaru-e4-q6611")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    const baaru = putSpirit(s, "p1", BAARU_RV, 3) // Lv2（+1中）
    const owl = putSpirit(s, "p2", GAS_OWL, 1)
    assert(handleAction(s, "p2", { type: "moveCore", instanceId: owl.instanceId, direction: "remove", confirmDeplete: true }) === null, "p2が自発的にコア0個にする")
    assert(!s.players.p2.field.spirits.includes(owl), "コア0で消滅した")
    assert(baaru.cores === 3, `自分側で0個にした消滅は相手による消滅にしない（Q6611）: ${baaru.cores}`)
}

console.log("=== 9. 既存カード（levelCostMod / levelCostUp）での Q6610 確認 ===")
{
    // 既存 levelCostMod（BS09-017 蛇凰神バァラル：Lv2は5コア）
    const s = game("existing-bs09-017-q6610")
    s.phase = "main"
    const owl = putSpirit(s, "p2", GAS_OWL, 1)
    const baaruOld = putSpirit(s, "p1", BAARU_OLD, 4) // あと1個でLv2(5コア)
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: baaruOld.instanceId, direction: "add" }) === null, "BS09-017をLv2へ")
    assert(!s.players.p2.field.spirits.includes(owl), "BS09-017でガスミミズクが消滅")
    assert(baaruOld.cores === 4, `BS09-017による消滅でも相手による消滅時が発揮: ${baaruOld.cores}`)
}
{
    // 既存 期間つき levelCostUp（BS27-052 アルティメット・バァラル：召喚時+2）
    const s = game("existing-bs27-052-q6610")
    s.phase = "main"
    const py = putSpirit(s, "p1", PYTHON, 2) // 召喚条件：自分の紫スピリット1体以上
    const owl = putSpirit(s, "p2", GAS_OWL, 2) // 素Lv1=1、+2で必要3→維持コア割れ
    s.players.p1.hand = [ULT_BAARU]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "アルティメット・バァラル召喚")
    assert(!s.players.p2.field.spirits.includes(owl), "BS27-052のlevelCostUpでガスミミズクが消滅")
    const totalP1Cores = [...s.players.p1.field.spirits, ...s.players.p1.field.ultimates].reduce((sum, x) => sum + x.cores, 0)
    // py(2) + ultBaaru(3) = 5 のうち 1個がガスミミズクの相手による消滅時でリザーブへ → 合計4
    assert(totalP1Cores === 4 && py.cores >= 1, `BS27-052のlevelCostUpによる消滅でも相手による消滅時が発揮: total=${totalP1Cores}`)
}

console.log("すべてのチェックに合格しました 🎉（part1900）")
