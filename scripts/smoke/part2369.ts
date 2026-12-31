// smoke パート2369（超煌臨編：SJ19-02 カオティック・キマイラガンと置かれたスピリットカードから効果・シンボルを得る仕組み 2/2）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
} from "./helpers"
import type { CardInstance, GameState } from "./helpers"
import { ALL_CARDS, createInstance as makeInst } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides, recordTimed } from "../../server/src/logic/state/continuous"
import { isVirtualSource, instanceSymbolCount, instHasCost } from "../../shared/rules"
import { attachBrave } from "../../server/src/logic/brave"

const KIMERA = "SJ19-02" // カオティック・キマイラガン（6色・コスト7・Lv1:1/Lv2:3/Lv3:4/Lv4:13・神シンボル）
const CHAOS = "SJ19-03" // 創界神カオス
const SAGIT = "BS38-RVX01" // 光龍騎神サジット・アポロドラゴン（赤1色・コスト8・光導/星竜/神皇）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤1色・コスト1・バニラ）
const SIMPLE_DRAW = "BS01-034" // バイ・パイソン（紫・シンボル1・Lv1-3 アタック時1ドロー）
const LV2_DRAW = "BS03-019" // 魔界軍師ヘルミア（紫・シンボル1・Lv2-3 アタック時1ドロー）
const ONCE_ACTIVATED = "BS42-020" // 妖の伝承者アラネイア（フラッシュ起動 oncePerTurn、各枚1回ずつ）
const YOJA_SPIRIT = ALL_CARDS.find((c) => c.type === "spirit" && c.family.includes("妖蛇") && c.cardId !== ONCE_ACTIVATED)!.cardId
const ATTACK_START = "BS14-011" // 焔竜魔皇マ・グー（step attack own）
const KOURIN_ADD_ATTACK = "BS43-010" // 煌臨元追加（Lv2-3 アタック時 皇獣をselfの下に追加）
const ON_KOURIN_DRAW = "BS40-019" // 魔界騎士ジャズワース（onKourin 1ドロー）
const ONCE_GAME_NAME = "BS44-X05" // 水の熾天使ミレディエル（onAttack oncePerGameByName）
const LENT_ONLY_CARD = "BS02-060" // 道化師クラン（lentOnly: true の alsoCostGrant を持つ）
const WHILE_COMBINED_DRAW = "BS39-004" // シューティングゼブラー（whileCombined onAttack 1ドロー）
const RETURN_STAY_AUTO = "BS41-RV009" // reviveOnDestroy(scope:"self", alsoOnReturn:"leave", levels:[3], 非任意)
const RETURN_STAY_OPT = "BS41-030" // reviveOnDestroy(scope:"self", alsoOnReturn:"leave", levels:[1,2], 任意・ボイド1コア)
const SPIRIT_KOURIN = "BS40-008" // 煌速龍マッハドラゴン（スピリット《煌臨：コスト3以上》）
const ULT_KOURIN = "BS46-078" // アルティメット《煌臨：天霊＆コスト2以上》（スピリットに煌臨）

const KOJU_SPIRIT = ALL_CARDS.find((c) => c.type === "spirit" && c.family.includes("皇獣") && c.effects.length === 0)?.cardId
    ?? ALL_CARDS.find((c) => c.type === "spirit" && c.family.includes("皇獣"))!.cardId
const TENREI_SPIRIT = ALL_CARDS.find((c) => c.type === "spirit" && c.family.includes("天霊") && c.cost >= 2)?.cardId!
const BRAVE_FOR_KIMERA = "BS10-068"

function makeBoard(seed: string, kimeraCores = 3, interactive = false): { s: GameState; kimera: CardInstance } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA_RED]: 25 }, p2: { [VANILLA_RED]: 25 } })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.hand = []
    s.players.p1.reserve = 10
    s.players.p2.hand = []
    s.players.p2.reserve = 10
    const kimera = putOnField(s, "p1", KIMERA, kimeraCores)
    refreshLevelAsOverrides(s)
    return { s, kimera }
}

function finishBattle(s: GameState): void {
    for (let guard = 0; guard < 30 && (s.battle !== null || s.pendingChoice !== null); guard++) {
        if (s.pendingChoice) {
            const c = s.pendingChoice
            if (c.kind === "option") {
                const opt = c.options?.[0]
                if (opt !== undefined) handleAction(s, c.pid, { type: "resolveChoice", option: opt })
                else break
            } else if (c.kind === "card") {
                const ci = c.cardIndices?.[0]
                if (ci !== undefined) handleAction(s, c.pid, { type: "resolveChoice", cardIndex: ci })
                else break
            } else {
                const tid = c.candidates[0]
                if (tid !== undefined) handleAction(s, c.pid, { type: "resolveChoice", instanceId: tid })
                else break
            }
            continue
        }
        if (s.isFlashTiming) {
            handleAction(s, s.priorityPlayer, { type: "pass" })
            continue
        }
        if (s.battle !== null) {
            const err = handleAction(s, "p2", { type: "takeLife" })
            if (err !== null) break
            continue
        }
        break
    }
}

console.log("=== 1. SJ19-02 1つ目（置いて1ドロー）と2つ目（0枚・1枚・2枚） ===")
{
    // 1つ目：アタックステップ開始時に手札から対象カードを置いて1ドロー
    const { s } = makeBoard("sj19-02-e1", 1, true)
    s.phase = "main"
    s.players.p1.hand = [SAGIT]
    const err = handleAction(s, "p1", { type: "nextPhase" })
    assert(err === null, `main→attack エラーなし: ${err}`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "e1の任意確認が出る")
    // 同時誘発（e1 と e2）の順番選択か e1 確認かを進める
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "option") {
            const pick = c.options?.find((o) => o.includes("1枚ドロー") || o.includes("置く") || o === "発動する" || o === "はい") ?? c.options?.[0]
            if (pick !== undefined) handleAction(s, c.pid, { type: "resolveChoice", option: pick })
        } else if (c.kind === "card") {
            const ci = c.cardIndices?.[0]
            if (ci !== undefined) handleAction(s, c.pid, { type: "resolveChoice", cardIndex: ci })
        }
    }
    assert(s.players.p1.kimeraCards.includes(SAGIT), "手札のサジットが kimeraCards に置かれた")
    assert(s.players.p1.hand.length === 1, "1枚ドローした")

    // 2つ目：0枚なら何も起きない（確認も出ない）
    const { s: s0 } = makeBoard("sj19-02-e2-0", 1, true)
    s0.phase = "main"
    const chaos0 = createInstance(CHAOS, 1, 4)
    s0.players.p1.field.grandwalkers.push(chaos0)
    handleAction(s0, "p1", { type: "nextPhase" })
    assert(s0.pendingChoice === null, "0枚のときは2コア確認が出ない")
    assert(s0.players.p1.turnVirtualInstances.length === 0, "0枚のときは仮想発生源なし")

    // 2つ目：1枚なら創界神にコアがあっても2枚確認を出さず1枚得る
    const { s: s1, kimera: k1 } = makeBoard("sj19-02-e2-1", 1, true)
    s1.phase = "main"
    s1.players.p1.kimeraCards = [SIMPLE_DRAW]
    const chaos1 = createInstance(CHAOS, 1, 4)
    s1.players.p1.field.grandwalkers.push(chaos1)
    handleAction(s1, "p1", { type: "nextPhase" })
    assert(s1.pendingChoice === null, "1枚のときは2コア確認を出さずに1枚得る")
    assert(s1.players.p1.turnVirtualInstances.length === 1, "1枚得た")
    assert(s1.players.p1.turnVirtualInstances[0]!.cores === 0, "得た発生源のコアは0個")
    assert(chaos1.cores === 4, "創界神のコアは減っていない")
    assert(instanceSymbolCount(k1) === 2, "神1+紫1=2シンボル")

    // 2つ目：2枚＋創界神2コアありなら確認が出て、払えば2枚・断れば1枚
    const { s: s2a, kimera: k2a } = makeBoard("sj19-02-e2-2a", 1, true)
    s2a.phase = "main"
    s2a.players.p1.kimeraCards = [SIMPLE_DRAW, LV2_DRAW]
    const chaos2a = createInstance(CHAOS, 1, 4)
    s2a.players.p1.field.grandwalkers.push(chaos2a)
    handleAction(s2a, "p1", { type: "nextPhase" })
    assert(s2a.pendingChoice !== null, "2枚＋創界神2コアで確認が出る")
    const opt2a = s2a.pendingChoice!.options![0]!
    handleAction(s2a, "p1", { type: "resolveChoice", option: opt2a })
    assert(chaos2a.cores === 2 && k2a.cores === 3, "創界神から2コアをキマイラガンへ移した")
    assert(s2a.players.p1.turnVirtualInstances.length === 2, "2枚分の効果を得た")
    assert(instanceSymbolCount(k2a) === 3, "神1+紫1+紫1=3シンボル")

    const { s: s2b, kimera: k2b } = makeBoard("sj19-02-e2-2b", 1, true)
    s2b.phase = "main"
    s2b.players.p1.kimeraCards = [SIMPLE_DRAW, LV2_DRAW]
    const chaos2b = createInstance(CHAOS, 1, 4)
    s2b.players.p1.field.grandwalkers.push(chaos2b)
    handleAction(s2b, "p1", { type: "nextPhase" })
    assert(s2b.pendingChoice !== null, "確認が出る")
    const opt2bDecline = s2b.pendingChoice!.options![1]!
    handleAction(s2b, "p1", { type: "resolveChoice", option: opt2bDecline })
    // 断ると1枚指定になる（2枚あるので選択待ち）
    if (s2b.pendingChoice) {
        const opt2bPick = s2b.pendingChoice.options![0]!
        handleAction(s2b, "p1", { type: "resolveChoice", option: opt2bPick })
    }
    assert(chaos2b.cores === 4 && k2b.cores === 1, "断ったのでコアは動いていない")
    assert(s2b.players.p1.turnVirtualInstances.length === 1, "断ったので1枚だけ得た")
}

console.log("=== 2. Q18805: 指定後に置いたカードが取り除かれても効果・シンボルは残る ===")
{
    const { s, kimera } = makeBoard("sj19-02-q18805", 1)
    s.players.p1.kimeraCards = [SIMPLE_DRAW]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    s.players.p1.kimeraCards = []
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(kimera) === 2, "取り除かれた後も追加シンボルが残る")
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    assert(s.players.p1.hand.length === 1, "取り除かれた後も得たアタック時ドローが発揮する")
}

console.log("=== 3. Q18806: 同じカード2枚で2回分＋ターンに1回は各枚1回ずつ ===")
{
    const { s, kimera } = makeBoard("sj19-02-q18806-dup", 1)
    s.players.p1.kimeraCards = [SIMPLE_DRAW, SIMPLE_DRAW]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 2 })
    assert(instanceSymbolCount(kimera) === 3, "同じカード2枚でシンボルが+2")
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    assert(s.players.p1.hand.length === 2, "同じカード2枚のアタック時ドローが2回発揮")

    // ターンに1回（BS42-020 フラッシュ起動：2枚それぞれ1回ずつ使え、2回目は拒否される）
    const { s: s2, kimera: k2 } = makeBoard("sj19-02-q18806-once", 4)
    s2.players.p1.trashCards = [YOJA_SPIRIT, YOJA_SPIRIT, YOJA_SPIRIT]
    s2.players.p1.kimeraCards = [ONCE_ACTIVATED, ONCE_ACTIVATED]
    resolveAction(s2, "p1", k2, { type: "gainPlacedSpiritEffects", count: 2 })
    assert(s2.players.p1.turnVirtualInstances.length === 2, "2枚の仮想発生源")
    const [v0, v1] = s2.players.p1.turnVirtualInstances
    assert(v0!.instanceId !== v1!.instanceId, "別の instanceId でターン1回を別々に数える")
    handleAction(s2, "p1", { type: "attack", instanceId: k2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const e0a = handleAction(s2, "p1", { type: "activateAbility", instanceId: v0!.instanceId, effectId: "BS42-020-e1" })
    assert(e0a === null, `1枚目のターン1回起動が通る: ${e0a}`)
    handleAction(s2, "p2", { type: "pass" })
    const e0b = handleAction(s2, "p1", { type: "activateAbility", instanceId: v0!.instanceId, effectId: "BS42-020-e1" })
    assert(e0b !== null, "1枚目の2回目はターン1回で拒否される")
    const e1a = handleAction(s2, "p1", { type: "activateAbility", instanceId: v1!.instanceId, effectId: "BS42-020-e1" })
    assert(e1a === null, `2枚目のターン1回起動が通る: ${e1a}`)
    handleAction(s2, "p2", { type: "pass" })
    const e1b = handleAction(s2, "p1", { type: "activateAbility", instanceId: v1!.instanceId, effectId: "BS42-020-e1" })
    assert(e1b !== null, "2枚目の2回目はターン1回で拒否される")
}

console.log("=== 4. Q18801: Lv条件とアタック中のLv変化（コア移動・Lv変更効果） ===")
{
    const { s, kimera } = makeBoard("sj19-02-q18801", 1)
    s.players.p1.kimeraCards = [LV2_DRAW]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    assert(s.players.p1.turnVirtualInstances[0]!.lentHostLevel === 1, "Lv1として同期")
    // Lv1のままアタック → Lv2-3効果は発揮しない
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    finishBattle(s)
    assert(s.players.p1.hand.length === 0, "Lv1ではLv2効果は発揮しない")

    // コアを3個にしてLv2へ → refreshLevelAsOverrides 1か所で lentHostLevel が2に追従
    kimera.isRested = false
    kimera.cores = 3
    refreshLevelAsOverrides(s)
    assert(s.players.p1.turnVirtualInstances[0]!.lentHostLevel === 2, "コア増加後に lentHostLevel=2 に追従")
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    finishBattle(s)
    assert(s.players.p1.hand.length === 1, "Lv2になった直後に得たLv2効果が発揮した")

    // Lv変更効果（timedEffect levelAs: 2）でコア1個のままLv2に → lentHostLevel が2に追従
    const { s: s2, kimera: k2 } = makeBoard("sj19-02-q18801-lv-eff", 1)
    s2.players.p1.kimeraCards = [LV2_DRAW]
    resolveAction(s2, "p1", k2, { type: "gainPlacedSpiritEffects", count: 1 })
    assert(s2.players.p1.turnVirtualInstances[0]!.lentHostLevel === 1, "初期Lv1")
    recordTimed(s2, { ownerPid: "p1", target: { kind: "instance", instanceId: k2.instanceId }, until: "turn", content: [{ type: "level", set: 2 }] })
    refreshLevelAsOverrides(s2)
    assert(s2.players.p1.turnVirtualInstances[0]!.lentHostLevel === 2, "Lv変更効果で lentHostLevel=2 に追従")
    handleAction(s2, "p1", { type: "attack", instanceId: k2.instanceId })
    finishBattle(s2)
    assert(s2.players.p1.hand.length === 1, "Lv変更効果で得たLv2効果が発揮した")
}

console.log("=== 5. Q18803: 『自分のアタックステップ開始時』効果はその回は発揮しない ===")
{
    const { s } = makeBoard("sj19-02-q18803", 4)
    s.phase = "main"
    s.players.p1.kimeraCards = [ATTACK_START]
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.turnVirtualInstances.length === 1, "マ・グーの効果を得た")
    assert(!s.log.some((l) => l.includes(getCard(ATTACK_START).name) && l.includes("発動")), "その回の『自分のアタックステップ開始時』効果は発揮しない")
    assert(s.players.p1.hand.length === handBefore, "手札が増えていない")
}

console.log("=== 6. Q18802: 《煌臨》を持たないスピリットが得た煌臨元追加効果は追加できない ===")
{
    const { s, kimera } = makeBoard("sj19-02-q18802", 4)
    const koju = putOnField(s, "p1", KOJU_SPIRIT, 3)
    s.players.p1.kimeraCards = [KOURIN_ADD_ATTACK]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    finishBattle(s)
    assert((kimera.kourinOrigins ?? []).length === 0, "《煌臨》を持たないキマイラガンには煌臨元を追加できない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === koju.instanceId), "皇獣スピリットは場に残ったまま")
}

console.log("=== 7. Q18807: スピリットを《煌臨》すると引き継ぎ＋得ていた『煌臨時』も発揮する ===")
{
    const { s, kimera } = makeBoard("sj19-02-q18807", 4)
    s.players.p1.kimeraCards = [ON_KOURIN_DRAW]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    assert(instanceSymbolCount(kimera) === 2, "煌臨前：シンボル2")
    s.players.p1.hand = [SPIRIT_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: kimera.instanceId })
    assert(err === null, `スピリット《煌臨》成功: ${err}`)
    assert(kimera.cardId === SPIRIT_KOURIN, "スピリットが重なった")
    assert(s.players.p1.turnVirtualInstances.length === 1, "得た効果を引き継いでいる")
    assert(instanceSymbolCount(kimera) >= 2, "得たシンボルを引き継いでいる")
    assert(s.players.p1.hand.length >= 1, "得ていた『このスピリットの煌臨時』ドローが発揮した")
}

console.log("=== 8. Q18808: アルティメットを《煌臨》すると得た効果・シンボルは消える ===")
{
    const { s } = makeBoard("sj19-02-q18808", 4)
    const host = putOnField(s, "p1", TENREI_SPIRIT, 4)
    s.players.p1.kimeraCards = [SIMPLE_DRAW]
    resolveAction(s, "p1", host, { type: "gainPlacedSpiritEffects", count: 1 })
    assert(s.players.p1.turnVirtualInstances.length === 1 && instanceSymbolCount(host) >= 2, "煌臨前は効果・シンボルあり")
    s.players.p1.hand = [ULT_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `アルティメット《煌臨》成功: ${err}`)
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === host.instanceId), "アルティメットに移った")
    assert(s.players.p1.turnVirtualInstances.length === 0, "アルティメット《煌臨》で得た仮想発生源は消える")
    assert(s.timedEffects.every((r) => !r.content.some((c) => c.type === "symbolAdd")), "アルティメット《煌臨》で得た追加シンボルも消える")
}

console.log("=== 9. Q18809: ゲームに1回（同名）の効果は既に使っていたら発揮できない ===")
{
    const { s, kimera } = makeBoard("sj19-02-q18809", 4)
    s.players.p1.kimeraCards = [ONCE_GAME_NAME]
    s.players.p1.usedOncePerGameNames = [getCard(ONCE_GAME_NAME).name]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    finishBattle(s)
    assert(s.players.p1.deck.length === deckBefore, "同名ゲーム1回使用済みなので発揮しない")
}

console.log("=== 10. lentOnly を持つカードを得させても働かない ===")
{
    const { s, kimera } = makeBoard("sj19-02-lentonly", 4)
    s.players.p1.kimeraCards = [LENT_ONLY_CARD]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    const v = s.players.p1.turnVirtualInstances[0]!
    assert(!isVirtualSource(v), "lentSpiritHostId つきの仮想発生源は isVirtualSource=false")
    // BS02-060 の lentOnly は alsoCostGrant(コスト+1扱いなど)。通常スピリットに lentOnly 効果が乗っていないこと
    const other = putOnField(s, "p1", VANILLA_RED, 1)
    refreshLevelAsOverrides(s)
    assert(!instHasCost(other, 2), "BS02-060 の lentOnly 効果は働いていない")
}

console.log("=== 11. ターンの終わりに得た効果とシンボルが消える ===")
{
    const { s, kimera } = makeBoard("sj19-02-turnend", 3)
    s.players.p1.kimeraCards = [SIMPLE_DRAW]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    assert(s.players.p1.turnVirtualInstances.length === 1 && instanceSymbolCount(kimera) === 2, "ターン中は効果・シンボルあり")
    handleAction(s, "p1", { type: "endTurn" })
    assert(s.players.p1.turnVirtualInstances.length === 0, "ターン終了で仮想発生源が消える")
    assert(instanceSymbolCount(kimera) === 1, "ターン終了で追加シンボルが消える")
}

console.log("=== 12. キマイラガンが場を離れたら得た効果とシンボルが残らない ===")
{
    const { s, kimera } = makeBoard("sj19-02-leave", 3)
    s.players.p1.kimeraCards = [SIMPLE_DRAW]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    assert(s.players.p1.turnVirtualInstances.length === 1, "離脱前はあり")
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== kimera.instanceId)
    refreshLevelAsOverrides(s)
    assert(s.players.p1.turnVirtualInstances.length === 0, "キマイラガン離脱で仮想発生源が消える")
    assert(s.timedEffects.length === 0, "キマイラガン離脱で追加シンボル記録も消える")
}

console.log("=== 13. 得た【合体時】効果はキマイラガンが合体しているときだけ働く ===")
{
    const { s, kimera } = makeBoard("sj19-02-whilecombined", 4)
    s.players.p1.kimeraCards = [WHILE_COMBINED_DRAW]
    resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    // 非合体でアタック → 発揮しない
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    finishBattle(s)
    assert(s.players.p1.hand.length === 0, "非合体では得た【合体時】効果は発揮しない")

    // ブレイヴと合体してアタック → 発揮する
    kimera.isRested = false
    const brave = makeInst(BRAVE_FOR_KIMERA, s.turn, 0)
    attachBrave(s, "p1", kimera, brave)
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
    finishBattle(s)
    assert(s.players.p1.hand.length === 2, "合体中は得た【合体時】効果が発揮する（2枚ドロー）")
}

console.log("=== 14. 得た「手札に戻る代わりに残る」（alsoOnReturn）と Lv 不一致で戻される場面 ===")
{
    // 非任意（bounceGate.ts）：BS41-RV009 は Lv3 のみ残る
    const { s: sAutoOk, kimera: kAutoOk } = makeBoard("sj19-02-return-auto-ok", 4)
    const oppAutoOk = putOnField(sAutoOk, "p2", VANILLA_RED, 1)
    sAutoOk.players.p1.kimeraCards = [RETURN_STAY_AUTO]
    resolveAction(sAutoOk, "p1", kAutoOk, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(sAutoOk, "p2", oppAutoOk, { type: "return", to: "hand", count: 1 })
    assert(sAutoOk.players.p1.field.spirits.some((x) => x.instanceId === kAutoOk.instanceId), "Lv3なら得た非任意alsoOnReturnで手札に戻されず場に残る")
    assert(kAutoOk.isRested === true, "疲労状態で残った")

    const { s: sAutoNg, kimera: kAutoNg } = makeBoard("sj19-02-return-auto-ng", 1)
    const oppAutoNg = putOnField(sAutoNg, "p2", VANILLA_RED, 1)
    sAutoNg.players.p1.kimeraCards = [RETURN_STAY_AUTO]
    resolveAction(sAutoNg, "p1", kAutoNg, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(sAutoNg, "p2", oppAutoNg, { type: "return", to: "hand", count: 1 })
    assert(!sAutoNg.players.p1.field.spirits.some((x) => x.instanceId === kAutoNg.instanceId), "Lv1（対象Lv外）なので手札に戻される")
    assert(sAutoNg.players.p1.hand.includes(KIMERA), "手札に戻った")

    // 任意（bounceStayChoice.ts）：BS41-030 は Lv1-2 のみボイドからコア1個で残る
    const { s: sOptOk, kimera: kOptOk } = makeBoard("sj19-02-return-opt-ok", 3)
    const oppOptOk = putOnField(sOptOk, "p2", VANILLA_RED, 1)
    sOptOk.players.p1.kimeraCards = [RETURN_STAY_OPT]
    resolveAction(sOptOk, "p1", kOptOk, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(sOptOk, "p2", oppOptOk, { type: "return", to: "hand", count: 1 })
    assert(sOptOk.players.p1.field.spirits.some((x) => x.instanceId === kOptOk.instanceId), "Lv2なら得た任意alsoOnReturnで手札に戻されず場に残る")
    assert(kOptOk.cores === 4 && kOptOk.isRested === true, "ボイドからコア1個が置かれて疲労状態で残った")

    const { s: sOptNg, kimera: kOptNg } = makeBoard("sj19-02-return-opt-ng", 4)
    const oppOptNg = putOnField(sOptNg, "p2", VANILLA_RED, 1)
    sOptNg.players.p1.kimeraCards = [RETURN_STAY_OPT]
    resolveAction(sOptNg, "p1", kOptNg, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(sOptNg, "p2", oppOptNg, { type: "return", to: "hand", count: 1 })
    assert(!sOptNg.players.p1.field.spirits.some((x) => x.instanceId === kOptNg.instanceId), "Lv3（Lv1-2効果の対象外）なので手札に戻される")
    assert(sOptNg.players.p1.hand.includes(KIMERA), "手札に戻った")
}

console.log("=== 15. 置ける系統（古竜/星竜/光導/戦竜/武竜/神皇）・赤1色/緑1色の全スピリットで例外が出ないことの確認 ===")
{
    const PLACEABLE_FAMILIES = new Set(["古竜", "星竜", "光導", "戦竜", "武竜", "神皇"])
    const targetSpirits = ALL_CARDS.filter(
        (c) =>
            c.type === "spirit" &&
            c.colors.length === 1 &&
            (c.colors[0] === "red" || c.colors[0] === "green") &&
            c.family.some((f) => PLACEABLE_FAMILIES.has(f)),
    )
    const t0 = Date.now()
    let tested = 0
    for (const c of targetSpirits) {
        const s = createGame(`all-${tested}`, { p1: "アキラ", p2: "ユウキ" }, { p1: { [VANILLA_RED]: 5 }, p2: { [VANILLA_RED]: 5 } })
        s.interactiveTargets = false
        s.turn = 3
        s.turnPlayer = "p1"
        s.phase = "attack"
        s.players.p1.hand = [VANILLA_RED]
        s.players.p1.reserve = 5
        s.players.p2.hand = [VANILLA_RED]
        s.players.p2.reserve = 5
        const kimera = putOnField(s, "p1", KIMERA, 4)
        putOnField(s, "p2", VANILLA_RED, 1)
        s.players.p1.kimeraCards = [c.cardId]
        refreshLevelAsOverrides(s)
        try {
            resolveAction(s, "p1", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
            if (s.players.p1.field.spirits.some((x) => x.instanceId === kimera.instanceId) && !kimera.isRested) {
                handleAction(s, "p1", { type: "attack", instanceId: kimera.instanceId })
            }
            finishBattle(s)
            if (s.winner === null && s.turnPlayer === "p1" && s.phase === "attack") {
                handleAction(s, "p1", { type: "endTurn" })
            }
        } catch (err) {
            throw new Error(`カード ${c.cardId} (${c.name}) で例外: ${err instanceof Error ? err.stack ?? err.message : String(err)}`)
        }
        tested++
    }
    const sec = ((Date.now() - t0) / 1000).toFixed(2)
    console.log(`対象スピリット ${tested} 枚 OK（所要時間: ${sec} 秒）`)
}

console.log("✅ part2369 すべて通過")
