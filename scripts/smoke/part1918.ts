// smoke パート1918（BS42 u10：BS42-038・081・047・057・052・069・078・X04）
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
    effectiveCost,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { destroySpirit } from "../../server/src/logic/removal"
import { summonDenial } from "../../server/src/logic/summonGate"

const C038 = "BS42-038" // 秩序軍E-N09（白・コスト3・武装）
const C081 = "BS42-081" // 再び開いた虚空の穴（紫・コスト4・ネクサス）
const C047 = "BS42-047" // 不思議王国ホワイ？ラビット（黄・コスト2・四道・手元制約＋メインアクセル）
const C057 = "BS42-057" // 不思議王国トランプ・グリフォン（黄・コスト5・四道・手元制約＋フラッシュアクセル）
const C052 = "BS42-052" // 不思議王国ヤマねえ（黄・コスト3・四道・voidCoreRedirect to ownLife）
const C069 = "BS42-069" // 龍皇海賊団 副船長アオザック（青・コスト7・異合・相手ブレイヴ召喚時破壊＋無償召喚）
const C078 = "BS42-078" // 煌星ラニアケア（赤・コスト3・ネクサス・紫白黄召喚時封じ＋お互いミル上限3）
const CX04 = "BS42-X04" // 秩序決戦兵器ラ=イリュジオン（白・コスト8・武装・《煌臨：白＆コスト5以上》）

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_SUMMON = "BS01-010" // リザードマン（赤・コスト3・召喚時1ドロー）または赤スピリット
const PURPLE_SUMMON = "BS01-034" // 冥府魔導師（紫・召喚時効果持ち候補）
const WHITE_HEAVY_RED = "BS16-033" // 白・コスト5・合体時【重装甲：赤/白/黄】
const SHINJU_BRAVE = "BS42-074" // 秩序銃レベリオン（白・コスト4・神銃/武装・軽減白2）
const SHINJU_ONSUMMON = "BS42-075" // 煌龍銃剣ガンズ・バルムンク-ガンモード-（白・コスト6・神銃・召喚時相手バースト破棄）
const NON_SHINJU_BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・コスト5・非神銃・召喚時BP4000以下破壊）
const SHINSHO = "BS41-021" // 虚神将ドグマ・グラード（紫・コスト6・神将・6色軽減）
const KYOSHIN = "BS41-RV008" // 機神獣インフェニット・ヴォルス（白・虚神）
const BLUE_NEXUS = "BS41-082" // 宝の地図（青ネクサス）
const SELF_IMMUNE_HAND = "BS40-X04" // 手札で相手の効果を受けない白スピリット
const COST7_SPIRIT = "BS42-069" // コスト7スピリット

console.log("=== 前提: カードデータの機械確認 ===")
{
    assert(getCard(C038).name === "秩序軍E-N09" && getCard(C038).cost === 3, "BS42-038")
    assert(getCard(C081).name === "再び開いた虚空の穴" && getCard(C081).type === "nexus", "BS42-081")
    assert(getCard(C047).name === "不思議王国ホワイ？ラビット" && getCard(C047).family.includes("四道"), "BS42-047")
    assert(getCard(C057).name === "不思議王国トランプ・グリフォン" && getCard(C057).family.includes("四道"), "BS42-057")
    assert(getCard(C052).name === "不思議王国ヤマねえ" && getCard(C052).cost === 3, "BS42-052")
    assert(getCard(C069).name === "龍皇海賊団 副船長アオザック" && getCard(C069).cost === 7, "BS42-069")
    assert(getCard(C078).name === "煌星ラニアケア" && getCard(C078).type === "nexus", "BS42-078")
    assert(getCard(CX04).name === "秩序決戦兵器ラ=イリュジオン" && getCard(CX04).cost === 8, "BS42-X04")
    assert(getCard(SHINJU_BRAVE).family.includes("神銃") && getCard(SHINJU_BRAVE).family.includes("武装"), "BS42-074")
    assert(getCard(SHINJU_ONSUMMON).type === "brave" && getCard(SHINJU_ONSUMMON).colors.includes("white"), "BS42-075")
    assert(getCard(NON_SHINJU_BRAVE).type === "brave" && !getCard(NON_SHINJU_BRAVE).family.includes("神銃"), "BS10-062")
    assert(getCard(SHINSHO).family.includes("神将") && getCard(SHINSHO).reduction.length === 6, "BS41-021")
    assert(getCard(KYOSHIN).family.includes("虚神"), "BS41-RV008")
    assert(getCard(BLUE_NEXUS).type === "nexus" && getCard(BLUE_NEXUS).colors.includes("blue"), "BS41-082")
    assert(getCard(WHITE_HEAVY_RED).cost === 5 && getCard(WHITE_HEAVY_RED).colors.includes("white"), "BS16-033")
    assert(getCard(SELF_IMMUNE_HAND).effects.some((e) => e.kind === "cardSelfImmunity" && e.zones.includes("hand") && e.from === "opponent"), "BS40-X04")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS42-038: symbolWhenSummoning mode:replace & Lv2耐性 ===")
{
    const s = game("bs42-038")
    putSpirit(s, "p1", C038, 1)
    // 武装スピリット（コスト8・白軽減4）→ 元の白1と合算して4軽減ではなく置き換えで3軽減（コスト5）
    assert(effectiveCost(s, "p1", getCard(CX04)) === 5, `武装スピリットは白3軽減でコスト5（実際: ${effectiveCost(s, "p1", getCard(CX04))}）`)
    // 武装ブレイヴ（コスト4・白軽減2）→ 2軽減でコスト2
    assert(effectiveCost(s, "p1", getCard(SHINJU_BRAVE)) === 2, `武装ブレイヴは白2軽減でコスト2（実際: ${effectiveCost(s, "p1", getCard(SHINJU_BRAVE))}）`)
    // 非武装の白スピリット（コスト5・白軽減2）→ 元の白1のみ軽減でコスト4
    assert(effectiveCost(s, "p1", getCard(WHITE_HEAVY_RED)) === 4, `非武装白スピリットは白1軽減でコスト4（実際: ${effectiveCost(s, "p1", getCard(WHITE_HEAVY_RED))}）`)
    // アタックステップ中は効かず元の白1のみ（コスト7）
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(CX04)) === 7, "アタックステップでは元の白1のみ")
    // 相手のメインステップ中も効かない
    s.phase = "main"
    s.turnPlayer = "p2"
    assert(effectiveCost(s, "p1", getCard(CX04)) === 7, "相手のメインステップでは元の白1のみ")

    // Lv2耐性（相手のスピリット/ブレイヴ効果を受けない、マジックは受ける、Lv1は受ける）
    const s2 = game("bs42-038-lv2")
    const e038 = putSpirit(s2, "p1", C038, 2)
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "spirit")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === e038.instanceId), "Lv2は相手のスピリット効果を受けない")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "brave")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === e038.instanceId), "Lv2は相手のブレイヴ効果を受けない")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "magic")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === e038.instanceId), "Lv2は相手のマジック効果を受ける")

    const s3 = game("bs42-038-lv1")
    const e038Lv1 = putSpirit(s3, "p1", C038, 1)
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "spirit")
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === e038Lv1.instanceId), "Lv1は相手のスピリット効果を受ける")
}

console.log("=== 2. BS42-081: symbolWhenSummoning mode:alsoColors & Lv2虚神へのアタック時付与 ===")
{
    const s = game("bs42-081")
    putNexus(s, "p1", C081, 0)
    // 6色軽減の神将（コスト6）→ 1軽減のみ（コスト5。元の紫＋他色で2以上にはならない）
    assert(effectiveCost(s, "p1", getCard(SHINSHO)) === 5, `神将6色軽減は1軽減のみでコスト5（実際: ${effectiveCost(s, "p1", getCard(SHINSHO))}）`)
    // 白軽減のみの虚神 → 紫ネクサス1つで白軽減1つを満たす
    const kyoshinCard = getCard(KYOSHIN)
    const baseKyoshinCost = kyoshinCard.cost
    assert(effectiveCost(s, "p1", kyoshinCard) === baseKyoshinCost - 1, `虚神は1軽減（実際: ${effectiveCost(s, "p1", kyoshinCard)} vs ${baseKyoshinCost - 1}）`)
    // 系統外（赤軽減のみのスピリット）→ 紫シンボルは赤軽減に使えない
    const redCard = getCard(RED_SUMMON)
    assert(effectiveCost(s, "p1", redCard) === redCard.cost, "虚神/神将以外は他色として扱わない")

    // Lv2: 自分のアタックステップ、虚神に「アタック時 疲労状態の相手スピリット1体破壊」を付与
    const s2 = game("bs42-081-e2")
    putNexus(s2, "p1", C081, 1) // Lv2
    const kyo = putSpirit(s2, "p1", KYOSHIN, 1)
    const oppRested = putSpirit(s2, "p2", VANILLA_RED, 1)
    oppRested.isRested = true
    const oppFresh = putSpirit(s2, "p2", VANILLA_RED, 1)
    s2.phase = "attack"
    const atkErr = handleAction(s2, "p1", { type: "attack", instanceId: kyo.instanceId })
    assert(atkErr === null, `虚神アタック成功（${atkErr}）`)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "疲労状態の相手スピリットを破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppFresh.instanceId), "回復状態の相手スピリットは破壊しない")

    // Lv1では付与されない
    const s3 = game("bs42-081-e2-lv1")
    putNexus(s3, "p1", C081, 0) // Lv1
    const kyo3 = putSpirit(s3, "p1", KYOSHIN, 1)
    const oppRested3 = putSpirit(s3, "p2", VANILLA_RED, 1)
    oppRested3.isRested = true
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: kyo3.instanceId }) === null, "Lv1虚神アタック")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppRested3.instanceId), "Lv1ではアタック時破壊を付与しない")
}

console.log("=== 3. BS42-047・057: 手元の無償召喚制限 & アクセル ===")
{
    // BS42-047 メインアクセル（3枚オープン→四道1枚回収→残り破棄→手元へ）
    const s = game("bs42-047-accel")
    s.players.p1.hand = [C047]
    s.players.p1.deck = [C052, VANILLA_RED, VANILLA_RED, ...s.players.p1.deck]
    const accErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-047-e2" })
    assert(accErr === null, `BS42-047 アクセル使用（${accErr}）`)
    assert(s.players.p1.hand.includes(C052), "四道スピリット1枚を手札に加えた")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA_RED).length === 2, "残り2枚を破棄した")
    assert(s.players.p1.tegamoto.includes(C047), "発揮後に手元へ置かれた")

    // BS42-047 が手元にある間：お互い、バースト以外のスピリット効果でコスト6以下のスピリット無償召喚不可
    s.currentEffectSource = { pid: "p2", type: "spirit" }
    assert(summonDenial(s, { pid: "p2", cardId: C052, from: "hand", cause: "effect" }) !== null, "相手のスピリット効果によるコスト3無償召喚を阻止")
    assert(summonDenial(s, { pid: "p1", cardId: C052, from: "hand", cause: "effect" }) !== null, "自分のスピリット効果によるコスト3無償召喚も阻止（お互い）")
    assert(summonDenial(s, { pid: "p2", cardId: COST7_SPIRIT, from: "hand", cause: "effect" }) === null, "コスト7のスピリット無償召喚は許可")
    s.currentEffectSource = { pid: "p2", type: "magic" }
    assert(summonDenial(s, { pid: "p2", cardId: C052, from: "hand", cause: "effect" }) === null, "マジック効果によるコスト3無償召喚は許可")
    s.currentEffectSource = { pid: "p2", type: "spirit", burst: true }
    assert(summonDenial(s, { pid: "p2", cardId: C052, from: "hand", cause: "effect", viaBurstAction: true }) === null, "バースト効果によるコスト3無償召喚は許可")
    delete s.currentEffectSource

    // フィールドに出ているときは手元制約が働かない
    const sField = game("bs42-047-field")
    putSpirit(sField, "p1", C047, 1)
    sField.currentEffectSource = { pid: "p2", type: "spirit" }
    assert(summonDenial(sField, { pid: "p2", cardId: C052, from: "hand", cause: "effect" }) === null, "フィールド上のBS42-047は制約を出さない")
    delete sField.currentEffectSource

    // BS42-057 フラッシュアクセル（このターン四道が相手による破壊で疲労残留＋手元へ）& 手元制約
    const s57 = game("bs42-057-accel")
    const shido = putSpirit(s57, "p1", C052, 1)
    const oppAtk = putSpirit(s57, "p2", VANILLA_RED, 1)
    s57.players.p1.hand = [C057]
    s57.turnPlayer = "p2"
    s57.phase = "attack"
    assert(handleAction(s57, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック宣言")
    const acc57Err = handleAction(s57, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-057-e2" })
    assert(acc57Err === null, `BS42-057 フラッシュアクセル使用（${acc57Err}）`)
    assert(s57.players.p1.tegamoto.includes(C057), "BS42-057が手元へ置かれた")
    // 相手の効果で四道スピリットを破壊 → 疲労状態でフィールドに残る
    resolveAction(s57, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "magic")
    const stayed = s57.players.p1.field.spirits.find((x) => x.instanceId === shido.instanceId)
    assert(stayed !== undefined && stayed.isRested === true, "BS42-057: 相手による破壊で四道スピリットが疲労状態で残る")
    // 手元の BS42-057-e1 も同様にスピリット効果のコスト6以下無償召喚を阻止
    s57.currentEffectSource = { pid: "p2", type: "spirit" }
    assert(summonDenial(s57, { pid: "p2", cardId: C052, from: "hand", cause: "effect" }) !== null, "BS42-057: 手元でコスト6以下無償召喚阻止")
    delete s57.currentEffectSource
    // 自分の効果による破壊では残らない
    destroySpirit(s57, "p1", shido.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic", sourceColors: ["yellow"] })
    assert(!s57.players.p1.field.spirits.some((x) => x.instanceId === shido.instanceId), "自分の効果による破壊では残らない")
}

console.log("=== 4. BS42-052: voidCoreRedirect to:ownLife（Q6746〜Q6749）& 回復時耐性 ===")
{
    const s = game("bs42-052")
    const yama = putSpirit(s, "p2", C052, 2) // Lv2・回復状態
    // p1（相手）のメインステップ
    s.turnPlayer = "p1"
    s.phase = "main"
    const p2LifeBefore = s.players.p2.life
    const p1ResBefore = s.players.p1.reserve
    // Q6746/Q6747: 相手がボイドからリザーブにコア2個置く → ヤマねえ持ち主(p2)のライフへ+2
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(s.players.p2.life === p2LifeBefore + 2, `ヤマねえ持ち主のライフ+2（${p2LifeBefore} -> ${s.players.p2.life}）`)
    assert(s.players.p1.reserve === p1ResBefore, "相手リザーブは増えない")

    // Q6748/Q6749: 相手のスピリット3体（うち1体は【重装甲：黄】相当の合体スピリット）すべてにボイドから1個ずつ → p2のライフ+3
    const sp1 = putSpirit(s, "p1", VANILLA_RED, 1)
    const sp2 = putSpirit(s, "p1", VANILLA_RED, 1)
    const sp3 = putSpirit(s, "p1", WHITE_HEAVY_RED, 3) // Lv2 + 合体で【重装甲：赤/白/黄】
    const br3 = createInstance(SHINJU_BRAVE, s.turn, 0)
    attachBrave(s, "p1", sp3, br3)
    const p2Life2 = s.players.p2.life
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", target: "all", count: 1 })
    assert(s.players.p2.life === p2Life2 + 3, `3体分の合計3個がp2のライフへ（Q6748・Q6749: ${p2Life2} -> ${s.players.p2.life}）`)
    assert(sp1.cores === 1 && sp2.cores === 1 && sp3.cores === 3, "相手スピリット3体のコアは増えない")

    // アタックステップ中・ヤマねえ持ち主のメインステップ中は置き換えない
    s.phase = "attack"
    const p2LifeAtk = s.players.p2.life
    const p1ResAtk = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p2.life === p2LifeAtk && s.players.p1.reserve === p1ResAtk + 1, "アタックステップ中は置き換えない")

    // Lv2回復状態は相手のスピリット/マジック効果を受けない、疲労状態なら受ける
    s.phase = "main"
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "spirit")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === yama.instanceId), "回復状態のヤマねえLv2は相手スピリット効果を受けない")
    yama.isRested = true
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === yama.instanceId), "疲労状態のヤマねえは相手マジック効果を受ける")
}

console.log("=== 5. BS42-069: 相手ブレイヴ召喚時破壊＋無償召喚（Q6769・Q6773・Q6774）・召喚時・アタック時 ===")
{
    // 5a: スピリット状態の非「神銃」ブレイヴ召喚 → 破壊して無償召喚＋e2で青ネクサスにコア2個
    const s = game("bs42-069-spirit")
    const blueNex = putNexus(s, "p2", BLUE_NEXUS, 0)
    s.players.p2.hand = [C069]
    s.players.p1.hand = [NON_SHINJU_BRAVE]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `相手ブレイヴ召喚（${err}）`)
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.trashCards.includes(NON_SHINJU_BRAVE), "相手のブレイヴを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === C069), "BS42-069が無償召喚された")
    assert(blueNex.cores === 2, `BS42-069-e2: 青ネクサスにコア2個（実際: ${blueNex.cores}）`)

    // 5b: 直接合体したブレイヴにも発揮（合体先スピリットは残る）& 2枚持ちは1枚目だけ召喚（Q6769）
    const s2 = game("bs42-069-combined")
    const host = putSpirit(s2, "p1", WHITE_HEAVY_RED, 1) // コスト5（BS10-062の合体条件コスト3以上を満たす）
    s2.players.p2.hand = [C069, C069]
    s2.players.p1.hand = [NON_SHINJU_BRAVE]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err2 === null, `直接合体召喚（${err2}）`)
    assert(s2.players.p1.field.combinedBraves.length === 0 && s2.players.p1.trashCards.includes(NON_SHINJU_BRAVE), "合体ブレイヴを破壊")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === host.instanceId), "合体先スピリットは残る")
    assert(s2.players.p2.field.spirits.filter((x) => x.cardId === C069).length === 1 && s2.players.p2.hand.length === 1, "Q6769: 2枚目は破壊対象が無いため召喚されない")

    // 5c: 系統「神銃」のブレイヴでは誘発しない
    const s3 = game("bs42-069-shinju")
    s3.players.p2.hand = [C069]
    s3.players.p1.hand = [SHINJU_BRAVE]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "神銃ブレイヴ召喚")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === SHINJU_BRAVE), "神銃ブレイヴは破壊されない")
    assert(s3.players.p2.hand.includes(C069), "神銃ブレイヴではBS42-069は誘発しない")

    // 5d: Q6773・Q6774（対話モード：ターンプレイヤーが順を選び、BS42-069を先に解決するとブレイヴの召喚時効果は発揮しない）
    const si = game("bs42-069-interactive", true)
    const victim = putSpirit(si, "p2", VANILLA_RED, 1) // BP1000（BS10-062の召喚時BP4000以下破壊の対象）
    si.players.p2.hand = [C069]
    si.players.p1.hand = [NON_SHINJU_BRAVE]
    assert(handleAction(si, "p1", { type: "summon", handIndex: 0 }) === null, "対話：非神銃ブレイヴ召喚")
    // 同時発揮の順番選択が出るはず（BS10-062召喚時 vs BS42-069手札召喚）
    assert(si.pendingChoice !== null && si.pendingChoice.kind === "option", "Q6773: ターンプレイヤーに解決順を聞く")
    const aoOpt = si.pendingChoice!.options!.find((o) => o.includes("手札の効果"))
    assert(aoOpt !== undefined, `順番候補に手札の効果がある（${JSON.stringify(si.pendingChoice!.options)}）`)
    const chooseOrderErr = handleAction(si, "p1", { type: "resolveChoice", option: aoOpt! })
    assert(chooseOrderErr === null, `アオザックを先に選ぶ（${chooseOrderErr}）`)
    // p2に召喚確認が出るので承認する（コア選択など後続の対話選択があれば完了まで進める）
    assert(si.pendingChoice !== null && si.pendingChoice.pid === "p2", "p2に召喚確認が出る")
    const confirmErr = handleAction(si, "p2", { type: "resolveChoice", option: si.pendingChoice!.options![0]! })
    assert(confirmErr === null, `p2が召喚を承認（${confirmErr}）`)
    let guard = 0
    while (si.pendingChoice !== null && guard < 6) {
        guard++
        const ch = si.pendingChoice
        const act = ch.kind === "option" && ch.options?.[0]
            ? { type: "resolveChoice" as const, option: ch.options[0] }
            : ch.kind === "target" && ch.candidates[0]
                ? { type: "resolveChoice" as const, instanceId: ch.candidates[0] }
                : { type: "resolveChoice" as const, cardIndex: ch.cardIndices?.[0] ?? 0 }
        const stepErr = handleAction(si, ch.pid, act)
        assert(stepErr === null, `対話後続選択（kind=${ch.kind}, err=${stepErr}）`)
    }
    assert(si.pendingChoice === null, "選択待ちが完了")
    assert(si.players.p2.field.spirits.some((x) => x.cardId === C069), "対話でアオザック召喚成立")
    assert(si.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "Q6774: 先にブレイヴが破壊されたため召喚時破壊は発揮しない")

    // 5e: BS42-069-e3（Lv2アタック時：コスト4+自分ネクサス数以下の相手スピリット破壊）
    const s5 = game("bs42-069-e3")
    const ao = putSpirit(s5, "p1", C069, 3) // Lv2
    putNexus(s5, "p1", BLUE_NEXUS, 0)
    putNexus(s5, "p1", BLUE_NEXUS, 0) // ネクサス2つ → コスト6以下破壊
    const tgt6 = putSpirit(s5, "p2", SHINSHO, 1) // コスト6
    const tgt7 = putSpirit(s5, "p2", C069, 1) // コスト7
    s5.phase = "attack"
    assert(handleAction(s5, "p1", { type: "attack", instanceId: ao.instanceId }) === null, "BS42-069 Lv2アタック")
    assert(!s5.players.p2.field.spirits.some((x) => x.instanceId === tgt6.instanceId), "コスト6を破壊")
    assert(s5.players.p2.field.spirits.some((x) => x.instanceId === tgt7.instanceId), "コスト7は破壊しない")
}

console.log("=== 6. BS42-078: 紫/白/黄の召喚時封じ（Q22815含む）& Lv2お互いミル上限3 ===")
{
    const s = game("bs42-078")
    putNexus(s, "p1", C078, 0) // Lv1
    // 白ブレイヴ単体召喚 → 召喚時（相手バースト破棄）は発揮されない
    placeBurst(s, "p1", VANILLA_RED)
    s.players.p2.hand = [SHINJU_ONSUMMON]
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "白ブレイヴ単体召喚")
    assert(s.players.p1.burstSet === true, "白ブレイヴ単体の召喚時は封じられる")

    // Q22815: 白ブレイヴを【重装甲：赤】を持つスピリット（BS16-033 Lv2）に直接合体して召喚 → 召喚時が発揮する
    const sQ = game("bs42-078-q22815")
    putNexus(sQ, "p1", C078, 0)
    placeBurst(sQ, "p1", VANILLA_RED)
    const heavyHost = putSpirit(sQ, "p2", WHITE_HEAVY_RED, 3) // Lv2: 合体時【重装甲：赤/白/黄】
    sQ.players.p2.hand = [SHINJU_ONSUMMON]
    sQ.turnPlayer = "p2"
    assert(handleAction(sQ, "p2", { type: "summon", handIndex: 0, braveTargetInstanceId: heavyHost.instanceId }) === null, "直接合体召喚")
    assert(sQ.players.p1.burstSet === false, "Q22815: 【重装甲：赤】への直接合体ブレイヴは召喚時効果を発揮する")

    // 赤のブレイヴ召喚時は封じられない
    const sRed = game("bs42-078-red")
    putNexus(sRed, "p1", C078, 0)
    const vRed = putSpirit(sRed, "p1", VANILLA_RED, 1)
    sRed.players.p2.hand = [NON_SHINJU_BRAVE]
    sRed.turnPlayer = "p2"
    assert(handleAction(sRed, "p2", { type: "summon", handIndex: 0 }) === null, "赤ブレイヴ召喚")
    assert(!sRed.players.p1.field.spirits.some((x) => x.instanceId === vRed.instanceId), "赤の召喚時は封じられない")

    // Lv2: お互いのデッキ破棄はターンに3枚まで
    const sMill = game("bs42-078-mill")
    putNexus(sMill, "p1", C078, 2) // Lv2
    const p2Deck0 = sMill.players.p2.deck.length
    resolveAction(sMill, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(p2Deck0 - sMill.players.p2.deck.length === 3, `相手への5枚ミルが3枚に制限（実際: ${p2Deck0 - sMill.players.p2.deck.length}）`)
    const p1Deck0 = sMill.players.p1.deck.length
    resolveAction(sMill, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(p1Deck0 - sMill.players.p1.deck.length === 3, `自分への5枚ミルも3枚に制限（実際: ${p1Deck0 - sMill.players.p1.deck.length}）`)
}

console.log("=== 7. BS42-X04: 《煌臨》・トラッシュ白全戻し→裏向き手札戻し（Q6815/自己耐性/対話）・神銃合体アンブロ ===")
{
    // 7a: 手札から《煌臨：白＆コスト5以上》→ onKourin で白6枚戻し＆相手手札2枚をデッキ下へ
    const s = game("bs42-x04-kourin")
    const base = putSpirit(s, "p1", WHITE_HEAVY_RED, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [CX04]
    s.players.p1.trashCards = [C038, C038, C038, SHINJU_BRAVE, SHINJU_BRAVE, SHINJU_BRAVE, VANILLA_RED, VANILLA_RED]
    s.players.p2.hand = [VANILLA_RED, C052, C069, C047]
    const p2DeckBefore = s.players.p2.deck.length
    s.phase = "attack"
    const dummyAtk = putSpirit(s, "p1", VANILLA_RED, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummyAtk.instanceId }) === null, "アタック開始")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ優先権をp1へ")
    const kErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kErr === null, `BS42-X04 《煌臨》成功（${kErr}）`)
    assert(s.players.p1.trashCards.length === 2 && s.players.p1.trashCards.every((id) => id === VANILLA_RED), "白6枚すべて戻し、赤2枚だけトラッシュに残る")
    assert(s.players.p2.hand.length === 2, `相手手札が floor(6/3)=2 枚減る（残り: ${s.players.p2.hand.length}）`)
    assert(s.players.p2.deck.length === p2DeckBefore + 2, "相手デッキの下に2枚増える")

    // 7b: Q6815（自分のデッキ0枚でもトラッシュの白をデッキ下に戻せる）& 自己耐性手札（BS40-X04）は手札に残る & onAttack(e3)
    const sQ = game("bs42-x04-q6815")
    const x04 = putSpirit(sQ, "p1", CX04, 2) // Lv2
    sQ.players.p1.deck = [] // デッキ0枚
    sQ.players.p1.trashCards = [C038, C038, C038]
    sQ.players.p2.hand = [SELF_IMMUNE_HAND]
    sQ.phase = "attack"
    assert(handleAction(sQ, "p1", { type: "attack", instanceId: x04.instanceId }) === null, "BS42-X04 アタック（e3）")
    assert(sQ.players.p1.deck.length === 3 && sQ.players.p1.trashCards.length === 0, "Q6815: デッキ0枚でも白3枚をデッキ下に戻せる")
    assert(sQ.players.p2.hand.length === 1 && sQ.players.p2.hand[0] === SELF_IMMUNE_HAND, "手札自己耐性カードは公開して手札に残る")

    // 7c: 対話モード（トラッシュ白の戻し順選択→相手手札裏向き戻しまで完走）
    const si = game("bs42-x04-interactive", true)
    const x04i = putSpirit(si, "p1", CX04, 1)
    si.players.p1.trashCards = [C038, SHINJU_BRAVE, WHITE_HEAVY_RED]
    si.players.p2.hand = [VANILLA_RED, C052]
    si.phase = "attack"
    assert(handleAction(si, "p1", { type: "attack", instanceId: x04i.instanceId }) === null, "対話：X04アタック")
    // 白3枚を1枚ずつデッキ下の順番で選ぶ
    let steps = 0
    while (si.pendingChoice !== null && steps < 10) {
        steps++
        const idx = si.pendingChoice.cardIndices?.[0] ?? 0
        assert(handleAction(si, si.pendingChoice.pid, { type: "resolveChoice", cardIndex: idx }) === null, `対話ステップ${steps}`)
    }
    assert(si.pendingChoice === null && si.players.p1.trashCards.length === 0, "対話：白3枚をすべて戻して完走")
    assert(si.players.p2.hand.length === 1, "対話：相手手札1枚を裏向きでデッキ下へ戻した")

    // 7d: BS42-X04-e4（Lv2-3 自分のアタックステップ：神銃ブレイヴ合体スピリットはブロックされない）
    const s4 = game("bs42-x04-e4")
    putSpirit(s4, "p1", CX04, 2) // Lv2
    const combinedAtk = putSpirit(s4, "p1", WHITE_HEAVY_RED, 1)
    const gun = createInstance(SHINJU_BRAVE, s4.turn, 0)
    attachBrave(s4, "p1", combinedAtk, gun)
    const blocker = putSpirit(s4, "p2", VANILLA_RED, 1)
    s4.phase = "attack"
    assert(handleAction(s4, "p1", { type: "attack", instanceId: combinedAtk.instanceId }) === null, "神銃合体スピリットがアタック")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s4, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "神銃合体スピリットはブロックされない")
}

console.log("✅ smoke パート1918（BS42 u10）全ケース通過")
