// smoke パート2394（BS5253-u09：BS52-036・BS52-045・BS52-052、部品 F5253-9〜11）
import {
    assert,
    createGame,
    draw,
    endTurn,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { KAIHOU_AS_PLACED_OPT } from "../../shared/rules/kaihou"

const OMOIKANE = "BS52-036" // 天照機巧・第三位オモイカネ（白・赤／コスト6／天渡・機巧・武竜）
const FEDERMA = "BS52-045" // ドルイドの姫フェデルマ（黄／コスト5／起幻・導魔）
const CURTIS = "BS52-052" // 異海巨人カーティス（青／コスト4／起幻・闘神）

const VANILLA = "BS01-002" // ロクケラトプス（赤／コスト1／バニラ）
const SHUKUN = "BS32-X04" // 機巧大将軍タイクーン（白／コスト6／主君・機巧・武装）
const TENKAIHOU = "BS49-X01" // 恐龍武神ムラクモレックス（赤／コスト6／【天界放：2】）
const TENSHOKAIHOU = "BS51-X01" // 天照龍神グラン・テラス（赤／コスト8／【天照界放：1】）
const NORMAL_KAIHOU = "BS44-X01" // 太陽神星龍アポロヴルム（赤／コスト7／【界放：2】）
const DOMA_1 = "BS08-X33" // 堕天使ミカファール（黄／導魔）
const DOMA_2 = "BS09-X39" // 魔導女皇アンブロシウス（黄／導魔）
const DOMA_3 = "BS10-045" // 闇魔女サブリナ（黄／導魔）
const NORMAL_NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス／シンボル赤1）
const GRANDWALKER = "BS44-X07" // 創界神アポローン（赤創界神／シンボル神1）
const ARMOR_YELLOW = "BS05-028" // アーメットクラブ（白／【装甲：黄】）
const SHIDA = "BS01-059" // シダフクロウ（緑／相手がドローするとき回復）
const HAND_BURST = "BS28-035" // タンク・モービル・マウス（白／【バースト：相手の効果によって相手の手札が増えた後】）
const BLUE_RED_DRAW = "BS49-067" // カイエンハイドラ（青・赤／召喚時3ドロー2破棄）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OMOIKANE).name === "天照機巧・第三位オモイカネ" && getCard(OMOIKANE).type === "spirit", "OMOIKANE")
    assert(getCard(FEDERMA).name === "ドルイドの姫フェデルマ" && getCard(FEDERMA).type === "spirit", "FEDERMA")
    assert(getCard(CURTIS).name === "異海巨人カーティス" && getCard(CURTIS).type === "spirit", "CURTIS")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(SHUKUN).name === "機巧大将軍タイクーン" && getCard(SHUKUN).family.includes("主君"), "SHUKUN")
    assert(getCard(TENKAIHOU).name === "恐龍武神ムラクモレックス", "TENKAIHOU")
    assert(getCard(TENSHOKAIHOU).name === "天照龍神グラン・テラス", "TENSHOKAIHOU")
    assert(getCard(NORMAL_KAIHOU).name === "太陽神星龍アポロヴルム", "NORMAL_KAIHOU")
    assert(getCard(DOMA_1).family.includes("導魔") && getCard(DOMA_2).family.includes("導魔") && getCard(DOMA_3).family.includes("導魔"), "DOMA")
    assert(getCard(NORMAL_NEXUS).name === "燃えさかる戦場" && getCard(NORMAL_NEXUS).type === "nexus", "NORMAL_NEXUS")
    assert(getCard(GRANDWALKER).name === "創界神アポローン" && getCard(GRANDWALKER).family.includes("創界神"), "GRANDWALKER")
    assert(getCard(ARMOR_YELLOW).name === "アーメットクラブ", "ARMOR_YELLOW")
    assert(getCard(SHIDA).name === "シダフクロウ", "SHIDA")
    assert(getCard(HAND_BURST).name === "タンク・モービル・マウス", "HAND_BURST")
    assert(getCard(BLUE_RED_DRAW).name === "カイエンハイドラ" && getCard(BLUE_RED_DRAW).colors.length === 2, "BLUE_RED_DRAW")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

console.log("=== 1. BS52-036-e1: 召喚時に手札の「主君」スピリットを無償召喚 ===")
{
    const s = game("036-e1")
    s.players.p1.hand = [SHUKUN]
    const omo = putOnField(s, "p1", OMOIKANE, 1)
    fireSummonTrigger(s, "p1", omo)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHUKUN), "手札の主君スピリットが無償召喚される")
    assert(s.players.p1.hand.length === 0, "手札から減っている")
}

console.log("=== 2. BS52-036-e2: 武竜/機巧に相手スピリット/ネクサス効果耐性（マジックは受ける） ===")
{
    const s = game("036-e2")
    const omo = putOnField(s, "p1", OMOIKANE, 1)
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, omo.instanceId, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === omo.instanceId), "相手のスピリット効果では破壊されない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, omo.instanceId, ["red"], "magic")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === omo.instanceId), "相手のマジック効果は受けて破壊される")
}

console.log("=== 3. F5253-9 動く（天界放・創界神なし・コア移動なし Q8218） ===")
{
    const s = game("036-tenkaihou-ok")
    s.phase = "attack"
    putOnField(s, "p1", OMOIKANE, 2) // Lv2
    const mura = putOnField(s, "p1", TENKAIHOU, 1)
    const enemy = putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(s.players.p1.field.grandwalkers.length === 0, "創界神ネクサスは場に無い")
    const coresBefore = mura.cores
    fireTrigger(s, "p1", mura, "onAttack")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy.instanceId), "創界神が無くても天界放が発揮して相手スピリットを破壊")
    assert(mura.cores === coresBefore, "Q8218: コアは1つも移動していない")
}

console.log("=== 4. F5253-9 動く（天照界放・対話あり選択再開・創界神なし Q8218） ===")
{
    const s = game("036-tenshokaihou-interactive", true)
    s.phase = "attack"
    putOnField(s, "p1", OMOIKANE, 2) // Lv2
    const gran = putOnField(s, "p1", TENSHOKAIHOU, 1)
    gran.isRested = true
    const enemy = putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    const coresBefore = gran.cores
    fireTrigger(s, "p1", gran, "onAttack")
    assert(s.pendingChoice !== undefined, "対話ありで確認待ちになる")
    if (s.pendingChoice?.kind === "option") {
        const opt = s.pendingChoice.options?.find((o) => o === KAIHOU_AS_PLACED_OPT || o === "発動する" || o === "はい" || o === "置く") ?? s.pendingChoice.options?.[0]
        if (opt !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt })
    }
    if (s.pendingChoice?.kind === "option") {
        assert(s.pendingChoice.options?.includes(KAIHOU_AS_PLACED_OPT) === true, "置いたものとして発揮する選択肢が出る")
        handleAction(s, "p1", { type: "resolveChoice", option: KAIHOU_AS_PLACED_OPT })
    }
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: enemy.instanceId })
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy.instanceId), "天照界放が発揮して相手をデッキ下に戻した")
    assert(!gran.isRested, "天照界放の追加効果で回復した")
    assert(gran.cores === coresBefore, "Q8218: コアは1つも移動していない")
}

console.log("=== 5. F5253-9 動かない（相手の界放・通常の【界放】・Lv1/メインステップ） ===")
{
    // 5a: 相手の天界放には効かない
    const s1 = game("036-opp-tenkaihou")
    s1.phase = "attack"
    s1.turnPlayer = "p2"
    putOnField(s1, "p1", OMOIKANE, 2)
    const oppMura = putOnField(s1, "p2", TENKAIHOU, 1)
    const myTarget = putOnField(s1, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s1)
    fireTrigger(s1, "p2", oppMura, "onAttack")
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === myTarget.instanceId), "相手の天界放には効かない")

    // 5b: 通常の【界放】には効かない
    const s2 = game("036-normal-kaihou")
    s2.phase = "attack"
    putOnField(s2, "p1", OMOIKANE, 2)
    const apollo = putOnField(s2, "p1", NORMAL_KAIHOU, 3) // Lv2
    apollo.isRested = true
    s2.players.p1.trashCores = 0
    refreshLevelAsOverrides(s2)
    fireTrigger(s2, "p1", apollo, "onAttack")
    assert(apollo.isRested, "通常の【界放】には効かず回復しない")

    // 5c: Lv1・メインステップでは効かない
    const s3 = game("036-lv1-or-main")
    s3.phase = "attack"
    putOnField(s3, "p1", OMOIKANE, 1) // Lv1
    const mura3 = putOnField(s3, "p1", TENKAIHOU, 1)
    const enemy3 = putOnField(s3, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s3)
    fireTrigger(s3, "p1", mura3, "onAttack")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === enemy3.instanceId), "Lv1オモイカネでは効かない")

    const s4 = game("036-main-step")
    s4.phase = "main"
    putOnField(s4, "p1", OMOIKANE, 2) // Lv2だがメインステップ
    const mura4 = putOnField(s4, "p1", TENKAIHOU, 1)
    const enemy4 = putOnField(s4, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s4)
    fireTrigger(s4, "p1", mura4, "onAttack")
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === enemy4.instanceId), "メインステップでは効かない")
}

console.log("=== 6. F5253-10 動く（シンボル0・Q8226耐性で元に戻る・次の自分のスタートステップで切れる・Q8227再召喚） ===")
{
    const s = game("045-symbols-zero", true)
    s.players.p1.trashCards = [DOMA_1, DOMA_2, DOMA_3]
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    const oppArmor = putOnField(s, "p2", ARMOR_YELLOW, 1) // 【装甲：黄】を持つので最初から効かない
    const oppNx = putOnField(s, "p2", NORMAL_NEXUS, 0)
    const oppGw = putOnField(s, "p2", GRANDWALKER, 0)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppSp) === 1 && instanceSymbolCount(oppNx) === 1 && instanceSymbolCount(oppGw) === 1, "発揮前はすべてシンボル1")

    const fed = putOnField(s, "p1", FEDERMA, 1)
    fireSummonTrigger(s, "p1", fed)
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 2, "2択が提示される")
    const symZeroOpt = s.pendingChoice!.options!.find((o) => o.includes("シンボルを0"))!
    handleAction(s, "p1", { type: "resolveChoice", option: symZeroOpt })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0] !== undefined) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    while (s.pendingChoice?.kind === "card") {
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    }
    refreshLevelAsOverrides(s)
    assert(s.players.p1.excludedCards.length === 3, "導魔3枚がゲームから除外された")
    assert(instanceSymbolCount(oppSp) === 0, "相手スピリットのシンボルが0")
    assert(instanceSymbolCount(oppNx) === 0, "相手ネクサスのシンボルが0")
    assert(instanceSymbolCount(oppGw) === 0, "相手創界神ネクサスのシンボルが0")
    assert(instanceSymbolCount(oppArmor) === 1, "黄の耐性持ちスピリットはシンボル0にならない")

    // Q8226: 途中から効果を受けなくなった個体は、その時点でシンボルが元に戻る
    resolveAction(s, "p2", oppSp, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "immune", against: ["spirit"] }] })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppSp) === 1, "Q8226: 効果を受けなくなった時点でスピリットのシンボルが元に戻る")
    assert(instanceSymbolCount(oppNx) === 0 && instanceSymbolCount(oppGw) === 0, "他の個体はまだシンボル0のまま")

    // Q8227: 再召喚すると②は選べず、①（デッキの下から2枚ドロー）が発揮する
    s.players.p1.trashCards = [DOMA_1, DOMA_2, DOMA_3]
    s.players.p1.deck[s.players.p1.deck.length - 1] = SHUKUN
    s.players.p1.deck[s.players.p1.deck.length - 2] = DOMA_1
    const handBefore = s.players.p1.hand.length
    const fed2 = putOnField(s, "p1", FEDERMA, 1)
    fireSummonTrigger(s, "p1", fed2)
    assert(!s.pendingChoice, "Q8227: ②はゲーム中1回使用済みなので2択にならず①が自動実行")
    assert(s.players.p1.hand.length === handBefore + 2, "Q8227: ①でデッキの下から2枚ドローした")
    assert(s.players.p1.hand.includes(SHUKUN) && s.players.p1.hand.includes(DOMA_1), "デッキの下から引いた2枚が手札に入っている")

    // 相手ターン中はまだ持続し、次の自分のスタートステップで切れる
    endTurn(s) // p2 のターンへ
    runTurnStart(s)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppNx) === 0 && instanceSymbolCount(oppGw) === 0, "相手ターン中もシンボル0が持続")
    endTurn(s) // p1 の次のターン（スタートステップ）へ
    runTurnStart(s)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppNx) === 1 && instanceSymbolCount(oppGw) === 1, "次の自分のスタートステップでシンボル0が切れて元に戻る")
}

console.log("=== 7. BS52-052-e1/e2a/e2b: 召喚時破壊＋召喚/アタック時 ターン1回 2ドロー1破棄 ===")
{
    const s = game("052-e1-e2")
    const enemy = putOnField(s, "p2", VANILLA, 1) // コスト1 <= 4
    const curtis = putOnField(s, "p1", CURTIS, 1)
    const handBefore = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", curtis)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy.instanceId), "052-1: コスト4以下の相手スピリットを破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "052-2(e2a): 召喚時に2枚ドロー1枚破棄で手札+1")
    // 同じターンのアタック時はターン1回共有のため発火しない
    const handAfterSummon = s.players.p1.hand.length
    fireTrigger(s, "p1", curtis, "onAttack")
    assert(s.players.p1.hand.length === handAfterSummon, "052-2: 同一ターンのアタック時はターン1回制限で再発火しない")
    // 別ターンならアタック時（e2b）が発火する
    s.turn += 1
    fireTrigger(s, "p1", curtis, "onAttack")
    assert(s.players.p1.hand.length === handAfterSummon + 1, "052-2(e2b): 別ターンのアタック時に2枚ドロー1枚破棄が発火")
}

console.log("=== 8. F5253-11 動く（青1色スピリット効果ドローで相手ドロー誘発停止・Q8234 耐性貫通） ===")
{
    const s = game("052-f11-ok")
    const curtis = putOnField(s, "p1", CURTIS, 2) // Lv2
    const shida = putOnField(s, "p2", SHIDA, 1)
    shida.isRested = true
    // Q8234: 相手スピリットに「相手のスピリット効果を受けない」耐性を付けてもプレイヤー対象なので止まる
    resolveAction(s, "p2", shida, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "immune", against: ["spirit"] }] })
    refreshLevelAsOverrides(s)
    fireTrigger(s, "p1", curtis, "onAttack")
    assert(shida.isRested, "Q8234: 青1色スピリットの効果ドローで相手のドロー誘発が耐性貫通で発揮しない")
}

console.log("=== 9. F5253-11 動かない（Q8233 バースト条件は止めない・ドローステップ・青2色スピリット） ===")
{
    // 9a: Q8233 バースト条件「相手の効果によって相手の手札が増えた後」は止めない
    const s1 = game("052-f11-burst")
    const curtis = putOnField(s1, "p1", CURTIS, 2) // Lv2
    putOnField(s1, "p1", VANILLA, 1)
    placeBurst(s1, "p2", HAND_BURST)
    refreshLevelAsOverrides(s1)
    fireTrigger(s1, "p1", curtis, "onAttack")
    assert(s1.players.p2.burst === null, "Q8233: バースト条件は止めず発動する")
    assert(s1.players.p2.field.spirits.some((sp) => sp.cardId === HAND_BURST), "Q8233: バースト効果で召喚された")

    // 9b: ドローステップの通常ドローでは止まらない
    const s2 = game("052-f11-drawstep")
    putOnField(s2, "p1", CURTIS, 2)
    const shida2 = putOnField(s2, "p2", SHIDA, 1)
    shida2.isRested = true
    refreshLevelAsOverrides(s2)
    draw(s2, "p1", 1, true)
    assert(!shida2.isRested, "ドローステップのドローでは相手誘発は止まらず回復する")

    // 9c: 青1色でない（青・赤2色）スピリットの効果ドローでは止まらない
    const s3 = game("052-f11-multicolor")
    putOnField(s3, "p1", CURTIS, 2)
    const multi = putOnField(s3, "p1", BLUE_RED_DRAW, 1)
    const shida3 = putOnField(s3, "p2", SHIDA, 1)
    shida3.isRested = true
    refreshLevelAsOverrides(s3)
    fireSummonTrigger(s3, "p1", multi)
    assert(!shida3.isRested, "青・赤2色スピリットの効果ドローでは止まらず回復する")
}

console.log("すべてのチェックに合格しました 🎉（part2394）")
