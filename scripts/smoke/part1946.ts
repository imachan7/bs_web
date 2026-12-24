// smoke パート1946（BSC30 u01：今ある部品だけで書けた14枚。処理順は docs/design/BSC30_PLAN.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    lockedFor,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { hasGlobalConstraint } from "../../shared/rules"

const C004 = "BSC30-004" // 魔界刃鬼アゴン（紫・コスト3）
const C006 = "BSC30-006" // 魔界拳鬼ナム（紫・コスト5）
const C008 = "BSC30-008" // 風魔ツバクラ・クロー（緑・コスト3・忍風）
const C009 = "BSC30-009" // 異牙忍クロキバ（緑・コスト4）
const C013 = "BSC30-013" // 戦国姫 凪沙（黄・コスト3）
const C015 = "BSC30-015" // 煌臨童子（青・コスト5・闘神）
const C016 = "BSC30-016" // 海賊衆頭領ムラカミキリ（青・コスト7）
const C017 = "BSC30-017" // 煌臨明王（青・コスト8・闘神）
const C020 = "BSC30-020" // 翼銃ツバサマル（緑・ブレイヴ・コスト5・忍風）
const C021 = "BSC30-021" // 装甲銃バイソンブラスター（白・ブレイヴ・コスト5）
const C023 = "BSC30-023" // 姫銃-雅-（黄・ブレイヴ・コスト4）
const C024 = "BSC30-024" // 巨人兵器タイタスバズーカ（青・ブレイヴ・コスト5・闘神）
const X02 = "BSC30-X02" // 初代甲蛾頭首クワガオキナ（緑・コスト6・忍風）
const X04 = "BSC30-X04" // 華王 千伽耶（黄・コスト7）

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PURPLE2 = "BS02-014" // ファンタズマ（紫・コスト2・バニラ）
const PURPLE3 = "BS01-031" // デス・ハーデス（紫・コスト3・バニラ）
const PURPLE6 = "BS02-023" // 双蛇ヒュドラム（紫・コスト6・バニラ）
const YELLOW3 = "BS02-059" // ロム（黄・コスト3・バニラ）
const YELLOW6 = "BS02-074" // 風船魔人バーバル（黄・コスト6・バニラ）
const YELLOW7 = "BS03-068" // フォルトロス（黄・コスト7・バニラ）
const TOUJIN1 = "BS03-072" // 槍兵のジェフリー（青・コスト1・闘神・バニラ）
const TWO_SYMBOLS = "BS36-019" // フローライト・ドラゴン（紫・コスト8・シンボル2つ・バニラ）
const NINJA6 = "BS34-027" // 風魔ホトトギス（緑・コスト6・忍風）
const ULT = "BS40-XX02" // 邪神皇デスピアズ・ゾーク（アルティメット・コスト9）
const NEXUS = "BS40-077" // 青の聖遺物（青・ネクサス）
const PURPLE_KOURIN_SNAKE = "BS40-020" // 妖蛇の神皇シェンマドー（紫・《煌臨：妖蛇＆コスト3以上》）
const BLUE_KOURIN_PIRATE = "BS41-067" // 大海賊ジンベイダー（青・《煌臨：「海賊」》）
const BLUE_KOURIN_COST5 = "BS41-071" // 鮫龍グレイノーズ（青・コスト8・《煌臨：コスト5以上》）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string, string, number][] = [
        [C004, "魔界刃鬼アゴン", "purple", 3], [C006, "魔界拳鬼ナム", "purple", 5], [C008, "風魔ツバクラ・クロー", "green", 3],
        [C009, "異牙忍クロキバ", "green", 4], [C013, "戦国姫 凪沙", "yellow", 3], [C015, "煌臨童子", "blue", 5],
        [C016, "海賊衆頭領ムラカミキリ", "blue", 7], [C017, "煌臨明王", "blue", 8], [C020, "翼銃ツバサマル", "green", 5],
        [C021, "装甲銃バイソンブラスター", "white", 5], [C023, "姫銃-雅-", "yellow", 4], [C024, "巨人兵器タイタスバズーカ", "blue", 5],
        [X02, "初代甲蛾頭首クワガオキナ", "green", 6], [X04, "華王 千伽耶", "yellow", 7],
        [RED1, "ロクケラトプス", "red", 1], [PURPLE2, "ファンタズマ", "purple", 2], [PURPLE3, "デス・ハーデス", "purple", 3],
        [PURPLE6, "双蛇ヒュドラム", "purple", 6], [YELLOW3, "ロム", "yellow", 3], [YELLOW6, "風船魔人バーバル", "yellow", 6], [YELLOW7, "フォルトロス", "yellow", 7],
        [TOUJIN1, "槍兵のジェフリー", "blue", 1], [TWO_SYMBOLS, "フローライト・ドラゴン", "purple", 8], [NINJA6, "風魔ホトトギス", "green", 6],
        [NEXUS, "青の聖遺物", "blue", 4], [PURPLE_KOURIN_SNAKE, "妖蛇の神皇シェンマドー", "purple", 6],
        [BLUE_KOURIN_PIRATE, "大海賊ジンベイダー", "blue", 5], [BLUE_KOURIN_COST5, "鮫龍グレイノーズ", "blue", 8],
    ]
    for (const [id, name, color, cost] of names) {
        const c = getCard(id)
        assert(c.name === name && (c.colors as string[]).includes(color) && c.cost === cost, `${id} は ${name}（${color}・コスト${cost}）`)
    }
    assert(getCard(ULT).type === "ultimate", "ULT はアルティメット")
    assert(getCard(TOUJIN1).family.includes("闘神") && getCard(NINJA6).family.includes("忍風"), "闘神・忍風の系統")
}

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 12
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => RED1)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const t = getCard(cardId).type
    if (t === "ultimate") f.ultimates.push(inst)
    else if (t === "nexus") f.nexuses.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, hostId: string, cores: number, braveId: string) {
    const host = put(s, pid, hostId, cores)
    attachBrave(s, pid, host, createInstance(braveId, s.turn - 1, 0))
    refreshLevelAsOverrides(s)
    return host
}

const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)
const hasCard = (s: GameState, pid: PlayerId, cardId: string) => s.players[pid].field.spirits.some((x) => x.cardId === cardId)

function ok(err: string | null, label: string) {
    assert(err === null, `${label}${err === null ? "" : `（${err}）`}`)
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
}

// p1 が自分のアタックのフラッシュで優先権を持つ所まで進める
function ownFlash(s: GameState, attackerId?: string) {
    const id = attackerId ?? put(s, "p1", RED1, 1).instanceId
    ok(act(s, "p1", { type: "attack", instanceId: id }), "アタック宣言")
    ok(act(s, "p2", { type: "pass" }), "相手がフラッシュを見送る")
}

function kourin(s: GameState, cardId: string, target: { instanceId: string }) {
    s.players.p1.soulCore = { zone: "reserve" }
    return act(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.indexOf(cardId), targetInstanceId: target.instanceId })
}

function answer(s: GameState, pid: PlayerId, a: { option?: string; instanceId?: string; cardIndex?: number }) {
    const pc = s.pendingChoice
    assert(pc?.pid === pid, `${pid} の選択待ち（${pc?.prompt ?? "なし"}）`)
    const option = a.option !== undefined ? pc?.options?.find((o) => o.includes(a.option!)) ?? a.option : undefined
    ok(handleAction(s, pid, { type: "resolveChoice", ...a, ...(option !== undefined ? { option } : {}) }), `選択に答える：${JSON.stringify(a)}`)
}

// 相手（p2）の効果で p1 のスピリット1体を破壊し、宣言したバーストまで進める
const oppDestroyEffect = (s: GameState) => resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
const oppDestroys = (s: GameState, victim: { instanceId: string }) =>
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })

console.log("=== 1. BSC30-004 魔界刃鬼アゴン ===")
{
    const s = game("004-kourin", "attack")
    const host = put(s, "p1", PURPLE3)
    const rested = put(s, "p2", RED1, 1, true)
    const fresh = put(s, "p2", RED1)
    s.players.p1.hand = [C004]
    ownFlash(s)
    ok(kourin(s, C004, host), "004-e1: 紫のスピリットに《煌臨》")
    assert(host.cardId === C004 && s.players.p1.soulCore?.zone === "trash", "004-e1: 重なり、[ソウルコア]はトラッシュ")
    assert(s.players.p1.hand.length === 2, "004-e3: 《煌臨》していたので1枚＋1枚ドロー")
    assert(!onField(s, "p2", rested) && onField(s, "p2", fresh), "004-e3: 疲労状態の相手だけ破壊")
}
{
    const s = game("004-red", "attack")
    const host = put(s, "p1", RED1)
    s.players.p1.hand = [C004]
    ownFlash(s)
    assert(kourin(s, C004, host) !== null, "004-e1: 赤のスピリットには《煌臨》できない")
}
{
    const s = game("004-summon")
    const rested = put(s, "p2", RED1, 1, true)
    s.players.p1.hand = [C004]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "004 を召喚")
    assert(s.players.p1.hand.length === 1, "004-e2: 召喚時は1枚だけドロー")
    assert(onField(s, "p2", rested), "004-e2: 《煌臨》していなければ破壊しない")
}

console.log("=== 2. BSC30-006 魔界拳鬼ナム ===")
{
    // 対話あり：コアを1個取り除いた後、続けて手札の紫のカードを《煌臨》する
    const s = game("006-chain", "attack", "p1", true)
    const host = put(s, "p1", PURPLE2)
    const a = put(s, "p2", RED1, 3)
    const b = put(s, "p2", RED1, 3)
    s.players.p1.hand = [C006, C004, PURPLE_KOURIN_SNAKE, C015]
    ownFlash(s)
    ok(kourin(s, C006, host), "006-e1: コスト2以上に《煌臨》")
    const reserve = s.players.p2.reserve
    answer(s, "p1", { instanceId: b.instanceId })
    assert(a.cores === 3 && b.cores === 2 && s.players.p2.reserve === reserve + 1, "006-e2: 選んだ相手のコア1個が相手のリザーブへ")
    for (let i = 0; i < 3 && s.pendingChoice?.kind === "option"; i++) answer(s, "p1", { option: "する" })
    if (s.pendingChoice?.kind === "card") {
        assert(JSON.stringify(s.pendingChoice.cardIndices) === "[0]", "006-e2: 候補は条件に合う紫の004だけ（妖蛇の条件・青は出ない。Q12121）")
        answer(s, "p1", { cardIndex: 0 })
    }
    assert(host.cardId === C004, "006-e2: 続けて004を《煌臨》した")
    assert(s.players.p1.soulCore?.zone === "trash", "006-e2: [ソウルコア]はトラッシュのまま")
    assert(s.players.p1.hand.filter((c) => c === RED1).length === 2, "006-e2: 重ねた004の煌臨時（2枚ドロー）が発揮")
}
{
    const s = game("006-decline", "attack", "p1", true)
    const host = put(s, "p1", PURPLE2)
    s.players.p1.hand = [C006, C004]
    ownFlash(s)
    ok(kourin(s, C006, host), "006 を《煌臨》（相手スピリットなし）")
    assert(s.pendingChoice !== null, "006-e2: 相手のコアが無くても《煌臨》の選択は出る")
    if (s.pendingChoice?.kind === "option") answer(s, "p1", { option: s.pendingChoice.options!.at(-1)! })
    else ok(handleAction(s, "p1", { type: "resolveChoice" }), "選ばない")
    assert(host.cardId === C006 && s.players.p1.hand.includes(C004) && s.pendingChoice === null, "006-e2: 断ったら重ねない")
}
{
    const s = game("006-cond", "attack")
    const host = put(s, "p1", PURPLE2)
    s.players.p1.hand = [C006, PURPLE_KOURIN_SNAKE]
    ownFlash(s)
    ok(kourin(s, C006, host), "006 を《煌臨》")
    assert(host.cardId === C006, "006-e2: 煌臨条件（妖蛇）を満たさない紫のカードは重ねられない（Q12121）")
    const s2 = game("006-cost1", "attack")
    const host2 = put(s2, "p1", RED1)
    s2.players.p1.hand = [C006]
    ownFlash(s2)
    assert(kourin(s2, C006, host2) !== null, "006-e1: コスト1には《煌臨》できない")
}

console.log("=== 3. BSC30-008 風魔ツバクラ・クロー ===")
{
    const mill = (s: GameState, by: PlayerId) =>
        resolveAction(s, by, null, { type: "discard", from: "deck", side: by === "p2" ? "opponent" : "own", count: 10 }, undefined, ["blue"], "spirit")
    const deck = () => [...Array.from({ length: 6 }, () => RED1), C008, ...Array.from({ length: 20 }, () => RED1)]
    const s = game("008-main", "main", "p2")
    s.players.p1.deck = deck()
    mill(s, "p2")
    assert(s.players.p1.trashCards.length === 10, "008-e1: デッキ破棄は途中で止まらず10枚（Q12125）")
    assert(s.players.p2.life === 3 && s.players.p2.trashCores === 2 && s.players.p2.reserve === 12, "008-e1: 相手のメインステップではライフ2個を相手のトラッシュへ")
    const s2 = game("008-attack", "attack", "p2")
    s2.players.p1.deck = deck()
    mill(s2, "p2")
    assert(s2.players.p2.life === 4 && s2.players.p2.trashCores === 1, "008-e1: メインステップ以外では1個")
    const s3 = game("008-own", "main", "p1")
    s3.players.p1.deck = deck()
    mill(s3, "p1")
    assert(s3.players.p1.trashCards.includes(C008) && s3.players.p2.life === 5, "008-e1: 自分の効果で破棄されても発揮しない")
    const s4 = game("008-summon")
    s4.players.p1.hand = [C008]
    ok(act(s4, "p1", { type: "summon", handIndex: 0 }), "008 を召喚")
    assert(s4.players.p1.field.spirits[0]?.cores === 2, "008-e2: ボイドからコア1個を自身に")
}

console.log("=== 4. BSC30-009 異牙忍クロキバ ===")
{
    const s = game("009-summon")
    const ult = put(s, "p2", ULT, 3)
    s.players.p1.hand = [C009]
    ok(act(s, "p1", { type: "summon", handIndex: 0 }), "009 を召喚")
    assert(ult.isRested && ult.heavyRested === true, "009-e1: 召喚時に相手のアルティメットを重疲労")
    const s2 = game("009-destroy")
    const me = put(s2, "p1", C009, 1)
    const opp = put(s2, "p2", RED1)
    const own = put(s2, "p1", RED1)
    oppDestroys(s2, me)
    assert(opp.isRested && opp.heavyRested === true && !own.isRested, "009-e2: 破壊時に相手1体だけ重疲労")
    for (const [cores, locked] of [[3, true], [1, false]] as const) {
        const s3 = game(`009-burst-${cores}`, "attack")
        const atk = put(s3, "p1", C009, cores)
        placeBurst(s3, "p2", X04)
        ok(act(s3, "p1", { type: "attack", instanceId: atk.instanceId }), `Lv${locked ? 2 : 1} の009でアタック`)
        assert(lockedFor(s3, "p2", "burst") === locked, `009-e3: Lv${locked ? "2 では相手はバーストを発動できない" : "1 では封じない"}`)
        assert(hasCard(s3, "p2", X04) === !locked, `009-e3: 相手の「アタック後」のバーストは${locked ? "発動しない" : "発動する"}`)
        const s4 = game(`009-other-${cores}`, "attack")
        put(s4, "p1", C009, cores)
        const o = put(s4, "p1", RED1)
        ok(act(s4, "p1", { type: "attack", instanceId: o.instanceId }), "別のスピリットでアタック")
        assert(!lockedFor(s4, "p2", "burst"), "009-e3: 009 以外のアタックでは封じない")
    }
}

console.log("=== 5. BSC30-013 戦国姫 凪沙 ===")
{
    // 相手のアタックに《煌臨》で応じ、シンボル2つのアタックではライフが減らない
    const s = game("013-kourin", "attack", "p2")
    const host = put(s, "p1", RED1)
    const two = put(s, "p2", TWO_SYMBOLS)
    const one = put(s, "p2", RED1)
    s.players.p1.hand = [C013]
    ok(act(s, "p2", { type: "attack", instanceId: two.instanceId }), "シンボル2つでアタック")
    ok(kourin(s, C013, host), "013-e1: 相手のアタックステップにコスト1以上へ《煌臨》")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 5, "013-e4: シンボル2つのアタックではライフは減らない")
    ok(act(s, "p2", { type: "attack", instanceId: one.instanceId }), "シンボル1つでアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 4, "013-e4: シンボル1つのアタックでは減る")
    resolveAction(s, "p2", two, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["purple"], "spirit")
    assert(s.players.p1.life === 3, "013-e4: シンボル2つの相手の効果では減る（Q12137）")
    const s2 = game("013-own", "attack")
    const h2 = put(s2, "p1", RED1)
    s2.players.p1.hand = [C013]
    ownFlash(s2)
    assert(kourin(s2, C013, h2) !== null, "013-e1: 自分のアタックステップには《煌臨》できない")
}
{
    const s = game("013-burst", "attack", "p2")
    placeBurst(s, "p1", C013)
    const victim = put(s, "p1", RED1)
    const two = put(s, "p2", TWO_SYMBOLS)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!onField(s, "p1", victim) && hasCard(s, "p1", C013), "013-e2: 相手による破壊後に召喚")
    ok(act(s, "p2", { type: "attack", instanceId: two.instanceId }), "シンボル2つでアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 5, "013-e3: 召喚時の効果でもライフは減らない")
    const s2 = game("013-burst-own")
    placeBurst(s2, "p1", C013)
    const v2 = put(s2, "p1", RED1)
    destroySpirit(s2, "p1", v2.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!hasCard(s2, "p1", C013) && s2.players.p1.burst === C013, "013-e2: 自分による破壊では発動しない")
}

console.log("=== 6. BSC30-015 煌臨童子・BSC30-017 煌臨明王 ===")
{
    // 015：煌臨元1枚なのでコスト5+1=6まで。続けて017を重ねると元は2枚でコスト8+2=10まで
    const s = game("015-chain", "attack", "p1", true)
    const host = put(s, "p1", TOUJIN1)
    const c6 = put(s, "p2", PURPLE6)
    const c7 = put(s, "p2", YELLOW7)
    s.players.p1.hand = [C015, C017, BLUE_KOURIN_PIRATE]
    ownFlash(s)
    ok(kourin(s, C015, host), "015-e1: 闘神に《煌臨》")
    if (s.pendingChoice?.kind === "target") answer(s, "p1", { instanceId: c6.instanceId })
    assert(!onField(s, "p2", c6) && onField(s, "p2", c7), "015-e2: コスト6は破壊、コスト7は対象外（自動で決まる）")
    for (let i = 0; i < 3 && s.pendingChoice?.kind === "option"; i++) answer(s, "p1", { option: "する" })
    if (s.pendingChoice?.kind === "card") {
        assert(JSON.stringify(s.pendingChoice.cardIndices) === "[0]", "015-e2: 条件を満たさない青（「海賊」）は候補に出ない（Q12142）")
        answer(s, "p1", { cardIndex: 0 })
    }
    if (s.pendingChoice?.kind === "target") answer(s, "p1", { instanceId: c7.instanceId })
    assert(host.cardId === C017, "015-e2: 続けて017を《煌臨》")
    assert(!onField(s, "p2", c7), "017-e2: コスト8以下（元2枚で10以下）を破壊")
}
{
    const s = game("017-plus", "attack")
    const host = put(s, "p1", C015)
    const nine = put(s, "p2", "BS33-059") // マッコウセラス（コスト9）
    s.players.p1.hand = [C017]
    ownFlash(s)
    ok(kourin(s, C017, host), "017-e1: 闘神＆コスト5以上に《煌臨》")
    assert(getCard("BS33-059").cost === 9 && !onField(s, "p2", nine), "017-e2: 元1枚で8+1=コスト9を破壊")
    const s2 = game("017-cost1", "attack")
    const h2 = put(s2, "p1", TOUJIN1)
    const h3 = put(s2, "p1", YELLOW7)
    s2.players.p1.hand = [C017, C015]
    ownFlash(s2)
    assert(kourin(s2, C017, h2) !== null, "017-e1: コスト1の闘神には重ねられない")
    assert(kourin(s2, C017, h3) !== null && kourin(s2, C015, h3) !== null, "015-e1・017-e1: 闘神でなければ重ねられない")
}

console.log("=== 7. BSC30-016 海賊衆頭領ムラカミキリ ===")
{
    const oppDraw = (s: GameState) => resolveAction(s, "p2", null, { type: "draw", count: 1 }, undefined, ["purple"], "magic")
    for (const [before, after] of [[4, 3], [3, 4]] as const) {
        const s = game(`016-burst-${before}`, "main", "p2")
        placeBurst(s, "p1", C016)
        s.players.p2.hand = Array.from({ length: before }, () => PURPLE2)
        oppDraw(s)
        assert(hasCard(s, "p1", C016), "016-e1: 相手の効果で相手の手札が増えた後に召喚")
        assert(s.players.p2.hand.length === after, `016-e1: 手札${before + 1}枚${after === 3 ? "はすべて破棄して3枚ドロー" : "では破棄しない（Q12144）"}`)
    }
    for (const [cores, nexus, expected] of [[3, true, true], [1, true, false], [3, false, false]] as const) {
        const s = game(`016-refresh-${cores}-${nexus}`, "attack")
        const me = put(s, "p1", C016, cores)
        const nx = nexus ? put(s, "p1", NEXUS, 0) : null
        const nx2 = nexus ? put(s, "p1", NEXUS, 0) : null
        ownFlash(s, me.instanceId)
        const err = act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: `${C016}-e2` })
        assert((err === null) === expected, `016-e2: Lv${cores === 3 ? 2 : 1}・ネクサス${nexus ? "あり" : "なし"}（${err ?? "使えた"}）`)
        assert(me.isRested === !expected, `016-e2: ${expected ? "回復する" : "疲労のまま"}`)
        if (!expected) continue
        assert([nx, nx2].filter((n) => n!.isRested).length === 1, "016-e2: ネクサス1つだけ疲労")
        ok(act(s, "p2", { type: "pass" }), "相手が見送る")
        assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: `${C016}-e2` }) !== null, "016-e2: ターンに1回")
    }
}

console.log("=== 8. 【装填】の4枚（020・021・023・024） ===")
for (const [brave, card] of [[C020, X02], [C021, BLUE_KOURIN_COST5], [C023, C006], [C024, C017]] as const) {
    const s = game(`souten-${brave}`, "attack", "p1", true)
    const b = put(s, "p1", brave)
    s.players.p1.hand = [card]
    ownFlash(s)
    ok(kourin(s, card, b), `${brave}: スピリット状態のブレイヴに《煌臨》`)
    assert(s.pendingChoice?.options?.includes("合体する") === true, `${brave}: 合体するかを選ぶ`)
    answer(s, "p1", { option: "合体する" })
    assert(b.cardId === card && b.braveRefs?.length === 1, `${brave}: 煌臨元のブレイヴが合体した`)
}
{
    const s = game("souten-decline", "attack", "p1", true)
    const b = put(s, "p1", C023)
    s.players.p1.hand = [C006]
    ownFlash(s)
    ok(kourin(s, C006, b), "023 に《煌臨》")
    answer(s, "p1", { option: "しない" })
    assert(b.cardId === C006 && (b.braveRefs?.length ?? 0) === 0, "023-e3: 断れば煌臨元のまま")
}
{
    // 020：スピリット2体かアルティメット2体（Q20960）
    const s = game("020-mixed", "attack")
    const host = combine(s, "p1", YELLOW7, 1, C020)
    const sp = put(s, "p2", RED1)
    const ult = put(s, "p2", ULT, 3)
    ok(act(s, "p1", { type: "attack", instanceId: host.instanceId }), "合体スピリットでアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: sp.instanceId }) !== null && act(s, "p2", { type: "block", instanceId: ult.instanceId }) !== null, "020-e3: スピリット1体とアルティメット1体ではブロックできない（Q20960）")
    const s2 = game("020-two", "attack", "p1", true)
    const h2 = combine(s2, "p1", YELLOW7, 1, C020)
    const a = put(s2, "p2", RED1)
    const b = put(s2, "p2", RED1)
    ok(act(s2, "p1", { type: "attack", instanceId: h2.instanceId }), "アタック2")
    closeFlash(s2)
    ok(act(s2, "p2", { type: "block", instanceId: a.instanceId }), "1体目")
    ok(act(s2, "p2", { type: "block", instanceId: b.instanceId }), "2体目")
    assert(s2.pendingChoice?.pid === "p1", "020-e3: どちらとバトルするかはアタック側が選ぶ（Q20961）")
    answer(s2, "p1", { instanceId: b.instanceId })
    assert(!onField(s2, "p2", b) || s2.battle?.blockerInstanceId === b.instanceId, "020-e3: 選んだ1体とだけバトルする")
    assert(onField(s2, "p2", a) && a.isRested, "020-e3: 選ばれなかった1体は疲労したまま（Q20962）")
}
{
    // 021：【重装甲：赤/緑/白】は合体中だけ
    for (const [color, combined, survives] of [["red", true, true], ["purple", true, false], ["red", false, false]] as const) {
        const s = game(`021-${color}-${combined}`)
        const host = combined ? combine(s, "p1", YELLOW7, 1, C021) : put(s, "p1", C021)
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, [color], "magic")
        assert(onField(s, "p1", host) === survives, `021-e3: ${combined ? "合体中" : "スピリット状態"}・${color} の破壊効果を${survives ? "受けない" : "受ける"}`)
    }
}
{
    // 023：トラッシュの黄コスト5以下 → 自身の順に召喚
    const s = game("023-burst", "attack", "p2")
    placeBurst(s, "p1", C023)
    put(s, "p1", RED1)
    s.players.p1.trashCards = [YELLOW6, C013, PURPLE2]
    oppDestroyEffect(s)
    assert(hasCard(s, "p1", C013), "023-e1: トラッシュの黄コスト3を召喚")
    assert(hasCard(s, "p1", C023) || s.players.p1.field.combinedBraves.some((b) => b.cardId === C023), "023-e1: その後、自身を召喚")
    assert(s.players.p1.trashCards.includes(YELLOW6) && s.players.p1.trashCards.includes(PURPLE2), "023-e1: コスト6の黄・紫は召喚できない")
    const s2 = game("023-burst-none", "attack", "p2")
    placeBurst(s2, "p1", C023)
    put(s2, "p1", RED1)
    s2.players.p1.trashCards = [YELLOW6]
    oppDestroyEffect(s2)
    assert(hasCard(s2, "p1", C023) && !hasCard(s2, "p1", YELLOW6), "023-e1: 召喚できる黄がなくても自身は召喚する")
    // 対話あり：トラッシュから選んで召喚し、その続きで自身を召喚する
    const s3 = game("023-burst-choice", "attack", "p2", true)
    placeBurst(s3, "p1", C023)
    put(s3, "p1", RED1)
    s3.players.p1.trashCards = [C013, YELLOW6, YELLOW3]
    oppDestroyEffect(s3)
    let chose = false
    for (let i = 0; i < 12 && s3.pendingChoice; i++) {
        const pc = s3.pendingChoice
        if (pc.kind === "card" && !chose) {
            chose = true
            assert(JSON.stringify(pc.cardIndices) === "[0,2]", `023-e1: 候補は黄のコスト5以下だけ（${JSON.stringify(pc.cardIndices)}）`)
            answer(s3, "p1", { cardIndex: 2 })
            continue
        }
        // 召喚は「合体しない／コア1個」など先頭の選択肢で進める
        ok(handleAction(s3, pc.pid, { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options![0]! } : {}) }), `残りの選択（${pc.prompt}）`)
    }
    assert(chose && hasCard(s3, "p1", YELLOW3) && !hasCard(s3, "p1", C013), "023-e1: 選んだ方を召喚")
    assert(hasCard(s3, "p1", C023) || s3.players.p1.field.combinedBraves.some((b) => b.cardId === C023), "023-e1: 選択から再開して自身も召喚")
}
{
    // 024：闘神を《煌臨》したら、闘神の自分のスピリットを好きなだけ煌臨元に足す（対話あり）
    const s = game("024-add", "attack", "p1", true)
    const host = combine(s, "p1", C015, 1, C024)
    const t1 = put(s, "p1", TOUJIN1)
    const t2 = put(s, "p1", TOUJIN1)
    const red = put(s, "p1", RED1)
    s.players.p1.hand = [C017]
    ownFlash(s)
    ok(kourin(s, C017, host), "合体スピリットに闘神を《煌臨》")
    const picked: string[] = []
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates.includes(t1.instanceId)) {
            assert(!pc.candidates.includes(red.instanceId), "024-e3: 闘神でないスピリットは選べない")
            picked.push(t1.instanceId)
            answer(s, "p1", { instanceId: t1.instanceId })
        } else ok(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options![0]! } : {}) }), `残りの選択（${pc.prompt}）`)
    }
    assert(picked.length === 1 && !onField(s, "p1", t1) && onField(s, "p1", t2), "024-e3: 選んだ1体だけ下に入る（好きなだけ＝1体で止められる）")
    assert(host.kourinOrigins?.filter((c) => c === TOUJIN1).length === 1, `024-e3: 煌臨元カードになった（${JSON.stringify(host.kourinOrigins)}）`)
}
{
    const s = game("024-nonfamily", "attack", "p1", true)
    const host = combine(s, "p1", C015, 1, C024)
    const t1 = put(s, "p1", TOUJIN1)
    s.players.p1.hand = [BLUE_KOURIN_COST5]
    ownFlash(s)
    ok(kourin(s, BLUE_KOURIN_COST5, host), "闘神でないカードを《煌臨》")
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        assert(!(pc.kind === "target" && pc.candidates.includes(t1.instanceId)), "024-e3: 闘神でなければ足せない")
        ok(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options![0]! } : {}) }), `残りの選択（${pc.prompt}）`)
    }
    assert(onField(s, "p1", t1), "024-e3: 闘神のスピリットは場に残る")
}

{
    // 【装填】で合体した《煌臨》そのものにも発揮する（合体は「《煌臨》したとき」より先。Q1115）
    const s = game("024-souten-self", "attack", "p1", true)
    const b = put(s, "p1", C024)
    const t1 = put(s, "p1", TOUJIN1)
    s.players.p1.hand = [C017]
    ownFlash(s)
    ok(kourin(s, C017, b), "スピリット状態の024に闘神を《煌臨》")
    answer(s, "p1", { option: "合体する" })
    let offered = false
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates.includes(t1.instanceId)) offered = true
        ok(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options![0]! } : {}) }), `残りの選択（${pc.prompt}）`)
    }
    assert(offered, "024-e3: 【装填】で合体した回の《煌臨》でも足せる")
}

console.log("=== 9. BSC30-X02 初代甲蛾頭首クワガオキナ ===")
{
    const s = game("x02-kourin", "attack")
    const host = put(s, "p1", NINJA6)
    const red = put(s, "p1", RED1)
    s.players.p1.hand = [X02]
    ownFlash(s)
    assert(kourin(s, X02, red) !== null, "X02-e1: 忍風でなければ重ねられない")
    ok(kourin(s, X02, host), "X02-e1: 忍風に《煌臨》")
    // 疲労にする所（summonExhausted）には発火の記録が無いので、制約が有効かも読む（part441 と同じ読み方）
    assert(hasGlobalConstraint(s, "summonExhausted"), "X02-e3: 【煌臨中】は制約が有効")
    // 【煌臨中】は両陣営の召喚に効く
    s.battle = null
    s.isFlashTiming = false
    s.phase = "main"
    s.turnPlayer = "p2"
    s.players.p2.hand = [RED1, C008]
    ok(act(s, "p2", { type: "summon", handIndex: 0 }), "相手が忍風でないスピリットを召喚")
    ok(act(s, "p2", { type: "summon", handIndex: 0 }), "相手が忍風のスピリットを召喚")
    const [a, b] = s.players.p2.field.spirits
    assert(a?.isRested === true && b?.isRested === false, "X02-e3: 忍風でないスピリットだけ疲労状態で召喚")
    // バースト効果の召喚も疲労状態（Q12155）
    s.turnPlayer = "p1"
    placeBurst(s, "p2", C013)
    resolveAction(s, "p1", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p2.field.spirits.find((x) => x.cardId === C013)?.isRested === true, "X02-e3: バーストで召喚されるスピリットも疲労状態（Q12155）")
    const s2 = game("x02-not-kourin", "main", "p2")
    put(s2, "p1", X02, 1)
    s2.players.p2.hand = [RED1]
    assert(!hasGlobalConstraint(s2, "summonExhausted"), "X02-e3: 【煌臨中】でなければ制約は無効")
    ok(act(s2, "p2", { type: "summon", handIndex: 0 }), "煌臨していないX02がいるときに召喚")
    assert(s2.players.p2.field.spirits[0]?.isRested === false, "X02-e3: 【煌臨中】でなければ回復状態")
}
for (const take of [true, false]) {
    const s = game(`x02-open-${take}`, "main", "p1", true)
    s.players.p1.deck = [X02, RED1, RED1, RED1]
    resolveAction(s, "p1", null, { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 2 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] }, undefined, ["green"], "spirit")
    assert(s.pendingChoice?.kind === "option", `X02-e2: 手札に加えるか選べる（Q12153。${s.pendingChoice?.prompt ?? "選択なし"}）`)
    const opts = s.pendingChoice?.options ?? []
    answer(s, "p1", { option: take ? opts[0]! : opts.at(-1)! })
    assert(s.players.p1.hand.includes(X02) === take, `X02-e2: ${take ? "手札に加えた" : "加えなかった"}`)
}
for (const [cores, rested, expected] of [[3, true, true], [1, true, false], [3, false, false]] as const) {
    const s = game(`x02-refresh-${cores}-${rested}`, "attack")
    const me = put(s, "p1", X02, cores)
    const opp = put(s, "p2", ULT, 3, rested)
    ownFlash(s, me.instanceId)
    const use = () => act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: `${X02}-e4` })
    const err = use()
    assert((err === null) === expected, `X02-e4: Lv${cores === 3 ? 2 : 1}・相手が${rested ? "疲労" : "回復"}状態（${err ?? "使えた"}）`)
    assert(me.isRested === !expected && onField(s, "p2", opp) === !expected, `X02-e4: ${expected ? "アルティメットを戻して回復" : "何も起きない"}`)
    if (!expected) continue
    put(s, "p2", RED1, 1, true)
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    assert(use() !== null, "X02-e4: ターンに1回")
}

console.log("=== 10. BSC30-X04 華王 千伽耶 ===")
{
    const setup = (name: string, trashCores: number, hand: string[]) => {
        const s = game(name, "attack", "p2", true)
        placeBurst(s, "p1", X04)
        s.players.p1.trashCores = trashCores
        s.players.p1.hand = hand
        const atk = put(s, "p2", RED1)
        ok(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手がアタック")
        for (let i = 0; i < 6 && s.pendingChoice && !s.pendingChoice.options?.some((o) => o.includes("ライフに置き")); i++) {
            const pc = s.pendingChoice
            ok(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options![0]! } : {}) }), `バーストの宣言など（${pc.prompt}）`)
        }
        return s
    }
    const s = setup("x04-both", 2, [C013, RED1])
    assert(hasCard(s, "p1", X04), "X04-e1: 相手のアタック後に召喚")
    answer(s, "p1", { option: "ライフに置き" })
    if (s.pendingChoice?.kind === "option") answer(s, "p1", { option: "発動する" })
    if (s.pendingChoice?.kind === "card") answer(s, "p1", { cardIndex: 0 })
    assert(s.players.p1.life === 6 && s.players.p1.trashCores === 1, "X04-e1: トラッシュのコア1個をライフへ")
    assert(s.players.p1.burst === C013 && s.players.p1.hand.length === 1, "X04-e1: 手札のバーストをセット")
    const d = setup("x04-decline", 2, [C013])
    answer(d, "p1", { option: "何もしない" })
    assert(d.players.p1.life === 5 && d.players.p1.burst === null, "X04-e1: 断れば置きもセットもしない")
    const n = setup("x04-nocore", 0, [C013])
    assert(hasCard(n, "p1", X04) && n.players.p1.life === 5 && n.players.p1.burst === null && n.pendingChoice === null, "X04-e1: トラッシュにコアがなければ召喚だけ")
    const h = setup("x04-nohand", 2, [RED1])
    assert(hasCard(h, "p1", X04) && h.players.p1.life === 5 && h.pendingChoice === null, "X04-e1: セットできるカードがなければライフにも置かない")
}
{
    const s = game("x04-soul", "attack", "p2")
    placeBurst(s, "p1", X04)
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [C013]
    const atk = put(s, "p2", RED1)
    ok(act(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手がアタック")
    assert(hasCard(s, "p1", X04) && s.players.p1.life === 5 && s.players.p1.hand.includes(C013), "X04-e1: トラッシュが[ソウルコア]だけなら何もしない")
}
for (const [mode, cores] of [["attack", 3], ["block", 3], ["attack", 1]] as const) {
    const s = game(`x04-kido-${mode}-${cores}`, "attack", mode === "attack" ? "p1" : "p2")
    const me = put(s, "p1", X04, cores)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    me.soulCoreOn = true
    placeBurst(s, "p1", C013)
    const opp = put(s, "p2", ULT, 3)
    if (mode === "attack") ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "X04 でアタック")
    else {
        const atk = put(s, "p2", TWO_SYMBOLS)
        ok(act(s, "p2", { type: "attack", instanceId: atk.instanceId }), "相手がアタック")
        closeFlash(s)
        ok(act(s, "p1", { type: "block", instanceId: me.instanceId }), "X04 でブロック")
    }
    const fired = cores >= 2
    assert(hasCard(s, "p1", C013) === fired, `X04-${mode === "attack" ? "e2" : "e3"}: Lv${fired ? "2以上は条件を無視してSバーストを発動" : "1では起導しない"}`)
    const soulZone: string | undefined = s.players.p1.soulCore?.zone
    assert((soulZone === "trash") === fired, `X04: [ソウルコア]は${fired ? "トラッシュへ" : "そのまま"}`)
    const gone = s.players.p2.deck.at(-1)
    assert(fired ? s.players.p2.deck.length === 41 && gone !== RED1 : onField(s, "p2", opp), `X04: バースト発動後、相手1体を${fired ? "デッキの下に戻す" : "戻さない"}`)
}
{
    // 対話あり：起導を断る／承認して、戻す相手を選ぶ
    for (const accept of [true, false]) {
        const s = game(`x04-kido-choice-${accept}`, "attack", "p1", true)
        const me = put(s, "p1", X04, 3)
        s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
        me.soulCoreOn = true
        placeBurst(s, "p1", C013)
        const a = put(s, "p2", RED1)
        const u = put(s, "p2", ULT, 3)
        ok(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }), "X04 でアタック")
        // 断るときは option を省いて答える（選択肢は「発動する」だけ）
        answer(s, "p1", accept ? { option: "発動する" } : {})
        for (let i = 0; i < 12 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.kind === "target" && pc.candidates.includes(u.instanceId)) {
                assert(pc.candidates.includes(a.instanceId) && hasCard(s, "p1", C013), "X04-e2: バーストを解決してから、スピリット/アルティメットの両方を候補に選ぶ")
                answer(s, "p1", { instanceId: u.instanceId })
            } else ok(handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options![0]! } : {}) }), `残りの選択（${pc.prompt}）`)
        }
        assert(hasCard(s, "p1", C013) === accept && onField(s, "p2", u) === !accept && onField(s, "p2", a), `X04-e2: ${accept ? "選んだアルティメットだけ戻る" : "断れば何も起きない"}`)
    }
}
{
    const s = game("x04-kido-none", "attack")
    const me = put(s, "p1", X04, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    me.soulCoreOn = true
    const opp = put(s, "p2", ULT, 3)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "Sバーストなしでアタック")
    assert(s.players.p1.soulCore?.zone === "instance" && onField(s, "p2", opp), "X04-e2: Sバーストがなければ[ソウルコア]も払わない")
}

console.log("すべてのチェックに合格しました 🎉（part1946）")
