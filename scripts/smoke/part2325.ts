// smoke パート2325（BS51-XX01 魔星神ゾディアック・デスペリア。設計: docs/design/REST_PARTS_gw20.md）
import {
    assert,
    createGame,
    destroySpirit,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const ZODIAC = "BS51-XX01" // 魔星神ゾディアック・デスペリア（紫・コスト7・光導）
const GW = "BS47-X07" // 創界神ホルス（創界神ネクサス）
const KOUDOU = "BS47-005" // 天星12宮 雷星獣ドラグ・タウラス（スピリット・光導）
const RECOVER = "BS01-014" // ドラグノ祈祷師（召喚時：自分のトラッシュからスピリット1枚回収）
const OPP_EXCLUDE = "BS49-072" // 天空勇士ケン・フェザント（Lv4アタック時：相手トラッシュ/手元から3枚除外）
const TRASH_SUMMON = "BS05-004" // 妖狐キュービック（破壊時：トラッシュからコスト5-7紫スピリット召喚・系統：霊獣）
const TRASH_COUNT = "BS35-020" // 紫煙麒麟（召喚時：トラッシュの系統「霊獣」スピリット枚数だけ相手コア除去）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZODIAC).name === "魔星神ゾディアック・デスペリア" && getCard(ZODIAC).type === "spirit", "ZODIAC確認")
    assert(getCard(GW).name === "創界神ホルス" && getCard(GW).type === "nexus", "GW確認")
    assert(getCard(KOUDOU).family.includes("光導") && getCard(KOUDOU).type === "spirit", "KOUDOU確認")
    assert(getCard(RECOVER).name === "ドラグノ祈祷師" && getCard(RECOVER).type === "spirit", "RECOVER確認")
    assert(getCard(OPP_EXCLUDE).name === "天空勇士ケン・フェザント" && getCard(OPP_EXCLUDE).type === "ultimate", "OPP_EXCLUDE確認")
    assert(getCard(TRASH_SUMMON).name === "妖狐キュービック" && getCard(TRASH_SUMMON).family.includes("霊獣"), "TRASH_SUMMON確認")
    assert(getCard(TRASH_COUNT).name === "紫煙麒麟" && getCard(TRASH_COUNT).type === "spirit", "TRASH_COUNT確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function summonFromHand(s: GameState, pid: "p1" | "p2", cardId: string): void {
    const p = s.players[pid]
    p.hand.push(cardId)
    const idx = p.hand.length - 1
    handleAction(s, pid, { type: "summon", handIndex: idx })
}

console.log("=== 1. 召喚時(e1)：デッキ12枚破棄→双方の創界神破壊＆トラッシュ耐性付与 ===")
{
    const s = game("e1-ok")
    putOnField(s, "p1", GW, 2)
    putOnField(s, "p2", GW, 2)
    // 破棄される12枚の中に光導スピリット4枚＋霊獣2枚を入れておく
    s.players.p1.deck = [
        KOUDOU, KOUDOU, KOUDOU, KOUDOU,
        TRASH_SUMMON, TRASH_SUMMON,
        VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA,
        VANILLA, VANILLA, VANILLA,
    ]
    summonFromHand(s, "p1", ZODIAC)

    assert(s.players.p1.deck.length === 3, `デッキ12枚破棄で残り3枚（実際: ${s.players.p1.deck.length}）`)
    assert(s.players.p1.field.grandwalkers.length === 0, "自分の創界神が破壊される")
    assert(s.players.p2.field.grandwalkers.length === 0, "相手の創界神が破壊される")

    // (a) 自分のトラッシュ回収は効かない
    const trashBeforeRecover = s.players.p1.trashCards.length
    const handBeforeRecover = s.players.p1.hand.length
    summonFromHand(s, "p1", RECOVER)
    assert(s.players.p1.trashCards.length === trashBeforeRecover, "自分のトラッシュ回収が効かない")
    assert(s.players.p1.hand.length === handBeforeRecover, "手札が増えない")

    // (b) 自分のトラッシュからの召喚も効かない
    const fox = putOnField(s, "p1", TRASH_SUMMON, 1)
    s.players.p1.trashCards.push(ZODIAC)
    const fieldBeforeSummon = s.players.p1.field.spirits.length
    destroySpirit(s, "p1", fox.instanceId)
    assert(s.players.p1.field.spirits.length === fieldBeforeSummon - 1, "自分のトラッシュ召喚が効かない")

    // (c) 後からトラッシュに置かれたカードも耐性の対象
    s.players.p1.trashCards.push(VANILLA)
    const trashAfterPush = s.players.p1.trashCards.length
    summonFromHand(s, "p1", RECOVER)
    assert(s.players.p1.trashCards.length === trashAfterPush, "後からトラッシュに入ったカードも回収されない")

    // (d) 枚数・系統の参照は妨げられない（BS35-020が霊獣スピリット枚数だけ相手コアを除去する）
    const oppSp = putOnField(s, "p2", VANILLA, 5)
    summonFromHand(s, "p1", TRASH_COUNT)
    assert(oppSp.cores < 5, `トラッシュの系統枚数参照は妨げられない（残コア: ${oppSp.cores}）`)

    // (e) 相手のトラッシュは保護されない（相手は自分のトラッシュから回収できる）
    s.turnPlayer = "p2"
    s.players.p2.trashCards.push(VANILLA)
    const p2TrashBefore = s.players.p2.trashCards.length
    summonFromHand(s, "p2", RECOVER)
    assert(s.players.p2.trashCards.length === p2TrashBefore - 1, "相手のトラッシュは保護されない")

    // (f) 相手によるトラッシュ除外も効かない
    s.phase = "attack"
    const oppUlt = putOnField(s, "p2", OPP_EXCLUDE, 3)
    const p1TrashBeforeOpp = s.players.p1.trashCards.length
    handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(s.players.p1.trashCards.length === p1TrashBeforeOpp, "相手によるトラッシュ除外も効かない")
    assert(s.players.p1.excludedCards.length === 0, "除外ゾーンに移らない")
    s.battle = null

    // (g) BS51-XX01が場を離れた後も保護が続く
    s.turnPlayer = "p1"
    s.phase = "main"
    const zodiacInst = s.players.p1.field.spirits.find((sp) => sp.cardId === ZODIAC)!
    destroySpirit(s, "p1", zodiacInst.instanceId)
    const trashAfterLeave = s.players.p1.trashCards.length
    summonFromHand(s, "p1", RECOVER)
    assert(s.players.p1.trashCards.length === trashAfterLeave, "BS51-XX01が破壊された後もトラッシュ耐性が続く")
}

console.log("=== 2. 召喚時(e1)：デッキ11枚では払えず何も起きない ===")
{
    const s = game("e1-short-deck")
    putOnField(s, "p1", GW, 2)
    putOnField(s, "p2", GW, 2)
    s.players.p1.deck = Array.from({ length: 11 }, () => VANILLA)
    s.players.p1.trashCards.push(VANILLA)
    summonFromHand(s, "p1", ZODIAC)

    assert(s.players.p1.deck.length === 11, "デッキ11枚では12枚破棄できず減らない")
    assert(s.players.p1.field.grandwalkers.length === 1, "自分の創界神が残る")
    assert(s.players.p2.field.grandwalkers.length === 1, "相手の創界神が残る")
    const trashBefore = s.players.p1.trashCards.length
    summonFromHand(s, "p1", RECOVER)
    assert(s.players.p1.trashCards.length === trashBefore - 1, "耐性が付いておらず回収できる")
}

console.log("=== 2b. 召喚時(e1)：創界神ネクサスが無くても発揮でき、耐性は付く ===")
{
    const s = game("e1-no-gw")
    s.players.p1.deck = Array.from({ length: 15 }, () => VANILLA)
    summonFromHand(s, "p1", ZODIAC)
    assert(s.players.p1.deck.length === 3, `12枚破棄する（残り ${s.players.p1.deck.length}）`)
    const trashBefore = s.players.p1.trashCards.length
    summonFromHand(s, "p1", RECOVER)
    assert(s.players.p1.trashCards.length === trashBefore, "耐性が付いていて回収できない")
}

console.log("=== 3. アタック時(e2)：耐性下でも自身の光導4枚除外→相手1体破壊＆回復 ===")
{
    const s = game("e2-ok")
    s.players.p1.deck = [
        KOUDOU, KOUDOU, KOUDOU, KOUDOU,
        VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA,
        VANILLA, VANILLA,
    ]
    summonFromHand(s, "p1", ZODIAC)
    const zodiac = s.players.p1.field.spirits.find((sp) => sp.cardId === ZODIAC)!
    zodiac.cores = 2 // Lv2
    const oppSp = putOnField(s, "p2", VANILLA, 1)

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zodiac.instanceId })

    assert(s.players.p1.excludedCards.filter((id) => id === KOUDOU).length === 4, "自分のBS51-XX01はトラッシュ耐性を貫通して光導4枚を除外できる")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手スピリット1体を破壊する")
    assert(!zodiac.isRested, "このスピリットが回復する")
}

console.log("=== 4. アタック時(e2)：光導3枚では除外できず不発 ===")
{
    const s = game("e2-short")
    const zodiac = putOnField(s, "p1", ZODIAC, 2)
    s.players.p1.trashCards = [KOUDOU, KOUDOU, KOUDOU, VANILLA]
    const oppSp = putOnField(s, "p2", VANILLA, 1)

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zodiac.instanceId })

    assert(s.players.p1.excludedCards.length === 0, "3枚では除外されない")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手スピリットは破壊されない")
    assert(zodiac.isRested, "回復しない")
}

console.log("=== 5. アタック時(e2)：Lv1では発揮しない ===")
{
    const s = game("e2-lv1")
    const zodiac = putOnField(s, "p1", ZODIAC, 1)
    s.players.p1.trashCards = [KOUDOU, KOUDOU, KOUDOU, KOUDOU]
    const oppSp = putOnField(s, "p2", VANILLA, 1)

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zodiac.instanceId })

    assert(s.players.p1.excludedCards.length === 0, "Lv1では除外されない")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "Lv1では破壊されない")
    assert(zodiac.isRested, "Lv1では回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part2325）")
