// smoke パート1711（BS38 u08：N2 allowImajinAttack・F15 braveStatsAs 拡張・F16 ownSpiritSummoned paidCostOnly + sameFamilyAsEventSubject）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasFamily,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instBaseCost, instCantAttack, instEffectsSuppressed, instanceSymbolCount } from "../../shared/rules"
import { validateAttack } from "../../server/src/logic/RuleValidator"

const RVX06 = "BS38-RVX06" // 天蠍神騎スコル・スピア（青・コスト5・神皇/光導/異合）
const RVX05 = "BS38-RVX05" // 魔導双神ジェミナイズ（黄・コスト6・神皇/光導/導魔）
const RV013 = "BS38-RV013" // ノーザンベアード（白・コスト3・十冠/星魂/巨獣）
const C025 = "BS38-025" // アルジェント・ヴィクセン（白・コスト3・機獣）
const C032 = "BS38-032" // メロフーリン（黄・コスト0・漂精）
const C038 = "BS38-038" // 美食の妖精カノコ（黄・コスト5・楽族）
const IMAJIN = "BS36-057" // 火魔神（赤・コスト4・異魔神/機竜・シンボル0）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RVX06).name === "天蠍神騎スコル・スピア" && getCard(RVX06).type === "spirit", "RVX06は天蠍神騎スコル・スピア")
    assert(getCard(RVX05).name === "魔導双神ジェミナイズ" && getCard(RVX05).type === "spirit", "RVX05は魔導双神ジェミナイズ")
    assert(getCard(RV013).name === "ノーザンベアード" && getCard(RV013).family.includes("十冠"), "RV013は十冠を持つノーザンベアード")
    assert(getCard(C025).name === "アルジェント・ヴィクセン" && getCard(C025).family.includes("機獣"), "C025は機獣のアルジェント・ヴィクセン")
    assert(getCard(IMAJIN).name === "火魔神" && getCard(IMAJIN).type === "brave", "IMAJINは異魔神ブレイヴの火魔神")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N2・F15（BS38-RVX06）: 動く場面（自アタックステップ・コア1以上の異魔神が変身し疲労せずターン1回アタック） ===")
{
    const s = game("rvx06-ok")
    put(s, "p1", RVX06, 4) // Lv2
    const imajin = put(s, "p1", IMAJIN, 1) // スピリット状態・コア1個
    const enemy = put(s, "p2", RVX05, 1) // 相手コスト6（コスト10以下なので破壊対象）

    // メインステップ中はまだ変身しない
    assert(instBaseCost(imajin) === 4, "メインステップ中は異魔神のコストが元の4のまま")
    assert(instCantAttack(s, "p1", imajin), "メインステップ中は異魔神はアタック不可")

    // アタックステップへ移行
    s.phase = "attack"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)

    assert(instEffectsSuppressed(imajin), "自アタックステップ中、異魔神のブレイヴ効果は無効化される")
    assert(instBaseCost(imajin) === 10, "異魔神のコストが10として扱われる")
    assert(spiritHasFamily(s, "p1", imajin, "神皇"), "異魔神の系統が神皇として扱われる")
    assert(effectiveBp(s, "p1", imajin) === 20000, "異魔神のBPが20000として扱われる")
    assert(instanceSymbolCount(imajin) === 0, "symbolCount 省略のためシンボルは与えられない（0のまま）")

    // サーバーと画面（viewFor）の双方が同じ instCantAttack でアタック可能と判定
    const v1 = viewFor(s, { kind: "player", pid: "p1" })
    const imajinView = v1.players.p1.field.spirits.find((sp) => sp.instanceId === imajin.instanceId)!
    assert(!instCantAttack(s, "p1", imajin) && !instCantAttack(v1, "p1", imajinView), "サーバー・画面ともアタック可能")
    assert(validateAttack(s, "p1", imajin.instanceId) === null, "validateAttack が異魔神のアタックを受理する")

    // 1回目のアタック宣言 → 疲労せず、RVX06-2 でコスト10以下の相手スピリットを破壊
    const err1 = handleAction(s, "p1", { type: "attack", instanceId: imajin.instanceId })
    assert(err1 === null, `1回目のアタックが通る: ${String(err1)}`)
    assert(!imajin.isRested, "異魔神は疲労せずにアタックする")
    assert(imajin.attackedThisTurn === true, "attackedThisTurn が立つ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy.instanceId), "神皇コスト10のアタックでRVX06-2が誘発し相手コスト6を破壊")

    // フラッシュを閉じてバトル終了（ライフで受ける）
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.battle === null, "バトルが終了している")

    // 同一ターン2回目のアタックは不可（サーバー・画面とも一致）
    const v2 = viewFor(s, { kind: "player", pid: "p1" })
    const imajinView2 = v2.players.p1.field.spirits.find((sp) => sp.instanceId === imajin.instanceId)!
    assert(instCantAttack(s, "p1", imajin) && instCantAttack(v2, "p1", imajinView2), "2回目はサーバー・画面ともアタック不可")
    assert(validateAttack(s, "p1", imajin.instanceId) !== null, "validateAttack が2回目のアタックを拒否する")
}

console.log("=== 2. N2・F15（BS38-RVX06）: 動かない場面（コア0・相手ターン・合体中） ===")
{
    const s = game("rvx06-ng")
    put(s, "p1", RVX06, 1)
    const zeroCore = put(s, "p1", IMAJIN, 0) // コア0の異魔神
    const host = put(s, "p1", VANILLA, 1)
    const combinedImajin = createInstance(IMAJIN, s.turn, 1)
    combinedImajin.braveCombined = true
    host.braveRefs = [{ slot: "left", instanceId: combinedImajin.instanceId }]
    s.players.p1.field.combinedBraves.push(combinedImajin)

    // 自分のアタックステップでもコア0は変身しない・合体中も変身しない
    s.phase = "attack"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(zeroCore.braveStatsAsContinuous === undefined && instBaseCost(zeroCore) === 4, "コア0の異魔神は変身しない")
    assert(instCantAttack(s, "p1", zeroCore), "コア0の異魔神はアタックできない")
    assert(combinedImajin.braveStatsAsContinuous === undefined, "合体中の異魔神は変身しない")

    // コアを1個にしても、相手のアタックステップでは変身しない
    zeroCore.cores = 1
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(zeroCore.braveStatsAsContinuous === undefined && instBaseCost(zeroCore) === 4, "相手のアタックステップでは変身しない")
    assert(!instEffectsSuppressed(zeroCore), "相手のアタックステップでは効果無効にならない")
}

console.log("=== 3. F16（BS38-RVX05）: 動く場面（有償召喚で共通系統を持つ手札スピリットを対話選択で無償召喚・連鎖しない） ===")
{
    const s = game("rvx05-ok", true)
    put(s, "p1", RVX05, 2) // Lv2
    s.players.p1.hand = [RVX06, RVX05, RVX06, C025] // 0: 召喚する神皇(RVX06) / 1: 同じ神皇(RVX05) / 2: 同じ神皇(RVX06) / 3: 共通系統なし(C025)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `通常召喚が通る: ${String(err)}`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", `手札の無償召喚の選択待ちになる（実際:${s.pendingChoice?.kind}）`)
    // 残った手札 [RVX05(0), RVX06(1), C025(2)] のうち共通系統を持つ RVX05(0)・RVX06(1) のみ候補（C025(2) は含まれない）
    assert(
        s.pendingChoice?.cardIndices?.length === 2 &&
            s.pendingChoice.cardIndices.includes(0) &&
            s.pendingChoice.cardIndices.includes(1) &&
            !s.pendingChoice.cardIndices.includes(2),
        `共通系統を持つカードのみ候補になる: ${JSON.stringify(s.pendingChoice?.cardIndices)}`,
    )
    const pickErr = handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(pickErr === null, `候補の選択が通る: ${String(pickErr)}`)
    // 維持コアの選択待ちがあれば先頭（1個）で応答
    if (s.pendingChoice && s.pendingChoice.options?.[0]) {
        const coreErr = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
        assert(coreErr === null, `コア数選択が通る: ${String(coreErr)}`)
    }
    const rvx06Count = s.players.p1.field.spirits.filter((sp) => sp.cardId === RVX06).length
    assert(rvx06Count === 2, `有償召喚＋無償召喚でスコル・スピアが2体並ぶ（実際:${rvx06Count}）`)
    assert(s.pendingChoice === null, "無償召喚分は paidCostOnly で連鎖誘発しない")
}

console.log("=== 4. F16（BS38-RVX05）: 動かない場面（無償召喚では誘発しない・共通系統なしは不発） ===")
{
    // 4a: 共通系統を持つカードが手札に無いとき（C025のみ）は誘発しても選択待ちにならない
    const s1 = game("rvx05-nomatch", true)
    put(s1, "p1", RVX05, 2)
    s1.players.p1.hand = [RV013, C025]
    const err = handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `通常召喚が通る: ${String(err)}`)
    assert(s1.pendingChoice === null, "共通系統を持つカードが手札に無ければ選択待ちにならず不発")
    assert(s1.players.p1.hand.length === 1 && s1.players.p1.hand[0] === C025, "共通系統のない C025 は手札に残る")

    // 4b: RVX05-1 の無償召喚（paidCost=false）で十冠を出しても RVX05-2 は誘発しない
    const s2 = game("rvx05-free", false)
    put(s2, "p1", RVX05, 2) // すでに場に Lv2 の RVX05 がいる
    // 手札に [RVX05(召喚してe1で無償召喚する), RV013(無償召喚対象), RV013(もし連鎖すれば出るはずの3枚目)]
    s2.players.p1.hand = [RVX05, RV013, RV013]
    // まず2体目の RVX05 を召喚する（RVX05 自身は神皇なので1体目の RVX05-2 も誘発するが、手札の RV013 とは系統が違うため RVX05-2 からは RV013 が出ない）
    // → RVX05-1 の無償召喚で RV013 が出たとき、その RV013 は無償召喚なので 2枚目の RV013 を連鎖召喚しないことを確認
    s2.players.p1.deck = Array.from({ length: 40 }, () => C025) // ドローで関係ない札を引く
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const rv013Count = s2.players.p1.field.spirits.filter((sp) => sp.cardId === RV013).length
    assert(rv013Count === 1, `無償召喚された十冠では RVX05-2 が誘発せず1体のみ出る（実際:${rv013Count}）`)
}

console.log("=== 5. 既存部品の念押し（BS38-038 漂精1体につき+1ドロー / BS38-RV013 ブロック時コア増加とターン1回復） ===")
{
    const s = game("kanoko-draw", false)
    put(s, "p1", C032, 1) // 漂精 1体目
    put(s, "p1", C032, 1) // 漂精 2体目
    s.players.p1.hand = [C038]
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(deckBefore - s.players.p1.deck.length === 3, `基本1枚＋漂精2体＝3枚ドロー（実際:${deckBefore - s.players.p1.deck.length}）`)
}
{
    const s = game("rv013-block", false)
    const nb = put(s, "p2", RV013, 1) // 防御側：ノーザンベアード（Lv1 BP4000）
    const atk1 = put(s, "p1", VANILLA, 1) // 攻撃側1（BP1000）
    const atk2 = put(s, "p1", VANILLA, 1) // 攻撃側2（BP1000）
    s.phase = "attack"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)

    // 1回目のブロック：コア+1（1→2）かつ回復する
    handleAction(s, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: nb.instanceId })
    assert(nb.cores === 2, `1回目のブロックでボイドからコア+1（実際:${nb.cores}）`)
    assert(!nb.isRested, "1回目のブロックでターン1回の回復が効く")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.battle === null, "1回目のバトル終了")

    // 2回目のブロック：コア+1（2→3）は引き続きできるが、回復はターン1回済みなので疲労のまま
    handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: nb.instanceId })
    assert(nb.cores === 3, `2回目のブロックでもボイドからコア+1できる（実際:${nb.cores}）`)
    assert(nb.isRested, "2回目のブロックでは回復せず疲労のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1711）")
