// smoke パート1829（BSC26 u03：BSC26-020〜029・F4・F5・Q11988 同時破壊の exhaustSelf 修正）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const MATANGO = "BSC26-020" // マタンゴ（緑・コスト1・バニラ）
const GENSHI_MOTHRA = "BSC26-021" // 原始モスラ（緑・コスト2）
const KOSOKU_MOTHRA = "BSC26-022" // 光速モード・モスラ（緑・コスト3・神速）
const SHUGO_MOTHRA = "BSC26-023" // 守護神獣モスラ（緑・コスト3）
const KUMONGA = "BSC26-024" // クモンガ（緑・コスト3・バニラ）
const GAIRA = "BSC26-025" // ガイラ（緑・コスト4）
const SANDA = "BSC26-026" // サンダ（緑・コスト5）
const KYOGA_MOTHRA = "BSC26-027" // 巨蛾モスラ（緑・コスト5）
const SUICHU_MOTHRA = "BSC26-028" // 水中モード・モスラ（緑・コスト6）
const MEGALO = "BSC26-029" // 昆虫怪獣メガロ（緑・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・2ドロー）
const MUMA_X02 = "BS22-X02" // 冥府三巨頭ザンデ・ミリオン（紫・コスト8・無魔）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MATANGO).name === "マタンゴ" && getCard(MATANGO).cost === 1, "BSC26-020はマタンゴ")
    assert(getCard(GENSHI_MOTHRA).name === "原始モスラ" && getCard(GENSHI_MOTHRA).cost === 2, "BSC26-021は原始モスラ")
    assert(getCard(KOSOKU_MOTHRA).name === "光速モード・モスラ" && getCard(KOSOKU_MOTHRA).cost === 3, "BSC26-022は光速モード・モスラ")
    assert(getCard(SHUGO_MOTHRA).name === "守護神獣モスラ" && getCard(SHUGO_MOTHRA).cost === 3, "BSC26-023は守護神獣モスラ")
    assert(getCard(KUMONGA).name === "クモンガ" && getCard(KUMONGA).cost === 3, "BSC26-024はクモンガ")
    assert(getCard(GAIRA).name === "ガイラ" && getCard(GAIRA).cost === 4, "BSC26-025はガイラ")
    assert(getCard(SANDA).name === "サンダ" && getCard(SANDA).cost === 5, "BSC26-026はサンダ")
    assert(getCard(KYOGA_MOTHRA).name === "巨蛾モスラ" && getCard(KYOGA_MOTHRA).cost === 5, "BSC26-027は巨蛾モスラ")
    assert(getCard(SUICHU_MOTHRA).name === "水中モード・モスラ" && getCard(SUICHU_MOTHRA).cost === 6, "BSC26-028は水中モード・モスラ")
    assert(getCard(MEGALO).name === "昆虫怪獣メガロ" && getCard(MEGALO).cost === 7, "BSC26-029は昆虫怪獣メガロ")
    assert(getCard(MUMA_X02).colors.includes("purple") && getCard(MUMA_X02).cost === 8, "BS22-X02は紫コスト8")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "BS01-117はダブルドロー")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

console.log("=== 1. F4（BSC26-026 サンダ）：[ガイラ] 破壊時に召喚し回復状態で残す（非対話） ===")
{
    const s = game("f4-revive-gaira")
    const gaira = put(s, "p1", GAIRA, 1)
    gaira.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SANDA]
    destroySpirit(s, "p1", gaira.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp.instanceId, sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SANDA), "サンダがコストを支払わずに召喚された")
    const remained = s.players.p1.field.spirits.find((sp) => sp.instanceId === gaira.instanceId)
    assert(remained !== undefined, "ガイラがフィールドに残った")
    assert(remained?.isRested === false, "ガイラが回復状態で残った")
    assert(remained?.waiting === undefined, "ガイラの破壊待機が解除された")
}

console.log("=== 2. F4（BSC26-026 サンダ）：対話ありで承諾→召喚して残す／辞退→残らない ===")
{
    const s = game("f4-interactive-accept", true)
    const gaira = put(s, "p1", GAIRA, 1)
    gaira.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SANDA]
    destroySpirit(s, "p1", gaira.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp.instanceId, sourceType: "spirit" })
    assert(s.pendingChoice !== null && s.pendingChoice.handFreeSummon?.cardId === SANDA, "サンダ召喚の確認待ちが立つ")
    while (s.pendingChoice) {
        const pc = s.pendingChoice
        const opt = pc.options?.[0]
        if (opt !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SANDA), "対話でサンダが召喚された")
    const remained = s.players.p1.field.spirits.find((sp) => sp.instanceId === gaira.instanceId)
    assert(remained !== undefined && remained.isRested === false, "対話承諾後にガイラが回復状態で残った")

    const s2 = game("f4-interactive-decline", true)
    const gaira2 = put(s2, "p1", GAIRA, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [SANDA]
    destroySpirit(s2, "p1", gaira2.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp2.instanceId, sourceType: "spirit" })
    assert(s2.pendingChoice !== null && s2.pendingChoice.handFreeSummon?.cardId === SANDA, "辞退ケースでも確認待ちが立つ")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === SANDA), "辞退時はサンダが召喚されない")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === gaira2.instanceId), "サンダを召喚しなかったときはガイラが残らない")
    assert(s2.players.p1.trashCards.includes(GAIRA), "ガイラはトラッシュへ送られた")
}

console.log("=== 3. F4（BSC26-026 サンダ）：[ガイラ] 以外の緑スピリットでは残らない／自分破壊は不発 ===")
{
    const s = game("f4-other-green")
    const matango = put(s, "p1", MATANGO, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SANDA]
    destroySpirit(s, "p1", matango.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp.instanceId, sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SANDA), "緑スピリット破壊でサンダは召喚される")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === matango.instanceId), "マタンゴは残らない")
    assert(s.players.p1.trashCards.includes(MATANGO), "マタンゴはトラッシュへ送られた")

    const s2 = game("f4-own-destroy")
    const gaira = put(s2, "p1", GAIRA, 1)
    s2.players.p1.hand = [SANDA]
    destroySpirit(s2, "p1", gaira.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === SANDA), "自分の効果で破壊されたときはサンダは誘発しない")
}

console.log("=== 4. F5（BSC26-027 巨蛾モスラ）：costVsEventTarget higher（動く／動かない・対話あり） ===")
{
    const s = game("f5-higher-interactive", true)
    put(s, "p1", KYOGA_MOTHRA, 1)
    const mothra3 = put(s, "p1", SHUGO_MOTHRA, 1) // コスト3
    const opp = put(s, "p2", VANILLA, 1)
    // 手札：コスト3緑（不可）・コスト8紫（不可）・コスト5緑（可）・コスト6緑（可）
    s.players.p1.hand = [KUMONGA, MUMA_X02, SANDA, SUICHU_MOTHRA]
    destroySpirit(s, "p1", mothra3.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp.instanceId, sourceType: "spirit" })
    let sawCardChoice = false
    while (s.pendingChoice) {
        const pc = s.pendingChoice
        if (pc.handFreeSummon?.cardId === SANDA) {
            handleAction(s, pc.pid, { type: "resolveChoice" })
        } else if (pc.kind === "card") {
            sawCardChoice = true
            const validIndices = pc.cardIndices ?? []
            const pickedIds = validIndices.map((idx) => s.players.p1.hand[idx])
            assert(
                validIndices.length === 2 && pickedIds.includes(SANDA) && pickedIds.includes(SUICHU_MOTHRA),
                "コスト4以上の緑スピリット（サンダ・水中モード・モスラ）だけが候補になる",
            )
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: validIndices[0]! })
        } else {
            const prefer = pc.options?.find((o) => o.includes("巨蛾モスラ")) ?? pc.options?.[0]
            if (prefer !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option: prefer })
            else handleAction(s, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(sawCardChoice, "巨蛾モスラの手札カード選択が提示された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SANDA), "巨蛾モスラの効果でコスト5のサンダが無償召喚された")

    // 動かない：コスト3以下・紫しかない／自分の効果で破壊
    const s2 = game("f5-higher-fail")
    put(s2, "p1", KYOGA_MOTHRA, 1)
    const mothra3b = put(s2, "p1", SHUGO_MOTHRA, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [KUMONGA, MUMA_X02]
    destroySpirit(s2, "p1", mothra3b.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp2.instanceId, sourceType: "spirit" })
    assert(s2.players.p1.hand.length === 2, "コスト以下・他色しか手札にないときは召喚されない")

    const s3 = game("f5-higher-own-destroy")
    put(s3, "p1", KYOGA_MOTHRA, 1)
    const mothra3c = put(s3, "p1", SHUGO_MOTHRA, 1)
    s3.players.p1.hand = [SUICHU_MOTHRA]
    destroySpirit(s3, "p1", mothra3c.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === SUICHU_MOTHRA), "自分の効果で破壊されたときは巨蛾モスラは誘発しない")
}

console.log("=== 5. F5 既存移行（BS22-X02）：costVsEventTarget lower が維持される ===")
{
    const s = game("f5-lower-bs22x02")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const host = put(s, "p1", MUMA_X02, 3) // Lv2・コスト8・無魔
    const victim = put(s, "p1", MUMA_X02, 1) // コスト8・無魔
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [VANILLA] // コスト1（8未満）
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp.instanceId, sourceType: "spirit" })
    assert(host !== undefined && s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "BS22-X02 の costVsEventTarget: lower でコスト1がトラッシュから召喚された")
}

console.log("=== 6. Q11988（BSC26-021 原始モスラ）：疲労コストで残す／同時破壊時は疲労できず残せない ===")
{
    const s = game("q11988-revive-ok")
    const genshi = put(s, "p1", GENSHI_MOTHRA, 1)
    const shugo = put(s, "p1", SHUGO_MOTHRA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    destroySpirit(s, "p1", shugo.instanceId, "destroy", { sourcePid: "p2", sourceInstanceId: opp.instanceId, sourceType: "spirit" })
    assert(genshi.isRested === true, "原始モスラが疲労した")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === shugo.instanceId && sp.isRested === true), "守護神獣モスラが疲労状態でフィールドに残った")

    const s2 = game("q11988-simultaneous-destroy")
    const genshi2 = put(s2, "p1", GENSHI_MOTHRA, 1)
    const shugo2 = put(s2, "p1", SHUGO_MOTHRA, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    destroyTargetsBatch(
        s2,
        "p2",
        [
            { pid: "p1", instanceId: genshi2.instanceId },
            { pid: "p1", instanceId: shugo2.instanceId },
        ],
        { sourcePid: "p2", sourceInstanceId: opp2.instanceId, sourceType: "spirit" },
    )
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === shugo2.instanceId), "同時破壊時は破壊待機中の原始モスラを疲労できず残せない（Q11988）")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === genshi2.instanceId), "原始モスラもトラッシュへ送られた")
}

console.log("=== 7. BSC26-022（神速・召喚時回復）・BSC26-023（アタック/ブロック時コア+BP）・BSC26-025（ガイラ） ===")
{
    // BSC26-022：フラッシュ【神速】召喚＋召喚時「モスラ」回復
    const s = game("022-soku-refresh")
    s.phase = "attack"
    s.turnPlayer = "p2"
    const restedMothra = put(s, "p1", SHUGO_MOTHRA, 1)
    restedMothra.isRested = true
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KOSOKU_MOTHRA]
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KOSOKU_MOTHRA), "光速モード・モスラを神速召喚した")
    const afterMothra = s.players.p1.field.spirits.find((sp) => sp.instanceId === restedMothra.instanceId)
    assert(afterMothra?.isRested === false, "召喚時効果でモスラが回復した")

    // BSC26-023：アタック時・ブロック時のコア追加とソウルコア有り BP+3000
    const s2 = game("023-attack-block")
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    const shugo = put(s2, "p1", SHUGO_MOTHRA, 1)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: shugo.instanceId }) // コア1→2
    handleAction(s2, "p1", { type: "attack", instanceId: shugo.instanceId })
    assert(shugo.cores === 3, "アタック時にボイドからコア1個置かれた（2→3・Lv2）")
    assert(effectiveBp(s2, "p1", shugo) === 8000, "ソウルコアありでアタック中 BP+3000（Lv2 5000+3000=8000）")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    takeLifeAndResolve(s2, "p2")

    // ブロック時
    const s3 = game("023-block")
    s3.phase = "attack"
    s3.turnPlayer = "p2"
    const shugoBlk = put(s3, "p1", SHUGO_MOTHRA, 1)
    moveSoulCore(s3.players.p1, { zone: "instance", instanceId: shugoBlk.instanceId }) // コア1→2
    const atk2 = put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p2", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "pass" })
    declareBlock(s3, "p1", shugoBlk.instanceId)
    assert(shugoBlk.cores === 3, "ブロック時にボイドからコア1個置かれた（2→3・Lv2）")
    assert(effectiveBp(s3, "p1", shugoBlk) === 8000, "ソウルコアありでブロック中 BP+3000（Lv2 5000+3000=8000）")

    // BSC26-025 ガイラ：コスト6以上を疲労させると回復／コスト5以下では回復しない
    const s4 = game("025-gaira-refresh")
    s4.phase = "attack"
    s4.turnPlayer = "p1"
    const gaira = put(s4, "p1", GAIRA, 1)
    const opp6 = put(s4, "p2", SUICHU_MOTHRA, 1) // コスト6
    handleAction(s4, "p1", { type: "attack", instanceId: gaira.instanceId })
    assert(opp6.isRested === true, "相手のコスト6スピリットを疲労させた")
    assert(gaira.isRested === false, "コスト6以上を疲労させたのでガイラが回復した")

    const s5 = game("025-gaira-no-refresh")
    s5.phase = "attack"
    s5.turnPlayer = "p1"
    const gaira5 = put(s5, "p1", GAIRA, 1)
    const opp1 = put(s5, "p2", VANILLA, 1) // コスト1
    handleAction(s5, "p1", { type: "attack", instanceId: gaira5.instanceId })
    assert(opp1.isRested === true, "相手のコスト1スピリットを疲労させた")
    assert(gaira5.isRested === true, "コスト5以下を疲労させたのでガイラは回復しない")
}

console.log("=== 8. BSC26-027（アタック/ブロック時疲労）・BSC26-028（召喚時疲労）・BSC26-029（バースト・召喚時・ライフ減少時） ===")
{
    // BSC26-027 Lv2 アタック時・ブロック時疲労
    const s = game("027-atk-blk")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const kyoga = put(s, "p1", KYOGA_MOTHRA, 2) // Lv2
    const oppA = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: kyoga.instanceId })
    assert(oppA.isRested === true, "巨蛾モスラ Lv2 アタック時で相手スピリット1体を疲労")

    const sBlk = game("027-blk")
    sBlk.phase = "attack"
    sBlk.turnPlayer = "p2"
    const kyogaB = put(sBlk, "p1", KYOGA_MOTHRA, 2) // Lv2
    const oppAtk = put(sBlk, "p2", VANILLA, 1)
    const oppOther = put(sBlk, "p2", VANILLA, 1)
    handleAction(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(sBlk, "p1", { type: "pass" })
    handleAction(sBlk, "p2", { type: "pass" })
    declareBlock(sBlk, "p1", kyogaB.instanceId)
    assert(oppOther.isRested === true, "巨蛾モスラ Lv2 ブロック時で相手スピリット1体を疲労")

    // BSC26-028 水中モード・モスラ：召喚時（モスラ2体→相手2体疲労）
    const s28 = game("028-summon")
    put(s28, "p1", GENSHI_MOTHRA, 1)
    const suichu = put(s28, "p1", SUICHU_MOTHRA, 1)
    const e1 = put(s28, "p2", VANILLA, 1)
    const e2 = put(s28, "p2", VANILLA, 1)
    const e3 = put(s28, "p2", VANILLA, 1)
    fireSummonTrigger(s28, "p1", suichu)
    const restedCount = [e1, e2, e3].filter((e) => e.isRested).length
    assert(restedCount === 2, "モスラ2体につき相手のスピリット2体が疲労した")

    // BSC26-029 昆虫怪獣メガロ：バースト召喚 → 召喚時（相手手札5枚で2体疲労） → Lv2 アタックでライフ減少時ライフ貫通
    const s29 = game("029-burst-summon-life")
    s29.phase = "main"
    s29.turnPlayer = "p2"
    placeBurst(s29, "p1", MEGALO)
    const p2Sp1 = put(s29, "p2", VANILLA, 1)
    const p2Sp2 = put(s29, "p2", VANILLA, 1)
    const p2Sp3 = put(s29, "p2", VANILLA, 1)
    s29.players.p2.hand = [DOUBLE_DRAW, VANILLA, VANILLA, VANILLA] // 使用で-1、2ドローで計5枚
    handleAction(s29, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    const megalo = s29.players.p1.field.spirits.find((sp) => sp.cardId === MEGALO)
    assert(megalo !== undefined, "相手の効果で相手の手札が増えた後、バーストでメガロが無償召喚された")
    const rested29 = [p2Sp1, p2Sp2, p2Sp3].filter((e) => e.isRested).length
    assert(rested29 === 2, "召喚時：相手手札5枚÷2（切り捨て）＝2体が疲労した")

    // Lv2 アタックによるライフ減少時
    s29.phase = "attack"
    s29.turnPlayer = "p1"
    megalo!.cores = 3 // Lv2
    megalo!.isRested = false
    s29.players.p2.life = 5
    const beforeReserve = s29.players.p2.reserve
    handleAction(s29, "p1", { type: "attack", instanceId: megalo!.instanceId })
    handleAction(s29, "p2", { type: "pass" })
    handleAction(s29, "p1", { type: "pass" })
    takeLifeAndResolve(s29, "p2")
    assert(s29.players.p2.life === 3, "アタックの1点＋Lv2効果の1点で相手ライフが5→3になった")
    assert(s29.players.p2.reserve === beforeReserve + 2, "ライフ2個が相手のリザーブに置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part1829）")
