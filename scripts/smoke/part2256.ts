// smoke パート2256（CB09 8枚：003・051・066・067・068・069・070・X04 と F0911-16 selfBraveCount 名前絞り込み＋AuraCounter 共用）
import {
    assert,
    createGame,
    createInstance,
    draw,
    enableSoulCore,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { braveCombineCandidates } from "../../shared/summon"
import { handAbilityEffectiveCost } from "../../shared/cost"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { canBlock } from "../../shared/block"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { notifyHandGained } from "../../server/src/logic/fieldEventTriggers"

const KUUGA_G = "CB09-003" // 仮面ライダークウガ グローイングフォーム ［2］（赤・コスト3）
const KUUGA_M = "CB09-011" // 仮面ライダークウガ マイティフォーム ［2］（赤・【チェンジ：コスト4[赤][赤][赤]】）
const FOURZE_F = "CB09-051" // 仮面ライダーフォーゼ ファイヤーステイツ（白・コスト5・仮面/武装）
const FOURZE_MAG = "CB09-053" // 仮面ライダーフォーゼ マグネットステイツ（白・コスト6・仮面/武装）
const LAUNCHER = "CB09-066" // ランチャーモジュール（白・ブレイヴ・コスト2）
const RADAR = "CB09-067" // レーダーモジュール（白・ブレイヴ・コスト2）
const SHIELD = "CB09-068" // シールドモジュール（白・ブレイヴ・コスト3）
const DRILL = "CB09-069" // ドリルモジュール（白・ブレイヴ・コスト3）
const ROCKET = "CB09-070" // ロケットモジュール（白・ブレイヴ・コスト3）
const COSMIC = "CB09-X04" // 仮面ライダーフォーゼ コズミックステイツ（白・コスト9・仮面/武装）

const LINER = "CB04-046" // 仮面ライダー電王 ライナーフォーム（白・コスト7・仮面）
const KINTAROS = "CB04-059" // キンタロス（白・ブレイヴ・コスト4・モジュールを含まない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・2枚ドロー）
const RED_NEXUS = "BS01-097" // 燃えさかる戦場（赤・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KUUGA_G).deckName === "仮面ライダークウガ グローイングフォーム ［2］", "CB09-003確認")
    assert(getCard(KUUGA_M).deckName === "仮面ライダークウガ マイティフォーム ［2］", "CB09-011確認")
    assert(getCard(FOURZE_F).name === "仮面ライダーフォーゼ ファイヤーステイツ", "CB09-051確認")
    assert(getCard(FOURZE_MAG).cost === 6 && getCard(FOURZE_MAG).family.includes("仮面"), "CB09-053はコスト6仮面")
    assert(getCard(LAUNCHER).name === "ランチャーモジュール", "CB09-066確認")
    assert(getCard(RADAR).name === "レーダーモジュール", "CB09-067確認")
    assert(getCard(SHIELD).name === "シールドモジュール", "CB09-068確認")
    assert(getCard(DRILL).name === "ドリルモジュール", "CB09-069確認")
    assert(getCard(ROCKET).name === "ロケットモジュール", "CB09-070確認")
    assert(getCard(COSMIC).name === "仮面ライダーフォーゼ コズミックステイツ", "CB09-X04確認")
    assert(getCard(LINER).cost === 7 && getCard(LINER).colors.includes("white"), "CB04-046は白コスト7")
    assert(getCard(KINTAROS).type === "brave" && !getCard(KINTAROS).name.includes("モジュール"), "CB04-059はモジュール外ブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { instanceId: b.instanceId, slot: "single" }]
    refreshLevelAsOverrides(s)
    return b
}

function detachBraveFrom(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, brave: ReturnType<typeof createInstance>): void {
    host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
    if (host.braveRefs.length === 0) delete host.braveRefs
    s.players[pid].field.combinedBraves = s.players[pid].field.combinedBraves.filter((x) => x.instanceId !== brave.instanceId)
    delete brave.braveCombined
    brave.cores = 1
    s.players[pid].field.spirits.push(brave)
    refreshLevelAsOverrides(s)
}

console.log("=== 1. CB09-003 仮面ライダークウガ グローイングフォーム ［2］ ===")
{
    // e1: アタック時1ドロー
    const s = game("003-e1")
    const k = putSpirit(s, "p1", KUUGA_G, 1)
    const handBefore = s.players.p1.hand.length
    fireTrigger(s, "p1", k, "onAttack")
    assert(s.players.p1.hand.length === handBefore + 1, "003-e1: Lv1アタック時1ドロー")

    // e2: お互いのアタックステップで「クウガ」【チェンジ】のみ赤シンボル2つ追加
    const kuugaChange = getCard(KUUGA_M).effects.find((e) => e.kind === "handActivated" && e.keyword === "change")
    const fourzeChange = getCard(FOURZE_F).effects.find((e) => e.kind === "handActivated" && e.keyword === "change")
    if (kuugaChange?.kind !== "handActivated" || fourzeChange?.kind !== "handActivated") throw new Error("チェンジ効果が見つかりません")
    if (!("pay" in kuugaChange.cost) || !("pay" in fourzeChange.cost)) throw new Error("チェンジコストが数値ではありません")
    const kuugaPay = kuugaChange.cost
    const fourzePay = fourzeChange.cost

    const kuugaCost = (st: GameState) =>
        handAbilityEffectiveCost(st, "p1", kuugaPay.pay, kuugaPay.reduction, getCard(KUUGA_M), "hand", "change")
    const fourzeCost = (st: GameState) =>
        handAbilityEffectiveCost(st, "p1", fourzePay.pay, fourzePay.reduction, getCard(FOURZE_F), "hand", "change")

    // Lv2・自分のアタックステップ：「クウガ」チェンジは元赤1＋追加2＝赤3軽減で4-3=1コスト
    const s2 = game("003-e2-own-atk")
    putSpirit(s2, "p1", KUUGA_G, 2)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    assert(kuugaCost(s2) === 1, "003-e2: Lv2自分アタックステップのクウガチェンジはコスト1")

    // Lv2・相手のアタックステップでも追加
    s2.turnPlayer = "p2"
    assert(kuugaCost(s2) === 1, "003-e2: Lv2相手アタックステップのクウガチェンジもコスト1")

    // メインステップでは追加されない（元赤1軽減のみ＝4-1=3コスト）
    s2.turnPlayer = "p1"
    s2.phase = "main"
    assert(kuugaCost(s2) === 3, "003-e2: メインステップではシンボルが増えない（コスト3）")

    // 「クウガ」を含まないチェンジ（CB09-051：コスト3白1）では増えない（赤なので軽減0＝コスト3）
    s2.phase = "attack"
    assert(fourzeCost(s2) === 3, "003-e2: クウガ以外のチェンジでは増えない")

    // Lv1では増えない（元赤1軽減のみ＝コスト3）
    const s3 = game("003-e2-lv1")
    putSpirit(s3, "p1", KUUGA_G, 1)
    s3.phase = "attack"
    assert(kuugaCost(s3) === 3, "003-e2: Lv1ではシンボルが増えない（コスト3）")
}

console.log("=== 2. CB09-051 仮面ライダーフォーゼ ファイヤーステイツ ===")
{
    // e1: チェンジ（相手ネクサス1つをデッキ下＋本来のコスト6以下の仮面スピリットと回復状態で入れ替え、Q13755）
    const s = game("051-e1")
    s.phase = "main"
    const host = putSpirit(s, "p1", FOURZE_MAG, 2) // 本来のコスト6
    host.isRested = true
    attachBrave(s, "p1", host, RADAR) // 合体で実効コスト8
    const oppNex = createInstance(RED_NEXUS, s.turn, 0)
    s.players.p2.field.nexuses.push(oppNex)
    s.players.p1.hand.push(FOURZE_F)
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: s.players.p1.hand.length - 1, effectId: "CB09-051-e1" })
    assert(err === null, `051-e1: チェンジ使用が成立（err=${err}）`)
    assert(s.players.p2.field.nexuses.length === 0, "051-e1: 相手ネクサスがデッキ下へ戻った")
    const swapped = s.players.p1.field.spirits.find((sp) => sp.cardId === FOURZE_F)
    assert(swapped !== undefined && !swapped.isRested, "051-e1: 本来のコスト6（合体コスト8）と回復状態で入れ替えられた（Q13755）")

    // e1動かない：本来のコスト7の仮面スピリットとは入れ替えられない（破棄になる）
    const sNo = game("051-e1-no")
    sNo.phase = "main"
    putSpirit(sNo, "p1", LINER, 2) // 本来のコスト7
    sNo.players.p1.hand.push(FOURZE_F)
    const errNo = handleAction(sNo, "p1", { type: "useHandAbility", handIndex: sNo.players.p1.hand.length - 1, effectId: "CB09-051-e1" })
    assert(errNo === null, `051-e1-no: チェンジ使用自体は成立（err=${errNo}）`)
    assert(!sNo.players.p1.field.spirits.some((sp) => sp.cardId === FOURZE_F), "051-e1: 本来のコスト7とは入れ替えられない")
    assert(sNo.players.p1.trashCards.includes(FOURZE_F), "051-e1: 入れ替え先が無いため破棄された")

    // e2/e3: 合体中Lv2以上 アタック/ブロック時 ターン1回回復＋モジュール2つ以上で手札戻し（手札戻しは2回目も起きる）
    // ランチャー（自身もアタック時回復を持つ）ではなくレーダー＋シールドを合体して 051-e2 単体を検証する
    const s2 = game("051-e2-two-mod")
    const f = putSpirit(s2, "p1", FOURZE_F, 3) // Lv2
    attachBrave(s2, "p1", f, RADAR)
    attachBrave(s2, "p1", f, SHIELD)
    putSpirit(s2, "p2", VANILLA, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    f.isRested = true
    fireTrigger(s2, "p1", f, "onAttack")
    assert(!f.isRested, "051-e2: 1回目アタックで回復")
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.hand.includes(VANILLA), "051-e2: モジュール2つ合体中で相手スピリット1体を手札に戻した")

    // 2回目アタック：回復はターン1回のため起きないが、手札戻しは起きる
    f.isRested = true
    fireTrigger(s2, "p1", f, "onAttack")
    assert(f.isRested, "051-e2: 2回目アタックでは回復しない（ターンに1回）")
    assert(s2.players.p2.field.spirits.length === 0, "051-e2: 2回目アタックでも手札戻しは起きる")

    // e3: ブロック時も回復＋手札戻し
    const s3 = game("051-e3-block")
    const f3 = putSpirit(s3, "p1", FOURZE_F, 3)
    attachBrave(s3, "p1", f3, RADAR)
    attachBrave(s3, "p1", f3, SHIELD)
    putSpirit(s3, "p2", VANILLA, 1)
    f3.isRested = true
    fireTrigger(s3, "p1", f3, "onBlock")
    assert(!f3.isRested && s3.players.p2.field.spirits.length === 0, "051-e3: ブロック時に回復＋相手スピリット手札戻し")

    // 動かない：モジュール1つ＋別ブレイヴ1つでは手札に戻さない（回復は起きる）
    const s4 = game("051-e2-one-mod-one-other")
    const f4 = putSpirit(s4, "p1", FOURZE_F, 3)
    attachBrave(s4, "p1", f4, RADAR)
    attachBrave(s4, "p1", f4, KINTAROS)
    putSpirit(s4, "p2", VANILLA, 1)
    f4.isRested = true
    fireTrigger(s4, "p1", f4, "onAttack")
    assert(!f4.isRested, "051-e2: モジュール1＋別ブレイヴ1でも回復は起きる")
    assert(s4.players.p2.field.spirits.length === 1, "051-e2: モジュール1＋別ブレイヴ1では手札に戻さない")
}

console.log("=== 3. CB09-066 ランチャーモジュール ===")
{
    // e1: combineLimit（モジュール4つまで・5つ目不可・非モジュール不可・武装なし不可）
    const s = game("066-e1")
    const host = putSpirit(s, "p1", FOURZE_F, 2) // 仮面＆武装
    const nonBusou = putSpirit(s, "p1", LINER, 2) // 仮面のみ（武装なし）
    assert(braveCombineCandidates(s, "p1", LAUNCHER).includes(host.instanceId), "066-e1: 仮面＆武装に合体可")
    assert(!braveCombineCandidates(s, "p1", LAUNCHER).includes(nonBusou.instanceId), "066-e1: 武装なしには合体不可")
    attachBrave(s, "p1", host, LAUNCHER)
    assert(braveCombineCandidates(s, "p1", RADAR).includes(host.instanceId), "066-e1: 2つ目のモジュール合体可")
    assert(!braveCombineCandidates(s, "p1", KINTAROS).includes(host.instanceId), "066-e1: モジュールを含まないブレイヴは合体不可")
    attachBrave(s, "p1", host, RADAR)
    attachBrave(s, "p1", host, SHIELD)
    attachBrave(s, "p1", host, DRILL)
    assert(!braveCombineCandidates(s, "p1", ROCKET).includes(host.instanceId), "066-e1: 5つ目のモジュールは合体不可")

    // e2: 3コアあって「レーダーモジュール」と合体中なら1つだけ払って回復
    const s1 = game("066-e2-radar")
    s1.players.p1.reserve = 3
    const h1 = putSpirit(s1, "p1", FOURZE_F, 1) // Lv1なので051自身の回復は出ない
    attachBrave(s1, "p1", h1, LAUNCHER)
    attachBrave(s1, "p1", h1, RADAR)
    h1.isRested = true
    fireTrigger(s1, "p1", h1, "onAttack")
    assert(!h1.isRested && s1.players.p1.reserve === 2, `066-e2: レーダー合体中は1コアだけ払って回復（reserve=${s1.players.p1.reserve}）`)

    // e2動かない：リザーブ1＋場1＝計2コアで「レーダーモジュール」なしなら払えない（対話ありでも確認が出ない）
    const s2 = game("066-e2-unpayable", true)
    s2.players.p1.reserve = 1
    const h2 = putSpirit(s2, "p1", FOURZE_F, 1) // 合計2コア（リザーブ1＋場1）しかなく3コスト払えない
    attachBrave(s2, "p1", h2, LAUNCHER)
    h2.isRested = true
    fireTrigger(s2, "p1", h2, "onAttack")
    assert(s2.pendingChoice === null, "066-e2: レーダーなし・払えないときは対話確認が出ない")
    assert(h2.isRested && s2.players.p1.reserve === 1, "066-e2: レーダーなし・計2コアでは払えず回復しない")

    // e2対話あり：リザーブ3つ・レーダーなしで3コア払って回復（確認→承認）
    const s3 = game("066-e2-3cost-interactive", true)
    s3.players.p1.reserve = 3
    const h3 = putSpirit(s3, "p1", FOURZE_F, 1)
    attachBrave(s3, "p1", h3, LAUNCHER)
    h3.isRested = true
    fireTrigger(s3, "p1", h3, "onAttack")
    assert(s3.pendingChoice !== null, "066-e2: 対話モードで支払い確認が出る")
    let guard3 = 0
    while (s3.pendingChoice !== null && guard3++ < 6) {
        const ch = s3.pendingChoice
        const reserveCand = ch.candidates?.find((c) => c.toLowerCase().includes("reserve")) ?? ch.candidates?.[0]
        const pickOpt = ch.options?.find((o) => o.includes("3")) ?? ch.options?.[0]
        const errStep =
            pickOpt !== undefined
                ? handleAction(s3, "p1", { type: "resolveChoice", option: pickOpt })
                : reserveCand !== undefined
                    ? handleAction(s3, "p1", { type: "resolveChoice", instanceId: reserveCand })
                    : "選択候補がありません"
        assert(errStep === null, `066-e2: 対話応答が成立（kind=${ch.kind}, err=${errStep}）`)
    }
    assert(!h3.isRested && s3.players.p1.reserve === 0, `066-e2: レーダーなしは3コア払って回復（rested=${h3.isRested}, reserve=${s3.players.p1.reserve}, onField=${s3.players.p1.field.spirits.includes(h3)}）`)

    // e3→e2 枠共有：ブロック時に使ったら同じターンのアタック時には使えない
    const s4 = game("066-e3-shared")
    s4.players.p1.reserve = 10
    const h4 = putSpirit(s4, "p1", FOURZE_F, 1)
    attachBrave(s4, "p1", h4, LAUNCHER)
    attachBrave(s4, "p1", h4, RADAR)
    h4.isRested = true
    fireTrigger(s4, "p1", h4, "onBlock")
    assert(!h4.isRested && s4.players.p1.reserve === 9, "066-e3: ブロック時に1コア払って回復")
    h4.isRested = true
    fireTrigger(s4, "p1", h4, "onAttack")
    assert(h4.isRested && s4.players.p1.reserve === 9, "066-e3→e2: ブロック時に使ったターンはアタック時に使えない")
}

console.log("=== 4. CB09-067 レーダーモジュール ===")
{
    // e1: combineLimit確認
    const s0 = game("067-e1")
    const h0 = putSpirit(s0, "p1", FOURZE_F, 1)
    attachBrave(s0, "p1", h0, RADAR)
    assert(braveCombineCandidates(s0, "p1", SHIELD).includes(h0.instanceId), "067-e1: レーダー合体中も他モジュール合体可")

    // e2: 相手の効果で相手の手札が増えたときターン1回1ドロー
    const s = game("067-e2")
    const h = putSpirit(s, "p1", FOURZE_F, 1)
    attachBrave(s, "p1", h, RADAR)
    const hand0 = s.players.p1.hand.length

    // 相手の効果（マジック）で相手の手札が増える → 1ドロー
    s.players.p2.hand.push(DOUBLE_DRAW)
    s.turnPlayer = "p2"
    s.phase = "main"
    const errMagic = handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1, timing: "main" })
    assert(errMagic === null, `067-e2: 相手ダブルドロー成立（err=${errMagic}）`)
    assert(s.players.p1.hand.length === hand0 + 1, "067-e2: 相手の効果で相手の手札が増えたら1ドロー")

    // 同じターン2回目は引かない
    s.players.p2.hand.push(DOUBLE_DRAW)
    const errMagic2 = handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1, timing: "main" })
    assert(errMagic2 === null, `067-e2: 2回目ダブルドロー成立（err=${errMagic2}）`)
    assert(s.players.p1.hand.length === hand0 + 1, "067-e2: ターンに2回目は引かない")

    // 自分の効果で相手の手札が増えたときは引かない
    const sOwn = game("067-e2-own")
    const hOwn = putSpirit(sOwn, "p1", FOURZE_F, 1)
    attachBrave(sOwn, "p1", hOwn, RADAR)
    const handOwn0 = sOwn.players.p1.hand.length
    sOwn.currentEffectSource = { pid: "p1", type: "spirit", colors: ["white"] }
    draw(sOwn, "p2", 1)
    notifyHandGained(sOwn, "p2", 1)
    delete sOwn.currentEffectSource
    assert(sOwn.players.p1.hand.length === handOwn0, "067-e2: 自分の効果で相手の手札が増えたときは引かない")

    // ドローステップでは引かない
    const sDraw = game("067-e2-drawstep")
    const hDraw = putSpirit(sDraw, "p1", FOURZE_F, 1)
    attachBrave(sDraw, "p1", hDraw, RADAR)
    const handDraw0 = sDraw.players.p1.hand.length
    delete sDraw.currentEffectSource
    draw(sDraw, "p2", 1)
    notifyHandGained(sDraw, "p2", 1)
    assert(sDraw.players.p1.hand.length === handDraw0, "067-e2: ドローステップ等の効果外では引かない")
}

console.log("=== 5. CB09-068 シールドモジュール ===")
{
    const s = game("068")
    const h = putSpirit(s, "p1", FOURZE_F, 2)
    attachBrave(s, "p1", h, SHIELD)
    attachBrave(s, "p1", h, LAUNCHER)
    attachBrave(s, "p1", h, RADAR)
    // 3つ合体：赤/紫は受けないが白は受ける
    assert(boardResistanceAgainst(s, "p1", h, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, "068-e2: 合体中【重装甲：赤】あり")
    assert(boardResistanceAgainst(s, "p1", h, { actorPid: "p2", sourceType: "spirit", sourceColors: ["purple"], op: "destroy", scope: "targeted" }) !== null, "068-e2: 合体中【重装甲：紫】あり")
    assert(boardResistanceAgainst(s, "p1", h, { actorPid: "p2", sourceType: "spirit", sourceColors: ["white"], op: "destroy", scope: "targeted" }) === null, "068-e3: ブレイヴ3つでは【重装甲：白】なし")

    // 4つ合体：白も受けない
    const b4 = attachBrave(s, "p1", h, DRILL)
    assert(boardResistanceAgainst(s, "p1", h, { actorPid: "p2", sourceType: "spirit", sourceColors: ["white"], op: "destroy", scope: "targeted" }) !== null, "068-e3: ブレイヴ4つで【重装甲：白】あり")

    // 4つ目が分離したら白を受ける
    const errDet = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: b4.instanceId, hostInstanceId: h.instanceId })
    assert(errDet === null, `068-e3: 4つ目の分離操作が成立（err=${errDet}）`)
    assert(boardResistanceAgainst(s, "p1", h, { actorPid: "p2", sourceType: "spirit", sourceColors: ["white"], op: "destroy", scope: "targeted" }) === null, "068-e3: 4つ目が分離したら【重装甲：白】を失う")
}

console.log("=== 6. CB09-069 ドリルモジュール ===")
{
    // 単独：手札に戻す
    const s1 = game("069-alone")
    const h1 = putSpirit(s1, "p1", FOURZE_F, 1)
    attachBrave(s1, "p1", h1, DRILL)
    putSpirit(s1, "p2", VANILLA, 1)
    fireTrigger(s1, "p1", h1, "onAttack")
    assert(s1.players.p2.field.spirits.length === 0 && s1.players.p2.hand.includes(VANILLA), "069-e2: 単独では手札に戻す")

    // ロケットモジュール合体中：かわりにデッキの下に戻す（手札には戻らない）
    const s2 = game("069-rocket")
    const h2 = putSpirit(s2, "p1", FOURZE_F, 1)
    attachBrave(s2, "p1", h2, DRILL)
    attachBrave(s2, "p1", h2, ROCKET)
    putSpirit(s2, "p2", LINER, 1)
    const handBefore = s2.players.p2.hand.length
    fireTrigger(s2, "p1", h2, "onAttack")
    assert(s2.players.p2.field.spirits.length === 0, "069-e2: ロケット合体中で場から離れた")
    assert(s2.players.p2.hand.length === handBefore, "069-e2: ロケット合体中は手札に戻らない")
    assert(s2.players.p2.deck[s2.players.p2.deck.length - 1] === LINER, "069-e2: ロケット合体中はかわりにデッキの下に戻る")
}

console.log("=== 7. CB09-070 ロケットモジュール ===")
{
    // 単独：コスト6以下からブロックされない、コスト7からはブロックされる
    const s1 = game("070-alone")
    const h1 = putSpirit(s1, "p1", FOURZE_F, 1)
    attachBrave(s1, "p1", h1, ROCKET)
    const opp6 = putSpirit(s1, "p2", FOURZE_MAG, 1) // コスト6
    const opp7 = putSpirit(s1, "p2", LINER, 1) // コスト7
    assert(canBlock(s1, "p2", opp6, "p1", h1) !== null, "070-e2: 単独ではコスト6以下からブロックされない")
    assert(canBlock(s1, "p2", opp7, "p1", h1) === null, "070-e2: 単独ではコスト7からブロックされる")

    // ドリルモジュール合体中：コスト7からもブロックされない
    attachBrave(s1, "p1", h1, DRILL)
    assert(canBlock(s1, "p2", opp7, "p1", h1) !== null, "070-e3: ドリル合体中はコスト7からもブロックされない")
}

console.log("=== 8. CB09-X04 仮面ライダーフォーゼ コズミックステイツ ===")
{
    // e1 + e2(モード①): 《煌臨：白＆コスト7以上》→ 煌臨時デッキ下戻し
    const sK = game("X04-e1")
    enableSoulCore(sK, { zone: "reserve" })
    sK.phase = "attack"
    const base7 = putSpirit(sK, "p1", LINER, 2) // 白・コスト7
    sK.players.p1.hand.push(COSMIC)
    putSpirit(sK, "p2", VANILLA, 1)
    assert(handleAction(sK, "p1", { type: "attack", instanceId: base7.instanceId }) === null, "X04-e1: アタック宣言")
    assert(handleAction(sK, "p2", { type: "pass" }) === null, "X04-e1: 相手フラッシュパス")
    const errK = handleAction(sK, "p1", { type: "kourin", handIndex: sK.players.p1.hand.length - 1, targetInstanceId: base7.instanceId })
    assert(errK === null, `X04-e1: 白コスト7への煌臨が成立（err=${errK}）`)
    assert(sK.players.p1.field.spirits.some((sp) => sp.cardId === COSMIC), "X04-e1: コズミックステイツが場に出た")
    assert(sK.players.p2.field.spirits.length === 0, "X04-e2: 煌臨時モード①で相手スピリットをデッキ下に戻した")

    // e1動かない：コスト6へは煌臨できない
    const sKNo = game("X04-e1-no")
    enableSoulCore(sKNo, { zone: "reserve" })
    sKNo.phase = "attack"
    const base6 = putSpirit(sKNo, "p1", FOURZE_MAG, 2) // 白・コスト6
    sKNo.players.p1.hand.push(COSMIC)
    assert(handleAction(sKNo, "p1", { type: "attack", instanceId: base6.instanceId }) === null, "X04-e1-no: アタック宣言")
    assert(handleAction(sKNo, "p2", { type: "pass" }) === null, "X04-e1-no: 相手フラッシュパス")
    const errKNo = handleAction(sKNo, "p1", { type: "kourin", handIndex: sKNo.players.p1.hand.length - 1, targetInstanceId: base6.instanceId })
    assert(errKNo !== null, "X04-e1: コスト6へは煌臨できない")

    // e3: アタック時 モード②（このバトルの間スピリット/ネクサス耐性、マジックは受ける、バトル後失う）
    const sM = game("X04-e3-mode2", true)
    sM.phase = "attack"
    const c = putSpirit(sM, "p1", COSMIC, 1)
    putSpirit(sM, "p2", VANILLA, 1)
    assert(handleAction(sM, "p1", { type: "attack", instanceId: c.instanceId }) === null, "X04-e3: コズミックアタック宣言")
    assert(Boolean(sM.pendingChoice?.options && sM.pendingChoice.options.length === 2), "X04-e3: モード選択（2択）が出る")
    const mode2Opt = sM.pendingChoice?.options?.[1]
    assert(mode2Opt !== undefined, "X04-e3: モード②選択肢が存在する")
    const errM2 = handleAction(sM, "p1", { type: "resolveChoice", option: mode2Opt! })
    assert(errM2 === null, `X04-e3: モード②選択成立（err=${errM2}）`)
    refreshLevelAsOverrides(sM)
    assert(boardResistanceAgainst(sM, "p1", c, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, "X04-e3: モード②で相手スピリットの効果を受けない")
    assert(boardResistanceAgainst(sM, "p1", c, { actorPid: "p2", sourceType: "nexus", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null, "X04-e3: モード②で相手ネクサスの効果を受けない")
    assert(boardResistanceAgainst(sM, "p1", c, { actorPid: "p2", sourceType: "magic", sourceColors: ["white"], op: "destroy", scope: "targeted" }) === null, "X04-e3: モード②でも相手マジックの効果は受ける")
    // バトル終了後は効果を受ける（フラッシュパス→ライフ受けでバトル終了）
    assert(handleAction(sM, "p2", { type: "pass" }) === null, "X04-e3: 相手フラッシュパス")
    assert(handleAction(sM, "p1", { type: "pass" }) === null, "X04-e3: 自分フラッシュパス")
    assert(handleAction(sM, "p2", { type: "takeLife" }) === null, "X04-e3: ライフ受けでバトル終了")
    assert(boardResistanceAgainst(sM, "p1", c, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null, "X04-e3: バトルが終わったら相手スピリットの効果を受ける")

    // e4: 合体中Lv2以上アタック時 モジュール1つにつき白シンボル+1（合体数の変化に追随）
    const sSym = game("X04-e4")
    sSym.phase = "attack"
    const cSym = putSpirit(sSym, "p1", COSMIC, 3) // Lv2
    const m1 = attachBrave(sSym, "p1", cSym, LAUNCHER) // シンボル0のモジュール
    assert(handleAction(sSym, "p1", { type: "attack", instanceId: cSym.instanceId }) === null, "X04-e4: アタック宣言")
    refreshLevelAsOverrides(sSym)
    assert(instanceSymbolCount(cSym) === 2, `X04-e4: モジュール1つで白シンボル2（実測=${instanceSymbolCount(cSym)}）`)

    // バトル中にモジュールをもう1つ追加 → 白シンボル3に追随
    const m2 = attachBrave(sSym, "p1", cSym, RADAR)
    refreshLevelAsOverrides(sSym)
    assert(instanceSymbolCount(cSym) === 3, `X04-e4: モジュール2つで白シンボル3に追随（実測=${instanceSymbolCount(cSym)}）`)

    // 1つ分離 → 白シンボル2に戻る
    detachBraveFrom(sSym, "p1", cSym, m2)
    assert(instanceSymbolCount(cSym) === 2, `X04-e4: モジュール1つに戻ると白シンボル2に追随（実測=${instanceSymbolCount(cSym)}）`)
    void m1

    // 動かない：Lv1では増えない／モジュール外ブレイヴだけでは増えない
    const sSymNo = game("X04-e4-no")
    sSymNo.phase = "attack"
    const cLv1 = putSpirit(sSymNo, "p1", COSMIC, 1) // Lv1
    attachBrave(sSymNo, "p1", cLv1, LAUNCHER)
    assert(handleAction(sSymNo, "p1", { type: "attack", instanceId: cLv1.instanceId }) === null, "X04-e4-no: アタック宣言")
    refreshLevelAsOverrides(sSymNo)
    assert(instanceSymbolCount(cLv1) === 1, "X04-e4: Lv1ではシンボルが増えない")

    const sSymOther = game("X04-e4-other")
    sSymOther.phase = "attack"
    const cOther = putSpirit(sSymOther, "p1", COSMIC, 3) // Lv2
    attachBrave(sSymOther, "p1", cOther, KINTAROS) // 白シンボル1の非モジュールブレイヴ
    assert(handleAction(sSymOther, "p1", { type: "attack", instanceId: cOther.instanceId }) === null, "X04-e4-other: アタック宣言")
    refreshLevelAsOverrides(sSymOther)
    // コズミック本体1＋キンタロス印刷1＝2（X04-e4による追加は0）
    assert(instanceSymbolCount(cOther) === 2, `X04-e4: モジュール外ブレイヴでは追加シンボル0（実測=${instanceSymbolCount(cOther)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2256）")
