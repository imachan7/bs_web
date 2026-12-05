// smoke パート1270（BS28 u01：【Uハンド】・バースト召喚条件無視・2色ソウルとチーム付与。issue #824）
// 新しく足した部品だけを、動く場面と動かない場面で確認する。
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    giveTimedToPlayer,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost } from "../../shared/cost"
import { instTeams, ownTeamAtLeast } from "../../shared/rules/level"
import { placeBurst } from "../../server/src/logic/EffectModules"

const ULT54 = "BS28-054" // 炎極天リューマン・バースト（赤・【Uハンド】：赤）
const HAND_BURST = "BS24-008" // エクリプス・ドラゴン（赤・バースト：自分のライフ減少後→召喚）
const HAND_BURST2 = "BS16-X01" // 爆炎の覇王ロード・ドラゴン・バゼル（赤・バースト：自分のライフ減少後→召喚）
const NONRED = "SJ14-25" // アルティメット・グレイザー（白・バースト：自分のライフ減少後→召喚）
const ULT21 = "SJ14-21" // アルティメット・ロード・ドラゴン（赤・バースト：自分のライフ減少後→召喚。召喚条件：自分の赤/白スピリット1体以上）
const NEXUS66 = "BS28-066" // 煌炎の神剣
const DANUKI = "BS28-037" // カチカチダヌキ
const MARL = "BS28-038" // 歌姫マール
const MONK = "BS18-008" // モンク・ドラゴン（自分のバースト発動後：回復＋コア1個）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MELATT = "BS01-006" // メラット（赤・コスト2・軽減[赤][赤]）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.field.spirits = []
        p.field.nexuses = []
    }
    return s
}

type Inst = ReturnType<typeof createInstance>

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const field = s.players[pid].field
    return field.spirits.some((x) => x.cardId === cardId) || field.ultimates.some((x) => x.cardId === cardId)
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attackAndTakeLife(s: GameState, attacker: Inst): void {
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了")
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2はアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックできる")
    assert(takeLifeAndResolve(s, "p1") === null, "p1はライフで受ける")
}

console.log("=== 前提: 9枚の名前とタイプ ===")
{
    for (const [id, name, type] of [
        [ULT54, "炎極天リューマン・バースト", "ultimate"],
        ["BS28-055", "暗極天イブリース", "ultimate"],
        ["BS28-058", "雷極天サンダー・ウルフ", "ultimate"],
        ["BS28-060", "鋼極天ゴールデン・バッファロー", "ultimate"],
        ["BS28-061", "水極天プリンセス・オト", "ultimate"],
        ["BS28-064", "獣極天ユキヒョードル", "ultimate"],
        [NEXUS66, "煌炎の神剣", "nexus"],
        [DANUKI, "カチカチダヌキ", "spirit"],
        [MARL, "歌姫マール", "spirit"],
    ] as const) {
        const card = getCard(id)
        assert(card.name === name && card.type === type, `${id} は ${name}`)
    }
}

console.log("=== N1-1. 【Uハンド】：ライフ減少後、手札の赤バーストが発動して召喚される（成立） ===")
{
    const s = game("n1-pos")
    put(s, "p1", ULT54, 1)
    s.players.p1.hand = [HAND_BURST]
    const atk = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk)
    assert(!s.players.p1.hand.includes(HAND_BURST), "手札のバーストは手札から無くなった")
    assert(onField(s, "p1", HAND_BURST), "手札のバーストが召喚されて場に出た")
    assert(s.players.p1.uHandUsedThisTurn === s.turn, "ターンに1回を使った印が付いた")
    assert(s.players.p1.burst === null, "セット枠には触れていない")
}

console.log("=== N1-2. 【Uハンド】：色が違う手札のバーストは発動しない（不成立） ===")
{
    const s = game("n1-nonred")
    put(s, "p1", ULT54, 1)
    s.players.p1.hand = [NONRED]
    const atk = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk)
    assert(s.players.p1.hand.includes(NONRED), "白のバーストは手札に残る")
    assert(!onField(s, "p1", NONRED), "白のバーストは召喚されない")
    assert(s.players.p1.uHandUsedThisTurn === undefined, "ターンに1回は消費されていない")
}

console.log("=== N1-3. 【Uハンド】：【Uハンド】のアルティメットがいなければ発動しない（不成立） ===")
{
    const s = game("n1-noult")
    s.players.p1.hand = [HAND_BURST]
    const atk = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk)
    assert(s.players.p1.hand.includes(HAND_BURST), "【Uハンド】のアルティメットがいなければ手札のバーストは残る")
    assert(!onField(s, "p1", HAND_BURST), "手札のバーストは召喚されない")
}

console.log("=== N1-4. 【Uハンド】：同じターンの2回目は発動しない（ターンに1回） ===")
{
    const s = game("n1-once")
    put(s, "p1", ULT54, 1)
    s.players.p1.hand = [HAND_BURST, HAND_BURST2]
    const atk1 = put(s, "p2", VANILLA, 1)
    const atk2 = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk1)
    assert(onField(s, "p1", HAND_BURST), "1回目は発動する")
    assert(s.players.p1.hand.includes(HAND_BURST2), "2枚目はまだ手札にある")
    assert(act(s, "p2", { type: "attack", instanceId: atk2.instanceId }) === null, "2回目のアタック")
    assert(takeLifeAndResolve(s, "p1") === null, "2回目もライフで受ける")
    assert(s.players.p1.hand.includes(HAND_BURST2), "同じターンの2回目は発動しない")
    assert(!onField(s, "p1", HAND_BURST2), "2枚目は召喚されない")
}

console.log("=== N1-5. 【Uハンド】：セット済みと手札の両方が発動するとき、順番をプレイヤーが選ぶ（成立） ===")
{
    const s = game("n1-order", true)
    put(s, "p1", ULT54, 1)
    s.players.p1.hand = [HAND_BURST]
    placeBurst(s, "p1", HAND_BURST2)
    const atk = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk)
    assert(s.pendingChoice?.prompt === "同時に発揮する効果があります。どれから解決しますか？", "順番の質問が出る")
    assert(
        (s.pendingChoice?.options ?? []).includes("1. セット済みのバースト") &&
            (s.pendingChoice?.options ?? []).includes("2. 手札のバースト"),
        "選択肢は出所のラベル（カード名は出ない）",
    )
    assert(act(s, "p2", { type: "resolveChoice", option: "2. 手札のバースト" }) === null, "手札のバーストから解決するを選ぶ")
    assert(
        (s.pendingChoice?.prompt ?? "").includes("エクリプス・ドラゴン") &&
            (s.pendingChoice?.prompt ?? "").includes("手札のバースト"),
        "手札のバーストの確認が出る",
    )
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "手札のバーストを発動する")
    assert((s.pendingChoice?.prompt ?? "").includes("バゼル"), "次にセット済みのバーストの確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "セット済みのバーストを発動する")
    // バースト召喚では維持コアの数を聞かれる（対話では置くコア数を選ぶ）。2枚ぶん答える
    while (s.pendingChoice && (s.pendingChoice.prompt ?? "").includes("置くコアの数を選んでください")) {
        const first = s.pendingChoice.options?.[0]
        if (first === undefined) throw new Error("置くコア数の選択肢がない")
        assert(act(s, "p1", { type: "resolveChoice", option: first }) === null, "維持コア1個で召喚する")
    }
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(onField(s, "p1", HAND_BURST), "手札のバーストが召喚された")
    assert(onField(s, "p1", HAND_BURST2), "セット済みのバーストも召喚された")
    assert(s.players.p1.burst === null, "セット枠は空になった")
    assert(!s.players.p1.hand.includes(HAND_BURST), "手札のバーストは手札に無い")
}

console.log("=== N1-6. 【Uハンド】：「バーストを発動できない」の下でも手札からは発動する（貫通） ===")
{
    const s = game("n1-pierce")
    put(s, "p1", ULT54, 1)
    placeBurst(s, "p1", HAND_BURST2)
    s.players.p1.hand = [HAND_BURST]
    const atk = put(s, "p2", VANILLA, 1)
    // 「このターン」は p1 のターン終了で切れるので、p2 のターンに入ってから掛ける
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了")
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2はアタックステップへ")
    giveTimedToPlayer(s, "p1", { type: "playerRule", rule: { type: "noBurstActivation" } }, "turn")
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "アタックできる")
    assert(takeLifeAndResolve(s, "p1") === null, "p1はライフで受ける")
    assert(onField(s, "p1", HAND_BURST), "Uハンドは「バーストを発動できない」の下でも発動する")
    assert(!s.players.p1.hand.includes(HAND_BURST), "手札のバーストは手札から無くなった")
    assert(s.players.p1.burst === HAND_BURST2, "セット済みのバーストは発動できず残る")
    assert(!onField(s, "p1", HAND_BURST2), "セット済みのバーストは召喚されない")
}

console.log("=== N1-7. 【Uハンド】：手札からの発動でも「自分のバースト発動後」は発火する（成立） ===")
{
    const s = game("n1-burstact")
    put(s, "p1", ULT54, 3)
    const monk = put(s, "p1", MONK, 1)
    monk.isRested = true
    put(s, "p1", VANILLA, 3)
    s.players.p1.hand = [HAND_BURST]
    const atk = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk)
    assert(s.players.p1.field.spirits.find((x) => x.cardId === MONK)?.isRested === false, "自分のバースト発動後が発火してモンク・ドラゴンが回復した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MONK), "モンク・ドラゴンは場に残る")
}

console.log("=== F2-1. 煌炎の神剣Lv2：バースト召喚では召喚条件を無視できる（成立） ===")
{
    const s = game("f2-pos")
    putNexus(s, "p1", NEXUS66, 2)
    placeBurst(s, "p1", ULT21)
    const atk = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk)
    assert(
        onField(s, "p1", ULT21),
        "Lv2 の神剣があれば、赤/白スピリットがいなくてもバースト召喚できる",
    )
}

console.log("=== F2-2. 煌炎の神剣Lv1：バースト召喚でも召喚条件が要る（不成立） ===")
{
    const s = game("f2-lv1")
    putNexus(s, "p1", NEXUS66, 0)
    placeBurst(s, "p1", ULT21)
    const atk = put(s, "p2", VANILLA, 1)
    attackAndTakeLife(s, atk)
    assert(!onField(s, "p1", ULT21), "Lv1 では召喚条件を無視できない")
    assert(s.players.p1.trashCards.includes(ULT21), "召喚できなかったバーストはトラッシュへ行く")
}

console.log("=== F2-3. 煌炎の神剣Lv2：手札からの召喚では召喚条件が要る（不成立） ===")
{
    const s = game("f2-hand")
    putNexus(s, "p1", NEXUS66, 2)
    s.players.p1.hand = [ULT21]
    const err = act(s, "p1", { type: "summon", handIndex: 0 })
    assert(err !== null, "手札からの召喚では召喚条件が要る")
    assert(s.players.p1.hand.includes(ULT21), "召喚できなかったカードは手札に残る")
}

console.log("=== F16a-1. カチカチダヌキ：アルティメットの召喚で赤か黄のどちらか1色として1つ余分に軽減する（成立） ===")
{
    const s = game("f16a-pos")
    assert(effectiveCost(s, "p1", getCard(ULT54)) === 4, "前提：ダヌキがいなければアルティメットは4軽減なし")
    put(s, "p1", DANUKI, 1)
    s.players.p1.reserve = 10
    s.players.p1.hand = [ULT54]
    assert(effectiveCost(s, "p1", getCard(ULT54)) === 2, "ダヌキ1体でアルティメットの召喚が2軽減される")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    assert(onField(s, "p1", ULT54), "召喚された")
    assert(s.players.p1.reserve === 7, "リザーブは召喚コスト2＋維持コア1で10から7になる")
}

console.log("=== F16a-2. カチカチダヌキ：スピリットの召喚には追加シンボルは付かない（不成立） ===")
{
    const s = game("f16a-spirit")
    assert(effectiveCost(s, "p1", getCard(MELATT)) === 2, "前提：メラットは軽減なしでコスト2")
    put(s, "p1", DANUKI, 1)
    assert(effectiveCost(s, "p1", getCard(MELATT)) === 1, "スピリットの召喚には追加シンボルは付かない（ダヌキ自身の赤シンボル1つだけ軽減）")
}

console.log("=== F16b-1. 歌姫マールLv3：付与されたチームで数えられる（成立） ===")
{
    const s = game("f16b-pos")
    const marl = put(s, "p1", MARL, 3)
    assert(
        instTeams(s, "p1", marl).includes("シャイニーハーツ") && instTeams(s, "p1", marl).includes("アブソリューツ"),
        "Lv3 のマールは両チームを持つ",
    )
    assert(
        ownTeamAtLeast(s, "p1", { team: "シャイニーハーツ", count: 1 }) === true,
        "チーム：シャイニーハーツを数える効果で1体と数えられる",
    )
    assert(
        ownTeamAtLeast(s, "p1", { team: "アブソリューツ", count: 1 }) === true,
        "チーム：アブソリューツでも1体と数えられる",
    )
}

console.log("=== F16b-2. 歌姫マールLv2：チームは付与されない（不成立） ===")
{
    const s = game("f16b-neg")
    const marl = put(s, "p1", MARL, 2)
    assert(!instTeams(s, "p1", marl).includes("シャイニーハーツ"), "Lv2 ではチームを持たない")
    assert(
        ownTeamAtLeast(s, "p1", { team: "シャイニーハーツ", count: 1 }) === false,
        "Lv2 では数えられない",
    )
}

console.log("=== 完了 ===")
