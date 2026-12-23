// smoke パート1858（BS40 u14a：BS40-012・013・014・016・020・081 の全効果エントリ発火と基本動作）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C012 = "BS40-012" // デスツインズ（紫・スピリット・コスト1・呪鬼）
const C013 = "BS40-013" // ルーン・パイソン（紫・スピリット・コスト2・妖蛇）
const C014 = "BS40-014" // イビルチャーチマン（紫・スピリット・コスト3・呪鬼）
const C016 = "BS40-016" // ヒャクメボア（紫・スピリット・コスト4・十冠/妖蛇）
const C020 = "BS40-020" // 妖蛇の神皇シェンマドー（紫・スピリット・コスト6・神皇/妖蛇）
const C081 = "BS40-081" // クロススラッシュ（紫・マジック・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const BRAVE_YOSHA = "BS10-066" // 騎士王蛇ペンドラゴン（紫・ブレイヴ・コスト5・妖蛇）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

const OPP_EFFECT = { sourceType: "spirit" as const, sourcePid: "p2" as const }
const OWN_EFFECT = { sourceType: "spirit" as const, sourcePid: "p1" as const }

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C012).name === "デスツインズ" && getCard(C012).cost === 1, "C012はデスツインズ")
    assert(getCard(C013).name === "ルーン・パイソン" && getCard(C013).cost === 2, "C013はルーン・パイソン")
    assert(getCard(C014).name === "イビルチャーチマン" && getCard(C014).cost === 3, "C014はイビルチャーチマン")
    assert(getCard(C016).name === "ヒャクメボア" && getCard(C016).cost === 4, "C016はヒャクメボア")
    assert(getCard(C020).name === "妖蛇の神皇シェンマドー" && getCard(C020).cost === 6, "C020は妖蛇の神皇シェンマドー")
    assert(getCard(C081).name === "クロススラッシュ" && getCard(C081).type === "magic", "C081はクロススラッシュ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
    assert(getCard(BRAVE_YOSHA).name === "騎士王蛇ペンドラゴン" && getCard(BRAVE_YOSHA).type === "brave", "BRAVE_YOSHAは妖蛇ブレイヴ")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS40-012 デスツインズ：相手による破壊で1ドロー／自分の破壊ではドローしない ===")
{
    const s = game("c012-ok")
    const sp = put(s, "p1", C012, 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", sp.instanceId, "destroy", OPP_EFFECT)
    assert(s.players.p1.hand.length === handBefore + 1, "相手による破壊で1枚ドローする")

    const s2 = game("c012-ng")
    const sp2 = put(s2, "p1", C012, 1)
    const handBefore2 = s2.players.p1.hand.length
    destroySpirit(s2, "p1", sp2.instanceId, "destroy", OWN_EFFECT)
    assert(s2.players.p1.hand.length === handBefore2, "自分の効果による破壊ではドローしない")
}

console.log("=== 2. BS40-013 ルーン・パイソン：相手による破壊でトラッシュのコスト1以下スピリットを無償召喚 ===")
{
    const s = game("c013-ok")
    const sp = put(s, "p1", C013, 1)
    s.players.p1.trashCards.push(VANILLA)
    const reserveBefore = s.players.p1.reserve
    destroySpirit(s, "p1", sp.instanceId, "destroy", OPP_EFFECT)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "トラッシュのコスト1スピリットが無償召喚される")
    assert(s.players.p1.reserve === reserveBefore, "破壊で戻った1コアがそのまま召喚の維持コアに使われ実質コスト消費なし")

    const s2 = game("c013-ng-cost")
    const sp2 = put(s2, "p1", C013, 1)
    s2.players.p1.trashCards.push(C014)
    destroySpirit(s2, "p1", sp2.instanceId, "destroy", OPP_EFFECT)
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === C014), "コスト2以上のスピリットは召喚できない")

    const s3 = game("c013-ng-own")
    const sp3 = put(s3, "p1", C013, 1)
    s3.players.p1.trashCards.push(VANILLA)
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", OWN_EFFECT)
    assert(!s3.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "自分の効果による破壊では発揮しない")
}

console.log("=== 3. BS40-014 イビルチャーチマン：召喚時・破壊時それぞれ1ドロー／消滅ではドローしない ===")
{
    const s = game("c014-ok")
    s.players.p1.hand = [C014]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, "BS40-014を召喚できる")
    assert(s.players.p1.hand.length === 1, "召喚時に1枚ドローする")
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C014)!
    destroySpirit(s, "p1", sp.instanceId, "destroy", OWN_EFFECT)
    assert(s.players.p1.hand.length === 2, "破壊時に1枚ドローする")

    const s2 = game("c014-ng-deplete")
    const sp2 = put(s2, "p1", C014, 1)
    const handBefore = s2.players.p1.hand.length
    destroySpirit(s2, "p1", sp2.instanceId, "deplete", OPP_EFFECT)
    assert(s2.players.p1.hand.length === handBefore, "消滅ではドローしない")
}

console.log("=== 4. BS40-016 ヒャクメボア：相手による破壊で相手スピリット1体のコア10個をトラッシュ ===")
{
    const s = game("c016-ok-partial")
    const sp = put(s, "p1", C016, 1)
    const oppSp = put(s, "p2", VANILLA, 12)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    const trashBefore = s.players.p2.trashCores
    destroySpirit(s, "p1", sp.instanceId, "destroy", OPP_EFFECT)
    assert(oppSp.cores === 2, "12個から10個取り除かれ残り2個になる")
    assert(s.players.p2.trashCores === trashBefore + 10, "相手のトラッシュに10個置かれる")

    const s2 = game("c016-ok-vanish")
    const sp2 = put(s2, "p1", C016, 1)
    const oppSp2 = put(s2, "p2", VANILLA, 3)
    destroySpirit(s2, "p1", sp2.instanceId, "destroy", OPP_EFFECT)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "10個未満のスピリットはコア0で消滅する")

    const s3 = game("c016-ng-ult")
    const sp3 = put(s3, "p1", C016, 1)
    const oppUlt = putUlt(s3, "p2", ULT, 5)
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", OPP_EFFECT)
    assert(oppUlt.cores === 5, "アルティメットは対象外でコアが減らない")
}

console.log("=== 5. BS40-020 妖蛇の神皇シェンマドー：煌臨・煌臨時無償召喚・Lv2アタック時ブロックされない ===")
{
    // 5a: 煌臨（妖蛇＆コスト3以上）＋煌臨時（手札から妖蛇スピリット/ブレイヴを3枚まで無償召喚）
    const s = game("c020-kourin-hand")
    const host = put(s, "p1", C016, 3) // 妖蛇・コスト4・Lv2(3コア)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [C020, C013, C016, BRAVE_YOSHA]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const attacker = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言でフラッシュへ")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    const kr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kr === null, "妖蛇＆コスト4のスピリットに煌臨できる")
    assert(host.cardId === C020, "煌臨先がシェンマドーに差し替わる")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C013), "煌臨時で手札の妖蛇スピリット(C013)を召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C016), "煌臨時で手札の妖蛇スピリット(C016)を召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_YOSHA), "煌臨時で手札の妖蛇ブレイヴを召喚")

    // 5a-2: トラッシュからの無償召喚
    const sTr = game("c020-kourin-trash")
    const hostTr = put(sTr, "p1", C016, 3)
    sTr.players.p1.soulCore = { zone: "reserve" }
    sTr.players.p1.hand = [C020]
    sTr.players.p1.trashCards = [C013, BRAVE_YOSHA]
    assert(handleAction(sTr, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const atkTr = put(sTr, "p1", VANILLA, 1)
    assert(handleAction(sTr, "p1", { type: "attack", instanceId: atkTr.instanceId }) === null, "アタック宣言")
    assert(handleAction(sTr, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(sTr, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostTr.instanceId }) === null, "煌臨できる")
    assert(sTr.players.p1.field.spirits.some((x) => x.cardId === C013), "トラッシュの妖蛇スピリットを召喚")
    assert(sTr.players.p1.field.spirits.some((x) => x.cardId === BRAVE_YOSHA), "トラッシュの妖蛇ブレイヴを召喚")

    // 5b: 煌臨条件NG（コスト2の妖蛇・コスト3の呪鬼）
    const sNg = game("c020-kourin-ng")
    const lowYosha = put(sNg, "p1", C013, 1) // 妖蛇・コスト2
    const juki = put(sNg, "p1", C014, 1) // 呪鬼・コスト3
    sNg.players.p1.soulCore = { zone: "reserve" }
    sNg.players.p1.hand = [C020]
    assert(handleAction(sNg, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sNg, "p1", { type: "attack", instanceId: lowYosha.instanceId }) === null, "アタック宣言")
    assert(handleAction(sNg, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(sNg, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowYosha.instanceId }) !== null, "コスト2の妖蛇には煌臨できない")
    assert(handleAction(sNg, "p1", { type: "kourin", handIndex: 0, targetInstanceId: juki.instanceId }) !== null, "妖蛇でないコスト3には煌臨できない")

    // 5c: Lv2アタック時「このターンの間、系統：妖蛇を持つ自分のスピリットすべてはブロックされない」
    const sAtk = game("c020-attack-ok")
    const shen = put(sAtk, "p1", C020, 3) // Lv2
    const allyYosha = put(sAtk, "p1", C013, 1) // 妖蛇
    const allyJuki = put(sAtk, "p1", C014, 1) // 呪鬼
    const oppBlocker = put(sAtk, "p2", VANILLA, 1)
    assert(handleAction(sAtk, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: shen.instanceId }) === null, "Lv2シェンマドーがアタック")
    assert(handleAction(sAtk, "p2", { type: "pass" }) === null && handleAction(sAtk, "p1", { type: "pass" }) === null, "フラッシュ終了")
    assert(handleAction(sAtk, "p2", { type: "block", instanceId: oppBlocker.instanceId }) !== null, "Lv2シェンマドー自身はブロックされない")
    assert(handleAction(sAtk, "p2", { type: "takeLife" }) === null, "ライフで受ける")

    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: allyYosha.instanceId }) === null, "他の妖蛇スピリットがアタック")
    assert(handleAction(sAtk, "p2", { type: "pass" }) === null && handleAction(sAtk, "p1", { type: "pass" }) === null, "フラッシュ終了")
    assert(handleAction(sAtk, "p2", { type: "block", instanceId: oppBlocker.instanceId }) !== null, "他の妖蛇スピリットもこのターンの間ブロックされない")
    assert(handleAction(sAtk, "p2", { type: "takeLife" }) === null, "ライフで受ける")

    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: allyJuki.instanceId }) === null, "呪鬼スピリットがアタック")
    assert(handleAction(sAtk, "p2", { type: "pass" }) === null && handleAction(sAtk, "p1", { type: "pass" }) === null, "フラッシュ終了")
    assert(handleAction(sAtk, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null, "妖蛇でないスピリットはブロックできる")

    // 5d: Lv1アタック時はブロックされない効果が発揮しない
    const sLv1 = game("c020-attack-lv1")
    const shenLv1 = put(sLv1, "p1", C020, 1) // Lv1
    const oppBlocker2 = put(sLv1, "p2", VANILLA, 1)
    assert(handleAction(sLv1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: shenLv1.instanceId }) === null, "Lv1シェンマドーがアタック")
    assert(handleAction(sLv1, "p2", { type: "pass" }) === null && handleAction(sLv1, "p1", { type: "pass" }) === null, "フラッシュ終了")
    assert(handleAction(sLv1, "p2", { type: "block", instanceId: oppBlocker2.instanceId }) === null, "Lv1ではブロックできる")
}

console.log("=== 6. BS40-081 クロススラッシュ：呪鬼スピリットとバトル中の相手スピリット/アルティメット破壊 ===")
{
    // 6a: 自分の呪鬼がアタック→相手スピリットがブロック→フラッシュで破壊
    const s = game("c081-ok-spirit")
    const myJuki = put(s, "p1", C014, 1)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C081]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: myJuki.instanceId }) === null, "呪鬼がアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1終了")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppSp.instanceId }) === null, "相手スピリットがブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    const useRes = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(useRes === null, "クロススラッシュを使用できる")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "バトルしている相手スピリットを破壊した")

    // 6b: 相手アルティメットがアタック→自分の呪鬼がブロック→フラッシュで破壊
    const sUlt = game("c081-ok-ult")
    sUlt.turnPlayer = "p2"
    const oppUlt = putUlt(sUlt, "p2", ULT, 1)
    const myJuki2 = put(sUlt, "p1", C014, 1)
    sUlt.players.p1.hand = [C081]
    assert(handleAction(sUlt, "p2", { type: "nextPhase" }) === null, "相手アタックステップへ")
    assert(handleAction(sUlt, "p2", { type: "attack", instanceId: oppUlt.instanceId }) === null, "相手アルティメットがアタック")
    assert(handleAction(sUlt, "p1", { type: "pass" }) === null && handleAction(sUlt, "p2", { type: "pass" }) === null, "フラッシュ1終了")
    assert(handleAction(sUlt, "p1", { type: "block", instanceId: myJuki2.instanceId }) === null, "自分の呪鬼がブロック")
    const useRes2 = handleAction(sUlt, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(useRes2 === null, "アルティメット相手にもクロススラッシュを使用できる")
    assert(!sUlt.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "バトルしている相手アルティメットを破壊した")

    // 6c: 自分の妖蛇がバトル中のときは対象がおらず使用できない
    const sNg = game("c081-ng-family")
    const myYosha = put(sNg, "p1", C016, 1)
    const oppSp2 = put(sNg, "p2", VANILLA, 1)
    sNg.players.p1.hand = [C081]
    assert(handleAction(sNg, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sNg, "p1", { type: "attack", instanceId: myYosha.instanceId }) === null, "妖蛇がアタック")
    assert(handleAction(sNg, "p2", { type: "pass" }) === null && handleAction(sNg, "p1", { type: "pass" }) === null, "フラッシュ1終了")
    assert(handleAction(sNg, "p2", { type: "block", instanceId: oppSp2.instanceId }) === null, "相手がブロック")
    assert(handleAction(sNg, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(sNg, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "呪鬼でないスピリットとのバトル中は使用できない")
}

console.log("すべてのチェックに合格しました 🎉（part1858）")
