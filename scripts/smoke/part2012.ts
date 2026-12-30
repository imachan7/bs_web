// smoke パート2012（#2125 SDBSC47 u02：12枚。docs/design/SDBSC47_PLAN_basic.md）
import {
    assert,
    autoPickTarget,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { attachBrave as attachBraveInst } from "../../server/src/logic/brave"
import { countSymbols } from "../../shared/rules/symbols"
import { zoneCardCostAs } from "../../shared/cost"
import { instBaseCost } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const WHITE1 = "BS01-074" // バーサーカー・ガン（白・コスト1・BP1000）
const HIGH_BP = "BS44-048" // 百碗巨神機ブリアレオース（白・コスト9・BP10000）
const GOD_NEXUS = "BS44-X07" // 創界神アポローン（神シンボル）
const FLASH_MAGIC = "BS01-116" // フレイムダンス（赤・コスト4・フラッシュ）
const BRAVE_CARD = "SD03-010" // 砲竜バル・ガンナー（赤ブレイヴ・コスト4）
const RENSA_HOST = "BS22-006" // 黒剣竜レックスビート・ザウラー（赤・コスト5・連鎖《緑シンボル》）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(WHITE1).colors.includes("white") && getCard(WHITE1).symbol.includes("white"), "WHITE1")
    assert(getCard(HIGH_BP).levels[0]!.bp === 10000 && getCard(HIGH_BP).cost === 9, "HIGH_BP")
    assert(getCard(GOD_NEXUS).symbol.includes("god"), "GOD_NEXUS は神シンボル")
    assert(getCard(FLASH_MAGIC).type === "magic" && getCard(FLASH_MAGIC).cost === 4, "FLASH_MAGIC")
    assert(getCard(BRAVE_CARD).type === "brave", "BRAVE_CARD")
    assert(getCard(RENSA_HOST).cost === 5 && getCard(RENSA_HOST).symbol.includes("red"), "RENSA_HOST")
    for (const [id, name] of [
        ["SD44-006", "闇の剣聖トータルエクリプス"], ["SD44-007", "竜射砲台"], ["SD44-010", "エッジドリーム"],
        ["SD44-RV001", "魔炎の剣使いシュマルド"], ["SD44-RV003", "輝きの聖剣シャイニング・ソード"],
        ["SD44-RV004", "白夜の宝剣ミッドナイト・サン"], ["SD46-002", "サンダー・Z・ギボン"],
        ["SD46-003", "サンダー・Z・グリズリー"], ["SD46-004", "サンダー・Z・ヒポグリフ"],
        ["SD46-006", "鋼鉄雷機士リコスピロス"], ["SD46-007", "鋼鉄雷機士ティグリゴレウス"],
        ["SD47-001", "天空勇士ノースリー"],
    ] as const) assert(getCard(id).name === name, `${id} は${name}`)
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label} (err=${err})`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].trashCores = 0
        s.players[pid].tegamoto = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].field.combinedBraves = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (getCard(cardId).type === "nexus") s.players[pid].field[getCard(cardId).nexusKind === "grandwalker" ? "grandwalkers" : "nexuses"].push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): void {
    attachBraveInst(s, pid, host, createInstance(braveCardId, s.turn, 0))
    refreshLevelAsOverrides(s)
}

function attackFlash(s: GameState, pid: PlayerId, atk: CardInstance): void {
    s.turnPlayer = pid
    s.phase = "attack"
    ok(handleAction(s, pid, { type: "attack", instanceId: atk.instanceId }), "アタック宣言")
    const other: PlayerId = pid === "p1" ? "p2" : "p1"
    ok(handleAction(s, other, { type: "pass" }), "相手パスで攻撃側フラッシュへ")
}

function drain(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const pending = s.pendingChoice
        const response: GameAction = { type: "resolveChoice" }
        if (pending.orderPick) response.order = [...pending.orderPick.keys]
        else if (pending.kind === "target") {
            const first = autoPickTarget(pending)
            if (first !== undefined) response.instanceId = first
        } else if (pending.kind === "option") {
            const opts = pending.options ?? []
            const picked = opts.find((o) => !/使わない|しない|発動しない|キャンセル|払わない|戻さない|いいえ|スキップ/.test(o)) ?? opts[0]
            if (picked !== undefined) response.option = picked
        } else {
            const first = pending.cardIndices?.[0]
            if (first !== undefined) response.cardIndex = first
        }
        ok(handleAction(s, pending.pid, response), "選択への応答")
    }
    assert(s.pendingChoice === null, "選択待ちが解消された")
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    s.players[pid].field.spirits.some((sp) => sp.instanceId === inst.instanceId)

console.log("=== SD44-006 闇の剣聖トータルエクリプス（e1 コスト4化 / e2 召喚時2体戻し / e3 エンド回復 / e4 ブロック制限） ===")
{
    // e1 働く：ライフ3以下では手札・トラッシュ・手元・デッキでコスト4として扱う
    const s = game("sd44-006-e1")
    s.players.p1.life = 3
    for (const zone of ["hand", "trash", "tegamoto", "deck"] as const) {
        assert(zoneCardCostAs(s, "p1", getCard("SD44-006"), zone) === 4, `006-e1 ${zone} でコスト4`)
    }
    // 場では、ライフ3でもコスト6のまま（Q16923）
    const onFieldEclipse = put(s, "p1", "SD44-006", 1)
    assert(instBaseCost(onFieldEclipse) === 6, `006-e1 場ではコスト6のまま（実際 ${instBaseCost(onFieldEclipse)}）`)
    s.players.p1.life = 4
    assert(zoneCardCostAs(s, "p1", getCard("SD44-006"), "hand") === undefined, "006-e1 ライフ4ではコスト4化しない")
    // e1+e2：ライフ3で召喚（コスト4−赤白軽減2＋維持1＝3支払い）、召喚時で相手2体を手札へ
    const s2 = game("sd44-006-e2")
    s2.players.p1.life = 3
    put(s2, "p1", VANILLA, 1)
    put(s2, "p1", WHITE1, 1)
    const opp1 = put(s2, "p2", VANILLA, 1)
    const opp2 = put(s2, "p2", WHITE1, 1)
    s2.players.p1.hand = ["SD44-006"]
    const reserveBefore = s2.players.p1.reserve
    ok(handleAction(s2, "p1", { type: "summon", handIndex: 0 }), "006 召喚")
    assert(reserveBefore - s2.players.p1.reserve === 3, `006-e1 コスト4から軽減して支払う (差=${reserveBefore - s2.players.p1.reserve})`)
    assert(!onField(s2, "p2", opp1) && !onField(s2, "p2", opp2), "006-e2 相手スピリット2体を手札に戻す")
    assert(s2.players.p2.hand.length === 2, "006-e2 戻した2枚が相手の手札にある")
    // e3：Lv2エンドステップで系統「剣使」/「機獣」すべて回復（系統なしは回復しない）
    const s3 = game("sd44-006-e3")
    put(s3, "p1", "SD44-006", 2)
    const ally = put(s3, "p1", "SD44-RV001", 1) // 系統「剣使」
    ally.isRested = true
    const plain = put(s3, "p1", VANILLA, 1)
    plain.isRested = true
    fireStepTriggers(s3, "end")
    assert(!ally.isRested, "006-e3 系統「剣使」は回復する")
    assert(plain.isRested, "006-e3 系統を持たないスピリットは回復しない")
    // e4：Lv3自分のアタックステップ、系統持ちはBP7000以下からブロックされない
    const s4 = game("sd44-006-e4")
    put(s4, "p1", "SD44-006", 4)
    const attacker = put(s4, "p1", "SD44-RV001", 1)
    const small = put(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    ok(handleAction(s4, "p1", { type: "attack", instanceId: attacker.instanceId }), "006-e4 アタック")
    assert(declareBlock(s4, "p2", small.instanceId) !== null, "006-e4 BP7000以下ではブロックできない")
    ok(takeLifeAndResolve(s4, "p2"), "006-e4 ライフで受ける")
}

console.log("=== SD44-007 竜射砲台（e1 ライフ減少時破壊 / e2 破壊時ドロー） ===")
{
    const s = game("sd44-007-e1")
    put(s, "p1", "SD44-007", 0)
    const attacker = put(s, "p2", HIGH_BP, 1) // BP10000（e1の対象外）
    const small = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    ok(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }), "007-e1 相手アタック")
    ok(takeLifeAndResolve(s, "p1"), "007-e1 ライフで受ける")
    assert(s.players.p1.life === 4, "007-e1 ライフが減った")
    assert(!onField(s, "p2", small), "007-e1 BP5000以下の相手スピリットを破壊する")
    // e2：Lv2自分のアタックステップで相手スピリットを破壊したら1枚ドロー（2体同時でも1枚）
    const s2 = game("sd44-007-e2")
    put(s2, "p1", "SD44-007", 2)
    put(s2, "p2", VANILLA, 1)
    put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    resolveAction(s2, "p1", null, { type: "destroy", all: true, filter: { maxBp: 5000 } })
    assert(s2.players.p1.hand.length === 1, `007-e2 同時2体破壊でも1枚ドロー (手札=${s2.players.p1.hand.length})`)
    // e2 働かない：Lv1ではドローしない
    const s3 = game("sd44-007-e2-ng")
    put(s3, "p1", "SD44-007", 0)
    put(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    resolveAction(s3, "p1", null, { type: "destroy", count: 1 })
    assert(s3.players.p1.hand.length === 0, "007-e2 Lv1ではドローしない")
}

console.log("=== SD44-010 エッジドリーム（フラッシュ：戻し→4枚オープン→下へ） ===")
{
    // カード名：「ツルギ・タテワキ」/「白夜王ヤイバ」（SD44-CP01/CP02）は未実装のため、
    // 該当なしの経路（戻し＋オープン4枚をデッキの下へ）を見る。対話選択と順番選択も通す
    const s = game("sd44-010", true)
    const attacker = put(s, "p1", VANILLA, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    put(s, "p2", WHITE1, 1)
    s.players.p1.hand = ["SD44-010"]
    s.players.p1.deck = [WHITE1, VANILLA, WHITE1, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    attackFlash(s, "p1", attacker)
    ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "010 フラッシュ使用")
    drain(s)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.hand.length === 1, "010 相手スピリット1体を手札に戻す")
    assert(!onField(s, "p2", opp1) || s.players.p2.hand.length === 1, "010 戻した1体は場にいない")
    assert(s.players.p1.deck.length === 24, "010 オープンした4枚はデッキに戻る（配置なし）")
    assert(s.players.p1.trashCards.includes("SD44-010"), "010 使用後はトラッシュへ")
}

console.log("=== SD44-RV001 魔炎の剣使いシュマルド（e1 アタック時ドロー / 連鎖・白 / e2 戻り耐性） ===")
{
    const s = game("sd44-rv001-ok")
    const me = put(s, "p1", "SD44-RV001", 1)
    put(s, "p1", WHITE1, 1) // 白シンボル
    const opp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    ok(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }), "RV001 アタック")
    drain(s)
    assert(s.players.p1.hand.length === 1, "RV001-e1 アタック時1枚ドロー")
    assert(!onField(s, "p2", opp) && s.players.p2.hand.length === 1, "RV001-e1 の連鎖 白シンボルがあればBP6000以下を手札に戻す")
    // e2 働かない：白シンボルがなければ戻さない
    const s2 = game("sd44-rv001-ng")
    const me2 = put(s2, "p1", "SD44-RV001", 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }), "RV001 アタック（白なし）")
    drain(s2)
    assert(s2.players.p1.hand.length === 1, "RV001-e1 白が無くてもドローはする")
    assert(onField(s2, "p2", opp2), "RV001-e1 の連鎖 白シンボルがなければ戻さない")
    // e3：Lv2で系統「剣使」すべてが相手効果で手札/デッキに戻らない。Lv1では戻る
    const s3 = game("sd44-rv001-e3")
    const me3 = put(s3, "p1", "SD44-RV001", 3)
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(onField(s3, "p1", me3), "RV001-e2 Lv2では相手効果で手札に戻らない")
    const s4 = game("sd44-rv001-e3-ng")
    const me4 = put(s4, "p1", "SD44-RV001", 1)
    resolveAction(s4, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(!onField(s4, "p1", me4), "RV001-e2 Lv1では戻る")
}

console.log("=== SD44-RV003 輝きの聖剣シャイニング・ソード（e1 アクセル全破壊+ドロー / e2 合体中マジック代価） ===")
{
    const s = game("sd44-rv003-e1")
    const attacker = put(s, "p1", VANILLA, 1) // 赤シンボル
    put(s, "p1", GOD_NEXUS, 0) // 神シンボル
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", WHITE1, 1)
    const high = put(s, "p2", HIGH_BP, 1)
    s.players.p1.hand = ["SD44-RV003"]
    attackFlash(s, "p1", attacker)
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD44-RV003-e1" }), "RV003-e1 アクセル使用")
    drain(s)
    assert(reserveBefore - s.players.p1.reserve === 3, `RV003-e1 コスト5−赤1神1軽減=3支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(!onField(s, "p2", opp1) && !onField(s, "p2", opp2), "RV003-e1 BP6000以下すべてを破壊する")
    assert(onField(s, "p2", high), "RV003-e1 BP6000超は破壊しない")
    assert(s.players.p1.hand.length === 2, "RV003-e1 破壊した2体につき2枚ドロー")
    assert(s.players.p1.tegamoto.includes("SD44-RV003"), "RV003-e1 発揮後は手元に置く")
    // e2：合体中アタック時、相手はライフのコア1個をリザーブに置かなければマジックを使えない
    const s2 = game("sd44-rv003-e2")
    const host = put(s2, "p1", HIGH_BP, 1)
    attachBrave(s2, "p1", host, "SD44-RV003")
    s2.players.p2.hand = [FLASH_MAGIC]
    s2.players.p2.life = 2
    s2.players.p2.reserve = 5 // マジックはコスト4（場に赤シンボルなし）。代価でライフ1個がリザーブへ移る
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId }), "RV003-e2 合体アタック")
    const err = handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `RV003-e2 ライフのコアを置いてマジック使用できる (err=${err})`)
    assert(s2.players.p2.life === 1 && s2.players.p2.reserve === 2, "RV003-e2 相手のライフのコア1個がリザーブへ移り、支払いに使えた")
}

console.log("=== SD44-RV004 白夜の宝剣ミッドナイト・サン（e1 アクセル戻し / e2 重装甲 / e3 連鎖条件無視） ===")
{
    const s = game("sd44-rv004-e1")
    const attacker = put(s, "p1", WHITE1, 1) // 白シンボル
    put(s, "p1", GOD_NEXUS, 0)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["SD44-RV004"]
    attackFlash(s, "p1", attacker)
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD44-RV004-e1" }), "RV004-e1 アクセル使用")
    drain(s)
    assert(reserveBefore - s.players.p1.reserve === 2, `RV004-e1 コスト4−白1神1軽減=2支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(!onField(s, "p2", opp) && s.players.p2.hand.length === 1, "RV004-e1 相手スピリット1体を手札に戻す")
    assert(s.players.p1.tegamoto.includes("SD44-RV004"), "RV004-e1 発揮後は手元に置く")
    // e2：合体中【重装甲：赤/緑/黄/青】。赤の効果は受けず、白の効果は受ける
    const s2 = game("sd44-rv004-e2")
    const host = put(s2, "p1", HIGH_BP, 1)
    attachBrave(s2, "p1", host, "SD44-RV004")
    const redSource = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", redSource, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(onField(s2, "p1", host), "RV004-e2 相手の赤の効果を受けない")
    const whiteSource = put(s2, "p2", WHITE1, 1)
    resolveAction(s2, "p2", whiteSource, { type: "destroy", count: 1 }, undefined, ["white"], "spirit")
    assert(!onField(s2, "p1", host), "RV004-e2 相手の白の効果は受ける")
    // e3：合体中、緑シンボルが無くてもホストの【連鎖：条件《緑シンボル》】が発揮する
    const s3 = game("sd44-rv004-e3")
    const host3 = put(s3, "p1", RENSA_HOST, 3) // Lv2（連鎖はLv2・Lv3）
    attachBrave(s3, "p1", host3, "SD44-RV004")
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    ok(handleAction(s3, "p1", { type: "attack", instanceId: host3.instanceId }), "RV004-e3 合体アタック")
    drain(s3)
    assert(opp3.isRested, "RV004-e3 緑シンボルが無くても連鎖が発揮して疲労させる")
    const s4 = game("sd44-rv004-e3-ng")
    const host4 = put(s4, "p1", RENSA_HOST, 3)
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    ok(handleAction(s4, "p1", { type: "attack", instanceId: host4.instanceId }), "RV004-e3 合体なしアタック")
    drain(s4)
    assert(!opp4.isRested, "RV004-e3 合体していなければ緑シンボルなしで連鎖は発揮しない")
}

console.log("=== SD46-002 サンダー・Z・ギボン（e1 アクセル破壊 / e2 破壊耐性 / e3 白シンボル追加） ===")
{
    const s = game("sd46-002-e1")
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p1", WHITE1, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["SD46-002"]
    attackFlash(s, "p1", attacker)
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD46-002-e1" }), "002-e1 アクセル使用")
    drain(s)
    assert(reserveBefore - s.players.p1.reserve === 1, `002-e1 コスト3−赤1白1軽減=1支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(!onField(s, "p2", opp), "002-e1 BP5000以下を破壊する")
    assert(s.players.p1.tegamoto.includes("SD46-002"), "002-e1 発揮後は手元に置く")
    // e2：相手の効果で破壊されない（自分の効果では破壊できる）
    const s2 = game("sd46-002-e2")
    const me = put(s2, "p1", "SD46-002", 1)
    const oppSource = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSource, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(onField(s2, "p1", me), "002-e2 相手の効果で破壊されない")
    resolveAction(s2, "p1", me, { type: "destroy", count: 1, target: "self" })
    assert(!onField(s2, "p1", me), "002-e2 自分の効果では破壊できる")
    // e3：自分のメインステップだけ白シンボル1つ追加
    const s3 = game("sd46-002-e3")
    put(s3, "p1", "SD46-002", 1)
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["white"]) === 1, "002-e3 自分のメインステップに白シンボル1つ追加")
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["white"]) === 0, "002-e3 アタックステップでは追加されない")
    s3.phase = "main"
    s3.turnPlayer = "p2"
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["white"]) === 0, "002-e3 相手のメインステップでは追加されない")
}

console.log("=== SD46-003 サンダー・Z・グリズリー（e1 アクセル：ブレイヴ破壊+ドロー / e2 召喚時ネクサス+手元召喚） ===")
{
    // e1：スピリット状態のブレイヴも候補に入る（対話で候補を確認して選ぶ）
    const s = game("sd46-003-e1", true)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p1", WHITE1, 1)
    put(s, "p1", GOD_NEXUS, 0)
    const spiritBrave = put(s, "p2", BRAVE_CARD, 1)
    put(s, "p2", BRAVE_CARD, 1)
    s.players.p1.hand = ["SD46-003"]
    attackFlash(s, "p1", attacker)
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD46-003-e1" }), "003-e1 アクセル使用")
    assert(s.pendingChoice !== null, "003-e1 破壊対象の選択が出る")
    assert((s.pendingChoice?.candidates ?? []).includes(spiritBrave.instanceId), "003-e1 スピリット状態のブレイヴが候補に入る")
    assert(s.players.p1.hand.length === 0, "003-e1 対象を選ぶ時点でまだドローしていない")
    drain(s)
    assert(reserveBefore - s.players.p1.reserve === 1, `003-e1 コスト4−赤1白1神1軽減=1支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(s.players.p2.field.spirits.length === 1, "003-e1 相手のブレイヴ1つを破壊する")
    assert(s.players.p1.hand.length === 1, "003-e1 1枚ドローする")
    assert(s.players.p1.tegamoto.includes("SD46-003"), "003-e1 発揮後は手元に置く")
    // e2：手元から召喚されていたらネクサスとBP10000以上を同時に破壊。手札からならネクサスだけ
    const s2 = game("sd46-003-e2")
    const me = put(s2, "p1", "SD46-003", 1)
    me.summonedFrom = "tegamoto"
    const nexus = put(s2, "p2", "BS01-100", 0) // ルビーの太陽（通常ネクサス）
    const high = put(s2, "p2", HIGH_BP, 1)
    fireSummonTrigger(s2, "p1", me)
    drain(s2)
    assert(s2.players.p2.field.nexuses.length === 0, "003-e2 相手のネクサス1つを破壊する")
    assert(!onField(s2, "p2", high), "003-e2 手元から召喚されていたらBP10000以上も破壊する")
    assert(nexus !== undefined, "003-e2 前提")
    const s3 = game("sd46-003-e2-ng")
    const me3 = put(s3, "p1", "SD46-003", 1)
    me3.summonedFrom = "hand"
    put(s3, "p2", "BS01-100", 0)
    const high3 = put(s3, "p2", HIGH_BP, 1)
    fireSummonTrigger(s3, "p1", me3)
    drain(s3)
    assert(s3.players.p2.field.nexuses.length === 0, "003-e2 手札からでもネクサスは破壊する")
    assert(onField(s3, "p2", high3), "003-e2 手元からでなければBP10000以上は破壊しない")
}

console.log("=== SD46-004 サンダー・Z・ヒポグリフ（e1 アクセルBP合計破壊 / e2 アタック時破壊+ドロー） ===")
{
    const s = game("sd46-004-e1")
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p1", VANILLA, 1)
    put(s, "p1", WHITE1, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const high = put(s, "p2", HIGH_BP, 1)
    s.players.p1.hand = ["SD46-004"]
    attackFlash(s, "p1", attacker)
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD46-004-e1" }), "004-e1 アクセル使用")
    drain(s)
    assert(reserveBefore - s.players.p1.reserve === 2, `004-e1 コスト5−赤2白1軽減=2支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(s.players.p2.field.spirits.length === 1 && onField(s, "p2", high), "004-e1 BP合計8000まで破壊し、BP10000は残る")
    assert(s.players.p1.tegamoto.includes("SD46-004"), "004-e1 発揮後は手元に置く")
    // e2：アタック時BP5000以下を破壊して1枚ドロー
    const s2 = game("sd46-004-e2")
    const me = put(s2, "p1", "SD46-004", 1)
    const opp = put(s2, "p2", VANILLA, 1)
    const high2 = put(s2, "p2", HIGH_BP, 1)
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId }), "004-e2 アタック")
    drain(s2)
    assert(!onField(s2, "p2", opp) && onField(s2, "p2", high2), "004-e2 BP5000以下だけ破壊する")
    assert(s2.players.p1.hand.length === 1, "004-e2 1枚ドローする")
}

console.log("=== SD46-006 鋼鉄雷機士リコスピロス（e1 アクセル：デッキの下へ / e2 召喚時コア / e3 破壊時手札へ） ===")
{
    const s = game("sd46-006-e1")
    const attacker = put(s, "p1", WHITE1, 1)
    put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [WHITE1, WHITE1, WHITE1]
    s.players.p1.hand = ["SD46-006"]
    attackFlash(s, "p1", attacker)
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD46-006-e1" }), "006-e1 アクセル使用")
    drain(s)
    assert(reserveBefore - s.players.p1.reserve === 4, `006-e1 コスト6−白1赤1軽減=4支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(!onField(s, "p2", opp), "006-e1 相手スピリット1体をデッキの下に戻す")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "006-e1 戻したカードがデッキの一番下にある")
    assert(s.players.p1.tegamoto.includes("SD46-006"), "006-e1 発揮後は手元に置く")
    // e2：相手の手札6枚でコア2個、2枚では0個
    const s2 = game("sd46-006-e2")
    const me = put(s2, "p1", "SD46-006", 1)
    s2.players.p2.hand = Array.from({ length: 6 }, () => VANILLA)
    fireSummonTrigger(s2, "p1", me)
    assert(me.cores === 3, `006-e2 相手の手札6枚でボイドからコア2個 (コア=${me.cores})`)
    const s3 = game("sd46-006-e2-ng")
    const me3 = put(s3, "p1", "SD46-006", 1)
    s3.players.p2.hand = [VANILLA, VANILLA]
    fireSummonTrigger(s3, "p1", me3)
    assert(me3.cores === 1, "006-e2 相手の手札2枚ではコアを置かない")
    // e3：Lv2で相手による破壊時に手札へ戻せる。Lv1では戻らない
    const s4 = game("sd46-006-e3", true)
    const me4 = put(s4, "p1", "SD46-006", 3)
    destroySpirit(s4, "p1", me4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    drain(s4)
    assert(s4.players.p1.hand.includes("SD46-006"), "006-e3 Lv2で相手による破壊時に手札に戻せる")
    const s5 = game("sd46-006-e3-ng", true)
    const me5 = put(s5, "p1", "SD46-006", 1)
    destroySpirit(s5, "p1", me5.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    drain(s5)
    assert(!s5.players.p1.hand.includes("SD46-006") && s5.players.p1.trashCards.includes("SD46-006"), "006-e3 Lv1では手札に戻らずトラッシュへ")
}

console.log("=== SD46-007 鋼鉄雷機士ティグリゴレウス（e1 アクセル：メインでドロー / e2 耐性 / e3・e4 相手アタックステップ） ===")
{
    const s = game("sd46-007-e1")
    put(s, "p1", WHITE1, 1)
    put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["SD46-007"]
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD46-007-e1" }), "007-e1 メインでアクセル使用")
    drain(s)
    assert(reserveBefore - s.players.p1.reserve === 1, `007-e1 コスト3−白1赤1軽減=1支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(s.players.p1.hand.length === 1, "007-e1 1枚ドローする")
    assert(s.players.p1.tegamoto.includes("SD46-007"), "007-e1 発揮後は手元に置く")
    // e2：相手のスピリット/ネクサスの効果を受けない。マジックの効果は受ける
    const s2 = game("sd46-007-e2")
    const me = put(s2, "p1", "SD46-007", 1)
    const oppSpirit = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSpirit, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(onField(s2, "p1", me), "007-e2 相手のスピリットの効果を受けない")
    const oppNexus = put(s2, "p2", GOD_NEXUS, 0)
    resolveAction(s2, "p2", oppNexus, { type: "destroy", count: 1 }, undefined, ["red"], "nexus")
    assert(onField(s2, "p1", me), "007-e2 相手のネクサスの効果を受けない")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(!onField(s2, "p1", me), "007-e2 相手のマジックの効果は受ける")
    // e3・e4：Lv2相手のアタックステップでBP+3000・疲労状態でブロックできる
    const s3 = game("sd46-007-e34")
    const me3 = put(s3, "p1", "SD46-007", 2)
    me3.isRested = true
    const baseBp = effectiveBp(s3, "p1", me3)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(effectiveBp(s3, "p1", me3) === baseBp + 3000, `007-e3 相手のアタックステップでBP+3000 (${baseBp}→${effectiveBp(s3, "p1", me3)})`)
    const attacker = put(s3, "p2", VANILLA, 1)
    ok(handleAction(s3, "p2", { type: "attack", instanceId: attacker.instanceId }), "007-e4 相手アタック")
    ok(declareBlock(s3, "p1", me3.instanceId), "007-e4 疲労状態でブロックできる")
}

console.log("=== SD47-001 天空勇士ノースリー（e1 神速 / e2 召喚時コア＋封印中戻し） ===")
{
    // e1+e2：相手のアタックステップのフラッシュで神速召喚し、召喚時にコア1個。封印中は疲労した相手も戻す
    const s = game("sd47-001-ok", true)
    s.players.p1.soulCore = { zone: "life" }
    const attacker = put(s, "p2", HIGH_BP, 1)
    const rested = put(s, "p2", VANILLA, 1)
    rested.isRested = true
    s.players.p1.hand = ["SD47-001"]
    s.turnPlayer = "p2"
    s.phase = "attack"
    ok(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }), "001 相手アタック")
    const reserveBefore = s.players.p1.reserve
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } }), "001-e1 フラッシュで神速召喚できる")
    // アタッカーも疲労状態で候補に入るので、戻す対象は疲労していた方を明示して選ぶ
    if (s.pendingChoice?.kind === "target") ok(handleAction(s, "p1", { type: "resolveChoice", instanceId: rested.instanceId }), "001-e2 戻す対象を選ぶ")
    drain(s)
    const me = s.players.p1.field.spirits.find((sp) => sp.cardId === "SD47-001")
    assert(me !== undefined, "001-e1 場に出た")
    assert(me!.cores === 2, `001-e2 召喚時にボイドからコア1個 (コア=${me!.cores})`)
    assert(reserveBefore - s.players.p1.reserve === 4, `001-e1 コスト3＋維持1をリザーブから支払う (差=${reserveBefore - s.players.p1.reserve})`)
    assert(!onField(s, "p2", rested) && s.players.p2.hand.length === 1, "001-e2 封印中は疲労状態の相手スピリットを手札に戻す")
    // e2 働かない：封印中でなければ疲労した相手は戻さない（コアは置く）
    const s2 = game("sd47-001-ng")
    s2.players.p1.hand = ["SD47-001"]
    const rested2 = put(s2, "p2", VANILLA, 1)
    rested2.isRested = true
    ok(handleAction(s2, "p1", { type: "summon", handIndex: 0 }), "001 通常召喚")
    drain(s2)
    const me2 = s2.players.p1.field.spirits.find((sp) => sp.cardId === "SD47-001")
    assert(me2 !== undefined && me2.cores === 2, "001-e2 封印中でなくてもコア1個は置く")
    assert(onField(s2, "p2", rested2), "001-e2 封印中でなければ疲労した相手を戻さない")
}

console.log("すべてのチェックに合格しました 🎉（part2012）")
