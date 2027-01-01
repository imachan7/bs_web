// smoke パート2417（FTS-5・SD57-CP01「天魔 信長」・FTS-4 相手の効果では防げない即時バースト発動：Q24298〜Q24300・Q17254〜Q17258）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { ownSymbolColorCount, rokutenColorBonus, rokutenSymbolColorCount } from "../../shared/rules"
import { refreshSpirit } from "../../server/src/logic/state/exhaust"

const NOBUNAGA = "SD57-CP01" // 天魔 信長（創界神ネクサス・Lv1･Lv2 6色シンボル・【神技：2】・Lv2【神域】FTS-5）
const ZERO_GATA = "SD57-RV001" // 天魔王ゴッド・ゼクス -零ノ型-（紫・コスト4・【六天連鎖：3色】）
const ROKUTEN_X02 = "SD32-X02" // 天魔王ゴッド・ゼクス -破ノ型-（6色・【六天連鎖：3色】相手回復不可）
const KINTAROG = "SD56-RV004" // 皇牙獣キンタローグ・ベアー（赤・覇皇・バースト：BP10000以下2体破壊＋1ドロー＋召喚）
const KAGUYA = "BS15-X05" // 光の覇王ルナアーク・カグヤ（黄・覇皇・バースト：ボイドからライフ/リザーブ+1＋召喚）
const SOKO_KIDAN = "BS14-091" // 双光気弾（赤マジック・非覇皇・バースト：2ドロー）
const GERONIMOND = "BS18-031" // ジェロニモンド（白・BP3000/6000・【重装甲：赤/白】）
const IONE = "BS46-043" // 神調査員 鋼鉄乙女010イオネ（白・調査員/機人・Lv1相手破壊時疲労残存・Lv2ライフコア増加阻害）
const PELEUS = "BS51-044" // アルゴの英雄獣ペーレウス（緑・アタック中 相手はバースト効果を発揮できない）
const NO_BURST_ACT = "BS47-028" // Lv2アタック中 相手はバーストを発動できない
const FUTHUNOMITAMA = "BS33-067" // 機巧戦艦フツノミタマ（白ネクサス・お互いボイドからライフにコアを増やせない）
const TREASURE_ISLAND = "BS12-072" // 海賊王の秘宝島（青ネクサス・メインステップ効果召喚禁止）
const TENSHIN_GW = "SD48-X03" // 創界神ネクサス（【転神：2】）
const ULT_DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・究極シンボル）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NOBUNAGA).name === "天魔 信長" && getCard(NOBUNAGA).type === "nexus", "NOBUNAGAは天魔 信長")
    assert(getCard(ZERO_GATA).name === "天魔王ゴッド・ゼクス -零ノ型-" && getCard(ZERO_GATA).cost === 4, "ZERO_GATAは天魔王ゴッド・ゼクス -零ノ型-")
    assert(getCard(ROKUTEN_X02).type === "spirit", "ROKUTEN_X02はスピリット")
    assert(getCard(KINTAROG).name === "皇牙獣キンタローグ・ベアー" && getCard(KINTAROG).family.includes("覇皇"), "KINTAROGは赤の覇皇バースト")
    assert(getCard(KAGUYA).name === "光の覇王ルナアーク・カグヤ" && getCard(KAGUYA).family.includes("覇皇"), "KAGUYAは黄の覇皇バースト")
    assert(getCard(SOKO_KIDAN).name === "双光気弾" && !getCard(SOKO_KIDAN).family.includes("覇皇"), "SOKO_KIDANは非覇皇バースト")
    assert(getCard(GERONIMOND).name === "ジェロニモンド", "GERONIMONDは【重装甲：赤/白】")
    assert(getCard(IONE).name === "神調査員 鋼鉄乙女010イオネ", "IONEは相手効果破壊残存＋Lv2ライフ増加阻害")
    assert(getCard(PELEUS).name === "アルゴの英雄獣ペーレウス", "PELEUSはバースト効果発揮不可")
    assert(getCard(FUTHUNOMITAMA).name === "機巧戦艦フツノミタマ", "FUTHUNOMITAMAはnoVoidToLife")
    assert(getCard(TREASURE_ISLAND).name === "海賊王の秘宝島", "TREASURE_ISLANDはnoSummonByEffect")
    assert(getCard(TENSHIN_GW).type === "nexus", "TENSHIN_GWは転神持ち創界神")
    assert(getCard(ULT_DRAG).type === "ultimate", "ULT_DRAGはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

// ── FTS-5・SD57-CP01（天魔 信長） ──────────────────────────────────────────

console.log("=== 1. SD57-CP01《神託》：配置時・召喚時の対象一致と不一致 ===")
{
    const s = game("sd57-cp01-oracle")
    s.players.p1.hand = [NOBUNAGA, ZERO_GATA, VANILLA]
    // デッキ上3枚：対象2枚（天魔王コスト4＝ZERO_GATA、天魔王コスト8＝ROKUTEN_X02）＋対象外1枚（VANILLA）
    s.players.p1.deck = [ZERO_GATA, ROKUTEN_X02, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    const err1 = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(err1 === null, `天魔 信長の配置成功: ${err1}`)
    const gw = s.players.p1.field.grandwalkers.find((g) => g.cardId === NOBUNAGA)
    assert(gw !== undefined, "創界神ゾーンに天魔 信長が配置された")
    assert(gw!.cores === 2, `配置時《神託》で対象2枚ぶんコア+2（実測=${gw!.cores}）`)
    // 対象スピリット（天魔王・コスト4）召喚でコア+1
    const zeroIdx = s.players.p1.hand.indexOf(ZERO_GATA)
    const err2 = handleAction(s, "p1", { type: "summon", handIndex: zeroIdx })
    assert(err2 === null, `零ノ型の召喚成功: ${err2}`)
    assert(gw!.cores === 3, `対象召喚《神託》でコア+1（実測=${gw!.cores}）`)
    // 対象外スピリット（コスト1バニラ）召喚ではコアが増えない
    const vanIdx = s.players.p1.hand.indexOf(VANILLA)
    const err3 = handleAction(s, "p1", { type: "summon", handIndex: vanIdx })
    assert(err3 === null, `バニラ召喚成功: ${err3}`)
    assert(gw!.cores === 3, `対象外召喚では《神託》コアが増えない（実測=${gw!.cores}）`)
}

console.log("=== 2. SD57-CP01 Lv1･Lv2 6色シンボル＋【神技：2】（Q24299・Q24300） ===")
{
    const s = game("sd57-cp01-skill-q24299-q24300")
    // 天魔 信長 Lv2（コア4個）＋赤バニラ（1色）＋究極シンボル（数えない）＋無色神シンボル（数えない）
    // → 通常シンボル色数は「赤(バニラ)＋信長の6色シンボルで別1色＝2色」。Lv2【神域】の+1は【神技】に足さない（Q24300）
    const gw = putOnField(s, "p1", NOBUNAGA, 4)
    const attacker = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", ULT_DRAG, 1)
    putOnField(s, "p1", TENSHIN_GW, 1)
    const oppSp = putOnField(s, "p2", VANILLA, 5)
    s.phase = "attack"
    s.isFlashTiming = true
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false }
    assert(ownSymbolColorCount(s.players.p1) === 2, `通常シンボル色数は2（究極・無色神は数えず、信長は1色分。実測=${ownSymbolColorCount(s.players.p1)}）`)
    assert(rokutenColorBonus(s, "p1") === 1, `Lv2【神域】の六天ボーナスは+1（実測=${rokutenColorBonus(s, "p1")}）`)
    assert(rokutenSymbolColorCount(s, "p1") === 3, `六天用の色数は2+1=3（実測=${rokutenSymbolColorCount(s, "p1")}）`)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD57-CP01-e2" })
    assert(err === null, `【神技：2】起動成功: ${err}`)
    assert(gw.cores === 2, `【神技：2】で創界神のコア2個をボイドへ（4→2、実測=${gw.cores}）`)
    assert(oppSp.cores === 3, `相手スピリットから2色ぶん2個だけリザーブへ（Lv2【神域】の+1は足されない。5→3、実測=${oppSp.cores}）`)
}

console.log("=== 2b. 【神技：2】は相手のスピリット1体だけから取る（Q24625） ===")
{
    const s = game("sd57-cp01-skill-one")
    s.interactiveTargets = true
    const gw = putOnField(s, "p1", NOBUNAGA, 4)
    const attacker = putOnField(s, "p1", VANILLA, 1)
    const a = putOnField(s, "p2", VANILLA, 5)
    const b = putOnField(s, "p2", VANILLA, 5)
    s.phase = "attack"
    s.isFlashTiming = true
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false }
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD57-CP01-e2" })
    assert(err === null, `【神技：2】起動成功: ${err}`)
    assert(s.pendingChoice !== null, "取るスピリットを選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: b.instanceId }) === null, "bを選ぶ")
    assert(s.pendingChoice === null, "2体目は選ばない")
    assert(b.cores === 3 && a.cores === 5, `bから2個まとめて取り、aはそのまま（a=${a.cores}・b=${b.cores}）`)
}

console.log("=== 3. FTS-5 Lv2【神域】：【六天連鎖】if・globalConstraint・《六天転醒》で+1色（Lv1では無効） ===")
{
    // (a) Lv2【神域】で SD57-RV001【六天連鎖：3色】が「信長Lv2(1色+ボーナス1色)＋零ノ型(紫1色)＝3色」で発揮
    const s2 = game("fts5-rokuten-lv2")
    putOnField(s2, "p1", NOBUNAGA, 4) // Lv2
    const oppGw = putOnField(s2, "p2", TENSHIN_GW, 2)
    s2.players.p1.hand = [ZERO_GATA]
    const err = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `零ノ型召喚成功: ${err}`)
    assert(!s2.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw.instanceId), "Lv2【神域】で3色を満たし【六天連鎖】が発揮して相手創界神を破壊")

    // (b) Lv1（コア0個→零ノ型召喚の神託で1個になってもLv1のまま。Lv2は2個）では【神域】が働かず2色止まり → 相手創界神は破壊されない
    const s1 = game("fts5-rokuten-lv1")
    putOnField(s1, "p1", NOBUNAGA, 0) // Lv1（神託+1でも1個＝Lv1）
    const oppGw1 = putOnField(s1, "p2", TENSHIN_GW, 2)
    s1.players.p1.hand = [ZERO_GATA]
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(err1 === null, `Lv1盤面で零ノ型召喚成功: ${err1}`)
    assert(s1.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw1.instanceId), "Lv1では【神域】無効のため【六天連鎖：3色】不発")

    // (c) globalConstraint（SD32-X02【六天連鎖：3色】相手回復不可）でも Lv2【神域】の+1色が効く
    const s3 = game("fts5-rokuten-global")
    putOnField(s3, "p1", NOBUNAGA, 2) // Lv2（1色 + ボーナス1色）
    putOnField(s3, "p1", ROKUTEN_X02, 1) // 白シンボル1色 → 合計3色（六天）
    const oppSp = putOnField(s3, "p2", VANILLA, 1)
    oppSp.isRested = true
    assert(ownSymbolColorCount(s3.players.p1) === 2, "通常色数は2色")
    assert(rokutenSymbolColorCount(s3, "p1") === 3, "六天色数は3色")
    assert(!refreshSpirit(s3, "p2", oppSp, "spirit"), "Lv2【神域】でSD32-X02の【六天連鎖：3色】が有効になり相手スピリットが回復できない")
    // Lv1（コア1個）に下げると回復できる
    s3.players.p1.field.grandwalkers[0]!.cores = 1
    assert(refreshSpirit(s3, "p2", oppSp, "spirit"), "Lv1に下げると【六天連鎖：3色】が切れて相手スピリットが回復できる")

    // (d) 共通関数 rokutenSymbolColorCount の上限は6色
    const s4 = game("fts5-cap-6")
    putOnField(s4, "p1", NOBUNAGA, 4)
    putOnField(s4, "p1", NOBUNAGA, 4)
    putOnField(s4, "p1", NOBUNAGA, 4)
    putOnField(s4, "p1", NOBUNAGA, 4)
    putOnField(s4, "p1", NOBUNAGA, 4)
    putOnField(s4, "p1", NOBUNAGA, 4)
    assert(ownSymbolColorCount(s4.players.p1) === 6, "通常色数は6")
    assert(rokutenSymbolColorCount(s4, "p1") === 6, "ボーナスが重なっても上限6色を超えない")
}

// ── FTS-4（即時バースト発動＋条件一致で「相手の効果では防げない」＋後続 then） ──

const UNPREVENTABLE_HAOU_BURST_ACTION = {
    type: "activateBurstIgnoringCondition" as const,
    from: "set" as const,
    unpreventableIfMatch: { family: "覇皇", color: ["red", "white"] as ("red" | "white")[] },
    then: { type: "setBurstFromHand" as const, optional: true as const },
}

console.log("=== 4. FTS-4 Q17257：即座にバースト発動＋then(setBurstFromHand)＋対話選択の再開 ===")
{
    // 非対話：セット中の赤・覇皇バーストを即座に発動し、発動後に手札からバーストをセットする
    const s = game("fts4-q17257-auto")
    placeBurst(s, "p1", KINTAROG)
    s.players.p1.hand = [SOKO_KIDAN]
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, UNPREVENTABLE_HAOU_BURST_ACTION)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "バースト効果で相手スピリットが破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KINTAROG), "バースト効果発揮後にキンタローグ・ベアーが召喚された")
    assert(s.players.p1.burst === SOKO_KIDAN, "発動後の then(setBurstFromHand) で手札のバーストがセットされた")

    // 対話（interactiveTargets: true）：モード選択 → 対象選択 → then のバーストセット選択まで再開が壊れない
    const si = game("fts4-q17257-interactive", true)
    placeBurst(si, "p1", KINTAROG)
    si.players.p1.hand = [SOKO_KIDAN]
    const oppSp1 = putOnField(si, "p2", GERONIMOND, 1) // 【重装甲：赤/白】持ち
    const oppSp2 = putOnField(si, "p2", VANILLA, 1)
    resolveAction(si, "p1", null, UNPREVENTABLE_HAOU_BURST_ACTION)
    assert(si.pendingChoice !== null, "対話モードで選択待ちが発生")
    // 選択を順に進める（モード選択 → 1体目ジェロニモンド → 2体目バニラ → 手札バーストセット）
    let guard = 0
    while (si.pendingChoice !== null && guard++ < 10) {
        const pc = si.pendingChoice
        if (pc.kind === "option") {
            const err = handleAction(si, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
            assert(err === null, `option選択成功: ${err}`)
        } else if (pc.kind === "card") {
            const idx = pc.cardIndices![0]!
            const err = handleAction(si, pc.pid, { type: "resolveChoice", cardIndex: idx })
            assert(err === null, `card選択成功: ${err}`)
        } else {
            const pick = pc.candidates.includes(oppSp1.instanceId) ? oppSp1.instanceId : pc.candidates[0]!
            const err = handleAction(si, pc.pid, { type: "resolveChoice", instanceId: pick })
            assert(err === null, `target選択成功: ${err}`)
        }
    }
    assert(si.pendingChoice === null, "すべての対話選択が完了")
    assert(!si.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "対話再開後も【重装甲：赤/白】を貫通してジェロニモンドを破壊")
    assert(!si.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "対話再開後に2体目も破壊")
    assert(si.players.p1.field.spirits.some((x) => x.cardId === KINTAROG), "対話再開後にバースト召喚が完了")
    assert(si.players.p1.burst === SOKO_KIDAN, "対話再開後に then(setBurstFromHand) が実行された")
}

console.log("=== 5. FTS-4 Q17254：相手のバースト発動不可・バースト効果発揮不可は貫通しない ===")
{
    // (a) 相手の「バーストを発動できない」（noBurstActivation）中は発動できない
    const s1 = game("fts4-q17254-no-act")
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    const blocker = putOnField(s1, "p2", NO_BURST_ACT, 3) // Lv2アタック中 noBurstActivation
    s1.battle = { attackerInstanceId: blocker.instanceId, blockerInstanceId: null, directed: false }
    placeBurst(s1, "p1", KINTAROG)
    const oppSp = putOnField(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p1", null, UNPREVENTABLE_HAOU_BURST_ACTION)
    assert(s1.players.p1.burst === KINTAROG, "noBurstActivation中はバーストを発動できずセットに残る（Q17254）")
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "バースト未発動のため相手スピリットは破壊されない")

    // (b) 相手の「バースト効果を発揮できない」（noBurstEffect：BS51-044）中は発動しても効果を発揮せずトラッシュへ
    const s2 = game("fts4-q17254-no-eff")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const peleus = putOnField(s2, "p2", PELEUS, 1) // アタック中 相手はバースト効果を発揮できない
    s2.battle = { attackerInstanceId: peleus.instanceId, blockerInstanceId: null, directed: false }
    placeBurst(s2, "p1", KINTAROG)
    const oppSp2 = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p1", null, UNPREVENTABLE_HAOU_BURST_ACTION)
    assert(s2.players.p1.burst === null, "バーストは開かれてセットから外れる")
    assert(s2.players.p1.trashCards.includes(KINTAROG), "noBurstEffectにより効果を発揮できずトラッシュへ置かれる（Q17254）")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "相手スピリットは破壊されない")
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === KINTAROG), "バースト召喚も発揮されない")
}

console.log("=== 6. FTS-4 Q17255：装甲・召喚禁止を貫通／条件不一致は非貫通／離れる待機からの残存は止めない ===")
{
    // (a) 赤・覇皇バーストは相手の【重装甲：赤/白】＋効果召喚禁止（海賊王の秘宝島）を貫通
    const s1 = game("fts4-q17255-pierce")
    placeBurst(s1, "p1", KINTAROG)
    const armored = putOnField(s1, "p2", GERONIMOND, 1) // 【重装甲：赤/白】
    putOnField(s1, "p2", TREASURE_ISLAND, 1) // メインステップ効果召喚禁止
    resolveAction(s1, "p1", null, UNPREVENTABLE_HAOU_BURST_ACTION)
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === armored.instanceId), "赤・覇皇バーストが【重装甲：赤/白】を貫通して破壊（Q17255）")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === KINTAROG), "相手の海賊王の秘宝島（効果召喚禁止）を貫通して召喚（Q17255）")

    // (b) 条件に一致しないバースト（非覇皇：双光気弾 or 通常の即時発動）は「防げない」が付かない
    // （同じキンタローグでも unpreventableIfMatch を { family: "想獣" } に外すと【重装甲：赤/白】を貫通しない）
    const s2 = game("fts4-q17255-nonmatch")
    placeBurst(s2, "p1", KINTAROG)
    const armored2 = putOnField(s2, "p2", GERONIMOND, 1)
    putOnField(s2, "p2", TREASURE_ISLAND, 1)
    resolveAction(s2, "p1", null, {
        type: "activateBurstIgnoringCondition",
        from: "set",
        unpreventableIfMatch: { family: "想獣" },
    })
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === armored2.instanceId), "unpreventableIfMatch不一致のバーストは【重装甲：赤/白】を貫通しない")
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === KINTAROG), "unpreventableIfMatch不一致のバーストは効果召喚禁止を貫通しない")

    // (c) 相手の「破壊されたとき疲労状態でフィールドに残る」（離れる待機からの残存：BS46-043）は止めない（Q17255）
    const s3 = game("fts4-q17255-remain")
    placeBurst(s3, "p1", KINTAROG)
    const ione = putOnField(s3, "p2", IONE, 1)
    resolveAction(s3, "p1", null, UNPREVENTABLE_HAOU_BURST_ACTION)
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === ione.instanceId), "離れる待機からの「フィールドに残る」効果は止められない（Q17255）")
    assert(ione.isRested === true, "疲労状態でフィールドに残った")
}

console.log("=== 7. FTS-4 Q17256：スピリット対象バーストは相手の【転神】創界神ネクサスを対象にできない ===")
{
    const s = game("fts4-q17256-tenshin")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppGw = putOnField(s, "p2", TENSHIN_GW, 4)
    // 相手の創界神を【転神】させる（スピリットとしても扱うが、創界神を対象に含まない効果の対象外）
    resolveAction(s, "p2", oppGw, { type: "tenshin", bp: 5000, until: "turn" })
    assert(oppGw.tenshin !== undefined, "相手創界神が【転神】状態")
    placeBurst(s, "p1", KINTAROG)
    // モード1（BP10000以下の相手スピリット2体破壊）で解決させ、転神中の創界神が破壊されないことを確認
    // （モード2は創界神破壊なので、直接 destroy spirit BP<=10000 が転神創界神を対象外にすることを確かめるため、
    //  対話モードでモード1の候補に転神創界神が含まれないことも検証する）
    s.interactiveTargets = true
    resolveAction(s, "p1", null, UNPREVENTABLE_HAOU_BURST_ACTION)
    // モード選択で「BP10000以下の相手のスピリット2体を破壊する」を選ぶ
    assert(s.pendingChoice?.kind === "option", "モード選択待ち")
    const mode1 = s.pendingChoice!.options!.find((o) => o.includes("スピリット2体を破壊"))!
    const err = handleAction(s, "p1", { type: "resolveChoice", option: mode1 })
    assert(err === null, `モード1選択成功: ${err}`)
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw.instanceId), "スピリット対象バーストでは【転神】創界神を破壊できない（Q17256）")
}

console.log("=== 8. FTS-4 Q17258：相手のライフ増加阻害（noVoidToLife・noNonSoulCoreToLifeByEffect）を貫通 ===")
{
    // (a) 相手の機巧戦艦フツノミタマ（noVoidToLife）を貫通してボイドからライフ+1
    const s1 = game("fts4-q17258-novoid")
    s1.players.p1.trashCards = [KAGUYA, KAGUYA, KAGUYA] // BS15-X05のバースト条件（黄3枚）
    placeBurst(s1, "p1", KAGUYA)
    putOnField(s1, "p2", FUTHUNOMITAMA, 1) // お互いボイドからライフにコアを増やせない
    const lifeBefore = s1.players.p1.life
    resolveAction(s1, "p1", null, {
        type: "activateBurstIgnoringCondition",
        from: "set",
        unpreventableIfMatch: { family: "覇皇" },
    })
    assert(s1.players.p1.life === lifeBefore + 1, `相手のnoVoidToLifeを貫通してライフ+1（${lifeBefore}→${s1.players.p1.life}、Q17258）`)

    // (b) 相手の神調査員イオネLv2（noNonSoulCoreToLifeByEffect）も貫通してボイドからライフ+1
    const s2 = game("fts4-q17258-nononsoul")
    s2.players.p1.trashCards = [KAGUYA, KAGUYA, KAGUYA]
    placeBurst(s2, "p1", KAGUYA)
    putOnField(s2, "p2", IONE, 2) // Lv2: 他に調査員/機人がいれば相手のライフにソウルコア以外を置けない
    putOnField(s2, "p2", IONE, 1)
    const lifeBefore2 = s2.players.p1.life
    resolveAction(s2, "p1", null, {
        type: "activateBurstIgnoringCondition",
        from: "set",
        unpreventableIfMatch: { family: "覇皇" },
    })
    assert(s2.players.p1.life === lifeBefore2 + 1, `相手のnoNonSoulCoreToLifeByEffectを貫通してライフ+1（${lifeBefore2}→${s2.players.p1.life}、Q17258）`)

    // (c) 対照：unpreventableIfMatch 不一致のバーストは相手の noVoidToLife に止められる
    const s3 = game("fts4-q17258-blocked")
    s3.players.p1.trashCards = [KAGUYA, KAGUYA, KAGUYA]
    placeBurst(s3, "p1", KAGUYA)
    putOnField(s3, "p2", FUTHUNOMITAMA, 1)
    const lifeBefore3 = s3.players.p1.life
    resolveAction(s3, "p1", null, {
        type: "activateBurstIgnoringCondition",
        from: "set",
        unpreventableIfMatch: { family: "古竜" },
    })
    assert(s3.players.p1.life === lifeBefore3, `unpreventableIfMatch不一致のバーストはnoVoidToLifeに止められる（${lifeBefore3}→${s3.players.p1.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2417）")
