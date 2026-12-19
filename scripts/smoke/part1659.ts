// smoke パート1659（BS36 u03・F1：シンボルを持たないブレイヴ系フィルタ一式と11枚）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { braveConditionIgnored, hasHeavyArmorAgainst, instanceSymbolCount } from "../../shared/rules"

const C001 = "BS36-001" // ツノウィゼル（赤・コスト2）
const C004 = "BS36-004" // ハフリンガム（赤・コスト5）
const C005 = "BS36-005" // ゴルゴザウルス（赤・コスト5）
const C012 = "BS36-012" // スチームスネーク（紫・コスト2）
const C021 = "BS36-021" // 蜂人バンブル・B（緑・コスト3）
const C024 = "BS36-024" // 蜂人カーペンタ・B（緑・コスト5）
const C029 = "BS36-029" // ビーム・アキャット（白・コスト1）
const C032 = "BS36-032" // アカシックガード（白・コスト4）
const C037 = "BS36-037" // ガトリングポーラー（白・コスト7）
const C040 = "BS36-040" // ウルフボーイ（黄・コスト3）
const C045 = "BS36-045" // 美食の妖精シュゼット（黄・コスト5）

const IMAJIN = "BS36-057" // 火魔神（異魔神ブレイヴ・シンボルなし・コスト4）
const SYMLESS_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（ブレイヴ・シンボルなし・異魔神でない）
const SYM_BRAVE = "BS10-063" // 飛槍獣バリ・スター（ブレイヴ・赤シンボルあり・コスト5）
const ZOUSHOKU_SP = "BS36-044" // 果物人ラ・フラン（黄・【増食】持ち）
const NEXUS = "BS36-066" // No.31 バードハンティング（赤ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C001).name === "ツノウィゼル" && getCard(C001).type === "spirit", "C001")
    assert(getCard(C004).name === "ハフリンガム" && getCard(C004).type === "spirit", "C004")
    assert(getCard(C005).name === "ゴルゴザウルス" && getCard(C005).type === "spirit", "C005")
    assert(getCard(C012).name === "スチームスネーク" && getCard(C012).type === "spirit", "C012")
    assert(getCard(C021).name === "蜂人バンブル・B" && getCard(C021).type === "spirit", "C021")
    assert(getCard(C024).name === "蜂人カーペンタ・B" && getCard(C024).type === "spirit", "C024")
    assert(getCard(C029).name === "ビーム・アキャット" && getCard(C029).type === "spirit", "C029")
    assert(getCard(C032).name === "アカシックガード" && getCard(C032).type === "spirit", "C032")
    assert(getCard(C037).name === "ガトリングポーラー" && getCard(C037).type === "spirit", "C037")
    assert(getCard(C040).name === "ウルフボーイ" && getCard(C040).type === "spirit", "C040")
    assert(getCard(C045).name === "美食の妖精シュゼット" && getCard(C045).type === "spirit", "C045")
    assert(getCard(IMAJIN).symbol.length === 0 && getCard(IMAJIN).family.includes("異魔神"), "IMAJIN はシンボルなし異魔神")
    assert(getCard(SYMLESS_BRAVE).symbol.length === 0 && !getCard(SYMLESS_BRAVE).family.includes("異魔神"), "SYMLESS_BRAVE はシンボルなし非異魔神")
    assert(getCard(SYM_BRAVE).symbol.length === 1, "SYM_BRAVE はシンボルあり")
    assert(getCard(ZOUSHOKU_SP).name === "果物人ラ・フラン", "ZOUSHOKU_SP")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { instanceId: b.instanceId, slot: "single" }]
    refreshLevelAsOverrides(s)
    return b
}

console.log("=== 1. TargetFilter.combinedWithSymbollessBrave: BS36-001 (BP+3000) & BS36-005 (赤シンボル+1) ===")
{
    const s = game("c001_005")
    put(s, "p1", C001, 1)
    put(s, "p1", C005, 1)
    const withImajin = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", withImajin, IMAJIN)
    const withSymBrave = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", withSymBrave, SYM_BRAVE)
    const plain = put(s, "p1", VANILLA, 1)

    // メインステップでは上がらない
    const baseImajinBp = effectiveBp(s, "p1", withImajin)
    const baseSymBp = effectiveBp(s, "p1", withSymBrave)
    const baseImajinSym = instanceSymbolCount(withImajin)
    const baseSymBraveSym = instanceSymbolCount(withSymBrave)

    // 自分のアタックステップへ
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", withImajin) === baseImajinBp + 3000, "BS36-001: シンボルなしブレイヴ合体中のみBP+3000")
    assert(effectiveBp(s, "p1", withSymBrave) === baseSymBp, "BS36-001: シンボルありブレイヴ合体中はBP変化なし")
    assert(effectiveBp(s, "p1", plain) === getCard(VANILLA).levels[0]!.bp, "BS36-001: 非合体はBP変化なし")

    assert(instanceSymbolCount(withImajin) === baseImajinSym + 1, "BS36-005: シンボルなしブレイヴ合体中のみシンボル+1")
    assert(instanceSymbolCount(withSymBrave) === baseSymBraveSym, "BS36-005: シンボルありブレイヴ合体中はシンボル変化なし")
}

console.log("=== 2. exhaustImmunityGrant.filter: BS36-012 ===")
{
    const s = game("c012")
    put(s, "p1", C012, 1)
    const withImajin = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", withImajin, IMAJIN)
    const withSymBrave = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", withSymBrave, SYM_BRAVE)
    const oppSrc = put(s, "p2", VANILLA, 1)

    resolveAction(s, "p2", oppSrc, { type: "exhaust", count: 1, all: true })
    assert(withImajin.isRested === false, "BS36-012: シンボルなしブレイヴ合体中は相手効果で疲労しない")
    assert(withSymBrave.isRested === true, "BS36-012: シンボルありブレイヴ合体中は相手効果で疲労する")
}

console.log("=== 3. keywordGrant + combinedWithSymbollessBrave: BS36-032 ===")
{
    const s = game("c032")
    const self = put(s, "p1", C032, 1)
    const withImajin = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", withImajin, IMAJIN)
    const withSymBrave = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", withSymBrave, SYM_BRAVE)

    assert(hasHeavyArmorAgainst(self, ["purple"], s) && hasHeavyArmorAgainst(self, ["green"], s), "BS36-032: 自身に重装甲紫/緑")
    assert(hasHeavyArmorAgainst(withImajin, ["purple"], s) && hasHeavyArmorAgainst(withImajin, ["green"], s), "BS36-032: シンボルなしブレイヴ合体中に重装甲紫/緑")
    assert(!hasHeavyArmorAgainst(withSymBrave, ["purple"], s), "BS36-032: シンボルありブレイヴ合体中には付与されない")
}

console.log("=== 4. constraintGrant + combinedWithSymbollessBrave: BS36-037 ===")
{
    // 動く：シンボルなしブレイヴ合体中は相手スピリットからブロックされない
    const s1 = game("c037_ok")
    put(s1, "p1", C037, 1)
    const withImajin = put(s1, "p1", VANILLA, 1)
    attachBrave(s1, "p1", withImajin, IMAJIN)
    const blocker1 = put(s1, "p2", VANILLA, 1)
    s1.phase = "attack"
    refreshLevelAsOverrides(s1)
    handleAction(s1, "p1", { type: "attack", instanceId: withImajin.instanceId })
    const err1 = declareBlock(s1, "p2", blocker1.instanceId)
    assert(err1 !== null, "BS36-037: シンボルなしブレイヴ合体中は相手スピリットからブロックされない")

    // 動かない：シンボルありブレイヴ合体中はブロックされる
    const s2 = game("c037_ng")
    put(s2, "p1", C037, 1)
    const withSymBrave = put(s2, "p1", VANILLA, 1)
    attachBrave(s2, "p1", withSymBrave, SYM_BRAVE)
    const blocker2 = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    refreshLevelAsOverrides(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: withSymBrave.instanceId })
    const err2 = declareBlock(s2, "p2", blocker2.instanceId)
    assert(err2 === null, "BS36-037: シンボルありブレイヴ合体中はブロックされる")
}

console.log("=== 5. condition.combinedWithSymbollessBrave (triggered): BS36-021 ===")
{
    // 動く：Lv2・シンボルなしブレイヴ合体でアタック → 相手2体疲労
    const s1 = game("c021_ok")
    const sp1 = put(s1, "p1", C021, 3)
    attachBrave(s1, "p1", sp1, IMAJIN)
    const e1 = put(s1, "p2", VANILLA, 1)
    const e2 = put(s1, "p2", VANILLA, 1)
    s1.phase = "attack"
    refreshLevelAsOverrides(s1)
    handleAction(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(e1.isRested && e2.isRested, "BS36-021: シンボルなしブレイヴ合体時Lv2アタックで相手2体疲労")

    // 動かない：シンボルありブレイヴ合体では疲労しない
    const s2 = game("c021_ng")
    const sp2 = put(s2, "p1", C021, 3)
    attachBrave(s2, "p1", sp2, SYM_BRAVE)
    const f1 = put(s2, "p2", VANILLA, 1)
    const f2 = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    refreshLevelAsOverrides(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(!f1.isRested && !f2.isRested, "BS36-021: シンボルありブレイヴ合体時は疲労しない")
}

console.log("=== 6. condition.combinedWithSymbollessBrave (constraint / AuraCondition): BS36-029 ===")
{
    // 動く：シンボルなしブレイヴ合体時は相手スピリット効果を受けない
    const s1 = game("c029_ok")
    const sp1 = put(s1, "p1", C029, 1)
    attachBrave(s1, "p1", sp1, IMAJIN)
    const opp = put(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === sp1.instanceId), "BS36-029: シンボルなしブレイヴ合体時は相手スピリット効果で破壊されない")

    // 動かない：シンボルありブレイヴ合体時は破壊される
    const s2 = game("c029_ng")
    const sp2 = put(s2, "p1", C029, 1)
    attachBrave(s2, "p1", sp2, SYM_BRAVE)
    const opp2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === sp2.instanceId), "BS36-029: シンボルありブレイヴ合体時は破壊される")
}

console.log("=== 7. CardPick.symbolless (summon + if.last): BS36-004 & BS36-024 ===")
{
    // BS36-004 動く：手札の異魔神を無償召喚し、相手ネクサスを破壊
    const s1 = game("c004_ok")
    s1.players.p1.hand = [C004, IMAJIN]
    s1.players.p2.field.nexuses.push(createInstance(NEXUS, s1.turn, 0))
    refreshLevelAsOverrides(s1)
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.field.spirits.length + s1.players.p1.field.combinedBraves.length >= 2, "BS36-004: 異魔神ブレイヴが無償召喚された")
    assert(s1.players.p2.field.nexuses.length === 0, "BS36-004: シンボルなしブレイヴ召喚で相手ネクサス破壊")

    // BS36-004 動かない（対話ありで断る）：召喚を断れば相手ネクサスは破壊されない
    const s2 = game("c004_decline", true)
    s2.players.p1.hand = [C004, IMAJIN]
    s2.players.p2.field.nexuses.push(createInstance(NEXUS, s2.turn, 0))
    refreshLevelAsOverrides(s2)
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    // 置くコア選択があれば1個で進める
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.includes("1")) {
        handleAction(s2, "p1", { type: "resolveChoice", option: "1" })
    }
    assert(s2.pendingChoice !== null, "BS36-004: 対話ありで召喚時効果の確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p2.field.nexuses.length === 1, "BS36-004: 召喚を断った場合は相手ネクサスを破壊しない")

    // BS36-024 動く：手札のシンボルなし異魔神を無償召喚し、相手2体を疲労
    const s3 = game("c024_ok")
    s3.players.p1.hand = [C024, IMAJIN]
    const t1 = put(s3, "p2", VANILLA, 1)
    const t2 = put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(t1.isRested && t2.isRested, "BS36-024: 異魔神（シンボルなし）召喚で相手2体疲労")

    // BS36-024 動かない：シンボルありブレイヴのみ → 召喚できず疲労しない
    const s4 = game("c024_sym")
    s4.players.p1.hand = [C024, SYM_BRAVE]
    const u1 = put(s4, "p2", VANILLA, 1)
    handleAction(s4, "p1", { type: "summon", handIndex: 0 })
    assert(s4.players.p1.hand.includes(SYM_BRAVE) && !u1.isRested, "BS36-024: シンボルありブレイヴは選べず疲労しない")

    // BS36-024 動かない（異魔神以外）：シンボルなし通常ブレイヴ召喚 → 召喚はできるが異魔神でないので疲労しない
    const s5 = game("c024_non_imajin")
    s5.players.p1.hand = [C024, SYMLESS_BRAVE]
    const v1 = put(s5, "p2", VANILLA, 1)
    handleAction(s5, "p1", { type: "summon", handIndex: 0 })
    assert(!s5.players.p1.hand.includes(SYMLESS_BRAVE) && !v1.isRested, "BS36-024: 異魔神以外のシンボルなしブレイヴでは疲労しない")
}

console.log("=== 8. freeSummonFromHandOnOwnSummoned.bravePick: BS36-040 ===")
{
    // 動く：シンボルなしブレイヴ召喚で手札の2枚とも無償召喚（Q5912）
    const s1 = game("c040_ok")
    s1.players.p1.hand = [IMAJIN, C040, C040]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    const wolves = s1.players.p1.field.spirits.filter((x) => x.cardId === C040)
    assert(wolves.length === 2, `BS36-040: シンボルなしブレイヴ召喚で手札の2枚とも無償召喚 (actual=${wolves.length})`)

    // 動かない：シンボルありブレイヴ召喚では召喚できない
    const s2 = game("c040_ng")
    s2.players.p1.hand = [SYM_BRAVE, C040]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.field.spirits.filter((x) => x.cardId === C040).length === 0, "BS36-040: シンボルありブレイヴ召喚では無償召喚できない")
}

console.log("=== 9. CardPick.symbolless (burst) & TargetFilter.symbolless (anyBraveSummoned): BS36-045 ===")
{
    // BS36-045-e1 バースト：5枚オープン → シンボルなしブレイヴのみ手札へ、シンボルあり等は破棄 → 自身を無償召喚
    const s1 = game("c045_burst")
    placeBurst(s1, "p1", C045)
    s1.players.p1.deck = [VANILLA, IMAJIN, SYM_BRAVE, SYMLESS_BRAVE, VANILLA, VANILLA]
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    const atk = put(s1, "p2", VANILLA, 1)
    handleAction(s1, "p2", { type: "attack", instanceId: atk.instanceId })
    takeLifeAndResolve(s1, "p1")
    assert(s1.players.p1.hand.includes(IMAJIN) && s1.players.p1.hand.includes(SYMLESS_BRAVE), "BS36-045-e1: シンボルなしブレイヴ2枚が手札に加わる")
    assert(!s1.players.p1.hand.includes(SYM_BRAVE) && s1.players.p1.trashCards.includes(SYM_BRAVE), "BS36-045-e1: シンボルありブレイヴは破棄される")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === C045), "BS36-045-e1: バーストから自身を無償召喚する")

    // BS36-045-e2 Lv2：シンボルなしブレイヴ召喚で【増食】を発揮
    const s2 = game("c045_fe_ok")
    put(s2, "p1", C045, 2) // Lv2
    put(s2, "p1", ZOUSHOKU_SP, 1)
    s2.players.p1.hand = [IMAJIN]
    const deckBefore = s2.players.p1.deck.length
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.deck.length < deckBefore, "BS36-045-e2: シンボルなしブレイヴ召喚で【増食】が発揮しデッキがオープンされた")

    // BS36-045-e2 動かない：シンボルありブレイヴ召喚では発揮しない
    const s3 = game("c045_fe_ng")
    put(s3, "p1", C045, 2)
    put(s3, "p1", ZOUSHOKU_SP, 1)
    s3.players.p1.hand = [SYM_BRAVE]
    const deckBefore3 = s3.players.p1.deck.length
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(s3.players.p1.deck.length === deckBefore3, "BS36-045-e2: シンボルありブレイヴ召喚では【増食】は発揮しない")
}

console.log("=== 10. ignoreBraveCondition.braveSymbolless (F1: 次PR BS36-028用) ===")
{
    const s = game("ignore_brave_sym")
    const host = put(s, "p1", C001, 1)
    // テスト用の仮想制約付与ではなく、CardData を変えずに braveConditionIgnored の判定を検証
    const cardData = getCard(C001)
    const origEffects = cardData.effects
    cardData.effects = [
        ...origEffects,
        { id: "test-ignore-sym", kind: "constraint", levels: [1, 2], constraint: { type: "ignoreBraveCondition", braveSymbolless: true } },
    ]
    try {
        assert(braveConditionIgnored(s, "p1", host, IMAJIN) === true, "braveSymbolless: シンボルなしブレイヴの合体条件を無視できる")
        assert(braveConditionIgnored(s, "p1", host, SYM_BRAVE) === false, "braveSymbolless: シンボルありブレイヴの合体条件は無視できない")
    } finally {
        cardData.effects = origEffects
    }
}

console.log("すべてのチェックに合格しました 🎉（part1659）")
