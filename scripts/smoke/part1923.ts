// smoke パート1923（BS43 u03 緑・多色16枚：既存部品での全エントリ発火と条件不成立。#1996）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules/symbols"
import { burstActivationForbidden } from "../../shared/rules/constraints"

const C021 = "BS43-021" // 王獣一族サボネコ
const C022 = "BS43-022" // 風魔カマハシ
const C024 = "BS43-024" // タケノコアラ
const C026 = "BS43-026" // 異牙忍ジャガラ
const C027 = "BS43-027" // 百刀衆キリギリ
const C028 = "BS43-028" // 甲蛾忍ニジュウボシ
const C029 = "BS43-029" // アマツバセイバー
const C030 = "BS43-030" // 翠王獣ノマ・ティグリナ
const C032 = "BS43-032" // 百刀衆筆頭クワガンリュウ
const C082 = "BS43-082" // たけのこの隠れ里
const RV012 = "BS43-RV012" // くノ一ジョロウ
const RV013 = "BS43-RV013" // 重装蟲キャタバルガ
const RV014 = "BS43-RV014" // 要塞蟲ラルバ
const RV015 = "BS43-RV015" // 忍者サルトベ
const C031 = "BS43-031" // 草の上忍オトギリ
const RVX02 = "BS43-RVX02" // 聖皇ジークフリーデン

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE1 = "BS01-074" // バーサーカー・ガン（白・コスト1・バニラ）
const BRAVE5 = "BS10-063" // 飛槍獣バリ・スター（赤・コスト5・ブレイヴ）
const MAGIC = "BS01-144" // サイレントウォール（白・コスト4・マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: Record<string, string> = {
        [C021]: "王獣一族サボネコ", [C022]: "風魔カマハシ", [C024]: "タケノコアラ",
        [C026]: "異牙忍ジャガラ", [C027]: "百刀衆キリギリ", [C028]: "甲蛾忍ニジュウボシ",
        [C029]: "アマツバセイバー", [C030]: "翠王獣ノマ・ティグリナ", [C032]: "百刀衆筆頭クワガンリュウ",
        [C082]: "たけのこの隠れ里", [RV012]: "くノ一ジョロウ", [RV013]: "重装蟲キャタバルガ",
        [RV014]: "要塞蟲ラルバ", [RV015]: "忍者サルトベ", [C031]: "草の上忍オトギリ",
        [RVX02]: "聖皇ジークフリーデン",
    }
    for (const [id, name] of Object.entries(names)) assert(getCard(id).name === name, id)
    assert(getCard(VANILLA).effects.length === 0 && getCard(WHITE1).colors.includes("white"), "補助カード")
    assert(getCard(BRAVE5).type === "brave" && getCard(BRAVE5).cost === 5, "BRAVE5")
    assert(getCard(C021).family.includes("剣獣") && getCard(C022).family.includes("爪鳥"), "系統確認")
}

function game(seed: string, phase: "main" | "attack" = "main", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].excludedCards = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function answerChoices(s: GameState): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const yes = pc.options?.find((o) => o.includes("発動") || o === "yes" || o.includes("する"))
            handleAction(s, pc.pid, { type: "resolveChoice", option: yes ?? pc.options![0]! })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
        } else if (pc.kind === "card") {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: 0 })
        } else break
    }
}

console.log("=== 1. BS43-021 王獣一族サボネコ（アクセル：相手トラッシュ除外→枚数ぶん疲労） ===")
{
    const s = game("021-accel")
    const o1 = put(s, "p2", VANILLA, 1)
    const o2 = put(s, "p2", VANILLA, 1)
    const o3 = put(s, "p2", VANILLA, 1)
    s.players.p2.trashCards = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C021]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-021-e1" }) === null, "021-e1アクセル")
    assert(s.players.p2.excludedCards.length === 3 && s.players.p2.trashCards.length === 1, "021-e1: 相手トラッシュ3枚を除外")
    assert(o1.isRested && o2.isRested && o3.isRested, "021-e1: 除外した枚数ぶん相手スピリットを疲労")
    assert(s.players.p1.tegamoto.includes(C021), "021-e1: 発揮後に手元へ")

    const s2 = game("021-accel-none")
    const o = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C021]
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-021-e1" }) === null, "021-e1アクセル2")
    assert(!o.isRested, "021-e1(動かない): 除外0枚なら疲労しない")
}

console.log("=== 2. BS43-022 風魔カマハシ（デッキ破棄不可・メインステップ赤シンボル追加） ===")
{
    const s = game("022")
    const me = put(s, "p1", C022, 1)
    const opp = put(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", opp, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["red"], "magic")
    assert(s.players.p1.deck.length === deckBefore, "022-e1: お互いのデッキは破棄されない")
    assert(countSymbols(s.players.p1, ["red"]) === 1, "022-e2: 自分のメインステップで赤シンボル1つ追加")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["red"]) === 0, "022-e2(動かない): 相手のターンでは追加されない")
    assert(me.cardId === C022, "022本体")
}

console.log("=== 3. BS43-024 タケノコアラ（デッキ破棄不可・アタック時コア+1） ===")
{
    const s = game("024", "attack")
    const me = put(s, "p1", C024, 1)
    const opp = put(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", me, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["green"], "spirit")
    assert(s.players.p2.deck.length === deckBefore, "024-e1: 相手のデッキも破棄されない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "024アタック")
    assert(me.cores === 2, "024-e2: アタック時にボイドからコア1個")
    assert(opp.cardId === VANILLA, "024相手")
}

console.log("=== 4. BS43-026 異牙忍ジャガラ（煌臨：緑・召喚/煌臨時疲労・煌臨中Lv2アタック時デッキ下） ===")
{
    const s = game("026-kourin", "attack")
    const host = put(s, "p1", C024, 3) // 緑・Lv2
    const opp = put(s, "p2", VANILLA, 1)
    const dummy = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C026]
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "026-e1: 緑に煌臨")
    assert(host.cardId === C026 && opp.isRested, "026-e3: 煌臨時に相手1体を疲労")

    const s2 = game("026-summon")
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C026]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "026召喚")
    assert(opp2.isRested, "026-e2: 召喚時に相手1体を疲労")

    const s3 = game("026-attack", "attack")
    const atk = put(s3, "p1", C026, 3, [C024]) // 煌臨中Lv2
    const rested = put(s3, "p2", VANILLA, 1)
    rested.isRested = true
    const refreshed = put(s3, "p2", VANILLA, 1)
    const deckBefore = s3.players.p2.deck.length
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "026アタック")
    assert(!s3.players.p2.field.spirits.includes(rested) && s3.players.p2.deck.length === deckBefore + 1, "026-e4: 疲労状態の相手をデッキの下へ")
    assert(s3.players.p2.field.spirits.includes(refreshed), "026-e4: 回復状態の相手は残る")

    const s4 = game("026-attack-nokourin", "attack")
    const atk4 = put(s4, "p1", C026, 3) // 煌臨中でないLv2
    const rested4 = put(s4, "p2", VANILLA, 1)
    rested4.isRested = true
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    assert(s4.players.p2.field.spirits.includes(rested4), "026-e4(動かない): 煌臨中でなければ戻さない")
}

console.log("=== 5. BS43-027 百刀衆キリギリ（百刀回復でコア・最初のアタックで回復） ===")
{
    const s = game("027-refresh", "attack")
    const me = put(s, "p1", C027, 1)
    const hyakuto = put(s, "p1", C032, 1)
    hyakuto.isRested = true
    resolveAction(s, "p1", me, { type: "refresh", count: 1, filter: { nameContains: "百刀" } }, undefined, ["green"], "spirit")
    assert(!hyakuto.isRested && hyakuto.cores === 2, "027-e1: 百刀が回復したときそのスピリットにコア1個")

    const s2 = game("027-refresh-main", "main")
    const me2 = put(s2, "p1", C027, 1)
    const hyakuto2 = put(s2, "p1", C032, 1)
    hyakuto2.isRested = true
    resolveAction(s2, "p1", me2, { type: "refresh", count: 1, filter: { nameContains: "百刀" } }, undefined, ["green"], "spirit")
    assert(hyakuto2.cores === 1, "027-e1(動かない): メインステップでは置かれない")

    const s3 = game("027-first", "attack")
    const atk = put(s3, "p1", C027, 3) // Lv2
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "027アタック")
    assert(!atk.isRested, "027-e2: 最初のアタックで回復する")

    const s4 = game("027-second", "attack")
    const first = put(s4, "p1", VANILLA, 1)
    const atk4 = put(s4, "p1", C027, 3)
    handleAction(s4, "p1", { type: "attack", instanceId: first.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    handleAction(s4, "p2", { type: "takeLife" })
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "0272回目アタック")
    assert(atk4.isRested, "027-e2(動かない): 2体目のアタックでは回復しない")
}

console.log("=== 6. BS43-028 甲蛾忍ニジュウボシ（アタック時疲労+コア・連鎖赤ドロー） ===")
{
    const s = game("028", "attack")
    const atk = put(s, "p1", C028, 1)
    put(s, "p1", VANILLA, 1) // 赤シンボル
    const opp = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "028アタック")
    assert(opp.isRested && atk.cores === 2, "028-e1: 相手1体疲労＋自身にコア1個")
    assert(s.players.p1.hand.length === 1, "028-e1連鎖: 赤シンボルで1ドロー")

    const s2 = game("028-nored", "attack")
    const atk2 = put(s2, "p1", C028, 1)
    put(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(s2.players.p1.hand.length === 0, "028-e1連鎖(動かない): 赤シンボルが無ければドローしない")
}

console.log("=== 7. BS43-029 アマツバセイバー（召喚時コア2・Lv2アタック時爪鳥にバースト禁止付与） ===")
{
    const s = game("029-summon")
    s.players.p1.hand = [C029]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "029召喚")
    const me = s.players.p1.field.spirits.find((x) => x.cardId === C029)!
    assert(me.cores === 3, "029-e1: 召喚時にボイドからコア2個")

    const s2 = game("029-grant", "attack")
    const atk = put(s2, "p1", C029, 3) // Lv2
    const bird = put(s2, "p1", C022, 1) // 爪鳥
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "029アタック")
    const granted = [atk, bird].find((x) => s2.timedEffects.some((r) => r.target.kind === "instance"
        && r.target.instanceId === x.instanceId && JSON.stringify(r.content).includes("grantTrigger")))
    assert(granted !== undefined, "029-e2: 爪鳥1体にアタック時バースト禁止を与える")
    // 付与を受けた爪鳥がアタックすると相手バースト発動不可
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    granted!.isRested = false
    assert(handleAction(s2, "p1", { type: "attack", instanceId: granted!.instanceId }) === null, "爪鳥アタック")
    assert(s2.timedEffects.some((r) => JSON.stringify(r.content).includes("battleLock")), "029-e2: 爪鳥のアタック時に相手バースト発動不可の期間効果")

    const s3 = game("029-grant-lv1", "attack")
    const atk3 = put(s3, "p1", C029, 1) // Lv1
    put(s3, "p1", C022, 1)
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(!s3.timedEffects.some((r) => JSON.stringify(r.content).includes("grantTrigger")), "029-e2(動かない): Lv1では与えない")
}

console.log("=== 8. BS43-030 翠王獣ノマ・ティグリナ（煌臨：剣獣・旋風重疲労・煌臨中王獣アタック中バースト禁止） ===")
{
    const s = game("030-kourin", "attack")
    const host = put(s, "p1", C021, 1) // 剣獣
    const opp = put(s, "p2", VANILLA, 1)
    const dummy = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C030]
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "030-e1: 剣獣に煌臨")
    assert(host.cardId === C030 && opp.isRested, "030-e2: 煌臨時に相手1体を重疲労")

    const s2 = game("030-attack", "attack")
    const atk = put(s2, "p1", C030, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "030アタック")
    assert(opp2.isRested, "030-e3: アタック時に相手1体を重疲労")

    const s3 = game("030-lock", "attack")
    put(s3, "p1", C030, 2, [C021]) // 煌臨中Lv2
    const ouju = put(s3, "p1", C021, 1) // 王獣
    assert(handleAction(s3, "p1", { type: "attack", instanceId: ouju.instanceId }) === null, "王獣アタック")
    assert(burstActivationForbidden(s3, "p2", "ownLifeDamaged", MAGIC), "030-e4: 王獣アタック中は相手バースト発動不可")

    const s4 = game("030-lock-lv1", "attack")
    put(s4, "p1", C030, 1, [C021]) // 煌臨中Lv1
    const ouju4 = put(s4, "p1", C021, 1)
    handleAction(s4, "p1", { type: "attack", instanceId: ouju4.instanceId })
    assert(!burstActivationForbidden(s4, "p2", "ownLifeDamaged", MAGIC), "030-e4(動かない): Lv1では止まらない")
}

console.log("=== 9. BS43-032 百刀衆筆頭クワガンリュウ（煌臨コスト4以上・フラッシュ百刀無償召喚で回復・回復時バウンス） ===")
{
    const s = game("032-kourin", "attack")
    const host = put(s, "p1", C027, 1) // コスト4
    const dummy = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C032]
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "032-e1: コスト4以上に煌臨")

    const s2 = game("032-activated", "attack", true)
    const atk = put(s2, "p1", C032, 1)
    s2.players.p1.hand = [C027] // 百刀
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "032アタック")
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: atk.instanceId, effectId: "BS43-032-e2" }) === null, "032-e2起動")
    answerChoices(s2)
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C027), "032-e2: 手札の百刀をコストを支払わずに召喚")
    assert(!atk.isRested, "032-e2: 召喚することで回復する")

    const s3 = game("032-activated-none", "attack")
    const atk3 = put(s3, "p1", C032, 1)
    s3.players.p1.hand = [VANILLA]
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: atk3.instanceId, effectId: "BS43-032-e2" }) !== null, "032-e2(動かない): 手札に百刀が無ければ起動できない")

    const s4 = game("032-refresh", "attack")
    put(s4, "p1", C032, 2) // Lv2
    const ally = put(s4, "p1", VANILLA, 1)
    ally.isRested = true
    const restedOpp = put(s4, "p2", VANILLA, 1)
    restedOpp.isRested = true
    resolveAction(s4, "p1", ally, { type: "refresh", target: "self" }, undefined, ["red"], "spirit")
    assert(!s4.players.p2.field.spirits.includes(restedOpp) && s4.players.p2.hand.includes(VANILLA), "032-e3: 自分スピリット回復時に疲労状態の相手を手札へ")

    const s5 = game("032-refresh-lv1", "attack")
    put(s5, "p1", C032, 1) // Lv1
    const ally5 = put(s5, "p1", VANILLA, 1)
    ally5.isRested = true
    const restedOpp5 = put(s5, "p2", VANILLA, 1)
    restedOpp5.isRested = true
    resolveAction(s5, "p1", ally5, { type: "refresh", target: "self" }, undefined, ["red"], "spirit")
    assert(s5.players.p2.field.spirits.includes(restedOpp5), "032-e3(動かない): Lv1では戻さない")
}

console.log("=== 10. BS43-082 たけのこの隠れ里（コアステップ置換ドロー重複なし・剣獣ライフ減少で追加1点） ===")
{
    const s = game("082-core")
    put(s, "p1", C082, 0)
    put(s, "p1", C082, 0)
    const reserveBefore = s.players.p1.reserve
    fireStepTriggers(s, "core")
    assert(s.players.p1.hand.length === 1, "082-e1: 2つあっても重複せず1枚ドロー（Q22832）")
    assert(s.players.p1.reserve === reserveBefore, "082-e1: コアステップのコアは置かれない")

    const s2 = game("082-life", "attack")
    put(s2, "p1", C082, 2) // Lv2
    const kenju = put(s2, "p1", C021, 1) // 剣獣
    assert(handleAction(s2, "p1", { type: "attack", instanceId: kenju.instanceId }) === null, "剣獣アタック")
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.life === 3, "082-e2: 剣獣のアタックでライフ減少＋追加で相手ライフのコア1個がリザーブへ")

    const s3 = game("082-life-nonkenju", "attack")
    put(s3, "p1", C082, 2)
    const other = put(s3, "p1", VANILLA, 1) // 地竜
    handleAction(s3, "p1", { type: "attack", instanceId: other.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.players.p2.life === 4, "082-e2(動かない): 剣獣でなければ追加で減らない")

    const s4 = game("082-life-lv1", "attack")
    put(s4, "p1", C082, 0) // Lv1
    const kenju4 = put(s4, "p1", C021, 1)
    handleAction(s4, "p1", { type: "attack", instanceId: kenju4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    handleAction(s4, "p2", { type: "takeLife" })
    assert(s4.players.p2.life === 4, "082-e2(動かない): Lv1では追加で減らない")
}

console.log("=== 11. BS43-RV012 くノ一ジョロウ（神速・召喚時疲労+連鎖赤で合体ブレイヴ破壊） ===")
{
    const s = game("rv012-soku", "attack")
    const dummy = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [RV012]
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 }) === null, "RV012-e1: フラッシュで神速召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV012), "RV012-e1: 場に出た")

    const s2 = game("rv012-rensa")
    put(s2, "p1", VANILLA, 1) // 赤シンボル
    const oppHost = put(s2, "p2", C029, 1) // コスト5（ブレイヴ合体条件）
    const brave = attachBrave(s2, "p2", oppHost, BRAVE5)
    const oppBig = put(s2, "p2", RVX02, 6) // 疲労の自動選択先（合体ブレイヴより優先させる）
    s2.players.p1.hand = [RV012]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "RV012召喚")
    assert(oppBig.isRested, "RV012-e2: 召喚時に相手1体を疲労")
    assert(!s2.players.p2.field.combinedBraves.includes(brave), "RV012-e2連鎖: 赤シンボルで合体ブレイヴ1つ破壊")

    const s3 = game("rv012-nored")
    const oppHost3 = put(s3, "p2", C029, 1)
    const brave3 = attachBrave(s3, "p2", oppHost3, BRAVE5)
    put(s3, "p2", RVX02, 6)
    s3.players.p1.hand = [RV012]
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(s3.players.p2.field.combinedBraves.includes(brave3), "RV012-e2連鎖(動かない): 赤シンボルが無ければ破壊しない")
}

console.log("=== 12. BS43-RV013 重装蟲キャタバルガ（召喚時コスト3以下すべて疲労・アタック時コア） ===")
{
    const s = game("rv013-summon")
    const ownLow = put(s, "p1", VANILLA, 1) // コスト1
    const oppLow = put(s, "p2", C026, 1) // コスト3
    const oppHigh = put(s, "p2", C027, 1) // コスト4
    s.players.p1.hand = [RV013]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV013召喚")
    assert(ownLow.isRested && oppLow.isRested, "RV013-e1: 両陣営のコスト3以下すべて疲労")
    assert(!oppHigh.isRested, "RV013-e1: コスト4は疲労しない")

    const s2 = game("rv013-attack", "attack")
    const atk = put(s2, "p1", RV013, 1)
    const coresBefore = s2.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "RV013アタック")
    assert(s2.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0) === coresBefore + 1, "RV013-e2: アタック時に自分のスピリットにコア1個")
}

console.log("=== 13. BS43-RV014 要塞蟲ラルバ（召喚時白2体にコア・Lv2白扱い・重装甲赤） ===")
{
    const s = game("rv014-summon")
    const w1 = put(s, "p1", WHITE1, 1)
    const w2 = put(s, "p1", WHITE1, 1)
    const green = put(s, "p1", C024, 1)
    s.players.p1.hand = [RV014]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV014召喚")
    assert(w1.cores === 2 && w2.cores === 2 && green.cores === 1, "RV014-e1: 白のスピリット2体にコア1個ずつ")

    const s2 = game("rv014-color")
    const me = put(s2, "p1", RV014, 2) // Lv2
    assert(countSymbols(s2.players.p1, ["white"]) === 1, "RV014-e2: Lv2でシンボルは白としても扱う")
    me.cores = 1
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["white"]) === 0, "RV014-e2(動かない): Lv1では白扱いしない")

    const s3 = game("rv014-armor")
    const me3 = put(s3, "p1", RV014, 2) // Lv2
    const opp = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s3.players.p1.field.spirits.includes(me3), "RV014-e3: 相手の赤の効果を受けない")
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1 }, undefined, ["green"], "spirit")
    assert(!s3.players.p1.field.spirits.includes(me3), "RV014-e3(動かない): 緑の効果は受ける")
}

console.log("=== 14. BS43-RV015 忍者サルトベ（破棄時無償召喚・召喚時手札破棄・バトル終了時手札へ） ===")
{
    const s = game("rv015-hand")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [RV015]
    resolveAction(s, "p2", opp, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV015), "RV015-e1: 相手の効果で手札から破棄されたとき無償召喚")

    const s2 = game("rv015-deck")
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.deck[0] = RV015
    resolveAction(s2, "p2", opp2, { type: "discard", from: "deck", side: "opponent", count: 1 }, undefined, ["red"], "spirit")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === RV015), "RV015-e2: 相手の効果でデッキから破棄されたとき無償召喚")

    const s3 = game("rv015-summon")
    const oppSpirit = put(s3, "p2", VANILLA, 1)
    s3.players.p2.hand = [VANILLA] // スピリットカード
    s3.players.p1.hand = [RV015]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "RV015召喚")
    assert(s3.players.p2.hand.length === 0 && oppSpirit.isRested, "RV015-e3: 相手手札1枚破棄・スピリットカードなら相手1体疲労")

    const s4 = game("rv015-summon-magic")
    const oppSpirit4 = put(s4, "p2", VANILLA, 1)
    s4.players.p2.hand = [MAGIC]
    s4.players.p1.hand = [RV015]
    handleAction(s4, "p1", { type: "summon", handIndex: 0 })
    assert(s4.players.p2.hand.length === 0 && !oppSpirit4.isRested, "RV015-e3(動かない): マジックカードなら疲労しない")

    const s5 = game("rv015-battle-end", "attack")
    const atk = put(s5, "p1", RV015, 3) // Lv2
    assert(handleAction(s5, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "RV015アタック")
    handleAction(s5, "p2", { type: "pass" })
    handleAction(s5, "p1", { type: "pass" })
    handleAction(s5, "p2", { type: "takeLife" })
    assert(!s5.players.p1.field.spirits.includes(atk) && s5.players.p1.hand.includes(RV015), "RV015-e4: Lv2バトル終了時に手札に戻る")

    const s6 = game("rv015-battle-end-lv1", "attack")
    const atk6 = put(s6, "p1", RV015, 1) // Lv1
    handleAction(s6, "p1", { type: "attack", instanceId: atk6.instanceId })
    handleAction(s6, "p2", { type: "pass" })
    handleAction(s6, "p1", { type: "pass" })
    handleAction(s6, "p2", { type: "takeLife" })
    assert(s6.players.p1.field.spirits.includes(atk6), "RV015-e4(動かない): Lv1では戻らない")
}

console.log("=== 15. BS43-031 草の上忍オトギリ（召喚時忍風にコア2・旋風重疲労+連鎖赤ネクサス破壊） ===")
{
    const s = game("031-summon")
    s.players.p1.hand = [C031]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "031召喚")
    const me = s.players.p1.field.spirits.find((x) => x.cardId === C031)!
    assert(me.cores === 3, "031-e1: 召喚時に忍風の自分のスピリットにコア2個")

    const s2 = game("031-attack", "attack")
    const atk = put(s2, "p1", C031, 2) // Lv2
    put(s2, "p1", VANILLA, 1) // 赤シンボル
    const opp = put(s2, "p2", VANILLA, 1)
    const oppNexus = put(s2, "p2", C082, 0)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "031アタック")
    assert(opp.isRested, "031-e2: 旋風で相手1体重疲労")
    assert(!s2.players.p2.field.nexuses.includes(oppNexus), "031-e3連鎖: 赤シンボルで相手ネクサス1つ破壊")

    const s3 = game("031-attack-lv1", "attack")
    const atk3 = put(s3, "p1", C031, 1) // Lv1
    const opp3 = put(s3, "p2", VANILLA, 1)
    const oppNexus3 = put(s3, "p2", C082, 0)
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(!opp3.isRested && s3.players.p2.field.nexuses.includes(oppNexus3), "031-e2/e3(動かない): Lv1では発揮しない")
}

console.log("=== 16. BS43-RVX02 聖皇ジークフリーデン（Sバースト・召喚時オープン回収・Lv2コスト合計8破壊） ===")
{
    const s = game("rvx02-burst")
    const opp = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", RVX02)
    s.turnPlayer = "p2"
    resolveAction(s, "p2", opp, { type: "draw", count: 1 }, undefined, ["red"], "magic")
    answerChoices(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RVX02), "RVX02-e1: 相手の効果で相手手札が増えた後にSバースト無償召喚")

    const s2 = game("rvx02-summon")
    s2.players.p1.deck[0] = RVX02 // 古竜・武装スピリット
    s2.players.p1.deck[1] = C032 // 殻人スピリット（対象外）
    s2.players.p1.deck[2] = MAGIC
    s2.players.p1.hand = [RVX02]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "RVX02召喚")
    assert(s2.players.p1.hand.includes(RVX02) && !s2.players.p1.hand.includes(C032), "RVX02-e2: 古竜/武装スピリットだけ手札に加える")
    assert(s2.players.p1.trashCards.includes(C032) && s2.players.p1.trashCards.includes(MAGIC), "RVX02-e2: 残りは破棄")

    const s3 = game("rvx02-attack", "attack")
    const atk = put(s3, "p1", RVX02, 2) // Lv2
    const o4a = put(s3, "p2", C027, 1) // コスト4
    const o4b = put(s3, "p2", C027, 1) // コスト4
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "RVX02アタック")
    assert(!s3.players.p2.field.spirits.includes(o4a) && !s3.players.p2.field.spirits.includes(o4b), "RVX02-e3: コスト合計8まで破壊")
    const s3b = game("rvx02-attack-over", "attack")
    const atk3b = put(s3b, "p1", RVX02, 2)
    put(s3b, "p2", C029, 1) // コスト5
    put(s3b, "p2", C027, 1) // コスト4（合計9で両方は壊せない）
    handleAction(s3b, "p1", { type: "attack", instanceId: atk3b.instanceId })
    assert(s3b.players.p2.field.spirits.length === 1, "RVX02-e3: 合計8を超える組み合わせは壊せない")

    const s4 = game("rvx02-attack-brave", "attack")
    const atk4 = put(s4, "p1", RVX02, 2)
    const host = put(s4, "p2", C031, 1) // コスト6＋ブレイヴ5＝合体コスト11
    attachBrave(s4, "p2", host, BRAVE5)
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    assert(!s4.players.p2.field.spirits.includes(host), "RVX02-e3: ブレイヴのコストを無視して合計8以内なら破壊")

    const s5 = game("rvx02-attack-lv1", "attack")
    const atk5 = put(s5, "p1", RVX02, 1) // Lv1
    const o5b = put(s5, "p2", C027, 1)
    handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId })
    assert(s5.players.p2.field.spirits.includes(o5b), "RVX02-e3(動かない): Lv1では破壊しない")
    assert(effectiveBp(s5, "p1", atk5) > 0, "RVX02本体")
}

console.log("すべてのチェックに合格しました 🎉（part1923）")
