// smoke パート2406（転醒編 BS5253 u19：BS53-064 神珠プルーナ・カラシャ／BS53-072 リーフジャマー／BS53-073 ミストシールド。
// 部品 F5253-37・F5253-38・F5253-39。docs/design/BS5253_PLAN_basic.md・BS5253_PARTS.md・BS53_QA.md Q25711〜Q25714）
import {
    assert,
    createGame,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState } from "./helpers"
import { cardFamilies } from "../../shared/rules"

const C_064 = "BS53-064" // 神珠プルーナ・カラシャ（ブレイヴ／青／コスト4・神話/神装/起幻）
const C_072 = "BS53-072" // リーフジャマー（マジック／緑／コスト6・軽減緑×3）
const C_073 = "BS53-073" // ミストシールド（マジック／白／コスト4・軽減白×2）

const BRAHMA = "BS48-X08" // 創造の創界神ブラフマー（創界神ネクサス・インディーダ）
const KIGEN_TOSHIN = "BS53-060" // WBSレスラー シュリア（青・コスト5・軽減青×3・起幻＆闘神）
const KIGEN_ONLY = "BS52-049" // 異海人シュモッケン（青・コスト2・軽減青×2・起幻のみ）
const TOSHIN_ONLY = "BS03-076" // 爪剣のラザラス（青・コスト2・軽減青×1・闘神のみ）
const GREEN_SP = "BS01-053" // リーヴォルフ（緑・コスト2・緑シンボル1）
const FLASH_BUFF = "BS01-132" // ストームドロー（緑・フラッシュ：スピリット1体BP+3000）
const FLASH_DRAW = "BS01-135" // パワーオーラ（緑・フラッシュ：1ドロー＋BP+1000）
const HAND_IMMUNE_NX = "BS28-071" // Lv1-2 自分の手札は相手の効果を受けない
const REACTIVE_BARRIER = "BS38-073" // リアクティブバリア（白・コスト4・手札破棄でライフ減少を1に抑える）
const NO_HAND_DISCARD = "BS15-052" // 天蒼元帥チョウハッカイ（効果で手札破棄不可）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C_064).name === "神珠プルーナ・カラシャ" && getCard(C_064).type === "brave", "BS53-064は神珠プルーナ・カラシャ")
    assert(getCard(C_072).name === "リーフジャマー" && getCard(C_072).type === "magic" && getCard(C_072).cost === 6, "BS53-072はリーフジャマー")
    assert(getCard(C_073).name === "ミストシールド" && getCard(C_073).type === "magic" && getCard(C_073).cost === 4, "BS53-073はミストシールド")
    assert(getCard(BRAHMA).family.includes("インディーダ"), "BS48-X08はインディーダ")
    assert(getCard(KIGEN_TOSHIN).family.includes("起幻") && getCard(KIGEN_TOSHIN).family.includes("闘神") && getCard(KIGEN_TOSHIN).cost === 5, "BS53-060は起幻＆闘神・コスト5")
    assert(getCard(KIGEN_ONLY).family.includes("起幻") && !getCard(KIGEN_ONLY).family.includes("闘神"), "BS52-049は起幻のみ")
    assert(getCard(TOSHIN_ONLY).family.includes("闘神") && !getCard(TOSHIN_ONLY).family.includes("起幻"), "BS03-076は闘神のみ")
    assert(getCard(REACTIVE_BARRIER).name === "リアクティブバリア" && getCard(REACTIVE_BARRIER).type === "magic", "BS38-073はリアクティブバリア")
    assert(getCard(NO_HAND_DISCARD).name === "天蒼元帥チョウハッカイ", "BS15-052は天蒼元帥チョウハッカイ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function combineBraveOn(s: GameState, pid: "p1" | "p2", braveCardId: string, hostId: string): void {
    const hand = s.players[pid].hand
    hand.push(braveCardId)
    const err = handleAction(s, pid, { type: "summon", handIndex: hand.length - 1, braveTargetInstanceId: hostId })
    assert(err === null, `ブレイヴ合体召喚に成功（err=${err}）`)
}

console.log("=== 1. F5253-37: BS53-064 神珠プルーナ・カラシャ（ネクサス合体中【神域】系統AND軽減＋スピリット合体中アタック時） ===")
{
    // 1a. ネクサス合体中【神域】：起幻＆闘神のスピリット召喚で青軽減3つを満たす（5→2）
    const s = game("064-nexus-domain-ok")
    const gw = putOnField(s, "p1", BRAHMA, 3)
    combineBraveOn(s, "p1", C_064, gw.instanceId)
    const costMatch = effectiveCost(s, "p1", getCard(KIGEN_TOSHIN))
    assert(costMatch === 2, `起幻＆闘神のスピリットBS53-060(コスト5/青軽減3)が青3軽減でコスト2になる（実際=${costMatch}）`)

    // 実際に召喚して支払いが2コスト＋維持1＝計3コア減ることを確かめる
    s.players.p1.reserve = 5
    s.players.p1.trashCores = 0
    s.players.p1.hand = [KIGEN_TOSHIN]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `実際に2コストで召喚できる（err=${err}）`)
    assert(s.players.p1.reserve === 2 && s.players.p1.trashCores === 2, `リザーブ5→2、トラッシュ2（reserve=${s.players.p1.reserve}, trash=${s.players.p1.trashCores}）`)

    // 1b. 動かない：片方だけの系統（起幻のみ／闘神のみ）では軽減しない
    const sOnly = game("064-nexus-domain-one-family")
    const gw2 = putOnField(sOnly, "p1", BRAHMA, 3)
    combineBraveOn(sOnly, "p1", C_064, gw2.instanceId)
    const costKigen = effectiveCost(sOnly, "p1", getCard(KIGEN_ONLY))
    const costToshin = effectiveCost(sOnly, "p1", getCard(TOSHIN_ONLY))
    assert(costKigen === 2, `起幻のみのBS52-049(コスト2/青軽減2)は軽減されない（実際=${costKigen}）`)
    assert(costToshin === 2, `闘神のみのBS03-076(コスト2/青軽減1)は軽減されない（実際=${costToshin}）`)

    // 1c. 動かない：スピリット合体中・ブレイヴ単体では【神域】は効かない
    const sSp = game("064-spirit-combined-no-domain")
    const host = putOnField(sSp, "p1", KIGEN_TOSHIN, 1) // 青シンボル1つあり
    combineBraveOn(sSp, "p1", C_064, host.instanceId)
    const costWhenSpiritCombined = effectiveCost(sSp, "p1", getCard(KIGEN_TOSHIN))
    assert(costWhenSpiritCombined === 4, `スピリット合体中は【神域】が効かず、ホストの青1シンボル軽減のみでコスト4（実際=${costWhenSpiritCombined}）`)

    const sSolo = game("064-solo-brave-no-domain")
    putOnField(sSolo, "p1", C_064, 1) // 単体（シンボル0）
    const costSolo = effectiveCost(sSolo, "p1", getCard(KIGEN_TOSHIN))
    assert(costSolo === 5, `ブレイヴ単体では【神域】が効かずコスト5のまま（実際=${costSolo}）`)

    // 1d. e1 発火：【スピリット合体中】『このスピリットのアタック時』2ドロー後1破棄
    sSp.players.p1.hand = [VANILLA]
    sSp.players.p1.trashCards = []
    assert(handleAction(sSp, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sSp, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットでアタック")
    assert(sSp.players.p1.hand.length === 2, `手札1→+2-1=2枚（実際=${sSp.players.p1.hand.length}）`)
    assert(sSp.players.p1.trashCards.length === 1, `トラッシュに1枚破棄された（実際=${sSp.players.p1.trashCards.length}）`)
}

console.log("=== 2. F5253-38: BS53-072 リーフジャマー（手札からコスト支払い破棄でマジック無効・Q25711〜Q25714・フラッシュ疲労） ===")
{
    // 2a. 動く・対話あり（Q25711 対象確認・Q25712 無効化カードはトラッシュへ・リザーブだけで足りれば選ばせない）
    const s = game("072-negate-interactive", true)
    const atk = putOnField(s, "p1", GREEN_SP, 1) // 緑シンボル1、コア1（余剰なし）
    putOnField(s, "p1", GREEN_SP, 1) // 緑シンボル2つ目 → BS53-072(コスト6/緑軽減3)の実効コストは4
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 4 // リザーブ4だけで足り、フィールド余剰コア・ソウルコアなし → 支払い待ちを挟まない
    s.players.p1.soulCore = null
    s.players.p1.hand = [C_072]
    s.players.p2.hand = [FLASH_BUFF]
    const bpBefore = effectiveBp(s, "p2", oppSp)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1がアタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppSp.instanceId }) === null, "p2がフラッシュマジックを対象指定して使用")
    assert(s.pendingChoice !== null && s.pendingChoice.magicNegate !== undefined, "対話ありで無効化確認が出る")
    assert(s.pendingChoice!.pid === "p1", "確認相手はp1")
    assert(s.pendingChoice!.magicNegate!.targetInstanceId === oppSp.instanceId, "Q25711: 相手マジックの対象が確定した状態で確認が出る")

    assert(handleAction(s, "p1", { type: "resolveChoice", option: "無効にする" }) === null, "p1が無効にするを選択")
    assert(s.pendingChoice === null, "リザーブだけで足りるので支払い待ちを挟まず解消")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(C_072), "BS53-072が手札からトラッシュへ破棄された")
    assert(s.players.p1.trashCores === 4, `実効コスト4（6-緑2）を支払った（trashCores=${s.players.p1.trashCores}）`)
    assert(effectiveBp(s, "p2", oppSp) === bpBefore, "相手マジックのBP+3000効果が無効になった")
    assert(s.players.p2.hand.length === 0 && s.players.p2.trashCards.includes(FLASH_BUFF), "Q25712: 無効にされたカードは手札に戻らずトラッシュに置かれる")

    // 2a-pay. 動く・対話あり：リザーブが足りず、フィールドの2体のどちらのコアで払うかを選んで無効にできる（COST_MODEL）
    const sPay = game("072-negate-cost-pay-pick", true)
    const sp1 = putOnField(sPay, "p1", GREEN_SP, 2) // 緑シンボル1、コア2
    const sp2 = putOnField(sPay, "p1", GREEN_SP, 2) // 緑シンボル2、コア2
    const oppSpPay = putOnField(sPay, "p2", VANILLA, 1)
    sPay.players.p1.reserve = 3 // リザーブ3ではコスト4に不足 → フィールドから1コア選ぶ
    sPay.players.p1.soulCore = null
    sPay.players.p1.hand = [C_072]
    sPay.players.p2.hand = [FLASH_BUFF]
    const bpBeforePay = effectiveBp(sPay, "p2", oppSpPay)

    assert(handleAction(sPay, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sPay, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "p1がアタック")
    assert(handleAction(sPay, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppSpPay.instanceId }) === null, "p2がフラッシュマジック使用")
    assert(sPay.pendingChoice?.magicNegate !== undefined, "無効化確認が出る")
    assert(handleAction(sPay, "p1", { type: "resolveChoice", option: "無効にする" }) === null, "無効にするを選択")
    assert(sPay.pendingChoice?.effectCostPay !== undefined && sPay.pendingChoice.effectCostPay.need === 4, "リザーブ不足のためコスト4の支払い待ち（effectCostPay）が出る")
    assert(sPay.players.p1.hand.includes(C_072), "支払い前はBS53-072がまだ手札にある")
    assert(handleAction(sPay, "p1", { type: "resolveChoice", option: "支払う", paySources: [{ instanceId: sp2.instanceId, count: 1 }] }) === null, "2体目のsp2のコア1個＋リザーブ3個で支払う")
    assert(sPay.pendingChoice === null, "支払い完了で選択待ち解消")
    assert(sp2.cores === 1 && sp1.cores === 2, `選んだsp2だけコアが減る（sp1=${sp1.cores}, sp2=${sp2.cores}）`)
    assert(sPay.players.p1.reserve === 0 && sPay.players.p1.trashCores === 4, `リザーブ0・トラッシュ4（reserve=${sPay.players.p1.reserve}, trash=${sPay.players.p1.trashCores}）`)
    assert(sPay.players.p1.hand.length === 0 && sPay.players.p1.trashCards.includes(C_072), "支払い後にBS53-072が手札からトラッシュへ破棄された")
    assert(effectiveBp(sPay, "p2", oppSpPay) === bpBeforePay, "相手マジックのBP+3000効果が無効になった")
    assert(sPay.players.p2.trashCards.includes(FLASH_BUFF), "相手マジックはトラッシュに置かれる")

    // 2a-cancel. 動かない・対話あり：支払いの途中でやめたら、無効にならず相手のマジックがそのまま解決する
    const sCancel = game("072-negate-cost-pay-cancel", true)
    const cSp1 = putOnField(sCancel, "p1", GREEN_SP, 2)
    const cSp2 = putOnField(sCancel, "p1", GREEN_SP, 2)
    const oppSpC = putOnField(sCancel, "p2", VANILLA, 1)
    sCancel.players.p1.reserve = 3
    sCancel.players.p1.soulCore = null
    sCancel.players.p1.hand = [C_072]
    sCancel.players.p2.hand = [FLASH_BUFF]
    const bpBeforeC = effectiveBp(sCancel, "p2", oppSpC)

    assert(handleAction(sCancel, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sCancel, "p1", { type: "attack", instanceId: cSp1.instanceId }) === null, "p1がアタック")
    assert(handleAction(sCancel, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppSpC.instanceId }) === null, "p2がフラッシュマジック使用")
    assert(handleAction(sCancel, "p1", { type: "resolveChoice", option: "無効にする" }) === null, "無効にするを選択")
    assert(sCancel.pendingChoice?.effectCostPay !== undefined, "支払い待ち（effectCostPay）が出る")
    assert(handleAction(sCancel, "p1", { type: "resolveChoice" }) === null, "支払い待ちでやめる（無効にしない）")
    assert(sCancel.pendingChoice === null, "選択待ちが解消")
    assert(sCancel.players.p1.hand.includes(C_072) && !sCancel.players.p1.trashCards.includes(C_072), "やめたのでBS53-072は手札に残る")
    assert(sCancel.players.p1.reserve === 3 && cSp1.cores === 2 && cSp2.cores === 2 && sCancel.players.p1.trashCores === 0, "コアは1個も減っていない")
    assert(effectiveBp(sCancel, "p2", oppSpC) === bpBeforeC + 3000, "無効にならず相手マジックのBP+3000がそのまま解決した")

    // 2b. 対話で断ると相手マジックはそのまま発揮
    const sDec = game("072-negate-decline", true)
    const atkD = putOnField(sDec, "p1", GREEN_SP, 1)
    const oppSpD = putOnField(sDec, "p2", VANILLA, 1)
    sDec.players.p1.hand = [C_072]
    sDec.players.p2.hand = [FLASH_BUFF]
    const bpBeforeD = effectiveBp(sDec, "p2", oppSpD)
    assert(handleAction(sDec, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sDec, "p1", { type: "attack", instanceId: atkD.instanceId }) === null, "p1がアタック")
    assert(handleAction(sDec, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppSpD.instanceId }) === null, "p2がマジック使用")
    assert(sDec.pendingChoice?.magicNegate !== undefined, "確認が出る")
    assert(handleAction(sDec, "p1", { type: "resolveChoice" }) === null, "断る（スキップ）")
    assert(sDec.players.p1.hand.includes(C_072), "断ったのでBS53-072は手札に残る")
    assert(effectiveBp(sDec, "p2", oppSpD) === bpBeforeD + 3000, "断ったので相手マジックが発揮された")

    // 2c. 動かない：相手のアタックステップでは使えない
    const sOppTurn = game("072-opp-attack-step", true)
    sOppTurn.turnPlayer = "p2"
    sOppTurn.phase = "attack"
    const p2Atk = putOnField(sOppTurn, "p2", VANILLA, 1)
    sOppTurn.players.p1.hand = [C_072]
    sOppTurn.players.p2.hand = [FLASH_DRAW]
    assert(handleAction(sOppTurn, "p2", { type: "attack", instanceId: p2Atk.instanceId }) === null, "p2がアタック")
    // フラッシュ優先権をp1がパスしてp2へ
    assert(handleAction(sOppTurn, "p1", { type: "pass" }) === null, "p1がフラッシュパス")
    const p2HandBefore = sOppTurn.players.p2.hand.length
    assert(handleAction(sOppTurn, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手アタックステップにp2がマジック使用")
    assert(sOppTurn.pendingChoice === null, "相手のアタックステップではBS53-072の確認が出ない")
    assert(sOppTurn.players.p1.hand.includes(C_072), "BS53-072は手札のまま")
    assert(sOppTurn.players.p2.hand.length === p2HandBefore, "相手マジックの1ドローがそのまま発揮された")

    // 2d. 動かない：コア不足／手札破棄禁止（BS15-052 チョウハッカイ）
    const sNoCore = game("072-no-cores", true)
    const atkNC = putOnField(sNoCore, "p1", VANILLA, 1)
    sNoCore.players.p1.reserve = 2 // コスト6に対して不足（フィールド含めて3しかない）
    sNoCore.players.p1.hand = [C_072]
    sNoCore.players.p2.hand = [FLASH_DRAW]
    assert(handleAction(sNoCore, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sNoCore, "p1", { type: "attack", instanceId: atkNC.instanceId }) === null, "アタック")
    assert(handleAction(sNoCore, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2がマジック使用")
    assert(sNoCore.pendingChoice === null && sNoCore.players.p1.hand.includes(C_072), "コア不足で無効化できない")

    const sNoDiscard = game("072-no-hand-discard", true)
    const atkND = putOnField(sNoDiscard, "p1", GREEN_SP, 1)
    putOnField(sNoDiscard, "p2", NO_HAND_DISCARD, 1) // 効果で手札を破棄できない
    sNoDiscard.players.p1.hand = [C_072]
    sNoDiscard.players.p2.hand = [FLASH_DRAW]
    assert(handleAction(sNoDiscard, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sNoDiscard, "p1", { type: "attack", instanceId: atkND.instanceId }) === null, "アタック")
    assert(handleAction(sNoDiscard, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2がマジック使用")
    assert(sNoDiscard.pendingChoice === null && sNoDiscard.players.p1.hand.includes(C_072), "手札破棄禁止（チョウハッカイ）があると無効化できない")

    // 2e. Q25713：相手の手札が相手効果を受けない状態（BS28-071）でも無効にできる
    const sImm = game("072-q25713-hand-immune", false)
    const atkI = putOnField(sImm, "p1", GREEN_SP, 1)
    putOnField(sImm, "p2", HAND_IMMUNE_NX, 1) // p2の手札は相手効果を受けない
    sImm.players.p1.hand = [C_072]
    sImm.players.p2.hand = [FLASH_DRAW]
    assert(handleAction(sImm, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sImm, "p1", { type: "attack", instanceId: atkI.instanceId }) === null, "アタック")
    assert(handleAction(sImm, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "手札耐性ありのp2がマジック使用")
    assert(sImm.players.p1.trashCards.includes(C_072), "Q25713: 相手の手札耐性があってもBS53-072で無効化できる")
    assert(sImm.players.p2.hand.length === 0, "相手マジックのドローが無効になった")

    // 2f. Q25714：BS38-073 リアクティブバリア（手札破棄で発揮するマジック効果）も無効にできる
    const sRB = game("072-q25714-reactive-barrier", false)
    const atkRB = putOnField(sRB, "p1", GREEN_SP, 1)
    sRB.players.p1.hand = [C_072]
    sRB.players.p2.hand = [REACTIVE_BARRIER]
    sRB.phase = "attack"
    sRB.turnPlayer = "p1"
    const lifeBeforeRB = sRB.players.p2.life
    resolveAction(sRB, "p1", atkRB, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(sRB.players.p1.trashCards.includes(C_072), "Q25714: BS53-072を破棄してリアクティブバリアを無効化した")
    assert(sRB.players.p2.trashCards.includes(REACTIVE_BARRIER), "リアクティブバリアはトラッシュに置かれた")
    assert(sRB.players.p2.life === lifeBeforeRB - 2, `リアクティブバリアが無効になりライフが2減った（${lifeBeforeRB}→${sRB.players.p2.life}）`)

    // 2g. e2 発火：フラッシュ効果で相手スピリット1体を疲労させる
    const sFl = game("072-flash-exhaust", false)
    const p1Atk = putOnField(sFl, "p1", VANILLA, 1)
    const p2Target = putOnField(sFl, "p2", VANILLA, 1)
    sFl.players.p1.hand = [C_072]
    assert(handleAction(sFl, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sFl, "p1", { type: "attack", instanceId: p1Atk.instanceId }) === null, "アタック")
    assert(handleAction(sFl, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sFl, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: p2Target.instanceId }) === null, "BS53-072フラッシュ使用")
    assert(p2Target.isRested === true, "相手スピリットが疲労した")
}

console.log("=== 3. F5253-39: BS53-073 ミストシールド（起幻・手札耐性・重複なし相手2体指定でアタック/効果からライフが減らない） ===")
{
    // 3a. e1 発火：手札でも系統「起幻」を持つ
    const sFam = game("073-family-kigen")
    sFam.players.p1.hand = [C_073]
    assert(cardFamilies(sFam, "p1", getCard(C_073)).includes("起幻"), "BS53-073は手札でも系統「起幻」を持つ")

    // 3b. e2 発火：手札にある間は相手の効果を受けない（相手の手札破棄効果で破棄されない）
    const sHandImm = game("073-hand-immunity")
    sHandImm.players.p1.hand = [C_073]
    resolveAction(sHandImm, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(sHandImm.players.p1.hand.includes(C_073) && !sHandImm.players.p1.trashCards.includes(C_073), "相手の手札破棄効果を受けず手札に残る")

    // 3c. e3 動く・対話あり・重複なし2体指定：指定した2体のアタック・効果でライフが減らず、指定外の3体目では減る
    const s = game("073-two-targets-interactive", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const spA = putOnField(s, "p2", VANILLA, 1)
    const spB = putOnField(s, "p2", VANILLA, 1)
    const spC = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C_073]

    // spA がアタック → フラッシュで p1 が BS53-073 を使用
    assert(handleAction(s, "p2", { type: "attack", instanceId: spA.instanceId }) === null, "相手spAがアタック")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p1がBS53-073をフラッシュ使用")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1体目の対象選択が出る")
    assert(s.pendingChoice!.candidates.length === 3, "1体目の候補は3体すべて")

    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: spA.instanceId }) === null, "1体目にspAを選択")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2体目の対象選択が出る")
    assert(!s.pendingChoice!.candidates.includes(spA.instanceId) && s.pendingChoice!.candidates.length === 2, "重複なし：1体目に選んだspAは2体目の候補から外れている")

    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: spB.instanceId }) === null, "2体目にspBを選択")
    assert(s.pendingChoice === null, "2体選び終えて選択待ち解消")

    // spA のアタック：ライフは減らない
    const life0 = s.players.p1.life
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === life0, `指定したspAのアタックでライフが減らない（${life0}→${s.players.p1.life}）`)

    // spA の効果（lifeCrush）：ライフは減らない
    resolveAction(s, "p2", spA, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.life === life0, `指定したspAの効果でもライフが減らない（${life0}→${s.players.p1.life}）`)

    // spB のアタック：ライフは減らない
    assert(handleAction(s, "p2", { type: "attack", instanceId: spB.instanceId }) === null, "相手spBがアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === life0, `指定したspBのアタックでライフが減らない（${life0}→${s.players.p1.life}）`)

    // 指定していない spC のアタック：ライフが減る
    assert(handleAction(s, "p2", { type: "attack", instanceId: spC.instanceId }) === null, "指定外のspCがアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === life0 - 1, `指定していないspCのアタックではライフが減る（${life0}→${s.players.p1.life}）`)

    // 3d. 動く：相手スピリットが1体だけのときはその1体が指定される（CONFIRMED_RULES 327行）
    const sOne = game("073-one-target", true)
    sOne.turnPlayer = "p2"
    sOne.phase = "attack"
    const onlySp = putOnField(sOne, "p2", VANILLA, 1)
    sOne.players.p1.hand = [C_073]
    assert(handleAction(sOne, "p2", { type: "attack", instanceId: onlySp.instanceId }) === null, "相手1体がアタック")
    assert(handleAction(sOne, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS53-073を使用")
    assert(sOne.pendingChoice === null, "候補が1体だけなので確認せずその1体が指定される")
    const lifeOne = sOne.players.p1.life
    assert(handleAction(sOne, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sOne, "p1", { type: "pass" }) === null, "p1パス")
    takeLifeAndResolve(sOne, "p1")
    assert(sOne.players.p1.life === lifeOne, "1体だけ指定されたスピリットのアタックでライフが減らない")
}

console.log("すべてのチェックに合格しました 🎉（part2406）")
