// smoke パート2010（BS44-u08 12枚の検証）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import { summonDenial } from "../../server/src/logic/summonGate"
import { triggeredConditionMet } from "../../server/src/logic/triggeredCondition"
import { checkAuraCondition } from "../../shared/rules/bp"
import { settleRuleProcessing } from "../../server/src/logic/ruleProcessing"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const KIJUU = "BS44-038" // コマンド・コリー（白・コスト3・系統「機獣」）
const MOTHER = "BS44-045" // 巨砲母艦マザー・パイア（白・コスト6・系統「機獣」）
const KITTY = "BS44-050" // 不思議王国キティ＆スノードロップ（黄・コスト2・アクセル5(3)）
const EFUEL = "BS44-052" // 水の天使エフエル（黄・コスト3）
const ALICE = "BS44-053" // 闇輝石の巫女アリス（黄・コスト3・界渡）
const FREEZIEL = "BS44-055" // 水の天使フリージエル（黄・コスト4）
const HIGH_BP = "BS44-048" // 百碗巨神機ブリアレオース（白・コスト9・BP10000）
const BRIAREOS = HIGH_BP
const COST5 = "BS44-044" // コスト5スピリット
const MINK = "BS44-030" // ミンクユッカー（緑・コスト3・剣獣）
const HYENUM = "BS44-060" // 砂海の処刑人ハイエナム（青・コスト3）
const PYRAMID = "BS44-083" // サファイアの海上ピラミッド（青・コスト3・ネクサス）
const AWAKENING = "BS44-090" // アウェイキングビースト（緑・コスト4・マジック）
const HOLY_ANKH = "BS44-095" // ホーリーアンク（青・コスト3・マジック）
const APOLLO_SWORD = "BS44-10thX03" // アポロソード＆ストライクブレード（赤/白・異魔神ブレイヴ）
const APOLLO_WURM = "BS44-X01" // 太陽神星龍アポロヴルム（赤・化神）
const PHARAOM = "BS44-X06" // 闇輝石六将 砂海賊神ファラオム（青・【闇奥義・天獄】）
const ZEKKO = "SD06-016" // 絶甲氷盾（白・フラッシュでアタックステップ終了）
const HAND_IMMUNE = "BS12-067" // 氷盾の守護者（Lv1無条件で自分の手札は相手の効果を受けない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(KIJUU).name === "コマンド・コリー" && getCard(KIJUU).family.includes("機獣"), "KIJUU")
    assert(getCard(MOTHER).name === "巨砲母艦マザー・パイア" && getCard(MOTHER).type === "spirit", "MOTHER")
    assert(getCard(KITTY).name === "不思議王国キティ＆スノードロップ" && getCard(KITTY).type === "spirit", "KITTY")
    assert(getCard(EFUEL).name === "水の天使エフエル" && getCard(EFUEL).type === "spirit", "EFUEL")
    assert(getCard(FREEZIEL).name === "水の天使フリージエル" && getCard(FREEZIEL).type === "spirit", "FREEZIEL")
    assert(getCard(HIGH_BP).name === "百碗巨神機ブリアレオース" && getCard(HIGH_BP).levels[0]!.bp === 10000, "HIGH_BP")
    assert(getCard(ALICE).name === "闇輝石の巫女アリス" && getCard(ALICE).family.includes("界渡"), "ALICE")
    assert(getCard(COST5).type === "spirit" && getCard(COST5).cost === 5, "COST5")
    assert(getCard(MINK).name === "ミンクユッカー" && getCard(MINK).family.includes("剣獣"), "MINK")
    assert(getCard(PYRAMID).name === "サファイアの海上ピラミッド" && getCard(PYRAMID).type === "nexus", "PYRAMID")
    assert(getCard(AWAKENING).name === "アウェイキングビースト" && getCard(AWAKENING).type === "magic", "AWAKENING")
    assert(getCard(HOLY_ANKH).name === "ホーリーアンク" && getCard(HOLY_ANKH).type === "magic", "HOLY_ANKH")
    assert(getCard(PHARAOM).name === "闇輝石六将 砂海賊神ファラオム", "PHARAOM")
}

function ok(err: string | null): void {
    assert(err === null, `操作が通る (err=${err})`)
}

const NO_CTX = { targetInstanceId: undefined, byFushi: undefined, byOpponent: undefined, blockedByDirectedTarget: undefined, paidOriginalCost: undefined }

// 優先権を持つ側がフラッシュをパスする。通らなければその場で落とす
function pass(s: GameState): void {
    const err = handleAction(s, s.priorityPlayer, { type: "pass" })
    assert(err === null, `フラッシュのパスが通る (err=${err})`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS44-045 巨砲母艦マザー・パイア（e1 バースト耐性 / e2 バースト / e3 1コストずつ召喚） ===")
{
    // e1 働く：トラッシュに機獣スピリットがあれば相手のバースト破棄を受けない
    const s = game("bs44-045-e1-ok")
    placeBurst(s, "p1", MOTHER)
    s.players.p1.trashCards.push(KIJUU)
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, undefined)
    assert(s.players.p1.burst === MOTHER, "045-e1 働く：トラッシュに機獣があれば破棄されない")

    // e1 働かない：トラッシュに機獣がなければ破棄される
    const s2 = game("bs44-045-e1-ng")
    placeBurst(s2, "p1", MOTHER)
    s2.players.p1.trashCards.push(VANILLA)
    resolveAction(s2, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, undefined)
    assert(s2.players.p1.burst === null, "045-e1 働かない：機獣が無ければ破棄される")

    // e2 働く：ライフ減少後に無償召喚→手札のバーストをセットできる
    const s3 = game("bs44-045-e2-ok")
    placeBurst(s3, "p1", MOTHER)
    s3.players.p1.hand = [MOTHER]
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s3.players.p1.deck]
    const oppAtk = put(s3, "p2", VANILLA, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    ok(handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId }))
    takeLifeAndResolve(s3, "p1")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === MOTHER), "045-e2 働く：バーストから召喚された")
    assert(s3.pendingChoice?.kind === "card", `045-e2 働く：バーストセット選択が出る（kind=${s3.pendingChoice?.kind}）`)
    const err45 = handleAction(s3, "p1", { type: "resolveChoice", cardIndex: s3.pendingChoice!.cardIndices![0]! })
    assert(err45 === null, `045-e2 働く：選択エラーなし（err=${err45}）`)
    assert(s3.players.p1.burst === MOTHER, `045-e2 働く：手札のバーストをセットできた（burst=${s3.players.p1.burst}, hand=${s3.players.p1.hand.length}）`)

    // e3 働く：デッキ上3枚から機獣2枚を1コストずつ支払って召喚、残り1枚破棄
    const s4 = game("bs44-045-e3-ok")
    const m = put(s4, "p1", MOTHER, 1)
    s4.players.p1.reserve = 10
    s4.players.p1.deck = [KIJUU, VANILLA, KIJUU, VANILLA]
    s4.players.p1.trashCards = []
    // 無償召喚不可（BS44-052）が場にあっても1コスト支払いなので召喚できる
    put(s4, "p2", EFUEL, 1)
    fireSummonTrigger(s4, "p1", m)
    const summonedKijuu = s4.players.p1.field.spirits.filter((sp) => sp.cardId === KIJUU)
    assert(summonedKijuu.length === 2, `045-e3 働く：機獣2体が1コストずつ支払って召喚された（got ${summonedKijuu.length}）`)
    assert(s4.players.p1.trashCards.includes(VANILLA), "045-e3 働く：残りのカードは破棄された")
    // コスト支払い2（1コスト×2）＋維持コア2（1×2）でリザーブは6になっているはず
    assert(s4.players.p1.reserve === 6, `045-e3 働く：1コストずつ支払った（reserve=${s4.players.p1.reserve}）`)

    // e3 働かない：1コストも払えない（リザーブ0・場のコア1＝維持コアのみでコスト1を払えない）ときは召喚できない
    const s5 = game("bs44-045-e3-ng")
    const m5 = put(s5, "p1", MOTHER, 1)
    s5.players.p1.reserve = 0
    s5.players.p1.deck = [KIJUU, VANILLA, VANILLA, VANILLA]
    s5.players.p1.trashCards = []
    fireSummonTrigger(s5, "p1", m5)
    assert(s5.players.p1.field.spirits.filter((sp) => sp.cardId === KIJUU).length === 0, "045-e3 働かない：1コスト払えないと召喚できない")
    assert(s5.players.p1.trashCards.length === 3, "045-e3 働かない：オープンした3枚すべて破棄")
}

console.log("=== 2. BS44-050 不思議王国キティ＆スノードロップ（e1 アクセル BP-5000→BP0疲労） ===")
{
    // 働く：BP1000はBP0になって疲労、BP10000はBP5000のまま回復状態
    const s = game("bs44-050-ok")
    s.phase = "main"
    s.players.p1.hand = [KITTY]
    s.players.p1.reserve = 10
    const low = put(s, "p2", VANILLA, 1) // BP1000 → BP0 で疲労
    const high = put(s, "p2", HIGH_BP, 1) // BP10000 → BP5000 で回復のまま
    const err50 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS44-050-e1" })
    assert(err50 === null, `050-e1 働く：アクセル使用エラーなし（err=${err50}）`)
    assert(low.isRested === true, "050-e1 働く：BP0になったスピリットが疲労した")
    assert(high.isRested === false, "050-e1 働かない：BP0にならなかったスピリットは疲労しない")
    assert(s.players.p1.tegamoto.includes(KITTY), "050-e1 働く：発揮後に手元に置かれた")
}

console.log("=== 3. BS44-052 水の天使エフエル（e1 無償召喚不可 / e2 相手効果破壊時ボイド→ライフで疲労残存） ===")
{
    // e1 働く：相手がバースト以外で無償召喚しようとしても拒否される
    const s = game("bs44-052-e1")
    put(s, "p1", EFUEL, 1)
    s.players.p2.hand = [VANILLA]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined)
    assert(s.players.p2.field.spirits.length === 0, "052-e1 働く：バースト以外の無償召喚は不可")

    // e2 働く：相手の効果で破壊されたとき、ボイドからライフに1個置いて疲労状態で残る
    const s2 = game("bs44-052-e2-ok")
    const ef = put(s2, "p1", EFUEL, 1)
    s2.players.p1.life = 3
    destroySpirit(s2, "p1", ef.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === ef.instanceId && sp.isRested), "052-e2 働く：疲労状態で残った")
    assert(s2.players.p1.life === 4, `052-e2 働く：ライフが+1された（life=${s2.players.p1.life}）`)

    // e2 働かない：バトル破壊では残らない
    const s3 = game("bs44-052-e2-ng-battle")
    const ef3 = put(s3, "p1", EFUEL, 1)
    s3.players.p1.life = 3
    destroySpirit(s3, "p1", ef3.instanceId, "destroy", { sourcePid: "p2", battle: { attackerColors: ["red"] } })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === ef3.instanceId), "052-e2 働かない：バトル破壊では残らない")
    assert(s3.players.p1.life === 3, "052-e2 働かない：バトル破壊ではライフも増えない")

    // e2 働かない：ボイドからライフへ置けない制限中はコストを払えず破壊される
    const s4 = game("bs44-052-e2-ng-locked")
    const ef4 = put(s4, "p1", EFUEL, 1)
    s4.players.p1.life = 3
    s4.endStepLocks.push({ pid: "p2", cardId: VANILLA, remaining: 1, locks: ["lifeChargeFromVoidOrReserve"] })
    destroySpirit(s4, "p1", ef4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s4.players.p1.field.spirits.some((sp) => sp.instanceId === ef4.instanceId), "052-e2 働かない：ライフ増加禁止中は残れない")
    assert(s4.players.p1.life === 3, "052-e2 働かない：ライフ増加禁止中はライフも増えない")
}

console.log("=== 4. BS44-055 水の天使フリージエル（e1a アタック時 / e1b ブロック時 ライフ→自スピリットで回復・自バースト不可） ===")
{
    // e1a 働く（対話あり）：アタック時にライフ1個を自分のスピリットに置いて回復、自バーストは発動しない
    const s = game("bs44-055-e1a-ok", true)
    const fr = put(s, "p1", FREEZIEL, 1)
    const ally = put(s, "p1", VANILLA, 1)
    fr.isRested = true
    s.players.p1.life = 3
    placeBurst(s, "p1", MOTHER) // ライフ減少後バーストをセットしておく
    fireTrigger(s, "p1", fr, "onAttack")
    // 任意確認に「はい」
    assert(s.pendingChoice?.kind === "option", `055-e1a 対話：発動確認が出る（kind=${s.pendingChoice?.kind}）`)
    ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }))
    // 置き先のスピリット選択で ally を選ぶ
    assert(s.pendingChoice?.kind === "target", `055-e1a 対話：置き先スピリット選択が出る（kind=${s.pendingChoice?.kind}）`)
    ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId }))
    assert(s.players.p1.life === 2, `055-e1a 働く：ライフが1減った（life=${s.players.p1.life}）`)
    assert(ally.cores === 2, `055-e1a 働く：選んだスピリットにコア1個置かれた（cores=${ally.cores}）`)
    assert(!fr.isRested, "055-e1a 働く：このスピリットが回復した")
    assert(s.players.p1.burst === MOTHER && !s.pendingChoice, "055-e1a 働く：この効果で自分のバーストは発動しない")

    // e1b 働く：ブロック時にもライフ1個を自分のスピリットに置いて回復
    const s2 = game("bs44-055-e1b-ok")
    const fr2 = put(s2, "p1", FREEZIEL, 1)
    fr2.isRested = true
    s2.players.p1.life = 3
    const oppAtk = put(s2, "p2", VANILLA, 1)
    fireTrigger(s2, "p1", fr2, "onBlock", undefined, oppAtk.instanceId)
    assert(s2.players.p1.life === 2, "055-e1b 働く：ブロック時にライフ1個移動")
    assert(!fr2.isRested, "055-e1b 働く：ブロック時に回復")

    // e1a 働かない：ライフが減らせない（ライフ0）なら回復しない
    const s3 = game("bs44-055-e1a-ng")
    const fr3 = put(s3, "p1", FREEZIEL, 1)
    fr3.isRested = true
    s3.players.p1.life = 0
    fireTrigger(s3, "p1", fr3, "onAttack")
    assert(fr3.isRested === true, "055-e1a 働かない：ライフ0なら回復しない")
}

console.log("=== 5. BS44-095 ホーリーアンク（e1 コスト4/5各1体破壊→次の自スタートまで召喚禁止） ===")
{
    // 働く：コスト4と5を1体ずつ破壊し、相手はコスト4/5スピリットを召喚できない（コスト1は召喚可）
    const s = game("bs44-095-ok")
    s.players.p1.hand = [HOLY_ANKH]
    s.players.p1.reserve = 10
    const c4 = put(s, "p2", FREEZIEL, 1)
    const c5 = put(s, "p2", COST5, 1)
    const c1 = put(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `095-e1 働く：フラッシュ使用エラーなし（err=${err}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === c4.instanceId), "095-e1 働く：コスト4が破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === c5.instanceId), "095-e1 働く：コスト5が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === c1.instanceId), "095-e1 働かない：コスト1は破壊されない")
    assert(summonDenial(s, { pid: "p2", cardId: FREEZIEL, from: "hand", cause: "normal" }) !== null, "095-e1 働く：相手はコスト4スピリットを召喚できない")
    assert(summonDenial(s, { pid: "p2", cardId: COST5, from: "hand", cause: "normal" }) !== null, "095-e1 働く：相手はコスト5スピリットを召喚できない")
    assert(summonDenial(s, { pid: "p2", cardId: VANILLA, from: "hand", cause: "normal" }) === null, "095-e1 働かない：コスト1スピリットは召喚できる")

    // 働かない：破壊対象が0体なら召喚禁止も付かない
    const s2 = game("bs44-095-ng")
    s2.players.p1.hand = [HOLY_ANKH]
    s2.players.p1.reserve = 10
    put(s2, "p2", VANILLA, 1)
    ok(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }))
    assert(summonDenial(s2, { pid: "p2", cardId: FREEZIEL, from: "hand", cause: "normal" }) === null, "095-e1 働かない：破壊できなければ召喚禁止は付かない")
}

console.log("=== 6. BS44-083 サファイアの海上ピラミッド（e1 トラッシュ凍結 / e2 ドローステップ開始時 青手札→デッキ下でドロー+1） ===")
{
    // e1 働く：お互いのトラッシュは効果を受けない（トラッシュ回収が止まる）
    const s = game("bs44-083-e1")
    const nx = createInstance(PYRAMID, s.turn, 0)
    s.players.p1.field.nexuses.push(nx)
    refreshLevelAsOverrides(s)
    s.players.p2.trashCards = [VANILLA]
    s.players.p2.hand = []
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 }, undefined)
    assert(s.players.p2.hand.length === 0, "083-e1 働く：トラッシュから回収できない")

    // e2 働く：Lv2×2枚重複（Q22850）で青カード2枚をデッキ下に戻し、通常1+2=3枚ドロー
    const s2 = game("bs44-083-e2-ok")
    s2.players.p1.field.nexuses.push(createInstance(PYRAMID, s2.turn, 2), createInstance(PYRAMID, s2.turn, 2))
    refreshLevelAsOverrides(s2)
    s2.players.p1.hand = [HOLY_ANKH, HOLY_ANKH]
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s2.turnPlayer = "p1"
    runTurnStart(s2)
    // 手札2枚戻して、通常1+追加2=3枚引く → 手札は3枚
    assert(s2.players.p1.hand.length === 3, `083-e2 働く：Lv2×2枚重複で青2枚戻し3枚ドロー（hand=${s2.players.p1.hand.length}）`)

    // e2 働かない：Lv1ではドロー+1は発揮しない（通常1枚ドロー）
    const s3 = game("bs44-083-e2-ng")
    s3.players.p1.field.nexuses.push(createInstance(PYRAMID, s3.turn, 0))
    refreshLevelAsOverrides(s3)
    s3.players.p1.hand = [HOLY_ANKH]
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    s3.turnPlayer = "p1"
    runTurnStart(s3)
    assert(s3.players.p1.hand.length === 2, `083-e2 働かない：Lv1では追加ドローなし（hand=${s3.players.p1.hand.length}）`)
}

console.log("=== 7. BS44-053 闇輝石の巫女アリス（e1 召喚時オープン / e2 界渡召喚時ドロー / e3 闇奥義条件無視） ===")
{
    // e1 働く：黄カードは手札へ
    const s = game("bs44-053-e1-yellow")
    const al = put(s, "p1", ALICE, 1)
    s.players.p1.hand = []
    s.players.p1.deck = [EFUEL, VANILLA]
    fireSummonTrigger(s, "p1", al)
    assert(s.players.p1.hand.includes(EFUEL), "053-e1 働く：黄カードが手札に加わった")

    // e1 働く：非黄カードはデッキの上か下に戻る（手札に加わらない）
    const s2 = game("bs44-053-e1-non-yellow")
    const al2 = put(s2, "p1", ALICE, 1)
    s2.players.p1.hand = []
    s2.players.p1.deck = [VANILLA, KIJUU]
    fireSummonTrigger(s2, "p1", al2)
    assert(s2.players.p1.hand.length === 0, "053-e1 働く：非黄カードは手札に加わらない")
    assert(s2.players.p1.deck.length === 2, "053-e1 働く：非黄カードはデッキに戻った")

    // e2 働く・働かない（Q7234）：自身Lv2召喚では引かず、他の「界渡」召喚でターン1回1ドロー
    const s3 = game("bs44-053-e2")
    s3.players.p1.hand = [ALICE, ALICE]
    s3.players.p1.reserve = 10
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA]
    // 1体目のアリスをLv2で通常召喚（自身のe2はexcludeSelfで不発、e1のオープンも赤なので増えない）
    ok(handleAction(s3, "p1", { type: "summon", handIndex: 0, level: 2 }))
    assert(s3.players.p1.hand.length === 1, `053-e2 働かない（Q7234）：自身召喚ではドローしない（hand=${s3.players.p1.hand.length}）`)
    // 2体目のアリスを召喚すると1体目のe2が発火して+1ドロー（手札1→0→+1=1）
    ok(handleAction(s3, "p1", { type: "summon", handIndex: 0, level: 1 }))
    assert(s3.players.p1.hand.length === 1, `053-e2 働く：他の界渡スピリット召喚で1ドロー（hand=${s3.players.p1.hand.length}）`)

    // e3 働く・働かない（Q7232）：Lv3アリスがいればファラオムの【闇奥義・天獄】が青5枚未満＆黄混在でも発揮
    const s4 = game("bs44-053-e3")
    const alLv3 = put(s4, "p1", ALICE, 3) // 黄スピリット＝青のみ条件を壊すが、Lv3で条件無視！
    const ph = put(s4, "p1", PHARAOM, 2) // Lv2【闇奥義・天獄】：相手マジック軽減不可（青アタック中）
    s4.turnPlayer = "p1"
    s4.phase = "attack"
    ok(handleAction(s4, "p1", { type: "attack", instanceId: ph.instanceId }))
    // 相手p2に青シンボルがあっても、軽減が効かないのでコスト3のホーリーアンクは3のまま
    put(s4, "p2", PHARAOM, 1)
    assert(effectiveCost(s4, "p2", getCard(HOLY_ANKH), true) === 3, "053-e3 働く：Lv3アリスで【闇奥義・天獄】の条件を無視して発揮")
    // アリスをLv2に落とすと条件無視が消え、軽減が効いてコスト2に戻る
    alLv3.cores = 2
    refreshLevelAsOverrides(s4)
    assert(effectiveCost(s4, "p2", getCard(HOLY_ANKH), true) === 2, "053-e3 働かない：Lv2では条件無視せず軽減が効く")

    // e3 働かない（非【闇奥義】）：ownCardsOnlyColor を使う他キーワード・通常効果には効かない
    alLv3.cores = 3
    refreshLevelAsOverrides(s4)
    const ownBlueCond = { ownCardsOnlyColor: { zones: ["field" as const], color: "blue" as const, atLeast: 5 } }
    assert(
        checkAuraCondition(s4, "p1", ownBlueCond, ph, "spirit", { keyword: "yamiOugiTengoku" }),
        "053-e3 働く：checkAuraCondition は【闇奥義】キーワードなら条件無視",
    )
    assert(
        !checkAuraCondition(s4, "p1", ownBlueCond, ph, "spirit", { keyword: "rengeki" }),
        "053-e3 働かない：checkAuraCondition は他キーワードでは条件無視しない",
    )
    assert(
        !checkAuraCondition(s4, "p1", ownBlueCond, ph, "spirit"),
        "053-e3 働かない：checkAuraCondition は通常効果（keyword なし）では条件無視しない",
    )
    assert(
        triggeredConditionMet(s4, "p1", ph, ph, 2, ownBlueCond, { ...NO_CTX, keyword: "yamiOugiJigoku" }),
        "053-e3 働く：triggeredConditionMet は【闇奥義】キーワードなら条件無視",
    )
    assert(
        !triggeredConditionMet(s4, "p1", ph, ph, 2, ownBlueCond, { ...NO_CTX, keyword: "rengeki" }),
        "053-e3 働かない：triggeredConditionMet は他キーワードでは条件無視しない",
    )
    assert(
        !triggeredConditionMet(s4, "p1", ph, ph, 2, ownBlueCond, NO_CTX),
        "053-e3 働かない：triggeredConditionMet は通常効果では条件無視しない",
    )
}

console.log("=== 8. BS44-090 アウェイキングビースト（e1 メイン 剣獣1コスト召喚＋アタックライフ減少時追加トラッシュ / e2 フラッシュ BP+3000） ===")
{
    // e1 働く：デッキ上3枚から剣獣（ミンクユッカー）を1コストで召喚し、残りを破棄。
    // そのスピリットがアタックでライフを減らすと、追加で相手ライフ1個が相手のトラッシュへ
    const s = game("bs44-090-e1")
    s.phase = "main"
    s.players.p1.hand = [AWAKENING]
    s.players.p1.reserve = 10
    s.players.p1.deck = [MINK, VANILLA, VANILLA, VANILLA]
    s.players.p1.trashCards = []
    s.players.p2.life = 5
    s.players.p2.trashCores = 0
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `090-e1 働く：メイン使用エラーなし（err=${err}）`)
    const summonedMink = s.players.p1.field.spirits.find((sp) => sp.cardId === MINK)
    assert(summonedMink !== undefined, "090-e1 働く：剣獣スピリットが1コストで召喚された")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "090-e1 働く：残り2枚は破棄された")
    // アタックステップへ進み、召喚されたミンクユッカーでアタック→ライフで受ける
    s.phase = "attack"
    ok(handleAction(s, "p1", { type: "attack", instanceId: summonedMink!.instanceId }))
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 3, `090-e1 働く：アタック1点＋追加効果1点でライフが3になった（life=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === 1, `090-e1 働く：追加の1個は相手のトラッシュに置かれた（trashCores=${s.players.p2.trashCores}）`)

    // e2 働く：フラッシュでBP+3000
    const s2 = game("bs44-090-e2")
    s2.phase = "main"
    s2.players.p1.hand = [AWAKENING]
    s2.players.p1.reserve = 10
    const sp = put(s2, "p1", VANILLA, 1)
    assert(effectiveBp(s2, "p1", sp) === 1000, "090-e2 前提：元のBPは1000")
    ok(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }))
    assert(effectiveBp(s2, "p1", sp) === 4000, `090-e2 働く：フラッシュでBP+3000（bp=${effectiveBp(s2, "p1", sp)}）`)
}

console.log("=== 9. BS44-10thX03 アポロソード＆ストライクブレード（e1 コストなし召喚不可 / e2 指定アタック＋バトル終了時回復 / e3 化神左右合体でアタックステップ終了不可） ===")
{
    assert(getCard(APOLLO_SWORD).name === "アポロソード＆ストライクブレード", "APOLLO_SWORD")
    assert(getCard(APOLLO_WURM).family.includes("化神"), "APOLLO_WURM")
    assert(getCard(ZEKKO).name === "絶甲氷盾", "ZEKKO")

    // e1 働く：コストを支払わない召喚は拒否される
    const s1 = game("bs44-10thx03-e1")
    assert(
        summonDenial(s1, { pid: "p1", cardId: APOLLO_SWORD, from: "hand", cause: "effect" }) !== null,
        "10thX03-e1 働く：コストなし召喚は拒否される",
    )
    assert(
        summonDenial(s1, { pid: "p1", cardId: APOLLO_SWORD, from: "hand", cause: "normal" }) === null,
        "10thX03-e1 働かない：通常召喚は許可される",
    )

    // e2 働く：合体アタック時、回復状態の相手スピリットを指定アタックでき、バトル終了時に合体スピリット1体を回復
    const s2 = game("bs44-10thx03-e2")
    const host = put(s2, "p1", COST5, 2) // コスト5以上の素のスピリット（アタック時破壊を持たない）
    const sword = createInstance(APOLLO_SWORD, s2.turn, 0)
    sword.braveCombined = true
    s2.players.p1.field.combinedBraves.push(sword)
    host.braveRefs = [{ instanceId: sword.instanceId, slot: "left" }]
    refreshLevelAsOverrides(s2)
    const oppSp = put(s2, "p2", VANILLA, 1) // 回復状態・BP1000
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId }))
    assert(s2.battle?.directed === true && s2.battle.blockerInstanceId === oppSp.instanceId, `10thX03-e2 働く：回復状態の相手スピリットを指定アタックした（directed=${s2.battle?.directed}, blocker=${s2.battle?.blockerInstanceId}）`)
    // フラッシュを双方パスしてバトル解決→バトル終了時に合体スピリットが回復する
    pass(s2)
    pass(s2)
    assert(!host.isRested, "10thX03-e2 働く：バトル終了時に合体スピリットが回復した")

    // e3 働く：左右に系統「化神」と合体中、相手の絶甲氷盾でアタックステップを終了できない（Q7506 予約済みも不可）
    const s3 = game("bs44-10thx03-e3-ok")
    const leftHost = put(s3, "p1", APOLLO_WURM, 3)
    const rightHost = put(s3, "p1", APOLLO_WURM, 3)
    const sword3 = createInstance(APOLLO_SWORD, s3.turn, 0)
    sword3.braveCombined = true
    s3.players.p1.field.combinedBraves.push(sword3)
    leftHost.braveRefs = [{ instanceId: sword3.instanceId, slot: "left" }]
    rightHost.braveRefs = [{ instanceId: sword3.instanceId, slot: "right" }]
    refreshLevelAsOverrides(s3)
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    s3.players.p2.hand = [ZEKKO]
    s3.players.p2.reserve = 10
    ok(handleAction(s3, "p1", { type: "attack", instanceId: leftHost.instanceId }))
    ok(handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }))
    // 絶甲氷盾のフラッシュはバトル終了時にアタックステップを終了させる予約を立てるが、終了は防がれる
    pass(s3)
    pass(s3)
    takeLifeAndResolve(s3, "p2")
    assert(s3.phase === "attack" && s3.turnPlayer === "p1", `10thX03-e3 働く：化神2体合体中は絶甲氷盾でアタックステップ終了しない（phase=${s3.phase}, turnPlayer=${s3.turnPlayer}）`)

    // e3 働かない：片側だけ合体しているときは絶甲氷盾でアタックステップが終了する
    const s4 = game("bs44-10thx03-e3-ng")
    const onlyLeft = put(s4, "p1", APOLLO_WURM, 3)
    const sword4 = createInstance(APOLLO_SWORD, s4.turn, 0)
    sword4.braveCombined = true
    s4.players.p1.field.combinedBraves.push(sword4)
    onlyLeft.braveRefs = [{ instanceId: sword4.instanceId, slot: "left" }]
    refreshLevelAsOverrides(s4)
    s4.turnPlayer = "p1"
    s4.phase = "attack"
    s4.players.p2.hand = [ZEKKO]
    s4.players.p2.reserve = 10
    ok(handleAction(s4, "p1", { type: "attack", instanceId: onlyLeft.instanceId }))
    ok(handleAction(s4, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }))
    pass(s4)
    pass(s4)
    takeLifeAndResolve(s4, "p2")
    assert(s4.phase !== "attack", `10thX03-e3 働かない：片側合体だけでは絶甲氷盾でアタックステップ終了する（phase=${s4.phase}）`)
}

console.log("=== 10. BS44-060 砂海の処刑人ハイエナム（e1 バースト以外の相手無償召喚で即座に相手手札1枚ランダム破棄 / e2 Lv2相手バースト耐性） ===")
{
    assert(getCard(HYENUM).name === "砂海の処刑人ハイエナム", "HYENUM")
    assert(getCard(HAND_IMMUNE).type === "nexus", "HAND_IMMUNE")

    // e1 働く（Q7244）：相手がバースト効果以外で無償召喚すると、召喚時効果より前に相手手札1枚をランダム破棄
    const s1 = game("bs44-060-e1-ok")
    put(s1, "p1", HYENUM, 1)
    s1.players.p2.hand = [VANILLA, KIJUU, EFUEL]
    // p2が効果でコストを支払わず召喚
    resolveAction(
        s1,
        "p2",
        null,
        { type: "summon", from: "hand", nameIncludes: getCard(VANILLA).name },
        undefined,
    )
    // 手札3枚 → 1枚召喚で2枚 → ハイエナムで1枚破棄されて残り1枚
    assert(s1.players.p2.hand.length === 1, `060-e1 働く：無償召喚で即座に手札1枚破棄（hand=${s1.players.p2.hand.length}）`)
    assert(s1.players.p2.trashCards.length === 1, "060-e1 働く：破棄された1枚がトラッシュへ")

    // e1 効果の途中には割り込まない（Q1156）：「召喚し、1枚ドローする」効果なら、ドローのあとに破棄する。
    // 手札は召喚する1枚だけなので、途中で割り込むと破棄するものが無く、引いた1枚が残る
    const s1b = game("bs44-060-e1-after-effect")
    put(s1b, "p1", HYENUM, 1)
    s1b.players.p2.hand = [VANILLA]
    s1b.players.p2.deck = [KIJUU, VANILLA]
    resolveAction(s1b, "p2", null, {
        type: "sequence",
        actions: [
            { type: "summon", from: "hand", nameIncludes: getCard(VANILLA).name },
            { type: "draw", count: 1 },
        ],
    })
    assert(s1b.players.p2.hand.length === 0 && s1b.players.p2.trashCards.includes(KIJUU), "060-e1：召喚した効果が終わってから、引いた1枚を破棄する")

    // e1 働かない（手札耐性）：相手に手札耐性（BS12-067）があれば破棄は防がれる
    const s2 = game("bs44-060-e1-immune")
    put(s2, "p1", HYENUM, 1)
    s2.players.p2.field.nexuses.push(createInstance(HAND_IMMUNE, s2.turn, 0))
    refreshLevelAsOverrides(s2)
    s2.players.p2.hand = [VANILLA, KIJUU]
    resolveAction(
        s2,
        "p2",
        null,
        { type: "summon", from: "hand", nameIncludes: getCard(VANILLA).name },
        undefined,
    )
    assert(s2.players.p2.hand.length === 1, `060-e1 働かない（手札耐性）：共通破棄処理経由のため手札耐性で防がれる（hand=${s2.players.p2.hand.length}）`)
    assert(s2.players.p2.trashCards.length === 0, "060-e1 働かない（手札耐性）：トラッシュは0枚")

    // e1 働かない：通常召喚（コスト支払いあり）では破棄しない
    const s3 = game("bs44-060-e1-paid")
    put(s3, "p1", HYENUM, 1)
    s3.turnPlayer = "p2"
    s3.phase = "main"
    s3.players.p2.hand = [VANILLA, KIJUU]
    s3.players.p2.reserve = 10
    ok(handleAction(s3, "p2", { type: "summon", handIndex: 0, level: 1 }))
    assert(s3.players.p2.hand.length === 1, "060-e1 働かない：通常召喚では破棄しない")
    assert(s3.players.p2.trashCards.length === 0, "060-e1 働かない：通常召喚ではトラッシュ0枚")

    // e1 働かない：バースト効果での無償召喚は対象外
    const s4 = game("bs44-060-e1-burst")
    put(s4, "p1", HYENUM, 1)
    placeBurst(s4, "p2", MOTHER)
    s4.players.p2.hand = [VANILLA]
    // p1のアタックでp2のライフが減り、マザー・パイアをバースト発動→無償召喚
    const atk = put(s4, "p1", VANILLA, 1)
    s4.turnPlayer = "p1"
    s4.phase = "attack"
    ok(handleAction(s4, "p1", { type: "attack", instanceId: atk.instanceId }))
    pass(s4)
    pass(s4)
    takeLifeAndResolve(s4, "p2")
    assert(s4.players.p2.field.spirits.some((sp) => sp.cardId === MOTHER), "060-e1 前提：バースト召喚が成功")
    assert(s4.players.p2.hand.length === 1, "060-e1 働かない：バースト召喚では破棄しない")

    // e2 働く／働かない：Lv2（4コア）は相手バースト効果を受けない、Lv1（1コア）は受ける
    const s5 = game("bs44-060-e2")
    const hyLv2 = put(s5, "p1", HYENUM, 4)
    const hyLv1 = put(s5, "p1", HYENUM, 1)
    resolveAction(
        s5,
        "p2",
        null,
        { type: "destroy", count: 2 },
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
    )
    assert(s5.players.p1.field.spirits.some((sp) => sp.instanceId === hyLv2.instanceId), "060-e2 働く：Lv2ハイエナムは相手バースト破壊を受けない")
    assert(!s5.players.p1.field.spirits.some((sp) => sp.instanceId === hyLv1.instanceId), "060-e2 働かない：Lv1ハイエナムは相手バースト破壊を受ける")
}

console.log("=== 11. BS44-048 百碗巨神機ブリアレオース（e1 ライフ2以上減少前に白のみトラッシュで手札から1コスト召喚 / e2 コスト支払い召喚時に相手スピリット/アルティメットを同数までバウンス） ===")
{
    assert(getCard(BRIAREOS).name === "百碗巨神機ブリアレオース", "BRIAREOS")

    // e1 働く（効果による2点減少・Q7227）＆ e2 働く（Q7229 相手耐性スピリットも総数に含む）
    // interactiveTargets: true で召喚宣言の選択経路も通す
    const s1 = game("bs44-048-e1-e2-ok", true)
    s1.players.p1.hand = [BRIAREOS]
    s1.players.p1.trashCards = [KIJUU] // 白単色のみ・1枚以上
    s1.players.p1.reserve = 5
    // 自分のスピリット/アルティメットは0体（召喚後に1体になる）
    // 相手はスピリット3体
    put(s1, "p2", VANILLA, 1)
    put(s1, "p2", VANILLA, 1)
    put(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    // 手札から1コスト召喚の宣言待ちが出ているはず
    assert(s1.pendingChoice?.kind === "option", `048-e1 働く：2点減少前に手札召喚宣言待ちが出る（pending=${s1.pendingChoice?.kind}）`)
    const opt = s1.pendingChoice!.kind === "option" ? s1.pendingChoice!.options?.[0] : undefined
    assert(opt !== undefined && opt.includes("百碗巨神機ブリアレオース"), `048-e1 働く：候補にブリアレオースが出る（opt=${opt}）`)
    ok(handleAction(s1, "p1", { type: "resolveChoice", option: opt! }))
    // 1コスト支払い・召喚・e2のバウンス対象選択などがあれば解決
    let guard = 0
    while (s1.pendingChoice && guard++ < 15) {
        const pc = s1.pendingChoice
        if (pc.kind === "target") {
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }))
        } else if (pc.kind === "option") {
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", option: pc.options![0]! }))
        } else {
            break
        }
    }
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === BRIAREOS), "048-e1 働く：ブリアレオースがフィールドに召喚された")
    assert(s1.players.p1.life === 5, `048-e1 働く：召喚したためライフは減らない（life=${s1.players.p1.life}）`)
    assert(s1.players.p2.field.spirits.length === 1, `048-e2 働く：相手スピリットが自分のスピリット数(1体)と同数になるまで戻された（残り=${s1.players.p2.field.spirits.length}, pending=${s1.pendingChoice?.kind}）`)

    // e1 働かない：ライフ減少が1点のみでは宣言できない
    const s2 = game("bs44-048-e1-1loss", true)
    s2.players.p1.hand = [BRIAREOS]
    s2.players.p1.trashCards = [KIJUU]
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.pendingChoice === null, "048-e1 働かない：1点減少では手札召喚宣言が出ない")

    // e1 働かない（Q7228）：トラッシュが0枚では宣言できない
    const s3 = game("bs44-048-e1-empty-trash", true)
    s3.players.p1.hand = [BRIAREOS]
    s3.players.p1.trashCards = []
    resolveAction(s3, "p2", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s3.pendingChoice === null, "048-e1 働かない（Q7228）：トラッシュが空なら宣言できない")

    // e1 働かない（Q7228）：トラッシュに白を含む多色カード（赤/白のBS44-10thX03）があると「白のみ」不成立
    const s4 = game("bs44-048-e1-multicolor-trash", true)
    s4.players.p1.hand = [BRIAREOS]
    s4.players.p1.trashCards = [KIJUU, APOLLO_SWORD]
    resolveAction(s4, "p2", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s4.pendingChoice === null, "048-e1 働かない（Q7228）：白を含む多色カードがトラッシュにあると宣言できない")

    // e2 働かない：コストを支払わずに召喚したときは召喚時バウンスが発揮しない
    const s5 = game("bs44-048-e2-free")
    s5.players.p1.hand = [BRIAREOS]
    put(s5, "p2", VANILLA, 1)
    put(s5, "p2", VANILLA, 1)
    put(s5, "p2", VANILLA, 1)
    resolveAction(s5, "p1", null, { type: "summon", from: "hand", nameIncludes: getCard(BRIAREOS).name }, undefined)
    assert(s5.players.p2.field.spirits.length === 3, `048-e2 働かない：無償召喚ではバウンス発揮しない（残り=${s5.players.p2.field.spirits.length}）`)
}

console.log("=== 12. BS44-030 ミンクユッカー（e1 召喚時コアブ / e2 相手効果でコア2個以下にならない / e3 Lv2相手手札上限5枚） ===")
{
    // e1 働く：召喚時にボイドからコア1個をこのスピリットに置く
    const s1 = game("bs44-030-e1")
    const mk = put(s1, "p1", MINK, 1)
    fireSummonTrigger(s1, "p1", mk)
    assert(mk.cores === 2, `030-e1 働く：召喚時コア+1で2個（cores=${mk.cores}）`)

    // e2 働く：相手効果のコアシュートで2個以下にならない（4個→3個で止まる）
    const s2 = game("bs44-030-e2")
    const mk2 = put(s2, "p1", MINK, 4)
    resolveAction(s2, "p2", null, { type: "removeCores", from: ["spirit"], count: 3, to: "trash" })
    assert(mk2.cores === 3, `030-e2 働く：相手効果ではコア3個で止まる（cores=${mk2.cores}）`)

    // e3 働く（Q7192・Q7193）：Lv2ミンクユッカーがいると相手手札5枚のときドローステップでも増えず、手札耐性でも増えない
    const s3 = game("bs44-030-e3-draw")
    put(s3, "p1", MINK, 2) // Lv2
    s3.players.p2.field.nexuses.push(createInstance(HAND_IMMUNE, s3.turn, 0)) // 手札耐性があってもドローは増えない（Q7193）
    refreshLevelAsOverrides(s3)
    s3.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s3.turnPlayer = "p2"
    runTurnStart(s3)
    assert(s3.players.p2.hand.length === 5, `030-e3 働く（Q7192/Q7193）：手札5枚のときドローステップでも増えない（hand=${s3.players.p2.hand.length}）`)

    // e3 働く（Q7195）：相手手札5枚のとき、手札に戻すバウンスは手札が増えるため対象にできず場に残る
    const s4 = game("bs44-030-e3-bounce5")
    put(s4, "p1", MINK, 2)
    s4.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const oppSp = put(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p1", null, { type: "return", to: "hand", count: 1 })
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "030-e3 働く（Q7195）：手札5枚時は手札バウンスできない")

    // e3 働く（Q7196）：相手手札4枚のとき、合体スピリット（2枚戻る）は対象外だが単体スピリット（1枚戻る）は戻せる
    const s5 = game("bs44-030-e3-bounce4")
    put(s5, "p1", MINK, 2)
    s5.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    const oppCombined = put(s5, "p2", APOLLO_WURM, 2)
    const oppBrave = createInstance(APOLLO_SWORD, s5.turn, 0)
    oppBrave.braveCombined = true
    s5.players.p2.field.combinedBraves.push(oppBrave)
    oppCombined.braveRefs = [{ instanceId: oppBrave.instanceId, slot: "left" }]
    refreshLevelAsOverrides(s5)
    resolveAction(s5, "p1", null, { type: "return", to: "hand", count: 1 })
    assert(s5.players.p2.field.spirits.some((sp) => sp.instanceId === oppCombined.instanceId), "030-e3 働く（Q7196）：手札4枚時は2枚戻る合体スピリットはバウンス不可")

    // e3 働く（Q7194）：相手手札がすでに7枚のとき、Lv2ミンクユッカーがいれば5枚になるように相手が破棄する
    const s6 = game("bs44-030-e3-enforce")
    put(s6, "p1", MINK, 2)
    s6.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    settleRuleProcessing(s6)
    assert(s6.players.p2.hand.length === 5, `030-e3 働く（Q7194）：7枚→5枚に破棄された（hand=${s6.players.p2.hand.length}）`)
    assert(s6.players.p2.trashCards.length === 2, "030-e3 働く（Q7194）：2枚がトラッシュに破棄された")

    // e3 働かない（Q7194 手札耐性）：相手に手札耐性（BS12-067）があれば6枚以上でも破棄されない
    const s7 = game("bs44-030-e3-immune")
    put(s7, "p1", MINK, 2)
    s7.players.p2.field.nexuses.push(createInstance(HAND_IMMUNE, s7.turn, 0))
    refreshLevelAsOverrides(s7)
    s7.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    settleRuleProcessing(s7)
    assert(s7.players.p2.hand.length === 7, `030-e3 働かない（Q7194）：手札耐性があれば6枚以上でも破棄されない（hand=${s7.players.p2.hand.length}）`)

    // e3 働かない：Lv1（1コア）では手札上限は働かない
    const s8 = game("bs44-030-e3-lv1")
    put(s8, "p1", MINK, 1)
    s8.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    settleRuleProcessing(s8)
    assert(s8.players.p2.hand.length === 6, "030-e3 働かない：Lv1では相手手札上限は働かない")
}

console.log("すべてのチェックに合格しました 🎉（part2010 全12枚完了）")
