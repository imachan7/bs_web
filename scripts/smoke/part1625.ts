// BS37-023（戦鬼ムルシエラ）・BS37-XX01（赤の起源龍アマテラス）の検証
// - selfSummonCost mode:"millDeckUpTo" の from:"tegamoto" 限定と軽減シンボル併用（Q5996）
// - triggered onSummon の condition.paidOriginalCost（軽減・無償・コスト変更なしの本来のコスト支払い。Q6084）
import { assert, createGame, createInstance, handleAction, resolveAction, runTurnStart, summary } from "./helpers"
import { summonFreeFromHandIndex } from "../../server/src/logic/summon"

const DECK_P = { "BS37-020": 40 }

function setupMain(hand: string[] = [], tegamoto: string[] = [], reserve = 15) {
    const s = createGame("room", { p1: "P1", p2: "P2" }, { p1: DECK_P, p2: DECK_P })
    runTurnStart(s)
    s.players.p1.hand = [...hand]
    s.players.p1.tegamoto = [...tegamoto]
    s.players.p1.reserve = reserve
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.reserve = 10
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

// 1. BS37-023：フラッシュ【アクセル：コスト6(3)】でコア3個以下の相手スピリットを全破壊し手元へ置く
{
    const s = setupMain(["BS37-023"], [], 10)
    // 紫シンボル2つ（6 - 2 = 4コスト支払い）
    const atk = createInstance("BS37-020", 1, 1)
    s.players.p1.field.spirits.push(atk, createInstance("BS37-020", 1, 1))
    const oppSmall = createInstance("BS37-020", 1, 3)
    const oppBig = createInstance("BS37-020", 1, 4)
    s.players.p2.field.spirits.push(oppSmall, oppBig)
    // アタック宣言→相手フラッシュパスで自分のフラッシュ窓を開く
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進めること")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言できること")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がフラッシュパスできること")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-023-e2" })
    assert(err === null, `BS37-023 アクセル使用が成功すること: ${err}`)
    assert(s.players.p1.reserve === 6, `BS37-023 アクセルコスト6-軽減2=4支払い（残6、実際${s.players.p1.reserve}）`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppBig.instanceId, "コア3個以下のみ破壊され4個は残ること")
    assert(s.players.p1.tegamoto.includes("BS37-023") && !s.players.p1.hand.includes("BS37-023"), "BS37-023 が手元へ置かれること")
}

// 2. BS37-023：手元から召喚するときデッキ3枚破棄でコスト-3、さらに軽減シンボル2つで合計コスト3で召喚できる（Q5996）
{
    const s = setupMain([], ["BS37-023"], 5)
    s.players.p1.field.spirits.push(createInstance("BS37-020", 1, 1), createInstance("BS37-020", 1, 1))
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, millDeckCount: 3 })
    assert(err === null, `BS37-023 手元から3枚破棄召喚が成功すること: ${err}`)
    assert(s.players.p1.deck.length === deckBefore - 3, `デッキが3枚破棄されること（${deckBefore} -> ${s.players.p1.deck.length}）`)
    assert(s.players.p1.reserve === 1, `コスト8-破棄3-軽減2=3＋維持1=4消費（残1、実際${s.players.p1.reserve}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS37-023"), "BS37-023 が場に出ていること")
}

// 3. BS37-023（動かない場面）：手札からの召喚ではデッキ破棄コスト軽減が使えず、手元でも4枚破棄は上限超過で不可
{
    const sHand = setupMain(["BS37-023"], [], 15)
    const deckBefore = sHand.players.p1.deck.length
    const errHand = handleAction(sHand, "p1", { type: "summon", handIndex: 0, millDeckCount: 1 })
    assert(errHand !== null, "手札からの BS37-023 召喚では millDeckCount を指定できないこと")
    assert(sHand.players.p1.deck.length === deckBefore && sHand.players.p1.hand.includes("BS37-023"), "拒否時は手札・デッキが変わらないこと")

    const sOver = setupMain([], ["BS37-023"], 15)
    const errOver = handleAction(sOver, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, millDeckCount: 4 })
    assert(errOver !== null, "手元からの BS37-023 召喚で4枚破棄は上限超過で拒否されること")
}

// 4. BS37-XX01（動く場面）：軽減・コスト変更なしで本来のコスト10を支払って召喚すると自身以外の両陣営スピリットを全破壊
{
    const s = setupMain(["BS37-XX01"], [], 12)
    // 紫スピリット（赤軽減なし、コア1個）を自陣・相手陣に置く
    s.players.p1.field.spirits.push(createInstance("BS37-020", 1, 1))
    s.players.p2.field.spirits.push(createInstance("BS37-020", 1, 1))
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS37-XX01 本来のコスト10での召喚が成功すること: ${err}`)
    // リザーブ12 - コスト10 - 維持1 + 破壊された自スピリットのコア1 = 2
    assert(s.players.p1.reserve === 2, `コスト10＋維持1=11消費＋自破壊1戻し（残2、実際${s.players.p1.reserve}）`)
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.cardId === "BS37-XX01", "自分の他スピリットが破壊され BS37-XX01 自身は残ること")
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットも破壊されること")
}

// 5. BS37-XX01（通常軽減あり）：軽減シンボルでコスト9にして召喚しても本来のコスト支払いに当たり召喚時効果が発揮する（Q5870・Q6084）
{
    const s = setupMain(["BS37-XX01"], [], 12)
    const ownRed = createInstance("BS01-001", 1, 1) // 赤シンボル1つ（コスト10→9）
    const oppSp = createInstance("BS37-020", 1, 1)
    s.players.p1.field.spirits.push(ownRed)
    s.players.p2.field.spirits.push(oppSp)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS37-XX01 軽減あり召喚が成功すること: ${err}`)
    // リザーブ12 - コスト9 - 維持1 + 自破壊1戻し = 3
    assert(s.players.p1.reserve === 3, `コスト9＋維持1=10消費＋自破壊1戻し（残3、実際${s.players.p1.reserve}）`)
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]!.cardId === "BS37-XX01", "通常軽減ありでも自分の他スピリットが破壊され BS37-XX01 自身は残ること")
    assert(s.players.p2.field.spirits.length === 0, "通常軽減ありでも相手のスピリットが破壊されること")
}

// 6. BS37-XX01（動かない場面②③）：無償召喚・コスト変更ありの効果召喚では召喚時効果が発揮しない（Q6084）
{
    const sFree = setupMain(["BS37-XX01"], [], 12)
    const ownSp = createInstance("BS37-020", 1, 1)
    const oppSp = createInstance("BS37-020", 1, 1)
    sFree.players.p1.field.spirits.push(ownSp)
    sFree.players.p2.field.spirits.push(oppSp)
    summonFreeFromHandIndex(sFree, "p1", "テスト無償効果", 0)
    assert(sFree.players.p1.field.spirits.some((sp) => sp.cardId === "BS37-XX01"), "無償召喚で BS37-XX01 が場に出ること")
    assert(sFree.players.p1.field.spirits.some((sp) => sp.instanceId === ownSp.instanceId) && sFree.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "無償召喚では召喚時効果が発揮しないこと")

    const sOverride = setupMain(["BS37-XX01"], [], 12)
    const ownSp2 = createInstance("BS37-020", 1, 1)
    const oppSp2 = createInstance("BS37-020", 1, 1)
    sOverride.players.p1.field.spirits.push(ownSp2)
    sOverride.players.p2.field.spirits.push(oppSp2)
    summonFreeFromHandIndex(sOverride, "p1", "テストコスト変更効果", 0, undefined, { payCost: true, costOverride: 6 })
    assert(sOverride.players.p1.reserve === 5, `コスト変更6＋維持1=7消費（残5、実際${sOverride.players.p1.reserve}）`)
    assert(sOverride.players.p1.field.spirits.some((sp) => sp.cardId === "BS37-XX01"), "コスト変更召喚で BS37-XX01 が場に出ること")
    assert(sOverride.players.p1.field.spirits.some((sp) => sp.instanceId === ownSp2.instanceId) && sOverride.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp2.instanceId), "コスト変更召喚では召喚時効果が発揮しないこと")
}

// 7. BS37-XX01（【封印時】Lv3 相手の効果を受けない）：封印＋Lv3は耐性あり、未封印／Lv2は耐性なし
{
    const s = setupMain([], [], 5)
    const ama = createInstance("BS37-XX01", 1, 10) // Lv3
    const p2Src = createInstance("BS37-020", 1, 1)
    s.players.p1.field.spirits.push(ama)
    s.players.p2.field.spirits.push(p2Src)
    s.players.p1.soulCore = { zone: "life" } // 封印中
    resolveAction(s, "p2", p2Src, { type: "destroy", all: true })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === ama.instanceId), "【封印時】Lv3 の BS37-XX01 は相手の破壊効果を受けないこと")

    // 未封印にすると破壊される
    s.players.p1.soulCore = { zone: "reserve" }
    resolveAction(s, "p2", p2Src, { type: "destroy", all: true })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ama.instanceId), "未封印の Lv3 BS37-XX01 は相手の破壊効果で破壊されること")

    // 封印中でも Lv2 なら破壊される
    const amaLv2 = createInstance("BS37-XX01", 1, 3) // Lv2
    s.players.p1.field.spirits.push(amaLv2)
    s.players.p1.soulCore = { zone: "life" }
    resolveAction(s, "p2", p2Src, { type: "destroy", all: true })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === amaLv2.instanceId), "封印中でも Lv2 の BS37-XX01 は相手の破壊効果で破壊されること")
}

summary()
