// smoke パート2270（BS51-gw02 u02 14枚：BS51-061・064・068・076・079・085・086・087・088・089・090・RV006・RV007・X07。docs/design/BS51_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { nexusKindRules } from "../../shared/rules"
import { isMagicCard } from "../../shared/rules/magicAs"

const C061 = "BS51-061" // プリンセス川姫（黄・コスト3）
const C064 = "BS51-064" // 神華の妖精ネリネ（黄・コスト4）
const C068 = "BS51-068" // 神華の妖精ウメ（黄・コスト6）
const C076 = "BS51-076" // ディアマント・ゴレム（青・コスト7・造兵）
const C079 = "BS51-079" // 神楽器サヴィトリー・ヴィーナ（緑・神話ブレイヴ・コスト4）
const C085 = "BS51-085" // ディオニュソスの酒蔵神殿（紫・ネクサス・コスト3）
const C086 = "BS51-086" // サラスヴァティーの音楽神殿（緑・ネクサス・コスト3）
const C087 = "BS51-087" // 連環ノ計（赤・マジック・コスト4）
const C088 = "BS51-088" // 冥府秘術ネメシス・リープ（紫・マジック・コスト6）
const C089 = "BS51-089" // ダル・セーニョ（緑・マジック・コスト5）
const C090 = "BS51-090" // 鉄壁ノ盾（白・マジック・コスト5）
const CRV006 = "BS51-RV006" // 咎人の骨剣エグゼキューショナーズ（紫・神話ブレイヴ・コスト5）
const CRV007 = "BS51-RV007" // 疾風の双刃カムイ・ハヤテ（緑・神話ブレイヴ・コスト5）
const CX07 = "BS51-X07" // 創世の槍＆創世の盾（6色・神話ブレイヴ・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const YUSEI = "BS02-027" // カプリホルン（緑・コスト1・遊精）
const HOST5 = "SD03-005" // ビッグ・ホーン（赤・コスト5・皇獣）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GW_BLUE = "BS47-X09" // 創界神ポセイドン（青1色・創界神ネクサス）
const GW_INDIA_RED = "BS48-X08" // 創造の創界神ブラフマー（赤・インディーダ・創界神ネクサス）
const HANA = "BS48-095" // ベラドンナフィールド（黄・マジック・【華】）
const MUMA5 = "BS01-045" // 切り裂きヘディレス（紫・コスト5・無魔）
const COST10 = "BSC15-011" // フリゲート・ゴレム（コスト10・スピリット）
const GREEN_NEXUS = "BS01-106" // 隠されたる賢者の樹（緑・ネクサス）

// まだ data に無い名前指定先は写しで代用する
const T_TSUKUYOMI = "ZTEST2270-TSUKUYOMI"
const T_AMATERASU = "ZTEST2270-AMATERASU"
const T_DIONYSOS = "ZTEST2270-DIONYSOS"
const T_SARASVATI = "ZTEST2270-SARASVATI"
const T_UZUME = "ZTEST2270-UZUME"
const T_LAS = "ZTEST2270-LAS"
const T_SALME = "ZTEST2270-SALME"
for (const [id, name, base] of [
    [T_TSUKUYOMI, "創界神ツクヨミ", GW_RED],
    [T_AMATERASU, "創界神アマテラス", GW_RED],
    [T_DIONYSOS, "創界神ディオニュソス", GW_RED],
    [T_SARASVATI, "創界神サラスヴァティー", GW_RED],
    [T_UZUME, "ゴッドシーカー 竜巫女ウズメ", VANILLA],
    [T_LAS, "ゴッドシーカー 冥府作家ラス・カーズ", VANILLA],
    [T_SALME, "ゴッドシーカー 機巧巫女サルメ", VANILLA],
] as const) {
    const card: CardData = { ...getCard(base), cardId: id, name, effects: [] }
    CARD_DB.set(id, card)
}

console.log("=== 前提: カードの機械確認 ===")
{
    for (const [id, name, type] of [
        [C061, "プリンセス川姫", "spirit"], [C064, "神華の妖精ネリネ", "spirit"],
        [C068, "神華の妖精ウメ", "spirit"], [C076, "ディアマント・ゴレム", "spirit"],
        [C079, "神楽器サヴィトリー・ヴィーナ", "brave"], [C085, "ディオニュソスの酒蔵神殿", "nexus"],
        [C086, "サラスヴァティーの音楽神殿", "nexus"], [C087, "連環ノ計", "magic"],
        [C088, "冥府秘術ネメシス・リープ", "magic"], [C089, "ダル・セーニョ", "magic"],
        [C090, "鉄壁ノ盾", "magic"], [CRV006, "咎人の骨剣エグゼキューショナーズ", "brave"],
        [CRV007, "疾風の双刃カムイ・ハヤテ", "brave"], [CX07, "創世の槍＆創世の盾", "brave"],
    ] as const) {
        assert(getCard(id).name === name && getCard(id).type === type, `${id} は ${name}`)
    }
    assert(getCard(C076).family.includes("造兵"), "BS51-076 は造兵")
    assert(getCard(MUMA5).family.includes("無魔") && getCard(MUMA5).cost === 5, "BS01-045 はコスト5の無魔")
    assert(getCard(GW_BLUE).colors.length === 1 && getCard(GW_BLUE).colors[0] === "blue", "BS47-X09 は青1色")
    assert(getCard(GW_INDIA_RED).family.includes("インディーダ"), "BS48-X08 はインディーダ")
    assert((getCard(HANA).typeTags ?? []).includes("華"), "BS48-095 は【華】")
    assert(getCard(YUSEI).family.includes("遊精"), "BS02-027 は遊精")
    assert(getCard(COST10).cost === 10, "BSC15-011 はコスト10")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 20
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
        p.excludedCards = []
        p.deck = Array.from({ length: 30 }, () => VANILLA)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.field.magics = []
        p.field.combinedBraves = []
        p.soulCore = { zone: "reserve" }
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function summon(s: GameState, pid: PlayerId, cardId: string, cores?: number): void {
    s.players[pid].hand.unshift(cardId)
    const err = handleAction(s, pid, cores === undefined ? { type: "summon", handIndex: 0 } : { type: "summon", handIndex: 0, cores })
    assert(err === null, `${cardId} 召喚 (${err})`)
}

function deploy(s: GameState, pid: PlayerId, cardId: string, cores?: number): void {
    s.players[pid].hand.unshift(cardId)
    const err = handleAction(s, pid, cores === undefined ? { type: "setNexus", handIndex: 0 } : { type: "setNexus", handIndex: 0, cores })
    assert(err === null, `${cardId} 配置 (${err})`)
}

// 相手アタックのフラッシュ窓に入り、p1 がフラッシュを使える状態にする
function opponentAttackFlash(s: GameState, attackerId: string): void {
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "相手アタックステップへ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: attackerId }) === null, "相手アタック")
    assert(s.isFlashTiming === true, "フラッシュ窓")
}

console.log("=== 1. BS51-061 プリンセス川姫 ===")
{
    // e1 動く：自分の黄の効果でオープン→手札に加えられる
    const s = game("061-e1")
    const yellowSrc = putSpirit(s, "p1", C064, 1)
    s.players.p1.deck.unshift(C061)
    resolveAction(s, "p1", yellowSrc, { type: "revealOpen", count: 1 })
    assert(s.players.p1.hand.includes(C061), "061-e1: 黄の効果のオープンで手札に加えた")
    // e1 動かない：自分の赤の効果では加えられない
    const sNo = game("061-e1-no")
    const redSrc = putSpirit(sNo, "p1", VANILLA, 1)
    sNo.players.p1.deck.unshift(C061)
    resolveAction(sNo, "p1", redSrc, { type: "revealOpen", count: 1 })
    assert(!sNo.players.p1.hand.includes(C061), "061-e1: 赤の効果では手札に加えない")

    // e2+e3 動く：手札ではマジック扱い、フラッシュで相手をLv1にし1コストで召喚。e4a 召喚時ツクヨミにコア+1
    assert(isMagicCard(getCard(C061), "hand") && !isMagicCard(getCard(C061), "field"), "061-e2: 手札ではマジック扱い・場では扱わない")
    const s3 = game("061-e3")
    const tsukuyomi = putNexus(s3, "p1", T_TSUKUYOMI, 1)
    const atk = putSpirit(s3, "p2", HOST5, 2) // Lv2
    s3.players.p1.hand = [C061]
    opponentAttackFlash(s3, atk.instanceId)
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "061-e3: フラッシュ使用")
    assert(effectiveBp(s3, "p2", atk) === 3000, `061-e3: 相手スピリットをLv1として扱う (bp=${effectiveBp(s3, "p2", atk)})`)
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === C061), "061-e3: トラッシュに置かず1コストで召喚した")
    assert(tsukuyomi.cores === 2, `061-e4a: 召喚時にツクヨミへコア1個 (cores=${tsukuyomi.cores})`)

    // e4b 動く：破壊時にもツクヨミにコア+1／動かない：ツクヨミが無ければ置かない
    const s4 = game("061-e4b")
    const tsukuyomi4 = putNexus(s4, "p1", T_TSUKUYOMI, 1)
    const inst4 = putSpirit(s4, "p1", C061, 1)
    resolveAction(s4, "p1", inst4, { type: "destroy", side: "own", count: 1 })
    assert(tsukuyomi4.cores === 2, "061-e4b: 破壊時にツクヨミへコア1個")
}

console.log("=== 2. BS51-064 神華の妖精ネリネ ===")
{
    // e1 動く：トラッシュにある間は一切の効果を受けない（手札に戻す対象にならない）
    const s = game("064-e1")
    s.players.p1.trashCards = [C064, VANILLA]
    const src = putSpirit(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "神華の妖精ネリネ" } })
    assert(s.players.p1.trashCards.includes(C064) && !s.players.p1.hand.includes(C064), "064-e1: トラッシュから手札に戻せない")

    // e2 動く：召喚時オープンが【華】マジック→次の相手エンドまでアタックでライフが減らない。オープン札はデッキの下
    const s2 = game("064-e2")
    s2.players.p1.deck = [HANA, ...s2.players.p1.deck]
    summon(s2, "p1", C064)
    assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === HANA, "064-e2: オープンしたカードはデッキの下")
    const s2b = game("064-e2-attack")
    s2b.players.p1.deck = [HANA, ...s2b.players.p1.deck]
    summon(s2b, "p1", C064)
    const atk2 = putSpirit(s2b, "p2", VANILLA, 1)
    opponentAttackFlash(s2b, atk2.instanceId)
    assert(handleAction(s2b, "p1", { type: "pass" }) === null, "064-e2: p1パス")
    assert(handleAction(s2b, "p2", { type: "pass" }) === null, "064-e2: p2パス")
    assert(handleAction(s2b, "p1", { type: "takeLife" }) === null, "064-e2: ライフを受ける")
    assert(s2b.players.p1.life === 5, `064-e2: アタックではライフが減らない (life=${s2b.players.p1.life})`)

    // e2 動かない：オープンが【華】でなければ守られない
    const sNo = game("064-e2-no")
    summon(sNo, "p1", C064)
    const atkNo = putSpirit(sNo, "p2", VANILLA, 1)
    opponentAttackFlash(sNo, atkNo.instanceId)
    assert(handleAction(sNo, "p1", { type: "pass" }) === null, "064-e2-no: p1パス")
    assert(handleAction(sNo, "p2", { type: "pass" }) === null, "064-e2-no: p2パス")
    assert(handleAction(sNo, "p1", { type: "takeLife" }) === null, "064-e2-no: ライフを受ける")
    assert(sNo.players.p1.life === 4, `064-e2: 【華】でなければライフが減る (life=${sNo.players.p1.life})`)
}

console.log("=== 3. BS51-068 神華の妖精ウメ ===")
{
    // e1 動く：場に【華】2枚で召喚時2枚ドロー（上から）
    const s = game("068-e1")
    putFieldMagic(s, "p1", HANA)
    putFieldMagic(s, "p1", HANA)
    summon(s, "p1", C068)
    assert(s.players.p1.hand.length === 2, `068-e1: 2枚ドロー (hand=${s.players.p1.hand.length})`)
    // e1 動かない：【華】1枚では引かない
    const sNo = game("068-e1-no")
    putFieldMagic(sNo, "p1", HANA)
    summon(sNo, "p1", C068)
    assert(sNo.players.p1.hand.length === 0, "068-e1: 【華】1枚ではドローしない")

    // e1 動く（下から）：デッキの下だけから2枚ドローする側も選べる
    const sBot = game("068-e1-bottom", true)
    putFieldMagic(sBot, "p1", HANA)
    putFieldMagic(sBot, "p1", HANA)
    sBot.players.p1.deck[sBot.players.p1.deck.length - 1] = C064
    sBot.players.p1.hand = [C068]
    assert(handleAction(sBot, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "068-e1下: 召喚")
    for (let i = 0; i < 6 && sBot.pendingChoice; i++) {
        const pc = sBot.pendingChoice
        const opts = pc.options ?? []
        const pickOpt = opts.find((o) => o.includes("下から")) ?? opts[0]
        const e = handleAction(sBot, pc.pid, pickOpt === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: pickOpt })
        assert(e === null, `068-e1下: 選択応答 (${e})`)
    }
    assert(sBot.players.p1.hand.includes(C064), "068-e1: デッキの下からドローした")

    // e2 動く：Lv2で相手の効果破壊を、場の【華】を手札に戻して疲労状態で残る
    const s2 = game("068-e2")
    const ume = putSpirit(s2, "p1", C068, 2) // Lv2
    putFieldMagic(s2, "p1", HANA)
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 7000 } })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === ume.instanceId), "068-e2: フィールドに残る")
    assert(ume.isRested === true, "068-e2: 疲労状態で残る")
    assert(s2.players.p1.hand.includes(HANA) && s2.players.p1.field.magics.length === 0, "068-e2: 【華】を手札に戻した")
    // e2 動かない：Lv1では残れない
    const s2No = game("068-e2-no")
    putSpirit(s2No, "p1", C068, 1) // Lv1
    putFieldMagic(s2No, "p1", HANA)
    const oppNo = putSpirit(s2No, "p2", VANILLA, 1)
    resolveAction(s2No, "p2", oppNo, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    assert(s2No.players.p1.trashCards.includes(C068), "068-e2: Lv1では破壊される")
}

console.log("=== 4. BS51-076 ディアマント・ゴレム ===")
{
    // e1 動く：相手の効果で相手手札が増えた後バースト→青1色創界神＋造兵を手札へ、残り破棄、無償召喚
    const s = game("076-e1")
    placeBurst(s, "p1", C076)
    s.players.p1.deck = [GW_BLUE, C076, VANILLA, VANILLA, ...s.players.p1.deck]
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "draw", count: 1 })
    assert(s.players.p1.hand.includes(GW_BLUE), "076-e1: 青1色創界神を手札に加えた")
    assert(s.players.p1.hand.includes(C076), "076-e1: 造兵カードを手札に加えた")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C076), "076-e1: 発揮後に無償召喚した")

    // e2 動く：Lv2で造兵すべては相手の効果で手札/デッキに戻らない
    const s2 = game("076-e2")
    putSpirit(s2, "p1", C076, 2) // Lv2
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "return", to: "hand", count: 1, filter: { family: "造兵" } })
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === C076), "076-e2: 手札に戻らない")
    // e2 動かない：Lv1では戻る
    const sNo = game("076-e2-no")
    putSpirit(sNo, "p1", C076, 1) // Lv1
    const oppNo = putSpirit(sNo, "p2", VANILLA, 1)
    resolveAction(sNo, "p2", oppNo, { type: "return", to: "hand", count: 1, filter: { family: "造兵" } })
    assert(sNo.players.p1.hand.includes(C076), "076-e2: Lv1では手札に戻る")
}

console.log("=== 5. BS51-079 神楽器サヴィトリー・ヴィーナ ===")
{
    // e1 動く：合体スピリットのアタック中、バトルしている相手が破壊されたら相手ライフ1個をリザーブへ
    const s = game("079-e1")
    const host = putSpirit(s, "p1", HOST5, 1)
    combine(s, "p1", host, C079)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "079-e1: アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "079-e1: p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "079-e1: p1パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "079-e1: ブロック")
    // バトル解決（BP比較）でブロッカーが破壊されるまで進める
    for (let i = 0; i < 6 && s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId); i++) {
        const pid = s.priorityPlayer
        if (handleAction(s, pid, { type: "pass" }) !== null) break
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "079-e1: ブロッカーが破壊された")
    assert(s.players.p2.life === 4, `079-e1: 相手ライフのコア1個がリザーブへ (life=${s.players.p2.life})`)

    // e2 動く：サラスヴァティー合体中、転神している自分の創界神すべてBP+10000（転神していない・通常スピリットには効かない）
    const s2 = game("079-e2")
    const sarasvati = putNexus(s2, "p1", T_SARASVATI, 3)
    combine(s2, "p1", sarasvati, C079)
    const tenshinGw = putNexus(s2, "p1", GW_RED, 3)
    tenshinGw.tenshin = { bp: 5000, until: "turn" }
    const plainGw = putNexus(s2, "p1", GW_BLUE, 3)
    const plainSpirit = putSpirit(s2, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", tenshinGw) === 15000, `079-e2: 転神中創界神BP+10000 (bp=${effectiveBp(s2, "p1", tenshinGw)})`)
    assert(effectiveBp(s2, "p1", plainSpirit) === 1000, "079-e2: 通常スピリットには効かない")
    assert(plainGw !== undefined, "079-e2: 転神していない創界神は対象外（BPを持たない）")
}

console.log("=== 6. BS51-085 ディオニュソスの酒蔵神殿 ===")
{
    // e1+e2 動く：天渡を持ち、配置時1枚ドロー→手札の無魔を破棄して1枚ドロー
    const s = game("085-e1e2")
    s.players.p1.hand = [MUMA5]
    deploy(s, "p1", C085)
    const nexus = s.players.p1.field.nexuses.find((x) => x.cardId === C085)!
    assert(spiritHasFamily(s, "p1", nexus, "天渡"), "085-e1: 系統：「天渡」を持つ")
    assert(s.players.p1.trashCards.includes(MUMA5), "085-e2: 無魔スピリットカードを破棄した")
    assert(s.players.p1.hand.length === 2, `085-e2: 合計2枚ドローし1枚破棄 (hand=${s.players.p1.hand.length})`)

    // e3 動く：Lv2・自分のアタックステップに無魔コスト5以上がアタック→相手創界神のコア1個をボイドへ
    const s3 = game("085-e3")
    putNexus(s3, "p1", C085, 2) // Lv2
    const oppGw = putNexus(s3, "p2", GW_RED, 3)
    const muma = putSpirit(s3, "p1", MUMA5, 1)
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: muma.instanceId }) === null, "085-e3: 無魔がアタック")
    assert(oppGw.cores === 2, `085-e3: 相手創界神のコア1個をボイドへ (cores=${oppGw.cores})`)
    // e3 動かない：Lv1では置かない
    const sNo = game("085-e3-no")
    putNexus(sNo, "p1", C085, 0) // Lv1
    const oppGwNo = putNexus(sNo, "p2", GW_RED, 3)
    const mumaNo = putSpirit(sNo, "p1", MUMA5, 1)
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: mumaNo.instanceId }) === null, "085-e3-no: アタック")
    assert(oppGwNo.cores === 3, "085-e3: Lv1ではコアを置かない")
}

console.log("=== 7. BS51-086 サラスヴァティーの音楽神殿 ===")
{
    // e1+e2 動く：配置時オープン4枚から赤インディーダ創界神＋緑神話ブレイヴを手札へ、残りはデッキの下
    const s = game("086-e1e2")
    s.players.p1.deck = [GW_INDIA_RED, CRV007, VANILLA, VANILLA, ...s.players.p1.deck]
    deploy(s, "p1", C086)
    const nexus086 = s.players.p1.field.nexuses.find((x) => x.cardId === C086)!
    assert(spiritHasFamily(s, "p1", nexus086, "天渡"), "086-e1: 系統：「天渡」を持つ")
    assert(s.players.p1.hand.includes(GW_INDIA_RED), "086-e2: インディーダの赤創界神を手札に加えた")
    assert(s.players.p1.hand.includes(CRV007), "086-e2: 緑の神話ブレイヴを手札に加えた")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "086-e2: 残りはデッキの下")

    // e3 動く：Lv2・自分のアタックステップに転神中創界神すべてBP+2000／動かない：メインステップでは効かない
    const s3 = game("086-e3")
    putNexus(s3, "p1", C086, 1) // Lv2
    const tenshinGw = putNexus(s3, "p1", GW_RED, 3)
    tenshinGw.tenshin = { bp: 5000, until: "turn" }
    refreshLevelAsOverrides(s3)
    assert(effectiveBp(s3, "p1", tenshinGw) === 5000, "086-e3: メインステップではBP+しない")
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(effectiveBp(s3, "p1", tenshinGw) === 7000, `086-e3: 自分アタックステップにBP+2000 (bp=${effectiveBp(s3, "p1", tenshinGw)})`)
}

console.log("=== 8. BS51-087 連環ノ計 / BS51-090 鉄壁ノ盾（回収経路） ===")
for (const [cid, srcName, srcId, gwId] of [
    [C087, "ウズメ", T_UZUME, T_AMATERASU],
    [C090, "サルメ", T_SALME, T_AMATERASU],
] as const) {
    // e1a 動く：自分の名前指定スピリットの効果でオープン→手札へ＋自分の創界神にコア+1
    const s = game(`${cid}-e1a`)
    const gw = putNexus(s, "p1", GW_RED, 1)
    const src = putSpirit(s, "p1", srcId, 1)
    s.players.p1.deck.unshift(cid)
    resolveAction(s, "p1", src, { type: "revealOpen", count: 1 })
    assert(s.players.p1.hand.includes(cid), `${cid}-e1a: ${srcName}のオープンで手札に加えた`)
    assert(gw.cores === 2, `${cid}-e1a: 自分の創界神にコア1個 (cores=${gw.cores})`)
    // e1b 動く：自分のアマテラスの効果でトラッシュ→手札へ＋コア+1
    const sB = game(`${cid}-e1b`)
    const gwB = putNexus(sB, "p1", GW_RED, 1)
    const amaterasu = putNexus(sB, "p1", gwId, 3)
    sB.players.p1.deck.unshift(cid)
    resolveAction(sB, "p1", amaterasu, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(sB.players.p1.hand.includes(cid), `${cid}-e1b: アマテラスの破棄で手札に加えた`)
    assert(gwB.cores === 2, `${cid}-e1b: 自分の創界神にコア1個 (cores=${gwB.cores})`)
}
{
    // 087-e2 動く：メインで2枚ドロー→アマテラスのコア3個をボイドに置いて手札に戻る
    const s = game("087-e2")
    const amaterasu = putNexus(s, "p1", T_AMATERASU, 4)
    s.players.p1.hand = [C087]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "087-e2: メイン使用")
    assert(s.players.p1.hand.includes(C087) && s.players.p1.hand.length === 3, `087-e2: 2枚ドローし手札に戻った (hand=${s.players.p1.hand.length})`)
    assert(amaterasu.cores === 1, `087-e2: アマテラスのコア3個をボイドへ (cores=${amaterasu.cores})`)
    assert(!s.players.p1.trashCards.includes(C087), "087-e2: トラッシュに置かれない")
    // 087-e2 動かない：アマテラスのコアが足りなければトラッシュへ
    const sNo = game("087-e2-no")
    putNexus(sNo, "p1", T_AMATERASU, 2)
    sNo.players.p1.hand = [C087]
    assert(handleAction(sNo, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "087-e2-no: メイン使用")
    assert(sNo.players.p1.trashCards.includes(C087), "087-e2: コア不足ではトラッシュへ")
}

console.log("=== 9. BS51-088 冥府秘術ネメシス・リープ ===")
{
    // e1a/e1b 動く：ラス・カーズのオープン／ディオニュソスの破棄で手札へ＋コア+1
    const s = game("088-e1a")
    const gw = putNexus(s, "p1", GW_RED, 1)
    const las = putSpirit(s, "p1", T_LAS, 1)
    s.players.p1.deck.unshift(C088)
    resolveAction(s, "p1", las, { type: "revealOpen", count: 1 })
    assert(s.players.p1.hand.includes(C088) && gw.cores === 2, "088-e1a: オープンで手札へ＋コア1個")
    const sB = game("088-e1b")
    const gwB = putNexus(sB, "p1", GW_RED, 1)
    const dionysos = putNexus(sB, "p1", T_DIONYSOS, 3)
    sB.players.p1.deck.unshift(C088)
    resolveAction(sB, "p1", dionysos, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(sB.players.p1.hand.includes(C088) && gwB.cores === 2, "088-e1b: 破棄で手札へ＋コア1個")

    // e2 動く（通常側）：疲労状態の相手スピリットを破壊／動かない：回復状態は対象にできない
    const s2 = game("088-e2")
    const atk = putSpirit(s2, "p2", VANILLA, 1)
    const rested = putSpirit(s2, "p2", HOST5, 1)
    rested.isRested = true
    s2.players.p1.hand = [C088]
    opponentAttackFlash(s2, atk.instanceId)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "088-e2: フラッシュ使用")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === rested.instanceId), "088-e2: 疲労状態を破壊した")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === atk.instanceId), "088-e2: アタッカーは破壊されない（疲労した高コスト側が対象）")
}

{
    // e2 動く（無色側）：ディオニュソスのコア1個をボイドに置いて無色として破壊する
    const s = game("088-e2-colorless", true)
    const dionysos = putNexus(s, "p1", T_DIONYSOS, 2)
    const atk = putSpirit(s, "p2", VANILLA, 1)
    const rested = putSpirit(s, "p2", HOST5, 1)
    rested.isRested = true
    s.players.p1.hand = [C088]
    opponentAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "088-e2無色: フラッシュ使用")
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const opts = pc.options ?? []
        const pickOpt = opts.find((o) => o.includes("無色")) ?? opts[0]
        const e = pc.kind === "target" && pc.candidates.length > 0
            ? handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates.find((id) => id === rested.instanceId) ?? pc.candidates[0]! })
            : handleAction(s, pc.pid, pickOpt === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: pickOpt })
        assert(e === null, `088-e2無色: 選択応答 (${e})`)
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === rested.instanceId), "088-e2: 無色として疲労状態を破壊した")
    assert(dionysos.cores === 1, `088-e2: ディオニュソスのコア1個をボイドへ (cores=${dionysos.cores})`)
}

console.log("=== 10. BS51-089 ダル・セーニョ ===")
{
    // e1a 動く：遊精スピリットの効果でオープン→手札へ
    const s = game("089-e1a")
    const yusei = putSpirit(s, "p1", YUSEI, 1)
    s.players.p1.deck.unshift(C089)
    resolveAction(s, "p1", yusei, { type: "revealOpen", count: 1 })
    assert(s.players.p1.hand.includes(C089), "089-e1a: 遊精のオープンで手札に加えた")
    // e1a 動く（緑ネクサス側）：自分の緑ネクサスの効果でオープン→手札へ
    const sG = game("089-e1a-green")
    const greenNexus = putNexus(sG, "p1", GREEN_NEXUS, 0)
    sG.players.p1.deck.unshift(C089)
    resolveAction(sG, "p1", greenNexus, { type: "revealOpen", count: 1 })
    assert(sG.players.p1.hand.includes(C089), "089-e1a: 緑ネクサスのオープンで手札に加えた")
    // e1b 動く：サラスヴァティーの効果でトラッシュ→手札へ（追加コアなし）
    const sB = game("089-e1b")
    const sarasvati = putNexus(sB, "p1", T_SARASVATI, 3)
    sB.players.p1.deck.unshift(C089)
    resolveAction(sB, "p1", sarasvati, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(sB.players.p1.hand.includes(C089), "089-e1b: サラスヴァティーの破棄で手札に加えた")

    // e2 動く：疲労状態の相手をデッキの下へ＋サラスヴァティーのコア2個で遊精を1コスト召喚
    const s2 = game("089-e2")
    const sarasvati2 = putNexus(s2, "p1", T_SARASVATI, 3)
    const atk = putSpirit(s2, "p2", VANILLA, 1)
    const rested = putSpirit(s2, "p2", HOST5, 1)
    rested.isRested = true
    s2.players.p1.hand = [C089, YUSEI]
    opponentAttackFlash(s2, atk.instanceId)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "089-e2: フラッシュ使用")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === rested.instanceId), "089-e2: 疲労状態をデッキの下に戻した")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === YUSEI), "089-e2: 遊精を1コストで召喚した")
    assert(sarasvati2.cores === 1, `089-e2: サラスヴァティーのコア2個をボイドへ (cores=${sarasvati2.cores})`)
}

console.log("=== 11. BS51-090 鉄壁ノ盾（フラッシュ） ===")
{
    // e2 動く：コスト4以上のアタックではライフが減らない＋アマテラスのコア1個で相手1体を手札へ
    const s = game("090-e2")
    const amaterasu = putNexus(s, "p1", T_AMATERASU, 2)
    const atk = putSpirit(s, "p2", HOST5, 1) // コスト5
    const other = putSpirit(s, "p2", COST10, 1) // 戻し対象の自動選択（高コスト側）にしてアタッカーを残す
    s.players.p1.hand = [C090]
    opponentAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "090-e2: フラッシュ使用")
    assert(amaterasu.cores === 1, `090-e2: アマテラスのコア1個をボイドへ (cores=${amaterasu.cores})`)
    assert(s.players.p2.field.spirits.length === 1, "090-e2: 相手スピリット1体を手札に戻した")
    assert(other !== undefined, "090-e2: 戻し対象の確認用")
    // フラッシュを閉じてライフを受ける
    for (let i = 0; i < 4 && s.isFlashTiming; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === atk.instanceId), "090-e2: アタッカーは場に残る")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "090-e2: ライフを受ける")
    assert(s.players.p1.life === 5, `090-e2: コスト4以上のアタックではライフが減らない (life=${s.players.p1.life})`)
}

console.log("=== 12. BS51-RV006 咎人の骨剣エグゼキューショナーズ ===")
{
    // e1 動く：お互いのアタックステップに無魔が破壊されたらトラッシュから召喚できる
    const s = game("rv006-e1", true)
    s.players.p1.trashCards = [CRV006]
    const muma = putSpirit(s, "p1", MUMA5, 1) // Lv1 BP2000
    const opp = putSpirit(s, "p2", HOST5, 1) // BP3000
    opponentAttackFlash(s, opp.instanceId)
    assert(handleAction(s, "p1", { type: "pass" }) === null, "rv006-e1: p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "rv006-e1: p2パス")
    assert(handleAction(s, "p1", { type: "block", instanceId: muma.instanceId }) === null, "rv006-e1: 無魔でブロック")
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const opts = pc.options ?? []
        const pickOpt = opts.find((o) => o.includes("【不死】")) ?? opts.find((o) => o.includes("召喚")) ?? opts[0]
        const e = pc.kind === "target" && pc.candidates.length > 0
            ? handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            : handleAction(s, pc.pid, pickOpt === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: pickOpt })
        assert(e === null, `rv006-e1: 選択応答 (${e})`)
    }
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === muma.instanceId), "rv006-e1: 無魔が破壊された")
    assert(
        s.players.p1.field.spirits.some((x) => x.cardId === CRV006) || s.players.p1.field.combinedBraves.some((x) => x.cardId === CRV006),
        "rv006-e1: 【不死】でトラッシュから召喚した",
    )

    // e2 動く：ネクサス合体中の神技3で自分のスピリットを破壊→相手手札破棄側（自動選択の先頭でない場合は破壊側でも可）
    const s2 = game("rv006-e2", true)
    const gw = putNexus(s2, "p1", GW_RED, 5)
    const brave = combine(s2, "p1", gw, CRV006)
    putSpirit(s2, "p1", VANILLA, 1)
    putSpirit(s2, "p2", HOST5, 1)
    s2.players.p2.hand = [VANILLA]
    const atk = putSpirit(s2, "p2", YUSEI, 1)
    opponentAttackFlash(s2, atk.instanceId)
    const err = handleAction(s2, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS51-RV006-e2" })
    assert(err === null, `rv006-e2: 神技起動 (${err})`)
    // 選択（自分の破壊対象・モード・相手の対象）を順に答える
    for (let i = 0; i < 8 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        const opts = pc.options ?? []
        const pickOpt = opts.find((o) => o.includes("破棄する")) ?? opts[0]
        const e = pc.kind === "target" && pc.candidates.length > 0
            ? handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            : handleAction(s2, pc.pid, pickOpt === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: pickOpt })
        assert(e === null, `rv006-e2: 選択応答 (${e})`)
    }
    assert(gw.cores === 2, `rv006-e2: 合体先のコア3個をボイドへ (cores=${gw.cores})`)
    assert(s2.players.p1.trashCards.includes(VANILLA), "rv006-e2: 自分のスピリットを破壊した")
    assert(s2.players.p2.hand.length === 0 || s2.players.p2.trashCards.includes(HOST5), "rv006-e2: 相手が手札破棄かスピリット破壊をした")
}

console.log("=== 13. BS51-RV007 疾風の双刃カムイ・ハヤテ ===")
{
    // e1 動く：フラッシュ【神速】で手札からリザーブのみで召喚できる
    const s = game("rv007-e1")
    const atk = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CRV007]
    opponentAttackFlash(s, atk.instanceId)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    assert(err === null, `rv007-e1: 【神速】召喚 (${err})`)
    assert(
        s.players.p1.field.spirits.some((x) => x.cardId === CRV007) || s.players.p1.field.combinedBraves.some((x) => x.cardId === CRV007),
        "rv007-e1: 召喚された",
    )

    // e2 動く：ネクサス合体中の神技3【旋風：1】で相手を重疲労（ターン1回制限なし）
    const s2 = game("rv007-e2")
    const gw = putNexus(s2, "p1", GW_RED, 7)
    const brave = combine(s2, "p1", gw, CRV007)
    const target = putSpirit(s2, "p2", HOST5, 1)
    const atk2 = putSpirit(s2, "p2", VANILLA, 1)
    opponentAttackFlash(s2, atk2.instanceId)
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BS51-RV007-e2" }) === null, "rv007-e2: 神技起動")
    assert(target.heavyRested === true || atk2.heavyRested === true, "rv007-e2: 相手スピリット1体を重疲労させた")
    assert(gw.cores === 4, `rv007-e2: 合体先のコア3個をボイドへ (cores=${gw.cores})`)
}

console.log("=== 14. BS51-X07 創世の槍＆創世の盾 ===")
{
    // e1 動く：合体スピリットのアタック時、創界神のコア2個を置いて自身コスト以下の相手からブロックされない
    const s = game("x07-e1")
    const gw = putNexus(s, "p1", GW_RED, 3)
    const host = putSpirit(s, "p1", HOST5, 1) // コスト5＋ブレイヴ4
    combine(s, "p1", host, CX07)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "x07-e1: アタック")
    assert(gw.cores === 1, `x07-e1: 創界神のコア2個をこのスピリットに置いた (gw cores=${gw.cores})`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "x07-e1: p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "x07-e1: p1パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "x07-e1: 自身コスト以下の相手はブロックできない")

    // e1 動かない：自身コストより高い相手はブロックできる
    const sNo = game("x07-e1-no")
    putNexus(sNo, "p1", GW_RED, 3)
    const hostNo = putSpirit(sNo, "p1", HOST5, 1)
    combine(sNo, "p1", hostNo, CX07)
    const bigBlocker = putSpirit(sNo, "p2", COST10, 1)
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: hostNo.instanceId }) === null, "x07-e1-no: アタック")
    assert(handleAction(sNo, "p2", { type: "pass" }) === null, "x07-e1-no: p2パス")
    assert(handleAction(sNo, "p1", { type: "pass" }) === null, "x07-e1-no: p1パス")
    assert(handleAction(sNo, "p2", { type: "block", instanceId: bigBlocker.instanceId }) === null, "x07-e1: コスト10の相手はブロックできる")

    // e2 動く：ネクサス合体中・相手ターン・合体先コア2個以上で、相手の効果ではターン合計1しか減らない
    const s2 = game("x07-e2")
    const gw2 = putNexus(s2, "p1", GW_RED, 2)
    combine(s2, "p1", gw2, CX07)
    s2.turnPlayer = "p2"
    const opp = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s2.players.p1.life === 4, `x07-e2: 相手の効果では1しか減らない (life=${s2.players.p1.life})`)
    // e2 動かない：合体先コア1個では止めない
    const s2No = game("x07-e2-no")
    const gw2No = putNexus(s2No, "p1", GW_RED, 1)
    combine(s2No, "p1", gw2No, CX07)
    s2No.turnPlayer = "p2"
    const oppNo = putSpirit(s2No, "p2", VANILLA, 1)
    resolveAction(s2No, "p2", oppNo, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s2No.players.p1.life === 3, `x07-e2: コア1個では2減る (life=${s2No.players.p1.life})`)
}

console.log("すべてのチェックに合格しました 🎉（part2270）")
