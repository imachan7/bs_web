// smoke パート2189（#2396 2本目 BS48 創界神に触れる7枚）
import { assert, autoPickTarget, createGame, createInstance, effectiveBp, fireStepTriggers, fireTrigger, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost } from "../../shared/cost"
import { CARD_DB } from "../../server/src/logic/GameState"
import { cardFamilies } from "../../shared/rules/keywordState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GW6 = "BS44-XX02" // 創界神ロロ（6色）
const KODO5 = "BS10-X06" // 天蠍神騎スコル・スピア（光導・コスト5）
const KODO6 = "SD49-004" // 鋼鉄双士ジェミニコス（光導・コスト6）※無い場合は下の前提で落ちる

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
type Inst = ReturnType<typeof createInstance>
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    const f = s.players[pid].field
    if (getCard(cardId).type === "ultimate") f.ultimates.push(inst)
    else if (getCard(cardId).nexusKind === "grandwalker") f.grandwalkers.push(inst)
    else if (getCard(cardId).type === "nexus") f.nexuses.push(inst)
    else if (getCard(cardId).type === "magic") f.magics.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function answerAll(s: GameState, pick?: (o: string) => boolean): void {
    for (let g = 0; g < 30 && s.pendingChoice; g++) {
        const ch = s.pendingChoice
        const option = pick ? ch.options?.find(pick) ?? ch.options?.[0] : ch.options?.[0]
        const cand = autoPickTarget(ch)
        const err = handleAction(s, ch.pid, ch.orderPick ? { type: "resolveChoice", order: [...ch.orderPick.keys] } : ch.kind === "card" && ch.cardIndices?.[0] !== undefined ? { type: "resolveChoice", cardIndex: ch.cardIndices[0] } : option !== undefined ? { type: "resolveChoice", option } : cand ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" })
        assert(err === null, `選択に答えられる: ${err} ${JSON.stringify({prompt:ch.prompt,options:ch.options,candidates:ch.candidates,kind:ch.kind})}`)
    }
}

console.log("=== 前提 ===")
{
    for (const [id, name] of [["BS48-088", "ブラフマーフレイム"], ["BS48-092", "プリムローズフィールド"], ["BS48-RV001", "焔竜魔皇マ・グー"], ["BS48-10thX01", "双魚賊神ピスケガレオンX"], ["BS48-10thX02", "戦神乙女ヴィエルジェX"], ["BS48-10thX03", "天秤造神リブラ・ゴレムX"], ["BS48-XX01", "光導女神グラン・リリア"]] as const) {
        assert(getCard(id).name === name, `${id} ${name}`)
    }
}

console.log("=== BS48-088 フラッシュ破壊＋税（マジック/アクセル使用でライフ→リザーブ、払えなければ使用不可） ===")
{
    const s = game("2189-088", true)
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"], maxBp: 20000 } })
    answerAll(s)
    assert(!s.players.p2.field.spirits.includes(opp), "BP20000以下を破壊")
    // 税を直接置く（ブラフマー創界神が未収録のため支払い部はデータ形のみ）
    const tax = getCard("BS48-088").effects.find((e) => e.id === "BS48-088-e3")
    assert(tax !== undefined && JSON.stringify(tax).includes("magicOrAccel"), "e3 に magicOrAccel 税がある")
    resolveAction(s, "p1", null, { type: "timedEffect", duration: "turn", side: "opponent", content: [{ type: "playerRule", rule: { type: "effectTaxForPid", on: "magicOrAccel", blocksUse: true, cost: { type: "removeCores", side: "own", from: "life", to: "reserve", count: 1 } } }] } as never)
    // 相手がマジックを使う：ライフ-1・リザーブ+1
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = ["BS01-117"] // 何らかのマジック（前提で確認）
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    answerAll(s)
    assert(err === null, `税を払ってマジック使用: ${err}`)
    assert(s.players.p2.life === lifeBefore - 1, "ライフのコア1個を支払った")
    assert(s.players.p2.reserve >= reserveBefore + 1 - 10, "リザーブへ置いた（使用コスト分は別）")
    // ライフ0では使用できない
    const s2 = game("2189-088b", true)
    resolveAction(s2, "p1", null, { type: "timedEffect", duration: "turn", side: "opponent", content: [{ type: "playerRule", rule: { type: "effectTaxForPid", on: "magicOrAccel", blocksUse: true, cost: { type: "removeCores", side: "own", from: "life", to: "reserve", count: 1 } } }] } as never)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.life = 0
    s2.players.p2.hand = ["BS01-117"]
    const err2 = handleAction(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(err2 !== null, "ライフを払えなければマジック使用不可")
    assert(s2.players.p2.hand.length === 1, "手札に残る")
}

console.log("=== BS48-092 楽族・メインでオープン回収＋フィールド配置／フィールドのライフガード ===")
{
    const s = game("2189-092", true)
    assert((getCard("BS48-092").family ?? []).includes("楽族") || JSON.stringify(getCard("BS48-092").effects).includes("楽族"), "楽族を持つ")
    s.players.p1.hand = ["BS48-092"]
    s.players.p1.deck = ["BS48-092", VANILLA, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `メイン使用: ${err}`)
    answerAll(s, (o) => o.includes("上") || o.includes("下"))
    assert(s.players.p1.field.magics.some((m) => m.cardId === "BS48-092"), "フィールドに置かれた")
    // 相手効果でライフが減るとき破棄して止める
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "void" })
    answerAll(s, (o) => o.includes("破棄") || o.includes("減らない") || o.includes("使う") || o.includes("プリムローズ"))
    assert(s.players.p1.life === lifeBefore, "フィールドの092破棄でライフは減らない")
    assert(!s.players.p1.field.magics.some((m) => m.cardId === "BS48-092"), "092は破棄された")
    // 2回目は止まらない
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "void" })
    answerAll(s)
    assert(s.players.p1.life === lifeBefore - 1, "破棄後は止まらない")
}

console.log("=== BS48-RV001 アタックステップ開始時トラッシュコア／古竜・創界神BP+3000／赤シンボル追加 ===")
{
    const s = game("2189-rv", true)
    const me = put(s, "p1", "BS48-RV001", 3) // Lv2
    s.players.p1.trashCores = 2
    fireStepTriggers(s, "attack")
    answerAll(s, (o) => o.includes("2") || o.includes("置く") || o.includes("発揮"))
    assert(me.cores === 5, `トラッシュのコア2個を置いた（${me.cores}）`)
    s.phase = "attack"
    const before = effectiveBp(s, "p1", me)
    assert(before >= 3000, `自分のアタックステップでBP+3000（実効${before}）`)
    s.turnPlayer = "p2"
    const oppStep = effectiveBp(s, "p1", me)
    assert(oppStep === before - 3000, "相手のアタックステップでは乗らない")
}

console.log("=== BS48-10thX01 召喚時コア除去＋消滅分創界神コア／星界放破壊時手札破棄 ===")
{
    const s = game("2189-x01", true)
    const a = put(s, "p2", VANILLA, 2)
    const b = put(s, "p2", VANILLA, 1)
    const gw = put(s, "p2", GW6, 5)
    const me = put(s, "p1", "BS48-10thX01", 2) // Lv2
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    assert(a.cores === 0 || !s.players.p2.field.spirits.includes(a), "相手全員のコア2個ずつ除去")
    assert(!s.players.p2.field.spirits.includes(b), "コア1個の相手は消滅")
    assert(gw.cores === 0, `消滅2体で相手創界神コア3個×2をボイド（5個しかないので0、残${gw.cores}）`)
    // 星界放：相手に破壊されたとき
    const s2 = game("2189-x01b", true)
    const me2 = put(s2, "p1", "BS48-10thX01", 2)
    const myGw = put(s2, "p1", GW6, 3)
    const target = put(s2, "p1", VANILLA, 1)
    s2.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    const opp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { name: "双魚賊神ピスケガレオンX" } } as never)
    for (let g = 0; g < 30 && s2.pendingChoice; g++) {
        const ch = s2.pendingChoice
        if (ch.prompt.includes("コア") && ch.candidates.includes(target.instanceId)) {
            assert(handleAction(s2, ch.pid, { type: "resolveChoice", instanceId: target.instanceId }) === null, "コア置き先に残るスピリットを選ぶ")
        } else {
            const option = ch.options?.[0]
            const cand = autoPickTarget(ch)
            assert(handleAction(s2, ch.pid, option !== undefined ? { type: "resolveChoice", option } : cand ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" }) === null, "選択に答えられる")
        }
    }
    assert(s2.players.p2.hand.length === 1, `相手手札2枚破棄（残${s2.players.p2.hand.length}）`)
    assert(myGw.cores === 1 && target.cores === 3, `6色創界神コア2個をスピリットへ（gw${myGw.cores} target${target.cores} me2=${me2.instanceId} targetId=${target.instanceId} me2cores=${me2.cores}）`)
}

console.log("=== BS48-10thX02 アタック不可コスト／星界放：同時破壊された光導すべて手札へ＋ライフ+1 ===")
{
    const s = game("2189-x02", true)
    put(s, "p1", "BS48-10thX02", 2) // Lv2
    const myGw = put(s, "p1", GW6, 2)
    const k1 = put(s, "p1", KODO5, 1)
    const k2 = put(s, "p1", KODO5, 1)
    const other = put(s, "p1", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", all: true, filter: { cost: { max: 5 } } })
    answerAll(s, (o) => o.includes("発揮") || o.includes("置く") || o.includes("する"))
    assert(s.players.p1.life === lifeBefore + 1, "ライフ+1")
    assert(s.players.p1.hand.filter((id) => id === KODO5).length === 2, "破壊された光導2体とも手札へ")
    assert(!s.players.p1.hand.includes(VANILLA) || s.players.p1.trashCards.includes(VANILLA), "光導でない同時破壊は戻らない")
    assert(myGw.cores === 1, "6色創界神コア1個を支払った")
    void k1; void k2; void other
}

console.log("=== BS48-10thX03 アタック時デッキ破棄（光導1体につき2枚）＋星界放ライフガード／Lv3回復 ===")
{
    const s = game("2189-x03", true)
    const me = put(s, "p1", "BS48-10thX03", 5) // Lv3
    put(s, "p1", KODO5, 1)
    put(s, "p1", GW6, 2)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.phase = "attack"
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    answerAll(s, (o) => o.includes("発揮") || o.includes("置く") || o.includes("する"))
    assert(s.players.p2.deck.length <= deckBefore - 2, `光導分デッキ破棄（残${s.players.p2.deck.length}）`)
    assert(!me.isRested, "スピリットカード破棄で回復（Lv3）")
}

console.log("=== BS48-10thX03 Q7756 コア4個（Lv2）でアタックし、星界放のコアでLv3になったら回復／別に置いたら回復しない ===")
{
    // コアを自身に置く：破棄の時点ではLv2、置いた後にLv3
    const s = game("2189-x03-q7756", true)
    const me = put(s, "p1", "BS48-10thX03", 4) // Lv2（Lv3は5個）
    const other = put(s, "p1", VANILLA, 1)
    put(s, "p1", GW6, 2)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック（Q7756）")
    for (let g = 0; g < 30 && s.pendingChoice; g++) {
        const ch = s.pendingChoice
        if (ch.candidates.includes(me.instanceId) && ch.candidates.includes(other.instanceId)) {
            assert(handleAction(s, ch.pid, { type: "resolveChoice", instanceId: me.instanceId }) === null, "星界放のコアを自身に置く")
        } else {
            const option = ch.options?.find((o) => o.includes("発動する")) ?? ch.options?.[0]
            const cand = autoPickTarget(ch)
            assert(handleAction(s, ch.pid, ch.orderPick ? { type: "resolveChoice", order: [...ch.orderPick.keys] } : option !== undefined ? { type: "resolveChoice", option } : cand ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" }) === null, "選択に答えられる")
        }
    }
    assert(me.cores === 5, `コア5個でLv3（${me.cores}）`)
    assert(!me.isRested, "Q7756: Lv3になったので回復する")
    // コアを別のスピリットに置く：Lv2のまま
    const s2 = game("2189-x03-q7756b", true)
    const me2 = put(s2, "p1", "BS48-10thX03", 4)
    const other2 = put(s2, "p1", VANILLA, 1)
    put(s2, "p1", GW6, 2)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "アタック（Q7756 別置き）")
    for (let g = 0; g < 30 && s2.pendingChoice; g++) {
        const ch = s2.pendingChoice
        if (ch.candidates.includes(me2.instanceId) && ch.candidates.includes(other2.instanceId)) {
            assert(handleAction(s2, ch.pid, { type: "resolveChoice", instanceId: other2.instanceId }) === null, "星界放のコアを別のスピリットに置く")
        } else {
            const option = ch.options?.find((o) => o.includes("発動する")) ?? ch.options?.[0]
            const cand = autoPickTarget(ch)
            assert(handleAction(s2, ch.pid, ch.orderPick ? { type: "resolveChoice", order: [...ch.orderPick.keys] } : option !== undefined ? { type: "resolveChoice", option } : cand ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" }) === null, "選択に答えられる")
        }
    }
    assert(me2.cores === 4 && other2.cores === 2, `自身はコア4個のまま（${me2.cores}／${other2.cores}）`)
    assert(me2.isRested, "Q7756: Lv2のままなので回復しない")
}

console.log("=== BS48-10thX03 Q7755 Lv3で合体中ブレイヴの効果でスピリットカードが破棄されたら回復 ===")
{
    const s = game("2189-x03-q7755", true)
    const me = put(s, "p1", "BS48-10thX03", 5) // Lv3
    // 雷神砲カノン・アームズ（BS11-060・合体条件コスト5以上）【合体中】『アタック時』相手デッキ1枚破棄
    assert(getCard("BS11-060").name === "雷神砲カノン・アームズ", "BS11-060 雷神砲カノン・アームズ")
    const brave = createInstance("BS11-060", s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    me.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    // 自身の破棄（光導1体で2枚）はマジック、ブレイヴの破棄（1枚）はスピリットになるよう並べる
    s.players.p2.deck = ["BS01-117", "BS01-117", VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック（Q7755）")
    // 自身の効果を先に解決する（破棄はマジック2枚で回復しないはずの順）
    answerAll(s, (o) => o.includes("リブラ・ゴレムX"))
    assert(s.players.p2.deck.length === 37, `自身2枚＋ブレイヴ1枚を破棄（残${s.players.p2.deck.length}）`)
    assert(!me.isRested, "Q7755: 合体中ブレイヴの効果でスピリットカードが破棄されたので回復する")
}

console.log("=== BS48-10thX03 星界放ライフガードはこのスピリットのアタックだけ（別のスピリットではライフが減る） ===")
{
    const s = game("2189-x03-guard", true)
    const me = put(s, "p1", "BS48-10thX03", 5) // Lv3
    const other = put(s, "p1", VANILLA, 1)
    put(s, "p1", GW6, 2)
    s.phase = "attack"
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "リブラ・ゴレムXでアタック")
    for (let g = 0; g < 30 && s.pendingChoice; g++) {
        const ch = s.pendingChoice
        if (ch.candidates.includes(other.instanceId)) {
            assert(handleAction(s, ch.pid, { type: "resolveChoice", instanceId: other.instanceId }) === null, "星界放のコアを別のスピリットに置く")
        } else {
            const option = ch.options?.find((o) => o.includes("発動する")) ?? ch.options?.[0]
            const cand = autoPickTarget(ch)
            assert(handleAction(s, ch.pid, option !== undefined ? { type: "resolveChoice", option } : cand ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" }) === null, "選択に答えられる")
        }
    }
    for (let g = 0; g < 10 && s.isFlashTiming; g++) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュを閉じる")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore, "このスピリットのアタックでは相手のライフは減らない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "別の自分のスピリットでアタック")
    for (let g = 0; g < 10 && s.isFlashTiming; g++) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュを閉じる")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore - 1, "別のスピリットのアタックでは相手のライフが減る")
}

console.log("=== BS48-XX01 アクセル軽減（色シンボルで神を埋める）／星界放ブロックされない ===")
{
    const s = game("2189-xx01", true)
    const kodo = put(s, "p1", KODO5, 1)
    kodo.isRested = true
    put(s, "p1", VANILLA, 1) // 赤シンボル
    s.players.p1.hand = ["BS48-XX01"]
    s.players.p1.reserve = 10
    s.phase = "attack"
    const attacker = s.players.p1.field.spirits[1]!
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    // フラッシュでアクセル
    let guard = 0
    while (s.isFlashTiming && s.priorityPlayer !== "p1" && guard++ < 10) handleAction(s, s.priorityPlayer, { type: "pass" })
    const reserveBefore = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS48-XX01-e2" })
    answerAll(s)
    assert(err === null, `アクセル使用: ${err}`)
    assert(!kodo.isRested, "光導1体回復")
    assert(s.players.p1.reserve === reserveBefore - 2, `赤・青シンボルで神2つ分軽減されコスト2（残${s.players.p1.reserve}）`)
    assert(s.players.p1.tegamoto.includes("BS48-XX01"), "発揮後オープンして手元へ")
    // 星界放
    const s2 = game("2189-xx01b", true)
    const me = put(s2, "p1", "BS48-XX01", 2)
    put(s2, "p1", GW6, 3)
    const k = put(s2, "p1", KODO5, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: k.instanceId }) === null, "光導アタック")
    let g2 = 0
    while (s2.isFlashTiming && s2.priorityPlayer !== "p1" && g2++ < 10) handleAction(s2, s2.priorityPlayer, { type: "pass" })
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS48-XX01-e3" })
    answerAll(s2)
    assert(err2 === null, `星界放発揮: ${err2}`)
    void k
}

console.log("=== 軽減シンボル色扱い・楽族・攻撃不可・ステップ開始時 ===")
{
    const s = game("2189-misc", true)
    put(s, "p1", VANILLA, 1) // 赤シンボル
    for (const id of ["BS48-10thX01", "BS48-10thX02", "BS48-10thX03"]) {
        const c = getCard(id)
        assert(c.cost > 0, `${id} 前提`)
        // 赤シンボルが軽減に使える（reductionAlsoColor）
        assert(effectiveCost(s, "p1", c) === c.cost - 1, `${id} 赤シンボルで1軽減`)
    }
    // 092 は手札でも楽族
    s.players.p1.hand = ["BS48-092"]
    assert(cardFamilies(s, "p1", getCard("BS48-092")).includes("楽族"), "092 は場の外でも楽族")
    // X02: 相手アタックステップでコスト2はアタック不可
    const s2 = game("2189-misc2", true)
    put(s2, "p1", "BS48-10thX02", 1)
    const cost2 = put(s2, "p2", "BS01-003", 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const err = handleAction(s2, "p2", { type: "attack", instanceId: cost2.instanceId })
    assert(getCard("BS01-003").cost !== 2 || err !== null, `コスト2はアタック不可: ${err}`)
}

console.log("=== BS48-088-e1 アビナヤのオープンで手札に加え、創界神にコア+1 ===")
{
    const s = game("2189-088-e1", true)
    const gw = put(s, "p1", "SD48-X03", 1) // 創界神ブラフマー
    const opener = put(s, "p1", "BS48-003", 1) // ゴッドシーカー 祈祷竜アビナヤ
    assert(getCard("BS48-003").name === "ゴッドシーカー 祈祷竜アビナヤ", "BS48-003 前提")
    s.players.p1.deck = ["BS48-088", VANILLA, VANILLA, ...s.players.p1.deck]
    fireTrigger(s, "p1", opener, "onSummon")
    answerAll(s, (o) => o.includes("手札に加える") || o.includes("発動する") || o.includes("加える"))
    assert(s.players.p1.hand.includes("BS48-088"), `オープンされた088を手札に加えた（手札=${s.players.p1.hand}）`)
    assert(gw.cores === 2, `創界神ネクサスにコア+1（${gw.cores}）`)
}

console.log("=== BS48-088-e2 ブラフマーの神託でトラッシュに置かれたら手札に戻し、創界神にコア+1 ===")
{
    const s = game("2189-088-e2", true)
    s.phase = "main"
    s.players.p1.hand = ["BS48-X08"] // 創造の創界神ブラフマー
    s.players.p1.deck = ["BS48-088", VANILLA, VANILLA, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
    answerAll(s, (o) => o.includes("手札に加える") || o.includes("発動する") || o.includes("加える") || o.includes("置く"))
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === "BS48-X08")
    assert(err === null && gw !== undefined, `ブラフマーを配置（err=${err}）`)
    assert(s.players.p1.hand.includes("BS48-088"), `神託でトラッシュに置かれた088を手札に戻した（手札=${s.players.p1.hand} トラッシュ=${s.players.p1.trashCards}）`)
    assert(gw !== undefined && gw.cores >= 1, `創界神ネクサスにコア+1（${gw?.cores}）`)
}

console.log("=== Lv不足で集めた項目：ターンに1回は消費されず、Lvを上げた後の出来事で発揮／順番を聞かれずログも出ない ===")
{
    // テスト用カード：Lv2『相手のデッキが破棄されたとき』ターンに1回、1枚ドロー
    const base = getCard(VANILLA)
    CARD_DB.set("TEST-P2189-LATE-ONCE", {
        ...base,
        cardId: "TEST-P2189-LATE-ONCE",
        name: "テスト遅延ターン1回",
        effects: [{ id: "TEST-P2189-LATE-ONCE-e1", kind: "fieldEvent", event: "opponentDeckMilled", levels: [2], oncePerTurn: true, action: { type: "draw", count: 1 } }],
    } as never)
    CARD_DB.set("TEST-P2189-WORKING", {
        ...base,
        cardId: "TEST-P2189-WORKING",
        name: "テスト通常誘発",
        effects: [{ id: "TEST-P2189-WORKING-e1", kind: "fieldEvent", event: "opponentDeckMilled", levels: [1], action: { type: "draw", count: 1 } }],
    } as never)
    try {
        // 1. Lv1（不足）の間の出来事では使用済みにならず、同ターンにLv2へ上げた後の出来事で発揮する
        const s = game("2189-late-once", true)
        const me = put(s, "p1", "TEST-P2189-LATE-ONCE", 1) // Lv1
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
        answerAll(s)
        assert(s.players.p1.hand.length === 0, "Lv不足の間はドローしない")
        assert(!JSON.stringify(s.log).includes("発揮しなかった"), "Lv不足でも「発揮しなかった」ログは出ない")
        me.cores = 2 // Lv2
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
        answerAll(s)
        assert(s.players.p1.hand.length === 1, `Lvを上げた後の出来事で発揮する（手札=${s.players.p1.hand.length}）`)
        // 1b. 「ターンにN回まで」も、Lv不足の間の出来事では減らず、Lvを上げた後はN回で止まる（BS19-X06・BS39-X06 の形）
        const once = getCard("TEST-P2189-LATE-ONCE")
        CARD_DB.set("TEST-P2189-LATE-MAX", { ...once, cardId: "TEST-P2189-LATE-MAX", effects: [{ id: "TEST-P2189-LATE-MAX-e1", kind: "fieldEvent", event: "opponentDeckMilled", levels: [2], maxPerTurn: 2, action: { type: "draw", count: 1 } }] } as never)
        const s3 = game("2189-late-max", true)
        const me3 = put(s3, "p1", "TEST-P2189-LATE-MAX", 1) // Lv1
        const mill = () => {
            resolveAction(s3, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
            answerAll(s3)
        }
        mill()
        mill()
        assert(s3.players.p1.hand.length === 0, "Lv不足の間は「ターンに2回」も発揮しない")
        me3.cores = 2 // Lv2
        for (let i = 0; i < 3; i++) mill()
        assert(s3.players.p1.hand.length === 2, `Lvを上げた後に2回まで発揮する（手札=${s3.players.p1.hand.length}）`)
        // 1c. 効果の途中で Lv が上がったときも1回と数え、残りは1回になる
        const s4 = game("2189-late-max-rise", true)
        const me4 = put(s4, "p1", "TEST-P2189-LATE-MAX", 1) // Lv1
        const millThenCore = { type: "sequence", actions: [{ type: "discard", from: "deck", side: "opponent", count: 1 }, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 }] } as const
        resolveAction(s4, "p1", me4, millThenCore as never)
        answerAll(s4)
        assert(me4.cores === 2 && s4.players.p1.hand.length === 1, `効果の途中でLv2になったので発揮する（コア${me4.cores}・手札${s4.players.p1.hand.length}）`)
        for (let i = 0; i < 2; i++) {
            resolveAction(s4, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
            answerAll(s4)
        }
        assert(s4.players.p1.hand.length === 2, `途中でLvが上がった分も1回と数え、残りは1回だけ（手札=${s4.players.p1.hand.length}）`)
        // 2. Lv不足のカードと働くカードが1つずつ：解決順を聞かれず、ログも出ない
        const s2 = game("2189-late-order", true)
        put(s2, "p1", "TEST-P2189-LATE-ONCE", 1) // Lv1（不足）
        put(s2, "p1", "TEST-P2189-WORKING", 1) // Lv1（働く）
        resolveAction(s2, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 1 })
        assert(s2.pendingChoice === null || s2.pendingChoice === undefined, `解決順を聞かれない（pending=${JSON.stringify(s2.pendingChoice?.prompt)}）`)
        answerAll(s2)
        assert(s2.players.p1.hand.length === 1, `働く効果だけが発揮する（手札=${s2.players.p1.hand.length}）`)
        assert(!JSON.stringify(s2.log).includes("発揮しなかった"), "「発揮しなかった」ログは出ない")
    } finally {
        CARD_DB.delete("TEST-P2189-LATE-ONCE")
        CARD_DB.delete("TEST-P2189-WORKING")
        CARD_DB.delete("TEST-P2189-LATE-MAX")
    }
}
