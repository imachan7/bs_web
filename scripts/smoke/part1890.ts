// smoke パート1890（BS41 u03：既存部品だけで書ける緑14枚の全エントリ発火＋条件不成立）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instColors } from "../../shared/rules"
import { trashFrozen } from "../../shared/rules/constraints"
import { coreRemovalAllowed } from "../../shared/rules/coreGate"

const C024 = "BS41-024" // アルファードン（緑・コスト2・剣獣）
const C027 = "BS41-027" // 王獣一族タテガーミン（緑・コスト4・剣獣）
const C028 = "BS41-028" // 勇輝鳥カスミライチョウ（緑・コスト4・輝属/爪鳥）
const C029 = "BS41-029" // 煌角皇ゲルツルード（緑・コスト5・殻人）
const C034 = "BS41-034" // 王獣一族ブレードユース（緑・コスト7・剣獣）
const C035 = "BS41-035" // 暁の煌爵アカエリオウ（緑・コスト8・爪鳥）
const C076 = "BS41-076" // 広大なる丘陵（緑・ネクサス・コスト3）
const C077 = "BS41-077" // 緑に飲まれた寺院（緑・ネクサス・コスト4）
const C088 = "BS41-088" // エンシェントハウリング（緑・マジック・コスト4）
const C089 = "BS41-089" // ペアレントアンドチルドレン（緑・マジック・コスト5）
const CRV05 = "BS41-RV005" // 用心棒アントマン（緑・コスト4・殻人/怪虫）
const CRV06 = "BS41-RV006" // 天帝ホウオウガ（緑・コスト10・虚神/爪鳥）

const CCP06 = "BS41-CP06" // 剣王獣ビャク・ガロウ
const CX03 = "BS41-X03" // 旋風王獣ブラスト・サーベル
const RED6 = "BS01-020" // 翼刃竜スティラノドン（赤・コスト6）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DRAW2 = "BS01-117" // ダブルドロー（赤・マジック・コスト4）
const BURST_LIFE = "BS14-092" // 烈光閃刃（赤・マジック・ライフ減少後バースト／トラッシュ回収）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C024).name === "アルファードン" && getCard(C024).cost === 2, "024確認")
    assert(getCard(C027).name === "王獣一族タテガーミン" && getCard(C027).cost === 4, "027確認")
    assert(getCard(C028).name === "勇輝鳥カスミライチョウ" && getCard(C028).cost === 4, "028確認")
    assert(getCard(C029).name === "煌角皇ゲルツルード" && getCard(C029).cost === 5, "029確認")
    assert(getCard(C034).name === "王獣一族ブレードユース" && getCard(C034).cost === 7, "034確認")
    assert(getCard(C035).name === "暁の煌爵アカエリオウ" && getCard(C035).cost === 8, "035確認")
    assert(getCard(C076).name === "広大なる丘陵" && getCard(C076).type === "nexus", "076確認")
    assert(getCard(C077).name === "緑に飲まれた寺院" && getCard(C077).type === "nexus", "077確認")
    assert(getCard(C088).name === "エンシェントハウリング" && getCard(C088).type === "magic", "088確認")
    assert(getCard(C089).name === "ペアレントアンドチルドレン" && getCard(C089).type === "magic", "089確認")
    assert(getCard(CRV05).name === "用心棒アントマン" && getCard(CRV05).cost === 4, "RV005確認")
    assert(getCard(CRV06).name === "天帝ホウオウガ" && getCard(CRV06).cost === 10, "RV006確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(DRAW2).name === "ダブルドロー" && getCard(DRAW2).type === "magic", "DRAW2確認")
    assert(getCard(BURST_LIFE).name === "烈光閃刃" && getCard(BURST_LIFE).type === "magic", "BURST_LIFE確認")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "ULTIMATE確認")
    assert(getCard(BRAVE).name === "剣鎧竜バスター・ドラゴン" && getCard(BRAVE).type === "brave", "BRAVE確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    enableSoulCore(s, { zone: "reserve" })
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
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

console.log("=== 1. BS41-024 アルファードン（e1: デッキ破棄保護＆無償召喚 / e2: Lv2青扱い） ===")
{
    // 1a: 相手のデッキ破棄効果で破棄されるとき、残りの破棄が止まり自身を無償召喚
    const s = game("c024-e1-summon")
    s.players.p1.deck = [VANILLA, C024, VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, undefined, "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C024), "024-e1: 破棄のかわりに無償召喚される")
    assert(s.players.p1.deck.length === 3, `024-e1: 2枚目の024で破棄が止まり残り3枚（実際: ${s.players.p1.deck.length}）`)

    // 1b: 対話モードで召喚を断っても、そのターンの間デッキは破棄されない（Q6523）
    const s2 = game("c024-e1-decline", true)
    s2.players.p1.deck = [C024, VANILLA, VANILLA, VANILLA]
    resolveAction(s2, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 4 }, undefined, undefined, "spirit")
    assert(s2.pendingChoice !== null, "024-e1: 召喚するか確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === C024), "024-e1: 断ると召喚されない")
    assert(s2.players.p1.deck.length === 3, `024-e1: 断っても残りの破棄が止まり3枚残る（実際: ${s2.players.p1.deck.length}）`)
    resolveAction(s2, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, undefined, "spirit")
    assert(s2.players.p1.deck.length === 3, "024-e1: 同じターンの追撃破棄も止まる")

    // 1c: e2 Lv2で緑かつ青として扱う（Q6525）。Lv1では緑のみ
    const s3 = game("c024-e2")
    const sp1 = putSpirit(s3, "p1", C024, 1)
    assert(instColors(sp1).includes("green") && !instColors(sp1).includes("blue"), "024-e2: Lv1は緑のみ")
    sp1.cores = 3
    refreshLevelAsOverrides(s3)
    const cols = instColors(sp1)
    assert(cols.includes("green") && cols.includes("blue"), "024-e2: Lv2は緑かつ青として扱う")
}

console.log("=== 2. BS41-027 王獣一族タテガーミン（e1: アタック時コア増加 / e2: Lv2相手トラッシュ凍結） ===")
{
    // 2a: 疲労状態の相手スピリットがいるとき+2個
    const s = game("c027-e1-rested")
    const me = putSpirit(s, "p1", C027, 1)
    putSpirit(s, "p2", VANILLA, 1, true)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.cores === 3, `027-e1: 相手疲労ありでコア+2（期待3, 実際${me.cores}）`)

    // 2b: 疲労状態の相手スピリットがいないとき+1個
    const s2 = game("c027-e1-fresh")
    const me2 = putSpirit(s2, "p1", C027, 1)
    putSpirit(s2, "p2", VANILLA, 1, false)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(me2.cores === 2, `027-e1: 相手疲労なしでコア+1（期待2, 実際${me2.cores}）`)

    // 2c: e2 Lv2で相手トラッシュのスピリットカードが凍結（ブレイヴは対象外）、Lv1では凍結しない
    const s3 = game("c027-e2")
    const me3 = putSpirit(s3, "p1", C027, 1)
    assert(!trashFrozen(s3, "p2", VANILLA), "027-e2: Lv1では相手トラッシュのスピリットは凍結しない")
    me3.cores = 2
    refreshLevelAsOverrides(s3)
    assert(trashFrozen(s3, "p2", VANILLA), "027-e2: Lv2で相手トラッシュのスピリットが凍結")
    assert(!trashFrozen(s3, "p2", BRAVE), "027-e2: ブレイヴカードは凍結対象外")
    assert(!trashFrozen(s3, "p1", VANILLA), "027-e2: 自分のトラッシュは凍結しない")
}

console.log("=== 3. BS41-028 勇輝鳥カスミライチョウ（e1: 誕晶神/輝属バトル中バースト封じ） ===")
{
    // 3a: 自身（輝属）がバトル中、相手はバーストを発動できない
    const s = game("c028-e1-lock")
    const me = putSpirit(s, "p1", C028, 1)
    placeBurst(s, "p2", BURST_LIFE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.burst !== null, "028-e1: 輝属バトル中は相手のライフ減少後バーストが発動できない")

    // 3b: 関係ない系統のスピリットのアタックでは相手バーストが発動できる
    const s2 = game("c028-e1-unlock")
    putSpirit(s2, "p1", C028, 1)
    const other = putSpirit(s2, "p1", VANILLA, 1)
    placeBurst(s2, "p2", BURST_LIFE)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: other.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    takeLifeAndResolve(s2, "p2")
    assert(s2.players.p2.burst === null, "028-e1: 対象外系統のバトルでは相手バーストが発動する")
}

console.log("=== 4. BS41-029 煌角皇ゲルツルード（e1: 煌臨殻人 / e2: 煌臨時2体疲労 / e3: Lv2アタック時煌臨元召喚＆+2コア） ===")
{
    // 4a: 殻人スピリットに煌臨して相手2体を疲労。非殻人には煌臨できない
    const s = game("c029-e1-e2")
    const host = putSpirit(s, "p1", CRV05, 3) // 殻人・コア3
    const nonKaku = putSpirit(s, "p1", VANILLA, 1)
    const e1 = putSpirit(s, "p2", VANILLA, 1)
    const e2 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C029]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: nonKaku.instanceId })
    handleAction(s, "p2", { type: "pass" })
    // 非殻人への煌臨は拒否される
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonKaku.instanceId })
    assert(nonKaku.cardId === VANILLA, "029-e1: 殻人でないスピリットには煌臨できない")
    // 殻人への煌臨は成功し、e2で相手2体が疲労する
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(host.cardId === C029 && (host.kourinOrigins?.includes(CRV05) ?? false), "029-e1: 殻人スピリットに煌臨できる")
    assert(e1.isRested && e2.isRested, "029-e2: 煌臨時で相手スピリット2体が疲労する")

    // 4b: e3 Lv2アタック時、煌臨元の殻人を無償召喚し自身にコア+2
    const s2 = game("c029-e3-ok")
    const g = putSpirit(s2, "p1", C029, 3) // Lv2
    g.kourinOrigins = [CRV05]
    refreshLevelAsOverrides(s2)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: g.instanceId })
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === CRV05), "029-e3: 煌臨元の殻人が無償召喚される")
    assert(g.cores === 5, `029-e3: 召喚成功で自身にコア+2（期待5, 実際${g.cores}）`)

    // 4c: e3 条件不成立（Lv1／煌臨元に殻人が無い）
    const s3 = game("c029-e3-no")
    const gNo = putSpirit(s3, "p1", C029, 3)
    gNo.kourinOrigins = [VANILLA] // 殻人でない
    refreshLevelAsOverrides(s3)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: gNo.instanceId })
    assert(s3.players.p1.field.spirits.length === 1 && gNo.cores === 3, "029-e3: 煌臨元に殻人が無ければ召喚もコア増加も起きない")
}

console.log("=== 5. BS41-034 王獣一族ブレードユース（e1: 手札増加バースト / e2: 召喚時2択 / e3: Lv2剣獣バースト封じ） ===")
{
    // 5a: 相手の効果で相手の手札が増えた後にバースト発動して召喚（モード1選択）
    const s = game("c034-e1-e2-mode1", true)
    placeBurst(s, "p2", C034)
    s.players.p1.hand = [DRAW2]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    // p2 のバースト発動確認に答える
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "034-e1: 相手のドロー効果後にバースト確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 置くコア選択に答える（Lv1で1個）
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    // 召喚時のモード選択（モード1: 自身に1個）
    assert(s.pendingChoice?.kind === "option", "034-e2: 召喚時の2択が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: "ボイドからコア1個をこのスピリットに置く" })
    const summoned = s.players.p2.field.spirits.find((sp) => sp.cardId === C034)
    assert(summoned !== undefined && summoned.cores === 2, `034-e1/e2: バースト召喚＋モード1でコア2個（実際: ${summoned?.cores}）`)

    // 5b: e2 モード2（【旋風】を持つ自分のスピリットにボイドからコア3個）
    const s2 = game("c034-e2-mode2", true)
    const senpuAlly = putSpirit(s2, "p1", CRV06, 1) // 旋風持ち
    s2.players.p1.hand = [C034]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.pendingChoice?.kind === "option", "034-e2: 召喚時の2択が出る（モード2）")
    handleAction(s2, "p1", { type: "resolveChoice", option: "ボイドからコア3個を【旋風】を持つ自分のスピリットに置く" })
    assert(senpuAlly.cores === 4, `034-e2: モード2で旋風持ちにコア+3（期待4, 実際${senpuAlly.cores}）`)

    // 5c: e3 Lv2で剣獣バトル中は相手バースト封じ、Lv1では封じない
    const s3 = game("c034-e3-lv2")
    const bu2 = putSpirit(s3, "p1", C034, 3) // Lv2
    placeBurst(s3, "p2", BURST_LIFE)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: bu2.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    takeLifeAndResolve(s3, "p2")
    assert(s3.players.p2.burst !== null, "034-e3: Lv2剣獣バトル中は相手バースト不可")

    const s4 = game("c034-e3-lv1")
    const bu1 = putSpirit(s4, "p1", C034, 1) // Lv1
    placeBurst(s4, "p2", BURST_LIFE)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: bu1.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    takeLifeAndResolve(s4, "p2")
    assert(s4.players.p2.burst === null, "034-e3: Lv1では相手バーストが発動できる")
}

console.log("=== 6. BS41-035 暁の煌爵アカエリオウ（e1: 煌臨コスト5以上 / e2: 召喚時+3 / e3: 煌臨時回復＆疲労 / e4: 煌臨中Lv2アタック時） ===")
{
    // 6a: 通常召喚でe2だけ発揮し、e3は発揮しない（Q6547）
    const s = game("c035-e2")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C035]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const ak = s.players.p1.field.spirits.find((sp) => sp.cardId === C035)
    assert(ak !== undefined && ak.cores === 4, `035-e2: 召喚時でボイドから+3（期待4, 実際${ak?.cores}）`)
    assert(!oppSp.isRested, "035-e2: 召喚では煌臨時効果は発揮しない")

    // 6b: コスト5以上に煌臨でe3だけ発揮しe2は発揮しない。コスト4以下には煌臨できない
    const s2 = game("c035-e1-e3")
    const host5 = putSpirit(s2, "p1", C029, 2, true) // コスト5・疲労
    const host4 = putSpirit(s2, "p1", C027, 1) // コスト4
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C035]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host4.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host4.instanceId })
    assert(host4.cardId === C027, "035-e1: コスト4以下には煌臨できない")
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host5.instanceId })
    assert(host5.cardId === C035 && !host5.isRested, "035-e1/e3: コスト5以上に煌臨し、煌臨時で自身が回復する")
    assert(opp2.isRested, "035-e3: 煌臨時で相手スピリット1体が疲労する")
    assert(host5.cores === 2, "035-e3: 煌臨では召喚時効果(+3)は発揮しない")

    // 6c: e4 煌臨中Lv2アタック時、煌臨元2枚でコア+2。非煌臨中は発揮しない
    const s3 = game("c035-e4-ok")
    const akK = putSpirit(s3, "p1", C035, 3)
    akK.kourinOrigins = [C029, C027]
    refreshLevelAsOverrides(s3)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: akK.instanceId })
    assert(akK.cores === 5, `035-e4: 煌臨元2枚でコア+2（期待5, 実際${akK.cores}）`)

    const s4 = game("c035-e4-no")
    const akNo = putSpirit(s4, "p1", C035, 3)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: akNo.instanceId })
    assert(akNo.cores === 3, "035-e4: 煌臨中でなければコアは増えない")
}

console.log("=== 7. BS41-076 広大なる丘陵（e1: 相手エンドステップオープン重複不可 / e2: Lv2疲労コア0個不可） ===")
{
    // 7a: 相手のエンドステップに相手スピリット2体で2枚オープン、旋風1枚を手札・残り破棄。同名2つでも1回だけ
    const s = game("c076-e1")
    putNexus(s, "p2", C076, 0)
    putNexus(s, "p2", C076, 0) // 重複テスト用
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = []
    s.players.p2.trashCards = []
    s.players.p2.deck = [VANILLA, CRV06, VANILLA, CRV06, VANILLA] // 上から2枚: VANILLA, CRV06（3枚目はp2のドローステップ用）
    endTurn(s) // p1のエンドステップを通過 → p2のe1が発火
    assert(s.players.p2.hand.filter((c) => c === CRV06).length === 1, `076-e1: 旋風スピリット1枚を手札に加える（重複なし。手札: ${s.players.p2.hand.join(",")}）`)
    assert(s.players.p2.trashCards.length === 1, `076-e1: 残り1枚を破棄（トラッシュ: ${s.players.p2.trashCards.length}）`)

    // 7b: e2 Lv2で疲労状態のスピリット/アルティメットのコアは0個にならない（Q22804）
    const s2 = game("c076-e2")
    const nx = putNexus(s2, "p1", C076, 0) // Lv1
    const rSp = putSpirit(s2, "p1", VANILLA, 1, true)
    const fSp = putSpirit(s2, "p1", VANILLA, 1, false)
    const rUlt = putUltimate(s2, "p2", ULTIMATE, 1, true)
    assert(coreRemovalAllowed(s2, { ownerPid: "p1", target: rSp, amount: 1, cause: "cost", actorPid: "p1" }) === 1, "076-e2: Lv1では疲労スピリットから0個にできる")
    nx.cores = 2
    refreshLevelAsOverrides(s2)
    assert(coreRemovalAllowed(s2, { ownerPid: "p1", target: rSp, amount: 1, cause: "cost", actorPid: "p1" }) === 0, "076-e2: Lv2で疲労スピリットのコアはコスト支払いで0個にできない")
    assert(coreRemovalAllowed(s2, { ownerPid: "p2", target: rUlt, amount: 1, cause: "effect", actorPid: "p1" }) === 0, "076-e2: Lv2で相手疲労アルティメットのコアも効果で0個にできない")
    assert(coreRemovalAllowed(s2, { ownerPid: "p1", target: fSp, amount: 1, cause: "cost", actorPid: "p1" }) === 1, "076-e2: 回復状態のスピリットは0個にできる")
}

console.log("=== 8. BS41-077 緑に飲まれた寺院（e1: 相手アタックステップライフ減少ドロー / e2: Lv2相手トラッシュ凍結） ===")
{
    // 8a: 相手アタックステップにライフ2個減ると2枚ドロー（Q22805）
    const s = game("c077-e1-ok")
    putNexus(s, "p2", C077, 0)
    const handBefore = s.players.p2.hand.length
    handleAction(s, "p1", { type: "nextPhase" }) // p1のアタックステップ＝p2から見て相手のアタックステップ
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 2, dest: "reserve" }, undefined)
    assert(s.players.p2.hand.length === handBefore + 2, `077-e1: ライフ2個減少で2枚ドロー（期待${handBefore + 2}, 実際${s.players.p2.hand.length}）`)

    // 8b: メインステップのライフ減少ではドローしない
    const s2 = game("c077-e1-main")
    putNexus(s2, "p2", C077, 0)
    const handBefore2 = s2.players.p2.hand.length
    resolveAction(s2, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined)
    assert(s2.players.p2.hand.length === handBefore2, "077-e1: メインステップではドローしない")

    // 8c: e2 Lv2で相手のトラッシュのスピリット/ブレイヴが凍結、マジックは対象外、Lv1は凍結しない
    const s3 = game("c077-e2")
    const nx3 = putNexus(s3, "p1", C077, 0) // Lv1
    assert(!trashFrozen(s3, "p2", VANILLA) && !trashFrozen(s3, "p2", BRAVE), "077-e2: Lv1では凍結しない")
    nx3.cores = 1
    refreshLevelAsOverrides(s3)
    assert(trashFrozen(s3, "p2", VANILLA) && trashFrozen(s3, "p2", BRAVE), "077-e2: Lv2で相手トラッシュのスピリット・ブレイヴが凍結")
    assert(!trashFrozen(s3, "p2", DRAW2), "077-e2: マジックは凍結対象外")
}

console.log("=== 9. BS41-088 エンシェントハウリング（e1: 消滅/破壊後バースト / e2: フラッシュコスト5以下全疲労） ===")
{
    // 9a: 相手による自分のスピリット破壊後にバースト発動し、相手2体ぶんオープン→剣獣無償召喚→残破棄
    const s = game("c088-e1")
    placeBurst(s, "p2", C088)
    const victim = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", C027, 1)
    s.players.p2.deck = [DRAW2, C024, VANILLA] // 上2枚: DRAW2, C024（剣獣）
    s.players.p2.trashCards = []
    destroySpirit(s, "p2", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C024), "088-e1: 破壊後バーストで剣獣スピリットを無償召喚")
    assert(s.players.p2.trashCards.includes(DRAW2), "088-e1: 残ったカードは破棄される")

    // 9a2: 相手による消滅でも発動し、自分の効果による破壊では発動しない
    const sVanish = game("c088-e1-vanish")
    placeBurst(sVanish, "p2", C088)
    const victimV = putSpirit(sVanish, "p2", VANILLA, 1)
    putSpirit(sVanish, "p1", VANILLA, 1)
    sVanish.players.p2.deck = [C024, VANILLA]
    destroySpirit(sVanish, "p2", victimV.instanceId, "deplete", { sourcePid: "p1", sourceType: "spirit" })
    assert(sVanish.players.p2.field.spirits.some((sp) => sp.cardId === C024), "088-e1: 相手による消滅でもバースト発動して剣獣を無償召喚")

    const sSelf = game("c088-e1-self")
    placeBurst(sSelf, "p2", C088)
    const victimS = putSpirit(sSelf, "p2", VANILLA, 1)
    putSpirit(sSelf, "p1", VANILLA, 1)
    sSelf.players.p2.deck = [C024, VANILLA]
    destroySpirit(sSelf, "p2", victimS.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sSelf.players.p2.burst !== null, "088-e1: 自分の効果による破壊ではバースト発動しない")

    // 9b: e2 フラッシュでコスト5以下の相手スピリットすべてを疲労、コスト6以上は疲労しない
    const s2 = game("c088-e2")
    const eLow = putSpirit(s2, "p2", C029, 1) // コスト5
    const eHigh = putSpirit(s2, "p2", C034, 1) // コスト7
    s2.players.p1.hand = [C088]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(eLow.isRested && !eHigh.isRested, "088-e2: コスト5以下のみ疲労し、コスト7は疲労しない")
}

console.log("=== 10. BS41-089 ペアレントアンドチルドレン（e1: 疲労1体バウンス＋煌臨中緑ありで2体回復） ===")
{
    // 10a: 煌臨中の自分の緑スピリットがいるとき、相手疲労1体を手札に戻し自分2体を回復
    const s = game("c089-e1-kourin")
    const oppRested = putSpirit(s, "p2", VANILLA, 1, true)
    const ownK = putSpirit(s, "p1", C029, 1, true)
    ownK.kourinOrigins = [CRV05]
    const own2 = putSpirit(s, "p1", C024, 1, true)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [C089]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "089-e1: 相手疲労スピリットを手札に戻す")
    assert(!ownK.isRested && !own2.isRested, "089-e1: 煌臨中緑ありで自分のスピリット2体が回復")

    // 10b: 煌臨中の自分の緑スピリットがいないときは回復しない
    const s2 = game("c089-e1-nokourin")
    const oppRested2 = putSpirit(s2, "p2", VANILLA, 1, true)
    const ownPlain = putSpirit(s2, "p1", C029, 1, true)
    s2.players.p1.hand = [C089]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested2.instanceId), "089-e1: 相手疲労スピリットを手札に戻す")
    assert(ownPlain.isRested, "089-e1: 煌臨中緑がいなければ自分のスピリットは回復しない")
}

console.log("=== 11. BS41-RV005 用心棒アントマン（e1: バトル中バースト封じ / e2: アタック時連鎖 / e3: ブロック時連鎖） ===")
{
    // 11a: 赤シンボル2つでアタック：BP以下1体破壊＋BP+10000＋相手バースト不可
    const s = game("rv005-e1-e2-red2")
    const ant = putSpirit(s, "p1", CRV05, 1) // BP5000
    putSpirit(s, "p1", VANILLA, 1) // 赤シンボル1
    putSpirit(s, "p1", VANILLA, 1) // 赤シンボル2
    const oppSmall = putSpirit(s, "p2", VANILLA, 1) // BP1000 <= 5000
    placeBurst(s, "p2", BURST_LIFE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ant.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "RV005-e2: 赤1で自分のBP以下の相手スピリット1体を破壊")
    assert(effectiveBp(s, "p1", ant) === 15000, `RV005-e2: 赤2でバトル中BP+10000（期待15000, 実際${effectiveBp(s, "p1", ant)}）`)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.burst !== null, "RV005-e1: バトル中は相手バースト不可")

    // 11b: 赤シンボル0個でアタック：連鎖どちらも発揮しない
    const s2 = game("rv005-e2-red0")
    const ant0 = putSpirit(s2, "p1", CRV05, 1)
    const oppSmall2 = putSpirit(s2, "p2", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ant0.instanceId })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall2.instanceId), "RV005-e2: 赤シンボル0では破壊しない")
    assert(effectiveBp(s2, "p1", ant0) === 5000, "RV005-e2: 赤シンボル0ではBP+10000しない")

    // 11c: e3 ブロック時連鎖（赤シンボル2つで破壊＋BP+10000）
    const s3 = game("rv005-e3-block")
    const atk = putSpirit(s3, "p1", C035, 1) // BP8000
    const oppTarget = putSpirit(s3, "p1", VANILLA, 1) // BP1000 <= 5000
    const antBlk = putSpirit(s3, "p2", CRV05, 1) // BP5000
    putSpirit(s3, "p2", VANILLA, 1) // 赤シンボル1
    putSpirit(s3, "p2", VANILLA, 1) // 赤シンボル2
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "block", instanceId: antBlk.instanceId })
    assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "RV005-e3: ブロック時赤1でBP以下1体を破壊")
    assert(effectiveBp(s3, "p2", antBlk) === 15000, `RV005-e3: ブロック時赤2でBP+10000（期待15000, 実際${effectiveBp(s3, "p2", antBlk)}）`)
}

console.log("=== 12. BS41-RV006 天帝ホウオウガ（e1: 煌臨コスト6以上Lv3 / e2: 召喚時旋風3 / e3: 煌臨時旋風3 / e4: 煌臨中Lv3アタック時フラッシュ回復） ===")
{
    // 12a: e2 召喚時【旋風：3】で相手スピリット/アルティメット3体を重疲労
    const s = game("rv006-e2")
    const t1 = putSpirit(s, "p2", VANILLA, 1)
    const t2 = putSpirit(s, "p2", VANILLA, 1)
    const t3 = putUltimate(s, "p2", ULTIMATE, 1)
    s.players.p1.hand = [CRV06]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(t1.heavyRested === true && t2.heavyRested === true && t3.heavyRested === true, "RV006-e2: 召喚時【旋風：3】で相手スピリット/アルティメット3体が重疲労")

    // 12b: e1 コスト6以上＆Lv3に煌臨（Lv2には煌臨不可）＋e3 煌臨時【旋風：3】
    const s2 = game("rv006-e1-e3")
    const hostLv2 = putSpirit(s2, "p1", C034, 3) // コスト7・Lv2
    const hostLv3 = putSpirit(s2, "p1", C034, 5) // コスト7・Lv3
    const u1 = putSpirit(s2, "p2", VANILLA, 1)
    const u2 = putSpirit(s2, "p2", VANILLA, 1)
    const u3 = putUltimate(s2, "p2", ULTIMATE, 1)
    s2.players.p1.hand = [CRV06]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: hostLv2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLv2.instanceId })
    assert(hostLv2.cardId === C034, "RV006-e1: Lv2のスピリットには煌臨できない")
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLv3.instanceId })
    assert(hostLv3.cardId === CRV06, "RV006-e1: コスト6以上＆Lv3に煌臨できる")
    assert(u1.heavyRested === true && u2.heavyRested === true && u3.heavyRested === true, "RV006-e3: 煌臨時【旋風：3】で3体が重疲労")

    // 12c: e4 【煌臨中】Lv3 アタック中フラッシュでリザーブ1個をボイドへ置き回復
    const s3 = game("rv006-e4-ok")
    const ho = putSpirit(s3, "p1", CRV06, 5) // Lv3
    ho.kourinOrigins = [C034]
    refreshLevelAsOverrides(s3)
    const reserveBefore = s3.players.p1.reserve
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: ho.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(ho.isRested, "RV006-e4: アタック宣言後は疲労状態")
    handleAction(s3, "p1", { type: "activateAbility", instanceId: ho.instanceId, effectId: "BS41-RV006-e4" })
    assert(!ho.isRested && s3.players.p1.reserve === reserveBefore - 1, "RV006-e4: リザーブ1個をボイドへ置いて回復する")

    // 12d: e4 条件不成立（煌臨中でない）
    const s4 = game("rv006-e4-no")
    const hoNo = putSpirit(s4, "p1", CRV06, 5)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: hoNo.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "activateAbility", instanceId: hoNo.instanceId, effectId: "BS41-RV006-e4" })
    assert(hoNo.isRested, "RV006-e4: 煌臨中でなければ起動できない")
}

console.log("=== 13. BS41-CP06 剣王獣ビャク・ガロウ（重疲労状態の相手の数だけ手札を破棄） ===")
{
    const run = (seed: string, cores: number, hand: number, enemies: number): { left: number; heavy: number } => {
        const s = game(seed)
        const foes = Array.from({ length: enemies }, (_, i) => (i === 0 ? putUltimate(s, "p2", ULTIMATE, 1) : putSpirit(s, "p2", VANILLA, 1)))
        const at = putSpirit(s, "p1", CCP06, cores)
        s.players.p2.hand = Array.from({ length: hand }, () => VANILLA)
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: at.instanceId })
        const heavy = foes.filter((x) => x.heavyRested).length
        return { left: s.players.p2.hand.length, heavy }
    }
    const lv2 = getCard(CCP06).levels!.find((l) => l.level === 2)!.cores
    const ok = run("cp06-ok", lv2, 5, 2)
    assert(ok.heavy === 2 && ok.left === 3, `CP06: 重疲労2体で手札2枚を破棄（重疲労${ok.heavy}・手札${ok.left}）`)
    assert(run("cp06-hand4", lv2, 4, 2).left === 4, "CP06: 相手の手札が4枚なら破棄しない")
    const lv1 = run("cp06-lv1", 1, 5, 2)
    assert(lv1.heavy === 2 && lv1.left === 5, "CP06: Lv1は旋風だけ")
}

console.log("=== 14. BS41-X03 旋風王獣ブラスト・サーベル（煌臨・旋風・バトル終了時のライフ） ===")
{
    const lv2 = getCard(CX03).levels!.find((l) => l.level === 2)!.cores
    const s = game("x03-kourin")
    const red = putSpirit(s, "p1", RED6, 1)
    const host = putSpirit(s, "p1", C034, 1)
    const a = putSpirit(s, "p2", VANILLA, 1)
    const b = putUltimate(s, "p2", ULTIMATE, 1)
    s.players.p1.hand = [CX03]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: red.instanceId })
    assert(red.cardId === RED6, "X03: 緑でないスピリットには煌臨できない")
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(host.cardId === CX03 && a.heavyRested === true && b.heavyRested === true, "X03: 煌臨時に旋風で2体を重疲労")

    const battle = (seed: string, cores: number, origins: string[], heavyBefore: boolean): { heavy: number; lost: number; trash: number } => {
        const g = game(seed)
        const at = putSpirit(g, "p1", CX03, cores)
        if (origins.length > 0) at.kourinOrigins = origins
        const e1 = putSpirit(g, "p2", VANILLA, 1)
        const e2 = putSpirit(g, "p2", VANILLA, 1)
        if (heavyBefore) for (const e of [e1, e2]) { e.isRested = true; e.heavyRested = true }
        refreshLevelAsOverrides(g)
        const life = g.players.p2.life
        const trash = g.players.p2.trashCores
        handleAction(g, "p1", { type: "nextPhase" })
        handleAction(g, "p1", { type: "attack", instanceId: at.instanceId })
        handleAction(g, "p2", { type: "pass" })
        handleAction(g, "p1", { type: "pass" })
        handleAction(g, "p2", { type: "takeLife" })
        return { heavy: [e1, e2].filter((e) => e.heavyRested).length, lost: life - g.players.p2.life, trash: g.players.p2.trashCores - trash }
    }
    const sym = battle("x03-lv1", 1, [C034], false)
    assert(sym.heavy === 2 && sym.trash === 0, "X03: Lv1は旋風だけで、トラッシュに置かれるライフは無い")
    const full = battle("x03-lv2", lv2, [C034], false)
    assert(full.heavy === 2 && full.trash === 2 && full.lost === sym.lost + 2, `X03: バトル終了時に重疲労2体分のライフがトラッシュへ（減${full.lost}・トラッシュ${full.trash}）`)
    const no = battle("x03-no-kourin", lv2, [], false)
    assert(no.heavy === 0 && no.trash === 0, "X03: 【煌臨中】でなければ旋風は働かず、重疲労が無いので減らない")
    assert(battle("x03-no-kourin-heavy", lv2, [], true).trash === 2, "X03: バトル終了時の効果は【煌臨中】でなくても働く")
}

console.log("すべてのチェックに合格しました 🎉（part1890）")
