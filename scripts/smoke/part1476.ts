// smoke パート1475（BS34 u11：異牙忍頭首トウドウ・N5 opponentSoulCoreTrashed・他5枚）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { boardResistanceAgainst } from "../../shared/rules"
import type { GameState, PlayerId } from "./helpers"

const TODO = "BS34-X03" // 異牙忍頭首トウドウ（緑・コスト7・忍風/剣獣）
const ASHIGARU = "BS34-030" // アシガルアーチャー（白・コスト1・バニラ）
const GENTA = "BS34-031" // 源氏八騎 源太（白・コスト2）
const ZUIUN = "BS34-034" // 機巧武者ズイウン（白・コスト4・【超装甲：紫/緑/青】・【起導：白】）
const SHIOMANEKI = "BS34-035" // 機巧忍者シオマネキ（白・コスト4・【超装甲：赤/紫】・緑スピリットへ【超装甲：赤/紫】付与）
const ICHIYA = "BS34-037" // 機巧将イチヤ・ジョー（白・コスト6・相手エンドステップバウンス・ブロック時BP+10000）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_VANILLA = "BS01-056" // ビートビートル（緑・コスト1・バニラ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・コスト4・マジック）
const WHITE_SBURST = "BS33-CP01" // 白・Sバースト
const NEGATE_NEXUS = "BS02-083" // 千年雪の尖塔（Lv2：アタックステップでマジックを無効にする）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TODO).name === "異牙忍頭首トウドウ" && getCard(TODO).type === "spirit", "BS34-X03は異牙忍頭首トウドウ")
    assert(getCard(ASHIGARU).name === "アシガルアーチャー" && getCard(ASHIGARU).effects.length === 0, "BS34-030はバニラ")
    assert(getCard(GENTA).name === "源氏八騎 源太", "BS34-031は源氏八騎 源太")
    assert(getCard(ZUIUN).name === "機巧武者ズイウン", "BS34-034は機巧武者ズイウン")
    assert(getCard(SHIOMANEKI).name === "機巧忍者シオマネキ", "BS34-035は機巧忍者シオマネキ")
    assert(getCard(ICHIYA).name === "機巧将イチヤ・ジョー", "BS34-037は機巧将イチヤ・ジョー")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "BS01-117はダブルドロー")
    assert(getCard(WHITE_SBURST).colors.includes("white"), "BS33-CP01は白のSバースト")
    assert(getCard(NEGATE_NEXUS).type === "nexus", "BS02-083はネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function soulZone(s: GameState, pid: PlayerId): string | undefined {
    return s.players[pid].soulCore?.zone
}

console.log("=== 1. N5 動く場面1: 相手がソウルコアをコストにマジックを使用 → 効果発揮後に異牙忍頭首トウドウを召喚 ===")
{
    const s = game("n5-magic-pay")
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.hand = [TODO]
    s.players.p2.hand = [DOUBLE_DRAW]
    s.players.p2.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `マジック使用が成功すること: ${err}`)
    assert(soulZone(s, "p2") === "trash", "p2のソウルコアがトラッシュに置かれること")
    assert(s.players.p1.hand.length === 0, "p1の手札から異牙忍頭首トウドウが消費されること")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "p1のフィールドに異牙忍頭首トウドウが召喚されること")
}

console.log("=== 2. N5 動く場面2: 相手がソウルコアでマジック使用し、無効にされた場合でも召喚できる ===")
{
    const s = game("n5-magic-negate", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TODO]
    s.players.p2.hand = [DOUBLE_DRAW]
    s.players.p2.soulCore = { zone: "reserve" }
    const nexus = createInstance(NEGATE_NEXUS, s.turn, 4) // Lv2
    s.players.p1.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)

    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `フラッシュマジック使用が成功すること: ${err}`)
    assert(s.pendingChoice !== null && s.pendingChoice.magicNegate !== undefined, "マジック無効化の確認待ちになること")
    assert(soulZone(s, "p2") === "trash", "支払いの時点でp2のソウルコアがトラッシュに置かれていること")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "無効化の処理が終わる前はトウドウがまだ召喚されていないこと")

    // 無効化を「無効にする」
    const r1 = handleAction(s, "p1", { type: "resolveChoice", option: "無効にする" })
    assert(r1 === null, `無効化選択が成功すること: ${r1}`)
    // トウドウの任意召喚確認・置くコア数の選択が出たら解決する
    while (s.pendingChoice) {
        const opt = s.pendingChoice.options?.[0]
        const r2 = handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
        assert(r2 === null, `トウドウ召喚選択が成功すること: ${r2}`)
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "マジックが無効にされた後でも異牙忍頭首トウドウが召喚されること")
}

console.log("=== 3. N5 動く場面3: 相手が【起導】でソウルコアをトラッシュに置く → バースト解決後に召喚 ===")
{
    const s = game("n5-kido")
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.hand = [TODO]
    const zuiun = put(s, "p2", ZUIUN, 3) // Lv2 (コア3)
    s.players.p2.soulCore = { zone: "instance", instanceId: zuiun.instanceId }
    placeBurst(s, "p2", WHITE_SBURST)

    const err = handleAction(s, "p2", { type: "attack", instanceId: zuiun.instanceId })
    assert(err === null, `ズイウンのアタックが成功すること: ${err}`)
    assert(soulZone(s, "p2") === "trash", "【起導】のコストでp2のソウルコアがトラッシュに置かれること")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === WHITE_SBURST), "【起導】でSバーストが召喚されること")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "【起導】のバースト解決後に異牙忍頭首トウドウが召喚されること")
}

console.log("=== 4. N5 動かない場面1: 自分のソウルコアが自分のトラッシュに置かれても召喚できない ===")
{
    const s = game("n5-own-soul-core")
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [DOUBLE_DRAW, TODO]
    s.players.p1.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `自分のマジック使用が成功すること: ${err}`)
    assert(soulZone(s, "p1") === "trash", "自分のソウルコアがトラッシュに置かれること")
    assert(s.players.p1.hand.includes(TODO), "自分のソウルコアでは異牙忍頭首トウドウは召喚されないこと")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "フィールドに出ていないこと")
}

console.log("=== 5. N5 動かない場面2: 相手のソウルコアがリザーブに置かれても召喚できない ===")
{
    const s = game("n5-opp-reserve")
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.hand = [TODO]
    const sp = put(s, "p2", VANILLA, 2)
    s.players.p2.soulCore = { zone: "instance", instanceId: sp.instanceId }
    const err = handleAction(s, "p2", { type: "moveCore", instanceId: sp.instanceId, direction: "remove", soulCore: true })
    assert(err === null, `コア移動が成功すること: ${err}`)
    assert(s.players.p1.hand.includes(TODO), "リザーブへの移動では異牙忍頭首トウドウは召喚されないこと")
    assert(!s.players.p1.field.spirits.some((sp2) => sp2.cardId === TODO), "フィールドに出ていないこと")
}

console.log("=== 6. BS34-X03-2: 剣獣1体につき疲労＋次の相手リフレッシュで回復不可 ===")
{
    const s = game("x03-2")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const todo = put(s, "p1", TODO, 3) // Lv2
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "attack", instanceId: todo.instanceId })
    assert(err === null, `トウドウのアタックが成功すること: ${err}`)
    assert(opp1.isRested && !opp2.isRested, "剣獣1体分、相手スピリット1体だけが疲労すること")
    endTurn(s)
    assert(opp1.isRested, "次の相手リフレッシュステップで回復できないこと")
}

console.log("=== 7. BS34-031 源氏八騎 源太 / BS34-035 機巧忍者シオマネキ / BS34-037 機巧将イチヤ・ジョー ===")
{
    const s = game("other-cards")
    const genta = put(s, "p1", GENTA, 1)
    assert(effectiveBp(s, "p1", genta) === 1000 + 3000, "源太1体でBP+3000 (4000)")
    put(s, "p1", GENTA, 1)
    assert(effectiveBp(s, "p1", genta) === 1000 + 6000, "源太2体でBP+6000 (7000)")

    const shiomaneki = put(s, "p1", SHIOMANEKI, 2) // Lv2
    const greenSp = put(s, "p1", TODO, 1)
    assert(boardResistanceAgainst(s, "p1", shiomaneki, { op: "other", scope: "targeted", actorPid: "p2", sourceColors: ["red"], sourceType: "spirit" }) !== null && boardResistanceAgainst(s, "p1", shiomaneki, { op: "other", scope: "targeted", actorPid: "p2", sourceColors: ["green"], sourceType: "spirit" }) === null, "シオマネキは【超装甲：赤/紫】")
    assert(boardResistanceAgainst(s, "p1", greenSp, { op: "other", scope: "targeted", actorPid: "p2", sourceColors: ["red"], sourceType: "spirit" }) !== null && boardResistanceAgainst(s, "p1", greenSp, { op: "other", scope: "targeted", actorPid: "p2", sourceColors: ["purple"], sourceType: "ultimate" }) !== null, "Lv2シオマネキで自分の緑スピリットに【超装甲：赤/紫】付与")

    const ichiya = put(s, "p2", ICHIYA, 2) // Lv2 (BP10000)
    s.players.p2.soulCore = { zone: "instance", instanceId: ichiya.instanceId }
    ichiya.soulCoreOn = true
    const attacker = put(s, "p1", VANILLA, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    declareBlock(s, "p2", ichiya.instanceId)
    assert(effectiveBp(s, "p2", ichiya) === 10000 + 10000, "イチヤ・ジョーLv2ブロック時はBP+10000 (20000)")

    // 相手エンドステップ：ライフが減っていなければソウルコアありで2体手札に戻す
    s.battle = null
    put(s, "p1", VANILLA, 1)
    const beforeReturn = s.players.p1.field.spirits.length
    endTurn(s)
    assert(s.players.p1.field.spirits.length === beforeReturn - 2, "相手エンドステップでライフが減っていなければ2体手札に戻る")
}

console.log("=== 8. N5 動く場面4: 支払いでソウルコアを置いたあと then で対象を選ぶ効果（選択待ちをはさむ）でも召喚できる ===")
{
    const s = game("n5-pay-then-choice", true)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p2.hand = [TODO]
    s.players.p1.soulCore = { zone: "reserve" }
    const opp1 = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)

    resolveAction(s, "p1", null, {
        type: "pay",
        confirmed: true,
        cost: { type: "moveSoulCore", from: "reserve", to: "trash" },
        then: { type: "destroy", count: 1 },
    })
    assert(soulZone(s, "p1") === "trash", "支払いでp1のソウルコアがトラッシュに置かれること")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "then の破壊対象選択待ちになること")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === TODO), "効果が終わる前はトウドウがまだ召喚されないこと")

    const err = handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(err === null, `破壊対象の選択が成功すること: ${err}`)
    while (s.pendingChoice) {
        const opt = s.pendingChoice.options?.[0]
        const r = handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
        assert(r === null, `トウドウ召喚選択が成功すること: ${r}`)
    }
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TODO), "選択待ちをはさんだ効果の後にp2のトウドウが召喚されること")
}

console.log("=== 9. N5 動く場面5: お互いのソウルコアが同じ効果でトラッシュに置かれたら、お互いの手札のトウドウを召喚できる ===")
{
    const s = game("n5-both-trashed", true)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [TODO]
    s.players.p2.hand = [TODO]
    const sp1 = put(s, "p1", VANILLA, 1)
    const sp2 = put(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: sp1.instanceId }
    sp1.soulCoreOn = true
    s.players.p2.soulCore = { zone: "instance", instanceId: sp2.instanceId }
    sp2.soulCoreOn = true

    resolveAction(s, "p1", null, {
        type: "removeCores", from: ["spirit"],
        side: "both",
        count: 1,
        to: "trash",
    })
    assert(soulZone(s, "p1") === "trash" && soulZone(s, "p2") === "trash", "お互いのソウルコアがトラッシュに置かれること")
    while (s.pendingChoice) {
        const opt = s.pendingChoice.options?.[0]
        const r = handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
        assert(r === null, `順番・召喚選択が成功すること: ${r}`)
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TODO), "p1の手札のトウドウが召喚されること")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TODO), "p2の手札のトウドウが召喚されること")
}

console.log("すべてのチェックに合格しました 🎉（part1476）")
