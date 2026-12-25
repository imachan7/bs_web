// smoke パート1967（CB01 u03：ウルトラマンオーブ5枚＋絆の力、おかりします！／FC1-1 revealHandGroups・FC1-6 beforeOnKourinOpen）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import {
    canAssignCardsToGroups,
    maxMatchingCardsForGroups,
    selectableIndicesForGroups,
} from "../../shared/rules/revealGroups"
import type { CardInstance, GameState, PlayerId } from "../../server/src/type"

const C040 = "CB01-040" // ウルトラマンオーブ エメリウムスラッガー（青・コスト6）
const C041 = "CB01-041" // ウルトラマンオーブ スペシウムゼペリオン（青・コスト6）
const C043 = "CB01-043" // ウルトラマンオーブ ライトニングアタッカー（青・コスト6）
const C049 = "CB01-049" // ウルトラマンオーブ サンダーブレスター（青・コスト7）
const CX06 = "CB01-X06" // ウルトラマンオーブ オーブトリニティ（青・コスト8）
const C055 = "CB01-055" // 絆の力、おかりします！（青・ネクサス・コスト3）

// 補助カード（実在データ）
const VICTORY = "CB01-033" // ウルトラマンビクトリー（コスト3・ウルトラマン・ビクトリー）
const GINGA = "CB01-036" // ウルトラマンギンガ（コスト4・ウルトラマン・ギンガ）
const X_ULTRA = "CB01-039" // ウルトラマンエックス（コスト5・ウルトラマン・エックス）
const MEBIUS = "CB01-044" // ウルトラマンメビウス（コスト6・ウルトラマン）
const ZERO = "CB01-045" // ウルトラマンゼロ（コスト7・ウルトラマン・ゼロ）
const ORIGIN = "CB01-047" // ウルトラマンオーブ オーブオリジン（コスト9・ウルトラマンオーブ・煌臨時なし）
const TIGA = "CB01-X05" // ウルトラマンティガ（コスト8・ウルトラマン・ティガ）
const BELIAL = "CB01-050" // 銀河皇帝カイザーベリアル（コスト7・ベリアル）
const SEVEN = "BS40-009" // 煌刃皇セブンソードタイガー（コスト7・セブン）
const VANILLA = "CB01-004" // 宇宙怪獣ベムラー（コスト3・バニラ）
const FODDER4 = "CB01-006" // 火ノ魔王獣マガパンドン（コスト4）
const FODDER5 = "CB01-007" // 宇宙恐竜ハイパーゼットン（ギガント）（コスト5）
const FODDER6 = "CB01-012" // 大魔王獣マガオロチ（コスト6）
const FODDER7 = "CB01-013" // 光ノ魔王獣マガゼットン（コスト7）
const FODDER8 = "CB01-024" // 百体怪獣ベリュドラ（コスト8）
const FODDER10 = "CB01-029" // 奇機械怪獣デアボリック（コスト10）
const FODDER12 = "CB01-X02" // 滅亡の邪神ハイパーゼットン（イマーゴ）（コスト12）
const NON_ORB_KOURIN = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト4以上煌臨・煌臨時あり）

// 機械チェック（カード名・種別・コスト・効果数）
{
    assert(getCard(C040).name === "ウルトラマンオーブ エメリウムスラッガー" && getCard(C040).effects.length === 3, "CB01-040")
    assert(getCard(C041).name === "ウルトラマンオーブ スペシウムゼペリオン" && getCard(C041).effects.length === 2, "CB01-041")
    assert(getCard(C043).name === "ウルトラマンオーブ ライトニングアタッカー" && getCard(C043).effects.length === 2, "CB01-043")
    assert(getCard(C049).name === "ウルトラマンオーブ サンダーブレスター" && getCard(C049).effects.length === 3, "CB01-049")
    assert(getCard(CX06).name === "ウルトラマンオーブ オーブトリニティ" && getCard(CX06).effects.length === 3, "CB01-X06")
    assert(getCard(C055).name === "絆の力、おかりします！" && getCard(C055).type === "nexus" && getCard(C055).effects.length === 1, "CB01-055")
    assert(getCard(VICTORY).name.includes("ビクトリー") && getCard(GINGA).name.includes("ギンガ"), "補助1")
    assert(getCard(X_ULTRA).name.includes("エックス") && getCard(ZERO).name.includes("ゼロ"), "補助2")
    assert(getCard(TIGA).name.includes("ティガ") && getCard(BELIAL).name.includes("ベリアル") && getCard(SEVEN).name.includes("セブン"), "補助3")
    assert(getCard(FODDER4).cost === 4 && getCard(FODDER5).cost === 5 && getCard(FODDER6).cost === 6, "補助コスト4-6")
    assert(getCard(FODDER7).cost === 7 && getCard(FODDER8).cost === 8 && getCard(FODDER10).cost === 10 && getCard(FODDER12).cost === 12, "補助コスト7-12")
}

function lvCores(cardId: string, lv: number): number {
    const def = getCard(cardId).levels?.find((l) => l.level === lv)
    assert(def !== undefined, `${cardId} に Lv${lv} がない`)
    return def!.cores
}

function makeGame(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.reserve = 6
    s.players.p2.reserve = 6
    s.players.p1.deck = Array.from({ length: 15 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 15 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// p1 のフラッシュ優先権を作る（アタック宣言 → p2 パス）
function enterP1Flash(s: GameState, attacker?: CardInstance): void {
    const atk = attacker ?? put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言が通る")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパスが通る")
}

// 相手アタックステップで p1 にフラッシュ優先権を作る
function enterOppAttackP1Flash(s: GameState): void {
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック宣言が通る")
}

function finishBattle(s: GameState): void {
    for (let i = 0; i < 4 && s.battle; i++) {
        if (handleAction(s, "p2", { type: "takeLife" }) === null) break
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
    }
}

console.log("=== 1. CB01-040 ウルトラマンオーブ エメリウムスラッガー ===")
{
    // e1 + e2(2枚公開): セブン＋ゼロ公開 → ボイドから2コア増え、手札に残り、revealイベントが飛ぶ
    const s = makeGame("c040-2")
    const host = put(s, "p1", VICTORY, 2)
    const nonUltra = put(s, "p1", VANILLA, 2)
    s.players.p1.hand = [C040, SEVEN, ZERO, VANILLA]
    // メインステップでは煌臨不可
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "040-e1(動かない): メインステップ不可")
    s.phase = "attack"
    enterP1Flash(s)
    // 非ウルトラマンには煌臨不可
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonUltra.instanceId }) !== null, "040-e1(動かない): 非ウルトラマン不可")
    const eventsBefore = s.events.length
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "040-e1: 煌臨成功")
    const orb = s.players.p1.field.spirits.find((x) => x.instanceId === host.instanceId)!
    assert(orb.cardId === C040 && orb.cores === 4, `040-e2(2枚): 2+2=4コア（実際:${orb.cores}）`)
    assert(s.players.p1.hand.length === 3 && s.players.p1.hand.includes(SEVEN) && s.players.p1.hand.includes(ZERO), "040-e2(Q12851): 見せたカードは手札に残る")
    const revealEv = s.events.slice(eventsBefore).find((ev) => ev.type === "reveal")
    assert(revealEv !== undefined && revealEv.type === "reveal" && revealEv.cardIds.length === 2, "040-e2: 相手へ公開イベントが飛ぶ")

    // e3: Lv2【煌臨中】アタック時 コスト5以下1体破壊（コスト6は残る）
    finishBattle(s)
    orb.cores = lvCores(C040, 2)
    refreshLevelAsOverrides(s)
    const opp5 = put(s, "p2", FODDER5, 1)
    const opp6 = put(s, "p2", FODDER6, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: orb.instanceId }) === null, "040-e3: アタック成功")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId), "040-e3: コスト5以下を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp6.instanceId), "040-e3: コスト6は破壊されない")

    // e2(同一グループ2枚: Q12852): セブン2枚だけ → 1枚分(+1コア)しか数えない
    const sDup = makeGame("c040-dup")
    const hostDup = put(sDup, "p1", VICTORY, 2)
    sDup.players.p1.hand = [C040, SEVEN, SEVEN]
    enterP1Flash(sDup)
    assert(handleAction(sDup, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostDup.instanceId }) === null, "040-e2(同一グループ): 煌臨成功")
    assert(hostDup.cores === 3, `040-e2(Q12852): セブン2枚でも1枚分(+1)で3コア（実際:${hostDup.cores}）`)

    // e2(0枚): 対象なし → +0コア
    const s0 = makeGame("c040-0")
    const host0 = put(s0, "p1", VICTORY, 2)
    s0.players.p1.hand = [C040, VANILLA]
    enterP1Flash(s0)
    assert(handleAction(s0, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host0.instanceId }) === null, "040-e2(0枚): 煌臨成功")
    assert(host0.cores === 2, `040-e2(0枚): 0枚公開でコア増えず2のまま（実際:${host0.cores}）`)

    // e3(動かない): Lv1では不発、非煌臨Lv2でも不発
    finishBattle(s0)
    host0.cores = lvCores(C040, 1)
    refreshLevelAsOverrides(s0)
    const oppLv1 = put(s0, "p2", FODDER5, 1)
    assert(handleAction(s0, "p1", { type: "attack", instanceId: host0.instanceId }) === null, "040-e3(Lv1): アタック")
    assert(s0.players.p2.field.spirits.some((x) => x.instanceId === oppLv1.instanceId), "040-e3(動かない): Lv1では破壊しない")

    const sPlain = makeGame("c040-plain")
    const plain = put(sPlain, "p1", C040, lvCores(C040, 2))
    const oppPlain = put(sPlain, "p2", FODDER5, 1)
    assert(handleAction(sPlain, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "040-e3(非煌臨): アタック")
    assert(sPlain.players.p2.field.spirits.some((x) => x.instanceId === oppPlain.instanceId), "040-e3(動かない): 非煌臨では破壊しない")
}

console.log("=== 2. CB01-041 ウルトラマンオーブ スペシウムゼペリオン ===")
{
    // e1 + e2(1枚: ティガ): コスト6以下1体破壊・コスト7は残る
    const s = makeGame("c041-1")
    const host = put(s, "p1", VICTORY, 2)
    const opp6 = put(s, "p2", FODDER6, 1)
    const opp7 = put(s, "p2", FODDER7, 1)
    s.players.p1.hand = [C041, TIGA, TIGA]
    enterP1Flash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "041-e1: 煌臨成功")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp6.instanceId), "041-e2: ティガ公開でコスト6以下を1体破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp7.instanceId), "041-e2: コスト7は破壊されない")
    assert(s.players.p1.hand.length === 2, "041-e2: 見せたティガは手札に残る")

    // e2(0枚): 対象なし → 破壊0体
    const s0 = makeGame("c041-0")
    const host0 = put(s0, "p1", VICTORY, 2)
    const opp6b = put(s0, "p2", FODDER6, 1)
    s0.players.p1.hand = [C041, VANILLA]
    enterP1Flash(s0)
    assert(handleAction(s0, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host0.instanceId }) === null, "041-e2(0枚): 煌臨成功")
    assert(s0.players.p2.field.spirits.some((x) => x.instanceId === opp6b.instanceId), "041-e2(0枚): 破壊されない")
}

console.log("=== 3. CB01-043 ウルトラマンオーブ ライトニングアタッカー ===")
{
    // e2(2枚公開): 2ドロー → 破棄0枚（手札 2→4）
    const s2 = makeGame("c043-2")
    const host2 = put(s2, "p1", VICTORY, 2)
    s2.players.p1.hand = [C043, GINGA, X_ULTRA]
    enterP1Flash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "043-e2(2枚): 煌臨成功")
    assert(s2.players.p1.hand.length === 4 && s2.players.p1.trashCards.length === 0, `043-e2(2枚): 2ドロー破棄0枚（手札:${s2.players.p1.hand.length} トラッシュ:${s2.players.p1.trashCards.length}）`)

    // e2(1枚公開): 2ドロー → 破棄1枚（手札 2→3、トラッシュ 1）
    const s1 = makeGame("c043-1")
    const host1 = put(s1, "p1", VICTORY, 2)
    s1.players.p1.hand = [C043, GINGA, VANILLA]
    enterP1Flash(s1)
    assert(handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host1.instanceId }) === null, "043-e2(1枚): 煌臨成功")
    assert(s1.players.p1.hand.length === 3 && s1.players.p1.trashCards.length === 1, `043-e2(1枚): 2ドロー破棄1枚（手札:${s1.players.p1.hand.length} トラッシュ:${s1.players.p1.trashCards.length}）`)

    // e2(0枚公開): 2ドロー → 破棄2枚（手札 1→1、トラッシュ 2）
    const s0 = makeGame("c043-0")
    const host0 = put(s0, "p1", VICTORY, 2)
    s0.players.p1.hand = [C043, VANILLA]
    enterP1Flash(s0)
    assert(handleAction(s0, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host0.instanceId }) === null, "043-e2(0枚): 煌臨成功")
    assert(s0.players.p1.hand.length === 1 && s0.players.p1.trashCards.length === 2, `043-e2(0枚): 2ドロー破棄2枚（手札:${s0.players.p1.hand.length} トラッシュ:${s0.players.p1.trashCards.length}）`)
}

console.log("=== 4. CB01-049 ウルトラマンオーブ サンダーブレスター ===")
{
    // e1: コスト4以上＆「ウルトラマン」条件
    const s = makeGame("c049")
    const cost3Ultra = put(s, "p1", VICTORY, 2) // コスト3・ウルトラマン（不可）
    const cost4NonUltra = put(s, "p1", FODDER4, 2) // コスト4・非ウルトラマン（不可）
    const cost4Ultra = put(s, "p1", GINGA, 2) // コスト4・ウルトラマン（可）
    const oppSp = put(s, "p2", FODDER8, 4) // コア4個
    s.players.p1.hand = [C049, BELIAL]
    enterP1Flash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost3Ultra.instanceId }) !== null, "049-e1(動かない): コスト3不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost4NonUltra.instanceId }) !== null, "049-e1(動かない): 非ウルトラマン不可")
    const oppResBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost4Ultra.instanceId }) === null, "049-e1: コスト4ウルトラマンへ煌臨成功")
    // e2: ベリアル1枚公開 → 2*1=2コアをリザーブへ
    assert(oppSp.cores === 2 && s.players.p2.reserve === oppResBefore + 2, `049-e2: 2コア除去（残り:${oppSp.cores} リザーブ増:${s.players.p2.reserve - oppResBefore}）`)

    // e3: Lv2【煌臨中】アタック時 コスト5/6/7を1体破壊（コスト4・8は不可）
    finishBattle(s)
    cost4Ultra.cores = lvCores(C049, 2)
    refreshLevelAsOverrides(s)
    const opp4 = put(s, "p2", FODDER4, 1)
    const opp7 = put(s, "p2", FODDER7, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: cost4Ultra.instanceId }) === null, "049-e3: アタック成功")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp7.instanceId), "049-e3: コスト7を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp4.instanceId), "049-e3: コスト4は残る")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "049-e3: コスト8は残る")

    // e3(動かない): コスト4と8だけなら破壊しない、Lv1・非煌臨でも不発
    finishBattle(s)
    cost4Ultra.isRested = false
    const err049b = handleAction(s, "p1", { type: "attack", instanceId: cost4Ultra.instanceId })
    assert(err049b === null, `049-e3(対象外のみ): アタック (${err049b})`)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp4.instanceId) && s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "049-e3(動かない): コスト4・8は破壊しない")

    const sPlain = makeGame("c049-plain")
    const plain = put(sPlain, "p1", C049, lvCores(C049, 2))
    const opp5 = put(sPlain, "p2", FODDER5, 1)
    assert(handleAction(sPlain, "p1", { type: "attack", instanceId: plain.instanceId }) === null, "049-e3(非煌臨): アタック")
    assert(sPlain.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId), "049-e3(動かない): 非煌臨は不発")
}

console.log("=== 5. CB01-X06 ウルトラマンオーブ オーブトリニティ ===")
{
    // e1: コスト6以上＆「ウルトラマン」条件
    const s = makeGame("cx06")
    const cost5Ultra = put(s, "p1", X_ULTRA, 2) // コスト5（不可）
    const cost6NonUltra = put(s, "p1", FODDER6, 2) // コスト6・非ウルトラマン（不可）
    const cost6Ultra = put(s, "p1", MEBIUS, 3) // コスト6・ウルトラマン（可）
    const opp5 = put(s, "p2", FODDER5, 1)
    const opp8 = put(s, "p2", FODDER8, 1)
    const opp10 = put(s, "p2", FODDER10, 1)
    const opp12 = put(s, "p2", FODDER12, 1)
    s.players.p1.hand = [CX06, GINGA, VICTORY, X_ULTRA]
    enterP1Flash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost5Ultra.instanceId }) !== null, "X06-e1(動かない): コスト5不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost6NonUltra.instanceId }) !== null, "X06-e1(動かない): 非ウルトラマン不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost6Ultra.instanceId }) === null, "X06-e1: コスト6ウルトラマンへ煌臨成功")

    // e2: 3枚公開（ギンガ・ビクトリー・エックス）→ コスト10以下3体破壊、コスト12は残る
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId), "X06-e2: コスト5破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp8.instanceId), "X06-e2: コスト8破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp10.instanceId), "X06-e2: コスト10破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp12.instanceId), "X06-e2: コスト12は残る")

    // e3: Lv2 アタック中フラッシュ 煌臨元1枚破棄 → 自身回復
    finishBattle(s)
    // Lv1 では起動不可
    cost6Ultra.cores = lvCores(CX06, 1)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: cost6Ultra.instanceId }) === null, "X06-e3(Lv1): アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: cost6Ultra.instanceId, effectId: "CB01-X06-e3" }) !== null, "X06-e3(動かない): Lv1では起動不可")
    finishBattle(s)

    // Lv2 アタック中なら起動して煌臨元がトラッシュへ行き、自身回復
    cost6Ultra.isRested = false
    cost6Ultra.cores = lvCores(CX06, 2)
    refreshLevelAsOverrides(s)
    const errX06b = handleAction(s, "p1", { type: "attack", instanceId: cost6Ultra.instanceId })
    assert(errX06b === null, `X06-e3(Lv2): アタック (${errX06b})`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(Boolean(cost6Ultra.isRested) && (cost6Ultra.kourinOrigins?.length ?? 0) === 1, "X06-e3: 起動前は疲労・煌臨元1枚")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: cost6Ultra.instanceId, effectId: "CB01-X06-e3" }) === null, "X06-e3: 起動成功")
    assert(!cost6Ultra.isRested, "X06-e3: 自身が回復する")
    assert((cost6Ultra.kourinOrigins?.length ?? 0) === 0 && s.players.p1.trashCards.includes(MEBIUS), "X06-e3: 煌臨元メビウスがトラッシュへ")

    // 煌臨元0枚では起動不可
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: cost6Ultra.instanceId, effectId: "CB01-X06-e3" }) !== null, "X06-e3(動かない): 煌臨元0枚では起動不可")
}

console.log("=== 6. CB01-055 絆の力、おかりします！（FC1-6） ===")
{
    // 6-1: 自分アタックステップ。デッキ上3枚[セブン, ゼロ, ベムラー] → セブン・ゼロを手札へ、ベムラー破棄 → 直後の040煌臨時で2枚公開して+2コア（Q23718）
    const s = makeGame("c055-own")
    put(s, "p1", C055, 1)
    const host = put(s, "p1", VICTORY, 2)
    s.players.p1.hand = [C040]
    s.players.p1.deck = [SEVEN, ZERO, VANILLA, FODDER4, FODDER5]
    enterP1Flash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "055: 自分アタックステップで煌臨成功")
    assert(host.cores === 4, `055+040(Q23718): 055で回収した2枚を見せて+2コア→4コア（実際:${host.cores}）`)
    assert(s.players.p1.hand.includes(SEVEN) && s.players.p1.hand.includes(ZERO), "055: セブンとゼロが手札にある")
    assert(s.players.p1.trashCards.includes(VANILLA), "055: 残りのベムラーが破棄された")
    assert(s.players.p1.deck.length === 2, "055: デッキが3枚減った")

    // 6-2: 相手アタックステップでも発揮する（お互いのアタックステップ）
    const sOpp = makeGame("c055-opp")
    put(sOpp, "p1", C055, 1)
    const hostOpp = put(sOpp, "p1", VICTORY, 2)
    sOpp.players.p1.hand = [C040]
    sOpp.players.p1.deck = [SEVEN, VANILLA, VANILLA, FODDER4]
    enterOppAttackP1Flash(sOpp)
    assert(handleAction(sOpp, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOpp.instanceId }) === null, "055(相手アタック): 煌臨成功")
    assert(hostOpp.cores === 3 && sOpp.players.p1.hand.includes(SEVEN) && sOpp.players.p1.trashCards.length === 2, "055(相手アタック): セブン回収→+1コア＆2枚破棄")

    // 6-3: 055が2枚並んでいるときは1枚ずつ順番に発揮（1枚目でセブン回収、2枚目でゼロ回収 → 煌臨時で2枚見せて+2コア）
    const sTwo = makeGame("c055-two")
    put(sTwo, "p1", C055, 1)
    put(sTwo, "p1", C055, 1)
    const hostTwo = put(sTwo, "p1", VICTORY, 2)
    sTwo.players.p1.hand = [C040]
    sTwo.players.p1.deck = [SEVEN, VANILLA, VANILLA, ZERO, VANILLA, VANILLA, FODDER4]
    enterP1Flash(sTwo)
    assert(handleAction(sTwo, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostTwo.instanceId }) === null, "055(2枚並び): 煌臨成功")
    assert(hostTwo.cores === 4, `055(2枚並び): 2回オープンでセブン+ゼロ回収→+2コア（実際:${hostTwo.cores}）`)
    assert(sTwo.players.p1.deck.length === 1 && sTwo.players.p1.trashCards.length === 4, "055(2枚並び): 計6枚オープンし4枚破棄")

    // 6-4(動かない): ウルトラマンオーブ以外（BS40-009）の煌臨時では不発
    const sNonOrb = makeGame("c055-nonorb")
    put(sNonOrb, "p1", C055, 1)
    const redHost = put(sNonOrb, "p1", FODDER4, 2) // 赤・コスト4
    sNonOrb.players.p1.hand = [NON_ORB_KOURIN]
    const deckLenBefore = sNonOrb.players.p1.deck.length
    enterP1Flash(sNonOrb)
    assert(handleAction(sNonOrb, "p1", { type: "kourin", handIndex: 0, targetInstanceId: redHost.instanceId }) === null, "055(動かない): 非オーブ煌臨")
    assert(sNonOrb.players.p1.deck.length === deckLenBefore, "055(動かない): 非オーブでは055は不発でデッキ枚数変わらず")

    // 6-5(動かない): 『煌臨時』を持たないオーブ（CB01-047 オーブオリジン）では不発
    const sNoTrig = makeGame("c055-notrig")
    put(sNoTrig, "p1", C055, 1)
    const orbHost = put(sNoTrig, "p1", C040, 2)
    sNoTrig.players.p1.hand = [ORIGIN]
    const deckLenBefore2 = sNoTrig.players.p1.deck.length
    enterP1Flash(sNoTrig)
    assert(handleAction(sNoTrig, "p1", { type: "kourin", handIndex: 0, targetInstanceId: orbHost.instanceId }) === null, "055(動かない): 煌臨時なしオーブ煌臨")
    assert(sNoTrig.players.p1.deck.length === deckLenBefore2, "055(動かない): 煌臨時効果がないため055は不発")
}

console.log("=== 7. 対話選択（interactiveTargets: true）と共通二部マッチング境界 ===")
{
    // 7-1: FC1-1 対話選択（トグル選択・同一グループ2枚目の除外・解除・確定・0枚確定）
    const s = makeGame("fc1-1-ui", true)
    const host = put(s, "p1", VICTORY, 2)
    s.players.p1.hand = [C040, SEVEN, SEVEN, ZERO, VANILLA]
    enterP1Flash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "7-1: 煌臨開始")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "hand", "7-1: 手札選択待ちになる")
    // 手札は [SEVEN(0), SEVEN(1), ZERO(2), VANILLA(3)]
    assert(
        JSON.stringify(s.pendingChoice!.cardIndices) === JSON.stringify([0, 1, 2]),
        `7-1: 初期候補は0,1,2（実際:${JSON.stringify(s.pendingChoice!.cardIndices)}）`,
    )
    // 0番（SEVEN）を選択 → 1番（SEVEN）が候補から消え、2番（ZERO）は残る（0番は選択解除用に残る）
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "7-1: SEVEN(0)を選択")
    assert(
        JSON.stringify(s.pendingChoice?.selectedCardIndices) === JSON.stringify([0]) &&
            JSON.stringify(s.pendingChoice?.cardIndices) === JSON.stringify([0, 2]),
        `7-1: 同一グループ2枚目が除外される（selected:${JSON.stringify(s.pendingChoice?.selectedCardIndices)} indices:${JSON.stringify(s.pendingChoice?.cardIndices)}）`,
    )
    // 0番をもう一度押して解除 → 1番が戻る
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "7-1: SEVEN(0)を解除")
    assert(
        JSON.stringify(s.pendingChoice?.selectedCardIndices) === JSON.stringify([]) &&
            JSON.stringify(s.pendingChoice?.cardIndices) === JSON.stringify([0, 1, 2]),
        "7-1: 解除すると1番が候補へ戻る",
    )
    // 1番（SEVEN）と2番（ZERO）を選んで確定（skip）
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "7-1: SEVEN(1)を選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 2 }) === null, "7-1: ZERO(2)を選択")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "7-1: 選択確定")
    assert(s.pendingChoice === null, "7-1: 選択待ち解消")
    assert(host.cores === 4, `7-1: 2枚公開で+2コア→4コア（実際:${host.cores}）`)

    // 7-2: FC1-1 0枚で確定（見せない）
    const sSkip = makeGame("fc1-1-skip", true)
    const hostSkip = put(sSkip, "p1", VICTORY, 2)
    sSkip.players.p1.hand = [C040, SEVEN, ZERO]
    enterP1Flash(sSkip)
    assert(handleAction(sSkip, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostSkip.instanceId }) === null, "7-2: 煌臨開始")
    assert(sSkip.pendingChoice?.kind === "card" && sSkip.pendingChoice.cardZone === "hand", "7-2: 手札選択待ち")
    assert(handleAction(sSkip, "p1", { type: "resolveChoice" }) === null, "7-2: 0枚で確定")
    assert(sSkip.pendingChoice === null && hostSkip.cores === 2, "7-2: 0枚確定でコア増えず")

    // 7-3: FC1-6 対話選択（使用確認 → オープン3枚にセブン2枚＋ゼロ1枚で衝突選択 → 自動確定 → 040のFC1-1へ再開）
    const s6 = makeGame("fc1-6-ui", true)
    put(s6, "p1", C055, 1)
    const host6 = put(s6, "p1", VICTORY, 2)
    s6.players.p1.hand = [C040]
    s6.players.p1.deck = [SEVEN, SEVEN, ZERO, FODDER4]
    enterP1Flash(s6)
    assert(handleAction(s6, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host6.instanceId }) === null, "7-3: 煌臨開始")
    assert(s6.pendingChoice?.kind === "option" && s6.pendingChoice.options?.[0] === "使用する", "7-3: 055の使用確認が出る")
    assert(handleAction(s6, "p1", { type: "resolveChoice", option: "使用する" }) === null, "7-3: 055を使用する")
    assert(s6.pendingChoice?.kind === "card" && s6.pendingChoice.cardZone === "reveal", "7-3: オープン衝突でカード選択待ち")
    assert(handleAction(s6, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "7-3: 0番のセブンを選ぶとゼロも一意確定して040の煌臨時へ進む")
    assert(s6.players.p1.hand.includes(SEVEN) && s6.players.p1.hand.includes(ZERO), "7-3: セブン1枚とゼロ1枚が手札に入り残りセブン1枚は破棄")
    assert(s6.players.p1.trashCards.length === 1 && s6.players.p1.trashCards[0] === SEVEN, "7-3: 選ばれなかったセブンが破棄")
    assert(s6.pendingChoice?.kind === "card" && s6.pendingChoice.cardZone === "hand", "7-3: 直後に040のFC1-1手札選択へ再開")
    assert(handleAction(s6, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "7-3: 回収した1枚目を選択")
    assert(handleAction(s6, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "7-3: 回収した2枚目を選択")
    assert(handleAction(s6, "p1", { type: "resolveChoice" }) === null, "7-3: 確定")
    assert(s6.pendingChoice === null && host6.cores === 4, "7-3: 055回収→040公開で+2コア")

    // 7-4: FC1-6 対話で辞退（「使用しない」）→ デッキ減らずそのまま040の煌臨時へ
    const sDecline = makeGame("fc1-6-decline", true)
    put(sDecline, "p1", C055, 1)
    const hostDec = put(sDecline, "p1", VICTORY, 2)
    sDecline.players.p1.hand = [C040]
    sDecline.players.p1.deck = [SEVEN, ZERO, VANILLA]
    enterP1Flash(sDecline)
    assert(handleAction(sDecline, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostDec.instanceId }) === null, "7-4: 煌臨開始")
    assert(sDecline.pendingChoice?.kind === "option", "7-4: 055の使用確認")
    assert(handleAction(sDecline, "p1", { type: "resolveChoice" }) === null, "7-4: 使用しない")
    assert(sDecline.pendingChoice === null, "7-4: 手札に対象なしなのでそのまま完了")
    assert(sDecline.players.p1.deck.length === 3 && hostDec.cores === 2, "7-4: 辞退したのでデッキ減らずコア増えず")

    // 7-5: 二部マッチング境界（1枚が2グループ両方に該当しても1枚分／もう1枚が片方のみなら2枚とも割り当て可）
    assert(maxMatchingCardsForGroups([[0, 1]]).length === 1, "7-5: 1枚が2グループ一致でも最大1枚")
    assert(canAssignCardsToGroups([[0, 1], [0]], [0, 1]) === true, "7-5: [0,1]と[0]なら2枚同時割り当て可")
    assert(canAssignCardsToGroups([[0], [0]], [0, 1]) === false, "7-5: [0]と[0]は2枚同時不可")
    assert(
        JSON.stringify(selectableIndicesForGroups([[0, 1], [0], [0]], [0])) === JSON.stringify([0, 1, 2]),
        "7-5: card0が[0,1]なのでcard1/2もまだgroup0へ割り当て可",
    )
    assert(
        JSON.stringify(selectableIndicesForGroups([[0, 1], [0], [0]], [0, 1])) === JSON.stringify([0, 1]),
        "7-5: card0+card1でgroup0・1が埋まるとcard2は選べない",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1967）")
