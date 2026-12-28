// smoke パート2026（BS46-u06：BS46-RV002・10thX02・096・079・050・058・087・090・RV009〜RV012）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { instanceHasSoulCore, removableCoresAt } from "../../shared/rules/soulCore"
import { currentLevel, effectiveBp } from "../../shared/rules"
import { payAssistCandidates } from "../../shared/rules/activation"
import { summonDenial } from "../../shared/rules/summonGate"
import { deckCopyLimit } from "../../shared/deckLimit"
import { canSwapWithFieldSpirit } from "../../shared/rules/handSwap"
import { fireStepTriggers } from "../../server/src/logic/stepTriggers"
import { moveSoulCore, soulCoreInReserve } from "../../server/src/logic/soulCore"

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const ANTARC = "BS30-054" // 究極なる女王アンターク（アルティメット）
const SILENT_WALL = "BS01-144" // サイレントウォール（白・マジック・アタックステップ終了）
const IGO_SPIRIT = "BS37-066" // イボイノコング（青・スピリット・系統：異合）
const GOD_ZEX_ZERO = "BS34-016" // 天魔王ゴッド・ゼクス -零ノ型-（天魔王）
const SAKAIO_8 = "BS46-080" // 砂海将軍ラァイード（青・アルティメット・コスト8）

const BS46_RV002 = "BS46-RV002"
const BS46_10THX02 = "BS46-10thX02"
const BS46_096 = "BS46-096"
const BS46_079 = "BS46-079"

const DUMMY_TAIFORM = "ZTEST2026-TAIFORM"
CARD_DB.set(DUMMY_TAIFORM, {
    cardId: DUMMY_TAIFORM,
    name: "砂海嵐神タイフォーム",
    type: "ultimate",
    colors: ["blue"],
    cost: 8,
    reduction: ["blue"],
    family: ["界渡", "獣頭"],
    levels: [{ level: 3, cores: 1, bp: 12000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
} as CardData)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS46_RV002).name === "調査員フリック", "BS46-RV002")
    assert(getCard(BS46_10THX02).name === "天魔神皇ゴッド・ゼクス -神ノ型-", "BS46-10thX02")
    assert(getCard(BS46_096).name === "ワイルドストローム", "BS46-096")
    assert(getCard(BS46_079).name === "砂海王グリセティ1世", "BS46-079")
    assert(getCard(IGO_SPIRIT).family.includes("異合"), "IGO_SPIRIT")
    assert(getCard(GOD_ZEX_ZERO).name.includes("ゴッド・ゼクス") && getCard(GOD_ZEX_ZERO).family.includes("天魔王"), "GOD_ZEX_ZERO")
    assert(getCard(SAKAIO_8).name.includes("砂海") && getCard(SAKAIO_8).type === "ultimate" && getCard(SAKAIO_8).cost >= 7, "SAKAIO_8")
}

console.log("=== 1. BS46-RV002（調査員フリック）：e1 破壊時コア除去・e2 アタック時（F46-5） ===")
{
    // e1 動く：調査員が相手の効果で破壊されると自分の調査員体数ぶん相手スピリットのコアをリザーブへ
    const s = game("p2026-rv002-1")
    const f1 = putSpirit(s, "p1", BS46_RV002, 1) // Lv1 BP3000（破壊される側）
    const f2 = putSpirit(s, "p1", BS46_RV002, 3) // Lv2 BP6000（場に残る側）
    const opp = putSpirit(s, "p2", VANILLA, 5)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.instanceId === f2.instanceId && f1.instanceId !== f2.instanceId, "1体だけ残る")
    assert(opp.cores < 5, `RV002-e1: 調査員破壊で相手スピリットのコアが除去された（残${opp.cores}）`)

    // e2 動く：Lv2アタック時、アンタークがいれば相手スピリットのコア1個をリザーブへ
    const s2 = game("p2026-rv002-2")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const atk = putSpirit(s2, "p1", BS46_RV002, 3) // Lv2
    putUltimate(s2, "p1", ANTARC, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "RV002-e2 アタック成功")
    assert(opp2.cores === 1, `RV002-e2: アンタークありでコア1個除去（残${opp2.cores}）`)

    // e2 動かない：アンタークがいなければ除去しない
    const s3 = game("p2026-rv002-3")
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    const atk3 = putSpirit(s3, "p1", BS46_RV002, 3)
    const opp3 = putSpirit(s3, "p2", VANILLA, 2)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "RV002-e2 アンタークなしアタック")
    assert(opp3.cores === 2, `RV002-e2: アンタークなしでは除去しない（残${opp3.cores}）`)
}

console.log("=== 2. BS46-10thX02（天魔神皇ゴッド・ゼクス -神ノ型-）：F46-27 ソウルコア扱い・封印・耐性・六天連鎖 ===")
{
    const s = game("p2026-10thx02-1")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const zex = putSpirit(s, "p1", BS46_10THX02, 4) // Lv2維持（封印で1個離れても3個でLv2）
    const zero = putSpirit(s, "p1", GOD_ZEX_ZERO, 1) // Lv1(Lv2は3個必要)
    const other = putSpirit(s, "p1", VANILLA, 1)
    // ソウルコアを zex に載せておく（非封印中）
    s.players.p1.soulCore = { zone: "instance", instanceId: zex.instanceId }
    zex.soulCoreOn = true
    // 非封印中：zero はソウルコア扱いにならない
    assert(!instanceHasSoulCore(s, zero), "F46-27 動かない: 非封印中はソウルコア扱いにならない")

    // e1 封印＋e4 六天連鎖（相手スピリット1体デッキ下＋4色シンボルで天魔王回復）
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    zero.isRested = true
    // 4色シンボルを用意（赤・紫・緑・白）
    putSpirit(s, "p1", "BS01-030", 1) // 紫
    putSpirit(s, "p1", "BS01-059", 1) // 緑
    assert(handleAction(s, "p1", { type: "attack", instanceId: zex.instanceId }) === null, "10thX02 アタック成功")
    const soulAfter = s.players.p1.soulCore as { zone: string } | null
    assert(soulAfter?.zone === "life", "10thX02-e1: 封印でソウルコアがライフへ")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck.includes(oppSp.cardId), "10thX02-e4: 相手スピリットをデッキ下へ")
    assert(!zero.isRested, "10thX02-e4: 封印中＋4色シンボルで天魔王が回復")

    // e2 F46-27 動く：封印中、ゴッド・ゼクスはソウルコア扱い。非ゴッド・ゼクスは false
    assert(instanceHasSoulCore(s, zex), "F46-27 動く: 封印中の10thX02自身はソウルコア扱い")
    assert(instanceHasSoulCore(s, zero), "F46-27 動く: 封印中のゴッド・ゼクス-零ノ型-もソウルコア扱い")
    assert(!instanceHasSoulCore(s, other), "F46-27 動かない: 非ゴッド・ゼクスはソウルコア扱いにならない")
    // Q7542：コア数・Lvには数えない／実物コア除去（ボイド行き）で1引かれない
    assert(currentLevel(zero).level === 1, "Q7542: 仮想ソウルコアはLvに数えない")
    assert(removableCoresAt(s, "p1", { kind: "instance", inst: zero }, "void") === 1, "Q7542/Q7543: 実物ソウルコアではないので通常コア1個をボイドへ動かせる")

    // e3 動く：封印中、ゴッド・ゼクスは相手のスピリット/マジック効果を受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 20000 } }, undefined, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === zero.instanceId), "10thX02-e3: 封印中は相手のマジック効果を受けない")
}

console.log("=== 3. BS46-096（ワイルドストローム）：S8 期間つき deckMillBonus（系統・重複不可・場のみ）＋アタックステップ終了禁止 ===")
{
    const s = game("p2026-096-1")
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 20
    s.players.p1.hand = [BS46_096, BS46_096]
    const igo = putSpirit(s, "p1", IGO_SPIRIT, 1)
    const nonIgo = putSpirit(s, "p1", VANILLA, 1)
    const atk = putSpirit(s, "p1", VANILLA, 1)

    // アタック開始してフラッシュで2枚使用（重複しない：+5のまま）
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック開始")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS46-096 1枚目使用")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス2")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS46-096 2枚目使用")

    // 動く：フィールドの系統「異合」スピリットの効果による相手デッキ破棄が 1 + 5 = 6 枚
    const before1 = s.players.p2.deck.length
    resolveAction(s, "p1", igo, { type: "discard", from: "deck", side: "opponent", count: 1 }, undefined, ["blue"], "spirit")
    assert(before1 - s.players.p2.deck.length === 6, `S8 動く: 異合スピリットの破棄が+5枚で6枚（実際:${before1 - s.players.p2.deck.length}）`)

    // 動かない：系統「異合」でないスピリットの破棄は増えない（1枚のまま）
    const before2 = s.players.p2.deck.length
    resolveAction(s, "p1", nonIgo, { type: "discard", from: "deck", side: "opponent", count: 1 }, undefined, ["red"], "spirit")
    assert(before2 - s.players.p2.deck.length === 1, `S8 動かない: 非異合スピリットは増えない（実際:${before2 - s.players.p2.deck.length}）`)

    // 動かない：フィールドにいない（バースト・アクセル相当 self=null）の破棄は増えない（Q25601）
    const before3 = s.players.p2.deck.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 1 }, undefined, ["blue"], "spirit")
    assert(before3 - s.players.p2.deck.length === 1, `Q25601 動かない: 場外の異合カード効果は増えない（実際:${before3 - s.players.p2.deck.length}）`)

    // アタックステップ終了禁止が効く（相手がサイレントウォールを使ってもバトル終了でアタックステップが終了しない）
    s.players.p2.reserve = 10
    s.players.p2.hand = [SILENT_WALL]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手サイレントウォール使用")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    takeLifeAndResolve(s, "p2")
    assert(!s.battle, "ライフで受けてバトル終了")
    assert(s.phase === "attack", `BS46-096: 相手の効果でアタックステップが終了しない（phase=${s.phase}）`)
}

console.log("=== 4. BS46-079（砂海王グリセティ1世）：召喚条件・F46-24 疲労肩代わり・S8 カード名限定 deckMillBonus ===")
{
    const s = game("p2026-079-1")
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.life = 1
    assert(summonDenial(s, { pid: "p1", cardId: BS46_079, from: "hand", cause: "normal" }) !== null, "079 召喚条件: ライフ1では召喚不可")
    s.players.p1.life = 2
    assert(summonDenial(s, { pid: "p1", cardId: BS46_079, from: "hand", cause: "normal" }) === null, "079 召喚条件: ライフ2で召喚可")

    // F46-24 動く：BS46-079 が場にあると、砂海コスト8アルティメット(BS46-080)の召喚時に自スピリット1体を疲労させて3コスト肩代わり
    const g1 = putUltimate(s, "p1", BS46_079, 1) // Lv3
    const ally = putSpirit(s, "p1", VANILLA, 1)
    const cands = payAssistCandidates(s, "p1", { cardId: SAKAIO_8, flash: false })
    assert(cands.some((c) => c.instanceId === ally.instanceId && c.discount === 3), "F46-24 動く: 砂海コスト8アルティメット召喚に自スピリットが候補に出る")
    assert(cands.some((c) => c.instanceId === g1.instanceId && c.discount === 3), "F46-24 動く: 自身も候補に出る")
    // 動かない：コスト5の砂海(BS46-079自身)・非砂海スピリットは対象外
    assert(payAssistCandidates(s, "p1", { cardId: BS46_079, flash: false }).length === 0, "F46-24 動かない: コスト5アルティメットは対象外")
    assert(payAssistCandidates(s, "p1", { cardId: VANILLA, flash: false }).length === 0, "F46-24 動かない: スピリットは対象外")
    // 動かない：発生源1体に対して2体同時疲労は拒否される
    s.players.p1.hand = [SAKAIO_8]
    s.players.p1.reserve = 10
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [ally.instanceId, g1.instanceId] }) !== null,
        "F46-24 動かない: 発生源1体で2体同時疲労は拒否",
    )
    // 動く：1体疲労で召喚成功
    const resBefore = s.players.p1.reserve
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, shinsokuAssistInstanceIds: [ally.instanceId] }) === null,
        "F46-24 動く: 1体疲労でBS46-080召喚成功",
    )
    assert(ally.isRested, "F46-24 動く: 指定した自スピリットが疲労した")
    assert(resBefore - s.players.p1.reserve < 8, `F46-24 動く: 3コスト肩代わりされた（消費:${resBefore - s.players.p1.reserve}）`)

    // S8 (F46-25) 動く：Lv4・自分のアタックステップ中、砂海嵐神タイフォームのデッキ破棄が+2枚（2体なら+4枚：Q19507）
    const s2 = game("p2026-079-2")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    putUltimate(s2, "p1", BS46_079, 2) // Lv4
    putUltimate(s2, "p1", BS46_079, 2) // Lv4（2体目）
    const taiform = putUltimate(s2, "p1", DUMMY_TAIFORM, 1)
    const beforeT = s2.players.p2.deck.length
    resolveAction(s2, "p1", taiform, { type: "discard", from: "deck", side: "opponent", count: 1 }, undefined, ["blue"], "ultimate")
    assert(beforeT - s2.players.p2.deck.length === 5, `F46-25 動く: タイフォーム破棄1+2+2=5枚（実際:${beforeT - s2.players.p2.deck.length}）`)

    // 動かない：別カードの破棄では増えない
    const otherSp = putSpirit(s2, "p1", VANILLA, 1)
    const beforeO = s2.players.p2.deck.length
    resolveAction(s2, "p1", otherSp, { type: "discard", from: "deck", side: "opponent", count: 1 }, undefined, ["red"], "spirit")
    assert(beforeO - s2.players.p2.deck.length === 1, `F46-25 動かない: 別カードは増えない（実際:${beforeO - s2.players.p2.deck.length}）`)

    // 動かない：相手のアタックステップでは増えない
    s2.turnPlayer = "p2"
    const beforeOpp = s2.players.p2.deck.length
    resolveAction(s2, "p1", taiform, { type: "discard", from: "deck", side: "opponent", count: 1 }, undefined, ["blue"], "ultimate")
    assert(beforeOpp - s2.players.p2.deck.length === 1, `F46-25 動かない: 相手ターンでは増えない（実際:${beforeOpp - s2.players.p2.deck.length}）`)
}

const BS46_050 = "BS46-050"
const BS46_058 = "BS46-058"
const BS46_087 = "BS46-087"
const BS46_090 = "BS46-090"
const BS46_RV012 = "BS46-RV012"

console.log("=== 5. BS46-050（筆頭鋼鉄機士ゼノビオス）：F46-16 戻り・入れ替え不可・アクセル・F46-17 デッキ下eachKinds ===")
{
    const s = game("p2026-050-1")
    const zeno = putSpirit(s, "p1", BS46_050, 2) // Lv2
    const van = putSpirit(s, "p1", VANILLA, 1)
    // F46-16 動く：フィールドから相手/自分の手札戻し・デッキ下戻し・入れ替えを受けない
    resolveAction(s, "p2", null, { type: "return", to: "hand", all: true }, undefined, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === zeno.instanceId), "F46-16 動く: 相手の効果で手札に戻らない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === van.instanceId), "F46-16 対照: 通常スピリットは手札に戻る")
    resolveAction(s, "p1", null, { type: "return", to: "deckBottom", side: "own", all: true }, undefined, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === zeno.instanceId), "F46-16 動く: 自分の効果でもデッキの下に戻らない")
    assert(!canSwapWithFieldSpirit(s, "p1", zeno, {}, { sourceCardId: VANILLA, isChange: false, oldDest: "hand" }), "F46-16 動く: 入れ替え対象にならない")
    // F46-16 動く：トラッシュ・手元から手札戻し対象にならない
    s.players.p1.trashCards = [BS46_050, VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 2, pick: { cardType: "spirit" } }, undefined, ["white"], "magic")
    assert(s.players.p1.trashCards.includes(BS46_050) && !s.players.p1.hand.includes(BS46_050), "F46-16 動く: トラッシュから手札に戻らない")
    assert(s.players.p1.hand.includes(VANILLA), "F46-16 対照: 通常スピリットはトラッシュから手札に戻る")
    s.players.p1.tegamoto = [BS46_050]
    resolveAction(s, "p1", null, { type: "moveCards", from: "tegamoto", dest: "hand", count: 1, pick: { cardType: "spirit" } }, undefined, ["white"], "magic")
    assert(s.players.p1.tegamoto.includes(BS46_050), "F46-16 動く: 手元から手札に戻らない")
    // Q7482：煌臨元カードとして重ねたスピリットが手札に戻ると、ゼノビオスは手札でなくトラッシュへ
    const host = putSpirit(s, "p1", VANILLA, 1)
    host.kourinOrigins = [BS46_050]
    s.players.p1.trashCards = []
    s.players.p1.hand = []
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { maxBp: 5000 } }, undefined, ["white"], "magic")
    assert(s.players.p1.hand.includes(VANILLA) && !s.players.p1.hand.includes(BS46_050) && s.players.p1.trashCards.includes(BS46_050), "Q7482: 煌臨元のゼノビオスはホストが手札に戻るとき破棄される")

    // F46-17 動く：Lv2アタック時、相手のスピリットとアルティメット1体ずつを同時にデッキの下へ戻す
    const s2 = game("p2026-050-2")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const z2 = putSpirit(s2, "p1", BS46_050, 2) // Lv2
    putSpirit(s2, "p2", VANILLA, 1)
    putUltimate(s2, "p2", ANTARC, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: z2.instanceId }) === null, "050-e3 Lv2アタック成功")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.field.ultimates.length === 0, "F46-17 動く: 相手スピリットとアルティメット1体ずつデッキの下へ")
    // F46-17 動かない：Lv1では発揮しない
    const s3 = game("p2026-050-3")
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    const z3 = putSpirit(s3, "p1", BS46_050, 1) // Lv1
    putSpirit(s3, "p2", VANILLA, 1)
    putUltimate(s3, "p2", ANTARC, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: z3.instanceId }) === null, "050-e3 Lv1アタック")
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.ultimates.length === 1, "F46-17 動かない: Lv1ではデッキの下へ戻さない")

    // 050-e2 メインアクセル：機人のみならライフが減らず手元に置かれる
    const s4 = game("p2026-050-4")
    s4.turnPlayer = "p1"
    s4.phase = "main"
    putSpirit(s4, "p1", BS46_050, 1) // 機人
    s4.players.p1.hand = [BS46_050]
    assert(handleAction(s4, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-050-e2" }) === null, "050-e2 メインアクセル使用")
    assert(s4.players.p1.tegamoto.includes(BS46_050), "050-e2: 使用後に手元へ")
    const lifeBefore = s4.players.p1.life
    resolveAction(s4, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "magic")
    assert(s4.players.p1.life === lifeBefore, "050-e2 動く: 機人のみなのでライフが減らない")

    // 見るのはスピリット/アルティメットだけ。ネクサスの系統は問わず、機人でないアルティメットがいれば発揮しない
    for (const [name, setup, guarded] of [
        ["機人でないネクサスがある", (g: GameState) => g.players.p1.field.nexuses.push(createInstance("BS01-098", g.turn, 0)), true],
        ["機人でないアルティメットがいる", (g: GameState) => putUltimate(g, "p1", ANTARC, 1), false],
    ] as const) {
        const g = game("p2026-050-5")
        g.turnPlayer = "p1"
        g.phase = "main"
        putSpirit(g, "p1", BS46_050, 1)
        setup(g)
        g.players.p1.hand = [BS46_050]
        assert(handleAction(g, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-050-e2" }) === null, `050-e2 ${name}: 使用`)
        // 条件を満たさなければ「この効果発揮後、手元に置く」も起きず、トラッシュに置かれる（Q1006 の答えと同じ）
        assert(g.players.p1.tegamoto.includes(BS46_050) === guarded && g.players.p1.trashCards.includes(BS46_050) === !guarded, `050-e2 ${name}: 使ったカードは${guarded ? "手元" : "トラッシュ"}へ`)
        const before = g.players.p1.life
        resolveAction(g, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "magic")
        assert((g.players.p1.life === before) === guarded, `050-e2 ${name}: ライフは${guarded ? "減らない" : "減る"}`)
    }
}

console.log("=== 6. BS46-058（子フィンクス）：20枚上限・想獣召喚＋黄/神シンボル限定ドロー・コア保護・BP-1000 ===")
{
    assert(deckCopyLimit(getCard(BS46_058)) === 20, "058-e1 動く: デッキに20枚まで入れられる")
    assert(deckCopyLimit(getCard(VANILLA)) === 3, "058-e1 動かない: 通常カードは3枚まで")

    const s = game("p2026-058-1")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const ko = putSpirit(s, "p1", BS46_058, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const oppUlt = putUltimate(s, "p2", ANTARC, 1)
    assert(effectiveBp(s, "p2", oppSp) === getCard(VANILLA).levels[0]!.bp - 1000, "058-e4 動く: 相手スピリットBP-1000")
    assert(effectiveBp(s, "p2", oppUlt) === getCard(ANTARC).levels[0]!.bp - 1000, "058-e4 動く: 相手アルティメットBP-1000")
    s.players.p1.hand = [BS46_058]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: ko.instanceId }) === null, "058-e2 アタック（黄シンボルのみ）")
    assert(s.players.p1.field.spirits.length === 2, "058-e2 動く: 手札の想獣スピリットを召喚")
    assert(deckBefore - s.players.p1.deck.length === 1, "058-e2 動く: 黄シンボルのみなので1枚ドロー")

    // 動かない：赤シンボルが混ざるとドローしない
    const s2 = game("p2026-058-2")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const ko2 = putSpirit(s2, "p1", BS46_058, 1)
    putSpirit(s2, "p1", VANILLA, 1) // 赤シンボル
    s2.players.p1.hand = [BS46_058]
    const deckBefore2 = s2.players.p1.deck.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ko2.instanceId }) === null, "058-e2 アタック（赤混在）")
    assert(s2.players.p1.field.spirits.length === 3, "058-e2: 赤混在でも想獣召喚はできる")
    assert(deckBefore2 === s2.players.p1.deck.length, "058-e2 動かない: 赤シンボル混在ではドローしない")

    // e3：自分のターン、自分によってコアが1個より少なくならない
    resolveAction(s2, "p1", null, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "one", count: 1, filter: { nameIs: "子フィンクス" } }, undefined, ["yellow"], "magic")
    assert(ko2.cores === 1, "058-e3 動く: 自分のターンは自分によってコアが1個より少なくならない")
}

console.log("=== 7. BS46-087（ゼウスの神鳴神殿）＆ 8. BS46-090（ラーの黄金神殿）：F46-4 revealedAs・F46-21 手札絞り込み耐性 ===")
{
    // F46-4 動く：自分の赤の効果でオープンした BS46-087 は系統「界渡」ブレイヴカードとして手札に加えられる
    const s = game("p2026-087-1")
    s.players.p1.deck = [BS46_087, VANILLA, VANILLA]
    resolveAction(
        s,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["red"],
        "magic",
    )
    assert(s.players.p1.hand.includes(BS46_087), "F46-4 動く: 自分の赤の効果でオープンしたBS46-087を界渡ブレイヴとして回収")

    // F46-4 動かない（Q22903）：赤の効果でオープンしてもブレイヴとして召喚はできない
    const s2 = game("p2026-087-2")
    s2.players.p1.deck = [BS46_087, VANILLA]
    resolveAction(
        s2,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["red"],
        "magic",
    )
    assert(s2.players.p1.field.spirits.length === 0, "F46-4 Q22903 動かない: ネクサスはブレイヴとして召喚できない")
    assert(!s2.players.p1.trashCards.includes(BS46_087), "F46-4 Q22903 動かない: 召喚の候補にならず、オープンされたまま残る（召喚を試みてトラッシュに落ちない）")

    // F46-4 動かない：青の効果でオープンした BS46-087 はブレイヴカード扱いにならない
    const s3 = game("p2026-087-3")
    s3.players.p1.deck = [BS46_087, VANILLA]
    resolveAction(
        s3,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["blue"],
        "magic",
    )
    assert(!s3.players.p1.hand.includes(BS46_087), "F46-4 動かない: 青の効果ではBS46-087はブレイヴ扱いにならない")

    // BS46-090-e1：黄の効果でオープンすると界渡ブレイヴ扱い
    const s4 = game("p2026-090-1")
    s4.players.p1.deck = [BS46_090, VANILLA]
    resolveAction(
        s4,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["yellow"],
        "magic",
    )
    assert(s4.players.p1.hand.includes(BS46_090), "F46-4 動く: 自分の黄の効果でオープンしたBS46-090を界渡ブレイヴとして回収")

    // BS46-090-e3 F46-21 動く/動かない：Lv2で手札の想獣と黄マジックだけ相手の手札破棄を受けない
    const s5 = game("p2026-090-2")
    const ra = createInstance(BS46_090, s5.turn, 1) // Lv2
    s5.players.p1.field.nexuses.push(ra)
    refreshLevelAsOverrides(s5)
    s5.players.p1.hand = [BS46_058, BS46_RV012, VANILLA]
    resolveAction(s5, "p2", null, { type: "discard", from: "hand", side: "opponent", count: "all" }, undefined, ["purple"], "magic")
    assert(s5.players.p1.hand.includes(BS46_058) && s5.players.p1.hand.includes(BS46_RV012), "F46-21 動く: Lv2で手札の想獣と黄マジックは破棄されない")
    assert(!s5.players.p1.hand.includes(VANILLA), "F46-21 動かない: 赤スピリットは破棄される")
    // Lv1では守られない
    ra.cores = 0
    refreshLevelAsOverrides(s5)
    resolveAction(s5, "p2", null, { type: "discard", from: "hand", side: "opponent", count: "all" }, undefined, ["purple"], "magic")
    assert(s5.players.p1.hand.length === 0, "F46-21 動かない: Lv1では想獣も黄マジックも破棄される")
}

// ===== 9. BS46-RV009 / RV010 / RV011 / RV012（F46-4 revealedAs・F46-7 freeMagicOnStepStart・magicUsedVia mainStepStart） =====
{
    const BS46_RV009 = "BS46-RV009"
    const BS46_RV010 = "BS46-RV010"
    const BS46_RV011 = "BS46-RV011"
    const BS46_RV012 = "BS46-RV012"

    // 9a. revealedAs：それぞれの指定色の自分の効果でオープンすると界渡ブレイヴとして回収できる（別色では不可）
    for (const [cardId, ownColor, wrongColor] of [
        [BS46_RV009, "red", "blue"],
        [BS46_RV010, "purple", "red"],
        [BS46_RV011, "white", "yellow"],
        [BS46_RV012, "yellow", "green"],
    ] as const) {
        const sOk = game(`p2026-rev-ok-${cardId}`)
        sOk.players.p1.deck = [cardId, VANILLA]
        resolveAction(
            sOk,
            "p1",
            null,
            {
                type: "sequence",
                actions: [
                    { type: "revealOpen", from: "ownDeck", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
                ],
            },
            undefined,
            [ownColor],
            "magic",
        )
        assert(sOk.players.p1.hand.includes(cardId), `F46-4 動く: ${cardId}を自分の${ownColor}の効果で界渡ブレイヴとして回収`)

        const sNg = game(`p2026-rev-ng-${cardId}`)
        sNg.players.p1.deck = [cardId, VANILLA]
        resolveAction(
            sNg,
            "p1",
            null,
            {
                type: "sequence",
                actions: [
                    { type: "revealOpen", from: "ownDeck", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
                ],
            },
            undefined,
            [wrongColor],
            "magic",
        )
        assert(!sNg.players.p1.hand.includes(cardId), `F46-4 動かない: ${cardId}は${wrongColor}の効果ではブレイヴ扱いにならない`)
    }

    // 9b. BS46-RV009（アーダーフレイム）：自分のメインステップ開始時にトラッシュのコア（ソウルコア含む）すべてをリザーブに置いて無償使用
    const s9 = game("p2026-rv009-1")
    s9.phase = "main"
    s9.players.p1.hand = [BS46_RV009]
    s9.players.p1.reserve = 1
    s9.players.p1.trashCores = 3
    moveSoulCore(s9.players.p1, { zone: "trash" })
    const beforeTotal = s9.players.p1.reserve + s9.players.p1.trashCores
    const oppSp = createInstance(VANILLA, s9.turn, 1) // BP1000 <= 10000
    s9.players.p2.field.spirits.push(oppSp)
    fireStepTriggers(s9, "main")
    assert(s9.players.p1.trashCores === 0 && s9.players.p1.reserve === beforeTotal, `F46-7 動く: トラッシュのコアすべてがリザーブへ移動 (reserve=${s9.players.p1.reserve}, trash=${s9.players.p1.trashCores}, expected=${beforeTotal})`)
    assert(soulCoreInReserve(s9.players.p1), "F46-7 動く: トラッシュのソウルコアもリザーブへ移動")
    assert(!s9.players.p1.hand.includes(BS46_RV009) && s9.players.p1.trashCards.includes(BS46_RV009), "F46-7 動く: RV009が使用されトラッシュへ")
    assert(s9.players.p2.field.spirits.length === 0, "BS46-RV009-e3 動く: BP10000以下の相手スピリットを破壊")

    // 9c. F46-7 動かない：トラッシュのコア0個では使用されない
    const s9Zero = game("p2026-rv009-zero")
    s9Zero.phase = "main"
    s9Zero.players.p1.hand = [BS46_RV009]
    s9Zero.players.p1.trashCores = 0
    s9Zero.players.p2.field.spirits.push(createInstance(VANILLA, s9Zero.turn, 1))
    fireStepTriggers(s9Zero, "main")
    assert(s9Zero.players.p1.hand.includes(BS46_RV009) && s9Zero.players.p2.field.spirits.length === 1, "F46-7 動かない: トラッシュコア0個なら使用されない")

    // 9d. F46-7 対話モード：確認が出て sourceCardId が付き、断れば手札とトラッシュコアがそのまま
    const s9Ask = game("p2026-rv009-ask")
    s9Ask.interactiveTargets = true
    s9Ask.phase = "main"
    s9Ask.players.p1.hand = [BS46_RV009]
    s9Ask.players.p1.trashCores = 2
    s9Ask.players.p2.field.spirits.push(createInstance(VANILLA, s9Ask.turn, 1))
    fireStepTriggers(s9Ask, "main")
    assert(s9Ask.pendingChoice?.sourceCardId === BS46_RV009, "F46-7 対話: sourceCardId が設定された確認が出る")
    assert(handleAction(s9Ask, "p1", { type: "resolveChoice", option: "使用しない" }) === null, "F46-7 対話: 断る操作が通る")
    assert(s9Ask.players.p1.hand.includes(BS46_RV009) && s9Ask.players.p1.trashCores === 2, "F46-7 対話: 断れば手札もトラッシュコアもそのまま")

    // 9e. F46-7 動かない：相手の noFreeCastOpponent（力奪う凱旋門Lv2）があるときは使えない
    const s9Ban = game("p2026-rv009-ban")
    s9Ban.phase = "main"
    s9Ban.players.p1.hand = [BS46_RV009]
    s9Ban.players.p1.trashCores = 2
    s9Ban.players.p1.field.spirits.push(createInstance(VANILLA, s9Ban.turn, 1)) // 赤シンボルを用意してLv1の色縛りは満たす
    s9Ban.players.p2.field.spirits.push(createInstance(VANILLA, s9Ban.turn, 1))
    s9Ban.players.p2.field.nexuses.push(createInstance("BS03-113", s9Ban.turn, 2)) // 力奪う凱旋門Lv2（noFreeCastOpponent）
    refreshLevelAsOverrides(s9Ban)
    fireStepTriggers(s9Ban, "main")
    assert(s9Ban.players.p1.hand.includes(BS46_RV009) && s9Ban.players.p1.trashCores === 2, "F46-7 動かない: 無償使用禁止中は使用されない")

    // 9f. BS46-RV010（トーテンタンツ）：手札にスピリット/ブレイヴがあれば開始時無償使用で破棄＋コア2個除去。無ければ使えない
    const s10Ng = game("p2026-rv010-ng")
    s10Ng.phase = "main"
    s10Ng.players.p1.hand = [BS46_RV010] // スピリット/ブレイヴ無し
    s10Ng.players.p1.trashCores = 2
    s10Ng.players.p2.field.spirits.push(createInstance(VANILLA, s10Ng.turn, 2))
    fireStepTriggers(s10Ng, "main")
    assert(s10Ng.players.p1.hand.includes(BS46_RV010), "BS46-RV010 動かない: 破棄できる手札が無いときは開始時使用されない")

    const s10Ok = game("p2026-rv010-ok")
    s10Ok.phase = "main"
    s10Ok.players.p1.hand = [BS46_RV010, VANILLA]
    s10Ok.players.p1.trashCores = 2
    const opp10 = createInstance(VANILLA, s10Ok.turn, 3)
    s10Ok.players.p2.field.spirits.push(opp10)
    fireStepTriggers(s10Ok, "main")
    assert(!s10Ok.players.p1.hand.includes(BS46_RV010) && !s10Ok.players.p1.hand.includes(VANILLA), "BS46-RV010 動く: 手札スピリット破棄で使用")
    assert(opp10.cores === 1, `BS46-RV010 動く: 相手スピリットから2コア除去 (残り${opp10.cores})`)

    // 9g. BS46-RV011（ドリームハンド）：開始時無償使用でコスト3以下全バウンス
    const s11 = game("p2026-rv011")
    s11.phase = "main"
    s11.players.p1.hand = [BS46_RV011]
    s11.players.p1.trashCores = 1
    s11.players.p2.field.spirits.push(createInstance(VANILLA, s11.turn, 1)) // cost 1 <= 3
    fireStepTriggers(s11, "main")
    assert(!s11.players.p1.hand.includes(BS46_RV011), "BS46-RV011 動く: メインステップ開始時に無償使用")
    assert(s11.players.p2.field.spirits.length === 0 && s11.players.p2.hand.includes(VANILLA), "BS46-RV011-e3 動く: コスト3以下相手スピリットを手札へ戻す")

    // 9h. BS46-RV012（ローヤルポーション）：コスト2スピリット両陣営回復＋メインステップ開始時使用なら手札に戻る（通常使用ならトラッシュ）
    const COST2_SP = "BS01-003" // テラノセイバー（コスト2スピリット）
    const s12 = game("p2026-rv012-start")
    s12.phase = "main"
    s12.players.p1.hand = [BS46_RV012]
    s12.players.p1.trashCores = 2
    const ownC2 = createInstance(COST2_SP, s12.turn, 1)
    ownC2.isRested = true
    const oppC2 = createInstance(COST2_SP, s12.turn, 1)
    oppC2.isRested = true
    const ownC1 = createInstance(VANILLA, s12.turn, 1)
    ownC1.isRested = true
    s12.players.p1.field.spirits.push(ownC2, ownC1)
    s12.players.p2.field.spirits.push(oppC2)
    fireStepTriggers(s12, "main")
    assert(!ownC2.isRested && !oppC2.isRested, "BS46-RV012-e3 動く: 両陣営のコスト2スピリットすべてを回復")
    assert(ownC1.isRested, "BS46-RV012-e3 動かない: コスト1スピリットは回復しない")
    assert(s12.players.p1.hand.includes(BS46_RV012) && !s12.players.p1.trashCards.includes(BS46_RV012), "BS46-RV012-e3 動く: メインステップ開始時使用なので手札に戻る")

    // 通常使用では手札に戻らずトラッシュへ
    const s12Norm = game("p2026-rv012-norm")
    s12Norm.phase = "main"
    s12Norm.players.p1.hand = [BS46_RV012]
    s12Norm.players.p1.reserve = 6
    const ownC2b = createInstance(COST2_SP, s12Norm.turn, 1)
    ownC2b.isRested = true
    s12Norm.players.p1.field.spirits.push(ownC2b)
    handleAction(s12Norm, "p1", { type: "castMagic", handIndex: 0 })
    assert(!ownC2b.isRested, "BS46-RV012 通常使用: コスト2スピリットが回復")
    assert(!s12Norm.players.p1.hand.includes(BS46_RV012) && s12Norm.players.p1.trashCards.includes(BS46_RV012), "BS46-RV012 動かない: 通常使用では手札に戻らずトラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part2026 全12枚完了）")
