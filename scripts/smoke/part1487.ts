// smoke パート1487（PROMO15 u08：F11 atEndStep 召喚個体破壊・F12 相手スピリットによる破壊と破壊元破壊・F13 magicNegate moveSoulCore）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { findMagicNegateSource, payMagicNegate } from "../../server/src/logic/magic/negate"

const EVIL_AURA = "BSC22-CP01" // イビルオーラ（紫・マジック・コスト3）
const MOMOMIN = "BSC23-CP01" // 七美の歌姫モモミン（黄・スピリット・コスト4・詩姫・Lv1 BP4000）
const MAGOICHI = "BSC23-CP02" // 七代目最可愛将 孫市（黄・スピリット・コスト6・詩姫）
const SOUL_TOKAGE = "LM15-03" // 戦国小龍ソウルイクサトカゲ（赤・スピリット・コスト7・Lv1 BP7000）
const DESPERADO = "BS01-X02" // 魔界七将デスペラード（紫・スピリット・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・コスト4）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・マジック・コスト5・BP4000以下破壊）
const SOKO_KIDAN = "BS14-091" // 双光気弾（赤・マジック・コスト3・破壊後バースト）
const ULT_ODIN = "SD20-X01" // アルティメット・オーディーン（白・アルティメット・コスト6）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(EVIL_AURA).name === "イビルオーラ" && getCard(EVIL_AURA).type === "magic", "BSC22-CP01はイビルオーラ")
    assert(getCard(MOMOMIN).name === "七美の歌姫モモミン" && getCard(MOMOMIN).family.includes("詩姫"), "BSC23-CP01は詩姫")
    assert(getCard(MAGOICHI).name === "七代目最可愛将 孫市" && getCard(MAGOICHI).type === "spirit", "BSC23-CP02は孫市")
    assert(getCard(SOUL_TOKAGE).name === "戦国小龍ソウルイクサトカゲ" && getCard(SOUL_TOKAGE).type === "spirit", "LM15-03は戦国小龍ソウルイクサトカゲ")
    assert(getCard(DESPERADO).name === "魔界七将デスペラード", "BS01-X02は魔界七将デスペラード")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "BS01-117はダブルドロー")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス" && getCard(FLAME_DANCE).type === "magic", "BS01-121はフレイムダンス")
    assert(getCard(SOKO_KIDAN).name === "双光気弾" && getCard(SOKO_KIDAN).type === "magic", "BS14-091は双光気弾")
    assert(getCard(ULT_ODIN).name === "アルティメット・オーディーン" && getCard(ULT_ODIN).type === "ultimate", "SD20-X01はアルティメット")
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
    enableSoulCore(s)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F11 動く：ソウルコア込み支払い→トラッシュの魔界七将を無償召喚しエンドステップにその個体だけ破壊 ===")
{
    const s = game("f11-ok")
    s.phase = "main"
    // すでに場に同名の魔界七将デスペラードを1体置いておく（召喚した別個体だけ破壊されることを検証）
    const existing = put(s, "p1", DESPERADO, 2)
    s.players.p1.trashCards.push(DESPERADO)
    s.players.p1.hand = [EVIL_AURA]
    // リザーブにソウルコアがある状態（createGame で既定リザーブ）
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブにある")
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: existing.instanceId, paySoulCoreFromReserve: true })
    assert(s.players.p1.field.spirits.length === 2, "トラッシュから魔界七将デスペラードが無償召喚された")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.instanceId !== existing.instanceId)!
    assert(summoned.cardId === DESPERADO, "召喚されたのは魔界七将デスペラード")
    // エンドステップへ進める
    endTurn(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === existing.instanceId), "元からいた同名デスペラードは破壊されない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === summoned.instanceId), "この効果で召喚した個体だけがエンドステップに破壊された")
    assert(s.players.p1.soulCore !== null, "ソウルコアはボイドへ行かず残っている")
}

console.log("=== 2. F11 動かない：ソウルコア無し支払いでは召喚も破壊予約もしない ===")
{
    const s = game("f11-no-soul")
    s.phase = "main"
    const ally = put(s, "p1", VANILLA, 1)
    s.players.p1.trashCards.push(DESPERADO)
    s.players.p1.hand = [EVIL_AURA]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: ally.instanceId, paySoulCoreFromReserve: false })
    assert(s.players.p1.field.spirits.length === 1, "ソウルコア無し支払いではトラッシュの魔界七将を召喚しない")
    assert(s.players.p1.trashCards.includes(DESPERADO), "魔界七将はトラッシュに残る")
}

console.log("=== 3. F11 動かない：召喚した個体がエンドステップ前に場を離れていれば空振り ===")
{
    const s = game("f11-left-before-end")
    s.phase = "main"
    const existing = put(s, "p1", DESPERADO, 2)
    s.players.p1.trashCards.push(DESPERADO)
    s.players.p1.hand = [EVIL_AURA]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: existing.instanceId, paySoulCoreFromReserve: true })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.instanceId !== existing.instanceId)!
    destroySpirit(s, "p1", summoned.instanceId)
    assert(s.players.p1.field.spirits.length === 1, "召喚個体はエンドステップ前に場を離れた")
    endTurn(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === existing.instanceId), "空振りして既存の同名個体は残る")
}

console.log("=== 4. F12 動く：詩姫が相手スピリットとのBP比べで破壊→対話確認で孫市を無償召喚し破壊元を破壊 ===")
{
    const s = game("f12-battle-interactive", true)
    s.phase = "attack"
    const momomin = put(s, "p1", MOMOMIN, 1) // Lv1 BP4000
    const oppSp = put(s, "p2", SOUL_TOKAGE, 1) // Lv1 BP7000
    const oppOther = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MAGOICHI]
    handleAction(s, "p1", { type: "attack", instanceId: momomin.instanceId })
    declareBlock(s, "p2", oppSp.instanceId)
    while (s.isFlashTiming && s.battle) handleAction(s, s.priorityPlayer, { type: "pass" })
    assert(s.pendingChoice !== null && s.pendingChoice.handFreeSummon?.cardId === MAGOICHI, "対話ありで孫市の召喚確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    // 置くコア選択が出たら最小コア（先頭選択肢）で答える
    if (s.pendingChoice?.effectCostPay) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options?.[0] ?? "1" })
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MAGOICHI), "孫市が無償召喚された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "破壊した相手のスピリットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppOther.instanceId), "無関係な相手の別スピリットは残る")
}

console.log("=== 5. F12 動く：手札に孫市が3枚あれば3枚とも召喚できる（Q11866） ===")
{
    const s = game("f12-three")
    s.phase = "attack"
    const momomin = put(s, "p1", MOMOMIN, 1)
    const oppSp = put(s, "p2", SOUL_TOKAGE, 1)
    s.players.p1.hand = [MAGOICHI, MAGOICHI, MAGOICHI]
    handleAction(s, "p1", { type: "attack", instanceId: momomin.instanceId })
    declareBlock(s, "p2", oppSp.instanceId)
    while (s.isFlashTiming && s.battle) handleAction(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === MAGOICHI).length === 3, "手札の孫市3枚すべてが召喚された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "破壊元の相手スピリットが破壊された")
}

console.log("=== 6. F12 動かない：相手のマジック効果・アルティメットとのBP比べでは召喚できない ===")
{
    // 6a: 相手のマジック効果で破壊
    const s1 = game("f12-opp-magic")
    endTurn(s1) // p2 のターンへ
    s1.phase = "main"
    const momomin1 = put(s1, "p1", MOMOMIN, 1)
    s1.players.p1.hand = [MAGOICHI]
    s1.players.p2.hand = [FLAME_DANCE]
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: momomin1.instanceId })
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === MAGOICHI), "相手のマジック効果での破壊では孫市は召喚されない")
    assert(s1.players.p1.hand.includes(MAGOICHI), "孫市は手札に残る")

    // 6b: 相手のアルティメットとのBP比べで破壊
    const s2 = game("f12-opp-ult")
    s2.phase = "attack"
    const momomin2 = put(s2, "p1", MOMOMIN, 1)
    const oppUlt = put(s2, "p2", ULT_ODIN, 1) // Lv3 BP10000
    s2.players.p1.hand = [MAGOICHI]
    handleAction(s2, "p1", { type: "attack", instanceId: momomin2.instanceId })
    declareBlock(s2, "p2", oppUlt.instanceId)
    while (s2.isFlashTiming && s2.battle) handleAction(s2, s2.priorityPlayer, { type: "pass" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === MAGOICHI), "相手のアルティメットとのBP比べでの破壊では孫市は召喚されない")
}

console.log("=== 7. F13 動く：相手ターンのマジック使用時にソウルコアをトラッシュへ置いて無効化（対話確認＋Lv低下でも成立） ===")
{
    const s = game("f13-self-interactive", true)
    endTurn(s) // p2 のターンへ
    s.phase = "main"
    // 孫市を通常コア2＋ソウルコア1の計3コア（Lv3）にする
    const magoichi = put(s, "p1", MAGOICHI, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: magoichi.instanceId })
    assert(magoichi.cores === 3 && s.players.p1.soulCore?.zone === "instance", "孫市にソウルコア込み3コア（Lv3）")
    s.players.p2.hand = [DOUBLE_DRAW]
    const p2HandBefore = s.players.p2.hand.length
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.pendingChoice !== null && s.pendingChoice.magicNegate !== undefined, "対話ありでマジック無効化の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "無効にする" })
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュへ置かれた")
    assert(magoichi.cores === 2, "孫市はコア2（Lv2）に下がった")
    assert(s.players.p2.hand.length === p2HandBefore - 1, "ダブルドローの効果は無効になりドローしていない")
}

console.log("=== 8. F13 動く：ownSpirit 経路（別スピリット上のソウルコア1個をトラッシュへ→別スピリット消滅しつつ無効化成立） ===")
{
    const s = game("f13-own-spirit")
    endTurn(s) // p2 のターンへ
    s.phase = "main"
    const source = put(s, "p1", VANILLA, 1)
    source.grantedMagicNegate = [
        { id: "test-own-spirit-negate", kind: "magicNegate", levels: [1, 2, 3], turn: "opponent", cost: { moveSoulCore: { from: "ownSpirit", to: "trash" } } },
    ]
    // リザーブにソウルコアがある間は見つからない
    assert(findMagicNegateSource(s, "p2", getCard(DOUBLE_DRAW)) === null, "リザーブのソウルコアでは ownSpirit 経路は払えない")
    const carrier = put(s, "p1", VANILLA, 0)
    // put が refreshLevelAsOverrides を呼ぶので grantedMagicNegate を再設定
    source.grantedMagicNegate = [
        { id: "test-own-spirit-negate", kind: "magicNegate", levels: [1, 2, 3], turn: "opponent", cost: { moveSoulCore: { from: "ownSpirit", to: "trash" } } },
    ]
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: carrier.instanceId })
    assert(carrier.cores === 1, "別スピリットにソウルコア1個のみ")
    const found = findMagicNegateSource(s, "p2", getCard(DOUBLE_DRAW))
    assert(found !== null, "別スピリット上のソウルコアで ownSpirit 経路が見つかる")
    payMagicNegate(s, found!, getCard(DOUBLE_DRAW))
    assert(s.players.p1.soulCore?.zone === "trash", "別スピリットのソウルコアがトラッシュへ置かれた")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === carrier.instanceId), "ソウルコアを払った別スピリットはコア0で消滅した")
}

console.log("=== 9. F13 動かない：通常コアのみ／リザーブのソウルコア／バースト発動のマジックは無効にできない ===")
{
    // 9a: 通常コア3個のみ（ソウルコアはリザーブ）
    const s1 = game("f13-normal-cores-only")
    endTurn(s1)
    s1.phase = "main"
    put(s1, "p1", MAGOICHI, 3) // 通常コア3個（ソウルコアはリザーブ）
    s1.players.p2.hand = [DOUBLE_DRAW]
    handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s1.players.p2.hand.length === 2, "通常コアだけでは払えずダブルドローが解決される")

    // 9b: バーストで発動したマジック（Q11867）
    const s2 = game("f13-burst-magic")
    endTurn(s2)
    s2.phase = "main"
    const magoichi2 = put(s2, "p1", MAGOICHI, 2)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: magoichi2.instanceId })
    const p2Victim = put(s2, "p2", VANILLA, 1)
    placeBurst(s2, "p2", SOKO_KIDAN)
    const p2HandBefore = s2.players.p2.hand.length
    // p1 の効果で p2 のスピリットを破壊→p2 の破壊後バースト（双光気弾：2ドロー）が発動
    destroySpirit(s2, "p2", p2Victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceInstanceId: magoichi2.instanceId })
    assert(s2.players.p1.soulCore?.zone === "instance", "バースト発動のマジックにはソウルコアを払わない")
    assert(s2.players.p2.hand.length === p2HandBefore + 2, "バーストの2ドローは無効にされない")
}

console.log("すべてのチェックに合格しました 🎉（part1487）")
