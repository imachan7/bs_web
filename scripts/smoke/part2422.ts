// smoke パート2422（両面3枚6面：SD56-TX01・SD57-006・SD57-TX01。Q17251〜Q17258・Q24292〜Q24297・Q17294〜Q17300・Q24300・Q29459）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    resolveAction,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave, flushBraveKeeps } from "../../server/src/logic/brave"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveCost } from "../../shared/cost"
import { bravesOf, currentLevel } from "../../shared/rules/level"
import { trashCardNameMatches } from "../../shared/rules/targetFilter"

const LOAD_X = "SD56-TX01" // 英雄龍ロード・ドラゴンX（A面）
const BAZEL_X = "SD56-TX01_B" // 爆炎の覇王ロード・ドラゴン・バゼルX（B面）
const OWARI = "SD57-006" // オワリノ世界（A面）
const OWARI_B = "SD57-006_B" // 天魔王ゴッド・ゼクス -焉ノ型-（B面）
const CHI_GATA = "SD57-TX01" // 天魔王ゴッド・ゼクス -地ノ型-（A面）
const TEN_GATA = "SD57-TX01_B" // 天魔王ゴッド・ゼクス -天ノ型-（B面）

const NOBUNAGA = "SD57-CP01" // 天魔 信長（Lv2【神域】六天+1色）
const SAVER_X = "SD56-X01" // 超覇王ロード・ドラゴン・セイバーX（赤白・覇皇・ライフ減少後バースト：ボイドからライフ+1）
const KINTAROG = "SD56-RV004" // 皇牙獣キンタローグ・ベアー（赤・覇皇・バースト：BP10000以下2体破壊＋召喚）
const KAGUYA = "BS15-X05" // 光の覇王ルナアーク・カグヤ（黄・覇皇・バースト：ボイドからライフ+1）
const SOKO_KIDAN = "BS14-091" // 双光気弾（赤マジック・非覇皇バースト）
const SAI_BORG = "SD57-RV002" // 犀ボーグ（白・シンボル赤/白扱い1シンボル）
const GW_KIGEN = "SD55-X01" // 放浪の創界神ロロ（起幻・創界神・無色神シンボル）
const GW_NON_KIGEN = "BS44-X07" // 創界神アポローン（非起幻・創界神）
const TENSHIN_GW = "SD48-X03" // 転神持ち創界神
const GERONIMOND = "BS18-031" // ジェロニモンド（【重装甲：赤/白】）
const IONE = "BS46-043" // 神調査員 鋼鉄乙女010イオネ（Lv1相手破壊時疲労残存）
const PELEUS = "BS51-044" // アルゴの英雄獣ペーレウス（アタック中 相手はバースト効果を発揮できない）
const NO_BURST_ACT = "BS47-028" // Lv2アタック中 相手はバーストを発動できない
const FUTHUNOMITAMA = "BS33-067" // 機巧戦艦フツノミタマ（noVoidToLife）
const TREASURE_ISLAND = "BS12-072" // 海賊王の秘宝島（noSummonByEffect）
const VALKYRIE = "CB10-045" // 仮面ライダーバルキリー ラッシングチーター（仮面スピリットは相手効果でコア1個より少なくならない）
const NILE_BIRD = "BS47-026" // 天空鳥ナイルバード（相手効果で消滅/破壊時ボイドからコア1個置き疲労残存）
const BRAVE_C3 = "BS10-062" // 砲凰竜フェニック・キャノン（赤・合体条件コスト3以上）
const BRAVE_GREEN = "BS10-069" // 千刀鳥カクレイン（緑・合体条件コスト5以上・緑シンボル1）
const MAGIC_BOUNCE = "BS01-146" // ドリームリボン（相手スピリット1体手札戻し）
const MAGIC_DESTROY_NEXUS = "BS01-114" // バスタースピア（ネクサス1つ破壊）
const ULT_DRAG = "BS24-058" // アルティメット・ドラグサウルス（究極シンボル）
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1）
const VANILLA_PURPLE = "BS01-030" // スカルピオーネ（紫）
const VANILLA_GREEN = "BS01-056" // マッハジー（緑）
const VANILLA_BLUE = "BS04-060" // 戦士グスタフ（青・コスト1）
const HIGH_BP = "BS09-X35" // 超神星龍ジークヴルム・ノヴァ（BP10000/12000/15000）

function makeState(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: { [VANILLA_RED]: 20 }, p2: { [VANILLA_RED]: 20 } })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array(20).fill(VANILLA_RED)
    s.players.p2.deck = Array(20).fill(VANILLA_RED)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") {
        s.players[pid].field.grandwalkers.push(inst)
    } else {
        s.players[pid].field.nexuses.push(inst)
    }
    return inst
}

function passBattleToEnd(s: GameState): void {
    for (let i = 0; i < 16 && s.battle; i++) {
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass" })
        } else {
            const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
            act(s, def, { type: "takeLife" })
        }
    }
}

function castFlashMagic(s: GameState, pid: PlayerId, handIndex = 0): void {
    if (s.battle && s.priorityPlayer !== pid) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
    act(s, pid, { type: "castMagic", handIndex })
}

// setBurstFromHand（ask: true）など必須確認の pendingChoice を先頭候補で自動的に進める
function drainPending(s: GameState, limit = 12): void {
    for (let i = 0; i < limit && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LOAD_X).name === "英雄龍ロード・ドラゴンX" && getCard(LOAD_X).face === "front", "SD56-TX01は表面")
    assert(getCard(BAZEL_X).name === "爆炎の覇王ロード・ドラゴン・バゼルX" && getCard(BAZEL_X).face === "back", "SD56-TX01_Bは裏面")
    assert(getCard(OWARI).name === "オワリノ世界" && getCard(OWARI).face === "front", "SD57-006は表面")
    assert(getCard(OWARI_B).name === "天魔王ゴッド・ゼクス -焉ノ型-" && getCard(OWARI_B).face === "back", "SD57-006_Bは裏面")
    assert(getCard(CHI_GATA).name === "天魔王ゴッド・ゼクス -地ノ型-" && getCard(CHI_GATA).face === "front", "SD57-TX01は表面")
    assert(getCard(TEN_GATA).name === "天魔王ゴッド・ゼクス -天ノ型-" && getCard(TEN_GATA).face === "back", "SD57-TX01_Bは裏面")
    assert(getCard(SAVER_X).name === "超覇王ロード・ドラゴン・セイバーX", "SAVER_Xは超覇王ロード・ドラゴン・セイバーX")
    assert(getCard(GW_KIGEN).family.includes("起幻") && getCard(GW_KIGEN).nexusKind === "grandwalker", "GW_KIGENは起幻創界神")
    assert(!getCard(GW_NON_KIGEN).family.includes("起幻") && getCard(GW_NON_KIGEN).nexusKind === "grandwalker", "GW_NON_KIGENは非起幻創界神")
    assert(getCard(VALKYRIE).family.includes("仮面"), "VALKYRIEは仮面スピリット")
    assert(getCard(NILE_BIRD).name === "天空鳥ナイルバード", "NILE_BIRDは消滅残存持ち")
    assert(getCard(VANILLA_PURPLE).colors.includes("purple") && getCard(VANILLA_PURPLE).type === "spirit", "VANILLA_PURPLEは紫スピリット")
    assert(getCard(VANILLA_GREEN).colors.includes("green") && getCard(VANILLA_GREEN).type === "spirit", "VANILLA_GREENは緑スピリット")
    assert(getCard(VANILLA_BLUE).colors.includes("blue") && getCard(VANILLA_BLUE).type === "spirit", "VANILLA_BLUEは青スピリット")
    assert(getCard(KAGUYA).colors.includes("yellow"), "KAGUYAは黄カード")
}

// ============================================================
console.log("=== 1. SD56-TX01(A) 英雄龍ロード・ドラゴンX ===")
// ============================================================
{
    // 1-1. バースト（Q17253）：自ライフ減少後にBP12000以下破壊＋無償召喚／BP13000以上は破壊できないが召喚は可
    const s = makeState("sd56-tx01-burst")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    placeBurst(s, "p1", LOAD_X)
    const oppSmall = putSpirit(s, "p2", VANILLA_RED, 1) // BP1000（BP12000以下）
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "SD56-TX01バースト: BP12000以下の相手スピリット破壊（Q17253）")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === LOAD_X), "SD56-TX01バースト: 破壊後に無償召喚")

    const sBig = makeState("sd56-tx01-burst-big")
    sBig.turnPlayer = "p2"
    sBig.priorityPlayer = "p2"
    placeBurst(sBig, "p1", LOAD_X)
    const oppBig = putSpirit(sBig, "p2", HIGH_BP, 5) // Lv3 BP15000（BP12000超）
    resolveAction(sBig, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sBig.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "SD56-TX01バースト: BP13000以上は破壊できない")
    assert(sBig.players.p1.field.spirits.some((x) => x.cardId === LOAD_X), "SD56-TX01バースト: 破壊できなくても無償召喚はできる")

    // 1-2. Lv2アタック時バーストセット＋2ドロー（動く／Lv1・断ると不発・上書きセット）
    const sSet = makeState("sd56-tx01-set-draw")
    addCount(sSet, "p1", 6) // カウント6にして転醒を抑え、アタック時セット＋2ドロー単体を確認
    const sp = putSpirit(sSet, "p1", LOAD_X, 2) // Lv2
    sSet.players.p1.hand = [SOKO_KIDAN]
    act(sSet, "p1", { type: "attack", instanceId: sp.instanceId })
    drainPending(sSet)
    assert(sSet.players.p1.burst === SOKO_KIDAN, "SD56-TX01 Lv2アタック時: 手札からバーストをセット")
    assert(sSet.players.p1.hand.length === 2, "SD56-TX01 Lv2アタック時: セット成功で2ドロー")
    assert(sp.cardId === LOAD_X, "SD56-TX01: カウント6以上では転醒不可")

    // Lv1ではセットもドローもしない
    const sLv1 = makeState("sd56-tx01-lv1-noset")
    const spLv1 = putSpirit(sLv1, "p1", LOAD_X, 1) // Lv1
    sLv1.players.p1.hand = [SOKO_KIDAN]
    act(sLv1, "p1", { type: "attack", instanceId: spLv1.instanceId })
    drainPending(sLv1)
    assert(sLv1.players.p1.burst === null && sLv1.players.p1.hand.length === 1, "SD56-TX01 Lv1: バーストセットも2ドローも発揮しない")
    assert(spLv1.cardId === LOAD_X, "SD56-TX01: バースト未セットのままでは転醒不可")

    // すでにバーストがセット済みでも、上書きセット（旧バーストはトラッシュへ）すれば2ドロー（BURST.md）
    const sAlready = makeState("sd56-tx01-already-set")
    addCount(sAlready, "p1", 6)
    placeBurst(sAlready, "p1", KINTAROG)
    const spAl = putSpirit(sAlready, "p1", LOAD_X, 2)
    sAlready.players.p1.hand = [SOKO_KIDAN]
    act(sAlready, "p1", { type: "attack", instanceId: spAl.instanceId })
    drainPending(sAlready)
    assert(sAlready.players.p1.burst === SOKO_KIDAN && sAlready.players.p1.trashCards.includes(KINTAROG), "SD56-TX01: 既セット中でも旧バースト破棄で上書きセット")
    assert(sAlready.players.p1.hand.length === 2, "SD56-TX01: 上書きセット成功で2ドロー")

    // 対話モードでセットを断るとドローしない
    const sDecline = makeState("sd56-tx01-decline-set", true)
    addCount(sDecline, "p1", 6)
    const spDec = putSpirit(sDecline, "p1", LOAD_X, 2)
    sDecline.players.p1.hand = [SOKO_KIDAN]
    act(sDecline, "p1", { type: "attack", instanceId: spDec.instanceId })
    assert(sDecline.pendingChoice !== null, "SD56-TX01(対話): バーストセット選択が出る")
    act(sDecline, "p1", { type: "resolveChoice" })
    assert(sDecline.players.p1.burst === null && sDecline.players.p1.hand.length === 1, "SD56-TX01(対話): セットを断るとドローしない")

    // 1-3. 《転醒》：バースト未セットでもLv2で#3を先に解決してセット→直後に#2で転醒＋合体ブレイヴ維持（Q17251・Q17252）
    const sChain = makeState("sd56-tx01-set-then-flip")
    const spCh = putSpirit(sChain, "p1", LOAD_X, 2)
    const br = createInstance(BRAVE_C3, sChain.turn, 0)
    attachBrave(sChain, "p1", spCh, br)
    sChain.players.p1.hand = [SOKO_KIDAN]
    act(sChain, "p1", { type: "attack", instanceId: spCh.instanceId })
    drainPending(sChain)
    assert(spCh.cardId === BAZEL_X, "SD56-TX01: アタック時にセット→直後に転醒してB面へ（Q17251・Q17252）")
    assert(spCh.cores === 2, "SD56-TX01: コアを引き継いで裏返る")
    assert(countOf(sChain, "p1") === 1, "SD56-TX01_B: 裏返ってカウント+1")
    assert(bravesOf(sChain.players.p1, spCh).length === 1 && bravesOf(sChain.players.p1, spCh)[0]!.cardId === BRAVE_C3, "SD56-TX01: 合体ブレイヴは転醒しても合体継続")
    checkNoBackFaceOffField(sChain)
}

// ============================================================
console.log("=== 2. SD56-TX01(B) 爆炎の覇王ロード・ドラゴン・バゼルX（Q17254〜Q17258） ===")
// ============================================================
{
    // 2-1. 転醒時即時バースト発動＋覇皇・赤/白の防げない貫通（重装甲・召喚禁止）＋then(手札セット)＋バースト発動後回復→ライフ1（Q17255・Q17257）
    const s = makeState("sd56-tx01b-flip-q17255-q17257")
    placeBurst(s, "p1", KINTAROG)
    s.players.p1.hand = [SOKO_KIDAN]
    const sp = putSpirit(s, "p1", LOAD_X, 2) // Lv2
    const armored = putSpirit(s, "p2", GERONIMOND, 1) // 【重装甲：赤/白】
    putNexus(s, "p2", TREASURE_ISLAND, 1) // 効果召喚禁止
    const oppLifeBefore = s.players.p2.life
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    // A面アタック時のバーストセット選択はスキップしてKINTAROGを温存し、転醒後の即時発動＋手札セットを自動解決
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice" })
    drainPending(s)
    assert(sp.cardId === BAZEL_X, "SD56-TX01_B: 転醒成功")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === armored.instanceId), "SD56-TX01_B(Q17255): 覇皇・赤バーストが【重装甲：赤/白】を貫通して破壊")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KINTAROG), "SD56-TX01_B(Q17255): 相手の召喚禁止を貫通してバースト召喚")
    assert(s.players.p1.burst === SOKO_KIDAN, "SD56-TX01_B(Q17257): 即時発動後に手札のバーストをセット")
    assert(sp.isRested === false, "SD56-TX01_B Lv2バースト発動後: 疲労状態から回復")
    assert(s.players.p2.life === oppLifeBefore - 1, "SD56-TX01_B Lv2バースト発動後: 回復したので相手ライフ1個リザーブ")

    // 2-2. Q17255：赤/白以外の覇皇（黄：KAGUYA）は防げないが付かない／離れる待機からの残存（IONE）は止めない
    const sYellow = makeState("sd56-tx01b-yellow-nonmatch")
    sYellow.players.p1.trashCards = [KAGUYA, KAGUYA, KAGUYA]
    placeBurst(sYellow, "p1", KAGUYA) // 黄の覇皇（赤/白ではない）
    putNexus(sYellow, "p2", FUTHUNOMITAMA, 1) // noVoidToLife
    const bazelY = putSpirit(sYellow, "p1", BAZEL_X, 1)
    const p1LifeBeforeY = sYellow.players.p1.life
    act(sYellow, "p1", { type: "attack", instanceId: bazelY.instanceId })
    assert(sYellow.players.p1.life === p1LifeBeforeY, "SD56-TX01_B(Q17255): 黄の覇皇は赤/白ではないのでnoVoidToLifeを貫通しない")

    const sRemain = makeState("sd56-tx01b-remain-q17255")
    placeBurst(sRemain, "p1", KINTAROG)
    const ione = putSpirit(sRemain, "p2", IONE, 1)
    const bazelR = putSpirit(sRemain, "p1", BAZEL_X, 1)
    act(sRemain, "p1", { type: "attack", instanceId: bazelR.instanceId })
    assert(sRemain.players.p2.field.spirits.some((x) => x.instanceId === ione.instanceId) && ione.isRested, "SD56-TX01_B(Q17255): 離れる待機からの残存効果は止めない")

    // 2-3. Q17258：相手のライフ増加阻害中でも SD56-X01（超覇王ロード・ドラゴン・セイバーX）のバースト効果でボイドからライフにコアを置ける
    const sQ17258 = makeState("sd56-tx01b-q17258")
    sQ17258.players.p1.life = 3
    sQ17258.players.p1.trashCards = [LOAD_X] // トラッシュの「ロード・ドラゴン」コスト9以下をデッキ下に戻すことでライフが5になるようボイドから置く
    placeBurst(sQ17258, "p1", SAVER_X) // 赤/白・覇皇・バースト
    putNexus(sQ17258, "p2", FUTHUNOMITAMA, 1) // お互いボイドからライフにコアを増やせない
    const bazel58 = putSpirit(sQ17258, "p1", BAZEL_X, 1)
    act(sQ17258, "p1", { type: "attack", instanceId: bazel58.instanceId })
    drainPending(sQ17258)
    assert(sQ17258.players.p1.life === 5, `SD56-TX01_B(Q17258): 相手のライフ増加阻害を貫通してセイバーXのバーストでライフ3→5（実測${sQ17258.players.p1.life}）`)

    // 2-4. Q17254：相手の「バースト効果を発揮できない」（PELEUS）中は発動しても効果を発揮せずトラッシュへ
    const sQ17254 = makeState("sd56-tx01b-q17254")
    sQ17254.turnPlayer = "p2"
    sQ17254.priorityPlayer = "p2"
    const peleus = putSpirit(sQ17254, "p2", PELEUS, 1)
    sQ17254.battle = { attackerInstanceId: peleus.instanceId, blockerInstanceId: null, directed: false }
    placeBurst(sQ17254, "p1", KINTAROG)
    const oppSp54 = putSpirit(sQ17254, "p2", VANILLA_RED, 1)
    const bazel54 = putSpirit(sQ17254, "p1", BAZEL_X, 1)
    const e1a = getCard(BAZEL_X).effects.find((e) => e.id === "SD56-TX01_B-e1a")!
    if (e1a.kind === "triggered") resolveAction(sQ17254, "p1", bazel54, e1a.action)
    assert(sQ17254.players.p1.burst === null && sQ17254.players.p1.trashCards.includes(KINTAROG), "SD56-TX01_B(Q17254): バースト効果発揮不可中は効果を発揮せずトラッシュへ")
    assert(sQ17254.players.p2.field.spirits.some((x) => x.instanceId === oppSp54.instanceId), "SD56-TX01_B(Q17254): 相手スピリットは破壊されない")

    // noBurstActivation（NO_BURST_ACT）中は発動不可
    const sNoAct = makeState("sd56-tx01b-q17254-noact")
    sNoAct.turnPlayer = "p2"
    sNoAct.priorityPlayer = "p2"
    const blocker54 = putSpirit(sNoAct, "p2", NO_BURST_ACT, 3)
    sNoAct.battle = { attackerInstanceId: blocker54.instanceId, blockerInstanceId: null, directed: false }
    placeBurst(sNoAct, "p1", KINTAROG)
    const bazelNoAct = putSpirit(sNoAct, "p1", BAZEL_X, 1)
    if (e1a.kind === "triggered") resolveAction(sNoAct, "p1", bazelNoAct, e1a.action)
    assert(sNoAct.players.p1.burst === KINTAROG, "SD56-TX01_B(Q17254): バースト発動不可中はセットに残る")

    // 2-5. Q17256：【転神】創界神はスピリット対象バーストの対象外
    const sQ17256 = makeState("sd56-tx01b-q17256", true)
    const oppGw = putNexus(sQ17256, "p2", TENSHIN_GW, 4)
    resolveAction(sQ17256, "p2", oppGw, { type: "tenshin", bp: 5000, until: "turn" })
    placeBurst(sQ17256, "p1", KINTAROG)
    const bazel56 = putSpirit(sQ17256, "p1", BAZEL_X, 1)
    act(sQ17256, "p1", { type: "attack", instanceId: bazel56.instanceId })
    // 発動確認 → モード1（スピリット2体破壊）を選ぶ
    let guard = 0
    while (sQ17256.pendingChoice && guard++ < 8) {
        const pc = sQ17256.pendingChoice
        if (pc.kind === "option") {
            const mode1 = pc.options!.find((o) => o.includes("スピリット2体を破壊")) ?? pc.options![0]!
            act(sQ17256, pc.pid, { type: "resolveChoice", option: mode1 })
        } else {
            act(sQ17256, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(sQ17256.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw.instanceId), "SD56-TX01_B(Q17256): 【転神】創界神はスピリット対象バーストの対象外")

    // 2-6. B面 #2（Lv2バースト発動後）の動かない条件：すでに回復状態 / メインステップ / Lv1
    const sReady = makeState("sd56-tx01b-e2-already-ready")
    const bazelReady = putSpirit(sReady, "p1", BAZEL_X, 2) // 回復状態
    placeBurst(sReady, "p1", SOKO_KIDAN)
    const oppLifeR = sReady.players.p2.life
    resolveAction(sReady, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    assert(sReady.players.p2.life === oppLifeR, "SD56-TX01_B #2: すでに回復状態なら相手ライフを減らせない")

    const sMain = makeState("sd56-tx01b-e2-main")
    sMain.phase = "main"
    const bazelMain = putSpirit(sMain, "p1", BAZEL_X, 2)
    bazelMain.isRested = true
    placeBurst(sMain, "p1", SOKO_KIDAN)
    const oppLifeM = sMain.players.p2.life
    resolveAction(sMain, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    assert(bazelMain.isRested === true && sMain.players.p2.life === oppLifeM, "SD56-TX01_B #2: メインステップでは発揮しない")

    const sLv1B = makeState("sd56-tx01b-e2-lv1")
    const bazelLv1 = putSpirit(sLv1B, "p1", BAZEL_X, 1) // Lv1
    bazelLv1.isRested = true
    placeBurst(sLv1B, "p1", SOKO_KIDAN)
    const oppLifeL1 = sLv1B.players.p2.life
    resolveAction(sLv1B, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    assert(bazelLv1.isRested === true && sLv1B.players.p2.life === oppLifeL1, "SD56-TX01_B #2: Lv1では発揮しない")
}

// ============================================================
console.log("=== 3. SD57-006(A)(B) オワリノ世界 / 天魔王ゴッド・ゼクス -焉ノ型-（Q24292〜Q24297・Q29459） ===")
// ============================================================
{
    // 3-1. A面 #2 召喚時6色シンボル軽減（ゴッド・ゼクス／無関係カード対照）＋ #3 自分アタックステップ最高Lv扱い
    const sSym = makeState("sd57-006-sym-lvmax")
    sSym.phase = "main"
    putNexus(sSym, "p1", OWARI, 0) // 緑＋青シンボル（ゴッド・ゼクス召喚時は6色扱い）
    const costChi = effectiveCost(sSym, "p1", getCard(CHI_GATA)) // コスト9・赤2紫2白2 → 緑青2つが赤紫白の任意2色に化けて 9-2=7
    assert(costChi === 7, `SD57-006 #2: ゴッド・ゼクス召喚時は2シンボルを任意2色軽減に使える（期待7・実測${costChi}）`)
    const costRed = effectiveCost(sSym, "p1", getCard(LOAD_X)) // コスト6・赤2白1 → 無関係カードは緑青のままなので軽減0で6
    assert(costRed === 6, `SD57-006 #2: 無関係カード召喚時は緑・青シンボルのまま（期待6・実測${costRed}）`)

    const chi = putSpirit(sSym, "p1", CHI_GATA, 1) // コア1個（通常Lv1）
    refreshLevelAsOverrides(sSym)
    assert(currentLevel(chi).level === 1, "SD57-006 #3: メインステップは通常Lv1")
    sSym.phase = "attack"
    refreshLevelAsOverrides(sSym)
    assert(currentLevel(chi).level === 3, "SD57-006 #3: 自分アタックステップはゴッド・ゼクスが最高Lv3扱い")
    sSym.turnPlayer = "p2"
    refreshLevelAsOverrides(sSym)
    assert(currentLevel(chi).level === 1, "SD57-006 #3: 相手ターンは通常Lv1")

    // 3-2. A面 転醒（動く：2色以上アタックでソウルコア配置→裏返りカウント+1・転醒時デッキ下戻し＋5色以上で起幻なし創界神最大5つ破壊）
    // 信長Lv2【神域】+1色で5色達成する場面＋起幻創界神は破壊されない場面（Q24294・Q24300）
    const sFlip = makeState("sd57-006-flip-5colors")
    const owari = putNexus(sFlip, "p1", OWARI, 0)
    // 盤面シンボル色数：赤/白(SAVER_X=2色)＋紫(VANILLA_PURPLE=1色)＋転醒後焉ノ型(青=1色)＋信長Lv2(+1色)＝5色！
    // アタッカーは2色以上（SAVER_X: 赤/白）
    putNexus(sFlip, "p1", NOBUNAGA, 3) // Lv2（コア3個）
    putSpirit(sFlip, "p1", VANILLA_PURPLE, 1)
    const atk2c = putSpirit(sFlip, "p1", SAVER_X, 1) // 2色スピリット（赤白・赤白シンボル）
    const oppSp = putSpirit(sFlip, "p2", VANILLA_RED, 1)
    const oppGw1 = putNexus(sFlip, "p2", GW_NON_KIGEN, 1)
    const oppGw2 = putNexus(sFlip, "p2", GW_NON_KIGEN, 1)
    const oppGwKigen = putNexus(sFlip, "p2", GW_KIGEN, 1) // 起幻持ち創界神（破壊不可）
    act(sFlip, "p1", { type: "attack", instanceId: atk2c.instanceId })
    assert(owari.cardId === OWARI_B && sFlip.players.p1.field.spirits.includes(owari), "SD57-006: 2色以上スピリットのアタックでソウルコアを置いて裏返る（Q24292・Q24293）")
    assert(sFlip.players.p1.soulCore?.zone === "instance" && sFlip.players.p1.soulCore.instanceId === owari.instanceId, "SD57-006: ソウルコアが移動")
    assert(countOf(sFlip, "p1") === 1, "SD57-006_B: カウント+1")
    assert(!sFlip.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "SD57-006_B 転醒時: 相手スピリット1体をデッキ下へ")
    assert(!sFlip.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw1.instanceId || g.instanceId === oppGw2.instanceId), "SD57-006_B【六天連鎖：5色】: 起幻なし相手創界神を破壊（Q24294・Q24300）")
    assert(sFlip.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGwKigen.instanceId), "SD57-006_B【六天連鎖：5色】: 起幻持ち相手創界神は破壊しない")

    // 3-3. Q24295・Q24296：究極シンボル・無色神シンボルは数えない／2色扱い1シンボル（犀ボーグ）は1色のみ → 4色止まりで創界神は破壊しない
    const s4c = makeState("sd57-006-4colors-q24295-q24296")
    const owari4 = putNexus(s4c, "p1", OWARI, 0)
    // 赤(SAVER_X)＋紫(VANILLA_PURPLE)＋白/赤1シンボル(SAI_BORG＝1色)＋転醒後青(OWARI_B)＝4色
    // これに究極(ULT_DRAG)＋無色神(GW_KIGEN)を足しても4色のまま！
    putSpirit(s4c, "p1", VANILLA_PURPLE, 1)
    putSpirit(s4c, "p1", SAI_BORG, 1)
    putSpirit(s4c, "p1", ULT_DRAG, 1)
    putNexus(s4c, "p1", GW_KIGEN, 1)
    const atk4 = putSpirit(s4c, "p1", SAVER_X, 1)
    const oppGw4 = putNexus(s4c, "p2", GW_NON_KIGEN, 1)
    act(s4c, "p1", { type: "attack", instanceId: atk4.instanceId })
    assert(owari4.cardId === OWARI_B, "SD57-006: 転醒は成立")
    assert(s4c.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw4.instanceId), "SD57-006_B(Q24295・Q24296): 究極・無色神・2色扱い1シンボルでは5色に届かず創界神は破壊しない")

    // 3-4. A面 転醒（動かない）：1色スピリットアタック／カウント4以上／ソウルコア置けず元コア0で消滅（Q29459：カウント+1なし・根幻回帰不可）
    const s1c = makeState("sd57-006-1color-noflip")
    const ow1c = putNexus(s1c, "p1", OWARI, 0)
    const red1 = putSpirit(s1c, "p1", VANILLA_RED, 1)
    act(s1c, "p1", { type: "attack", instanceId: red1.instanceId })
    assert(ow1c.cardId === OWARI, "SD57-006: 1色スピリットのアタックでは転醒しない")

    const sC4 = makeState("sd57-006-count4-noflip")
    addCount(sC4, "p1", 4)
    const owC4 = putNexus(sC4, "p1", OWARI, 0)
    const atkC4 = putSpirit(sC4, "p1", SAVER_X, 1)
    act(sC4, "p1", { type: "attack", instanceId: atkC4.instanceId })
    assert(owC4.cardId === OWARI, "SD57-006: カウント4以上では転醒しない")

    // 相手効果でネクサス破壊されるとき、ソウルコアがゲームから除外され置けず元コア0なら裏返った瞬間に最低Lvコスト未満で消滅・カウント0・根幻回帰不可（Q29459）
    const sNoSoul = makeState("sd57-006-nosoul-q29459")
    sNoSoul.turnPlayer = "p2"
    sNoSoul.priorityPlayer = "p2"
    sNoSoul.players.p1.soulCore = { zone: "removed" } // 除外されたソウルコアは転醒で置けない
    const owNoSoul = putNexus(sNoSoul, "p1", OWARI, 0)
    const p2AtkNS = putSpirit(sNoSoul, "p2", VANILLA_RED, 1)
    sNoSoul.players.p2.hand = [MAGIC_DESTROY_NEXUS]
    act(sNoSoul, "p2", { type: "attack", instanceId: p2AtkNS.instanceId })
    castFlashMagic(sNoSoul, "p2", 0)
    assert(!sNoSoul.players.p1.field.nexuses.includes(owNoSoul) && !sNoSoul.players.p1.field.spirits.includes(owNoSoul), "SD57-006(Q29459): ソウルコアを置けず元コア0なら消滅し根幻回帰も発揮しない")
    assert(sNoSoul.players.p1.trashCards.includes(OWARI), "SD57-006(Q29459): 表のカードとしてトラッシュに置かれる")
    assert(countOf(sNoSoul, "p1") === 0, "SD57-006(Q29459): 転醒中断のためカウントは増えない")
    checkNoBackFaceOffField(sNoSoul)

    // 3-5. B面【根幻回帰】（Q24297・Q1372・Q31613）：相手バウンスで裏返して配置（合体ブレイヴを配置前に分離して残し軽減に使用・自身シンボルは軽減不可・カウント増えず）
    const sKK = makeState("sd57-006b-kongenkaiki")
    sKK.turnPlayer = "p2"
    sKK.priorityPlayer = "p2"
    sKK.players.p1.reserve = 3 // コスト4(軽減緑1青1)に対してリザーブ3。合体ブレイヴ(緑1)の分離後軽減1で3コスト支払える（自身青シンボルは軽減不可のため軽減1のみ＝ちょうど3コスト）
    const owB = putSpirit(sKK, "p1", OWARI_B, 2) // 2コア乗せておき、分離ブレイヴに1コア移してスピリット状態で残せる
    const brKK = createInstance(BRAVE_GREEN, sKK.turn, 0)
    attachBrave(sKK, "p1", owB, brKK)
    const p2AtkKK = putSpirit(sKK, "p2", VANILLA_RED, 1)
    sKK.players.p2.hand = [MAGIC_BOUNCE]
    act(sKK, "p2", { type: "attack", instanceId: p2AtkKK.instanceId })
    castFlashMagic(sKK, "p2", 0)
    flushBraveKeeps(sKK)
    assert(sKK.players.p1.field.nexuses.some((n) => n.cardId === OWARI), "SD57-006_B【根幻回帰】(Q24297): 相手効果バウンス時に裏返してオワリノ世界を配置")
    assert(countOf(sKK, "p1") === 0, "SD57-006_B【根幻回帰】(Q24297): 配置扱いなのでカウントは増えない")
    assert(sKK.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE_GREEN), "SD57-006_B【根幻回帰】(Q1372): 合体ブレイヴは配置前に分離してスピリット状態で残る")
    assert(sKK.players.p1.reserve === 1, `SD57-006_B【根幻回帰】(Q31613): 自身の青シンボルは軽減不可・ブレイヴ緑1軽減で3コスト支払い＋残1コアがリザーブへ（3-3+1=1、実測${sKK.players.p1.reserve}）`)
}

// ============================================================
console.log("=== 4. SD57-TX01(A)(B) 天魔王ゴッド・ゼクス -地ノ型- / -天ノ型-（Q17294〜Q17300・Q24300） ===")
// ============================================================
{
    // 4-1. A面 #1 名称扱い（手札・トラッシュ・場すべてで「天魔王ゴッド・ゼクス」扱い）
    const sName = makeState("sd57-tx01-name")
    assert(trashCardNameMatches(CHI_GATA, "天魔王ゴッド・ゼクス", sName, true), "SD57-TX01 #1: 場以外でもカード名：「天魔王ゴッド・ゼクス」として扱う")

    // 4-2. A面 #2 相手スピリット/マジック耐性（マジックバウンス受けない／アルティメット効果は受ける）
    const sImm = makeState("sd57-tx01-immune")
    sImm.turnPlayer = "p2"
    sImm.priorityPlayer = "p2"
    const chiImm = putSpirit(sImm, "p1", CHI_GATA, 1)
    const p2AtkImm = putSpirit(sImm, "p2", VANILLA_RED, 1)
    sImm.players.p2.hand = [MAGIC_BOUNCE]
    act(sImm, "p2", { type: "attack", instanceId: p2AtkImm.instanceId })
    castFlashMagic(sImm, "p2", 0)
    assert(sImm.players.p1.field.spirits.includes(chiImm), "SD57-TX01 #2: 相手のマジック効果を受けない")
    // アルティメットの効果は受ける
    const oppUlt = putSpirit(sImm, "p2", ULT_DRAG, 3)
    resolveAction(sImm, "p2", oppUlt, { type: "return", to: "hand", count: 1 })
    assert(!sImm.players.p1.field.spirits.includes(chiImm) && sImm.players.p1.hand.includes(CHI_GATA), "SD57-TX01 #2: 相手のアルティメット効果は受ける")

    // 4-3. A面 #3 アタック時（1回目：相手バースト破棄＋回復／2回目：バースト破棄のみで回復しない）
    const sAtk = makeState("sd57-tx01-attack-e3")
    const chiAtk = putSpirit(sAtk, "p1", CHI_GATA, 1) // Lv1なので六天転醒は発動しない
    placeBurst(sAtk, "p2", SOKO_KIDAN)
    act(sAtk, "p1", { type: "attack", instanceId: chiAtk.instanceId })
    assert(sAtk.players.p2.burst === null && sAtk.players.p2.trashCards.includes(SOKO_KIDAN), "SD57-TX01 #3: 1回目アタックで相手バースト破棄")
    assert(chiAtk.isRested === false, "SD57-TX01 #3: 1回目アタックで回復")
    assert(chiAtk.cardId === CHI_GATA, "SD57-TX01 #4: Lv1では《六天転醒》不可")
    passBattleToEnd(sAtk)

    // 2回目アタック：バースト破棄は再び発揮するが、回復はターン1回のためしない
    placeBurst(sAtk, "p2", SOKO_KIDAN)
    act(sAtk, "p1", { type: "attack", instanceId: chiAtk.instanceId })
    assert(sAtk.players.p2.burst === null, "SD57-TX01 #3: 2回目アタックでも相手バースト破棄は発揮")
    assert(chiAtk.isRested === true, "SD57-TX01 #3: 2回目アタックでは回復しない（ターンに1回）")
    passBattleToEnd(sAtk)

    // 4-4. A面 #4《六天転醒》：4色以下ならそのまま裏返る（相手ライフ減らない）／究極・無色神・2色扱い1シンボルは増えない（Q17295〜Q17297）
    const sR4 = makeState("sd57-tx01-rokuten-4c")
    const chi4 = putSpirit(sR4, "p1", CHI_GATA, 2) // Lv2（白1色）
    putSpirit(sR4, "p1", VANILLA_RED, 1) // 赤
    putSpirit(sR4, "p1", VANILLA_PURPLE, 1) // 紫
    putSpirit(sR4, "p1", SAI_BORG, 1) // 白/赤1シンボル（既存色と重複→色数増えず3色のまま）
    putSpirit(sR4, "p1", ULT_DRAG, 1) // 究極（数えない）
    putNexus(sR4, "p1", GW_KIGEN, 1) // 無色神（数えない）
    const oppLife4 = sR4.players.p2.life
    act(sR4, "p1", { type: "attack", instanceId: chi4.instanceId })
    assert(chi4.cardId === TEN_GATA, "SD57-TX01《六天転醒》(Q17295): 4色以下でそのまま裏返る")
    assert(sR4.players.p2.life === oppLife4, "SD57-TX01《六天転醒》(Q17296・Q17297): 4色以下では相手ライフを減らさない")
    assert(countOf(sR4, "p1") === 1, "SD57-TX01_B: カウント+1")

    // 4-5. A面 #4《六天転醒》：信長Lv2【神域】+1色込みで5色達成 → 相手ライフ1個をトラッシュへ置いて裏返る＋合体ブレイヴ継続（Q17295・Q24300）
    // さらに裏返った天ノ型の転醒時【六天連鎖：5色】で【重装甲】・コア下限1を貫通して消滅（Q17299）、消滅残存は止めない（Q17299）
    const sR5 = makeState("sd57-tx01-rokuten-5c-nobunaga")
    const chi5 = putSpirit(sR5, "p1", CHI_GATA, 2) // Lv2（白1色）
    const br5 = createInstance(BRAVE_C3, sR5.turn, 0)
    attachBrave(sR5, "p1", chi5, br5)
    // 白(地ノ型)＋赤(BRAVE_C3)＋紫(VANILLA_PURPLE)＋緑(VANILLA_GREEN)＝4色＋信長Lv2(+1色)＝5色！
    putNexus(sR5, "p1", NOBUNAGA, 3) // Lv2（コア3個）
    putSpirit(sR5, "p1", VANILLA_PURPLE, 1)
    putSpirit(sR5, "p1", VANILLA_GREEN, 1)
    const oppValk = putSpirit(sR5, "p2", VALKYRIE, 1) // 仮面：相手効果でコア1個より少なくならない
    const oppArm = putSpirit(sR5, "p2", GERONIMOND, 1) // 【重装甲：赤/白】
    const oppNile = putSpirit(sR5, "p2", NILE_BIRD, 1) // 相手効果で消滅時ボイドから1コア置き疲労残存
    const oppLife5 = sR5.players.p2.life
    const oppTrashCoresBefore = sR5.players.p2.trashCores
    act(sR5, "p1", { type: "attack", instanceId: chi5.instanceId })
    assert(chi5.cardId === TEN_GATA, "SD57-TX01《六天転醒》(Q17295・Q24300): 信長Lv2【神域】込み5色で裏返る")
    assert(sR5.players.p2.life === oppLife5 - 1, "SD57-TX01《六天転醒》: 5色以上で相手ライフ1個をトラッシュへ")
    assert(sR5.players.p2.trashCores >= oppTrashCoresBefore + 1, "SD57-TX01《六天転醒》: 相手ライフのコアはトラッシュへ置かれる")
    assert(bravesOf(sR5.players.p1, chi5).length === 1 && bravesOf(sR5.players.p1, chi5)[0]!.cardId === BRAVE_C3, "SD57-TX01《六天転醒》: 合体ブレイヴは転醒しても合体継続")
    assert(!sR5.players.p2.field.spirits.some((x) => x.instanceId === oppValk.instanceId), "SD57-TX01_B【六天連鎖：5色】(Q17299): コア下限1を貫通して消滅")
    assert(!sR5.players.p2.field.spirits.some((x) => x.instanceId === oppArm.instanceId), "SD57-TX01_B【六天連鎖：5色】(Q17299): 【重装甲：赤/白】を貫通して消滅")
    assert(sR5.players.p2.field.spirits.some((x) => x.instanceId === oppNile.instanceId) && oppNile.isRested, "SD57-TX01_B【六天連鎖：5色】(Q17299): 消滅待機からの「フィールドに残る」効果は止めない")

    // 4-6. B面 4色以下ではコア下限1・【重装甲】を貫通できない
    const sB4 = makeState("sd57-tx01b-4c-blocked")
    const ten4 = putSpirit(sB4, "p1", TEN_GATA, 2) // 1色のみ
    const oppValk4 = putSpirit(sB4, "p2", VALKYRIE, 1)
    const oppArm4 = putSpirit(sB4, "p2", GERONIMOND, 1)
    act(sB4, "p1", { type: "attack", instanceId: ten4.instanceId })
    assert(sB4.players.p2.field.spirits.some((x) => x.instanceId === oppValk4.instanceId) && oppValk4.cores === 1, "SD57-TX01_B 4色以下: コア下限1を貫通しない")
    assert(sB4.players.p2.field.spirits.some((x) => x.instanceId === oppArm4.instanceId) && oppArm4.cores === 1, "SD57-TX01_B 4色以下: 【重装甲：赤/白】を貫通しない")

    // 4-7. B面 Q17300：5色以上でも【転神】創界神ネクサスはコア除去の対象外
    const sB300 = makeState("sd57-tx01b-q17300")
    const ten300 = putSpirit(sB300, "p1", TEN_GATA, 2)
    putNexus(sB300, "p1", NOBUNAGA, 3) // Lv2（コア3個）
    putSpirit(sB300, "p1", VANILLA_PURPLE, 1)
    putSpirit(sB300, "p1", VANILLA_GREEN, 1)
    putSpirit(sB300, "p1", VANILLA_BLUE, 1)
    const oppGw300 = putNexus(sB300, "p2", TENSHIN_GW, 4)
    resolveAction(sB300, "p2", oppGw300, { type: "tenshin", bp: 5000, until: "turn" })
    act(sB300, "p1", { type: "attack", instanceId: ten300.instanceId })
    assert(oppGw300.cores === 4, "SD57-TX01_B(Q17300): 5色以上でも【転神】創界神ネクサスは対象外（コア4のまま）")

    // 4-8. B面 Lv2･Lv3 耐性＋【六天連鎖：6色】全自スピリットアンブロッカブル（信長Lv2込み6色／Lv1の5色・天ノ型Lv1はブロック可能）
    const sB6 = makeState("sd57-tx01b-6c-unblockable")
    putSpirit(sB6, "p1", TEN_GATA, 2) // Lv2（白）
    putNexus(sB6, "p1", NOBUNAGA, 2) // Lv2（コア2個：6色扱い1シンボルで5色目＋【神域】+1色で6色！）
    const allyAtk = putSpirit(sB6, "p1", VANILLA_RED, 1) // 赤
    putSpirit(sB6, "p1", VANILLA_PURPLE, 1) // 紫
    putSpirit(sB6, "p1", VANILLA_GREEN, 1) // 緑
    const oppBlk = putSpirit(sB6, "p2", VANILLA_BLUE, 1)
    act(sB6, "p1", { type: "attack", instanceId: allyAtk.instanceId })
    // フラッシュ通過してブロック宣言へ
    act(sB6, sB6.priorityPlayer, { type: "pass" })
    act(sB6, sB6.priorityPlayer, { type: "pass" })
    const blkErr6 = handleAction(sB6, "p2", { type: "block", instanceId: oppBlk.instanceId })
    assert(blkErr6 !== null, `SD57-TX01_B Lv2【六天連鎖：6色】: 6色ある間は自分のスピリットがブロックされない（err=${blkErr6}）`)

    // 信長をLv1（コア1個）に下げて5色に落とすとブロック可能になる
    const sB5 = makeState("sd57-tx01b-5c-blockable")
    putSpirit(sB5, "p1", TEN_GATA, 2) // Lv2
    putNexus(sB5, "p1", NOBUNAGA, 1) // Lv1（ボーナスなし→5色止まり）
    const allyAtk5 = putSpirit(sB5, "p1", VANILLA_RED, 1)
    putSpirit(sB5, "p1", VANILLA_PURPLE, 1)
    putSpirit(sB5, "p1", VANILLA_GREEN, 1)
    const oppBlk5 = putSpirit(sB5, "p2", VANILLA_BLUE, 1)
    act(sB5, "p1", { type: "attack", instanceId: allyAtk5.instanceId })
    act(sB5, sB5.priorityPlayer, { type: "pass" })
    act(sB5, sB5.priorityPlayer, { type: "pass" })
    const blkErr5 = handleAction(sB5, "p2", { type: "block", instanceId: oppBlk5.instanceId })
    assert(blkErr5 === null, `SD57-TX01_B 5色以下: ブロック可能（err=${blkErr5}）`)

    // Lv1では耐性・アンブロッカブルともに無効
    const sBLv1 = makeState("sd57-tx01b-lv1-no-immune")
    sBLv1.turnPlayer = "p2"
    sBLv1.priorityPlayer = "p2"
    const tenLv1 = putSpirit(sBLv1, "p1", TEN_GATA, 1) // Lv1
    const p2AtkL1 = putSpirit(sBLv1, "p2", VANILLA_RED, 1)
    sBLv1.players.p2.hand = [MAGIC_BOUNCE]
    act(sBLv1, "p2", { type: "attack", instanceId: p2AtkL1.instanceId })
    castFlashMagic(sBLv1, "p2", 0)
    assert(!sBLv1.players.p1.field.spirits.includes(tenLv1) && sBLv1.players.p1.hand.includes(CHI_GATA), "SD57-TX01_B Lv1: マジック耐性が無効で手札に戻る（表カードとして戻る）")
    checkNoBackFaceOffField(sBLv1)
}

console.log("すべてのチェックに合格しました 🎉（part2422）")
