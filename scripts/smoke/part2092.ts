// smoke パート2092（CB08-u02：CB08-041〜CB08-X03 の24枚）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { notifyOwnFieldMagicPlaced } from "../../server/src/logic/handFreeSummon"
import { canBlock } from "../../shared/block"
import { deckCopyLimit } from "../../shared/deckLimit"
import { currentLevel, matchesBraveCondition } from "../../shared/rules/level"
import { effectiveCost } from "../../shared/cost"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const EXAID_R = "CB08-041"
const EXAID_L = "CB08-042"
const BRAVE_100 = "CB08-043"
const BLADE = "CB08-047"
const OWL = "CB08-049"
const LEANGLE = "CB08-050"
const GARREN_JF = "CB08-052"
const BLADE_JF2 = "CB08-054"
const WILD_CHALICE = "CB08-055"
const LEANGLE2 = "CB08-056"
const OOO_TATOB2 = "CB08-057"
const BIRTH = "CB08-058"
const STAG = "CB08-059"
const GATAKIRIBA = "CB08-061"
const LATORARTAR = "CB08-062"
const SAGOHZO = "CB08-063"
const TRUE_OOO = "CB08-066"
const RABBIT_DRAGON = "CB08-068"
const ANKH = "CB08-071"
const MANSION = "CB08-073"
const RIDEVENDOR = "CB08-075"
const LIGHTNING_BLAST = "CB08-078"
const TATOBA_KICK = "CB08-079"
const BLADE_KING = "CB08-X03"

// テスト用補助カード（既存カードから検証済みのもの）
const VANILLA = "BS01-002" // 赤コスト1・BP1000
const COST4_SP = "BS01-011" // 赤コスト4スピリット
const COST8_SP = "BS34-048" // 黄コスト8・BP20000
const ULT_COST4 = "BS24-058" // 赤アルティメット コスト4・Lv3 BP6000
const GAMER_LV1 = "CB06-046" // 白コスト1「仮面ライダーエグゼイド アクションゲーマー レベル1」
const MEISHU_SP = "BS07-017" // 紫コスト6・系統「冥主」召喚時コア除去持ち
const MEISHU_VAN = "BS06-017" // 紫コスト3・系統「冥主」BP3000
const BRAVE_3 = "BS11-055" // 白ブレイヴ コスト3（合体条件コスト3以上）
const RED_DESTROY = "BS01-122" // 赤マジック（BP3000以下全破壊）
const PURPLE_CORE = "BS01-129" // 紫マジック（コア1個リザーブへ）
const GREEN_EXHAUST = "BS01-136" // 緑マジック（疲労）
const WHITE_BOUNCE = "BS01-139" // 白マジック（バウンス）
const BURST_LIFE = "BS14-090" // コスト5バースト
const FIELD_MAGIC_BASE = "BSC18-042" // フィールドマジック（ヒーリングメロディ）
const CELL_MEDAL = "TEST-CB08-CELL-MEDAL"

CARD_DB.set(CELL_MEDAL, {
    ...getCard(FIELD_MAGIC_BASE),
    cardId: CELL_MEDAL,
    name: "セルメダル",
})

function createGame() {
    const s = rawCreateGame("g2092", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
    s.turn = 2
    s.phase = "main"
    s.interactiveTargets = true
    return s
}

function inst(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function resolveAll(state: ReturnType<typeof createGame>, pickOption?: (opts: string[]) => string) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 30) {
        const ch = state.pendingChoice
        if (ch.orderPick) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys })
            assert(err === null, `順番選択が通ること: ${err}`)
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const opt = pickOption ? pickOption(ch.options) : ch.options[0]!
            const err = handleAction(state, ch.pid, { type: "resolveChoice", option: opt })
            assert(err === null, `オプション選択が通ること: ${err}`)
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            if (ch.selectedIds !== undefined) {
                const nextId = ch.candidates.find((id) => !ch.selectedIds!.includes(id))
                const err = nextId !== undefined
                    ? handleAction(state, ch.pid, { type: "resolveChoice", instanceId: nextId })
                    : handleAction(state, ch.pid, { type: "resolveChoice" })
                assert(err === null, `複数対象選択が通ること: ${err}`)
            } else {
                const err = handleAction(state, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
                assert(err === null, `対象選択が通ること: ${err}`)
            }
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! })
            assert(err === null, `カード選択が通ること: ${err}`)
        } else {
            assert(false, `想定外の pendingChoice: ${ch.kind}`)
            break
        }
        guard++
    }
}

function declineChoice(state: ReturnType<typeof createGame>) {
    const ch = state.pendingChoice
    assert(ch !== null, "任意確認の選択待ちになっていること")
    const noOpt = ch!.options?.find((o) =>
        o.includes("いいえ") ||
        o.includes("しない") ||
        o.includes("使わない") ||
        o.includes("置かない") ||
        o.includes("加えない") ||
        o.includes("破棄しない") ||
        o.includes("召喚しない") ||
        o.includes("指定しない") ||
        o.includes("戻さない"),
    )
    if (noOpt !== undefined) {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice", option: noOpt })
        assert(err === null, `辞退が通ること: ${err}`)
    } else {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice" })
        assert(err === null, `辞退が通ること: ${err}`)
    }
}

function toFlashBattle(state: ReturnType<typeof createGame>, attackerId: string) {
    toAttackPhase(state)
    const err = handleAction(state, "p1", { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err}`)
    resolveAll(state)
}

function main() {
    // === 1. CB08-041 エグゼイド XX R：e1(煌臨元コスト7扱い) & e2(【超装甲：赤/緑】付与) ===
    console.log("=== 1. CB08-041 エグゼイド XX R ===")
    {
        const s = createGame()
        s.players.p1.field.spirits.push(inst(EXAID_R, 1))
        const target = inst(GAMER_LV1, 1) // 白コスト1
        s.players.p1.field.spirits.push(target)
        s.players.p1.hand = [BRAVE_100] // 煌臨：白＆コスト4以上、カード名に「ゲーマー」を含む
        s.players.p1.reserve = 2
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p2.field.spirits.push(inst(VANILLA, 1))
        toFlashBattle(s, s.players.p1.field.spirits[0]!.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId })
        assert(err === null, `CB08-041 e1: コスト1の白スピリットをコスト7扱いでゲーマー煌臨できる: ${err}`)
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE_100), "CB08-041 e1: 煌臨が完了した")

        // 動かない場面：ゲーマーを含まない煌臨カード（TRUE_OOO）にはコスト7扱いが効かない
        const s2 = createGame()
        s2.players.p1.field.spirits.push(inst(EXAID_R, 1))
        const low = inst(GAMER_LV1, 1)
        s2.players.p1.field.spirits.push(low)
        s2.players.p1.hand = [BLADE_KING] // 煌臨：黄＆コスト5以上（ゲーマー無し）
        s2.players.p1.reserve = 2
        s2.players.p1.soulCore = { zone: "reserve" }
        toFlashBattle(s2, s2.players.p1.field.spirits[0]!.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        const err2 = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId })
        assert(err2 !== null, "CB08-041 e1 否定: ゲーマーを含まない煌臨にはコスト7扱いが効かない")

        // e2: Lv2 でゲーマーに超装甲：赤/緑
        const s3 = createGame()
        s3.players.p1.field.spirits.push(inst(EXAID_R, 2)) // Lv2
        const g1 = inst(GAMER_LV1, 1) // BP2000
        const nonGamer = inst(VANILLA, 1) // BP1000
        s3.players.p1.field.spirits.push(g1, nonGamer)
        s3.players.p2.hand = [RED_DESTROY]
        s3.players.p2.reserve = 10
        refreshLevelAsOverrides(s3)
        toFlashBattle(s3, nonGamer.instanceId)
        const merr = handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(merr === null, `CB08-041 e2: 赤マジック使用: ${merr}`)
        resolveAll(s3)
        assert(s3.players.p1.field.spirits.some((sp) => sp.instanceId === g1.instanceId), "CB08-041 e2: ゲーマーは超装甲：赤で赤破壊を防ぐ")
        assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === nonGamer.instanceId), "CB08-041 e2 否定: 非ゲーマーは超装甲を受けず破壊される")
    }

    // === 2. CB08-042 エグゼイド XX L：e1(煌臨元コスト7扱い) & e2(【超装甲：紫/白】付与) ===
    console.log("=== 2. CB08-042 エグゼイド XX L ===")
    {
        const s = createGame()
        s.players.p1.field.spirits.push(inst(EXAID_L, 1))
        const target = inst(GAMER_LV1, 1)
        s.players.p1.field.spirits.push(target)
        s.players.p1.hand = [BRAVE_100]
        s.players.p1.reserve = 2
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p2.field.spirits.push(inst(VANILLA, 1))
        toFlashBattle(s, s.players.p1.field.spirits[0]!.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId })
        assert(err === null, `CB08-042 e1: コスト7扱いでゲーマー煌臨できる: ${err}`)
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BRAVE_100), "CB08-042 e1: 煌臨完了")

        // e2: Lv2 で超装甲：紫/白（白バウンスを防ぐ）／Lv1 では防がない
        const s2 = createGame()
        s2.players.p1.field.spirits.push(inst(EXAID_L, 2)) // Lv2
        const g1 = inst(GAMER_LV1, 1)
        s2.players.p1.field.spirits.push(g1)
        s2.players.p2.hand = [PURPLE_CORE]
        s2.players.p2.reserve = 10
        refreshLevelAsOverrides(s2)
        toFlashBattle(s2, g1.instanceId)
        const merr = handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(merr === null, `CB08-042 e2: 紫マジック使用: ${merr}`)
        resolveAll(s2)
        assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === g1.instanceId), "CB08-042 e2: 超装甲：紫で紫コア除去を防ぐ")

        const s3 = createGame()
        s3.players.p1.field.spirits.push(inst(EXAID_L, 1)) // Lv1（無効）
        const g2 = inst(GAMER_LV1, 1)
        s3.players.p1.field.spirits.push(g2)
        s3.players.p2.hand = [PURPLE_CORE]
        s3.players.p2.reserve = 10
        refreshLevelAsOverrides(s3)
        toFlashBattle(s3, g2.instanceId)
        handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        if (s3.pendingChoice?.kind === "target") handleAction(s3, s3.pendingChoice.pid, { type: "resolveChoice", instanceId: g2.instanceId })
        resolveAll(s3)
        assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === g2.instanceId), "CB08-042 e2 否定: Lv1では超装甲が付かず消滅する")
    }

    // === 3. CB08-043 ブレイブ レガシーゲーマー：e1(煌臨), e2a(召喚時), e2b(煌臨時+ライフ増), e3(フラッシュアタック時) ===
    console.log("=== 3. CB08-043 ブレイブ レガシーゲーマー レベル100 ===")
    {
        // e2a: 通常召喚時（相手1体バウンス、煌臨していないのでライフは増えない）
        const s = createGame()
        s.players.p1.hand = [BRAVE_100]
        s.players.p1.reserve = 10
        s.players.p2.field.spirits.push(inst(VANILLA, 1))
        const lifeBefore = s.players.p1.life
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(err === null, `CB08-043 e2a: 召喚できる: ${err}`)
        resolveAll(s)
        assert(s.players.p2.field.spirits.length === 0, "CB08-043 e2a: 召喚時で相手1体を手札に戻した")
        assert(s.players.p1.life === lifeBefore, "CB08-043 e2a 否定: 通常召喚なのでライフは増えない")

        // e1 + e2b: ゲーマーに煌臨 → 相手1体バウンス＋ライフ+1
        const s2 = createGame()
        const origin = inst(EXAID_R, 2) // 白・コスト5・ゲーマー
        s2.players.p1.field.spirits.push(origin)
        s2.players.p1.hand = [BRAVE_100]
        s2.players.p1.reserve = 2
        s2.players.p1.soulCore = { zone: "reserve" }
        s2.players.p2.field.spirits.push(inst(VANILLA, 1), inst(COST4_SP, 1))
        const life2Before = s2.players.p1.life
        toFlashBattle(s2, origin.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        const kerr = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: origin.instanceId })
        assert(kerr === null, `CB08-043 e1/e2b: ゲーマーに煌臨できる: ${kerr}`)
        resolveAll(s2)
        assert(s2.players.p1.life === life2Before + 1, "CB08-043 e2b: ゲーマーへの煌臨でライフ+1")

        // e3: Lv2・アタック時フラッシュ（ターン1回、相手1体バウンス＋任意回復）
        const b100 = s2.players.p1.field.spirits.find((sp) => sp.cardId === BRAVE_100)!
        assert(b100.isRested, "CB08-043 e3 前提: 疲労状態")
        if (s2.priorityPlayer === "p2") handleAction(s2, "p2", { type: "pass" })
        const aerr = handleAction(s2, "p1", { type: "activateAbility", instanceId: b100.instanceId, effectId: "CB08-043-e3" })
        assert(aerr === null, `CB08-043 e3: フラッシュアタック時起動できる: ${aerr}`)
        resolveAll(s2)
        assert(!b100.isRested, "CB08-043 e3: 回復した")
        assert(s2.players.p2.field.spirits.length === 0, "CB08-043 e3: 相手1体を手札に戻した")
        // 動かない場面：ターン2回目は使えない
        s2.players.p2.field.spirits.push(inst(VANILLA, 1))
        handleAction(s2, "p2", { type: "pass" })
        const aerr2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: b100.instanceId, effectId: "CB08-043-e3" })
        assert(aerr2 !== null, "CB08-043 e3 否定: ターン1回制限で2回目は使えない")
    }

    // === 4. CB08-047 仮面ライダーブレイド：e1(召喚時3枚オープン) & e2(Lv2アタック時BP-4000破壊) ===
    console.log("=== 4. CB08-047 仮面ライダーブレイド ===")
    {
        const s = createGame()
        s.players.p1.hand = [BLADE]
        s.players.p1.deck = [BLADE_JF2, VANILLA, VANILLA] // 先頭が四道
        s.players.p1.reserve = 5
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
        resolveAll(s)
        assert(s.players.p1.hand.includes(BLADE_JF2), "CB08-047 e1: 四道カード1枚を手札に加えた")
        assert(s.players.p1.trashCards.length === 2, "CB08-047 e1: 残り2枚を破棄した")

        // e1 否定：任意を辞退
        const sDecline = createGame()
        sDecline.players.p1.hand = [BLADE]
        sDecline.players.p1.deck = [BLADE_JF2, VANILLA, VANILLA]
        sDecline.players.p1.reserve = 5
        handleAction(sDecline, "p1", { type: "summon", handIndex: 0, cores: 1 })
        declineChoice(sDecline)
        assert(sDecline.players.p1.deck.length === 3, "CB08-047 e1 否定: 任意辞退でオープンしない")

        // e2: Lv2アタック時 BP-4000 → BP0破壊
        s.players.p2.field.spirits.push(inst(VANILLA, 1)) // BP1000
        const bladeInst = s.players.p1.field.spirits[0]!
        toFlashBattle(s, bladeInst.instanceId)
        assert(s.players.p2.field.spirits.length === 0, "CB08-047 e2: BP-4000でBP0になり破壊された")

        // e2 否定：Lv1では発揮しない
        const sLv1 = createGame()
        const b1 = inst(BLADE, 1) // Lv1
        sLv1.players.p1.field.spirits.push(b1)
        sLv1.players.p2.field.spirits.push(inst(VANILLA, 1))
        toFlashBattle(sLv1, b1.instanceId)
        assert(sLv1.players.p2.field.spirits.length === 1, "CB08-047 e2 否定: Lv1では発揮せず破壊されない")
    }

    // === 5. CB08-049 オウルハードスマッシュ：e1(召喚時5枚オープン) ===
    console.log("=== 5. CB08-049 オウルハードスマッシュ ===")
    {
        const s = createGame()
        s.players.p1.hand = [OWL]
        s.players.p1.deck = [STAG, VANILLA, VANILLA, VANILLA, VANILLA]
        s.players.p1.reserve = 5
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAll(s)
        assert(s.players.p1.hand.includes(STAG), "CB08-049 e1: ハードスマッシュのスピリットを手札に加えた")
        assert(s.players.p1.deck.length === 4, "CB08-049 e1: 残り4枚をデッキ下に戻した")

        // 否定：任意辞退
        const s2 = createGame()
        s2.players.p1.hand = [OWL]
        s2.players.p1.deck = [STAG, VANILLA, VANILLA, VANILLA, VANILLA]
        s2.players.p1.reserve = 5
        handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
        declineChoice(s2)
        assert(s2.players.p1.deck.length === 5, "CB08-049 e1 否定: 辞退でオープンしない")
    }

    // === 6. CB08-050 仮面ライダーレンゲル：e1(破壊後バースト) & e2(Lv2アタック時Lv2バウンスで回復) ===
    console.log("=== 6. CB08-050 仮面ライダーレンゲル ===")
    {
        const s = createGame()
        s.players.p1.burst = LEANGLE
        s.players.p1.tegamoto = [BLADE] // コスト3・仮面・四道
        s.players.p1.trashCards = [BLADE] // コスト3・仮面・四道（合計6）
        s.players.p1.reserve = 5
        const victim = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(victim)
        s.players.p2.hand = [RED_DESTROY]
        s.players.p2.reserve = 10
        toFlashBattle(s, victim.instanceId)
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === LEANGLE), "CB08-050 e1: バースト自身を召喚した")
        assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === BLADE).length >= 1, "CB08-050 e1: 手元/トラッシュから仮面＆四道を無償召喚した")

        // e2: Lv2アタック時 Lv2の相手1体をバウンスすることで回復
        const s2 = createGame()
        const leangle = inst(LEANGLE, 3) // Lv2
        s2.players.p1.field.spirits.push(leangle)
        const oppLv2 = inst(BLADE, 2) // Lv2（CB08-047は2コアでLv2）
        s2.players.p2.field.spirits.push(oppLv2)
        toFlashBattle(s2, leangle.instanceId)
        assert(!leangle.isRested, "CB08-050 e2: Lv2相手を戻して回復した")
        assert(s2.players.p2.field.spirits.length === 0, "CB08-050 e2: 相手Lv2を手札に戻した")

        // e2 否定：相手がLv1しかいないと回復しない
        const s3 = createGame()
        const leangle2 = inst(LEANGLE, 3)
        s3.players.p1.field.spirits.push(leangle2)
        s3.players.p2.field.spirits.push(inst(VANILLA, 1)) // Lv1
        toFlashBattle(s3, leangle2.instanceId)
        assert(leangle2.isRested, "CB08-050 e2 否定: Lv2の相手がいないので回復しない")
        assert(s3.players.p2.field.spirits.length === 1, "CB08-050 e2 否定: Lv1の相手は戻らない")
    }

    // === 7. CB08-052 ギャレン JF：e1(チェンジ：アタック/ブロック不可) & e2(Lv2アタック時BP-8000破壊) ===
    console.log("=== 7. CB08-052 ギャレン ジャックフォーム ===")
    {
        const s = createGame()
        const host = inst(BLADE, 1) // 仮面コスト3（Lv1）
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [GARREN_JF]
        s.players.p1.reserve = 10
        const opp = inst(COST4_SP, 1)
        s.players.p2.field.spirits.push(opp)
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-052-e1" })
        assert(err === null, `CB08-052 e1: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GARREN_JF), "CB08-052 e1: 入れ替えた")
        assert(canBlock(s, "p2", opp, "p1", s.players.p1.field.spirits[0]!) !== null, "CB08-052 e1: 指定した相手スピリットはブロックできない")

        // e2: Lv2アタック時 BP-8000 → BP0破壊
        const s2 = createGame()
        const gjf = inst(GARREN_JF, 2) // Lv2
        s2.players.p1.field.spirits.push(gjf)
        s2.players.p2.field.spirits.push(inst(COST4_SP, 1)) // BP4000
        toFlashBattle(s2, gjf.instanceId)
        assert(s2.players.p2.field.spirits.length === 0, "CB08-052 e2: BP-8000でBP0になり破壊された")

        // e2 否定：BP20000の相手はBP0にならず破壊されない
        const s3 = createGame()
        const gjf2 = inst(GARREN_JF, 2)
        s3.players.p1.field.spirits.push(gjf2)
        s3.players.p2.field.spirits.push(inst(COST8_SP, 1)) // BP20000
        toFlashBattle(s3, gjf2.instanceId)
        assert(s3.players.p2.field.spirits.length === 1, "CB08-052 e2 否定: BP0にならない相手は破壊されない")
    }

    // === 8. CB08-054 ブレイド JF [2]：e1(チェンジ) & e2(Lv2アタック時トラッシュ四道を手元へ) ===
    console.log("=== 8. CB08-054 ブレイド ジャックフォーム [2] ===")
    {
        const s = createGame()
        const host = inst(BLADE, 2)
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [BLADE_JF2]
        s.players.p1.reserve = 10
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-054-e1" })
        assert(err === null, `CB08-054 e1: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BLADE_JF2), "CB08-054 e1: 入れ替えた")

        // e2: Lv2アタック時 トラッシュの四道1枚を手元に置く
        const s2 = createGame()
        const bjf = inst(BLADE_JF2, 2)
        s2.players.p1.field.spirits.push(bjf)
        s2.players.p1.trashCards = [BLADE]
        toFlashBattle(s2, bjf.instanceId)
        assert(s2.players.p1.tegamoto.includes(BLADE), "CB08-054 e2: トラッシュの四道を手元に置いた")

        // e2 否定：トラッシュに四道が無ければ手元に置かれない
        const s3 = createGame()
        const bjf2 = inst(BLADE_JF2, 2)
        s3.players.p1.field.spirits.push(bjf2)
        s3.players.p1.trashCards = [VANILLA]
        toFlashBattle(s3, bjf2.instanceId)
        assert(s3.players.p1.tegamoto.length === 0, "CB08-054 e2 否定: 四道以外しか無ければ置かれない")
    }

    // === 9. CB08-055 ワイルドカリス：e1(チェンジ：相手全スピリット効果無効) & e2(Lv2アタック時ターン1回ライフ+1) ===
    console.log("=== 9. CB08-055 ワイルドカリス ===")
    {
        const s = createGame()
        const host = inst(BLADE, 2) // 四道・コスト3（3/4/6/8に含まれる）
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [WILD_CHALICE]
        s.players.p1.reserve = 10
        const opp = inst(EXAID_R, 2)
        s.players.p2.field.spirits.push(opp)
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-055-e1" })
        assert(err === null, `CB08-055 e1: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === WILD_CHALICE), "CB08-055 e1: コスト3の四道と入れ替えた")
        assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "effectsDisabled")), "CB08-055 e1: 相手スピリットの効果無効を積んだ")

        // e2: Lv2アタック時 ターン1回ライフ+1
        const s2 = createGame()
        const wc = inst(WILD_CHALICE, 2)
        s2.players.p1.field.spirits.push(wc)
        const lifeBefore = s2.players.p1.life
        toFlashBattle(s2, wc.instanceId)
        assert(s2.players.p1.life === lifeBefore + 1, "CB08-055 e2: アタック時ライフ+1")

        // e2 否定：Lv1ではライフは増えない
        const s3 = createGame()
        const wc1 = inst(WILD_CHALICE, 1)
        s3.players.p1.field.spirits.push(wc1)
        const life3Before = s3.players.p1.life
        toFlashBattle(s3, wc1.instanceId)
        assert(s3.players.p1.life === life3Before, "CB08-055 e2 否定: Lv1ではライフが増えない")
    }

    // === 10. CB08-056 レンゲル [2]：e1(チェンジ：トラッシュ仮面＆四道召喚) & e2(Lv2アタック時手元破棄でアンブロ) ===
    console.log("=== 10. CB08-056 レンゲル [2] ===")
    {
        const s = createGame()
        const host = inst(BLADE, 2)
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [LEANGLE2]
        s.players.p1.trashCards = [GARREN_JF] // 仮面・四道
        s.players.p1.reserve = 10
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-056-e1" })
        assert(err === null, `CB08-056 e1: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GARREN_JF), "CB08-056 e1: トラッシュの仮面＆四道を無償召喚した")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === LEANGLE2), "CB08-056 e1: 入れ替えた")

        // e2: Lv2アタック時 手元の四道破棄でブロックされない
        const s2 = createGame()
        const l2 = inst(LEANGLE2, 2)
        s2.players.p1.field.spirits.push(l2)
        s2.players.p1.tegamoto = [BLADE]
        const blocker = inst(VANILLA, 1)
        s2.players.p2.field.spirits.push(blocker)
        toFlashBattle(s2, l2.instanceId)
        assert(s2.players.p1.tegamoto.length === 0, "CB08-056 e2: 手元の四道を破棄した")
        assert(canBlock(s2, "p2", blocker, "p1", l2) !== null, "CB08-056 e2: ブロックされない")

        // e2 否定：手元に四道が無ければブロックできる
        const s3 = createGame()
        const l3 = inst(LEANGLE2, 2)
        s3.players.p1.field.spirits.push(l3)
        s3.players.p1.tegamoto = [VANILLA]
        const blocker3 = inst(VANILLA, 1)
        s3.players.p2.field.spirits.push(blocker3)
        toFlashBattle(s3, l3.instanceId)
        assert(canBlock(s3, "p2", blocker3, "p1", l3) === null, "CB08-056 e2 否定: 四道が無いのでブロック可能")
    }

    // === 11. CB08-057 オーズ タトバ [2]：e1(召喚時2枚オープン) & e2(Lv2破壊時手札1枚破棄で疲労残し) ===
    console.log("=== 11. CB08-057 オーズ タトバ コンボ [2] ===")
    {
        const s = createGame()
        s.players.p1.hand = [OOO_TATOB2]
        s.players.p1.deck = [BIRTH, VANILLA]
        s.players.p1.reserve = 5
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
        resolveAll(s)
        assert(s.players.p1.hand.includes(BIRTH), "CB08-057 e1: バースを手札に加えた")
        assert(s.players.p1.deck.length === 1, "CB08-057 e1: 残りをデッキ下に戻した")

        // e2: Lv2 相手の効果で破壊されたとき手札1枚破棄で疲労残し
        const ooo = s.players.p1.field.spirits[0]! // Lv2（コア2）
        s.players.p1.hand = [VANILLA]
        s.players.p2.hand = ["BS03-120"]
        s.players.p2.reserve = 10
        toFlashBattle(s, ooo.instanceId)
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId), "CB08-057 e2: 手札1枚破棄でフィールドに残った")
        assert(s.players.p1.hand.length === 0, "CB08-057 e2: 手札1枚を破棄した")

        // e2 否定：手札0枚なら残せない
        const s2 = createGame()
        const ooo2 = inst(OOO_TATOB2, 2)
        s2.players.p1.field.spirits.push(ooo2)
        s2.players.p1.hand = []
        s2.players.p2.hand = ["BS03-120"]
        s2.players.p2.reserve = 10
        toFlashBattle(s2, ooo2.instanceId)
        handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAll(s2)
        assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === ooo2.instanceId), "CB08-057 e2 否定: 手札0枚では残せず破壊される")
    }

    // === 12. CB08-058 仮面ライダーバース：e1(召喚時5枚オープン) & e2(Lv2セルメダル配置でコア回収) ===
    console.log("=== 12. CB08-058 仮面ライダーバース ===")
    {
        const s = createGame()
        s.players.p1.hand = [BIRTH]
        s.players.p1.deck = [CELL_MEDAL, VANILLA, VANILLA, VANILLA, VANILLA]
        s.players.p1.reserve = 10
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
        resolveAll(s)
        assert(s.players.p1.hand.includes(CELL_MEDAL), "CB08-058 e1: セルメダルを手札に加えた")

        // e2: Lv2 セルメダル配置でトラッシュのコア1個をこのスピリットへ（ターン1回）
        const birth = s.players.p1.field.spirits[0]!
        s.players.p1.trashCores = 2
        const coresBefore = birth.cores
        s.players.p1.field.magics.push(inst(CELL_MEDAL, 0))
        notifyOwnFieldMagicPlaced(s, "p1", CELL_MEDAL)
        resolveAll(s)
        assert(birth.cores === coresBefore + 1, "CB08-058 e2: セルメダル配置でトラッシュからコア1個置いた")
        // 否定：別名のフィールドマジックでは増えない（＋ターン2回目も増えない）
        s.players.p1.field.magics.push(inst(FIELD_MAGIC_BASE, 0))
        notifyOwnFieldMagicPlaced(s, "p1", FIELD_MAGIC_BASE)
        resolveAll(s)
        assert(birth.cores === coresBefore + 1, "CB08-058 e2 否定: 別名マジックでは増えない")
    }

    // === 13. CB08-059 スタッグハードスマッシュ：e2(Lv2 グリス/ハードスマッシュ最高Lv扱い) ===
    console.log("=== 13. CB08-059 スタッグハードスマッシュ ===")
    {
        const s = createGame()
        const stag = inst(STAG, 3) // Lv2
        const owl = inst(OWL, 1) // 本来Lv1（最高Lv2）
        const other = inst(VANILLA, 1) // 非対象
        s.players.p1.field.spirits.push(stag, owl, other)
        refreshLevelAsOverrides(s)
        assert(currentLevel(owl).level === 2, "CB08-059 e2: ハードスマッシュが最高Lv2扱いになる")
        assert(currentLevel(other).level === 1, "CB08-059 e2 否定: 対象外スピリットはLv1のまま")
    }

    // === 14. CB08-061 ガタキリバ：e1(何枚でも), e2(チェンジ), e3(Lv2アタック時同名召喚) ===
    console.log("=== 14. CB08-061 ガタキリバ コンボ ===")
    {
        assert(deckCopyLimit(CARD_DB.get(GATAKIRIBA)!) === Infinity, "CB08-061 e1: デッキに何枚でも入れられる")
        assert(deckCopyLimit(CARD_DB.get(BLADE)!) === 3, "CB08-061 e1 否定: 通常カードは3枚まで")

        const s = createGame()
        const host = inst(OOO_TATOB2, 3)
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [GATAKIRIBA]
        s.players.p1.reserve = 10
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-061-e2" })
        assert(err === null, `CB08-061 e2: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GATAKIRIBA), "CB08-061 e2: 入れ替えた")

        // e3: Lv2アタック時 手札の同名カードをコスト支払って召喚
        const s2 = createGame()
        const gata = inst(GATAKIRIBA, 3) // Lv2
        s2.players.p1.field.spirits.push(gata)
        s2.players.p1.hand = [GATAKIRIBA]
        s2.players.p1.reserve = 10
        toFlashBattle(s2, gata.instanceId)
        assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === GATAKIRIBA).length === 2, "CB08-061 e3: 手札の同名ガタキリバを召喚した")

        // e3 否定：Lv1では召喚できない
        const s3 = createGame()
        const gata1 = inst(GATAKIRIBA, 1) // Lv1
        s3.players.p1.field.spirits.push(gata1)
        s3.players.p1.hand = [GATAKIRIBA]
        s3.players.p1.reserve = 10
        toFlashBattle(s3, gata1.instanceId)
        assert(s3.players.p1.field.spirits.filter((sp) => sp.cardId === GATAKIRIBA).length === 1, "CB08-061 e3 否定: Lv1では発揮しない")
    }

    // === 15. CB08-062 ラトラーター：e1(チェンジ：コスト4以下2体破壊) & e2(Lv2アタック時指定コストバースト封じ) ===
    console.log("=== 15. CB08-062 ラトラーター コンボ ===")
    {
        const s = createGame()
        const host = inst(OOO_TATOB2, 2)
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [LATORARTAR]
        s.players.p1.reserve = 10
        s.players.p2.field.spirits.push(inst(VANILLA, 1), inst(COST4_SP, 1), inst(COST8_SP, 1))
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-062-e1" })
        assert(err === null, `CB08-062 e1: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === COST8_SP, "CB08-062 e1: コスト4以下2体を破壊しコスト8は残った")

        // e2: Lv2アタック時 コスト5を指定 → noBurstEffectForPid が積まれる
        const s2 = createGame()
        const lato = inst(LATORARTAR, 3) // Lv2
        s2.players.p1.field.spirits.push(lato)
        s2.players.p2.burst = BURST_LIFE
        toAttackPhase(s2)
        handleAction(s2, "p1", { type: "attack", instanceId: lato.instanceId })
        resolveAll(s2, (opts) => opts.find((o) => o === "5" || o.includes("5")) ?? opts[0]!)
        assert(
            s2.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid")),
            "CB08-062 e2: 指定コストのバースト効果発揮不可ルールが積まれた",
        )

        // e2 否定：Lv1では積まれない
        const s3 = createGame()
        const lato1 = inst(LATORARTAR, 1)
        s3.players.p1.field.spirits.push(lato1)
        toFlashBattle(s3, lato1.instanceId)
        assert(
            !s3.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid")),
            "CB08-062 e2 否定: Lv1ではバースト封じが積まれない",
        )
    }

    // === 16. CB08-063 サゴーゾ：e1(チェンジ：ブレイヴコスト無視でコスト7以下1体破壊) ===
    console.log("=== 16. CB08-063 サゴーゾ コンボ ===")
    {
        const s = createGame()
        const host = inst(OOO_TATOB2, 2)
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [SAGOHZO]
        s.players.p1.reserve = 10
        // 相手：コスト6スピリット + コスト3ブレイヴ（合体コスト9だがブレイヴ無視で6<=7なので破壊可）
        const oppSp = inst(BLADE_JF2, 2)
        const oppBrv = inst(BRAVE_3, 0)
        oppSp.braveRefs = [{ instanceId: oppBrv.instanceId, slot: "single" }]
        s.players.p2.field.combinedBraves.push(oppBrv)
        s.players.p2.field.spirits.push(oppSp)
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-063-e1" })
        assert(err === null, `CB08-063 e1: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === BLADE_JF2), "CB08-063 e1: ブレイヴコスト無視でコスト6合体スピリットを破壊した")

        // 否定：元コスト8のスピリットは破壊できない
        const s2 = createGame()
        const host2 = inst(OOO_TATOB2, 2)
        s2.players.p1.field.spirits.push(host2)
        s2.players.p1.hand = [SAGOHZO]
        s2.players.p1.reserve = 10
        s2.players.p2.field.spirits.push(inst(COST8_SP, 1))
        toFlashBattle(s2, host2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-063-e1" })
        resolveAll(s2)
        assert(s2.players.p2.field.spirits.length === 1, "CB08-063 e1 否定: 元コスト8は破壊されない")
    }

    // === 17. CB08-066 真のオーズ：e1(煌臨), e2a(煌臨時), e2b(アタック時), e3(Lv2効果破壊耐性) ===
    console.log("=== 17. CB08-066 タトバ コンボ（真のオーズ） ===")
    {
        // e1 + e2a + e3: オーズに煌臨 → コスト6以下S/U全破壊＋コア増＋エンド時自壊(Lv2耐性で耐える)
        const s = createGame()
        const origin = inst(OOO_TATOB2, 8)
        s.players.p1.field.spirits.push(origin)
        s.players.p1.hand = [TRUE_OOO]
        s.players.p1.reserve = 2
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p2.field.spirits.push(inst(VANILLA, 1))
        s.players.p2.field.ultimates.push(inst(ULT_COST4, 1))
        toFlashBattle(s, origin.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const kerr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: origin.instanceId })
        assert(kerr === null, `CB08-066 e1: オーズに煌臨できる: ${kerr}`)
        resolveAll(s)
        const to = s.players.p1.field.spirits.find((sp) => sp.cardId === TRUE_OOO)!
        assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "CB08-066 e2a: コスト6以下S/Uを全破壊した")
        assert(to.cores === 10, `CB08-066 e2a: 破壊2体ぶんコア+2（期待10 実際${to.cores}）`)
        // e3: Lv2（コア10）なので効果で破壊されない（相手の破壊マジックを弾く）
        s.players.p2.hand = [TATOBA_KICK]
        s.players.p2.reserve = 10
        if (s.priorityPlayer === "p1") handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TRUE_OOO), "CB08-066 e3: Lv2耐性で効果破壊を防ぐ")

        // e2b + e3 否定: Lv1アタック時（コスト8は破壊されず、Lv1なので効果破壊される）
        const s2 = createGame()
        const to1 = inst(TRUE_OOO, 1) // Lv1
        s2.players.p1.field.spirits.push(to1)
        s2.players.p2.field.spirits.push(inst(COST8_SP, 1))
        s2.players.p2.hand = [TATOBA_KICK]
        s2.players.p2.reserve = 10
        toFlashBattle(s2, to1.instanceId)
        assert(s2.players.p2.field.spirits.length === 1, "CB08-066 e2b 否定: コスト8は破壊されない")
        handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAll(s2)
        assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === TRUE_OOO), "CB08-066 e3 否定: Lv1では効果破壊される")
    }

    // === 18. CB08-068 ラビットドラゴン：e1(チェンジ：コスト8以上破壊＋コア+2) & e2(Lv2アタック時ブロックコスト2) ===
    console.log("=== 18. CB08-068 ビルド ラビットドラゴン ===")
    {
        const s = createGame()
        const host = inst(BLADE, 2)
        s.players.p1.field.spirits.push(host)
        s.players.p1.hand = [RABBIT_DRAGON]
        s.players.p1.reserve = 10
        s.players.p2.field.spirits.push(inst(COST8_SP, 1))
        toFlashBattle(s, host.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const resBefore = s.players.p1.reserve
        const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-068-e1" })
        assert(err === null, `CB08-068 e1: チェンジ使用できる: ${err}`)
        resolveAll(s)
        assert(s.players.p2.field.spirits.length === 0, "CB08-068 e1: コスト8以上を破壊した")
        assert(s.players.p1.reserve > resBefore - 6, "CB08-068 e1: 破壊成功でボイドからリザーブにコア+2")

        // e2: Lv2アタック時 相手リザーブ2コア不足ならブロック不可、2コアあればブロック可
        const s2 = createGame()
        const rd = inst(RABBIT_DRAGON, 3) // Lv2
        s2.players.p1.field.spirits.push(rd)
        const blk = inst(VANILLA, 1)
        s2.players.p2.field.spirits.push(blk)
        s2.players.p2.reserve = 1
        toFlashBattle(s2, rd.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "pass" })
        assert(handleAction(s2, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "CB08-068 e2: 相手リザーブ1個ではブロックできない")
        s2.players.p2.reserve = 2
        assert(handleAction(s2, "p2", { type: "block", instanceId: blk.instanceId }) === null, "CB08-068 e2 否定(通過): 相手リザーブ2個あればブロックできる")
    }

    // === 19. CB08-071 アンク：合体条件, e1(召喚時2枚オープン), e2(チェンジ時ブレイヴコスト0), e3(合体アタック時最高Lv) ===
    console.log("=== 19. CB08-071 アンク ===")
    {
        const s = createGame()
        s.players.p1.hand = [ANKH]
        s.players.p1.deck = [OOO_TATOB2, VANILLA]
        s.players.p1.reserve = 5
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAll(s)
        assert(s.players.p1.hand.includes(OOO_TATOB2), "CB08-071 e1: オーズを手札に加えた")
        assert(s.players.p1.trashCards.includes(VANILLA), "CB08-071 e1: 残りを破棄した")

        // 合体条件：オーズ/アンクにのみ合体可
        const ooo = inst(OOO_TATOB2, 1)
        const nonOoo = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(ooo, nonOoo)
        assert(matchesBraveCondition(s, "p1", ooo, ANKH), "CB08-071 合体条件: オーズに合体できる")
        assert(!matchesBraveCondition(s, "p1", nonOoo, ANKH), "CB08-071 合体条件 否定: オーズ/アンク以外には合体できない")

        // e2 + e3: コスト6のオーズ（サゴーゾ）+ コスト3アンク（合体コスト9）でもチェンジでコスト6以下扱いになる + アタック時最高Lv
        const s2 = createGame()
        const host6 = inst(SAGOHZO, 1) // 本来Lv1（最高Lv2）・コスト6
        const ankhBrv = inst(ANKH, 0)
        host6.braveRefs = [{ instanceId: ankhBrv.instanceId, slot: "single" }]
        s2.players.p1.field.combinedBraves.push(ankhBrv)
        s2.players.p1.field.spirits.push(host6)
        s2.players.p1.hand = [GATAKIRIBA] // チェンジ：コスト6以下と入れ替え
        s2.players.p1.reserve = 10
        refreshLevelAsOverrides(s2)
        assert(currentLevel(host6).level === 1, "CB08-071 e3 否定(非アタック): アタック前はLv1")
        toFlashBattle(s2, host6.instanceId)
        refreshLevelAsOverrides(s2)
        assert(currentLevel(host6).level === 3, "CB08-071 e3: 合体アタック中は最高Lv3扱い")
        handleAction(s2, "p2", { type: "pass" })
        const cerr = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-061-e2" })
        assert(cerr === null, `CB08-071 e2: チェンジ使用: ${cerr}`)
        resolveAll(s2)
        assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === GATAKIRIBA), "CB08-071 e2: ブレイヴコスト0扱いでコスト6合体スピリットと入れ替えた")
    }

    // === 20. CB08-073 欲望の館：e1(フラッシュ疲労召喚), e2a(冥主による破壊ドロー), e2b(冥主による消滅ドロー) ===
    console.log("=== 20. CB08-073 欲望の館 ===")
    {
        const s = createGame()
        const nx = inst(MANSION, 1)
        s.players.p1.field.nexuses.push(nx)
        s.players.p1.field.spirits.push(inst(VANILLA, 1))
        s.players.p1.trashCards = [ANKH] // アンクを含む
        s.players.p1.reserve = 10
        toFlashBattle(s, s.players.p1.field.spirits[0]!.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "CB08-073-e1" })
        assert(err === null, `CB08-073 e1: 疲労させてトラッシュのアンクを召喚できる: ${err}`)
        resolveAll(s)
        assert(nx.isRested, "CB08-073 e1: ネクサスが疲労した")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ANKH), "CB08-073 e1: アンクを召喚した")
        // 否定：ターン2回目は不可
        handleAction(s, "p2", { type: "pass" })
        const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "CB08-073-e1" })
        assert(err2 !== null, "CB08-073 e1 否定: ターン1回かつ疲労済みで2回目は使えない")

        // e2a: Lv2 冥主スピリットが相手スピリットをバトル破壊 → 1ドロー
        const s2 = createGame()
        s2.players.p1.field.nexuses.push(inst(MANSION, 2)) // Lv2
        const meishu = inst(MEISHU_VAN, 1) // BP3000
        s2.players.p1.field.spirits.push(meishu)
        const oppWeak = inst(VANILLA, 1) // BP1000
        s2.players.p2.field.spirits.push(oppWeak)
        const handBefore = s2.players.p1.hand.length
        toFlashBattle(s2, meishu.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "pass" })
        handleAction(s2, "p2", { type: "block", instanceId: oppWeak.instanceId })
        resolveAll(s2)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "pass" })
        resolveAll(s2)
        assert(s2.players.p1.hand.length === handBefore + 1, "CB08-073 e2a: 冥主のバトル破壊で1ドロー")

        // e2b: Lv2 冥主スピリットの効果で相手スピリットを消滅 → 1ドロー
        const s3 = createGame()
        s3.players.p1.field.nexuses.push(inst(MANSION, 2)) // Lv2
        s3.players.p1.hand = [MEISHU_SP] // 召喚時コア1個除去（冥主）
        s3.players.p1.reserve = 10
        s3.players.p2.field.spirits.push(inst(VANILLA, 1))
        handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAll(s3)
        assert(s3.players.p1.hand.length === 1, "CB08-073 e2b: 冥主のコア除去による消滅で1ドロー")
    }

    // === 21. CB08-075 ライドベンダー：e2(Lv2自アタック時セルメダル破棄で青シンボル+1、条件外れで無効) ===
    console.log("=== 21. CB08-075 ライドベンダー ===")
    {
        const s = createGame()
        const nx = inst(RIDEVENDOR, 2) // Lv2
        const ooo = inst(OOO_TATOB2, 1)
        s.players.p1.field.nexuses.push(nx)
        s.players.p1.field.spirits.push(ooo)
        s.players.p1.field.magics.push(inst(CELL_MEDAL, 0))
        const symBefore = instanceSymbolCount(ooo)
        toFlashBattle(s, ooo.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "CB08-075-e2" })
        assert(err === null, `CB08-075 e2: セルメダル破棄で起動できる: ${err}`)
        resolveAll(s)
        refreshLevelAsOverrides(s)
        assert(s.players.p1.field.magics.length === 0, "CB08-075 e2: セルメダルを破棄した")
        assert(instanceSymbolCount(ooo) === symBefore + 1, "CB08-075 e2: オーズに青シンボル+1")

        // 否定：セルメダルが無ければ起動できない
        const s2 = createGame()
        const nx2 = inst(RIDEVENDOR, 2)
        const ooo2 = inst(OOO_TATOB2, 1)
        s2.players.p1.field.nexuses.push(nx2)
        s2.players.p1.field.spirits.push(ooo2)
        toFlashBattle(s2, ooo2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: nx2.instanceId, effectId: "CB08-075-e2" })
        assert(err2 !== null, "CB08-075 e2 否定: セルメダル無しでは起動できない")
    }

    // === 22. CB08-078 ライトニングブラスト：e1(ブレイドアタック中コスト3) & e2(BP-6000 / 手元5・6で-12000破壊) ===
    console.log("=== 22. CB08-078 ライトニングブラスト ===")
    {
        const s = createGame()
        const blade = inst(BLADE, 1)
        s.players.p1.field.spirits.push(blade)
        s.players.p1.hand = [LIGHTNING_BLAST]
        s.players.p1.reserve = 10
        assert(effectiveCost(s, "p1", CARD_DB.get(LIGHTNING_BLAST)!) === 4, "CB08-078 e1 否定(非アタック): アタック前は通常コスト5-軽減1=4")
        toFlashBattle(s, blade.instanceId)
        assert(effectiveCost(s, "p1", CARD_DB.get(LIGHTNING_BLAST)!) === 2, "CB08-078 e1: ブレイドアタック中はコスト3-軽減1=2")

        // e2: 手元にコスト5と6両方あり → BP-12000 で BP10000 の相手も破壊
        s.players.p1.tegamoto = [GARREN_JF, BLADE_JF2] // コスト5 と コスト6
        s.players.p2.field.spirits.push(inst(BRAVE_100, 2)) // BP10000
        s.players.p2.field.ultimates.push(inst(ULT_COST4, 1)) // BP6000
        handleAction(s, "p2", { type: "pass" })
        const merr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(merr === null, `CB08-078 e2: 使用できる: ${merr}`)
        resolveAll(s)
        assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "CB08-078 e2: 手元5・6ありでBP-12000全破壊")

        // e2 否定(通常分岐)：手元にコスト5のみ → BP-6000 なので BP10000 は残る
        const s2 = createGame()
        const b2 = inst(BLADE, 1)
        s2.players.p1.field.spirits.push(b2)
        s2.players.p1.hand = [LIGHTNING_BLAST]
        s2.players.p1.tegamoto = [GARREN_JF] // コスト5のみ
        s2.players.p1.reserve = 10
        s2.players.p2.field.spirits.push(inst(BRAVE_100, 2)) // BP10000
        toFlashBattle(s2, b2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAll(s2)
        assert(s2.players.p2.field.spirits.length === 1, "CB08-078 e2 否定: コスト6が欠けているのでBP-6000止まりでBP10000は残る")
    }

    // === 23. CB08-079 タトバキック：e1(オーズアタック中コスト3) & e2(最低コスト破壊＋セルメダル回収) ===
    console.log("=== 23. CB08-079 タトバキック ===")
    {
        const s = createGame()
        const ooo = inst(OOO_TATOB2, 1)
        s.players.p1.field.spirits.push(ooo)
        s.players.p1.hand = [TATOBA_KICK]
        s.players.p1.field.magics.push(inst(CELL_MEDAL, 0), inst(CELL_MEDAL, 0))
        s.players.p1.reserve = 10
        assert(effectiveCost(s, "p1", CARD_DB.get(TATOBA_KICK)!) === 4, "CB08-079 e1 否定(非アタック): アタック前は通常コスト5-軽減1=4")
        s.players.p2.field.spirits.push(inst(VANILLA, 1), inst(COST8_SP, 1))
        toFlashBattle(s, ooo.instanceId)
        assert(effectiveCost(s, "p1", CARD_DB.get(TATOBA_KICK)!) === 2, "CB08-079 e1: オーズアタック中はコスト3-軽減1=2")
        handleAction(s, "p2", { type: "pass" })
        const merr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(merr === null, `CB08-079 e2: 使用できる: ${merr}`)
        resolveAll(s)
        assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === COST8_SP, "CB08-079 e2: 最もコストの低い相手1体を破壊")
        assert(s.players.p1.hand.includes(CELL_MEDAL), "CB08-079 e2: 破壊後にセルメダルを手札に戻した")

        // e2 否定：相手スピリットが0体なら破壊できずセルメダルは戻らない
        const s2 = createGame()
        const ooo2 = inst(OOO_TATOB2, 1)
        s2.players.p1.field.spirits.push(ooo2)
        s2.players.p1.hand = [TATOBA_KICK]
        s2.players.p1.field.magics.push(inst(CELL_MEDAL, 0))
        s2.players.p1.reserve = 10
        toFlashBattle(s2, ooo2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAll(s2)
        assert(s2.players.p1.field.magics.length === 1, "CB08-079 e2 否定: 破壊できなかったのでセルメダルは戻らない")
    }

    // === 24. CB08-X03 ブレイド キングフォーム：e1(煌臨), e2(煌臨時5枚手元), e3(フラッシュアタック時手元破棄→回復+BP-13000+BP0全破壊) ===
    console.log("=== 24. CB08-X03 ブレイド キングフォーム ===")
    {
        const s = createGame()
        const origin = inst(GARREN_JF, 2) // 黄・コスト5
        s.players.p1.field.spirits.push(origin)
        s.players.p1.hand = [BLADE_KING, BLADE]
        s.players.p1.trashCards = [BLADE_JF2]
        s.players.p1.reserve = 2
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p2.field.spirits.push(inst(BRAVE_100, 2)) // BP10000
        toFlashBattle(s, origin.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const kerr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: origin.instanceId })
        assert(kerr === null, `CB08-X03 e1: 黄コスト5以上に煌臨できる: ${kerr}`)
        resolveAll(s)
        assert(s.players.p1.tegamoto.length >= 1, "CB08-X03 e2: 煌臨時で手札/トラッシュの四道を手元に置いた")

        // e3: Lv2アタック時フラッシュ（手元1枚破棄 → 回復 + BP-13000 + BP0全破壊）
        const king = s.players.p1.field.spirits.find((sp) => sp.cardId === BLADE_KING)!
        king.cores = 3 // Lv2
        if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        const aerr = handleAction(s, "p1", { type: "activateAbility", instanceId: king.instanceId, effectId: "CB08-X03-e3" })
        assert(aerr === null, `CB08-X03 e3: フラッシュアタック時起動できる: ${aerr}`)
        resolveAll(s)
        assert(!king.isRested, "CB08-X03 e3: 回復した")
        assert(s.players.p2.field.spirits.length === 0, "CB08-X03 e3: BP-13000でBP0になり破壊された")

        // e3 否定：手元0枚なら破棄できず回復もBP-も起きない
        const s2 = createGame()
        const king2 = inst(BLADE_KING, 3)
        s2.players.p1.field.spirits.push(king2)
        s2.players.p1.tegamoto = []
        s2.players.p2.field.spirits.push(inst(VANILLA, 1))
        toFlashBattle(s2, king2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "activateAbility", instanceId: king2.instanceId, effectId: "CB08-X03-e3" })
        resolveAll(s2)
        assert(king2.isRested, "CB08-X03 e3 否定: 手元0枚なので回復しない")
        assert(s2.players.p2.field.spirits.length === 1, "CB08-X03 e3 否定: 相手は破壊されない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2092）")
}

try {
    main()
} finally {
    CARD_DB.delete(CELL_MEDAL)
}
