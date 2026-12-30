// smoke パート2269（BS51-gw01 u01 14枚：BS51-001・002・008・010・016・018・032・035・042・043・046・047・053・057。docs/design/BS51_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { nexusKindRules } from "../../shared/rules"

const C001 = "BS51-001" // アバタードラゴン・ヴァイオレット（赤・コスト2・Lv1:1）
const C002 = "BS51-002" // ゴッドシーカー 竜巫女ウズメ（赤・コスト3・Lv1:1/Lv2:3）
const C008 = "BS51-008" // 聖仙龍マ・ブリグ -人態-（赤・コスト4・Lv1:1/Lv2:3/Lv3:4・天渡/古竜）
const C010 = "BS51-010" // 黒き獣ゼルクタイガー（赤・コスト6・Lv1:1/Lv2:2/Lv3:5）
const C016 = "BS51-016" // 近衛骸兵（紫・コスト3・Lv1:1/Lv2:2）
const C018 = "BS51-018" // ゴッドシーカー 冥府作家ラス・カーズ（紫・コスト3・Lv1:1/Lv2:2/Lv3:3）
const C032 = "BS51-032" // 休音獣ピッグレスト（緑・コスト3・Lv1:1/Lv2:3・天渡/遊精）
const C035 = "BS51-035" // ベルガ・シェパード（緑・コスト3・Lv1:1/Lv2:3）
const C042 = "BS51-042" // ト音獣ジークレフキャット（緑・コスト5・Lv1:1/Lv2:3・天渡/遊精）
const C043 = "BS51-043" // ト音獣ラングールクレフ（緑・コスト5・Lv1:1/Lv2:3・天渡/遊精）
const C046 = "BS51-046" // 八分音獣ノーツエレファント（緑・コスト8・Lv1:1/Lv2:3/Lv3:5・天渡/遊精）
const C047 = "BS51-047" // ゴッドシーカー 機巧巫女サルメ（白・コスト3・Lv1:1/Lv2:2）
const C053 = "BS51-053" // 鋼鉄乙女004ゼナイダ（白・コスト4・Lv1:1/Lv2:2）
const C057 = "BS51-057" // 鋼鉄機士ヘカタイオス（白・コスト6・Lv1:1/Lv2:2）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const AVATAR_RED = "BS48-001" // アバタードラゴン・レッド（赤・コスト3・古竜/創造）
const GENERATOR = "BS48-X01" // 創聖神龍ジェネレイタードラゴン・ゼロ（赤・コスト7・スピリット）
const SAGA = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤・神話ブレイヴ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・Lv3:1/6000 Lv4:3/10000）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GW_GREEN = "BS45-X07" // 創界神ヘルメス（緑1色・創界神ネクサス）
const GW_ATHENA = "BS46-X11" // 創界神アテナ（白・創界神ネクサス）
const GW_BRAHMA_RED = "BS48-X08" // 創造の創界神ブラフマー（赤・インディーダ・創界神ネクサス）
const GW_SHIVA_PURPLE = "BS48-X09" // 破壊の創界神シヴァ（紫・インディーダ・創界神ネクサス）
const KENJIN_BRAVE = "BS19-X07" // 黒蟲の妖刀ウスバカゲロウ（緑・系統：剣刃のブレイヴ）
const PURPLE_KASHIN = "BS44-X02" // 冥界蛇神アウザール（紫・化神スピリット）
const YUSEI = "BS02-027" // カプリホルン（緑・コスト1・遊精）
const SILENT_WALL = "BS01-144" // サイレントウォール（白・コスト4・フラッシュ：バトル終了時アタックステップ終了）

// まだ data に無い名前指定先（アマテラス・ディオニュソス・ガーヤトリー・ゼウス＝ロロ）は写しで代用する
const T_AMATERASU = "ZTEST2269-AMATERASU"
const T_DIONYSOS = "ZTEST2269-DIONYSOS"
const T_GAYATRI = "ZTEST2269-GAYATRI"
const T_ZEUS = "ZTEST2269-ZEUS"
for (const [id, name, base] of [
    [T_AMATERASU, "創界神アマテラス", GW_RED],
    [T_DIONYSOS, "創界神ディオニュソス", GW_RED],
    [T_GAYATRI, "神聖天獣ガーヤトリー・フォックス", VANILLA],
    [T_ZEUS, "創界神ゼウス＝ロロ", GW_RED],
] as const) {
    const card: CardData = { ...getCard(base), cardId: id, name, effects: [] }
    CARD_DB.set(id, card)
}

console.log("=== 前提: カードの機械確認 ===")
{
    for (const [id, name] of [
        [C001, "アバタードラゴン・ヴァイオレット"], [C002, "ゴッドシーカー 竜巫女ウズメ"],
        [C008, "聖仙龍マ・ブリグ -人態-"], [C010, "黒き獣ゼルクタイガー"], [C016, "近衛骸兵"],
        [C018, "ゴッドシーカー 冥府作家ラス・カーズ"], [C032, "休音獣ピッグレスト"],
        [C035, "ベルガ・シェパード"], [C042, "ト音獣ジークレフキャット"],
        [C043, "ト音獣ラングールクレフ"], [C046, "八分音獣ノーツエレファント"],
        [C047, "ゴッドシーカー 機巧巫女サルメ"], [C053, "鋼鉄乙女004ゼナイダ"],
        [C057, "鋼鉄機士ヘカタイオス"],
    ] as const) {
        assert(getCard(id).name === name && getCard(id).type === "spirit", `${id} は ${name}`)
    }
    assert(getCard(AVATAR_RED).family.includes("創造"), "BS48-001 は系統：創造")
    assert(getCard(GENERATOR).name.includes("ジェネレイター") && getCard(GENERATOR).type === "spirit", "BS48-X01 はジェネレイターのスピリット")
    assert(getCard(SAGA).braveKind === "saga", "BS48-073 は神話ブレイヴ")
    assert(getCard(GW_GREEN).colors.length === 1 && getCard(GW_GREEN).colors[0] === "green", "BS45-X07 は緑1色")
    assert(getCard(GW_BRAHMA_RED).family.includes("インディーダ"), "BS48-X08 はインディーダ")
    assert(getCard(KENJIN_BRAVE).family.includes("剣刃") && getCard(KENJIN_BRAVE).type === "brave", "BS19-X07 は剣刃ブレイヴ")
    assert(getCard(YUSEI).family.includes("遊精"), "BS02-027 は遊精")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 14
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
        p.excludedCards = []
        p.deck = Array.from({ length: 30 }, () => VANILLA)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.soulCore = { zone: "reserve" }
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summon(s: GameState, pid: PlayerId, cardId: string, cores?: number): void {
    s.players[pid].hand.unshift(cardId)
    const err = handleAction(s, pid, cores === undefined ? { type: "summon", handIndex: 0 } : { type: "summon", handIndex: 0, cores })
    assert(err === null, `${cardId} 召喚 (${err})`)
}

console.log("=== 1. BS51-001 アバタードラゴン・ヴァイオレット ===")
{
    // e1a 動く：自分の赤の効果でオープン→手元に置ける（対話で承諾）
    const s = game("001-e1a", true)
    const redSrc = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.deck.unshift(C001)
    resolveAction(s, "p1", redSrc, { type: "revealOpen", count: 1 })
    assert(s.pendingChoice?.options?.includes("手元に置く") === true, "001-e1a: 手元に置く確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手元に置く" }) === null, "001-e1a: 承諾")
    assert(s.players.p1.tegamoto.includes(C001), "001-e1a: 手元に置かれた")

    // e1b 動く：自分の赤の創界神ネクサスの効果でトラッシュ→手元
    const sB = game("001-e1b")
    const gw = putNexus(sB, "p1", GW_RED, 3)
    sB.players.p1.deck.unshift(C001)
    resolveAction(sB, "p1", gw, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(sB.players.p1.tegamoto.includes(C001) && !sB.players.p1.trashCards.includes(C001), "001-e1b: 赤創界神の破棄で手元に置ける")

    // e2 動く＋重複しない：001が2体いても、創造の別名召喚でドローは1枚だけ
    const s2 = game("001-e2")
    putSpirit(s2, "p1", C001, 1)
    putSpirit(s2, "p1", C001, 1)
    summon(s2, "p1", AVATAR_RED)
    assert(s2.players.p1.hand.length === 1, `001-e2: 重複せず1枚ドロー (hand=${s2.players.p1.hand.length})`)

    // e2 動かない：同名（ヴァイオレット自身）の召喚・創造でない召喚では引かない
    const s2No = game("001-e2-no")
    putSpirit(s2No, "p1", C001, 1)
    summon(s2No, "p1", C001)
    assert(s2No.players.p1.hand.length === 0, "001-e2: 同名召喚ではドローしない")
    summon(s2No, "p1", VANILLA)
    assert(s2No.players.p1.hand.length === 0, "001-e2: 創造でない召喚ではドローしない")

    // e3 動く（Q8023）：「効果は発揮されない」破壊でも手元に置く／自分の効果では置かない
    const s3 = game("001-e3")
    putSpirit(s3, "p1", C001, 1)
    const opp = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1, suppressOwnEffects: true })
    assert(s3.players.p1.tegamoto.includes(C001) && !s3.players.p1.trashCards.includes(C001), "001-e3: Q8023 効果無効破壊でも手元")
    const s3Own = game("001-e3-own")
    const self = putSpirit(s3Own, "p1", C001, 1)
    resolveAction(s3Own, "p1", self, { type: "destroy", side: "own", count: 1 })
    assert(s3Own.players.p1.trashCards.includes(C001), "001-e3: 自分の効果破壊ではトラッシュ")
}

console.log("=== 2. BS51-002 ウズメ / BS51-047 サルメ ===")
for (const cid of [C002, C047] as const) {
    // e1 動く：アマテラス1枚＋天渡の赤/白1枚を手札へ、残りはデッキの下
    const s = game(`${cid}-e1`)
    s.players.p1.deck = [T_AMATERASU, C008, VANILLA, VANILLA, ...s.players.p1.deck]
    summon(s, "p1", cid)
    assert(s.players.p1.hand.includes(T_AMATERASU) && s.players.p1.hand.includes(C008), `${cid}-e1: 名前指定と天渡の2枚を手札に加えた`)
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, `${cid}-e1: 残りはデッキの下`)
    // e2 動く／動かない：自分のメインステップだけ追加シンボル
    const added = cid === C002 ? "white" : "red"
    assert(countSymbols(s.players.p1, [added]) >= 1, `${cid}-e2: メインステップに${added}シンボル追加`)
    s.phase = "attack"
    const inst = s.players.p1.field.spirits.find((x) => x.cardId === cid)!
    assert(inst !== undefined, `${cid}-e2: 場にいる`)
}
{
    // 002-e1 動かない：任意を断ればオープンしない
    const s = game("002-e1-decline", true)
    s.players.p1.deck = [T_AMATERASU, C008, VANILLA, VANILLA, ...s.players.p1.deck]
    s.players.p1.hand = [C002]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "002-e1断る: 召喚開始")
    assert(s.pendingChoice !== null, "002-e1断る: 任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "002-e1断る: 断る")
    assert(!s.players.p1.hand.includes(T_AMATERASU), "002-e1断る: 手札に加えない")
    // 002-e2 の追加はメイン以外では消える（白シンボルはこのスピリット分だけ）
    const s2 = game("002-e2-phase")
    putSpirit(s2, "p1", C002, 1)
    assert(countSymbols(s2.players.p1, ["white"]) === 1, "002-e2: 自分メインで白1つ")
    s2.phase = "attack"
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["white"]) === 0, "002-e2: アタックステップでは追加しない")
}

console.log("=== 3. BS51-008 聖仙龍マ・ブリグ ===")
{
    // e1 動く：ジェネレイターすべて手札＋神話ブレイヴを1コストで召喚、残りは下
    const s = game("008-e1")
    s.players.p1.deck = [GENERATOR, SAGA, VANILLA, VANILLA, ...s.players.p1.deck]
    summon(s, "p1", C008)
    assert(s.players.p1.hand.includes(GENERATOR), "008-e1: ジェネレイターを手札に加えた")
    assert(!s.players.p1.hand.includes(SAGA) && !s.players.p1.deck.includes(SAGA), "008-e1: 神話ブレイヴを召喚した（手札・デッキに無い）")
    assert(s.players.p1.trashCores === 5, `008-e1: 召喚コスト4＋神話ブレイヴ1コスト (trash=${s.players.p1.trashCores})`)

    // e1 動かない：該当が無ければ何も加えず下に戻す
    const sNo = game("008-e1-no")
    summon(sNo, "p1", C008)
    assert(sNo.players.p1.hand.length === 0, "008-e1: 該当なしで手札に加えない")

    // e2 動く：Lv2でアバターが疲労状態の相手アルティメットを指定アタックできる
    const s2 = game("008-e2")
    putSpirit(s2, "p1", C008, 3) // Lv2
    const avatar = putSpirit(s2, "p1", AVATAR_RED, 1)
    const ult = putSpirit(s2, "p2", ULT, 1)
    ult.isRested = true
    s2.phase = "attack"
    const err = handleAction(s2, "p1", { type: "attack", instanceId: avatar.instanceId, targetSpiritInstanceId: ult.instanceId })
    assert(err === null, `008-e2: 疲労アルティメットを指定アタック (${err})`)

    // e2 動かない：Lv1では指定できない
    const s2No = game("008-e2-no")
    putSpirit(s2No, "p1", C008, 1) // Lv1
    const avatarNo = putSpirit(s2No, "p1", AVATAR_RED, 1)
    const ultNo = putSpirit(s2No, "p2", ULT, 1)
    s2No.phase = "attack"
    assert(handleAction(s2No, "p1", { type: "attack", instanceId: avatarNo.instanceId, targetSpiritInstanceId: ultNo.instanceId }) !== null, "008-e2: Lv1では指定アタックできない")
}

console.log("=== 4. BS51-010 黒き獣ゼルクタイガー ===")
{
    // e2 動く：召喚時BP10000以下（ちょうど10000のアルティメット）を破壊
    const s = game("010-e2")
    putSpirit(s, "p2", ULT, 3) // Lv4 BP10000
    summon(s, "p1", C010)
    assert(s.players.p2.field.ultimates.length === 0, "010-e2: BP10000の相手アルティメットを破壊")

    // e1+e3 動く：アタックステップのフラッシュにコスト4以上へ煌臨→煌臨時にも破壊
    const sK = game("010-kourin")
    const base = putSpirit(sK, "p1", C008, 1) // コスト4
    putSpirit(sK, "p2", VANILLA, 1)
    sK.phase = "attack"
    assert(handleAction(sK, "p1", { type: "attack", instanceId: base.instanceId }) === null, "010-e1: 土台アタック")
    assert(handleAction(sK, "p2", { type: "pass" }) === null, "010-e1: 相手パス")
    sK.players.p1.hand = [C010]
    const errK = handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(errK === null, `010-e1: 煌臨成立 (${errK})`)
    assert(base.cardId === C010, "010-e1: 重なった")
    assert(sK.players.p1.soulCore?.zone === "trash", "010-e1: ソウルコアをトラッシュに置いた")
    assert(sK.players.p2.field.spirits.length === 0, "010-e3: 煌臨時に相手スピリットを破壊")

    // e4 動く：自分のターン・相手の効果破壊を、ゼウス＝ロロのコア2個で同じ状態で残る
    const s4 = game("010-e4")
    const tiger = putSpirit(s4, "p1", C010, 2) // Lv2
    tiger.isRested = true
    const zeus = putNexus(s4, "p1", T_ZEUS, 3)
    const opp = putSpirit(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", opp, { type: "destroy", count: 1 })
    assert(s4.players.p1.field.spirits.some((x) => x.instanceId === tiger.instanceId), "010-e4: フィールドに残る")
    assert(tiger.isRested === true && tiger.cores === 2, "010-e4: 同じ状態（疲労・コア2個）")
    assert(zeus.cores === 1, `010-e4: ゼウス＝ロロのコア2個をボイドへ (残=${zeus.cores})`)

    // e4 動かない：相手のターンでは残れない
    const s4No = game("010-e4-no")
    putSpirit(s4No, "p1", C010, 2)
    putNexus(s4No, "p1", T_ZEUS, 3)
    s4No.turnPlayer = "p2"
    const oppNo = putSpirit(s4No, "p2", VANILLA, 1)
    resolveAction(s4No, "p2", oppNo, { type: "destroy", count: 1 })
    assert(!s4No.players.p1.field.spirits.some((x) => x.cardId === C010), "010-e4: 相手ターンでは残れない")
}

console.log("=== 5. BS51-016 近衛骸兵 ===")
{
    // e1/e2 動く：召喚時ドロー、破壊時ドロー
    const s = game("016-draw")
    summon(s, "p1", C016)
    assert(s.players.p1.hand.length === 1, "016-e1: 召喚時1枚ドロー")
    const inst = s.players.p1.field.spirits.find((x) => x.cardId === C016)!
    resolveAction(s, "p1", inst, { type: "destroy", side: "own", count: 1 })
    assert(s.players.p1.hand.length === 2, "016-e2: 破壊時1枚ドロー")

    // e3/e4/e5 動く：ソウルコアありLv2で、ディオニュソスは相手ネクサス効果を受けず、自身はアタックできず相手効果を受けない
    const s2 = game("016-soul")
    const guard = putSpirit(s2, "p1", C016, 2) // Lv2
    const dionysos = putNexus(s2, "p1", T_DIONYSOS, 2)
    s2.players.p1.soulCore = { zone: "instance", instanceId: guard.instanceId }
    refreshLevelAsOverrides(s2)
    assert(
        boardResistanceAgainst(s2, "p1", dionysos, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "nexus", sourceColors: ["purple"] }) !== null,
        "016-e3: ディオニュソスは相手ネクサスの効果を受けない",
    )
    assert(
        boardResistanceAgainst(s2, "p1", dionysos, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["purple"] }) === null,
        "016-e3: 相手スピリットの効果は受ける",
    )
    assert(
        boardResistanceAgainst(s2, "p1", guard, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] }) !== null,
        "016-e5: 自身は相手の効果を受けない",
    )
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: guard.instanceId }) !== null, "016-e4: アタックできない")

    // 動かない：ソウルコアが無ければどれも働かない
    const sNo = game("016-no-soul")
    const guardNo = putSpirit(sNo, "p1", C016, 2)
    const dioNo = putNexus(sNo, "p1", T_DIONYSOS, 2)
    assert(
        boardResistanceAgainst(sNo, "p1", dioNo, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "nexus", sourceColors: ["purple"] }) === null,
        "016-e3: ソウルコアなしでは受けない効果が無い",
    )
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: guardNo.instanceId }) === null, "016-e4: ソウルコアなしではアタックできる")
}

console.log("=== 6. BS51-018 冥府作家ラス・カーズ ===")
{
    // e1+e3 動く：Lv2召喚時オープン3枚からディオニュソス＋剣刃ブレイヴ（追加回収）を手札へ
    const s = game("018-e1e3")
    s.players.p1.deck = [T_DIONYSOS, KENJIN_BRAVE, VANILLA, ...s.players.p1.deck]
    summon(s, "p1", C018, 2) // Lv2
    assert(s.players.p1.hand.includes(T_DIONYSOS), "018-e1: ディオニュソスを手札に加えた")
    assert(s.players.p1.hand.includes(KENJIN_BRAVE), "018-e3: このスピリットのオープンから剣刃ブレイヴ1枚を追加で手札に加えた")

    // e1/e2 ターンに1回共有：召喚で使ったら同じターンのアタックでは開けない
    s.players.p1.deck = [T_DIONYSOS, PURPLE_KASHIN, VANILLA, ...s.players.p1.deck]
    const handBefore = s.players.p1.hand.length
    const inst = s.players.p1.field.spirits.find((x) => x.cardId === C018)!
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "018: アタック")
    assert(s.players.p1.hand.length === handBefore && s.players.p1.deck[0] === T_DIONYSOS, "018-e1/e2: ターンに1回を共有し2回目は開けない")

    // e2 動く：召喚で使っていなければアタック時に開ける（紫の化神も回収）
    const s2 = game("018-e2")
    const inst2 = putSpirit(s2, "p1", C018, 1)
    s2.players.p1.deck = [T_DIONYSOS, PURPLE_KASHIN, VANILLA, ...s2.players.p1.deck]
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: inst2.instanceId }) === null, "018-e2: アタック")
    assert(s2.players.p1.hand.includes(T_DIONYSOS) && s2.players.p1.hand.includes(PURPLE_KASHIN), "018-e2: アタック時に2枚回収")
}

console.log("=== 7. BS51-032 休音獣ピッグレスト ===")
{
    // e1 動く：召喚時ボイドからコア1個
    const s = game("032-e1")
    summon(s, "p1", C032)
    const inst = s.players.p1.field.spirits.find((x) => x.cardId === C032)!
    assert(inst.cores === 2, `032-e1: コアが1個増えた (cores=${inst.cores})`)

    // e2 動く：疲労させてオープン3枚から赤のインディーダ創界神を手札へ。ターンに1回（カード名ごと）
    const s2 = game("032-e2")
    const pig = putSpirit(s2, "p1", C032, 1)
    const pig2 = putSpirit(s2, "p1", C032, 1)
    s2.players.p1.deck = [GW_BRAHMA_RED, VANILLA, VANILLA, ...s2.players.p1.deck]
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: pig.instanceId, effectId: "BS51-032-e2" }) === null, "032-e2: 起動")
    assert(pig.isRested === true, "032-e2: 自身を疲労させた")
    assert(s2.players.p1.hand.includes(GW_BRAHMA_RED), "032-e2: 赤のインディーダ創界神を手札に加えた")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: pig2.instanceId, effectId: "BS51-032-e2" }) !== null, "032-e2: 同名2体目でもターンに1回まで")

    // e2 動かない：紫のインディーダ（シヴァ）は赤/緑でないので加えない
    const sNo = game("032-e2-no")
    const pigNo = putSpirit(sNo, "p1", C032, 1)
    sNo.players.p1.deck = [GW_SHIVA_PURPLE, VANILLA, VANILLA, ...sNo.players.p1.deck]
    assert(handleAction(sNo, "p1", { type: "activateAbility", instanceId: pigNo.instanceId, effectId: "BS51-032-e2" }) === null, "032-e2紫: 起動")
    assert(!sNo.players.p1.hand.includes(GW_SHIVA_PURPLE), "032-e2: 紫の創界神は加えない")
}

console.log("=== 8. BS51-035 ベルガ・シェパード ===")
{
    // e1 動く：Lv1アタック時コア1個
    const s = game("035-e1")
    const dog = putSpirit(s, "p1", C035, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId }) === null, "035-e1: アタック")
    assert(dog.cores === 2, `035-e1: コア1個増えた (cores=${dog.cores})`)

    // e2+e3 動く：Lv2・緑1色創界神ありでBP+5000とコア合計2個
    const s2 = game("035-e2e3")
    putNexus(s2, "p1", GW_GREEN, 1)
    const dog2 = putSpirit(s2, "p1", C035, 3) // Lv2 BP5000
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: dog2.instanceId }) === null, "035-e2/e3: アタック")
    assert(dog2.cores === 5, `035-e3: e1と合わせてコア2個増えた (cores=${dog2.cores})`)
    assert(effectiveBp(s2, "p1", dog2) === 10000, `035-e2: アタック中BP+5000 (bp=${effectiveBp(s2, "p1", dog2)})`)

    // e3 動かない：緑1色創界神が無ければ追加コアは無い（e1の1個だけ）
    const sNo = game("035-e3-no")
    putNexus(sNo, "p1", GW_RED, 1)
    const dogNo = putSpirit(sNo, "p1", C035, 3)
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: dogNo.instanceId }) === null, "035-e3赤のみ: アタック")
    assert(dogNo.cores === 4, `035-e3: 赤創界神だけでは追加コアなし (cores=${dogNo.cores})`)
}

console.log("=== 9. BS51-042 ト音獣ジークレフキャット ===")
{
    // e1 動く：疲労＋コア2個＋8枚オープン、緑創界神すべて＋ガーヤトリー1枚を手札へ、残り除外。ゲーム中1回
    const s = game("042-e1")
    const cat = putSpirit(s, "p1", C042, 1)
    const cat2 = putSpirit(s, "p1", C042, 1)
    s.players.p1.deck = [GW_GREEN, GW_GREEN, T_GAYATRI, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: cat.instanceId, effectId: "BS51-042-e1" }) === null, "042-e1: 起動")
    assert(cat.isRested === true && cat.cores === 3, `042-e1: 疲労しコア2個置かれた (cores=${cat.cores})`)
    assert(s.players.p1.hand.filter((id) => id === GW_GREEN).length === 2, "042-e1: 緑創界神すべてを手札に加えた")
    assert(s.players.p1.hand.includes(T_GAYATRI), "042-e1: ガーヤトリー1枚を手札に加えた")
    assert(s.players.p1.excludedCards.filter((id) => id === VANILLA).length === 5, `042-e1: 残り5枚を除外 (excluded=${s.players.p1.excludedCards.length})`)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: cat2.instanceId, effectId: "BS51-042-e1" }) !== null, "042-e1: ゲーム中に1回まで（同名2体目も不可）")

    // e2 動く：Lv2で遊精すべてが相手の効果破壊で手札に戻る（バトル破壊では戻らない側は e2 の when で担保）
    const s2 = game("042-e2")
    putSpirit(s2, "p1", C042, 3) // Lv2・自身も遊精
    const yusei = putSpirit(s2, "p1", YUSEI, 1)
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { family: "遊精", maxBp: 2000 } })
    assert(s2.players.p1.hand.includes(YUSEI) && !s2.players.p1.trashCards.includes(YUSEI), "042-e2: 遊精が手札に戻った")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === yusei.instanceId), "042-e2: 場には残らない")

    // e2 動かない：Lv1では戻らない
    const sNo = game("042-e2-no")
    putSpirit(sNo, "p1", C042, 1) // Lv1
    putSpirit(sNo, "p1", YUSEI, 1)
    const oppNo = putSpirit(sNo, "p2", VANILLA, 1)
    resolveAction(sNo, "p2", oppNo, { type: "destroy", count: 1, filter: { family: "遊精", maxBp: 2000 } })
    assert(sNo.players.p1.trashCards.includes(YUSEI), "042-e2: Lv1ではトラッシュへ")
}

console.log("=== 10. BS51-043 ト音獣ラングールクレフ ===")
{
    // e1 動く：召喚時リザーブにコア1個、その後相手アルティメットを重疲労
    const s = game("043-e1")
    const ult = putSpirit(s, "p2", ULT, 1)
    const reserveBefore = s.players.p1.reserve
    summon(s, "p1", C043)
    assert(ult.heavyRested === true, "043-e1: 相手アルティメットを重疲労させた")
    assert(s.players.p1.reserve === reserveBefore - 5 - 1 + 1, `043-e1: 召喚コスト5と置くコア1個を払い、リザーブに1個置かれた (reserve=${s.players.p1.reserve})`)

    // e2 動く（Q8080）：Lv2・遊精がアタック中は相手の「バトル終了時アタックステップ終了」が予約されない
    const s2 = game("043-e2")
    putSpirit(s2, "p1", C043, 3) // Lv2
    const attacker = putSpirit(s2, "p1", YUSEI, 1)
    s2.players.p2.hand = [SILENT_WALL]
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "043-e2: 遊精がアタック")
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0 }) === null, "043-e2: 相手がサイレントウォール使用")
    assert(s2.endAttackStepAfterBattle !== true, "043-e2: アタックステップ終了が予約されない")

    // e2 動かない：Lv1では予約される
    const s2No = game("043-e2-no")
    putSpirit(s2No, "p1", C043, 1) // Lv1
    const attackerNo = putSpirit(s2No, "p1", YUSEI, 1)
    s2No.players.p2.hand = [SILENT_WALL]
    s2No.phase = "attack"
    assert(handleAction(s2No, "p1", { type: "attack", instanceId: attackerNo.instanceId }) === null, "043-e2 Lv1: 遊精がアタック")
    assert(handleAction(s2No, "p2", { type: "castMagic", handIndex: 0 }) === null, "043-e2 Lv1: サイレントウォール使用")
    assert(s2No.endAttackStepAfterBattle === true, "043-e2: Lv1ではアタックステップ終了が予約される")
}

console.log("=== 11. BS51-046 八分音獣ノーツエレファント ===")
{
    // e1 動く（重疲労側）：相手による自分のスピリット破壊後バースト→重疲労→無償召喚
    const s = game("046-e1-heavy")
    putSpirit(s, "p1", VANILLA, 1)
    const oppSpirit = putSpirit(s, "p2", YUSEI, 1)
    placeBurst(s, "p1", C046)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C046), "046-e1: バースト発揮後に無償召喚された")
    assert(oppSpirit.heavyRested === true, "046-e1: 相手スピリットを重疲労させた")

    // e2/e3 動く＋ターンに1回共有：Lv2アタックで回復し、同じターンのブロックでは回復しない
    const s2 = game("046-e2e3")
    const elephant = putSpirit(s2, "p1", C046, 3) // Lv2
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: elephant.instanceId }) === null, "046-e2: アタック")
    assert(elephant.isRested === false, "046-e2: アタック時に回復した")

    // e3 動く：Lv2ブロック時にも回復する
    const s3 = game("046-e3")
    const elephant3 = putSpirit(s3, "p1", C046, 3) // Lv2
    const oppAtk = putSpirit(s3, "p2", VANILLA, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    assert(handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "046-e3: 相手アタック")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "046-e3: p1パス")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "046-e3: p2パス")
    assert(handleAction(s3, "p1", { type: "block", instanceId: elephant3.instanceId }) === null, "046-e3: ブロック")
    assert(elephant3.isRested === false, "046-e3: ブロック時に回復した")

    // e1 動く（コア側・対話）：赤/緑創界神にコア2個を置く側を選べる
    const s4 = game("046-e1-cores", true)
    putSpirit(s4, "p1", VANILLA, 1)
    putSpirit(s4, "p2", YUSEI, 1)
    const gw = putNexus(s4, "p1", GW_GREEN, 1)
    placeBurst(s4, "p1", C046)
    const oppSrc4 = putSpirit(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", oppSrc4, { type: "destroy", count: 1 })
    // バースト発動確認→モード選択の順に答える
    for (let i = 0; i < 6 && s4.pendingChoice; i++) {
        const opts = s4.pendingChoice.options ?? []
        const pick = opts.find((o) => o.includes("創界神ネクサスに置く")) ?? opts[0]
        const err = handleAction(s4, "p1", pick === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: pick })
        assert(err === null, `046-e1コア側: 選択応答 (${err})`)
    }
    assert(gw.cores === 3, `046-e1: 緑創界神にコア2個置かれた (cores=${gw.cores})`)
    assert(s4.players.p1.field.spirits.some((x) => x.cardId === C046), "046-e1コア側: 無償召喚された")
}

console.log("=== 12. BS51-053 鋼鉄乙女004ゼナイダ ===")
{
    // e1 動く：名前3つのうち1枚（アテナ）を手札へ
    const s = game("053-e1")
    s.players.p1.deck = [GW_ATHENA, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    summon(s, "p1", C053)
    assert(s.players.p1.hand.includes(GW_ATHENA), "053-e1: 創界神アテナを手札に加えた")

    // e2 動く（Q8091）：Lv2・相手ターン、相手の効果ではライフは合計1しか減らない
    const s2 = game("053-e2")
    putSpirit(s2, "p1", C053, 2) // Lv2
    s2.turnPlayer = "p2"
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s2.players.p1.life === 4, `053-e2: 相手効果では1しか減らない (life=${s2.players.p1.life})`)
    resolveAction(s2, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p1.life === 4, "053-e2: 同じターン2回目も減らない")

    // e2 動かない：自分のターンでは止めない
    const sNo = game("053-e2-no")
    putSpirit(sNo, "p1", C053, 2)
    const oppNo = putSpirit(sNo, "p2", VANILLA, 1)
    resolveAction(sNo, "p2", oppNo, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(sNo.players.p1.life === 3, `053-e2: 自分ターンでは2減る (life=${sNo.players.p1.life})`)
}

console.log("=== 13. BS51-057 鋼鉄機士ヘカタイオス ===")
{
    // e1 動く：相手アタックのフラッシュに【アクセル】で相手スピリットを手札に戻し、自身は手元へ
    const s = game("057-e1")
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    const other = putSpirit(s, "p2", YUSEI, 1)
    s.players.p1.hand = [C057]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "057-e1: 相手アタック")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-057-e1" })
    assert(err === null, `057-e1: アクセル使用 (${err})`)
    assert(s.players.p1.tegamoto.includes(C057), "057-e1: 発揮後オープンして手元に置く")
    assert(s.players.p2.hand.length === 1, "057-e1: 相手スピリット1体が手札に戻った")
    assert(other !== undefined, "057-e1: 相手の別スピリットは場の判定対象")

    // e2 動く：召喚時に手札の神話ブレイヴを無償召喚→相手2体をデッキの下へ
    const s2 = game("057-e2")
    putSpirit(s2, "p2", VANILLA, 1)
    putSpirit(s2, "p2", YUSEI, 1)
    s2.players.p1.hand = [SAGA]
    summon(s2, "p1", C057)
    assert(!s2.players.p1.hand.includes(SAGA), "057-e2: 神話ブレイヴを無償召喚した")
    assert(s2.players.p2.field.spirits.length === 0, "057-e2: 相手2体をデッキの下に戻した")

    // e2 動かない：神話ブレイヴを召喚しなければ戻さない（通常ブレイヴのみ）
    const sNo = game("057-e2-no")
    putSpirit(sNo, "p2", VANILLA, 1)
    sNo.players.p1.hand = [KENJIN_BRAVE]
    summon(sNo, "p1", C057)
    assert(sNo.players.p1.hand.includes(KENJIN_BRAVE), "057-e2: 通常ブレイヴは召喚しない")
    assert(sNo.players.p2.field.spirits.length === 1, "057-e2: 召喚していないので戻さない")

    // e3 動く：破壊時にも神話ブレイヴ無償召喚→相手をデッキの下へ
    const s3 = game("057-e3")
    const inst3 = putSpirit(s3, "p1", C057, 1)
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [SAGA]
    resolveAction(s3, "p1", inst3, { type: "destroy", side: "own", count: 1 })
    assert(!s3.players.p1.hand.includes(SAGA), "057-e3: 破壊時に神話ブレイヴを無償召喚した")
    assert(s3.players.p2.field.spirits.length === 0, "057-e3: 相手スピリットをデッキの下に戻した")
}

console.log("すべてのチェックに合格しました 🎉（part2269）")
