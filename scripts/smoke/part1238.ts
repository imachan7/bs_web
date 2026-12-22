// smoke パート1238（BS27 u09：mustBlockGrant.kinds・AuraCondition.ownUltimateAtLeast・return.lowestCost・placeLevel self）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { currentLevel } from "../../shared/rules"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const SHIELD = "BS27-007"
const BEAM = "BS27-025"
const RYUTO = "BS27-039"
const ANMO = "BS27-042"
const VAN = "BS01-002" // コスト2・スピリット
const COST4 = "TEST-U09-COST4"
const ULT_TRIG = "TEST-U09-ULT-TRIG"
const ULT_ATK = "TEST-U09-ULT-ATK"
const GUARD_CARD = "BS25-019" // サーベルセセリ（【ガード】持ち）
const DECK_LOW = "TEST-U09-DECK-LOW"

CARD_DB.set(COST4, { ...getCard(VAN), cardId: COST4, name: "コスト4スピリット", cost: 4, effects: [] } as never)
CARD_DB.set(ULT_ATK, {
    ...getCard("SD28-008"),
    cardId: ULT_ATK,
    name: "テスト用U",
    cost: 4,
    effects: [],
    levels: [
        { level: 3, cores: 1, bp: 8000 },
        { level: 4, cores: 3, bp: 12000 },
        { level: 5, cores: 5, bp: 20000 },
    ],
} as never)
CARD_DB.set(ULT_TRIG, {
    ...getCard("SD28-008"),
    cardId: ULT_TRIG,
    name: "テスト用Uトリガー持ち",
    cost: 4,
    effects: [
        {
            id: "TEST-U09-ULT-TRIG-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [3, 4, 5],
            optional: false,
            action: { type: "uTrigger", count: 1, hit: [] },
        },
    ],
    levels: [
        { level: 3, cores: 1, bp: 8000 },
        { level: 4, cores: 3, bp: 12000 },
        { level: 5, cores: 5, bp: 20000 },
    ],
} as never)
CARD_DB.set(DECK_LOW, { ...getCard(VAN), cardId: DECK_LOW, name: "コスト0ヒット用", cost: 0, effects: [] } as never)

assert(
    getCard(SHIELD).name === "獅神将シールドラゴン" &&
        getCard(BEAM).name === "ビームアラシ" &&
        getCard(RYUTO).name === "勇神将オウ・リュート" &&
        getCard(ANMO).name === "アンモドラ",
    "カードの確認",
)

function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const ignore = /.*/

// 1. BS27-007-2 (mustBlockGrant.kinds): アルティメットには【真・激突】を与え、スピリットには与えない
for (const ultAttack of [true, false]) {
    console.log(`=== 007-2：${ultAttack ? "自分のアルティメットに【真・激突】を与える" : "自分のスピリットには与えない"} ===`)
    scenario({
        name: `u09-007-2-${ultAttack}`,
        start: {
            turn: "me",
            phase: "attack",
            me: {
                spirits: [{ card: SHIELD, label: "シールドラゴン", cores: 3 }, { card: VAN, label: "自スピ" }],
                ultimates: [{ card: ULT_ATK, label: "自U" }],
            },
            opp: { ultimates: [{ card: ULT_ATK, label: "相手U" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id(ultAttack ? "自U" : "自スピ") })
            t.closeFlash()
            if (ultAttack) {
                t.actRejected("opp", { type: "takeLife" })
                t.act("opp", { type: "block", instanceId: t.id("相手U") })
                t.closeFlash()
            } else {
                t.act("opp", { type: "takeLife" })
                assert(t.state.players[t.opp].life === 4, "スピリットのアタックはライフで受けられる")
            }
        },
        expect: [],
        ignore,
    })
}

// 2. BS27-039-3 (AuraCondition.ownUltimateAtLeast): 自分のアルティメットがいる間だけ Lv3 相手アルティメットのアタックでライフが減らない
for (const hasUlt of [true, false]) {
    console.log(`=== 039-3：${hasUlt ? "自分のアルティメットがいる間、Lv3相手Uのアタックでライフが減らない" : "自分のアルティメットがいなければライフが減る"} ===`)
    scenario({
        name: `u09-039-3-${hasUlt}`,
        start: {
            turn: "opp",
            phase: "attack",
            me: {
                spirits: [{ card: RYUTO, label: "オウリュート", cores: 3 }],
                ...(hasUlt ? { ultimates: [{ card: ULT_ATK, label: "自U" }] } : {}),
            },
            opp: { ultimates: [{ card: ULT_ATK, label: "相手Lv3U", cores: 1 }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("相手Lv3U") })
            t.closeFlash()
            t.act("me", { type: "takeLife" })
            assert(t.state.players[t.me].life === (hasUlt ? 5 : 4), "ライフ減少の結果")
        },
        expect: [],
        ignore,
    })
}

// 3. BS27-025-1 (return.lowestCost): Uトリガーがガードされたとき最もコストの低い相手のスピリット1体を手札に戻す（相手アルティメットは除外）
for (const withLowSpirit of [true, false]) {
    console.log(`=== 025-1：${withLowSpirit ? "コスト2とコスト4の相手スピリットからコスト2を戻す" : "相手U(コスト4)は無視し相手スピリット(コスト4)を戻す"} ===`)
    scenario({
        name: `u09-025-1-${withLowSpirit}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: {
                spirits: [{ card: BEAM, label: "ビームアラシ" }],
                ultimates: [{ card: ULT_TRIG, label: "自U" }],
            },
            opp: {
                spirits: withLowSpirit
                    ? [{ card: VAN, label: "相手C2" }, { card: COST4, label: "相手C4" }]
                    : [{ card: COST4, label: "相手C4" }],
                ...(!withLowSpirit ? { ultimates: [{ card: ULT_ATK, label: "相手U" }] } : {}),
                deck: [GUARD_CARD, GUARD_CARD],
            },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("自U") })
            answers(t)
            const oppSpirits = t.state.players[t.opp].field.spirits
            if (withLowSpirit) {
                assert(oppSpirits.length === 1 && oppSpirits[0]!.cardId === COST4, "コスト2だけが手札に戻りコスト4が残る")
            } else {
                assert(oppSpirits.length === 0 && t.state.players[t.opp].field.ultimates.length === 1, "スピリットが戻りアルティメットは残る")
            }
        },
        expect: [],
        ignore,
    })
}

// 4. BS27-042-1 (placeLevel self): Uトリガーがガードされたときこのバトルの間そのアルティメットを最高Lvとして扱う
for (const guarded of [true, false]) {
    console.log(`=== 042-1：${guarded ? "ガードされたとき最高Lv(Lv5)になる" : "ヒット時は元のLv3のまま"} ===`)
    scenario({
        name: `u09-042-1-${guarded}`,
        start: {
            turn: "me",
            phase: "attack",
            me: {
                spirits: [{ card: ANMO, label: "アンモドラ" }],
                ultimates: [{ card: ULT_TRIG, label: "自U", cores: 1 }],
            },
            opp: {
                deck: [guarded ? GUARD_CARD : DECK_LOW, guarded ? GUARD_CARD : DECK_LOW],
            },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("自U") })
            const u = t.state.players[t.me].field.ultimates[0]!
            assert(currentLevel(u).level === (guarded ? 5 : 3), "バトル中のLv")
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
            assert(currentLevel(u).level === 3, "バトル終了後はLv3に戻る")
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1238）")
