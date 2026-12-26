// smoke パート2072（BS47 u13 の8枚：045/050/086/095/096/10thX01/CP03/XX01）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroyTargetsBatch,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { burstEffectBlocked } from "../../server/src/logic/keywords/burst"
import { summonModesFor } from "../../shared/rules/summonModes"
import { instanceSymbolMarks } from "../../shared/rules/symbols"
import { isBurstSetImmune, nexusEffectsDisabledFor } from "../../shared/rules/level"
import { cardSelfImmuneInZone } from "../../shared/rules/cardSelfImmunity"

const C045 = "BS47-045" // 鋼鉄聖機士ステファノス（白・界渡/機人・コスト5）
const C050 = "BS47-050" // 鋼鉄機士フィロガトス（白・機人・コスト8・手元ソウルコア召喚・アクセル）
const C086 = "BS47-086" // 砂海拳王クロコクセス（青・アルティメット・界渡/獣頭・コスト7）
const C095 = "BS47-095" // トトの聖刻神殿（白・ネクサス・コスト3・界渡）
const C096 = "BS47-096" // ポセイドンの神海神殿（青・ネクサス・コスト3）
const C10X = "BS47-10thX01" // 超神光龍サジットヴルム・ノヴァ（赤・化神/光導・コスト9）
const CCP3 = "BS47-CP03" // 蒼穹の覇王カーン・ウルフ（緑・覇皇/化神/剣獣・コスト7）
const CXX1 = "BS47-XX01" // 六楯神龍ヒヨク（6色・化神/覇皇・コスト8）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const KIJIN = "BS46-046" // 鋼鉄機士アガピオス（白・機人・「鋼鉄」）
const KODO6 = "BS47-074" // 天星12宮 鋼星騎スコルリッター（コスト8・光導）
const KODO1 = "BS47-008" // 天星12宮 炎星竜サジタリアス・ドラゴン（光導）
const KODO2 = "BS47-027" // 天星12宮 樹星獣セフィロ・シープ（光導）
const JUTO_U = "BS46-080" // 砂海将軍ラァイード（青・アルティメット・獣頭・コスト8・「砂海」）
const BURST6 = "BS47-RV001" // 天翔龍神覇（コスト6・バースト）
const BURST5 = "BS47-RV006" // 爆砕轟神掌（コスト5・バースト）
const LIFE_BURST = "BS47-024" // 魔界騎士デスモディオス（ライフ減少後バースト）
const GW_HORUS = "BS47-X07" // 創界神ホルス（創界神ネクサス・神技持ち）
const NEXUS = "BS01-098" // 通常ネクサス
const BIG_SP = "BS47-012" // 翼竜ブレイブラスター（コスト8・BP高）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (c.type === "nexus" && c.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && s.battle && guard < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
        guard++
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C045).name === "鋼鉄聖機士ステファノス" && getCard(C045).cost === 5, "BS47-045")
    assert(getCard(C050).name === "鋼鉄機士フィロガトス" && getCard(C050).cost === 8, "BS47-050")
    assert(getCard(C086).name === "砂海拳王クロコクセス" && getCard(C086).type === "ultimate", "BS47-086")
    assert(getCard(C095).name === "トトの聖刻神殿" && getCard(C095).type === "nexus", "BS47-095")
    assert(getCard(C096).name === "ポセイドンの神海神殿" && getCard(C096).type === "nexus", "BS47-096")
    assert(getCard(C10X).name === "超神光龍サジットヴルム・ノヴァ" && getCard(C10X).cost === 9, "BS47-10thX01")
    assert(getCard(CCP3).name === "蒼穹の覇王カーン・ウルフ" && getCard(CCP3).cost === 7, "BS47-CP03")
    assert(getCard(CXX1).name === "六楯神龍ヒヨク" && getCard(CXX1).colors.length === 6, "BS47-XX01")
}

console.log("=== 1. BS47-045 鋼鉄聖機士ステファノス（F47-10） ===")
{
    // 1a. 対象を取る効果（破壊）を手元の「機人」を手札に戻して防ぐ（対話あり：払う）
    const s1 = game("p2072-1a", true)
    const stef = put(s1, "p1", C045, 2)
    s1.players.p1.tegamoto.push(KIJIN)
    const oppSp = put(s1, "p2", VANILLA, 1)
    s1.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSp.instanceId, colors: ["red"], type: "spirit" }
    resolveAction(s1, "p2", oppSp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s1.pendingChoice?.kind === "card", `045: 対話ありで手元戻し確認が出る（got ${s1.pendingChoice?.kind}）`)
    const err1 = handleAction(s1, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(err1 === null, `045払う: ${err1 ?? "ok"}`)
    assert(s1.players.p1.field.spirits.some((i) => i.instanceId === stef.instanceId), "045: 破壊を防いだ")
    assert(s1.players.p1.tegamoto.length === 0 && s1.players.p1.hand.includes(KIJIN), "045: 手元の機人が手札に戻った")

    // 1b. 断る場合（破壊される）
    const s1b = game("p2072-1b", true)
    const stefB = put(s1b, "p1", C045, 2)
    s1b.players.p1.tegamoto.push(KIJIN)
    const oppSpB = put(s1b, "p2", VANILLA, 1)
    s1b.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSpB.instanceId, colors: ["red"], type: "spirit" }
    resolveAction(s1b, "p2", oppSpB, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s1b.pendingChoice?.kind === "card", "045断る: 確認が出る")
    const err1b = handleAction(s1b, "p1", { type: "resolveChoice" })
    assert(err1b === null, `045断る回答: ${err1b ?? "ok"}`)
    assert(!s1b.players.p1.field.spirits.some((i) => i.instanceId === stefB.instanceId), "045断る: 破壊された")
    assert(s1b.players.p1.tegamoto.includes(KIJIN), "045断る: 手元の機人は残る")

    // 1c. 手元に非機人しかないときは不発
    const s1c = game("p2072-1c", true)
    const stefC = put(s1c, "p1", C045, 2)
    s1c.players.p1.tegamoto.push(VANILLA)
    const oppSpC = put(s1c, "p2", VANILLA, 1)
    s1c.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSpC.instanceId, colors: ["red"], type: "spirit" }
    resolveAction(s1c, "p2", oppSpC, { type: "sequence", actions: [{ type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, { type: "settleDerived" }] })
    assert(s1c.pendingChoice === null, "045非機人: 確認は出ない")
    assert(!s1c.players.p1.field.spirits.some((i) => i.instanceId === stefC.instanceId), "045非機人: そのまま破壊")

    // 1d. 全体対象（bpMinus all:true）でも手元戻しで防げる（Q7602）
    const s1d = game("p2072-1d", true)
    const stefD = put(s1d, "p1", C045, 2) // Lv2 BP7000
    s1d.players.p1.tegamoto.push(KIJIN)
    const oppSpD = put(s1d, "p2", VANILLA, 1)
    s1d.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSpD.instanceId, colors: ["red"], type: "spirit" }
    resolveAction(s1d, "p2", oppSpD, { type: "bpMinus", all: true, amount: 10000, filter: { kinds: ["spirit"] } })
    assert(s1d.pendingChoice?.kind === "card", "045全体bpMinus: 確認が出る")
    handleAction(s1d, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s1d.players.p1.field.spirits.some((i) => i.instanceId === stefD.instanceId), "045全体bpMinus: 防いで生存")
    assert(s1d.players.p1.hand.includes(KIJIN), "045全体bpMinus: 機人が手札へ")

    // 1e. 耐性貫通（pierce:"all"）でも対話時はコストを払って手札に戻せるが効果は防げない（Q7603）
    const s1e = game("p2072-1e", true)
    const stefE = put(s1e, "p1", C045, 2)
    s1e.players.p1.tegamoto.push(KIJIN)
    const oppSpE = put(s1e, "p2", VANILLA, 1)
    s1e.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSpE.instanceId, colors: ["red"], type: "spirit" }
    resolveAction(s1e, "p2", oppSpE, { type: "destroy", count: 1, pierce: "all", filter: { kinds: ["spirit"] } })
    assert(s1e.pendingChoice?.kind === "card", "045貫通(Q7603): 対話ありで手元戻し確認が出る")
    handleAction(s1e, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s1e.players.p1.hand.includes(KIJIN), "045貫通(Q7603): 手元の機人は手札に戻った")
    assert(!s1e.players.p1.field.spirits.some((i) => i.instanceId === stefE.instanceId), "045貫通(Q7603): 貫通なので破壊は防げない")

    // 1f. Lv2-3 自分の「鋼鉄」がブロックされたとき相手ライフ1をリザーブ + Lv3 アタック時ターン1回復（実アタック宣言から）
    const s1f = game("p2072-1f")
    const stefF = put(s1f, "p1", C045, 5) // Lv3 BP10000
    const blk = put(s1f, "p2", VANILLA, 1) // BP1000
    toAttackPhase(s1f)
    const errAtk1 = handleAction(s1f, "p1", { type: "attack", instanceId: stefF.instanceId })
    assert(errAtk1 === null, `045 Lv3アタック1回目: ${errAtk1 ?? "ok"}`)
    assert(!stefF.isRested, "045 Lv3: 1回目アタック時回復")
    closeFlash(s1f)
    const lifeBefore = s1f.players.p2.life
    declareBlock(s1f, "p2", blk.instanceId)
    assert(s1f.players.p2.life === lifeBefore - 1, "045 Lv2-3: 鋼鉄がブロックされて相手ライフ-1")
    closeFlash(s1f)
    // 2回目アタックはターン1なので回復しない
    const errAtk2 = handleAction(s1f, "p1", { type: "attack", instanceId: stefF.instanceId })
    assert(errAtk2 === null, `045 Lv3アタック2回目: ${errAtk2 ?? "ok"}`)
    assert(stefF.isRested, "045 Lv3: 2回目はターン1で回復しない")
}

console.log("=== 2. BS47-050 鋼鉄機士フィロガトス（F47-12） ===")
{
    // 2a. 手元からソウルコアをトラッシュに置いて召喚（リザーブのソウルコア／Q7608召喚扱い）
    const s2 = game("p2072-2a")
    s2.players.p1.tegamoto.push(C050)
    s2.players.p1.reserve = 2
    s2.players.p1.soulCore = { zone: "reserve" }
    const modes = summonModesFor(s2, "p1", C050, "tegamoto")
    assert(modes.some((m) => m.mode.kind === "soulCoreToTrash"), "050: 手元から soulCoreToTrash 選択肢が出る")
    const err2 = handleAction(s2, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamoto: true,
        mode: { kind: "soulCoreToTrash" },
    })
    assert(err2 === null, `050リザーブ召喚: ${err2 ?? "ok"}`)
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === C050), "050: 場に召喚された")
    assert((s2.players.p1.soulCore.zone as string) === "trash", "050: ソウルコアがトラッシュに置かれた")
    assert(s2.players.p1.tegamoto.length === 0, "050: 手元から抜けた")

    // 2b. フィールドのスピリット上のソウルコアをトラッシュに置いて召喚
    const s2b = game("p2072-2b")
    s2b.players.p1.tegamoto.push(C050)
    const carrier = put(s2b, "p1", VANILLA, 2)
    s2b.players.p1.reserve = 1
    s2b.players.p1.soulCore = { zone: "instance", instanceId: carrier.instanceId }
    const err2b = handleAction(s2b, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamoto: true,
        mode: { kind: "soulCoreToTrash" },
    })
    assert(err2b === null, `050場ソウルコア召喚: ${err2b ?? "ok"}`)
    assert((s2b.players.p1.soulCore.zone as string) === "trash", "050場: ソウルコアがトラッシュへ")
    assert(carrier.cores === 1, "050場: 元のスピリットから1個減った")
    assert(s2b.players.p1.field.spirits.some((i) => i.cardId === C050), "050場: フィロガトス召喚完了")

    // 2c. ソウルコアがトラッシュにあるときは soulCoreToTrash 不可
    const s2c = game("p2072-2c")
    s2c.players.p1.tegamoto.push(C050)
    s2c.players.p1.reserve = 2
    s2c.players.p1.soulCore = { zone: "trash" }
    const err2c = handleAction(s2c, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamoto: true,
        mode: { kind: "soulCoreToTrash" },
    })
    assert(err2c !== null, "050ソウルコア無し: 召喚不可")

    // 2d. アクセル（BP10000以下の相手スピリットすべてを手札に戻し、手元に置く）
    const s2d = game("p2072-2d")
    const atk2d = put(s2d, "p1", VANILLA, 1)
    s2d.players.p1.hand.push(C050)
    s2d.players.p1.reserve = 5
    const oppLow = put(s2d, "p2", VANILLA, 1) // BP1000
    const oppHigh = put(s2d, "p2", C10X, 1) // BP12000
    toAttackPhase(s2d)
    handleAction(s2d, "p1", { type: "attack", instanceId: atk2d.instanceId })
    // 優先権を p1 へ回す（フラッシュ先手は防御側 p2）
    if (s2d.priorityPlayer === "p2") handleAction(s2d, "p2", { type: "pass" })
    const err2d = handleAction(s2d, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS47-050-e2" })
    assert(err2d === null, `050アクセル: ${err2d ?? "ok"}`)
    assert(s2d.players.p2.hand.includes(VANILLA) && !s2d.players.p2.field.spirits.some((i) => i.instanceId === oppLow.instanceId), "050アクセル: BP10000以下は手札へ")
    assert(s2d.players.p2.field.spirits.some((i) => i.instanceId === oppHigh.instanceId), "050アクセル: BP12000は残る")
    assert(s2d.players.p1.tegamoto.includes(C050), "050アクセル: 手元に置かれた")

    // 2e. Lv2 機人スピリットのコアは相手の効果で3個より少なくならず、相手のネクサスの効果を受けない
    const s2e = game("p2072-2e")
    const philo = put(s2e, "p1", C050, 4) // Lv2 (4コア)
    const allyKijin = put(s2e, "p1", KIJIN, 4)
    const allyOther = put(s2e, "p1", VANILLA, 4)
    const oppSp = put(s2e, "p2", VANILLA, 1)
    const oppNx = put(s2e, "p2", NEXUS, 1)
    s2e.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSp.instanceId, colors: ["red"], type: "spirit" }
    resolveAction(s2e, "p2", oppSp, { type: "removeCores", target: "all", from: ["spirit"], count: 3, to: "reserve", filter: { kinds: ["spirit"] } })
    assert(philo.cores === 3 && allyKijin.cores === 3, "050 Lv2: 機人はコア3個で止まる")
    assert(allyOther.cores === 1, "050 Lv2: 非機人は3個取り除かれる")
    s2e.currentEffectSource = { pid: "p2", cardId: NEXUS, instanceId: oppNx.instanceId, colors: ["red"], type: "nexus" }
    resolveAction(s2e, "p2", oppNx, { type: "sequence", actions: [{ type: "destroy", all: true, filter: { kinds: ["spirit"] } }, { type: "settleDerived" }] })
    assert(s2e.players.p1.field.spirits.some((i) => i.instanceId === allyKijin.instanceId), "050 Lv2: 機人は相手ネクサス効果を受けない")
    assert(!s2e.players.p1.field.spirits.some((i) => i.instanceId === allyOther.instanceId), "050 Lv2: 非機人は相手ネクサス効果で破壊")
}

console.log("=== 3. BS47-086 砂海拳王クロコクセス（F47-20） ===")
{
    // 3a. 《煌臨：獣頭＆コスト4以上》＋フラッシュで煌臨元を1コスト召喚して相手スピリット2体破壊
    const s3 = game("p2072-3a")
    s3.players.p1.hand.push(C086)
    s3.players.p1.reserve = 4
    s3.players.p1.soulCore = { zone: "reserve" }
    const baseU = put(s3, "p1", JUTO_U, 3)
    const o1 = put(s3, "p2", VANILLA, 1) // コスト1
    const o2 = put(s3, "p2", BIG_SP, 1) // コスト8
    const o3 = put(s3, "p2", C10X, 1) // コスト9
    toAttackPhase(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: baseU.instanceId })
    if (s3.priorityPlayer === "p2") handleAction(s3, "p2", { type: "pass" })
    const errK = handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseU.instanceId })
    assert(errK === null, `086煌臨: ${errK ?? "ok"}`)
    const croco = s3.players.p1.field.ultimates.find((i) => i.cardId === C086)!
    assert((croco.kourinOrigins ?? []).includes(JUTO_U), "086: 煌臨元にラァイードが入っている")
    if (s3.priorityPlayer === "p2") handleAction(s3, "p2", { type: "pass" })
    const errAct = handleAction(s3, "p1", { type: "activateAbility", instanceId: croco.instanceId, effectId: "BS47-086-e2" })
    assert(errAct === null, `086フラッシュ起動: ${errAct ?? "ok"}`)
    assert(s3.players.p1.field.ultimates.some((i) => i.cardId === JUTO_U), "086フラッシュ: 煌臨元が召喚された")
    assert(!s3.players.p2.field.spirits.some((i) => i.instanceId === o1.instanceId), "086フラッシュ: コスト1破壊")
    assert(!s3.players.p2.field.spirits.some((i) => i.instanceId === o2.instanceId), "086フラッシュ: コスト8破壊")
    assert(s3.players.p2.field.spirits.some((i) => i.instanceId === o3.instanceId), "086フラッシュ: コスト9は残る")

    // 3b. Lv4-5 自分の「砂海」アルティメットがバトル中、相手はコスト6のバースト効果を発揮できない（コスト5はOK・非バトル中はOK）
    const s3b = game("p2072-3b")
    const croco4 = put(s3b, "p1", C086, 2) // Lv4
    assert(!burstEffectBlocked(s3b, "p2", BURST6), "086 Lv4-5: バトル外ではコスト6バースト発揮可")
    toAttackPhase(s3b)
    handleAction(s3b, "p1", { type: "attack", instanceId: croco4.instanceId })
    assert(burstEffectBlocked(s3b, "p2", BURST6), "086 Lv4-5: 砂海アルティメットがバトル中、相手コスト6バースト効果不可")
    assert(!burstEffectBlocked(s3b, "p2", BURST5), "086 Lv4-5: コスト5バーストは発揮可")
    croco4.cores = 1
    refreshLevelAsOverrides(s3b)
    assert(!burstEffectBlocked(s3b, "p2", BURST6), "086 Lv3: Lv3では止めない")
}

console.log("=== 4. BS47-095 トトの聖刻神殿（F47-15・F47-16） ===")
{
    // 4a. 系統：「界渡」を持つ＋相手アタックステップ開始時指定アタック（mustAttack）
    const s4 = game("p2072-4a")
    put(s4, "p1", C095, 1) // Lv2
    const oppSp = put(s4, "p2", VANILLA, 1)
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    fireStepTriggers(s4, "attack")
    assert(timedHas(s4, oppSp, "mustAttack"), "095 Lv1-2: 相手スピリットにmustAttack付与")

    // 4b. Lv2 お互いデッキ破棄されない＋ボイドから1つの効果で合計2個まで（①3体に1個ずつ→2個 ②1効果2回→2個 ③別効果→また2個）＋緑の効果でトラッシュのコア移動不可（非緑はOK）
    const s4b = game("p2072-4b")
    put(s4b, "p1", C095, 1) // Lv2
    const sp1 = put(s4b, "p1", VANILLA, 1)
    const sp2 = put(s4b, "p1", VANILLA, 1)
    const sp3 = put(s4b, "p1", VANILLA, 1)
    const deckBefore = s4b.players.p2.deck.length
    resolveAction(s4b, "p1", sp1, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["red"], "spirit")
    assert(s4b.players.p2.deck.length === deckBefore, "095 Lv2: デッキ破棄されない")
    // ① 3体に1個ずつ置く効果（target:"all"）でも合計2個で止まる
    const coresBeforeAll = sp1.cores + sp2.cores + sp3.cores
    resolveAction(s4b, "p1", sp1, { type: "placeCores", from: "void", to: "spirit", target: "all", count: 1 }, undefined, ["red"], "spirit")
    assert(sp1.cores + sp2.cores + sp3.cores === coresBeforeAll + 2, `095 Lv2 ①: 3体に1個ずつでも合計2個で止まる（got ${sp1.cores + sp2.cores + sp3.cores - coresBeforeAll}）`)
    // ② 1つの効果で2回に分けて置いても（sequence）合計2個で止まる
    const resBeforeSeq = s4b.players.p1.reserve
    resolveAction(
        s4b,
        "p1",
        sp1,
        {
            type: "sequence",
            actions: [
                { type: "placeCores", from: "void", to: "reserve", count: 2 },
                { type: "placeCores", from: "void", to: "reserve", count: 2 },
            ],
        },
        undefined,
        ["red"],
        "spirit",
    )
    assert(s4b.players.p1.reserve === resBeforeSeq + 2, `095 Lv2 ②: 1つの効果で2回に分けても合計2個（got ${s4b.players.p1.reserve - resBeforeSeq}）`)
    // ③ 別の効果なら、また2個置ける
    resolveAction(s4b, "p1", sp1, { type: "placeCores", from: "void", to: "reserve", count: 3 }, undefined, ["red"], "spirit")
    assert(s4b.players.p1.reserve === resBeforeSeq + 4, `095 Lv2 ③: 別の効果ならさらに2個増える（got ${s4b.players.p1.reserve - resBeforeSeq}）`)
    s4b.players.p2.trashCores = 3
    const greenSp = put(s4b, "p2", CCP3, 1)
    const p2ResBefore = s4b.players.p2.reserve
    resolveAction(s4b, "p2", greenSp, { type: "placeCores", from: "trash", to: "reserve", count: 2 }, undefined, ["green"], "spirit")
    assert(s4b.players.p2.reserve === p2ResBefore && s4b.players.p2.trashCores === 3, "095 Lv2: 緑の効果でトラッシュコア移動不可")
    const redSp = put(s4b, "p2", VANILLA, 1)
    resolveAction(s4b, "p2", redSp, { type: "placeCores", from: "trash", to: "reserve", count: 2 }, undefined, ["red"], "spirit")
    assert(s4b.players.p2.reserve === p2ResBefore + 2 && s4b.players.p2.trashCores === 1, "095 Lv2: 非緑の効果ならトラッシュコア移動可")
}

console.log("=== 5. BS47-096 ポセイドンの神海神殿（F47-15・F47-16・F47-19） ===")
{
    // 5a. Lv2 自身以外の一切の効果を受けず、シンボルが0になる
    const s5 = game("p2072-5a")
    const pos = put(s5, "p1", C096, 2) // Lv2
    assert(instanceSymbolMarks(pos).length === 0, "096 Lv2: シンボルが0になる")

    pos.cores = 0
    refreshLevelAsOverrides(s5)
    assert(instanceSymbolMarks(pos).length === 1 && instanceSymbolMarks(pos)[0] === "blue", "096 Lv1: 青シンボル1つ")

    pos.cores = 2
    refreshLevelAsOverrides(s5)
    const oppSp = put(s5, "p2", VANILLA, 1)
    s5.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: oppSp.instanceId, colors: ["red"], type: "spirit" }
    resolveAction(s5, "p2", oppSp, { type: "destroy", count: 1, nexus: "only" })
    assert(s5.players.p1.field.nexuses.some((n) => n.instanceId === pos.instanceId), "096 Lv2: ネクサス破壊を受けない")
    resolveAction(s5, "p2", oppSp, { type: "return", to: "hand", count: 1, nexus: "only" })
    assert(s5.players.p1.field.nexuses.some((n) => n.instanceId === pos.instanceId), "096 Lv2: ネクサスバウンスを受けない")
    resolveAction(s5, "p2", oppSp, { type: "return", to: "deckBottom", count: 1, nexus: "only" })
    assert(s5.players.p1.field.nexuses.some((n) => n.instanceId === pos.instanceId), "096 Lv2: デッキ下戻しを受けない")
    const ownSp = put(s5, "p1", VANILLA, 1)
    s5.currentEffectSource = { pid: "p1", cardId: VANILLA, instanceId: ownSp.instanceId, colors: ["red"], type: "spirit" }
    destroyTargetsBatch(s5, "p1", [{ pid: "p1", instanceId: pos.instanceId }])
    assert(s5.players.p1.field.nexuses.some((n) => n.instanceId === pos.instanceId), "096 Lv2: 自分の効果でも破壊されない")
    assert(!nexusEffectsDisabledFor(s5, "p1", pos), "096 Lv2: 効果無効を受けない")

    // 5b. BS47-096-e1: 自分の青の効果でオープンされると系統「界渡」ブレイヴ扱い（回収可・召喚不可Q22937・配置可Q22938）、青以外では不可
    const s5b = game("p2072-5b")
    s5b.players.p1.deck = [C096, VANILLA]
    resolveAction(
        s5b,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["blue"],
        "magic",
    )
    assert(s5b.players.p1.hand.includes(C096), "096-e1: 自分の青の効果でオープン時、界渡ブレイヴとして手札に加わる")

    const s5bRed = game("p2072-5b-red")
    s5bRed.players.p1.deck = [C096, VANILLA]
    resolveAction(
        s5bRed,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["red"],
        "magic",
    )
    assert(!s5bRed.players.p1.hand.includes(C096), "096-e1: 青でない効果では界渡ブレイヴ扱いにならない")

    const s5bSum = game("p2072-5b-sum")
    s5bSum.players.p1.deck = [C096, VANILLA]
    resolveAction(
        s5bSum,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["blue"],
        "magic",
    )
    assert(s5bSum.players.p1.field.spirits.length === 0 && s5bSum.players.p1.field.nexuses.length === 0, "096-e1 Q22937: ネクサスなので召喚はできない")

    const s5bDep = game("p2072-5b-dep")
    s5bDep.players.p1.deck = [C096, VANILLA]
    resolveAction(
        s5bDep,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "placeNexus", pay: "free", count: 1, pick: { cardType: "nexus" } },
            ],
        },
        undefined,
        ["blue"],
        "magic",
    )
    assert(s5bDep.players.p1.field.nexuses.some((n) => n.cardId === C096), "096-e1 Q22938: ネクサスとして配置はできる")

    // 5c. BS47-096-e3: 緑の効果でトラッシュのコアを動かせない（非緑の効果なら動かせる）
    const s5c = game("p2072-5c")
    put(s5c, "p1", C096, 1) // Lv1
    s5c.players.p2.trashCores = 3
    const greenSp5 = put(s5c, "p2", CCP3, 1)
    const p2Res5 = s5c.players.p2.reserve
    resolveAction(s5c, "p2", greenSp5, { type: "placeCores", from: "trash", to: "reserve", count: 2 }, undefined, ["green"], "spirit")
    assert(s5c.players.p2.reserve === p2Res5 && s5c.players.p2.trashCores === 3, "096-e3: 緑の効果でトラッシュコア移動不可")
    const redSp5 = put(s5c, "p2", VANILLA, 1)
    resolveAction(s5c, "p2", redSp5, { type: "placeCores", from: "trash", to: "reserve", count: 2 }, undefined, ["red"], "spirit")
    assert(s5c.players.p2.reserve === p2Res5 + 2 && s5c.players.p2.trashCores === 1, "096-e3: 非緑の効果ならトラッシュコア移動可")
}

console.log("=== 6. BS47-10thX01 超神光龍サジットヴルム・ノヴァ（declare(what:count) + pay） ===")
{
    // 6a. 実煌臨＋実アタック宣言から BS47-10thX01-e4 を発火：対話で宣言数2個を選択→創界神から3個移動→相手ライフ2個ボイドへ
    const s6 = game("p2072-6a", true)
    const atk6 = put(s6, "p1", VANILLA, 1)
    const baseKodo = put(s6, "p1", KODO6, 3)
    put(s6, "p1", KODO1, 1)
    s6.players.p1.hand.push(C10X)
    s6.players.p1.soulCore = { zone: "reserve" }
    toAttackPhase(s6)
    handleAction(s6, "p1", { type: "attack", instanceId: atk6.instanceId })
    if (s6.priorityPlayer === "p2") handleAction(s6, "p2", { type: "pass" })
    const errK = handleAction(s6, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseKodo.instanceId })
    assert(errK === null, `10thX01煌臨: ${errK ?? "ok"}`)
    const nova = s6.players.p1.field.spirits.find((i) => i.cardId === C10X)!
    assert((nova.kourinOrigins ?? []).includes(KODO6), "10thX01: 煌臨元にスコルリッターが入っている")
    // 煌臨時効果があれば閉じてバトルを終え、創界神を置いてノヴァ自身でアタック宣言
    for (let g = 0; g < 6 && s6.pendingChoice; g++) {
        handleAction(s6, s6.pendingChoice.pid, { type: "resolveChoice" })
    }
    closeFlash(s6)
    takeLifeAndResolve(s6, "p2")
    const gw = put(s6, "p1", GW_HORUS, 4)
    nova.isRested = false
    const lifeBefore = s6.players.p2.life
    const gwBefore = gw.cores
    const novaBefore = nova.cores
    const errAtk = handleAction(s6, "p1", { type: "attack", instanceId: nova.instanceId })
    assert(errAtk === null, `10thX01アタック: ${errAtk ?? "ok"}`)
    // 10thX01-e4（任意トリガー確認 or 宣言数選択）→ "2個" を宣言 → pay確認で払う
    for (let g = 0; g < 6 && s6.pendingChoice; g++) {
        const ch = s6.pendingChoice
        if (ch.kind === "option") {
            const opt2 = ch.options?.find((o) => o.includes("2個"))
            const optUse = ch.options?.find((o) => !o.includes("ない") && !o.includes("やめる"))
            handleAction(s6, ch.pid, { type: "resolveChoice", option: opt2 ?? optUse ?? ch.options![0]! })
        } else {
            handleAction(s6, ch.pid, { type: "resolveChoice" })
        }
    }
    assert(gw.cores === gwBefore - 3, `10thX01界放: 創界神から3個移動（got ${gw.cores}, want ${gwBefore - 3}）`)
    assert(nova.cores === novaBefore + 3, `10thX01界放: ノヴァに3個置かれた（got ${nova.cores}, want ${novaBefore + 3}）`)
    assert(s6.players.p2.life === lifeBefore - 2, `10thX01界放: 宣言した2個がボイドへ（got ${s6.players.p2.life}, want ${lifeBefore - 2}）`)

    // 6b. 相手ライフが宣言数より少ないとき（Q7665/Q7666）：canPayResolve で払われず創界神コアもライフもそのまま
    const s6b = game("p2072-6b", true)
    const novaB = put(s6b, "p1", C10X, 3)
    novaB.kourinOrigins = [KODO6]
    put(s6b, "p1", KODO1, 1)
    put(s6b, "p1", KODO2, 1)
    const gwB = put(s6b, "p1", GW_HORUS, 4)
    s6b.players.p2.life = 1
    toAttackPhase(s6b)
    handleAction(s6b, "p1", { type: "attack", instanceId: novaB.instanceId })
    let saw3 = false
    for (let g = 0; g < 6 && s6b.pendingChoice; g++) {
        const ch = s6b.pendingChoice
        if (ch.kind === "option") {
            const opt3 = ch.options?.find((o) => o.includes("3個"))
            if (opt3) saw3 = true
            const optUse = ch.options?.find((o) => !o.includes("ない") && !o.includes("やめる"))
            handleAction(s6b, ch.pid, { type: "resolveChoice", option: opt3 ?? optUse ?? ch.options![0]! })
        } else {
            handleAction(s6b, ch.pid, { type: "resolveChoice" })
        }
    }
    assert(saw3, "10thX01 Q7666: 3個を宣言できる")
    assert(gwB.cores === 4, `10thX01 Q7666: 創界神のコアは払われない（got ${gwB.cores}）`)
    assert(novaB.cores === 3, `10thX01 Q7666: ノヴァのコアも増えない（got ${novaB.cores}）`)
    assert(s6b.players.p2.life === 1, `10thX01 Q7666: 相手ライフも減らない（got ${s6b.players.p2.life}）`)

    // 6c. 対話ありで発動確認を断る場合（何も起きない）
    const s6c = game("p2072-6c", true)
    const novaC = put(s6c, "p1", C10X, 3)
    novaC.kourinOrigins = [KODO6]
    put(s6c, "p1", KODO1, 1)
    const gwC = put(s6c, "p1", GW_HORUS, 4)
    toAttackPhase(s6c)
    handleAction(s6c, "p1", { type: "attack", instanceId: novaC.instanceId })
    assert(s6c.pendingChoice?.confirm === true, "10thX01断る: 発動確認が出る")
    handleAction(s6c, "p1", { type: "resolveChoice" })
    assert(gwC.cores === 4 && novaC.cores === 3 && s6c.players.p2.life === 5, `10thX01断る: 何も起きない（gw=${gwC.cores} nova=${novaC.cores} life=${s6c.players.p2.life}）`)
}

console.log("=== 7. BS47-CP03 蒼穹の覇王カーン・ウルフ（returnEach） ===")
{
    // 7a. 実バースト発動（BS47-CP03-e1）：疲労1体をデッキ下＋別1体を手元＋無償召喚
    const s7 = game("p2072-7a")
    placeBurst(s7, "p1", CCP3)
    const victim7 = put(s7, "p1", VANILLA, 1)
    const oppRested = put(s7, "p2", KIJIN, 1)
    oppRested.isRested = true
    put(s7, "p2", BIG_SP, 1)
    resolveAction(s7, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, victim7.instanceId, ["red"], "magic")
    assert(s7.players.p2.deck[s7.players.p2.deck.length - 1] === KIJIN, "CP03バースト: 疲労スピリットがデッキ下へ")
    assert(s7.players.p2.tegamoto.includes(BIG_SP), "CP03バースト: もう1体が手元へ")
    assert(s7.players.p1.field.spirits.some((i) => i.cardId === CCP3), "CP03バースト: カーン・ウルフが無償召喚された")

    // 7b. 対話あり実バースト発動（BS47-CP03-e1）で同一個体を重複選択（Q7671）：デッキ下が優先され手元置きは起きない
    const s7b = game("p2072-7b", true)
    placeBurst(s7b, "p1", CCP3)
    const victim7b = put(s7b, "p1", VANILLA, 1)
    const dupOpp = put(s7b, "p2", KIJIN, 1)
    dupOpp.isRested = true
    const otherOpp = put(s7b, "p2", BIG_SP, 1)
    otherOpp.isRested = true
    resolveAction(s7b, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, victim7b.instanceId, ["red"], "magic")
    // バースト発動確認が出たら発動する
    if (s7b.pendingChoice?.kind === "option") {
        const yes = s7b.pendingChoice.options!.find((o) => !o.includes("ない"))!
        handleAction(s7b, "p1", { type: "resolveChoice", option: yes })
    }
    assert(s7b.pendingChoice?.kind === "target", `CP03重複(Q7671): デッキ下対象を選ぶ（got ${s7b.pendingChoice?.kind}）`)
    handleAction(s7b, "p1", { type: "resolveChoice", instanceId: dupOpp.instanceId })
    assert(s7b.pendingChoice?.kind === "target", "CP03重複(Q7671): 手元対象にも同じ個体を選べる")
    handleAction(s7b, "p1", { type: "resolveChoice", instanceId: dupOpp.instanceId })
    answerCoreLevel(s7b, "p1")
    assert(s7b.players.p2.deck[s7b.players.p2.deck.length - 1] === KIJIN, "CP03重複(Q7671): デッキ下が優先される")
    assert(!s7b.players.p2.tegamoto.includes(KIJIN), "CP03重複(Q7671): 手元には置かれない")
    assert(s7b.players.p2.field.spirits.some((i) => i.instanceId === otherOpp.instanceId), "CP03重複(Q7671): もう1体は場に残る")
    assert(s7b.players.p1.field.spirits.some((i) => i.cardId === CCP3), "CP03重複(Q7671): カーン・ウルフが無償召喚された")

    // 7c. Lv2-3 実アタック＋実ブロック＋バトル解決（BS47-CP03-e3）：相手ライフ1ボイド＋自身回復
    const s7c = game("p2072-7c")
    const wolfC = put(s7c, "p1", CCP3, 3) // Lv2 BP12000
    const weakOpp = put(s7c, "p2", VANILLA, 1) // BP1000
    const lifeBefore = s7c.players.p2.life
    toAttackPhase(s7c)
    handleAction(s7c, "p1", { type: "attack", instanceId: wolfC.instanceId })
    closeFlash(s7c)
    declareBlock(s7c, "p2", weakOpp.instanceId)
    closeFlash(s7c)
    assert(s7c.players.p2.life === lifeBefore - 1, `CP03 Lv2-3: 相手ライフ1がボイドへ（got ${s7c.players.p2.life}, want ${lifeBefore - 1}）`)
    assert(!wolfC.isRested, "CP03 Lv2-3: カーン・ウルフが回復した")

    // 7d. BS47-CP03-e2: 相手の【神技】発揮後バースト（創界神ホルスの【神技】を実際に起動して発火）
    const s7d = game("p2072-7d")
    placeBurst(s7d, "p1", CCP3)
    const horus7 = put(s7d, "p2", GW_HORUS, 6)
    const atk7d = put(s7d, "p2", KIJIN, 1)
    put(s7d, "p2", BIG_SP, 1)
    s7d.turnPlayer = "p2"
    s7d.priorityPlayer = "p2"
    toAttackPhase(s7d)
    const errAtk7 = handleAction(s7d, "p2", { type: "attack", instanceId: atk7d.instanceId })
    assert(errAtk7 === null, `CP03-e2前提アタック: ${errAtk7 ?? "ok"}`)
    // フラッシュタイミングで相手（p2）が【神技】を起動
    if (s7d.priorityPlayer === "p1") handleAction(s7d, "p1", { type: "pass" })
    const errSkill7 = handleAction(s7d, "p2", { type: "activateAbility", instanceId: horus7.instanceId, effectId: "BS47-X07-e2" })
    assert(errSkill7 === null, `CP03-e2 相手【神技】起動: ${errSkill7 ?? "ok"}`)
    assert(s7d.players.p2.deck[s7d.players.p2.deck.length - 1] === KIJIN, "CP03-e2: 相手【神技】後バーストで疲労スピリットがデッキ下へ")
    assert(s7d.players.p2.tegamoto.includes(BIG_SP), "CP03-e2: もう1体が手元へ")
    assert(s7d.players.p1.field.spirits.some((i) => i.cardId === CCP3), "CP03-e2: カーン・ウルフが無償召喚された")
}

console.log("=== 8. BS47-XX01 六楯神龍ヒヨク（G46-17・Q7661/Q7662） ===")
{
    // 8a. トラッシュ自己完全耐性＋自分の創界神ネクサスがある間セット時相手耐性
    const s8 = game("p2072-8a")
    assert(cardSelfImmuneInZone(s8, "p1", CXX1, "trash", "p2"), "XX01: トラッシュで相手効果を受けない")
    assert(cardSelfImmuneInZone(s8, "p1", CXX1, "trash", "p1"), "XX01: トラッシュで自分効果も受けない")
    placeBurst(s8, "p1", CXX1)
    assert(!isBurstSetImmune(s8, "p1", CXX1, "p2"), "XX01: 創界神が無い間はセット耐性なし")
    put(s8, "p1", GW_HORUS, 1)
    assert(isBurstSetImmune(s8, "p1", CXX1, "p2"), "XX01: 創界神がある間はセット時に相手効果を受けない")
    assert(!isBurstSetImmune(s8, "p1", CXX1, "p1"), "XX01: 自分の効果は受ける")

    // 8b. バースト発動：無償召喚→BP10000以下2体破壊→手札のライフ減少後バーストをただちに発動
    const s8b = game("p2072-8b")
    placeBurst(s8b, "p1", CXX1)
    s8b.players.p1.hand.push(LIFE_BURST)
    s8b.players.p1.trashCards.push(LIFE_BURST, LIFE_BURST, LIFE_BURST, LIFE_BURST, LIFE_BURST)
    const o1 = put(s8b, "p2", VANILLA, 1)
    const o2 = put(s8b, "p2", KIJIN, 1)
    s8b.turnPlayer = "p2"
    toAttackPhase(s8b)
    handleAction(s8b, "p2", { type: "attack", instanceId: o1.instanceId })
    closeFlash(s8b)
    takeLifeAndResolve(s8b, "p1")
    assert(s8b.players.p1.field.spirits.some((i) => i.cardId === CXX1), "XX01バースト: 無償召喚された")
    assert(!s8b.players.p2.field.spirits.some((i) => i.instanceId === o1.instanceId), "XX01バースト: 1体目破壊")
    assert(!s8b.players.p2.field.spirits.some((i) => i.instanceId === o2.instanceId), "XX01バースト: 2体目破壊")
    assert(s8b.players.p1.field.spirits.some((i) => i.cardId === LIFE_BURST), "XX01バースト: 手札のライフ減少後バーストを発動して召喚")

    // 8c. Lv3 赤シンボル1つ追加
    const s8c = game("p2072-8c")
    const hiyoku = put(s8c, "p1", CXX1, 5) // Lv3
    assert(instanceSymbolMarks(hiyoku).length === 2 && instanceSymbolMarks(hiyoku).every((m) => m === "red"), "XX01 Lv3: 赤シンボル2つ")
    hiyoku.cores = 3 // Lv2
    refreshLevelAsOverrides(s8c)
    assert(instanceSymbolMarks(hiyoku).length === 1, "XX01 Lv2: シンボル1つ")
}

console.log("✅ part2072 完了")
