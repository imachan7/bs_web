// smoke パート2242（CB10 u08：CB10-021・023・024、F1012-7・F1012-8・F1012-9）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    destroySpirit,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { activatableAbilities } from "../../shared/rules/activation"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { coreGainBlocked } from "../../server/src/logic/coreGainCap"

const settleDerived = (s: GameState): void => resolveAction(s, "p1", null, { type: "settleDerived" })

const JIN = "CB10-021" // 仮面ライダー迅 フライングファルコン（紫・スピリット・コスト4）
const AQUARIUS = "CB10-023" // アクエリアス・ゾディアーツ（紫・スピリット・コスト4）
const GEMINI = "CB10-024" // ジェミニ・ゾディアーツ（紫・スピリット・コスト4）
const HOROBI = "CB10-033" // 仮面ライダー滅 スティングスコーピオン（紫・スピリット・コスト6）
const LIBRA = "CB09-034" // リブラ・ゾディアーツ（紫・スピリット・コスト4）
const CANCER = "CB09-035" // キャンサー・ゾディアーツ（紫・スピリット・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const CORE_MAGIC = "BS01-136" // ボイドからコア1個をリザーブに置く緑マジック（メイン）
const APOLLON = "BS44-X07" // 創界神アポローン（創界神ネクサス）
const SHAMANT = "BS44-006" // シャーマント・ヒヒ（界渡・コスト3＝アポローン《神託》対象）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JIN).name === "仮面ライダー迅 フライングファルコン" && getCard(JIN).type === "spirit", "CB10-021確認")
    assert(getCard(AQUARIUS).name === "アクエリアス・ゾディアーツ" && getCard(AQUARIUS).type === "spirit", "CB10-023確認")
    assert(getCard(GEMINI).name === "ジェミニ・ゾディアーツ" && getCard(GEMINI).type === "spirit", "CB10-024確認")
    assert(getCard(HOROBI).name === "仮面ライダー滅 スティングスコーピオン" && getCard(HOROBI).type === "spirit", "CB10-033確認")
    assert(getCard(LIBRA).name === "リブラ・ゾディアーツ" && getCard(LIBRA).type === "spirit", "CB09-034確認")
    assert(getCard(CANCER).name === "キャンサー・ゾディアーツ" && getCard(CANCER).type === "spirit", "CB09-035確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002確認")
    assert(getCard(CORE_MAGIC).type === "magic", "BS01-136確認")
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(APOLLON).nexusKind === "grandwalker", "BS44-X07確認")
    assert(getCard(SHAMANT).name === "シャーマント・ヒヒ" && getCard(SHAMANT).family.includes("界渡"), "BS44-006確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    while (s.battle && s.isFlashTiming) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `pass成功: ${err}`)
    }
}

console.log("=== 1. CB10-021-e1（F1012-7）：相手のみボイド増加禁止・創界神/コアステップは許可・装甲貫通 ===")
{
    const s = game("cb10-021-e1")
    put(s, "p1", JIN, 1)
    const p2Sp = put(s, "p2", VANILLA, 1)

    // 相手(p2)の効果でリザーブにボイドから置けない
    const rBefore = s.players.p2.reserve
    resolveAction(s, "p2", p2Sp, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p2.reserve === rBefore, "相手はボイドからリザーブにコアを増やせない")

    // 相手(p2)の効果でスピリットにボイドから置けない
    const cBefore = p2Sp.cores
    resolveAction(s, "p2", p2Sp, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 })
    assert(p2Sp.cores === cBefore, "相手はボイドからスピリットにコアを増やせない")

    // プレイヤーへの制限なので、発生源の耐性や色に関わらず止まる（Q13859）
    assert(coreGainBlocked(s, "void", "reserve", ["white"], "p2") !== null, "相手は色・耐性に関わらずボイドから増やせない")
    assert(coreGainBlocked(s, "void", "field", ["purple"], "p2") !== null, "相手は紫でもボイドから増やせない")

    // 「ボイドからコアを置くことで」の支払いも、払えるかの判定が同じ向きになる
    const payVoid = { type: "pay" as const, cost: { type: "placeCores" as const, from: "void" as const, to: "reserve" as const, count: 1 }, then: { type: "draw" as const, count: 1 } }
    const p1Hand = s.players.p1.hand.length
    const p2Hand = s.players.p2.hand.length
    resolveAction(s, "p1", s.players.p1.field.spirits[0]!, payVoid)
    resolveAction(s, "p2", p2Sp, payVoid)
    assert(s.players.p1.hand.length === p1Hand + 1, "自分はボイドからコアを置く支払いができる")
    assert(s.players.p2.hand.length === p2Hand, "相手はボイドからコアを置く支払いができない")

    // 自分(p1)はボイドから置ける
    assert(coreGainBlocked(s, "void", "reserve", ["green"], "p1") === null, "自分はボイド増加禁止の対象外")
    s.players.p1.hand = [CORE_MAGIC]
    const p1ResBefore = s.players.p1.reserve
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(castErr === null, `自分のマジック使用成功: ${castErr}`)
    // コスト3支払って+1 → 合計 -2（増やせないなら -3）
    assert(s.players.p1.reserve === p1ResBefore - 3 + 1, `自分はボイドからリザーブにコア+1できる (${p1ResBefore} -> ${s.players.p1.reserve})`)

    // 相手の《神託》と創界神ネクサスへ置く効果は止まらない（Q13860）
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.reserve = 10
    s.players.p2.hand = [APOLLON]
    s.players.p2.deck = [SHAMANT, SHAMANT, VANILLA, VANILLA, VANILLA]
    const depErr = handleAction(s, "p2", { type: "setNexus", handIndex: 0 })
    assert(depErr === null, `相手の創界神ネクサス配置成功: ${depErr}`)
    const gw = s.players.p2.field.grandwalkers[0]!
    assert(gw !== undefined && gw.cores === 2, `相手の《神託》で創界神ネクサスにコアが置かれる (${gw?.cores})`)

    // 相手の創界神ネクサスへボイドから置く効果（placeGrandwalkerCores）も止まらない
    resolveAction(s, "p2", gw, { type: "placeGrandwalkerCores", from: "void", count: 1, share: "one", pick: { side: "own" } })
    assert(gw.cores === 3, `相手の創界神ネクサスへのボイド配置効果も止まらない (${gw.cores})`)

    // コアステップの1個は止まらない（効果ではない）
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p2.trashCores = 0
    const p2ResBeforeTurn = s.players.p2.reserve
    const endErr = handleAction(s, "p1", { type: "endTurn" })
    assert(endErr === null, `ターン終了成功: ${endErr}`)
    assert((s.turnPlayer as PlayerId) === "p2" && s.players.p2.reserve === p2ResBeforeTurn + 1, `相手のコアステップの1個は止まらない (${p2ResBeforeTurn} -> ${s.players.p2.reserve})`)
}

console.log("=== 2. CB10-021-e2 / e3：仮面ライダー滅あり・なし／Lv2の3コスト回復（払える・払えない） ===")
{
    // 仮面ライダー滅なし・Lv1（コア1個）→ 相手スピリットのコア1個だけ・Lv2回復は発動しない
    const s1 = game("cb10-021-e2-no-horobi")
    const jin = put(s1, "p1", JIN, 1)
    const opp1 = put(s1, "p2", VANILLA, 2)
    const opp2 = put(s1, "p2", VANILLA, 2)
    s1.phase = "attack"
    const atkErr = handleAction(s1, "p1", { type: "attack", instanceId: jin.instanceId })
    assert(atkErr === null, `アタック宣言成功: ${atkErr}`)
    assert(opp1.cores + opp2.cores === 3, `滅なし：相手スピリット合計1個だけリザーブへ (${opp1.cores}+${opp2.cores})`)
    assert(jin.isRested === true, "Lv1では3コスト回復は発揮しない")

    // 仮面ライダー滅あり・Lv2（コア4個）＋払えるコアあり（対話あり）→ 相手すべてから1個ずつ＋3コスト払って回復
    const s2 = game("cb10-021-e2-e3-with-horobi", true)
    const jin2 = put(s2, "p1", JIN, 4)
    put(s2, "p1", HOROBI, 1)
    const e1 = put(s2, "p2", VANILLA, 2)
    const e2 = put(s2, "p2", VANILLA, 2)
    s2.players.p1.reserve = 3
    s2.players.p1.trashCores = 0
    s2.phase = "attack"
    const atk2 = handleAction(s2, "p1", { type: "attack", instanceId: jin2.instanceId })
    assert(atk2 === null, `Lv2アタック成功: ${atk2}`)
    // アタック時効果が2つ並ぶので順番選択が出たら順に処理する
    let guard = 0
    while (s2.pendingChoice && guard++ < 15) {
        const pc = s2.pendingChoice
        if (pc.orderPick) {
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys }) === null, "orderPick成功")
        } else if (pc.kind === "option") {
            const payOpt = pc.options?.find((o) => o.includes("支払う") || o.includes("使う") || o.includes("発揮")) ?? pc.options?.[0]
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", option: payOpt! }) === null, `option選択成功: ${payOpt}`)
        } else if (pc.kind === "target") {
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "target選択成功")
        } else {
            break
        }
    }
    assert(e1.cores === 1 && e2.cores === 1, `滅あり：相手スピリットすべてから1個ずつ (${e1.cores}, ${e2.cores})`)
    assert(jin2.isRested === false, "Lv2：3コスト支払って回復する")
    assert(s2.players.p1.trashCores === 3, `3コストがトラッシュへ (${s2.players.p1.trashCores})`)

    // Lv2だが支払えるコアが足りない（リザーブ0・迅に4個→維持1個を除くと最大3個払えるので、ここでは迅に4個でリザーブ0だと払えてしまう。
    // 迅に4個のまま Lv2、他にスピリット無し、リザーブ0でも迅から3個払えるので、払えない場面は「迅4個・コア除去不可」ではなく
    // すでに回復状態なら回復できないので聞かれない／コア不足は Lv2維持のため2個しか払えない状況：
    // 迅がコア4個でソウルコア除去禁止＋通常コア2個、または既に回復状態のとき）
    // → まず「回復済み」ではなく「コスト不足」を確かめる：迅がLv2(4個)でも、リザーブ0でソウルコア1個+通常コア3個なら3個払える。
    // コア3個しか無い状態ではそもそもLv1なので、Lv2の3コスト回復で「払えない」のは迅が回復状態（isRested=false）で回復先が無い場合か、コア除去不可の場合。
    // 迅に4個・リザーブ0でアタックすると、迅は4-3=1個で維持できるため払える。回復済みで再度試すと聞かれないことも確かめる。
    const s3 = game("cb10-021-e3-unpayable", true)
    const jin3 = put(s3, "p1", JIN, 4)
    s3.players.p1.reserve = 0
    // 迅はアタックして疲労するので、コア3個を払える（維持1個残る）→ 払えない場面として、迅にコア4個＋「自分のコアが3未満」は作れないため、
    // 代わりに Lv2 コア軽減（ない）ではなく、迅が効果で回復できない状態ではなく「自分のリザーブ0・迅4個のうち3個は払えるが、
    // 1回回復した後の2回目（未疲労ではない）では聞かれない」を確認する。
    // さらに直接 resolveAction で Lv2 の CB10-021-e3 を「迅が回復状態（isRested: false）」のときに呼ぶと聞かれないことも確認
    jin3.isRested = false
    const e3 = getCard(JIN).effects.find((ef) => ef.id === "CB10-021-e3")!
    assert(e3.kind === "triggered", "CB10-021-e3はtriggered")
    if (e3.kind === "triggered") resolveAction(s3, "p1", jin3, e3.action)
    assert(s3.pendingChoice === null, "回復できない状態では3コスト回復の確認は聞かれない")
}

console.log("=== 3. CB10-023-e1（F1012-8）：破壊・手札戻し・デッキ戻し・消滅不可・3体全残し・コア1個/2個 ===")
{
    // 3a. 相手の効果でアタックステップ中にゾディアーツ3体が同時破壊（対話あり：2体だけ残す選択肢は出ず「残す」「残さない」の2択・Q13862）
    const s = game("cb10-023-destroy-3", true)
    const aq = put(s, "p1", AQUARIUS, 2, false) // 発生源自身も離れる側・コア2個（払って1個残る）
    const lib = put(s, "p1", LIBRA, 1, true) // 疲労状態
    const can = put(s, "p1", CANCER, 1, false) // 回復状態
    const p2Src = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: aq.instanceId },
            { pid: "p1", instanceId: lib.instanceId },
            { pid: "p1", instanceId: can.instanceId },
        ],
        { sourcePid: "p2", sourceInstanceId: p2Src.instanceId, sourceCardId: VANILLA, sourceType: "spirit" },
    )
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "3体同時破壊で確認が出る")
    assert(
        s.pendingChoice?.options?.length === 2 && s.pendingChoice.options.includes("残す") && s.pendingChoice.options.includes("残さない"),
        `3体のうち2体だけ残す選択は出ず全残し2択（Q13862）: ${JSON.stringify(s.pendingChoice?.options)}`,
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "残すを選択成功")
    settleDerived(s)
    assert(s.players.p1.field.spirits.length === 3, `3体すべてフィールドに残る (${s.players.p1.field.spirits.length})`)
    assert(aq.cores === 1 && s.players.p1.trashCores === 1, `アクエリアスのコア1個がトラッシュへ (${aq.cores}, trash=${s.players.p1.trashCores})`)
    assert(aq.isRested === false && lib.isRested === true && can.isRested === false, "3体すべて同じ状態（疲労/回復）で残る")

    // 3b. 発生源自身が離れる側に含まれ、コア1個だけのときは払えず聞かれない（Q13863後半）
    const s2 = game("cb10-023-self-1core", true)
    const aq2 = put(s2, "p1", AQUARIUS, 1)
    const lib2 = put(s2, "p1", LIBRA, 1)
    const p2Src2 = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    destroyTargetsBatch(
        s2,
        "p2",
        [
            { pid: "p1", instanceId: aq2.instanceId },
            { pid: "p1", instanceId: lib2.instanceId },
        ],
        { sourcePid: "p2", sourceInstanceId: p2Src2.instanceId, sourceCardId: VANILLA, sourceType: "spirit" },
    )
    assert(s2.pendingChoice === null, "発生源自身も離れる＋コア1個では払えず聞かれない（Q13863後半）")
    settleDerived(s2)
    assert(s2.players.p1.field.spirits.length === 0, "そのまま破壊される")

    // 3c. 発生源はコア1個だけだが、ほかの1体だけが相手効果で破壊される → 払える！発生源は0個で消滅し、ほかの1体は残る（Q13863前半）
    const s3 = game("cb10-023-other-1core", true)
    const aq3 = put(s3, "p1", AQUARIUS, 1)
    const lib3 = put(s3, "p1", LIBRA, 1, true)
    const p2Src3 = put(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    destroyTargetsBatch(
        s3,
        "p2",
        [{ pid: "p1", instanceId: lib3.instanceId }],
        { sourcePid: "p2", sourceInstanceId: p2Src3.instanceId, sourceCardId: VANILLA, sourceType: "spirit" },
    )
    assert(s3.pendingChoice !== null, "発生源が離れないならコア1個でも確認が出る（Q13863前半）")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "復活させる" }) === null, "復活させるを選択成功")
    settleDerived(s3)
    assert(s3.players.p1.field.spirits.some((sp) => sp.instanceId === lib3.instanceId) && lib3.isRested === true, "リブラが同じ状態で残る")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === aq3.instanceId), "コア0個になったアクエリアスは消滅する")

    // 3d. 手札に戻るとき（対話あり）
    const s4 = game("cb10-023-bounce-hand", true)
    const aq4 = put(s4, "p1", AQUARIUS, 2)
    const lib4 = put(s4, "p1", LIBRA, 1, true)
    const p2Src4 = put(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    resolveAction(s4, "p2", p2Src4, { type: "return", to: "hand", count: 1, all: true })
    assert(s4.pendingChoice !== null, "相手効果の手札戻しで確認が出る")
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: "フィールドに残る" }) === null, "手札戻しでフィールドに残るを選択成功")
    settleDerived(s4)
    assert(s4.players.p1.field.spirits.length === 2 && aq4.cores === 1 && lib4.isRested === true, "手札戻しから2体とも同じ状態で残る")

    // 3e. デッキに戻るとき（対話あり）
    const s5 = game("cb10-023-bounce-deck", true)
    const aq5 = put(s5, "p1", AQUARIUS, 2)
    const lib5 = put(s5, "p1", LIBRA, 1, true)
    const p2Src5 = put(s5, "p2", VANILLA, 1)
    s5.phase = "attack"
    resolveAction(s5, "p2", p2Src5, { type: "return", to: "deckBottom", count: 1, all: true })
    if (s5.pendingChoice?.orderPick) {
        assert(handleAction(s5, "p2", { type: "resolveChoice", order: [aq5.instanceId, lib5.instanceId] }) === null, "デッキ下戻しの順番選択成功")
    }
    assert(s5.pendingChoice !== null, "相手効果のデッキ戻しで確認が出る")
    assert(handleAction(s5, "p1", { type: "resolveChoice", option: "フィールドに残る" }) === null, "デッキ戻しでフィールドに残るを選択成功")
    settleDerived(s5)
    assert(s5.players.p1.field.spirits.length === 2 && aq5.cores === 1 && lib5.isRested === true, "デッキ戻しから2体とも同じ状態で残る")

    // 3f. 発生源自身がコア1個で手札戻しに含まれるときは払えず聞かれない（Q13863後半・戻し経路）
    const s5b = game("cb10-023-bounce-self-1core", true)
    put(s5b, "p1", AQUARIUS, 1)
    put(s5b, "p1", LIBRA, 1)
    const p2Src5b = put(s5b, "p2", VANILLA, 1)
    s5b.phase = "attack"
    resolveAction(s5b, "p2", p2Src5b, { type: "return", to: "hand", count: 1, all: true })
    assert(s5b.pendingChoice === null, "戻しでも発生源自身がコア1個で離れるなら払えず聞かれない")
    assert(s5b.players.p1.field.spirits.length === 0, "そのまま手札に戻る")

    // 3g. 消滅は対象外（Q13861）
    const s6 = game("cb10-023-vanish", true)
    put(s6, "p1", AQUARIUS, 2)
    put(s6, "p1", LIBRA, 1)
    const p2Src6 = put(s6, "p2", VANILLA, 1)
    s6.phase = "attack"
    resolveAction(s6, "p2", p2Src6, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 1 })
    settleDerived(s6)
    assert(s6.pendingChoice === null, "消滅では確認が出ない（Q13861）")
    assert(s6.players.p1.field.spirits.length === 1, "リブラは消滅し、コア1個残ったアクエリアスだけ残る")

    // 3h. 動かない場面：自分の効果での破壊／バトル破壊／メインステップでの破壊・手札戻し
    const s7 = game("cb10-023-non-trigger", true)
    const aq7 = put(s7, "p1", AQUARIUS, 2)
    const lib7 = put(s7, "p1", LIBRA, 1)
    const p2Src7 = put(s7, "p2", VANILLA, 1)
    // メインステップでの相手効果による破壊は不可
    s7.phase = "main"
    destroyTargetsBatch(s7, "p2", [{ pid: "p1", instanceId: lib7.instanceId }], { sourcePid: "p2", sourceInstanceId: p2Src7.instanceId, sourceCardId: VANILLA, sourceType: "spirit" })
    assert(s7.pendingChoice === null, "メインステップの破壊では発揮しない")
    settleDerived(s7)
    // メインステップでの相手効果による手札戻しも不可
    const can7 = put(s7, "p1", CANCER, 1)
    resolveAction(s7, "p2", p2Src7, { type: "return", to: "hand", count: 1, filter: { nameContains: "キャンサー" } })
    assert(s7.pendingChoice === null && !s7.players.p1.field.spirits.some((sp) => sp.instanceId === can7.instanceId), "メインステップの手札戻しでは発揮しない")
    // アタックステップでも自分の効果での破壊は不可
    s7.phase = "attack"
    const lib7b = put(s7, "p1", LIBRA, 1)
    destroyTargetsBatch(s7, "p1", [{ pid: "p1", instanceId: lib7b.instanceId }], { sourcePid: "p1", sourceInstanceId: aq7.instanceId, sourceCardId: AQUARIUS, sourceType: "spirit" })
    assert(s7.pendingChoice === null, "自分の効果の破壊では発揮しない")
    settleDerived(s7)
    // バトルでの破壊も不可
    const lib7c = put(s7, "p1", LIBRA, 1)
    destroySpirit(s7, "p1", lib7c.instanceId, "destroy", { battle: { attackerColors: ["red"] }, bpCompare: true, battleOpponent: { pid: "p2", instanceId: p2Src7.instanceId } })
    assert(s7.pendingChoice === null, "バトルでの破壊では発揮しない")

    // 3i. CB10-023-e2：Lv2アタック時、相手スピリット1体のコア1個をリザーブへ
    const s8 = game("cb10-023-e2")
    const aq8 = put(s8, "p1", AQUARIUS, 3)
    const opp8 = put(s8, "p2", VANILLA, 2)
    s8.phase = "attack"
    assert(handleAction(s8, "p1", { type: "attack", instanceId: aq8.instanceId }) === null, "アクエリアスLv2アタック成功")
    assert(opp8.cores === 1, `Lv2アタック時で相手スピリットのコア1個をリザーブへ (${opp8.cores})`)
}

console.log("=== 4. CB10-024-e1（F1012-9）：同名1体のみ起動可（手札・トラッシュ）・2体で不可・ターン1回 ===")
{
    // 4a. 同名1体（他に別スピリットがいてもOK・Q13864）→ 手札から無償召喚できる
    const s = game("cb10-024-hand")
    const gem1 = put(s, "p1", GEMINI, 1)
    put(s, "p1", VANILLA, 1) // 他のスピリットがいても発揮する（Q13864）
    s.players.p1.hand = [GEMINI]
    s.phase = "main"
    const abils1 = activatableAbilities(s, "p1", gem1)
    assert(abils1.some((a) => a.effectId === "CB10-024-e1"), "同名1体だけのとき画面ボタン一覧に出る")
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: gem1.instanceId, effectId: "CB10-024-e1" })
    assert(actErr === null, `手札からの召喚起動成功: ${actErr}`)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === GEMINI).length === 2, "手札から2体目が無償召喚された")

    // 4b. 同名が2体いるとボタンが出ず、AI候補にも出ず、送っても断られる
    const abils2 = activatableAbilities(s, "p1", gem1)
    assert(!abils2.some((a) => a.effectId === "CB10-024-e1"), "同名2体のとき画面ボタンに出ない")
    const moves2 = enumerateLegalMoves(s, "p1")
    assert(!moves2.some((m) => m.action.type === "activateAbility" && m.action.effectId === "CB10-024-e1"), "同名2体のときAI候補に出ない")
    const deny2 = handleAction(s, "p1", { type: "activateAbility", instanceId: gem1.instanceId, effectId: "CB10-024-e1" })
    assert(deny2 !== null, "同名2体のとき直接送っても断られる")

    // 4c. 2体目が離れて1体に戻っても、同じターンにもう1度は使えない（onceScope: "name"）
    const gem2 = s.players.p1.field.spirits.find((sp) => sp.cardId === GEMINI && sp.instanceId !== gem1.instanceId)!
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== gem2.instanceId)
    s.players.p1.hand = [GEMINI]
    const abils3 = activatableAbilities(s, "p1", gem1)
    assert(!abils3.some((a) => a.effectId === "CB10-024-e1"), "同ターン2回目はボタンに出ない")
    const deny3 = handleAction(s, "p1", { type: "activateAbility", instanceId: gem1.instanceId, effectId: "CB10-024-e1" })
    assert(deny3 !== null, "同ターン2回目は送っても断られる")

    // 4d. 最初から同名2体いる盤面（未使用ターン）でもボタンに出ず・AIに出ず・送っても断られる
    const sTwo = game("cb10-024-two-fresh")
    const gA = put(sTwo, "p1", GEMINI, 1)
    put(sTwo, "p1", GEMINI, 1)
    sTwo.players.p1.hand = [GEMINI]
    sTwo.phase = "main"
    assert(!activatableAbilities(sTwo, "p1", gA).some((a) => a.effectId === "CB10-024-e1"), "未使用でも同名2体ならボタンに出ない")
    assert(!enumerateLegalMoves(sTwo, "p1").some((m) => m.action.type === "activateAbility" && m.action.effectId === "CB10-024-e1"), "未使用でも同名2体ならAIに出ない")
    assert(handleAction(sTwo, "p1", { type: "activateAbility", instanceId: gA.instanceId, effectId: "CB10-024-e1" }) !== null, "未使用でも同名2体なら送っても断られる")

    // 4e. トラッシュから召喚できる
    const sTr = game("cb10-024-trash")
    const gTr = put(sTr, "p1", GEMINI, 1)
    sTr.players.p1.hand = [VANILLA] // 条件に合わないカードだけ
    sTr.players.p1.trashCards = [GEMINI]
    sTr.phase = "main"
    const trErr = handleAction(sTr, "p1", { type: "activateAbility", instanceId: gTr.instanceId, effectId: "CB10-024-e1" })
    assert(trErr === null, `トラッシュからの召喚起動成功: ${trErr}`)
    assert(sTr.players.p1.field.spirits.filter((sp) => sp.cardId === GEMINI).length === 2, "トラッシュから無償召喚された")
    assert(sTr.players.p1.trashCards.length === 0, "トラッシュから移動した")
}

console.log("=== 5. CB10-024-e2：Lv2フラッシュ『アタック時』別ジェミニ破壊→相手破壊（いる・いない） ===")
{
    // 5a. 「ジェミニ」を含む別のスピリットがいない（別名のスピリットだけ）→ 破壊する効果は使えない
    const sNo = game("cb10-024-e2-none")
    const gNo = put(sNo, "p1", GEMINI, 3) // Lv2
    put(sNo, "p1", VANILLA, 1) // 合わないカードしか無い
    const oppNo = put(sNo, "p2", VANILLA, 1)
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: gNo.instanceId }) === null, "アタック成功")
    assert(handleAction(sNo, "p2", { type: "pass" }) === null, "相手フラッシュパス成功")
    // 起動して pay を評価してもコストが払えないので破壊は起きない
    const actNo = handleAction(sNo, "p1", { type: "activateAbility", instanceId: gNo.instanceId, effectId: "CB10-024-e2" })
    if (actNo === null) {
        // pay は起動できても不発になるか、起動時点で拒否される
        assert(sNo.players.p2.field.spirits.some((sp) => sp.instanceId === oppNo.instanceId), "別ジェミニがいないので相手は破壊されない")
        assert(sNo.players.p1.field.spirits.length === 2, "自分のスピリットも破壊されない")
    }
    passFlash(sNo)

    // 5b. 「ジェミニ」を含む別のスピリットがいる → それを破壊して相手スピリット1体を破壊する
    const sYes = game("cb10-024-e2-yes")
    const gYes = put(sYes, "p1", GEMINI, 3) // Lv2
    const gOther = put(sYes, "p1", GEMINI, 1)
    const oppYes = put(sYes, "p2", VANILLA, 1)
    sYes.phase = "attack"
    assert(handleAction(sYes, "p1", { type: "attack", instanceId: gYes.instanceId }) === null, "アタック成功")
    assert(handleAction(sYes, "p2", { type: "pass" }) === null, "相手フラッシュパス成功")
    const actYes = handleAction(sYes, "p1", { type: "activateAbility", instanceId: gYes.instanceId, effectId: "CB10-024-e2" })
    assert(actYes === null, `フラッシュ起動成功: ${actYes}`)
    settleDerived(sYes)
    assert(!sYes.players.p1.field.spirits.some((sp) => sp.instanceId === gOther.instanceId), "別のジェミニが破壊された")
    assert(sYes.players.p1.field.spirits.some((sp) => sp.instanceId === gYes.instanceId), "アタック中の自身は残る")
    assert(!sYes.players.p2.field.spirits.some((sp) => sp.instanceId === oppYes.instanceId), "相手のスピリット1体が破壊された")
}

console.log("すべてのチェックに合格しました 🎉（part2242）")
