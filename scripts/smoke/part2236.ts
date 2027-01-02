// smoke パート2236（CB10・CB12 u04 13枚：既存部品による全28効果エントリの動作と非該当確認）
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    endTurn,
    getCard,
    giveTimed,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C074 = "CB10-074" // ストライクベント（赤・マジック・コスト4）
const C075 = "CB10-075" // ファイナルベント（赤・マジック・コスト6）
const C076 = "CB10-076" // ソードベント（紫・マジック・コスト3）
const C078 = "CB10-078" // ライジングインパクト（緑・マジック・コスト5）
const C079 = "CB10-079" // ガードベント（白・マジック・コスト5）
const CX05 = "CB10-X05" // 仮面ライダーバルカン アサルトウルフ（緑・スピリット・コスト6）
const CX06 = "CB10-X06" // 仮面ライダーゼロワン シャイニングアサルトホッパー（緑・スピリット・コスト7）
const D001 = "CB12-001" // 仮面ライダークウガ マイティフォーム ［3］（赤・スピリット・コスト3）
const D002 = "CB12-002" // 仮面ライダーファイズ ［3］（赤・スピリット・コスト3）
const D003 = "CB12-003" // 仮面ライダークウガ ペガサスフォーム ［2］（赤・スピリット・コスト4）
const D005 = "CB12-005" // 仮面ライダークウガ タイタンフォーム ［2］（赤・スピリット・コスト6）
const D006 = "CB12-006" // 仮面ライダーデルタ ［2］（赤/紫・スピリット・コスト6）
const D007 = "CB12-007" // 仮面ライダーファイズ アクセルフォーム ［3］（赤・スピリット・コスト6）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN4 = "BS01-062" // ハングリートゥリー（緑・コスト4・樹魔）
const ON_DESTROY_END = "BS01-096" // 破壊時アタックステップ終了持ち
const SILENT_WALL = "BS01-144" // サイレントウォール（白・コスト4・アタックステップ終了）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const NEXUS_KUGA = "CB04-066" // 九郎ヶ岳遺跡（赤・ネクサス・コスト4）
const KUGA_ULT = "CB04-XX01" // 仮面ライダークウガ アルティメットフォーム（赤・アルティメット・コスト8）
const KAIXA = "CB06-009" // 仮面ライダーカイザ（赤・スピリット・コスト6・仮面）
const ZERO_ONE = "CB09-X06" // 仮面ライダーゼロワン ライジングホッパー（6色・スピリット・コスト5・仮面）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C074).name === "ストライクベント" && getCard(C074).type === "magic" && getCard(C074).cost === 4, "CB10-074確認")
    assert(getCard(C075).name === "ファイナルベント" && getCard(C075).type === "magic" && getCard(C075).cost === 6, "CB10-075確認")
    assert(getCard(C076).name === "ソードベント" && getCard(C076).type === "magic" && getCard(C076).cost === 3, "CB10-076確認")
    assert(getCard(C078).name === "ライジングインパクト" && getCard(C078).type === "magic" && getCard(C078).cost === 5, "CB10-078確認")
    assert(getCard(C079).name === "ガードベント" && getCard(C079).type === "magic" && getCard(C079).cost === 5, "CB10-079確認")
    assert(getCard(CX05).name === "仮面ライダーバルカン アサルトウルフ" && getCard(CX05).type === "spirit" && getCard(CX05).cost === 6, "CB10-X05確認")
    assert(getCard(CX06).name === "仮面ライダーゼロワン シャイニングアサルトホッパー" && getCard(CX06).type === "spirit" && getCard(CX06).cost === 7, "CB10-X06確認")
    assert(getCard(D001).deckName === "仮面ライダークウガ マイティフォーム ［3］" && getCard(D001).type === "spirit" && getCard(D001).cost === 3, "CB12-001確認")
    assert(getCard(D002).deckName === "仮面ライダーファイズ ［3］" && getCard(D002).type === "spirit" && getCard(D002).cost === 3, "CB12-002確認")
    assert(getCard(D003).deckName === "仮面ライダークウガ ペガサスフォーム ［2］" && getCard(D003).type === "spirit" && getCard(D003).cost === 4, "CB12-003確認")
    assert(getCard(D005).deckName === "仮面ライダークウガ タイタンフォーム ［2］" && getCard(D005).type === "spirit" && getCard(D005).cost === 6, "CB12-005確認")
    assert(getCard(D006).deckName === "仮面ライダーデルタ ［2］" && getCard(D006).type === "spirit" && getCard(D006).cost === 6, "CB12-006確認")
    assert(getCard(D007).deckName === "仮面ライダーファイズ アクセルフォーム ［3］" && getCard(D007).type === "spirit" && getCard(D007).cost === 6, "CB12-007確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(GREEN4).colors.includes("green") && getCard(GREEN4).cost === 4, "GREEN4確認")
    assert(getCard(RED_ULT).type === "ultimate", "RED_ULT確認")
    assert(getCard(NEXUS_KUGA).type === "nexus", "NEXUS_KUGA確認")
    assert(getCard(KAIXA).name.includes("カイザ") && getCard(KAIXA).type === "spirit", "KAIXA確認")
    assert(getCard(ZERO_ONE).name.includes("ゼロワン") && getCard(ZERO_ONE).family.includes("仮面"), "ZERO_ONE確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function withTempFamily(cardId: string, extra: string, fn: () => void): void {
    const card = getCard(cardId)
    const orig = [...card.family]
    if (!card.family.includes(extra)) card.family.push(extra)
    try {
        fn()
    } finally {
        card.family.splice(0, card.family.length, ...orig)
    }
}

function startOwnAttackFlash(s: GameState, attacker: ReturnType<typeof createInstance>): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパスで自分フラッシュへ")
}

console.log("=== 1. CB10-074 ストライクベント ===")
{
    // 成立：BP8000以下破壊＋仮面＆戦騎ありで1ドロー
    withTempFamily(ZERO_ONE, "戦騎", () => {
        const s = game("c074-ok")
        const atk = put(s, "p1", ZERO_ONE, 1)
        const opp = put(s, "p2", VANILLA, 1)
        s.players.p1.hand = [C074]
        startOwnAttackFlash(s, atk)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-074-e1: 使用")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "CB10-074-e1: BP8000以下を破壊")
        assert(s.players.p1.hand.length === 1, "CB10-074-e1: 仮面＆戦騎ありで1ドロー")
    })
    // 非該当：BP9000以上は破壊されない＆仮面のみ（戦騎なし）ではドローしない
    {
        const s = game("c074-ng")
        const atk = put(s, "p1", ZERO_ONE, 1)
        const opp = put(s, "p2", CX05, 4) // Lv2 BP10000
        s.players.p1.hand = [C074]
        startOwnAttackFlash(s, atk)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-074-e1: 使用（条件外）")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "CB10-074-e1: BP10000は破壊されない")
        assert(s.players.p1.hand.length === 0, "CB10-074-e1: 戦騎なしではドローしない")
    }
}

console.log("=== 2. CB10-075 ファイナルベント ===")
{
    // e1: 軽減シンボルは紫/緑/白/黄/青としても扱う
    {
        const s = game("c075-e1")
        assert(effectiveCost(s, "p1", getCard(C075)) === 6, "CB10-075-e1: シンボル無しはコスト6")
        put(s, "p1", GREEN4, 1)
        assert(effectiveCost(s, "p1", getCard(C075)) === 5, "CB10-075-e1: 緑シンボル1つで軽減されコスト5")
    }
    // e2・e3: 仮面＆戦騎アタック中はコスト4／BP15000以下破壊＋赤シンボル+1＋相手のアタックステップ終了不可
    withTempFamily(ZERO_ONE, "戦騎", () => {
        const s = game("c075-ok")
        const atk = put(s, "p1", ZERO_ONE, 1)
        const oppUlt = put(s, "p2", RED_ULT, 3) // アルティメット BP6000
        s.players.p1.hand = [C075]
        s.players.p2.hand = [SILENT_WALL]
        assert(effectiveCost(s, "p1", getCard(C075)) === 5, "CB10-075-e2: アタック前はコスト6-1=5")
        startOwnAttackFlash(s, atk)
        assert(effectiveCost(s, "p1", getCard(C075)) === 3, "CB10-075-e2: 仮面＆戦騎アタック中はコスト4-1=3")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-075-e3: 使用")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppUlt.instanceId), "CB10-075-e3: BP15000以下のアルティメット破壊")
        // 相手がサイレントウォールを撃ってもアタックステップは終了しない
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がサイレントウォール使用")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p2.life === lifeBefore - 2, "CB10-075-e3: 赤シンボル+1でライフ2減")
        assert(s.phase === "attack", "CB10-075-e3: 相手の効果でアタックステップが終了しない")
    })
    // 非該当：仮面のみ（戦騎なし）アタック中ではコスト4にならず、追加効果も付かない
    {
        const s = game("c075-ng")
        const atk = put(s, "p1", ZERO_ONE, 1)
        s.players.p1.hand = [C075]
        s.players.p2.hand = [SILENT_WALL]
        startOwnAttackFlash(s, atk)
        assert(effectiveCost(s, "p1", getCard(C075)) === 5, "CB10-075-e2: 戦騎なしではコスト6のまま（軽減1で5）")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-075-e3: 使用（非該当）")
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がサイレントウォール使用")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p2.life === lifeBefore - 1, "CB10-075-e3: 追加シンボル無しでライフ1減")
        assert(s.phase !== "attack", `CB10-075-e3: 相手の効果でアタックステップが終了する (phase=${s.phase})`)
    }
}

console.log("=== 3. CB10-076 ソードベント ===")
{
    // e1: 軽減シンボルは赤としても扱う
    {
        const s = game("c076-e1")
        assert(effectiveCost(s, "p1", getCard(C076)) === 3, "CB10-076-e1: シンボル無しはコスト3")
        put(s, "p1", VANILLA, 1)
        assert(effectiveCost(s, "p1", getCard(C076)) === 2, "CB10-076-e1: 赤シンボル1つで軽減されコスト2")
    }
    // e2 成立：BP+5000＋仮面＆戦騎ありで相手スピリット1体のコア2個をリザーブへ
    withTempFamily(ZERO_ONE, "戦騎", () => {
        const s = game("c076-ok")
        const atk = put(s, "p1", ZERO_ONE, 1)
        const bpBefore = effectiveBp(s, "p1", atk)
        const opp = put(s, "p2", VANILLA, 3)
        const resBefore = s.players.p2.reserve
        s.players.p1.hand = [C076]
        startOwnAttackFlash(s, atk)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-076-e2: 使用")
        assert(effectiveBp(s, "p1", atk) === bpBefore + 5000, "CB10-076-e2: BP+5000")
        assert(opp.cores === 1 && s.players.p2.reserve === resBefore + 2, "CB10-076-e2: 相手コア2個をリザーブへ")
    })
    // e2 非該当：戦騎なしでは相手コアを取り除かない
    {
        const s = game("c076-ng")
        const atk = put(s, "p1", ZERO_ONE, 1)
        const opp = put(s, "p2", VANILLA, 3)
        s.players.p1.hand = [C076]
        startOwnAttackFlash(s, atk)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-076-e2: 使用（戦騎なし）")
        assert(opp.cores === 3, "CB10-076-e2: 戦騎なしでは相手コアが減らない")
    }
}

console.log("=== 4. CB10-078 ライジングインパクト ===")
{
    // e1 & e2 成立：ゼロワンアタック中はコスト3／疲労相手をデッキ下へ戻しゼロワンを回復
    {
        const s = game("c078-ok")
        const atk = put(s, "p1", ZERO_ONE, 1)
        const oppRested = put(s, "p2", VANILLA, 1, true)
        s.players.p1.hand = [C078]
        assert(effectiveCost(s, "p1", getCard(C078)) === 4, "CB10-078-e1: アタック前はコスト5-1=4")
        startOwnAttackFlash(s, atk)
        assert(effectiveCost(s, "p1", getCard(C078)) === 2, "CB10-078-e1: ゼロワンアタック中はコスト3-1=2")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-078-e2: 使用")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB10-078-e2: 疲労相手をデッキ下へ")
        assert(!atk.isRested, "CB10-078-e2: ゼロワンが回復")
    }
    // 非該当：非ゼロワンアタック中はコスト5のまま、対象なしは使用不可、疲労相手のみいれば戻すが非ゼロワンは回復しない
    {
        const s = game("c078-ng")
        const atk = put(s, "p1", GREEN4, 1)
        const oppFresh = put(s, "p2", VANILLA, 1, false)
        s.players.p1.hand = [C078]
        startOwnAttackFlash(s, atk)
        assert(effectiveCost(s, "p1", getCard(C078)) === 4, "CB10-078-e1: 非ゼロワンアタック中はコスト5-1=4")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "CB10-078-e2: 疲労相手もゼロワンも無ければ使用不可")
        oppFresh.isRested = true
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-078-e2: 疲労相手がいれば使用可")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh.instanceId), "CB10-078-e2: 疲労相手を戻す")
        assert(atk.isRested, "CB10-078-e2: 非ゼロワンは回復しない")
    }
}

console.log("=== 5. CB10-079 ガードベント ===")
{
    // e1: 軽減シンボルは赤としても扱う
    {
        const s = game("c079-e1")
        assert(effectiveCost(s, "p1", getCard(C079)) === 5, "CB10-079-e1: シンボル無しはコスト5")
        put(s, "p1", VANILLA, 1)
        assert(effectiveCost(s, "p1", getCard(C079)) === 4, "CB10-079-e1: 赤シンボル1つで軽減されコスト4")
    }
    // e2: トラッシュにあるこのカードは一切の効果を受けない
    {
        const s = game("c079-e2")
        s.players.p1.trashCards = [C079]
        resolveAction(s, "p2", null, { type: "moveCards", side: "opponent", from: "trash", dest: "excluded", count: 1 })
        assert(s.players.p1.trashCards.includes(C079), "CB10-079-e2: トラッシュのガードベントは効果を受けない")
    }
    // e3 成立：バトル中自分スピリット1体は相手の効果を受けない＋トラッシュに仮面＆戦騎2枚以上でライフ減少上限1
    withTempFamily(ZERO_ONE, "戦騎", () => {
        const s = game("c079-ok")
        endTurn(s)
        const oppAtk = put(s, "p2", VANILLA, 1)
        giveTimed(s, oppAtk, { type: "symbolAdd", color: "red", count: 1 }, "turn", "p2")
        const mySp = put(s, "p1", VANILLA, 1)
        s.players.p1.hand = [C079]
        s.players.p1.trashCards = [ZERO_ONE, ZERO_ONE]
        assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2アタックステップへ")
        assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック宣言")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-079-e3: 使用")
        // 相手効果による破壊を受けない
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === mySp.instanceId), "CB10-079-e3: バトル中相手の効果を受けない")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        const lifeBefore = s.players.p1.life
        assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p1.life === lifeBefore - 1, "CB10-079-e3: 2シンボル攻撃でもライフは1しか減らない")
    })
    // e3 非該当：トラッシュの仮面＆戦騎が1枚だけではライフ上限が付かない
    withTempFamily(ZERO_ONE, "戦騎", () => {
        const s = game("c079-ng")
        endTurn(s)
        const oppAtk = put(s, "p2", VANILLA, 1)
        giveTimed(s, oppAtk, { type: "symbolAdd", color: "red", count: 1 }, "turn", "p2")
        put(s, "p1", VANILLA, 1)
        s.players.p1.hand = [C079]
        s.players.p1.trashCards = [ZERO_ONE]
        assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2アタックステップへ")
        assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック宣言")
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB10-079-e3: 使用（1枚のみ）")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        const lifeBefore = s.players.p1.life
        assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p1.life === lifeBefore - 2, "CB10-079-e3: 1枚だけではライフが2減る")
    })
}

console.log("=== 6. CB10-X05 仮面ライダーバルカン アサルトウルフ ===")
{
    // e1・e2: 緑コスト4以上に煌臨→煌臨時に相手2体重疲労（非緑コスト1には煌臨不可）
    {
        const s = game("cx05-kourin")
        enableSoulCore(s, { zone: "reserve" })
        const badHost = put(s, "p1", VANILLA, 1)
        const okHost = put(s, "p1", GREEN4, 1)
        const opp1 = put(s, "p2", VANILLA, 1)
        const opp2 = put(s, "p2", VANILLA, 1)
        s.players.p1.hand = [CX05]
        startOwnAttackFlash(s, okHost)
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId }) !== null, "CB10-X05-e1: 赤コスト1には煌臨不可")
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId }) === null, "CB10-X05-e1: 緑コスト4に煌臨成功")
        assert(opp1.heavyRested === true && opp2.heavyRested === true, "CB10-X05-e2: 煌臨時に相手スピリット2体を重疲労")
    }
    // e3・e4: アタック時2体重疲労／Lv2フラッシュで疲労相手1体デッキ下（ターン1回＆Lv1不可）
    {
        const s = game("cx05-atk")
        const sp = put(s, "p1", CX05, 4) // Lv2
        const opp1 = put(s, "p2", VANILLA, 1)
        const opp2 = put(s, "p2", VANILLA, 1)
        startOwnAttackFlash(s, sp)
        assert(opp1.heavyRested === true && opp2.heavyRested === true, "CB10-X05-e3: アタック時に相手スピリット2体を重疲労")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "CB10-X05-e4" }) === null, "CB10-X05-e4: Lv2フラッシュ起動")
        assert(s.players.p2.field.spirits.length === 1, "CB10-X05-e4: 疲労相手1体をデッキ下へ")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "CB10-X05-e4" }) !== null, "CB10-X05-e4: ターンに1回なので2回目は不可")
    }
    // e4 非該当：Lv1では起動不可
    {
        const s = game("cx05-lv1")
        const sp = put(s, "p1", CX05, 1) // Lv1
        put(s, "p2", VANILLA, 1, true)
        startOwnAttackFlash(s, sp)
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "CB10-X05-e4" }) !== null, "CB10-X05-e4: Lv1では起動不可")
    }
}

console.log("=== 7. CB10-X06 仮面ライダーゼロワン シャイニングアサルトホッパー ===")
{
    // e1: チェンジ（3体疲労＋疲労相手のコアは1個より少なくならない＋仮面コスト6以下と回復入れ替え）
    {
        const s = game("cx06-e1")
        const swapTarget = put(s, "p1", ZERO_ONE, 1, false)
        const opp1 = put(s, "p2", VANILLA, 1)
        const opp2 = put(s, "p2", VANILLA, 1)
        const opp3 = put(s, "p2", RED_ULT, 3)
        s.players.p1.hand = [CX06]
        startOwnAttackFlash(s, swapTarget)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-X06-e1" }) === null, "CB10-X06-e1: チェンジ使用")
        assert(opp1.isRested && opp2.isRested && opp3.isRested, "CB10-X06-e1: 相手スピリット/アルティメット3体を疲労")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CX06 && !sp.isRested), "CB10-X06-e1: 仮面コスト6以下と回復状態で入れ替え")
        // 疲労相手のコアは1個より少なくならない（効果によるコア除去を検証）
        resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
        assert(opp1.cores === 1 && opp2.cores === 1, "CB10-X06-e1: 疲労相手のコアは1個より少なくならない")
        // 使った後に疲労したスピリットにも効き、回復したスピリットからは外れる
        const late = put(s, "p2", VANILLA, 1)
        late.isRested = true
        opp1.isRested = false
        resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 1 })
        const left = s.players.p2.field.spirits.map((sp) => sp.instanceId)
        assert(left.includes(late.instanceId) && late.cores === 1, "CB10-X06-e1: 後から疲労したスピリットのコアも1個より少なくならない")
        assert(!left.includes(opp1.instanceId), "CB10-X06-e1: 回復したスピリットは守られない")
    }
    // e2: Lv2アタック時、疲労状態の相手スピリット/アルティメット1体につき緑シンボル+1（Lv1は増えない）
    {
        const s = game("cx06-e2-ok")
        const atk = put(s, "p1", CX06, 3) // Lv2
        put(s, "p2", VANILLA, 1, true)
        put(s, "p2", RED_ULT, 3, true)
        startOwnAttackFlash(s, atk)
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p2.life === lifeBefore - 3, "CB10-X06-e2: 疲労2体で緑シンボル+2→ライフ3減")
    }
    {
        const s = game("cx06-e2-lv1")
        const atk = put(s, "p1", CX06, 1) // Lv1
        put(s, "p2", VANILLA, 1, true)
        put(s, "p2", RED_ULT, 3, true)
        startOwnAttackFlash(s, atk)
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s.players.p2.life === lifeBefore - 1, "CB10-X06-e2: Lv1ではシンボル追加されずライフ1減")
    }
}

console.log("=== 8. CB12-001 仮面ライダークウガ マイティフォーム ［3］ ===")
{
    // e1: 召喚時3枚オープン→仮面ネクサス1枚＆クウガスピリット/アルティメット1枚回収、残りデッキ下
    withTempFamily(NEXUS_KUGA, "仮面", () => {
        const s = game("d001-e1-ok")
        s.players.p1.hand = [D001]
        s.players.p1.deck = [NEXUS_KUGA, KUGA_ULT, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }) === null, "CB12-001-e1: 召喚")
        assert(s.players.p1.hand.includes(NEXUS_KUGA) && s.players.p1.hand.includes(KUGA_ULT), "CB12-001-e1: 仮面ネクサスとクウガアルティメットを手札へ")
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "CB12-001-e1: 残りをデッキ下へ")
    })
    // e1 非該当：対象カードが無ければすべてデッキ下
    {
        const s = game("d001-e1-ng")
        s.players.p1.hand = [D001]
        s.players.p1.deck = [VANILLA, GREEN4, SILENT_WALL, ...Array.from({ length: 10 }, () => VANILLA)]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }) === null, "CB12-001-e1: 召喚（対象なし）")
        assert(s.players.p1.hand.length === 0, "CB12-001-e1: 対象なしなら手札に加えない")
    }
    // e2: Lv2でクウガは相手効果の手札/デッキバウンス耐性（非クウガ・Lv1は戻る）
    {
        const s = game("d001-e2-ok")
        const kuga = put(s, "p1", D001, 2) // Lv2
        const other = put(s, "p1", VANILLA, 1)
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 2, filter: { kinds: ["spirit"] } })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === kuga.instanceId), "CB12-001-e2: Lv2クウガは相手バウンスを受けない")
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === other.instanceId), "CB12-001-e2: 非クウガは手札に戻る")
        resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit"] } })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === kuga.instanceId), "CB12-001-e2: デッキバウンスも受けない")
    }
    {
        const s = game("d001-e2-lv1")
        const kuga = put(s, "p1", D001, 1) // Lv1
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === kuga.instanceId), "CB12-001-e2: Lv1では耐性なし")
    }
}

console.log("=== 9. CB12-002 仮面ライダーファイズ ［3］ ===")
{
    // e1: 召喚時3枚オープン→ファイズ含むカード1枚＆カイザ/デルタ/オルフェノク含むスピリット1枚回収、残り破棄
    {
        const s = game("d002-e1-ok")
        s.players.p1.hand = [D002]
        s.players.p1.deck = [D007, KAIXA, VANILLA, ...Array.from({ length: 10 }, () => VANILLA)]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }) === null, "CB12-002-e1: 召喚")
        assert(s.players.p1.hand.includes(D007) && s.players.p1.hand.includes(KAIXA), "CB12-002-e1: ファイズとカイザを手札へ")
        assert(s.players.p1.trashCards.includes(VANILLA), "CB12-002-e1: 残りをトラッシュへ")
    }
    // e1 非該当：対象なしならすべてトラッシュ
    {
        const s = game("d002-e1-ng")
        s.players.p1.hand = [D002]
        s.players.p1.deck = [VANILLA, GREEN4, SILENT_WALL, ...Array.from({ length: 10 }, () => VANILLA)]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }) === null, "CB12-002-e1: 召喚（対象なし）")
        assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 3, "CB12-002-e1: 対象なしなら3枚トラッシュ")
    }
    // e2: Lv2自分のメインステップで紫シンボル2つ追加（Lv1やアタックステップでは追加されない）
    {
        const s = game("d002-e2")
        const faiz = put(s, "p1", D002, 1) // Lv1（赤1のみ）
        assert(effectiveCost(s, "p1", getCard(D006)) === 5, "CB12-002-e2: Lv1では赤1軽減のみでコスト6→5")
        faiz.cores = 2
        refreshLevelAsOverrides(s)
        assert(effectiveCost(s, "p1", getCard(D006)) === 3, "CB12-002-e2: Lv2メインステップで紫シンボル+2→赤1+紫2でコスト6→3")
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(effectiveCost(s, "p1", getCard(D006)) === 5, "CB12-002-e2: アタックステップでは紫シンボル追加なし")
    }
}

console.log("=== 10. CB12-003 仮面ライダークウガ ペガサスフォーム ［2］ ===")
{
    // e1: チェンジ（疲労相手1体手札戻し＋クウガコスト6以下と回復入れ替え／回復相手は戻らない）
    {
        const s = game("d003-e1")
        const swapTarget = put(s, "p1", D001, 1)
        const oppRested = put(s, "p2", VANILLA, 1, true)
        const oppFresh = put(s, "p2", GREEN4, 1, false)
        s.players.p1.hand = [D003]
        startOwnAttackFlash(s, swapTarget)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-003-e1" }) === null, "CB12-003-e1: チェンジ使用")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "CB12-003-e1: 疲労相手を手札に戻す")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppFresh.instanceId), "CB12-003-e1: 回復相手は戻らない")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D003 && !sp.isRested), "CB12-003-e1: クウガコスト6以下と回復入れ替え")
    }
    // e2: Lv2アタック時ボイドからコア1個を自分のトラッシュへ（Lv1では増えない）
    {
        const s = game("d003-e2-ok")
        const sp = put(s, "p1", D003, 3) // Lv2
        const trashCoresBefore = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "CB12-003-e2: Lv2アタック")
        assert(s.players.p1.trashCores === trashCoresBefore + 1, "CB12-003-e2: ボイドからトラッシュにコア+1")
    }
    {
        const s = game("d003-e2-lv1")
        const sp = put(s, "p1", D003, 1) // Lv1
        const trashCoresBefore = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "CB12-003-e2: Lv1アタック")
        assert(s.players.p1.trashCores === trashCoresBefore, "CB12-003-e2: Lv1ではトラッシュコアが増えない")
    }
}

console.log("=== 11. CB12-005 仮面ライダークウガ タイタンフォーム ［2］ ===")
{
    // e1: チェンジ（相手スピリット1体のコア2個をリザーブへ＋クウガコスト6以下と回復入れ替え）
    {
        const s = game("d005-e1")
        const swapTarget = put(s, "p1", D001, 1)
        const opp = put(s, "p2", VANILLA, 3)
        const resBefore = s.players.p2.reserve
        s.players.p1.hand = [D005]
        startOwnAttackFlash(s, swapTarget)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-005-e1" }) === null, "CB12-005-e1: チェンジ使用")
        assert(opp.cores === 1 && s.players.p2.reserve === resBefore + 2, "CB12-005-e1: 相手スピリット1体のコア2個をリザーブへ")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D005 && !sp.isRested), "CB12-005-e1: クウガコスト6以下と回復入れ替え")
    }
    // e2: 相手効果で離れるとき手札1枚破棄で疲労状態で残る（手札0枚なら残れない）
    {
        const s = game("d005-e2-ok")
        const titan = put(s, "p1", D005, 1)
        s.players.p1.hand = [VANILLA]
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === titan.instanceId && sp.isRested), "CB12-005-e2: 手札1枚破棄で疲労状態で残る")
        assert(s.players.p1.hand.length === 0, "CB12-005-e2: 手札1枚が破棄された")
    }
    {
        const s = game("d005-e2-ng")
        const titan = put(s, "p1", D005, 1)
        s.players.p1.hand = []
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === titan.instanceId), "CB12-005-e2: 手札0枚では残れない")
    }
}

console.log("=== 12. CB12-006 仮面ライダーデルタ ［2］ ===")
{
    // e1: チェンジ（無色扱いBP12000以下破壊→赤紫装甲持ちも破壊／BP13000以上は残る＋仮面/冥主と回復入れ替え）
    {
        const s = game("d006-e1")
        const swapTarget = put(s, "p1", KAIXA, 1)
        const oppArmored = put(s, "p2", VANILLA, 1)
        giveTimed(s, oppArmored, { type: "keyword", keyword: "armor", colors: ["red", "purple"] }, "turn", "p2")
        const oppBig = put(s, "p2", CX05, 5) // Lv3 BP13000
        s.players.p1.hand = [D006]
        startOwnAttackFlash(s, swapTarget)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-006-e1" }) === null, "CB12-006-e1: チェンジ使用")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmored.instanceId), "CB12-006-e1: 無色扱いで赤紫装甲持ちも破壊")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "CB12-006-e1: BP13000は破壊されない")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D006 && !sp.isRested), "CB12-006-e1: 仮面スピリットと回復入れ替え")
    }
    // e2: Lv2アタック時コア2個以下の相手スピリット/アルティメット1体破壊（コア3個は破壊されない／Lv1不発）
    {
        const s = game("d006-e2-ok")
        const delta = put(s, "p1", D006, 2) // Lv2
        const opp2 = put(s, "p2", VANILLA, 2)
        const opp3 = put(s, "p2", VANILLA, 3)
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: delta.instanceId }) === null, "CB12-006-e2: Lv2アタック")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "CB12-006-e2: コア2個以下を破壊")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp3.instanceId), "CB12-006-e2: コア3個は破壊されない")
    }
    {
        const s = game("d006-e2-lv1")
        const delta = put(s, "p1", D006, 1) // Lv1
        const opp2 = put(s, "p2", VANILLA, 2)
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: delta.instanceId }) === null, "CB12-006-e2: Lv1アタック")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "CB12-006-e2: Lv1では破壊されない")
    }
}

console.log("=== 13. CB12-007 仮面ライダーファイズ アクセルフォーム ［3］ ===")
{
    // e1: チェンジ（BP12000以下破壊＋破壊時効果を発揮させない＋仮面/冥主コスト6以下と回復入れ替え）
    {
        const s = game("d007-e1")
        const swapTarget = put(s, "p1", KAIXA, 1)
        const oppOd = put(s, "p2", ON_DESTROY_END, 1)
        s.players.p1.hand = [D007]
        startOwnAttackFlash(s, swapTarget)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB12-007-e1" }) === null, "CB12-007-e1: チェンジ使用")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppOd.instanceId), "CB12-007-e1: BP12000以下破壊")
        assert(s.phase === "attack", "CB12-007-e1: 破壊したスピリットの破壊時効果（アタックステップ終了）は発揮されない")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D007 && !sp.isRested), "CB12-007-e1: 仮面コスト6以下と回復入れ替え")
    }
    // e2: Lv2アタック時バトル終了時にターン1回回復できる（2回目バトルは回復しない／Lv1は回復しない）
    {
        const s = game("d007-e2-ok")
        const axel = put(s, "p1", D007, 3) // Lv2
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        // 1回目アタック
        assert(handleAction(s, "p1", { type: "attack", instanceId: axel.instanceId }) === null, "CB12-007-e2: 1回目アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "1回目ライフ受け")
        assert(!axel.isRested, "CB12-007-e2: バトル終了時に回復")
        // 2回目アタック（ターン1回消費済み）
        assert(handleAction(s, "p1", { type: "attack", instanceId: axel.instanceId }) === null, "CB12-007-e2: 2回目アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2回目ライフ受け")
        assert(axel.isRested, "CB12-007-e2: ターンに1回なので2回目は回復しない")
    }
    {
        const s = game("d007-e2-lv1")
        const axel = put(s, "p1", D007, 1) // Lv1
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: axel.instanceId }) === null, "CB12-007-e2: Lv1アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ受け")
        assert(axel.isRested, "CB12-007-e2: Lv1では回復しない")
    }
}

console.log("すべてのチェックに合格しました 🎉（part2236）")
