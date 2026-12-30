// smoke パート2208（#2426 1本目：BS48-036・BS48-X04・SD48-010・SD51-CP01。FW1-5・20・22・23。docs/design/WAVE1_GW_PLAN.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { isBurstSetImmune } from "../../shared/rules/level"

const YAMASHINO = "BS48-036" // ヤマシノ（緑・スピリット・コスト4）
const NEHEJET = "BS48-X04" // 聖刻戦機リベリオン・ネヘジェト（白・アルティメット・コスト6）
const MAZAIN = "SD48-010" // 剣舞龍皇マ・ザイン -人態-（赤・スピリット・コスト7）
const VIOLE = "SD51-CP01" // ヴィオレ魔ゐ -魔族side-（紫/赤・創界神ネクサス・コスト3）
const HERMES = "BS45-X07" // 創界神ヘルメス（緑・創界神ネクサス）
const ATHENA = "BS46-X11" // 創界神アテナ（白1色・創界神ネクサス）
const ANTAARK = "BS46-XX02" // 創界神アンターク（6色・創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VANILLA3 = "BS01-007" // ドラグノ祈祷師（赤・コスト3）
const STAR_DRAGON = "BS20-002" // 炎楯の守護者コロナ・ドラゴン（星竜・コスト3）
const CHOSEI = ["SD51-002", "SD51-005", "SD51-006", "SD51-001"] // 系統：超星のカード4枚
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（フラッシュ：スピリット1体をBP+2000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(YAMASHINO).name === "ヤマシノ" && getCard(YAMASHINO).type === "spirit" && getCard(YAMASHINO).cost === 4, "BS48-036確認")
    assert(getCard(NEHEJET).name === "聖刻戦機リベリオン・ネヘジェト" && getCard(NEHEJET).type === "ultimate" && getCard(NEHEJET).cost === 6, "BS48-X04確認")
    assert(getCard(MAZAIN).name === "剣舞龍皇マ・ザイン -人態-" && getCard(MAZAIN).type === "spirit" && getCard(MAZAIN).cost === 7, "SD48-010確認")
    assert(getCard(VIOLE).name === "ヴィオレ魔ゐ -魔族side-" && getCard(VIOLE).type === "nexus" && getCard(VIOLE).nexusKind === "grandwalker", "SD51-CP01確認")
    assert(getCard(HERMES).name === "創界神ヘルメス", "BS45-X07確認")
    assert(getCard(ATHENA).colors.length === 1 && getCard(ATHENA).colors[0] === "white", "BS46-X11は白1色")
    assert(getCard(ANTAARK).colors.length === 6 && getCard(ANTAARK).colors.includes("white"), "BS46-XX02は白を含む6色")
    assert(getCard(STAR_DRAGON).family.includes("星竜") && getCard(STAR_DRAGON).cost === 3, "BS20-002は星竜コスト3")
    assert(CHOSEI.every((id) => getCard(id).family.includes("超星")), "超星4枚確認")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "BS01-117確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.pendingChoice === null; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
}

// 任意確認・カード選択が続く間、肯定側で答え続ける
function answerYes(s: GameState): void {
    for (let i = 0; i < 8 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const opt = (pc.options ?? []).find((o) => o.includes("発動する") || o.includes("発揮する") || o.includes("使う") || o.includes("置く"))
        if (opt !== undefined) {
            if (handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) !== null) break
        } else if ((pc.cardIndices ?? []).length > 0) {
            if (handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) !== null) break
        } else if (pc.candidates.length > 0) {
            if (handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) !== null) break
        } else {
            break
        }
    }
}

console.log("=== 1. BS48-036-e1: 相手の効果のライフ減少を止めてリザーブ+2（FW1-5） ===")
{
    const s = game("036-e1")
    const src = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [YAMASHINO]
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s.players.p2.life === 5, `相手の効果で2減るところが減らない（実測: ${s.players.p2.life}）`)
    assert(s.players.p2.reserve === reserveBefore + 2, `ボイドからコア2個がリザーブへ（実測: ${s.players.p2.reserve}）`)
    assert(s.players.p2.trashCards.includes(YAMASHINO) && s.players.p2.hand.length === 0, "手札のヤマシノは破棄される")
    // Q7712：止まるのはその1回だけ。次の減少は止まらない
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.life === 4, `2回目の減少は止まらない（実測: ${s.players.p2.life}）`)
}
{
    // アタックによる減少では使えない
    const s = game("036-e1-attack")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [YAMASHINO]
    const reserveBefore = s.players.p2.reserve
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 4, `アタックの減少は止まらない（実測: ${s.players.p2.life}）`)
    assert(s.players.p2.hand.includes(YAMASHINO) && s.players.p2.reserve === reserveBefore + 1, "ヤマシノは手札に残り、リザーブはライフのコア1個分だけ増える")
}
{
    // 任意：対話で断ればライフが減り、コアも置かれない
    const s = game("036-e1-decline", true)
    const src = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [YAMASHINO]
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "守るか聞かれる")
    const decline = (s.pendingChoice?.options ?? []).find((o) => o.includes("破棄しない"))
    assert(decline !== undefined, `破棄しない選択肢が出る: ${(s.pendingChoice?.options ?? []).join("｜")}`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: decline! }) === null, "破棄しないを選ぶ")
    assert(s.players.p2.life === 4 && s.players.p2.hand.includes(YAMASHINO), "断ればライフが減りヤマシノは残る")
    assert(s.players.p2.reserve === reserveBefore + 1, "続きのコアは置かれない（ライフのコア分のみ）")
}

console.log("=== 2. BS48-036-e2: 【小界放：1】ヘルメスの【神技】を発揮 ===")
{
    const s = game("036-e2")
    const hermes = putGw(s, "p1", HERMES, 2)
    const yamashino = putSpirit(s, "p1", YAMASHINO, 3) // Lv2
    s.players.p1.hand = [VANILLA]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: yamashino.instanceId }) === null, "ヤマシノでアタック宣言")
    answerYes(s)
    // 小界放：ヘルメスのコア1個がトラッシュへ行き、神技（手札すべて破棄→3枚ドロー）が発揮する
    assert(hermes.cores === 1, `ヘルメスのコアが1個減る（実測: ${hermes.cores}）`)
    assert(s.players.p1.trashCores >= 1, "置いたコアは自分のトラッシュへ")
    assert(s.players.p1.trashCards.includes(VANILLA), "神技で手札が破棄される")
    assert(s.players.p1.hand.length === 3, `神技で3枚ドロー（実測: ${s.players.p1.hand.length}）`)
}
{
    // Lv1では発揮しない
    const s = game("036-e2-lv1")
    const hermes = putGw(s, "p1", HERMES, 2)
    const yamashino = putSpirit(s, "p1", YAMASHINO, 1) // Lv1
    s.players.p1.hand = [VANILLA]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: yamashino.instanceId }) === null, "Lv1ヤマシノでアタック宣言")
    assert(hermes.cores === 2 && s.players.p1.hand.length === 1, "Lv1では小界放は発揮しない")
}

console.log("=== 3. BS48-X04-e1: 白1色創界神がある間だけセット中は相手の効果を受けない ===")
{
    const s = game("x04-e1")
    placeBurst(s, "p1", NEHEJET)
    assert(!isBurstSetImmune(s, "p1", NEHEJET, "p2"), "創界神が無ければ受けない効果は働かない")
    putGw(s, "p1", ANTAARK, 3) // 白を含む6色
    assert(!isBurstSetImmune(s, "p1", NEHEJET, "p2"), "白を含む多色の創界神では働かない")
    putGw(s, "p1", ATHENA, 3) // 白1色
    assert(isBurstSetImmune(s, "p1", NEHEJET, "p2"), "白1色の創界神がある間は相手の効果を受けない")
    assert(!isBurstSetImmune(s, "p1", NEHEJET, "p1"), "自分の効果は受ける")
}

console.log("=== 4. BS48-X04-e2: バーストで2体をデッキ上・下へ戻し、召喚条件を無視して召喚（FW1-22） ===")
{
    const s = game("x04-e2")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const other = putSpirit(s, "p1", VANILLA3, 1)
    placeBurst(s, "p2", NEHEJET) // p2に武装はいない（召喚条件を満たさない）
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバースト発動")
    assert(s.players.p2.life === 4, "ライフは1減る")
    assert(s.players.p1.field.spirits.length === 0, `相手スピリット2体がフィールドから戻る（実測: ${s.players.p1.field.spirits.length}）`)
    const deck = s.players.p1.deck
    const returned = [deck[0], deck[deck.length - 1]].sort()
    assert(returned[0] === VANILLA && returned[1] === VANILLA3, `1体ずつデッキの上と下へ（上: ${deck[0]} 下: ${deck[deck.length - 1]}）`)
    assert(s.players.p2.field.ultimates.some((i) => i.cardId === NEHEJET), "武装がいなくても召喚条件を無視して召喚される")
    void other
}
{
    // 相手が1体だけのときはデッキの上・下どちらかへ戻る（Q19565。対話あり）
    const s = game("x04-e2-one", true)
    const atk = putSpirit(s, "p1", VANILLA3, 1)
    placeBurst(s, "p2", NEHEJET)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバースト発動")
    answerYes(s) // バースト発動確認
    const opts = s.pendingChoice?.options ?? []
    assert(opts.includes("デッキの上") && opts.includes("デッキの下"), `1体だけのとき上/下を選べる（実測: ${opts.join("｜")}）`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "デッキの下" }) === null, "デッキの下を選ぶ")
    const coreOpt = (s.pendingChoice?.options ?? []).find((o) => o.startsWith("コア1個"))
    if (coreOpt !== undefined) {
        assert(handleAction(s, "p2", { type: "resolveChoice", option: coreOpt }) === null, "置くコア数を選ぶ")
    }
    answerYes(s)
    assert(s.players.p1.field.spirits.length === 0, "相手1体がフィールドから戻る")
    const deck = s.players.p1.deck
    assert(deck[deck.length - 1] === VANILLA3, `選んだデッキの下へ戻る（上: ${deck[0]} 下: ${deck[deck.length - 1]}）`)
    assert(s.players.p2.field.ultimates.some((i) => i.cardId === NEHEJET), "1体だけでも召喚条件を無視して召喚される")
}
{
    // 通常召喚では召喚条件を満たさなければ召喚できない
    const s = game("x04-normal-summon")
    s.players.p1.hand = [NEHEJET]
    s.phase = "main"
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err !== null, `武装がいない通常召喚は拒否される（実測: ${err}）`)
    assert(s.players.p1.field.ultimates.length === 0, "召喚されていない")
}

console.log("=== 5. BS48-X04-e3: ブロック時、バトル終了時に回復＋相手ライフのコア1個をリザーブへ ===")
{
    const s = game("x04-e3")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const nehejet = createInstance(NEHEJET, s.turn, 2) // Lv4
    s.players.p2.field[fieldZoneOf(nehejet.cardId)].push(nehejet)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: nehejet.instanceId }) === null, "ネヘジェトでブロック")
    passFlash(s)
    assert(s.battle === null, "バトル終了")
    assert(!nehejet.isRested, "バトル終了時に回復する")
    assert(s.players.p1.life === 4, `相手のライフのコア1個がリザーブへ（実測: ${s.players.p1.life}）`)
}
{
    // Lv3では発揮しない
    const s = game("x04-e3-lv3")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const nehejet = createInstance(NEHEJET, s.turn, 1) // Lv3
    s.players.p2.field[fieldZoneOf(nehejet.cardId)].push(nehejet)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: nehejet.instanceId }) === null, "Lv3ネヘジェトでブロック")
    passFlash(s)
    assert(nehejet.isRested && s.players.p1.life === 5, "Lv3では回復もライフ移動も起きない")
}

console.log("=== 6. SD48-010-e1: バーストでBP12000以下2体破壊＋破壊数ドロー＋無償召喚 ===")
{
    const s = game("010-e1")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA3, 1)
    const big = putSpirit(s, "p1", NEHEJET, 5) // Lv5 BP20000（12000超）
    placeBurst(s, "p2", MAZAIN)
    const handBefore = s.players.p2.hand.length
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受けてバースト発動")
    const left = [...s.players.p1.field.spirits, ...s.players.p1.field.ultimates]
    assert(left.length === 1 && left[0]?.instanceId === big.instanceId, `BP12000以下2体が破壊される（残り: ${left.length}）`)
    assert(s.players.p2.hand.length === handBefore + 2, `破壊した2体ぶん2枚ドロー（実測: ${s.players.p2.hand.length}）`)
    assert(s.players.p2.field.spirits.some((i) => i.cardId === MAZAIN), "コストを支払わずに召喚される")
}

console.log("=== 7. SD48-010-e2: ブロックされた古竜／【転神】創界神だけが回復（FW1-20） ===")
{
    // 古竜スピリット（マ・ザイン自身Lv3）がブロックされたとき回復する
    const s = game("010-e2")
    const mazain = putSpirit(s, "p1", MAZAIN, 4) // Lv3
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    const bystander = putSpirit(s, "p1", VANILLA3, 1, true)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: mazain.instanceId }) === null, "マ・ザインでアタック")
    assert(mazain.isRested, "アタックで疲労する")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(!mazain.isRested, "ブロックされた古竜スピリットが回復する")
    assert(bystander.isRested, "ブロックされていない個体は回復しない")
}
{
    // 【転神】中の創界神ネクサスがブロックされたとき、創界神ネクサスのまま回復する
    const s = game("010-e2-tenshin")
    putSpirit(s, "p1", MAZAIN, 4) // Lv3（発生源）
    const viole = putGw(s, "p1", VIOLE, 3)
    viole.tenshin = { bp: 5000, until: "turn" }
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    const restedNexus = createInstance("BS01-106", s.turn, 1) // 隠されたる賢者の樹（通常ネクサス）
    restedNexus.isRested = true
    s.players.p1.field[fieldZoneOf(restedNexus.cardId)].push(restedNexus)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: viole.instanceId }) === null, "転神中のヴィオレ魔ゐでアタック")
    assert(viole.isRested, "アタックで疲労する")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(!viole.isRested, "ブロックされた転神創界神ネクサスが回復する")
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === viole.instanceId), "創界神ネクサスのまま場にいる")
    assert(restedNexus.isRested, "通常ネクサスは回復しない")
}
{
    // Lv2では発揮しない
    const s = game("010-e2-lv2")
    const mazain = putSpirit(s, "p1", MAZAIN, 2) // Lv2
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: mazain.instanceId }) === null, "Lv2マ・ザインでアタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(mazain.isRested, "Lv2では回復しない")
}

console.log("=== 8. SD51-CP01: 《神託》・シンボル赤扱い・【神技：2】 ===")
{
    // 配置時の神託：デッキ上3枚の対象（星竜コスト3）1枚ぶんコア+1
    const s = game("cp01-oracle-deploy")
    s.players.p1.hand = [VIOLE]
    s.players.p1.deck = [STAR_DRAGON, VANILLA, VANILLA, ...s.players.p1.deck]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "ヴィオレ魔ゐを配置")
    answerYes(s)
    const viole = s.players.p1.field.grandwalkers.find((g) => g.cardId === VIOLE)
    assert(viole !== undefined && viole.cores === 1, `配置時神託でコア1個（実測: ${viole?.cores}）`)
    assert(s.players.p1.trashCards.includes(STAR_DRAGON), "デッキ上3枚がトラッシュへ")
    // 召喚時の神託：星竜コスト3を召喚してコア+1
    s.players.p1.hand = [STAR_DRAGON]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "星竜コスト3を召喚")
    assert(viole !== undefined && viole.cores === 2, `召喚時神託でコア+1（実測: ${viole?.cores}）`)
}
{
    // シンボルは赤としても扱う：赤軽減1のスピリットが0コストになる
    const s = game("cp01-coloras")
    assert(effectiveCost(s, "p1", getCard(VANILLA)) === 1, "創界神が無ければコスト1")
    putGw(s, "p1", VIOLE, 0)
    assert(effectiveCost(s, "p1", getCard(VANILLA)) === 0, "シンボルが赤としても扱われ軽減が効く")
}
{
    // 【神技：2】ターンに1回、相手スピリットのコア1個をトラッシュへ
    const s = game("cp01-skill")
    const viole = putGw(s, "p1", VIOLE, 3)
    const target = putSpirit(s, "p2", VANILLA3, 2)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言（フラッシュ窓）")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: viole.instanceId, effectId: "SD51-CP01-e2" }) === null, "神技を起動")
    assert(viole.cores === 1, `コア2個をボイドへ（実測: ${viole.cores}）`)
    assert(target.cores === 1 && s.players.p2.trashCores >= 1, "相手スピリットのコア1個がトラッシュへ")
    viole.cores = 3
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス2")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: viole.instanceId, effectId: "SD51-CP01-e2" })
    assert(err !== null, `ターンに1回のため2回目は起動できない（実測: ${err}）`)
}

console.log("=== 9. SD51-CP01-e3: 【神域】超星4枚除外で相手マジックを無効（FW1-23） ===")
{
    // 対話あり：無効にするか聞かれ、除外する4枚を選ぶ
    const s = game("cp01-negate", true)
    const viole = putGw(s, "p2", VIOLE, 3) // Lv2
    void viole
    s.players.p2.trashCards = [...CHOSEI, VANILLA]
    const atk = putSpirit(s, "p1", VANILLA3, 1)
    const bpBefore = effectiveBp(s, "p1", atk)
    s.players.p1.hand = [DOUBLE_DRAW]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフラッシュマジックを使用")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "無効にするか聞かれる")
    const opt = (s.pendingChoice?.options ?? []).find((o) => o.includes("無効にする"))
    assert(opt !== undefined, `無効化の選択肢が出る: ${(s.pendingChoice?.options ?? []).join("｜")}`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: opt! }) === null, "無効にするを選ぶ")
    // 除外する超星4枚を選ぶ（カード選択が続く間、候補から選ぶ）
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        const idx = (pc.cardIndices ?? []).find((i) => CHOSEI.includes(s.players.p2.trashCards[i]!))
        if (idx !== undefined) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: idx }) === null, "除外する超星カードを選ぶ")
        } else if ((pc.options ?? []).length > 0) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "選択肢に答える")
        } else {
            break
        }
    }
    assert(s.players.p2.excludedCards.length === 4 && s.players.p2.excludedCards.every((id) => CHOSEI.includes(id)), `超星4枚がゲームから除外される（実測: ${s.players.p2.excludedCards.join(",")}）`)
    assert(s.players.p2.trashCards.includes(VANILLA), "超星でないカードはトラッシュに残る")
    assert(effectiveBp(s, "p1", atk) === bpBefore, "マジック効果は無効になりBPは上がらない")
}
{
    // 超星3枚以下では使えない
    const s = game("cp01-negate-3", true)
    putGw(s, "p2", VIOLE, 3)
    s.players.p2.trashCards = CHOSEI.slice(0, 3)
    const atk = putSpirit(s, "p1", VANILLA3, 1)
    const bpBefore = effectiveBp(s, "p1", atk)
    s.players.p1.hand = [DOUBLE_DRAW]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフラッシュマジックを使用")
    assert(s.pendingChoice === null || !(s.pendingChoice.options ?? []).some((o) => o.includes("無効にする")), "超星3枚では無効化を聞かれない")
    if (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        if (pc.candidates.length > 0) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: atk.instanceId })
    }
    assert(effectiveBp(s, "p1", atk) === bpBefore + 2000, "マジック効果が発揮してBP+2000")
    assert(s.players.p2.excludedCards.length === 0, "除外は起きない")
}
{
    // Lv1では働かない／メインステップでは働かない
    const s = game("cp01-negate-lv1", true)
    putGw(s, "p2", VIOLE, 0) // Lv1
    s.players.p2.trashCards = [...CHOSEI]
    const atk = putSpirit(s, "p1", VANILLA3, 1)
    s.players.p1.hand = [DOUBLE_DRAW]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手がフラッシュマジックを使用")
    assert(s.pendingChoice === null || !(s.pendingChoice.options ?? []).some((o) => o.includes("無効にする")), "Lv1では無効化を聞かれない")
}

console.log("すべてのチェックに合格しました 🎉（part2208）")
