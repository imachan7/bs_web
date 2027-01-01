// smoke パート2407（BS5253-u20：BS53-077 蒼流線 / BS53-CP01 「オリジンズ02」アロンダイ / BS53-CP03 「千年杉」ヤクーツォーク）
// 設計：docs/design/BS5253_PLAN_basic.md（BS53-077・BS53-CP01・BS53-CP03）・BS5253_PARTS.md（F5253-40・41・42）・BS53_QA.md
import {
    assert,
    createGame,
    declareBlock,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
    takeLifeAndResolve,
    viewFor,
} from "./helpers"
import type { GameState } from "./helpers"
import { canSwapWithFieldSpirit } from "../../shared/rules/handSwap"
import { instAllCosts } from "../../shared/rules/level"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { cardHasFamily } from "../../shared/rules/keywordState"

const SORYUSEN = "BS53-077" // 蒼流線（青・マジック・コスト3・起幻）
const ARONDAI = "BS53-CP01" // 「オリジンズ02」アロンダイ（赤・スピリット・コスト9）
const YAKUTSOOK = "BS53-CP03" // 「千年杉」ヤクーツォーク（緑・スピリット・コスト9）
const MINION_TOKEN = "BS53-T001" // 裏向きスピリット（ミニオン）

const KIGEN_SPIRIT = "BS52-001" // リューマン・ダッシュ（赤・起幻）
const ALEX = "BS43-071" // 選ばれし探索者アレックス（全色・セット中耐性・ライフ減少後バースト）
const RED_BURST = "BS14-092" // 烈光閃刃（赤・マジック・ライフ減少後バースト：BP3000以下全破壊）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・シンボル1）
const SYM2_SPIRIT = "BS16-053" // イルルヤンカッシュ（青・シンボル2）
const KOURIN_CARD = "BS43-003" // 煌星第五使徒テティス（赤のスピリットに煌臨可）
const TOTH_TEMPLE = "BS47-095" // トトの聖刻神殿（Lv2：緑の効果でトラッシュのコア移動不可）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SORYUSEN).name === "蒼流線" && getCard(SORYUSEN).type === "magic", "BS53-077は蒼流線")
    assert(getCard(ARONDAI).name === "「オリジンズ02」アロンダイ" && getCard(ARONDAI).type === "spirit", "BS53-CP01はアロンダイ")
    assert(getCard(YAKUTSOOK).name === "「千年杉」ヤクーツォーク" && getCard(YAKUTSOOK).type === "spirit", "BS53-CP03はヤクーツォーク")
    assert(getCard(MINION_TOKEN).cost === 1 && getCard(MINION_TOKEN).family.includes("ミニオン"), "BS53-T001はコスト1ミニオン")
    assert(getCard(KIGEN_SPIRIT).family.includes("起幻"), "BS52-001は起幻")
    assert(getCard(ALEX).name === "選ばれし探索者アレックス", "BS43-071はアレックス")
    assert(getCard(RED_BURST).colors.includes("red") && getCard(RED_BURST).type === "magic", "BS14-092は赤マジックバースト")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002はバニラ")
    assert(getCard(SYM2_SPIRIT).symbol.length === 2, "BS16-053はシンボル2")
    assert(getCard(KOURIN_CARD).name === "煌星第五使徒テティス", "BS43-003はテティス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function passFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle && s.pendingChoice === null) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS53-077 e1: 場外でも系統：「起幻」を持つ ===")
{
    const s = game("soryusen-e1")
    s.players.p1.hand.push(SORYUSEN)
    assert(cardHasFamily(s, "p1", getCard(SORYUSEN), "起幻"), "e1: 手札でも系統「起幻」を持つ")
}

console.log("=== 2. BS53-077 e2（F5253-40）動く: 相手フィールドにシンボルが無い間、起幻スピリットのアタックでアレックスのバースト効果を発揮できない（Q25717） ===")
{
    const s = game("soryusen-e2-works")
    const atk = putOnField(s, "p1", KIGEN_SPIRIT, 1)
    s.players.p1.hand = [SORYUSEN]
    placeBurst(s, "p2", ALEX)
    const p2HandBefore = s.players.p2.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップへ")
    // フラッシュで蒼流線を使う（相手フィールドにシンボル0）
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    // 相手がフラッシュパス → 自分が蒼流線を使用
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    passFlash(s)
    // ライフで受ける（アタック開始後に蒼流線を撃った場合は次のアタックで付与効果が効くので、ここはいったん確認用に次アタックも試す）
    // 1回目のアタックはすでにアタック宣言後なので、2体目の起幻スピリットでアタックする
    takeLifeAndResolve(s, "p2")
    // アレックスを発動しないように新しい盤面でアタック前に蒼流線を使う形を検証
    const s2 = game("soryusen-e2-works2")
    const atk1 = putOnField(s2, "p1", VANILLA, 1)
    const atk2 = putOnField(s2, "p1", KIGEN_SPIRIT, 1)
    s2.players.p1.hand = [SORYUSEN]
    placeBurst(s2, "p2", ALEX)
    handleAction(s2, "p1", { type: "nextPhase" })
    // 1体目でアタックしてフラッシュで蒼流線を使い、ブロックさせてから2体目の起幻でアタック
    const blk = putOnField(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    passFlash(s2)
    declareBlock(s2, "p2", blk.instanceId)
    passFlash(s2) // 相打ちで相手の場からシンボルが消える
    assert(s2.players.p2.field.spirits.length === 0, "相手フィールドにシンボルが0になる")
    // 2体目の起幻スピリットでアタック
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    passFlash(s2)
    const lifeBefore = s2.players.p2.life
    const handBefore = s2.players.p2.hand.length
    handleAction(s2, "p2", { type: "takeLife" })
    // ライフ減少後、アレックス（セット中耐性あり）は発動自体はできるが、効果は発揮せずトラッシュへ行く（Q25717）
    assert(s2.players.p2.burst === null, "発動宣言は成立してバーストはトラッシュへ置かれる")
    assert(s2.players.p2.trashCards.includes(ALEX), "アレックスはトラッシュに置かれている")
    assert(s2.players.p2.life === lifeBefore - 1, "アレックスのライフ回復効果は発揮しない")
    assert(s2.players.p2.hand.length === handBefore, "アレックスのドロー効果は発揮しない")
    assert(p2HandBefore === 0, "前提確認")
}

console.log("=== 3. BS53-077 e2（F5253-40）動かない: 相手フィールドのシンボルと同じ色を含むバースト効果は発揮できる ===")
{
    const s = game("soryusen-e2-same-color")
    const atk1 = putOnField(s, "p1", VANILLA, 1)
    const atk2 = putOnField(s, "p1", KIGEN_SPIRIT, 1)
    const small = putOnField(s, "p1", VANILLA, 1) // BP1000（烈光閃刃のBP3000以下破壊対象）
    s.players.p1.hand = [SORYUSEN]
    const blk = putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1) // 相手フィールドに残る赤シンボル
    placeBurst(s, "p2", RED_BURST)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    passFlash(s)
    declareBlock(s, "p2", blk.instanceId)
    passFlash(s)
    // 起幻スピリットでアタック → 相手フィールドに赤シンボルがあるので赤のバーストは発揮できる
    handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.trashCards.includes(RED_BURST), "烈光閃刃が発動してトラッシュへ")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === small.instanceId), "同色シンボルありのため烈光閃刃の効果が発揮しBP1000が破壊された")
}

console.log("=== 4. BS53-CP01 e1（F5253-41）動く: デッキ上2枚を裏向きミニオンとして置き、アタック・破壊で表向きトラッシュ（Q8464/8465/8466/8469） ===")
{
    const s = game("arondai-e1-works")
    s.players.p1.hand = [ARONDAI]
    s.players.p1.trashCores = 2
    s.players.p1.deck = [RED_BURST, VANILLA, VANILLA, VANILLA]
    const summonsBefore = (s.summonsThisTurn?.p1?.length ?? 0)
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const minions = s.players.p1.field.spirits.filter((sp) => sp.cardId === MINION_TOKEN)
    assert(minions.length === 2, "デッキ上2枚が裏向きミニオンとして場に出る")
    assert(s.players.p1.trashCores === 9, "トラッシュの通常コア2個が置かれた（元2+召喚コスト9-配置2=9）")
    assert((s.summonsThisTurn?.p1?.length ?? 0) === summonsBefore + 1, "裏向き配置は召喚扱いにならない（Q8469）")
    const m0 = minions[0]!
    const m1 = minions[1]!
    assert(m0.faceDownCardId === RED_BURST && m1.faceDownCardId === VANILLA, "元のカードIDを保持する")
    assert(instAllCosts(m0)[0] === 1, "コスト1")
    assert(effectiveBp(s, "p1", m0) === 1000, "Lv1 BP1000")
    assert(spiritHasFamily(s, "p1", m0, "ミニオン"), "系統：「ミニオン」を持つ")
    assert(instanceSymbolCount(m0) === 1 && getCard(m0.cardId).colors.includes("red"), "赤シンボル1つの赤スピリット")
    assert(getCard(m0.cardId).effect === "" && getCard(m0.cardId).effects.length === 0, "効果の記述を持たない（Q8465）")
    // 秘匿性（Q8464）
    const p1View = viewFor(s, { kind: "player", pid: "p1" })
    const p2View = viewFor(s, { kind: "player", pid: "p2" })
    const p1Minion = p1View.players.p1.field.spirits.find((sp) => sp.instanceId === m0.instanceId)
    const p2Minion = p2View.players.p1.field.spirits.find((sp) => sp.instanceId === m0.instanceId)
    assert(p1Minion?.faceDownCardId === RED_BURST, "持ち主は表の内容を確認できる（Q8464）")
    assert(p2Minion?.faceDownCardId === undefined, "相手には裏向きの中身を見せない（Q8464）")
    // アタックできる
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: m0.instanceId })
    assert(s.battle?.attackerInstanceId === m0.instanceId, "裏向きミニオンでアタックできる")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 4, "アタックで相手ライフが1減る")
    // 破壊されれば表向きでトラッシュへ行く（マジックカードでも。Q8466）
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 1000 } })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === m0.instanceId), "場から離れた")
    assert(s.players.p1.trashCards.includes(RED_BURST), "破壊された元のカード（マジック）が表向きでトラッシュへ置かれた（Q8466）")
}

console.log("=== 5. BS53-CP01 e1（F5253-41）対話あり: 枚数選択で1枚だけ置ける ===")
{
    const s = game("arondai-e1-interactive", true)
    s.players.p1.hand = [ARONDAI]
    s.players.p1.trashCores = 2
    s.players.p1.deck = [RED_BURST, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "対話ありでは枚数選択の PendingChoice が立つ")
    handleAction(s, "p1", { type: "resolveChoice", option: "1" })
    const minions = s.players.p1.field.spirits.filter((sp) => sp.cardId === MINION_TOKEN)
    assert(minions.length === 1, "1枚だけ裏向きミニオンが置かれた")
    assert(s.players.p1.trashCores === 10, "トラッシュのコアも1個だけ置かれた（元2+召喚コスト9-配置1=10）")
}

console.log("=== 6. BS53-CP01 e1（F5253-41）動かない: 手札/手元/デッキに戻るとき待機解決後に破棄される（Q8467） ===")
{
    const s = game("arondai-e1-bounce-trash")
    s.players.p1.hand = [ARONDAI]
    s.players.p1.trashCores = 2
    s.players.p1.deck = [RED_BURST, ALEX, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const [mHand, mDeck] = s.players.p1.field.spirits.filter((sp) => sp.cardId === MINION_TOKEN)
    assert(mHand !== undefined && mDeck !== undefined, "2体出た")
    // 手札に戻す → 手札に入らず破棄（トラッシュへ）
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { maxBp: 1000 } })
    assert(!s.players.p1.hand.includes(RED_BURST) && !s.players.p1.hand.includes(MINION_TOKEN), "手札には入らない")
    assert(s.players.p1.trashCards.includes(RED_BURST), "手札に戻るとき破棄されて元のカードがトラッシュへ（Q8467）")
    // デッキの下に戻す → デッキに入らず破棄（トラッシュへ）
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1, filter: { maxBp: 1000 } })
    assert(s.players.p1.deck.length === deckBefore, "デッキには戻らない")
    assert(s.players.p1.trashCards.includes(ALEX), "デッキに戻るとき破棄されて元のカードがトラッシュへ（Q8467）")
    // 手元に戻す → 手元に入らず破棄（トラッシュへ）
    s.players.p1.trashCores = 1
    s.players.p1.deck = [SYM2_SPIRIT, VANILLA]
    resolveAction(s, "p1", null, { type: "placeDeckFaceDownAsSpirit", max: 1, profileCardId: MINION_TOKEN, coreFrom: "trash", excludeSoulCore: true, coresPerCard: 1 })
    resolveAction(s, "p2", null, { type: "return", to: "tegamoto", count: 1, filter: { maxBp: 1000 } })
    assert(!s.players.p1.tegamoto.includes(SYM2_SPIRIT) && !s.players.p1.tegamoto.includes(MINION_TOKEN), "手元には入らない")
    assert(s.players.p1.trashCards.includes(SYM2_SPIRIT), "手元に戻るとき破棄されて元のカードがトラッシュへ（Q8467）")
}

console.log("=== 7. BS53-CP01 e1（F5253-41）入れ替え不可 ＆ 煌臨は可能（Q8468） ===")
{
    const s = game("arondai-e1-swap-kourin")
    s.players.p1.hand = [ARONDAI]
    s.players.p1.trashCores = 1
    s.players.p1.deck = [RED_BURST, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const minion = s.players.p1.field.spirits.find((sp) => sp.cardId === MINION_TOKEN)!
    assert(!canSwapWithFieldSpirit(s, "p1", minion, {}, { sourceCardId: VANILLA, isChange: true, oldDest: "hand" }), "裏向きミニオンは入れ替え不可")
    // 煌臨は条件を満たせば可能（Q8468）
    s.players.p1.hand = [KOURIN_CARD]
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: minion.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: minion.instanceId })
    assert(minion.cardId === KOURIN_CARD, "裏向きミニオンに《煌臨》できた（Q8468）")
    assert(minion.faceDownCardId === undefined, "煌臨後は裏向きフラグが外れる")
    assert(minion.kourinOrigins?.includes(RED_BURST) === true, "元のカードが表向きで煌臨元カードになる")
}

console.log("=== 8. BS53-CP01 e1（F5253-41）動かない: ソウルコアのみ／トラッシュコア移動禁止 ===")
{
    const s = game("arondai-e1-soul-only")
    const ar = putOnField(s, "p1", ARONDAI, 1)
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    resolveAction(s, "p1", ar, { type: "placeDeckFaceDownAsSpirit", max: 2, profileCardId: MINION_TOKEN, coreFrom: "trash", excludeSoulCore: true, coresPerCard: 1 })
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === MINION_TOKEN), "トラッシュに[ソウルコア]しか無ければ置けない")
    // coreGainCap（トラッシュのコアを移動できない）が効く
    const s2 = game("arondai-e1-trash-cap")
    putOnField(s2, "p2", TOTH_TEMPLE, 1) // Lv2: 緑の効果でトラッシュコア移動不可
    s2.players.p1.trashCores = 2
    resolveAction(s2, "p1", null, { type: "placeDeckFaceDownAsSpirit", max: 2, profileCardId: MINION_TOKEN, coreFrom: "trash", excludeSoulCore: true, coresPerCard: 1 }, undefined, ["green"], "spirit")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === MINION_TOKEN), "coreGainCap でトラッシュのコア移動が禁止されているときは置けない")
}

console.log("=== 9. BS53-CP01 e2: Lv2アタック時、このターン自分のスピリットがブロックされたとき相手ライフ-1 ===")
{
    const s = game("arondai-e2")
    const arondai = putOnField(s, "p1", ARONDAI, 3) // Lv2
    const blk = putOnField(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: arondai.instanceId })
    passFlash(s)
    const lifeBefore = s.players.p2.life
    declareBlock(s, "p2", blk.instanceId)
    passFlash(s)
    assert(s.players.p2.life === lifeBefore - 1, "e2: ブロックされたとき相手のライフのコア1個がリザーブに置かれた")
}

console.log("=== 10. BS53-CP03 e2: Lv2アタック時シンボルが緑4つになり、バトル後は元に戻る ===")
{
    const s = game("yakutsook-e2")
    const yaku = putOnField(s, "p1", YAKUTSOOK, 4) // Lv2
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: yaku.instanceId })
    assert(instanceSymbolCount(yaku) === 4, "アタック中はシンボル4つ")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 1, "ブロックされなければライフが4減る（5→1）")
    assert(instanceSymbolCount(yaku) === 1, "バトル終了後は元のシンボル1つに戻る")
}

console.log("=== 11. BS53-CP03 e1: BP比べで相手スピリットだけ破壊したときシンボル数ぶんライフ貫通 ===")
{
    const s = game("yakutsook-e1")
    const yaku = putOnField(s, "p1", YAKUTSOOK, 4) // Lv2 BP15000 シンボル4
    const blk = putOnField(s, "p2", VANILLA, 1) // BP1000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: yaku.instanceId })
    passFlash(s)
    declareBlock(s, "p2", blk.instanceId)
    passFlash(s)
    assert(s.players.p2.life === 1, "e1: BP勝ちでシンボル4つぶん相手ライフ4個がリザーブに置かれた（5→1）")
}

console.log("=== 12. BS53-CP03 e3（F5253-42）動く: 相手のターンLv3でシンボル2のアタックがライフ1だけ減る ===")
{
    const s = game("yakutsook-e3-sym2")
    putOnField(s, "p2", YAKUTSOOK, 6) // Lv3（p1のターン＝p2にとって相手のターン）
    const atk = putOnField(s, "p1", SYM2_SPIRIT, 1) // シンボル2
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 4, "e3: シンボル2のアタックでライフは1だけ減る（5→4）")
}

console.log("=== 13. BS53-CP03 e3（F5253-42）動く: シンボル1のアタックは-1で0になりライフが減らない ===")
{
    const s = game("yakutsook-e3-sym1")
    putOnField(s, "p2", YAKUTSOOK, 6) // Lv3
    const atk = putOnField(s, "p1", VANILLA, 1) // シンボル1
    placeBurst(s, "p2", ALEX)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 5, "e3: シンボル1のアタックは減るコア0になりライフは減らない")
    assert(s.players.p2.burst === ALEX, "ライフが減っていないのでライフ減少後バーストも発動しない")
}

console.log("=== 14. BS53-CP03 e3（F5253-42）動かない: 効果によるライフ減少・Lv2では通常どおり減る ===")
{
    const s = game("yakutsook-e3-not-effect")
    putOnField(s, "p2", YAKUTSOOK, 6) // Lv3
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s.players.p2.life === 3, "効果によるライフ減少には効かず通常どおり2減る（5→3）")

    const s2 = game("yakutsook-e3-lv2")
    putOnField(s2, "p2", YAKUTSOOK, 4) // Lv2（Lv3未満）
    const atk = putOnField(s2, "p1", SYM2_SPIRIT, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    passFlash(s2)
    takeLifeAndResolve(s2, "p2")
    assert(s2.players.p2.life === 3, "Lv2では効かずシンボル2のとおり2減る（5→3）")
}

console.log("すべてのチェックに合格しました 🎉（part2407）")
