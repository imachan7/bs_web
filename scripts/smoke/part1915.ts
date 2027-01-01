// smoke パート1915（BS42 u07：【輝跡】CP04〜CP09・【装填】BS42-072〜076・SD41-008・《煌臨》条件書き換え BS42-RV004）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { fireQueuedDestroyBursts } from "../../server/src/logic/destroyedBursts"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const CP04 = "BS42-CP04" // 六煌士 恐龍のエドウィック（赤・コスト4・【輝跡：赤】）
const CP05 = "BS42-CP05" // 六煌士 魔界伝承者ディール（紫・コスト4・【輝跡：紫】）
const CP06 = "BS42-CP06" // 六煌士 耳の王獣プークスス（緑・コスト4・【輝跡：緑】・【旋風：1】）
const CP07 = "BS42-CP07" // 六煌士 秩序軍曹WG-7（白・コスト4・【輝跡：白】・【重装甲：紫/白/黄】）
const CP08 = "BS42-CP08" // 六煌士 不思議天使メリエル（黄・コスト4・【輝跡：黄】）
const CP09 = "BS42-CP09" // 六煌士 海賊連合参謀長ケヴィン（青・コスト4・【輝跡：青】）
const RV004 = "BS42-RV004" // 斬首刀のシャドウスライサー（紫・コスト4・虚神煌臨条件書き換え・アタック時無魔回収）
const BR072 = "BS42-072" // 甲殻銃クワガシマ（緑・コスト4・ブレイヴ・【神速】・【装填】）
const BR073 = "BS42-073" // 風王銃ベヒーエグゾースト（緑・コスト5・ブレイヴ・【装填】・合体時シンボル追加）
const BR074 = "BS42-074" // 秩序銃レベリオン（白・コスト4・ブレイヴ・【装填】・【重装甲：赤/紫】）
const BR075 = "BS42-075" // 煌龍銃剣ガンズ・バルムンク-ガンモード-（白・コスト6・ブレイヴ・召喚時バースト破棄・【装填】・合体中フラッシュ）
const BR076 = "BS42-076" // 三つ首銃グリード・ロック・ガン（青・コスト5・ブレイヴ・【装填】・合体時相手手札減少で回復）
const BRSD41 = "SD41-008" // 天冥銃アーミラリー・スフィア（紫・コスト6・ブレイヴ・Sバースト・【装填】）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST3_SPIRIT = "BS40-003" // 勇輝ヒートホーンドラゴン（赤・コスト3）
const KOURIN_RED3 = "BS40-008" // 煌速龍マッハドラゴン（赤・《煌臨：コスト3以上》）
const KOURIN_RED6 = "BS40-X01" // 煌龍皇シン・ジークフリード（赤・《煌臨：コスト6以上》）
const KOURIN_RED4 = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト7・《煌臨：コスト4以上》）
const KOURIN_PUR3 = "BS40-019" // 紫・《煌臨：紫＆コスト3以上》
const KOURIN_PUR5 = "BS40-X02" // 紫・《煌臨：紫＆コスト5以上》
const KOURIN_GRN3 = "BS40-031" // 緑・《煌臨：コスト3以上》
const KOURIN_GRN5 = "BS40-032" // 緑・《煌臨：コスト5以上》
const KOURIN_WHT3 = "BS40-038" // 白・《煌臨：コスト3以上》
const KOURIN_WHT5 = "BS40-041" // 白・《煌臨：コスト5以上》
const KOURIN_WHT2 = "BS40-045" // 白・コスト2・《煌臨：コスト2以上》
const KOURIN_YEL3 = "BS40-053" // 黄・《煌臨：黄＆コスト3以上》
const KOURIN_YEL5 = "BS40-054" // 黄・《煌臨：コスト5以上》
const KOURIN_BLU3 = "BS40-064" // 青・《煌臨：コスト3以上》
const KOURIN_BLU5 = "BS40-065" // 青・《煌臨：青＆コスト5以上》
const KYOSHIN = "BS41-RV008" // 機神獣インフェニット・ヴォルス（白・虚神・《煌臨：コスト6以上＆Lv3》）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP04).name === "六煌士 恐龍のエドウィック" && getCard(CP04).cost === 4, "BS42-CP04確認")
    assert(getCard(CP05).name === "六煌士 魔界伝承者ディール" && getCard(CP05).cost === 4, "BS42-CP05確認")
    assert(getCard(CP06).name === "六煌士 耳の王獣プークスス" && getCard(CP06).cost === 4, "BS42-CP06確認")
    assert(getCard(CP07).name === "六煌士 秩序軍曹WG-7" && getCard(CP07).cost === 4, "BS42-CP07確認")
    assert(getCard(CP08).name === "六煌士 不思議天使メリエル" && getCard(CP08).cost === 4, "BS42-CP08確認")
    assert(getCard(CP09).name === "六煌士 海賊連合参謀長ケヴィン" && getCard(CP09).cost === 4, "BS42-CP09確認")
    assert(getCard(RV004).name === "斬首刀のシャドウスライサー" && getCard(RV004).cost === 4, "BS42-RV004確認")
    assert(getCard(BR072).name === "甲殻銃クワガシマ" && getCard(BR072).type === "brave", "BS42-072確認")
    assert(getCard(BR073).name === "風王銃ベヒーエグゾースト" && getCard(BR073).type === "brave", "BS42-073確認")
    assert(getCard(BR074).name === "秩序銃レベリオン" && getCard(BR074).type === "brave", "BS42-074確認")
    assert(getCard(BR075).name === "煌龍銃剣ガンズ・バルムンク-ガンモード-" && getCard(BR075).type === "brave", "BS42-075確認")
    assert(getCard(BR076).name === "三つ首銃グリード・ロック・ガン" && getCard(BR076).type === "brave", "BS42-076確認")
    assert(getCard(BRSD41).name === "天冥銃アーミラリー・スフィア" && getCard(BRSD41).type === "brave", "SD41-008確認")
    assert(getCard(COST3_SPIRIT).cost === 3 && getCard(COST3_SPIRIT).type === "spirit", "BS40-003確認")
    assert(getCard(KYOSHIN).family.includes("虚神"), "BS41-RV008確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1. 【輝跡】6枚（CP04〜CP09）：ソウルコアありで重ねる・ソウルコアがトラッシュへ・無しで聞かれない・条件不一致/色違いは選べない ===")
{
    const cases: { cp: string; okCard: string; highCard: string; wrongColorCard: string; label: string }[] = [
        { cp: CP04, okCard: KOURIN_RED3, highCard: KOURIN_RED6, wrongColorCard: KOURIN_PUR3, label: "CP04(赤)" },
        { cp: CP05, okCard: KOURIN_PUR3, highCard: KOURIN_PUR5, wrongColorCard: KOURIN_RED3, label: "CP05(紫)" },
        { cp: CP06, okCard: KOURIN_GRN3, highCard: KOURIN_GRN5, wrongColorCard: KOURIN_RED3, label: "CP06(緑)" },
        { cp: CP07, okCard: KOURIN_WHT3, highCard: KOURIN_WHT5, wrongColorCard: KOURIN_RED3, label: "CP07(白)" },
        { cp: CP08, okCard: KOURIN_YEL3, highCard: KOURIN_YEL5, wrongColorCard: KOURIN_RED3, label: "CP08(黄)" },
        { cp: CP09, okCard: KOURIN_BLU3, highCard: KOURIN_BLU5, wrongColorCard: KOURIN_RED3, label: "CP09(青)" },
    ]
    for (const c of cases) {
        // 1a: ソウルコアあり（2コア＝重なって消滅しない）→ アタックステップ開始時に重ね、ソウルコアがトラッシュへ
        const s1 = game(`p1915-kiseki-ok-${c.cp}`)
        const sp1 = put(s1, "p1", c.cp, 2)
        putSoulOn(s1, "p1", sp1)
        s1.players.p1.hand = [c.okCard]
        assert(spiritHasKeyword(s1, "p1", sp1, "kiseki"), `${c.label} は【輝跡】を持つ`)
        assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, `${c.label} アタックステップへ`)
        assert(sp1.cardId === c.okCard, `${c.label} 【輝跡】で ${c.okCard} が重なった`)
        assert(sp1.kourinOrigins?.includes(c.cp) === true, `${c.label} 煌臨元に元カードがある`)
        assert(s1.players.p1.soulCore?.zone === "trash", `${c.label} [ソウルコア]がトラッシュへ移動した（Q6856）`)

        // 1b: ソウルコアが乗っていない（リザーブ）→ 対話モードでも聞かれず重ならない
        const s2 = game(`p1915-kiseki-nosoul-${c.cp}`, true)
        const sp2 = put(s2, "p1", c.cp, 2)
        s2.players.p1.soulCore = { zone: "reserve" }
        s2.players.p1.hand = [c.okCard]
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, `${c.label} ソウルコアなしでアタックステップへ`)
        assert(s2.pendingChoice === null, `${c.label} ソウルコアなしなので聞かれない`)
        assert(sp2.cardId === c.cp, `${c.label} ソウルコアなしなので重ならない`)

        // 1c: 条件に合わないカード（Lv1 コスト4に対してコスト5/6以上条件）→ 重ねられない（Q6857）
        const s3 = game(`p1915-kiseki-badcond-${c.cp}`)
        const sp3 = put(s3, "p1", c.cp, 2) // Lv1（コア2なのでコスト4のまま）
        putSoulOn(s3, "p1", sp3)
        s3.players.p1.hand = [c.highCard]
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, `${c.label} 条件不一致でアタックステップへ`)
        assert(sp3.cardId === c.cp, `${c.label} 煌臨条件を満たさない ${c.highCard} は重ねられない（Q6857）`)

        // 1d: 違う色のカード → 選べない
        const s4 = game(`p1915-kiseki-wrongcolor-${c.cp}`)
        const sp4 = put(s4, "p1", c.cp, 2)
        putSoulOn(s4, "p1", sp4)
        s4.players.p1.hand = [c.wrongColorCard]
        assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, `${c.label} 色違いでアタックステップへ`)
        assert(sp4.cardId === c.cp, `${c.label} 違う色の ${c.wrongColorCard} は重ねられない`)

        // 1e: Lv2（3コア）なら kourinTargetCostAs（コスト6扱い）で highCard（コスト5/6以上条件）も重ねられる
        const s5 = game(`p1915-kiseki-cost6-${c.cp}`)
        const sp5 = put(s5, "p1", c.cp, 3) // Lv2（3コア）
        putSoulOn(s5, "p1", sp5)
        s5.players.p1.hand = [c.highCard]
        assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, `${c.label} Lv2でアタックステップへ`)
        assert(sp5.cardId === c.highCard, `${c.label} Lv2のコスト6扱いで ${c.highCard} を重ねられた`)
    }
}

console.log("=== 2. CP04〜CP09 の固有節（耐性・召喚時・旋風・重装甲・手元ドロー・2ドロー2破棄） ===")
{
    // CP04-e1: 疲労状態なら相手のスピリット/ブレイヴの効果を受けない（回復状態なら受ける）
    const s = game("p1915-cp04-e1")
    const rested = put(s, "p1", CP04, 1)
    rested.isRested = true
    const opp = put(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === rested.instanceId), "CP04-e1 疲労中は相手スピリット効果で破壊されない")

    rested.isRested = false
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== rested.instanceId), "CP04-e1 回復中は相手スピリット効果で破壊される")
}
{
    // CP05-e1: 召喚時1ドロー
    const s = game("p1915-cp05-e1")
    s.players.p1.hand = [CP05]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "CP05 召喚")
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === 1, "CP05-e1 召喚時に1枚ドロー")
}
{
    // CP06-e2: 【旋風：1】アタック時に相手スピリット1体を重疲労
    const s = game("p1915-cp06-e2")
    const me = put(s, "p1", CP06, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "CP06 アタック")
    assert(opp.heavyRested === true, "CP06-e2 【旋風：1】で相手スピリットが重疲労した")
}
{
    // CP07-e2: Lv2・Lv3【重装甲：紫/白/黄】
    const s = game("p1915-cp07-e2")
    const me = put(s, "p1", CP07, 3) // Lv2
    const oppPur = put(s, "p2", CP05, 1) // 紫スピリット
    resolveAction(s, "p2", oppPur, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "CP07-e2 Lv2で紫のスピリット効果を受けない")

    me.cores = 1 // Lv1 に下げる
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", oppPur, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== me.instanceId), "CP07-e2 Lv1では【重装甲】が働かず破壊される")
}
{
    // CP08-e1: 召喚時、手札の黄スピリット1枚をオープンして手元に置くことで1ドロー（無いときはドローしない）
    const s1 = game("p1915-cp08-e1-ok")
    s1.players.p1.hand = [CP08, KOURIN_YEL3]
    const deckBefore1 = s1.players.p1.deck.length
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "CP08 召喚（黄スピリットあり）")
    assert(s1.players.p1.tegamoto.includes(KOURIN_YEL3), "CP08-e1 黄スピリットを手元に置いた")
    assert(s1.players.p1.deck.length === deckBefore1 - 1, "CP08-e1 1枚ドローした")

    const s2 = game("p1915-cp08-e1-no")
    s2.players.p1.hand = [CP08, VANILLA] // 赤のみ
    const deckBefore2 = s2.players.p1.deck.length
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "CP08 召喚（黄スピリットなし）")
    assert(s2.players.p1.tegamoto.length === 0, "CP08-e1 赤は手元に置けない")
    assert(s2.players.p1.deck.length === deckBefore2, "CP08-e1 払えないのでドローしない")
}
{
    // CP09-e1: 召喚時2ドロー後、手札2枚破棄
    const s = game("p1915-cp09-e1")
    s.players.p1.hand = [CP09]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "CP09 召喚")
    assert(s.players.p1.deck.length === deckBefore - 2, "CP09-e1 2枚ドローした")
    assert(s.players.p1.trashCards.length === 2 && s.players.p1.hand.length === 0, "CP09-e1 その後2枚破棄した")
}

console.log("=== 3. BS42-RV004：虚神の《煌臨》条件書き換え（コスト3＆Lv1可／非虚神不可）＆アタック時無魔回収 ===")
{
    // 3a: RV004 あり → 虚神 BS41-RV008 をコスト3・Lv1 に重ねられる
    const s = game("p1915-rv004-ok")
    put(s, "p1", RV004, 1)
    const target = put(s, "p1", COST3_SPIRIT, 1) // コスト3・Lv1
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KYOSHIN]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId }) === null,
        "RV004-e1 で虚神 BS41-RV008 をコスト3・Lv1 に《煌臨》できた",
    )
    assert(target.cardId === KYOSHIN, "虚神が重なった")
}
{
    // 3b: RV004 ありでも虚神以外（BS40-X01）はコスト3・Lv1 に重ねられない
    const s = game("p1915-rv004-nonkyoshin")
    put(s, "p1", RV004, 1)
    const target = put(s, "p1", COST3_SPIRIT, 1)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KOURIN_RED6]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId }) !== null,
        "RV004-e1 虚神以外の BS40-X01 はコスト3・Lv1 に《煌臨》できない",
    )
}
{
    // 3c: RV004-e2 アタック時にトラッシュの系統「無魔」スピリット1枚を手札に戻す（無魔以外は戻さない）
    const s = game("p1915-rv004-e2")
    const me = put(s, "p1", RV004, 1)
    s.players.p1.trashCards = [VANILLA, RV004]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "RV004 アタック")
    assert(s.players.p1.hand.includes(RV004), "RV004-e2 トラッシュの無魔スピリットを手札に戻した")
    assert(s.players.p1.trashCards.includes(VANILLA), "RV004-e2 無魔以外はトラッシュに残る")
}

console.log("=== 4. 【装填】6枚（BS42-072〜076・SD41-008）：重ねて合体＆対話で「合体しない」 ===")
{
    for (const braveId of [BR072, BR073, BR074, BR075, BR076, BRSD41]) {
        const s = game(`p1915-souten-${braveId}`)
        const atk = put(s, "p1", VANILLA, 1)
        const br = put(s, "p1", braveId, 2)
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p1.hand = [KOURIN_RED4] // コスト7・《煌臨：コスト4以上》
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, `${braveId} アタック`)
        assert(handleAction(s, "p2", { type: "pass" }) === null, `${braveId} p2 パス`)
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: br.instanceId }) === null,
            `${braveId} 【装填】で《煌臨》できた`,
        )
        assert(br.cardId === KOURIN_RED4, `${braveId} に BS40-009 が重なった`)
        assert((br.braveRefs?.length ?? 0) === 1, `${braveId} が合体した`)
        assert((br.kourinOrigins?.length ?? 0) === 0, `${braveId} は煌臨元から外れた（Q1112）`)
    }
    // 対話モードで「合体しない」を選ぶ（BS42-072）
    const si = game("p1915-souten-decline", true)
    const atk = put(si, "p1", VANILLA, 1)
    const br = put(si, "p1", BR072, 2)
    si.players.p1.soulCore = { zone: "reserve" }
    si.players.p1.hand = [KOURIN_RED4]
    si.phase = "attack"
    assert(handleAction(si, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "対話アタック")
    assert(handleAction(si, "p2", { type: "pass" }) === null, "対話 p2 パス")
    assert(handleAction(si, "p1", { type: "kourin", handIndex: 0, targetInstanceId: br.instanceId }) === null, "対話《煌臨》")
    assert(si.pendingChoice?.kind === "option" && si.pendingChoice.options?.includes("合体しない") === true, "【装填】の選択が出た")
    assert(handleAction(si, "p1", { type: "resolveChoice", option: "合体しない" }) === null, "「合体しない」を選択")
    assert((br.braveRefs?.length ?? 0) === 0, "合体していない")
    assert(br.kourinOrigins?.includes(BR072) === true, "煌臨元のまま残った（Q1113）")

    // 合体条件を満たさない（コスト2）→ 合体せず煌臨元のまま（Q1118）
    const sno = game("p1915-souten-nocond")
    const atk2 = put(sno, "p1", VANILLA, 1)
    const br2 = put(sno, "p1", BR072, 2)
    sno.players.p1.soulCore = { zone: "reserve" }
    sno.players.p1.hand = [KOURIN_WHT2] // コスト2（合体条件コスト4以上を満たさない）
    sno.phase = "attack"
    assert(handleAction(sno, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "条件外アタック")
    assert(handleAction(sno, "p2", { type: "pass" }) === null, "条件外 p2 パス")
    assert(handleAction(sno, "p1", { type: "kourin", handIndex: 0, targetInstanceId: br2.instanceId }) === null, "条件外《煌臨》")
    assert((br2.braveRefs?.length ?? 0) === 0 && br2.kourinOrigins?.includes(BR072) === true, "合体条件を満たさないので合体しない（Q1118）")
}

console.log("=== 5. ブレイヴ6枚の固有節（神速・シンボル追加・重装甲・バースト破棄/フラッシュ・手札減少回復・Sバースト） ===")
{
    // BS42-072-e1: フラッシュ【神速】
    const s = game("p1915-072-soku")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [BR072]
    s.players.p1.reserve = 10
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "BS42-072-e1 【神速】でフラッシュ召喚")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BR072), "BS42-072 が場に出た")
}
{
    // BS42-073-e3: 合体時アタック時、相手の疲労スピリット2体につき緑シンボル+1（動的追従 Q20621）
    const s = game("p1915-073-e3")
    const host = put(s, "p1", CP04, 2) // コスト4・赤1
    const br = createInstance(BR073, s.turn, 0) // 緑1
    attachBrave(s, "p1", host, br)
    const e1 = put(s, "p2", VANILLA, 1)
    const e2 = put(s, "p2", VANILLA, 1)
    const e3 = put(s, "p2", VANILLA, 1)
    const e4 = put(s, "p2", VANILLA, 1)
    e1.isRested = true
    e2.isRested = true
    refreshLevelAsOverrides(s)
    // アタック前は追加されない（ホスト赤1＋ブレイヴ緑1＝2）
    assert(instanceSymbolCount(host) === 2, `BS42-073-e3 アタック前はシンボル追加なし (got ${instanceSymbolCount(host)})`)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットでアタック")
    assert(instanceSymbolCount(host) === 3, `BS42-073-e3 疲労2体で緑シンボル+1（計3, got ${instanceSymbolCount(host)}）`)
    e3.isRested = true
    e4.isRested = true
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(host) === 4, `BS42-073-e3 疲労4体に増えると緑シンボル+2（計4。Q20621, got ${instanceSymbolCount(host)}）`)
}
{
    // BS42-074-e3: Lv1【重装甲：赤/紫】（スピリット状態）
    const s = game("p1915-074-e3")
    const br = put(s, "p1", BR074, 1)
    const oppRed = put(s, "p2", VANILLA, 1)
    const oppGrn = put(s, "p2", CP06, 1)
    resolveAction(s, "p2", oppRed, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === br.instanceId), "BS42-074-e3 赤のスピリット効果を受けない")
    resolveAction(s, "p2", oppGrn, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== br.instanceId), "BS42-074-e3 緑のスピリット効果は受ける")
}
{
    // BS42-075-e1（召喚時バースト破棄）＆ BS42-075-e4（合体中アタック時フラッシュ：デッキ下バウンス→3枚破棄・ターン1回）
    const s = game("p1915-075")
    placeBurst(s, "p2", BRSD41)
    s.players.p1.hand = [BR075]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS42-075 召喚")
    assert(s.players.p2.burst === null, "BS42-075-e1 召喚時に相手のバーストを破棄した")

    // 合体させてアタック時フラッシュ
    const host = put(s, "p1", KOURIN_RED4, 2) // コスト7
    const br = createInstance(BR075, s.turn, 0)
    attachBrave(s, "p1", host, br)
    const opp = put(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    const deckBefore = s.players.p1.deck.length
    assert(
        handleAction(s, "p1", { type: "activateAbility", instanceId: br.instanceId, effectId: "BS42-075-e4" }) === null,
        "BS42-075-e4 合体中アタック時フラッシュ起動",
    )
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== opp.instanceId), "BS42-075-e4 相手スピリットをデッキ下へ")
    assert(s.players.p1.deck.length === deckBefore - 3, "BS42-075-e4 そうしたとき自分のデッキ上3枚破棄")
    // ターン1回なので2回目は使えない
    put(s, "p2", VANILLA, 1)
    assert(
        handleAction(s, "p1", { type: "activateAbility", instanceId: br.instanceId, effectId: "BS42-075-e4" }) !== null,
        "BS42-075-e4 ターン2回目は不可",
    )
}
{
    // BS42-076-e3: 合体時アタック時、相手の手札が減ったとき回復（アタック外では回復しない）
    const s1 = game("p1915-076-e3-outside")
    const host1 = put(s1, "p1", CP04, 2)
    const br1 = createInstance(BR076, s1.turn, 0)
    attachBrave(s1, "p1", host1, br1)
    s1.players.p2.hand = [VANILLA]
    refreshLevelAsOverrides(s1)
    host1.isRested = true
    resolveAction(s1, "p2", null, { type: "discard", from: "hand", side: "own", count: 1 })
    fireQueuedDestroyBursts(s1)
    assert(host1.isRested === true, "BS42-076-e3 アタック外では回復しない")

    const s2 = game("p1915-076-e3-attack")
    const host2 = put(s2, "p1", CP04, 2)
    const br2 = createInstance(BR076, s2.turn, 0)
    attachBrave(s2, "p1", host2, br2)
    s2.players.p2.hand = [VANILLA]
    refreshLevelAsOverrides(s2)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "BS42-076 合体アタック")
    assert(host2.isRested === true, "アタックで疲労した")
    resolveAction(s2, "p2", null, { type: "discard", from: "hand", side: "own", count: 1 })
    fireQueuedDestroyBursts(s2)
    assert(host2.isRested === false, "BS42-076-e3 アタック中に相手手札が減り回復した")
}
{
    // SD41-008-e1: Sバースト（相手による自スピ消滅/破壊後）コア2個リザーブ→消滅で1ドロー→無償召喚
    const s1 = game("p1915-sd41-008-vanish")
    placeBurst(s1, "p1", BRSD41)
    put(s1, "p1", VANILLA, 1)
    const opp2 = put(s1, "p2", VANILLA, 2) // コア2 → 消滅する
    const deckBefore1 = s1.players.p1.deck.length
    resolveAction(s1, "p2", opp2, { type: "destroy", count: 1 })
    assert(s1.players.p2.field.spirits.every((sp) => sp.instanceId !== opp2.instanceId), "SD41-008-e1 コア2個リザーブで消滅")
    assert(s1.players.p1.deck.length === deckBefore1 - 1, "SD41-008-e1 消滅したので1枚ドロー")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === BRSD41), "SD41-008-e1 無償召喚された")

    // 消滅しなかったとき（コア3個）→ ドローせず無償召喚のみ
    const s2 = game("p1915-sd41-008-novanish")
    placeBurst(s2, "p1", BRSD41)
    put(s2, "p1", VANILLA, 1)
    const opp3 = put(s2, "p2", VANILLA, 3)
    const deckBefore2 = s2.players.p1.deck.length
    resolveAction(s2, "p2", opp3, { type: "destroy", count: 1 })
    assert(opp3.cores === 1, "SD41-008-e1 コア2個リザーブ（残り1）")
    assert(s2.players.p1.deck.length === deckBefore2, "SD41-008-e1 消滅していないのでドローしない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === BRSD41), "SD41-008-e1 無償召喚はされる")
}

console.log("すべてのチェックに合格しました 🎉（part1915）")
