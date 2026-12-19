// smoke パート1655（BS35 u08：F12 symbolFix の symbols・filter・condition／F17 TargetFilter.isMaxLevel／F19 CardPick.sameColorAsSelfSymbols／BS35-071 異魔神右合体時 selfIsAttacking）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolColors } from "../../shared/rules"

const KID_DRACULA = "BS35-049" // 妖戒王子キッドラキュラ（黄・コスト4・Lv1-3）
const MAJIN_HIME = "BS35-071" // 魔神姫（黄・異魔神ブレイヴ・コスト5・左右コスト4以上）
const YELLOW_SUN = "BS35-099" // イエローサン（黄・マジック・コスト7）
const SUNA_MERRY = "BS35-056" // 海傭師団スナ・メリー（青・コスト1・Lv1-2）
const KOJIRAKU = "BS35-058" // 海傭師団コジラク（青・コスト3・Lv1-3）

const GORADON = "BS01-001" // ゴラドン（赤・コスト0・バニラ・最高Lv2）
const ROQUELATOPS = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・最高Lv3）
const TAURUS = "BS01-013" // タウロスナイト（赤・コスト4・赤シンボル）
const GRIP_HANDS = "BS01-030" // グリプ・ハンズ（紫・コスト3・紫シンボル）
const PERILIF = "BS01-052" // ペリリィフ（緑・コスト2・緑シンボル）
const RAY_BULLET = "BS01-076" // レイ・ブレット（白・コスト2・白シンボル）
const AWAKEN = "BS01-115" // アウェイクン（赤・フラッシュマジック・コスト3）
const RELATION = "BS01-137" // リレイションソウル（緑・フラッシュマジック・コスト4）
const ADD_COLOR = "BS02-104" // アディショナルカラー（黄・フラッシュマジック・コスト2）
const ULT_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・究極シンボル）

const TEST_6COLOR_FIX = "TEST-SYMBOLFIX-6COLOR-1655"
CARD_DB.set(TEST_6COLOR_FIX, {
    ...getCard(ROQUELATOPS),
    cardId: TEST_6COLOR_FIX,
    name: "テスト用6色固定スピリット",
    levels: [{ level: 1, cores: 1, bp: 1000 }],
    effects: [
        {
            id: "TEST-1655-e1",
            kind: "symbolFix",
            levels: [1],
            target: "ownAll",
            phaseTurn: { turn: "own" },
            filter: { attackingOnly: true },
            condition: { ownSymbolColorsAtLeast: 6 },
            symbols: ["red", "purple", "green", "white", "yellow", "blue"],
        },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KID_DRACULA).name === "妖戒王子キッドラキュラ" && getCard(KID_DRACULA).cost === 4, "BS35-049は妖戒王子キッドラキュラ")
    assert(getCard(MAJIN_HIME).name === "魔神姫" && getCard(MAJIN_HIME).type === "brave", "BS35-071は魔神姫")
    assert(getCard(YELLOW_SUN).name === "イエローサン" && getCard(YELLOW_SUN).type === "magic", "BS35-099はイエローサン")
    assert(getCard(SUNA_MERRY).name === "海傭師団スナ・メリー" && getCard(SUNA_MERRY).cost === 1, "BS35-056は海傭師団スナ・メリー")
    assert(getCard(KOJIRAKU).name === "海傭師団コジラク" && getCard(KOJIRAKU).cost === 3, "BS35-058は海傭師団コジラク")
    assert(getCard(GORADON).name === "ゴラドン" && getCard(GORADON).levels.length === 2, "ゴラドンは最高Lv2のバニラ")
    assert(getCard(ROQUELATOPS).name === "ロクケラトプス" && getCard(ROQUELATOPS).levels.length === 3, "ロクケラトプスは最高Lv3のバニラ")
    assert(getCard(TAURUS).name === "タウロスナイト" && getCard(TAURUS).cost === 4, "タウロスナイトは赤コスト4")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => ROQUELATOPS)
    s.players.p2.deck = Array.from({ length: 40 }, () => ROQUELATOPS)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F12+F17: BS35-049-2 動く（自分のアタックステップ・Lv3で最高Lvバニラが黄2つになる） ===")
{
    const s = game("case1")
    put(s, "p1", KID_DRACULA, 3) // Lv3
    const lv2Max = put(s, "p1", GORADON, 3) // Lv2（最高Lv）
    const lv3Max = put(s, "p1", ROQUELATOPS, 3) // Lv3（最高Lv）
    const notMax = put(s, "p1", ROQUELATOPS, 2) // Lv2（最高Lv3ではない）
    const nonVanillaMax = put(s, "p1", SUNA_MERRY, 4) // Lv2（最高Lvだが効果あり）

    // メインステップでは固定されない
    assert(instanceSymbolColors(lv2Max).join(",") === "red", "メインステップではゴラドンは赤1つのまま")
    assert(instanceSymbolColors(lv3Max).join(",") === "red", "メインステップではロクケラトプスは赤1つのまま")

    // 自分のアタックステップへ
    act(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに入っている")
    assert(instanceSymbolColors(lv2Max).join(",") === "yellow,yellow", "最高Lv2のバニラは黄シンボル2つになる")
    assert(instanceSymbolColors(lv3Max).join(",") === "yellow,yellow", "最高Lv3のバニラは黄シンボル2つになる")
    assert(instanceSymbolColors(notMax).join(",") === "red", "最高Lvでないバニラは赤1つのまま")
    assert(instanceSymbolColors(nonVanillaMax).join(",") === "blue", "効果の記述を持つスピリットは最高Lvでも青1つのまま")

    // 実際にアタックしてライフが2減ることも確認
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "attack", instanceId: lv2Max.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === lifeBefore - 2, `黄シンボル2つでライフが2減る（残${s.players.p2.life}）`)
}

console.log("=== 2. F12+F17: BS35-049-2 動かない（Lv2以下・相手のアタックステップ） ===")
{
    const s = game("case2")
    const kid = put(s, "p1", KID_DRACULA, 2) // Lv2
    const lv2Max = put(s, "p1", GORADON, 3) // Lv2（最高Lv）
    act(s, "p1", { type: "nextPhase" })
    assert(instanceSymbolColors(lv2Max).join(",") === "red", "BS35-049がLv2では固定されない")

    // Lv3 にしても相手のアタックステップでは固定されない
    kid.cores = 3
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolColors(lv2Max).join(",") === "red", "相手のアタックステップでは固定されない")
}

console.log("=== 3. F12 汎用（u12 XX02-3 向け）: symbols 多色配列固定・filter.attackingOnly・condition.ownSymbolColorsAtLeast ===")
{
    const s = game("case3")
    s.players.p2.life = 7
    // 赤・紫・緑・白・黄・青の6色を並べる（TEST_6COLOR_FIX 自身が赤シンボル）
    put(s, "p1", TEST_6COLOR_FIX, 1) // 赤
    put(s, "p1", GRIP_HANDS, 1) // 紫
    put(s, "p1", PERILIF, 1) // 緑
    put(s, "p1", RAY_BULLET, 1) // 白
    put(s, "p1", KID_DRACULA, 1) // 黄
    const blueSp = put(s, "p1", SUNA_MERRY, 1) // 青
    const attacker = put(s, "p1", GORADON, 1) // アタッカー（赤）

    act(s, "p1", { type: "nextPhase" })
    assert(instanceSymbolColors(attacker).join(",") === "red", "アタック前は固定されない")

    // 6色揃った状態でアタック → アタッカーだけ6色6シンボルになりライフを6減らす
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(instanceSymbolColors(attacker).join(",") === "red,purple,green,white,yellow,blue", "6色揃ったアタック中はアタッカーが6色6シンボルに固定される")
    assert(instanceSymbolColors(blueSp).join(",") === "blue", "アタックしていない自分のスピリットは固定されない")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 1, `6シンボルでライフが7→1になる（残${s.players.p2.life}）`)

    // 動かない場面：青スピリットを場から除き5色にする（究極シンボルを足しても6色にならない）
    const s2 = game("case3b")
    put(s2, "p1", TEST_6COLOR_FIX, 1) // 赤
    put(s2, "p1", GRIP_HANDS, 1) // 紫
    put(s2, "p1", PERILIF, 1) // 緑
    put(s2, "p1", RAY_BULLET, 1) // 白
    put(s2, "p1", KID_DRACULA, 1) // 黄（計5色）
    const ult = createInstance(ULT_DRAG, s2.turn, 1)
    s2.players.p1.field.ultimates.push(ult) // 究極シンボルは色数に数えない
    const att2 = put(s2, "p1", GORADON, 1)
    refreshLevelAsOverrides(s2)

    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: att2.instanceId })
    assert(instanceSymbolColors(att2).join(",") === "red", "5色＋究極シンボルでは6色条件を満たさず固定されない")
}

console.log("=== 4. F19: BS35-071-3 魔神姫【左合体時】動く（赤＋黄シンボルの合体スピリットで赤・黄マジックを回収・対話再開含む） ===")
{
    const s = game("case4", true)
    const host = put(s, "p1", TAURUS, 1) // 赤・コスト4（赤シンボル）
    const brave = createInstance(MAJIN_HIME, s.turn, 0) // 黄シンボル
    attachBrave(s, "p1", host, brave, { slot: "left" })
    refreshLevelAsOverrides(s)
    // トラッシュに赤・黄・緑のマジックを1枚ずつ置く（赤と黄だけが候補になる）
    s.players.p1.trashCards.push(AWAKEN, ADD_COLOR, RELATION)

    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.pendingChoice?.kind === "card", "トラッシュから戻すマジックの選択待ちになる")
    assert(s.pendingChoice?.cardIndices?.length === 2, `赤・黄の2枚だけが候補（実際: ${s.pendingChoice?.cardIndices?.length}）`)
    const candIds = (s.pendingChoice?.cardIndices ?? []).map((i) => s.players.p1.trashCards[i])
    assert(candIds.includes(AWAKEN) && candIds.includes(ADD_COLOR) && !candIds.includes(RELATION), "赤・黄が候補に入り緑は除外される")

    // 赤マジック（アウェイクン）を選んで再開
    const awakenIdx = s.players.p1.trashCards.indexOf(AWAKEN)
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: awakenIdx })
    assert(s.players.p1.hand.includes(AWAKEN), "選んだ赤マジックが手札に戻る")
    assert(!s.players.p1.trashCards.includes(AWAKEN), "選んだ赤マジックはトラッシュから抜ける")
}

console.log("=== 5. F19: BS35-071-3 魔神姫【左合体時】動かない（シンボルを持たない色のマジックは戻せない） ===")
{
    const s = game("case5")
    const host = put(s, "p1", TAURUS, 1) // 赤・コスト4
    const brave = createInstance(MAJIN_HIME, s.turn, 0) // 黄
    attachBrave(s, "p1", host, brave, { slot: "left" })
    refreshLevelAsOverrides(s)
    s.players.p1.trashCards.push(RELATION) // 緑マジックのみ

    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(!s.players.p1.hand.includes(RELATION), "シンボルを持たない緑マジックは手札に戻らない")
    assert(s.players.p1.trashCards.includes(RELATION), "緑マジックはトラッシュに残る")
}

console.log("=== 6. BS35-071-2 魔神姫【右合体時】動く・動かない（左右両合体で右アタック時のみ発火・ソウルコアあり） ===")
{
    // 動く場面：左右両方に合体し、右合体スピリットのアタック中にマジック使用 → 相手スピリットのコア2個をリザーブへ（ソウルコアあり）
    const s = game("case6a")
    enableSoulCore(s)
    const leftHost = put(s, "p1", TAURUS, 1)
    const rightHost = put(s, "p1", TAURUS, 1)
    const brave = createInstance(MAJIN_HIME, s.turn, 0)
    attachBrave(s, "p1", leftHost, brave, { slot: "left" })
    attachBrave(s, "p1", rightHost, brave, { slot: "right" })
    const oppSp = put(s, "p2", ROQUELATOPS, 3)
    oppSp.soulCoreOn = true
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    s.players.p1.hand.push(AWAKEN)
    refreshLevelAsOverrides(s)

    const oppReserveBefore = s.players.p2.reserve
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: rightHost.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.indexOf(AWAKEN), timing: "flash" })
    assert(oppSp.cores === 1, `右合体スピリットのアタック中のマジック使用後、相手スピリットのコアが3→1になる（実際: ${oppSp.cores}）`)
    assert(s.players.p2.reserve === oppReserveBefore + 2, "相手のリザーブにコアが2個増える")

    // 動かない場面：左合体スピリットのアタック中にマジック使用 → 【右合体時】なので発火しない
    const s2 = game("case6b")
    const leftHost2 = put(s2, "p1", TAURUS, 1)
    const rightHost2 = put(s2, "p1", TAURUS, 1)
    const brave2 = createInstance(MAJIN_HIME, s2.turn, 0)
    attachBrave(s2, "p1", leftHost2, brave2, { slot: "left" })
    attachBrave(s2, "p1", rightHost2, brave2, { slot: "right" })
    const oppSp2 = put(s2, "p2", ROQUELATOPS, 3)
    s2.players.p1.hand.push(AWAKEN)
    refreshLevelAsOverrides(s2)

    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: leftHost2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.indexOf(AWAKEN), timing: "flash" })
    assert(oppSp2.cores === 3, `左合体スピリットのアタック中では【右合体時】が発火せず相手コアは3のまま（実際: ${oppSp2.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1655）")
