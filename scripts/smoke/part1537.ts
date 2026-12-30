// smoke パート1537（BSC20_24 u07：F12 起導バースト消滅/破壊数、F13 activated.condition allOf、unblockable.fromMaxCostSelf、5枚全節）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"

const JUZUMARU = "BSC21-012" // 水覇刀ジュズマル（青・ブレイヴ・コスト5）
const MITSURUGI = "BSC21-X01" // 剣聖武龍ミツルギ・ドラゴン（赤・スピリット・コスト8）
const KAIDOU = "BSC21-X02" // 剣聖武将カイドウ ツノシゲ（緑・スピリット・コスト6）
const TSURU = "BSC21-X03" // 剣聖姫ツル（黄・スピリット・コスト5）
const OOTENTA = "BSC21-X04" // 地神刀オオテンタ（白・ブレイヴ・コスト6）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const COST5_SP = "BS01-019" // ジュラシックル（赤・コスト5）
const COST6_SP = "BS01-020" // 翼刃竜スティラノドン（赤・コスト6）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・BP6000）
const REVIVER = "BS13-040" // 破壊時デッキ3枚破棄でフィールドに戻る（Lv2 BP6000）
const BURST_DESTROY = "BSC21-004" // Sバースト：BP7000以下1体破壊＋起導ならBP15000以下1体破壊（スピリット/アルティメット）
const BURST_VANISH = "BSC21-005" // 妖刀ムラサメ（Sバースト：相手スピリット1体のコア3個除去）
const BURST_THENPAY = "BS32-075" // 抜魂幻糸（Sバースト：疲労相手スピリット1体破壊＋thenPayフラッシュで1コア除去）
const MAGIC = "BS33-CP03" // 双光気弾（赤・マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JUZUMARU).name === "水覇刀ジュズマル" && getCard(JUZUMARU).type === "brave", "JUZUMARU")
    assert(getCard(MITSURUGI).name === "剣聖武龍ミツルギ・ドラゴン" && getCard(MITSURUGI).type === "spirit", "MITSURUGI")
    assert(getCard(KAIDOU).name === "剣聖武将カイドウ ツノシゲ" && getCard(KAIDOU).type === "spirit", "KAIDOU")
    assert(getCard(TSURU).name === "剣聖姫ツル" && getCard(TSURU).type === "spirit", "TSURU")
    assert(getCard(OOTENTA).name === "地神刀オオテンタ" && getCard(OOTENTA).type === "brave", "OOTENTA")
    assert(getCard(VANILLA).cost === 1 && getCard(COST5_SP).cost === 5 && getCard(COST6_SP).cost === 6, "比較用スピリット")
    assert(getCard(ULTIMATE).type === "ultimate" && getCard(ULTIMATE).cost === 4, "比較用アルティメット")
    assert(getCard(REVIVER).effects.some((e) => e.kind === "reviveOnDestroy"), "復活持ちスピリット")
    assert(getCard(BURST_DESTROY).type === "brave" && getCard(BURST_VANISH).name === "妖刀ムラサメ", "Sバースト確認")
    assert(getCard(BURST_THENPAY).name === "抜魂幻糸" && getCard(MAGIC).type === "magic", "マジック確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
}

function putSoulCoreInTrash(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "trash" }
    s.players[pid].trashCores = Math.max(1, s.players[pid].trashCores)
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. F12: ミツルギ起導でSバーストが相手スピリット2体を破壊 → 相手ライフ2削り ===")
{
    const s = game("f12_destroy2")
    const m = put(s, "p1", MITSURUGI, 3) // ソウルコアをトラッシュに置いた後も Lv2（コア2）を維持
    putSoulCoreOn(s, "p1", m)
    placeBurst(s, "p1", BURST_DESTROY)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const err = handleAction(s, "p1", { type: "attack", instanceId: m.instanceId })
    assert(err === null, `attack 成功: ${err}`)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリット2体が破壊された")
    assert(s.players.p2.life === lifeBefore - 2, `相手ライフが2減る（${lifeBefore} -> ${s.players.p2.life}）`)
    assert(s.kidoBurstRemovedCounts === undefined, "解決後に kidoBurstRemovedCounts が消えている")
}

console.log("=== 2. F12: ミツルギ起導でSバーストが相手スピリット1体を消滅 → 相手ライフ1削り ===")
{
    const s = game("f12_vanish1")
    const m = put(s, "p1", MITSURUGI, 3)
    putSoulCoreOn(s, "p1", m)
    placeBurst(s, "p1", BURST_VANISH)
    put(s, "p2", VANILLA, 2) // コア3個除去で消滅
    const lifeBefore = s.players.p2.life
    const err = handleAction(s, "p1", { type: "attack", instanceId: m.instanceId })
    assert(err === null, `attack 成功: ${err}`)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットが消滅した")
    assert(s.players.p2.life === lifeBefore - 1, `相手ライフが1減る（${lifeBefore} -> ${s.players.p2.life}）`)
    assert(s.kidoBurstRemovedCounts === undefined, "解決後に kidoBurstRemovedCounts が消えている")
}

console.log("=== 3. F12: 破壊時復活で残った相手スピリットは数えない（ライフ0削り） ===")
{
    const s = game("f12_revived_not_counted", true)
    const m = put(s, "p1", MITSURUGI, 3)
    putSoulCoreOn(s, "p1", m)
    placeBurst(s, "p1", BURST_DESTROY)
    const rev = put(s, "p2", REVIVER, 2) // Lv2 BP6000
    const lifeBefore = s.players.p2.life
    let err = handleAction(s, "p1", { type: "attack", instanceId: m.instanceId })
    assert(err === null, `attack 成功: ${err}`)
    // 起導の発動確認
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "起導の発動確認が出る")
    err = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(err === null, `起導承認: ${err}`)
    // 復活確認（相手）
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "相手の復活確認が出る")
    const reviveOpt = s.pendingChoice!.options?.[0]
    err = handleAction(s, "p2", { type: "resolveChoice", ...(reviveOpt !== undefined ? { option: reviveOpt } : {}) })
    assert(err === null, `復活承認: ${err}`)
    // BURST_DESTROY の召喚（合体せずスピリットとして召喚）や追加確認があれば消化
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = pc.options?.includes("スピリットとして召喚する") ? "スピリットとして召喚する" : pc.options?.[0]
            err = handleAction(s, pc.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
        } else {
            err = handleAction(s, pc.pid, { type: "resolveChoice" })
        }
        assert(err === null, `追加選択解決: ${err}`)
    }
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === rev.instanceId), "復活持ちスピリットが場に残っている")
    assert(s.players.p2.life === lifeBefore, `復活した個体は数えないのでライフは減らない（${s.players.p2.life}）`)
    assert(s.kidoBurstRemovedCounts === undefined, "解決後に kidoBurstRemovedCounts が消えている")
}

console.log("=== 4. F12: 相手のアルティメット破壊は数えない / Lv1低下時は後続不発 ===")
{
    // 4a: アルティメット破壊は数えない
    const s = game("f12_ultimate_not_counted")
    const m = put(s, "p1", MITSURUGI, 3)
    putSoulCoreOn(s, "p1", m)
    placeBurst(s, "p1", BURST_DESTROY)
    put(s, "p2", ULTIMATE, 1) // BP6000 のアルティメット
    const lifeBefore = s.players.p2.life
    const err = handleAction(s, "p1", { type: "attack", instanceId: m.instanceId })
    assert(err === null, `attack 成功: ${err}`)
    assert(s.players.p2.field.ultimates.length === 0, "相手アルティメットは破壊された")
    assert(s.players.p2.life === lifeBefore, `アルティメット破壊は数えないのでライフは減らない（${s.players.p2.life}）`)

    // 4b: ソウルコアを置いて Lv1 に下がったときは後続のライフ削りが不発（Q954）かつカウント清掃
    const s2 = game("f12_lv1_fizzle")
    const m2 = put(s2, "p1", MITSURUGI, 2) // 支払い後1コア＝Lv1
    putSoulCoreOn(s2, "p1", m2)
    placeBurst(s2, "p1", BURST_DESTROY)
    put(s2, "p2", VANILLA, 1)
    const lifeBefore2 = s2.players.p2.life
    handleAction(s2, "p1", { type: "attack", instanceId: m2.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "バーストの破壊は解決される")
    assert(s2.players.p2.life === lifeBefore2, "Lv1に下がったのでライフは削れない")
    assert(s2.kidoBurstRemovedCounts === undefined, "不発時も kidoBurstRemovedCounts が消えている")
}

console.log("=== 5. F12: バースト後の thenPay（フラッシュ効果）での消滅は数えない ===")
{
    const s = game("f12_thenpay_excluded", true)
    const m = put(s, "p1", MITSURUGI, 3)
    putSoulCoreOn(s, "p1", m)
    placeBurst(s, "p1", BURST_THENPAY) // バースト: 疲労相手1体破壊 / thenPayフラッシュ: 1コア除去
    const restedEnemy = put(s, "p2", VANILLA, 1, true)
    const readyEnemy = put(s, "p2", VANILLA, 1, false)
    const lifeBefore = s.players.p2.life
    let err = handleAction(s, "p1", { type: "attack", instanceId: m.instanceId })
    assert(err === null, `attack 成功: ${err}`)
    assert(s.pendingChoice !== null, "起導確認")
    err = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(err === null, `起導承認: ${err}`)
    while (s.pendingChoice !== null) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = pc.options?.[0]
            err = handleAction(s, pc.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
        } else if (pc.kind === "target") {
            err = handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            err = handleAction(s, pc.pid, { type: "resolveChoice" })
        }
        assert(err === null, `選択解決: ${err}`)
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === restedEnemy.instanceId), "バーストで疲労スピリットが破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === readyEnemy.instanceId), "thenPay フラッシュで回復スピリットが消滅した")
    assert(s.players.p2.life === lifeBefore - 1, `バースト分の1体だけ数えてライフ1減り（${lifeBefore} -> ${s.players.p2.life}）`)
    assert(s.kidoBurstRemovedCounts === undefined, "解決後に kidoBurstRemovedCounts が消えている")
}

console.log("=== 6. F13: オオテンタ合体時フラッシュ（アタック中＋トラッシュにソウルコアあり → 成立 / ターン1回 / 相手不在でも置ける） ===")
{
    // 6a: アタック中＋トラッシュにソウルコアあり → ソウルコアを自身へ置き相手アルティメットを手札へ戻す
    const s = game("f13_ok")
    const host = put(s, "p1", COST5_SP, 1)
    const ootenta = combineBrave(s, "p1", host, OOTENTA)
    putSoulCoreInTrash(s, "p1")
    put(s, "p2", ULTIMATE, 1)
    let err = handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `attack 成功: ${err}`)
    err = handleAction(s, "p2", { type: "pass" })
    assert(err === null, `p2 pass: ${err}`)
    err = handleAction(s, "p1", { type: "activateAbility", instanceId: ootenta.instanceId, effectId: "BSC21-X04-e2" })
    assert(err === null, `オオテンタ合体時フラッシュ成功: ${err}`)
    const sc = s.players.p1.soulCore
    assert(host.soulCoreOn === true && sc !== null && sc.zone === "instance" && sc.instanceId === host.instanceId, "ソウルコアがこのスピリットに置かれた")
    assert(s.players.p2.field.ultimates.length === 0 && s.players.p2.hand.includes(ULTIMATE), "相手アルティメットを手札に戻した")
    // 6b: 同一ターン2回目は不可（ソウルコアをトラッシュに戻しても oncePerTurn で拒否）
    delete host.soulCoreOn
    putSoulCoreInTrash(s, "p1")
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: ootenta.instanceId, effectId: "BSC21-X04-e2" })
    assert(err2 !== null, "同一ターン2回目は発動不可")

    // 6c: トラッシュにソウルコアがないときは発動不可
    const s2 = game("f13_no_soul_in_trash")
    const host2 = put(s2, "p1", COST5_SP, 1)
    const ootenta2 = combineBrave(s2, "p1", host2, OOTENTA)
    s2.players.p1.soulCore = { zone: "reserve" }
    put(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const err3 = handleAction(s2, "p1", { type: "activateAbility", instanceId: ootenta2.instanceId, effectId: "BSC21-X04-e2" })
    assert(err3 !== null, "ソウルコアがトラッシュになければ発動不可")

    // 6d: アタックしていないときは発動不可
    const s3 = game("f13_not_attacking")
    const host3 = put(s3, "p1", COST5_SP, 1)
    const other = put(s3, "p1", VANILLA, 1)
    const ootenta3 = combineBrave(s3, "p1", host3, OOTENTA)
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.trashCores = 1
    put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "attack", instanceId: other.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const err4 = handleAction(s3, "p1", { type: "activateAbility", instanceId: ootenta3.instanceId, effectId: "BSC21-X04-e2" })
    assert(err4 !== null, "アタック中でなければ発動不可")

    // 6e: 相手の場にスピリット/アルティメットがいなくてもソウルコアは置ける（Q20938）
    const s4 = game("f13_empty_opp")
    const host4 = put(s4, "p1", COST5_SP, 1)
    const ootenta4 = combineBrave(s4, "p1", host4, OOTENTA)
    s4.players.p1.soulCore = { zone: "trash" }
    s4.players.p1.trashCores = 1
    handleAction(s4, "p1", { type: "attack", instanceId: host4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    const err5 = handleAction(s4, "p1", { type: "activateAbility", instanceId: ootenta4.instanceId, effectId: "BSC21-X04-e2" })
    assert(err5 === null && host4.soulCoreOn === true, "相手不在でもソウルコアをこのスピリットに置ける")
}

console.log("=== 7. 部品3: 剣聖姫ツル起導後 unblockable.fromMaxCostSelf（コスト5以下スピリット不可 / コスト6可 / アルティメット可） ===")
{
    const s = game("part3_tsuru")
    const tsuru = put(s, "p1", TSURU, 3) // コスト5・ソウルコア支払い後も Lv2（コア2）維持
    putSoulCoreOn(s, "p1", tsuru)
    placeBurst(s, "p1", MAGIC) // 双光気弾（Sバースト）
    const blocker5 = put(s, "p2", COST5_SP, 1)
    const blocker6 = put(s, "p2", COST6_SP, 1)
    const err = handleAction(s, "p1", { type: "attack", instanceId: tsuru.instanceId })
    assert(err === null, `ツル attack 成功: ${err}`)
    assert(declareBlock(s, "p2", blocker5.instanceId) !== null, "コスト5以下の相手スピリットはブロック不可")
    assert(declareBlock(s, "p2", blocker6.instanceId) === null, "コスト6の相手スピリットはブロック可能")

    // アルティメットはコスト4（<=5）でもブロック可能
    const s2 = game("part3_tsuru_ult")
    const tsuru2 = put(s2, "p1", TSURU, 3)
    putSoulCoreOn(s2, "p1", tsuru2)
    placeBurst(s2, "p1", MAGIC)
    const ult2 = put(s2, "p2", ULTIMATE, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: tsuru2.instanceId })
    assert(declareBlock(s2, "p2", ult2.instanceId) === null, "アルティメットはコスト4でもブロック可能")
}

console.log("=== 8. 既存器の組み合わせ確認（ジュズマル合体中最高Lv / カイドウ2つ合体回復 / ツル召喚時オープン） ===")
{
    // 8a: ジュズマル合体中『自分のアタックステップ』最高Lv扱い
    const s = game("juzumaru_maxlv")
    const host = put(s, "p1", MITSURUGI, 1) // 1コア＝本来Lv1、最高Lv3
    combineBrave(s, "p1", host, JUZUMARU)
    assert(currentLevel(host).level === 3, `アタックステップ中は最高Lv3（実際: ${currentLevel(host).level}）`)
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(currentLevel(host).level === 1, `メインステップは通常Lv1（実際: ${currentLevel(host).level}）`)

    // 8b: カイドウ ツノシゲ 2つ合体でバトル終了時回復
    const s2 = game("kaidou_refresh")
    const k = put(s2, "p1", KAIDOU, 3) // Lv2
    combineBrave(s2, "p1", k, BURST_DESTROY)
    combineBrave(s2, "p1", k, BURST_VANISH)
    handleAction(s2, "p1", { type: "attack", instanceId: k.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "takeLife" })
    assert(k.isRested === false, "ブレイヴ2つと合体中のカイドウがバトル終了時に回復した")

    // 8c: ツル召喚時5枚オープン（バースト持ちを手札へ、残りを破棄）
    const s3 = game("tsuru_summon")
    s3.phase = "main"
    s3.players.p1.hand = [TSURU]
    s3.players.p1.deck = [VANILLA, MAGIC, VANILLA, BURST_VANISH, VANILLA, VANILLA]
    const err = handleAction(s3, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
    assert(err === null, `ツル召喚成功: ${err}`)
    assert(s3.players.p1.hand.includes(MAGIC) && s3.players.p1.hand.includes(BURST_VANISH), "バースト持ち2枚を手札に加えた")
    assert(s3.players.p1.trashCards.filter((c) => c === VANILLA).length === 3, "残った3枚を破棄した")
}

console.log("すべてのチェックに合格しました 🎉（part1537）")
