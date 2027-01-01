// smoke パート2166（SD53 u08：F5054-13【武力介入】・F5054-15 SD53-004・【トランザム】・SD53-001/002/003/004/X01。
// 裁定：Q1235〜Q1239・Q1240〜Q1245・Q17168〜Q17180・Q17192〜Q17196）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { returnSpiritToExcluded } from "../../server/src/logic/bounce"
import { setCardLookup } from "../../shared/cardDb"
import { effectiveCost } from "../../shared/cost"
import { flashSummonOwnCost } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"

setCardLookup(getCard)

const KYRIOS = "SD53-001" // ガンダムキュリオス（青・コスト3・軽減1・武力介入4(2)）
const VIRTUE = "SD53-002" // ガンダムヴァーチェ（青・コスト3・軽減2・武力介入4(3)）
const DYNAMES = "SD53-003" // ガンダムデュナメス（青・コスト3・軽減2・武力介入4(3)）
const NADLEEH = "SD53-004" // ガンダムナドレ（青・コスト3・軽減2）
const EXIA = "SD53-X01" // ガンダムエクシア（青・コスト3・軽減2・武力介入4(3)）

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・非CB）
const BLUE_NEXUS = "SD02-013" // 転召の祭壇（青ネクサス・相手コスト3以下非転召スピリット召喚時+1余分）
const GRAVITY = "BS08-062" // 超時空重力炉（コスト3以下スピリット軽減不可）
const NO_FREE = "BS41-069" // noFreeSummonByEffect
const COST4_SPIRIT = "BSC22-039" // 怪人ディオネマン（紫・コスト4・非CB）
const BRAVE4 = "BS10-062" // コスト4以上のブレイヴ（合体してコスト合計7にする）

const TR_KYRIOS = "TEST-SD53-TR-KYRIOS"
const TR_VIRTUE = "TEST-SD53-TR-VIRTUE"
const TR_DYNAMES = "TEST-SD53-TR-DYNAMES"
const TR_EXIA = "TEST-SD53-TR-EXIA"
const TR_OTHER = "TEST-SD53-TR-OTHER"
const BLUE_VANILLA = "TEST-SD53-BLUE-SYM"
const BLUE_NEXUS_PLAIN = "TEST-SD53-BLUE-NEX"

function registerTestCards(): void {
    const base = getCard(RED1)
    const nexusBase = getCard(BLUE_NEXUS)
    const mkSpirit = (cardId: string, name: string, cost: number, bp = 5000) => ({
        ...base,
        cardId,
        name,
        colors: ["blue" as const],
        cost,
        reduction: ["blue" as const, "blue" as const],
        family: ["MS", "CB"],
        symbol: ["blue" as const],
        levels: [
            { level: 1, cores: 1, bp },
            { level: 2, cores: 3, bp: bp + 3000 },
        ],
        effects: [],
    })
    CARD_DB.set(TR_KYRIOS, mkSpirit(TR_KYRIOS, "ガンダムキュリオス［トランザム］", 6))
    CARD_DB.set(TR_VIRTUE, mkSpirit(TR_VIRTUE, "ガンダムヴァーチェ［トランザム］", 6))
    CARD_DB.set(TR_DYNAMES, mkSpirit(TR_DYNAMES, "ガンダムデュナメス［トランザム］", 6))
    CARD_DB.set(TR_EXIA, mkSpirit(TR_EXIA, "ガンダムエクシア［トランザム］", 7, 6000))
    CARD_DB.set(TR_OTHER, mkSpirit(TR_OTHER, "別名トランザム対象外", 6))
    CARD_DB.set(BLUE_VANILLA, {
        ...mkSpirit(BLUE_VANILLA, "テスト青シンボル", 2, 2000),
        family: ["闘神"],
    })
    CARD_DB.set(BLUE_NEXUS_PLAIN, {
        ...nexusBase,
        cardId: BLUE_NEXUS_PLAIN,
        name: "テスト青ネクサス",
        effects: [],
    })
}

function unregisterTestCards(): void {
    for (const id of [TR_KYRIOS, TR_VIRTUE, TR_DYNAMES, TR_EXIA, TR_OTHER, BLUE_VANILLA, BLUE_NEXUS_PLAIN]) {
        CARD_DB.delete(id)
    }
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].trashCards = []
        s.players[pid].trashCores = 0
        s.players[pid].deck = Array.from({ length: 20 }, () => RED1)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function startOpponentAttackFlash(s: GameState, attackerPid: PlayerId = "p1"): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const atk = putSpirit(s, attackerPid, RED1, 1)
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `アタック宣言が通る（${err}）`)
    assert(s.isFlashTiming === true, "フラッシュタイミングに入る")
}

function drain(s: GameState, prefer?: (options: string[], prompt: string, optional: boolean) => string | null | undefined): string[] {
    const prompts: string[] = []
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        prompts.push(pc.prompt)
        const options = pc.options ?? []
        const pick = prefer?.(options, pc.prompt, pc.optional)
        if (pick === null) {
            const err = handleAction(s, pc.pid, { type: "resolveChoice" })
            assert(err === null, `選択を断れる（${pc.prompt} / ${err}）`)
            continue
        }
        const option = pick ?? options[0]
        const err = handleAction(s, pc.pid, {
            type: "resolveChoice",
            ...(option !== undefined ? { option } : {}),
            ...(pc.candidates.length > 0 ? { instanceId: pc.candidates[0] } : {}),
            ...(pc.cardIndices !== undefined && pc.cardIndices.length > 0 ? { cardIndex: pc.cardIndices[0] } : {}),
        })
        assert(err === null, `選択に答えられる（${pc.prompt} / ${err}）`)
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return prompts
}

registerTestCards()
try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        for (const [id, name] of [
            [KYRIOS, "ガンダムキュリオス"],
            [VIRTUE, "ガンダムヴァーチェ"],
            [DYNAMES, "ガンダムデュナメス"],
            [NADLEEH, "ガンダムナドレ"],
            [EXIA, "ガンダムエクシア"],
        ] as const) {
            const c = getCard(id)
            assert(c.name === name && c.type === "spirit" && c.cost === 3 && c.colors.includes("blue"), `${id} は ${name}`)
        }
        assert(getCard(GRAVITY).name === "超時空重力炉", "BS08-062 は超時空重力炉")
        assert(getCard(BLUE_NEXUS).name === "転召の祭壇", "SD02-013 は転召の祭壇")
        assert(getCard(COST4_SPIRIT).cost === 4 && !getCard(COST4_SPIRIT).family.includes("CB"), "COST4_SPIRIT はコスト4非CB")
        assert(getCard(BRAVE4).type === "brave" && getCard(BRAVE4).cost >= 2, "BRAVE4 はブレイヴ")
    }

    console.log("=== 1. 【武力介入】コスト計算・画面共有・通常召喚との違い（F5054-13・Q1235〜Q1239） ===")
    {
        // 1a: 相手アタックステップのフラッシュ：4(2) と 4(3) の軽減上限と、通常メインステップ召喚との違い
        const s = game("p2166-bk-cost")
        s.players.p2.hand = [KYRIOS, VIRTUE, DYNAMES, EXIA]
        // 通常メインステップでは印刷コスト 3(1) / 3(2)
        s.turnPlayer = "p2"
        s.phase = "main"
        assert(flashSummonOwnCost(s, "p2", KYRIOS) === undefined, "メインステップでは ownCost にならない")
        assert(effectiveCost(s, "p2", getCard(KYRIOS), true) === 3, "メイン: キュリオス 0シンボル=3")
        putSpirit(s, "p2", BLUE_VANILLA, 1)
        putSpirit(s, "p2", BLUE_VANILLA, 1)
        putSpirit(s, "p2", BLUE_VANILLA, 1)
        assert(effectiveCost(s, "p2", getCard(KYRIOS), true) === 2, "メイン: キュリオス 3シンボルでも印刷軽減1で2")
        assert(effectiveCost(s, "p2", getCard(VIRTUE), true) === 1, "メイン: ヴァーチェ 3シンボルでも印刷軽減2で1")

        // 相手アタックステップのフラッシュへ移る（p1 がアタック、p2 が防御側）
        const s2 = game("p2166-bk-flash")
        s2.players.p2.hand = [KYRIOS, VIRTUE, DYNAMES, EXIA]
        startOpponentAttackFlash(s2, "p1")
        // 0シンボル：4
        assert(flashSummonOwnCost(s2, "p2", KYRIOS)?.total === 4, "フラッシュ: キュリオス ownCost.total=4")
        assert(flashSummonOwnCost(s2, "p2", KYRIOS)?.reduction.length === 2, "フラッシュ: キュリオス ownCost.reduction=2")
        assert(flashSummonOwnCost(s2, "p2", VIRTUE)?.reduction.length === 3, "フラッシュ: ヴァーチェ ownCost.reduction=3")
        assert(effectiveCost(s2, "p2", getCard(KYRIOS), true) === 4, "武力介入0シンボル: キュリオス=4")
        assert(effectiveCost(s2, "p2", getCard(VIRTUE), true) === 4, "武力介入0シンボル: ヴァーチェ=4")
        // 1シンボル：3
        putSpirit(s2, "p2", BLUE_VANILLA, 1)
        assert(effectiveCost(s2, "p2", getCard(KYRIOS), true) === 3, "武力介入1シンボル: キュリオス=3")
        assert(effectiveCost(s2, "p2", getCard(VIRTUE), true) === 3, "武力介入1シンボル: ヴァーチェ=3")
        // 2シンボル：2
        putSpirit(s2, "p2", BLUE_VANILLA, 1)
        assert(effectiveCost(s2, "p2", getCard(KYRIOS), true) === 2, "武力介入2シンボル: キュリオス=2")
        assert(effectiveCost(s2, "p2", getCard(VIRTUE), true) === 2, "武力介入2シンボル: ヴァーチェ=2")
        // 3シンボル：キュリオスは2止まり、ヴァーチェ/デュナメス/エクシアは1
        putSpirit(s2, "p2", BLUE_VANILLA, 1)
        assert(effectiveCost(s2, "p2", getCard(KYRIOS), true) === 2, "武力介入3シンボル: キュリオス=2（軽減2まで）")
        assert(effectiveCost(s2, "p2", getCard(VIRTUE), true) === 1, "武力介入3シンボル: ヴァーチェ=1（軽減3）")
        assert(effectiveCost(s2, "p2", getCard(DYNAMES), true) === 1, "武力介入3シンボル: デュナメス=1（軽減3）")
        assert(effectiveCost(s2, "p2", getCard(EXIA), true) === 1, "武力介入3シンボル: エクシア=1（軽減3）")

        // 画面のボタン候補（handUsageOptions）も同じコストを返す
        const optsK = handUsageOptions(s2, "p2", 0)
        assert(optsK.some((o) => o.kind === "summon" && o.cost === 2 && o.usable && o.mode?.kind === "flashSummon" && o.mode.effectId === "SD53-001-e1"), "UI候補: キュリオス 2コスト召喚可")
        const optsV = handUsageOptions(s2, "p2", 1)
        assert(optsV.some((o) => o.kind === "summon" && o.cost === 1 && o.usable && o.mode?.kind === "flashSummon" && o.mode.effectId === "SD53-002-e1"), "UI候補: ヴァーチェ 1コスト召喚可")

        // 実際の召喚：フィールドコア払い＋Lv2召喚（4コア置き）ができる
        s2.players.p2.reserve = 2
        const symSp = s2.players.p2.field.spirits[0]!
        symSp.cores = 5
        const beforeTrash = s2.players.p2.trashCores
        const err = handleAction(s2, "p2", {
            type: "summon",
            handIndex: 0,
            cores: 4,
            paySources: [{ instanceId: symSp.instanceId, count: 4 }],
            mode: { kind: "flashSummon", effectId: "SD53-001-e1" },
        })
        assert(err === null, `武力介入でフィールドからも払ってLv2召喚できる（${err}）`)
        assert(s2.players.p2.trashCores === beforeTrash + 2, "キュリオス武力介入コスト2が支払われた")
        const ky = s2.players.p2.field.spirits.find((i) => i.cardId === KYRIOS)
        assert(ky !== undefined && ky.cores >= 4, "キュリオスがLv2で召喚された（召喚時+1コア込み）")

        for (const id of [VIRTUE, DYNAMES, EXIA]) {
            const sEach = game(`p2166-bk-${id}`)
            sEach.players.p2.hand = [id]
            startOpponentAttackFlash(sEach, "p1")
            sEach.players.p2.reserve = 5
            const errEach = handleAction(sEach, "p2", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: `${id}-e1` } })
            assert(errEach === null && sEach.players.p2.trashCores === 4, `${id}: 軽減できるシンボルが無ければ4コストで【武力介入】できる（${errEach}）`)
        }

        // 自分のアタックステップのフラッシュでは【武力介入】できない
        const sOwn = game("p2166-bk-own")
        sOwn.players.p1.hand = [KYRIOS]
        startOpponentAttackFlash(sOwn, "p1")
        assert(flashSummonOwnCost(sOwn, "p1", KYRIOS) === undefined, "自分アタックステップでは武力介入不可")
        assert(!handUsageOptions(sOwn, "p1", 0).some((o) => o.kind === "summon" && o.usable), "UI候補も自分アタックステップは召喚不可")

        // コア不足のときは召喚できない（Q1238 のトラッシュ送りは起きない）
        const sLow = game("p2166-bk-low")
        sLow.players.p2.hand = [KYRIOS]
        sLow.players.p2.reserve = 4 // コスト4＋維持1＝5必要なので不足
        startOpponentAttackFlash(sLow, "p1")
        assert(!handUsageOptions(sLow, "p2", 0).some((o) => o.kind === "summon" && o.usable), "コア不足ならUI候補も不可")
        const errLow = handleAction(sLow, "p2", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: "SD53-001-e1" } })
        assert(errLow !== null, "コア不足の武力介入は拒否される")
        assert(sLow.players.p2.hand.includes(KYRIOS) && !sLow.players.p2.trashCards.includes(KYRIOS), "手札に残りトラッシュに行かない")
    }

    console.log("=== 2. 【武力介入】Q1236（手札コスト/軽減変更を受けない）・Q1239（BS08-062）・Q1237（無償召喚不可貫通）・余分コスト ===")
    {
        // Q1236: 手札コスト+3・手札軽減消去が掛かっていても武力介入は 4(2) / 4(3) のまま
        const s = game("p2166-q1236")
        s.players.p2.hand = [KYRIOS, VIRTUE]
        putSpirit(s, "p2", BLUE_VANILLA, 1)
        putSpirit(s, "p2", BLUE_VANILLA, 1)
        putSpirit(s, "p2", BLUE_VANILLA, 1)
        s.timedEffects.push({
            ownerPid: "p1",
            target: { kind: "player", pid: "p2" },
            until: "turn",
            content: [
                { type: "playerRule", rule: { type: "handCostDeltaForPid", amount: 3, cardType: "spirit" } },
                { type: "playerRule", rule: { type: "handReductionVoidForPid", cardType: "spirit" } },
            ],
            sourceCardId: RED1,
        })
        startOpponentAttackFlash(s, "p1")
        assert(effectiveCost(s, "p2", getCard(KYRIOS), true) === 2, "Q1236: 手札コスト+3・軽減消去下でもキュリオス=2")
        assert(effectiveCost(s, "p2", getCard(VIRTUE), true) === 1, "Q1236: 手札コスト+3・軽減消去下でもヴァーチェ=1")

        // Q1239: BS08-062（コスト3以下軽減不可）は本来のコスト3を見て掛かる → 4コスト
        const sGrav = game("p2166-q1239")
        sGrav.players.p2.hand = [KYRIOS]
        putSpirit(sGrav, "p2", BLUE_VANILLA, 1)
        putSpirit(sGrav, "p2", BLUE_VANILLA, 1)
        putNexus(sGrav, "p1", GRAVITY, 0)
        startOpponentAttackFlash(sGrav, "p1")
        assert(effectiveCost(sGrav, "p2", getCard(KYRIOS), true) === 4, "Q1239: 超時空重力炉下では本来コスト3のため軽減できず4")

        // Q1237: noFreeSummonByEffect 下でも武力介入は召喚できる
        const sNoFree = game("p2166-q1237")
        sNoFree.players.p2.hand = [VIRTUE]
        putSpirit(sNoFree, "p2", BLUE_VANILLA, 1)
        putSpirit(sNoFree, "p2", BLUE_VANILLA, 1)
        putSpirit(sNoFree, "p2", BLUE_VANILLA, 1)
        putSpirit(sNoFree, "p1", NO_FREE, 1)
        startOpponentAttackFlash(sNoFree, "p1")
        const errNF = handleAction(sNoFree, "p2", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: "SD53-002-e1" } })
        assert(errNF === null, `Q1237: noFreeSummonByEffect 下でも武力介入できる（${errNF}）`)
        assert(sNoFree.players.p2.field.spirits.some((i) => i.cardId === VIRTUE), "ヴァーチェが召喚された")

        // 余分コスト（SD02-013 転召の祭壇：相手がコスト3以下非転召スピリット召喚時+1）が加算される
        const sSur = game("p2166-surcharge")
        sSur.players.p2.hand = [VIRTUE]
        putSpirit(sSur, "p2", BLUE_VANILLA, 1)
        putSpirit(sSur, "p2", BLUE_VANILLA, 1)
        putSpirit(sSur, "p2", BLUE_VANILLA, 1)
        putNexus(sSur, "p1", BLUE_NEXUS, 0)
        startOpponentAttackFlash(sSur, "p1")
        assert(effectiveCost(sSur, "p2", getCard(VIRTUE), true) === 2, "余分コスト+1が加算され 1+1=2 になる")
    }

    console.log("=== 3. SD53-001 ガンダムキュリオス（召喚/アタック時コア+1・【トランザム】Q1242） ===")
    {
        // 3a: 「召喚/アタック時、ターンに1回」は召喚時とアタック時で合わせて1回。別のキュリオスは別に数える（Q17170）
        const s = game("p2166-001-core")
        s.players.p1.hand = [KYRIOS]
        const errSum = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(errSum === null, `キュリオス召喚（${errSum}）`)
        const ky = s.players.p1.field.spirits.find((i) => i.cardId === KYRIOS)!
        assert(ky.cores === 2, "SD53-001-e2a: 召喚時ボイドから+1コアで2個")

        s.phase = "attack"
        const errAtk1 = handleAction(s, "p1", { type: "attack", instanceId: ky.instanceId })
        assert(errAtk1 === null, `キュリオス1回目アタック（${errAtk1}）`)
        assert(ky.cores === 2, "SD53-001: 召喚時に使ったターンは、アタックしても増えない")
        // バトルを終わらせて、次の自分のターンのアタックでは増える
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        ky.isRested = false
        s.turn += 2
        const errAtk2 = handleAction(s, "p1", { type: "attack", instanceId: ky.instanceId })
        assert(errAtk2 === null, `キュリオス2回目アタック（${errAtk2}）`)
        assert(ky.cores === 3, "SD53-001-e2b: 次の自分のターンのアタックでは+1コアで3個")
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        const ky2 = putSpirit(s, "p1", KYRIOS, 1)
        assert(handleAction(s, "p1", { type: "attack", instanceId: ky2.instanceId }) === null, "2体目のキュリオスがアタック")
        assert(ky2.cores === 2, "Q17170: 2体目は自分の1回を使える")

        // 3b: 【トランザム】Q1242：リザーブ0・場のキュリオスの1コアだけを使い切って［トランザム］を召喚できる
        const sTr = game("p2166-001-tr", true)
        sTr.phase = "attack"
        sTr.players.p1.reserve = 0
        sTr.players.p1.trashCards = [TR_KYRIOS]
        const kyTr = putSpirit(sTr, "p1", KYRIOS, 1)
        handleAction(sTr, "p1", { type: "attack", instanceId: kyTr.instanceId })
        drain(sTr, (opts) => opts.find((o) => o.includes("発動") || o.includes("発揮") || o.includes("召喚") || o.includes("はい")) ?? opts[0])
        assert(sTr.players.p1.hand.includes(KYRIOS), "Q1242: キュリオスが手札に戻った")
        assert(sTr.players.p1.field.spirits.some((i) => i.cardId === TR_KYRIOS), "Q1242: 戻ったコアを使ってキュリオス［トランザム］が召喚された")

        // 3c: 【トランザム】任意辞退 & 対象外カードのみ（負例）
        const sDec = game("p2166-001-dec", true)
        sDec.phase = "attack"
        sDec.players.p1.trashCards = [TR_KYRIOS]
        const kyDec = putSpirit(sDec, "p1", KYRIOS, 1)
        handleAction(sDec, "p1", { type: "attack", instanceId: kyDec.instanceId })
        drain(sDec, (_opts, _p, optional) => (optional ? null : undefined))
        assert(sDec.players.p1.field.spirits.some((i) => i.cardId === KYRIOS), "トランザム任意辞退で場に残る")
        assert(sDec.players.p1.trashCards.includes(TR_KYRIOS), "トランザム任意辞退でトラッシュから動かない")

        const sNeg = game("p2166-001-neg", true)
        sNeg.phase = "attack"
        sNeg.players.p1.trashCards = [TR_OTHER]
        const kyNeg = putSpirit(sNeg, "p1", KYRIOS, 1)
        handleAction(sNeg, "p1", { type: "attack", instanceId: kyNeg.instanceId })
        drain(sNeg)
        assert(!sNeg.players.p1.field.spirits.some((i) => i.cardId === TR_OTHER), "別名カードはトランザムで召喚できない")
    }

    console.log("=== 4. SD53-002 ガンダムヴァーチェ（CB破壊耐性・アタック/ブロック時【トランザム】） ===")
    {
        // 4a: 相手効果破壊で CB スピリット（自身含む・Q17173）が疲労残存。非CBは残らない
        const s = game("p2166-002-revive", true)
        const v = putSpirit(s, "p1", VIRTUE, 1)
        const nonCb = putSpirit(s, "p1", RED1, 1)
        const opp = putSpirit(s, "p2", RED1, 1)
        resolveAction(s, "p2", opp, { type: "destroy", all: true })
        drain(s, (opts) => opts.find((o) => o.includes("復活") || o.includes("残") || o.includes("はい")) ?? opts[0])
        assert(s.players.p1.field.spirits.some((i) => i.instanceId === v.instanceId && i.isRested), "SD53-002-e2: CBのヴァーチェ自身が疲労状態で残る")
        assert(!s.players.p1.field.spirits.some((i) => i.instanceId === nonCb.instanceId), "SD53-002-e2 負例: 非CBスピリットは残らない")

        // 4b: 任意辞退
        const sDec = game("p2166-002-revive-dec", true)
        putSpirit(sDec, "p1", VIRTUE, 1)
        const oppDec = putSpirit(sDec, "p2", RED1, 1)
        resolveAction(sDec, "p2", oppDec, { type: "destroy", count: 1 })
        drain(sDec, (_opts, _p, optional) => (optional ? null : undefined))
        assert(sDec.players.p1.field.spirits.length === 0, "SD53-002-e2: 任意辞退で破壊される")

        // 4c: ブロック時【トランザム】（SD53-002-e3b）
        const sBlk = game("p2166-002-block-tr", true)
        sBlk.players.p2.trashCards = [TR_VIRTUE]
        const vBlk = putSpirit(sBlk, "p2", VIRTUE, 1)
        startOpponentAttackFlash(sBlk, "p1")
        handleAction(sBlk, "p2", { type: "pass" })
        handleAction(sBlk, "p1", { type: "pass" })
        const errBlk = handleAction(sBlk, "p2", { type: "block", instanceId: vBlk.instanceId })
        assert(errBlk === null, `ヴァーチェでブロック（${errBlk}）`)
        drain(sBlk, (opts) => opts.find((o) => o.includes("発動") || o.includes("発揮") || o.includes("はい")) ?? opts[0])
        assert(sBlk.players.p2.hand.includes(VIRTUE), "SD53-002-e3b: ブロック時トランザムで手札に戻った")
        assert(sBlk.players.p2.field.spirits.some((i) => i.cardId === TR_VIRTUE), "SD53-002-e3b: ブロック時トランザムでヴァーチェ［トランザム］召喚")

        // 4d: アタック時【トランザム】（SD53-002-e3a）
        const sAtk = game("p2166-002-atk-tr", true)
        sAtk.phase = "attack"
        sAtk.players.p1.trashCards = [TR_VIRTUE]
        const vAtk = putSpirit(sAtk, "p1", VIRTUE, 1)
        handleAction(sAtk, "p1", { type: "attack", instanceId: vAtk.instanceId })
        drain(sAtk, (opts) => opts.find((o) => o.includes("発動") || o.includes("発揮") || o.includes("はい")) ?? opts[0])
        assert(sAtk.players.p1.field.spirits.some((i) => i.cardId === TR_VIRTUE), "SD53-002-e3a: アタック時トランザムでヴァーチェ［トランザム］召喚")
    }

    console.log("=== 5. SD53-003 ガンダムデュナメス（ブレイヴ無視コスト3以下破壊・【トランザム】） ===")
    {
        // 5a: 召喚時：合体して合計コスト7以上のコスト3スピリットを破壊できる。コスト4は破壊不可
        const s = game("p2166-003-des")
        const host3 = putSpirit(s, "p2", KYRIOS, 2)
        const br = createInstance(BRAVE4, 1, 0)
        br.braveCombined = true
        s.players.p2.field.combinedBraves.push(br)
        host3.braveRefs = [{ slot: "single", instanceId: br.instanceId }]
        refreshLevelAsOverrides(s)
        const sp4 = putSpirit(s, "p2", COST4_SPIRIT, 1)
        s.players.p1.hand = [DYNAMES]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(err === null, `デュナメス召喚（${err}）`)
        assert(!s.players.p2.field.spirits.some((i) => i.instanceId === host3.instanceId), "SD53-003-e2a: ブレイヴのコストを無視してコスト3を破壊")
        assert(s.players.p2.field.spirits.some((i) => i.instanceId === sp4.instanceId), "SD53-003-e2a 負例: コスト4は破壊されない")

        // 5b: アタック時破壊＋アタック時【トランザム】
        const sAtk = game("p2166-003-atk", true)
        sAtk.phase = "attack"
        sAtk.players.p1.trashCards = [TR_DYNAMES]
        const dyn = putSpirit(sAtk, "p1", DYNAMES, 1)
        const target3 = putSpirit(sAtk, "p2", RED1, 1)
        handleAction(sAtk, "p1", { type: "attack", instanceId: dyn.instanceId })
        drain(sAtk, (opts) => opts.find((o) => o.includes("発動") || o.includes("発揮") || o.includes("はい")) ?? opts[0])
        assert(!sAtk.players.p2.field.spirits.some((i) => i.instanceId === target3.instanceId), "SD53-003-e2b: アタック時コスト3以下破壊")
        assert(sAtk.players.p1.field.spirits.some((i) => i.cardId === TR_DYNAMES), "SD53-003-e3: アタック時トランザムでデュナメス［トランザム］召喚")
    }

    console.log("=== 6. SD53-004 ガンダムナドレ（F5054-15 全離れ方・手札/トラッシュ・ターン1回同名・召喚時CB3体回復） ===")
    {
        const testLeave = (label: string, zone: "hand" | "trash", triggerLeave: (s: GameState, vId: string) => void) => {
            const s = game(`p2166-004-${label}`, true)
            if (zone === "hand") s.players.p1.hand = [NADLEEH]
            else s.players.p1.trashCards = [NADLEEH]
            const v = putSpirit(s, "p1", VIRTUE, 1)
            triggerLeave(s, v.instanceId)
            drain(s, (opts, prompt) => {
                if (prompt.includes("復活")) return null
                return opts.find((o) => o.includes("召喚") || o.includes("はい")) ?? opts[0]
            })
            assert(s.players.p1.field.spirits.some((i) => i.cardId === NADLEEH), `SD53-004-e1(${label}/${zone}): ナドレが無償召喚された`)
        }

        // 手札から：効果破壊・消滅・手札戻し・手元戻し・デッキ下戻し・除外
        testLeave("destroy-effect", "hand", (s) => {
            const opp = putSpirit(s, "p2", RED1, 1)
            resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        })
        testLeave("vanish", "hand", (s) => {
            const opp = putSpirit(s, "p2", RED1, 1)
            resolveAction(s, "p2", opp, { type: "removeCores", from: ["spirit"], to: "reserve", count: 1, target: "one" })
        })
        testLeave("to-hand", "hand", (s) => resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" }))
        testLeave("to-tegamoto", "hand", (s) => resolveAction(s, "p2", null, { type: "return", count: 1, to: "tegamoto" }))
        testLeave("to-deckBottom", "hand", (s) => resolveAction(s, "p2", null, { type: "return", count: 1, to: "deckBottom" }))
// 除外は、カードでは行き先を変える効果（BS47-041）でしか起きない。相手の効果の解決中に除外される形を直接作る
        // （2027-01-01 まで、書けない形の return を渡していて、デッキの下に戻す処理に流れて通っていた）
        let excludedGame: GameState | undefined
        testLeave("to-excluded", "hand", (s, vId) => {
            excludedGame = s
            const v = s.players.p1.field.spirits.find((i) => i.instanceId === vId)!
            s.currentEffectSource = { pid: "p2", type: "spirit" } as NonNullable<GameState["currentEffectSource"]>
            returnSpiritToExcluded(s, "p1", v)
            delete s.currentEffectSource
        })
        assert(excludedGame?.players.p1.excludedCards.includes(VIRTUE) === true, "to-excluded：ヴァーチェはゲームから除外された")

        // バトル破壊でも誘発する
        {
            const s = game("p2166-004-battle", true)
            s.players.p1.hand = [NADLEEH]
            const v = putSpirit(s, "p1", VIRTUE, 1) // BP2000
            const big = putSpirit(s, "p2", TR_EXIA, 1) // BP6000
            s.phase = "attack"
            handleAction(s, "p1", { type: "attack", instanceId: v.instanceId })
            drain(s, (_opts, _p, optional) => (optional ? null : undefined))
            handleAction(s, "p2", { type: "pass" })
            handleAction(s, "p1", { type: "pass" })
            handleAction(s, "p2", { type: "block", instanceId: big.instanceId })
            handleAction(s, "p2", { type: "pass" })
            handleAction(s, "p1", { type: "pass" })
            drain(s, (opts) => opts.find((o) => o.includes("召喚") || o.includes("はい")) ?? opts[0])
            assert(s.players.p1.field.spirits.some((i) => i.cardId === NADLEEH), "SD53-004-e1: バトル破壊でもナドレが召喚された")
        }

        // トラッシュから：効果破壊・手札戻し
        testLeave("destroy-trash", "trash", (s) => {
            const opp = putSpirit(s, "p2", RED1, 1)
            resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        })
        testLeave("bounce-trash", "trash", (s) => resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" }))

        // Q17180: ターンに1回しか使えない（同名単位：2枚目は同ターンに召喚できない）
        {
            const s = game("p2166-004-once", true)
            s.players.p1.hand = [NADLEEH]
            s.players.p1.trashCards = [NADLEEH]
            putSpirit(s, "p1", VIRTUE, 1)
            resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" })
            drain(s, (opts) => opts.find((o) => o.includes("召喚") || o.includes("はい")) ?? opts[0])
            assert(s.players.p1.field.spirits.filter((i) => i.cardId === NADLEEH).length === 1, "Q17180: 1枚目が召喚された")
            // 2体目のヴァーチェが同ターンに離れても2枚目のナドレは出せない
            putSpirit(s, "p1", VIRTUE, 1)
            resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand", filter: { nameContains: "ヴァーチェ" } })
            drain(s, (opts) => opts.find((o) => o.includes("召喚") || o.includes("はい")) ?? opts[0])
            assert(s.players.p1.field.spirits.filter((i) => i.cardId === NADLEEH).length === 1, "Q17180: 同ターン2回目のナドレは召喚されない")
        }

        // 負例：自分の効果で離れた・ヴァーチェ以外が離れた・任意辞退
        {
            const sOwn = game("p2166-004-own", true)
            sOwn.players.p1.hand = [NADLEEH]
            putSpirit(sOwn, "p1", VIRTUE, 1)
            resolveAction(sOwn, "p1", null, { type: "destroy", side: "own", count: 1 })
            drain(sOwn)
            assert(!sOwn.players.p1.field.spirits.some((i) => i.cardId === NADLEEH), "負例: 自分の効果で離れても誘発しない")

            const sOther = game("p2166-004-other", true)
            sOther.players.p1.hand = [NADLEEH]
            putSpirit(sOther, "p1", KYRIOS, 1)
            const oppOther = putSpirit(sOther, "p2", RED1, 1)
            resolveAction(sOther, "p2", oppOther, { type: "destroy", count: 1 })
            drain(sOther)
            assert(!sOther.players.p1.field.spirits.some((i) => i.cardId === NADLEEH), "負例: ヴァーチェ以外が離れても誘発しない")

            const sDec = game("p2166-004-dec", true)
            sDec.players.p1.hand = [NADLEEH]
            putSpirit(sDec, "p1", VIRTUE, 1)
            resolveAction(sDec, "p2", null, { type: "return", count: 1, to: "hand" })
            drain(sDec, (_opts, _p, optional) => (optional ? null : undefined))
            assert(!sDec.players.p1.field.spirits.some((i) => i.cardId === NADLEEH), "SD53-004-e1: 任意辞退で召喚しない")
        }

        // SD53-004-e2: 召喚時 系統：「CB」3体回復（非CBは回復しない）
        {
            const s = game("p2166-004-ref")
            const cb1 = putSpirit(s, "p1", KYRIOS, 1)
            const cb2 = putSpirit(s, "p1", VIRTUE, 1)
            const cb3 = putSpirit(s, "p1", DYNAMES, 1)
            const nonCb = putSpirit(s, "p1", RED1, 1)
            cb1.isRested = cb2.isRested = cb3.isRested = nonCb.isRested = true
            s.players.p1.hand = [NADLEEH]
            const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
            assert(err === null, `ナドレ召喚（${err}）`)
            assert(!cb1.isRested && !cb2.isRested && !cb3.isRested, "SD53-004-e2: CBスピリット3体が回復した")
            assert(nonCb.isRested, "SD53-004-e2 負例: 非CBスピリットは回復しない")
        }
    }

    console.log("=== 7. SD53-X01 ガンダムエクシア（アタック時/アタック終了時【トランザム】・Lv2〜3【強襲：2】） ===")
    {
        // 7a: アタック時【トランザム】辞退 → アタック終了時【トランザム】（SD53-X01-e2b）で召喚
        const s = game("p2166-x01-end", true)
        s.phase = "attack"
        s.players.p1.trashCards = [TR_EXIA]
        const ex = putSpirit(s, "p1", EXIA, 1)
        handleAction(s, "p1", { type: "attack", instanceId: ex.instanceId })
        // アタック時の【トランザム】は辞退
        drain(s, (_opts, _p, optional) => (optional ? null : undefined))
        assert(s.players.p1.field.spirits.some((i) => i.instanceId === ex.instanceId), "アタック時は辞退して場に残る")
        // ブロック無しでバトル終了へ → アタック終了時に【トランザム】発揮
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        drain(s, (opts) => opts.find((o) => o.includes("発動") || o.includes("発揮") || o.includes("はい")) ?? opts[0])
        assert(s.players.p1.hand.includes(EXIA), "SD53-X01-e2b: アタック終了時トランザムでエクシアが手札に戻った")
        assert(s.players.p1.field.spirits.some((i) => i.cardId === TR_EXIA), "SD53-X01-e2b: アタック終了時トランザムでエクシア［トランザム］召喚")

        // 7b: 負例：ブロッカーとしてバトル終了したときはアタック終了時【トランザム】は発揮しない
        const sBlk = game("p2166-x01-blk", true)
        sBlk.players.p2.trashCards = [TR_EXIA]
        const exBlk = putSpirit(sBlk, "p2", EXIA, 1) // BP3000 > RED1 BP1000 で生き残る
        startOpponentAttackFlash(sBlk, "p1")
        handleAction(sBlk, "p2", { type: "pass" })
        handleAction(sBlk, "p1", { type: "pass" })
        handleAction(sBlk, "p2", { type: "block", instanceId: exBlk.instanceId })
        handleAction(sBlk, "p2", { type: "pass" })
        handleAction(sBlk, "p1", { type: "pass" })
        drain(sBlk)
        assert(!sBlk.players.p2.field.spirits.some((i) => i.cardId === TR_EXIA), "負例: ブロックのバトル終了時はトランザム発揮しない")

        // 7c: 【強襲：2】（Lv2で2回回復・3回目は不可、Lv1では不可）
        const sKyo = game("p2166-x01-kyoshu", true)
        sKyo.phase = "attack"
        putNexus(sKyo, "p1", BLUE_NEXUS_PLAIN, 0)
        putNexus(sKyo, "p1", BLUE_NEXUS_PLAIN, 0)
        putNexus(sKyo, "p1", BLUE_NEXUS_PLAIN, 0)
        const ex2 = putSpirit(sKyo, "p1", EXIA, 2) // Lv2
        const atkAndEnd = () => {
            const err = handleAction(sKyo, "p1", { type: "attack", instanceId: ex2.instanceId })
            assert(err === null, `エクシアアタック（${err}）`)
            drain(sKyo, (opts, prompt, optional) => {
                if (prompt.includes("強襲") || prompt.includes("ネクサス") || prompt.includes("発動しますか")) return opts[0]
                return optional ? null : undefined
            })
            handleAction(sKyo, "p2", { type: "pass" })
            handleAction(sKyo, "p1", { type: "pass" })
            handleAction(sKyo, "p2", { type: "takeLife" })
            drain(sKyo, (_opts, _p, optional) => (optional ? null : undefined))
        }
        atkAndEnd()
        assert(!ex2.isRested, "SD53-X01-e3: 【強襲：2】1回目で回復")
        atkAndEnd()
        assert(!ex2.isRested, "SD53-X01-e3: 【強襲：2】2回目で回復")
        atkAndEnd()
        assert(ex2.isRested, "SD53-X01-e3: 【強襲：2】3回目は上限のため回復しない")

        // Lv1 では【強襲：2】は発揮しない
        const sLv1 = game("p2166-x01-lv1")
        sLv1.phase = "attack"
        putNexus(sLv1, "p1", BLUE_NEXUS_PLAIN, 0)
        const ex1 = putSpirit(sLv1, "p1", EXIA, 1) // Lv1
        handleAction(sLv1, "p1", { type: "attack", instanceId: ex1.instanceId })
        assert(ex1.isRested, "SD53-X01-e3 負例: Lv1では【強襲：2】が発揮しない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2166）")
} finally {
    unregisterTestCards()
}
