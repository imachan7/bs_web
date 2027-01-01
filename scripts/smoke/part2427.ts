// smoke パート2427（BS52-t5 8枚＋部品 F52B-2/11/15/17/18/20/22・Q23110）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    putOnField,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { addCount } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { currentLevel, instanceSymbolCount, canPayGrandwalkerSkill } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { validateActivateAbility, validateBlock, validateCastMagic } from "../../server/src/logic/RuleValidator"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非起幻・BP1000）
const RED_C3 = "BS01-008" // リザードマン（赤・コスト3・非起幻）
const RED_C4 = "BS01-011" // ドラグノ偵察兵（赤・コスト4・非起幻）
const RED_KIGEN_C3 = "SD55-002" // 道化竜メルトドラゴン（赤・コスト3・起幻）
const BLUE_VANILLA = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・非起幻）
const BLUE_KIGEN_C3 = "BS52-059" // フォッシル・ゴレム（青・コスト3・起幻）
const BLUE_TENSEI_SPIRIT = "BS52-057" // 巨人少年アルヴァ（青・コスト4・起幻・転醒カード表）
const BLUE_TENSEI_NEXUS = "BS52-065" // 大海門（青・コスト3・起幻・転醒ネクサス表）
const RED_TENSEI_NEXUS = "BS52-060" // 決闘者たちの戦場（赤・コスト3・起幻・転醒ネクサス表）
const PURPLE_TENSEI_NEXUS = "BS52-061" // 魔界の決戦場（紫・コスト3・起幻・転醒ネクサス表・軽減不可効果持ち）
const GREEN_TENSEI_NEXUS = "BS52-062" // 命の果実 -原種-（緑・コスト4・起幻・転醒ネクサス表）
const GREEN_KIGEN_SPIRIT = "BS52-RV007" // 選ばれし探索者アレックス（緑・起幻）
const GREEN_ARMOR_SPIRIT = "BS52-X04" // 角醒皇ユニコーン・テイカー（超重装甲:紫/緑/白）
const BLUE_ARMOR_SPIRIT = "BS13-030" // リーサルウェポンドラゴン（重装甲:青）
const WHITE_KIGEN_SPIRIT = "BS52-032" // 小氷姫クラーラ（白・コスト4・起幻）
const WHITE_NON_KIGEN_SPIRIT = "BS01-058" // 氷盾の守護者オーシン（白・非起幻）
const YELLOW_DOMA_C6 = "BS08-X33" // 堕天使ミカファール（黄・導魔・コスト8）
const YELLOW_DOMA_C4 = "BS10-045" // 闇魔女サブリナ（黄・導魔・コスト4）
const BLUE_MONO_MAGIC = "BS03-141" // ビルドアップ（青1色・フラッシュマジック）
const RED_MONO_MAGIC = "BS01-114" // バスタースピア（赤1色・フラッシュマジック）
const BLUE_RED_MAGIC = "BS52-X09" // ゴッドブレイク（青+赤・多色フラッシュマジック）
const WHITE_MAGIC = "BS33-079" // 白晶防壁（白1色・フラッシュマジック）
const PURPLE_MAGIC = "BS01-125" // デッドリィバランス（紫1色・フラッシュマジック）
const GREEN_MAGIC = "BS01-130" // ソーンプリズン（緑1色・フラッシュマジック）
const HAND_IMMUNE_NEXUS = "BS14-082" // 五角形の砦（自分の手札は相手の効果を受けない）
const KAIHOU_SPIRIT = "BS51-X01" // 天照龍神グラン・テラス（【天照界放：1】コア移動0個でも発揮）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神）
const BRAVE_C4 = "BS10-065" // ヘッジボルグ（コスト4・合体条件コスト4以上・ブレイヴ）
const REMAIN_SPIRIT = "BS25-009" // 冥騎獅アロケイン（コスト4・破壊時フィールドに残る）
const PURPLE_VANILLA = "BS01-029" // スカルピオーネ（紫・コスト1・非起幻）

function resolveByCard(state: GameState, pid: PlayerId, self: CardInstance | null, action: Parameters<typeof resolveAction>[3], cardId: string): void {
    const c = getCard(cardId)
    resolveAction(state, pid, self, action, undefined, c.colors, c.type, undefined, undefined, c.cardId)
}

function setup(phase: GameState["phase"] = "main", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("bs52t5", { p1: "P1", p2: "P2" }, { p1: { [RED_VANILLA]: 15 }, p2: { [RED_VANILLA]: 15 } })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.deck = Array.from({ length: 15 }, () => RED_VANILLA)
    s.players.p2.deck = Array.from({ length: 15 }, () => RED_VANILLA)
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.interactiveTargets = true
    return s
}

function putSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = putOnField(state, pid, cardId, cores)
    refreshLevelAsOverrides(state)
    return inst
}

function putNexus(state: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = putOnField(state, pid, cardId, cores)
    refreshLevelAsOverrides(state)
    return inst
}

function putGrandwalker(state: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = putOnField(state, pid, cardId, cores)
    refreshLevelAsOverrides(state)
    return inst
}

function summonFromHand(state: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    state.players[pid].hand.push(cardId)
    const idx = state.players[pid].hand.length - 1
    const beforeIds = new Set(state.players[pid].field.spirits.map((sp) => sp.instanceId))
    act(state, pid, { type: "summon", handIndex: idx, cores })
    const created = state.players[pid].field.spirits.find((sp) => !beforeIds.has(sp.instanceId))
    assert(created !== undefined, `${cardId} の召喚に成功`)
    return created!
}

function deployFromHand(state: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    state.players[pid].hand.push(cardId)
    const idx = state.players[pid].hand.length - 1
    const beforeIds = new Set([
        ...state.players[pid].field.nexuses.map((n) => n.instanceId),
        ...state.players[pid].field.grandwalkers.map((g) => g.instanceId),
    ])
    act(state, pid, { type: "setNexus", handIndex: idx, cores })
    const created = [
        ...state.players[pid].field.nexuses,
        ...state.players[pid].field.grandwalkers,
    ].find((n) => !beforeIds.has(n.instanceId))
    assert(created !== undefined, `${cardId} の配置に成功`)
    return created!
}

function acceptChoice(state: GameState, pid: PlayerId): void {
    const pc = state.pendingChoice
    assert(pc !== null && pc.pid === pid, `${pid} に選択待ちがある`)
    if (pc!.orderPick) {
        act(state, pid, { type: "resolveChoice", order: [...pc!.orderPick.keys] })
    } else if (pc!.kind === "option") {
        const opt = pc!.options?.[0]
        assert(opt !== undefined, "option 候補がある")
        if (opt === undefined) throw new Error("option 候補がない")
        act(state, pid, { type: "resolveChoice", option: opt })
    } else if (pc!.kind === "card") {
        const idx = pc!.cardIndices?.[0]
        assert(idx !== undefined, "card 候補がある")
        if (idx === undefined) throw new Error("card 候補がない")
        act(state, pid, { type: "resolveChoice", cardIndex: idx })
    } else if (pc!.kind === "target") {
        const tid = pc!.candidates?.[0]
        assert(tid !== undefined, "target 候補がある")
        if (tid === undefined) throw new Error("target 候補がない")
        act(state, pid, { type: "resolveChoice", instanceId: tid })
    } else {
        act(state, pid, { type: "resolveChoice" })
    }
}

function declineChoice(state: GameState, pid: PlayerId): void {
    const pc = state.pendingChoice
    assert(pc !== null && pc.pid === pid, `${pid} に断れる選択待ちがある`)
    if (pc!.kind === "option" && pc!.options && pc!.options.length >= 2) {
        const noOpt = pc!.options.find((o) => o.includes("しない") || o.includes("いいえ") || o.includes("残さない") || o.includes("破棄"))
        if (noOpt !== undefined) {
            act(state, pid, { type: "resolveChoice", option: noOpt })
            return
        }
    }
    act(state, pid, { type: "resolveChoice" })
}

function acceptAllPending(state: GameState, pid: PlayerId): void {
    let guard = 0
    while (state.pendingChoice && state.pendingChoice.pid === pid && guard++ < 10) {
        acceptChoice(state, pid)
    }
}

// =========================================================================
// 1. BS52-051 パイオニア 異海人ドルフィーナ（F52B-2 + F52B-22）
// =========================================================================
function testBS52_051(): void {
    // 1a. Lv1 召喚時：3枚オープン→ヴィーナ1枚＋起幻・青1枚を手札、残り1枚破棄（Lv1なのでe2は不発）
    {
        const s = setup("main", "p1")
        s.players.p1.deck = ["BS52-X08", BLUE_KIGEN_C3, BLUE_TENSEI_SPIRIT, RED_VANILLA]
        summonFromHand(s, "p1", "BS52-051", 1)
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "051-1a: 任意オープンの確認が出る")
        acceptChoice(s, "p1")
        acceptAllPending(s, "p1")
        assert(s.players.p1.hand.includes("BS52-X08"), "051-1a: 導きの少女ヴィーナを手札に加えた")
        assert(s.players.p1.hand.includes(BLUE_KIGEN_C3), "051-1a: 起幻・青カードを手札に加えた")
        assert(s.players.p1.trashCards.includes(BLUE_TENSEI_SPIRIT), "051-1a: Lv1では青転醒カードは追加回収されず破棄")
    }
    // 1b. Lv1 オープンしない選択でデッキ不動
    {
        const s = setup("main", "p1")
        s.players.p1.deck = ["BS52-X08", BLUE_KIGEN_C3, RED_VANILLA]
        summonFromHand(s, "p1", "BS52-051", 1)
        assert(s.pendingChoice !== null, "051-1b: 確認が出る")
        declineChoice(s, "p1")
        assert(s.players.p1.deck.length === 3 && s.players.p1.trashCards.length === 0, "051-1b: 断るとデッキ不動")
    }
    // 1c. Lv1 該当なし3枚で全破棄
    {
        const s = setup("main", "p1")
        s.players.p1.deck = [RED_VANILLA, RED_C3, PURPLE_VANILLA, RED_VANILLA]
        summonFromHand(s, "p1", "BS52-051", 1)
        acceptChoice(s, "p1")
        acceptAllPending(s, "p1")
        assert(s.players.p1.trashCards.length === 3, "051-1c: 該当なし3枚が全破棄")
    }
    // 1d. Lv2・カウント0：青の転醒カード2枚がオープン残りのとき、e2で1枚だけ追加回収（選択待ちにsourceCardIdとeffectDefIdあり）
    {
        const s = setup("main", "p1")
        s.players.p1.deck = [BLUE_KIGEN_C3, BLUE_TENSEI_SPIRIT, BLUE_TENSEI_NEXUS, RED_VANILLA]
        summonFromHand(s, "p1", "BS52-051", 2) // Lv2 (cores=2)
        acceptChoice(s, "p1") // オープン承諾
        // e1 の起幻・青 1枚選択 → 0番 (BLUE_KIGEN_C3) を選ぶ
        assert(s.pendingChoice?.kind === "card", "051-1d: e1のカード選択待ち")
        act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
        // 残り2枚が両方青転醒カードなので、カウント0のe2(1枚)で選択待ちが出るはず
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "051-1d: e2の1枚選択待ちが出る")
        assert(s.pendingChoice!.sourceCardId === "BS52-051", "051-1d: sourceCardId が BS52-051")
        assert(s.pendingChoice!.effectDefId === "BS52-051-e2", "051-1d: effectDefId が BS52-051-e2")
        act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
        assert(s.players.p1.hand.includes(BLUE_KIGEN_C3), "051-1d: e1分回収")
        assert(s.players.p1.hand.includes(BLUE_TENSEI_SPIRIT), "051-1d: e2で1枚追加回収")
        assert(s.players.p1.trashCards.includes(BLUE_TENSEI_NEXUS), "051-1d: カウント0では2枚目は破棄")
    }
    // 1e. Lv2・カウント2以上（F52B-2 + F52B-22）：青の転醒カード2枚を追加回収（合計3枚手札、破棄0枚）
    {
        const s = setup("main", "p1")
        addCount(s, "p1", 2)
        s.players.p1.deck = [BLUE_KIGEN_C3, BLUE_TENSEI_SPIRIT, BLUE_TENSEI_NEXUS, RED_VANILLA]
        summonFromHand(s, "p1", "BS52-051", 2)
        acceptChoice(s, "p1") // オープン承諾
        // e1 で BLUE_KIGEN_C3 を選ぶ
        act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
        acceptAllPending(s, "p1")
        assert(s.players.p1.hand.includes(BLUE_KIGEN_C3), "051-1e: e1分回収")
        assert(s.players.p1.hand.includes(BLUE_TENSEI_SPIRIT), "051-1e: e2で1枚目追加回収")
        assert(s.players.p1.hand.includes(BLUE_TENSEI_NEXUS), "051-1e: カウント2以上で2枚目も追加回収")
        assert(s.players.p1.trashCards.length === 0, "051-1e: 残り破棄なし")
    }
    // 1f. 相手ターンや他カードの効果でのオープンでは e2 は動かない
    {
        const s = setup("main", "p2")
        addCount(s, "p1", 2)
        const d = putSpirit(s, "p1", "BS52-051", 2)
        s.players.p1.deck = [BLUE_TENSEI_SPIRIT, BLUE_TENSEI_NEXUS, RED_VANILLA]
        const other = putSpirit(s, "p1", RED_VANILLA, 1)
        resolveByCard(s, "p1", other, {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", count: 2 },
                { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
            ],
        }, RED_VANILLA)
        assert(d.cores === 2, "051-1f: ドルフィーナLv2在場")
        assert(!s.players.p1.hand.includes(BLUE_TENSEI_SPIRIT), "051-1f: 相手ターン/他カード効果では追加回収しない")
        assert(s.players.p1.trashCards.includes(BLUE_TENSEI_SPIRIT), "051-1f: そのまま破棄される")
    }
}

// =========================================================================
// 2. BS52-056 エンシェントハイドラ
// =========================================================================
function testBS52_056(): void {
    // 2a. 召喚時：ブレイヴ(コスト4)合体のコスト4スピリット＋コスト1×2＝3体破壊→ボイドからコア3個自身に置く
    {
        const s = setup("main", "p1")
        const t1 = putSpirit(s, "p2", WHITE_KIGEN_SPIRIT, 1)
        const brv = createInstance(BRAVE_C4, s.turn, 0)
        attachBrave(s, "p2", t1, brv)
        putSpirit(s, "p2", RED_VANILLA, 1)
        putSpirit(s, "p2", PURPLE_VANILLA, 1)
        const hydra = summonFromHand(s, "p1", "BS52-056", 1)
        acceptAllPending(s, "p2")
        acceptAllPending(s, "p1")
        assert(hydra.cores === 1 + 3, `056-2a: 3体破壊でコア+3（実際=${hydra.cores}）`)
    }
    // 2b. 候補2体なら2体破壊でコア+2。耐性持ち（重装甲:青）は破壊されずコアに数えない
    {
        const s = setup("main", "p1")
        putSpirit(s, "p2", RED_VANILLA, 1)
        putSpirit(s, "p2", PURPLE_VANILLA, 1)
        const armored = putSpirit(s, "p2", BLUE_ARMOR_SPIRIT, 1)
        const hydra = summonFromHand(s, "p1", "BS52-056", 1)
        acceptAllPending(s, "p1")
        acceptAllPending(s, "p2")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === armored.instanceId), "056-2b: 重装甲:青は破壊されない")
        assert(hydra.cores === 1 + 2, `056-2b: 実際破壊2体分のみコア+2（実際=${hydra.cores}）`)
    }
    // 2c. 『破壊時』の効果で場に残るのは、コアを置くところまで終わった後。数える時点ではまだ破壊されているので数える
    {
        const s = setup("main", "p1")
        putSpirit(s, "p2", RED_VANILLA, 1)
        const rem = putSpirit(s, "p2", REMAIN_SPIRIT, 2)
        s.players.p2.hand.push(PURPLE_VANILLA)
        const hydra = summonFromHand(s, "p1", "BS52-056", 1)
        acceptAllPending(s, "p2")
        acceptAllPending(s, "p1")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === rem.instanceId), "056-2c: フィールドに残った")
        assert(hydra.cores === 1 + 2, `056-2c: 数える時点では破壊されているのでコア+2（実際=${hydra.cores}）`)
    }
    // 2d. Lv2 アタック時：カウント2以上で青シンボル+1（アタック中ずっと条件を見る）、カウント1以下/Lv1は増えない
    {
        const s = setup("attack", "p1")
        const hydra = putSpirit(s, "p1", "BS52-056", 4) // Lv2
        assert(instanceSymbolCount(hydra) === 1, "056-2d: 非アタック時はシンボル1")
        act(s, "p1", { type: "attack", instanceId: hydra.instanceId })
        assert(instanceSymbolCount(hydra) === 1, "056-2d: カウント0ではシンボル1のまま")
        addCount(s, "p1", 2)
        refreshLevelAsOverrides(s)
        assert(instanceSymbolCount(hydra) === 2, "056-2d: アタック中にカウント2以上になるとシンボル2へ増加")
        hydra.cores = 1
        refreshLevelAsOverrides(s)
        assert(instanceSymbolCount(hydra) === 1, "056-2d: Lv1ではシンボル1")
    }
}

// =========================================================================
// 3. BS52-071 バインディングメロディ（Q25697）
// =========================================================================
function testBS52_071(): void {
    // 3a. すべての領域で系統：「起幻」を持つ＋起幻・緑スピリットの効果でオープンされたら手札に加えられる
    {
        const s = setup("main", "p1")
        const greenKigen = putSpirit(s, "p1", GREEN_KIGEN_SPIRIT, 1)
        s.players.p1.deck = ["BS52-071", RED_VANILLA]
        resolveByCard(s, "p1", greenKigen, {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", count: 1 },
                { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
            ],
        }, GREEN_KIGEN_SPIRIT)
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "071-3a: 起幻・緑スピリットでオープンされ手札回収の確認")
        acceptChoice(s, "p1")
        assert(s.players.p1.hand.includes("BS52-071"), "071-3a: 手札に加えた")
    }
    // 3b. 緑以外のスピリットでのオープンでは手札に加わらない
    {
        const s = setup("main", "p1")
        const blueKigen = putSpirit(s, "p1", BLUE_KIGEN_C3, 1)
        s.players.p1.deck = ["BS52-071", RED_VANILLA]
        resolveByCard(s, "p1", blueKigen, {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", count: 1 },
                { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
            ],
        }, BLUE_KIGEN_C3)
        assert(!s.players.p1.hand.includes("BS52-071") && s.players.p1.trashCards.includes("BS52-071"), "071-3b: 青スピリットでは回収不可")
    }
    // 3c. Q25697：フラッシュ効果、カウント0では重装甲:緑に防がれ、カウント1以上では貫通してデッキ下へ戻す。回復状態は戻せない
    {
        const s = setup("attack", "p1")
        const attacker = putSpirit(s, "p1", RED_VANILLA, 1)
        const oppFresh = putSpirit(s, "p2", RED_C3, 1)
        const oppArmor = putSpirit(s, "p2", GREEN_ARMOR_SPIRIT, 3)
        oppArmor.isRested = true
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        // カウント0で使用 → 重装甲:緑には防がれる（回復状態のoppFreshも対象外）
        s.players.p1.hand.push("BS52-071")
        act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 })
        acceptAllPending(s, "p1")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "071-3c: カウント0は重装甲:緑で防がれる")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh.instanceId), "071-3c: 回復状態は対象外")
        // カウント1以上にして再使用 → 貫通してデッキ下へ戻す
        addCount(s, "p1", 1)
        act(s, "p2", { type: "pass" })
        s.players.p1.hand.push("BS52-071")
        act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 })
        acceptAllPending(s, "p1")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "071-3c: Q25697 カウント1以上で重装甲:緑を貫通してデッキ下へ")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === GREEN_ARMOR_SPIRIT, "071-3c: デッキの一番下に戻った")
    }
}

// =========================================================================
// 4. BS52-076 ネガティブアタック（F52B-11・Q25701〜Q25703）
// =========================================================================
function testBS52_076(): void {
    // 4a. Q25701・Q25702：相手が【界放】を発揮（創界神コア0＝コア移動0個でも可）→トラッシュに青1色カードがあれば無償使用可
    {
        const s = setup("attack", "p2")
        const apolloV = putSpirit(s, "p2", KAIHOU_SPIRIT, 3) // Lv2以上で界放発揮
        putGrandwalker(s, "p2", GW_APOLLO, 0)
        s.players.p1.hand.push("BS52-076")
        s.players.p1.trashCards.push(BLUE_VANILLA)
        s.players.p1.reserve = 0 // コストを払えない状態でも無償使用できる
        addCount(s, "p1", 1) // カウント1以上で耐性貫通
        putSpirit(s, "p1", RED_VANILLA, 1)
        const oppTarget = putSpirit(s, "p2", RED_C4, 1) // コスト4<=7
        act(s, "p2", { type: "attack", instanceId: apolloV.instanceId })
        acceptAllPending(s, "p2")
        // p1 に BS52-076 の無償使用確認が来るはず（F52B-11）
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "076-4a: Q25701/Q25702 界放発揮後にネガティブアタック提示")
        acceptChoice(s, "p1")
        // 破壊対象（oppTarget または apolloV）を選択
        if (s.pendingChoice && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "target") {
            const pick = s.pendingChoice.candidates?.includes(oppTarget.instanceId) ? oppTarget.instanceId : s.pendingChoice.candidates![0]!
            act(s, "p1", { type: "resolveChoice", instanceId: pick })
        }
        assert(!s.players.p1.hand.includes("BS52-076"), "076-4a: 無償使用され手札から離れた")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "076-4a: コスト7以下を破壊した")
    }
    // 4a'. 「このカードは系統：「起幻」を持つ。」：手札・トラッシュでも起幻として扱われ、ヴィーナの【神域】で軽減が1つ満たされる
    {
        const s = setup("main", "p1")
        assert(cardHasFamily(s, "p1", getCard("BS52-076"), "起幻"), "076: 場の外でも系統：「起幻」を持つ")
        const before = effectiveCost(s, "p1", getCard("BS52-076"))
        putGrandwalker(s, "p1", "BS52-X08", 3)
        refreshLevelAsOverrides(s)
        const after = effectiveCost(s, "p1", getCard("BS52-076"))
        assert(after < before, `076: 起幻のカードの軽減を満たす効果を受ける（${before}→${after}）`)
    }
    // 4b. トラッシュに青1色カードが無いとき（青+赤の多色のみ）は無償使用できない
    {
        const s = setup("attack", "p2")
        const apolloV = putSpirit(s, "p2", KAIHOU_SPIRIT, 3)
        putGrandwalker(s, "p2", GW_APOLLO, 1)
        s.players.p1.hand.push("BS52-076")
        putSpirit(s, "p1", RED_VANILLA, 1)
        s.players.p1.trashCards.push(BLUE_RED_MAGIC) // 多色のみ（青1色ではない）
        act(s, "p2", { type: "attack", instanceId: apolloV.instanceId })
        acceptAllPending(s, "p2")
        assert(s.pendingChoice?.pid !== "p1", "076-4b: 青1色カードがトラッシュに無いため無償使用の提示は出ない")
        assert(s.players.p1.hand.includes("BS52-076"), "076-4b: 手札に残る")
    }
    // 4c. Q25703：ブレイヴのコスト無視でコスト7以下（本体コスト6+ブレイヴ4=10）＆重装甲:青をカウント1以上で破壊。カウント0では防がれる
    {
        const s = setup("attack", "p1")
        const attacker = putSpirit(s, "p1", RED_VANILLA, 1)
        const armored = putSpirit(s, "p2", BLUE_ARMOR_SPIRIT, 1) // コスト6<=7、重装甲:青
        const brv = createInstance(BRAVE_C4, s.turn, 0) // コスト4
        attachBrave(s, "p2", armored, brv)
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        // カウント0：重装甲:青に防がれる
        s.players.p1.hand.push("BS52-076")
        act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 })
        acceptAllPending(s, "p1")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === armored.instanceId), "076-4c: カウント0では重装甲:青に防がれる")
        // カウント1以上：貫通＆ブレイヴコスト無視で破壊
        addCount(s, "p1", 1)
        act(s, "p2", { type: "pass" })
        s.players.p1.hand.push("BS52-076")
        act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1 })
        acceptAllPending(s, "p1")
        acceptAllPending(s, "p2")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === armored.instanceId), "076-4c: Q25703 カウント1以上で重装甲:青＋ブレイヴ合体スピリットを破壊")
    }
}

// =========================================================================
// 5. BS52-X04 角醒皇ユニコーン・テイカー（F52B-15 + F52B-22・Q8265・Q24223/Q17094）
// =========================================================================
function testBS52_X04(): void {
    // 5a. Q8265：【超重装甲：紫/緑/白】で紫/緑/白の効果を受けず、赤の効果は受ける
    {
        const s = setup("attack", "p1")
        const uni = putSpirit(s, "p1", "BS52-X04", 1)
        const attacker = putSpirit(s, "p1", RED_VANILLA, 1)
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        resolveByCard(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, PURPLE_MAGIC)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId), "X04-5a: 紫の効果を受けない")
        resolveByCard(s, "p2", null, { type: "exhaust", count: 1, filter: { kinds: ["spirit"] } }, GREEN_MAGIC)
        assert(!uni.isRested, "X04-5a: 緑の効果を受けない")
        resolveByCard(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], instanceIn: [uni.instanceId] } }, RED_MONO_MAGIC)
        if (s.pendingChoice && s.pendingChoice.pid === "p2" && s.pendingChoice.kind === "target") {
            const pick = s.pendingChoice.candidates?.includes(uni.instanceId) ? uni.instanceId : s.pendingChoice.candidates![0]!
            act(s, "p2", { type: "resolveChoice", instanceId: pick })
        }
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === uni.instanceId), "X04-5a: 赤の効果は受ける")
    }
    // 5b. アタック時：相手スピリット1体デッキ下戻し＋ターン1回任意回復（2回目アタックはデッキ下戻しのみ）
    {
        const s = setup("attack", "p1")
        const uni = putSpirit(s, "p1", "BS52-X04", 1) // Lv1
        const opp1 = putSpirit(s, "p2", RED_VANILLA, 1)
        const opp2 = putSpirit(s, "p2", RED_C3, 1)
        act(s, "p1", { type: "attack", instanceId: uni.instanceId })
        if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "target") {
            act(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
        }
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "X04-5b: ターン1回回復の確認")
        acceptChoice(s, "p1")
        assert(!uni.isRested, "X04-5b: 1回目アタックで回復した")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "X04-5b: opp1がデッキ下へ")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        // 2回目アタック：opp2をデッキ下へ、回復はターン2回目なので出ない
        act(s, "p1", { type: "attack", instanceId: uni.instanceId })
        assert(s.pendingChoice === null, "X04-5b: 2回目アタックは回復確認なし")
        assert(uni.isRested, "X04-5b: 2回目は回復しない")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "X04-5b: opp2もデッキ下へ")
    }
    // 5c. Lv2・カウント3以上（F52B-15 + F52B-22）：起幻・白スピリットすべてがブロックされず、各個体バトル終了時にターン1回回復
    //     カウント2以下・Lv1・非起幻白は不可
    {
        const s = setup("attack", "p1")
        const uni = putSpirit(s, "p1", "BS52-X04", 2) // Lv2
        const clara = putSpirit(s, "p1", WHITE_KIGEN_SPIRIT, 1) // 白・起幻
        const oshin = putSpirit(s, "p1", WHITE_NON_KIGEN_SPIRIT, 1) // 白・非起幻
        const blocker = putSpirit(s, "p2", RED_VANILLA, 1)
        addCount(s, "p1", 2)
        refreshLevelAsOverrides(s)
        act(s, "p1", { type: "attack", instanceId: clara.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        assert(validateBlock(s, "p2", blocker.instanceId) === null, "X04-5c: カウント2ではブロック可能")
        act(s, "p2", { type: "takeLife" })
        assert(clara.isRested, "X04-5c: カウント2ではバトル終了時回復しない")
        clara.isRested = false
        addCount(s, "p1", 1) // 合計3
        refreshLevelAsOverrides(s)
        act(s, "p1", { type: "attack", instanceId: clara.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        assert(validateBlock(s, "p2", blocker.instanceId) !== null, "X04-5c: カウント3以上で起幻・白はブロックされない")
        act(s, "p2", { type: "takeLife" })
        assert(!clara.isRested, "X04-5c: F52B-15 バトル終了時に強制回復（1回目）")
        act(s, "p1", { type: "attack", instanceId: clara.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(clara.isRested, "X04-5c: 同個体の2回目バトル終了時は回復しない")
        act(s, "p1", { type: "attack", instanceId: oshin.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        assert(validateBlock(s, "p2", blocker.instanceId) === null, "X04-5c: 非起幻の白はブロックされる")
        act(s, "p2", { type: "takeLife" })
        assert(oshin.isRested, "X04-5c: 非起幻の白は回復しない")
        assert(uni.cores === 2, "X04-5c: ユニコーン在場")
    }
    // 5d. Q24223/Q17094：バトル中に場を離れた場合はバトル終了時回復しない
    {
        const s = setup("attack", "p1")
        putSpirit(s, "p1", "BS52-X04", 2)
        const clara = putSpirit(s, "p1", WHITE_KIGEN_SPIRIT, 1)
        addCount(s, "p1", 3)
        refreshLevelAsOverrides(s)
        act(s, "p1", { type: "attack", instanceId: clara.instanceId })
        resolveByCard(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], instanceIn: [clara.instanceId] } }, BLUE_MONO_MAGIC)
        acceptAllPending(s, "p2")
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === clara.instanceId), "X04-5d: Q24223/Q17094 場を離れたclaraは戻らず回復しない")
    }
}

// =========================================================================
// 6. BS52-X06 醒海皇ヴァルシャルク（F52B-17 + F52B-18・Q8270・Q8271・Q8177）
// =========================================================================
function testBS52_X06(): void {
    // 6a. F52B-17：自分ターン・カウント1につき起幻・青スピリットのLvを+1（最高Lvで頭打ち、コア数不変）。相手ターンは効かない
    {
        const s = setup("main", "p1")
        const val = putSpirit(s, "p1", "BS52-X06", 1) // 最高Lv4
        const golem = putSpirit(s, "p1", "BS52-051", 1) // 最高Lv2
        assert(currentLevel(val).level === 1 && currentLevel(golem).level === 1, "X06-6a: カウント0はLv1")
        addCount(s, "p1", 2)
        refreshLevelAsOverrides(s)
        assert(currentLevel(val).level === 3 && val.cores === 1, "X06-6a: カウント2でLv1→Lv3（コア1個のまま）")
        assert(currentLevel(golem).level === 2, "X06-6a: 最高Lv2のスピリットはLv2で頭打ち")
        addCount(s, "p1", 3) // 合計5
        refreshLevelAsOverrides(s)
        assert(currentLevel(val).level === 4, "X06-6a: 最高Lv4で頭打ち")
        s.turnPlayer = "p2"
        refreshLevelAsOverrides(s)
        assert(currentLevel(val).level === 1, "X06-6a: 相手ターンはLv1に戻る")
    }
    // 6b. F52B-18・Q8270・Q8271：Lv2以上アタック中、お互い手札/手元の青1色以外（赤1色・青+赤の多色を含む）を使用不可。青1色・手札耐性ありは可
    {
        const s = setup("attack", "p1")
        const val = putSpirit(s, "p1", "BS52-X06", 2) // Lv2
        s.players.p2.hand = [RED_MONO_MAGIC, BLUE_RED_MAGIC, BLUE_MONO_MAGIC, WHITE_MAGIC]
        s.players.p1.hand = [RED_MONO_MAGIC, BLUE_RED_MAGIC, BLUE_MONO_MAGIC]
        act(s, "p1", { type: "attack", instanceId: val.instanceId })
        assert(validateCastMagic(s, "p2", 0) !== null, "X06-6b: 相手の赤1色マジックは使用不可")
        assert(validateCastMagic(s, "p2", 1) !== null, "X06-6b: Q8271 青+赤の多色マジックも青1色でないため使用不可")
        assert(validateCastMagic(s, "p2", 2) === null, "X06-6b: 青1色マジックは使用可")
        assert(validateCastMagic(s, "p2", 3) !== null, "X06-6b: 白1色マジックは使用不可")
        // Q8270：相手が手札耐性（五角形の砦）を持っていれば白マジックも使用可
        const fort = putNexus(s, "p2", HAND_IMMUNE_NEXUS, 0)
        assert(validateCastMagic(s, "p2", 3) === null, "X06-6b: Q8270 手札が相手の効果を受けない状態なら使用可")
        s.players.p2.field.nexuses = s.players.p2.field.nexuses.filter((n) => n.instanceId !== fort.instanceId)
        refreshLevelAsOverrides(s)
        act(s, "p2", { type: "pass" })
        assert(validateCastMagic(s, "p1", 0) !== null, "X06-6b: 自分も赤1色マジックは使用不可")
        assert(validateCastMagic(s, "p1", 1) !== null, "X06-6b: 自分も青+赤の多色マジックは使用不可")
        assert(validateCastMagic(s, "p1", 2) === null, "X06-6b: 自分の青1色マジックは使用可")
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        const valLv1 = putSpirit(s, "p1", "BS52-X06", 1) // Lv1
        act(s, "p1", { type: "attack", instanceId: valLv1.instanceId })
        assert(validateCastMagic(s, "p2", 3) === null, "X06-6b: Lv1アタック中は使用可能")
    }
    // 6c. Q8177：Lv4アタック時に相手ライフ1個リザーブへ→バトル終了時にLv4＆カウント4以上＆相手スピリットありで回復可
    {
        const s = setup("attack", "p1")
        const val = putSpirit(s, "p1", "BS52-X06", 1) // コア1個だがカウント4でLv4
        putSpirit(s, "p2", RED_VANILLA, 1)
        addCount(s, "p1", 4)
        refreshLevelAsOverrides(s)
        assert(currentLevel(val).level === 4, "X06-6c: カウント4でLv4")
        const lifeBefore = s.players.p2.life
        act(s, "p1", { type: "attack", instanceId: val.instanceId })
        assert(s.players.p2.life === lifeBefore - 1, "X06-6c: Lv4アタック時に相手ライフ-1")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "X06-6c: バトル終了時回復の確認が出る")
        acceptChoice(s, "p1")
        assert(!val.isRested, "X06-6c: バトル終了時に回復した")
        // 相手スピリットを0体にして再度アタック → バトル終了時に回復確認が出ない
        s.players.p2.field.spirits = []
        act(s, "p1", { type: "attack", instanceId: val.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(s.pendingChoice === null && val.isRested, "X06-6c: 相手スピリット0体では回復しない")
    }
    // 6d. Q8177：アタック宣言時はLv3でも、バトル終了時にLv4＆カウント4以上ならバトル終了時回復できる
    {
        const s = setup("attack", "p1")
        const val = putSpirit(s, "p1", "BS52-X06", 1)
        putSpirit(s, "p2", RED_VANILLA, 1)
        addCount(s, "p1", 2) // Lv3でアタック
        refreshLevelAsOverrides(s)
        assert(currentLevel(val).level === 3, "X06-6d: Q8177 アタック時はLv3")
        const lifeBefore = s.players.p2.life
        act(s, "p1", { type: "attack", instanceId: val.instanceId })
        assert(s.players.p2.life === lifeBefore, "X06-6d: Lv3アタック時はライフ削り不発")
        addCount(s, "p1", 2)
        refreshLevelAsOverrides(s)
        assert(currentLevel(val).level === 4, "X06-6d: バトル中にLv4へ")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "X06-6d: Q8177 バトル終了時にLv4＆カウント4以上なら回復可")
        acceptChoice(s, "p1")
        assert(!val.isRested, "X06-6d: 回復した")
    }
}

// =========================================================================
// 7. BS52-X07 創界神デメテール（Q23109・Q23110・Q1369/Q23095）
// =========================================================================
function testBS52_X07(): void {
    // 7a. Q23109・《神託》：配置時3枚落としで対象（導魔/起幻＆コスト3以上、転醒ネクサス）分コア+1。同名創界神ありなら不発。
    //     召喚・転醒ネクサス配置・【根幻回帰】でコア+1。コスト2以下は増えない
    {
        const s = setup("main", "p1")
        s.players.p1.deck = [YELLOW_DOMA_C4, RED_TENSEI_NEXUS, RED_VANILLA, RED_VANILLA, RED_VANILLA]
        const dem = deployFromHand(s, "p1", "BS52-X07", 0)
        acceptAllPending(s, "p1")
        assert(dem.cores === 2, `X07-7a: 配置時神託で対象2枚分コア+2（実際=${dem.cores}）`)
        const deckBefore = s.players.p1.deck.length
        deployFromHand(s, "p1", "BS52-X07", 0)
        acceptAllPending(s, "p1")
        assert(s.players.p1.deck.length === deckBefore, "X07-7a: 同名創界神があると配置時3枚落とし不発")
        const coresBefore = dem.cores
        summonFromHand(s, "p1", RED_KIGEN_C3, 1)
        acceptAllPending(s, "p1")
        assert(dem.cores === coresBefore + 1, "X07-7a: 起幻コスト3以上召喚で神託+1")
        const coresBefore2 = dem.cores
        summonFromHand(s, "p1", RED_VANILLA, 1)
        acceptAllPending(s, "p1")
        assert(dem.cores === coresBefore2, "X07-7a: コスト1非起幻では神託不発")
        const coresBefore3 = dem.cores
        deployFromHand(s, "p1", RED_TENSEI_NEXUS, 0)
        acceptAllPending(s, "p1")
        assert(dem.cores === coresBefore3 + 1, "X07-7a: 転醒ネクサス配置で神託+1")
        // Q1294：《転醒》で裏返るだけでは神託は発揮しない（配置ではないため）
        const frontNexus = putNexus(s, "p1", RED_TENSEI_NEXUS, 0)
        const coresBefore4 = dem.cores
        resolveByCard(s, "p1", frontNexus, { type: "flip", side: "own", targetType: "nexus", face: "front", count: 1 }, RED_TENSEI_NEXUS)
        acceptAllPending(s, "p1")
        assert(dem.cores === coresBefore4, "X07-7a: Q1294 《転醒》の裏返しでは神託は発揮しない")
    }
    // 7b. Lv1・Lv2：シンボルは黄としても扱う（シンボル数1のまま黄軽減1に使える）
    {
        const s = setup("main", "p1")
        const dem = putGrandwalker(s, "p1", "BS52-X07", 0)
        assert(instanceSymbolCount(dem) === 1, "X07-7b: シンボル数は1つのまま")
        const costWithDem = effectiveCost(s, "p1", getCard(YELLOW_DOMA_C4))
        assert(costWithDem === getCard(YELLOW_DOMA_C4).cost - 1, `X07-7b: 黄軽減1つを満たす（cost=${costWithDem}）`)
    }
    // 7c. Q23110：【神技：3】デッキ3枚以上でコア3個ボイド→上2枚破棄＋下1枚ドロー。
    //     デッキ2枚ではコア3個ボイドへ払えても「ことで」は解決不可（デッキ2枚のまま・ドロー0）。ターン2回目・コア2個以下不可
    {
        const s = setup("main", "p1")
        const dem = putGrandwalker(s, "p1", "BS52-X07", 6)
        s.players.p1.hand = []
        s.players.p1.deck = [RED_VANILLA, RED_C3, BLUE_VANILLA, PURPLE_VANILLA]
        act(s, "p1", { type: "activateAbility", instanceId: dem.instanceId, effectId: "BS52-X07-e2" })
        acceptAllPending(s, "p1")
        assert(dem.cores === 3, "X07-7c: コア3個ボイドへ")
        assert(s.players.p1.trashCards.includes(RED_VANILLA) && s.players.p1.trashCards.includes(RED_C3), "X07-7c: 上2枚破棄")
        assert(s.players.p1.hand.includes(PURPLE_VANILLA), "X07-7c: デッキの下から1枚ドロー")
        assert(s.players.p1.deck.length === 1, "X07-7c: デッキ残り1枚")
        assert(validateActivateAbility(s, "p1", dem.instanceId, "BS52-X07-e2") !== null, "X07-7c: ターン2回目は不可")
    }
    {
        const s = setup("main", "p1")
        const dem = putGrandwalker(s, "p1", "BS52-X07", 3)
        s.players.p1.hand = []
        s.players.p1.deck = [RED_VANILLA, PURPLE_VANILLA]
        assert(canPayGrandwalkerSkill(s, "p1", dem, 3) && validateActivateAbility(s, "p1", dem.instanceId, "BS52-X07-e2") === null, "X07-7c: Q23110 デッキ2枚でも発揮宣言は可能")
        act(s, "p1", { type: "activateAbility", instanceId: dem.instanceId, effectId: "BS52-X07-e2" })
        acceptAllPending(s, "p1")
        assert(dem.cores === 0, "X07-7c: Q23110 コア3個はボイドに置かれる")
        assert(s.players.p1.deck.length === 2, "X07-7c: Q23110 ことで不成立のためデッキ2枚のまま")
        assert(s.players.p1.hand.length === 0, "X07-7c: Q23110 ドローもされない")
        dem.cores = 2
        assert(validateActivateAbility(s, "p1", dem.instanceId, "BS52-X07-e2") !== null, "X07-7c: コア2個以下は不可")
    }
    // 7d. 【神域】Lv2・自分アタックステップ：導魔の本来のコスト6/7/8スピリットが黄シンボル2つ固定＆ブロックされない
    {
        const s = setup("attack", "p1")
        const dem = putGrandwalker(s, "p1", "BS52-X07", 3) // Lv2
        const doma8 = putSpirit(s, "p1", YELLOW_DOMA_C6, 1) // 導魔・コスト8
        const doma4 = putSpirit(s, "p1", YELLOW_DOMA_C4, 1) // 導魔・コスト4
        const blocker = putSpirit(s, "p2", RED_VANILLA, 1)
        assert(instanceSymbolCount(doma8) === 2, "X07-7d: 導魔コスト8が黄シンボル2つ固定")
        assert(instanceSymbolCount(doma4) === 1, "X07-7d: 導魔コスト4は対象外")
        const brv = createInstance(BRAVE_C4, s.turn, 0)
        attachBrave(s, "p1", doma8, brv)
        refreshLevelAsOverrides(s)
        assert(instanceSymbolCount(doma8) === 2, "X07-7d: ブレイヴ合体でもシンボル2つ固定")
        act(s, "p1", { type: "attack", instanceId: doma8.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        assert(validateBlock(s, "p2", blocker.instanceId) !== null, "X07-7d: ブロックされない")
        dem.cores = 2
        refreshLevelAsOverrides(s)
        assert(validateBlock(s, "p2", blocker.instanceId) === null, "X07-7d: Lv1ではブロック可能")
    }
}

// =========================================================================
// 8. BS52-X08 導きの少女ヴィーナ（F52B-19 + F52B-20・Q23111）
// =========================================================================
function testBS52_X08(): void {
    // 8a. Q23111・《神託》＋e1（F52B-19）：配置時神託でトラッシュに置かれた転醒カード1枚を手札へ（複数なら選択待ちにsourceCardId/effectDefId）
    {
        const s = setup("main", "p1")
        s.players.p1.hand = []
        s.players.p1.deck = [BLUE_TENSEI_SPIRIT, RED_TENSEI_NEXUS, RED_VANILLA, RED_VANILLA]
        const vina = deployFromHand(s, "p1", "BS52-X08", 0)
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "X08-8a: 配置時神託の確認")
        acceptChoice(s, "p1")
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "card", "X08-8a: F52B-19 転醒カード2枚から1枚選択")
        assert(s.pendingChoice!.sourceCardId === "BS52-X08", "X08-8a: sourceCardId が BS52-X08")
        assert(s.pendingChoice!.effectDefId === "BS52-X08-e1", "X08-8a: effectDefId が BS52-X08-e1")
        act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
        assert(vina.cores === 2, `X08-8a: 神託対象2枚でコア+2（実際=${vina.cores}）`)
        assert(s.players.p1.hand.length === 1, "X08-8a: 転醒カード1枚を手札に加えた")
    }
    // 8b. 他の創界神（デメテール）の配置時神託で転醒カードが落ちてもヴィーナは反応しない
    {
        const s = setup("main", "p1")
        putGrandwalker(s, "p1", "BS52-X08", 0)
        s.players.p1.deck = [BLUE_TENSEI_SPIRIT, RED_VANILLA, RED_VANILLA, RED_VANILLA]
        deployFromHand(s, "p1", "BS52-X07", 0)
        acceptAllPending(s, "p1")
        assert(!s.players.p1.hand.includes(BLUE_TENSEI_SPIRIT), "X08-8b: 他創界神の神託ではヴィーナe1は反応しない")
    }
    // 8c. 【神技：4】お互いのアタックステップのフラッシュでコア4個ボイド→起幻スピリット1体回復（ターン2回目・非起幻不可）
    {
        const s = setup("attack", "p1")
        const vina = putGrandwalker(s, "p1", "BS52-X08", 4)
        const kigen = putSpirit(s, "p1", RED_KIGEN_C3, 1)
        const nonKigen = putSpirit(s, "p1", RED_VANILLA, 1)
        kigen.isRested = true
        nonKigen.isRested = true
        const attacker = putSpirit(s, "p1", BLUE_KIGEN_C3, 1)
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: vina.instanceId, effectId: "BS52-X08-e2" })
        if (s.pendingChoice && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "target") {
            const pick = s.pendingChoice.candidates?.includes(kigen.instanceId) ? kigen.instanceId : s.pendingChoice.candidates![0]!
            act(s, "p1", { type: "resolveChoice", instanceId: pick })
        }
        assert(vina.cores === 0, "X08-8c: コア4個ボイドへ")
        assert(!kigen.isRested, "X08-8c: 起幻スピリット回復")
        assert(nonKigen.isRested, "X08-8c: 非起幻は対象外")
        vina.cores = 4
        assert(validateActivateAbility(s, "p1", vina.instanceId, "BS52-X08-e2") !== null, "X08-8c: ターン2回目は不可")
    }
    // 8d. F52B-20：【神域】Lv2・〔重複不可〕起幻カードの召喚/配置/使用すべてで色不問で軽減1つを満たす。
    //     ヴィーナ2枚でも1つ分のみ。Lv1・非起幻・軽減シンボル0は不可
    {
        const s = setup("main", "p1")
        const vina1 = putGrandwalker(s, "p1", "BS52-X08", 2) // Lv1 (Lv2は3コア)
        const kigenSpirit = getCard(RED_KIGEN_C3)
        const kigenNexus = getCard(GREEN_TENSEI_NEXUS)
        const kigenMagic = getCard("BS52-071")
        const nonKigen = getCard(RED_C3)
        assert(effectiveCost(s, "p1", kigenSpirit) === kigenSpirit.cost, "X08-8d: Lv1では軽減しない")
        vina1.cores = 3
        refreshLevelAsOverrides(s)
        assert(effectiveCost(s, "p1", kigenSpirit) === kigenSpirit.cost - 1, "X08-8d: F52B-20 起幻スピリット召喚で軽減1")
        assert(effectiveCost(s, "p1", kigenNexus) === kigenNexus.cost - 1, "X08-8d: F52B-20 起幻ネクサス配置で軽減1")
        assert(effectiveCost(s, "p1", kigenMagic) === kigenMagic.cost - 1, "X08-8d: F52B-20 起幻マジック使用で軽減1")
        assert(effectiveCost(s, "p1", nonKigen) === nonKigen.cost, "X08-8d: 非起幻は軽減しない")
        putGrandwalker(s, "p1", "BS52-X08", 3)
        assert(effectiveCost(s, "p1", kigenMagic) === kigenMagic.cost - 1, "X08-8d: ヴィーナ2枚でも重複不可で軽減1のまま")
        assert(effectiveCost(s, "p1", getCard("BS52-X08")) === 1, "X08-8d: 軽減シンボル0のカードは軽減されない")
        putNexus(s, "p2", PURPLE_TENSEI_NEXUS, 0)
        assert(effectiveCost(s, "p1", kigenSpirit) === kigenSpirit.cost - 1, "X08-8d: BS52-061は起幻除外なので軽減維持")
    }
}

testBS52_051()
testBS52_056()
testBS52_071()
testBS52_076()
testBS52_X04()
testBS52_X06()
testBS52_X07()
testBS52_X08()
console.log("part2427 OK ✅")
