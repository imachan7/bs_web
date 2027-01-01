// smoke パート2412（SD57-X02 天魔王ゴッド・ゼクス -影ノ型-：【天魔・影武者】・docs/design/TENMA_KAGEMUSHA.md 全行・Q17274〜Q17293・Q30243・Q30256）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { TENMA_ONLY_SELF_LABEL, TENMA_OPP_TO_SELF_LABEL, canTurnOpponentToSelf } from "../../server/src/logic/kagemusha"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import { instanceSymbolCount } from "../../shared/rules"

const KAGE = "SD57-X02" // 天魔王ゴッド・ゼクス -影ノ型-（赤紫緑白黄青・コスト4・軽減赤紫白・系統：魔影）
const TENMAO = "SD57-RV001" // 天魔王ゴッド・ゼクス -零ノ型-（紫・コスト4・系統：天魔王）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const GREEN_SP = "BS01-050" // 緑のスピリット
const DIRECT_ATK = "BS01-037" // Lv2-3 疲労相手スピリット指定アタック持ち
const ARMOR_RED = "BS17-035" // 金剛戦艦ドレッドノーグ（Lv1-2【重装甲：赤/紫】）
const BY_OPP_DESTROY = "BS22-038" // 自分の緑スピリットが相手によって破壊されたときライフ+1
const TENSHU = "BS32-066" // 天守ドッグ（【影武者】疲労無償化ネクサス）
const TAIKOON = "BS32-X04" // 機巧大将軍タイクーン（【影武者】条件緩和）
const KOFINX = "BS46-058" // 子フィンクス（期間の書かれていない継続 BP-1000）
const NO_EFFECT_SUMMON = "BS12-072" // メインステップ効果召喚禁止ネクサス
const MAGNAMIZER = "BS38-X02" // 獄土の四魔卿マグナマイザー（TUトリガー）
const FENRIG = "BS43-X04" // 闇輝石六将 機械獣神フェンリグ（Sバースト keepAndReturnRest）
const GRAN_TERRACE = "BS51-X01" // 天照龍神グラン・テラス（【天照界放：1】）
const AMATERASU = "BS51-X08" // 創界神アマテラス
const FEDERMA = "BS52-045" // ドルイドの姫フェデルマ（symbolsZeroForPid・ゲーム中1回）
const MAGIC_DESTROY = "BS14-094" // フラッシュ：BP6000以下の相手スピリット1体破壊

console.log("=== 前提: カードの機械確認 ===")
{
    const kage = getCard(KAGE)
    assert(kage.name === "天魔王ゴッド・ゼクス -影ノ型-", "SD57-X02 のカード名")
    assert(kage.colors.length === 6, "SD57-X02 は6色")
    assert(kage.cost === 4 && kage.reduction.length === 3, "SD57-X02 はコスト4・軽減3")
    assert(kage.family.includes("魔影") && !kage.family.includes("天魔王"), "SD57-X02 は系統：魔影（天魔王を持たない）")
    assert(getCard(TENMAO).family.includes("天魔王"), "SD57-RV001 は系統：天魔王")
    assert(getCard(MAGNAMIZER).type === "ultimate", "BS38-X02 はアルティメット")
    assert(getCard(FENRIG).name.includes("フェンリグ"), "BS43-X04 はフェンリグ")
    assert(getCard(GRAN_TERRACE).name === "天照龍神グラン・テラス", "BS51-X01 はグラン・テラス")
    assert(getCard(FEDERMA).name === "ドルイドの姫フェデルマ", "BS52-045 はフェデルマ")
    assert(getCard(KOFINX).name === "子フィンクス", "BS46-058 は子フィンクス")
}

function setup(seed: string, phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = phase
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

// 【天魔・影武者】の提示→支払い→コア置き→①②選択まで進める補助
function playTenmaPrompt(s: GameState, holder: PlayerId, mode: "onlySelf" | "oppToSelf", presentSecond = false): void {
    assert(s.pendingChoice !== null && s.pendingChoice.pid === holder, "【天魔・影武者】の提示確認が出る")
    assert(s.pendingChoice!.sourceCardId !== undefined, "選択待ちに sourceCardId が渡っている")
    const opt = s.pendingChoice!.options?.find((o) => o.includes("【天魔・影武者】"))
    assert(opt !== undefined, "選択肢に【天魔・影武者】がある")
    if (opt === undefined) return
    act(s, holder, { type: "resolveChoice", option: opt })
    // 追加提示の確認（2枚目があるとき）
    if (s.pendingChoice?.kagemusha?.stage === "addMore") {
        if (presentSecond) {
            const addOpt = s.pendingChoice.options?.find((o) => o.includes("【天魔・影武者】"))
            assert(addOpt !== undefined, "2枚目の追加提示選択肢がある")
            if (addOpt !== undefined) act(s, holder, { type: "resolveChoice", option: addOpt })
            if (s.pendingChoice?.kagemusha?.stage === "addMore") act(s, holder, { type: "resolveChoice" })
        } else {
            act(s, holder, { type: "resolveChoice" })
        }
    }
    // コスト支払い・コア配置の確認を済ませる
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const p = s.pendingChoice
        if (p.kagemusha?.stage === "tenmaMode") break
        if (p.pid !== holder) break
        if (p.kind === "option" && p.options && p.options.length > 0) {
            act(s, holder, { type: "resolveChoice", option: p.options[0]! })
        } else {
            break
        }
    }
    if (s.pendingChoice?.kagemusha?.stage === "tenmaMode") {
        assert(s.pendingChoice.sourceCardId === KAGE && s.pendingChoice.effectDefId === "SD57-X02-e1", "①②選択待ちに SD57-X02 の sourceCardId と effectDefId が渡っている")
        const want = mode === "onlySelf" ? TENMA_ONLY_SELF_LABEL : TENMA_OPP_TO_SELF_LABEL
        assert(s.pendingChoice.options?.includes(want) === true, `①②選択肢に「${want}」がある`)
        act(s, holder, { type: "resolveChoice", option: want })
    }
}

console.log("=== 1. Q17274 ①：コスト支払い（軽減あり）で召喚し、対象をこのスピリットのみにする ===")
{
    const s = setup("q17274-1")
    const src = putOnField(s, "p1", VANILLA, 1)
    const tenmao = putOnField(s, "p2", TENMAO, 1) // 紫シンボル1つ→軽減1でコスト3
    s.players.p2.hand = [KAGE]
    s.players.p2.reserve = 5 // 軽減1で支払い3＋維持1＝4コアで召喚可能

    resolveAction(s, "p1", src, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    playTenmaPrompt(s, "p2", "onlySelf")
    assert(s.pendingChoice === null, "①解決後に選択待ちは残らない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "天魔王は破壊されずに残る")
    assert(s.players.p2.trashCards.includes(KAGE), "召喚した影ノ型が代わりに破壊された")
    assert(s.players.p2.trashCores === 3, "紫シンボル1つで軽減され3コスト支払った")
}

console.log("=== 2. Q17274 ②：「相手」を「自分」に変更し、効果を発揮した側が自分のスピリットを選びなおす ===")
{
    const s = setup("q17274-2")
    const p1a = putOnField(s, "p1", VANILLA, 1)
    const p1b = putOnField(s, "p1", VANILLA, 1)
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE]

    resolveAction(s, "p1", p1a, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    playTenmaPrompt(s, "p2", "oppToSelf")
    // p1 が自分のスピリット2体から選びなおす
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "target", "効果を発揮した側（p1）が対象を選びなおす")
    assert(s.pendingChoice!.candidates.includes(p1a.instanceId) && s.pendingChoice!.candidates.includes(p1b.instanceId), "候補は p1 自身のスピリット")
    act(s, "p1", { type: "resolveChoice", instanceId: p1b.instanceId })
    assert(s.pendingChoice === null, "選びなおし後に解決完了")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === p1b.instanceId), "p1 が選んだ自分のスピリットが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "p2 の天魔王は残る")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === KAGE), "召喚した影ノ型も残る")
}

console.log("=== 3. Q17274 補助不適用：BS32-066（天守ドッグ）と BS32-X04（タイクーン）は効かない ===")
{
    const s = setup("q17274-no-assist")
    const src = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p2", TENMAO, 1)
    const tenshu = putOnField(s, "p2", TENSHU, 1)
    putOnField(s, "p2", TAIKOON, 1) // 主君・家臣緩和は【影武者】専用
    s.players.p2.hand = [KAGE]
    s.players.p2.reserve = 10

    resolveAction(s, "p1", src, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    const opt = s.pendingChoice!.options?.find((o) => o.includes("【天魔・影武者】"))!
    act(s, "p2", { type: "resolveChoice", option: opt })
    // 天守ドッグの疲労無償化確認（stage: "freePay"）は出ず、直接通常召喚される
    assert(s.pendingChoice?.kagemusha?.stage !== "freePay", "BS32-066 の無償召喚確認は出ない")
    assert(!tenshu.isRested, "天守ドッグは疲労していない")

    // 天魔王がいない場（主君のみ）ではタイクーンがいても【天魔・影武者】は出ない
    const s2 = setup("q17274-no-taikoon")
    const src2 = putOnField(s2, "p1", VANILLA, 1)
    putOnField(s2, "p2", TAIKOON, 1) // 系統：家臣・武装（天魔王ではない）
    s2.players.p2.hand = [KAGE]
    resolveAction(s2, "p1", src2, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s2.pendingChoice === null, "BS32-X04 の条件緩和は【天魔・影武者】に効かない")
}

console.log("=== 4. Q17275：【重装甲】を持つ発揮元には②が使えず①のみ ===")
{
    const s = setup("q17275")
    const armorSrc = putOnField(s, "p1", ARMOR_RED, 1) // 【重装甲：赤/紫】→6色の影ノ型の効果を受けない
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE]

    resolveAction(s, "p1", armorSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    const opt = s.pendingChoice!.options?.find((o) => o.includes("【天魔・影武者】"))!
    act(s, "p2", { type: "resolveChoice", option: opt })
    // 召喚時のコア配置・支払いがあれば進めるが、tenmaMode（①②選択）は出ない
    let sawTenmaMode = false
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const p = s.pendingChoice
        if (p.kagemusha?.stage === "tenmaMode") { sawTenmaMode = true; break }
        if (p.pid !== "p2") break
        if (p.kind === "option" && p.options && p.options.length > 0) act(s, "p2", { type: "resolveChoice", option: p.options[0]! })
        else break
    }
    assert(!sawTenmaMode && s.pendingChoice === null, "②が使えないため選択待ちは出ず①が自動適用される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "①により天魔王は残る")
    assert(s.players.p2.trashCards.includes(KAGE), "①により召喚した影ノ型が破壊された")
}

console.log("=== 5. Q17276：「その後」の別タイミングには②が及ばず、2段目で再び使える ===")
{
    const s = setup("q17276")
    const src = putOnField(s, "p1", VANILLA, 1)
    const p1b = putOnField(s, "p1", VANILLA, 1)
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE, KAGE]
    s.players.p2.reserve = 12

    resolveAction(s, "p1", src, {
        type: "sequence",
        actions: [
            { type: "destroy", count: 1, filter: { maxBp: 10000 } },
            { type: "destroy", count: 1, filter: { maxBp: 10000 } },
        ],
    })
    // 1段目：影ノ型1枚目で②を選択（追加提示はしない）
    playTenmaPrompt(s, "p2", "oppToSelf", false)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "1段目：p1 が自分のスピリットを選ぶ")
    act(s, "p1", { type: "resolveChoice", instanceId: p1b.instanceId })
    // 2段目：「その後」は相手（p2）のまま！p2 の場には天魔王と影ノ型がいるので p1 が対象を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "target", "2段目は opponentIsSelf が引き継がれず p2 の場を対象にする")
    assert(s.pendingChoice!.candidates.includes(tenmao.instanceId), "2段目の候補に p2 の天魔王がある")
    act(s, "p1", { type: "resolveChoice", instanceId: tenmao.instanceId })
    // 2段目で再び手札の2枚目の影ノ型が提示できる
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "2段目で再び【天魔・影武者】が使える")
    playTenmaPrompt(s, "p2", "onlySelf", false)
    assert(s.pendingChoice === null, "2段目も解決完了")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "天魔王は生き残る")
}

console.log("=== 6. Q17277 & Q17291：「〜できる」はやめられず、「2体まで」は可能な限り多く選ぶ ===")
{
    const s = setup("q17277-q17291")
    const p1a = putOnField(s, "p1", VANILLA, 1)
    const p1b = putOnField(s, "p1", VANILLA, 1)
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE]

    // 「相手のスピリット2体まで破壊」
    resolveAction(s, "p1", p1a, { type: "destroy", count: 2, upTo: true, filter: { maxBp: 10000 } })
    // 最初に p1 が p2 の天魔王を選ぶ
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "最初の対象選択")
    act(s, "p1", { type: "resolveChoice", instanceId: tenmao.instanceId })
    // p2 が②を選ぶ
    playTenmaPrompt(s, "p2", "oppToSelf")
    // upTo が外れているため、p1 の場に2体いると2体とも破壊され（スキップ不可）、選択待ちも残らない
    assert(s.pendingChoice === null, "p1 の2体が可能な限り多く（2体とも）破壊される")
    assert(s.players.p1.field.spirits.length === 0, "p1 のスピリット2体が両方破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "p2 の天魔王は無事")
}

console.log("=== 7. Q17278：破壊の帰属は変わらない（「相手による破壊時」は発揮しない） ===")
{
    const s = setup("q17278")
    const watcher = putOnField(s, "p1", BY_OPP_DESTROY, 1) // 自分の緑スピリットが相手によって破壊されたときライフ+1
    const green = putOnField(s, "p1", GREEN_SP, 1)
    putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE]
    const lifeBefore = s.players.p1.life

    resolveAction(s, "p1", watcher, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    playTenmaPrompt(s, "p2", "oppToSelf")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "p1 が自分のスピリットを選ぶ")
    act(s, "p1", { type: "resolveChoice", instanceId: green.instanceId })
    assert(s.pendingChoice === null, "相手による破壊時の任意確認すら出ない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === green.instanceId), "緑スピリットは破壊された")
    assert(s.players.p1.life === lifeBefore, "自分の効果による破壊なのでライフは増えない")
}

console.log("=== 8. Q17279：2枚同時提示できるが、2枚目は条件を満たせず手札に戻る ===")
{
    const s = setup("q17279")
    const src = putOnField(s, "p1", VANILLA, 1)
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE, KAGE]
    s.players.p2.reserve = 12

    resolveAction(s, "p1", src, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    playTenmaPrompt(s, "p2", "onlySelf", true)
    assert(s.pendingChoice === null, "2枚目を召喚せずに完了")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === KAGE, "2枚目の影ノ型は手札に残っている")
    assert(s.players.p2.trashCards.filter((id) => id === KAGE).length === 1, "1枚目だけが召喚されて破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "天魔王は残る")
}

console.log("=== 9. Q17280：アタック宣言の指定（①は影ノ型に付け替え、②は通常アタックになる） ===")
{
    // ① 対象を影ノ型のみにする
    const s1 = setup("q17280-1", "attack")
    const atk1 = putOnField(s1, "p1", DIRECT_ATK, 3) // Lv2-3 疲労相手スピリット指定アタック
    const tenmao1 = putOnField(s1, "p2", TENMAO, 1)
    tenmao1.isRested = true
    s1.players.p2.hand = [KAGE]

    act(s1, "p1", { type: "attack", instanceId: atk1.instanceId, targetSpiritInstanceId: tenmao1.instanceId })
    playTenmaPrompt(s1, "p2", "onlySelf")
    const kageInst1 = s1.players.p2.field.spirits.find((x) => x.cardId === KAGE)
    assert(kageInst1 !== undefined, "影ノ型が召喚された")
    assert(
        s1.battle?.directed === true &&
            (s1.battle.directedTargetInstanceId === kageInst1!.instanceId || s1.battle.blockerInstanceId === kageInst1!.instanceId),
        "①で指定アタック先が影ノ型に変わった",
    )

    // ② 通常のアタックになる
    const s2 = setup("q17280-2", "attack")
    const atk2 = putOnField(s2, "p1", DIRECT_ATK, 3)
    const tenmao2 = putOnField(s2, "p2", TENMAO, 1)
    tenmao2.isRested = true
    s2.players.p2.hand = [KAGE]

    act(s2, "p1", { type: "attack", instanceId: atk2.instanceId, targetSpiritInstanceId: tenmao2.instanceId })
    playTenmaPrompt(s2, "p2", "oppToSelf")
    assert(s2.battle !== null && s2.battle.directed === false && s2.battle.directedTargetInstanceId === undefined, "②で指定先が無くなり通常のアタックになった")
}

console.log("=== 10. Q17281 & Q17282（BS38-X02 実カード）：マグナマイザー消滅でもダブル/トリプルヒット同時発揮 ===")
{
    const s = setup("q17281-q17282", "attack")
    const magna = putOnField(s, "p1", MAGNAMIZER, 2) // コスト8、コア2個（2個取ると消滅）
    const p1Other = putOnField(s, "p1", VANILLA, 6) // 残り4個を取る先
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA] // 3枚（トリプルヒットで2枚ランダム破棄される）
    const p1LifeBefore = s.players.p1.life
    const tenmao = putOnField(s, "p2", TENMAO, 3)
    s.players.p2.hand = [KAGE]
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // コスト1×3→必ずトリプルヒット

    act(s, "p1", { type: "attack", instanceId: magna.instanceId })
    // まず p2 の天魔王が対象になって【天魔・影武者】が聞かれる（1体だけなので自動対象→settleTargets）
    playTenmaPrompt(s, "p2", "oppToSelf")
    // p1 が自分のスピリットからコア6個（2×3）を選ぶ：最初にマグナマイザーから2個取って消滅させ、残りを p1Other から取る
    for (let i = 0; i < 15 && s.pendingChoice; i++) {
        const p = s.pendingChoice
        assert(p.pid === "p1", "コア除去の再選択は p1")
        if (p.kind === "target") {
            const pick = p.candidates.includes(magna.instanceId) ? magna.instanceId : p1Other.instanceId
            act(s, "p1", { type: "resolveChoice", instanceId: pick })
        } else if (p.kind === "option" && p.options && p.options.length > 0) {
            act(s, "p1", { type: "resolveChoice", option: p.options[0]! })
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "マグナマイザーのトリプルヒットすべて解決完了")
    assert(!s.players.p1.field.ultimates.some((x) => x.instanceId === magna.instanceId), "マグナマイザー自身がコア0で消滅した")
    assert(s.players.p1.life === p1LifeBefore - 1, "Q17282：マグナマイザーが消滅してもダブルヒットで p1 のライフが1減る")
    assert(s.players.p1.hand.length === 1, "Q17281・Q17282：トリプルヒットで p1 の手札が2枚ランダム破棄された")
    assert(tenmao.cores === 3, "p2 の天魔王のコアは減っていない")
}

console.log("=== 11. Q17283 & Q17284（BS43-X04 実カード）：フェンリグの指定側/非指定側・条件見直し無し・耐性時は不可 ===")
{
    // (a) 指定された側（kept）に天魔王がいて②を選ぶ→p1 の手札が6枚未満でも条件を見直さず p1 が自分の4枚を指定
    const s = setup("q17283-kept")
    const p1a = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA] // p1 手札は2枚（6枚未満）
    s.players.p1.burst = FENRIG
    s.players.p1.burstSet = true
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚

    activateBurstCard(s, "p1", FENRIG, "set")
    // バースト召喚のコア選択があれば進める
    while (answerCoreLevel(s, "p1")) {}
    // フェンリグの4枚指定：最初に p2 の天魔王を指定する
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "フェンリグの4枚指定が出る")
    act(s, "p1", { type: "resolveChoice", instanceId: tenmao.instanceId })
    // 残り3枚は手札から指定
    for (let i = 0; i < 3 && s.pendingChoice && s.pendingChoice.pid === "p1"; i++) {
        const handOpt = s.pendingChoice.options?.find((o) => o.startsWith("hand:")) ?? s.pendingChoice.options?.[0]
        if (handOpt !== undefined) act(s, "p1", { type: "resolveChoice", option: handOpt })
    }
    // 2a（kept）で p2 に【天魔・影武者】が聞かれる！②を選ぶ
    playTenmaPrompt(s, "p2", "oppToSelf")
    // Q17284：p1 の手札は6枚未満だが条件は見直さず、p1 の手札2+場2（p1a + フェンリグ）=4枚なので全残しで完了（または選択が出る）
    for (let i = 0; i < 10 && s.pendingChoice && s.pendingChoice.pid === "p1"; i++) {
        if (s.pendingChoice.orderPick) {
            act(s, "p1", { type: "resolveChoice", order: s.pendingChoice.orderPick.keys })
        } else if (s.pendingChoice.candidates.length > 0) {
            act(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
        } else if (s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "Q17284：p1 側への選びなおしが完了")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "p2 の天魔王は残る")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === p1a.instanceId), "p1 のカードが指定対象になった")

    // (b) 指定されなかった側（rest）に天魔王がいて②を選べる
    const s2 = setup("q17283-rest")
    putOnField(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    s2.players.p1.burst = FENRIG
    s2.players.p1.burstSet = true
    const tenmao2 = putOnField(s2, "p2", TENMAO, 1)
    s2.players.p2.hand = [KAGE, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]

    activateBurstCard(s2, "p1", FENRIG, "set")
    while (answerCoreLevel(s2, "p1")) {}
    // 4枚すべて手札から指定（天魔王は指定しない）
    for (let i = 0; i < 4 && s2.pendingChoice && s2.pendingChoice.pid === "p1"; i++) {
        const opt = s2.pendingChoice.options?.find((o) => o.startsWith("hand:"))
        assert(opt !== undefined, "手札の選択肢がある")
        if (opt !== undefined) act(s2, "p1", { type: "resolveChoice", option: opt })
    }
    // 2b（rest）で天魔王が戻される対象に含まれるため【天魔・影武者】が出る！
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p2", "Q17283：指定されなかった天魔王でも【天魔・影武者】が使える")
    playTenmaPrompt(s2, "p2", "oppToSelf")
    for (let i = 0; i < 10 && s2.pendingChoice && s2.pendingChoice.pid === "p1"; i++) {
        if (s2.pendingChoice.orderPick) act(s2, "p1", { type: "resolveChoice", order: s2.pendingChoice.orderPick.keys })
        else if (s2.pendingChoice.candidates.length > 0) act(s2, "p1", { type: "resolveChoice", instanceId: s2.pendingChoice.candidates[0]! })
        else if (s2.pendingChoice.options && s2.pendingChoice.options.length > 0) act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options[0]! })
        else break
    }
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === tenmao2.instanceId), "p2 の天魔王はデッキに戻らず残る")
}

console.log("=== 12. Q17285 & Q17286（BS51-X01 実カード）：グラン・テラス効果無効で自身回復せず＆モード選び直し不可 ===")
{
    const s = setup("q17285-q17286", "attack")
    const gran = putOnField(s, "p1", GRAN_TERRACE, 1)
    putOnField(s, "p1", AMATERASU, 2)
    const p1Other = putOnField(s, "p1", VANILLA, 1)
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE]

    act(s, "p1", { type: "attack", instanceId: gran.instanceId })
    // 【天照界放：1】コアを置く確認→はい
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.confirm === true, "天照界放のコア置き確認")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 戻す1体＝tenmao が自動選定→p2 に【天魔・影武者】が出る
    playTenmaPrompt(s, "p2", "oppToSelf")
    // Q17286：モードを選びなおす確認（BP20000以下破壊など）は出ず、直接 p1 のスピリットを戻す対象選択が出る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "target", "Q17286：モードは選びなおせず、p1 がデッキの下に戻す自分のスピリットを選ぶ")
    act(s, "p1", { type: "resolveChoice", instanceId: p1Other.instanceId })
    assert(s.pendingChoice === null, "解決完了")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === p1Other.instanceId), "p1 のスピリットがデッキの下に戻った")
    assert(gran.timedEffectsDisabled === true, "Q17285：グラン・テラス自身の効果が無効になった")
    assert(gran.isRested === true, "Q17285：効果を失ったため「そうしたとき、このスピリットは回復する」は解決せず疲労のまま")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "p2 の天魔王は無事")
}

console.log("=== 13. Q17287（BS52-045 実カード）：フェデルマ②で自分シンボル0＋ゲーム中1回消費済み、①で影ノ型のみシンボル0 ===")
{
    const s = setup("q17287")
    const p1Sp = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [FEDERMA, FEDERMA]
    s.players.p1.trashCards = [FEDERMA, FEDERMA, FEDERMA] // 導魔3枚
    s.players.p1.reserve = 15
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p2.hand = [KAGE]

    // 1体目のフェデルマ召喚→「シンボルを0にする」モード選択
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "option", "フェデルマのモード選択")
    const symMode = s.pendingChoice!.options!.find((o) => o.includes("シンボルを0"))!
    act(s, "p1", { type: "resolveChoice", option: symMode })
    // 支払い確認→導魔3枚除外の選択を済ませる
    if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option" && s.pendingChoice.options?.[0] !== undefined) {
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    for (let i = 0; i < 3 && s.pendingChoice && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "card"; i++) {
        act(s, "p1", { type: "resolveChoice", cardIndex: i })
    }
    // p2 に【天魔・影武者】が出る→②を選ぶ
    playTenmaPrompt(s, "p2", "oppToSelf")
    assert(s.pendingChoice === null, "フェデルマ②の解決完了")
    assert(instanceSymbolCount(p1Sp) === 0, "Q17287：p1 自身のスピリットのシンボルが0になった")
    assert(instanceSymbolCount(tenmao) >= 1, "p2 の天魔王のシンボルは0にならない")

    // 2体目のフェデルマを召喚しても「シンボルを0にする」はゲーム中1回消費済みで選べない
    s.players.p1.trashCards = [FEDERMA, FEDERMA, FEDERMA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    // 選択肢がドロー1択になり自動解決（またはシンボル0の選択肢が無い）
    if (s.pendingChoice?.kind === "option") {
        assert(!s.pendingChoice.options?.some((o) => o.includes("シンボルを0")), "Q17287：2体目ではシンボル0を選べない")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(s.pendingChoice === null, "2体目の召喚時効果も解決完了")

    // ①を選んだ場合は影ノ型のみシンボル0になる
    const s1 = setup("q17287-onlySelf")
    s1.players.p1.hand = [FEDERMA]
    s1.players.p1.trashCards = [FEDERMA, FEDERMA, FEDERMA]
    const tenmao1 = putOnField(s1, "p2", TENMAO, 1)
    s1.players.p2.hand = [KAGE]
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const symMode1 = s1.pendingChoice!.options!.find((o) => o.includes("シンボルを0"))!
    act(s1, "p1", { type: "resolveChoice", option: symMode1 })
    if (s1.pendingChoice?.pid === "p1" && s1.pendingChoice.kind === "option" && s1.pendingChoice.options?.[0] !== undefined) {
        act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options[0] })
    }
    for (let i = 0; i < 3 && s1.pendingChoice && s1.pendingChoice.pid === "p1" && s1.pendingChoice.kind === "card"; i++) {
        act(s1, "p1", { type: "resolveChoice", cardIndex: 0 })
    }
    playTenmaPrompt(s1, "p2", "onlySelf")
    const kageInst = s1.players.p2.field.spirits.find((x) => x.cardId === KAGE)!
    assert(instanceSymbolCount(kageInst) === 0, "①で召喚した影ノ型のみシンボル0")
    assert(instanceSymbolCount(tenmao1) >= 1, "①では天魔王のシンボルは0にならない")
}

console.log("=== 14. Q17292 & Q17293：アルティメットには②可／バースト状態・創界神・創界石には②不可（①は可） ===")
{
    // Q17292：アルティメットの効果には②可
    const sUlt = setup("q17292")
    const ult = putOnField(sUlt, "p1", MAGNAMIZER, 1)
    putOnField(sUlt, "p2", TENMAO, 1)
    assert(
        canTurnOpponentToSelf(sUlt, {
            actorPid: "p1",
            selfInstanceId: ult.instanceId,
            sourceCardId: MAGNAMIZER,
            effectSource: { type: "ultimate", instanceId: ult.instanceId },
            holder: "p2",
            tenmaCardId: KAGE,
        }) === true,
        "Q17292：アルティメットの効果には②が使える",
    )

    // Q17293：バースト状態のバースト効果には②不可（①は可）
    const sBurst = setup("q17293-burst")
    sBurst.players.p1.burst = MAGIC_DESTROY
    sBurst.players.p1.burstSet = true
    assert(
        canTurnOpponentToSelf(sBurst, {
            actorPid: "p1",
            selfInstanceId: null,
            burst: { pid: "p1", cardId: MAGIC_DESTROY },
            sourceCardId: MAGIC_DESTROY,
            effectSource: { type: "magic" },
            holder: "p2",
            tenmaCardId: KAGE,
        }) === false,
        "Q17293：バースト状態のバースト効果には②が使えない",
    )

    // Q17293：創界神ネクサスには②不可（①は可）
    const sGw = setup("q17293-gw")
    const gw = putOnField(sGw, "p1", AMATERASU, 3)
    const tenmaoGw = putOnField(sGw, "p2", TENMAO, 1)
    sGw.players.p2.hand = [KAGE]
    assert(
        canTurnOpponentToSelf(sGw, {
            actorPid: "p1",
            selfInstanceId: gw.instanceId,
            sourceCardId: AMATERASU,
            effectSource: { type: "nexus", instanceId: gw.instanceId },
            holder: "p2",
            tenmaCardId: KAGE,
        }) === false,
        "Q17293：創界神ネクサスの効果には②が使えない",
    )
    resolveAction(sGw, "p1", gw, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, undefined, undefined, "nexus", undefined, undefined, AMATERASU)
    const optGw = sGw.pendingChoice!.options?.find((o) => o.includes("【天魔・影武者】"))!
    act(sGw, "p2", { type: "resolveChoice", option: optGw })
    let sawTenmaGw = false
    for (let i = 0; i < 10 && sGw.pendingChoice; i++) {
        const p = sGw.pendingChoice
        if (p.kagemusha?.stage === "tenmaMode") { sawTenmaGw = true; break }
        if (p.pid !== "p2") break
        if (p.kind === "option" && p.options && p.options.length > 0) act(sGw, "p2", { type: "resolveChoice", option: p.options[0]! })
        else break
    }
    assert(!sawTenmaGw && sGw.pendingChoice === null, "創界神ネクサスに対して①は自動適用される")
    assert(sGw.players.p2.field.spirits.some((x) => x.instanceId === tenmaoGw.instanceId), "①により天魔王は残る")
    assert(sGw.players.p2.trashCards.includes(KAGE), "①により影ノ型が破壊された")
}

console.log("=== 15. 読み：相手のマジックの効果には②が使える ===")
{
    const s = setup("magic-yomi")
    const p1Sp = putOnField(s, "p1", VANILLA, 1)
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    s.players.p1.hand = [MAGIC_DESTROY]
    s.players.p2.hand = [KAGE]

    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    playTenmaPrompt(s, "p2", "oppToSelf")
    assert(s.pendingChoice === null, "相手のマジックの効果への②で p1 のスピリットが破壊される")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === p1Sp.instanceId), "p1 のスピリットが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tenmao.instanceId), "p2 の天魔王は残る")
}

console.log("=== 16. Q30243：期間の書かれていない継続効果（子フィンクス）には発揮しない ===")
{
    const s = setup("q30243")
    const tenmao = putOnField(s, "p2", TENMAO, 1)
    const bpBefore = effectiveBp(s, "p2", tenmao)
    s.players.p2.hand = [KAGE]
    putOnField(s, "p1", KOFINX, 1) // 継続 BP-1000
    refreshLevelAsOverrides(s)
    assert(s.pendingChoice === null, "期間の書かれていない継続効果では【天魔・影武者】が発動しない")
    assert(effectiveBp(s, "p2", tenmao) === bpBefore - 1000, "子フィンクスの BP-1000 は普通に効いている")
}

console.log("=== 17. Q30256：効果召喚禁止時は提示不可／コスト不足で召喚不可でも②は発揮可能（①は不可） ===")
{
    // (a) 効果で召喚できないときは提示もできない
    const sBan = setup("q30256-ban")
    const srcBan = putOnField(sBan, "p1", VANILLA, 1)
    putOnField(sBan, "p1", NO_EFFECT_SUMMON, 1) // メインステップ効果召喚禁止
    putOnField(sBan, "p2", TENMAO, 1)
    sBan.players.p2.hand = [KAGE]
    resolveAction(sBan, "p1", srcBan, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(sBan.pendingChoice === null, "効果召喚禁止時は【天魔・影武者】の提示確認すら出ない")

    // (b) 召喚禁止が無くコスト不足で召喚できないとき：提示でき、①は選べず②が自動適用される
    const sPoor = setup("q30256-poor")
    const p1Sp = putOnField(sPoor, "p1", VANILLA, 1)
    const tenmaoPoor = putOnField(sPoor, "p2", TENMAO, 1)
    sPoor.players.p2.hand = [KAGE]
    sPoor.players.p2.reserve = 0 // 支払い不可
    sPoor.players.p2.trashCores = 1
    sPoor.players.p2.soulCore = { zone: "trash" }
    resolveAction(sPoor, "p1", p1Sp, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(sPoor.pendingChoice !== null && sPoor.pendingChoice.pid === "p2", "コスト不足でも【天魔・影武者】は提示できる")
    const optPoor = sPoor.pendingChoice!.options?.find((o) => o.includes("【天魔・影武者】"))!
    act(sPoor, "p2", { type: "resolveChoice", option: optPoor })
    assert(sPoor.pendingChoice === null, "召喚不可のため①は選べず②が自動適用され解決完了")
    assert(sPoor.players.p2.hand.includes(KAGE), "召喚できなかったので影ノ型は手札に残る")
    assert(!sPoor.players.p1.field.spirits.some((x) => x.instanceId === p1Sp.instanceId), "②により p1 のスピリットが破壊された")
    assert(sPoor.players.p2.field.spirits.some((x) => x.instanceId === tenmaoPoor.instanceId), "p2 の天魔王は残る")
}

console.log("=== 18. SD57-X02 自身の Lv2-3 アタック/ブロック時コア除去＋【六天連鎖：条件《シンボル3色》】 ===")
{
    // Lv2・シンボル3色（白＋赤＋紫）でアタック→相手スピリットからコア1個リザーブ＆2ドロー
    const s = setup("x02-rokuten", "attack")
    const kage = putOnField(s, "p1", KAGE, 2) // Lv2・白シンボル
    putOnField(s, "p1", VANILLA, 1) // 赤シンボル
    putOnField(s, "p1", TENMAO, 1) // 紫シンボル（計3色）
    const oppSp = putOnField(s, "p2", VANILLA, 2)
    const handBefore = s.players.p1.hand.length
    const resBefore = s.players.p2.reserve

    act(s, "p1", { type: "attack", instanceId: kage.instanceId })
    assert(oppSp.cores === 1 && s.players.p2.reserve === resBefore + 1, "Lv2 アタック時に相手スピリットのコア1個をリザーブへ")
    assert(s.players.p1.hand.length === handBefore + 2, "シンボル3色で【六天連鎖】2ドロー")

    // シンボル2色以下ではドローしない
    const s2 = setup("x02-rokuten-2colors", "attack")
    const kage2 = putOnField(s2, "p1", KAGE, 2) // 白
    putOnField(s2, "p1", VANILLA, 1) // 赤（計2色）
    const oppSp2 = putOnField(s2, "p2", VANILLA, 2)
    const handBefore2 = s2.players.p1.hand.length
    act(s2, "p1", { type: "attack", instanceId: kage2.instanceId })
    assert(oppSp2.cores === 1, "コア除去は2色でも発揮する")
    assert(s2.players.p1.hand.length === handBefore2, "シンボル2色では【六天連鎖】は発揮せずドローしない")

    // Lv1 では発揮しない
    const s1 = setup("x02-lv1", "attack")
    const kage1 = putOnField(s1, "p1", KAGE, 1) // Lv1
    const oppSp1 = putOnField(s1, "p2", VANILLA, 2)
    act(s1, "p1", { type: "attack", instanceId: kage1.instanceId })
    assert(oppSp1.cores === 2, "Lv1 ではアタック時効果は発揮しない")

    // Lv2 ブロック時（SD57-X02-e3）も同様にコア除去＋【六天連鎖】2ドロー
    const sb = setup("x02-block", "attack")
    const atkB = putOnField(sb, "p1", VANILLA, 2)
    const kageB = putOnField(sb, "p2", KAGE, 2) // Lv2・白
    putOnField(sb, "p2", VANILLA, 1) // 赤
    putOnField(sb, "p2", TENMAO, 1) // 紫（計3色）
    const handB = sb.players.p2.hand.length
    act(sb, "p1", { type: "attack", instanceId: atkB.instanceId })
    act(sb, "p2", { type: "pass" })
    act(sb, "p1", { type: "pass" })
    act(sb, "p2", { type: "block", instanceId: kageB.instanceId })
    assert(atkB.cores === 1, "Lv2 ブロック時にも相手スピリットのコア1個をリザーブへ")
    assert(sb.players.p2.hand.length === handB + 2, "Lv2 ブロック時にもシンボル3色で【六天連鎖】2ドロー")
}

console.log("✅ part2412 全テスト通過")
