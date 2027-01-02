// smoke パート1992（創界神ネクサスの土台：種類の決まり。docs/design/GRANDWALKER.md §2・§3・§8 の3の (a)〜(c)）
import * as fs from "node:fs"
import * as path from "node:path"
import { assert, createGame, createInstance, currentLevel, destroyNexus, effectSources, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart, viewFor, effectiveBp, effectiveCost } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardInstance, EffectAction } from "../../server/src/type"
import { CARD_DB, findInstanceAnywhere } from "../../server/src/logic/GameState"
import { returnNexusToDeckBottom, returnNexusToDeckTop, returnNexusToHand, vanishNexus } from "../../server/src/logic/removal"
import { exhaustNexus } from "../../server/src/logic/state/exhaust"
import { applyDebugBoard } from "../../server/src/logic/debugBoard"
import { summonCoreOptions } from "../../server/src/logic/summonCores"
import { autoPayPlan, coreRemovalAllowed, costSpendableField } from "../../shared/rules/coreGate"
import { nexusKindRules, referencedNexuses } from "../../shared/rules/grandwalker"
import { ownCoresTotal } from "../../shared/rules/level"
import { countSymbols, instanceSymbolUnits, ownFieldOnlySymbolColor, ownSymbolColorCount } from "../../shared/rules/symbols"
import { summonLevels, summonMinCores } from "../../shared/rules/summonLevelCost"
import { validateCards } from "../validate-cards"
import { CARDS } from "./fireAll"

const APOLLON = "BS44-X07" // 創界神アポローン（神と赤のどちらか。Lv2＝コア5個）
const OSIRIS = "BS44-X08" // 創界神オシリス（神と紫のどちらか。Lv2＝コア4個）
const LOLO = "BS44-XX02" // 創界神ロロ（神だけ）
const VANILLA = "BS01-002" // ロクケラトプス

console.log("=== 前提: カードの機械確認 ===")
const normalNexus = CARDS.find((c) => c.type === "nexus" && c.nexusKind === "normal" && c.levels[0]?.cores === 0 && c.effects.length > 0)!.cardId
{
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(OSIRIS).name === "創界神オシリス" && getCard(LOLO).name === "創界神ロロ", "創界神3種の名前が合う")
    assert([APOLLON, OSIRIS, LOLO].every((id) => nexusKindRules(id).zone === "grandwalkers"), "3種とも創界神の置き場")
    assert(nexusKindRules(normalNexus).zone === "nexuses" && nexusKindRules(VANILLA).coresMovable, "普通のネクサスとスピリットには種類の制限が無い")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = [VANILLA, VANILLA, VANILLA]
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}
function gw(s: GameState, pid: PlayerId, cardId: string, cores: number, rested = false): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "ultimate" ? f.ultimates : type === "nexus" ? f[nexusKindRules(cardId).zone] : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== (a) 「ネクサス」と書いた全カードのアクションが、創界神だけの場で1つも効かない（Q599・Q601・Q602） ===")
// effects の中の、ネクサスに触れるアクションをすべて集める（入れ子の中も1つずつ）
function collectActions(node: unknown, out: EffectAction[]): void {
    if (Array.isArray(node)) return node.forEach((v) => collectActions(v, out))
    if (node === null || typeof node !== "object") return
    const o = node as Record<string, unknown>
    const json = JSON.stringify(o)
    if (typeof o["type"] === "string" && /nexus|"both"|"any"|"all"/i.test(json) && !/GrandwalkerCores|"type":"destroyGrandwalker"|"includeGrandwalker":true|"alsoGrandwalker":true|"grandwalkerOnly":true|"grandwalkerTarget":|"from":\[[^\]]*"grandwalker"/.test(json)) out.push(o as unknown as EffectAction)
    Object.values(o).forEach((v) => collectActions(v, out))
}
{
    let ran = 0
    let threw = 0
    const messages = new Set<string>()
    const hits: string[] = []
    const seen = new Set<string>()
    for (const c of CARDS) {
        if (!(c.effect ?? "").includes("ネクサス")) continue
        const actions: EffectAction[] = []
        for (const e of c.effects) if ("action" in e) collectActions(e.action, actions)
        for (const action of actions) {
            const key = `${c.type}:${JSON.stringify(action)}`
            if (seen.has(key)) continue
            seen.add(key)
            for (const interactive of [false, true]) {
                const s = game(`gw-a-${c.cardId}`, interactive)
                const walkers = (["p1", "p2"] as PlayerId[]).flatMap((pid) => [gw(s, pid, APOLLON, 5), gw(s, pid, OSIRIS, 4, true)])
                const before = walkers.map((w) => `${w.cores}/${w.isRested}`)
                // ネクサス自身が発生源の効果は、その個体が普通のネクサスとして場にいる（候補が空でないので、対話ありの候補の側で見る）
                const self = c.type === "magic" ? null : put(s, "p1", c.cardId, 5)
                put(s, "p2", VANILLA)
                ran++
                try {
                    resolveAction(s, "p1", self, structuredClone(action), undefined, c.colors, c.type, undefined, undefined, c.cardId)
                } catch (e) {
                    threw++
                    messages.add((e as Error).message.slice(0, 60))
                }
                const onField = new Set([...referencedNexuses(s.players.p1), ...referencedNexuses(s.players.p2)])
                const after = walkers.map((w) => `${w.cores}/${w.isRested}`)
                const asked = s.pendingChoice?.candidates.filter((id) => walkers.some((w) => w.instanceId === id)) ?? []
                if (walkers.some((w) => !onField.has(w) || w.waiting !== undefined) || after.join() !== before.join() || asked.length > 0) hits.push(`${c.cardId} ${JSON.stringify(action).slice(0, 120)}`)
            }
        }
    }
    console.log(`   動かした数: ${ran}（うち場面が合わず例外: ${threw}。${[...messages].join(" ／ ")}）`)
    assert(seen.size > 300 && threw * 20 < ran, "総当たりが空振りしていない（300種以上、例外は5%未満）")
    assert(hits.length === 0, `創界神ネクサスに効いたアクションが無い（${hits.length}件: ${hits.slice(0, 5).join(" ／ ")}）`)
}
{
    // 継続効果の側：場に出すだけで効くもの（ネクサスの効果を止める・ネクサスの Lv コストを上げる）を全部、相手に置く
    const bad: string[] = []
    let n = 0
    for (const c of CARDS) {
        const cont = c.effects.filter((e) => !("action" in e) && /nexus/i.test(JSON.stringify(e)))
        if (cont.length === 0 || c.type === "magic" || c.type === "brave") continue
        n++
        for (const phase of ["main", "attack"] as const) {
            const s = game(`gw-c-${c.cardId}`)
            s.phase = phase
            const low = gw(s, "p2", APOLLON, 0)
            const high = gw(s, "p2", OSIRIS, 4, true)
            s.players.p2.field.spirits.push(createInstance(VANILLA, 1, 1))
            put(s, "p1", c.cardId, 12)
            const src = effectSources(s, "p2")
            if (currentLevel(low).level !== 1 || currentLevel(high).level !== 2 || !src.includes(low) || !src.includes(high)) bad.push(c.cardId)
        }
    }
    assert(n > 50 && bad.length === 0, `ネクサスに触れる継続効果（${n}枚）で、Lv も発生源の扱いも変わらない（${bad.join("・")}）`)
}

console.log("=== (a') 効果を止める・守る・回復できない（Q632・Q6935・Q604） ===")
{
    const s = game("gw-stop")
    s.phase = "attack"
    const low = gw(s, "p2", APOLLON, 0)
    const nx = put(s, "p2", normalNexus, 0)
    put(s, "p1", "BS16-041", 3) // グリムの天使赤ずきん：アタックステップの間、相手の Lv1 のネクサスすべての効果は発揮されない
    assert(getCard("BS16-041").name === "グリムの天使赤ずきん" && !effectSources(s, "p2").includes(nx), "対照：普通のネクサスの効果は止まる")
    assert(effectSources(s, "p2").includes(low), "創界神ネクサスの効果は止まらない")
}
{
    // BS43-036「お互い、メインステップの間、コスト3のネクサス/マジックの効果は発揮されない」。創界神のコスト3の写しで見る
    const copy = { ...structuredClone(getCard(APOLLON)), cardId: "part1992-cost3", cost: 3 } as CardData
    CARD_DB.set(copy.cardId, copy)
    const s = game("gw-effectstop")
    put(s, "p2", "BS43-036", 6)
    const w = gw(s, "p1", copy.cardId, 0)
    const plain = CARDS.find((c) => c.type === "nexus" && c.nexusKind === "normal" && c.cost === 3 && c.effects.length > 0)!
    const nx = put(s, "p1", plain.cardId, 0)
    assert(!effectSources(s, "p1").includes(nx), "対照：コスト3の普通のネクサスの効果は止まる")
    refreshLevelAsOverrides(s)
    assert(effectSources(s, "p1").includes(w) && instanceSymbolUnits(w).flat().join() === "red", "場の創界神ネクサスは止まらない（赤としても扱う効果が残る）")
    CARD_DB.delete(copy.cardId)
}
{
    // 要塞皇オーディーン「ネクサスは破壊されない」。創界神を破壊できる効果は後の弾で出るので、破壊の入口で見る
    const s = game("gw-indestructible")
    const odin = put(s, "p1", "BS01-X04", 9)
    const nx = put(s, "p1", normalNexus, 0)
    const w = gw(s, "p1", LOLO, 0)
    assert(getCard("BS01-X04").name === "要塞皇オーディーン" && currentLevel(odin).level >= 2 && !destroyNexus(s, "p1", nx.instanceId), "対照：普通のネクサスは守られる")
    assert(destroyNexus(s, "p1", w.instanceId), "創界神ネクサスは守られない")
}
{
    const s = game("gw-refresh")
    put(s, "p1", "BS11-X04", 6) // 宝瓶神機アクア・エリシオン：リフレッシュステップで、相手のネクサスは回復できない
    const w = gw(s, "p2", APOLLON, 0, true)
    const nx = put(s, "p2", normalNexus, 0)
    nx.isRested = true
    s.turnPlayer = "p2"
    runTurnStart(s)
    assert(!w.isRested, "創界神ネクサスはリフレッシュステップで回復する（「ネクサスは回復できない」も受けない）")
    assert(nx.isRested, "対照：普通のネクサスは回復できない")
}

console.log("=== (b) 配置：コアを置けない・Lvコストを上げられても置ける（Q605・Q606） ===")
{
    const s = game("gw-place")
    const p = s.players.p1
    p.hand = [APOLLON, VANILLA]
    put(s, "p2", "BS31-017", 5) // 鎧闘鬼ラショウ（条件つきの Lv コスト+2。下で効く形にする）
    s.players.p2.soulCore = { zone: "trash" }
    s.players.p2.trashCores = 1
    refreshLevelAsOverrides(s)
    assert(summonMinCores(s, "p1", getCard(normalNexus)) === 2, "対照：普通のネクサスは Lv1 コストが2になる")
    assert(summonMinCores(s, "p1", getCard(APOLLON)) === 0 && summonLevels(s, "p1", getCard(APOLLON)).map((l) => l.level).join() === "1", "創界神ネクサスは0個のまま、出せるのは Lv1 だけ")
    assert(summonCoreOptions(s, "p1", getCard(APOLLON), 0).map((o) => o.cores).join() === "0", "効果で配置するときに選べる数も0個だけ")
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0, level: 2 }) !== null, "Lv2 を指定した配置は拒否する")
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0, cores: 1 }) !== null, "コアを置く配置は拒否する")
    assert(p.reserve === 10 && p.hand.length === 2, "拒否したときは何も減らない")
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "コアを置かない配置はできる")
    const w = p.field.grandwalkers[0]
    assert(w !== undefined && p.field.nexuses.length === 0 && w.cores === 0 && currentLevel(w).level === 1, "創界神の置き場にコア0・Lv1 で出る")
    assert(p.reserve === 8 && p.trashCores === 2, "コスト2をリザーブから払っただけ")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: w!.instanceId, direction: "add" }) !== null && w!.cores === 0, "メインステップにコアを置けない")
}

console.log("=== (b) 上のコアは支払い・移動・フィールドのコアの数に出てこない（Q607・Q608・Q609） ===")
{
    const s = game("gw-cores")
    const p = s.players.p1
    const w = gw(s, "p1", APOLLON, 5)
    p.reserve = 0
    p.hand = [VANILLA]
    const attempt = { ownerPid: "p1" as const, target: w, amount: 5, cause: "effect" as const, actorPid: "p2" as const }
    assert(coreRemovalAllowed(s, attempt) === 0 && coreRemovalAllowed(s, { ...attempt, cause: "cost", actorPid: "p1" }) === 0, "効果でも支払いでも取り除けない")
    assert(costSpendableField(s, "p1") === 0 && autoPayPlan(s, "p1", 1) === null, "払えるコアに数えない")
    assert(ownCoresTotal(s, "p1") === p.trashCores, "フィールドのコアの合計に数えない")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: w.instanceId, direction: "remove" }) !== null && w.cores === 5, "リザーブへ戻せない")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [{ instanceId: w.instanceId, count: 2 }] }) !== null && w.cores === 5, "召喚の支払いに使えない")
    p.reserve = 1
    p.soulCore = { zone: "reserve" }
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: w.instanceId, direction: "add", soulCore: true }) !== null, "[ソウルコア]も置けない（Q630）")
}

console.log("=== (b) ふつうの操作や、ネクサスにコアを置く効果では1個も増えない（Q605・Q630） ===")
{
    const s = game("gw-swap")
    const p = s.players.p1
    const w = gw(s, "p1", APOLLON, 5)
    const spirit = createInstance(VANILLA, 1, 2)
    p.field[fieldZoneOf(spirit.cardId)].push(spirit)
    p.soulCore = { zone: "instance", instanceId: spirit.instanceId }
    assert(handleAction(s, "p1", { type: "swapSoulCore", fromInstanceId: spirit.instanceId, toInstanceId: w.instanceId }) !== null && w.cores === 5, "スピリットの[ソウルコア]を、創界神のコアと交換できない")

    // 「ネクサスにコアを置く」と書かれた全カードの効果を、創界神だけがいる場・普通のネクサスもいる場の両方で解決する
    const placers = CARDS.filter((c) => c.nexusKind !== "grandwalker" && /ネクサス(1つ|すべて)?に置/.test(c.effect ?? ""))
    let placed = 0
    const tried: string[] = []
    const leaked: string[] = []
    const visit = (node: unknown, found: EffectAction[]): void => {
        if (typeof node !== "object" || node === null) return
        if ((node as { type?: string }).type === "placeCores") found.push(node as EffectAction)
        for (const v of Object.values(node)) visit(v, found)
    }
    for (const c of placers) {
        const found: EffectAction[] = []
        visit(c.effects, found)
        for (const action of found) for (const withNexus of [false, true]) {
            const t = game(`gw-place-${c.cardId}`)
            const q = t.players.p1
            const god = gw(t, "p1", APOLLON, 1)
            const self = createInstance(c.cardId, 1, 1)
            if (c.type === "nexus") q.field[fieldZoneOf(self.cardId)].push(self)
            else q.field[fieldZoneOf(self.cardId)].push(self)
            const plain = createInstance("BS01-098", 1, 0)
            if (withNexus) q.field[fieldZoneOf(plain.cardId)].push(plain)
            q.reserve = 5
            resolveAction(t, "p1", self, action)
            tried.push(c.cardId)
            if (god.cores !== 1) leaked.push(c.cardId)
            if (plain.cores > 0) placed++
        }
    }
    assert(placed > 5, `対照：同じ効果で、普通のネクサスには置ける（${placed}通り）`)
    assert(tried.length > 30 && leaked.length === 0, `「ネクサスにコアを置く」効果 ${tried.length}通りで、創界神のコアは増えない（増えた: ${leaked.join(" ")}）`)
}

console.log("=== (c) 離れるとき、コアは全部ボイドへ（Q629） ===")
{
    const ways: [string, (s: GameState, id: string) => void, (s: GameState) => string[]][] = [
        ["破壊", (s, id) => void destroyNexus(s, "p1", id), (s) => s.players.p1.trashCards],
        ["消滅", (s, id) => vanishNexus(s, "p1", id), (s) => s.players.p1.trashCards],
        ["手札", (s, id) => returnNexusToHand(s, "p1", id), (s) => s.players.p1.hand],
        ["デッキの下", (s, id) => returnNexusToDeckBottom(s, "p1", id), (s) => s.players.p1.deck.slice(-1)],
        ["デッキの上", (s, id) => returnNexusToDeckTop(s, "p1", id), (s) => s.players.p1.deck.slice(0, 1)],
    ]
    for (const [name, leave, dest] of ways) {
        for (const cardId of [APOLLON, normalNexus]) {
            const s = game(`gw-leave-${name}`)
            const p = s.players.p1
            const w = gw(s, "p1", cardId, 5)
            const other = gw(s, "p1", OSIRIS, 4)
            const trashCores = p.trashCores
            leave(s, w.instanceId)
            const gained = cardId === APOLLON ? 0 : 5
            assert(!referencedNexuses(p).includes(w) && dest(s).includes(cardId) && p.reserve === 10 + gained && p.trashCores === trashCores, `${name}：${getCard(cardId).name}のコア5個は${gained === 0 ? "ボイドへ" : "リザーブへ（対照）"}`)
            assert(p.field.grandwalkers.includes(other) && other.cores === 4, `${name}：もう1枚の創界神ネクサスは残る`)
        }
    }
}
{
    // [ソウルコア]はボイドへ行けないので、リザーブへ（SOULCORE.md §1）
    const s = game("gw-leave-soul")
    const p = s.players.p1
    const w = gw(s, "p1", APOLLON, 3)
    w.soulCoreOn = true
    p.soulCore = { zone: "instance", instanceId: w.instanceId }
    destroyNexus(s, "p1", w.instanceId)
    assert(p.reserve === 11 && s.players.p1.soulCore?.zone === "reserve", "[ソウルコア]だけリザーブへ、残りはボイドへ")
}

console.log("=== 数える・いる・誘発ではネクサス（Q618・Q635） ===")
{
    const s = game("gw-count")
    s.phase = "attack"
    const f = put(s, "p1", "EX026", 5) // 自分のネクサスが1つ以上いる間 BP+5000
    const base = effectiveBp(s, "p1", f)
    gw(s, "p1", LOLO, 0)
    assert(effectiveBp(s, "p1", f) === base + 5000, "「自分のネクサスがいる間」は創界神ネクサスで満たす")
}
{
    const s = game("gw-deployed")
    const p = s.players.p1
    const canary = put(s, "p1", "BS09-050", getCard("BS09-050").levels.find((l) => l.level === 2)!.cores) // 歌姫カナリー：自分のネクサスが配置されたとき、ボイドからコア1個を自身に
    const lv = currentLevel(canary).level
    const cores = canary.cores
    p.hand = [LOLO]
    assert(lv === 2 && handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null && canary.cores === cores + 1, "「ネクサスが配置されたとき」は出る")
    const w = p.field.grandwalkers[0]!
    assert(findInstanceAnywhere(s, w.instanceId) === w, "個体を探す関数で見つかる")
}
{
    const s = game("gw-exhausted")
    s.phase = "attack"
    const bison = put(s, "p1", "BS30-039", 5) // バルカンバイソン：【強襲】でネクサスが疲労したとき2枚ドロー→1枚破棄
    assert(getCard("BS30-039").name === "バルカンバイソン", "前提")
    const w = gw(s, "p1", LOLO, 0)
    const hand = s.players.p1.hand.length
    exhaustNexus(s, "p1", w, { kind: "cost", actorPid: "p1", sourceType: "spirit", sourceInstanceId: bison.instanceId, kyoshu: true })
    assert(w.isRested && s.players.p1.hand.length === hand + 1, "「ネクサスが疲労したとき」は出る（神技・後の弾の効果が疲労の入口を通るとき）")
}

console.log("=== 画面へ送る盤面・点検用の盤面 ===")
{
    const s = game("gw-view")
    const w = gw(s, "p2", APOLLON, 5)
    const v = viewFor(s, { kind: "player", pid: "p1" })
    assert(v.players.p2.field.grandwalkers.map((x) => x.instanceId).join() === w.instanceId && v.players.p2.field.nexuses.length === 0, "相手の創界神ネクサスが別の欄で届く")
    assert(applyDebugBoard(s, { players: { p1: { field: { grandwalkers: [{ cardId: OSIRIS }, { cardId: APOLLON, cores: 5 }] } } } }) === null, "点検用の盤面に置ける")
    assert(s.players.p1.field.grandwalkers.map((x) => x.cores).join() === "0,5", "コアの数は、書かなければ0個")
    assert(applyDebugBoard(s, { players: { p1: { field: { nexuses: [{ cardId: OSIRIS }] } } } }) !== null, "普通のネクサスの置き場に創界神は置けない")
}

console.log("=== 神シンボル ===")
{
    const s = game("gw-symbol")
    const p = s.players.p1
    const dream = getCard("BS44-091") // ドリームスノー：コスト3・軽減［白・神］
    assert(dream.reduction.join() === "white,god", "前提：軽減が白と神")
    const lolo = gw(s, "p1", LOLO, 0)
    assert(countSymbols(p, ["god"]) === 1 && effectiveCost(s, "p1", dream) === 2, "神の軽減を1つ満たす")
    assert(ownSymbolColorCount(p) === 0 && instanceSymbolUnits(lolo).length === 0 && !ownFieldOnlySymbolColor(s, "p1", "white"), "神シンボルは色を持たない")
    assert(effectiveCost(s, "p1", getCard(APOLLON)) === 2, "色の軽減（赤）は満たさない")
    p.field.grandwalkers = []
    const arte = gw(s, "p1", "BS44-X09", 0) // 創界神アルテミス：白としても扱う
    assert(effectiveCost(s, "p1", dream) === 2, "白としても扱う神シンボル1つで、白と神の両方は満たせない")
    assert(instanceSymbolUnits(arte).flat().join() === "white" && ownSymbolColorCount(p) === 1, "色としては白1色")
    gw(s, "p1", LOLO, 0)
    assert(effectiveCost(s, "p1", dream) === 1, "神だけのシンボルと合わせると両方満たす（割り当てを取り違えない）")
    p.field.grandwalkers = []
    gw(s, "p1", OSIRIS, 0)
    assert(effectiveCost(s, "p1", getCard(APOLLON)) === 2 && effectiveCost(s, "p1", getCard(OSIRIS)) === 1, "紫としても扱うシンボルは、紫の軽減だけを満たす")
}

console.log("=== 軽減［神］を持つカードの効果 ===")
{
    const s = game("gw-zato")
    s.phase = "attack"
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [VANILLA]
    const zato = put(s, "p1", "BS44-062", 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: zato.instanceId }) === null, "ザトウでアタック")
    assert(zato.cores === 2 && s.players.p1.hand.length === 1, "1枚ドロー→スピリットカードを破棄→ボイドからコア1個")
}
{
    const s = game("gw-zato-magic")
    s.phase = "attack"
    s.players.p1.deck = ["BS44-091", VANILLA, VANILLA]
    s.players.p1.hand = []
    const zato = put(s, "p1", "BS44-062", 1)
    handleAction(s, "p1", { type: "attack", instanceId: zato.instanceId })
    assert(zato.cores === 1 && s.players.p1.trashCards.includes("BS44-091"), "破棄したのがマジックカードなら増えない")
}

{
    const s = game("gw-dream")
    const p = s.players.p1
    p.hand = ["BS44-091"]
    const small = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", "BS01-X04", 9)
    const mine = put(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p2", small) <= 7000 && effectiveBp(s, "p2", big) > 7000, "前提：相手に BP7000 以下と、それより大きいスピリット")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ドリームスノーを使用")
    assert(!s.players.p2.field.spirits.includes(small) && s.players.p2.hand.length === 4, "BP7000 以下の相手のスピリットは手札に戻る")
    assert(s.players.p2.field.spirits.includes(big) && p.field.spirits.includes(mine), "BP の大きい相手と、自分のスピリットは残る")
}

console.log("=== データの検査が、種類と《神託》の書き間違いを拾う ===")
{
    const issuesOf = (patch: Record<string, unknown>) => validateCards([{ ...structuredClone(getCard(LOLO)), ...patch } as CardData]).map((i) => i.message).join()
    assert(!/nexusKind|oracle|coreLimit/.test(issuesOf({})), "正しいデータは通る")
    assert(/nexusKind/.test(issuesOf({ nexusKind: "normal" })), "系統「創界神」なのに normal")
    assert(/oracle.limit/.test(issuesOf({ oracle: { targets: [{ cardType: "spirit", cost: { min: 3 } }], limit: null } })), "「ターンに1回」の書き忘れ")
    assert(/コストが違う/.test(issuesOf({ oracle: { targets: [{ cardType: "spirit" }], limit: { per: "turn", on: ["summonOrKourin"] } } })), "「コスト3以上」の書き忘れ")
    assert(/coreLimit/.test(issuesOf({ coreLimit: 6 })), "書いていない上限")
}

console.log("=== field.nexuses を読む所が、docs/design/GRANDWALKER_SITES.md の表と合う ===")
{
    const root = path.resolve(__dirname, "../..")
    const now = new Map<string, number>()
    for (const dir of ["shared", "server", "public/src"]) {
        for (const f of fs.readdirSync(path.join(root, dir), { recursive: true, encoding: "utf-8" })) {
            if (!f.endsWith(".ts")) continue
            const file = `${dir}/${f}`
            const code = fs.readFileSync(path.join(root, file), "utf-8").split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "")).join("\n")
            const n = code.match(/\.nexuses\b/g)?.length ?? 0
            if (n > 0) now.set(file, n)
        }
    }
    const section = fs.readFileSync(path.join(root, "docs/design/GRANDWALKER_SITES.md"), "utf-8").split("## 読む所の数")[1]!.split("\n## ")[0]!
    const table = new Map([...section.matchAll(/^\| `([^`]+)` \| (\d+) \|$/gm)].map((m) => [m[1]!, Number(m[2])]))
    const diff = [...new Set([...now.keys(), ...table.keys()])].filter((f) => now.get(f) !== table.get(f)).map((f) => `${f}: 表${table.get(f) ?? 0}→今${now.get(f) ?? 0}`)
    assert(table.size > 0 && diff.length === 0, `創界神ネクサスを足すかを決めずに .nexuses を読む所が増減していない（決めたら表の数を直す）${diff.join("・")}`)
}

console.log("すべてのチェックに合格しました 🎉（part1992）")
