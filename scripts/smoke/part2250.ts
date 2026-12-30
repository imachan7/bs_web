// smoke パート2250（CB0911-p1：CB09 の9枚と F0911-14 immuneToEffects.sourceColors・F0911-15 unblockableBy.fromMaxCoresSelf）
import {
    assert,
    cardHasColor,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instHasColor } from "../../shared/rules/level"
import { countSymbols } from "../../shared/rules/symbols"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { unblockableReason } from "../../shared/block"
import { handAbilityEffectiveCost } from "../../shared/cost"

const C007 = "CB09-007" // 仮面ライダーバロン バナナアームズ（赤・コスト3・仮面）
const C017 = "CB09-017" // 仮面ライダーマリカ ピーチエナジーアームズ（赤・コスト5・仮面/戦姫）
const C029 = "CB09-029" // 仮面ライダーバロン レモンエナジーアームズ（赤・コスト7・仮面）
const C032 = "CB09-032" // 仮面ライダー黒影 マツボックリアームズ（紫・コスト3・仮面）
const C044 = "CB09-044" // 仮面ライダー龍玄 ブドウアームズ（緑・コスト3・仮面）
const C045 = "CB09-045" // 仮面ライダーシグルド チェリーエナジーアームズ（緑・コスト5・仮面）
const C046 = "CB09-046" // 仮面ライダーブラーボ ドリアンアームズ（緑・コスト6・仮面）
const C052 = "CB09-052" // 仮面ライダー斬月 メロンアームズ（白・コスト6・仮面）
const C063 = "CB09-063" // 仮面ライダーデューク レモンエナジーアームズ（青・コスト6・仮面）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const HIGH_COST = "BS01-025" // 要塞龍ギガ（赤・コスト8・BP5000/10000）
const YELLOW_SP = "BS02-066" // アルカナドール・パン（黄・コスト4・軽減黄3）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const GAIMU = "CB09-056" // 仮面ライダー鎧武 オレンジアームズ ［2］
const GRIDON = "CB09-058" // 仮面ライダーグリドン ドングリアームズ
const PURPLE_MAGIC = "BS01-129" // ポイズンシュート（紫・フラッシュ：コア1個除去）
const WHITE_MAGIC = "BS01-147" // ドリームチェスト（白・フラッシュ：スピリット1体をデッキ上）
const MULTI_PURPLE = "BS35-CP01" // 玉帝龍ダイテイオウ（6色・紫を含む）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C007).name === "仮面ライダーバロン バナナアームズ" && getCard(C007).colors.includes("red"), "C007確認")
    assert(getCard(C017).name === "仮面ライダーマリカ ピーチエナジーアームズ", "C017確認")
    assert(getCard(C029).name === "仮面ライダーバロン レモンエナジーアームズ", "C029確認")
    assert(getCard(C032).name === "仮面ライダー黒影 マツボックリアームズ", "C032確認")
    assert(getCard(C044).name === "仮面ライダー龍玄 ブドウアームズ", "C044確認")
    assert(getCard(C045).name === "仮面ライダーシグルド チェリーエナジーアームズ", "C045確認")
    assert(getCard(C046).name === "仮面ライダーブラーボ ドリアンアームズ", "C046確認")
    assert(getCard(C052).name === "仮面ライダー斬月 メロンアームズ", "C052確認")
    assert(getCard(C063).name === "仮面ライダーデューク レモンエナジーアームズ", "C063確認")
    assert(getCard(YELLOW_SP).colors.includes("yellow") && getCard(YELLOW_SP).reduction.length === 3, "YELLOW_SP確認")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATE確認")
    assert(getCard(GAIMU).name.includes("鎧武"), "GAIMU確認")
    assert(getCard(GRIDON).name.includes("グリドン"), "GRIDON確認")
    assert(getCard(PURPLE_MAGIC).colors.includes("purple") && getCard(PURPLE_MAGIC).type === "magic", "PURPLE_MAGIC確認")
    assert(getCard(WHITE_MAGIC).colors.includes("white") && getCard(WHITE_MAGIC).type === "magic", "WHITE_MAGIC確認")
    assert(getCard(MULTI_PURPLE).colors.includes("purple") && getCard(MULTI_PURPLE).colors.length >= 2, "MULTI_PURPLE確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState, defenderPid: PlayerId = "p2", attackerPid: PlayerId = "p1"): void {
    assert(handleAction(s, defenderPid, { type: "pass" }) === null, `防御側フラッシュパス(${defenderPid})`)
    assert(handleAction(s, attackerPid, { type: "pass" }) === null, `攻撃側フラッシュパス(${attackerPid})`)
}

console.log("=== 1. シンボル・軽減シンボル黄扱い（CB09-007＋全9枚のe1a/e1b） ===")
{
    const s = game("sym-yellow")
    const sp007 = put(s, "p1", C007, 1)
    // 動く：黄シンボルとして数える・黄の軽減にも使える
    assert(countSymbols(s.players.p1, ["yellow"]) >= 1, "CB09-007のシンボルは黄としても数える")
    assert(countSymbols(s.players.p1, ["red"]) >= 1, "CB09-007の本来の赤シンボルも数える")
    assert(effectiveCost(s, "p1", getCard(YELLOW_SP)) === 3, "CB09-007の黄シンボルで黄カードを軽減できる（4-1=3）")
    // 動く：自身の軽減シンボルも黄として扱う（黄スピリット1体でCB09-007のコスト3→2）
    const s2 = game("sym-yellow-red")
    put(s2, "p1", YELLOW_SP, 1)
    assert(effectiveCost(s2, "p1", getCard(C007)) === 2, "黄シンボルでCB09-007の召喚コストが軽減される（3-1=2）")
    // 動かない：黄のスピリットとしては扱われない（Q13666）
    assert(!instHasColor(sp007, "yellow"), "場のCB09-007は黄のスピリットとして扱われない")
    assert(instHasColor(sp007, "red"), "場のCB09-007は赤のスピリット")
    assert(!cardHasColor(getCard(C007), "yellow"), "カードのCB09-007は黄のカードとして扱われない")
    // 全9枚の e1a/e1b も発火確認
    const sAll = game("sym-all9")
    for (const cid of [C007, C017, C029, C032, C044, C045, C046, C052, C063]) {
        const inst = put(sAll, "p1", cid, 1)
        assert(!instHasColor(inst, "yellow"), `${cid}は黄のスピリットにならない`)
        effectiveCost(sAll, "p1", getCard(cid))
    }
    assert(countSymbols(sAll.players.p1, ["yellow"]) === 9, "9枚すべてが黄シンボルとして数えられる")
}

console.log("=== 2. CB09-007：2体以下最高Lv・アタック時ドロー＆BP5000以下破壊 ===")
{
    const s = game("c007-hit")
    const baron = put(s, "p1", C007, 1)
    const oppWeak = put(s, "p2", VANILLA, 1) // BP1000
    assert(currentLevel(baron).level === 3 && effectiveBp(s, "p1", baron) === 7000, "2体以下なのでLv3扱い・BP7000")
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: baron.instanceId }) === null, "アタック成立")
    assert(s.players.p1.hand.length === handBefore + 1, "Lv2-3アタック時で1枚ドロー")
    assert(!s.players.p2.field.spirits.includes(oppWeak), "Lv3アタック時でBP5000以下を破壊")

    // 動かない：3体になるとLv1に戻り、e3・e4とも発動しない
    const s3 = game("c007-3sp")
    const b3 = put(s3, "p1", C007, 1)
    put(s3, "p1", VANILLA, 1)
    put(s3, "p1", VANILLA, 1)
    const oppWeak3 = put(s3, "p2", VANILLA, 1)
    assert(currentLevel(b3).level === 1 && effectiveBp(s3, "p1", b3) === 3000, "3体になるとLv1・BP3000")
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: b3.instanceId }) === null, "アタック成立")
    assert(s3.players.p1.hand.length === 0, "Lv1なのでドローしない")
    assert(s3.players.p2.field.spirits.includes(oppWeak3), "Lv1なので破壊しない")

    // 動かない：BP6000以上しかいないときは破壊しない
    const sHigh = game("c007-highbp")
    const bH = put(sHigh, "p1", C007, 1)
    const oppBig = put(sHigh, "p2", HIGH_COST, 3) // BP10000
    sHigh.phase = "attack"
    assert(handleAction(sHigh, "p1", { type: "attack", instanceId: bH.instanceId }) === null, "アタック成立")
    assert(sHigh.players.p2.field.spirits.includes(oppBig), "BP10000は破壊されない")
}

console.log("=== 3. CB09-017：アタック時BP7000以下破壊→回復・バロン/デュークで赤シンボル+1 ===")
{
    const s = game("c017-hit")
    const marika = put(s, "p1", C017, 3) // Lv2
    put(s, "p1", C007, 1) // 「バロン」を含む
    const oppMid = put(s, "p2", HIGH_COST, 1) // BP5000
    // メインステップでは追加されない
    assert(countSymbols(s.players.p1, ["red"]) === 2, "メインステップでは赤シンボル追加なし（マリカ1+バロン1）")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"]) === 3, "自アタックステップにバロンがいるのでマリカに赤シンボル+1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: marika.instanceId }) === null, "アタック成立")
    assert(!s.players.p2.field.spirits.includes(oppMid), "BP7000以下を破壊")
    assert(!marika.isRested, "破壊したので回復する")

    // 動かない：BP8000以上しかいないときは破壊できず回復しない／バロン・デュークがいないとシンボル追加なし
    const sNo = game("c017-miss")
    const m2 = put(sNo, "p1", C017, 3)
    const oppBig = put(sNo, "p2", HIGH_COST, 3) // BP10000
    sNo.phase = "attack"
    refreshLevelAsOverrides(sNo)
    assert(countSymbols(sNo.players.p1, ["red"]) === 1, "バロン/デュークがいないので赤シンボル追加なし")
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: m2.instanceId }) === null, "アタック成立")
    assert(sNo.players.p2.field.spirits.includes(oppBig), "BP10000は破壊されない")
    assert(m2.isRested, "破壊できなかったので回復しない")
}

console.log("=== 4. CB09-029：【チェンジ】軽減Q13702・入替・Lv2-3最高BP破壊 ===")
{
    // Q13702：【チェンジ】の軽減シンボルは黄として扱わない（赤0・黄4の盤面で赤2つは軽減されずコスト4）
    const sCost = game("c029-q13702")
    put(sCost, "p1", YELLOW_SP, 1)
    put(sCost, "p1", YELLOW_SP, 1)
    put(sCost, "p1", YELLOW_SP, 1)
    put(sCost, "p1", YELLOW_SP, 1)
    const changeEntry = getCard(C029).effects.find((e) => e.id === "CB09-029-e2")!
    assert(changeEntry.kind === "handActivated" && "pay" in changeEntry.cost, "CB09-029-e2はhandActivated")
    if (changeEntry.kind === "handActivated" && "pay" in changeEntry.cost) {
        assert(handAbilityEffectiveCost(sCost, "p1", changeEntry.cost.pay, changeEntry.cost.reduction, getCard(C029), "hand", "change") === 4, "Q13702：黄4シンボルでも【チェンジ】の赤軽減2つは黄扱いせずコスト6-2=4")
    }

    // 動く：フラッシュで【チェンジ】→BP12000以下破壊→コスト6以下仮面と回復状態で入替
    const s = game("c029-change")
    const attacker = put(s, "p1", C007, 3) // コスト3・仮面
    const oppTarget = put(s, "p2", HIGH_COST, 3) // BP10000
    s.players.p1.hand.push(C029)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-029-e2" }) === null, "CB09-029の【チェンジ】成立")
    assert(!s.players.p2.field.spirits.includes(oppTarget), "BP12000以下を破壊")
    const swapped = s.players.p1.field.spirits.find((sp) => sp.cardId === C029)
    assert(swapped !== undefined && !swapped.isRested, "コスト6以下仮面と回復状態で入れ替わった")

    // 動く：Lv2-3アタック時 最もBPの高い相手スピリット1体破壊
    const sAtk = game("c029-atk")
    const lemon = put(sAtk, "p1", C029, 3) // Lv2
    const oppLow = put(sAtk, "p2", VANILLA, 1) // BP1000
    const oppHigh = put(sAtk, "p2", HIGH_COST, 3) // BP10000
    sAtk.phase = "attack"
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: lemon.instanceId }) === null, "アタック成立")
    assert(!sAtk.players.p2.field.spirits.includes(oppHigh), "最もBPの高い相手スピリットを破壊")
    assert(sAtk.players.p2.field.spirits.includes(oppLow), "低い方の相手スピリットは残る")
}

console.log("=== 5. CB09-032：召喚時1ドロー・Lv2グリドンでBP+5000 ===")
{
    const s = game("c032")
    s.players.p1.hand.push(C032)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-032召喚成立")
    assert(s.players.p1.hand.length === 1, "召喚時で1枚ドロー")
    const kurokage = s.players.p1.field.spirits.find((sp) => sp.cardId === C032)!
    kurokage.cores = 3 // Lv2（素BP5000）
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", kurokage) === 5000, "グリドンがいないのでBP5000のまま")
    put(s, "p1", GRIDON, 1)
    assert(effectiveBp(s, "p1", kurokage) === 10000, "グリドンがいるのでBP+5000で10000")
    kurokage.cores = 1 // Lv1
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", kurokage) === 3000, "Lv1ではBP+5000されない")
}

console.log("=== 6. CB09-046：バースト（相手破壊＆相手消滅／自分破壊は不発）・ライフ減少時追加ダメージ ===")
{
    // 動く①：相手による破壊後にバースト発動→疲労状態の相手アルティメットをデッキ下＋無償召喚
    const s = game("c046-destroy")
    const mySp = put(s, "p1", VANILLA, 1)
    const oppUlt = put(s, "p2", ULTIMATE, 1, true) // 疲労状態
    placeBurst(s, "p1", C046)
    const oppDeckBefore = s.players.p2.deck.length
    destroySpirit(s, "p1", mySp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C046), "相手効果破壊でバースト発動し無償召喚")
    assert(!s.players.p2.field.ultimates.includes(oppUlt), "疲労状態の相手アルティメットをデッキ下に戻した")
    assert(s.players.p2.deck.length === oppDeckBefore + 1, "相手デッキ枚数が1増えた")

    // 動く②：相手による消滅後にもバースト発動
    const sVan = game("c046-vanish")
    const mySp2 = put(sVan, "p1", VANILLA, 1)
    const oppRested = put(sVan, "p2", HIGH_COST, 1, true)
    placeBurst(sVan, "p1", C046)
    resolveAction(sVan, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1, filter: { kinds: ["spirit"] } }, mySp2.instanceId, ["purple"], "magic")
    assert(sVan.players.p1.field.spirits.some((sp) => sp.cardId === C046), "相手効果消滅でもバースト発動し無償召喚")
    assert(!sVan.players.p2.field.spirits.includes(oppRested), "疲労状態の相手スピリットをデッキ下に戻した")

    // 動かない：自分の効果で自分のスピリットを破壊したときは発動しない
    const sOwn = game("c046-own")
    const mySp3 = put(sOwn, "p1", VANILLA, 1)
    placeBurst(sOwn, "p1", C046)
    destroySpirit(sOwn, "p1", mySp3.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["red"] })
    assert(sOwn.players.p1.burst === C046, "自分の効果による破壊ではバースト発動しない")

    // 動く：Lv2-3 アタックで相手ライフを減らしたとき追加で1点リザーブへ
    const sLife = game("c046-life")
    const bravo = put(sLife, "p1", C046, 3) // Lv2
    sLife.phase = "attack"
    const lifeBefore = sLife.players.p2.life
    assert(handleAction(sLife, "p1", { type: "attack", instanceId: bravo.instanceId }) === null, "アタック成立")
    closeFlash(sLife, "p2", "p1")
    takeLifeAndResolve(sLife, "p2")
    assert(sLife.players.p2.life === lifeBefore - 2, "アタックでライフ1減＋e3でさらに1減（計2減）")
}

console.log("=== 7. CB09-052：アタック時バウンス＆コア追加・アタック/ブロック時ターン1回復・Lv3相手破壊時手札戻し ===")
{
    // アタック時バウンス（アルティメットも可）＆コア追加＋ターン1回復（2回目は回復しない）
    const s = game("c052-atk")
    const zangetsu = put(s, "p1", C052, 2) // Lv2
    const oppUlt = put(s, "p2", ULTIMATE, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: zangetsu.instanceId }) === null, "1回目アタック成立")
    assert(!s.players.p2.field.ultimates.includes(oppUlt) && s.players.p2.hand.includes(ULTIMATE), "相手アルティメットを手札に戻した")
    assert(zangetsu.cores === 3, "ボイドからコア1個を自身に置いた（2→3）")
    assert(!zangetsu.isRested, "e3aでターン1回回復")
    closeFlash(s, "p2", "p1")
    takeLifeAndResolve(s, "p2")
    // 2回目アタック：相手がいなくてもコア追加は起きるが、回復はターン2回目なので起きない
    assert(handleAction(s, "p1", { type: "attack", instanceId: zangetsu.instanceId }) === null, "2回目アタック成立")
    assert(zangetsu.cores === 4, "対象が無くてもボイドからコア1個置かれる（3→4）")
    assert(zangetsu.isRested, "同一ターン2回目は回復しない")

    // ブロック時ターン1回復（e3b発火）
    const sBlk = game("c052-blk")
    sBlk.turnPlayer = "p2"
    const oppAtk = put(sBlk, "p2", VANILLA, 1)
    const zanBlk = put(sBlk, "p1", C052, 2) // Lv2
    sBlk.phase = "attack"
    assert(handleAction(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック成立")
    closeFlash(sBlk, "p1", "p2")
    assert(declareBlock(sBlk, "p1", zanBlk.instanceId) === null, "ブロック成立")
    assert(!zanBlk.isRested, "e3bでブロック時に回復")

    // Lv3 相手による破壊時：手札に戻れる／自分の効果による破壊では戻らない
    const sRev = game("c052-rev")
    const zan3 = put(sRev, "p1", C052, 4) // Lv3
    destroySpirit(sRev, "p1", zan3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(sRev.players.p1.hand.includes(C052) && !sRev.players.p1.trashCards.includes(C052), "Lv3相手破壊で手札に戻る")

    const sRevOwn = game("c052-rev-own")
    const zanOwn = put(sRevOwn, "p1", C052, 4) // Lv3
    destroySpirit(sRevOwn, "p1", zanOwn.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["red"] })
    assert(!sRevOwn.players.p1.hand.includes(C052) && sRevOwn.players.p1.trashCards.includes(C052), "自分の効果による破壊では手札に戻らない")
}

console.log("=== 8. CB09-063：召喚時3ドロー→3枚デッキ上/仮面1枚破棄・Lv2コスト以下破壊 ===")
{
    // 対話あり：仮面カードを手札に引いて「仮面1枚破棄」を選ぶ
    const s = game("c063-discard", true)
    s.players.p1.deck = [C007, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C063]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-063召喚成立")
    // 対話でchooseActionModeが出る（モード1: 3枚デッキ上 / モード2: 仮面1枚破棄）
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, "2択のモード選択が出る")
    const opt2 = s.pendingChoice?.options?.[1]
    assert(opt2 !== undefined, "2つ目の選択肢がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt2! }) === null, "仮面1枚破棄を選択")
    if (s.pendingChoice?.kind === "card") {
        const kamenIdx = s.pendingChoice.cardIndices?.[0] ?? 0
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: kamenIdx }) === null, "破棄する仮面カードを選択")
    }
    assert(s.players.p1.trashCards.includes(C007), "仮面カードが破棄された")
    assert(s.players.p1.hand.length === 2, "3枚ドロー後1枚破棄で手札2枚")

    // 動かない（絞り込み）：手札に仮面が無いときは「3枚デッキ上」だけ（viableOnly）
    const sTop = game("c063-top", false)
    sTop.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    sTop.players.p1.hand = [C063]
    assert(handleAction(sTop, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-063召喚成立")
    assert(sTop.players.p1.hand.length === 0 && sTop.players.p1.deck.length === 4, "仮面が無いので手札3枚がデッキ上に戻る")

    // Lv2 アタック時：自身のコスト（6）以下の相手スピリット破壊／コスト8は破壊しない
    const sAtk = game("c063-atk")
    const duke = put(sAtk, "p1", C063, 3) // Lv2・コスト6
    const oppCost8 = put(sAtk, "p2", HIGH_COST, 1) // コスト8
    sAtk.phase = "attack"
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: duke.instanceId }) === null, "アタック成立")
    assert(sAtk.players.p2.field.spirits.includes(oppCost8), "コスト8はコスト6以下ではないので破壊されない")

    const sAtkHit = game("c063-atk-hit")
    const duke2 = put(sAtkHit, "p1", C063, 3)
    const oppCost1 = put(sAtkHit, "p2", VANILLA, 1)
    sAtkHit.phase = "attack"
    assert(handleAction(sAtkHit, "p1", { type: "attack", instanceId: duke2.instanceId }) === null, "アタック成立")
    assert(!sAtkHit.players.p2.field.spirits.includes(oppCost1), "コスト6以下の相手スピリットを破壊")
}

console.log("=== 9. CB09-044（F0911-14）：召喚時鎧武+トラッシュコア追加・Lv2アタック中バースト封じ＆紫耐性 ===")
{
    // 召喚時：鎧武とトラッシュに1個ずつ
    const sSum = game("c044-sum")
    const gaimu = put(sSum, "p1", GAIMU, 1)
    sSum.players.p1.hand = [C044]
    const trashCoresBefore = sSum.players.p1.trashCores
    assert(handleAction(sSum, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-044召喚成立")
    assert(gaimu.cores === 2, "鎧武にボイドからコア1個置かれた")
    assert(sSum.players.p1.trashCores >= trashCoresBefore + 1, "自分のトラッシュにもボイドからコア1個置かれた")

    // F0911-14：Lv2アタック中は相手の紫効果を受けず、バーストも発動できない
    const s = game("c044-immune")
    const ryugen = put(s, "p1", C044, 3) // Lv2
    placeBurst(s, "p2", C046)
    s.players.p2.hand = [PURPLE_MAGIC, WHITE_MAGIC]

    // 動かない：アタックしていない間は相手の紫の効果を受ける
    assert(
        boardResistanceAgainst(s, "p1", ryugen, {
            op: "coreRemove",
            scope: "targeted",
            actorPid: "p2",
            sourceType: "magic",
            sourceCardId: PURPLE_MAGIC,
            sourceColors: ["purple"],
        }) === null,
        "アタックしていない間は相手の紫の効果を受ける",
    )

    // アタック中（Lv2）
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ryugen.instanceId }) === null, "Lv2アタック成立")
    // 相手の紫の効果を受けない（ポイズンシュート）
    assert(
        boardResistanceAgainst(s, "p1", ryugen, {
            op: "coreRemove",
            scope: "targeted",
            actorPid: "p2",
            sourceType: "magic",
            sourceCardId: PURPLE_MAGIC,
            sourceColors: ["purple"],
        }) !== null,
        "Lv2アタック中は相手の紫マジックの効果を受けない",
    )
    // 紫を含む多色カードの効果も受けない
    assert(
        boardResistanceAgainst(s, "p1", ryugen, {
            op: "destroy",
            scope: "targeted",
            actorPid: "p2",
            sourceType: "spirit",
            sourceCardId: MULTI_PURPLE,
            sourceColors: getCard(MULTI_PURPLE).colors,
        }) !== null,
        "Lv2アタック中は紫を含む多色カードの効果を受けない",
    )
    for (const [color, blocked] of [["purple", true], ["red", false]] as const) {
        const r = boardResistanceAgainst(s, "p1", ryugen, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", burst: true, sourceColors: [color] })
        assert((r !== null) === blocked, `Lv2アタック中に相手の${color}のバースト効果を${blocked ? "受けない" : "受ける"}`)
    }
    // 相手の紫以外の効果（白マジック）は受ける
    assert(
        boardResistanceAgainst(s, "p1", ryugen, {
            op: "bounce",
            scope: "targeted",
            actorPid: "p2",
            sourceType: "magic",
            sourceCardId: WHITE_MAGIC,
            sourceColors: ["white"],
        }) === null,
        "Lv2アタック中でも相手の紫以外の効果（白）は受ける",
    )
    // 実際にフラッシュでポイズンシュートを撃っても龍玄のコアが減らない
    const coresBefore = ryugen.cores
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ポイズンシュート使用自体は成立")
    assert(ryugen.cores === coresBefore, "紫マジックの効果を受けずコアが減らない")
    // 相手のバーストも発動できない（バトル中にp2のスピリットを破壊してもC046バーストが出ない）
    const oppSp = put(s, "p2", VANILLA, 1)
    destroySpirit(s, "p2", oppSp.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["green"] })
    assert(s.players.p2.burst === C046, "Lv2アタック中は相手のバーストが発動できない")

    // 動かない：Lv1 でアタック中は相手の紫の効果を受ける
    const sLv1 = game("c044-lv1")
    const ryu1 = put(sLv1, "p1", C044, 1) // Lv1
    sLv1.phase = "attack"
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: ryu1.instanceId }) === null, "Lv1アタック成立")
    assert(
        boardResistanceAgainst(sLv1, "p1", ryu1, {
            op: "coreRemove",
            scope: "targeted",
            actorPid: "p2",
            sourceType: "magic",
            sourceCardId: PURPLE_MAGIC,
            sourceColors: ["purple"],
        }) === null,
        "Lv1アタック中は相手の紫の効果を受ける",
    )
}

console.log("=== 10. CB09-045（F0911-15）：ゲーム中1回召喚時コア追加（Q13744・Q13745）・自身コア数以下ブロック不可 ===")
{
    // Q13744・Q13745：仮面すべてにコア+1、同名2枚目では不発、相手が使っても自分は使える
    const s = game("c045-once")
    const allyKamen = put(s, "p1", C007, 1)
    const allyOther = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C045, C045]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "1枚目シグルド召喚成立")
    assert(allyKamen.cores === 2, "仮面スピリットにコア+1")
    assert(allyOther.cores === 1, "仮面を持たないスピリットにはコアを置かない")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "2枚目シグルド召喚成立")
    assert(allyKamen.cores === 2, "Q13744：同名2枚目の召喚時効果は発揮しない")

    // Q13745：相手側（p2）は自分の分として1回発揮できる
    s.turnPlayer = "p2"
    const p2Kamen = put(s, "p2", C007, 1)
    s.players.p2.hand = [C045]
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2のシグルド召喚成立")
    assert(p2Kamen.cores === 2, "Q13745：相手が使っていても自分はゲーム中1回発揮できる")

    // F0911-15：Lv2-3 アタック時 自身のコア数以下の相手スピリットからブロックされない（増減追随・アルティメット可・Lv1不可）
    const sBlk = game("c045-unblockable")
    const sigurd = put(sBlk, "p1", C045, 3) // Lv2・コア3
    const oppSp3 = put(sBlk, "p2", VANILLA, 3) // コア3（以下→不可）
    const oppSp4 = put(sBlk, "p2", HIGH_COST, 4) // コア4（多い→可）
    const oppUlt2 = put(sBlk, "p2", ULTIMATE, 2) // アルティメット・コア2（アルティメットなので可）
    sBlk.phase = "attack"
    assert(handleAction(sBlk, "p1", { type: "attack", instanceId: sigurd.instanceId }) === null, "シグルドアタック成立")
    assert(unblockableReason(sBlk, "p2", oppSp3, "p1", sigurd) !== null, "自身コア3以下の相手スピリット（コア3）はブロック不可")
    assert(unblockableReason(sBlk, "p2", oppSp4, "p1", sigurd) === null, "自身より多いコアの相手スピリット（コア4）はブロック可")
    assert(unblockableReason(sBlk, "p2", oppUlt2, "p1", sigurd) === null, "相手のアルティメットはコア2でもブロック可")

    // コアが増減したら追いつく
    sigurd.cores = 4
    refreshLevelAsOverrides(sBlk)
    assert(unblockableReason(sBlk, "p2", oppSp4, "p1", sigurd) !== null, "自身のコアが4に増えるとコア4の相手スピリットもブロック不可に追随")
    sigurd.cores = 3
    refreshLevelAsOverrides(sBlk)
    assert(unblockableReason(sBlk, "p2", oppSp4, "p1", sigurd) === null, "自身のコアが3に戻るとコア4の相手スピリットが再びブロック可")

    // Lv1ではブロックされる
    sigurd.cores = 2 // Lv1（Lv2はコア3から）
    refreshLevelAsOverrides(sBlk)
    const oppSp1 = put(sBlk, "p2", VANILLA, 1)
    assert(unblockableReason(sBlk, "p2", oppSp1, "p1", sigurd) === null, "Lv1ではコア1の相手スピリットにもブロックされる")
}

console.log("すべてのチェックに合格しました 🎉（part2250）")
