// smoke パート2354（BS51-059 ヴィシュナーガ・カルキ：召喚前創界神コア3個でコスト5・無償召喚時・【重装甲】・Lv3ブロック不可）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { FREE_PRELUDE_OPT_PAY, FREE_PRELUDE_OPT_SKIP } from "../../server/src/logic/summonPrelude"
import { summonPreludeSpecs } from "../../shared/rules/summonPrelude"
import { unblockableReason } from "../../shared/block"

const KALKI = "BS51-059" // ヴィシュナーガ・カルキ（白・コスト8・軽減白3神1・Lv1:1/Lv2:2/Lv3:4）
const APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const OSIRIS = "BS44-X08" // 創界神オシリス（紫・創界神ネクサス）
const HORUS = "BS47-X07" // 創界神ホルス（緑・創界神ネクサス）
const KIJIBATURA = "BS47-029" // ゴッドシーカー 天空鳥キジバトゥーラ（Lv2: 自分の創界神ホルスは相手の効果でコア3個以下にならない）
const WHITE_SYM = "BS01-074" // バーサーカー・ガン（白・コスト1・白シンボル・バニラ）
const ZANIGAN = "BS12-025" // ザニーガン（白・Lv1:1効果なし / Lv2:3【重装甲：赤】）
const RED_SP = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const RED_ULT = "BS25-052" // アルティメット・ジークヴルム（赤・アルティメット）
const BLUE_SP = "BS03-071" // 戦闘獣ブルトップ（青・スピリット・コスト0）
const GREEN_SP = "BS01-051" // フライングミラージュ（緑・スピリット・コスト1）
const PITAYA = "BS39-040" // 火龍果ピタージャ（既存 summonPrelude・onFreeSummon: "skip"）

function makeBase(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    refreshLevelAsOverrides(s)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    placeNexusOnField(s.players[pid], inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KALKI).name === "ヴィシュナーガ・カルキ" && getCard(KALKI).cost === 8, "BS51-059")
    assert(getCard(APOLLO).name === "創界神アポローン", "BS44-X07")
    assert(getCard(OSIRIS).name === "創界神オシリス", "BS44-X08")
    assert(getCard(HORUS).name === "創界神ホルス", "BS47-X07")
    assert(getCard(KIJIBATURA).name === "ゴッドシーカー 天空鳥キジバトゥーラ", "BS47-029")
    assert(getCard(ZANIGAN).name === "ザニーガン", "BS12-025")
    assert(getCard(BLUE_SP).colors.includes("blue") && getCard(BLUE_SP).type === "spirit", "BS03-071 青スピリット")
    assert(getCard(RED_ULT).type === "ultimate" && getCard(RED_ULT).colors.includes("red"), "BS25-052 赤アルティメット")
}

console.log("=== 1. 059-1 通常召喚：コア3個払ってコスト5から軽減／払わずコスト8／途中数拒否 ===")
{
    // 白シンボル2個 → コスト5-2=3（＋召喚コア1＝計4コアで召喚可能、コスト8-2=6では不足）
    const s = makeBase("bs51-059-pay")
    putSpirit(s, "p1", WHITE_SYM, 1)
    putSpirit(s, "p1", WHITE_SYM, 1)
    const oppGw = putGw(s, "p2", APOLLO, 4)
    s.players.p1.hand = [KALKI]
    s.players.p1.reserve = 4

    // 払わなければコスト6＋召喚コア1＝7コア必要なので失敗する
    const errNoPay = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(errNoPay !== null, "払わないとコスト8-2=6でリザーブ4では召喚不可")
    assert(s.players.p1.field.spirits.length === 2 && oppGw.cores === 4, "失敗時は盤面変化なし")

    // 2個だけ払おうとすると合計3個でないため断られる
    const errPartial = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS51-059-e1", instanceIds: [], coreAllocations: [{ instanceId: oppGw.instanceId, count: 2 }] }],
    })
    assert(errPartial !== null, "3個未満（2個）の配分は断られる")
    assert(oppGw.cores === 4, "断られた後は相手の創界神コアが減らない")

    // 3個払ってコスト5-2=3＋召喚コア1＝4コアで召喚成功
    const errPay = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "BS51-059-e1", instanceIds: [], coreAllocations: [{ instanceId: oppGw.instanceId, count: 3 }] }],
    })
    assert(errPay === null, `3個払ってコスト5から軽減で召喚できる（${errPay ?? ""}）`)
    assert(oppGw.cores === 1, `相手創界神のコアが4→1に減る（実際=${oppGw.cores}）`)
    assert(s.players.p1.reserve === 0, `コスト3＋配置1でリザーブが4→0になる（実際=${s.players.p1.reserve}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "カルキが召喚された")

    // 払わずにコスト8（軽減2でコスト6＋配置1＝7）で召喚できる
    const sNoPay = makeBase("bs51-059-nopay")
    putSpirit(sNoPay, "p1", WHITE_SYM, 1)
    putSpirit(sNoPay, "p1", WHITE_SYM, 1)
    const oppGw2 = putGw(sNoPay, "p2", APOLLO, 4)
    sNoPay.players.p1.hand = [KALKI]
    sNoPay.players.p1.reserve = 7
    const err8 = handleAction(sNoPay, "p1", { type: "summon", handIndex: 0 })
    assert(err8 === null, `払わずにコスト8-2=6で召喚できる（${err8 ?? ""}）`)
    assert(oppGw2.cores === 4, "払わなかったので相手創界神のコアは4のまま")
    assert(sNoPay.players.p1.reserve === 0, "コスト6＋配置1でリザーブが7→0")
}

console.log("=== 2. 059-1 複数創界神からの1+2配分／合計2不足／自分の創界神／保護／手元から ===")
{
    // 2つの創界神から1個＋2個で払える
    const sSplit = makeBase("bs51-059-split")
    putSpirit(sSplit, "p1", WHITE_SYM, 1)
    putSpirit(sSplit, "p1", WHITE_SYM, 1)
    const gw1 = putGw(sSplit, "p2", APOLLO, 1)
    const gw2 = putGw(sSplit, "p2", OSIRIS, 2)
    sSplit.players.p1.hand = [KALKI]
    sSplit.players.p1.reserve = 4
    const errSplit = handleAction(sSplit, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{
            effectId: "BS51-059-e1",
            instanceIds: [],
            coreAllocations: [
                { instanceId: gw1.instanceId, count: 1 },
                { instanceId: gw2.instanceId, count: 2 },
            ],
        }],
    })
    assert(errSplit === null, `2つの創界神から1個+2個で払える（${errSplit ?? ""}）`)
    assert(gw1.cores === 0 && gw2.cores === 0, `両方のコアがボイドへ置かれた（${gw1.cores}, ${gw2.cores}）`)

    // 合計2個しか無ければ候補が出ず払えない
    const sShort = makeBase("bs51-059-short")
    const gwA = putGw(sShort, "p2", APOLLO, 1)
    const gwB = putGw(sShort, "p2", OSIRIS, 1)
    sShort.players.p1.hand = [KALKI]
    sShort.players.p1.reserve = 6
    const specsShort = summonPreludeSpecs(sShort, "p1", KALKI, { zone: "hand", index: 0 })
    assert(specsShort.length === 0, "相手創界神コア合計2個では召喚前代価が出ない")
    const errShort = handleAction(sShort, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{
            effectId: "BS51-059-e1",
            instanceIds: [],
            coreAllocations: [
                { instanceId: gwA.instanceId, count: 1 },
                { instanceId: gwB.instanceId, count: 1 },
            ],
        }],
    })
    assert(errShort !== null, "合計2個では払えない")

    // 自分の創界神ネクサスのコアでは払えない
    const sOwn = makeBase("bs51-059-own-gw")
    const ownGw = putGw(sOwn, "p1", APOLLO, 5)
    sOwn.players.p1.hand = [KALKI]
    sOwn.players.p1.reserve = 6
    assert(summonPreludeSpecs(sOwn, "p1", KALKI, { zone: "hand", index: 0 }).length === 0, "自分の創界神だけでは候補が出ない")
    const errOwn = handleAction(sOwn, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{
            effectId: "BS51-059-e1",
            instanceIds: [],
            coreAllocations: [{ instanceId: ownGw.instanceId, count: 3 }],
        }],
    })
    assert(errOwn !== null, "自分の創界神コアでは払えない")

    // 相手の創界神がコア下限で保護されているとき（ホルス5コア＋キジバトゥーラLv2で下限4→取れるのは1個だけ）
    const sProt = makeBase("bs51-059-protected")
    const horus = putGw(sProt, "p2", HORUS, 5)
    putSpirit(sProt, "p2", KIJIBATURA, 3) // Lv2: 創界神ホルスはコア3個以下にならない（下限4→1個だけ取れる）
    const apollo1 = putGw(sProt, "p2", APOLLO, 1)
    sProt.players.p1.hand = [KALKI]
    sProt.players.p1.reserve = 6
    assert(summonPreludeSpecs(sProt, "p1", KALKI, { zone: "hand", index: 0 }).length === 0, "保護分を除いて合計2個なら候補が出ない")
    // アポローンを2コアに増やすと、ホルス1個＋アポローン2個＝合計3個で払える
    apollo1.cores = 2
    const specsProtOk = summonPreludeSpecs(sProt, "p1", KALKI, { zone: "hand", index: 0 })
    assert(specsProtOk.length === 1, "ホルス1個＋アポローン2個＝3個なら候補が出る")
    const errHorusOver = handleAction(sProt, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{
            effectId: "BS51-059-e1",
            instanceIds: [],
            coreAllocations: [{ instanceId: horus.instanceId, count: 3 }],
        }],
    })
    assert(errHorusOver !== null, "保護されたホルスから下限を超えて3個取るのは断られる")
    const errProtOk = handleAction(sProt, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{
            effectId: "BS51-059-e1",
            instanceIds: [],
            coreAllocations: [
                { instanceId: horus.instanceId, count: 1 },
                { instanceId: apollo1.instanceId, count: 2 },
            ],
        }],
    })
    assert(errProtOk === null, `ホルス1個＋アポローン2個で払える（${errProtOk ?? ""}）`)
    assert(horus.cores === 4 && apollo1.cores === 0, `ホルスは下限4で止まりアポローンは0（${horus.cores}, ${apollo1.cores}）`)

    // 手元からの召喚では fromHandOnly により働かない（実際の summon 操作でも preludeTargets が断られ、付けなければコスト8で召喚できる）
    const sTega = makeBase("bs51-059-tegamoto")
    putSpirit(sTega, "p1", WHITE_SYM, 1)
    putSpirit(sTega, "p1", WHITE_SYM, 1)
    const tegaGw = putGw(sTega, "p2", APOLLO, 5)
    sTega.players.p1.tegamoto = [KALKI]
    sTega.players.p1.reserve = 7
    assert(summonPreludeSpecs(sTega, "p1", KALKI, { zone: "hand", index: 0 }).length === 1, "手札からは候補が出る")
    assert(summonPreludeSpecs(sTega, "p1", KALKI, { zone: "tegamoto", index: 0 }).length === 0, "手元からは fromHandOnly で候補が出ない")
    const errTegaPre = handleAction(sTega, "p1", {
        type: "summon",
        handIndex: 0,
        fromTegamoto: true,
        preludeTargets: [{ effectId: "BS51-059-e1", instanceIds: [], coreAllocations: [{ instanceId: tegaGw.instanceId, count: 3 }] }],
    })
    assert(errTegaPre !== null, "手元からの召喚で preludeTargets を付けると断られる")
    assert(tegaGw.cores === 5 && sTega.players.p1.tegamoto.length === 1, "断られた後は盤面変化なし")
    const errTegaOk = handleAction(sTega, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(errTegaOk === null, `手元から preludeTargets なしでコスト8-2=6で召喚できる（${errTegaOk ?? ""}）`)
    assert(tegaGw.cores === 5 && sTega.players.p1.reserve === 0, `相手創界神5のまま、コスト6＋配置1でリザーブ7→0（${tegaGw.cores}, ${sTega.players.p1.reserve}）`)
    assert(sTega.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "手元からカルキが召喚された")
}

console.log("=== 3b. 059-1 効果でコストを支払って手札から召喚するとき（pay:\"cost\" / payCost:true） ===")
{
    // (a) 払うを選ぶとコスト5から軽減した分だけ減る（白シンボル2個 → 5-2=3＋配置1＝4コア消費）
    const sPayCost = makeBase("bs51-059-effect-pay-cost", true)
    putSpirit(sPayCost, "p1", WHITE_SYM, 1)
    putSpirit(sPayCost, "p1", WHITE_SYM, 1)
    const gwPay = putGw(sPayCost, "p2", APOLLO, 4)
    sPayCost.players.p1.hand = [KALKI]
    sPayCost.players.p1.reserve = 7
    resolveAction(sPayCost, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit", color: "white" } })
    if (sPayCost.pendingChoice?.kind === "card") {
        assert(handleAction(sPayCost, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手札のカルキを選ぶ")
    }
    assert(sPayCost.pendingChoice?.kind === "option", "効果の有償召喚でも手札からなら払うか聞く")
    assert(handleAction(sPayCost, "p1", { type: "resolveChoice", option: FREE_PRELUDE_OPT_PAY }) === null, "払うを選ぶ")
    if (sPayCost.pendingChoice?.kind === "option") {
        assert(handleAction(sPayCost, "p1", { type: "resolveChoice", option: sPayCost.pendingChoice.options?.[0]! }) === null, "置くコア数を選ぶ")
    }
    assert(sPayCost.pendingChoice === null, "効果の有償召喚が完了した")
    assert(gwPay.cores === 1, `相手創界神のコアが4→1に減る（実際=${gwPay.cores}）`)
    assert(sPayCost.players.p1.reserve === 3, `コスト5-2=3＋配置1＝4消費でリザーブ7→3（実際=${sPayCost.players.p1.reserve}）`)
    assert(sPayCost.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "カルキが召喚された")

    // (b) 断るとコスト8から軽減した分だけ減る（白シンボル2個 → 8-2=6＋配置1＝7コア消費）
    const sDeclineCost = makeBase("bs51-059-effect-decline-cost", true)
    putSpirit(sDeclineCost, "p1", WHITE_SYM, 1)
    putSpirit(sDeclineCost, "p1", WHITE_SYM, 1)
    const gwDec = putGw(sDeclineCost, "p2", APOLLO, 4)
    sDeclineCost.players.p1.hand = [KALKI]
    sDeclineCost.players.p1.reserve = 7
    resolveAction(sDeclineCost, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit", color: "white" } })
    if (sDeclineCost.pendingChoice?.kind === "card") {
        assert(handleAction(sDeclineCost, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手札のカルキを選ぶ")
    }
    assert(sDeclineCost.pendingChoice?.kind === "option", "効果の有償召喚で払うか聞く")
    assert(handleAction(sDeclineCost, "p1", { type: "resolveChoice", option: FREE_PRELUDE_OPT_SKIP }) === null, "断るを選ぶ")
    if (sDeclineCost.pendingChoice?.kind === "option") {
        assert(handleAction(sDeclineCost, "p1", { type: "resolveChoice", option: sDeclineCost.pendingChoice.options?.[0]! }) === null, "置くコア数を選ぶ")
    }
    assert(sDeclineCost.pendingChoice === null, "断った後はそのままコスト8-2=6で完了")
    assert(gwDec.cores === 4, "断ったので相手創界神コアは4のまま")
    assert(sDeclineCost.players.p1.reserve === 0, `コスト8-2=6＋配置1＝7消費でリザーブ7→0（実際=${sDeclineCost.players.p1.reserve}）`)
    assert(sDeclineCost.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "断ってもコスト8でカルキが召喚された")

    // (c) コスト8は払えずコスト5なら払える盤面（白シンボル2個・リザーブ4）で候補に出て召喚できる（moveCards pay:"cost" と summon payCost:true の両方）
    const sEdge = makeBase("bs51-059-effect-edge-cost", true)
    putSpirit(sEdge, "p1", WHITE_SYM, 1)
    putSpirit(sEdge, "p1", WHITE_SYM, 1)
    const gwEdge = putGw(sEdge, "p2", APOLLO, 4)
    sEdge.players.p1.hand = [KALKI]
    sEdge.players.p1.reserve = 4
    resolveAction(sEdge, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit", color: "white" } })
    if (sEdge.pendingChoice?.kind === "card") {
        assert(handleAction(sEdge, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "コスト8不可・5可の盤面で moveCards(pay:cost) の候補にカルキが出る")
    }
    assert(sEdge.pendingChoice?.kind === "option", "コスト8不可・5可の盤面でも moveCards(pay:cost) で払うか聞く")
    assert(handleAction(sEdge, "p1", { type: "resolveChoice", option: FREE_PRELUDE_OPT_PAY }) === null, "払うを選ぶ")
    if (sEdge.pendingChoice?.kind === "option") {
        assert(handleAction(sEdge, "p1", { type: "resolveChoice", option: sEdge.pendingChoice.options?.[0]! }) === null, "置くコア数を選ぶ")
    }
    assert(sEdge.pendingChoice === null, "コスト5-2=3＋配置1＝4で召喚完了")
    assert(gwEdge.cores === 1 && sEdge.players.p1.reserve === 0, `相手創界神1・リザーブ0（${gwEdge.cores}, ${sEdge.players.p1.reserve}）`)
    assert(sEdge.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "カルキが召喚された")

    const sEdge2 = makeBase("bs51-059-effect-edge-paycost", true)
    putSpirit(sEdge2, "p1", WHITE_SYM, 1)
    putSpirit(sEdge2, "p1", WHITE_SYM, 1)
    const gwEdge2 = putGw(sEdge2, "p2", APOLLO, 4)
    sEdge2.players.p1.hand = [KALKI]
    sEdge2.players.p1.reserve = 4
    resolveAction(sEdge2, "p1", null, { type: "summon", from: "hand", colorFilter: "white", payCost: true })
    assert(sEdge2.pendingChoice?.kind === "option", "コスト8不可・5可の盤面でも summon(payCost:true) の候補に出て払うか聞く")
    assert(handleAction(sEdge2, "p1", { type: "resolveChoice", option: FREE_PRELUDE_OPT_PAY }) === null, "払うを選ぶ")
    if (sEdge2.pendingChoice?.kind === "option") {
        assert(handleAction(sEdge2, "p1", { type: "resolveChoice", option: sEdge2.pendingChoice.options?.[0]! }) === null, "置くコア数を選ぶ")
    }
    assert(sEdge2.pendingChoice === null, "summon(payCost:true) でもコスト5-2=3＋配置1＝4で召喚完了")
    assert(gwEdge2.cores === 1 && sEdge2.players.p1.reserve === 0, `相手創界神1・リザーブ0（${gwEdge2.cores}, ${sEdge2.players.p1.reserve}）`)
    assert(sEdge2.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "カルキが召喚された")
}

console.log("=== 3. 059-1 無償召喚の効果で手札から召喚するとき（Q8100：払える／断っても召喚／既存skipは聞かない） ===")
{
    // 3a. 相手創界神1つから払う
    const sPay = makeBase("bs51-059-free-pay", true)
    const oppGw = putGw(sPay, "p2", APOLLO, 4)
    sPay.players.p1.hand = [KALKI]
    sPay.players.p1.reserve = 1
    resolveAction(sPay, "p1", null, { type: "summon", from: "hand", colorFilter: "white" })
    assert(sPay.pendingChoice?.kind === "option", "無償召喚でも手札からなら払うか聞く")
    const errAns = handleAction(sPay, "p1", { type: "resolveChoice", option: FREE_PRELUDE_OPT_PAY })
    assert(errAns === null, `払うを選べる（${errAns ?? ""}）`)
    assert(sPay.pendingChoice === null, "単一創界神ならそのまま完了する")
    assert(oppGw.cores === 1, `無償召喚でも相手創界神から3個ボイドへ置ける（実際=${oppGw.cores}）`)
    assert(sPay.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "払った後にカルキが召喚された")

    // 3b. 相手創界神2つから配分して払う
    const sSplit = makeBase("bs51-059-free-split", true)
    const gw1 = putGw(sSplit, "p2", APOLLO, 2)
    const gw2 = putGw(sSplit, "p2", OSIRIS, 2)
    sSplit.players.p1.hand = [KALKI]
    sSplit.players.p1.reserve = 1
    resolveAction(sSplit, "p1", null, { type: "summon", from: "hand", colorFilter: "white" })
    assert(sSplit.pendingChoice?.kind === "option", "複数創界神でも最初に払うか聞く")
    assert(handleAction(sSplit, "p1", { type: "resolveChoice", option: FREE_PRELUDE_OPT_PAY }) === null, "払うを選ぶ")
    // 1個目: gw1
    assert(sSplit.pendingChoice?.kind === "target", "1個目の創界神を選ぶ")
    assert(handleAction(sSplit, "p1", { type: "resolveChoice", instanceId: gw1.instanceId }) === null, "1個目をgw1から")
    // 2個目: gw2
    assert(sSplit.pendingChoice?.kind === "target", "2個目の創界神を選ぶ")
    assert(handleAction(sSplit, "p1", { type: "resolveChoice", instanceId: gw2.instanceId }) === null, "2個目をgw2から")
    // 3個目: gw2
    assert(sSplit.pendingChoice?.kind === "target", "3個目の創界神を選ぶ")
    assert(handleAction(sSplit, "p1", { type: "resolveChoice", instanceId: gw2.instanceId }) === null, "3個目をgw2から")
    assert(sSplit.pendingChoice === null, "3個選び終えたら召喚まで完了する")
    assert(gw1.cores === 1 && gw2.cores === 0, `1個＋2個で計3個減った（${gw1.cores}, ${gw2.cores}）`)
    assert(sSplit.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "複数配分後もカルキが召喚された")

    // 3c. 断っても召喚は最後まで進む
    const sDecline = makeBase("bs51-059-free-decline", true)
    const oppGwDec = putGw(sDecline, "p2", APOLLO, 4)
    sDecline.players.p1.hand = [KALKI]
    sDecline.players.p1.reserve = 1
    resolveAction(sDecline, "p1", null, { type: "summon", from: "hand", colorFilter: "white" })
    assert(sDecline.pendingChoice?.kind === "option", "無償召喚で払うか聞く")
    const errDec = handleAction(sDecline, "p1", { type: "resolveChoice", option: FREE_PRELUDE_OPT_SKIP })
    assert(errDec === null, `断るを選べる（${errDec ?? ""}）`)
    assert(sDecline.pendingChoice === null, "断ったらそのまま召喚完了")
    assert(oppGwDec.cores === 4, "断ったので相手創界神のコアは4のまま")
    assert(sDecline.players.p1.field.spirits.some((sp) => sp.cardId === KALKI), "断ってもカルキは召喚される")

    // 3d. 既存の onFreeSummon: "skip"（BS39-040）は無償召喚で聞かれずそのまま召喚される
    const sSkip = makeBase("bs51-059-free-skip", true)
    sSkip.players.p1.hand = [PITAYA, RED_SP]
    sSkip.players.p1.reserve = 1
    resolveAction(sSkip, "p1", null, { type: "summon", from: "hand", nameIncludes: "ピタージャ" })
    assert(sSkip.pendingChoice === null, "onFreeSummon:skip の既存カードは無償召喚で聞かれない")
    assert(sSkip.players.p1.field.spirits.some((sp) => sp.cardId === PITAYA), "BS39-040 はそのまま召喚された")
}

console.log("=== 4. 059-2 【重装甲：赤/緑/黄】 ===")
{
    const s = makeBase("bs51-059-armor")
    const kalki = putSpirit(s, "p1", KALKI, 1) // Lv1
    const redOpp = putSpirit(s, "p2", RED_SP, 1)
    const blueOpp = putSpirit(s, "p2", BLUE_SP, 1)
    resolveAction(s, "p2", redOpp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === kalki.instanceId), "【重装甲：赤】で相手の赤スピリット破壊を受けない")
    resolveAction(s, "p2", blueOpp, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === kalki.instanceId), "指定外の青スピリット破壊は受ける")
}

console.log("=== 5. 059-3 Lv3『自分のアタックステップ』【重装甲】指定色の相手スピリット/アルティメットからブロックされない ===")
{
    const s = makeBase("bs51-059-unblockable")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const kalki = putSpirit(s, "p1", KALKI, 4) // Lv3（【重装甲：赤/緑/黄】）
    const zanigan = putSpirit(s, "p1", ZANIGAN, 3) // Lv2（【重装甲：赤】）
    const plain = putSpirit(s, "p1", WHITE_SYM, 1) // 【重装甲】なし
    const oppRedSp = putSpirit(s, "p2", RED_SP, 1)
    const oppRedUlt = putUltimate(s, "p2", RED_ULT, 1)
    const oppBlueSp = putSpirit(s, "p2", BLUE_SP, 1)
    const oppGreenSp = putSpirit(s, "p2", GREEN_SP, 1)

    // 【重装甲：赤】のザニーガンは相手の赤スピリット・赤アルティメットからブロックされない
    assert(unblockableReason(s, "p2", oppRedSp, "p1", zanigan) !== null, "【重装甲：赤】持ちは相手の赤スピリットからブロックされない")
    assert(unblockableReason(s, "p2", oppRedUlt, "p1", zanigan) !== null, "【重装甲：赤】持ちは相手の赤アルティメットからブロックされない")
    // 青スピリットにはブロックされる
    assert(unblockableReason(s, "p2", oppBlueSp, "p1", zanigan) === null, "青スピリットにはブロックされる")
    // BS51-059自身の指定色（緑）がザニーガンに混ざらない
    assert(unblockableReason(s, "p2", oppGreenSp, "p1", zanigan) === null, "BS51-059自身の緑がザニーガンに混ざらず緑にはブロックされる")
    // BS51-059自身（【重装甲：赤/緑/黄】）は緑からブロックされず、青にはブロックされる
    assert(unblockableReason(s, "p2", oppGreenSp, "p1", kalki) !== null, "BS51-059自身は緑スピリットからブロックされない")
    assert(unblockableReason(s, "p2", oppBlueSp, "p1", kalki) === null, "BS51-059自身も青スピリットにはブロックされる")
    // 【重装甲】の無いスピリットはブロックされる
    assert(unblockableReason(s, "p2", oppRedSp, "p1", plain) === null, "【重装甲】の無いスピリットは赤スピリットにブロックされる")

    // ザニーガンがLv1（【重装甲】なし）になるとブロックされる
    zanigan.cores = 1
    refreshLevelAsOverrides(s)
    assert(unblockableReason(s, "p2", oppRedSp, "p1", zanigan) === null, "ザニーガンがLv1で【重装甲】を失うとブロックされる")

    // BS51-059がLv2になるとブロックされる
    zanigan.cores = 3
    kalki.cores = 2
    refreshLevelAsOverrides(s)
    assert(unblockableReason(s, "p2", oppRedSp, "p1", zanigan) === null, "BS51-059がLv2ではブロックされる")
}

console.log("パート2354 合格")
