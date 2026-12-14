// smoke パート1400（BS32 u11：F20 黄蛇童子・F21 鍛冶師カメミツ・F22 五聖童子・海竜明王）
// 設計の参照先: docs/design/BS32_PLAN_blue.md / docs/design/BS32_UNITS.md / docs/design/BS32_QA.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { payAssistCandidates } from "../../shared/rules/activation"
import { instEffectsSuppressed } from "../../shared/rules/level"

const KOUDA = "BS32-046" // 黄蛇童子（青・スピリット・コスト1）
const KAMEMITSU = "BS32-047" // 鍛冶師カメミツ（青・スピリット・コスト2）
const GOSEI = "BS32-048" // 五聖童子（青・スピリット・コスト3）
const KAIRYU = "BS32-049" // 海竜明王（青・スピリット・コスト4）
const BURUAN = "BS32-050" // ブル庵和尚（青・スピリット・コスト4・バニラ）
const SENJU = "BS32-X06" // 蓮華王センジュ（青・スピリット・コスト8・青軽減4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const NEXUS = "BS01-106" // 隠されたる賢者の樹（緑・ネクサス・コスト4・Lv1:0/Lv2:3）
const ESAR = "BS15-015" // 吸血令嬢エサルフリーダ（紫・Lv2で相手ネクサスすべてのLvコスト+1）
const PAGU = "BS16-047" // 警備兵パグ（青・Lv2で自分ネクサス破壊時、自身のコア1トラッシュで残す）
const DEEPSEA = "BS23-084" // ディープシーイリュージョン（青マジック・1回限りネクサス疲労で1コスト）
const HANA = "BS09-063" // 花の宮殿（黄ネクサス・Lv2お互いのアタックステップ相手ネクサス疲労不可）
const KINTAROG = "BS14-010" // 皇牙獣キンタローグ・ベアー（赤・召喚時BP4000以下2体破壊＋召喚時後バースト）
const ROMEDA = "BSC18-033" // 歌姫ロメーダ（黄・Lv1-3破壊時残す、Lv2-3召喚時）
const ANOLE = "BS15-056" // ナイト・アノール（紫ブレイヴ・『このブレイヴの召喚時』相手スピリットコア1リザーブ）
const GADFANT = "SD11-005" // ダーク・ガドファント（白・Lv1-2召喚時BP2000以下戻す、Lv2重装甲：赤/青）
const S_BURST_BLUE = "BS32-082" // 観音千撃掌（青・Sバースト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KOUDA).name === "黄蛇童子" && getCard(KOUDA).cost === 1, "KOUDA=黄蛇童子")
    assert(getCard(KAMEMITSU).name === "鍛冶師カメミツ" && getCard(KAMEMITSU).cost === 2, "KAMEMITSU=鍛冶師カメミツ")
    assert(getCard(GOSEI).name === "五聖童子" && getCard(GOSEI).cost === 3, "GOSEI=五聖童子")
    assert(getCard(KAIRYU).name === "海竜明王" && getCard(KAIRYU).cost === 4, "KAIRYU=海竜明王")
    assert(getCard(BURUAN).name === "ブル庵和尚" && getCard(BURUAN).effects.length === 0, "BURUAN=ブル庵和尚バニラ")
    assert(getCard(SENJU).name === "蓮華王センジュ" && getCard(SENJU).cost === 8, "SENJU=蓮華王センジュ")
    assert(getCard(ESAR).name === "吸血令嬢エサルフリーダ", "ESAR=吸血令嬢エサルフリーダ")
    assert(getCard(PAGU).name === "警備兵パグ", "PAGU=警備兵パグ")
    assert(getCard(DEEPSEA).name === "ディープシーイリュージョン", "DEEPSEA=ディープシーイリュージョン")
    assert(getCard(HANA).name === "花の宮殿", "HANA=花の宮殿")
    assert(getCard(KINTAROG).name === "皇牙獣キンタローグ・ベアー", "KINTAROG=皇牙獣キンタローグ・ベアー")
    assert(getCard(ROMEDA).name === "歌姫ロメーダ", "ROMEDA=歌姫ロメーダ")
    assert(getCard(ANOLE).name === "ナイト・アノール", "ANOLE=ナイト・アノール")
    assert(getCard(GADFANT).name === "ダーク・ガドファント", "GADFANT=ダーク・ガドファント")
    assert(getCard(S_BURST_BLUE).name === "観音千撃掌", "S_BURST_BLUE=観音千撃掌")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// ============================================================
// F20: BS32-046 黄蛇童子
// ============================================================

console.log("=== 1. F20: 相手効果でネクサス2つ同時破壊 → 1回でコア4個置く ===")
{
    const s = game("f20-simultaneous-2")
    const kouda = putSpirit(s, "p1", KOUDA, 1)
    putNexus(s, "p1", NEXUS, 0)
    putNexus(s, "p1", NEXUS, 0)
    resolveAction(s, "p2", null, { type: "destroy", nexus: "only", count: 0, all: true }, undefined, undefined, "magic")
    assert(s.players.p1.field.nexuses.length === 0, "ネクサス2つともトラッシュへ")
    assert(kouda.cores === 5, `同時2つ破壊でコア4個増える（1→5、実際=${kouda.cores}）`)
}

console.log("=== 2. F20: 同時2つ破壊のうち1つをフィールドに残す → 残り1つ分の2個だけ置く ===")
{
    const s = game("f20-one-saved", true)
    const kouda = putSpirit(s, "p1", KOUDA, 1)
    putSpirit(s, "p1", PAGU, 3) // Lv2（コア3）。1回使うとコア2（Lv1）になり2回目は使えない
    putNexus(s, "p1", NEXUS, 0)
    putNexus(s, "p1", NEXUS, 0)
    resolveAction(s, "p2", null, { type: "destroy", nexus: "only", count: 0, all: true }, undefined, undefined, "magic")
    // 誘発順選択（ターンプレイヤー p1）：パグ（残す）を先に選ぶ
    assert(s.pendingChoice?.triggerOrder !== undefined, "誘発順の選択待ちが出る")
    const paguOpt = s.pendingChoice!.options!.find((o) => o.includes("パグ"))
    assert(paguOpt !== undefined, "パグの誘発が列にある")
    handleAction(s, "p1", { type: "resolveChoice", option: paguOpt! })
    for (let guard = 0; guard < 20 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.triggerOrder) {
            const kOpt = pc.options!.find((o) => o.includes("黄蛇童子")) ?? pc.options![0]!
            handleAction(s, pc.pid, { type: "resolveChoice", option: kOpt })
        } else if (pc.kind === "option" && pc.options) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.candidates.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "選択待ちがすべて解消している")
    assert(s.players.p1.field.nexuses.length === 1, `ネクサス1つがフィールドに残る（実際=${s.players.p1.field.nexuses.length}）`)
    assert(kouda.cores === 3, `1つ残したので残り1つ分の2個だけ置く（1→3、実際=${kouda.cores}）`)
}

console.log("=== 3. F20: 破壊されたネクサスがすべてフィールドに残った → 0個（不発） ===")
{
    const s = game("f20-all-saved", true)
    const kouda = putSpirit(s, "p1", KOUDA, 1)
    putSpirit(s, "p1", PAGU, 3)
    putNexus(s, "p1", NEXUS, 0)
    resolveAction(s, "p2", null, { type: "destroy", nexus: "only", count: 0, all: true }, undefined, undefined, "magic")
    assert(s.pendingChoice?.triggerOrder !== undefined, "誘発順の選択待ち")
    const paguOpt = s.pendingChoice!.options!.find((o) => o.includes("パグ"))!
    handleAction(s, "p1", { type: "resolveChoice", option: paguOpt! })
    for (let guard = 0; guard < 15 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.candidates.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "選択待ちがすべて解消している")
    assert(s.players.p1.field.nexuses.length === 1, `ネクサスがフィールドに残る（実際=${s.players.p1.field.nexuses.length}）`)
    assert(kouda.cores === 1, `全部残ったのでコアは増えない（1のまま、実際=${kouda.cores}）`)
}

console.log("=== 4. F20: 相手効果によるLvコスト上昇（エサルフリーダLv2）でネクサス消滅 → 2個（2つなら4個） ===")
{
    const s = game("f20-lv-cost-up")
    const kouda = putSpirit(s, "p1", KOUDA, 1)
    putNexus(s, "p1", NEXUS, 0)
    putNexus(s, "p1", NEXUS, 0)
    // 相手ターンに BS15-015 吸血令嬢エサルフリーダを Lv2（コア2）で召喚 → Lv1コストが 0→1 になり2つ同時消滅
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand.push(ESAR)
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, cores: 2 })
    assert(err === null, `エサルフリーダ召喚が通る: ${err ?? ""}`)
    assert(s.players.p1.field.nexuses.length === 0, "相手Lvコスト+1でネクサス2つとも消滅")
    assert(kouda.cores === 5, `相手Lvコスト上昇による2つ消滅でコア4個増える（1→5、実際=${kouda.cores}）`)
}

console.log("=== 5. F20: 相手効果によるネクサスからのコア除去で消滅 → 2個置く ===")
{
    const s = game("f20-opp-core-remove")
    const kouda = putSpirit(s, "p1", KOUDA, 1)
    const nx = putNexus(s, "p1", NEXUS, 1) // コア1個載せている
    const esar = putSpirit(s, "p2", ESAR, 2) // Lv1コストを1に上げる（コア1なのでまだ残る）
    assert(s.players.p1.field.nexuses.length === 1, "コア1個あるのでまだ消滅しない")
    // 相手効果でネクサスのコア1個をリザーブに置く → 0個になり消滅
    resolveAction(
        s,
        "p2",
        esar,
        { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", count: 1 },
        nx.instanceId,
        undefined,
        "spirit",
    )
    assert(s.players.p1.field.nexuses.length === 0, "相手効果のコア除去でネクサスが消滅")
    assert(kouda.cores === 3, `相手効果のコア除去による消滅でコア2個増える（1→3、実際=${kouda.cores}）`)
}

console.log("=== 6. F20: 相手のLvコスト上昇がある中で、自分がネクサスのコアを払って消滅 → 発揮しない ===")
{
    const s = game("f20-self-pay-vanish")
    const kouda = putSpirit(s, "p1", KOUDA, 1)
    const nx = putNexus(s, "p1", NEXUS, 1) // コア1個
    putSpirit(s, "p2", ESAR, 2) // 相手のLvコスト+1でLv1コスト1
    s.players.p1.hand.push(VANILLA) // コスト1のスピリット
    s.players.p1.reserve = 1 // 維持コア1個はリザーブから、コスト1はネクサス上から払う
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        paySources: [{ instanceId: nx.instanceId, count: 1 }],
    })
    assert(err === null, `召喚が通る: ${err ?? ""}`)
    assert(s.players.p1.field.nexuses.length === 0, "自分でコアを払ってネクサスが消滅した")
    assert(kouda.cores === 1, `自分の支払いで消滅したので発揮しない（1のまま、実際=${kouda.cores}）`)
}

console.log("=== 7. F20: 自分の効果での破壊／黄蛇童子自身が同時破壊待機 → 発揮しない ===")
{
    // 自分の効果での破壊
    const s1 = game("f20-own-effect-destroy")
    const kouda1 = putSpirit(s1, "p1", KOUDA, 1)
    putNexus(s1, "p1", NEXUS, 0)
    resolveAction(s1, "p1", kouda1, { type: "destroy", nexus: "only", side: "own", count: 0, all: true }, undefined, undefined, "spirit")
    assert(s1.players.p1.field.nexuses.length === 0, "自分の効果でネクサス破壊")
    assert(kouda1.cores === 1, `自分の効果での破壊は発揮しない（1のまま、実際=${kouda1.cores}）`)

    // 黄蛇童子自身が同時に破壊待機
    const s2 = game("f20-self-also-destroyed")
    putSpirit(s2, "p1", KOUDA, 1)
    putNexus(s2, "p1", NEXUS, 0)
    const resBefore = s2.players.p1.reserve
    resolveAction(
        s2,
        "p2",
        null,
        {
            type: "sequence",
            actions: [
                { type: "destroy", nexus: "only", count: 0, all: true },
                { type: "destroy", count: 0, all: true },
            ],
        },
        undefined,
        undefined,
        "magic",
    )
    // 黄蛇童子も破壊されるので、上に載っていた1コアだけリザーブに戻り、+2コアは増えない
    assert(s2.players.p1.field.spirits.length === 0, "黄蛇童子も破壊された")
    assert(s2.players.p1.reserve === resBefore + 1, `同時破壊時は発揮せずコアも増えない（期待=${resBefore + 1}、実際=${s2.players.p1.reserve}）`)
}

// ============================================================
// F21: BS32-047 鍛冶師カメミツ
// ============================================================

console.log("=== 8. F21: 自分のメインステップに蓮華王センジュ召喚、回復ネクサス2つ疲労＋残りコア払い ===")
{
    const s = game("f21-senju-summon")
    putSpirit(s, "p1", KAMEMITSU, 1) // 青シンボル1 → センジュ(コスト8・青軽減4)の軽減後コストは7
    const nx1 = putNexus(s, "p1", NEXUS, 0)
    const nx2 = putNexus(s, "p1", NEXUS, 0)
    s.players.p1.hand.push(SENJU)
    s.players.p1.reserve = 6 // 残りコスト5（7-2）＋維持コア1＝6
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: [nx1.instanceId, nx2.instanceId],
    })
    assert(err === null, `蓮華王センジュの召喚が通る: ${err ?? ""}`)
    assert(nx1.isRested && nx2.isRested, "指定した2つのネクサスが疲労する")
    assert(s.players.p1.reserve === 0, `残りコスト5＋維持コア1＝6を消費（残0、実際=${s.players.p1.reserve}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SENJU), "蓮華王センジュが場に出ている")
}

console.log("=== 9. F21: カメミツ2体いても同じネクサスは重複せず1回だけ ===")
{
    const s = game("f21-two-kamemitsu")
    putSpirit(s, "p1", KAMEMITSU, 1)
    putSpirit(s, "p1", KAMEMITSU, 1)
    const nx1 = putNexus(s, "p1", NEXUS, 0)
    const cands = payAssistCandidates(s, "p1", { cardId: SENJU, flash: false })
    assert(cands.length === 1 && cands[0]!.instanceId === nx1.instanceId, `カメミツ2体でも候補は1件（実際=${cands.length}）`)
    s.players.p1.hand.push(SENJU)
    // 同じネクサスを2回指定するのは拒否される
    const dupErr = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: [nx1.instanceId, nx1.instanceId],
    })
    assert(dupErr !== null, "同じネクサスの重複指定は拒否される")
}

console.log("=== 10. F21: BS23-084 と重なったときカメミツ側が優先され BS23-084 の使い切り枠が消費されない ===")
{
    const s = game("f21-overlap-bs23-084")
    putSpirit(s, "p1", KAMEMITSU, 1)
    const nx1 = putNexus(s, "p1", NEXUS, 0)
    // BS23-084 ディープシーイリュージョン（メイン効果）を使って summonPayByNexusExhaustForPid を積む
    s.players.p1.hand.push(DEEPSEA)
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(castErr === null, `BS23-084 の使用が通る: ${castErr ?? ""}`)
    assert(
        s.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "summonPayByNexusExhaustForPid")),
        "BS23-084 の使い切り枠が積まれている",
    )
    // カメミツと重なる蓮華王センジュをネクサス疲労で召喚
    s.players.p1.hand.push(SENJU)
    s.players.p1.reserve = 10
    const sumErr = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: [nx1.instanceId],
    })
    assert(sumErr === null, `重なった状態でのセンジュ召喚が通る: ${sumErr ?? ""}`)
    assert(
        s.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "summonPayByNexusExhaustForPid")),
        "カメミツ側が優先され BS23-084 の使い切り枠がまだ残っている",
    )
}

console.log("=== 11. F21: 対象外・タイミング外・疲労済み・花の宮殿Lv2・コスト超過・維持コア充当不可 ===")
{
    // (a) 蓮華王センジュ以外は不可
    const s1 = game("f21-wrong-card")
    putSpirit(s1, "p1", KAMEMITSU, 1)
    const nx1 = putNexus(s1, "p1", NEXUS, 0)
    s1.players.p1.hand.push(BURUAN)
    const r1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [nx1.instanceId] })
    assert(r1 !== null, "蓮華王センジュ以外ではカメミツのネクサス疲労は使えない")

    // (b) アタックステップ／相手ターンは候補に出ない
    const s2 = game("f21-wrong-timing")
    putSpirit(s2, "p1", KAMEMITSU, 1)
    putNexus(s2, "p1", NEXUS, 0)
    s2.phase = "attack"
    assert(payAssistCandidates(s2, "p1", { cardId: SENJU, flash: false }).length === 0, "アタックステップでは候補に出ない")
    s2.phase = "main"
    s2.turnPlayer = "p2"
    assert(payAssistCandidates(s2, "p1", { cardId: SENJU, flash: false }).length === 0, "相手ターンでは候補に出ない")

    // (c) 疲労済みネクサスは指定不可
    const s3 = game("f21-rested-nexus")
    putSpirit(s3, "p1", KAMEMITSU, 1)
    const nx3 = putNexus(s3, "p1", NEXUS, 0)
    nx3.isRested = true
    s3.players.p1.hand.push(SENJU)
    const r3 = handleAction(s3, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [nx3.instanceId] })
    assert(r3 !== null, "疲労済みネクサスは指定できない")

    // (d) BS09-063 花の宮殿Lv2（相手ネクサス疲労不可）がある間は不可
    const s4 = game("f21-hana-block")
    putSpirit(s4, "p1", KAMEMITSU, 1)
    const nx4 = putNexus(s4, "p1", NEXUS, 0)
    putNexus(s4, "p2", HANA, 2) // 花の宮殿Lv2（お互いのアタックステップ）
    s4.players.p1.hand.push(DEEPSEA)
    handleAction(s4, "p1", { type: "castMagic", handIndex: 0 })
    s4.phase = "attack"
    refreshLevelAsOverrides(s4)
    assert(payAssistCandidates(s4, "p1", { cardId: SENJU, flash: false }).length === 0, "花の宮殿Lv2中はネクサス疲労の支払いが候補に出ない")
    assert(!nx4.isRested, "ネクサスは疲労していない")

    // (e) 軽減後残りコストを超える指定は拒否される（センジュ：青シンボル4つで軽減後コスト4に対し、ネクサス5つ指定）
    const s5 = game("f21-over-cost")
    putSpirit(s5, "p1", KAMEMITSU, 1)
    putSpirit(s5, "p1", BURUAN, 1)
    putSpirit(s5, "p1", BURUAN, 1)
    putSpirit(s5, "p1", BURUAN, 1) // 青シンボル計4 → 軽減後コスト4
    const nxs = Array.from({ length: 5 }, () => putNexus(s5, "p1", NEXUS, 0))
    s5.players.p1.hand.push(SENJU)
    const r5 = handleAction(s5, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: nxs.map((n) => n.instanceId),
    })
    assert(r5 !== null, "軽減後残りコストを超えるネクサス疲労の指定は拒否される")

    // (f) 維持コアへの充当は不可（軽減後コスト4をネクサス4つで払っても、リザーブ0なら維持コア不足で不可）
    s5.players.p1.reserve = 0
    const r6 = handleAction(s5, "p1", {
        type: "summon",
        handIndex: 0,
        shinsokuAssistInstanceIds: nxs.slice(0, 4).map((n) => n.instanceId),
    })
    assert(r6 !== null, "コスト全額をネクサス疲労で賄えても、維持コアが無ければ召喚できない")
}

// ============================================================
// F22: BS32-048 五聖童子
// ============================================================

console.log("=== 12. F22: 五聖童子で自分/相手の召喚時持ちスピリットの効果が止まり、召喚時後バーストも発動しない ===")
{
    const s = game("f22-disable-both-and-no-burst")
    putSpirit(s, "p1", GOSEI, 1)
    const oppTarget = putSpirit(s, "p2", VANILLA, 1) // BP1000（キンタローグの召喚時BP4000以下2体破壊の対象になり得る）
    placeBurst(s, "p2", KINTAROG) // 相手が『相手の召喚時発揮後』バーストをセット
    s.players.p1.hand.push(KINTAROG)
    const p2HandBefore = s.players.p2.hand.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `キンタローグ召喚が通る: ${err ?? ""}`)
    const kin = s.players.p1.field.spirits.find((sp) => sp.cardId === KINTAROG)!
    assert(instEffectsSuppressed(kin), "召喚時効果持ちスピリットは効果が無効化されている")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "召喚時効果が発揮されず相手スピリットが破壊されない")
    assert(s.players.p2.burst !== null && s.players.p2.hand.length === p2HandBefore, "召喚時効果が発揮されなかったので召喚時後バーストも発動しない")
}

console.log("=== 13. F22: Lv不足で召喚時が無効な間は止まらず、Lv上昇で召喚時が有効になれば止まる ===")
{
    const s = game("f22-level-gating")
    putSpirit(s, "p1", GOSEI, 1)
    const romeda = putSpirit(s, "p2", ROMEDA, 1) // Lv1（召喚時はLv2-3なので未有効）
    assert(!instEffectsSuppressed(romeda), "歌姫ロメーダLv1（召喚時未有効）は五聖童子に止められない")
    romeda.cores = 3 // Lv2へ上昇（召喚時が有効になる）
    refreshLevelAsOverrides(s)
    assert(instEffectsSuppressed(romeda), "歌姫ロメーダLv2（召喚時有効）は五聖童子に止められる")
}

console.log("=== 14. F22: 合体ブレイヴの召喚時は止まらない（Q5453）／重装甲：青は防ぐ（Q5452） ===")
{
    // 召喚時効果持ちスピリットに直接合体で召喚したブレイヴの『このブレイヴの召喚時』は止まらない（Q5453）
    const s1 = game("f22-brave-not-disabled")
    putSpirit(s1, "p1", GOSEI, 1)
    const host = putSpirit(s1, "p1", KINTAROG, 1) // 召喚時効果持ち・コスト4以上
    const foe = putSpirit(s1, "p2", VANILLA, 2)
    s1.players.p1.hand.push(ANOLE) // ナイト・アノール：召喚時に相手スピリットのコア1個をリザーブへ
    const r1 = handleAction(s1, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(r1 === null, `直接合体ブレイヴ召喚が通る: ${r1 ?? ""}`)
    assert(foe.cores === 1, `ブレイヴの召喚時効果は止まらず相手コアが減る（2→1、実際=${foe.cores}）`)

    // 【重装甲：青】を持つ相手の召喚時持ちスピリットは五聖童子を防ぐ
    const s2 = game("f22-heavy-armor-blue")
    putSpirit(s2, "p2", GOSEI, 1) // 相手側に五聖童子（青）
    putSpirit(s2, "p2", VANILLA, 1) // BP1000（ガドファント召喚時のバウンス対象）
    s2.players.p1.hand.push(GADFANT) // Lv2（コア2）で【重装甲：赤/青】＋Lv1-2召喚時BP2000以下バウンス
    const r2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(r2 === null, `ガドファントLv2召喚が通る: ${r2 ?? ""}`)
    const gad = s2.players.p1.field.spirits.find((sp) => sp.cardId === GADFANT)!
    assert(!instEffectsSuppressed(gad), "重装甲：青を持つガドファントLv2は相手の五聖童子に止められない")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "召喚時バウンスが発揮されて相手バニラが手札に戻る")
}

// ============================================================
// 048-2 & 049-1/2 の基本確認
// ============================================================

console.log("=== 15. BS32-048-2: ソウルコアありで相手効果破壊 → 5枚破棄＋スピリット枚数ぶんライフダメージ ===")
{
    const s = game("bs32-048-e2")
    enableSoulCore(s)
    const gosei = putSpirit(s, "p1", GOSEI, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: gosei.instanceId }
    // 相手のデッキ上から5枚のうち2枚をスピリット、3枚をネクサスに固定
    s.players.p2.deck = [VANILLA, NEXUS, VANILLA, NEXUS, NEXUS, ...s.players.p2.deck]
    const lifeBefore = s.players.p2.life
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: gosei.instanceId }], { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p2.trashCards.length === 5, `相手デッキ5枚破棄（実際=${s.players.p2.trashCards.length}）`)
    assert(s.players.p2.life === lifeBefore - 2, `破棄したスピリット2枚ぶんライフ減少（期待=${lifeBefore - 2}、実際=${s.players.p2.life}）`)
}

console.log("=== 16. BS32-049-1/2: 海竜明王アタック時2ドロー2破棄＆【起導：青】で青Sバースト発動 ===")
{
    const s = game("bs32-049")
    enableSoulCore(s)
    const kairyu = putSpirit(s, "p1", KAIRYU, 2) // ソウルコアは数に含む（計2でLv2）
    s.players.p1.soulCore = { zone: "instance", instanceId: kairyu.instanceId }
    putSpirit(s, "p2", VANILLA, 1) // Sバーストの破壊対象（コスト1≦6）
    placeBurst(s, "p1", S_BURST_BLUE)
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: kairyu.instanceId })
    assert(err === null, `海竜明王のアタックが通る: ${err ?? ""}`)
    assert((s.players.p1.soulCore?.zone as string) === "trash", "【起導：青】でソウルコアがトラッシュに置かれた")
    assert(s.players.p1.burst === null, "セットしていた青Sバーストが発動した")
    assert(s.players.p2.field.spirits.length === 0, "Sバーストの効果で相手スピリットが破壊された")
}

console.log("すべてのチェックに合格しました 🎉（part1400）")
