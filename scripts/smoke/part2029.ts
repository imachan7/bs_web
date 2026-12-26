// smoke パート2029（SDBSC47 u06：SD46-X01・BSC32-005・BSC32-008・BSC33-009・BSC33-017・BSC33-019・BSC33-054 全7枚。
// F47-23 装甲無視破壊＋同じ系統の続き／F47-32 継続制約の装甲判定／F47-34 バトル破壊も防ぐ免疫／
// F47-41 【歌】マジック配置の fieldEvent／F47-42 手札かセット中のバースト発動）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { refreshBlocked } from "../../shared/rules/cantRefresh"
import { instCantAttackByOpponentCost, instCantBlockByCost } from "../../shared/rules/constraints"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const ARMOR_RED = "BS02-040" // ロブスターク（コスト3・空魚/武装・【装甲：赤】）
const KUGYO_BIG = "BS32-036" // 機巧要塞ハクゲイン（空魚・Lv1 BP20000）
const SUPER_YELLOW = "BS36-031" // 乙機獣インドコテリウマー（コスト3・【重装甲：赤/黄】）
const SHIKI = "BSC18-033" // 歌姫ロメーダ（詩姫・レジェンドール）
const ZOUHEI = "BS03-080" // ロック・ゴレム（造兵）
const UTA = "BSC18-042" // ヒーリングメロディ（【歌】マジック）
const BERU_BURST = "BSC33-020" // ［アイドル七将］ベルゼリア・ビート（バースト持ち）
const SILENT_WALL = "BS01-144" // サイレントウォール（アタックステップ終了マジック）
const FUYU = "BSC33-002" // ［冬の装い］ラビィ・ダーリン

const SD46_X01 = "SD46-X01"
const BSC32_005 = "BSC32-005"
const BSC32_008 = "BSC32-008"
const BSC33_009 = "BSC33-009"
const BSC33_017 = "BSC33-017"
const BSC33_019 = "BSC33-019"
const BSC33_054 = "BSC33-054"
const BSC33_RV001 = "BSC33-RV001"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SD46_X01).name === "蒼き雷神皇ブリッツ・ティーガ・Z" && getCard(SD46_X01).type === "spirit", "SD46-X01")
    assert(getCard(BSC32_005).name === "ペディラ・マイ" && getCard(BSC32_005).family.includes("造兵"), "BSC32-005")
    assert(getCard(BSC32_008).name === "晴天のカリスマ アグレッシブちゅるぱ", "BSC32-008")
    assert(getCard(BSC33_009).name === "［冬の装い］ゼクシア・テンマ", "BSC33-009")
    assert(getCard(BSC33_017).name === "［冬の装い］ジャンヌ・ドラニエス", "BSC33-017")
    assert(getCard(BSC33_019).name === "［学園制服］ベルゼリア・ビート", "BSC33-019")
    assert(getCard(BSC33_054).name === "詩姫学園雪祭り" && getCard(BSC33_054).type === "nexus", "BSC33-054")
    assert(getCard(BSC33_RV001).name === "スイートハート" && getCard(BSC33_RV001).type === "magic" && (getCard(BSC33_RV001).typeTags ?? []).includes("歌"), "BSC33-RV001")
    assert(getCard(ARMOR_RED).family.includes("空魚") && getCard(ARMOR_RED).effect.includes("【装甲：赤】"), "ARMOR_RED")
    assert(getCard(KUGYO_BIG).family.includes("空魚"), "KUGYO_BIG")
    assert(getCard(SUPER_YELLOW).cost === 3 && getCard(SUPER_YELLOW).effect.includes("【重装甲：赤/黄】"), "SUPER_YELLOW")
    assert(getCard(SHIKI).family.includes("詩姫"), "SHIKI")
    assert(getCard(ZOUHEI).family.includes("造兵"), "ZOUHEI")
    assert((getCard(UTA).typeTags ?? []).includes("歌"), "UTA")
    assert(getCard(BERU_BURST).name.includes("ベルゼリア・ビート") && getCard(BERU_BURST).effects.some((e) => e.kind === "burst"), "BERU_BURST")
    assert(getCard(FUYU).name.includes("冬の装い"), "FUYU")
}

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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// atkPid がアタックし、相手の blocker がブロックして、バトルの解決まで進める
function blockAndResolve(s: GameState, atkPid: PlayerId, attacker: ReturnType<typeof createInstance>, blocker: ReturnType<typeof createInstance>): void {
    const defPid: PlayerId = atkPid === "p1" ? "p2" : "p1"
    s.turnPlayer = atkPid
    assert(handleAction(s, atkPid, { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, atkPid, { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    for (let i = 0; i < 6 && handleAction(s, defPid, { type: "block", instanceId: blocker.instanceId }) !== null; i++) {
        if (handleAction(s, defPid, { type: "pass" }) !== null) handleAction(s, atkPid, { type: "pass" })
    }
    assert(s.battle?.blockerInstanceId === blocker.instanceId, "ブロックできた")
    for (let i = 0; i < 8 && s.battle; i++) {
        if (handleAction(s, defPid, { type: "pass" }) !== null) handleAction(s, atkPid, { type: "pass" })
    }
    assert(!s.battle, "バトルが終わった")
}

function onField(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].includes(inst)
}

console.log("=== 1. SD46-X01 e1（F47-23：装甲を無視して破壊＋同じ系統の2体目） ===")
{
    // 動く：【装甲：赤】持ち（BP1000）を破壊し、同じ系統「空魚」のBP20000も破壊する
    const s = game("x01-e1")
    const armor = put(s, "p2", ARMOR_RED, 1)
    const big = put(s, "p2", KUGYO_BIG, 1)
    const me = put(s, "p1", SD46_X01, 1)
    fireSummonTrigger(s, "p1", me)
    assert(!onField(s, "p2", armor), "X01-e1: 【装甲：赤】持ちも破壊できる")
    assert(!onField(s, "p2", big), "X01-e1: 同じ系統の2体目（BP20000）も破壊できる")

    // 動かない：BP8000以下がいなければ2体目も起きない（空魚の大きい方だけでは破壊されない）
    const s2 = game("x01-e1-none")
    const big2 = put(s2, "p2", KUGYO_BIG, 1)
    const me2 = put(s2, "p1", SD46_X01, 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(onField(s2, "p2", big2), "X01-e1: 1体目が破壊できなければ2体目も破壊されない")

    // 対話：候補に装甲持ちが残り、選んだ1体目の系統で2体目の候補が決まる
    const s3 = game("x01-e1-interactive", true)
    const armor3 = put(s3, "p2", ARMOR_RED, 1)
    const plain3 = put(s3, "p2", VANILLA, 1)
    const big3 = put(s3, "p2", KUGYO_BIG, 1)
    const me3 = put(s3, "p1", SD46_X01, 1)
    fireSummonTrigger(s3, "p1", me3)
    assert(s3.pendingChoice !== null, "X01-e1対話: 1体目の対象選択が出る")
    assert((s3.pendingChoice?.candidates ?? []).includes(armor3.instanceId), "X01-e1対話: 【装甲：赤】持ちが候補に残る")
    assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: armor3.instanceId }) === null, "X01-e1対話: 装甲持ちを選択")
    assert(!onField(s3, "p2", armor3), "X01-e1対話: 選んだ装甲持ちが破壊される")
    if (s3.pendingChoice !== null) {
        assert((s3.pendingChoice.candidates ?? []).includes(big3.instanceId), "X01-e1対話: 2体目の候補は同じ系統")
        assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: big3.instanceId }) === null, "X01-e1対話: 2体目を選択")
    }
    assert(!onField(s3, "p2", big3) && onField(s3, "p2", plain3), "X01-e1対話: 2体目だけ破壊され、系統の違う個体は残る")
}

console.log("=== 2. SD46-X01 e2/e3（【封印】とトラッシュの「Z」回収） ===")
{
    const s = game("x01-e2e3")
    const me = put(s, "p1", SD46_X01, 4) // Lv2（ソウルコアをライフへ置いてもLv2を保つ）
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    s.players.p1.trashCards = [SD46_X01]
    const lifeBefore = s.players.p1.life
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "X01: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X01: アタック宣言")
    assert(s.players.p1.life === lifeBefore + 1, "X01-e2: [ソウルコア]がライフに置かれる")
    assert(s.players.p1.hand.includes(SD46_X01), "X01-e3: トラッシュの「Z」を含むスピリットが手札に戻る")
}

console.log("=== 3. BSC32-005 e1（造兵の数だけ破棄・最大5枚） ===")
{
    const s = game("005-e1")
    const me = put(s, "p1", BSC32_005, 1)
    put(s, "p1", ZOUHEI, 1)
    put(s, "p1", ZOUHEI, 1)
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "005-e1: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "005-e1: アタック宣言")
    assert(s.players.p2.deck.length === deckBefore - 3, "005-e1: 造兵3体（自身含む）ぶん3枚破棄")

    // 上限：造兵が6体いても5枚まで
    const s2 = game("005-e1-max")
    const me2 = put(s2, "p1", BSC32_005, 1)
    for (let i = 0; i < 5; i++) put(s2, "p1", ZOUHEI, 1)
    const deckBefore2 = s2.players.p2.deck.length
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "005-e1上限: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "005-e1上限: アタック宣言")
    assert(s2.players.p2.deck.length === deckBefore2 - 5, "005-e1: 最大5枚まで")
}

console.log("=== 4. BSC32-005 e2（相手のアタック/ブロックで3枚破棄） ===")
{
    // 相手のアタック
    const s = game("005-e2-attack")
    put(s, "p1", BSC32_005, 2) // Lv2
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "005-e2: 相手アタックステップへ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "005-e2: 相手アタック宣言")
    assert(s.players.p2.deck.length === deckBefore - 3, "005-e2: 相手スピリットのアタックで相手デッキ3枚破棄")

    // 自分のアタックでは出ない（e1 の造兵1体ぶんだけ）
    const s2 = game("005-e2-own")
    const me2 = put(s2, "p1", BSC32_005, 2)
    const deckBefore2 = s2.players.p2.deck.length
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "005-e2own: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "005-e2own: アタック宣言")
    assert(s2.players.p2.deck.length === deckBefore2 - 1, "005-e2: 自分のアタックでは e2 は出ない（e1 の1枚だけ）")
}

console.log("=== 5. BSC32-005 e3（F47-32：詩姫5体でコスト制限・重装甲は受けない） ===")
{
    const s = game("005-e3")
    put(s, "p1", BSC32_005, 3) // Lv3・自身も詩姫
    for (let i = 0; i < 4; i++) put(s, "p1", SHIKI, 1)
    s.phase = "attack"
    const cost3 = put(s, "p2", ARMOR_RED, 1) // コスト3・【装甲：赤】（発生源は黄なので装甲では防げない）
    const superYellow = put(s, "p2", SUPER_YELLOW, 1) // コスト3・【重装甲：赤/黄】
    const cost1 = put(s, "p2", VANILLA, 1)
    assert(instCantAttackByOpponentCost(s, "p2", cost3) === true, "005-e3: コスト3はアタックできない")
    assert(instCantBlockByCost(s, cost3) === true, "005-e3: コスト3はブロックできない")
    assert(instCantAttackByOpponentCost(s, "p2", superYellow) === false, "005-e3: 【重装甲：黄】は制限を受けない（Q12234）")
    assert(instCantBlockByCost(s, superYellow) === false, "005-e3: 【重装甲：黄】はブロック制限も受けない")
    assert(instCantAttackByOpponentCost(s, "p2", cost1) === false, "005-e3: コスト1は制限なし")

    // 詩姫4体では制限が掛からない
    const s2 = game("005-e3-four")
    put(s2, "p1", BSC32_005, 3)
    for (let i = 0; i < 3; i++) put(s2, "p1", SHIKI, 1)
    s2.phase = "attack"
    const cost3b = put(s2, "p2", ARMOR_RED, 1)
    assert(instCantAttackByOpponentCost(s2, "p2", cost3b) === false, "005-e3: 詩姫4体では制限なし")
}

console.log("=== 5b. ブロック時の効果（BSC32-005 e1b・e2b、BSC32-008 e3b） ===")
{
    // 005 がブロック：造兵1体（自身）ぶん1枚。Lv1 なので e2（相手のアタックで3枚）は出ない
    const s = game("005-e1b-block")
    const me = put(s, "p1", BSC32_005, 1)
    const atk = put(s, "p2", VANILLA, 1)
    const before = s.players.p2.deck.length
    blockAndResolve(s, "p2", atk, me)
    assert(s.players.p2.deck.length === before - 1, "005-e1b: ブロック時も造兵の数だけ破棄")

    // Lv2 の 005 がいて、自分の別のスピリットのアタックを相手がブロック：3枚
    const s2 = game("005-e2b-block")
    put(s2, "p1", BSC32_005, 2)
    const mine = put(s2, "p1", VANILLA, 1)
    const blocker = put(s2, "p2", VANILLA, 2)
    const before2 = s2.players.p2.deck.length
    blockAndResolve(s2, "p1", mine, blocker)
    assert(s2.players.p2.deck.length === before2 - 3, "005-e2b: 相手のブロックで3枚破棄")

    // Lv2 の 008 がブロック：1枚ドロー（非対話は先頭の選択肢）
    const s3 = game("008-e3b-block")
    const chu = put(s3, "p1", BSC32_008, 3)
    const atk3 = put(s3, "p2", VANILLA, 1)
    blockAndResolve(s3, "p2", atk3, chu)
    assert(s3.players.p1.hand.length === 1, "008-e3b: ブロック時に1枚ドロー")
}

console.log("=== 6. BSC32-008 e2（F47-34：ソウルコアがある間、相手によって破壊されない） ===")
{
    // 相手の効果破壊
    const s = game("008-e2-effect")
    const me = put(s, "p1", BSC32_008, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    me.soulCoreOn = true
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["purple"], "magic")
    assert(onField(s, "p1", me), "008-e2: ソウルコアがあれば相手の効果で破壊されない")

    // バトルのBP比較（Lv1 BP4000 どうしの相打ち）
    const battleWith = (seed: string, soul: boolean): { s: GameState; me: ReturnType<typeof createInstance>; attacker: ReturnType<typeof createInstance> } => {
        const b = game(seed)
        const mine = put(b, "p1", BSC32_008, 1)
        if (soul) {
            b.players.p1.soulCore = { zone: "instance", instanceId: mine.instanceId }
            mine.soulCoreOn = true
        }
        const atk = put(b, "p2", VANILLA, 3)
        blockAndResolve(b, "p2", atk, mine)
        return { s: b, me: mine, attacker: atk }
    }
    const { s: s2, me: me2, attacker } = battleWith("008-e2-battle", true)
    assert(!onField(s2, "p2", attacker), "008-e2: 相打ちで相手は破壊された（バトルが解決した）")
    assert(onField(s2, "p1", me2), "008-e2: ソウルコアがあればバトルのBP比較でも破壊されない（Q12243）")
    const noSoul = battleWith("008-e2-battle-nosoul", false)
    assert(!onField(noSoul.s, "p1", noSoul.me), "008-e2: ソウルコアが無ければ相打ちで破壊される")

    // ソウルコアが無ければ破壊される／自分の効果破壊は防がない
    const s3 = game("008-e2-none")
    const me3 = put(s3, "p1", BSC32_008, 1)
    resolveAction(s3, "p2", null, { type: "destroy", count: 1 }, undefined, ["purple"], "magic")
    assert(!onField(s3, "p1", me3), "008-e2: ソウルコアが無ければ相手の効果で破壊される")
    const s4 = game("008-e2-own")
    const me4 = put(s4, "p1", BSC32_008, 1)
    s4.players.p1.soulCore = { zone: "instance", instanceId: me4.instanceId }
    me4.soulCoreOn = true
    resolveAction(s4, "p1", null, { type: "destroy", count: 1, side: "own" }, undefined, ["yellow"], "magic")
    assert(!onField(s4, "p1", me4), "008-e2: 自分の効果による破壊は防がない")
}

console.log("=== 7. BSC32-008 e1/e3（Sバースト召喚・アタック時の二択） ===")
{
    const s = game("008-e1")
    placeBurst(s, "p1", BSC32_008)
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "008-e1: 相手アタックステップへ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "008-e1: 相手アタック宣言")
    // バースト発動確認が出たら受ける
    for (let i = 0; i < 4 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options !== undefined) {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.candidates !== undefined && pc.candidates.length > 0) {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BSC32_008), "008-e1: Sバーストでコストを支払わずに召喚される")

    // e3 二択（対話）：ドローを選ぶ／コアを置くを選ぶ
    const s2 = game("008-e3-draw", true)
    const me2 = put(s2, "p1", BSC32_008, 3) // Lv2
    const handBefore = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "008-e3: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "008-e3: アタック宣言")
    assert(s2.pendingChoice?.kind === "option", "008-e3: 二択の選択が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "デッキから1枚ドローする" }) === null, "008-e3: ドローを選択")
    assert(s2.players.p1.hand.length === handBefore + 1, "008-e3: 1枚ドローした")

    const s3 = game("008-e3-core", true)
    const me3 = put(s3, "p1", BSC32_008, 3)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "008-e3core: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "008-e3core: アタック宣言")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "ボイドからコア1個をこのスピリットに置く" }) === null, "008-e3: コアを置くを選択")
    assert(me3.cores === 4, "008-e3: ボイドからコア1個が置かれた")
}

console.log("=== 8. BSC33-009 e2/e4（冬の装いは相手スピリット/ネクサス効果を受けない・アタック時バウンス） ===")
{
    const s = game("009-e2")
    put(s, "p1", BSC33_009, 1)
    const fuyu = put(s, "p1", FUYU, 1)
    const oppSpirit = put(s, "p2", VANILLA, 1)
    // 相手スピリットの効果（発生源あり）では破壊されない
    resolveAction(s, "p2", oppSpirit, { type: "destroy", count: 1, filter: { nameContains: "ラビィ" } })
    assert(onField(s, "p1", fuyu), "009-e2: 相手スピリットの効果を受けない")
    // 相手マジックの効果は受ける
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { nameContains: "ラビィ" } }, undefined, ["yellow"], "magic")
    assert(!onField(s, "p1", fuyu), "009-e2: 相手マジックの効果は受ける")

    const s2 = game("009-e4")
    const me2 = put(s2, "p1", BSC33_009, 2) // Lv2
    const opp2 = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "009-e4: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "009-e4: アタック宣言")
    assert(!onField(s2, "p2", opp2) && s2.players.p2.hand.includes(VANILLA), "009-e4: 相手スピリット1体が手札に戻る")
}

console.log("=== 9. BSC33-009 e3（F47-32：4チーム以上で相手は回復できない・重装甲は回復できる） ===")
{
    const s = game("009-e3")
    put(s, "p1", BSC33_009, 1) // アブソリューツ
    put(s, "p1", BSC33_017, 1) // トワイライトゴシック
    put(s, "p1", SHIKI, 1) // レジェンドール
    put(s, "p1", FUYU, 1) // シャイニーハーツ
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    const superYellow = put(s, "p2", SUPER_YELLOW, 1)
    superYellow.isRested = true
    assert(refreshBlocked(s, "p2", opp, "magic") === true, "009-e3: 4チーム以上で相手は効果で回復できない")
    assert(refreshBlocked(s, "p2", superYellow, "magic") === false, "009-e3: 【重装甲：黄】は回復できる（Q12256）")

    // 3チームでは制限なし
    const s2 = game("009-e3-three")
    put(s2, "p1", BSC33_009, 1)
    put(s2, "p1", BSC33_017, 1)
    put(s2, "p1", SHIKI, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    opp2.isRested = true
    assert(refreshBlocked(s2, "p2", opp2, "magic") === false, "009-e3: 3チームでは制限なし")
}

console.log("=== 10. BSC33-017 e2/e3（戻らない・F47-41 【歌】配置で回復） ===")
{
    const s = game("017-e2")
    put(s, "p1", BSC33_017, 1)
    const fuyu = put(s, "p1", FUYU, 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { nameContains: "冬の装い" } }, undefined, ["yellow"], "magic")
    assert(onField(s, "p1", fuyu), "017-e2: 相手の効果で手札に戻らない")

    // 動く：アタックステップ中に【歌】マジックを自分のフィールドに置くと冬の装い1体が回復
    const s2 = game("017-e3")
    put(s2, "p1", BSC33_017, 2) // Lv2
    const fuyu2 = put(s2, "p1", FUYU, 1)
    fuyu2.isRested = true
    s2.phase = "attack"
    s2.players.p1.hand = [UTA]
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic", typeTag: "歌" } })
    assert(Boolean(fuyu2.isRested) === false, "017-e3: 【歌】を置いたとき冬の装い1体が回復する")

    // 動かない：アタックステップ以外では発揮しない
    const s3 = game("017-e3-main")
    put(s3, "p1", BSC33_017, 2)
    const fuyu3 = put(s3, "p1", FUYU, 1)
    fuyu3.isRested = true
    s3.phase = "main"
    s3.players.p1.hand = [UTA]
    resolveAction(s3, "p1", null, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic", typeTag: "歌" } })
    assert(fuyu3.isRested === true, "017-e3: アタックステップ以外では回復しない")

    // 動かない：【歌】でないマジックでは発揮しない
    const s4 = game("017-e3-notuta")
    put(s4, "p1", BSC33_017, 2)
    const fuyu4 = put(s4, "p1", FUYU, 1)
    fuyu4.isRested = true
    s4.phase = "attack"
    s4.players.p1.hand = [SILENT_WALL]
    resolveAction(s4, "p1", null, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic" } })
    assert(fuyu4.isRested === true, "017-e3: 【歌】でないマジックでは回復しない")
}

console.log("=== 11. BSC33-019 e2（F47-42：相手によって離れたとき手札/セット中のバースト発動） ===")
{
    // 手札のバースト
    const s = game("019-e2-hand")
    const me = put(s, "p1", BSC33_019, 1)
    s.players.p1.hand = [BERU_BURST]
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BERU_BURST), "019-e2: 手札の「ベルゼリア・ビート」のバーストが発動し召喚される")

    // セット中のバースト
    const s2 = game("019-e2-set")
    const me2 = put(s2, "p1", BSC33_019, 1)
    placeBurst(s2, "p1", BERU_BURST)
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === BERU_BURST), "019-e2: セットしている「ベルゼリア・ビート」のバーストが発動し召喚される")

    // 両方あるときは発動元を選べる（対話）
    const s3 = game("019-e2-both", true)
    const me3 = put(s3, "p1", BSC33_019, 1)
    s3.players.p1.hand = [BERU_BURST]
    placeBurst(s3, "p1", BERU_BURST)
    destroySpirit(s3, "p1", me3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    // 誘発の確認・発動元の選択を順に答える
    for (let i = 0; i < 6 && s3.pendingChoice !== null; i++) {
        const pc = s3.pendingChoice
        if (pc.kind === "option" && pc.options !== undefined) {
            const opt = pc.options.find((o) => o.includes("セット")) ?? pc.options[0]!
            handleAction(s3, pc.pid, { type: "resolveChoice", option: opt })
        } else if (pc.candidates !== undefined && pc.candidates.length > 0) {
            handleAction(s3, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === BERU_BURST), "019-e2対話: 発動元を選んでバーストが発動する")

    // 自分の効果で離れたときは発動しない
    const s4 = game("019-e2-own")
    const me4 = put(s4, "p1", BSC33_019, 1)
    s4.players.p1.hand = [BERU_BURST]
    destroySpirit(s4, "p1", me4.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!s4.players.p1.field.spirits.some((sp) => sp.cardId === BERU_BURST), "019-e2: 自分の効果で離れたときは発動しない")
    assert(s4.players.p1.hand.includes(BERU_BURST), "019-e2: 手札のバーストは残る")
}

console.log("=== 12. BSC33-019 e3（アタック時、相手スピリットのコア1個をリザーブへ） ===")
{
    const s = game("019-e3")
    const me = put(s, "p1", BSC33_019, 2) // Lv2
    const opp = put(s, "p2", VANILLA, 3)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "019-e3: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "019-e3: アタック宣言")
    assert(opp.cores === 2 && s.players.p2.reserve === reserveBefore + 1, "019-e3: 相手スピリットのコア1個が相手リザーブへ")
}

console.log("=== 13. BSC33-054 e1/e2（冬の装いBP+2000・4体以上でアタックステップ終了不可） ===")
{
    const s = game("054-e1")
    put(s, "p1", BSC33_054, 0) // Lv1
    const fuyu = put(s, "p1", FUYU, 1)
    const plain = put(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", fuyu) === getCard(FUYU).levels[0]!.bp + 2000, "054-e1: 冬の装いはBP+2000")
    assert(effectiveBp(s, "p1", plain) === getCard(VANILLA).levels[0]!.bp, "054-e1: 冬の装いでないスピリットは上がらない")

    // 動く：Lv2・冬の装い4体・自分のアタックステップ中は相手の終了効果が働かない
    const s2 = game("054-e2")
    put(s2, "p1", BSC33_054, 3) // Lv2
    const attacker = put(s2, "p1", BSC33_009, 1)
    put(s2, "p1", BSC33_017, 1)
    put(s2, "p1", FUYU, 1)
    put(s2, "p1", FUYU, 1)
    s2.players.p2.hand = [SILENT_WALL]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "054-e2: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "054-e2: アタック宣言")
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "054-e2: 相手サイレントウォール使用")
    assert(!s2.endAttackStepAfterBattle, "054-e2: 冬の装い4体以上では終了フラグが立たない")

    // 動かない：冬の装い3体では終了する
    const s3 = game("054-e2-three")
    put(s3, "p1", BSC33_054, 3)
    const attacker3 = put(s3, "p1", BSC33_009, 1)
    put(s3, "p1", BSC33_017, 1)
    put(s3, "p1", FUYU, 1)
    s3.players.p2.hand = [SILENT_WALL]
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "054-e2three: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId }) === null, "054-e2three: アタック宣言")
    assert(handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "054-e2three: 相手サイレントウォール使用")
    assert(Boolean(s3.endAttackStepAfterBattle) === true, "054-e2: 冬の装い3体では終了フラグが立つ")
}

console.log("=== 14. BSC33-RV001（F46-16 戻り・入れ替え不可／フラッシュでアタックステップ終了＋場に置く） ===")
{
    // トラッシュ・手元からお互いの効果で手札に戻らない
    const s = game("rv001-e1")
    s.players.p1.trashCards = [BSC33_RV001, VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 2 }, undefined, ["yellow"], "magic")
    assert(s.players.p1.trashCards.includes(BSC33_RV001) && !s.players.p1.hand.includes(BSC33_RV001), "RV001-e1: トラッシュから手札に戻らない")
    assert(s.players.p1.hand.includes(VANILLA), "RV001-e1対照: 通常カードはトラッシュから手札に戻る")
    s.players.p1.tegamoto = [BSC33_RV001]
    resolveAction(s, "p2", null, { type: "moveCards", from: "tegamoto", dest: "hand", count: 1, side: "opponent" }, undefined, ["yellow"], "magic")
    assert(s.players.p1.tegamoto.includes(BSC33_RV001), "RV001-e1: 手元からも手札に戻らない")

    // 動く：詩姫がいるバトルでフラッシュ使用→バトル終了時にアタックステップ終了
    const s2 = game("rv001-e3")
    const attacker = put(s2, "p1", SHIKI, 1)
    s2.players.p1.hand = [BSC33_RV001]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "RV001-e3: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "RV001-e3: アタック宣言")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "RV001-e3: 相手フラッシュパス")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "RV001-e3: フラッシュ使用")
    assert(Boolean(s2.endAttackStepAfterBattle) === true, "RV001-e3: バトル終了時のアタックステップ終了が予約される")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "RV001-e3: フラッシュパス2")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "RV001-e3: フラッシュパス3")
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "RV001-e3: ライフで受ける")
    if (s2.pendingChoice !== null) {
        const pc = s2.pendingChoice
        if (pc.kind === "option" && pc.options !== undefined) handleAction(s2, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
    }
    assert(s2.phase !== "attack", "RV001-e3: 詩姫がいるのでバトル終了でアタックステップが終了する")

    // 動かない：詩姫が場にもトラッシュにもいなければ終了しない
    const s3 = game("rv001-e3-none")
    const attacker3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [BSC33_RV001]
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "RV001-e3none: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId }) === null, "RV001-e3none: アタック宣言")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "RV001-e3none: 相手フラッシュパス")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "RV001-e3none: フラッシュ使用")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "RV001-e3none: フラッシュパス2")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "RV001-e3none: フラッシュパス3")
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "RV001-e3none: ライフで受ける")
    if (s3.pendingChoice !== null) {
        const pc = s3.pendingChoice
        if (pc.kind === "option" && pc.options !== undefined) handleAction(s3, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
    }
    assert(s3.phase === "attack", "RV001-e3: 詩姫がいなければバトル終了後もアタックステップは続く")
}

console.log("すべてのチェックに合格しました 🎉（part2029）")
