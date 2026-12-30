// smoke パート1822（BSC25 u03：F3 freeSummonFromHand byOpponentEffectOnly＋zones:["trash"] / F4 chooseActionMode / F5 lastMovedSoulCoreToTrash＋全8枚発火確認）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireFieldEventTriggers,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"

const ESPERANZA = "BSC25-016" // 聖魔エスペランサ（紫・コスト5・夜族）
const SAKUMA = "BSC25-018" // 双璧武者サクマ・ガーディアン（紫・コスト5・魔影）
const PALLADIUM = "BSC25-019" // 聖龍騎パラディウム（紫・コスト6・死竜）
const DARKS = "BSC25-020" // 暗黒龍騎ダークス（紫・コスト7・死竜）
const DEVON = "BSC25-021" // 疾走猫デボン（緑・コスト1・剣獣）
const ARCH = "BSC25-042" // 聖と魔の凱旋門（紫・ネクサス・コスト3）
const IMAJIN_RETURN = "BSC25-046" // イマジンリターン（紫・マジック・コスト3）
const DEATH_HAZARD = "BSC25-047" // デスハザード（紫・マジック・コスト5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_SP = "BS01-074" // バーサーカー・ガン（白・コスト1）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const IMAJIN_BRAVE = "BS35-071" // 魔神姫（黄・異魔神ブレイヴ・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ESPERANZA).name === "聖魔エスペランサ" && getCard(ESPERANZA).type === "spirit", "BSC25-016は聖魔エスペランサ")
    assert(getCard(SAKUMA).name === "双璧武者サクマ・ガーディアン" && getCard(SAKUMA).type === "spirit", "BSC25-018は双璧武者サクマ・ガーディアン")
    assert(getCard(PALLADIUM).name === "聖龍騎パラディウム" && getCard(PALLADIUM).type === "spirit", "BSC25-019は聖龍騎パラディウム")
    assert(getCard(DARKS).name === "暗黒龍騎ダークス" && getCard(DARKS).type === "spirit", "BSC25-020は暗黒龍騎ダークス")
    assert(getCard(DEVON).name === "疾走猫デボン" && getCard(DEVON).type === "spirit", "BSC25-021は疾走猫デボン")
    assert(getCard(ARCH).name === "聖と魔の凱旋門" && getCard(ARCH).type === "nexus", "BSC25-042は聖と魔の凱旋門")
    assert(getCard(IMAJIN_RETURN).name === "イマジンリターン" && getCard(IMAJIN_RETURN).type === "magic", "BSC25-046はイマジンリターン")
    assert(getCard(DEATH_HAZARD).name === "デスハザード" && getCard(DEATH_HAZARD).type === "magic", "BSC25-047はデスハザード")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(WHITE_SP).name === "バーサーカー・ガン" && getCard(WHITE_SP).colors.includes("white"), "WHITE_SPは白スピリット")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(IMAJIN_BRAVE).name === "魔神姫" && getCard(IMAJIN_BRAVE).type === "brave" && getCard(IMAJIN_BRAVE).family.includes("異魔神"), "IMAJIN_BRAVEは異魔神ブレイヴ")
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
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombinedImajin(s: GameState, pid: PlayerId, spiritCardId: string, cores = 3): ReturnType<typeof createInstance> {
    const sp = putSpirit(s, pid, spiritCardId, cores)
    const br = createInstance(IMAJIN_BRAVE, s.turn, 0)
    s.players[pid].field.combinedBraves.push(br)
    sp.braveRefs = [{ slot: "left", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return sp
}

console.log("=== 1. F3: BSC25-016 聖魔エスペランサ（トラッシュから相手の効果限定で無償召喚） ===")
{
    // 動く：対象系統（夜族）の自スピリットが相手の効果で破壊され、トラッシュの3枚がすべて無償召喚される（Q11942）
    const s = game("f3-ok")
    const ally = putSpirit(s, "p1", ESPERANZA, 1)
    s.players.p1.trashCards = [ESPERANZA, ESPERANZA, ESPERANZA]
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === ESPERANZA).length === 3, "F3 動く：トラッシュの聖魔エスペランサ3枚がすべて召喚される")
    assert(s.players.p1.trashCards.filter((id) => id === ESPERANZA).length === 1, "F3 動く：破壊された1枚だけがトラッシュに残る")
}
{
    // 対話あり：確認待ちが出て「召喚する」でトラッシュから無償召喚する
    const s = game("f3-interactive", true)
    const ally = putSpirit(s, "p1", ESPERANZA, 1)
    s.players.p1.trashCards = [ESPERANZA]
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.prompt.includes("トラッシュ"), "F3 対話：トラッシュからの召喚確認が出る")
    const err = handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    assert(err === null, `F3 対話：召喚する応答が通る（${err ?? ""}）`)
    if (s.pendingChoice !== null && s.pendingChoice.options?.[0]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "F3 対話：置くコアを選択")
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ESPERANZA), "F3 対話：聖魔エスペランサが場に出る")
}
{
    // 動かない：バトルのBP比べによる破壊では誘発しない
    const s = game("f3-battle")
    const ally = putSpirit(s, "p1", ESPERANZA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [ESPERANZA]
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", battle: { attackerColors: ["red"] }, battleOpponent: { pid: "p2", instanceId: opp.instanceId } })
    assert(s.players.p1.field.spirits.length === 0, "F3 動かない：バトル敗北では誘発しない")
    assert(s.players.p1.trashCards.filter((id) => id === ESPERANZA).length === 2, "F3 動かない：トラッシュに残ったまま")
}
{
    // 動かない：自分の効果による破壊では誘発しない
    const s = game("f3-own-effect")
    const ally = putSpirit(s, "p1", ESPERANZA, 1)
    s.players.p1.trashCards = [ESPERANZA]
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s.players.p1.field.spirits.length === 0, "F3 動かない：自分の効果による破壊では誘発しない")
}
{
    // 動かない：手札にあるだけでは誘発しない（トラッシュ限定）
    const s = game("f3-hand")
    const ally = putSpirit(s, "p1", ESPERANZA, 1)
    s.players.p1.hand = [ESPERANZA]
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.includes(ESPERANZA), "F3 動かない：手札からは誘発しない")
}
{
    // 動かない：対象外系統（地竜）の破壊では誘発しない
    const s = game("f3-other-family")
    const ally = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [ESPERANZA]
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.length === 0, "F3 動かない：対象外系統では誘発しない")
}

console.log("=== 2. F4: BSC25-019 聖龍騎パラディウム（chooseActionMode でダークス無償／他死竜有償） ===")
{
    // 動く：[暗黒龍騎ダークス]はコア1個（コスト支払い不可）でも無償召喚できる
    const s = game("f4-darks-free")
    s.players.p1.reserve = 1
    const me = putSpirit(s, "p1", PALLADIUM, 1)
    s.players.p1.trashCards = [DARKS]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === DARKS), "F4 動く：トラッシュの暗黒龍騎ダークスをコスト不払いで召喚")
    assert(s.players.p1.reserve === 0, "F4 動く：維持コア1個だけを置いた")
}
{
    // 動く：別の系統「死竜」は通常コスト支払い（紫軽減1→コスト5＋維持1＝6）で召喚する
    const s = game("f4-other-cost")
    s.players.p1.reserve = 10
    const me = putSpirit(s, "p1", PALLADIUM, 1)
    s.players.p1.trashCards = [PALLADIUM]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === PALLADIUM).length === 2, "F4 動く：別の死竜を通常コスト支払いで召喚")
    assert(s.players.p1.reserve === 4, "F4 動く：コスト5（紫軽減1）＋維持コア1＝6個を支払った")
}
{
    // 動かない：別の系統「死竜」しかなくコストを払えないときは召喚されない
    const s = game("f4-other-unpayable")
    s.players.p1.reserve = 2
    const me = putSpirit(s, "p1", PALLADIUM, 1)
    s.players.p1.trashCards = [PALLADIUM]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === PALLADIUM).length === 1, "F4 動かない：コア不足の死竜は召喚できない")
}
{
    // 対話あり：トラッシュにダークスと他死竜が両方あるときモード選択が出てダークス無償を選べる
    const s = game("f4-interactive", true)
    s.players.p1.reserve = 10
    const me = putSpirit(s, "p1", PALLADIUM, 1)
    s.players.p1.trashCards = [DARKS, PALLADIUM]
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice !== null && s.pendingChoice.confirm === true, "F4 対話：任意誘発の確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "F4 対話：発動する")
    assert(s.pendingChoice !== null && (s.pendingChoice.options ?? []).length === 2, "F4 対話：無償ダークス／有償死竜の2択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[暗黒龍騎ダークス]をコストを支払わずに召喚する" }) === null, "F4 対話：ダークス無償を選択")
    if (s.pendingChoice !== null && s.pendingChoice.options?.[0]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "F4 対話：置くコアを選択")
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === DARKS), "F4 対話：ダークスが無償召喚される")
    assert(s.players.p1.trashCores === 0, "F4 対話：コストを支払っていない")
}
{
    // BSC25-019-e2：【合体時】Lv2アタック時で相手スピリット1体のコア3個をリザーブへ
    const s = game("019-e2")
    const me = putCombinedImajin(s, "p1", PALLADIUM, 2)
    const opp = putSpirit(s, "p2", VANILLA, 4)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(opp.cores === 1, "BSC25-019-e2：相手スピリット1体のコア3個をリザーブに置いた")
}

console.log("=== 3. F5: BSC25-020 暗黒龍騎ダークス（リザーブ→トラッシュでソウルコア移動判定） ===")
{
    // BSC25-020-e1：召喚時（手札のコスト5を破棄→相手スピリットのコア5個をリザーブへ）
    const s = game("020-e1")
    const me = putSpirit(s, "p1", DARKS, 1)
    const opp = putSpirit(s, "p2", VANILLA, 6)
    s.players.p1.hand = [ESPERANZA] // コスト5
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === 0, "BSC25-020-e1：手札1枚を破棄")
    assert(opp.cores === 1, "BSC25-020-e1：破棄したコスト5ぶん相手のコア5個をリザーブへ")
}
{
    // 動く（対話あり）：相手リザーブに通常3＋ソウルコア1。相手が「含める」を選ぶとアルティメットが破壊される
    const s = game("f5-interactive-include", true)
    const me = putSpirit(s, "p1", DARKS, 3) // Lv2
    const oppUlt = putSpirit(s, "p2", ULTIMATE, 3)
    s.players.p2.reserve = 4
    s.players.p2.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "F5 対話：持ち主（相手）にソウルコアを含めるか聞く")
    const includeOpt = (s.pendingChoice!.options ?? []).find((o) => o.includes("含める"))
    assert(includeOpt !== undefined, "F5 対話：含める選択肢がある")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: includeOpt! }) === null, "F5 対話：相手が含めるを選択")
    assert((s.players.p2.soulCore as { zone: string } | null)?.zone === "trash", "F5 対話：相手のソウルコアがトラッシュに移動")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "F5 動く：ソウルコアをトラッシュに置いたので相手アルティメットが破壊される")
}
{
    // 動かない（対話あり）：相手リザーブに通常3＋ソウルコア1。相手が「残す」を選ぶと破壊しない
    const s = game("f5-interactive-keep", true)
    const me = putSpirit(s, "p1", DARKS, 3) // Lv2
    const oppUlt = putSpirit(s, "p2", ULTIMATE, 3)
    s.players.p2.reserve = 4
    s.players.p2.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    const keepOpt = (s.pendingChoice!.options ?? []).find((o) => o.includes("残す"))
    assert(keepOpt !== undefined, "F5 対話：残す選択肢がある")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: keepOpt! }) === null, "F5 対話：相手が残すを選択")
    assert(s.players.p2.soulCore.zone === "reserve", "F5 動かない：ソウルコアはリザーブに残る")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "F5 動かない：ソウルコアを置いていないので破壊されない")
}
{
    // 動かない：ソウルコアが元から相手のトラッシュにあるときは破壊しない
    const s = game("f5-already-in-trash")
    const me = putSpirit(s, "p1", DARKS, 3) // Lv2
    const oppUlt = putSpirit(s, "p2", ULTIMATE, 3)
    s.players.p2.reserve = 3
    s.players.p2.trashCores = 1
    s.players.p2.soulCore = { zone: "trash" }
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "F5 動かない：元からトラッシュにソウルコアがあっても破壊されない")
}

console.log("=== 4. 残り5枚の発火確認（BSC25-018 / 042 / 046 / 047 / 021） ===")
{
    // BSC25-018 双璧武者サクマ・ガーディアン（e1 召喚時＋白連鎖バウンス／e2 合体時アタック時）
    const s = game("018-all")
    putSpirit(s, "p1", WHITE_SP, 1) // 白シンボル
    const oppUlt = putSpirit(s, "p2", ULTIMATE, 3)
    const me = putCombinedImajin(s, "p1", SAKUMA, 2) // 紫＋白＋黄＝3色
    const handBefore = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === handBefore + 1, "BSC25-018-e1：1枚ドロー")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId) && s.players.p2.hand.includes(ULTIMATE), "BSC25-018-e1：【連鎖：白】で相手アルティメットを手札に戻す")
    const oppSp = putSpirit(s, "p2", VANILLA, 5)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppSp.cores === 2, "BSC25-018-e2：自分のシンボル3色（紫・白・黄）ぶん3個除去")
}
{
    // BSC25-042 聖と魔の凱旋門（e1 異魔神召喚時ドロー／e2 Lv2 合体スピリットアタック時コア除去）
    const s = game("042-all")
    putNexus(s, "p1", ARCH, 1) // Lv2
    const oppSp = putSpirit(s, "p2", VANILLA, 3)
    const br = createInstance(IMAJIN_BRAVE, s.turn, 0)
    const handBefore = s.players.p1.hand.length
    fireFieldEventTriggers(s, "p1", "anyBraveSummoned", { pid: "p1", inst: br })
    assert(s.players.p1.hand.length === handBefore + 1, "BSC25-042-e1：異魔神ブレイヴ召喚時に1枚ドロー")
    const me = putCombinedImajin(s, "p1", ESPERANZA, 2)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppSp.cores === 2, "BSC25-042-e2：合体スピリットのアタック時に相手スピリットのコア1個除去")
}
{
    // BSC25-046 イマジンリターン（トラッシュの異魔神ブレイヴをコスト支払い召喚）
    const s = game("046-all")
    s.players.p1.hand = [IMAJIN_RETURN]
    s.players.p1.trashCards = []
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "BSC25-046-e1：トラッシュに異魔神が無ければ使用不可")
    s.players.p1.trashCards = [IMAJIN_BRAVE]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC25-046-e1：トラッシュの異魔神ブレイヴをコスト支払い召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === IMAJIN_BRAVE), "BSC25-046-e1：魔神姫が場に召喚された")
}
{
    // BSC25-047 デスハザード（異魔神合体なし→3個／あり→4個）
    const s1 = game("047-no-imajin")
    const opp1 = putSpirit(s1, "p2", VANILLA, 5)
    s1.players.p1.hand = [DEATH_HAZARD]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC25-047-e1：通常使用")
    assert(opp1.cores === 2, "BSC25-047-e1：異魔神合体なし→コア3個除去")

    const s2 = game("047-with-imajin")
    putCombinedImajin(s2, "p1", VANILLA, 2)
    const opp2 = putSpirit(s2, "p2", VANILLA, 5)
    s2.players.p1.hand = [DEATH_HAZARD]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BSC25-047-e1：異魔神合体あり使用")
    assert(opp2.cores === 1, "BSC25-047-e1：異魔神合体あり→コア4個除去")
}
{
    // BSC25-021 疾走猫デボン（e1 フラッシュ【神速】／e2 異魔神合体スピリットがいる間 BP+5000）
    const s = game("021-all")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [DEVON]
    s.players.p2.reserve = 5
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "BSC25-021-e1：フラッシュ【神速】で召喚")
    const devon = s.players.p2.field.spirits.find((x) => x.cardId === DEVON)!
    assert(effectiveBp(s, "p2", devon) === 1000, "BSC25-021-e2：異魔神合体スピリットなし→BP1000")
    putCombinedImajin(s, "p2", ESPERANZA, 2)
    assert(effectiveBp(s, "p2", devon) === 6000, "BSC25-021-e2：異魔神合体スピリットあり→BP+5000で6000")
}

console.log("すべてのチェックに合格しました 🎉（part1822）")
