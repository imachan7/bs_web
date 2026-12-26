// smoke パート2036（SD46-005 壬雷の三馬神バイアリー・ダーク・Z：セット中カードの宣言召喚＋再セット、
// バースト破壊3体＋無償召喚、Lv2･Lv3アタック時2ドロー。docs/design/SDBSC47_PLAN_basic.md 005-1〜3、SD46_QA Q17014〜Q17016）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import type { CardData } from "../../server/src/type"

const TARGET = "SD46-005" // 壬雷の三馬神バイアリー・ダーク・Z（赤・コスト8）
const BURST_HAND = "SD39-006" // 戦乙女機シュベルトラウテ（バースト持ち。再セット用）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const D_GOD = "ZTEST2036-GOD" // 神皇アタッカー（アタック時1ドロー）
const D_NONGOD = "ZTEST2036-NONGOD" // 神皇でないアタッカー（アタック時1ドロー）
const D_BP12000 = "ZTEST2036-BP12000"
const D_BP13000 = "ZTEST2036-BP13000"
const D_ULT = "ZTEST2036-ULT"

function dummy(cardId: string, name: string, family: string[], bp: number, effects: CardData["effects"] = []): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    })
}
const drawOnAttack = (id: string): CardData["effects"] => [
    { id: `${id}-e1`, kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "draw", count: 1 } },
]
dummy(D_GOD, "テスト神皇", ["神皇"], 5000, drawOnAttack(D_GOD))
dummy(D_NONGOD, "テスト非神皇", ["皇獣"], 5000, drawOnAttack(D_NONGOD))
dummy(D_BP12000, "テストBP12000", ["皇獣"], 12000)
dummy(D_BP13000, "テストBP13000", ["皇獣"], 13000)
CARD_DB.set(D_ULT, {
    cardId: D_ULT,
    name: "テストU",
    type: "ultimate",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["皇獣"],
    levels: [{ level: 3, cores: 1, bp: 1000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

console.log("=== 前提: カードの機械確認 ===")
{
    const c = getCard(TARGET)
    assert(c.name === "壬雷の三馬神バイアリー・ダーク・Z" && c.type === "spirit" && c.cost === 8, "TARGETはコスト8のスピリット")
    assert(c.effects.map((e) => e.id).join(",") === "SD46-005-e1,SD46-005-e2,SD46-005-e3", "TARGETの効果は3節")
    assert(getCard(BURST_HAND).effects.some((e) => e.kind === "burst"), "BURST_HANDはバースト効果を持つ")
    assert(getCard(D_GOD).family.includes("神皇") && !getCard(D_NONGOD).family.includes("神皇"), "神皇／非神皇の前提")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setTarget(s: GameState): void {
    s.players.p1.burst = TARGET
    s.players.p1.burstSet = true
}

const onField = (s: GameState, pid: PlayerId, cardId: string): CardInstance[] =>
    s.players[pid].field.spirits.filter((x) => x.cardId === cardId)
const viewJson = (s: GameState, viewer: Parameters<typeof viewFor>[1]): string => JSON.stringify(viewFor(s, viewer))
const leaksTarget = (s: GameState, viewer: Parameters<typeof viewFor>[1]): boolean => {
    const json = viewJson(s, viewer)
    return json.includes(TARGET) || json.includes(getCard(TARGET).name)
}

console.log("=== 005-1 宣言→順番決定→1コスト召喚＋手札のバーストを再セット（対話） ===")
{
    const s = game("declare-summon-reset")
    const attacker = put(s, "p1", D_GOD, 2)
    const foe = put(s, "p2", VANILLA)
    setTarget(s)
    s.players.p1.hand = [BURST_HAND]
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "神皇はアタックできる")
    const pc = s.pendingChoice
    assert(pc?.burstSetSummon?.cardId === TARGET, "アタック時効果の解決前に宣言確認が出る（Q17015）")
    assert(pc !== null && pc.prompt.includes(getCard(TARGET).name), "持ち主への確認文にはカード名が出る")
    assert(!leaksTarget(s, { kind: "player", pid: "p2" }), "宣言前は相手viewに番号・名前が出ない")
    assert(!leaksTarget(s, { kind: "spectator", bottom: "p1", shownHands: [] }), "宣言前は観戦者viewに番号・名前が出ない")
    assert(leaksTarget(s, { kind: "player", pid: "p1" }), "持ち主viewには出る（前提）")
    assert(act(s, "p1", { type: "resolveChoice", option: "使う" }) === null, "使うと宣言できる")
    assert(s.log.some((l) => l.includes(getCard(TARGET).name) && l.includes("オープン")), "宣言でオープンする")
    const order = s.pendingChoice
    assert(order?.triggerOrder !== undefined && (order.options ?? []).length === 2, "アタック時効果と並んで順番選択が出る")
    const summonOption = (order?.options ?? []).find((o) => o.includes(getCard(TARGET).name))
    assert(summonOption !== undefined, "順番選択に宣言した召喚が並ぶ")
    assert(act(s, "p1", { type: "resolveChoice", option: summonOption! }) === null, "召喚を先に選べる")
    // 置くコアの選択（Lv1）。支払い元はリザーブのみを指定して固定1コストを確かめる
    const cores = s.pendingChoice
    assert(cores?.effectCostPay?.need === 1, "支払いは固定1コスト")
    const lv1 = (cores?.options ?? []).find((o) => o.startsWith("コア1個"))
    assert(lv1 !== undefined, "Lv1（コア1個）が選べる")
    assert(act(s, "p1", { type: "resolveChoice", option: lv1!, paySources: [] }) === null, "1コスト＋維持コア1個をリザーブから払える")
    assert(onField(s, "p1", TARGET).length === 1 && onField(s, "p1", TARGET)[0]!.cores === 1, "セット中カードがLv1で召喚された")
    assert(s.players.p1.reserve === 8 && s.players.p1.trashCores === 1, "リザーブ10→8（1コスト＋維持1）、トラッシュコア1")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "バースト効果は発揮しない（Q17014：相手スピリットは残る）")
    assert(!s.log.some((l) => l.includes("バースト") && l.includes("発動した")), "バースト発動のログは出ない（Q17014）")
    // 再セットの選択
    const reset = s.pendingChoice
    assert(reset?.kind === "card" && (reset.cardIndices ?? []).length === 1, "手札のバースト持ちをセットするか聞かれる")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: reset!.cardIndices![0]! }) === null, "再セットできる")
    assert(s.players.p1.burst === BURST_HAND && !s.players.p1.hand.includes(BURST_HAND), "手札のバーストがセットされた")
    // 残りのアタック時1ドローが解決する
    assert(s.pendingChoice === null && s.players.p1.hand.length === 1, "後回しにしたアタック時1ドローも解決した")
}

console.log("=== 005-1 順番を逆にしても宣言は解決前に済んでいる ===")
{
    const s = game("declare-order-reverse")
    const attacker = put(s, "p1", D_GOD, 2)
    setTarget(s)
    s.players.p1.hand = []
    toAttackPhase(s)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p1", { type: "resolveChoice", option: "使う" })
    const order = s.pendingChoice
    const drawOption = (order?.options ?? []).find((o) => o.includes(getCard(D_GOD).name))
    assert(drawOption !== undefined, "順番選択にアタッカーのアタック時効果が並ぶ")
    act(s, "p1", { type: "resolveChoice", option: drawOption! })
    assert(s.players.p1.hand.length === 1, "先にアタック時1ドローが解決した")
    // 次に召喚の置くコア選択が出る
    const cores = s.pendingChoice
    assert(cores?.effectCostPay?.need === 1, "後回しでも宣言済みの召喚が続く")
    act(s, "p1", { type: "resolveChoice", option: (cores?.options ?? [])[0]!, paySources: [] })
    assert(onField(s, "p1", TARGET).length === 1, "後回しでも召喚された")
    // 手札にバースト持ちが無い（引いたのはバニラ）ので再セットは起きない
    assert(s.players.p1.burst === null, "再セット候補が無ければセットされない")
}

console.log("=== 005-1 断る：相手・観戦者viewとログに番号・名前が出ない ===")
{
    const s = game("decline-hidden")
    const attacker = put(s, "p1", D_GOD, 2)
    setTarget(s)
    toAttackPhase(s)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(s.pendingChoice?.burstSetSummon !== undefined, "前提：宣言確認が出ている")
    assert(act(s, "p1", { type: "resolveChoice", option: "使わない" }) === null, "断れる")
    assert(s.players.p1.burst === TARGET && onField(s, "p1", TARGET).length === 0, "断ればセットしたまま召喚されない")
    assert(!s.log.some((l) => l.includes(TARGET) || l.includes(getCard(TARGET).name)), "辞退ログに番号・名前が出ない")
    assert(!leaksTarget(s, { kind: "player", pid: "p2" }), "断った後も相手viewに番号・名前が出ない")
    assert(!leaksTarget(s, { kind: "spectator", bottom: "p1", shownHands: [] }), "断った後も観戦者viewに番号・名前が出ない")
    assert(s.players.p1.hand.length === 1, "アタック時1ドローは通常どおり解決した")
}

console.log("=== 005-1 系統不一致では聞かれない（セット中身を漏らさない） ===")
{
    const s = game("family-mismatch")
    const attacker = put(s, "p1", D_NONGOD, 2)
    setTarget(s)
    toAttackPhase(s)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(s.pendingChoice === null, "神皇でないアタックでは宣言確認が出ない")
    assert(s.players.p1.burst === TARGET && onField(s, "p1", TARGET).length === 0, "召喚されない")
    assert(!s.log.some((l) => l.includes(getCard(TARGET).name)), "ログにも名前が出ない")
    assert(s.players.p1.hand.length === 1, "前提：アタック時1ドローは解決した")
}

console.log("=== 005-1 払えないときは聞かれない ===")
{
    const s = game("cannot-pay")
    const attacker = put(s, "p1", D_GOD, 1)
    setTarget(s)
    s.players.p1.reserve = 0
    toAttackPhase(s)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(s.pendingChoice === null, "1コスト＋維持コアを払えなければ宣言確認が出ない")
    assert(s.players.p1.burst === TARGET && onField(s, "p1", TARGET).length === 0, "召喚されない")
    assert(!s.log.some((l) => l.includes(getCard(TARGET).name)), "ログにも名前が出ない")
}

console.log("=== 005-1 軽減シンボルがあっても固定1コスト（0にならない）・フィールドのコアでも払える ===")
{
    const s = game("fixed-one-field-pay", false)
    const attacker = put(s, "p1", D_GOD, 3)
    put(s, "p1", VANILLA, 2)
    put(s, "p1", VANILLA, 2)
    put(s, "p1", VANILLA, 2)
    setTarget(s)
    s.players.p1.reserve = 0
    const trashBefore = s.players.p1.trashCores
    toAttackPhase(s)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // 非対話では自動宣言。置くコア／再セットの選択が残れば答える
    for (let guard = 0; s.pendingChoice !== null && guard < 10; guard++) {
        const pc = s.pendingChoice!
        if (pc.kind === "card") act(s, "p1", { type: "resolveChoice" })
        else act(s, "p1", { type: "resolveChoice", option: (pc.options ?? [])[0]! })
    }
    assert(onField(s, "p1", TARGET).length === 1, "リザーブ0でもフィールドのコアで払って召喚できる")
    assert(s.players.p1.trashCores === trashBefore + 1, "赤シンボルが並んでいても固定1コストを支払う（軽減で0にならない）")
}

console.log("=== 005-1 同じアタックで再セットした2枚目は聞かれない（Q17016） ===")
{
    const s = game("reset-second-copy")
    const attacker = put(s, "p1", D_GOD, 2)
    setTarget(s)
    s.players.p1.hand = [TARGET]
    toAttackPhase(s)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p1", { type: "resolveChoice", option: "使う" })
    const order = s.pendingChoice
    const summonOption = (order?.options ?? []).find((o) => o.includes(getCard(TARGET).name))
    act(s, "p1", { type: "resolveChoice", option: summonOption! })
    const cores = s.pendingChoice
    act(s, "p1", { type: "resolveChoice", option: (cores?.options ?? [])[0]!, paySources: [] })
    const reset = s.pendingChoice
    assert(reset?.kind === "card", "前提：2枚目をセットするか聞かれる")
    act(s, "p1", { type: "resolveChoice", cardIndex: reset!.cardIndices![0]! })
    assert(s.players.p1.burst === TARGET, "2枚目がセットされた")
    assert(s.pendingChoice?.burstSetSummon === undefined, "同じアタックで2枚目の宣言は聞かれない（Q17016）")
    assert(onField(s, "p1", TARGET).length === 1, "召喚されたのは1枚だけ")
    assert(s.log.filter((l) => l.includes("使うことを宣言した")).length === 1, "宣言は1回だけ")
}

console.log("=== 005-2 バースト：相手の効果による召喚後、BP12000以下3体破壊＋無償召喚 ===")
{
    const s = game("burst-destroy-summon", false)
    setTarget(s)
    const a = put(s, "p2", D_BP12000, 1)
    const b = put(s, "p2", VANILLA, 1)
    const c = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", D_BP13000, 1)
    const ult = put(s, "p2", D_ULT, 1)
    s.players.p2.hand = [VANILLA]
    s.players.p1.reserve = 5
    // 相手の効果でスピリットを召喚する
    resolveAction(s, "p2", null, { type: "summon", from: "hand" }, undefined, ["purple"], "magic")
    for (let guard = 0; s.pendingChoice !== null && guard < 10; guard++) {
        const pc = s.pendingChoice!
        act(s, pc.pid, { type: "resolveChoice", option: (pc.options ?? [])[0]!, ...(pc.candidates[0] !== undefined ? { instanceId: pc.candidates[0] } : {}) })
    }
    const alive = (inst: CardInstance): boolean =>
        [...s.players.p2.field.spirits, ...s.players.p2.field.ultimates].some((x) => x.instanceId === inst.instanceId)
    assert(!alive(a) && !alive(b) && !alive(c), "BP12000以下の相手スピリット3体が破壊された")
    assert(alive(big), "BP13000は破壊されない（前提：候補は4体いた）")
    assert(alive(ult), "アルティメットは破壊されない")
    assert(onField(s, "p1", TARGET).length === 1, "効果発揮後、コストを支払わずに召喚された")
    assert(s.players.p1.burst === null, "バーストエリアは空になった")
}

console.log("=== 005-2 相手の通常召喚ではバーストは発動しない ===")
{
    const s = game("burst-not-normal-summon", false)
    setTarget(s)
    const foe = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [VANILLA]
    const err = act(s, "p2", { type: "summon", handIndex: 0 })
    assert(err === null, "前提：相手は通常召喚できる")
    assert(s.players.p1.burst === TARGET && onField(s, "p1", TARGET).length === 0, "通常召喚では発動しない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "相手スピリットは破壊されない")
}

console.log("=== 005-3 Lv2･Lv3『アタック時』2ドロー／Lv1では引かない ===")
{
    for (const [cores, expected] of [[1, 0], [3, 2], [4, 2]] as const) {
        const s = game(`attack-draw-${cores}`, false)
        const me = put(s, "p1", TARGET, cores)
        toAttackPhase(s)
        act(s, "p1", { type: "attack", instanceId: me.instanceId })
        assert(s.players.p1.hand.length === expected, `コア${cores}個のアタックで${expected}枚引く`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2036）")
