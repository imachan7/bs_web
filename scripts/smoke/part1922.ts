// smoke パート1922（BS43 u02：紫13枚。#1996。計画は docs/design/BS43_PLAN_purple.md）
// BS43-015・RV008 は足りない部品があるため入れていない（PR本文参照）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C011 = "BS43-011" // 魔界勇輝デスドール
const C013 = "BS43-013" // 智の伝承者 三賢蛇メルキオル
const C014 = "BS43-014" // 勇輝竜グラーゴン
const C016 = "BS43-016" // 虚神将マデュラン
const C017 = "BS43-017" // 邪槍騎士カヴァリエーレ
const C020 = "BS43-020" // 智の伝承者シュランゲ
const C075 = "BS43-075" // 妖蛇銃スネイルスケルター
const C080 = "BS43-080" // 魔星と皇城
const C092 = "BS43-092" // アカシックブレイク
const C093 = "BS43-093" // ホロゥインカネイション
const CP01 = "BS43-CP01" // 輝石十二晶 二月侯レギフ・ギウム
const RV007 = "BS43-RV007" // 透明人間エクリア
const RV009 = "BS43-RV009" // 骸蛇スカルピオーネ

const VANILLA = "BS01-002" // ロクケラトプス（赤・地竜・バニラ）
const BLUE1 = "BS03-071" // 戦闘獣ブルトップ（青・バニラ）
const JUGI = "BS02-013" // バット・バット（紫・コスト1・呪鬼）
const YJA = "BS01-034" // バイ・パイソン（紫・コスト3・妖蛇）
const YJA_BRAVE = "BS10-066" // 騎士王蛇ペンドラゴン（紫・ブレイヴ・妖蛇）
const YJA_KOURIN = "BS41-019" // 煌蛇ツノクサリ（紫・コスト5・妖蛇・煌臨：妖蛇）
const SHIRYU = "BS36-011" // ウロドラ（紫・コスト1・死竜）
const WHITE = "BS01-074" // バーサーカー・ガン（白シンボル）
const PURPLE1 = "BS01-027" // ウィル・オーブ（紫・コスト1・紫シンボル1）
const PURPLE2 = "BS01-029" // リブ・リーパー（紫・コスト2・紫シンボル1）
const PURPLE3 = "BS01-032" // ガウルム（紫・コスト3・紫シンボル1）
const MAKAI_KOURIN = "BS40-019" // 魔界騎士ジャズワース（煌臨：紫＆コスト3以上）
const KYOSHIN = "BS41-RV004" // 蛇凰神バァラル（虚神）
const ULT = "BS24-058" // アルティメット・ドラグサウルス
const SEVEN_SWORD = "BS40-009" // 煌刃皇セブンソードタイガー（煌臨：コスト4以上）
const HYPERION = "BS41-011" // 煌星第二使徒スターゲイズ（煌臨：星竜＆コスト5以上）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: Record<string, string> = {
        [C011]: "魔界勇輝デスドール", [C013]: "智の伝承者 三賢蛇メルキオル",
        [C014]: "勇輝竜グラーゴン", [C016]: "虚神将マデュラン",
        [C017]: "邪槍騎士カヴァリエーレ", [C020]: "智の伝承者シュランゲ",
        [C075]: "妖蛇銃スネイルスケルター", [C080]: "魔星と皇城",
        [C092]: "アカシックブレイク", [C093]: "ホロゥインカネイション",
        [CP01]: "輝石十二晶 二月侯レギフ・ギウム", [RV007]: "透明人間エクリア",
        [RV009]: "骸蛇スカルピオーネ",
    }
    for (const [id, name] of Object.entries(names)) assert(getCard(id).name === name, id)
    assert(getCard(JUGI).family.includes("呪鬼") && getCard(YJA).family.includes("妖蛇"), "補助系統")
    assert(getCard(SHIRYU).family.includes("死竜") && getCard(KYOSHIN).family.includes("虚神"), "補助系統2")
    assert(getCard(WHITE).symbol.includes("white") && getCard(C020).symbol.length === 2, "補助シンボル")
    const counts: Record<string, number> = {
        [C011]: 1, [C013]: 2, [C014]: 1, [C016]: 1, [C017]: 3, [C020]: 3,
        [C075]: 3, [C080]: 2, [C092]: 2, [C093]: 1, [CP01]: 4, [RV007]: 2, [RV009]: 3,
    }
    for (const [id, n] of Object.entries(counts)) {
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
}

function game(seed: string, phase: "main" | "attack" = "main", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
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

// 対話の選択に汎用的に答える。prefer に合う選択肢を優先する
function answerChoices(s: GameState, prefer?: string): void {
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (prefer ? pc.options?.find((o) => o.includes(prefer)) : undefined)
                ?? pc.options?.find((o) => o === "yes" || o.includes("する") || o.includes("発動"))
                ?? pc.options?.[0]
            handleAction(s, pc.pid, { type: "resolveChoice", option: opt! })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
        } else if (pc.kind === "card") {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else break
    }
}

console.log("=== 1. BS43-011（Lv2 誕晶神/輝属/呪鬼の召喚で相手コア1個→リザーブ） ===")
{
    const s = game("011-fire")
    put(s, "p1", C011, 3) // Lv2
    const opp = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [JUGI]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "呪鬼を召喚")
    assert(opp.cores === 1, "011-e1: 相手スピリットのコア1個がリザーブへ")
    // 動かない: Lv1
    const s2 = game("011-lv1")
    put(s2, "p1", C011, 1)
    const opp2 = put(s2, "p2", VANILLA, 2)
    s2.players.p1.hand = [JUGI]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "呪鬼を召喚2")
    assert(opp2.cores === 2, "011-e1: Lv1では発揮しない")
    // 動かない: 自身をLv2で召喚（Q6887）
    const s3 = game("011-self")
    const opp3 = put(s3, "p2", VANILLA, 2)
    s3.players.p1.hand = [C011]
    assert(act(s3, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "011自身をLv2召喚")
    assert(opp3.cores === 2, "011-e1: 自身の召喚では発揮しない")
    // 動かない: 系統外の召喚
    const s4 = game("011-nonfamily")
    put(s4, "p1", C011, 3)
    const opp4 = put(s4, "p2", VANILLA, 2)
    s4.players.p1.hand = [VANILLA]
    assert(act(s4, "p1", { type: "summon", handIndex: 0 }) === null, "地竜を召喚")
    assert(opp4.cores === 2, "011-e1: 系統外では発揮しない")
}

console.log("=== 2. BS43-013（召喚時3枚破棄できる＋同名以外の妖蛇回収／メイン妖蛇を煌臨） ===")
{
    const s = game("013-mill", "main", true)
    s.players.p1.trashCards = [C013, YJA]
    s.players.p1.hand = [C013]
    const deckBefore = s.players.p1.deck.length
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "013を召喚")
    answerChoices(s, "破棄する")
    assert(s.players.p1.deck.length === deckBefore - 3, "013-e1: デッキを上から3枚破棄")
    assert(s.players.p1.hand.includes(YJA), "013-e1: 同名以外の妖蛇スピリットを手札へ")
    assert(s.players.p1.trashCards.includes(C013), "013-e1: 同名カードは戻さない")
    // 破棄しない場合も回収する（妖蛇ブレイヴ）
    const s2 = game("013-nomill", "main", true)
    s2.players.p1.trashCards = [YJA_BRAVE]
    s2.players.p1.hand = [C013]
    const deck2 = s2.players.p1.deck.length
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "013を召喚2")
    answerChoices(s2, "破棄しない")
    assert(s2.players.p1.deck.length === deck2, "013-e1: 破棄しないを選べる")
    assert(s2.players.p1.hand.includes(YJA_BRAVE), "013-e1: 妖蛇ブレイヴカードも手札へ")
    // e2: Lv2メイン、手札の妖蛇（煌臨持ち）を妖蛇ホストへ通常条件で煌臨。同名ターン1回
    const s3 = game("013-e2", "main", true)
    const me = put(s3, "p1", C013, 2) // Lv2
    const host = put(s3, "p1", YJA, 1)
    s3.players.p1.hand = [YJA_KOURIN]
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS43-013-e2" }) === null, "013-e2起動")
    if (s3.pendingChoice?.kind === "target") {
        handleAction(s3, "p1", { type: "resolveChoice", instanceId: host.instanceId })
    }
    answerChoices(s3)
    assert(host.cardId === YJA_KOURIN && host.kourinOrigins?.includes(YJA) === true, "013-e2: 手札の妖蛇を自分のスピリットに煌臨")
    s3.players.p1.hand = [YJA_KOURIN]
    put(s3, "p1", YJA, 1)
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS43-013-e2" }) !== null, "013-e2: ターン2回目は不可")
    // 動かない: Lv1では起動できない
    const s4 = game("013-e2-lv1", "main", true)
    const me4 = put(s4, "p1", C013, 1)
    put(s4, "p1", YJA, 1)
    s4.players.p1.hand = [YJA_KOURIN]
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: me4.instanceId, effectId: "BS43-013-e2" }) !== null, "013-e2: Lv1では起動できない")
}

console.log("=== 3. BS43-014（誕晶神/輝属/死竜が相手に破壊されたとき相手コア1個→トラッシュ） ===")
{
    const s = game("014-fire")
    put(s, "p1", C014, 1)
    const ally = put(s, "p1", SHIRYU, 1)
    const opp = put(s, "p2", VANILLA, 2)
    s.players.p2.reserve = 0
    const trashBefore = s.players.p2.trashCores
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(opp.cores === 1 && s.players.p2.trashCores === trashBefore + 1, "014-e1: 相手スピリットのコア1個がトラッシュへ")
    // 動かない: 自分の効果で破壊
    const s2 = game("014-own")
    put(s2, "p1", C014, 1)
    const ally2 = put(s2, "p1", SHIRYU, 1)
    const opp2 = put(s2, "p2", VANILLA, 2)
    s2.players.p2.reserve = 0
    destroySpirit(s2, "p1", ally2.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(opp2.cores === 2, "014-e1: 自分の破壊では発揮しない")
    // 動かない: 系統外が破壊
    const s3 = game("014-nonfamily")
    put(s3, "p1", C014, 1)
    const ally3 = put(s3, "p1", VANILLA, 1)
    const opp3 = put(s3, "p2", VANILLA, 2)
    s3.players.p2.reserve = 0
    destroySpirit(s3, "p1", ally3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(opp3.cores === 2, "014-e1: 系統外では発揮しない")
}

console.log("=== 4. BS43-016（召喚時コア除去→消滅でドロー／連鎖白でネクサス回収） ===")
{
    const s = game("016-all")
    put(s, "p1", WHITE, 1)
    const opp = put(s, "p2", VANILLA, 1)
    put(s, "p2", C080, 0)
    s.players.p1.hand = [C016]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "016を召喚")
    assert(!s.players.p2.field.spirits.includes(opp), "016-e1: コア1個を除去して消滅")
    assert(s.players.p1.hand.length === 1, "016-e1: 消滅したので1枚ドロー")
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.hand.includes(C080), "016-e1: 連鎖白で相手ネクサスを手札へ")
    // 白シンボルが無ければネクサスは戻らない（消滅ドローはする）
    const s2 = game("016-nowhite")
    const opp2 = put(s2, "p2", VANILLA, 1)
    put(s2, "p2", C080, 0)
    s2.players.p1.hand = [C016]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "016を召喚2")
    assert(!s2.players.p2.field.spirits.includes(opp2) && s2.players.p1.hand.length === 1, "016-e1: 消滅ドローは白なしでもする")
    assert(s2.players.p2.field.nexuses.length === 1, "016-e1: 白シンボルが無ければネクサスは戻らない")
    // 消滅しなければドローしない
    const s3 = game("016-noempty")
    put(s3, "p1", WHITE, 1)
    const opp3 = put(s3, "p2", VANILLA, 2)
    s3.players.p1.hand = [C016]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "016を召喚3")
    assert(opp3.cores === 1 && s3.players.p1.hand.length === 0, "016-e1: 消滅しなければドローしない")
}

console.log("=== 5. BS43-017（コア1個はアタック不可／連鎖白ライフ上限／Lv2手札破棄で残る） ===")
{
    const s = game("017-cantattack", "attack")
    s.turnPlayer = "p2"
    put(s, "p1", C017, 1)
    const opp = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) !== null, "017-e1: コア1個の相手スピリットはアタックできない")
    opp.cores = 2
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "017-e1: コア2個ならアタックできる")
    // e2: 白シンボルあり、シンボル2つのアタッカーでもライフは1しか減らない
    const s2 = game("017-guard", "attack")
    s2.turnPlayer = "p2"
    put(s2, "p1", C017, 1)
    put(s2, "p1", WHITE, 1)
    const atk2 = put(s2, "p2", C020, 2) // シンボル2つ・コア2個
    assert(handleAction(s2, "p2", { type: "attack", instanceId: atk2.instanceId }) === null, "シンボル2つでアタック")
    closeFlash(s2)
    takeLifeAndResolve(s2, "p1")
    assert(s2.players.p1.life === 4, "017-e2: ライフは1しか減らない")
    // 白シンボルが無ければ2減る
    const s3 = game("017-noguard", "attack")
    s3.turnPlayer = "p2"
    put(s3, "p1", C017, 1)
    const atk3 = put(s3, "p2", C020, 2)
    assert(handleAction(s3, "p2", { type: "attack", instanceId: atk3.instanceId }) === null, "シンボル2つでアタック2")
    closeFlash(s3)
    takeLifeAndResolve(s3, "p1")
    assert(s3.players.p1.life === 3, "017-e2: 白シンボルが無ければ2減る")
    // e3: Lv2、相手に破壊されるとき手札1枚破棄で疲労状態で残る
    const s4 = game("017-revive", "main", true)
    const me4 = put(s4, "p1", C017, 2) // Lv2
    s4.players.p1.hand = [VANILLA]
    destroySpirit(s4, "p1", me4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    answerChoices(s4)
    assert(s4.players.p1.field.spirits.includes(me4) && me4.isRested === true, "017-e3: 疲労状態でフィールドに残る")
    assert(s4.players.p1.hand.length === 0 && s4.players.p1.trashCards.includes(VANILLA), "017-e3: 手札1枚を破棄した")
    // 断ると破壊される
    const s5 = game("017-decline", "main", true)
    const me5 = put(s5, "p1", C017, 2)
    s5.players.p1.hand = [VANILLA]
    destroySpirit(s5, "p1", me5.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    if (s5.pendingChoice?.kind === "option") {
        handleAction(s5, s5.pendingChoice.pid, { type: "resolveChoice" })
    }
    assert(!s5.players.p1.field.spirits.includes(me5), "017-e3: 断ると破壊される")
    // Lv1では残らない／手札が無ければ残らない
    const s6 = game("017-lv1")
    const me6 = put(s6, "p1", C017, 1)
    s6.players.p1.hand = [VANILLA]
    destroySpirit(s6, "p1", me6.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s6.players.p1.field.spirits.includes(me6), "017-e3: Lv1では残らない")
    const s7 = game("017-nohand")
    const me7 = put(s7, "p1", C017, 2)
    destroySpirit(s7, "p1", me7.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s7.players.p1.field.spirits.includes(me7), "017-e3: 手札が無ければ残らない")
}

console.log("=== 6. BS43-020（煌臨：妖蛇＆コスト5以上／煌臨・破壊時コア2個→トラッシュ） ===")
{
    const s = game("020-kourin", "attack")
    const host = put(s, "p1", YJA_KOURIN, 1) // 妖蛇・コスト5
    const opp = put(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C020]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "020-e1: 妖蛇コスト5に煌臨")
    assert(opp.cores === 1, "020-e2: 煌臨時、相手コア2個がトラッシュへ")
    // 動かない: 妖蛇でもコスト3には煌臨できない
    const s2 = game("020-cheap", "attack")
    const host2 = put(s2, "p1", YJA, 1)
    s2.players.p1.hand = [C020]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) !== null, "020-e1: コスト5未満には煌臨できない")
    // 破壊時
    const s3 = game("020-destroy")
    const me3 = put(s3, "p1", C020, 1)
    const opp3 = put(s3, "p2", VANILLA, 3)
    destroySpirit(s3, "p1", me3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(opp3.cores === 1, "020-e3: 破壊時、相手コア2個がトラッシュへ")
}

console.log("=== 7. BS43-075（召喚時疲労破壊＋ドロー／装填） ===")
{
    const s = game("075-summon")
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    s.players.p1.hand = [C075]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "075を召喚")
    assert(!s.players.p2.field.spirits.includes(opp), "075-e1: 疲労状態の相手スピリットを破壊")
    assert(s.players.p1.hand.length === 1, "075-e1: 1枚ドロー")
    // 回復状態は破壊しない
    const s2 = game("075-refreshed")
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C075]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "075を召喚2")
    assert(s2.players.p2.field.spirits.includes(opp2), "075-e1: 回復状態は破壊しない")
    // 装填
    const s3 = game("075-souten", "attack", true)
    const brave = put(s3, "p1", C075, 1)
    s3.players.p1.hand = [SEVEN_SWORD]
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brave.instanceId }) === null, "075-e2: スピリット状態ブレイヴに煌臨")
    assert(s3.pendingChoice?.options?.includes("合体する") === true, "075-e3: 装填の合体選択が出る")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "合体する" }) === null, "合体する")
    assert((brave.braveRefs?.length ?? 0) === 1, "075-e3: 合体した")
}

console.log("=== 8. BS43-080（魔界カードの煌臨条件を《紫》に／Lv2アタックでライフ減らすとドロー） ===")
{
    const s = game("080-replace", "attack")
    put(s, "p1", C080, 0)
    const host = put(s, "p1", C011, 1) // 紫・コスト0
    s.players.p1.hand = [MAKAI_KOURIN] // 通常条件は紫＆コスト3以上
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "080-e1: 条件を《紫》にしてコスト0紫に煌臨")
    // ネクサスが無ければできない
    const s2 = game("080-none", "attack")
    const host2 = put(s2, "p1", C011, 1)
    s2.players.p1.hand = [MAKAI_KOURIN]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) !== null, "080-e1: ネクサス無しでは煌臨できない")
    // e2
    const s3 = game("080-draw", "attack")
    put(s3, "p1", C080, 1) // Lv2
    const atk3 = put(s3, "p1", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "アタック")
    closeFlash(s3)
    takeLifeAndResolve(s3, "p2")
    assert(s3.players.p2.life === 4 && s3.players.p1.hand.length === 1, "080-e2: アタックでライフを減らしたとき1枚ドロー")
    // Lv1ではドローしない
    const s4 = game("080-lv1", "attack")
    put(s4, "p1", C080, 0)
    const atk4 = put(s4, "p1", VANILLA, 1)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "アタック2")
    closeFlash(s4)
    takeLifeAndResolve(s4, "p2")
    assert(s4.players.p1.hand.length === 0, "080-e2: Lv1ではドローしない")
    // 効果でライフが減ってもドローしない
    const s5 = game("080-effect", "attack")
    put(s5, "p1", C080, 1)
    resolveAction(s5, "p1", null, { type: "opponentLifeToReserve", count: 1 }, undefined, ["purple"], "spirit")
    assert(s5.players.p2.life === 4 && s5.players.p1.hand.length === 0, "080-e2: 効果によるライフ減少ではドローしない")
}

console.log("=== 9. BS43-092（メイン手元全破棄／フラッシュコア2個→リザーブ） ===")
{
    const s = game("092-main")
    s.players.p2.tegamoto = [VANILLA, BLUE1]
    s.players.p1.hand = [C092]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "092-e1メイン使用")
    assert(s.players.p2.tegamoto.length === 0 && s.players.p2.trashCards.length === 2, "092-e1: 相手の手元すべてを破棄")
    const s2 = game("092-flash")
    const opp2 = put(s2, "p2", VANILLA, 3)
    s2.players.p1.hand = [C092]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "092-e2フラッシュ使用")
    assert(opp2.cores === 1, "092-e2: 相手スピリットのコア2個がリザーブへ")
    // アルティメットも対象
    const s3 = game("092-ult")
    const ult3 = put(s3, "p2", ULT, 3)
    s3.players.p1.hand = [C092]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "092-e2フラッシュ使用2")
    assert(ult3.cores === 1, "092-e2: アルティメットのコアも対象")
}

console.log("=== 10. BS43-093（フラッシュ疲労破壊→虚神回収） ===")
{
    const s = game("093-fire")
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    s.players.p1.trashCards = [KYOSHIN]
    s.players.p1.hand = [C093]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "093-e1フラッシュ使用")
    assert(!s.players.p2.field.spirits.includes(opp), "093-e1: 疲労状態の相手スピリットを破壊")
    assert(s.players.p1.hand.includes(KYOSHIN), "093-e1: 破壊したとき虚神スピリットを手札へ")
    // 回復状態では破壊も回収もしない
    const s2 = game("093-refreshed")
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.trashCards = [KYOSHIN]
    s2.players.p1.hand = [C093]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "093-e1フラッシュ使用2")
    assert(s2.players.p2.field.spirits.includes(opp2) && s2.players.p1.trashCards.includes(KYOSHIN), "093-e1: 破壊しなければ回収もしない")
}

console.log("=== 11. BS43-CP01（煌封印／破壊耐性＋条件無視／輝石奥義・地） ===")
{
    const s = game("cp01-e1-e3", "attack", true)
    const host = put(s, "p1", CP01, 1)
    s.players.p1.hand = [HYPERION] // 条件は星竜＆コスト5以上。CP01は星竜でない
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "CP01-e3: 煌臨元になるとき条件を無視できる")
    assert(s.pendingChoice?.options?.includes("ライフに置く") === true, "CP01-e1: 煌封印の置き先を聞かれる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "ライフを選ぶ")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life" && s.players.p1.life === 6, "CP01-e1: ソウルコアをライフに置いた")
    // e2
    const s2 = game("cp01-e2")
    const sp2 = put(s2, "p1", CP01, 1)
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.field.spirits.includes(sp2), "CP01-e2: 相手の効果で破壊されない")
    resolveAction(s2, "p1", null, { type: "destroy", count: 1 }, undefined, ["purple"], "spirit")
    assert(s2.players.p1.field.spirits.includes(sp2), "CP01-e2: 自分の効果でも破壊されない")
    // e4: トラッシュ紫シンボルのみ3つ、コスト合計6まで無償召喚
    const s3 = game("cp01-e4", "attack")
    const atk3 = put(s3, "p1", CP01, 1)
    s3.players.p1.trashCards = [PURPLE1, PURPLE2, PURPLE3]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "CP01アタック")
    answerChoices(s3)
    const summoned = s3.players.p1.field.spirits.map((x) => x.cardId)
    assert(summoned.includes(PURPLE1) && summoned.includes(PURPLE2) && summoned.includes(PURPLE3), "CP01-e4: コスト合計6まで無償召喚")
    // 紫シンボル2つでは発揮しない
    const s4 = game("cp01-e4-two", "attack")
    const atk4 = put(s4, "p1", CP01, 1)
    s4.players.p1.trashCards = [PURPLE1, PURPLE2]
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "CP01アタック2")
    answerChoices(s4)
    assert(!s4.players.p1.field.spirits.some((x) => x.cardId === PURPLE1), "CP01-e4: 紫シンボル3つ未満では発揮しない")
    // 他色シンボルが混ざると発揮しない
    const s5 = game("cp01-e4-mixed", "attack")
    const atk5 = put(s5, "p1", CP01, 1)
    s5.players.p1.trashCards = [PURPLE1, PURPLE2, PURPLE3, VANILLA]
    assert(handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId }) === null, "CP01アタック3")
    answerChoices(s5)
    assert(!s5.players.p1.field.spirits.some((x) => x.cardId === PURPLE1), "CP01-e4: 紫シンボルのみでなければ発揮しない")
}

console.log("=== 12. BS43-RV007（召喚/アタック時 手元破棄できる→破壊） ===")
{
    const s = game("rv007-summon")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p2.tegamoto = [BLUE1]
    s.players.p1.hand = [RV007]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV007を召喚")
    assert(s.players.p2.tegamoto.length === 0, "RV007-e1: 相手の手元1枚を破棄")
    assert(!s.players.p2.field.spirits.includes(opp), "RV007-e1: 破棄したとき相手スピリットを破壊")
    // 断ると何も起きない
    const s2 = game("rv007-decline", "main", true)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p2.tegamoto = [BLUE1]
    s2.players.p1.hand = [RV007]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "RV007を召喚2")
    if (s2.pendingChoice?.kind === "option") {
        handleAction(s2, s2.pendingChoice.pid, { type: "resolveChoice" })
    }
    assert(s2.players.p2.tegamoto.length === 1 && s2.players.p2.field.spirits.includes(opp2), "RV007-e1: 断ると破棄も破壊もしない")
    // 手元が無ければ破壊しない
    const s3 = game("rv007-notegamoto")
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [RV007]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "RV007を召喚3")
    assert(s3.players.p2.field.spirits.includes(opp3), "RV007-e1: 破棄しなければ破壊しない")
    // アタック時
    const s4 = game("rv007-attack", "attack")
    const me4 = put(s4, "p1", RV007, 1)
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.players.p2.tegamoto = [BLUE1]
    assert(handleAction(s4, "p1", { type: "attack", instanceId: me4.instanceId }) === null, "RV007アタック")
    assert(s4.players.p2.tegamoto.length === 0 && !s4.players.p2.field.spirits.includes(opp4), "RV007-e2: アタック時も手元破棄→破壊")
    // アタック時、手元が無ければ破壊しない
    const s5 = game("rv007-attack-none", "attack")
    const me5 = put(s5, "p1", RV007, 1)
    const opp5 = put(s5, "p2", VANILLA, 1)
    assert(handleAction(s5, "p1", { type: "attack", instanceId: me5.instanceId }) === null, "RV007アタック2")
    assert(s5.players.p2.field.spirits.includes(opp5), "RV007-e2: 破棄しなければ破壊しない")
}

console.log("=== 13. BS43-RV009（召喚/破壊時ドロー／Lv2・3ライフ減らすと相手手札ランダム破棄） ===")
{
    const s = game("rv009-summon")
    s.players.p1.hand = [RV009]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV009を召喚")
    assert(s.players.p1.hand.length === 1, "RV009-e1: 召喚時1枚ドロー")
    const s2 = game("rv009-destroy")
    const me2 = put(s2, "p1", RV009, 1)
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.length === 1, "RV009-e2: 破壊時1枚ドロー")
    const s3 = game("rv009-life", "attack")
    const me3 = put(s3, "p1", RV009, 3) // Lv2
    s3.players.p2.hand = [VANILLA, BLUE1]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "RV009アタック")
    closeFlash(s3)
    takeLifeAndResolve(s3, "p2")
    assert(s3.players.p2.life === 4 && s3.players.p2.hand.length === 1, "RV009-e3: ライフを減らしたとき相手手札1枚を破棄")
    // Lv1では破棄しない
    const s4 = game("rv009-lv1", "attack")
    const me4 = put(s4, "p1", RV009, 1)
    s4.players.p2.hand = [VANILLA, BLUE1]
    assert(handleAction(s4, "p1", { type: "attack", instanceId: me4.instanceId }) === null, "RV009アタック2")
    closeFlash(s4)
    takeLifeAndResolve(s4, "p2")
    assert(s4.players.p2.hand.length === 2, "RV009-e3: Lv1では破棄しない")
}

console.log("すべてのチェックに合格しました 🎉（part1922）")
