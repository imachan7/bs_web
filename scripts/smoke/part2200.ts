// smoke パート2200（BS49 神話ブレイヴ関連10枚：b01・b02。WAVE1_SAGA_BS49_PLAN.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { GameState, PlayerId } from "./helpers"
import { refreshBlocked, refreshBlockedByRule } from "../../shared/rules/cantRefresh"

const C077 = "BS49-077" // 砂海商人チンチープ（青・アルティメット・コスト3）
const C079 = "BS49-079" // 地獄金棒ゴクソツ（赤・神話ブレイヴ・コスト4）
const C081 = "BS49-081" // 巨蟹神刀カニキリ（緑・神話ブレイヴ・コスト4）
const C005 = "BS49-005" // 無双龍マ・ブゥ -龍態-（赤・スピリット・コスト3）
const C015 = "BS49-015" // 不気味なぬいぐるみオドール（紫・スピリット・コスト2）
const C056 = "BS49-056" // 西風獣フウジャイウイ（黄・スピリット・コスト4・想獣）
const C057 = "BS49-057" // 南風獣シェヘブウイ（黄・スピリット・コスト4・想獣）
const C059 = "BS49-059" // 天の巫女姫トリックスター（黄・スピリット・コスト6）
const C068 = "BS49-068" // 鉄兜の神海賊シロイルカイン（青・スピリット・コスト5）
const CRV2 = "BS49-RV002" // 水龍王リヴァイア（赤・スピリット・コスト4・古竜）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MABU_H = "BS48-012" // 無双龍マ・ブゥ -人態-（赤・コスト6・古竜）
const SOJU_2 = "BS47-054" // 二頭神獣アケル（黄・コスト2・想獣）
const SAGA_RED = "SD48-011" // 神拳甲ガンドレット（赤・神話ブレイヴ・コスト4）
const SAGA_WHITE = "SD48-012" // 神環杖リガ・シャクティ（白・神話ブレイヴ・コスト3）
const GW_X10 = "BS49-X10" // 創界神（非ウル）
const GW_URU = "BS44-XX02" // 創界神ロロ（ウル）
const SHINKAI_4 = "BS49-066" // 波槍の神海賊カーマイル（青・コスト4・神海）
const GW_GREEN = "BS47-X07" // 創界神ホルス（緑1色）
const GREEN = "BS01-050" // ビートビートル（緑・バニラ）
const NEXUS_NORMAL = "BS01-098" // 燃えさかる戦場（通常ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C077).name === "砂海商人チンチープ" && getCard(C077).type === "ultimate", "BS49-077 確認")
    assert(getCard(C079).name === "地獄金棒ゴクソツ" && getCard(C079).braveKind === "saga", "BS49-079 確認")
    assert(getCard(C081).name === "巨蟹神刀カニキリ" && getCard(C081).braveKind === "saga", "BS49-081 確認")
    assert(getCard(C005).name === "無双龍マ・ブゥ -龍態-", "BS49-005 確認")
    assert(getCard(C015).name === "不気味なぬいぐるみオドール", "BS49-015 確認")
    assert(getCard(C056).name === "西風獣フウジャイウイ" && getCard(C056).cost === 4, "BS49-056 確認")
    assert(getCard(C057).name === "南風獣シェヘブウイ" && getCard(C057).cost === 4, "BS49-057 確認")
    assert(getCard(C059).name === "天の巫女姫トリックスター" && getCard(C059).cost === 6, "BS49-059 確認")
    assert(getCard(C068).name === "鉄兜の神海賊シロイルカイン" && getCard(C068).cost === 5, "BS49-068 確認")
    assert(getCard(CRV2).name === "水龍王リヴァイア" && getCard(CRV2).cost === 4, "BS49-RV002 確認")
    assert(getCard(MABU_H).name === "無双龍マ・ブゥ -人態-", "BS48-012 確認")
    assert(getCard(SOJU_2).family.includes("想獣") && getCard(SOJU_2).cost === 2, "BS47-054 確認")
    assert(getCard(SAGA_RED).braveKind === "saga" && getCard(SAGA_RED).colors.includes("red"), "SD48-011 確認")
    assert(getCard(SAGA_WHITE).braveKind === "saga" && getCard(SAGA_WHITE).colors.includes("white"), "SD48-012 確認")
    assert(getCard(GW_X10).nexusKind === "grandwalker", "BS49-X10 確認")
    assert(getCard(GW_URU).nexusKind === "grandwalker" && getCard(GW_URU).family.includes("ウル"), "BS44-XX02 確認")
    assert(getCard(SHINKAI_4).name.includes("神海") && getCard(SHINKAI_4).cost === 4, "BS49-066 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBraveOnHost(
    s: GameState,
    pid: PlayerId,
    host: ReturnType<typeof createInstance>,
    braveCardId: string
): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function goAttack(s: GameState, pid: PlayerId = "p1"): void {
    while (s.phase !== "attack") {
        const err = handleAction(s, pid, { type: "nextPhase" })
        assert(err === null, `phase advance to attack failed: ${err}`)
    }
}

console.log("=== 1. BS49-077 砂海商人チンチープ ===")
{
    // 召喚条件: ライフ2以上で召喚可 / 1で不可
    const sOk = game("c077-summon-ok")
    sOk.players.p1.life = 2
    sOk.players.p1.hand = [C077]
    assert(handleAction(sOk, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ライフ2で召喚成功")

    const sNg = game("c077-summon-ng")
    sNg.players.p1.life = 1
    sNg.players.p1.hand = [C077]
    assert(handleAction(sNg, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "ライフ1で召喚不可")

    // 表向き手元2枚破棄でコスト8以下破壊
    const sAtk = game("c077-atk-ok")
    const u = putUltimate(sAtk, "p1", C077, 1)
    sAtk.players.p2.tegamoto = [VANILLA, VANILLA]
    const opp = putSpirit(sAtk, "p2", VANILLA, 1)
    goAttack(sAtk)
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: u.instanceId }) === null, "BS49-077 アタック成功")
    assert(sAtk.players.p2.tegamoto.length === 0, "相手の手元の表向き2枚が破棄される")
    assert(!sAtk.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "コスト1スピリットが破壊される")

    // 表向き1枚＋裏向き1枚では発揮できない
    const sNoPay = game("c077-atk-nopay")
    const u2 = putUltimate(sNoPay, "p1", C077, 1)
    sNoPay.players.p2.tegamoto = [VANILLA]
    sNoPay.players.p2.tegamotoFaceDown = [VANILLA]
    const opp2 = putSpirit(sNoPay, "p2", VANILLA, 1)
    goAttack(sNoPay)
    assert(handleAction(sNoPay, "p1", { type: "attack", instanceId: u2.instanceId }) === null, "BS49-077 アタック成功（手元不足）")
    assert(sNoPay.players.p2.tegamoto.length === 1 && sNoPay.players.p2.tegamotoFaceDown.length === 1, "表向き1枚しか無ければ破棄されない")
    assert(sNoPay.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "相手スピリットも破壊されない")

    // 神話ブレイヴあり：コスト6＋ブレイヴ4＝10 でもブレイヴコスト無視で破壊できる
    const sSaga = game("c077-atk-saga")
    const u3 = putUltimate(sSaga, "p1", C077, 1)
    putSpirit(sSaga, "p1", C079, 1) // 神話ブレイヴ（スピリット状態でも場にある）
    sSaga.players.p2.tegamoto = [VANILLA, VANILLA]
    const oppBig = putSpirit(sSaga, "p2", MABU_H, 1) // コスト6
    combineBraveOnHost(sSaga, "p2", oppBig, C079) // 合体でコスト10
    goAttack(sSaga)
    assert(handleAction(sSaga, "p1", { type: "attack", instanceId: u3.instanceId }) === null, "BS49-077 神話ありアタック成功")
    assert(!sSaga.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "神話ありでブレイヴコスト無視破壊")

    // 神話ブレイヴなし：同じ合体スピリット（コスト10）は破壊できない
    const sNoSaga = game("c077-atk-nosaga")
    const u4 = putUltimate(sNoSaga, "p1", C077, 1)
    sNoSaga.players.p2.tegamoto = [VANILLA, VANILLA]
    const oppBig2 = putSpirit(sNoSaga, "p2", MABU_H, 1)
    combineBraveOnHost(sNoSaga, "p2", oppBig2, C079)
    goAttack(sNoSaga)
    assert(handleAction(sNoSaga, "p1", { type: "attack", instanceId: u4.instanceId }) === null, "BS49-077 神話なしアタック成功")
    assert(sNoSaga.players.p2.field.spirits.some((x) => x.instanceId === oppBig2.instanceId), "神話なしではコスト10は破壊されない")
}

console.log("=== 2. BS49-079 地獄金棒ゴクソツ ===")
{
    // スピリット合体中: BP+3000 + ドロー1
    const s = game("c079-spirit")
    const host = putSpirit(s, "p1", MABU_H, 1)
    combineBraveOnHost(s, "p1", host, C079)
    const bpBefore = effectiveBp(s, "p1", host)
    const handBefore = s.players.p1.hand.length
    goAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "BS49-079 合体アタック成功")
    assert(effectiveBp(s, "p1", host) === bpBefore + 3000, "スピリット合体中でBP+3000")
    assert(s.players.p1.hand.length === handBefore + 1, "スピリット合体中で1枚ドロー")

    // ネクサス合体中: メインステップでコスト3以上召喚時に相手ネクサス1破壊（ターン1回）
    const sNx = game("c079-nexus")
    const gw = putGw(sNx, "p1", GW_X10, 0)
    combineBraveOnHost(sNx, "p1", gw, C079)
    putNexus(sNx, "p2", NEXUS_NORMAL, 0)
    putNexus(sNx, "p2", NEXUS_NORMAL, 0)
    sNx.players.p1.hand = [C005, C005, VANILLA]
    // コスト1召喚は反応しない
    assert(handleAction(sNx, "p1", { type: "summon", handIndex: 2, cores: 1 }) === null, "コスト1召喚")
    assert(sNx.players.p2.field.nexuses.length === 2, "コスト2以下召喚では破壊されない")
    // コスト3召喚1回目は破壊する
    assert(handleAction(sNx, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト3召喚1回目")
    assert(sNx.players.p2.field.nexuses.length === 1, "コスト3以上召喚で相手ネクサス1破壊")
    // コスト3召喚2回目はターン1回で破壊しない
    assert(handleAction(sNx, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト3召喚2回目")
    assert(sNx.players.p2.field.nexuses.length === 1, "ターン1回なので2回目は破壊されない")
}

console.log("=== 3. BS49-081 巨蟹神刀カニキリ ===")
{
    const s = game("c081-spirit")
    const host = putSpirit(s, "p1", MABU_H, 1)
    combineBraveOnHost(s, "p1", host, C081)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    goAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "BS49-081 合体アタック成功")
    assert(opp.heavyRested === true, "相手スピリットを重疲労させる")
    assert(host.isRested, "緑1色の創界神ネクサスが無ければ回復しない")

    // 緑1色の創界神ネクサスがあれば回復する。「ターンに1回、〜回復する」は個体ごとに数える（CONFIRMED_RULES）
    const s2 = game("c081-refresh")
    putGw(s2, "p1", GW_GREEN, 0)
    const h1 = putSpirit(s2, "p1", MABU_H, 1)
    const h2 = putSpirit(s2, "p1", MABU_H, 1)
    combineBraveOnHost(s2, "p1", h1, C081)
    combineBraveOnHost(s2, "p1", h2, C081)
    goAttack(s2)
    const fight = (h: typeof h1): void => {
        assert(handleAction(s2, "p1", { type: "attack", instanceId: h.instanceId }) === null, "アタックできる")
        const rested = h.isRested
        assert(handleAction(s2, "p2", { type: "pass" }) === null && handleAction(s2, "p1", { type: "pass" }) === null, "フラッシュを閉じる")
        assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        restedAfter.push(rested)
    }
    const restedAfter: boolean[] = []
    fight(h1)
    fight(h1)
    fight(h2)
    assert(restedAfter.join() === "false,true,false", `1回目は回復・同じ個体の2回目は回復しない・別の個体は回復する（実際 ${restedAfter.join()}）`)

    // ネクサス合体中：緑のスピリットは、相手の紫のスピリットの効果を受けない
    const s3 = game("c081-nexus")
    combineBraveOnHost(s3, "p1", putGw(s3, "p1", GW_GREEN, 0), C081)
    const green = putSpirit(s3, "p1", GREEN, 1)
    const red = putSpirit(s3, "p1", VANILLA, 1)
    const purple = putSpirit(s3, "p2", C015, 1)
    resolveAction(s3, "p2", purple, { type: "destroy", count: 1, filter: { cost: { max: 9 } } }, green.instanceId)
    resolveAction(s3, "p2", purple, { type: "destroy", count: 1, filter: { cost: { max: 9 } } }, red.instanceId)
    assert(s3.players.p1.field.spirits.includes(green) && !s3.players.p1.field.spirits.includes(red), "緑は残り、赤は破壊される")
}

console.log("=== 4. BS49-005 無双龍マ・ブゥ -龍態- ===")
{
    // e1: オープン3枚から神話ブレイヴ1枚と「無双龍マ・ブゥ」スピリット1枚（神話2枚は取れない）
    const s1 = game("c005-e1")
    const mabu = putSpirit(s1, "p1", C005, 1)
    s1.players.p1.deck = [SAGA_RED, SAGA_WHITE, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    const handBefore = s1.players.p1.hand.length
    goAttack(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: mabu.instanceId }) === null, "BS49-005 e1 アタック成功")
    assert(s1.players.p1.hand.length === handBefore + 1, "神話ブレイヴ2枚あっても1枚だけ手札に加える")

    // e2: 手札に BS48-012 があるときは手札に戻って無料召喚
    const s2 = game("c005-e2-ok")
    const mabu2 = putSpirit(s2, "p1", C005, 3) // Lv2
    s2.players.p1.hand = [MABU_H]
    s2.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    goAttack(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: mabu2.instanceId }) === null, "BS49-005 e2 アタック成功")
    assert(s2.players.p1.hand.includes(C005), "BS49-005が手札に戻る")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === MABU_H), "BS48-012が無料召喚される")

    // e2: 手札に BS48-012 が無いときは戻らない
    const s2ng = game("c005-e2-ng")
    const mabu2ng = putSpirit(s2ng, "p1", C005, 3)
    s2ng.players.p1.hand = []
    s2ng.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    goAttack(s2ng)
    assert(handleAction(s2ng, "p1", { type: "attack", instanceId: mabu2ng.instanceId }) === null, "BS49-005 e2 アタック成功（人態なし）")
    assert(s2ng.players.p1.field.spirits.some((x) => x.instanceId === mabu2ng.instanceId), "人態が無いので場に残る")
}

console.log("=== 5. BS49-015 不気味なぬいぐるみオドール ===")
{
    const c = getCard(C015)
    assert(c.effects.length === 2, "BS49-015 効果節2つ")
    const e1 = c.effects[0]!
    assert(e1.kind === "trashReturnOnNameSummoned" && e1.nameIs === "白姫ドール†アルディラ†" && !("optional" in e1), "BS49-015 e1 強制・完全一致")
    const e2 = c.effects[1]!
    assert(e2.kind === "triggered" && e2.action.type === "suppressOpponentBurst", "BS49-015 e2 suppressOpponentBurst")

    // e1：アルディラ（BS49-022）は次の単位で入るので、名前だけ借りた仮のカードを召喚する
    const TEMP = "TEST-ALDILLA"
    for (const [name, back] of [["白姫ドール†アルディラ†", true], ["白姫ドール†アルディラ†改", false]] as const) {
        CARD_DB.set(TEMP, { ...getCard(VANILLA), cardId: TEMP, name })
        try {
            const s = game(`c015-return-${String(back)}`)
            s.players.p1.hand = [TEMP]
            s.players.p1.trashCards = [C015]
            assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, `${name}を召喚`)
            assert(s.players.p1.hand.includes(C015) === back && s.players.p1.trashCards.includes(C015) === !back, back ? "アルディラの召喚でトラッシュから手札に戻る" : "名前が完全一致でなければ戻らない")
        } finally {
            CARD_DB.delete(TEMP)
        }
    }
}

console.log("=== 6. BS49-056 西風獣フウジャイウイ & BS49-057 南風獣シェヘブウイ ===")
{
    // BS49-056: アタック時に想獣コスト4以下を無料召喚＋1ドロー、BP+1000オーラ
    const s56 = game("c056-atk")
    const f = putSpirit(s56, "p1", C056, 1)
    assert(spiritHasFamily(s56, "p1", f, "想獣"), "想獣確認")
    assert(effectiveBp(s56, "p1", f) === 3000 + 1000, "自分自身も想獣なのでBP+1000")
    s56.players.p1.hand = [SOJU_2]
    const handAfterSummon = 0
    goAttack(s56)
    assert(handleAction(s56, "p1", { type: "attack", instanceId: f.instanceId }) === null, "BS49-056 アタック成功")
    assert(s56.players.p1.field.spirits.some((x) => x.cardId === SOJU_2), "想獣コスト2を無料召喚")
    assert(s56.players.p1.hand.length === handAfterSummon + 1, "召喚したので1ドロー")

    // BS49-056: コア2個から1個は外せるが、最後の1個は外せない
    const s56c = game("c056-core")
    const f2 = putSpirit(s56c, "p1", C056, 2)
    assert(handleAction(s56c, "p1", { type: "moveCore", instanceId: f2.instanceId, direction: "remove" }) === null && f2.cores === 1, "2個から1個は外せる")
    assert(handleAction(s56c, "p1", { type: "moveCore", instanceId: f2.instanceId, direction: "remove" }) !== null && f2.cores === 1, "最後の1個は外せない")
    assert(s56c.players.p1.field.spirits.includes(f2), "場に残る")

    // BS49-057: Lv3合体中アタックでブロック不可
    const s57 = game("c057-unblockable")
    const sh = putSpirit(s57, "p1", C057, 3) // Lv3
    combineBraveOnHost(s57, "p1", sh, C079)
    goAttack(s57)
    assert(handleAction(s57, "p1", { type: "attack", instanceId: sh.instanceId }) === null, "BS49-057 Lv3合体アタック成功")
    const oppBlk = putSpirit(s57, "p2", VANILLA, 1)
    assert(handleAction(s57, "p2", { type: "block", instanceId: oppBlk.instanceId }) !== null, "Lv3合体中はブロックされない")
}

console.log("=== 7. BS49-059 天の巫女姫トリックスター ===")
{
    const s59 = game("c059-summon")
    s59.players.p1.hand = [C059]
    s59.players.p1.deck = [GW_X10, GW_URU, SAGA_RED, SAGA_WHITE, ...Array.from({ length: 30 }, () => VANILLA)]
    assert(handleAction(s59, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BS49-059 召喚成功")
    // 非ウル創界神1枚(GW_X10)と神話ブレイヴ全部(SAGA_RED, SAGA_WHITE)を手札に加え、ウル(GW_URU)はデッキ下
    assert(s59.players.p1.hand.includes(GW_X10), "非ウル創界神を手札に")
    assert(!s59.players.p1.hand.includes(GW_URU), "ウル創界神は手札に加えない")
    assert(s59.players.p1.hand.includes(SAGA_RED) && s59.players.p1.hand.includes(SAGA_WHITE), "神話ブレイヴ全部を手札に")

    // Lv2: 相手のスピリットは効果で回復できない（リフレッシュステップは止めない）
    const s59r = game("c059-cantrefresh")
    putSpirit(s59r, "p1", C059, 3) // Lv2
    const oppR = putSpirit(s59r, "p2", VANILLA, 1)
    oppR.isRested = true
    assert(refreshBlocked(s59r, "p2", oppR, "magic"), "Lv2で効果による回復を止める")
    assert(!refreshBlockedByRule(s59r, "p2", oppR, { by: "step" }), "リフレッシュステップの回復は止めない")
}

console.log("=== 8. BS49-068 鉄兜の神海賊シロイルカイン ===")
{
    const s68 = game("c068-summon")
    s68.players.p1.hand = [C068]
    s68.players.p1.deck = [SHINKAI_4, VANILLA, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    assert(handleAction(s68, "p1", { type: "summon", handIndex: 0, cores: 5 }) === null, "BS49-068 召喚成功")
    assert(s68.players.p1.field.spirits.some((x) => x.cardId === SHINKAI_4), "神海コスト4スピリットを無料召喚")
    assert(s68.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "残りのカードは破棄")
}

console.log("=== 9. BS49-RV002 水龍王リヴァイア ===")
{
    const sRv = game("rv002-summon")
    sRv.players.p1.hand = [CRV2]
    sRv.players.p1.deck = [SAGA_RED, SAGA_WHITE, VANILLA, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    assert(handleAction(sRv, "p1", { type: "summon", handIndex: 0, cores: 4 }) === null, "BS49-RV002 召喚成功")
    assert(sRv.players.p1.hand.includes(SAGA_RED), "赤の神話ブレイヴを手札に")
    assert(!sRv.players.p1.hand.includes(SAGA_WHITE), "白の神話ブレイヴは手札に加えない")

    const sRv2 = game("rv002-atk")
    const rv = putSpirit(sRv2, "p1", CRV2, 7) // Lv3
    const opp3 = putSpirit(sRv2, "p2", VANILLA, 3)
    sRv2.players.p1.trashCards = [MABU_H]
    goAttack(sRv2)
    assert(handleAction(sRv2, "p1", { type: "attack", instanceId: rv.instanceId }) === null, "BS49-RV002 Lv3アタック成功")
    assert(!sRv2.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "コア3個以下を破壊")
    assert(sRv2.players.p1.hand.includes(MABU_H), "破壊できたときトラッシュから古竜を回収")

    // 「破壊できる。そうしたとき、〜を手札に戻す」は、戻すカードが無くても破壊はできる（CONFIRMED_RULES）
    const sRvNoTrash = game("rv002-atk-no-trash")
    const rvNt = putSpirit(sRvNoTrash, "p1", CRV2, 7)
    const oppNt = putSpirit(sRvNoTrash, "p2", VANILLA, 3)
    goAttack(sRvNoTrash)
    assert(handleAction(sRvNoTrash, "p1", { type: "attack", instanceId: rvNt.instanceId }) === null, "アタック（トラッシュに古竜なし）")
    assert(!sRvNoTrash.players.p2.field.spirits.some((x) => x.instanceId === oppNt.instanceId), "トラッシュに古竜が無くても破壊する")

    const sRv2ng = game("rv002-atk-ng")
    const rvNg = putSpirit(sRv2ng, "p1", CRV2, 7)
    putSpirit(sRv2ng, "p2", VANILLA, 4) // コア4個
    sRv2ng.players.p1.trashCards = [MABU_H]
    goAttack(sRv2ng)
    assert(handleAction(sRv2ng, "p1", { type: "attack", instanceId: rvNg.instanceId }) === null, "BS49-RV002 Lv3アタック（対象なし）")
    assert(!sRv2ng.players.p1.hand.includes(MABU_H), "破壊できなければ回収できない")
}

console.log("すべてのチェックに合格しました 🎉（part2200）")
