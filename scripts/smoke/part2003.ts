// smoke パート2003（S1 ステップ1 EffectPay：docs/design/SHINKOURIN_PARTS.md §2・BS44-038・BS45-012・BS45-RV002）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { resolveEffectPay, isEffectPayPaid, isEffectPayReducible, isValidEffectPay } from "../../shared/rules/effectPay"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { loadAllCards } from "../../data/loadCards"
import type { CardData, MoveCardsAction } from "../../server/src/type"
import { checkEffectPayText } from "../check-effect-pay-text"

const CORY = "BS44-038" // コマンド・コリー（白・スピリット・コスト3・機獣・軽減白2）
const AFZANAK = "BS45-012" // 魔界従騎士アフザナック（紫・スピリット・コスト4・妖蛇）
const BERIOT = "BS45-RV002" // 魔界七将ベリオット（紫・スピリット・コスト6・冥主/魔神）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const DESPERADO = "BS01-X02" // 魔界七将デスペラード（紫・スピリット・コスト8・軽減紫3）
const DESTLORD = "BS02-X06" // 魔界七将デストロード（紫・スピリット・コスト7）
const PANDEMIUM = "BS04-X14" // 魔界七将パンデミウム（紫・スピリット・コスト7）
const BELZEBEAT = "BS06-X22" // 魔界七将ベルゼビート（紫・スピリット・コスト7）
const ASMODEUS = "BS08-X30" // 魔界七将アスモディオス（紫・スピリット・コスト8）
const BELDOGOR = "BS09-X36" // 魔界七将ベルドゴール（紫・スピリット・コスト6）
const SURCHARGE_NEXUS = "SD02-013" // コスト3以下の【転召】なしスピリット召喚に+1余分コスト
const COST_MOD_MINUS1 = "BS35-023" // 手札の系統「神皇」緑スピリット召喚コスト-1
const GREEN_SHINOU = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・スピリット・コスト7・神皇・軽減緑4）
const NO_FREE_SUMMON = "BS41-069" // noFreeSummonByEffect（効果でコストを支払わずに召喚できない）
const SOUL_TRIGGER = "BS31-007" // 召喚コストに[ソウルコア]を使用していたらBP15000以下のアルティメット破壊
const NEXUS = "BS01-101" // ネクサス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CORY).name === "コマンド・コリー" && getCard(CORY).cost === 3 && getCard(CORY).family.includes("機獣"), "CORY確認")
    assert(getCard(AFZANAK).name === "魔界従騎士アフザナック" && getCard(AFZANAK).cost === 4, "AFZANAK確認")
    assert(getCard(BERIOT).name === "魔界七将ベリオット" && getCard(BERIOT).cost === 6, "BERIOT確認")
    assert(getCard(DESPERADO).name === "魔界七将デスペラード" && getCard(DESPERADO).reduction.length === 3, "DESPERADO確認")
    assert(getCard(GREEN_SHINOU).family.includes("神皇") && getCard(GREEN_SHINOU).colors.includes("green"), "GREEN_SHINOU確認")
    assert(getCard(NEXUS).type === "nexus", "NEXUS確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.soulCore = null
    s.players.p2.soulCore = null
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. { fixed: N } は軽減シンボルで減らない ===")
{
    const s = game("fixed-no-reduction")
    // 紫シンボル3つ並べてデストロード（コスト7・軽減紫3・召喚時なし）を { fixed: 3 } で手札から召喚
    putSpirit(s, "p1", AFZANAK, 1)
    putSpirit(s, "p1", AFZANAK, 1)
    putSpirit(s, "p1", AFZANAK, 1)
    s.players.p1.hand = [DESTLORD]
    s.players.p1.reserve = 10
    const r = resolveEffectPay(s, "p1", getCard(DESTLORD), { fixed: 3 }, { fromHand: true, effectSummon: true, effectSourceColors: [], summonSuppression: undefined })
    assert(r.cost === 3 && r.reducible === false && r.paid === true, `{ fixed: 3 } の計算結果: cost=${r.cost} reducible=${r.reducible} paid=${r.paid}`)
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 3 } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DESTLORD), "デストロードが召喚された")
    // 支払い3 + 維持1 = 4消費 → 残り6
    assert(s.players.p1.reserve === 6 && s.players.p1.trashCores === 3, `軽減されず3コスト支払い: reserve=${s.players.p1.reserve} trash=${s.players.p1.trashCores}`)
}

console.log("=== 2. { fixed: N } はコスト減効果（costMod）でも減らない ===")
{
    const s = game("fixed-no-costmod")
    putSpirit(s, "p1", COST_MOD_MINUS1, 1) // 緑「神皇」の手札召喚コスト-1（＋緑シンボル1）
    s.players.p1.hand = [GREEN_SHINOU]
    s.players.p1.reserve = 10
    const normalCost = resolveEffectPay(s, "p1", getCard(GREEN_SHINOU), "cost", { fromHand: true, effectSummon: true, effectSourceColors: [], summonSuppression: undefined }).cost
    const fixedCost = resolveEffectPay(s, "p1", getCard(GREEN_SHINOU), { fixed: 2 }, { fromHand: true, effectSummon: true, effectSourceColors: [], summonSuppression: undefined }).cost
    assert(normalCost === 5, `通常costはコスト-1と軽減1で5（実際=${normalCost}）`)
    assert(fixedCost === 2, `{ fixed: 2 } はcostMod(-1)も軽減も効かず2（実際=${fixedCost}）`)
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 2 } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GREEN_SHINOU), "ゲイル・フェニックスが召喚された")
    assert(s.players.p1.reserve === 7 && s.players.p1.trashCores === 2, `2コスト支払い+維持1: reserve=${s.players.p1.reserve} trash=${s.players.p1.trashCores}`)
}

console.log("=== 3. { fixed: N } に余分コスト（summonSurcharge）は後から乗る ===")
{
    const s = game("fixed-surcharge")
    putNexus(s, "p2", SURCHARGE_NEXUS, 0) // 相手（p1）のコスト3以下【転召】なしスピリット召喚に+1
    s.players.p1.hand = [CORY] // コスト3・白
    s.players.p1.reserve = 10
    const r = resolveEffectPay(s, "p1", getCard(CORY), { fixed: 1 }, { fromHand: true, effectSummon: true, effectSourceColors: [], summonSuppression: undefined })
    assert(r.cost === 2, `{ fixed: 1 } + surcharge(+1) = 2（実際=${r.cost}）`)
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 1 } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CORY), "コマンド・コリーが召喚された")
    assert(s.players.p1.reserve === 7 && s.players.p1.trashCores === 2, `余分+1込みで2コスト支払い+維持1: reserve=${s.players.p1.reserve} trash=${s.players.p1.trashCores}`)
}

console.log("=== 4. コア不足（支払い不足／Lv1維持コア不足）なら候補から外れる ===")
{
    // 4a: 支払い3コストに対してリザーブ2（支払い不足）
    const s1 = game("short-pay")
    s1.players.p1.hand = [DESPERADO]
    s1.players.p1.reserve = 2
    resolveAction(s1, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 3 } })
    assert(s1.players.p1.field.spirits.length === 0 && s1.players.p1.hand.length === 1, "支払い不足で召喚されず手札に残る")

    // 4b: 支払い3コストに対してリザーブ3（支払いは足りるがLv1維持コア1が足りない）
    const s2 = game("short-lv1")
    s2.players.p1.hand = [DESPERADO]
    s2.players.p1.reserve = 3
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 3 } })
    assert(s2.players.p1.field.spirits.length === 0 && s2.players.p1.hand.length === 1, "Lv1維持コア不足で候補から外れ召喚されない")
}

console.log("=== 5. 全元ゾーン（hand/trash/tegamoto/revealed/deck）と placeNexus で { fixed: N } が同じ計算で動く ===")
{
    for (const from of ["hand", "trash", "tegamoto", "revealed", "deck"] as const) {
        const s = game(`zone-${from}`)
        s.players.p1.reserve = 5
        if (from === "hand") s.players.p1.hand = [DESPERADO]
        else if (from === "trash") s.players.p1.trashCards = [DESPERADO]
        else if (from === "tegamoto") s.players.p1.tegamoto = [DESPERADO]
        else if (from === "revealed") s.revealedCards = { pid: "p1", cardIds: [DESPERADO] }
        else s.players.p1.deck = [DESPERADO, VANILLA]
        const act: MoveCardsAction = from === "tegamoto" ? { type: "moveCards", from: "hand", alsoFrom: "tegamoto", dest: "summon", count: 1, pay: { fixed: 2 }, pick: { name: "魔界七将デスペラード" } } : { type: "moveCards", from, dest: "summon", count: 1, pay: { fixed: 2 }, pick: { name: "魔界七将デスペラード" } }
        resolveAction(s, "p1", null, act)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DESPERADO), `${from} から { fixed: 2 } で召喚できた`)
        assert(s.players.p1.reserve === 2 && s.players.p1.trashCores === 2, `${from}: 2コスト支払い+維持1 (reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores})`)
    }
    // placeNexus with { fixed: 1 } from hand & revealed
    for (const from of ["hand", "revealed"] as const) {
        const s = game(`nexus-${from}`)
        s.players.p1.reserve = 5
        if (from === "hand") s.players.p1.hand = [NEXUS]
        else s.revealedCards = { pid: "p1", cardIds: [NEXUS] }
        resolveAction(s, "p1", null, { type: "moveCards", from, dest: "placeNexus", count: 1, pay: { fixed: 1 } })
        assert(s.players.p1.field.nexuses.some((nx) => nx.cardId === NEXUS), `${from} から { fixed: 1 } でネクサス配置できた`)
        assert(s.players.p1.reserve === 4 && s.players.p1.trashCores === 1, `placeNexus(${from}): 1コスト支払い (reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores})`)
    }
}

console.log("=== 6. { as: N } は総コストを N に置き換えて軽減が効く ===")
{
    const s = game("as-reducible")
    // 紫シンボル3つでデストロード（コスト7・軽減紫3・召喚時なし）を { as: 5 } で召喚 → 5 - 3 = 2コスト
    putSpirit(s, "p1", AFZANAK, 1)
    putSpirit(s, "p1", AFZANAK, 1)
    putSpirit(s, "p1", AFZANAK, 1)
    s.players.p1.hand = [DESTLORD]
    s.players.p1.reserve = 10
    const r = resolveEffectPay(s, "p1", getCard(DESTLORD), { as: 5 }, { fromHand: true, effectSummon: true, effectSourceColors: [], summonSuppression: undefined })
    assert(r.cost === 2 && r.reducible === true && r.paid === true && r.costOverride === 5, `{ as: 5 } 計算: cost=${r.cost} reducible=${r.reducible} costOverride=${r.costOverride}`)
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { as: 5 } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DESTLORD), "{ as: 5 } で召喚できた")
    assert(s.players.p1.reserve === 7 && s.players.p1.trashCores === 2, `5-軽減3=2コスト支払い+維持1 (reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores})`)
}

console.log("=== 7. 1枚ずつ支払う召喚：候補3枚・コア2枚分 → 2枚で止まり3枚目は公開ゾーンに残る ===")
{
    // 7a: 非対話（2コスト+維持1=3コア×2体=6コア。2体後は場の2コアしか残らず消滅払いでも3体目を払えない）
    const s = game("per-card-auto")
    s.players.p1.reserve = 6
    s.revealedCards = { pid: "p1", cardIds: [VANILLA, VANILLA, VANILLA, NEXUS] }
    resolveAction(s, "p1", null, {
        type: "moveCards",
        from: "revealed",
        dest: "summon",
        count: "all",
        upTo: true,
        pay: { fixed: 2 },
        pick: { cardType: "spirit", color: "red" },
    })
    assert(s.players.p1.field.spirits.length === 2, `2体だけ召喚された（実際=${s.players.p1.field.spirits.length}）`)
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 4, `2体分支払い完了: reserve=${s.players.p1.reserve} trash=${s.players.p1.trashCores}`)
    assert(s.revealedCards!.cardIds.length === 2 && s.revealedCards!.cardIds.includes(VANILLA), `3枚目が公開ゾーンに残っている: ${s.revealedCards!.cardIds.join(",")}`)

    // 7b: 対話あり（sequence で次の段「残った1枚を手札に加える」まで繋げ、3枚目が公開ゾーンに残って後段へ渡ることを確認）
    const si = game("per-card-interactive", true)
    si.players.p1.reserve = 6
    si.revealedCards = { pid: "p1", cardIds: [VANILLA, VANILLA, VANILLA, NEXUS] }
    resolveAction(si, "p1", null, {
        type: "sequence",
        actions: [
            {
                type: "moveCards",
                from: "revealed",
                dest: "summon",
                count: "all",
                upTo: true,
                pay: { fixed: 2 },
                pick: { cardType: "spirit", color: "red" },
            },
            {
                type: "moveCards",
                from: "revealed",
                dest: "hand",
                count: 1,
                pick: { cardType: "spirit", color: "red" },
            },
        ],
    })
    assert(si.pendingChoice?.kind === "card" && si.pendingChoice.cardIndices?.length === 3, "1体目の候補が3枚出ている")
    handleAction(si, "p1", { type: "resolveChoice", cardIndex: 0 })
    if (si.pendingChoice?.effectCostPay) {
        assert(si.pendingChoice.effectCostPay.need === 2, `1体目の支払い画面 need=2（実際=${si.pendingChoice.effectCostPay.need}）`)
        handleAction(si, "p1", { type: "resolveChoice", option: si.pendingChoice.options![0]! })
    }
    assert(si.pendingChoice?.kind === "card" && si.pendingChoice.cardIndices?.length === 2, "2体目の候補が残り2枚出ている")
    handleAction(si, "p1", { type: "resolveChoice", cardIndex: 0 })
    if (si.pendingChoice?.effectCostPay) {
        assert(si.pendingChoice.effectCostPay.need === 2, `2体目の支払い画面 need=2（実際=${si.pendingChoice.effectCostPay.need}）`)
        handleAction(si, "p1", { type: "resolveChoice", option: si.pendingChoice.options![0]! })
    }
    assert(si.pendingChoice === null, "コアが尽きたので3体目は聞かず後段へ進み終わる")
    assert(si.players.p1.field.spirits.length === 2, `対話でも2体召喚（実際=${si.players.p1.field.spirits.length}）`)
    assert(si.players.p1.hand.includes(VANILLA), "対話でも3枚目が公開ゾーンに残り後段で手札に加わった")
}

console.log("=== 8. 「コストを支払わずに召喚できない」盤面でも { fixed: N } は召喚できる（Q13239） ===")
{
    const s = game("no-free-summon")
    putSpirit(s, "p2", NO_FREE_SUMMON, 1) // 効果での無償召喚禁止
    s.players.p1.hand = [DESPERADO]
    s.players.p1.reserve = 5
    // 無償召喚は止められる
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" })
    assert(s.players.p1.field.spirits.length === 0, "無償召喚は noFreeSummonByEffect で止まる")
    // { fixed: 1 } は「コストを支払って召喚」なので通る
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 1 } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DESPERADO), "{ fixed: 1 } はコスト支払い扱いなので召喚できる")
}

console.log("=== 9. [ソウルコア]で { fixed: N } を支払え、「召喚コストにソウルコアを使用していたら」を満たす（Q531） ===")
{
    // 9a: hand から [ソウルコア] で 1 コスト支払って召喚（リザーブ3＝通常2+ソウルコア1）
    const s1 = game("soul-fixed-hand", true)
    s1.players.p1.reserve = 3
    s1.players.p1.soulCore = { zone: "reserve" }
    s1.players.p1.hand = [SOUL_TRIGGER]
    // 相手の場に BP15000以下のアルティメット（通常召喚では破壊できず、ソウルコア支払い時のみ破壊できる）を置く
    const oppUlt = createInstance("BS24-058", s1.turn, 1) // アルティメット Lv3 (BP6000 <= 15000)
    s1.players.p2.field.ultimates.push(oppUlt)
    refreshLevelAsOverrides(s1)
    resolveAction(s1, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 1 } })
    if (s1.pendingChoice?.kind === "card") handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s1.pendingChoice?.effectCostPay?.need === 1, `手札からの{ fixed: 1 }支払い画面が出た (pending=${s1.pendingChoice?.kind ?? "none"})`)
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]!, paySoulCoreFromReserve: true })
    if (s1.pendingChoice?.kind === "target") handleAction(s1, "p1", { type: "resolveChoice", instanceId: oppUlt.instanceId })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === SOUL_TRIGGER), "ソウルコアで{ fixed: 1 }を払って召喚できた")
    assert((s1.players.p1.soulCore as { zone: string } | null)?.zone === "trash", `支払いに使ったソウルコアはトラッシュへ行った (zone=${s1.players.p1.soulCore?.zone ?? "null"})`)
    assert(s1.players.p2.field.ultimates.length === 0, "手札からの{ fixed: 1 }ソウルコア支払いで paidWithSoulCore 条件を満たし相手アルティメットを破壊した")

    // 9b: revealed からも同様にソウルコア支払い → paidWithSoulCore が立つ
    const s2 = game("soul-fixed-revealed", true)
    s2.players.p1.reserve = 3
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.revealedCards = { pid: "p1", cardIds: [SOUL_TRIGGER] }
    const oppUlt2 = createInstance("BS24-058", s2.turn, 1)
    s2.players.p2.field.ultimates.push(oppUlt2)
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p1", null, { type: "moveCards", from: "revealed", dest: "summon", count: 1, pay: { fixed: 1 } })
    if (s2.pendingChoice?.kind === "card") handleAction(s2, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s2.pendingChoice?.effectCostPay?.need === 1, `公開ゾーンからの{ fixed: 1 }支払い画面が出た (pending=${s2.pendingChoice?.kind ?? "none"})`)
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]!, paySoulCoreFromReserve: true })
    if (s2.pendingChoice?.kind === "target") handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppUlt2.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SOUL_TRIGGER), "公開ゾーンからソウルコアで{ fixed: 1 }召喚できた")
    assert((s2.players.p1.soulCore as { zone: string } | null)?.zone === "trash", `公開ゾーン：支払いに使ったソウルコアはトラッシュへ行った (zone=${s2.players.p1.soulCore?.zone ?? "null"})`)
    assert(s2.players.p2.field.ultimates.length === 0, "公開ゾーンからの{ fixed: 1 }ソウルコア支払いでも paidWithSoulCore 条件を満たした")
}

console.log("=== 10. 対話ありでの断り・途中再開・AI legalMoves ===")
{
    // 10a: 支払い画面で断る
    const s1 = game("interactive-decline", true)
    s1.players.p1.reserve = 5
    s1.players.p1.hand = [DESPERADO]
    resolveAction(s1, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, upTo: true, pay: { fixed: 2 } })
    assert(s1.pendingChoice?.kind === "card", "手札から選ぶ待ちが立った")
    handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s1.pendingChoice?.effectCostPay?.need === 2, "2コスト支払い画面が立った")
    // 断る
    handleAction(s1, "p1", { type: "resolveChoice" })
    assert(s1.players.p1.field.spirits.length === 0 && s1.players.p1.hand.includes(DESPERADO), "断ったら召喚されず手札に残る")
    assert(s1.players.p1.reserve === 5, "断ったらコアは減らない")

    // 10b: AI legalMoves が { fixed: N } のカード選択で止まらず、払える候補を返す
    const s2 = game("ai-legal-moves", true)
    s2.players.p1.reserve = 3 // コア3：fixed:2 + Lv1維持1 = 3 でちょうど払える
    s2.players.p1.hand = [DESPERADO, DESTLORD]
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, upTo: true, pay: { fixed: 2 } })
    assert(s2.pendingChoice?.kind === "card", "AI用カード選択待ち")
    const moves = enumerateLegalMoves(s2, "p1")
    assert(moves.some((m) => m.action.type === "resolveChoice" && m.action.cardIndex !== undefined), `AIが払えるカード選択手を返す（件数=${moves.length}）`)
}

console.log("=== 11. 既存カードの pay つき moveCards 全件で前後比較（0件差分） ===")
{
    const s = game("parity-check")
    putSpirit(s, "p1", AFZANAK, 1)
    putSpirit(s, "p1", CORY, 1)
    const sampleCards = [getCard(DESPERADO), getCard(CORY), getCard(NEXUS)]
    let checked = 0
    const walk = (node: unknown): void => {
        if (Array.isArray(node)) { node.forEach(walk); return }
        if (!node || typeof node !== "object") return
        const rec = node as Record<string, unknown>
        if (rec.type === "moveCards" && rec.pay !== undefined) {
            const act = rec as unknown as MoveCardsAction
            if (act.pay === "cost" || act.pay === "fieldCoresOnly") {
                checked++
                const origin = act.from === "trash" ? "trash" : act.from === "tegamoto" ? "tegamoto" : act.from === "deck" || act.from === "revealed" ? "deck" : undefined
                for (const c of sampleCards) {
                    const isEffSummon = act.pay === "cost" && act.dest !== "placeNexus"
                    const before = effectiveCost(s, "p1", c, false, [], false, act.from === "hand", false, origin, undefined, false, isEffSummon, 0)
                    const after = resolveEffectPay(
                        s,
                        "p1",
                        c,
                        act.pay,
                        isEffSummon
                            ? { fromHand: act.from === "hand", ...(origin !== undefined ? { origin } : {}), effectSummon: true, effectSourceColors: [], summonSuppression: undefined }
                            : { fromHand: act.from === "hand", ...(origin !== undefined ? { origin } : {}), effectSummon: false, summonSuppression: undefined },
                    ).cost
                    assert(before === after, `既存カード pay="${act.pay}" from="${act.from}" dest="${act.dest}" の前後一致: before=${before} after=${after}`)
                }
            }
        }
        for (const v of Object.values(rec)) walk(v)
    }
    for (const card of loadAllCards()) walk(card.effects)
    console.log(`  既存 pay つき moveCards 検証件数: ${checked}件（差分 0件）`)
    assert(checked > 0, "既存 pay つき moveCards が1件以上検証された")
}

console.log("=== 12. 追加カード3枚（BS44-038 / BS45-012 / BS45-RV002）の全エントリ発火 ===")
{
    // 12a: BS44-038 コマンド・コリー（BS44-038-e1）
    const s1 = game("card-bs44-038")
    s1.players.p1.hand = [CORY]
    s1.players.p1.deck = [CORY, VANILLA, VANILLA, VANILLA, VANILLA] // 上3枚にコマンド・コリー（機獣・コスト3）
    s1.players.p1.reserve = 10
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    const corys = s1.players.p1.field.spirits.filter((sp) => sp.cardId === CORY)
    assert(corys.length === 2, `BS44-038-e1: オープンから1コスト支払って機獣を召喚（場のコマンド・コリー=${corys.length}体）`)
    // 1体目: コスト3 + 維持1 = 4、2体目: 1コスト（軽減なし！）+ 維持1 = 2 → 合計6消費 → 残り4
    assert(s1.players.p1.reserve === 4, `BS44-038-e1: 1体目の白シンボルがあっても2体目は軽減されず1コスト支払い (reserve=${s1.players.p1.reserve})`)

    // 12b: BS45-012 魔界従騎士アフザナック（e1: 相手効果で離れるとき / e2a: アタック時 / e2b: ブロック時）
    const s2 = game("card-bs45-012")
    const afz = putSpirit(s2, "p1", AFZANAK, 2) // Lv2
    const oppSp = putSpirit(s2, "p2", VANILLA, 3)
    s2.players.p1.trashCards = [DESPERADO]
    s2.players.p1.reserve = 6
    // e2a: アタック時 → 相手のスピリットのコア1個をリザーブへ
    fireTrigger(s2, "p1", afz, "onAttack")
    assert(oppSp.cores === 2, `BS45-012-e2a: アタック時で相手スピリットのコアが1個減る（cores=${oppSp.cores}）`)
    // e2b: ブロック時 → 相手のスピリットのコア1個をリザーブへ
    fireTrigger(s2, "p1", afz, "onBlock", undefined, oppSp.instanceId)
    assert(oppSp.cores === 1, `BS45-012-e2b: ブロック時で相手スピリットのコアが1個減る（cores=${oppSp.cores}）`)
    // e1: 相手の効果で破壊されるとき → トラッシュから魔界七将を3コスト支払って召喚
    destroySpirit(s2, "p1", afz.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DESPERADO), "BS45-012-e1: 相手効果で離れたときトラッシュの魔界七将を3コスト支払って召喚")
    assert(s2.players.p1.reserve === 4 && s2.players.p1.trashCores === 3, `BS45-012-e1: 3コスト支払い+維持1 (reserve=${s2.players.p1.reserve}, trash=${s2.players.p1.trashCores})`)

    // 12c: BS45-RV002 魔界七将ベリオット（e1: 召喚時 6枚オープン・同名以外の魔界七将を1コストずつ好きなだけ召喚 / e2: Lv3アタック時 バトル終了時7体でライフ7ボイド）
    const s3 = game("card-bs45-rv002")
    s3.players.p1.hand = [BERIOT]
    // 上6枚：ベリオット（同名除外）、ベルドゴール、デストロード、バニラ×3
    s3.players.p1.deck = [BERIOT, BELDOGOR, DESTLORD, VANILLA, VANILLA, VANILLA, VANILLA]
    // ベリオット召喚（コスト6+維持1=7）＋2体分（(1+1)*2=4）= 11コア
    s3.players.p1.reserve = 11
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    const summonedIds = s3.players.p1.field.spirits.map((sp) => sp.cardId)
    assert(summonedIds.includes(BERIOT) && summonedIds.includes(BELDOGOR) && summonedIds.includes(DESTLORD), `BS45-RV002-e1: ベリオット+同名以外2体召喚 (${summonedIds.join(",")})`)
    assert(summonedIds.filter((id) => id === BERIOT).length === 1, "BS45-RV002-e1: 同名の魔界七将ベリオットは召喚対象外")
    assert(s3.players.p1.hand.length === 1, `BS45-RV002-e1: 残ったカード1枚を手札に加えた（hand=${s3.players.p1.hand.length}）`)

    // 12c-2: BS45-RV002-e1 コアが尽きたら3体目は召喚されない（総コア9＝ベリオット6消費後3コア→1体目後2コア→2体目後1コアで3体目は必要2コアに届かない）
    const s3b = game("card-bs45-rv002-limit")
    s3b.players.p1.hand = [BERIOT]
    s3b.players.p1.deck = [BELDOGOR, DESTLORD, PANDEMIUM, VANILLA, VANILLA, VANILLA, VANILLA]
    s3b.players.p1.reserve = 9
    handleAction(s3b, "p1", { type: "summon", handIndex: 0 })
    assert(!s3b.players.p1.field.spirits.some((sp) => sp.cardId === PANDEMIUM), "BS45-RV002-e1: コアが尽きた3体目は召喚されない")
    assert(s3b.players.p1.hand.length === 1, `BS45-RV002-e1: コア切れ後も残ったカード1枚を手札に加えた（hand=${s3b.players.p1.hand.length}）`)

    // e2: Lv3アタック時のバトル終了時、異なる名前の「魔界七将」7体で相手ライフ7個をボイドへ
    const s4 = game("card-bs45-rv002-e2")
    const beriot = putSpirit(s4, "p1", BERIOT, 3) // Lv3 (1)
    putSpirit(s4, "p1", DESPERADO, 1) // (2)
    putSpirit(s4, "p1", DESTLORD, 1) // (3)
    putSpirit(s4, "p1", PANDEMIUM, 1) // (4)
    putSpirit(s4, "p1", BELZEBEAT, 1) // (5)
    putSpirit(s4, "p1", ASMODEUS, 1) // (6)
    putSpirit(s4, "p1", BELDOGOR, 1) // (7)
    s4.players.p2.life = 8
    s4.phase = "attack"
    handleAction(s4, "p1", { type: "attack", instanceId: beriot.instanceId })
    // フラッシュ通過 → ライフで受ける（ライフ-1で7）→ バトル終了時（7体条件達成でライフ7個ボイド→0）
    takeLifeAndResolve(s4, "p2")
    assert(s4.players.p2.life === 0 && s4.winner === "p1", `BS45-RV002-e2: 異なる魔界七将7体で相手ライフをボイドに送り勝利 (life=${s4.players.p2.life}, winner=${s4.winner})`)
}

console.log("=== 13. validate-cards の効果文×EffectPay 食い違い検査（checkEffectPayText） ===")
{
    const runCheck = (effect: string, effects: unknown[]): string[] => {
        const errs: string[] = []
        const dummy = { cardId: "TEST-PAY", name: "テスト", type: "spirit", colors: ["red"], cost: 5, reduction: [], family: [], levels: [], symbol: ["red"], flash: false, rarity: "C", limited: false, effect, effects } as unknown as CardData
        checkEffectPayText(dummy, (_id, msg) => errs.push(msg))
        return errs
    }
    // 13a: 「1コスト支払って召喚」を moveCards の pay:{ fixed: 1 } で書けば通過
    assert(
        runCheck("Lv1『このスピリットの召喚時』\n手札のスピリット1枚を1コスト支払って召喚できる。", [{ id: "e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: true, action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 1 } } }]).length === 0,
        "1コスト支払って召喚 + pay:{ fixed: 1 } は通過",
    )
    // 13b: 「1コスト支払って召喚」を pay:"cost" で書いたら落ちる
    const errWrongPay = runCheck("Lv1『このスピリットの召喚時』\n手札のスピリット1枚を1コスト支払って召喚できる。", [{ id: "e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: true, action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost" } }])
    assert(errWrongPay.length === 1 && errWrongPay[0]!.includes("{ fixed: 1 }"), `1コスト支払って召喚 + pay:"cost" は落ちる (${errWrongPay[0] ?? "none"})`)

    // 13c: 固定額非対応部品（reviveOnDestroy）で「1コスト支払って召喚」を書いたら「固定額を書けない部品」で落ちる／対応済みの freeSummonFromHandOnOwnSummoned + pay:{ fixed: 1 } は通る
    const errUnsupported = runCheck("このスピリットが破壊されたとき、1コスト支払って召喚できる。", [{ id: "e1", kind: "reviveOnDestroy", levels: [1] }])
    assert(errUnsupported.length === 1 && errUnsupported[0]!.includes("固定額を書けない部品（reviveOnDestroy）"), `固定額非対応部品（reviveOnDestroy）は落ちる (${errUnsupported[0] ?? "none"})`)
    assert(
        runCheck("手札にあるこのカードは、自分のアルティメットが召喚されたとき、1コスト支払って召喚できる。", [{ id: "e1", kind: "freeSummonFromHandOnOwnSummoned", when: "ultimateSummoned", zones: ["hand"], pay: { fixed: 1 }, levels: null }]).length === 0,
        "BS45-RV006型: freeSummonFromHandOnOwnSummoned + pay:{ fixed: 1 } は通過",
    )

    // 13d: 「1コスト支払って配置」を pay 省略の moveCards(placeNexus) で書いたら落ちる／{ fixed: 1 } なら通る
    const errNexus = runCheck("Lv1『自分のアタックステップ開始時』\n自分の手札にあるネクサスカード1枚を、1コスト支払って配置できる。", [{ id: "e1", kind: "stepTrigger", step: "attack", timing: "start", turn: "own", levels: [1], optional: true, action: { type: "moveCards", from: "hand", dest: "placeNexus", count: 1 } }])
    assert(errNexus.length === 1 && errNexus[0]!.includes("{ fixed: 1 }"), `1コスト支払って配置 + pay省略は落ちる (${errNexus[0] ?? "none"})`)
    assert(
        runCheck("Lv1『自分のアタックステップ開始時』\n自分の手札にあるネクサスカード1枚を、1コスト支払って配置できる。", [{ id: "e1", kind: "stepTrigger", step: "attack", timing: "start", turn: "own", levels: [1], optional: true, action: { type: "moveCards", from: "hand", dest: "placeNexus", count: 1, pay: { fixed: 1 } } }]).length === 0,
        "1コスト支払って配置 + pay:{ fixed: 1 } は通過",
    )

    // 13e: 「コスト3として召喚」を { fixed: 3 } で書いたら落ちる／{ as: 3 } は通る
    const errAsWrong = runCheck("手札にあるこのカードはコスト3として召喚できる。", [{ id: "e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: true, action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { fixed: 3 } } }])
    assert(errAsWrong.length === 1 && errAsWrong[0]!.includes("{ as: 3 }"), `コスト3として召喚 + pay:{ fixed: 3 } は落ちる (${errAsWrong[0] ?? "none"})`)
    assert(
        runCheck("手札にあるこのカードはコスト3として召喚できる。", [{ id: "e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: true, action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: { as: 3 } } }]).length === 0,
        "コスト3として召喚 + pay:{ as: 3 } は通過",
    )
    assert(
        runCheck("手札にあるこのカードはコスト3として召喚できる。", [{ id: "e1", kind: "freeSummonFromHandOnOwnSummoned", when: "braveSummoned", zones: ["hand"], pay: { as: 3 }, levels: null }]).length === 0,
        "コスト3として召喚 + freeSummonFromHandOnOwnSummoned pay:{ as: 3 } は通過",
    )
}

console.log("=== 計測用の印（__eid）が付いても、支払いの形として読める（CI の coverage 実行） ===")
assert(isValidEffectPay({ fixed: 1, __eid: "x" }) && isValidEffectPay({ as: 3, __eid: "x" }) && !isValidEffectPay({ fixed: 1, as: 3 }) && !isValidEffectPay({ fixd: 1 }), "__eid だけを読み飛ばし、知らない欄は落とす")

console.log("すべてのチェックに合格しました 🎉（part2003）")
