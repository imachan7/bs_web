// smoke パート1928（BS42 u12：《煌臨》の仕組みに足す5枚：BS42-025・BS42-X01・BS42-X03・SD41-007・BS42-RV002）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameAction, GameState } from "../../server/src/type"
import { kourinCheck } from "../../shared/rules/kourin"
import { ownCardsOnlyColor } from "../../shared/rules/symbols"
import { refreshBlockedByRule } from "../../shared/rules/cantRefresh"
import { coreProtectionLeaveFloor } from "../../shared/rules/coreGate"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { destroySpirit } from "../../server/src/logic/removal"
import { attachBrave } from "../../server/src/logic/brave"

const C025 = "BS42-025" // 虚神将テロスドラゴン（神将・死竜、コスト6）
const CX01 = "BS42-X01" // 煌星龍王メビウスドラゴン（星竜、コスト7）
const CX03 = "BS42-X03" // 闇輝石六将 百刀武神ゴクマザン（誕晶神・殻人、緑、コスト7）
const SD07 = "SD41-007" // 魔界皇龍ダークヴルム・レガリア（星竜・呪鬼、紫、コスト6）
const RV02 = "BS42-RV002" // 龍星皇メテオヴルム（星竜・勇傑、赤、コスト7）

const KYOSHIN = "BS41-RV002" // 激神皇カタストロフドラゴン（虚神、赤、コスト10、《煌臨：コスト6以上＆Lv3》）
const SHINJU = "BS42-072" // 甲殻銃クワガシマ（神銃、緑、コスト4、合体条件コスト4以上、【装填】）
const RED3 = "BS01-010" // チャクラムバット（赤・コスト3）
const RED5 = "BS01-016" // ライトニング・ドラグーン（赤・コスト5）
const GREEN3 = "BS01-058" // マッハジー（緑・コスト3）
const GREEN4 = "BS01-065" // スタッグビートル（緑・コスト4）
const CYCLONE = "BS03-120" // フレイムサイクロン（赤マジック：BP5000以下を1体破壊）
const SUMMON_CORE_NEXUS = "BS32-065" // お互いのアタックステップに自分のスピリットが召喚されたときボイドからコア1個をリザーブに置くネクサス

function makeBase(id: string): GameState {
    const s = createGame(id, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.combinedBraves = []
    s.players.p1.hand = []
    s.players.p1.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p1.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p2.hand = []
    s.players.p2.reserve = 10
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function drainChoices(s: GameState, prefer?: (prompt: string, options?: string[]) => string | undefined): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "card") {
            assert(handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices![0]! } as GameAction) === null, `card 選択: ${c.prompt}`)
        } else if (c.kind === "target") {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! } as GameAction) === null, `target 選択: ${c.prompt}`)
        } else {
            const picked = prefer?.(c.prompt, c.options) ?? c.options![0]!
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: picked } as GameAction) === null, `option 選択: ${c.prompt}`)
        }
    }
}

console.log("=== 1. BS42-025 虚神将テロスドラゴン ===")
{
    // e1: アタック時、虚神/神将スピリット1体につき相手スピリットのコア1個をリザーブへ
    const s = makeBase("1928-025-e1")
    const a1 = createInstance(C025, 3, 1) // 神将
    const a2 = createInstance(KYOSHIN, 3, 1) // 虚神
    const opp = createInstance(RED5, 3, 4)
    s.players.p1.field.spirits = [a1, a2]
    s.players.p2.field.spirits = [opp]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: a1.instanceId } as GameAction) === null, "025-e1: アタック宣言")
    assert(opp.cores === 2, `025-e1: 虚神+神将2体で相手コアが2個減る（実際 ${opp.cores}）`)
}
{
    // e2 正例（対話モード）：Lv2 の 025 がいるとき、別体の Lv1 神将が相手によって破壊→手札の虚神（本来Lv3条件）を条件無視で重ね同じ状態で残る
    const s = makeBase("1928-025-e2-ok")
    s.interactiveTargets = true
    const lv2Host = createInstance(C025, 3, 3) // Lv2
    const victim = createInstance(C025, 3, 1) // Lv1（疲労状態にして同じ状態維持も確認）
    victim.isRested = true
    s.players.p1.field.spirits = [lv2Host, victim]
    s.players.p1.hand = [KYOSHIN]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.pendingChoice !== null, "025-e2: 対話モードで復活・重ねる選択が出る")
    drainChoices(s, (_p, opts) => opts?.find((o) => o.includes("残る") || o.includes("煌臨") || o.includes("使う") || o.includes("発動")) ?? opts?.[0])
    const survived = s.players.p1.field.spirits.find((x) => x.instanceId === victim.instanceId)
    assert(survived !== undefined && survived.cardId === KYOSHIN, `025-e2: 虚神が重なり場に残る（実際 ${survived?.cardId}）`)
    assert(survived?.isRested === true, "025-e2: 疲労状態のまま同じ状態で残る")
    assert(survived?.kourinOrigins?.[0] === C025, "025-e2: 元の神将が煌臨元カードになる")
    assert((s.players.p1.soulCore as { zone: string } | undefined)?.zone === "trash", "025-e2: 印刷どおり[ソウルコア]がトラッシュへ置かれる")
}
{
    // e2 負例：非「神将」／自分の効果破壊／虚神が手札に無い／ソウルコアがトラッシュ
    // (a) 非「神将」
    const s1 = makeBase("1928-025-neg-non-shinshou")
    const lv2Host = createInstance(C025, 3, 3)
    const nonShin = createInstance(RED3, 3, 1)
    s1.players.p1.field.spirits = [lv2Host, nonShin]
    s1.players.p1.hand = [KYOSHIN]
    refreshLevelAsOverrides(s1)
    destroySpirit(s1, "p1", nonShin.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === nonShin.instanceId), "025-e2 負例: 非神将は残らない")

    // (b) 自分の効果による破壊
    const s2 = makeBase("1928-025-neg-own")
    const h2 = createInstance(C025, 3, 3)
    const v2 = createInstance(C025, 3, 1)
    s2.players.p1.field.spirits = [h2, v2]
    s2.players.p1.hand = [KYOSHIN]
    refreshLevelAsOverrides(s2)
    destroySpirit(s2, "p1", v2.instanceId, "destroy", { sourcePid: "p1" })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === v2.instanceId), "025-e2 負例: 自分の効果破壊では発揮しない")

    // (c) 手札に虚神なし（非虚神の煌臨カードのみ）
    const s3 = makeBase("1928-025-neg-no-kyoshin")
    const h3 = createInstance(C025, 3, 3)
    const v3 = createInstance(C025, 3, 1)
    s3.players.p1.field.spirits = [h3, v3]
    s3.players.p1.hand = [RV02]
    refreshLevelAsOverrides(s3)
    destroySpirit(s3, "p1", v3.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === v3.instanceId), "025-e2 負例: 虚神以外は重ねられない")

    // (d) ソウルコアがトラッシュ
    const s4 = makeBase("1928-025-neg-no-soul")
    const h4 = createInstance(C025, 3, 3)
    const v4 = createInstance(C025, 3, 1)
    s4.players.p1.field.spirits = [h4, v4]
    s4.players.p1.hand = [KYOSHIN]
    s4.players.p1.soulCore = { zone: "trash" }
    refreshLevelAsOverrides(s4)
    destroySpirit(s4, "p1", v4.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === v4.instanceId), "025-e2 負例: ソウルコアがトラッシュだと発揮しない")
}

console.log("=== 2. BS42-X01 煌星龍王メビウスドラゴン ===")
{
    // e1 + e2 + e3（手札から重ねて煌臨元を無償召喚、しかも『煌臨時』の前に召喚される）
    const s = makeBase("1928-x01-hand")
    s.interactiveTargets = true
    const x01 = createInstance(CX01, 3, 3) // Lv2
    const oppSmall = createInstance(RED3, 3, 1) // BP<=15000, コア1個
    const oppOther = createInstance(RED5, 3, 1) // コア1個（SD41-007 の煌臨時で破壊される）
    s.players.p1.field.spirits = [x01]
    s.players.p1.hand = [SD07] // 星竜＆《煌臨：赤/紫＆コスト3以上》＆煌臨時コア1破壊+ドロー
    s.players.p1.soulCore = { zone: "reserve" } // soul:"keep" なのでリザーブから動かずに重ねられる
    s.players.p2.field.spirits = [oppSmall, oppOther]
    const handBefore = s.players.p1.hand.length
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId } as GameAction) === null, "X01: Lv2アタック")
    let sawOriginSummonBeforeOnKourin = false
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.prompt.includes("この煌臨元カードをコストを支払わずに召喚しますか")) {
            // この時点で SD41-007 の『煌臨時』はまだ解決されていない（oppOther がまだ残っている）
            assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppOther.instanceId), "X01-e3: 『煌臨時』の前に無償召喚の確認が来る")
            sawOriginSummonBeforeOnKourin = true
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: "召喚する" } as GameAction) === null, "X01-e3: 召喚する")
        } else if (c.kind === "card") {
            assert(handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices![0]! } as GameAction) === null, "X01: カード選択")
        } else if (c.kind === "target") {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! } as GameAction) === null, "X01: 対象選択")
        } else {
            const opt = c.options!.find((o) => o.includes("発動") || o.includes("煌臨する") || o.includes("1.") || o.includes("自動")) ?? c.options![0]!
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: opt } as GameAction) === null, `X01: ${c.prompt}`)
        }
    }
    assert(sawOriginSummonBeforeOnKourin, "X01-e3: 煌臨元無償召喚の確認を通った")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SD07), "X01-e2: SD41-007 が重なった")
    assert(s.players.p1.soulCore?.zone === "reserve", "X01-e2: ソウルコアをトラッシュに置かずに重ねた")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CX01), "X01-e3: 煌臨元だった X01 が場へ召喚された")
    assert(s.players.p2.field.spirits.length === 0, "X01-e1 + SD41-007-e3: 相手スピリット2体が破壊された")
    assert(s.players.p1.hand.length >= handBefore, "X01-e1 + SD41-007-e3: ドローも解決した")
}
{
    // e2（手元から重ねる）＋ e3 を断る
    const s = makeBase("1928-x01-tegamoto-decline")
    s.interactiveTargets = true
    const x01 = createInstance(CX01, 3, 3) // Lv2
    s.players.p1.field.spirits = [x01]
    s.players.p1.tegamoto = [RV02]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId } as GameAction) === null, "X01 手元: アタック")
    drainChoices(s, (prompt, opts) => {
        if (prompt.includes("この煌臨元カードをコストを支払わずに召喚しますか")) return "召喚しない"
        return opts?.find((o) => o.includes("手元") || o.includes("発動")) ?? opts?.[0]
    })
    const stacked = s.players.p1.field.spirits.find((x) => x.instanceId === x01.instanceId)
    assert(stacked?.cardId === RV02, "X01-e2: 手元から星竜を重ねた")
    assert(stacked?.kourinOrigins?.[0] === CX01, "X01-e3: 断れば煌臨元のまま残る")
    assert(s.players.p1.tegamoto.length === 0, "X01-e2: 手元から消費された")
}
{
    // 通常のフラッシュ《煌臨》でもアタック中 Lv2 X01 は無償召喚できる
    const s = makeBase("1928-x01-flash")
    const x01 = createInstance(CX01, 3, 3) // Lv2
    s.players.p1.field.spirits = [x01]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId } as GameAction) === null, "X01 フラッシュ: アタック")
    assert(handleAction(s, "p2", { type: "pass" } as GameAction) === null, "X01 フラッシュ: 相手パスで自分フラッシュ")
    s.players.p1.hand = [RV02]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: x01.instanceId } as GameAction) === null, "X01 フラッシュ: 通常煌臨")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV02), "X01 フラッシュ: RV02 が重なった")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CX01), "X01 フラッシュ: 通常煌臨でも X01 が無償召喚された")
}
{
    // Lv1 では e2 も e3 も発揮しない
    const s = makeBase("1928-x01-lv1")
    const x01 = createInstance(CX01, 3, 1) // Lv1
    s.players.p1.field.spirits = [x01]
    s.players.p1.hand = [RV02]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId } as GameAction) === null, "X01 Lv1: アタック")
    assert(x01.cardId === CX01, "X01 Lv1: e2 は発揮しない")
    assert(handleAction(s, "p2", { type: "pass" } as GameAction) === null, "X01 Lv1: 相手パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: x01.instanceId } as GameAction) === null, "X01 Lv1: 通常煌臨")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === CX01), "X01 Lv1: e3 は発揮せず X01 は召喚されない")
    assert(x01.kourinOrigins?.[0] === CX01, "X01 Lv1: X01 は煌臨元のまま")
}
{
    // Q6793 後半：X01 を召喚したときの「召喚されたとき」と『煌臨時』は同じ列でターンプレイヤーが順番を選ぶ（どちらを先にしても両方出る）
    const nexusName = getCard(SUMMON_CORE_NEXUS).name
    const sd07Name = getCard(SD07).name
    for (const firstPick of ["kourin", "summon"] as const) {
        const s = makeBase(`1928-x01-q6793-order-${firstPick}`)
        s.interactiveTargets = true
        const x01 = createInstance(CX01, 3, 3) // Lv2
        const nexus = createInstance(SUMMON_CORE_NEXUS, 3, 0)
        const opp1 = createInstance(RED3, 3, 1) // コア1個（SD07『煌臨時』の破壊対象）
        s.players.p1.field.spirits = [x01]
        s.players.p1.field.nexuses = [nexus]
        s.players.p2.field.spirits = [opp1]
        s.players.p1.hand = [SD07]
        s.players.p1.reserve = 4
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
        s.battle = { attackerInstanceId: x01.instanceId, blockerInstanceId: null, directed: false }
        refreshLevelAsOverrides(s)

        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: x01.instanceId } as GameAction) === null, `Q6793(${firstPick}): フラッシュ煌臨`)
        assert(s.pendingChoice?.options?.includes("召喚する") === true, `Q6793(${firstPick}): 召喚確認が先に来る`)
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" } as GameAction) === null, `Q6793(${firstPick}): 召喚する`)
        assert(s.pendingChoice?.prompt.includes("置くコアの数") === true, `Q6793(${firstPick}): コア数選択`)
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" } as GameAction) === null, `Q6793(${firstPick}): 1個置く`)

        // ここで『煌臨時』(SD07) と「召喚されたとき」(BS32-065) の解決順選択がターンプレイヤー(p1)に来る
        assert(s.pendingChoice?.pid === "p1", `Q6793(${firstPick}): ターンプレイヤー(p1)が解決順を選ぶ`)
        const opts = s.pendingChoice?.options ?? []
        const kourinOpt = opts.find((o) => o.includes(sd07Name))
        const summonOpt = opts.find((o) => o.includes(nexusName))
        assert(kourinOpt !== undefined && summonOpt !== undefined, `Q6793(${firstPick}): 煌臨時と召喚されたときの両方が同じ列に並ぶ（options=${JSON.stringify(opts)}）`)

        const reserveBeforeOrder = s.players.p1.reserve // 4 - 1(召喚維持コア) = 3（ソウルコアはトラッシュへ）
        const pick = firstPick === "kourin" ? kourinOpt! : summonOpt!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: pick } as GameAction) === null, `Q6793(${firstPick}): 先に選んだ方を解決`)
        assert(s.pendingChoice === null, `Q6793(${firstPick}): 残りも連続解決して完了`)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), `Q6793(${firstPick}): SD07『煌臨時』で相手スピリット破壊`)
        assert(s.players.p1.hand.length === 1, `Q6793(${firstPick}): SD07『煌臨時』で1枚ドロー`)
        assert(s.players.p1.reserve === reserveBeforeOrder + 1, `Q6793(${firstPick}): BS32-065 のコア増加も解決（${reserveBeforeOrder}→${s.players.p1.reserve}）`)
    }

    // 相手のターンに同じことをしたら、相手(p2)が順番を選ぶ
    {
        const s = makeBase("1928-x01-q6793-opp-turn")
        s.interactiveTargets = true
        s.turnPlayer = "p2" // 相手のターン
        const x01 = createInstance(CX01, 3, 3)
        const nexus = createInstance(SUMMON_CORE_NEXUS, 3, 0)
        const opp1 = createInstance(RED3, 3, 1)
        s.players.p1.field.spirits = [x01]
        s.players.p1.field.nexuses = [nexus]
        s.players.p2.field.spirits = [opp1]
        s.players.p1.hand = [SD07]
        s.players.p1.reserve = 4
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
        s.battle = { attackerInstanceId: x01.instanceId, blockerInstanceId: null, directed: false }
        refreshLevelAsOverrides(s)

        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: x01.instanceId } as GameAction) === null, "Q6793 相手ターン: フラッシュ煌臨")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" } as GameAction) === null, "Q6793 相手ターン: 召喚する")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）" } as GameAction) === null, "Q6793 相手ターン: 1個置く")
        assert(s.pendingChoice?.pid === "p2", `Q6793 相手ターン: ターンプレイヤーである相手(p2)が順番を選ぶ（実際 ${s.pendingChoice?.pid}）`)
        const opts = s.pendingChoice?.options ?? []
        const summonOpt = opts.find((o) => o.includes(nexusName))
        assert(summonOpt !== undefined && opts.some((o) => o.includes(sd07Name)), "Q6793 相手ターン: 両方が候補に並ぶ")
        const reserveBeforeOrder = s.players.p1.reserve
        assert(handleAction(s, "p2", { type: "resolveChoice", option: summonOpt! } as GameAction) === null, "Q6793 相手ターン: p2 が順番を決める")
        assert(s.pendingChoice === null, "Q6793 相手ターン: 両方解決して完了")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "Q6793 相手ターン: 『煌臨時』解決")
        assert(s.players.p1.reserve === reserveBeforeOrder + 1, "Q6793 相手ターン: 「召喚されたとき」解決")
    }

    // 召喚しないを選んだら、『煌臨時』だけが出る（順番選択も出ない・BS32-065 も出ない）
    {
        const s = makeBase("1928-x01-q6793-decline")
        s.interactiveTargets = true
        const x01 = createInstance(CX01, 3, 3)
        const nexus = createInstance(SUMMON_CORE_NEXUS, 3, 0)
        const opp1 = createInstance(RED3, 3, 1)
        s.players.p1.field.spirits = [x01]
        s.players.p1.field.nexuses = [nexus]
        s.players.p2.field.spirits = [opp1]
        s.players.p1.hand = [SD07]
        s.players.p1.reserve = 4
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
        s.battle = { attackerInstanceId: x01.instanceId, blockerInstanceId: null, directed: false }
        refreshLevelAsOverrides(s)

        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: x01.instanceId } as GameAction) === null, "Q6793 召喚しない: フラッシュ煌臨")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚しない" } as GameAction) === null, "Q6793 召喚しない: 断る")
        assert(s.pendingChoice === null, "Q6793 召喚しない: 順番選択は出ない")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "Q6793 召喚しない: 『煌臨時』は出る")
        assert(s.players.p1.hand.length === 1, "Q6793 召喚しない: 『煌臨時』のドローが出る")
        assert(s.players.p1.reserve === 3, `Q6793 召喚しない: BS32-065 は出ない（リザーブはソウルコア1個支払い後の3のまま、実際 ${s.players.p1.reserve}）`)
    }
}

console.log("=== 3. BS42-X03 闇輝石六将 百刀武神ゴクマザン ===")
{
    // e1: 通常フラッシュ《煌臨：コスト4以上》
    const s = makeBase("1928-x03-e1")
    const host4 = createInstance(GREEN4, 3, 2)
    const host3 = createInstance(GREEN3, 3, 2)
    s.players.p1.field.spirits = [host4, host3]
    s.players.p1.hand = [CX03]
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(typeof kourinCheck(s, "p1", 0, host3.instanceId) === "string", "X03-e1: コスト3には重ねられない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host4.instanceId } as GameAction) === null, "X03-e1: コスト4以上へ通常煌臨")
    assert(host4.cardId === CX03, "X03-e1: X03 が重なった")
}
{
    // e2: メインステップで「神銃」ブレイヴを直接合体召喚 → 手札の X03（2枚）を1枚目→2枚目の順に重ねられる（Q6803・Q6812）
    const s = makeBase("1928-x03-e2-combine-2")
    s.phase = "main"
    s.interactiveTargets = true
    const host4 = createInstance(GREEN4, 3, 2)
    s.players.p1.field.spirits = [host4]
    s.players.p1.hand = [SHINJU, CX03, CX03]
    s.players.p1.soulCore = { zone: "reserve" } // soul:"keep" なのでリザーブのまま動く
    refreshLevelAsOverrides(s)
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host4.instanceId } as GameAction) === null,
        "X03-e2: メインステップで神銃を直接合体召喚",
    )
    drainChoices(s, (_p, opts) => opts?.find((o) => o === "煌臨する" || o.includes("ゴクマザン")) ?? opts?.[0])
    assert(host4.cardId === CX03, "X03-e2: 合体スピリットに X03 が重なった")
    assert(s.players.p1.soulCore?.zone === "reserve", "X03-e2: ソウルコアはトラッシュへ置かれない")
    assert(host4.kourinOrigins?.length === 2 && host4.kourinOrigins[0] === CX03 && host4.kourinOrigins[1] === GREEN4, `X03-e2(Q6803): 2枚目も重ねられた（origins=${JSON.stringify(host4.kourinOrigins)}）`)
}
{
    // e2: スピリット状態で神銃ブレイヴ（コスト4）を召喚 → そのブレイヴ自身に重ねられる
    const s = makeBase("1928-x03-e2-spirit")
    s.phase = "main"
    s.players.p1.hand = [SHINJU, CX03]
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "X03-e2: 神銃をスピリット状態で召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CX03), "X03-e2: スピリット状態の神銃(コスト4)に X03 が重なった")
}
{
    // e2 負例：コスト3以下の対象には印刷条件（コスト4以上）で重ねられない
    const s = makeBase("1928-x03-e2-cost3-neg")
    s.phase = "main"
    const sh = createInstance(SHINJU, 3, 1)
    sh.costAsContinuous = 3
    s.players.p1.field.spirits = [sh]
    s.players.p1.hand = [CX03]
    refreshLevelAsOverrides(s)
    assert(typeof kourinCheck(s, "p1", 0, sh.instanceId) === "string", "X03-e2 負例: コスト3になった神銃には重ねられない")
}
{
    // e3 + e4: 【闇奥義・地獄】＆ ownCardsOnlyColor（Q6804〜Q6810）
    const s = makeBase("1928-x03-e3-e4")
    s.turnPlayer = "p2" // 相手のターン
    const x03 = createInstance(CX03, 3, 3) // Lv2 (緑 1)
    const g2 = createInstance(GREEN3, 3, 1) // 緑 2
    const g3 = createInstance(GREEN4, 3, 1) // 緑 3
    x03.kourinOrigins = [RED5] // 煌臨元は赤でも数えない・阻害しない
    s.players.p1.burst = RED5 // セット中バーストも赤でも数えない・阻害しない
    s.players.p1.burstSet = true
    s.players.p1.field.spirits = [x03, g2, g3]
    s.players.p1.trashCards = [GREEN3, GREEN4] // トラッシュ緑2枚 → 合計5枚！
    const oppSp = createInstance(RED3, 3, 1)
    oppSp.isRested = true
    s.players.p2.field.spirits = [oppSp]
    refreshLevelAsOverrides(s)

    assert(ownCardsOnlyColor(s, "p1", { zones: ["field", "trash"], color: "green", atLeast: 5 }), "闇奥義: 緑のみ5枚（煌臨元/バースト赤無視）で成立")
    assert(refreshBlockedByRule(s, "p2", oppSp, { by: "step" }), "X03-e3: 相手のスピリットは回復できない")
    assert(
        coreProtectionLeaveFloor(s, { ownerPid: "p2", target: oppSp, amount: 1, cause: "player", actorPid: "p2" }) === 1,
        "X03-e4: 相手のスピリットのコアは0個にならない（下限1）",
    )

    // 4枚だと不成立
    s.players.p1.trashCards = [GREEN3]
    assert(!ownCardsOnlyColor(s, "p1", { zones: ["field", "trash"], color: "green", atLeast: 5 }), "闇奥義 負例: 4枚では不成立")
    assert(!refreshBlockedByRule(s, "p2", oppSp, { by: "step" }), "X03-e3 負例: 4枚なら回復できる")
    assert(
        coreProtectionLeaveFloor(s, { ownerPid: "p2", target: oppSp, amount: 1, cause: "player", actorPid: "p2" }) === 0,
        "X03-e4 負例: 4枚ならコア0個にできる",
    )

    // 無色扱いは阻害せず枚数にも数えない（Q6804）
    const colorlessSp = createInstance(RED3, 3, 1)
    colorlessSp.colorless = true
    s.players.p1.field.spirits.push(colorlessSp)
    assert(!ownCardsOnlyColor(s, "p1", { zones: ["field", "trash"], color: "green", atLeast: 5 }), "Q6804: 無色カードは5枚目に数えない")
    s.players.p1.trashCards.push(GREEN4) // これで緑5枚 + 無色1枚
    assert(ownCardsOnlyColor(s, "p1", { zones: ["field", "trash"], color: "green", atLeast: 5 }), "Q6804: 無色カードがあっても緑のみ5枚で成立")

    // 他色が1枚混ざると不成立
    s.players.p1.trashCards.push(RED3)
    assert(!ownCardsOnlyColor(s, "p1", { zones: ["field", "trash"], color: "green", atLeast: 5 }), "闇奥義 負例: トラッシュに赤1枚で不成立")
    s.players.p1.trashCards.pop()

    // 合体ブレイヴは個別に数える（Q6805）＋ tegamoto 領域も対応（BS42-X02 用）
    s.players.p1.field.spirits.pop() // 手動で無色化した colorlessSp を外す（attachBrave 内の refreshLevelAsOverrides で戻らないよう整理）
    s.players.p1.trashCards = [] // 場3枚（緑3）
    const greenBrave = createInstance(SHINJU, 3, 0) // 緑ブレイヴ（BS42-072）
    attachBrave(s, "p1", g3, greenBrave) // 場4枚（緑3 + 合体緑ブレイヴ1）
    assert(!ownCardsOnlyColor(s, "p1", { zones: ["field", "tegamoto", "trash"], color: "green", atLeast: 5 }), "合体ブレイヴ込み4枚では不足")
    s.players.p1.tegamoto = [GREEN3] // 手元緑1枚 → 合計5枚
    assert(ownCardsOnlyColor(s, "p1", { zones: ["field", "tegamoto", "trash"], color: "green", atLeast: 5 }), "手元を含めて緑のみ5枚で成立")
}

console.log("=== 4. SD41-007 魔界皇龍ダークヴルム・レガリア ===")
{
    // e1 soulWhen: 赤コスト3へ重ねるとき置かない／置くの両方を選べる
    for (const choice of ["トラッシュに置かない", "トラッシュに置く"] as const) {
        const s = makeBase(`1928-sd07-${choice}`)
        s.interactiveTargets = true
        const host3 = createInstance(RED3, 3, 2)
        s.players.p1.field.spirits = [host3]
        s.players.p1.hand = [SD07]
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
        refreshLevelAsOverrides(s)
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId } as GameAction) === null, `SD07 ${choice}: 煌臨`)
        assert(s.pendingChoice?.options?.includes("トラッシュに置かない") === true, `SD07 ${choice}: 置かない選択が出る`)
        assert(s.pendingChoice?.options?.includes("トラッシュに置く") === true, `SD07 ${choice}: 置く選択が出る`)
        assert(handleAction(s, "p1", { type: "resolveChoice", option: choice } as GameAction) === null, `SD07 ${choice}: 選択`)
        assert(host3.cardId === SD07, `SD07 ${choice}: 重なった`)
        assert(
            s.players.p1.soulCore?.zone === (choice === "トラッシュに置く" ? "trash" : "reserve"),
            `SD07 ${choice}: ソウルコア位置（実際 ${s.players.p1.soulCore?.zone}）`,
        )
    }
    // 赤コスト5へ重ねるときは必ずトラッシュへ置く（選択なし）＋ 緑コスト3へは重ねられない
    const s2 = makeBase("1928-sd07-cost5-green3")
    s2.interactiveTargets = true
    const host5 = createInstance(RED5, 3, 2)
    const green3 = createInstance(GREEN3, 3, 2)
    s2.players.p1.field.spirits = [host5, green3]
    s2.players.p1.hand = [SD07]
    s2.isFlashTiming = true
    s2.priorityPlayer = "p1"
    refreshLevelAsOverrides(s2)
    assert(typeof kourinCheck(s2, "p1", 0, green3.instanceId) === "string", "SD07-e1: 緑コスト3には重ねられない")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host5.instanceId } as GameAction) === null, "SD07-e1: 赤コスト5へ煌臨")
    assert(s2.pendingChoice === null, "SD07-e1: コスト5では置かない選択は出ない")
    assert(host5.cardId === SD07 && s2.players.p1.soulCore?.zone === "trash", "SD07-e1: コスト5ではソウルコアがトラッシュへ置かれる")

    // ソウルコアがトラッシュにあるときは keep も不可（KOURIN.md §4.1）
    const s3 = makeBase("1928-sd07-soul-in-trash")
    s3.interactiveTargets = true
    const host3 = createInstance(RED3, 3, 2)
    const host5b = createInstance(RED5, 3, 2)
    s3.players.p1.field.spirits = [host3, host5b]
    s3.players.p1.hand = [SD07]
    s3.players.p1.soulCore = { zone: "trash" }
    s3.isFlashTiming = true
    s3.priorityPlayer = "p1"
    refreshLevelAsOverrides(s3)
    assert(typeof kourinCheck(s3, "p1", 0, host5b.instanceId) === "string", "SD07-e1: ソウルコアがトラッシュだとコスト5は不可")
    assert(typeof kourinCheck(s3, "p1", 0, host3.instanceId) === "string", "SD07-e1: ソウルコアがトラッシュだとコスト3も不可（keep は場/リザーブ/ライフ要）")

    // e2: 召喚時効果（コア1個の相手スピリット全破壊＋破壊数ドロー）
    const s4 = makeBase("1928-sd07-e2")
    s4.phase = "main"
    s4.players.p1.hand = [SD07]
    const opp1 = createInstance(RED3, 3, 1)
    const opp2 = createInstance(RED5, 3, 2)
    s4.players.p2.field.spirits = [opp1, opp2]
    refreshLevelAsOverrides(s4)
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0 } as GameAction) === null, "SD07-e2: 召喚")
    assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "SD07-e2: コア1個の相手スピリット破壊")
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "SD07-e2: コア2個の相手スピリットは残る")
    assert(s4.players.p1.hand.length === 1, "SD07-e2: 破壊1体につき1枚ドロー")
}

console.log("=== 5. BS42-RV002 龍星皇メテオヴルム ===")
{
    // e2 + e3 正例（星竜 SD41-007 で指定アタック→バトル勝利して生存→バトル終了時に RV02 の下へ煌臨元追加）
    const s = makeBase("1928-rv02-directed-ok")
    s.interactiveTargets = true
    const rv = createInstance(RV02, 3, 3) // Lv2（《煌臨》持ち）
    const seiryu = createInstance(SD07, 3, 4) // 星竜 Lv3 BP11000（アタック時なし）
    const opp = createInstance(RED3, 3, 1) // BP2000
    s.players.p1.field.spirits = [rv, seiryu]
    s.players.p2.field.spirits = [opp]
    refreshLevelAsOverrides(s)
    assert(
        handleAction(s, "p1", { type: "attack", instanceId: seiryu.instanceId, targetSpiritInstanceId: opp.instanceId } as GameAction) === null,
        "RV02-e2: 星竜で指定アタック",
    )
    // フラッシュ①パス×2 → 指定ブロック確定 → フラッシュ②パス×2 → バトル解決＆終了
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) {
        assert(handleAction(s, s.priorityPlayer!, { type: "pass" } as GameAction) === null, `RV02 パス ${i}`)
    }
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", `RV02-e3: バトル終了時に煌臨元追加先選択が出る（実際 ${s.pendingChoice?.kind}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: rv.instanceId } as GameAction) === null, "RV02-e3: RV02 を選ぶ")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === seiryu.instanceId), "RV02-e3: アタックした星竜が場から移動した")
    assert(rv.kourinOrigins?.includes(SD07) === true, `RV02-e3: RV02 の煌臨元カードに追加された（origins=${JSON.stringify(rv.kourinOrigins)}）`)
}
{
    // e3 負例1：通常アタック（指定なし）ではバトル終了時に発動しない
    const s = makeBase("1928-rv02-normal-attack")
    s.interactiveTargets = true
    const rv = createInstance(RV02, 3, 3)
    const seiryu = createInstance(SD07, 3, 4)
    s.players.p1.field.spirits = [rv, seiryu]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: seiryu.instanceId } as GameAction) === null, "RV02 負例: 通常アタック")
    // フラッシュ①パス×2 → ブロック宣言（ブロックしない）→ ライフ受け解決＆バトル終了
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) {
        if (s.isFlashTiming) {
            assert(handleAction(s, s.priorityPlayer!, { type: "pass" } as GameAction) === null, `RV02 負例パス ${i}`)
        } else {
            assert(handleAction(s, "p2", { type: "takeLife" } as GameAction) === null, "RV02 負例: ライフで受ける")
        }
    }
    assert(s.pendingChoice === null, "RV02-e3 負例: 通常アタックでは発動しない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === seiryu.instanceId), "RV02-e3 負例: 場に残る")
}
{
    // e3 負例2：指定アタック後にバトルで破壊され場を離れた場合は発動しない
    const s = makeBase("1928-rv02-left-field")
    s.interactiveTargets = true
    const rv = createInstance(RV02, 3, 3)
    const seiryu = createInstance(SD07, 3, 1) // Lv1 BP7000
    const oppBig = createInstance(KYOSHIN, 3, 4) // Lv3 BP20000
    s.players.p1.field.spirits = [rv, seiryu]
    s.players.p2.field.spirits = [oppBig]
    refreshLevelAsOverrides(s)
    assert(
        handleAction(s, "p1", { type: "attack", instanceId: seiryu.instanceId, targetSpiritInstanceId: oppBig.instanceId } as GameAction) === null,
        "RV02 負例2: 格上へ指定アタック",
    )
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) {
        assert(handleAction(s, s.priorityPlayer!, { type: "pass" } as GameAction) === null, `RV02 負例2パス ${i}`)
    }
    assert(s.pendingChoice === null, "RV02-e3 負例2: 場を離れたら発動しない")
    assert(!(rv.kourinOrigins ?? []).includes(SD07), "RV02-e3 負例2: 煌臨元に追加されない")
}
{
    // e4: 【煌臨中】Lv2-3 自分のアタックステップは相手の効果を受けない
    const s = makeBase("1928-rv02-e4")
    const rv = createInstance(RV02, 3, 3) // Lv2
    rv.kourinOrigins = [SD07] // 【煌臨中】
    s.players.p1.field.spirits = [rv]
    refreshLevelAsOverrides(s)
    const res = boardResistanceAgainst(s, "p1", rv, { actorPid: "p2", op: "destroy", scope: "targeted", sourceType: "magic", sourceColors: ["red"], sourceCardId: CYCLONE })
    assert(res?.category === "fullImmune", `RV02-e4: 【煌臨中】Lv2 自分アタックステップは相手効果を受けない（実際 ${res?.category}）`)

    // 【煌臨中】でなければ受ける
    delete rv.kourinOrigins
    refreshLevelAsOverrides(s)
    const resNoKourin = boardResistanceAgainst(s, "p1", rv, { actorPid: "p2", op: "destroy", scope: "targeted", sourceType: "magic", sourceColors: ["red"], sourceCardId: CYCLONE })
    assert(resNoKourin === null, "RV02-e4 負例: 【煌臨中】でなければ効果を受ける")
}

console.log("すべてのチェックに合格しました 🎉（part1928）")
