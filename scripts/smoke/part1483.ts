// smoke パート1483（PROMO15 u05：F5 連刃 levels 再確認／SJ15-02 デッキ1枚制限／F6 costMod ownFieldHasNames／F7 ライフ1個残し配分支払い＋ソウルコア場面）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { deckCopyLimit } from "../../shared/deckLimit"
import { zoneCardCostAs } from "../../shared/cost"
import { combinedSpiritSymbolColors } from "../../shared/rules"
import { validateDeckCards } from "../../server/src/logic/GameState"
import { renjinObligation } from "../../server/src/logic/RuleValidator"

const BLAZE = "SJ15-01" // 戦極炎龍ソウルドラゴン・ブレイズ（赤・スピリット・コスト7）
const MAXIMUM = "SJ15-02" // 戦極マキシマムドラゴン（赤・スピリット・コスト6）
const WAPPA = "SJ15-03" // サムライ・ドラゴン・ワッパ（赤・スピリット・コスト3）
const SHOGEN = "SJ15-04" // 三臣竜 槍撃のショウゲン（赤・スピリット・コスト2）
const HYOBU = "SJ15-05" // 三臣竜 知略のヒョウブ（赤・スピリット・コスト4）
const KURANDO = "SJ15-06" // 三臣竜 火縄のクランド（赤・スピリット・コスト5）
const BURAI = "SJ15-07" // 戦極武龍ブライドラゴン（赤・スピリット・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const NEXUS = "BS01-099" // 百識の谷（赤・ネクサス・コスト4）
const MINIS = "CP13-01" // ミニーズ特攻隊（anyCopies）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BLAZE).name === "戦極炎龍ソウルドラゴン・ブレイズ" && getCard(BLAZE).type === "spirit", "SJ15-01 確認")
    assert(getCard(MAXIMUM).name === "戦極マキシマムドラゴン" && getCard(MAXIMUM).type === "spirit", "SJ15-02 確認")
    assert(getCard(WAPPA).name === "サムライ・ドラゴン・ワッパ" && getCard(WAPPA).type === "spirit", "SJ15-03 確認")
    assert(getCard(SHOGEN).name === "三臣竜 槍撃のショウゲン" && getCard(SHOGEN).type === "spirit", "SJ15-04 確認")
    assert(getCard(HYOBU).name === "三臣竜 知略のヒョウブ" && getCard(HYOBU).type === "spirit", "SJ15-05 確認")
    assert(getCard(KURANDO).name === "三臣竜 火縄のクランド" && getCard(KURANDO).type === "spirit", "SJ15-06 確認")
    assert(getCard(BURAI).name === "戦極武龍ブライドラゴン" && getCard(BURAI).type === "spirit", "SJ15-07 確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 確認")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "BS24-058 確認")
    assert(getCard(NEXUS).name === "百識の谷" && getCard(NEXUS).type === "nexus", "BS01-099 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, instId: string): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: instId }
}

function closeFlash(s: GameState): void {
    for (let guard = 0; guard < 10 && s.isFlashTiming && !s.pendingChoice; guard++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュをパス (${err ?? "ok"})`)
        if (err !== null) break
    }
}

function acceptConfirm(s: GameState, pid: PlayerId, label: string): void {
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 1, `${label}の確認が出る`)
    const first = s.pendingChoice?.options?.[0]
    assert(handleAction(s, pid, { type: "resolveChoice", ...(first !== undefined ? { option: first } : {}) }) === null, `${label}を承諾`)
}

console.log("=== 1. F5（SJ15-01-2）：連刃の levels 再確認（Q18673） ===")
{
    // 1a. 動く：Lv2（コア4：通常3＋ソウルコア1）でアタック→連刃発揮→Lv2維持→2体ブロック強制
    const s = game("f5-active", true)
    const blaze = putSpirit(s, "p1", BLAZE, 4)
    putSoulCoreOn(s, "p1", blaze.instanceId)
    const b1 = putSpirit(s, "p2", VANILLA, 1)
    const b2 = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: blaze.instanceId }) === null, "アタック宣言")
    acceptConfirm(s, "p1", "連刃")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュへ移動")
    assert(blaze.cores === 3, "支払後もコア3でLv2維持")
    closeFlash(s)
    assert(renjinObligation(s, "p2") !== null, "Lv2維持なので連刃義務が有効")
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "2体ブロック義務がありライフで受けられない")
    assert(handleAction(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "1体目ブロック宣言")
    assert(s.pendingChoice?.renjinSecondBlocker !== undefined && s.pendingChoice.optional === false, "2体目ブロック選択待ちが必須で立つ")
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId }) === null, "2体目ブロック宣言")
    assert(s.battle?.coBlockerInstanceId === b2.instanceId, "2体同時ブロックが成立")
}
{
    // 1b. 動く（一時無効）：Lv2（コア3：通常2＋ソウルコア1）でアタック→支払いでLv1低下→一時無効で1体ブロック確定
    const s = game("f5-temp-disabled", true)
    const blaze = putSpirit(s, "p1", BLAZE, 3)
    putSoulCoreOn(s, "p1", blaze.instanceId)
    const b1 = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: blaze.instanceId }) === null, "アタック宣言")
    acceptConfirm(s, "p1", "連刃")
    assert(blaze.cores === 2, "ソウルコア支払いによりコア2（Lv1）へ低下")
    closeFlash(s)
    assert(renjinObligation(s, "p2") === null, "Lv1に下がったので連刃義務は一時無効")
    assert(handleAction(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "1体目ブロック宣言")
    assert(s.pendingChoice?.renjinSecondBlocker === undefined, "一時無効なので2体目選択待ちは立たない")
    assert(s.battle?.blockerInstanceId === b1.instanceId && s.battle.coBlockerInstanceId === undefined, "1体ブロックで確定")
}
{
    // 1c. 動く（再有効）：Lv1へ下がった後、ブロック前フラッシュ中にLv2へ戻すと連刃が再度有効になる
    const s = game("f5-reenabled", true)
    const blaze = putSpirit(s, "p1", BLAZE, 3)
    putSoulCoreOn(s, "p1", blaze.instanceId)
    const b1 = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: blaze.instanceId }) === null, "アタック宣言")
    acceptConfirm(s, "p1", "連刃")
    assert(blaze.cores === 2 && renjinObligation(s, "p2") === null, "Lv1低下中は連刃が一時無効")
    // フラッシュ中にコア1個増えてLv2（コア3）へ復帰
    blaze.cores += 1
    refreshLevelAsOverrides(s)
    closeFlash(s)
    assert(renjinObligation(s, "p2") !== null, "Lv2へ復帰したので連刃義務が再度有効")
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "再有効によりライフで受けられない")
    assert(handleAction(s, "p2", { type: "block", instanceId: b1.instanceId }) === null, "1体目ブロック宣言")
    assert(s.pendingChoice?.renjinSecondBlocker !== undefined && s.pendingChoice.optional === false, "再有効により2体目選択待ちが必須で立つ")
}
{
    // 1d. 動かない：ソウルコア無し・Lv1では発揮しない
    const sNoSoul = game("f5-nosoul", true)
    const blaze1 = putSpirit(sNoSoul, "p1", BLAZE, 3)
    sNoSoul.players.p1.soulCore = { zone: "reserve" }
    sNoSoul.phase = "attack"
    assert(handleAction(sNoSoul, "p1", { type: "attack", instanceId: blaze1.instanceId }) === null, "ソウルコア無しでアタック")
    assert(sNoSoul.pendingChoice === null && sNoSoul.battle?.renjin === undefined, "ソウルコア無しでは連刃は発揮しない")

    const sLv1 = game("f5-lv1", true)
    const blaze2 = putSpirit(sLv1, "p1", BLAZE, 2) // コア2＝Lv1
    putSoulCoreOn(sLv1, "p1", blaze2.instanceId)
    sLv1.phase = "attack"
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: blaze2.instanceId }) === null, "Lv1でアタック")
    assert(sLv1.pendingChoice === null && sLv1.battle?.renjin === undefined, "Lv1では連刃は発揮しない")
}

console.log("=== 2. SJ15-02：カード自身の文面によるデッキ1枚制限 ===")
{
    assert(deckCopyLimit(getCard(MAXIMUM)) === 1, "SJ15-02 の deckCopyLimit は 1")
    assert(deckCopyLimit(getCard(VANILLA)) === 3, "通常カードの deckCopyLimit は 3")
    const err2 = validateDeckCards({ [MINIS]: 38, [MAXIMUM]: 2 })
    assert(err2 !== null, "SJ15-02 を2枚入れたデッキは検証エラー")
    const ok1 = validateDeckCards({ [MINIS]: 39, [MAXIMUM]: 1 })
    assert(ok1 === null, "SJ15-02 を1枚入れたデッキは検証通過")
}

console.log("=== 3. F6（SJ15-05-2）：costMod set の ownFieldHasNames ===")
{
    const s = game("f6-costmod")
    const shogen = putSpirit(s, "p1", SHOGEN, 1)
    const hyobu = putSpirit(s, "p1", HYOBU, 3) // Lv2
    const kurando = putSpirit(s, "p1", KURANDO, 1)
    s.players.p1.hand = [BURAI]
    s.phase = "main"
    assert(zoneCardCostAs(s, "p1", getCard(BURAI), "hand") === 4, "3名揃った自分メインステップで手札のブライドラゴンはコスト4")
    // コスト4 − 赤軽減3（3体）＝ 1コスト
    assert(effectiveCost(s, "p1", getCard(BURAI), true) === 1, "コスト4から赤シンボル3つで軽減され実効コスト1")

    // 動かない：1名欠ける（クランド不在）
    s.players.p1.field.spirits = [shogen, hyobu]
    assert(zoneCardCostAs(s, "p1", getCard(BURAI), "hand") === undefined, "1名欠けるとコスト置換は効かない")
    assert(effectiveCost(s, "p1", getCard(BURAI), true) === 6, "元コスト8 − 赤軽減2 ＝ 6")

    // 動かない：ヒョウブが Lv1
    s.players.p1.field.spirits = [shogen, hyobu, kurando]
    hyobu.cores = 1
    refreshLevelAsOverrides(s)
    assert(zoneCardCostAs(s, "p1", getCard(BURAI), "hand") === undefined, "ヒョウブ Lv1 ではコスト置換は効かない")

    // 動かない：自分のアタックステップ・相手のメインステップ
    hyobu.cores = 3
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(zoneCardCostAs(s, "p1", getCard(BURAI), "hand") === undefined, "自分のアタックステップでは効かない")
    s.phase = "main"
    s.turnPlayer = "p2"
    assert(zoneCardCostAs(s, "p1", getCard(BURAI), "hand") === undefined, "相手のメインステップでは効かない")
}

console.log("=== 4. F7（SJ15-07-2）：ライフ1個残し配分支払い ===")
{
    // 4a. 動く：ライフ5から4個を複数スピリットへ全配分（途中終了不可・アルティメット/ネクサス除外）
    const s = game("f7-active", true)
    const burai = putSpirit(s, "p1", BURAI, 2) // Lv2 (BP10000)
    const wappa = putSpirit(s, "p1", WAPPA, 1) // Lv1 (BP3000)
    const ult = createInstance(ULT, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    const nex = createInstance(NEXUS, s.turn, 0)
    s.players.p1.field.nexuses.push(nex)
    s.players.p1.life = 5
    s.phase = "attack"

    assert(handleAction(s, "p1", { type: "attack", instanceId: burai.instanceId }) === null, "ブライドラゴンでアタック")
    acceptConfirm(s, "p1", "ブライドラゴンアタック時")

    // 配分待ち：4個を1個ずつ選ぶ。途中終了不可（optional: false）、候補はスピリット2体のみ
    for (let i = 0; i < 4; i++) {
        assert(s.pendingChoice?.kind === "target", `${i + 1}個目の置き先選択待ちが立つ`)
        assert(s.pendingChoice?.optional === false, `${i + 1}個目は途中で止められない（optional: false）`)
        const cands = s.pendingChoice?.candidates ?? []
        assert(cands.includes(burai.instanceId) && cands.includes(wappa.instanceId), "候補に自分のスピリット2体が入る")
        assert(!cands.includes(ult.instanceId) && !cands.includes(nex.instanceId), "アルティメット・ネクサスは候補外")
        const dest = i < 2 ? burai.instanceId : wappa.instanceId
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: dest }) === null, `${i + 1}個目を配置`)
    }
    assert(s.players.p1.life === 1, "ライフはちょうど1個残る")
    assert(burai.cores === 4 && wappa.cores === 3, "ライフの4個が2体ずつ配分された")
    // 戦極スピリットすべてに BP+10000・赤シンボル+1
    // ブライドラゴンはコア4でLv3（素BP13000）+10000 = 23000、ワッパはコア3でLv2（素BP4000）+10000 = 14000
    assert(effectiveBp(s, "p1", burai) === 23000, "ブライドラゴン自身がBP+10000（Lv3: 13000+10000）")
    assert(effectiveBp(s, "p1", wappa) === 14000, "戦極スピリット（ワッパ）もBP+10000（Lv2: 4000+10000）")
    assert(combinedSpiritSymbolColors(s, "p1", burai).filter((c) => c === "red").length === 2, "ブライドラゴンに赤シンボル1つ追加（計2）")
    assert(combinedSpiritSymbolColors(s, "p1", wappa).filter((c) => c === "red").length === 2, "ワッパにも赤シンボル1つ追加（計2）")
}
{
    // 4b. 動かない：ライフ1のときは発揮できない（Q18684）
    const s = game("f7-life1", true)
    const burai = putSpirit(s, "p1", BURAI, 2) // Lv2 (BP10000)
    s.players.p1.life = 1
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: burai.instanceId }) === null, "ライフ1でアタック")
    assert(s.pendingChoice === null, "ライフ1ではアタック時効果の確認すら出ず不発")
    assert(s.players.p1.life === 1, "ライフは変わらない")
    assert(effectiveBp(s, "p1", burai) === 10000, "BPは上がらない")
    assert(combinedSpiritSymbolColors(s, "p1", burai).filter((c) => c === "red").length === 1, "シンボルも増えない")
}

console.log("=== 5. ソウルコアありの場面（SJ15-04-1・SJ15-06-1） ===")
{
    // SJ15-04-1：ソウルコアありで破壊→相手破壊＋2枚ドロー／なし→ドローしない
    const s = game("sc-04-yes")
    const shogen = putSpirit(s, "p1", SHOGEN, 1)
    putSoulCoreOn(s, "p1", shogen.instanceId)
    putSpirit(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", shogen.instanceId, "destroy")
    assert(s.players.p2.field.spirits.length === 0, "BP5000以下の相手スピリット1体を破壊")
    assert(s.players.p1.hand.length === handBefore + 2, "ソウルコアありで2枚ドロー")

    const sNo = game("sc-04-no")
    const shogen2 = putSpirit(sNo, "p1", SHOGEN, 1)
    sNo.players.p1.soulCore = { zone: "reserve" }
    putSpirit(sNo, "p2", VANILLA, 1)
    const handBefore2 = sNo.players.p1.hand.length
    destroySpirit(sNo, "p1", shogen2.instanceId, "destroy")
    assert(sNo.players.p2.field.spirits.length === 0, "ソウルコアなしでも破壊は行う")
    assert(sNo.players.p1.hand.length === handBefore2, "ソウルコアなしではドローしない")
}
{
    // SJ15-06-1：ソウルコアを召喚コストに支払って召喚→BP合計10000まで破壊（6000+4000）／なし→5000まで
    const s = game("sc-06-yes")
    s.players.p1.hand = [KURANDO]
    s.players.p1.reserve = 6
    s.players.p1.soulCore = { zone: "reserve" }
    putSpirit(s, "p2", BLAZE, 1) // Lv1 BP6000
    putSpirit(s, "p2", KURANDO, 1) // Lv1 BP4000
    s.phase = "main"
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true }) === null,
        "ソウルコアを支払ってクランドを召喚",
    )
    assert(s.players.p2.field.spirits.length === 0, "ソウルコア支払いで上限10000になりBP6000とBP4000を両方破壊")

    const sNo = game("sc-06-no")
    sNo.players.p1.hand = [KURANDO]
    sNo.players.p1.reserve = 6
    sNo.players.p1.soulCore = { zone: "trash" }
    putSpirit(sNo, "p2", BLAZE, 1) // Lv1 BP6000（5000超）
    putSpirit(sNo, "p2", KURANDO, 1) // Lv1 BP4000（5000以下）
    sNo.phase = "main"
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ソウルコアなしでクランドを召喚")
    assert(sNo.players.p2.field.spirits.length === 1 && sNo.players.p2.field.spirits[0]!.cardId === BLAZE, "ソウルコアなしではBP4000のみ破壊・BP6000は残る")
}

console.log("すべてのチェックに合格しました 🎉（part1483）")
