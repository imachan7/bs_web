// smoke パート1906（BS41 u09：効果で《煌臨》する6枚と、その部品）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { kourinByEffectViable } from "../../server/src/logic/keywords/kourinByEffect"
import { effectiveCost, trashCardCostAs, zoneCardCostAs } from "../../shared/cost"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { hasKeyword, instBaseCost } from "../../shared/rules/level"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { validateBlock, validateTakeLife } from "../../server/src/logic/RuleValidator"

const C021 = "BS41-021" // 虚神将ドグマ・グラード（紫・コスト6）
const C045 = "BS41-045" // 氷河の神皇アバランシュ・バイソンType-0（白・コスト8・煌臨：機獣＆コスト3以上）
const C057 = "BS41-057" // 幻の果物人ポポ（黄・コスト7・煌臨：「果物」）
const CCP04 = "BS41-CP04" // 雷皇龍ジークヴルム（赤・コスト6・selfCostAs:ownLife・【煌激突】）
const CCP08 = "BS41-CP08" // 天使長ソフィア（黄・コスト6・天霊）
const CX05 = "BS41-X05" // 風の熾天使エアリフェル（黄・コスト7・天霊・ownFlashFirst）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・BP1000）
const KYOSHIN_KOURIN = "BS41-RV002" // 激神皇カタストロフドラゴン（赤・虚神・煌臨：コスト6以上＆Lv3）
const KIJUU_5 = "BS40-038" // 煌角獣ギガンテックエルク（白・コスト5・機獣）
const SEIRYU_KOURIN = "BS41-011" // 煌星第二使徒スターゲイズ（赤・星竜・煌臨：星竜＆コスト5以上）
const TENREI_KOURIN = "BS40-053" // 煌天使レジエル（黄・コスト6・天霊・煌臨：黄＆コスト3以上）
const TENREI_5 = "BS40-049" // 智天使ヨフィエル（黄・コスト5・天霊）
const KUDAMONO_ZOUSHOKU = "BS40-050" // 果物人スター・ルーツ（黄・コスト5・【増食】）
const YELLOW_MAGIC = "BS40-090" // リカバリースター（黄・マジック）
const BRAVE_5 = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・コスト5）

console.log("=== 前提: 対象6枚・キーワードの機械確認 ===")
{
    assert(getCard(C021).name === "虚神将ドグマ・グラード", "C021")
    assert(getCard(C045).name === "氷河の神皇アバランシュ・バイソンType-0", "C045")
    assert(getCard(C057).name === "幻の果物人ポポ", "C057")
    assert(getCard(CCP04).name === "雷皇龍ジークヴルム", "CCP04")
    assert(getCard(CCP08).name === "天使長ソフィア", "CCP08")
    assert(getCard(CX05).name === "風の熾天使エアリフェル", "CX05")
    assert(KEYWORD_REGISTRY.kouyousai.label === "煌要塞" && KEYWORD_REGISTRY.kouyousai.grant === "labelOnly", "【煌要塞】")
    assert(KEYWORD_REGISTRY.kouGekitotsu.label === "煌激突" && KEYWORD_REGISTRY.kouGekitotsu.grant === "labelOnly", "【煌激突】")
    assert(!hasKeyword(CCP04, "clash"), "【煌激突】は【激突】に含まれない")
    assert(getCard(KYOSHIN_KOURIN).family.includes("虚神"), "KYOSHIN_KOURIN 虚神")
    assert(getCard(SEIRYU_KOURIN).family.includes("星竜"), "SEIRYU_KOURIN 星竜")
    assert(getCard(TENREI_KOURIN).family.includes("天霊"), "TENREI_KOURIN 天霊")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function soulZone(s: GameState, pid: PlayerId): string {
    return s.players[pid].soulCore?.zone ?? ""
}

function advanceToAttack(s: GameState, pid: PlayerId): void {
    s.turnPlayer = pid
    s.phase = "main"
    assert(handleAction(s, pid, { type: "nextPhase" }) === null, "attack へ移行")
}

console.log("=== 1. BS41-021 虚神将ドグマ・グラード ===")
{
    // 1a: onSummon 2ドロー + Lv2-3 虚神シンボル追加（Lv1では追加なし）
    const s = game("bs41-021-a")
    s.players.p1.hand = [C021]
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "C021 召喚")
    assert(s.players.p1.hand.length === handBefore - 1 + 2, "e1: 召喚時2ドロー")
    const dogma = s.players.p1.field.spirits[0]!
    putSpirit(s, "p1", KYOSHIN_KOURIN, 1)
    assert(instanceSymbolCount(dogma) === 1, "e3 陰性: Lv1 ではシンボル追加なし")
    dogma.cores = 2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(dogma) === 2, "e3 陽性: Lv2 で虚神1体につき紫+1")
}
{
    // 1b: onAttack kourinByEffect（手札/トラッシュ・虚神・条件無視・ソウルコアを置かずに）
    const s = game("bs41-021-b")
    const dogma = putSpirit(s, "p1", C021, 1)
    const host = putSpirit(s, "p1", VANILLA, 1) // コスト1・Lv1（本来 BS41-RV002 の条件コスト6＆Lv3を満たさない）
    s.players.p1.trashCards = [KYOSHIN_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: dogma.instanceId }) === null, "C021 アタック")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KYOSHIN_KOURIN && (sp.kourinOrigins?.length ?? 0) === 1), "e2: 条件無視でトラッシュの虚神が煌臨")
    assert(soulZone(s, "p1") === "reserve", "e2: soul:keep でソウルコアはリザーブに残る")
    assert(s.players.p1.trashCards.length === 0, "トラッシュから取り除かれた")
    assert(host.cardId === KYOSHIN_KOURIN || dogma.cardId === KYOSHIN_KOURIN, "どちらかのスピリットに重なった")
}
{
    // 1c: 陰性（ソウルコアがトラッシュにあると soul:keep は不成立で確認すら出ない）
    const s = game("bs41-021-c", true)
    const dogma = putSpirit(s, "p1", C021, 1)
    s.players.p1.hand = [KYOSHIN_KOURIN]
    s.players.p1.soulCore = { zone: "trash" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: dogma.instanceId }) === null, "C021 アタック（ソウルコアトラッシュ）")
    assert(s.pendingChoice === null, "e2 陰性: ソウルコアがトラッシュでは確認が出ず不発")
    assert(s.players.p1.hand.includes(KYOSHIN_KOURIN), "手札に残る")
}
{
    // 1d: interactiveTargets: true でカード選択（手札/トラッシュ2択）→重ね先選択（2体）を完了
    const s = game("bs41-021-d", true)
    const dogma = putSpirit(s, "p1", C021, 1)
    const host = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [KYOSHIN_KOURIN]
    s.players.p1.trashCards = [KYOSHIN_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: dogma.instanceId }) === null, "C021 アタック（対話）")
    // 任意誘発の確認
    assert(s.pendingChoice !== null, "任意確認が出る")
    const yesOpt = s.pendingChoice!.options![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: yesOpt }) === null, "任意確認を承認")
    // カード選択（手札/トラッシュ両方あるので option 2択）
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 2, "カード選択（手札・トラッシュ2択）")
    const trashOpt = s.pendingChoice!.options!.find((o) => o.includes("トラッシュ"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: trashOpt }) === null, "トラッシュのカードを選ぶ")
    // 重ね先選択（dogma と host の2体）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2, "重ね先選択（2体）")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "host を重ね先に選ぶ")
    assert(host.cardId === KYOSHIN_KOURIN && host.kourinOrigins?.[0] === VANILLA, "選んだカードが選んだ host に重なった")
    assert(s.players.p1.trashCards.length === 0 && s.players.p1.hand.includes(KYOSHIN_KOURIN), "トラッシュから減り手札の1枚は残る")
}

console.log("=== 2. BS41-045 氷河の神皇アバランシュ・バイソンType-0 ===")
{
    // 2a: バーストで煌臨条件を満たさないときは召喚のみ成立（Q6566）＋非煌臨中は【煌要塞】不発
    const s = game("bs41-045-a")
    s.players.p1.burst = C045
    s.players.p1.burstSet = true
    s.players.p1.soulCore = { zone: "reserve" }
    // p1 場に機獣コスト3以上がいない
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2 アタック→p1 バースト発動")
    const bison = s.players.p1.field.spirits.find((sp) => sp.cardId === C045)
    assert(bison !== undefined && (bison.kourinOrigins?.length ?? 0) === 0, "e2 Mode1: 機獣なし時は召喚される")
    assert(s.players.p1.burst === null, "バーストエリアは空")
    // 非煌臨中なので Lv2 でも【煌要塞】は効かない
    bison!.cores = 2
    refreshLevelAsOverrides(s)
    const immNonKourin = boardResistanceAgainst(s, "p1", bison!, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic" })
    assert(immNonKourin === null, "e3 陰性: 非煌臨中では【煌要塞】は効かない")
}
{
    // 2b: バースト Mode2（《煌臨》で重ねる→ソウルコアをトラッシュへ→相手3体デッキ下）＋【煌要塞】
    const s = game("bs41-045-b", true)
    const host = putSpirit(s, "p1", KIJUU_5, 2) // 機獣・コスト5・Lv2コア
    const otherKourinRested = putSpirit(s, "p1", KIJUU_5, 1)
    otherKourinRested.kourinOrigins = [VANILLA]
    otherKourinRested.isRested = true
    const nonKourinRefreshed = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.burst = C045
    s.players.p1.burstSet = true
    s.players.p1.soulCore = { zone: "reserve" }
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp1.instanceId }) === null, "p2 アタック")
    // バースト発動確認
    assert(s.pendingChoice !== null, "バースト発動確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "バースト発動を承認")
    // モード選択（召喚 / 《煌臨》で重ねる の2択）
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 2, "2モード提示")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "《煌臨》で重ねる" }) === null, "Mode2 を選択")
    // 重ね先が2体（host と otherKourinRested）いるので host を選ぶ
    assert(s.pendingChoice?.kind === "target", "重ね先選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "host に煌臨")
    // 残りの選択待ち（デッキ下戻しの対象選択・順番選択など）を解決
    while (s.pendingChoice !== null) {
        const ch = s.pendingChoice
        if (ch.kind === "target") {
            assert(handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! }) === null, "対象選択")
        } else if (ch.kind === "option" && ch.orderPick) {
            assert(handleAction(s, ch.pid, { type: "resolveChoice", order: [...ch.orderPick.keys] }) === null, "順番選択")
        } else if (ch.kind === "option") {
            assert(handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options![0]! }) === null, "選択肢")
        } else {
            break
        }
    }
    assert(host.cardId === C045 && host.kourinOrigins?.[0] === KIJUU_5, "e2 Mode2: バーストから煌臨した")
    assert(soulZone(s, "p1") === "trash", "e2 Mode2: soul:asPrinted でソウルコアがトラッシュへ")
    assert(s.players.p1.burst === null && !s.players.p1.trashCards.includes(C045), "バーストエリア空・トラッシュに二重配置されない")
    assert(s.players.p2.field.spirits.length === 0, "e2 Mode2: 相手スピリット3体がデッキ下へ戻った")
    // 【煌要塞】の陽性・陰性
    refreshLevelAsOverrides(s)
    assert(boardResistanceAgainst(s, "p1", host, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit" }) !== null, "e3 陽性: 回復状態の煌臨中スピリットは耐性あり")
    assert(boardResistanceAgainst(s, "p1", otherKourinRested, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit" }) === null, "e3 陰性: 疲労状態の煌臨中スピリットは耐性なし")
    assert(boardResistanceAgainst(s, "p1", nonKourinRefreshed, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit" }) === null, "e3 陰性: 非煌臨スピリットは耐性なし")
}

console.log("=== 3. BS41-057 幻の果物人ポポ ===")
{
    // 3a: 【増食】でオープンされたときに soul:keep で「果物」スピリットへ即座に《煌臨》＋Lv2 アタック時回復
    const s = game("bs41-057-a")
    s.players.p1.hand = [KUDAMONO_ZOUSHOKU]
    s.players.p1.deck = [C057, VANILLA, ...s.players.p1.deck]
    s.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2, placeSoulCoreFromReserve: false }) === null, "果物人スター・ルーツを召喚→【増食】")
    const popo = s.players.p1.field.spirits.find((sp) => sp.cardId === C057)
    assert(popo !== undefined && popo.kourinOrigins?.[0] === KUDAMONO_ZOUSHOKU, "e2: 【増食】でオープンされたポポが即座に煌臨")
    assert(soulZone(s, "p1") === "reserve", "e2: soul:keep でソウルコアは動かない")
    // Lv2 アタック時：煌臨元1枚破棄で回復
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: popo!.instanceId }) === null, "ポポ Lv2 アタック")
    assert(popo!.isRested === false, "e3: 煌臨元1枚破棄で回復")
    assert((popo!.kourinOrigins?.length ?? 0) === 0, "e3: 煌臨元が破棄された")
    assert(s.players.p1.trashCards.includes(KUDAMONO_ZOUSHOKU), "e3: 煌臨元がトラッシュにある")
}
{
    // 3b: Q6587 陰性（場に「果物」がいない状態で【増食】でポポと果物人が同時に開かれても、召喚前の果物人には重ねられない）
    const s = game("bs41-057-b")
    const nonKudamono = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.deck = [C057, KUDAMONO_ZOUSHOKU, ...s.players.p1.deck]
    s.players.p1.soulCore = { zone: "reserve" }
    resolveAction(
        s,
        "p1",
        nonKudamono,
        {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", keyword: "zoushoku", count: 2 },
                { type: "moveCards", from: "revealed", count: 1, dest: "summon", pay: "free", optional: true, summonedBy: "zoushoku", pick: { cardType: "spirit", family: "漂精", cost: { max: 6 } } },
                { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
            ],
        },
    )
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === C057), "e2 陰性(Q6587): 同じ増食で出る予定の果物人には重ねられない")
    assert(s.players.p1.trashCards.includes(C057), "重なれずトラッシュへ")
}

console.log("=== 4. BS41-CP04 雷皇龍ジークヴルム ===")
{
    // 4a: selfCostAs（手札・トラッシュ・デッキ・手元）。場では本来の6のまま（2026-12-26 ユーザー確認）
    const s = game("bs41-cp04-a")
    s.players.p1.life = 5
    const card = getCard(CCP04)
    assert(zoneCardCostAs(s, "p1", card, "hand") === 5, "手札コスト＝ライフ5")
    assert(effectiveCost(s, "p1", card, false, [], false, true) === 5, "召喚コスト＝ライフ5")
    assert(trashCardCostAs(s, "p1", card) === 5, "トラッシュコスト＝ライフ5")
    assert(zoneCardCostAs(s, "p1", card, "deck") === 5, "デッキコスト＝ライフ5")
    assert(zoneCardCostAs(s, "p1", card, "tegamoto") === 5, "手元コスト＝ライフ5")

    const sieg = putSpirit(s, "p1", CCP04, 3) // Lv2
    assert(instBaseCost(sieg) === 6, "場ではライフ5でもコスト6")
    s.players.p1.life = 2
    refreshLevelAsOverrides(s)
    assert(instBaseCost(sieg) === 6, "ライフ2になっても場ではコスト6")
    assert(zoneCardCostAs(s, "p1", card, "hand") === 2, "ライフ2になると手札コストも2")
    assert(effectiveCost(s, "p1", card, false, [], false, true) === 1, "ライフ2・場赤1軽減で召喚コストは1")

    // 合体ブレイヴのコストは通常どおり加算される
    const brave = createInstance(BRAVE_5, s.turn, 0)
    attachBrave(s, "p1", sieg, brave)
    assert(instBaseCost(sieg) === 6 + 5, "合体時は本来の6 + ブレイヴ5 = 11")
}
{
    // 4b: 【煌激突】（ブロック強制＋ブロック時に手札から自身へ煌臨）＋Lv2 ownKourinStacking 星竜でライフ1削り
    const s = game("bs41-cp04-b")
    s.players.p1.life = 5 // 場ではコスト6なので BS41-011（星竜＆コスト5以上）の煌臨条件を満たす
    const sieg = putSpirit(s, "p1", CCP04, 3) // Lv2
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SEIRYU_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sieg.instanceId }) === null, "CP04 アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(validateTakeLife(s, "p2") !== null, "e2: 【煌激突】でライフ受け不可")
    const oppLifeBefore = s.players.p2.life
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "p2 ブロック→e3 煌臨＋e4 ライフ削り")
    assert(sieg.cardId === SEIRYU_KOURIN && sieg.kourinOrigins?.[0] === CCP04, "e3: ブロック時に星竜が自身へ煌臨")
    assert(soulZone(s, "p1") === "reserve", "e3: soul:keep でソウルコアは動かない")
    assert(s.players.p2.life === oppLifeBefore - 1, "e4: Lv2 自分のアタックステップで星竜が煌臨するとき相手ライフ-1")
}
{
    // 4c: ライフ3でも場の CP04 はコスト6なので、コスト5以上条件の BS41-011 が煌臨できる
    const s = game("bs41-cp04-c")
    s.players.p1.life = 3
    const sieg = putSpirit(s, "p1", CCP04, 3)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SEIRYU_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sieg.instanceId }) === null, "CP04 アタック（ライフ3）")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "p2 ブロック")
    assert(sieg.cardId === SEIRYU_KOURIN, "e1+e3: ライフ3でも場ではコスト6なので煌臨できる")
}

console.log("=== 5. BS41-CP08 天使長ソフィア ===")
{
    // 5a: onSummon 天霊召喚（同名除外）→召喚したスピリットに手札から煌臨（soul:keep）
    const s = game("bs41-cp08-a", true)
    s.players.p1.hand = [CCP08, CCP08, TENREI_5, TENREI_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2, placeSoulCoreFromReserve: false }) === null, "ソフィア召喚")
    // 召喚時効果の任意確認
    assert(s.pendingChoice !== null, "ソフィア召喚時確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "召喚時効果を承認")
    // 手札の天霊選択（同名 CCP08 は除外され、TENREI_5 と TENREI_KOURIN のみ候補）
    assert(s.pendingChoice?.kind === "card", "召喚する天霊カード選択")
    const tenrei5Idx = s.players.p1.hand.indexOf(TENREI_5)
    assert(!s.pendingChoice!.cardIndices!.includes(s.players.p1.hand.indexOf(CCP08)), "e1 陰性: 同名の天使長ソフィアは召喚候補から除外")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: tenrei5Idx }) === null, "TENREI_5 を召喚")
    // 置くコア数選択（interactiveTargets=true の無償召喚）
    if (s.pendingChoice?.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "召喚時の置くコア数を選択")
    }
    // 煌臨するカード選択（TENREI_KOURIN のみ）
    assert(s.pendingChoice?.kind === "card", "煌臨するカード選択")
    const kourinIdx = s.players.p1.hand.indexOf(TENREI_KOURIN)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: kourinIdx }) === null, "TENREI_KOURIN を lastSummoned に煌臨")
    const stacked = s.players.p1.field.spirits.find((sp) => sp.cardId === TENREI_KOURIN)
    assert(stacked !== undefined && stacked.kourinOrigins?.[0] === TENREI_5, "e1: 召喚した天霊に手札から煌臨")
    assert(soulZone(s, "p1") === "reserve", "e1: soul:keep でソウルコアは動かない")
    assert(s.players.p1.hand.includes(CCP08), "e1 陰性: 同名の天使長ソフィアは手札に残る")

    // 5b: Lv2-3 onAttack → atBattleEnd でトラッシュの黄マジック回収
    s.interactiveTargets = false
    const sophia = s.players.p1.field.spirits.find((sp) => sp.cardId === CCP08)!
    s.players.p1.trashCards = [YELLOW_MAGIC]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: sophia.instanceId }) === null, "ソフィア Lv2 アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2 ライフ受け→バトル終了")
    assert(s.players.p1.hand.includes(YELLOW_MAGIC) && !s.players.p1.trashCards.includes(YELLOW_MAGIC), "e2: バトル終了時にトラッシュの黄マジック回収")
}

console.log("=== 6. BS41-X05 風の熾天使エアリフェル ===")
{
    // 6a: step(attack, own) 天霊を手札から煌臨＋Lv2-3 ownFlashFirst（フラッシュ①②ともにアタック側先手）＋Lv3 ブロック不可＆ターン1回回復
    const s = game("bs41-x05-a")
    const host = putSpirit(s, "p1", TENREI_5, 1) // 黄・コスト5（先頭にして非対話での重ね先にする）
    const aerif = putSpirit(s, "p1", CX05, 3) // Lv3
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TENREI_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    advanceToAttack(s, "p1")
    // e1: アタックステップ開始時に手札の天霊が煌臨
    assert(host.cardId === TENREI_KOURIN && host.kourinOrigins?.[0] === TENREI_5, "e1: アタックステップ開始時に手札の天霊が煌臨")
    assert(soulZone(s, "p1") === "reserve", "e1: soul:keep")

    // e2 + e3: アタック宣言
    assert(handleAction(s, "p1", { type: "attack", instanceId: aerif.instanceId }) === null, "エアリフェル Lv3 アタック")
    assert(s.isFlashTiming === true && s.priorityPlayer === "p1", "e2(Q6635): フラッシュ①はアタック側(p1)から先手")
    assert(aerif.isRested === false, "e3: 煌臨中がいるので1回目アタックで回復")
    // 2連続パスでフラッシュ閉じる
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(s.isFlashTiming === true && s.priorityPlayer === "p2", "p1 パス後は p2 へ")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(s.isFlashTiming === false, "2連続パスでフラッシュ終了")
    // e3: ブロック不可
    assert(validateBlock(s, "p2", oppBlocker.instanceId) !== null, "e3: 煌臨中がいるのでブロック不可")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ受け")

    // 2回目アタック：oncePerTurn により回復はしないがブロック不可は付く
    assert(handleAction(s, "p1", { type: "attack", instanceId: aerif.instanceId }) === null, "エアリフェル 2回目アタック")
    assert(aerif.isRested === true, "e3 陰性: ターン1回なので2回目は回復しない")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(validateBlock(s, "p2", oppBlocker.instanceId) !== null, "e3: 2回目もブロック不可は効く")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ受け")

    // ブロック後のフラッシュ②でも ownFlashFirst がアタック側先手になる
    const normalAtk = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: normalAtk.instanceId }) === null, "通常スピリットでアタック")
    assert(s.priorityPlayer === "p1", "フラッシュ①先手は p1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null, "p2 ブロック")
    assert(s.isFlashTiming === true && s.priorityPlayer === "p1", "e2: ブロック後のフラッシュ②もアタック側(p1)から先手")
}
{
    // 6b: 陰性（Lv1 では ownFlashFirst 不発、煌臨中なしでは e3 不発）
    const s = game("bs41-x05-b")
    const aerif = putSpirit(s, "p1", CX05, 1) // Lv1
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: aerif.instanceId }) === null, "Lv1 アタック")
    assert(s.isFlashTiming === true && s.priorityPlayer === "p2", "e2 陰性: Lv1 では通常の防御側(p2)先手")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(validateBlock(s, "p2", oppBlocker.instanceId) === null, "e3 陰性: ブロック可能")
}
{
    // 6c: kourinByEffectViable 単体チェック（《煌臨》を持たないカードは候補にならない）
    const s = game("bs41-x05-c")
    putSpirit(s, "p1", TENREI_5, 1)
    s.players.p1.hand = [TENREI_5] // 天霊だが《煌臨》を持たない
    s.players.p1.soulCore = { zone: "reserve" }
    assert(
        !kourinByEffectViable(s, "p1", null, {
            type: "kourinByEffect",
            card: { from: ["hand"], pick: { family: "天霊" } },
            target: { choose: {} },
            soul: "keep",
            condition: "asPrinted",
        }),
        "《煌臨》を持たないカードは候補にならない",
    )
}

console.log("✅ part1906 完了")
