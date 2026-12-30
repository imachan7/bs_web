// smoke パート1797（BS39 u07：BS39-017・018・021・062・RV010 と N2・F11・F12）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { instanceSymbolCount } from "../../server/src/logic/EffectModules"
import { sokuPayableInstanceIds } from "../../shared/rules"

const C017 = "BS39-017" // ドクロスリーパー（緑・スピリット・コスト1）
const C018 = "BS39-018" // ガンナー・ハスキー（緑・スピリット・コスト2）
const C021 = "BS39-021" // 丁騎士トラフ・オウル（緑・スピリット・コスト4・神速・爪鳥）
const C062 = "BS39-062" // 力集める翼風車（緑・ネクサス・コスト4）
const RV010 = "BS39-RV010" // 若武者ウンピョル（緑・スピリット・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS28-053" // アルティメット・アサシン・ドラゴン（赤・コスト3・軽減 赤/赤/極）
const BURST_MAGIC = "BS14-091" // 双光気弾（赤・バースト破壊後2ドロー＋thenPay:flash ネクサス破壊）
const FREE_BURST_SRC = "BS16-070" // burstMagicFreeEffect 持ち
const SHINSOKU_FUIN = "SD35-X01" // フラッシュ【神速封印】（reserveOnly・alsoInMainReserveOnly）
const SOUL_SOKU = "SD31-X01" // フラッシュ【ソウル神速】
const TEGAMOTO_RESERVE = "BS37-026" // 手元からリザーブ限定フラッシュ召喚（効果名に神速を含まない）
const SOKU_ONLY_GRANT = "BS04-033" // sokuPaySourceGrant(match:"soku", scope:"self", attack/own)
const IMAJIN = "BS39-048" // 雷魔神（赤・異魔神ブレイヴ・左右合体条件コスト4以上）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C017).name === "ドクロスリーパー" && getCard(C017).type === "spirit", "BS39-017はドクロスリーパー")
    assert(getCard(C018).name === "ガンナー・ハスキー" && getCard(C018).type === "spirit", "BS39-018はガンナー・ハスキー")
    assert(getCard(C021).name === "丁騎士トラフ・オウル" && getCard(C021).type === "spirit", "BS39-021は丁騎士トラフ・オウル")
    assert(getCard(C062).name === "力集める翼風車" && getCard(C062).type === "nexus", "BS39-062は力集める翼風車")
    assert(getCard(RV010).name === "若武者ウンピョル" && getCard(RV010).type === "spirit", "BS39-RV010は若武者ウンピョル")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).reduction.includes("ultimate"), "BS28-053は極軽減持ちアルティメット")
    assert(getCard(BURST_MAGIC).name === "双光気弾", "BS14-091は双光気弾")
    assert(getCard(IMAJIN).name === "雷魔神" && getCard(IMAJIN).type === "brave", "BS39-048は雷魔神")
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterOppAttackFlash(s: GameState): void {
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック宣言")
    assert(s.isFlashTiming && s.priorityPlayer === "p2", "p2にフラッシュ優先権がある")
}

console.log("=== 1. BS39-017 ドクロスリーパー（スピリットソウル：究極 / ソウルコア除外中BP+10000＆緑シンボル+1） ===")
{
    const s = game("c017")
    const sp = putSpirit(s, "p1", C017, 3) // Lv2
    const ultCard = getCard(ULT)
    // 赤シンボル0・極シンボル0だが、BS39-017の【スピリットソウル：究極】で極軽減1が効いてコスト3→2になる
    assert(effectiveCost(s, "p1", ultCard) === 2, `【スピリットソウル：究極】でコストが1軽減される（実際=${effectiveCost(s, "p1", ultCard)}）`)
    // ソウルコアがリザーブにある間はLv2効果は効かない
    assert(effectiveBp(s, "p1", sp) === 5000, "ソウルコア未除外ならBP5000のまま")
    assert(instanceSymbolCount(sp) === 1, "ソウルコア未除外ならシンボル1のまま")
    // ソウルコアが除外されている間はBP+10000＆緑シンボル+1
    s.players.p1.soulCore = { zone: "removed" }
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", sp) === 15000, `ソウルコア除外中はBP+10000で15000（実際=${effectiveBp(s, "p1", sp)}）`)
    assert(instanceSymbolCount(sp) === 2, `ソウルコア除外中は緑シンボル+1で計2（実際=${instanceSymbolCount(sp)}）`)
}

console.log("=== 2. BS39-018 ガンナー・ハスキー と N2（noBurstMagicThenPay） ===")
{
    // e1: お互いのメインステップで青シンボル+1
    const s = game("c018-e1")
    const sp = putSpirit(s, "p1", C018, 1)
    assert(instanceSymbolCount(sp) === 2, "メインステップ中は青シンボル追加で計2")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(instanceSymbolCount(sp) === 1, "アタックステップ中は追加されず1")
}
{
    // N2 動く：BS39-018がいる間、相手のマジックバーストのバースト効果本体（2ドロー）は発揮するが、thenPay（フラッシュ効果）は発揮できない
    const s = game("c018-n2-block")
    putSpirit(s, "p1", C018, 1)
    const p1Host = putSpirit(s, "p1", C021, 1)
    const p1Brave = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", p1Host, p1Brave, { slot: "left" })
    const p2Sp = putSpirit(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", BURST_MAGIC)
    const handBefore = s.players.p2.hand.length
    const reserveBefore = s.players.p2.reserve
    destroySpirit(s, "p2", p2Sp.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p2.burst === null, "バースト自体は発動して解決済み")
    assert(s.players.p2.hand.length === handBefore + 2, "バースト効果本体の2ドローは発揮する")
    assert((p1Host.braveRefs ?? []).length === 1, "N2によりthenPayのフラッシュ効果は発揮されずブレイヴは残る")
    assert(s.players.p2.reserve === reserveBefore + 1, "thenPayのコストは支払われていない（破壊スピリットのコア1戻り分のみ）")
}
{
    // N2 動く：burstMagicFreeEffect（BS16-070）による無償発揮も止める
    const s = game("c018-n2-free-block")
    putSpirit(s, "p1", C018, 1)
    const p1Host = putSpirit(s, "p1", C021, 1)
    const p1Brave = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", p1Host, p1Brave, { slot: "left" })
    putSpirit(s, "p2", FREE_BURST_SRC, 3) // Lv2: burstMagicFreeEffect
    const p2Sp = putSpirit(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", BURST_MAGIC)
    destroySpirit(s, "p2", p2Sp.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert((p1Host.braveRefs ?? []).length === 1, "burstMagicFreeEffect経由の無償フラッシュ発揮もN2で止まる")
}
{
    // N2 動かない：BS39-018がいなければ同じバーストのthenPayが発揮してブレイヴを破壊する
    const s = game("c018-n2-control")
    const p1Host = putSpirit(s, "p1", C021, 1)
    const p1Brave = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", p1Host, p1Brave, { slot: "left" })
    const p2Sp = putSpirit(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", BURST_MAGIC)
    destroySpirit(s, "p2", p2Sp.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert((p1Host.braveRefs ?? []).length === 0, "BS39-018無しならthenPayのフラッシュ効果でブレイヴが破壊される")
}
{
    // N2 動かない：BS39-018がいても手札から通常のマジックとしての使用は止めない
    const s = game("c018-n2-normal-magic")
    putSpirit(s, "p1", C018, 1)
    const p1Host = putSpirit(s, "p1", C021, 1)
    const p1Brave = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", p1Host, p1Brave, { slot: "left" })
    enterOppAttackFlash(s)
    s.players.p2.hand = [BURST_MAGIC]
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `手札からの通常マジック使用は止めない: ${err}`)
    assert((p1Host.braveRefs ?? []).length === 0, "通常のマジック使用でブレイヴが破壊された")
}
{
    // e3: Lv2 相手による破壊時、ボイドからコア2個をリザーブへ
    const s = game("c018-e3")
    const sp = putSpirit(s, "p1", C018, 3) // Lv2
    const reserveBefore = s.players.p1.reserve
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.reserve === reserveBefore + 3 + 2, "Lv2破壊時でスピリットのコア3+ボイドから2個がリザーブに入る")
}

console.log("=== 3. BS39-021 丁騎士トラフ・オウル（【神速】 / 爪鳥・遊精1コスト残存） ===")
{
    // e1: 【神速】でフラッシュ召喚
    const s = game("c021-soku")
    enterOppAttackFlash(s)
    s.players.p2.hand = [C021]
    s.players.p2.reserve = 6
    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soku" }, handIndex: 0, level: 1 })
    assert(err === null, `BS39-021を【神速】召喚できる: ${err}`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C021), "BS39-021が場に出た")
}
{
    // e2: 系統「爪鳥」の自分が相手によって破壊されたとき、1コスト支払って疲労状態で残る
    const s = game("c021-revive")
    const sp = putSpirit(s, "p1", C021, 1)
    const reserveBefore = s.players.p1.reserve
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId && x.isRested), "1コスト払って疲労状態でフィールドに残った")
    assert(s.players.p1.reserve === reserveBefore - 1, "リザーブから1コスト支払われた")
}

console.log("=== 4. BS39-062 力集める翼風車 と F11（sokuPaySourceGrant match:\"shinsokuName\"） ===")
{
    // e1a / e1b: 相手のアタックステップに非合体スピリット／アルティメットのアタックでボイドから1コア
    const s = game("c062-e1")
    const nx = putNexus(s, "p2", C062, 0)
    const atkSp = putSpirit(s, "p1", VANILLA, 1)
    const atkUlt = putUltimate(s, "p1", ULT, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atkSp.instanceId }) === null, "相手の非合体スピリットがアタック")
    assert(nx.cores === 1, `非合体スピリットのアタックでボイドからコア+1（実際=${nx.cores}）`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atkUlt.instanceId }) === null, "相手のアルティメットがアタック")
    assert(nx.cores === 2, `アルティメットのアタックでボイドからコア+1（実際=${nx.cores}）`)
}
{
    // F11 動く：Lv2のとき《神速封印》（SD35-X01）の支払いにこのネクサスのコアを使える（フラッシュ）
    const s = game("c062-f11-shinsokufuin-flash")
    enterOppAttackFlash(s)
    const nx = putNexus(s, "p2", C062, 6) // Lv2
    s.players.p2.hand = [SHINSOKU_FUIN]
    s.players.p2.reserve = 1 // リザーブ不足（コスト6-軽減1+維持1=6必要）
    s.players.p2.soulCore = { zone: "trash" }
    const err = handleAction(s, "p2", {
        type: "summon",
        mode: { kind: "flashSummon", effectId: "SD35-X01-e1" },
        handIndex: 0,
        level: 1,
        paySources: [{ instanceId: nx.instanceId, count: 5 }],
    })
    assert(err === null, `BS39-062 Lv2のコアを《神速封印》の支払いに使える: ${err}`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === SHINSOKU_FUIN), "SD35-X01が召喚された")
}
{
    // F11 動く：Lv2のとき【ソウル神速】（SD31-X01）のソウルコア・維持コアにもこのネクサスのコアを使える
    const s = game("c062-f11-soulsoku")
    enterOppAttackFlash(s)
    const nx = putNexus(s, "p2", C062, 2) // Lv2（うち1個がソウルコア）
    s.players.p2.soulCore = { zone: "instance", instanceId: nx.instanceId }
    s.players.p2.hand = [SOUL_SOKU]
    s.players.p2.reserve = 0
    const err = handleAction(s, "p2", {
        type: "summon",
        mode: { kind: "soulSoku" },
        handIndex: 0,
        level: 1,
        paySources: [{ instanceId: nx.instanceId, count: 2, includeSoulCore: true }],
    })
    assert(err === null, `BS39-062 Lv2上のソウルコアと通常コアで【ソウル神速】できる: ${err}`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === SOUL_SOKU), "SD31-X01が召喚された")
}
{
    // F11 動かない：Lv1のときは《神速封印》の支払いに使えない
    const s = game("c062-f11-lv1-denied")
    enterOppAttackFlash(s)
    const nx = putNexus(s, "p2", C062, 0) // Lv1
    assert(!sokuPayableInstanceIds(s, "p2", "shinsokuName").has(nx.instanceId), "Lv1ではshinsokuName支払い元にならない")
}
{
    // F11 動かない：効果名に「神速」を含まないリザーブ限定フラッシュ召喚（BS37-026）には使えない
    const s = game("c062-f11-non-shinsoku-denied")
    enterOppAttackFlash(s)
    const nx = putNexus(s, "p2", C062, 5) // Lv2
    s.players.p2.tegamoto = [TEGAMOTO_RESERVE]
    s.players.p2.reserve = 0
    const err = handleAction(s, "p2", {
        type: "summon",
        mode: { kind: "flashSummon", effectId: "BS37-026-e1" },
        handIndex: 0,
        fromTegamoto: true,
        level: 1,
        paySources: [{ instanceId: nx.instanceId, count: 3 }],
    })
    assert(err !== null, "効果名に神速を含まないflashSummonFromHandではBS39-062のコアを使えない")
}
{
    // F11 動かない：既存の match:"soku"（BS04-033）は《神速封印》には効かない
    const s = game("c062-f11-soku-only-denied")
    const grantSp = putSpirit(s, "p1", SOKU_ONLY_GRANT, 3) // Lv2
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(sokuPayableInstanceIds(s, "p1", "soku").has(grantSp.instanceId), "BS04-033は【神速】には効く")
    assert(!sokuPayableInstanceIds(s, "p1", "shinsokuName").has(grantSp.instanceId), "BS04-033はshinsokuNameには効かない")
}

console.log("=== 5. BS39-RV010 若武者ウンピョル と F12（2体合体異魔神の片側分離→再合体） ===")
{
    // F12 動く（対話あり）：2体合体中の異魔神ブレイヴの片側だけを分離し、別の自分のスピリットへ合体する（Q6326）
    const s = game("rv010-f12-imajin", true)
    const unpyol = putSpirit(s, "p1", RV010, 1) // Lv1（e2はLv2合体時なので暴発しない）
    const hostL = putSpirit(s, "p1", C021, 1) // コスト4
    const hostR = putSpirit(s, "p1", C021, 1) // コスト4
    const hostNew = putSpirit(s, "p1", C021, 1) // コスト4（空き枠へ再合体する先）
    const imajin = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", hostL, imajin, { slot: "left" })
    attachBrave(s, "p1", hostR, imajin, { slot: "right" })
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: unpyol.instanceId }) === null, "若武者ウンピョルがアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバトル終了")
    // バトル終了時の任意発動確認（RV010-e1）
    assert(s.pendingChoice?.kind === "option", "バトル終了時の発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動を承認")
    // 合体スピリット2体（hostL / hostR）から片側を選ぶ
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(hostL.instanceId) && s.pendingChoice.candidates.includes(hostR.instanceId), "左右どちらのホストから分離するか選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: hostL.instanceId }) === null, "左のホストを選択して片側分離")
    // 分離した時点で hostR との合体は維持され、再合体先の選択待ちになる
    assert((hostL.braveRefs ?? []).length === 0, "左のホストからは分離された")
    assert((hostR.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "right"), "右のホストとの合体は維持されている")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(hostNew.instanceId) && !s.pendingChoice.candidates.includes(hostR.instanceId), "再合体先に別スピリットが選べ、残りの合体元hostRは候補外")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: hostNew.instanceId }) === null, "別スピリットへ再合体")
    assert((hostNew.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "left"), "別スピリットが左枠で合体した")
    assert((hostR.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "right"), "右のホストとの合体も維持されている")
    assert(s.players.p1.field.combinedBraves.filter((b) => b.instanceId === imajin.instanceId).length === 1, "異魔神ブレイヴの実体は1体のまま重複していない")
}
{
    // F12 動かない：再合体可能な別スピリットがいなければ再合体は起きず、もう片方との合体だけ残る
    const s = game("rv010-f12-no-recombine", true)
    const unpyol = putSpirit(s, "p1", VANILLA, 1)
    const attacker = putSpirit(s, "p1", RV010, 1) // コスト4（今回はスキップで検証）
    const hostL = putSpirit(s, "p1", C021, 1)
    const hostR = putSpirit(s, "p1", C021, 1)
    const imajin = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", hostL, imajin, { slot: "left" })
    attachBrave(s, "p1", hostR, imajin, { slot: "right" })
    assert(unpyol.cardId === VANILLA, "コスト1のスピリットは合体条件を満たさない")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動を承認")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: hostL.instanceId }) === null, "左のホストから片側分離")
    assert(s.pendingChoice?.kind === "target" && !s.pendingChoice.candidates.includes(unpyol.instanceId), "条件を満たさないコスト1は再合体候補に入らない")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "再合体をスキップ")
    assert((hostL.braveRefs ?? []).length === 0, "左は分離したまま")
    assert((hostR.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "right"), "右の合体は維持されたまま")
}
{
    // RV010-e2: 【合体時】Lv2『アタック時』手札のコスト4緑スピリット1枚を無償召喚
    const s = game("rv010-e2")
    const unpyol = putSpirit(s, "p1", RV010, 3) // Lv2
    const imajin = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", unpyol, imajin, { slot: "left" })
    s.players.p1.hand = [C021] // コスト4緑スピリット
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: unpyol.instanceId }) === null, "合体Lv2若武者ウンピョルがアタック")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C021), "手札のコスト4緑スピリット（BS39-021）が無償召喚された")
    assert(s.players.p1.reserve === reserveBefore - 1, "召喚コストは払わず維持コア1個のみ使用")
}

console.log("すべてのチェックに合格しました 🎉（part1797）")
