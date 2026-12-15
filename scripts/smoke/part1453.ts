// smoke パート1453（SD32 u05：N2 自分のシンボル色数カウント＋【六天連鎖】ラベル、F4 return to:"hand" の coresToTrash 軸）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { ownSymbolColorCount, refreshBlockedByRule, spiritHasKeywordOrLabel } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const MAOUJIN = "SD32-007" // 魔王刃（白・マジック・コスト5）
const DARKNESS = "SD32-X01" // 黒皇武将ダークネス・グリフォン（紫/白・スピリット・コスト9）
const GOD_ZEKS = "SD32-X02" // 天魔王ゴッド・ゼクス（6色・スピリット・コスト8・シンボル白）
const SAMAYOU = "SD32-001" // さまよう甲冑（紫・白としても扱う・シンボル紫）
const ICHIBAN = "SD32-002" // イチバンスピアー（白・赤としても扱う・シンボル白）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・シンボル赤）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・究極シンボル）
const ROKUTENJO = "SD32-006" // 朱に染まる六天城（赤・ネクサス・Lv2ドローステップ+1枚＆1枚破棄）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MAOUJIN).name === "魔王刃" && getCard(MAOUJIN).type === "magic", "MAOUJINは魔王刃")
    assert(getCard(DARKNESS).name === "黒皇武将ダークネス・グリフォン" && getCard(DARKNESS).type === "spirit", "DARKNESSは黒皇武将ダークネス・グリフォン")
    assert(getCard(GOD_ZEKS).name === "天魔王ゴッド・ゼクス" && getCard(GOD_ZEKS).type === "spirit", "GOD_ZEKSは天魔王ゴッド・ゼクス")
    assert(getCard(SAMAYOU).name === "さまよう甲冑" && getCard(SAMAYOU).symbol[0] === "purple", "SAMAYOUは紫シンボル")
    assert(getCard(ICHIBAN).name === "イチバンスピアー" && getCard(ICHIBAN).symbol[0] === "white", "ICHIBANは白シンボル")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(ROKUTENJO).name === "朱に染まる六天城" && getCard(ROKUTENJO).type === "nexus", "ROKUTENJOは朱に染まる六天城")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const zone = getCard(cardId).type === "ultimate" ? s.players[pid].field.ultimates : s.players[pid].field.spirits
    zone.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N2 動く場面: シンボル3色（2色扱い含む）で【六天連鎖】が成立し相手スピリット・アルティメットの回復を止める ===")
{
    const s = game("n2-pass")
    const zeks = put(s, "p1", GOD_ZEKS, 2) // 白シンボル
    put(s, "p1", ICHIBAN, 1) // 白/赤シンボル
    put(s, "p1", SAMAYOU, 1) // 紫/白シンボル → 白・赤・紫の3色が作れる（Q16788）
    const oppSp = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", ULTIMATE, 1)
    oppSp.isRested = true
    oppUlt.isRested = true

    assert(ownSymbolColorCount(s.players.p1) === 3, `シンボル色数は3（実際=${ownSymbolColorCount(s.players.p1)}）`)
    assert(spiritHasKeywordOrLabel(s, "p1", zeks, "rokutenRensha"), "天魔王ゴッド・ゼクスは【六天連鎖】を持つ")
    assert(!spiritHasKeywordOrLabel(s, "p1", zeks, "rensa"), "【六天連鎖】は【連鎖】としては扱わない（Q16785）")
    assert(refreshBlockedByRule(s, "p2", oppSp, { by: "step" }), "相手スピリットはステップで回復できない")
    assert(refreshBlockedByRule(s, "p2", oppUlt, { by: "effect", sourceType: "magic" }), "相手アルティメットはマジック効果でも回復できない（Q16790）")
}

console.log("=== 2. N2 動かない場面: 2色扱い1体は1色カウント・究極シンボルは除外のため3色未満で不成立 ===")
{
    const s = game("n2-fail")
    put(s, "p1", GOD_ZEKS, 2) // 白シンボル（1色目）
    put(s, "p1", ICHIBAN, 1) // 白/赤シンボル（1シンボル1色なので最大2色目。Q16787）
    const ult = put(s, "p1", ULTIMATE, 1) // 純粋な究極シンボルは数えない（Q16789）
    const oppSp = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", ULTIMATE, 1)

    assert(ownSymbolColorCount(s.players.p1) === 2, `究極シンボル除外・1シンボル1色で色数は2（実際=${ownSymbolColorCount(s.players.p1)}）`)
    assert(!refreshBlockedByRule(s, "p2", oppSp, { by: "step" }), "3色未満なら相手スピリットは回復できる")
    assert(!refreshBlockedByRule(s, "p2", oppUlt, { by: "step" }), "3色未満なら相手アルティメットも回復できる")

    // 究極シンボルに色としても扱う継続付与（ultimateSymbolAsContinuous）があればその1色として数える
    ult.ultimateSymbolAsContinuous = ["green"]
    assert(ownSymbolColorCount(s.players.p1) === 3, "色としても扱う究極シンボルは1色として数える")
    assert(refreshBlockedByRule(s, "p2", oppSp, { by: "step" }), "3色になれば【六天連鎖】が発揮する")
}

console.log("=== 3. F4 動く場面: ソウルコア使用召喚のダークネス・グリフォンで手札に戻した相手のコアすべて（ソウルコア含む）がトラッシュへ ===")
{
    const s = game("f4-pass")
    put(s, "p1", ICHIBAN, 1) // 白/赤
    put(s, "p1", SAMAYOU, 1) // 紫/白（ダークネス・グリフォン自身の白と合わせて3色）
    const oppSp1 = put(s, "p2", VANILLA, 2)
    const oppSp2 = put(s, "p2", VANILLA, 1)
    const oppUlt = put(s, "p2", ULTIMATE, 3)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: oppSp1.instanceId }) // oppSp1 は計3コア（内ソウルコア1）

    const oppReserveBefore = s.players.p2.reserve
    const oppTrashBefore = s.players.p2.trashCores
    s.players.p1.hand = [DARKNESS]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア使用召喚に成功: ${err}`)

    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "相手のスピリット2体・アルティメット1体がすべて手札に戻った")
    assert(s.players.p2.reserve === oppReserveBefore, `相手リザーブは増えない（${oppReserveBefore} → ${s.players.p2.reserve}）`)
    assert(s.players.p2.trashCores === oppTrashBefore + 7, `相手トラッシュのコアが7個増える（実際=${s.players.p2.trashCores - oppTrashBefore}）`)
    assert(s.players.p2.soulCore?.zone === "trash", `相手のソウルコアもトラッシュへ置かれる（実際=${s.players.p2.soulCore?.zone}）`)
    void oppSp2
    void oppUlt
}

console.log("=== 4. F4 動かない場面: 通常コアのみで召喚した場合は戻した相手のコアはリザーブへ ===")
{
    const s = game("f4-fail")
    put(s, "p1", ICHIBAN, 1)
    put(s, "p1", SAMAYOU, 1)
    const oppSp1 = put(s, "p2", VANILLA, 2)
    const oppUlt = put(s, "p2", ULTIMATE, 3)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: oppSp1.instanceId }) // oppSp1 は計3コア（内ソウルコア1）

    const oppReserveBefore = s.players.p2.reserve
    const oppTrashBefore = s.players.p2.trashCores
    s.players.p1.hand = [DARKNESS]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: false })
    assert(err === null, `通常コアのみ召喚に成功: ${err}`)

    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "相手のスピリット・アルティメットが手札に戻った")
    assert(s.players.p2.reserve === oppReserveBefore + 6, `相手リザーブに6個戻る（実際=${s.players.p2.reserve - oppReserveBefore}）`)
    assert(s.players.p2.trashCores === oppTrashBefore, `相手トラッシュは増えない（${oppTrashBefore} → ${s.players.p2.trashCores}）`)
    assert(s.players.p2.soulCore?.zone === "reserve", `相手のソウルコアはリザーブへ戻る（実際=${s.players.p2.soulCore?.zone}）`)
    void oppUlt
}

console.log("=== 5. 朱に染まる六天城（SD32-006）: Lv2で自分のドローステップ+1枚＆ドロー後1枚破棄／Lv1では増えない ===")
{
    const s = createGame("rokutenjo-lv2", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "start"
    s.players.p1.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.field.nexuses.push(createInstance(ROKUTENJO, s.turn, 1)) // Lv2
    refreshLevelAsOverrides(s)
    runTurnStart(s)
    assert(s.players.p1.deck.length === 38, `Lv2でドローステップに2枚引く（残りデッキ=${s.players.p1.deck.length}）`)
    assert(s.players.p1.trashCards.length === 1, `ドロー後に手札1枚を破棄する（トラッシュ=${s.players.p1.trashCards.length}）`)
    assert(s.players.p1.hand.length === 1, `手札は1枚残る（実際=${s.players.p1.hand.length}）`)
}
{
    const s = createGame("rokutenjo-lv1", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "start"
    s.players.p1.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.field.nexuses.push(createInstance(ROKUTENJO, s.turn, 0)) // Lv1
    refreshLevelAsOverrides(s)
    runTurnStart(s)
    assert(s.players.p1.deck.length === 39, `Lv1ではドローは増えず1枚（残りデッキ=${s.players.p1.deck.length}）`)
    assert(s.players.p1.trashCards.length === 0, `Lv1では破棄も起きない（トラッシュ=${s.players.p1.trashCards.length}）`)
    assert(s.players.p1.hand.length === 1, `手札は1枚（実際=${s.players.p1.hand.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1453）")
