// smoke パート2300（BSC34 神話ブレイヴ単位：001・009・011。G34-1＝起動条件の「数えて N 以上」、G34-2＝battleWon の condition。設計は docs/design/BSC34_PARTS_gw.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { matchesBattleWinnerCondition } from "../../server/src/logic/stepTriggers"
import { resolveEffectPay } from "../../shared/rules/effectPay"

const NIN = "BSC34-001" // 星渡竜コロニックドラゴン（赤・コスト3。Lv2は3コア）
const NINE = "BSC34-009" // 猟機獣アルテミックセッター（白・コスト4。Lv2は2コア・BP7000）
const ELEVEN = "BSC34-011" // 東風獣ヘヌキセスウイ（黄・コスト6。Lv2は2コア・Lv3は4コア）
const SAGA_YEL = "BSC34-023" // 生命護符アンク（黄1色の神話ブレイヴ）
const SAGA_BLUE = "BSC34-024" // 神海錨ポセイドンアンカー（青1色の神話ブレイヴ）
const SAGA_MULTI = "BS48-X07" // 神話宝剣グラン・デーヴァ（6色の神話ブレイヴ。黄を含む）
const NORMAL_BRAVE = "BS12-057" // ハイドランディア（黄・コスト2の通常ブレイヴ）
const VAN = "BS01-002" // ロクケラトプス（赤・Lv1 BP1000・バニラ）
const BP7 = "BS17-026" // ジャドバルジャー（緑・BP7000）
const ULT = "BSC17-001" // アルティメット・ブレイドラ（Lv3 BP3000）

// 札の機械確認（記憶で書いた ID・名前・色・種別を実データで確かめる）
{
    assert(getCard(NIN).name === "星渡竜コロニックドラゴン" && getCard(NIN).type === "spirit" && getCard(NIN).cost === 3, "NINは星渡竜コロニックドラゴン（スピリット・コスト3）")
    assert(getCard(NINE).name === "猟機獣アルテミックセッター" && getCard(NINE).type === "spirit", "NINEは猟機獣アルテミックセッター")
    assert(getCard(ELEVEN).name === "東風獣ヘヌキセスウイ" && getCard(ELEVEN).cost === 6, "ELEVENは東風獣ヘヌキセスウイ（コスト6）")
    assert(getCard(SAGA_YEL).type === "brave" && getCard(SAGA_YEL).braveKind === "saga" && getCard(SAGA_YEL).colors.join() === "yellow", "SAGA_YELは黄1色の神話ブレイヴ")
    assert(getCard(SAGA_BLUE).braveKind === "saga" && getCard(SAGA_BLUE).colors.join() === "blue", "SAGA_BLUEは青1色の神話ブレイヴ")
    assert(getCard(SAGA_MULTI).braveKind === "saga" && getCard(SAGA_MULTI).colors.includes("yellow") && getCard(SAGA_MULTI).colors.length > 1, "SAGA_MULTIは黄を含む多色の神話ブレイヴ")
    assert(getCard(NORMAL_BRAVE).braveKind === "normal" && getCard(NORMAL_BRAVE).type === "brave", "NORMAL_BRAVEは通常ブレイヴ")
    assert(getCard(VAN).name === "ロクケラトプス" && getCard(BP7).name === "ジャドバルジャー", "VAN・BP7の名前")
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
}

function game(seed: string, turnPlayer: PlayerId = "p1", phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}

// 場に出す（召喚のトリガーは起こさない。召喚そのものは summon 操作で行う）
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュの窓を全員がパスして閉じる（ブロック宣言の前）
function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle; i++) act(s, s.priorityPlayer, { type: "pass" })
}

// 相手のアタックステップで、自分のフラッシュの窓を開く（相手のBP7000のアタッカーを1体出す。001-2 の対象にはならない）
function openFlash(s: GameState): void {
    const atk = createInstance(BP7, s.turn - 1, 1)
    atk.isRested = false
    s.players.p2.field.spirits.push(atk)
    refreshLevelAsOverrides(s)
    const e0 = act(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(e0 === null, "相手がアタックしてフラッシュの窓が開く " + String(e0))
    // 相手（アタッカー側）が先に優先権を持つので、パスして自分へ回す
    if (s.isFlashTiming && s.battle) act(s, s.priorityPlayer, { type: "pass" })
}

console.log("=== 1. BSC34-001-2：自分の神話ブレイヴがあるときだけ、BP6000以下の相手を2コストで破壊できる ===")
{
    // 動く：スピリット状態の神話ブレイヴがある
    const s = game("n1-ok", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    put(s, "p1", SAGA_YEL, 1)
    const van = put(s, "p2", VAN, 1)
    openFlash(s)
    s.priorityPlayer = "p1"
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" }) === null, "神話ブレイヴ（スピリット状態）があれば起動できる")
    assert(s.players.p1.reserve === 18, "2コストをリザーブからトラッシュへ支払う（20→18）")
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== van.instanceId), "BP1000の相手スピリットが破壊される")
}
{
    // 動く：合体中の神話ブレイヴ（combinedBraves）でも数える
    const s = game("n1-combined", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    const host = put(s, "p1", NIN, 3)
    void host
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== host.instanceId)
    s.players.p1.field.combinedBraves = [createInstance(SAGA_YEL, s.turn - 1, 0)]
    openFlash(s)
    s.priorityPlayer = "p1"
    const van = put(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" }) === null, "合体中の神話ブレイヴでも起動できる")
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== van.instanceId), "合体中の神話ブレイヴでも破壊が通る")
}
{
    // 動かない：神話ブレイヴが無い
    const s = game("n1-none", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    openFlash(s)
    s.priorityPlayer = "p1"
    put(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" }) !== null, "神話ブレイヴが無いと起動できない")
}
{
    // 動かない：普通のブレイヴだけ
    const s = game("n1-normal", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    put(s, "p1", NORMAL_BRAVE, 1)
    openFlash(s)
    s.priorityPlayer = "p1"
    put(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" }) !== null, "普通のブレイヴだけでは起動できない")
}
{
    // 動かない：相手の神話ブレイヴだけ
    const s = game("n1-opp", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    put(s, "p2", SAGA_BLUE, 1)
    openFlash(s)
    s.priorityPlayer = "p1"
    put(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" }) !== null, "相手の神話ブレイヴだけでは起動できない")
}
{
    // 動かない：BP7000は選べない（候補はBP7000だけ）
    const s = game("n1-bp7", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    put(s, "p1", SAGA_YEL, 1)
    openFlash(s)
    s.priorityPlayer = "p1"
    const big = put(s, "p2", BP7, 1)
    handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "BP7000のスピリットは破壊されない")
}
{
    // 動く：BP7000とBP1000が並ぶとき、BP1000だけが破壊される
    const s = game("n1-bp7b", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    put(s, "p1", SAGA_YEL, 1)
    openFlash(s)
    s.priorityPlayer = "p1"
    const big = put(s, "p2", BP7, 1)
    const van = put(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" }) === null, "BP1000の候補があれば起動できる")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "BP7000は残る")
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== van.instanceId), "BP1000は破壊される")
}
{
    // 動く：アルティメットは選べる
    const s = game("n1-ult", "p2", "attack")
    const nin = put(s, "p1", NIN, 3)
    put(s, "p1", SAGA_YEL, 1)
    openFlash(s)
    s.priorityPlayer = "p1"
    const ult = put(s, "p2", ULT, 10)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nin.instanceId, effectId: "BSC34-001-e2" }) === null, "相手アルティメットを対象に起動できる")
    assert(s.players.p2.field.ultimates.every((x) => x.instanceId !== ult.instanceId), "BP3000のアルティメットが破壊される")
}

console.log("=== 2. BSC34-009-2：相手のアタックステップに、自分のスピリットがBP比べで勝つと相手のライフ2個をリザーブへ ===")
{
    // 動く：神話ブレイヴがあり、自分（ブロック側）のスピリットが勝つ
    const s = game("n2-ok", "p2", "attack")
    const nine = put(s, "p1", NINE, 2)
    put(s, "p1", SAGA_YEL, 1)
    const atk = put(s, "p2", VAN, 1)
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタック")
    passFlash(s)
    const eb = act(s, "p1", { type: "block", instanceId: nine.instanceId })
    assert(eb === null, "9でブロック " + String(eb))

    passFlash(s)
    assert(s.players.p2.life === 3, "相手のライフが2個リザーブへ（5→3）")
    // 相手のVANのコア1個もリザーブへ戻るので +3（ライフ2個＋破壊されたVANのコア1個）
    assert(s.players.p2.reserve === 23, "相手のライフ2個がリザーブへ（コア1個のVANの分も加わって20→23）")
}
{
    // 動かない：神話ブレイヴが無い
    const s = game("n2-none", "p2", "attack")
    const nine = put(s, "p1", NINE, 2)
    const atk = put(s, "p2", VAN, 1)
    act(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    act(s, "p1", { type: "block", instanceId: nine.instanceId })
    passFlash(s)
    assert(s.players.p2.life === 5 && s.players.p2.reserve === 21, "神話ブレイヴが無いとライフは動かない（VANのコア1個だけリザーブへ）")
}
{
    // 動かない：相打ち（BPが同じでどちらも破壊される）
    const s = game("n2-tie", "p2", "attack")
    const nine = put(s, "p1", NINE, 2)
    put(s, "p1", SAGA_YEL, 1)
    const atk = put(s, "p2", BP7, 1)
    act(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    act(s, "p1", { type: "block", instanceId: nine.instanceId })
    passFlash(s)
    assert(s.players.p2.life === 5 && s.players.p2.reserve === 21, "相打ちではライフは動かない（破壊されたBP7000のコア1個だけ）")
}
{
    // 動かない：自分のアタックステップ（自分のスピリットが勝っても、相手のアタックステップではない）
    const s = game("n2-own", "p1", "attack")
    const nine = put(s, "p1", NINE, 2)
    put(s, "p1", SAGA_YEL, 1)
    const blk = put(s, "p2", VAN, 1)
    act(s, "p1", { type: "attack", instanceId: nine.instanceId })
    passFlash(s)
    act(s, "p2", { type: "block", instanceId: blk.instanceId })
    assert(s.players.p2.life === 5 && s.players.p2.reserve === 20, "自分のアタックステップでは発揮しない")
}

console.log("=== 3. BSC34-011-1：黄1色の神話ブレイヴがあると手札のコストが2（黄以外・多色・トラッシュでは変わらない） ===")
{
    // 動く：黄1色の神話ブレイヴがあり、リザーブ2で召喚できる
    const s = game("n3-ok")
    put(s, "p1", SAGA_YEL, 1)
    s.players.p1.hand = [ELEVEN]
    s.players.p1.reserve = 2
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "コスト2で召喚できる")
    assert(s.players.p1.reserve === 0, "2コストを支払う（2→0）")
}
{
    // 動かない：多色の神話ブレイヴ（黄を含む）では変わらず、リザーブ2では召喚できない
    const s = game("n3-multi")
    put(s, "p1", SAGA_MULTI, 1)
    s.players.p1.hand = [ELEVEN]
    s.players.p1.reserve = 2
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "多色の神話ブレイヴでは2にならない")
}
{
    // 動かない：黄1色の神話ブレイヴでも、通常ブレイヴでは変わらない
    const s = game("n3-normal")
    put(s, "p1", NORMAL_BRAVE, 1)
    s.players.p1.hand = [ELEVEN]
    s.players.p1.reserve = 2
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "通常ブレイヴでは2にならない")
}
{
    // 効果で召喚するときは2になる（通常召喚は黄の神話ブレイヴが無ければ6のまま）。効果による召喚の支払いは resolveEffectPay の effectSummon 経路で読む
    const s = game("n3-effect")
    const opts = { fromHand: true, effectSummon: true, effectSourceColors: [], summonSuppression: undefined }
    assert(resolveEffectPay(s, "p1", getCard(ELEVEN), "cost", opts).cost === 2, "効果で召喚するとき、コストは2")
    assert(resolveEffectPay(s, "p1", getCard(ELEVEN), "cost", { ...opts, effectSummon: false }).cost === 6, "通常召喚では黄の神話ブレイヴが無ければ6のまま")
}

console.log("=== 4. BSC34-011-2・3 ===")
{
    // 011-2 動く：神話ブレイヴ2つで2枚引き、同じターンの2枚目の召喚では引かない
    const s = game("n4-draw")
    put(s, "p1", SAGA_YEL, 1)
    put(s, "p1", SAGA_BLUE, 1)
    s.players.p1.hand = [ELEVEN]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "1体目の011を召喚")
    assert(s.players.p1.deck.length === 38, "神話ブレイヴ2つで2枚引く（40→38）")
    s.players.p1.hand = [ELEVEN]
    s.players.p1.reserve = 20
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "同名の2体目を召喚")
    assert(s.players.p1.deck.length === 38, "同じターンの2枚目では引かない")
}
{
    // 011-2 動かない：神話ブレイヴが無いと引かない
    const s = game("n4-nobrave")
    s.players.p1.hand = [ELEVEN]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "011を召喚")
    assert(s.players.p1.deck.length === 40, "神話ブレイヴが無ければ引かない")
}
{
    // 011-3 動く：Lv3・アタック時・自分のライフ5以下でボイドからライフへ1個
    const s = game("n4-life", "p1", "attack")
    put(s, "p1", ELEVEN, 4)
    s.players.p1.life = 5
    const e = s.players.p1.field.spirits[0] as CardInstance
    assert(act(s, "p1", { type: "attack", instanceId: e.instanceId }) === null, "Lv3の011でアタック")
    assert(s.players.p1.life === 6, "ライフ5以下でボイドからライフへ1個増える（5→6）")
}
{
    // 011-3 動かない：ライフ6では増えない
    const s = game("n4-life6", "p1", "attack")
    put(s, "p1", ELEVEN, 4)
    s.players.p1.life = 6
    const e = s.players.p1.field.spirits[0] as CardInstance
    act(s, "p1", { type: "attack", instanceId: e.instanceId })
    assert(s.players.p1.life === 6, "ライフ6では増えない")
}
{
    // 011-3 動かない：Lv2（コア2）では発揮しない
    const s = game("n4-lv2", "p1", "attack")
    put(s, "p1", ELEVEN, 2)
    s.players.p1.life = 5
    const e = s.players.p1.field.spirits[0] as CardInstance
    act(s, "p1", { type: "attack", instanceId: e.instanceId })
    assert(s.players.p1.life === 5, "Lv2では発揮しない")
}

console.log("=== 5. 001-1（召喚時に神話ブレイヴを回収）と条件の読み口 ===")
{
    // 動く：トラッシュの神話ブレイヴを手札へ
    const s = game("n5-recover")
    s.players.p1.trashCards = [SAGA_BLUE]
    s.players.p1.hand = [NIN]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "001を召喚")
    assert(s.players.p1.hand.includes(SAGA_BLUE) && !s.players.p1.trashCards.includes(SAGA_BLUE), "トラッシュの神話ブレイヴを手札に戻す")
}
{
    // 動かない：トラッシュに普通のブレイヴしか無い
    const s = game("n5-normal")
    s.players.p1.trashCards = [NORMAL_BRAVE]
    s.players.p1.hand = [NIN]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(!s.players.p1.hand.includes(NORMAL_BRAVE), "普通のブレイヴは戻らない")
}
{
    // 条件の読み口：battleWon の condition は matchesBattleWinnerCondition 1か所で読む（通常・連刃・指定アタック相手・onBattleOpponentLeft の4経路が通る）
    const s = game("n5-cond")
    const nine = put(s, "p1", NINE, 2)
    const base = getCard(NINE).effects.find((e) => e.id === "BSC34-009-e2")
    assert(base !== undefined && base.kind === "battleWon", "009-2 の battleWon が見つかる")
    if (base === undefined || base.kind !== "battleWon") throw new Error("009-2 が無い")
    assert(!matchesBattleWinnerCondition(s, "p1", nine, nine, base), "神話ブレイヴが無いと一致しない")
    put(s, "p1", SAGA_YEL, 1)
    assert(matchesBattleWinnerCondition(s, "p1", nine, nine, base), "神話ブレイヴがあると一致する")
    const leftEffect = { ...base, onBattleOpponentLeft: true as const }
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.cardId !== SAGA_YEL)
    assert(!matchesBattleWinnerCondition(s, "p1", nine, nine, leftEffect), "onBattleOpponentLeft の経路でも condition を読む（無ければ不一致）")
}

console.log("すべてのチェックに合格しました 🎉（part2300）")
