// smoke パート1957（「お互い、ターンに1回しかマジックの効果を使用できない」の数え方とバースト。Q1911・Q2055・Q3027・Q3029・Q3030・Q19924）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { magicUseRestriction } from "../../shared/rules/magicUse"
import { handAccelUseDenial } from "../../shared/rules/accelUse"
import { oncePerTurnMagicLimitReached } from "../../shared/cost"

const FOXIN = "BS03-079" // 作戦参謀フォクシン（青・コスト2・oncePerTurnAll・alsoAccel:false・countsBurst:true）
const HYDRAS = "BS04-074" // 異合竜ハイドラス（青・コスト4・oncePerTurnAll・alsoAccel:false・countsBurst:true）
const GINGER = "BS11-045" // MCギンガー（青・コスト5・oncePerTurnAll・alsoAccel:false・countsBurst:true）
const NUE = "BSC30-005" // 雷雲鵺（紫・コスト3・oncePerTurnAll・alsoAccel:true・countsBurst:false・phase:"main"）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・メイン・コスト4）
const POWER_AURA = "BS01-135" // パワーオーラ（緑・マジック・フラッシュ・コスト3）
const ZEKHOU = "SD06-016" // 絶甲氷盾（白・マジック・バースト：自分のライフ減少後＋thenPay:"flash"）
const BENKEI = "BS14-030" // グラント・ベンケイ（緑・スピリット・バースト：自分のライフ減少後）
const RED_ACCEL_MAIN = "BS37-012" // 庚の加速龍タービュランス（赤・メイン【アクセル】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FOXIN).name === "作戦参謀フォクシン" && getCard(FOXIN).type === "spirit", "FOXIN確認")
    assert(getCard(HYDRAS).name === "異合竜ハイドラス" && getCard(HYDRAS).type === "spirit", "HYDRAS確認")
    assert(getCard(GINGER).name === "MCギンガー" && getCard(GINGER).type === "spirit", "GINGER確認")
    assert(getCard(NUE).name === "雷雲鵺" && getCard(NUE).type === "spirit", "NUE確認")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "DOUBLE_DRAW確認")
    assert(getCard(POWER_AURA).name === "パワーオーラ" && getCard(POWER_AURA).type === "magic", "POWER_AURA確認")
    assert(getCard(ZEKHOU).name === "絶甲氷盾" && getCard(ZEKHOU).type === "magic", "ZEKHOU確認")
    assert(getCard(BENKEI).name === "グラント・ベンケイ" && getCard(BENKEI).type === "spirit", "BENKEI確認")
    assert(getCard(RED_ACCEL_MAIN).name === "庚の加速龍タービュランス", "RED_ACCEL_MAIN確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

function damageLifeByOpponentEffect(s: GameState, attackerPid: PlayerId): void {
    resolveAction(s, attackerPid, null, {
        type: "opponentLifeToReserve",
        count: 1,
    })
}

console.log("=== 1. Q1911/Q2055/Q3027: 1回使った後に出しても、もう1回使える。その後は使えない（4枚すべて） ===")
for (const [label, cardId] of [
    ["BS03-079 フォクシン", FOXIN],
    ["BS04-074 ハイドラス", HYDRAS],
    ["BS11-045 MCギンガー", GINGER],
    ["BSC30-005 雷雲鵺", NUE],
] as const) {
    const s = game(`after-cast-${cardId}`)
    s.players.p1.hand = [DOUBLE_DRAW, cardId, DOUBLE_DRAW, DOUBLE_DRAW]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, `${label}: 召喚前の1回目マジック成功`)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, `${label}: 1回目使用後に召喚`)

    // 召喚後、まだこの発生源では0回なのでクライアントビュー・サーバーともに使用可能
    const viewBefore = viewFor(s, { kind: "player", pid: "p1" })
    assert(magicUseRestriction(viewBefore, "p1", getCard(DOUBLE_DRAW), "main", undefined, true) === null, `${label}: 画面判定も召喚後もう1回使える`)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, `${label}: 召喚後にもう1回使える`)

    // その次の使用は画面ビュー・サーバーともに拒否
    const viewAfter = viewFor(s, { kind: "player", pid: "p1" })
    assert(magicUseRestriction(viewAfter, "p1", getCard(DOUBLE_DRAW), "main", undefined, true) !== null, `${label}: 画面判定で召喚後2回目は不可`)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, `${label}: サーバー判定で召喚後2回目は拒否`)
}

console.log("=== 2. 先に出ていれば1回だけ。相手も自分も別々に数える ===")
{
    const s = game("both-players-separate")
    put(s, "p1", FOXIN, 1)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [DOUBLE_DRAW, POWER_AURA]
    s.players.p2.hand = [POWER_AURA, POWER_AURA]

    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "p1の1回目マジック成功")
    assert(magicUseRestriction(viewFor(s, { kind: "player", pid: "p1" }), "p1", getCard(POWER_AURA), "flash", undefined, true) !== null, "p1は画面判定で2回目不可")
    assert(magicUseRestriction(viewFor(s, { kind: "player", pid: "p2" }), "p2", getCard(POWER_AURA), "flash", undefined, true) === null, "p2はまだ0回なので画面判定で使用可能")

    // アタックステップに入り、フラッシュでp2が1回使い、2回目で止まることを確認（p1も2回目は止まる）
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "p2の1回目フラッシュ成功")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "p1はすでに1回使用済みなのでフラッシュ不可")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(magicUseRestriction(viewFor(s, { kind: "player", pid: "p2" }), "p2", getCard(POWER_AURA), "flash", undefined, true) !== null, "p2も1回使用後は画面判定で2回目不可")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) !== null, "p2の2回目フラッシュは拒否")
}

console.log("=== 3. 2体目を後から出したとき（1体目の記録で止まり、1体目が離れれば2体目の0回から使える） ===")
{
    const s = game("two-sources")
    const first = put(s, "p1", FOXIN, 1)
    s.players.p1.hand = [DOUBLE_DRAW, FOXIN, DOUBLE_DRAW, DOUBLE_DRAW]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "1体目の下で1回目マジック成功")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "2体目のフォクシンを後から召喚")

    assert(oncePerTurnMagicLimitReached(viewFor(s, { kind: "player", pid: "p1" }), "p1", "magic"), "2体目が0回でも1体目の記録で画面判定も止まる")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "1体目の記録で2回目マジックは拒否される")

    // 1体目が場を離れると、残った2体目は0回なのでもう1回使え、その後止まる
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== first.instanceId)
    assert(!oncePerTurnMagicLimitReached(viewFor(s, { kind: "player", pid: "p1" }), "p1", "magic"), "1体目が離れると2体目の記録(0回)により使用可能")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "2体目の下で1回目マジック成功")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "2体目の下での2回目マジックは拒否")
}

console.log("=== 4. Q3029/Q19924: 1回使った後のマジックバースト（3枚は発揮不可／BSC30-005は発揮可） ===")
for (const [label, cardId, blocksBurst] of [
    ["BS03-079 フォクシン", FOXIN, true],
    ["BS04-074 ハイドラス", HYDRAS, true],
    ["BS11-045 MCギンガー", GINGER, true],
    ["BSC30-005 雷雲鵺", NUE, false],
] as const) {
    const s = game(`after-magic-burst-${cardId}`)
    put(s, "p2", cardId, getCard(cardId).levels[0]!.cores)
    placeBurst(s, "p1", ZEKHOU)
    s.players.p1.hand = [DOUBLE_DRAW]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, `${label}: メインで1回目マジック使用`)
    const lifeBefore = s.players.p1.life // 5
    damageLifeByOpponentEffect(s, "p2")
    if (blocksBurst) {
        assert(s.players.p1.burst === ZEKHOU && s.players.p1.burstSet, `${label}: Q3029 1回使用後のマジックバーストは発動できずセットされたまま`)
        assert(s.players.p1.life === lifeBefore - 1, `${label}: ライフは回復していない`)
    } else {
        assert(s.players.p1.burst === null && !s.players.p1.burstSet, `${label}: Q19924 バーストは数えず発動する`)
        assert(s.players.p1.life === lifeBefore, `${label}: 絶甲氷盾のバースト効果でライフ+1された`)
    }
}

console.log("=== 5. Q3030: 使っていないターンのバースト→同じカードのフラッシュ効果まで使える→別のマジックは使えない（対話あり・なし） ===")
{
    // 非対話（アタックステップ）：バースト発動→コストを払ってフラッシュ効果（アタックステップ終了→次ターンへ）まで解決
    const s = game("q3030-attack-auto")
    const ginger = put(s, "p2", GINGER, 1)
    const atk = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", ZEKHOU)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "p2アタック宣言")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "p1ライフで受ける→絶甲氷盾バースト＋フラッシュまで自動解決")
    assert(s.players.p1.burst === null, "絶甲氷盾のバーストが発動した")
    assert(s.players.p1.life === 5, "ライフ減少(5→4)のあと絶甲氷盾のバースト効果で+1され5に戻った")
    assert(s.turn === 4, "フラッシュ効果（アタックステップ終了）まで発揮され次のターンへ進んだ")
    assert(ginger.oncePerTurnMagicCount?.turn === 3 && ginger.oncePerTurnMagicCount?.p1 === 1, "Q3030: バースト効果＋フラッシュ効果で合わせて1回として記録")
}
{
    // 非対話（同一ターン継続）：メインステップ中にバースト→フラッシュ効果まで発揮→同じターン内に別のマジックは使えない
    const s = game("q3030-same-turn-auto")
    put(s, "p2", GINGER, 1)
    placeBurst(s, "p1", ZEKHOU)
    s.players.p1.hand = [DOUBLE_DRAW]
    const reserveBefore = s.players.p1.reserve
    damageLifeByOpponentEffect(s, "p2")
    assert(s.players.p1.burst === null && s.players.p1.life === 5, "絶甲氷盾のバースト効果が発揮した")
    assert(s.players.p1.reserve < reserveBefore + 1, "コストを支払ってフラッシュ効果まで発揮した")
    assert(s.turn === 3, "同じターン3のまま")
    assert(oncePerTurnMagicLimitReached(viewFor(s, { kind: "player", pid: "p1" }), "p1", "magic"), "Q3030: バースト＋フラッシュ後は画面判定でも別のマジック不可")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "Q3030: 同じターンに別のマジックは使用不可")
}
{
    // 対話あり（interactiveTargets: true）：バースト発動確認→thenPay（コストを払ってフラッシュ効果）確認→再開して完了→同じターンで別マジック不可
    const s = game("q3030-interactive", true)
    put(s, "p2", GINGER, 1)
    placeBurst(s, "p1", ZEKHOU)
    s.players.p1.hand = [DOUBLE_DRAW]
    const reserveBefore = s.players.p1.reserve
    damageLifeByOpponentEffect(s, "p2")
    assert(s.pendingChoice !== null, "対話: 絶甲氷盾のバースト発動確認が出る")
    const activateOpt = s.pendingChoice!.options!.find((o) => o.includes("発動")) ?? s.pendingChoice!.options![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: activateOpt }) === null, "対話: バーストを発動する")
    assert(s.pendingChoice !== null && s.pendingChoice.burstThenPay !== undefined, "対話: コストを払ってフラッシュ効果を発揮するかの確認が出る")
    const payOpt = s.pendingChoice!.options!.find((o) => o.includes("発揮") || o.includes("支払")) ?? s.pendingChoice!.options![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: payOpt }) === null, "対話: コストを払ってフラッシュ効果を発揮する")
    assert(s.pendingChoice === null, "対話: 選択完了")
    assert(s.players.p1.life === 5, "対話: バースト効果でライフ+1")
    assert(s.players.p1.reserve < reserveBefore + 1, "対話: コストを支払ってフラッシュ効果まで発揮された")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "対話: その後の別マジックは拒否")
}

console.log("=== 6. マジックではないバースト（スピリット）には関係ない ===")
{
    const s = game("spirit-burst-unaffected")
    put(s, "p2", FOXIN, 1)
    placeBurst(s, "p1", BENKEI) // スピリットバースト
    s.players.p1.hand = [DOUBLE_DRAW]
    s.players.p2.hand = [VANILLA, VANILLA]
    // 1回マジックを使った後でもスピリットバーストは発動できる
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "1回目マジック使用")
    damageLifeByOpponentEffect(s, "p2")
    assert(s.players.p1.burst === null && s.players.p1.hand.includes(BENKEI), "マジック1回使用後でもスピリットバーストは発動する")
    assert(s.players.p2.hand.length === 1, "ベンケイのバースト効果（相手手札1枚破棄）が解決した")
}
{
    const s = game("spirit-burst-does-not-count")
    put(s, "p2", FOXIN, 1)
    placeBurst(s, "p1", BENKEI)
    s.players.p1.hand = [DOUBLE_DRAW]
    s.players.p2.hand = [VANILLA]
    // 先にスピリットバーストを発動してもマジック回数には数えないのでマジックが使える
    damageLifeByOpponentEffect(s, "p2")
    assert(s.players.p1.burst === null, "スピリットバーストが発動した")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "スピリットバースト発動後もマジック1回目が使える")
}

console.log("=== 7. 次のターンには0に戻る ===")
{
    const s = game("next-turn-reset")
    put(s, "p1", FOXIN, 1)
    s.players.p1.hand = [DOUBLE_DRAW, DOUBLE_DRAW]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ターン3の1回目マジック成功")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "ターン3の2回目マジックは拒否")

    endTurn(s) // p2 のターン4へ
    endTurn(s) // p1 のターン5へ
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p1.hand = [DOUBLE_DRAW, DOUBLE_DRAW]
    assert(magicUseRestriction(viewFor(s, { kind: "player", pid: "p1" }), "p1", getCard(DOUBLE_DRAW), "main", undefined, true) === null, "次ターンは画面判定でも0に戻り使用可能")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "次ターンの1回目マジック成功")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "次ターンの2回目マジックは再び拒否")
}

console.log("=== 8. BSC30-005（alsoAccel:true, countsBurst:false）の画面・サーバー共有確認 ===")
{
    const s = game("bsc30-005-shared-view")
    put(s, "p2", NUE, 1)
    s.players.p1.hand = [DOUBLE_DRAW, RED_ACCEL_MAIN]
    assert(handAccelUseDenial(viewFor(s, { kind: "player", pid: "p1" }), "p1", getCard(RED_ACCEL_MAIN), "hand") === null, "使用前は画面判定でもアクセル可能")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "メインで1回目マジック使用")
    assert(handAccelUseDenial(viewFor(s, { kind: "player", pid: "p1" }), "p1", getCard(RED_ACCEL_MAIN), "hand") !== null, "使用後は画面判定でもアクセル不可")
}

console.log("すべてのチェックに合格しました 🎉（part1957）")
