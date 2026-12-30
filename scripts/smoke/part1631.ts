// 手元にある間の継続効果・ネクサスへの耐性・場の外での系統（BS38-RV012・BS36-XX02・BS38-RV011）
// - whileInTegamoto（effectSources + entryActive で手元の継続効果を一元判定。mill.ts に手元分岐なし）
// - constraintGrant target:"ownAllNexuses" ＋ nexusAsSpiritDuringAttackStep の cantCombine / Lv低下時即時解除（Q5972・Q5973・Q5974・Q28703）
// - familyGrant alsoOutsideField:true（cardFamilies / cardHasFamily で場の外の系統を参照）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction, runTurnStart } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { settleRuleProcessing } from "../../server/src/logic/ruleProcessing"
import { matchesPick } from "../../server/src/logic/actions/revealAction"
import { effectiveCost } from "../../shared/cost"
import {
    activeConstraints,
    boardResistanceAgainst,
    cardHasFamily,
    effectiveBp,
    instBaseCost,
    instHasColor,
    instIsVanilla,
    nexusEffectsDisabledFor,
    spiritHasFamily,
} from "../../shared/rules"

const SWAN = "BS38-RV012"
const PANGAEA = "BS36-XX02"
const IGUA = "BS38-RV011"
const VANILLA = "BS01-002"
const NEXUS = "BS01-098" // ネクサス
const BRAVE = "BS10-061" // ブレイヴ（合体条件: コスト3以上→コスト6のスピリット化ネクサスは条件を満たすため cantCombine のみで拒否される）

function game(name: string): GameState {
    const s = createGame(name, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    return inst
}

function sealLife(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
}

function unsealLife(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "reserve" }
}

console.log("=== 1. BS38-RV012 手元にある間：お互いのデッキ破棄はターン3枚まで（動く） ===")
{
    const s = game("swan-tegamoto-active")
    s.players.p1.tegamoto.push(SWAN)
    const p2Src = put(s, "p2", VANILLA, 1)
    const p1Src = put(s, "p1", VANILLA, 1)

    // 相手から自分のデッキを5枚破棄→3枚で止まる
    resolveAction(s, "p2", p2Src, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, ["red"], "spirit")
    assert(s.players.p1.deck.length === 17, `p1 のデッキは3枚だけ破棄（残 ${s.players.p1.deck.length}）`)
    // 同じターンに追加で破棄しようとしても0枚
    resolveAction(s, "p2", p2Src, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(s.players.p1.deck.length === 17, `同一ターンの追加破棄は0枚（残 ${s.players.p1.deck.length}）`)

    // お互い：自分から相手のデッキを5枚破棄しても3枚で止まる
    resolveAction(s, "p1", p1Src, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, ["white"], "spirit")
    assert(s.players.p2.deck.length === 17, `p2 のデッキも3枚だけ破棄（残 ${s.players.p2.deck.length}）`)
}

console.log("=== 2. BS38-RV012 フィールド・手札にある間：デッキ破棄制限は働かない（動かない） ===")
{
    const s = game("swan-field-and-hand-inactive")
    put(s, "p1", SWAN, 1)
    s.players.p1.hand.push(SWAN)
    const p2Src = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", p2Src, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, ["red"], "spirit")
    assert(s.players.p1.deck.length === 15, `手元に無ければ5枚そのまま破棄（残 ${s.players.p1.deck.length}）`)
}

console.log("=== 3. BS38-RV012 アクセル：対象系統BP+3000＋使用後に手元へ ===")
{
    const s = game("swan-accel")
    s.phase = "main"
    s.players.p1.hand = [SWAN]
    const target = put(s, "p1", IGUA, 1) // 系統「星魂」「機獣」→ 対象
    const nonTarget = put(s, "p1", VANILLA, 1) // 系統「竜人」→ 対象外
    const baseTargetBp = effectiveBp(s, "p1", target)
    const baseNonTargetBp = effectiveBp(s, "p1", nonTarget)

    const res = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS38-RV012-e2" })
    assert(res === null, `アクセル使用成功: ${res ?? ""}`)
    assert(s.players.p1.tegamoto.includes(SWAN), "アクセル発揮後に手元へ置かれる")
    assert(effectiveBp(s, "p1", target) === baseTargetBp + 3000, `対象系統はBP+3000（${effectiveBp(s, "p1", target)}）`)
    assert(effectiveBp(s, "p1", nonTarget) === baseNonTargetBp, `対象外系統はBP変化なし（${effectiveBp(s, "p1", nonTarget)}）`)
}

console.log("=== 4. BS36-XX02 ① Lv1-3 自分のネクサスすべては相手の効果を受けない（動く／動かない） ===")
{
    const s = game("pangaea-nexus-immunity")
    const pangaea = put(s, "p1", PANGAEA, 1) // Lv1
    const myNexus = putNexus(s, "p1", NEXUS, 2)
    const oppNexus = putNexus(s, "p2", NEXUS, 2)
    const p2Src = put(s, "p2", VANILLA, 1)
    s.players.p2.turnVirtualInstances.push(createInstance("BS05-076", s.turn, 0)) // ネクサスブロケイド
    refreshLevelAsOverrides(s)

    // 相手からの破壊・バウンス・コア除去・効果無効化を受けない
    resolveAction(s, "p2", p2Src, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === myNexus.instanceId), "相手の破壊効果を受けない")
    resolveAction(s, "p2", p2Src, { type: "return", nexus: "only", to: "hand", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === myNexus.instanceId), "相手のバウンス効果を受けない")
    resolveAction(s, "p2", p2Src, { type: "removeCores", from: ["nexus"], side: "opponent", target: "all", count: 1, to: "reserve" }, undefined, ["red"], "spirit")
    assert(myNexus.cores === 2, `相手のコア除去を受けない（cores=${myNexus.cores}）`)
    assert(!nexusEffectsDisabledFor(s, "p1", myNexus), "相手のネクサス効果無効化を受けない")

    // 動かない：相手のネクサスは守られない
    resolveAction(s, "p1", pangaea, { type: "destroy", nexus: "only", count: 1 }, undefined, ["blue"], "spirit")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNexus.instanceId), "相手のネクサスは通常どおり破壊される")

    // 動かない：パンゲアが場を離れると耐性は消える
    s.players.p1.field.spirits = []
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", p2Src, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.nexuses.length === 0, "パンゲア離脱後は破壊される")
}

console.log("=== 5. BS36-XX02 ② アタックステップ中のスピリット化＋Q5972・Q5973・Q5974・Q28703 ===")
{
    const s = game("pangaea-attack-step-spirit")
    const pangaea = put(s, "p1", PANGAEA, 2) // Lv2 (cores=2)
    const nx1 = putNexus(s, "p1", NEXUS, 1) // コア1→スピリット化
    const nx0 = putNexus(s, "p1", NEXUS, 0) // コア0→ネクサスのまま
    const brave = createInstance(BRAVE, s.turn, 1)
    s.players.p1.field[fieldZoneOf(brave.cardId)].push(brave)

    // アタックステップへ移行
    const toAtk = handleAction(s, "p1", { type: "nextPhase" })
    assert(toAtk === null && s.phase === "attack", `アタックステップへ移行: ${toAtk ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === nx1.instanceId), "コア1以上のネクサスはスピリット扱い")
    assert(s.players.p1.field.nexuses.some((nx) => nx.instanceId === nx0.instanceId), "コア0のネクサスはネクサスのまま")
    assert(instBaseCost(nx1) === 6, `コスト6扱い（${instBaseCost(nx1)}）`)
    assert(spiritHasFamily(s, "p1", nx1, "十冠"), "系統「十冠」を持つ")
    assert(effectiveBp(s, "p1", nx1) === 20000, `BP20000扱い（${effectiveBp(s, "p1", nx1)}）`)
    assert(instIsVanilla(nx1), "効果の記述なし扱い")

    // Q5972：スピリット扱いの間はネクサス耐性ではなくスピリット対象の効果を受ける
    const resSpirit = boardResistanceAgainst(s, "p1", nx1, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(resSpirit === null, "Q5972: スピリット化中は相手スピリットの効果を受ける")

    // Q5974：合体できない
    assert(activeConstraints(s, "p1", nx1).some((c) => c.type === "cantCombine"), "Q5974: 合体不可（cantCombine）を持つ")

    // Q28703：スピリット化ネクサスでアタック中にパンゲアがLv1へ下がると即座にネクサスへ戻り、アタッカーから外れる
    const atk = handleAction(s, "p1", { type: "attack", instanceId: nx1.instanceId })
    assert(atk === null && s.battle?.attackerInstanceId === nx1.instanceId, `スピリット化ネクサスでアタック開始: ${atk ?? ""}`)
    pangaea.cores = 1 // Lv2→Lv1
    refreshLevelAsOverrides(s)
    assert(s.players.p1.field.nexuses.some((nx) => nx.instanceId === nx1.instanceId), "Q28703: Lv1低下で即座にネクサスへ戻る")
    assert(s.battle !== null && s.battle.attackerInstanceId === "", "Q28703: アタッカー不在でバトル継続")
    // 同一バトル中にLv2へ戻って再スピリット化してもアタッカーには戻らない
    pangaea.cores = 2
    refreshLevelAsOverrides(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === nx1.instanceId), "Lv2復帰で再びスピリット化")
    assert(s.battle !== null && s.battle.attackerInstanceId === "", "Q28703: 再スピリット化してもアタッカーには戻らない")

    // Q5973：スピリット化中にコア0個になると消滅する
    nx1.cores = 0
    settleRuleProcessing(s)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === nx1.instanceId), "Q5973: コア0で消滅（場から離脱）")
    assert(!s.players.p1.field.nexuses.some((nx) => nx.instanceId === nx1.instanceId), "Q5973: ネクサスにも残らない")
    assert(s.players.p1.trashCards.includes(NEXUS), "Q5973: トラッシュへ置かれる")
}

console.log("=== 6. BS36-XX02 ③ 【封印時】Lv3 このスピリットは相手の効果を受けない（動く／動かない） ===")
{
    const s = game("pangaea-sealed-lv3")
    const pangaea = put(s, "p1", PANGAEA, 4) // Lv3
    sealLife(s, "p1")
    refreshLevelAsOverrides(s)
    const immune = boardResistanceAgainst(s, "p1", pangaea, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(immune !== null, "封印時Lv3は相手の効果を受けない")

    // 動かない：Lv2では受けない耐性が無い
    pangaea.cores = 2
    refreshLevelAsOverrides(s)
    const lv2Res = boardResistanceAgainst(s, "p1", pangaea, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(lv2Res === null, "Lv2では相手の効果を受ける")

    // 動かない：封印解除時（ソウルコアがリザーブ）はLv3でも受ける
    pangaea.cores = 4
    unsealLife(s, "p1")
    refreshLevelAsOverrides(s)
    const unsealedRes = boardResistanceAgainst(s, "p1", pangaea, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(unsealedRes === null, "非封印時はLv3でも相手の効果を受ける")
}

console.log("=== 7. BS38-RV011 ① 《封印時》場・手札・トラッシュ・デッキで系統「十冠」を得る（動く／動かない） ===")
{
    const s = game("igua-family-outside-field")
    const onField = put(s, "p1", IGUA, 1)
    s.players.p1.hand.push(IGUA)
    s.players.p1.trashCards.push(IGUA)
    const iguaCard = getCard(IGUA)

    // 動かない：非封印時はどのゾーンでも「十冠」を持たない
    unsealLife(s, "p1")
    assert(!spiritHasFamily(s, "p1", onField, "十冠"), "非封印時：場で十冠を持たない")
    assert(!cardHasFamily(s, "p1", iguaCard, "十冠"), "非封印時：場の外で十冠を持たない")
    assert(!matchesPick(IGUA, { family: "十冠" }, undefined, undefined, s, "p1"), "非封印時：matchesPick で十冠に一致しない")

    // 動く：封印時は場・手札・トラッシュ・デッキ（matchesPick）のすべてで「十冠」を持つ
    sealLife(s, "p1")
    assert(spiritHasFamily(s, "p1", onField, "十冠"), "封印時：場で十冠を持つ")
    assert(cardHasFamily(s, "p1", iguaCard, "十冠"), "封印時：場の外で十冠を持つ")
    assert(matchesPick(IGUA, { family: "十冠" }, undefined, undefined, s, "p1"), "封印時：matchesPick で十冠に一致する")
    assert(matchesPick(IGUA, { familyAll: ["星魂", "十冠"] }, undefined, undefined, s, "p1"), "封印時：元系統＋十冠の両立")
}

console.log("=== 8. BS38-RV011 ② Lv1-2 色とシンボルを赤としても扱う（Q6174・Q6175） ===")
{
    const s = game("igua-color-symbol")
    const igua = put(s, "p1", IGUA, 1)
    refreshLevelAsOverrides(s)
    // Q6174：白かつ赤
    assert(instHasColor(igua, "white"), "Q6174: 白を持つ")
    assert(instHasColor(igua, "red"), "Q6174: 赤としても扱う")
    // Q6175：軽減[赤, 白]のカード（イグア・バギー自身：コスト1・軽減赤1白1）でも1体で1色分しか軽減できない
    const redWhiteCost3 = getCard("BS37-055") // コスト3・軽減があるカード、あるいはイグア(コスト1・軽減赤1白1)
    const effIgua = effectiveCost(s, "p1", getCard(IGUA))
    assert(effIgua === 0, `コスト1軽減赤1白1は1軽減で0（${effIgua}）`)
    // コスト4・軽減[赤, 白]相当：赤1白1を持つ別カードで検証
    const redWhiteCard = { ...getCard(IGUA), cost: 3, reduction: ["red", "white"] as ("red" | "white")[] }
    const eff = effectiveCost(s, "p1", redWhiteCard)
    assert(eff === 2, `Q6175: 赤白両軽減でも1体で1軽減のみ（3-1=2、実測=${eff}）`)
    void redWhiteCost3
}

console.log("✅ part1631 全チェック通過")
