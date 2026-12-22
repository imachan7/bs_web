// smoke パート1351（#944：古代闘技場 BS04-086／フライドチキンの殿堂 KF-07 の召喚時抑止の範囲）
// 効果文はどちらも「相手のスピリットすべての『このスピリットの召喚時』効果は発揮されない」なので、
// 止まるのはスピリットの召喚時だけ。アルティメット／ブレイヴの召喚時は発揮される。
import { act, assert, createGame, createInstance, runTurnStart } from "./helpers"

// p1 が Lv2 の抑止ネクサスを持ち、p2 のメインステップで p2 が handCard を召喚する盤面。
// 戻り値は召喚前後の p2 の手札枚数の差（召喚で -1、召喚時ドローが発揮されれば ±0）
function summonUnderSuppression(nexusId: string, handCard: string, withOwnSpirit: boolean): number {
    const s = createGame(`944-${nexusId}-${handCard}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    runTurnStart(s)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "p1アタックステップへ")
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了 → p2のターン")
    s.players.p1.field.nexuses.push(createInstance(nexusId, s.turn, 3)) // Lv2（p1が所有＝p2から見て相手）
    if (withOwnSpirit) {
        // アルティメットの召喚条件（コスト1以上の自分のスピリット1体以上）を満たすためのスピリット
        s.players.p2.field.spirits.push(createInstance("BS01-030", s.turn, 1))
    }
    s.players.p2.hand[0] = handCard
    s.players.p2.reserve = 20
    const handBefore = s.players.p2.hand.length
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, `p2が ${handCard} を召喚`)
    return s.players.p2.hand.length - handBefore
}

for (const nexusId of ["BS04-086", "KF-07"]) {
    console.log(`=== ${nexusId} Lv2: 相手のスピリットの召喚時は止まる（対照） ===`)
    assert(
        summonUnderSuppression(nexusId, "BS01-030", false) === -1, // グリプ・ハンズ（召喚時に1枚ドロー）
        `${nexusId}: スピリットの召喚時ドローは発揮されない`,
    )

    console.log(`=== ${nexusId} Lv2: 相手のアルティメットの召喚時は止まらない ===`)
    assert(
        summonUnderSuppression(nexusId, "BS28-055", true) === 0, // 暗極天イブリース（召喚時に1枚ドロー）
        `${nexusId}: アルティメットの召喚時ドローは発揮される`,
    )

    console.log(`=== ${nexusId} Lv2: 相手のブレイヴの召喚時は止まらない ===`)
    assert(
        summonUnderSuppression(nexusId, "BS10-064", false) === 0, // 骸戦車ゲパルバート（召喚時に1枚ドロー）
        `${nexusId}: ブレイヴの召喚時ドローは発揮される`,
    )
}

console.log("すべてのチェックに合格しました 🎉（part1351）")
