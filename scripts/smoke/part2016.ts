// smoke パート2016（BS46 u04＋BS45 u05：14枚＋新部品3件＋S7 cardSelfImmunity統合）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { summonDenial } from "../../server/src/logic/summonGate"
import { effectiveBp } from "../../shared/rules"
import { resolveLifeDamage } from "../../server/src/logic/battleResolve"
import { canBlock } from "../../shared/block"
import { summonFreeFromTrashIndex } from "../../server/src/logic/summon"
import { takeFromTrash } from "../../server/src/logic/zones/trash"

// 対象14枚
const BS45_091 = "BS45-091" // サンダーテンペスト
const BS45_RV007 = "BS45-RV007" // 五輪転生炎
const BS46_014 = "BS46-014" // サンダー・Z・サーベル
const BS46_027 = "BS46-027" // 呪麗将デスピーコック
const BS46_028 = "BS46-028" // 魔界騎士デストロイデン
const BS46_029 = "BS46-029" // 死霊王ナルメル
const BS46_031 = "BS46-031" // ウツボクイナ
const BS46_036 = "BS46-036" // 小姫アント・プランセス
const BS46_040 = "BS46-040" // 鋼鉄乙女007マデリーン
const BS46_049 = "BS46-049" // 鋼鉄機空士ライサンダー
const BS46_052 = "BS46-052" // 鋼鉄機士ヴァシリオス
const BS46_062 = "BS46-062" // 太陽の守護蟲セルケト
const BS46_065 = "BS46-065" // 大墳墓亀アペシュ
const BS46_RV005 = "BS46-RV005" // 歌う調査員アーシア

// 補助カード
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const ONSUMMON_SPIRIT = "BS46-031" // ウツボクイナ（召喚時効果持ち・BP<=7000）
const ANT_SPIRIT = "BS40-023" // コツノアントマン（緑・殻人・カード名に「アント」）
const OJU_SPIRIT = "BS46-009" // サンダー・Z・ボアー（赤・皇獣・「Z」含む）
const JUKI_COST4 = "BS45-011" // 魔界司祭シューグラウス（紫・呪鬼・コスト4）
const JUKI_COST7 = "BS02-024" // 呪鬼・コスト7
const YOJA_COST7 = "BS45-017" // 蛇神アポピスネーク（紫・妖蛇・コスト7）
const KIJIN_KOUTETSU = "BS46-046" // 鋼鉄機士アガピオス（白・機人・「鋼鉄」含む）
const CHOSAIN = "BS46-RV003" // 調査員ラーテン（調査員）
const SOJU_COST2 = "BS46-057" // 首長虎マフート（黄・想獣・コスト2）
const SOJU_COST4 = "BS46-063" // 太陽の守護鳥ベンヌ（黄・想獣・コスト4）
const NEXUS_CARD = "BS41-082" // 宝の地図（ネクサス）
const SUMMON_LIMIT_NEXUS = "BS39-RV036" // 未完成の古代戦艦：帆（summonLimitByEffectForOpponent hand/tegamoto）
const WHITE_MAGIC = "BS01-144" // サイレントウォール（白マジック）
const RED_MAGIC = "BS01-114" // フレイムダンス（赤マジック）
const BRAVE_BP = "BS10-062" // 砲凰竜フェニック・キャノン（BP+4000ブレイヴ）
const TRASH_IMMUNE_ANY = "BS10-108" // ルナティックシール（旧trashImmunity→cardSelfImmunity from:"any"）
const HAND_IMMUNE_OPP = "BS40-X04" // 旧handSelfImmune→cardSelfImmunity from:"opponent"

console.log("=== 前提: 14枚＋補助カードの機械確認 ===")
{
    for (const id of [
        BS45_091, BS45_RV007, BS46_014, BS46_027, BS46_028, BS46_029, BS46_031,
        BS46_036, BS46_040, BS46_049, BS46_052, BS46_062, BS46_065, BS46_RV005,
    ]) {
        assert(getCard(id).effects.length > 0, `${id} に効果が定義されている`)
    }
    assert(getCard(BS46_028).effects.some((e) => e.kind === "cardSelfImmunity" && e.zones.includes("trash") && e.from === "opponent"), "BS46-028 S7 trash opponent")
    assert(getCard(BS46_040).effects.some((e) => e.kind === "cardSelfImmunity" && e.zones.includes("tegamoto") && e.from === "opponent"), "BS46-040 S7 tegamoto opponent")
    assert(getCard(TRASH_IMMUNE_ANY).effects.some((e) => e.kind === "cardSelfImmunity" && e.zones.includes("trash") && e.from === "any"), "BS10-108 S7 trash any")
    assert(getCard(HAND_IMMUNE_OPP).effects.some((e) => e.kind === "cardSelfImmunity" && e.zones.includes("hand") && e.from === "opponent"), "BS40-X04 S7 hand opponent")
    assert(getCard(ANT_SPIRIT).family.includes("殻人") && getCard(ANT_SPIRIT).name.includes("アント"), "BS40-023 は殻人＋アント")
    assert(getCard(NEXUS_CARD).type === "nexus", "BS41-082 はネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 3, isRested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS45-091 サンダーテンペスト（バースト：ブレイヴBP+無視15000以下破壊＋フラッシュ） ===")
{
    // e1: 相手召喚時発揮後バースト→ブレイヴでBP+されていても元BP15000以下なら破壊＋thenPayでフラッシュ発揮
    const s = game("bs45-091-burst")
    placeBurst(s, "p2", BS45_091)
    s.players.p2.reserve = 6
    s.players.p2.deck.push(VANILLA_RED)
    // p1にBP12000のスピリット＋BP+4000ブレイヴ（合体BP16000だが元BP12000<=15000）を置く
    const big = putSpirit(s, "p1", JUKI_COST7, 5)
    const brv = createInstance(BRAVE_BP, s.turn, 0)
    attachBrave(s, "p1", big, brv)
    s.players.p1.hand = [ONSUMMON_SPIRIT]
    const handBefore = s.players.p2.hand.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS45-091 相手召喚成功 (${err})`)
    assert(s.players.p2.burst === null, "BS45-091-e1 バーストが発動した")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === big.instanceId), "BS45-091-e1 ブレイヴBP+無視で破壊")
    assert(s.players.p2.hand.length === handBefore + 1, "BS45-091-e1 thenPayでフラッシュの1ドローも発揮")

    // e2: フラッシュ直接使用（メインステップ）
    const s2 = game("bs45-091-flash")
    s2.players.p1.hand = [BS45_091]
    s2.players.p1.deck.push(VANILLA_RED)
    const target = putSpirit(s2, "p2", VANILLA_RED, 1)
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 === null, `BS45-091-e2 フラッシュ使用成功 (${err2})`)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId), "BS45-091-e2 BP7000以下を破壊")
    assert(s2.players.p1.hand.length === 1, "BS45-091-e2 1ドロー")
}

console.log("=== 2. BS45-RV007 五輪転生炎（セット耐性・バースト蘇生・フラッシュ） ===")
{
    // e1: トラッシュにバースト持ちがある間は相手のバースト破棄を受けない
    const s = game("bs45-rv007-immune")
    placeBurst(s, "p2", BS45_RV007)
    s.players.p2.trashCards.push(BS45_091)
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.burst === BS45_RV007, "BS45-RV007-e1 トラッシュにバースト持ちあり→破棄されない")
    s.players.p2.trashCards = []
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.burst === null, "BS45-RV007-e1 トラッシュ空→破棄される")

    // e2: 相手による皇獣スピリット破壊後→そのスピリットを蘇生＋thenPayフラッシュ
    const s2 = game("bs45-rv007-burst")
    placeBurst(s2, "p2", BS45_RV007)
    s2.players.p2.reserve = 6
    putSpirit(s2, "p2", OJU_SPIRIT, 1)
    const low1 = putSpirit(s2, "p1", VANILLA_RED, 1)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1, filter: {} }, undefined, ["red"], "spirit")
    assert(s2.players.p2.burst === null, "BS45-RV007-e2 バースト発動")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === OJU_SPIRIT), "BS45-RV007-e2 破壊された皇獣を無償召喚")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === low1.instanceId), "BS45-RV007-e2 thenPayフラッシュでBP4000以下破壊")

    // e3: フラッシュ直接使用
    const s3 = game("bs45-rv007-flash")
    s3.players.p1.hand = [BS45_RV007]
    const v1 = putSpirit(s3, "p2", VANILLA_RED, 1)
    const v2 = putSpirit(s3, "p2", VANILLA_RED, 1)
    const err3 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err3 === null, `BS45-RV007-e3 フラッシュ使用 (${err3})`)
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === v1.instanceId || sp.instanceId === v2.instanceId), "BS45-RV007-e3 BP4000以下をまとめて破壊")
}

console.log("=== 3. BS46-014 サンダー・Z・サーベル（セット耐性・バースト・アタック時オープン回復） ===")
{
    // e1: 皇獣がトラッシュにあればバースト破棄されない
    const s = game("bs46-014-immune")
    placeBurst(s, "p2", BS46_014)
    s.players.p2.trashCards.push(OJU_SPIRIT)
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.burst === BS46_014, "BS46-014-e1 皇獣あり→破棄されない")
    s.players.p2.trashCards = []
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.burst === null, "BS46-014-e1 皇獣なし→破棄される")

    // e2: バースト発動→シンボル2以下破壊＋無償召喚
    const s2 = game("bs46-014-burst")
    placeBurst(s2, "p2", BS46_014)
    putSpirit(s2, "p2", VANILLA_RED, 1)
    const oppSp = putSpirit(s2, "p1", VANILLA_RED, 1)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1, filter: {} }, undefined, ["red"], "spirit")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === BS46_014), "BS46-014-e2 無償召喚された")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "BS46-014-e2 相手スピリット破壊")

    // e3: Lv2アタック時→トップが「Z」スピリットなら回復／非該当なら回復しない
    const s3 = game("bs46-014-atk-hit")
    s3.phase = "attack"
    const saber = putSpirit(s3, "p1", BS46_014, 3) // Lv2
    s3.players.p1.deck = [OJU_SPIRIT, VANILLA_RED]
    const err3 = handleAction(s3, "p1", { type: "attack", instanceId: saber.instanceId })
    assert(err3 === null, `BS46-014-e3 アタック (${err3})`)
    assert(saber.isRested === false, "BS46-014-e3 「Z」スピリットオープンで回復")

    const s4 = game("bs46-014-atk-miss")
    s4.phase = "attack"
    const saber2 = putSpirit(s4, "p1", BS46_014, 3)
    s4.players.p1.deck = [VANILLA_RED, VANILLA_RED]
    const err4 = handleAction(s4, "p1", { type: "attack", instanceId: saber2.instanceId })
    assert(err4 === null, `BS46-014-e3 非該当アタック (${err4})`)
    assert(saber2.isRested === true, "BS46-014-e3 非該当カードでは回復しない")
}

console.log("=== 4. BS46-027 呪麗将デスピーコック（セット耐性・バースト1コスト召喚・アタック/ブロック時コア除去） ===")
{
    // e1: 呪鬼がトラッシュにあれば破棄されない
    const s = game("bs46-027-immune")
    placeBurst(s, "p2", BS46_027)
    s.players.p2.trashCards.push(JUKI_COST4)
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.burst === BS46_027, "BS46-027-e1 呪鬼あり→破棄されない")

    // e2: バースト発動→トラッシュの呪鬼コスト4を1コスト支払って召喚＋自身無償召喚
    const s2 = game("bs46-027-burst")
    placeBurst(s2, "p2", BS46_027)
    s2.players.p2.trashCards.push(JUKI_COST4)
    putSpirit(s2, "p2", VANILLA_RED, 1)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1, filter: {} }, undefined, ["red"], "spirit")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === JUKI_COST4), "BS46-027-e2 呪鬼コスト4を1コスト召喚")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === BS46_027), "BS46-027-e2 自身無償召喚")

    // e3a: Lv2アタック時コア2個除去
    const s3 = game("bs46-027-atk")
    s3.phase = "attack"
    const dp = putSpirit(s3, "p1", BS46_027, 4) // Lv2
    const oppSp = putSpirit(s3, "p2", VANILLA_RED, 3)
    const aErr = handleAction(s3, "p1", { type: "attack", instanceId: dp.instanceId })
    assert(aErr === null, `BS46-027-e3a アタック (${aErr})`)
    assert(oppSp.cores === 1, `BS46-027-e3a アタック時コア2個除去（残: ${oppSp.cores}）`)

    // e3b: Lv2ブロック時コア2個除去
    const s4 = game("bs46-027-blk")
    s4.phase = "attack"
    const atk = putSpirit(s4, "p1", VANILLA_RED, 3)
    const blk = putSpirit(s4, "p2", BS46_027, 4)
    handleAction(s4, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    const bErr = handleAction(s4, "p2", { type: "block", instanceId: blk.instanceId })
    assert(bErr === null, `BS46-027-e3b ブロック (${bErr})`)
    assert(atk.cores === 1, `BS46-027-e3b ブロック時コア2個除去（残: ${atk.cores}）`)
}

console.log("=== 5. BS46-028 魔界騎士デストロイデン（S7トラッシュ相手耐性Q7459・召喚時・Lv3アタック/破壊時） ===")
{
    // e1: S7 トラッシュ相手耐性（Q7459）
    const s = game("bs46-028-s7")
    s.players.p2.trashCards = [BS46_028, VANILLA_RED, TRASH_IMMUNE_ANY]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", side: "opponent", dest: "excluded", count: "all" })
    assert(s.players.p2.trashCards.includes(BS46_028), "BS46-028-e1 相手の効果でトラッシュから除外されない")
    assert(s.players.p2.trashCards.includes(TRASH_IMMUNE_ANY), "S7移行確認：BS10-108も相手効果で除外されない")
    assert(!s.players.p2.trashCards.includes(VANILLA_RED), "保護なしカードは除外された")
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", dest: "hand", count: "all" })
    assert(s.players.p2.hand.includes(BS46_028), "BS46-028-e1 Q7459：自分の効果で手札に戻せる")
    assert(s.players.p2.trashCards.includes(TRASH_IMMUNE_ANY), "S7移行確認：BS10-108(from:any)は自分の効果でも戻らない")

    // e2: 召喚時（ネクサスありで疲労相手破壊＋2ドロー）
    const s2 = game("bs46-028-summon")
    s2.players.p1.hand = [BS46_028]
    s2.players.p1.deck.push(VANILLA_RED, VANILLA_RED)
    putNexus(s2, "p2", NEXUS_CARD, 1)
    const restedOpp = putSpirit(s2, "p2", VANILLA_RED, 1, true)
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(err2 === null, `BS46-028-e2 召喚 (${err2})`)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === restedOpp.instanceId), "BS46-028-e2 ネクサスありで疲労相手破壊")
    assert(s2.players.p1.hand.length === 2, "BS46-028-e2 2ドロー")

    // e3: Lv3アタック時→トラッシュの呪鬼コスト7を1コスト召喚
    const s3 = game("bs46-028-atk")
    s3.phase = "attack"
    const d3 = putSpirit(s3, "p1", BS46_028, 5) // Lv3
    s3.players.p1.trashCards = [JUKI_COST7]
    const aErr = handleAction(s3, "p1", { type: "attack", instanceId: d3.instanceId })
    assert(aErr === null, `BS46-028-e3 アタック (${aErr})`)
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === JUKI_COST7), "BS46-028-e3 Lv3アタック時1コスト召喚")

    // e4: Lv3破壊時→手札の呪鬼コスト7を1コスト召喚（Lv2では不発）
    const s4 = game("bs46-028-dest")
    putSpirit(s4, "p1", BS46_028, 5) // Lv3
    s4.players.p1.hand = [JUKI_COST7]
    resolveAction(s4, "p2", null, { type: "destroy", count: 1, filter: {} }, undefined, ["red"], "spirit")
    assert(s4.players.p1.field.spirits.some((sp) => sp.cardId === JUKI_COST7), "BS46-028-e4 Lv3破壊時1コスト召喚")

    const s5 = game("bs46-028-lv2")
    putSpirit(s5, "p1", BS46_028, 3) // Lv2
    s5.players.p1.hand = [JUKI_COST7]
    resolveAction(s5, "p2", null, { type: "destroy", count: 1, filter: {} }, undefined, ["red"], "spirit")
    assert(!s5.players.p1.field.spirits.some((sp) => sp.cardId === JUKI_COST7), "BS46-028-e4 Lv2では不発")
}

console.log("=== 6. BS46-029 死霊王ナルメル（バースト破棄発動・妖蛇召喚・アタックステップドロー） ===")
{
    // e1: 相手によるバースト破棄で条件無視発動→トラッシュの妖蛇コスト7を1コスト召喚＋自身無償召喚
    const s = game("bs46-029-burst")
    placeBurst(s, "p2", BS46_029)
    s.players.p2.trashCards = [YOJA_COST7]
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === YOJA_COST7), "BS46-029-e1 破棄発動で妖蛇コスト7を1コスト召喚")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BS46_029), "BS46-029-e1 自身無償召喚")

    // e2: Lv2自分のアタックステップに妖蛇召喚で1ドロー
    const s2 = game("bs46-029-draw")
    s2.phase = "attack"
    putSpirit(s2, "p1", BS46_029, 3) // Lv2
    s2.players.p1.hand = [YOJA_COST7]
    s2.players.p1.deck.push(VANILLA_RED)
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
    assert(s2.players.p1.hand.length === 1, "BS46-029-e2 妖蛇召喚で1ドロー")
}

console.log("=== 7. BS46-031 ウツボクイナ（召喚時コア+1・相手による破壊/消滅時トップオープン召喚） ===")
{
    // e1: 召喚時ボイドからコア+1
    const s = game("bs46-031-summon")
    s.players.p1.hand = [BS46_031]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS46-031-e1 召喚 (${err})`)
    const inst = s.players.p1.field.spirits.find((sp) => sp.cardId === BS46_031)!
    assert(inst.cores === 2, `BS46-031-e1 ボイドからコア+1（コア数: ${inst.cores}）`)

    // e2a: 相手による破壊時→トップが爪鳥なら1コスト召喚
    const s2 = game("bs46-031-dest")
    putSpirit(s2, "p1", BS46_031, 1)
    s2.players.p1.deck = [BS46_031]
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: {} }, undefined, ["red"], "spirit")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === BS46_031), "BS46-031-e2a 相手破壊時オープン爪鳥1コスト召喚")

    // e2b: 相手による消滅時→トップが爪鳥なら1コスト召喚
    const s3 = game("bs46-031-vanish")
    putSpirit(s3, "p1", BS46_031, 1)
    s3.players.p1.deck = [BS46_031]
    resolveAction(s3, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1 }, undefined, ["red"], "spirit")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === BS46_031), "BS46-031-e2b 相手消滅時オープン爪鳥1コスト召喚")
}

console.log("=== 8. BS46-036 小姫アント・プランセス（煌臨・moveKourinOrigin EffectPay固定1・対話/コア不足） ===")
{
    // e1 + e2 非対話：殻人「コツノアントマン」に《煌臨》→コア+2＆煌臨元を1コスト支払って召喚
    const s = game("bs46-036-nonint")
    s.phase = "attack"
    const host = putSpirit(s, "p1", ANT_SPIRIT, 1)
    const atk = putSpirit(s, "p1", VANILLA_RED, 1)
    s.players.p1.hand = [BS46_036]
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 5
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const kErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kErr === null, `BS46-036-e1 《煌臨》成功 (${kErr})`)
    const princess = s.players.p1.field.spirits.find((sp) => sp.cardId === BS46_036)!
    assert(princess !== undefined, "BS46-036 が場に出た")
    assert(princess.cores === 3, `BS46-036-e2 ボイドからコア+2（元1+2=3、実際:${princess.cores}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ANT_SPIRIT), "BS46-036-e2 煌臨元コツノアントマンを1コスト召喚")
    assert(s.players.p1.trashCores === 2, `BS46-036-e2 煌臨ソウルコア1+固定1コスト=2をトラッシュへ支払った（実際:${s.players.p1.trashCores}）`)

    // e2 対話モード（interactiveTargets: true）：煌臨元召喚の確認→支払い再開まで完走
    const sInt = game("bs46-036-int", true)
    sInt.phase = "attack"
    const hostInt = putSpirit(sInt, "p1", ANT_SPIRIT, 1)
    const atkInt = putSpirit(sInt, "p1", VANILLA_RED, 1)
    sInt.players.p1.hand = [BS46_036]
    sInt.players.p1.soulCore = { zone: "reserve" }
    sInt.players.p1.reserve = 5
    handleAction(sInt, "p1", { type: "attack", instanceId: atkInt.instanceId })
    handleAction(sInt, "p2", { type: "pass" })
    const kErrInt = handleAction(sInt, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostInt.instanceId })
    assert(kErrInt === null, `BS46-036 対話煌臨 (${kErrInt})`)
    let steps = 0
    while (sInt.pendingChoice && steps < 10) {
        steps++
        const pc = sInt.pendingChoice
        let rErr: string | null = null
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            rErr = handleAction(sInt, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.candidates.length > 0) {
            rErr = handleAction(sInt, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
        assert(rErr === null, `BS46-036 対話ステップ${steps} (${pc.kind}): ${rErr}`)
    }
    assert(!sInt.pendingChoice, "BS46-036 対話完走")
    assert(sInt.players.p1.field.spirits.some((sp) => sp.cardId === ANT_SPIRIT), "BS46-036 対話でコツノアントマンを1コスト召喚")

    // e2 動かない(a)：煌臨元が「アント」を含まない殻人（調査員ラーテン）なら召喚されない
    const sNonAnt = game("bs46-036-nonant")
    sNonAnt.phase = "attack"
    const hostNonAnt = putSpirit(sNonAnt, "p1", CHOSAIN, 1)
    const atkNonAnt = putSpirit(sNonAnt, "p1", VANILLA_RED, 1)
    sNonAnt.players.p1.hand = [BS46_036]
    sNonAnt.players.p1.soulCore = { zone: "reserve" }
    sNonAnt.players.p1.reserve = 5
    handleAction(sNonAnt, "p1", { type: "attack", instanceId: atkNonAnt.instanceId })
    handleAction(sNonAnt, "p2", { type: "pass" })
    handleAction(sNonAnt, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostNonAnt.instanceId })
    assert(!sNonAnt.players.p1.field.spirits.some((sp) => sp.cardId === CHOSAIN), "BS46-036-e2 非アント殻人は煌臨元召喚されない")

    // e2 動かない(b)：支払い＋維持コア不足（リザーブ0・自身1コアのみ）では moveKourinOrigin EffectPay 召喚できない
    const sNoCore = game("bs46-036-nocore")
    const princessNC = putSpirit(sNoCore, "p1", BS46_036, 1)
    princessNC.kourinOrigins = [ANT_SPIRIT]
    sNoCore.players.p1.reserve = 0
    resolveAction(sNoCore, "p1", princessNC, {
        type: "moveKourinOrigin",
        source: {
            from: "kourinOrigin",
            host: "self",
            pick: { nameIncludes: "アント" },
            count: { kind: "upTo", count: 1 },
            position: "choose",
        },
        dest: {
            to: "summon",
            pay: { fixed: 1 },
            exhausted: false,
            skipOnSummon: false,
        },
    })
    assert(!sNoCore.players.p1.field.spirits.some((sp) => sp.cardId === ANT_SPIRIT), "BS46-036-e2 支払い＋維持コア不足では召喚できない")
}

console.log("=== 9. BS46-040 鋼鉄乙女007マデリーン（S7手元相手耐性Q7469/Q7470・アクセル・白黄マジック無効） ===")
{
    // e1: S7 手元相手耐性
    const s = game("bs46-040-s7")
    s.players.p2.tegamoto = [BS46_040, VANILLA_RED]
    resolveAction(s, "p1", null, { type: "discard", from: "tegamoto", side: "opponent", count: "all" })
    assert(s.players.p2.tegamoto.includes(BS46_040), "BS46-040-e1 相手の手元破棄を受けない")
    assert(!s.players.p2.tegamoto.includes(VANILLA_RED), "保護なし手元カードは破棄された")
    assert(summonDenial(s, { pid: "p2", cardId: BS46_040, from: "tegamoto", cause: "normal" }) === null, "BS46-040-e1 手元から召喚可能")
    assert(s.players.p2.tegamoto.length === 1, "BS46-040-e1 Q7470：手元の枚数に数えられる")
    // Q7469：相手の「効果で手元から召喚できない（上限到達）」制限を受けずに手元から効果召喚できる
    const sQ7469 = game("bs46-040-q7469")
    sQ7469.turnPlayer = "p2"
    sQ7469.phase = "main"
    putNexus(sQ7469, "p1", SUMMON_LIMIT_NEXUS, 3) // Lv2(3コア): 相手メインステップに手札/手元からの効果召喚上限1
    sQ7469.summonsThisTurn = { p1: [], p2: [{ cardId: KIJIN_KOUTETSU, from: "tegamoto" }] }
    assert(
        summonDenial(sQ7469, { pid: "p2", cardId: BS46_040, from: "tegamoto", cause: "effect" }) === null,
        "BS46-040-e1 Q7469：相手の召喚制限下でも手元から効果召喚可能",
    )
    assert(
        summonDenial(sQ7469, { pid: "p2", cardId: KIJIN_KOUTETSU, from: "tegamoto", cause: "effect" }) !== null,
        "BS46-040-e1 Q7469対照：非耐性カードは相手の召喚制限で手元から効果召喚不可",
    )
    resolveAction(s, "p2", null, { type: "discard", from: "tegamoto", side: "own", count: "all" })
    assert(!s.players.p2.tegamoto.includes(BS46_040), "BS46-040-e1 自分の手元破棄は受ける")
    s.players.p2.hand = [BS46_040]
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(!s.players.p2.hand.includes(BS46_040), "BS46-040-e1 手札では相手の手札破棄を受ける")

    // e2: フラッシュ【アクセル：3(1)】→ボイドからトラッシュにコア1個→手元へ
    const s2 = game("bs46-040-accel")
    s2.players.p1.hand = [BS46_040]
    const trashCoresBefore = s2.players.p1.trashCores
    const aErr = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-040-e2" })
    assert(aErr === null, `BS46-040-e2 アクセル使用 (${aErr})`)
    assert(s2.players.p1.tegamoto.includes(BS46_040), "BS46-040-e2 発揮後に手元へ置かれた")
    assert(s2.players.p1.trashCores >= trashCoresBefore + 1, "BS46-040-e2 ボイドからコア1個をトラッシュへ")

    // e3: お互いのアタックステップに相手が白マジック使用→他の機人を疲労させて無効化
    const s3 = game("bs46-040-negate")
    s3.phase = "attack"
    const atk3 = putSpirit(s3, "p1", VANILLA_RED, 1)
    const madeline = putSpirit(s3, "p2", BS46_040, 1)
    const otherKijin = putSpirit(s3, "p2", KIJIN_KOUTETSU, 1)
    s3.players.p1.hand = [WHITE_MAGIC]
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const nErr = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(nErr === null, `BS46-040-e3 相手白マジック使用 (${nErr})`)
    assert(otherKijin.isRested === true, "BS46-040-e3 他の機人を疲労させて白マジックを無効化")
    assert(madeline.isRested === false, "BS46-040-e3 excludeSelfでマデリーン自身は疲労しない")

    // 動かない：赤マジックは無効化しない
    const s4 = game("bs46-040-no-negate-red")
    s4.phase = "attack"
    const atk4 = putSpirit(s4, "p1", VANILLA_RED, 1)
    putSpirit(s4, "p2", BS46_040, 1)
    const otherKijin2 = putSpirit(s4, "p2", KIJIN_KOUTETSU, 1)
    s4.players.p1.hand = [RED_MAGIC]
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(otherKijin2.isRested === false, "BS46-040-e3 赤マジックには反応しない")
}

console.log("=== 10. BS46-049 鋼鉄機空士ライサンダー（アクセル1コスト召喚・Lv2アタック時バウンス＆回復） ===")
{
    // e1: アクセル→デッキトップ2枚オープン→「鋼鉄」1枚を1コスト支払って召喚→手元へ
    const s = game("bs46-049-accel")
    s.players.p1.hand = [BS46_049]
    s.players.p1.deck.unshift(KIJIN_KOUTETSU, VANILLA_RED)
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-049-e1" })
    assert(err === null, `BS46-049-e1 アクセル使用 (${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KIJIN_KOUTETSU), "BS46-049-e1 「鋼鉄」スピリットを1コスト召喚")
    assert(s.players.p1.tegamoto.includes(BS46_049), "BS46-049-e1 発揮後に手元へ")

    // e2: Lv2アタック時→相手スピリットバウンス＆回復
    const s2 = game("bs46-049-atk")
    s2.phase = "attack"
    const ly = putSpirit(s2, "p1", BS46_049, 3) // Lv2
    const oppSp = putSpirit(s2, "p2", VANILLA_RED, 1)
    const aErr = handleAction(s2, "p1", { type: "attack", instanceId: ly.instanceId })
    assert(aErr === null, `BS46-049-e2 アタック (${aErr})`)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "BS46-049-e2 相手スピリットを手札に戻した")
    assert(ly.isRested === false, "BS46-049-e2 戻したので回復した")
}

console.log("=== 11. BS46-052 鋼鉄機士ヴァシリオス（セット耐性・ライフ減少後バースト・Lv2アンブロ） ===")
{
    // e1: 機人がトラッシュにあれば破棄されない
    const s = game("bs46-052-immune")
    placeBurst(s, "p2", BS46_052)
    s.players.p2.trashCards.push(KIJIN_KOUTETSU)
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.burst === BS46_052, "BS46-052-e1 機人あり→破棄されない")

    // e2: ライフ減少後バースト→ライフ+1＋相手ネクサスデッキ下＋自身無償召喚
    const s2 = game("bs46-052-burst")
    placeBurst(s2, "p2", BS46_052)
    const oppNex = putNexus(s2, "p1", NEXUS_CARD, 1)
    resolveAction(s2, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p2.life === 5, `BS46-052-e2 減少(5->4)後にライフ+1(->5)、実際:${s2.players.p2.life}`)
    assert(!s2.players.p1.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "BS46-052-e2 相手ネクサスをデッキ下へ")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === BS46_052), "BS46-052-e2 自身無償召喚")

    // e3: Lv2アタック時ブロックされない
    const s3 = game("bs46-052-unblock")
    s3.phase = "attack"
    const v = putSpirit(s3, "p1", BS46_052, 3) // Lv2
    const blk = putSpirit(s3, "p2", VANILLA_RED, 1)
    handleAction(s3, "p1", { type: "attack", instanceId: v.instanceId })
    assert(!canBlock(s3, "p2", blk, "p1", v), "BS46-052-e3 Lv2アタック中はブロックできない")
}

console.log("=== 12. BS46-062 太陽の守護蟲セルケト（相手ライフ減少1コスト召喚＋効果時ライフ+1・召喚時BP-5000破壊・Lv3他黄シンボル回復） ===")
{
    // e1 動く（相手の効果でライフ減少）：1コスト支払って召喚＋thenOnEffectLossでライフ+1
    const s = game("bs46-062-eff-loss")
    s.players.p2.hand = [BS46_062]
    s.players.p2.reserve = 5
    const oppTarget = putSpirit(s, "p1", VANILLA_RED, 1)
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BS46_062), "BS46-062-e1 相手の効果でライフ減少→1コスト召喚")
    assert(s.players.p2.life === 5, `BS46-062-e1 thenOnEffectLossでライフ回復(5->4->5)、実際:${s.players.p2.life}`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "BS46-062-e2 召喚時BP-5000でBP0破壊")

    // e1 対話モード（interactiveTargets: true）：確認→支払い→ライフ+1
    const sInt = game("bs46-062-int", true)
    sInt.players.p2.hand = [BS46_062]
    sInt.players.p2.reserve = 5
    resolveAction(sInt, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    let steps = 0
    while (sInt.pendingChoice && steps < 10) {
        steps++
        const pc = sInt.pendingChoice
        let rErr: string | null = null
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            rErr = handleAction(sInt, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.candidates.length > 0) {
            rErr = handleAction(sInt, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
        assert(rErr === null, `BS46-062 対話ステップ${steps} (${pc.kind}): ${rErr}`)
    }
    assert(!sInt.pendingChoice, "BS46-062 対話完走")
    assert(sInt.players.p2.field.spirits.some((sp) => sp.cardId === BS46_062), "BS46-062 対話で召喚成立")
    assert(sInt.players.p2.life === 5, `BS46-062 対話でthenOnEffectLossライフ+1（実際:${sInt.players.p2.life}）`)

    // e1 動く（相手のアタックでライフ減少）：召喚はできるが効果減少ではないのでライフは増えない
    const sAtk = game("bs46-062-atk-loss")
    sAtk.phase = "attack"
    sAtk.players.p2.hand = [BS46_062]
    sAtk.players.p2.reserve = 5
    const atk = putSpirit(sAtk, "p1", VANILLA_RED, 1)
    handleAction(sAtk, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(sAtk, "p2", { type: "pass" })
    handleAction(sAtk, "p1", { type: "pass" })
    resolveLifeDamage(sAtk)
    assert(sAtk.players.p2.field.spirits.some((sp) => sp.cardId === BS46_062), "BS46-062-e1 相手アタック減少でも召喚")
    assert(sAtk.players.p2.life === 4, `BS46-062-e1 アタック減少ではthenOnEffectLoss不発（ライフ4のまま、実際:${sAtk.players.p2.life}）`)

    // e1 動かない：自分の効果でのライフ減少では誘発しない
    const sSelf = game("bs46-062-self-loss")
    sSelf.players.p1.hand = [BS46_062]
    sSelf.players.p1.reserve = 5
    resolveAction(sSelf, "p1", null, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(!sSelf.players.p1.field.spirits.some((sp) => sp.cardId === BS46_062), "BS46-062-e1 自分の効果でのライフ減少では誘発しない")

    // e3: Lv3アタック時→他に黄シンボルがあればターン1回回復／無ければ回復しない
    const s3 = game("bs46-062-lv3-hit")
    s3.phase = "attack"
    const serqet = putSpirit(s3, "p1", BS46_062, 5) // Lv3
    putSpirit(s3, "p1", SOJU_COST2, 1) // 他の黄シンボル
    handleAction(s3, "p1", { type: "attack", instanceId: serqet.instanceId })
    assert(serqet.isRested === false, "BS46-062-e3 他に黄シンボルあり→回復")

    const s4 = game("bs46-062-lv3-miss")
    s4.phase = "attack"
    const serqet2 = putSpirit(s4, "p1", BS46_062, 5) // Lv3（自身のみ）
    putSpirit(s4, "p1", VANILLA_RED, 1) // 赤シンボルのみ
    handleAction(s4, "p1", { type: "attack", instanceId: serqet2.instanceId })
    assert(serqet2.isRested === true, "BS46-062-e3 他に黄シンボルなし→回復しない")
}

console.log("=== 13. BS46-065 大墳墓亀アペシュ（セット耐性・ライフ減少後想獣召喚バースト・Lv2 BP+） ===")
{
    // e1: 想獣がトラッシュにあれば破棄されない
    const s = game("bs46-065-immune")
    placeBurst(s, "p2", BS46_065)
    s.players.p2.trashCards.push(SOJU_COST2)
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p2.burst === BS46_065, "BS46-065-e1 想獣あり→破棄されない")

    // e2: ライフ減少後バースト→トラッシュの想獣コスト2/4を召喚＋自身無償召喚
    const s2 = game("bs46-065-burst")
    placeBurst(s2, "p2", BS46_065)
    s2.players.p2.trashCards = [SOJU_COST2, SOJU_COST4]
    resolveAction(s2, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === SOJU_COST2), "BS46-065-e2 想獣コスト2を召喚")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === BS46_065), "BS46-065-e2 自身無償召喚")

    // e3: Lv2 想獣1体につきBP+3000
    const s3 = game("bs46-065-aura")
    const apesh = putSpirit(s3, "p1", BS46_065, 3) // Lv2
    const bp1 = effectiveBp(s3, "p1", apesh)
    putSpirit(s3, "p1", SOJU_COST2, 1)
    const bp2 = effectiveBp(s3, "p1", apesh)
    assert(bp2 === bp1 + 3000, `BS46-065-e3 想獣1体増加でBP+3000（${bp1} -> ${bp2}）`)
}

console.log("=== 14. BS46-RV005 歌う調査員アーシア（調査員破壊時1ドロー付与・Lv2破壊時1コスト召喚） ===")
{
    // e1 + e2: 調査員が相手の効果で破壊されたとき1ドロー＋アーシアLv2自身が破壊されたとき手札の調査員を1コスト召喚
    const s = game("bs46-rv005")
    putSpirit(s, "p1", BS46_RV005, 3) // Lv2
    s.players.p1.hand = [CHOSAIN]
    s.players.p1.deck = [VANILLA_RED]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: {} }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CHOSAIN), "BS46-RV005-e2 相手破壊時に手札の調査員を1コスト召喚")
    assert(s.players.p1.hand.includes(VANILLA_RED), "BS46-RV005-e1 調査員破壊時1ドロー付与も発揮")
}

console.log("=== 15. summonFreeFromTrashIndex / takeFromTrash で相手の効果によるトラッシュ召喚が from:\"opponent\" 耐性を尊重する ===")
{
    // 相手の効果（byEffectActorPid:"p1"）では p2 のトラッシュの BS46-028 を動かせず、召喚されない
    const sOpp = game("bs46-028-trash-summon-opp")
    sOpp.players.p2.trashCards = [BS46_028]
    summonFreeFromTrashIndex(sOpp, "p2", "テスト", 0, { byEffectActorPid: "p1" })
    assert(sOpp.players.p2.trashCards.includes(BS46_028), "相手の効果による summonFreeFromTrashIndex では BS46-028 はトラッシュに残る")
    assert(!sOpp.players.p2.field.spirits.some((sp) => sp.cardId === BS46_028), "相手の効果による summonFreeFromTrashIndex では BS46-028 は召喚されない")
    assert(takeFromTrash(sOpp, "p2", 0, { effectOf: "p1", sourceCardId: null }) === null, "takeFromTrash({ effectOf: 相手 }) は BS46-028 を取り出せない")

    // 自分の効果（byEffectActorPid なし）では p2 のトラッシュの BS46-028 を召喚できる
    const sOwn = game("bs46-028-trash-summon-own")
    sOwn.players.p2.trashCards = [BS46_028]
    summonFreeFromTrashIndex(sOwn, "p2", "テスト", 0)
    assert(!sOwn.players.p2.trashCards.includes(BS46_028), "自分の効果による summonFreeFromTrashIndex では BS46-028 はトラッシュから動く")
    assert(sOwn.players.p2.field.spirits.some((sp) => sp.cardId === BS46_028), "自分の効果による summonFreeFromTrashIndex では BS46-028 が召喚される")
}

console.log("✅ smoke パート2016（BS46 u04＋BS45 u05＋S7）全ケース通過")
