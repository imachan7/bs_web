// smoke パート1840（PROMO16 u02：P16-14・16・17・18・20・24・25・26・SJ16-16＋F8 alsoOriginalCost・F11 unnegatable）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    fireStepTriggers,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activeConstraints } from "../../shared/rules/constraints"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const NEXUS = "BS01-099" // 百識の谷（ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("P16-14").name === "偽りの神皇ミケガミ" && getCard("P16-14").cost === 4, "P16-14")
    assert(getCard("P16-16").name === "天魔王ゴッド・ゼクス -ロロノ型-" && getCard("P16-16").cost === 11, "P16-16")
    assert(getCard("P16-17").name === "［聖剣の乙女］ジャコミーナ・キット" && getCard("P16-17").cost === 4, "P16-17")
    assert(getCard("P16-18").name === "癸械獣スレッド・ブリッツェン" && getCard("P16-18").family.includes("機獣"), "P16-18")
    assert(getCard("P16-20").name === "丙の星獣スター・キャンベル" && getCard("P16-20").cost === 4, "P16-20")
    assert(getCard("P16-24").name === "己の爆獣ブルベロス" && getCard("P16-24").cost === 4, "P16-24")
    assert(getCard("P16-25").name === "［夢想水華］サワエル" && getCard("P16-25").cost === 6, "P16-25")
    assert(getCard("P16-26").name === "BooBooマン" && getCard("P16-26").cost === 3, "P16-26")
    assert(getCard("SJ16-16").name === "壬馬皇エグゼシュバーン" && getCard("SJ16-16").levels.length === 4, "SJ16-16")
    assert(getCard(VANILLA).cost === 1 && getCard(NEXUS).type === "nexus", "素材確認")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summon(s: GameState, cardId: string, cores = 1) {
    s.players.p1.hand = [cardId, ...s.players.p1.hand]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores })
    assert(err === null, `${cardId} 召喚が通る: ${err}`)
    return s.players.p1.field.spirits.find((sp) => sp.cardId === cardId)
}

console.log("=== 1. P16-14 封印＋ドロー／封印時・相手破壊で手札召喚 ===")
{
    const s = game("p16-14")
    s.players.p1.soulCore = { zone: "reserve" }
    const handBefore = 1
    const me = summon(s, "P16-14", 3)
    assert(me !== undefined, "P16-14が場に出る")
    assert((s.players.p1.soulCore.zone as string) === "life", "ソウルコアがライフへ")
    assert(s.players.p1.hand.length === handBefore, "ドローで手札が戻る（召喚-1+ドロー1）")
    // Lv2・封印時・相手破壊 → 手札の神皇（P16-14自身）を無償召喚
    s.players.p1.hand = ["P16-14"]
    destroySpirit(s, "p1", me!.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "P16-14"), "破壊時に手札の神皇が召喚される")
    // 自分の効果による破壊では出ない
    const s2 = game("p16-14-own")
    s2.players.p1.soulCore = { zone: "life" }
    const me2 = put(s2, "p1", "P16-14", 3)
    s2.players.p1.hand = ["P16-14"]
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === "P16-14"), "自分の効果の破壊では召喚されない")
}

console.log("=== 2. P16-16 無効化されない制約（F11）／召喚時破壊＋六天連鎖 ===")
{
    const s = game("p16-16-negate")
    const me = put(s, "p1", "P16-16", 1)
    me.timedEffectsDisabled = true
    const cs = activeConstraints(s, "p1", me)
    assert(cs.some((c) => c.type === "cantAttack"), "効果無効化を受けてもアタックできない")
    assert(cs.some((c) => c.type === "cantCombine"), "効果無効化を受けても合体できない")
    const normal = put(s, "p1", VANILLA, 1)
    normal.timedEffectsDisabled = true
    assert(!activeConstraints(s, "p1", normal).some((c) => c.type === "cantAttack"), "通常スピリットは制約を持たない")
    // アタック宣言も弾かれる
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(err !== null, `無効化中でもアタック宣言が弾かれる: ${err}`)
}
{
    const s = game("p16-16-summon")
    put(s, "p1", VANILLA, 1)
    put(s, "p1", NEXUS, 0)
    put(s, "p2", NEXUS, 0)
    s.players.p1.trashCards = ["BS34-016"]
    summon(s, "P16-16", 1)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "自分の他スピリットは破壊される")
    assert(s.players.p1.field.nexuses.length === 0, "自分のネクサスは破壊される")
    assert(s.players.p2.field.nexuses.length === 1, "相手のネクサスは破壊されない（Q18000）")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS34-016"), "六天連鎖でトラッシュの天魔王が召喚される")
}

console.log("=== 3. P16-17 オープンしてチーム回収 ===")
{
    const s = game("p16-17")
    s.players.p1.deck = ["P16-17", VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    summon(s, "P16-17", 1)
    assert(s.players.p1.hand.includes("P16-17"), "チームのスピリットが手札に加わる")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 3, "残りは破棄される")
}

console.log("=== 4. P16-18 召喚/ブロック時コア＋エンド回復 ===")
{
    const s = game("p16-18")
    const me = summon(s, "P16-18", 1)
    assert(me !== undefined && me.cores === 2, "召喚時にボイドからコア1個")
    fireTrigger(s, "p1", me!, "onBlock")
    assert(me!.cores === 3, "ブロック時にもコア1個")
    me!.isRested = true
    const ally = put(s, "p1", "P16-18", 1)
    ally.isRested = true
    fireStepTriggers(s, "end")
    assert(!me!.isRested && !ally.isRested, "エンドステップで機獣すべて回復（Lv2の自身含む）")
}

console.log("=== 5. P16-20 アクセルでトラッシュ回収→手元 ===")
{
    const s = game("p16-20")
    s.players.p1.hand = ["P16-20"]
    s.players.p1.trashCards = ["P16-26", "P16-26", "P16-20"]
    const attacker = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言でフラッシュ窓を開く")
    handleAction(s, s.priorityPlayer, { type: "pass" })
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P16-20-e2" })
    assert(err === null, `アクセルが通る: ${err}`)
    assert(s.players.p1.hand.filter((id) => id === "P16-26").length === 2, "漂精2枚が手札に戻る")
    assert(s.players.p1.trashCards.includes("P16-20"), "同名は戻らない")
    assert((s.players.p1.tegamoto ?? []).includes("P16-20"), "発揮後は手元に置く")
}

console.log("=== 6. P16-24 コスト1/2/3破壊＋封印時ミル ===")
{
    const s = game("p16-24")
    s.players.p1.soulCore = { zone: "life" }
    put(s, "p2", VANILLA, 1) // コスト1
    put(s, "p2", "P16-26", 1) // コスト3
    const deckBefore = s.players.p2.deck.length
    summon(s, "P16-24", 1)
    assert(s.players.p2.field.spirits.length === 0, "コスト1と3が破壊される")
    assert(s.players.p2.deck.length === deckBefore - 4, "破壊2体につき相手デッキ2枚ずつ破棄")
    const s2 = game("p16-24-nofuuin")
    put(s2, "p2", VANILLA, 1)
    const deck2 = s2.players.p2.deck.length
    summon(s2, "P16-24", 1)
    assert(s2.players.p2.deck.length === deck2, "封印時でなければミルしない")
}

console.log("=== 7. P16-25 フレンドでコスト3としても6としても扱う（F8・Q18002） ===")
for (const [friend, label, should] of [
    ["BSC28-037", "コスト3/4/5のフレンド", true],
    ["BSC28-009", "コスト6/7/8のフレンド", true],
    ["BSC28-002", "コスト2/4/8のフレンド", false],
] as const) {
    const s = game(`p16-25-${friend}`)
    const src = put(s, "p1", friend, 3)
    s.players.p1.deck = ["P16-25", ...s.players.p1.deck]
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: src.instanceId })
    assert(err === null, `${label}のアタックが通る: ${err}`)
    const summoned = s.players.p1.field.spirits.some((sp) => sp.cardId === "P16-25")
    assert(summoned === should, `${label}でP16-25が${should ? "召喚される" : "召喚されない"}`)
}
{
    const s = game("p16-25-summon")
    s.players.p1.trashCards = ["BS01-114"]
    const me = summon(s, "P16-25", 1)
    assert(s.players.p1.hand.includes("BS01-114"), "召喚時にトラッシュのマジックが手札に戻る")
    assert(me !== undefined && me.isRested === false, "そうしたとき回復する")
}

console.log("=== 8. P16-26 増食 ===")
{
    const s = game("p16-26")
    s.players.p1.deck = ["P16-26", VANILLA, ...s.players.p1.deck]
    summon(s, "P16-26", 1)
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === "P16-26").length === 2, "増食で漂精コスト3が無償召喚される")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りは破棄される")
}

console.log("=== 9. SJ16-16 最高Lv扱い／指定アタック制約／封印時アタック ===")
{
    const s = game("sj16-16")
    s.players.p1.soulCore = { zone: "life" }
    const me = summon(s, "SJ16-16", 1)
    assert(me !== undefined && currentLevel(me).level === 4, "召喚時に最高Lvとして扱う（Q18817）")
    assert(activeConstraints(s, "p1", me!).some((c) => c.type === "canDirectAttack"), "指定アタックの制約を持つ")
    put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    fireTrigger(s, "p1", me!, "onAttack")
    assert(s.players.p2.field.spirits.length === 0, "BP以下の相手を破壊する")
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.reserve === reserveBefore + 2, "相手ライフのコア1個がリザーブへ（破壊されたコア分と合わせて+2）")
}

console.log("すべてのチェックに合格しました 🎉（part1840）")
