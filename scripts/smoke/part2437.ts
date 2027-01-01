// smoke パート2437（転醒編 u11：BS53-XX02 三災獣・海災ディザイアタン／BS53-XX03 三災獣・空災デスト・ジーズ。issue #2633）
import {
    act,
    assert,
    createGame,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveCost } from "../../shared/cost"
import type { CardData, Color } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const XX02 = "BS53-XX02"
const XX03 = "BS53-XX03"
const FLASH_MAGIC = "BS01-127" // キラーテレスコープ（紫・コスト4・フラッシュ）
const ACCEL = "BS37-004" // スピノスレッガー（赤・コスト4・フラッシュ【アクセル】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(XX02).name === "三災獣・海災ディザイアタン" && getCard(XX02).cost === 12, "XX02は三災獣・海災ディザイアタン・コスト12")
    assert(getCard(XX03).name === "三災獣・空災デスト・ジーズ" && getCard(XX03).cost === 12, "XX03は三災獣・空災デスト・ジーズ・コスト12")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(FLASH_MAGIC).type === "magic", "VANILLA／FLASH_MAGIC")
    assert(getCard(ACCEL).name === "スピノスレッガー" && getCard(ACCEL).effects.some((e) => e.kind === "handActivated"), "ACCELは【アクセル】持ち")
}

// テスト用カード登録
function regCard(card: Partial<CardData> & { cardId: string; name: string; type: CardData["type"]; colors: Color[] }): string {
    const base = {
        cardId: card.cardId, name: card.name, type: card.type, colors: card.colors,
        cost: card.cost ?? 3, reduction: card.reduction ?? [], family: card.family ?? [],
        levels: card.levels ?? (card.type === "ultimate" ? [{ level: 3, cores: 1, bp: 20000 }] : card.type === "nexus" ? [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }] : [{ level: 1, cores: 1, bp: 4000 }, { level: 2, cores: 3, bp: 8000 }]),
        symbol: card.symbol ?? [card.colors[0]], flash: false, rarity: "C", limited: false,
        effect: "", effects: card.effects ?? [],
    } as CardData
    CARD_DB.set(card.cardId, base)
    return card.cardId
}
// アルティメット自身の「相手の効果を受けない」
const ULT_IMMUNE = regCard({
    cardId: "TEST-P2437-ULTIMM", name: "テスト耐性アルティメット", type: "ultimate", colors: ["blue"], cost: 6,
    effects: [{ id: "TEST-P2437-ULTIMM-e1", kind: "constraint", levels: [3], constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"] } }] as CardData["effects"],
})
// アルティメット自身の「コアは1個より少なくならない」
const ULT_FLOOR = regCard({
    cardId: "TEST-P2437-ULTFLR", name: "テスト床アルティメット", type: "ultimate", colors: ["blue"], cost: 6,
    effects: [{ id: "TEST-P2437-ULTFLR-e1", kind: "constraint", levels: [3], constraint: { type: "coresProtected", by: "opponent", causes: ["effect"], leaveAtLeast: 1 } }] as CardData["effects"],
})
// ネクサス（創界神ネクサス等ほかの種類）が自分のスピリットすべてへ「相手の効果を受けない」を付与
const NEXUS_IMMUNE_GRANT = regCard({
    cardId: "TEST-P2437-NEXIMM", name: "テスト耐性付与ネクサス", type: "nexus", colors: ["white"], cost: 3,
    effects: [{ id: "TEST-P2437-NEXIMM-e1", kind: "constraintGrant", levels: [1, 2], target: "ownAll", constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"] } }] as CardData["effects"],
})
// アルティメットが自分のスピリットすべてへ「相手の効果を受けない」を付与
const ULT_IMMUNE_GRANT = regCard({
    cardId: "TEST-P2437-ULTGRANT", name: "テスト耐性付与アルティメット", type: "ultimate", colors: ["blue"], cost: 6,
    effects: [{ id: "TEST-P2437-ULTGRANT-e1", kind: "constraintGrant", levels: [3], target: "ownAll", constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"] } }] as CardData["effects"],
})
const ARMOR = regCard({
    cardId: "TEST-P2437-ARMOR", name: "テスト装甲", type: "spirit", colors: ["yellow"], cost: 5,
    effects: [{ id: "TEST-P2437-ARMOR-e1", kind: "keyword", keyword: "armor", levels: [1, 2], colors: ["yellow"] }] as CardData["effects"],
})
const SUPER_ARMOR = regCard({
    cardId: "TEST-P2437-SARMOR", name: "テスト超装甲", type: "spirit", colors: ["yellow"], cost: 5,
    effects: [{ id: "TEST-P2437-SARMOR-e1", kind: "keyword", keyword: "superArmor", levels: [1, 2], colors: ["yellow"] }] as CardData["effects"],
})
const IMMUNE = regCard({
    cardId: "TEST-P2437-IMM", name: "テスト耐性スピリット", type: "spirit", colors: ["white"], cost: 5,
    effects: [{ id: "TEST-P2437-IMM-e1", kind: "constraint", levels: [1, 2], constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"] } }] as CardData["effects"],
})
const HAND_IMMUNE = regCard({
    cardId: "TEST-P2437-HIMM", name: "テスト手札耐性", type: "spirit", colors: ["white"], cost: 3,
    effects: [{ id: "TEST-P2437-HIMM-e1", kind: "globalConstraint", levels: [1, 2], constraint: { type: "handImmuneForPid", includeNexus: true } }] as CardData["effects"],
})
const TEGAMOTO_IMMUNE = regCard({
    cardId: "TEST-P2437-TIMM", name: "テスト手元耐性", type: "spirit", colors: ["white"], cost: 3,
    effects: [{ id: "TEST-P2437-TIMM-e1", kind: "globalConstraint", levels: [1, 2], constraint: { type: "tegamotoImmuneForPid", scope: "all", uncountableByOpponent: false } }] as CardData["effects"],
})
const VANISH_SAVE = regCard({
    cardId: "TEST-P2437-VSAVE", name: "テスト残る", type: "spirit", colors: ["white"], cost: 3,
    effects: [{ id: "TEST-P2437-VSAVE-e1", kind: "vanishSaveByPay", levels: [1, 2], filter: { kinds: ["ultimate"] } }] as CardData["effects"],
})
const KIGEN8 = regCard({ cardId: "TEST-P2437-K8", name: "テスト起幻8", type: "spirit", colors: ["red"], cost: 8, family: ["起幻"] })
const KIGEN7 = regCard({ cardId: "TEST-P2437-K7", name: "テスト起幻7", type: "spirit", colors: ["red"], cost: 7, family: ["起幻"] })
const NONKIGEN8 = regCard({ cardId: "TEST-P2437-N8", name: "テスト非起幻8", type: "spirit", colors: ["red"], cost: 8 })
const COST_UP = regCard({
    cardId: "TEST-P2437-CUP", name: "テストコスト+1", type: "spirit", colors: ["white"], cost: 3,
    effects: [{ id: "TEST-P2437-CUP-e1", kind: "costDelta", levels: [1, 2], amount: 1, target: "ownAll" }] as CardData["effects"],
})
const COST_DOWN = regCard({
    cardId: "TEST-P2437-CDN", name: "テストコスト-1", type: "spirit", colors: ["white"], cost: 3,
    effects: [{ id: "TEST-P2437-CDN-e1", kind: "costDelta", levels: [1, 2], amount: -1, target: "ownAll" }] as CardData["effects"],
})

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 30
        p.life = 5
        p.hand = []
        p.tegamoto = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.count = 0
    }
    return s
}
function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers].some((i) => i.cardId === cardId)
}
function answerAll(s: GameState): void {
    for (let i = 0; i < 60 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = pc.options?.find((o) => o.includes("発動する") || o.includes("はい")) ?? pc.options?.[0]
            act(s, pc.pid, { type: "resolveChoice", option: opt! })
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

console.log("=== 1. XX02-1／XX03-1：カウント1につきコスト-2 ===")
{
    const s = game("cost")
    s.players.p1.count = 0
    assert(effectiveCost(s, "p1", getCard(XX02)) === 12 && effectiveCost(s, "p1", getCard(XX03)) === 12, "カウント0でコスト12")
    s.players.p1.count = 3
    assert(effectiveCost(s, "p1", getCard(XX02)) === 6 && effectiveCost(s, "p1", getCard(XX03)) === 6, "カウント3でコスト6")
    s.players.p1.count = 6
    assert(effectiveCost(s, "p1", getCard(XX02)) === 0 && effectiveCost(s, "p1", getCard(XX03)) === 0, "カウント6でコスト0")
}

console.log("=== 2. XX02-2：カウント×2個を複数体から振り分けてトラッシュへ（F53B-11） ===")
{
    // カウント2＝4個。相手2体（3コア・2コア）から合計4個を取る（非対話は自動配分）
    const s = game("xx02a")
    s.players.p1.count = 2
    const a = putOnField(s, "p2", VANILLA, 3)
    const b = putOnField(s, "p2", VANILLA, 2)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    const left = (onField(s, "p2", VANILLA) ? [a, b].filter((i) => s.players.p2.field.spirits.includes(i)).reduce((n, i) => n + i.cores, 0) : 0)
    assert(left === 1, `XX02-2: 合計5コアから4個を取って残り1個（実際 ${left}）`)
    assert(s.players.p2.trashCores === 4, `XX02-2: 取った4個は相手のトラッシュへ（実際 ${s.players.p2.trashCores}）`)
}
{
    // カウント0：何も起きず、空の選択も出ない
    const s = game("xx02z", true)
    s.players.p1.count = 0
    const a = putOnField(s, "p2", VANILLA, 2)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    assert(!s.pendingChoice, "XX02-2: カウント0で選択が出ない")
    assert(a.cores === 2 && s.players.p2.trashCores === 0, "XX02-2: カウント0ではコアを取らない")
}
{
    // 対話あり：配分を全部決めてから同時に置く（途中で相手のコアが減らない）
    const s = game("xx02i", true)
    s.players.p1.count = 1 // 2個
    const a = putOnField(s, "p2", VANILLA, 3)
    const b = putOnField(s, "p2", VANILLA, 3)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    // 1つ目を選んだ時点ではまだ動いていない
    let steps = 0
    while (s.pendingChoice && steps < 10) {
        const pc = s.pendingChoice
        if (steps === 0) {
            assert(a.cores === 3 && b.cores === 3, "XX02-2: 選択の途中ではコアはまだ動かない")
        }
        if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "card") act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        steps++
        if (s.pendingChoice && steps === 1) {
            assert(a.cores + b.cores === 6, "XX02-2: 1個目を決めただけではまだ同時に置かれていない")
        }
    }
    assert(a.cores + b.cores === 4 && s.players.p2.trashCores === 2, "XX02-2: 全部決めてから2個同時にトラッシュへ")
}

console.log("=== 3. XX02-2：アルティメットの耐性・床は貫き、ほかの種類の耐性は貫かない（Q8445・Q8446） ===")
{
    // Q8445：アルティメット自身の「効果を受けない」を貫いて消滅させる
    const s = game("q8445a")
    s.players.p1.count = 1 // 2個
    const ult = putOnField(s, "p2", ULT_IMMUNE, 2)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    assert(!s.players.p2.field.ultimates.includes(ult), "Q8445: 耐性アルティメットのコアを全部取って消滅させる")
    assert(s.players.p2.trashCores === 2, "Q8445: 2個ともトラッシュへ")
}
{
    // Q8445：アルティメット自身の「1個より少なくならない」を貫く
    const s = game("q8445b")
    s.players.p1.count = 1
    const ult = putOnField(s, "p2", ULT_FLOOR, 2)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    assert(!s.players.p2.field.ultimates.includes(ult), "Q8445: 床アルティメットも最後の1個まで取って消滅させる")
}
{
    // アルティメットが付与した耐性も貫く（発生源がアルティメット）
    const s = game("q8445c")
    s.players.p1.count = 1
    putOnField(s, "p2", ULT_IMMUNE_GRANT, 5)
    const a = putOnField(s, "p2", VANILLA, 2)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    assert(!s.players.p2.field.spirits.includes(a), "XX02-2: アルティメット付与の耐性を持つスピリットからも取れる")
}
{
    // Q8446：ネクサスが付与した耐性は貫かない（対象にもできない）
    const s = game("q8446", true)
    s.players.p1.count = 1
    putOnField(s, "p2", NEXUS_IMMUNE_GRANT, 0)
    const a = putOnField(s, "p2", VANILLA, 2)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    assert(!s.pendingChoice, "Q8446: ネクサス付与の耐性だけなら選択自体が出ない")
    assert(a.cores === 2 && s.players.p2.trashCores === 0, "Q8446: ネクサス付与の耐性は貫かない")
}

{
    // Q8445後半：「フィールドに残る」効果は止めない（消滅するはずの耐性アルティメットが残れる）
    const s = game("q8445remain")
    s.players.p1.count = 1
    putOnField(s, "p2", VANISH_SAVE, 1)
    const ult = putOnField(s, "p2", ULT_IMMUNE, 2)
    const me = putOnField(s, "p1", XX02, 1)
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    assert(s.players.p2.field.ultimates.includes(ult) && ult.cores >= 1, "Q8445: 「フィールドに残る」で残れる")
}

console.log("=== 4. XX02-3：Lv3・起幻コスト8以上がアタック中、相手はマジック／【アクセル】を使えない（Q8447） ===")
function attackScene(seed: string, xx02Cores: number, attackerCard: string, extra?: (s: GameState) => void): GameState {
    const s = game(seed)
    putOnField(s, "p1", XX02, xx02Cores)
    const attacker = putOnField(s, "p1", attackerCard, 1)
    extra?.(s)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, `${seed}: アタックステップへ`)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, `${seed}: アタック宣言`)
    return s
}
{
    const s = attackScene("xx02lock", 6, KIGEN8, (st) => {
        st.players.p2.hand = [FLASH_MAGIC, ACCEL]
        st.players.p2.tegamoto = [FLASH_MAGIC]
    })
    const accelEid = getCard(ACCEL).effects.find((e) => e.kind === "handActivated")!.id
    const errMagic = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errMagic !== null, `XX02-3: 手札のマジックは使えない（実際: ${String(errMagic)}）`)
    const errAccel = handleAction(s, "p2", { type: "useHandAbility", handIndex: 1, effectId: accelEid })
    assert(errAccel !== null, `XX02-3: 手札の【アクセル】は使えない（実際: ${String(errAccel)}）`)
    const errTegamoto = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true, timing: "flash" })
    assert(errTegamoto !== null, `XX02-3: 手元のマジックも使えない（実際: ${String(errTegamoto)}）`)
}
{
    // Lv2では止めない／起幻コスト7・非起幻コスト8のアタックでは止めない
    for (const [seed, cores, attacker] of [["xx02lv2", 2, KIGEN8], ["xx02k7", 6, KIGEN7], ["xx02n8", 6, NONKIGEN8]] as const) {
        const s = attackScene(seed, cores, attacker, (st) => {
            st.players.p2.hand = [FLASH_MAGIC]
        })
        const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(err === null, `${seed}: 止めない場面ではマジックを使える（実際: ${String(err)}）`)
    }
}
{
    // Q8447：手札が「相手の効果を受けない」とき、手札からは使える（手元は別）
    const s = attackScene("q8447hand", 6, KIGEN8, (st) => {
        putOnField(st, "p2", HAND_IMMUNE, 1)
        st.players.p2.hand = [FLASH_MAGIC, ACCEL]
        st.players.p2.tegamoto = [FLASH_MAGIC]
    })
    const errTegamoto = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true, timing: "flash" })
    assert(errTegamoto !== null, "Q8447: 手札耐性だけでは手元からは使えない")
    const errMagic = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errMagic === null, `Q8447: 手札耐性があれば手札のマジックを使える（実際: ${String(errMagic)}）`)
}
{
    // Q8447：手元が「相手の効果を受けない」とき、手元からは使える（手札は別）
    const s = attackScene("q8447tega", 6, KIGEN8, (st) => {
        putOnField(st, "p2", TEGAMOTO_IMMUNE, 1)
        st.players.p2.hand = [FLASH_MAGIC]
        st.players.p2.tegamoto = [FLASH_MAGIC]
    })
    const errMagic = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errMagic !== null, "Q8447: 手元耐性だけでは手札からは使えない")
    const errTegamoto = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true, timing: "flash" })
    assert(errTegamoto === null, `Q8447: 手元耐性があれば手元のマジックを使える（実際: ${String(errTegamoto)}）`)
}

console.log("=== 5. XX03-2：カウント数ぶんデッキの下へ。装甲名の耐性は貫き、それ以外は防がれる ===")
{
    const s = game("xx03a")
    s.players.p1.count = 2
    const a = putOnField(s, "p2", VANILLA, 1)
    const b = putOnField(s, "p2", VANILLA, 1)
    const c = putOnField(s, "p2", VANILLA, 1)
    const me = putOnField(s, "p1", XX03, 1)
    const deckBefore = s.players.p2.deck.length
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    assert(s.players.p2.field.spirits.length === 1, "XX03-2: カウント2で2体をデッキの下へ")
    assert(s.players.p2.deck.length === deckBefore + 2, "XX03-2: 戻した2枚がデッキに増える")
    void a; void b; void c
}
{
    // カウント0：何も起きず空の選択も出ない
    const s = game("xx03z", true)
    s.players.p1.count = 0
    putOnField(s, "p2", VANILLA, 1)
    const me = putOnField(s, "p1", XX03, 1)
    fireTrigger(s, "p1", me, "onSummon")
    assert(!s.pendingChoice, "XX03-2: カウント0で選択が出ない")
    assert(onField(s, "p2", VANILLA), "XX03-2: カウント0では戻さない")
}
{
    // 【装甲：黄】【超装甲：黄】は貫く（XX03は黄を含む）
    for (const [seed, card] of [["xx03armor", ARMOR], ["xx03sarmor", SUPER_ARMOR]] as const) {
        const s = game(seed)
        s.players.p1.count = 1
        putOnField(s, "p2", card, 1)
        const me = putOnField(s, "p1", XX03, 1)
        fireTrigger(s, "p1", me, "onSummon")
        answerAll(s)
        assert(!onField(s, "p2", card), `${seed}: 装甲名の耐性を貫いてデッキの下へ`)
    }
}
{
    // 装甲以外の「効果を受けない」には防がれる
    const s = game("xx03imm", true)
    s.players.p1.count = 1
    const a = putOnField(s, "p2", IMMUNE, 1)
    const me = putOnField(s, "p1", XX03, 1)
    fireTrigger(s, "p1", me, "onSummon")
    assert(!s.pendingChoice, "XX03-2: 装甲以外の耐性だけなら選択自体が出ない")
    assert(s.players.p2.field.spirits.includes(a), "XX03-2: 装甲以外の耐性には防がれる")
}
{
    // 対話あり：2体を全部選んでから同時に戻す（1体目を選んだ時点ではまだ場にいる）
    const s = game("xx03i", true)
    s.players.p1.count = 2
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    const me = putOnField(s, "p1", XX03, 1)
    fireTrigger(s, "p1", me, "onSummon")
    let steps = 0
    while (s.pendingChoice && steps < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "card" && pc.orderPick) act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        else if (pc.kind === "card") act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        else act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        steps++
        if (s.pendingChoice && steps === 1) {
            assert(s.players.p2.field.spirits.length === 2, "XX03-2: 1体目を選んだだけではまだ戻っていない（全部選んでから同時）")
        }
    }
    assert(s.players.p2.field.spirits.length === 0, "XX03-2: 全部選んでから2体同時に戻る")
}

console.log("=== 6. XX03-3：Lv2/3・自分のアタックステップ、起幻コスト8以上の自分のスピリットすべてはブロックされない ===")
function blockScene(seed: string, xx03Cores: number, attackerCard: string, phase: "main" | "attack" = "attack"): { s: GameState; attacker: CardInstance; blocker: CardInstance } {
    const s = game(seed)
    putOnField(s, "p1", XX03, xx03Cores)
    const attacker = putOnField(s, "p1", attackerCard, 1)
    const blocker = putOnField(s, "p2", VANILLA, 1)
    if (phase === "attack") assert(handleAction(s, "p1", { type: "nextPhase" }) === null, `${seed}: アタックステップへ`)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, `${seed}: アタック宣言`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, `${seed}: p2フラッシュパス`)
    assert(handleAction(s, "p1", { type: "pass" }) === null, `${seed}: p1フラッシュパス`)
    return { s, attacker, blocker }
}
{
    const { s, blocker } = blockScene("xx03block", 2, KIGEN8)
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null, `XX03-3: 起幻コスト8以上はブロックされない（実際: ${String(err)}）`)
}
{
    // XX03自身（起幻・コスト12）も対象。後から出た起幻コスト8以上にも効く（継続効果）
    const s = game("xx03self")
    const me = putOnField(s, "p1", XX03, 2)
    const blocker = putOnField(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "xx03self: アタックステップへ")
    const late = putOnField(s, "p1", KIGEN8, 1) // 後から出た個体
    assert(handleAction(s, "p1", { type: "attack", instanceId: late.instanceId }) === null, "xx03self: 後から出た起幻8でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "xx03self: p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "xx03self: p1フラッシュパス")
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null, "XX03-3: 後から出た起幻コスト8以上にも効く")
    void me
}
{
    // Lv1／起幻コスト7／非起幻コスト8はブロックされる
    for (const [seed, cores, attacker] of [["xx03lv1", 1, KIGEN8], ["xx03k7", 2, KIGEN7], ["xx03n8", 2, NONKIGEN8]] as const) {
        const { s, blocker } = blockScene(seed, cores, attacker)
        const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        assert(err === null, `${seed}: ブロックできる（実際: ${String(err)}）`)
    }
}

console.log("=== 7. コストは現在値で見る（上がった・下がった後） ===")
{
    // XX03-3：起幻コスト7が+1で8になればブロックされない／起幻コスト8が-1で7になればブロックされる
    const up = game("xx03costup")
    putOnField(up, "p1", XX03, 2)
    putOnField(up, "p1", COST_UP, 1)
    const atkUp = putOnField(up, "p1", KIGEN7, 1)
    const blkUp = putOnField(up, "p2", VANILLA, 1)
    assert(handleAction(up, "p1", { type: "nextPhase" }) === null, "xx03costup: アタックステップへ")
    assert(handleAction(up, "p1", { type: "attack", instanceId: atkUp.instanceId }) === null, "xx03costup: アタック宣言")
    assert(handleAction(up, "p2", { type: "pass" }) === null && handleAction(up, "p1", { type: "pass" }) === null, "xx03costup: フラッシュを閉じる")
    assert(handleAction(up, "p2", { type: "block", instanceId: blkUp.instanceId }) !== null, "XX03-3: コスト7+1=8の起幻はブロックされない")
    const down = game("xx03costdown")
    putOnField(down, "p1", XX03, 2)
    putOnField(down, "p1", COST_DOWN, 1)
    const atkDown = putOnField(down, "p1", KIGEN8, 1)
    const blkDown = putOnField(down, "p2", VANILLA, 1)
    assert(handleAction(down, "p1", { type: "nextPhase" }) === null, "xx03costdown: アタックステップへ")
    assert(handleAction(down, "p1", { type: "attack", instanceId: atkDown.instanceId }) === null, "xx03costdown: アタック宣言")
    assert(handleAction(down, "p2", { type: "pass" }) === null && handleAction(down, "p1", { type: "pass" }) === null, "xx03costdown: フラッシュを閉じる")
    assert(handleAction(down, "p2", { type: "block", instanceId: blkDown.instanceId }) === null, "XX03-3: コスト8-1=7の起幻はブロックされる")
}
{
    // XX02-3：アタッカーのコストも現在値（7+1で封じる／8-1では封じない）
    const up = attackScene("xx02costup", 6, KIGEN7, (st) => {
        putOnField(st, "p1", COST_UP, 1)
        st.players.p2.hand = [FLASH_MAGIC]
    })
    assert(handleAction(up, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "XX02-3: コスト7+1=8の起幻のアタックで封じる")
    const down = attackScene("xx02costdown", 6, KIGEN8, (st) => {
        putOnField(st, "p1", COST_DOWN, 1)
        st.players.p2.hand = [FLASH_MAGIC]
    })
    assert(handleAction(down, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "XX02-3: コスト8-1=7の起幻のアタックでは封じない")
}

console.log("すべてのチェックに合格しました 🎉（part2437）")
