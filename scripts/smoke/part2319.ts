// smoke パート2319（BS50-X10 アヌビス・BS50-XX01 ドラゴレオン・BS51-X04 オオヒルメ・BS51-X10 サラスヴァティー。docs/design/REST_PARTS_gw10.md）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { grantedSymbolColorsOf, instColors } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const ANUBIS = "BS50-X10"
const DRAGO = "BS50-XX01"
const OHIRUME = "BS51-X04"
const SARAS = "BS51-X10"
const ZEUS = "BS50-XX02"
const BRAHMA = "BS48-X08" // 赤の創界神
const KAGE = "BS32-031" // 【影武者】
const IMMUNE_HAND = "BS40-X04" // 手札にある間、相手の効果を受けない
const VANILLA = "BS01-002" // ロクケラトプス（地竜・コスト1・BP1000）
const JIRYU4 = "BS33-005" // 地竜・コスト4・BP8000
const DRAW_MAGIC = "BS01-115" // フラッシュ：1枚ドロー

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ANUBIS).name === "創界神アヌビス" && getCard(DRAGO).name === "全能龍神グラン・ロロ・ドラゴレオン", "ANUBIS・DRAGO")
    assert(getCard(OHIRUME).name === "天照神機オオヒルメ" && getCard(SARAS).name === "創界神サラスヴァティー", "OHIRUME・SARAS")
    assert(getCard(ZEUS).name === "創界神ゼウス＝ロロ" && getCard(BRAHMA).colors.includes("red"), "ZEUS・BRAHMA")
    assert(getCard(KAGE).name === "機巧武者S23" && getCard(IMMUNE_HAND).name === "槍煌神機ヴォーダン", "KAGE・IMMUNE_HAND")
    assert(getCard(JIRYU4).cost === 4 && getCard(JIRYU4).family!.includes("地竜") && getCard(DRAW_MAGIC).name === "アウェイクン", "JIRYU4・DRAW_MAGIC")
}

function game(seed: string, turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
        s.players[pid].hand = []
    }
    return s
}
type Inst = ReturnType<typeof createInstance>
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, zone: "spirits" | "grandwalkers" = "spirits"): Inst {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field[zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const onField = (s: GameState, pid: PlayerId, i: Inst): boolean => s.players[pid].field.spirits.some((x) => x.instanceId === i.instanceId)
const ok = (s: GameState, pid: PlayerId, a: Parameters<typeof handleAction>[2], label: string): void => {
    const err = handleAction(s, pid, a)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

// 選択待ちを、prefer に合うもの→先頭の順に答えて流す。影武者の確認が出たら数えて断る
function drain(s: GameState, prefer: string[] = [], seen: { kage: number; prompts: string[] } = { kage: 0, prompts: [] }) {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const p = s.pendingChoice
        seen.prompts.push(p.prompt)
        const isKage = (p.options ?? []).some((o) => o.includes(getCard(KAGE).name)) || p.prompt.includes("付け替え") || p.prompt.includes("影武者")
        if (isKage) {
            seen.kage++
            const skip = p.options?.find((o) => !o.includes(getCard(KAGE).name))
            ok(s, p.pid, { type: "resolveChoice", ...(skip !== undefined ? { option: skip } : {}) }, "付け替えない")
            continue
        }
        const id = prefer.find((x) => p.candidates.includes(x)) ?? p.candidates.find((c) => !(p.selectedIds ?? []).includes(c))
        const opt = prefer.find((x) => p.options?.includes(x)) ?? p.options?.[0]
        const a = id !== undefined ? { instanceId: id } : opt !== undefined ? { option: opt } : p.cardIndices !== undefined ? { cardIndex: p.cardIndices[0]! } : {}
        const err = handleAction(s, p.pid, { type: "resolveChoice", ...a })
        if (err !== null) {
            assert(false, `選択に答えられない: ${p.prompt} ${err}`)
            break
        }
    }
    return seen
}
const attack = (s: GameState, pid: PlayerId, i: Inst): void => {
    ok(s, pid, { type: "nextPhase" }, "アタックステップへ")
    ok(s, pid, { type: "attack", instanceId: i.instanceId }, "アタック")
}

console.log("=== 1. X04：バーストで召喚→コア2個→バトル終了時に破壊とステップ終了。【影武者】の確認は出ない（Q968・Q8146・Q8148） ===")
for (const red of [true, false]) {
    const s = game(`x04-${red}`, "p2")
    const atk = put(s, "p2", VANILLA, 2)
    const target = put(s, "p2", VANILLA, 2)
    enableSoulCore(s)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: target.instanceId })
    s.players.p2.hand = [KAGE]
    placeBurst(s, "p1", OHIRUME)
    // 赤シンボルはアヌビス（シンボルは赤としても扱う）。条件を外す側は白の創界神だけにする
    const gw = put(s, "p1", red ? BRAHMA : SARAS, 2, "grandwalkers")
    if (!red) {
        gw.cardId = "BS49-X09" // 白の創界神
        refreshLevelAsOverrides(s)
        assert(getCard(gw.cardId).colors.join() === "white", "BS49-X09は白の創界神")
    }
    attack(s, "p2", atk)
    drain(s)
    const hime = s.players.p1.field.spirits.find((x) => x.cardId === OHIRUME)
    assert(hime !== undefined && hime.cores === 3, `召喚（コア1個）して創界神のコア2個を置いた（${hime?.cores}）`)
    assert(onField(s, "p2", target), "バトル終了までは破壊しない")
    // Q8147：バトル終了前に場を離れても発揮する
    if (red) s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== hime)
    const turn = s.turn
    const seen = { kage: 0, prompts: [] as string[] }
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    drain(s, [target.instanceId], seen)
    assert(seen.kage === 0, "予約の破壊に【影武者】の確認は出ない")
    assert(onField(s, "p2", target) === !red, red ? "赤シンボルがあれば破壊" : "赤シンボルが無ければ破壊しない")
    assert(s.turn !== turn || s.turnPlayer !== "p2" || s.phase !== "attack", `アタックステップが終了した（${s.phase}）`)
}

console.log("=== 2. X04：コアが1個しか置けなければ予約しない ===")
{
    const s = game("x04-onecore", "p2")
    const atk = put(s, "p2", VANILLA, 2)
    placeBurst(s, "p1", OHIRUME)
    put(s, "p1", BRAHMA, 1, "grandwalkers")
    attack(s, "p2", atk)
    drain(s)
    assert((s.battleEndActions ?? []).length === 0, "1個では予約なし")
}

console.log("=== 3. 同じ【影武者】は普通の破壊には確認が出る（アヌビスの神技・Lv1-2の赤シンボル） ===")
{
    const s = game("x10-flash")
    const me = put(s, "p1", VANILLA, 2)
    const gw = put(s, "p1", ANUBIS, 3, "grandwalkers")
    assert(grantedSymbolColorsOf(gw).includes("red"), "アヌビスのシンボルは赤としても扱う")
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", JIRYU4, 1)
    enableSoulCore(s)
    moveSoulCore(s.players.p2, { zone: "instance", instanceId: a.instanceId })
    s.players.p2.hand = [KAGE]
    attack(s, "p1", me)
    ok(s, "p2", { type: "pass" }, "p2パス")
    ok(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS50-X10-e2" }, "神技：3")
    const seen = drain(s, [a.instanceId, b.instanceId])
    assert(seen.kage > 0, "普通の破壊には【影武者】の確認が出る")
    assert(gw.cores === 0 && !onField(s, "p2", a) && !onField(s, "p2", b) && onField(s, "p2", big), "BP3000以下2体を破壊")
}

console.log("=== 4. X10 神域：相手の効果で手札が増えても地竜コスト4以上を召喚できる（Q23027）。X04のブロック時で手札に戻す ===")
for (const own of [true, false]) {
    const s = game(`x10-domain-${own}`)
    const me = put(s, "p1", VANILLA, 1)
    const blocker = put(s, "p2", OHIRUME, 2)
    put(s, "p1", ANUBIS, 3, "grandwalkers")
    s.players.p1.hand = [JIRYU4]
    s.players.p2.hand = [DRAW_MAGIC]
    attack(s, "p1", me)
    if (own) {
        ok(s, "p2", { type: "pass" }, "p2パス")
        ok(s, "p1", { type: "pass" }, "p1パス")
        ok(s, "p2", { type: "block", instanceId: blocker.instanceId }, "ブロック")
        drain(s, [me.instanceId])
        assert(s.players.p1.field.spirits.some((x) => x.cardId === JIRYU4), "戻されて手札が増え、地竜を召喚した")
    } else {
        // 増えるのが相手の手札なら発揮しない
        ok(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "相手がドロー")
        drain(s)
        assert(!s.players.p1.field.spirits.some((x) => x.cardId === JIRYU4), "相手の手札が増えても召喚しない")
    }
}

console.log("=== 5. XX01：煌臨→3体回復→ゼウスのコア4個→指定1枚以外を破棄（Q649・Q650・Q8012） ===")
for (const c of [
    { name: "ok", cores: 4, onto: DRAGO, keep: "tegamotoFaceDown:0", step: "p1" as PlayerId, fires: true },
    { name: "3cores", cores: 3, onto: DRAGO, keep: "hand:0", step: "p1" as PlayerId, fires: false },
    { name: "notzenno", cores: 4, onto: VANILLA, keep: "hand:0", step: "p1" as PlayerId, fires: false },
    { name: "oppstep", cores: 4, onto: DRAGO, keep: "hand:0", step: "p2" as PlayerId, fires: false },
]) {
    const s = game(`xx01-${c.name}`, c.step)
    const onto = put(s, "p1", c.onto, 3)
    onto.kourinOrigins = [VANILLA]
    const others = [put(s, "p1", VANILLA), put(s, "p1", VANILLA)]
    for (const o of others) o.isRested = true
    const gw = put(s, "p1", ZEUS, c.cores, "grandwalkers")
    const atk = c.step === "p1" ? onto : put(s, "p2", VANILLA)
    enableSoulCore(s, { zone: "reserve" })
    s.players.p1.hand = [DRAGO]
    s.players.p2.hand = [JIRYU4, IMMUNE_HAND, VANILLA]
    s.players.p2.tegamoto = [DRAW_MAGIC]
    s.players.p2.tegamotoFaceDown = [JIRYU4]
    attack(s, c.step, atk)
    if (s.pendingChoice) drain(s)
    if (c.step === "p1") ok(s, "p2", { type: "pass" }, "p2パス")
    ok(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: onto.instanceId }, "煌臨")
    const seen = drain(s, [c.keep])
    assert(others.every((o) => !o.isRested), `${c.name}：3体回復`)
    const p2 = s.players.p2
    if (c.fires) {
        assert(seen.prompts.some((p) => p.includes("残すカード")), "残すカードの指定で中断して再開する")
        assert(gw.cores === 1, `ゼウスのコア4個を置いた（残りは《神託》の1個。${gw.cores}）`)
        assert(p2.hand.join() === IMMUNE_HAND, `相手の効果を受けない手札は残る（${p2.hand.join()}）`)
        assert(p2.tegamoto.length === 0 && p2.tegamotoFaceDown.join() === JIRYU4, "指定した裏向きの手元を残した")
        assert(p2.trashCards.length === 3, `手札2枚と表の手元1枚を破棄（${p2.trashCards.join()}）`)
    } else {
        assert(p2.hand.length === 3 && p2.tegamoto.length === 1 && p2.tegamotoFaceDown.length === 1, `${c.name}：破棄しない`)
    }
}

console.log("=== 6. X10サラス：色は赤・シンボルは緑としても扱う（Q23053）。転神→バトル終了時にコア3個で回復 ===")
{
    const s = game("saras")
    const gw = put(s, "p1", SARAS, 5, "grandwalkers")
    assert(instColors(gw).includes("red") && instColors(gw).includes("green"), "色は緑と赤")
    assert(grantedSymbolColorsOf(gw).includes("green") && !grantedSymbolColorsOf(gw).includes("red"), "シンボルは緑だけを足し、赤は足さない")
    ok(s, "p1", { type: "nextPhase" }, "アタックステップ開始")
    const seen = { kage: 0, prompts: [] as string[] }
    for (let i = 0; i < 5 && s.pendingChoice; i++) drain(s, [], seen)
    assert(gw.cores === 3, `転神：2（コア${gw.cores}）`)
    ok(s, "p1", { type: "attack", instanceId: gw.instanceId }, "転神したネクサスがアタック")
    ok(s, "p2", { type: "pass" }, "p2パス")
    ok(s, "p1", { type: "pass" }, "p1パス")
    ok(s, "p2", { type: "takeLife" }, "ライフで受ける")
    drain(s, [], seen)
    assert(gw.cores === 0 && !gw.isRested, `神域：コア3個で回復（コア${gw.cores}・rested=${gw.isRested}）`)
}

console.log("=== 7. X04：アタック時に手札に戻せる／セット中・トラッシュでは効果を受けない ===")
{
    const s = game("x04-attack")
    const me = put(s, "p1", OHIRUME, 2)
    const opp = put(s, "p2", VANILLA, 1)
    attack(s, "p1", me)
    drain(s, [opp.instanceId])
    assert(!onField(s, "p2", opp) && s.players.p2.hand.includes(VANILLA), "アタック時に手札に戻す")

    const t = game("x04-immune", "p2")
    placeBurst(t, "p1", OHIRUME)
    t.players.p1.trashCards = [OHIRUME, VANILLA]
    resolveAction(t, "p2", null, { type: "discard", from: "burst", side: "opponent" })
    drain(t)
    assert(t.players.p1.burst === OHIRUME, "セット中は破棄されない")
    resolveAction(t, "p2", null, { type: "moveCards", from: "trash", side: "opponent", dest: "excluded", count: "all" })
    drain(t)
    assert(t.players.p1.trashCards.join() === OHIRUME, `トラッシュのこのカードは除外されない（${t.players.p1.trashCards.join()}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2319）")
