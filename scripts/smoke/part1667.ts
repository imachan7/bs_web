// smoke パート1667（BS35 u10：F22 immunityGrant ownHandAtMost・F23 discard downToOrLess・F24 magicRestriction 軸・F25 costMod selfHasSoulCore）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveCost,
    enableSoulCore,
    endTurn,
    fireStepTriggers,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { hasMagicColorBan, hasMagicCostLock } from "../../shared/cost"
import { magicUseRestriction } from "../../shared/rules/magicUse"

const SHIMAKUMA = "BS35-059" // シマクマ（青・スピリット・コスト3）
const FUJIN = "BS35-065" // 風神明王（青・スピリット・コスト7）
const SAMEMAJIN = "BS35-072" // 鮫魔神（青・ブレイヴ・コスト5・異魔神）
const BIG_SLOPE = "BS35-083" // No.27 ビッグスロープ（青・ネクサス・コスト3）
const KYOGANSEKI = "BS35-084" // 巨顔石の森（青・ネクサス・コスト4）
const PURGE_ATTACK = "BS35-101" // パージアタック（青・マジック・コスト4）
const FURAIHA = "BS35-102" // 風雷破（青・マジック・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_MAGIC_4 = "BS01-117" // ダブルドロー（赤・コスト4・マジック）
const YELLOW_MAGIC_2 = "BS02-104" // アディショナルカラー（黄・コスト2・マジック）
const RAIJIN_FIXTURE = "TEST1667-RAIJIN" // 場面用：雷神明王（コスト7・青）
const SIX_COLOR_FIXTURE = "TEST1667-SIXCOLOR" // 場面用：6色スピリット（コスト5）

function registerFixtures(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(RAIJIN_FIXTURE, {
        ...base,
        cardId: RAIJIN_FIXTURE,
        name: "雷神明王",
        colors: ["blue"],
        cost: 7,
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        effects: [],
    } as never)
    CARD_DB.set(SIX_COLOR_FIXTURE, {
        ...base,
        cardId: SIX_COLOR_FIXTURE,
        name: "場面用6色スピリット",
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 5,
        reduction: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effects: [],
    } as never)
}
registerFixtures()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHIMAKUMA).name === "シマクマ" && getCard(SHIMAKUMA).type === "spirit", "BS35-059はシマクマ")
    assert(getCard(FUJIN).name === "風神明王" && getCard(FUJIN).type === "spirit", "BS35-065は風神明王")
    assert(getCard(SAMEMAJIN).name === "鮫魔神" && getCard(SAMEMAJIN).type === "brave", "BS35-072は鮫魔神")
    assert(getCard(BIG_SLOPE).name === "No.27 ビッグスロープ" && getCard(BIG_SLOPE).type === "nexus", "BS35-083はNo.27 ビッグスロープ")
    assert(getCard(KYOGANSEKI).name === "巨顔石の森" && getCard(KYOGANSEKI).type === "nexus", "BS35-084は巨顔石の森")
    assert(getCard(PURGE_ATTACK).name === "パージアタック" && getCard(PURGE_ATTACK).type === "magic", "BS35-101はパージアタック")
    assert(getCard(FURAIHA).name === "風雷破" && getCard(FURAIHA).type === "magic", "BS35-102は風雷破")
    assert(getCard(RED_MAGIC_4).name === "ダブルドロー" && getCard(RED_MAGIC_4).cost === 4, "BS01-117はコスト4赤マジック")
    assert(getCard(YELLOW_MAGIC_2).name === "アディショナルカラー" && getCard(YELLOW_MAGIC_2).cost === 2, "BS02-104はコスト2黄マジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachImajin(
    s: GameState,
    pid: PlayerId,
    braveCardId: string,
    slots: { left?: ReturnType<typeof createInstance>; right?: ReturnType<typeof createInstance> },
): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    if (slots.left) {
        slots.left.braveRefs = [...(slots.left.braveRefs ?? []), { instanceId: brave.instanceId, slot: "left" }]
    }
    if (slots.right) {
        slots.right.braveRefs = [...(slots.right.braveRefs ?? []), { instanceId: brave.instanceId, slot: "right" }]
    }
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. F22: BS35-059-1 immunityGrant condition.ownHandAtMost ===")
{
    // 動く：自分の手札が3枚以下の間、相手の破壊効果で破壊されない
    const s1 = game("f22-ok")
    const shima = putSpirit(s1, "p1", SHIMAKUMA, 1)
    s1.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 }, shima.instanceId, ["red"], "magic")
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === shima.instanceId), "1a: 手札3枚以下は相手の破壊効果で破壊されない")

    // 動かない：自分の手札が4枚以上では相手の効果で破壊される
    const s2 = game("f22-ng")
    const shima2 = putSpirit(s2, "p1", SHIMAKUMA, 1)
    s2.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, shima2.instanceId, ["red"], "magic")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === shima2.instanceId), "1b: 手札4枚以上では相手の破壊効果で破壊される")
}

console.log("=== 2. F23: BS35-059-2 / BS35-084-2 discard.downToOrLess（対話あり・非対話） ===")
{
    // 動く（対話あり）：BS35-059-2 お互いのエンドステップに相手→自分の順で0〜3枚残し（3枚未満も可）
    const s = game("f23-interactive", true)
    putSpirit(s, "p1", SHIMAKUMA, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    s.turnPlayer = "p1"
    s.phase = "end"
    fireStepTriggers(s, "end")

    // 相手（p2）の破棄が先。5枚 → 4枚以上残せないので optional === false
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "2a: 相手(p2)から先に破棄の選択が出る")
    assert(s.pendingChoice!.optional === false, "2a: 5枚のときはキャンセル不可（4枚以上残せない）")
    act(s, "p2", { type: "resolveChoice", cardIndex: 0 }) // 5 → 4
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.optional === false, "2a: 4枚のときもキャンセル不可")
    act(s, "p2", { type: "resolveChoice", cardIndex: 0 }) // 4 → 3
    // 3枚になったので任意追加破棄（optional === true）
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.optional === true, "2a: 3枚になった後はさらに破棄するか選べる")
    act(s, "p2", { type: "resolveChoice", cardIndex: 0 }) // 3 → 2（Q5821：3枚未満まで捨てる）
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.optional === true, "2a: 2枚になってもさらに破棄するか選べる")
    act(s, "p2", { type: "resolveChoice" }) // スキップ（2枚残しで終了）
    assert(s.players.p2.hand.length === 2, "2a: 相手は2枚残しで終了できた")

    // 続いて自分（p1）の破棄へ再開。4枚 → 0枚まで全部破棄してみる
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.optional === false, "2a: 相手の後に自分(p1)の破棄が再開する")
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) // 4 → 3
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.optional === true, "2a: 自分も3枚で任意になる")
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) // 3 → 2
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) // 2 → 1
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.optional === true, "2a: 残り1枚でも自動破棄されず選べる")
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 }) // 1 → 0（全破棄）
    assert(s.pendingChoice === null && s.players.p1.hand.length === 0, "2a: 0枚まで全部破棄して完了")

    // 動かない（BS35-084-2）：ドローを断ったときは破棄しない
    const s2 = game("f23-84-decline", true)
    putNexus(s2, "p1", KYOGANSEKI, 1) // Lv2
    s2.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    s2.turnPlayer = "p1"
    s2.phase = "end"
    fireStepTriggers(s2, "end")
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "2b: 巨顔石の森Lv2は任意発動の確認が出る")
    act(s2, "p1", { type: "resolveChoice" }) // 発動しない
    assert(s2.pendingChoice === null && s2.players.p1.hand.length === 4, "2b: ドローしなかったときは手札4枚のまま破棄しない")

    // 動く（BS35-084-2）：2枚ドローし、3枚以下（2枚残し）に破棄する
    const s3 = game("f23-84-accept", true)
    putNexus(s3, "p1", KYOGANSEKI, 1) // Lv2
    s3.players.p1.hand = [VANILLA, VANILLA] // 2枚 → +2枚で4枚
    s3.turnPlayer = "p1"
    s3.phase = "end"
    fireStepTriggers(s3, "end")
    act(s3, "p1", { type: "resolveChoice", option: "発動する" })
    assert(s3.players.p1.hand.length === 4, "2c: 2枚ドローして4枚になった")
    assert(s3.pendingChoice !== null && s3.pendingChoice.optional === false, "2c: 4枚なので破棄必須")
    act(s3, "p1", { type: "resolveChoice", cardIndex: 0 }) // 4 → 3
    act(s3, "p1", { type: "resolveChoice", cardIndex: 0 }) // 3 → 2
    act(s3, "p1", { type: "resolveChoice" }) // 2枚残しで終了
    assert(s3.pendingChoice === null && s3.players.p1.hand.length === 2, "2c: ドロー後に2枚残しで破棄完了")
}

console.log("=== 3. F24a: BS35-065-2 magicRestriction colorExclude / opponentOnly / fromHandOnly / condition ===")
{
    const s = game("f24-fujin")
    const fujin = putSpirit(s, "p1", FUJIN, 4) // Lv2
    const raijin = putSpirit(s, "p1", RAIJIN_FIXTURE, 1)
    attachImajin(s, "p1", SAMEMAJIN, { left: fujin, right: raijin })
    s.turnPlayer = "p1"
    s.phase = "attack"

    // 動く：合体している風神明王と雷神明王がいる間、自分のアタックステップに相手は手札の赤マジックを使用できない
    assert(hasMagicColorBan(s, getCard(RED_MAGIC_4), "p2", "p2") === true, "3a: 相手の手札の赤マジックは使用不可")
    assert(magicUseRestriction(s, "p2", getCard(RED_MAGIC_4), "flash", undefined, true) !== null, "3a: magicUseRestrictionでも拒否")

    // 動かない：青マジックは使用できる
    assert(hasMagicColorBan(s, getCard(PURGE_ATTACK), "p2", "p2") === false, "3b: 相手の手札の青マジックは使用可能")
    // 動かない：自分の手札の赤マジックは使用できる（opponentOnly）
    assert(hasMagicColorBan(s, getCard(RED_MAGIC_4), "p1", "p1") === false, "3c: 自分の手札の赤マジックは使用可能")
    // 動かない：相手の手元（fromHand=false）の赤マジックは止めない（fromHandOnly）
    assert(hasMagicColorBan(s, getCard(RED_MAGIC_4), undefined, "p2") === false, "3d: 手札以外（手元等）からの赤マジックは止めない")
    // 動かない：メインステップでは止められない
    s.phase = "main"
    assert(hasMagicColorBan(s, getCard(RED_MAGIC_4), "p2", "p2") === false, "3e: メインステップでは止められない")
    // 動かない：雷神明王が合体していないと止められない
    s.phase = "attack"
    raijin.braveRefs = []
    assert(hasMagicColorBan(s, getCard(RED_MAGIC_4), "p2", "p2") === false, "3f: 雷神明王が非合体では止められない")
}

console.log("=== 4. F24b: BS35-072-2 鮫魔神 右合体時アタック（pay 中断→再開→lendSelfThisTurn→magicRestriction lentOnly） ===")
{
    // 動く（対話あり）：右合体スピリットのアタック時、コア2個以下の相手スピリット2体から1体選んで破壊→ターン中相手の手札コスト3以下マジック禁止
    const s = game("f24-samemajin", true)
    const host = putSpirit(s, "p1", FUJIN, 1) // コスト7（合体条件コスト5以上を満たす）
    attachImajin(s, "p1", SAMEMAJIN, { right: host })
    const opp1 = putSpirit(s, "p2", VANILLA, 1) // コア1個
    const opp2 = putSpirit(s, "p2", VANILLA, 2) // コア2個
    s.turnPlayer = "p1"
    s.phase = "attack"

    // アタック前（通常合体中）は lentOnly の制限は効かない
    assert(hasMagicCostLock(s, getCard(YELLOW_MAGIC_2), "p2", "p2") === false, "4a: アタック前は制限が掛からない")

    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    // 風神明王 e1 と 鮫魔神 e1 の同時誘発、または鮫魔神 e1 の発動確認を処理する
    let safety = 0
    while (s.pendingChoice && safety < 10) {
        safety++
        const p = s.pendingChoice
        if (p.kind === "option" && p.options?.some((o) => o.includes("鮫魔神"))) {
            const pick = p.options.find((o) => o.includes("鮫魔神"))!
            act(s, p.pid, { type: "resolveChoice", option: pick })
        } else if (p.kind === "option" && p.options?.includes("発動する")) {
            act(s, p.pid, { type: "resolveChoice", option: "発動する" })
        } else if (p.kind === "target" && p.candidates.includes(opp1.instanceId)) {
            act(s, p.pid, { type: "resolveChoice", instanceId: opp1.instanceId })
        } else if (p.kind === "target" && p.candidates.length > 0) {
            act(s, p.pid, { type: "resolveChoice", instanceId: p.candidates[0]! })
        } else {
            break
        }
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "4b: コア2個以下の相手スピリットを破壊した")
    assert(s.players.p1.turnVirtualInstances.some((v) => v.cardId === SAMEMAJIN), "4b: 中断→再開後も鮫魔神が仮想発生源として貸し出された")
    assert(hasMagicCostLock(s, getCard(YELLOW_MAGIC_2), "p2", "p2") === true, "4b: 相手の手札のコスト3以下マジックが使用不可")
    assert(hasMagicCostLock(s, getCard(RED_MAGIC_4), "p2", "p2") === false, "4c: 相手のコスト4以上マジックは使用可能")
    assert(hasMagicCostLock(s, getCard(YELLOW_MAGIC_2), "p1", "p1") === false, "4d: 自分の手札のコスト3以下マジックは使用可能")
    assert(hasMagicCostLock(s, getCard(YELLOW_MAGIC_2), undefined, "p2") === false, "4e: 手札以外からのコスト3以下マジックは止めない")

    // ターン終了で解除される
    endTurn(s)
    assert(hasMagicCostLock(s, getCard(YELLOW_MAGIC_2), "p2", "p2") === false, "4f: ターン終了後は制限が切れる")

    // 動かない：コア2個以下の相手スピリットがいないときは破壊できず制限も掛からない
    const s2 = game("f24-samemajin-ng")
    const host2 = putSpirit(s2, "p1", FUJIN, 1)
    attachImajin(s2, "p1", SAMEMAJIN, { right: host2 })
    putSpirit(s2, "p2", VANILLA, 3) // コア3個（対象外）
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(hasMagicCostLock(s2, getCard(YELLOW_MAGIC_2), "p2", "p2") === false, "4g: 破壊対象がいなければ制限は掛からない")
    assert(opp2.instanceId.length > 0, "opp2参照確認")
}

console.log("=== 5. F25: BS35-083-2 costMod 加算 condition.selfHasSoulCore ===")
{
    const s = game("f25-bigslope")
    enableSoulCore(s)
    const nexus = putNexus(s, "p1", BIG_SLOPE, 1) // 通常コア1個
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: nexus.instanceId }) // ソウルコアを置く → 合計2個でLv2
    s.turnPlayer = "p1"
    s.phase = "main"

    // 動く：ソウルコアが置かれたLv2の間、お互いのメインステップに赤スピリット・6色スピリットのコストが+1される
    const redCard = getCard(VANILLA) // 赤・コスト1
    const sixCard = getCard(SIX_COLOR_FIXTURE) // 6色・コスト5（Q22744）
    const blueCard = getCard(SHIMAKUMA) // 青単色・コスト3
    assert(effectiveCost(s, "p1", redCard) === redCard.cost + 1, "5a: 自分の手札の赤スピリットがコスト+1")
    assert(effectiveCost(s, "p2", redCard) === redCard.cost + 1, "5a: 相手の手札の赤スピリットもコスト+1")
    assert(effectiveCost(s, "p1", sixCard) === sixCard.cost + 1, "5b: 6色スピリットもコスト+1（Q22744）")

    // 動かない：青単色スピリットは増えない（p2には軽減シンボル無しで元コストのまま）
    assert(effectiveCost(s, "p2", blueCard) === blueCard.cost, "5c: 青単色スピリットは増えない")

    // 動かない：アタックステップでは増えない
    s.phase = "attack"
    assert(effectiveCost(s, "p1", redCard) === redCard.cost, "5d: アタックステップでは増えない")

    // 動かない：ソウルコアを外したLv2（通常コア2個）では増えない
    s.phase = "main"
    moveSoulCore(s.players.p1, { zone: "reserve" })
    nexus.cores = 2 // 通常コア2個でLv2維持
    assert(effectiveCost(s, "p1", redCard) === redCard.cost, "5e: ソウルコアが無い間はLv2でも増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1667）")
