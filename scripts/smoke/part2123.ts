// smoke パート2123（BS48 u02 10枚・20効果エントリ：緑/白/青の既存部品実装）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonDenial } from "../../server/src/logic/summonGate"

// 対象カード（BS48 u02・10枚）
const HOROHORORUS = "BS48-034" // ホロホロルス（緑・スピリット・コスト3・爪鳥）
const PINSCHER = "BS48-038" // ピンシャー・ヴィヴム（緑・スピリット・コスト5・剣獣）
const SENECIO = "BS48-066" // 天空勇士セネキオ・ホーク（緑・アルティメット・コスト7・爪鳥）
const FARA_NIX = "BS48-X03" // 天空翠凰ファラ＝ニクス（緑・アルティメット・コスト4・界渡/爪鳥）
const NIX_BARK = "BS48-090" // ニクスバーク（緑・マジック・コスト4）
const THUNDERSTORM = "BS48-RV009" // サンダーストーム（緑・マジック・コスト3）
const LEONTIUS = "BS48-045" // 神槍の鋼鉄機士レオンティウス（白・スピリット・コスト6・界渡/機人）
const REGAIN = "BS48-RV010" // リゲイン（白・マジック・コスト4）
const GILGAMESH = "BS48-RV006" // 古の獣王ギルガメシュ（青・スピリット・コスト8・覇皇/獣頭）
const TRITON = "BS48-X06" // 神海賊皇子トリトーン（青・スピリット・コスト4・界渡/異合）

// 補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・地竜）
const TENKU_TSUME = "BS47-026" // 天空鳥ナイルバード（緑・スピリット・コスト3・界渡/爪鳥）
const TSUME_COST4 = "BS46-034" // タゲリジアンタイム（緑・スピリット・コスト4・爪鳥）
const BRAVE_4 = "BS47-089" // 天空鳥鎧ファルコーム（緑・ブレイヴ・コスト4・合体条件コスト4以上）
const HOR_AKHTY = "BS47-X03" // 天空鳳凰ホル＝アクティ（緑・アルティメット・コスト6・爪鳥）
const ACCEL_WHITE = "BS46-040" // 白フラッシュアクセル（ボイド→トラッシュ+1コア）
const KASHIN_SPIRIT = "BS47-CP01" // 龍の覇王ジーク・ヤマト・フリード（赤・スピリット・化神）
const SHINKAI_LV1 = "BS47-062" // ゴッドシーカー 神海賊バンドウス（青・スピリット・神海・Lv1アタック時効果なし）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・マジック・BP4000以下破壊）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（白・マジック・相手スピリット1体手札戻し）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HOROHORORUS).name === "ホロホロルス" && getCard(HOROHORORUS).cost === 3, "BS48-034確認")
    assert(getCard(PINSCHER).name === "ピンシャー・ヴィヴム" && getCard(PINSCHER).cost === 5, "BS48-038確認")
    assert(getCard(SENECIO).name === "天空勇士セネキオ・ホーク" && getCard(SENECIO).type === "ultimate", "BS48-066確認")
    assert(getCard(FARA_NIX).name === "天空翠凰ファラ＝ニクス" && getCard(FARA_NIX).type === "ultimate", "BS48-X03確認")
    assert(getCard(NIX_BARK).name === "ニクスバーク" && getCard(NIX_BARK).type === "magic", "BS48-090確認")
    assert(getCard(THUNDERSTORM).name === "サンダーストーム" && getCard(THUNDERSTORM).type === "magic", "BS48-RV009確認")
    assert(getCard(LEONTIUS).name === "神槍の鋼鉄機士レオンティウス" && getCard(LEONTIUS).cost === 6, "BS48-045確認")
    assert(getCard(REGAIN).name === "リゲイン" && getCard(REGAIN).type === "magic", "BS48-RV010確認")
    assert(getCard(GILGAMESH).name === "古の獣王ギルガメシュ" && getCard(GILGAMESH).cost === 8, "BS48-RV006確認")
    assert(getCard(TRITON).name === "神海賊皇子トリトーン" && getCard(TRITON).cost === 4, "BS48-X06確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(TENKU_TSUME).name.includes("天空") && getCard(TENKU_TSUME).family.includes("爪鳥") && getCard(TENKU_TSUME).cost === 3, "TENKU_TSUME確認")
    assert(getCard(TSUME_COST4).family.includes("爪鳥") && getCard(TSUME_COST4).cost === 4, "TSUME_COST4確認")
    assert(getCard(BRAVE_4).type === "brave", "BRAVE_4確認")
    assert(getCard(HOR_AKHTY).type === "ultimate" && getCard(HOR_AKHTY).family.includes("爪鳥"), "HOR_AKHTY確認")
    assert(getCard(ACCEL_WHITE).effects.some((e) => e.kind === "handActivated"), "ACCEL_WHITE確認")
    assert(getCard(KASHIN_SPIRIT).family.includes("化神"), "KASHIN_SPIRIT確認")
    assert(getCard(SHINKAI_LV1).name.includes("神海"), "SHINKAI_LV1確認")
    assert(getCard(FLAME_DANCE).type === "magic" && getCard(DREAM_RIBBON).type === "magic", "除去マジック確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const brv = createInstance(braveId, s.turn, 0)
    brv.braveCombined = true
    s.players[pid].field.combinedBraves.push(brv)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brv.instanceId }]
    refreshLevelAsOverrides(s)
    return brv
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 10 && s.isFlashTiming && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

function useHandAccel(s: GameState, pid: PlayerId, handIndex: number): string | null {
    const cardId = s.players[pid].hand[handIndex]!
    const entry = getCard(cardId).effects.find((e) => e.kind === "handActivated")
    return handleAction(s, pid, { type: "useHandAbility", handIndex, effectId: entry!.id })
}

// =========================================================================
// 1. BS48-034 ホロホロルス（e1: 破壊耐性 / e2: 天空バトル中バースト封じ / e3: 相手バースト後召喚）
// =========================================================================
console.log("=== 1. BS48-034 ホロホロルス ===")
{
    // 1a: e1 成立（爪鳥&コスト3以下は相手の効果で破壊されない）＋不成立（コスト4爪鳥・非爪鳥コスト1は破壊される）
    const s = game("034-e1")
    const horo = putSpirit(s, "p1", HOROHORORUS, 1) // 爪鳥・コスト3・BP4000
    const tsume3 = putSpirit(s, "p1", TENKU_TSUME, 1) // 爪鳥・コスト3・BP2000
    s.players.p2.hand = [FLAME_DANCE] // BP4000以下1体破壊
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "1a: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: horo.instanceId }) === null, "1a: アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1a: 相手フレイムダンス")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === horo.instanceId), "1a: ホロホロルス（爪鳥コスト3）は破壊されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === tsume3.instanceId), "1a: 爪鳥コスト3は相手効果で破壊されない")

    const sC4 = game("034-e1-cost4", true)
    putSpirit(sC4, "p1", HOROHORORUS, 1)
    const tsume4 = putSpirit(sC4, "p1", TSUME_COST4, 1) // 爪鳥・コスト4・BP4000
    sC4.players.p2.hand = [FLAME_DANCE]
    handleAction(sC4, "p1", { type: "nextPhase" })
    handleAction(sC4, "p1", { type: "attack", instanceId: tsume4.instanceId })
    assert(handleAction(sC4, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1a: コスト4へフレイムダンス")
    if (sC4.pendingChoice !== null) {
        handleAction(sC4, "p2", { type: "resolveChoice", instanceId: tsume4.instanceId })
    }
    assert(!sC4.players.p1.field.spirits.some((sp) => sp.instanceId === tsume4.instanceId), "1a: 爪鳥コスト4は対象外なので破壊される")

    const sNonT = game("034-e1-nontsume", true)
    putSpirit(sNonT, "p1", HOROHORORUS, 1)
    const nonTsume = putSpirit(sNonT, "p1", VANILLA, 1) // 非爪鳥・コスト1・BP1000
    sNonT.players.p2.hand = [FLAME_DANCE]
    handleAction(sNonT, "p1", { type: "nextPhase" })
    handleAction(sNonT, "p1", { type: "attack", instanceId: nonTsume.instanceId })
    assert(handleAction(sNonT, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1a: 非爪鳥へフレイムダンス")
    if (sNonT.pendingChoice !== null) {
        handleAction(sNonT, "p2", { type: "resolveChoice", instanceId: nonTsume.instanceId })
    }
    assert(!sNonT.players.p1.field.spirits.some((sp) => sp.instanceId === nonTsume.instanceId), "1a: 非爪鳥コスト1は対象外なので破壊される")

    // 1a2: e1 バトル破壊は防がない（相手の効果のみ）
    const sb = game("034-e1-battle")
    const horoB = putSpirit(sb, "p1", HOROHORORUS, 1) // BP4000
    const bigOpp = putSpirit(sb, "p2", GILGAMESH, 1) // BP6000
    assert(handleAction(sb, "p1", { type: "nextPhase" }) === null, "1a2: アタックステップ")
    assert(handleAction(sb, "p1", { type: "attack", instanceId: horoB.instanceId }) === null, "1a2: アタック")
    closeFlash(sb)
    assert(handleAction(sb, "p2", { type: "block", instanceId: bigOpp.instanceId }) === null, "1a2: ブロック")
    closeFlash(sb)
    assert(!sb.players.p1.field.spirits.some((sp) => sp.instanceId === horoB.instanceId), "1a2: バトル破壊は防げない")

    // 1b: e2 成立（天空スピリットがバトル中は相手バースト発動不可）
    const s2 = game("034-e2-lock", true)
    putSpirit(s2, "p1", HOROHORORUS, 1)
    const tenku = putSpirit(s2, "p1", TENKU_TSUME, 1) // 天空鳥ナイルバード
    placeBurst(s2, "p2", GILGAMESH) // ライフ減少後バースト
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "1b: アタックステップ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: tenku.instanceId }) === null, "1b: 天空アタック")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "1b: ライフ減少")
    assert(s2.pendingChoice === null && s2.players.p2.burst !== null, "1b: 天空バトル中は相手バーストが発動しない")

    // 1c: e2 不成立（非天空アタック時は相手バースト発動可）＋ e3 成立（Lv2で手札の爪鳥スピリットを無料召喚）
    const s3 = game("034-e3-ok")
    putSpirit(s3, "p1", HOROHORORUS, 3) // Lv2
    const nonTenku = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [TENKU_TSUME]
    placeBurst(s3, "p2", GILGAMESH)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "1c: アタックステップ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: nonTenku.instanceId }) === null, "1c: 非天空アタック")
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "1c: ライフ減少→相手バースト発動")
    assert(s3.players.p2.field.spirits.some((sp) => sp.cardId === GILGAMESH), "1c: 非天空なので相手バーストが発動した")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === TENKU_TSUME), "1c: e3 Lv2で手札の爪鳥スピリットを無料召喚")
    assert(s3.players.p1.hand.length === 0, "1c: 手札から場に出た")

    // 1d: e3 不成立（Lv1では発動しない）
    const s4 = game("034-e3-lv1")
    putSpirit(s4, "p1", HOROHORORUS, 1) // Lv1
    const atk4 = putSpirit(s4, "p1", VANILLA, 1)
    s4.players.p1.hand = [TENKU_TSUME]
    placeBurst(s4, "p2", GILGAMESH)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    closeFlash(s4)
    handleAction(s4, "p2", { type: "takeLife" })
    assert(s4.players.p1.hand.length === 1 && !s4.players.p1.field.spirits.some((sp) => sp.cardId === TENKU_TSUME), "1d: Lv1ではe3不発")

    // 1e: e3 不成立（手札に非爪鳥しかない）
    const s5 = game("034-e3-nomatch")
    putSpirit(s5, "p1", HOROHORORUS, 3) // Lv2
    const atk5 = putSpirit(s5, "p1", VANILLA, 1)
    s5.players.p1.hand = [VANILLA]
    placeBurst(s5, "p2", GILGAMESH)
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId })
    closeFlash(s5)
    handleAction(s5, "p2", { type: "takeLife" })
    assert(s5.players.p1.hand.length === 1 && s5.players.p1.field.spirits.length === 2, "1e: 非爪鳥は召喚できない")

    // 1f: e3 任意辞退（interactive）
    const s6 = game("034-e3-decline", true)
    putSpirit(s6, "p1", HOROHORORUS, 3)
    const atk6 = putSpirit(s6, "p1", VANILLA, 1)
    s6.players.p1.hand = [TENKU_TSUME]
    placeBurst(s6, "p2", GILGAMESH)
    handleAction(s6, "p1", { type: "nextPhase" })
    handleAction(s6, "p1", { type: "attack", instanceId: atk6.instanceId })
    closeFlash(s6)
    handleAction(s6, "p2", { type: "takeLife" })
    // p2のバースト発動承認（召喚確認があれば通す）
    assert(s6.pendingChoice !== null, "1f: バースト発動確認")
    for (let i = 0; i < 4 && s6.pendingChoice !== null && s6.pendingChoice.pid === "p2"; i++) {
        const opt = s6.pendingChoice.options?.[0]
        handleAction(s6, "p2", opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
    }
    // p1のe3任意確認で辞退
    assert(s6.pendingChoice !== null && s6.pendingChoice.pid === "p1", `1f: e3任意確認が立つ（${s6.pendingChoice?.kind}/${s6.pendingChoice?.pid}）`)
    handleAction(s6, "p1", { type: "resolveChoice" })
    assert(s6.players.p1.hand.length === 1, "1f: 辞退で手札に残る")
}

// =========================================================================
// 2. BS48-038 ピンシャー・ヴィヴム（e1: 相手手元コスト+3 / e2: Lv2アタック時2択）
// =========================================================================
console.log("=== 2. BS48-038 ピンシャー・ヴィヴム ===")
{
    // 2a: e1 相手の手元のカードすべてのコスト+3（手札や自分の手元は変わらない）
    const s = game("038-e1")
    putSpirit(s, "p2", PINSCHER, 1) // 相手場にピンシャー
    s.players.p1.tegamoto = [VANILLA] // コスト1 → +3 でコスト4
    s.players.p1.hand = [VANILLA] // 手札はコスト1のまま
    s.players.p1.reserve = 4 // コスト4+コア1=5必要なのでリザーブ4では手元召喚不可
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, fromTegamoto: true }) !== null,
        "2a: コスト1+3=4＋コア1=5必要なのでリザーブ4では手元召喚不可",
    )
    // リザーブ5あれば手元から召喚でき、軽減0なのでコスト4+コア1=5を消費してリザーブ0になる
    s.players.p1.reserve = 5
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, fromTegamoto: true }) === null,
        "2a: リザーブ5で手元召喚成功",
    )
    assert(s.players.p1.reserve === 0, `2a: コスト4+コア1消費でリザーブ0（実際: ${s.players.p1.reserve}）`)
    // 手札のカードはコスト+3の影響を受けない（赤軽減1ありでコスト0+コア1=1で召喚可）
    s.players.p1.reserve = 1
    assert(
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null,
        "2a: 手札のカードはコスト+3の影響を受けない",
    )

    // 2b: e2 モード0（疲労状態の相手スピリット1体を手元に置く）
    const s2 = game("038-e2-mode0", true)
    const pin = putSpirit(s2, "p1", PINSCHER, 3) // Lv2
    const oppRest = putSpirit(s2, "p2", VANILLA, 1, true)
    const oppAct = putSpirit(s2, "p2", VANILLA, 1, false)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: pin.instanceId })
    const opts2b = s2.pendingChoice?.options ?? []
    assert(s2.pendingChoice !== null && opts2b.length === 2, `2b: 2択が立つ (${opts2b.join(" | ")})`)
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: opts2b[0]! }) === null, "2b: モード0選択")
    for (let i = 0; i < 4 && s2.pendingChoice !== null; i++) {
        const pc = s2.pendingChoice
        const opt = pc.options?.[0]
        handleAction(s2, "p1", pc.candidates?.includes(oppRest.instanceId) ? { type: "resolveChoice", instanceId: oppRest.instanceId } : opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
    }
    assert(s2.players.p2.tegamoto.includes(VANILLA), `2b: 疲労相手スピリットが手元へ（opts:${opts2b.join("|")}）`)
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppAct.instanceId), "2b: 回復スピリットは場に残る")

    // 2c: e2 モード1（相手のスピリット2体を疲労させる）
    const s3 = game("038-e2-mode1", true)
    const pin3 = putSpirit(s3, "p1", PINSCHER, 3) // Lv2
    const o1 = putSpirit(s3, "p2", VANILLA, 1, false)
    const o2 = putSpirit(s3, "p2", VANILLA, 1, false)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: pin3.instanceId })
    assert(s3.pendingChoice !== null && (s3.pendingChoice.options?.length ?? 0) === 2, "2c: 2択が立つ")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! }) === null, "2c: モード1選択")
    for (let i = 0; i < 4 && s3.pendingChoice !== null; i++) {
        const target = s3.pendingChoice.candidates?.[0]
        const opt = s3.pendingChoice.options?.[0]
        handleAction(s3, "p1", target !== undefined ? { type: "resolveChoice", instanceId: target } : opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
    }
    assert(o1.isRested && o2.isRested, `2c: 相手スピリット2体が疲労した（o1:${o1.isRested}, o2:${o2.isRested}）`)

    // 2d: e2 不成立（Lv1では不発）＋ 疲労スピリット不在でモード0不発
    const s4 = game("038-e2-lv1")
    const pinLv1 = putSpirit(s4, "p1", PINSCHER, 1) // Lv1
    const o4 = putSpirit(s4, "p2", VANILLA, 1, true)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: pinLv1.instanceId })
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === o4.instanceId) && s4.players.p2.tegamoto.length === 0, "2d: Lv1ではe2不発")

    const s5 = game("038-e2-norest", true)
    const pin5 = putSpirit(s5, "p1", PINSCHER, 3) // Lv2
    const o5 = putSpirit(s5, "p2", VANILLA, 1, false)
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: pin5.instanceId })
    handleAction(s5, "p1", { type: "resolveChoice", option: s5.pendingChoice!.options![0]! })
    assert(s5.players.p2.field.spirits.some((sp) => sp.instanceId === o5.instanceId) && s5.players.p2.tegamoto.length === 0, "2d: 疲労不在でモード0は回復体を動かさない")
}

// =========================================================================
// 3. BS48-066 天空勇士セネキオ・ホーク（召喚条件＋e1〜e4）
// =========================================================================
console.log("=== 3. BS48-066 天空勇士セネキオ・ホーク ===")
{
    // 3a: 召喚条件（ライフ2以上）＆ e1（オープンされた召喚時は無視）
    const s = game("066-e1")
    s.players.p1.life = 1
    assert(summonDenial(s, { pid: "p1", cardId: SENECIO, from: "hand", cause: "normal", paid: true }) !== null, "3a: ライフ1では手札召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: SENECIO, from: "tegamoto", cause: "normal", paid: true }) !== null, "3a: ライフ1では手元召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: SENECIO, from: "revealed", cause: "effect", paid: true }) === null, "3a: オープン中召喚はライフ1でも召喚条件無視")
    s.players.p1.life = 2
    assert(summonDenial(s, { pid: "p1", cardId: SENECIO, from: "hand", cause: "normal", paid: true }) === null, "3a: ライフ2で手札召喚可")

    // 3a2: 実際にBS47-X03のアタック時オープンからライフ1でセネキオ・ホークを召喚できる
    const sRev = game("066-e1-real")
    sRev.players.p1.life = 1
    const hor = putUltimate(sRev, "p1", HOR_AKHTY, 1)
    sRev.players.p1.deck = [SENECIO, VANILLA, VANILLA, VANILLA]
    handleAction(sRev, "p1", { type: "nextPhase" })
    handleAction(sRev, "p1", { type: "attack", instanceId: hor.instanceId })
    assert(sRev.players.p1.field.ultimates.some((u) => u.cardId === SENECIO), "3a2: オープン経由でライフ1でも召喚成功")

    // 3b: e2 バースト（自分のライフ減少後、コストを支払わず召喚）＋ e3 召喚時（疲労相手スピリット2体をデッキ下へ）
    const s2 = game("066-e2-e3")
    placeBurst(s2, "p1", SENECIO)
    endTurn(s2) // p2のターンへ
    const oppAtk = putSpirit(s2, "p2", VANILLA, 1)
    const oppRest1 = putSpirit(s2, "p2", VANILLA, 1, true)
    const oppRest2 = putSpirit(s2, "p2", VANILLA, 1, true)
    const oppAct = putSpirit(s2, "p2", VANILLA, 1, false)
    assert(handleAction(s2, "p2", { type: "nextPhase" }) === null, "3b: p2アタックステップ")
    const deckBefore = s2.players.p2.deck.length
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "3b: 相手アタック")
    closeFlash(s2)
    assert(handleAction(s2, "p1", { type: "takeLife" }) === null, "3b: ライフ減少→バースト発動")
    assert(s2.players.p1.field.ultimates.some((u) => u.cardId === SENECIO), "3b: e2 バーストで無料召喚")
    // oppAtk もアタックで疲労しているため、疲労スピリット3体のうち2体がデッキ下へ、oppActは残る
    assert(s2.players.p2.deck.length === deckBefore + 2, `3b: e3 疲労相手スピリット2体をデッキ下へ（増分: ${s2.players.p2.deck.length - deckBefore}）`)
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppAct.instanceId), "3b: 回復スピリットは残る")
    assert([oppRest1, oppRest2, oppAtk].filter((sp) => s2.players.p2.field.spirits.some((x) => x.instanceId === sp.instanceId)).length === 1, "3b: 疲労3体のうち2体が戻った")

    // 3c: e3 不成立（疲労相手スピリットなし）＋ 任意辞退
    const s3 = game("066-e3-norest")
    const oppActOnly = putSpirit(s3, "p2", VANILLA, 1, false)
    s3.players.p1.hand = [SENECIO]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "3c: 通常召喚")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppActOnly.instanceId), "3c: 疲労なしなら戻らない")

    const s3d = game("066-e3-decline", true)
    const oppRestD = putSpirit(s3d, "p2", VANILLA, 1, true)
    s3d.players.p1.hand = [SENECIO]
    assert(handleAction(s3d, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "3c: 通常召喚（interactive）")
    assert(s3d.pendingChoice !== null, "3c: e3任意確認が立つ")
    handleAction(s3d, "p1", { type: "resolveChoice" }) // 辞退
    assert(s3d.players.p2.field.spirits.some((sp) => sp.instanceId === oppRestD.instanceId), "3c: 任意辞退で疲労スピリットは残る")

    // 3d: e4 合体中Lv4アタック時（ボイドからコア2個を自分のアルティメットに置く）
    const s4 = game("066-e4-ok")
    const sen = putUltimate(s4, "p1", SENECIO, 3) // Lv4
    putCombined(s4, "p1", sen, BRAVE_4)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: sen.instanceId })
    assert(sen.cores === 5, `3d: 合体中Lv4アタックでコア+2（3→5、実際: ${sen.cores}）`)

    // 3e: e4 不成立（非合体Lv4 / 合体中Lv3）
    const s4NoBrave = game("066-e4-nobrv")
    const senNB = putUltimate(s4NoBrave, "p1", SENECIO, 3) // Lv4非合体
    handleAction(s4NoBrave, "p1", { type: "nextPhase" })
    handleAction(s4NoBrave, "p1", { type: "attack", instanceId: senNB.instanceId })
    assert(senNB.cores === 3, "3e: 非合体ではe4不発")

    const s4Lv3 = game("066-e4-lv3")
    const senL3 = putUltimate(s4Lv3, "p1", SENECIO, 1) // Lv3合体
    putCombined(s4Lv3, "p1", senL3, BRAVE_4)
    handleAction(s4Lv3, "p1", { type: "nextPhase" })
    handleAction(s4Lv3, "p1", { type: "attack", instanceId: senL3.instanceId })
    assert(senL3.cores === 1, "3e: Lv3ではe4不発")
}

// =========================================================================
// 4. BS48-X03 天空翠凰ファラ＝ニクス（召喚条件＋e1〜e3）
// =========================================================================
console.log("=== 4. BS48-X03 天空翠凰ファラ＝ニクス ===")
{
    // 4a: 召喚条件（爪鳥スピリット/アルティメット1体以上）＆ e1（オープン時無視）
    const s = game("x03-e1")
    assert(summonDenial(s, { pid: "p1", cardId: FARA_NIX, from: "hand", cause: "normal", paid: true }) !== null, "4a: 爪鳥0体では手札召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: FARA_NIX, from: "tegamoto", cause: "normal", paid: true }) !== null, "4a: 爪鳥0体では手元召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: FARA_NIX, from: "revealed", cause: "effect", paid: true }) === null, "4a: オープン中は爪鳥0体でも召喚条件無視")
    putSpirit(s, "p1", TENKU_TSUME, 1)
    assert(summonDenial(s, { pid: "p1", cardId: FARA_NIX, from: "hand", cause: "normal", paid: true }) === null, "4a: 爪鳥1体で手札召喚可")

    // 4b: e2 召喚時（コア+1 ＋ 相手ライフ4以下で相手手札1枚ランダム破棄）
    const s2 = game("x03-e2-ok")
    putSpirit(s2, "p1", TENKU_TSUME, 1)
    s2.players.p2.life = 4
    s2.players.p2.hand = [VANILLA, VANILLA]
    s2.players.p1.hand = [FARA_NIX]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "4b: 召喚")
    const fara = s2.players.p1.field.ultimates.find((u) => u.cardId === FARA_NIX)!
    assert(fara.cores === 2, `4b: ボイドからコア+1（実際: ${fara.cores}）`)
    assert(s2.players.p2.hand.length === 1 && s2.players.p2.trashCards.length === 1, "4b: 相手ライフ4以下で手札1枚破棄")

    // 4c: e2 相手ライフ5では手札破棄しない（コア+1はする）
    const s2b = game("x03-e2-life5")
    putSpirit(s2b, "p1", TENKU_TSUME, 1)
    s2b.players.p2.life = 5
    s2b.players.p2.hand = [VANILLA]
    s2b.players.p1.hand = [FARA_NIX]
    assert(handleAction(s2b, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "4c: 召喚")
    const faraB = s2b.players.p1.field.ultimates.find((u) => u.cardId === FARA_NIX)!
    assert(faraB.cores === 2 && s2b.players.p2.hand.length === 1, "4c: 相手ライフ5ではコア+1のみで破棄しない")

    // 4c2: e2 相手ライフ4以下でも任意辞退なら破棄しない
    const s2d = game("x03-e2-decline", true)
    putSpirit(s2d, "p1", TENKU_TSUME, 1)
    s2d.players.p2.life = 4
    s2d.players.p2.hand = [VANILLA]
    s2d.players.p1.hand = [FARA_NIX]
    assert(handleAction(s2d, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "4c2: 召喚")
    assert(s2d.pendingChoice !== null, "4c2: 破棄任意確認が立つ")
    handleAction(s2d, "p1", { type: "resolveChoice" })
    assert(s2d.players.p2.hand.length === 1, "4c2: 辞退で相手手札は破棄されない")

    // 4d: e3 Lv4アタック時（ブロックされたバトルの終了時に回復）
    const s3 = game("x03-e3-blocked")
    const fara3 = putUltimate(s3, "p1", FARA_NIX, 3) // Lv4 BP9000
    const blk = putSpirit(s3, "p2", VANILLA, 1) // BP1000
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: fara3.instanceId })
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: blk.instanceId }) === null, "4d: ブロック")
    closeFlash(s3)
    assert(!fara3.isRested, "4d: ブロックされたバトル終了時に回復")

    // 4e: e3 不成立（ブロックされなかった / Lv3）
    const s3u = game("x03-e3-unblocked")
    const faraU = putUltimate(s3u, "p1", FARA_NIX, 3) // Lv4
    handleAction(s3u, "p1", { type: "nextPhase" })
    handleAction(s3u, "p1", { type: "attack", instanceId: faraU.instanceId })
    closeFlash(s3u)
    assert(handleAction(s3u, "p2", { type: "takeLife" }) === null, "4e: ライフ受け")
    assert(faraU.isRested, "4e: ブロックされなければ回復しない")

    const s3l = game("x03-e3-lv3")
    const faraL = putUltimate(s3l, "p1", FARA_NIX, 1) // Lv3
    const blkL = putSpirit(s3l, "p2", VANILLA, 1)
    handleAction(s3l, "p1", { type: "nextPhase" })
    handleAction(s3l, "p1", { type: "attack", instanceId: faraL.instanceId })
    closeFlash(s3l)
    handleAction(s3l, "p2", { type: "block", instanceId: blkL.instanceId })
    closeFlash(s3l)
    assert(faraL.isRested, "4e: Lv3ではブロックされても回復しない")
}

// =========================================================================
// 5. BS48-090 ニクスバーク（e1: 疲労相手スピリット/アルティメット1体をデッキ下へ）
// =========================================================================
console.log("=== 5. BS48-090 ニクスバーク ===")
{
    // 5a: 疲労スピリットをデッキ下へ
    const s = game("090-spirit")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const oppRest = putSpirit(s, "p2", VANILLA, 1, true)
    const oppAct = putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p1.hand = [NIX_BARK]
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "5a: フラッシュ使用")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRest.instanceId), "5a: 疲労スピリット除去")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppAct.instanceId), "5a: 回復スピリットは残る")
    assert(s.players.p2.deck.length === deckBefore + 1, "5a: デッキ下に戻った")

    // 5b: 疲労アルティメットも対象
    const s2 = game("090-ult")
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const oppUlt = putUltimate(s2, "p2", SENECIO, 1, true)
    s2.players.p1.hand = [NIX_BARK]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "5b: フラッシュ使用")
    assert(!s2.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "5b: 疲労アルティメットもデッキ下へ")

    // 5c: 不成立（疲労なし → 対象不在で使用不可／回復スピリットは残る）
    const s3 = game("090-norest")
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    const oppOnlyAct = putSpirit(s3, "p2", VANILLA, 1, false)
    s3.players.p1.hand = [NIX_BARK]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "5c: 対象不在で使用不可")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppOnlyAct.instanceId), "5c: 回復スピリットは対象外")
}

// =========================================================================
// 6. BS48-RV009 サンダーストーム（e1: 相手手札枚数分���労＋手札6枚以上で手札使用不可）
// =========================================================================
console.log("=== 6. BS48-RV009 サンダーストーム ===")
{
    // 6a: 相手手札6枚 → 全4体（スピリット3＋アルティメット1）疲労 ＆ バトル中相手手札使用不可
    const s = game("rv009-hand6")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const o1 = putSpirit(s, "p2", VANILLA, 1)
    const o2 = putSpirit(s, "p2", VANILLA, 1)
    const o3 = putSpirit(s, "p2", VANILLA, 1)
    const ou = putUltimate(s, "p2", SENECIO, 1)
    s.players.p2.hand = [DREAM_RIBBON, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚
    s.players.p1.hand = [THUNDERSTORM]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "6a: サンダーストーム使用")
    assert(o1.isRested && o2.isRested && o3.isRested && ou.isRested, "6a: 相手スピリット3＋アルティメット1すべて疲労")
    assert(
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null,
        "6a: 相手手札6枚以上なのでこのバトル中相手は手札のマジックを使用できない",
    )

    // 6b: 相手手札2枚 → 2体だけ疲労 ＆ 相手は手札マジックを使用できる
    const s2 = game("rv009-hand2")
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    const a1 = putSpirit(s2, "p2", VANILLA, 1)
    const a2 = putSpirit(s2, "p2", VANILLA, 1)
    const a3 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [DREAM_RIBBON, VANILLA] // 2枚
    s2.players.p1.hand = [THUNDERSTORM]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "6b: サンダーストーム使用")
    const restedCount = [a1, a2, a3].filter((sp) => sp.isRested).length
    assert(restedCount === 2, `6b: 手札2枚なので2体だけ疲労（実際: ${restedCount}）`)
    assert(
        handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null,
        "6b: 手札5枚以下なので相手は手札のマジックを使用できる",
    )
}

// =========================================================================
// 7. BS48-045 神槍の鋼鉄機士レオンティウス（e1: アクセル / e2: アタック時手元アクセル使用 / e3: 合体中Lv2-3耐性）
// =========================================================================
console.log("=== 7. BS48-045 神槍の鋼鉄機士レオンティウス ===")
{
    // 7a: e1 アクセル（自分の機人スピリット1体は相手スピリットからブロックされない＋手元へ）
    const s = game("045-e1-ok")
    const leo = putSpirit(s, "p1", LEONTIUS, 1) // 機人
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const oppUlt = putUltimate(s, "p2", SENECIO, 1)
    s.players.p1.hand = [LEONTIUS]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: leo.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(useHandAccel(s, "p1", 0) === null, "7a: アクセル使用")
    assert(s.players.p1.tegamoto.includes(LEONTIUS), "7a: 使用後手元に置かれる")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppSp.instanceId }) !== null, "7a: 相手スピリットではブロックできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId }) === null, "7a: 相手アルティメットではブロックできる")

    // 7a2: e1 不成立（場に非機人しかない → 相手スピリットでブロックできる）
    const sNo = game("045-e1-nokijin")
    const atkNo = putSpirit(sNo, "p1", VANILLA, 1)
    const oppSpNo = putSpirit(sNo, "p2", VANILLA, 1)
    sNo.players.p1.hand = [LEONTIUS]
    handleAction(sNo, "p1", { type: "nextPhase" })
    handleAction(sNo, "p1", { type: "attack", instanceId: atkNo.instanceId })
    handleAction(sNo, "p2", { type: "pass" })
    assert(useHandAccel(sNo, "p1", 0) === null, "7a2: アクセル使用")
    assert(sNo.players.p1.tegamoto.includes(LEONTIUS), "7a2: 対象不在でも手元へ")
    closeFlash(sNo)
    assert(handleAction(sNo, "p2", { type: "block", instanceId: oppSpNo.instanceId }) === null, "7a2: 非機人はブロックされる")

    // 7b: e2 フラッシュ『このスピリットのアタック時』ターン1回・手元のアクセル1つを使用＋2回目不可＋非アタック中不可
    const s2 = game("045-e2")
    const leo2 = putSpirit(s2, "p1", LEONTIUS, 1)
    const other = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.tegamoto = [ACCEL_WHITE]
    handleAction(s2, "p1", { type: "nextPhase" })
    // 別のスピリットがアタック中は起動不可
    handleAction(s2, "p1", { type: "attack", instanceId: other.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(
        handleAction(s2, "p1", { type: "activateAbility", instanceId: leo2.instanceId, effectId: "BS48-045-e2" }) !== null,
        "7b: レオンティウス自身がアタック中でなければ起動不可",
    )
    closeFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })

    // レオンティウス自身がアタック中に起動→手元アクセル発動＆ターン2回目不可
    handleAction(s2, "p1", { type: "attack", instanceId: leo2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const trashBefore = s2.players.p1.trashCores
    assert(
        handleAction(s2, "p1", { type: "activateAbility", instanceId: leo2.instanceId, effectId: "BS48-045-e2" }) === null,
        "7b: アタック中フラッシュでe2起動成功",
    )
    assert(s2.players.p1.trashCores > trashBefore, "7b: 手元アクセルの効果（ボイド→トラッシュ+1コア）が発揮された")
    assert(s2.players.p1.tegamoto.includes(ACCEL_WHITE), "7b: 手元のアクセルは手元に留まる")
    handleAction(s2, "p2", { type: "pass" })
    assert(
        handleAction(s2, "p1", { type: "activateAbility", instanceId: leo2.instanceId, effectId: "BS48-045-e2" }) !== null,
        "7b: ターンに1回なので2回目は起動不可",
    )

    // 7c: e3 【合体中】Lv2-3 相手のスピリット/アルティメット/ネクサス耐性（マジックは受ける）
    const s3 = game("045-e3-ok")
    const leo3 = putSpirit(s3, "p1", LEONTIUS, 2, true) // Lv2・疲労
    putCombined(s3, "p1", leo3, BRAVE_4)
    endTurn(s3)
    leo3.isRested = true
    // 相手のセネキオ・ホーク（アルティメット）召喚時で疲労スピリットデッキ下戻し → 耐性で残る
    s3.players.p2.hand = [SENECIO]
    assert(handleAction(s3, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "7c: 相手アルティメット召喚")
    assert(s3.players.p1.field.spirits.some((sp) => sp.instanceId === leo3.instanceId), "7c: 合体中Lv2は相手アルティメット効果を受けない")
    // マジック（ニクスバーク）は耐性対象外なのでデッキ下に戻る
    s3.players.p2.hand = [NIX_BARK]
    const p2Atk = putSpirit(s3, "p2", VANILLA, 1)
    handleAction(s3, "p2", { type: "nextPhase" })
    handleAction(s3, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    handleAction(s3, "p1", { type: "pass" })
    assert(handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "7c: 相手マジック使用")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === leo3.instanceId), "7c: マジック耐性はないので戻る")

    // 7d: e3 不成立（Lv1合体 / Lv2非合体）
    const s3Lv1 = game("045-e3-lv1")
    const leoL1 = putSpirit(s3Lv1, "p1", LEONTIUS, 1, true) // Lv1合体
    putCombined(s3Lv1, "p1", leoL1, BRAVE_4)
    endTurn(s3Lv1)
    leoL1.isRested = true
    s3Lv1.players.p2.hand = [SENECIO]
    assert(handleAction(s3Lv1, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "7d: 相手召喚（Lv1合体）")
    assert(!s3Lv1.players.p1.field.spirits.some((sp) => sp.instanceId === leoL1.instanceId), "7d: Lv1合体では耐性なし")

    const s3NB = game("045-e3-nobrv")
    const leoNB = putSpirit(s3NB, "p1", LEONTIUS, 2, true) // Lv2非合体
    endTurn(s3NB)
    leoNB.isRested = true
    s3NB.players.p2.hand = [SENECIO]
    assert(handleAction(s3NB, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "7d: 相手召喚（Lv2非合体）")
    assert(!s3NB.players.p1.field.spirits.some((sp) => sp.instanceId === leoNB.instanceId), "7d: Lv2非合体では耐性なし")
}

// =========================================================================
// 8. BS48-RV010 リゲイン（e1: 回復 または BP+5000＆疲労ブロック可）
// =========================================================================
console.log("=== 8. BS48-RV010 リゲイン ===")
{
    // 8a: モード0（自分のスピリット/アルティメット1体を回復）
    const s = game("rv010-mode0", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const ult = putUltimate(s, "p1", SENECIO, 1, true) // 疲労アルティメット
    s.players.p1.hand = [REGAIN]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "8a: リゲイン使用")
    assert(s.pendingChoice !== null && (s.pendingChoice.options?.length ?? 0) === 2, "8a: 2択が立つ")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    if (s.pendingChoice !== null) {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: ult.instanceId })
    }
    assert(!ult.isRested, "8a: モード0で疲労アルティメットが回復")

    // 8b: モード1（BP+5000＆疲労状態でブロック可能）
    const s2 = game("rv010-mode1", true)
    const def = putSpirit(s2, "p1", VANILLA, 1, true) // BP1000・疲労
    s2.players.p1.hand = [REGAIN]
    endTurn(s2)
    def.isRested = true
    const oppAtk = putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "nextPhase" }) === null, "8b: p2アタックステップ")
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "8b: p2アタック")
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "8b: リゲイン使用")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
    if (s2.pendingChoice !== null) {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: def.instanceId })
    }
    assert(effectiveBp(s2, "p1", def) === 6000, `8b: BP1000→6000（実際: ${effectiveBp(s2, "p1", def)}）`)
    closeFlash(s2)
    assert(handleAction(s2, "p1", { type: "block", instanceId: def.instanceId }) === null, "8b: 疲労状態でブロックできる")
}

// =========================================================================
// 9. BS48-RV006 古の獣王ギルガメシュ（e1: バースト / e2: 召喚時化神破壊 / e3: Lv2-3ブロックコスト）
// =========================================================================
console.log("=== 9. BS48-RV006 古の獣王ギルガメシュ ===")
{
    // 10a: e1 バースト召喚 ＋ e2 召喚時（化神を持つ相手スピリット/アルティメット1体破壊、非化神は残る）
    const s = game("rv006-e1-e2")
    placeBurst(s, "p1", GILGAMESH)
    endTurn(s)
    const oppAtk = putSpirit(s, "p2", VANILLA, 1) // 非化神
    const oppKashin = putSpirit(s, "p2", KASHIN_SPIRIT, 1) // 化神
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "10a: p2アタックステップ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "10a: p2アタック")
    closeFlash(s)
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GILGAMESH), "10a: e1 バースト召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppKashin.instanceId), "10a: e2 化神スピリットを破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppAtk.instanceId), "10a: 非化神は破壊されない")

    // 10b: e2 不成立（相手場に非化神のみ）
    const sNo = game("rv006-e2-nokashin")
    const oppNon = putSpirit(sNo, "p2", VANILLA, 1)
    sNo.players.p1.hand = [GILGAMESH]
    assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "10b: 通常召喚")
    assert(sNo.players.p2.field.spirits.some((sp) => sp.instanceId === oppNon.instanceId), "10b: 化神不在なら破壊しない")

    // 10c: e3 Lv2 覇皇/獣頭アタック時、相手はリザーブ2コアをトラッシュに置かなければブロックできない
    const s3 = game("rv006-e3-deny")
    const gil = putSpirit(s3, "p1", GILGAMESH, 3) // Lv2（覇皇・獣頭）
    const blk = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p2.reserve = 1 // 2個未満 → ブロック不可
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: gil.instanceId })
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "10c: リザーブ1個ではブロック不可")

    // リザーブ2個ならブロックでき、2個がトラッシュへ移動
    s3.players.p2.reserve = 2
    const trashBefore = s3.players.p2.trashCores
    assert(handleAction(s3, "p2", { type: "block", instanceId: blk.instanceId }) === null, "10c: リザーブ2個でブロック成功")
    assert(s3.players.p2.reserve === 0 && s3.players.p2.trashCores === trashBefore + 2, "10c: リザーブ2コアがトラッシュへ移動")

    // 10d: e3 不成立（Lv1 / 非覇皇・非獣頭アタック）
    const s3Lv1 = game("rv006-e3-lv1")
    const gil1 = putSpirit(s3Lv1, "p1", GILGAMESH, 1) // Lv1
    const blk1 = putSpirit(s3Lv1, "p2", VANILLA, 1)
    s3Lv1.players.p2.reserve = 0
    handleAction(s3Lv1, "p1", { type: "nextPhase" })
    handleAction(s3Lv1, "p1", { type: "attack", instanceId: gil1.instanceId })
    closeFlash(s3Lv1)
    assert(handleAction(s3Lv1, "p2", { type: "block", instanceId: blk1.instanceId }) === null, "10d: Lv1ではリザーブ0でもブロック可")

    const s3Other = game("rv006-e3-other")
    putSpirit(s3Other, "p1", GILGAMESH, 3) // Lv2
    const nonBeast = putSpirit(s3Other, "p1", VANILLA, 1) // 地竜
    const blk2 = putSpirit(s3Other, "p2", VANILLA, 1)
    s3Other.players.p2.reserve = 0
    handleAction(s3Other, "p1", { type: "nextPhase" })
    handleAction(s3Other, "p1", { type: "attack", instanceId: nonBeast.instanceId })
    closeFlash(s3Other)
    assert(handleAction(s3Other, "p2", { type: "block", instanceId: blk2.instanceId }) === null, "10d: 非覇皇・非獣頭アタックではブロックコストなし")
}

// =========================================================================
// 10. BS48-X06 神海賊皇子トリトーン（e1: 召喚時2枚除外 / e2: 効果破壊耐性 / e3: Lv2-3神海アタック時2枚除外＋シンボル0・重複不可）
// =========================================================================
console.log("=== 10. BS48-X06 神海賊皇子トリトーン ===")
{
    // 10a: e1 召喚時（任意で相手デッキ上2枚除外）＋ 任意辞退
    const s = game("x06-e1-ok")
    s.players.p1.hand = [TRITON]
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "10a: 召喚")
    assert(s.players.p2.deck.length === deckBefore - 2 && s.players.p2.excludedCards.length === 2, "10a: 相手デッキ上2枚を除外")

    const sDec = game("x06-e1-decline", true)
    sDec.players.p1.hand = [TRITON]
    const deckDec = sDec.players.p2.deck.length
    assert(handleAction(sDec, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "10a2: 召喚（interactive）")
    assert(sDec.pendingChoice !== null, "10a2: 除外任意確認が立つ")
    handleAction(sDec, "p1", { type: "resolveChoice" }) // 辞退
    assert(sDec.players.p2.deck.length === deckDec && sDec.players.p2.excludedCards.length === 0, "10a2: 辞退で除外されない")

    // 10b: e2 相手の効果で破壊されない（バトル破壊は受ける）
    const s2 = game("x06-e2")
    const tri = putSpirit(s2, "p1", TRITON, 1) // BP3000
    s2.players.p2.hand = [FLAME_DANCE] // BP4000以下破壊
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: tri.instanceId })
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "10b: フレイムダンス")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === tri.instanceId), "10b: 相手の効果で破壊されない")
    const bigOpp = putSpirit(s2, "p2", GILGAMESH, 1) // BP6000
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: bigOpp.instanceId }) === null, "10b: ブロック")
    closeFlash(s2)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === tri.instanceId), "10b: バトル破壊は受ける")

    // 10c: e3 Lv2 神海スピリット（バンドウスLv1）アタック時、相手デッキ上2枚除外＋アタック中スピリットのシンボル0
    const s3 = game("x06-e3-ok")
    putSpirit(s3, "p1", TRITON, 2) // Lv2
    const shinkai1 = putSpirit(s3, "p1", SHINKAI_LV1, 1) // 神海・Lv1（アタック時効果なし）
    const life3 = s3.players.p2.life
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: shinkai1.instanceId })
    assert(s3.players.p2.excludedCards.length === 2, `10c: 神海アタック時2枚除外（実際: ${s3.players.p2.excludedCards.length}）`)
    closeFlash(s3)
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.players.p2.life === life3, `10c: アタック中神海スピリットのシンボル0でライフ減少なし（${life3}→${s3.players.p2.life}）`)

    // 10d: e3 重複しない（トリトーンLv2が2体いても2枚のみ除外）
    const sDup = game("x06-e3-unique")
    putSpirit(sDup, "p1", TRITON, 2)
    putSpirit(sDup, "p1", TRITON, 2)
    const shinkaiDup = putSpirit(sDup, "p1", SHINKAI_LV1, 1)
    handleAction(sDup, "p1", { type: "nextPhase" })
    handleAction(sDup, "p1", { type: "attack", instanceId: shinkaiDup.instanceId })
    assert(sDup.players.p2.excludedCards.length === 2, `10d: 同名2体でも重複せず2枚のみ除外（実際: ${sDup.players.p2.excludedCards.length}）`)

    // 10e: e3 不成立（Lv1 / 非神海スピリットアタック）
    const sLv1 = game("x06-e3-lv1")
    putSpirit(sLv1, "p1", TRITON, 1) // Lv1
    const shinkaiLv1 = putSpirit(sLv1, "p1", SHINKAI_LV1, 1)
    const lifeL1 = sLv1.players.p2.life
    handleAction(sLv1, "p1", { type: "nextPhase" })
    handleAction(sLv1, "p1", { type: "attack", instanceId: shinkaiLv1.instanceId })
    assert(sLv1.players.p2.excludedCards.length === 0, "10e: Lv1では除外されない")
    closeFlash(sLv1)
    handleAction(sLv1, "p2", { type: "takeLife" })
    assert(sLv1.players.p2.life === lifeL1 - 1, "10e: Lv1ではシンボルそのままライフ-1")

    const sNon = game("x06-e3-nonshinkai")
    putSpirit(sNon, "p1", TRITON, 2) // Lv2
    const nonS = putSpirit(sNon, "p1", VANILLA, 1)
    const lifeNon = sNon.players.p2.life
    handleAction(sNon, "p1", { type: "nextPhase" })
    handleAction(sNon, "p1", { type: "attack", instanceId: nonS.instanceId })
    assert(sNon.players.p2.excludedCards.length === 0, "10e: 非神海アタックでは除外されない")
    closeFlash(sNon)
    handleAction(sNon, "p2", { type: "takeLife" })
    assert(sNon.players.p2.life === lifeNon - 1, "10e: 非神海アタックではシンボルそのままライフ-1")
}

console.log("すべてのチェックに合格しました 🎉（part2123）")
