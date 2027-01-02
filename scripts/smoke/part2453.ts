// smoke パート2453（BS55 u02：BS55-013・015・017・020・022・025・029・031・032。docs/design/TENSEI_PLAN_BS55A.md）
import { assert, createGame, getCard, handleAction, putOnField, type GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount } from "../../server/src/logic/count"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const T_IZANAGI = "T2453-IZANAGI"
const T_REIJU = "T2453-REIJU"
const T_GODSEEKER_REIJU = "T2453-GODSEEKER-REIJU"
const T_GW = "T2453-GW"
const T_KAMISAN = "T2453-KAMISAN"
const T_YOMI = "T2453-YOMI"
const T_SEIKO = "T2453-SEIKO"
const T_STRONG = "T2453-STRONG"

function temp(cardId: string, name: string, over: Partial<CardData>): CardData {
    return {
        cardId, name, type: "spirit", colors: ["purple"], cost: 3, reduction: [], family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["purple"], flash: false,
        rarity: "C", limited: false, effect: "", effects: [], ...over,
    } as CardData
}
const TEMP: CardData[] = [
    temp(T_IZANAGI, "創界神イザナギ＆イザナミ", { type: "nexus", nexusKind: "grandwalker", levels: [{ level: 1, cores: 0, bp: 0 }] }),
    temp(T_REIJU, "テスト霊獣", { family: ["霊獣"], reduction: ["green", "purple"] }),
    temp(T_GODSEEKER_REIJU, "ゴッドシーカー テスト霊獣", { family: ["霊獣"] }),
    temp(T_GW, "テスト創界神", { type: "nexus", nexusKind: "grandwalker", levels: [{ level: 1, cores: 0, bp: 0 }] }),
    temp(T_KAMISAN, "神産テスト", {}),
    temp(T_YOMI, "黄泉テスト", { cost: 5 }),
    temp(T_SEIKO, "テスト醒皇", { colors: ["green"], symbol: ["green"], family: ["醒皇"] }),
    temp(T_STRONG, "テスト強敵", { levels: [{ level: 1, cores: 1, bp: 10000 }] }),
]
for (const c of TEMP) CARD_DB.set(c.cardId, c)

function game(): GameState {
    const s = createGame("t2453", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 20 }, p2: { [VANILLA]: 20 } })
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.phase = "main"
    s.turn = 2
    s.turnPlayer = "p1"
    return s
}
function summon(s: GameState, cardId: string): string | null {
    s.players.p1.hand = [cardId, ...s.players.p1.hand]
    return handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
}

try {
    console.log("=== 前提 ===")
    assert(getCard("BS55-013").name === "ゴッドシーカー 黄泉ノ翼トヨクモノ", "BS55-013")
    assert(getCard("BS55-032").name === "フォレストクーガー", "BS55-032")

    console.log("=== 1. BS55-013 / BS55-029 召喚時オープン＋軽減シンボル ===")
    {
        const s = game()
        s.players.p1.deck = [T_IZANAGI, T_REIJU, VANILLA, ...Array(17).fill(VANILLA)]
        assert(summon(s, "BS55-013") === null, "013 召喚")
        assert(s.players.p1.hand.includes(T_IZANAGI) && s.players.p1.hand.includes(T_REIJU), "013: イザナギと霊獣を手札へ")
        assert(s.players.p1.trashCards.includes(VANILLA), "013: 残りは破棄")
        // 軽減: 霊獣（コスト3・軽減[緑][紫]）は013の緑シンボルで1つ満たす。紫シンボルは013自身
        const reserveBefore = s.players.p1.reserve
        assert(summon(s, T_REIJU) === null, "霊獣 召喚")
        assert(reserveBefore - s.players.p1.reserve === 2, `013: 軽減2つで支払い1+維持1 (spent=${reserveBefore - s.players.p1.reserve})`)
    }
    {
        const s = game()
        s.players.p1.deck = [T_IZANAGI, T_GODSEEKER_REIJU, T_REIJU, ...Array(17).fill(VANILLA)]
        assert(summon(s, "BS55-029") === null, "029 召喚")
        assert(s.players.p1.hand.includes(T_IZANAGI) && s.players.p1.hand.includes(T_REIJU), "029: イザナギと霊獣を手札へ")
        assert(!s.players.p1.hand.includes(T_GODSEEKER_REIJU) && s.players.p1.trashCards.includes(T_GODSEEKER_REIJU), "029: ゴッドシーカー持ちは2枠目で加えられない")
        const reserveBefore = s.players.p1.reserve
        assert(summon(s, T_REIJU) === null, "霊獣 召喚（029）")
        assert(reserveBefore - s.players.p1.reserve === 2, `029: 紫軽減1つを満たす (spent=${reserveBefore - s.players.p1.reserve})`)
    }

    console.log("=== 2. BS55-015 召喚時ドロー＋破棄ドロー / 合体中ライフ ===")
    {
        const s = game()
        s.players.p1.hand = ["BS55-015"]
        assert(summon(s, "BS55-015") === null, "015 召喚")
        assert(s.players.p1.hand.length === 2, `015: 1ドロー+竜騎士破棄+1ドロー (hand=${s.players.p1.hand.length})`)
        assert(s.players.p1.trashCards.includes("BS55-015"), "015: 竜騎士を破棄した")
    }
    {
        const s = game()
        s.phase = "attack"
        const host = putOnField(s, "p1", "BS55-015", 3) // Lv2
        const brv = putOnField(s, "p1", "BS32-059", 0) // 亀甲獣カブトガメ（通常ブレイヴ）
        host.braveRefs = [{ slot: "single", instanceId: brv.instanceId }]
        brv.braveCombined = true
        s.players.p1.field.spirits = [host]
        s.players.p1.field.combinedBraves = [brv]
        const opp = putOnField(s, "p2", VANILLA, 1)
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "015 アタック")
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        const blockErr = handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        assert(blockErr === null, `相手ブロック (${blockErr})`)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "015: バトルで相手を破壊")
        assert(s.players.p2.life === lifeBefore - 1, `015: 相手ライフ1個リザーブへ (life=${s.players.p2.life})`)
    }

    console.log("=== 3. BS55-017 破棄＋回収 / アタック時回復 ===")
    {
        const s = game()
        s.players.p1.trashCards = [T_KAMISAN]
        assert(summon(s, "BS55-017") === null, "017 召喚")
        assert(s.players.p1.hand.includes(T_KAMISAN), "017: 神産を手札に戻す")
        assert(s.players.p1.trashCards.filter((c) => c === VANILLA).length === 2, "017: デッキ上2枚破棄")
    }
    {
        const s = game()
        s.phase = "attack"
        const sp = putOnField(s, "p1", "BS55-017", 3) // Lv2
        const gw = putOnField(s, "p2", T_GW, 3)
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "017 アタック")
        assert(gw.cores === 1, `017: 相手創界神のコア2個ボイドへ (cores=${gw.cores})`)
        assert(!sp.isRested, "017: 回復している")
    }

    console.log("=== 4. BS55-020 残る / アタック時コア除去＋回復 ===")
    {
        const s = game()
        s.phase = "attack"
        const sp = putOnField(s, "p1", "BS55-020", 3) // Lv2
        const opp = putOnField(s, "p2", VANILLA, 2)
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "020 アタック")
        assert(opp.cores === 1, `020: 相手コア1個除去 (cores=${opp.cores})`)
        assert(!sp.isRested, "020: ターン1回回復")
        assert(s.players.p2.life === lifeBefore, "020: ライフは減らない")
    }
    {
        // バトルで破壊されるとき、相手ライフ1個をリザーブに置いて疲労で残る（Q8615）
        const s = game()
        s.phase = "attack"
        s.turnPlayer = "p2"
        const sp = putOnField(s, "p1", "BS55-020", 1) // BP5000
        const atk = putOnField(s, "p2", T_STRONG, 1)
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        assert(handleAction(s, "p1", { type: "block", instanceId: sp.instanceId }) === null, "020 ブロック")
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "020: フィールドに残る")
        assert(sp.isRested, "020: 疲労状態で残る")
        assert(s.players.p2.life === lifeBefore - 1, "020: 相手ライフ1個リザーブへ")
    }
    console.log("=== 5. BS55-022 トラッシュ召喚 / アタック時コア除去＋ライフ ===")
    {
        const s = game()
        s.players.p1.trashCards = [T_YOMI]
        assert(summon(s, "BS55-022") === null, "022 召喚")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === T_YOMI), "022: トラッシュの黄泉を無償召喚")
    }
    {
        const s = game()
        s.phase = "attack"
        const sp = putOnField(s, "p1", "BS55-022", 3) // Lv2
        const opp = putOnField(s, "p2", VANILLA, 3)
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "022 アタック")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "022: コア3個除去で消滅")
        assert(s.players.p2.life === lifeBefore - 1, "022: 消滅したので相手ライフ1個リザーブへ")
        // アタック時にもトラッシュ召喚できる（e1b）
        assert(s.players.p1.field.spirits.length >= 1, "022: 場にいる")
    }
    {
        const s = game()
        s.phase = "attack"
        s.players.p1.trashCards = [T_YOMI]
        const sp = putOnField(s, "p1", "BS55-022", 1)
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "022 アタック（Lv1）")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === T_YOMI), "022: アタック時にもトラッシュ召喚")
    }

    console.log("=== 6. BS55-025 神速 / 召喚時疲労・重疲労 ===")
    {
        const s = game()
        s.phase = "attack"
        const opp = putOnField(s, "p2", VANILLA, 1)
        s.isFlashTiming = true
        s.players.p1.hand = ["BS55-025"]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" }, paySources: [] }) === null, "025 アタックステップ神速召喚")
        assert(opp.isRested && opp.heavyRested !== true, "025: 相手1体を疲労")
    }
    {
        const s = game()
        s.phase = "attack"
        addCount(s, "p1", 2)
        const opp = putOnField(s, "p2", VANILLA, 1)
        s.isFlashTiming = true
        s.players.p1.hand = ["BS55-025"]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" }, paySources: [] }) === null, "025 神速召喚（カウント2）")
        assert(opp.heavyRested === true, "025: カウント2以上で重疲労")
    }
    {
        const s = game() // メインステップ
        const opp = putOnField(s, "p2", VANILLA, 1)
        assert(summon(s, "BS55-025") === null, "025 メイン召喚")
        assert(!opp.isRested, "025: メインステップでは不発")
    }

    console.log("=== 7. BS55-031 召喚時コア / アタック・ブロック時回復 ===")
    {
        const s = game()
        assert(summon(s, "BS55-031") === null, "031 召喚")
        const sp = s.players.p1.field.spirits.find((x) => x.cardId === "BS55-031")!
        assert(sp.cores === 2, `031: ボイドから1個 (cores=${sp.cores})`)
    }
    {
        const s = game()
        s.phase = "attack"
        s.players.p2.trashCards = [VANILLA, VANILLA, VANILLA]
        const sp = putOnField(s, "p1", "BS55-031", 3) // Lv2
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "031 アタック")
        assert(s.players.p2.excludedCards.length === 2, "031: 相手トラッシュ2枚除外")
        assert(!sp.isRested, "031: 回復している")
    }
    {
        const s = game()
        s.phase = "attack"
        s.turnPlayer = "p2"
        s.players.p2.trashCards = [VANILLA, VANILLA]
        const sp = putOnField(s, "p1", "BS55-031", 3)
        const atk = putOnField(s, "p2", VANILLA, 1)
        assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        assert(handleAction(s, "p1", { type: "block", instanceId: sp.instanceId }) === null, "031 ブロック")
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        assert(s.players.p2.excludedCards.length === 2, "031: ブロック時も相手トラッシュ2枚除外")
    }

    console.log("=== 8. BS55-032 オープン回収 / アタック時 ===")
    {
        const s = game()
        s.players.p1.deck = [T_SEIKO, VANILLA, VANILLA, ...Array(17).fill(VANILLA)]
        assert(summon(s, "BS55-032") === null, "032 召喚")
        assert(s.players.p1.hand.includes(T_SEIKO), "032: 醒皇・緑スピリットを手札へ")
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "032: 残りはデッキの下へ")
    }
    {
        const s = game()
        s.phase = "attack"
        addCount(s, "p1", 1)
        s.players.p1.deck = [T_SEIKO, VANILLA, VANILLA, ...Array(17).fill(VANILLA)]
        const sp = putOnField(s, "p1", "BS55-032", 3) // Lv2
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "032 アタック")
        assert(s.players.p1.hand.includes(T_SEIKO), "032: アタック時もオープン回収")
        assert(sp.cores === 4, `032: カウント1以上でボイド1個 (cores=${sp.cores})`)
    }

    console.log("すべてのチェックに合格しました 🎉（part2453）")
} finally {
    for (const c of TEMP) CARD_DB.delete(c.cardId)
}
