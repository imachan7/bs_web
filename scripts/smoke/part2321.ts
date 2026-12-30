// smoke パート2321（BS51-X08 創界神アマテラス・BS51-RV012 ネバーギブアップ。設計：docs/design/REST_PARTS_gw11.md）
import { assert, createGame, getCard, giveBp, handleAction, putOnField, resolveAction, runTurnStart, refreshLevelAsOverrides } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

import { grantedSymbolColorsOf } from "../../shared/rules/symbols"

const AMA = "BS51-X08" // 創界神アマテラス
const ZEUS = "BS46-X09" // 創界神ゼウス（オリン。アマハラでない創界神）
const RV = "BS51-RV012" // ネバーギブアップ
const BURYU = "BS35-006" // 魂騎竜セイガ（武竜・コスト4）
const KIKO = "BS34-030" // アシガルアーチャー（機巧）
const VANILLA = "BS01-002" // ライト・ブレイドラ
const YUSEI = "BS20-019" // ソマリン（遊精）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AMA).name === "創界神アマテラス" && getCard(AMA).colors.join() === "red,white", "アマテラスは赤/白のネクサス（Q23043・Q23044：手札/トラッシュでもカードが2色）")
    assert(getCard(RV).name === "ネバーギブアップ" && getCard(YUSEI).family.includes("遊精"), "RV012・遊精")
    assert(getCard(BURYU).family.includes("武竜") && getCard(KIKO).family.includes("機巧"), "武竜・機巧")
    assert(!getCard(VANILLA).family.some((f) => ["武竜", "機巧"].includes(f)), "VANILLAは対象外の系統")
}

function game(seed: string, turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].life = 5
        s.players[pid].reserve = 10
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = putOnField(s, pid, cardId, cores)
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュを両者パスして閉じる
function passFlash(s: GameState): void {
    while (s.isFlashTiming && !s.pendingChoice) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "パス")
}

// 出ている確認はすべて最初の選択肢（はい・発動する）で答える
function answerAll(s: GameState): void {
    for (let i = 0; s.pendingChoice && i < 10; i++) {
        const pc = s.pendingChoice
        const act = pc.options !== undefined ? { option: pc.options[0]! } : { instanceId: pc.candidates[0]! }
        const err = handleAction(s, pc.pid, { type: "resolveChoice", ...act })
        if (err) console.log(JSON.stringify(pc), err)
        assert(err === null, `選択に答える: ${pc.prompt}`)
        if (err) break
    }
}

console.log("=== 1. アマテラス：系統「アマハラ」の創界神のシンボルだけ赤/白になる ===")
{
    const s = game("sym")
    const ama = put(s, "p1", AMA, 0)
    const zeus = put(s, "p1", ZEUS, 0)
    assert(["red", "white"].every((c) => grantedSymbolColorsOf(ama).includes(c as never)), "アマテラスのシンボルは赤/白")
    assert(!grantedSymbolColorsOf(zeus).includes("white"), "オリンのゼウスは対象外")
    assert(!zeus.colorsAsContinuous?.includes("white"), "色は変わらない")
}

// p2 のアタックを p1 がライフで受ける。守り方の確認が出たら true
function lifeAttack(s: GameState, attacker: CardInstance): boolean {
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    return s.pendingChoice !== null
}

console.log("=== 2. 神域1：コア3個をボイドに置いてライフを守る。ターンに1回 ===")
{
    const s = game("guard", "p2")
    const ama = put(s, "p1", AMA, 7)
    const a1 = put(s, "p2", VANILLA)
    const a2 = put(s, "p2", VANILLA)
    const trashBefore = s.players.p1.trashCores
    assert(lifeAttack(s, a1), "アタックで守り方を聞かれる")
    answerAll(s)
    assert(s.players.p1.life === 5 && ama.cores === 4, "ライフは減らず、コア3個がなくなる")
    assert(s.players.p1.trashCores === trashBefore && s.players.p1.reserve === 10, "ボイドへ置く（リザーブ・トラッシュは増えない）")
    assert(!lifeAttack(s, a2), "同じターンの2回目は聞かれない")
    assert(s.players.p1.life === 4 && ama.cores === 4, "2回目は減る")
}

console.log("=== 3. 神域1：コア2個・自分のアタックステップでは使えない。効果のライフ減少では使える ===")
{
    const s = game("guard-2", "p2")
    put(s, "p1", AMA, 2)
    assert(!lifeAttack(s, put(s, "p2", VANILLA)), "コア2個では聞かれない")
    assert(s.players.p1.life === 4, "減る")

    const own = game("guard-own", "p1")
    put(own, "p1", AMA, 7)
    resolveAction(own, "p2", put(own, "p2", VANILLA), { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(!own.pendingChoice && own.players.p1.life === 4, "自分のアタックステップでは使えない")

    const eff = game("guard-effect", "p2")
    const ama = put(eff, "p1", AMA, 3)
    resolveAction(eff, "p2", put(eff, "p2", VANILLA), { type: "lifeCrush", count: 1, dest: "reserve" })
    answerAll(eff)
    assert(eff.players.p1.life === 5 && ama.cores === 0, "効果によるライフ減少も止める")
}

// p1 の attacker がアタックし、p2 の blocker がブロックする。出た確認はすべて「はい」
function battle(s: GameState, attacker: CardInstance, blocker: CardInstance): void {
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    passFlash(s)
    answerAll(s)
}

console.log("=== 4. 神域2（Q23045）：武竜のバトル破壊で相手ライフ1個をリザーブへ ===")
{
    const s = game("left-battle")
    put(s, "p1", AMA, 6)
    const atk = put(s, "p1", BURYU)
    const def = put(s, "p2", VANILLA)
    const reserve = s.players.p2.reserve
    battle(s, atk, def)
    assert(s.players.p2.life === 4, "ライフ1個が減る")
    assert(s.players.p2.reserve === reserve + 2, "破壊されたコア1個とライフのコア1個がリザーブへ")

    const lv1 = game("left-lv1")
    put(lv1, "p1", AMA, 5)
    battle(lv1, put(lv1, "p1", BURYU), put(lv1, "p2", VANILLA))
    assert(lv1.players.p2.life === 5, "Lv1では発揮しない")

    const other = game("left-other")
    put(other, "p1", AMA, 6)
    const v = put(other, "p1", VANILLA)
    giveBp(other, v, 20000)
    battle(other, v, put(other, "p2", VANILLA))
    assert(other.players.p2.field.spirits.length === 0 && other.players.p2.life === 5, "系統が違えば発揮しない")
}

    const trade = game("left-trade")
    put(trade, "p1", AMA, 6)
    const a = put(trade, "p1", BURYU)
    const b = put(trade, "p2", VANILLA)
    giveBp(trade, b, 8000)
    battle(trade, a, b)
    assert(trade.players.p1.field.spirits.length === 0 && trade.players.p2.life === 4, "相打ちで原因のスピリットも破壊されても発揮する")

console.log("=== 5. 神域2（Q23045）：効果で戻す・同時に離れた分は1回・バースト／自分の効果は対象外 ===")
{
    const s = game("left-effect")
    put(s, "p1", AMA, 6)
    const kiko = put(s, "p1", KIKO)
    put(s, "p2", VANILLA)
    put(s, "p2", VANILLA)
    resolveAction(s, "p1", kiko, { type: "return", to: "hand", count: 2 })
    answerAll(s)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.life === 4, "機巧の効果で2体戻しても1回だけ")

    const d = game("left-destroy")
    put(d, "p1", AMA, 6)
    const buryu = put(d, "p1", BURYU)
    put(d, "p2", VANILLA)
    put(d, "p2", VANILLA)
    resolveAction(d, "p1", buryu, { type: "destroy", count: 2 })
    answerAll(d)
    assert(d.players.p2.field.spirits.length === 0 && d.players.p2.life === 4, "効果の同時破壊も1回だけ")

    const nexus = game("left-nexus")
    const ama = put(nexus, "p1", AMA, 6)
    put(nexus, "p2", VANILLA)
    resolveAction(nexus, "p1", ama, { type: "destroy", count: 1 })
    answerAll(nexus)
    assert(nexus.players.p2.field.spirits.length === 0 && nexus.players.p2.life === 5, "スピリットでない発生源（ネクサス・手札のカード）では発揮しない")

    const self = game("left-self")
    put(self, "p1", AMA, 6)
    const own = put(self, "p2", BURYU)
    put(self, "p2", VANILLA)
    resolveAction(self, "p2", own, { type: "return", to: "hand", count: 2, side: "own" } as never)
    answerAll(self)
    assert(self.players.p2.hand.length > 0 && self.players.p2.life === 5, "相手自身の効果で離れたときは発揮しない")

    // 合体しているブレイヴの効果は、置かれている個体がスピリットでも発生源の種別が brave
    const brave = game("left-brave")
    put(brave, "p1", AMA, 6)
    const host = put(brave, "p1", BURYU)
    put(brave, "p2", VANILLA)
    resolveAction(brave, "p1", host, { type: "destroy", count: 1 }, undefined, undefined, "brave")
    answerAll(brave)
    assert(brave.players.p2.field.spirits.length === 0 && brave.players.p2.life === 5, "ブレイヴの効果では発揮しない")
}

console.log("=== 5b. 神域2（Q23045）：フィールドに残ったら発揮しない ===")
{
    const REMAIN = "BS40-RV009" // Lv2・Lv3で破壊されたとき、ターンに1回フィールドに残る
    const SHOHEKI = "BS49-004" // 相手の効果でフィールドを離れるとき残る（破壊・手札/デッキ戻し）
    const b = game("left-remain-battle")
    put(b, "p1", AMA, 6)
    const def = put(b, "p2", REMAIN, 5)
    const atk = put(b, "p1", BURYU)
    giveBp(b, atk, 50000)
    battle(b, atk, def)
    assert(b.players.p2.field.spirits.includes(def), "前提：場に残った")
    assert(b.players.p2.life === 5, "バトルで破壊しても、残ったら発揮しない")

    // 「フィールドに残ることができる」を選ばなければ離れるので発揮する
    for (const stay of [true, false]) {
        const o = game(`left-remain-optional-${stay}`)
        put(o, "p1", AMA, 6)
        const opt = put(o, "p2", "BS28-040", 5)
        const a = put(o, "p1", BURYU)
        giveBp(o, a, 50000)
        assert(handleAction(o, "p1", { type: "attack", instanceId: a.instanceId }) === null, "アタック")
        passFlash(o)
        assert(handleAction(o, "p2", { type: "block", instanceId: opt.instanceId }) === null, "ブロック")
        passFlash(o)
        for (let i = 0; o.pendingChoice && i < 6; i++) {
            const pc = o.pendingChoice
            const act = pc.pid === "p2" && !stay ? {} : { option: pc.options![0]! }
            assert(handleAction(o, pc.pid, { type: "resolveChoice", ...act }) === null, `答える: ${pc.prompt}`)
        }
        assert(o.players.p2.field.spirits.includes(opt) === stay, `前提：${stay ? "残った" : "離れた"}`)
        assert(o.players.p2.life === (stay ? 5 : 4), `${stay ? "残ったら発揮しない" : "離れたら発揮する"}（ライフ${o.players.p2.life}）`)
    }

    const r = game("left-remain-return")
    put(r, "p1", AMA, 6)
    const src = put(r, "p1", BURYU)
    const sho = put(r, "p2", SHOHEKI, 2)
    resolveAction(r, "p1", src, { type: "return", to: "hand", count: 1 }, undefined, getCard(BURYU).colors, "spirit")
    answerAll(r)
    assert(r.players.p2.field.spirits.includes(sho), "前提：手札に戻らず残った")
    assert(r.players.p2.life === 5, "手札に戻しても、残ったら発揮しない")
}

console.log("=== 6. ネバーギブアップ：遊精1体か、転神中の創界神サラスヴァティー1つに回復を与える ===")
{
    const s = game("rv-spirit")
    const y = put(s, "p1", YUSEI, 2)
    giveBp(s, y, 20000)
    s.players.p1.hand = [RV]
    assert(handleAction(s, "p1", { type: "attack", instanceId: y.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    answerAll(s)
    passFlash(s)
    const def = put(s, "p2", VANILLA)
    assert(handleAction(s, "p2", { type: "block", instanceId: def.instanceId }) === null, "ブロック")
    passFlash(s)
    answerAll(s)
    assert(!y.isRested, "相手だけを破壊して回復した")

    // サラスヴァティーはこのブランチに未収録なので、別の創界神の名前を差し替えて確かめる
    const data = getCard(ZEUS)
    const name = data.name
    data.name = "創界神サラスヴァティー"
    try {
        const g = game("rv-gw")
        const zeus = put(g, "p1", ZEUS, 1)
        g.players.p1.hand = [RV]
        g.phase = "main"
        assert(handleAction(g, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "転神していない創界神だけでは使えない")
        zeus.tenshin = { bp: 3000, until: "turn" }
        g.phase = "attack"
        assert(handleAction(g, "p1", { type: "attack", instanceId: zeus.instanceId }) === null, "転神中の創界神でアタック")
        assert(handleAction(g, "p2", { type: "pass" }) === null, "相手パス")
        assert(handleAction(g, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "転神中なら使える")
        answerAll(g)
        passFlash(g)
        giveBp(g, zeus, 20000)
        const def2 = put(g, "p2", VANILLA)
        assert(handleAction(g, "p2", { type: "block", instanceId: def2.instanceId }) === null, "ブロック")
        passFlash(g)
        answerAll(g)
        assert(g.players.p2.field.spirits.length === 0 && !zeus.isRested, "転神中の創界神が回復した")
    } finally {
        data.name = name
    }
}

console.log("=== 7. ネバーギブアップの【ゼロカウンター】：召喚された相手スピリットをデッキの下へ戻し、1コストで手札に戻る ===")
{
    const s = game("rv-zero")
    s.phase = "main"
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = [RV]
    resolveAction(s, "p1", null, { type: "sequence", actions: [{ type: "summon", from: "hand" }] } as never)
    for (let i = 0; s.pendingChoice && i < 10; i++) {
        const pc = s.pendingChoice
        const res = pc.effectCostPay
            ? { option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] }
            : pc.options !== undefined
              ? { option: pc.options[0]! }
              : pc.cardIndices !== undefined
                ? { cardIndex: pc.cardIndices[0]! }
                : { instanceId: pc.candidates[0]! }
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...res } as never) === null, `選択に答える: ${pc.prompt}`)
    }
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.deck.length === 41, "デッキの下に戻した")
    assert(s.players.p2.hand.includes(RV), "1コスト支払って手札に戻った")
}

console.log("すべてのチェックに合格しました 🎉（part2321）")
