// smoke パート1368（BS31 u06 / F5・F6・F7）
// F5：BS31-017 鎧闘鬼ラショウ 017-2「Lv2･Lv3 自分のトラッシュに[ソウルコア]がある間、
// 相手のネクサスすべてのLvコストを+2する」（levelCostMod の condition { soulCoreIn } を
// entryActive の1か所で読む）
// F6：BS31-020 堕落僧コクゴウ 020-1「Lv1･Lv2『お互いのアタックステップ』自分のトラッシュにある
// 系統：「呪鬼」/「霊獣」を持つスピリットカードすべてをコスト0として扱う」
// （costMod mode:"set" zones:["trash"]、読みは trashCardCostAs 1か所）
// F7：BS31-019 吸血陰陽師ヒレン 019-2「Lv2･Lv3『このスピリットのアタック時』
// このスピリットに[ソウルコア]が置かれているとき、自分のデッキを上から4枚破棄できる。
// その中のスピリットカード1枚につき、相手のスピリット/アルティメット1体のコア1個を
// 相手のリザーブに置く」（countCounter { lastMilled }。破棄0枚では空の記録で上書き）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost, trashCardCostAs } from "../../shared/cost"
import { sweepLevelCostDepletion } from "../../server/src/logic/EffectModules"
import { moveCardCandidates } from "../../server/src/logic/actions/moveCardsCandidates"

const RASHOU = "BS31-017" // 鎧闘鬼ラショウ（紫・スピリット・コスト4・系統「家臣」「呪鬼」）
const HIREN = "BS31-019" // 吸血陰陽師ヒレン（紫・スピリット・コスト5）
const KOKUGOU = "BS31-020" // 堕落僧コクゴウ（紫・スピリット・コスト5）
const NEXUS = "BS31-089" // No.22 サイレントヒル（緑・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const BRAVE = "BS19-X07" // 黒蟲の妖刀ウスバカゲロウ（緑・ブレイヴ・コスト5）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RASHOU).name === "鎧闘鬼ラショウ" && getCard(RASHOU).type === "spirit" && getCard(RASHOU).cost === 4 && getCard(RASHOU).family.includes("呪鬼"), "RASHOUは鎧闘鬼ラショウ（コスト4・呪鬼）")
    assert(getCard(HIREN).name === "吸血陰陽師ヒレン" && getCard(HIREN).type === "spirit" && getCard(HIREN).cost === 5, "HIRENは吸血陰陽師ヒレン")
    assert(getCard(KOKUGOU).name === "堕落僧コクゴウ" && getCard(KOKUGOU).type === "spirit" && getCard(KOKUGOU).cost === 5, "KOKUGOUは堕落僧コクゴウ")
    assert(getCard(NEXUS).name === "No.22 サイレントヒル" && getCard(NEXUS).type === "nexus", "NEXUSはNo.22 サイレントヒル")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(BRAVE).name === "黒蟲の妖刀ウスバカゲロウ" && getCard(BRAVE).type === "brave", "BRAVEはウスバカゲロウ")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット・ドラグサウルス")
}

function game(seed: string, phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cores: number) {
    const inst = createInstance(NEXUS, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F5-1. 動く場面（Lv2・ソウルコアが自分のトラッシュ・相手のネクサス） ===")
{
    const s = game("f5-1")
    putSpirit(s, "p1", RASHOU, 3) // Lv2
    s.players.p1.soulCore = { zone: "trash" }
    const bare = putNexus(s, "p2", 0)
    const two = putNexus(s, "p2", 2)
    refreshLevelAsOverrides(s)
    assert(bare.levelCostBonusContinuous === 2, `相手のネクサスのLvコストが+2する（実際: ${String(bare.levelCostBonusContinuous)}）`)
    sweepLevelCostDepletion(s)
    assert(!s.players.p2.field.nexuses.includes(bare), "コア0個の相手のネクサスはLv1コスト2を満たせず消滅する")
    assert(s.players.p2.field.nexuses.includes(two), "コア2個の相手のネクサスはLv1のまま残る")
}

console.log("=== F5-2. 動かない場面（ソウルコアがリザーブにある） ===")
{
    const s = game("f5-2")
    putSpirit(s, "p1", RASHOU, 3)
    s.players.p1.soulCore = { zone: "reserve" }
    const bare = putNexus(s, "p2", 0)
    refreshLevelAsOverrides(s)
    assert(bare.levelCostBonusContinuous === undefined, "ソウルコアがリザーブにある間はLvコストが上がらない")
    sweepLevelCostDepletion(s)
    assert(s.players.p2.field.nexuses.includes(bare), "コア0個の相手のネクサスも消滅しない")
}

console.log("=== F5-3. 動かない場面（Lv1・ソウルコアが自分のトラッシュ） ===")
{
    const s = game("f5-3")
    putSpirit(s, "p1", RASHOU, 1) // Lv1
    s.players.p1.soulCore = { zone: "trash" }
    const bare = putNexus(s, "p2", 0)
    refreshLevelAsOverrides(s)
    assert(bare.levelCostBonusContinuous === undefined, "Lv1ではLvコストが上がらない")
}

console.log("=== F6-1. 動く場面（アタックステップ・トラッシュの呪鬼スピリットカード） ===")
{
    const s = game("f6-1", "attack")
    putSpirit(s, "p1", KOKUGOU, 1)
    s.players.p1.trashCards = [RASHOU, VANILLA]
    refreshLevelAsOverrides(s)
    assert(trashCardCostAs(s, "p1", getCard(RASHOU)) === 0, "本来コスト4の呪鬼スピリットカードがコスト0として扱われる")
    assert(trashCardCostAs(s, "p1", getCard(VANILLA)) === undefined, "系統の合わないスピリットカードは変わらない")
    assert(effectiveCost(s, "p1", getCard(RASHOU), false, [], false, false, false, "trash") === 0, "トラッシュから召喚するコストも0になる")
    const cands = moveCardCandidates(s, "p1", "p2", {
        type: "moveCards",
        from: "trash",
        dest: "hand",
        count: 1,
        pick: { cardType: "spirit", cost: { max: 3 } },
    })
    assert(cands.includes(0), "コスト3以下を対象とする効果の候補に入る（対象判定もコスト0）")
}

console.log("=== F6-2. 動かない場面（メインステップ） ===")
{
    const s = game("f6-2", "main")
    putSpirit(s, "p1", KOKUGOU, 1)
    s.players.p1.trashCards = [RASHOU]
    refreshLevelAsOverrides(s)
    assert(trashCardCostAs(s, "p1", getCard(RASHOU)) === undefined, "メインステップでは元のコストのまま")
    const cands = moveCardCandidates(s, "p1", "p2", {
        type: "moveCards",
        from: "trash",
        dest: "hand",
        count: 1,
        pick: { cardType: "spirit", cost: { max: 3 } },
    })
    assert(!cands.includes(0), "コスト3以下を対象とする効果の候補に入らない")
}

console.log("=== F7-1. 動く場面（Lv2・ソウルコアあり・4枚破棄してスピリットカード2枚） ===")
{
    const s = game("f7-1", "attack")
    const hiren = putSpirit(s, "p1", HIREN, 2) // Lv2
    s.players.p1.soulCore = { zone: "instance", instanceId: hiren.instanceId }
    hiren.soulCoreOn = true
    const opp = putSpirit(s, "p2", VANILLA, 5)
    // 上から スピリット／ブレイヴ／スピリット／アルティメット（ブレイヴ・アルティメットは数えない）
    s.players.p1.deck = [VANILLA, BRAVE, VANILLA, ULTIMATE, ...Array.from({ length: 36 }, () => VANILLA)]
    refreshLevelAsOverrides(s)
    const reserveBefore = s.players.p2.reserve
    const err = act(s, "p1", { type: "attack", instanceId: hiren.instanceId })
    assert(err === null, `アタックできる（実際: ${String(err)}）`)
    assert(s.players.p1.trashCards.length === 4, `デッキを上から4枚破棄する（実際: ${s.players.p1.trashCards.length}枚）`)
    assert(opp.cores === 3, `相手のスピリット1体のコア2個を置く（実際: 残り${opp.cores}個）`)
    assert(s.players.p2.reserve === reserveBefore + 2, "置いたコア2個は相手のリザーブへ行く")
}

console.log("=== F7-2. 動かない場面（破棄が0枚：前の破棄の記録を数えない） ===")
{
    const s = game("f7-2", "attack")
    const hiren = putSpirit(s, "p1", HIREN, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: hiren.instanceId }
    hiren.soulCoreOn = true
    const opp = putSpirit(s, "p2", VANILLA, 5)
    s.players.p1.deck = []
    // 前の破棄でスピリットカード2枚が破棄された記録が残っている状態
    s.lastDeckMill = { pid: "p1", cardIds: [VANILLA, VANILLA] }
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "attack", instanceId: hiren.instanceId })
    assert(err === null, `アタックできる（実際: ${String(err)}）`)
    assert(s.lastDeckMill?.cardIds.length === 0, "破棄0枚でも空の記録で上書きされる")
    assert(opp.cores === 5, `前の破棄を数えず、相手のコアは置かれない（実際: 残り${opp.cores}個）`)
}

console.log("すべてのチェックに合格しました 🎉（part1368）")
