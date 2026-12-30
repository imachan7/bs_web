// smoke パート2286（BS51 の4枚：10thX03・RV005・RV008・XX03。部品：上限の共有計算・maxCostAsSelf の {plus}・bpMinusBonus の合体・ownGrandwalkersAtMost）
import { execSync } from "node:child_process"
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
import { attachBrave } from "../../server/src/logic/brave"
import { giveTimed, bpGainOf, effectiveCost, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyBpThresholdBonusFor } from "../../shared/rules/targetCandidates"
import { bpMinusBonusTotal } from "../../shared/rules/kyoka"
import { countSymbols, instanceSymbolMarks } from "../../shared/rules/symbols"
import { instBaseCost } from "../../shared/rules/level"
import { activatableAbilities } from "../../shared/rules/activation"

const TEN = "BS51-10thX03" // 天蠍神騎スコル・スピアX（青・コスト5・光導・化神・異合）
const RV5 = "BS51-RV005" // 暗黒の魔剣ダーク・ブレード（赤・神話ブレイヴ・コスト5）
const RV8 = "BS51-RV008" // 光翼の神剣エンジェリックフェザー（黄・神話ブレイヴ・コスト5）
const XX3 = "BS51-XX03" // 創界神アレックス＝ロロ（創界神ネクサス・ウル）
const GIGA = "BS06-012" // 巨竜ギガノトン（赤・地竜・コスト7。Lv2 アタック時 BP4000以下の相手を破壊）
const RED_SPIRIT = "SD06-005" // ツインブレード・ドラゴン（赤・コスト5・スピリット）
const BLUE_SPIRIT_5 = "BS03-091" // 戦闘獣バン・ファロー（青・コスト5・非地竜・効果なし）
const ROKU = "BS01-002" // ロクケラトプス（赤・地竜・コスト1・バニラ）
const LIGHT_BRAVE_BLUE = "BS26-063" // 天蠍星鎧ブレイヴスコーピオン（青・光導・コスト6）
const OLIN_RED = "BS44-X07" // 創界神アポローン（赤・オリン）
const OLIN_WHITE = "BS44-X09" // 創界神アルテミス（白・オリン）
const BS46_010 = "BS46-010" // 龍星の狩人ロクシアース（Lv2 の BP破壊効果の上限が +1000×オリンの創界神ネクサスのコア数）
const COST13 = "CB08-X03" // 仮面ライダーブレイド キングフォーム（黄・コスト13）
const COST20 = "CB08-XX01" // 仮面ライダーオーマジオウ（多色・コスト20。コスト16以上の代わり）
const VANILLA = "BS01-002"
const ULT5 = "BS24-059" // アルティメット・プテラトマホーク（赤・コスト5・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TEN).name === "天蠍神騎スコル・スピアX" && getCard(TEN).cost === 5, "10thX03 確認")
    assert(getCard(RV5).braveKind === "saga" && getCard(RV5).colors.includes("red"), "RV005 確認")
    assert(getCard(RV8).braveKind === "saga" && getCard(RV8).colors.includes("yellow"), "RV008 確認")
    assert(getCard(XX3).nexusKind === "grandwalker", "XX03 確認")
    assert(getCard(GIGA).name === "巨竜ギガノトン" && getCard(GIGA).family.includes("地竜"), "GIGA 確認")
    assert(getCard(RED_SPIRIT).cost === 5 && getCard(BLUE_SPIRIT_5).cost === 5, "コスト5のスピリット 確認")
    assert(getCard(LIGHT_BRAVE_BLUE).family.includes("光導") && getCard(LIGHT_BRAVE_BLUE).type === "brave", "光導のブレイヴ 確認")
    assert(getCard(OLIN_RED).family.includes("オリン") && getCard(OLIN_WHITE).family.includes("オリン"), "オリン 確認")
    assert(getCard(BS46_010).name === "龍星の狩人ロクシアース", "BS46-010 確認")
    assert(getCard(COST13).cost === 13 && getCard(COST20).cost === 20, "高コストのスピリット 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombinedBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.spirits.push(br)
    attachBrave(s, pid, host, br)
    refreshLevelAsOverrides(s)
    return br
}

// 相手のスピリットの今の実効BPを target にそろえる（期間つきの BP 増減で合わせる）
function setBp(s: GameState, inst: ReturnType<typeof createInstance>, pid: PlayerId, target: number): void {
    const now = effectiveBp(s, pid, inst)
    if (now !== target) giveTimed(s, inst, { type: "bp", amount: target - now }, "turn", pid)
    assert(effectiveBp(s, pid, inst) === target, `実効BPを ${target} に合わせた`)
}

function bpOf(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): number {
    return effectiveBp(s, pid, inst)
}

// ━━━ 1. RV005（創界神ネクサスと合体）：地竜の BP破壊の上限 +1000×赤のトラッシュ枚数（コア3個のとき） ━━━
console.log("=== 1. RV005：コア3個のとき、地竜の「BP◯以下を破壊」の上限が+3000（赤3枚） ===")
{
    const s = game("rv5-up")
    const gw = putGw(s, "p1", XX3, 3)
    s.players.p1.trashCards = [ROKU, ROKU, ROKU, BLUE_SPIRIT_5]
    putCombinedBrave(s, "p1", gw, RV5)
    const giga = putSpirit(s, "p1", GIGA, 2)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, GIGA, giga) === 3000, "コア3個・赤3枚 → 地竜の上限 +3000")
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, BLUE_SPIRIT_5, putSpirit(s, "p1", BLUE_SPIRIT_5, 1)) === 0, "地竜でないスピリットの効果には増えない")

    const s2 = game("rv5-core2")
    const gw2 = putGw(s2, "p1", XX3, 2)
    s2.players.p1.trashCards = [ROKU, ROKU, ROKU]
    putCombinedBrave(s2, "p1", gw2, RV5)
    const giga2 = putSpirit(s2, "p1", GIGA, 2)
    assert(destroyBpThresholdBonusFor(s2, "p1", "spirit", true, GIGA, giga2) === 0, "コア2個では増えない（条件の創界神が3個未満）")

    // 実際の操作：アタックして Lv2 の「BP4000以下」の上限が +3000 の 7000 まで届く
    const s3 = game("rv5-attack")
    const gw3 = putGw(s3, "p1", XX3, 3)
    s3.players.p1.trashCards = [ROKU, ROKU, ROKU]
    putCombinedBrave(s3, "p1", gw3, RV5)
    const giga3 = putSpirit(s3, "p1", GIGA, 3)
    const near = putSpirit(s3, "p2", ROKU, 1)
    setBp(s3, near, "p2", 7000)
    const over = putSpirit(s3, "p2", BLUE_SPIRIT_5, 1)
    setBp(s3, over, "p2", 7001)
    s3.phase = "attack"
    s3.turn = 3
    assert(handleAction(s3, "p1", { type: "attack", instanceId: giga3.instanceId }) === null, "ギガノトンでアタック宣言")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === near.instanceId), "上限ちょうど +3000（7000）の相手は破壊された")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === over.instanceId), "上限を超える相手（7001）は候補に出ず破壊されない")
}

// ━━━ 2. RV005（スピリットと合体）：アタック時 BP+10000・直接アタック（疲労の相手も指定） ━━━
console.log("=== 2. RV005：スピリット合体中、アタック時 BP+10000、疲労の相手も指定してアタック ===")
{
    const s = game("rv5-spirit")
    const sp = putSpirit(s, "p1", RED_SPIRIT, 1)
    putCombinedBrave(s, "p1", sp, RV5)
    const base = bpOf(s, "p1", sp)
    const rested = putSpirit(s, "p2", ROKU, 1)
    rested.isRested = true
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId, targetSpiritInstanceId: rested.instanceId }) === null, "疲労しているスピリットを指定してアタック")
    assert(bpOf(s, "p1", sp) === base + 10000, "アタック中は BP+10000")
    assert(s.battle?.directed === true, "疲労の相手を直接指定したアタックとして成立している")
}

console.log("=== 2b. RV005：「創界神」を持つスピリットでは、BP+10000 も直接アタックも無い ===")
{
    // 実カードに「創界神」の系統を持つスピリットは無いので、系統だけ一時的に付けて確かめ、必ず戻す
    const original = getCard(RED_SPIRIT).family
    try {
        getCard(RED_SPIRIT).family = [...original, "創界神"]
        const s = game("rv5-gw-family")
        const sp = putSpirit(s, "p1", RED_SPIRIT, 1)
        putCombinedBrave(s, "p1", sp, RV5)
        const base = bpOf(s, "p1", sp)
        const rested = putSpirit(s, "p2", ROKU, 1)
        rested.isRested = true
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId, targetSpiritInstanceId: rested.instanceId }) !== null, "創界神を持つスピリットは疲労の相手を指定できない")
        assert(bpOf(s, "p1", sp) === base, "創界神を持つスピリットは BP+10000 にならない")
    } finally {
        getCard(RED_SPIRIT).family = original
    }
}

// ━━━ 3. BS46-010：「払えるか」の判定と解決で上限が同じ（オリンの創界神ネクサスのコア数ぶん） ━━━
console.log("=== 3. BS46-010：上限 +1000×オリンのコア数（判定と解決が同じ値） ===")
{
    const s = game("bs46-010")
    putGw(s, "p1", OLIN_RED, 1)
    putGw(s, "p1", OLIN_WHITE, 1)
    const rok = putSpirit(s, "p1", BS46_010, 3)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, BS46_010, rok) === 2000, "オリンのコア2個（2枚）→ +2000")
    const target = putSpirit(s, "p2", ROKU, 1)
    setBp(s, target, "p2", 5000)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: rok.instanceId }) === null, "ロクシアースでアタック宣言")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "上限 4000+2000 で BP5000 の相手が破壊される")

    const s2 = game("bs46-010-none")
    const rok2 = putSpirit(s2, "p1", BS46_010, 3)
    const t2 = putSpirit(s2, "p2", ROKU, 1)
    setBp(s2, t2, "p2", 5000)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: rok2.instanceId }) === null, "オリンなしでもアタック宣言できる")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === t2.instanceId), "オリンが無ければ上限 4000 のままで BP5000 は破壊されない")
}

// ━━━ 4. RV008（合体）：BP-5000 で BP0 なら手札に戻す・アルティメット合体中だけコスト0・黄の創界神で BP- が3000深く ━━━
console.log("=== 4. RV008：アタック時の BP-5000 と手札に戻す、回復は1回、2回目も BP- は働く ===")
{
    const s = game("rv8-return")
    const sp = putSpirit(s, "p1", RED_SPIRIT, 1)
    putCombinedBrave(s, "p1", sp, RV8)
    const target = putSpirit(s, "p2", ROKU, 1)
    setBp(s, target, "p2", 5000)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "合体スピリットでアタック")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "BP5000 → BP0 の相手は場から離れる")
    assert(s.players.p2.hand.includes(ROKU), "BP0になった相手は手札に戻る")
    assert(!sp.isRested, "このターンに1回の回復で、アタックした自分のスピリットは回復している")

    const s2 = game("rv8-stay")
    const sp2 = putSpirit(s2, "p1", RED_SPIRIT, 1)
    putCombinedBrave(s2, "p1", sp2, RV8)
    const t2 = putSpirit(s2, "p2", ROKU, 1)
    setBp(s2, t2, "p2", 6000)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "BP6000 の相手へアタック")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === t2.instanceId), "BP1000 のまま残った相手は手札に戻らない")

    // 2回目のアタックでも BP- は働く。回復は1回だけなので、2回目のアタック後は疲労したままになる
    const t3 = putSpirit(s, "p2", ROKU, 1)
    setBp(s, t3, "p2", 5000)
    if (s.battle) {
        assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス（フラッシュを閉じる）")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス（フラッシュ終了）")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "1回目のバトル：ライフで受ける")
    }
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "2回目のアタック")
    if (s.battle) {
        assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス（フラッシュを閉じる）")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス（フラッシュ終了）")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2回目のバトル：ライフで受ける")
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === t3.instanceId), "2回目のアタックでも BP- は働く")
    assert(sp.isRested, "回復はターンに1回なので、2回目のアタック後は疲労したまま")
}

console.log("=== 4b. RV008：アルティメット合体中だけブレイヴのコストが0 ・ 黄の創界神で BP- が3000深く ===")
{
    const s = game("rv8-cost")
    const sp = putSpirit(s, "p1", RED_SPIRIT, 1)
    putCombinedBrave(s, "p1", sp, RV8)
    assert(instBaseCost(sp) === 5 + 5, "スピリット合体中はブレイヴのコスト5が乗る（合計10）")
    const gw = putGw(s, "p1", XX3, 3)
    putCombinedBrave(s, "p1", gw, RV8)
    assert(bpMinusBonusTotal(s, "p1", "spirit") === 3000, "黄の創界神（XX03 Lv2）と合体中は BP- が3000深くなる")

    // アルティメットと合体中はブレイヴのコストが0（合計はアルティメットのコストのまま）
    const su = game("rv8-ult-cost")
    const ult = createInstance(ULT5, su.turn, 1)
    su.players.p1.field.ultimates.push(ult)
    refreshLevelAsOverrides(su)
    const base = instBaseCost(ult)
    putCombinedBrave(su, "p1", ult, RV8)
    assert(instBaseCost(ult) === base, "アルティメット合体中はブレイヴのコストが0（合計は元のアルティメットのコストのまま）")

    const s2 = game("rv8-spirit-no")
    const sp2 = putSpirit(s2, "p1", RED_SPIRIT, 1)
    putCombinedBrave(s2, "p1", sp2, RV8)
    assert(bpMinusBonusTotal(s2, "p1", "spirit") === 0, "スピリットと合体中は BP- が深くならない")
}

// ━━━ 5. 10thX03：合体なし（コスト5）・星界放 ━━━
console.log("=== 5. 10thX03：星界放（コスト15の相手は6色の創界神ネクサスのコア2個を払うと破壊できる） ===")
{
    const s = game("ten-pay", true)
    const gw = putGw(s, "p1", XX3, 3)
    const ten = putSpirit(s, "p1", TEN, 2)
    const target = putSpirit(s, "p2", COST13, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ten.instanceId }) === null, "10thX03 でアタック宣言")
    if (s.pendingChoice) {
        const pc = s.pendingChoice
        assert(pc.pid === "p1", "払うかどうかを持ち主に確かめる")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "払う")
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "払えばコスト13（上限15）の相手を破壊できる")
    assert(gw.cores === 1, "払った2個は創界神ネクサスから出る（3個→1個）")

    const s4 = game("ten-decline", true)
    putGw(s4, "p1", XX3, 3)
    const ten4 = putSpirit(s4, "p1", TEN, 2)
    const notPaid = putSpirit(s4, "p2", COST13, 1)
    s4.phase = "attack"
    assert(handleAction(s4, "p1", { type: "attack", instanceId: ten4.instanceId }) === null, "コスト13の相手がいる場面でアタック")
    if (s4.pendingChoice) assert(handleAction(s4, "p1", { type: "resolveChoice" }) === null, "払わない（発動しない）")
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === notPaid.instanceId), "払わなければコスト13の相手は破壊されない")

    const s2 = game("ten-cost20", true)
    putGw(s2, "p1", XX3, 3)
    const ten2 = putSpirit(s2, "p1", TEN, 2)
    const big = putSpirit(s2, "p2", COST20, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ten2.instanceId }) === null, "コスト20の相手がいる場面でアタック")
    if (s2.pendingChoice) assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options![0]! }) === null, "払う")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "コスト16以上（ここは20）は払っても破壊できない")

    const s3 = game("ten-cheap", true)
    const ten3 = putSpirit(s3, "p1", TEN, 2)
    const cheap = putSpirit(s3, "p2", ROKU, 1)
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: ten3.instanceId }) === null, "コスト5以下の相手がいる場面でアタック")
    if (s3.pendingChoice) assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "払わない（発動しない）")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === cheap.instanceId), "コスト5以下なら払わなくても破壊できる")
}

console.log("=== 5b. 10thX03：スピリット状態の「光導」のブレイヴだけ BP+10000・青シンボル+1 ===")
{
    const s = game("ten-aura")
    putSpirit(s, "p1", TEN, 1)
    const lightBrave = putSpirit(s, "p1", LIGHT_BRAVE_BLUE, 0)
    const redBrave = putSpirit(s, "p1", RV5, 0)
    const blue = (inst: ReturnType<typeof createInstance>) => instanceSymbolMarks(inst).filter((m) => m === "blue").length
    const s0 = game("ten-aura-base")
    const lightBase = putSpirit(s0, "p1", LIGHT_BRAVE_BLUE, 0)
    assert(bpGainOf(s, lightBrave) === 10000, "光導のブレイヴ（スピリット状態）は BP+10000")
    assert(blue(lightBrave) === blue(lightBase) + 1, "光導のブレイヴは青シンボルが1つ増える")
    assert(bpGainOf(s, redBrave) === 0, "光導でないブレイヴは変わらない")
}

// ━━━ 6. XX03：《神託》・【神技：3】・Lv2 の色 ━━━
console.log("=== 6. XX03：【神技：3】は創界神ネクサスが2つ以下のときだけ（一覧にも出ない） ===")
{
    const s = game("xx03-skill-ok")
    const xx = putGw(s, "p1", XX3, 3)
    s.phase = "main"
    s.players.p1.trashCards = [OLIN_RED]
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: xx.instanceId, effectId: "BS51-XX03-e2" }) === null, "創界神ネクサスが1つのとき【神技：3】を起動できる")
    assert(xx.cores === 0, "コア3個をボイドに置いた")
    assert(s.players.p1.field.grandwalkers.length === 2, "トラッシュの創界神ネクサスを配置した（計2つ）")

    const s2 = game("xx03-skill-ng")
    const xx2 = putGw(s2, "p1", XX3, 3)
    putGw(s2, "p1", OLIN_RED, 0)
    putGw(s2, "p1", OLIN_WHITE, 0)
    s2.phase = "main"
    s2.players.p1.trashCards = [OLIN_RED]
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: xx2.instanceId, effectId: "BS51-XX03-e2" }) !== null, "創界神ネクサスが3つのとき断られる")
    assert(xx2.cores === 3, "断られたときはコアも減らない")
}

console.log("=== 6b. XX03：配置時の《神託》で落ちた3枚から1枚を手札に（残りはトラッシュ） ===")
{
    const s = game("xx03-oracle", true)
    const xx = createInstance(XX3, s.turn, 0)
    s.players.p1.field.grandwalkers.push(xx)
    refreshLevelAsOverrides(s)
    s.players.p1.deck = [OLIN_RED, ROKU, COST13, ...s.players.p1.deck]
    s.players.p1.trashCards = []
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", xx, { type: "oracleDeploy" })
    const confirm = s.pendingChoice
    assert(confirm !== null && confirm.kind === "option" && confirm.options!.length === 1, "《神託》の「置きますか？」の確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: confirm!.options![0]! }) === null, "置く")
    assert(s.players.p1.trashCards.length === 3, "前提：デッキの上の3枚がトラッシュに置かれた")
    const pc = s.pendingChoice
    assert(pc?.kind === "card" && pc.cardZone === "trash" && pc.cardIndices?.length === 3, "3枚のどれを手札に加えるかを選ばせる")
    const pick = s.players.p1.trashCards.indexOf(COST13)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pick }) === null, "コスト13のカードを選ぶ")
    assert(s.players.p1.hand.length === handBefore + 1 && s.players.p1.hand.includes(COST13), "選んだ1枚だけが手札に加わった")
    assert(s.players.p1.trashCards.length === 2 && s.pendingChoice === null, "残り2枚はトラッシュに残る")
}
{
    // 前からトラッシュにあったカードと、別の創界神ネクサスの《神託》では加えられない
    const s = game("xx03-oracle-old", true)
    const xx = createInstance(XX3, s.turn, 0)
    s.players.p1.field.grandwalkers.push(xx)
    refreshLevelAsOverrides(s)
    s.players.p1.deck = [ROKU, ROKU, ROKU, ...s.players.p1.deck]
    s.players.p1.trashCards = [COST13]
    resolveAction(s, "p1", xx, { type: "oracleDeploy" })
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "置く")
    const old = s.players.p1.trashCards.indexOf(COST13)
    assert(!(s.pendingChoice?.cardIndices ?? []).includes(old), "前からトラッシュにあったカードは候補に出ない")
}
{
    const s = game("xx03-oracle-other", true)
    putGw(s, "p1", XX3, 0)
    const other = createInstance(OLIN_RED, s.turn, 0)
    s.players.p1.field.grandwalkers.push(other)
    refreshLevelAsOverrides(s)
    s.players.p1.trashCards = []
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", other, { type: "oracleDeploy" })
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "別の創界神ネクサスの《神託》で置く")
    assert(s.players.p1.trashCards.length === 3 && s.players.p1.hand.length === handBefore && s.pendingChoice === null, "別の創界神ネクサスの《神託》では手札に加えない")
}

console.log("=== 6c. XX03：Lv2（コア3個）で6色と究極のシンボル、Lv1 ではならない ===")
{
    const s = game("xx03-color-lv1")
    const xx1 = putGw(s, "p1", XX3, 2)
    const s2 = game("xx03-color-lv2")
    const xx2 = putGw(s2, "p1", XX3, 3)
    const sixColors = ["red", "purple", "green", "white", "yellow", "blue"] as const
    assert(sixColors.every((c) => countSymbols(s2.players.p1, [c]) >= 1), "Lv2（コア3個）ではシンボルが6色として数えられる")
    assert(countSymbols(s.players.p1, ["ultimate"]) === 0 && countSymbols(s2.players.p1, ["ultimate"]) >= 1, "Lv2 では究極のシンボル、Lv1 では無い")
    s2.phase = "main"
    s2.players.p1.trashCards = [OLIN_RED]
    const listed = activatableAbilities(s2, "p1", xx2).some((a) => a.effectId === "BS51-XX03-e2")
    assert(listed, "創界神ネクサスが1つのとき【神技：3】は起動できる一覧に出る")
    putGw(s2, "p1", OLIN_RED, 0)
    putGw(s2, "p1", OLIN_WHITE, 0)
    assert(!activatableAbilities(s2, "p1", xx2).some((a) => a.effectId === "BS51-XX03-e2"), "創界神ネクサスが3つのとき【神技：3】は一覧に出ない")
}

console.log("=== 5c. 10thX03：軽減シンボルの神は、赤のシンボルでも軽減できる（reductionAlsoColor・scope:self） ===")
{
    const s = game("ten-reduction-base")
    const base = effectiveCost(s, "p1", getCard(TEN))
    const s2 = game("ten-reduction-red")
    for (let i = 0; i < 3; i++) putSpirit(s2, "p1", ROKU, 1)
    const reduced = effectiveCost(s2, "p1", getCard(TEN))
    assert(base === 5, "前提：場に何もなければコスト5のまま")
    assert(reduced < base, "場の赤のシンボル3つで軽減できる（軽減シンボルの神を赤として数える）")
}

console.log("=== 7. 破壊の上限の計算は共有側の1か所だけ（写しがあると、軸を足したときに片方が読み漏らす） ===")
{
    const files = execSync("git grep -lE 'kind [!=]== \"destroyBpThresholdBonus\"' -- shared server/src public/src", { encoding: "utf8" }).trim().split("\n")
    assert(files.join() === "shared/rules/targetCandidates.ts", `上限の追加を読むのは targetCandidates.ts だけ（実際：${files.join("・")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2286）")
