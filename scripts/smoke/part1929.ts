// smoke パート1929（BS42 u13：BS42-092 / BS42-095 / BS42-CP01 / SD40-004 / SD40-X01 / SD40-X03 / SD41-002 / SD41-X01）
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
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const COPE_BARRIER = "BS42-092" // コープバリア（白・マジック・コスト2）
const TRUMP_PIRATES = "BS42-095" // トランプオブパイレーツ（青・マジック・コスト4）
const DIANUS = "BS42-CP01" // 輝石十二晶 一月原初神ディアヌス（赤・スピリット・コスト6）
const BARAKIRI = "SD40-004" // 甲蛾忍バラキリ（緑・スピリット・コスト2）
const SOUL_DRAGON = "SD40-X01" // 忍頭領ソウルドラゴン・焔影（赤緑・スピリット・コスト6）
const YATAGARAI = "SD40-X03" // 三十三代目風魔頭首ヤタガライ（緑・スピリット・コスト5）
const MISTWURM = "SD41-002" // 魔界霧竜ミストヴルム（紫・スピリット・コスト2）
const SIEGFRIED_NECRO = "SD41-X01" // 魔界幻龍ジークフリード・ネクロ（紫・スピリット・コスト9）

const COST0 = "BS01-001" // ゴラドン（赤・コスト0）
const COST1 = "BS01-002" // ロクケラトプス（赤・コスト1）
const COST3 = "BS01-008" // メタルバーン（赤・コスト3）
const NEXUS3 = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const BRAVE1 = "BS42-072" // 甲殻銃クワガシマ（緑・ブレイヴ・シンボル1）
const BLUE_KOURIN = "BS42-070" // 青・コスト5以上の煌臨スピリット

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(COPE_BARRIER).name === "コープバリア" && getCard(COPE_BARRIER).type === "magic", "BS42-092")
    assert(getCard(TRUMP_PIRATES).name === "トランプオブパイレーツ" && getCard(TRUMP_PIRATES).type === "magic", "BS42-095")
    assert(getCard(DIANUS).name === "輝石十二晶 一月原初神ディアヌス" && getCard(DIANUS).type === "spirit", "BS42-CP01")
    assert(getCard(BARAKIRI).name === "甲蛾忍バラキリ" && getCard(BARAKIRI).type === "spirit", "SD40-004")
    assert(getCard(SOUL_DRAGON).name === "忍頭領ソウルドラゴン・焔影" && getCard(SOUL_DRAGON).type === "spirit", "SD40-X01")
    assert(getCard(YATAGARAI).name === "三十三代目風魔頭首ヤタガライ" && getCard(YATAGARAI).type === "spirit", "SD40-X03")
    assert(getCard(MISTWURM).name === "魔界霧竜ミストヴルム" && getCard(MISTWURM).type === "spirit", "SD41-002")
    assert(getCard(SIEGFRIED_NECRO).name === "魔界幻龍ジークフリード・ネクロ" && getCard(SIEGFRIED_NECRO).type === "spirit", "SD41-X01")
    assert(getCard(COST0).cost === 0 && getCard(COST1).cost === 1 && getCard(COST3).cost === 3, "コスト0/1/3")
    assert(getCard(NEXUS3).type === "nexus" && getCard(NEXUS3).cost === 3, "NEXUS3")
    assert(getCard(BRAVE1).type === "brave" && getCard(BRAVE1).symbol.length === 1, "BRAVE1")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => COST1)
    s.players.p2.deck = Array.from({ length: 40 }, () => COST1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && !s.pendingChoice && guard++ < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) break
    }
}

console.log("=== 1. BS42-092 コープバリア：シンボル2のブレイヴ合体スピリットのアタックを相手ライフに肩代わり ===")
{
    const s = game("bs42-092-redirect")
    // 自分のメインステップでは使えない（ownTurnForbidden / mainForbidden）
    s.players.p1.hand = [COPE_BARRIER]
    const errMain = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(errMain !== null, "自分メインステップではコープバリアを使えない")

    // 相手のアタックステップでフラッシュ使用（コスト5スピリットにコスト4以上条件のブレイヴを合体）
    const attacker = put(s, "p1", YATAGARAI, 1)
    const braveInst = createInstance(BRAVE1, s.turn, 0)
    attachBrave(s, "p1", attacker, braveInst)
    // ブレイヴのシンボルを2つにする（元1 + 追加1）
    s.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "instance", instanceId: braveInst.instanceId },
        until: "turn",
        content: [{ type: "symbolAdd" }],
    })
    refreshLevelAsOverrides(s)

    const defSpirit = put(s, "p2", COST1, 1)
    defSpirit.isRested = true
    s.players.p2.hand = [COPE_BARRIER]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "p1アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "p2がコープバリアを使用")
    assert(!defSpirit.isRested, "自分のスピリット1体が回復した")
    closeFlash(s)

    const p1LifeBefore = s.players.p1.life
    const p2LifeBefore = s.players.p2.life
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === p2LifeBefore, `防御側のライフは減らない（前:${p2LifeBefore} 後:${s.players.p2.life}）`)
    assert(s.players.p1.life < p1LifeBefore, `かわりに攻撃側のライフが減る（前:${p1LifeBefore} 後:${s.players.p1.life}）`)
}

console.log("=== 2. BS42-092 コープバリア否定：シンボル1のブレイヴ合体スピリットには肩代わりしない ===")
{
    const s = game("bs42-092-neg")
    const attacker = put(s, "p1", YATAGARAI, 1)
    const braveInst = createInstance(BRAVE1, s.turn, 0)
    attachBrave(s, "p1", attacker, braveInst)
    refreshLevelAsOverrides(s)

    s.players.p2.hand = [COPE_BARRIER]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "p1アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "p2がコープバリアを使用")
    closeFlash(s)

    const p1LifeBefore = s.players.p1.life
    const p2LifeBefore = s.players.p2.life
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === p2LifeBefore - 2, `シンボル1ブレイヴは通常通り防御側ライフが減る（前:${p2LifeBefore} 後:${s.players.p2.life}）`)
    assert(s.players.p1.life === p1LifeBefore, "攻撃側のライフは減らない")
}

console.log("=== 3. BS42-095 トランプオブパイレーツ：メインでリザーブ1コア配置＆フラッシュBP+3000 ===")
{
    const s = game("bs42-095")
    s.players.p1.hand = [NEXUS3, TRUMP_PIRATES, TRUMP_PIRATES]
    s.players.p1.reserve = 10

    // 発動前は reserveOneCorePay が拒否される
    const errBefore = handleAction(s, "p1", { type: "setNexus", handIndex: 0, reserveOneCorePay: true })
    assert(errBefore !== null, "効果発動前はリザーブ1コア配置できない")

    // メイン効果を使用
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 1, timing: "main" }) === null, "トランプオブパイレーツ(メイン)を使用")
    s.players.p1.reserve = 1
    s.players.p1.trashCores = 0
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0, reserveOneCorePay: true }) === null, "コスト3ネクサスをリザーブ1コアで配置")
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 1, "リザーブのコア1個がトラッシュに置かれた")
    assert(s.players.p1.field.nexuses.length === 1, "ネクサスが配置された")

    // リザーブ0個では配置できない
    s.players.p1.hand.unshift(NEXUS3)
    const errZero = handleAction(s, "p1", { type: "setNexus", handIndex: 0, reserveOneCorePay: true })
    assert(errZero !== null, "リザーブ0個では配置できない")

    // フラッシュ効果：BP+3000
    s.players.p1.reserve = 10
    const sp = put(s, "p1", COST1, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const bpBefore = effectiveBp(s, "p1", sp)
    const trumpIdx = s.players.p1.hand.indexOf(TRUMP_PIRATES)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: trumpIdx, targetInstanceId: sp.instanceId }) === null, "トランプオブパイレーツ(フラッシュ)を使用")
    assert(effectiveBp(s, "p1", sp) === bpBefore + 3000, "BP+3000された")
}

console.log("=== 4. BS42-CP01 ディアヌス：煌封印・破壊耐性・煌臨元条件無視・輝石奥義・地 ===")
{
    const s = game("bs42-cp01")
    const dianus = put(s, "p1", DIANUS, 3)
    // 破壊耐性
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, dianus.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === dianus.instanceId), "ディアヌスは効果で破壊されない")

    // 輝石奥義・地：トラッシュが赤シンボルのみ3つ以上 → スピリット効果のライフ減少+1
    s.players.p1.trashCards = [COST0, COST1, COST3]
    s.players.p1.hand = [BLUE_KOURIN]
    s.players.p1.soulCore = { zone: "reserve" }
    const p1LifeBefore = s.players.p1.life
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: dianus.instanceId }) === null, "ディアヌスでアタック")
    // スピリット効果で相手ライフを1減らす → +1で2減る
    const p2LifeBefore = s.players.p2.life
    resolveAction(s, "p1", dianus, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p2.life === p2LifeBefore - 2, "輝石奥義・地でスピリット効果のライフ減少が+1された")

    // 煌封印＋煌臨元条件無視（青のコスト5以上煌臨を赤のディアヌスに重ね、ソウルコアをライフへ）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    s.interactiveTargets = true
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: dianus.instanceId }) === null, "青の煌臨を条件無視＆煌封印でディアヌスに重ねる")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("ライフに置く") === true, "煌封印の置き先選択が出た")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "ライフに置くを選択")
    const soulZone = (s.players.p1.soulCore as { zone: string } | null)?.zone
    assert(s.players.p1.life === p1LifeBefore + 1 && soulZone === "life", `ソウルコアがライフに置かれた（life:${s.players.p1.life} zone:${soulZone}）`)
}

console.log("=== 5. BS42-CP01 否定：トラッシュに別色シンボルがあると輝石奥義・地は発揮しない ===")
{
    const s = game("bs42-cp01-neg")
    const dianus = put(s, "p1", DIANUS, 1)
    s.players.p1.trashCards = [COST0, COST1, COST3, MISTWURM] // 紫が混ざる
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: dianus.instanceId }) === null, "アタック")
    const p2LifeBefore = s.players.p2.life
    resolveAction(s, "p1", dianus, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p2.life === p2LifeBefore - 1, "別色シンボル混在のため+1されない")
}

console.log("=== 6. SD40-004 バラキリ & SD40-X03 ヤタガライ：オープン時手札加算（対話選択）＆アクセル＆手元召喚＆召喚時 ===")
{
    // 対話選択でオープン時手札加算（加える／加えない）
    const s = game("sd40-open", true)
    s.players.p1.deck.unshift(BARAKIRI, YATAGARAI)
    resolveAction(s, "p1", null, { type: "revealOpen", count: 2 })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("甲蛾忍バラキリ"), "バラキリのオープン時手札選択が出た")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "バラキリを手札に加える")
    assert(s.players.p1.hand.includes(BARAKIRI), "バラキリが手札に加わった")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("ヤタガライ"), "ヤタガライのオープン時手札選択が出た")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札に加えない" }) === null, "ヤタガライは手札に加えない")
    assert(!s.players.p1.hand.includes(YATAGARAI), "ヤタガライは手札に加わらない")
    // この節を持たないカードは、一緒にオープンしても手札に入らない
    const sMix = game("sd40-open-mix")
    sMix.players.p1.hand = []
    sMix.players.p1.deck.unshift(COST1, BARAKIRI)
    resolveAction(sMix, "p1", null, { type: "revealOpen", count: 2 })
    assert(sMix.players.p1.hand.length === 1 && sMix.players.p1.hand[0] === BARAKIRI, "バラキリだけが手札に加わり、ほかのカードは入らない")
    const sy = game("sd40-open-yata", true)
    sy.players.p1.deck.unshift(YATAGARAI)
    resolveAction(sy, "p1", null, { type: "revealOpen", count: 1 })
    assert(handleAction(sy, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "ヤタガライを手札に加える")
    assert(sy.players.p1.hand.includes(YATAGARAI) && !(sy.revealedCards?.cardIds ?? []).includes(YATAGARAI), "SD40-X03-e1: ヤタガライが手札に加わった")

    // SD40-004 アクセル（疲労スピリット1体バウンス→手元）＆手元からフラッシュ召喚
    const s2 = game("sd40-004-accel")
    const ownAttacker = put(s2, "p1", COST1, 1)
    const oppRested = put(s2, "p2", COST1, 1)
    oppRested.isRested = true
    s2.players.p1.hand = [BARAKIRI]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ownAttacker.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD40-004-e3" }) === null, "バラキリのアクセルを使用")
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p2.hand.includes(COST1), "相手の疲労スピリットが手札に戻った")
    assert(s2.players.p1.tegamoto.includes(BARAKIRI), "バラキリが手元に置かれた")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "flashSummon", effectId: "SD40-004-e2" } }) === null, "手元のバラキリをフラッシュ召喚")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === BARAKIRI), "バラキリが場に召喚された")

    // SD40-X03 アクセル（2体疲労→2体回復→手元）＆召喚時（ボイドから2コア）
    const s3 = game("sd40-x03")
    const r1 = put(s3, "p1", COST1, 1)
    const r2 = put(s3, "p1", COST1, 1)
    const r3 = put(s3, "p1", COST1, 1)
    r1.isRested = true
    r2.isRested = true
    r3.isRested = true
    put(s3, "p2", COST1, 1)
    put(s3, "p2", COST1, 1) // 相手は2体のみ
    s3.players.p1.hand = [YATAGARAI]
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const atk = put(s3, "p1", COST3, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SD40-X03-e2" }) === null, "ヤタガライのアクセルを使用")
    assert(s3.players.p2.field.spirits.every((x) => x.isRested), "相手2体が疲労した")
    const refreshedCount = [r1, r2, r3, atk].filter((x) => !x.isRested).length
    assert(refreshedCount === 2, `疲労させた2体ぶん自分のスピリットが2体回復（実際: ${refreshedCount}）`)
    assert(s3.players.p1.tegamoto.includes(YATAGARAI), "ヤタガライが手元に置かれた")

    // 召喚時効果：ボイドから2コア
    const s4 = game("sd40-x03-summon")
    s4.players.p1.hand = [YATAGARAI]
    assert(handleAction(s4, "p1", { type: "summon", handIndex: 0 }) === null, "ヤタガライを召喚")
    const yata = s4.players.p1.field.spirits.find((x) => x.cardId === YATAGARAI)!
    assert(yata.cores === 3, `維持1コア+ボイド2コア=3コア（実際: ${yata.cores}）`)
}

console.log("=== 7. SD40-X01 忍頭領ソウルドラゴン・焔影：【無限焔】（対話指定アタック＋破壊時ライフ＆回復）＆Lv2ドロー＆バースト封じ ===")
{
    const s = game("sd40-x01", true)
    const sd = put(s, "p1", SOUL_DRAGON, 3) // Lv2 (BP12000)
    const oppSp = put(s, "p2", COST1, 1) // BP1000
    placeBurst(s, "p2", "BS14-099") // ライフ減少後バースト等（相手バースト封じ確認用）
    const handBefore = s.players.p1.hand.length
    const p2LifeBefore = s.players.p2.life

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sd.instanceId }) === null, "ソウルドラゴン・焔影でアタック")
    // 任意誘発【無限焔】の確認と対象選択
    if (s.pendingChoice?.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "無限焔を発揮")
    }
    assert(s.pendingChoice?.kind === "target", "指定アタックの対象選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId }) === null, "相手スピリットを指定")
    assert(s.players.p1.hand.length === handBefore + 1, "Lv2アタック時で1枚ドロー")
    closeFlash(s)
    // 指定アタックにより oppSp が自動でブロックしてバトル解決へ進む
    closeFlash(s)
    assert(s.players.p2.life === p2LifeBefore - 1, `バトル相手破壊によりシンボル1ぶん相手ライフが1減った（前:${p2LifeBefore} 後:${s.players.p2.life}）`)
    assert(!sd.isRested, "ソウルドラゴン・焔影が回復した")
    assert(s.players.p2.burst !== null, "Lv2バースト封じで相手のバーストは発動しない")
}

console.log("=== 8. SD41-002 魔界霧竜ミストヴルム：手札・トラッシュからの無償フラッシュ召喚（手札2枚破棄・ターン1回同名） ===")
{
    // 手札から召喚（手札2枚破棄）→ 同名ターン1回でトラッシュからの2体目は不可
    const s = game("sd41-002-hand")
    const atk = put(s, "p1", COST1, 1)
    s.players.p1.hand = [MISTWURM, COST0, COST1]
    s.players.p1.trashCards = [MISTWURM]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const resBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "SD41-002-e1" } }) === null, "手札からミストヴルムを無償フラッシュ召喚")
    assert(s.players.p1.hand.length === 0, "手札2枚が破棄された")
    assert(s.players.p1.reserve === resBefore - 1, "召喚コスト0・維持1コアのみ消費")
    // 同ターン内に2体目をトラッシュから出そうとしても拒否
    s.players.p1.hand = [COST0, COST1]
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const errSecond = handleAction(s, "p1", { type: "summonFromTrash", trashIndex: 0 })
    assert(errSecond !== null, "ターン1回同名制限で2体目はトラッシュからも召喚できない")

    // トラッシュから召喚（手札1枚しか無いと拒否、2枚なら成功）
    const s2 = game("sd41-002-trash")
    const atk2 = put(s2, "p1", COST1, 1)
    s2.players.p1.trashCards = [MISTWURM]
    s2.players.p1.hand = [COST0]
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    const errOneHand = handleAction(s2, "p1", { type: "summonFromTrash", trashIndex: 0 })
    assert(errOneHand !== null, "手札1枚ではトラッシュから召喚できない")
    s2.players.p1.hand.push(COST1)
    const res2Before = s2.players.p1.reserve
    assert(handleAction(s2, "p1", { type: "summonFromTrash", trashIndex: 0 }) === null, "手札2枚破棄でトラッシュからミストヴルムを無償召喚")
    assert(s2.players.p1.hand.length === 0, "手札2枚が破棄された")
    assert(s2.players.p1.reserve === res2Before - 1, "召喚コスト0・維持1コアのみ消費")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === MISTWURM), "ミストヴルムが場に出た")
}

console.log("=== 9. SD41-X01 魔界幻龍ジークフリード・ネクロ：《煌臨》・【煌霊術】・Lv2ブロック時破壊強制 ===")
{
    const s = game("sd41-x01", true)
    const origin = put(s, "p1", SOUL_DRAGON, 3) // コスト6（煌臨元）
    s.players.p1.hand = [SIEGFRIED_NECRO]
    s.players.p1.soulCore = { zone: "reserve" }
    // トラッシュにコスト0, 1, 3×2, 6, 9を用意（コスト3は2枚あるが1枚だけ召喚）
    s.players.p1.trashCards = [COST0, COST1, COST3, COST3, DIANUS, SIEGFRIED_NECRO]
    put(s, "p2", COST1, 1)
    put(s, "p2", COST1, 1)

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: origin.instanceId }) === null, "アタック")
    // 無限焔は断る
    if (s.pendingChoice?.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![1]! }) === null, "無限焔は使わない")
    }
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: origin.instanceId }) === null, "ジークフリード・ネクロを煌臨")
    // 【煌霊術】発動確認 → コスト0・1・3・6・9を対話で選ぶ（コスト6はスキップして任意確認）
    if (s.pendingChoice?.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "煌霊術を発揮")
    }
    let summonedByKoureijutsu = 0
    let skippedSix = false
    let loop = 0
    while (s.pendingChoice && loop++ < 25) {
        if (s.pendingChoice.kind === "card") {
            const indices = s.pendingChoice.cardIndices ?? []
            const firstIdx = indices[0]
            const cid = firstIdx !== undefined ? s.players.p1.trashCards[firstIdx] : undefined
            if (cid === DIANUS && !skippedSix) {
                skippedSix = true
                assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "コスト6はスキップ")
            } else if (firstIdx !== undefined) {
                summonedByKoureijutsu++
                assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: firstIdx }) === null, `トラッシュから召喚(${cid})`)
            } else {
                break
            }
        } else if (s.pendingChoice.kind === "option") {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "選択肢に応答")
        } else {
            break
        }
    }
    assert(summonedByKoureijutsu === 4 && skippedSix, `コスト0/1/3/9の4体を召喚しコスト6をスキップ（実際: ${summonedByKoureijutsu}）`)
    assert(s.players.p1.trashCards.filter((id) => id === COST3).length === 1, "コスト3は1枚だけ召喚され、もう1枚はトラッシュに残る")
    assert(s.players.p1.trashCards.includes(DIANUS), "スキップしたコスト6はトラッシュに残る")

    // Lv2『自分のアタックステップ』：古竜/星竜/呪鬼のアタック時、相手は1体破壊しないとブロックできない
    const s2 = game("sd41-x01-blockcost")
    const necro = put(s2, "p1", SIEGFRIED_NECRO, 2) // Lv2 (古竜/星竜/呪鬼)
    const opp1 = put(s2, "p2", COST1, 1)
    put(s2, "p2", COST1, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: necro.instanceId }) === null, "ネクロでアタック")
    closeFlash(s2)
    // ブロックコスト（相手のスピリット1体破壊）が要求される
    assert(handleAction(s2, "p2", { type: "block", instanceId: opp1.instanceId }) === null, "相手が1体破壊してブロック")
    closeFlash(s2)
    assert(s2.players.p2.field.spirits.length === 0, "ブロックコストの1体＋バトル敗北のブロッカーで両方破壊された")

    // 否定：Lv1ではブロックコストが掛からない
    const s3 = game("sd41-x01-lv1")
    const necroLv1 = put(s3, "p1", SIEGFRIED_NECRO, 1) // Lv1
    const oppA = put(s3, "p2", COST1, 1)
    const oppB = put(s3, "p2", COST1, 1)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: necroLv1.instanceId }) === null, "Lv1ネクロでアタック")
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: oppA.instanceId }) === null, "Lv1ではコスト無しでブロック")
    closeFlash(s3)
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppB.instanceId), "Lv1では他のスピリットが破壊されず残る")
}

console.log("=== 10. openBothCompareCost（BS29-081）＋ SD40-004 オープン時手札加算（コストはオープン時点の値・デッキ下に戻さない） ===")
{
    const s = game("sd40-open-both-compare", true)
    const oppSp = put(s, "p2", COST1, 1)
    oppSp.cores = 1
    // 自分のデッキ上は SD40-004（コスト2）、相手のデッキ上は COST0（コスト0）
    s.players.p1.deck.unshift(BARAKIRI)
    s.players.p2.deck.unshift(COST0)
    const bpBefore = effectiveBp(s, "p2", oppSp)
    resolveAction(s, "p1", null, {
        type: "openBothCompareCost",
        then: { type: "timedEffect", duration: "turn", content: [{ type: "bp", amount: -15000 }], filter: { kinds: ["spirit", "ultimate"] } },
    })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("甲蛾忍バラキリ"), "openBothCompareCost でバラキリの確認が出た")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "バラキリを手札に加える")
    assert(s.players.p1.hand.includes(BARAKIRI), "バラキリが手札に加わった")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] !== BARAKIRI, "手札に加えたバラキリはデッキ下に戻らない")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === COST0, "手札に加えなかった相手のカードはデッキ下に戻る")
    assert(effectiveBp(s, "p2", oppSp) === Math.max(0, bpBefore - 15000), "オープン時点のコスト（2>=0）で比較され BP-15000 が掛かった")

    // コストが相手より低い場合（2 < 3）は BP が変わらない
    const s2 = game("sd40-open-both-compare-low", true)
    const oppSp2 = put(s2, "p2", COST1, 1)
    s2.players.p1.deck.unshift(BARAKIRI)
    s2.players.p2.deck.unshift(COST3)
    const bpBefore2 = effectiveBp(s2, "p2", oppSp2)
    resolveAction(s2, "p1", null, {
        type: "openBothCompareCost",
        then: { type: "timedEffect", duration: "turn", content: [{ type: "bp", amount: -15000 }], filter: { kinds: ["spirit", "ultimate"] } },
    })
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "手札に加える" }) === null, "バラキリを手札に加える(低コスト)")
    assert(s2.players.p1.hand.includes(BARAKIRI), "バラキリが手札に加わった(低コスト)")
    assert(effectiveBp(s2, "p2", oppSp2) === bpBefore2, "オープン時点のコスト（2<3）のため BP は変わらない")
}

console.log("=== 11. openBothSummon（P15-19）＋ SD40-004 オープン時手札加算（手札に行ったカードは召喚対象から外れる） ===")
{
    const s = game("sd40-open-both-summon", true)
    s.players.p2.deck.unshift(BARAKIRI)
    s.players.p1.deck.unshift(COST1)
    resolveAction(s, "p1", null, { type: "openBothSummon", pick: { cardType: "spirit" } })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2" && s.pendingChoice.prompt.includes("甲蛾忍バラキリ"), "openBothSummon でバラキリの確認が持ち主(p2)に出た")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "手札に加える" }) === null, "相手のバラキリを手札に加える")
    assert(s.players.p2.hand.includes(BARAKIRI), "相手のバラキリが手札に加わった")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === BARAKIRI), "手札に加えたバラキリは召喚されない")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] !== BARAKIRI, "手札に加えたバラキリはデッキ下に戻らない")
    // 自分の COST1 は通常通り召喚確認へ進む
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("ロクケラトプス"), "自分のカードは召喚確認へ進む")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚しない" }) === null, "召喚しないを選択")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === COST1, "召喚しなかった自分のカードはデッキ下に戻る")
}

console.log("=== 12. 手札を増やせない間（BS15-052）：聞かずにオープンされたまま元の効果の続きへ進む ===")
{
    const s = game("sd40-hand-gain-blocked", true)
    put(s, "p2", "BS15-052", 1) // お互い、効果で手札を増やせない
    s.players.p1.deck.unshift(BARAKIRI)
    resolveAction(s, "p1", null, { type: "revealOpen", count: 1 })
    assert(s.pendingChoice === null, "手札を増やせない間は選択待ちにならない")
    assert(!s.players.p1.hand.includes(BARAKIRI), "バラキリは手札に加わらない")
    assert(!s.players.p1.trashCards.includes(BARAKIRI), "バラキリはトラッシュへ置かれない")
    assert(s.revealedCards?.cardIds.includes(BARAKIRI) === true, "バラキリはオープンされたまま残る")
}

console.log("すべてのチェックに合格しました 🎉（part1929）")
