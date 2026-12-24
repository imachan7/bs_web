// smoke パート1907（BS41 u10 前半：BS41-033・BS41-RV008・SD39-008 と 部品4・6・7）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const OWL = "BS41-033" // ダドレアオウル伯爵（緑・コスト6・爪鳥・Lv1:1/Lv2:3/Lv3:4）
const VOLS = "BS41-RV008" // 機神獣インフェニット・ヴォルス（白・コスト10・虚神/機獣・Lv1:1/Lv2:2/Lv3:5）
const SHEEP_F = "SD39-008" // 防衛の神皇グロリアス・シープType-F（白・コスト7・神皇/機獣/武装・Lv1:1/Lv2:2/Lv3:5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・2ドロー）
const ACCEL_FLASH = "BS37-015" // 美麗鬼アラ（紫・コスト3・フラッシュ【アクセル：コスト3(2)】1ドロー・手元へ）
const ACCEL_MAIN = "BS37-012" // 庚の加速龍タービュランス（赤・コスト8・メイン【アクセル：コスト4(2)】2ドロー・手元へ）
const JAZZ = "BS40-019" // 魔界騎士ジャズワース（紫・コスト6・呪鬼・《煌臨》・『煌臨時』2ドロー）
const HINA = "BS41-026" // ヒナレンカク（緑・コスト3・爪鳥・スピリット）
const APE = "BS01-061" // エイプウィップ（緑・コスト4・遊精・スピリット）
const GATLING = "BS01-084" // ガトリングスタンド（白・コスト3・武装・スピリット）
const DUAL_BELL = "BS01-089" // デュアルキャノン・ベル（白・コスト4・機人/武装・スピリット）
const ARMED_BRAVE = "BS23-061" // ファントムジェッター（白・コスト3・武装・ブレイヴ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OWL).name === "ダドレアオウル伯爵" && getCard(OWL).cost === 6, "BS41-033確認")
    assert(getCard(VOLS).name === "機神獣インフェニット・ヴォルス" && getCard(VOLS).cost === 10, "BS41-RV008確認")
    assert(getCard(SHEEP_F).name === "防衛の神皇グロリアス・シープType-F" && getCard(SHEEP_F).cost === 7, "SD39-008確認")
    assert(getCard(ACCEL_FLASH).cardId === ACCEL_FLASH && getCard(ACCEL_FLASH).flash === true, "BS37-015確認")
    assert(getCard(ACCEL_MAIN).cardId === ACCEL_MAIN && getCard(ACCEL_MAIN).name === "庚の加速龍タービュランス", "BS37-012確認")
    assert(getCard(JAZZ).name === "魔界騎士ジャズワース", "BS40-019確認")
    assert(getCard(HINA).family.includes("爪鳥") && getCard(HINA).type === "spirit", "BS41-026確認")
    assert(getCard(APE).family.includes("遊精") && getCard(APE).type === "spirit", "BS01-061確認")
    assert(getCard(GATLING).family.includes("武装") && getCard(GATLING).cost === 3, "BS01-084確認")
    assert(getCard(DUAL_BELL).family.includes("武装") && getCard(DUAL_BELL).cost === 4, "BS01-089確認")
    assert(getCard(ARMED_BRAVE).family.includes("武装") && getCard(ARMED_BRAVE).type === "brave", "BS23-061確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins && kourinOrigins.length > 0) inst.kourinOrigins = [...kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS41-033-e1：自分が《煌臨》したとき手札の2枚ともコスト不払い召喚（Q6542）／相手《煌臨》では出せない ===")
{
    const s = game("p1907-033-e1")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const base = putSpirit(s, "p1", DUAL_BELL, 2) // 武装・コスト4
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SHEEP_F, OWL, OWL]
    // p1 のデッキ上3枚は非武装（SD39-008 の煌臨時で追加なし）
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1 p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null,
        "p1 が SD39-008 を《煌臨》",
    )
    const owlsOnField = s.players.p1.field.spirits.filter((sp) => sp.cardId === OWL)
    assert(owlsOnField.length === 2, `手札のダドレアオウル伯爵2枚とも召喚された (got ${owlsOnField.length})`)
    assert(s.players.p1.hand.length === 0, `手札は空 (got ${s.players.p1.hand.length})`)
}
{
    // 相手が《煌臨》したときは出せない
    const s = game("p1907-033-e1-opp")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const oppBase = putSpirit(s, "p2", DUAL_BELL, 2)
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.hand = [SHEEP_F]
    s.players.p1.hand = [OWL]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(
        handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: oppBase.instanceId }) === null,
        "p2 が《煌臨》",
    )
    assert(
        s.players.p1.field.spirits.every((sp) => sp.cardId !== OWL),
        "相手の《煌臨》では自分の手札の BS41-033 は召喚されない",
    )
    assert(s.players.p1.hand.includes(OWL), "手札に残っている")
}

console.log("=== 2. BS41-033-e2：3枚オープン→1枚を《煌臨》スピリットの下に追加→足した先の『煌臨時』発揮／足さなければ出ない ===")
{
    // 2a: 爪鳥を追加→ジャズワースの『煌臨時』（2ドロー）が発揮する
    const s = game("p1907-033-e2-hit")
    const owl = putSpirit(s, "p1", OWL, 1)
    const host = putSpirit(s, "p1", JAZZ, 2) // 《煌臨》持ち・煌臨時2ドロー
    s.players.p1.deck = [HINA, VANILLA, VANILLA, APE, APE, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: owl.instanceId }) === null, "BS41-033 アタック")
    assert(host.kourinOrigins?.includes(HINA) === true, "爪鳥スピリットが煌臨元に追加された")
    assert(s.players.p1.trashCards.length === 2, `残った2枚が破棄された (got ${s.players.p1.trashCards.length})`)
    assert(s.players.p1.hand.length === 2, `追加された先の『煌臨時』で2枚ドロー (got ${s.players.p1.hand.length})`)
}
{
    // 2b: 遊精でも追加できる
    const s = game("p1907-033-e2-yusei")
    const owl = putSpirit(s, "p1", OWL, 1)
    const host = putSpirit(s, "p1", JAZZ, 2)
    s.players.p1.deck = [VANILLA, APE, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: owl.instanceId }) === null, "遊精オープンでアタック")
    assert(host.kourinOrigins?.includes(APE) === true, "遊精スピリットが煌臨元に追加された")
    assert(s.players.p1.hand.length === 2, "遊精追加でも『煌臨時』が発揮する")
}
{
    // 2c: 爪鳥/遊精スピリットが無ければ追加されず『煌臨時』も出ない
    const s = game("p1907-033-e2-miss")
    const owl = putSpirit(s, "p1", OWL, 1)
    const host = putSpirit(s, "p1", JAZZ, 2)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: owl.instanceId }) === null, "ハズレ3枚でアタック")
    assert((host.kourinOrigins?.length ?? 0) === 0, "煌臨元は追加されない")
    assert(s.players.p1.trashCards.length === 3, `3枚とも破棄された (got ${s.players.p1.trashCards.length})`)
    assert(s.players.p1.hand.length === 0, `追加していないので『煌臨時』は発揮しない (got ${s.players.p1.hand.length})`)
}
{
    // 2d: 対話あり（interactiveTargets: true）— 選んで追加＋再開、および追加しない選択
    const s = game("p1907-033-e2-interactive", true)
    const owl = putSpirit(s, "p1", OWL, 1)
    const host1 = putSpirit(s, "p1", JAZZ, 2)
    const host2 = putSpirit(s, "p1", VOLS, 2)
    s.players.p1.deck = [HINA, APE, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: owl.instanceId }) === null, "対話アタック宣言")
    // 任意効果の発動確認
    assert(s.pendingChoice !== null, "任意効果の確認待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "オープンを発動する")
    // 追加先の《煌臨》スピリットを選ぶ（host1 を選択）
    assert(s.pendingChoice?.kind === "target", `追加先スピリット選択待ち (${s.pendingChoice?.kind})`)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: host1.instanceId }) === null, "ジャズワースを追加先に選択")
    // どのカードを追加するか（HINA / APE から APE を選択）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", `オープンから選ぶ待ち (${s.pendingChoice?.kind}/${s.pendingChoice?.cardZone})`)
    const apeIdx = s.pendingChoice!.cardIndices!.find((i) => s.revealedCards?.cardIds[i] === APE)
    assert(apeIdx !== undefined, "エイプウィップが候補にある")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: apeIdx! }) === null, "2枚目のエイプウィップを選択")
    assert(host1.kourinOrigins?.includes(APE) === true, "選んだ遊精がジャズワースの下に入った")
    assert((host2.kourinOrigins?.length ?? 0) === 0, "もう片方には入っていない")
    assert(s.players.p1.trashCards.length === 2, "残り2枚は破棄された")
    assert(s.players.p1.hand.length === 2, "対話再開後にジャズワースの『煌臨時』で2ドロー")

    // 追加しない（スキップ）を選んだ場合は『煌臨時』が出ない
    const s2 = game("p1907-033-e2-interactive-skip", true)
    const owl2 = putSpirit(s2, "p1", OWL, 1)
    const hostSkip = putSpirit(s2, "p1", JAZZ, 2)
    s2.players.p1.deck = [HINA, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: owl2.instanceId }) === null, "対話スキップアタック")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "オープンを発動する")
    assert(s2.pendingChoice?.kind === "card" && s2.pendingChoice.cardZone === "reveal" && s2.pendingChoice.optional === true, "オープンから追加するカード選択をスキップできる")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "追加しないを選択")
    assert((hostSkip.kourinOrigins?.length ?? 0) === 0, "煌臨元は増えていない")
    assert(s2.players.p1.trashCards.length === 3, "3枚とも破棄された")
    assert(s2.players.p1.hand.length === 0, "追加しなかったので『煌臨時』は発揮しない")
}

console.log("=== 3. BS41-RV008-e1：《煌臨：コスト6以上＆Lv3》条件の動く／動かない ===")
{
    const s = game("p1907-rv008-e1")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const lv3Host = putSpirit(s, "p1", OWL, 4) // コスト6・4コア=Lv3
    const lv2Host = putSpirit(s, "p1", OWL, 3) // コスト6・3コア=Lv2（不可）
    const lowCost = putSpirit(s, "p1", VANILLA, 3) // コスト1・Lv3無し（不可）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [VOLS]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1 p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lv2Host.instanceId }) !== null,
        "Lv2は《煌臨》不可",
    )
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowCost.instanceId }) !== null,
        "コスト5以下は《煌臨》不可",
    )
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lv3Host.instanceId }) === null,
        "BS41-RV008 をコスト6＆Lv3に《煌臨》",
    )
    assert(lv3Host.cardId === VOLS && lv3Host.kourinOrigins?.includes(OWL) === true, "煌臨完了")
}

console.log("=== 4. BS41-RV008-e2/e3：相手アタックステップに疲労ブロック→バトル終了時に相手ライフ1個をトラッシュへ ===")
{
    // 4a: 相手のアタックステップに疲労状態でブロックし、バトル終了時に相手ライフ1個がトラッシュへ
    const s = game("p1907-rv008-block-crush")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const vols = putSpirit(s, "p1", VOLS, 1) // Lv1 BP10000
    vols.isRested = true
    const normalRested = putSpirit(s, "p1", VANILLA, 1)
    normalRested.isRested = true
    const oppTrashBefore = s.players.p2.trashCores
    const oppReserveBefore = s.players.p2.reserve

    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手がアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1 p1 パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1 p2 パス")
    assert(handleAction(s, "p1", { type: "block", instanceId: normalRested.instanceId }) !== null, "通常の疲労スピリットはブロック不可")
    assert(handleAction(s, "p1", { type: "block", instanceId: vols.instanceId }) === null, "疲労状態の RV008 でブロック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ2 p1 パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ2 p2 パス")
    assert(s.players.p2.life === 4, `バトル終了時に相手ライフが1減る (got ${s.players.p2.life})`)
    assert(s.players.p2.trashCores === oppTrashBefore + 1, `減ったライフコアは相手のトラッシュへ (got ${s.players.p2.trashCores})`)
    assert(s.players.p2.reserve === oppReserveBefore + 1, "破壊されたアタック側スピリットの1コアのみリザーブへ")
}
{
    // 4b: 自分のアタックステップではバトル終了時ライフ破壊は働かない
    const s = game("p1907-rv008-own-turn-no-crush")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const vols = putSpirit(s, "p1", VOLS, 1)
    const oppBlk = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: vols.instanceId }) === null, "自分のターンに RV008 でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1 p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1 p1 パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "相手がブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ2 p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ2 p1 パス")
    assert(s.players.p2.life === 5, `自分のアタックステップではバトル終了時ライフ破壊が働かない (got ${s.players.p2.life})`)
}

console.log("=== 5. BS41-RV008-e4：相手のマジック・【アクセル】を煌臨元1枚破棄で無効（Q6617：手元に行かずトラッシュへ） ===")
{
    // 5a: 相手のターン・相手マジック（ダブルドロー）を無効化
    const s = game("p1907-rv008-negate-magic")
    s.turnPlayer = "p2"
    s.phase = "main"
    const vols = putSpirit(s, "p1", VOLS, 2, [OWL]) // Lv2・煌臨元1枚
    s.players.p2.hand = [DOUBLE_DRAW]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手がダブルドローを使用")
    assert(s.players.p2.hand.length === 0, `マジックは無効化されドローしない (got ${s.players.p2.hand.length})`)
    assert(s.players.p2.trashCards.includes(DOUBLE_DRAW), "無効にされたマジックはトラッシュへ")
    assert((vols.kourinOrigins?.length ?? 0) === 0, "煌臨元1枚が破棄された")
    assert(s.players.p1.trashCards.includes(OWL), "破棄された煌臨元はトラッシュへ")
}
{
    // 5b: 相手のターン・相手メイン【アクセル】を無効化（Q6617：手元に行かずトラッシュへ）
    const s = game("p1907-rv008-negate-accel-main")
    s.turnPlayer = "p2"
    s.phase = "main"
    const vols = putSpirit(s, "p1", VOLS, 2, [OWL])
    s.players.p2.hand = [ACCEL_MAIN]
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-012-e1" }) === null, "相手がメイン【アクセル】使用")
    assert(s.players.p2.hand.length === 0, `アクセルは無効化されドローしない (got ${s.players.p2.hand.length})`)
    assert(s.players.p2.tegamoto.length === 0, `Q6617: 無効にされたアクセルは手元に置かれない (got ${s.players.p2.tegamoto.length})`)
    assert(s.players.p2.trashCards.includes(ACCEL_MAIN), "Q6617: 無効にされたアクセルはトラッシュに置かれる")
    assert((vols.kourinOrigins?.length ?? 0) === 0, "煌臨元1枚が破棄された")
}
{
    // 5c: 動かない場面（煌臨元0枚／自分のターン／Lv1）
    // 煌臨元0枚では聞かれず通常通りアクセルが発揮して手元に置かれる
    const s1 = game("p1907-rv008-no-origin", true)
    s1.turnPlayer = "p2"
    s1.phase = "main"
    putSpirit(s1, "p1", VOLS, 2) // 煌臨元なし
    s1.players.p2.hand = [ACCEL_MAIN]
    assert(handleAction(s1, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-012-e1" }) === null, "煌臨元0枚でアクセル使用")
    assert(s1.pendingChoice === null, "煌臨元が無いので確認も出ない")
    assert(s1.players.p2.hand.length === 2, "通常通り2ドロー")
    assert(s1.players.p2.tegamoto.includes(ACCEL_MAIN), "通常通り手元に置かれる")

    // 自分のターンでは働かない（フラッシュアクセル）
    const s2 = game("p1907-rv008-own-turn", true)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const atk = putSpirit(s2, "p1", VANILLA, 1)
    putSpirit(s2, "p1", VOLS, 2, [OWL]) // Lv2・煌臨元あり
    s2.players.p2.hand = [ACCEL_FLASH]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "自ターンアタック")
    assert(handleAction(s2, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-015-e1" }) === null, "相手がフラッシュアクセル使用")
    assert(s2.pendingChoice === null, "自分のターンなので RV008 は聞かれない")
    assert(s2.players.p2.hand.length === 1, "通常通り1ドロー")
    assert(s2.players.p2.tegamoto.includes(ACCEL_FLASH), "手元に置かれる")

    // Lv1（1コア）では働かない
    const s3 = game("p1907-rv008-lv1", true)
    s3.turnPlayer = "p2"
    s3.phase = "main"
    putSpirit(s3, "p1", VOLS, 1, [OWL]) // Lv1
    s3.players.p2.hand = [DOUBLE_DRAW]
    assert(handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "Lv1のときマジック使用")
    assert(s3.pendingChoice === null, "Lv1では無効化確認が出ない")
    assert(s3.players.p2.hand.length === 2, "通常通り2ドロー")
}
{
    // 5d: 対話あり（interactiveTargets: true）— 煌臨元2枚から選んで無効化＆再開／無効にしない選択
    const s = game("p1907-rv008-interactive-yes", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    const vols = putSpirit(s, "p1", VOLS, 2, [OWL, HINA]) // 煌臨元2枚
    s.players.p2.hand = [ACCEL_FLASH]
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手がアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1 p1 パス")
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-015-e1" }) === null, "相手がフラッシュアクセル使用")
    assert(s.pendingChoice?.magicNegate?.accel !== undefined, "アクセルに対する無効化確認待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "無効にする" }) === null, "無効にするを選択")
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, `破棄する煌臨元を選ぶ待ち (${s.pendingChoice?.kind}/${s.pendingChoice?.options?.length})`)
    const hinaOpt = s.pendingChoice!.options!.find((o) => o.includes("ヒナレンカク"))
    assert(hinaOpt !== undefined, `ヒナレンカクの選択肢がある: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: hinaOpt! }) === null, "2枚目のヒナレンカクを破棄")
    assert(s.pendingChoice === null, "選択完了で再開")
    assert(vols.kourinOrigins?.length === 1 && vols.kourinOrigins[0] === OWL, "選ばなかったダドレアオウル伯爵だけ残る")
    assert(s.players.p1.trashCards.includes(HINA), "選んだヒナレンカクが破棄された")
    assert(s.players.p2.hand.length === 0 && s.players.p2.tegamoto.length === 0 && s.players.p2.trashCards.includes(ACCEL_FLASH), "アクセルは無効化されトラッシュへ")

    // 「無効にしない」を選んだ場合は通常通り発揮して手元に置かれる
    const sNo = game("p1907-rv008-interactive-no", true)
    sNo.turnPlayer = "p2"
    sNo.phase = "main"
    const volsNo = putSpirit(sNo, "p1", VOLS, 2, [OWL])
    sNo.players.p2.hand = [ACCEL_MAIN]
    assert(handleAction(sNo, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-012-e1" }) === null, "相手がメインアクセル使用")
    assert(sNo.pendingChoice?.magicNegate?.accel !== undefined, "無効化確認待ち")
    assert(handleAction(sNo, "p1", { type: "resolveChoice" }) === null, "無効にしないを選択")
    assert(sNo.pendingChoice === null, "通常再開")
    assert(volsNo.kourinOrigins?.length === 1, "煌臨元は減っていない")
    assert(sNo.players.p2.hand.length === 2, "通常通り2ドロー")
    assert(sNo.players.p2.tegamoto.includes(ACCEL_MAIN), "手元に置かれた")
}

console.log("=== 6. SD39-008-e1/e2/e3：《煌臨：機獣/武装＆コスト4以上》＋3枚破棄して「武装」スピリットだけ煌臨元へ ===")
{
    // 6a: 《煌臨》条件の動く／動かない＋煌臨時（SD39-008-e2）で武装スピリット2枚のみ追加（武装ブレイヴはトラッシュのまま）
    const s = game("p1907-sd39-kourin")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const okHost = putSpirit(s, "p1", DUAL_BELL, 2) // 武装・コスト4
    const ngCost = putSpirit(s, "p1", GATLING, 2) // 武装・コスト3（不可）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SHEEP_F]

    // デッキ上3枚：武装スピリット2枚＋武装ブレイヴ1枚
    s.players.p1.deck = [GATLING, ARMED_BRAVE, DUAL_BELL, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1 p2 パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ngCost.instanceId }) !== null, "武装でもコスト3は《煌臨》不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId }) === null, "SD39-008 《煌臨》")
    assert(okHost.cardId === SHEEP_F, "煌臨完了")
    // 煌臨元は元の DUAL_BELL(1) ＋ 破棄した武装スピリット2枚(GATLING, DUAL_BELL) ＝ 3枚
    assert(okHost.kourinOrigins?.length === 3, `武装スピリット2枚だけが煌臨元に追加された (got ${okHost.kourinOrigins?.length})`)
    assert(okHost.kourinOrigins?.includes(GATLING) === true, "ガトリングスタンドが追加された")
    assert(okHost.kourinOrigins?.includes(ARMED_BRAVE) === false, "武装ブレイヴはスピリットでないので追加されない")
    assert(s.players.p1.trashCards.includes(ARMED_BRAVE), "武装ブレイヴはトラッシュに残る")
}
{
    // 6b: アタック時（SD39-008-e3）動く（武装1枚追加）／動かない（武装なし）
    const s = game("p1907-sd39-attack")
    const sheep = putSpirit(s, "p1", SHEEP_F, 2)
    s.players.p1.deck = [VANILLA, GATLING, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sheep.instanceId }) === null, "SD39-008 アタック")
    assert(sheep.kourinOrigins?.length === 1 && sheep.kourinOrigins[0] === GATLING, "アタック時に武装スピリット1枚だけ追加された")
    assert(s.players.p1.trashCards.length === 2, "残りの非武装2枚はトラッシュに残る")

    // 武装スピリットが0枚なら煌臨元は増えない
    const sMiss = game("p1907-sd39-attack-miss")
    const sheepMiss = putSpirit(sMiss, "p1", SHEEP_F, 2)
    sMiss.players.p1.deck = [VANILLA, ARMED_BRAVE, VANILLA, VANILLA]
    assert(handleAction(sMiss, "p1", { type: "attack", instanceId: sheepMiss.instanceId }) === null, "武装スピリットなしでアタック")
    assert((sheepMiss.kourinOrigins?.length ?? 0) === 0, "武装スピリットが無いので追加されない")
    assert(sMiss.players.p1.trashCards.length === 3, "3枚ともトラッシュに残る")
}
{
    // 6c: 対話あり（interactiveTargets: true）— 破棄した武装スピリット2枚から1枚だけ選んで「完了」
    const s = game("p1907-sd39-attack-interactive", true)
    const sheep = putSpirit(s, "p1", SHEEP_F, 2)
    s.players.p1.deck = [GATLING, DUAL_BELL, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sheep.instanceId }) === null, "対話アタック宣言")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "3枚破棄を発動する")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "trash", `破棄した中から選ぶ待ち (${s.pendingChoice?.kind}/${s.pendingChoice?.cardZone})`)
    // 1枚選ぶ（GATLING）→ もう1枚選べるのでスキップで完了
    const gatlingIdx = s.pendingChoice!.cardIndices!.find((i) => s.players.p1.trashCards[i] === GATLING)
    assert(gatlingIdx !== undefined, "ガトリングスタンドが候補にある")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: gatlingIdx! }) === null, "ガトリングスタンドを追加")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "2枚目はスキップで完了できる")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "完了（スキップ）")
    assert(sheep.kourinOrigins?.length === 1 && sheep.kourinOrigins[0] === GATLING, "選んだ1枚だけが煌臨元に入った")
    assert(s.players.p1.trashCards.includes(DUAL_BELL), "選ばなかった武装スピリットはトラッシュに残る")
}

console.log("=== 7. SD39-008-e4：相手のアタックステップに煌臨元1枚破棄でライフが減らない（アタック3点でも1枚／効果／対話あり） ===")
{
    // 7a: アタックによる3点ダメージ（シンボル3つ）でも煌臨元1枚破棄でライフが減らない（Q16866）
    const s = game("p1907-sd39-life-atk-3")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppAtk, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "symbolAdd" }, { type: "symbolAdd" }] }) // シンボル3つ
    const sheep = putSpirit(s, "p1", SHEEP_F, 2, [GATLING, DUAL_BELL]) // Lv2・煌臨元2枚
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "シンボル3つでアタック")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    assert(s.players.p1.life === 5, `Q16866: ライフは減らない (got ${s.players.p1.life})`)
    assert(sheep.kourinOrigins?.length === 1, `Q16866: 3点でも破棄する煌臨元は1枚だけ (got ${sheep.kourinOrigins?.length})`)
}
{
    // 7b: 相手の効果（lifeCrush: 2）によるライフ減少も煌臨元1枚破棄で防ぐ
    const s = game("p1907-sd39-life-effect")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    const sheep = putSpirit(s, "p1", SHEEP_F, 2, [GATLING]) // Lv2・煌臨元1枚
    resolveAction(s, "p2", oppSrc, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s.players.p1.life === 5, `効果ダメージも防ぐ (got ${s.players.p1.life})`)
    assert((sheep.kourinOrigins?.length ?? 0) === 0, "煌臨元1枚が破棄された")
    assert(s.players.p1.trashCards.includes(GATLING), "破棄された煌臨元はトラッシュへ")
}
{
    // 7c: 動かない場面（Lv1／煌臨元0枚／相手メインステップ）
    const sLv1 = game("p1907-sd39-life-lv1")
    sLv1.turnPlayer = "p2"
    sLv1.phase = "attack"
    const opp1 = putSpirit(sLv1, "p2", VANILLA, 1)
    putSpirit(sLv1, "p1", SHEEP_F, 1, [GATLING]) // Lv1
    resolveAction(sLv1, "p2", opp1, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(sLv1.players.p1.life === 4, "Lv1ではライフを守れない")

    const sNoOrg = game("p1907-sd39-life-noorg")
    sNoOrg.turnPlayer = "p2"
    sNoOrg.phase = "attack"
    const opp2 = putSpirit(sNoOrg, "p2", VANILLA, 1)
    putSpirit(sNoOrg, "p1", SHEEP_F, 2) // 煌臨元0枚
    resolveAction(sNoOrg, "p2", opp2, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(sNoOrg.players.p1.life === 4, "煌臨元0枚ではライフを守れない")

    const sMain = game("p1907-sd39-life-main")
    sMain.turnPlayer = "p2"
    sMain.phase = "main"
    const opp3 = putSpirit(sMain, "p2", VANILLA, 1)
    putSpirit(sMain, "p1", SHEEP_F, 2, [GATLING])
    resolveAction(sMain, "p2", opp3, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(sMain.players.p1.life === 4, "メインステップではライフを守れない")
}
{
    // 7d: 対話あり（interactiveTargets: true）— 煌臨元2枚から選んで破棄して守る＆再開／使わない選択
    const s = game("p1907-sd39-life-interactive-yes", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    const sheep = putSpirit(s, "p1", SHEEP_F, 2, [GATLING, DUAL_BELL])
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "対話アタック宣言")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフ受けで守り選択待ち")
    assert(s.pendingChoice?.pid === "p1", "防御側に確認が出る")
    const optYes = s.pendingChoice!.options!.find((o) => o.includes("煌臨元カード1枚を破棄してライフを守る"))
    assert(optYes !== undefined, `守り選択肢がある: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: optYes! }) === null, "守りを選ぶ")
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, `破棄する煌臨元を選ぶ待ち (${s.pendingChoice?.kind}/${s.pendingChoice?.options?.length})`)
    const dualOpt = s.pendingChoice!.options!.find((o) => o.includes("デュアルキャノン・ベル"))
    assert(dualOpt !== undefined, `デュアルキャノン・ベルの選択肢がある: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: dualOpt! }) === null, "2枚目のデュアルキャノン・ベルを破棄")
    assert(s.pendingChoice === null, "選択完了でバトル再開・終了")
    assert(s.players.p1.life === 5, "ライフは減らない")
    assert(sheep.kourinOrigins?.length === 1 && sheep.kourinOrigins[0] === GATLING, "選ばなかったガトリングスタンドだけ残る")
    assert(s.players.p1.trashCards.includes(DUAL_BELL), "選んだデュアルキャノン・ベルが破棄された")

    // 「使わない」を選んだ場合はライフが減る
    const sNo = game("p1907-sd39-life-interactive-no", true)
    sNo.turnPlayer = "p2"
    sNo.phase = "attack"
    const oppAtkNo = putSpirit(sNo, "p2", VANILLA, 1)
    const sheepNo = putSpirit(sNo, "p1", SHEEP_F, 2, [GATLING])
    assert(handleAction(sNo, "p2", { type: "attack", instanceId: oppAtkNo.instanceId }) === null, "対話アタック宣言")
    assert(takeLifeAndResolve(sNo, "p1") === null, "ライフ受けで守り選択待ち")
    assert(handleAction(sNo, "p1", { type: "resolveChoice", option: "破棄しない（ライフを減らす）" }) === null, "使わないを選択")
    assert(sNo.pendingChoice === null, "バトル終了")
    assert(sNo.players.p1.life === 4, "使わなければライフが1減る")
    assert(sheepNo.kourinOrigins?.length === 1, "煌臨元は減っていない")
}

console.log("=== 自分自身を足す効果（BS41-053）は、足す先が1体だけでも「追加しない」を選べる ===")
{
    const s = game("053-decline-one-host", true)
    const pilot = putSpirit(s, "p1", "BS41-053", 1) // パイロットペンタン
    const mobile = putSpirit(s, "p1", "BS41-059", 1) // モビルペンタン アンプルウィング
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: pilot.instanceId })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "足す先が1体でも聞かれ、断れる")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "追加しないを選べる")
    assert(!mobile.kourinOrigins?.length && s.battle?.attackerInstanceId === pilot.instanceId, "追加されず、アタックを続ける")
}

console.log("=== トラッシュで効果を受けないカード（BS39-007）は、煌臨元カードとして足せない ===")
{
    const s = game("trash-immune-origin", false)
    const host = putSpirit(s, "p1", JAZZ, 1)
    s.players.p1.trashCards = ["BS39-007", VANILLA] // 獄炎伯デフェール（トラッシュにある間、効果を受けない）
    resolveAction(s, "p1", host, { type: "moveKourinOrigin", source: { from: ["trash"], pick: { cardType: "spirit" }, count: { kind: "any" } }, dest: { to: "kourinOrigin", host: "self" } })
    assert(host.kourinOrigins?.join() === VANILLA && s.players.p1.trashCards.join() === "BS39-007", `効果を受けないカードはトラッシュに残る（${host.kourinOrigins?.join()}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1907）")
