// smoke パート1982（CB02 u03：018・019・025・034・036・043・044・046・051・052。FC2-4・5a・6a・6b・6c・7・8a・8b）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { boardResistanceAgainst, effectiveBp } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonDenial } from "../../shared/rules/summonGate"

const C018 = "CB02-018" // ヴァンデモン（紫・スピリット・コスト7・完全体）
const C019 = "CB02-019" // ヴェノムヴァンデモン（紫・スピリット・コスト10・究極体）
const C025 = "CB02-025" // ジュレイモン（緑・スピリット・コスト6・完全体）
const C034 = "CB02-034" // もんざえモン（白・スピリット・コスト7・完全体）
const C036 = "CB02-036" // メタルエテモン（白・黄・スピリット・コスト8・究極体）
const C043 = "CB02-043" // ピエモン（黄・紫・スピリット・コスト8・究極体）
const C044 = "CB02-044" // オタマモン（青・スピリット・コスト3・成長期）
const C046 = "CB02-046" // ゲコモン（青・スピリット・コスト4・成熟期）
const C051 = "CB02-051" // トノサマゲコモン（青・スピリット・コスト8・完全体）
const C052 = "CB02-052" // メタルシードラモン（青・白・スピリット・コスト8・究極体）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MAGIC = "BS01-118" // フレイムテンペスト（赤・マジック）
const ARMOR_P = "BS42-037" // 槍機士フンディング（白・コスト1・Lv1-2【重装甲：紫】）
const NEXUS = "BS01-101" // 燃えさかる戦場（赤・ネクサス）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・コスト5・BP+3000）
const ACCEL = "BS38-RV012" // キグナ・スワンMk-II（フラッシュ【アクセル：コスト2(1)】）
const ON_SUMMON = "CB02-001" // アグモン（召喚時デッキ上2枚オープン）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C018).name === "ヴァンデモン" && getCard(C018).type === "spirit", "C018はヴァンデモン")
    assert(getCard(C019).name === "ヴェノムヴァンデモン" && getCard(C019).type === "spirit", "C019はヴェノムヴァンデモン")
    assert(getCard(C025).name === "ジュレイモン" && getCard(C025).type === "spirit", "C025はジュレイモン")
    assert(getCard(C034).name === "もんざえモン" && getCard(C034).type === "spirit", "C034はもんざえモン")
    assert(getCard(C036).name === "メタルエテモン" && getCard(C036).type === "spirit", "C036はメタルエテモン")
    assert(getCard(C043).name === "ピエモン" && getCard(C043).type === "spirit", "C043はピエモン")
    assert(getCard(C044).name === "オタマモン" && getCard(C044).type === "spirit", "C044はオタマモン")
    assert(getCard(C046).name === "ゲコモン" && getCard(C046).type === "spirit", "C046はゲコモン")
    assert(getCard(C051).name === "トノサマゲコモン" && getCard(C051).type === "spirit", "C051はトノサマゲコモン")
    assert(getCard(C052).name === "メタルシードラモン" && getCard(C052).type === "spirit", "C052はメタルシードラモン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(MAGIC).type === "magic", "MAGICはマジック")
    assert(getCard(ARMOR_P).name === "槍機士フンディング", "ARMOR_Pは槍機士フンディング")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(BRAVE).type === "brave" && getCard(BRAVE).cost === 5, "BRAVEはコスト5ブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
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

function closeFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. FC2-4 / CB02-018：完全体アタックで blockCost spiritCoreToTrash（対話選択＋ネクサス不可＋重装甲不可） ===")
{
    // 動く：対話で2体のうち選んだスピリットからコア1個をトラッシュに置いてブロックできる
    const s = game("018-block-ok", true)
    const vande = put(s, "p1", C018, 1) // Lv1（e2は発火しない）
    const b1 = put(s, "p2", VANILLA, 2)
    const b2 = put(s, "p2", VANILLA, 2)
    s.players.p2.trashCores = 0
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: vande.instanceId })
    closeFlash(s)
    const err = handleAction(s, "p2", { type: "block", instanceId: b1.instanceId })
    assert(err === null, `ブロック宣言が通る (err=${String(err)}, phase=${s.phase})`)
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.blockExhaustPick?.spiritCoreMoveTollIndex === 0, "対話で支払い元スピリット選択待ちが立つ")
    const errPick = handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    assert(errPick === null, "b2を選んで再開できる")
    assert(b2.cores === 1 && s.players.p2.trashCores === 1, "b2のコア1個がトラッシュへ移った")
    assert(s.battle?.blockerInstanceId === b1.instanceId, "ブロックが成立した")

    // 動かない：ネクサスにコアがあっても、ブロッカー自身が維持コア1個のみならブロック不可
    const sNo = game("018-block-nexus-no")
    const vande2 = put(sNo, "p1", C018, 1)
    const bOnly = put(sNo, "p2", VANILLA, 1)
    sNo.players.p2.field.nexuses.push(createInstance(NEXUS, sNo.turn, 3))
    handleAction(sNo, "p1", { type: "nextPhase" })
    handleAction(sNo, "p1", { type: "attack", instanceId: vande2.instanceId })
    closeFlash(sNo)
    const errNo = handleAction(sNo, "p2", { type: "block", instanceId: bOnly.instanceId })
    assert(errNo !== null, "ネクサスのコアでは払えずブロック不可")

    // Q12918：全員が【重装甲：紫】ならブロック不可／Q12917：別の耐性なしから払えばブロック可
    const sArmor = game("018-q12918-armor")
    const vandeA = put(sArmor, "p1", C018, 1)
    const arm1 = put(sArmor, "p2", ARMOR_P, 3)
    handleAction(sArmor, "p1", { type: "nextPhase" })
    handleAction(sArmor, "p1", { type: "attack", instanceId: vandeA.instanceId })
    closeFlash(sArmor)
    assert(handleAction(sArmor, "p2", { type: "block", instanceId: arm1.instanceId }) !== null, "Q12918：全員が重装甲：紫ならブロック不可")

    const sArmorOk = game("018-q12917-armor-ok")
    const vandeB = put(sArmorOk, "p1", C018, 1)
    const armBlk = put(sArmorOk, "p2", ARMOR_P, 1)
    const payer = put(sArmorOk, "p2", VANILLA, 2)
    handleAction(sArmorOk, "p1", { type: "nextPhase" })
    handleAction(sArmorOk, "p1", { type: "attack", instanceId: vandeB.instanceId })
    closeFlash(sArmorOk)
    assert(handleAction(sArmorOk, "p2", { type: "block", instanceId: armBlk.instanceId }) === null, "Q12917：耐性なし別スピリットから払えば重装甲持ちでブロック可")
    assert(payer.cores === 1, "耐性なしスピリットから1個トラッシュへ移った")

    // 【激突】と重なったら、支払いが要るのでブロックは任意（支払いが無ければライフで受けられない）
    const clash = { id: "ZTEST1982-CLASH-e9", kind: "keyword" as const, keyword: "clash" as const, levels: [1, 2, 3] }
    CARD_DB.set("ZTEST1982-CLASH-TOLL", { ...getCard(C018), cardId: "ZTEST1982-CLASH-TOLL", effects: [...getCard(C018).effects, clash] })
    CARD_DB.set("ZTEST1982-CLASH", { ...getCard(C018), cardId: "ZTEST1982-CLASH", effects: [clash] })
    for (const [id, free] of [["ZTEST1982-CLASH-TOLL", true], ["ZTEST1982-CLASH", false]] as const) {
        const sClash = game(id)
        const atk = put(sClash, "p1", id, 1)
        put(sClash, "p2", VANILLA, 2)
        handleAction(sClash, "p1", { type: "nextPhase" })
        handleAction(sClash, "p1", { type: "attack", instanceId: atk.instanceId })
        closeFlash(sClash)
        assert((handleAction(sClash, "p2", { type: "takeLife" }) === null) === free, `【激突】＋ブロックの支払い${free ? "あり：ライフで受けられる" : "なし：必ずブロック"}`)
    }

    // CB02-018-e2：Lv2アタック時、相手手札がマジックならランダム破棄→ライフ1点リザーブへ
    const s2 = game("018-e2-magic")
    const vandeLv2 = put(s2, "p1", C018, 3) // Lv2
    s2.players.p2.hand = [MAGIC]
    const lifeBefore = s2.players.p2.life
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: vandeLv2.instanceId })
    assert(s2.players.p2.hand.length === 0 && s2.players.p2.trashCards.includes(MAGIC), "マジックが破棄された")
    assert(s2.players.p2.life === lifeBefore - 1, "マジック破棄で相手ライフが1減った")

    // CB02-018-e2 動かない：破棄したのがスピリットならライフは減らない
    const s2b = game("018-e2-spirit")
    const vandeLv2b = put(s2b, "p1", C018, 3)
    s2b.players.p2.hand = [VANILLA]
    const lifeBeforeB = s2b.players.p2.life
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: vandeLv2b.instanceId })
    assert(s2b.players.p2.hand.length === 0, "スピリットが破棄された")
    assert(s2b.players.p2.life === lifeBeforeB, "スピリット破棄ではライフは減らない")
}

console.log("=== 2. FC2-4 / CB02-019：手札から煌臨→煌臨時コア3個トラッシュ→Lv2紫アタックでブロックコスト ===")
{
    const s = game("019-kourin")
    const base = put(s, "p1", C018, 2) // 紫・完全体（コア2＝煌臨後Lv2）
    const oppSp = put(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C019]
    s.players.p2.trashCores = 0
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const errK = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(errK === null, `紫＆完全体に手札から煌臨できる (err=${String(errK)}, soul=${JSON.stringify(s.players.p1.soulCore)}, prio=${s.priorityPlayer})`)
    assert(base.cardId === C019, "ヴェノムヴァンデモンに煌臨した")
    assert(s.players.p2.trashCores === 3, "煌臨時効果で相手スピリットのコア3個をトラッシュに置いた")
    assert(oppSp.cores === 0, "相手スピリットが消滅した")

    // Lv2紫アタックでブロックコスト（Lv1では不発）
    const sLv1 = game("019-lv1")
    const venom1 = put(sLv1, "p1", C019, 1) // Lv1
    const blocker1 = put(sLv1, "p2", VANILLA, 1)
    handleAction(sLv1, "p1", { type: "nextPhase" })
    handleAction(sLv1, "p1", { type: "attack", instanceId: venom1.instanceId })
    closeFlash(sLv1)
    assert(handleAction(sLv1, "p2", { type: "block", instanceId: blocker1.instanceId }) === null, "Lv1ではブロックコストがかからない")

    const sLv2 = game("019-lv2")
    const venom2 = put(sLv2, "p1", C019, 2) // Lv2
    const blocker2 = put(sLv2, "p2", VANILLA, 1)
    handleAction(sLv2, "p1", { type: "nextPhase" })
    handleAction(sLv2, "p1", { type: "attack", instanceId: venom2.instanceId })
    closeFlash(sLv2)
    assert(handleAction(sLv2, "p2", { type: "block", instanceId: blocker2.instanceId }) !== null, "Lv2紫アタック時はコア不足でブロック不可")
}

console.log("=== 3. FC2-5a / CB02-025：アタック時3体疲労＋破壊時両陣営1体疲労（対話で自分/相手を選択） ===")
{
    // e1：アタック時3体疲労
    const sAtk = game("025-e1")
    const jurei = put(sAtk, "p1", C025, 1) // Lv1
    const o1 = put(sAtk, "p2", VANILLA, 1)
    const o2 = put(sAtk, "p2", VANILLA, 1)
    const o3 = put(sAtk, "p2", VANILLA, 1)
    const o4 = put(sAtk, "p2", VANILLA, 1)
    handleAction(sAtk, "p1", { type: "nextPhase" })
    handleAction(sAtk, "p1", { type: "attack", instanceId: jurei.instanceId })
    const restedCount = [o1, o2, o3, o4].filter((o) => o.isRested).length
    assert(restedCount === 3, `相手スピリット3体が疲労した（実際:${restedCount}）`)

    // e2 対話あり：自分・相手の両方が候補に出て、自分のスピリットを選んで疲労させて同じ状態で残る（Q12930）
    const sOwn = game("025-e2-own", true)
    const jOwn = put(sOwn, "p1", C025, 3) // Lv2
    const ally = put(sOwn, "p1", VANILLA, 1)
    const enemy = put(sOwn, "p2", VANILLA, 1)
    destroySpirit(sOwn, "p1", jOwn.instanceId)
    assert(sOwn.pendingChoice?.pid === "p1" && sOwn.pendingChoice.kind === "option" && sOwn.pendingChoice.confirm === true, "復活の任意確認が立つ")
    handleAction(sOwn, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(sOwn.pendingChoice?.pid === "p1" && sOwn.pendingChoice.kind === "target", "疲労対象の選択待ちが立つ")
    assert(sOwn.pendingChoice!.candidates.includes(ally.instanceId) && sOwn.pendingChoice!.candidates.includes(enemy.instanceId), "自分・相手の両方が候補に入る")
    assert(!sOwn.pendingChoice!.candidates.includes(jOwn.instanceId), "自身は候補に入らない")
    handleAction(sOwn, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(ally.isRested && !enemy.isRested, "選んだ自分のスピリットが疲労した")
    assert(sOwn.players.p1.field.spirits.some((sp) => sp.instanceId === jOwn.instanceId) && !jOwn.isRested, "ジュレイモンが回復状態のまま残った")

    // e2 相手スピリットを選んで疲労させて残る
    const sOpp = game("025-e2-opp")
    const jOpp = put(sOpp, "p1", C025, 3) // Lv2
    jOpp.isRested = true
    const enemy2 = put(sOpp, "p2", VANILLA, 1)
    destroySpirit(sOpp, "p1", jOpp.instanceId)
    assert(enemy2.isRested, "相手スピリットを疲労させた")
    assert(sOpp.players.p1.field.spirits.some((sp) => sp.instanceId === jOpp.instanceId) && jOpp.isRested, "疲労状態のまま残った（keepState）")

    // e2 動かない：自身以外に回復状態スピリットがいなければ残れない
    const sNo = game("025-e2-no")
    const jNo = put(sNo, "p1", C025, 3)
    const restedAlly = put(sNo, "p1", VANILLA, 1)
    restedAlly.isRested = true
    destroySpirit(sNo, "p1", jNo.instanceId)
    assert(!sNo.players.p1.field.spirits.some((sp) => sp.instanceId === jNo.instanceId), "回復状態の他スピリットがいないので残れない")
}

console.log("=== 4. FC2-6a / CB02-034：系統ごとに1体ずつ手札へ（simultaneous。対話選択・究極体除外）＋Lv2重装甲：黄/青 ===")
{
    const s = game("034-each-family", true)
    const monza = put(s, "p1", C034, 2) // Lv2
    const r1 = put(s, "p2", C044, 1) // 成長期1
    const r2 = put(s, "p2", C044, 1) // 成長期2（対話選択を発生させる）
    const m1 = put(s, "p2", C046, 1) // 成熟期
    const p1 = put(s, "p2", C018, 1) // 完全体
    const u1 = put(s, "p2", C019, 1) // 究極体（対象外）
    fireSummonTrigger(s, "p1", monza)
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "target", "成長期2体のうち1体を選ぶ選択待ちが立つ")
    assert(s.pendingChoice!.candidates.includes(r1.instanceId) && s.pendingChoice!.candidates.includes(r2.instanceId), "成長期2体が候補")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: r2.instanceId })
    assert(s.pendingChoice === null, "選択後に成熟期・完全体も同時にバウンスされて完了する")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === r1.instanceId), "選ばなかった成長期r1は場に残る")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === r2.instanceId), "選んだ成長期r2は手札に戻った")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === m1.instanceId), "成熟期m1は手札に戻った")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === p1.instanceId), "完全体p1は手札に戻った")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === u1.instanceId), "究極体u1は対象外で場に残る")

    // e2：Lv2重装甲：黄/青（Lv1では効かない）
    assert(boardResistanceAgainst(s, "p1", monza, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["yellow"] }) !== null, "Lv2は黄に対して重装甲が効く")
    assert(boardResistanceAgainst(s, "p1", monza, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["blue"] }) !== null, "Lv2は青に対して重装甲が効く")
    assert(boardResistanceAgainst(s, "p1", monza, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] }) === null, "赤に対しては効かない")
    monza.cores = 1 // Lv1
    assert(boardResistanceAgainst(s, "p1", monza, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["yellow"] }) === null, "Lv1では重装甲が効かない")
}

console.log("=== 5. FC2-6b / CB02-036：煌臨→highestCores両陣営最大（Q12947自分最多・Q12948同数対話選択）＋Lv2破壊時手札 ===")
{
    // Q12947：自分のスピリットが最多なら自分のスピリットをデッキ下へ
    const s1 = game("036-q12947-own-max")
    const base1 = put(s1, "p1", C034, 1) // 白・完全体
    const ownBig = put(s1, "p1", VANILLA, 5)
    const oppSmall = put(s1, "p2", VANILLA, 3)
    s1.players.p1.hand = [C036]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: base1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    const errK = handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base1.instanceId })
    assert(errK === null && base1.cardId === C036, "完全体に手札からメタルエテモンを煌臨できた")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.instanceId === ownBig.instanceId), "Q12947：最多コアの自分スピリットがデッキ下に戻った")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "最多未満の相手スピリットは残る")

    // Q12948：同数最多が2体いるときは対話で1体だけ選んでデッキ下へ
    const s2 = game("036-q12948-tie", true)
    const base2 = put(s2, "p1", C034, 1)
    const tieOwn = put(s2, "p1", VANILLA, 4)
    const tieOpp = put(s2, "p2", VANILLA, 4)
    const smallOpp = put(s2, "p2", VANILLA, 2)
    s2.players.p1.hand = [C036]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: base2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base2.instanceId })
    assert(s2.pendingChoice?.pid === "p1" && s2.pendingChoice.kind === "target", "同数最多2体の選択待ちが立つ")
    assert(s2.pendingChoice!.candidates.length === 2 && s2.pendingChoice!.candidates.includes(tieOwn.instanceId) && s2.pendingChoice!.candidates.includes(tieOpp.instanceId), "同数最多の2体だけが候補（コア2は除外）")
    assert(!s2.pendingChoice!.candidates.includes(smallOpp.instanceId), "最多未満は候補に入らない")
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: tieOpp.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === tieOwn.instanceId), "選ばなかった同数最多は残る")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === tieOpp.instanceId), "選んだ1体だけがデッキ下へ戻った")

    // e3：Lv2破壊時手札へ戻る（Lv1では戻らない）
    const s3 = game("036-e3-lv2")
    const meLv2 = put(s3, "p1", C036, 2)
    s3.players.p1.hand = []
    destroySpirit(s3, "p1", meLv2.instanceId)
    assert(s3.players.p1.hand.includes(C036), "Lv2破壊時に手札に戻った")

    const s3b = game("036-e3-lv1")
    const meLv1 = put(s3b, "p1", C036, 1)
    s3b.players.p1.hand = []
    destroySpirit(s3b, "p1", meLv1.instanceId)
    assert(!s3b.players.p1.hand.includes(C036), "Lv1破壊時は手札に戻らない")
}

console.log("=== 6. CB02-052 メタルシードラモン（FC2-6c: maxCostAsSelfIgnoringBraves + e4ネクサス疲労回復） ===")
{
    // e1+e2：煌臨時にブレイヴコスト無視で素コスト7(合体計12)を破壊し、素コスト10は破壊対象外
    const s1 = game("052-kourin-ignore-brave", true)
    const atk1 = put(s1, "p1", VANILLA, 1)
    const base = put(s1, "p1", C034, 1) // 白・完全体
    const oppBraved = put(s1, "p2", C018, 1) // 素コスト7
    const oppBr = createInstance(BRAVE, s1.turn, 0) // コスト5
    oppBr.braveCombined = true
    s1.players.p2.field.combinedBraves.push(oppBr)
    oppBraved.braveRefs = [{ slot: "single", instanceId: oppBr.instanceId }]
    refreshLevelAsOverrides(s1)
    const oppTooBig = put(s1, "p2", C019, 1) // 素コスト10（052のコスト8より大きい）
    s1.players.p1.hand = [C052]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    const errK = handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(errK === null && base.cardId === C052, "白・完全体にメタルシードラモンを煌臨できた")
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppBraved.instanceId), "合体計12でも素コスト7<=8の相手を破壊できた")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === oppTooBig.instanceId), "素コスト10>8の相手は破壊されずに残る")

    // e3：アタック時、自身が合体(8+5=13)していれば素コスト10の相手も対象になる（決まったこと#3）
    const s2 = game("052-attack-self-braved", true)
    const msd = put(s2, "p1", C052, 4) // Lv2
    const myBr = createInstance(BRAVE, s2.turn, 0) // コスト5
    myBr.braveCombined = true
    s2.players.p1.field.combinedBraves.push(myBr)
    msd.braveRefs = [{ slot: "single", instanceId: myBr.instanceId }]
    refreshLevelAsOverrides(s2)
    const opp10 = put(s2, "p2", C019, 1) // 素コスト10 <= 13
    const opp1 = put(s2, "p2", VANILLA, 1) // 素コスト1 <= 13
    const nx = createInstance(NEXUS, s2.turn, 0)
    s2.players.p1.field.nexuses.push(nx)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: msd.instanceId })
    assert(s2.pendingChoice?.pid === "p1" && s2.pendingChoice.kind === "target", "アタック時破壊の2択待ちが立つ")
    assert(s2.pendingChoice!.candidates.includes(opp10.instanceId) && s2.pendingChoice!.candidates.includes(opp1.instanceId), "自身合体コスト13以下の素コスト10も候補に入る")
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: opp10.instanceId })
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp10.instanceId), "選んだ素コスト10を破壊できた")

    // e4：Lv2フラッシュで自ネクサスを疲労させて疲労状態の究極体(msd)を回復
    handleAction(s2, "p2", { type: "pass" })
    assert(msd.isRested && !nx.isRested, "msdは疲労・ネクサスは回復状態")
    const errAct = handleAction(s2, "p1", { type: "activateAbility", instanceId: msd.instanceId, effectId: "CB02-052-e4" })
    assert(errAct === null, "Lv2フラッシュ起動に成功")
    assert(nx.isRested, "自ネクサスが疲労した")
    assert(!msd.isRested, "究極体(msd)が回復した")

    // e4：Lv1では起動できない
    const s3 = game("052-e4-lv1")
    const msdLv1 = put(s3, "p1", C052, 1)
    s3.players.p1.field.nexuses.push(createInstance(NEXUS, s3.turn, 0))
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: msdLv1.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const errLv1 = handleAction(s3, "p1", { type: "activateAbility", instanceId: msdLv1.instanceId, effectId: "CB02-052-e4" })
    assert(errLv1 !== null, "Lv1ではe4を起動できない")
}

console.log("=== 7. CB02-043 ピエモン（FC2-7: bpMinus repeatCount:4 + Q12963/Q12964/Q12965 bpAs） ===")
{
    // e1+e2：紫・完全体に煌臨→対話で同じスピリットに3回重ねてBP0(12000->0)＋別スピリットに1回(3000->0)→両方デッキ下へ
    const s1 = game("043-kourin-repeat4", true)
    const atk = put(s1, "p1", VANILLA, 1)
    const base = put(s1, "p1", C018, 1) // 紫・完全体
    const big = put(s1, "p2", C052, 1) // Lv1 BP12000
    const small = put(s1, "p2", C044, 1) // Lv1 BP3000
    const stay = put(s1, "p2", C051, 1) // Lv1 BP10000（触らない）
    s1.players.p1.hand = [C043]
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    const errK = handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(errK === null && base.cardId === C043, "紫・完全体にピエモンを煌臨できた")
    // 1〜3回目は big(BP12000) を重ねて選ぶ（Q12963）、4回目は small(BP3000) を選ぶ
    for (let i = 0; i < 3; i++) {
        assert(s1.pendingChoice?.pid === "p1" && s1.pendingChoice.kind === "target", `BP-5000の${i + 1}回目の選択待ち`)
        handleAction(s1, "p1", { type: "resolveChoice", instanceId: big.instanceId })
    }
    assert(s1.pendingChoice?.pid === "p1" && s1.pendingChoice.kind === "target", "BP-5000の4回目の選択待ち")
    handleAction(s1, "p1", { type: "resolveChoice", instanceId: small.instanceId })
    // 2体ともBP0になったので好きな順番でデッキ下に戻す（2体なのでorderPick待ちが立つ）
    assert(s1.pendingChoice?.pid === "p1" && s1.pendingChoice.orderPick !== undefined, "2体デッキ下の順番選択待ちが立つ")
    const errOrd = handleAction(s1, "p1", { type: "resolveChoice", order: [big.instanceId, small.instanceId] })
    assert(errOrd === null, "順番を選んで再開できた")
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === big.instanceId), "3回重ねてBP0になったbigがデッキ下に戻った")
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === small.instanceId), "4回目でBP0になったsmallもデッキ下に戻った")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === stay.instanceId), "BP0になっていないstayは場に残る")

    // e3：Lv2・お互いのアタックステップ中、相手Lv2合体スピリットもBP1000（Q12964）、Lv1/メインは対象外
    const s2 = game("043-e3-bpas")
    const pied = put(s2, "p1", C043, 2) // Lv2
    const oppLv2 = put(s2, "p2", C044, 3) // Lv2 (本来BP5000)
    const oppBr = createInstance(BRAVE, s2.turn, 0) // BP+3000
    oppBr.braveCombined = true
    s2.players.p2.field.combinedBraves.push(oppBr)
    oppLv2.braveRefs = [{ slot: "single", instanceId: oppBr.instanceId }]
    const oppLv1 = put(s2, "p2", C044, 1) // Lv1 (BP3000)
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p2", oppLv2) === 8000, "メインステップ中はLv2合体BP8000のまま")
    handleAction(s2, "p1", { type: "nextPhase" }) // attack step
    assert(effectiveBp(s2, "p2", oppLv2) === 1000, "Q12964：アタックステップ中はLv2合体でもBP1000")
    assert(effectiveBp(s2, "p2", oppLv1) === 3000, "Lv1スピリットのBPは変わらない")
    // Lv1に下げると効かない
    pied.cores = 1
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p2", oppLv2) === 8000, "ピエモンLv1ではe3は効かない")
}

console.log("=== 8. CB02-044 オタマモン（FC2-8a: noFreeSummonByEffect opponentOnly + 進化：青） ===")
{
    // e1：【進化：青】自分のアタックステップ開始時に手札に戻して青の成熟期(C046)を無償召喚
    const s1 = game("044-e1-shinka")
    put(s1, "p1", C044, 1)
    s1.players.p1.hand = [C046]
    handleAction(s1, "p1", { type: "nextPhase" }) // attack step開始で進化発動
    assert(s1.players.p1.hand.includes(C044), "オタマモンが手札に戻った")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === C046), "手札の青・成熟期(ゲコモン)が無償召喚された")

    // e2：Lv2『相手のメインステップ』相手は効果で無償召喚不可、自分は可、自メインステップは相手も可、Lv1は不可
    const s2 = game("044-e2-opponentOnly")
    const ota = put(s2, "p1", C044, 3) // Lv2
    s2.phase = "main"
    s2.turnPlayer = "p2" // 相手のメインステップ
    refreshLevelAsOverrides(s2)
    const oppDeny = summonDenial(s2, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" })
    assert(oppDeny !== null, "Lv2相手のメインステップ：相手の無償スピリット召喚は禁止")
    const ownDeny = summonDenial(s2, { pid: "p1", cardId: VANILLA, from: "hand", cause: "effect" })
    assert(ownDeny === null, "FC2-8a：持ち主(p1)自身の無償召喚は止めない")
    const oppPaid = summonDenial(s2, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect", paid: true })
    assert(oppPaid === null, "コストを払う召喚は止めない")
    s2.turnPlayer = "p1" // 自分のメインステップ
    assert(summonDenial(s2, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) === null, "自分のメインステップ中は止めない")
    s2.turnPlayer = "p2"
    ota.cores = 1 // Lv1
    refreshLevelAsOverrides(s2)
    assert(summonDenial(s2, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) === null, "Lv1では止めない")
}

console.log("=== 9. CB02-046 ゲコモン（FC2-8b: banAll両陣営 accelOnly + 超進化：青） ===")
{
    const accelEffId = getCard(ACCEL).effects.find((e) => e.kind === "handActivated")!.id
    // e1：お互いのアタックステップ中、お互い手札の【アクセル】使用不可、通常マジックは可、メインは可
    const s1 = game("046-e1-accel-ban")
    const geko = put(s1, "p1", C046, 1) // Lv1
    const atk = put(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [ACCEL, MAGIC]
    s1.players.p2.hand = [ACCEL, MAGIC]
    // メインステップ中は使用可（UI判定）
    assert(handUsageOptions(s1, "p1", 0).some((o) => o.kind === "handAbility" && o.usable), "メインステップ中は【アクセル】使用可")
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId })
    // 相手(p2)のフラッシュ：手札【アクセル】不可、通常マジックは可
    assert(handleAction(s1, "p2", { type: "useHandAbility", handIndex: 0, effectId: accelEffId }) !== null, "アタックステップ中：相手の手札【アクセル】不可（サーバー）")
    assert(!handUsageOptions(s1, "p2", 0).some((o) => o.kind === "handAbility" && o.usable), "アタックステップ中：相手の手札【アクセル】不可（UI）")
    assert(handUsageOptions(s1, "p2", 1).some((o) => o.kind === "magic" && o.usable), "accelOnlyなので通常マジックは相手も使用可")
    handleAction(s1, "p2", { type: "pass" })
    // 自分(p1)のフラッシュ：持ち主自身の手札【アクセル】も不可、通常マジックは可
    assert(handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: accelEffId }) !== null, "FC2-8b：持ち主自身の手札【アクセル】も不可（サーバー）")
    assert(!handUsageOptions(s1, "p1", 0).some((o) => o.kind === "handAbility" && o.usable), "FC2-8b：持ち主自身の手札【アクセル】も不可（UI）")
    assert(handUsageOptions(s1, "p1", 1).some((o) => o.kind === "magic" && o.usable), "accelOnlyなので持ち主自身も通常マジックは使用可")
    assert(geko.cardId === C046, "ゲコモンは場にある")

    // e2：Lv2【超進化：青】アタック時に手札に戻して青の完全体(C051)を無償召喚（Lv1は不発）
    const s2 = game("046-e2-choshinka-lv2")
    const geko2 = put(s2, "p1", C046, 3) // Lv2
    s2.players.p1.hand = [C051]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: geko2.instanceId })
    assert(s2.players.p1.hand.includes(C046), "Lv2超進化でゲコモンが手札に戻った")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === C051), "手札の青・完全体(トノサマゲコモン)が無償召喚された")

    const s2b = game("046-e2-choshinka-lv1")
    const geko1 = put(s2b, "p1", C046, 1) // Lv1
    s2b.players.p1.hand = [C051]
    handleAction(s2b, "p1", { type: "nextPhase" })
    handleAction(s2b, "p1", { type: "attack", instanceId: geko1.instanceId })
    assert(!s2b.players.p1.hand.includes(C046), "Lv1アタックでは超進化しない")
}

console.log("=== 10. CB02-051 トノサマゲコモン（e1召喚時止め + FC2-8b Lv2アクセル禁止/Lv3マジック禁止） ===")
{
    const accelEffId = getCard(ACCEL).effects.find((e) => e.kind === "handActivated")!.id
    // e1：相手のスピリット召喚時効果は発揮されない
    const s1 = game("051-e1-no-summon-trigger")
    put(s1, "p1", C051, 1) // Lv1
    const oppSp = put(s1, "p2", ON_SUMMON, 1)
    const deckBefore = s1.players.p2.deck.length
    fireSummonTrigger(s1, "p2", oppSp)
    assert(s1.players.p2.deck.length === deckBefore, "トノサマゲコモンにより相手のスピリット召喚時効果は発揮されない")

    // e2(Lv2): お互い【アクセル】不可・マジック可 ／ e3(Lv3): お互いマジックも不可 ／ Lv1: 両方可
    const s2 = game("051-e2-e3-levels")
    const tono = put(s2, "p1", C051, 1) // Lv1
    const atk = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [ACCEL, MAGIC]
    s2.players.p2.hand = [ACCEL, MAGIC]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    // Lv1：両方可
    assert(handUsageOptions(s2, "p2", 0).some((o) => o.kind === "handAbility" && o.usable), "Lv1：アクセル使用可")
    assert(handUsageOptions(s2, "p2", 1).some((o) => o.kind === "magic" && o.usable), "Lv1：マジック使用可")
    // Lv2：アクセル不可、マジック可
    tono.cores = 2
    refreshLevelAsOverrides(s2)
    assert(handleAction(s2, "p2", { type: "useHandAbility", handIndex: 0, effectId: accelEffId }) !== null, "Lv2：相手アクセル不可")
    assert(handUsageOptions(s2, "p2", 1).some((o) => o.kind === "magic" && o.usable), "Lv2：相手マジックはまだ使用可")
    // Lv3：マジックも不可（お互い）
    tono.cores = 4
    refreshLevelAsOverrides(s2)
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 1, timing: "flash" }) !== null, "Lv3：相手手札マジック不可（サーバー）")
    assert(!handUsageOptions(s2, "p2", 1).some((o) => o.kind === "magic" && o.usable), "Lv3：相手手札マジック不可（UI）")
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 1, timing: "flash" }) !== null, "Lv3：持ち主自身の手札マジックも不可（サーバー）")
    assert(!handUsageOptions(s2, "p1", 1).some((o) => o.kind === "magic" && o.usable), "Lv3：持ち主自身の手札マジックも不可（UI）")
}

console.log("すべてのチェックに合格しました 🎉（part1982）")
