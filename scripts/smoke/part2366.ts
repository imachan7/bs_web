// smoke パート2366（超煌臨編 PROMO19 u06：PB02-G02・PB02-G04・PB02-G06 ＋ 部品 PR19-8・PR19-9・F3435-30）
// 設計参照：docs/design/PROMO19_PLAN.md・docs/design/BSC3435_PLAN_basic.md・docs/design/PB02_QA.md・docs/design/GRANDWALKER.md
import {
    assert,
    createGame,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { cardNameContains, countSymbols } from "../../shared/rules"
import { grantedZoneNames } from "../../shared/rules/cardPick"
import { handUsageOptions } from "../../shared/rules/handUsage"

const G02 = "PB02-G02" // ゴジラ（2016）第2形態（赤・コスト3）
const G04 = "PB02-G04" // ゴジラ（1994）（赤・コスト5・軽減赤2緑1神1）
const G06 = "PB02-G06" // 宇宙凶悪戦闘獣スペースゴジラ（赤・コスト7）
const NON_GOJIRA = "BS01-012" // トライソードン（赤・非ゴジラ・Lv2 BP7000・アタック時効果なし）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const GAURUM = "BS01-032" // ガウルム（紫・Lv2 BP5000『破壊時』自身を手札に戻す）
const NORMAL_NX = "BS01-098" // 燃えさかる戦場（赤・通常ネクサス・コスト3・軽減赤2）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス・コスト2・軽減赤1・神技2でBP6000以下破壊）
const ACCEL_DESTROY = "BS37-005" // フラッシュ【アクセル：コスト5(赤2白2)】BP6000以下1体破壊
const GOBLET = "BS12-084" // マーキュリーゴブレット（フラッシュ：相手のスピリット1体破壊）
const RIBBON = "BS01-146" // ドリームリボン（フラッシュ：相手のスピリット1体手札戻し）
const CHEST = "BS01-147" // ドリームチェスト（フラッシュ：スピリット1体デッキ上戻し）
const ORYX = "BS45-RV003" // リーディング・オリックス（離場時：白1色の創界神ネクサスにボイドからコア2個）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白1色の創界神ネクサス）

// テスト用カード（PB02-G09 は別単位のため、名前と軽減だけ合わせた創界神・通常ネクサス・アクセルを一時登録し最後に片付ける）
const TMP_GOJIRA_GW = "TEST-2366-GOJIRA-GW"
const TMP_OTHER_GW = "TEST-2366-OTHER-GW"
const TMP_GOJIRA_NORMAL_NX = "TEST-2366-GOJIRA-NX"
const TMP_GOJIRA_ACCEL = "TEST-2366-GOJIRA-ACCEL"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(G02).name === "ゴジラ（2016）第2形態" && getCard(G02).type === "spirit", "G02確認")
    assert(getCard(G04).name === "ゴジラ（1994）" && getCard(G04).type === "spirit", "G04確認")
    assert(getCard(G06).name === "宇宙凶悪戦闘獣スペースゴジラ" && getCard(G06).type === "spirit", "G06確認")
    assert(getCard(NON_GOJIRA).name === "トライソードン" && !getCard(NON_GOJIRA).name.includes("ゴジラ"), "非ゴジラ確認")
    assert(getCard(GAURUM).name === "ガウルム", "ガウルム確認")
    assert(getCard(NORMAL_NX).name === "燃えさかる戦場" && getCard(NORMAL_NX).nexusKind === "normal", "通常ネクサス確認")
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(APOLLON).nexusKind === "grandwalker", "創界神確認")
    assert(getCard(GOBLET).name === "マーキュリーゴブレット", "破壊マジック確認")
    assert(getCard(RIBBON).name === "ドリームリボン", "手札戻しマジック確認")
    assert(getCard(CHEST).name === "ドリームチェスト", "デッキ戻しマジック確認")
    assert(getCard(ORYX).name === "リーディング・オリックス", "リーディング・オリックス確認")
    assert(getCard(ARTEMIS).name === "創界神アルテミス" && getCard(ARTEMIS).nexusKind === "grandwalker", "創界神アルテミス確認")
}

CARD_DB.set(TMP_GOJIRA_GW, {
    ...getCard(APOLLON),
    cardId: TMP_GOJIRA_GW,
    name: "神の化身 呉爾羅",
    cost: 5,
    reduction: ["red", "red", "red"],
} as never)
CARD_DB.set(TMP_OTHER_GW, {
    ...getCard(APOLLON),
    cardId: TMP_OTHER_GW,
    name: "別名テスト創界神",
    cost: 5,
    reduction: ["red", "red", "red"],
} as never)
CARD_DB.set(TMP_GOJIRA_NORMAL_NX, {
    ...getCard(NORMAL_NX),
    cardId: TMP_GOJIRA_NORMAL_NX,
    name: "ゴジラ基地テスト",
    cost: 5,
    reduction: ["red", "red", "red"],
} as never)
CARD_DB.set(TMP_GOJIRA_ACCEL, {
    ...getCard(ACCEL_DESTROY),
    cardId: TMP_GOJIRA_ACCEL,
    name: "テストゴジラアクセル",
} as never)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function chooseOption(s: GameState, pid: PlayerId, part: string): void {
    const pc = s.pendingChoice
    assert(pc?.pid === pid && pc.kind === "option", `${pid}への選択肢が出る（実際: ${pc?.pid}/${pc?.kind}）`)
    const option = pc?.options?.find((o) => o.includes(part))
    assert(option !== undefined, `選択肢に「${part}」がある（実際: ${JSON.stringify(pc?.options)}）`)
    if (option !== undefined) assert(handleAction(s, pid, { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}

function chooseTarget(s: GameState, pid: PlayerId, instanceId: string): void {
    const pc = s.pendingChoice
    assert(pc?.pid === pid && pc.kind === "target", `${pid}への対象選択が出る（実際: ${pc?.pid}/${pc?.kind}）`)
    assert(pc?.candidates.includes(instanceId) === true, `候補に指定先が含まれる（実際: ${JSON.stringify(pc?.candidates)}）`)
    assert(handleAction(s, pid, { type: "resolveChoice", instanceId }) === null, "対象を選ぶ")
}

try {
    console.log("=== 1. PB02-G02 e1(nameAsGrant)・e2(onSummon) ===")
    {
        const s = game("g02-e1-e2")
        s.players.p1.hand = [G02]
        assert(grantedZoneNames(s, "p1", G02).includes("シン・ゴジラ（第2形態）"), "G02手札でも別名扱い")
        s.players.p1.deck = [TMP_GOJIRA_GW, G04, VANILLA, VANILLA, VANILLA]
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        const g02Inst = s.players.p1.field.spirits.find((x) => x.cardId === G02)
        assert(g02Inst !== undefined && cardNameContains(g02Inst, "シン・ゴジラ（第2形態）"), "G02場でも別名扱い")
        assert(s.players.p1.hand.includes(TMP_GOJIRA_GW), "G02召喚時で神の化身 呉爾羅を手札に加えた")
        assert(s.players.p1.hand.includes(G04), "G02召喚時で赤スピリットのゴジラを手札に加えた")
        assert(s.players.p1.trashCards.includes(VANILLA), "G02召喚時の残りはトラッシュへ破棄された")
    }

    console.log("=== 2. PR19-8(G02-3)：動く（創界神ネクサス配置・スピリット召喚で赤2つ軽減、場のシンボルは増えない） ===")
    {
        const s = game("pr19-8-hit")
        putOnField(s, "p1", G02, 1)
        // 場の赤シンボル自体は元の1つのまま増えない
        assert(countSymbols(s.players.p1, ["red"]) === 1, "場の赤シンボルは1つのまま増えない")

        // 「呉爾羅」の創界神ネクサス（コスト5・軽減赤3）：G02の元1＋追加2＝3軽減でコスト2になる
        s.players.p1.hand = [TMP_GOJIRA_GW]
        assert(effectiveCost(s, "p1", getCard(TMP_GOJIRA_GW)) === 2, "ゴジラ/呉爾羅の創界神は赤3軽減でコスト2")
        const uiOpts = handUsageOptions(s, "p1", 0)
        assert(uiOpts.some((o) => o.kind === "summon" && o.action.type === "setNexus" && o.cost === 2), "画面共通入口(handUsageOptions)もコスト2")
        const beforeReserve = s.players.p1.reserve
        handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(s.players.p1.field.grandwalkers.some((g) => g.cardId === TMP_GOJIRA_GW), "創界神ネクサスを実際に配置できた")
        assert(beforeReserve - s.players.p1.reserve === 2, "実配置で支払ったコストが2である")

        // スピリットカードの「ゴジラ」（G04：コスト5・軽減赤2緑1神1）：G02だけで赤2つ軽減できる
        const s2 = game("pr19-8-spirit")
        putOnField(s2, "p1", G02, 1)
        assert(effectiveCost(s2, "p1", getCard(G04)) === 3, "ゴジラのスピリットカード召喚も赤2軽減でコスト3")
    }

    console.log("=== 3. PR19-8(G02-3)：動かない（別名創界神・通常ネクサス・相手ターン） ===")
    {
        const s = game("pr19-8-miss")
        putOnField(s, "p1", G02, 1)
        // 名前の合わない創界神ネクサス（コスト5・軽減赤3）：元の赤1しか軽減されずコスト4
        assert(effectiveCost(s, "p1", getCard(TMP_OTHER_GW)) === 4, "別名の創界神ネクサスは元シンボル1軽減のみ(コスト4)")
        // 通常ネクサス（名前にゴジラが入っていても創界神でない）：元の赤1しか軽減されずコスト4
        assert(effectiveCost(s, "p1", getCard(TMP_GOJIRA_NORMAL_NX)) === 4, "通常ネクサスはゴジラ名でも追加軽減なし(コスト4)")
        // 相手のターンでは軽減されない
        s.turnPlayer = "p2"
        assert(effectiveCost(s, "p1", getCard(TMP_GOJIRA_GW)) === 4, "相手ターンは追加軽減なし(コスト4)")
        // アタックステップでも軽減されない
        s.turnPlayer = "p1"
        s.phase = "attack"
        assert(effectiveCost(s, "p1", getCard(TMP_GOJIRA_GW)) === 4, "アタックステップは追加軽減なし(コスト4)")
    }

    console.log("=== 4. PR19-9(G04-2)＋G04-1：動く（効果破壊・バトル破壊・創界神破壊で相手破壊時が出ない） ===")
    {
        // (a) 効果破壊（G04-1 のアタック時最低BP破壊＋コア2個追加＋G04-2 破壊時封じ）
        const s = game("pr19-9-effect")
        const g04 = putOnField(s, "p1", G04, 3) // Lv2
        putOnField(s, "p2", GAURUM, 3) // Lv2 BP5000（最低BP、破壊時で手札に戻る）
        putOnField(s, "p2", G06, 2) // Lv2 BP10000（高いBPの対照）
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: g04.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.cardId === GAURUM), "ガウルムが効果破壊された")
        assert(!s.players.p2.hand.includes(GAURUM) && s.players.p2.trashCards.includes(GAURUM), "G04-2によりガウルムの破壊時が出ずトラッシュへ")
        assert(g04.cores === 5, "G04-1で破壊したためボイドからコア2個置かれた(3→5)")

        // (b) バトル破壊（別個体のゴジラがバトルで破壊）
        const s2 = game("pr19-9-battle")
        putOnField(s2, "p1", G04, 3) // Lv2
        const attacker = putOnField(s2, "p1", G06, 2) // Lv2 BP10000（名前にゴジラを含む）
        const blocker = putOnField(s2, "p2", GAURUM, 3) // Lv2 BP5000
        handleAction(s2, "p1", { type: "nextPhase" })
        handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId })
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "pass" })
        handleAction(s2, "p2", { type: "block", instanceId: blocker.instanceId })
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "pass" })
        assert(!s2.players.p2.hand.includes(GAURUM) && s2.players.p2.trashCards.includes(GAURUM), "ゴジラによるバトル破壊でもガウルムの破壊時が出ない")

        // (c) 創界神ネクサス（「呉爾羅」）の効果による破壊
        const s3 = game("pr19-9-gw")
        putOnField(s3, "p1", G04, 3) // Lv2
        const gw = putOnField(s3, "p1", TMP_GOJIRA_GW, 4)
        const attacker3 = putOnField(s3, "p1", NON_GOJIRA, 1)
        putOnField(s3, "p2", GAURUM, 3) // Lv2 BP5000
        handleAction(s3, "p1", { type: "nextPhase" })
        handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId })
        handleAction(s3, "p2", { type: "pass" })
        handleAction(s3, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-X07-e2" })
        assert(!s3.players.p2.field.spirits.some((x) => x.cardId === GAURUM), "呉爾羅の創界神の神技でガウルムを破壊した")
        assert(!s3.players.p2.hand.includes(GAURUM) && s3.players.p2.trashCards.includes(GAURUM), "創界神ネクサスによる破壊でも破壊時が出ない")
    }

    console.log("=== 5. PR19-9(G04-2)：動かない（名前の合わないスピリット・【アクセル】破壊 Q18273・Lv1） ===")
    {
        // (a) 名前の合わないスピリット（トライソードン）のバトル破壊 → 破壊時が出る
        const s = game("pr19-9-noname")
        putOnField(s, "p1", G04, 3) // Lv2
        const attacker = putOnField(s, "p1", NON_GOJIRA, 4) // Lv2 BP7000（非ゴジラ）
        const blocker = putOnField(s, "p2", GAURUM, 3) // Lv2 BP5000
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        assert(s.players.p2.hand.includes(GAURUM), "名前の合わないスピリットのバトル破壊ではガウルムの破壊時が出る")

        // (b) カード名に「ゴジラ」を含むスピリットカードの【アクセル】による破壊 → 破壊時が出る（Q18273）
        const s2 = game("pr19-9-accel")
        putOnField(s2, "p1", G04, 3) // Lv2
        const attacker2 = putOnField(s2, "p1", NON_GOJIRA, 1)
        putOnField(s2, "p2", GAURUM, 3) // Lv2 BP5000
        s2.players.p1.hand = [TMP_GOJIRA_ACCEL]
        handleAction(s2, "p1", { type: "nextPhase" })
        handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId })
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-005-e1" })
        assert(!s2.players.p2.field.spirits.some((x) => x.cardId === GAURUM), "アクセルでガウルムを破壊した")
        assert(s2.players.p2.hand.includes(GAURUM), "【アクセル】による破壊では破壊時が止まらない(Q18273)")

        // (c) G04 が Lv1 のときは止まらない
        const s3 = game("pr19-9-lv1")
        const g04Lv1 = putOnField(s3, "p1", G04, 1) // Lv1
        putOnField(s3, "p2", GAURUM, 3) // Lv2 BP5000
        handleAction(s3, "p1", { type: "nextPhase" })
        handleAction(s3, "p1", { type: "attack", instanceId: g04Lv1.instanceId })
        assert(s3.players.p2.hand.includes(GAURUM), "Lv1のG04では破壊時が止まらない")
    }

    console.log("=== 6. PB02-G06 e1(nameAsGrant)・e2(burst) ===")
    {
        const s = game("g06-e1-e2")
        s.players.p1.hand = [G06]
        assert(grantedZoneNames(s, "p1", G06).includes("スペースゴジラ"), "G06手札でもスペースゴジラ扱い")
        s.players.p1.hand = []
        placeBurst(s, "p1", G06)
        s.turnPlayer = "p2"
        const atk = putOnField(s, "p2", VANILLA, 1) // シンボル1
        putOnField(s, "p2", GAURUM, 3) // シンボル1・Lv2破壊時あり
        handleAction(s, "p2", { type: "nextPhase" })
        handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "takeLife" })
        const g06Inst = s.players.p1.field.spirits.find((x) => x.cardId === G06)
        assert(g06Inst !== undefined && cardNameContains(g06Inst, "スペースゴジラ"), "バースト発動後に無償召喚され別名扱い")
        assert(s.players.p2.field.spirits.length === 0, "シンボル1つの相手スピリット2体を破壊した")
        assert(!s.players.p2.hand.includes(GAURUM) && s.players.p2.trashCards.includes(GAURUM), "バーストで破壊した相手の破壊時が出ない")
    }

    console.log("=== 7. F3435-30(G06-3)：動く（自分の通常ネクサス・創界神ネクサスがある間は破壊・手札/デッキ戻しを防ぐ） ===")
    {
        // (a) 通常ネクサスあり：破壊・手札戻し・デッキ上戻しすべて防ぐ
        const s = game("f3435-30-normal")
        const g06 = putOnField(s, "p1", G06, 2) // Lv2
        putOnField(s, "p1", NORMAL_NX, 0)
        s.players.p2.hand = [GOBLET, RIBBON, CHEST]
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: g06.instanceId })
        handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) // 破壊
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === g06.instanceId), "通常ネクサスありで相手破壊効果を防ぐ")
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) // 手札戻し
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === g06.instanceId), "通常ネクサスありで相手手札戻しを防ぐ")
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) // デッキ戻し
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === g06.instanceId), "通常ネクサスありで相手デッキ戻しを防ぐ")

        // (b) 創界神ネクサスのみあり（通常ネクサス無し）：Q618・Q635により自分のネクサス扱い
        const s2 = game("f3435-30-gw")
        const g06b = putOnField(s2, "p1", G06, 2) // Lv2
        putOnField(s2, "p1", APOLLON, 0)
        s2.players.p2.hand = [GOBLET, RIBBON]
        handleAction(s2, "p1", { type: "nextPhase" })
        handleAction(s2, "p1", { type: "attack", instanceId: g06b.instanceId })
        handleAction(s2, "p2", { type: "castMagic", handIndex: 0 })
        assert(s2.players.p1.field.spirits.some((x) => x.instanceId === g06b.instanceId), "創界神ネクサスのみでも相手破壊効果を防ぐ(Q618・Q635)")
        handleAction(s2, "p1", { type: "pass" })
        handleAction(s2, "p2", { type: "castMagic", handIndex: 0 })
        assert(s2.players.p1.field.spirits.some((x) => x.instanceId === g06b.instanceId), "創界神ネクサスのみでも相手手札戻しを防ぐ(Q618・Q635)")
    }

    console.log("=== 8. F3435-30(G06-3)：動かない（自分のネクサス無し・Lv1） ===")
    {
        // (a) 自分のネクサス無し（相手だけネクサスあり）：破壊される
        const s = game("f3435-30-nonexus-destroy")
        const g06 = putOnField(s, "p1", G06, 2) // Lv2
        putOnField(s, "p2", NORMAL_NX, 0)
        s.players.p2.hand = [GOBLET]
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: g06.instanceId })
        handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === g06.instanceId), "自分のネクサスが無いと相手の効果で破壊される")

        // (b) 自分のネクサス無し：手札に戻される
        const s2 = game("f3435-30-nonexus-bounce")
        const g06b = putOnField(s2, "p1", G06, 2) // Lv2
        s2.players.p2.hand = [RIBBON]
        handleAction(s2, "p1", { type: "nextPhase" })
        handleAction(s2, "p1", { type: "attack", instanceId: g06b.instanceId })
        handleAction(s2, "p2", { type: "castMagic", handIndex: 0 })
        assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === g06b.instanceId) && s2.players.p1.hand.includes(G06), "自分のネクサスが無いと手札に戻される")

        // (c) Lv1（自分のネクサスあり）：破壊される
        const s3 = game("f3435-30-lv1")
        const g06c = putOnField(s3, "p1", G06, 1) // Lv1
        putOnField(s3, "p1", NORMAL_NX, 0)
        s3.players.p2.hand = [GOBLET]
        handleAction(s3, "p1", { type: "nextPhase" })
        handleAction(s3, "p1", { type: "attack", instanceId: g06c.instanceId })
        handleAction(s3, "p2", { type: "castMagic", handIndex: 0 })
        assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === g06c.instanceId), "Lv1では自分のネクサスがあっても破壊される")
    }

    console.log("=== 9. コア2個の分割配置（G04-e1・BS45-RV003-e1 / Q26147） ===")
    {
        // (a) G04-e1：ゴジラのスピリットに1個・呉爾羅の創界神ネクサスに1個と分けて置ける
        const s = game("g04-e1-split", true)
        const g04 = putOnField(s, "p1", G04, 3) // Lv2
        const gw = putOnField(s, "p1", TMP_GOJIRA_GW, 0) // 神の化身 呉爾羅
        putOnField(s, "p2", GAURUM, 3) // Lv2 BP5000
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: g04.instanceId })
        // 1個目：スピリット（G04）へ
        chooseOption(s, "p1", "スピリット")
        if (s.pendingChoice?.kind === "target") chooseTarget(s, "p1", g04.instanceId)
        // 2個目：創界神ネクサス（「呉爾羅」）へ
        chooseOption(s, "p1", "呉爾羅」を含む自分の創界神ネクサス")
        if (s.pendingChoice?.kind === "target") chooseTarget(s, "p1", gw.instanceId)
        assert(g04.cores === 4 && gw.cores === 1, `G04-e1でスピリット1個・創界神ネクサス1個に分けて置けた(g04=${g04.cores}, gw=${gw.cores})`)

        // (b) G04-e1：同じ1体（G04）に2個とも置ける
        const s2 = game("g04-e1-same", true)
        const g04b = putOnField(s2, "p1", G04, 3)
        const gw2 = putOnField(s2, "p1", TMP_GOJIRA_GW, 0)
        putOnField(s2, "p2", GAURUM, 3)
        handleAction(s2, "p1", { type: "nextPhase" })
        handleAction(s2, "p1", { type: "attack", instanceId: g04b.instanceId })
        chooseOption(s2, "p1", "スピリット")
        if (s2.pendingChoice?.kind === "target") chooseTarget(s2, "p1", g04b.instanceId)
        chooseOption(s2, "p1", "スピリット")
        if (s2.pendingChoice?.kind === "target") chooseTarget(s2, "p1", g04b.instanceId)
        assert(g04b.cores === 5 && gw2.cores === 0, `G04-e1で同じ1体に2個置けた(g04=${g04b.cores}, gw=${gw2.cores})`)

        // (c) BS45-RV003-e1：白1色の創界神ネクサス2つに1個ずつ分けて置ける（share: "spread"）
        const s3 = game("rv003-spread", true)
        putOnField(s3, "p1", ORYX, 1)
        const arte1 = putOnField(s3, "p1", ARTEMIS, 0)
        const arte2 = putOnField(s3, "p1", ARTEMIS, 0)
        s3.turnPlayer = "p2"
        s3.players.p2.hand = [GOBLET]
        handleAction(s3, "p2", { type: "castMagic", handIndex: 0 })
        chooseTarget(s3, "p1", arte1.instanceId)
        chooseTarget(s3, "p1", arte2.instanceId)
        assert(arte1.cores === 1 && arte2.cores === 1, `BS45-RV003-e1で白1色の創界神ネクサス2つに1個ずつ置けた(arte1=${arte1.cores}, arte2=${arte2.cores})`)
    }
} finally {
    CARD_DB.delete(TMP_GOJIRA_GW)
    CARD_DB.delete(TMP_OTHER_GW)
    CARD_DB.delete(TMP_GOJIRA_NORMAL_NX)
    CARD_DB.delete(TMP_GOJIRA_ACCEL)
}

console.log("すべてのチェックに合格しました 🎉（part2366）")
