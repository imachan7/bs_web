// smoke パート2317（BS50-X02・X04・X05・X07。docs/design/REST_PARTS_gw9.md・BS50_PLAN_gw・BS50_QA の Q7986〜Q8005・Q20709）
import { assert, autoPickTarget, createGame, createInstance, enableSoulCore, getCard, handleAction, placeBurst, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { grandwalkerSkillCost } from "../../shared/rules/grandwalker"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

const X02 = "BS50-X02"
const X04 = "BS50-X04"
const X05 = "BS50-X05"
const X07 = "BS50-X07"
const ROGAN = "BS10-015" // ローガン（紫・コスト3・魔影・バニラ）
const PALADIN = "BS05-015" // フォールンパラディン（紫・コスト5・魔影・バニラ）
const VANILLA = "BS01-002"
const YELLOW = "BS02-049" // ピヨン（黄シンボルのバニラ）
const GW_PURPLE = "BS44-X08" // 創界神オシリス
const APOLLON = "BS44-X07" // 創界神アポローン（赤・【神技：2】）
const ZEUS = "BS46-X09" // 創界神ゼウス（【神技：3/5】）
const SHIELD_GW = "BS44-CP02"
const NEXUS = "BS05-060" // 茨の決戦地（緑のネクサス）
const LOCKED = "X007" // 天地神龍ガイ・アスラ（コアを取り除けない）
const ARMOR_W = "BS03-044" // 鋼人スルト（Lv1【装甲：赤/白】）
const MOLOCH = "BS31-046" // モロクリザード（白・コスト6・甲竜・バニラ）
const DUAL = "BS10-007" // デュアルド（古竜・コスト5）
const RED_AVATAR = "BS48-001" // アバタードラゴン・レッド（古竜・創造・コスト3）
const ARMOR_P = "BS04-034" // ヴィゾフニル（【装甲：紫】）
const KABUDO = "BS49-034" // 凸騎士カブドルム（アタック時：このターンの間、相手は[ソウルコア]をトラッシュに置けない）
const WALL = "BS01-144" // サイレントウォール
const IMMUNE_BURST = "BS43-071" // セットしているこのカードは一切の効果を受けない
const CURSE = "BS14-096" // 冥皇封滅呪（ライフ減少後バースト：疲労状態のコスト5以下を破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    const is = (id: string, name: string) => assert(getCard(id).name === name, `${id}は${name}`)
    is(X02, "月魄鬼神スメラギンガ"); is(X04, "維持神龍トリヴィ・クラマ"); is(X05, "妖戒帝エンオウ"); is(X07, "三龍宝剣 エンシェントキャリバー")
    is(ROGAN, "ローガン"); is(PALADIN, "フォールンパラディン"); is(GW_PURPLE, "創界神オシリス"); is(APOLLON, "創界神アポローン"); is(ZEUS, "創界神ゼウス")
    is(ARMOR_P, "ヴィゾフニル"); is(KABUDO, "凸騎士カブドルム"); is(LOCKED, "天地神龍ガイ・アスラ"); is(ARMOR_W, "鋼人スルト"); is(MOLOCH, "モロクリザード"); is(DUAL, "デュアルド"); is(RED_AVATAR, "アバタードラゴン・レッド")
    is(WALL, "サイレントウォール"); is(CURSE, "冥皇封滅呪"); is(YELLOW, "ピヨン"); is(NEXUS, "茨の決戦地")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    const zone = card.type === "nexus" ? (card.nexusKind === "grandwalker" ? "grandwalkers" : "nexuses") : "spirits"
    s.players[pid].field[zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const ok = (e: string | null, what: string) => assert(e === null, `${what}${e === null ? "" : `（${e}）`}`)

// 選択待ちに答え切る。pick が返した option / instanceId を優先し、無ければ先頭（任意の確認は「する」側）
function drain(s: GameState, pick: (prompt: string, options: string[]) => string | null | undefined = () => undefined): string[] {
    const seen: string[] = []
    for (let i = 0; s.pendingChoice && i < 30; i++) {
        const p = s.pendingChoice
        seen.push(`${p.prompt}｜${(p.options ?? []).join("/")}`)
        const chosen = pick(p.prompt, p.options ?? [])
        const id = autoPickTarget(p)
        const action =
            chosen === null ? { type: "resolveChoice" as const }
            : chosen !== undefined ? { type: "resolveChoice" as const, option: chosen }
            : id !== undefined ? { type: "resolveChoice" as const, instanceId: id }
            : p.options?.length ? { type: "resolveChoice" as const, option: p.options[0]! }
            : p.cardIndices?.length ? { type: "resolveChoice" as const, cardIndex: p.cardIndices[0]! }
            : { type: "resolveChoice" as const }
        ok(handleAction(s, p.pid, action), `選択に答える（${p.prompt}）`)
    }
    return seen
}

function closeFlash(s: GameState) {
    for (let i = 0; s.isFlashTiming && s.battle && !s.pendingChoice && i < 10; i++) ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "パス")
}

function attack(s: GameState, inst: { instanceId: string }) {
    s.phase = "attack"
    ok(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }), "アタック")
}

function takeLife(s: GameState, pick?: Parameters<typeof drain>[1]): string[] {
    closeFlash(s)
    ok(handleAction(s, "p2", { type: "takeLife" }), "ライフで受ける")
    const seen = drain(s, pick)
    closeFlash(s)
    return [...seen, ...drain(s, pick)]
}

function block(s: GameState, blocker: { instanceId: string }, pick?: Parameters<typeof drain>[1]): string[] {
    closeFlash(s)
    ok(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }), "ブロック")
    const seen = drain(s, pick)
    closeFlash(s)
    return [...seen, ...drain(s, pick)]
}

console.log("=== X02-1: 魔影の破壊で手札から召喚できる／系統なしでは出ない ===")
for (const [victim, expected] of [[ROGAN, true], [VANILLA, false]] as const) {
    const s = game(`x02-1-${victim}`, true)
    s.players.p1.hand = [X02]
    const atk = put(s, "p1", victim, 1)
    const big = put(s, "p2", PALADIN, 6)
    attack(s, atk)
    drain(s)
    block(s, big)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === X02) === expected, `${getCard(victim).name}の破壊後の召喚=${expected}`)
}

interface Board02 { opp?: { soul?: "reserve" | "trash" | "vanillaHost" | "nexusHost" | "locked" | "armor" }; gwCores?: number; yellow?: boolean; interactive?: boolean; vulture?: boolean }
function x02(seed: string, o: Board02 = {}) {
    const s = game(seed, o.interactive === true)
    enableSoulCore(s)
    const me = put(s, "p1", X02, 1)
    const gw = put(s, "p1", GW_PURPLE, o.gwCores ?? 3)
    if (o.yellow !== false) put(s, "p1", YELLOW, 1)
    const a = put(s, "p2", PALADIN, 3)
    const b = put(s, "p2", ROGAN, 2)
    const soul = o.opp?.soul ?? "reserve"
    let host: ReturnType<typeof put> | undefined
    if (soul === "trash") {
        s.players.p2.soulCore = { zone: "trash" }
        s.players.p2.reserve -= 1
        s.players.p2.trashCores += 1
    } else if (soul !== "reserve") {
        host = put(s, "p2", soul === "vanillaHost" ? VANILLA : soul === "nexusHost" ? NEXUS : soul === "armor" ? ARMOR_P : LOCKED, soul === "nexusHost" ? 2 : 1)
        host.soulCoreOn = true
        s.players.p2.soulCore = { zone: "instance", instanceId: host.instanceId }
    }
    if (o.vulture) {
        const k = put(s, "p1", KABUDO, 3)
        attack(s, k)
        drain(s)
        takeLife(s)
    }
    const cores = () => [...s.players.p2.field.spirits, ...s.players.p2.field.nexuses].filter((i) => i !== host).reduce((n, i) => n + i.cores, 0)
    const before = { cores: cores(), reserve: s.players.p2.reserve, trash: s.players.p2.trashCores }
    attack(s, me)
    const seen = drain(s)
    return { s, me, gw, a, b, host, cores, before, seen }
}

console.log("=== X02-3: 2個置くと[ソウルコア]をトラッシュ・コア3個除去・黄でブロックされない（Q7986） ===")
for (const interactive of [false, true]) {
    const r = x02(`x02-3-${interactive}`, { interactive })
    assert(r.gw.cores === 1 && r.me.cores === 3, "創界神のコア2個がこのスピリットへ")
    assert(r.s.players.p2.soulCore?.zone === "trash" && r.s.players.p2.trashCores === r.before.trash + 1, "相手の[ソウルコア]がトラッシュへ")
    assert(r.cores() === r.before.cores - 3 && r.s.players.p2.reserve === r.before.reserve - 1 + 3, "相手のフィールドのコア3個がリザーブへ")
    closeFlash(r.s)
    const left = r.s.players.p2.field.spirits[0]!
    assert(handleAction(r.s, "p2", { type: "block", instanceId: left.instanceId }) !== null, "ブロックされない")
}
{
    const r = x02("x02-3-noyellow", { yellow: false })
    closeFlash(r.s)
    assert(handleAction(r.s, "p2", { type: "block", instanceId: r.s.players.p2.field.spirits[0]!.instanceId }) === null, "黄シンボルが無ければブロックできる")
}
console.log("=== Q7987・Q7988: 1個だけは置けるが「そうしたとき」以降は無い ===")
{
    const r = x02("x02-q7987", { gwCores: 1 })
    assert(r.gw.cores === 0 && r.me.cores === 2, "1個は置ける")
    assert(r.s.players.p2.soulCore?.zone === "reserve" && r.cores() === r.before.cores, "[ソウルコア]もコア3個も動かない")
    closeFlash(r.s)
    assert(handleAction(r.s, "p2", { type: "block", instanceId: r.s.players.p2.field.spirits[0]!.instanceId }) === null, "ブロックされないも付かない")
}
console.log("=== X02: [ソウルコア]の場所（スピリット上は消滅・ネクサス上・トラッシュ・守り） ===")
{
    const v = x02("x02-host", { opp: { soul: "vanillaHost" } })
    assert(v.s.players.p2.soulCore?.zone === "trash" && !v.s.players.p2.field.spirits.some((i) => i === v.host), "スピリット上の[ソウルコア]を取り、0個で消滅")
    const n = x02("x02-nexus", { opp: { soul: "nexusHost" } })
    assert(n.s.players.p2.soulCore?.zone === "trash", "ネクサス上の[ソウルコア]も取る")
    const t = x02("x02-trash", { opp: { soul: "trash" } })
    assert(t.s.players.p2.trashCores === t.before.trash && t.cores() === t.before.cores - 3, "トラッシュにあるときは何もせず、コア3個は取る")
    const l = x02("x02-locked", { opp: { soul: "locked" } })
    assert(l.s.players.p2.soulCore?.zone === "instance" && l.host!.cores === 1, "コアを取り除けないスピリット上の[ソウルコア]は残る")
    const vu = x02("x02-vulture", { opp: { soul: "vanillaHost" }, vulture: true })
    assert(vu.s.players.p2.soulCore?.zone !== "trash" && vu.s.log.some((l) => JSON.stringify(l).includes("トラッシュに置けなかった")), "[ソウルコア]をトラッシュに置けない効果があれば置かない")
    const ar = x02("x02-armor", { opp: { soul: "armor" } })
    assert(ar.s.players.p2.soulCore?.zone === "instance" && ar.host!.cores === 1, "【装甲：紫】のスピリット上の[ソウルコア]は残る")
}

console.log("=== X04-1: 神煌臨して回復（スピリットを戻す） ===")
function x04Kourin(seed: string, host: string, rested: boolean) {
    const s = game(seed, true)
    enableSoulCore(s)
    s.players.p1.hand = [X04]
    const me = put(s, "p1", host, 4)
    const opp = put(s, "p2", PALADIN, 1)
    const atk = put(s, "p1", VANILLA, 1)
    attack(s, rested ? me : atk)
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId })
    const seen = err === null ? drain(s) : []
    return { s, me, opp, err, seen }
}
{
    const a = x04Kourin("x04-k", MOLOCH, true)
    ok(a.err, "甲竜コスト6へ煌臨")
    assert(a.s.players.p1.field.spirits.some((i) => i.cardId === X04 && !i.isRested), "煌臨時に回復した")
    assert(a.s.players.p2.hand.includes(PALADIN), "相手のスピリットが手札へ")
    const b = x04Kourin("x04-k-unrested", MOLOCH, false)
    ok(b.err, "回復状態のスピリットへも煌臨はできる")
    assert(b.s.players.p2.field.spirits.length === 1, "回復状態なら戻すことで発揮できない（部品の文書の読み）")
    const c = x04Kourin("x04-k-nofam", PALADIN, true)
    assert(c.err !== null, "甲竜でないスピリットへは煌臨できない")
}

console.log("=== X04-2: アタック時の2択（バーストは公開して手札へ。Q8000）・転神は戻せない（Q7998）・装甲は戻せる（Q7997） ===")
function x04Attack(seed: string, setup: (s: GameState) => void, pick?: Parameters<typeof drain>[1]) {
    const s = game(seed, true)
    const me = put(s, "p1", X04, 5)
    setup(s)
    attack(s, me)
    const seen = drain(s, pick)
    return { s, me, seen }
}
{
    const burst = x04Attack("x04-burst", (s) => { put(s, "p2", PALADIN, 1); placeBurst(s, "p2", CURSE) }, (_p, o) => o.find((x) => x.includes("バースト")))
    assert(burst.seen.some((x) => x.includes("相手のスピリット1体を手札に戻す/相手のバースト1つを手札に戻す")), "両方できるときは2択")
    assert(burst.s.players.p2.burst === null && burst.s.players.p2.hand.includes(CURSE) && !burst.me.isRested, "バーストを手札に戻して回復")
    assert(burst.s.log.some((l) => JSON.stringify(l).includes("冥皇封滅呪")), "戻したバーストは公開")
    assert(burst.s.players.p2.field.spirits.length === 1, "スピリットは戻さない")
    const sp = x04Attack("x04-armor", (s) => { put(s, "p2", ARMOR_W, 1) })
    assert(sp.s.players.p2.hand.includes(ARMOR_W) && !sp.me.isRested, "【装甲：白】持ちも戻して回復")
    const immune = x04Attack("x04-immune-burst", (s) => placeBurst(s, "p2", IMMUNE_BURST))
    assert(immune.s.players.p2.burst === null && immune.s.players.p2.hand.includes(IMMUNE_BURST) && !immune.me.isRested, "Q7997: 効果を受けないバーストも戻して回復")
    for (const [seed, setup] of [["burst", (s: GameState) => placeBurst(s, "p2", CURSE)], ["spirit", (s: GameState) => { put(s, "p2", PALADIN, 1) }]] as const) {
        const locked = x04Attack(`x04-cantrefresh-${seed}`, (s) => { setup(s); s.players.p1.field.spirits.find((x) => x.cardId === X04)!.noRefreshUntilOwnEndSteps = 1 })
        assert(!locked.me.isRested, "Q7997: 「回復できない」効果では防げない")
    }
    // 同じ「防げない」の文を持つ BS50-046 も、装甲持ちで代価を払える
    const g = game("bs50-046-armor", true)
    const jet = put(g, "p1", "BS50-046", 2)
    put(g, "p2", ARMOR_W, 1)
    attack(g, jet)
    drain(g)
    assert(g.players.p2.hand.includes(ARMOR_W) && jet.cores === 3, "【装甲：白】持ちを戻してコアを置く")
    const none = x04Attack("x04-none", () => {})
    assert(none.seen.length === 0 && none.me.isRested, "どちらも無ければ聞かない")
    const no = x04Attack("x04-decline", (s) => { put(s, "p2", PALADIN, 1) }, () => null)
    assert(no.me.isRested && no.s.players.p2.field.spirits.length === 1, "任意なので断れる")
    let gwId = ""
    const ten = x04Attack("x04-tenshin", (s) => {
        const gw = put(s, "p2", APOLLON, 5)
        gw.tenshin = { bp: 5000, until: "turn" }
        gwId = gw.instanceId
        refreshLevelAsOverrides(s)
    })
    assert(ten.me.isRested && ten.s.players.p2.field.grandwalkers.some((g) => g.instanceId === gwId), "Q7998: 転神した創界神は戻せない")
}
{
    const s = game("x04-armor3")
    const lv3 = put(s, "p1", X04, 5)
    const lv2 = put(s, "p1", X04, 3)
    const resists = (inst: typeof lv3, color: "red" | "white" | "purple" | "yellow" | "blue") =>
        boardResistanceAgainst(s, "p1", inst, { op: "destroy", scope: "area", actorPid: "p2", sourceType: "spirit", sourceColors: [color] }) !== null
    for (const color of ["red", "white", "yellow", "blue"] as const) assert(resists(lv3, color), `Lv3は${color}の重装甲`)
    assert(!resists(lv3, "purple") && !resists(lv2, "red"), "紫・Lv2は無い")
}

console.log("=== X05-1: ライフを減らしたバトルの終了時に召喚（Q8002） ===")
const isAsk = (p: string) => p.includes("妖戒帝エンオウ") && p.includes("召喚しますか")
function x05(seed: string, attacker: string, setup: (s: GameState) => void = () => {}) {
    const s = game(seed, true)
    s.players.p1.hand = [X05]
    const atk = put(s, "p1", attacker, 1)
    const gw = put(s, "p1", GW_PURPLE, 3)
    const opp = put(s, "p2", PALADIN, 6)
    setup(s)
    attack(s, atk)
    drain(s)
    return { s, atk, gw, opp }
}
const summonedX05 = (s: GameState) => s.players.p1.field.spirits.some((x) => x.cardId === X05)
{
    const r = x05("x05-ok", ROGAN)
    const seen = takeLife(r.s)
    assert(seen.some(isAsk) && summonedX05(r.s), "魔影がライフを減らした→召喚")
    assert(r.s.players.p1.field.spirits.find((x) => x.cardId === X05)!.cores === 2, "X05-3: 召喚時に創界神のコア1個をこのスピリットに置いた")
    assert(r.s.log.some((l) => JSON.stringify(l).includes("フォールンパラディンは、このターンの間ブロックができない")), "相手のスピリット1体はブロックできない")
}
{
    const r = x05("x05-block", ROGAN)
    block(r.s, r.opp)
    assert(!summonedX05(r.s), "ブロックされてライフが減らなければ出ない")
    const sv = x05("x05-block-survive", ROGAN)
    sv.atk.cores = 6
    sv.opp.cores = 1
    block(sv.s, sv.opp)
    assert(sv.s.players.p1.field.spirits.some((x) => x.cardId === ROGAN) && !summonedX05(sv.s), "生き残ってもライフを減らしていなければ出ない")
    const n = x05("x05-nofam", VANILLA)
    takeLife(n.s)
    assert(!summonedX05(n.s), "系統の無いスピリットでは出ない")
    const q = x05("x05-q8002", ROGAN, (s) => placeBurst(s, "p2", CURSE))
    const seen = takeLife(q.s)
    assert(!q.s.players.p1.field.spirits.some((x) => x.cardId === ROGAN), "バーストでアタッカーが離れた")
    assert(!seen.some(isAsk) && !summonedX05(q.s), "Q8002: 離れていたら出ない")
}
console.log("=== X05-1: ターンに1回（断った分は数えない） ===")
{
    const r = x05("x05-once", ROGAN)
    takeLife(r.s, (p) => (isAsk(p) ? null : undefined))
    assert(!summonedX05(r.s), "断った")
    const second = put(r.s, "p1", ROGAN, 1)
    attack(r.s, second)
    drain(r.s)
    takeLife(r.s)
    assert(summonedX05(r.s), "断った分は数えず、次のバトルで召喚できる")
    r.s.players.p1.hand.push(X05)
    const third = put(r.s, "p1", ROGAN, 1)
    attack(r.s, third)
    drain(r.s)
    assert(!takeLife(r.s).some(isAsk), "同じターンの2回目は聞かない")
}
console.log("=== X05-3: 紫シンボルでアタックステップを終了できない（Q8005）・コアを置かなければ付かない（Q8004） ===")
for (const place of [true, false]) {
    const s = game(`x05-wall-${place}`, true)
    const me = put(s, "p1", X05, 1)
    put(s, "p1", ROGAN, 1)
    put(s, "p1", GW_PURPLE, place ? 3 : 0)
    put(s, "p2", PALADIN, 6)
    s.players.p2.hand = [WALL]
    attack(s, me)
    drain(s)
    ok(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }), "サイレントウォール")
    drain(s)
    takeLife(s)
    assert((s.phase === "attack") === place, place ? "アタックステップは終了しない" : "Q8004: コアを置かなければ終了する")
}
// Q8005：先に予約されたアタックステップ終了を、バトル終了時に召喚して発揮した分が止める
for (const cores of [3, 0]) {
    const r = x05(`x05-q8005-${cores}`, ROGAN, (s) => { s.players.p2.hand = [WALL] })
    r.gw.cores = cores
    ok(handleAction(r.s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }), "サイレントウォール")
    drain(r.s)
    assert(r.s.endAttackStepAfterBattle, "前提: 終了が予約されている")
    takeLife(r.s)
    assert(summonedX05(r.s), "前提: バトル終了時に召喚した")
    assert((r.s.phase === "attack") === (cores > 0), cores > 0 ? "Q8005: アタックステップは終了しない" : "コアを置けなければ終了する")
    assert(r.s.endAttackStepReservations === undefined, "予約は残らない")
}
{
    const s = game("x05-mainsummon", true)
    s.players.p1.hand = [X05]
    put(s, "p1", GW_PURPLE, 3)
    s.phase = "main"
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0 }), "メインステップで召喚")
    drain(s)
    const me = s.players.p1.field.spirits.find((x) => x.cardId === X05)!
    me.isRested = false
    const other = put(s, "p1", ROGAN, 1)
    put(s, "p1", GW_PURPLE, 0)
    put(s, "p2", PALADIN, 6)
    s.players.p2.hand = [WALL]
    attack(s, other)
    drain(s)
    ok(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }), "サイレントウォール")
    drain(s)
    takeLife(s)
    assert((s.phase as string) !== "attack", "バトル外の召喚で掛けた「このバトルの間」は、次のバトルに残らない")
}

console.log("=== X07-1: ブロックされたときライフ1個（化神/創造との合体中は2個） ===")
for (const [host, dmg] of [[DUAL, 1], [RED_AVATAR, 2]] as const) {
    for (const blocked of [true, false]) {
        const s = game(`x07-${host}-${blocked}`, true)
        const h = put(s, "p1", host, 1)
        const br = put(s, "p1", X07, 1)
        s.phase = "main"
        ok(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: h.instanceId }), `${getCard(host).name}に合体`)
        drain(s)
        const opp = put(s, "p2", PALADIN, 6)
        const life = s.players.p2.life
        attack(s, h)
        drain(s)
        if (blocked) block(s, opp)
        else takeLife(s)
        const symbols = blocked ? dmg : life - s.players.p2.life
        assert(blocked ? life - s.players.p2.life === symbols : symbols === 2, blocked ? `ブロックされてライフ-${dmg}` : "ブロックされなければシンボル分だけ")
    }
}
{
    const s = game("x07-badhost")
    const h = put(s, "p1", ROGAN, 1)
    const br = put(s, "p1", X07, 1)
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: h.instanceId }) !== null, "古竜でも創造でもないと合体できない")
}

console.log("=== X07-2: 合体先の【神技】-1（コア3個以上・自分のアタックステップ・0にしない・Q20709） ===")
function x07gw(seed: string, gwId: string, cores: number) {
    const s = game(seed, true)
    const gw = put(s, "p1", gwId, cores)
    const br = put(s, "p1", X07, 1)
    s.phase = "main"
    ok(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: gw.instanceId }), "創界神に合体")
    drain(s)
    s.phase = "attack"
    return { s, gw }
}
{
    const { s, gw } = x07gw("x07-gw", APOLLON, 3)
    const other = put(s, "p1", SHIELD_GW, 3)
    assert(grandwalkerSkillCost(s, "p1", gw, 2) === 1, "2→1")
    assert(grandwalkerSkillCost(s, "p1", gw, 1) === 1, "1は0にならない")
    assert(grandwalkerSkillCost(s, "p1", other, 2) === 2, "合体先でない創界神は減らない")
    s.turnPlayer = "p2"
    assert(grandwalkerSkillCost(s, "p1", gw, 2) === 2, "相手のアタックステップは減らない")
    s.turnPlayer = "p1"
    s.phase = "main"
    assert(grandwalkerSkillCost(s, "p1", gw, 2) === 2, "メインステップは減らない")
    gw.cores = 2
    s.phase = "attack"
    assert(grandwalkerSkillCost(s, "p1", gw, 2) === 2, "コア2個以下は減らない")
}
{
    const { s, gw } = x07gw("x07-pay", APOLLON, 3)
    put(s, "p2", VANILLA, 1)
    const atk = put(s, "p1", VANILLA, 1)
    attack(s, atk)
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-X07-e2" }), "【神技】発揮")
    drain(s)
    assert(gw.cores === 2, "コア1個だけをボイドへ")
}
{
    const { s, gw } = x07gw("x07-zeus", ZEUS, 4)
    put(s, "p2", ROGAN, 1)
    const atk = put(s, "p1", VANILLA, 1)
    attack(s, atk)
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    assert(grandwalkerSkillCost(s, "p1", gw, 3) === 2 && handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS46-X09-e2" }) !== null, "Q20709: 【神技：2/4】では発揮できない")
}

console.log("すべてのチェックに合格しました 🎉（part2317）")
