// smoke パート2145（BSC34-u01・SD48-u01・BSC35-u01 基本24枚58エントリ）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireStepTriggers,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonDenial } from "../../server/src/logic/summonGate"

const WASP = "BSC34-007" // 辛撃の勇者レイジングワスプ・A（緑・コスト3・殻人・アクセル）
const REBULA = "BSC34-014" // 天秤ロボRe-BuLa（6色・コスト1・光導/造兵）
const YATSUKA = "BSC34-016" // 天空勇士ヤツガヘッダー（緑・アルティメット・コスト6・爪鳥）
const IAF = "BSC34-017" // 聖刻騎兵プロト・イアーフ（白・アルティメット・コスト5・武装・WUトリガー）
const HORUS = "BSC34-X03" // 天空龍皇ジークフリード＝ホルス（緑・アルティメット・コスト9・古竜/爪鳥・煌臨）
const NAATI = "SD48-003" // 鉄爪竜ナーティ・ヤダルニ（赤・コスト3・古竜）
const MASEED = "SD48-009" // 轟天龍マ・シード -人態-（赤・コスト6・古竜・煌臨）
const BANRI = "BSC35-002" // ［スターフェス］バンリ・ソラ（黄・コスト6・星麗/詩姫/衣装）
const RYUNE = "BSC35-004" // ［スターフェス］リューネ・マト（黄・コスト7・バースト）
const FORMULIA = "BSC35-011" // ［スターフェス］フォーミュリア・エグゼシータ（黄・コスト5）
const GALE = "BSC35-012" // ［スターフェス］ゲイル・フェニーク（黄・コスト5）
const SANDY = "BSC35-014" // ［スターフェス］サンディ・Z・レオノーラ（黄・コスト5・星麗）
const DRAGO_U = "BSC35-017" // ［学園制服］ドラゴモニカ・タウラス（黄・コスト4・CoZ12/制服）
const DRAGO = "BSC35-018" // ［スターフェス］ドラゴモニカ・タウラス（黄・コスト8・CoZ12）
const VIERGE = "BSC35-019" // ［スターフェス］ヴィエルジェ（黄・コスト6・CoZ12）
const LEONA = "BSC35-021" // ［スターフェス］レオナ・ライクブーム（黄・コスト6・CoZ12・バースト）
const CANDY = "BSC35-022" // ［スターフェス］キャンディ・サード（黄・コスト7・CoZ12）
const PORON = "BSC35-023" // ［スターフェス］ポロン・サジータ（黄・コスト7・CoZ12）
const GEMINA_U = "BSC35-024" // ［学園制服］ジェミナ＆ナイズル（黄・コスト3・CoZ12/制服）
const GEMINA = "BSC35-025" // ［双星歌姫］ジェミナ＆ナイズル（黄・コスト5・CoZ12）
const AQUA_U = "BSC35-026" // ［学園制服］アクアエール・シオン（黄・コスト3・CoZ12/制服）
const AQUA = "BSC35-027" // ［水瓶の踊り子］アクアエール・シオン（黄・コスト5・CoZ12・入替先）
const PISTINA_U = "BSC35-028" // ［学園制服］ピスティナ・ガレオン（黄・コスト3・CoZ12/制服）
const PISTINA = "BSC35-029" // ［片翼の双魚］ピスティナ・ガレオン（黄・コスト6・CoZ12）
const SPINIA_U = "BSC35-030" // ［学園制服］スピニア・スコール（黄・コスト4・CoZ12/制服）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・地竜）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const KORYU = "BS10-007" // デュアルド（コスト5・古竜）
const COST4 = "BS01-089" // デュアルキャノン・ベル（コスト4・BP3000）
const HIGHBP = "BS32-036" // 機巧要塞ハクゲイン（Lv1 BP20000）
const BANRI_OLD = "BSC28-006" // ［学園制服］バンリ・ソラ（コスト5）
const RYUNE_OLD = "BSC16-022" // リューネ・マト（コスト5）
const SANDY_OLD = "BSC33-040" // ［学園制服］サンディ・Z・レオノーラ（コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    const all = [WASP, REBULA, YATSUKA, IAF, HORUS, NAATI, MASEED, BANRI, RYUNE, FORMULIA, GALE, SANDY, DRAGO_U, DRAGO, VIERGE, LEONA, CANDY, PORON, GEMINA_U, GEMINA, AQUA_U, AQUA, PISTINA_U, PISTINA, SPINIA_U]
    assert(all.length === 25, "対象24枚＋入替先AQUA")
    assert(getCard(WASP).family.includes("殻人") && getCard(WASP).cost === 3, "WASPは殻人コスト3")
    assert(getCard(REBULA).family.includes("光導"), "REBULAは光導")
    assert(getCard(YATSUKA).type === "ultimate" && getCard(YATSUKA).family.includes("爪鳥"), "YATSUKAは爪鳥アルティメット")
    assert(getCard(HORUS).type === "ultimate" && getCard(HORUS).cost === 9, "HORUSはコスト9アルティメット")
    assert(getCard(MASEED).family.includes("古竜") && getCard(KORYU).family.includes("古竜") && getCard(KORYU).cost >= 4, "MASEED/KORYUは古竜")
    assert(getCard(GEMINA).cost === 5 && !getCard(GEMINA).family.includes("制服"), "GEMINAは非制服コスト5")
    assert(getCard(AQUA).name.includes("アクアエール・シオン") && !getCard(AQUA).family.includes("制服"), "AQUAは非制服アクアエール")
    assert(getCard(PISTINA).name.includes("ピスティナ・ガレオン") && !getCard(PISTINA).family.includes("制服"), "PISTINAは非制服ピスティナ")
    assert(getCard(DRAGO).name.includes("ドラゴモニカ・タウラス") && !getCard(DRAGO).family.includes("制服"), "DRAGOは非制服ドラゴモニカ")
    assert(getCard(VANILLA).cost === 1 && getCard(NEXUS).type === "nexus" && getCard(COST4).cost === 4, "補助カード確認")
    assert(getCard(HIGHBP).levels[0]!.bp > 15000, "HIGHBPはBP15000超")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

type Inst = ReturnType<typeof createInstance>
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putU(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putN(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates].some((x) => x.cardId === cardId)
}
function fieldInst(s: GameState, pid: PlayerId, cardId: string): Inst {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates].find((x) => x.cardId === cardId)!
}
function summon(s: GameState, pid: PlayerId, cardId: string, cores = 1): string | null {
    const idx = s.players[pid].hand.indexOf(cardId)
    assert(idx >= 0, `${cardId}が手札にある`)
    return handleAction(s, pid, { type: "summon", handIndex: idx, cores })
}
function attack(s: GameState, pid: PlayerId, inst: Inst, target?: Inst): string | null {
    if (s.phase === "main") handleAction(s, s.turnPlayer, { type: "nextPhase" })
    return handleAction(s, pid, { type: "attack", instanceId: inst.instanceId, ...(target ? { targetSpiritInstanceId: target.instanceId } : {}) })
}
function passFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard++ < 10) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" })) break
    }
}
function soulOn(s: GameState, pid: PlayerId, inst: Inst): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

// =============================================================================
// BSC34-007 レイジングワスプ・A
// =============================================================================
console.log("=== BSC34-007-e1 アクセル: 殻人だけ回復し、回復した体数ぶんリザーブにコア、手元へ ===")
{
    const s = game("wasp-e1")
    const shell1 = put(s, "p1", WASP, 1); shell1.isRested = true
    const shell2 = put(s, "p1", WASP, 1); shell2.isRested = true
    const shellFresh = put(s, "p1", WASP, 1) // 回復済み殻人（数えない）
    const nonShell = put(s, "p1", VANILLA, 1); nonShell.isRested = true
    const attacker = put(s, "p1", COST4, 1)
    s.players.p1.hand = [WASP]
    const reserveBefore = s.players.p1.reserve
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC34-007-e1" })
    assert(err === null, `アクセル使用: ${err ?? ""}`)
    assert(!shell1.isRested && !shell2.isRested, "疲労していた殻人2体が回復")
    assert(nonShell.isRested, "殻人でないスピリットは回復しない")
    assert(s.players.p1.tegamoto.includes(WASP) && s.players.p1.hand.length === 0, "使用後はオープンして手元へ")
    // コスト7・軽減は緑シンボル3つ（殻人3体）で実質4、回復2体ぶん+2 → 差し引き-2
    assert(s.players.p1.reserve === reserveBefore - 2, `リザーブ差し引き-2（${reserveBefore}→${s.players.p1.reserve}）`)
    void shellFresh
}
{
    // 殻人がいない（非該当のみ）: 回復0・コア0でも使用でき手元へ
    const s = game("wasp-e1-none")
    const nonShell = put(s, "p1", VANILLA, 1); nonShell.isRested = true
    const attacker = put(s, "p1", COST4, 1)
    s.players.p1.hand = [WASP]
    const reserveBefore = s.players.p1.reserve
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC34-007-e1" }) === null, "殻人なしでもアクセル使用可")
    assert(nonShell.isRested, "非殻人は回復しない")
    assert(s.players.p1.reserve === reserveBefore - 7, "回復0体なのでコアは増えずコスト7のみ")
    assert(s.players.p1.tegamoto.includes(WASP), "手元へ置かれる")
}
console.log("=== BSC34-007-e2 手元から召喚したとき相手5体疲労／手札からは不発 ===")
{
    const s = game("wasp-e2-tegamoto")
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", COST4, 1)
    const oppU = putU(s, "p2", YATSUKA, 1)
    s.players.p1.tegamoto = [WASP]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, fromTegamoto: true })
    assert(err === null, `手元から召喚: ${err ?? ""}`)
    assert(opp1.isRested && opp2.isRested && oppU.isRested, "相手スピリット/アルティメットが疲労")
}
{
    const s = game("wasp-e2-hand")
    const opp1 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [WASP]
    assert(summon(s, "p1", WASP) === null, "手札から召喚")
    assert(!opp1.isRested, "手札からの召喚では疲労しない")
}

// =============================================================================
// BSC34-014 天秤ロボRe-BuLa
// =============================================================================
console.log("=== BSC34-014-e1 自ターン・ソウルコアありで光導すべてBP+3000 ===")
{
    const s = game("rebula-aura")
    const me = put(s, "p1", REBULA, 1)
    const kodo = put(s, "p1", REBULA, 1)
    const nonKodo = put(s, "p1", VANILLA, 1)
    const oppKodo = put(s, "p2", REBULA, 1)
    // ソウルコアなし: 効かない
    assert(effectiveBp(s, "p1", kodo) === 2000, "ソウルコアなしではBP+なし")
    soulOn(s, "p1", me)
    assert(effectiveBp(s, "p1", me) === 5000 && effectiveBp(s, "p1", kodo) === 5000, "自ターン光導すべてBP+3000")
    assert(effectiveBp(s, "p1", nonKodo) === 1000, "光導でないスピリットには効かない")
    assert(effectiveBp(s, "p2", oppKodo) === 2000, "相手の光導には効かない")
    // 相手ターン: 効かない
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", kodo) === 2000, "相手ターンではBP+なし")
}

// =============================================================================
// BSC34-016 ヤツガヘッダー
// =============================================================================
console.log("=== BSC34-016-e1 オープン召喚は召喚条件無視／手札・手元は無視できない ===")
{
    const s = game("yatsuka-e1")
    assert(summonDenial(s, { pid: "p1", cardId: YATSUKA, from: "hand", cause: "normal", paid: true }) !== null, "爪鳥0体では手札から召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: YATSUKA, from: "revealed", cause: "effect", paid: true }) === null, "オープンされた召喚は条件無視")
    assert(summonDenial(s, { pid: "p1", cardId: YATSUKA, from: "tegamoto", cause: "normal", paid: true }) !== null, "手元からは条件を無視できない")
    putU(s, "p1", HORUS, 1) // 爪鳥
    assert(summonDenial(s, { pid: "p1", cardId: YATSUKA, from: "hand", cause: "normal", paid: true }) === null, "爪鳥がいれば手札から召喚可")
}
console.log("=== BSC34-016-e2 Uトリガーヒットで重疲労、ライフ3以下ならXUでライフ破壊 ===")
{
    const s = game("yatsuka-e2-xu")
    const me = putU(s, "p1", YATSUKA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.life = 3
    const oppLife = s.players.p2.life
    const oppReserve = s.players.p2.reserve
    fireTrigger(s, "p1", me, "onAttack")
    assert(opp.isRested && opp.heavyRested === true, "ヒットで相手スピリット1体が重疲労")
    assert(s.players.p2.life === oppLife - 1 && s.players.p2.reserve === oppReserve + 1, "XUヒットで相手ライフのコア1個がリザーブへ")
    assert(s.players.p2.trashCards.length === 2, "U+XUで相手デッキ2枚破棄")
}
{
    // ライフ4以上: XUは行わない
    const s = game("yatsuka-e2-no-xu")
    const me = putU(s, "p1", YATSUKA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.life = 4
    const oppLife = s.players.p2.life
    fireTrigger(s, "p1", me, "onAttack")
    assert(opp.heavyRested === true, "Uヒットで重疲労")
    assert(s.players.p2.life === oppLife && s.players.p2.trashCards.length === 1, "ライフ4ではXUなし（破棄1枚・ライフ不変）")
}
{
    // ミス（相手デッキ上がコスト6以上）: 重疲労しない
    const s = game("yatsuka-e2-miss")
    const me = putU(s, "p1", YATSUKA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [DRAGO, ...Array.from({ length: 39 }, () => VANILLA)] // コスト8
    s.players.p1.life = 3
    fireTrigger(s, "p1", me, "onAttack")
    assert(!opp.isRested, "ミスでは重疲労しない")
}

// =============================================================================
// BSC34-017 プロト・イアーフ
// =============================================================================
console.log("=== BSC34-017-e1a/e1b WUトリガー: アタック/ブロックで2回ヒット→2体手札＋アルティメットをデッキ下 ===")
for (const trig of ["onAttack", "onBlock"] as const) {
    const s = game(`iaf-wu-${trig}`)
    const me = putU(s, "p1", IAF, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", COST4, 1)
    putU(s, "p2", YATSUKA, 1)
    fireTrigger(s, "p1", me, trig)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 2, `${trig}: ヒット2回で相手スピリット2体が手札へ`)
    assert(s.players.p2.field.ultimates.length === 0, `${trig}: ダブルヒットで相手アルティメットが場から消えた`)
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === YATSUKA, `${trig}: アルティメットはデッキの下へ`)
}
{
    // 両方ミス: 何も戻らない
    const s = game("iaf-wu-miss")
    const me = putU(s, "p1", IAF, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [DRAGO, DRAGO, ...Array.from({ length: 38 }, () => VANILLA)]
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.length === 0, "ミスでは手札に戻らない")
}
console.log("=== BSC34-017-e2 Lv4フラッシュ起動: 自身疲労でWU発揮、ステップに1回 ===")
{
    const s = game("iaf-e2")
    const me = putU(s, "p1", IAF, 3) // Lv4
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", COST4, 1)
    assert(attack(s, "p1", attacker) === null, "アタック宣言（フラッシュ）")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC34-017-e2" })
    assert(err === null, `起動: ${err ?? ""}`)
    assert(me.isRested, "自身を疲労させて発揮")
    assert(s.players.p2.hand.length === 2, "WU2回ヒットで相手スピリット2体が手札へ")
    me.isRested = false // 疲労コストを外してもステップ1回制限で不可
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC34-017-e2" }) !== null, "同じアタックステップで2回目は不可")
}
{
    // Lv3では起動できない
    const s = game("iaf-e2-lv3")
    const me = putU(s, "p1", IAF, 1) // Lv3
    const attacker = put(s, "p1", VANILLA, 1)
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC34-017-e2" }) !== null, "Lv3では起動不可")
}

// =============================================================================
// BSC34-X03 ジークフリード＝ホルス
// =============================================================================
console.log("=== BSC34-X03-e1/e3b 煌臨: 緑コスト6以上アルティメットに重ね、コア3個＋自ターン緑アルティメット回復 ===")
{
    const s = game("horus-kourin")
    const host = putU(s, "p1", YATSUKA, 1) // 緑・コスト6
    s.players.p1.hand = [HORUS]
    s.players.p1.soulCore = { zone: "reserve" }
    assert(attack(s, "p1", host) === null, "ホストでアタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `煌臨: ${err ?? ""}`)
    assert(host.cardId === HORUS && (host.kourinOrigins ?? []).includes(YATSUKA), "ホルスが重なりヤツガヘッダーが煌臨元")
    assert(host.cores === 4, "煌臨時ボイドからコア3個（1→4）")
    assert(!host.isRested, "自ターンなので緑アルティメット（自身）が回復")
    assert((s.players.p1.soulCore as { zone: string }).zone === "trash", "ソウルコアはトラッシュへ")
}
{
    // 非該当ホスト（白・コスト5アルティメット）には煌臨不可
    const s = game("horus-kourin-bad")
    const host = putU(s, "p1", IAF, 1)
    s.players.p1.hand = [HORUS]
    s.players.p1.soulCore = { zone: "reserve" }
    assert(attack(s, "p1", host) === null, "ホストでアタック")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "緑でない/コスト6未満には煌臨不可")
}
console.log("=== BSC34-X03-e2 オープン召喚は条件無視／e3a 召喚時コア3個＋回復、相手ターンでは回復なし ===")
{
    const s = game("horus-e2")
    assert(summonDenial(s, { pid: "p1", cardId: HORUS, from: "hand", cause: "normal", paid: true }) !== null, "爪鳥0体では手札から召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: HORUS, from: "revealed", cause: "effect", paid: true }) === null, "オープン召喚は条件無視")
}
{
    const s = game("horus-e3a")
    const ally = putU(s, "p1", YATSUKA, 1); ally.isRested = true // 爪鳥＋緑アルティメット
    s.players.p1.hand = [HORUS]
    assert(summon(s, "p1", HORUS) === null, "ホルス召喚")
    const me = fieldInst(s, "p1", HORUS)
    assert(me.cores === 4, "召喚時コア3個（1→4）")
    assert(!ally.isRested, "自ターンなので緑アルティメットが回復")
}
{
    // 相手ターンに誘発だけ起こす: コアは置くが回復しない（e3a/e3b共通の条件）
    for (const trig of ["onSummon", "onKourin"] as const) {
        const s = game(`horus-${trig}-opp-turn`)
        const me = putU(s, "p1", HORUS, 1)
        const ally = putU(s, "p1", YATSUKA, 1); ally.isRested = true
        s.turnPlayer = "p2"
        fireTrigger(s, "p1", me, trig)
        assert(me.cores === 4, `${trig}: 相手ターンでもコア3個`)
        assert(ally.isRested, `${trig}: 相手ターンでは回復しない`)
    }
}
console.log("=== BSC34-X03-e4 Lv4相手による破壊時、煌臨元を1コストで召喚／Lv3・自分起因では不発 ===")
{
    const s = game("horus-e4")
    const me = putU(s, "p1", HORUS, 2) // Lv4
    me.kourinOrigins = [VANILLA] // 召喚条件のない煌臨元
    const reserveBefore = s.players.p1.reserve
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } }, me.instanceId)
    assert(!onField(s, "p1", HORUS), "ホルスが破壊された")
    assert(onField(s, "p1", VANILLA), "煌臨元が召喚された")
    assert(s.players.p1.reserve === reserveBefore, "破壊されたホルスのコア2個がリザーブへ戻り、召喚に1コスト＋維持コア1個を支払う（差し引き0）")
}
{
    const s = game("horus-e4-lv3")
    const me = putU(s, "p1", HORUS, 1) // Lv3
    me.kourinOrigins = [VANILLA] // 召喚条件のない煌臨元
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } }, me.instanceId)
    assert(!onField(s, "p1", VANILLA), "Lv3では煌臨元を召喚しない")
}
{
    const s = game("horus-e4-own")
    const me = putU(s, "p1", HORUS, 2) // Lv4
    me.kourinOrigins = [VANILLA] // 召喚条件のない煌臨元
    destroySpirit(s, "p1", me.instanceId)
    assert(!onField(s, "p1", VANILLA), "自分起因の破壊では召喚しない")
}

// =============================================================================
// SD48-003 ナーティ・ヤダルニ
// =============================================================================
console.log("=== SD48-003-e1 召喚時相手ネクサス破壊（スピリットは対象外） ===")
{
    const s = game("naati-e1")
    putN(s, "p2", NEXUS, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [NAATI]
    assert(summon(s, "p1", NAATI) === null, "召喚")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサスが破壊された")
    assert(s.players.p2.field.spirits.includes(oppSp), "相手スピリットは破壊されない")
}
{
    // ネクサスなし（非該当のみ）: 何も起きない
    const s = game("naati-e1-none")
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [NAATI]
    assert(summon(s, "p1", NAATI) === null, "召喚")
    assert(s.players.p2.field.spirits.includes(oppSp), "ネクサスがなければスピリットは残る")
}
console.log("=== SD48-003-e2 Lv2アタック時BP6000以下破壊＋破壊したスピリットの効果不発 ===")
{
    const s = game("naati-e2")
    const me = put(s, "p1", NAATI, 3) // Lv2
    const small = put(s, "p2", VANILLA, 1) // BP1000
    const big = put(s, "p2", HIGHBP, 1) // BP20000
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!s.players.p2.field.spirits.includes(small), "BP6000以下が破壊された")
    assert(s.players.p2.field.spirits.includes(big), "BP6000超は破壊されない")
}
{
    // 抑制: 破壊時効果持ち（BSC35-024）を破壊してもその効果は発揮されない
    const s = game("naati-e2-suppress")
    const me = put(s, "p1", NAATI, 3)
    put(s, "p2", GEMINA_U, 1) // BP2000・破壊時CoZ12召喚
    s.players.p2.hand = [GEMINA] // CoZ12コスト5
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!onField(s, "p2", GEMINA_U), "024が破壊された")
    assert(!onField(s, "p2", GEMINA) && s.players.p2.hand.includes(GEMINA), "破壊したスピリットの効果は発揮されない")
}
{
    // Lv1では発揮しない
    const s = game("naati-e2-lv1")
    const me = put(s, "p1", NAATI, 1)
    const small = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "アタック")
    assert(s.players.p2.field.spirits.includes(small), "Lv1では破壊しない")
}

// =============================================================================
// SD48-009 マ・シード -人態-
// =============================================================================
console.log("=== SD48-009-e1/e2 煌臨: 古竜コスト4以上に重ね、BP15000以下破壊 ===")
{
    const s = game("maseed-kourin")
    const host = put(s, "p1", KORYU, 2) // 古竜・コスト5・コア2（煌臨後Lv2）
    const small = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", HIGHBP, 1) // BP20000
    s.players.p1.hand = [MASEED]
    s.players.p1.soulCore = { zone: "reserve" }
    assert(attack(s, "p1", host) === null, "ホストでアタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `煌臨: ${err ?? ""}`)
    assert(host.cardId === MASEED && (host.kourinOrigins ?? []).includes(KORYU), "マ・シードが重なった")
    assert(!s.players.p2.field.spirits.includes(small), "BP15000以下が破壊された")
    assert(s.players.p2.field.spirits.includes(big), "BP15000超は破壊されない")

    // e3: Lv2フラッシュ起動で煌臨元を1コスト召喚＋1ドロー（同じアタックステップ）
    handleAction(s, "p2", { type: "pass" }) // 煌臨で優先権が相手へ移る
    const reserveBefore = s.players.p1.reserve
    const handBefore = s.players.p1.hand.length
    const err3 = handleAction(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "SD48-009-e3" })
    assert(err3 === null, `e3起動: ${err3 ?? ""}`)
    assert(onField(s, "p1", KORYU), "煌臨元デュアルドが召喚された")
    assert(s.players.p1.hand.length === handBefore + 1, "そうしたとき1ドロー")
    assert(s.players.p1.reserve === reserveBefore - 2, "1コスト＋維持コア1個")
}
{
    // 非該当ホスト: 古竜でないコスト4 / 古竜だがコスト3
    for (const hostId of [COST4, NAATI]) {
        const s = game(`maseed-kourin-bad-${hostId}`)
        const host = put(s, "p1", hostId, 1)
        s.players.p1.hand = [MASEED]
        s.players.p1.soulCore = { zone: "reserve" }
        assert(attack(s, "p1", host) === null, "ホストでアタック")
        handleAction(s, "p2", { type: "pass" })
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, `${hostId}には煌臨不可`)
    }
}
{
    // e3: 煌臨元がなければ起動しても召喚もドローもしない／相手アタックステップでは起動不可
    const s = game("maseed-e3-no-origin")
    const me = put(s, "p1", MASEED, 2) // Lv2・煌臨元なし
    const attacker = put(s, "p1", VANILLA, 1)
    assert(attack(s, "p1", attacker) === null, "アタック")
    handleAction(s, "p2", { type: "pass" })
    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "SD48-009-e3" })
    assert(err !== null || s.players.p1.hand.length === handBefore, "煌臨元なしではドローしない")
    void me
}

// =============================================================================
// BSC35-002 バンリ・ソラ
// =============================================================================
console.log("=== BSC35-002-e1 召喚時バーストオープン: 衣装ならトラッシュコア4個をリザーブへ、カードは手札へ ===")
{
    const s = game("banri-e1")
    placeBurst(s, "p1", GEMINA_U) // 衣装
    s.players.p1.trashCores = 6
    s.players.p1.hand = [BANRI]
    const reserveBefore = s.players.p1.reserve
    assert(summon(s, "p1", BANRI) === null, "召喚")
    assert(s.players.p1.trashCores === 8, "召喚コスト6個がトラッシュへ入り、効果で4個がリザーブへ（6+6-4=8）")
    assert(s.players.p1.reserve === reserveBefore - 3, "リザーブはコスト6＋維持1−戻り4で差し引き-3")
    assert(s.players.p1.hand.includes(GEMINA_U) && s.players.p1.burst === null, "オープンしたカードは手札に戻る")
}
{
    // 非衣装バースト: コアは動かず手札へ戻るだけ
    const s = game("banri-e1-non-ishou")
    placeBurst(s, "p1", VANILLA) // 地竜
    s.players.p1.trashCores = 6
    s.players.p1.hand = [BANRI]
    assert(summon(s, "p1", BANRI) === null, "召喚")
    assert(s.players.p1.trashCores === 12, "衣装でなければ効果でコアは動かない（召喚コスト6個のみ加算）")
    assert(s.players.p1.hand.includes(VANILLA), "オープンしたカードは手札へ")
}
{
    // バーストなし: 何も起きない
    const s = game("banri-e1-no-burst")
    s.players.p1.trashCores = 6
    s.players.p1.hand = [BANRI]
    assert(summon(s, "p1", BANRI) === null, "召喚")
    assert(s.players.p1.trashCores === 12 && s.players.p1.hand.length === 0, "バーストがなければ不発（召喚コスト6個のみ加算）")
}
console.log("=== BSC35-002-e2 ソロパート: Lv2ソウルコアありで「バンリ・ソラ」すべて相手破壊耐性 ===")
{
    const s = game("banri-e2")
    const me = put(s, "p1", BANRI, 2) // Lv2
    const other = put(s, "p1", BANRI_OLD, 1)
    const nonName = put(s, "p1", VANILLA, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    soulOn(s, "p1", me)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, other.instanceId)
    assert(s.players.p1.field.spirits.includes(other), "同名スピリットは相手効果で破壊されない")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, nonName.instanceId)
    assert(!s.players.p1.field.spirits.includes(nonName), "同名でないスピリットは破壊される")
}
{
    // ソウルコアなし: 耐性なし
    const s = game("banri-e2-no-soul")
    put(s, "p1", BANRI, 2)
    const other = put(s, "p1", BANRI_OLD, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, other.instanceId)
    assert(!s.players.p1.field.spirits.includes(other), "ソウルコアがなければ破壊される")
}

// =============================================================================
// BSC35-004 リューネ・マト
// =============================================================================
console.log("=== BSC35-004-e1/e2 バースト: 相手による自スピリット破壊後に無償召喚し、相手1体をデッキ下へ ===")
{
    const s = game("ryune-burst")
    placeBurst(s, "p1", RYUNE)
    const victim = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, victim.instanceId)
    assert(onField(s, "p1", RYUNE), "バーストでリューネが召喚された")
    assert(!s.players.p2.field.spirits.includes(opp), "召喚時効果で相手スピリットが場から消えた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === COST4, "相手スピリットはデッキの下へ")
}
{
    // 自分起因の破壊ではバースト発動しない
    const s = game("ryune-burst-own")
    placeBurst(s, "p1", RYUNE)
    const victim = put(s, "p1", VANILLA, 1)
    destroySpirit(s, "p1", victim.instanceId)
    assert(!onField(s, "p1", RYUNE) && s.players.p1.burst === RYUNE, "自分起因では発動しない")
}
{
    // e2単体: 通常召喚でも相手1体デッキ下、相手がいなければ不発
    const s = game("ryune-e2")
    put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", COST4, 1)
    s.players.p1.hand = [RYUNE]
    assert(summon(s, "p1", RYUNE) === null, "召喚")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits.includes(opp2) === false || s.players.p2.field.spirits.length === 1, "相手スピリット1体だけが戻る")
}
console.log("=== BSC35-004-e3 ソロパート: Lv2ソウルコアありで「リューネ・マト」すべて相手破壊耐性 ===")
{
    const s = game("ryune-e3")
    const me = put(s, "p1", RYUNE, 2) // Lv2
    const other = put(s, "p1", RYUNE_OLD, 1)
    const nonName = put(s, "p1", VANILLA, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    soulOn(s, "p1", me)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, other.instanceId)
    assert(s.players.p1.field.spirits.includes(other), "同名は破壊されない")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, nonName.instanceId)
    assert(!s.players.p1.field.spirits.includes(nonName), "同名でないものは破壊される")
}
{
    const s = game("ryune-e3-lv1")
    const me = put(s, "p1", RYUNE, 1) // Lv1
    const other = put(s, "p1", RYUNE_OLD, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    soulOn(s, "p1", me)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, other.instanceId)
    assert(!s.players.p1.field.spirits.includes(other), "Lv1ではソロパートなし")
}

// =============================================================================
// BSC35-011 フォーミュリア / BSC35-012 ゲイル
// =============================================================================
console.log("=== BSC35-011-e1 召喚時手札のゲイルを無償召喚（ゲイルの召喚時も発揮） ===")
{
    const s = game("formulia-e1")
    s.players.p1.hand = [FORMULIA, GALE]
    assert(summon(s, "p1", FORMULIA) === null, "召喚")
    assert(onField(s, "p1", GALE), "ゲイルが無償召喚された")
    assert(fieldInst(s, "p1", GALE).cores === 3, "ゲイル召喚時で自身にコア2個（1→3）")
    assert(fieldInst(s, "p1", FORMULIA).cores === 3, "ゲイル召喚時でフォーミュリアにもコア2個（1→3）")
    assert(s.players.p1.hand.length === 0, "手札は空")
}
{
    // ゲイルなし（非該当のみ）: 何も召喚されない
    const s = game("formulia-e1-none")
    s.players.p1.hand = [FORMULIA, VANILLA]
    assert(summon(s, "p1", FORMULIA) === null, "召喚")
    assert(s.players.p1.hand.includes(VANILLA) && !onField(s, "p1", VANILLA), "ゲイルでないカードは召喚されない")
}
console.log("=== BSC35-011-e2 Lv2アタック時ゲイルがいればターン1回回復 ===")
{
    const s = game("formulia-e2")
    const me = put(s, "p1", FORMULIA, 2) // Lv2
    put(s, "p1", GALE, 1)
    assert(attack(s, "p1", me) === null, "1回目アタック")
    assert(!me.isRested, "ゲイルがいるので回復")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(attack(s, "p1", me) === null, "2回目アタック")
    assert(me.isRested, "ターンに1回なので2回目は回復しない")
}
{
    const s = game("formulia-e2-no-gale")
    const me = put(s, "p1", FORMULIA, 2)
    put(s, "p1", VANILLA, 1) // ゲイルでない味方のみ
    assert(attack(s, "p1", me) === null, "アタック")
    assert(me.isRested, "ゲイルがいなければ回復しない")
}
console.log("=== BSC35-012-e1 召喚時自身とフォーミュリアにコア2個ずつ ===")
{
    const s = game("gale-e1")
    const formulia = put(s, "p1", FORMULIA, 1)
    const nonName = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [GALE]
    assert(summon(s, "p1", GALE) === null, "召喚")
    assert(fieldInst(s, "p1", GALE).cores === 3, "自身にコア2個")
    assert(formulia.cores === 3, "フォーミュリアにコア2個")
    assert(nonName.cores === 1, "フォーミュリアでない味方には置かない")
}
{
    const s = game("gale-e1-none")
    const nonName = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [GALE]
    assert(summon(s, "p1", GALE) === null, "召喚")
    assert(fieldInst(s, "p1", GALE).cores === 3 && nonName.cores === 1, "フォーミュリア不在では自身のみ")
}
console.log("=== BSC35-012-e2 Lv2アタック時フォーミュリアがいれば回復 ===")
{
    const s = game("gale-e2")
    const me = put(s, "p1", GALE, 2) // Lv2
    put(s, "p1", FORMULIA, 1)
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!me.isRested, "フォーミュリアがいるので回復")
}
{
    const s = game("gale-e2-none")
    const me = put(s, "p1", GALE, 2)
    put(s, "p1", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "アタック")
    assert(me.isRested, "フォーミュリアがいなければ回復しない")
}

// =============================================================================
// BSC35-014 サンディ・Z・レオノーラ
// =============================================================================
console.log("=== BSC35-014-e1 アタック時トラッシュのソウルコアを星麗に置いて回復 ===")
{
    const s = game("sandy-e1")
    const me = put(s, "p1", SANDY, 1)
    put(s, "p1", BANRI, 1) // 星麗
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!me.isRested, "ソウルコアを置いたので回復")
    assert((s.players.p1.soulCore as { zone: string }).zone === "instance", "ソウルコアは星麗スピリットへ")
}
{
    // ソウルコアがトラッシュにない: 回復しない
    const s = game("sandy-e1-no-soul")
    const me = put(s, "p1", SANDY, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    assert(attack(s, "p1", me) === null, "アタック")
    assert(me.isRested, "トラッシュにソウルコアがなければ回復しない")
    assert((s.players.p1.soulCore as { zone: string }).zone === "reserve", "ソウルコアは動かない")
}
console.log("=== BSC35-014-e2 Lv2自アタックステップ開始時「サンディ」すべてブロックされない ===")
{
    const s = game("sandy-e2")
    const me = put(s, "p1", SANDY, 3) // Lv2
    const other = put(s, "p1", SANDY_OLD, 1)
    const nonName = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(timedHas(s, me, "unblockable") && timedHas(s, other, "unblockable"), "サンディすべてにブロックされないが付く")
    assert(!timedHas(s, nonName, "unblockable"), "同名でないものには付かない")
}
{
    // 相手ターン開始時・Lv1では付かない
    const s = game("sandy-e2-opp")
    const me = put(s, "p1", SANDY, 3)
    s.turnPlayer = "p2"
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(!timedHas(s, me, "unblockable"), "相手のアタックステップでは付かない")
    const s2 = game("sandy-e2-lv1")
    const me2 = put(s2, "p1", SANDY, 1)
    s2.phase = "attack"
    fireStepTriggers(s2, "attack")
    assert(!timedHas(s2, me2, "unblockable"), "Lv1では付かない")
}

// =============================================================================
// BSC35-017/018 ドラゴモニカ
// =============================================================================
console.log("=== BSC35-017-e1/e2 Lv3アタック時1ドロー＋自身を戻して非制服ドラゴモニカ無償召喚 ===")
{
    const s = game("drago-u-swap")
    const me = put(s, "p1", DRAGO_U, 4) // Lv3
    s.players.p1.hand = [DRAGO]
    assert(attack(s, "p1", me) === null, "アタック")
    assert(onField(s, "p1", DRAGO), "非制服ドラゴモニカが召喚された")
    assert(s.players.p1.hand.includes(DRAGO_U), "自身は手札へ戻った")
    // ドロー1（e1）＋ドラゴモニカ召喚時デッキ下2ドロー（018-e1）で手札は戻った自身＋3枚
    assert(s.players.p1.hand.length === 4, `ドロー分が手札にある（${s.players.p1.hand.length}枚）`)
}
{
    // Lv1: ドローだけ、入替なし
    const s = game("drago-u-lv1")
    const me = put(s, "p1", DRAGO_U, 1)
    s.players.p1.hand = [DRAGO]
    assert(attack(s, "p1", me) === null, "アタック")
    assert(onField(s, "p1", DRAGO_U) && s.players.p1.hand.includes(DRAGO), "Lv1では入替しない")
    assert(s.players.p1.hand.length === 2, "1ドローした")
}
{
    // 手札が制服版のみ（非該当のみ）: Lv3でも入替しない
    const s = game("drago-u-only-uniform")
    const me = put(s, "p1", DRAGO_U, 4)
    s.players.p1.hand = [DRAGO_U]
    assert(attack(s, "p1", me) === null, "アタック")
    assert(onField(s, "p1", DRAGO_U) && s.players.p1.hand.filter((c) => c === DRAGO_U).length === 1, "制服版しかなければ入替しない")
}
console.log("=== BSC35-018-e1 召喚時デッキの下から2枚ドロー ===")
{
    const s = game("drago-e1")
    s.players.p1.deck = [...Array.from({ length: 38 }, () => VANILLA), COST4, NEXUS]
    s.players.p1.hand = [DRAGO]
    assert(summon(s, "p1", DRAGO) === null, "召喚")
    assert(s.players.p1.hand.includes(COST4) && s.players.p1.hand.includes(NEXUS), "デッキ下の2枚を引いた")
    assert(s.players.p1.deck.length === 38, "デッキは2枚減った")
}
console.log("=== BSC35-018-e2 Lv2自アタックステップ衣装すべて指定アタック可 ===")
{
    const s = game("drago-e2")
    put(s, "p1", DRAGO, 2) // Lv2
    const ishou = put(s, "p1", GEMINA_U, 1) // 衣装
    const target = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", ishou, target) === null, "衣装スピリットが相手を指定してアタック")
    assert(ishou.isRested, "アタックした")
}
{
    // 衣装でない味方は指定アタック不可／Lv1では衣装も不可
    const s = game("drago-e2-non-ishou")
    put(s, "p1", DRAGO, 2)
    const nonIshou = put(s, "p1", VANILLA, 1)
    const target = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", nonIshou, target) !== null, "衣装でなければ指定アタック不可")
    const s2 = game("drago-e2-lv1")
    put(s2, "p1", DRAGO, 1) // Lv1
    const ishou2 = put(s2, "p1", GEMINA_U, 1)
    const target2 = put(s2, "p2", VANILLA, 1)
    assert(attack(s2, "p1", ishou2, target2) !== null, "Lv1では指定アタック不可")
}

// =============================================================================
// BSC35-019 ヴィエルジェ
// =============================================================================
console.log("=== BSC35-019-e1 相手アタックステップ、コスト2/3/5/7/11/13の相手はアタック不可 ===")
for (const [cardId, can] of [[GEMINA_U, false], [GEMINA, false], [COST4, true]] as const) {
    const s = game(`vierge-e1-${cardId}`)
    put(s, "p1", VIERGE, 1)
    const opp = put(s, "p2", cardId, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const err = handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    assert(can ? err === null : err !== null, `コスト${getCard(cardId).cost}は${can ? "アタック可" : "アタック不可"}`)
}
{
    // ヴィエルジェ不在ならコスト3もアタック可
    const s = game("vierge-e1-absent")
    const opp = put(s, "p2", GEMINA_U, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "不在ならアタック可")
}
console.log("=== BSC35-019-e2 Lv2自アタックステップ、CoZ12のアタック時にライフ1個でブロックされない ===")
{
    const s = game("vierge-e2")
    put(s, "p1", VIERGE, 2) // Lv2
    const attacker = put(s, "p1", GEMINA_U, 1) // CoZ12
    const lifeBefore = s.players.p1.life
    const reserveBefore = s.players.p1.reserve
    assert(attack(s, "p1", attacker) === null, "CoZ12でアタック")
    assert(s.players.p1.life === lifeBefore - 1 && s.players.p1.reserve === reserveBefore + 1, "ライフのコア1個をリザーブへ")
    assert(timedHas(s, attacker, "unblockable"), "そのバトルの間ブロックされない")
}
{
    // CoZ12でないアタッカーでは発揮しない
    const s = game("vierge-e2-non-coz")
    put(s, "p1", VIERGE, 2)
    const attacker = put(s, "p1", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    assert(attack(s, "p1", attacker) === null, "非CoZ12でアタック")
    assert(s.players.p1.life === lifeBefore && !timedHas(s, attacker, "unblockable"), "ライフを払わずブロックされうる")
}

// =============================================================================
// BSC35-021 レオナ
// =============================================================================
console.log("=== BSC35-021-e1 バースト: ライフ減少後に2枚オープンしCoZ12召喚＋自身召喚 ===")
{
    const s = game("leona-burst")
    placeBurst(s, "p1", LEONA)
    s.players.p1.deck = [GEMINA_U, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 4, "ライフが1減った")
    assert(onField(s, "p1", GEMINA_U), "オープンしたCoZ12が無償召喚された")
    assert(onField(s, "p1", LEONA), "レオナ自身も召喚された")
    assert(s.players.p1.burst === null, "バーストは消費された")
}
{
    // オープンが非該当のみ: 自身だけ召喚
    const s = game("leona-burst-none")
    placeBurst(s, "p1", LEONA)
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(onField(s, "p1", LEONA), "レオナ自身は召喚される")
    assert(s.players.p1.field.spirits.length === 1, "CoZ12/プリティアニマルズがなければ追加召喚なし")
}
console.log("=== BSC35-021-e2 Lv2ブロック時ターン1回回復 ===")
{
    const s = game("leona-e2")
    const me = put(s, "p1", LEONA, 2) // Lv2 BP7000
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "block", instanceId: me.instanceId }) === null, "ブロック")
    assert(!me.isRested, "ブロック時に回復した")
    passFlash(s)
    // バトル解決後、2体目のアタックをブロックしても回復しない
    const attacker2 = put(s, "p2", VANILLA, 1)
    if (handleAction(s, "p2", { type: "attack", instanceId: attacker2.instanceId }) === null) {
        passFlash(s)
        if (handleAction(s, "p1", { type: "block", instanceId: me.instanceId }) === null) {
            assert(me.isRested, "ターンに1回なので2回目は回復しない")
        }
    }
}
{
    const s = game("leona-e2-lv1")
    const me = put(s, "p1", LEONA, 1) // Lv1
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "block", instanceId: me.instanceId }) === null, "ブロック")
    assert(me.isRested, "Lv1では回復しない")
}

// =============================================================================
// BSC35-022 キャンディ・サード
// =============================================================================
console.log("=== BSC35-022-e1 召喚時自身にコア1個、自身以外のCoZ12にコア2個 ===")
{
    const s = game("candy-summon")
    const coz = put(s, "p1", GEMINA_U, 1)
    const nonCoz = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CANDY]
    assert(summon(s, "p1", CANDY) === null, "召喚")
    assert(fieldInst(s, "p1", CANDY).cores === 2, "自身にコア1個（1→2）")
    assert(coz.cores === 3, "CoZ12味方にコア2個（1→3）")
    assert(nonCoz.cores === 1, "CoZ12でない味方には置かない")
}
{
    // CoZ12味方なし（非該当のみ）: 自身のみ
    const s = game("candy-summon-none")
    const nonCoz = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CANDY]
    assert(summon(s, "p1", CANDY) === null, "召喚")
    assert(fieldInst(s, "p1", CANDY).cores === 2 && nonCoz.cores === 1, "自身にだけコア1個")
}
{
    // コア2個は、別々のスピリットに分けて置ける
    const s = game("candy-split", true)
    const a = put(s, "p1", GEMINA_U, 1)
    const b = put(s, "p1", GEMINA_U, 1)
    const self = put(s, "p1", CANDY, 1)
    fireTrigger(s, "p1", self, "onSummon")
    assert(s.pendingChoice?.candidates.length === 2, "置き先は自身以外のCoZ12の2枚")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: a.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", instanceId: b.instanceId })
    assert(self.cores === 2 && a.cores === 2 && b.cores === 2 && !s.pendingChoice, "自身に1個、2枚に1個ずつ")
}
console.log("=== BSC35-022-e2 Lv2 CoZ12/星麗のアタックでライフを減らしたら相手ライフ1個トラッシュ ===")
{
    const s = game("candy-e3")
    put(s, "p1", CANDY, 3) // Lv2
    const attacker = put(s, "p1", GEMINA_U, 1) // CoZ12
    const oppLife = s.players.p2.life
    const oppTrash = s.players.p2.trashCores
    assert(attack(s, "p1", attacker) === null, "CoZ12でアタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === oppLife - 2, "ライフ減少1＋追加で1減る")
    assert(s.players.p2.trashCores === oppTrash + 1, "追加分は相手トラッシュへ")
}
{
    // 非該当アタッカー（CoZ12でも星麗でもない）では追加なし
    const s = game("candy-e3-none")
    put(s, "p1", CANDY, 3)
    const attacker = put(s, "p1", VANILLA, 1)
    const oppLife = s.players.p2.life
    assert(attack(s, "p1", attacker) === null, "非該当でアタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === oppLife - 1, "ライフ減少は1だけ")
}

// =============================================================================
// BSC35-023 ポロン・サジータ
// =============================================================================
console.log("=== BSC35-023-e1 召喚時 詩姫の体数ぶんBP-5000を繰り返し、BP0を破壊 ===")
{
    const s = game("poron-e1")
    put(s, "p1", GEMINA_U, 1) // 詩姫
    put(s, "p1", AQUA_U, 1) // 詩姫
    put(s, "p1", VANILLA, 1) // 詩姫でない（数えない）
    const opp = put(s, "p2", RYUNE, 4) // Lv4 BP14000
    s.players.p1.hand = [PORON] // 詩姫3体目 → 3回で-15000
    assert(summon(s, "p1", PORON) === null, "召喚")
    assert(!s.players.p2.field.spirits.includes(opp), "BP0になって破壊された")
}
{
    // 詩姫1体（自身のみ）: -5000だけでは破壊されない
    const s = game("poron-e1-one")
    const opp = put(s, "p2", RYUNE, 4) // BP14000
    s.players.p1.hand = [PORON]
    assert(summon(s, "p1", PORON) === null, "召喚")
    assert(s.players.p2.field.spirits.includes(opp), "BP9000残って破壊されない")
    assert(effectiveBp(s, "p2", opp) === 9000, "BP-5000が1回だけ")
}
console.log("=== BSC35-023-e2 Lv2アタック時 異なるCoZ12が12体以上で相手ライフ12個までリザーブへ ===")
{
    const coz12 = [DRAGO_U, DRAGO, VIERGE, LEONA, CANDY, GEMINA_U, GEMINA, AQUA_U, AQUA, PISTINA_U, PISTINA]
    const s = game("poron-e2-12")
    const me = put(s, "p1", PORON, 2) // Lv2
    for (const id of coz12) put(s, "p1", id, 1) // 異なるCoZ12 合計12体
    s.players.p2.life = 15
    const oppReserve = s.players.p2.reserve
    assert(attack(s, "p1", me) === null, "アタック")
    assert(s.players.p2.life === 3 && s.players.p2.reserve === oppReserve + 12, "相手ライフのコア12個がリザーブへ")
}
{
    // 11体では発揮しない
    const coz11 = [DRAGO_U, DRAGO, VIERGE, LEONA, CANDY, GEMINA_U, GEMINA, AQUA_U, AQUA, PISTINA_U]
    const s = game("poron-e2-11")
    const me = put(s, "p1", PORON, 2)
    for (const id of coz11) put(s, "p1", id, 1) // 合計11体
    const oppLife = s.players.p2.life
    assert(attack(s, "p1", me) === null, "アタック")
    assert(s.players.p2.life === oppLife, "12体未満ではライフを減らさない")
}

// =============================================================================
// 入替（アタック/ブロック時 自身を戻して非制服同名を無償召喚）共通
// =============================================================================
function swapAttackScene(seed: string, uniform: string, cores: number, target: string): void {
    const s = game(seed)
    const me = put(s, "p1", uniform, cores)
    s.players.p1.hand = [target]
    assert(attack(s, "p1", me) === null, `${uniform}アタック`)
    assert(onField(s, "p1", target), `${uniform}→非制服同名が召喚された`)
    assert(s.players.p1.hand.includes(uniform), `${uniform}自身は手札へ戻った`)
}
function swapBlockScene(seed: string, uniform: string, cores: number, target: string): void {
    const s = game(seed)
    const me = put(s, "p1", uniform, cores)
    s.players.p1.hand = [target]
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "block", instanceId: me.instanceId }) === null, `${uniform}ブロック`)
    assert(onField(s, "p1", target), `${uniform}→非制服同名が召喚された`)
    assert(s.players.p1.hand.includes(uniform), `${uniform}自身は手札へ戻った`)
}
function swapNoneScene(seed: string, uniform: string, cores: number): void {
    // 手札が制服版のみ（非該当のみ）では入替しない
    const s = game(seed)
    const me = put(s, "p1", uniform, cores)
    s.players.p1.hand = [uniform]
    assert(attack(s, "p1", me) === null, `${uniform}アタック`)
    assert(onField(s, "p1", uniform), `${uniform}は場に残る（制服版しかなければ入替しない）`)
}

// =============================================================================
// BSC35-024 ジェミナ＆ナイズル（制服）
// =============================================================================
console.log("=== BSC35-024-e1 相手による破壊時 手札のCoZ12コスト5以下を無償召喚 ===")
{
    const s = game("gemina-u-e1")
    const me = put(s, "p1", GEMINA_U, 1)
    s.players.p1.hand = [GEMINA] // CoZ12コスト5
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    assert(onField(s, "p1", GEMINA), "CoZ12コスト5が無償召喚された")
}
{
    // コスト6のCoZ12のみ（非該当のみ）: 召喚されない
    const s = game("gemina-u-e1-cost6")
    const me = put(s, "p1", GEMINA_U, 1)
    s.players.p1.hand = [PISTINA] // CoZ12コスト6
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    assert(!onField(s, "p1", PISTINA) && s.players.p1.hand.includes(PISTINA), "コスト6は召喚されない")
}
{
    // 自分起因の破壊では発揮しない
    const s = game("gemina-u-e1-own")
    const me = put(s, "p1", GEMINA_U, 1)
    s.players.p1.hand = [GEMINA]
    destroySpirit(s, "p1", me.instanceId)
    assert(!onField(s, "p1", GEMINA), "自分起因では召喚しない")
}
console.log("=== BSC35-024-e2a/e2b Lv2アタック/ブロック時入替 ===")
swapAttackScene("gemina-u-swap-attack", GEMINA_U, 3, GEMINA)
swapBlockScene("gemina-u-swap-block", GEMINA_U, 3, GEMINA)
swapNoneScene("gemina-u-swap-none", GEMINA_U, 3)

// =============================================================================
// BSC35-025 ジェミナ＆ナイズル（双星歌姫）＋ BSC35-029-e1（2体として数える確認）
// =============================================================================
console.log("=== BSC35-025-e1 召喚時手札のCoZ12無償召喚、コスト5なら1ドロー ===")
{
    const s = game("gemina-e1-cost5")
    s.players.p1.hand = [GEMINA, AQUA] // AQUAはCoZ12コスト5
    assert(summon(s, "p1", GEMINA) === null, "召喚")
    assert(onField(s, "p1", AQUA), "CoZ12が無償召喚された")
    assert(s.players.p1.hand.length === 1, "コスト5を召喚したので1ドロー")
}
{
    // コスト5でないCoZ12: ドローなし
    const s = game("gemina-e1-cost3")
    s.players.p1.hand = [GEMINA, GEMINA_U] // コスト3
    assert(summon(s, "p1", GEMINA) === null, "召喚")
    assert(onField(s, "p1", GEMINA_U), "CoZ12コスト3が無償召喚された")
    assert(s.players.p1.hand.length === 0, "コスト5でないのでドローしない")
}
{
    // CoZ12でない手札のみ: 何も召喚されない
    const s = game("gemina-e1-none")
    s.players.p1.hand = [GEMINA, VANILLA]
    assert(summon(s, "p1", GEMINA) === null, "召喚")
    assert(s.players.p1.hand.includes(VANILLA) && !onField(s, "p1", VANILLA), "非CoZ12は召喚されない")
}
console.log("=== BSC35-025-e2 Lv2は2体として数える（BSC35-029-e1のCoZ12体数で確認） ===")
{
    // 029自身1＋025(Lv2)2体分＝3個除去。相手コア3個のスピリットが消滅し1ドロー
    const s = game("gemina-e2-count2")
    put(s, "p1", GEMINA, 2) // Lv2
    put(s, "p1", VANILLA, 1) // CoZ12でない（数えない）
    const opp = put(s, "p2", COST4, 3)
    s.players.p1.hand = [PISTINA]
    assert(summon(s, "p1", PISTINA) === null, "ピスティナ召喚")
    assert(!s.players.p2.field.spirits.includes(opp), "コア3個除去で相手スピリットが消滅")
    assert(s.players.p1.hand.length === 1, "消滅1体につき1ドロー")
}
{
    // 025がLv1なら1体分: 除去は2個で消滅せずドローなし
    const s = game("gemina-e2-lv1")
    put(s, "p1", GEMINA, 1) // Lv1
    const opp = put(s, "p2", COST4, 3)
    s.players.p1.hand = [PISTINA]
    assert(summon(s, "p1", PISTINA) === null, "ピスティナ召喚")
    assert(opp.cores === 1, "コア2個だけ除去（029自身＋025で2体分）")
    assert(s.players.p1.hand.length === 0, "消滅しなければドローなし")
}

// =============================================================================
// BSC35-026 アクアエール（制服）
// =============================================================================
console.log("=== BSC35-026-e1 CoZ12コスト4以下は相手効果で手札/デッキに戻らない ===")
{
    const s = game("aqua-u-e1")
    put(s, "p1", AQUA_U, 1)
    const coz4 = put(s, "p1", SPINIA_U, 1) // CoZ12コスト4
    const coz5 = put(s, "p1", GEMINA, 1) // CoZ12コスト5
    const nonCoz = put(s, "p1", VANILLA, 1) // コスト1非CoZ12
    resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" }, coz4.instanceId)
    assert(s.players.p1.field.spirits.includes(coz4), "CoZ12コスト4は手札に戻らない")
    resolveAction(s, "p2", null, { type: "return", count: 1, to: "deckBottom" }, coz4.instanceId)
    assert(s.players.p1.field.spirits.includes(coz4), "デッキにも戻らない")
    resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" }, coz5.instanceId)
    assert(!s.players.p1.field.spirits.includes(coz5), "CoZ12でもコスト5は戻る")
    resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" }, nonCoz.instanceId)
    assert(!s.players.p1.field.spirits.includes(nonCoz), "非CoZ12は戻る")
}
console.log("=== BSC35-026-e2a/e2b Lv2アタック/ブロック時入替 ===")
swapAttackScene("aqua-u-swap-attack", AQUA_U, 2, AQUA)
swapBlockScene("aqua-u-swap-block", AQUA_U, 2, AQUA)
swapNoneScene("aqua-u-swap-none", AQUA_U, 2)

// =============================================================================
// BSC35-028 ピスティナ（制服）
// =============================================================================
console.log("=== BSC35-028-e1 相手による破壊時 相手スピリットのコア1個をリザーブへ置いて手札に戻る ===")
{
    const s = game("pistina-u-e1")
    const me = put(s, "p1", PISTINA_U, 1)
    const opp = put(s, "p2", COST4, 2)
    const oppReserve = s.players.p2.reserve
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, me.instanceId)
    assert(s.players.p1.hand.includes(PISTINA_U), "手札に戻った")
    assert(!s.players.p1.trashCards.includes(PISTINA_U), "トラッシュには行かない")
    assert(opp.cores === 1 && s.players.p2.reserve === oppReserve + 1, "相手スピリットのコア1個が相手リザーブへ")
}
{
    // 自分起因では戻らない／相手スピリットがいなければ払えずトラッシュへ
    const s = game("pistina-u-e1-own")
    const me = put(s, "p1", PISTINA_U, 1)
    put(s, "p2", COST4, 2)
    destroySpirit(s, "p1", me.instanceId)
    assert(s.players.p1.trashCards.includes(PISTINA_U), "自分起因では手札に戻らない")
    const s2 = game("pistina-u-e1-no-opp")
    const me2 = put(s2, "p1", PISTINA_U, 1)
    const oppNexus = putN(s2, "p2", NEXUS, 1) // 破壊の発生源（相手スピリットは不在）
    resolveAction(s2, "p2", oppNexus, { type: "destroy", count: 1 }, me2.instanceId)
    assert(s2.players.p1.trashCards.includes(PISTINA_U), "相手スピリットがなければ払えずトラッシュへ")
}
console.log("=== BSC35-028-e2a/e2b Lv2アタック/ブロック時入替 ===")
swapAttackScene("pistina-u-swap-attack", PISTINA_U, 2, PISTINA)
swapBlockScene("pistina-u-swap-block", PISTINA_U, 2, PISTINA)
swapNoneScene("pistina-u-swap-none", PISTINA_U, 2)

// =============================================================================
// BSC35-029 ピスティナ（片翼の双魚）
// =============================================================================
console.log("=== BSC35-029-e1 召喚時 CoZ12体数ぶん相手コア除去、消滅ぶんドロー（025場面でも確認済み） ===")
{
    const s = game("pistina-e1")
    put(s, "p1", GEMINA_U, 1) // CoZ12
    put(s, "p1", VANILLA, 1) // 非CoZ12
    const opp = put(s, "p2", COST4, 5)
    s.players.p1.hand = [PISTINA] // 自身＋ジェミナで2体分
    assert(summon(s, "p1", PISTINA) === null, "召喚")
    assert(opp.cores === 3, "コア2個除去")
    assert(s.players.p1.hand.length === 0, "消滅しなければドローなし")
}
console.log("=== BSC35-029-e2 Lv2 CoZ12味方が相手効果で場を離れたら相手は手札1枚破棄 ===")
{
    const s = game("pistina-e2-return")
    put(s, "p1", PISTINA, 2) // Lv2
    const coz = put(s, "p1", GEMINA_U, 1)
    s.players.p2.hand = [VANILLA, COST4]
    resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" }, coz.instanceId)
    assert(!s.players.p1.field.spirits.includes(coz), "CoZ12味方が手札に戻された")
    assert(s.players.p2.hand.length === 1 && s.players.p2.trashCards.length === 1, "相手は手札1枚を破棄")
}
{
    // 破壊ルートでも破棄
    const s = game("pistina-e2-destroy")
    put(s, "p1", PISTINA, 2)
    const coz = put(s, "p1", GEMINA_U, 1)
    s.players.p2.hand = [VANILLA, COST4]
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, coz.instanceId)
    assert(s.players.p2.hand.length === 1, "破壊でも相手は手札1枚破棄")
}
{
    // 非CoZ12味方・自分起因では破棄しない
    const s = game("pistina-e2-none")
    put(s, "p1", PISTINA, 2)
    const nonCoz = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [VANILLA, COST4]
    resolveAction(s, "p2", null, { type: "return", count: 1, to: "hand" }, nonCoz.instanceId)
    assert(s.players.p2.hand.length === 2, "非CoZ12では破棄しない")
    const coz = put(s, "p1", GEMINA_U, 1)
    resolveAction(s, "p1", null, { type: "return", count: 1, to: "hand" }, coz.instanceId)
    assert(s.players.p2.hand.length === 2, "自分起因では破棄しない")
}

// =============================================================================
// BSC35-030 スピニア（制服）
// =============================================================================
console.log("=== BSC35-030-e1 召喚時コスト4の相手スピリット破壊、破壊したら自身にコア1個 ===")
{
    const s = game("spinia-e1")
    const cost4 = put(s, "p2", COST4, 1)
    const cost1 = put(s, "p2", VANILLA, 1)
    const cost5 = put(s, "p2", GEMINA, 1)
    s.players.p1.hand = [SPINIA_U]
    assert(summon(s, "p1", SPINIA_U) === null, "召喚")
    assert(!s.players.p2.field.spirits.includes(cost4), "コスト4が破壊された")
    assert(s.players.p2.field.spirits.includes(cost1) && s.players.p2.field.spirits.includes(cost5), "コスト4以外は破壊されない")
    assert(fieldInst(s, "p1", SPINIA_U).cores === 2, "破壊したので自身にコア1個（1→2）")
}
{
    // コスト4がいない（非該当のみ）: 破壊もコアもなし
    const s = game("spinia-e1-none")
    put(s, "p2", VANILLA, 1)
    put(s, "p2", GEMINA, 1)
    s.players.p1.hand = [SPINIA_U]
    assert(summon(s, "p1", SPINIA_U) === null, "召喚")
    assert(s.players.p2.field.spirits.length === 2, "コスト4以外は破壊されない")
    assert(fieldInst(s, "p1", SPINIA_U).cores === 1, "破壊しなければコアは置かない")
}
console.log("=== BSC35-030-e2a/e2b 入替先（非制服スピニア）が現行プールに無いため入替しない ===")
// 非制服「スピニア・スコール」は staging の BSC35-031 のみで data/cards 未収録。
// 手札に制服版しかない場面では入替が起きないことだけ確認する（e2a/e2b の発火は 031 収録後）。
swapNoneScene("spinia-swap-none-attack", SPINIA_U, 2)
{
    const s = game("spinia-swap-none-block")
    const me = put(s, "p1", SPINIA_U, 2) // Lv2
    s.players.p1.hand = [SPINIA_U]
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "block", instanceId: me.instanceId }) === null, "ブロック")
    assert(onField(s, "p1", SPINIA_U), "制服版しかなければ入替しない")
}

console.log("すべてのチェックに合格しました 🎉（part2145）")
