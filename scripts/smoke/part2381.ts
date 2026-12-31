// smoke パート2381（転醒編 BS52 u01・u02 の26枚・65エントリ。#2621 PR②）
// 参照：docs/design/BS5253_PLAN_basic.md、BS52_QA.md（Q8171等は対象外2枚、Q8195/Q8196/Q8214/Q8222/Q8224/Q8225/Q20738/Q20739/Q20745/Q20746/Q20747）
// BS52-002・BS52-053 は既存部品不足のため未実装（PR本文参照）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { hasHeavyArmorAgainst, instHasColor } from "../../shared/rules"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_OPENER = "BS47-029" // ゴッドシーカー 天空鳥キジバトゥーラ（緑・召喚時オープン）
const AMAHARA_GW = "BS49-X10" // 創界神スサノヲ（アマハラ）
const DAN_GW = "BS48-SP01" // 馬神 弾（赤創界神）
const DAN6_GW = "BS47-10thX02" // 創界神ダン（6色）
const MAI_GW = "BSC32-022" // ヴィオレ魔ゐ（紫創界神）
const MAI2_GW = "PB01-H01" // 紫乃宮 まゐ（赤創界神）
const RORO_GW = "BS44-XX02" // 創界神ロロ（6色）
const YELLOW_GW = "BS45-X08" // 創界神イシス（黄）
const BLUE_GW = "BS45-X09" // 創界神セト（青）
const PURPLE_GW = "BS44-X08" // 創界神オシリス（紫）
const SAJIT_NOVA = "BS51-10thX04" // 超龍騎神グラン・サジット・ノヴァ
const STRIKE = "BS12-X04" // 月光神龍ルナテック・ストライクヴルム
const SHUKUN = "BS31-X01" // 戦国龍ソウルドラゴン（主君）
const KODO5 = "BS10-X06" // 天蠍神騎スコル・スピア（光導・コスト5）
const ZOHEI5 = "BS04-071" // スチーム・ゴレム（造兵・コスト5）
const GREEN_BRAVE = "BS12-053" // オオヅツナナフシ（緑ブレイヴ・合体条件コスト3以上）
const BLUE_NEXUS = "BS03-113" // 力奪う凱旋門（青ネクサス・コスト3）
const SAJIT = "BS13-X01" // 光龍騎神サジット・アポロドラゴン
const JEEK = "BS01-X01" // 龍皇ジークフリード（古竜・コスト6）
const CHOSEI = "SD51-X02" // 滅神星龍ダークヴルム・ノヴァX（超星）
const DOMA5 = "BS10-046" // 龍仙公主（導魔・コスト5）
const DOMA = "BS10-045" // 闇魔女サブリナ（導魔）
const YELLOW_KESHIN = "BS45-X05" // 星天使女神イシスター（黄・化神）

console.log("=== 前提: カードの機械確認 ===")
{
    const expect: [string, string, string][] = [
        ["BS52-001", "リューマン・ダッシュ", "spirit"], ["BS52-003", "パイオニア バード・ドラゴン", "spirit"],
        ["BS52-004", "修験竜テンゲン", "spirit"], ["BS52-020", "ヘ音獣リスクレフ", "spirit"],
        ["BS52-027", "五線獣ライノスコア", "spirit"], ["BS52-032", "小氷姫クラーラ", "spirit"],
        ["BS52-033", "天照機巧・第九位アメノマヒトツ", "spirit"], ["BS52-035", "氷女王ヴェルン・フロスト", "spirit"],
        ["BS52-039", "ピュア・ペンタン", "spirit"], ["BS52-040", "ゴッドシーカー ドルイドの占い師セイラム", "spirit"],
        ["BS52-041", "ドルイドの少女ブリジット", "spirit"], ["BS52-043", "森の司祭メルガ", "spirit"],
        ["BS52-044", "君想うトリックスター", "spirit"], ["BS52-049", "異海人シュモッケン", "spirit"],
        ["BS52-050", "異海人シャークマン", "spirit"], ["BS52-CP01", "金牛大斧ゴールデン・タウラス・アックス", "brave"],
        ["BS52-CP02", "双魚魔砲ピスケカルバリン", "brave"], ["BS52-CP06", "魔導双剣ジェミナイヴズ", "brave"],
        ["BS52-CP07", "堕天聖杖エルア", "brave"], ["BS52-CP08", "天秤魔槍ライブラジャベリン", "brave"],
        ["BS52-CP09", "アイツの帰還", "magic"], ["BS52-CP10", "プロミスドロー", "magic"],
        ["BS52-CP11", "終わらぬ戦い", "magic"], ["BS52-CP12", "アメジストスター", "magic"],
        ["BS52-CP13", "ホワイトストライク", "magic"], ["BS52-CP14", "最後のカード", "magic"],
    ]
    for (const [id, name, type] of expect) assert(getCard(id).name === name && getCard(id).type === type, `${id}は${name}`)
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(GREEN_OPENER).colors.includes("green"), "補助カード確認")
    assert(getCard(AMAHARA_GW).family.includes("アマハラ") && getCard(DAN_GW).name.includes("弾"), "創界神補助確認")
    assert(getCard(RORO_GW).colors.length === 6 && getCard(KODO5).family.includes("光導") && getCard(KODO5).cost === 5, "6色・光導補助確認")
    assert(getCard(SAJIT_NOVA).name === "超龍騎神グラン・サジット・ノヴァ" && getCard(STRIKE).name.includes("ストライクヴルム"), "サジット・ストライク補助確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

// 選択待ちを肯定側で答え切る（対象は先頭候補、任意は発動・加える・残る等を優先）
function drain(s: GameState, prefer: string[] = []): void {
    for (let i = 0; i < 40 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && (pc.candidates?.length ?? 0) > 0) {
            const id = prefer.find((p) => pc.candidates!.includes(p)) ?? pc.candidates![0]!
            if (handleAction(s, pc.pid, { type: "resolveChoice", instanceId: id }) !== null) break
        } else if ((pc.options?.length ?? 0) > 0) {
            const opts = pc.options!
            const pick = prefer.find((p) => opts.some((o) => o.includes(p)))
                ?? opts.find((o) => /発動する|手札に加える|残る|支払う|戻す|破棄する|オープンする|召喚する|配置する|加える/.test(o) && !/しない|発揮しない/.test(o))
                ?? opts[0]!
            const opt = opts.find((o) => o.includes(pick)) ?? pick
            if (handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) !== null) break
        } else if ((pc.candidates?.length ?? 0) > 0) {
            if (handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! }) !== null) break
        } else break
    }
}
function fieldHas(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.nexuses, ...f.grandwalkers].some((x) => x.cardId === cardId)
}
function attackLife(s: GameState, pid: PlayerId, attacker: CardInstance): void {
    s.phase = "attack"
    s.turnPlayer = pid
    assert(act(s, pid, { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    drain(s)
    const defender = pid === "p1" ? "p2" : "p1"
    takeLifeAndResolve(s, defender)
    drain(s)
}
function combine(s: GameState, pid: PlayerId, host: CardInstance, braveId: string): CardInstance {
    const brave = createInstance(braveId, s.turn, 1)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return brave
}
function cast(s: GameState, pid: PlayerId, cardId: string, timing: "main" | "flash"): void {
    s.players[pid].hand = [cardId]
    assert(act(s, pid, { type: "castMagic", handIndex: 0, timing }) === null, `${cardId} ${timing}使用`)
    drain(s)
}
// フラッシュマジックはバトルのフラッシュタイミングで使う。味方1体のアタックで開いてから使用する
function castFlash(s: GameState, cardId: string): void {
    const attacker = putOnField(s, "p1", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "フラッシュ用アタック宣言")
    drain(s)
    if (s.priorityPlayer !== "p1") act(s, s.priorityPlayer, { type: "pass" })
    cast(s, "p1", cardId, "flash")
}

console.log("=== BS52-001 Lv2アタック時ドロー／Lv1では引かない ===")
{
    const s = game("001")
    const me = putOnField(s, "p1", "BS52-001", 2)
    attackLife(s, "p1", me)
    assert(s.players.p1.hand.length === 1, "001-e1: Lv2アタックで1枚ドロー")
    const s1 = game("001-lv1")
    const me1 = putOnField(s1, "p1", "BS52-001", 1)
    attackLife(s1, "p1", me1)
    assert(s1.players.p1.hand.length === 0, "001: Lv1ではドローしない")
}

console.log("=== BS52-003 召喚時オープン／Lv2相手創界神シンボル0 ===")
{
    const s = game("003", true)
    const me = putOnField(s, "p1", "BS52-003", 1)
    s.players.p1.deck.unshift("BS52-001", VANILLA, VANILLA)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.includes("BS52-001"), "003-e1: 起幻・赤カードを手札へ")
    assert(s.players.p1.trashCards.length === 2, "003-e1: 残り2枚破棄")
    const s2 = game("003-lv2")
    putOnField(s2, "p1", "BS52-003", 2)
    const gw = putOnField(s2, "p2", DAN_GW, 1)
    assert(instanceSymbolCount(gw) === 0, "003-e2: Lv2で相手創界神シンボル0")
    const s3 = game("003-lv1")
    putOnField(s3, "p1", "BS52-003", 1)
    const gw3 = putOnField(s3, "p2", DAN_GW, 1)
    assert(instanceSymbolCount(gw3) > 0, "003: Lv1ではシンボルは残る")
}

console.log("=== BS52-004 アマハラ創界神へ起幻／ソウルコアでアタック不可・耐性／フラッシュ起動 ===")
{
    const s = game("004")
    const me = putOnField(s, "p1", "BS52-004", 1)
    const gw = putOnField(s, "p1", AMAHARA_GW, 1)
    const ally = putOnField(s, "p1", VANILLA, 1)
    assert(spiritHasFamily(s, "p1", gw, "起幻"), "004-e1a: アマハラ創界神に起幻が付く")
    assert(!spiritHasFamily(s, "p1", ally, "起幻"), "004-e1a: 通常スピリットには付かない")
    me.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) !== null, "004-e1b: ソウルコア中はアタックできない")
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    drain(s)
    assert(fieldHas(s, "p1", "BS52-004"), "004-e1c: ソウルコア中は相手効果を受けない")
    const s2 = game("004-act")
    const me2 = putOnField(s2, "p1", "BS52-004", 2)
    const ally2 = putOnField(s2, "p1", VANILLA, 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: ally2.instanceId }) === null, "004: 味方アタックでフラッシュを開く")
    drain(s2)
    if (s2.priorityPlayer !== "p1") act(s2, s2.priorityPlayer, { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS52-004-e2" }) === null, "004-e2: フラッシュ起動")
    drain(s2)
    assert(me2.isRested && s2.players.p1.hand.length === 1, "004-e2: 疲労して1枚ドロー")
}

console.log("=== BS52-020 オープンで手札へ（手札4枚で3枚）／手札6枚不可／音速／赤扱い ===")
{
    const s = game("020", true)
    const opener = putOnField(s, "p1", GREEN_OPENER, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.deck.unshift("BS52-020", "BS52-020", "BS52-020", VANILLA)
    fireSummonTrigger(s, "p1", opener)
    drain(s)
    assert(s.players.p1.hand.filter((c) => c === "BS52-020").length === 3, "020-e1: 手札4枚で3枚とも加えられる")
    const s2 = game("020-full", true)
    const opener2 = putOnField(s2, "p1", GREEN_OPENER, 1)
    s2.players.p1.hand = Array.from({ length: 6 }, () => VANILLA)
    s2.players.p1.deck.unshift("BS52-020", VANILLA, VANILLA, VANILLA)
    fireSummonTrigger(s2, "p1", opener2)
    drain(s2)
    assert(!s2.players.p1.hand.includes("BS52-020"), "020-e1: 手札6枚では加えられない")
    const s3 = game("020-onsoku")
    putOnField(s3, "p1", DAN_GW, 2)
    const attacker = putOnField(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = ["BS52-020"]
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    assert(act(s3, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "020: 相手アタック宣言")
    if (s3.priorityPlayer !== "p1") act(s3, s3.priorityPlayer, { type: "pass" })
    const err = handleAction(s3, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS52-020-e2" } })
    assert(err === null, `020-e2: 音速召喚が通る（${err ?? ""}）`)
    drain(s3)
    assert(fieldHas(s3, "p1", "BS52-020"), "020-e2: 場に出る")
    const inst = s3.players.p1.field.spirits.find((x) => x.cardId === "BS52-020")!
    assert(instHasColor(inst, "red") && instHasColor(inst, "green"), "020-e3: 赤としても扱う")
}

console.log("=== BS52-027 召喚時緑ブレイヴ無償召喚／Lv2アタック時リザーブ+合体中追加 ===")
{
    const s = game("027", true)
    const me = putOnField(s, "p1", "BS52-027", 1)
    s.players.p1.hand = [GREEN_BRAVE]
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(fieldHas(s, "p1", GREEN_BRAVE) || s.players.p1.field.combinedBraves.some((b) => b.cardId === GREEN_BRAVE), "027-e1: 緑ブレイヴを召喚")
    const s2 = game("027-atk")
    const me2 = putOnField(s2, "p1", "BS52-027", 2)
    const before = s2.players.p1.reserve
    attackLife(s2, "p1", me2)
    assert(s2.players.p1.reserve >= before + 1, "027-e2: アタック時リザーブにコア")
    const s3 = game("027-combined")
    const me3 = putOnField(s3, "p1", "BS52-027", 2)
    combine(s3, "p1", me3, GREEN_BRAVE)
    const before3 = s3.players.p1.reserve
    attackLife(s3, "p1", me3)
    assert(s3.players.p1.reserve >= before3 + 2, "027-e2: 合体中はさらに1個")
}

console.log("=== BS52-032 召喚時相手手札までドロー／Lv2重装甲付与 ===")
{
    const s = game("032")
    const me = putOnField(s, "p1", "BS52-032", 1)
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.length === 4, "032-e1: 相手と同じ4枚までドロー")
    const s2 = game("032-armor")
    putOnField(s2, "p1", "BS52-032", 2)
    const queen = putOnField(s2, "p1", "BS52-035", 1)
    refreshLevelAsOverrides(s2)
    assert(hasHeavyArmorAgainst(queen, ["red"], s2) && hasHeavyArmorAgainst(queen, ["green"], s2), "032-e2: 白・氷姫に重装甲：赤/緑")
    assert(!hasHeavyArmorAgainst(queen, ["blue"], s2), "032-e2: 青には装甲なし")
}

console.log("=== BS52-033 召喚時ネクサス戻し／主君・自身が疲労で残る／フラッシュ起動 ===")
{
    const s = game("033", true)
    const me = putOnField(s, "p1", "BS52-033", 1)
    const nexus = putOnField(s, "p2", BLUE_NEXUS, 1)
    assert(fieldHas(s, "p2", BLUE_NEXUS), "033: 相手ネクサスが場にいる")
    fireSummonTrigger(s, "p1", me)
    drain(s, [nexus.instanceId])
    assert(!fieldHas(s, "p2", BLUE_NEXUS), "033-e1: 相手ネクサスをデッキ下へ")
    const s2 = game("033-revive", true)
    putOnField(s2, "p1", "BS52-033", 1)
    const shukun = putOnField(s2, "p1", SHUKUN, 1)
    const opp = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "主君" } })
    drain(s2, ["残る"])
    assert(fieldHas(s2, "p1", SHUKUN) && shukun.isRested, "033-e2: 主君が疲労状態で残る")
    const s3 = game("033-act")
    const me3 = putOnField(s3, "p1", "BS52-033", 3)
    const target = putOnField(s3, "p2", VANILLA, 1)
    const ally3 = putOnField(s3, "p1", VANILLA, 1)
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: ally3.instanceId }) === null, "033: 味方アタックでフラッシュを開く")
    drain(s3)
    if (s3.priorityPlayer !== "p1") act(s3, s3.priorityPlayer, { type: "pass" })
    assert(act(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BS52-033-e3" }) === null, "033-e3: フラッシュ起動")
    drain(s3, [target.instanceId])
    assert(!fieldHas(s3, "p2", VANILLA) && s3.players.p2.hand.includes(VANILLA), "033-e3: BP7000以下を手札へ")
}

console.log("=== BS52-035 召喚時コア2個／起幻アタック・ブロック時1コスト回復（ターン1回共有）／相手ターン耐性 ===")
{
    const s = game("035")
    const me = putOnField(s, "p1", "BS52-035", 1)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(me.cores === 3, "035-e1: ボイドからコア2個")
    const s2 = game("035-atk", true)
    putOnField(s2, "p1", "BS52-035", 1)
    const ally = putOnField(s2, "p1", "BS52-001", 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "035: 起幻アタック宣言")
    drain(s2)
    assert(!ally.isRested, "035-e2a: 1コスト支払ってアタッカー回復")
    const s3 = game("035-block", true)
    putOnField(s3, "p1", "BS52-035", 1)
    const blocker = putOnField(s3, "p1", "BS52-001", 1)
    const attacker = putOnField(s3, "p2", VANILLA, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    assert(act(s3, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "035: 相手アタック宣言")
    drain(s3)
    assert(declareBlock(s3, "p1", blocker.instanceId) === null, "035: 起幻ブロック宣言")
    drain(s3)
    assert(!blocker.isRested, "035-e2b: 1コスト支払ってブロッカー回復")
    const s4 = game("035-immune")
    putOnField(s4, "p1", "BS52-035", 2)
    const opp = putOnField(s4, "p2", VANILLA, 1)
    s4.turnPlayer = "p2"
    resolveAction(s4, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "氷姫" } })
    drain(s4)
    assert(fieldHas(s4, "p1", "BS52-035"), "035-e3: 相手ターン中は相手効果を受けない")
}

console.log("=== BS52-039 相手効果ライフ減少を1コスト召喚で防ぐ／Lv3アタック・ブロック時ドロー ===")
{
    const s = game("039")
    s.turnPlayer = "p2"
    s.players.p1.hand = ["BS52-039"]
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    drain(s)
    assert(s.players.p1.life === 5 && fieldHas(s, "p1", "BS52-039"), "039-e1: 1コスト召喚してライフが減らない")
    const s2 = game("039-atk")
    const me2 = putOnField(s2, "p1", "BS52-039", 3)
    attackLife(s2, "p1", me2)
    assert(s2.players.p1.hand.length === 1, "039-e2a: Lv3アタック時ドロー")
    const s3 = game("039-block")
    const me3 = putOnField(s3, "p1", "BS52-039", 3)
    const attacker = putOnField(s3, "p2", VANILLA, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    assert(act(s3, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "039: 相手アタック")
    drain(s3)
    assert(declareBlock(s3, "p1", me3.instanceId) === null, "039: ブロック宣言")
    drain(s3)
    assert(s3.players.p1.hand.length === 1, "039-e2b: Lv3ブロック時ドロー")
}

console.log("=== BS52-040 召喚時オープン／Lv2導魔コスト4以上バウンス耐性 ===")
{
    const s = game("040", true)
    const me = putOnField(s, "p1", "BS52-040", 1)
    s.players.p1.deck.unshift(YELLOW_KESHIN, VANILLA, VANILLA)
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.includes(YELLOW_KESHIN), "040-e1: 黄・化神カードを手札へ")
    const s2 = game("040-immune", true)
    putOnField(s2, "p1", "BS52-040", 2)
    const doma = putOnField(s2, "p1", DOMA5, 1)
    const opp = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"], family: "導魔" } })
    drain(s2, [doma.instanceId])
    assert(fieldHas(s2, "p1", DOMA5), "040-e2: 導魔コスト5は手札に戻らない")
    resolveAction(s2, "p2", opp, { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit"], family: "導魔" } })
    drain(s2, [doma.instanceId])
    assert(fieldHas(s2, "p1", DOMA5), "040-e2: 導魔コスト5はデッキにも戻らない")
}

console.log("=== BS52-041 召喚時破棄が導魔ならデッキ下ドロー／Lv2トラッシュ導魔耐性 ===")
{
    const s = game("041", true)
    const me = putOnField(s, "p1", "BS52-041", 1)
    s.players.p1.deck.unshift(DOMA)
    s.players.p1.deck[s.players.p1.deck.length - 1] = "BS52-001"
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(s.players.p1.hand.includes("BS52-001"), "041-e1: 導魔破棄でデッキ下からドロー")
    const s2 = game("041-trash")
    putOnField(s2, "p1", "BS52-041", 2)
    s2.players.p1.trashCards = [DOMA, VANILLA]
    const opp = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "moveCards", from: "trash", count: 1, dest: "excluded", side: "opponent", pick: { family: "導魔" } })
    drain(s2)
    assert(s2.players.p1.trashCards.includes(DOMA), "041-e2: トラッシュの導魔は相手効果を受けない")
}

console.log("=== BS52-043 召喚時（破棄なしでも）トラッシュから導魔コスト5以上回収／Lv2手札5枚以下耐性・7枚同時破棄 ===")
{
    const s = game("043", true)
    const me = putOnField(s, "p1", "BS52-043", 1)
    s.players.p1.trashCards = [DOMA5]
    fireSummonTrigger(s, "p1", me)
    // 破棄の任意確認は断る（Q8224）
    if (s.pendingChoice?.options?.some((o) => /しない/.test(o))) {
        const opt = s.pendingChoice.options.find((o) => /しない/.test(o))!
        handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: opt })
    }
    drain(s)
    assert(s.players.p1.hand.includes(DOMA5), "043-e1: 破棄しなくても導魔コスト5以上を手札へ")
    const s2 = game("043-hand5")
    putOnField(s2, "p1", "BS52-043", 2)
    s2.players.p1.hand = Array.from({ length: 5 }, () => VANILLA)
    const opp = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 1, random: true })
    drain(s2)
    assert(s2.players.p1.hand.length === 5, "043-e2: 手札5枚以下では相手手札破棄を受けない")
    const s3 = game("043-hand7")
    putOnField(s3, "p1", "BS52-043", 2)
    s3.players.p1.hand = Array.from({ length: 7 }, () => VANILLA)
    const opp3 = putOnField(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3, { type: "discard", from: "hand", side: "opponent", count: 3, random: true })
    drain(s3)
    assert(s3.players.p1.hand.length === 4, "043-e2/Q8225: 手札7枚で3枚同時破棄なら3枚とも破棄")
}

console.log("=== BS52-044 軽減赤扱い／召喚時オープン無償召喚／Lv2アタック・ブロック時デッキ下ドロー ===")
{
    const s = game("044-cost")
    putOnField(s, "p1", VANILLA, 1) // 赤シンボル
    s.players.p1.hand = ["BS52-044"]
    assert(effectiveCost(s, "p1", getCard("BS52-044")) < getCard("BS52-044").cost, "044-e1: 軽減シンボル赤扱いで赤シンボルが効く")
    const s2 = game("044-summon", true)
    const me2 = putOnField(s2, "p1", "BS52-044", 1)
    s2.players.p1.deck.unshift(DOMA5, VANILLA, VANILLA)
    fireSummonTrigger(s2, "p1", me2)
    drain(s2)
    assert(fieldHas(s2, "p1", DOMA5), "044-e2: 導魔スピリットを無償召喚")
    const s3 = game("044-atk")
    const me3 = putOnField(s3, "p1", "BS52-044", 2)
    s3.players.p1.deck[s3.players.p1.deck.length - 1] = "BS52-001"
    attackLife(s3, "p1", me3)
    assert(s3.players.p1.hand.includes("BS52-001"), "044-e3a: アタック時デッキ下ドロー")
    const s4 = game("044-block")
    const me4 = putOnField(s4, "p1", "BS52-044", 2)
    s4.players.p1.deck[s4.players.p1.deck.length - 1] = "BS52-001"
    const attacker = putOnField(s4, "p2", VANILLA, 1)
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    assert(act(s4, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "044: 相手アタック")
    drain(s4)
    assert(declareBlock(s4, "p1", me4.instanceId) === null, "044: ブロック宣言")
    drain(s4)
    assert(s4.players.p1.hand.includes("BS52-001"), "044-e3b: ブロック時デッキ下ドロー")
}

console.log("=== BS52-049 相手破壊時コスト3以下破壊／Lv2ブロックされない相手をブロック／相手創界神で耐性 ===")
{
    const s = game("049", true)
    const me = putOnField(s, "p1", "BS52-049", 1)
    const target = putOnField(s, "p2", VANILLA, 1)
    const opp = putOnField(s, "p2", "BS52-001", 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "異合" } })
    drain(s, [target.instanceId])
    assert(!fieldHas(s, "p1", "BS52-049"), "049: 自身が破壊された")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "049-e1: コスト3以下相手スピリットを破壊")
    const s2 = game("049-immune")
    putOnField(s2, "p1", "BS52-049", 3)
    putOnField(s2, "p2", DAN_GW, 1)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "異合" } })
    drain(s2)
    assert(fieldHas(s2, "p1", "BS52-049"), "049-e2b: 相手創界神がある間は相手効果を受けない")
    // e2a canBlockUnblockable: 【神速】持ちは通常ブロックされない相手（BS01-015）ではなく、
    // 期間つき unblockable を付けたアタッカーを Lv2 の味方でブロックできるかで見る
    const s3 = game("049-block")
    putOnField(s3, "p1", "BS52-049", 3)
    const blocker = putOnField(s3, "p1", VANILLA, 1)
    const attacker = putOnField(s3, "p2", "BS52-001", 1)
    resolveAction(s3, "p2", attacker, { type: "timedEffect", duration: "turn", side: "own", count: 1, filter: { kinds: ["spirit"] }, content: [{ type: "unblockable" }] })
    drain(s3, [attacker.instanceId])
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    assert(act(s3, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "049: ブロックされないアタッカー宣言")
    drain(s3)
    assert(declareBlock(s3, "p1", blocker.instanceId) === null, "049-e2a: Lv2でブロックされない相手をブロックできる")
    drain(s3)
}

console.log("=== BS52-050 召喚時青ネクサス配置+コア／Lv2起幻青バウンス耐性（疲労で残る） ===")
{
    const s = game("050", true)
    const me = putOnField(s, "p1", "BS52-050", 1)
    s.players.p1.hand = [BLUE_NEXUS]
    fireSummonTrigger(s, "p1", me)
    drain(s)
    assert(fieldHas(s, "p1", BLUE_NEXUS), "050-e1: 青ネクサスを無償配置")
    const nexus = s.players.p1.field.nexuses.find((x) => x.cardId === BLUE_NEXUS)!
    assert(nexus.cores >= 1, "050-e1: 青ネクサスにボイドからコア1個")
    const s2 = game("050-revive", true)
    putOnField(s2, "p1", "BS52-050", 2)
    const ally = putOnField(s2, "p1", "BS52-049", 1)
    const opp = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"], family: "異合" } })
    drain(s2, ["残る", ally.instanceId])
    assert(fieldHas(s2, "p1", "BS52-049") && ally.isRested, "050-e2: 起幻・青が疲労状態で残る")
}

console.log("=== BS52-CP01 スピリット合体中BP比べ勝利でライフ→リザーブ／神域指定アタック（疲労相手・装甲無視・ホストコア不足不可） ===")
{
    const s = game("cp01")
    const host = putOnField(s, "p1", JEEK, 3) // 古竜・コスト6・BP10000
    combine(s, "p1", host, "BS52-CP01")
    const blocker = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "CP01: アタック宣言")
    drain(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "CP01: ブロック宣言")
    drain(s)
    // フラッシュ②を閉じて解決
    for (let i = 0; i < 6 && s.battle; i++) { if (act(s, s.priorityPlayer, { type: "pass" }) !== null) break; drain(s) }
    assert(!fieldHas(s, "p2", VANILLA), "CP01: BP比べで相手だけ破壊")
    assert(s.players.p2.life < 5, "CP01-e1: シンボル分ライフがリザーブへ")
    const s2 = game("cp01-domain")
    const gw = putOnField(s2, "p1", RORO_GW, 4)
    combine(s2, "p1", gw, "BS52-CP01")
    const ally = putOnField(s2, "p1", KODO5, 1) // 光導・コスト5
    const rested = putOnField(s2, "p2", VANILLA, 1)
    rested.isRested = true
    s2.phase = "attack"
    const err = act(s2, "p1", { type: "attack", instanceId: ally.instanceId, targetSpiritInstanceId: rested.instanceId })
    drain(s2)
    assert(err === null && s2.battle?.blockerInstanceId === rested.instanceId, `CP01-e2/Q20738: 疲労相手を指定アタック（${err ?? ""}）`)
    const s3 = game("cp01-domain-short")
    const gw3 = putOnField(s3, "p1", RORO_GW, 3)
    combine(s3, "p1", gw3, "BS52-CP01")
    const ally3 = putOnField(s3, "p1", KODO5, 1)
    const rested3 = putOnField(s3, "p2", VANILLA, 1)
    rested3.isRested = true
    s3.phase = "attack"
    const err3 = act(s3, "p1", { type: "attack", instanceId: ally3.instanceId, targetSpiritInstanceId: rested3.instanceId })
    assert(err3 !== null || s3.battle?.blockerInstanceId !== rested3.instanceId, "CP01-e2: ホストコア3個以下では指定不可")
}

console.log("=== BS52-CP02 スピリット合体中アタック時相手創界神コア／神域で相手手札破棄 ===")
{
    const s = game("cp02")
    const host = putOnField(s, "p1", JEEK, 1)
    combine(s, "p1", host, "BS52-CP02")
    const gw1 = putOnField(s, "p2", DAN_GW, 3)
    const gw2 = putOnField(s, "p2", PURPLE_GW, 2)
    attackLife(s, "p1", host)
    assert(gw1.cores === 2 && gw2.cores === 1, "CP02-e1: 相手創界神すべてからコア1個ずつボイドへ")
    const s2 = game("cp02-domain")
    const gw = putOnField(s2, "p1", PURPLE_GW, 4)
    combine(s2, "p1", gw, "BS52-CP02")
    const ally = putOnField(s2, "p1", VANILLA, 1)
    const opp = putOnField(s2, "p2", "BS52-001", 1)
    s2.players.p2.hand = [VANILLA, VANILLA]
    s2.phase = "attack"
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    drain(s2, [ally.instanceId])
    assert(!fieldHas(s2, "p1", VANILLA), "CP02: 味方が相手に破壊された")
    assert(s2.players.p2.hand.length === 1, "CP02-e2: 相手手札1枚ランダム破棄")
}

console.log("=== BS52-CP06 スピリット合体中導魔破棄でLv1/2戻し／神域オープン導魔手札・同ターン2回目不発 ===")
{
    const s = game("cp06")
    const host = putOnField(s, "p1", JEEK, 1)
    combine(s, "p1", host, "BS52-CP06")
    const target = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DOMA]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "CP06: アタック宣言")
    drain(s, [target.instanceId])
    assert(s.players.p1.trashCards.includes(DOMA), "CP06-e1: 手札の導魔を破棄")
    assert(!fieldHas(s, "p2", VANILLA), "CP06-e1: Lv1相手スピリットをデッキ下へ")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("cp06-domain")
    const gw = putOnField(s2, "p1", YELLOW_GW, 1)
    combine(s2, "p1", gw, "BS52-CP06")
    s2.players.p1.deck.unshift(DOMA, DOMA5)
    s2.players.p1.hand = [VANILLA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "CP06: メインで味方召喚")
    drain(s2)
    assert(s2.players.p1.hand.includes(DOMA), "CP06-e2: 導魔オープンで手札へ")
    s2.players.p1.hand = [VANILLA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "CP06: 2体目召喚")
    drain(s2)
    assert(!s2.players.p1.hand.includes(DOMA5), "CP06-e2: 同ターン2回目は不発")
}

console.log("=== BS52-CP07 スピリット合体中BP-10000でBP0デッキ下／神域光導を合体先コア2個だけで手札へ・合体先コア1個では払えない・自効果離脱不発 ===")
{
    const s = game("cp07")
    const host = putOnField(s, "p1", KODO5, 1) // コスト5（合体条件コスト4以上）
    combine(s, "p1", host, "BS52-CP07")
    const target = putOnField(s, "p2", "BS52-003", 1) // コスト3は対象外なのでコスト4の033を使う
    const target4 = putOnField(s, "p2", "BS52-033", 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "CP07: アタック宣言")
    drain(s, [target4.instanceId])
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target4.instanceId), "CP07-e1: コスト4をBP-10000しBP0でデッキ下へ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "CP07-e1: コスト3は対象外")
    takeLifeAndResolve(s, "p2")
    drain(s)
    const s2 = game("cp07-domain", true)
    const gw = putOnField(s2, "p1", YELLOW_GW, 6)
    combine(s2, "p1", gw, "BS52-CP07")
    const ally = putOnField(s2, "p1", KODO5, 1) // 光導
    const opp = putOnField(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "光導" } })
    drain(s2, [ally.instanceId])
    assert(!fieldHas(s2, "p1", KODO5) && s2.players.p1.hand.includes(KODO5), "CP07-e2/Q20745: 相手破壊の光導を手札へ")
    assert(gw.cores === 4, "CP07-e2: ホストコア2個をボイドへ")
    const s3 = game("cp07-own", true)
    const gw3 = putOnField(s3, "p1", YELLOW_GW, 4)
    combine(s3, "p1", gw3, "BS52-CP07")
    putOnField(s3, "p1", KODO5, 1)
    const own = putOnField(s3, "p1", VANILLA, 1)
    s3.phase = "attack"
    resolveAction(s3, "p1", own, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "光導" } })
    drain(s3)
    assert(!s3.players.p1.hand.includes(KODO5) && gw3.cores === 4, "CP07-e2: 自分の効果で離れたときは不発")
    // 黄の神話ブレイヴ合体中の創界神が2つあっても、払うのは合体先の「このネクサス」だけ
    const s4 = game("cp07-two-hosts", true)
    const gw4 = putOnField(s4, "p1", YELLOW_GW, 6)
    combine(s4, "p1", gw4, "BS52-CP07")
    const other4 = putOnField(s4, "p1", YELLOW_GW, 6)
    combine(s4, "p1", other4, "BS52-CP06")
    const ally4 = putOnField(s4, "p1", KODO5, 1)
    const opp4 = putOnField(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    resolveAction(s4, "p2", opp4, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "光導" } })
    drain(s4, [ally4.instanceId])
    assert(s4.players.p1.hand.includes(KODO5), "CP07-e2: 創界神2つでも光導を手札へ")
    assert(gw4.cores === 4 && other4.cores === 6, "CP07-e2: 合体先だけが2個減り、もう片方は減らない")
    // 合体先のコアが1個しか無ければ、もう片方にコアがあっても払えない
    const s5 = game("cp07-host-one-core", true)
    const gw5 = putOnField(s5, "p1", YELLOW_GW, 1)
    combine(s5, "p1", gw5, "BS52-CP07")
    const other5 = putOnField(s5, "p1", YELLOW_GW, 6)
    combine(s5, "p1", other5, "BS52-CP06")
    const ally5 = putOnField(s5, "p1", KODO5, 1)
    const opp5 = putOnField(s5, "p2", VANILLA, 1)
    s5.phase = "attack"
    resolveAction(s5, "p2", opp5, { type: "destroy", count: 1, filter: { kinds: ["spirit"], family: "光導" } })
    drain(s5, [ally5.instanceId])
    assert(!s5.players.p1.hand.includes(KODO5) && s5.players.p1.trashCards.includes(KODO5), "CP07-e2: 合体先コア1個では払えず手札に戻らない")
    assert(gw5.cores === 1 && other5.cores === 6, "CP07-e2: 払えないときはどちらのコアも減らない")
}

console.log("=== BS52-CP08 スピリット合体中スピリット破棄でバトル中相手手札使用不可・マジック破棄可／神域トラッシュ凍結 ===")
{
    const s = game("cp08")
    const host = putOnField(s, "p1", KODO5, 1)
    combine(s, "p1", host, "BS52-CP08")
    s.players.p2.deck.unshift(VANILLA)
    s.players.p2.hand = ["BS52-CP10"]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "CP08: アタック宣言")
    drain(s)
    assert(s.players.p2.trashCards.includes(VANILLA), "CP08-e1: 相手デッキ上1枚破棄")
    if (s.priorityPlayer !== "p2") act(s, s.priorityPlayer, { type: "pass" })
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "CP08-e1: バトル中相手は手札を使用できない")
    const s2 = game("cp08-magic")
    const host2 = putOnField(s2, "p1", KODO5, 1)
    combine(s2, "p1", host2, "BS52-CP08")
    s2.players.p2.deck.unshift("BS52-CP10")
    s2.players.p2.hand = ["BS52-CP10"]
    putOnField(s2, "p2", JEEK, 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "CP08: アタック宣言2")
    drain(s2)
    if (s2.priorityPlayer !== "p2") act(s2, s2.priorityPlayer, { type: "pass" })
    const err2 = handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 === null, "CP08-e1: マジック破棄なら手札使用可")
    drain(s2)
    const s3 = game("cp08-domain")
    const gw = putOnField(s3, "p1", BLUE_GW, 1)
    combine(s3, "p1", gw, "BS52-CP08")
    s3.players.p2.trashCards = [VANILLA]
    const own = putOnField(s3, "p1", "BS52-001", 1)
    resolveAction(s3, "p1", own, { type: "moveCards", from: "trash", count: 1, dest: "hand", side: "opponent" })
    drain(s3)
    assert(s3.players.p2.trashCards.includes(VANILLA), "CP08-e2: 相手トラッシュは効果を受けない")
}

console.log("=== BS52-CP09 メイン弾創界神回収／フラッシュBP合計7000破壊・弾なし不発 ===")
{
    const s = game("cp09")
    s.players.p1.trashCards = [DAN_GW, VANILLA]
    cast(s, "p1", "BS52-CP09", "main")
    assert(s.players.p1.hand.includes(DAN_GW), "CP09-e1: トラッシュの弾創界神を手札へ")
    const s2 = game("cp09-flash")
    putOnField(s2, "p1", DAN_GW, 1)
    const t1 = putOnField(s2, "p2", VANILLA, 1)
    const t2 = putOnField(s2, "p2", "BS52-001", 1)
    s2.phase = "attack"
    castFlash(s2, "BS52-CP09")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === t1.instanceId || x.instanceId === t2.instanceId), "CP09-e2: BP合計7000まで破壊")
    const s3 = game("cp09-none")
    const t3 = putOnField(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    castFlash(s3, "BS52-CP09")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === t3.instanceId), "CP09-e2: 弾/ダン創界神が無ければ不発")
}

console.log("=== BS52-CP10 メイン1+2ドロー／フラッシュジークBP+10000 ===")
{
    const s = game("cp10")
    putOnField(s, "p1", DAN6_GW, 1)
    cast(s, "p1", "BS52-CP10", "main")
    assert(s.players.p1.hand.length === 3, "CP10-e1: 1枚+ダン創界神で2枚ドロー")
    const s2 = game("cp10-none")
    cast(s2, "p1", "BS52-CP10", "main")
    assert(s2.players.p1.hand.length === 1, "CP10-e1: 弾/ダン無しは1枚だけ")
    const s3 = game("cp10-flash")
    const jeek = putOnField(s3, "p1", JEEK, 1)
    const before = effectiveBp(s3, "p1", jeek)
    s3.phase = "attack"
    castFlash(s3, "BS52-CP10")
    assert(effectiveBp(s3, "p1", jeek) === before + 10000, "CP10-e2: ジークにBP+10000")
}

console.log("=== BS52-CP11 メイン2ドロー+オープンbrave手札・残りデッキ上／フラッシュ2体破壊+創界神コア ===")
{
    const s = game("cp11", true)
    s.players.p1.deck.unshift(VANILLA, VANILLA, GREEN_BRAVE, VANILLA, VANILLA)
    cast(s, "p1", "BS52-CP11", "main")
    assert(s.players.p1.hand.includes(GREEN_BRAVE), "CP11-e1: オープンしたブレイヴを手札へ")
    assert(s.players.p1.hand.length === 3, "CP11-e1: 2ドロー+ブレイヴ1枚")
    const s2 = game("cp11-flash")
    const gw = putOnField(s2, "p1", DAN_GW, 1)
    putOnField(s2, "p2", VANILLA, 1)
    putOnField(s2, "p2", "BS52-001", 1)
    s2.phase = "attack"
    castFlash(s2, "BS52-CP11")
    assert(s2.players.p2.field.spirits.length === 0, "CP11-e2: BP7000以下2体破壊")
    assert(gw.cores === 3, "CP11-e2: 破壊した数だけ創界神にコア")
}

console.log("=== BS52-CP12 トラッシュから超星召喚で手札へ／フラッシュ魔ゐ・まゐどちらでも払う確認1つと名前なし後半不発 ===")
{
    const s = game("cp12-trash", true)
    s.players.p1.trashCards = ["BS52-CP12"]
    s.players.p1.hand = [CHOSEI]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "CP12: 超星召喚")
    drain(s)
    assert(s.players.p1.hand.includes("BS52-CP12"), "CP12-e1: 超星召喚時にトラッシュから手札へ")
    const s2 = game("cp12-mai", true)
    const mai = putOnField(s2, "p1", MAI_GW, 2)
    const oppGw = putOnField(s2, "p2", DAN_GW, 3)
    const target = putOnField(s2, "p2", VANILLA, 2)
    const atk2 = putOnField(s2, "p1", VANILLA, 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "CP12: フラッシュ用アタック")
    drain(s2)
    if (s2.priorityPlayer !== "p1") act(s2, s2.priorityPlayer, { type: "pass" })
    s2.players.p1.hand = ["BS52-CP12"]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "CP12: フラッシュ使用")
    drain(s2, [target.instanceId])
    assert(target.cores === 1, "CP12-e2: 相手スピリットのコア1個をリザーブへ")
    assert(mai.cores === 1 && oppGw.cores === 1, "CP12-e2: 魔ゐコア1個で相手創界神コア2個をボイドへ")
    const s3 = game("cp12-mai2", true)
    const mai2 = putOnField(s3, "p1", MAI2_GW, 2)
    const oppGw3 = putOnField(s3, "p2", DAN_GW, 3)
    putOnField(s3, "p2", VANILLA, 2)
    const atk3 = putOnField(s3, "p1", VANILLA, 1)
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "CP12: まゐ枝フラッシュ用アタック")
    drain(s3)
    if (s3.priorityPlayer !== "p1") act(s3, s3.priorityPlayer, { type: "pass" })
    s3.players.p1.hand = ["BS52-CP12"]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "CP12: まゐ枝フラッシュ")
    drain(s3)
    assert(mai2.cores === 1 && oppGw3.cores === 1, "CP12-e2: まゐでも相手創界神コア2個をボイドへ")
    const s4 = game("cp12-none", true)
    const oppGw4 = putOnField(s4, "p2", DAN_GW, 3)
    putOnField(s4, "p2", VANILLA, 2)
    s4.phase = "attack"
    castFlash(s4, "BS52-CP12")
    assert(oppGw4.cores === 3, "CP12-e2: 魔ゐ/まゐが無ければ後半不発")
}

console.log("=== BS52-CP13 ストライクヴルムでコスト4／フラッシュ2体デッキ下+合体創界神で全回復 ===")
{
    const s = game("cp13-cost")
    putOnField(s, "p1", STRIKE, 1)
    s.players.p1.hand = ["BS52-CP13"]
    assert(effectiveCost(s, "p1", getCard("BS52-CP13")) <= 4, "CP13-e1b: ストライクヴルムがいて手札コスト4")
    const sa = game("cp13-cost-a")
    putOnField(sa, "p1", "BS10-X04", 1) // 月光龍ストライク・ジークヴルム
    sa.players.p1.hand = ["BS52-CP13"]
    assert(effectiveCost(sa, "p1", getCard("BS52-CP13")) <= 4, "CP13-e1a: ストライク・ジークヴルムがいて手札コスト4")
    const s0 = game("cp13-cost-none")
    s0.players.p1.hand = ["BS52-CP13"]
    assert(effectiveCost(s0, "p1", getCard("BS52-CP13")) === 7, "CP13: いなければコスト7")
    const s2 = game("cp13-flash")
    const gw = putOnField(s2, "p1", DAN_GW, 1)
    combine(s2, "p1", gw, "BS52-CP01")
    const ally = putOnField(s2, "p1", VANILLA, 1)
    ally.isRested = true
    putOnField(s2, "p2", VANILLA, 1)
    putOnField(s2, "p2", "BS52-001", 1)
    s2.phase = "attack"
    castFlash(s2, "BS52-CP13")
    assert(s2.players.p2.field.spirits.length === 0, "CP13-e2: 相手2体をデッキ下へ")
    assert(!ally.isRested, "CP13-e2: 合体創界神があり味方全回復")
}

console.log("=== BS52-CP14 超星/光導を持つ／メインサジット全回収／フラッシュ貸与でグラン・サジット・ノヴァ勝利時ライフ2個 ===")
{
    const s = game("cp14-family")
    s.players.p1.trashCards = ["BS52-CP14"]
    const own = putOnField(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", own, { type: "moveCards", from: "trash", count: 1, dest: "hand", pick: { family: "超星" } })
    drain(s)
    assert(s.players.p1.hand.includes("BS52-CP14"), "CP14-e1a: 超星を持つものとしてトラッシュから回収できる")
    const s1b = game("cp14-family2")
    s1b.players.p1.trashCards = ["BS52-CP14"]
    const own1b = putOnField(s1b, "p1", VANILLA, 1)
    resolveAction(s1b, "p1", own1b, { type: "moveCards", from: "trash", count: 1, dest: "hand", pick: { family: "光導" } })
    drain(s1b)
    assert(s1b.players.p1.hand.includes("BS52-CP14"), "CP14-e1b: 光導を持つものとしてトラッシュから回収できる")
    const s2 = game("cp14-main", true)
    s2.players.p1.deck.unshift(SAJIT, SAJIT_NOVA, VANILLA, VANILLA)
    cast(s2, "p1", "BS52-CP14", "main")
    assert(s2.players.p1.hand.includes(SAJIT) && s2.players.p1.hand.includes(SAJIT_NOVA), "CP14-e2: サジット含むカードすべて手札へ")
    assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === VANILLA, "CP14-e2: 残りはデッキ下へ")
    const s3 = game("cp14-flash")
    const nova = putOnField(s3, "p1", SAJIT_NOVA, 1)
    const blocker = putOnField(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: nova.instanceId }) === null, "CP14: ノヴァアタック宣言")
    drain(s3)
    // フラッシュ①で CP14 を使用
    if (s3.priorityPlayer !== "p1") act(s3, s3.priorityPlayer, { type: "pass" })
    s3.players.p1.hand = ["BS52-CP14"]
    const err = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `CP14-e3: フラッシュ使用（${err ?? ""}）`)
    drain(s3)
    assert(declareBlock(s3, "p2", blocker.instanceId) === null, "CP14: ブロック宣言")
    drain(s3)
    for (let i = 0; i < 6 && s3.battle; i++) { if (act(s3, s3.priorityPlayer, { type: "pass" }) !== null) break; drain(s3) }
    assert(!fieldHas(s3, "p2", VANILLA), "CP14: BP比べで相手だけ破壊")
    assert(s3.players.p2.life === 3, "CP14-e3b: 相手ライフ2個をリザーブへ")
    void s
}

console.log("すべてのチェックに合格しました 🎉（part2381）")
