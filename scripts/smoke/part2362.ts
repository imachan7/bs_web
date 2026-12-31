// smoke パート2362（超煌臨編 配布カード u02：PX19-02〜06・PB01-H01〜H03・PB02-G01/G03/G07/G09/G10）
// 参照：docs/design/PROMO19_PLAN.md・PX19_QA.md・PB01_QA.md・PB02_QA.md
import {
    assert,
    autoPickTarget,
    createGame,
    declareBlock,
    effectiveBp,
    effectiveCost,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { grandwalkerSkills } from "../../shared/rules"
import { instColors } from "../../shared/rules/level"
import { countSymbols } from "../../shared/rules/symbols"

// 対象13枚
const PX19_02 = "PX19-02" // 白銀のゼロ（白・創界神）
const PX19_03 = "PX19-03" // 疾風のゼロ（緑・創界神）
const PX19_04 = "PX19-04" // 紫電のゼロ（紫・創界神）
const PX19_05 = "PX19-05" // 紺碧のゼロ（青・創界神）
const PX19_06 = "PX19-06" // 閃光のゼロ（黄・創界神）
const PB01_H01 = "PB01-H01" // 紫乃宮 まゐ（赤・創界神）
const PB01_H02 = "PB01-H02" // 黒田 環奈（白・創界神）
const PB01_H03 = "PB01-H03" // マイサンシャイン（黄・創界神）
const PB02_G01 = "PB02-G01" // 空の大怪獣ラドン（1964）（赤・スピリット・アクセル）
const PB02_G03 = "PB02-G03" // 暴竜アンギラス（1968）（赤・スピリット）
const PB02_G07 = "PB02-G07" // インファント島の守護神モスラ（1966）（緑・スピリット）
const PB02_G09 = "PB02-G09" // 神の化身 呉爾羅（赤・創界神・転神）
const PB02_G10 = "PB02-G10" // 放射熱線（赤・マジック）

// 補助カード
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const GREEN_VANILLA = "BS01-050" // ビートビートル（緑・コスト0）
const PURPLE_COST3 = "BS01-031" // デス・ハーデス（紫・コスト3・呪鬼・バニラ）
const WHITE_COST1 = "BS01-074" // バーサーカー・ガン（白・コスト1・バニラ）
const WHITE_COST4 = "BS01-089" // デュアルキャノン・ベル（白・コスト4・BP3000・バニラ）
const BLUE_SPIRIT = "BS04-069" // 幻影士のミラージ（青・コスト4・単色）
const COST8_BIG = "BS01-X03" // キングタウロス大公（緑・コスト8・Lv3 BP12000）
const RED_BRAVE3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・コスト3・合体条件バニラ）
const NO_DESTROY_SP = "BS43-012" // 大鎌のネックチョッパー（紫・コスト3・BP1000・相手の効果で破壊されない）
const SIEGWURM = "SD01-008" // 雷皇龍ジークヴルム（赤・コスト6・星竜・ヴルム）
const KASHIN_SP = "BS31-003" // ヒエンドラゴン（赤・コスト3・家臣）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤・通常ネクサス）
const BLUE_NEXUS = "BS43-088" // 海賊たちの楽園（青・通常ネクサス）
const DUAL_BLUE_NEXUS = "BS49-088" // スサノヲの轟天神殿（青赤2色・通常ネクサス）
const SIMPLE_MAGIC = "BS01-115" // アウェイクン（赤・コスト3・フラッシュ）
const LIFE_BURST = "BS14-092" // 烈光閃刃（赤・バースト：自分のライフ減少後）
const GODZILLA_OPEN = "BSC26-002" // シン・ゴジラ（第1形態）（赤・コスト2・召喚時4枚オープン）
const GODZILLA_54 = "BSC26-003" // ゴジラ［1954］（赤・コスト2・名前にゴジラ）

function ok(err: string | null, msg: string): void {
    assert(err === null, err === null ? msg : `${msg}（エラー: ${err}）`)
}

function drain(s: GameState): void {
    for (let i = 0; s.pendingChoice && i < 20; i++) {
        const p = s.pendingChoice
        const id = autoPickTarget(p)
        const action =
            id !== undefined ? { type: "resolveChoice" as const, instanceId: id }
            : p.options?.length ? { type: "resolveChoice" as const, option: p.options[0]! }
            : p.cardIndices?.length ? { type: "resolveChoice" as const, cardIndex: p.cardIndices[0]! }
            : { type: "resolveChoice" as const }
        ok(handleAction(s, p.pid, action), `選択に答える（${p.prompt}）`)
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PX19_02).name === "白銀のゼロ" && getCard(PX19_02).nexusKind === "grandwalker", "PX19-02確認")
    assert(getCard(PX19_03).name === "疾風のゼロ" && getCard(PX19_03).nexusKind === "grandwalker", "PX19-03確認")
    assert(getCard(PX19_04).name === "紫電のゼロ" && getCard(PX19_04).nexusKind === "grandwalker", "PX19-04確認")
    assert(getCard(PX19_05).name === "紺碧のゼロ" && getCard(PX19_05).nexusKind === "grandwalker", "PX19-05確認")
    assert(getCard(PX19_06).name === "閃光のゼロ" && getCard(PX19_06).nexusKind === "grandwalker", "PX19-06確認")
    assert(getCard(PB01_H01).name === "紫乃宮 まゐ" && getCard(PB01_H01).nexusKind === "grandwalker", "PB01-H01確認")
    assert(getCard(PB01_H02).name === "黒田 環奈" && getCard(PB01_H02).nexusKind === "grandwalker", "PB01-H02確認")
    assert(getCard(PB01_H03).name === "マイサンシャイン" && getCard(PB01_H03).nexusKind === "grandwalker", "PB01-H03確認")
    assert(getCard(PB02_G01).name === "空の大怪獣ラドン（1964）" && getCard(PB02_G01).type === "spirit", "PB02-G01確認")
    assert(getCard(PB02_G03).name === "暴竜アンギラス（1968）" && getCard(PB02_G03).type === "spirit", "PB02-G03確認")
    assert(getCard(PB02_G07).name === "インファント島の守護神モスラ（1966）" && getCard(PB02_G07).type === "spirit", "PB02-G07確認")
    assert(getCard(PB02_G09).name === "神の化身 呉爾羅" && getCard(PB02_G09).nexusKind === "grandwalker", "PB02-G09確認")
    assert(getCard(PB02_G10).name === "放射熱線" && getCard(PB02_G10).type === "magic", "PB02-G10確認")
    assert(getCard(BLUE_NEXUS).type === "nexus" && getCard(BLUE_NEXUS).colors.length === 1 && getCard(BLUE_NEXUS).colors[0] === "blue", "青単色ネクサス確認")
    assert(getCard(DUAL_BLUE_NEXUS).type === "nexus" && getCard(DUAL_BLUE_NEXUS).colors.length === 2 && getCard(DUAL_BLUE_NEXUS).colors.includes("blue"), "青赤2色ネクサス確認")
    assert(getCard(RED_NEXUS).type === "nexus" && getCard(RED_NEXUS).colors[0] === "red", "赤ネクサス確認")
    assert(getCard(WHITE_COST4).cost === 4 && getCard(WHITE_COST4).colors[0] === "white", "白コスト4バニラ確認")
    assert(getCard(RED_BRAVE3).type === "brave" && getCard(RED_BRAVE3).cost === 3 && getCard(RED_BRAVE3).colors[0] === "red", "赤コスト3ブレイヴ確認")
    assert(getCard(NO_DESTROY_SP).levels[0]!.bp === 1000, "破壊耐性スピリット確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_VANILLA)
    return s
}

function enterAttackFlash(s: GameState, atkId: string, passer: PlayerId = "p2"): void {
    if (s.phase === "main") {
        ok(handleAction(s, s.turnPlayer, { type: "nextPhase" }), "アタックステップへ")
    }
    ok(handleAction(s, s.turnPlayer, { type: "attack", instanceId: atkId }), "アタック宣言")
    if (s.isFlashTiming && s.priorityPlayer === passer) {
        ok(handleAction(s, passer, { type: "pass" }), "フラッシュ優先権パス")
    }
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 8 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュ終了パス")
    }
}

console.log("=== 1. PX19-02 白銀のゼロ（神技：アンブロッカブル＋Q24392/Q24393・Lv2シンボル追加） ===")
{
    const s = game("px19-02-main")
    const oppCost4 = putOnField(s, "p2", WHITE_COST4, 1)
    const oppBrave = putOnField(s, "p2", RED_BRAVE3, 1)
    endTurn(s)
    ok(handleAction(s, "p2", { type: "combineBrave", braveInstanceId: oppBrave.instanceId, hostInstanceId: oppCost4.instanceId }), "p2がコスト3ブレイヴを合体")
    endTurn(s)
    const gw = putOnField(s, "p1", PX19_02, 4)
    const atk = putOnField(s, "p1", WHITE_COST1, 1)
    const oppCost1 = putOnField(s, "p2", RED_VANILLA, 1)
    const oppCost8 = putOnField(s, "p2", COST8_BIG, 1)

    assert(countSymbols(s.players.p1, ["white"]) === 2, "PX19-02-e2: Lv2で白シンボル+1（WHITE_COST1 1 + 創界神 1 = 2）")

    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-02-e1" }), "PX19-02-e1 発揮")
    assert(gw.cores === 0, "PX19-02-e1: 4コア支払い")
    closeFlash(s)

    assert(declareBlock(s, "p2", oppCost1.instanceId) !== null, "コスト1はブロック不可")
    assert(declareBlock(s, "p2", oppCost4.instanceId) !== null, "Q24392: コスト4+ブレイヴコスト3でも元のコスト6以下なのでブロック不可")
    ok(declareBlock(s, "p2", oppCost8.instanceId), "コスト8はブロック可能")
}
{
    const s = game("px19-02-q24393")
    const gw = putOnField(s, "p1", PX19_02, 4)
    putOnField(s, "p1", WHITE_COST1, 1)
    const atk = putOnField(s, "p1", WHITE_COST4, 1)
    const redBrave = putOnField(s, "p1", RED_BRAVE3, 1)
    ok(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: redBrave.instanceId, hostInstanceId: atk.instanceId }), "赤ブレイヴ合体で白赤2色にする")
    const oppCost3 = putOnField(s, "p2", PURPLE_COST3, 1)
    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-02-e1" }), "PX19-02-e1 発揮")
    closeFlash(s)
    ok(declareBlock(s, "p2", oppCost3.instanceId), "Q24393: 白1色ではないのでコスト3でブロック可能")
}

console.log("=== 2. PX19-03 疾風のゼロ（神技：viableOnly 2択・Lv2シンボル追加） ===")
{
    const s = game("px19-03-both", true)
    const gw = putOnField(s, "p1", PX19_03, 4)
    const atk = putOnField(s, "p1", GREEN_VANILLA, 1)
    const restedGreen = putOnField(s, "p1", GREEN_VANILLA, 1)
    restedGreen.isRested = true
    const oppSp = putOnField(s, "p2", RED_VANILLA, 1)

    assert(countSymbols(s.players.p1, ["green"]) === 3, "PX19-03-e2: Lv2で緑シンボル+1（スピリット2+創界神1）")

    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-03-e1" }), "PX19-03-e1 発揮")
    assert(s.pendingChoice !== null && (s.pendingChoice.options?.length ?? 0) === 2, `両側解決可能なら2択が出る（options=${JSON.stringify(s.pendingChoice?.options)}）`)
    const exhaustOpt = s.pendingChoice!.options!.find((o) => o.includes("疲労"))!
    assert(exhaustOpt !== undefined, "疲労側の選択肢がある")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: exhaustOpt }), "疲労側を選択")
    drain(s)
    assert(oppSp.isRested === true, "相手スピリットが疲労")
    assert(restedGreen.isRested === true, "回復側は選んでいないので疲労のまま")
}
{
    const s = game("px19-03-one", true)
    const gw = putOnField(s, "p1", PX19_03, 4)
    const atk = putOnField(s, "p1", RED_VANILLA, 1) // アタッカーを赤にして緑の疲労対象を1体だけにする
    const restedGreen = putOnField(s, "p1", GREEN_VANILLA, 1)
    restedGreen.isRested = true
    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-03-e1" }), "片側のみ解決可能で発揮")
    drain(s)
    assert(!restedGreen.isRested, "回復側が実行されて回復")

    const sNone = game("px19-03-none")
    const gwNone = putOnField(sNone, "p1", PX19_03, 4)
    const atkNone = putOnField(sNone, "p1", RED_VANILLA, 1)
    enterAttackFlash(sNone, atkNone.instanceId)
    assert(handleAction(sNone, "p1", { type: "activateAbility", instanceId: gwNone.instanceId, effectId: "PX19-03-e1" }) !== null, "両側解決不可なら発揮できない")
}

console.log("=== 3. PX19-04 紫電のゼロ（神技：トラッシュからコスト3紫1色召喚・神託不可・Lv2シンボル追加） ===")
{
    const s = game("px19-04")
    const gw = putOnField(s, "p1", PX19_04, 3)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    s.players.p1.trashCards = [PURPLE_COST3]

    assert(countSymbols(s.players.p1, ["purple"]) === 1, "PX19-04-e2: Lv2で紫シンボル+1")
    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-04-e1" }), "PX19-04-e1 発揮")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PURPLE_COST3), "トラッシュからコスト3紫単色をノーコスト召喚")
    assert(gw.cores === 0, "この効果で召喚したスピリットでは神託できない（コア0のまま）")
}

console.log("=== 4. PX19-05 紺碧のゼロ（神技：コスト5以下破壊→青1色スピリット/ネクサスへコア・候補厳密検査・Lv2シンボル追加） ===")
{
    const s = game("px19-05-candidates", true)
    const gw = putOnField(s, "p1", PX19_05, 3)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    const blueSp = putOnField(s, "p1", BLUE_SPIRIT, 1)
    const blueNex = putOnField(s, "p1", BLUE_NEXUS, 0)
    const redNex = putOnField(s, "p1", RED_NEXUS, 0)
    const dualNex = putOnField(s, "p1", DUAL_BLUE_NEXUS, 0)
    const oppCost1 = putOnField(s, "p2", RED_VANILLA, 1)

    assert(countSymbols(s.players.p1, ["blue"]) === 4, "PX19-05-e2: Lv2で青シンボル+1")

    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-05-e1" }), "PX19-05-e1 発揮")
    if (s.pendingChoice?.candidates?.includes(oppCost1.instanceId)) {
        ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppCost1.instanceId }), "破壊対象選択")
    }

    assert(s.pendingChoice !== null && (s.pendingChoice.candidates?.length ?? 0) > 0, "コア置き先の選択が出る")
    const cands = s.pendingChoice!.candidates!
    assert(cands.includes(blueSp.instanceId), "青単色スピリットが候補に入る")
    assert(cands.includes(blueNex.instanceId), "青単色通常ネクサスが候補に入る")
    assert(!cands.includes(redNex.instanceId), "赤ネクサスは候補に入らない")
    assert(!cands.includes(dualNex.instanceId), "青赤2色ネクサスは候補に入らない")
    assert(!cands.includes(gw.instanceId), "創界神ネクサスは候補に入らない")

    ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: blueNex.instanceId }), "青単色ネクサスにボイドから1コア")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppCost1.instanceId), "コスト5以下を破壊")
    assert(blueNex.cores === 1, "青単色ネクサスのコアが0→1")
}
{
    const s = game("px19-05-non")
    const gw = putOnField(s, "p1", PX19_05, 3)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    putOnField(s, "p2", COST8_BIG, 1)
    enterAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-05-e1" }) !== null, "コスト6以上のみなら発揮できない")
}

console.log("=== 5. PX19-06 閃光のゼロ（神技：BP-2000＋Q24394破壊耐性でもドロー・Q24395非BP0はドローなし・ターン制限なし・Lv2シンボル追加） ===")
{
    const s = game("px19-06-q24394")
    const gw = putOnField(s, "p1", PX19_06, 3)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    const oppImmune = putOnField(s, "p2", NO_DESTROY_SP, 1)
    assert(countSymbols(s.players.p1, ["yellow"]) === 1, "PX19-06-e2: Lv2で黄シンボル+1")

    const handBefore = s.players.p1.hand.length
    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-06-e1" }), "PX19-06-e1 発揮")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppImmune.instanceId), "Q24394: 破壊耐性で場に残る")
    assert(s.players.p1.hand.length === handBefore + 1, "Q24394: BP0にしたので破壊されなくても1枚ドロー")
}
{
    const s = game("px19-06-q24395")
    const gw = putOnField(s, "p1", PX19_06, 3)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    const oppBp3000 = putOnField(s, "p2", WHITE_COST4, 1)
    enterAttackFlash(s, atk.instanceId)

    const hand0 = s.players.p1.hand.length
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-06-e1" }), "1回目発揮")
    assert(effectiveBp(s, "p2", oppBp3000) === 1000, "BP3000→1000")
    assert(s.players.p1.hand.length === hand0, "Q24395: BP0になっていないのでドローしない")

    if (s.isFlashTiming && s.priorityPlayer === "p2") {
        ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    }
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PX19-06-e1" }), "2回目発揮（ターン制限なし）")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBp3000.instanceId), "2回目でBP0破壊")
    assert(s.players.p1.hand.length === hand0 + 1, "2回目で1枚ドロー")
}

console.log("=== 6. PB01-H01 紫乃宮 まゐ（神技：星竜BP+5000・神域：ヴルムがBP勝ちで相手ライフ-1） ===")
{
    const s = game("pb01-h01")
    const gw = putOnField(s, "p1", PB01_H01, 6)
    const wurm = putOnField(s, "p1", SIEGWURM, 1)
    const oppDef = putOnField(s, "p2", RED_VANILLA, 1)
    const lifeBefore = s.players.p2.life

    enterAttackFlash(s, wurm.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PB01-H01-e1" }), "PB01-H01-e1 発揮")
    assert(effectiveBp(s, "p1", wurm) === 9000, "星竜スピリットがBP4000→9000(+5000)")
    assert(gw.cores === 5, "神技後もコア5で神域Lv2維持")
    closeFlash(s)

    ok(declareBlock(s, "p2", oppDef.instanceId), "相手がブロック")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppDef.instanceId), "相手スピリットをBP比べで破壊")
    assert(s.players.p2.life === lifeBefore - 1, "PB01-H01-e2: ヴルムのバトル勝利で相手ライフ-1")
}
{
    const s = game("pb01-h01-non")
    putOnField(s, "p1", PB01_H01, 5)
    const nonWurm = putOnField(s, "p1", WHITE_COST4, 1)
    const oppDef = putOnField(s, "p2", RED_VANILLA, 1)
    const lifeBefore = s.players.p2.life
    enterAttackFlash(s, nonWurm.instanceId)
    closeFlash(s)
    ok(declareBlock(s, "p2", oppDef.instanceId), "相手がブロック")
    closeFlash(s)
    assert(s.players.p2.life === lifeBefore, "非ヴルムではPB01-H01-e2は発火しない")
}

console.log("=== 7. PB01-H02 黒田 環奈（神技：家臣回収→相手バウンス・神域：エンド時相手手札6枚以上→4枚に） ===")
{
    const s = game("pb01-h02")
    const gw = putOnField(s, "p1", PB01_H02, 5)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    const oppSp = putOnField(s, "p2", RED_VANILLA, 1)
    s.players.p1.trashCards = [KASHIN_SP]
    s.players.p2.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]

    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PB01-H02-e1" }), "PB01-H02-e1 発揮")
    assert(s.players.p1.hand.includes(KASHIN_SP), "トラッシュから家臣スピリットを回収")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "回収したので相手スピリットを手札に戻す")
    assert(s.players.p2.hand.length === 6, "相手手札が6枚")

    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    const trashBefore = s.players.p2.trashCards.length
    ok(handleAction(s, "p1", { type: "endTurn" }), "エンドステップへ")
    assert(s.players.p2.trashCards.length === trashBefore + 2, `PB01-H02-e2: 相手手札6枚が4枚になるよう2枚破棄（破棄数=${s.players.p2.trashCards.length - trashBefore}）`)
}
{
    const s = game("pb01-h02-non")
    putOnField(s, "p1", PB01_H02, 2)
    s.players.p2.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    const trashBefore = s.players.p2.trashCards.length
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックへ")
    ok(handleAction(s, "p1", { type: "endTurn" }), "エンドへ")
    assert(s.players.p2.trashCards.length === trashBefore, "相手手札5枚以下ではPB01-H02-e2は破棄しない")
}

console.log("=== 8. PB01-H03 マイサンシャイン（神技：コスト3以下呪鬼回復・神域：Q24432マジック使用時バウンス／アクセルは不可） ===")
{
    const s = game("pb01-h03")
    const gw = putOnField(s, "p1", PB01_H03, 7)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    const juki = putOnField(s, "p1", PURPLE_COST3, 1)
    juki.isRested = true
    const oppSp = putOnField(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = [SIMPLE_MAGIC]

    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "PB01-H03-e1" }), "PB01-H03-e1 発揮")
    drain(s)
    assert(!juki.isRested, `コスト3以下の系統：呪鬼スピリットが回復（juki.isRested=${juki.isRested}）`)

    if (s.isFlashTiming && s.priorityPlayer === "p2") {
        ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    }
    ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }), "フラッシュマジック使用")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "PB01-H03-e2(Q24432): マジック使用後に相手スピリットをバウンス")
}
{
    const s = game("pb01-h03-accel")
    putOnField(s, "p1", PB01_H03, 4)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    const oppSp = putOnField(s, "p2", RED_VANILLA, 1)
    s.players.p1.hand = [PB02_G01]
    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB02-G01-e1" }), "アクセル使用")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "Q24432: アクセルはマジック使用ではないのでPB01-H03-e2不発")
}

console.log("=== 9. PB02-G01 空の大怪獣ラドン（1964）（アクセル：ネクサス破壊＋ドロー＋ゴジラ有りなら召喚／無しなら手元） ===")
{
    const s = game("pb02-g01-summon", true)
    const atk = putOnField(s, "p1", GODZILLA_54, 1)
    const oppNex = putOnField(s, "p2", RED_NEXUS, 0)
    s.players.p1.hand = [PB02_G01]
    const handBefore = s.players.p1.hand.length

    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB02-G01-e1" }), "ラドン アクセル使用")
    if (s.pendingChoice?.candidates?.length) {
        ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppNex.instanceId }), "相手ネクサス選択")
    }
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === oppNex.instanceId), "相手ネクサス破壊")
    assert(s.pendingChoice !== null && (s.pendingChoice.options?.length ?? 0) === 2, "召喚するか手元に置くか2択が出る")
    const summonOpt = s.pendingChoice!.options!.find((o) => o.includes("召喚"))!
    ok(handleAction(s, "p1", { type: "resolveChoice", option: summonOpt }), "コストを支払わずに召喚を選択")
    drain(s)
    assert(s.players.p1.hand.length === handBefore, `手札1枚消費＋破壊1ドローで枚数維持（${s.players.p1.hand.length} vs ${handBefore}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PB02_G01), "ラドンがフィールドに召喚される")
    assert(!s.players.p1.tegamoto.includes(PB02_G01), "手元には行かない")
}
{
    const s = game("pb02-g01-tegamoto")
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    putOnField(s, "p2", RED_NEXUS, 0)
    s.players.p1.hand = [PB02_G01]
    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "PB02-G01-e1" }), "ラドン アクセル使用")
    assert(s.players.p1.tegamoto.includes(PB02_G01), "ゴジラ不在なので手元に置かれる")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === PB02_G01), "場には召喚されない")
}

console.log("=== 10. PB02-G03 暴竜アンギラス（1968）（緑扱いQ18270・疲労時耐性・Lv2アタック時ドロー＆バトル終了時回復） ===")
{
    const s = game("pb02-g03")
    const ang = putOnField(s, "p1", PB02_G03, 2)
    assert(instColors(ang).includes("red") && instColors(ang).includes("green"), "PB02-G03-e1(Q18270): 赤・緑の両方として扱う")

    const sImm = game("pb02-g03-imm")
    const angLv1 = putOnField(sImm, "p1", PB02_G03, 1)
    putOnField(sImm, "p2", PB02_G09, 2)
    enterAttackFlash(sImm, angLv1.instanceId)
    assert(angLv1.isRested === true, `アタックで疲労状態（isRested=${angLv1.isRested}）`)
    assert(sImm.players.p1.field.spirits.some((x) => x.instanceId === angLv1.instanceId), "PB02-G03-e2: 疲労中は相手ネクサス効果で破壊されない")

    const hand0 = s.players.p1.hand.length
    enterAttackFlash(s, ang.instanceId)
    assert(s.players.p1.hand.length === hand0 + 1, "PB02-G03-e3a: Lv2アタック時1枚ドロー")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(ang.isRested === true, `ゴジラ不在なのでバトル終了時に回復しない（isRested=${ang.isRested}, battle=${s.battle !== null}）`)

    ang.isRested = false
    putOnField(s, "p1", GODZILLA_54, 1)
    ok(handleAction(s, "p1", { type: "attack", instanceId: ang.instanceId }), "2回目アタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(ang.isRested === false, "PB02-G03-e3b: ゴジラありでバトル終了時に回復（1回目でターン1消費なし）")
}

console.log("=== 11. PB02-G07 インファント島の守護神モスラ（1966）（召喚時コア・離場時回復残しQ18276・Lv2バースト封じ） ===")
{
    const s = game("pb02-g07-summon")
    const godz = putOnField(s, "p1", GODZILLA_54, 1)
    s.players.p1.hand = [PB02_G07]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0 }), "モスラ召喚")
    const mothra = s.players.p1.field.spirits.find((x) => x.cardId === PB02_G07)!
    assert(mothra !== undefined && mothra.cores === 2, "PB02-G07-e1: 召喚時ボイドから自身に+1コア（1→2）")
    assert(godz.cores === 2, "PB02-G07-e1: ゴジラにもボイドから+1コア（1→2）")
}
{
    const s = game("pb02-g07-leave", true)
    const mothra = putOnField(s, "p1", PB02_G07, 1)
    s.players.p2.hand = [PB02_G10]
    enterAttackFlash(s, mothra.instanceId, "p1")
    ok(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }), "相手が放射熱線で破壊")
    if (s.pendingChoice?.candidates?.length) {
        ok(handleAction(s, "p2", { type: "resolveChoice", instanceId: mothra.instanceId }), "モスラ指定")
    }
    assert(s.pendingChoice !== null && (s.pendingChoice.options?.length ?? 0) > 0, "PB02-G07-e2: 場に残る任意選択が出る")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }), "残るを選択")
    drain(s)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === mothra.instanceId), "PB02-G07-e2: フィールドに残る")
    assert(mothra.cores === 2 && mothra.isRested === true, `ボイドから+1コアされて疲労状態（cores=${mothra.cores}, isRested=${mothra.isRested}）`)
}
{
    const s = game("pb02-g07-burst")
    const mothra = putOnField(s, "p1", PB02_G07, 3)
    placeBurst(s, "p2", LIFE_BURST)
    enterAttackFlash(s, mothra.instanceId)
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.burst !== null, "PB02-G07-e3: Lv2アタック中は相手バーストが発動できない")

    const sLv1 = game("pb02-g07-burst-lv1")
    const mothraLv1 = putOnField(sLv1, "p1", PB02_G07, 1)
    placeBurst(sLv1, "p2", LIFE_BURST)
    enterAttackFlash(sLv1, mothraLv1.instanceId)
    closeFlash(sLv1)
    takeLifeAndResolve(sLv1, "p2")
    assert(sLv1.players.p2.burst === null, "Lv1では相手バーストが発動できる")
}

console.log("=== 12. PB02-G09 神の化身 呉爾羅（Q24433神託・シンボルのみ赤扱い・転神・神域BP6000以下破壊） ===")
{
    const s = game("pb02-g09-oracle")
    s.players.p1.deck = [GODZILLA_54, PB02_G10, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    s.players.p1.hand = [PB02_G09]
    ok(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }), "呉爾羅配置")
    const gojiGw = s.players.p1.field.grandwalkers.find((x) => x.cardId === PB02_G09)!
    assert(gojiGw !== undefined, "呉爾羅が場にある")
    assert(s.players.p1.hand.includes(PB02_G10), "PB02-G10-e1b: 呉爾羅の神託で落ちた放射熱線を手札に加える")
    assert(gojiGw.cores === 2, "Q24433+PB02-G10-e1b: 神託1コア＋放射熱線効果1コア＝2コア")

    assert(countSymbols(s.players.p1, ["red"]) === 2 && countSymbols(s.players.p1, ["god"]) === 2, "PB02-G09-e1: 神シンボル2つが赤としても扱われる")
    assert(effectiveCost(s, "p1", getCard(PB02_G10)) === 3, "赤軽減2つが効きコスト5→3")
    assert(instColors(gojiGw).includes("red") && instColors(gojiGw).length === 1, "PB02-G09-e1: symbolOnlyで色変化なし")
}
{
    const s = game("pb02-g09-tenshin", true)
    const gojiGw = putOnField(s, "p1", PB02_G09, 4)
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    assert(s.pendingChoice !== null && (s.pendingChoice.options?.length ?? 0) > 0, "転神の任意確認が出る")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }), "転神を実行")
    assert(gojiGw.cores === 0, "4コア支払い")
    assert(gojiGw.tenshin !== undefined && effectiveBp(s, "p1", gojiGw) === 20000, "PB02-G09-e2: 転神してBP20000")
    endTurn(s)
    assert(gojiGw.tenshin === undefined, "ターン終了で転神解除")
}
{
    const s = game("pb02-g09-domain")
    putOnField(s, "p2", PB02_G09, 2)
    const small = putOnField(s, "p1", RED_VANILLA, 1)
    const big = putOnField(s, "p1", COST8_BIG, 9)
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s, "p1", { type: "attack", instanceId: small.instanceId }), "BP1000でアタック")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === small.instanceId), "PB02-G09-e3: BP6000以下アタックで破壊")
    if (s.battle) {
        closeFlash(s)
    }
    ok(handleAction(s, "p1", { type: "attack", instanceId: big.instanceId }), "BP12000でアタック")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === big.instanceId), "BP6001以上は破壊されない")
}

console.log("=== 13. PB02-G10 放射熱線（ゴジラ召喚オープン回収＋呉爾羅+1コア・フラッシュBP8000以下＆ゴジラありBP12000以上破壊） ===")
{
    const s = game("pb02-g10-open")
    const gojiGw = putOnField(s, "p1", PB02_G09, 0)
    s.players.p1.deck = [PB02_G10, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    s.players.p1.hand = [GODZILLA_OPEN]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0 }), "シン・ゴジラ召喚で4枚オープン")
    assert(s.players.p1.hand.includes(PB02_G10), "PB02-G10-e1a: オープンされた放射熱線を手札に加える")
    assert(gojiGw.cores >= 1, "PB02-G10-e1a: 呉爾羅にボイドから+1コア（神託分も含め増加）")
}
{
    const s = game("pb02-g10-flash-with")
    const atk = putOnField(s, "p1", GODZILLA_54, 1)
    const oppSmall = putOnField(s, "p2", RED_VANILLA, 1)
    const oppBig = putOnField(s, "p2", COST8_BIG, 9)
    s.players.p1.hand = [PB02_G10]
    enterAttackFlash(s, atk.instanceId)
    ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }), "放射熱線フラッシュ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "BP8000以下を破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "ゴジラありでBP12000以上も破壊")

    const sNo = game("pb02-g10-flash-no")
    const atkNo = putOnField(sNo, "p1", RED_VANILLA, 1)
    const oppSmallNo = putOnField(sNo, "p2", RED_VANILLA, 1)
    const oppBigNo = putOnField(sNo, "p2", COST8_BIG, 9)
    sNo.players.p1.hand = [PB02_G10]
    enterAttackFlash(sNo, atkNo.instanceId)
    ok(handleAction(sNo, "p1", { type: "castMagic", handIndex: 0 }), "放射熱線フラッシュ（ゴジラなし）")
    assert(!sNo.players.p2.field.spirits.some((x) => x.instanceId === oppSmallNo.instanceId), "BP8000以下は破壊")
    assert(sNo.players.p2.field.spirits.some((x) => x.instanceId === oppBigNo.instanceId), "ゴジラなしではBP12000以上は破壊されない")
}

{
    const s = game("px19-ui-check")
    const gw = putOnField(s, "p1", PX19_05, 3)
    const atk = putOnField(s, "p1", RED_VANILLA, 1)
    putOnField(s, "p2", RED_VANILLA, 1)
    enterAttackFlash(s, atk.instanceId)
    const skills = grandwalkerSkills(s, "p1", gw)
    assert(skills.some((x) => x.effectId === "PX19-05-e1"), "grandwalkerSkillsにPX19-05-e1が出る")
}

console.log("すべてのチェックに合格しました 🎉（part2362）")
