// smoke パート1484（#1357 PROMO15 u06：F8 破壊した個体のBP・シンボルの内訳を引数で運んで追加する軸）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolMarks } from "../../shared/rules/symbols"

const ASHURA = "SJ15-09" // 戦極アシュラドラゴン（赤・Lv1:1/5000・シンボル赤1）
const HOST = "BS34-039" // 源氏八騎 八龍（白・Lv2:3/16000・シンボル白2）
const BRAVE = "BS10-071" // フェンリルキャノンType-B（白ブレイヴ・合体BP+3000・シンボル白1）
const VANILLA = "BS01-002"

assert(getCard(ASHURA).name === "戦極アシュラドラゴン", "ASHURAは戦極アシュラドラゴン")
assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = false
    enableSoulCore(s)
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

function ashuraAction() {
    const e = getCard(ASHURA).effects.find((x) => x.id === "SJ15-09-e1")
    if (!e || !("action" in e)) throw new Error("SJ15-09-e1 が無い")
    return e.action
}

console.log("=== 1. 合体スピリットを破壊し、その時点のBP（合体分込み）とシンボルすべて（内訳）を追加する ===")
{
    const s = game("1357-f8-combined")
    const self = put(s, "p1", ASHURA, 2) // Lv1 BP5000（コア2個のうち1個がソウルコア）
    self.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: self.instanceId }
    const host = put(s, "p1", HOST, 3) // Lv2 BP16000・シンボル白2
    const brave = createInstance(BRAVE, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", host) === 19000, "破壊前：合体スピリットのBPは16000+3000=19000")
    assert(instanceSymbolMarks(host).join() === "white,white,white", "破壊前：シンボルは白3つ（合体ブレイヴ分込み）")
    s.battle = { attackerInstanceId: self.instanceId, blockerInstanceId: null, directed: false }

    resolveAction(s, "p1", self, ashuraAction())

    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === host.instanceId), "合体スピリットは破壊された")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコアはトラッシュへ置かれた")
    assert(effectiveBp(s, "p1", self) === 5000 + 19000, "このバトルの間、破壊した時点のBP19000が追加される")
    assert(instanceSymbolMarks(self).join() === "red,white,white,white", "シンボルすべてが内訳どおり（白3つ）追加される")
}

console.log("=== 2. 自身を選んで破壊したら、追加先が無いので何も起きない（確定裁定） ===")
{
    const s = game("1357-f8-self")
    const self = put(s, "p1", ASHURA, 2)
    self.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: self.instanceId }
    s.battle = { attackerInstanceId: self.instanceId, blockerInstanceId: null, directed: false }

    resolveAction(s, "p1", self, ashuraAction())

    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === self.instanceId), "自身は破壊された")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコアはトラッシュへ置かれた")
    assert(!s.timedEffects.some((r) => r.target.kind === "instance" && r.target.instanceId === self.instanceId), "追加の記録は置かれない")
}

console.log("=== 3. 対話あり：破壊する個体の選択で中断し、答えて再開してもBPとシンボルが追加される ===")
{
    const s = game("1357-f8-interactive")
    s.interactiveTargets = true
    const self = put(s, "p1", ASHURA, 2)
    self.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: self.instanceId }
    const host = put(s, "p1", HOST, 3) // Lv2 BP16000・シンボル白2
    put(s, "p1", VANILLA, 1) // 選択肢を2つ以上にして選択待ちを立てる
    s.battle = { attackerInstanceId: self.instanceId, blockerInstanceId: null, directed: false }

    resolveAction(s, "p1", self, ashuraAction())
    assert(s.pendingChoice !== null, "破壊する個体の選択待ちで中断する")
    // 選択に答えて再開する（後続の確認が出たら先頭の選択肢で答える）
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const err = pc.kind === "target"
            ? act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates.includes(host.instanceId) ? host.instanceId : pc.candidates[0]! })
            : act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        assert(err === null, `選択への応答が通る（${pc.kind}）`)
    }
    assert(s.pendingChoice === null, "選択待ちが解消した")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === host.instanceId), "選んだ個体は破壊された")
    assert(effectiveBp(s, "p1", self) === 5000 + 16000, "中断をまたいでも破壊した時点のBP16000が追加される")
    assert(instanceSymbolMarks(self).join() === "red,white,white", "中断をまたいでもシンボルの内訳（白2つ）が追加される")
}
