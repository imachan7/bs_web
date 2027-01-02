// smoke パート2470（BS55 u15：BS55-069 / 070 / 073 / 074 / 076 / 077 / 078 / RV004 / TCP01 / TCP02 / TCP03）
// 設計: docs/design/TENSEI_PLAN_BS55B.md, TENSEI_PLAN_BS55C.md, BS55_QA.md
import {
    act,
    assert,
    createGame,
    destroySpirit,
    effectiveBp,
    endTurn,
    getCard,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState } from "./helpers"
import type { GameAction } from "../../server/src/type"
import { usableGrandwalkerSkills } from "../../server/src/logic/grandwalker/skill"
import { canPayResolve } from "../../server/src/logic/actions/pay"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { cardNameIs } from "../../shared/rules/targetFilter"
import { instanceSymbolCount } from "../../shared/rules/symbols"

// 対象カード（BS55 u15 全11枚・14エントリ）
const C069 = "BS55-069" // ドラグーンダイブ
const C070 = "BS55-070" // 反魂ノ黄泉路
const C073 = "BS55-073" // オーバードーズ
const C074 = "BS55-074" // ブリザードテンペスト
const C076 = "BS55-076" // トランプスパーク
const C077 = "BS55-077" // ミステリートラップ
const C078 = "BS55-078" // タキオンストリーム
const RV004 = "BS55-RV004" // 天魔王ゴッド・ゼクス -伍ノ型-
const TCP01 = "BS55-TCP01" // ゼウス・パスト
const TCP01_B = "BS55-TCP01_B" // ゼウス・フューチャー
const TCP02 = "BS55-TCP02" // アルテミス・パスト
const TCP02_B = "BS55-TCP02_B" // アルテミス・フューチャー
const TCP03 = "BS55-TCP03" // ヘファイストス・パスト
const TCP03_B = "BS55-TCP03_B" // ヘファイストス・フューチャー

// 補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RYUKISHI = "BS55-010" // 竜騎士ライディーク（紫・スピリット・コスト2）
const IZANAGI = "BS55-X09" // 創界神イザナギ＆イザナミ（緑/紫・創界神ネクサス）
const YOMI_LOW = "BS55-014" // 黄泉ノ獣ライウンガメ（紫・コスト3）
const SHINSAN_8 = "BS55-039" // 神産ノ山神オオヤマツミ（緑・コスト8）
const HYOHIME = "BS54-039" // 氷騎士グラフィーラ（白・系統：氷姫・コスト7）
const WBS_SPIRIT = "BS53-X07" // WBSエース 吉祥女神ローカマーター（青・WBS・コスト6）
const WBS_4 = "BS54-054" // WBS青のカリスマ アニク（青・WBS・コスト4）
const LAKSHMI = "BS53-X09" // 創界神ラクシュミー（青・創界神ネクサス）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・コスト5）
const ULT = "BS46-XX01" // アルティメット・リバース・ドラゴン（アルティメット）
const GRAN_RORO = "BS44-CP01" // 世界幼竜グラン・ロロ・ドラゴン（BS44-CP01）
const GW_ZEUS = "BS46-X09" // 創界神ゼウス
const ALEX_BURST = "BS43-071" // 選ばれし探索者アレックス（耐性持ちスピリットバースト）
const MAGIC_BURST = "SD06-016" // 絶甲氷盾（ライフ減少後マジックバースト）
const DESTROY_TRIG = "BS54-005" // ランスアノール（破壊時効果持ちスピリット・コスト4）
const BIG_SPIRIT = "BS55-009" // ドラグノ巨竜兵（コスト9・高BP）
const RED_SPIRIT = "BS55-003" // サンダー・Z・ハスキー（赤・皇獣）
const WHITE_SPIRIT = "BS54-037" // 恐竜機プテラソニック（白・機獣）
const BLUE_SPIRIT = "BS54-058" // クロム・ゴレム（青・起幻/造兵・表面スピリット）
const PURPLE_SPIRIT = "BS55-016" // 黄泉ノ兵士ヨモツイクサ（紫・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C069).name === "ドラグーンダイブ" && getCard(C069).type === "magic", "C069はドラグーンダイブ")
    assert(getCard(C070).name === "反魂ノ黄泉路" && getCard(C070).type === "magic", "C070は反魂ノ黄泉路")
    assert(getCard(C073).name === "オーバードーズ" && getCard(C073).type === "magic", "C073はオーバードーズ")
    assert(getCard(C074).name === "ブリザードテンペスト" && getCard(C074).type === "magic", "C074はブリザードテンペスト")
    assert(getCard(C076).name === "トランプスパーク" && getCard(C076).type === "magic", "C076はトランプスパーク")
    assert(getCard(C077).name === "ミステリートラップ" && getCard(C077).type === "magic", "C077はミステリートラップ")
    assert(getCard(C078).name === "タキオンストリーム" && getCard(C078).type === "magic", "C078はタキオンストリーム")
    assert(getCard(RV004).name === "天魔王ゴッド・ゼクス -伍ノ型-" && getCard(RV004).type === "spirit", "RV004は天魔王ゴッド・ゼクス -伍ノ型-")
    assert(getCard(TCP01).name === "ゼウス・パスト" && getCard(TCP01_B).name === "ゼウス・フューチャー", "TCP01両面")
    assert(getCard(TCP02).name === "アルテミス・パスト" && getCard(TCP02_B).name === "アルテミス・フューチャー", "TCP02両面")
    assert(getCard(TCP03).name === "ヘファイストス・パスト" && getCard(TCP03_B).name === "ヘファイストス・フューチャー", "TCP03両面")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(RYUKISHI).name === "竜騎士ライディーク", "RYUKISHI確認")
    assert(getCard(IZANAGI).name === "創界神イザナギ＆イザナミ", "IZANAGI確認")
    assert(getCard(YOMI_LOW).name === "黄泉ノ獣ライウンガメ" && getCard(YOMI_LOW).cost === 3, "YOMI_LOW確認")
    assert(getCard(SHINSAN_8).name === "神産ノ山神オオヤマツミ" && getCard(SHINSAN_8).cost === 8, "SHINSAN_8確認")
    assert(getCard(HYOHIME).name === "氷騎士グラフィーラ" && getCard(HYOHIME).family.includes("氷姫"), "HYOHIME確認")
    assert(getCard(WBS_SPIRIT).name.includes("WBS") && getCard(WBS_4).name.includes("WBS"), "WBS確認")
    assert(getCard(LAKSHMI).name === "創界神ラクシュミー", "LAKSHMI確認")
    assert(getCard(BRAVE).type === "brave" && getCard(BRAVE).cost === 5, "BRAVE確認")
    assert(getCard(ULT).type === "ultimate", "ULT確認")
    assert(getCard(GRAN_RORO).name === "世界幼竜グラン・ロロ・ドラゴン", "GRAN_RORO確認")
    assert(getCard(ALEX_BURST).name === "選ばれし探索者アレックス", "ALEX_BURST確認")
    assert(getCard(MAGIC_BURST).name === "絶甲氷盾" && getCard(MAGIC_BURST).type === "magic", "MAGIC_BURST確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function doAct(s: GameState, pid: "p1" | "p2", action: GameAction, label: string): void {
    const err = act(s, pid, action)
    assert(err === null, `${label} 失敗: ${err ?? ""}`)
}

function useFlashMagic(s: GameState, pid: "p1" | "p2", cardId: string): void {
    s.players[pid].hand.push(cardId)
    const idx = s.players[pid].hand.length - 1
    doAct(s, pid, { type: "castMagic", handIndex: idx, timing: "flash" }, `castMagic(${cardId})`)
}

function drainAccept(s: GameState, maxSteps = 12): string[] {
    const prompts: string[] = []
    let guard = 0
    while (s.pendingChoice && guard++ < maxSteps) {
        const c = s.pendingChoice
        prompts.push(c.prompt)
        if (c.kind === "option" && c.options && c.options.length > 0) {
            const opt = c.options[0]!
            doAct(s, c.pid, { type: "resolveChoice", option: opt }, `resolveChoice(option:${opt})`)
        } else if (c.kind === "target" && c.candidates.length > 0) {
            const id = c.candidates[0]!
            doAct(s, c.pid, { type: "resolveChoice", instanceId: id }, `resolveChoice(target:${id})`)
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            const ci = c.cardIndices[0]!
            doAct(s, c.pid, { type: "resolveChoice", cardIndex: ci }, `resolveChoice(card:${ci})`)
        } else {
            break
        }
    }
    return prompts
}

function addCoreProtection(s: GameState, pid: "p1" | "p2", inst: { instanceId: string }): void {
    resolveAction(s, pid, inst as never, {
        type: "timedEffect",
        duration: "turn",
        side: "own",
        target: "self",
        content: [{ type: "coresProtected", by: "any" }],
    })
}

// ============================================================
// 1. BS55-069 ドラグーンダイブ
// ============================================================
console.log("=== 1. BS55-069 ドラグーンダイブ ===")
{
    const s = game("069-e1")
    assert(cardHasFamily(s, "p1", getCard(C069), "起幻"), "BS55-069はフィールド外でも系統：起幻を持つ")

    // e2: 疲労BP10000以下破壊 + 竜騎士ありなら追加で疲労1体破壊（BP不問）
    const s1 = game("069-ryukishi")
    putOnField(s1, "p1", RYUKISHI, 1)
    const eLow = putOnField(s1, "p2", VANILLA, 1)
    eLow.isRested = true
    const eHigh = putOnField(s1, "p2", BIG_SPIRIT, 3) // BP10000超
    eHigh.isRested = true
    const eFresh = putOnField(s1, "p2", VANILLA, 1) // 回復状態は対象外
    eFresh.isRested = false
    useFlashMagic(s1, "p1", C069)
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]?.instanceId === eFresh.instanceId, "竜騎士あり：疲労BP10000以下と疲労BP不問の2体が破壊され、回復状態は残る")

    // e2: 竜騎士なしなら1体目（疲労BP10000以下）だけ破壊し、2体目（疲労高BP）は残る
    const s2 = game("069-no-ryukishi")
    const eLow2 = putOnField(s2, "p2", VANILLA, 1)
    eLow2.isRested = true
    const eHigh2 = putOnField(s2, "p2", BIG_SPIRIT, 3)
    eHigh2.isRested = true
    useFlashMagic(s2, "p1", C069)
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]?.instanceId === eHigh2.instanceId, "竜騎士なし：疲労BP10000以下のみ破壊され、高BPは残る")
}

// ============================================================
// 2. BS55-070 反魂ノ黄泉路
// ============================================================
console.log("=== 2. BS55-070 反魂ノ黄泉路 ===")
{
    // e1: 自分の創界神イザナギ＆イザナミの《神託》でトラッシュに置かれたとき手札に加えられる
    const s1 = game("070-e1", true)
    s1.players.p1.deck = [C070, VANILLA, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    s1.players.p1.hand.push(IZANAGI)
    const idx = s1.players.p1.hand.length - 1
    doAct(s1, "p1", { type: "setNexus", handIndex: idx }, "イザナギ＆イザナミ配置")
    const prompts = drainAccept(s1)
    assert(prompts.length >= 2, "神託確認と反魂ノ黄泉路の手札回収確認が出た")
    assert(s1.players.p1.hand.includes(C070), "承認するとBS55-070が手札に加わる")

    // e2: コア5個払わない場合＝コスト4以下の黄泉/神産のみ召喚可
    const s2 = game("070-e2-base")
    s2.players.p1.trashCards = [YOMI_LOW]
    useFlashMagic(s2, "p1", C070)
    assert(s2.players.p1.field.spirits.some(sp => sp.cardId === YOMI_LOW), "通常使用でトラッシュのコスト4以下『黄泉』を無償召喚")

    // e2: イザナギ＆イザナミ2枚から合計5個（spread: 3+2）ボイドに置くことでコスト8以下の神産を召喚
    const s3 = game("070-e2-pay", true)
    const gw1 = putOnField(s3, "p1", IZANAGI, 3)
    const gw2 = putOnField(s3, "p1", IZANAGI, 2)
    s3.players.p1.trashCards = [SHINSAN_8]
    useFlashMagic(s3, "p1", C070)
    assert(s3.pendingChoice !== null, "コア5個を払う選択が出る")
    // 召喚後の神託確認は「置かない」を選んで、コア5個がボイドに置かれたことを純粋に確認する
    let guard3 = 0
    while (s3.pendingChoice && guard3++ < 15) {
        const c = s3.pendingChoice
        if (c.kind === "option" && c.options && c.options.length > 0) {
            const opt = c.prompt.includes("神託")
                ? (c.options.find(o => o.includes("置かない")) ?? c.options[c.options.length - 1]!)
                : c.options[0]!
            doAct(s3, c.pid, { type: "resolveChoice", option: opt }, `resolveChoice(option:${opt})`)
        } else if (c.kind === "target" && c.candidates.length > 0) {
            doAct(s3, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }, "resolveChoice(target)")
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            doAct(s3, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }, "resolveChoice(card)")
        } else {
            break
        }
    }
    // 5個ボイドに置いて0個になったあと、SHINSAN_8召喚時の《神託》で各1個置かれるため1+1=2個になる
    assert(gw1.cores === 1 && gw2.cores === 1, `2枚のイザナギ＆イザナミから合計5個ボイドに置かれ召喚時神託で各+1 (gw1=${gw1.cores}, gw2=${gw2.cores})`)
    assert(s3.players.p1.field.spirits.some(sp => sp.cardId === SHINSAN_8), "コスト8の『神産』をトラッシュから無償召喚できた")

    // e2: コアが4個しかないときはコスト8を召喚できない（払えない）
    const s4 = game("070-e2-short")
    const gwShort = putOnField(s4, "p1", IZANAGI, 4)
    s4.players.p1.trashCards = [SHINSAN_8]
    useFlashMagic(s4, "p1", C070)
    assert(gwShort.cores === 4, "コア4個では5個払えず減らない")
    assert(!s4.players.p1.field.spirits.some(sp => sp.cardId === SHINSAN_8), "コスト8は召喚できない")
}

// ============================================================
// 3. BS55-073 オーバードーズ
// ============================================================
console.log("=== 3. BS55-073 オーバードーズ ===")
{
    const s = game("073-e1")
    assert(cardHasFamily(s, "p1", getCard(C073), "起幻"), "BS55-073はフィールド外でも系統：起幻を持つ")

    // 自分ターン（メインステップ）：BP+3000のみ、疲労スピリットは回復しない
    const s1 = game("073-own-turn")
    const sp1 = putOnField(s1, "p1", VANILLA, 1)
    sp1.isRested = true
    const bpBefore = effectiveBp(s1, "p1", sp1)
    useFlashMagic(s1, "p1", C073)
    assert(effectiveBp(s1, "p1", sp1) === bpBefore + 3000, "自分ターンでもBP+3000される")
    assert(sp1.isRested === true, "相手のアタックステップではないので回復しない")

    // 相手のアタックステップ：BP+3000＋自分のスピリットすべて回復
    const s2 = game("073-opp-atk")
    const p1Sp = putOnField(s2, "p1", VANILLA, 1)
    p1Sp.isRested = true
    const p2Atk = putOnField(s2, "p2", VANILLA, 1)
    endTurn(s2) // p2 のターンへ
    s2.phase = "attack"
    act(s2, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    const bpBefore2 = effectiveBp(s2, "p1", p1Sp)
    useFlashMagic(s2, "p1", C073)
    assert(effectiveBp(s2, "p1", p1Sp) === bpBefore2 + 3000, "相手アタックステップでBP+3000される")
    assert(!p1Sp.isRested, "相手アタックステップなので自分のスピリットすべてが回復する")
}

// ============================================================
// 4. BS55-074 ブリザードテンペスト（Q25738・Q25739）
// ============================================================
console.log("=== 4. BS55-074 ブリザードテンペスト（Q25738・Q25739） ===")
{
    const s0 = game("074-e1")
    assert(cardHasFamily(s0, "p1", getCard(C074), "起幻") && cardHasFamily(s0, "p1", getCard(C074), "氷姫"), "BS55-074は系統：起幻・氷姫を持つ")

    // 基本：デッキの下へ戻す。トラッシュ氷姫3枚以下ではライフ保護が付かない（2点受けてライフ3になる）
    const s1 = game("074-under4")
    s1.players.p1.trashCards = [HYOHIME, HYOHIME, HYOHIME]
    const oppSp = putOnField(s1, "p2", VANILLA, 1)
    const a1u = putOnField(s1, "p2", VANILLA, 1)
    const a2u = putOnField(s1, "p2", VANILLA, 1)
    endTurn(s1)
    s1.phase = "attack"
    act(s1, "p2", { type: "attack", instanceId: a1u.instanceId })
    useFlashMagic(s1, "p1", C074)
    assert(s1.players.p2.deck[s1.players.p2.deck.length - 1] === VANILLA, "相手スピリット1体をデッキの下に戻す")
    act(s1, "p2", { type: "pass" })
    act(s1, "p1", { type: "pass" })
    act(s1, "p1", { type: "takeLife" })
    act(s1, "p2", { type: "attack", instanceId: a2u.instanceId })
    act(s1, "p1", { type: "pass" })
    act(s1, "p2", { type: "pass" })
    act(s1, "p1", { type: "takeLife" })
    assert(s1.players.p1.life === 3, "トラッシュ氷姫3枚以下ではライフ保護が付かず2点減る")
    void oppSp

    // Q25738 & Q25739: トラッシュ氷姫4枚以上で発揮。
    // すでにこのターン1点減っていても発揮後からさらに1点減り、2点目は防ぐ（Q25738）。
    // 解決後にトラッシュ氷姫が3枚以下に減ってもライフ保護は持続する（Q25739）。
    const s2 = game("074-q25738-q25739")
    s2.players.p1.trashCards = [HYOHIME, HYOHIME, HYOHIME, HYOHIME]
    const a1 = putOnField(s2, "p2", VANILLA, 1)
    const a2 = putOnField(s2, "p2", VANILLA, 1)
    const a3 = putOnField(s2, "p2", VANILLA, 1)
    putOnField(s2, "p2", VANILLA, 1) // デッキ下戻し対象用
    endTurn(s2) // p2 のターンへ
    s2.phase = "attack"
    // 1回目アタックで発揮前にライフ1減る（5 -> 4）
    act(s2, "p2", { type: "attack", instanceId: a1.instanceId })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.life === 4, "発揮前に1点減ってライフ4")

    // 2回目アタックのフラッシュでブリザードテンペスト発揮
    act(s2, "p2", { type: "attack", instanceId: a2.instanceId })
    useFlashMagic(s2, "p1", C074)
    // Q25739: 解決後にトラッシュの氷姫を3枚以下にする
    s2.players.p1.trashCards = [HYOHIME, HYOHIME]
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.life === 3, "Q25738: 発揮前に1減っていても、発揮後にさらに1減る（4 → 3）")

    // 3回目アタック：すでに発揮後1減っているので、もう減らない（Q25739: トラッシュ氷姫が減っていても持続）
    act(s2, "p2", { type: "attack", instanceId: a3.instanceId })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.life === 3, "Q25738・Q25739: 発揮後2点目は防がれてライフ3のまま（トラッシュ氷姫2枚でも持続）")
}

// ============================================================
// 5. BS55-076 トランプスパーク（Q25744）
// ============================================================
console.log("=== 5. BS55-076 トランプスパーク（Q25744） ===")
{
    const s0 = game("076-e1")
    assert(cardHasFamily(s0, "p1", getCard(C076), "起幻") && cardHasFamily(s0, "p1", getCard(C076), "魔弾"), "BS55-076は系統：起幻・魔弾を持つ")

    // Q25744: ライフ4で使用 → BP-10000は1回だけだが、効果発揮後のBP0破壊は発揮する
    const s1 = game("076-q25744")
    s1.players.p1.life = 4
    putOnField(s1, "p2", VANILLA, 1) // BP1000 → BP0で破壊される
    useFlashMagic(s1, "p1", C076)
    assert(s1.players.p2.field.spirits.length === 0, "Q25744: ライフ4でもBP-10000後のBP0破壊は発揮する")

    // ライフ5以上で使用 → BP-10000を2回（同じ対象へ重ねてBP-20000で高BPも破壊可能）
    const s2 = game("076-life5")
    s2.players.p1.life = 5
    putOnField(s2, "p2", BIG_SPIRIT, 3) // BP15000 → 2回当てればBP0で破壊
    useFlashMagic(s2, "p1", C076)
    assert(s2.players.p2.field.spirits.length === 0, "ライフ5以上ならBP-10000が2回発揮しBP15000もBP0破壊される")

    // e2: 相手によって自分のライフが減ったとき、手札からコストを支払わずに使用できる
    const s3 = game("076-free-on-life", true)
    s3.players.p1.reserve = 0
    s3.players.p1.hand = [C076]
    const atk = putOnField(s3, "p2", VANILLA, 1)
    endTurn(s3) // p2 のターンへ
    s3.phase = "attack"
    act(s3, "p2", { type: "attack", instanceId: atk.instanceId })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "takeLife" })
    assert(s3.pendingChoice !== null, "相手によるライフ減少後にBS55-076の無償使用確認が出る")
    drainAccept(s3)
    assert(s3.players.p1.trashCards.includes(C076), "コア0でもライフ減少時に無償使用された")
    assert(s3.players.p2.field.spirits.length === 0, "無償使用で相手アタッカーをBP0破壊した")
}

// ============================================================
// 6. BS55-077 ミステリートラップ（Q25745）
// ============================================================
console.log("=== 6. BS55-077 ミステリートラップ（Q25745） ===")
{
    // e1: 自分の「WBS」スピリットの効果で破棄されるとき、トラッシュのかわりに手元に置ける
    const s1 = game("077-e1-wbs", true)
    const wbs = putOnField(s1, "p1", WBS_SPIRIT, 1)
    s1.players.p1.hand = [C077]
    resolveAction(s1, "p1", wbs, { type: "discard", side: "own", from: "hand", count: 1 })
    drainAccept(s1)
    assert(s1.players.p1.tegamoto.includes(C077), "WBSスピリットの効果で破棄されるBS55-077を手元に置けた")

    // e1: 関係ないスピリットの効果で破棄されるときは手元に置けない
    const s1b = game("077-e1-other")
    const other = putOnField(s1b, "p1", VANILLA, 1)
    s1b.players.p1.hand = [C077]
    resolveAction(s1b, "p1", other, { type: "discard", side: "own", from: "hand", count: 1 })
    assert(s1b.players.p1.tegamoto.length === 0 && s1b.players.p1.trashCards.includes(C077), "WBSでもラクシュミーでもない効果の破棄ではトラッシュへ行く")

    // e2 mode1: コスト3以下の相手スピリット2体を破壊（トラッシュWBS2枚以下）
    const s2 = game("077-mode1")
    s2.players.p1.trashCards = [WBS_4, WBS_4]
    putOnField(s2, "p2", VANILLA, 1)
    putOnField(s2, "p2", VANILLA, 1)
    const c4 = putOnField(s2, "p2", PURPLE_SPIRIT, 1) // コスト4は対象外
    useFlashMagic(s2, "p1", C077)
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]?.instanceId === c4.instanceId, "モード1：コスト3以下2体を破壊しコスト4は残る")

    // e2 mode2 & Q25745: トラッシュにWBS3枚以上 → モード2選択 → コスト4以上の相手スピリット/アルティメットはアタック不可
    // 解決後にトラッシュWBSが2枚以下になっても持続し、後から出た個体もアタック不可
    const s3 = game("077-mode2-q25745", true)
    s3.players.p1.trashCards = [WBS_4, WBS_4, WBS_4]
    const oppAtk = putOnField(s3, "p2", VANILLA, 1)
    const oppCost4 = putOnField(s3, "p2", PURPLE_SPIRIT, 1) // コスト4
    endTurn(s3) // p2 のターンへ
    s3.phase = "attack"
    act(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    useFlashMagic(s3, "p1", C077)
    assert(s3.pendingChoice?.kind === "option" && (s3.pendingChoice.options?.length ?? 0) >= 2, "トラッシュWBS3枚以上ならモード選択が出る")
    const opt2 = s3.pendingChoice!.options![1]!
    doAct(s3, "p1", { type: "resolveChoice", option: opt2 }, "モード2選択")
    // Q25745: 解決後にトラッシュWBSを2枚以下にする
    s3.players.p1.trashCards = [WBS_4]
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p1", { type: "takeLife" })
    // コスト4のスピリットでアタック試行 → 拒否される
    const err4 = act(s3, "p2", { type: "attack", instanceId: oppCost4.instanceId })
    assert(err4 !== null, "Q25745: 解決後にトラッシュWBSが2枚以下になってもコスト4以上はアタックできない")
    // 後から場に出たコスト4以上もアタック不可
    const laterCost4 = putOnField(s3, "p2", PURPLE_SPIRIT, 1)
    const errLater = act(s3, "p2", { type: "attack", instanceId: laterCost4.instanceId })
    assert(errLater !== null, "後から出たコスト4以上にもアタック不可が適用される")
    // コスト3以下はアタックできる
    const oppCost1 = putOnField(s3, "p2", VANILLA, 1)
    const err1 = act(s3, "p2", { type: "attack", instanceId: oppCost1.instanceId })
    assert(err1 === null, "コスト3以下は通常どおりアタックできる")
}

// ============================================================
// 7. BS55-078 タキオンストリーム
// ============================================================
console.log("=== 7. BS55-078 タキオンストリーム ===")
{
    // e2: ブレイヴのコストを無視してコスト6以下破壊＋破壊した対象の効果を発揮させない
    const s1 = game("078-e2")
    const sp = putOnField(s1, "p2", DESTROY_TRIG, 1) // 破壊時効果持ち・コスト4
    const br = putOnField(s1, "p2", BRAVE, 1) // コスト5 → 合体で合計コスト9
    endTurn(s1) // p2 のメインステップで合体
    doAct(s1, "p2", { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: sp.instanceId }, "ブレイヴ合体")
    endTurn(s1) // p1 のターンへ戻す
    const handBefore = s1.players.p2.hand.length
    useFlashMagic(s1, "p1", C078)
    assert(!s1.players.p2.field.spirits.some(x => x.instanceId === sp.instanceId), "合体で合計コスト9でも本体コスト6以下なので破壊できる")
    assert(s1.players.p2.hand.length === handBefore, "破壊した対象の効果は発揮されない")

    // 本体コスト7以上は破壊できない
    const s2 = game("078-cost7")
    putOnField(s2, "p2", BIG_SPIRIT, 1) // コスト9
    s2.players.p1.hand.push(C078)
    const err078 = act(s2, "p1", { type: "castMagic", handIndex: s2.players.p1.hand.length - 1, timing: "flash" })
    assert(err078 !== null && s2.players.p2.field.spirits.length === 1, "本体コスト7以上は破壊できない")

    // e1: 相手によるライフ減少時に手札から無償使用できる
    const s3 = game("078-free-on-life", true)
    s3.players.p1.reserve = 0
    s3.players.p1.hand = [C078]
    const atk = putOnField(s3, "p2", VANILLA, 1)
    endTurn(s3)
    s3.phase = "attack"
    act(s3, "p2", { type: "attack", instanceId: atk.instanceId })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "takeLife" })
    assert(s3.pendingChoice !== null, "相手によるライフ減少後にBS55-078の無償使用確認が出る")
    drainAccept(s3)
    assert(s3.players.p1.trashCards.includes(C078) && s3.players.p2.field.spirits.length === 0, "BS55-078が無償使用され相手を破壊した")
}

// ============================================================
// 8. BS55-RV004 天魔王ゴッド・ゼクス -伍ノ型-（Q8704〜Q8707）
// ============================================================
console.log("=== 8. BS55-RV004 天魔王ゴッド・ゼクス -伍ノ型-（Q8704〜Q8707） ===")
{
    // Q8706: 自身は白/緑/黄/青の4色扱いだがシンボルは1つ（1色分しか数えない）
    const s1 = game("rv004-q8706")
    putOnField(s1, "p1", RV004, 1)
    const oppSrc = putOnField(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p2", oppSrc, { type: "destroy", count: 1 })
    assert(s1.players.p1.field.spirits.length === 0, "Q8706: 伍ノ型1体だけではシンボル5色に届かず相手効果を受ける")

    // Q8705: 4色＋アルティメット（究極シンボル）でも5色にはならない
    const s2 = game("rv004-q8705")
    putOnField(s2, "p1", RV004, 1) // 白/緑/黄/青のどれか1色
    putOnField(s2, "p1", RED_SPIRIT, 1) // 赤
    putOnField(s2, "p1", PURPLE_SPIRIT, 1) // 紫
    putOnField(s2, "p1", BLUE_SPIRIT, 1) // 青
    putOnField(s2, "p1", ULT, 1) // 究極シンボル（数えない）
    const oppSrc2 = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1, filter: { nameContains: "ゴッド・ゼクス" } })
    assert(!s2.players.p1.field.spirits.some(sp => sp.cardId === RV004), "Q8705: 究極シンボルは色として数えず5色未満のため耐性なし")

    // Q8704: 5色揃うと相手の効果を受けない
    const s3 = game("rv004-5colors")
    const zex5 = putOnField(s3, "p1", RV004, 1)
    putOnField(s3, "p1", RED_SPIRIT, 1) // 赤
    putOnField(s3, "p1", PURPLE_SPIRIT, 1) // 紫
    putOnField(s3, "p1", BLUE_SPIRIT, 1) // 青
    putOnField(s3, "p1", WHITE_SPIRIT, 1) // 白 → 伍ノ型が緑/黄になって5色成立
    const oppSrc3 = putOnField(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", oppSrc3, { type: "destroy", count: 1, filter: { nameContains: "ゴッド・ゼクス" } })
    assert(s3.players.p1.field.spirits.some(sp => sp.instanceId === zex5.instanceId), "Q8704: シンボル5色で相手の効果を受けない")

    // Q8707: 相手効果で破壊されるとき疲労状態でフィールドに残れる
    const s4 = game("rv004-q8707", true)
    const zexLeave = putOnField(s4, "p1", RV004, 1)
    putOnField(s4, "p1", RED_SPIRIT, 1)
    putOnField(s4, "p1", PURPLE_SPIRIT, 1)
    putOnField(s4, "p1", BLUE_SPIRIT, 1)
    putOnField(s4, "p1", WHITE_SPIRIT, 1)
    destroySpirit(s4, "p1", zexLeave.instanceId, "destroy", { sourcePid: "p2" })
    drainAccept(s4)
    assert(s4.players.p1.field.spirits.some(sp => sp.instanceId === zexLeave.instanceId && sp.isRested === true), "Q8707: 相手効果で破壊されても疲労状態でフィールドに残れる")

    // Q8707 消滅：コア0で消滅するとLv1維持コアが無いため残れない
    const s5 = game("rv004-q8707-vanish")
    const zexVanish = putOnField(s5, "p1", RV004, 1)
    putOnField(s5, "p1", RED_SPIRIT, 1)
    putOnField(s5, "p1", PURPLE_SPIRIT, 1)
    putOnField(s5, "p1", BLUE_SPIRIT, 1)
    putOnField(s5, "p1", WHITE_SPIRIT, 1)
    const oppSrc5 = putOnField(s5, "p2", VANILLA, 1)
    resolveAction(s5, "p2", oppSrc5, { type: "removeCores", from: ["field"], count: 1, to: "reserve", filter: { nameContains: "ゴッド・ゼクス" }, pierce: { stoppedOnlyBy: [] } })
    assert(!s5.players.p1.field.spirits.some(sp => sp.instanceId === zexVanish.instanceId), "Q8707: 消滅時はLv1維持コアが無く残れない")

    // e3a: Lv2アタック時ターン1回回復
    const s6 = game("rv004-refresh")
    const zexAtk = putOnField(s6, "p1", RV004, 3) // Lv2
    s6.phase = "attack"
    act(s6, "p1", { type: "attack", instanceId: zexAtk.instanceId })
    assert(zexAtk.isRested === false, "Lv2アタック時に1回目は回復する")
    act(s6, "p2", { type: "pass" })
    act(s6, "p1", { type: "pass" })
    act(s6, "p2", { type: "takeLife" })
    act(s6, "p1", { type: "attack", instanceId: zexAtk.instanceId })
    assert(zexAtk.isRested === true, "同じターン2回目のアタックでは回復しない")

    // e3b: Lv2ブロック時ターン1回回復
    const s7 = game("rv004-block-refresh")
    const zexBlk = putOnField(s7, "p1", RV004, 3) // Lv2
    const oppA = putOnField(s7, "p2", VANILLA, 1)
    endTurn(s7)
    s7.phase = "attack"
    act(s7, "p2", { type: "attack", instanceId: oppA.instanceId })
    act(s7, "p1", { type: "pass" })
    act(s7, "p2", { type: "pass" })
    act(s7, "p1", { type: "block", instanceId: zexBlk.instanceId })
    assert(zexBlk.isRested === false, "Lv2ブロック時にターン1回回復する")
}

// ============================================================
// 9. BS55-TCP01 / BS55-TCP01_B ゼウス・パスト / ゼウス・フューチャー（Q8763〜Q8768）
// ============================================================
console.log("=== 9. BS55-TCP01 ゼウス・パスト / ゼウス・フューチャー（Q8763〜Q8768） ===")
{
    const s0 = game("tcp01-name")
    const zp = putOnField(s0, "p1", TCP01, 1)
    assert(cardNameIs(zp, "創界神ゼウス"), "ゼウス・パストはカード名『創界神ゼウス』としても扱う")

    // e2: アタック時、シンボル1つの相手スピリット1体を破壊し、破壊したスピリットの効果を発揮させない
    const s1 = game("tcp01-atk")
    const z1 = putOnField(s1, "p1", TCP01, 1)
    putOnField(s1, "p2", DESTROY_TRIG, 1)
    const handBefore = s1.players.p2.hand.length
    s1.phase = "attack"
    act(s1, "p1", { type: "attack", instanceId: z1.instanceId })
    assert(s1.players.p2.field.spirits.length === 0, "シンボル1つの相手スピリットを破壊した")
    assert(s1.players.p2.hand.length === handBefore, "破壊したスピリットの効果を発揮させない")

    // Q8763〜Q8767: 転醒（カウント5以下、相手ライフ減少時）→ コア除去不可でも転醒可（Q8765）＆神託と転醒時の順選択（Q8767）
    const s2 = game("tcp01-flip-q8765-q8767", true)
    s2.players.p1.hand = [VANILLA, VANILLA] // 手札4枚以下
    s2.players.p1.deck = [RED_SPIRIT, RED_SPIRIT, RED_SPIRIT, ...Array.from({ length: 20 }, () => VANILLA)]
    const z2 = putOnField(s2, "p1", TCP01, 2)
    addCoreProtection(s2, "p1", z2)
    s2.phase = "attack"
    const resBefore = s2.players.p1.reserve
    act(s2, "p1", { type: "attack", instanceId: z2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    assert(s2.pendingChoice !== null, "相手ライフ減少時にゼウス・パストの転醒確認が出る")
    const prompts = drainAccept(s2, 15)
    assert(prompts.some(p => p.includes("同時に発揮する効果") || p.includes("どれから解決")), `Q8767: 裏返ったときの《神託》と転醒時効果の解決順を選べる (${prompts.join(" / ")})`)
    const gwZ = s2.players.p1.field.grandwalkers.find(n => n.cardId === TCP01_B)
    assert(gwZ !== undefined, "ゼウス・フューチャーに転醒して創界神ネクサスになった")
    assert(s2.players.p1.count === 1, "Q8764: 転醒でカウント+1された")
    assert(s2.players.p1.reserve === resBefore + 2, "Q8765: コア除去不可でも表のコア2個がリザーブに置かれた")
    assert(gwZ!.cores === 5, "《神託》3個＋転醒時2個＝計5個置かれた")
    assert(s2.players.p1.hand.length === 4, "転醒時効果で2枚ドローした")

    // 同名創界神ネクサス（ゼウス・フューチャー）が既にある場合は裏返り《神託》が出ない
    const s2b = game("tcp01-dup-gw")
    const existingZeusF = putOnField(s2b, "p1", TCP01_B, 0)
    const zDup = putOnField(s2b, "p1", TCP01, 1)
    s2b.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚なので転醒時不発
    s2b.phase = "attack"
    act(s2b, "p1", { type: "attack", instanceId: zDup.instanceId })
    act(s2b, "p2", { type: "pass" })
    act(s2b, "p1", { type: "pass" })
    act(s2b, "p2", { type: "takeLife" })
    const gwDup = s2b.players.p1.field.grandwalkers.find(n => n.cardId === TCP01_B && n.instanceId !== existingZeusF.instanceId)
    assert(gwDup !== undefined && gwDup.cores === 0, "同名創界神が既にあるため裏返り《神託》は発揮せずコア0")

    // e2 【神技：3/5】 5個モード（BP+5000＋赤シンボル+1）
    const s3 = game("tcp01-skill", true)
    const gw3 = putOnField(s3, "p1", TCP01_B, 5)
    const mySp = putOnField(s3, "p1", RED_SPIRIT, 1) // 皇獣
    const bp0 = effectiveBp(s3, "p1", mySp)
    const sym0 = instanceSymbolCount(mySp)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: mySp.instanceId })
    act(s3, "p2", { type: "pass" })
    doAct(s3, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "BS55-TCP01_B-e2" }, "【神技：3/5】起動")
    assert(s3.pendingChoice?.kind === "option" && (s3.pendingChoice.options?.length ?? 0) >= 2, "【神技：3/5】のモード選択が出る")
    const opt5 = s3.pendingChoice!.options![1]!
    doAct(s3, "p1", { type: "resolveChoice", option: opt5 }, "5個モード選択")
    assert(gw3.cores === 0, "5個モードでコア5個をボイドに置いた")
    assert(effectiveBp(s3, "p1", mySp) === bp0 + 5000, "5個モードで起幻/皇獣スピリットがBP+5000された")
    assert(instanceSymbolCount(mySp) === sym0 + 1, "5個モードで赤シンボル1つが追加された")

    // Q8768: BS44-CP01（treatedCount: null）で【神技：3/5】を発揮した場合、BP+5000は発揮できるが赤シンボル+1は発揮できない
    const s4 = game("tcp01-q8768")
    const gwCp = putOnField(s4, "p1", TCP01_B, 3) // Lv2維持コア3個（代用発揮で消費しない）
    const granRoro = putOnField(s4, "p1", GRAN_RORO, 3)
    const allySp = putOnField(s4, "p1", RED_SPIRIT, 1)
    const bpBeforeCp = effectiveBp(s4, "p1", allySp)
    const symBeforeCp = instanceSymbolCount(allySp)
    const usable = usableGrandwalkerSkills(s4, "p1", gwCp, 0, canPayResolve, null)
    assert(usable.some(u => u.id === "BS55-TCP01_B-e2"), "Q8768: BS44-CP01はゼウス・フューチャーの【神技：3/5】を発揮候補に含める")
    resolveAction(s4, "p1", granRoro, {
        type: "useGrandwalkerSkill",
        paidBy: "treatedAsPaid",
        treatedCount: null,
        targetGrandwalkerId: gwCp.instanceId,
    }, undefined, undefined, undefined, `${GRAN_RORO}-e2`)
    assert(gwCp.cores === 3, "Q8768: 代用発揮のためゼウス・フューチャーのコアは減らない")
    assert(effectiveBp(s4, "p1", allySp) === bpBeforeCp + 5000, "Q8768: BS44-CP01の代用発揮でBP+5000は発揮できる")
    assert(instanceSymbolCount(allySp) === symBeforeCp, "Q8768: コア数参照の赤シンボル+1は発揮できない")
}

// ============================================================
// 10. BS55-TCP02 / BS55-TCP02_B アルテミス・パスト / アルテミス・フューチャー（Q8769〜Q8773）
// ============================================================
console.log("=== 10. BS55-TCP02 アルテミス・パスト / アルテミス・フューチャー（Q8769〜Q8773） ===")
{
    const s0 = game("tcp02-name")
    const ap = putOnField(s0, "p1", TCP02, 1)
    assert(cardNameIs(ap, "創界神アルテミス"), "アルテミス・パストはカード名『創界神アルテミス』としても扱う")

    // e2a: アタック時、相手バースト1つ破棄＋ボイドからコア1個を自身に置く
    const s1 = game("tcp02-atk")
    const a1 = putOnField(s1, "p1", TCP02, 1)
    placeBurst(s1, "p2", MAGIC_BURST)
    s1.phase = "attack"
    act(s1, "p1", { type: "attack", instanceId: a1.instanceId })
    assert(s1.players.p2.burst === null && s1.players.p2.trashCards.includes(MAGIC_BURST), "アタック時に相手のバースト1つを破棄した")
    assert(a1.cores === 2, "ボイドからコア1個を自身に置いた")

    // e2b: ブロック時にも発揮
    const s1b = game("tcp02-blk")
    const aBlk = putOnField(s1b, "p1", TCP02, 1)
    const oppA = putOnField(s1b, "p2", VANILLA, 1)
    endTurn(s1b)
    s1b.phase = "attack"
    act(s1b, "p2", { type: "attack", instanceId: oppA.instanceId })
    act(s1b, "p1", { type: "pass" })
    act(s1b, "p2", { type: "pass" })
    act(s1b, "p1", { type: "block", instanceId: aBlk.instanceId })
    assert(aBlk.cores === 2, "ブロック時にもボイドからコア1個を自身に置いた")

    // Q8769〜Q8773: 転醒（カウント5以下、相手によってフィールドを離れるとき）
    const s2 = game("tcp02-flip-q8771-q8773", true)
    s2.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚 → 5/2 = 2個
    s2.players.p1.deck = [WHITE_SPIRIT, WHITE_SPIRIT, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    const a2 = putOnField(s2, "p1", TCP02, 2)
    const oppDestA = putOnField(s2, "p2", VANILLA, 1)
    addCoreProtection(s2, "p1", a2)
    const resBefore = s2.players.p1.reserve
    resolveAction(s2, "p2", oppDestA, { type: "destroy", count: 1 })
    assert(s2.pendingChoice !== null, "相手によってフィールドを離れるときに転醒確認が出る")
    const prompts = drainAccept(s2, 15)
    assert(prompts.some(p => p.includes("同時に発揮する効果") || p.includes("どれから解決")), `Q8773: 裏返ったときの《神託》と転醒時効果の解決順を選べる (${prompts.join(" / ")})`)
    const gwA = s2.players.p1.field.grandwalkers.find(n => n.cardId === TCP02_B)
    assert(gwA !== undefined && s2.players.p1.count === 1, "アルテミス・フューチャーに転醒しカウント+1")
    assert(s2.players.p1.reserve === resBefore + 2, "Q8771: コア除去不可でも表のコア2個がリザーブへ")
    assert(gwA!.cores === 4, "《神託》白2個＋転醒時（相手手札5枚÷2=2個）＝計4個")

    // e2 【神技：3】: 系統「起幻」/「機獣」を持つ自分のスピリット1体を回復
    const s3 = game("tcp02-skill")
    const gw3 = putOnField(s3, "p1", TCP02_B, 3)
    const kiju = putOnField(s3, "p1", WHITE_SPIRIT, 1) // 機獣
    kiju.isRested = true
    const attacker = putOnField(s3, "p1", VANILLA, 1)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s3, "p2", { type: "pass" })
    doAct(s3, "p1", { type: "activateAbility", instanceId: gw3.instanceId, effectId: "BS55-TCP02_B-e2" }, "【神技：3】起動")
    assert(gw3.cores === 0 && !kiju.isRested, "【神技：3】でコア3個をボイドに置き、機獣スピリット1体を回復させた")
}

// ============================================================
// 11. BS55-TCP03 / BS55-TCP03_B ヘファイストス・パスト / ヘファイストス・フューチャー（Q8774〜Q8779）
// ============================================================
console.log("=== 11. BS55-TCP03 ヘファイストス・パスト / ヘファイストス・フューチャー（Q8774〜Q8779） ===")
{
    const s0 = game("tcp03-name")
    const hp = putOnField(s0, "p1", TCP03, 1)
    assert(cardNameIs(hp, "創界神ヘファイストス"), "ヘファイストス・パストはカード名『創界神ヘファイストス』としても扱う")

    // e2: Lv1・Lv2で『このスピリット/アルティメットの召喚時』効果と『このネクサスの配置時』効果は発揮されない
    const s1 = game("tcp03-suppress")
    putOnField(s1, "p1", TCP03, 1)
    const summonDrawCard = "BS55-001"
    s1.players.p2.hand.push(summonDrawCard)
    endTurn(s1) // p2 ターンへ
    const handBefore = s1.players.p2.hand.length - 1
    doAct(s1, "p2", { type: "summon", handIndex: s1.players.p2.hand.length - 1 }, "BS55-001召喚")
    assert(s1.players.p2.hand.length === handBefore, "ヘファイストス・パストがいる間、召喚時効果は発揮されない")

    // Lv1は転醒不可
    const s2Lv1 = game("tcp03-lv1-no-flip", true)
    putOnField(s2Lv1, "p1", TCP03, 1) // Lv1（コア1）
    const oppDestH1 = putOnField(s2Lv1, "p2", VANILLA, 1)
    resolveAction(s2Lv1, "p2", oppDestH1, { type: "destroy", count: 1 })
    assert(s2Lv1.pendingChoice === null, "Lv1のヘファイストス・パストは転醒できない")

    // Lv2 転醒：対話で手札破棄（0枚スキップ不可、2枚選んでスキップ可）＋Q8776・Q8778
    const s2 = game("tcp03-flip-q8776-q8778", true)
    s2.players.p1.hand = [VANILLA] // 2ドローで3枚になる
    // 転醒時効果（2ドロー）が先に解決されるため、3枚目以降に青スピリットを置いて《神託》で1個乗ることを確かめる
    s2.players.p1.deck = [VANILLA, VANILLA, BLUE_SPIRIT, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    const h2 = putOnField(s2, "p1", TCP03, 3) // Lv2（コア3）
    const oppDestH2 = putOnField(s2, "p2", VANILLA, 1)
    addCoreProtection(s2, "p1", h2)
    const resBefore = s2.players.p1.reserve
    resolveAction(s2, "p2", oppDestH2, { type: "destroy", count: 1 })
    assert(s2.pendingChoice !== null, "Lv2ヘファイストス・パストの転醒確認が出る")
    let sawOrder = false
    let picked = 0
    let guard = 0
    while (s2.pendingChoice && guard++ < 15) {
        const c = s2.pendingChoice
        if (c.prompt.includes("同時に発揮する効果") || c.prompt.includes("どれから解決")) sawOrder = true
        if (c.kind === "option" && c.options && c.options.length > 0) {
            const opt = c.options[0]!
            doAct(s2, c.pid, { type: "resolveChoice", option: opt }, `resolveChoice(${opt})`)
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            if (picked === 0) {
                assert(c.optional !== true, "1枚目はスキップ不可（手札1枚以上を破棄）")
                doAct(s2, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }, "1枚目破棄")
                picked++
            } else if (picked === 1) {
                doAct(s2, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }, "2枚目破棄")
                picked++
            } else {
                assert(c.optional === true, "1枚以上破棄したあとは任意で終了できる")
                doAct(s2, c.pid, { type: "resolveChoice", option: "skip" }, "破棄終了")
            }
        } else {
            break
        }
    }
    assert(sawOrder, "Q8778: 裏返ったときの《神託》と転醒時効果の解決順を選べる")
    const gwH = s2.players.p1.field.grandwalkers.find(n => n.cardId === TCP03_B)
    assert(gwH !== undefined && s2.players.p1.count === 1, "ヘファイストス・フューチャーに転醒しカウント+1")
    assert(s2.players.p1.reserve === resBefore + 3, "Q8776: コア除去不可でも表のコア3個がリザーブへ")
    assert(picked === 2 && gwH!.cores === 3, "《神託》青1個＋転醒時破棄2枚分＝計3個置かれた")

    // e2 【神域】＆ Q8779: Lv2（コア3以上）、起幻/造兵スピリットのアタック時にコア2個をボイドに置くことで、
    // このバトルの間、相手はスピリットカードのバースト効果を発揮できない（耐性持ちアレックスも効果を発揮せずトラッシュへ）。
    const s3 = game("tcp03-domain-q8779")
    const gwDom = putOnField(s3, "p1", TCP03_B, 3) // Lv2
    const zohSp = putOnField(s3, "p1", BLUE_SPIRIT, 1) // 起幻・造兵
    assert(spiritHasFamily(s3, "p1", zohSp, "造兵"), "BLUE_SPIRITは造兵を持つ")
    placeBurst(s3, "p2", ALEX_BURST) // 耐性持ちスピリットバースト（ライフ減少後）
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: zohSp.instanceId })
    assert(gwDom.cores === 1, "【神域】でコア2個をボイドに置いた")
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "takeLife" })
    assert(!s3.players.p2.field.spirits.some(sp => sp.cardId === ALEX_BURST), "Q8779: 耐性持ちスピリットバースト（アレックス）も効果を発揮できない")

    // マジックバースト（絶甲氷盾）は止めない
    const s4 = game("tcp03-domain-magic-burst-ok")
    const gwDom2 = putOnField(s4, "p1", TCP03_B, 3)
    const zohSp2 = putOnField(s4, "p1", BLUE_SPIRIT, 1)
    placeBurst(s4, "p2", MAGIC_BURST)
    s4.phase = "attack"
    act(s4, "p1", { type: "attack", instanceId: zohSp2.instanceId })
    assert(gwDom2.cores === 1, "【神域】でコア2個をボイドに置いた")
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "pass" })
    act(s4, "p2", { type: "takeLife" })
    assert(s4.phase !== "attack", "マジックカードのバースト効果は止めない（絶甲氷盾でアタックステップ終了）")
}

console.log("すべてのチェックに合格しました 🎉（part2470）")
