// smoke パート1609（封印の数え方部品2つ：AuraCounter ownTegamotoCards・EffectCounter distinctNameSpirits。docs/design/FUUIN_REMAINING_A.md §1・§2）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countEffectCounter } from "../../server/src/logic/EffectModules"
import { countAuraCounter, effectiveBp as sharedEffectiveBp } from "../../shared/rules"
import type { AuraCounter, EffectCounter } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const ACCEL_1 = "BS37-004" // スピノスレッガー（スピリット・【アクセル】持ち）
const ACCEL_2 = "BS37-005" // 壬獣アクセルエッジ（スピリット・【アクセル】持ち）
const DRAG_1 = "BS01-004" // ドラグノ偵察兵（赤・スピリット・「ドラグ」含む）
const DRAG_2 = "BS01-011" // ドラグサウルス（赤・スピリット・「ドラグ」含む）
const DRAG_3 = "BS01-014" // ドラグノ祈祷師（赤・スピリット・「ドラグ」含む）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ACCEL_1).name === "スピノスレッガー" && getCard(ACCEL_1).type === "spirit", "ACCEL_1はスピノスレッガー")
    assert(getCard(ACCEL_2).name === "壬獣アクセルエッジ" && getCard(ACCEL_2).type === "spirit", "ACCEL_2は壬獣アクセルエッジ")
    assert(getCard(DRAG_1).name === "ドラグノ偵察兵" && getCard(DRAG_1).type === "spirit", "DRAG_1はドラグノ偵察兵")
    assert(getCard(DRAG_2).name === "ドラグサウルス" && getCard(DRAG_2).type === "spirit", "DRAG_2はドラグサウルス")
    assert(getCard(DRAG_3).name === "ドラグノ祈祷師" && getCard(DRAG_3).type === "spirit", "DRAG_3はドラグノ祈祷師")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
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

const TEST_AURA_ID = "ZZ-TEST-TEGAMOTO-AURA"
const tegamotoPick = { cardType: "spirit", hasAccel: true } as const
const auraCounter: AuraCounter = { ownTegamotoCards: tegamotoPick }
const effectTegamotoCounter: EffectCounter = { ownTegamotoCards: tegamotoPick }

CARD_DB.set(TEST_AURA_ID, {
    ...getCard(VANILLA),
    cardId: TEST_AURA_ID,
    name: "テスト手元オーラ",
    effects: [
        {
            id: `${TEST_AURA_ID}-e1`,
            kind: "aura",
            levels: [1, 2],
            aura: {
                type: "bp",
                target: "self",
                amountPer: 3000,
                counter: auraCounter,
            },
        },
    ],
})

try {
    const baseBp = getCard(VANILLA).levels[0]!.bp

    console.log("=== 1. AuraCounter ownTegamotoCards: 成立する場面（常時BP+・shared/server一致） ===")
    {
        const s = game("tegamoto-hit")
        const me = put(s, "p1", TEST_AURA_ID, 1)
        // 手元に【アクセル】スピリット2枚＋非アクセル1枚。相手の手元の【アクセル】は数えない
        s.players.p1.tegamoto.push(ACCEL_1, ACCEL_2, VANILLA)
        s.players.p2.tegamoto.push(ACCEL_1)

        const sharedCount = countAuraCounter(s, "p1", auraCounter, me)
        const serverCount = countEffectCounter(s, "p1", "p2", me, effectTegamotoCounter)
        assert(sharedCount === 2, `countAuraCounter は2（実際=${sharedCount}）`)
        assert(serverCount === 2, `countEffectCounter は2（実際=${serverCount}）`)
        assert(sharedCount === serverCount, "共有層とサーバーで同じ値になる")

        const bp = effectiveBp(s, "p1", me)
        assert(bp === baseBp + 6000, `常時auraでBP+6000（期待=${baseBp + 6000}、実際=${bp}）`)

        const view = viewFor(s, { kind: "player", pid: "p1" })
        const viewMe = view.players.p1.field.spirits.find((x) => x.instanceId === me.instanceId)!
        const viewBp = sharedEffectiveBp(view, "p1", viewMe)
        assert(viewBp === bp, `クライアントビューでも同じBP（期待=${bp}、実際=${viewBp}）`)
    }

    console.log("=== 2. AuraCounter ownTegamotoCards: 成立しない場面（条件不一致・相手手元のみ） ===")
    {
        const s = game("tegamoto-miss")
        const me = put(s, "p1", TEST_AURA_ID, 1)
        // 自分の手元は非アクセルのみ、相手の手元にだけアクセル持ち
        s.players.p1.tegamoto.push(VANILLA)
        s.players.p2.tegamoto.push(ACCEL_1, ACCEL_2)

        const sharedCount = countAuraCounter(s, "p1", auraCounter, me)
        const serverCount = countEffectCounter(s, "p1", "p2", me, effectTegamotoCounter)
        assert(sharedCount === 0, `条件不一致なら countAuraCounter は0（実際=${sharedCount}）`)
        assert(serverCount === 0, `条件不一致なら countEffectCounter は0（実際=${serverCount}）`)
        assert(effectiveBp(s, "p1", me) === baseBp, `BPは素のまま（期待=${baseBp}、実際=${effectiveBp(s, "p1", me)}）`)
    }
} finally {
    CARD_DB.delete(TEST_AURA_ID)
}

const distinctCounter: EffectCounter = { distinctNameSpirits: { nameContains: "ドラグ" } }

console.log("=== 3. EffectCounter distinctNameSpirits: 成立する場面（同名重複除外・条件外除外・相手の場の同名は1種類） ===")
{
    const s = game("distinct-hit")
    // 自分の場：ドラグノ偵察兵×2、ドラグサウルス×1、ドラグノ祈祷師×1、ロクケラトプス×1 → 3種類
    put(s, "p1", DRAG_1, 1)
    put(s, "p1", DRAG_1, 1)
    put(s, "p1", DRAG_2, 1)
    put(s, "p1", DRAG_3, 1)
    put(s, "p1", VANILLA, 1)
    // 相手の場の同名は、自分の場と合わせて1種類
    put(s, "p2", DRAG_1, 1)
    put(s, "p2", DRAG_2, 1)

    const n = countEffectCounter(s, "p1", "p2", null, distinctCounter)
    assert(n === 3, `同名重複・条件外を除き、相手の場の同名も1種類で3種類（実際=${n}）`)

    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "draw", count: 1, countCounter: distinctCounter })
    assert(s.players.p1.hand.length === handBefore + 3, `種類数ぶん3枚ドロー（増分=${s.players.p1.hand.length - handBefore}）`)
}

console.log("=== 4. EffectCounter distinctNameSpirits: 相手の場だけ・条件一致なし ===")
{
    const s = game("distinct-miss")
    put(s, "p1", VANILLA, 1)
    put(s, "p2", DRAG_1, 1)
    put(s, "p2", DRAG_2, 1)

    const n = countEffectCounter(s, "p1", "p2", null, distinctCounter)
    assert(n === 2, `相手の場の2種類も数える（実際=${n}）`)

    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "draw", count: 1, countCounter: distinctCounter })
    assert(s.players.p1.hand.length === handBefore + 2, `相手の場の種類数ぶん2枚ドロー（増分=${s.players.p1.hand.length - handBefore}）`)

    const t = game("distinct-none")
    put(t, "p1", VANILLA, 1)
    put(t, "p2", VANILLA, 1)
    const m = countEffectCounter(t, "p1", "p2", null, distinctCounter)
    assert(m === 0, `条件に合うスピリットがどちらの場にもいなければ0（実際=${m}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1609）")
