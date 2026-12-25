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
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const KIJUU = "BS44-038" // コマンド・コリー（白・コスト3・系統「機獣」）
const MOTHER = "BS44-045" // 巨砲母艦マザー・パイア（白・コスト6・系統「機獣」）
const KITTY = "BS44-050" // 不思議王国キティ＆スノードロップ（黄・コスト2・アクセル5(3)）
const EFUEL = "BS44-052" // 水の天使エフエル（黄・コスト3）
const ALICE = "BS44-053" // 闇輝石の巫女アリス（黄・コスト3・界渡）
const FREEZIEL = "BS44-055" // 水の天使フリージエル（黄・コスト4）
const HIGH_BP = "BS44-048" // 百碗巨神機ブリアレオース（白・コスト9・BP10000）
const COST5 = "BS44-044" // コスト5スピリット
const MINK = "BS44-030" // ミンクユッカー（緑・コスト3・剣獣）
const PYRAMID = "BS44-083" // サファイアの海上ピラミッド（青・コスト3・ネクサス）
const AWAKENING = "BS44-090" // アウェイキングビースト（緑・コスト4・マジック）
const HOLY_ANKH = "BS44-095" // ホーリーアンク（青・コスト3・マジック）
const PHARAOM = "BS44-X06" // 闇輝石六将 砂海賊神ファラオム（青・【闇奥義・天獄】）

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
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, "テスト破棄")
    assert(s.players.p1.burst === MOTHER, "045-e1 働く：トラッシュに機獣があれば破棄されない")

    // e1 働かない：トラッシュに機獣がなければ破棄される
    const s2 = game("bs44-045-e1-ng")
    placeBurst(s2, "p1", MOTHER)
    s2.players.p1.trashCards.push(VANILLA)
    resolveAction(s2, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 }, "テスト破棄")
    assert(s2.players.p1.burst === null, "045-e1 働かない：機獣が無ければ破棄される")

    // e2 働く：ライフ減少後に無償召喚→手札のバーストをセットできる
    const s3 = game("bs44-045-e2-ok")
    placeBurst(s3, "p1", MOTHER)
    s3.players.p1.hand = [MOTHER]
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA, ...s3.players.p1.deck]
    const oppAtk = put(s3, "p2", VANILLA, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId })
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
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, "テスト無償召喚")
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
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 置き先のスピリット選択で ally を選ぶ
    assert(s.pendingChoice?.kind === "target", `055-e1a 対話：置き先スピリット選択が出る（kind=${s.pendingChoice?.kind}）`)
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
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
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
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
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 }, "テスト回収")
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
    handleAction(s3, "p1", { type: "summon", handIndex: 0, level: 2 })
    assert(s3.players.p1.hand.length === 1, `053-e2 働かない（Q7234）：自身召喚ではドローしない（hand=${s3.players.p1.hand.length}）`)
    // 2体目のアリスを召喚すると1体目のe2が発火して+1ドロー（手札1→0→+1=1）
    handleAction(s3, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(s3.players.p1.hand.length === 1, `053-e2 働く：他の界渡スピリット召喚で1ドロー（hand=${s3.players.p1.hand.length}）`)

    // e3 働く・働かない（Q7232）：Lv3アリスがいればファラオムの【闇奥義・天獄】が青5枚未満＆黄混在でも発揮
    const s4 = game("bs44-053-e3")
    const alLv3 = put(s4, "p1", ALICE, 3) // 黄スピリット＝青のみ条件を壊すが、Lv3で条件無視！
    const ph = put(s4, "p1", PHARAOM, 2) // Lv2【闇奥義・天獄】：相手マジック軽減不可（青アタック中）
    s4.turnPlayer = "p1"
    s4.phase = "attack"
    handleAction(s4, "p1", { type: "attack", instanceId: ph.instanceId })
    // 相手p2に青シンボルがあっても、軽減が効かないのでコスト3のホーリーアンクは3のまま
    put(s4, "p2", PHARAOM, 1)
    assert(effectiveCost(s4, "p2", getCard(HOLY_ANKH), true) === 3, "053-e3 働く：Lv3アリスで【闇奥義・天獄】の条件を無視して発揮")
    // アリスをLv2に落とすと条件無視が消え、軽減が効いてコスト2に戻る
    alLv3.cores = 2
    refreshLevelAsOverrides(s4)
    assert(effectiveCost(s4, "p2", getCard(HOLY_ANKH), true) === 2, "053-e3 働かない：Lv2では条件無視せず軽減が効く")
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
    handleAction(s, "p1", { type: "attack", instanceId: summonedMink!.instanceId })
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
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(effectiveBp(s2, "p1", sp) === 4000, `090-e2 働く：フラッシュでBP+3000（bp=${effectiveBp(s2, "p1", sp)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2010 バッチ2まで）")
