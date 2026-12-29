// smoke パート2212（SD48-001・SD48-004・SD48-X01・SD51-X02：WS-3・WS-13・FW1-26〜29。Q17044・Q17046・Q17050・Q17051・Q17107〜Q17112）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { effectiveBp } from "../../shared/rules/bp"
import { instanceSymbolMarks } from "../../shared/rules/symbols"
import { braveCombineCandidates } from "../../shared/summon"
import { separateBravesCantCombine } from "../../server/src/logic/brave"
import { isResisted } from "../../server/src/logic/EffectModules"
import { activatableAbilities } from "../../shared/rules/activation"
import { instHasColor } from "../../shared/rules/level"

setCardLookup(getCard)

const SD48_001 = "SD48-001" // 小古龍シャルラ・ハロート
const SD48_004 = "SD48-004" // 火槍龍ティール・マーナム
const SD48_X01 = "SD48-X01" // 創造龍ジェネレイタードラゴン
const SD51_X02 = "SD51-X02" // 滅神星龍ダークヴルム・ノヴァX
const SD51_X01 = "SD51-X01" // 超神星龍ジークヴルム・ノヴァX

const SAGA_BRAVE = "SD48-011" // 神拳甲ガンドレット（神話ブレイヴ・コスト4・合体条件コスト4以上／創界神ネクサス）
const NORMAL_BRAVE = "BS10-061" // 通常ブレイヴ
const GW_RED = "BS48-X08" // 創界神ブラフマー（赤・【転神：2】）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫）
const GW_WHITE = "BS47-X08" // 創界神トト（白）
const VANILLA_1 = "BS01-002" // ロクケラトプス（BP1000・コスト1）

const T_HIGH_SAGA = "TEST-2212-HIGH-SAGA" // 合体条件コスト10以上の神話ブレイヴ（Q17051 合体不可用）
const T_PURPLE_IMMUNE_HOST = "TEST-2212-PURPLE-IMMUNE-HOST" // 紫のスピリット効果を受けないスピリット（Q17110 無色確認用）
const T_PLAIN_CANT_COMBINE = "TEST-2212-PLAIN-CANT-COMBINE" // separateExisting なしの cantCombine（既存付与が分離しない確認用）
const T_BIG_BP = "TEST-2212-BIG-BP" // BP12000 のバニラ
const T_PLAIN_NORMAL_BRAVE = "TEST-2212-PLAIN-NORMAL-BRAVE" // 効果なし通常ブレイヴ（e2 動かない場面用）

function registerTestCards(): void {
    const baseSaga = getCard(SAGA_BRAVE)
    CARD_DB.set(T_HIGH_SAGA, {
        ...baseSaga,
        cardId: T_HIGH_SAGA,
        name: "テスト高コスト神話ブレイヴ",
        braveCondition: { minCost: 10 },
        effects: [],
    } as CardData)
    const baseVanilla = getCard(VANILLA_1)
    CARD_DB.set(T_PURPLE_IMMUNE_HOST, {
        ...baseVanilla,
        cardId: T_PURPLE_IMMUNE_HOST,
        name: "テスト紫耐性ホスト",
        cost: 6,
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        effects: [
            {
                id: `${T_PURPLE_IMMUNE_HOST}-e1`,
                kind: "constraintGrant",
                levels: [1],
                target: "ownAll",
                filter: { nameIs: "テスト紫耐性ホスト" },
                constraint: {
                    type: "immuneToEffects",
                    from: "opponent",
                    againstColored: [{ source: "spirit", color: "purple" }],
                },
            },
        ],
    } as CardData)
    CARD_DB.set(T_PLAIN_CANT_COMBINE, {
        ...baseVanilla,
        cardId: T_PLAIN_CANT_COMBINE,
        name: "テスト既存合体不可",
        effects: [
            {
                id: `${T_PLAIN_CANT_COMBINE}-e1`,
                kind: "constraintGrant",
                levels: [1],
                target: "ownAll",
                constraint: { type: "cantCombine" },
            },
        ],
    } as CardData)
    CARD_DB.set(T_BIG_BP, {
        ...baseVanilla,
        cardId: T_BIG_BP,
        name: "テスト大型バニラ",
        cost: 6,
        levels: [{ level: 1, cores: 1, bp: 12000 }],
        effects: [],
    } as CardData)
    const baseNormalBrave = getCard(NORMAL_BRAVE)
    CARD_DB.set(T_PLAIN_NORMAL_BRAVE, {
        ...baseNormalBrave,
        cardId: T_PLAIN_NORMAL_BRAVE,
        name: "テスト無効果通常ブレイヴ",
        braveCondition: { minCost: 0 },
        effects: [],
    } as CardData)
}

function attachBrave(state: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, state.turn, 0)
    brave.braveCombined = true
    state.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    return brave
}

let seedSeq = 0
function setupBase(interactive = false): GameState {
    const state = createGame(`part2212-${++seedSeq}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    state.interactiveTargets = interactive
    runTurnStart(state)
    state.turn = 3
    state.phase = "main"
    state.turnPlayer = "p1"
    state.priorityPlayer = "p1"
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_1)
    state.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_1)
    return state
}

function drainChoice(s: GameState): void {
    let guard = 0
    while (s.pendingChoice) {
        assert(++guard <= 20, "drainChoice: 選択ループ上限超過")
        const pc = s.pendingChoice
        const pid = pc.pid
        if (pc.kind === "option") {
            const yes = pc.options!.find((o) => o.includes("置く") || o.includes("はい") || o.includes("発動")) ?? pc.options![0]!
            assert(handleAction(s, pid, { type: "resolveChoice", option: yes }) === null, "選択肢応答成立")
        } else {
            assert(handleAction(s, pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "対象選択応答成立")
        }
    }
}

registerTestCards()

// 1. SD48-001：アタック時1ドロー（e1）＋ Lv2 BP+3000（WS-3・Q17044）
{
    const state = setupBase()
    const c001 = createInstance(SD48_001, state.turn, 3) // Lv2
    const sagaSpirit = createInstance(SD48_X01, state.turn, 1) // BP6000 + ガンドレット4000 + 3000 = 13000
    attachBrave(state, "p1", sagaSpirit, SAGA_BRAVE)
    const normalSpirit = createInstance(SD48_X01, state.turn, 1) // BP6000 + 通常ブレイヴBP（+3000されない）
    const normalBrave = attachBrave(state, "p1", normalSpirit, NORMAL_BRAVE)
    const gwTenshin = createInstance(GW_RED, state.turn, 2)
    gwTenshin.tenshin = { bp: 3000, until: "turn" }
    attachBrave(state, "p1", gwTenshin, SAGA_BRAVE)
    const gwPlain = createInstance(GW_RED, state.turn, 2) // 転神していない（Q17044）
    attachBrave(state, "p1", gwPlain, SAGA_BRAVE)
    state.players.p1.field.spirits.push(c001, sagaSpirit, normalSpirit)
    state.players.p1.field.grandwalkers.push(gwTenshin, gwPlain)
    refreshLevelAsOverrides(state)

    assert(effectiveBp(state, "p1", sagaSpirit) === 6000 + 4000 + 3000, `SD48-001-e2: 神話合体スピリットBP+3000（実際 ${effectiveBp(state, "p1", sagaSpirit)}）`)
    const normalBraveBp = getCard(normalBrave.cardId).braveLevels?.[0]?.bp ?? 0
    assert(effectiveBp(state, "p1", normalSpirit) === 6000 + normalBraveBp, "SD48-001-e2: 通常ブレイヴ合体スピリットにはBP+されない")
    assert(effectiveBp(state, "p1", gwTenshin) === 3000 + 4000 + 3000, `SD48-001-e2: 転神中創界神BP+3000（実際 ${effectiveBp(state, "p1", gwTenshin)}）`)
    assert(effectiveBp(state, "p1", gwPlain) === 0, `SD48-001-e2 Q17044: 非転神創界神にはBP+されない（実際 ${effectiveBp(state, "p1", gwPlain)}）`)

    // Lv1 に落とすと BP+3000 は消える
    c001.cores = 1
    refreshLevelAsOverrides(state)
    assert(effectiveBp(state, "p1", sagaSpirit) === 6000 + 4000, "SD48-001-e2: Lv1ではBP+されない")

    // SD48-001-e1 アタック時1ドロー
    state.phase = "attack"
    const handBefore = state.players.p1.hand.length
    assert(handleAction(state, "p1", { type: "attack", instanceId: c001.instanceId }) === null, "SD48-001 アタック宣言成立")
    assert(state.players.p1.hand.length === handBefore + 1, "SD48-001-e1: アタック時1ドロー")
}

// 2. SD48-004：召喚時「〜することで」破壊→ドロー（e1：動く・動かない）＋ Lv2 効果付与（e2：WS-3・Q17046）
{
    // e1 動かない場面：相手のスピリットがBP5000超しかいない → 破壊できずドローしない
    const sNo = setupBase()
    const bigOpp = createInstance(T_BIG_BP, sNo.turn, 1) // BP12000
    sNo.players.p2.field.spirits.push(bigOpp)
    const c004No = createInstance(SD48_004, sNo.turn, 1)
    sNo.players.p1.field.spirits.push(c004No)
    const handBeforeNo = sNo.players.p1.hand.length
    fireSummonTrigger(sNo, "p1", c004No)
    assert(sNo.players.p2.field.spirits.length === 1, "SD48-004-e1: BP5000超は破壊されない")
    assert(sNo.players.p1.hand.length === handBeforeNo, "SD48-004-e1: 破壊できなければドローしない")

    // e1 動く場面：BP5000以下の相手スピリットを破壊して1ドロー
    const sYes = setupBase()
    const smallOpp = createInstance(VANILLA_1, sYes.turn, 1) // BP1000
    sYes.players.p2.field.spirits.push(smallOpp)
    const c004Yes = createInstance(SD48_004, sYes.turn, 1)
    sYes.players.p1.field.spirits.push(c004Yes)
    const handBeforeYes = sYes.players.p1.hand.length
    fireSummonTrigger(sYes, "p1", c004Yes)
    assert(sYes.players.p2.field.spirits.length === 0, "SD48-004-e1: BP5000以下を破壊")
    assert(sYes.players.p1.hand.length === handBeforeYes + 1, "SD48-004-e1: 破壊できたので1ドロー")

    // e2 動く場面（転神中創界神がアタックして相手のBP以下を破壊）＋ 動かない場面（通常ブレイヴ）
    const sGrant = setupBase()
    sGrant.phase = "attack"
    const c004Lv2 = createInstance(SD48_004, sGrant.turn, 3) // Lv2
    const gwTenshin = createInstance(GW_RED, sGrant.turn, 2)
    gwTenshin.tenshin = { bp: 3000, until: "turn" } // 3000 + ガンドレット4000 = 7000
    attachBrave(sGrant, "p1", gwTenshin, SAGA_BRAVE)
    const gwPlain = createInstance(GW_RED, sGrant.turn, 2)
    attachBrave(sGrant, "p1", gwPlain, SAGA_BRAVE)
    const normalSpirit = createInstance(T_BIG_BP, sGrant.turn, 1)
    attachBrave(sGrant, "p1", normalSpirit, T_PLAIN_NORMAL_BRAVE)
    const oppTarget = createInstance(VANILLA_1, sGrant.turn, 1) // BP1000 <= 7000
    const oppBig = createInstance(T_BIG_BP, sGrant.turn, 1) // BP12000 > 7000
    sGrant.players.p1.field.spirits.push(c004Lv2, normalSpirit)
    sGrant.players.p1.field.grandwalkers.push(gwTenshin, gwPlain)
    sGrant.players.p2.field.spirits.push(oppTarget, oppBig)
    refreshLevelAsOverrides(sGrant)

    // 転神中創界神のアタックで付与効果が発揮し、BP1000の相手スピリットを破壊（BP12000は残る）
    assert(handleAction(sGrant, "p1", { type: "attack", instanceId: gwTenshin.instanceId }) === null, "転神創界神のアタック成立")
    assert(sGrant.players.p2.field.spirits.length === 1 && sGrant.players.p2.field.spirits[0]!.instanceId === oppBig.instanceId, "SD48-004-e2: 転神中創界神に付与されたアタック時破壊が発揮")

    // 通常ブレイヴ合体スピリットのアタックでは付与されない
    sGrant.battle = null
    sGrant.isFlashTiming = false
    const oppSmall2 = createInstance(VANILLA_1, sGrant.turn, 1)
    sGrant.players.p2.field.spirits.push(oppSmall2)
    assert(handleAction(sGrant, "p1", { type: "attack", instanceId: normalSpirit.instanceId }) === null, "通常ブレイヴ合体スピリットのアタック成立")
    assert(sGrant.players.p2.field.spirits.some((s) => s.instanceId === oppSmall2.instanceId), "SD48-004-e2: 通常ブレイヴ合体スピリットには付与されない")
}

// 3. SD48-X01：アタック時破壊＋神話ブレイヴ1コスト召喚（e1）・フラッシュ付け替え回復（e2・Q17050/Q17051）・シンボル追加（e3）
{
    // e1：動く場面（BP10000以下破壊＋手札の神話ブレイヴ1コスト召喚）＆ 動かない場面（通常ブレイヴは召喚しない）
    const s1 = setupBase()
    s1.phase = "attack"
    const x01 = createInstance(SD48_X01, s1.turn, 1)
    const oppSmall = createInstance(VANILLA_1, s1.turn, 1)
    s1.players.p1.field.spirits.push(x01)
    s1.players.p1.hand.push(SAGA_BRAVE)
    s1.players.p2.field.spirits.push(oppSmall)
    const reserveBefore = s1.players.p1.reserve
    assert(handleAction(s1, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "SD48-X01 アタック宣言成立")
    assert(s1.players.p2.field.spirits.length === 0, "SD48-X01-e1: BP10000以下破壊")
    assert(!s1.players.p1.hand.includes(SAGA_BRAVE), "SD48-X01-e1: 手札の神話ブレイヴを召喚")
    assert(s1.players.p1.reserve < reserveBefore, "SD48-X01-e1: 1コスト支払っている")

    const s1No = setupBase()
    s1No.phase = "attack"
    const x01No = createInstance(SD48_X01, s1No.turn, 1)
    s1No.players.p1.field.spirits.push(x01No)
    s1No.players.p1.hand.push(NORMAL_BRAVE)
    assert(handleAction(s1No, "p1", { type: "attack", instanceId: x01No.instanceId }) === null, "SD48-X01 アタック宣言成立（通常ブレイヴのみ）")
    assert(s1No.players.p1.hand.includes(NORMAL_BRAVE), "SD48-X01-e1: 通常ブレイヴは召喚されない")

    // e2：動く場面（創界神のブレイヴを分離して直接合体し回復。Q17050）
    const s2 = setupBase()
    s2.phase = "attack"
    const x01Flash = createInstance(SD48_X01, s2.turn, 1)
    const gw = createInstance(GW_RED, s2.turn, 2)
    const brave = attachBrave(s2, "p1", gw, SAGA_BRAVE)
    s2.players.p1.field.spirits.push(x01Flash)
    s2.players.p1.field.grandwalkers.push(gw)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: x01Flash.instanceId }) === null, "SD48-X01 アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(x01Flash.isRested, "SD48-X01 はアタックで疲労している")
    const errOk = handleAction(s2, "p1", { type: "activateAbility", instanceId: x01Flash.instanceId, effectId: "SD48-X01-e2" })
    assert(errOk === null, `SD48-X01-e2 フラッシュ起動成立（err=${errOk}）`)
    assert((gw.braveRefs ?? []).length === 0, "SD48-X01-e2: 創界神から分離された")
    assert((x01Flash.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "SD48-X01-e2: そのままこのスピリットに合体した")
    assert(!x01Flash.isRested, "SD48-X01-e2: 合体できたので回復した")

    // e2：動かない場面（Q17051 合体条件を満たさないブレイヴ → 分離はするが合体できず回復しない）
    const s2Fail = setupBase()
    s2Fail.phase = "attack"
    const x01Fail = createInstance(SD48_X01, s2Fail.turn, 1) // コスト6 < 10
    const gwFail = createInstance(GW_RED, s2Fail.turn, 2)
    attachBrave(s2Fail, "p1", gwFail, T_HIGH_SAGA)
    s2Fail.players.p1.field.spirits.push(x01Fail)
    s2Fail.players.p1.field.grandwalkers.push(gwFail)
    assert(handleAction(s2Fail, "p1", { type: "attack", instanceId: x01Fail.instanceId }) === null, "SD48-X01 アタック宣言（合体不可）")
    assert(handleAction(s2Fail, "p2", { type: "pass" }) === null, "相手フラッシュパス（合体不可）")
    const errFail = handleAction(s2Fail, "p1", { type: "activateAbility", instanceId: x01Fail.instanceId, effectId: "SD48-X01-e2" })
    assert(errFail === null, `SD48-X01-e2 合体不可でも起動自体は成立（err=${errFail}）`)
    assert((gwFail.braveRefs ?? []).length === 0, "SD48-X01-e2 Q17051: 創界神から分離された")
    assert((x01Fail.braveRefs ?? []).length === 0, "SD48-X01-e2 Q17051: 合体条件を満たさず合体できない")
    assert(x01Fail.isRested, "SD48-X01-e2 Q17051: 合体できなかったので回復しない")

    // e2：メインステップでは起動できない
    const s2Main = setupBase()
    const x01Main = createInstance(SD48_X01, s2Main.turn, 1)
    s2Main.players.p1.field.spirits.push(x01Main)
    assert(handleAction(s2Main, "p1", { type: "activateAbility", instanceId: x01Main.instanceId, effectId: "SD48-X01-e2" }) !== null, "SD48-X01-e2: メインステップでは起動できない")

    // e3：自分のアタックステップのみ、非転神創界神にも赤シンボル+1
    const s3 = setupBase()
    const x01Lv2 = createInstance(SD48_X01, s3.turn, 3) // Lv2
    const gwWithSaga = createInstance(GW_RED, s3.turn, 2) // 非転神＋神話ブレイヴ
    attachBrave(s3, "p1", gwWithSaga, SAGA_BRAVE)
    const gwNoSaga = createInstance(GW_RED, s3.turn, 2) // ブレイヴなし
    const spWithSaga = createInstance(SD48_004, s3.turn, 1)
    attachBrave(s3, "p1", spWithSaga, SAGA_BRAVE)
    s3.players.p1.field.spirits.push(x01Lv2, spWithSaga)
    s3.players.p1.field.grandwalkers.push(gwWithSaga, gwNoSaga)

    // メインステップでは増えない
    s3.phase = "main"
    refreshLevelAsOverrides(s3)
    const mainGwSyms = instanceSymbolMarks(gwWithSaga).filter((c) => c === "red").length
    const mainSpSyms = instanceSymbolMarks(spWithSaga).filter((c) => c === "red").length

    // 自分のアタックステップでは非転神創界神にもスピリットにも赤シンボル+1
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolMarks(gwWithSaga).filter((c) => c === "red").length === mainGwSyms + 1, "SD48-X01-e3: 非転神創界神にも赤シンボル+1")
    assert(instanceSymbolMarks(spWithSaga).filter((c) => c === "red").length === mainSpSyms + 1, "SD48-X01-e3: 神話合体スピリットにも赤シンボル+1")
    assert(instanceSymbolMarks(gwNoSaga).filter((c) => c === "red").length === 0, "SD48-X01-e3: 神話ブレイヴと合体していない創界神には付かない")

    // 相手のアタックステップでは増えない
    s3.turnPlayer = "p2"
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolMarks(gwWithSaga).filter((c) => c === "red").length === mainGwSyms, "SD48-X01-e3: 相手のアタックステップでは付かない")
}

// 4. SD51-X02：合体不可・既合体強制分離（e1・FW1-27・Q17107）・相手効果完全耐性（e2）
{
    const s = setupBase()
    const novaX1 = createInstance(SD51_X01, s.turn, 1) // 「ノヴァX」
    const otherSp = createInstance(SD48_X01, s.turn, 1) // 「ノヴァX」ではない
    attachBrave(s, "p1", novaX1, NORMAL_BRAVE)
    attachBrave(s, "p1", otherSp, NORMAL_BRAVE)
    const darkNovaX = createInstance(SD51_X02, s.turn, 1) // Lv1
    s.players.p1.field.spirits.push(novaX1, otherSp, darkNovaX)
    refreshLevelAsOverrides(s)

    // 既合体の「ノヴァX」は強制分離される（他スピリットはそのまま）
    separateBravesCantCombine(s)
    assert((novaX1.braveRefs ?? []).length === 0, "SD51-X02-e1 FW1-27: 既合体のノヴァXが強制分離された")
    assert((otherSp.braveRefs ?? []).length === 1, "SD51-X02-e1 FW1-27: ノヴァX以外は分離されない")

    // 合体先候補から「ノヴァX」は外れる（Q17107）
    const candIds = braveCombineCandidates(s, "p1", NORMAL_BRAVE)
    assert(!candIds.includes(novaX1.instanceId) && !candIds.includes(darkNovaX.instanceId), "SD51-X02-e1 Q17107: ノヴァXは合体先になれない")

    // 既存 cantCombine（separateExisting なし）では既合体が分離されない
    const sLegacy = setupBase()
    const legacySp = createInstance(SD48_X01, sLegacy.turn, 1)
    attachBrave(sLegacy, "p1", legacySp, NORMAL_BRAVE)
    const plainGrant = createInstance(T_PLAIN_CANT_COMBINE, sLegacy.turn, 1)
    sLegacy.players.p1.field.spirits.push(legacySp, plainGrant)
    refreshLevelAsOverrides(sLegacy)
    separateBravesCantCombine(sLegacy)
    assert((legacySp.braveRefs ?? []).length === 1, "FW1-27: 既存の cantCombine では強制分離が増えない")

    // e2：相手の効果を受けない
    assert(
        isResisted(s, "p1", novaX1, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["yellow"] }) === true,
        "SD51-X02-e2: ノヴァXは相手の効果を受けない",
    )
    assert(
        isResisted(s, "p1", otherSp, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["yellow"] }) === false,
        "SD51-X02-e2: ノヴァX以外は耐性を得ない",
    )
}

// 5. SD51-X02：【滅界放：2】（e3・FW1-26・28・29・Q17108〜Q17112）
{
    // メインステップで起動＋同一ターンにターン1回枝とゲーム1回枝の両方を使う（interactiveTargets: true）
    const s = setupBase(true)
    const novaX = createInstance(SD51_X02, s.turn, 2) // Lv2
    const gwRed = createInstance(GW_RED, s.turn, 1)
    const gwPurple = createInstance(GW_PURPLE, s.turn, 1)
    const oppRested = createInstance(VANILLA_1, s.turn, 1)
    oppRested.isRested = true
    const oppImmuneHost = createInstance(T_PURPLE_IMMUNE_HOST, s.turn, 1) // 紫スピリット耐性持ち（無色ならブレイヴを破壊できる）
    const oppSpBrave = attachBrave(s, "p2", oppImmuneHost, SAGA_BRAVE)
    const oppGw = createInstance(GW_RED, s.turn, 2)
    attachBrave(s, "p2", oppGw, SAGA_BRAVE) // 創界神のブレイヴ（FW1-29）
    s.players.p1.field.spirits.push(novaX)
    s.players.p1.field.grandwalkers.push(gwRed, gwPurple)
    s.players.p2.field.spirits.push(oppRested, oppImmuneHost)
    s.players.p2.field.grandwalkers.push(oppGw)
    refreshLevelAsOverrides(s)

    // メインステップで起動可能（Q17108）
    assert(
        activatableAbilities(s, "p1", novaX).some((e) => e.effectId === "SD51-X02-e3"),
        "SD51-X02-e3 Q17108: メインステップで起動できる",
    )
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: novaX.instanceId, effectId: "SD51-X02-e3" }) === null, "SD51-X02-e3 1回目起動成立")
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, "SD51-X02-e3: 2枝の選択肢が出る")

    // 枝1：ターンに1回、疲労状態の相手スピリット1体を破壊
    const opt1 = s.pendingChoice!.options![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt1 }) === null, "SD51-X02-e3 枝1選択成立")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "SD51-X02-e3: 疲労スピリットを破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppImmuneHost.instanceId), "SD51-X02-e3: 回復スピリットは残る")

    // 同じメインステップでもう1度起動 → 枝2のみ残っているので即解決（Q17111。optional なしなので確認2重出しなし）
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: novaX.instanceId, effectId: "SD51-X02-e3" }) === null, "SD51-X02-e3 2回目起動成立（Q17111）")
    assert(s.pendingChoice?.kind !== "option", "SD51-X02-e3: 枝2選択後に「置きますか？」の二重確認が出ない")
    drainChoice(s)
    assert(novaX.cores === 4, `SD51-X02-e3 FW1-28: 赤1個＋紫1個から計2個移動（実際 ${novaX.cores}）`)
    assert(gwRed.cores === 0 && gwPurple.cores === 0, "SD51-X02-e3 FW1-28: 赤・紫創界神のコアが0")
    assert((oppImmuneHost.braveRefs ?? []).length === 0 && !s.players.p2.field.combinedBraves.some((b) => b.instanceId === oppSpBrave.instanceId), "SD51-X02-e3 Q17110: sequence 内でも無色効果として紫耐性ホストのブレイヴを破壊")
    assert((oppGw.braveRefs ?? []).length === 0, "SD51-X02-e3 FW1-29: 相手の創界神ネクサスのブレイヴも破壊")
    assert(instHasColor(novaX, "purple"), "SD51-X02-e3 Q17110: 解決後は再び紫に戻る")

    // 両枝使い切ったので、同じターンはもう起動できない
    assert(!activatableAbilities(s, "p1", novaX).some((e) => e.effectId === "SD51-X02-e3"), "SD51-X02-e3: 両枝使用後は同ターン起動不可")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: novaX.instanceId, effectId: "SD51-X02-e3" }) !== null, "SD51-X02-e3: サーバーでも拒否")

    // 次の自分のターン：枝1（ターン1回）は復活、枝2（ゲーム1回）は同じ個体では復活しない
    s.turn += 2
    s.phase = "main"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const oppRested2 = createInstance(VANILLA_1, s.turn, 1)
    oppRested2.isRested = true
    s.players.p2.field.spirits.push(oppRested2)
    assert(activatableAbilities(s, "p1", novaX).some((e) => e.effectId === "SD51-X02-e3"), "SD51-X02-e3: 次ターンは枝1が復活")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: novaX.instanceId, effectId: "SD51-X02-e3" }) === null, "SD51-X02-e3 次ターン枝1起動（自動1択）")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested2.instanceId), "SD51-X02-e3: 次ターン枝1で疲労スピリット破壊")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: novaX.instanceId, effectId: "SD51-X02-e3" }) !== null, "SD51-X02-e3: ゲーム1回枝は同個体で復活しない")

    // 別個体の SD51-X02 ならゲーム中1回の枝を発揮できる（Q17109）
    const novaX2 = createInstance(SD51_X02, s.turn, 2)
    const gwRed2 = createInstance(GW_RED, s.turn, 2)
    const oppGw2 = createInstance(GW_RED, s.turn, 2)
    attachBrave(s, "p2", oppGw2, SAGA_BRAVE)
    s.players.p1.field.spirits.push(novaX2)
    s.players.p1.field.grandwalkers.push(gwRed2)
    s.players.p2.field.grandwalkers.push(oppGw2)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: novaX2.instanceId, effectId: "SD51-X02-e3" }) === null, "SD51-X02-e3 別個体起動成立（Q17109）")
    const pc2 = s.pendingChoice
    assert(pc2 !== null && pc2.kind === "option" && pc2.options!.length === 2, "SD51-X02-e3 Q17109: 別個体では両枝が選べる")
    const opt2 = pc2!.options![1]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt2 }) === null, "SD51-X02-e3 Q17109: 別個体で枝2選択")
    drainChoice(s)
    assert((oppGw2.braveRefs ?? []).length === 0, "SD51-X02-e3 Q17109: 別個体でゲーム1回枝のブレイヴ破壊が発揮")

    // コア合計1個（＋白創界神3個）で枝2が選択肢に出ない＋バトルフラッシュ起動（Q17108）＋両方使えないときボタンが出ない
    const sShort = setupBase(true)
    const novaS = createInstance(SD51_X02, sShort.turn, 2)
    const gwRed1 = createInstance(GW_RED, sShort.turn, 1) // 赤1個のみ（合計1個で不足）
    const gwWhite = createInstance(GW_WHITE, sShort.turn, 3) // 白は数えない（FW1-28）
    const oppRestedS = createInstance(VANILLA_1, sShort.turn, 1)
    oppRestedS.isRested = true
    const oppGwS = createInstance(GW_RED, sShort.turn, 2)
    attachBrave(sShort, "p2", oppGwS, SAGA_BRAVE)
    sShort.players.p1.field.spirits.push(novaS)
    sShort.players.p1.field.grandwalkers.push(gwRed1, gwWhite)
    sShort.players.p2.field.spirits.push(oppRestedS)
    sShort.players.p2.field.grandwalkers.push(oppGwS)
    sShort.phase = "attack"
    assert(handleAction(sShort, "p1", { type: "attack", instanceId: novaS.instanceId }) === null, "バトルフラッシュ用アタック成立")
    assert(handleAction(sShort, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    // 枝1が使えるのでボタンは出るが、枝2はコア合計1個なので選択肢に出ず、枝1が即解決する
    assert(activatableAbilities(sShort, "p1", novaS).some((e) => e.effectId === "SD51-X02-e3"), "SD51-X02-e3: 枝1が使える間はボタンが出る")
    assert(handleAction(sShort, "p1", { type: "activateAbility", instanceId: novaS.instanceId, effectId: "SD51-X02-e3" }) === null, "SD51-X02-e3 バトルフラッシュ起動成立（枝1のみ）")
    assert(sShort.pendingChoice === null, "SD51-X02-e3: コア合計1個では枝2が選択肢に出ず枝1が即解決する")
    assert(!sShort.players.p2.field.spirits.some((sp) => sp.instanceId === oppRestedS.instanceId), "SD51-X02-e3: 枝1の疲労スピリット破壊が解決")
    assert(gwRed1.cores === 1 && gwWhite.cores === 3 && novaS.cores === 2, "SD51-X02-e3 FW1-28: コアは動かずゲーム1回も消費しない")
    assert((oppGwS.braveRefs ?? []).length === 1, "SD51-X02-e3: 相手のブレイヴは残る")
    assert(!novaS.usedOncePerGameModes?.includes("SD51-X02-e3-game"), "SD51-X02-e3: ゲーム1回は未消費のまま")
    // 枝1も使用済み・枝2もコア不足 → 両方の選択肢が使えないのでボタンが出ずサーバーでも拒否
    assert(!activatableAbilities(sShort, "p1", novaS).some((e) => e.effectId === "SD51-X02-e3"), "SD51-X02-e3: 両方の選択肢が使えないときボタンが出ない")
    assert(handleAction(sShort, "p1", { type: "activateAbility", instanceId: novaS.instanceId, effectId: "SD51-X02-e3" }) !== null, "SD51-X02-e3: 両方の選択肢が使えないときサーバーでも拒否")

    // 相手にブレイヴが無くても、赤/紫の創界神コア2個を置くことはできる（「置ける。そうしたとき」）
    const sNoBrave = setupBase(true)
    const novaNB = createInstance(SD51_X02, sNoBrave.turn, 2)
    const gwRedNB = createInstance(GW_RED, sNoBrave.turn, 1)
    const gwPurpleNB = createInstance(GW_PURPLE, sNoBrave.turn, 1)
    sNoBrave.players.p1.field.spirits.push(novaNB)
    sNoBrave.players.p1.field.grandwalkers.push(gwRedNB, gwPurpleNB)
    assert(handleAction(sNoBrave, "p1", { type: "activateAbility", instanceId: novaNB.instanceId, effectId: "SD51-X02-e3" }) === null, "SD51-X02-e3 相手ブレイヴなしで起動成立")
    assert(sNoBrave.pendingChoice?.kind === "option" && sNoBrave.pendingChoice.options!.length === 2, "SD51-X02-e3: 相手ブレイヴなしでも枝2が選択肢に出る")
    const opt2NB = sNoBrave.pendingChoice!.options![1]!
    assert(handleAction(sNoBrave, "p1", { type: "resolveChoice", option: opt2NB }) === null, "SD51-X02-e3: 相手ブレイヴなしで枝2選択成立")
    drainChoice(sNoBrave)
    assert(novaNB.cores === 4 && gwRedNB.cores === 0 && gwPurpleNB.cores === 0, "SD51-X02-e3: 相手ブレイヴが無くてもコア2個を置ける")
}

console.log("part2212 OK")
