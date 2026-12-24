// smoke パート1921（BS43 u01：赤8枚。#1996。計画は docs/design/BS43_PLAN_red.md）
// BS43-008・RV002・RV004 は足りない部品があるため入れていない（PR本文参照）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules/symbols"

const C003 = "BS43-003" // 煌星第五使徒テティス（赤・コスト3・星竜）
const C009 = "BS43-009" // 煌星竜マントルドラゴン（赤・コスト6・星竜）
const C072 = "BS43-072" // 恐龍銃ダイノロックガン（赤・コスト5・ブレイヴ・装填）
const C073 = "BS43-073" // 煌星銃ヴルムシューター（赤・コスト6・ブレイヴ・Sバースト・装填）
const C079 = "BS43-079" // 墜ちる煌星（赤・コスト4・ネクサス）
const C091 = "BS43-091" // リーディングジーク（赤・コスト4・マジック）
const RV001 = "BS43-RV001" // アンキラーザウルス（赤・コスト2・地竜）
const RV005 = "BS43-RV005" // 竜騎将ディライダロス（赤・コスト7・竜人/地竜）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const BLUE1 = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・バニラ）
const SEVEN_SWORD = "BS40-009" // 煌刃皇セブンソードタイガー（コスト7・煌臨：コスト4以上）
const HYPERION_KOURIN = "BS41-011" // 煌星第二使徒スターゲイズ（星竜・煌臨：星竜＆コスト5以上）
const SEIRYU0 = "BS42-001" // 煌星竜スター・ブレイドラ（赤・コスト0・星竜）
const VURUM = "BS23-007" // シルバー・ヴルム（コスト5・星竜）
const ZIEK_A = "BS01-X01" // 龍皇ジークフリード
const ZIEK_B = "BS05-X19" // 聖皇ジークフリーデン

console.log("=== 前提: カードの機械確認 ===")
{
    const names: Record<string, string> = {
        [C003]: "煌星第五使徒テティス",
        [C009]: "煌星竜マントルドラゴン", [C072]: "恐龍銃ダイノロックガン",
        [C073]: "煌星銃ヴルムシューター", [C079]: "墜ちる煌星",
        [C091]: "リーディングジーク", [RV001]: "アンキラーザウルス",
        [RV005]: "竜騎将ディライダロス",
    }
    for (const [id, name] of Object.entries(names)) assert(getCard(id).name === name, id)
    assert(getCard(VANILLA).effects.length === 0 && getCard(VURUM).name.includes("ヴルム"), "補助カード")
    const counts: Record<string, number> = {
        [C003]: 4, [C009]: 3, [C072]: 3, [C073]: 3,
        [C079]: 2, [C091]: 2, [RV001]: 3, [RV005]: 3,
    }
    for (const [id, n] of Object.entries(counts)) {
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function openOwnFlash(s: GameState): void {
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1に優先権")
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS43-003（煌臨：赤／煌臨・アタック時ドロー／煌臨中Lv2アタック時ドロー） ===")
{
    const s = game("003-kourin")
    const host = put(s, "p1", VANILLA, 3) // 赤・Lv2になるコア数
    s.players.p1.hand = [C003]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "003-e1: 赤に煌臨")
    assert(host.cardId === C003 && s.players.p1.hand.length === 1, "003-e2: 煌臨時1枚ドロー")
    // 動かない: 青には煌臨できない
    const s2 = game("003-blue")
    const blue = put(s2, "p1", BLUE1, 1)
    s2.players.p1.hand = [C003]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: blue.instanceId }) !== null, "003-e1: 青には煌臨できない")
    // アタック時: 煌臨中Lv2なら2枚、Lv1・煌臨中でなければ1枚
    const s3 = game("003-attack-kourin")
    const atk = put(s3, "p1", C003, 3, [VANILLA])
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "003アタック")
    assert(s3.players.p1.hand.length === 2, "003-e3+e4: 煌臨中Lv2アタックで2枚ドロー")
    const s4 = game("003-attack-lv1")
    const atk4 = put(s4, "p1", C003, 1)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "003アタック2")
    assert(s4.players.p1.hand.length === 1, "003-e3のみ: Lv1では1枚ドロー")
}

console.log("=== 3. BS43-009（アクセル：星竜BP勝ちでライフ→リザーブ／Lv2・3アタックステップ星竜シンボル追加） ===")
{
    const s = game("009-accel")
    const attacker = put(s, "p1", C003, 1) // 星竜 BP3000
    const blocker = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [C009]
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "星竜アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-009-e1" }) === null, "009-e1アクセル使用")
    assert(s.players.p1.tegamoto.includes(C009), "009-e1: 発揮後に手元へ")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    closeFlash(s)
    assert(!s.players.p2.field.spirits.includes(blocker), "BP比べで破壊")
    assert(s.players.p2.life === 4, "009-e2: 相手ライフのコア1個がリザーブへ")
    // 動かない: 星竜でないスピリットのBP勝ちでは減らない
    const s2 = game("009-accel-nonseiryu")
    const attacker2 = put(s2, "p1", VANILLA, 2) // 地竜 BP2000
    const blocker2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C009]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "地竜アタック")
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-009-e1" }) === null, "009アクセル2")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: blocker2.instanceId }) === null, "ブロック2")
    closeFlash(s2)
    assert(s2.players.p2.life === 5, "009-e2: 星竜でなければライフは減らない")
    // e3: Lv2アタックステップ、星竜2体に赤シンボル+1ずつ（印刷2+追加2=4）
    const s3 = game("009-symbol")
    put(s3, "p1", C009, 3) // Lv2
    put(s3, "p1", C003, 1)
    assert(countSymbols(s3.players.p1, ["red"]) === 4, "009-e3: 星竜すべてに赤シンボル1つ追加")
    const s4 = game("009-symbol-lv1")
    put(s4, "p1", C009, 1) // Lv1
    put(s4, "p1", C003, 1)
    assert(countSymbols(s4.players.p1, ["red"]) === 2, "009-e3: Lv1では追加されない")
    const s5 = game("009-symbol-main", "main")
    put(s5, "p1", C009, 3)
    put(s5, "p1", C003, 1)
    assert(countSymbols(s5.players.p1, ["red"]) === 2, "009-e3: メインステップでは追加されない")
}

console.log("=== 4. BS43-072（装填／合体時アタック時フラッシュ：トラッシュ地竜を煌臨持ちの下へ） ===")
{
    const s = game("072-souten", "attack", true)
    const brave = put(s, "p1", C072, 3) // スピリット状態
    s.players.p1.hand = [SEVEN_SWORD] // 煌臨：コスト4以上
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brave.instanceId }) === null, "072-e1: スピリット状態ブレイヴに煌臨できる")
    assert(s.pendingChoice?.options?.includes("合体する") === true, "072-e2: 装填の合体選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "合体する" }) === null, "合体する")
    assert((brave.braveRefs?.length ?? 0) === 1, "072-e2: 煌臨元カードが合体した")
    // e3: 合体中アタック時、トラッシュの地竜スピリットを煌臨持ち（ホスト）の下へ。ターン1回
    const s2 = game("072-e3")
    const host = put(s2, "p1", SEVEN_SWORD, 1) // 煌臨持ち
    const br = attachBrave(s2, "p1", host, C072)
    s2.players.p1.trashCards = [RV001] // 地竜スピリット
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アタック")
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: br.instanceId, effectId: "BS43-072-e3" }) === null, "072-e3起動")
    assert(host.kourinOrigins?.includes(RV001) === true, "072-e3: トラッシュの地竜が煌臨元になった")
    s2.players.p1.trashCards = [RV001]
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: br.instanceId, effectId: "BS43-072-e3" }) !== null, "072-e3: ターン2回目は不可")
    // 動かない: 合体していなければ起動できない
    const s3 = game("072-e3-uncombined")
    const alone = put(s3, "p1", C072, 1)
    s3.players.p1.trashCards = [RV001]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: alone.instanceId }) === null, "単体アタック")
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: alone.instanceId, effectId: "BS43-072-e3" }) !== null, "072-e3: 合体時でなければ起動できない")
}

console.log("=== 5. BS43-073（Sバースト：ネクサス破壊＋ドロー＋無償召喚／装填） ===")
{
    const s = game("073-burst", "attack", true)
    put(s, "p2", C079, 0) // 相手ネクサス
    const attacker = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", C073)
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const yes = pc.options?.find((o) => o.includes("発動") || o === "yes" || o.includes("する"))
            handleAction(s, pc.pid, { type: "resolveChoice", option: yes ?? pc.options![0]! })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
        } else break
    }
    assert(s.players.p2.field.nexuses.length === 0, "073-e1: 相手ネクサス1つ破壊")
    assert(s.players.p1.hand.length >= 1, "073-e1: 1枚ドロー")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C073), "073-e1: コストを支払わずに召喚")
    // 装填
    const s2 = game("073-souten", "attack", true)
    const brave = put(s2, "p1", C073, 3)
    s2.players.p1.hand = [SEVEN_SWORD] // 煌臨：コスト4以上
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brave.instanceId }) === null, "073-e2: スピリット状態ブレイヴに煌臨")
    assert(s2.pendingChoice?.options?.includes("合体する") === true, "073-e3: 装填の合体選択")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "合体する" }) === null, "合体する")
    assert((brave.braveRefs?.length ?? 0) === 1, "073-e3: 合体した")
}

console.log("=== 6. BS43-079（星竜カードの煌臨条件を《星竜》に／Lv2星竜バウンス耐性） ===")
{
    const s = game("079-replace")
    put(s, "p1", C079, 0) // Lv1
    const host = put(s, "p1", SEIRYU0, 1) // 星竜・コスト0
    s.players.p1.hand = [HYPERION_KOURIN] // 星竜カード・通常条件は星竜＆コスト5以上
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "079-e1: 条件を《星竜》にしてコスト0星竜に煌臨")
    // 動かない: ネクサスが無ければコスト0には煌臨できない
    const s2 = game("079-replace-none")
    const host2 = put(s2, "p1", SEIRYU0, 1)
    s2.players.p1.hand = [HYPERION_KOURIN]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) !== null, "079-e1: ネクサス無しでは煌臨できない")
    // e2
    const s3 = game("079-bounce", "main")
    put(s3, "p1", C079, 1) // Lv2
    const seiryu = put(s3, "p1", C003, 1)
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["purple"], "spirit")
    assert(s3.players.p1.field.spirits.includes(seiryu), "079-e2: Lv2星竜は相手効果で手札に戻らない")
    const s4 = game("079-bounce-lv1", "main")
    put(s4, "p1", C079, 0) // Lv1
    const seiryu4 = put(s4, "p1", C003, 1)
    resolveAction(s4, "p2", null, { type: "return", to: "hand", count: 1 }, undefined, ["purple"], "spirit")
    assert(!s4.players.p1.field.spirits.includes(seiryu4), "079-e2: Lv1では戻る")
}

console.log("=== 7. BS43-091（メイン：ドロー＋6枚オープンし異なる名のジーク／フラッシュBP+2000） ===")
{
    const s = game("091-main", "main")
    s.players.p1.hand = [C091]
    s.players.p1.deck = [VANILLA, ZIEK_A, ZIEK_A, ZIEK_B, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "091-e1メイン使用")
    assert(s.players.p1.hand.filter((c) => c === ZIEK_A).length === 1, "091-e1: 同名ジークは1枚だけ手札へ")
    assert(s.players.p1.hand.includes(ZIEK_B), "091-e1: 異なる名のジークも手札へ")
    assert(s.players.p1.hand.length === 3, "091-e1: ドロー1＋ジーク2枚")
    assert(s.players.p1.trashCards.filter((c) => c === ZIEK_A).length === 1, "091-e1: 残りは破棄")
    const s2 = game("091-flash", "main")
    const me = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [C091]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "091-e2フラッシュ使用")
    assert(effectiveBp(s2, "p1", me) === 3000, "091-e2: このターンの間BP+2000")
}

console.log("=== 8. BS43-RV001（アクセル：ヴルムのコスト＝ライフ／Lv2・3他地竜・星竜でBP+5000） ===")
{
    const s = game("rv001-accel", "main")
    put(s, "p1", VANILLA, 1) // 赤シンボル1
    s.players.p1.life = 3
    s.players.p1.hand = [RV001]
    assert(effectiveCost(s, "p1", getCard(VURUM)) === 4, "前提: ヴルムは5-1軽減=4")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-RV001-e1" }) === null, "RV001-e1アクセル使用")
    assert(s.players.p1.tegamoto.includes(RV001), "RV001-e1: 発揮後に手元へ")
    assert(effectiveCost(s, "p1", getCard(VURUM)) === 2, "RV001-e2: コストをライフ3にして赤1軽減で2")
    // e3
    const s2 = game("rv001-aura", "main")
    const me = put(s2, "p1", RV001, 2) // Lv2 BP3000
    assert(effectiveBp(s2, "p1", me) === 3000, "RV001-e3: 他の地竜・星竜がいなければBP+なし")
    put(s2, "p1", VANILLA, 1) // 地竜
    assert(effectiveBp(s2, "p1", me) === 8000, "RV001-e3: 他の地竜がいるとBP+5000")
    const s3 = game("rv001-aura-lv1", "main")
    const me3 = put(s3, "p1", RV001, 1) // Lv1
    put(s3, "p1", VANILLA, 1)
    assert(effectiveBp(s3, "p1", me3) === 2000, "RV001-e3: Lv1ではBP+なし")
}

console.log("=== 9. BS43-RV005（アタック時BP12000以下破壊＋ドロー／Lv2アタックステップ自身とコア1個すべてBP+12000） ===")
{
    const s = game("rv005-attack")
    const me = put(s, "p1", RV005, 1)
    const opp = put(s, "p2", SEVEN_SWORD, 3) // BP12000
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "RV005アタック")
    assert(!s.players.p2.field.spirits.includes(opp), "RV005-e1: BP12000以下を破壊")
    assert(s.players.p1.hand.length === 1, "RV005-e1: 破壊したとき1枚ドロー")
    const s2 = game("rv005-attack-big")
    const me2 = put(s2, "p1", RV005, 1)
    const big = put(s2, "p2", C009, 6) // BP15000
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "RV005アタック2")
    assert(s2.players.p2.field.spirits.includes(big) && s2.players.p1.hand.length === 0, "RV005-e1: BP12000超は破壊せずドローもしない")
    // e2+e3
    const s3 = game("rv005-aura")
    const me3 = put(s3, "p1", RV005, 2) // Lv2 BP10000
    const oneCore = put(s3, "p1", VANILLA, 1)
    const twoCore = put(s3, "p1", VANILLA, 2)
    assert(effectiveBp(s3, "p1", me3) === 22000, "RV005-e2: 自身BP+12000")
    assert(effectiveBp(s3, "p1", oneCore) === 13000, "RV005-e3: コア1個の自分のスピリットBP+12000")
    assert(effectiveBp(s3, "p1", twoCore) === 3000, "RV005-e3: コア2個にはBP+なし")
    const s4 = game("rv005-aura-main", "main")
    const me4 = put(s4, "p1", RV005, 2)
    assert(effectiveBp(s4, "p1", me4) === 10000, "RV005-e2: メインステップではBP+なし")
}

console.log("すべてのチェックに合格しました 🎉（part1921）")
