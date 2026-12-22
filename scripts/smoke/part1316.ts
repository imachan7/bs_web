// smoke パート1316（BS30 u09：赤の残り）
// 004-1/2・054-1/2/3・055-1/2/3・056-1/2/3・066-1/2/3・071-1/2・072-1・073-1
// 055-3 は immunityGrant.whileCombined（合体中ブレイヴが発生源、target:"self" はホスト）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave, detachBraveByEffect } from "../../server/src/logic/brave"
import { countSymbols } from "../../shared/rules"

const VULTURE = "BS30-004" // キングバルチャー
const ANTAK = "BS30-054" // 究極なる女王アンターク（召喚条件：無し）
const ARCTURUS = "BS30-055" // 星盾剣アークトゥルス
const ALDEBARAN = "BS30-056" // 大星斧アルデバラン
const DETECTOR = "BS30-066" // 赤龍の剣刃探知機
const CONTINENT = "BS30-071" // 逆転大陸
const BURNING = "BS30-072" // バーニングソード
const METEOR = "BS30-073" // フレイムミーティア
const SOUL = "BS30-014" // シマリース（スピリットソウル持ちスピリット）
const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, effects: [], ...extra })
    return id
}
// 系統「調査員」のスピリット／アルティメット
const INVESTIGATOR = vanilla("TEST-U09-INV", 3, { family: ["調査員"], levels: [{ level: 1, cores: 1, bp: 4000 }] })
const INVESTIGATOR_ULT = vanilla("TEST-U09-INVULT", 4, {
    type: "ultimate", family: ["調査員"], levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
// 系統「剣使」のアルティメット（072-1 の合体先）
const KENSHI_ULT = vanilla("TEST-U09-KENSHI", 5, {
    type: "ultimate", family: ["剣使"], levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
const KENSHI_SP = vanilla("TEST-U09-KENSHISP", 3, { family: ["剣使"], levels: [{ level: 1, cores: 1, bp: 4000 }] })
// アタック時Uトリガー（ヒット効果なし）を持つアルティメット（056-3 のホスト）
const UTRIG_ULT = vanilla("TEST-U09-UTRIG", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
    effects: [{ id: "TEST-U09-UTRIG-e1", kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: { type: "uTrigger", count: 1, hit: [] } }],
})
const COST7 = vanilla("TEST-U09-COST7", 7) // Uトリガーのガード／ミス札
const BP3000 = vanilla("TEST-U09-BP3000", 3, { levels: [{ level: 1, cores: 1, bp: 3000 }] })
const BP4000 = vanilla("TEST-U09-BP4000", 3, { levels: [{ level: 1, cores: 1, bp: 4000 }] })
const BP15000 = vanilla("TEST-U09-BP15000", 5, { levels: [{ level: 1, cores: 1, bp: 15000 }] })
const BP21000 = vanilla("TEST-U09-BP21000", 6, { levels: [{ level: 1, cores: 1, bp: 21000 }] })
const ULT6000 = vanilla("TEST-U09-ULT6000", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 6000 }], symbol: ["ultimate"], reduction: [],
})
const ULT7000 = vanilla("TEST-U09-ULT7000", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 7000 }], symbol: ["ultimate"], reduction: [],
})
const PLAIN_BRAVE = vanilla("TEST-U09-BRAVE", 2, {
    type: "brave", levels: [{ level: 1, cores: 1, bp: 2000 }], braveLevels: [{ level: 1, cores: 0, bp: 2000 }], symbol: [],
    braveCondition: { kind: ["spirit", "ultimate"], minCost: 1 },
})
const GUARD_CARD = vanilla("TEST-U09-GUARD", 2, { effects: [{ id: "TEST-U09-GUARD-e1", kind: "uTriggerGuard", levels: null }] })
// 071-2 の調査員6種（名前で見る）
const SIX = ["調査員オッザニア", "調査員フリック", "調査員ラーテン", "調査員エウロー", "歌う調査員アーシア", "調査員ノルド"]
    .map((name, i) => vanilla(`TEST-U09-SIX${i}`, 3, { name, family: ["調査員"] }))
// 赤の軽減2つを持つアルティメット／スピリット（055-1 の軽減確認）
const RED_ULT = vanilla("TEST-U09-REDULT", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: ["red", "red"],
})
const RED_SP = vanilla("TEST-U09-REDSP", 6, { levels: [{ level: 1, cores: 1, bp: 6000 }], reduction: ["red", "red"] })

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p2.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some(
        (i) => i.instanceId === inst.instanceId,
    )

// 選択待ちに先頭候補／「はい」で答え続ける
function answerPending(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options) {
            const yes = pc.options.find((o) => /はい|する/.test(o) && !/しない/.test(o))
            act(s, pid, { type: "resolveChoice", option: yes ?? pc.options[0] ?? "" })
        } else if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            act(s, pid, idx === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", cardIndex: idx })
        } else if (pc.candidates && pc.candidates.length > 0) {
            act(s, pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            act(s, pid, { type: "resolveChoice" })
        }
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [VULTURE, "キングバルチャー"], [ANTAK, "究極なる女王アンターク"], [ARCTURUS, "星盾剣アークトゥルス"],
        [ALDEBARAN, "大星斧アルデバラン"], [DETECTOR, "赤龍の剣刃探知機"], [CONTINENT, "逆転大陸"],
        [BURNING, "バーニングソード"], [METEOR, "フレイムミーティア"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id}は${name}`)
    assert(getCard(SOUL).effect.includes("【スピリットソウル："), "シマリースはスピリットソウル持ち")
}

console.log("=== 004-1 動く：召喚時、トラッシュのスピリットソウル持ちスピリットカードすべてを手札へ ===")
{
    const s = game("u09-004-1")
    s.players.p1.trashCards = [SOUL, BASE, ARCTURUS, ANTAK] // ソウル持ちスピリット／通常スピリット／ソウル持ちブレイヴ／アルティメット
    s.players.p1.hand = [VULTURE]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "キングバルチャーを召喚する")
    answerPending(s, "p1")
    assert(s.players.p1.hand.includes(SOUL), "スピリットソウル持ちスピリットカードが手札へ戻る")
    assert(!s.players.p1.hand.includes(BASE), "ソウルを持たないスピリットカードは戻らない")
    assert(!s.players.p1.hand.includes(ARCTURUS), "ブレイヴカードは戻らない")
    assert(!s.players.p1.hand.includes(ANTAK), "アルティメットカードは戻らない")
}

console.log("=== 004-2 動く：Lv2でソウル持ち自分のスピリットすべての赤シンボル+1（スピリット状態のブレイヴ含む・自身はソウル持ちでない） ===")
{
    const build = (seed: string, vultureCores: number) => {
        const s = game(seed)
        put(s, "p1", VULTURE, vultureCores)
        put(s, "p1", SOUL, 1)
        put(s, "p1", BASE, 1)
        put(s, "p1", ARCTURUS, 1) // スピリット状態のソウル持ちブレイヴ
        put(s, "p1", ANTAK, 1)
        return countSymbols(s.players.p1, ["red"])
    }
    const lv1 = build("u09-004-2-lv1", 1)
    const lv2 = build("u09-004-2-lv2", 2)
    assert(lv2 === lv1 + 2, `Lv2で赤シンボルが2つ増える（シマリース＋アークトゥルス。キングバルチャー自身はソウル持ちでない。Lv1 ${lv1} → Lv2 ${lv2}）`)
}

console.log("=== 054-1 動く：召喚条件：無し（フィールドが空でも召喚できる） ===")
{
    const s = game("u09-054-1")
    s.players.p1.hand = [ANTAK]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "条件なしでアンタークを召喚する")
    assert(s.players.p1.field.ultimates.length === 1, "アンタークがフィールドに出る")
}

console.log("=== 054-2 動く：アタック時UトリガーヒットでBP10000以下1体破壊＋自身にコア1個 ===")
{
    const s = game("u09-054-2-hit")
    const antak = put(s, "p1", ANTAK, 1)
    const small = put(s, "p2", BP3000, 1)
    const big = put(s, "p2", BP15000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: antak.instanceId }) === null, "アンタークがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", small), "BP10000以下の相手スピリットが破壊される")
    assert(onField(s, "p2", big), "BP10000を超える相手スピリットは残る")
    assert(antak.cores === 2, `ボイドからコア1個が自身に置かれる（実際 ${antak.cores}）`)
}
console.log("=== 054-2 動かない：ミスでは破壊もコアもない／破壊対象が無くてもコアは置かれる ===")
{
    const s = game("u09-054-2-miss")
    const antak = put(s, "p1", ANTAK, 1)
    const small = put(s, "p2", BP3000, 1)
    s.players.p2.deck = [COST7, ...Array.from({ length: 39 }, () => BASE)]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: antak.instanceId }) === null, "アンタークがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", small), "ミスでは破壊されない")
    assert(antak.cores === 1, "ミスではコアも置かれない")
}
{
    const s = game("u09-054-2-notarget")
    const antak = put(s, "p1", ANTAK, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: antak.instanceId }) === null, "アンタークがアタックする")
    answerPending(s, "p1")
    assert(antak.cores === 2, "破壊対象がいなくてもコアは置かれる")
}

console.log("=== 054-3 動く：Lv5、調査員スピリットのアタックで確認式にUトリガー追加発揮 ===")
{
    const s = game("u09-054-3")
    const antak = put(s, "p1", ANTAK, 3) // Lv5
    const inv = put(s, "p1", INVESTIGATOR, 1)
    const small = put(s, "p2", BP3000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: inv.instanceId }) === null, "調査員スピリットがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", small), "追加UトリガーのヒットでBP10000以下が破壊される")
    assert(antak.cores === 4, `コアがアンターク自身に置かれる（実際 ${antak.cores}）`)
}
console.log("=== 054-3 動かない：Lv4では発揮しない／調査員でないスピリットのアタックでは発揮しない ===")
{
    const s = game("u09-054-3-lv4")
    const antak = put(s, "p1", ANTAK, 2) // Lv4
    const inv = put(s, "p1", INVESTIGATOR, 1)
    const small = put(s, "p2", BP3000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: inv.instanceId }) === null, "調査員スピリットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", small), "Lv4では追加Uトリガーは発揮しない")
    assert(antak.cores === 2, "コアも置かれない")
}
{
    const s = game("u09-054-3-plain")
    const antak = put(s, "p1", ANTAK, 3) // Lv5
    const plain = put(s, "p1", BASE, 1)
    const small = put(s, "p2", BP3000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "調査員でないスピリットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", small), "調査員でないアタックでは発揮しない")
    assert(antak.cores === 3, "コアも置かれない")
}


console.log("=== 054-3 重複しない：アンタークが2体いても追加Uトリガーは1回だけ ===")
{
    const s = game("u09-054-3-two")
    const a1 = put(s, "p1", ANTAK, 3)
    const a2 = put(s, "p1", ANTAK, 3)
    const inv = put(s, "p1", INVESTIGATOR, 1)
    put(s, "p2", BP3000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: inv.instanceId }) === null, "調査員スピリットがアタックする")
    answerPending(s, "p1")
    assert(a1.cores + a2.cores === 7, `コアが置かれるのは1体だけ（合計 ${a1.cores + a2.cores}）`)
    assert(s.players.p2.trashCards.filter((c) => c === BASE).length === 1, "Uトリガーで置かれる札は1枚だけ")
}

console.log("=== 055-1 動く：スピリットソウル：赤（アルティメット召喚時だけ赤シンボル1つとして扱う） ===")
{
    const s = game("u09-055-1")
    assert(effectiveCost(s, "p1", getCard(RED_ULT)) === 6, "アークトゥルスがいなければ軽減なし")
    put(s, "p1", ARCTURUS, 1)
    assert(effectiveCost(s, "p1", getCard(RED_ULT)) === 5, "アルティメットの召喚では赤シンボル1つぶん軽減する")
    assert(effectiveCost(s, "p1", getCard(RED_SP)) === 6, "スピリットの召喚では軽減しない")
}

console.log("=== 055-2 合体条件：コスト3以上のスピリット/アルティメット ===")
{
    const s = game("u09-055-2-sp")
    const host = put(s, "p1", BP3000, 1) // コスト3スピリット
    s.players.p1.hand = [ARCTURUS]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト3スピリットにダイレクトブレイヴできる")
}
{
    const s = game("u09-055-2-low")
    const host = put(s, "p1", INVESTIGATOR_ULT, 1) // コスト4アルティメット
    s.players.p1.hand = [ARCTURUS]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト3以上のアルティメットにも合体できる")
    const s2 = game("u09-055-2-ng")
    const low = put(s2, "p1", BASE, 1) // コスト1スピリット
    s2.players.p1.hand = [ARCTURUS]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: low.instanceId }) !== null,
        "コスト2以下のスピリットには合体できない")
}

console.log("=== 055-3 動く：合体中のホストは相手の効果で手札/デッキに戻らない ===")
{
    const build = (seed: string) => {
        const s = game(seed)
        const host = put(s, "p1", BP3000, 1)
        attachBrave(s, "p1", host, createInstance(ARCTURUS, s.turn, 0))
        return { s, host }
    }
    const hand = build("u09-055-3-hand")
    resolveAction(hand.s, "p2", null, { type: "return", to: "hand", count: 1, filter: { minBp: 3000 } })
    assert(onField(hand.s, "p1", hand.host), "合体中のホストは相手の効果で手札に戻らない")
    assert(hand.s.players.p1.field.combinedBraves.some((b) => b.cardId === ARCTURUS), "アークトゥルスは合体したまま")
    const deck = build("u09-055-3-deck")
    resolveAction(deck.s, "p2", null, { type: "return", to: "deckTop", count: 1, filter: { minBp: 3000 } })
    assert(onField(deck.s, "p1", deck.host), "合体中のホストは相手の効果でデッキに戻らない")
}
console.log("=== 055-3 動かない：自分の効果では戻る／合体が解けたら相手の効果でも戻る ===")
{
    const s = game("u09-055-3-own")
    const host = put(s, "p1", BP3000, 1)
    attachBrave(s, "p1", host, createInstance(ARCTURUS, s.turn, 0))
    resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1, side: "own", filter: { minBp: 3000 } })
    assert(!onField(s, "p1", host), "合体中でも自分の効果では手札に戻る")
}
{
    const s = game("u09-055-3-separated")
    const host = put(s, "p1", BP3000, 1)
    const brave = createInstance(ARCTURUS, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    detachBraveByEffect(s, "p1", host, brave)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { minBp: 3000 } })
    assert(!onField(s, "p1", host), "合体が解けたら相手の効果で手札に戻る")
}

console.log("=== 056-1 動く：ブレイヴ召喚時、相手の合体スピリットのブレイヴ1つ破壊（合体アルティメットは対象外） ===")
{
    const s = game("u09-056-1")
    const hostSp = put(s, "p2", BP4000, 1)
    const braveSp = createInstance(PLAIN_BRAVE, s.turn, 0)
    attachBrave(s, "p2", hostSp, braveSp)
    const hostUlt = put(s, "p2", ULT6000, 1)
    const braveUlt = createInstance(PLAIN_BRAVE, s.turn, 0)
    attachBrave(s, "p2", hostUlt, braveUlt)
    s.players.p1.hand = [ALDEBARAN]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "アルデバランをスピリット状態で召喚する")
    answerPending(s, "p1")
    assert(s.players.p2.trashCards.includes(PLAIN_BRAVE), "合体スピリットのブレイヴが破壊される")
    assert(s.players.p2.field.combinedBraves.some((b) => b.instanceId === braveUlt.instanceId),
        "合体アルティメットのブレイヴは残る")
}

console.log("=== 056-2 合体条件：コスト4以上のアルティメットのみ ===")
{
    const s = game("u09-056-2-ok")
    const host = put(s, "p1", INVESTIGATOR_ULT, 1) // コスト4アルティメット
    s.players.p1.hand = [ALDEBARAN]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト4アルティメットに合体できる")
    const s2 = game("u09-056-2-sp")
    const sp = put(s2, "p1", BP15000, 1) // コスト5スピリット
    s2.players.p1.hand = [ALDEBARAN]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: sp.instanceId }) !== null,
        "スピリットには合体できない")
}

console.log("=== 056-3 動く：合体アタック時、ホストのUトリガーがガードされたらBP20000以下1体破壊 ===")
{
    const s = game("u09-056-3-guard")
    const host = put(s, "p1", UTRIG_ULT, 1)
    attachBrave(s, "p1", host, createInstance(ALDEBARAN, s.turn, 0))
    const mid = put(s, "p2", BP15000, 1)
    const huge = put(s, "p2", BP21000, 1)
    s.players.p2.deck = [GUARD_CARD, ...Array.from({ length: 39 }, () => BASE)] // ガード札＝ガード判定
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", mid), "ガードでBP20000以下の相手スピリットが破壊される")
    assert(onField(s, "p2", huge), "BP20000を超える相手は残る")
}
console.log("=== 056-3 動かない：ヒット／ミスでは破壊しない ===")
{
    const s = game("u09-056-3-miss")
    const host = put(s, "p1", UTRIG_ULT, 1)
    attachBrave(s, "p1", host, createInstance(ALDEBARAN, s.turn, 0))
    const mid = put(s, "p2", BP15000, 1)
    s.players.p2.deck = [COST7, ...Array.from({ length: 39 }, () => BASE)] // コスト7≧ホスト4＝ミス（ガードではない）
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", mid), "ミスでは破壊しない")
}
{
    const s = game("u09-056-3-hit")
    const host = put(s, "p1", UTRIG_ULT, 1)
    attachBrave(s, "p1", host, createInstance(ALDEBARAN, s.turn, 0))
    const mid = put(s, "p2", BP15000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", mid), "ヒットでは破壊しない")
}

console.log("=== 066-1 動く：ドローステップ+1枚、ドロー後手札1枚破棄（2つで3枚引いて2枚破棄） ===")
{
    const s = createGame("u09-066-1", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    put(s, "p1", DETECTOR, 0)
    const deckBefore = s.players.p1.deck.length
    runTurnStart(s)
    assert(s.players.p1.deck.length === deckBefore - 1, "効果でもう1枚引く（巻き戻し1枚を差し引いてデッキ-1）")
    assert(s.players.p1.trashCards.length === 1, "ドロー後に手札1枚を破棄する")
}
{
    const s = createGame("u09-066-1-two", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    put(s, "p1", DETECTOR, 0)
    put(s, "p1", DETECTOR, 0)
    const deckBefore = s.players.p1.deck.length
    runTurnStart(s)
    assert(s.players.p1.deck.length === deckBefore - 2, "2つあれば3枚引く（デッキ-2）")
    assert(s.players.p1.trashCards.length === 2, "2枚破棄する")
}

console.log("=== 066-3 動く：Lv2フラッシュ、自身疲労で2枚オープン→剣刃の赤ブレイヴを手札へ、残りはデッキの下 ===")
{
    const s = game("u09-066-3")
    const detector = put(s, "p1", DETECTOR, 1) // Lv2
    const attacker = put(s, "p1", BASE, 1)
    s.players.p1.deck = [ARCTURUS, BASE, ...Array.from({ length: 38 }, () => BASE)]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-066-e3" }) === null,
        "フラッシュ効果を起動する")
    answerPending(s, "p1")
    assert(s.players.p1.hand.includes(ARCTURUS), "剣刃の赤ブレイヴが手札へ")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === BASE, "残りはデッキの下へ")
    assert(detector.isRested === true, "自身が疲労する")
}
console.log("=== 066-3 動かない：Lv1では起動できない ===")
{
    const s = game("u09-066-3-lv1")
    const detector = put(s, "p1", DETECTOR, 0) // Lv1
    const attacker = put(s, "p1", BASE, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-066-e3" }) !== null,
        "Lv1では起動できない")
}


console.log("=== 066-3 動く：相手のアタックステップでも起動できる（お互いのアタックステップ） ===")
{
    const s = game("u09-066-3-opp")
    const detector = put(s, "p1", DETECTOR, 1)
    const attacker = put(s, "p2", BASE, 1)
    s.players.p1.deck = [ARCTURUS, BASE, ...Array.from({ length: 38 }, () => BASE)]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-066-e3" }) === null,
        "防御側のフラッシュで起動できる")
    answerPending(s, "p1")
    assert(s.players.p1.hand.includes(ARCTURUS), "剣刃の赤ブレイヴが手札へ")
}

console.log("=== 071-1 動く：コアステップ、ボイドからコア1個を調査員スピリットに（同名共通でターン1回） ===")
{
    const s = createGame("u09-071-1", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    put(s, "p1", CONTINENT, 0)
    const inv = put(s, "p1", INVESTIGATOR, 1)
    runTurnStart(s)
    assert(inv.cores === 2, `調査員スピリットにコア1個が置かれる（実際 ${inv.cores}）`)
}
{
    const s = createGame("u09-071-1-two", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    put(s, "p1", CONTINENT, 0)
    put(s, "p1", CONTINENT, 0)
    const inv = put(s, "p1", INVESTIGATOR, 1)
    runTurnStart(s)
    answerPending(s, "p1")
    assert(inv.cores === 2, `2つあってもターンに1回だけ（実際 ${inv.cores}）`)
}

console.log("=== 066-3 動く：相手のアタックステップでも起動できる（お互いのアタックステップ） ===")
{
    const s = game("u09-066-3-opp")
    const detector = put(s, "p1", DETECTOR, 1)
    const attacker = put(s, "p2", BASE, 1)
    s.players.p1.deck = [ARCTURUS, BASE, ...Array.from({ length: 38 }, () => BASE)]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-066-e3" }) === null,
        "防御側のフラッシュで起動できる")
    answerPending(s, "p1")
    assert(s.players.p1.hand.includes(ARCTURUS), "剣刃の赤ブレイヴが手札へ")
}

console.log("=== 071-1 動かない：調査員スピリットがいなければ置かれない ===")
{
    const s = createGame("u09-071-1-none", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    const continent = put(s, "p1", CONTINENT, 0)
    const plain = put(s, "p1", BASE, 1)
    runTurnStart(s)
    assert(plain.cores === 1 && continent.cores === 0, "調査員でないスピリットにもネクサス自身にも置かれない")
}

console.log("=== 071-2 動く：Lv2、調査員6種がそろう間、自分のスピリットすべてBP+10000 ===")
{
    const s = game("u09-071-2")
    put(s, "p1", CONTINENT, 1) // Lv2
    for (const id of SIX) put(s, "p1", id, 1)
    const plain = put(s, "p1", BASE, 1)
    const enemy = put(s, "p2", BASE, 1)
    assert(effectiveBp(s, "p1", plain) === 11000, `自分のスピリットはBP+10000（実際 ${effectiveBp(s, "p1", plain)}）`)
    assert(effectiveBp(s, "p2", enemy) === 1000, "相手のスピリットは変わらない")
}
console.log("=== 071-2 動かない：5種では増えない ===")
{
    const s = game("u09-071-2-five")
    put(s, "p1", CONTINENT, 1)
    for (const id of SIX.slice(0, 5)) put(s, "p1", id, 1)
    const plain = put(s, "p1", BASE, 1)
    assert(effectiveBp(s, "p1", plain) === 1000, "6種そろわなければBPは増えない")
}

console.log("=== 072-1 動く：フラッシュ、手札のブレイヴを剣使アルティメットに直接合体召喚して回復 ===")
{
    const s = game("u09-072-1")
    const host = put(s, "p1", KENSHI_ULT, 1)
    host.isRested = true
    s.players.p1.hand = [BURNING, ARCTURUS]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "バーニングソードを使う")
    answerPending(s, "p1")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === ARCTURUS), "ブレイヴが剣使アルティメットに合体する")
    assert((host.isRested as boolean) === false, "合体したアルティメットが回復する")
    assert(s.players.p1.trashCards.includes(BURNING), "バーニングソードはトラッシュへ")
}

console.log("=== 072-1 動く：回復状態の剣使アルティメットにも使える ===")
{
    const s = game("u09-072-1-recovered")
    const host = put(s, "p1", KENSHI_ULT, 1)
    s.players.p1.hand = [BURNING, ARCTURUS]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "回復状態でもバーニングソードを使える")
    answerPending(s, "p1")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === ARCTURUS), "ブレイヴが合体する")
    assert(host.isRested === false, "ホストは回復状態のまま")
}

console.log("=== 072-1 動かない：手札にブレイヴが無い／剣使アルティメットがいないと使えない ===")
{
    const s = game("u09-072-1-nobrave")
    put(s, "p1", KENSHI_ULT, 1)
    s.players.p1.hand = [BURNING]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "ブレイヴが無ければ使えない")
    const s2 = game("u09-072-1-noult")
    s2.players.p1.hand = [BURNING, ARCTURUS]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "アルティメットがいなければ使えない")
    const s3 = game("u09-072-1-non-kenshi-ult")
    put(s3, "p1", ULT6000, 1)
    s3.players.p1.hand = [BURNING, ARCTURUS]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "剣使でないアルティメットだけでは使えない")
    const s4 = game("u09-072-1-kenshi-spirit")
    put(s4, "p1", KENSHI_SP, 1)
    put(s4, "p1", ULT6000, 1)
    s4.players.p1.hand = [BURNING, ARCTURUS]
    assert(act(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "剣使スピリットと剣使でないアルティメットでは使えない")
}

console.log("=== 073-1 動く：二択（BP3000以下スピリットすべて／BP6000以下アルティメットすべて） ===")
{
    const s = game("u09-073-1-sp")
    s.interactiveTargets = true
    const small = put(s, "p2", BP3000, 1)
    const mid = put(s, "p2", BP4000, 1)
    s.players.p1.hand = [METEOR]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フレイムミーティアを使う")
    const opts = s.pendingChoice?.options ?? []
    assert(opts.length === 2, "選択肢は常に両方出る")
    act(s, "p1", { type: "resolveChoice", option: opts.find((o) => o.includes("スピリット")) ?? opts[0] ?? "" })
    answerPending(s, "p1")
    assert(!onField(s, "p2", small), "BP3000以下の相手スピリットが破壊される")
    assert(onField(s, "p2", mid), "BP3000を超える相手スピリットは残る")
}
{
    const s = game("u09-073-1-ult")
    s.interactiveTargets = true
    const u6 = put(s, "p2", ULT6000, 1)
    const u7 = put(s, "p2", ULT7000, 1)
    const small = put(s, "p2", BP3000, 1)
    s.players.p1.hand = [METEOR]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フレイムミーティアを使う")
    const opts = s.pendingChoice?.options ?? []
    act(s, "p1", { type: "resolveChoice", option: opts.find((o) => o.includes("アルティメット")) ?? opts[0] ?? "" })
    answerPending(s, "p1")
    assert(!onField(s, "p2", u6), "BP6000以下の相手アルティメットが破壊される")
    assert(onField(s, "p2", u7), "BP6000を超える相手アルティメットは残る")
    assert(onField(s, "p2", small), "スピリット側は破壊されない")
}
console.log("=== 073-1 対象なし：「すべて」破壊は対象を取らない部分として使用できる ===")
{
    const s = game("u09-073-1-none")
    s.interactiveTargets = true
    const mid = put(s, "p2", BP4000, 1)
    const u7 = put(s, "p2", ULT7000, 1)
    s.players.p1.hand = [METEOR]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "対象が無くても使用できる")
    answerPending(s, "p1")
    assert(onField(s, "p2", mid) && onField(s, "p2", u7), "何も破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1316）")
